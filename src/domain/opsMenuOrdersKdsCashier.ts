import type {
  ChiTietCombo,
  CuisineSchool,
  DanhMucMon,
  DatabaseSnapshot,
  DinhMucMon,
  MonAn,
  PaymentMethodType,
  TingNotification,
} from '@/types/database';
import { attachTableOriginTag } from '@/features/floor/tableOriginTag';
import {
  EARN_POINT_UNIT_VND,
  calculateCompletedOrderBill,
  resolveUpgradedTier,
} from './billAndLoyalty';
import { applyBomDeductionAndSyncAvailability, checkStockForOrderItems } from './bomAndCombo';
import { createUniqueId, toLocalSqlTimestamp } from './dateUtils';
import { canCancelOrderItem } from './rules';
import {
  appendCashflowEntry,
  fail,
  requireActorRole,
  type ActorContext,
  type MutationResult,
} from './types';

// ============================================================================
// MOD-03, MOD-04, MOD-05, MOD-06 — THỰC ĐƠN, GỌI MÓN, BẾP KDS & THU NGÂN POS
// ============================================================================

export function mutateUpsertCategory(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  payload: {
    ma_danh_muc?: string;
    ten_danh_muc: string;
    truong_phai_am_thuc: CuisineSchool;
    thu_tu_hien_thi?: number;
    trang_thai?: 'HoatDong' | 'TamNgung';
  },
): MutationResult {
  const denied = requireActorRole(actor, ['Owner', 'Manager']);
  if (denied) return denied;

  const name = payload.ten_danh_muc.trim();
  if (name.length < 2) return fail(400, 'VALIDATION_ERROR', 'Tên danh mục phải từ 2 ký tự.');

  const next = structuredClone(snapshot);
  const dupName = next.tbl_danh_muc_mon.find(
    (c) =>
      c.ten_danh_muc.trim().toLowerCase() === name.toLowerCase() &&
      c.ma_danh_muc !== payload.ma_danh_muc,
  );
  if (dupName) return fail(409, 'DUPLICATE_CATEGORY', `Danh mục "${name}" đã tồn tại.`);

  if (payload.ma_danh_muc) {
    const cat = next.tbl_danh_muc_mon.find((c) => c.ma_danh_muc === payload.ma_danh_muc);
    if (!cat) return fail(404, 'CATEGORY_NOT_FOUND', 'Không tìm thấy danh mục món.');
    cat.ten_danh_muc = name;
    cat.truong_phai_am_thuc = payload.truong_phai_am_thuc;
    if (payload.thu_tu_hien_thi && payload.thu_tu_hien_thi > 0) {
      cat.thu_tu_hien_thi = Math.round(payload.thu_tu_hien_thi);
    }
    if (payload.trang_thai) cat.trang_thai = payload.trang_thai;
  } else {
    const id = createUniqueId('DM-', next.tbl_danh_muc_mon.map((c) => c.ma_danh_muc), 20);
    const maxOrder = Math.max(0, ...next.tbl_danh_muc_mon.map((c) => c.thu_tu_hien_thi));
    const newCat: DanhMucMon = {
      ma_danh_muc: id,
      ten_danh_muc: name,
      truong_phai_am_thuc: payload.truong_phai_am_thuc,
      thu_tu_hien_thi: payload.thu_tu_hien_thi ? Math.round(payload.thu_tu_hien_thi) : maxOrder + 1,
      trang_thai: payload.trang_thai ?? 'HoatDong',
    };
    next.tbl_danh_muc_mon.push(newCat);
  }

  return {
    ok: true,
    snapshot: next,
    actionType: 'UPSERT_CATEGORY',
    touchedTables: ['tbl_danh_muc_mon'],
    message: `Đã lưu danh mục thực đơn "${name}".`,
  };
}

export function mutateAddDishToMenu(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  dish: Omit<MonAn, 'ma_mon_an'>,
): MutationResult {
  const denied = requireActorRole(actor, ['Owner', 'Manager']);
  if (denied) return denied;

  const name = dish.ten_mon_an.trim();
  if (name.length < 2) return fail(400, 'VALIDATION_ERROR', 'Tên món ăn phải từ 2 ký tự.');
  if (!Number.isFinite(dish.don_gia) || dish.don_gia <= 0) {
    return fail(400, 'VALIDATION_ERROR', 'Đơn giá món ăn phải lớn hơn 0.');
  }
  if (!snapshot.tbl_danh_muc_mon.some((c) => c.ma_danh_muc === dish.ma_danh_muc)) {
    return fail(404, 'CATEGORY_NOT_FOUND', 'Danh mục món không tồn tại.');
  }

  const next = structuredClone(snapshot);
  const maMon = createUniqueId('MON-', next.tbl_mon_an.map((m) => m.ma_mon_an), 20);
  next.tbl_mon_an.push({
    ...dish,
    ma_mon_an: maMon,
    ten_mon_an: name,
    don_gia: Math.round(dish.don_gia),
    thoi_gian_nau_tb: Math.max(1, Math.round(dish.thoi_gian_nau_tb || 10)),
  });

  return {
    ok: true,
    snapshot: next,
    actionType: 'ADD_DISH',
    touchedTables: ['tbl_mon_an'],
    data: { ma_mon_an: maMon },
    message: `Đã thêm món mới "${name}" vào thực đơn Châu Á!`,
  };
}

