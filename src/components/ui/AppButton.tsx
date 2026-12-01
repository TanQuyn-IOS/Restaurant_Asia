import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { colors, fonts, radius, spacing, touchTarget, typeScale } from '@/theme/tokens';

export type AppButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'success'
  | 'gold';

interface AppButtonProps {
  label: string;
  onPress: () => void;
  variant?: AppButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
  fullWidth?: boolean;
  numberOfLines?: number;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

const VARIANT_BG: Record<AppButtonVariant, string> = {
  primary: colors.primary,
  secondary: colors.paperWarm,
  ghost: 'transparent',
  danger: colors.stServing,
  success: colors.stEmpty,
  gold: colors.gold,
};

const VARIANT_TEXT: Record<AppButtonVariant, string> = {
  primary: colors.white,
  secondary: colors.ink,
  ghost: colors.inkSoft,
  danger: colors.white,
  success: colors.white,
  gold: colors.white,
};

const VARIANT_BORDER: Record<AppButtonVariant, string> = {
  primary: colors.primary,
  secondary: colors.lineStrong,
  ghost: 'transparent',
  danger: colors.stServing,
  success: colors.stEmpty,
  gold: colors.gold,
};

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  compact = false,
  fullWidth = false,
  numberOfLines = 2,
  icon,
  style,
  accessibilityLabel,
}: AppButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [
        styles.base,
        compact ? styles.compact : styles.regular,
        fullWidth && styles.fullWidth,
        {
          backgroundColor: VARIANT_BG[variant],
          borderColor: VARIANT_BORDER[variant],
          opacity: isDisabled ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={VARIANT_TEXT[variant]} />
      ) : (
        <View style={styles.content}>
          {icon ? <View style={styles.iconWrap}>{icon}</View> : null}
          <Text
            numberOfLines={numberOfLines}
            adjustsFontSizeToFit={numberOfLines === 1}
            minimumFontScale={0.85}
            style={[
              styles.label,
              {
                color: VARIANT_TEXT[variant],
                fontSize: compact ? typeScale.xs : typeScale.sm,
                lineHeight: compact ? 16 : 19,
              },
            ]}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[4],
  },
  regular: {
    minHeight: touchTarget.minHeight,
    paddingVertical: spacing[3],
  },
  compact: {
    minHeight: touchTarget.compactHeight,
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[3],
  },
  fullWidth: {
    width: '100%',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrap: {
    marginRight: spacing[2],
  },
  label: {
    flexShrink: 1,
    fontFamily: fonts.bodyBold,
    textAlign: 'center',
  },
});
