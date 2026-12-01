import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import {
  executeSchemaSqlIdempotently,
  isDuplicateIndexError,
  splitSqlStatements,
  withMutationLock,
} from './mysqlPool';

describe('MySQL Schema Idempotent Execution', () => {
  it('parses schema_27_tables.sql into all 27 CREATE TABLE and 8 CREATE INDEX statements', () => {
    const schemaPath = path.resolve(process.cwd(), 'database/schema_27_tables.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    const statements = splitSqlStatements(schemaSql);

    const createTables = statements.filter((s) => /^CREATE TABLE IF NOT EXISTS\b/i.test(s));
    const createIndexes = statements.filter((s) => /^CREATE INDEX\b/i.test(s));

    expect(createTables).toHaveLength(27);
    expect(createIndexes).toHaveLength(8);
  });

  it('detects MySQL/TiDB duplicate index errors and ignores unrelated DB errors', () => {
    expect(isDuplicateIndexError({ code: 'ER_DUP_KEYNAME' })).toBe(true);
    expect(isDuplicateIndexError({ errno: 1061 })).toBe(true);
    expect(isDuplicateIndexError(new Error("Duplicate key name 'idx_ban_khuvuc_trangthai'"))).toBe(true);

    expect(isDuplicateIndexError({ code: 'ER_ACCESS_DENIED_ERROR', errno: 1045 })).toBe(false);
    expect(isDuplicateIndexError(new Error('connect ECONNREFUSED'))).toBe(false);
    expect(isDuplicateIndexError(null)).toBe(false);
  });

  it('skips duplicate index errors on re-run and always re-enables FOREIGN_KEY_CHECKS', async () => {
    const executedStatements: string[] = [];
    const runQuery = vi.fn(async (sql: string) => {
      executedStatements.push(sql);
      if (sql.startsWith('CREATE INDEX')) {
        const err = new Error("Duplicate key name 'idx_ban_khuvuc_trangthai'") as Error & {
          code: string;
          errno: number;
        };
        err.code = 'ER_DUP_KEYNAME';
        err.errno = 1061;
        throw err;
      }
    });

    const sampleSql = `
      -- Header comment
      SET FOREIGN_KEY_CHECKS = 0;
      CREATE TABLE IF NOT EXISTS tbl_khu_vuc (ma_khu_vuc VARCHAR(20) PRIMARY KEY);
      CREATE INDEX idx_ban_khuvuc_trangthai ON tbl_ban (ma_khu_vuc, trang_thai_ban);
      SET FOREIGN_KEY_CHECKS = 1;
    `;

    const result = await executeSchemaSqlIdempotently(runQuery, sampleSql);

    expect(result).toEqual({ executed: 3, skippedDuplicateIndexes: 1 });
    expect(executedStatements.at(-1)).toBe('SET FOREIGN_KEY_CHECKS = 1');
  });

  it('rethrows non-duplicate errors while still restoring FOREIGN_KEY_CHECKS', async () => {
    const executedStatements: string[] = [];
    const runQuery = vi.fn(async (sql: string) => {
      executedStatements.push(sql);
      if (sql.startsWith('CREATE TABLE')) {
        throw new Error('Permission denied');
      }
    });

    const sampleSql = `
      SET FOREIGN_KEY_CHECKS = 0;
      CREATE TABLE IF NOT EXISTS tbl_khu_vuc (ma_khu_vuc VARCHAR(20) PRIMARY KEY);
    `;

    await expect(executeSchemaSqlIdempotently(runQuery, sampleSql)).rejects.toThrow('Permission denied');
    expect(executedStatements.at(-1)).toBe('SET FOREIGN_KEY_CHECKS = 1');
  });

  it('serializes concurrent async mutations cleanly via withMutationLock', async () => {
    const order: string[] = [];
    const p1 = withMutationLock(async () => {
      order.push('start-1');
      await new Promise((r) => setTimeout(r, 20));
      order.push('end-1');
      return 1;
    });
    const p2 = withMutationLock(async () => {
      order.push('start-2');
      order.push('end-2');
      return 2;
    });

    const [r1, r2] = await Promise.all([p1, p2]);
    expect([r1, r2]).toEqual([1, 2]);
    expect(order).toEqual(['start-1', 'end-1', 'start-2', 'end-2']);
  });
});