export function mutateUpdateDish(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maMonAn: string,
  payload: Partial<
    Pick<
      MonAn,
      | 'ten_mon_an'
      | 'ma_danh_muc'
      | 'don_gia'
      | 'hinh_anh_url'
      | 'mo_ta'
      | 'muc_do_cay'
      | 'thoi_gian_nau_tb'
      | 'trang_thai_mon'
      | 'is_combo'
    >
  >,
): MutationResult {
  const denied = requireActorRole(actor, ['Owner', 'Manager']);
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const dish = next.tbl_mon_an.find((m) => m.ma_mon_an === maMonAn);
  if (!dish) return fail(404, 'DISH_NOT_FOUND', 'Không tìm thấy món ăn.');

  if (payload.ten_mon_an !== undefined) {
    const clean = payload.ten_mon_an.trim();
    if (clean.length < 2) return fail(400, 'VALIDATION_ERROR', 'Tên món quá ngắn.');
    dish.ten_mon_an = clean;
  }
  if (payload.ma_danh_muc !== undefined) {
    if (!next.tbl_danh_muc_mon.some((c) => c.ma_danh_muc === payload.ma_danh_muc)) {
      return fail(404, 'CATEGORY_NOT_FOUND', 'Danh mục không tồn tại.');
    }
    dish.ma_danh_muc = payload.ma_danh_muc;
  }
  if (payload.don_gia !== undefined) {
    if (!Number.isFinite(payload.don_gia) || payload.don_gia <= 0) {
      return fail(400, 'VALIDATION_ERROR', 'Đơn giá phải lớn hơn 0.');
    }
    dish.don_gia = Math.round(payload.don_gia);
  }
  if (payload.hinh_anh_url !== undefined) dish.hinh_anh_url = payload.hinh_anh_url?.trim() || null;
  if (payload.mo_ta !== undefined) dish.mo_ta = payload.mo_ta?.trim() || null;
  if (payload.muc_do_cay !== undefined) dish.muc_do_cay = payload.muc_do_cay;
  if (payload.thoi_gian_nau_tb !== undefined) {
    dish.thoi_gian_nau_tb = Math.max(1, Math.round(payload.thoi_gian_nau_tb));
  }
  if (payload.trang_thai_mon !== undefined) dish.trang_thai_mon = payload.trang_thai_mon;
  if (payload.is_combo !== undefined) dish.is_combo = payload.is_combo;

  return {
    ok: true,
    snapshot: next,
    actionType: 'UPDATE_DISH',
    touchedTables: ['tbl_mon_an'],
    message: `Đã cập nhật món "${dish.ten_mon_an}".`,
  };
}

export function mutateToggleDishAvailability(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maMonAn: string,
  nextState: MonAn['trang_thai_mon'],
): MutationResult {
  const denied = requireActorRole(actor, ['Kitchen', 'Manager', 'Owner']);
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const dish = next.tbl_mon_an.find((m) => m.ma_mon_an === maMonAn);
  if (!dish) return fail(404, 'DISH_NOT_FOUND', 'Không tìm thấy món ăn.');

  dish.trang_thai_mon = nextState;
  return {
    ok: true,
    snapshot: next,
    actionType: 'TOGGLE_DISH_STATUS',
    touchedTables: ['tbl_mon_an'],
    message: `Đồng bộ Realtime: Món "${dish.ten_mon_an}" đã chuyển sang trạng thái [${nextState}] trên cả App Phục vụ và Cổng Mobile QR!`,
  };
}

