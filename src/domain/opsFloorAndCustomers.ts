import type {
  Ban,
  CardTier,
  CustomerGroupType,
  DatabaseSnapshot,
  KhuVuc,
  TableType,
} from '@/types/database';
import {
  applyDetachMergedTable,
  applyTransferOrMergeTable,
} from '@/features/floor/tableSplit';
import { canReleaseTableWithDeleteButton } from './rules';
import { createUniqueId, extractSqlDate, getLocalTodayIso, toLocalSqlTimestamp } from './dateUtils';
import {
  appendCashflowEntry,
  fail,
  isReservationOverlapping,
  requireActorRole,
  type ActorContext,
  type MutationResult,
} from './types';

// ============================================================================
// MOD-01 & MOD-02 — SƠ ĐỒ BÀN, ĐẶT BÀN, GHÉP/TÁCH, KHÁCH HÀNG & PHÁP NHÂN VAT
// ============================================================================

function normalizePhone(raw: string | null | undefined): string {
  return raw ? raw.trim().replace(/[\s.-]+/g, '') : '';
}

export function mutateAddArea(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  payload: Omit<KhuVuc, 'trang_thai'>,
): MutationResult {
  const denied = requireActorRole(actor, ['Owner', 'Manager']);
  if (denied) return denied;

  const code = payload.ma_khu_vuc.trim().toUpperCase();
  const name = payload.ten_khu_vuc.trim();
  if (!code || name.length < 2) {
    return fail(400, 'VALIDATION_ERROR', 'Vui lòng nhập mã khu vực và tên khu vực hợp lệ.');
  }
  if (!Number.isFinite(payload.suc_chua_toi_da) || payload.suc_chua_toi_da <= 0) {
    return fail(400, 'VALIDATION_ERROR', 'Sức chứa tối đa của khu vực phải lớn hơn 0.');
  }
  if (snapshot.tbl_khu_vuc.some((k) => k.ma_khu_vuc.toUpperCase() === code)) {
    return fail(409, 'DUPLICATE_AREA_ID', `Mã khu vực "${code}" đã tồn tại.`);
  }
  if (snapshot.tbl_khu_vuc.some((k) => k.ten_khu_vuc.trim().toLowerCase() === name.toLowerCase())) {
    return fail(409, 'DUPLICATE_AREA_NAME', `Tên khu vực "${name}" đã tồn tại.`);
  }

  const next = structuredClone(snapshot);
  next.tbl_khu_vuc.push({
    ma_khu_vuc: code,
    ten_khu_vuc: name,
    suc_chua_toi_da: Math.round(payload.suc_chua_toi_da),
    mo_ta: payload.mo_ta?.trim() || null,
    trang_thai: 'HoatDong',
  });

  return {
    ok: true,
    snapshot: next,
    actionType: 'ADD_AREA',
    touchedTables: ['tbl_khu_vuc'],
    message: `Đã thêm khu vực sảnh mới: ${name}`,
  };
}

export function mutateUpdateArea(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maKhuVuc: string,
  payload: Partial<Pick<KhuVuc, 'ten_khu_vuc' | 'suc_chua_toi_da' | 'mo_ta' | 'trang_thai'>>,
): MutationResult {
  const denied = requireActorRole(actor, ['Owner', 'Manager']);
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const area = next.tbl_khu_vuc.find((k) => k.ma_khu_vuc === maKhuVuc);
  if (!area) return fail(404, 'AREA_NOT_FOUND', 'Không tìm thấy khu vực cần cập nhật.');

  if (payload.ten_khu_vuc !== undefined) {
    const cleanName = payload.ten_khu_vuc.trim();
    if (cleanName.length < 2) return fail(400, 'VALIDATION_ERROR', 'Tên khu vực quá ngắn.');
    if (
      next.tbl_khu_vuc.some(
        (k) => k.ma_khu_vuc !== maKhuVuc && k.ten_khu_vuc.trim().toLowerCase() === cleanName.toLowerCase(),
      )
    ) {
      return fail(409, 'DUPLICATE_AREA_NAME', `Tên khu vực "${cleanName}" đã tồn tại.`);
    }
    area.ten_khu_vuc = cleanName;
  }
  if (payload.suc_chua_toi_da !== undefined) {
    if (!Number.isFinite(payload.suc_chua_toi_da) || payload.suc_chua_toi_da <= 0) {
      return fail(400, 'VALIDATION_ERROR', 'Sức chứa tối đa phải lớn hơn 0.');
    }
    area.suc_chua_toi_da = Math.round(payload.suc_chua_toi_da);
  }
  if (payload.mo_ta !== undefined) area.mo_ta = payload.mo_ta?.trim() || null;
  if (payload.trang_thai !== undefined) area.trang_thai = payload.trang_thai;

  return {
    ok: true,
    snapshot: next,
    actionType: 'UPDATE_AREA',
    touchedTables: ['tbl_khu_vuc'],
    message: `Đã cập nhật khu vực "${area.ten_khu_vuc}".`,
  };
}

