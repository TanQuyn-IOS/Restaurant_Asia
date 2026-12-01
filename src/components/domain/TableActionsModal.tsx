import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  ArrowRightLeft,
  CalendarClock,
  Link2,
  QrCode,
  Trash2,
  Unlink,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react-native';
import type { Ban, DatabaseSnapshot } from '@/types/database';
import type { CancelReservationInput } from '@/domain/managementRules';
import {
  canReleaseTableWithDeleteButton,
  formatVnd,
  getTableStatusLabel,
} from '@/domain/businessRules';
import { getItemsBelongingToChildTable } from '@/domain/tableOperations';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { ScrollableFrame } from '@/components/ui/ScrollableFrame';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface TableActionsModalProps {
  visible: boolean;
  table: Ban | null;
  snapshot: DatabaseSnapshot;
  canOperateFloor?: boolean;
  onClose: () => void;
  onOpenTable: (table: Ban) => void;
  onReserveTable: (table: Ban) => void;
  onGoToOrder: (tableId: string) => void;
  onOpenGuestQrPreview: (tableId: string) => void;
  onTransferOrMerge: (sourceId: string, targetId: string, mode: 'transfer' | 'merge') => void;
  onDetachChild: (childId: string) => void;
  onCloseEmptyTable: (tableId: string) => void;
  onDeleteRelease: (tableId: string) => void;
  onCancelReservation?: (
    maPhieuDat: string,
    payload: CancelReservationInput,
  ) => Promise<{ ok: boolean; message: string }>;
}

