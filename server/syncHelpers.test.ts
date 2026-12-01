import { describe, expect, it } from 'vitest';
import { INITIAL_DATABASE_SNAPSHOT } from '../src/data/seedData';
import type { DatabaseSnapshot } from '../src/types/database';
import { mergeClientSnapshotForSync, sanitizeSnapshotForRole } from './syncHelpers';

function cloneSnap(): DatabaseSnapshot {
  return JSON.parse(JSON.stringify(INITIAL_DATABASE_SNAPSHOT)) as DatabaseSnapshot;
}

describe('Server Sync Merge & RBAC Sanitization', () => {
  it('appends new Cashier ThuHoaDon ledger entry onto full server cashbook with accurate running balance', () => {
    const server = cloneSnap();
    const initialCount = server.tbl_so_quy_dong_tien.length;
    const lastServerBalance = Number(
      server.tbl_so_quy_dong_tien[initialCount - 1]?.so_du_quy_sau_gd ?? 0,
    );

    const cashierClient = sanitizeSnapshotForRole(cloneSnap(), 'Cashier');
    expect(cashierClient.tbl_so_quy_dong_tien).toEqual([]);

    cashierClient.tbl_so_quy_dong_tien.push({
      ma_giao_dich_quy: 'SQ-HD-TEST-01',
      ngay_ghi_so: '2026-12-01 12:30:00',
      loai_thu_chi: 'ThuHoaDon',
      so_tien: 450000,
      hinh_thuc_quy: 'TaiKhoanNganHang',
      ma_chung_tu_goc: 'GD-TEST-01',
      so_du_quy_sau_gd: 125450000,
      dien_giai: 'Thu tiền hóa đơn test',
    });

    const merged = mergeClientSnapshotForSync(server, cashierClient, 'Cashier');
    expect(merged.tbl_so_quy_dong_tien).toHaveLength(initialCount + 1);
    const appended = merged.tbl_so_quy_dong_tien[merged.tbl_so_quy_dong_tien.length - 1];
    expect(appended.ma_giao_dich_quy).toBe('SQ-HD-TEST-01');
    expect(appended.so_du_quy_sau_gd).toBe(lastServerBalance + 450000);
  });

  it('preserves ingredient import cost when non-Owner KDS syncs deducted stock quantities', () => {
    const server = cloneSnap();
    const originalCost = server.tbl_nguyen_lieu[0].don_gia_nhap_bq;
    expect(originalCost).toBeGreaterThan(0);

    const kitchenClient = sanitizeSnapshotForRole(cloneSnap(), 'Kitchen');
    expect(kitchenClient.tbl_nguyen_lieu[0].don_gia_nhap_bq).toBe(0);
    kitchenClient.tbl_nguyen_lieu[0].so_luong_ton_kho = Number(
      (kitchenClient.tbl_nguyen_lieu[0].so_luong_ton_kho - 1.5).toFixed(3),
    );

    const merged = mergeClientSnapshotForSync(server, kitchenClient, 'Kitchen');
    expect(merged.tbl_nguyen_lieu[0].so_luong_ton_kho).toBe(
      kitchenClient.tbl_nguyen_lieu[0].so_luong_ton_kho,
    );
    expect(merged.tbl_nguyen_lieu[0].don_gia_nhap_bq).toBe(originalCost);
    expect(merged.tbl_phieu_nhap_hang).toEqual(server.tbl_phieu_nhap_hang);
  });

  it('ignores forged expense entries or guest cashbook injections from non-Owner clients', () => {
    const server = cloneSnap();
    const initialCount = server.tbl_so_quy_dong_tien.length;

    const guestClient = sanitizeSnapshotForRole(cloneSnap(), 'GuestQR');
    guestClient.tbl_so_quy_dong_tien.push({
      ma_giao_dich_quy: 'SQ-FAKE-GUEST',
      ngay_ghi_so: '2026-12-01 12:30:00',
      loai_thu_chi: 'ThuHoaDon',
      so_tien: 999999,
      hinh_thuc_quy: 'TienMat',
      ma_chung_tu_goc: 'FAKE',
      so_du_quy_sau_gd: 999999,
      dien_giai: 'Fake guest injection',
    });

    const mergedGuest = mergeClientSnapshotForSync(server, guestClient, 'GuestQR');
    expect(mergedGuest.tbl_so_quy_dong_tien).toHaveLength(initialCount);

    const staffClient = sanitizeSnapshotForRole(cloneSnap(), 'Waitstaff');
    staffClient.tbl_so_quy_dong_tien.push({
      ma_giao_dich_quy: 'SQ-FORGED-EXPENSE',
      ngay_ghi_so: '2026-12-01 12:30:00',
      loai_thu_chi: 'ChiNhapHang',
      so_tien: 5000000,
      hinh_thuc_quy: 'TienMat',
      ma_chung_tu_goc: 'PN-FAKE',
      so_du_quy_sau_gd: 0,
      dien_giai: 'Forged expense',
    });

    const mergedStaff = mergeClientSnapshotForSync(server, staffClient, 'Waitstaff');
    expect(mergedStaff.tbl_so_quy_dong_tien).toHaveLength(initialCount);
  });

  it('merges verified reservation deposit refund (Waitstaff/Manager) and HR payroll settlement outflows while blocking unverified outflows', () => {
    const server = cloneSnap();
    const initialCount = server.tbl_so_quy_dong_tien.length;
    const initialBalance = Number(
      server.tbl_so_quy_dong_tien[initialCount - 1]?.so_du_quy_sau_gd ?? 0,
    );

    // 1. Waitstaff cancels PDB-03 (500,000đ deposit) with verified refund
    const waiterClient = sanitizeSnapshotForRole(cloneSnap(), 'Waitstaff');
    const pdb03 = waiterClient.tbl_phieu_dat_ban.find((p) => p.ma_phieu_dat === 'PDB-03')!;
    pdb03.trang_thai_dat = 'DaHuy';
    waiterClient.tbl_so_quy_dong_tien.push({
      ma_giao_dich_quy: 'SQ-REFUND-PDB03',
      ngay_ghi_so: '2026-11-24 19:00:00',
      loai_thu_chi: 'ChiVanHanhKhac',
      so_tien: 500_000,
      hinh_thuc_quy: 'TienMat',
      ma_chung_tu_goc: 'PDB-03',
      so_du_quy_sau_gd: -500_000,
      dien_giai: 'Hoàn cọc PDB-03',
    });
    // Also inject a forged ChiVanHanhKhac with wrong amount -> must be ignored
    waiterClient.tbl_so_quy_dong_tien.push({
      ma_giao_dich_quy: 'SQ-REFUND-FAKE',
      ngay_ghi_so: '2026-11-24 19:01:00',
      loai_thu_chi: 'ChiVanHanhKhac',
      so_tien: 9_000_000,
      hinh_thuc_quy: 'TienMat',
      ma_chung_tu_goc: 'PDB-02',
      so_du_quy_sau_gd: -9_000_000,
      dien_giai: 'Hoàn khống',
    });

    const afterRefund = mergeClientSnapshotForSync(server, waiterClient, 'Waitstaff');
    expect(afterRefund.tbl_so_quy_dong_tien).toHaveLength(initialCount + 1);
    const refundRow =
      afterRefund.tbl_so_quy_dong_tien[afterRefund.tbl_so_quy_dong_tien.length - 1];
    expect(refundRow.ma_giao_dich_quy).toBe('SQ-REFUND-PDB03');
    expect(refundRow.so_du_quy_sau_gd).toBe(initialBalance - 500_000);

    // 2. HR settles unpaid BL-202611-TN01 (6,788,000đ) via fallback sync
    const hrClient = sanitizeSnapshotForRole(cloneSnap(), 'HR');
    const unpaidRow = hrClient.tbl_bang_luong.find((b) => b.ma_bang_luong === 'BL-202611-TN01')!;
    unpaidRow.ngay_chi_tra = '2026-11-30 18:00:00';
    hrClient.tbl_so_quy_dong_tien.push({
      ma_giao_dich_quy: 'SQ-LUONG-202611',
      ngay_ghi_so: '2026-11-30 18:00:00',
      loai_thu_chi: 'ChiLuong',
      so_tien: Number(unpaidRow.tong_luong_thuc_linh),
      hinh_thuc_quy: 'TaiKhoanNganHang',
      ma_chung_tu_goc: 'BL-2026-11',
      so_du_quy_sau_gd: -Number(unpaidRow.tong_luong_thuc_linh),
      dien_giai: 'Chi lương tháng 2026-11',
    });

    const afterPayroll = mergeClientSnapshotForSync(afterRefund, hrClient, 'HR');
    expect(afterPayroll.tbl_so_quy_dong_tien).toHaveLength(initialCount + 2);
    const payrollTx =
      afterPayroll.tbl_so_quy_dong_tien[afterPayroll.tbl_so_quy_dong_tien.length - 1];
    expect(payrollTx.loai_thu_chi).toBe('ChiLuong');
    expect(payrollTx.so_du_quy_sau_gd).toBe(
      initialBalance - 500_000 - Number(unpaidRow.tong_luong_thuc_linh),
    );
  });

  it('protects Owner cashbook, suppliers, imports, and ingredient costs if Owner client sends stripped snapshot', () => {
    const server = cloneSnap();
    const strippedOwner = sanitizeSnapshotForRole(cloneSnap(), 'GuestQR');
    // Owner adds a new manual expense onto a stripped local snapshot
    strippedOwner.tbl_so_quy_dong_tien.push({
      ma_giao_dich_quy: 'SQ-OWNER-NEW',
      ngay_ghi_so: '2026-11-25 10:00:00',
      loai_thu_chi: 'ChiVanHanhKhac',
      so_tien: 200_000,
      hinh_thuc_quy: 'TienMat',
      ma_chung_tu_goc: null,
      so_du_quy_sau_gd: -200_000,
      dien_giai: 'Mua đá viên',
    });

    const merged = mergeClientSnapshotForSync(server, strippedOwner, 'Owner');
    expect(merged.tbl_so_quy_dong_tien).toHaveLength(server.tbl_so_quy_dong_tien.length + 1);
    expect(merged.tbl_nha_cung_cap).toHaveLength(server.tbl_nha_cung_cap.length);
    expect(merged.tbl_phieu_nhap_hang).toHaveLength(server.tbl_phieu_nhap_hang.length);
    expect(merged.tbl_nguyen_lieu[0].don_gia_nhap_bq).toBe(
      server.tbl_nguyen_lieu[0].don_gia_nhap_bq,
    );
  });
});
