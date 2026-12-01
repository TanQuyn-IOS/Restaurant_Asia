import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BellRing, Crown, Link2, Trash2, Users } from 'lucide-react-native';
import type { Ban, CustomerGroupType } from '@/types/database';
import { getCustomerGroupLabel, getTableStatusLabel } from '@/domain/businessRules';
import { colors, radius, shadows, spacing, typography } from '@/theme/tokens';
import { StatusBadge, type BadgeTone } from '@/components/ui/StatusBadge';

interface TableTileProps {
  table: Ban;
  customerGroup?: CustomerGroupType;
  isVipSession: boolean;
  mergedChildCount: number;
  pendingSupportCount: number;
  completedDishCount: number;
  pendingDishCount: number;
  isPaidReadyForDelete: boolean;
  onPress: () => void;
}

export function TableTile({
  table,
  customerGroup,
  isVipSession,
  mergedChildCount,
  pendingSupportCount,
  completedDishCount,
  pendingDishCount,
  isPaidReadyForDelete,
  onPress,
}: TableTileProps) {
  const statusPalette: { bar: string; tone: BadgeTone } =
    table.trang_thai_ban === 'Trong'
      ? { bar: colors.stEmpty, tone: 'empty' }
      : table.trang_thai_ban === 'DaDat'
        ? { bar: colors.stBooked, tone: 'booked' }
        : table.trang_thai_ban === 'DangPhucVu'
          ? { bar: colors.stServing, tone: 'serving' }
          : { bar: colors.stBilling, tone: 'billing' };

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        { borderTopColor: statusPalette.bar },
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${table.ten_ban}, ${getTableStatusLabel(table.trang_thai_ban)}`}
    >
      <View style={styles.topRow}>
        <Text style={[typography.smallBold, styles.name]} numberOfLines={1}>
          {table.ten_ban}
        </Text>
        {isVipSession || table.loai_ban === 'VIP' ? (
          <View style={styles.vipPill}>
            <Crown size={12} color={colors.goldInk} />
            <Text style={[typography.captionBold, { color: colors.goldInk }]}>VIP</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.badgeRow}>
        <StatusBadge label={getTableStatusLabel(table.trang_thai_ban)} tone={statusPalette.tone} />
      </View>

      <View style={styles.metaList}>
        <View style={styles.metaRow}>
          <Users size={12} color={colors.inkMuted} />
          <Text style={[typography.caption, styles.metaText]}>
            {table.so_ghe} ghế
            {customerGroup ? ` · ${getCustomerGroupLabel(customerGroup)}` : ''}
          </Text>
        </View>

        {table.ma_ban_chinh ? (
          <View style={styles.metaRow}>
            <Link2 size={12} color={colors.info} />
            <Text style={[typography.captionBold, styles.metaText, { color: colors.infoInk }]}>
              Ghép vào {table.ma_ban_chinh}
            </Text>
          </View>
        ) : mergedChildCount > 0 ? (
          <View style={styles.metaRow}>
            <Link2 size={12} color={colors.info} />
            <Text style={[typography.captionBold, styles.metaText, { color: colors.infoInk }]}>
              +{mergedChildCount} bàn phụ
            </Text>
          </View>
        ) : null}

        {table.trang_thai_ban === 'DangPhucVu' ? (
          <Text style={typography.caption}>
            Món: {completedDishCount} xong · {pendingDishCount} đang bếp
          </Text>
        ) : null}

        {isPaidReadyForDelete ? (
          <View style={styles.deleteReadyPill}>
            <Trash2 size={12} color={colors.stEmptyInk} />
            <Text
              numberOfLines={1}
              style={[typography.captionBold, styles.pillText, { color: colors.stEmptyInk }]}
            >
              Đã TT · Bấm DELETE
            </Text>
          </View>
        ) : null}

        {pendingSupportCount > 0 ? (
          <View style={styles.supportPill}>
            <BellRing size={12} color={colors.primary} />
            <Text
              numberOfLines={1}
              style={[typography.captionBold, styles.pillText, { color: colors.primary }]}
            >
              {pendingSupportCount} yêu cầu QR
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    backgroundColor: colors.paper,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    borderTopWidth: 4,
    padding: spacing[3],
    gap: spacing[2],
    minHeight: 132,
    ...shadows.card,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.985 }],
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[1],
  },
  name: {
    flex: 1,
    color: colors.ink,
  },
  vipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.goldSoft,
    paddingHorizontal: spacing[1] + 2,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  badgeRow: {
    flexDirection: 'row',
  },
  metaList: {
    gap: spacing[1],
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    flex: 1,
    flexShrink: 1,
  },
  pillText: {
    flexShrink: 1,
  },
  deleteReadyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: colors.stEmptySoft,
    paddingHorizontal: spacing[2],
    paddingVertical: 3,
    borderRadius: radius.md,
    marginTop: 2,
  },
  supportPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing[2],
    paddingVertical: 3,
    borderRadius: radius.md,
  },
});
