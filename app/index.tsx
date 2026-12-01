import React, { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  ChefHat,
  ChevronRight,
  QrCode,
  Server,
  ShieldCheck,
  UtensilsCrossed,
} from 'lucide-react-native';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { getDefaultStaffRouteForRole } from '@/domain/businessRules';
import { useMobileStore } from '@/store/useMobileStore';
import { AppCard } from '@/components/ui/AppCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SkeletonLoader } from '@/components/ui/SkeletonLoader';

export default function PortalHomeScreen() {
  const router = useRouter();
  const isHydrating = useMobileStore((s) => s.isHydrating);
  const authUser = useMobileStore((s) => s.authUser);
  const apiBaseUrl = useMobileStore((s) => s.apiBaseUrl);
  const backendConnected = useMobileStore((s) => s.backendConnected);
  const backendEngineLabel = useMobileStore((s) => s.backendEngineLabel);
  const tableCount = useMobileStore((s) => s.snapshot.tbl_ban.length);
  const dishCount = useMobileStore((s) => s.snapshot.tbl_mon_an.length);

  useEffect(() => {
    if (!isHydrating && authUser) {
      const target = getDefaultStaffRouteForRole(authUser.role);
      router.replace(target);
    }
  }, [isHydrating, authUser, router]);

  if (isHydrating) {
    return (
      <View style={styles.loadingWrap}>
        <Text style={[typography.h1, styles.brandTitle]}>Atelier d&apos;Asie</Text>
        <Text style={[typography.small, styles.loadingSub]}>
          Đang khôi phục phiên và kết nối máy chủ Render...
        </Text>
        <SkeletonLoader lines={3} height={96} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerBlock}>
        <View style={styles.brandRow}>
          <View style={styles.seal}>
            <UtensilsCrossed size={22} color={colors.cream} />
          </View>
          <StatusBadge
            label={backendConnected ? 'Render Trực tuyến' : 'Chờ kết nối Server'}
            tone={backendConnected ? 'empty' : 'booked'}
          />
        </View>

        <Text style={[typography.hero, styles.brandTitle]}>Atelier d&apos;Asie</Text>
        <Text style={[typography.small, styles.subtitle]}>
          Hệ thống Điều hành Chuỗi Nhà hàng Ẩm thực Châu Á (AC-RMS Mobile)
        </Text>
      </View>

      {/* Khối chính nổi bật: Cổng Thực khách Mobile QR */}
      <Pressable
        onPress={() => router.push('/(qr)/scan')}
        style={({ pressed }) => [pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel="Mở Cổng Khách hàng Mobile QR"
      >
        <AppCard accentColor={colors.primary} style={styles.featuredCard}>
          <View style={styles.cardTopRow}>
            <View style={[styles.iconTile, { backgroundColor: colors.primarySoft }]}>
              <QrCode size={26} color={colors.primary} />
            </View>
            <StatusBadge label="Khách hàng tại bàn" tone="primary" />
          </View>
          <Text style={[typography.h2, styles.cardTitle]}>Quét mã QR gọi món</Text>
          <Text style={[typography.small, styles.cardBody]}>
            Khóa phiên theo đúng số bàn, duyệt thực đơn 5 trường phái Á Châu, chọn độ cay, theo dõi
            bếp KDS realtime và gọi phục vụ nhanh.
          </Text>
          <View style={styles.cardFooter}>
            <Text style={[typography.smallBold, { color: colors.primary, flex: 1 }]}>
              Mở Camera quét QR bàn
            </Text>
            <ChevronRight size={18} color={colors.primary} />
          </View>
        </AppCard>
      </Pressable>

      {/* Khối thứ hai: Không gian điều hành Nội bộ */}
      <Pressable
        onPress={() => router.push('/(auth)/login')}
        style={({ pressed }) => [pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel="Đăng nhập Nhân viên nội bộ"
      >
        <AppCard style={styles.staffCard}>
          <View style={styles.cardTopRow}>
            <View style={[styles.iconTile, { backgroundColor: colors.chromeRaised }]}>
              <ChefHat size={24} color={colors.goldBright} />
            </View>
            <StatusBadge label="Xác thực JWT · RBAC" tone="gold" />
          </View>
          <Text style={[typography.h2, styles.staffTitle]}>Đăng nhập Nhân viên</Text>
          <Text style={[typography.small, styles.staffBody]}>
            Đầy đủ 6 vai trò RBAC: Phục vụ, Bếp KDS realtime, Thu ngân Read-Only (403), Nhân sự
            phân ca & nghỉ phép 3 trạng thái, Quản lý sảnh và Sổ quỹ Chủ nhà hàng.
          </Text>
          <View style={styles.cardFooter}>
            <View style={[styles.inlineRow, { flex: 1, minWidth: 0 }]}>
              <ShieldCheck size={16} color={colors.goldBright} />
              <Text style={[typography.smallBold, { color: colors.chromeInk, flex: 1 }]}>
                Vào màn hình đăng nhập nội bộ
              </Text>
            </View>
            <ChevronRight size={18} color={colors.goldBright} />
          </View>
        </AppCard>
      </Pressable>

      {/* Thông tin kết nối máy chủ Render */}
      <AppCard warm style={styles.serverCard}>
        <View style={styles.serverHeader}>
          <Server size={16} color={colors.inkMuted} />
          <Text style={[typography.captionBold, styles.serverLabel]}>MÁY CHỦ ĐỒNG BỘ HIỆN TẠI</Text>
        </View>
        <Text style={[typography.smallMedium, styles.serverUrl]} numberOfLines={1}>
          {apiBaseUrl}
        </Text>
        <Text style={typography.caption}>
          {backendEngineLabel} · {tableCount} bàn · {dishCount} món ăn đã đồng bộ
        </Text>
      </AppCard>
    </ScrollView>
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
  loadingWrap: {
    flex: 1,
    backgroundColor: colors.canvas,
    padding: spacing[6],
    justifyContent: 'center',
    gap: spacing[4],
  },
  loadingSub: {
    color: colors.inkMuted,
  },
  headerBlock: {
    marginTop: spacing[2],
    marginBottom: spacing[1],
    gap: spacing[2],
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing[1],
  },
  seal: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    color: colors.ink,
  },
  subtitle: {
    color: colors.inkMuted,
  },
  featuredCard: {
    gap: spacing[3],
  },
  staffCard: {
    backgroundColor: colors.chrome,
    borderColor: colors.chromeLine,
    gap: spacing[3],
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconTile: {
    width: 48,
    height: 48,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    color: colors.ink,
  },
  cardBody: {
    color: colors.inkSoft,
  },
  staffTitle: {
    color: colors.chromeInk,
  },
  staffBody: {
    color: colors.chromeMuted,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing[2],
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
  serverCard: {
    gap: spacing[1],
  },
  serverHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  serverLabel: {
    color: colors.inkMuted,
    letterSpacing: 0.6,
  },
  serverUrl: {
    color: colors.ink,
  },
});
