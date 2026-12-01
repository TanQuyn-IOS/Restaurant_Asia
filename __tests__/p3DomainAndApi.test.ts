import { describe, expect, it, vi } from 'vitest';
import {
  cloneSnapshot,
  getDefaultStaffRouteForRole,
  getVisibleStaffTabsForRole,
} from '@/domain/businessRules';
import {
  buildCashierInvoiceList,
  calculateCashChange,
  canConfirmCashierPayment,
  computeCashierStats,
  computeQuickCashAmounts,
  validateVatInvoiceFields,
  validateVietnameseTaxCode,
} from '@/domain/cashierRules';
import {
  calculateCashflowSummary,
  enrichInventoryItems,
  validateCreateStaffInput,
  validateImportOrderInput,
} from '@/domain/ownerFinance';
import { apiClient } from '@/services/apiClient';
import { EMPTY_DATABASE_SNAPSHOT, type RoleCode } from '@/types/database';

describe('P3-01 — Cashier Read-Only POS & VAT/Change Rules', () => {
  it('validates 10-digit and 13-digit Vietnamese tax codes and VAT form fields', () => {
    expect(validateVietnameseTaxCode('0401987654')).toBe(true);
    expect(validateVietnameseTaxCode('0300465937-005')).toBe(true);
    expect(validateVietnameseTaxCode('0300465937005')).toBe(true);
    expect(validateVietnameseTaxCode('12345')).toBe(false);
    expect(validateVietnameseTaxCode('040198765A')).toBe(false);

    expect(validateVatInvoiceFields(false, '', '').valid).toBe(true);
    expect(validateVatInvoiceFields(true, '', '0401987654').valid).toBe(false);
    expect(validateVatInvoiceFields(true, 'Công ty Á Châu', '123').valid).toBe(false);
    expect(validateVatInvoiceFields(true, 'Công ty Á Châu', '0401987654').valid).toBe(true);
  });

  it('computes cash change, shortfall, and sorted quick cash suggestions', () => {
    expect(calculateCashChange(500_000, 425_000)).toEqual({
      sufficient: true,
      change: 75_000,
      shortfall: 0,
    });
    expect(calculateCashChange(400_000, 425_000)).toEqual({
      sufficient: false,
      change: 0,
      shortfall: 25_000,
    });

    const quick = computeQuickCashAmounts(425_000);
    expect(quick[0]).toBe(425_000);
    expect(quick).toContain(450_000);
    expect(quick).toContain(500_000);
    expect(quick.length).toBeLessThanOrEqual(4);
  });

  it('sorts pending invoices ahead of paid invoices and computes cashier KPIs', () => {
    const snap = cloneSnapshot(EMPTY_DATABASE_SNAPSHOT);
    snap.tbl_ban.push(
      {
        ma_ban: 'B-101',
        ten_ban: 'Bàn 101',
        ma_khu_vuc: 'KV-T1',
        loai_ban: 'Thuong',
        so_ghe: 4,
        ma_qr_code: 'QR-B101',
        ma_ban_chinh: null,
        trang_thai_ban: 'ChoThanhToan',
      },
      {
        ma_ban: 'B-102',
        ten_ban: 'Bàn 102',
        ma_khu_vuc: 'KV-T1',
        loai_ban: 'Thuong',
        so_ghe: 4,
        ma_qr_code: 'QR-B102',
        ma_ban_chinh: null,
        trang_thai_ban: 'Trong',
      },
    );
    snap.tbl_don_goi_mon.push(
      {
        ma_order: 'ORD-1',
        ma_ban: 'B-101',
        ma_phieu_dat: null,
        ma_khach_hang: null,
        ma_nhan_vien_phuc_vu: 'NV-PV01',
        loai_khach_phien: 'VangLai',
        vip_flag: false,
        thoi_gian_mo_ban: '2026-12-01 11:00:00',
        trang_thai_order: 'ChoThanhToan',
      },
      {
        ma_order: 'ORD-2',
        ma_ban: 'B-102',
        ma_phieu_dat: null,
        ma_khach_hang: null,
        ma_nhan_vien_phuc_vu: 'NV-PV01',
        loai_khach_phien: 'Doan',
        vip_flag: false,
        thoi_gian_mo_ban: '2026-12-01 09:00:00',
        trang_thai_order: 'DaGiaiPhong',
      },
    );
    snap.tbl_hoa_don.push(
      {
        ma_hoa_don: 'HD-PAID',
        ma_order: 'ORD-2',
        ma_khach_hang: null,
        ma_thu_ngan: 'NV-TN01',
        ngay_lap_hoa_don: '2026-12-01 10:30:00',
        tong_tien_mon: 1_000_000,
        tien_giam_gia: 0,
        tien_coc_tru: 0,
        tien_thue_vat: 80_000,
        tong_tien_phai_tra: 1_080_000,
        xuat_vat: true,
        ma_so_thue_vat: '0401987654',
        ten_cong_ty_vat: 'Á Châu Tech',
        trang_thai_tt: 'DaThanhToan',
      },
      {
        ma_hoa_don: 'HD-PENDING',
        ma_order: 'ORD-1',
        ma_khach_hang: null,
        ma_thu_ngan: 'NV-TN01',
        ngay_lap_hoa_don: '2026-12-01 11:30:00',
        tong_tien_mon: 500_000,
        tien_giam_gia: 0,
        tien_coc_tru: 0,
        tien_thue_vat: 40_000,
        tong_tien_phai_tra: 540_000,
        xuat_vat: false,
        ma_so_thue_vat: null,
        ten_cong_ty_vat: null,
        trang_thai_tt: 'ChoThanhToan',
      },
    );

    const list = buildCashierInvoiceList(snap);
    expect(list[0].invoice.ma_hoa_don).toBe('HD-PENDING');
    expect(list[1].invoice.ma_hoa_don).toBe('HD-PAID');
    expect(list[1].tableReleased).toBe(true);

    const stats = computeCashierStats(snap);
    expect(stats).toEqual({
      pendingCount: 1,
      collectedTotalVnd: 1_080_000,
      paidTransactionsCount: 1,
      vatIssuedCount: 1,
    });

    expect(canConfirmCashierPayment('Cashier')).toBe(true);
    expect(canConfirmCashierPayment('Owner')).toBe(true);
    expect(canConfirmCashierPayment('Waitstaff')).toBe(false);
    expect(canConfirmCashierPayment('Kitchen')).toBe(false);
  });
});