export function mutateSetDishBom(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maMonAn: string,
  items: { ma_nguyen_lieu: string; dinh_luong_tieu_hao: number; ty_le_hao_hut: number }[],
): MutationResult {
  const denied = requireActorRole(actor, ['Owner', 'Manager']);
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const dish = next.tbl_mon_an.find((m) => m.ma_mon_an === maMonAn);
  if (!dish) return fail(404, 'DISH_NOT_FOUND', 'Không tìm thấy món ăn.');

  const ingMap = new Map(next.tbl_nguyen_lieu.map((n) => [n.ma_nguyen_lieu, n]));
  const seenIng = new Set<string>();
  const validRows: DinhMucMon[] = [];
  const usedIds = new Set(next.tbl_dinh_muc_mon.map((b) => b.ma_dinh_muc));

  for (const row of items) {
    const nl = ingMap.get(row.ma_nguyen_lieu);
    if (!nl) return fail(404, 'INGREDIENT_NOT_FOUND', `Không tìm thấy nguyên liệu ${row.ma_nguyen_lieu}.`);
    if (seenIng.has(row.ma_nguyen_lieu)) {
      return fail(400, 'DUPLICATE_BOM_INGREDIENT', `Nguyên liệu "${nl.ten_nguyen_lieu}" bị lặp trong định mức.`);
    }
    if (!Number.isFinite(row.dinh_luong_tieu_hao) || row.dinh_luong_tieu_hao <= 0) {
      return fail(400, 'VALIDATION_ERROR', 'Định lượng tiêu hao phải lớn hơn 0.');
    }
    seenIng.add(row.ma_nguyen_lieu);
    const id = createUniqueId('BOM-', usedIds, 25);
    usedIds.add(id);
    validRows.push({
      ma_dinh_muc: id,
      ma_mon_an: maMonAn,
      ma_nguyen_lieu: nl.ma_nguyen_lieu,
      dinh_luong_tieu_hao: Number(Number(row.dinh_luong_tieu_hao).toFixed(3)),
      don_vi_dinh_muc: nl.don_vi_tinh,
      ty_le_hao_hut: Math.max(0, Number(Number(row.ty_le_hao_hut || 0).toFixed(2))),
    });
  }

  next.tbl_dinh_muc_mon = [
    ...next.tbl_dinh_muc_mon.filter((b) => b.ma_mon_an !== maMonAn),
    ...validRows,
  ];

  return {
    ok: true,
    snapshot: next,
    actionType: 'SET_DISH_BOM',
    touchedTables: ['tbl_dinh_muc_mon'],
    message: `Đã cập nhật ${validRows.length} định mức nguyên liệu BOM cho món "${dish.ten_mon_an}".`,
  };
}

export function mutateSetComboComponents(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maCombo: string,
  components: { ma_mon_thanh_phan: string; so_luong_mon: number; ghi_chu_combo?: string | null }[],
): MutationResult {
  const denied = requireActorRole(actor, ['Owner', 'Manager']);
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const combo = next.tbl_mon_an.find((m) => m.ma_mon_an === maCombo);
  if (!combo || !combo.is_combo) {
    return fail(404, 'COMBO_NOT_FOUND', 'Không tìm thấy gói Combo cần cấu hình.');
  }

  const usedIds = new Set(next.tbl_chi_tiet_combo.map((c) => c.ma_chi_tiet_combo));
  const seenChild = new Set<string>();
  const newLines: ChiTietCombo[] = [];

  for (const comp of components) {
    if (comp.ma_mon_thanh_phan === maCombo) {
      return fail(400, 'INVALID_COMBO_SELF', 'Không thể thêm chính Combo vào thành phần của nó.');
    }
    const subDish = next.tbl_mon_an.find((m) => m.ma_mon_an === comp.ma_mon_thanh_phan);
    if (!subDish || subDish.is_combo) {
      return fail(400, 'INVALID_COMBO_ITEM', 'Món thành phần phải là món đơn hợp lệ.');
    }
    if (seenChild.has(comp.ma_mon_thanh_phan)) {
      return fail(400, 'DUPLICATE_COMBO_ITEM', `Món "${subDish.ten_mon_an}" bị lặp trong Combo.`);
    }
    if (!Number.isInteger(comp.so_luong_mon) || comp.so_luong_mon <= 0) {
      return fail(400, 'VALIDATION_ERROR', 'Số lượng món thành phần phải là số nguyên > 0.');
    }
    seenChild.add(comp.ma_mon_thanh_phan);
    const id = createUniqueId('CTC-', usedIds, 25);
    usedIds.add(id);
    newLines.push({
      ma_chi_tiet_combo: id,
      ma_combo: maCombo,
      ma_mon_thanh_phan: comp.ma_mon_thanh_phan,
      so_luong_mon: comp.so_luong_mon,
      ghi_chu_combo: comp.ghi_chu_combo?.trim() || null,
    });
  }

  next.tbl_chi_tiet_combo = [
    ...next.tbl_chi_tiet_combo.filter((c) => c.ma_combo !== maCombo),
    ...newLines,
  ];

  return {
    ok: true,
    snapshot: next,
    actionType: 'SET_COMBO_COMPONENTS',
    touchedTables: ['tbl_chi_tiet_combo'],
    message: `Đã cập nhật ${newLines.length} món thành phần cho gói "${combo.ten_mon_an}".`,
  };
}

