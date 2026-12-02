import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  AlertTriangle,
  Building2,
  ClipboardCheck,
  Crown,
  HandCoins,
  KeyRound,
  Lock,
  PackagePlus,
  ShieldAlert,
  Unlock,
  UserPlus,
} from 'lucide-react-native';
import type { NguyenLieu, TaiKhoan } from '@/types/database';
import {
  calculateCashflowSummary,
  enrichInventoryItems,
  shortSupplierName,
} from '@/domain/ownerFinance';
import { formatVnd, getDefaultStaffRouteForRole, getRoleLabel } from '@/domain/businessRules';
import { useMobileStore } from '@/store/useMobileStore';
import { colors, radius, spacing, touchTarget, typography } from '@/theme/tokens';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterSelectPanel } from '@/components/ui/FilterSelectPanel';
import { ScrollableFrame } from '@/components/ui/ScrollableFrame';
import { SkeletonLoader } from '@/components/ui/SkeletonLoader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { CashflowCard } from '@/components/domain/CashflowCard';
import { ImportStockModal } from '@/components/domain/ImportStockModal';
import { CreateStaffAccountModal } from '@/components/domain/CreateStaffAccountModal';
import { ManualCashflowModal } from '@/components/domain/ManualCashflowModal';
import { CreateSupplierModal } from '@/components/domain/CreateSupplierModal';
import { PaySupplierDebtModal } from '@/components/domain/PaySupplierDebtModal';
import { AdjustStockModal } from '@/components/domain/AdjustStockModal';
import { EditAccountModal } from '@/components/domain/EditAccountModal';

type OwnerTab = 'CASHFLOW' | 'INVENTORY' | 'ACCOUNTS';

