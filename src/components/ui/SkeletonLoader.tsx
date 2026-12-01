import React, { useEffect, useRef } from 'react';
import { Animated, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { colors, radius, spacing } from '@/theme/tokens';

interface SkeletonLoaderProps {
  lines?: number;
  height?: number;
  style?: StyleProp<ViewStyle>;
}

export function SkeletonLoader({ lines = 3, height = 72, style }: SkeletonLoaderProps) {
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.9, duration: 750, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.45, duration: 750, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <View style={[styles.wrap, style]}>
      {Array.from({ length: lines }).map((_, idx) => (
        <Animated.View key={idx} style={[styles.block, { height, opacity }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing[3],
  },
  block: {
    backgroundColor: colors.sunken,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
  },
});