export function mutateSubmitOrderItems(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  payload: {
    ma_ban: string;
    nguon_goi: 'Waitstaff' | 'MobileQR';
    items: {
      ma_mon_an: string;
      so_luong: number;
      muc_do_cay_yc: 0 | 1 | 2 | 3;
      ghi_chu_mon: string;
    }[];
  },
): MutationResult<{ warnings: string[] }> {
  const denied = requireActorRole(actor, ['Waitstaff', 'Manager', 'Owner', 'GuestQR']);
  if (denied) return denied;

  if (!payload.items || payload.items.length === 0) {
    return fail(400, 'EMPTY_ORDER', 'Danh sách món gọi không được trống.');
  }

  const next = structuredClone(snapshot);
  const ban = next.tbl_ban.find((b) => b.ma_ban === payload.ma_ban);
  if (!ban) return fail(404, 'TABLE_NOT_FOUND', 'Không tìm thấy bàn ăn.');

  const targetTableId = ban.ma_ban_chinh || ban.ma_ban;
  const activeOrder = next.tbl_don_goi_mon.find(
    (o) => o.ma_ban === targetTableId && o.trang_thai_order === 'DangPhucVu',
  );
  if (!activeOrder) {
    return fail(
      409,
      'ORDER_NOT_OPEN',
      'Bàn chưa mở phiên phục vụ hoặc đã chốt Bill chờ thanh toán, không thể gửi thêm món!',
    );
  }

  // Kiểm tra trạng thái từng món & tồn kho nguyên liệu BOM (bao gồm Combo)
  for (const item of payload.items) {
    if (!Number.isInteger(item.so_luong) || item.so_luong <= 0) {
      return fail(400, 'VALIDATION_ERROR', 'Số lượng món phải là số nguyên lớn hơn 0.');
    }
    const mon = next.tbl_mon_an.find((m) => m.ma_mon_an === item.ma_mon_an);
    if (!mon || mon.trang_thai_mon !== 'ConMon') {
      return fail(
        409,
        'DISH_UNAVAILABLE',
        `Món "${mon?.ten_mon_an || item.ma_mon_an}" hiện đã hết hoặc tạm ngưng, vui lòng chọn món khác!`,
      );
    }
  }

  const stockCheck = checkStockForOrderItems(next, payload.items);
  if (stockCheck.blockedDishes.length > 0) {
    return fail(
      409,
      'OUT_OF_STOCK',
      `Nguyên liệu kho của món (${stockCheck.blockedDishes.join(', ')}) đã cạn! Vui lòng báo bếp cập nhật hoặc chọn món khác.`,
    );
  }

  const existingItems = next.tbl_chi_tiet_don_goi.filter((i) => i.ma_order === activeOrder.ma_order);
  const nextLanGoi =
    existingItems.length === 0 ? 1 : Math.max(...existingItems.map((i) => i.lan_goi)) + 1;

  const usedDetailIds = new Set(next.tbl_chi_tiet_don_goi.map((i) => i.ma_chi_tiet_order));
  const usedLogIds = new Set(next.tbl_nhat_ky_bep.map((l) => l.ma_log_bep));
  const nowStr = toLocalSqlTimestamp();
  const defaultChef =
    next.tbl_nhan_vien.find((n) => n.chuc_vu === 'Bep')?.ma_nhan_vien || 'NV-BEP01';

  for (const item of payload.items) {
    const mon = next.tbl_mon_an.find((m) => m.ma_mon_an === item.ma_mon_an)!;
    const maChiTiet = createUniqueId('CT-', usedDetailIds, 35);
    usedDetailIds.add(maChiTiet);
    const maLog = createUniqueId('LOG-', usedLogIds, 35);
    usedLogIds.add(maLog);

    const noteWithOrigin = ban.ma_ban_chinh
      ? attachTableOriginTag(item.ghi_chu_mon, ban.ma_ban)
      : item.ghi_chu_mon?.trim() || null;

    next.tbl_chi_tiet_don_goi.push({
      ma_chi_tiet_order: maChiTiet,
      ma_order: activeOrder.ma_order,
      ma_mon_an: mon.ma_mon_an,
      so_luong: item.so_luong,
      don_gia_thoi_diem: mon.don_gia,
      muc_do_cay_yc: item.muc_do_cay_yc,
      ghi_chu_mon: noteWithOrigin,
      lan_goi: nextLanGoi,
      nguon_goi: actor.role === 'GuestQR' ? 'MobileQR' : payload.nguon_goi,
      thoi_gian_goi: nowStr,
      trang_thai_mon: 'ChoCheBien',
    });

    next.tbl_nhat_ky_bep.push({
      ma_log_bep: maLog,
      ma_chi_tiet_order: maChiTiet,
      ma_dau_bep: defaultChef,
      thoi_gian_tiep_nhan: nowStr,
      thoi_gian_bat_dau: null,
      thoi_gian_hoan_thanh: null,
      trang_thai_che_bien: 'ChoCheBien',
    });
  }

  const warnSuffix =
    stockCheck.lowWarnings.length > 0
      ? ` (Lưu ý tồn kho sắp hết: ${stockCheck.lowWarnings.join(', ')})`
      : '';

  return {
    ok: true,
    snapshot: next,
    actionType: 'SUBMIT_ORDER_ITEMS',
    touchedTables: ['tbl_chi_tiet_don_goi', 'tbl_nhat_ky_bep'],
    data: { warnings: stockCheck.lowWarnings },
    message: `Đã đẩy ${payload.items.length} món gọi (Lượt gọi #${nextLanGoi}) xuống màn hình Bếp KDS Realtime!${warnSuffix}`,
  };
}

