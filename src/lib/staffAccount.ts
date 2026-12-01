import type { DatabaseSnapshot, NhanVien, RoleCode, TaiKhoan } from '../types/database';
import { createSaltedPasswordHash, normalizePhoneDigits } from './auth';

export interface CreateStaffAccountInput {
  ho_ten: string;
  so_dien_thoai: string;
  cccd: string;
  ngay_sinh: string;
  ma_vai_tro: string;
  luong_co_ban_ca: number | string;
  ten_dang_nhap: string;
  mat_khau: string;
  xac_nhan_mat_khau?: string;
}

export type StaffAccountField =
  | 'ho_ten'
  | 'so_dien_thoai'
  | 'cccd'
  | 'ngay_sinh'
  | 'ma_vai_tro'
  | 'luong_co_ban_ca'
  | 'ten_dang_nhap'
  | 'mat_khau'
  | 'xac_nhan_mat_khau';

export type StaffAccountFormErrors = Partial<Record<StaffAccountField, string>>;

export type CreateStaffAccountResult =
  | {
      ok: true;
      staff: NhanVien;
      account: TaiKhoan;
      nextSnapshot: DatabaseSnapshot;
    }
  | {
      ok: false;
      statusCode: 400 | 409;
      code: 'VALIDATION_ERROR' | 'DUPLICATE_ENTRY';
      message: string;
      fieldErrors: StaffAccountFormErrors;
    };

export const ROLE_TO_CHUC_VU: Record<Exclude<RoleCode, 'GuestQR'>, NhanVien['chuc_vu']> = {
  Owner: 'ChuNhaHang',
  Manager: 'QuanLy',
  Waitstaff: 'PhucVu',
  Kitchen: 'Bep',
  Cashier: 'ThuNgan',
  HR: 'HR',
};

export const ROLE_TO_STAFF_PREFIX: Record<Exclude<RoleCode, 'GuestQR'>, string> = {
  Owner: 'NV-OWN',
  Manager: 'NV-MGR',
  Waitstaff: 'NV-PV',
  Kitchen: 'NV-BEP',
  Cashier: 'NV-TN',
  HR: 'NV-HR',
};

export const ROLE_DEFAULT_SHIFT_SALARY: Record<Exclude<RoleCode, 'GuestQR'>, number> = {
  Owner: 500000,
  Manager: 320000,
  Waitstaff: 220000,
  Kitchen: 320000,
  Cashier: 240000,
  HR: 280000,
};

const USERNAME_REGEX = /^[a-z0-9._-]{3,50}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidCalendarDate(isoDate: string): boolean {
  if (!ISO_DATE_REGEX.test(isoDate)) return false;
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return false;
  }
  const now = new Date();
  const minYear = now.getUTCFullYear() - 80;
  const maxDate = new Date(Date.UTC(now.getUTCFullYear() - 16, now.getUTCMonth(), now.getUTCDate()));
  return y >= minYear && date <= maxDate;
}

function formatMySqlDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function generateNextStaffId(existingIds: string[], role: Exclude<RoleCode, 'GuestQR'>): string {
  const prefix = ROLE_TO_STAFF_PREFIX[role];
  const existingSet = new Set(existingIds.map((id) => id.toUpperCase()));
  let maxNum = 0;
  for (const id of existingIds) {
    const match = id.toUpperCase().match(new RegExp(`^${prefix}(\\d+)$`));
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  let candidateNum = maxNum + 1;
  let candidate = `${prefix}${String(candidateNum).padStart(2, '0')}`;
  while (existingSet.has(candidate)) {
    candidateNum += 1;
    candidate = `${prefix}${String(candidateNum).padStart(2, '0')}`;
  }
  return candidate;
}

export function generateNextAccountId(existingIds: string[]): string {
  const existingSet = new Set(existingIds.map((id) => id.toUpperCase()));
  let maxNum = 0;
  for (const id of existingIds) {
    const match = id.toUpperCase().match(/^TK-(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  let candidateNum = maxNum + 1;
  let candidate = `TK-${String(candidateNum).padStart(2, '0')}`;
  while (existingSet.has(candidate)) {
    candidateNum += 1;
    candidate = `TK-${String(candidateNum).padStart(2, '0')}`;
  }
  return candidate;
}

export function createStaffAccountInSnapshot(
  snapshot: DatabaseSnapshot,
  raw: CreateStaffAccountInput,
  now = new Date(),
): CreateStaffAccountResult {
  const fieldErrors: StaffAccountFormErrors = {};

  const hoTen = String(raw.ho_ten ?? '').trim();
  const soDienThoai = normalizePhoneDigits(String(raw.so_dien_thoai ?? ''));
  const cccd = normalizePhoneDigits(String(raw.cccd ?? ''));
  const ngaySinh = String(raw.ngay_sinh ?? '').trim();
  const maVaiTro = String(raw.ma_vai_tro ?? '').trim();
  const luongCoBanCa = Number(raw.luong_co_ban_ca);
  const tenDangNhap = String(raw.ten_dang_nhap ?? '').trim().toLowerCase();
  const matKhau = String(raw.mat_khau ?? '');
  const hasConfirm = raw.xac_nhan_mat_khau !== undefined;
  const xacNhanMatKhau = String(raw.xac_nhan_mat_khau ?? '');

  if (hoTen.length < 2 || hoTen.length > 100) {
    fieldErrors.ho_ten = 'Họ tên phải từ 2 đến 100 ký tự.';
  }

  if (soDienThoai.length < 9 || soDienThoai.length > 11) {
    fieldErrors.so_dien_thoai = 'Số điện thoại cần gồm 9 đến 11 chữ số.';
  }

  if (cccd.length !== 9 && cccd.length !== 12) {
    fieldErrors.cccd = 'Số CCCD/CMND cần gồm đúng 9 hoặc 12 chữ số.';
  }

  if (!isValidCalendarDate(ngaySinh)) {
    fieldErrors.ngay_sinh = 'Ngày sinh không hợp lệ (nhân viên cần đủ 16 tuổi trở lên).';
  }

  const roleRow = snapshot.tbl_vai_tro.find((r) => r.ma_vai_tro === maVaiTro);
  if (!roleRow || roleRow.ten_vai_tro === 'GuestQR') {
    fieldErrors.ma_vai_tro = 'Vui lòng chọn vai trò RBAC hợp lệ.';
  } else if (roleRow.ten_vai_tro === 'Owner') {
    fieldErrors.ma_vai_tro = 'Không được phép tạo mới tài khoản Chủ nhà hàng (Owner).';
  }

  if (!Number.isFinite(luongCoBanCa) || luongCoBanCa <= 0 || luongCoBanCa > 50_000_000) {
    fieldErrors.luong_co_ban_ca = 'Lương cơ bản mỗi ca phải lớn hơn 0 và không vượt quá 50.000.000đ.';
  }

  if (!USERNAME_REGEX.test(tenDangNhap)) {
    fieldErrors.ten_dang_nhap =
      'Tên đăng nhập dài 3–50 ký tự, chỉ gồm chữ thường, số, dấu chấm, gạch ngang hoặc gạch dưới.';
  }

  if (matKhau.length < 6 || matKhau.length > 64) {
    fieldErrors.mat_khau = 'Mật khẩu phải từ 6 đến 64 ký tự.';
  }

  if (hasConfirm && xacNhanMatKhau !== matKhau) {
    fieldErrors.xac_nhan_mat_khau = 'Xác nhận mật khẩu chưa khớp.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    const firstMsg = Object.values(fieldErrors)[0] || 'Thông tin nhân sự chưa hợp lệ.';
    return {
      ok: false,
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: firstMsg,
      fieldErrors,
    };
  }

  const duplicateErrors: StaffAccountFormErrors = {};
  if (
    snapshot.tbl_tai_khoan.some(
      (tk) => tk.ten_dang_nhap.trim().toLowerCase() === tenDangNhap,
    )
  ) {
    duplicateErrors.ten_dang_nhap = `Tên đăng nhập "${tenDangNhap}" đã tồn tại.`;
  }

  if (
    snapshot.tbl_nhan_vien.some(
      (nv) => normalizePhoneDigits(nv.so_dien_thoai) === soDienThoai,
    )
  ) {
    duplicateErrors.so_dien_thoai = `Số điện thoại "${soDienThoai}" đã được sử dụng cho nhân viên khác.`;
  }

  if (
    snapshot.tbl_nhan_vien.some((nv) => normalizePhoneDigits(nv.cccd) === cccd)
  ) {
    duplicateErrors.cccd = `Số CCCD "${cccd}" đã tồn tại trong hồ sơ nhân sự.`;
  }

  if (Object.keys(duplicateErrors).length > 0) {
    const firstMsg = Object.values(duplicateErrors)[0] || 'Dữ liệu nhân sự bị trùng lặp.';
    return {
      ok: false,
      statusCode: 409,
      code: 'DUPLICATE_ENTRY',
      message: firstMsg,
      fieldErrors: duplicateErrors,
    };
  }

  const staffRole = roleRow!.ten_vai_tro as Exclude<RoleCode, 'GuestQR'>;
  const maNhanVien = generateNextStaffId(
    snapshot.tbl_nhan_vien.map((nv) => nv.ma_nhan_vien),
    staffRole,
  );
  const maTaiKhoan = generateNextAccountId(
    snapshot.tbl_tai_khoan.map((tk) => tk.ma_tai_khoan),
  );

  const staff: NhanVien = {
    ma_nhan_vien: maNhanVien,
    ho_ten: hoTen,
    so_dien_thoai: soDienThoai,
    cccd,
    ngay_sinh: ngaySinh,
    chuc_vu: ROLE_TO_CHUC_VU[staffRole],
    luong_co_ban_ca: Math.round(luongCoBanCa),
    trang_thai_lam_viec: 'DangLamViec',
  };

  const account: TaiKhoan = {
    ma_tai_khoan: maTaiKhoan,
    ten_dang_nhap: tenDangNhap,
    mat_khau_hash: createSaltedPasswordHash(matKhau),
    ma_nhan_vien: maNhanVien,
    ma_vai_tro: roleRow!.ma_vai_tro,
    ngay_kich_hoat: formatMySqlDateTime(now),
    trang_thai_khoa: false,
  };

  const nextSnapshot = structuredClone(snapshot);
  nextSnapshot.tbl_nhan_vien.push(staff);
  nextSnapshot.tbl_tai_khoan.push(account);

  return {
    ok: true,
    staff,
    account,
    nextSnapshot,
  };
}
