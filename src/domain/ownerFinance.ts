import type {
  CashflowType,
  DatabaseSnapshot,
  NguyenLieu,
  RoleCode,
  SoQuyDongTien,
} from '@/types/database';
import { getLocalIsoDate } from './businessRules';

export interface CashflowSummary {
  openingTotal: number;
  cashBalance: number;
  bankBalance: number;
  totalBalance: number;
  cashIn: number;
  cashOut: number;
  bankIn: number;
  bankOut: number;
  totalInflow: number;
  totalOutflow: number;
  billRevenue: number;
  depositInflow: number;
  netCashflow: number;
  netProfit: number;
  profitMarginPct: number;
  lastRecordedAt: string | null;
}

export interface EnrichedIngredient extends NguyenLieu {
  isLowStock: boolean;
  stockValue: number;
  supplierId: string | null;
  supplierName: string;
}

export interface ImportOrderInput {
  ma_nha_cung_cap: string;
  ma_nguyen_lieu: string;
  so_luong_nhap: number;
  don_gia_nhap: number;
  han_su_dung_lo: string;
  tien_da_thanh_toan: number;
  hinh_thuc_quy: 'TienMat' | 'TaiKhoanNganHang';
}

export interface ImportOrderValidationResult {
  valid: boolean;
  totalAmount: number;
  debtAmount: number;
  errors: Partial<Record<keyof ImportOrderInput, string>>;
}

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

export type StaffAccountField = keyof CreateStaffAccountInput;
export type StaffAccountFormErrors = Partial<Record<StaffAccountField, string>>;

export const ROLE_DEFAULT_SHIFT_SALARY: Record<Exclude<RoleCode, 'GuestQR'>, number> = {
  Owner: 500_000,
  Manager: 320_000,
  Waitstaff: 220_000,
  Kitchen: 320_000,
  Cashier: 240_000,
  HR: 280_000,
};

export function isCashflowInflow(type: CashflowType): boolean {
  return type === 'ThuHoaDon' || type === 'ThuTienCoc';
}

/** Trả về số dư sau giao dịch của bút toán mới nhất theo thời gian ghi sổ (không phụ thuộc thứ tự mảng). */
export function getLatestCashflowBalance(entries: SoQuyDongTien[], fallback = 0): number {
  if (entries.length === 0) return fallback;
  let latest = entries[0];
  for (let i = 1; i < entries.length; i += 1) {
    if (entries[i].ngay_ghi_so.localeCompare(latest.ngay_ghi_so) >= 0) {
      latest = entries[i];
    }
  }
  const balance = Number(latest.so_du_quy_sau_gd);
  return Number.isFinite(balance) ? balance : fallback;
}

export function getCashflowTypeLabel(type: CashflowType): string {
  switch (type) {
    case 'ThuHoaDon':
      return 'Thu hóa đơn';
    case 'ThuTienCoc':
      return 'Thu tiền cọc';
    case 'ChiNhapHang':
      return 'Chi nhập hàng';
    case 'ChiLuong':
      return 'Chi lương nhân sự';
    case 'ChiVanHanhKhac':
      return 'Chi vận hành khác';
  }
}

