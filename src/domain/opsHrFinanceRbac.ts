import type {
  CaLamViec,
  CashflowType,
  DatabaseSnapshot,
  GuestRequestType,
  NhanVien,
} from '@/types/database';
import { createSaltedPasswordHash } from '@/lib/auth';
import { calculatePayrollSummary } from '@/features/hr/payroll';
import { syncDishAvailabilityOnRestock } from './bomAndCombo';
import { createUniqueId, getLocalTodayIso, toLocalSqlTimestamp } from './dateUtils';
import { classifyLeaveThreeState, verifyRbacPermission } from './rules';
import {
  appendCashflowEntry,
  fail,
  requireActorRole,
  type ActorContext,
  type MutationResult,
} from './types';

// ============================================================================
// MOD-07, MOD-08, MOD-09, MOD-10 — NHÂN SỰ, KHO & SỔ QUỸ, QR & TÀI KHOẢN RBAC
// ============================================================================

export function mutateUpsertStaff(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  payload: {
    ma_nhan_vien?: string;
    ho_ten: string;
    so_dien_thoai: string;
    cccd: string;
    ngay_sinh: string;
    chuc_vu: NhanVien['chuc_vu'];
    luong_co_ban_ca: number;
    trang_thai_lam_viec?: NhanVien['trang_thai_lam_viec'];
  },
): MutationResult {
  const denied = requireActorRole(actor, ['HR', 'Manager', 'Owner']);
  if (denied) return denied;

  const hoTen = payload.ho_ten.trim();
  const phone = payload.so_dien_thoai.trim();
  const cccd = payload.cccd.trim();
  if (hoTen.length < 2 || !phone || !cccd) {
    return fail(400, 'VALIDATION_ERROR', 'Vui lòng nhập đầy đủ họ tên, SĐT và CCCD nhân viên.');
  }
  if (!Number.isFinite(payload.luong_co_ban_ca) || payload.luong_co_ban_ca <= 0) {
    return fail(400, 'VALIDATION_ERROR', 'Định mức lương cơ bản theo ca phải lớn hơn 0.');
  }

  const next = structuredClone(snapshot);
  if (
    next.tbl_nhan_vien.some(
      (n) => n.so_dien_thoai.trim() === phone && n.ma_nhan_vien !== payload.ma_nhan_vien,
    )
  ) {
    return fail(409, 'DUPLICATE_PHONE', `Số điện thoại "${phone}" đã thuộc về nhân viên khác.`);
  }
  if (
    next.tbl_nhan_vien.some(
      (n) => n.cccd.trim() === cccd && n.ma_nhan_vien !== payload.ma_nhan_vien,
    )
  ) {
    return fail(409, 'DUPLICATE_CCCD', `Số CCCD "${cccd}" đã tồn tại trong hồ sơ nhân sự.`);
  }

  let maNv = payload.ma_nhan_vien;
  if (maNv) {
    const nv = next.tbl_nhan_vien.find((n) => n.ma_nhan_vien === maNv);
    if (!nv) return fail(404, 'STAFF_NOT_FOUND', 'Không tìm thấy hồ sơ nhân viên.');
    nv.ho_ten = hoTen;
    nv.so_dien_thoai = phone;
    nv.cccd = cccd;
    nv.ngay_sinh = payload.ngay_sinh;
    nv.chuc_vu = payload.chuc_vu;
    nv.luong_co_ban_ca = Math.round(payload.luong_co_ban_ca);
    if (payload.trang_thai_lam_viec) nv.trang_thai_lam_viec = payload.trang_thai_lam_viec;
  } else {
    maNv = createUniqueId('NV-', next.tbl_nhan_vien.map((n) => n.ma_nhan_vien), 20);
    next.tbl_nhan_vien.push({
      ma_nhan_vien: maNv,
      ho_ten: hoTen,
      so_dien_thoai: phone,
      cccd,
      ngay_sinh: payload.ngay_sinh,
      chuc_vu: payload.chuc_vu,
      luong_co_ban_ca: Math.round(payload.luong_co_ban_ca),
      trang_thai_lam_viec: payload.trang_thai_lam_viec ?? 'DangLamViec',
    });
  }

  return {
    ok: true,
    snapshot: next,
    actionType: 'UPSERT_STAFF',
    touchedTables: ['tbl_nhan_vien'],
    data: { ma_nhan_vien: maNv },
    message: payload.ma_nhan_vien
      ? `Đã cập nhật hồ sơ nhân viên "${hoTen}".`
      : `Đã thêm hồ sơ nhân viên mới "${hoTen}" (${maNv}).`,
  };
}

