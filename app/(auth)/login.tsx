import React, { useEffect, useState } from 'react';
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
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Server,
  User,
} from 'lucide-react-native';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { useMobileStore } from '@/store/useMobileStore';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { getDefaultStaffRouteForRole } from '@/domain/businessRules';
import { DEFAULT_RENDER_API_URL } from '@/services/config';
import { safeGoBack } from '@/services/navigation';

const DEMO_ACCOUNTS = [
  { label: 'Phục vụ', username: 'waiter.thien' },
  { label: 'Bếp KDS', username: 'chef.hao' },
  { label: 'Thu ngân', username: 'cashier.anh' },
  { label: 'Nhân sự HR', username: 'hr.trang' },
  { label: 'Quản lý', username: 'manager.thang' },
  { label: 'Chủ NH', username: 'owner.quyn' },
];

export default function StaffLoginScreen() {
  const router = useRouter();
  const loginStaff = useMobileStore((s) => s.loginStaff);
  const apiBaseUrl = useMobileStore((s) => s.apiBaseUrl);
  const setApiBaseUrl = useMobileStore((s) => s.setApiBaseUrl);
  const testServerConnection = useMobileStore((s) => s.testServerConnection);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [showServerPanel, setShowServerPanel] = useState(false);
  const [serverDraft, setServerDraft] = useState(apiBaseUrl);
  const [serverStatus, setServerStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [testingServer, setTestingServer] = useState(false);

  useEffect(() => {
    setServerDraft(apiBaseUrl);
  }, [apiBaseUrl]);

  const handleLogin = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    const res = await loginStaff(username, password);
    setSubmitting(false);

    if (!res.ok || !res.user) {
      setErrorMsg(res.error || 'Đăng nhập không thành công.');
      return;
    }

    const nextRoute = getDefaultStaffRouteForRole(res.user.role);
    router.replace(nextRoute);
  };

  const handleSaveServer = async () => {
    setTestingServer(true);
    setServerStatus(null);
    const res = await setApiBaseUrl(serverDraft);
    setTestingServer(false);
    setServerStatus({ ok: res.ok, text: res.message });
  };

  const handlePingServer = async () => {
    setTestingServer(true);
    setServerStatus(null);
    const res = await testServerConnection(serverDraft);
    setTestingServer(false);
    setServerStatus({ ok: res.ok, text: res.message });
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          onPress={() => safeGoBack(router, '/')}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <ArrowLeft size={20} color={colors.ink} />
          <Text style={typography.smallMedium}>Cổng chọn chế độ</Text>
        </Pressable>

        <View style={styles.header}>
          <Text style={typography.h1}>Đăng nhập nội bộ</Text>
          <Text style={[typography.small, { color: colors.inkMuted }]}>
            Xác thực JWT trực tiếp với máy chủ AC-RMS trên Render.
          </Text>
        </View>

        <AppCard style={styles.formCard}>
          <View style={styles.field}>
            <Text style={typography.smallBold}>Tên đăng nhập</Text>
            <View style={styles.inputRow}>
              <User size={18} color={colors.inkMuted} />
              <TextInput
                value={username}
                onChangeText={setUsername}
                placeholder="vd: waiter.thien hoặc chef.hao"
                placeholderTextColor={colors.inkFaint}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                style={styles.input}
              />
            </View>
          </View>

          <View style={styles.field}>
            <Text style={typography.smallBold}>Mật khẩu</Text>
            <View style={styles.inputRow}>
              <Lock size={18} color={colors.inkMuted} />
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Nhập mật khẩu (mặc định seed: 123456)"
                placeholderTextColor={colors.inkFaint}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                returnKeyType="done"
                onSubmitEditing={handleLogin}
                style={styles.input}
              />
              <Pressable
                onPress={() => setShowPassword((prev) => !prev)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                {showPassword ? (
                  <EyeOff size={18} color={colors.inkMuted} />
                ) : (
                  <Eye size={18} color={colors.inkMuted} />
                )}
              </Pressable>
            </View>
          </View>

          {errorMsg ? (
            <View style={styles.errorBox}>
              <Text style={[typography.caption, { color: colors.stServingInk }]}>{errorMsg}</Text>
            </View>
          ) : null}

          <AppButton
            label={submitting ? 'Đang xác thực...' : 'Đăng nhập vào ca'}
            onPress={handleLogin}
            loading={submitting}
            fullWidth
          />

          <View style={styles.demoWrap}>
            <Text style={typography.caption}>Chọn nhanh tài khoản mẫu (mật khẩu mặc định 123456):</Text>
            <View style={styles.chipRow}>
              {DEMO_ACCOUNTS.map((acc) => (
                <Pressable
                  key={acc.username}
                  onPress={() => {
                    setUsername(acc.username);
                    setErrorMsg(null);
                  }}
                  style={[
                    styles.chip,
                    username === acc.username && styles.chipActive,
                  ]}
                >
                  <Text
                    style={[
                      typography.captionBold,
                      username === acc.username && { color: colors.primary },
                    ]}
                  >
                    {acc.label} ({acc.username})
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </AppCard>

        {/* Cấu hình URL Backend Render / LAN */}
        <AppCard warm style={styles.serverCard}>
          <Pressable
            onPress={() => setShowServerPanel((prev) => !prev)}
            style={styles.serverToggle}
          >
            <View style={styles.serverToggleLeft}>
              <Server size={18} color={colors.inkSoft} />
              <View>
                <Text style={typography.smallBold}>Cấu hình máy chủ Backend</Text>
                <Text style={typography.caption} numberOfLines={1}>
                  {apiBaseUrl}
                </Text>
              </View>
            </View>
            <Text style={[typography.captionBold, { color: colors.primary }]}>
              {showServerPanel ? 'Thu gọn' : 'Chỉnh sửa'}
            </Text>
          </Pressable>

          {showServerPanel ? (
            <View style={styles.serverForm}>
              <TextInput
                value={serverDraft}
                onChangeText={setServerDraft}
                placeholder={DEFAULT_RENDER_API_URL}
                placeholderTextColor={colors.inkFaint}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={styles.serverInput}
              />
              <View style={styles.serverActions}>
                <AppButton
                  label="Kiểm tra"
                  variant="secondary"
                  compact
                  loading={testingServer}
                  onPress={handlePingServer}
                  style={styles.flexBtn}
                />
                <AppButton
                  label="Lưu & Kết nối"
                  variant="primary"
                  compact
                  loading={testingServer}
                  onPress={handleSaveServer}
                  style={styles.flexBtn}
                />
              </View>
              {serverStatus ? (
                <View style={styles.statusRow}>
                  <CheckCircle2
                    size={15}
                    color={serverStatus.ok ? colors.stEmpty : colors.stServing}
                  />
                  <Text
                    style={[
                      typography.caption,
                      {
                        flex: 1,
                        color: serverStatus.ok ? colors.stEmptyInk : colors.stServingInk,
                      },
                    ]}
                  >
                    {serverStatus.text}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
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
    paddingBottom: spacing[10],
    gap: spacing[4],
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    alignSelf: 'flex-start',
    paddingVertical: spacing[1],
  },
  header: {
    gap: spacing[1],
  },
  formCard: {
    gap: spacing[4],
  },
  field: {
    gap: spacing[2],
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.sunken,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    paddingHorizontal: spacing[3],
  },
  input: {
    flex: 1,
    fontFamily: fonts.bodyRegular,
    fontSize: typeScale.sm,
    color: colors.ink,
    paddingVertical: spacing[2],
  },
  errorBox: {
    backgroundColor: colors.stServingSoft,
    borderRadius: radius.md,
    padding: spacing[3],
    borderWidth: 1,
    borderColor: colors.stServing,
  },
  demoWrap: {
    gap: spacing[2],
    paddingTop: spacing[3],
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
  },
  chip: {
    minHeight: touchTarget.compactHeight,
    justifyContent: 'center',
    backgroundColor: colors.sunken,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
  },
  chipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  serverCard: {
    gap: spacing[3],
  },
  serverToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  serverToggleLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
  },
  serverForm: {
    gap: spacing[3],
    paddingTop: spacing[2],
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  serverInput: {
    minHeight: touchTarget.compactHeight,
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    paddingHorizontal: spacing[3],
    fontFamily: fonts.bodyRegular,
    fontSize: typeScale.sm,
    color: colors.ink,
  },
  serverActions: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  flexBtn: {
    flex: 1,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
});
