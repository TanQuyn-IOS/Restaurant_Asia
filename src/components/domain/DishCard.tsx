import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Clock, Flame, Minus, Plus, Utensils } from 'lucide-react-native';
import type { MonAn } from '@/types/database';
import { formatVnd } from '@/domain/businessRules';
import { colors, radius, spacing, touchTarget, typography } from '@/theme/tokens';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface DishCardProps {
  dish: MonAn;
  quantityInCart: number;
  disabled?: boolean;
  onAdd: () => void;
  onDecrement: () => void;
}

export function DishCard({
  dish,
  quantityInCart,
  disabled = false,
  onAdd,
  onDecrement,
}: DishCardProps) {
  const isAvailable = dish.trang_thai_mon === 'ConMon';
  const canInteract = isAvailable && !disabled;

  return (
    <View style={[styles.card, !isAvailable && styles.cardSoldOut]}>
      <View style={styles.thumbWrap}>
        {dish.hinh_anh_url ? (
          <Image
            source={{ uri: dish.hinh_anh_url }}
            style={styles.thumb}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.thumbFallback}>
            <Utensils size={24} color={colors.inkMuted} />
          </View>
        )}
        {dish.is_combo ? (
          <View style={styles.comboTag}>
            <Text style={[typography.captionBold, { color: colors.white }]}>COMBO</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        <View style={styles.topMeta}>
          <Text style={[typography.smallBold, styles.title]} numberOfLines={2}>
            {dish.ten_mon_an}
          </Text>
          {!isAvailable ? <StatusBadge label="Hết món" tone="serving" /> : null}
        </View>

        {dish.mo_ta ? (
          <Text style={[typography.caption, styles.desc]} numberOfLines={2}>
            {dish.mo_ta}
          </Text>
        ) : null}

        <View style={styles.tagsRow}>
          <View style={styles.metaPill}>
            <Clock size={12} color={colors.inkMuted} />
            <Text style={typography.caption}>{dish.thoi_gian_nau_tb} phút</Text>
          </View>
          {dish.muc_do_cay > 0 ? (
            <View style={styles.metaPill}>
              {Array.from({ length: dish.muc_do_cay }).map((_, idx) => (
                <Flame key={idx} size={12} color={colors.primary} />
              ))}
              <Text style={[typography.caption, { color: colors.primary }]}>
                Cay {dish.muc_do_cay}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.bottomRow}>
          <Text style={[typography.tabular, styles.price]}>{formatVnd(dish.don_gia)}</Text>

          {quantityInCart > 0 ? (
            <View style={styles.stepper}>
              <Pressable
                onPress={onDecrement}
                style={styles.stepBtn}
                accessibilityRole="button"
                accessibilityLabel={`Giảm số lượng ${dish.ten_mon_an}`}
              >
                <Minus size={16} color={colors.ink} />
              </Pressable>
              <Text style={[typography.tabular, styles.qtyText]}>{quantityInCart}</Text>
              <Pressable
                onPress={onAdd}
                disabled={!canInteract}
                style={[styles.stepBtn, styles.stepBtnPrimary, !canInteract && styles.disabledBtn]}
                accessibilityRole="button"
                accessibilityLabel={`Tăng số lượng ${dish.ten_mon_an}`}
              >
                <Plus size={16} color={colors.white} />
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={onAdd}
              disabled={!canInteract}
              style={[styles.addBtn, !canInteract && styles.disabledBtn]}
              accessibilityRole="button"
              accessibilityLabel={`Thêm ${dish.ten_mon_an}`}
            >
              <Plus size={16} color={colors.white} />
              <Text style={[typography.captionBold, { color: colors.white }]}>
                {isAvailable ? 'Thêm' : 'Hết món'}
              </Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: colors.paper,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing[3],
    gap: spacing[3],
  },
  cardSoldOut: {
    opacity: 0.62,
    backgroundColor: colors.paperWarm,
  },
  thumbWrap: {
    width: 92,
    height: 92,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.sunken,
  },
  thumb: {
    width: '100%',
    height: '100%',
  },
  thumbFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  comboTag: {
    position: 'absolute',
    top: spacing[1],
    left: spacing[1],
    backgroundColor: colors.gold,
    paddingHorizontal: spacing[1] + 2,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  body: {
    flex: 1,
    justifyContent: 'space-between',
    gap: spacing[1],
  },
  topMeta: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  title: {
    flex: 1,
    color: colors.ink,
  },
  desc: {
    color: colors.inkMuted,
  },
  tagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing[2],
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing[1],
  },
  price: {
    color: colors.primary,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
    minHeight: touchTarget.compactHeight - 8,
    paddingHorizontal: spacing[3],
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.sunken,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnPrimary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  qtyText: {
    minWidth: 20,
    textAlign: 'center',
  },
  disabledBtn: {
    opacity: 0.45,
  },
});
