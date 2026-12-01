import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CalendarClock, Clock, LogIn, LogOut, MapPin, Plus } from 'lucide-react-native';
import type { DatabaseSnapshot, PhanCongCa } from '@/types/database';
import { colors, radius, spacing, touchTarget, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { StatusBadge, type BadgeTone } from '@/components/ui/StatusBadge';

interface ShiftScheduleSectionProps {
  snapshot: DatabaseSnapshot;
  currentStaffId: string | null;
  canManageShifts: boolean;
  onCheckInOut: (maPhanCong: string) => void;
  onOpenAssignModal: () => void;
}

const SHIFT_STATUS_META: Record<PhanCongCa['trang_thai_ca'], { label: string; tone: BadgeTone }> = {
  ChuaTruc: { label: 'Chưa vào ca', tone: 'booked' },
  DangTruc: { label: 'Đang trực', tone: 'empty' },
  HoanThanh: { label: 'Đã hoàn thành', tone: 'info' },
  VangCoPhep: { label: 'Vắng có phép', tone: 'neutral' },
  VangKhongPhep: { label: 'Vắng không phép', tone: 'serving' },
};

export function ShiftScheduleSection({
  snapshot,
  currentStaffId,
  canManageShifts,
  onCheckInOut,
  onOpenAssignModal,
}: ShiftScheduleSectionProps) {
  const [onlyMine, setOnlyMine] = useState(!canManageShifts);

  const staffMap = useMemo(
    () => new Map(snapshot.tbl_nhan_vien.map((nv) => [nv.ma_nhan_vien, nv])),
    [snapshot.tbl_nhan_vien],
  );
  const shiftMap = useMemo(
    () => new Map(snapshot.tbl_ca_lam_viec.map((c) => [c.ma_ca, c])),
    [snapshot.tbl_ca_lam_viec],
  );
  const areaMap = useMemo(
    () => new Map(snapshot.tbl_khu_vuc.map((k) => [k.ma_khu_vuc, k])),
    [snapshot.tbl_khu_vuc],
  );

  const visibleShifts = useMemo(() => {
    const list =
      onlyMine && currentStaffId
        ? snapshot.tbl_phan_cong_ca.filter((pc) => pc.ma_nhan_vien === currentStaffId)
        : snapshot.tbl_phan_cong_ca;
    return [...list].sort((a, b) => b.ngay_lam_viec.localeCompare(a.ngay_lam_viec));
  }, [snapshot.tbl_phan_cong_ca, onlyMine, currentStaffId]);

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <View style={styles.filterPills}>
          <Pressable
            onPress={() => setOnlyMine(false)}
            style={[styles.pill, !onlyMine && styles.pillActive]}
          >
            <Text style={[typography.captionBold, !onlyMine && { color: colors.white }]}>
              Tất cả ({snapshot.tbl_phan_cong_ca.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setOnlyMine(true)}
            style={[styles.pill, onlyMine && styles.pillActive]}
          >
            <Text style={[typography.captionBold, onlyMine && { color: colors.white }]}>
              Ca của tôi
            </Text>
          </Pressable>
        </View>

        {canManageShifts ? (
          <AppButton
            label="Phân ca"
            variant="primary"
            compact
            icon={<Plus size={15} color={colors.white} />}
            onPress={onOpenAssignModal}
          />
        ) : null}
      </View>

      {visibleShifts.length === 0 ? (
        <EmptyState
          icon={<CalendarClock size={24} color={colors.inkMuted} />}
          title="Chưa có lịch trực phù hợp"
          description={
            onlyMine
              ? 'Bạn chưa có ca trực nào được phân công. Chuyển sang "Tất cả" để xem lịch toàn nhà hàng.'
              : 'Chưa có lịch phân công ca nào trong hệ thống.'
          }
          actionLabel={onlyMine ? 'Xem tất cả ca' : undefined}
          onAction={onlyMine ? () => setOnlyMine(false) : undefined}
        />
      ) : (
        <View style={styles.list}>
          {visibleShifts.map((pc) => {
            const nv = staffMap.get(pc.ma_nhan_vien);
            const ca = shiftMap.get(pc.ma_ca);
            const area = pc.ma_khu_vuc_truc ? areaMap.get(pc.ma_khu_vuc_truc) : undefined;
            const meta = SHIFT_STATUS_META[pc.trang_thai_ca] ?? {
              label: pc.trang_thai_ca,
              tone: 'neutral' as BadgeTone,
            };
            const isOwnShift = Boolean(currentStaffId && pc.ma_nhan_vien === currentStaffId);
            const canClock = canManageShifts || isOwnShift;
            const canCheckIn = canClock && !pc.gio_check_in && pc.trang_thai_ca === 'ChuaTruc';
            const canCheckOut =
              canClock && Boolean(pc.gio_check_in) && !pc.gio_check_out && pc.trang_thai_ca === 'DangTruc';

            return (
              <AppCard
                key={pc.ma_phan_cong}
                accentColor={
                  pc.trang_thai_ca === 'DangTruc'
                    ? colors.stEmpty
                    : pc.trang_thai_ca === 'ChuaTruc'
                      ? colors.stBooked
                      : colors.info
                }
                style={styles.card}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.headerLeft}>
                    <Text style={typography.h3}>{nv?.ho_ten ?? pc.ma_nhan_vien}</Text>
                    <Text style={typography.caption}>
                      {pc.ma_phan_cong} · Ngày {pc.ngay_lam_viec}
                    </Text>
                  </View>
                  <StatusBadge label={meta.label} tone={meta.tone} />
                </View>

                {/* Ca nào – Giờ nào – Khu vực nào */}
                <View style={styles.detailBox}>
                  <View style={styles.inlineRow}>
                    <Clock size={14} color={colors.inkSoft} />
                    <Text style={typography.smallMedium}>
                      {ca
                        ? `${ca.ten_ca} (${ca.gio_bat_dau.slice(0, 5)}–${ca.gio_ket_thuc.slice(0, 5)})`
                        : pc.ma_ca}
                    </Text>
                  </View>
                  <View style={styles.inlineRow}>
                    <MapPin size={14} color={colors.inkMuted} />
                    <Text style={typography.caption}>
                      Khu vực trực: {area?.ten_khu_vuc ?? pc.ma_khu_vuc_truc ?? 'Toàn sảnh'}
                    </Text>
                  </View>
                </View>

                {/* Dấu thời gian chấm công */}
                <View style={styles.clockRow}>
                  <Text style={typography.caption}>
                    Check-in:{' '}
                    <Text style={typography.captionBold}>
                      {pc.gio_check_in ? pc.gio_check_in.slice(11, 16) : '—'}
                    </Text>
                  </Text>
                  <Text style={typography.caption}>
                    Check-out:{' '}
                    <Text style={typography.captionBold}>
                      {pc.gio_check_out ? pc.gio_check_out.slice(11, 16) : '—'}
                    </Text>
                  </Text>
                </View>

                {canCheckIn ? (
                  <AppButton
                    label="Check-in bắt đầu ca"
                    variant="success"
                    compact
                    icon={<LogIn size={15} color={colors.white} />}
                    onPress={() => onCheckInOut(pc.ma_phan_cong)}
                    fullWidth
                  />
                ) : canCheckOut ? (
                  <AppButton
                    label="Check-out kết thúc ca"
                    variant="gold"
                    compact
                    icon={<LogOut size={15} color={colors.white} />}
                    onPress={() => onCheckInOut(pc.ma_phan_cong)}
                    fullWidth
                  />
                ) : null}
              </AppCard>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[3],
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  filterPills: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  pill: {
    minHeight: touchTarget.compactHeight,
    paddingHorizontal: spacing[3],
    borderRadius: radius.pill,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillActive: {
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
  headerLeft: {
    flex: 1,
    gap: 2,
  },
  detailBox: {
    backgroundColor: colors.paperWarm,
    borderRadius: radius.md,
    padding: spacing[3],
    gap: spacing[1],
    borderWidth: 1,
    borderColor: colors.line,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  clockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing[1],
  },
});