export function mutateCancelOrderItemBeforeCooking(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maChiTietOrder: string,
): MutationResult {
  const denied = requireActorRole(actor, ['Waitstaff', 'Manager', 'Owner']);
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const item = next.tbl_chi_tiet_don_goi.find((i) => i.ma_chi_tiet_order === maChiTietOrder);
  if (!item) return fail(404, 'ORDER_ITEM_NOT_FOUND', 'Không tìm thấy dòng món cần hủy.');

  const order = next.tbl_don_goi_mon.find((o) => o.ma_order === item.ma_order);
  if (!order || order.trang_thai_order !== 'DangPhucVu') {
    return fail(409, 'ORDER_LOCKED', 'Đơn hàng đã chốt bill thanh toán, không thể hủy món.');
  }

  const check = canCancelOrderItem(item.trang_thai_mon);
  if (!check.allowed) {
    return fail(409, 'CANCEL_LOCKED_FR11', `[KHÓA HỦY MÓN - FR-11] ${check.reason}`);
  }

  item.trang_thai_mon = 'DaHuy';

  return {
    ok: true,
    snapshot: next,
    actionType: 'CANCEL_ORDER_ITEM',
    touchedTables: ['tbl_chi_tiet_don_goi'],
    message: 'Đã hủy món chưa chế biến và gỡ khỏi hàng đợi KDS Bếp!',
  };
}

export function mutateMarkDishServedAtTable(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maChiTietOrder: string,
): MutationResult {
  const denied = requireActorRole(actor, ['Waitstaff', 'Manager', 'Owner']);
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const item = next.tbl_chi_tiet_don_goi.find((i) => i.ma_chi_tiet_order === maChiTietOrder);
  if (!item) return fail(404, 'ORDER_ITEM_NOT_FOUND', 'Không tìm thấy món ăn.');
  if (item.trang_thai_mon !== 'HoanThanh') {
    return fail(409, 'INVALID_ITEM_STATUS', 'Chỉ xác nhận Đã phục vụ cho món Bếp đã Hoàn thành.');
  }

  item.trang_thai_mon = 'DaPhucVu';

  return {
    ok: true,
    snapshot: next,
    actionType: 'MARK_DISH_SERVED',
    touchedTables: ['tbl_chi_tiet_don_goi'],
    message: 'Đã xác nhận bưng món phục vụ lên bàn thực khách!',
  };
}

