import { create } from 'zustand';
import {
  EMPTY_DATABASE_SNAPSHOT,
  type AuthUser,
  type CustomerGroupType,
  type DatabaseSnapshot,
  type GuestRequestType,
  type MonAn,
  type NhanVien,
  type PaymentMethodType,
  type RoleCode,
  type TaiKhoan,
  type TingNotification,
} from '@/types/database';
import {
  calculateCompletedOrderBill,
  canCancelOrderItem,
  canCancelTableReservation,
  canLockBillForOrder,
  canManageFloorTables,
  canOperateKdsRole,
  canReleaseEmptyTableSession,
  canReleaseTableWithDeleteButton,
  canTransitionKdsStatus,
  classifyLeaveThreeState,
  cloneSnapshot,
  generateCompactId,
  normalizeSqlDateTimeInput,
  sanitizeSnapshotForClient,
  toSqlTimestamp,
  validateNewPassword,
  verifyRbacPermission,
} from '@/domain/businessRules';
import { normalizePhoneDigits } from '@/domain/memberLookup';
import { canConfirmCashierPayment, validateVatInvoiceFields } from '@/domain/cashierRules';
import {
  getLatestCashflowBalance,
  validateCreateStaffInput,
  validateImportOrderInput,
  type CreateStaffAccountInput,
  type ImportOrderInput,
  type StaffAccountFormErrors,
} from '@/domain/ownerFinance';
import { attachTableOriginTag } from '@/domain/tableOriginTag';
import {
  applyDetachMergedTable,
  applyTransferOrMergeTable,
  type DetachTableOutcome,
} from '@/domain/tableOperations';
import { apiClient, type OwnerCashflowResponse } from '@/services/apiClient';
import { getDefaultApiUrl, normalizeServerUrl } from '@/services/config';
import { logJson } from '@/services/logger';
import { socketService } from '@/services/socketClient';
import { storageService } from '@/services/storage';
import { tingFeedback } from '@/services/tingFeedback';
import type { BannerAlert } from '@/components/ui/AlertBanner';

interface MobileStoreState {
  apiBaseUrl: string;
  snapshot: DatabaseSnapshot;
  hasLoadedSnapshot: boolean;
  authUser: AuthUser | null;
  authToken: string | null;
  isHydrating: boolean;
  isWakingServer: boolean;
  isOffline: boolean;
  backendConnected: boolean;
  backendEngineLabel: string;
  lastSyncedAt: string | null;
  tingNotifications: TingNotification[];
  lastBannerAlert: BannerAlert | null;
  qrLockedTableId: string | null;

  // Lifecycle & Server config (MOD-M01)
  bootstrapApp: () => Promise<void>;
  setApiBaseUrl: (rawUrl: string) => Promise<{ ok: boolean; message: string }>;
  testServerConnection: (rawUrl?: string) => Promise<{ ok: boolean; message: string }>;
  refreshStateFromServer: (silent?: boolean) => Promise<boolean>;
  setOfflineState: (offline: boolean) => void;
  clearAlert: () => void;
  dismissTingNotification: (id: string) => void;
  setQrLockedTableId: (maBan: string | null) => void;

  // Auth JWT (MOD-M01)
  loginStaff: (
    username: string,
    password: string,
  ) => Promise<{ ok: boolean; error?: string; user?: AuthUser }>;
  logoutStaff: () => Promise<void>;
  changeOwnPassword: (
    currentPassword: string,
    newPassword: string,
    confirmPassword: string,
  ) => Promise<{ ok: boolean; error?: string }>;

  // Guest Mobile QR (MOD-M02)
  linkMemberToTableOrder: (maBan: string, maKhachHang: string) => boolean;
  sendGuestQrSupportRequest: (maBan: string, loaiYeuCau: GuestRequestType, ghiChu?: string) => void;
  resolveGuestQrRequest: (maYeuCau: string) => void;

  // Floor & Table Management (MOD-M03)
  createReservation: (payload: {
    ho_ten: string;
    so_dien_thoai: string;
    loai_khach: CustomerGroupType;
    ma_ban: string;
    thoi_gian_den: string;
    so_nguoi: number;
    tien_dat_coc: number;
    ghi_chu_tiec: string;
    ten_cong_ty?: string;
    ma_so_thue?: string;
  }) => boolean;
  openTableSession: (payload: {
    ma_ban: string;
    loai_khach: CustomerGroupType;
    ma_khach_hang?: string | null;
    ma_phieu_dat?: string | null;
    ghep_ban_phu_ids?: string[];
  }) => boolean;
  transferOrMergeTable: (maBanNguon: string, maBanDich: string, mode: 'transfer' | 'merge') => boolean;
  detachMergedTable: (childTableId: string) => DetachTableOutcome;
  cancelTableReservation: (maBan: string) => boolean;
  releaseEmptyTableSession: (maBan: string) => boolean;
  deleteReleaseTableSession: (maBan: string) => boolean;

  // Waitstaff Order Flow (MOD-M04)
  submitOrderItems: (payload: {
    ma_ban: string;
    nguon_goi: 'Waitstaff' | 'MobileQR';
    items: {
      ma_mon_an: string;
      so_luong: number;
      muc_do_cay_yc: 0 | 1 | 2 | 3;
      ghi_chu_mon: string;
    }[];
  }) => boolean;
  cancelOrderItemBeforeCooking: (maChiTietOrder: string) => boolean;
  markDishServedAtTable: (maChiTietOrder: string) => boolean;
  lockBillAndSendToCashier: (maBan: string) => boolean;

  // Kitchen KDS Realtime (MOD-M05)
  advanceKdsDishStatus: (maChiTietOrder: string, nextStatus: 'DangCheBien' | 'HoanThanh') => void;
  toggleDishAvailability: (maMonAn: string, nextState: MonAn['trang_thai_mon']) => void;

  // Cashier Read-Only POS (MOD-M06)
  testCashierModifyItemsGuard: (
    maOrder: string,
  ) => Promise<{ blocked: boolean; status: number; message: string }>;
  processReadOnlyInvoicePayment: (payload: {
    ma_hoa_don: string;
    phuong_thuc: PaymentMethodType;
    so_tien_nhan: number;
    xuat_vat: boolean;
    ma_so_thue_vat?: string;
    ten_cong_ty_vat?: string;
  }) => { ok: boolean; message: string };

  // HR Shifts, Check-in/out & 3-State Leave (MOD-M07)
  assignStaffShift: (payload: {
    ma_nhan_vien: string;
    ma_ca: string;
    ngay_lam_viec: string;
    ma_khu_vuc_truc: string;
  }) => { ok: boolean; message: string };
  toggleShiftCheckInOut: (maPhanCong: string) => boolean;
  submitLeaveRequest: (payload: {
    ma_nhan_vien: string;
    ngay_nghi: string;
    ma_ca_nghi: string;
    ly_do: string;
    ma_nv_thay_ca?: string | null;
  }) => { ok: boolean; message: string };
  approveOrRejectLeave: (maDonNghi: string, decision: 'DaDuyet' | 'TuChoi') => boolean;

  // Owner Exclusive: Cashflow, Inventory Import & Staff Accounts (MOD-M08)
  fetchOwnerCashflowReport: () => Promise<
    | { ok: true; status: 200; data: OwnerCashflowResponse['data'] }
    | { ok: false; status: number; message: string }
  >;
  createWarehouseImportOrder: (payload: ImportOrderInput) => { ok: boolean; message: string };
  createStaffAccount: (payload: CreateStaffAccountInput) => Promise<{
    ok: boolean;
    message: string;
    fieldErrors?: StaffAccountFormErrors;
    created?: { staff: NhanVien; account: TaiKhoan };
  }>;
  toggleStaffAccountLock: (maTaiKhoan: string) => Promise<{ ok: boolean; message: string }>;
}

let bootPromise: Promise<void> | null = null;

