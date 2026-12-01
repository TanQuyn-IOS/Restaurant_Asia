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
  ArrowLeft,
  CheckCircle2,
  Crown,
  Lock,
  ReceiptText,
  Search,
  ShoppingBag,
  Trash2,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react-native';
import type { CuisineSchool, MonAn } from '@/types/database';
import {
  calculateCompletedOrderBill,
  canCancelOrderItem,
  canLockBillForOrder,
  canOperateFloorRole,
  canReleaseTableWithDeleteButton,
  formatVnd,
  getCustomerGroupLabel,
  getOrderItemStatusLabel,
  getTableStatusLabel,
} from '@/domain/businessRules';
import { parseTableOriginNote } from '@/domain/tableOriginTag';
import { confirmActionDialog } from '@/services/confirmDialog';
import { useMobileStore } from '@/store/useMobileStore';
import { colors, fonts, radius, shadows, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterSelectPanel } from '@/components/ui/FilterSelectPanel';
import { ScrollableFrame } from '@/components/ui/ScrollableFrame';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DishCard } from '@/components/domain/DishCard';
import { CartSheetModal, type CartDraftItem } from '@/components/domain/CartSheetModal';

type OrderViewTab = 'bill' | 'menu';

const CUISINES: { id: 'ALL' | CuisineSchool; label: string }[] = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'VietNam', label: 'Việt Nam' },
  { id: 'TrungHoa', label: 'Trung Hoa' },
  { id: 'NhatBan', label: 'Nhật Bản' },
  { id: 'HanQuoc', label: 'Hàn Quốc' },
  { id: 'ThaiLan', label: 'Thái Lan' },
];

