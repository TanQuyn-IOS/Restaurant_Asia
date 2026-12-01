import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { CloudLightning, RefreshCw, WifiOff } from 'lucide-react-native';
import { colors, fonts, radius, spacing, touchTarget, typeScale } from '@/theme/tokens';

interface OfflineBannerProps {
  isOffline: boolean;
  isWakingServer: boolean;
  backendConnected: boolean;
  onRetry: () => void;
}

export function OfflineBanner({
  isOffline,
  isWakingServer,
  backendConnected,
  onRetry,
}: OfflineBannerProps) {
  const [wakeElapsedSec, setWakeElapsedSec] = useState(0);

  useEffect(() => {
    if (!isWakingServer || isOffline) {
      setWakeElapsedSec(0);
      return;
    }
    const start = Date.now();
    const timer = setInterval(() => {
      setWakeElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [isWakingServer, isOffline]);

  if (!isOffline && !isWakingServer && backendConnected) {
    return null;
  }

  const isColdStart = !isOffline && isWakingServer;
  const bg = isOffline
    ? colors.stServingSoft
    : isColdStart
      ? colors.stBookedSoft
      : colors.infoSoft;
  const fg = isOffline
    ? colors.stServingInk
    : isColdStart
      ? colors.stBookedInk
      : colors.infoInk;
  const text = isOffline
    ? 'Mất kết nối mạng — đang hiển thị dữ liệu lưu cục bộ.'
    : isColdStart
      ? `Đang đánh thức máy chủ Render (${wakeElapsedSec > 0 ? `${wakeElapsedSec}s` : 'gói miễn phí 20–40s'})...`
      : 'Chưa kết nối tới máy chủ backend.';

  return (
    <View
      style={[styles.banner, { backgroundColor: bg }]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
    >
      <View style={styles.left}>
        {isOffline ? (
          <WifiOff size={16} color={fg} />
        ) : isColdStart ? (
          <ActivityIndicator size="small" color={fg} />
        ) : (
          <CloudLightning size={16} color={fg} />
        )}
        <Text style={[styles.text, { color: fg }]} numberOfLines={2}>
          {text}
        </Text>
      </View>
      {!isWakingServer ? (
        <Pressable
          onPress={onRetry}
          hitSlop={8}
          style={styles.retryBtn}
          accessibilityRole="button"
          accessibilityLabel="Thử kết nối lại máy chủ"
        >
          <RefreshCw size={14} color={fg} />
          <Text style={[styles.retryLabel, { color: fg }]}>Thử lại</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    marginRight: spacing[2],
  },
  text: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: typeScale.xs,
    lineHeight: 17,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: touchTarget.compactHeight,
    gap: spacing[1],
    paddingHorizontal: spacing[3],
    borderRadius: radius.md,
    backgroundColor: colors.white,
  },
  retryLabel: {
    fontFamily: fonts.bodyBold,
    fontSize: typeScale.xs,
  },
});
