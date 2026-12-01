import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Award,
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  ReceiptText,
  Search,
  ShoppingBag,
  UtensilsCrossed,
} from 'lucide-react-native';
import type { CuisineSchool, GuestRequestType, MonAn } from '@/types/database';
import {
  calculateCompletedOrderBill,
  formatVnd,
  getGuestRequestLabel,
  getOrderItemStatusLabel,
  getTableStatusLabel,
} from '@/domain/businessRules';
import { lookupGuestMemberByPhone, type GuestMemberProfile } from '@/domain/memberLookup';
import { parseTableOriginNote } from '@/domain/tableOriginTag';
import { confirmActionDialog } from '@/services/confirmDialog';
import { safeDecodeRouteParam } from '@/services/navigation';
import { useMobileStore } from '@/store/useMobileStore';
import { colors, fonts, radius, shadows, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DishCard } from '@/components/domain/DishCard';
import { CartSheetModal, type CartDraftItem } from '@/components/domain/CartSheetModal';
import { GuestSupportModal } from '@/components/domain/GuestSupportModal';

type GuestTab = 'menu' | 'tracker' | 'member';

const CUISINE_FILTERS: { id: 'ALL' | CuisineSchool; label: string }[] = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'VietNam', label: 'Việt Nam' },
  { id: 'TrungHoa', label: 'Trung Hoa' },
  { id: 'NhatBan', label: 'Nhật Bản' },
  { id: 'HanQuoc', label: 'Hàn Quốc' },
  { id: 'ThaiLan', label: 'Thái Lan' },
];

/**
 * CỔNG KHÁCH HÀNG MOBILE QR ĐỘC LẬP TẠI BÀN (MOD-M02 / FR-04):
 * - Khóa cứng giao diện theo đúng mã bàn `tableId`.
 * - Ẩn hoàn toàn mọi liên kết / nút đăng nhập nội bộ của nhân viên & quản lý.
 */
