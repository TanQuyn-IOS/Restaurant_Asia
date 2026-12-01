import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { colors, radius, shadows, spacing } from '@/theme/tokens';

interface AppCardProps {
  children: React.ReactNode;
  accentColor?: string;
  warm?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function AppCard({ children, accentColor, warm = false, style }: AppCardProps) {
  return (
    <View
      style={[
        styles.card,
        warm && styles.warm,
        accentColor ? { borderLeftWidth: 4, borderLeftColor: accentColor } : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.paper,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing[4],
    ...shadows.card,
  },
  warm: {
    backgroundColor: colors.paperWarm,
  },
});
