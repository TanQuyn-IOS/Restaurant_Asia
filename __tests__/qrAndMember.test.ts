import { describe, expect, it } from 'vitest';
import { resolveTableFromQrInput } from '@/domain/qrParser';
import { lookupGuestMemberByPhone } from '@/domain/memberLookup';
import { cloneSnapshot } from '@/domain/businessRules';
import { EMPTY_DATABASE_SNAPSHOT, type Ban } from '@/types/database';

const SAMPLE_TABLES: Ban[] = [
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
    trang_thai_ban: 'Trong',
  },
];

describe('qrParser — resolveTableFromQrInput', () => {
  it('resolves exact QR code, table ID, URL path, deep link, and JSON payload', () => {
    expect(resolveTableFromQrInput(SAMPLE_TABLES, 'QR-ACRMS-B101')).toMatchObject({
      ok: true,
      table: { ma_ban: 'B-101' },
    });
    expect(resolveTableFromQrInput(SAMPLE_TABLES, 'b101')).toMatchObject({
      ok: true,
      table: { ma_ban: 'B-101' },
    });
    expect(
      resolveTableFromQrInput(
        SAMPLE_TABLES,
        'https://ac-rms-asian-restaurant.onrender.com/qr/VIP-01',
      ),
    ).toMatchObject({
      ok: true,
      table: { ma_ban: 'VIP-01' },
    });
    expect(resolveTableFromQrInput(SAMPLE_TABLES, 'acrms://qr/B-101')).toMatchObject({
      ok: true,
      table: { ma_ban: 'B-101' },
    });
    expect(resolveTableFromQrInput(SAMPLE_TABLES, '{"ma_ban":"VIP-01"}')).toMatchObject({
      ok: true,
      table: { ma_ban: 'VIP-01' },
    });
  });

  it('returns error message for unknown or empty QR code', () => {
    expect(resolveTableFromQrInput(SAMPLE_TABLES, '').ok).toBe(false);
    expect(resolveTableFromQrInput(SAMPLE_TABLES, 'UNKNOWN-999').ok).toBe(false);
  });
});

describe('memberLookup — lookupGuestMemberByPhone', () => {
  it('finds VIP member regardless of phone formatting and calculates discount', () => {
    const snap = cloneSnapshot(EMPTY_DATABASE_SNAPSHOT);
    snap.tbl_khach_hang.push(
      {
        ma_khach_hang: 'KH-01',
        ho_ten: 'Lê Hoàng Nam',
        so_dien_thoai: '0905123456',
        email: null,
        loai_khach: 'VIP',
        hang_the: 'Diamond',
        diem_tich_luy: 1200,
        ngay_tao: '2026-01-01 00:00:00',
      },
      {
        ma_khach_hang: 'KH-02',
        ho_ten: 'Khách vãng lai',
        so_dien_thoai: '0905000000',
        email: null,
        loai_khach: 'VangLai',
        hang_the: 'Standard',
        diem_tich_luy: 0,
        ngay_tao: '2026-01-01 00:00:00',
      },
    );

    const found = lookupGuestMemberByPhone(snap, '0905-123-456');
    expect(found.ok).toBe(true);
    if (found.ok) {
      expect(found.member.discountPercent).toBe(15);
      expect(found.member.hang_the).toBe('Diamond');
    }

    expect(lookupGuestMemberByPhone(snap, '0905000000').ok).toBe(false);
    expect(lookupGuestMemberByPhone(snap, '123').ok).toBe(false);
  });
});
