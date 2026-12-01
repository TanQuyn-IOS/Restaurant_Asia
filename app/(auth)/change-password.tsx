import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, KeyRound } from 'lucide-react-native';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { useMobileStore } from '@/store/useMobileStore';
import { safeGoBack } from '@/services/navigation';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';

export default function ChangePasswordScreen() {
  const router = useRouter();
  const authUser = useMobileStore((s) => s.authUser);
  const changeOwnPassword = useMobileStore((s) => s.changeOwnPassword);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async () => {
    setErrorMsg(null);
    setSaving(true);
    const res = await changeOwnPassword(currentPassword, newPassword, confirmPassword);
    setSaving(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Không thể đổi mật khẩu.');
      return;
    }

    safeGoBack(router, '/(staff)/profile');
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable onPress={() => safeGoBack(router, '/(staff)/profile')} style={styles.backBtn}>
          <ArrowLeft size={20} color={colors.ink} />
          <Text style={typography.smallMedium}>Quay lại hồ sơ</Text>
        </Pressable>

        <View style={styles.header}>
          <Text style={typography.h1}>Đổi mật khẩu</Text>
          <Text style={[typography.small, { color: colors.inkMuted }]}>
            Tài khoản đang đăng nhập: {authUser?.ten_dang_nhap ?? 'Chưa xác định'}
          </Text>
        </View>

        <AppCard style={styles.card}>
          <View style={styles.field}>
            <Text style={typography.smallBold}>Mật khẩu hiện tại</Text>
            <TextInput
              value={currentPassword}
              onChangeText={setCurrentPassword}
              secureTextEntry
              placeholder="Nhập mật khẩu hiện tại"
              placeholderTextColor={colors.inkFaint}
              style={styles.input}
            />
          </View>

          <View style={styles.field}>
            <Text style={typography.smallBold}>Mật khẩu mới (tối thiểu 6 ký tự)</Text>
            <TextInput
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              placeholder="Nhập mật khẩu mới"
              placeholderTextColor={colors.inkFaint}
              style={styles.input}
            />
          </View>

          <View style={styles.field}>
            <Text style={typography.smallBold}>Xác nhận mật khẩu mới</Text>
            <TextInput
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              placeholder="Nhập lại mật khẩu mới"
              placeholderTextColor={colors.inkFaint}
              style={styles.input}
            />
          </View>

          {errorMsg ? (
            <View style={styles.errorBox}>
              <Text style={[typography.caption, { color: colors.stServingInk }]}>{errorMsg}</Text>
            </View>
          ) : null}

          <AppButton
            label={saving ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
            icon={<KeyRound size={16} color={colors.white} />}
            loading={saving}
            onPress={handleSubmit}
            fullWidth
          />
        </AppCard>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  container: {
    padding: spacing[5],
    gap: spacing[4],
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    alignSelf: 'flex-start',
  },
  header: {
    gap: spacing[1],
  },
  card: {
    gap: spacing[4],
  },
  field: {
    gap: spacing[2],
  },
  input: {
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.sunken,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    paddingHorizontal: spacing[3],
    fontFamily: fonts.bodyRegular,
    fontSize: typeScale.sm,
    color: colors.ink,
  },
  errorBox: {
    backgroundColor: colors.stServingSoft,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.stServing,
    padding: spacing[3],
  },
});