export function mutateDeleteArea(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maKhuVuc: string,
): MutationResult {
  const denied = requireActorRole(actor, ['Owner', 'Manager']);
  if (denied) return denied;

  const area = snapshot.tbl_khu_vuc.find((k) => k.ma_khu_vuc === maKhuVuc);
  if (!area) return fail(404, 'AREA_NOT_FOUND', 'Không tìm thấy khu vực.');
  if (snapshot.tbl_ban.some((b) => b.ma_khu_vuc === maKhuVuc)) {
    return fail(409, 'AREA_HAS_TABLES', 'Không thể xóa khu vực vẫn còn bàn ăn. Hãy xóa hoặc chuyển bàn trước.');
  }

  const next = structuredClone(snapshot);
  next.tbl_khu_vuc = next.tbl_khu_vuc.filter((k) => k.ma_khu_vuc !== maKhuVuc);

  return {
    ok: true,
    snapshot: next,
    actionType: 'DELETE_AREA',
    touchedTables: ['tbl_khu_vuc'],
    message: `Đã xóa khu vực trống "${area.ten_khu_vuc}".`,
  };
}

export function mutateAddTable(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  payload: Omit<Ban, 'ma_qr_code' | 'ma_ban_chinh' | 'trang_thai_ban'>,
): MutationResult {
  const denied = requireActorRole(actor, ['Owner', 'Manager']);
  if (denied) return denied;

  const code = payload.ma_ban.trim().toUpperCase();
  const name = payload.ten_ban.trim();
  if (!code || !name) {
    return fail(400, 'VALIDATION_ERROR', 'Vui lòng nhập đầy đủ mã bàn và tên bàn.');
  }
  if (!snapshot.tbl_khu_vuc.some((k) => k.ma_khu_vuc === payload.ma_khu_vuc)) {
    return fail(404, 'AREA_NOT_FOUND', 'Khu vực được chọn không tồn tại.');
  }
  if (!Number.isFinite(payload.so_ghe) || payload.so_ghe < 2) {
    return fail(400, 'VALIDATION_ERROR', 'Số ghế của bàn phải từ 2 ghế trở lên.');
  }
  if (snapshot.tbl_ban.some((b) => b.ma_ban.toUpperCase() === code)) {
    return fail(409, 'DUPLICATE_TABLE_ID', `Mã bàn "${code}" đã tồn tại.`);
  }

  const qr = `QR-ACRMS-${code.replace(/[^A-Z0-9]/gi, '')}`;
  if (snapshot.tbl_ban.some((b) => b.ma_qr_code === qr)) {
    return fail(409, 'DUPLICATE_QR_CODE', `Mã QR "${qr}" bị trùng với bàn khác.`);
  }

  const next = structuredClone(snapshot);
  next.tbl_ban.push({
    ma_ban: code,
    ten_ban: name,
    ma_khu_vuc: payload.ma_khu_vuc,
    loai_ban: payload.loai_ban,
    so_ghe: Math.round(payload.so_ghe),
    ma_qr_code: qr,
    ma_ban_chinh: null,
    trang_thai_ban: 'Trong',
  });

  return {
    ok: true,
    snapshot: next,
    actionType: 'ADD_TABLE',
    touchedTables: ['tbl_ban'],
    message: `Đã tạo ${name} kèm mã QR cố định: ${qr}`,
  };
}

export function mutateUpdateTable(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maBan: string,
  payload: Partial<Pick<Ban, 'ten_ban' | 'ma_khu_vuc' | 'loai_ban' | 'so_ghe'>>,
): MutationResult {
  const denied = requireActorRole(actor, ['Owner', 'Manager']);
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const ban = next.tbl_ban.find((b) => b.ma_ban === maBan);
  if (!ban) return fail(404, 'TABLE_NOT_FOUND', 'Không tìm thấy bàn ăn.');

  if (payload.ten_ban !== undefined) {
    if (!payload.ten_ban.trim()) return fail(400, 'VALIDATION_ERROR', 'Tên bàn không được để trống.');
    ban.ten_ban = payload.ten_ban.trim();
  }
  if (payload.ma_khu_vuc !== undefined) {
    if (!next.tbl_khu_vuc.some((k) => k.ma_khu_vuc === payload.ma_khu_vuc)) {
      return fail(404, 'AREA_NOT_FOUND', 'Khu vực không tồn tại.');
    }
    ban.ma_khu_vuc = payload.ma_khu_vuc;
  }
  if (payload.loai_ban !== undefined) ban.loai_ban = payload.loai_ban;
  if (payload.so_ghe !== undefined) {
    if (!Number.isFinite(payload.so_ghe) || payload.so_ghe < 2) {
      return fail(400, 'VALIDATION_ERROR', 'Số ghế phải từ 2 trở lên.');
    }
    ban.so_ghe = Math.round(payload.so_ghe);
  }

  return {
    ok: true,
    snapshot: next,
    actionType: 'UPDATE_TABLE',
    touchedTables: ['tbl_ban'],
    message: `Đã cập nhật thông tin ${ban.ten_ban}.`,
  };
}