export function TableActionsModal({
  visible,
  table,
  snapshot,
  canOperateFloor = true,
  onClose,
  onOpenTable,
  onReserveTable,
  onGoToOrder,
  onOpenGuestQrPreview,
  onTransferOrMerge,
  onDetachChild,
  onCloseEmptyTable,
  onDeleteRelease,
  onCancelReservation,
}: TableActionsModalProps) {
  const [subMode, setSubMode] = useState<'none' | 'transfer' | 'merge' | 'cancelRes'>('none');
  const [refundDeposit, setRefundDeposit] = useState(true);
  const [refundFund, setRefundFund] = useState<'TienMat' | 'TaiKhoanNganHang'>('TienMat');
  const [cancelingRes, setCancelingRes] = useState(false);

  if (!table) return null;

  const activeReservation = snapshot.tbl_phieu_dat_ban.find(
    (p) => p.ma_ban === table.ma_ban && p.trang_thai_dat === 'DaNhan',
  );
  const reservedCustomer = activeReservation
    ? snapshot.tbl_khach_hang.find((k) => k.ma_khach_hang === activeReservation.ma_khach_hang)
    : undefined;

  const masterId = table.ma_ban_chinh || table.ma_ban;
  const activeOrder = snapshot.tbl_don_goi_mon.find(
    (o) => o.ma_ban === masterId && o.trang_thai_order !== 'DaGiaiPhong',
  );
  const activeItemsCount = activeOrder
    ? snapshot.tbl_chi_tiet_don_goi.filter(
        (i) => i.ma_order === activeOrder.ma_order && i.trang_thai_mon !== 'DaHuy',
      ).length
    : 0;
  const invoice = activeOrder
    ? snapshot.tbl_hoa_don.find((h) => h.ma_order === activeOrder.ma_order)
    : undefined;
  const deleteCheck = canReleaseTableWithDeleteButton(snapshot, table.ma_ban);
  const canCloseEmptySession =
    canOperateFloor &&
    table.trang_thai_ban === 'DangPhucVu' &&
    !table.ma_ban_chinh &&
    activeItemsCount === 0 &&
    !invoice;
  const childItemsCount = table.ma_ban_chinh
    ? getItemsBelongingToChildTable(snapshot, table.ma_ban).length
    : 0;

  const transferCandidates = snapshot.tbl_ban.filter(
    (b) => b.ma_ban !== masterId && b.trang_thai_ban === 'Trong' && !b.ma_ban_chinh,
  );
  const mergeCandidates = snapshot.tbl_ban.filter(
    (b) =>
      b.ma_ban !== masterId &&
      !b.ma_ban_chinh &&
      (b.trang_thai_ban === 'Trong' || b.trang_thai_ban === 'DangPhucVu'),
  );

  const closeAndReset = () => {
    setSubMode('none');
    onClose();
  };

  return (
    <BottomSheetModal
      visible={visible}
      title={table.ten_ban}
      subtitle={`Mã bàn: ${table.ma_ban} · QR: ${table.ma_qr_code} · ${table.so_ghe} ghế`}
      maxHeight="86%"
      closeAccessibilityLabel="Đóng thao tác bàn"
      onClose={closeAndReset}
    >
      <View style={styles.badgeRow}>
        <StatusBadge
          label={getTableStatusLabel(table.trang_thai_ban)}
          tone={
            table.trang_thai_ban === 'Trong'
              ? 'empty'
              : table.trang_thai_ban === 'DaDat'
                ? 'booked'
                : table.trang_thai_ban === 'DangPhucVu'
                  ? 'serving'
                  : 'billing'
          }
        />
        {table.ma_ban_chinh ? (
          <StatusBadge label={`Bàn phụ ghép vào ${table.ma_ban_chinh}`} tone="info" />
        ) : null}
      </View>

      <ScrollView nestedScrollEnabled contentContainerStyle={styles.actionsWrap}>
        {!canOperateFloor ? (
          <View style={styles.pickerBox}>
            <Text style={typography.caption}>
              Vai trò hiện tại chỉ có quyền xem sơ đồ bàn (chế độ Chỉ đọc). Chuyển sang Phục
              vụ, Quản lý hoặc Chủ nhà hàng để mở/chuyển/ghép/xóa bàn.
            </Text>
          </View>
        ) : null}

        {canOperateFloor && table.trang_thai_ban === 'Trong' ? (
          <>
            <AppButton
              label="Mở bàn đón khách ngay"
              icon={<UtensilsCrossed size={16} color={colors.white} />}
              onPress={() => {
                closeAndReset();
                onOpenTable(table);
              }}
              fullWidth
            />
            <AppButton
              label="Tạo phiếu đặt bàn trước (giữ chỗ)"
              variant="gold"
              icon={<CalendarClock size={16} color={colors.white} />}
              onPress={() => {
                closeAndReset();
                onReserveTable(table);
              }}
              fullWidth
            />
          </>
        ) : null}

        {canOperateFloor && table.trang_thai_ban === 'DaDat' ? (
          <>
            {activeReservation ? (
              <View style={styles.pickerBox}>
                <Text style={typography.smallBold}>
                  Phiếu đặt {activeReservation.ma_phieu_dat} ·{' '}
                  {reservedCustomer?.ho_ten ?? activeReservation.ma_khach_hang}
                </Text>
                <Text style={typography.caption}>
                  Giờ đến: {activeReservation.thoi_gian_den} · {activeReservation.so_nguoi} khách
                  {Number(activeReservation.tien_dat_coc) > 0
                    ? ` · Đã cọc ${formatVnd(activeReservation.tien_dat_coc)}`
                    : ' · Không cọc'}
                </Text>
                {activeReservation.ghi_chu_tiec ? (
                  <Text style={typography.caption}>Ghi chú: {activeReservation.ghi_chu_tiec}</Text>
                ) : null}
              </View>
            ) : null}

            <AppButton
              label="Khách đã đến · Mở bàn phục vụ"
              variant="success"
              icon={<UtensilsCrossed size={16} color={colors.white} />}
              onPress={() => {
                closeAndReset();
                onOpenTable(table);
              }}
              fullWidth
            />

            {activeReservation && onCancelReservation ? (
              <>
                <AppButton
                  label={
                    subMode === 'cancelRes'
                      ? 'Thu gọn tùy chọn hủy đặt bàn'
                      : 'Hủy phiếu đặt bàn (chọn hoàn cọc)'
                  }
                  variant="secondary"
                  icon={<XCircle size={16} color={colors.stServing} />}
                  onPress={() =>
                    setSubMode((m) => (m === 'cancelRes' ? 'none' : 'cancelRes'))
                  }
                  fullWidth
                />

                {subMode === 'cancelRes' ? (
                  <View style={styles.pickerBox}>
                    {Number(activeReservation.tien_dat_coc) > 0 ? (
                      <>
                        <Text style={typography.captionBold}>
                          Xử lý tiền đặt cọc ({formatVnd(activeReservation.tien_dat_coc)}):
                        </Text>
                        <View style={styles.chipWrap}>
                          <Pressable
                            onPress={() => setRefundDeposit(true)}
                            style={[
                              styles.candChip,
                              refundDeposit && {
                                backgroundColor: colors.primary,
                                borderColor: colors.primary,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                typography.captionBold,
                                refundDeposit && { color: colors.white },
                              ]}
                            >
                              Hoàn lại tiền cọc
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => setRefundDeposit(false)}
                            style={[
                              styles.candChip,
                              !refundDeposit && {
                                backgroundColor: colors.chrome,
                                borderColor: colors.chrome,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                typography.captionBold,
                                !refundDeposit && { color: colors.white },
                              ]}
                            >
                              Không hoàn cọc
                            </Text>
                          </Pressable>
                        </View>

                        {refundDeposit ? (
                          <View style={styles.chipWrap}>
                            {(['TienMat', 'TaiKhoanNganHang'] as const).map((ch) => (
                              <Pressable
                                key={ch}
                                onPress={() => setRefundFund(ch)}
                                style={[
                                  styles.candChip,
                                  refundFund === ch && {
                                    backgroundColor: colors.gold,
                                    borderColor: colors.gold,
                                  },
                                ]}
                              >
                                <Text
                                  style={[
                                    typography.captionBold,
                                    refundFund === ch && { color: colors.white },
                                  ]}
                                >
                                  {ch === 'TienMat' ? 'Hoàn bằng Tiền mặt' : 'Hoàn qua Ngân hàng'}
                                </Text>
                              </Pressable>
                            ))}
                          </View>
                        ) : null}
                      </>
                    ) : (
                      <Text style={typography.caption}>
                        Phiếu đặt này không có tiền cọc. Xác nhận hủy sẽ trả bàn về trạng thái Trống.
                      </Text>
                    )}

                    <AppButton
                      label={
                        Number(activeReservation.tien_dat_coc) > 0 && refundDeposit
                          ? `Xác nhận hủy & hoàn ${formatVnd(activeReservation.tien_dat_coc)}`
                          : 'Xác nhận hủy đặt bàn'
                      }
                      variant="danger"
                      compact
                      loading={cancelingRes}
                      onPress={async () => {
                        setCancelingRes(true);
                        const res = await onCancelReservation(activeReservation.ma_phieu_dat, {
                          refundDeposit:
                            Number(activeReservation.tien_dat_coc) > 0 && refundDeposit,
                          hinh_thuc_quy: refundFund,
                        });
                        setCancelingRes(false);
                        if (res.ok) closeAndReset();
                      }}
                      fullWidth
                    />
                  </View>
                ) : null}
              </>
            ) : (
              <AppButton
                label="Hủy đặt trước (trả về Bàn trống)"
                variant="secondary"
                icon={<XCircle size={16} color={colors.stServing} />}
                onPress={() => {
                  onDeleteRelease(table.ma_ban);
                  closeAndReset();
                }}
                fullWidth
              />
            )}
          </>
        ) : null}

        {table.trang_thai_ban === 'DangPhucVu' ? (
          <>
            <AppButton
              label={
                canOperateFloor
                  ? 'Gọi món · Theo dõi & Chốt Bill'
                  : 'Xem chi tiết đơn bàn (Chỉ đọc)'
              }
              icon={<UtensilsCrossed size={16} color={colors.white} />}
              onPress={() => {
                closeAndReset();
                onGoToOrder(table.ma_ban);
              }}
              fullWidth
            />

            {canOperateFloor ? (
              <View style={styles.inlineBtns}>
                <AppButton
                  label="Chuyển bàn"
                  variant={subMode === 'transfer' ? 'primary' : 'secondary'}
                  compact
                  icon={
                    <ArrowRightLeft
                      size={15}
                      color={subMode === 'transfer' ? colors.white : colors.ink}
                    />
                  }
                  onPress={() => setSubMode((m) => (m === 'transfer' ? 'none' : 'transfer'))}
                  style={styles.flexBtn}
                />
                <AppButton
                  label="Ghép thêm bàn"
                  variant={subMode === 'merge' ? 'primary' : 'secondary'}
                  compact
                  icon={
                    <Link2
                      size={15}
                      color={subMode === 'merge' ? colors.white : colors.ink}
                    />
                  }
                  onPress={() => setSubMode((m) => (m === 'merge' ? 'none' : 'merge'))}
                  style={styles.flexBtn}
                />
              </View>
            ) : null}

            {canOperateFloor && (subMode === 'transfer' || subMode === 'merge') ? (
              <View style={styles.pickerBox}>
                <Text style={typography.captionBold}>
                  {subMode === 'transfer'
                    ? 'Chọn bàn trống để chuyển toàn bộ phiên sang:'
                    : 'Chọn bàn trống hoặc đang phục vụ để ghép vào bàn chính:'}
                </Text>
                {(subMode === 'transfer' ? transferCandidates : mergeCandidates).length ===
                0 ? (
                  <Text style={typography.caption}>
                    Hiện không còn bàn phù hợp khả dụng để{' '}
                    {subMode === 'transfer' ? 'chuyển bàn' : 'ghép thêm'}.
                  </Text>
                ) : (
                  <ScrollableFrame
                    tone="plain"
                    maxHeight={170}
                    contentPadding={spacing[2]}
                    contentGap={spacing[2]}
                    itemCount={
                      (subMode === 'transfer' ? transferCandidates : mergeCandidates).length
                    }
                  >
                    <View style={styles.chipWrap}>
                      {(subMode === 'transfer' ? transferCandidates : mergeCandidates).map(
                        (cand) => (
                          <Pressable
                            key={cand.ma_ban}
                            onPress={() => {
                              onTransferOrMerge(table.ma_ban, cand.ma_ban, subMode);
                              closeAndReset();
                            }}
                            style={styles.candChip}
                          >
                            <Text style={typography.captionBold}>
                              {cand.ten_ban} (
                              {cand.trang_thai_ban === 'Trong' ? 'Trống' : 'Đang PV'})
                            </Text>
                          </Pressable>
                        ),
                      )}
                    </View>
                  </ScrollableFrame>
                )}
              </View>
            ) : null}

            {canOperateFloor && table.ma_ban_chinh ? (
              <AppButton
                label={
                  childItemsCount > 0
                    ? `Tách bàn này (trả lại ${childItemsCount} dòng món riêng)`
                    : 'Tách bàn phụ này về Bàn trống'
                }
                variant="secondary"
                icon={<Unlink size={15} color={colors.ink} />}
                onPress={() => {
                  onDetachChild(table.ma_ban);
                  closeAndReset();
                }}
                fullWidth
              />
            ) : null}

            {canCloseEmptySession ? (
              <AppButton
                label="Đóng phiên bàn trống (chưa gọi món)"
                variant="secondary"
                icon={<XCircle size={15} color={colors.stServing} />}
                onPress={() => {
                  onCloseEmptyTable(table.ma_ban);
                  closeAndReset();
                }}
                fullWidth
              />
            ) : null}
          </>
        ) : null}

        {table.trang_thai_ban === 'ChoThanhToan' ? (
          <>
            {invoice ? (
              <View style={styles.invoiceBox}>
                <Text style={typography.smallBold}>
                  Hóa đơn {invoice.ma_hoa_don} ·{' '}
                  {invoice.trang_thai_tt === 'DaThanhToan' ? 'ĐÃ THANH TOÁN' : 'CHỜ THU NGÂN'}
                </Text>
                <Text style={[typography.metric, { color: colors.primary }]}>
                  {formatVnd(invoice.tong_tien_phai_tra)}
                </Text>
              </View>
            ) : null}

            <AppButton
              label="Xem chi tiết món & hóa đơn"
              variant="secondary"
              onPress={() => {
                closeAndReset();
                onGoToOrder(table.ma_ban);
              }}
              fullWidth
            />

            {canOperateFloor ? (
              <>
                <AppButton
                  label="DELETE · Dọn sạch & Giải phóng bàn"
                  variant={deleteCheck.allowed ? 'success' : 'danger'}
                  icon={<Trash2 size={16} color={colors.white} />}
                  onPress={() => {
                    onDeleteRelease(table.ma_ban);
                    closeAndReset();
                  }}
                  fullWidth
                />
                {!deleteCheck.allowed ? (
                  <Text style={[typography.caption, { color: colors.stServingInk }]}>
                    {deleteCheck.reason}
                  </Text>
                ) : null}
              </>
            ) : null}
          </>
        ) : null}

        <AppButton
          label="Mở thử Cổng Khách hàng Mobile QR bàn này"
          variant="ghost"
          compact
          icon={<QrCode size={15} color={colors.inkSoft} />}
          onPress={() => {
            closeAndReset();
            onOpenGuestQrPreview(table.ma_ban);
          }}
          fullWidth
        />
      </ScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
  },
  actionsWrap: {
    gap: spacing[3],
  },
  inlineBtns: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  flexBtn: {
    flex: 1,
  },
  pickerBox: {
    backgroundColor: colors.paperWarm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing[3],
    gap: spacing[2],
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
  },
  candChip: {
    backgroundColor: colors.paper,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
  },
  invoiceBox: {
    backgroundColor: colors.stBillingSoft,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.stBilling,
    padding: spacing[3],
    gap: 4,
  },
});