export default function GuestQrTableScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const bottomSafe = Math.max(insets.bottom, spacing[4]);
  const params = useLocalSearchParams<{ tableId: string }>();
  const tableId = safeDecodeRouteParam(params.tableId);

  const snapshot = useMobileStore((s) => s.snapshot);
  const hasLoadedSnapshot = useMobileStore((s) => s.hasLoadedSnapshot);
  const refreshStateFromServer = useMobileStore((s) => s.refreshStateFromServer);
  const submitOrderItems = useMobileStore((s) => s.submitOrderItems);
  const linkMemberToTableOrder = useMobileStore((s) => s.linkMemberToTableOrder);
  const sendGuestQrSupportRequest = useMobileStore((s) => s.sendGuestQrSupportRequest);
  const setQrLockedTableId = useMobileStore((s) => s.setQrLockedTableId);

  const [activeTab, setActiveTab] = useState<GuestTab>('menu');
  const [selectedCuisine, setSelectedCuisine] = useState<'ALL' | CuisineSchool>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<CartDraftItem[]>([]);
  const [cartVisible, setCartVisible] = useState(false);
  const [supportVisible, setSupportVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Tra cứu thẻ thành viên bằng SĐT (không cần mật khẩu)
  const [phoneInput, setPhoneInput] = useState('');
  const [memberResult, setMemberResult] = useState<GuestMemberProfile | null>(null);
  const [memberError, setMemberError] = useState<string | null>(null);

  useEffect(() => {
    setCart([]);
    setCartVisible(false);
    setSupportVisible(false);
    setPhoneInput('');
    setMemberResult(null);
    setMemberError(null);
  }, [tableId]);

  const table = snapshot.tbl_ban.find((b) => b.ma_ban === tableId);
  const effectiveTableId = table?.ma_ban_chinh || table?.ma_ban || tableId;
  const activeOrder = snapshot.tbl_don_goi_mon.find(
    (o) => o.ma_ban === effectiveTableId && o.trang_thai_order !== 'DaGiaiPhong',
  );

  const linkedCustomer = activeOrder?.ma_khach_hang
    ? snapshot.tbl_khach_hang.find((k) => k.ma_khach_hang === activeOrder.ma_khach_hang)
    : undefined;

  const canOrder = activeOrder?.trang_thai_order === 'DangPhucVu';

  const categorySchoolMap = useMemo(() => {
    const map = new Map<string, CuisineSchool>();
    snapshot.tbl_danh_muc_mon.forEach((dm) => map.set(dm.ma_danh_muc, dm.truong_phai_am_thuc));
    return map;
  }, [snapshot.tbl_danh_muc_mon]);

  const filteredDishes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshot.tbl_mon_an.filter((dish) => {
      if (dish.trang_thai_mon === 'TamNgung') return false;
      if (selectedCuisine !== 'ALL') {
        const school = categorySchoolMap.get(dish.ma_danh_muc);
        if (school !== selectedCuisine) return false;
      }
      if (q && !dish.ten_mon_an.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [snapshot.tbl_mon_an, selectedCuisine, searchQuery, categorySchoolMap]);

  const orderItems = useMemo(() => {
    if (!activeOrder) return [];
    return snapshot.tbl_chi_tiet_don_goi
      .filter((i) => i.ma_order === activeOrder.ma_order && i.trang_thai_mon !== 'DaHuy')
      .sort((a, b) => b.thoi_gian_goi.localeCompare(a.thoi_gian_goi));
  }, [snapshot.tbl_chi_tiet_don_goi, activeOrder]);

  const billCalc = useMemo(() => {
    if (!activeOrder) return null;
    return calculateCompletedOrderBill(snapshot, activeOrder.ma_order);
  }, [snapshot, activeOrder]);

  const tableRequests = useMemo(
    () => snapshot.tbl_yeu_cau_khach_hang.filter((r) => r.ma_ban === tableId),
    [snapshot.tbl_yeu_cau_khach_hang, tableId],
  );

  const dishMap = useMemo(
    () => new Map(snapshot.tbl_mon_an.map((m) => [m.ma_mon_an, m])),
    [snapshot.tbl_mon_an],
  );

  const cartTotalQty = cart.reduce((sum, c) => sum + c.so_luong, 0);
  const cartTotalAmount = cart.reduce((sum, c) => sum + c.dish.don_gia * c.so_luong, 0);

  const handleAddToCart = (dish: MonAn) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.dish.ma_mon_an === dish.ma_mon_an);
      if (existing) {
        return prev.map((c) =>
          c.dish.ma_mon_an === dish.ma_mon_an ? { ...c, so_luong: c.so_luong + 1 } : c,
        );
      }
      return [
        ...prev,
        {
          dish,
          so_luong: 1,
          muc_do_cay_yc: dish.muc_do_cay,
          ghi_chu_mon: '',
        },
      ];
    });
  };

  const handleUpdateQty = (maMonAn: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.dish.ma_mon_an === maMonAn ? { ...c, so_luong: c.so_luong + delta } : c,
        )
        .filter((c) => c.so_luong > 0),
    );
  };

  const handleSubmitCart = () => {
    if (cart.length === 0) return;
    const ok = submitOrderItems({
      ma_ban: tableId,
      nguon_goi: 'MobileQR',
      items: cart.map((c) => ({
        ma_mon_an: c.dish.ma_mon_an,
        so_luong: c.so_luong,
        muc_do_cay_yc: c.muc_do_cay_yc,
        ghi_chu_mon: c.ghi_chu_mon,
      })),
    });
    if (ok) {
      setCart([]);
      setCartVisible(false);
      setActiveTab('tracker');
    }
  };

  const handleLookupPhone = () => {
    setMemberError(null);
    const res = lookupGuestMemberByPhone(snapshot, phoneInput);
    if (!res.ok) {
      setMemberResult(null);
      setMemberError(res.message);
      return;
    }
    setMemberResult(res.member);
  };

  const handleExitQrTable = () => {
    confirmActionDialog({
      title: 'Đổi bàn quét QR?',
      message: 'Bạn sẽ quay lại màn hình quét mã QR bàn mới.',
      cancelLabel: 'Ở lại bàn này',
      confirmLabel: 'Quét bàn khác',
      onConfirm: () => {
        setQrLockedTableId(null);
        router.replace('/(qr)/scan');
      },
    });
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshStateFromServer(true);
    setRefreshing(false);
  };

  if (hasLoadedSnapshot && !table) {
    return (
      <View style={styles.screen}>
        <EmptyState
          icon={<UtensilsCrossed size={26} color={colors.primary} />}
          title="Không tìm thấy mã bàn hợp lệ"
          description={`Mã bàn "${tableId || 'trống'}" không tồn tại trong hệ thống nhà hàng. Vui lòng quét lại mã QR đặt trên bàn ăn.`}
          actionLabel="Quay lại quét QR bàn"
          onAction={() => {
            setQrLockedTableId(null);
            router.replace('/(qr)/scan');
          }}
        />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {/* Header cô lập theo bàn — TUYỆT ĐỐI không có nút đăng nhập nhân viên */}
      <View style={styles.topHeader}>
        <View style={styles.topRow}>
          <View style={styles.tableTitleWrap}>
            <Text style={typography.caption}>ATELIER D&apos;ASIE · GỌI MÓN TẠI BÀN</Text>
            <Text style={typography.h1} numberOfLines={1}>
              {table?.ten_ban ?? `Bàn ${tableId}`}
            </Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => setSupportVisible(true)}
              style={styles.supportPill}
              accessibilityRole="button"
              accessibilityLabel="Gọi phục vụ hỗ trợ"
            >
              <BellRing size={16} color={colors.white} />
              <Text style={[typography.captionBold, { color: colors.white }]}>Hỗ trợ</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.statusRow}>
          <StatusBadge
            label={table ? getTableStatusLabel(table.trang_thai_ban) : tableId}
            tone={
              table?.trang_thai_ban === 'DangPhucVu'
                ? 'serving'
                : table?.trang_thai_ban === 'ChoThanhToan'
                  ? 'billing'
                  : 'empty'
            }
          />
          {linkedCustomer ? (
            <StatusBadge
              label={`${linkedCustomer.ho_ten} · ${linkedCustomer.hang_the}`}
              tone="gold"
            />
          ) : null}
          <Pressable onPress={handleExitQrTable} style={styles.switchTableLink}>
            <Text style={[typography.captionBold, { color: colors.inkMuted }]}>Đổi mã bàn</Text>
          </Pressable>
        </View>

        {/* Thanh phân tab dành riêng cho thực khách */}
        <View style={styles.segmentRow}>
          {(
            [
              { id: 'menu', label: 'Thực đơn' },
              { id: 'tracker', label: `Đã gọi (${orderItems.length})` },
              { id: 'member', label: 'Thành viên' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setActiveTab(tab.id)}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              >
                <Text style={[typography.captionBold, active && { color: colors.white }]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView
        style={styles.body}
        contentContainerStyle={[styles.bodyContent, { paddingBottom: bottomSafe + 94 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
        {!canOrder ? (
          <AppCard accentColor={colors.stBooked} warm style={styles.noticeCard}>
            <Text style={typography.smallBold}>
              {activeOrder?.trang_thai_order === 'ChoThanhToan'
                ? 'Bàn đã chốt Bill chờ thanh toán'
                : 'Bàn chưa được nhân viên mở phiên phục vụ'}
            </Text>
            <Text style={typography.small}>
              {activeOrder?.trang_thai_order === 'ChoThanhToan'
                ? 'Bạn có thể xem lại danh sách món và bảng tạm tính ở tab "Đã gọi", hoặc bấm Hỗ trợ nếu cần gặp phục vụ.'
                : 'Bạn vẫn xem được thực đơn ngay lúc này. Bấm nút bên dưới để gọi phục vụ mở bàn ngay.'}
            </Text>
            {!activeOrder ? (
              <AppButton
                label="Gọi phục vụ mở bàn ngay"
                variant="gold"
                compact
                onPress={() =>
                  sendGuestQrSupportRequest(
                    tableId,
                    'GapPhucVu',
                    `Khách tại ${table?.ten_ban ?? tableId} vừa quét QR và cần mở bàn`,
                  )
                }
              />
            ) : null}
          </AppCard>
        ) : null}

        {activeTab === 'menu' ? (
          <View style={styles.section}>
            <View style={styles.searchBox}>
              <Search size={18} color={colors.inkMuted} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Tìm món Việt, Dimsum, Sashimi, Lẩu..."
                placeholderTextColor={colors.inkFaint}
                style={styles.searchInput}
              />
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.cuisineRow}
            >
              {CUISINE_FILTERS.map((c) => {
                const active = selectedCuisine === c.id;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => setSelectedCuisine(c.id)}
                    style={[styles.cuisineChip, active && styles.cuisineChipActive]}
                  >
                    <Text style={[typography.captionBold, active && { color: colors.white }]}>
                      {c.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {filteredDishes.length === 0 ? (
              <EmptyState
                icon={<UtensilsCrossed size={24} color={colors.inkMuted} />}
                title="Không tìm thấy món phù hợp"
                description="Thử chọn trường phái ẩm thực khác hoặc xóa từ khóa tìm kiếm."
                actionLabel="Xem toàn bộ thực đơn"
                onAction={() => {
                  setSelectedCuisine('ALL');
                  setSearchQuery('');
                }}
              />
            ) : (
              <View style={styles.dishList}>
                {filteredDishes.map((dish) => {
                  const inCart = cart.find((c) => c.dish.ma_mon_an === dish.ma_mon_an);
                  return (
                    <DishCard
                      key={dish.ma_mon_an}
                      dish={dish}
                      quantityInCart={inCart?.so_luong ?? 0}
                      disabled={!canOrder}
                      onAdd={() => handleAddToCart(dish)}
                      onDecrement={() => handleUpdateQty(dish.ma_mon_an, -1)}
                    />
                  );
                })}
              </View>
            )}
          </View>
        ) : null}

        {activeTab === 'tracker' ? (
          <View style={styles.section}>
            {billCalc ? (
              <AppCard accentColor={colors.gold} style={styles.billCard}>
                <View style={styles.rowBetween}>
                  <View style={styles.inlineRow}>
                    <ReceiptText size={18} color={colors.gold} />
                    <Text style={typography.h3}>Tạm tính món đã hoàn thành</Text>
                  </View>
                  <StatusBadge
                    label={`${billCalc.completedItemsCount} xong / ${billCalc.pendingItemsCount} đang làm`}
                    tone="info"
                  />
                </View>

                <View style={styles.billLines}>
                  <View style={styles.rowBetween}>
                    <Text style={typography.small}>Tiền món đã lên bếp xong</Text>
                    <Text style={typography.tabular}>{formatVnd(billCalc.tongTienMonHoanThanh)}</Text>
                  </View>
                  {billCalc.tienGiamGia > 0 ? (
                    <View style={styles.rowBetween}>
                      <Text style={[typography.small, { color: colors.stEmptyInk }]}>
                        Ưu đãi VIP ({Math.round(billCalc.tyLeGiamVip * 100)}%)
                      </Text>
                      <Text style={[typography.tabular, { color: colors.stEmptyInk }]}>
                        -{formatVnd(billCalc.tienGiamGia)}
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.rowBetween}>
                    <Text style={typography.small}>Thuế GTGT (VAT 8%)</Text>
                    <Text style={typography.tabular}>{formatVnd(billCalc.tienThueVat)}</Text>
                  </View>
                  {billCalc.tienCocTru > 0 ? (
                    <View style={styles.rowBetween}>
                      <Text style={[typography.small, { color: colors.stEmptyInk }]}>
                        Trừ tiền đặt cọc
                      </Text>
                      <Text style={[typography.tabular, { color: colors.stEmptyInk }]}>
                        -{formatVnd(billCalc.tienCocTru)}
                      </Text>
                    </View>
                  ) : null}
                  <View style={[styles.rowBetween, styles.totalDivider]}>
                    <Text style={typography.bodyMedium}>Tổng tạm tính</Text>
                    <Text style={[typography.metric, { color: colors.primary }]}>
                      {formatVnd(billCalc.tongTienPhaiTra)}
                    </Text>
                  </View>
                </View>
              </AppCard>
            ) : null}

            {orderItems.length === 0 ? (
              <EmptyState
                icon={<ChefHat size={24} color={colors.inkMuted} />}
                title="Chưa có món nào được gọi"
                description="Chọn món ở tab Thực đơn để đẩy trực tiếp xuống màn hình Bếp KDS."
                actionLabel="Mở Thực đơn"
                onAction={() => setActiveTab('menu')}
              />
            ) : (
              orderItems.map((item) => {
                const dish = dishMap.get(item.ma_mon_an);
                const parsedNote = parseTableOriginNote(item.ghi_chu_mon);
                const tone =
                  item.trang_thai_mon === 'DaPhucVu'
                    ? 'empty'
                    : item.trang_thai_mon === 'HoanThanh'
                      ? 'gold'
                      : item.trang_thai_mon === 'DangCheBien'
                        ? 'billing'
                        : 'info';
                return (
                  <AppCard key={item.ma_chi_tiet_order} style={styles.trackItem}>
                    <View style={styles.rowBetween}>
                      <Text style={[typography.smallBold, { flex: 1 }]}>
                        {dish?.ten_mon_an ?? item.ma_mon_an} ×{item.so_luong}
                      </Text>
                      <StatusBadge label={getOrderItemStatusLabel(item.trang_thai_mon)} tone={tone} />
                    </View>
                    <View style={styles.rowBetween}>
                      <Text style={typography.caption}>
                        Lượt #{item.lan_goi} · Cay cấp {item.muc_do_cay_yc} ·{' '}
                        {item.thoi_gian_goi.slice(11, 16)}
                      </Text>
                      <Text style={typography.tabular}>
                        {formatVnd(item.don_gia_thoi_diem * item.so_luong)}
                      </Text>
                    </View>
                    {parsedNote.cleanNote ? (
                      <Text style={typography.caption}>Ghi chú: {parsedNote.cleanNote}</Text>
                    ) : null}
                  </AppCard>
                );
              })
            )}
          </View>
        ) : null}

        {activeTab === 'member' ? (
          <View style={styles.section}>
            <AppCard accentColor={colors.gold} style={styles.memberCard}>
              <View style={styles.inlineRow}>
                <Award size={20} color={colors.gold} />
                <Text style={typography.h3}>Tra cứu thẻ thành viên & VIP</Text>
              </View>
              <Text style={typography.small}>
                Nhập số điện thoại đã đăng ký để tự động áp dụng chiết khấu hạng thẻ (Silver 5%,
                Gold 10%, Diamond 15%) và ưu tiên bếp VIP.
              </Text>
              <View style={styles.phoneRow}>
                <TextInput
                  value={phoneInput}
                  onChangeText={setPhoneInput}
                  placeholder="Nhập SĐT (vd: 0905123456)"
                  placeholderTextColor={colors.inkFaint}
                  keyboardType="phone-pad"
                  style={styles.phoneInput}
                />
                <AppButton label="Tra cứu" compact onPress={handleLookupPhone} />
              </View>

              {memberError ? (
                <Text style={[typography.caption, { color: colors.stServingInk }]}>
                  {memberError}
                </Text>
              ) : null}

              {memberResult ? (
                <View style={styles.memberBox}>
                  <View style={styles.rowBetween}>
                    <Text style={typography.smallBold}>{memberResult.ho_ten}</Text>
                    <StatusBadge
                      label={`Hạng ${memberResult.hang_the} (-${memberResult.discountPercent}%)`}
                      tone="gold"
                    />
                  </View>
                  <Text style={typography.caption}>
                    Điểm tích lũy: {memberResult.diem_tich_luy} điểm
                    {memberResult.companyName ? ` · ${memberResult.companyName}` : ''}
                  </Text>
                  <AppButton
                    label="Áp dụng thẻ này cho bàn hiện tại"
                    variant="gold"
                    compact
                    disabled={!canOrder}
                    onPress={() => linkMemberToTableOrder(tableId, memberResult.ma_khach_hang)}
                    fullWidth
                  />
                </View>
              ) : null}
            </AppCard>

            <AppCard warm style={styles.memberCard}>
              <View style={styles.rowBetween}>
                <Text style={typography.h3}>Yêu cầu hỗ trợ đã gửi</Text>
                <AppButton
                  label="Gọi hỗ trợ mới"
                  variant="secondary"
                  compact
                  onPress={() => setSupportVisible(true)}
                />
              </View>
              {tableRequests.length === 0 ? (
                <Text style={typography.caption}>
                  Chưa có yêu cầu hỗ trợ nào từ bàn này. Bấm &quot;Hỗ trợ&quot; ở góc trên bất cứ
                  lúc nào.
                </Text>
              ) : (
                tableRequests.slice(0, 5).map((req) => (
                  <View key={req.ma_yeu_cau} style={styles.reqRow}>
                    <View style={styles.inlineRow}>
                      {req.trang_thai_xu_ly === 'DaHoanTat' ? (
                        <CheckCircle2 size={16} color={colors.stEmpty} />
                      ) : (
                        <Clock size={16} color={colors.stBooked} />
                      )}
                      <View>
                        <Text style={typography.smallMedium}>
                          {getGuestRequestLabel(req.loai_yeu_cau)}
                        </Text>
                        <Text style={typography.caption}>{req.thoi_gian_gui.slice(11, 16)}</Text>
                      </View>
                    </View>
                    <StatusBadge
                      label={req.trang_thai_xu_ly === 'DaHoanTat' ? 'Đã xử lý' : 'Đang chờ'}
                      tone={req.trang_thai_xu_ly === 'DaHoanTat' ? 'empty' : 'booked'}
                    />
                  </View>
                ))
              )}
            </AppCard>
          </View>
        ) : null}
      </ScrollView>

      {/* Thanh giỏ hàng nổi ở cạnh dưới khi khách đã chọn món */}
      {cartTotalQty > 0 && activeTab === 'menu' ? (
        <View style={[styles.cartBarWrap, { bottom: bottomSafe }]}>
          <Pressable
            onPress={() => setCartVisible(true)}
            style={styles.cartBar}
            accessibilityRole="button"
            accessibilityLabel="Xem giỏ hàng gọi món"
          >
            <View style={[styles.inlineRow, { flex: 1, marginRight: spacing[2] }]}>
              <View style={styles.cartBadge}>
                <ShoppingBag size={16} color={colors.primary} />
                <Text style={[typography.captionBold, { color: colors.primary }]}>
                  {cartTotalQty}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[typography.smallBold, { color: colors.white }]} numberOfLines={1}>
                  Xem giỏ & Gửi Bếp
                </Text>
                <Text style={[typography.caption, { color: colors.primarySoft }]} numberOfLines={1}>
                  Chỉnh độ cay & ghi chú từng món
                </Text>
              </View>
            </View>
            <Text style={[typography.tabular, { color: colors.white }]}>
              {formatVnd(cartTotalAmount)}
            </Text>
          </Pressable>
        </View>
      ) : null}

      <CartSheetModal
        visible={cartVisible}
        title={`Giỏ gọi món · ${table?.ten_ban ?? tableId}`}
        items={cart}
        onClose={() => setCartVisible(false)}
        onUpdateQty={handleUpdateQty}
        onUpdateSpicy={(maMonAn, spicy) =>
          setCart((prev) =>
            prev.map((c) =>
              c.dish.ma_mon_an === maMonAn ? { ...c, muc_do_cay_yc: spicy } : c,
            ),
          )
        }
        onUpdateNote={(maMonAn, note) =>
          setCart((prev) =>
            prev.map((c) =>
              c.dish.ma_mon_an === maMonAn ? { ...c, ghi_chu_mon: note } : c,
            ),
          )
        }
        onClearCart={() => {
          setCart([]);
          setCartVisible(false);
        }}
        onSubmitOrder={handleSubmitCart}
      />

      <GuestSupportModal
        visible={supportVisible}
        tableName={table?.ten_ban ?? `Bàn ${tableId}`}
        onClose={() => setSupportVisible(false)}
        onSendRequest={(type: GuestRequestType, note: string) =>
          sendGuestQrSupportRequest(tableId, type, note)
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.cream,
  },
  topHeader: {
    backgroundColor: colors.paper,
    borderBottomWidth: 1,
    borderBottomColor: colors.creamLine,
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3],
    paddingBottom: spacing[3],
    gap: spacing[2],
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  tableTitleWrap: {
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  supportPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1] + 2,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.pill,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing[2],
  },
  switchTableLink: {
    marginLeft: 'auto',
    paddingVertical: spacing[1],
  },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: colors.sunken,
    borderRadius: radius.lg,
    padding: 3,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: colors.chrome,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    padding: spacing[4],
    paddingBottom: 110,
    gap: spacing[3],
  },
  noticeCard: {
    gap: spacing[2],
  },
  section: {
    gap: spacing[3],
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    minHeight: touchTarget.compactHeight,
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    paddingHorizontal: spacing[3],
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.bodyRegular,
    fontSize: typeScale.sm,
    color: colors.ink,
  },
  cuisineRow: {
    gap: spacing[2],
    paddingVertical: 2,
  },
  cuisineChip: {
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.pill,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  cuisineChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  dishList: {
    gap: spacing[3],
  },
  billCard: {
    gap: spacing[3],
  },
  billLines: {
    gap: spacing[2],
  },
  totalDivider: {
    paddingTop: spacing[2],
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  trackItem: {
    gap: spacing[1] + 2,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  memberCard: {
    gap: spacing[3],
  },
  phoneRow: {
    flexDirection: 'row',
    gap: spacing[2],
    alignItems: 'center',
  },
  phoneInput: {
    flex: 1,
    minHeight: touchTarget.compactHeight,
    backgroundColor: colors.sunken,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    paddingHorizontal: spacing[3],
    fontFamily: fonts.bodyRegular,
    fontSize: typeScale.sm,
    color: colors.ink,
  },
  memberBox: {
    backgroundColor: colors.goldSoft,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.gold,
    padding: spacing[3],
    gap: spacing[2],
  },
  reqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing[2],
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  cartBarWrap: {
    position: 'absolute',
    left: spacing[4],
    right: spacing[4],
    bottom: spacing[4],
  },
  cartBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    minHeight: 56,
    ...shadows.lift,
  },
  cartBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.white,
    paddingHorizontal: spacing[2] + 2,
    paddingVertical: spacing[1] + 2,
    borderRadius: radius.pill,
  },
});
