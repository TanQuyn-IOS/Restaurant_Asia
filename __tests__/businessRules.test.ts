import { describe, expect, it } from 'vitest';
import {
  calculateCompletedOrderBill,
  canCancelOrderItem,
  canReleaseTableWithDeleteButton,
  classifyLeaveThreeState,
  cloneSnapshot,
  formatVnd,
  getKdsSortedQueue,
  validateNewPassword,
  verifyRbacPermission,
} from '@/domain/businessRules';
import { EMPTY_DATABASE_SNAPSHOT, type DatabaseSnapshot } from '@/types/database';

function makeBaseSnapshot(): DatabaseSnapshot {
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
      ma_ban: 'VIP-01',
      ten_ban: 'Phòng VIP 01',
      ma_khu_vuc: 'KV-VIP',
      loai_ban: 'VIP',
      so_ghe: 8,
      ma_qr_code: 'QR-ACRMS-VIP01',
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
      trang_thai_ban: 'Trong',
    },
  );
  snap.tbl_khach_hang.push({
    ma_khach_hang: 'KH-VIP',
    ho_ten: 'Nguyễn Minh Quân',
    so_dien_thoai: '0905123456',
    email: null,
    loai_khach: 'VIP',
    hang_the: 'Gold',
    diem_tich_luy: 320,
    ngay_tao: '2026-10-01 09:00:00',
  });
  snap.tbl_phieu_dat_ban.push({
    ma_phieu_dat: 'PDB-01',
    ma_khach_hang: 'KH-VIP',
    ma_ban: 'VIP-01',
    thoi_gian_dat: '2026-11-24 10:00:00',
    thoi_gian_den: '2026-11-24 18:00:00',
    so_nguoi: 6,
    tien_dat_coc: 200000,
    ghi_chu_tiec: null,
    trang_thai_dat: 'DaDen',
  });
  snap.tbl_mon_an.push(
    {
      ma_mon_an: 'MON-01',
      ten_mon_an: 'Vịt Quay Bắc Kinh',
      ma_danh_muc: 'DM-TH',
      don_gia: 500000,
      hinh_anh_url: null,
      mo_ta: null,
      muc_do_cay: 0,
      thoi_gian_nau_tb: 15,
      trang_thai_mon: 'ConMon',
      is_combo: false,
    },
    {
      ma_mon_an: 'MON-02',
      ten_mon_an: 'Lẩu Tomyum',
      ma_danh_muc: 'DM-TL',
      don_gia: 400000,
      hinh_anh_url: null,
      mo_ta: null,
      muc_do_cay: 2,
      thoi_gian_nau_tb: 10,
      trang_thai_mon: 'ConMon',
      is_combo: false,
    },
  );
  snap.tbl_don_goi_mon.push(
    {
      ma_order: 'ORD-VIP',
      ma_ban: 'VIP-01',
      ma_phieu_dat: 'PDB-01',
      ma_khach_hang: 'KH-VIP',
      ma_nhan_vien_phuc_vu: 'NV-PV01',
      loai_khach_phien: 'VIP',
      vip_flag: true,
      thoi_gian_mo_ban: '2026-11-24 18:00:00',
      trang_thai_order: 'DangPhucVu',
    },
    {
      ma_order: 'ORD-101',
      ma_ban: 'B-101',
      ma_phieu_dat: null,
      ma_khach_hang: null,
      ma_nhan_vien_phuc_vu: 'NV-PV01',
      loai_khach_phien: 'VangLai',
      vip_flag: false,
      thoi_gian_mo_ban: '2026-11-24 17:30:00',
      trang_thai_order: 'DangPhucVu',
    },
  );
  return snap;
}

