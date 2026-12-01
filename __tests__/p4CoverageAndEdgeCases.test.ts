import { describe, expect, it, vi } from 'vitest';
import {
  calculateCompletedOrderBill,
  canCancelOrderItem,
  canCancelTableReservation,
  canLockBillForOrder,
  canManageFloorTables,
  canReleaseEmptyTableSession,
  canReleaseTableWithDeleteButton,
  canTransitionKdsStatus,
  cloneSnapshot,
  generateCompactId,
  getCuisineSchoolLabel,
  getCustomerGroupLabel,
  getGuestRequestLabel,
  getKdsSortedQueue,
  getLocalIsoDate,
  getOrderItemStatusLabel,
  getRoleLabel,
  getTableStatusLabel,
  toSqlTimestamp,
  validateNewPassword,
  verifyRbacPermission,
} from '@/domain/businessRules';
import {
  buildCashierInvoiceList,
  computeQuickCashAmounts,
  getPaymentMethodLabel,
} from '@/domain/cashierRules';
import {
  calculateCashflowSummary,
  enrichInventoryItems,
  getCashflowTypeLabel,
  getLatestCashflowBalance,
  shortSupplierName,
  validateCreateStaffInput,
  validateImportOrderInput,
} from '@/domain/ownerFinance';
import {
  applyDetachMergedTable,
  applyTransferOrMergeTable,
  getItemsBelongingToChildTable,
} from '@/domain/tableOperations';
import {
  attachTableOriginTag,
  parseTableOriginNote,
  stripTableOriginTag,
} from '@/domain/tableOriginTag';
import { resolveTableFromQrInput } from '@/domain/qrParser';
import { lookupGuestMemberByPhone } from '@/domain/memberLookup';
import { apiClient } from '@/services/apiClient';
import { DEFAULT_RENDER_API_URL, getDefaultApiUrl, normalizeServerUrl } from '@/services/config';
import { safeDecodeRouteParam, safeGoBack } from '@/services/navigation';
import { EMPTY_DATABASE_SNAPSHOT, type DatabaseSnapshot } from '@/types/database';

function makeFullSnap(): DatabaseSnapshot {
  const snap = cloneSnapshot(EMPTY_DATABASE_SNAPSHOT);
  snap.tbl_ban.push(
    {
      ma_ban: 'B-101',
      ten_ban: 'Bàn 101',
      ma_khu_vuc: 'KV-T1',
      loai_ban: 'Thuong',
      so_ghe: 4,
      ma_qr_code: 'QR-ACRMS-B101',
      ma_ban_chinh: null,
      trang_thai_ban: 'DangPhucVu',
    },
    {
      ma_ban: 'B-102',
      ten_ban: 'Bàn 102',
      ma_khu_vuc: 'KV-T1',
      loai_ban: 'Thuong',
      so_ghe: 4,
      ma_qr_code: 'QR-ACRMS-B102',
      ma_ban_chinh: null,
      trang_thai_ban: 'DangPhucVu',
    },
    {
      ma_ban: 'B-103',
      ten_ban: 'Bàn 103',
      ma_khu_vuc: 'KV-T1',
      loai_ban: 'Thuong',
      so_ghe: 4,
      ma_qr_code: 'QR-ACRMS-B103',
      ma_ban_chinh: null,
      trang_thai_ban: 'Trong',
    },
    {
      ma_ban: 'B-104',
      ten_ban: 'Bàn 104',
      ma_khu_vuc: 'KV-T1',
      loai_ban: 'Thuong',
      so_ghe: 4,
      ma_qr_code: 'QR-ACRMS-B104',
      ma_ban_chinh: null,
      trang_thai_ban: 'ChoThanhToan',
    },
  );
  snap.tbl_don_goi_mon.push(
    {
      ma_order: 'ORD-101',
      ma_ban: 'B-101',
      ma_phieu_dat: null,
      ma_khach_hang: null,
      ma_nhan_vien_phuc_vu: 'NV-PV01',
      loai_khach_phien: 'VangLai',
      vip_flag: false,
      thoi_gian_mo_ban: '2026-12-01 11:00:00',
      trang_thai_order: 'DangPhucVu',
    },
    {
      ma_order: 'ORD-102',
      ma_ban: 'B-102',
      ma_phieu_dat: null,
      ma_khach_hang: null,
      ma_nhan_vien_phuc_vu: 'NV-PV01',
      loai_khach_phien: 'Thuong',
      vip_flag: false,
      thoi_gian_mo_ban: '2026-12-01 11:10:00',
      trang_thai_order: 'DangPhucVu',
    },
  );
  snap.tbl_mon_an.push({
    ma_mon_an: 'MON-01',
    ten_mon_an: 'Phở Bò Wagyu',
    ma_danh_muc: 'DM-VN',
    don_gia: 150_000,
    hinh_anh_url: null,
    mo_ta: null,
    muc_do_cay: 1,
    thoi_gian_nau_tb: 12,
    trang_thai_mon: 'ConMon',
    is_combo: false,
  });
  return snap;
}

