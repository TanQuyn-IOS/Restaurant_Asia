import type { DatabaseSnapshot } from '@/types/database';

// ============================================================================
// AC-RMS — NGHIỆP VỤ ĐỊNH MỨC BOM, MỞ RỘNG COMBO & TRỪ KHO NGUYÊN LIỆU
// ============================================================================

export interface BomRequirement {
  ma_nguyen_lieu: string;
  ten_nguyen_lieu: string;
  don_vi_tinh: string;
  so_luong_can: number;
  ton_hien_tai: number;
}

export interface BomDeductionResult {
  deductedCount: number;
  depletedIngredients: string[];
  lowStockIngredients: string[];
  autoSoldOutDishes: string[];
}

/**
 * Quy đổi tổng lượng nguyên liệu tiêu hao cho `quantity` phần món `maMonAn`.
 * Tự động mở rộng các món thành phần trong `tbl_chi_tiet_combo` nếu món là gói Combo.
 */
export function resolveDishBomConsumption(
  snapshot: DatabaseSnapshot,
  maMonAn: string,
  quantity: number,
): BomRequirement[] {
  const dish = snapshot.tbl_mon_an.find((m) => m.ma_mon_an === maMonAn);
  if (!dish || quantity <= 0) return [];

  const dishPortions = new Map<string, number>();
  const addPortion = (id: string, qty: number) => {
    dishPortions.set(id, (dishPortions.get(id) ?? 0) + qty);
  };

  if (dish.is_combo) {
    const comboLines = snapshot.tbl_chi_tiet_combo.filter((c) => c.ma_combo === maMonAn);
    for (const line of comboLines) {
      addPortion(line.ma_mon_thanh_phan, Number(line.so_luong_mon) * quantity);
    }
  }
  // Luôn kiểm tra cả định mức gắn trực tiếp trên chính mã món (nếu có)
  addPortion(maMonAn, quantity);

  const needByIngredient = new Map<string, number>();
  for (const [targetDishId, portionQty] of dishPortions.entries()) {
    const boms = snapshot.tbl_dinh_muc_mon.filter((b) => b.ma_mon_an === targetDishId);
    for (const bom of boms) {
      const unitUse =
        Number(bom.dinh_luong_tieu_hao) *
        portionQty *
        (1 + Number(bom.ty_le_hao_hut || 0) / 100);
      needByIngredient.set(
        bom.ma_nguyen_lieu,
        (needByIngredient.get(bom.ma_nguyen_lieu) ?? 0) + unitUse,
      );
    }
  }

  const ingredientMap = new Map(snapshot.tbl_nguyen_lieu.map((n) => [n.ma_nguyen_lieu, n]));
  const result: BomRequirement[] = [];
  for (const [ingId, rawQty] of needByIngredient.entries()) {
    const nl = ingredientMap.get(ingId);
    if (!nl) continue;
    result.push({
      ma_nguyen_lieu: ingId,
      ten_nguyen_lieu: nl.ten_nguyen_lieu,
      don_vi_tinh: nl.don_vi_tinh,
      so_luong_can: Number(rawQty.toFixed(3)),
      ton_hien_tai: Number(nl.so_luong_ton_kho),
    });
  }

  return result;
}

/** Kiểm tra xem tất cả nguyên liệu BOM của 1 món (bao gồm Combo) có còn tồn > 0 không. */
export function hasSufficientStockForDish(
  snapshot: DatabaseSnapshot,
  maMonAn: string,
  quantity = 1,
): { sufficient: boolean; shortages: BomRequirement[] } {
  const reqs = resolveDishBomConsumption(snapshot, maMonAn, quantity);
  const shortages = reqs.filter((r) => r.ton_hien_tai < r.so_luong_can);
  return {
    sufficient: shortages.length === 0,
    shortages,
  };
}

/**
 * Kiểm tra tồn kho trước khi nhận danh sách món gọi.
 * Chặn nếu nguyên liệu thiết yếu đã cạn về 0; cảnh báo nếu không đủ định lượng cho số lượng đặt.
 */
