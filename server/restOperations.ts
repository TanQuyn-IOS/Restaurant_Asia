import {
  createSaltedPasswordHash,
  type AuthUser,
} from '../src/lib/auth';
import type {
  Ban,
  BangLuong,
  CaLamViec,
  CashflowType,
  DatabaseSnapshot,
  KhuVuc,
  NhaCungCap,
  NhanVien,
  RoleCode,
  SoQuyDongTien,
  TableType,
} from '../src/types/database';

export type RestOpResult<T = unknown> =
  | {
      ok: true;
      statusCode: 200 | 201;
      nextSnapshot: DatabaseSnapshot;
      actionType: string;
      message: string;
      resultData?: T;
    }
  | {
      ok: false;
      statusCode: 400 | 403 | 404 | 409;
      code: string;
      message: string;
    };

export interface AreaInput {
  ma_khu_vuc?: string;
  ten_khu_vuc: string;
  suc_chua_toi_da: number | string;
  mo_ta?: string | null;
  trang_thai?: 'HoatDong' | 'BaoTri';
}

export interface TableInput {
  ma_ban?: string;
  ten_ban: string;
  ma_khu_vuc: string;
  loai_ban: TableType;
  so_ghe: number | string;
}

export interface CancelReservationInput {
  refundDeposit?: boolean;
  hinh_thuc_quy?: 'TienMat' | 'TaiKhoanNganHang';
}

export interface UpsertStaffInput {
  ma_nhan_vien?: string;
  ho_ten: string;
  so_dien_thoai: string;
  cccd: string;
  ngay_sinh: string;
  chuc_vu: NhanVien['chuc_vu'];
  luong_co_ban_ca: number | string;
  trang_thai_lam_viec?: NhanVien['trang_thai_lam_viec'];
}

export interface UpsertShiftDefinitionInput {
  ma_ca?: string;
  ten_ca: string;
  gio_bat_dau: string;
  gio_ket_thuc: string;
  he_so_luong_ca: number | string;
  mo_ta?: string | null;
}

export interface SettlePayrollInput {
  thang_nam: string;
  hinh_thuc_quy?: 'TienMat' | 'TaiKhoanNganHang';
}

export interface ManualCashflowInput {
  loai_thu_chi: CashflowType;
  so_tien: number | string;
  hinh_thuc_quy: 'TienMat' | 'TaiKhoanNganHang';
  dien_giai: string;
  ma_chung_tu_goc?: string | null;
}

export interface CreateSupplierInput {
  ma_nha_cung_cap?: string;
  ten_nha_cung_cap: string;
  nguoi_lien_he: string;
  so_dien_thoai: string;
  dia_chi?: string | null;
  so_tai_khoan?: string | null;
  cong_no_hien_tai?: number | string;
}

export interface PaySupplierDebtInput {
  so_tien: number | string;
  hinh_thuc_quy: 'TienMat' | 'TaiKhoanNganHang';
  dien_giai?: string;
}

export interface AdjustInventoryInput {
  ma_nguyen_lieu: string;
  so_luong_ton_kho: number | string;
  nguong_ton_toi_thieu?: number | string;
  han_su_dung?: string | null;
  ly_do?: string;
}

export interface UpdateAccountInput {
  ma_vai_tro?: string;
  trang_thai_khoa?: boolean;
  new_password?: string;
}

const VALID_TABLE_TYPES: TableType[] = ['Thuong', 'VIP', 'BanDai'];
const VALID_STAFF_POSITIONS: NhanVien['chuc_vu'][] = [
  'PhucVu',
  'Bep',
  'ThuNgan',
  'HR',
  'QuanLy',
  'ChuNhaHang',
];
const VALID_STAFF_STATUS: NhanVien['trang_thai_lam_viec'][] = [
  'DangLamViec',
  'TamNghi',
  'DaNghiViec',
];
const VALID_CASHFLOW_TYPES: CashflowType[] = [
  'ThuTienCoc',
  'ThuHoaDon',
  'ChiNhapHang',
  'ChiLuong',
  'ChiVanHanhKhac',
];
const VALID_FUND_CHANNELS: Array<'TienMat' | 'TaiKhoanNganHang'> = [
  'TienMat',
  'TaiKhoanNganHang',
];

const ROLE_TO_POSITION: Record<Exclude<RoleCode, 'GuestQR'>, NhanVien['chuc_vu']> = {
  Owner: 'ChuNhaHang',
  Manager: 'QuanLy',
  Waitstaff: 'PhucVu',
  Kitchen: 'Bep',
  Cashier: 'ThuNgan',
  HR: 'HR',
};

const POSITION_TO_ROLE: Record<NhanVien['chuc_vu'], Exclude<RoleCode, 'GuestQR'>> = {
  ChuNhaHang: 'Owner',
  QuanLy: 'Manager',
  PhucVu: 'Waitstaff',
  Bep: 'Kitchen',
  ThuNgan: 'Cashier',
  HR: 'HR',
};

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
let idSeq = 0;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Ghi dấu thời gian chuẩn giờ Việt Nam (UTC+7) khớp dữ liệu mẫu & tránh lùi ngày lúc 00:00–06:59 sáng. */
function toSqlNow(date = new Date()): string {
  return new Date(date.getTime() + VIETNAM_OFFSET_MS).toISOString().slice(0, 19).replace('T', ' ');
}

function makeShortId(prefix: string, existingIds: string[], maxLength = 20): string {
  const existingSet = new Set(existingIds.map((x) => x.toUpperCase()));
  const cleanPrefix = prefix.replace(/[^A-Za-z0-9_-]/g, '').toUpperCase() || 'ID';
  for (let i = 0; i < 20; i++) {
    idSeq = (idSeq + 1) % 1296;
    const suffix = `${Date.now().toString(36).toUpperCase().slice(-4)}${idSeq
      .toString(36)
      .toUpperCase()
      .padStart(2, '0')}`;
    const headBudget = Math.max(1, maxLength - suffix.length - 1);
    const candidate = `${cleanPrefix.slice(0, headBudget)}-${suffix}`;
    if (!existingSet.has(candidate)) return candidate;
  }
  return `${cleanPrefix.slice(0, Math.max(1, maxLength - 7))}-${Math.random()
    .toString(36)
    .slice(2, 8)
    .toUpperCase()}`;
}

