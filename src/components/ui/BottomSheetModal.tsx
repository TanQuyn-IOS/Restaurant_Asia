import React from 'react';
import {
  type DimensionValue,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { colors, radius, spacing, typography } from '@/theme/tokens';

interface BottomSheetModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxHeight?: DimensionValue;
  /** Dùng cho modal có ScrollView & footer phủ kín mép ngang (như CartSheetModal). */
  flushBody?: boolean;
  closeAccessibilityLabel?: string;
  headerExtra?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Khung bottom-sheet dùng chung: tự động tránh bàn phím và căn safe-area đáy/đỉnh trên mobile.
 */
export function BottomSheetModal({
  visible,
  onClose,
  title,
  subtitle,
  maxHeight = '90%',
  flushBody = false,
  closeAccessibilityLabel = 'Đóng hộp thoại',
  headerExtra,
  footer,
  children,
}: BottomSheetModalProps) {
  const insets = useSafeAreaInsets();
  const bottomSafe = Math.max(insets.bottom, spacing[4]) + spacing[2];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={[
          styles.backdrop,
          { paddingTop: Math.max(insets.top + spacing[3], spacing[6]) },
        ]}
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
      >
        <View
          style={[
            styles.sheet,
            { maxHeight },
            flushBody
              ? styles.sheetFlush
              : [styles.sheetPadded, { paddingBottom: bottomSafe }],
          ]}
        >
          <View style={[styles.header, flushBody && styles.headerFlush]}>
            <View style={styles.headerLeft}>
              <Text style={typography.h2}>{title}</Text>
              {subtitle ? <Text style={typography.caption}>{subtitle}</Text> : null}
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={closeAccessibilityLabel}
            >
              <X size={22} color={colors.ink} />
            </Pressable>
          </View>

          {headerExtra}

          {children}

          {footer ? (
            flushBody ? (
              <View style={[styles.flushFooter, { paddingBottom: bottomSafe }]}>{footer}</View>
            ) : (
              footer
            )
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.backdrop,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.canvas,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
  },
  sheetPadded: {
    paddingHorizontal: spacing[5],
    paddingTop: spacing[5],
    gap: spacing[3],
  },
  sheetFlush: {
    paddingTop: spacing[4],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  headerFlush: {
    paddingHorizontal: spacing[5],
    paddingBottom: spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  headerLeft: {
    flex: 1,
    gap: 2,
  },
  flushFooter: {
    backgroundColor: colors.paper,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingHorizontal: spacing[4],
    paddingTop: spacing[4],
    gap: spacing[3],
  },
});