export const useMobileStore = create<MobileStoreState>((set, get) => {
  /**
   * Lưu cache cục bộ và đồng bộ lên Render qua `POST /api/v1/sync` (kèm Bearer JWT).
   * Dùng REST `/api/v1/sync` làm kênh ghi chính để backend bảo vệ bảng tài chính theo RBAC
   * đồng thời tự động phát `acrms:state_updated` qua Socket.IO cho mọi máy Web + Mobile.
   */
  const persistAndSync = (
    nextSnapshot: DatabaseSnapshot,
    actionType: string,
    tingAlert?: TingNotification,
    previousSnapshot?: DatabaseSnapshot,
  ) => {
    storageService.saveCachedSnapshot(nextSnapshot).catch(() => {});

    const { apiBaseUrl, authToken, isOffline } = get();
    if (isOffline) {
      set({
        lastBannerAlert: {
          type: 'warning',
          text: 'Đang mất mạng: thay đổi đã lưu tạm trên máy, hãy làm mới khi có kết nối.',
        },
      });
      return;
    }

    apiClient
      .syncSnapshot(apiBaseUrl, { snapshot: nextSnapshot, actionType, tingAlert }, authToken)
      .then((res) => {
        if (res.ok) {
          set({
            backendConnected: true,
            lastSyncedAt: new Date().toISOString(),
          });
        } else {
          logJson('WARN', 'Snapshot sync returned error', {
            actionType,
            code: res.code,
            status: res.status,
          });
          if (previousSnapshot && res.status >= 400 && res.status < 500) {
            storageService.saveCachedSnapshot(previousSnapshot).catch(() => {});
            set({
              snapshot: previousSnapshot,
              lastBannerAlert: {
                type: 'error',
                text: `Máy chủ từ chối đồng bộ (HTTP ${res.status}): ${res.message}`,
              },
            });
            get().refreshStateFromServer(true).catch(() => {});
            return;
          }
          set({
            lastBannerAlert: {
              type: 'warning',
              text: `Chưa đồng bộ được lên server (${res.message}). Kéo xuống để thử đồng bộ lại.`,
            },
          });
        }
      })
      .catch(() => {});
  };

  const ensureFloorRole = (actionLabel: string): boolean => {
    const role = get().authUser?.role;
    if (canManageFloorTables(role)) return true;
    tingFeedback.playErrorHaptic().catch(() => {});
    set({
      lastBannerAlert: {
        type: 'error',
        text: `[CHẶN PHÂN QUYỀN] Vai trò '${role ?? 'Guest'}' không được phép ${actionLabel}.`,
      },
    });
    return false;
  };

  const ensureKdsRole = (actionLabel: string): boolean => {
    const role = get().authUser?.role;
    if (canOperateKdsRole(role)) return true;
    tingFeedback.playErrorHaptic().catch(() => {});
    set({
      lastBannerAlert: {
        type: 'error',
        text: `[CHẶN PHÂN QUYỀN] Vai trò '${role ?? 'Guest'}' không được phép ${actionLabel}.`,
      },
    });
    return false;
  };

  const connectRealtimeSocket = (baseUrl: string) => {
    socketService.connect(
      baseUrl,
      {
        onConnect: () => {
          set({ backendConnected: true, isWakingServer: false });
        },
        onDisconnect: () => {
          // Không ghi đè mất kết nối hoàn toàn nếu REST vẫn chạy được, chỉ log sự kiện
        },
        onStateUpdated: (payload) => {
          if (!payload?.snapshot?.tbl_ban) return;

          const currentState = get();
          const role = currentState.authUser?.role ?? 'GuestQR';
          const sanitizedIncoming = sanitizeSnapshotForClient(payload.snapshot, role);
          const isOwnerMissingLedger =
            role === 'Owner' &&
            sanitizedIncoming.tbl_so_quy_dong_tien.length === 0 &&
            currentState.snapshot.tbl_so_quy_dong_tien.length > 0;

          const mergedSnapshot: DatabaseSnapshot = isOwnerMissingLedger
            ? {
                ...sanitizedIncoming,
                tbl_so_quy_dong_tien: currentState.snapshot.tbl_so_quy_dong_tien,
                tbl_phieu_nhap_hang: currentState.snapshot.tbl_phieu_nhap_hang,
                tbl_chi_tiet_phieu_nhap: currentState.snapshot.tbl_chi_tiet_phieu_nhap,
                tbl_nha_cung_cap: currentState.snapshot.tbl_nha_cung_cap,
              }
            : sanitizedIncoming;

          storageService.saveCachedSnapshot(mergedSnapshot).catch(() => {});
          if (isOwnerMissingLedger) {
            get().fetchOwnerCashflowReport().catch(() => {});
          }

          if (payload.tingAlert) {
            const incomingTing = payload.tingAlert;
            const alreadyHandled = currentState.tingNotifications.some(
              (t) => t.id === incomingTing.id,
            );
            if (!alreadyHandled) {
              tingFeedback.playTingHaptic().catch(() => {});
            }
            set((state) => {
              const exists = state.tingNotifications.some((t) => t.id === incomingTing.id);
              return {
                snapshot: mergedSnapshot,
                hasLoadedSnapshot: true,
                backendConnected: true,
                lastSyncedAt: payload.timestamp || new Date().toISOString(),
                tingNotifications: exists
                  ? state.tingNotifications
                  : [incomingTing, ...state.tingNotifications].slice(0, 20),
                lastBannerAlert: exists
                  ? state.lastBannerAlert
                  : {
                      type: 'ting',
                      text: `TING! Bếp vừa xong "${incomingTing.ten_mon_an}" cho ${incomingTing.ten_ban}`,
                    },
              };
            });
          } else {
            set({
              snapshot: mergedSnapshot,
              hasLoadedSnapshot: true,
              backendConnected: true,
              lastSyncedAt: payload.timestamp || new Date().toISOString(),
            });
          }
        },
      },
      get().authToken,
    );
  };

  return {
    apiBaseUrl: getDefaultApiUrl(),
    snapshot: EMPTY_DATABASE_SNAPSHOT,
    hasLoadedSnapshot: false,
    authUser: null,
    authToken: null,
    isHydrating: true,
    isWakingServer: false,
    isOffline: false,
    backendConnected: false,
    backendEngineLabel: 'Render Cloud + MySQL 3NF',
    lastSyncedAt: null,
    tingNotifications: [],
    lastBannerAlert: null,
    qrLockedTableId: null,

    bootstrapApp: async () => {
      if (bootPromise) return bootPromise;
      bootPromise = (async () => {
        set({ isHydrating: true });

        const [savedUrl, savedSession, cachedSnapshot] = await Promise.all([
          storageService.loadServerUrlOverride(),
          storageService.loadAuthSession(),
          storageService.loadCachedSnapshot(),
        ]);

        const effectiveUrl = savedUrl || getDefaultApiUrl();
        const initialRole = savedSession?.user?.role ?? 'GuestQR';
        set({
          apiBaseUrl: effectiveUrl,
          authUser: savedSession?.user ?? null,
          authToken: savedSession?.token ?? null,
          snapshot: cachedSnapshot
            ? sanitizeSnapshotForClient(cachedSnapshot, initialRole)
            : EMPTY_DATABASE_SNAPSHOT,
          hasLoadedSnapshot: Boolean(cachedSnapshot),
        });

        // Kiểm tra lại phiên token nếu có lưu trong SecureStore
        if (savedSession?.token) {
          const meRes = await apiClient.fetchAuthMe(effectiveUrl, savedSession.token);
          if (meRes.ok && meRes.data?.data?.user) {
            const refreshedUser = meRes.data.data.user;
            await storageService.saveAuthSession({
              token: savedSession.token,
              user: refreshedUser,
            });
            set({ authUser: refreshedUser, authToken: savedSession.token });
          } else if (!meRes.ok && meRes.status === 401) {
            const scrubbedCached = sanitizeSnapshotForClient(
              cachedSnapshot ?? EMPTY_DATABASE_SNAPSHOT,
              'GuestQR',
            );
            await Promise.all([
              storageService.saveAuthSession(null),
              storageService.saveCachedSnapshot(scrubbedCached),
            ]);
            set({
              authUser: null,
              authToken: null,
              snapshot: scrubbedCached,
              lastBannerAlert: {
                type: 'warning',
                text: 'Phiên đăng nhập trước đã hết hạn, vui lòng đăng nhập lại.',
              },
            });
          }
        }

        await get().refreshStateFromServer(true);
        connectRealtimeSocket(effectiveUrl);
        set({ isHydrating: false });
      })();

      try {
        await bootPromise;
      } finally {
        bootPromise = null;
      }
    },

    setApiBaseUrl: async (rawUrl) => {
      const normalized = normalizeServerUrl(rawUrl);
      if (!normalized.ok) {
        return { ok: false, message: normalized.message };
      }

      await storageService.saveServerUrlOverride(normalized.url);
      set({ apiBaseUrl: normalized.url, backendConnected: false });

      const ok = await get().refreshStateFromServer(false);
      connectRealtimeSocket(normalized.url);
      return ok
        ? { ok: true, message: `Đã kết nối thành công tới ${normalized.url}` }
        : {
            ok: false,
            message: `Đã lưu địa chỉ ${normalized.url} nhưng chưa nhận được phản hồi từ máy chủ.`,
          };
    },

    testServerConnection: async (rawUrl) => {
      const target = rawUrl ? normalizeServerUrl(rawUrl) : { ok: true as const, url: get().apiBaseUrl };
      if (!target.ok) {
        return { ok: false, message: target.message };
      }
      set({ isWakingServer: true });
      const res = await apiClient.checkHealth(target.url);
      set({ isWakingServer: false });

      if (!res.ok) {
        return { ok: false, message: res.message };
      }
      const mode = res.data.db?.engine || res.data.db?.mode || 'MySQL 3NF';
      set({ backendConnected: true, backendEngineLabel: mode });
      return { ok: true, message: `Kết nối tốt (${mode})` };
    },

    refreshStateFromServer: async (silent = false) => {
      const { apiBaseUrl, authToken, hasLoadedSnapshot } = get();
      if (!hasLoadedSnapshot || !silent) {
        set({ isWakingServer: true });
      }

      const res = await apiClient.fetchState(apiBaseUrl, authToken);
      set({ isWakingServer: false });

      if (!res.ok) {
        set({ backendConnected: false });
        if (!silent) {
          set({ lastBannerAlert: { type: 'error', text: res.message } });
        }
        return false;
      }

      const nextSnap = res.data.data;
      if (nextSnap?.tbl_ban) {
        const sanitized = sanitizeSnapshotForClient(
          nextSnap,
          get().authUser?.role ?? 'GuestQR',
        );
        await storageService.saveCachedSnapshot(sanitized);
        set({
          snapshot: sanitized,
          hasLoadedSnapshot: true,
          backendConnected: true,
          backendEngineLabel:
            res.data.meta?.dbStatus?.engine ||
            res.data.meta?.dbStatus?.mode ||
            'Render Cloud + MySQL 3NF',
          lastSyncedAt: new Date().toISOString(),
        });
        return true;
      }
      return false;
    },

    setOfflineState: (offline) => {
      const wasOffline = get().isOffline;
      set({ isOffline: offline });
      if (wasOffline && !offline) {
        logJson('INFO', 'Connectivity restored; triggering resync');
        get().refreshStateFromServer(true).catch(() => {});
        connectRealtimeSocket(get().apiBaseUrl);
      }
    },

    clearAlert: () => set({ lastBannerAlert: null }),

    dismissTingNotification: (id) =>
      set((state) => ({
        tingNotifications: state.tingNotifications.map((t) =>
          t.id === id ? { ...t, da_doc: true } : t,
        ),
      })),

    setQrLockedTableId: (maBan) => set({ qrLockedTableId: maBan }),

    loginStaff: async (username, password) => {
      const trimmedUser = username.trim();
      if (!trimmedUser || !password) {
        return { ok: false, error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' };
      }

      const { apiBaseUrl } = get();
      set({ isWakingServer: true });
      const res = await apiClient.loginStaff(apiBaseUrl, trimmedUser, password);
      set({ isWakingServer: false });

      if (!res.ok) {
        tingFeedback.playErrorHaptic().catch(() => {});
        return { ok: false, error: res.message };
      }

      const { token, user } = res.data.data;
      await storageService.saveAuthSession({ token, user });
      set({
        authToken: token,
        authUser: user,
        qrLockedTableId: null,
        lastBannerAlert: {
          type: 'success',
          text: `Xin chào ${user.ho_ten} (${user.role})`,
        },
      });

      await get().refreshStateFromServer(true);
      connectRealtimeSocket(apiBaseUrl);
      tingFeedback.playActionImpact().catch(() => {});
      return { ok: true, user };
    },

    logoutStaff: async () => {
      const scrubbed = sanitizeSnapshotForClient(get().snapshot, 'GuestQR');
      await Promise.all([
        storageService.saveAuthSession(null),
        storageService.saveCachedSnapshot(scrubbed),
      ]);
      set({
        authToken: null,
        authUser: null,
        snapshot: scrubbed,
        lastBannerAlert: { type: 'success', text: 'Đã đăng xuất khỏi phiên làm việc.' },
      });
      connectRealtimeSocket(get().apiBaseUrl);
      await get().refreshStateFromServer(true);
    },

    changeOwnPassword: async (currentPassword, newPassword, confirmPassword) => {
      const validationError = validateNewPassword(currentPassword, newPassword, confirmPassword);
      if (validationError) {
        return { ok: false, error: validationError };
      }

      const { apiBaseUrl, authToken } = get();
      if (!authToken) {
        return { ok: false, error: 'Vui lòng đăng nhập lại trước khi đổi mật khẩu.' };
      }

      const res = await apiClient.changePassword(apiBaseUrl, authToken, {
        currentPassword,
        newPassword,
        confirmPassword,
      });

      if (!res.ok) {
        return { ok: false, error: res.message };
      }

      set({
        lastBannerAlert: { type: 'success', text: 'Đã cập nhật mật khẩu mới thành công!' },
      });
      return { ok: true };
    },

    linkMemberToTableOrder: (maBan, maKhachHang) => {
      const prev = get().snapshot;
      const next = cloneSnapshot(prev);
      const ban = next.tbl_ban.find((b) => b.ma_ban === maBan);
      const effectiveTableId = ban?.ma_ban_chinh || maBan;
      const order = next.tbl_don_goi_mon.find(
        (o) => o.ma_ban === effectiveTableId && o.trang_thai_order === 'DangPhucVu',
      );
      const kh = next.tbl_khach_hang.find((k) => k.ma_khach_hang === maKhachHang);
      if (!order || !kh) return false;

      order.ma_khach_hang = kh.ma_khach_hang;
      order.loai_khach_phien = kh.loai_khach;
      if (kh.loai_khach === 'VIP') {
        order.vip_flag = true;
      }

      persistAndSync(next, 'LINK_QR_MEMBER', undefined, prev);
      set({
        snapshot: next,
        lastBannerAlert: {
          type: 'success',
          text: `Đã gắn thẻ ${kh.hang_the} của ${kh.ho_ten} vào hóa đơn bàn!`,
        },
      });
      return true;
    },

    sendGuestQrSupportRequest: (maBan, loaiYeuCau, ghiChu) => {
      const prev = get().snapshot;
      const next = cloneSnapshot(prev);
      const ban = next.tbl_ban.find((b) => b.ma_ban === maBan);
      if (!ban) return;

      const existingReqIds = new Set(next.tbl_yeu_cau_khach_hang.map((r) => r.ma_yeu_cau));
      next.tbl_yeu_cau_khach_hang.unshift({
        ma_yeu_cau: generateCompactId('YC-', existingReqIds, 20),
        ma_ban: maBan,
        loai_yeu_cau: loaiYeuCau,
        ghi_chu_yeu_cau: ghiChu || `Khách tại ${ban.ten_ban} yêu cầu qua Mobile QR`,
        thoi_gian_gui: toSqlTimestamp(),
        trang_thai_xu_ly: 'ChoXuLy',
      });

      persistAndSync(next, 'GUEST_QR_SUPPORT', undefined, prev);
      tingFeedback.playActionImpact().catch(() => {});
      set({
        snapshot: next,
        lastBannerAlert: {
          type: 'success',
          text: `Đã gửi yêu cầu hỗ trợ từ ${ban.ten_ban} tới nhân viên phục vụ!`,
        },
      });
    },

    resolveGuestQrRequest: (maYeuCau) => {
      if (!ensureFloorRole('xử lý yêu cầu hỗ trợ QR')) return;
      const prev = get().snapshot;
      const next = cloneSnapshot(prev);
      const yc = next.tbl_yeu_cau_khach_hang.find((y) => y.ma_yeu_cau === maYeuCau);
      if (!yc) return;
      yc.trang_thai_xu_ly = 'DaHoanTat';
      persistAndSync(next, 'RESOLVE_QR_SUPPORT', undefined, prev);
      tingFeedback.playActionImpact().catch(() => {});
      set({
        snapshot: next,
        lastBannerAlert: { type: 'success', text: 'Đã đánh dấu hoàn tất yêu cầu hỗ trợ bàn.' },
      });
    },

    createReservation: (payload) => {
      if (!ensureFloorRole('tạo phiếu đặt bàn')) return false;
      if (!payload.ho_ten.trim()) {
        set({ lastBannerAlert: { type: 'error', text: 'Vui lòng nhập họ tên khách đặt bàn.' } });
        return false;
      }

      const normalizedArrival = normalizeSqlDateTimeInput(payload.thoi_gian_den);
      if (!normalizedArrival.ok) {
        tingFeedback.playErrorHaptic().catch(() => {});
        set({
          lastBannerAlert: {
            type: 'error',
            text: normalizedArrival.message,
          },
        });
        return false;
      }

      const prev = get().snapshot;
      const next = cloneSnapshot(prev);
      const ban = next.tbl_ban.find((b) => b.ma_ban === payload.ma_ban);
      if (!ban || ban.trang_thai_ban !== 'Trong') {
        set({
          lastBannerAlert: {
            type: 'error',
            text: 'Bàn được chọn hiện không trống, vui lòng chọn bàn khác.',
          },
        });
        return false;
      }

      const safeGuests = Math.max(1, Math.round(Number(payload.so_nguoi) || ban.so_ghe));
      const safeDeposit = Math.max(0, Math.round(Number(payload.tien_dat_coc) || 0));
      const nowStr = toSqlTimestamp();
      const trimmedPhone = payload.so_dien_thoai.trim();
      const phoneDigits = trimmedPhone ? normalizePhoneDigits(trimmedPhone) : '';
      const existingCustomer = trimmedPhone
        ? next.tbl_khach_hang.find((k) => {
            if (!k.so_dien_thoai) return false;
            const kDigits = normalizePhoneDigits(k.so_dien_thoai);
            return (
              k.so_dien_thoai.trim() === trimmedPhone ||
              (phoneDigits.length >= 8 && kDigits === phoneDigits)
            );
          })
        : undefined;

      const maKh = existingCustomer
        ? existingCustomer.ma_khach_hang
        : generateCompactId(
            'KH-',
            new Set(next.tbl_khach_hang.map((k) => k.ma_khach_hang)),
            20,
          );
      if (!existingCustomer) {
        next.tbl_khach_hang.push({
          ma_khach_hang: maKh,
          ho_ten: payload.ho_ten.trim(),
          so_dien_thoai: trimmedPhone || null,
          email: null,
          loai_khach: payload.loai_khach,
          hang_the: payload.loai_khach === 'VIP' ? 'Gold' : 'Standard',
          diem_tich_luy: 0,
          ngay_tao: nowStr,
        });
      }

      if (payload.loai_khach === 'Doan') {
        const existingGroup = next.tbl_khach_doan.find((d) => d.ma_khach_hang === maKh);
        if (!existingGroup) {
          next.tbl_khach_doan.push({
            ma_khach_hang: maKh,
            ten_cong_ty: payload.ten_cong_ty?.trim() || payload.ho_ten.trim(),
            nguoi_dai_dien: payload.ho_ten.trim(),
            ma_so_thue: payload.ma_so_thue?.trim() || null,
            dia_chi_cong_ty: null,
            email_nhan_hoa_don: null,
            ghi_chu_hop_dong: payload.ghi_chu_tiec.trim() || null,
          });
        }
      }

      const maPhieu = generateCompactId(
        'PDB-',
        new Set(next.tbl_phieu_dat_ban.map((p) => p.ma_phieu_dat)),
        20,
      );
      next.tbl_phieu_dat_ban.unshift({
        ma_phieu_dat: maPhieu,
        ma_khach_hang: maKh,
        ma_ban: payload.ma_ban,
        thoi_gian_dat: nowStr,
        thoi_gian_den: normalizedArrival.value,
        so_nguoi: safeGuests,
        tien_dat_coc: safeDeposit,
        ghi_chu_tiec: payload.ghi_chu_tiec.trim() || null,
        trang_thai_dat: 'DaNhan',
      });

      ban.trang_thai_ban = 'DaDat';

      if (safeDeposit > 0) {
        const lastBalance = getLatestCashflowBalance(next.tbl_so_quy_dong_tien, 125_000_000);
        const sqIds = new Set(next.tbl_so_quy_dong_tien.map((s) => s.ma_giao_dich_quy));
        next.tbl_so_quy_dong_tien.push({
          ma_giao_dich_quy: generateCompactId('SQC-', sqIds, 24),
          ngay_ghi_so: nowStr,
          loai_thu_chi: 'ThuTienCoc',
          so_tien: safeDeposit,
          hinh_thuc_quy: 'TaiKhoanNganHang',
          ma_chung_tu_goc: maPhieu,
          so_du_quy_sau_gd: lastBalance + safeDeposit,
          dien_giai: `Thu tiền đặt cọc ${ban.ten_ban} (${payload.ho_ten.trim()})`,
        });
      }

      persistAndSync(next, 'CREATE_RESERVATION', undefined, prev);
      tingFeedback.playActionImpact().catch(() => {});
      set({
        snapshot: next,
        lastBannerAlert: {
          type: 'success',
          text: `Đã tạo phiếu đặt trước ${ban.ten_ban} (${maPhieu}).`,
        },
      });
      return true;
    },

    openTableSession: (payload) => {
      if (!ensureFloorRole('mở phiên phục vụ bàn')) return false;
      const prev = get().snapshot;
      const next = cloneSnapshot(prev);
      const ban = next.tbl_ban.find((b) => b.ma_ban === payload.ma_ban);
      if (!ban) return false;

      if (ban.trang_thai_ban === 'DangPhucVu' || ban.trang_thai_ban === 'ChoThanhToan') {
        set({
          lastBannerAlert: {
            type: 'error',
            text: `${ban.ten_ban} đang có phiên phục vụ mở, không thể mở trùng!`,
          },
        });
        return false;
      }

      const cleanBan = payload.ma_ban.replace(/[^A-Z0-9]/gi, '').slice(0, 6);
      const maOrder = generateCompactId(
        `ORD-${cleanBan}-`,
        new Set(next.tbl_don_goi_mon.map((o) => o.ma_order)),
        24,
      );
      const isVip = payload.loai_khach === 'VIP' || ban.loai_ban === 'VIP';
      const staffId = get().authUser?.ma_nhan_vien || 'NV-PV01';

      next.tbl_don_goi_mon.push({
        ma_order: maOrder,
        ma_ban: payload.ma_ban,
        ma_phieu_dat: payload.ma_phieu_dat || null,
        ma_khach_hang: payload.ma_khach_hang || null,
        ma_nhan_vien_phuc_vu: staffId,
        loai_khach_phien: payload.loai_khach,
        vip_flag: isVip,
        thoi_gian_mo_ban: toSqlTimestamp(),
        trang_thai_order: 'DangPhucVu',
      });

      ban.trang_thai_ban = 'DangPhucVu';

      if (payload.ma_phieu_dat) {
        const phieu = next.tbl_phieu_dat_ban.find((p) => p.ma_phieu_dat === payload.ma_phieu_dat);
        if (phieu) phieu.trang_thai_dat = 'DaDen';
      }

      if (payload.ghep_ban_phu_ids && payload.ghep_ban_phu_ids.length > 0) {
        payload.ghep_ban_phu_ids.forEach((subId) => {
          const subTable = next.tbl_ban.find((b) => b.ma_ban === subId);
          if (subTable && subTable.ma_ban !== payload.ma_ban && subTable.trang_thai_ban === 'Trong') {
            subTable.ma_ban_chinh = payload.ma_ban;
            subTable.trang_thai_ban = 'DangPhucVu';
          }
        });
      }

      persistAndSync(next, 'OPEN_TABLE', undefined, prev);
      tingFeedback.playActionImpact().catch(() => {});
      set({
        snapshot: next,
        lastBannerAlert: {
          type: 'success',
          text: `Đã mở ${ban.ten_ban} (${maOrder}${isVip ? ' · VIP Flag' : ''})!`,
        },
      });
      return true;
    },

    transferOrMergeTable: (maBanNguon, maBanDich, mode) => {
      if (!ensureFloorRole('chuyển hoặc ghép bàn')) return false;
      const prev = get().snapshot;
      const result = applyTransferOrMergeTable(prev, maBanNguon, maBanDich, mode);
      if (!result.ok) {
        tingFeedback.playErrorHaptic().catch(() => {});
        set({ lastBannerAlert: { type: 'error', text: result.reason } });
        return false;
      }

      persistAndSync(result.snapshot, 'TRANSFER_OR_MERGE', undefined, prev);
      set({
        snapshot: result.snapshot,
        lastBannerAlert: { type: 'success', text: result.message },
      });
      return true;
    },

    detachMergedTable: (childTableId) => {
      if (!ensureFloorRole('tách bàn phụ')) {
        return { ok: false, reason: 'Không có quyền tách bàn.' };
      }
      const prev = get().snapshot;
      const result = applyDetachMergedTable(prev, childTableId);
      if (!result.ok) {
        tingFeedback.playErrorHaptic().catch(() => {});
        set({ lastBannerAlert: { type: 'error', text: result.reason } });
        return result;
      }

      persistAndSync(result.snapshot, 'DETACH_MERGED_TABLE', undefined, prev);
      set({
        snapshot: result.snapshot,
        lastBannerAlert: { type: 'success', text: result.message },
      });
      return result;
    },

    cancelTableReservation: (maBan) => {
      if (!ensureFloorRole('hủy đặt trước bàn')) return false;
      const prev = get().snapshot;
      const check = canCancelTableReservation(prev, maBan);
      if (!check.allowed) {
        tingFeedback.playErrorHaptic().catch(() => {});
        set({ lastBannerAlert: { type: 'error', text: check.reason || 'Không thể hủy đặt bàn.' } });
        return false;
      }

      const next = cloneSnapshot(prev);
      const ban = next.tbl_ban.find((b) => b.ma_ban === maBan);
      if (!ban) return false;

      next.tbl_phieu_dat_ban.forEach((p) => {
        if (p.ma_ban === maBan && p.trang_thai_dat === 'DaNhan') {
          p.trang_thai_dat = 'DaHuy';
        }
      });
      ban.trang_thai_ban = 'Trong';

      persistAndSync(next, 'CANCEL_RESERVATION', undefined, prev);
      tingFeedback.playActionImpact().catch(() => {});
      set({
        snapshot: next,
        lastBannerAlert: {
          type: 'warning',
          text: `Đã hủy đặt trước ${ban.ten_ban} và trả về trạng thái Bàn trống.`,
        },
      });
      return true;
    },

    releaseEmptyTableSession: (maBan) => {
      if (!ensureFloorRole('đóng phiên bàn trống')) return false;
      const prev = get().snapshot;
      const check = canReleaseEmptyTableSession(prev, maBan);
      if (!check.allowed) {
        tingFeedback.playErrorHaptic().catch(() => {});
        set({
          lastBannerAlert: {
            type: 'error',
            text: check.reason || 'Không thể đóng phiên bàn khi đã phát sinh món gọi.',
          },
        });
        return false;
      }

      const next = cloneSnapshot(prev);
      const ban = next.tbl_ban.find((b) => b.ma_ban === maBan);
      if (!ban) return false;

      const activeOrder = next.tbl_don_goi_mon.find(
        (o) => o.ma_ban === ban.ma_ban && o.trang_thai_order === 'DangPhucVu',
      );
      if (activeOrder) {
        activeOrder.trang_thai_order = 'DaGiaiPhong';
      }

      next.tbl_ban.forEach((b) => {
        if (b.ma_ban === ban.ma_ban || b.ma_ban_chinh === ban.ma_ban) {
          b.trang_thai_ban = 'Trong';
          b.ma_ban_chinh = null;
        }
      });

      persistAndSync(next, 'RELEASE_EMPTY_TABLE', undefined, prev);
      tingFeedback.playActionImpact().catch(() => {});
      set({
        snapshot: next,
        lastBannerAlert: {
          type: 'success',
          text: `Đã đóng phiên trống ${ban.ten_ban} về trạng thái Bàn trống.`,
        },
      });
      return true;
    },

    deleteReleaseTableSession: (maBan) => {
      if (!ensureFloorRole('bấm DELETE giải phóng bàn')) return false;
      const current = get().snapshot;
      const check = canReleaseTableWithDeleteButton(current, maBan);
      if (!check.allowed) {
        tingFeedback.playErrorHaptic().catch(() => {});
        set({
          lastBannerAlert: {
            type: 'error',
            text: `[CHẶN NÚT DELETE - FR-02] ${check.reason}`,
          },
        });
        return false;
      }

      const next = cloneSnapshot(current);
      const ban = next.tbl_ban.find((b) => b.ma_ban === maBan);
      if (!ban) return false;
      const masterId = ban.ma_ban_chinh || ban.ma_ban;

      const activeOrder = next.tbl_don_goi_mon.find(
        (o) => o.ma_ban === masterId && o.trang_thai_order !== 'DaGiaiPhong',
      );
      if (activeOrder) {
        activeOrder.trang_thai_order = 'DaGiaiPhong';
      }

      next.tbl_ban.forEach((b) => {
        if (b.ma_ban === masterId || b.ma_ban_chinh === masterId) {
          b.trang_thai_ban = 'Trong';
          b.ma_ban_chinh = null;
        }
      });

      persistAndSync(next, 'DELETE_RELEASE_TABLE', undefined, current);
      tingFeedback.playActionImpact().catch(() => {});
      set({
        snapshot: next,
        lastBannerAlert: {
          type: 'success',
          text: `Đã dọn sạch và bấm DELETE giải phóng ${ban.ten_ban} về Bàn trống!`,
        },
      });
      return true;
    },

    submitOrderItems: (payload) => {
      if (payload.items.length === 0) return false;
      if (payload.nguon_goi === 'Waitstaff') {
        const rbac = verifyRbacPermission(
          get().authUser?.role ?? 'GuestQR',
          'MODIFY_INVOICE_ITEMS',
        );
        if (!rbac.allowed) {
          tingFeedback.playErrorHaptic().catch(() => {});
          set({ lastBannerAlert: { type: 'error', text: rbac.message || 'Không có quyền gọi món.' } });
          return false;
        }
      }

      const prev = get().snapshot;
      const next = cloneSnapshot(prev);
      const ban = next.tbl_ban.find((b) => b.ma_ban === payload.ma_ban);
      if (!ban) return false;

      const targetTableId = ban.ma_ban_chinh || ban.ma_ban;
      const activeOrder = next.tbl_don_goi_mon.find(
        (o) => o.ma_ban === targetTableId && o.trang_thai_order === 'DangPhucVu',
      );

      if (!activeOrder) {
        tingFeedback.playErrorHaptic().catch(() => {});
        set({
          lastBannerAlert: {
            type: 'error',
            text: 'Bàn chưa mở phiên phục vụ hoặc đã chốt Bill, không thể gửi thêm món.',
          },
        });
        return false;
      }

      const existingItems = next.tbl_chi_tiet_don_goi.filter(
        (i) => i.ma_order === activeOrder.ma_order,
      );
      const nextLanGoi =
        existingItems.length === 0 ? 1 : Math.max(...existingItems.map((i) => i.lan_goi)) + 1;
      const nowStr = toSqlTimestamp();
      const existingLineIds = new Set(next.tbl_chi_tiet_don_goi.map((i) => i.ma_chi_tiet_order));

      for (const item of payload.items) {
        if (!Number.isInteger(item.so_luong) || item.so_luong <= 0) {
          tingFeedback.playErrorHaptic().catch(() => {});
          set({ lastBannerAlert: { type: 'error', text: 'Số lượng món gọi phải là số nguyên dương.' } });
          return false;
        }
        const mon = next.tbl_mon_an.find((m) => m.ma_mon_an === item.ma_mon_an);
        if (!mon || mon.trang_thai_mon !== 'ConMon') {
          tingFeedback.playErrorHaptic().catch(() => {});
          set({
            lastBannerAlert: {
              type: 'error',
              text: `Món "${mon?.ten_mon_an || item.ma_mon_an}" hiện đã hết món, vui lòng chọn món khác.`,
            },
          });
          return false;
        }

        const maChiTiet = generateCompactId('CT-', existingLineIds, 24);
        const noteWithOrigin = ban.ma_ban_chinh
          ? attachTableOriginTag(item.ghi_chu_mon, ban.ma_ban)
          : item.ghi_chu_mon.trim() || null;

        next.tbl_chi_tiet_don_goi.push({
          ma_chi_tiet_order: maChiTiet,
          ma_order: activeOrder.ma_order,
          ma_mon_an: mon.ma_mon_an,
          so_luong: item.so_luong,
          don_gia_thoi_diem: mon.don_gia,
          muc_do_cay_yc: item.muc_do_cay_yc,
          ghi_chu_mon: noteWithOrigin,
          lan_goi: nextLanGoi,
          nguon_goi: payload.nguon_goi,
          thoi_gian_goi: nowStr,
          trang_thai_mon: 'ChoCheBien',
        });

        next.tbl_nhat_ky_bep.push({
          ma_log_bep: `LOG-${maChiTiet}`,
          ma_chi_tiet_order: maChiTiet,
          ma_dau_bep: 'NV-BEP01',
          thoi_gian_tiep_nhan: nowStr,
          thoi_gian_bat_dau: null,
          thoi_gian_hoan_thanh: null,
          trang_thai_che_bien: 'ChoCheBien',
        });
      }

      persistAndSync(next, 'SUBMIT_ORDER_ITEMS', undefined, prev);
      tingFeedback.playActionImpact().catch(() => {});
      set({
        snapshot: next,
        lastBannerAlert: {
          type: 'success',
          text: `Đã đẩy ${payload.items.length} món (Lượt #${nextLanGoi}) xuống màn hình Bếp KDS!`,
        },
      });
      return true;
    },

    cancelOrderItemBeforeCooking: (maChiTietOrder) => {
      const rbac = verifyRbacPermission(
        get().authUser?.role ?? 'GuestQR',
        'MODIFY_INVOICE_ITEMS',
      );
      if (!rbac.allowed) {
        tingFeedback.playErrorHaptic().catch(() => {});
        set({ lastBannerAlert: { type: 'error', text: rbac.message || 'Bị chặn phân quyền FR-17.' } });
        return false;
      }

      const prev = get().snapshot;
      const next = cloneSnapshot(prev);
      const item = next.tbl_chi_tiet_don_goi.find((i) => i.ma_chi_tiet_order === maChiTietOrder);
      if (!item) return false;

      const check = canCancelOrderItem(item.trang_thai_mon);
      if (!check.allowed) {
        tingFeedback.playErrorHaptic().catch(() => {});
        set({
          lastBannerAlert: {
            type: 'error',
            text: `[KHÓA HỦY MÓN - FR-11] ${check.reason}`,
          },
        });
        return false;
      }

      item.trang_thai_mon = 'DaHuy';
      persistAndSync(next, 'CANCEL_ORDER_ITEM', undefined, prev);
      set({
        snapshot: next,
        lastBannerAlert: {
          type: 'warning',
          text: 'Đã hủy món chưa chế biến và gỡ khỏi hàng đợi Bếp KDS.',
        },
      });
      return true;
    },

    markDishServedAtTable: (maChiTietOrder) => {
      if (!ensureFloorRole('xác nhận đã bưng món phục vụ')) return false;
      const prev = get().snapshot;
      const next = cloneSnapshot(prev);
      const item = next.tbl_chi_tiet_don_goi.find((i) => i.ma_chi_tiet_order === maChiTietOrder);
      if (!item || item.trang_thai_mon !== 'HoanThanh') return false;

      item.trang_thai_mon = 'DaPhucVu';
      persistAndSync(next, 'MARK_DISH_SERVED', undefined, prev);
      tingFeedback.playActionImpact().catch(() => {});
      set({
        snapshot: next,
        lastBannerAlert: {
          type: 'success',
          text: 'Đã xác nhận bưng món phục vụ lên bàn khách.',
        },
      });
      return true;
    },

    lockBillAndSendToCashier: (maBan) => {
      const rbac = verifyRbacPermission(
        get().authUser?.role ?? 'GuestQR',
        'MODIFY_INVOICE_ITEMS',
      );
      if (!rbac.allowed) {
        tingFeedback.playErrorHaptic().catch(() => {});
        set({ lastBannerAlert: { type: 'error', text: rbac.message || 'Bị chặn phân quyền FR-17.' } });
        return false;
      }

      const prev = get().snapshot;
      const next = cloneSnapshot(prev);
      const ban = next.tbl_ban.find((b) => b.ma_ban === maBan);
      if (!ban) return false;

      const targetTableId = ban.ma_ban_chinh || ban.ma_ban;
      const order = next.tbl_don_goi_mon.find(
        (o) => o.ma_ban === targetTableId && o.trang_thai_order === 'DangPhucVu',
      );
      if (!order) {
        set({
          lastBannerAlert: {
            type: 'error',
            text: 'Không tìm thấy phiên phục vụ đang mở để chốt Bill.',
          },
        });
        return false;
      }

      const lockCheck = canLockBillForOrder(next, order.ma_order);
      if (!lockCheck.allowed) {
        tingFeedback.playErrorHaptic().catch(() => {});
        set({
          lastBannerAlert: {
            type: 'error',
            text: lockCheck.reason || 'Chưa đủ điều kiện chốt Bill.',
          },
        });
        return false;
      }

      const billCalc = calculateCompletedOrderBill(next, order.ma_order);

      next.tbl_chi_tiet_don_goi.forEach((i) => {
        if (i.ma_order === order.ma_order && i.trang_thai_mon === 'ChoCheBien') {
          i.trang_thai_mon = 'DaHuy';
        }
      });

      order.trang_thai_order = 'ChoThanhToan';
      next.tbl_ban.forEach((b) => {
        if (b.ma_ban === targetTableId || b.ma_ban_chinh === targetTableId) {
          b.trang_thai_ban = 'ChoThanhToan';
        }
      });

      const khachDoan = order.ma_khach_hang
        ? next.tbl_khach_doan.find((kd) => kd.ma_khach_hang === order.ma_khach_hang)
        : undefined;

      const existingInvoice = next.tbl_hoa_don.find((h) => h.ma_order === order.ma_order);
      if (!existingInvoice) {
        next.tbl_hoa_don.unshift({
          ma_hoa_don: generateCompactId(
            'HD-',
            new Set(next.tbl_hoa_don.map((h) => h.ma_hoa_don)),
            20,
          ),
          ma_order: order.ma_order,
          ma_khach_hang: order.ma_khach_hang,
          ma_thu_ngan: 'NV-TN01',
          ngay_lap_hoa_don: toSqlTimestamp(),
          tong_tien_mon: billCalc.tongTienMonHoanThanh,
          tien_giam_gia: billCalc.tienGiamGia,
          tien_coc_tru: billCalc.tienCocTru,
          tien_thue_vat: billCalc.tienThueVat,
          tong_tien_phai_tra: billCalc.tongTienPhaiTra,
          xuat_vat: Boolean(khachDoan),
          ma_so_thue_vat: khachDoan?.ma_so_thue || null,
          ten_cong_ty_vat: khachDoan?.ten_cong_ty || null,
          trang_thai_tt: 'ChoThanhToan',
        });
      }

      persistAndSync(next, 'LOCK_BILL_TO_CASHIER', undefined, prev);
      tingFeedback.playActionImpact().catch(() => {});
      set({
        snapshot: next,
        lastBannerAlert: {
          type: 'success',
          text: `Đã CHỐT BILL ${ban.ten_ban} và chuyển sang quầy Thu ngân (chế độ Chỉ đọc).`,
        },
      });
      return true;
    },

    advanceKdsDishStatus: (maChiTietOrder, nextStatus) => {
      if (!ensureKdsRole('cập nhật trạng thái món trên KDS')) return;
      const prev = get().snapshot;
      const next = cloneSnapshot(prev);
      const item = next.tbl_chi_tiet_don_goi.find((i) => i.ma_chi_tiet_order === maChiTietOrder);
      if (!item || !canTransitionKdsStatus(item.trang_thai_mon, nextStatus)) return;

      const mon = next.tbl_mon_an.find((m) => m.ma_mon_an === item.ma_mon_an);
      const order = next.tbl_don_goi_mon.find((o) => o.ma_order === item.ma_order);
      const ban = next.tbl_ban.find((b) => b.ma_ban === order?.ma_ban);
      const log = next.tbl_nhat_ky_bep.find((l) => l.ma_chi_tiet_order === maChiTietOrder);
      const nowStr = toSqlTimestamp();

      item.trang_thai_mon = nextStatus;

      if (nextStatus === 'DangCheBien') {
        if (log) {
          log.thoi_gian_bat_dau = nowStr;
          log.trang_thai_che_bien = 'DangCheBien';
        }
        persistAndSync(next, 'KDS_START_COOKING', undefined, prev);
        tingFeedback.playActionImpact().catch(() => {});
        set({
          snapshot: next,
          lastBannerAlert: {
            type: 'warning',
            text: `Đang chế biến "${mon?.ten_mon_an || item.ma_mon_an}" (${ban?.ten_ban || ''}) — đã khóa hủy món.`,
          },
        });
        return;
      }

      // Khi Bếp bấm HOÀN THÀNH:
      if (log) {
        log.thoi_gian_hoan_thanh = nowStr;
        log.trang_thai_che_bien = 'HoanThanh';
      }

      // Trừ tồn kho theo định mức BOM (tbl_dinh_muc_mon)
      const boms = next.tbl_dinh_muc_mon.filter((b) => b.ma_mon_an === item.ma_mon_an);
      boms.forEach((bom) => {
        const nl = next.tbl_nguyen_lieu.find((n) => n.ma_nguyen_lieu === bom.ma_nguyen_lieu);
        if (nl) {
          const tieuHao =
            Number(bom.dinh_luong_tieu_hao) *
            Number(item.so_luong) *
            (1 + Number(bom.ty_le_hao_hut || 0) / 100);
          nl.so_luong_ton_kho = Math.max(0, Number((nl.so_luong_ton_kho - tieuHao).toFixed(3)));
        }
      });

      const tingAlert: TingNotification = {
        id: generateCompactId(
          'TING-',
          new Set(get().tingNotifications.map((t) => t.id)),
          24,
        ),
        ma_ban: ban?.ma_ban || 'B-101',
        ten_ban: ban?.ten_ban || 'Bàn ăn',
        ten_mon_an: `${mon?.ten_mon_an || 'Món ăn'} (x${item.so_luong})`,
        thoi_gian: nowStr.slice(11),
        da_doc: false,
      };

      persistAndSync(next, 'KDS_COMPLETE_DISH', tingAlert, prev);
      tingFeedback.playTingHaptic().catch(() => {});
      set((state) => ({
        snapshot: next,
        tingNotifications: [tingAlert, ...state.tingNotifications].slice(0, 20),
        lastBannerAlert: {
          type: 'ting',
          text: `TING! Đã hoàn thành "${mon?.ten_mon_an}" (${ban?.ten_ban}) · Tự động trừ BOM & nạp Bill!`,
        },
      }));
    },

    toggleDishAvailability: (maMonAn, nextState) => {
      if (!ensureKdsRole('bật/tắt trạng thái còn món')) return;
      const prev = get().snapshot;
      const next = cloneSnapshot(prev);
      const dish = next.tbl_mon_an.find((m) => m.ma_mon_an === maMonAn);
      if (!dish) return;
      dish.trang_thai_mon = nextState;
      persistAndSync(next, 'TOGGLE_DISH_STATUS', undefined, prev);
      set({
        snapshot: next,
        lastBannerAlert: {
          type: nextState === 'ConMon' ? 'success' : 'warning',
          text: `Đã chuyển "${dish.ten_mon_an}" sang ${nextState === 'ConMon' ? 'Còn món' : 'Hết món'} (đồng bộ Web & QR).`,
        },
      });
    },

    // =========================================================================
    // MOD-M06: THU NGÂN CHẾ ĐỘ CHỈ ĐỌC (READ-ONLY) & THANH TOÁN
    // =========================================================================
    testCashierModifyItemsGuard: async (maOrder) => {
      const { apiBaseUrl, authToken, authUser } = get();
      const role = authUser?.role ?? 'GuestQR';
      const localCheck = verifyRbacPermission(role, 'MODIFY_INVOICE_ITEMS');

      const res = await apiClient.verifyModifyOrderItemsGuard(apiBaseUrl, authToken, maOrder);
      if (!res.ok) {
        tingFeedback.playErrorHaptic().catch(() => {});
        const msg = res.status === 403 ? res.message : localCheck.message || res.message;
        set({
          lastBannerAlert: {
            type: 'error',
            text: `HTTP ${res.status || 403}: ${msg}`,
          },
        });
        return { blocked: true, status: res.status || 403, message: msg };
      }

      if (!localCheck.allowed) {
        tingFeedback.playErrorHaptic().catch(() => {});
        const msg = localCheck.message || 'Khóa cứng quyền sửa món tại quầy Thu ngân (FR-17).';
        set({ lastBannerAlert: { type: 'error', text: msg } });
        return { blocked: true, status: 403, message: msg };
      }

      const infoMsg = `Vai trò '${role}' được phép sửa món ở tầng API (HTTP 200), nhưng màn hình Thu ngân POS vẫn khóa chỉ đọc theo FR-17. Đăng nhập 'cashier.anh' để kiểm chứng HTTP 403 từ backend.`;
      set({ lastBannerAlert: { type: 'warning', text: infoMsg } });
      return { blocked: false, status: 200, message: infoMsg };
    },

    processReadOnlyInvoicePayment: (payload) => {
      const { authUser, snapshot } = get();
      if (!canConfirmCashierPayment(authUser?.role)) {
        const msg = '[CHẶN PHÂN QUYỀN] Chỉ Thu ngân, Quản lý sảnh hoặc Chủ nhà hàng được xác nhận thu tiền.';
        tingFeedback.playErrorHaptic().catch(() => {});
        set({ lastBannerAlert: { type: 'error', text: msg } });
        return { ok: false, message: msg };
      }

      const vatValidation = validateVatInvoiceFields(
        payload.xuat_vat,
        payload.ten_cong_ty_vat ?? '',
        payload.ma_so_thue_vat ?? '',
      );
      if (!vatValidation.valid) {
        const msg = vatValidation.companyError || vatValidation.taxCodeError || 'Thông tin xuất VAT chưa hợp lệ.';
        tingFeedback.playErrorHaptic().catch(() => {});
        set({ lastBannerAlert: { type: 'error', text: msg } });
        return { ok: false, message: msg };
      }

      const next = cloneSnapshot(snapshot);
      const hoaDon = next.tbl_hoa_don.find((h) => h.ma_hoa_don === payload.ma_hoa_don);
      if (!hoaDon) {
        const msg = 'Không tìm thấy hóa đơn cần thanh toán.';
        set({ lastBannerAlert: { type: 'error', text: msg } });
        return { ok: false, message: msg };
      }
      if (hoaDon.trang_thai_tt === 'DaThanhToan') {
        const msg = `Hóa đơn ${hoaDon.ma_hoa_don} đã được thanh toán trước đó.`;
        set({ lastBannerAlert: { type: 'warning', text: msg } });
        return { ok: false, message: msg };
      }

      const dueAmount = Number(hoaDon.tong_tien_phai_tra || 0);
      const receivedAmount =
        payload.phuong_thuc === 'TienMat' ? Number(payload.so_tien_nhan || 0) : dueAmount;

      if (receivedAmount < dueAmount) {
        const msg = 'Số tiền khách đưa nhỏ hơn tổng tiền phải trả trên hóa đơn!';
        tingFeedback.playErrorHaptic().catch(() => {});
        set({ lastBannerAlert: { type: 'error', text: msg } });
        return { ok: false, message: msg };
      }

      const nowStr = toSqlTimestamp();
      const tienThoi = Math.max(0, receivedAmount - dueAmount);
      const maGD = generateCompactId(
        'GD-',
        new Set(next.tbl_giao_dich_thanh_toan.map((g) => g.ma_giao_dich)),
        20,
      );

      hoaDon.trang_thai_tt = 'DaThanhToan';
      hoaDon.ma_thu_ngan = authUser?.ma_nhan_vien || hoaDon.ma_thu_ngan || 'NV-TN01';
      hoaDon.xuat_vat = payload.xuat_vat;
      hoaDon.ma_so_thue_vat = payload.xuat_vat ? (payload.ma_so_thue_vat?.trim() || null) : null;
      hoaDon.ten_cong_ty_vat = payload.xuat_vat ? (payload.ten_cong_ty_vat?.trim() || null) : null;

      next.tbl_giao_dich_thanh_toan.unshift({
        ma_giao_dich: maGD,
        ma_hoa_don: hoaDon.ma_hoa_don,
        phuong_thuc: payload.phuong_thuc,
        so_tien_nhan: receivedAmount,
        tien_thoi: tienThoi,
        ma_tham_chieu_nh:
          payload.phuong_thuc === 'TienMat' ? null : `VQR-${maGD.slice(3)}`,
        thoi_gian_giao_dich: nowStr,
      });

      const order = next.tbl_don_goi_mon.find((o) => o.ma_order === hoaDon.ma_order);
      if (order) {
        order.trang_thai_order = 'DaThanhToan';
      }

      // Tích điểm thành viên (1 điểm / 10.000đ)
      if (hoaDon.ma_khach_hang) {
        const kh = next.tbl_khach_hang.find((k) => k.ma_khach_hang === hoaDon.ma_khach_hang);
        if (kh && kh.loai_khach !== 'VangLai') {
          kh.diem_tich_luy += Math.floor(dueAmount / 10000);
        }
      }

      // Ghi bút toán ThuHoaDon vào Sổ quỹ dòng tiền
      const lastBalance = getLatestCashflowBalance(next.tbl_so_quy_dong_tien, 0);
      const sqIds = new Set(next.tbl_so_quy_dong_tien.map((s) => s.ma_giao_dich_quy));
      next.tbl_so_quy_dong_tien.push({
        ma_giao_dich_quy: generateCompactId('SQH-', sqIds, 24),
        ngay_ghi_so: nowStr,
        loai_thu_chi: 'ThuHoaDon',
        so_tien: dueAmount,
        hinh_thuc_quy: payload.phuong_thuc === 'TienMat' ? 'TienMat' : 'TaiKhoanNganHang',
        ma_chung_tu_goc: maGD,
        so_du_quy_sau_gd: lastBalance + dueAmount,
        dien_giai: `Thu tiền hóa đơn ${hoaDon.ma_hoa_don} (${payload.phuong_thuc})${
          payload.xuat_vat && hoaDon.ma_so_thue_vat ? ` · Xuất VAT MST ${hoaDon.ma_so_thue_vat}` : ''
        }`,
      });

      persistAndSync(next, 'PAY_INVOICE', undefined, snapshot);
      tingFeedback.playActionImpact().catch(() => {});
      const successMsg = `Đã thu tiền hóa đơn ${hoaDon.ma_hoa_don} & ghi bút toán ThuHoaDon! Phục vụ có thể bấm nút DELETE giải phóng bàn.`;
      set({
        snapshot: next,
        lastBannerAlert: { type: 'success', text: successMsg },
      });
      return { ok: true, message: successMsg };
    },

    // =========================================================================
    // MOD-M07: NHÂN SỰ — LỊCH PHÂN CA, CHẤM CÔNG & NGHỈ PHÉP 3 TRẠNG THÁI
    // =========================================================================
    assignStaffShift: (payload) => {
      const role = get().authUser?.role;
      if (role !== 'Manager' && role !== 'HR' && role !== 'Owner') {
        const msg = '[CHẶN PHÂN QUYỀN] Chỉ Quản lý sảnh, HR hoặc Chủ nhà hàng được phân công ca trực.';
        tingFeedback.playErrorHaptic().catch(() => {});
        set({ lastBannerAlert: { type: 'error', text: msg } });
        return { ok: false, message: msg };
      }

      if (!payload.ma_nhan_vien || !payload.ma_ca || !/^\d{4}-\d{2}-\d{2}$/.test(payload.ngay_lam_viec.trim())) {
        const msg = 'Vui lòng chọn nhân viên, ca trực và nhập ngày làm việc chuẩn YYYY-MM-DD.';
        set({ lastBannerAlert: { type: 'error', text: msg } });
        return { ok: false, message: msg };
      }

      const prev = get().snapshot;
      const next = cloneSnapshot(prev);
      const conflictLeave = next.tbl_don_nghi_phep.find(
        (np) =>
          np.ma_nhan_vien === payload.ma_nhan_vien &&
          np.ngay_nghi === payload.ngay_lam_viec.trim() &&
          np.ma_ca_nghi === payload.ma_ca &&
          np.trang_thai_duyet === 'DaDuyet',
      );
      if (conflictLeave) {
        const msg = 'Nhân viên này đã có đơn nghỉ phép được duyệt trong ca và ngày đã chọn!';
        tingFeedback.playErrorHaptic().catch(() => {});
        set({ lastBannerAlert: { type: 'error', text: msg } });
        return { ok: false, message: msg };
      }

      const duplicateShift = next.tbl_phan_cong_ca.find(
        (pc) =>
          pc.ma_nhan_vien === payload.ma_nhan_vien &&
          pc.ngay_lam_viec === payload.ngay_lam_viec.trim() &&
          pc.ma_ca === payload.ma_ca,
      );
      if (duplicateShift) {
        const msg = 'Nhân viên này đã được xếp lịch vào đúng ca và ngày đã chọn.';
        set({ lastBannerAlert: { type: 'warning', text: msg } });
        return { ok: false, message: msg };
      }

      next.tbl_phan_cong_ca.unshift({
        ma_phan_cong: generateCompactId(
          'PC-',
          new Set(next.tbl_phan_cong_ca.map((p) => p.ma_phan_cong)),
          20,
        ),
        ma_nhan_vien: payload.ma_nhan_vien,
        ma_ca: payload.ma_ca,
        ngay_lam_viec: payload.ngay_lam_viec.trim(),
        ma_khu_vuc_truc: payload.ma_khu_vuc_truc || null,
        gio_check_in: null,
        gio_check_out: null,
        trang_thai_ca: 'ChuaTruc',
      });

      persistAndSync(next, 'ASSIGN_SHIFT', undefined, prev);
      tingFeedback.playActionImpact().catch(() => {});
      const msg = 'Đã phân công ca trực mới và đồng bộ lên máy chủ!';
      set({
        snapshot: next,
        lastBannerAlert: { type: 'success', text: msg },
      });
      return { ok: true, message: msg };
    },

    toggleShiftCheckInOut: (maPhanCong) => {
      const authUser = get().authUser;
      const prev = get().snapshot;
      const next = cloneSnapshot(prev);
      const pc = next.tbl_phan_cong_ca.find((p) => p.ma_phan_cong === maPhanCong);
      if (!pc) return false;

      const canManageHr =
        authUser?.role === 'HR' || authUser?.role === 'Manager' || authUser?.role === 'Owner';
      if (!canManageHr && pc.ma_nhan_vien !== authUser?.ma_nhan_vien) {
        tingFeedback.playErrorHaptic().catch(() => {});
        set({
          lastBannerAlert: {
            type: 'error',
            text: '[CHẶN PHÂN QUYỀN] Bạn chỉ có thể Check-in/Check-out ca trực của chính mình.',
          },
        });
        return false;
      }

      const nowStr = toSqlTimestamp();
      let actionLabel = '';
      if (!pc.gio_check_in) {
        pc.gio_check_in = nowStr;
        pc.trang_thai_ca = 'DangTruc';
        actionLabel = 'Check-in bắt đầu ca';
      } else if (!pc.gio_check_out) {
        pc.gio_check_out = nowStr;
        pc.trang_thai_ca = 'HoanThanh';
        actionLabel = 'Check-out kết thúc ca';
      } else {
        return false;
      }

      persistAndSync(next, 'CHECK_IN_OUT', undefined, prev);
      tingFeedback.playActionImpact().catch(() => {});
      set({
        snapshot: next,
        lastBannerAlert: {
          type: 'success',
          text: `Đã ghi nhận ${actionLabel} (${pc.ma_phan_cong}) lúc ${nowStr.slice(11)}.`,
        },
      });
      return true;
    },

    submitLeaveRequest: (payload) => {
      const authUser = get().authUser;
      const canManageHr =
        authUser?.role === 'HR' || authUser?.role === 'Manager' || authUser?.role === 'Owner';
      if (!canManageHr && authUser?.ma_nhan_vien && payload.ma_nhan_vien !== authUser.ma_nhan_vien) {
        const msg = '[CHẶN PHÂN QUYỀN] Nhân viên chỉ được gửi đơn xin nghỉ phép cho chính mình.';
        tingFeedback.playErrorHaptic().catch(() => {});
        set({ lastBannerAlert: { type: 'error', text: msg } });
        return { ok: false, message: msg };
      }

      const ngayNghi = payload.ngay_nghi.trim();
      const lyDo = payload.ly_do.trim();
      if (!payload.ma_nhan_vien || !payload.ma_ca_nghi || !/^\d{4}-\d{2}-\d{2}$/.test(ngayNghi)) {
        const msg = 'Vui lòng chọn nhân viên, ca nghỉ và nhập ngày nghỉ chuẩn YYYY-MM-DD.';
        set({ lastBannerAlert: { type: 'error', text: msg } });
        return { ok: false, message: msg };
      }
      if (lyDo.length < 3) {
        const msg = 'Vui lòng nhập lý do xin nghỉ phép (tối thiểu 3 ký tự).';
        set({ lastBannerAlert: { type: 'error', text: msg } });
        return { ok: false, message: msg };
      }
      if (payload.ma_nv_thay_ca && payload.ma_nv_thay_ca === payload.ma_nhan_vien) {
        const msg = 'Người đề xuất trực thay ca phải khác nhân viên xin nghỉ.';
        set({ lastBannerAlert: { type: 'error', text: msg } });
        return { ok: false, message: msg };
      }

      const prev = get().snapshot;
      const next = cloneSnapshot(prev);
      const trangThaiNghi = classifyLeaveThreeState(ngayNghi);

      next.tbl_don_nghi_phep.unshift({
        ma_don_nghi: generateCompactId(
          'NP-',
          new Set(next.tbl_don_nghi_phep.map((d) => d.ma_don_nghi)),
          20,
        ),
        ma_nhan_vien: payload.ma_nhan_vien,
        ngay_nghi: ngayNghi,
        ma_ca_nghi: payload.ma_ca_nghi,
        ly_do: lyDo,
        ma_nv_thay_ca: payload.ma_nv_thay_ca || null,
        trang_thai_duyet: 'ChoDuyet',
        trang_thai_nghi: trangThaiNghi,
      });

      persistAndSync(next, 'SUBMIT_LEAVE', undefined, prev);
      tingFeedback.playActionImpact().catch(() => {});
      const label =
        trangThaiNghi === 'DaNghi'
          ? 'ĐÃ NGHỈ'
          : trangThaiNghi === 'DangNghi'
            ? 'ĐANG NGHỈ'
            : 'SẮP NGHỈ';
      const msg = `Đã gửi đơn xin nghỉ phép (Nhóm: ${label}) chờ Quản lý/HR phê duyệt.`;
      set({
        snapshot: next,
        lastBannerAlert: { type: 'success', text: msg },
      });
      return { ok: true, message: msg };
    },

    approveOrRejectLeave: (maDonNghi, decision) => {
      const role = get().authUser?.role;
      if (role !== 'Manager' && role !== 'HR' && role !== 'Owner') {
        tingFeedback.playErrorHaptic().catch(() => {});
        set({
          lastBannerAlert: {
            type: 'error',
            text: '[CHẶN PHÂN QUYỀN] Chỉ Quản lý sảnh, HR hoặc Chủ nhà hàng được duyệt đơn nghỉ phép.',
          },
        });
        return false;
      }

      const prev = get().snapshot;
      const next = cloneSnapshot(prev);
      const don = next.tbl_don_nghi_phep.find((d) => d.ma_don_nghi === maDonNghi);
      if (!don || don.trang_thai_duyet !== 'ChoDuyet') return false;

      don.trang_thai_duyet = decision;
      don.trang_thai_nghi = don.trang_thai_nghi || classifyLeaveThreeState(don.ngay_nghi);

      if (decision === 'DaDuyet' && don.ma_nv_thay_ca) {
        const existingShift = next.tbl_phan_cong_ca.find(
          (pc) =>
            pc.ma_nhan_vien === don.ma_nhan_vien &&
            pc.ngay_lam_viec === don.ngay_nghi &&
            pc.ma_ca === don.ma_ca_nghi,
        );
        if (existingShift) {
          existingShift.ma_nhan_vien = don.ma_nv_thay_ca;
        } else {
          const defaultArea = next.tbl_khu_vuc[0]?.ma_khu_vuc ?? 'KV-T1';
          next.tbl_phan_cong_ca.unshift({
            ma_phan_cong: generateCompactId(
              'PCT-',
              new Set(next.tbl_phan_cong_ca.map((p) => p.ma_phan_cong)),
              20,
            ),
            ma_nhan_vien: don.ma_nv_thay_ca,
            ma_ca: don.ma_ca_nghi,
            ngay_lam_viec: don.ngay_nghi,
            ma_khu_vuc_truc: defaultArea,
            gio_check_in: null,
            gio_check_out: null,
            trang_thai_ca: 'ChuaTruc',
          });
        }
      }

      persistAndSync(next, 'DECIDE_LEAVE', undefined, prev);
      tingFeedback.playActionImpact().catch(() => {});
      set({
        snapshot: next,
        lastBannerAlert: {
          type: decision === 'DaDuyet' ? 'success' : 'warning',
          text:
            decision === 'DaDuyet'
              ? `Đã PHÊ DUYỆT đơn ${don.ma_don_nghi}${
                  don.ma_nv_thay_ca ? ' và tự động gán người trực thay ca vào lịch!' : '.'
                }`
              : `Đã TỪ CHỐI đơn nghỉ phép ${don.ma_don_nghi}.`,
        },
      });
      return true;
    },

    // =========================================================================
    // MOD-M08: ĐỘC QUYỀN CHỦ — SỔ QUỸ DÒNG TIỀN, NHẬP KHO & TÀI KHOẢN RBAC
    // =========================================================================
    fetchOwnerCashflowReport: async () => {
      const { apiBaseUrl, authToken, snapshot } = get();
      const res = await apiClient.fetchOwnerCashflow(apiBaseUrl, authToken);

      if (!res.ok) {
        if (res.status === 403) {
          tingFeedback.playErrorHaptic().catch(() => {});
        }
        set({
          lastBannerAlert: {
            type: 'error',
            text: `HTTP ${res.status || 403}: ${res.message}`,
          },
        });
        return { ok: false, status: res.status, message: res.message };
      }

      const next = cloneSnapshot(snapshot);
      next.tbl_so_quy_dong_tien = res.data.data.soQuy;
      next.tbl_phieu_nhap_hang = res.data.data.phieuNhap;
      next.tbl_hoa_don = res.data.data.hoaDon;
      set({ snapshot: next, backendConnected: true });
      return { ok: true, status: 200, data: res.data.data };
    },

    createWarehouseImportOrder: (payload) => {
      const role = get().authUser?.role ?? 'GuestQR';
      const roleCheck = verifyRbacPermission(role, 'IMPORT_INVENTORY');
      if (!roleCheck.allowed) {
        tingFeedback.playErrorHaptic().catch(() => {});
        const msg = roleCheck.message || '[CHẶN BẢO MẬT 403 - FR-19] Chỉ Chủ nhà hàng được nhập kho.';
        set({ lastBannerAlert: { type: 'error', text: msg } });
        return { ok: false, message: msg };
      }

      const validation = validateImportOrderInput(payload);
      if (!validation.valid) {
        const firstErr = Object.values(validation.errors)[0] || 'Thông tin phiếu nhập kho chưa hợp lệ.';
        set({ lastBannerAlert: { type: 'error', text: firstErr } });
        return { ok: false, message: firstErr };
      }

      const prev = get().snapshot;
      const next = cloneSnapshot(prev);
      const nl = next.tbl_nguyen_lieu.find((n) => n.ma_nguyen_lieu === payload.ma_nguyen_lieu);
      const ncc = next.tbl_nha_cung_cap.find((c) => c.ma_nha_cung_cap === payload.ma_nha_cung_cap);
      if (!nl || !ncc) {
        const msg = 'Không tìm thấy nguyên liệu hoặc nhà cung cấp trong dữ liệu hệ thống.';
        set({ lastBannerAlert: { type: 'error', text: msg } });
        return { ok: false, message: msg };
      }

      const tongTienHang = validation.totalAmount;
      const tienDaTT = Math.min(tongTienHang, Math.max(0, Math.round(payload.tien_da_thanh_toan)));
      const tienNoLai = Math.max(0, tongTienHang - tienDaTT);
      const nowStr = toSqlTimestamp();
      const maPN = generateCompactId(
        'PN-',
        new Set(next.tbl_phieu_nhap_hang.map((p) => p.ma_phieu_nhap)),
        20,
      );

      next.tbl_phieu_nhap_hang.unshift({
        ma_phieu_nhap: maPN,
        ma_nha_cung_cap: ncc.ma_nha_cung_cap,
        ma_nguoi_nhan: get().authUser?.ma_nhan_vien || 'NV-OWNER',
        ngay_nhap: nowStr,
        tong_tien_hang: tongTienHang,
        tien_da_thanh_toan: tienDaTT,
        tien_no_lai: tienNoLai,
        nguoi_giao_hang: ncc.nguoi_lien_he,
      });

      next.tbl_chi_tiet_phieu_nhap.unshift({
        ma_chi_tiet_nhap: generateCompactId(
          'CTPN-',
          new Set(next.tbl_chi_tiet_phieu_nhap.map((c) => c.ma_chi_tiet_nhap)),
          24,
        ),
        ma_phieu_nhap: maPN,
        ma_nguyen_lieu: nl.ma_nguyen_lieu,
        so_luong_nhap: payload.so_luong_nhap,
        don_gia_nhap: payload.don_gia_nhap,
        thanh_tien: tongTienHang,
        han_su_dung_lo: payload.han_su_dung_lo.trim(),
      });

      // Cộng tồn kho & cập nhật giá vốn bình quân gia quyền
      const oldQty = Number(nl.so_luong_ton_kho);
      const oldPrice = Number(nl.don_gia_nhap_bq);
      const newQty = Number((oldQty + payload.so_luong_nhap).toFixed(3));
      nl.don_gia_nhap_bq =
        newQty > 0
          ? Math.round((oldQty * oldPrice + payload.so_luong_nhap * payload.don_gia_nhap) / newQty)
          : payload.don_gia_nhap;
      nl.so_luong_ton_kho = newQty;
      nl.han_su_dung = payload.han_su_dung_lo.trim();

      ncc.cong_no_hien_tai = Number(ncc.cong_no_hien_tai) + tienNoLai;

      if (tienDaTT > 0) {
        const lastBalance = getLatestCashflowBalance(next.tbl_so_quy_dong_tien, 0);
        const sqIds = new Set(next.tbl_so_quy_dong_tien.map((s) => s.ma_giao_dich_quy));
        next.tbl_so_quy_dong_tien.push({
          ma_giao_dich_quy: generateCompactId('SQN-', sqIds, 24),
          ngay_ghi_so: nowStr,
          loai_thu_chi: 'ChiNhapHang',
          so_tien: tienDaTT,
          hinh_thuc_quy: payload.hinh_thuc_quy,
          ma_chung_tu_goc: maPN,
          so_du_quy_sau_gd: lastBalance - tienDaTT,
          dien_giai: `Chi nhập kho ${payload.so_luong_nhap} ${nl.don_vi_tinh} ${nl.ten_nguyen_lieu} (${ncc.ten_nha_cung_cap})`,
        });
      }

      persistAndSync(next, 'CREATE_IMPORT_ORDER', undefined, prev);
      tingFeedback.playActionImpact().catch(() => {});
      const msg = `Đã lập phiếu nhập ${maPN}: +${payload.so_luong_nhap} ${nl.don_vi_tinh} "${nl.ten_nguyen_lieu}" & ghi ChiNhapHang vào Sổ quỹ!`;
      set({
        snapshot: next,
        lastBannerAlert: { type: 'success', text: msg },
      });
      return { ok: true, message: msg };
    },

    createStaffAccount: async (payload) => {
      const { apiBaseUrl, authToken, authUser } = get();
      if (authUser?.role !== 'Owner') {
        const msg = '[CHẶN BẢO MẬT 403] Chỉ Chủ nhà hàng được phép cấp mới tài khoản nhân viên.';
        tingFeedback.playErrorHaptic().catch(() => {});
        set({ lastBannerAlert: { type: 'error', text: msg } });
        return { ok: false, message: msg };
      }

      const check = validateCreateStaffInput(payload);
      if (!check.valid) {
        const firstMsg = Object.values(check.fieldErrors)[0] || 'Thông tin tài khoản nhân sự chưa hợp lệ.';
        return { ok: false, message: firstMsg, fieldErrors: check.fieldErrors };
      }

      const res = await apiClient.createStaffAccount(apiBaseUrl, authToken, payload);
      if (!res.ok) {
        tingFeedback.playErrorHaptic().catch(() => {});
        return {
          ok: false,
          message: res.message,
          fieldErrors: res.details as StaffAccountFormErrors | undefined,
        };
      }

      await get().refreshStateFromServer(true);
      tingFeedback.playActionImpact().catch(() => {});
      const msg = `Đã cấp mới tài khoản "${res.data.data.account.ten_dang_nhap}" cho ${res.data.data.staff.ho_ten}!`;
      set({ lastBannerAlert: { type: 'success', text: msg } });
      return { ok: true, message: msg, created: res.data.data };
    },

    toggleStaffAccountLock: async (maTaiKhoan) => {
      const { apiBaseUrl, authToken, authUser, snapshot } = get();
      if (authUser?.role !== 'Owner') {
        const msg = '[CHẶN BẢO MẬT 403] Chỉ Chủ nhà hàng được khóa/mở khóa tài khoản nội bộ.';
        tingFeedback.playErrorHaptic().catch(() => {});
        set({ lastBannerAlert: { type: 'error', text: msg } });
        return { ok: false, message: msg };
      }
      if (authUser.ma_tai_khoan === maTaiKhoan) {
        const msg = 'Không thể tự khóa tài khoản Chủ nhà hàng đang đăng nhập.';
        set({ lastBannerAlert: { type: 'warning', text: msg } });
        return { ok: false, message: msg };
      }

      const res = await apiClient.toggleAccountLock(apiBaseUrl, authToken, maTaiKhoan);
      if (!res.ok) {
        tingFeedback.playErrorHaptic().catch(() => {});
        set({ lastBannerAlert: { type: 'error', text: res.message } });
        return { ok: false, message: res.message };
      }

      const next = cloneSnapshot(snapshot);
      const target = next.tbl_tai_khoan.find((tk) => tk.ma_tai_khoan === maTaiKhoan);
      if (target) {
        target.trang_thai_khoa = res.data.data.trang_thai_khoa;
      }

      const locked = res.data.data.trang_thai_khoa;
      const msg = locked
        ? `Đã KHÓA tài khoản ${target?.ten_dang_nhap ?? maTaiKhoan} — chặn đăng nhập ngay lập tức.`
        : `Đã MỞ KHÓA tài khoản ${target?.ten_dang_nhap ?? maTaiKhoan}.`;
      tingFeedback.playActionImpact().catch(() => {});
      set({
        snapshot: next,
        lastBannerAlert: { type: locked ? 'warning' : 'success', text: msg },
      });
      return { ok: true, message: msg };
    },
  };
});
