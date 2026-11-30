import type {
  CashflowType,
  DatabaseSnapshot,
  RoleCode,
  TingNotification,
} from '@/types/database';
import { createUniqueId, toLocalSqlTimestamp } from './dateUtils';

export interface ActorContext {
  role: RoleCode;
  ma_nhan_vien?: string;
  ma_tai_khoan?: string;
  ten_dang_nhap?: string;
}

export type MutationSuccess<T = unknown> = {
  ok: true;
  snapshot: DatabaseSnapshot;
  message: string;
  actionType: string;
  touchedTables: (keyof DatabaseSnapshot)[];
  tingAlert?: TingNotification;
  data?: T;
};

export type MutationFailure = {
  ok: false;
  statusCode: 400 | 401 | 403 | 404 | 409;
  code: string;
  message: string;
};

export type MutationResult<T = unknown> = MutationSuccess<T> | MutationFailure;

export function fail(
  statusCode: 400 | 401 | 403 | 404 | 409,
  code: string,
  message: string,
): MutationFailure {
  return { ok: false, statusCode, code, message };
}

export function requireActorRole(
  actor: ActorContext,
  allowedRoles: RoleCode[],
  customMessage?: string,
): MutationFailure | null {
  if (!allowedRoles.includes(actor.role)) {
    return fail(
      403,
      'RBAC_FORBIDDEN_403',
      customMessage || `[CHẶN BẢO MẬT 403] Vai trò '${actor.role}' không có quyền thực hiện thao tác này.`,
    );
  }
  return null;
}

const INFLOW_TYPES = new Set<CashflowType>(['ThuTienCoc', 'ThuHoaDon']);

/**
 * Ghi một bút toán mới vào `tbl_so_quy_dong_tien` dựa trên số dư thực tế mới nhất của hệ thống.
 * Tuyệt đối không dùng số dư fallback giả lập; số dư luôn nối tiếp từ bút toán liền trước.
 */
export function appendCashflowEntry(
  next: DatabaseSnapshot,
  input: {
    prefix: string;
    loai_thu_chi: CashflowType;
    so_tien: number;
    hinh_thuc_quy: 'TienMat' | 'TaiKhoanNganHang';
    ma_chung_tu_goc: string | null;
    dien_giai: string;
    timestamp?: string;
  },
): void {
  const amount = Math.round(Number(input.so_tien) || 0);
  if (amount <= 0) return;

  const sorted = [...next.tbl_so_quy_dong_tien].sort((a, b) =>
    a.ngay_ghi_so.localeCompare(b.ngay_ghi_so),
  );
  const currentBalance =
    sorted.length > 0 ? Number(sorted[sorted.length - 1].so_du_quy_sau_gd) : 0;
  const delta = INFLOW_TYPES.has(input.loai_thu_chi) ? amount : -amount;

  const id = createUniqueId(
    input.prefix,
    next.tbl_so_quy_dong_tien.map((sq) => sq.ma_giao_dich_quy),
    35,
  );

  next.tbl_so_quy_dong_tien.push({
    ma_giao_dich_quy: id,
    ngay_ghi_so: input.timestamp ?? toLocalSqlTimestamp(),
    loai_thu_chi: input.loai_thu_chi,
    so_tien: amount,
    hinh_thuc_quy: input.hinh_thuc_quy,
    ma_chung_tu_goc: input.ma_chung_tu_goc,
    so_du_quy_sau_gd: currentBalance + delta,
    dien_giai: input.dien_giai.slice(0, 255),
  });
}

/** Kiểm tra hai khoảng ngày/giờ trên cùng bàn có giao nhau (khung mặc định ±2 giờ) hay không. */
export function isReservationOverlapping(
  existingIso: string,
  candidateIso: string,
  windowMinutes = 120,
): boolean {
  const t1 = Date.parse(existingIso.replace(' ', 'T'));
  const t2 = Date.parse(candidateIso.replace(' ', 'T'));
  if (Number.isNaN(t1) || Number.isNaN(t2)) return existingIso.slice(0, 10) === candidateIso.slice(0, 10);
  return Math.abs(t1 - t2) < windowMinutes * 60_000;
}
