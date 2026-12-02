import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EMPTY_DATABASE_SNAPSHOT,
  type AuthUser,
  type DatabaseSnapshot,
} from '@/types/database';
import {
  applyAddArea,
  applyAddTable,
  applyAdjustInventoryStock,
  applyCancelReservation,
  applyCreateSupplier,
  applyDeleteArea,
  applyDeleteTable,
  applyPaySupplierDebt,
  applyRecordCashflowEntry,
  applySettleMonthlyPayroll,
  applyUpdateArea,
  applyUpdateTable,
  applyUpsertShiftDefinition,
  applyUpsertStaff,
  calculateMobilePayrollSummary,
  canManageSpaceRole,
  canSettlePayrollRole,
  formatDisplayDateVi,
  formatShiftTimeDisplay,
  getAvailablePayrollMonths,
  getStaffPositionLabel,
  getStaffStatusLabel,
  getTableTypeLabel,
  normalizeSqlTime,
  parseShiftHours,
  shortShiftName,
  validateUpdateAccountInput,
} from '@/domain/managementRules';
import { apiClient, isRestRouteUnavailableError } from '@/services/apiClient';

const mockSaveCachedSnapshot = vi.fn().mockResolvedValue(undefined);
const mockPlayActionImpact = vi.fn().mockResolvedValue(undefined);
const mockPlayErrorHaptic = vi.fn().mockResolvedValue(undefined);

