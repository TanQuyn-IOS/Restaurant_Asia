import * as Haptics from 'expo-haptics';

/**
 * Phản hồi rung Haptic cho chuông Ting Bếp, hành động thành công và cảnh báo chặn 403/lỗi.
 * An toàn trên cả thiết bị không hỗ trợ rung hoặc chạy Web preview.
 */
export const tingFeedback = {
  async playTingHaptic(): Promise<void> {
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setTimeout(() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      }, 140);
    } catch {
      // Haptics không khả dụng trên thiết bị này
    }
  },

  async playActionImpact(): Promise<void> {
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {
      // ignore
    }
  },

  async playErrorHaptic(): Promise<void> {
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } catch {
      // ignore
    }
  },
};
