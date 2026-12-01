import React, { useEffect, useMemo } from 'react';
import { Tabs, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Crown,
  Flame,
  LayoutGrid,
  ReceiptText,
  UserCircle,
  Users,
} from 'lucide-react-native';
import { colors, fonts, typeScale } from '@/theme/tokens';
import { useMobileStore } from '@/store/useMobileStore';
import {
  getKdsSortedQueue,
  getVisibleStaffTabsForRole,
} from '@/domain/businessRules';

export default function StaffTabsLayout() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const authUser = useMobileStore((s) => s.authUser);
  const isHydrating = useMobileStore((s) => s.isHydrating);
  const snapshot = useMobileStore((s) => s.snapshot);

  useEffect(() => {
    if (!isHydrating && !authUser) {
      router.replace('/');
    }
  }, [isHydrating, authUser, router]);

  const role = authUser?.role;
  const visible = useMemo(() => getVisibleStaffTabsForRole(role), [role]);
  const kdsActiveCount = useMemo(() => getKdsSortedQueue(snapshot).length, [snapshot]);
  const pendingBillsCount = useMemo(
    () => snapshot.tbl_hoa_don.filter((h) => h.trang_thai_tt === 'ChoThanhToan').length,
    [snapshot.tbl_hoa_don],
  );
  const pendingLeavesCount = useMemo(
    () =>
      role === 'HR' || role === 'Manager' || role === 'Owner'
        ? snapshot.tbl_don_nghi_phep.filter((d) => d.trang_thai_duyet === 'ChoDuyet').length
        : 0,
    [snapshot.tbl_don_nghi_phep, role],
  );

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarAllowFontScaling: false,
        tabBarStyle: {
          backgroundColor: colors.chrome,
          borderTopColor: colors.chromeLine,
          borderTopWidth: 1,
          height: 58 + Math.max(insets.bottom, 8),
          paddingBottom: Math.max(insets.bottom, 8),
          paddingTop: 6,
        },
        tabBarItemStyle: {
          paddingHorizontal: 2,
        },
        tabBarActiveTintColor: colors.goldBright,
        tabBarInactiveTintColor: colors.chromeMuted,
        tabBarLabelStyle: {
          fontFamily: fonts.bodyMedium,
          fontSize: typeScale.xs,
        },
      }}
    >
      <Tabs.Screen
        name="floor"
        options={{
          title: 'Sơ đồ',
          href: visible.floor ? '/(staff)/floor' : null,
          tabBarIcon: ({ color, size }) => <LayoutGrid size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="kds"
        options={{
          title: 'Bếp KDS',
          href: visible.kds ? '/(staff)/kds' : null,
          tabBarBadge: kdsActiveCount > 0 ? kdsActiveCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.primary,
            color: colors.white,
            fontFamily: fonts.bodyBold,
            fontSize: typeScale.xs,
          },
          tabBarIcon: ({ color, size }) => <Flame size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="cashier"
        options={{
          title: 'Thu ngân',
          href: visible.cashier ? '/(staff)/cashier' : null,
          tabBarBadge: pendingBillsCount > 0 ? pendingBillsCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.stBilling,
            color: colors.white,
            fontFamily: fonts.bodyBold,
            fontSize: typeScale.xs,
          },
          tabBarIcon: ({ color, size }) => <ReceiptText size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="hr"
        options={{
          title: role === 'HR' || role === 'Manager' || role === 'Owner' ? 'Nhân sự' : 'Ca trực',
          href: visible.hr ? '/(staff)/hr' : null,
          tabBarBadge: pendingLeavesCount > 0 ? pendingLeavesCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.gold,
            color: colors.white,
            fontFamily: fonts.bodyBold,
            fontSize: typeScale.xs,
          },
          tabBarIcon: ({ color, size }) => <Users size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="owner"
        options={{
          title: 'Chủ NH',
          href: visible.owner ? '/(staff)/owner' : null,
          tabBarIcon: ({ color, size }) => <Crown size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Cá nhân',
          tabBarIcon: ({ color, size }) => <UserCircle size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="order/[tableId]"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}
