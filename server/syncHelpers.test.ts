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
});
