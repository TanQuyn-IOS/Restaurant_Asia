import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, Bell, CheckCircle2, X } from 'lucide-react-native';
import { colors, fonts, radius, shadows, spacing, typeScale } from '@/theme/tokens';

export interface BannerAlert {
  type: 'success' | 'warning' | 'error' | 'ting';
  text: string;
}

interface AlertBannerProps {
  alert: BannerAlert | null;
  onDismiss: () => void;
}

export function AlertBanner({ alert, onDismiss }: AlertBannerProps) {
  if (!alert) return null;

  const palette =
    alert.type === 'error'
      ? { bg: colors.stServingSoft, fg: colors.stServingInk, border: colors.stServing }
      : alert.type === 'warning'
        ? { bg: colors.stBookedSoft, fg: colors.stBookedInk, border: colors.stBooked }
        : alert.type === 'ting'
          ? { bg: colors.chrome, fg: colors.chromeInk, border: colors.goldBright }
          : { bg: colors.stEmptySoft, fg: colors.stEmptyInk, border: colors.stEmpty };

  const icon =
    alert.type === 'error' || alert.type === 'warning' ? (
      <AlertTriangle size={18} color={palette.fg} />
    ) : alert.type === 'ting' ? (
      <Bell size={18} color={colors.goldBright} />
    ) : (
      <CheckCircle2 size={18} color={palette.fg} />
    );

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={[
        styles.container,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <View style={styles.icon}>{icon}</View>
      <Text style={[styles.text, { color: palette.fg }]}>{alert.text}</Text>
      <Pressable
        onPress={onDismiss}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Đóng thông báo"
      >
        <X size={18} color={palette.fg} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing[4],
    marginTop: spacing[2],
    marginBottom: spacing[1],
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[3],
    borderRadius: radius.lg,
    borderWidth: 1,
    ...shadows.lift,
  },
  icon: {
    marginRight: spacing[2],
  },
  text: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: typeScale.xs,
    lineHeight: 18,
    marginRight: spacing[2],
  },
});
