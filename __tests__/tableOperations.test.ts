import { describe, expect, it } from 'vitest';
import {
  applyDetachMergedTable,
  applyTransferOrMergeTable,
} from '@/domain/tableOperations';
import { cloneSnapshot } from '@/domain/businessRules';
import { EMPTY_DATABASE_SNAPSHOT, type DatabaseSnapshot } from '@/types/database';

function buildTablesSnapshot(): DatabaseSnapshot {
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
      so_ghe: 6,
      ma_qr_code: 'QR-ACRMS-B103',
      ma_ban_chinh: null,
      trang_thai_ban: 'Trong',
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
      thoi_gian_mo_ban: '2026-11-24 18:00:00',
      trang_thai_order: 'DangPhucVu',
    },
    {
      ma_order: 'ORD-102',
      ma_ban: 'B-102',
      ma_phieu_dat: null,
      ma_khach_hang: null,
      ma_nhan_vien_phuc_vu: 'NV-PV01',
      loai_khach_phien: 'VangLai',
      vip_flag: false,
      thoi_gian_mo_ban: '2026-11-24 18:05:00',
      trang_thai_order: 'DangPhucVu',
    },
  );
  snap.tbl_chi_tiet_don_goi.push({
    ma_chi_tiet_order: 'CT-102-A',
    ma_order: 'ORD-102',
    ma_mon_an: 'MON-01',
    so_luong: 2,
    don_gia_thoi_diem: 120000,
    muc_do_cay_yc: 1,
    ghi_chu_mon: 'Ít hành',
    lan_goi: 1,
    nguon_goi: 'MobileQR',
    thoi_gian_goi: '2026-11-24 18:06:00',
    trang_thai_mon: 'HoanThanh',
  });
  return snap;
}

describe('tableOperations — Transfer, Merge & Detach', () => {
  it('transfers an active table to an empty table cleanly', () => {
    const snap = buildTablesSnapshot();
    const res = applyTransferOrMergeTable(snap, 'B-101', 'B-103', 'transfer');
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.selectedTableId).toBe('B-103');
    expect(res.snapshot.tbl_ban.find((b) => b.ma_ban === 'B-101')?.trang_thai_ban).toBe('Trong');
    expect(res.snapshot.tbl_ban.find((b) => b.ma_ban === 'B-103')?.trang_thai_ban).toBe('DangPhucVu');
    expect(res.snapshot.tbl_don_goi_mon.find((o) => o.ma_order === 'ORD-101')?.ma_ban).toBe('B-103');
  });

  it('merges an active table preserving item origin tag, then detaches restoring exact items', () => {
    const snap = buildTablesSnapshot();
    const merged = applyTransferOrMergeTable(snap, 'B-101', 'B-102', 'merge');
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;

    const movedItem = merged.snapshot.tbl_chi_tiet_don_goi.find(
      (i) => i.ma_chi_tiet_order === 'CT-102-A',
    );
    expect(movedItem?.ma_order).toBe('ORD-101');
    expect(movedItem?.ghi_chu_mon).toBe('[BAN:B-102] Ít hành');

    const detached = applyDetachMergedTable(merged.snapshot, 'B-102', '2026-11-24 18:30:00');
    expect(detached.ok).toBe(true);
    if (!detached.ok) return;

    expect(detached.kind).toBe('restored_with_items');
    expect(detached.restoredUnitsCount).toBe(2);
    const restoredItem = detached.snapshot.tbl_chi_tiet_don_goi.find(
      (i) => i.ma_chi_tiet_order === 'CT-102-A',
    );
    expect(restoredItem?.ma_order).toBe(detached.newOrderId);
    expect(restoredItem?.ghi_chu_mon).toBe('Ít hành');
  });

  it('returns an empty merged child table back to Trong on detach', () => {
    const snap = buildTablesSnapshot();
    const merged = applyTransferOrMergeTable(snap, 'B-101', 'B-103', 'merge');
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;

    const detached = applyDetachMergedTable(merged.snapshot, 'B-103');
    expect(detached.ok).toBe(true);
    if (!detached.ok) return;

    expect(detached.kind).toBe('returned_empty');
    expect(detached.snapshot.tbl_ban.find((b) => b.ma_ban === 'B-103')?.trang_thai_ban).toBe('Trong');
  });
});