/** Tính toán tổng hợp Sổ quỹ dòng tiền tách Tiền mặt & Ngân hàng từ `tbl_so_quy_dong_tien`. */
export function calculateCashflowSummary(entries: SoQuyDongTien[]): CashflowSummary {
  if (entries.length === 0) {
    return {
      openingTotal: 0,
      cashBalance: 0,
      bankBalance: 0,
      totalBalance: 0,
      cashIn: 0,
      cashOut: 0,
      bankIn: 0,
      bankOut: 0,
      totalInflow: 0,
      totalOutflow: 0,
      billRevenue: 0,
      depositInflow: 0,
      netCashflow: 0,
      netProfit: 0,
      profitMarginPct: 0,
      lastRecordedAt: null,
    };
  }

  const chronological = [...entries].sort((a, b) => a.ngay_ghi_so.localeCompare(b.ngay_ghi_so));
  const first = chronological[0];
  const firstIn = isCashflowInflow(first.loai_thu_chi);
  const openingTotal = Math.max(
    0,
    Number(first.so_du_quy_sau_gd) - (firstIn ? Number(first.so_tien) : -Number(first.so_tien)),
  );
  // Đồng bộ tỷ trọng quỹ đầu kỳ với Web: 25% tiền mặt két, 75% tài khoản ngân hàng
  const openingCash = Math.round(openingTotal * 0.25);
  const openingBank = openingTotal - openingCash;

  let cashIn = 0;
  let cashOut = 0;
  let bankIn = 0;
  let bankOut = 0;
  let billRevenue = 0;
  let depositInflow = 0;
  let totalOutflow = 0;

  for (const tx of chronological) {
    const amount = Number(tx.so_tien) || 0;
    const isIn = isCashflowInflow(tx.loai_thu_chi);

    if (tx.hinh_thuc_quy === 'TienMat') {
      if (isIn) cashIn += amount;
      else cashOut += amount;
    } else {
      if (isIn) bankIn += amount;
      else bankOut += amount;
    }

    if (tx.loai_thu_chi === 'ThuHoaDon') billRevenue += amount;
    else if (tx.loai_thu_chi === 'ThuTienCoc') depositInflow += amount;
    else totalOutflow += amount;
  }

  const totalInflow = billRevenue + depositInflow;
  const cashBalance = openingCash + cashIn - cashOut;
  const bankBalance = openingBank + bankIn - bankOut;
  const totalBalance = Number(chronological[chronological.length - 1].so_du_quy_sau_gd);
  const netCashflow = totalInflow - totalOutflow;
  const netProfit = billRevenue - totalOutflow;
  const profitMarginPct =
    billRevenue > 0 ? Number(((netProfit / billRevenue) * 100).toFixed(1)) : 0;

  return {
    openingTotal,
    cashBalance,
    bankBalance,
    totalBalance,
    cashIn,
    cashOut,
    bankIn,
    bankOut,
    totalInflow,
    totalOutflow,
    billRevenue,
    depositInflow,
    netCashflow,
    netProfit,
    profitMarginPct,
    lastRecordedAt: chronological[chronological.length - 1].ngay_ghi_so,
  };
}

export function shortSupplierName(fullName: string): string {
  return fullName
    .replace(/^Công ty TNHH\s+/i, '')
    .replace(/^Nhà Phân Phối\s+/i, '')
    .trim();
}

export function enrichInventoryItems(snapshot: DatabaseSnapshot): EnrichedIngredient[] {
  const receiptMap = new Map(snapshot.tbl_phieu_nhap_hang.map((p) => [p.ma_phieu_nhap, p]));
  const supplierMap = new Map(snapshot.tbl_nha_cung_cap.map((c) => [c.ma_nha_cung_cap, c]));
  const latestSupplier = new Map<string, { ngayNhap: string; id: string; name: string }>();

  for (const line of snapshot.tbl_chi_tiet_phieu_nhap) {
    const receipt = receiptMap.get(line.ma_phieu_nhap);
    if (!receipt) continue;
    const supplier = supplierMap.get(receipt.ma_nha_cung_cap);
    if (!supplier) continue;

    const existing = latestSupplier.get(line.ma_nguyen_lieu);
    if (!existing || receipt.ngay_nhap >= existing.ngayNhap) {
      latestSupplier.set(line.ma_nguyen_lieu, {
        ngayNhap: receipt.ngay_nhap,
        id: supplier.ma_nha_cung_cap,
        name: shortSupplierName(supplier.ten_nha_cung_cap),
      });
    }
  }

  return snapshot.tbl_nguyen_lieu
    .map((nl) => {
      const sup = latestSupplier.get(nl.ma_nguyen_lieu);
      const qty = Number(nl.so_luong_ton_kho);
      const minQty = Number(nl.nguong_ton_toi_thieu);
      const price = Number(nl.don_gia_nhap_bq);

      return {
        ...nl,
        isLowStock: qty < minQty,
        stockValue: Math.round(qty * price),
        supplierId: sup?.id ?? null,
        supplierName: sup?.name ?? 'Chưa gắn phiếu nhập',
      };
    })
    .sort((a, b) => {
      if (a.isLowStock !== b.isLowStock) return a.isLowStock ? -1 : 1;
      return a.ten_nguyen_lieu.localeCompare(b.ten_nguyen_lieu);
    });
}