export function mutateDeleteTable(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maBan: string,
): MutationResult {
  const denied = requireActorRole(actor, ['Owner', 'Manager']);
  if (denied) return denied;

  const ban = snapshot.tbl_ban.find((b) => b.ma_ban === maBan);
  if (!ban) return fail(404, 'TABLE_NOT_FOUND', 'Không tìm thấy bàn.');
  if (ban.trang_thai_ban !== 'Trong') {
    return fail(409, 'TABLE_BUSY', 'Chỉ được xóa bàn đang ở trạng thái Trống.');
  }
  const hasHistory =
    snapshot.tbl_don_goi_mon.some((o) => o.ma_ban === maBan) ||
    snapshot.tbl_phieu_dat_ban.some((p) => p.ma_ban === maBan);
  if (hasHistory) {
    return fail(409, 'TABLE_HAS_HISTORY', 'Bàn đã phát sinh lịch sử đặt bàn hoặc đơn gọi món, không thể xóa.');
  }

  const next = structuredClone(snapshot);
  next.tbl_ban = next.tbl_ban.filter((b) => b.ma_ban !== maBan);

  return {
    ok: true,
    snapshot: next,
    actionType: 'DELETE_TABLE',
    touchedTables: ['tbl_ban'],
    message: `Đã xóa bàn ${ban.ten_ban} khỏi sơ đồ.`,
  };
}

export interface CreateReservationInput {
  ho_ten: string;
  so_dien_thoai: string;
  loai_khach: CustomerGroupType;
  ma_ban: string;
  thoi_gian_den: string;
  so_nguoi: number;
  tien_dat_coc: number;
  ghi_chu_tiec: string;
  ten_cong_ty?: string;
  ma_so_thue?: string;
  dia_chi_cong_ty?: string;
  email_nhan_hoa_don?: string;
  hinh_thuc_coc?: 'TienMat' | 'TaiKhoanNganHang';
}