export function mutateUpsertShiftDefinition(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  payload: CaLamViec,
): MutationResult {
  const denied = requireActorRole(actor, ['HR', 'Manager', 'Owner']);
  if (denied) return denied;

  const tenCa = payload.ten_ca.trim();
  if (tenCa.length < 2) return fail(400, 'VALIDATION_ERROR', 'Tên ca làm việc quá ngắn.');
  if (!Number.isFinite(payload.he_so_luong_ca) || payload.he_so_luong_ca < 1) {
    return fail(400, 'VALIDATION_ERROR', 'Hệ số lương ca phải từ 1.0 trở lên.');
  }

  const next = structuredClone(snapshot);
  const dupName = next.tbl_ca_lam_viec.find(
    (c) => c.ten_ca.trim().toLowerCase() === tenCa.toLowerCase() && c.ma_ca !== payload.ma_ca,
  );
  if (dupName) return fail(409, 'DUPLICATE_SHIFT_NAME', `Tên ca "${tenCa}" đã tồn tại.`);

  const existing = next.tbl_ca_lam_viec.find((c) => c.ma_ca === payload.ma_ca);
  if (existing) {
    existing.ten_ca = tenCa;
    existing.gio_bat_dau = payload.gio_bat_dau;
    existing.gio_ket_thuc = payload.gio_ket_thuc;
    existing.he_so_luong_ca = Number(payload.he_so_luong_ca);
    existing.mo_ta = payload.mo_ta?.trim() || null;
  } else {
    const code =
      payload.ma_ca.trim().toUpperCase() ||
      createUniqueId('CA-', next.tbl_ca_lam_viec.map((c) => c.ma_ca), 20);
    next.tbl_ca_lam_viec.push({
      ma_ca: code,
      ten_ca: tenCa,
      gio_bat_dau: payload.gio_bat_dau,
      gio_ket_thuc: payload.gio_ket_thuc,
      he_so_luong_ca: Number(payload.he_so_luong_ca),
      mo_ta: payload.mo_ta?.trim() || null,
    });
  }

  return {
    ok: true,
    snapshot: next,
    actionType: 'UPSERT_SHIFT_DEF',
    touchedTables: ['tbl_ca_lam_viec'],
    message: `Đã lưu cấu hình khung giờ "${tenCa}".`,
  };
}

export function mutateAssignStaffShift(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  payload: {
    ma_nhan_vien: string;
    ma_ca: string;
    ngay_lam_viec: string;
    ma_khu_vuc_truc: string;
  },
): MutationResult {
  const denied = requireActorRole(actor, ['HR', 'Manager', 'Owner']);
  if (denied) return denied;

  const next = structuredClone(snapshot);
  if (!next.tbl_nhan_vien.some((n) => n.ma_nhan_vien === payload.ma_nhan_vien)) {
    return fail(404, 'STAFF_NOT_FOUND', 'Nhân viên không tồn tại.');
  }
  if (!next.tbl_ca_lam_viec.some((c) => c.ma_ca === payload.ma_ca)) {
    return fail(404, 'SHIFT_NOT_FOUND', 'Ca làm việc không tồn tại.');
  }

  const duplicateShift = next.tbl_phan_cong_ca.some(
    (pc) =>
      pc.ma_nhan_vien === payload.ma_nhan_vien &&
      pc.ngay_lam_viec === payload.ngay_lam_viec &&
      pc.ma_ca === payload.ma_ca,
  );
  if (duplicateShift) {
    return fail(409, 'DUPLICATE_SHIFT', 'Nhân viên đã được phân công vào ca và ngày này rồi!');
  }

  const conflictLeave = next.tbl_don_nghi_phep.find(
    (np) =>
      np.ma_nhan_vien === payload.ma_nhan_vien &&
      np.ngay_nghi === payload.ngay_lam_viec &&
      np.ma_ca_nghi === payload.ma_ca &&
      np.trang_thai_duyet === 'DaDuyet',
  );
  if (conflictLeave) {
    return fail(409, 'LEAVE_CONFLICT', 'Nhân viên này đã có đơn nghỉ phép được duyệt trong ca và ngày đã chọn!');
  }

  const maPc = createUniqueId('PC-', next.tbl_phan_cong_ca.map((p) => p.ma_phan_cong), 30);
  next.tbl_phan_cong_ca.unshift({
    ma_phan_cong: maPc,
    ma_nhan_vien: payload.ma_nhan_vien,
    ma_ca: payload.ma_ca,
    ngay_lam_viec: payload.ngay_lam_viec,
    ma_khu_vuc_truc: payload.ma_khu_vuc_truc || null,
    gio_check_in: null,
    gio_check_out: null,
    trang_thai_ca: 'ChuaTruc',
  });

  return {
    ok: true,
    snapshot: next,
    actionType: 'ASSIGN_SHIFT',
    touchedTables: ['tbl_phan_cong_ca'],
    message: 'Đã lưu lịch phân công ca làm việc (Hiển thị rõ Ca nào – Giờ nào – Khu vực nào)!',
  };
}

