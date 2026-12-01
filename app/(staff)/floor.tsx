import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Bell, BellRing, Check, LayoutGrid, SlidersHorizontal } from 'lucide-react-native';
import type { Ban, TableStatus } from '@/types/database';
import {
  canOperateFloorRole,
  canReleaseTableWithDeleteButton,
  getGuestRequestLabel,
} from '@/domain/businessRules';
import { canManageSpaceRole } from '@/domain/managementRules';
import { useMobileStore } from '@/store/useMobileStore';
import { colors, radius, spacing, touchTarget, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterSelectPanel } from '@/components/ui/FilterSelectPanel';
import { ScrollableFrame } from '@/components/ui/ScrollableFrame';
import { SkeletonLoader } from '@/components/ui/SkeletonLoader';
import { TableTile } from '@/components/domain/TableTile';
import { TableActionsModal } from '@/components/domain/TableActionsModal';
import { OpenTableModal } from '@/components/domain/OpenTableModal';
import { ReservationModal } from '@/components/domain/ReservationModal';
import { ManageSpaceModal } from '@/components/domain/ManageSpaceModal';

export default function FloorMapScreen() {
  const router = useRouter();
  const authUser = useMobileStore((s) => s.authUser);
  const snapshot = useMobileStore((s) => s.snapshot);
  const canOperateFloor = canOperateFloorRole(authUser?.role);
  const canManageSpace = canManageSpaceRole(authUser?.role);
  const hasLoadedSnapshot = useMobileStore((s) => s.hasLoadedSnapshot);
  const tingNotifications = useMobileStore((s) => s.tingNotifications);
  const refreshStateFromServer = useMobileStore((s) => s.refreshStateFromServer);
  const dismissTingNotification = useMobileStore((s) => s.dismissTingNotification);
  const resolveGuestQrRequest = useMobileStore((s) => s.resolveGuestQrRequest);
  const openTableSession = useMobileStore((s) => s.openTableSession);
  const createReservation = useMobileStore((s) => s.createReservation);
  const cancelReservation = useMobileStore((s) => s.cancelReservation);
  const transferOrMergeTable = useMobileStore((s) => s.transferOrMergeTable);
  const detachMergedTable = useMobileStore((s) => s.detachMergedTable);
  const cancelEmptyTableSession = useMobileStore((s) => s.cancelEmptyTableSession);
  const deleteReleaseTableSession = useMobileStore((s) => s.deleteReleaseTableSession);
  const addArea = useMobileStore((s) => s.addArea);
  const updateArea = useMobileStore((s) => s.updateArea);
  const deleteArea = useMobileStore((s) => s.deleteArea);
  const addTable = useMobileStore((s) => s.addTable);
  const updateTable = useMobileStore((s) => s.updateTable);
  const deleteTable = useMobileStore((s) => s.deleteTable);
  const setQrLockedTableId = useMobileStore((s) => s.setQrLockedTableId);

  const [selectedAreaId, setSelectedAreaId] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<'ALL' | TableStatus>('ALL');
  const [refreshing, setRefreshing] = useState(false);

  const [actionTable, setActionTable] = useState<Ban | null>(null);
  const [openModalTable, setOpenModalTable] = useState<Ban | null>(null);
  const [reserveModalTable, setReserveModalTable] = useState<Ban | null>(null);
  const [spaceModalOpen, setSpaceModalOpen] = useState(false);

  const unreadTings = useMemo(
    () => tingNotifications.filter((t) => !t.da_doc),
    [tingNotifications],
  );

  const pendingQrRequests = useMemo(
    () => snapshot.tbl_yeu_cau_khach_hang.filter((r) => r.trang_thai_xu_ly !== 'DaHoanTat'),
    [snapshot.tbl_yeu_cau_khach_hang],
  );

  const statusCounts = useMemo(() => {
    const counts = { Trong: 0, DaDat: 0, DangPhucVu: 0, ChoThanhToan: 0 };
    snapshot.tbl_ban.forEach((b) => {
      counts[b.trang_thai_ban] += 1;
    });
    return counts;
  }, [snapshot.tbl_ban]);

  const filteredTables = useMemo(() => {
    return snapshot.tbl_ban.filter((b) => {
      if (selectedAreaId !== 'ALL' && b.ma_khu_vuc !== selectedAreaId) return false;
      if (selectedStatus !== 'ALL' && b.trang_thai_ban !== selectedStatus) return false;
      return true;
    });
  }, [snapshot.tbl_ban, selectedAreaId, selectedStatus]);

  const floorFilterGroups = useMemo(
    () => [
      {
        id: 'area',
        label: 'Khu vực sảnh',
        value: selectedAreaId,
        defaultValue: 'ALL',
        onChange: setSelectedAreaId,
        options: [
          {
            value: 'ALL',
            label: 'Tất cả khu vực',
            badgeText: `${snapshot.tbl_ban.length} bàn`,
          },
          ...snapshot.tbl_khu_vuc.map((kv) => ({
            value: kv.ma_khu_vuc,
            label: kv.ten_khu_vuc.split('(')[0].trim(),
            badgeText: `${snapshot.tbl_ban.filter((b) => b.ma_khu_vuc === kv.ma_khu_vuc).length} bàn`,
          })),
        ],
      },
      {
        id: 'status',
        label: 'Trạng thái bàn',
        value: selectedStatus,
        defaultValue: 'ALL',
        onChange: (val: string) => setSelectedStatus(val as 'ALL' | TableStatus),
        options: [
          { value: 'ALL', label: 'Mọi trạng thái', badgeText: `${snapshot.tbl_ban.length}` },
          { value: 'Trong', label: 'Bàn trống', badgeText: `${statusCounts.Trong}` },
          { value: 'DaDat', label: 'Đã đặt trước', badgeText: `${statusCounts.DaDat}` },
          { value: 'DangPhucVu', label: 'Đang phục vụ', badgeText: `${statusCounts.DangPhucVu}` },
          { value: 'ChoThanhToan', label: 'Chờ thanh toán', badgeText: `${statusCounts.ChoThanhToan}` },
        ],
      },
    ],
    [selectedAreaId, selectedStatus, snapshot.tbl_ban, snapshot.tbl_khu_vuc, statusCounts],
  );

  // Chia thành từng hàng 2 cột cho lưới bàn đều đẹp
  const tableRows = useMemo(() => {
    const rows: Ban[][] = [];
    for (let i = 0; i < filteredTables.length; i += 2) {
      rows.push(filteredTables.slice(i, i + 2));
    }
    return rows;
  }, [filteredTables]);

  const activeReservationForOpen = useMemo(() => {
    if (!openModalTable) return undefined;
    return snapshot.tbl_phieu_dat_ban.find(
      (p) => p.ma_ban === openModalTable.ma_ban && p.trang_thai_dat === 'DaNhan',
    );
  }, [openModalTable, snapshot.tbl_phieu_dat_ban]);

  const reservedCustomerForOpen = useMemo(() => {
    if (!activeReservationForOpen) return undefined;
    return snapshot.tbl_khach_hang.find(
      (k) => k.ma_khach_hang === activeReservationForOpen.ma_khach_hang,
    );
  }, [activeReservationForOpen, snapshot.tbl_khach_hang]);

  const emptySiblingsForOpen = useMemo(() => {
    if (!openModalTable) return [];
    return snapshot.tbl_ban.filter(
      (b) =>
        b.ma_ban !== openModalTable.ma_ban &&
        b.trang_thai_ban === 'Trong' &&
        !b.ma_ban_chinh,
    );
  }, [openModalTable, snapshot.tbl_ban]);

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
          <Text style={[typography.h1, { flex: 1 }]}>Sơ đồ bàn thời gian thực</Text>
          {canManageSpace ? (
            <AppButton
              label="Sảnh & Bàn"
              variant="secondary"
              compact
              icon={<SlidersHorizontal size={14} color={colors.ink} />}
              onPress={() => setSpaceModalOpen(true)}
            />
          ) : null}
        </View>
        <Text style={[typography.caption, { color: colors.inkMuted }]}>
          {canOperateFloor
            ? 'Chạm vào bàn để mở bàn, gọi món, hủy đặt bàn hoàn cọc, chuyển/ghép hoặc bấm DELETE.'
            : 'Chế độ Chỉ đọc: chạm vào bàn để theo dõi món đang phục vụ và hóa đơn.'}
        </Text>
      </View>

      {/* Thống kê 4 trạng thái bàn FR-02 */}
      <View style={styles.summaryRow}>
        <View style={[styles.summaryChip, { backgroundColor: colors.stEmptySoft }]}>
          <Text style={[typography.tabular, { color: colors.stEmptyInk }]}>{statusCounts.Trong}</Text>
          <Text style={[typography.caption, { color: colors.stEmptyInk }]}>Trống</Text>
        </View>
        <View style={[styles.summaryChip, { backgroundColor: colors.stBookedSoft }]}>
          <Text style={[typography.tabular, { color: colors.stBookedInk }]}>{statusCounts.DaDat}</Text>
          <Text style={[typography.caption, { color: colors.stBookedInk }]}>Đã đặt</Text>
        </View>
        <View style={[styles.summaryChip, { backgroundColor: colors.stServingSoft }]}>
          <Text style={[typography.tabular, { color: colors.stServingInk }]}>
            {statusCounts.DangPhucVu}
          </Text>
          <Text style={[typography.caption, { color: colors.stServingInk }]}>Phục vụ</Text>
        </View>
        <View style={[styles.summaryChip, { backgroundColor: colors.stBillingSoft }]}>
          <Text style={[typography.tabular, { color: colors.stBillingInk }]}>
            {statusCounts.ChoThanhToan}
          </Text>
          <Text style={[typography.caption, { color: colors.stBillingInk }]}>Chờ TT</Text>
        </View>
      </View>

      {/* Cảnh báo Chuông Ting từ Bếp KDS — khung cuộn nội bộ */}
      {unreadTings.length > 0 ? (
        <AppCard style={styles.tingCard}>
          <View style={styles.inlineRow}>
            <Bell size={18} color={colors.goldBright} />
            <Text style={[typography.smallBold, { color: colors.chromeInk, flex: 1 }]}>
              Chuông Bếp TING ({unreadTings.length} món chờ bưng)
            </Text>
          </View>
          <ScrollableFrame
            tone="dark"
            maxHeight={185}
            contentPadding={spacing[2]}
            contentGap={spacing[2]}
            itemCount={unreadTings.length}
          >
            {unreadTings.map((t, idx) => (
              <View key={t.id} style={[styles.tingRow, idx === 0 && styles.firstRowNoBorder]}>
                <Pressable
                  style={styles.tingTextWrap}
                  onPress={() => router.push(`/(staff)/order/${encodeURIComponent(t.ma_ban)}`)}
                >
                  <Text style={[typography.smallBold, { color: colors.white }]}>
                    {t.ten_ban} · {t.ten_mon_an}
                  </Text>
                  <Text style={[typography.caption, { color: colors.chromeMuted }]}>
                    Hoàn thành lúc {t.thoi_gian} · Chạm để mở đơn bàn
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => dismissTingNotification(t.id)}
                  style={styles.tingDoneBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Đã nhận thông báo Ting"
                >
                  <Check size={16} color={colors.chrome} />
                </Pressable>
              </View>
            ))}
          </ScrollableFrame>
        </AppCard>
      ) : null}

      {/* Yêu cầu hỗ trợ từ Khách hàng Mobile QR — khung cuộn nội bộ */}
      {pendingQrRequests.length > 0 ? (
        <AppCard accentColor={colors.primary} style={styles.qrReqCard}>
          <View style={styles.inlineRow}>
            <BellRing size={17} color={colors.primary} />
            <Text style={[typography.smallBold, { flex: 1 }]}>
              Yêu cầu hỗ trợ từ Mobile QR ({pendingQrRequests.length})
            </Text>
          </View>
          <ScrollableFrame
            tone="warm"
            maxHeight={200}
            contentPadding={spacing[2]}
            contentGap={spacing[2]}
            itemCount={pendingQrRequests.length}
          >
            {pendingQrRequests.map((req, idx) => {
              const ban = snapshot.tbl_ban.find((b) => b.ma_ban === req.ma_ban);
              return (
                <View
                  key={req.ma_yeu_cau}
                  style={[styles.qrReqRow, idx === 0 && styles.firstRowNoBorder]}
                >
                  <View style={styles.qrReqInfo}>
                    <Text style={typography.smallBold}>
                      {ban?.ten_ban ?? req.ma_ban} · {getGuestRequestLabel(req.loai_yeu_cau)}
                    </Text>
                    {req.ghi_chu_yeu_cau ? (
                      <Text style={typography.caption}>{req.ghi_chu_yeu_cau}</Text>
                    ) : null}
                  </View>
                  {canOperateFloor ? (
                    <AppButton
                      label="Xong"
                      variant="success"
                      compact
                      onPress={() => resolveGuestQrRequest(req.ma_yeu_cau)}
                    />
                  ) : null}
                </View>
              );
            })}
          </ScrollableFrame>
        </AppCard>
      ) : null}

      {/* Panel Chọn & Lọc Khu vực + Trạng thái bàn thu gọn */}
      <FilterSelectPanel
        summaryPrefix="Chọn & lọc khu vực, trạng thái"
        panelTitle="LỌC SƠ ĐỒ BÀN THEO KHU VỰC & TRẠNG THÁI"
        groups={floorFilterGroups}
        resultCountLabel={`${filteredTables.length} bàn`}
        onResetAll={() => {
          setSelectedAreaId('ALL');
          setSelectedStatus('ALL');
        }}
      />

      {/* Khung cuộn Lưới bàn 2 cột (kiểu khung chat) */}
      {!hasLoadedSnapshot ? (
        <SkeletonLoader lines={4} height={110} />
      ) : filteredTables.length === 0 ? (
        <EmptyState
          icon={<LayoutGrid size={24} color={colors.inkMuted} />}
          title="Không có bàn phù hợp bộ lọc"
          description="Đặt lại bộ lọc khu vực / trạng thái hoặc kéo xuống tải lại từ máy chủ."
          actionLabel="Đặt lại bộ lọc"
          onAction={() => {
            setSelectedAreaId('ALL');
            setSelectedStatus('ALL');
          }}
        />
      ) : (
        <ScrollableFrame
          title="KHUNG SƠ ĐỒ BÀN"
          itemCount={filteredTables.length}
          maxHeight={470}
          scrollHintThreshold={4}
        >
          {tableRows.map((row, idx) => (
            <View key={idx} style={styles.gridRow}>
              {row.map((table) => {
                const masterId = table.ma_ban_chinh || table.ma_ban;
                const activeOrder = snapshot.tbl_don_goi_mon.find(
                  (o) => o.ma_ban === masterId && o.trang_thai_order !== 'DaGiaiPhong',
                );
                const items = activeOrder
                  ? snapshot.tbl_chi_tiet_don_goi.filter(
                      (i) => i.ma_order === activeOrder.ma_order && i.trang_thai_mon !== 'DaHuy',
                    )
                  : [];
                const completedCount = items.filter(
                  (i) => i.trang_thai_mon === 'HoanThanh' || i.trang_thai_mon === 'DaPhucVu',
                ).length;
                const pendingCount = items.filter(
                  (i) => i.trang_thai_mon === 'ChoCheBien' || i.trang_thai_mon === 'DangCheBien',
                ).length;
                const mergedChildCount = snapshot.tbl_ban.filter(
                  (b) => b.ma_ban_chinh === table.ma_ban,
                ).length;
                const pendingSupportCount = pendingQrRequests.filter(
                  (r) => r.ma_ban === table.ma_ban,
                ).length;
                const isPaidReadyForDelete =
                  table.trang_thai_ban === 'ChoThanhToan' &&
                  canReleaseTableWithDeleteButton(snapshot, table.ma_ban).allowed;

                return (
                  <TableTile
                    key={table.ma_ban}
                    table={table}
                    customerGroup={activeOrder?.loai_khach_phien}
                    isVipSession={Boolean(activeOrder?.vip_flag)}
                    mergedChildCount={mergedChildCount}
                    pendingSupportCount={pendingSupportCount}
                    completedDishCount={completedCount}
                    pendingDishCount={pendingCount}
                    isPaidReadyForDelete={isPaidReadyForDelete}
                    onPress={() => setActionTable(table)}
                  />
                );
              })}
              {row.length === 1 ? <View style={styles.spacerTile} /> : null}
            </View>
          ))}
        </ScrollableFrame>
      )}

      <TableActionsModal
        visible={Boolean(actionTable)}
        table={actionTable}
        snapshot={snapshot}
        canOperateFloor={canOperateFloor}
        onClose={() => setActionTable(null)}
        onOpenTable={(t) => setOpenModalTable(t)}
        onReserveTable={(t) => setReserveModalTable(t)}
        onGoToOrder={(id) => router.push(`/(staff)/order/${encodeURIComponent(id)}`)}
        onOpenGuestQrPreview={(id) => {
          setQrLockedTableId(id);
          router.push(`/(qr)/${encodeURIComponent(id)}`);
        }}
        onTransferOrMerge={(src, dst, mode) => transferOrMergeTable(src, dst, mode)}
        onDetachChild={(childId) => detachMergedTable(childId)}
        onCloseEmptyTable={(id) => cancelEmptyTableSession(id)}
        onDeleteRelease={(id) => deleteReleaseTableSession(id)}
        onCancelReservation={(maPhieuDat, payload) => cancelReservation(maPhieuDat, payload)}
      />

      <OpenTableModal
        visible={Boolean(openModalTable)}
        table={openModalTable}
        emptySiblingTables={emptySiblingsForOpen}
        reservation={activeReservationForOpen}
        reservedCustomer={reservedCustomerForOpen}
        onClose={() => setOpenModalTable(null)}
        onConfirm={(payload) => {
          const ok = openTableSession(payload);
          if (ok) {
            router.push(`/(staff)/order/${encodeURIComponent(payload.ma_ban)}`);
          }
        }}
      />

      <ReservationModal
        visible={Boolean(reserveModalTable)}
        table={reserveModalTable}
        onClose={() => setReserveModalTable(null)}
        onConfirm={(payload) => createReservation(payload)}
      />

      <ManageSpaceModal
        visible={spaceModalOpen}
        snapshot={snapshot}
        onClose={() => setSpaceModalOpen(false)}
        onAddArea={addArea}
        onUpdateArea={updateArea}
        onDeleteArea={deleteArea}
        onAddTable={addTable}
        onUpdateTable={updateTable}
        onDeleteTable={deleteTable}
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
    gap: 4,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  summaryChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing[2],
    borderRadius: radius.lg,
  },
  tingCard: {
    backgroundColor: colors.chrome,
    borderColor: colors.chromeLine,
    gap: spacing[2],
  },
  tingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
    paddingTop: spacing[2],
    borderTopWidth: 1,
    borderTopColor: colors.chromeLine,
  },
  tingTextWrap: {
    flex: 1,
    gap: 2,
  },
  tingDoneBtn: {
    width: touchTarget.compactHeight,
    height: touchTarget.compactHeight,
    borderRadius: radius.pill,
    backgroundColor: colors.goldBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrReqCard: {
    gap: spacing[2],
  },
  qrReqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
    paddingTop: spacing[2],
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  qrReqInfo: {
    flex: 1,
    gap: 2,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  firstRowNoBorder: {
    borderTopWidth: 0,
    paddingTop: 0,
  },
  gridRow: {
    flexDirection: 'row',
    gap: spacing[3],
  },
  spacerTile: {
    flex: 1,
  },
});