describe('businessRules — FR-15 Bill Calculation', () => {
  it('only counts HoanThanh and DaPhucVu items, applies VIP Gold 10%, VAT 8%, and deducts deposit', () => {
    const snap = makeBaseSnapshot();
    snap.tbl_chi_tiet_don_goi.push(
      {
        ma_chi_tiet_order: 'CT-1',
        ma_order: 'ORD-VIP',
        ma_mon_an: 'MON-01',
        so_luong: 2, // 1,000,000
        don_gia_thoi_diem: 500000,
        muc_do_cay_yc: 0,
        ghi_chu_mon: null,
        lan_goi: 1,
        nguon_goi: 'Waitstaff',
        thoi_gian_goi: '2026-11-24 18:05:00',
        trang_thai_mon: 'HoanThanh',
      },
      {
        ma_chi_tiet_order: 'CT-2',
        ma_order: 'ORD-VIP',
        ma_mon_an: 'MON-02',
        so_luong: 1, // ignored because still ChoCheBien
        don_gia_thoi_diem: 400000,
        muc_do_cay_yc: 2,
        ghi_chu_mon: null,
        lan_goi: 1,
        nguon_goi: 'MobileQR',
        thoi_gian_goi: '2026-11-24 18:06:00',
        trang_thai_mon: 'ChoCheBien',
      },
      {
        ma_chi_tiet_order: 'CT-3',
        ma_order: 'ORD-VIP',
        ma_mon_an: 'MON-02',
        so_luong: 1, // ignored because DaHuy
        don_gia_thoi_diem: 400000,
        muc_do_cay_yc: 1,
        ghi_chu_mon: null,
        lan_goi: 1,
        nguon_goi: 'Waitstaff',
        thoi_gian_goi: '2026-11-24 18:07:00',
        trang_thai_mon: 'DaHuy',
      },
    );

    const calc = calculateCompletedOrderBill(snap, 'ORD-VIP');
    expect(calc.completedItemsCount).toBe(1);
    expect(calc.pendingItemsCount).toBe(1);
    expect(calc.tongTienMonHoanThanh).toBe(1000000);
    expect(calc.tyLeGiamVip).toBe(0.1);
    expect(calc.tienGiamGia).toBe(100000);
    expect(calc.tienThueVat).toBe(72000); // 8% of 900,000
    expect(calc.tienCocTru).toBe(200000);
    expect(calc.tongTienPhaiTra).toBe(772000); // 900,000 + 72,000 - 200,000
  });
});

describe('businessRules — FR-11 Cancel Item & FR-02 DELETE Table', () => {
  it('allows cancelling ChoCheBien and blocks DangCheBien/HoanThanh', () => {
    expect(canCancelOrderItem('ChoCheBien').allowed).toBe(true);
    expect(canCancelOrderItem('DangCheBien').allowed).toBe(false);
    expect(canCancelOrderItem('HoanThanh').allowed).toBe(false);
    expect(canCancelOrderItem('DaPhucVu').allowed).toBe(false);
  });

  it('blocks DELETE button before invoice is DaThanhToan and allows after payment', () => {
    const snap = makeBaseSnapshot();
    expect(canReleaseTableWithDeleteButton(snap, 'B-102').allowed).toBe(false); // already empty
    expect(canReleaseTableWithDeleteButton(snap, 'B-101').allowed).toBe(false); // no invoice

    snap.tbl_hoa_don.push({
      ma_hoa_don: 'HD-1',
      ma_order: 'ORD-101',
      ma_khach_hang: null,
      ma_thu_ngan: 'NV-TN01',
      ngay_lap_hoa_don: '2026-11-24 18:30:00',
      tong_tien_mon: 500000,
      tien_giam_gia: 0,
      tien_coc_tru: 0,
      tien_thue_vat: 40000,
      tong_tien_phai_tra: 540000,
      xuat_vat: false,
      ma_so_thue_vat: null,
      ten_cong_ty_vat: null,
      trang_thai_tt: 'ChoThanhToan',
    });
    expect(canReleaseTableWithDeleteButton(snap, 'B-101').allowed).toBe(false);

    snap.tbl_hoa_don[0].trang_thai_tt = 'DaThanhToan';
    expect(canReleaseTableWithDeleteButton(snap, 'B-101').allowed).toBe(true);
  });
});

