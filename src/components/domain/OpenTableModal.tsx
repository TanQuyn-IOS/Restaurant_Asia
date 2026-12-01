import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Crown, Users, X } from 'lucide-react-native';
import type { Ban, CustomerGroupType, KhachHang, PhieuDatBan } from '@/types/database';
import { formatVnd, getCustomerGroupLabel } from '@/domain/businessRules';
import { colors, radius, spacing, touchTarget, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { ScrollableFrame } from '@/components/ui/ScrollableFrame';

interface OpenTableModalProps {
  visible: boolean;
  table: Ban | null;
  emptySiblingTables: Ban[];
  reservation?: PhieuDatBan;
  reservedCustomer?: KhachHang;
  onClose: () => void;
  onConfirm: (payload: {
    ma_ban: string;
    loai_khach: CustomerGroupType;
    ma_khach_hang?: string | null;
    ma_phieu_dat?: string | null;
    ghep_ban_phu_ids?: string[];
  }) => void;
}

const GROUPS: { id: CustomerGroupType; desc: string }[] = [
  { id: 'VangLai', desc: 'Mở nhanh không cần tài khoản' },
  { id: 'Thuong', desc: 'Khách thành viên tích điểm' },
  { id: 'VIP', desc: 'Ưu tiên VIP Flag lên đầu Bếp KDS' },
  { id: 'Doan', desc: 'Tiệc đoàn, hỗ trợ ghép nhiều bàn' },
];

export function OpenTableModal({
  visible,
  table,
  emptySiblingTables,
  reservation,
  reservedCustomer,
  onClose,
  onConfirm,
}: OpenTableModalProps) {
  const [group, setGroup] = useState<CustomerGroupType>('VangLai');
  const [selectedMergeIds, setSelectedMergeIds] = useState<string[]>([]);
  const lastInitKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!visible || !table) {
      lastInitKeyRef.current = null;
      return;
    }
    const initKey = `${table.ma_ban}:${reservation?.ma_phieu_dat ?? ''}`;
    if (lastInitKeyRef.current === initKey) return;
    lastInitKeyRef.current = initKey;
    if (reservedCustomer) {
      setGroup(reservedCustomer.loai_khach);
    } else if (table.loai_ban === 'VIP') {
      setGroup('VIP');
    } else {
      setGroup('VangLai');
    }
    setSelectedMergeIds([]);
  }, [visible, table, reservation?.ma_phieu_dat, reservedCustomer]);

  if (!table) return null;

  const toggleMerge = (id: string) => {
    setSelectedMergeIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleConfirm = () => {
    onConfirm({
      ma_ban: table.ma_ban,
      loai_khach: group,
      ma_khach_hang: reservation?.ma_khach_hang ?? null,
      ma_phieu_dat: reservation?.ma_phieu_dat ?? null,
      ghep_ban_phu_ids: selectedMergeIds,
    });
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0, marginRight: spacing[2] }}>
              <Text style={typography.h2}>Mở {table.ten_ban}</Text>
              <Text style={typography.caption}>
                Chọn đúng 1 trong 4 nhóm khách hàng (FR-03)
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <X size={22} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView nestedScrollEnabled contentContainerStyle={styles.content}>
            {reservation ? (
              <View style={styles.resBox}>
                <Text style={typography.smallBold}>
                  Khách đã đặt trước: {reservedCustomer?.ho_ten ?? reservation.ma_khach_hang}
                </Text>
                <Text style={typography.caption}>
                  Phiếu {reservation.ma_phieu_dat} · {reservation.so_nguoi} khách · Đặt cọc:{' '}
                  {formatVnd(reservation.tien_dat_coc)}
                </Text>
              </View>
            ) : null}

            <View style={styles.groupList}>
              {GROUPS.map((g) => {
                const active = group === g.id;
                return (
                  <Pressable
                    key={g.id}
                    onPress={() => setGroup(g.id)}
                    style={[styles.groupItem, active && styles.groupItemActive]}
                  >
                    <View style={styles.groupLeft}>
                      {g.id === 'VIP' ? (
                        <Crown size={18} color={active ? colors.white : colors.gold} />
                      ) : (
                        <Users size={18} color={active ? colors.white : colors.inkSoft} />
                      )}
                      <View>
                        <Text style={[typography.smallBold, active && { color: colors.white }]}>
                          {getCustomerGroupLabel(g.id)}
                        </Text>
                        <Text
                          style={[
                            typography.caption,
                            active && { color: colors.primarySoft },
                          ]}
                        >
                          {g.desc}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {group === 'Doan' && emptySiblingTables.length > 0 ? (
              <View style={styles.mergeBlock}>
                <Text style={typography.smallBold}>
                  Ghép thêm bàn phụ trống ({selectedMergeIds.length} đã chọn):
                </Text>
                <ScrollableFrame
                  tone="warm"
                  maxHeight={160}
                  contentPadding={spacing[2]}
                  contentGap={spacing[2]}
                  itemCount={emptySiblingTables.length}
                >
                  <View style={styles.chipWrap}>
                    {emptySiblingTables.map((sub) => {
                      const active = selectedMergeIds.includes(sub.ma_ban);
                      return (
                        <Pressable
                          key={sub.ma_ban}
                          onPress={() => toggleMerge(sub.ma_ban)}
                          style={[styles.chip, active && styles.chipActive]}
                        >
                          <Text style={[typography.captionBold, active && { color: colors.white }]}>
                            {sub.ten_ban} ({sub.so_ghe} ghế)
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </ScrollableFrame>
              </View>
            ) : null}
          </ScrollView>

          <AppButton
            label={`Xác nhận mở ${table.ten_ban}`}
            onPress={handleConfirm}
            fullWidth
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.backdrop,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '85%',
    backgroundColor: colors.canvas,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    padding: spacing[5],
    paddingBottom: spacing[8],
    gap: spacing[4],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  content: {
    gap: spacing[3],
  },
  resBox: {
    backgroundColor: colors.stBookedSoft,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.stBooked,
    padding: spacing[3],
    gap: 4,
  },
  groupList: {
    gap: spacing[2],
  },
  groupItem: {
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing[3],
    justifyContent: 'center',
  },
  groupItemActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  groupLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
  },
  mergeBlock: {
    gap: spacing[2],
    paddingTop: spacing[2],
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
  },
  chip: {
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.pill,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  chipActive: {
    backgroundColor: colors.info,
    borderColor: colors.info,
  },
});
