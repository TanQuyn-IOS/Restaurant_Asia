import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CalendarOff, Check, Plus, UserCheck, X } from 'lucide-react-native';
import type { DatabaseSnapshot, LeaveApprovalStatus, LeaveThreeState } from '@/types/database';
import { classifyLeaveThreeState } from '@/domain/businessRules';
import { colors, radius, spacing, touchTarget, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterSelectPanel } from '@/components/ui/FilterSelectPanel';
import { ScrollableFrame } from '@/components/ui/ScrollableFrame';
import { StatusBadge, type BadgeTone } from '@/components/ui/StatusBadge';

interface LeaveThreeStateSectionProps {
  snapshot: DatabaseSnapshot;
  canApproveLeaves: boolean;
  onOpenCreateModal: () => void;
  onDecideLeave: (maDonNghi: string, decision: 'DaDuyet' | 'TuChoi') => void;
}

const THREE_STATE_TABS: { id: LeaveThreeState; label: string }[] = [
  { id: 'DaNghi', label: 'Đã nghỉ' },
  { id: 'DangNghi', label: 'Đang nghỉ' },
  { id: 'SapNghi', label: 'Sắp nghỉ' },
];

const APPROVAL_META: Record<LeaveApprovalStatus, { label: string; tone: BadgeTone }> = {
  ChoDuyet: { label: 'Chờ duyệt', tone: 'booked' },
  DaDuyet: { label: 'Đã duyệt', tone: 'empty' },
  TuChoi: { label: 'Từ chối', tone: 'serving' },
};