describe('P4-01 — Business Rules Labels, Tiers, RBAC & KDS Edge Cases', () => {
  it('returns Vietnamese labels across all domain enums', () => {
    expect(getTableStatusLabel('Trong')).toBe('Bàn trống');
    expect(getTableStatusLabel('DaDat')).toBe('Đã đặt trước');
    expect(getTableStatusLabel('DangPhucVu')).toBe('Đang phục vụ');
    expect(getTableStatusLabel('ChoThanhToan')).toBe('Chờ thanh toán');

    expect(getCustomerGroupLabel('VangLai')).toBe('Khách vãng lai');
    expect(getCustomerGroupLabel('Thuong')).toBe('Khách thường');
    expect(getCustomerGroupLabel('VIP')).toBe('Khách VIP');
    expect(getCustomerGroupLabel('Doan')).toBe('Khách đoàn');

    expect(getCuisineSchoolLabel('VietNam')).toBe('Việt Nam');
    expect(getCuisineSchoolLabel('TrungHoa')).toBe('Trung Hoa');
    expect(getCuisineSchoolLabel('NhatBan')).toBe('Nhật Bản');
    expect(getCuisineSchoolLabel('HanQuoc')).toBe('Hàn Quốc');
    expect(getCuisineSchoolLabel('ThaiLan')).toBe('Thái Lan');

    expect(getOrderItemStatusLabel('ChoCheBien')).toBe('Chờ bếp');
    expect(getOrderItemStatusLabel('DangCheBien')).toBe('Đang nấu');
    expect(getOrderItemStatusLabel('HoanThanh')).toBe('Bếp xong (Ting)');
    expect(getOrderItemStatusLabel('DaPhucVu')).toBe('Đã phục vụ');
    expect(getOrderItemStatusLabel('DaHuy')).toBe('Đã hủy');

    expect(getGuestRequestLabel('GoiNuocLoc')).toBe('Gọi nước lọc');
    expect(getGuestRequestLabel('GoiKhanLanh')).toBe('Gọi khăn lạnh');
    expect(getGuestRequestLabel('YeuCauKiemBill')).toBe('Yêu cầu kiểm Bill');
    expect(getGuestRequestLabel('GapPhucVu')).toBe('Gặp phục vụ');

    expect(getRoleLabel('Owner')).toBe('Chủ nhà hàng');
    expect(getRoleLabel('Manager')).toBe('Quản lý sảnh');
    expect(getRoleLabel('Waitstaff')).toBe('Nhân viên phục vụ');
    expect(getRoleLabel('Kitchen')).toBe('Nhân viên bếp KDS');
    expect(getRoleLabel('Cashier')).toBe('Nhân viên thu ngân');
    expect(getRoleLabel('HR')).toBe('Nhân sự (HR)');
    expect(getRoleLabel('GuestQR')).toBe('Khách hàng QR');
  });

  it('applies Silver 5% and Diamond 15% loyalty tiers and handles missing table on DELETE check', () => {
    const snap = makeFullSnap();
    snap.tbl_khach_hang.push(
      {
        ma_khach_hang: 'KH-SILVER',
        ho_ten: 'Khách Bạc',
        so_dien_thoai: '0901111111',
        email: null,
        loai_khach: 'Thuong',
        hang_the: 'Silver',
        diem_tich_luy: 100,
        ngay_tao: '2026-10-01 09:00:00',
      },
      {
        ma_khach_hang: 'KH-DIAMOND',
        ho_ten: 'Khách Kim Cương',
        so_dien_thoai: '0902222222',
        email: null,
        loai_khach: 'VIP',
        hang_the: 'Diamond',
        diem_tich_luy: 2000,
        ngay_tao: '2026-10-01 09:00:00',
      },
    );
    snap.tbl_don_goi_mon[0].ma_khach_hang = 'KH-SILVER';
    snap.tbl_don_goi_mon[1].ma_khach_hang = 'KH-DIAMOND';
    snap.tbl_chi_tiet_don_goi.push(
      {
        ma_chi_tiet_order: 'CT-S',
        ma_order: 'ORD-101',
        ma_mon_an: 'MON-01',
        so_luong: 2,
        don_gia_thoi_diem: 100_000,
        muc_do_cay_yc: 0,
        ghi_chu_mon: null,
        lan_goi: 1,
        nguon_goi: 'Waitstaff',
        thoi_gian_goi: '2026-12-01 11:05:00',
        trang_thai_mon: 'DaPhucVu',
      },
      {
        ma_chi_tiet_order: 'CT-D',
        ma_order: 'ORD-102',
        ma_mon_an: 'MON-01',
        so_luong: 2,
        don_gia_thoi_diem: 100_000,
        muc_do_cay_yc: 0,
        ghi_chu_mon: null,
        lan_goi: 1,
        nguon_goi: 'MobileQR',
        thoi_gian_goi: '2026-12-01 11:12:00',
        trang_thai_mon: 'HoanThanh',
      },
    );

    expect(calculateCompletedOrderBill(snap, 'ORD-101').tyLeGiamVip).toBe(0.05);
    expect(calculateCompletedOrderBill(snap, 'ORD-102').tyLeGiamVip).toBe(0.15);
    expect(canReleaseTableWithDeleteButton(snap, 'UNKNOWN').allowed).toBe(false);
    expect(verifyRbacPermission('Manager', 'IMPORT_INVENTORY').statusCode).toBe(403);
    expect(verifyRbacPermission('Owner', 'IMPORT_INVENTORY').statusCode).toBe(200);
    expect(validateNewPassword('123456', 'a'.repeat(65), 'a'.repeat(65))).toBeTruthy();
    expect(toSqlTimestamp(new Date('2026-12-01T10:15:30Z'))).toBe('2026-12-01 10:15:30');
  });

  it('orders DangCheBien ahead of ChoCheBien in KDS queue and skips DaGiaiPhong orders', () => {
    const snap = makeFullSnap();
    snap.tbl_don_goi_mon.push({
      ma_order: 'ORD-CLOSED',
      ma_ban: 'B-103',
      ma_phieu_dat: null,
      ma_khach_hang: null,
      ma_nhan_vien_phuc_vu: 'NV-PV01',
      loai_khach_phien: 'VangLai',
      vip_flag: false,
      thoi_gian_mo_ban: '2026-12-01 08:00:00',
      trang_thai_order: 'DaGiaiPhong',
    });
    snap.tbl_chi_tiet_don_goi.push(
      {
        ma_chi_tiet_order: 'CT-WAIT',
        ma_order: 'ORD-101',
        ma_mon_an: 'MON-01',
        so_luong: 1,
        don_gia_thoi_diem: 150_000,
        muc_do_cay_yc: 0,
        ghi_chu_mon: null,
        lan_goi: 1,
        nguon_goi: 'Waitstaff',
        thoi_gian_goi: '2026-12-01 11:01:00',
        trang_thai_mon: 'ChoCheBien',
      },
      {
        ma_chi_tiet_order: 'CT-COOK',
        ma_order: 'ORD-101',
        ma_mon_an: 'MON-01',
        so_luong: 1,
        don_gia_thoi_diem: 150_000,
        muc_do_cay_yc: 1,
        ghi_chu_mon: null,
        lan_goi: 1,
        nguon_goi: 'Waitstaff',
        thoi_gian_goi: '2026-12-01 11:05:00',
        trang_thai_mon: 'DangCheBien',
      },
      {
        ma_chi_tiet_order: 'CT-SKIP',
        ma_order: 'ORD-CLOSED',
        ma_mon_an: 'MON-01',
        so_luong: 1,
        don_gia_thoi_diem: 150_000,
        muc_do_cay_yc: 0,
        ghi_chu_mon: null,
        lan_goi: 1,
        nguon_goi: 'Waitstaff',
        thoi_gian_goi: '2026-12-01 08:05:00',
        trang_thai_mon: 'ChoCheBien',
      },
    );

    const queue = getKdsSortedQueue(snap, Date.parse('2026-12-01T11:10:00Z'));
    expect(queue.map((t) => t.item.ma_chi_tiet_order)).toEqual(['CT-COOK', 'CT-WAIT']);
  });
});

