import type {
  CardTier,
  CustomerGroupType,
  DatabaseSnapshot,
  KhachDoan,
  KhachHang,
} from '@/types/database';

export interface GuestMemberProfile {
  ma_khach_hang: string;
  ho_ten: string;
  so_dien_thoai: string;
  loai_khach: CustomerGroupType;
  hang_the: CardTier;
  diem_tich_luy: number;
  discountPercent: number;
  companyName: string | null;
}

export function getTierDiscountPercent(tier: CardTier): number {
  if (tier === 'Diamond') return 15;
  if (tier === 'Gold') return 10;
  if (tier === 'Silver') return 5;
  return 0;
}

export function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

/**
 * Tra cứu thành viên/VIP qua SĐT (không cần mật khẩu) dành cho Cổng Khách hàng Mobile QR.
 */
export function lookupGuestMemberByPhone(
  snapshot: DatabaseSnapshot,
  rawPhone: string,
): { ok: true; member: GuestMemberProfile } | { ok: false; message: string } {
  const digits = normalizePhoneDigits(rawPhone);
  if (digits.length < 9 || digits.length > 11) {
    return {
      ok: false,
      message: 'Số điện thoại cần gồm 9 đến 11 chữ số (ví dụ: 0905123456).',
    };
  }

  const kh: KhachHang | undefined = snapshot.tbl_khach_hang.find(
    (k) => k.so_dien_thoai && normalizePhoneDigits(k.so_dien_thoai) === digits,
  );
  if (!kh || kh.loai_khach === 'VangLai') {
    return {
      ok: false,
      message:
        'Chưa tìm thấy hồ sơ thành viên với SĐT này. Bạn vẫn có thể gọi món bình thường hoặc nhờ phục vụ đăng ký thẻ tại bàn.',
    };
  }

  const doan: KhachDoan | undefined = snapshot.tbl_khach_doan.find(
    (d) => d.ma_khach_hang === kh.ma_khach_hang,
  );

  return {
    ok: true,
    member: {
      ma_khach_hang: kh.ma_khach_hang,
      ho_ten: kh.ho_ten,
      so_dien_thoai: kh.so_dien_thoai ?? digits,
      loai_khach: kh.loai_khach,
      hang_the: kh.hang_the,
      diem_tich_luy: kh.diem_tich_luy,
      discountPercent: getTierDiscountPercent(kh.hang_the),
      companyName: doan?.ten_cong_ty ?? null,
    },
  };
}
