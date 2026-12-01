import type {
  Ban,
  ChiTietDonGoi,
  CuisineSchool,
  CustomerGroupType,
  DatabaseSnapshot,
  DonGoiMon,
  GuestRequestType,
  LeaveThreeState,
  MonAn,
  OrderItemStatus,
  RoleCode,
  TableStatus,
} from '@/types/database';

/** Sao chép sâu tương thích 100% Hermes (React Native) và Node. */
export function cloneSnapshot<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function toSqlTimestamp(date = new Date()): string {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

/** Trả về ngày theo lịch địa phương (YYYY-MM-DD), tránh lệch ngày 00:00–07:00 UTC+7. */
export function getLocalIsoDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Sinh mã định danh ngắn gọn bảo đảm không trùng trong tập mã hiện có. */
export function generateCompactId(prefix: string, existingIds: Set<string>, maxLen = 24): string {
  for (let attempt = 0; attempt < 32; attempt += 1) {
    const tail = Date.now().toString(36).slice(-5).toUpperCase();
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const candidate = `${prefix}${tail}${rand}`.slice(0, maxLen);
    if (!existingIds.has(candidate)) {
      existingIds.add(candidate);
      return candidate;
    }
  }
  let seq = existingIds.size + 1;
  while (existingIds.has(`${prefix}${seq}`.slice(0, maxLen))) {
    seq += 1;
  }
  const fallback = `${prefix}${seq}`.slice(0, maxLen);
  existingIds.add(fallback);
  return fallback;
}

export function formatVnd(amount: number): string {
  const safe = Math.round(Number(amount) || 0);
  return `${safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;
}

export function getTableStatusLabel(status: TableStatus): string {
  switch (status) {
    case 'Trong':
      return 'Bàn trống';
    case 'DaDat':
      return 'Đã đặt trước';
    case 'DangPhucVu':
      return 'Đang phục vụ';
    case 'ChoThanhToan':
      return 'Chờ thanh toán';
  }
}

export function getCustomerGroupLabel(group: CustomerGroupType): string {
  switch (group) {
    case 'VangLai':
      return 'Khách vãng lai';
    case 'Thuong':
      return 'Khách thường';
    case 'VIP':
      return 'Khách VIP';
    case 'Doan':
      return 'Khách đoàn';
  }
}

export function getCuisineSchoolLabel(school: CuisineSchool): string {
  switch (school) {
    case 'VietNam':
      return 'Việt Nam';
    case 'TrungHoa':
      return 'Trung Hoa';
    case 'NhatBan':
      return 'Nhật Bản';
    case 'HanQuoc':
      return 'Hàn Quốc';
    case 'ThaiLan':
      return 'Thái Lan';
  }
}

export function getOrderItemStatusLabel(status: OrderItemStatus): string {
  switch (status) {
    case 'ChoCheBien':
      return 'Chờ bếp';
    case 'DangCheBien':
      return 'Đang nấu';
    case 'HoanThanh':
      return 'Bếp xong (Ting)';
    case 'DaPhucVu':
      return 'Đã phục vụ';
    case 'DaHuy':
      return 'Đã hủy';
  }
}

export function getGuestRequestLabel(type: GuestRequestType): string {
  switch (type) {
    case 'GoiNuocLoc':
      return 'Gọi nước lọc';
    case 'GoiKhanLanh':
      return 'Gọi khăn lạnh';
    case 'YeuCauKiemBill':
      return 'Yêu cầu kiểm Bill';
    case 'GapPhucVu':
      return 'Gặp phục vụ';
  }
}

export function getRoleLabel(role: RoleCode): string {
  switch (role) {
    case 'Owner':
      return 'Chủ nhà hàng';
    case 'Manager':
      return 'Quản lý sảnh';
    case 'Waitstaff':
      return 'Nhân viên phục vụ';
    case 'Kitchen':
      return 'Nhân viên bếp KDS';
    case 'Cashier':
      return 'Nhân viên thu ngân';
    case 'HR':
      return 'Nhân sự (HR)';
    case 'GuestQR':
      return 'Khách hàng QR';
  }
}

/**
 * FR-15 & UC-05:
 * Chỉ các món có trạng thái IN ('HoanThanh', 'DaPhucVu') mới được nạp vào tổng tiền hóa đơn.
 */
export function calculateCompletedOrderBill(
  snapshot: DatabaseSnapshot,
  maOrder: string,
): {
  completedItemsCount: number;
  pendingItemsCount: number;
  tongTienMonHoanThanh: number;
  tienCocTru: number;
  tyLeGiamVip: number;
  tienGiamGia: number;
  tienThueVat: number;
  tongTienPhaiTra: number;
} {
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
    if (phieuDat) {
      tienCocTru = Number(phieuDat.tien_dat_coc || 0);
    }
  }

  let tyLeGiamVip = 0;
  if (order?.ma_khach_hang) {
    const kh = snapshot.tbl_khach_hang.find((k) => k.ma_khach_hang === order.ma_khach_hang);
    if (kh) {
      if (kh.hang_the === 'Diamond') tyLeGiamVip = 0.15;
      else if (kh.hang_the === 'Gold') tyLeGiamVip = 0.1;
      else if (kh.hang_the === 'Silver') tyLeGiamVip = 0.05;
    }
  }

  const tienGiamGia = Math.round(tongTienMonHoanThanh * tyLeGiamVip);
  const sauGiam = Math.max(0, tongTienMonHoanThanh - tienGiamGia);
  const tienThueVat = Math.round(sauGiam * 0.08);
  const tongTienPhaiTra = Math.max(0, sauGiam + tienThueVat - tienCocTru);

  return {
    completedItemsCount: completedItems.length,
    pendingItemsCount: pendingItems.length,
    tongTienMonHoanThanh,
    tienCocTru,
    tyLeGiamVip,
    tienGiamGia,
    tienThueVat,
    tongTienPhaiTra,
  };
}

/**
 * FR-11 & UC-03: Chỉ cho phép hủy món khi Bếp chưa bấm 'DangCheBien'.
 */
export function canCancelOrderItem(status: OrderItemStatus): { allowed: boolean; reason?: string } {
  if (status === 'ChoCheBien') {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: 'Món ăn đã được Bếp tiếp nhận chế biến hoặc đã hoàn thành, không thể hủy!',
  };
}

/**
 * FR-02 & UC-09: Chỉ mở nút DELETE giải phóng bàn khi bàn đã thanh toán xong hóa đơn.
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

  const effectiveTableId = ban.ma_ban_chinh || ban.ma_ban;
  const activeOrder = snapshot.tbl_don_goi_mon.find(
    (o) => o.ma_ban === effectiveTableId && o.trang_thai_order !== 'DaGiaiPhong',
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
 * Kiểm tra điều kiện Chốt Bill: phải có ít nhất 1 món hoàn thành và không còn món đang nấu dở trên KDS.
 */
export function canLockBillForOrder(
  snapshot: DatabaseSnapshot,
  maOrder: string,
): { allowed: boolean; reason?: string } {
  const order = snapshot.tbl_don_goi_mon.find((o) => o.ma_order === maOrder);
  if (!order || order.trang_thai_order !== 'DangPhucVu') {
    return { allowed: false, reason: 'Không tìm thấy phiên phục vụ đang mở để chốt Bill.' };
  }

  const items = snapshot.tbl_chi_tiet_don_goi.filter((i) => i.ma_order === maOrder);
  const cookingCount = items.filter((i) => i.trang_thai_mon === 'DangCheBien').length;
  if (cookingCount > 0) {
    return {
      allowed: false,
      reason: `Bếp đang chế biến ${cookingCount} món chưa hoàn thành, vui lòng chờ Bếp xong trước khi Chốt Bill!`,
    };
  }

  const completedCount = items.filter(
    (i) => i.trang_thai_mon === 'HoanThanh' || i.trang_thai_mon === 'DaPhucVu',
  ).length;
  if (completedCount === 0) {
    return {
      allowed: false,
      reason: 'Chưa có món ăn nào Bếp bấm Hoàn thành, chưa thể chốt Bill tính tiền!',
    };
  }

  return { allowed: true };
}

/** Kiểm tra có thể hủy phiếu đặt bàn trước (chỉ khi bàn đang ở trạng thái DaDat). */
export function canCancelTableReservation(
  snapshot: DatabaseSnapshot,
  maBan: string,
): { allowed: boolean; reason?: string } {
  const ban = snapshot.tbl_ban.find((b) => b.ma_ban === maBan);
  if (!ban) return { allowed: false, reason: 'Không tìm thấy mã bàn.' };
  if (ban.trang_thai_ban !== 'DaDat') {
    return { allowed: false, reason: 'Chỉ hủy được đặt trước khi bàn đang ở trạng thái Đã đặt.' };
  }
  return { allowed: true };
}

/**
 * Chỉ cho phép đóng phiên bàn vừa mở khi bàn chưa phát sinh bất kỳ món gọi nào (không bỏ qua chốt chặn FR-02).
 */
export function canReleaseEmptyTableSession(
  snapshot: DatabaseSnapshot,
  maBan: string,
): { allowed: boolean; reason?: string } {
  const ban = snapshot.tbl_ban.find((b) => b.ma_ban === maBan);
  if (!ban) return { allowed: false, reason: 'Không tìm thấy mã bàn.' };
  if (ban.ma_ban_chinh) {
    return { allowed: false, reason: 'Bàn đang là bàn phụ ghép nhóm, hãy dùng thao tác Tách bàn.' };
  }
  if (ban.trang_thai_ban !== 'DangPhucVu') {
    return { allowed: false, reason: 'Chỉ đóng nhanh được phiên bàn đang phục vụ chưa có món.' };
  }

  const order = snapshot.tbl_don_goi_mon.find(
    (o) => o.ma_ban === ban.ma_ban && o.trang_thai_order === 'DangPhucVu',
  );
  if (!order) {
    return { allowed: false, reason: 'Không tìm thấy đơn phục vụ đang mở.' };
  }

  const hasInvoice = snapshot.tbl_hoa_don.some(
    (h) => h.ma_order === order.ma_order && h.trang_thai_tt !== 'DaHuy',
  );
  if (hasInvoice) {
    return { allowed: false, reason: 'Bàn đã lập hóa đơn, cần thanh toán và dùng nút DELETE.' };
  }

  const activeItems = snapshot.tbl_chi_tiet_don_goi.filter(
    (i) => i.ma_order === order.ma_order && i.trang_thai_mon !== 'DaHuy',
  );
  if (activeItems.length > 0) {
    return {
      allowed: false,
      reason: 'Bàn đã gọi món, cần hoàn tất phục vụ & thanh toán trước khi giải phóng (FR-02).',
    };
  }

  return { allowed: true };
}

/** Chỉ Phục vụ, Quản lý sảnh và Chủ nhà hàng được điều phối mở/chuyển/ghép/tách/hủy/DELETE bàn. */
export function canManageFloorTables(role: RoleCode | undefined | null): boolean {
  return role === 'Waitstaff' || role === 'Manager' || role === 'Owner';
}

/** Chặn chuyển trạng thái KDS lặp hoặc nhảy cóc gây trừ kho BOM nhiều lần. */
export function canTransitionKdsStatus(
  currentStatus: OrderItemStatus,
  nextStatus: 'DangCheBien' | 'HoanThanh',
): boolean {
  if (nextStatus === 'DangCheBien') {
    return currentStatus === 'ChoCheBien';
  }
  return currentStatus === 'DangCheBien';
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
        message: `[CHẶN BẢO MẬT 403 - FR-19] Vai trò '${role}' bị ẨN HOÀN TOÀN Doanh thu, Sổ quỹ dòng tiền và Nhập kho!`,
      };
    }
  }

  if (action === 'MODIFY_INVOICE_ITEMS') {
    if (role === 'Cashier') {
      return {
        allowed: false,
        statusCode: 403,
        message: '[CHẶN CHỐNG THẤT THOÁT 403 - FR-17] Quầy Thu ngân ở chế độ CHỈ ĐỌC (Read-only), cấm sửa món!',
      };
    }
  }

  return { allowed: true, statusCode: 200 };
}

/**
 * FR-21: Phân loại 3 trạng thái nghỉ phép ĐÃ NGHỈ - ĐANG NGHỈ - SẮP NGHỈ.
 */
export function classifyLeaveThreeState(ngayNghi: string, referenceDate?: string): LeaveThreeState {
  const ref = referenceDate ?? getLocalIsoDate();
  if (ngayNghi < ref) return 'DaNghi';
  if (ngayNghi === ref) return 'DangNghi';
  return 'SapNghi';
}

export function validateNewPassword(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string,
): string | null {
  if (!currentPassword) return 'Vui lòng nhập mật khẩu hiện tại.';
  if (newPassword.length < 6) return 'Mật khẩu mới phải có tối thiểu 6 ký tự.';
  if (newPassword.length > 64) return 'Mật khẩu mới không vượt quá 64 ký tự.';
  if (newPassword === currentPassword) return 'Mật khẩu mới phải khác mật khẩu hiện tại.';
  if (newPassword !== confirmPassword) return 'Xác nhận mật khẩu mới chưa khớp.';
  return null;
}

export interface KdsQueueTicket {
  item: ChiTietDonGoi;
  order: DonGoiMon;
  table: Ban | undefined;
  dish: MonAn | undefined;
  isVip: boolean;
  elapsedMinutes: number;
  standardMinutes: number;
  isOverdue: boolean;
}

function parseSqlTimestampMs(sqlTime: string): number | null {
  if (!sqlTime) return null;
  const iso = sqlTime.includes('T') ? sqlTime : `${sqlTime.replace(' ', 'T')}Z`;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * MOD-M05: Sắp xếp hàng đợi Bếp KDS theo thứ tự ưu tiên VIP Flag lên đầu, tiếp theo FIFO theo thời gian gọi.
 */
export function getKdsSortedQueue(snapshot: DatabaseSnapshot, nowMs = Date.now()): KdsQueueTicket[] {
  const orderMap = new Map(snapshot.tbl_don_goi_mon.map((o) => [o.ma_order, o]));
  const tableMap = new Map(snapshot.tbl_ban.map((b) => [b.ma_ban, b]));
  const dishMap = new Map(snapshot.tbl_mon_an.map((m) => [m.ma_mon_an, m]));

  const tickets: KdsQueueTicket[] = [];

  for (const item of snapshot.tbl_chi_tiet_don_goi) {
    if (item.trang_thai_mon !== 'ChoCheBien' && item.trang_thai_mon !== 'DangCheBien') {
      continue;
    }
    const order = orderMap.get(item.ma_order);
    if (!order || order.trang_thai_order !== 'DangPhucVu') {
      continue;
    }

    const table = tableMap.get(order.ma_ban);
    const dish = dishMap.get(item.ma_mon_an);
    const orderedMs = parseSqlTimestampMs(item.thoi_gian_goi);
    const elapsedMinutes = orderedMs ? Math.max(0, Math.floor((nowMs - orderedMs) / 60000)) : 0;
    const standardMinutes = dish?.thoi_gian_nau_tb ?? 15;

    tickets.push({
      item,
      order,
      table,
      dish,
      isVip: Boolean(order.vip_flag),
      elapsedMinutes,
      standardMinutes,
      isOverdue: elapsedMinutes > standardMinutes,
    });
  }

  return tickets.sort((a, b) => {
    if (a.isVip !== b.isVip) return a.isVip ? -1 : 1;
    if (a.item.trang_thai_mon !== b.item.trang_thai_mon) {
      return a.item.trang_thai_mon === 'DangCheBien' ? -1 : 1;
    }
    return a.item.thoi_gian_goi.localeCompare(b.item.thoi_gian_goi);
  });
}

export type StaffLandingRoute =
  | '/(staff)/floor'
  | '/(staff)/kds'
  | '/(staff)/cashier'
  | '/(staff)/hr'
  | '/(staff)/owner';

/** Xác định màn hình mặc định sau đăng nhập theo đúng vai trò RBAC. */
export function getDefaultStaffRouteForRole(role: RoleCode | undefined | null): StaffLandingRoute {
  switch (role) {
    case 'Kitchen':
      return '/(staff)/kds';
    case 'Cashier':
      return '/(staff)/cashier';
    case 'HR':
      return '/(staff)/hr';
    case 'Owner':
      return '/(staff)/owner';
    default:
      return '/(staff)/floor';
  }
}

export interface StaffTabVisibility {
  floor: boolean;
  kds: boolean;
  cashier: boolean;
  hr: boolean;
  owner: boolean;
}

/**
 * Ma trận hiển thị Bottom Tabs động theo RBAC (tối đa 5 tab / vai trò).
 * FR-19: Tab `owner` CHỈ mở duy nhất cho `Owner`, ẩn tuyệt đối với `Manager` và các vai trò khác.
 */
export function getVisibleStaffTabsForRole(role: RoleCode | undefined | null): StaffTabVisibility {
  return {
    floor: role === 'Waitstaff' || role === 'Manager' || role === 'Owner' || role === 'Cashier',
    kds: role === 'Kitchen' || role === 'Waitstaff' || role === 'Manager',
    cashier: role === 'Cashier' || role === 'Manager' || role === 'Owner',
    hr:
      role === 'HR' ||
      role === 'Manager' ||
      role === 'Owner' ||
      role === 'Waitstaff' ||
      role === 'Kitchen' ||
      role === 'Cashier',
    owner: role === 'Owner',
  };
}

/** Alias khớp Web floorHelpers.ts: Phục vụ, Quản lý sảnh và Chủ nhà hàng được thao tác sảnh. */
export function canOperateFloorRole(role: RoleCode | undefined | null): boolean {
  return canManageFloorTables(role);
}

/** Vai trò được phép cập nhật trạng thái món trên Bếp KDS hoặc bật/tắt Còn món/Hết món. */
export function canOperateKdsRole(role: RoleCode | undefined | null): boolean {
  return role === 'Kitchen' || role === 'Waitstaff' || role === 'Manager' || role === 'Owner';
}

/**
 * Ràng buộc chuyển trạng thái món KDS một chiều (hỗ trợ cả ChoCheBien -> HoanThanh).
 */
export function canTransitionKdsDishStatus(
  current: OrderItemStatus,
  next: 'DangCheBien' | 'HoanThanh',
): boolean {
  if (next === 'DangCheBien') {
    return current === 'ChoCheBien';
  }
  return current === 'ChoCheBien' || current === 'DangCheBien';
}

function pad2(num: number): string {
  return String(num).padStart(2, '0');
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(year, month - 1, day);
  return dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day;
}

/**
 * Chuẩn hóa thời gian hẹn đến bàn đặt trước thành chuỗi MySQL `DATETIME` hợp lệ (`YYYY-MM-DD HH:MM:SS`).
 * Hỗ trợ `19:00`, `19:00 hôm nay`, `DD/MM/YYYY HH:MM`, `YYYY-MM-DD HH:MM(:SS)` hoặc ISO 8601.
 */
export function normalizeSqlDateTimeInput(
  rawInput: string,
  baseDate = new Date(),
): { ok: true; value: string } | { ok: false; message: string } {
  const cleaned = rawInput.trim();
  if (!cleaned) {
    return {
      ok: false,
      message: 'Vui lòng nhập giờ khách đến (vd: 19:00 hoặc 2026-12-01 19:00).',
    };
  }

  const timeOnlyMatch = cleaned.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*h[oô]m\s*nay)?$/i);
  if (timeOnlyMatch) {
    const hour = Number(timeOnlyMatch[1]);
    const minute = Number(timeOnlyMatch[2]);
    const second = Number(timeOnlyMatch[3] ?? '0');
    if (hour > 23 || minute > 59 || second > 59) {
      return {
        ok: false,
        message: 'Giờ hẹn không hợp lệ (giờ từ 00–23, phút từ 00–59).',
      };
    }
    const y = baseDate.getFullYear();
    const m = pad2(baseDate.getMonth() + 1);
    const d = pad2(baseDate.getDate());
    return { ok: true, value: `${y}-${m}-${d} ${pad2(hour)}:${pad2(minute)}:${pad2(second)}` };
  }

  const ymdMatch = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    const hour = Number(ymdMatch[4]);
    const minute = Number(ymdMatch[5]);
    const second = Number(ymdMatch[6] ?? '0');
    if (!isValidCalendarDate(year, month, day) || hour > 23 || minute > 59 || second > 59) {
      return {
        ok: false,
        message: 'Ngày giờ hẹn không hợp lệ (kiểm tra lại ngày/tháng hoặc giờ 00–23).',
      };
    }
    return {
      ok: true,
      value: `${year}-${pad2(month)}-${pad2(day)} ${pad2(hour)}:${pad2(minute)}:${pad2(second)}`,
    };
  }

  const dmyMatch = cleaned.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    const hour = Number(dmyMatch[4]);
    const minute = Number(dmyMatch[5]);
    const second = Number(dmyMatch[6] ?? '0');
    if (!isValidCalendarDate(year, month, day) || hour > 23 || minute > 59 || second > 59) {
      return {
        ok: false,
        message: 'Ngày giờ hẹn định dạng DD/MM/YYYY HH:mm không hợp lệ.',
      };
    }
    return {
      ok: true,
      value: `${year}-${pad2(month)}-${pad2(day)} ${pad2(hour)}:${pad2(minute)}:${pad2(second)}`,
    };
  }

  return {
    ok: false,
    message: 'Thời gian đến chưa đúng định dạng (vd: 19:00 hoặc 2026-12-01 19:00).',
  };
}

let entityIdCounter = 0;

/**
 * Sinh mã khóa chính chống trùng lặp ngay cả trong vòng lặp cùng 1ms,
 * đồng thời giữ đúng giới hạn VARCHAR của MySQL (`schema_27_tables.sql`).
 */
export function generateEntityId(prefix: string, maxLength = 30): string {
  entityIdCounter = (entityIdCounter + 1) % 1296;
  const cleanPrefix = prefix.replace(/[^A-Za-z0-9_-]/g, '') || 'ID';
  const tsPart = Date.now().toString(36).toUpperCase().slice(-5);
  const seqPart = entityIdCounter.toString(36).toUpperCase().padStart(2, '0');
  const rndPart = Math.floor(Math.random() * 1296)
    .toString(36)
    .toUpperCase()
    .padStart(2, '0');
  const suffix = `-${tsPart}${seqPart}${rndPart}`;
  const headBudget = Math.max(1, maxLength - suffix.length);
  return `${cleanPrefix.slice(0, headBudget)}${suffix}`;
}

/**
 * Lọc bỏ bảng tài chính / giá vốn / bảng lương trên client theo RBAC (FR-19)
 * khi nhận broadcast Socket.IO hoặc xóa sạch phiên Owner lúc đăng xuất offline.
 */
export function sanitizeSnapshotForClient(
  snapshot: DatabaseSnapshot,
  role: RoleCode | null | undefined,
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
