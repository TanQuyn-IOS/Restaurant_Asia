import type {
  DatabaseSnapshot,
  RoleCode,
  SoQuyDongTien,
} from '../src/types/database';

/**
 * Lọc dữ liệu nhạy cảm trên snapshot trước khi trả về client theo đúng vai trò đã xác thực (FR-19).
 */
export function sanitizeSnapshotForRole(
  snapshot: DatabaseSnapshot,
  role: RoleCode | null,
): DatabaseSnapshot {
  const maskedAccounts = snapshot.tbl_tai_khoan.map((tk) => ({
    ...tk,
    mat_khau_hash: '••••••••',
  }));

  if (role === 'Owner') {
    return {
      ...snapshot,
      tbl_tai_khoan: maskedAccounts,
    };
  }

  if (!role || role === 'GuestQR') {
    return {
      ...snapshot,
      tbl_tai_khoan: [],
      tbl_bang_luong: [],
      tbl_so_quy_dong_tien: [],
      tbl_nha_cung_cap: [],
      tbl_phieu_nhap_hang: [],
      tbl_chi_tiet_phieu_nhap: [],
      tbl_nguyen_lieu: snapshot.tbl_nguyen_lieu.map((nl) => ({
        ...nl,
        don_gia_nhap_bq: 0,
      })),
    };
  }

  return {
    ...snapshot,
    tbl_tai_khoan: role === 'Manager' ? maskedAccounts : [],
    tbl_so_quy_dong_tien: [],
    tbl_nha_cung_cap: [],
    tbl_phieu_nhap_hang: [],
    tbl_chi_tiet_phieu_nhap: [],
    tbl_nguyen_lieu: snapshot.tbl_nguyen_lieu.map((nl) => ({
      ...nl,
      don_gia_nhap_bq: 0,
    })),
  };
}

function isInflowType(loai: SoQuyDongTien['loai_thu_chi']): boolean {
  return loai === 'ThuHoaDon' || loai === 'ThuTienCoc';
}

function getLatestChronologicalBalance(entries: SoQuyDongTien[]): number {
  if (entries.length === 0) return 0;
  const sorted = [...entries].sort((a, b) => a.ngay_ghi_so.localeCompare(b.ngay_ghi_so));
  return Number(sorted[sorted.length - 1]?.so_du_quy_sau_gd ?? 0);
}

function getLatestChronologicalTimestamp(entries: SoQuyDongTien[]): string {
  if (entries.length === 0) return '';
  const sorted = [...entries].sort((a, b) => a.ngay_ghi_so.localeCompare(b.ngay_ghi_so));
  return sorted[sorted.length - 1]?.ngay_ghi_so ?? '';
}

function canAppendCashflowEntryFromRole(
  role: RoleCode | null,
  entry: SoQuyDongTien,
  serverCurrent: DatabaseSnapshot,
  clientSnapshot: DatabaseSnapshot,
  existingLedger: SoQuyDongTien[],
): boolean {
  if (!role || role === 'GuestQR') return false;
  const amount = Math.round(Number(entry.so_tien));
  if (!Number.isFinite(amount) || amount <= 0 || !entry.ma_giao_dich_quy) {
    return false;
  }

  if (entry.loai_thu_chi === 'ThuHoaDon' || entry.loai_thu_chi === 'ThuTienCoc') {
    return true;
  }

  // Cho phép hoàn tiền cọc đặt bàn hợp lệ từ Phục vụ / Quản lý (chứng từ phải khớp phiếu đặt vừa hủy)
  if (
    entry.loai_thu_chi === 'ChiVanHanhKhac' &&
    (role === 'Waitstaff' || role === 'Manager') &&
    entry.ma_chung_tu_goc
  ) {
    const serverRes = serverCurrent.tbl_phieu_dat_ban.find(
      (p) => p.ma_phieu_dat === entry.ma_chung_tu_goc,
    );
    const clientRes = clientSnapshot.tbl_phieu_dat_ban.find(
      (p) => p.ma_phieu_dat === entry.ma_chung_tu_goc,
    );
    const alreadyRefunded = existingLedger.some(
      (sq) =>
        sq.loai_thu_chi === 'ChiVanHanhKhac' && sq.ma_chung_tu_goc === entry.ma_chung_tu_goc,
    );
    if (
      serverRes &&
      serverRes.trang_thai_dat === 'DaNhan' &&
      clientRes?.trang_thai_dat === 'DaHuy' &&
      !alreadyRefunded &&
      amount === Math.round(Number(serverRes.tien_dat_coc) || 0)
    ) {
      return true;
    }
    return false;
  }

  // Cho phép bút toán ChiLuong từ HR khi khớp tổng thực lĩnh các phiếu lương vừa chốt mới
  if (entry.loai_thu_chi === 'ChiLuong' && role === 'HR' && entry.ma_chung_tu_goc) {
    const m = entry.ma_chung_tu_goc.match(/^BL-(\d{4}-\d{2})$/);
    if (!m) return false;
    const periodMonth = m[1];
    const serverPaidIds = new Set(
      serverCurrent.tbl_bang_luong
        .filter((b) => b.thang_nam === periodMonth && Boolean(b.ngay_chi_tra))
        .map((b) => b.ma_nhan_vien),
    );
    const newlyPaidRows = (clientSnapshot.tbl_bang_luong || []).filter(
      (b) =>
        b.thang_nam === periodMonth &&
        Boolean(b.ngay_chi_tra) &&
        !serverPaidIds.has(b.ma_nhan_vien),
    );
    const expectedTotal = newlyPaidRows.reduce(
      (sum, b) => sum + Math.round(Number(b.tong_luong_thuc_linh) || 0),
      0,
    );
    return newlyPaidRows.length > 0 && amount === expectedTotal;
  }

  return false;
}

