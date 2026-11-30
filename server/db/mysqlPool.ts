import mysql, { Pool, PoolConnection } from 'mysql2/promise';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { DatabaseSnapshot } from '../../src/types/database';
import { INITIAL_DATABASE_SNAPSHOT, createLiveSeedSnapshot } from '../../src/data/seedData';
import { getLocalTodayIso, type MutationResult } from '../../src/domain';

dotenv.config();

let pool: Pool | null = null;
let isMySqlConnected = false;
let inMemorySnapshot: DatabaseSnapshot = structuredClone(INITIAL_DATABASE_SNAPSHOT);

/** Mutex tuần tự hóa mọi giao dịch ghi, loại bỏ race condition khi nhiều vai trò thao tác đồng thời. */
let writeQueue: Promise<void> = Promise.resolve();

export function withDatabaseWriteLock<T>(task: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(task, task);
  writeQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

/** Thứ tự tô-pô từ bảng cha đến bảng con (khớp ràng buộc khóa ngoại trong schema_27_tables.sql). */
export const TABLE_NAMES: (keyof DatabaseSnapshot)[] = [
  'tbl_khu_vuc',
  'tbl_ban',
  'tbl_khach_hang',
  'tbl_khach_doan',
  'tbl_danh_muc_mon',
  'tbl_mon_an',
  'tbl_chi_tiet_combo',
  'tbl_nguyen_lieu',
  'tbl_dinh_muc_mon',
  'tbl_nhan_vien',
  'tbl_vai_tro',
  'tbl_tai_khoan',
  'tbl_ca_lam_viec',
  'tbl_phan_cong_ca',
  'tbl_don_nghi_phep',
  'tbl_bang_luong',
  'tbl_phieu_dat_ban',
  'tbl_don_goi_mon',
  'tbl_chi_tiet_don_goi',
  'tbl_nhat_ky_bep',
  'tbl_hoa_don',
  'tbl_giao_dich_thanh_toan',
  'tbl_nha_cung_cap',
  'tbl_phieu_nhap_hang',
  'tbl_chi_tiet_phieu_nhap',
  'tbl_so_quy_dong_tien',
  'tbl_yeu_cau_khach_hang',
];

const TABLE_PK: Record<keyof DatabaseSnapshot, string> = {
  tbl_khu_vuc: 'ma_khu_vuc',
  tbl_ban: 'ma_ban',
  tbl_khach_hang: 'ma_khach_hang',
  tbl_khach_doan: 'ma_khach_hang',
  tbl_danh_muc_mon: 'ma_danh_muc',
  tbl_mon_an: 'ma_mon_an',
  tbl_chi_tiet_combo: 'ma_chi_tiet_combo',
  tbl_nguyen_lieu: 'ma_nguyen_lieu',
  tbl_dinh_muc_mon: 'ma_dinh_muc',
  tbl_nhan_vien: 'ma_nhan_vien',
  tbl_vai_tro: 'ma_vai_tro',
  tbl_tai_khoan: 'ma_tai_khoan',
  tbl_ca_lam_viec: 'ma_ca',
  tbl_phan_cong_ca: 'ma_phan_cong',
  tbl_don_nghi_phep: 'ma_don_nghi',
  tbl_bang_luong: 'ma_bang_luong',
  tbl_phieu_dat_ban: 'ma_phieu_dat',
  tbl_don_goi_mon: 'ma_order',
  tbl_chi_tiet_don_goi: 'ma_chi_tiet_order',
  tbl_nhat_ky_bep: 'ma_log_bep',
  tbl_hoa_don: 'ma_hoa_don',
  tbl_giao_dich_thanh_toan: 'ma_giao_dich',
  tbl_nha_cung_cap: 'ma_nha_cung_cap',
  tbl_phieu_nhap_hang: 'ma_phieu_nhap',
  tbl_chi_tiet_phieu_nhap: 'ma_chi_tiet_nhap',
  tbl_so_quy_dong_tien: 'ma_giao_dich_quy',
  tbl_yeu_cau_khach_hang: 'ma_yeu_cau',
};

const BOOLEAN_COLS = new Set(['trang_thai_khoa', 'is_combo', 'vip_flag', 'xuat_vat']);

function normalizeRowFromMySql(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (BOOLEAN_COLS.has(k)) {
      out[k] = Boolean(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function toSqlValue(val: unknown): unknown {
  if (typeof val === 'boolean') return val ? 1 : 0;
  return val ?? null;
}

function rowsEqual(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (toSqlValue(a[k]) !== toSqlValue(b[k])) return false;
  }
  return true;
}

function localDataFilePath(): string {
  return path.resolve(process.cwd(), 'server', '.data', 'ac_rms_state.json');
}

function shouldUseLocalFileStore(): boolean {
  return process.env.NODE_ENV !== 'test' && process.env.ACRMS_DISABLE_FILE_STORE !== '1';
}

function loadLocalFileSnapshot(): DatabaseSnapshot | null {
  if (!shouldUseLocalFileStore()) return null;
  try {
    const file = localDataFilePath();
    if (!fs.existsSync(file)) return null;
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw) as DatabaseSnapshot;
    if (parsed?.tbl_ban && parsed?.tbl_tai_khoan && parsed?.tbl_so_quy_dong_tien) {
      return parsed;
    }
  } catch (err) {
    logJson('WARN', 'Could not load local persisted snapshot; falling back to seed.', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
  return null;
}

function saveLocalFileSnapshot(snapshot: DatabaseSnapshot): void {
  if (!shouldUseLocalFileStore()) return;
  try {
    const file = localDataFilePath();
    const dir = path.dirname(file);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(snapshot), 'utf8');
    fs.renameSync(tmp, file);
  } catch (err) {
    logJson('WARN', 'Could not persist local snapshot file.', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export function logJson(
  level: 'INFO' | 'WARN' | 'ERROR',
  message: string,
  context: Record<string, unknown> = {},
) {
  if (process.env.NODE_ENV === 'test' && level === 'INFO') return;
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      service: 'ac-rms-mysql-engine',
      message,
      ...context,
    }),
  );
}

function buildDefaultSeed(): DatabaseSnapshot {
  return process.env.NODE_ENV === 'test'
    ? structuredClone(INITIAL_DATABASE_SNAPSHOT)
    : createLiveSeedSnapshot(getLocalTodayIso());
}

export async function initDatabaseEngine(): Promise<{
  mode: 'mysql-cloud' | 'hybrid-memory';
  tables: number;
}> {
  const dbUrl = process.env.DATABASE_URL?.trim();
  const dbHost = process.env.DB_HOST?.trim();

  if (!dbUrl && (!dbHost || (dbHost === 'localhost' && !process.env.DB_PASSWORD))) {
    const localSaved = loadLocalFileSnapshot();
    inMemorySnapshot = localSaved ?? buildDefaultSeed();
    logJson(
      'INFO',
      localSaved
        ? 'Restored persisted Hybrid 3NF Engine state from local storage (27 tables ready).'
        : 'No Cloud MySQL URI detected in env; activating Hybrid 3NF Engine (27 tables ready).',
      { tablesCount: TABLE_NAMES.length },
    );
    isMySqlConnected = false;
    return { mode: 'hybrid-memory', tables: TABLE_NAMES.length };
  }

  try {
    if (dbUrl) {
      const useSsl =
        process.env.DB_SSL !== 'false' && (dbUrl.includes('ssl') || process.env.DB_SSL === 'true');
      pool = mysql.createPool({
        uri: dbUrl,
        waitForConnections: true,
        connectionLimit: 10,
        multipleStatements: true,
        dateStrings: true,
        decimalNumbers: true,
        ssl: useSsl ? { rejectUnauthorized: false } : undefined,
      });
    } else {
      const useSsl = process.env.DB_SSL === 'true';
      pool = mysql.createPool({
        host: dbHost,
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'ac_rms_db',
        waitForConnections: true,
        connectionLimit: 10,
        multipleStatements: true,
        dateStrings: true,
        decimalNumbers: true,
        ssl: useSsl ? { rejectUnauthorized: false } : undefined,
      });
    }

    const conn = await pool.getConnection();
    await conn.ping();
    conn.release();
    isMySqlConnected = true;

    logJson('INFO', 'Connected to MySQL 8.0 Database successfully.', {
      target: dbUrl ? 'DATABASE_URL (Cloud MySQL)' : `${dbHost}:${process.env.DB_PORT || 3306}`,
    });

    if (process.env.AUTO_INIT_DB !== 'false') {
      await runSqlMigrationsAndSeed();
    }

    const loaded = await loadSnapshotFromMySql();
    if (loaded) {
      inMemorySnapshot = loaded;
    }
    return { mode: 'mysql-cloud', tables: TABLE_NAMES.length };
  } catch (error) {
    logJson(
      'WARN',
      'MySQL connection unreachable; falling back to Hybrid 3NF Engine so app remains operational.',
      { error: error instanceof Error ? error.message : String(error) },
    );
    isMySqlConnected = false;
    const localSaved = loadLocalFileSnapshot();
    inMemorySnapshot = localSaved ?? buildDefaultSeed();
    return { mode: 'hybrid-memory', tables: TABLE_NAMES.length };
  }
}

export async function runSqlMigrationsAndSeed(): Promise<void> {
  if (!pool) return;
  const schemaPath = path.resolve(process.cwd(), 'database/schema_27_tables.sql');
  const seedPath = path.resolve(process.cwd(), 'database/seed_27_tables.sql');

  if (fs.existsSync(schemaPath)) {
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await pool.query(schemaSql);
    logJson('INFO', 'Executed schema_27_tables.sql (27 3NF tables verified).');
  }

  const [rows] = await pool.query<mysql.RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM tbl_khu_vuc');
  const count = Number(rows[0]?.cnt ?? 0);
  if (count === 0 && fs.existsSync(seedPath)) {
    const seedSql = fs.readFileSync(seedPath, 'utf8');
    await pool.query(seedSql);
    logJson('INFO', 'Executed seed_27_tables.sql (initial data seeded into Cloud MySQL).');
  }
}

export async function loadSnapshotFromMySql(): Promise<DatabaseSnapshot | null> {
  if (!pool || !isMySqlConnected) return null;
  try {
    const snapshot = structuredClone(INITIAL_DATABASE_SNAPSHOT);
    for (const table of TABLE_NAMES) {
      const [rows] = await pool.query<mysql.RowDataPacket[]>(`SELECT * FROM \`${table}\``);
      if (Array.isArray(rows)) {
        (snapshot as unknown as Record<string, unknown>)[table] = rows.map((r) =>
          normalizeRowFromMySql(r as Record<string, unknown>),
        );
      }
    }
    return snapshot;
  } catch (err) {
    logJson('ERROR', 'Failed to read full 27-table snapshot from MySQL', {
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

/**
 * Áp dụng thay đổi theo từng dòng (INSERT / UPDATE / DELETE) lên MySQL trong 1 Transaction duy nhất,
 * giữ nguyên FOREIGN_KEY_CHECKS = 1 và chỉ sửa đúng các bảng đã chạm tới.
 */
async function syncTouchedTablesTransactionally(
  conn: PoolConnection,
  prevSnapshot: DatabaseSnapshot,
  nextSnapshot: DatabaseSnapshot,
  touchedTables: (keyof DatabaseSnapshot)[],
): Promise<void> {
  const touchedSet = new Set(touchedTables);
  const orderedUpsert = TABLE_NAMES.filter((t) => touchedSet.has(t));
  const orderedDelete = [...orderedUpsert].reverse();

  // 1. Xóa các dòng không còn tồn tại theo thứ tự bảng con -> bảng cha
  for (const table of orderedDelete) {
    const pk = TABLE_PK[table];
    const prevRows = prevSnapshot[table] as unknown as Record<string, unknown>[];
    const nextRows = nextSnapshot[table] as unknown as Record<string, unknown>[];
    const nextIds = new Set(nextRows.map((r) => String(r[pk])));
    const deletedIds = prevRows.map((r) => String(r[pk])).filter((id) => !nextIds.has(id));
    if (deletedIds.length > 0) {
      await conn.query(`DELETE FROM \`${table}\` WHERE \`${pk}\` IN (?)`, [deletedIds]);
    }
  }

  // 2. Thêm mới hoặc cập nhật các dòng bị thay đổi theo thứ tự bảng cha -> bảng con
  for (const table of orderedUpsert) {
    const pk = TABLE_PK[table];
    const prevRows = prevSnapshot[table] as unknown as Record<string, unknown>[];
    const nextRows = nextSnapshot[table] as unknown as Record<string, unknown>[];
    const prevMap = new Map(prevRows.map((r) => [String(r[pk]), r]));

    // Với tbl_ban (self-FK ma_ban_chinh -> ma_ban), cập nhật/thêm bàn gốc trước bàn phụ
    const sortedNextRows =
      table === 'tbl_ban'
        ? [...nextRows].sort((a, b) => Number(Boolean(a.ma_ban_chinh)) - Number(Boolean(b.ma_ban_chinh)))
        : nextRows;

    for (const row of sortedNextRows) {
      const id = String(row[pk]);
      const prev = prevMap.get(id);
      if (!prev) {
        const cols = Object.keys(row);
        const colSql = cols.map((c) => `\`${c}\``).join(', ');
        const placeholders = cols.map(() => '?').join(', ');
        await conn.query(
          `INSERT INTO \`${table}\` (${colSql}) VALUES (${placeholders})`,
          cols.map((c) => toSqlValue(row[c])),
        );
      } else if (!rowsEqual(prev, row)) {
        const updateCols = Object.keys(row).filter((c) => c !== pk);
        if (updateCols.length > 0) {
          const setSql = updateCols.map((c) => `\`${c}\` = ?`).join(', ');
          await conn.query(
            `UPDATE \`${table}\` SET ${setSql} WHERE \`${pk}\` = ?`,
            [...updateCols.map((c) => toSqlValue(row[c])), id],
          );
        }
      }
    }
  }
}

/**
 * Thực thi 1 nghiệp vụ nguyên tử bên trong write-lock:
 * - Chạy mutator kiểm tra nghiệp vụ trên snapshot hiện tại của server
 * - Nếu MySQL đang kết nối, ghi transaction theo diff các bảng bị thay đổi trước khi cập nhật RAM
 */
export async function executeServerMutation<T>(
  mutator: (current: DatabaseSnapshot) => MutationResult<T>,
): Promise<MutationResult<T>> {
  return withDatabaseWriteLock(async () => {
    const prevSnapshot = inMemorySnapshot;
    const result = mutator(prevSnapshot);
    if (!result.ok) return result;

    if (pool && isMySqlConnected) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        await syncTouchedTablesTransactionally(
          conn,
          prevSnapshot,
          result.snapshot,
          result.touchedTables,
        );
        await conn.commit();
      } catch (err) {
        await conn.rollback();
        logJson('ERROR', 'MySQL transactional mutation rolled back', {
          actionType: result.actionType,
          error: err instanceof Error ? err.message : String(err),
        });
        return {
          ok: false,
          statusCode: 409,
          code: 'MYSQL_CONSTRAINT_ERROR',
          message:
            err instanceof Error
              ? `Lỗi ràng buộc CSDL MySQL: ${err.message}`
              : 'Không thể lưu thay đổi vào MySQL.',
        };
      } finally {
        conn.release();
      }
    }

    inMemorySnapshot = structuredClone(result.snapshot);
    saveLocalFileSnapshot(inMemorySnapshot);
    return result;
  });
}

export async function persistSnapshotToMySql(newSnapshot: DatabaseSnapshot): Promise<void> {
  return withDatabaseWriteLock(async () => {
    if (pool && isMySqlConnected) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        await conn.query('SET FOREIGN_KEY_CHECKS = 0');
        for (const table of TABLE_NAMES) {
          const rows = newSnapshot[table] as unknown as Record<string, unknown>[];
          await conn.query(`DELETE FROM \`${table}\``);
          if (rows && rows.length > 0) {
            const columns = Object.keys(rows[0]);
            const colList = columns.map((c) => `\`${c}\``).join(', ');
            const values = rows.map((row) => columns.map((col) => toSqlValue(row[col])));
            await conn.query(`INSERT INTO \`${table}\` (${colList}) VALUES ?`, [values]);
          }
        }
        await conn.query('SET FOREIGN_KEY_CHECKS = 1');
        await conn.commit();
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    }

    inMemorySnapshot = structuredClone(newSnapshot);
    saveLocalFileSnapshot(inMemorySnapshot);
  });
}

export function getCurrentSnapshot(): DatabaseSnapshot {
  return inMemorySnapshot;
}

export async function resetDatabaseToSeed(): Promise<DatabaseSnapshot> {
  const fresh = buildDefaultSeed();
  await persistSnapshotToMySql(fresh);
  return inMemorySnapshot;
}

export function getDbConnectionStatus() {
  return {
    connectedToCloudMySql: isMySqlConnected,
    engine: isMySqlConnected ? 'MySQL 8.0 (Transactional Pool)' : 'Hybrid 3NF Local Engine',
    tableCount: TABLE_NAMES.length,
  };
}
