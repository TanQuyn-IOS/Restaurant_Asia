import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Banknote, CheckCircle2, Clock, Wallet } from 'lucide-react-native';
import type { DatabaseSnapshot, RoleCode } from '@/types/database';
import { formatVnd } from '@/domain/businessRules';
import {
  calculateMobilePayrollSummary,
  canSettlePayrollRole,
  getAvailablePayrollMonths,
  getStaffPositionLabel,
  type SettlePayrollInput,
} from '@/domain/managementRules';
import { confirmActionDialog } from '@/services/confirmDialog';
import { colors, radius, spacing, touchTarget, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { ScrollableFrame } from '@/components/ui/ScrollableFrame';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface PayrollSectionProps {
  snapshot: DatabaseSnapshot;
  role: RoleCode | undefined | null;
  currentStaffId: string | null;
  canViewAllStaff: boolean;
  onSettlePayroll: (payload: SettlePayrollInput) => Promise<{ ok: boolean; message: string }>;
}

export function PayrollSection({
  snapshot,
  role,
  currentStaffId,
  canViewAllStaff,
  onSettlePayroll,
}: PayrollSectionProps) {
  const months = useMemo(() => getAvailablePayrollMonths(snapshot), [snapshot]);
  const [selectedMonth, setSelectedMonth] = useState<string>(months[0] ?? '2026-11');
  const [fundChannel, setFundChannel] = useState<'TienMat' | 'TaiKhoanNganHang'>('TaiKhoanNganHang');
  const [settling, setSettling] = useState(false);

  useEffect(() => {
    if (months.length > 0 && !months.includes(selectedMonth)) {
      setSelectedMonth(months[0]);
    }
  }, [months, selectedMonth]);

  const summary = useMemo(
    () => calculateMobilePayrollSummary(snapshot, selectedMonth),
    [snapshot, selectedMonth],
  );

  const visibleRows = useMemo(() => {
    if (canViewAllStaff) return summary.rows;
    if (!currentStaffId) return [];
    return summary.rows.filter((r) => r.maNhanVien === currentStaffId);
  }, [summary.rows, canViewAllStaff, currentStaffId]);

  const canSettle = canSettlePayrollRole(role);
  const unpaidTotal = useMemo(
    () =>
      summary.rows
        .filter((r) => !r.paidAt && (r.totalShifts > 0 || r.maBangLuong !== null))
        .reduce((sum, r) => sum + r.netPay, 0),
    [summary.rows],
  );

  const handleSettle = () => {
    confirmActionDialog({
      title: `Chốt bảng lương ${selectedMonth}`,
      message: `Xác nhận chi trả lương kỳ ${selectedMonth} cho ${summary.unpaidCount} nhân sự chưa thanh toán (tổng ${formatVnd(unpaidTotal)})? Hệ thống sẽ ghi nhận ngày chi trả và tự động hạch toán ChiLuong vào sổ quỹ.`,
      confirmText: 'Chốt & Chi trả',
      onConfirm: () => {
        setSettling(true);
        onSettlePayroll({
          thang_nam: selectedMonth,
          hinh_thuc_quy: fundChannel,
        }).finally(() => setSettling(false));
      },
    });
  };

  return (
    <View style={styles.container}>
      {/* Chọn kỳ lương YYYY-MM */}
      <View style={styles.monthRow}>
        {months.map((m) => (
          <Pressable
            key={m}
            onPress={() => setSelectedMonth(m)}
            style={[styles.monthChip, selectedMonth === m && styles.monthChipActive]}
            accessibilityRole="button"
          >
            <Text style={[typography.captionBold, selectedMonth === m && { color: colors.white }]}>
              Kỳ {m}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Tổng quan lương kỳ (thuần dữ liệu HR — không lộ doanh thu/sổ quỹ FR-19) */}
      <AppCard warm accentColor={colors.gold} style={styles.summaryCard}>
        <View style={styles.rowBetween}>
          <View style={styles.flexOne}>
            <Text style={typography.captionBold}>
              {canViewAllStaff ? `TỔNG QUỸ LƯƠNG THỰC LĨNH · ${selectedMonth}` : `LƯƠNG THỰC LĨNH CỦA BẠN · ${selectedMonth}`}
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={[typography.hero, { color: colors.ink }]}
            >
              {formatVnd(
                canViewAllStaff
                  ? summary.totalNetPay
                  : visibleRows.reduce((s, r) => s + r.netPay, 0),
              )}
            </Text>
          </View>
          <StatusBadge
            label={summary.allPaid ? 'Đã chi trả đủ' : `Chưa chi ${summary.unpaidCount} NV`}
            tone={summary.allPaid ? 'empty' : 'booked'}
          />
        </View>

        <View style={styles.kpiRow}>
          <View style={styles.kpiBox}>
            <Text style={typography.caption}>Tổng số ca</Text>
            <Text style={typography.tabular}>
              {canViewAllStaff
                ? `${summary.totalShifts} ca (${summary.totalHours}g)`
                : `${visibleRows[0]?.totalShifts ?? 0} ca (${visibleRows[0]?.exactHours ?? 0}g)`}
            </Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={typography.caption}>Khấu trừ nghỉ</Text>
            <Text style={[typography.tabular, { color: colors.stServingInk }]}>
              −
              {formatVnd(
                canViewAllStaff
                  ? summary.totalDeduction
                  : visibleRows.reduce((s, r) => s + r.leaveDeduction, 0),
              )}
            </Text>
          </View>
        </View>

        {canSettle && summary.unpaidCount > 0 ? (
          <View style={styles.settleBox}>
            {role === 'Owner' ? (
              <View style={styles.channelRow}>
                {(['TaiKhoanNganHang', 'TienMat'] as const).map((ch) => (
                  <Pressable
                    key={ch}
                    onPress={() => setFundChannel(ch)}
                    style={[styles.channelChip, fundChannel === ch && styles.channelChipActive]}
                  >
                    <Text
                      style={[
                        typography.captionBold,
                        fundChannel === ch && { color: colors.white },
                      ]}
                    >
                      {ch === 'TaiKhoanNganHang' ? 'Chi qua Ngân hàng' : 'Chi Tiền mặt'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            <AppButton
              label={`Chốt & chi trả lương ${selectedMonth} (${formatVnd(unpaidTotal)})`}
              variant="primary"
              compact
              loading={settling}
              icon={<Banknote size={15} color={colors.white} />}
              onPress={handleSettle}
              fullWidth
            />
          </View>
        ) : null}
      </AppCard>

      {visibleRows.length === 0 ? (
        <EmptyState
          icon={<Wallet size={24} color={colors.inkMuted} />}
          title="Chưa có dữ liệu bảng lương"
          description={`Chưa có ca trực hoặc phiếu lương nào cho kỳ ${selectedMonth}.`}
        />
      ) : (
        <ScrollableFrame
          title={`CHI TIẾT BẢNG LƯƠNG THÁNG ${selectedMonth}`}
          itemCount={visibleRows.length}
          maxHeight={420}
        >
          {visibleRows.map((row) => (
            <AppCard
              key={row.maNhanVien}
              accentColor={row.paidAt ? colors.stEmpty : colors.stBooked}
              style={styles.rowCard}
            >
              <View style={styles.rowBetween}>
                <View style={styles.flexOne}>
                  <Text style={typography.h3}>{row.hoTen}</Text>
                  <Text style={typography.caption}>
                    {row.maNhanVien} · {getStaffPositionLabel(row.chucVu)}
                  </Text>
                </View>
                <StatusBadge
                  label={row.paidAt ? 'Đã chi trả' : 'Chưa chi trả'}
                  tone={row.paidAt ? 'empty' : 'booked'}
                />
              </View>

              <View style={styles.shiftDetail}>
                <View style={styles.inlineRow}>
                  <Clock size={13} color={colors.inkMuted} />
                  <Text style={typography.caption}>
                    {row.totalShifts} ca ({row.exactHours}g) · Sáng {row.shiftsMorning} / Chiều{' '}
                    {row.shiftsAfternoon} / Tối {row.shiftsEvening}
                  </Text>
                </View>
                {row.leaveDays > 0 ? (
                  <Text style={[typography.caption, { color: colors.stServingInk }]}>
                    Nghỉ phép đồng bộ: {row.leaveDays} ca (−{formatVnd(row.leaveDeduction)})
                  </Text>
                ) : null}
              </View>

              <View style={styles.payFooter}>
                <View>
                  <Text style={typography.caption}>
                    Gốc {formatVnd(row.grossPay)}
                    {row.allowance > 0 ? ` · Phụ cấp +${formatVnd(row.allowance)}` : ''}
                  </Text>
                  {row.paidAt ? (
                    <View style={styles.inlineRow}>
                      <CheckCircle2 size={12} color={colors.stEmptyInk} />
                      <Text style={[typography.caption, { color: colors.stEmptyInk }]}>
                        Chi trả: {row.paidAt.slice(0, 16)}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[typography.metric, { color: colors.primary }]}>
                  {formatVnd(row.netPay)}
                </Text>
              </View>
            </AppCard>
          ))}
        </ScrollableFrame>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[3],
  },
  monthRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
  },
  monthChip: {
    minHeight: 36,
    paddingHorizontal: spacing[3],
    borderRadius: radius.pill,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthChipActive: {
    backgroundColor: colors.chrome,
    borderColor: colors.chrome,
  },
  summaryCard: {
    gap: spacing[3],
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  kpiBox: {
    flex: 1,
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing[2],
    gap: 2,
  },
  settleBox: {
    gap: spacing[2],
    paddingTop: spacing[2],
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  channelRow: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  channelChip: {
    flex: 1,
    minHeight: touchTarget.compactHeight - 6,
    borderRadius: radius.pill,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[2],
  },
  channelChipActive: {
    backgroundColor: colors.chrome,
    borderColor: colors.chrome,
  },
  rowCard: {
    gap: spacing[2],
  },
  shiftDetail: {
    backgroundColor: colors.paperWarm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing[2],
    gap: 2,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
  },
  payFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
    paddingTop: spacing[1],
  },
});
