import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Flame,
  KeyRound,
  LogOut,
  QrCode,
  RefreshCw,
  Server,
  ShieldAlert,
  UserCheck,
} from 'lucide-react-native';
import { colors, fonts, radius, spacing, touchTarget, typeScale, typography } from '@/theme/tokens';
import { useMobileStore } from '@/store/useMobileStore';
import { getRoleLabel } from '@/domain/businessRules';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { StatusBadge } from '@/components/ui/StatusBadge';

export default function StaffProfileScreen() {
  const router = useRouter();
  const authUser = useMobileStore((s) => s.authUser);
  const apiBaseUrl = useMobileStore((s) => s.apiBaseUrl);
  const backendConnected = useMobileStore((s) => s.backendConnected);
  const backendEngineLabel = useMobileStore((s) => s.backendEngineLabel);
  const lastSyncedAt = useMobileStore((s) => s.lastSyncedAt);
  const setApiBaseUrl = useMobileStore((s) => s.setApiBaseUrl);
  const refreshStateFromServer = useMobileStore((s) => s.refreshStateFromServer);
  const fetchOwnerCashflowReport = useMobileStore((s) => s.fetchOwnerCashflowReport);
  const logoutStaff = useMobileStore((s) => s.logoutStaff);

  const [serverDraft, setServerDraft] = useState(apiBaseUrl);
  const [savingUrl, setSavingUrl] = useState(false);

  useEffect(() => {
    setServerDraft(apiBaseUrl);
  }, [apiBaseUrl]);
  const [urlFeedback, setUrlFeedback] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [testingOwnerGuard, setTestingOwnerGuard] = useState(false);
  const [ownerGuardResult, setOwnerGuardResult] = useState<{
    status: number;
    message: string;
  } | null>(null);

  const handleSaveServer = async () => {
    setSavingUrl(true);
    setUrlFeedback(null);
    const res = await setApiBaseUrl(serverDraft);
    setSavingUrl(false);
    setUrlFeedback(res.message);
  };

  const handleManualSync = async () => {
    setRefreshing(true);
    await refreshStateFromServer(false);
    setRefreshing(false);
  };

  const handleVerifyOwnerGuard403 = async () => {
    setTestingOwnerGuard(true);
    const res = await fetchOwnerCashflowReport();
    setTestingOwnerGuard(false);
    setOwnerGuardResult({
      status: res.status || (res.ok ? 200 : 403),
      message: res.ok ? 'Truy cập hợp lệ (Chủ nhà hàng).' : res.message,
    });
  };

  const handleLogout = async () => {
    await logoutStaff();
    router.replace('/');
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      <Text style={typography.h1}>Tài khoản & Hệ thống</Text>

      <AppCard accentColor={colors.primary} style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.rowInlineFlex}>
            <UserCheck size={20} color={colors.primary} />
            <Text style={[typography.h3, styles.flexText]}>
              {authUser?.ho_ten ?? 'Chưa đăng nhập'}
            </Text>
          </View>
          {authUser ? <StatusBadge label={getRoleLabel(authUser.role)} tone="gold" /> : null}
        </View>

        <View style={styles.metaGrid}>
          <Text style={typography.small}>
            Tên đăng nhập:{' '}
            <Text style={typography.smallBold}>{authUser?.ten_dang_nhap ?? '—'}</Text>
          </Text>
          <Text style={typography.small}>
            Mã nhân viên: <Text style={typography.smallBold}>{authUser?.ma_nhan_vien ?? '—'}</Text>
          </Text>
          <Text style={typography.small}>
            Quyền RBAC: <Text style={typography.smallBold}>{authUser?.role ?? '—'}</Text>
          </Text>
        </View>

        <View style={styles.actionRow}>
          <AppButton
            label="Đổi mật khẩu"
            variant="secondary"
            compact
            icon={<KeyRound size={15} color={colors.ink} />}
            onPress={() => router.push('/(auth)/change-password')}
            style={styles.flexBtn}
          />
          <AppButton
            label="Mở Quét QR"
            variant="secondary"
            compact
            icon={<QrCode size={15} color={colors.ink} />}
            onPress={() => router.push('/(qr)/scan')}
            style={styles.flexBtn}
          />
        </View>

        {authUser?.role === 'Owner' ? (
          <AppButton
            label="Mở nhanh Màn hình Bếp KDS"
            variant="gold"
            compact
            icon={<Flame size={15} color={colors.white} />}
            onPress={() => router.push('/(staff)/kds')}
            fullWidth
          />
        ) : null}
      </AppCard>

      {/* Kiểm chứng chốt chặn bảo mật tài chính FR-19 cho Manager / nhân viên phi-Chủ */}
      {authUser && authUser.role !== 'Owner' ? (
        <AppCard warm accentColor={colors.stServing} style={styles.card}>
          <View style={styles.rowInline}>
            <ShieldAlert size={18} color={colors.stServing} />
            <Text style={[typography.smallBold, styles.flexText]}>
              Kiểm chứng chốt chặn tài chính (FR-19)
            </Text>
          </View>
          <Text style={typography.caption}>
            Tab Chủ nhà hàng (Sổ quỹ dòng tiền & Kho) đã bị ẩn khỏi thanh điều hướng của vai trò{' '}
            {getRoleLabel(authUser.role)}. Bạn có thể thử gọi trực tiếp API{' '}
            /api/v1/owner/cashflow để xác nhận mã chặn HTTP 403 từ backend.
          </Text>
          <AppButton
            label={
              testingOwnerGuard
                ? 'Đang kiểm tra API...'
                : 'Thử gọi API Sổ quỹ Chủ (Kỳ vọng HTTP 403)'
            }
            variant="secondary"
            compact
            loading={testingOwnerGuard}
            onPress={handleVerifyOwnerGuard403}
            fullWidth
          />
          {ownerGuardResult ? (
            <View style={styles.guardBox}>
              <Text style={[typography.captionBold, { color: colors.stServingInk }]}>
                HTTP {ownerGuardResult.status}
              </Text>
              <Text style={[typography.caption, { color: colors.stServingInk }]}>
                {ownerGuardResult.message}
              </Text>
            </View>
          ) : null}
        </AppCard>
      ) : null}

      <AppCard style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.rowInlineFlex}>
            <Server size={18} color={colors.inkSoft} />
            <Text style={[typography.h3, styles.flexText]}>Kết nối Backend Render</Text>
          </View>
          <StatusBadge
            label={backendConnected ? 'Đã kết nối' : 'Ngoại tuyến'}
            tone={backendConnected ? 'empty' : 'serving'}
          />
        </View>

        <Text style={typography.caption}>
          Engine: {backendEngineLabel}
          {lastSyncedAt
            ? ` · Đồng bộ gần nhất: ${new Date(lastSyncedAt).toLocaleTimeString('vi-VN', {
                hour12: false,
              })}`
            : ''}
        </Text>

        <TextInput
          value={serverDraft}
          onChangeText={setServerDraft}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={styles.input}
        />

        {urlFeedback ? <Text style={typography.caption}>{urlFeedback}</Text> : null}

        <View style={styles.actionRow}>
          <AppButton
            label="Đồng bộ ngay"
            variant="secondary"
            compact
            loading={refreshing}
            icon={<RefreshCw size={15} color={colors.ink} />}
            onPress={handleManualSync}
            style={styles.flexBtn}
          />
          <AppButton
            label="Lưu URL"
            variant="primary"
            compact
            loading={savingUrl}
            onPress={handleSaveServer}
            style={styles.flexBtn}
          />
        </View>
      </AppCard>

      <AppButton
        label="Đăng xuất tài khoản"
        variant="danger"
        icon={<LogOut size={16} color={colors.white} />}
        onPress={handleLogout}
        fullWidth
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  container: {
    padding: spacing[4],
    paddingBottom: spacing[10],
    gap: spacing[4],
  },
  card: {
    gap: spacing[3],
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  rowInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  rowInlineFlex: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  flexText: {
    flex: 1,
    flexShrink: 1,
  },
  metaGrid: {
    gap: spacing[1],
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  flexBtn: {
    flex: 1,
  },
  guardBox: {
    backgroundColor: colors.stServingSoft,
    borderWidth: 1,
    borderColor: colors.stServing,
    borderRadius: radius.md,
    padding: spacing[3],
    gap: 2,
  },
  input: {
    minHeight: touchTarget.compactHeight,
    backgroundColor: colors.sunken,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    paddingHorizontal: spacing[3],
    fontFamily: fonts.bodyRegular,
    fontSize: typeScale.sm,
    color: colors.ink,
  },
});