vi.mock('@/services/storage', () => ({
  storageService: {
    loadAuthSession: vi.fn().mockResolvedValue(null),
    saveAuthSession: vi.fn().mockResolvedValue(undefined),
    loadCachedSnapshot: vi.fn().mockResolvedValue(null),
    saveCachedSnapshot: mockSaveCachedSnapshot,
    loadServerUrlOverride: vi.fn().mockResolvedValue(null),
    saveServerUrlOverride: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('@/services/tingFeedback', () => ({
  tingFeedback: {
    playTingHaptic: vi.fn().mockResolvedValue(undefined),
    playActionImpact: mockPlayActionImpact,
    playErrorHaptic: mockPlayErrorHaptic,
  },
}));

vi.mock('@/services/socketClient', () => ({
  socketService: {
    connect: vi.fn(),
    disconnect: vi.fn(),
    refreshAuth: vi.fn(),
  },
}));

const OWNER_USER: AuthUser = {
  ma_tai_khoan: 'TK-01',
  ten_dang_nhap: 'owner.quyn',
  ma_nhan_vien: 'NV-01',
  ho_ten: 'Lê Tấn Quyn',
  role: 'Owner',
  ma_vai_tro: 'VT-OWNER',
};

const MANAGER_USER: AuthUser = {
  ma_tai_khoan: 'TK-02',
  ten_dang_nhap: 'manager.thang',
  ma_nhan_vien: 'NV-02',
  ho_ten: 'Trần Quốc Thắng',
  role: 'Manager',
  ma_vai_tro: 'VT-MANAGER',
};

function createFixtureSnapshot(): DatabaseSnapshot {
  return {
    ...EMPTY_DATABASE_SNAPSHOT,
    tbl_khu_vuc: [
      {
        ma_khu_vuc: 'KV-T1',
        ten_khu_vuc: 'Sảnh Chính Tầng 1',
        suc_chua_toi_da: 60,
        mo_ta: 'Sảnh trung tâm',
        trang_thai: 'HoatDong',
      },
    ],
    tbl_ban: [
      {
        ma_ban: 'B-101',
        ten_ban: 'Bàn 101',
        ma_khu_vuc: 'KV-T1',
        loai_ban: 'Thuong',
        so_ghe: 4,
        ma_qr_code: 'QR-ACRMS-B-101',
        ma_ban_chinh: null,
        trang_thai_ban: 'DaDat',
      },
      {
        ma_ban: 'B-102',
        ten_ban: 'Bàn 102',
        ma_khu_vuc: 'KV-T1',
        loai_ban: 'VIP',
        so_ghe: 6,
        ma_qr_code: 'QR-ACRMS-B-102',
        ma_ban_chinh: null,
        trang_thai_ban: 'Trong',
      },
    ],
    tbl_khach_hang: [
      {
        ma_khach_hang: 'KH-01',
        ho_ten: 'Trần Minh Quân',
        so_dien_thoai: '0905111222',
        email: null,
        loai_khach: 'VIP',
        hang_the: 'Gold',
        diem_tich_luy: 300,
        ngay_tao: '2026-11-01 09:00:00',
      },
    ],
    tbl_phieu_dat_ban: [
      {
        ma_phieu_dat: 'PDB-01',
        ma_khach_hang: 'KH-01',
        ma_ban: 'B-101',
        thoi_gian_dat: '2026-11-24 10:00:00',
        thoi_gian_den: '2026-11-24 19:00:00',
        so_nguoi: 4,
        tien_dat_coc: 400_000,
        ghi_chu_tiec: 'Sinh nhật',
        trang_thai_dat: 'DaNhan',
      },
    ],
    tbl_nhan_vien: [
      {
        ma_nhan_vien: 'NV-01',
        ho_ten: 'Lê Tấn Quyn',
        so_dien_thoai: '0905000001',
        cccd: '048099000001',
        ngay_sinh: '1992-01-15',
        chuc_vu: 'ChuNhaHang',
        luong_co_ban_ca: 500_000,
        trang_thai_lam_viec: 'DangLamViec',
      },
      {
        ma_nhan_vien: 'NV-03',
        ho_ten: 'Nguyễn Văn Thiện',
        so_dien_thoai: '0905000003',
        cccd: '048099000003',
        ngay_sinh: '2000-03-10',
        chuc_vu: 'PhucVu',
        luong_co_ban_ca: 220_000,
        trang_thai_lam_viec: 'DangLamViec',
      },
    ],
    tbl_vai_tro: [
      {
        ma_vai_tro: 'VT-OWNER',
        ten_vai_tro: 'Owner',
        mo_ta_quyen_han: 'Toàn quyền',
        pham_vi_truy_cap: 'ALL',
      },
      {
        ma_vai_tro: 'VT-WAITSTAFF',
        ten_vai_tro: 'Waitstaff',
        mo_ta_quyen_han: 'Phục vụ',
        pham_vi_truy_cap: 'FLOOR',
      },
      {
        ma_vai_tro: 'VT-CASHIER',
        ten_vai_tro: 'Cashier',
        mo_ta_quyen_han: 'Thu ngân',
        pham_vi_truy_cap: 'CASHIER',
      },
      {
        ma_vai_tro: 'VT-QR',
        ten_vai_tro: 'GuestQR',
        mo_ta_quyen_han: 'Khách QR',
        pham_vi_truy_cap: 'QR',
      },
    ],
    tbl_tai_khoan: [
      {
        ma_tai_khoan: 'TK-01',
        ten_dang_nhap: 'owner.quyn',
        mat_khau_hash: '••••••••',
        ma_nhan_vien: 'NV-01',
        ma_vai_tro: 'VT-OWNER',
        ngay_kich_hoat: '2026-01-01 00:00:00',
        trang_thai_khoa: false,
      },
      {
        ma_tai_khoan: 'TK-03',
        ten_dang_nhap: 'waiter.thien',
        mat_khau_hash: '••••••••',
        ma_nhan_vien: 'NV-03',
        ma_vai_tro: 'VT-WAITSTAFF',
        ngay_kich_hoat: '2026-01-01 00:00:00',
        trang_thai_khoa: false,
      },
    ],
    tbl_ca_lam_viec: [
      {
        ma_ca: 'CA-SANG',
        ten_ca: 'Ca Sáng',
        gio_bat_dau: '06:00:00',
        gio_ket_thuc: '14:00:00',
        he_so_luong_ca: 1,
        mo_ta: 'Ca sáng',
      },
      {
        ma_ca: 'CA-TOI',
        ten_ca: 'Ca Tối',
        gio_bat_dau: '17:00:00',
        gio_ket_thuc: '23:00:00',
        he_so_luong_ca: 1.2,
        mo_ta: 'Ca tối',
      },
    ],
    tbl_phan_cong_ca: [
      {
        ma_phan_cong: 'PC-01',
        ma_nhan_vien: 'NV-03',
        ma_ca: 'CA-SANG',
        ngay_lam_viec: '2026-11-20',
        ma_khu_vuc_truc: 'KV-T1',
        gio_check_in: '2026-11-20 06:00:00',
        gio_check_out: '2026-11-20 14:00:00',
        trang_thai_ca: 'HoanThanh',
      },
      {
        ma_phan_cong: 'PC-02',
        ma_nhan_vien: 'NV-03',
        ma_ca: 'CA-TOI',
        ngay_lam_viec: '2026-11-21',
        ma_khu_vuc_truc: 'KV-T1',
        gio_check_in: '2026-11-21 17:00:00',
        gio_check_out: '2026-11-21 23:00:00',
        trang_thai_ca: 'HoanThanh',
      },
    ],
    tbl_don_nghi_phep: [
      {
        ma_don_nghi: 'NP-01',
        ma_nhan_vien: 'NV-03',
        ngay_nghi: '2026-11-25',
        ma_ca_nghi: 'CA-SANG',
        ly_do: 'Việc gia đình',
        ma_nv_thay_ca: null,
        trang_thai_duyet: 'DaDuyet',
        trang_thai_nghi: 'SapNghi',
      },
    ],
    tbl_bang_luong: [
      {
        ma_bang_luong: 'BL-01',
        ma_nhan_vien: 'NV-01',
        thang_nam: '2026-11',
        tong_so_ca: 10,
        so_ca_sang: 5,
        so_ca_chieu: 3,
        so_ca_toi: 2,
        so_ngay_da_nghi: 0,
        tien_phu_cap: 500_000,
        tong_luong_thuc_linh: 5_500_000,
        ngay_chi_tra: null,
      },
    ],
    tbl_nha_cung_cap: [
      {
        ma_nha_cung_cap: 'NCC-01',
        ten_nha_cung_cap: 'Công ty TNHH Hải Sản Biển Đông',
        nguoi_lien_he: 'Anh Hải',
        so_dien_thoai: '0905999888',
        dia_chi: 'Đà Nẵng',
        so_tai_khoan: '1900123456',
        cong_no_hien_tai: 3_000_000,
      },
    ],
    tbl_nguyen_lieu: [
      {
        ma_nguyen_lieu: 'NL-01',
        ten_nguyen_lieu: 'Cá hồi Na Uy',
        don_vi_tinh: 'Kg',
        so_luong_ton_kho: 8.5,
        nguong_ton_toi_thieu: 5,
        don_gia_nhap_bq: 450_000,
        han_su_dung: '2026-12-10',
      },
    ],
    tbl_so_quy_dong_tien: [
      {
        ma_giao_dich_quy: 'SQ-01',
        ngay_ghi_so: '2026-11-01 08:00:00',
        loai_thu_chi: 'ThuHoaDon',
        so_tien: 20_000_000,
        hinh_thuc_quy: 'TaiKhoanNganHang',
        ma_chung_tu_goc: 'HD-INIT',
        so_du_quy_sau_gd: 20_000_000,
        dien_giai: 'Số dư đầu kỳ',
      },
    ],
  };
}

describe('Mobile Management Rules — Floor, HR, Payroll & Owner Finance', () => {
  it('covers label helpers, role guards, and shift time parsers', () => {
    expect(getTableTypeLabel('Thuong')).toBe('Bàn thường');
    expect(getTableTypeLabel('VIP')).toBe('Phòng VIP');
    expect(getTableTypeLabel('BanDai')).toContain('Bàn dài');
    expect(getStaffPositionLabel('ChuNhaHang')).toBe('Chủ nhà hàng');
    expect(getStaffPositionLabel('Bep')).toBe('Bếp KDS');
    expect(getStaffStatusLabel('DangLamViec')).toBe('Đang làm việc');
    expect(getStaffStatusLabel('DaNghiViec')).toBe('Đã nghỉ việc');
    expect(canManageSpaceRole('Manager')).toBe(true);
    expect(canManageSpaceRole('Waitstaff')).toBe(false);
    expect(canSettlePayrollRole('HR')).toBe(true);
    expect(canSettlePayrollRole('Manager')).toBe(false);
    expect(normalizeSqlTime('8:30')).toBe('08:30:00');
    expect(normalizeSqlTime('25:99')).toBeNull();
    expect(parseShiftHours('22:00:00', '02:00:00')).toBe(4);
  });

  it('handles Area and Table CRUD with RBAC and referential integrity guards', () => {
    const snap = createFixtureSnapshot();
    expect(applyAddArea(snap, 'Waitstaff', { ten_khu_vuc: 'Sân thượng', suc_chua_toi_da: 30 }).ok).toBe(false);

    const addedArea = applyAddArea(snap, 'Manager', {
      ma_khu_vuc: 'KV-T2',
      ten_khu_vuc: 'Sân Thượng Tầng 2',
      suc_chua_toi_da: 35,
    });
    expect(addedArea.ok).toBe(true);
    if (!addedArea.ok) return;

    const updatedArea = applyUpdateArea(addedArea.nextSnapshot, 'Manager', 'KV-T2', {
      ten_khu_vuc: 'Sân Thượng Đèn Lồng',
      suc_chua_toi_da: 45,
      trang_thai: 'BaoTri',
    });
    expect(updatedArea.ok).toBe(true);
    if (!updatedArea.ok) return;

    // Cannot delete KV-T1 while it still has tables
    expect(applyDeleteArea(updatedArea.nextSnapshot, 'Owner', 'KV-T1').ok).toBe(false);
    // Empty KV-T2 deletes cleanly
    const delArea = applyDeleteArea(updatedArea.nextSnapshot, 'Manager', 'KV-T2');
    expect(delArea.ok).toBe(true);

    // Table CRUD
    const addedTable = applyAddTable(snap, 'Manager', {
      ma_ban: 'B-109',
      ten_ban: 'Bàn 109',
      ma_khu_vuc: 'KV-T1',
      loai_ban: 'VIP',
      so_ghe: 8,
    });
    expect(addedTable.ok).toBe(true);
    if (!addedTable.ok) return;

    const updTable = applyUpdateTable(addedTable.nextSnapshot, 'Manager', 'B-109', {
      ten_ban: 'Phòng VIP 109',
      ma_khu_vuc: 'KV-T1',
      loai_ban: 'BanDai',
      so_ghe: 12,
    });
    expect(updTable.ok).toBe(true);
    if (!updTable.ok) return;
    expect(updTable.resultData?.so_ghe).toBe(12);

    // Fresh table with no history deletes cleanly
    expect(applyDeleteTable(updTable.nextSnapshot, 'Manager', 'B-109').ok).toBe(true);
    // B-101 has reservation & DaDat status -> blocked
    expect(applyDeleteTable(updTable.nextSnapshot, 'Owner', 'B-101').ok).toBe(false);
  });

  it('cancels reservation with deposit refund and frees the reserved table', () => {
    const snap = createFixtureSnapshot();
    const res = applyCancelReservation(snap, 'Owner', 'PDB-01', {
      refundDeposit: true,
      hinh_thuc_quy: 'TienMat',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.nextSnapshot.tbl_ban.find((b) => b.ma_ban === 'B-101')?.trang_thai_ban).toBe('Trong');
    expect(res.nextSnapshot.tbl_phieu_dat_ban[0].trang_thai_dat).toBe('DaHuy');
    expect(res.nextSnapshot.tbl_so_quy_dong_tien).toHaveLength(2);
    expect(res.nextSnapshot.tbl_so_quy_dong_tien[1].so_du_quy_sau_gd).toBe(19_600_000);
  });

  it('upserts staff & shift definitions and calculates/settles monthly payroll', () => {
    const snap = createFixtureSnapshot();
    // Block creating ChuNhaHang
    expect(
      applyUpsertStaff(snap, 'HR', {
        ho_ten: 'Test Owner',
        so_dien_thoai: '0905123123',
        cccd: '048099111222',
        ngay_sinh: '1995-01-01',
        chuc_vu: 'ChuNhaHang',
        luong_co_ban_ca: 500_000,
      }).ok,
    ).toBe(false);

    const addedStaff = applyUpsertStaff(snap, 'HR', {
      ho_ten: 'Lê Hoàng Nam',
      so_dien_thoai: '0905123456',
      cccd: '048099123456',
      ngay_sinh: '1999-08-12',
      chuc_vu: 'Bep',
      luong_co_ban_ca: 310_000,
    });
    expect(addedStaff.ok).toBe(true);
    if (!addedStaff.ok || !addedStaff.resultData) return;

    const updatedStaff = applyUpsertStaff(
      addedStaff.nextSnapshot,
      'HR',
      {
        ho_ten: 'Lê Hoàng Nam (Phó bếp)',
        so_dien_thoai: '0905123456',
        cccd: '048099123456',
        ngay_sinh: '1999-08-12',
        chuc_vu: 'Bep',
        luong_co_ban_ca: 350_000,
      },
      addedStaff.resultData.ma_nhan_vien,
    );
    expect(updatedStaff.ok).toBe(true);
    if (!updatedStaff.ok) return;

    const shiftRes = applyUpsertShiftDefinition(updatedStaff.nextSnapshot, 'HR', {
      ma_ca: 'CA-CHIEU',
      ten_ca: 'Ca Chiều',
      gio_bat_dau: '14:00',
      gio_ket_thuc: '18:00',
      he_so_luong_ca: 1.1,
    });
    expect(shiftRes.ok).toBe(true);
    if (!shiftRes.ok) return;

    const months = getAvailablePayrollMonths(shiftRes.nextSnapshot, '2026-11-24');
    expect(months).toContain('2026-11');

    const summary = calculateMobilePayrollSummary(shiftRes.nextSnapshot, '2026-11', '2026-11-24');
    expect(summary.unpaidCount).toBe(2);
    expect(summary.totalNetPay).toBeGreaterThan(5_500_000);

    const settled = applySettleMonthlyPayroll(shiftRes.nextSnapshot, 'Owner', {
      thang_nam: '2026-11',
      hinh_thuc_quy: 'TaiKhoanNganHang',
    });
    expect(settled.ok).toBe(true);
    if (!settled.ok) return;
    expect(settled.resultData?.settledCount).toBe(2);
    expect(
      settled.nextSnapshot.tbl_so_quy_dong_tien.some((sq) => sq.loai_thu_chi === 'ChiLuong'),
    ).toBe(true);

    // Re-settling fails
    expect(
      applySettleMonthlyPayroll(settled.nextSnapshot, 'Owner', { thang_nam: '2026-11' }).ok,
    ).toBe(false);
  });

  it('validates Owner-only manual cashflow, supplier debt payment, stock audit, and account updates', () => {
    const snap = createFixtureSnapshot();
    expect(
      applyRecordCashflowEntry(snap, 'Manager', {
        loai_thu_chi: 'ChiVanHanhKhac',
        so_tien: 100_000,
        hinh_thuc_quy: 'TienMat',
        dien_giai: 'Không đủ quyền',
      }).ok,
    ).toBe(false);

    const cf = applyRecordCashflowEntry(snap, 'Owner', {
      loai_thu_chi: 'ChiVanHanhKhac',
      so_tien: 250_000,
      hinh_thuc_quy: 'TienMat',
      dien_giai: 'Mua gas bếp công nghiệp',
    });
    expect(cf.ok).toBe(true);
    if (!cf.ok) return;
    expect(cf.resultData?.so_du_quy_sau_gd).toBe(19_750_000);

    // Overpay blocked
    expect(
      applyPaySupplierDebt(cf.nextSnapshot, 'Owner', 'NCC-01', {
        so_tien: 5_000_000,
        hinh_thuc_quy: 'TaiKhoanNganHang',
      }).ok,
    ).toBe(false);

    const paid = applyPaySupplierDebt(cf.nextSnapshot, 'Owner', 'NCC-01', {
      so_tien: 1_500_000,
      hinh_thuc_quy: 'TaiKhoanNganHang',
    });
    expect(paid.ok).toBe(true);
    if (!paid.ok) return;
    expect(paid.resultData?.remainingDebt).toBe(1_500_000);

    const adj = applyAdjustInventoryStock(paid.nextSnapshot, 'Owner', {
      ma_nguyen_lieu: 'NL-01',
      so_luong_ton_kho: 12.25,
      nguong_ton_toi_thieu: 6,
      han_su_dung: '2026-12-20',
    });
    expect(adj.ok).toBe(true);
    if (!adj.ok) return;
    expect(adj.resultData?.deltaQty).toBe(3.75);

    // Account update validation: block promoting to Owner & self-lock
    expect(
      validateUpdateAccountInput(snap, 'TK-01', 'TK-03', { ma_vai_tro: 'VT-OWNER' }).ok,
    ).toBe(false);
    expect(
      validateUpdateAccountInput(snap, 'TK-01', 'TK-01', { trang_thai_khoa: true }).ok,
    ).toBe(false);
    expect(
      validateUpdateAccountInput(snap, 'TK-01', 'TK-03', {
        ma_vai_tro: 'VT-CASHIER',
        new_password: 'NewPassword2026',
      }).ok,
    ).toBe(true);
  });

  it('rejects invalid inputs across areas, tables, reservations, HR, payroll, and owner ops', () => {
    const snap = createFixtureSnapshot();
    expect(applyAddArea(snap, 'Owner', { ten_khu_vuc: 'A', suc_chua_toi_da: 20 }).ok).toBe(false);
    expect(applyAddArea(snap, 'Owner', { ten_khu_vuc: 'Sảnh Mới', suc_chua_toi_da: 0 }).ok).toBe(false);
    expect(applyAddArea(snap, 'Owner', { ten_khu_vuc: 'Sảnh Chính Tầng 1', suc_chua_toi_da: 20 }).ok).toBe(false);
    expect(applyAddArea(snap, 'Owner', { ma_khu_vuc: 'bad id!', ten_khu_vuc: 'Sảnh X', suc_chua_toi_da: 20 }).ok).toBe(false);
    expect(applyUpdateArea(snap, 'Owner', 'KV-MISSING', { ten_khu_vuc: 'Sảnh X', suc_chua_toi_da: 20 }).ok).toBe(false);
    expect(applyDeleteArea(snap, 'Owner', 'KV-MISSING').ok).toBe(false);

    expect(applyAddTable(snap, 'Owner', { ten_ban: 'B', ma_khu_vuc: 'KV-T1', loai_ban: 'Thuong', so_ghe: 4 }).ok).toBe(false);
    expect(applyAddTable(snap, 'Owner', { ten_ban: 'Bàn X', ma_khu_vuc: 'KV-T1', loai_ban: 'Thuong', so_ghe: 1 }).ok).toBe(false);
    expect(applyAddTable(snap, 'Owner', { ten_ban: 'Bàn X', ma_khu_vuc: 'KV-NONE', loai_ban: 'Thuong', so_ghe: 4 }).ok).toBe(false);
    expect(applyUpdateTable(snap, 'Owner', 'B-MISSING', { ten_ban: 'Bàn X', ma_khu_vuc: 'KV-T1', loai_ban: 'Thuong', so_ghe: 4 }).ok).toBe(false);
    expect(applyDeleteTable(snap, 'Owner', 'B-MISSING').ok).toBe(false);

    expect(applyCancelReservation(snap, 'Kitchen', 'PDB-01').ok).toBe(false);
    expect(applyCancelReservation(snap, 'Owner', 'PDB-MISSING').ok).toBe(false);

    expect(
      applyUpsertStaff(snap, 'Waitstaff', {
        ho_ten: 'A B',
        so_dien_thoai: '0905123456',
        cccd: '048099123456',
        ngay_sinh: '2000-01-01',
        chuc_vu: 'PhucVu',
        luong_co_ban_ca: 200_000,
      }).ok,
    ).toBe(false);
    expect(
      applyUpsertStaff(snap, 'HR', {
        ho_ten: 'A',
        so_dien_thoai: '123',
        cccd: '123',
        ngay_sinh: '2025-01-01',
        chuc_vu: 'PhucVu',
        luong_co_ban_ca: 0,
      }).ok,
    ).toBe(false);
    // Duplicate phone
    expect(
      applyUpsertStaff(snap, 'HR', {
        ho_ten: 'Trùng SĐT',
        so_dien_thoai: '0905000003',
        cccd: '048099888777',
        ngay_sinh: '1999-01-01',
        chuc_vu: 'PhucVu',
        luong_co_ban_ca: 200_000,
      }).ok,
    ).toBe(false);
    // Non-owner editing Owner staff blocked
    expect(
      applyUpsertStaff(
        snap,
        'HR',
        {
          ho_ten: 'Sửa Chủ',
          so_dien_thoai: '0905000001',
          cccd: '048099000001',
          ngay_sinh: '1992-01-15',
          chuc_vu: 'ChuNhaHang',
          luong_co_ban_ca: 500_000,
        },
        'NV-01',
      ).ok,
    ).toBe(false);

    // Shift definition validation & update existing
    expect(
      applyUpsertShiftDefinition(snap, 'HR', {
        ten_ca: 'Ca Lỗi',
        gio_bat_dau: '08:00',
        gio_ket_thuc: '08:00',
        he_so_luong_ca: 1,
      }).ok,
    ).toBe(false);
    expect(
      applyUpsertShiftDefinition(snap, 'HR', {
        ma_ca: 'CA-SANG',
        ten_ca: 'Ca Sáng Cập Nhật',
        gio_bat_dau: '06:30',
        gio_ket_thuc: '14:30',
        he_so_luong_ca: 1.05,
      }).ok,
    ).toBe(true);

    // Payroll invalid period & unauthorized
    expect(applySettleMonthlyPayroll(snap, 'Manager', { thang_nam: '2026-11' }).ok).toBe(false);
    expect(applySettleMonthlyPayroll(snap, 'Owner', { thang_nam: '2026-13' }).ok).toBe(false);

    // Owner cashflow, debt, stock & account invalid branches
    expect(
      applyRecordCashflowEntry(snap, 'Owner', {
        loai_thu_chi: 'ChiVanHanhKhac',
        so_tien: 0,
        hinh_thuc_quy: 'TienMat',
        dien_giai: 'Sai số tiền',
      }).ok,
    ).toBe(false);
    expect(
      applyRecordCashflowEntry(snap, 'Owner', {
        loai_thu_chi: 'ChiVanHanhKhac',
        so_tien: 100_000,
        hinh_thuc_quy: 'TienMat',
        dien_giai: 'AB',
      }).ok,
    ).toBe(false);
    expect(
      applyPaySupplierDebt(snap, 'Owner', 'NCC-NONE', {
        so_tien: 100_000,
        hinh_thuc_quy: 'TienMat',
      }).ok,
    ).toBe(false);
    expect(
      applyAdjustInventoryStock(snap, 'Owner', {
        ma_nguyen_lieu: 'NL-01',
        so_luong_ton_kho: -5,
      }).ok,
    ).toBe(false);
    expect(
      applyAdjustInventoryStock(snap, 'Owner', {
        ma_nguyen_lieu: 'NL-01',
        so_luong_ton_kho: 5,
        han_su_dung: '2026-02-31',
      }).ok,
    ).toBe(false);
    expect(validateUpdateAccountInput(snap, 'TK-01', 'TK-MISSING', {}).ok).toBe(false);
    expect(validateUpdateAccountInput(snap, 'TK-01', 'TK-03', { new_password: '123' }).ok).toBe(false);
    expect(validateUpdateAccountInput(snap, 'TK-01', 'TK-03', { ma_vai_tro: 'VT-QR' }).ok).toBe(false);
  });
});

describe('Mobile REST API Client & Store Fallback Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('distinguishes unavailable REST routes (404 route not found) from domain errors', () => {
    expect(
      isRestRouteUnavailableError({
        ok: false,
        status: 404,
        code: 'NOT_FOUND',
        message: 'API route not found',
        isNetworkError: false,
        isTimeout: false,
      }),
    ).toBe(true);

    expect(
      isRestRouteUnavailableError({
        ok: false,
        status: 404,
        code: 'AREA_NOT_FOUND',
        message: 'Không tìm thấy khu vực KV-99.',
        isNetworkError: false,
        isTimeout: false,
      }),
    ).toBe(false);

    expect(
      isRestRouteUnavailableError({
        ok: false,
        status: 403,
        code: 'RBAC_FORBIDDEN_403',
        message: 'Forbidden',
        isNetworkError: false,
        isTimeout: false,
      }),
    ).toBe(false);
  });

  it('calls new REST endpoints with correct HTTP verbs, paths, and Bearer tokens', async () => {
    const mockFetch = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            data: {
              snapshot: createFixtureSnapshot(),
              actionType: 'TEST',
              message: 'OK',
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );

    const opts = { fetchImpl: mockFetch as unknown as typeof fetch };
    const base = 'https://ac-rms-asian-restaurant.onrender.com';

    await apiClient.createArea(base, 'tok', { ten_khu_vuc: 'Sân vườn', suc_chua_toi_da: 20 }, opts);
    await apiClient.updateArea(base, 'tok', 'KV-T1', { ten_khu_vuc: 'Sảnh 1', suc_chua_toi_da: 50 }, opts);
    await apiClient.deleteArea(base, 'tok', 'KV-T2', opts);
    await apiClient.createTable(base, 'tok', { ten_ban: 'B-9', ma_khu_vuc: 'KV-T1', loai_ban: 'Thuong', so_ghe: 4 }, opts);
    await apiClient.updateTable(base, 'tok', 'B-102', { ten_ban: 'B-102B', ma_khu_vuc: 'KV-T1', loai_ban: 'VIP', so_ghe: 6 }, opts);
    await apiClient.deleteTable(base, 'tok', 'B-102', opts);
    await apiClient.cancelReservation(base, 'tok', 'PDB-01', { refundDeposit: true }, opts);
    await apiClient.upsertStaff(base, 'tok', { ho_ten: 'A', so_dien_thoai: '0905111222', cccd: '048099000111', ngay_sinh: '2000-01-01', chuc_vu: 'PhucVu', luong_co_ban_ca: 200000 }, undefined, opts);
    await apiClient.upsertStaff(base, 'tok', { ho_ten: 'A', so_dien_thoai: '0905111222', cccd: '048099000111', ngay_sinh: '2000-01-01', chuc_vu: 'PhucVu', luong_co_ban_ca: 200000 }, 'NV-03', opts);
    await apiClient.upsertShiftDefinition(base, 'tok', { ten_ca: 'Ca Gãy', gio_bat_dau: '10:00', gio_ket_thuc: '14:00', he_so_luong_ca: 1.1 }, opts);
    await apiClient.settleMonthlyPayroll(base, 'tok', { thang_nam: '2026-11' }, opts);
    await apiClient.recordCashflowEntry(base, 'tok', { loai_thu_chi: 'ChiVanHanhKhac', so_tien: 100000, hinh_thuc_quy: 'TienMat', dien_giai: 'Test' }, opts);
    await apiClient.paySupplierDebt(base, 'tok', 'NCC-01', { so_tien: 500000, hinh_thuc_quy: 'TaiKhoanNganHang' }, opts);
    await apiClient.adjustInventoryStock(base, 'tok', { ma_nguyen_lieu: 'NL-01', so_luong_ton_kho: 10 }, opts);
    await apiClient.updateAccount(base, 'tok', 'TK-03', { ma_vai_tro: 'VT-CASHIER' }, opts);

    expect(mockFetch).toHaveBeenCalledTimes(15);
    expect(mockFetch.mock.calls[0][0]).toBe(`${base}/api/v1/areas`);
    expect(mockFetch.mock.calls[6][0]).toBe(`${base}/api/v1/reservations/PDB-01/cancel`);
    expect(mockFetch.mock.calls[14][0]).toBe(`${base}/api/v1/accounts/TK-03`);
    expect(mockFetch.mock.calls[14][1]?.method).toBe('PATCH');
  });

  it('uses authoritative REST response first and falls back to /api/v1/sync only when route is 404 unavailable', async () => {
    const { useMobileStore } = await import('@/store/useMobileStore');
    const baseSnap = createFixtureSnapshot();
    useMobileStore.setState({
      apiBaseUrl: 'https://example.test',
      authUser: OWNER_USER,
      authToken: 'jwt-owner',
      isOffline: false,
      snapshot: baseSnap,
    });

    const syncSpy = vi.spyOn(apiClient, 'syncSnapshot').mockResolvedValue({
      ok: true,
      status: 200,
      data: { status: 'synced' },
    });

    // Case 1: REST returns 201 -> applies server snapshot without calling /api/v1/sync
    const serverUpdated = applyAddArea(baseSnap, 'Owner', {
      ma_khu_vuc: 'KV-VIP2',
      ten_khu_vuc: 'Phòng VIP Mới',
      suc_chua_toi_da: 24,
    });
    expect(serverUpdated.ok).toBe(true);
    if (!serverUpdated.ok) return;

    const createAreaSpy = vi.spyOn(apiClient, 'createArea').mockResolvedValueOnce({
      ok: true,
      status: 201,
      data: {
        data: {
          snapshot: serverUpdated.nextSnapshot,
          actionType: 'ADD_AREA',
          message: 'Đã thêm từ REST API',
        },
      },
    });

    const res1 = await useMobileStore.getState().addArea({
      ma_khu_vuc: 'KV-VIP2',
      ten_khu_vuc: 'Phòng VIP Mới',
      suc_chua_toi_da: 24,
    });
    expect(res1.ok).toBe(true);
    expect(res1.message).toBe('Đã thêm từ REST API');
    expect(syncSpy).not.toHaveBeenCalled();
    expect(
      useMobileStore.getState().snapshot.tbl_khu_vuc.some((k) => k.ma_khu_vuc === 'KV-VIP2'),
    ).toBe(true);

    // Case 2: REST returns 404 route not found -> fallback to local mutation + /api/v1/sync
    createAreaSpy.mockResolvedValueOnce({
      ok: false,
      status: 404,
      code: 'NOT_FOUND',
      message: 'API route not found',
      isNetworkError: false,
      isTimeout: false,
    });

    const res2 = await useMobileStore.getState().addArea({
      ma_khu_vuc: 'KV-FALLBACK',
      ten_khu_vuc: 'Khu Fallback Sync',
      suc_chua_toi_da: 18,
    });
    expect(res2.ok).toBe(true);
    expect(syncSpy).toHaveBeenCalledTimes(1);
    expect(
      useMobileStore.getState().snapshot.tbl_khu_vuc.some((k) => k.ma_khu_vuc === 'KV-FALLBACK'),
    ).toBe(true);

    // Case 3: REST returns 403 -> NO fallback, does not call /api/v1/sync
    syncSpy.mockClear();
    useMobileStore.setState({ authUser: MANAGER_USER, authToken: 'jwt-mgr' });
    const cfRes = await useMobileStore.getState().recordCashflowEntry({
      loai_thu_chi: 'ChiVanHanhKhac',
      so_tien: 150_000,
      hinh_thuc_quy: 'TienMat',
      dien_giai: 'Thử vượt quyền',
    });
    expect(cfRes.ok).toBe(false);
    expect(syncSpy).not.toHaveBeenCalled();

    // Case 4: updateStaffAccount with 404 does NOT silently fake success
    useMobileStore.setState({ authUser: OWNER_USER, authToken: 'jwt-owner' });
    vi.spyOn(apiClient, 'updateAccount').mockResolvedValueOnce({
      ok: false,
      status: 404,
      code: 'NOT_FOUND',
      message: 'API route not found',
      isNetworkError: false,
      isTimeout: false,
    });
    const updAcc = await useMobileStore
      .getState()
      .updateStaffAccount('TK-03', { ma_vai_tro: 'VT-CASHIER' });
    expect(updAcc.ok).toBe(false);
    expect(updAcc.message).toContain('PATCH /api/v1/accounts/:id');
  });

  it('preserves Owner tbl_tai_khoan when fetchOwnerCashflowReport resolves after concurrent state refresh', async () => {
    const { useMobileStore } = await import('@/store/useMobileStore');
    const emptyAccountsSnap: DatabaseSnapshot = {
      ...createFixtureSnapshot(),
      tbl_tai_khoan: [],
    };
    const fullSnap = createFixtureSnapshot();

    useMobileStore.setState({
      apiBaseUrl: 'https://example.test',
      authUser: OWNER_USER,
      authToken: 'jwt-owner',
      isOffline: false,
      snapshot: emptyAccountsSnap,
    });

    type CashflowApiRes = Awaited<ReturnType<typeof apiClient.fetchOwnerCashflow>>;
    let resolveCashflow: ((value: CashflowApiRes) => void) | null = null;
    vi.spyOn(apiClient, 'fetchOwnerCashflow').mockImplementationOnce(
      () =>
        new Promise<CashflowApiRes>((resolve) => {
          resolveCashflow = resolve;
        }),
    );

    // 1. Owner screen starts fetchOwnerCashflowReport while snapshot.tbl_tai_khoan is still []
    const cashflowPromise = useMobileStore.getState().fetchOwnerCashflowReport();

    // 2. Concurrent refreshStateFromServer populates full snapshot with accounts
    useMobileStore.setState({ snapshot: fullSnap });

    // 3. Cashflow request resolves afterwards
    resolveCashflow!({
      ok: true,
      status: 200,
      data: {
        data: {
          soQuy: fullSnap.tbl_so_quy_dong_tien,
          phieuNhap: fullSnap.tbl_phieu_nhap_hang,
          hoaDon: fullSnap.tbl_hoa_don,
        },
      },
    });
    const res = await cashflowPromise;
    expect(res.ok).toBe(true);
    // Regression guard: tbl_tai_khoan must NOT be wiped back to []
    expect(useMobileStore.getState().snapshot.tbl_tai_khoan).toHaveLength(
      fullSnap.tbl_tai_khoan.length,
    );
  });

  it('prevents double-deducting SapNghi/DangNghi leaves after settlement, preserves custom shift hours, and records ledger outflows for HR & Waitstaff', () => {
    const snap = createFixtureSnapshot();

    // 1. Add a custom 4h shift CA-GAY and assign to NV-03 (who also has SapNghi leave NP-01 on 2026-11-25)
    const addShift = applyUpsertShiftDefinition(snap, 'HR', {
      ma_ca: 'CA-GAY',
      ten_ca: 'Ca Gãy Trưa',
      gio_bat_dau: '10:00',
      gio_ket_thuc: '14:00',
      he_so_luong_ca: 1.0,
    });
    expect(addShift.ok).toBe(true);
    if (!addShift.ok) return;

    addShift.nextSnapshot.tbl_phan_cong_ca.push({
      ma_phan_cong: 'PC-GAY-1',
      ma_nhan_vien: 'NV-03',
      ma_ca: 'CA-GAY',
      ngay_lam_viec: '2026-11-22',
      ma_khu_vuc_truc: 'KV-T1',
      gio_check_in: '2026-11-22 10:00:00',
      gio_check_out: '2026-11-22 14:00:00',
      trang_thai_ca: 'HoanThanh',
    });

    const beforeSettle = calculateMobilePayrollSummary(
      addShift.nextSnapshot,
      '2026-11',
      '2026-11-24',
    );
    const nv03Before = beforeSettle.rows.find((r) => r.maNhanVien === 'NV-03')!;
    // CA-SANG (8h) + CA-TOI (6h) + CA-GAY (4h) = 18h
    expect(nv03Before.exactHours).toBe(18);
    expect(nv03Before.leaveDays).toBe(1);

    // 2. HR settles payroll -> records ChiLuong in ledger AND subsequent summary matches exact hours & netPay
    const prevLedgerLen = addShift.nextSnapshot.tbl_so_quy_dong_tien.length;
    const settledByHr = applySettleMonthlyPayroll(
      addShift.nextSnapshot,
      'HR',
      { thang_nam: '2026-11', hinh_thuc_quy: 'TaiKhoanNganHang' },
      '2026-11-24',
    );
    expect(settledByHr.ok).toBe(true);
    if (!settledByHr.ok) return;
    expect(settledByHr.nextSnapshot.tbl_so_quy_dong_tien).toHaveLength(prevLedgerLen + 1);
    expect(
      settledByHr.nextSnapshot.tbl_so_quy_dong_tien[prevLedgerLen].loai_thu_chi,
    ).toBe('ChiLuong');

    const afterSettle = calculateMobilePayrollSummary(
      settledByHr.nextSnapshot,
      '2026-11',
      '2026-11-24',
    );
    const nv03After = afterSettle.rows.find((r) => r.maNhanVien === 'NV-03')!;
    expect(nv03After.exactHours).toBe(18);
    expect(nv03After.leaveDays).toBe(1);
    expect(nv03After.netPay).toBe(nv03Before.netPay);
    expect(nv03After.leaveDeduction).toBe(nv03Before.leaveDeduction);

    // 3. Waitstaff canceling PDB-01 with refund records ChiVanHanhKhac in ledger
    const waiterCancel = applyCancelReservation(snap, 'Waitstaff', 'PDB-01', {
      refundDeposit: true,
      hinh_thuc_quy: 'TienMat',
    });
    expect(waiterCancel.ok).toBe(true);
    if (!waiterCancel.ok) return;
    expect(waiterCancel.nextSnapshot.tbl_so_quy_dong_tien).toHaveLength(2);
    expect(waiterCancel.nextSnapshot.tbl_so_quy_dong_tien[1].so_du_quy_sau_gd).toBe(19_600_000);
  });

  it('enforces staff↔account role sync, DaNghiViec auto-lock, BaoTri floor guards, and full Owner socket protection', async () => {
    const snap = createFixtureSnapshot();

    // 1. HR cannot change chuc_vu of staff NV-03 who already has login account TK-03
    expect(
      applyUpsertStaff(
        snap,
        'HR',
        {
          ho_ten: 'Nguyễn Văn Thiện',
          so_dien_thoai: '0905000003',
          cccd: '048099000003',
          ngay_sinh: '2000-03-10',
          chuc_vu: 'ThuNgan',
          luong_co_ban_ca: 240_000,
        },
        'NV-03',
      ).ok,
    ).toBe(false);

    // 2. Owner changing chuc_vu -> Cashier + DaNghiViec syncs role & auto-locks TK-03
    const ownerUpsert = applyUpsertStaff(
      snap,
      'Owner',
      {
        ho_ten: 'Nguyễn Văn Thiện',
        so_dien_thoai: '0905000003',
        cccd: '048099000003',
        ngay_sinh: '2000-03-10',
        chuc_vu: 'ThuNgan',
        luong_co_ban_ca: 240_000,
        trang_thai_lam_viec: 'DaNghiViec',
      },
      'NV-03',
    );
    expect(ownerUpsert.ok).toBe(true);
    if (!ownerUpsert.ok) return;
    const tk03 = ownerUpsert.nextSnapshot.tbl_tai_khoan.find((t) => t.ma_tai_khoan === 'TK-03')!;
    expect(tk03.ma_vai_tro).toBe('VT-CASHIER');
    expect(tk03.trang_thai_khoa).toBe(true);

    // 3. Cannot switch KV-T1 to BaoTri while B-101 is DaDat; cannot shrink B-101 seats below 4 guests
    expect(
      applyUpdateArea(snap, 'Manager', 'KV-T1', {
        ten_khu_vuc: 'Sảnh Chính Tầng 1',
        suc_chua_toi_da: 60,
        trang_thai: 'BaoTri',
      }).ok,
    ).toBe(false);
    expect(
      applyUpdateTable(snap, 'Manager', 'B-101', {
        ten_ban: 'Bàn 101',
        ma_khu_vuc: 'KV-T1',
        loai_ban: 'Thuong',
        so_ghe: 2,
      }).ok,
    ).toBe(false);

    // 4. Store blocks opening/reserving tables in BaoTri area & preserves Owner sensitive tables on stripped Socket broadcast
    const { socketService } = await import('@/services/socketClient');
    const { useMobileStore } = await import('@/store/useMobileStore');
    const baoTriSnap = createFixtureSnapshot();
    baoTriSnap.tbl_khu_vuc.push({
      ma_khu_vuc: 'KV-BT',
      ten_khu_vuc: 'Khu Bảo Trì',
      suc_chua_toi_da: 20,
      mo_ta: null,
      trang_thai: 'BaoTri',
    });
    baoTriSnap.tbl_ban.push({
      ma_ban: 'B-BT01',
      ten_ban: 'Bàn Bảo Trì 01',
      ma_khu_vuc: 'KV-BT',
      loai_ban: 'Thuong',
      so_ghe: 4,
      ma_qr_code: 'QR-ACRMS-B-BT01',
      ma_ban_chinh: null,
      trang_thai_ban: 'Trong',
    });

    useMobileStore.setState({
      apiBaseUrl: 'https://example.test',
      authUser: OWNER_USER,
      authToken: 'jwt-owner',
      isOffline: true,
      snapshot: baoTriSnap,
    });

    expect(
      useMobileStore.getState().openTableSession({ ma_ban: 'B-BT01', loai_khach: 'VangLai' }),
    ).toBe(false);
    expect(
      useMobileStore.getState().createReservation({
        ho_ten: 'Khách Test',
        so_dien_thoai: '0905123789',
        loai_khach: 'Thuong',
        ma_ban: 'B-BT01',
        thoi_gian_den: '2026-12-01 19:00',
        so_nguoi: 2,
        tien_dat_coc: 0,
        ghi_chu_tiec: '',
      }),
    ).toBe(false);

    // Trigger socket callback via setOfflineState(false) and send a GuestQR-stripped snapshot
    vi.spyOn(apiClient, 'fetchState').mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        data: baoTriSnap,
        meta: { role: 'Owner', authenticated: true, financialHiddenByRbac: false },
      },
    });
    useMobileStore.getState().setOfflineState(false);
    const connectMock = vi.mocked(socketService.connect);
    const latestCallbacks = connectMock.mock.calls.at(-1)?.[1];
    expect(latestCallbacks).toBeDefined();

    latestCallbacks?.onStateUpdated({
      snapshot: {
        ...baoTriSnap,
        tbl_tai_khoan: [],
        tbl_so_quy_dong_tien: [],
        tbl_nha_cung_cap: [],
        tbl_nguyen_lieu: baoTriSnap.tbl_nguyen_lieu.map((n) => ({ ...n, don_gia_nhap_bq: 0 })),
      },
      actionType: 'SYNC_STATE',
    });

    const afterSocket = useMobileStore.getState().snapshot;
    expect(afterSocket.tbl_tai_khoan).toHaveLength(baoTriSnap.tbl_tai_khoan.length);
    expect(afterSocket.tbl_so_quy_dong_tien).toHaveLength(baoTriSnap.tbl_so_quy_dong_tien.length);
    expect(afterSocket.tbl_nha_cung_cap).toHaveLength(baoTriSnap.tbl_nha_cung_cap.length);
    expect(afterSocket.tbl_nguyen_lieu[0].don_gia_nhap_bq).toBe(450_000);
  });

  it('deduplicates shift time labels and formats SQL/ISO shift dates cleanly', () => {
    expect(shortShiftName('Ca Sáng (06:00 - 14:00)')).toBe('Ca Sáng');
    expect(shortShiftName('Ca Tối Cao Điểm (17:00 – 22:30)')).toBe('Ca Tối Cao Điểm');
    expect(shortShiftName('Ca Gãy (Cuối tuần)')).toBe('Ca Gãy (Cuối tuần)');

    expect(
      formatShiftTimeDisplay({
        ten_ca: 'Ca Sáng (06:00 - 14:00)',
        gio_bat_dau: '06:00:00',
        gio_ket_thuc: '14:00:00',
      }),
    ).toBe('Ca Sáng (06:00–14:00)');

    expect(
      formatShiftTimeDisplay({
        ten_ca: 'Ca Gãy',
        gio_bat_dau: '10:00:00',
        gio_ket_thuc: '14:00:00',
      }),
    ).toBe('Ca Gãy (10:00–14:00)');

    expect(formatDisplayDateVi('2026-11-24T00:00:00.000Z')).toBe('24/11/2026');
    expect(formatDisplayDateVi('2026-11-24')).toBe('24/11/2026');
    expect(formatDisplayDateVi('')).toBe('—');
    expect(formatDisplayDateVi(null)).toBe('—');
  });

  it('creates suppliers via domain rules, apiClient, and store with RBAC & duplicate checks', async () => {
    const snap = createFixtureSnapshot();
    const initialCount = snap.tbl_nha_cung_cap.length;

    // Non-Owner blocked
    expect(
      applyCreateSupplier(snap, 'Manager', {
        ten_nha_cung_cap: 'Hải Sản Lý Sơn',
        nguoi_lien_he: 'Anh Nam',
        so_dien_thoai: '0905123456',
      }).ok,
    ).toBe(false);

    // Valid supplier creation
    const created = applyCreateSupplier(snap, 'Owner', {
      ten_nha_cung_cap: 'Hải Sản Lý Sơn',
      nguoi_lien_he: 'Anh Nam',
      so_dien_thoai: '0905-123-456',
      dia_chi: 'Quảng Ngãi',
      so_tai_khoan: 'VCB - 9988776655',
      cong_no_hien_tai: 500_000,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.resultData?.ma_nha_cung_cap).toBe(`NCC-${String(initialCount + 1).padStart(2, '0')}`);
    expect(created.resultData?.so_dien_thoai).toBe('0905123456');
    expect(created.nextSnapshot.tbl_nha_cung_cap).toHaveLength(initialCount + 1);

    // Duplicate phone blocked
    const dup = applyCreateSupplier(created.nextSnapshot, 'Owner', {
      ten_nha_cung_cap: 'Hải Sản Khác',
      nguoi_lien_he: 'Chị Hoa',
      so_dien_thoai: '0905123456',
    });
    expect(dup.ok).toBe(false);

    // API client sends POST /api/v1/owner/suppliers
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            snapshot: created.nextSnapshot,
            actionType: 'CREATE_SUPPLIER',
            message: created.message,
            resultData: created.resultData,
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const apiRes = await apiClient.createSupplier(
      'https://api.example.com',
      'tok-owner',
      {
        ten_nha_cung_cap: 'Hải Sản Lý Sơn',
        nguoi_lien_he: 'Anh Nam',
        so_dien_thoai: '0905123456',
      },
      { fetchImpl: mockFetch },
    );
    expect(apiRes.ok).toBe(true);
    expect(mockFetch).toHaveBeenCalledWith(
      'https://api.example.com/api/v1/owner/suppliers',
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
