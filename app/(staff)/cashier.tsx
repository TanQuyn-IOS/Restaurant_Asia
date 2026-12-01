import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ReceiptText, ShieldCheck } from 'lucide-react-native';
import {
  buildCashierInvoiceList,
  canConfirmCashierPayment,
  computeCashierStats,
  type CashierInvoiceItem,
} from '@/domain/cashierRules';
import { formatVnd } from '@/domain/businessRules';
import { useMobileStore } from '@/store/useMobileStore';
import { colors, radius, spacing, touchTarget, typography } from '@/theme/tokens';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterSelectPanel } from '@/components/ui/FilterSelectPanel';
import { ScrollableFrame } from '@/components/ui/ScrollableFrame';
import { SkeletonLoader } from '@/components/ui/SkeletonLoader';
import { ReadOnlyInvoiceView } from '@/components/domain/ReadOnlyInvoiceView';
import { PaymentSheet } from '@/components/domain/PaymentSheet';

type CashierFilter = 'PENDING' | 'PAID';

export default function CashierPosScreen() {
  const snapshot = useMobileStore((s) => s.snapshot);
  const authUser = useMobileStore((s) => s.authUser);
  const hasLoadedSnapshot = useMobileStore((s) => s.hasLoadedSnapshot);
  const refreshStateFromServer = useMobileStore((s) => s.refreshStateFromServer);
  const testCashierModifyItemsGuard = useMobileStore((s) => s.testCashierModifyItemsGuard);
  const processReadOnlyInvoicePayment = useMobileStore((s) => s.processReadOnlyInvoicePayment);

  const [filter, setFilter] = useState<CashierFilter>('PENDING');
  const [vatFilter, setVatFilter] = useState<'ALL' | 'VAT_ONLY'>('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const [payingItem, setPayingItem] = useState<CashierInvoiceItem | null>(null);
  const [testingOrderId, setTestingOrderId] = useState<string | null>(null);
  const [guardFeedbackByOrder, setGuardFeedbackByOrder] = useState<
    Record<string, { status: number; message: string }>
  >({});

  const canPay = canConfirmCashierPayment(authUser?.role);
  const stats = useMemo(() => computeCashierStats(snapshot), [snapshot]);
  const allInvoices = useMemo(() => buildCashierInvoiceList(snapshot), [snapshot]);

  const visibleInvoices = useMemo(
    () =>
      allInvoices.filter((item) => {
        const matchState =
          filter === 'PENDING'
            ? item.invoice.trang_thai_tt === 'ChoThanhToan'
            : item.invoice.trang_thai_tt === 'DaThanhToan';
        if (!matchState) return false;
        if (vatFilter === 'VAT_ONLY' && !item.invoice.xuat_vat && !item.khachDoan) return false;
        return true;
      }),
    [allInvoices, filter, vatFilter],
  );

  const cashierFilterGroups = useMemo(
    () => [
      {
        id: 'invoice-status',
        label: 'Trạng thái thanh toán',
        value: filter,
        defaultValue: 'PENDING',
        onChange: (v: string) => setFilter(v as CashierFilter),
        options: [
          {
            value: 'PENDING',
            label: 'Chờ thanh toán',
            badgeText: `${stats.pendingCount}`,
          },
          {
            value: 'PAID',
            label: 'Đã thanh toán',
            badgeText: `${stats.paidTransactionsCount}`,
          },
        ],
      },
      {
        id: 'invoice-vat',
        label: 'Loại chứng từ',
        value: vatFilter,
        defaultValue: 'ALL',
        onChange: (v: string) => setVatFilter(v as 'ALL' | 'VAT_ONLY'),
        options: [
          { value: 'ALL', label: 'Mọi hóa đơn' },
          { value: 'VAT_ONLY', label: 'Có xuất hóa đơn VAT / Đoàn' },
        ],
      },
    ],
    [filter, vatFilter, stats.pendingCount, stats.paidTransactionsCount],
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshStateFromServer(true);
    setRefreshing(false);
  };

  const handleTestGuard = async (maOrder: string) => {
    setTestingOrderId(maOrder);
    const res = await testCashierModifyItemsGuard(maOrder);
    setTestingOrderId(null);
    setGuardFeedbackByOrder((prev) => ({
      ...prev,
      [maOrder]: { status: res.status, message: res.message },
    }));
  };

  return (
    <ScrollView
      nestedScrollEnabled
      style={styles.screen}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <View style={styles.inlineRow}>
          <ShieldCheck size={20} color={colors.stBilling} />
          <Text style={[typography.h1, { flex: 1 }]}>Quầy Thu ngân POS</Text>
        </View>
        <Text style={[typography.caption, { color: colors.inkMuted }]}>
          Hóa đơn khóa cứng chế độ Chỉ đọc (FR-17). Đối trừ tiền cọc, chiết khấu VIP, VAT 8% và ghi
          Sổ quỹ tự động.
        </Text>
      </View>

      {/* 3 KPI vận hành quầy thu ngân (layout bất đối xứng: 1 nổi bật + 2 phụ) */}
      <View style={styles.kpiHero}>
        <View>
          <Text style={[typography.captionBold, { color: colors.chromeMuted }]}>
            ĐÃ THU HÓA ĐƠN TRONG PHIÊN
          </Text>
          <Text style={[typography.metric, { color: colors.goldBright }]}>
            {formatVnd(stats.collectedTotalVnd)}
          </Text>
        </View>
        <View style={styles.kpiSubRow}>
          <View style={styles.kpiMini}>
            <Text style={[typography.tabular, { color: colors.white }]}>{stats.pendingCount}</Text>
            <Text style={[typography.caption, { color: colors.chromeMuted }]}>Chờ thu</Text>
          </View>
          <View style={styles.kpiMini}>
            <Text style={[typography.tabular, { color: colors.white }]}>
              {stats.paidTransactionsCount}
            </Text>
            <Text style={[typography.caption, { color: colors.chromeMuted }]}>Đã thu</Text>
          </View>
          <View style={styles.kpiMini}>
            <Text style={[typography.tabular, { color: colors.white }]}>
              {stats.vatIssuedCount}
            </Text>
            <Text style={[typography.caption, { color: colors.chromeMuted }]}>HĐ VAT</Text>
          </View>
        </View>
      </View>

      {/* Panel Chọn & Lọc hóa đơn thu gọn */}
      <FilterSelectPanel
        summaryPrefix="Chọn & lọc hóa đơn POS"
        panelTitle="LỌC TRẠNG THÁI & CHỨNG TỪ HÓA ĐƠN"
        groups={cashierFilterGroups}
        resultCountLabel={`${visibleInvoices.length} HĐ`}
        onResetAll={() => {
          setFilter('PENDING');
          setVatFilter('ALL');
        }}
      />

      {/* Khung cuộn danh sách hóa đơn */}
      {!hasLoadedSnapshot ? (
        <SkeletonLoader lines={3} height={160} />
      ) : visibleInvoices.length === 0 ? (
        <EmptyState
          icon={<ReceiptText size={24} color={colors.inkMuted} />}
          title={
            filter === 'PENDING'
              ? 'Chưa có bàn nào chờ thanh toán'
              : 'Chưa có biên lai nào đã thanh toán'
          }
          description={
            filter === 'PENDING'
              ? 'Khi Phục vụ bấm Chốt Bill tại bàn, hóa đơn Read-Only sẽ xuất hiện tức thì tại đây.'
              : 'Các hóa đơn sau khi xác nhận thu tiền sẽ được lưu lịch sử ở mục này.'
          }
          actionLabel="Đồng bộ lại"
          onAction={onRefresh}
        />
      ) : (
        <ScrollableFrame
          title="KHUNG HÓA ĐƠN THU NGÂN"
          itemCount={visibleInvoices.length}
          maxHeight={520}
        >
          {visibleInvoices.map((item) => (
            <ReadOnlyInvoiceView
              key={item.invoice.ma_hoa_don}
              item={item}
              canPay={canPay}
              testingGuard={testingOrderId === item.maOrder}
              guardFeedback={guardFeedbackByOrder[item.maOrder] ?? null}
              onTestGuard403={() => handleTestGuard(item.maOrder)}
              onOpenPayment={() => setPayingItem(item)}
            />
          ))}
        </ScrollableFrame>
      )}

      <PaymentSheet
        visible={Boolean(payingItem)}
        item={payingItem}
        onClose={() => setPayingItem(null)}
        onConfirm={(payload) => processReadOnlyInvoicePayment(payload)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  container: {
    padding: spacing[4],
    paddingBottom: spacing[10],
    gap: spacing[3],
  },
  header: {
    gap: spacing[1],
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  kpiHero: {
    backgroundColor: colors.chrome,
    borderRadius: radius.xl,
    padding: spacing[4],
    gap: spacing[3],
  },
  kpiSubRow: {
    flexDirection: 'row',
    gap: spacing[2],
    paddingTop: spacing[2],
    borderTopWidth: 1,
    borderTopColor: colors.chromeLine,
  },
  kpiMini: {
    flex: 1,
    backgroundColor: colors.chromeRaised,
    borderRadius: radius.lg,
    paddingVertical: spacing[2],
    alignItems: 'center',
  },
  segmentRow: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  segmentBtn: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.lg,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[3],
  },
  segmentBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  list: {
    gap: spacing[3],
  },
});
