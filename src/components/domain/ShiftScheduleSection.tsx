import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CalendarClock, Clock, LogIn, LogOut, MapPin, Plus, SlidersHorizontal } from 'lucide-react-native';
import type { DatabaseSnapshot, PhanCongCa } from '@/types/database';
import { colors, radius, spacing, touchTarget, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterSelectPanel } from '@/components/ui/FilterSelectPanel';
import { ScrollableFrame } from '@/components/ui/ScrollableFrame';
import { StatusBadge, type BadgeTone } from '@/components/ui/StatusBadge';

interface ShiftScheduleSectionProps {
  snapshot: DatabaseSnapshot;
  currentStaffId: string | null;
  canManageShifts: boolean;
  onCheckInOut: (maPhanCong: string) => void;
  onOpenAssignModal: () => void;
  onOpenCatalogModal?: () => void;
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
  onOpenCatalogModal,
}: ShiftScheduleSectionProps) {
  const [onlyMine, setOnlyMine] = useState(!canManageShifts);
  const [areaFilter, setAreaFilter] = useState<string>('ALL');

  useEffect(() => {
    setOnlyMine(!canManageShifts);
  }, [canManageShifts]);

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
    const list = snapshot.tbl_phan_cong_ca.filter((pc) => {
      if (onlyMine && currentStaffId && pc.ma_nhan_vien !== currentStaffId) return false;
      if (areaFilter !== 'ALL' && pc.ma_khu_vuc_truc !== areaFilter) return false;
      return true;
    });
    return [...list].sort((a, b) => b.ngay_lam_viec.localeCompare(a.ngay_lam_viec));
  }, [snapshot.tbl_phan_cong_ca, onlyMine, currentStaffId, areaFilter]);

  const shiftFilterGroups = useMemo(
    () => [
      {
        id: 'shift-scope',
        label: 'Phạm vi nhân sự',
        value: onlyMine ? 'MINE' : 'ALL',
        defaultValue: !canManageShifts ? 'MINE' : 'ALL',
        onChange: (val: string) => setOnlyMine(val === 'MINE'),
        options: [
          {
            value: 'ALL',
            label: 'Tất cả nhân sự',
            badgeText: `${snapshot.tbl_phan_cong_ca.length} ca`,
          },
          { value: 'MINE', label: 'Chỉ ca của tôi' },
        ],
      },
      {
        id: 'shift-area',
        label: 'Khu vực trực',
        value: areaFilter,
        defaultValue: 'ALL',
        onChange: setAreaFilter,
        options: [
          { value: 'ALL', label: 'Mọi khu vực' },
          ...snapshot.tbl_khu_vuc.map((kv) => ({
            value: kv.ma_khu_vuc,
            label: kv.ten_khu_vuc.split('(')[0].trim(),
          })),
        ],
      },
    ],
    [onlyMine, canManageShifts, snapshot.tbl_phan_cong_ca.length, areaFilter, snapshot.tbl_khu_vuc],
  );

  return (
    <View style={styles.container}>
      {canManageShifts ? (
        <View style={styles.toolbar}>
          {onOpenCatalogModal ? (
            <AppButton
              label="NV & Khung ca"
              variant="secondary"
              compact
              icon={<SlidersHorizontal size={14} color={colors.ink} />}
              onPress={onOpenCatalogModal}
              style={{ flex: 1 }}
            />
          ) : (
            <Text style={[typography.smallBold, { flex: 1 }]}>Quản lý & phân ca trực</Text>
          )}
          <AppButton
            label="Phân ca mới"
            variant="primary"
            compact
            icon={<Plus size={15} color={colors.white} />}
            onPress={onOpenAssignModal}
            style={onOpenCatalogModal ? { flex: 1 } : undefined}
          />
        </View>
      ) : null}

      <FilterSelectPanel
        summaryPrefix="Chọn & lọc ca trực"
        panelTitle="LỌC PHẠM VI & KHU VỰC CA TRỰC"
        groups={shiftFilterGroups}
        resultCountLabel={`${visibleShifts.length} ca`}
        onResetAll={() => {
          setOnlyMine(!canManageShifts);
          setAreaFilter('ALL');
        }}
      />

      {visibleShifts.length === 0 ? (
        <EmptyState
          icon={<CalendarClock size={24} color={colors.inkMuted} />}
          title="Chưa có lịch trực phù hợp"
          description={
            onlyMine
              ? 'Bạn chưa có ca trực nào được phân công hoặc khớp khu vực lọc.'
              : 'Chưa có lịch phân công ca nào khớp bộ lọc hiện tại.'
          }
          actionLabel="Xem toàn bộ ca"
          onAction={() => {
            setOnlyMine(false);
            setAreaFilter('ALL');
          }}
        />
      ) : (
        <ScrollableFrame
          title="KHUNG LỊCH PHÂN CA & CHẤM CÔNG"
          itemCount={visibleShifts.length}
          maxHeight={430}
        >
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
                    <Text style={[typography.smallMedium, { flex: 1 }]}>
                      {ca
                        ? `${ca.ten_ca} (${ca.gio_bat_dau.slice(0, 5)}–${ca.gio_ket_thuc.slice(0, 5)})`
                        : pc.ma_ca}
                    </Text>
                  </View>
                  <View style={styles.inlineRow}>
                    <MapPin size={14} color={colors.inkMuted} />
                    <Text style={[typography.caption, { flex: 1 }]}>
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
        </ScrollableFrame>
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
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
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