export default function WaitstaffTableOrderScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tableId: string }>();
  const tableId = decodeURIComponent(String(params.tableId || ''));

  const authUser = useMobileStore((s) => s.authUser);
  const snapshot = useMobileStore((s) => s.snapshot);
  const refreshStateFromServer = useMobileStore((s) => s.refreshStateFromServer);
  const submitOrderItems = useMobileStore((s) => s.submitOrderItems);
  const cancelOrderItemBeforeCooking = useMobileStore((s) => s.cancelOrderItemBeforeCooking);
  const markDishServedAtTable = useMobileStore((s) => s.markDishServedAtTable);
  const lockBillAndSendToCashier = useMobileStore((s) => s.lockBillAndSendToCashier);
  const deleteReleaseTableSession = useMobileStore((s) => s.deleteReleaseTableSession);

  const [tab, setTab] = useState<OrderViewTab>('bill');
  const [cuisine, setCuisine] = useState<'ALL' | CuisineSchool>('ALL');
  const [onlyAvailable, setOnlyAvailable] = useState<'ALL' | 'AVAILABLE'>('ALL');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartDraftItem[]>([]);
  const [cartVisible, setCartVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    setCart([]);
    setCartVisible(false);
  }, [tableId]);

  const canOperateFloor = canOperateFloorRole(authUser?.role);
  const table = snapshot.tbl_ban.find((b) => b.ma_ban === tableId);
  const masterId = table?.ma_ban_chinh || table?.ma_ban || tableId;
  const masterTable = snapshot.tbl_ban.find((b) => b.ma_ban === masterId);
  const activeOrder = snapshot.tbl_don_goi_mon.find(
    (o) => o.ma_ban === masterId && o.trang_thai_order !== 'DaGiaiPhong',
  );

  const canAddOrModify = canOperateFloor && activeOrder?.trang_thai_order === 'DangPhucVu';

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

  const deleteCheck = useMemo(
    () => canReleaseTableWithDeleteButton(snapshot, masterId),
    [snapshot, masterId],
  );

  const dishMap = useMemo(
    () => new Map(snapshot.tbl_mon_an.map((m) => [m.ma_mon_an, m])),
    [snapshot.tbl_mon_an],
  );

  const categorySchoolMap = useMemo(() => {
    const map = new Map<string, CuisineSchool>();
    snapshot.tbl_danh_muc_mon.forEach((dm) => map.set(dm.ma_danh_muc, dm.truong_phai_am_thuc));
    return map;
  }, [snapshot.tbl_danh_muc_mon]);

  const filteredDishes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.tbl_mon_an.filter((dish) => {
      if (dish.trang_thai_mon === 'TamNgung') return false;
      if (onlyAvailable === 'AVAILABLE' && dish.trang_thai_mon !== 'ConMon') return false;
      if (cuisine !== 'ALL' && categorySchoolMap.get(dish.ma_danh_muc) !== cuisine) return false;
      if (q && !dish.ten_mon_an.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [snapshot.tbl_mon_an, cuisine, onlyAvailable, search, categorySchoolMap]);

  const menuFilterGroups = useMemo(
    () => [
      {
        id: 'cuisine',
        label: 'Trường phái ẩm thực',
        value: cuisine,
        defaultValue: 'ALL',
        onChange: (val: string) => setCuisine(val as 'ALL' | CuisineSchool),
        options: CUISINES.map((c) => ({
          value: c.id,
          label: c.id === 'ALL' ? 'Tất cả trường phái' : c.label,
        })),
      },
      {
        id: 'avail',
        label: 'Tình trạng phục vụ',
        value: onlyAvailable,
        defaultValue: 'ALL',
        onChange: (val: string) => setOnlyAvailable(val as 'ALL' | 'AVAILABLE'),
        options: [
          { value: 'ALL', label: 'Tất cả món' },
          { value: 'AVAILABLE', label: 'Chỉ món đang còn' },
        ],
      },
    ],
    [cuisine, onlyAvailable],
  );

  const cartQty = cart.reduce((sum, c) => sum + c.so_luong, 0);
  const cartTotal = cart.reduce((sum, c) => sum + c.dish.don_gia * c.so_luong, 0);

  const handleAddToCart = (dish: MonAn) => {
    setCart((prev) => {
      const found = prev.find((c) => c.dish.ma_mon_an === dish.ma_mon_an);
      if (found) {
        return prev.map((c) =>
          c.dish.ma_mon_an === dish.ma_mon_an ? { ...c, so_luong: c.so_luong + 1 } : c,
        );
      }
      return [
        ...prev,
        { dish, so_luong: 1, muc_do_cay_yc: dish.muc_do_cay, ghi_chu_mon: '' },
      ];
    });
  };

  const handleUpdateQty = (maMonAn: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.dish.ma_mon_an === maMonAn ? { ...c, so_luong: c.so_luong + delta } : c))
        .filter((c) => c.so_luong > 0),
    );
  };

  const handleSubmitOrder = () => {
    const ok = submitOrderItems({
      ma_ban: tableId,
      nguon_goi: 'Waitstaff',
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
      setTab('bill');
    }
  };

  const confirmLockBill = () => {
    if (!billCalc || !activeOrder) return;
    const lockCheck = canLockBillForOrder(snapshot, activeOrder.ma_order);
    if (!lockCheck.allowed) {
      lockBillAndSendToCashier(tableId);
      return;
    }
    confirmActionDialog({
      title: 'Xác nhận đối chiếu & Chốt Bill?',
      message: `Tổng tiền ${billCalc.completedItemsCount} món hoàn thành: ${formatVnd(billCalc.tongTienPhaiTra)}. Các món đang ở trạng thái Chờ bếp sẽ tự hủy, bàn chuyển sang quầy Thu ngân (Read-Only).`,
      confirmText: 'Chốt Bill ngay',
      cancelText: 'Kiểm tra thêm',
      destructive: true,
      onConfirm: () => lockBillAndSendToCashier(tableId),
    });
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshStateFromServer(true);
    setRefreshing(false);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.replace('/(staff)/floor')}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Về sơ đồ bàn"
          >
            <ArrowLeft size={20} color={colors.ink} />
            <Text style={typography.smallBold}>Sơ đồ bàn</Text>
          </Pressable>
          {table ? (
            <StatusBadge
              label={getTableStatusLabel(table.trang_thai_ban)}
              tone={
                table.trang_thai_ban === 'DangPhucVu'
                  ? 'serving'
                  : table.trang_thai_ban === 'ChoThanhToan'
                    ? 'billing'
                    : 'empty'
              }
            />
          ) : null}
        </View>

        <View style={styles.titleRow}>
          <Text style={typography.h1}>{table?.ten_ban ?? tableId}</Text>
          {activeOrder?.vip_flag ? (
            <View style={styles.vipBadge}>
              <Crown size={14} color={colors.goldInk} />
              <Text style={[typography.captionBold, { color: colors.goldInk }]}>VIP FLAG</Text>
            </View>
          ) : null}
        </View>

        <Text style={typography.caption}>
          {activeOrder
            ? `Đơn ${activeOrder.ma_order} · ${getCustomerGroupLabel(activeOrder.loai_khach_phien)}`
            : 'Chưa có phiên phục vụ đang mở'}
          {table?.ma_ban_chinh ? ` · Gom vào bàn chính ${masterTable?.ten_ban ?? masterId}` : ''}
        </Text>

        <View style={styles.segmentRow}>
          <Pressable
            onPress={() => setTab('bill')}
            style={[styles.segmentBtn, tab === 'bill' && styles.segmentBtnActive]}
          >
            <Text style={[typography.captionBold, tab === 'bill' && { color: colors.white }]}>
              Đơn & Chốt Bill ({orderItems.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setTab('menu')}
            style={[styles.segmentBtn, tab === 'menu' && styles.segmentBtnActive]}
          >
            <Text style={[typography.captionBold, tab === 'menu' && { color: colors.white }]}>
              Gọi thêm món {cartQty > 0 ? `(${cartQty})` : ''}
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        nestedScrollEnabled
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
        {tab === 'bill' ? (
          <View style={styles.section}>
            {orderItems.length === 0 ? (
              <EmptyState
                icon={<UtensilsCrossed size={24} color={colors.inkMuted} />}
                title="Bàn chưa có món nào"
                description="Chuyển sang tab Gọi thêm món để chọn thực đơn và đẩy xuống màn hình Bếp KDS."
                actionLabel={canAddOrModify ? 'Chọn món ngay' : undefined}
                onAction={canAddOrModify ? () => setTab('menu') : undefined}
              />
            ) : (
              <ScrollableFrame
                title="KHUNG MÓN ĐÃ GỌI CỦA BÀN"
                itemCount={orderItems.length}
                maxHeight={360}
              >
                {orderItems.map((item) => {
                  const dish = dishMap.get(item.ma_mon_an);
                  const parsedNote = parseTableOriginNote(item.ghi_chu_mon);
                  const cancelCheck = canCancelOrderItem(item.trang_thai_mon);
                  const tone =
                    item.trang_thai_mon === 'DaPhucVu'
                      ? 'empty'
                      : item.trang_thai_mon === 'HoanThanh'
                        ? 'gold'
                        : item.trang_thai_mon === 'DangCheBien'
                          ? 'billing'
                          : 'info';

                  return (
                    <AppCard key={item.ma_chi_tiet_order} style={styles.itemCard}>
                      <View style={styles.rowBetween}>
                        <Text style={[typography.smallBold, { flex: 1 }]}>
                          {dish?.ten_mon_an ?? item.ma_mon_an} ×{item.so_luong}
                        </Text>
                        <StatusBadge label={getOrderItemStatusLabel(item.trang_thai_mon)} tone={tone} />
                      </View>

                      <View style={styles.rowBetween}>
                        <Text style={[typography.caption, styles.flexText]}>
                          Lượt #{item.lan_goi} · {item.nguon_goi === 'MobileQR' ? 'Khách QR' : 'Phục vụ'} · Cay{' '}
                          {item.muc_do_cay_yc}
                        </Text>
                        <Text style={[typography.tabular, styles.valueRight]}>
                          {formatVnd(item.don_gia_thoi_diem * item.so_luong)}
                        </Text>
                      </View>

                      {parsedNote.originTableId || parsedNote.cleanNote ? (
                        <Text style={typography.caption}>
                          {parsedNote.originTableId ? `[Từ bàn ${parsedNote.originTableId}] ` : ''}
                          {parsedNote.cleanNote ?? ''}
                        </Text>
                      ) : null}

                      {/* Thao tác theo trạng thái món: Hủy (FR-11) hoặc Xác nhận Đã phục vụ */}
                      {canAddOrModify ? (
                        <View style={styles.itemActions}>
                          {item.trang_thai_mon === 'HoanThanh' ? (
                            <AppButton
                              label="Xác nhận Đã bưng lên bàn"
                              variant="success"
                              compact
                              icon={<CheckCircle2 size={15} color={colors.white} />}
                              onPress={() => markDishServedAtTable(item.ma_chi_tiet_order)}
                              fullWidth
                            />
                          ) : cancelCheck.allowed ? (
                            <AppButton
                              label="Hủy món (Bếp chưa nấu)"
                              variant="secondary"
                              compact
                              icon={<XCircle size={15} color={colors.stServing} />}
                              onPress={() => cancelOrderItemBeforeCooking(item.ma_chi_tiet_order)}
                              fullWidth
                            />
                          ) : item.trang_thai_mon === 'DangCheBien' ? (
                            <View style={styles.lockedRow}>
                              <Lock size={13} color={colors.inkMuted} />
                              <Text style={[typography.caption, styles.flexText]}>
                                Bếp đang chế biến · Đã khóa quyền hủy món (FR-11)
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      ) : null}
                    </AppCard>
                  );
                })}
              </ScrollableFrame>
            )}

            {/* Bảng đối chiếu & Chốt Bill (FR-15) */}
            {billCalc ? (
              <AppCard accentColor={colors.primary} style={styles.billCard}>
                <View style={styles.rowBetween}>
                  <View style={styles.inlineRowFlex}>
                    <ReceiptText size={18} color={colors.primary} />
                    <Text style={[typography.h3, styles.flexText]}>
                      Đối chiếu Bill cùng khách (FR-15)
                    </Text>
                  </View>
                </View>

                <Text style={typography.caption}>
                  Chỉ các món Bếp đã Hoàn thành / Đã phục vụ ({billCalc.completedItemsCount} dòng)
                  mới được cộng vào hóa đơn. Đang ở bếp: {billCalc.pendingItemsCount} dòng.
                </Text>

                <View style={styles.billLines}>
                  <View style={styles.rowBetween}>
                    <Text style={[typography.small, styles.flexText]}>
                      Tổng tiền món hoàn thành
                    </Text>
                    <Text style={[typography.tabular, styles.valueRight]}>
                      {formatVnd(billCalc.tongTienMonHoanThanh)}
                    </Text>
                  </View>
                  {billCalc.tienGiamGia > 0 ? (
                    <View style={styles.rowBetween}>
                      <Text style={[typography.small, styles.flexText, { color: colors.stEmptyInk }]}>
                        Giảm giá thẻ VIP ({Math.round(billCalc.tyLeGiamVip * 100)}%)
                      </Text>
                      <Text style={[typography.tabular, styles.valueRight, { color: colors.stEmptyInk }]}>
                        -{formatVnd(billCalc.tienGiamGia)}
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.rowBetween}>
                    <Text style={[typography.small, styles.flexText]}>Thuế GTGT (VAT 8%)</Text>
                    <Text style={[typography.tabular, styles.valueRight]}>
                      {formatVnd(billCalc.tienThueVat)}
                    </Text>
                  </View>
                  {billCalc.tienCocTru > 0 ? (
                    <View style={styles.rowBetween}>
                      <Text style={[typography.small, styles.flexText, { color: colors.stEmptyInk }]}>
                        Khấu trừ đặt cọc
                      </Text>
                      <Text style={[typography.tabular, styles.valueRight, { color: colors.stEmptyInk }]}>
                        -{formatVnd(billCalc.tienCocTru)}
                      </Text>
                    </View>
                  ) : null}
                  <View style={[styles.rowBetween, styles.totalDivider]}>
                    <Text style={[typography.bodyMedium, styles.flexText]}>
                      Khách cần thanh toán
                    </Text>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.72}
                      style={[typography.metric, styles.totalMetric]}
                    >
                      {formatVnd(billCalc.tongTienPhaiTra)}
                    </Text>
                  </View>
                </View>

                {canAddOrModify ? (
                  <>
                    {activeOrder && !canLockBillForOrder(snapshot, activeOrder.ma_order).allowed ? (
                      <Text style={[typography.caption, { color: colors.stBillingInk }]}>
                        {canLockBillForOrder(snapshot, activeOrder.ma_order).reason}
                      </Text>
                    ) : null}
                    <AppButton
                      label="CHỐT BILL · Chuyển sang Thu ngân"
                      variant="primary"
                      disabled={
                        !activeOrder || !canLockBillForOrder(snapshot, activeOrder.ma_order).allowed
                      }
                      onPress={confirmLockBill}
                      fullWidth
                    />
                  </>
                ) : canOperateFloor ? (
                  <AppButton
                    label="DELETE · Dọn sạch & Giải phóng bàn"
                    variant={deleteCheck.allowed ? 'success' : 'danger'}
                    icon={<Trash2 size={16} color={colors.white} />}
                    onPress={() => {
                      const ok = deleteReleaseTableSession(masterId);
                      if (ok) {
                        router.replace('/(staff)/floor');
                      }
                    }}
                    fullWidth
                  />
                ) : null}
              </AppCard>
            ) : null}
          </View>
        ) : (
          <View style={styles.section}>
            <View style={styles.searchBox}>
              <Search size={18} color={colors.inkMuted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Tìm nhanh tên món ăn..."
                placeholderTextColor={colors.inkFaint}
                style={styles.searchInput}
              />
            </View>

            <FilterSelectPanel
              summaryPrefix="Chọn & lọc thực đơn"
              panelTitle="LỌC TRƯỜNG PHÁI ẨM THỰC & TÌNH TRẠNG"
              groups={menuFilterGroups}
              resultCountLabel={`${filteredDishes.length} món`}
              onResetAll={() => {
                setCuisine('ALL');
                setOnlyAvailable('ALL');
              }}
            />

            {filteredDishes.length === 0 ? (
              <EmptyState
                icon={<UtensilsCrossed size={24} color={colors.inkMuted} />}
                title="Không có món phù hợp bộ lọc"
                description="Thử đặt lại bộ lọc ẩm thực hoặc xóa từ khóa tìm kiếm."
                actionLabel="Đặt lại bộ lọc"
                onAction={() => {
                  setCuisine('ALL');
                  setOnlyAvailable('ALL');
                  setSearch('');
                }}
              />
            ) : (
              <ScrollableFrame
                title="KHUNG THỰC ĐƠN GỌI THÊM"
                itemCount={filteredDishes.length}
                maxHeight={460}
                scrollHintThreshold={3}
              >
                {filteredDishes.map((dish) => {
                  const inCart = cart.find((c) => c.dish.ma_mon_an === dish.ma_mon_an);
                  return (
                    <DishCard
                      key={dish.ma_mon_an}
                      dish={dish}
                      quantityInCart={inCart?.so_luong ?? 0}
                      disabled={!canAddOrModify}
                      onAdd={() => handleAddToCart(dish)}
                      onDecrement={() => handleUpdateQty(dish.ma_mon_an, -1)}
                    />
                  );
                })}
              </ScrollableFrame>
            )}
          </View>
        )}
      </ScrollView>

      {cartQty > 0 && tab === 'menu' ? (
        <View style={[styles.cartBarWrap, { bottom: Math.max(insets.bottom, spacing[3]) + 4 }]}>
          <Pressable
            onPress={() => setCartVisible(true)}
            style={styles.cartBar}
            accessibilityRole="button"
            accessibilityLabel="Xem giỏ hàng gọi món"
          >
            <View style={styles.inlineRowFlex}>
              <View style={styles.cartBadge}>
                <ShoppingBag size={16} color={colors.primary} />
                <Text style={[typography.captionBold, { color: colors.primary }]}>{cartQty}</Text>
              </View>
              <Text
                numberOfLines={1}
                style={[typography.smallBold, styles.flexText, { color: colors.white }]}
              >
                Xem giỏ & Đẩy xuống KDS
              </Text>
            </View>
            <Text style={[typography.tabular, styles.valueRight, { color: colors.white }]}>
              {formatVnd(cartTotal)}
            </Text>
          </Pressable>
        </View>
      ) : null}

      <CartSheetModal
        visible={cartVisible}
        title={`Gọi món · ${table?.ten_ban ?? tableId}`}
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
            prev.map((c) => (c.dish.ma_mon_an === maMonAn ? { ...c, ghi_chu_mon: note } : c)),
          )
        }
        onClearCart={() => {
          setCart([]);
          setCartVisible(false);
        }}
        onSubmitOrder={handleSubmitOrder}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  header: {
    backgroundColor: colors.paper,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingHorizontal: spacing[4],
    paddingTop: spacing[3],
    paddingBottom: spacing[3],
    gap: spacing[2],
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  vipBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.goldSoft,
    paddingHorizontal: spacing[2],
    paddingVertical: 3,
    borderRadius: radius.pill,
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
  section: {
    gap: spacing[3],
  },
  itemCard: {
    gap: spacing[2],
  },
  itemActions: {
    paddingTop: spacing[1],
  },
  lockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1] + 2,
    backgroundColor: colors.sunken,
    borderRadius: radius.md,
    paddingHorizontal: spacing[2] + 2,
    paddingVertical: spacing[1] + 2,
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
  inlineRowFlex: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  flexText: {
    flex: 1,
    flexShrink: 1,
  },
  valueRight: {
    flexShrink: 0,
    textAlign: 'right',
  },
  totalMetric: {
    color: colors.primary,
    flexShrink: 0,
    maxWidth: '58%',
    textAlign: 'right',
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
