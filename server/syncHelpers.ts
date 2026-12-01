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

function canAppendCashflowEntryFromRole(role: RoleCode | null, entry: SoQuyDongTien): boolean {
  if (!role || role === 'GuestQR') return false;
  if (entry.loai_thu_chi !== 'ThuHoaDon' && entry.loai_thu_chi !== 'ThuTienCoc') {
    return false;
  }
  const amount = Number(entry.so_tien);
  return Number.isFinite(amount) && amount > 0 && Boolean(entry.ma_giao_dich_quy);
}

/**
 * Gộp snapshot từ client vào trạng thái chuẩn trên server cho `POST /api/v1/sync`:
 * - Bảo vệ `tbl_tai_khoan` không bị client ghi đè.
 * - Với client phi-Chủ:
 *   + Giữ nguyên giá vốn `don_gia_nhap_bq` của `tbl_nguyen_lieu` (tránh KDS/QR ghi đè 0đ).
 *   + Giữ nguyên `tbl_so_quy_dong_tien` hiện có và nối thêm các bút toán `ThuHoaDon` / `ThuTienCoc`
 *     mới phát sinh từ Thu ngân / Phục vụ / Quản lý với số dư tính nối tiếp chuẩn theo server.
 */
export function mergeClientSnapshotForSync(
  serverCurrent: DatabaseSnapshot,
  clientSnapshot: DatabaseSnapshot,
  role: RoleCode | null,
): DatabaseSnapshot {
  if (role === 'Owner') {
    return {
      ...clientSnapshot,
      tbl_tai_khoan: serverCurrent.tbl_tai_khoan,
    };
  }

  const serverCostByIngredient = new Map(
    serverCurrent.tbl_nguyen_lieu.map((nl) => [nl.ma_nguyen_lieu, nl.don_gia_nhap_bq]),
  );
  const preservedIngredients = clientSnapshot.tbl_nguyen_lieu.map((nl) => {
    const serverCost = serverCostByIngredient.get(nl.ma_nguyen_lieu);
    return serverCost !== undefined ? { ...nl, don_gia_nhap_bq: serverCost } : nl;
  });

  const existingLedgerIds = new Set(
    serverCurrent.tbl_so_quy_dong_tien.map((sq) => sq.ma_giao_dich_quy),
  );
  const mergedLedger = [...serverCurrent.tbl_so_quy_dong_tien];
  let runningBalance = Number(
    mergedLedger[mergedLedger.length - 1]?.so_du_quy_sau_gd ?? 0,
  );

  for (const candidate of clientSnapshot.tbl_so_quy_dong_tien || []) {
    if (
      !existingLedgerIds.has(candidate.ma_giao_dich_quy) &&
      canAppendCashflowEntryFromRole(role, candidate)
    ) {
      const amount = Number(candidate.so_tien);
      runningBalance += amount;
      mergedLedger.push({
        ...candidate,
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