/**
 * Gộp snapshot từ client vào trạng thái chuẩn trên server cho `POST /api/v1/sync`:
 * - Bảo vệ `tbl_tai_khoan` không bị client ghi đè.
 * - Với `Owner`: bảo vệ chống xóa trắng Sổ quỹ / NCC / Phiếu nhập / Giá vốn nếu client gửi bản snapshot bị thiếu.
 * - Với client phi-Chủ:
 *   + Giữ nguyên giá vốn `don_gia_nhap_bq` của `tbl_nguyen_lieu` (tránh KDS/QR ghi đè 0đ).
 *   + Giữ nguyên `tbl_so_quy_dong_tien` hiện có và nối thêm các bút toán hợp lệ
 *     (`ThuHoaDon`, `ThuTienCoc`, hoàn cọc đặt bàn đã đối chứng, hoặc `ChiLuong` chốt lương của HR).
 */
export function mergeClientSnapshotForSync(
  serverCurrent: DatabaseSnapshot,
  clientSnapshot: DatabaseSnapshot,
  role: RoleCode | null,
): DatabaseSnapshot {
  const serverCostByIngredient = new Map(
    serverCurrent.tbl_nguyen_lieu.map((nl) => [nl.ma_nguyen_lieu, nl.don_gia_nhap_bq]),
  );

  if (role === 'Owner') {
    const clientLedger = clientSnapshot.tbl_so_quy_dong_tien || [];
    const clientHasAllServerLedger = serverCurrent.tbl_so_quy_dong_tien.every((sq) =>
      clientLedger.some((c) => c.ma_giao_dich_quy === sq.ma_giao_dich_quy),
    );

    let safeOwnerLedger = clientLedger;
    if (!clientHasAllServerLedger && serverCurrent.tbl_so_quy_dong_tien.length > 0) {
      const existingIds = new Set(
        serverCurrent.tbl_so_quy_dong_tien.map((sq) => sq.ma_giao_dich_quy),
      );
      safeOwnerLedger = [...serverCurrent.tbl_so_quy_dong_tien];
      let bal = getLatestChronologicalBalance(safeOwnerLedger);
      let maxTs = getLatestChronologicalTimestamp(safeOwnerLedger);
      for (const item of clientLedger) {
        if (!existingIds.has(item.ma_giao_dich_quy) && Number(item.so_tien) > 0) {
          const amt = Math.round(Number(item.so_tien));
          bal += isInflowType(item.loai_thu_chi) ? amt : -amt;
          const safeTs = item.ngay_ghi_so < maxTs ? maxTs : item.ngay_ghi_so;
          maxTs = safeTs;
          safeOwnerLedger.push({
            ...item,
            ngay_ghi_so: safeTs,
            so_tien: amt,
            so_du_quy_sau_gd: bal,
          });
          existingIds.add(item.ma_giao_dich_quy);
        }
      }
    }

    const clientIngredients = clientSnapshot.tbl_nguyen_lieu || [];
    const allClientCostsZero =
      clientIngredients.length > 0 &&
      clientIngredients.every((nl) => Number(nl.don_gia_nhap_bq) === 0) &&
      serverCurrent.tbl_nguyen_lieu.some((nl) => Number(nl.don_gia_nhap_bq) > 0);
    const safeOwnerIngredients = allClientCostsZero
      ? clientIngredients.map((nl) => ({
          ...nl,
          don_gia_nhap_bq: serverCostByIngredient.get(nl.ma_nguyen_lieu) ?? nl.don_gia_nhap_bq,
        }))
      : clientIngredients;

    return {
      ...clientSnapshot,
      tbl_tai_khoan: serverCurrent.tbl_tai_khoan,
      tbl_so_quy_dong_tien: safeOwnerLedger,
      tbl_nguyen_lieu: safeOwnerIngredients,
      tbl_nha_cung_cap:
        (clientSnapshot.tbl_nha_cung_cap?.length ?? 0) === 0 &&
        serverCurrent.tbl_nha_cung_cap.length > 0
          ? serverCurrent.tbl_nha_cung_cap
          : clientSnapshot.tbl_nha_cung_cap,
      tbl_phieu_nhap_hang:
        (clientSnapshot.tbl_phieu_nhap_hang?.length ?? 0) === 0 &&
        serverCurrent.tbl_phieu_nhap_hang.length > 0
          ? serverCurrent.tbl_phieu_nhap_hang
          : clientSnapshot.tbl_phieu_nhap_hang,
      tbl_chi_tiet_phieu_nhap:
        (clientSnapshot.tbl_chi_tiet_phieu_nhap?.length ?? 0) === 0 &&
        serverCurrent.tbl_chi_tiet_phieu_nhap.length > 0
          ? serverCurrent.tbl_chi_tiet_phieu_nhap
          : clientSnapshot.tbl_chi_tiet_phieu_nhap,
    };
  }

  const preservedIngredients = clientSnapshot.tbl_nguyen_lieu.map((nl) => {
    const serverCost = serverCostByIngredient.get(nl.ma_nguyen_lieu);
    return serverCost !== undefined ? { ...nl, don_gia_nhap_bq: serverCost } : nl;
  });

  const existingLedgerIds = new Set(
    serverCurrent.tbl_so_quy_dong_tien.map((sq) => sq.ma_giao_dich_quy),
  );
  const mergedLedger = [...serverCurrent.tbl_so_quy_dong_tien];
  let runningBalance = getLatestChronologicalBalance(mergedLedger);
  let maxTimestamp = getLatestChronologicalTimestamp(mergedLedger);

  for (const candidate of clientSnapshot.tbl_so_quy_dong_tien || []) {
    if (
      !existingLedgerIds.has(candidate.ma_giao_dich_quy) &&
      canAppendCashflowEntryFromRole(role, candidate, serverCurrent, clientSnapshot, mergedLedger)
    ) {
      const amount = Math.round(Number(candidate.so_tien));
      runningBalance += isInflowType(candidate.loai_thu_chi) ? amount : -amount;
      const safeTimestamp =
        maxTimestamp && candidate.ngay_ghi_so < maxTimestamp ? maxTimestamp : candidate.ngay_ghi_so;
      maxTimestamp = safeTimestamp;
      mergedLedger.push({
        ...candidate,
        ngay_ghi_so: safeTimestamp,
        so_tien: amount,
        so_du_quy_sau_gd: runningBalance,
      });
      existingLedgerIds.add(candidate.ma_giao_dich_quy);
    }
  }

  const keepPayroll =
    Boolean(role) &&
    role !== 'GuestQR' &&
    Array.isArray(clientSnapshot.tbl_bang_luong) &&
    clientSnapshot.tbl_bang_luong.length > 0;

  return {
    ...clientSnapshot,
    tbl_tai_khoan: serverCurrent.tbl_tai_khoan,
    tbl_nguyen_lieu: preservedIngredients,
    tbl_so_quy_dong_tien: mergedLedger,
    tbl_nha_cung_cap: serverCurrent.tbl_nha_cung_cap,
    tbl_phieu_nhap_hang: serverCurrent.tbl_phieu_nhap_hang,
    tbl_chi_tiet_phieu_nhap: serverCurrent.tbl_chi_tiet_phieu_nhap,
    tbl_bang_luong: keepPayroll
      ? clientSnapshot.tbl_bang_luong
      : serverCurrent.tbl_bang_luong,
  };
}