export function mutateCreateReservation(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  payload: CreateReservationInput,
  todayIso: string = getLocalTodayIso(),
): MutationResult {
  const denied = requireActorRole(actor, ['Waitstaff', 'Manager', 'Owner']);
  if (denied) return denied;

  const ban = snapshot.tbl_ban.find((b) => b.ma_ban === payload.ma_ban);
  if (!ban) return fail(404, 'TABLE_NOT_FOUND', 'Không tìm thấy bàn cần đặt.');

  const phone = normalizePhone(payload.so_dien_thoai);
  const hoTen = payload.ho_ten.trim();
  if (!hoTen || !phone) {
    return fail(400, 'VALIDATION_ERROR', 'Vui lòng nhập họ tên và số điện thoại khách đặt bàn.');
  }

  const arrivalDay = extractSqlDate(payload.thoi_gian_den);
  const isTodayOrPast = !arrivalDay || arrivalDay <= todayIso;

  // Bàn đang phục vụ/chờ thanh toán chỉ được nhận đặt trước cho ngày tương lai hoặc giờ không trùng
  if (isTodayOrPast && ban.trang_thai_ban !== 'Trong') {
    return fail(
      409,
      'TABLE_NOT_AVAILABLE',
      'Bàn hiện đang bận hoặc đã có đặt trước hôm nay, vui lòng chọn bàn khác hoặc ngày hẹn khác.',
    );
  }

  const overlap = snapshot.tbl_phieu_dat_ban.some(
    (p) =>
      p.ma_ban === payload.ma_ban &&
      p.trang_thai_dat === 'DaNhan' &&
      isReservationOverlapping(p.thoi_gian_den, payload.thoi_gian_den),
  );
  if (overlap) {
    return fail(
      409,
      'RESERVATION_CONFLICT',
      `${ban.ten_ban} đã có phiếu đặt bàn trùng khung giờ (±2 giờ). Vui lòng chọn giờ khác hoặc bàn khác.`,
    );
  }

  const next = structuredClone(snapshot);
  const touched: (keyof DatabaseSnapshot)[] = ['tbl_khach_hang', 'tbl_phieu_dat_ban'];
  const nowStr = toLocalSqlTimestamp();

  // Tái sử dụng hồ sơ khách hàng nếu SĐT đã tồn tại (chuẩn hóa khoảng trắng/gạch nối để tránh trùng MySQL UNIQUE)
  let existingCust = next.tbl_khach_hang.find((k) => normalizePhone(k.so_dien_thoai) === phone);
  let maKh: string;
  if (existingCust) {
    maKh = existingCust.ma_khach_hang;
    existingCust.ho_ten = hoTen;
    if (payload.loai_khach === 'Doan' || (payload.loai_khach === 'VIP' && existingCust.loai_khach !== 'Doan')) {
      existingCust.loai_khach = payload.loai_khach;
    }
  } else {
    maKh = createUniqueId('KH-', next.tbl_khach_hang.map((k) => k.ma_khach_hang), 20);
    existingCust = {
      ma_khach_hang: maKh,
      ho_ten: hoTen,
      so_dien_thoai: phone,
      email: null,
      loai_khach: payload.loai_khach,
      hang_the: payload.loai_khach === 'VIP' ? 'Gold' : 'Standard',
      diem_tich_luy: 0,
      ngay_tao: nowStr,
    };
    next.tbl_khach_hang.push(existingCust);
  }

  if (payload.loai_khach === 'Doan') {
    touched.push('tbl_khach_doan');
    const existingCorp = next.tbl_khach_doan.find((d) => d.ma_khach_hang === maKh);
    if (existingCorp) {
      existingCorp.ten_cong_ty = payload.ten_cong_ty?.trim() || existingCorp.ten_cong_ty || hoTen;
      existingCorp.nguoi_dai_dien = hoTen;
      if (payload.ma_so_thue?.trim()) existingCorp.ma_so_thue = payload.ma_so_thue.trim();
      if (payload.dia_chi_cong_ty?.trim()) existingCorp.dia_chi_cong_ty = payload.dia_chi_cong_ty.trim();
      if (payload.email_nhan_hoa_don?.trim()) existingCorp.email_nhan_hoa_don = payload.email_nhan_hoa_don.trim();
      existingCorp.ghi_chu_hop_dong = payload.ghi_chu_tiec || existingCorp.ghi_chu_hop_dong;
    } else {
      next.tbl_khach_doan.push({
        ma_khach_hang: maKh,
        ten_cong_ty: payload.ten_cong_ty?.trim() || hoTen,
        nguoi_dai_dien: hoTen,
        ma_so_thue: payload.ma_so_thue?.trim() || null,
        dia_chi_cong_ty: payload.dia_chi_cong_ty?.trim() || null,
        email_nhan_hoa_don: payload.email_nhan_hoa_don?.trim() || null,
        ghi_chu_hop_dong: payload.ghi_chu_tiec || null,
      });
    }
  }

  const maPhieu = createUniqueId('PDB-', next.tbl_phieu_dat_ban.map((p) => p.ma_phieu_dat), 20);
  const deposit = Math.max(0, Math.round(Number(payload.tien_dat_coc) || 0));

  next.tbl_phieu_dat_ban.unshift({
    ma_phieu_dat: maPhieu,
    ma_khach_hang: maKh,
    ma_ban: payload.ma_ban,
    thoi_gian_dat: nowStr,
    thoi_gian_den: payload.thoi_gian_den,
    so_nguoi: Math.max(1, Math.round(Number(payload.so_nguoi) || 2)),
    tien_dat_coc: deposit,
    ghi_chu_tiec: payload.ghi_chu_tiec?.trim() || null,
    trang_thai_dat: 'DaNhan',
  });

  const targetBan = next.tbl_ban.find((b) => b.ma_ban === payload.ma_ban)!;
  if (isTodayOrPast && targetBan.trang_thai_ban === 'Trong') {
    targetBan.trang_thai_ban = 'DaDat';
    touched.push('tbl_ban');
  }

  if (deposit > 0) {
    touched.push('tbl_so_quy_dong_tien');
    appendCashflowEntry(next, {
      prefix: 'SQ-COC-',
      loai_thu_chi: 'ThuTienCoc',
      so_tien: deposit,
      hinh_thuc_quy: payload.hinh_thuc_coc ?? 'TaiKhoanNganHang',
      ma_chung_tu_goc: maPhieu,
      dien_giai: `Thu tiền đặt cọc giữ chỗ ${targetBan.ten_ban} của khách ${hoTen}`,
      timestamp: nowStr,
    });
  }

  return {
    ok: true,
    snapshot: next,
    actionType: 'CREATE_RESERVATION',
    touchedTables: touched,
    data: { ma_phieu_dat: maPhieu, ma_khach_hang: maKh },
    message: isTodayOrPast
      ? `Đã đặt trước ${targetBan.ten_ban} (Màu vàng)${deposit > 0 ? ` và đồng bộ tiền cọc ${deposit.toLocaleString('vi-VN')}đ vào Sổ quỹ Chủ` : ''}!`
      : `Đã ghi nhận đặt bàn tương lai (${arrivalDay}) cho ${targetBan.ten_ban}; bàn vẫn mở đón khách hôm nay.`,
  };
}