describe('P3 — RBAC Dynamic Tabs & Role Landing Routes', () => {
  it('hides Owner tab for Manager and all non-Owner roles (FR-19)', () => {
    const nonOwners: RoleCode[] = ['Manager', 'Waitstaff', 'Kitchen', 'Cashier', 'HR', 'GuestQR'];
    for (const role of nonOwners) {
      expect(getVisibleStaffTabsForRole(role).owner).toBe(false);
    }
    expect(getVisibleStaffTabsForRole('Owner').owner).toBe(true);
  });

  it('routes every role to its primary workspace on login', () => {
    expect(getDefaultStaffRouteForRole('Waitstaff')).toBe('/(staff)/floor');
    expect(getDefaultStaffRouteForRole('Manager')).toBe('/(staff)/floor');
    expect(getDefaultStaffRouteForRole('Kitchen')).toBe('/(staff)/kds');
    expect(getDefaultStaffRouteForRole('Cashier')).toBe('/(staff)/cashier');
    expect(getDefaultStaffRouteForRole('HR')).toBe('/(staff)/hr');
    expect(getDefaultStaffRouteForRole('Owner')).toBe('/(staff)/owner');
  });
});

describe('P3-03 — Owner Cashflow, Inventory Import & Staff Account Validation', () => {
  it('calculates cashflow summary splitting Cash vs Bank balances and profit margin', () => {
    const summary = calculateCashflowSummary([
      {
        ma_giao_dich_quy: 'SQ-1',
        ngay_ghi_so: '2026-11-24 10:00:00',
        loai_thu_chi: 'ThuHoaDon',
        so_tien: 2_000_000,
        hinh_thuc_quy: 'TienMat',
        ma_chung_tu_goc: 'GD-1',
        so_du_quy_sau_gd: 102_000_000,
        dien_giai: 'Thu bàn 101',
      },
      {
        ma_giao_dich_quy: 'SQ-2',
        ngay_ghi_so: '2026-11-24 11:00:00',
        loai_thu_chi: 'ChiNhapHang',
        so_tien: 500_000,
        hinh_thuc_quy: 'TaiKhoanNganHang',
        ma_chung_tu_goc: 'PN-1',
        so_du_quy_sau_gd: 101_500_000,
        dien_giai: 'Nhập cá hồi',
      },
    ]);

    expect(summary.openingTotal).toBe(100_000_000);
    expect(summary.cashBalance).toBe(27_000_000); // 25M opening + 2M in
    expect(summary.bankBalance).toBe(74_500_000); // 75M opening - 0.5M out
    expect(summary.totalBalance).toBe(101_500_000);
    expect(summary.netProfit).toBe(1_500_000);
    expect(summary.profitMarginPct).toBe(75);
  });

  it('sorts low-stock ingredients first and validates warehouse import orders', () => {
    const snap = cloneSnapshot(EMPTY_DATABASE_SNAPSHOT);
    snap.tbl_nguyen_lieu.push(
      {
        ma_nguyen_lieu: 'NL-SAFE',
        ten_nguyen_lieu: 'Gạo Nhật',
        don_vi_tinh: 'Kg',
        so_luong_ton_kho: 30,
        nguong_ton_toi_thieu: 10,
        don_gia_nhap_bq: 40_000,
        han_su_dung: '2026-12-30',
      },
      {
        ma_nguyen_lieu: 'NL-LOW',
        ten_nguyen_lieu: 'Cá Hồi Na Uy',
        don_vi_tinh: 'Kg',
        so_luong_ton_kho: 2,
        nguong_ton_toi_thieu: 5,
        don_gia_nhap_bq: 420_000,
        han_su_dung: '2026-12-03',
      },
    );

    const enriched = enrichInventoryItems(snap);
    expect(enriched[0].ma_nguyen_lieu).toBe('NL-LOW');
    expect(enriched[0].isLowStock).toBe(true);
    expect(enriched[1].isLowStock).toBe(false);

    const bad = validateImportOrderInput(
      {
        ma_nha_cung_cap: 'NCC-01',
        ma_nguyen_lieu: 'NL-LOW',
        so_luong_nhap: 5,
        don_gia_nhap: 400_000,
        han_su_dung_lo: '2026-11-30', // before today
        tien_da_thanh_toan: 3_000_000, // exceeds 2M total
        hinh_thuc_quy: 'TaiKhoanNganHang',
      },
      '2026-12-01',
    );
    expect(bad.valid).toBe(false);
    expect(bad.errors.han_su_dung_lo).toBeTruthy();
    expect(bad.errors.tien_da_thanh_toan).toBeTruthy();

    const good = validateImportOrderInput(
      {
        ma_nha_cung_cap: 'NCC-01',
        ma_nguyen_lieu: 'NL-LOW',
        so_luong_nhap: 5,
        don_gia_nhap: 400_000,
        han_su_dung_lo: '2026-12-15',
        tien_da_thanh_toan: 1_500_000,
        hinh_thuc_quy: 'TaiKhoanNganHang',
      },
      '2026-12-01',
    );
    expect(good.valid).toBe(true);
    expect(good.totalAmount).toBe(2_000_000);
    expect(good.debtAmount).toBe(500_000);
  });

  it('validates create staff account payload before calling POST /api/v1/staff', () => {
    const invalid = validateCreateStaffInput({
      ho_ten: 'A',
      so_dien_thoai: '123',
      cccd: '999',
      ngay_sinh: 'bad',
      ma_vai_tro: '',
      luong_co_ban_ca: 0,
      ten_dang_nhap: 'AB',
      mat_khau: '123',
      xac_nhan_mat_khau: '456',
    });
    expect(invalid.valid).toBe(false);
    expect(Object.keys(invalid.fieldErrors).length).toBeGreaterThanOrEqual(7);

    const valid = validateCreateStaffInput({
      ho_ten: 'Trần Minh Khang',
      so_dien_thoai: '0905112233',
      cccd: '048099112233',
      ngay_sinh: '2000-06-15',
      ma_vai_tro: 'ROLE-WAITSTAFF',
      luong_co_ban_ca: 220_000,
      ten_dang_nhap: 'waiter.khang',
      mat_khau: 'Khang2026',
      xac_nhan_mat_khau: 'Khang2026',
    });
    expect(valid.valid).toBe(true);
  });
});

