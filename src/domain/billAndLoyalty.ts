import type { CardTier, DatabaseSnapshot, KhachHang } from '@/types/database';

// ============================================================================
// AC-RMS — TÍNH TOÁN HÓA ĐƠN, ĐỔI ĐIỂM THÀNH VIÊN & THĂNG HẠNG THẺ
// ============================================================================

/** Quy đổi 1 điểm tích lũy = 1.000 VNĐ giảm trực tiếp vào tiền món (trước VAT). */
export const POINT_VALUE_VND = 1000;

/** Tích lũy 1 điểm cho mỗi 10.000 VNĐ thực trả trên hóa đơn. */
export const EARN_POINT_UNIT_VND = 10000;

/** Thuế GTGT dịch vụ ăn uống (F&B): 8%. */
export const VAT_RATE = 0.08;

/** Ngưỡng điểm tích lũy tối thiểu cho từng hạng thẻ (khớp với seedData 27 bảng). */
export const TIER_POINT_THRESHOLDS: { tier: CardTier; minPoints: number }[] = [
  { tier: 'Diamond', minPoints: 2000 },
  { tier: 'Gold', minPoints: 1000 },
  { tier: 'Silver', minPoints: 300 },
  { tier: 'Standard', minPoints: 0 },
];

const TIER_RANK: Record<CardTier, number> = {
  Standard: 0,
  Silver: 1,
  Gold: 2,
  Diamond: 3,
};

export function getTierDiscountRate(tier: CardTier | undefined): number {
  if (tier === 'Diamond') return 0.15;
  if (tier === 'Gold') return 0.1;
  if (tier === 'Silver') return 0.05;
  return 0;
}

/** Xác định hạng thẻ mới dựa trên điểm tích lũy (chỉ thăng hạng, không hạ hạng đã cấp thủ công). */
export function resolveUpgradedTier(currentTier: CardTier, totalPoints: number): CardTier {
  const computed =
    TIER_POINT_THRESHOLDS.find((t) => totalPoints >= t.minPoints)?.tier ?? 'Standard';
  return TIER_RANK[computed] > TIER_RANK[currentTier] ? computed : currentTier;
}

/** Tính số điểm tối đa khách có thể dùng cho hóa đơn này (không vượt quá tiền món sau giảm thẻ). */
export function getMaxRedeemablePoints(
  customer: Pick<KhachHang, 'loai_khach' | 'diem_tich_luy'> | null | undefined,
  subtotalAfterTierDiscount: number,
): number {
  if (!customer || customer.loai_khach === 'VangLai' || customer.diem_tich_luy <= 0) {
    return 0;
  }
  const maxByBill = Math.floor(Math.max(0, subtotalAfterTierDiscount) / POINT_VALUE_VND);
  return Math.max(0, Math.min(Math.floor(customer.diem_tich_luy), maxByBill));
}

export interface CompletedBillBreakdown {
  completedItemsCount: number;
  pendingItemsCount: number;
  tongTienMonHoanThanh: number;
  tienCocTru: number;
  tyLeGiamVip: number;
  tienGiamHangThe: number;
  diemSuDung: number;
  tienGiamDiem: number;
  tienGiamGia: number;
  tienThueVat: number;
  tongTienPhaiTra: number;
}

/**
 * RÀNG BUỘC SỐNG CÒN FR-15 & UC-05:
 * Chỉ các món có trạng thái IN ('HoanThanh', 'DaPhucVu') mới được nạp vào tổng tiền hóa đơn!
 * Hỗ trợ tùy chọn `redeemPoints` để quy đổi điểm thành viên (mặc định 0).
 */
export function calculateCompletedOrderBill(
  snapshot: DatabaseSnapshot,
  maOrder: string,
  redeemPoints = 0,
): CompletedBillBreakdown {
  const order = snapshot.tbl_don_goi_mon.find((o) => o.ma_order === maOrder);
  const allItems = snapshot.tbl_chi_tiet_don_goi.filter(
    (i) => i.ma_order === maOrder && i.trang_thai_mon !== 'DaHuy',
  );

  const completedItems = allItems.filter(
    (i) => i.trang_thai_mon === 'HoanThanh' || i.trang_thai_mon === 'DaPhucVu',
  );
  const pendingItems = allItems.filter(
    (i) => i.trang_thai_mon === 'ChoCheBien' || i.trang_thai_mon === 'DangCheBien',
  );

  const tongTienMonHoanThanh = completedItems.reduce(
    (sum, item) => sum + Number(item.don_gia_thoi_diem) * Number(item.so_luong),
    0,
  );

  let tienCocTru = 0;
  if (order?.ma_phieu_dat) {
    const phieuDat = snapshot.tbl_phieu_dat_ban.find((p) => p.ma_phieu_dat === order.ma_phieu_dat);
    if (phieuDat && phieuDat.trang_thai_dat !== 'DaHuy') {
      tienCocTru = Number(phieuDat.tien_dat_coc || 0);
    }
  }

  const kh = order?.ma_khach_hang
    ? snapshot.tbl_khach_hang.find((k) => k.ma_khach_hang === order.ma_khach_hang)
    : undefined;
  const tyLeGiamVip = getTierDiscountRate(kh?.hang_the);

  const tienGiamHangThe = Math.round(tongTienMonHoanThanh * tyLeGiamVip);
  const afterTier = Math.max(0, tongTienMonHoanThanh - tienGiamHangThe);

  const safeRequestedPoints = Number.isFinite(redeemPoints) && redeemPoints > 0 ? Math.floor(redeemPoints) : 0;
  const maxPoints = getMaxRedeemablePoints(kh, afterTier);
  const diemSuDung = Math.min(safeRequestedPoints, maxPoints);
  const tienGiamDiem = diemSuDung * POINT_VALUE_VND;

  const tienGiamGia = tienGiamHangThe + tienGiamDiem;
  const sauGiam = Math.max(0, tongTienMonHoanThanh - tienGiamGia);
  const tienThueVat = Math.round(sauGiam * VAT_RATE);
  const tongTienPhaiTra = Math.max(0, sauGiam + tienThueVat - tienCocTru);

  return {
    completedItemsCount: completedItems.length,
    pendingItemsCount: pendingItems.length,
    tongTienMonHoanThanh,
    tienCocTru,
    tyLeGiamVip,
    tienGiamHangThe,
    diemSuDung,
    tienGiamDiem,
    tienGiamGia,
    tienThueVat,
    tongTienPhaiTra,
  };
}