function isValidIsoDate(raw: string): boolean {
  const m = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function isWorkingAgeBirthDate(raw: string): boolean {
  if (!isValidIsoDate(raw)) return false;
  const [y, m, d] = raw.trim().split('-').map(Number);
  const birth = new Date(Date.UTC(y, m - 1, d));
  const now = new Date();
  const minYear = now.getUTCFullYear() - 80;
  const maxDate = new Date(Date.UTC(now.getUTCFullYear() - 16, now.getUTCMonth(), now.getUTCDate()));
  return y >= minYear && birth <= maxDate;
}

function normalizeSqlTime(raw: string): string | null {
  const m = raw.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  const ss = Number(m[3] ?? '0');
  if (hh > 23 || mm > 59 || ss > 59) return null;
  return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`;
}

function parseShiftHours(start: string, end: string): number {
  const toMin = (t: string) => {
    const [h = 0, m = 0] = t.split(':').map(Number);
    return h * 60 + m;
  };
  const s = toMin(start);
  let e = toMin(end);
  if (e <= s) e += 24 * 60;
  return Number(((e - s) / 60).toFixed(1));
}

function getLatestLedgerBalance(entries: SoQuyDongTien[]): number {
  if (entries.length === 0) return 0;
  const sorted = [...entries].sort((a, b) => a.ngay_ghi_so.localeCompare(b.ngay_ghi_so));
  return Number(sorted[sorted.length - 1]?.so_du_quy_sau_gd ?? 0);
}

function appendLedgerEntry(
  next: DatabaseSnapshot,
  entry: {
    loai_thu_chi: CashflowType;
    so_tien: number;
    hinh_thuc_quy: 'TienMat' | 'TaiKhoanNganHang';
    ma_chung_tu_goc: string | null;
    dien_giai: string;
  },
): SoQuyDongTien {
  const amount = Math.round(Number(entry.so_tien));
  const isInflow = entry.loai_thu_chi === 'ThuHoaDon' || entry.loai_thu_chi === 'ThuTienCoc';
  const prevBalance = getLatestLedgerBalance(next.tbl_so_quy_dong_tien);
  const nextBalance = prevBalance + (isInflow ? amount : -amount);
  const maxExistingTs = next.tbl_so_quy_dong_tien.reduce(
    (max, item) => (item.ngay_ghi_so > max ? item.ngay_ghi_so : max),
    '',
  );
  const rawNow = toSqlNow();
  const safeNgayGhiSo = maxExistingTs && rawNow < maxExistingTs ? maxExistingTs : rawNow;
  const row: SoQuyDongTien = {
    ma_giao_dich_quy: makeShortId(
      'SQ',
      next.tbl_so_quy_dong_tien.map((s) => s.ma_giao_dich_quy),
      35,
    ),
    ngay_ghi_so: safeNgayGhiSo,
    loai_thu_chi: entry.loai_thu_chi,
    so_tien: amount,
    hinh_thuc_quy: entry.hinh_thuc_quy,
    ma_chung_tu_goc: entry.ma_chung_tu_goc ? entry.ma_chung_tu_goc.slice(0, 35) : null,
    so_du_quy_sau_gd: nextBalance,
    dien_giai: entry.dien_giai.slice(0, 255),
  };
  next.tbl_so_quy_dong_tien.push(row);
  return row;
}

function requireRoleGuard(
  actor: AuthUser | null | undefined,
  allowed: RoleCode[],
  message: string,
): { ok: false; statusCode: 403; code: string; message: string } | null {
  if (!actor || !allowed.includes(actor.role)) {
    return { ok: false, statusCode: 403, code: 'RBAC_FORBIDDEN_403', message };
  }
  return null;
}

// ============================================================================
// 1. KHU VỰC (AREAS CRUD)
// ============================================================================

export function addAreaInSnapshot(
  snapshot: DatabaseSnapshot,
  actor: AuthUser,
  input: AreaInput,
): RestOpResult<KhuVuc> {
  const denied = requireRoleGuard(
    actor,
    ['Owner', 'Manager'],
    'Chỉ Chủ nhà hàng hoặc Quản lý sảnh được phép thêm khu vực.',
  );
  if (denied) return denied;

  const tenKhuVuc = String(input.ten_khu_vuc ?? '').trim();
  const sucChua = Math.round(Number(input.suc_chua_toi_da));
  const trangThai = input.trang_thai === 'BaoTri' ? 'BaoTri' : 'HoatDong';
  const moTa = input.mo_ta ? String(input.mo_ta).trim().slice(0, 255) : null;

  if (tenKhuVuc.length < 2 || tenKhuVuc.length > 100) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Tên khu vực phải từ 2 đến 100 ký tự.',
    };
  }
  if (!Number.isFinite(sucChua) || sucChua <= 0 || sucChua > 5000) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Sức chứa tối đa phải từ 1 đến 5.000 khách.',
    };
  }

  const next = structuredClone(snapshot);
  if (
    next.tbl_khu_vuc.some((k) => k.ten_khu_vuc.trim().toLowerCase() === tenKhuVuc.toLowerCase())
  ) {
    return {
      ok: false,
      statusCode: 409,
      code: 'DUPLICATE_AREA_NAME',
      message: `Tên khu vực "${tenKhuVuc}" đã tồn tại.`,
    };
  }

  const rawCode = String(input.ma_khu_vuc ?? '').trim().toUpperCase();
  let maKhuVuc = rawCode;
  if (rawCode) {
    if (!/^[A-Z0-9_-]{2,20}$/.test(rawCode)) {
      return {
        ok: false,
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Mã khu vực gồm 2–20 ký tự chữ hoa, số, dấu gạch ngang hoặc gạch dưới.',
      };
    }
    if (next.tbl_khu_vuc.some((k) => k.ma_khu_vuc.toUpperCase() === rawCode)) {
      return {
        ok: false,
        statusCode: 409,
        code: 'DUPLICATE_AREA_ID',
        message: `Mã khu vực "${rawCode}" đã tồn tại.`,
      };
    }
  } else {
    maKhuVuc = makeShortId(
      'KV',
      next.tbl_khu_vuc.map((k) => k.ma_khu_vuc),
      20,
    );
  }

  const created: KhuVuc = {
    ma_khu_vuc: maKhuVuc,
    ten_khu_vuc: tenKhuVuc,
    suc_chua_toi_da: sucChua,
    mo_ta: moTa,
    trang_thai: trangThai,
  };
  next.tbl_khu_vuc.push(created);

  return {
    ok: true,
    statusCode: 201,
    nextSnapshot: next,
    actionType: 'ADD_AREA',
    message: `Đã thêm khu vực "${created.ten_khu_vuc}" (${created.ma_khu_vuc}).`,
    resultData: created,
  };
}

export function updateAreaInSnapshot(
  snapshot: DatabaseSnapshot,
  actor: AuthUser,
  maKhuVuc: string,
  input: AreaInput,
): RestOpResult<KhuVuc> {
  const denied = requireRoleGuard(
    actor,
    ['Owner', 'Manager'],
    'Chỉ Chủ nhà hàng hoặc Quản lý sảnh được phép cập nhật khu vực.',
  );
  if (denied) return denied;

  const tenKhuVuc = String(input.ten_khu_vuc ?? '').trim();
  const sucChua = Math.round(Number(input.suc_chua_toi_da));
  const trangThai = input.trang_thai === 'BaoTri' ? 'BaoTri' : 'HoatDong';
  const moTa = input.mo_ta !== undefined ? (input.mo_ta ? String(input.mo_ta).trim().slice(0, 255) : null) : undefined;

  if (tenKhuVuc.length < 2 || tenKhuVuc.length > 100) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Tên khu vực phải từ 2 đến 100 ký tự.',
    };
  }
  if (!Number.isFinite(sucChua) || sucChua <= 0 || sucChua > 5000) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Sức chứa tối đa phải từ 1 đến 5.000 khách.',
    };
  }

  const next = structuredClone(snapshot);
  const target = next.tbl_khu_vuc.find((k) => k.ma_khu_vuc === maKhuVuc);
  if (!target) {
    return {
      ok: false,
      statusCode: 404,
      code: 'AREA_NOT_FOUND',
      message: `Không tìm thấy khu vực ${maKhuVuc}.`,
    };
  }

  if (
    next.tbl_khu_vuc.some(
      (k) =>
        k.ma_khu_vuc !== maKhuVuc &&
        k.ten_khu_vuc.trim().toLowerCase() === tenKhuVuc.toLowerCase(),
    )
  ) {
    return {
      ok: false,
      statusCode: 409,
      code: 'DUPLICATE_AREA_NAME',
      message: `Tên khu vực "${tenKhuVuc}" đã được sử dụng.`,
    };
  }

  if (
    trangThai === 'BaoTri' &&
    next.tbl_ban.some((b) => b.ma_khu_vuc === maKhuVuc && b.trang_thai_ban !== 'Trong')
  ) {
    return {
      ok: false,
      statusCode: 409,
      code: 'AREA_HAS_ACTIVE_TABLES',
      message: 'Không thể chuyển khu vực sang Bảo trì khi vẫn còn bàn đang phục vụ hoặc đặt trước.',
    };
  }

  target.ten_khu_vuc = tenKhuVuc;
  target.suc_chua_toi_da = sucChua;
  target.trang_thai = trangThai;
  if (moTa !== undefined) target.mo_ta = moTa;

  return {
    ok: true,
    statusCode: 200,
    nextSnapshot: next,
    actionType: 'UPDATE_AREA',
    message: `Đã cập nhật khu vực "${target.ten_khu_vuc}".`,
    resultData: target,
  };
}

export function deleteAreaInSnapshot(
  snapshot: DatabaseSnapshot,
  actor: AuthUser,
  maKhuVuc: string,
): RestOpResult<{ ma_khu_vuc: string }> {
  const denied = requireRoleGuard(
    actor,
    ['Owner', 'Manager'],
    'Chỉ Chủ nhà hàng hoặc Quản lý sảnh được phép xóa khu vực.',
  );
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const idx = next.tbl_khu_vuc.findIndex((k) => k.ma_khu_vuc === maKhuVuc);
  if (idx === -1) {
    return {
      ok: false,
      statusCode: 404,
      code: 'AREA_NOT_FOUND',
      message: `Không tìm thấy khu vực ${maKhuVuc}.`,
    };
  }

  const tableCount = next.tbl_ban.filter((b) => b.ma_khu_vuc === maKhuVuc).length;
  if (tableCount > 0) {
    return {
      ok: false,
      statusCode: 409,
      code: 'AREA_HAS_TABLES',
      message: `Không thể xóa khu vực đang còn ${tableCount} bàn. Hãy chuyển hoặc xóa bàn trước.`,
    };
  }

  const removed = next.tbl_khu_vuc[idx];
  next.tbl_khu_vuc.splice(idx, 1);
  next.tbl_phan_cong_ca = next.tbl_phan_cong_ca.map((pc) =>
    pc.ma_khu_vuc_truc === maKhuVuc ? { ...pc, ma_khu_vuc_truc: null } : pc,
  );

  return {
    ok: true,
    statusCode: 200,
    nextSnapshot: next,
    actionType: 'DELETE_AREA',
    message: `Đã xóa khu vực "${removed.ten_khu_vuc}".`,
    resultData: { ma_khu_vuc: maKhuVuc },
  };
}

// ============================================================================
// 2. BÀN ĂN (TABLES CRUD)
// ============================================================================

export function addTableInSnapshot(
  snapshot: DatabaseSnapshot,
  actor: AuthUser,
  input: TableInput,
): RestOpResult<Ban> {
  const denied = requireRoleGuard(
    actor,
    ['Owner', 'Manager'],
    'Chỉ Chủ nhà hàng hoặc Quản lý sảnh được phép thêm bàn.',
  );
  if (denied) return denied;

  const tenBan = String(input.ten_ban ?? '').trim();
  const maKhuVuc = String(input.ma_khu_vuc ?? '').trim();
  const loaiBan = input.loai_ban;
  const soGhe = Math.round(Number(input.so_ghe));

  if (tenBan.length < 2 || tenBan.length > 50) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Tên bàn phải từ 2 đến 50 ký tự.',
    };
  }
  if (!VALID_TABLE_TYPES.includes(loaiBan)) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Loại bàn không hợp lệ (Thuong, VIP hoặc BanDai).',
    };
  }
  if (!Number.isFinite(soGhe) || soGhe < 2 || soGhe > 50) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Số ghế của bàn phải từ 2 đến 50 ghế.',
    };
  }

  const next = structuredClone(snapshot);
  if (!next.tbl_khu_vuc.some((k) => k.ma_khu_vuc === maKhuVuc)) {
    return {
      ok: false,
      statusCode: 404,
      code: 'AREA_NOT_FOUND',
      message: 'Khu vực được chọn không tồn tại.',
    };
  }

  const rawCode = String(input.ma_ban ?? '').trim().toUpperCase();
  let maBan = rawCode;
  if (rawCode) {
    if (!/^[A-Z0-9_-]{2,20}$/.test(rawCode)) {
      return {
        ok: false,
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Mã bàn gồm 2–20 ký tự chữ hoa, số, dấu gạch ngang hoặc gạch dưới.',
      };
    }
    if (next.tbl_ban.some((b) => b.ma_ban.toUpperCase() === rawCode)) {
      return {
        ok: false,
        statusCode: 409,
        code: 'DUPLICATE_TABLE_ID',
        message: `Mã bàn "${rawCode}" đã tồn tại.`,
      };
    }
  } else {
    maBan = makeShortId(
      'B',
      next.tbl_ban.map((b) => b.ma_ban),
      20,
    );
  }

  const created: Ban = {
    ma_ban: maBan,
    ten_ban: tenBan,
    ma_khu_vuc: maKhuVuc,
    loai_ban: loaiBan,
    so_ghe: soGhe,
    ma_qr_code: `QR-ACRMS-${maBan}`,
    ma_ban_chinh: null,
    trang_thai_ban: 'Trong',
  };
  next.tbl_ban.push(created);

  return {
    ok: true,
    statusCode: 201,
    nextSnapshot: next,
    actionType: 'ADD_TABLE',
    message: `Đã thêm bàn "${created.ten_ban}" (${created.ma_ban}).`,
    resultData: created,
  };
}

export function updateTableInSnapshot(
  snapshot: DatabaseSnapshot,
  actor: AuthUser,
  maBan: string,
  input: TableInput,
): RestOpResult<Ban> {
  const denied = requireRoleGuard(
    actor,
    ['Owner', 'Manager'],
    'Chỉ Chủ nhà hàng hoặc Quản lý sảnh được phép sửa thông tin bàn.',
  );
  if (denied) return denied;

  const tenBan = String(input.ten_ban ?? '').trim();
  const maKhuVuc = String(input.ma_khu_vuc ?? '').trim();
  const loaiBan = input.loai_ban;
  const soGhe = Math.round(Number(input.so_ghe));

  if (tenBan.length < 2 || tenBan.length > 50) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Tên bàn phải từ 2 đến 50 ký tự.',
    };
  }
  if (!VALID_TABLE_TYPES.includes(loaiBan)) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Loại bàn không hợp lệ (Thuong, VIP hoặc BanDai).',
    };
  }
  if (!Number.isFinite(soGhe) || soGhe < 2 || soGhe > 50) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Số ghế của bàn phải từ 2 đến 50 ghế.',
    };
  }

  const next = structuredClone(snapshot);
  const target = next.tbl_ban.find((b) => b.ma_ban === maBan);
  if (!target) {
    return {
      ok: false,
      statusCode: 404,
      code: 'TABLE_NOT_FOUND',
      message: `Không tìm thấy bàn ${maBan}.`,
    };
  }
  if (!next.tbl_khu_vuc.some((k) => k.ma_khu_vuc === maKhuVuc)) {
    return {
      ok: false,
      statusCode: 404,
      code: 'AREA_NOT_FOUND',
      message: 'Khu vực được chọn không tồn tại.',
    };
  }

  const isMergedOrParent =
    Boolean(target.ma_ban_chinh) || next.tbl_ban.some((b) => b.ma_ban_chinh === maBan);
  if ((target.trang_thai_ban !== 'Trong' || isMergedOrParent) && maKhuVuc !== target.ma_khu_vuc) {
    return {
      ok: false,
      statusCode: 409,
      code: 'TABLE_IN_USE',
      message: 'Không thể chuyển khu vực khi bàn đang có khách, đã đặt trước hoặc đang ghép bàn.',
    };
  }

  if (target.trang_thai_ban === 'DaDat') {
    const activeRes = next.tbl_phieu_dat_ban.find(
      (p) => p.ma_ban === maBan && p.trang_thai_dat === 'DaNhan',
    );
    if (activeRes && soGhe < activeRes.so_nguoi) {
      return {
        ok: false,
        statusCode: 409,
        code: 'SEATS_BELOW_RESERVATION',
        message: `Bàn đang có phiếu đặt ${activeRes.so_nguoi} khách, không thể giảm xuống ${soGhe} ghế.`,
      };
    }
  }

  target.ten_ban = tenBan;
  target.ma_khu_vuc = maKhuVuc;
  target.loai_ban = loaiBan;
  target.so_ghe = soGhe;

  return {
    ok: true,
    statusCode: 200,
    nextSnapshot: next,
    actionType: 'UPDATE_TABLE',
    message: `Đã cập nhật bàn "${target.ten_ban}" (${target.ma_ban}).`,
    resultData: target,
  };
}

export function deleteTableInSnapshot(
  snapshot: DatabaseSnapshot,
  actor: AuthUser,
  maBan: string,
): RestOpResult<{ ma_ban: string }> {
  const denied = requireRoleGuard(
    actor,
    ['Owner', 'Manager'],
    'Chỉ Chủ nhà hàng hoặc Quản lý sảnh được phép xóa bàn.',
  );
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const idx = next.tbl_ban.findIndex((b) => b.ma_ban === maBan);
  if (idx === -1) {
    return {
      ok: false,
      statusCode: 404,
      code: 'TABLE_NOT_FOUND',
      message: `Không tìm thấy bàn ${maBan}.`,
    };
  }

  const target = next.tbl_ban[idx];
  if (target.trang_thai_ban !== 'Trong' || target.ma_ban_chinh) {
    return {
      ok: false,
      statusCode: 409,
      code: 'TABLE_IN_USE',
      message: 'Chỉ được xóa bàn đang ở trạng thái Trống và không ghép với bàn khác.',
    };
  }
  if (next.tbl_ban.some((b) => b.ma_ban_chinh === maBan)) {
    return {
      ok: false,
      statusCode: 409,
      code: 'TABLE_HAS_CHILDREN',
      message: 'Bàn này đang có bàn phụ ghép vào, không thể xóa.',
    };
  }
  const hasOrderRef = next.tbl_don_goi_mon.some((o) => o.ma_ban === maBan);
  const hasResRef = next.tbl_phieu_dat_ban.some((p) => p.ma_ban === maBan);
  if (hasOrderRef || hasResRef) {
    return {
      ok: false,
      statusCode: 409,
      code: 'TABLE_HAS_HISTORY',
      message: 'Bàn đã phát sinh lịch sử đơn hàng hoặc phiếu đặt bàn trong CSDL 3NF nên không thể xóa.',
    };
  }

  next.tbl_ban.splice(idx, 1);
  next.tbl_yeu_cau_khach_hang = next.tbl_yeu_cau_khach_hang.filter((r) => r.ma_ban !== maBan);

  return {
    ok: true,
    statusCode: 200,
    nextSnapshot: next,
    actionType: 'DELETE_TABLE',
    message: `Đã xóa bàn "${target.ten_ban}" (${target.ma_ban}).`,
    resultData: { ma_ban: maBan },
  };
}

// ============================================================================
// 3. HỦY PHIẾU ĐẶT BÀN KÈM HOÀN TIỀN CỌC
// ============================================================================

export function cancelReservationInSnapshot(
  snapshot: DatabaseSnapshot,
  actor: AuthUser,
  maPhieuDat: string,
  input: CancelReservationInput = {},
): RestOpResult<{ ma_phieu_dat: string; refundedAmount: number }> {
  const denied = requireRoleGuard(
    actor,
    ['Owner', 'Manager', 'Waitstaff'],
    'Chỉ Phục vụ, Quản lý sảnh hoặc Chủ nhà hàng được phép hủy phiếu đặt bàn.',
  );
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const resRow = next.tbl_phieu_dat_ban.find((p) => p.ma_phieu_dat === maPhieuDat);
  if (!resRow) {
    return {
      ok: false,
      statusCode: 404,
      code: 'RESERVATION_NOT_FOUND',
      message: `Không tìm thấy phiếu đặt bàn ${maPhieuDat}.`,
    };
  }
  if (resRow.trang_thai_dat !== 'DaNhan') {
    return {
      ok: false,
      statusCode: 409,
      code: 'RESERVATION_NOT_ACTIVE',
      message: 'Phiếu đặt bàn này đã đến nhận bàn hoặc đã bị hủy trước đó.',
    };
  }

  resRow.trang_thai_dat = 'DaHuy';

  const hasOtherActiveForTable = next.tbl_phieu_dat_ban.some(
    (p) => p.ma_phieu_dat !== maPhieuDat && p.ma_ban === resRow.ma_ban && p.trang_thai_dat === 'DaNhan',
  );
  const table = next.tbl_ban.find((b) => b.ma_ban === resRow.ma_ban);
  if (table && table.trang_thai_ban === 'DaDat' && !hasOtherActiveForTable) {
    table.trang_thai_ban = 'Trong';
  }

  const deposit = Math.round(Number(resRow.tien_dat_coc) || 0);
  const refund = Boolean(input.refundDeposit) && deposit > 0;
  const fundChannel =
    input.hinh_thuc_quy && VALID_FUND_CHANNELS.includes(input.hinh_thuc_quy)
      ? input.hinh_thuc_quy
      : 'TienMat';

  if (refund) {
    const customer = next.tbl_khach_hang.find((k) => k.ma_khach_hang === resRow.ma_khach_hang);
    appendLedgerEntry(next, {
      loai_thu_chi: 'ChiVanHanhKhac',
      so_tien: deposit,
      hinh_thuc_quy: fundChannel,
      ma_chung_tu_goc: resRow.ma_phieu_dat,
      dien_giai: `Hoàn tiền cọc hủy phiếu đặt ${resRow.ma_phieu_dat} (${customer?.ho_ten ?? resRow.ma_ban})`,
    });
  }

  return {
    ok: true,
    statusCode: 200,
    nextSnapshot: next,
    actionType: 'CANCEL_RESERVATION',
    message: refund
      ? `Đã hủy phiếu đặt ${resRow.ma_phieu_dat} và ghi sổ hoàn cọc ${deposit.toLocaleString('vi-VN')}đ.`
      : `Đã hủy phiếu đặt ${resRow.ma_phieu_dat} và giải phóng bàn ${table?.ten_ban ?? resRow.ma_ban}.`,
    resultData: {
      ma_phieu_dat: resRow.ma_phieu_dat,
      refundedAmount: refund ? deposit : 0,
    },
  };
}

// ============================================================================
// 4. NHÂN SỰ: THÊM/SỬA HỒ SƠ NV, KHUNG CA & CHỐT BẢNG LƯƠNG THÁNG
// ============================================================================

export function upsertStaffInSnapshot(
  snapshot: DatabaseSnapshot,
  actor: AuthUser,
  input: UpsertStaffInput,
  targetStaffId?: string,
): RestOpResult<NhanVien> {
  const denied = requireRoleGuard(
    actor,
    ['Owner', 'Manager', 'HR'],
    'Chỉ Nhân sự (HR), Quản lý hoặc Chủ nhà hàng được phép thêm/sửa hồ sơ nhân viên.',
  );
  if (denied) return denied;

  const hoTen = String(input.ho_ten ?? '').trim();
  const phone = String(input.so_dien_thoai ?? '').replace(/\D/g, '');
  const cccd = String(input.cccd ?? '').replace(/\D/g, '');
  const ngaySinh = String(input.ngay_sinh ?? '').trim();
  const chucVu = input.chuc_vu;
  const luongCa = Math.round(Number(input.luong_co_ban_ca));
  const trangThai = input.trang_thai_lam_viec ?? 'DangLamViec';

  if (hoTen.length < 2 || hoTen.length > 100) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Họ tên nhân viên phải từ 2 đến 100 ký tự.',
    };
  }
  if (phone.length < 9 || phone.length > 11) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Số điện thoại phải gồm 9 đến 11 chữ số.',
    };
  }
  if (cccd.length !== 9 && cccd.length !== 12) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Số CCCD/CMND phải gồm đúng 9 hoặc 12 chữ số.',
    };
  }
  if (!isWorkingAgeBirthDate(ngaySinh)) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Ngày sinh không hợp lệ (định dạng YYYY-MM-DD, độ tuổi từ 16 đến 80).',
    };
  }
  if (!VALID_STAFF_POSITIONS.includes(chucVu)) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Chức vụ nhân viên không hợp lệ.',
    };
  }
  if (!VALID_STAFF_STATUS.includes(trangThai)) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Trạng thái làm việc không hợp lệ.',
    };
  }
  if (!Number.isFinite(luongCa) || luongCa <= 0 || luongCa > 50_000_000) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Lương cơ bản mỗi ca phải từ 1đ đến 50.000.000đ.',
    };
  }

  const next = structuredClone(snapshot);
  const editId = targetStaffId || input.ma_nhan_vien?.trim() || undefined;

  if (editId) {
    const existing = next.tbl_nhan_vien.find((nv) => nv.ma_nhan_vien === editId);
    if (!existing) {
      return {
        ok: false,
        statusCode: 404,
        code: 'STAFF_NOT_FOUND',
        message: `Không tìm thấy hồ sơ nhân viên ${editId}.`,
      };
    }
    if (existing.chuc_vu === 'ChuNhaHang' && actor.role !== 'Owner') {
      return {
        ok: false,
        statusCode: 403,
        code: 'OWNER_PROTECTED',
        message: 'Không thể chỉnh sửa hồ sơ Chủ nhà hàng bằng tài khoản hiện tại.',
      };
    }
    if (
      (existing.chuc_vu !== 'ChuNhaHang' && chucVu === 'ChuNhaHang') ||
      (existing.chuc_vu === 'ChuNhaHang' && chucVu !== 'ChuNhaHang')
    ) {
      return {
        ok: false,
        statusCode: 403,
        code: 'OWNER_ROLE_FORBIDDEN',
        message: 'Không được phép gán mới hoặc hạ chức vụ Chủ nhà hàng.',
      };
    }
    if (existing.chuc_vu === 'ChuNhaHang' && trangThai === 'DaNghiViec') {
      return {
        ok: false,
        statusCode: 400,
        code: 'OWNER_STATUS_FORBIDDEN',
        message: 'Không thể chuyển trạng thái Chủ nhà hàng sang Đã nghỉ việc.',
      };
    }

    const linkedAccount = next.tbl_tai_khoan.find(
      (tk) => tk.ma_nhan_vien === existing.ma_nhan_vien,
    );
    if (existing.chuc_vu !== chucVu && linkedAccount && actor.role !== 'Owner') {
      return {
        ok: false,
        statusCode: 403,
        code: 'ACCOUNT_ROLE_OWNER_ONLY',
        message:
          'Nhân sự này đã có tài khoản đăng nhập. Chỉ Chủ nhà hàng được phép thay đổi chức vụ/vai trò RBAC.',
      };
    }

    if (
      next.tbl_nhan_vien.some(
        (nv) => nv.ma_nhan_vien !== editId && nv.so_dien_thoai.replace(/\D/g, '') === phone,
      )
    ) {
      return {
        ok: false,
        statusCode: 409,
        code: 'DUPLICATE_PHONE',
        message: 'Số điện thoại đã thuộc về nhân viên khác.',
      };
    }
    if (
      next.tbl_nhan_vien.some(
        (nv) => nv.ma_nhan_vien !== editId && nv.cccd.replace(/\D/g, '') === cccd,
      )
    ) {
      return {
        ok: false,
        statusCode: 409,
        code: 'DUPLICATE_CCCD',
        message: 'Số CCCD đã thuộc về nhân viên khác.',
      };
    }

    existing.ho_ten = hoTen;
    existing.so_dien_thoai = phone;
    existing.cccd = cccd;
    existing.ngay_sinh = ngaySinh;
    existing.chuc_vu = chucVu;
    existing.luong_co_ban_ca = luongCa;
    existing.trang_thai_lam_viec = trangThai;

    if (linkedAccount) {
      const mappedRoleCode = POSITION_TO_ROLE[chucVu];
      const mappedRoleRow = next.tbl_vai_tro.find((r) => r.ten_vai_tro === mappedRoleCode);
      if (mappedRoleRow && actor.role === 'Owner') {
        linkedAccount.ma_vai_tro = mappedRoleRow.ma_vai_tro;
      }
      if (trangThai === 'DaNghiViec') {
        linkedAccount.trang_thai_khoa = true;
      }
    }

    return {
      ok: true,
      statusCode: 200,
      nextSnapshot: next,
      actionType: 'UPDATE_STAFF',
      message: `Đã cập nhật hồ sơ nhân viên "${existing.ho_ten}".`,
      resultData: existing,
    };
  }

  if (chucVu === 'ChuNhaHang') {
    return {
      ok: false,
      statusCode: 403,
      code: 'OWNER_ROLE_FORBIDDEN',
      message: 'Không được phép thêm mới hồ sơ chức vụ Chủ nhà hàng.',
    };
  }
  if (next.tbl_nhan_vien.some((nv) => nv.so_dien_thoai.replace(/\D/g, '') === phone)) {
    return {
      ok: false,
      statusCode: 409,
      code: 'DUPLICATE_PHONE',
      message: 'Số điện thoại đã tồn tại trong danh sách nhân viên.',
    };
  }
  if (next.tbl_nhan_vien.some((nv) => nv.cccd.replace(/\D/g, '') === cccd)) {
    return {
      ok: false,
      statusCode: 409,
      code: 'DUPLICATE_CCCD',
      message: 'Số CCCD đã tồn tại trong danh sách nhân viên.',
    };
  }

  const created: NhanVien = {
    ma_nhan_vien: makeShortId(
      'NV',
      next.tbl_nhan_vien.map((nv) => nv.ma_nhan_vien),
      20,
    ),
    ho_ten: hoTen,
    so_dien_thoai: phone,
    cccd,
    ngay_sinh: ngaySinh,
    chuc_vu: chucVu,
    luong_co_ban_ca: luongCa,
    trang_thai_lam_viec: trangThai,
  };
  next.tbl_nhan_vien.push(created);

  return {
    ok: true,
    statusCode: 201,
    nextSnapshot: next,
    actionType: 'CREATE_STAFF',
    message: `Đã thêm hồ sơ nhân viên "${created.ho_ten}" (${created.ma_nhan_vien}).`,
    resultData: created,
  };
}

export function upsertShiftDefinitionInSnapshot(
  snapshot: DatabaseSnapshot,
  actor: AuthUser,
  input: UpsertShiftDefinitionInput,
): RestOpResult<CaLamViec> {
  const denied = requireRoleGuard(
    actor,
    ['Owner', 'Manager', 'HR'],
    'Chỉ Nhân sự (HR), Quản lý hoặc Chủ nhà hàng được phép quản lý khung ca làm việc.',
  );
  if (denied) return denied;

  const tenCa = String(input.ten_ca ?? '').trim();
  const start = normalizeSqlTime(String(input.gio_bat_dau ?? ''));
  const end = normalizeSqlTime(String(input.gio_ket_thuc ?? ''));
  const heSo = Number(input.he_so_luong_ca);
  const moTa = input.mo_ta ? String(input.mo_ta).trim().slice(0, 255) : null;

  if (tenCa.length < 2 || tenCa.length > 50) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Tên ca làm việc phải từ 2 đến 50 ký tự.',
    };
  }
  if (!start || !end) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Giờ bắt đầu/kết thúc phải đúng định dạng HH:mm (vd: 06:00).',
    };
  }
  if (start === end) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Giờ kết thúc phải khác giờ bắt đầu.',
    };
  }
  if (!Number.isFinite(heSo) || heSo < 1 || heSo > 5) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Hệ số lương ca phải từ 1.0 đến 5.0.',
    };
  }

  const next = structuredClone(snapshot);
  const roundedRate = Number(heSo.toFixed(2));
  const rawId = String(input.ma_ca ?? '').trim().toUpperCase();
  const existing = rawId
    ? next.tbl_ca_lam_viec.find((c) => c.ma_ca.toUpperCase() === rawId)
    : undefined;

  if (existing) {
    if (
      next.tbl_ca_lam_viec.some(
        (c) =>
          c.ma_ca !== existing.ma_ca &&
          c.ten_ca.trim().toLowerCase() === tenCa.toLowerCase(),
      )
    ) {
      return {
        ok: false,
        statusCode: 409,
        code: 'DUPLICATE_SHIFT_NAME',
        message: `Tên ca "${tenCa}" đã tồn tại.`,
      };
    }

    existing.ten_ca = tenCa;
    existing.gio_bat_dau = start;
    existing.gio_ket_thuc = end;
    existing.he_so_luong_ca = roundedRate;
    existing.mo_ta = moTa;

    return {
      ok: true,
      statusCode: 200,
      nextSnapshot: next,
      actionType: 'UPDATE_SHIFT_DEFINITION',
      message: `Đã cập nhật khung ca "${existing.ten_ca}".`,
      resultData: existing,
    };
  }

  if (next.tbl_ca_lam_viec.some((c) => c.ten_ca.trim().toLowerCase() === tenCa.toLowerCase())) {
    return {
      ok: false,
      statusCode: 409,
      code: 'DUPLICATE_SHIFT_NAME',
      message: `Tên ca "${tenCa}" đã tồn tại.`,
    };
  }

  let maCa = rawId;
  if (maCa) {
    if (!/^[A-Z0-9_-]{2,20}$/.test(maCa)) {
      return {
        ok: false,
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Mã ca gồm 2–20 ký tự chữ hoa, số, dấu gạch ngang hoặc gạch dưới.',
      };
    }
  } else {
    maCa = makeShortId(
      'CA',
      next.tbl_ca_lam_viec.map((c) => c.ma_ca),
      20,
    );
  }

  const created: CaLamViec = {
    ma_ca: maCa,
    ten_ca: tenCa,
    gio_bat_dau: start,
    gio_ket_thuc: end,
    he_so_luong_ca: roundedRate,
    mo_ta: moTa,
  };
  next.tbl_ca_lam_viec.push(created);

  return {
    ok: true,
    statusCode: 201,
    nextSnapshot: next,
    actionType: 'CREATE_SHIFT_DEFINITION',
    message: `Đã thêm khung ca "${created.ten_ca}" (${created.ma_ca}).`,
    resultData: created,
  };
}

export function settleMonthlyPayrollInSnapshot(
  snapshot: DatabaseSnapshot,
  actor: AuthUser,
  input: SettlePayrollInput,
  referenceDate?: string,
): RestOpResult<{ thang_nam: string; settledCount: number; totalDisbursed: number }> {
  const denied = requireRoleGuard(
    actor,
    ['Owner', 'HR'],
    'Chỉ Chủ nhà hàng hoặc Nhân sự (HR) được phép chốt và chi trả bảng lương tháng.',
  );
  if (denied) return denied;

  const thangNam = String(input.thang_nam ?? '').trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(thangNam)) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Kỳ lương phải đúng định dạng YYYY-MM (vd: 2026-11).',
    };
  }
  const fundChannel =
    input.hinh_thuc_quy && VALID_FUND_CHANNELS.includes(input.hinh_thuc_quy)
      ? input.hinh_thuc_quy
      : 'TaiKhoanNganHang';

  const next = structuredClone(snapshot);
  const shiftMap = new Map(next.tbl_ca_lam_viec.map((c) => [c.ma_ca, c]));
  const rateOf = (maCa: string) => shiftMap.get(maCa)?.he_so_luong_ca ?? 1;
  const nowSql = toSqlNow();
  const todayIso =
    referenceDate && isValidIsoDate(referenceDate) ? referenceDate.trim() : nowSql.slice(0, 10);

  const activeStaff = next.tbl_nhan_vien.filter((nv) => nv.trang_thai_lam_viec !== 'DaNghiViec');
  let settledCount = 0;
  let totalDisbursed = 0;

  for (const nv of activeStaff) {
    const existing = next.tbl_bang_luong.find(
      (b) => b.ma_nhan_vien === nv.ma_nhan_vien && b.thang_nam === thangNam,
    );
    if (existing?.ngay_chi_tra) continue;

    const approvedLeaves = next.tbl_don_nghi_phep.filter(
      (d) =>
        d.ma_nhan_vien === nv.ma_nhan_vien &&
        d.ngay_nghi.startsWith(thangNam) &&
        d.trang_thai_duyet === 'DaDuyet',
    );

    if (existing) {
      const newlySynced = approvedLeaves.filter((d) => d.ngay_nghi >= todayIso);
      const extraDeduction = newlySynced.reduce(
        (sum, d) => sum + Math.round(nv.luong_co_ban_ca * rateOf(d.ma_ca_nghi)),
        0,
      );
      const netPay = Math.max(0, Number(existing.tong_luong_thuc_linh) - extraDeduction);
      existing.so_ngay_da_nghi = existing.so_ngay_da_nghi + newlySynced.length;
      existing.tong_luong_thuc_linh = netPay;
      existing.ngay_chi_tra = nowSql;
      settledCount += 1;
      totalDisbursed += netPay;
      continue;
    }

    const shifts = next.tbl_phan_cong_ca.filter(
      (pc) =>
        pc.ma_nhan_vien === nv.ma_nhan_vien &&
        pc.ngay_lam_viec.startsWith(thangNam) &&
        pc.trang_thai_ca !== 'VangCoPhep' &&
        pc.trang_thai_ca !== 'VangKhongPhep',
    );
    if (shifts.length === 0) continue;

    const sang = shifts.filter((s) => s.ma_ca === 'CA-SANG').length;
    const chieu = shifts.filter((s) => s.ma_ca === 'CA-CHIEU').length;
    const toi = shifts.filter((s) => s.ma_ca === 'CA-TOI').length;
    const gross = shifts.reduce((sum, s) => sum + Math.round(nv.luong_co_ban_ca * rateOf(s.ma_ca)), 0);
    const leaveDed = approvedLeaves.reduce(
      (sum, d) => sum + Math.round(nv.luong_co_ban_ca * rateOf(d.ma_ca_nghi)),
      0,
    );
    const netPay = Math.max(0, gross - leaveDed);

    const row: BangLuong = {
      ma_bang_luong: makeShortId(
        'BL',
        next.tbl_bang_luong.map((b) => b.ma_bang_luong),
        30,
      ),
      ma_nhan_vien: nv.ma_nhan_vien,
      thang_nam: thangNam,
      tong_so_ca: shifts.length,
      so_ca_sang: sang,
      so_ca_chieu: chieu,
      so_ca_toi: toi,
      so_ngay_da_nghi: approvedLeaves.length,
      tien_phu_cap: 0,
      tong_luong_thuc_linh: netPay,
      ngay_chi_tra: nowSql,
    };
    next.tbl_bang_luong.push(row);
    settledCount += 1;
    totalDisbursed += netPay;
  }

  if (settledCount === 0) {
    return {
      ok: false,
      statusCode: 409,
      code: 'PAYROLL_ALREADY_SETTLED',
      message: `Bảng lương kỳ ${thangNam} không có nhân sự chưa chi trả hoặc chưa có ca trực nào.`,
    };
  }

  if (totalDisbursed > 0) {
    appendLedgerEntry(next, {
      loai_thu_chi: 'ChiLuong',
      so_tien: totalDisbursed,
      hinh_thuc_quy: fundChannel,
      ma_chung_tu_goc: `BL-${thangNam}`,
      dien_giai: `Chi trả bảng lương tháng ${thangNam} cho ${settledCount} nhân viên`,
    });
  }

  return {
    ok: true,
    statusCode: 200,
    nextSnapshot: next,
    actionType: 'SETTLE_PAYROLL',
    message: `Đã chốt và chi trả lương kỳ ${thangNam} cho ${settledCount} nhân viên (${totalDisbursed.toLocaleString('vi-VN')}đ).`,
    resultData: { thang_nam: thangNam, settledCount, totalDisbursed },
  };
}

// ============================================================================
// 5. ĐỘC QUYỀN CHỦ NHÀ HÀNG: SỔ QUỸ TAY, TRẢ NỢ NCC, KIỂM KÊ KHO, SỬA TÀI KHOẢN
// ============================================================================

export function recordCashflowEntryInSnapshot(
  snapshot: DatabaseSnapshot,
  actor: AuthUser,
  input: ManualCashflowInput,
): RestOpResult<SoQuyDongTien> {
  const denied = requireRoleGuard(
    actor,
    ['Owner'],
    '[CHẶN BẢO MẬT 403 - FR-19] Chỉ Chủ nhà hàng được phép ghi bút toán thủ công vào Sổ quỹ.',
  );
  if (denied) return denied;

  const loai = input.loai_thu_chi;
  const hinhThuc = input.hinh_thuc_quy;
  const amount = Math.round(Number(input.so_tien));
  const dienGiai = String(input.dien_giai ?? '').trim();
  const chungTu = input.ma_chung_tu_goc ? String(input.ma_chung_tu_goc).trim().slice(0, 35) : null;

  if (!VALID_CASHFLOW_TYPES.includes(loai)) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Loại giao dịch thu/chi không hợp lệ.',
    };
  }
  if (!VALID_FUND_CHANNELS.includes(hinhThuc)) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Kênh quỹ phải là Tiền mặt hoặc Tài khoản ngân hàng.',
    };
  }
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000_000) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Số tiền giao dịch phải lớn hơn 0đ.',
    };
  }
  if (dienGiai.length < 3 || dienGiai.length > 255) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Diễn giải bút toán phải từ 3 đến 255 ký tự.',
    };
  }

  const next = structuredClone(snapshot);
  const created = appendLedgerEntry(next, {
    loai_thu_chi: loai,
    so_tien: amount,
    hinh_thuc_quy: hinhThuc,
    ma_chung_tu_goc: chungTu,
    dien_giai: dienGiai,
  });

  return {
    ok: true,
    statusCode: 201,
    nextSnapshot: next,
    actionType: 'RECORD_CASHFLOW',
    message: `Đã ghi bút toán ${created.ma_giao_dich_quy} (${amount.toLocaleString('vi-VN')}đ).`,
    resultData: created,
  };
}

export function createSupplierInSnapshot(
  snapshot: DatabaseSnapshot,
  actor: AuthUser,
  input: CreateSupplierInput,
): RestOpResult<NhaCungCap> {
  const denied = requireRoleGuard(
    actor,
    ['Owner'],
    '[CHẶN BẢO MẬT 403 - FR-19] Chỉ Chủ nhà hàng được phép thêm nhà cung cấp.',
  );
  if (denied) return denied;

  const tenNcc = String(input.ten_nha_cung_cap ?? '').trim();
  const nguoiLienHe = String(input.nguoi_lien_he ?? '').trim();
  const phone = String(input.so_dien_thoai ?? '')
    .trim()
    .replace(/[\s.-]/g, '');
  const diaChi = input.dia_chi ? String(input.dia_chi).trim() : null;
  const soTaiKhoan = input.so_tai_khoan ? String(input.so_tai_khoan).trim() : null;
  const rawDebt =
    input.cong_no_hien_tai === undefined ||
    input.cong_no_hien_tai === null ||
    String(input.cong_no_hien_tai).trim() === ''
      ? 0
      : Number(input.cong_no_hien_tai);

  if (tenNcc.length < 2 || tenNcc.length > 150) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Tên nhà cung cấp phải từ 2 đến 150 ký tự.',
    };
  }
  if (nguoiLienHe.length < 2 || nguoiLienHe.length > 100) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Tên người liên hệ phải từ 2 đến 100 ký tự.',
    };
  }
  if (!/^\d{9,15}$/.test(phone)) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Số điện thoại nhà cung cấp phải gồm 9–15 chữ số.',
    };
  }
  if (diaChi && diaChi.length > 255) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Địa chỉ nhà cung cấp không được vượt quá 255 ký tự.',
    };
  }
  if (soTaiKhoan && soTaiKhoan.length > 50) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Số tài khoản ngân hàng không được vượt quá 50 ký tự.',
    };
  }
  if (!Number.isFinite(rawDebt) || rawDebt < 0) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Công nợ đầu kỳ phải là số không âm.',
    };
  }

  const next = structuredClone(snapshot);
  const existingCodes = next.tbl_nha_cung_cap.map((s) => s.ma_nha_cung_cap);
  const requestedCode = String(input.ma_nha_cung_cap ?? '')
    .trim()
    .toUpperCase();
  let maNcc = requestedCode;
  if (maNcc) {
    if (!/^[A-Z0-9_-]{2,20}$/.test(maNcc)) {
      return {
        ok: false,
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Mã nhà cung cấp chỉ gồm chữ, số, dấu gạch ngang/dưới (2–20 ký tự).',
      };
    }
    if (existingCodes.some((c) => c.toUpperCase() === maNcc)) {
      return {
        ok: false,
        statusCode: 409,
        code: 'DUPLICATE_SUPPLIER_CODE',
        message: `Mã nhà cung cấp "${maNcc}" đã tồn tại.`,
      };
    }
  } else {
    const seqCandidate = `NCC-${String(next.tbl_nha_cung_cap.length + 1).padStart(2, '0')}`;
    maNcc = existingCodes.some((c) => c.toUpperCase() === seqCandidate)
      ? makeShortId('NCC', existingCodes, 20)
      : seqCandidate;
  }

  if (
    next.tbl_nha_cung_cap.some(
      (s) => s.so_dien_thoai.replace(/[\s.-]/g, '') === phone,
    )
  ) {
    return {
      ok: false,
      statusCode: 409,
      code: 'DUPLICATE_SUPPLIER_PHONE',
      message: `Số điện thoại "${phone}" đã thuộc về một nhà cung cấp khác.`,
    };
  }
  if (
    next.tbl_nha_cung_cap.some(
      (s) => s.ten_nha_cung_cap.trim().toLowerCase() === tenNcc.toLowerCase(),
    )
  ) {
    return {
      ok: false,
      statusCode: 409,
      code: 'DUPLICATE_SUPPLIER_NAME',
      message: `Nhà cung cấp "${tenNcc}" đã tồn tại trong danh mục.`,
    };
  }

  const created: NhaCungCap = {
    ma_nha_cung_cap: maNcc,
    ten_nha_cung_cap: tenNcc,
    nguoi_lien_he: nguoiLienHe,
    so_dien_thoai: phone,
    dia_chi: diaChi || null,
    so_tai_khoan: soTaiKhoan || null,
    cong_no_hien_tai: Math.round(rawDebt),
  };
  next.tbl_nha_cung_cap.push(created);

  return {
    ok: true,
    statusCode: 201,
    nextSnapshot: next,
    actionType: 'CREATE_SUPPLIER',
    message: `Đã thêm nhà cung cấp "${created.ten_nha_cung_cap}" (${created.ma_nha_cung_cap}).`,
    resultData: created,
  };
}

export function paySupplierDebtInSnapshot(
  snapshot: DatabaseSnapshot,
  actor: AuthUser,
  maNhaCungCap: string,
  input: PaySupplierDebtInput,
): RestOpResult<{ ma_nha_cung_cap: string; paidAmount: number; remainingDebt: number }> {
  const denied = requireRoleGuard(
    actor,
    ['Owner'],
    '[CHẶN BẢO MẬT 403 - FR-19] Chỉ Chủ nhà hàng được phép thanh toán công nợ nhà cung cấp.',
  );
  if (denied) return denied;

  const amount = Math.round(Number(input.so_tien));
  const hinhThuc = input.hinh_thuc_quy;

  if (!VALID_FUND_CHANNELS.includes(hinhThuc)) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Kênh thanh toán phải là Tiền mặt hoặc Tài khoản ngân hàng.',
    };
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Số tiền thanh toán công nợ phải lớn hơn 0đ.',
    };
  }

  const next = structuredClone(snapshot);
  const supplier = next.tbl_nha_cung_cap.find((s) => s.ma_nha_cung_cap === maNhaCungCap);
  if (!supplier) {
    return {
      ok: false,
      statusCode: 404,
      code: 'SUPPLIER_NOT_FOUND',
      message: `Không tìm thấy nhà cung cấp ${maNhaCungCap}.`,
    };
  }

  const currentDebt = Math.round(Number(supplier.cong_no_hien_tai) || 0);
  if (currentDebt <= 0) {
    return {
      ok: false,
      statusCode: 409,
      code: 'NO_SUPPLIER_DEBT',
      message: `Nhà cung cấp "${supplier.ten_nha_cung_cap}" hiện không còn công nợ.`,
    };
  }
  if (amount > currentDebt) {
    return {
      ok: false,
      statusCode: 400,
      code: 'EXCEEDS_DEBT',
      message: `Số tiền thanh toán (${amount.toLocaleString('vi-VN')}đ) vượt quá công nợ hiện tại (${currentDebt.toLocaleString('vi-VN')}đ).`,
    };
  }

  supplier.cong_no_hien_tai = Math.max(0, currentDebt - amount);
  const note = String(input.dien_giai ?? '').trim();
  appendLedgerEntry(next, {
    loai_thu_chi: 'ChiNhapHang',
    so_tien: amount,
    hinh_thuc_quy: hinhThuc,
    ma_chung_tu_goc: supplier.ma_nha_cung_cap,
    dien_giai: note || `Thanh toán công nợ NCC ${supplier.ten_nha_cung_cap}`,
  });

  return {
    ok: true,
    statusCode: 200,
    nextSnapshot: next,
    actionType: 'PAY_SUPPLIER_DEBT',
    message: `Đã thanh toán ${amount.toLocaleString('vi-VN')}đ cho ${supplier.ten_nha_cung_cap} (còn nợ ${supplier.cong_no_hien_tai.toLocaleString('vi-VN')}đ).`,
    resultData: {
      ma_nha_cung_cap: supplier.ma_nha_cung_cap,
      paidAmount: amount,
      remainingDebt: supplier.cong_no_hien_tai,
    },
  };
}

export function adjustInventoryStockInSnapshot(
  snapshot: DatabaseSnapshot,
  actor: AuthUser,
  input: AdjustInventoryInput,
): RestOpResult<{ ma_nguyen_lieu: string; previousQty: number; newQty: number; deltaQty: number }> {
  const denied = requireRoleGuard(
    actor,
    ['Owner'],
    '[CHẶN BẢO MẬT 403 - FR-19] Chỉ Chủ nhà hàng được phép kiểm kê và điều chỉnh tồn kho.',
  );
  if (denied) return denied;

  const maNl = String(input.ma_nguyen_lieu ?? '').trim();
  const nextQty = Number(input.so_luong_ton_kho);
  const nextMin =
    input.nguong_ton_toi_thieu !== undefined && input.nguong_ton_toi_thieu !== ''
      ? Number(input.nguong_ton_toi_thieu)
      : undefined;

  if (!maNl) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Vui lòng chọn nguyên liệu cần kiểm kê.',
    };
  }
  if (!Number.isFinite(nextQty) || nextQty < 0 || nextQty > 1_000_000) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Số lượng tồn kho thực tế phải từ 0 trở lên.',
    };
  }
  if (nextMin !== undefined && (!Number.isFinite(nextMin) || nextMin < 0 || nextMin > 1_000_000)) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Ngưỡng tồn tối thiểu phải từ 0 trở lên.',
    };
  }
  if (
    input.han_su_dung !== undefined &&
    input.han_su_dung !== null &&
    input.han_su_dung.trim() !== '' &&
    !isValidIsoDate(input.han_su_dung)
  ) {
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Hạn sử dụng phải đúng định dạng YYYY-MM-DD.',
    };
  }

  const next = structuredClone(snapshot);
  const item = next.tbl_nguyen_lieu.find((nl) => nl.ma_nguyen_lieu === maNl);
  if (!item) {
    return {
      ok: false,
      statusCode: 404,
      code: 'INGREDIENT_NOT_FOUND',
      message: `Không tìm thấy nguyên liệu ${maNl}.`,
    };
  }

  const previousQty = Number(item.so_luong_ton_kho);
  const roundedNewQty = Number(nextQty.toFixed(3));
  const deltaQty = Number((roundedNewQty - previousQty).toFixed(3));

  item.so_luong_ton_kho = roundedNewQty;
  if (nextMin !== undefined) {
    item.nguong_ton_toi_thieu = Number(nextMin.toFixed(3));
  }
  if (input.han_su_dung !== undefined) {
    item.han_su_dung =
      input.han_su_dung && input.han_su_dung.trim() !== '' ? input.han_su_dung.trim() : null;
  }

  const sign = deltaQty > 0 ? `+${deltaQty}` : `${deltaQty}`;
  return {
    ok: true,
    statusCode: 200,
    nextSnapshot: next,
    actionType: 'ADJUST_INVENTORY_STOCK',
    message: `Đã cập nhật tồn kho "${item.ten_nguyen_lieu}": ${roundedNewQty} ${item.don_vi_tinh} (chênh lệch ${sign}).`,
    resultData: {
      ma_nguyen_lieu: item.ma_nguyen_lieu,
      previousQty,
      newQty: roundedNewQty,
      deltaQty,
    },
  };
}

export function updateAccountInSnapshot(
  snapshot: DatabaseSnapshot,
  actor: AuthUser,
  maTaiKhoan: string,
  input: UpdateAccountInput,
): RestOpResult<{ ma_tai_khoan: string; ma_vai_tro: string; trang_thai_khoa: boolean; passwordReset: boolean }> {
  const denied = requireRoleGuard(
    actor,
    ['Owner'],
    'Chỉ Chủ nhà hàng được phép cập nhật vai trò hoặc đặt lại mật khẩu tài khoản.',
  );
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const acc = next.tbl_tai_khoan.find((tk) => tk.ma_tai_khoan === maTaiKhoan);
  if (!acc) {
    return {
      ok: false,
      statusCode: 404,
      code: 'ACCOUNT_NOT_FOUND',
      message: `Không tìm thấy tài khoản ${maTaiKhoan}.`,
    };
  }

  const isSelf = acc.ma_tai_khoan === actor.ma_tai_khoan;
  const currentRoleRow = next.tbl_vai_tro.find((r) => r.ma_vai_tro === acc.ma_vai_tro);
  if (!isSelf && currentRoleRow?.ten_vai_tro === 'Owner') {
    return {
      ok: false,
      statusCode: 403,
      code: 'OWNER_PROTECTED',
      message: 'Không thể chỉnh sửa tài khoản Chủ nhà hàng khác.',
    };
  }

  if (input.trang_thai_khoa !== undefined) {
    if (isSelf && input.trang_thai_khoa) {
      return {
        ok: false,
        statusCode: 400,
        code: 'SELF_LOCK_FORBIDDEN',
        message: 'Không thể tự khóa tài khoản Chủ nhà hàng đang đăng nhập.',
      };
    }
    acc.trang_thai_khoa = Boolean(input.trang_thai_khoa);
  }

  if (input.ma_vai_tro !== undefined && input.ma_vai_tro.trim() !== '') {
    const nextRoleId = input.ma_vai_tro.trim();
    if (isSelf && nextRoleId !== acc.ma_vai_tro) {
      return {
        ok: false,
        statusCode: 400,
        code: 'SELF_ROLE_FORBIDDEN',
        message: 'Không thể tự hạ vai trò tài khoản Chủ nhà hàng đang đăng nhập.',
      };
    }
    const targetRole = next.tbl_vai_tro.find((r) => r.ma_vai_tro === nextRoleId);
    if (!targetRole || targetRole.ten_vai_tro === 'GuestQR') {
      return {
        ok: false,
        statusCode: 400,
        code: 'INVALID_ROLE',
        message: 'Vai trò RBAC được chọn không hợp lệ.',
      };
    }
    if (targetRole.ten_vai_tro === 'Owner' && !isSelf) {
      return {
        ok: false,
        statusCode: 403,
        code: 'OWNER_ROLE_FORBIDDEN',
        message: 'Không được phép cấp hoặc nâng quyền lên Chủ nhà hàng (Owner).',
      };
    }
    acc.ma_vai_tro = targetRole.ma_vai_tro;
    const staffRow = next.tbl_nhan_vien.find((nv) => nv.ma_nhan_vien === acc.ma_nhan_vien);
    if (staffRow) {
      staffRow.chuc_vu = ROLE_TO_POSITION[targetRole.ten_vai_tro];
    }
  }

  let passwordReset = false;
  if (input.new_password !== undefined && input.new_password.length > 0) {
    if (input.new_password.length < 6 || input.new_password.length > 64) {
      return {
        ok: false,
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Mật khẩu mới phải từ 6 đến 64 ký tự.',
      };
    }
    acc.mat_khau_hash = createSaltedPasswordHash(input.new_password);
    passwordReset = true;
  }

  return {
    ok: true,
    statusCode: 200,
    nextSnapshot: next,
    actionType: 'UPDATE_ACCOUNT',
    message: passwordReset
      ? `Đã cập nhật tài khoản @${acc.ten_dang_nhap} và đặt lại mật khẩu mới.`
      : `Đã cập nhật tài khoản @${acc.ten_dang_nhap}.`,
    resultData: {
      ma_tai_khoan: acc.ma_tai_khoan,
      ma_vai_tro: acc.ma_vai_tro,
      trang_thai_khoa: acc.trang_thai_khoa,
      passwordReset,
    },
  };
}

export { parseShiftHours };