describe('businessRules — RBAC, Leave 3-State, Password & KDS Queue', () => {
  it('enforces FR-17 Cashier Read-only and FR-19 Manager hidden cashflow', () => {
    expect(verifyRbacPermission('Manager', 'VIEW_CASHFLOW')).toMatchObject({
      allowed: false,
      statusCode: 403,
    });
    expect(verifyRbacPermission('Owner', 'VIEW_CASHFLOW')).toMatchObject({
      allowed: true,
      statusCode: 200,
    });
    expect(verifyRbacPermission('Cashier', 'MODIFY_INVOICE_ITEMS')).toMatchObject({
      allowed: false,
      statusCode: 403,
    });
    expect(verifyRbacPermission('Waitstaff', 'MODIFY_INVOICE_ITEMS')).toMatchObject({
      allowed: true,
      statusCode: 200,
    });
  });

  it('classifies leave requests into DaNghi, DangNghi, SapNghi', () => {
    expect(classifyLeaveThreeState('2026-11-20', '2026-11-24')).toBe('DaNghi');
    expect(classifyLeaveThreeState('2026-11-24', '2026-11-24')).toBe('DangNghi');
    expect(classifyLeaveThreeState('2026-11-29', '2026-11-24')).toBe('SapNghi');
  });

  it('validates new password rules', () => {
    expect(validateNewPassword('', '123456', '123456')).toBeTruthy();
    expect(validateNewPassword('123456', '123', '123')).toBeTruthy();
    expect(validateNewPassword('123456', '123456', '123456')).toBeTruthy();
    expect(validateNewPassword('123456', 'abcdef', 'abcdeg')).toBeTruthy();
    expect(validateNewPassword('123456', 'NewPass2026', 'NewPass2026')).toBeNull();
  });

  it('pins VIP Flag dishes above regular FIFO dishes and marks overdue items', () => {
    const snap = makeBaseSnapshot();
    snap.tbl_chi_tiet_don_goi.push(
      {
        ma_chi_tiet_order: 'CT-REG',
        ma_order: 'ORD-101',
        ma_mon_an: 'MON-02', // standard 10m
        so_luong: 1,
        don_gia_thoi_diem: 400000,
        muc_do_cay_yc: 2,
        ghi_chu_mon: null,
        lan_goi: 1,
        nguon_goi: 'Waitstaff',
        thoi_gian_goi: '2026-11-24 18:00:00',
        trang_thai_mon: 'ChoCheBien',
      },
      {
        ma_chi_tiet_order: 'CT-VIP',
        ma_order: 'ORD-VIP',
        ma_mon_an: 'MON-01', // standard 15m
        so_luong: 1,
        don_gia_thoi_diem: 500000,
        muc_do_cay_yc: 0,
        ghi_chu_mon: null,
        lan_goi: 1,
        nguon_goi: 'MobileQR',
        thoi_gian_goi: '2026-11-24 18:10:00',
        trang_thai_mon: 'ChoCheBien',
      },
    );

    const nowMs = Date.parse('2026-11-24T18:20:00Z');
    const queue = getKdsSortedQueue(snap, nowMs);

    expect(queue).toHaveLength(2);
    expect(queue[0].item.ma_chi_tiet_order).toBe('CT-VIP');
    expect(queue[0].isVip).toBe(true);
    expect(queue[0].isOverdue).toBe(false); // 10m <= 15m
    expect(queue[1].item.ma_chi_tiet_order).toBe('CT-REG');
    expect(queue[1].isOverdue).toBe(true); // 20m > 10m
  });

  it('formats Vietnamese currency cleanly', () => {
    expect(formatVnd(1250000)).toBe('1.250.000đ');
    expect(formatVnd(0)).toBe('0đ');
  });
});
