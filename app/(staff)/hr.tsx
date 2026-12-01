import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Users } from 'lucide-react-native';
import { useMobileStore } from '@/store/useMobileStore';
import { colors, radius, spacing, touchTarget, typography } from '@/theme/tokens';
import { SkeletonLoader } from '@/components/ui/SkeletonLoader';
import { ShiftScheduleSection } from '@/components/domain/ShiftScheduleSection';
import { LeaveThreeStateSection } from '@/components/domain/LeaveThreeStateSection';
import { PayrollSection } from '@/components/domain/PayrollSection';
import { AssignShiftModal } from '@/components/domain/AssignShiftModal';
import { CreateLeaveModal } from '@/components/domain/CreateLeaveModal';
import { ManageHrCatalogModal } from '@/components/domain/ManageHrCatalogModal';

type HrTab = 'SHIFTS' | 'LEAVES' | 'PAYROLL';

export default function HrScheduleScreen() {
  const snapshot = useMobileStore((s) => s.snapshot);
  const authUser = useMobileStore((s) => s.authUser);
  const hasLoadedSnapshot = useMobileStore((s) => s.hasLoadedSnapshot);
  const refreshStateFromServer = useMobileStore((s) => s.refreshStateFromServer);
  const assignStaffShift = useMobileStore((s) => s.assignStaffShift);
  const toggleShiftCheckInOut = useMobileStore((s) => s.toggleShiftCheckInOut);
  const submitLeaveRequest = useMobileStore((s) => s.submitLeaveRequest);
  const approveOrRejectLeave = useMobileStore((s) => s.approveOrRejectLeave);
  const upsertStaff = useMobileStore((s) => s.upsertStaff);
  const upsertShiftDefinition = useMobileStore((s) => s.upsertShiftDefinition);
  const settleMonthlyPayroll = useMobileStore((s) => s.settleMonthlyPayroll);

  const [activeTab, setActiveTab] = useState<HrTab>('SHIFTS');
  const [refreshing, setRefreshing] = useState(false);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);

  const canManageHr =
    authUser?.role === 'HR' || authUser?.role === 'Manager' || authUser?.role === 'Owner';

  const summary = useMemo(() => {
    const activeShifts = snapshot.tbl_phan_cong_ca.filter((p) => p.trang_thai_ca === 'DangTruc').length;
    const pendingLeaves = snapshot.tbl_don_nghi_phep.filter((d) => d.trang_thai_duyet === 'ChoDuyet').length;
    return {
      totalStaff: snapshot.tbl_nhan_vien.length,
      activeShifts,
      pendingLeaves,
    };
  }, [snapshot.tbl_nhan_vien, snapshot.tbl_phan_cong_ca, snapshot.tbl_don_nghi_phep]);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshStateFromServer(true);
    setRefreshing(false);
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
          <Users size={20} color={colors.gold} />
          <Text style={[typography.h1, { flex: 1 }]}>Nhân sự & Ca trực</Text>
        </View>
        <Text style={[typography.caption, { color: colors.inkMuted }]}>
          Lịch phân công (Ca nào – Giờ nào – Khu vực nào), chấm công Check-in/out & Nghỉ phép 3
          trạng thái.
        </Text>
      </View>

      {/* Dải KPI nhanh */}
      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, { backgroundColor: colors.stEmptySoft }]}>
          <Text style={[typography.metric, { color: colors.stEmptyInk }]}>
            {summary.activeShifts}
          </Text>
          <Text style={[typography.caption, { color: colors.stEmptyInk }]}>Đang trực ca</Text>
        </View>
        <View style={[styles.kpiCard, { backgroundColor: colors.stBookedSoft }]}>
          <Text style={[typography.metric, { color: colors.stBookedInk }]}>
            {summary.pendingLeaves}
          </Text>
          <Text style={[typography.caption, { color: colors.stBookedInk }]}>Đơn chờ duyệt</Text>
        </View>
        <View style={[styles.kpiCard, { backgroundColor: colors.sunken }]}>
          <Text style={[typography.metric, { color: colors.ink }]}>{summary.totalStaff}</Text>
          <Text style={typography.caption}>Nhân sự</Text>
        </View>
      </View>

      {/* Chuyển mục Lịch phân ca / Nghỉ phép / Bảng lương */}
      <View style={styles.segmentRow}>
        <Pressable
          onPress={() => setActiveTab('SHIFTS')}
          style={[styles.segmentBtn, activeTab === 'SHIFTS' && styles.segmentBtnActive]}
          accessibilityRole="button"
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.82}
            style={[typography.captionBold, activeTab === 'SHIFTS' && { color: colors.white }]}
          >
            Lịch ca
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setActiveTab('LEAVES')}
          style={[styles.segmentBtn, activeTab === 'LEAVES' && styles.segmentBtnActive]}
          accessibilityRole="button"
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.82}
            style={[typography.captionBold, activeTab === 'LEAVES' && { color: colors.white }]}
          >
            Nghỉ phép ({snapshot.tbl_don_nghi_phep.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setActiveTab('PAYROLL')}
          style={[styles.segmentBtn, activeTab === 'PAYROLL' && styles.segmentBtnActive]}
          accessibilityRole="button"
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.82}
            style={[typography.captionBold, activeTab === 'PAYROLL' && { color: colors.white }]}
          >
            Bảng lương
          </Text>
        </Pressable>
      </View>

      {!hasLoadedSnapshot ? (
        <SkeletonLoader lines={4} height={120} />
      ) : activeTab === 'SHIFTS' ? (
        <ShiftScheduleSection
          snapshot={snapshot}
          currentStaffId={authUser?.ma_nhan_vien ?? null}
          canManageShifts={canManageHr}
          onCheckInOut={toggleShiftCheckInOut}
          onOpenAssignModal={() => setAssignModalOpen(true)}
          onOpenCatalogModal={canManageHr ? () => setCatalogModalOpen(true) : undefined}
        />
      ) : activeTab === 'LEAVES' ? (
        <LeaveThreeStateSection
          snapshot={snapshot}
          canApproveLeaves={canManageHr}
          onOpenCreateModal={() => setLeaveModalOpen(true)}
          onDecideLeave={approveOrRejectLeave}
        />
      ) : (
        <PayrollSection
          snapshot={snapshot}
          role={authUser?.role}
          currentStaffId={authUser?.ma_nhan_vien ?? null}
          canViewAllStaff={canManageHr}
          onSettlePayroll={settleMonthlyPayroll}
        />
      )}

      <AssignShiftModal
        visible={assignModalOpen}
        snapshot={snapshot}
        onClose={() => setAssignModalOpen(false)}
        onConfirm={assignStaffShift}
      />

      <CreateLeaveModal
        visible={leaveModalOpen}
        snapshot={snapshot}
        defaultStaffId={authUser?.ma_nhan_vien ?? null}
        canChooseAnyStaff={canManageHr}
        onClose={() => setLeaveModalOpen(false)}
        onConfirm={submitLeaveRequest}
      />

      <ManageHrCatalogModal
        visible={catalogModalOpen}
        snapshot={snapshot}
        actorRole={authUser?.role}
        onClose={() => setCatalogModalOpen(false)}
        onUpsertStaff={upsertStaff}
        onUpsertShiftDefinition={upsertShiftDefinition}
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
  kpiRow: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  kpiCard: {
    flex: 1,
    borderRadius: radius.lg,
    paddingVertical: spacing[3],
    alignItems: 'center',
    gap: 2,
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
});