describe('P4-01 — Table Operations Guard Clauses & Origin Tag Edge Cases', () => {
  it('blocks invalid transfer, merge, and detach attempts cleanly', () => {
    const snap = makeFullSnap();

    expect(applyTransferOrMergeTable(snap, 'MISSING', 'B-103', 'transfer').ok).toBe(false);
    expect(applyTransferOrMergeTable(snap, 'B-101', 'B-101', 'transfer').ok).toBe(false);
    expect(applyTransferOrMergeTable(snap, 'B-103', 'B-101', 'transfer').ok).toBe(false);
    expect(applyTransferOrMergeTable(snap, 'B-101', 'B-102', 'transfer').ok).toBe(false);
    expect(applyTransferOrMergeTable(snap, 'B-101', 'B-104', 'merge').ok).toBe(false);

    // Block merge when destination already has an invoice
    snap.tbl_hoa_don.push({
      ma_hoa_don: 'HD-102',
      ma_order: 'ORD-102',
      ma_khach_hang: null,
      ma_thu_ngan: 'NV-TN01',
      ngay_lap_hoa_don: '2026-12-01 11:20:00',
      tong_tien_mon: 150_000,
      tien_giam_gia: 0,
      tien_coc_tru: 0,
      tien_thue_vat: 12_000,
      tong_tien_phai_tra: 162_000,
      xuat_vat: false,
      ma_so_thue_vat: null,
      ten_cong_ty_vat: null,
      trang_thai_tt: 'ChoThanhToan',
    });
    expect(applyTransferOrMergeTable(snap, 'B-101', 'B-102', 'merge').ok).toBe(false);
    snap.tbl_hoa_don = [];

    // Block merge when destination holds deposit reservation but master does not
    snap.tbl_don_goi_mon[1].ma_phieu_dat = 'PDB-01';
    expect(applyTransferOrMergeTable(snap, 'B-101', 'B-102', 'merge').ok).toBe(false);
    snap.tbl_don_goi_mon[0].ma_phieu_dat = 'PDB-02';
    expect(applyTransferOrMergeTable(snap, 'B-101', 'B-102', 'merge').ok).toBe(false);

    // Detach guard cases
    expect(applyDetachMergedTable(snap, 'MISSING').ok).toBe(false);
    expect(applyDetachMergedTable(snap, 'B-101').ok).toBe(false);
    expect(getItemsBelongingToChildTable(snap, 'B-101')).toEqual([]);

    // Merge empty B-103 into B-101, then block detach when master is ChoThanhToan
    const merged = applyTransferOrMergeTable(snap, 'B-101', 'B-103', 'merge');
    expect(merged.ok).toBe(true);
    if (merged.ok) {
      expect(applyTransferOrMergeTable(merged.snapshot, 'B-102', 'B-103', 'merge').ok).toBe(false);
      merged.snapshot.tbl_ban[0].trang_thai_ban = 'ChoThanhToan';
      expect(applyDetachMergedTable(merged.snapshot, 'B-103').ok).toBe(false);
      merged.snapshot.tbl_ban[0].trang_thai_ban = 'DangPhucVu';
      const detached = applyDetachMergedTable(merged.snapshot, 'B-103');
      expect(detached.ok).toBe(true);
      if (detached.ok) expect(detached.kind).toBe('returned_empty');
    }
  });

  it('parses, attaches, and strips table origin tags cleanly', () => {
    expect(parseTableOriginNote(null)).toEqual({ originTableId: null, cleanNote: null });
    const tagged = attachTableOriginTag('Ít cay', 'B-102');
    expect(parseTableOriginNote(tagged)).toEqual({ originTableId: 'B-102', cleanNote: 'Ít cay' });
    expect(stripTableOriginTag(tagged)).toBe('Ít cay');
    expect(stripTableOriginTag(attachTableOriginTag('', 'B-102'))).toBeNull();
  });
});

