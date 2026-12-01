import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, spacing, typeScale } from '@/theme/tokens';

export type BadgeTone =
  | 'empty'
  | 'booked'
  | 'serving'
  | 'billing'
  | 'gold'
  | 'info'
  | 'primary'
  | 'neutral';

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
}

const TONE_MAP: Record<BadgeTone, { bg: string; fg: string; dot: string }> = {
  empty: { bg: colors.stEmptySoft, fg: colors.stEmptyInk, dot: colors.stEmpty },
  booked: { bg: colors.stBookedSoft, fg: colors.stBookedInk, dot: colors.stBooked },
  serving: { bg: colors.stServingSoft, fg: colors.stServingInk, dot: colors.stServing },
  billing: { bg: colors.stBillingSoft, fg: colors.stBillingInk, dot: colors.stBilling },
  gold: { bg: colors.goldSoft, fg: colors.goldInk, dot: colors.gold },
  info: { bg: colors.infoSoft, fg: colors.infoInk, dot: colors.info },
  primary: { bg: colors.primarySoft, fg: colors.primary, dot: colors.primary },
  neutral: { bg: colors.sunken, fg: colors.inkSoft, dot: colors.inkMuted },
};

export function StatusBadge({ label, tone = 'neutral' }: StatusBadgeProps) {
  const palette = TONE_MAP[tone];
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <View style={[styles.dot, { backgroundColor: palette.dot }]} />
      <Text numberOfLines={1} style={[styles.text, { color: palette.fg }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexShrink: 0,
    maxWidth: '100%',
    borderRadius: radius.pill,
    paddingHorizontal: spacing[2] + 2,
    paddingVertical: spacing[1],
  },
  dot: {
    width: 6,
    height: 6,
    flexShrink: 0,
    borderRadius: radius.pill,
    marginRight: spacing[1] + 2,
  },
  text: {
    flexShrink: 1,
    fontFamily: fonts.bodyBold,
    fontSize: typeScale.xs,
    lineHeight: 16,
  },
});