export function mutateCancelReservation(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maPhieuDat: string,
  options: { refundDeposit?: boolean } = {},
  todayIso: string = getLocalTodayIso(),
): MutationResult {
  const denied = requireActorRole(actor, ['Waitstaff', 'Manager', 'Owner']);
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const phieu = next.tbl_phieu_dat_ban.find((p) => p.ma_phieu_dat === maPhieuDat);
  if (!phieu) return fail(404, 'RESERVATION_NOT_FOUND', 'Không tìm thấy phiếu đặt bàn.');
  if (phieu.trang_thai_dat !== 'DaNhan') {
    return fail(409, 'INVALID_STATE', 'Chỉ có thể hủy phiếu đặt bàn đang ở trạng thái Đã nhận.');
  }

  const touched: (keyof DatabaseSnapshot)[] = ['tbl_phieu_dat_ban'];
  phieu.trang_thai_dat = 'DaHuy';

  // Nếu bàn đang ở trạng thái DaDat và không còn phiếu đặt nào khác trong hôm nay -> trả về Trong
  const ban = next.tbl_ban.find((b) => b.ma_ban === phieu.ma_ban);
  if (ban && ban.trang_thai_ban === 'DaDat') {
    const hasAnotherToday = next.tbl_phieu_dat_ban.some(
      (p) =>
        p.ma_phieu_dat !== maPhieuDat &&
        p.ma_ban === ban.ma_ban &&
        p.trang_thai_dat === 'DaNhan' &&
        extractSqlDate(p.thoi_gian_den) <= todayIso,
    );
    if (!hasAnotherToday) {
      ban.trang_thai_ban = 'Trong';
      touched.push('tbl_ban');
    }
  }

  const deposit = Number(phieu.tien_dat_coc || 0);
  if (options.refundDeposit && deposit > 0) {
    touched.push('tbl_so_quy_dong_tien');
    appendCashflowEntry(next, {
      prefix: 'SQ-HC-',
      loai_thu_chi: 'ChiVanHanhKhac',
      so_tien: deposit,
      hinh_thuc_quy: 'TaiKhoanNganHang',
      ma_chung_tu_goc: phieu.ma_phieu_dat,
      dien_giai: `Hoàn trả tiền đặt cọc phiếu ${phieu.ma_phieu_dat} (${ban?.ten_ban ?? phieu.ma_ban})`,
    });
    phieu.tien_dat_coc = 0;
  }

  return {
    ok: true,
    snapshot: next,
    actionType: 'CANCEL_RESERVATION',
    touchedTables: touched,
    message:
      options.refundDeposit && deposit > 0
        ? `Đã hủy phiếu ${maPhieuDat}, hoàn trả cọc ${deposit.toLocaleString('vi-VN')}đ và mở lại bàn.`
        : `Đã hủy phiếu đặt bàn ${maPhieuDat}${deposit > 0 ? ' (giữ lại tiền cọc theo quy định)' : ''}.`,
  };
}

