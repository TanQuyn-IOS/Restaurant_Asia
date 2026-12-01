import { Alert, Platform } from 'react-native';

/**
 * Hộp thoại xác nhận đa nền tảng (Alert.alert trên iOS/Android, window.confirm trên Web).
 */
export function confirmActionDialog(options: {
  title: string;
  message: string;
  cancelLabel?: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
}): void {
  if (Platform.OS === 'web' && typeof globalThis.confirm === 'function') {
    const accepted = globalThis.confirm(`${options.title}\n\n${options.message}`);
    if (accepted) {
      options.onConfirm();
    }
    return;
  }

  Alert.alert(options.title, options.message, [
    { text: options.cancelLabel ?? 'Hủy', style: 'cancel' },
    {
      text: options.confirmLabel,
      style: options.destructive ? 'destructive' : 'default',
      onPress: options.onConfirm,
    },
  ]);
}
