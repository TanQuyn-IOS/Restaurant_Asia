import { Alert, Platform } from 'react-native';

/**
 * Hộp thoại xác nhận đa nền tảng (Native Alert.alert + Web window.confirm).
 * Khắc phục việc Alert.alert có nút callback không hoạt động trên React Native Web.
 */
export function confirmActionDialog(options: {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
  onConfirm: () => void;
}): void {
  const {
    title,
    message,
    confirmText = 'Xác nhận',
    cancelText = 'Hủy',
    destructive = false,
    onConfirm,
  } = options;

  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (window.confirm(`${title}\n\n${message}`)) {
        onConfirm();
      }
      return;
    }
    onConfirm();
    return;
  }

  Alert.alert(title, message, [
    { text: cancelText, style: 'cancel' },
    {
      text: confirmText,
      style: destructive ? 'destructive' : 'default',
      onPress: onConfirm,
    },
  ]);
}
