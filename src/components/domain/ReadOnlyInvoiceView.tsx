import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Lock,
  ReceiptText,
  ShieldAlert,
} from 'lucide-react-native';
import type { CashierInvoiceItem } from '@/domain/cashierRules';
import { getPaymentMethodLabel } from '@/domain/cashierRules';
import { formatVnd, getCustomerGroupLabel } from '@/domain/businessRules';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { ScrollableFrame } from '@/components/ui/ScrollableFrame';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface ReadOnlyInvoiceViewProps {
  item: CashierInvoiceItem;
  canPay: boolean;
  testingGuard: boolean;
  guardFeedback: { status: number; message: string } | null;
  onTestGuard403: () => void;
  onOpenPayment: () => void;
}

export function ReadOnlyInvoiceView({
  item,
  canPay,
  testingGuard,
  guardFeedback,
  onTestGuard403,
  onOpenPayment,
}: ReadOnlyInvoiceViewProps) {
  const { invoice, completedLines, bill, paymentTx } = item;
  const isPaid = invoice.trang_thai_tt === 'DaThanhToan';

  return (
    <AppCard
      accentColor={isPaid ? colors.stEmpty : colors.stBilling}
      style={styles.card}
    >
      {/* Header hóa đơn */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <View style={styles.inlineRow}>
            <ReceiptText size={18} color={isPaid ? colors.stEmpty : colors.stBilling} />
            <Text style={[typography.h3, styles.flexText]}>{item.tableName}</Text>
          </View>
          <Text style={typography.caption}>
            {invoice.ma_hoa_don} · {item.maOrder} · {getCustomerGroupLabel(item.customerGroup)}
          </Text>
          {item.mergedTableNames.length > 0 ? (
            <Text style={[typography.caption, { color: colors.infoInk }]}>
              Ghép bàn: {item.mergedTableNames.join(', ')} ({item.totalSeats} ghế)
            </Text>
          ) : null}
        </View>
        <StatusBadge
          label={isPaid ? 'Đã thanh toán' : 'Chờ thu tiền'}
          tone={isPaid ? 'empty' : 'billing'}
        />
      </View>

      {/* Dải niêm phong Chế độ Chỉ đọc FR-17 */}
      <View style={styles.readOnlyBanner}>
        <Lock size={15} color={colors.stServingInk} />
        <Text style={[typography.captionBold, styles.readOnlyText]}>
          CHẾ ĐỘ CHỈ ĐỌC (READ-ONLY · FR-17): Khóa thêm, sửa và xóa món tại quầy Thu ngân
        </Text>
      </View>

      {/* Thông tin khách hàng / pháp nhân VAT */}
      {item.customer ? (
        <View style={styles.metaStrip}>
          <Text style={typography.caption}>
            Khách: <Text style={typography.captionBold}>{item.customer.ho_ten}</Text>
            {item.customer.hang_the !== 'Standard' ? ` · Thẻ ${item.customer.hang_the}` : ''}
          </Text>
          {invoice.xuat_vat || item.khachDoan ? (
            <View style={styles.inlineRow}>
              <Building2 size={13} color={colors.goldInk} />
              <Text style={[typography.caption, styles.flexText, { color: colors.goldInk }]}>
                VAT: {invoice.ten_cong_ty_vat || item.khachDoan?.ten_cong_ty || 'Khách đoàn'} · MST{' '}
                {invoice.ma_so_thue_vat || item.khachDoan?.ma_so_thue || 'chưa nhập'}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Danh sách món đã hoàn thành (FR-15) — khung cuộn gọn khi bàn gọi nhiều món */}
      <View style={styles.linesBlock}>
        <Text style={[typography.captionBold, styles.sectionLabel]}>
          MÓN ĐÃ HOÀN THÀNH ({completedLines.length} dòng)
        </Text>
        {completedLines.length === 0 ? (
          <Text style={typography.caption}>
            Hóa đơn đã chốt với tổng tiền món {formatVnd(invoice.tong_tien_mon)}.
          </Text>
        ) : (
          <ScrollableFrame
            tone="plain"
            maxHeight={185}
            contentPadding={spacing[2]}
            contentGap={spacing[1]}
            itemCount={completedLines.length}
            scrollHintThreshold={3}
          >
            {completedLines.map((line, idx) => (
              <View
                key={line.item.ma_chi_tiet_order}
                style={[
                  styles.lineRow,
                  idx === completedLines.length - 1 && { borderBottomWidth: 0 },
                ]}
              >
                <Text style={[typography.small, styles.dishName]} numberOfLines={2}>
                  {line.dishName} <Text style={typography.captionBold}>×{line.item.so_luong}</Text>
                </Text>
                <Text style={[typography.tabular, styles.calcValue]}>
                  {formatVnd(line.lineTotal)}
                </Text>
              </View>
            ))}
          </ScrollableFrame>
        )}
      </View>

      {/* Bảng tính đối trừ cọc + giảm VIP + VAT 8% */}
      <View style={styles.calcBox}>
        <View style={styles.calcRow}>
          <Text style={[typography.small, styles.calcLabel]}>Tổng tiền món hoàn thành</Text>
          <Text style={[typography.tabular, styles.calcValue]}>
            {formatVnd(invoice.tong_tien_mon)}
          </Text>
        </View>
        {invoice.tien_giam_gia > 0 ? (
          <View style={styles.calcRow}>
            <Text style={[typography.small, styles.calcLabel, { color: colors.goldInk }]}>
              Chiết khấu thành viên ({Math.round(bill.tyLeGiamVip * 100)}%)
            </Text>
            <Text style={[typography.tabular, styles.calcValue, { color: colors.goldInk }]}>
              −{formatVnd(invoice.tien_giam_gia)}
            </Text>
          </View>
        ) : null}
        <View style={styles.calcRow}>
          <Text style={[typography.small, styles.calcLabel]}>Thuế GTGT (VAT 8%)</Text>
          <Text style={[typography.tabular, styles.calcValue]}>
            +{formatVnd(invoice.tien_thue_vat)}
          </Text>
        </View>
        {invoice.tien_coc_tru > 0 ? (
          <View style={styles.calcRow}>
            <Text style={[typography.small, styles.calcLabel, { color: colors.stEmptyInk }]}>
              Đối trừ tiền đặt cọc
            </Text>
            <Text style={[typography.tabular, styles.calcValue, { color: colors.stEmptyInk }]}>
              −{formatVnd(invoice.tien_coc_tru)}
            </Text>
          </View>
        ) : null}
        <View style={[styles.calcRow, styles.totalRow]}>
          <Text style={[typography.h3, styles.calcLabel]}>Tổng tiền thực thu</Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.72}
            style={[typography.metric, styles.totalValue]}
          >
            {formatVnd(invoice.tong_tien_phai_tra)}
          </Text>
        </View>
      </View>

      {/* Biên lai đã thu HOẶC nút thanh toán + kiểm thử chặn 403 */}
      {isPaid ? (
        <View style={styles.paidBox}>
          <View style={styles.inlineRow}>
            <CheckCircle2 size={16} color={colors.stEmpty} />
            <Text style={[typography.smallBold, styles.flexText, { color: colors.stEmptyInk }]}>
              Đã hoàn tất thu tiền
              {paymentTx ? ` · ${getPaymentMethodLabel(paymentTx.phuong_thuc)}` : ''}
            </Text>
          </View>
          {paymentTx ? (
            <Text style={typography.caption}>
              Mã GD: {paymentTx.ma_giao_dich} · Nhận {formatVnd(paymentTx.so_tien_nhan)}
              {paymentTx.tien_thoi > 0 ? ` · Thối ${formatVnd(paymentTx.tien_thoi)}` : ''}
              {paymentTx.ma_tham_chieu_nh ? ` · Ref ${paymentTx.ma_tham_chieu_nh}` : ''}
            </Text>
          ) : null}
          <Text style={[typography.caption, { color: colors.inkSoft }]}>
            {item.tableReleased
              ? 'Bàn đã được Phục vụ bấm nút DELETE giải phóng về Bàn trống.'
              : 'Đã mở khóa nút DELETE — chờ Phục vụ dọn bàn và giải phóng trên Sơ đồ bàn.'}
          </Text>
        </View>
      ) : (
        <View style={styles.actionsBlock}>
          {canPay ? (
            <AppButton
              label={`Xác nhận thu tiền (${formatVnd(invoice.tong_tien_phai_tra)})`}
              variant="primary"
              icon={<CreditCard size={16} color={colors.white} />}
              onPress={onOpenPayment}
              fullWidth
            />
          ) : null}

          <AppButton
            label={
              testingGuard
                ? 'Đang kiểm tra chốt chặn API...'
                : 'Kiểm thử chốt chặn sửa món (HTTP 403)'
            }
            variant="secondary"
            compact
            loading={testingGuard}
            icon={<ShieldAlert size={15} color={colors.stServing} />}
            onPress={onTestGuard403}
            fullWidth
          />

          {guardFeedback ? (
            <View
              style={[
                styles.guardBox,
                guardFeedback.status === 403 ? styles.guardBoxBlocked : styles.guardBoxWarn,
              ]}
            >
              <Text
                style={[
                  typography.captionBold,
                  {
                    color:
                      guardFeedback.status === 403 ? colors.stServingInk : colors.stBookedInk,
                  },
                ]}
              >
                Phản hồi Backend · HTTP {guardFeedback.status}
              </Text>
              <Text
                style={[
                  typography.caption,
                  {
                    color:
                      guardFeedback.status === 403 ? colors.stServingInk : colors.stBookedInk,
                  },
                ]}
              >
                {guardFeedback.message}
              </Text>
            </View>
          ) : null}
        </View>
      )}
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing[3],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  headerLeft: {
    flex: 1,
    gap: 2,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  readOnlyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    backgroundColor: colors.stServingSoft,
    borderWidth: 1,
    borderColor: colors.stServing,
    borderRadius: radius.md,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
  },
  readOnlyText: {
    flex: 1,
    color: colors.stServingInk,
  },
  metaStrip: {
    backgroundColor: colors.paperWarm,
    borderRadius: radius.md,
    padding: spacing[3],
    gap: spacing[1],
    borderWidth: 1,
    borderColor: colors.line,
  },
  linesBlock: {
    gap: spacing[2],
  },
  sectionLabel: {
    color: colors.inkMuted,
    letterSpacing: 0.4,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
    paddingVertical: spacing[1],
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  dishName: {
    flex: 1,
    color: colors.ink,
  },
  calcBox: {
    backgroundColor: colors.sunken,
    borderRadius: radius.lg,
    padding: spacing[3],
    gap: spacing[2],
  },
  calcRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  calcLabel: {
    flex: 1,
    flexShrink: 1,
  },
  calcValue: {
    flexShrink: 0,
    textAlign: 'right',
  },
  totalRow: {
    paddingTop: spacing[2],
    borderTopWidth: 1,
    borderTopColor: colors.lineStrong,
  },
  totalValue: {
    color: colors.primary,
    flexShrink: 0,
    maxWidth: '58%',
    textAlign: 'right',
  },
  flexText: {
    flex: 1,
    flexShrink: 1,
  },
  paidBox: {
    backgroundColor: colors.stEmptySoft,
    borderRadius: radius.lg,
    padding: spacing[3],
    gap: spacing[1],
    borderWidth: 1,
    borderColor: colors.stEmpty,
  },
  actionsBlock: {
    gap: spacing[2],
  },
  guardBox: {
    borderRadius: radius.md,
    padding: spacing[3],
    borderWidth: 1,
    gap: 2,
  },
  guardBoxBlocked: {
    backgroundColor: colors.stServingSoft,
    borderColor: colors.stServing,
  },
  guardBoxWarn: {
    backgroundColor: colors.stBookedSoft,
    borderColor: colors.stBooked,
  },
});