export function mutateOpenTableSession(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  payload: {
    ma_ban: string;
    loai_khach: CustomerGroupType;
    ma_khach_hang?: string | null;
    ma_phieu_dat?: string | null;
    ghep_ban_phu_ids?: string[];
  },
): MutationResult {
  const denied = requireActorRole(actor, ['Waitstaff', 'Manager', 'Owner']);
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const ban = next.tbl_ban.find((b) => b.ma_ban === payload.ma_ban);
  if (!ban) return fail(404, 'TABLE_NOT_FOUND', 'Không tìm thấy bàn cần mở.');

  if (ban.trang_thai_ban === 'DangPhucVu' || ban.trang_thai_ban === 'ChoThanhToan' || ban.ma_ban_chinh) {
    return fail(409, 'TABLE_BUSY', `${ban.ten_ban} đang có phiên phục vụ mở hoặc đang ghép bàn khác.`);
  }

  const subIds = (payload.ghep_ban_phu_ids ?? []).filter((id) => id !== payload.ma_ban);
  for (const subId of subIds) {
    const sub = next.tbl_ban.find((b) => b.ma_ban === subId);
    if (!sub || sub.trang_thai_ban !== 'Trong' || sub.ma_ban_chinh) {
      return fail(409, 'SUB_TABLE_BUSY', `Bàn phụ ${sub?.ten_ban ?? subId} không ở trạng thái Bàn trống để ghép.`);
    }
  }

  // Bảo đảm mã khách hàng hợp lệ nếu truyền vào
  let resolvedCustomerId = payload.ma_khach_hang || null;
  if (resolvedCustomerId && !next.tbl_khach_hang.some((k) => k.ma_khach_hang === resolvedCustomerId)) {
    resolvedCustomerId = null;
  }

  const maOrder = createUniqueId(
    `ORD-${payload.ma_ban.replace(/[^A-Z0-9]/gi, '')}-`,
    next.tbl_don_goi_mon.map((o) => o.ma_order),
    30,
  );
  const isVip = payload.loai_khach === 'VIP' || ban.loai_ban === 'VIP';
  const staffId = actor.ma_nhan_vien || next.tbl_nhan_vien[0]?.ma_nhan_vien || 'NV-PV01';

  next.tbl_don_goi_mon.push({
    ma_order: maOrder,
    ma_ban: payload.ma_ban,
    ma_phieu_dat: payload.ma_phieu_dat || null,
    ma_khach_hang: resolvedCustomerId,
    ma_nhan_vien_phuc_vu: staffId,
    loai_khach_phien: payload.loai_khach,
    vip_flag: isVip,
    thoi_gian_mo_ban: toLocalSqlTimestamp(),
    trang_thai_order: 'DangPhucVu',
  });

  ban.trang_thai_ban = 'DangPhucVu';
  const touched: (keyof DatabaseSnapshot)[] = ['tbl_don_goi_mon', 'tbl_ban'];

  if (payload.ma_phieu_dat) {
    const phieu = next.tbl_phieu_dat_ban.find((p) => p.ma_phieu_dat === payload.ma_phieu_dat);
    if (phieu) {
      phieu.trang_thai_dat = 'DaDen';
      touched.push('tbl_phieu_dat_ban');
    }
  }

  for (const subId of subIds) {
    const subTable = next.tbl_ban.find((b) => b.ma_ban === subId);
    if (subTable) {
      subTable.ma_ban_chinh = payload.ma_ban;
      subTable.trang_thai_ban = 'DangPhucVu';
    }
  }

  return {
    ok: true,
    snapshot: next,
    actionType: 'OPEN_TABLE',
    touchedTables: touched,
    data: { ma_order: maOrder },
    message: `Đã mở phiên phục vụ ${maOrder} tại ${ban.ten_ban} (Nhóm khách: ${payload.loai_khach}${isVip ? ' • Gắn cờ ưu tiên VIP Flag' : ''})!`,
  };
}

export function mutateTransferOrMergeTable(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maBanNguon: string,
  maBanDich: string,
  mode: 'transfer' | 'merge',
): MutationResult<{ selectedTableId: string }> {
  const denied = requireActorRole(actor, ['Waitstaff', 'Manager', 'Owner']);
  if (denied) return denied;

  const result = applyTransferOrMergeTable(snapshot, maBanNguon, maBanDich, mode);
  if (!result.ok) {
    return fail(409, 'TRANSFER_MERGE_BLOCKED', result.reason);
  }

  return {
    ok: true,
    snapshot: result.snapshot,
    actionType: 'TRANSFER_OR_MERGE',
    touchedTables: ['tbl_ban', 'tbl_don_goi_mon', 'tbl_chi_tiet_don_goi', 'tbl_yeu_cau_khach_hang'],
    data: { selectedTableId: result.selectedTableId },
    message: result.message,
  };
}

export function mutateDetachMergedTable(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  childTableId: string,
): MutationResult<{ selectedTableId: string; newOrderId: string | null }> {
  const denied = requireActorRole(actor, ['Waitstaff', 'Manager', 'Owner']);
  if (denied) return denied;

  const result = applyDetachMergedTable(snapshot, childTableId, toLocalSqlTimestamp());
  if (!result.ok) {
    return fail(409, 'DETACH_TABLE_BLOCKED', result.reason);
  }

  const selectedTableId =
    result.kind === 'restored_with_items' ? result.detachedTableId : result.masterTableId;

  return {
    ok: true,
    snapshot: result.snapshot,
    actionType: 'DETACH_MERGED_TABLE',
    touchedTables: ['tbl_ban', 'tbl_don_goi_mon', 'tbl_chi_tiet_don_goi', 'tbl_yeu_cau_khach_hang'],
    data: { selectedTableId, newOrderId: result.newOrderId },
    message: result.message,
  };
}

