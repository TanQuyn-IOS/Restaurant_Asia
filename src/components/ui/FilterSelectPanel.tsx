import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
import { Check, ChevronDown, ChevronUp, RotateCcw, Search, SlidersHorizontal } from 'lucide-react-native';
import { colors, fonts, radius, spacing, touchTarget, typeScale } from '@/theme/tokens';

export interface FilterOption {
  value: string;
  label: string;
  subtitle?: string;
  badgeText?: string;
  alertTone?: boolean;
}

export interface FilterGroup {
  id: string;
  label: string;
  value: string;
  defaultValue?: string;
  options: FilterOption[];
  onChange: (nextValue: string) => void;
}

interface FilterSelectPanelProps {
  summaryPrefix?: string;
  panelTitle?: string;
  groups: FilterGroup[];
  resultCountLabel?: string;
  autoCloseOnSelect?: boolean;
  onResetAll?: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Bảng Chọn & Lọc Thu Gọn (Compact Filter & Selector Panel):
 * - Mặc định chỉ chiếm 1 thanh 44pt hiển thị tóm tắt mục đang chọn.
 * - Bấm mở ra bảng panel phẳng phiu có thanh cuộn nội bộ + tìm nhanh khi nhiều mục.
 * - Hoạt động đồng nhất trên cả màn hình chính lẫn bên trong Modal (không lồng Modal).
 */
export function FilterSelectPanel({
  summaryPrefix,
  panelTitle,
  groups,
  resultCountLabel,
  autoCloseOnSelect,
  onResetAll,
  style,
}: FilterSelectPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [searchByGroup, setSearchByGroup] = useState<Record<string, string>>({});

  const shouldAutoClose = autoCloseOnSelect ?? groups.length === 1;

  const hasCustomFilter = useMemo(
    () =>
      groups.some(
        (g) => g.defaultValue !== undefined && g.value !== g.defaultValue,
      ),
    [groups],
  );

  const summaryText = useMemo(() => {
    const parts = groups.map((g) => {
      const found = g.options.find((o) => o.value === g.value);
      return found?.label ?? g.value;
    });
    return parts.join(' · ');
  }, [groups]);

  return (
    <View style={[styles.wrapper, style]}>
      <Pressable
        onPress={() => setExpanded((prev) => !prev)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${summaryPrefix ?? 'Chọn lọc'}: ${summaryText}`}
        style={({ pressed }) => [
          styles.trigger,
          (expanded || hasCustomFilter) && styles.triggerActive,
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.triggerLeft}>
          <View
            style={[
              styles.iconBox,
              hasCustomFilter ? styles.iconBoxFiltered : styles.iconBoxNeutral,
            ]}
          >
            <SlidersHorizontal
              size={15}
              color={hasCustomFilter ? colors.primary : colors.inkSoft}
            />
          </View>
          <View style={styles.summaryWrap}>
            {summaryPrefix ? (
              <Text numberOfLines={1} style={styles.prefixText}>
                {summaryPrefix}
              </Text>
            ) : null}
            <Text
              numberOfLines={1}
              style={[
                styles.summaryText,
                hasCustomFilter && { color: colors.primary },
              ]}
            >
              {summaryText}
            </Text>
          </View>
        </View>

        <View style={styles.triggerRight}>
          {resultCountLabel ? (
            <View style={[styles.countPill, hasCustomFilter && styles.countPillActive]}>
              <Text
                numberOfLines={1}
                style={[
                  styles.countText,
                  hasCustomFilter && { color: colors.primary },
                ]}
              >
                {resultCountLabel}
              </Text>
            </View>
          ) : null}
          {expanded ? (
            <ChevronUp size={17} color={colors.inkSoft} />
          ) : (
            <ChevronDown size={17} color={colors.inkSoft} />
          )}
        </View>
      </Pressable>

      {expanded ? (
        <View style={styles.panel}>
          <View style={styles.panelHeader}>
            <Text style={styles.panelTitle}>
              {panelTitle ?? summaryPrefix ?? 'Bảng chọn & lọc'}
            </Text>
            <View style={styles.panelHeaderActions}>
              {hasCustomFilter && onResetAll ? (
                <Pressable
                  onPress={() => {
                    onResetAll();
                    if (shouldAutoClose) setExpanded(false);
                  }}
                  hitSlop={8}
                  style={styles.resetBtn}
                  accessibilityRole="button"
                >
                  <RotateCcw size={13} color={colors.primary} />
                  <Text style={styles.resetText}>Đặt lại</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => setExpanded(false)}
                hitSlop={8}
                style={styles.closeMiniBtn}
                accessibilityRole="button"
              >
                <Text style={styles.closeMiniText}>Thu gọn</Text>
              </Pressable>
            </View>
          </View>

          {groups.map((group) => {
            const q = (searchByGroup[group.id] ?? '').trim().toLowerCase();
            const showSearch = group.options.length >= 6;
            const visibleOptions = q
              ? group.options.filter(
                  (o) =>
                    o.label.toLowerCase().includes(q) ||
                    (o.subtitle ? o.subtitle.toLowerCase().includes(q) : false),
                )
              : group.options;

            return (
              <View key={group.id} style={styles.groupBlock}>
                {groups.length > 1 ? (
                  <Text style={styles.groupLabel}>{group.label}</Text>
                ) : null}

                {showSearch ? (
                  <View style={styles.searchBox}>
                    <Search size={14} color={colors.inkMuted} />
                    <TextInput
                      value={searchByGroup[group.id] ?? ''}
                      onChangeText={(txt) =>
                        setSearchByGroup((prev) => ({ ...prev, [group.id]: txt }))
                      }
                      placeholder={`Tìm trong ${group.label.toLowerCase()}...`}
                      placeholderTextColor={colors.inkFaint}
                      style={styles.searchInput}
                    />
                  </View>
                ) : null}

                <ScrollView
                  nestedScrollEnabled
                  persistentScrollbar
                  showsVerticalScrollIndicator
                  keyboardShouldPersistTaps="handled"
                  style={styles.optionScroll}
                  contentContainerStyle={styles.optionList}
                >
                  {visibleOptions.length === 0 ? (
                    <Text style={styles.emptyText}>Không có mục phù hợp từ khóa.</Text>
                  ) : (
                    visibleOptions.map((opt) => {
                      const active = group.value === opt.value;
                      return (
                        <Pressable
                          key={opt.value}
                          onPress={() => {
                            group.onChange(opt.value);
                            if (shouldAutoClose) {
                              setExpanded(false);
                            }
                          }}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          style={[
                            styles.optionItem,
                            opt.alertTone && !active && styles.optionAlert,
                            active && styles.optionActive,
                          ]}
                        >
                          <View style={styles.optionTextWrap}>
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.optionLabel,
                                opt.alertTone && !active && { color: colors.stServingInk },
                                active && { color: colors.white },
                              ]}
                            >
                              {opt.label}
                            </Text>
                            {opt.subtitle ? (
                              <Text
                                numberOfLines={1}
                                style={[
                                  styles.optionSub,
                                  active && { color: colors.primarySoft },
                                ]}
                              >
                                {opt.subtitle}
                              </Text>
                            ) : null}
                          </View>

                          <View style={styles.optionRight}>
                            {opt.badgeText ? (
                              <Text
                                style={[
                                  styles.optionBadge,
                                  opt.alertTone && !active && { color: colors.stServingInk },
                                  active && { color: colors.primarySoft },
                                ]}
                              >
                                {opt.badgeText}
                              </Text>
                            ) : null}
                            {active ? <Check size={15} color={colors.white} /> : null}
                          </View>
                        </Pressable>
                      );
                    })
                  )}
                </ScrollView>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing[2],
  },
  trigger: {
    minHeight: touchTarget.compactHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: radius.lg,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
  },
  triggerActive: {
    borderColor: colors.primary,
    backgroundColor: colors.paperWarm,
  },
  pressed: {
    opacity: 0.88,
  },
  triggerLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  iconBox: {
    width: 30,
    height: 30,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconBoxNeutral: {
    backgroundColor: colors.sunken,
  },
  iconBoxFiltered: {
    backgroundColor: colors.primarySoft,
  },
  summaryWrap: {
    flex: 1,
    minWidth: 0,
  },
  prefixText: {
    fontFamily: fonts.bodyMedium,
    fontSize: typeScale.xs,
    color: colors.inkMuted,
  },
  summaryText: {
    fontFamily: fonts.bodyBold,
    fontSize: typeScale.sm,
    color: colors.ink,
  },
  triggerRight: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1] + 2,
  },
  countPill: {
    backgroundColor: colors.sunken,
    borderRadius: radius.pill,
    paddingHorizontal: spacing[2],
    paddingVertical: 2,
  },
  countPillActive: {
    backgroundColor: colors.primarySoft,
  },
  countText: {
    fontFamily: fonts.bodyBold,
    fontSize: typeScale.xs,
    color: colors.inkSoft,
  },
  panel: {
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: radius.xl,
    padding: spacing[3],
    gap: spacing[3],
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
    paddingBottom: spacing[2],
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  panelTitle: {
    flex: 1,
    fontFamily: fonts.bodyBold,
    fontSize: typeScale.xs,
    color: colors.inkMuted,
    letterSpacing: 0.3,
  },
  panelHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing[2],
    paddingVertical: 3,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  resetText: {
    fontFamily: fonts.bodyBold,
    fontSize: typeScale.xs,
    color: colors.primary,
  },
  closeMiniBtn: {
    paddingHorizontal: spacing[2],
    paddingVertical: 3,
    borderRadius: radius.md,
    backgroundColor: colors.sunken,
  },
  closeMiniText: {
    fontFamily: fonts.bodyBold,
    fontSize: typeScale.xs,
    color: colors.inkSoft,
  },
  groupBlock: {
    gap: spacing[2],
  },
  groupLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: typeScale.xs,
    color: colors.inkSoft,
  },
  searchBox: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    backgroundColor: colors.sunken,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: spacing[2] + 2,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.bodyRegular,
    fontSize: typeScale.xs,
    color: colors.ink,
    paddingVertical: 4,
  },
  optionScroll: {
    maxHeight: 196,
  },
  optionList: {
    gap: spacing[1] + 2,
  },
  emptyText: {
    fontFamily: fonts.bodyRegular,
    fontSize: typeScale.xs,
    color: colors.inkMuted,
    paddingVertical: spacing[2],
    textAlign: 'center',
  },
  optionItem: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.md,
    backgroundColor: colors.paperWarm,
    borderWidth: 1,
    borderColor: colors.line,
  },
  optionAlert: {
    backgroundColor: colors.stServingSoft,
    borderColor: colors.stServing,
  },
  optionActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  optionTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  optionLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: typeScale.xs,
    color: colors.ink,
  },
  optionSub: {
    fontFamily: fonts.bodyRegular,
    fontSize: typeScale.xs,
    color: colors.inkMuted,
  },
  optionRight: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  optionBadge: {
    fontFamily: fonts.bodyMedium,
    fontSize: typeScale.xs,
    color: colors.inkMuted,
  },
});