export function mutateToggleShiftCheckInOut(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maPhanCong: string,
): MutationResult {
  const denied = requireActorRole(actor, ['Owner', 'Manager', 'HR', 'Waitstaff', 'Kitchen', 'Cashier']);
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const pc = next.tbl_phan_cong_ca.find((p) => p.ma_phan_cong === maPhanCong);
  if (!pc) return fail(404, 'SHIFT_ASSIGNMENT_NOT_FOUND', 'Không tìm thấy lịch phân ca.');

  if (
    !['Owner', 'Manager', 'HR'].includes(actor.role) &&
    actor.ma_nhan_vien &&
    pc.ma_nhan_vien !== actor.ma_nhan_vien
  ) {
    return fail(403, 'RBAC_FORBIDDEN_403', 'Bạn chỉ được chấm công cho ca trực của chính mình.');
  }

  const nowStr = toLocalSqlTimestamp();
  if (!pc.gio_check_in) {
    pc.gio_check_in = nowStr;
    pc.trang_thai_ca = 'DangTruc';
  } else if (!pc.gio_check_out) {
    pc.gio_check_out = nowStr;
    pc.trang_thai_ca = 'HoanThanh';
  } else {
    return fail(409, 'SHIFT_ALREADY_DONE', 'Ca làm việc này đã chấm công vào và tan ca xong.');
  }

  return {
    ok: true,
    snapshot: next,
    actionType: 'CHECK_IN_OUT',
    touchedTables: ['tbl_phan_cong_ca'],
    message: `Đã ghi nhận chấm công ca trực ${pc.ma_phan_cong} lúc ${nowStr.slice(11)}!`,
  };
}

export function mutateSubmitLeaveRequest(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  payload: {
    ma_nhan_vien: string;
    ngay_nghi: string;
    ma_ca_nghi: string;
    ly_do: string;
    ma_nv_thay_ca?: string | null;
  },
  todayIso: string = getLocalTodayIso(),
): MutationResult<{ ma_don_nghi: string }> {
  const denied = requireActorRole(actor, ['Owner', 'Manager', 'HR', 'Waitstaff', 'Kitchen', 'Cashier']);
  if (denied) return denied;

  if (payload.ma_nv_thay_ca && payload.ma_nv_thay_ca === payload.ma_nhan_vien) {
    return fail(400, 'INVALID_REPLACEMENT', 'Người trực thay ca phải khác nhân viên xin nghỉ.');
  }
  const duplicate = snapshot.tbl_don_nghi_phep.some(
    (d) =>
      d.ma_nhan_vien === payload.ma_nhan_vien &&
      d.ngay_nghi === payload.ngay_nghi &&
      d.ma_ca_nghi === payload.ma_ca_nghi &&
      d.trang_thai_duyet !== 'TuChoi',
  );
  if (duplicate) {
    return fail(409, 'DUPLICATE_LEAVE', 'Nhân viên đã có đơn nghỉ phép cho ca và ngày này.');
  }

  const next = structuredClone(snapshot);
  const trangThaiNghi = classifyLeaveThreeState(payload.ngay_nghi, todayIso);
  const maDon = createUniqueId('NP-', next.tbl_don_nghi_phep.map((d) => d.ma_don_nghi), 30);

  next.tbl_don_nghi_phep.unshift({
    ma_don_nghi: maDon,
    ma_nhan_vien: payload.ma_nhan_vien,
    ngay_nghi: payload.ngay_nghi,
    ma_ca_nghi: payload.ma_ca_nghi,
    ly_do: payload.ly_do.trim(),
    ma_nv_thay_ca: payload.ma_nv_thay_ca || null,
    trang_thai_duyet: 'ChoDuyet',
    trang_thai_nghi: trangThaiNghi,
  });

  return {
    ok: true,
    snapshot: next,
    actionType: 'SUBMIT_LEAVE',
    touchedTables: ['tbl_don_nghi_phep'],
    data: { ma_don_nghi: maDon },
    message: `Đã tạo đơn xin nghỉ phép ${maDon} (Nhóm trạng thái: ${trangThaiNghi}) chờ Quản lý/HR phê duyệt!`,
  };
}