export function mutateDeleteReleaseTableSession(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maBan: string,
): MutationResult {
  const denied = requireActorRole(actor, ['Waitstaff', 'Manager', 'Owner']);
  if (denied) return denied;

  const check = canReleaseTableWithDeleteButton(snapshot, maBan);
  if (!check.allowed) {
    return fail(409, 'DELETE_TABLE_BLOCKED', `[CHẶN NÚT DELETE - FR-02] ${check.reason}`);
  }

  const next = structuredClone(snapshot);
  const ban = next.tbl_ban.find((b) => b.ma_ban === maBan);
  if (!ban) return fail(404, 'TABLE_NOT_FOUND', 'Không tìm thấy bàn.');

  const activeOrder = next.tbl_don_goi_mon.find(
    (o) => o.ma_ban === maBan && o.trang_thai_order !== 'DaGiaiPhong',
  );
  if (activeOrder) {
    activeOrder.trang_thai_order = 'DaGiaiPhong';
  }

  next.tbl_ban.forEach((b) => {
    if (b.ma_ban === maBan || b.ma_ban_chinh === maBan) {
      b.trang_thai_ban = 'Trong';
      b.ma_ban_chinh = null;
    }
  });

  // Đóng nốt yêu cầu hỗ trợ QR chưa xong của bàn vừa giải phóng
  const releasedIds = new Set(
    next.tbl_ban.filter((b) => b.trang_thai_ban === 'Trong').map((b) => b.ma_ban),
  );
  next.tbl_yeu_cau_khach_hang.forEach((yc) => {
    if (releasedIds.has(yc.ma_ban) && yc.trang_thai_xu_ly !== 'DaHoanTat') {
      yc.trang_thai_xu_ly = 'DaHoanTat';
    }
  });

  return {
    ok: true,
    snapshot: next,
    actionType: 'DELETE_RELEASE_TABLE',
    touchedTables: ['tbl_ban', 'tbl_don_goi_mon', 'tbl_yeu_cau_khach_hang'],
    message: `Đã dọn sạch và bấm DELETE giải phóng ${ban.ten_ban} về trạng thái Bàn trống (Xanh lá) sẵn sàng đón khách mới!`,
  };
}

export interface UpsertCustomerInput {
  ma_khach_hang?: string;
  ho_ten: string;
  so_dien_thoai: string | null;
  email?: string | null;
  loai_khach: CustomerGroupType;
  hang_the: CardTier;
  diem_tich_luy?: number;
  ten_cong_ty?: string | null;
  nguoi_dai_dien?: string | null;
  ma_so_thue?: string | null;
  dia_chi_cong_ty?: string | null;
  email_nhan_hoa_don?: string | null;
  ghi_chu_hop_dong?: string | null;
}