export default function OwnerExclusiveScreen() {
  const router = useRouter();
  const snapshot = useMobileStore((s) => s.snapshot);
  const authUser = useMobileStore((s) => s.authUser);
  const hasLoadedSnapshot = useMobileStore((s) => s.hasLoadedSnapshot);
  const refreshStateFromServer = useMobileStore((s) => s.refreshStateFromServer);
  const fetchOwnerCashflowReport = useMobileStore((s) => s.fetchOwnerCashflowReport);
  const createWarehouseImportOrder = useMobileStore((s) => s.createWarehouseImportOrder);
  const createStaffAccount = useMobileStore((s) => s.createStaffAccount);
  const toggleStaffAccountLock = useMobileStore((s) => s.toggleStaffAccountLock);
  const recordCashflowEntry = useMobileStore((s) => s.recordCashflowEntry);
  const createSupplier = useMobileStore((s) => s.createSupplier);
  const paySupplierDebt = useMobileStore((s) => s.paySupplierDebt);
  const adjustInventoryStock = useMobileStore((s) => s.adjustInventoryStock);
  const updateStaffAccount = useMobileStore((s) => s.updateStaffAccount);

  const isOwner = authUser?.role === 'Owner';

  const [activeTab, setActiveTab] = useState<OwnerTab>('CASHFLOW');
  const [stockFilter, setStockFilter] = useState<'ALL' | 'LOW' | 'SAFE'>('ALL');
  const [accFilter, setAccFilter] = useState<'ALL' | 'ACTIVE' | 'LOCKED'>('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const [apiGuardMessage, setApiGuardMessage] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [selectedIngredientId, setSelectedIngredientId] = useState<string | null>(null);
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [manualCashflowOpen, setManualCashflowOpen] = useState(false);
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [adjustingIngredient, setAdjustingIngredient] = useState<NguyenLieu | null>(null);
  const [editingAccount, setEditingAccount] = useState<TaiKhoan | null>(null);
  const [togglingAccountId, setTogglingAccountId] = useState<string | null>(null);

  // Tự động xác thực & tải tuần tự trạng thái + báo cáo Sổ quỹ cho Owner (tránh 2 request đè state của nhau)
  useEffect(() => {
    if (!authUser) return;
    let cancelled = false;
    void (async () => {
      if (
        authUser.role === 'Owner' &&
        useMobileStore.getState().snapshot.tbl_tai_khoan.length === 0
      ) {
        await refreshStateFromServer(true);
      }
      if (cancelled) return;
      const res = await fetchOwnerCashflowReport();
      if (cancelled) return;
      if (!res.ok) {
        setApiGuardMessage(`HTTP ${res.status || 403}: ${res.message}`);
      } else {
        setApiGuardMessage(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authUser, fetchOwnerCashflowReport, refreshStateFromServer]);

  const cashflowSummary = useMemo(
    () => calculateCashflowSummary(snapshot.tbl_so_quy_dong_tien),
    [snapshot.tbl_so_quy_dong_tien],
  );
  const inventoryItems = useMemo(() => enrichInventoryItems(snapshot), [snapshot]);
  const lowStockCount = useMemo(
    () => inventoryItems.filter((i) => i.isLowStock).length,
    [inventoryItems],
  );
  const totalInventoryValue = useMemo(
    () => inventoryItems.reduce((sum, i) => sum + i.stockValue, 0),
    [inventoryItems],
  );
  const suppliersWithDebt = useMemo(
    () => snapshot.tbl_nha_cung_cap.filter((s) => Number(s.cong_no_hien_tai) > 0),
    [snapshot.tbl_nha_cung_cap],
  );
  const totalSupplierDebt = useMemo(
    () => suppliersWithDebt.reduce((sum, s) => sum + Number(s.cong_no_hien_tai || 0), 0),
    [suppliersWithDebt],
  );

  const staffMap = useMemo(
    () => new Map(snapshot.tbl_nhan_vien.map((nv) => [nv.ma_nhan_vien, nv])),
    [snapshot.tbl_nhan_vien],
  );
  const roleMap = useMemo(
    () => new Map(snapshot.tbl_vai_tro.map((r) => [r.ma_vai_tro, r])),
    [snapshot.tbl_vai_tro],
  );

  const visibleInventory = useMemo(() => {
    if (stockFilter === 'LOW') return inventoryItems.filter((i) => i.isLowStock);
    if (stockFilter === 'SAFE') return inventoryItems.filter((i) => !i.isLowStock);
    return inventoryItems;
  }, [inventoryItems, stockFilter]);

  const stockFilterGroups = useMemo(
    () => [
      {
        id: 'stock-level',
        label: 'Mức tồn kho',
        value: stockFilter,
        defaultValue: 'ALL',
        onChange: (v: string) => setStockFilter(v as 'ALL' | 'LOW' | 'SAFE'),
        options: [
          { value: 'ALL', label: 'Tất cả nguyên liệu', badgeText: `${inventoryItems.length}` },
          {
            value: 'LOW',
            label: 'Dưới ngưỡng tối thiểu',
            badgeText: `${lowStockCount}`,
            alertTone: lowStockCount > 0,
          },
          {
            value: 'SAFE',
            label: 'Đủ tồn an toàn',
            badgeText: `${inventoryItems.length - lowStockCount}`,
          },
        ],
      },
    ],
    [stockFilter, inventoryItems.length, lowStockCount],
  );

  const visibleAccounts = useMemo(() => {
    if (accFilter === 'ACTIVE') return snapshot.tbl_tai_khoan.filter((t) => !t.trang_thai_khoa);
    if (accFilter === 'LOCKED') return snapshot.tbl_tai_khoan.filter((t) => t.trang_thai_khoa);
    return snapshot.tbl_tai_khoan;
  }, [snapshot.tbl_tai_khoan, accFilter]);

  const accFilterGroups = useMemo(
    () => [
      {
        id: 'acc-state',
        label: 'Trạng thái tài khoản',
        value: accFilter,
        defaultValue: 'ALL',
        onChange: (v: string) => setAccFilter(v as 'ALL' | 'ACTIVE' | 'LOCKED'),
        options: [
          {
            value: 'ALL',
            label: 'Tất cả tài khoản nội bộ',
            badgeText: `${snapshot.tbl_tai_khoan.length}`,
          },
          { value: 'ACTIVE', label: 'Đang hoạt động' },
          { value: 'LOCKED', label: 'Đã bị khóa' },
        ],
      },
    ],
    [accFilter, snapshot.tbl_tai_khoan.length],
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshStateFromServer(true);
    if (isOwner) {
      await fetchOwnerCashflowReport();
    }
    setRefreshing(false);
  };

  // CHỐT CHẶN BẢO MẬT TUYỆT ĐỐI FR-19: Ẩn hoàn toàn tài chính/kho/tài khoản với Manager & mọi vai trò phi-Owner
  if (!isOwner) {
    return (
      <View style={styles.blockedScreen}>
        <AppCard accentColor={colors.stServing} style={styles.blockedCard}>
          <View style={styles.inlineRow}>
            <ShieldAlert size={24} color={colors.stServing} />
            <Text style={typography.h2}>Chặn truy cập · HTTP 403</Text>
          </View>
          <StatusBadge
            label={`Vai trò hiện tại: ${authUser ? getRoleLabel(authUser.role) : 'Chưa xác thực'}`}
            tone="serving"
          />
          <Text style={typography.body}>
            Theo quy định phân quyền FR-19, phân hệ Sổ quỹ Dòng tiền, Lãi/Lỗ, Giá vốn nhập kho và
            Quản trị tài khoản nội bộ là ĐỘC QUYỀN của Chủ nhà hàng (Owner).
          </Text>
          {apiGuardMessage ? (
            <View style={styles.guardResultBox}>
              <Text style={[typography.captionBold, { color: colors.stServingInk }]}>
                Phản hồi trực tiếp từ Backend /api/v1/owner/cashflow:
              </Text>
              <Text style={[typography.caption, { color: colors.stServingInk }]}>
                {apiGuardMessage}
              </Text>
            </View>
          ) : null}
          <AppButton
            label="Quay về màn hình chính"
            variant="primary"
            onPress={() => router.replace(getDefaultStaffRouteForRole(authUser?.role))}
            fullWidth
          />
        </AppCard>
      </View>
    );
  }

  const handleToggleLock = async (maTaiKhoan: string) => {
    setTogglingAccountId(maTaiKhoan);
    await toggleStaffAccountLock(maTaiKhoan);
    setTogglingAccountId(null);
  };

  return (
    <ScrollView
      nestedScrollEnabled
      style={styles.screen}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <View style={styles.inlineRow}>
          <Crown size={20} color={colors.gold} />
          <Text style={[typography.h1, { flex: 1 }]}>Điều hành Độc quyền Chủ</Text>
        </View>
        <Text style={[typography.caption, { color: colors.inkMuted }]}>
          Sổ quỹ dòng tiền tách Tiền mặt/Ngân hàng, cảnh báo tồn kho tối thiểu & quản trị tài khoản
          RBAC.
        </Text>
      </View>

      {/* 3 phân mục quản trị Chủ nhà hàng */}
      <View style={styles.segmentRow}>
        <Pressable
          onPress={() => setActiveTab('CASHFLOW')}
          style={[styles.segmentBtn, activeTab === 'CASHFLOW' && styles.segmentBtnActive]}
          accessibilityRole="button"
        >
          <Text style={[typography.captionBold, activeTab === 'CASHFLOW' && { color: colors.white }]}>
            Sổ quỹ
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setActiveTab('INVENTORY')}
          style={[styles.segmentBtn, activeTab === 'INVENTORY' && styles.segmentBtnActive]}
          accessibilityRole="button"
        >
          <Text style={[typography.captionBold, activeTab === 'INVENTORY' && { color: colors.white }]}>
            Kho ({lowStockCount > 0 ? `${lowStockCount} thấp` : inventoryItems.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setActiveTab('ACCOUNTS')}
          style={[styles.segmentBtn, activeTab === 'ACCOUNTS' && styles.segmentBtnActive]}
          accessibilityRole="button"
        >
          <Text style={[typography.captionBold, activeTab === 'ACCOUNTS' && { color: colors.white }]}>
            Tài khoản ({snapshot.tbl_tai_khoan.length})
          </Text>
        </Pressable>
      </View>

      {!hasLoadedSnapshot ? (
        <SkeletonLoader lines={4} height={130} />
      ) : activeTab === 'CASHFLOW' ? (
        <CashflowCard
          summary={cashflowSummary}
          entries={snapshot.tbl_so_quy_dong_tien}
          onOpenManualCashflow={() => setManualCashflowOpen(true)}
        />
      ) : activeTab === 'INVENTORY' ? (
        <View style={styles.sectionList}>
          <AppCard warm style={styles.stockBanner}>
            <View style={styles.rowBetween}>
              <View style={styles.headerLeft}>
                <Text style={typography.captionBold}>TỔNG GIÁ TRỊ TỒN KHO HIỆN TẠI</Text>
                <Text style={[typography.metric, { color: colors.ink }]}>
                  {formatVnd(totalInventoryValue)}
                </Text>
                <Text style={typography.caption}>
                  {lowStockCount > 0
                    ? `${lowStockCount} nguyên liệu dưới ngưỡng tối thiểu cần nhập gấp`
                    : 'Tất cả nguyên liệu đang đạt ngưỡng tồn kho an toàn'}
                </Text>
              </View>
              <AppButton
                label="Nhập kho"
                variant="primary"
                compact
                icon={<PackagePlus size={15} color={colors.white} />}
                onPress={() => {
                  setSelectedIngredientId(inventoryItems[0]?.ma_nguyen_lieu ?? null);
                  setImportModalOpen(true);
                }}
              />
            </View>
          </AppCard>

          {/* Nhà cung cấp & Công nợ */}
          <AppCard
            accentColor={totalSupplierDebt > 0 ? colors.stBilling : colors.stEmpty}
            style={styles.stockBanner}
          >
            <View style={styles.rowBetween}>
              <View style={styles.headerLeft}>
                <Text style={typography.captionBold}>
                  NHÀ CUNG CẤP & CÔNG NỢ ({snapshot.tbl_nha_cung_cap.length})
                </Text>
                <Text
                  style={[
                    typography.metric,
                    { color: totalSupplierDebt > 0 ? colors.stServingInk : colors.stEmptyInk },
                  ]}
                >
                  {formatVnd(totalSupplierDebt)}
                </Text>
                <Text style={typography.caption}>
                  {suppliersWithDebt.length > 0
                    ? `${suppliersWithDebt.length} NCC đang có công nợ: ${suppliersWithDebt
                        .map((s) => shortSupplierName(s.ten_nha_cung_cap))
                        .join(', ')}`
                    : 'Không còn công nợ nhà cung cấp.'}
                </Text>
              </View>
            </View>

            <View style={styles.supplierActionRow}>
              <AppButton
                label="Thêm NCC"
                variant="secondary"
                compact
                icon={<Building2 size={15} color={colors.ink} />}
                onPress={() => setSupplierModalOpen(true)}
                style={{ flex: 1 }}
              />
              {suppliersWithDebt.length > 0 ? (
                <AppButton
                  label="Trả nợ NCC"
                  variant="gold"
                  compact
                  icon={<HandCoins size={15} color={colors.white} />}
                  onPress={() => {
                    setSelectedSupplierId(suppliersWithDebt[0]?.ma_nha_cung_cap ?? null);
                    setDebtModalOpen(true);
                  }}
                  style={{ flex: 1 }}
                />
              ) : null}
            </View>

            {snapshot.tbl_nha_cung_cap.length > 0 ? (
              <View style={styles.supplierList}>
                {snapshot.tbl_nha_cung_cap.map((sup) => (
                  <View key={sup.ma_nha_cung_cap} style={styles.supplierRow}>
                    <View style={styles.headerLeft}>
                      <Text style={typography.smallBold} numberOfLines={1}>
                        {shortSupplierName(sup.ten_nha_cung_cap)}
                      </Text>
                      <Text style={typography.caption} numberOfLines={1}>
                        {sup.nguoi_lien_he} · {sup.so_dien_thoai}
                      </Text>
                    </View>
                    <Text
                      style={[
                        typography.captionBold,
                        {
                          color:
                            Number(sup.cong_no_hien_tai) > 0
                              ? colors.stServingInk
                              : colors.stEmptyInk,
                        },
                      ]}
                    >
                      {Number(sup.cong_no_hien_tai) > 0
                        ? formatVnd(sup.cong_no_hien_tai)
                        : '0đ'}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </AppCard>

          <FilterSelectPanel
            summaryPrefix="Lọc tồn kho nguyên liệu"
            groups={stockFilterGroups}
            resultCountLabel={`${visibleInventory.length} mục`}
            onResetAll={() => setStockFilter('ALL')}
          />

          <ScrollableFrame
            title="KHUNG DANH MỤC NGUYÊN LIỆU KHO"
            itemCount={visibleInventory.length}
            maxHeight={430}
          >
            {visibleInventory.map((nl) => (
              <AppCard
                key={nl.ma_nguyen_lieu}
                accentColor={nl.isLowStock ? colors.stServing : colors.stEmpty}
                style={styles.itemCard}
              >
                <View style={styles.rowBetween}>
                  <View style={styles.headerLeft}>
                    <Text style={typography.h3}>{nl.ten_nguyen_lieu}</Text>
                    <Text style={typography.caption}>
                      {nl.ma_nguyen_lieu} · NCC: {nl.supplierName}
                    </Text>
                  </View>
                  <StatusBadge
                    label={nl.isLowStock ? 'Dưới ngưỡng' : 'An toàn'}
                    tone={nl.isLowStock ? 'serving' : 'empty'}
                  />
                </View>

                <View style={styles.stockStats}>
                  <View style={styles.stockCol}>
                    <Text style={typography.caption}>Tồn hiện tại</Text>
                    <Text
                      style={[
                        typography.tabular,
                        { color: nl.isLowStock ? colors.stServingInk : colors.ink },
                      ]}
                    >
                      {nl.so_luong_ton_kho} {nl.don_vi_tinh}
                    </Text>
                  </View>
                  <View style={styles.stockCol}>
                    <Text style={typography.caption}>Ngưỡng tối thiểu</Text>
                    <Text style={typography.tabular}>
                      {nl.nguong_ton_toi_thieu} {nl.don_vi_tinh}
                    </Text>
                  </View>
                  <View style={styles.stockCol}>
                    <Text style={typography.caption}>Giá nhập BQ</Text>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                      style={typography.tabular}
                    >
                      {formatVnd(nl.don_gia_nhap_bq)}
                    </Text>
                  </View>
                </View>

                <View style={styles.lowRow}>
                  {nl.isLowStock ? (
                    <View style={[styles.inlineRow, { flex: 1, minWidth: 0 }]}>
                      <AlertTriangle size={14} color={colors.stServing} />
                      <Text
                        style={[
                          typography.captionBold,
                          { color: colors.stServingInk, flex: 1, flexShrink: 1 },
                        ]}
                      >
                        Cần nhập sớm
                      </Text>
                    </View>
                  ) : (
                    <View style={{ flex: 1 }} />
                  )}
                  <AppButton
                    label="Kiểm kê"
                    variant="secondary"
                    compact
                    icon={<ClipboardCheck size={14} color={colors.ink} />}
                    onPress={() => setAdjustingIngredient(nl)}
                  />
                  {nl.isLowStock ? (
                    <AppButton
                      label="Nhập thêm"
                      variant="danger"
                      compact
                      onPress={() => {
                        setSelectedIngredientId(nl.ma_nguyen_lieu);
                        setImportModalOpen(true);
                      }}
                    />
                  ) : null}
                </View>
              </AppCard>
            ))}
          </ScrollableFrame>
        </View>
      ) : (
        <View style={styles.sectionList}>
          <AppCard warm style={styles.stockBanner}>
            <View style={styles.rowBetween}>
              <View style={styles.headerLeft}>
                <Text style={typography.h3}>Tài khoản nhân viên nội bộ</Text>
                <Text style={typography.caption}>
                  Cấp mới qua POST /api/v1/staff và khóa/mở khóa tức thì theo FR-26.
                </Text>
              </View>
              <AppButton
                label="Cấp mới"
                variant="primary"
                compact
                icon={<UserPlus size={15} color={colors.white} />}
                onPress={() => setStaffModalOpen(true)}
              />
            </View>
          </AppCard>

          <FilterSelectPanel
            summaryPrefix="Lọc tài khoản nội bộ"
            groups={accFilterGroups}
            resultCountLabel={`${visibleAccounts.length} TK`}
            onResetAll={() => setAccFilter('ALL')}
          />

          {visibleAccounts.length === 0 ? (
            <EmptyState
              icon={<KeyRound size={24} color={colors.inkMuted} />}
              title={
                snapshot.tbl_tai_khoan.length === 0
                  ? 'Chưa tải được danh sách tài khoản'
                  : 'Không có tài khoản khớp bộ lọc'
              }
              description={
                snapshot.tbl_tai_khoan.length === 0
                  ? 'Bấm tải lại để đồng bộ danh sách tài khoản nội bộ từ máy chủ.'
                  : 'Thử đặt lại bộ lọc trạng thái tài khoản để xem đầy đủ.'
              }
              actionLabel={
                snapshot.tbl_tai_khoan.length === 0 ? 'Tải lại danh sách' : 'Đặt lại bộ lọc'
              }
              onAction={() => {
                if (snapshot.tbl_tai_khoan.length === 0) {
                  onRefresh();
                } else {
                  setAccFilter('ALL');
                }
              }}
            />
          ) : (
            <ScrollableFrame
              title="KHUNG DANH SÁCH TÀI KHOẢN"
              itemCount={visibleAccounts.length}
              maxHeight={430}
            >
              {visibleAccounts.map((tk) => {
                const nv = staffMap.get(tk.ma_nhan_vien);
                const roleRow = roleMap.get(tk.ma_vai_tro);
                const isSelf = authUser?.ma_tai_khoan === tk.ma_tai_khoan;
                const isProtectedOwner = isSelf || roleRow?.ten_vai_tro === 'Owner';

                return (
                  <AppCard
                    key={tk.ma_tai_khoan}
                    accentColor={tk.trang_thai_khoa ? colors.stServing : colors.stEmpty}
                    style={styles.itemCard}
                  >
                    <View style={styles.rowBetween}>
                      <View style={styles.headerLeft}>
                        <Text style={typography.h3}>{nv?.ho_ten ?? tk.ten_dang_nhap}</Text>
                        <Text style={typography.caption}>
                          @{tk.ten_dang_nhap} ·{' '}
                          {roleRow ? getRoleLabel(roleRow.ten_vai_tro) : tk.ma_vai_tro}
                        </Text>
                        {nv ? (
                          <Text style={typography.caption}>
                            SĐT: {nv.so_dien_thoai} · Lương ca: {formatVnd(nv.luong_co_ban_ca)}
                          </Text>
                        ) : null}
                      </View>
                      <StatusBadge
                        label={tk.trang_thai_khoa ? 'Đã khóa' : 'Hoạt động'}
                        tone={tk.trang_thai_khoa ? 'serving' : 'empty'}
                      />
                    </View>

                    {isProtectedOwner ? (
                      <Text style={[typography.caption, { color: colors.goldInk }]}>
                        {isSelf
                          ? 'Tài khoản Chủ nhà hàng đang đăng nhập (không thể tự khóa hoặc đổi vai trò).'
                          : 'Tài khoản Chủ nhà hàng được bảo vệ cố định.'}
                      </Text>
                    ) : (
                      <View style={styles.inlineRow}>
                        <AppButton
                          label="Sửa vai trò / MK"
                          variant="secondary"
                          compact
                          icon={<KeyRound size={14} color={colors.ink} />}
                          onPress={() => setEditingAccount(tk)}
                          style={{ flex: 1 }}
                        />
                        <AppButton
                          label={tk.trang_thai_khoa ? 'Mở khóa' : 'Khóa TK'}
                          variant={tk.trang_thai_khoa ? 'success' : 'danger'}
                          compact
                          loading={togglingAccountId === tk.ma_tai_khoan}
                          icon={
                            tk.trang_thai_khoa ? (
                              <Unlock size={15} color={colors.white} />
                            ) : (
                              <Lock size={15} color={colors.white} />
                            )
                          }
                          onPress={() => handleToggleLock(tk.ma_tai_khoan)}
                          style={{ flex: 1 }}
                        />
                      </View>
                    )}
                  </AppCard>
                );
              })}
            </ScrollableFrame>
          )}
        </View>
      )}

      <ImportStockModal
        visible={importModalOpen}
        snapshot={snapshot}
        preselectedIngredientId={selectedIngredientId}
        onClose={() => setImportModalOpen(false)}
        onOpenAddSupplier={() => setSupplierModalOpen(true)}
        onConfirm={createWarehouseImportOrder}
      />

      <CreateSupplierModal
        visible={supplierModalOpen}
        onClose={() => setSupplierModalOpen(false)}
        onSubmit={createSupplier}
      />

      <CreateStaffAccountModal
        visible={staffModalOpen}
        snapshot={snapshot}
        onClose={() => setStaffModalOpen(false)}
        onSubmit={createStaffAccount}
      />

      <ManualCashflowModal
        visible={manualCashflowOpen}
        onClose={() => setManualCashflowOpen(false)}
        onSubmit={recordCashflowEntry}
      />

      <PaySupplierDebtModal
        visible={debtModalOpen}
        suppliers={snapshot.tbl_nha_cung_cap}
        preselectedSupplierId={selectedSupplierId}
        onClose={() => setDebtModalOpen(false)}
        onSubmit={paySupplierDebt}
      />

      <AdjustStockModal
        visible={Boolean(adjustingIngredient)}
        ingredient={adjustingIngredient}
        onClose={() => setAdjustingIngredient(null)}
        onSubmit={adjustInventoryStock}
      />

      <EditAccountModal
        visible={Boolean(editingAccount)}
        account={editingAccount}
        staffName={
          editingAccount
            ? (staffMap.get(editingAccount.ma_nhan_vien)?.ho_ten ?? editingAccount.ten_dang_nhap)
            : ''
        }
        snapshot={snapshot}
        onClose={() => setEditingAccount(null)}
        onSubmit={updateStaffAccount}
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
    gap: spacing[3],
  },
  blockedScreen: {
    flex: 1,
    backgroundColor: colors.canvas,
    padding: spacing[5],
    justifyContent: 'center',
  },
  blockedCard: {
    gap: spacing[3],
  },
  guardResultBox: {
    backgroundColor: colors.stServingSoft,
    borderWidth: 1,
    borderColor: colors.stServing,
    borderRadius: radius.md,
    padding: spacing[3],
    gap: 4,
  },
  header: {
    gap: spacing[1],
  },
  headerLeft: {
    flex: 1,
    gap: 2,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  segmentRow: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  segmentBtn: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.lg,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[2],
  },
  segmentBtnActive: {
    backgroundColor: colors.chrome,
    borderColor: colors.chrome,
  },
  sectionList: {
    gap: spacing[3],
  },
  stockBanner: {
    gap: spacing[2],
  },
  supplierActionRow: {
    flexDirection: 'row',
    gap: spacing[2],
    paddingTop: spacing[1],
  },
  supplierList: {
    gap: spacing[2],
    paddingTop: spacing[2],
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  supplierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  itemCard: {
    gap: spacing[2],
  },
  stockStats: {
    flexDirection: 'row',
    gap: spacing[2],
    backgroundColor: colors.sunken,
    borderRadius: radius.md,
    padding: spacing[3],
  },
  stockCol: {
    flex: 1,
    gap: 2,
  },
  lowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
    paddingTop: spacing[1],
  },
});