export function mutateAdvanceKdsDishStatus(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maChiTietOrder: string,
  nextStatus: 'DangCheBien' | 'HoanThanh',
): MutationResult {
  const denied = requireActorRole(actor, ['Kitchen', 'Manager', 'Owner']);
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const item = next.tbl_chi_tiet_don_goi.find((i) => i.ma_chi_tiet_order === maChiTietOrder);
  if (!item) return fail(404, 'ORDER_ITEM_NOT_FOUND', 'Không tìm thấy món ăn trên KDS.');
  if (item.trang_thai_mon === 'DaHuy') {
    return fail(409, 'ITEM_CANCELLED', 'Món ăn này đã bị hủy, không thể chế biến.');
  }
  if (item.trang_thai_mon === 'HoanThanh' || item.trang_thai_mon === 'DaPhucVu') {
    return fail(409, 'ITEM_ALREADY_COMPLETED', 'Món ăn này đã hoàn thành từ trước.');
  }

  const mon = next.tbl_mon_an.find((m) => m.ma_mon_an === item.ma_mon_an);
  const order = next.tbl_don_goi_mon.find((o) => o.ma_order === item.ma_order);
  const ban = next.tbl_ban.find((b) => b.ma_ban === order?.ma_ban);
  const log = next.tbl_nhat_ky_bep.find((l) => l.ma_chi_tiet_order === maChiTietOrder);
  const nowStr = toLocalSqlTimestamp();
  const chefId = actor.ma_nhan_vien || log?.ma_dau_bep || 'NV-BEP01';

  item.trang_thai_mon = nextStatus;

  if (nextStatus === 'DangCheBien') {
    if (log) {
      log.ma_dau_bep = chefId;
      log.thoi_gian_bat_dau = log.thoi_gian_bat_dau ?? nowStr;
      log.trang_thai_che_bien = 'DangCheBien';
    }
    return {
      ok: true,
      snapshot: next,
      actionType: 'KDS_START_COOKING',
      touchedTables: ['tbl_chi_tiet_don_goi', 'tbl_nhat_ky_bep'],
      message: `Đầu bếp đã nhận nấu món "${mon?.ten_mon_an}" (${ban?.ten_ban}) — Đã khóa quyền hủy món của Phục vụ!`,
    };
  }

  // Hoàn thành món: cập nhật log bếp, trừ kho BOM (bao gồm mở rộng Combo) & đồng bộ món hết
  if (log) {
    log.ma_dau_bep = chefId;
    log.thoi_gian_bat_dau = log.thoi_gian_bat_dau ?? nowStr;
    log.thoi_gian_hoan_thanh = nowStr;
    log.trang_thai_che_bien = 'HoanThanh';
  }

  const bomResult = applyBomDeductionAndSyncAvailability(next, item.ma_mon_an, item.so_luong);

  const tingAlert: TingNotification = {
    id: `TING-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    ma_ban: ban?.ma_ban || 'B-101',
    ten_ban: ban?.ten_ban || 'Bàn ăn',
    ten_mon_an: `${mon?.ten_mon_an || 'Món ăn'} (x${item.so_luong})`,
    thoi_gian: nowStr.slice(11),
    da_doc: false,
  };

  const touched: (keyof DatabaseSnapshot)[] = ['tbl_chi_tiet_don_goi', 'tbl_nhat_ky_bep'];
  if (bomResult.deductedCount > 0) touched.push('tbl_nguyen_lieu');
  if (bomResult.autoSoldOutDishes.length > 0) touched.push('tbl_mon_an');

  const autoSoldNote =
    bomResult.autoSoldOutDishes.length > 0
      ? ` Nguyên liệu đã cạn — tự chuyển Hết món: ${bomResult.autoSoldOutDishes.join(', ')}.`
      : '';

  return {
    ok: true,
    snapshot: next,
    actionType: 'KDS_COMPLETE_DISH',
    touchedTables: touched,
    tingAlert,
    message: `🔔 TING! Bếp đã bấm HOÀN THÀNH món "${mon?.ten_mon_an}" (${ban?.ten_ban}) → Đã tự động trừ kho BOM và NẠP VÀO BILL TÍNH TIỀN!${autoSoldNote}`,
  };
}

export function mutateLockBillAndSendToCashier(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maBan: string,
): MutationResult {
  const denied = requireActorRole(actor, ['Waitstaff', 'Manager', 'Owner']);
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const ban = next.tbl_ban.find((b) => b.ma_ban === maBan);
  if (!ban) return fail(404, 'TABLE_NOT_FOUND', 'Không tìm thấy bàn.');

  const targetTableId = ban.ma_ban_chinh || ban.ma_ban;
  const order = next.tbl_don_goi_mon.find(
    (o) => o.ma_ban === targetTableId && o.trang_thai_order === 'DangPhucVu',
  );
  if (!order) {
    return fail(409, 'ORDER_NOT_OPEN', 'Không tìm thấy phiên phục vụ đang mở để chốt Bill!');
  }

  const billCalc = calculateCompletedOrderBill(next, order.ma_order);
  if (billCalc.completedItemsCount === 0) {
    return fail(
      409,
      'NO_COMPLETED_ITEMS',
      'Chưa có món ăn nào được Bếp bấm Hoàn thành, không thể chốt Bill tính tiền!',
    );
  }

  // Tự hủy các món còn đang chờ chưa nấu khi khách chốt bill
  next.tbl_chi_tiet_don_goi.forEach((i) => {
    if (i.ma_order === order.ma_order && i.trang_thai_mon === 'ChoCheBien') {
      i.trang_thai_mon = 'DaHuy';
    }
  });

  order.trang_thai_order = 'ChoThanhToan';
  next.tbl_ban.forEach((b) => {
    if (b.ma_ban === targetTableId || b.ma_ban_chinh === targetTableId) {
      b.trang_thai_ban = 'ChoThanhToan';
    }
  });

  const khachDoan = order.ma_khach_hang
    ? next.tbl_khach_doan.find((kd) => kd.ma_khach_hang === order.ma_khach_hang)
    : undefined;

  const existingInvoice = next.tbl_hoa_don.find((h) => h.ma_order === order.ma_order);
  const defaultCashier =
    next.tbl_nhan_vien.find((n) => n.chuc_vu === 'ThuNgan')?.ma_nhan_vien || 'NV-TN01';

  if (!existingInvoice) {
    const maHD = createUniqueId('HD-', next.tbl_hoa_don.map((h) => h.ma_hoa_don), 30);
    next.tbl_hoa_don.unshift({
      ma_hoa_don: maHD,
      ma_order: order.ma_order,
      ma_khach_hang: order.ma_khach_hang,
      ma_thu_ngan: defaultCashier,
      ngay_lap_hoa_don: toLocalSqlTimestamp(),
      tong_tien_mon: billCalc.tongTienMonHoanThanh,
      tien_giam_gia: billCalc.tienGiamGia,
      tien_coc_tru: billCalc.tienCocTru,
      tien_thue_vat: billCalc.tienThueVat,
      tong_tien_phai_tra: billCalc.tongTienPhaiTra,
      xuat_vat: Boolean(khachDoan),
      ma_so_thue_vat: khachDoan?.ma_so_thue || null,
      ten_cong_ty_vat: khachDoan?.ten_cong_ty || null,
      trang_thai_tt: 'ChoThanhToan',
    });
  }

  return {
    ok: true,
    snapshot: next,
    actionType: 'LOCK_BILL_TO_CASHIER',
    touchedTables: ['tbl_don_goi_mon', 'tbl_chi_tiet_don_goi', 'tbl_ban', 'tbl_hoa_don'],
    message: `Đã kiểm tra cùng khách và CHỐT BILL bàn ${ban.ten_ban} (Màu cam) chuyển sang quầy Thu ngân ở chế độ CHỈ ĐỌC (Read-Only)!`,
  };
}

export function mutateProcessInvoicePayment(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  payload: {
    ma_hoa_don: string;
    phuong_thuc: PaymentMethodType;
    so_tien_nhan: number;
    xuat_vat: boolean;
    ma_so_thue_vat?: string;
    ten_cong_ty_vat?: string;
    diem_su_dung?: number;
  },
): MutationResult {
  const denied = requireActorRole(actor, ['Cashier', 'Manager', 'Owner']);
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const hoaDon = next.tbl_hoa_don.find((h) => h.ma_hoa_don === payload.ma_hoa_don);
  if (!hoaDon) return fail(404, 'INVOICE_NOT_FOUND', 'Không tìm thấy hóa đơn thanh toán.');
  if (hoaDon.trang_thai_tt === 'DaThanhToan') {
    return fail(409, 'INVOICE_ALREADY_PAID', 'Hóa đơn này đã được thanh toán hoàn tất.');
  }

  // Tính lại hóa đơn chính xác kèm điểm thưởng khách yêu cầu quy đổi
  const bill = calculateCompletedOrderBill(next, hoaDon.ma_order, payload.diem_su_dung ?? 0);

  if (payload.so_tien_nhan < bill.tongTienPhaiTra) {
    return fail(
      400,
      'INSUFFICIENT_PAYMENT',
      `Số tiền khách đưa (${payload.so_tien_nhan.toLocaleString('vi-VN')}đ) nhỏ hơn tổng phải trả (${bill.tongTienPhaiTra.toLocaleString('vi-VN')}đ)!`,
    );
  }

  const nowStr = toLocalSqlTimestamp();
  const tienThoi = Math.max(0, Math.round(payload.so_tien_nhan - bill.tongTienPhaiTra));
  const maGD = createUniqueId(
    'GD-',
    next.tbl_giao_dich_thanh_toan.map((g) => g.ma_giao_dich),
    30,
  );

  // Cập nhật các số liệu cuối cùng của hóa đơn (bao gồm khấu trừ điểm & người thu ngân thực tế)
  hoaDon.ma_thu_ngan = actor.ma_nhan_vien || hoaDon.ma_thu_ngan;
  hoaDon.tong_tien_mon = bill.tongTienMonHoanThanh;
  hoaDon.tien_giam_gia = bill.tienGiamGia;
  hoaDon.tien_coc_tru = bill.tienCocTru;
  hoaDon.tien_thue_vat = bill.tienThueVat;
  hoaDon.tong_tien_phai_tra = bill.tongTienPhaiTra;
  hoaDon.trang_thai_tt = 'DaThanhToan';
  hoaDon.xuat_vat = payload.xuat_vat;
  if (payload.ma_so_thue_vat !== undefined) {
    hoaDon.ma_so_thue_vat = payload.ma_so_thue_vat.trim() || null;
  }
  if (payload.ten_cong_ty_vat !== undefined) {
    hoaDon.ten_cong_ty_vat = payload.ten_cong_ty_vat.trim() || null;
  }

  next.tbl_giao_dich_thanh_toan.unshift({
    ma_giao_dich: maGD,
    ma_hoa_don: hoaDon.ma_hoa_don,
    phuong_thuc: payload.phuong_thuc,
    so_tien_nhan: Math.round(payload.so_tien_nhan),
    tien_thoi: tienThoi,
    ma_tham_chieu_nh:
      payload.phuong_thuc === 'TienMat'
        ? null
        : `${payload.phuong_thuc === 'ChuyenKhoanQR' ? 'VIETQR' : 'POS'}-${Date.now().toString().slice(-6)}`,
    thoi_gian_giao_dich: nowStr,
  });

  const order = next.tbl_don_goi_mon.find((o) => o.ma_order === hoaDon.ma_order);
  if (order) {
    order.trang_thai_order = 'DaThanhToan';
  }

  const touched: (keyof DatabaseSnapshot)[] = [
    'tbl_hoa_don',
    'tbl_giao_dich_thanh_toan',
    'tbl_don_goi_mon',
    'tbl_so_quy_dong_tien',
  ];

  // Trừ điểm đã đổi, cộng điểm mới & tự động thăng hạng thẻ nếu đạt ngưỡng
  let tierUpgradeNote = '';
  if (hoaDon.ma_khach_hang) {
    const kh = next.tbl_khach_hang.find((k) => k.ma_khach_hang === hoaDon.ma_khach_hang);
    if (kh && kh.loai_khach !== 'VangLai') {
      const earned = Math.floor(bill.tongTienPhaiTra / EARN_POINT_UNIT_VND);
      kh.diem_tich_luy = Math.max(0, kh.diem_tich_luy - bill.diemSuDung + earned);
      const nextTier = resolveUpgradedTier(kh.hang_the, kh.diem_tich_luy);
      if (nextTier !== kh.hang_the) {
        kh.hang_the = nextTier;
        if (kh.loai_khach === 'Thuong' && (nextTier === 'Gold' || nextTier === 'Diamond')) {
          kh.loai_khach = 'VIP';
        }
        tierUpgradeNote = ` Khách ${kh.ho_ten} đã thăng hạng ${nextTier}!`;
      }
      touched.push('tbl_khach_hang');
    }
  }

  // Ghi bút toán ThuHoaDon vào Sổ quỹ Chủ với số dư chính xác tuyệt đối
  appendCashflowEntry(next, {
    prefix: 'SQ-HD-',
    loai_thu_chi: 'ThuHoaDon',
    so_tien: bill.tongTienPhaiTra,
    hinh_thuc_quy: payload.phuong_thuc === 'TienMat' ? 'TienMat' : 'TaiKhoanNganHang',
    ma_chung_tu_goc: maGD,
    dien_giai: `Thu tiền hóa đơn ${hoaDon.ma_hoa_don} (${payload.phuong_thuc})${bill.diemSuDung > 0 ? ` • Đổi ${bill.diemSuDung} điểm` : ''}${payload.xuat_vat && hoaDon.ma_so_thue_vat ? ` • HĐ đỏ MST ${hoaDon.ma_so_thue_vat}` : ''}`,
    timestamp: nowStr,
  });

  return {
    ok: true,
    snapshot: next,
    actionType: 'PAY_INVOICE',
    touchedTables: touched,
    message: `Thanh toán thành công ${hoaDon.ma_hoa_don}! Tiền đã ghi vào Sổ quỹ Chủ.${tierUpgradeNote} Bàn giữ trạng thái chờ Phục vụ dọn sạch và bấm DELETE.`,
  };
}