export function mutateUpsertCustomer(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  payload: UpsertCustomerInput,
): MutationResult {
  const denied = requireActorRole(actor, ['Waitstaff', 'Cashier', 'Manager', 'Owner']);
  if (denied) return denied;

  const hoTen = payload.ho_ten.trim();
  if (hoTen.length < 2) {
    return fail(400, 'VALIDATION_ERROR', 'Họ tên khách hàng phải có ít nhất 2 ký tự.');
  }
  const phoneRaw = payload.so_dien_thoai?.trim() || null;
  if (phoneRaw && !/^[0-9\s+.-]{8,15}$/.test(phoneRaw)) {
    return fail(400, 'VALIDATION_ERROR', 'Số điện thoại không hợp lệ (8–15 chữ số).');
  }
  const phone = phoneRaw ? normalizePhone(phoneRaw) : null;

  const next = structuredClone(snapshot);
  const dupPhone = phone
    ? next.tbl_khach_hang.find(
        (k) => normalizePhone(k.so_dien_thoai) === phone && k.ma_khach_hang !== payload.ma_khach_hang,
      )
    : undefined;
  if (dupPhone) {
    return fail(409, 'DUPLICATE_PHONE', `Số điện thoại "${phone}" đã thuộc về khách hàng ${dupPhone.ho_ten}.`);
  }

  const touched: (keyof DatabaseSnapshot)[] = ['tbl_khach_hang'];
  let maKh = payload.ma_khach_hang;

  if (maKh) {
    const existing = next.tbl_khach_hang.find((k) => k.ma_khach_hang === maKh);
    if (!existing) return fail(404, 'CUSTOMER_NOT_FOUND', 'Không tìm thấy hồ sơ khách hàng.');
    existing.ho_ten = hoTen;
    existing.so_dien_thoai = phone;
    existing.email = payload.email?.trim() || null;
    existing.loai_khach = payload.loai_khach;
    existing.hang_the = payload.hang_the;
    if (payload.diem_tich_luy !== undefined && Number.isFinite(payload.diem_tich_luy)) {
      existing.diem_tich_luy = Math.max(0, Math.floor(payload.diem_tich_luy));
    }
  } else {
    maKh = createUniqueId('KH-', next.tbl_khach_hang.map((k) => k.ma_khach_hang), 20);
    next.tbl_khach_hang.unshift({
      ma_khach_hang: maKh,
      ho_ten: hoTen,
      so_dien_thoai: phone,
      email: payload.email?.trim() || null,
      loai_khach: payload.loai_khach,
      hang_the: payload.hang_the,
      diem_tich_luy: Math.max(0, Math.floor(payload.diem_tich_luy ?? 0)),
      ngay_tao: toLocalSqlTimestamp(),
    });
  }

  if (payload.loai_khach === 'Doan') {
    touched.push('tbl_khach_doan');
    const corp = next.tbl_khach_doan.find((d) => d.ma_khach_hang === maKh);
    if (corp) {
      corp.ten_cong_ty = payload.ten_cong_ty?.trim() || hoTen;
      corp.nguoi_dai_dien = payload.nguoi_dai_dien?.trim() || hoTen;
      corp.ma_so_thue = payload.ma_so_thue?.trim() || null;
      corp.dia_chi_cong_ty = payload.dia_chi_cong_ty?.trim() || null;
      corp.email_nhan_hoa_don = payload.email_nhan_hoa_don?.trim() || null;
      corp.ghi_chu_hop_dong = payload.ghi_chu_hop_dong?.trim() || null;
    } else {
      next.tbl_khach_doan.push({
        ma_khach_hang: maKh,
        ten_cong_ty: payload.ten_cong_ty?.trim() || hoTen,
        nguoi_dai_dien: payload.nguoi_dai_dien?.trim() || hoTen,
        ma_so_thue: payload.ma_so_thue?.trim() || null,
        dia_chi_cong_ty: payload.dia_chi_cong_ty?.trim() || null,
        email_nhan_hoa_don: payload.email_nhan_hoa_don?.trim() || null,
        ghi_chu_hop_dong: payload.ghi_chu_hop_dong?.trim() || null,
      });
    }
  }

  return {
    ok: true,
    snapshot: next,
    actionType: 'UPSERT_CUSTOMER',
    touchedTables: touched,
    data: { ma_khach_hang: maKh },
    message: payload.ma_khach_hang
      ? `Đã cập nhật hồ sơ khách hàng "${hoTen}".`
      : `Đã thêm khách hàng mới "${hoTen}" (${maKh}).`,
  };
}

export function mutateLinkMemberToTableOrder(
  snapshot: DatabaseSnapshot,
  _actor: ActorContext,
  maBan: string,
  maKhachHang: string,
): MutationResult {
  const next = structuredClone(snapshot);
  const ban = next.tbl_ban.find((b) => b.ma_ban === maBan);
  if (!ban) return fail(404, 'TABLE_NOT_FOUND', 'Không tìm thấy bàn.');

  const effectiveTableId = ban.ma_ban_chinh || maBan;
  const order = next.tbl_don_goi_mon.find(
    (o) => o.ma_ban === effectiveTableId && o.trang_thai_order === 'DangPhucVu',
  );
  if (!order) {
    return fail(409, 'ORDER_NOT_OPEN', 'Bàn chưa mở phiên phục vụ hoặc đã chốt hóa đơn.');
  }

  const kh = next.tbl_khach_hang.find((k) => k.ma_khach_hang === maKhachHang);
  if (!kh) return fail(404, 'CUSTOMER_NOT_FOUND', 'Không tìm thấy hồ sơ thành viên.');

  order.ma_khach_hang = kh.ma_khach_hang;
  order.loai_khach_phien = kh.loai_khach;
  if (kh.loai_khach === 'VIP' || kh.hang_the === 'Gold' || kh.hang_the === 'Diamond') {
    order.vip_flag = true;
  }

  return {
    ok: true,
    snapshot: next,
    actionType: 'LINK_QR_MEMBER',
    touchedTables: ['tbl_don_goi_mon'],
    message: `Đã liên kết thẻ ${kh.hang_the} (${kh.ho_ten}) cho phiên phục vụ ${ban.ten_ban}.`,
  };
}
