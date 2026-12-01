import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ArrowDownLeft, ArrowUpRight, Landmark, Plus, TrendingUp, Wallet } from 'lucide-react-native';
import type { SoQuyDongTien } from '@/types/database';
import {
  getCashflowTypeLabel,
  isCashflowInflow,
  type CashflowSummary,
} from '@/domain/ownerFinance';
import { formatVnd } from '@/domain/businessRules';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { FilterSelectPanel } from '@/components/ui/FilterSelectPanel';
import { ScrollableFrame } from '@/components/ui/ScrollableFrame';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface CashflowCardProps {
  summary: CashflowSummary;
  entries: SoQuyDongTien[];
  onOpenManualCashflow?: () => void;
}

export function CashflowCard({ summary, entries, onOpenManualCashflow }: CashflowCardProps) {
  const [flowFilter, setFlowFilter] = useState<'ALL' | 'IN' | 'OUT'>('ALL');
  const [fundFilter, setFundFilter] = useState<'ALL' | SoQuyDongTien['hinh_thuc_quy']>('ALL');

  const filteredEntries = useMemo(() => {
    return [...entries]
      .filter((tx) => {
        if (flowFilter === 'IN' && !isCashflowInflow(tx.loai_thu_chi)) return false;
        if (flowFilter === 'OUT' && isCashflowInflow(tx.loai_thu_chi)) return false;
        if (fundFilter !== 'ALL' && tx.hinh_thuc_quy !== fundFilter) return false;
        return true;
      })
      .sort((a, b) => b.ngay_ghi_so.localeCompare(a.ngay_ghi_so));
  }, [entries, flowFilter, fundFilter]);

  const ledgerFilterGroups = useMemo(
    () => [
      {
        id: 'flow-dir',
        label: 'Chiều dòng tiền',
        value: flowFilter,
        defaultValue: 'ALL',
        onChange: (v: string) => setFlowFilter(v as 'ALL' | 'IN' | 'OUT'),
        options: [
          { value: 'ALL', label: 'Mọi bút toán thu & chi', badgeText: `${entries.length}` },
          { value: 'IN', label: 'Khoản Thu vào quỹ' },
          { value: 'OUT', label: 'Khoản Chi từ quỹ' },
        ],
      },
      {
        id: 'fund-channel',
        label: 'Kênh quỹ',
        value: fundFilter,
        defaultValue: 'ALL',
        onChange: (v: string) => setFundFilter(v as 'ALL' | SoQuyDongTien['hinh_thuc_quy']),
        options: [
          { value: 'ALL', label: 'Tất cả kênh quỹ' },
          { value: 'TienMat', label: 'Tiền mặt tại két' },
          { value: 'TaiKhoanNganHang', label: 'Tài khoản ngân hàng' },
        ],
      },
    ],
    [flowFilter, fundFilter, entries.length],
  );

  return (
    <View style={styles.container}>
      {/* Thẻ tổng số dư Sổ quỹ (Chrome sang trọng + tách Tiền mặt / Ngân hàng) */}
      <View style={styles.heroCard}>
        <View style={styles.rowBetween}>
          <Text style={[typography.captionBold, styles.flexText, { color: colors.chromeMuted }]}>
            TỔNG SỐ DƯ SỔ QUỸ CHỦ NHÀ HÀNG
          </Text>
          <StatusBadge label="Độc quyền Owner" tone="gold" />
        </View>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.72}
          style={[typography.hero, { color: colors.goldBright }]}
        >
          {formatVnd(summary.totalBalance)}
        </Text>

        {/* Tách 2 kênh quỹ Tiền mặt & Ngân hàng */}
        <View style={styles.walletSplit}>
          <View style={styles.walletBox}>
            <View style={styles.inlineRow}>
              <Wallet size={15} color={colors.goldBright} />
              <Text
                numberOfLines={1}
                style={[typography.caption, styles.flexText, { color: colors.chromeMuted }]}
              >
                Tiền mặt tại két
              </Text>
            </View>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={[typography.tabular, { color: colors.white }]}
            >
              {formatVnd(summary.cashBalance)}
            </Text>
            <Text style={[typography.caption, { color: colors.chromeMuted }]}>
              +{formatVnd(summary.cashIn)} / −{formatVnd(summary.cashOut)}
            </Text>
          </View>

          <View style={styles.walletBox}>
            <View style={styles.inlineRow}>
              <Landmark size={15} color={colors.goldBright} />
              <Text
                numberOfLines={1}
                style={[typography.caption, styles.flexText, { color: colors.chromeMuted }]}
              >
                Tài khoản NH
              </Text>
            </View>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={[typography.tabular, { color: colors.white }]}
            >
              {formatVnd(summary.bankBalance)}
            </Text>
            <Text style={[typography.caption, { color: colors.chromeMuted }]}>
              +{formatVnd(summary.bankIn)} / −{formatVnd(summary.bankOut)}
            </Text>
          </View>
        </View>
      </View>

      {/* Tổng quan Doanh thu – Chi phí – Lợi nhuận ròng (Bento bất đối xứng) */}
      <View style={styles.pnlRow}>
        <AppCard accentColor={colors.stEmpty} style={styles.pnlHalf}>
          <Text style={typography.caption}>Doanh thu hóa đơn</Text>
          <Text style={[typography.tabular, { color: colors.stEmptyInk }]}>
            +{formatVnd(summary.billRevenue)}
          </Text>
          {summary.depositInflow > 0 ? (
            <Text style={typography.caption}>Cọc thu: +{formatVnd(summary.depositInflow)}</Text>
          ) : null}
        </AppCard>

        <AppCard accentColor={colors.stServing} style={styles.pnlHalf}>
          <Text style={typography.caption}>Tổng chi vận hành & kho</Text>
          <Text style={[typography.tabular, { color: colors.stServingInk }]}>
            −{formatVnd(summary.totalOutflow)}
          </Text>
        </AppCard>
      </View>

      <AppCard warm accentColor={colors.gold} style={styles.profitCard}>
        <View style={styles.rowBetween}>
          <View style={styles.inlineRowFlex}>
            <TrendingUp size={18} color={colors.goldInk} />
            <Text style={[typography.smallBold, styles.flexText]}>Lợi nhuận ròng sổ quỹ</Text>
          </View>
          <StatusBadge
            label={`Biên ${summary.profitMarginPct}%`}
            tone={summary.netProfit >= 0 ? 'empty' : 'serving'}
          />
        </View>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
          style={[
            typography.metric,
            { color: summary.netProfit >= 0 ? colors.stEmptyInk : colors.stServingInk },
          ]}
        >
          {summary.netProfit >= 0 ? '+' : ''}
          {formatVnd(summary.netProfit)}
        </Text>
        <Text style={typography.caption}>
          Dòng tiền ròng (gồm tiền cọc): {summary.netCashflow >= 0 ? '+' : ''}
          {formatVnd(summary.netCashflow)}
        </Text>
      </AppCard>

      {/* Bút toán Sổ quỹ — khung lướt nội bộ kèm bộ lọc */}
      <AppCard style={styles.ledgerCard}>
        <View style={styles.rowBetween}>
          <Text style={[typography.h3, styles.flexText]}>
            Sổ cái bút toán dòng tiền ({entries.length})
          </Text>
          {onOpenManualCashflow ? (
            <AppButton
              label="Ghi Thu/Chi"
              variant="primary"
              compact
              icon={<Plus size={14} color={colors.white} />}
              onPress={onOpenManualCashflow}
            />
          ) : null}
        </View>

        {entries.length > 0 ? (
          <FilterSelectPanel
            summaryPrefix="Lọc bút toán sổ quỹ"
            panelTitle="LỌC CHIỀU THU/CHI & KÊNH QUỸ"
            groups={ledgerFilterGroups}
            resultCountLabel={`${filteredEntries.length} dòng`}
            onResetAll={() => {
              setFlowFilter('ALL');
              setFundFilter('ALL');
            }}
          />
        ) : null}

        {filteredEntries.length === 0 ? (
          <Text style={typography.caption}>Không có bút toán nào phù hợp bộ lọc.</Text>
        ) : (
          <ScrollableFrame
            tone="warm"
            maxHeight={330}
            contentPadding={spacing[3]}
            contentGap={spacing[2]}
            itemCount={filteredEntries.length}
          >
            {filteredEntries.map((tx, idx) => {
              const inflow = isCashflowInflow(tx.loai_thu_chi);
              return (
                <View
                  key={tx.ma_giao_dich_quy}
                  style={[styles.txRow, idx === 0 && { borderTopWidth: 0, paddingTop: 0 }]}
                >
                  <View
                    style={[
                      styles.txIcon,
                      { backgroundColor: inflow ? colors.stEmptySoft : colors.stServingSoft },
                    ]}
                  >
                    {inflow ? (
                      <ArrowDownLeft size={15} color={colors.stEmptyInk} />
                    ) : (
                      <ArrowUpRight size={15} color={colors.stServingInk} />
                    )}
                  </View>
                  <View style={styles.txInfo}>
                    <Text style={typography.smallBold} numberOfLines={1}>
                      {getCashflowTypeLabel(tx.loai_thu_chi)} ·{' '}
                      {tx.hinh_thuc_quy === 'TienMat' ? 'Tiền mặt' : 'Ngân hàng'}
                    </Text>
                    <Text style={typography.caption} numberOfLines={2}>
                      {tx.dien_giai || tx.ma_chung_tu_goc || tx.ma_giao_dich_quy}
                    </Text>
                    <Text style={typography.caption}>{tx.ngay_ghi_so}</Text>
                  </View>
                  <View style={styles.txRight}>
                    <Text
                      style={[
                        typography.tabular,
                        { color: inflow ? colors.stEmptyInk : colors.stServingInk },
                      ]}
                    >
                      {inflow ? '+' : '−'}
                      {formatVnd(tx.so_tien)}
                    </Text>
                    <Text style={typography.caption}>Dư {formatVnd(tx.so_du_quy_sau_gd)}</Text>
                  </View>
                </View>
              );
            })}
          </ScrollableFrame>
        )}
      </AppCard>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[3],
  },
  heroCard: {
    backgroundColor: colors.chrome,
    borderRadius: radius.xl,
    padding: spacing[4],
    gap: spacing[3],
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
  },
  inlineRowFlex: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
  },
  flexText: {
    flex: 1,
    flexShrink: 1,
  },
  walletSplit: {
    flexDirection: 'row',
    gap: spacing[2],
    paddingTop: spacing[2],
    borderTopWidth: 1,
    borderTopColor: colors.chromeLine,
  },
  walletBox: {
    flex: 1,
    backgroundColor: colors.chromeRaised,
    borderRadius: radius.lg,
    padding: spacing[3],
    gap: 4,
  },
  pnlRow: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  pnlHalf: {
    flex: 1,
    gap: 4,
  },
  profitCard: {
    gap: spacing[1],
  },
  ledgerCard: {
    gap: spacing[3],
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[3],
    paddingTop: spacing[2],
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  txIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  txInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  txRight: {
    flexShrink: 0,
    alignItems: 'flex-end',
    gap: 2,
  },
});