export function validateImportOrderInput(
  input: ImportOrderInput,
  todayIso = getLocalIsoDate(),
): ImportOrderValidationResult {
  const errors: Partial<Record<keyof ImportOrderInput, string>> = {};
  const qty = Number(input.so_luong_nhap);
  const price = Number(input.don_gia_nhap);
  const paid = Number(input.tien_da_thanh_toan);

  if (!input.ma_nha_cung_cap) errors.ma_nha_cung_cap = 'Vui lòng chọn nhà cung cấp.';
  if (!input.ma_nguyen_lieu) errors.ma_nguyen_lieu = 'Vui lòng chọn nguyên liệu nhập kho.';

  if (!Number.isFinite(qty) || qty <= 0) {
    errors.so_luong_nhap = 'Số lượng nhập phải lớn hơn 0.';
  }
  if (!Number.isFinite(price) || price <= 0) {
    errors.don_gia_nhap = 'Đơn giá nhập phải lớn hơn 0đ.';
  }

  const totalAmount =
    Number.isFinite(qty) && qty > 0 && Number.isFinite(price) && price > 0
      ? Math.round(qty * price)
      : 0;

  if (!Number.isFinite(paid) || paid < 0) {
    errors.tien_da_thanh_toan = 'Tiền thanh toán ngay không được âm.';
  } else if (totalAmount > 0 && paid > totalAmount) {
    errors.tien_da_thanh_toan = 'Tiền thanh toán ngay không được vượt quá tổng giá trị lô hàng.';
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.han_su_dung_lo.trim())) {
    errors.han_su_dung_lo = 'Nhập hạn sử dụng theo định dạng YYYY-MM-DD.';
  } else if (input.han_su_dung_lo.trim() <= todayIso) {
    errors.han_su_dung_lo = `Hạn sử dụng phải sau ngày hôm nay (${todayIso}).`;
  }

  const safePaid = Number.isFinite(paid) && paid > 0 ? Math.min(paid, totalAmount) : 0;

  return {
    valid: Object.keys(errors).length === 0,
    totalAmount,
    debtAmount: Math.max(0, totalAmount - safePaid),
    errors,
  };
}

const USERNAME_REGEX = /^[a-z0-9._-]{3,50}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(iso: string): boolean {
  if (!ISO_DATE_REGEX.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isAtLeastAge(birthIso: string, minAge: number, refIso: string): boolean {
  const [by, bm, bd] = birthIso.split('-').map(Number);
  const [ry, rm, rd] = refIso.split('-').map(Number);
  let age = ry - by;
  if (rm < bm || (rm === bm && rd < bd)) {
    age -= 1;
  }
  return age >= minAge && age <= 100;
}

/** Kiểm tra dữ liệu tạo tài khoản nhân viên phía client trước khi gọi POST /api/v1/staff. */
export function validateCreateStaffInput(
  raw: CreateStaffAccountInput,
  todayIso = getLocalIsoDate(),
): {
  valid: boolean;
  fieldErrors: StaffAccountFormErrors;
} {
  const fieldErrors: StaffAccountFormErrors = {};
  const hoTen = raw.ho_ten.trim();
  const phoneDigits = raw.so_dien_thoai.replace(/\D/g, '');
  const cccdDigits = raw.cccd.replace(/\D/g, '');
  const ngaySinh = raw.ngay_sinh.trim();
  const salary = Number(raw.luong_co_ban_ca);
  const username = raw.ten_dang_nhap.trim().toLowerCase();
  const password = raw.mat_khau;

  if (hoTen.length < 2 || hoTen.length > 100) {
    fieldErrors.ho_ten = 'Họ tên phải từ 2 đến 100 ký tự.';
  }
  if (phoneDigits.length < 9 || phoneDigits.length > 11) {
    fieldErrors.so_dien_thoai = 'Số điện thoại cần gồm 9 đến 11 chữ số.';
  }
  if (cccdDigits.length !== 9 && cccdDigits.length !== 12) {
    fieldErrors.cccd = 'Số CCCD/CMND phải gồm đúng 9 hoặc 12 chữ số.';
  }
  if (!isValidIsoDate(ngaySinh) || !isAtLeastAge(ngaySinh, 16, todayIso)) {
    fieldErrors.ngay_sinh = 'Ngày sinh cần nhập theo định dạng YYYY-MM-DD (đủ 16 tuổi trở lên).';
  }
  if (!raw.ma_vai_tro.trim()) {
    fieldErrors.ma_vai_tro = 'Vui lòng chọn vai trò RBAC.';
  }
  if (!Number.isFinite(salary) || salary <= 0 || salary > 50_000_000) {
    fieldErrors.luong_co_ban_ca = 'Lương cơ bản mỗi ca phải từ 1đ đến 50.000.000đ.';
  }
  if (!USERNAME_REGEX.test(username)) {
    fieldErrors.ten_dang_nhap =
      'Tên đăng nhập 3–50 ký tự (chữ thường, số, dấu chấm, gạch ngang hoặc gạch dưới).';
  }
  if (password.length < 6 || password.length > 64) {
    fieldErrors.mat_khau = 'Mật khẩu phải từ 6 đến 64 ký tự.';
  }
  if (raw.xac_nhan_mat_khau !== undefined && raw.xac_nhan_mat_khau !== password) {
    fieldErrors.xac_nhan_mat_khau = 'Xác nhận mật khẩu chưa khớp.';
  }

  return {
    valid: Object.keys(fieldErrors).length === 0,
    fieldErrors,
  };
}