export function checkStockForOrderItems(
  snapshot: DatabaseSnapshot,
  items: { ma_mon_an: string; so_luong: number }[],
): { blockedDishes: string[]; lowWarnings: string[] } {
  const aggregateNeed = new Map<string, number>();
  const blockedDishes: string[] = [];

  for (const item of items) {
    const dish = snapshot.tbl_mon_an.find((m) => m.ma_mon_an === item.ma_mon_an);
    if (!dish) continue;
    const reqs = resolveDishBomConsumption(snapshot, item.ma_mon_an, item.so_luong);
    for (const r of reqs) {
      aggregateNeed.set(r.ma_nguyen_lieu, (aggregateNeed.get(r.ma_nguyen_lieu) ?? 0) + r.so_luong_can);
      if (r.ton_hien_tai <= 0 && !blockedDishes.includes(dish.ten_mon_an)) {
        blockedDishes.push(dish.ten_mon_an);
      }
    }
  }

  const ingredientMap = new Map(snapshot.tbl_nguyen_lieu.map((n) => [n.ma_nguyen_lieu, n]));
  const lowWarnings: string[] = [];
  for (const [ingId, totalNeed] of aggregateNeed.entries()) {
    const nl = ingredientMap.get(ingId);
    if (nl && nl.so_luong_ton_kho > 0 && nl.so_luong_ton_kho < totalNeed) {
      lowWarnings.push(
        `${nl.ten_nguyen_lieu} (còn ${nl.so_luong_ton_kho} ${nl.don_vi_tinh}, cần ${totalNeed.toFixed(2)})`,
      );
    }
  }

  return { blockedDishes, lowWarnings };
}

/**
 * Trừ kho BOM cho món hoặc Combo vừa Hoàn thành trên KDS,
 * tự động chuyển các món phụ thuộc nguyên liệu cạn (= 0) sang trạng thái 'HetMon'.
 */
export function applyBomDeductionAndSyncAvailability(
  next: DatabaseSnapshot,
  maMonAn: string,
  quantity: number,
): BomDeductionResult {
  const requirements = resolveDishBomConsumption(next, maMonAn, quantity);
  const depletedIds = new Set<string>();
  const depletedIngredients: string[] = [];
  const lowStockIngredients: string[] = [];

  for (const req of requirements) {
    const nl = next.tbl_nguyen_lieu.find((n) => n.ma_nguyen_lieu === req.ma_nguyen_lieu);
    if (!nl) continue;
    nl.so_luong_ton_kho = Math.max(0, Number((Number(nl.so_luong_ton_kho) - req.so_luong_can).toFixed(3)));
    if (nl.so_luong_ton_kho <= 0) {
      depletedIds.add(nl.ma_nguyen_lieu);
      depletedIngredients.push(nl.ten_nguyen_lieu);
    } else if (nl.so_luong_ton_kho < nl.nguong_ton_toi_thieu) {
      lowStockIngredients.push(nl.ten_nguyen_lieu);
    }
  }

  const autoSoldOutDishes: string[] = [];
  if (depletedIds.size > 0) {
    for (const mon of next.tbl_mon_an) {
      if (mon.trang_thai_mon !== 'ConMon') continue;
      const monReqs = resolveDishBomConsumption(next, mon.ma_mon_an, 1);
      if (monReqs.some((r) => depletedIds.has(r.ma_nguyen_lieu))) {
        mon.trang_thai_mon = 'HetMon';
        autoSoldOutDishes.push(mon.ten_mon_an);
      }
    }
  }

  return {
    deductedCount: requirements.length,
    depletedIngredients,
    lowStockIngredients,
    autoSoldOutDishes,
  };
}

/**
 * Khi Chủ nhà hàng nhập kho bổ sung, các món đang ở trạng thái 'HetMon' (không phải 'TamNgung')
 * mà toàn bộ nguyên liệu BOM đã > 0 sẽ được tự động mở bán lại ('ConMon').
 */
export function syncDishAvailabilityOnRestock(next: DatabaseSnapshot): string[] {
  const restoredDishes: string[] = [];
  for (const mon of next.tbl_mon_an) {
    if (mon.trang_thai_mon !== 'HetMon') continue;
    const reqs = resolveDishBomConsumption(next, mon.ma_mon_an, 1);
    if (reqs.length === 0) continue;
    const allPositive = reqs.every((r) => r.ton_hien_tai > 0);
    if (allPositive) {
      mon.trang_thai_mon = 'ConMon';
      restoredDishes.push(mon.ten_mon_an);
    }
  }
  return restoredDishes;
}

/**
 * Tính giá vốn hàng bán (COGS) thực tế của các món đã hoàn thành/phục vụ dựa theo BOM và đơn giá nhập BQ.
 */
export function calculateEstimatedCogsVnd(snapshot: DatabaseSnapshot): number {
  const ingPriceMap = new Map(
    snapshot.tbl_nguyen_lieu.map((n) => [n.ma_nguyen_lieu, Number(n.don_gia_nhap_bq) || 0]),
  );
  let totalCogs = 0;

  for (const item of snapshot.tbl_chi_tiet_don_goi) {
    if (item.trang_thai_mon !== 'HoanThanh' && item.trang_thai_mon !== 'DaPhucVu') continue;
    const reqs = resolveDishBomConsumption(snapshot, item.ma_mon_an, Number(item.so_luong));
    for (const r of reqs) {
      totalCogs += r.so_luong_can * (ingPriceMap.get(r.ma_nguyen_lieu) ?? 0);
    }
  }
  return Math.round(totalCogs);
}