describe('P4-01 — Cashier, Owner Finance, QR & Member Edge Cases', () => {
  it('handles cashier payment method labels, merged tables, and zero due quick amounts', () => {
    expect(getPaymentMethodLabel('TienMat')).toBe('Tiền mặt');
    expect(getPaymentMethodLabel('TheNganHang')).toBe('Thẻ ngân hàng');
    expect(getPaymentMethodLabel('ChuyenKhoanQR')).toBe('VietQR / Chuyển khoản');
    expect(computeQuickCashAmounts(0)).toEqual([0]);

    const snap = makeFullSnap();
    snap.tbl_ban[1].ma_ban_chinh = 'B-101';
    snap.tbl_chi_tiet_don_goi.push({
      ma_chi_tiet_order: 'CT-1',
      ma_order: 'ORD-101',
      ma_mon_an: 'MON-01',
      so_luong: 2,
      don_gia_thoi_diem: 150_000,
      muc_do_cay_yc: 0,
      ghi_chu_mon: null,
      lan_goi: 1,
      nguon_goi: 'Waitstaff',
      thoi_gian_goi: '2026-12-01 11:05:00',
      trang_thai_mon: 'HoanThanh',
    });
    snap.tbl_hoa_don.push(
      {
        ma_hoa_don: 'HD-OK',
        ma_order: 'ORD-101',
        ma_khach_hang: null,
        ma_thu_ngan: 'NV-TN01',
        ngay_lap_hoa_don: '2026-12-01 11:30:00',
        tong_tien_mon: 300_000,
        tien_giam_gia: 0,
        tien_coc_tru: 0,
        tien_thue_vat: 24_000,
        tong_tien_phai_tra: 324_000,
        xuat_vat: false,
        ma_so_thue_vat: null,
        ten_cong_ty_vat: null,
        trang_thai_tt: 'ChoThanhToan',
      },
      {
        ma_hoa_don: 'HD-VOID',
        ma_order: 'ORD-102',
        ma_khach_hang: null,
        ma_thu_ngan: 'NV-TN01',
        ngay_lap_hoa_don: '2026-12-01 11:35:00',
        tong_tien_mon: 0,
        tien_giam_gia: 0,
        tien_coc_tru: 0,
        tien_thue_vat: 0,
        tong_tien_phai_tra: 0,
        xuat_vat: false,
        ma_so_thue_vat: null,
        ten_cong_ty_vat: null,
        trang_thai_tt: 'DaHuy',
      },
    );
    snap.tbl_giao_dich_thanh_toan.push({
      ma_giao_dich: 'GD-1',
      ma_hoa_don: 'HD-OK',
      phuong_thuc: 'TienMat',
      so_tien_nhan: 350_000,
      tien_thoi: 26_000,
      ma_tham_chieu_nh: null,
      thoi_gian_giao_dich: '2026-12-01 11:31:00',
    });

    const invoices = buildCashierInvoiceList(snap);
    expect(invoices).toHaveLength(1);
    expect(invoices[0].mergedTableNames).toEqual(['Bàn 102']);
    expect(invoices[0].completedLines).toHaveLength(1);
    expect(invoices[0].paymentTx?.ma_giao_dich).toBe('GD-1');
  });

  it('handles empty cashflow, all cashflow types, supplier enrichment, and import input errors', () => {
    expect(calculateCashflowSummary([]).totalBalance).toBe(0);
    expect(getCashflowTypeLabel('ThuHoaDon')).toBe('Thu hóa đơn');
    expect(getCashflowTypeLabel('ThuTienCoc')).toBe('Thu tiền cọc');
    expect(getCashflowTypeLabel('ChiNhapHang')).toBe('Chi nhập hàng');
    expect(getCashflowTypeLabel('ChiLuong')).toBe('Chi lương nhân sự');
    expect(getCashflowTypeLabel('ChiVanHanhKhac')).toBe('Chi vận hành khác');
    expect(shortSupplierName('Công ty TNHH Hải Sản Biển Đông')).toBe('Hải Sản Biển Đông');
    expect(shortSupplierName('Nhà Phân Phối Thực Phẩm Sạch')).toBe('Thực Phẩm Sạch');

    const withDeposit = calculateCashflowSummary([
      {
        ma_giao_dich_quy: 'SQ-DEP',
        ngay_ghi_so: '2026-12-01 09:00:00',
        loai_thu_chi: 'ThuTienCoc',
        so_tien: 500_000,
        hinh_thuc_quy: 'TaiKhoanNganHang',
        ma_chung_tu_goc: 'PDB-01',
        so_du_quy_sau_gd: 10_500_000,
        dien_giai: 'Thu cọc bàn đoàn',
      },
      {
        ma_giao_dich_quy: 'SQ-OUT',
        ngay_ghi_so: '2026-12-01 10:00:00',
        loai_thu_chi: 'ChiVanHanhKhac',
        so_tien: 200_000,
        hinh_thuc_quy: 'TienMat',
        ma_chung_tu_goc: null,
        so_du_quy_sau_gd: 10_300_000,
        dien_giai: 'Mua đá viên',
      },
    ]);
    expect(withDeposit.depositInflow).toBe(500_000);
    expect(withDeposit.cashOut).toBe(200_000);

    const snap = makeFullSnap();
    snap.tbl_nha_cung_cap.push({
      ma_nha_cung_cap: 'NCC-01',
      ten_nha_cung_cap: 'Công ty TNHH Hải Sản Xanh',
      nguoi_lien_he: 'Anh Minh',
      so_dien_thoai: '0905000111',
      dia_chi: null,
      so_tai_khoan: null,
      cong_no_hien_tai: 0,
    });
    snap.tbl_nguyen_lieu.push({
      ma_nguyen_lieu: 'NL-01',
      ten_nguyen_lieu: 'Tôm Hùm',
      don_vi_tinh: 'Kg',
      so_luong_ton_kho: 3,
      nguong_ton_toi_thieu: 5,
      don_gia_nhap_bq: 900_000,
      han_su_dung: '2026-12-10',
    });
    snap.tbl_phieu_nhap_hang.push({
      ma_phieu_nhap: 'PN-01',
      ma_nha_cung_cap: 'NCC-01',
      ma_nguoi_nhan: 'NV-OWNER',
      ngay_nhap: '2026-12-01 07:00:00',
      tong_tien_hang: 2_700_000,
      tien_da_thanh_toan: 2_700_000,
      tien_no_lai: 0,
      nguoi_giao_hang: 'Anh Minh',
    });
    snap.tbl_chi_tiet_phieu_nhap.push({
      ma_chi_tiet_nhap: 'CTPN-01',
      ma_phieu_nhap: 'PN-01',
      ma_nguyen_lieu: 'NL-01',
      so_luong_nhap: 3,
      don_gia_nhap: 900_000,
      thanh_tien: 2_700_000,
      han_su_dung_lo: '2026-12-10',
    });
    expect(enrichInventoryItems(snap)[0].supplierName).toBe('Hải Sản Xanh');

    const emptyErr = validateImportOrderInput(
      {
        ma_nha_cung_cap: '',
        ma_nguyen_lieu: '',
        so_luong_nhap: 0,
        don_gia_nhap: -100,
        han_su_dung_lo: 'bad-date',
        tien_da_thanh_toan: -50,
        hinh_thuc_quy: 'TienMat',
      },
      '2026-12-01',
    );
    expect(emptyErr.valid).toBe(false);
    expect(Object.keys(emptyErr.errors)).toHaveLength(6);

    // QR & Member lookup edge cases
    expect(resolveTableFromQrInput(snap.tbl_ban, '').ok).toBe(false);
    expect(resolveTableFromQrInput(snap.tbl_ban, 'https://ac-rms.onrender.com/qr/B-101').ok).toBe(
      true,
    );
    expect(lookupGuestMemberByPhone(snap, '123').ok).toBe(false);
  });
});

