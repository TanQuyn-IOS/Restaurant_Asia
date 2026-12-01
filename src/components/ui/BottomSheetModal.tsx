import React from 'react';
import {
  DimensionValue,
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
  title: string;
  subtitle?: string;
  maxHeight?: DimensionValue;
  closeAccessibilityLabel?: string;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Khung Bottom Sheet dùng chung cho toàn bộ các hộp thoại:
 * - Tích hợp `KeyboardAvoidingView` trên iOS để bàn phím không che ô nhập / nút xác nhận.
 * - Cộng `useSafeAreaInsets().bottom` chống đè thanh cử chỉ đáy trên Android & iPhone.
 */
export function BottomSheetModal({
  visible,
  title,
  subtitle,
  maxHeight = '88%',
  closeAccessibilityLabel = 'Đóng hộp thoại',
  onClose,
  footer,
  children,
}: BottomSheetModalProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={[
            styles.sheet,
            {
              maxHeight,
              paddingBottom: Math.max(insets.bottom, spacing[4]) + spacing[2],
            },
          ]}
        >
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Text style={typography.h2} numberOfLines={2}>
                {title}
              </Text>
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

          {children}

          {footer ? <View style={styles.footer}>{footer}</View> : null}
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
    paddingHorizontal: spacing[5],
    paddingTop: spacing[5],
    gap: spacing[3],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  footer: {
    paddingTop: spacing[1],
  },
});