export function mutateDecideLeaveRequest(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maDonNghi: string,
  decision: 'DaDuyet' | 'TuChoi',
  todayIso: string = getLocalTodayIso(),
): MutationResult {
  const denied = requireActorRole(actor, ['HR', 'Manager', 'Owner']);
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const don = next.tbl_don_nghi_phep.find((d) => d.ma_don_nghi === maDonNghi);
  if (!don) return fail(404, 'LEAVE_NOT_FOUND', 'Không tìm thấy đơn nghỉ phép.');

  don.trang_thai_duyet = decision;
  don.trang_thai_nghi = classifyLeaveThreeState(don.ngay_nghi, todayIso);
  const touched: (keyof DatabaseSnapshot)[] = ['tbl_don_nghi_phep'];

  if (decision === 'DaDuyet') {
    const existingShift = next.tbl_phan_cong_ca.find(
      (pc) =>
        pc.ma_nhan_vien === don.ma_nhan_vien &&
        pc.ngay_lam_viec === don.ngay_nghi &&
        pc.ma_ca === don.ma_ca_nghi,
    );

    if (don.ma_nv_thay_ca) {
      touched.push('tbl_phan_cong_ca');
      const targetZone =
        existingShift?.ma_khu_vuc_truc ?? next.tbl_khu_vuc[0]?.ma_khu_vuc ?? 'KV-T1';
      if (existingShift) {
        existingShift.ma_nhan_vien = don.ma_nv_thay_ca;
      } else {
        const maPc = createUniqueId('PC-THAY-', next.tbl_phan_cong_ca.map((p) => p.ma_phan_cong), 30);
        next.tbl_phan_cong_ca.unshift({
          ma_phan_cong: maPc,
          ma_nhan_vien: don.ma_nv_thay_ca,
          ma_ca: don.ma_ca_nghi,
          ngay_lam_viec: don.ngay_nghi,
          ma_khu_vuc_truc: targetZone,
          gio_check_in: null,
          gio_check_out: null,
          trang_thai_ca: 'ChuaTruc',
        });
      }
    } else if (existingShift) {
      touched.push('tbl_phan_cong_ca');
      existingShift.trang_thai_ca = 'VangCoPhep';
    }
  }

  return {
    ok: true,
    snapshot: next,
    actionType: 'DECIDE_LEAVE',
    touchedTables: touched,
    message:
      decision === 'DaDuyet'
        ? `Đã PHÊ DUYỆT đơn nghỉ ${don.ma_don_nghi} và tự động cập nhật lịch trực thay ca!`
        : `Đã TỪ CHỐI đơn nghỉ phép ${don.ma_don_nghi}.`,
  };
}

export function mutateSettleMonthlyPayroll(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  payload: {
    thang_nam: string;
    hinh_thuc_quy?: 'TienMat' | 'TaiKhoanNganHang';
  },
  todayIso: string = getLocalTodayIso(),
): MutationResult {
  const denied = requireActorRole(actor, ['Owner', 'HR']);
  if (denied) return denied;

  const period = payload.thang_nam.trim();
  if (!/^\d{4}-\d{2}$/.test(period)) {
    return fail(400, 'VALIDATION_ERROR', 'Kỳ lương phải có định dạng YYYY-MM.');
  }

  const next = structuredClone(snapshot);
  const summary = calculatePayrollSummary(next, period, todayIso);
  const nowStr = toLocalSqlTimestamp();
  const usedIds = new Set(next.tbl_bang_luong.map((b) => b.ma_bang_luong));

  let totalPaidNow = 0;
  let settledCount = 0;

  for (const row of summary.rows) {
    if (row.paidAt) continue; // Không chi trùng phiếu lương đã trả
    if (row.netPay <= 0 && row.totalShifts === 0) continue;

    let record = next.tbl_bang_luong.find(
      (b) => b.ma_nhan_vien === row.maNhanVien && b.thang_nam === period,
    );
    if (!record) {
      const maBl = createUniqueId(`BL-${period.replace('-', '')}-`, usedIds, 30);
      usedIds.add(maBl);
      record = {
        ma_bang_luong: maBl,
        ma_nhan_vien: row.maNhanVien,
        thang_nam: period,
        tong_so_ca: row.totalShifts,
        so_ca_sang: row.shiftsMorning,
        so_ca_chieu: row.shiftsAfternoon,
        so_ca_toi: row.shiftsEvening,
        so_ngay_da_nghi: row.leaveDays,
        tien_phu_cap: row.allowance,
        tong_luong_thuc_linh: row.netPay,
        ngay_chi_tra: nowStr,
      };
      next.tbl_bang_luong.push(record);
    } else {
      record.tong_so_ca = row.totalShifts;
      record.so_ca_sang = row.shiftsMorning;
      record.so_ca_chieu = row.shiftsAfternoon;
      record.so_ca_toi = row.shiftsEvening;
      record.so_ngay_da_nghi = row.leaveDays;
      record.tong_luong_thuc_linh = row.netPay;
      record.ngay_chi_tra = nowStr;
    }

    totalPaidNow += row.netPay;
    settledCount += 1;
  }

  if (settledCount === 0) {
    return fail(409, 'NOTHING_TO_SETTLE', `Toàn bộ bảng lương kỳ ${period} đã được chi trả trước đó.`);
  }

  const touched: (keyof DatabaseSnapshot)[] = ['tbl_bang_luong'];
  if (totalPaidNow > 0) {
    touched.push('tbl_so_quy_dong_tien');
    appendCashflowEntry(next, {
      prefix: 'SQ-LUONG-',
      loai_thu_chi: 'ChiLuong',
      so_tien: totalPaidNow,
      hinh_thuc_quy: payload.hinh_thuc_quy ?? 'TaiKhoanNganHang',
      ma_chung_tu_goc: `BL-${period}`,
      dien_giai: `Chi trả lương ca kỳ ${period} cho ${settledCount} nhân sự`,
      timestamp: nowStr,
    });
  }

  return {
    ok: true,
    snapshot: next,
    actionType: 'SETTLE_PAYROLL',
    touchedTables: touched,
    message: `Đã chốt và chi trả lương kỳ ${period} cho ${settledCount} nhân sự (${totalPaidNow.toLocaleString('vi-VN')}đ) — đồng bộ bút toán ChiLuong vào Sổ quỹ Chủ!`,
  };
}

