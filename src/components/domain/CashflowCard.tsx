import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ArrowDownLeft, ArrowUpRight, Landmark, TrendingUp, Wallet } from 'lucide-react-native';
import type { SoQuyDongTien } from '@/types/database';
import {
  getCashflowTypeLabel,
  isCashflowInflow,
  type CashflowSummary,
} from '@/domain/ownerFinance';
import { formatVnd } from '@/domain/businessRules';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { AppCard } from '@/components/ui/AppCard';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface CashflowCardProps {
  summary: CashflowSummary;
  entries: SoQuyDongTien[];
}

export function CashflowCard({ summary, entries }: CashflowCardProps) {
  const recentEntries = [...entries]
    .sort((a, b) => b.ngay_ghi_so.localeCompare(a.ngay_ghi_so))
    .slice(0, 12);

  return (
    <View style={styles.container}>
      {/* Thẻ tổng số dư Sổ quỹ (Chrome sang trọng + tách Tiền mặt / Ngân hàng) */}
      <View style={styles.heroCard}>
        <View style={styles.rowBetween}>
          <Text style={[typography.captionBold, { color: colors.chromeMuted }]}>
            TỔNG SỐ DƯ SỔ QUỸ CHỦ NHÀ HÀNG
          </Text>
          <StatusBadge label="Độc quyền Owner" tone="gold" />
        </View>
        <Text style={[typography.hero, { color: colors.goldBright }]}>
          {formatVnd(summary.totalBalance)}
        </Text>

        {/* Tách 2 kênh quỹ Tiền mặt & Ngân hàng */}
        <View style={styles.walletSplit}>
          <View style={styles.walletBox}>
            <View style={styles.inlineRow}>
              <Wallet size={15} color={colors.goldBright} />
              <Text style={[typography.caption, { color: colors.chromeMuted }]}>Tiền mặt tại két</Text>
            </View>
            <Text style={[typography.tabular, { color: colors.white }]}>
              {formatVnd(summary.cashBalance)}
            </Text>
            <Text style={[typography.caption, { color: colors.chromeMuted }]}>
              +{formatVnd(summary.cashIn)} / −{formatVnd(summary.cashOut)}
            </Text>
          </View>

          <View style={styles.walletBox}>
            <View style={styles.inlineRow}>
              <Landmark size={15} color={colors.goldBright} />
              <Text style={[typography.caption, { color: colors.chromeMuted }]}>Tài khoản NH</Text>
            </View>
            <Text style={[typography.tabular, { color: colors.white }]}>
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
          <View style={styles.inlineRow}>
            <TrendingUp size={18} color={colors.goldInk} />
            <Text style={typography.smallBold}>Lợi nhuận ròng sổ quỹ</Text>
          </View>
          <StatusBadge
            label={`Biên ${summary.profitMarginPct}%`}
            tone={summary.netProfit >= 0 ? 'empty' : 'serving'}
          />
        </View>
        <Text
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

      {/* Bút toán Sổ quỹ gần nhất */}
      <AppCard style={styles.ledgerCard}>
        <Text style={typography.h3}>Bút toán Sổ quỹ gần nhất ({entries.length})</Text>
        {recentEntries.length === 0 ? (
          <Text style={typography.caption}>Chưa có bút toán dòng tiền nào được ghi nhận.</Text>
        ) : (
          recentEntries.map((tx) => {
            const inflow = isCashflowInflow(tx.loai_thu_chi);
            return (
              <View key={tx.ma_giao_dich_quy} style={styles.txRow}>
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
          })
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
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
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
    gap: 2,
  },
  txRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
});
