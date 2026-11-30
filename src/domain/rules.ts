import type {
  DatabaseSnapshot,
  LeaveThreeState,
  OrderItemStatus,
  RoleCode,
} from '@/types/database';
import { getLocalTodayIso } from './dateUtils';

/**
 * FR-11 & UC-03: Kiểm tra quyền hủy món (Chỉ cho phép hủy nếu Bếp chưa bấm 'DangCheBien').
 */
export function canCancelOrderItem(status: OrderItemStatus): { allowed: boolean; reason?: string } {
  if (status === 'ChoCheBien') {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: 'Món ăn đã được Bếp tiếp nhận chế biến hoặc đã hoàn thành, tuyệt đối không thể hủy!',
  };
}

/**
 * FR-02 & UC-09: Kiểm tra điều kiện bấm nút DELETE giải phóng bàn.
 */
export function canReleaseTableWithDeleteButton(
  snapshot: DatabaseSnapshot,
  maBan: string,
): { allowed: boolean; reason?: string } {
  const ban = snapshot.tbl_ban.find((b) => b.ma_ban === maBan);
  if (!ban) return { allowed: false, reason: 'Không tìm thấy mã bàn!' };
  if (ban.trang_thai_ban === 'Trong') {
    return { allowed: false, reason: 'Bàn đang ở trạng thái Bàn trống!' };
  }

  const activeOrder = snapshot.tbl_don_goi_mon.find(
    (o) => o.ma_ban === maBan && o.trang_thai_order !== 'DaGiaiPhong',
  );

  if (activeOrder) {
    const hoaDon = snapshot.tbl_hoa_don.find((h) => h.ma_order === activeOrder.ma_order);
    if (!hoaDon || hoaDon.trang_thai_tt !== 'DaThanhToan') {
      return {
        allowed: false,
        reason: 'Bàn chưa thanh toán hóa đơn hoàn tất, không thể bấm DELETE giải phóng bàn!',
      };
    }
  }

  return { allowed: true };
}

/**
 * FR-17 & FR-19: Kiểm tra quyền RBAC cho các thao tác nhạy cảm.
 */
export function verifyRbacPermission(
  role: RoleCode,
  action: 'VIEW_CASHFLOW' | 'MODIFY_INVOICE_ITEMS' | 'IMPORT_INVENTORY',
): { allowed: boolean; statusCode: 200 | 403; message?: string } {
  if (action === 'VIEW_CASHFLOW' || action === 'IMPORT_INVENTORY') {
    if (role !== 'Owner') {
      return {
        allowed: false,
        statusCode: 403,
        message: `[CHẶN BẢO MẬT 403 - FR-19] Vai trò '${role}' bị ẨN HOÀN TOÀN Doanh thu, Sổ quỹ dòng tiền, Lãi/Lỗ và Giá vốn nhập kho!`,
      };
    }
  }

  if (action === 'MODIFY_INVOICE_ITEMS') {
    if (role === 'Cashier') {
      return {
        allowed: false,
        statusCode: 403,
        message:
          '[CHẶN CHỐNG THẤT THOÁT 403 - FR-17] Giao diện Thu ngân bị khóa cứng ở chế độ Chỉ đọc (Read-only), cấm thêm/sửa/xóa món!',
      };
    }
  }

  return { allowed: true, statusCode: 200 };
}

/**
 * FR-21 & UC-11: Tự động phân loại trạng thái nghỉ phép (ĐÃ NGHỈ - ĐANG NGHỈ - SẮP NGHỈ) theo ngày tham chiếu.
 */
export function classifyLeaveThreeState(
  ngayNghi: string,
  referenceDate: string = getLocalTodayIso(),
): LeaveThreeState {
  if (ngayNghi < referenceDate) return 'DaNghi';
  if (ngayNghi === referenceDate) return 'DangNghi';
  return 'SapNghi';
}