export function LeaveThreeStateSection({
  snapshot,
  canApproveLeaves,
  onOpenCreateModal,
  onDecideLeave,
}: LeaveThreeStateSectionProps) {
  const [selectedState, setSelectedState] = useState<'ALL' | LeaveThreeState>('ALL');
  const [approvalFilter, setApprovalFilter] = useState<'ALL' | LeaveApprovalStatus>('ALL');

  const staffMap = useMemo(
    () => new Map(snapshot.tbl_nhan_vien.map((nv) => [nv.ma_nhan_vien, nv])),
    [snapshot.tbl_nhan_vien],
  );
  const shiftMap = useMemo(
    () => new Map(snapshot.tbl_ca_lam_viec.map((c) => [c.ma_ca, c])),
    [snapshot.tbl_ca_lam_viec],
  );

  const grouped = useMemo(() => {
    const map: Record<LeaveThreeState, typeof snapshot.tbl_don_nghi_phep> = {
      DaNghi: [],
      DangNghi: [],
      SapNghi: [],
    };
    for (const don of snapshot.tbl_don_nghi_phep) {
      const bucket = don.trang_thai_nghi || classifyLeaveThreeState(don.ngay_nghi);
      map[bucket].push(don);
    }
    return map;
  }, [snapshot.tbl_don_nghi_phep]);

  const activeLeaves = useMemo(() => {
    const base =
      selectedState === 'ALL' ? snapshot.tbl_don_nghi_phep : grouped[selectedState];
    return base.filter((don) =>
      approvalFilter === 'ALL' ? true : don.trang_thai_duyet === approvalFilter,
    );
  }, [selectedState, approvalFilter, snapshot.tbl_don_nghi_phep, grouped]);

  const leaveFilterGroups = useMemo(
    () => [
      {
        id: 'leave-time-bucket',
        label: 'Thời điểm nghỉ (FR-21)',
        value: selectedState,
        defaultValue: 'ALL',
        onChange: (v: string) => setSelectedState(v as 'ALL' | LeaveThreeState),
        options: [
          {
            value: 'ALL',
            label: 'Tất cả thời điểm',
            badgeText: `${snapshot.tbl_don_nghi_phep.length}`,
          },
          ...THREE_STATE_TABS.map((t) => ({
            value: t.id,
            label: t.label,
            badgeText: `${grouped[t.id].length}`,
          })),
        ],
      },
      {
        id: 'leave-approval',
        label: 'Trạng thái phê duyệt',
        value: approvalFilter,
        defaultValue: 'ALL',
        onChange: (v: string) => setApprovalFilter(v as 'ALL' | LeaveApprovalStatus),
        options: [
          { value: 'ALL', label: 'Mọi trạng thái duyệt' },
          { value: 'ChoDuyet', label: 'Chờ duyệt' },
          { value: 'DaDuyet', label: 'Đã duyệt' },
          { value: 'TuChoi', label: 'Từ chối' },
        ],
      },
    ],
    [selectedState, approvalFilter, snapshot.tbl_don_nghi_phep.length, grouped],
  );

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <Text style={typography.h3}>Nghỉ phép 3 trạng thái (FR-21)</Text>
          <Text style={typography.caption}>
            Tự động phân nhóm Đã – Đang – Sắp nghỉ và gán người trực thay ca khi duyệt.
          </Text>
        </View>
        <AppButton
          label="Tạo đơn"
          variant="primary"
          compact
          icon={<Plus size={15} color={colors.white} />}
          onPress={onOpenCreateModal}
        />
      </View>

      {/* Panel Chọn & Lọc 3 trạng thái + tình trạng duyệt */}
      <FilterSelectPanel
        summaryPrefix="Chọn & lọc đơn nghỉ phép"
        panelTitle="LỌC NHÓM NGHỈ PHÉP & TRẠNG THÁI DUYỆT"
        groups={leaveFilterGroups}
        resultCountLabel={`${activeLeaves.length} đơn`}
        onResetAll={() => {
          setSelectedState('ALL');
          setApprovalFilter('ALL');
        }}
      />

      {activeLeaves.length === 0 ? (
        <EmptyState
          icon={<CalendarOff size={24} color={colors.inkMuted} />}
          title="Không có đơn nghỉ phép phù hợp"
          description="Bấm 'Tạo đơn' để gửi đơn xin nghỉ mới hoặc đặt lại bộ lọc."
          actionLabel="Tạo đơn xin nghỉ"
          onAction={onOpenCreateModal}
        />
      ) : (
        <ScrollableFrame
          title="KHUNG DANH SÁCH ĐƠN NGHỈ PHÉP"
          itemCount={activeLeaves.length}
          maxHeight={420}
        >
          {activeLeaves.map((don) => {
            const nv = staffMap.get(don.ma_nhan_vien);
            const cover = don.ma_nv_thay_ca ? staffMap.get(don.ma_nv_thay_ca) : undefined;
            const ca = shiftMap.get(don.ma_ca_nghi);
            const approval = APPROVAL_META[don.trang_thai_duyet];

            return (
              <AppCard
                key={don.ma_don_nghi}
                accentColor={
                  don.trang_thai_duyet === 'DaDuyet'
                    ? colors.stEmpty
                    : don.trang_thai_duyet === 'TuChoi'
                      ? colors.stServing
                      : colors.stBooked
                }
                style={styles.card}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.headerLeft}>
                    <Text style={typography.h3}>{nv?.ho_ten ?? don.ma_nhan_vien}</Text>
                    <Text style={typography.caption}>
                      {don.ma_don_nghi} · Ngày nghỉ {don.ngay_nghi} · {ca?.ten_ca ?? don.ma_ca_nghi}
                    </Text>
                  </View>
                  <StatusBadge label={approval.label} tone={approval.tone} />
                </View>

                <Text style={typography.small}>{don.ly_do}</Text>

                <View style={styles.coverBox}>
                  <UserCheck size={15} color={cover ? colors.stEmpty : colors.stBooked} />
                  <Text style={[typography.caption, { flex: 1 }]}>
                    Người trực thay ca:{' '}
                    <Text style={typography.captionBold}>
                      {cover ? cover.ho_ten : 'Chưa đề xuất nhân viên thay ca'}
                    </Text>
                  </Text>
                </View>

                {canApproveLeaves && don.trang_thai_duyet === 'ChoDuyet' ? (
                  <View style={styles.decisionRow}>
                    <AppButton
                      label="Từ chối"
                      variant="danger"
                      compact
                      icon={<X size={15} color={colors.white} />}
                      onPress={() => onDecideLeave(don.ma_don_nghi, 'TuChoi')}
                      style={styles.flexBtn}
                    />
                    <AppButton
                      label="Phê duyệt & gán thay ca"
                      variant="success"
                      compact
                      icon={<Check size={15} color={colors.white} />}
                      onPress={() => onDecideLeave(don.ma_don_nghi, 'DaDuyet')}
                      style={styles.flexBtn}
                    />
                  </View>
                ) : null}
              </AppCard>
            );
          })}
        </ScrollableFrame>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[3],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  headerLeft: {
    flex: 1,
    gap: 2,
  },
  stateRow: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  stateChip: {
    flex: 1,
    minHeight: touchTarget.compactHeight,
    borderRadius: radius.lg,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[2],
  },
  stateChipActive: {
    backgroundColor: colors.chrome,
    borderColor: colors.chrome,
  },
  list: {
    gap: spacing[3],
  },
  card: {
    gap: spacing[2],
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  coverBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    backgroundColor: colors.sunken,
    borderRadius: radius.md,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
  },
  decisionRow: {
    flexDirection: 'row',
    gap: spacing[2],
    paddingTop: spacing[1],
  },
  flexBtn: {
    flex: 1,
  },
});