export function mutateCreateWarehouseImportOrder(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  payload: {
    ma_nha_cung_cap: string;
    ma_nguyen_lieu: string;
    so_luong_nhap: number;
    don_gia_nhap: number;
    han_su_dung_lo: string;
    tien_da_thanh_toan: number;
    hinh_thuc_quy: 'TienMat' | 'TaiKhoanNganHang';
  },
): MutationResult {
  const roleCheck = verifyRbacPermission(actor.role, 'IMPORT_INVENTORY');
  if (!roleCheck.allowed) {
    return fail(403, 'RBAC_FORBIDDEN_403', roleCheck.message!);
  }

  if (!Number.isFinite(payload.so_luong_nhap) || payload.so_luong_nhap <= 0) {
    return fail(400, 'VALIDATION_ERROR', 'Số lượng nhập phải lớn hơn 0.');
  }
  if (!Number.isFinite(payload.don_gia_nhap) || payload.don_gia_nhap <= 0) {
    return fail(400, 'VALIDATION_ERROR', 'Đơn giá nhập phải lớn hơn 0.');
  }

  const next = structuredClone(snapshot);
  const nl = next.tbl_nguyen_lieu.find((n) => n.ma_nguyen_lieu === payload.ma_nguyen_lieu);
  const ncc = next.tbl_nha_cung_cap.find((c) => c.ma_nha_cung_cap === payload.ma_nha_cung_cap);
  if (!nl || !ncc) {
    return fail(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy nguyên liệu hoặc nhà cung cấp.');
  }

  const tongTienHang = Math.round(payload.so_luong_nhap * payload.don_gia_nhap);
  const tienDaTT = Math.min(tongTienHang, Math.max(0, Math.round(payload.tien_da_thanh_toan)));
  const tienNoLai = Math.max(0, tongTienHang - tienDaTT);
  const nowStr = toLocalSqlTimestamp();
  const maPN = createUniqueId('PN-', next.tbl_phieu_nhap_hang.map((p) => p.ma_phieu_nhap), 30);
  const maCTPN = createUniqueId(
    'CTPN-',
    next.tbl_chi_tiet_phieu_nhap.map((c) => c.ma_chi_tiet_nhap),
    35,
  );

  next.tbl_phieu_nhap_hang.unshift({
    ma_phieu_nhap: maPN,
    ma_nha_cung_cap: ncc.ma_nha_cung_cap,
    ma_nguoi_nhan: actor.ma_nhan_vien || 'NV-OWNER',
    ngay_nhap: nowStr,
    tong_tien_hang: tongTienHang,
    tien_da_thanh_toan: tienDaTT,
    tien_no_lai: tienNoLai,
    nguoi_giao_hang: ncc.nguoi_lien_he,
  });

  next.tbl_chi_tiet_phieu_nhap.unshift({
    ma_chi_tiet_nhap: maCTPN,
    ma_phieu_nhap: maPN,
    ma_nguyen_lieu: nl.ma_nguyen_lieu,
    so_luong_nhap: payload.so_luong_nhap,
    don_gia_nhap: payload.don_gia_nhap,
    thanh_tien: tongTienHang,
    han_su_dung_lo: payload.han_su_dung_lo,
  });

  const oldQty = Number(nl.so_luong_ton_kho);
  const oldPrice = Number(nl.don_gia_nhap_bq);
  const newQty = Number((oldQty + payload.so_luong_nhap).toFixed(3));
  nl.don_gia_nhap_bq =
    newQty > 0
      ? Math.round((oldQty * oldPrice + payload.so_luong_nhap * payload.don_gia_nhap) / newQty)
      : payload.don_gia_nhap;
  nl.so_luong_ton_kho = newQty;
  nl.han_su_dung = payload.han_su_dung_lo;
  ncc.cong_no_hien_tai = Number(ncc.cong_no_hien_tai) + tienNoLai;

  const touched: (keyof DatabaseSnapshot)[] = [
    'tbl_phieu_nhap_hang',
    'tbl_chi_tiet_phieu_nhap',
    'tbl_nguyen_lieu',
    'tbl_nha_cung_cap',
  ];

  if (tienDaTT > 0) {
    touched.push('tbl_so_quy_dong_tien');
    appendCashflowEntry(next, {
      prefix: 'SQ-NHAP-',
      loai_thu_chi: 'ChiNhapHang',
      so_tien: tienDaTT,
      hinh_thuc_quy: payload.hinh_thuc_quy,
      ma_chung_tu_goc: maPN,
      dien_giai: `Chi nhập kho ${payload.so_luong_nhap} ${nl.don_vi_tinh} ${nl.ten_nguyen_lieu} (${ncc.ten_nha_cung_cap})`,
      timestamp: nowStr,
    });
  }

  const restoredDishes = syncDishAvailabilityOnRestock(next);
  if (restoredDishes.length > 0) touched.push('tbl_mon_an');

  return {
    ok: true,
    snapshot: next,
    actionType: 'CREATE_IMPORT_ORDER',
    touchedTables: touched,
    message: `Đã duyệt phiếu nhập kho ${maPN}: Cộng +${payload.so_luong_nhap} ${nl.don_vi_tinh} "${nl.ten_nguyen_lieu}"${restoredDishes.length > 0 ? ` • Tự mở bán lại: ${restoredDishes.join(', ')}` : ''}!`,
  };
}

export function mutatePaySupplierDebt(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  payload: {
    ma_nha_cung_cap: string;
    so_tien_tra: number;
    hinh_thuc_quy: 'TienMat' | 'TaiKhoanNganHang';
    ghi_chu?: string;
  },
): MutationResult {
  const roleCheck = verifyRbacPermission(actor.role, 'IMPORT_INVENTORY');
  if (!roleCheck.allowed) return fail(403, 'RBAC_FORBIDDEN_403', roleCheck.message!);

  const next = structuredClone(snapshot);
  const ncc = next.tbl_nha_cung_cap.find((c) => c.ma_nha_cung_cap === payload.ma_nha_cung_cap);
  if (!ncc) return fail(404, 'SUPPLIER_NOT_FOUND', 'Không tìm thấy nhà cung cấp.');

  const payAmount = Math.round(Number(payload.so_tien_tra) || 0);
  if (payAmount <= 0) return fail(400, 'VALIDATION_ERROR', 'Số tiền trả nợ phải lớn hơn 0.');
  if (payAmount > ncc.cong_no_hien_tai) {
    return fail(400, 'OVERPAY_DEBT', 'Số tiền trả vượt quá công nợ hiện tại của nhà cung cấp.');
  }

  ncc.cong_no_hien_tai = Number(ncc.cong_no_hien_tai) - payAmount;
  appendCashflowEntry(next, {
    prefix: 'SQ-TRANO-',
    loai_thu_chi: 'ChiNhapHang',
    so_tien: payAmount,
    hinh_thuc_quy: payload.hinh_thuc_quy,
    ma_chung_tu_goc: ncc.ma_nha_cung_cap,
    dien_giai:
      payload.ghi_chu?.trim() ||
      `Thanh toán công nợ cho ${ncc.ten_nha_cung_cap} (còn nợ ${ncc.cong_no_hien_tai.toLocaleString('vi-VN')}đ)`,
  });

  return {
    ok: true,
    snapshot: next,
    actionType: 'PAY_SUPPLIER_DEBT',
    touchedTables: ['tbl_nha_cung_cap', 'tbl_so_quy_dong_tien'],
    message: `Đã thanh toán ${payAmount.toLocaleString('vi-VN')}đ công nợ cho "${ncc.ten_nha_cung_cap}" và ghi Sổ quỹ Chủ.`,
  };
}

export function mutateAdjustInventoryStock(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  payload: {
    ma_nguyen_lieu: string;
    so_luong_moi: number;
    ly_do: string;
  },
): MutationResult {
  const roleCheck = verifyRbacPermission(actor.role, 'IMPORT_INVENTORY');
  if (!roleCheck.allowed) return fail(403, 'RBAC_FORBIDDEN_403', roleCheck.message!);

  const next = structuredClone(snapshot);
  const nl = next.tbl_nguyen_lieu.find((n) => n.ma_nguyen_lieu === payload.ma_nguyen_lieu);
  if (!nl) return fail(404, 'INGREDIENT_NOT_FOUND', 'Không tìm thấy nguyên liệu.');
  if (!Number.isFinite(payload.so_luong_moi) || payload.so_luong_moi < 0) {
    return fail(400, 'VALIDATION_ERROR', 'Số lượng tồn kho mới không được âm.');
  }

  nl.so_luong_ton_kho = Number(Number(payload.so_luong_moi).toFixed(3));
  const touched: (keyof DatabaseSnapshot)[] = ['tbl_nguyen_lieu'];

  if (nl.so_luong_ton_kho <= 0) {
    // Khóa các món phụ thuộc nguyên liệu vừa kiểm kê về 0
    for (const mon of next.tbl_mon_an) {
      if (mon.trang_thai_mon === 'ConMon') {
        const uses = next.tbl_dinh_muc_mon.some(
          (b) => b.ma_mon_an === mon.ma_mon_an && b.ma_nguyen_lieu === nl.ma_nguyen_lieu,
        );
        if (uses) {
          mon.trang_thai_mon = 'HetMon';
          touched.push('tbl_mon_an');
        }
      }
    }
  } else {
    const restored = syncDishAvailabilityOnRestock(next);
    if (restored.length > 0) touched.push('tbl_mon_an');
  }

  return {
    ok: true,
    snapshot: next,
    actionType: 'ADJUST_STOCK',
    touchedTables: Array.from(new Set(touched)),
    message: `Đã kiểm kê cập nhật tồn kho "${nl.ten_nguyen_lieu}" thành ${nl.so_luong_ton_kho} ${nl.don_vi_tinh} (${payload.ly_do}).`,
  };
}

export function mutateRecordCashflowEntry(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  payload: {
    loai_thu_chi: CashflowType;
    so_tien: number;
    hinh_thuc_quy: 'TienMat' | 'TaiKhoanNganHang';
    ma_chung_tu_goc?: string | null;
    dien_giai: string;
  },
): MutationResult {
  const roleCheck = verifyRbacPermission(actor.role, 'VIEW_CASHFLOW');
  if (!roleCheck.allowed) return fail(403, 'RBAC_FORBIDDEN_403', roleCheck.message!);

  const amount = Math.round(Number(payload.so_tien) || 0);
  if (amount <= 0) return fail(400, 'VALIDATION_ERROR', 'Số tiền giao dịch phải lớn hơn 0.');
  if (payload.dien_giai.trim().length < 3) {
    return fail(400, 'VALIDATION_ERROR', 'Vui lòng nhập diễn giải chi tiết cho bút toán.');
  }

  const next = structuredClone(snapshot);
  appendCashflowEntry(next, {
    prefix: 'SQ-VH-',
    loai_thu_chi: payload.loai_thu_chi,
    so_tien: amount,
    hinh_thuc_quy: payload.hinh_thuc_quy,
    ma_chung_tu_goc: payload.ma_chung_tu_goc?.trim() || null,
    dien_giai: payload.dien_giai.trim(),
  });

  return {
    ok: true,
    snapshot: next,
    actionType: 'RECORD_CASHFLOW',
    touchedTables: ['tbl_so_quy_dong_tien'],
    message: `Đã ghi nhận bút toán sổ quỹ (${amount.toLocaleString('vi-VN')}đ).`,
  };
}

export function mutateCreateAccount(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  payload: {
    ten_dang_nhap: string;
    mat_khau: string;
    ma_nhan_vien: string;
    ma_vai_tro: string;
  },
): MutationResult {
  const denied = requireActorRole(actor, ['Owner'], 'Chỉ Chủ nhà hàng được cấp mới tài khoản nội bộ.');
  if (denied) return denied;

  const username = payload.ten_dang_nhap.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
    return fail(400, 'VALIDATION_ERROR', 'Tên đăng nhập gồm 3–40 ký tự (a-z, 0-9, ., _, -).');
  }
  if (!payload.mat_khau || payload.mat_khau.length < 6) {
    return fail(400, 'VALIDATION_ERROR', 'Mật khẩu khởi tạo phải có tối thiểu 6 ký tự.');
  }

  const next = structuredClone(snapshot);
  if (next.tbl_tai_khoan.some((tk) => tk.ten_dang_nhap.toLowerCase() === username)) {
    return fail(409, 'DUPLICATE_USERNAME', `Tên đăng nhập "${username}" đã tồn tại.`);
  }
  if (!next.tbl_nhan_vien.some((nv) => nv.ma_nhan_vien === payload.ma_nhan_vien)) {
    return fail(404, 'STAFF_NOT_FOUND', 'Không tìm thấy hồ sơ nhân viên.');
  }
  if (next.tbl_tai_khoan.some((tk) => tk.ma_nhan_vien === payload.ma_nhan_vien)) {
    return fail(409, 'STAFF_ALREADY_HAS_ACCOUNT', 'Nhân viên này đã được cấp tài khoản đăng nhập rồi.');
  }
  if (!next.tbl_vai_tro.some((vt) => vt.ma_vai_tro === payload.ma_vai_tro)) {
    return fail(404, 'ROLE_NOT_FOUND', 'Vai trò RBAC không hợp lệ.');
  }

  const maTk = createUniqueId('TK-', next.tbl_tai_khoan.map((tk) => tk.ma_tai_khoan), 20);
  next.tbl_tai_khoan.push({
    ma_tai_khoan: maTk,
    ten_dang_nhap: username,
    mat_khau_hash: createSaltedPasswordHash(payload.mat_khau),
    ma_nhan_vien: payload.ma_nhan_vien,
    ma_vai_tro: payload.ma_vai_tro,
    ngay_kich_hoat: toLocalSqlTimestamp(),
    trang_thai_khoa: false,
  });

  return {
    ok: true,
    snapshot: next,
    actionType: 'CREATE_ACCOUNT',
    touchedTables: ['tbl_tai_khoan'],
    data: { ma_tai_khoan: maTk },
    message: `Đã cấp tài khoản đăng nhập "${username}" thành công!`,
  };
}