describe('P4-01 — Services Config & Full apiClient Integration Coverage', () => {
  it('resolves default API URL from env or falls back to Render URL', () => {
    const prev = process.env.EXPO_PUBLIC_API_URL;
    try {
      delete process.env.EXPO_PUBLIC_API_URL;
      expect(getDefaultApiUrl()).toBe(DEFAULT_RENDER_API_URL);

      process.env.EXPO_PUBLIC_API_URL = 'http://192.168.1.99:4000/api/v1';
      expect(getDefaultApiUrl()).toBe('http://192.168.1.99:4000');

      process.env.EXPO_PUBLIC_API_URL = 'ftp://invalid.local';
      expect(getDefaultApiUrl()).toBe(DEFAULT_RENDER_API_URL);

      expect(normalizeServerUrl('http://[broken-url').ok).toBe(false);
    } finally {
      if (prev === undefined) delete process.env.EXPO_PUBLIC_API_URL;
      else process.env.EXPO_PUBLIC_API_URL = prev;
    }
  });

  it('covers fetchAuthMe, changePassword, fetchState, syncSnapshot, and network/HTTP error defaults', async () => {
    const okJson = (data: unknown) =>
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(data), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );

    const meRes = await apiClient.fetchAuthMe(DEFAULT_RENDER_API_URL, 'jwt-token', {
      fetchImpl: okJson({
        data: {
          user: {
            ma_tai_khoan: 'TK-01',
            ten_dang_nhap: 'owner.quyn',
            ma_nhan_vien: 'NV-OWNER',
            ho_ten: 'Nguyễn Tấn Quyn',
            role: 'Owner',
            ma_vai_tro: 'ROLE-OWNER',
          },
        },
      }) as unknown as typeof fetch,
    });
    expect(meRes.ok).toBe(true);

    const pwRes = await apiClient.changePassword(
      DEFAULT_RENDER_API_URL,
      'jwt-token',
      { currentPassword: 'old', newPassword: 'newpassword', confirmPassword: 'newpassword' },
      { fetchImpl: okJson({ status: 'password_updated' }) as unknown as typeof fetch },
    );
    expect(pwRes.ok).toBe(true);

    const stateRes = await apiClient.fetchState(DEFAULT_RENDER_API_URL, 'jwt-token', {
      fetchImpl: okJson({
        data: EMPTY_DATABASE_SNAPSHOT,
        meta: { role: 'Owner', authenticated: true, financialHiddenByRbac: false },
      }) as unknown as typeof fetch,
    });
    expect(stateRes.ok).toBe(true);

    const syncRes = await apiClient.syncSnapshot(
      DEFAULT_RENDER_API_URL,
      { snapshot: EMPTY_DATABASE_SNAPSHOT, actionType: 'TEST_SYNC' },
      'jwt-token',
      { fetchImpl: okJson({ status: 'synced' }) as unknown as typeof fetch },
    );
    expect(syncRes.ok).toBe(true);

    // Default error fallbacks for 401, 403, 500 without body message and network disconnect
    for (const status of [401, 403, 500]) {
      const errRes = await apiClient.fetchState(DEFAULT_RENDER_API_URL, null, {
        fetchImpl: vi
          .fn()
          .mockResolvedValue(
            new Response(JSON.stringify({}), {
              status,
              headers: { 'content-type': 'application/json' },
            }),
          ) as unknown as typeof fetch,
      });
      expect(errRes.ok).toBe(false);
      if (!errRes.ok) expect(errRes.status).toBe(status);
    }

    const netRes = await apiClient.checkHealth(DEFAULT_RENDER_API_URL, {
      fetchImpl: vi.fn().mockRejectedValue(new Error('Network request failed')) as unknown as typeof fetch,
    });
    expect(netRes.ok).toBe(false);
    if (!netRes.ok) {
      expect(netRes.isNetworkError).toBe(true);
      expect(netRes.code).toBe('NETWORK_ERROR');
    }
  });

  it('safeGoBack uses router.back() only when canGoBack() is true and falls back to replace otherwise', () => {
    const backWithHistory = vi.fn();
    const replaceWithHistory = vi.fn();
    safeGoBack(
      { canGoBack: () => true, back: backWithHistory, replace: replaceWithHistory },
      '/',
    );
    expect(backWithHistory).toHaveBeenCalledTimes(1);
    expect(replaceWithHistory).not.toHaveBeenCalled();

    const backWithoutHistory = vi.fn();
    const replaceWithoutHistory = vi.fn();
    safeGoBack(
      { canGoBack: () => false, back: backWithoutHistory, replace: replaceWithoutHistory },
      '/(staff)/profile',
    );
    expect(backWithoutHistory).not.toHaveBeenCalled();
    expect(replaceWithoutHistory).toHaveBeenCalledWith('/(staff)/profile');
  });

  it('decodes route params safely, generates non-colliding IDs, and formats local dates', () => {
    expect(safeDecodeRouteParam('B-101')).toBe('B-101');
    expect(safeDecodeRouteParam(['VIP%2001', 'B-102'])).toBe('VIP 01');
    expect(safeDecodeRouteParam(undefined)).toBe('');
    expect(safeDecodeRouteParam('%E0%A4%A')).toBe('%E0%A4%A');

    expect(getLocalIsoDate(new Date(2026, 11, 1, 0, 30, 0))).toBe('2026-12-01');

    const ids = new Set<string>();
    for (let i = 0; i < 50; i += 1) {
      const id = generateCompactId('ORD-', ids, 20);
      expect(id.startsWith('ORD-')).toBe(true);
      expect(id.length).toBeLessThanOrEqual(20);
    }
    expect(ids.size).toBe(50);
  });

  it('enforces bill lock, empty/reserved table release guards, latest cashflow, and staff age', () => {
    const snap = makeFullSnap();

    // Empty DangPhucVu table can be closed cleanly; once an item is added it is blocked (FR-02)
    expect(canReleaseEmptyTableSession(snap, 'B-101').allowed).toBe(true);
    expect(canCancelTableReservation(snap, 'B-103').allowed).toBe(false);
    snap.tbl_ban[2].trang_thai_ban = 'DaDat';
    expect(canCancelTableReservation(snap, 'B-103').allowed).toBe(true);

    // Bill lock guard: blocked with 0 completed items or DangCheBien items
    expect(canLockBillForOrder(snap, 'ORD-101').allowed).toBe(false);
    snap.tbl_chi_tiet_don_goi.push(
      {
        ma_chi_tiet_order: 'CT-DONE',
        ma_order: 'ORD-101',
        ma_mon_an: 'MON-01',
        so_luong: 1,
        don_gia_thoi_diem: 150_000,
        muc_do_cay_yc: 0,
        ghi_chu_mon: null,
        lan_goi: 1,
        nguon_goi: 'Waitstaff',
        thoi_gian_goi: '2026-12-01 11:02:00',
        trang_thai_mon: 'HoanThanh',
      },
      {
        ma_chi_tiet_order: 'CT-COOKING',
        ma_order: 'ORD-101',
        ma_mon_an: 'MON-01',
        so_luong: 1,
        don_gia_thoi_diem: 150_000,
        muc_do_cay_yc: 0,
        ghi_chu_mon: null,
        lan_goi: 1,
        nguon_goi: 'Waitstaff',
        thoi_gian_goi: '2026-12-01 11:03:00',
        trang_thai_mon: 'DangCheBien',
      },
    );
    expect(canReleaseEmptyTableSession(snap, 'B-101').allowed).toBe(false);
    expect(canLockBillForOrder(snap, 'ORD-101').allowed).toBe(false);
    expect(canCancelOrderItem('DangCheBien').allowed).toBe(false);

    snap.tbl_chi_tiet_don_goi[1].trang_thai_mon = 'HoanThanh';
    expect(canLockBillForOrder(snap, 'ORD-101').allowed).toBe(true);

    // KDS skips ChoThanhToan orders
    snap.tbl_don_goi_mon[0].trang_thai_order = 'ChoThanhToan';
    snap.tbl_chi_tiet_don_goi.push({
      ma_chi_tiet_order: 'CT-LOCKED-WAIT',
      ma_order: 'ORD-101',
      ma_mon_an: 'MON-01',
      so_luong: 1,
      don_gia_thoi_diem: 150_000,
      muc_do_cay_yc: 0,
      ghi_chu_mon: null,
      lan_goi: 1,
      nguon_goi: 'Waitstaff',
      thoi_gian_goi: '2026-12-01 11:04:00',
      trang_thai_mon: 'ChoCheBien',
    });
    expect(getKdsSortedQueue(snap)).toHaveLength(0);

    // Chronological latest balance regardless of DESC array order
    expect(getLatestCashflowBalance([], 0)).toBe(0);
    expect(
      getLatestCashflowBalance([
        {
          ma_giao_dich_quy: 'SQ-NEW',
          ngay_ghi_so: '2026-12-01 12:00:00',
          loai_thu_chi: 'ThuHoaDon',
          so_tien: 500_000,
          hinh_thuc_quy: 'TienMat',
          ma_chung_tu_goc: 'GD-2',
          so_du_quy_sau_gd: 105_500_000,
          dien_giai: null,
        },
        {
          ma_giao_dich_quy: 'SQ-OLD',
          ngay_ghi_so: '2026-12-01 09:00:00',
          loai_thu_chi: 'ThuHoaDon',
          so_tien: 200_000,
          hinh_thuc_quy: 'TienMat',
          ma_chung_tu_goc: 'GD-1',
          so_du_quy_sau_gd: 105_000_000,
          dien_giai: null,
        },
      ]),
    ).toBe(105_500_000);

    // Staff calendar & age >= 16 check
    const underage = validateCreateStaffInput(
      {
        ho_ten: 'Nguyễn Văn Trẻ',
        so_dien_thoai: '0905112233',
        cccd: '048099112233',
        ngay_sinh: '2015-01-01',
        ma_vai_tro: 'ROLE-WAITSTAFF',
        luong_co_ban_ca: 220_000,
        ten_dang_nhap: 'waiter.young',
        mat_khau: '123456',
      },
      '2026-12-01',
    );
    expect(underage.valid).toBe(false);
    expect(underage.fieldErrors.ngay_sinh).toBeTruthy();

    const impossibleDate = validateCreateStaffInput(
      {
        ho_ten: 'Nguyễn Văn Sai',
        so_dien_thoai: '0905112233',
        cccd: '048099112233',
        ngay_sinh: '2000-02-31',
        ma_vai_tro: 'ROLE-WAITSTAFF',
        luong_co_ban_ca: 220_000,
        ten_dang_nhap: 'waiter.baddate',
        mat_khau: '123456',
      },
      '2026-12-01',
    );
    expect(impossibleDate.valid).toBe(false);
    expect(impossibleDate.fieldErrors.ngay_sinh).toBeTruthy();
  });

  it('enforces floor management RBAC and KDS state transitions (prevents duplicate BOM deduction)', () => {
    expect(canManageFloorTables('Waitstaff')).toBe(true);
    expect(canManageFloorTables('Manager')).toBe(true);
    expect(canManageFloorTables('Owner')).toBe(true);

    expect(canManageFloorTables('Kitchen')).toBe(false);
    expect(canManageFloorTables('Cashier')).toBe(false);
    expect(canManageFloorTables('HR')).toBe(false);
    expect(canManageFloorTables('GuestQR')).toBe(false);
    expect(canManageFloorTables(null)).toBe(false);
    expect(canManageFloorTables(undefined)).toBe(false);

    expect(canTransitionKdsStatus('ChoCheBien', 'DangCheBien')).toBe(true);
    expect(canTransitionKdsStatus('DangCheBien', 'HoanThanh')).toBe(true);

    expect(canTransitionKdsStatus('ChoCheBien', 'HoanThanh')).toBe(false);
    expect(canTransitionKdsStatus('DangCheBien', 'DangCheBien')).toBe(false);
    expect(canTransitionKdsStatus('HoanThanh', 'DangCheBien')).toBe(false);
    expect(canTransitionKdsStatus('HoanThanh', 'HoanThanh')).toBe(false);
    expect(canTransitionKdsStatus('DaPhucVu', 'DangCheBien')).toBe(false);
    expect(canTransitionKdsStatus('DaPhucVu', 'HoanThanh')).toBe(false);
    expect(canTransitionKdsStatus('DaHuy', 'DangCheBien')).toBe(false);
    expect(canTransitionKdsStatus('DaHuy', 'HoanThanh')).toBe(false);
  });
});