describe('P3 — apiClient Security Guards (FR-17, FR-19, Staff Admin)', () => {
  it('captures HTTP 403 from /api/v1/orders/:id/modify-items for Cashier', async () => {
    const mock403 = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 'RBAC_FORBIDDEN_403',
            message: '[CHẶN CHỐNG THẤT THOÁT 403 - FR-17] Quầy Thu ngân ở chế độ CHỈ ĐỌC!',
          },
        }),
        { status: 403, headers: { 'content-type': 'application/json' } },
      ),
    );

    const res = await apiClient.verifyModifyOrderItemsGuard(
      'https://ac-rms-asian-restaurant.onrender.com',
      'cashier-jwt',
      'ORD-101',
      { fetchImpl: mock403 as unknown as typeof fetch },
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(403);
      expect(res.code).toBe('RBAC_FORBIDDEN_403');
    }
  });

  it('captures HTTP 403 from /api/v1/owner/cashflow for Manager and parses 200 for Owner', async () => {
    const mockManager403 = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 'RBAC_FORBIDDEN_403',
            message: '[CHẶN BẢO MẬT 403 - FR-19] Quản lý sảnh bị ẩn hoàn toàn Sổ quỹ!',
          },
        }),
        { status: 403, headers: { 'content-type': 'application/json' } },
      ),
    );
    const blocked = await apiClient.fetchOwnerCashflow(
      'https://ac-rms-asian-restaurant.onrender.com',
      'manager-jwt',
      { fetchImpl: mockManager403 as unknown as typeof fetch },
    );
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.status).toBe(403);
    }

    const mockOwner200 = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: { soQuy: [], phieuNhap: [], hoaDon: [] },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
    const allowed = await apiClient.fetchOwnerCashflow(
      'https://ac-rms-asian-restaurant.onrender.com',
      'owner-jwt',
      { fetchImpl: mockOwner200 as unknown as typeof fetch },
    );
    expect(allowed.ok).toBe(true);
  });

  it('handles /api/v1/staff validation details and /api/v1/accounts/:id/toggle-lock', async () => {
    const mock409 = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 'DUPLICATE_ENTRY',
            message: 'Tên đăng nhập đã tồn tại.',
            details: { ten_dang_nhap: 'Tên đăng nhập "waiter.thien" đã tồn tại.' },
          },
        }),
        { status: 409, headers: { 'content-type': 'application/json' } },
      ),
    );

    const createRes = await apiClient.createStaffAccount(
      'https://ac-rms-asian-restaurant.onrender.com',
      'owner-jwt',
      {
        ho_ten: 'Lê Hoàng Thiện',
        so_dien_thoai: '0901000003',
        cccd: '048099000003',
        ngay_sinh: '2002-03-15',
        ma_vai_tro: 'ROLE-WAITSTAFF',
        luong_co_ban_ca: 220_000,
        ten_dang_nhap: 'waiter.thien',
        mat_khau: '123456',
      },
      { fetchImpl: mock409 as unknown as typeof fetch },
    );
    expect(createRes.ok).toBe(false);
    if (!createRes.ok) {
      expect(createRes.status).toBe(409);
      expect(createRes.details?.ten_dang_nhap).toContain('waiter.thien');
    }

    const mockToggle200 = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: { ma_tai_khoan: 'TK-03', trang_thai_khoa: true },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
    const lockRes = await apiClient.toggleAccountLock(
      'https://ac-rms-asian-restaurant.onrender.com',
      'owner-jwt',
      'TK-03',
      { fetchImpl: mockToggle200 as unknown as typeof fetch },
    );
    expect(lockRes.ok).toBe(true);
    if (lockRes.ok) {
      expect(lockRes.data.data.trang_thai_khoa).toBe(true);
    }
  });
});