export function mutateUpdateAccount(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maTaiKhoan: string,
  payload: {
    ma_vai_tro?: string;
    trang_thai_khoa?: boolean;
    new_password?: string;
  },
): MutationResult {
  const denied = requireActorRole(actor, ['Owner'], 'Chỉ Chủ nhà hàng được cập nhật tài khoản nhân viên.');
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const acc = next.tbl_tai_khoan.find((tk) => tk.ma_tai_khoan === maTaiKhoan);
  if (!acc) return fail(404, 'NOT_FOUND', 'Không tìm thấy tài khoản.');

  if (payload.trang_thai_khoa !== undefined) {
    if (acc.ma_tai_khoan === actor.ma_tai_khoan && payload.trang_thai_khoa) {
      return fail(400, 'SELF_LOCK_FORBIDDEN', 'Không thể tự khóa tài khoản Chủ nhà hàng đang đăng nhập.');
    }
    acc.trang_thai_khoa = payload.trang_thai_khoa;
  }

  if (payload.ma_vai_tro !== undefined) {
    if (acc.ma_tai_khoan === actor.ma_tai_khoan && payload.ma_vai_tro !== acc.ma_vai_tro) {
      return fail(400, 'SELF_ROLE_FORBIDDEN', 'Không thể tự hạ vai trò tài khoản Chủ nhà hàng đang đăng nhập.');
    }
    if (!next.tbl_vai_tro.some((vt) => vt.ma_vai_tro === payload.ma_vai_tro)) {
      return fail(404, 'ROLE_NOT_FOUND', 'Vai trò không tồn tại.');
    }
    acc.ma_vai_tro = payload.ma_vai_tro;
  }

  if (payload.new_password !== undefined && payload.new_password.length > 0) {
    if (payload.new_password.length < 6) {
      return fail(400, 'VALIDATION_ERROR', 'Mật khẩu mới tối thiểu 6 ký tự.');
    }
    acc.mat_khau_hash = createSaltedPasswordHash(payload.new_password);
  }

  return {
    ok: true,
    snapshot: next,
    actionType: 'UPDATE_ACCOUNT',
    touchedTables: ['tbl_tai_khoan'],
    message: `Đã cập nhật tài khoản "${acc.ten_dang_nhap}".`,
  };
}

