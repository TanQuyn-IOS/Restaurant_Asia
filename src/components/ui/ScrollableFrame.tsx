import React from 'react';
import { ScrollView, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { ChevronsUpDown } from 'lucide-react-native';
import { colors, fonts, radius, spacing, typeScale } from '@/theme/tokens';

export type ScrollableFrameTone = 'default' | 'warm' | 'plain' | 'dark';

interface ScrollableFrameProps {
  title?: string;
  itemCount?: number;
  maxHeight?: number;
  tone?: ScrollableFrameTone;
  contentGap?: number;
  contentPadding?: number;
  scrollHintThreshold?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

const TONE_PALETTE: Record<
  ScrollableFrameTone,
  { bg: string; border: string; headerBg: string; titleColor: string; hintColor: string }
> = {
  default: {
    bg: colors.sunken,
    border: colors.lineStrong,
    headerBg: colors.paperWarm,
    titleColor: colors.inkSoft,
    hintColor: colors.inkMuted,
  },
  warm: {
    bg: colors.paperWarm,
    border: colors.lineStrong,
    headerBg: colors.sunken,
    titleColor: colors.inkSoft,
    hintColor: colors.inkMuted,
  },
  plain: {
    bg: colors.paper,
    border: colors.line,
    headerBg: colors.paperWarm,
    titleColor: colors.inkSoft,
    hintColor: colors.inkMuted,
  },
  dark: {
    bg: colors.chromeRaised,
    border: colors.chromeLine,
    headerBg: colors.chrome,
    titleColor: colors.chromeInk,
    hintColor: colors.chromeMuted,
  },
};

/**
 * Khung cuộn độc lập kiểu hộp chat:
 * - Giới hạn chiều cao tối đa (`maxHeight`) để danh sách dài không kéo giãn toàn màn hình.
 * - Bật `nestedScrollEnabled` + `persistentScrollbar` để vuốt mượt bên trong ScrollView cha trên cả Android & iOS.
 */
export function ScrollableFrame({
  title,
  itemCount,
  maxHeight = 420,
  tone = 'default',
  contentGap = spacing[3],
  contentPadding = spacing[3],
  scrollHintThreshold = 2,
  style,
  children,
}: ScrollableFrameProps) {
  const palette = TONE_PALETTE[tone];
  const showScrollHint = (itemCount ?? 0) > scrollHintThreshold;

  return (
    <View
      style={[
        styles.frame,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
        },
        style,
      ]}
    >
      {title ? (
        <View
          style={[
            styles.header,
            {
              backgroundColor: palette.headerBg,
              borderBottomColor: palette.border,
            },
          ]}
        >
          <Text numberOfLines={1} style={[styles.titleText, { color: palette.titleColor }]}>
            {title}
            {itemCount !== undefined ? ` (${itemCount})` : ''}
          </Text>
          {showScrollHint ? (
            <View style={styles.hintWrap}>
              <ChevronsUpDown size={13} color={palette.hintColor} />
              <Text style={[styles.hintText, { color: palette.hintColor }]}>Vuốt khung</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <ScrollView
        nestedScrollEnabled
        persistentScrollbar
        showsVerticalScrollIndicator
        keyboardShouldPersistTaps="handled"
        style={{ maxHeight }}
        contentContainerStyle={{
          padding: contentPadding,
          gap: contentGap,
        }}
      >
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderWidth: 1,
    borderRadius: radius.xl,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderBottomWidth: 1,
  },
  titleText: {
    flex: 1,
    flexShrink: 1,
    fontFamily: fonts.bodyBold,
    fontSize: typeScale.xs,
    letterSpacing: 0.3,
  },
  hintWrap: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  hintText: {
    fontFamily: fonts.bodyMedium,
    fontSize: typeScale.xs,
  },
});
