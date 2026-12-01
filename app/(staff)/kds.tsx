import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChefHat,
  Clock,
  Crown,
  Flame,
  Search,
} from 'lucide-react-native';
import { getKdsSortedQueue } from '@/domain/businessRules';
import { parseTableOriginNote } from '@/domain/tableOriginTag';
import { useMobileStore } from '@/store/useMobileStore';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { StatusBadge } from '@/components/ui/StatusBadge';

type KdsTab = 'queue' | 'availability';

export default function KitchenKdsScreen() {
  const snapshot = useMobileStore((s) => s.snapshot);
  const refreshStateFromServer = useMobileStore((s) => s.refreshStateFromServer);
  const advanceKdsDishStatus = useMobileStore((s) => s.advanceKdsDishStatus);
  const toggleDishAvailability = useMobileStore((s) => s.toggleDishAvailability);

  const [activeTab, setActiveTab] = useState<KdsTab>('queue');
  const [dishSearch, setDishSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const tickets = useMemo(() => getKdsSortedQueue(snapshot, nowMs), [snapshot, nowMs]);

  const waitingCount = tickets.filter((t) => t.item.trang_thai_mon === 'ChoCheBien').length;
  const cookingCount = tickets.filter((t) => t.item.trang_thai_mon === 'DangCheBien').length;
  const vipCount = tickets.filter((t) => t.isVip).length;

  const filteredMenu = useMemo(() => {
    const q = dishSearch.trim().toLowerCase();
    return snapshot.tbl_mon_an.filter((m) =>
      q ? m.ten_mon_an.toLowerCase().includes(q) : true,
    );
  }, [snapshot.tbl_mon_an, dishSearch]);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshStateFromServer(true);
    setRefreshing(false);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={styles.inlineRow}>
            <ChefHat size={22} color={colors.primary} />
            <Text style={typography.h1}>Bếp KDS Realtime</Text>
          </View>
          <StatusBadge label={`${tickets.length} phiếu đang mở`} tone="serving" />
        </View>

        <View style={styles.metricsRow}>
          <View style={[styles.metricPill, { backgroundColor: colors.infoSoft }]}>
            <Text style={[typography.captionBold, { color: colors.infoInk }]}>
              Chờ nấu: {waitingCount}
            </Text>
          </View>
          <View style={[styles.metricPill, { backgroundColor: colors.stBillingSoft }]}>
            <Text style={[typography.captionBold, { color: colors.stBillingInk }]}>
              Đang nấu: {cookingCount}
            </Text>
          </View>
          <View style={[styles.metricPill, { backgroundColor: colors.goldSoft }]}>
            <Text style={[typography.captionBold, { color: colors.goldInk }]}>
              Ưu tiên VIP: {vipCount}
            </Text>
          </View>
        </View>

        <View style={styles.segmentRow}>
          <Pressable
            onPress={() => setActiveTab('queue')}
            style={[styles.segmentBtn, activeTab === 'queue' && styles.segmentBtnActive]}
          >
            <Text style={[typography.captionBold, activeTab === 'queue' && { color: colors.white }]}>
              Hàng đợi chế biến ({tickets.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveTab('availability')}
            style={[styles.segmentBtn, activeTab === 'availability' && styles.segmentBtnActive]}
          >
            <Text
              style={[
                typography.captionBold,
                activeTab === 'availability' && { color: colors.white },
              ]}
            >
              Còn món · Hết món
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        style={styles.board}
        contentContainerStyle={styles.boardContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'queue' ? (
          tickets.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 size={26} color={colors.stEmpty} />}
              title="Hàng đợi Bếp đã trống"
              description="Khi Phục vụ hoặc Khách QR gửi món mới, phiếu sẽ tự động nhảy lên đây theo thứ tự VIP → FIFO."
              actionLabel="Kiểm tra lại"
              onAction={onRefresh}
            />
          ) : (
            tickets.map((ticket) => {
              const { item, table, dish, isVip, elapsedMinutes, standardMinutes, isOverdue } =
                ticket;
              const isCooking = item.trang_thai_mon === 'DangCheBien';
              const parsedNote = parseTableOriginNote(item.ghi_chu_mon);

              return (
                <AppCard
                  key={item.ma_chi_tiet_order}
                  accentColor={
                    isOverdue
                      ? colors.stServing
                      : isVip
                        ? colors.gold
                        : isCooking
                          ? colors.stBilling
                          : colors.info
                  }
                  style={[styles.ticketCard, isOverdue && styles.ticketOverdue]}
                >
                  <View style={styles.rowBetween}>
                    <View style={styles.inlineRow}>
                      <Text style={typography.h3}>{table?.ten_ban ?? ticket.order.ma_ban}</Text>
                      {isVip ? (
                        <View style={styles.vipPill}>
                          <Crown size={12} color={colors.goldInk} />
                          <Text style={[typography.captionBold, { color: colors.goldInk }]}>
                            VIP ƯU TIÊN
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <StatusBadge
                      label={isCooking ? 'Đang chế biến' : 'Chờ nhận nấu'}
                      tone={isCooking ? 'billing' : 'info'}
                    />
                  </View>

                  <Text style={typography.h2}>
                    {dish?.ten_mon_an ?? item.ma_mon_an} ×{item.so_luong}
                  </Text>

                  <View style={styles.ticketMetaRow}>
                    <View style={styles.inlineRow}>
                      <Clock size={14} color={isOverdue ? colors.stServing : colors.inkMuted} />
                      <Text
                        style={[
                          typography.captionBold,
                          { color: isOverdue ? colors.stServingInk : colors.inkSoft },
                        ]}
                      >
                        {elapsedMinutes}p / chuẩn {standardMinutes}p
                      </Text>
                    </View>

                    {item.muc_do_cay_yc > 0 ? (
                      <View style={styles.inlineRow}>
                        <Flame size={14} color={colors.primary} />
                        <Text style={[typography.captionBold, { color: colors.primary }]}>
                          Độ cay {item.muc_do_cay_yc}
                        </Text>
                      </View>
                    ) : null}

                    <Text style={typography.caption}>
                      {item.nguon_goi === 'MobileQR' ? 'Nguồn: Khách QR' : 'Nguồn: Phục vụ'}
                    </Text>
                  </View>

                  {isOverdue ? (
                    <View style={styles.overdueBanner}>
                      <AlertTriangle size={14} color={colors.stServingInk} />
                      <Text style={[typography.captionBold, { color: colors.stServingInk }]}>
                        Vượt thời gian chế biến tiêu chuẩn — ưu tiên ra món ngay!
                      </Text>
                    </View>
                  ) : null}

                  {parsedNote.cleanNote || parsedNote.originTableId ? (
                    <View style={styles.noteBox}>
                      <Text style={typography.smallMedium}>
                        Ghi chú:{' '}
                        {parsedNote.originTableId ? `[Bàn ${parsedNote.originTableId}] ` : ''}
                        {parsedNote.cleanNote ?? ''}
                      </Text>
                    </View>
                  ) : null}

                  {/* Nút cảm ứng lớn cho Đầu bếp thao tác 1 chạm */}
                  {!isCooking ? (
                    <AppButton
                      label="NHẬN NẤU (Khóa hủy món)"
                      variant="primary"
                      icon={<Flame size={17} color={colors.white} />}
                      onPress={() => advanceKdsDishStatus(item.ma_chi_tiet_order, 'DangCheBien')}
                      fullWidth
                      style={styles.kdsActionBtn}
                    />
                  ) : (
                    <AppButton
                      label="HOÀN THÀNH · Báo TING & Nạp Bill"
                      variant="success"
                      icon={<Bell size={17} color={colors.white} />}
                      onPress={() => advanceKdsDishStatus(item.ma_chi_tiet_order, 'HoanThanh')}
                      fullWidth
                      style={styles.kdsActionBtn}
                    />
                  )}
                </AppCard>
              );
            })
          )
        ) : (
          <View style={styles.availWrap}>
            <View style={styles.searchBox}>
              <Search size={18} color={colors.inkMuted} />
              <TextInput
                value={dishSearch}
                onChangeText={setDishSearch}
                placeholder="Tìm món để gạt Còn món / Hết món..."
                placeholderTextColor={colors.inkFaint}
                style={styles.searchInput}
              />
            </View>

            {filteredMenu.map((dish) => {
              const isAvailable = dish.trang_thai_mon === 'ConMon';
              return (
                <AppCard key={dish.ma_mon_an} style={styles.availRow}>
                  <View style={styles.availInfo}>
                    <Text style={typography.smallBold}>{dish.ten_mon_an}</Text>
                    <Text style={typography.caption}>
                      {isAvailable
                        ? 'Đang mở bán trên App Phục vụ & Mobile QR'
                        : 'Đang báo HẾT MÓN (khách không đặt được)'}
                    </Text>
                  </View>
                  <Switch
                    value={isAvailable}
                    onValueChange={(next) =>
                      toggleDishAvailability(dish.ma_mon_an, next ? 'ConMon' : 'HetMon')
                    }
                    trackColor={{ false: colors.lineStrong, true: colors.stEmptySoft }}
                    thumbColor={isAvailable ? colors.stEmpty : colors.stServing}
                  />
                </AppCard>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.kdsBoard,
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
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  metricsRow: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  metricPill: {
    flex: 1,
    paddingVertical: spacing[1] + 2,
    borderRadius: radius.md,
    alignItems: 'center',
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
  board: {
    flex: 1,
  },
  boardContent: {
    padding: spacing[4],
    paddingBottom: spacing[10],
    gap: spacing[3],
  },
  ticketCard: {
    gap: spacing[2] + 2,
  },
  ticketOverdue: {
    borderColor: colors.stServing,
    borderWidth: 1.5,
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
  vipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.goldSoft,
    paddingHorizontal: spacing[2],
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  ticketMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing[3],
  },
  overdueBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    backgroundColor: colors.stServingSoft,
    borderRadius: radius.md,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
  },
  noteBox: {
    backgroundColor: colors.paperWarm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
  },
  kdsActionBtn: {
    minHeight: 52,
  },
  availWrap: {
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
  availRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[3],
  },
  availInfo: {
    flex: 1,
    gap: 2,
  },
});