export function mutateSendGuestQrSupportRequest(
  snapshot: DatabaseSnapshot,
  _actor: ActorContext,
  maBan: string,
  loaiYeuCau: GuestRequestType,
  ghiChu?: string,
): MutationResult {
  const next = structuredClone(snapshot);
  const ban = next.tbl_ban.find((b) => b.ma_ban === maBan);
  if (!ban) return fail(404, 'TABLE_NOT_FOUND', 'Mã bàn QR không hợp lệ.');

  const maYc = createUniqueId('YC-', next.tbl_yeu_cau_khach_hang.map((y) => y.ma_yeu_cau), 30);
  next.tbl_yeu_cau_khach_hang.unshift({
    ma_yeu_cau: maYc,
    ma_ban: maBan,
    loai_yeu_cau: loaiYeuCau,
    ghi_chu_yeu_cau: (ghiChu || `Khách tại ${ban.ten_ban} bấm nút gọi hỗ trợ qua QR`).slice(0, 255),
    thoi_gian_gui: toLocalSqlTimestamp(),
    trang_thai_xu_ly: 'ChoXuLy',
  });

  return {
    ok: true,
    snapshot: next,
    actionType: 'GUEST_QR_SUPPORT',
    touchedTables: ['tbl_yeu_cau_khach_hang'],
    message: `Đã gửi yêu cầu [${loaiYeuCau}] từ bàn ${ban.ten_ban} tới thiết bị Nhân viên phục vụ!`,
  };
}

export function mutateResolveGuestQrRequest(
  snapshot: DatabaseSnapshot,
  actor: ActorContext,
  maYeuCau: string,
): MutationResult {
  const denied = requireActorRole(actor, ['Waitstaff', 'Manager', 'Owner']);
  if (denied) return denied;

  const next = structuredClone(snapshot);
  const yc = next.tbl_yeu_cau_khach_hang.find((y) => y.ma_yeu_cau === maYeuCau);
  if (!yc) return fail(404, 'REQUEST_NOT_FOUND', 'Không tìm thấy yêu cầu hỗ trợ.');

  yc.trang_thai_xu_ly = 'DaHoanTat';
  return {
    ok: true,
    snapshot: next,
    actionType: 'RESOLVE_QR_SUPPORT',
    touchedTables: ['tbl_yeu_cau_khach_hang'],
    message: `Đã hoàn tất yêu cầu hỗ trợ ${maYeuCau}.`,
  };
}
