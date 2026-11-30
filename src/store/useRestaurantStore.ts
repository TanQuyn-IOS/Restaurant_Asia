import { create } from 'zustand';
import { io, Socket } from 'socket.io-client';
import type {
  Ban,
  CaLamViec,
  CashflowType,
  CustomerGroupType,
  DatabaseSnapshot,
  GuestRequestType,
  KhuVuc,
  MonAn,
  NhanVien,
  PaymentMethodType,
  RoleCode,
  TingNotification,
} from '../types/database';
import { INITIAL_DATABASE_SNAPSHOT, createLiveSeedSnapshot } from '../data/seedData';
import { playKitchenTingSound } from '../utils/soundNotifier';
import {
  authenticateStaffFromSnapshot,
  createSaltedPasswordHash,
  validateNewPassword,
  verifyPasswordAgainstHash,
  type AuthSession,
  type AuthUser,
} from '../lib/auth';
import type { DetachTableOutcome } from '../features/floor/tableSplit';
import {
  calculateCompletedOrderBill,
  canCancelOrderItem,
  canReleaseTableWithDeleteButton,
  classifyLeaveThreeState,
  getLocalTodayIso,
  mutateAddArea,
  mutateAddDishToMenu,
  mutateAddTable,
  mutateAdjustInventoryStock,
  mutateAdvanceKdsDishStatus,
  mutateAssignStaffShift,
  mutateCancelOrderItemBeforeCooking,
  mutateCancelReservation,
  mutateCreateAccount,
  mutateCreateReservation,
  mutateCreateWarehouseImportOrder,
  mutateDecideLeaveRequest,
  mutateDeleteArea,
  mutateDeleteReleaseTableSession,
  mutateDeleteTable,
  mutateDetachMergedTable,
  mutateLinkMemberToTableOrder,
  mutateLockBillAndSendToCashier,
  mutateMarkDishServedAtTable,
  mutateOpenTableSession,
  mutatePaySupplierDebt,
  mutateProcessInvoicePayment,
  mutateRecordCashflowEntry,
  mutateResolveGuestQrRequest,
  mutateSendGuestQrSupportRequest,
  mutateSetComboComponents,
  mutateSetDishBom,
  mutateSettleMonthlyPayroll,
  mutateSubmitLeaveRequest,
  mutateSubmitOrderItems,
  mutateToggleDishAvailability,
  mutateToggleShiftCheckInOut,
  mutateTransferOrMergeTable,
  mutateUpdateAccount,
  mutateUpdateArea,
  mutateUpdateDish,
  mutateUpdateTable,
  mutateUpsertCategory,
  mutateUpsertCustomer,
  mutateUpsertShiftDefinition,
  mutateUpsertStaff,
  verifyRbacPermission,
  type ActorContext,
  type CreateReservationInput,
  type MutationResult,
  type UpsertCustomerInput,
} from '../domain';

// Re-export các hàm thuần nghiệp vụ để giữ nguyên 100% tương thích import & unit tests
export {
  calculateCompletedOrderBill,
  canCancelOrderItem,
  canReleaseTableWithDeleteButton,
  verifyRbacPermission,
  classifyLeaveThreeState,
};

// ============================================================================
// ZUSTAND STORE & API-FIRST + SOCKET.IO ROOM REALTIME CLIENT
// ============================================================================

const STORAGE_KEY = 'ac_rms_27_tables_snapshot_v2';
const AUTH_STORAGE_KEY = 'ac_rms_auth_session_v2';
let socketClient: Socket | null = null;
let broadcastChannel: BroadcastChannel | null = null;
let mutationQueue: Promise<unknown> = Promise.resolve();

function enqueueClientMutation<T>(task: () => Promise<T>): Promise<T> {
  const next = mutationQueue.then(task, task);
  mutationQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function loadInitialAuthSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (parsed?.user?.ma_tai_khoan && parsed?.user?.role && parsed?.user?.ten_dang_nhap) {
      return { user: parsed.user, token: parsed.token ?? null };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveAuthSession(session: AuthSession | null) {
  if (typeof window === 'undefined') return;
  try {
    if (session) {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    } else {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota
  }
}

function getStoredAuthToken(): string | null {
  return loadInitialAuthSession()?.token ?? null;
}

function authHeaders(token?: string | null): Record<string, string> {
  const activeToken = token ?? getStoredAuthToken();
  return activeToken ? { Authorization: `Bearer ${activeToken}` } : {};
}

function loadInitialSnapshot(): DatabaseSnapshot {
  if (typeof window === 'undefined') return structuredClone(INITIAL_DATABASE_SNAPSHOT);
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as DatabaseSnapshot;
      if (parsed?.tbl_ban && parsed?.tbl_mon_an && parsed?.tbl_so_quy_dong_tien) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return createLiveSeedSnapshot(getLocalTodayIso());
}

function saveLocalSnapshot(snapshot: DatabaseSnapshot) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota
  }
}

export type ActiveModuleTab =
  | 'MOD-01-TABLES'
  | 'MOD-02-CUSTOMERS'
  | 'MOD-03-MENU'
  | 'MOD-04-WAITSTAFF'
  | 'MOD-05-KDS'
  | 'MOD-06-CASHIER'
  | 'MOD-07-HR'
  | 'MOD-08-OWNER'
  | 'MOD-09-QR'
  | 'MOD-10-RBAC';

export interface ActionOutcome<T = unknown> {
  ok: boolean;
  message?: string;
  error?: string;
  data?: T;
}

interface RestaurantStoreState {
  snapshot: DatabaseSnapshot;
  authUser: AuthUser | null;
  authToken: string | null;
  currentRole: RoleCode;
  activeTab: ActiveModuleTab;
  selectedTableId: string;
  qrLockedTableId: string | null;
  tingNotifications: TingNotification[];
  lastBannerAlert: { type: 'success' | 'warning' | 'error'; text: string } | null;
  backendConnected: boolean;
  backendEngineLabel: string;

  // Auth & RBAC Actions (FR-26)
  loginStaff: (
    username: string,
    password: string,
  ) => Promise<{ ok: boolean; error?: string; user?: AuthUser }>;
  logoutStaff: () => void;
  changeOwnPassword: (
    currentPassword: string,
    newPassword: string,
    confirmPassword: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  toggleAccountLock: (maTaiKhoan: string) => Promise<void>;
  createAccount: (payload: {
    ten_dang_nhap: string;
    mat_khau: string;
    ma_nhan_vien: string;
    ma_vai_tro: string;
  }) => Promise<ActionOutcome>;
  updateAccount: (
    maTaiKhoan: string,
    payload: { ma_vai_tro?: string; trang_thai_khoa?: boolean; new_password?: string },
  ) => Promise<ActionOutcome>;
  linkMemberToTableOrder: (maBan: string, maKhachHang: string) => Promise<boolean>;

  // System & Realtime
  initRealtimeSync: () => Promise<void>;
  setRole: (role: RoleCode) => void;
  setActiveTab: (tab: ActiveModuleTab) => void;
  setSelectedTableId: (maBan: string) => void;
  enterIsolatedQrMode: (maBan: string) => void;
  exitIsolatedQrMode: () => void;
  clearAlert: () => void;
  dismissTingNotification: (id: string) => void;
  resetAllDataToSeed: () => Promise<void>;

  // MOD-01: Quản lý Bàn, Khu vực & Đặt bàn
  addArea: (area: Omit<KhuVuc, 'trang_thai'>) => Promise<ActionOutcome>;
  updateArea: (
    maKhuVuc: string,
    payload: Partial<Pick<KhuVuc, 'ten_khu_vuc' | 'suc_chua_toi_da' | 'mo_ta' | 'trang_thai'>>,
  ) => Promise<ActionOutcome>;
  deleteArea: (maKhuVuc: string) => Promise<ActionOutcome>;
  addTable: (table: Omit<Ban, 'ma_qr_code' | 'ma_ban_chinh' | 'trang_thai_ban'>) => Promise<ActionOutcome>;
  updateTable: (
    maBan: string,
    payload: Partial<Pick<Ban, 'ten_ban' | 'ma_khu_vuc' | 'loai_ban' | 'so_ghe'>>,
  ) => Promise<ActionOutcome>;
  deleteTable: (maBan: string) => Promise<ActionOutcome>;
  createReservation: (payload: CreateReservationInput) => Promise<ActionOutcome>;
  cancelReservation: (maPhieuDat: string, refundDeposit?: boolean) => Promise<ActionOutcome>;
  openTableSession: (payload: {
    ma_ban: string;
    loai_khach: CustomerGroupType;
    ma_khach_hang?: string | null;
    ma_phieu_dat?: string | null;
    ghep_ban_phu_ids?: string[];
  }) => Promise<ActionOutcome>;
  transferOrMergeTable: (
    maBanNguon: string,
    maBanDich: string,
    mode: 'transfer' | 'merge',
  ) => Promise<ActionOutcome>;
  detachMergedTable: (childTableId: string) => Promise<DetachTableOutcome>;
  deleteReleaseTableSession: (maBan: string) => Promise<ActionOutcome>;

  // MOD-02: Khách hàng & VAT
  upsertCustomer: (payload: UpsertCustomerInput) => Promise<ActionOutcome>;

  // MOD-03: Quản lý Thực đơn Châu Á, BOM & Combo
  upsertCategory: (payload: {
    ma_danh_muc?: string;
    ten_danh_muc: string;
    truong_phai_am_thuc: 'VietNam' | 'TrungHoa' | 'NhatBan' | 'HanQuoc' | 'ThaiLan';
    thu_tu_hien_thi?: number;
    trang_thai?: 'HoatDong' | 'TamNgung';
  }) => Promise<ActionOutcome>;
  toggleDishAvailability: (maMonAn: string, nextState: MonAn['trang_thai_mon']) => Promise<ActionOutcome>;
  addDishToMenu: (dish: Omit<MonAn, 'ma_mon_an'>) => Promise<ActionOutcome>;
  updateDish: (
    maMonAn: string,
    payload: Partial<
      Pick<
        MonAn,
        | 'ten_mon_an'
        | 'ma_danh_muc'
        | 'don_gia'
        | 'hinh_anh_url'
        | 'mo_ta'
        | 'muc_do_cay'
        | 'thoi_gian_nau_tb'
        | 'trang_thai_mon'
        | 'is_combo'
      >
    >,
  ) => Promise<ActionOutcome>;
  setDishBom: (
    maMonAn: string,
    items: { ma_nguyen_lieu: string; dinh_luong_tieu_hao: number; ty_le_hao_hut: number }[],
  ) => Promise<ActionOutcome>;
  setComboComponents: (
    maCombo: string,
    components: { ma_mon_thanh_phan: string; so_luong_mon: number; ghi_chu_combo?: string | null }[],
  ) => Promise<ActionOutcome>;

  // MOD-04 & MOD-09: Gọi món, Hủy món, Nhận món & Chốt Bill
  submitOrderItems: (payload: {
    ma_ban: string;
    nguon_goi: 'Waitstaff' | 'MobileQR';
    items: {
      ma_mon_an: string;
      so_luong: number;
      muc_do_cay_yc: 0 | 1 | 2 | 3;
      ghi_chu_mon: string;
    }[];
  }) => Promise<ActionOutcome>;
  cancelOrderItemBeforeCooking: (maChiTietOrder: string) => Promise<ActionOutcome>;
  markDishServedAtTable: (maChiTietOrder: string) => Promise<ActionOutcome>;
  lockBillAndSendToCashier: (maBan: string) => Promise<ActionOutcome>;

  // MOD-05: Bếp KDS Realtime
  advanceKdsDishStatus: (
    maChiTietOrder: string,
    nextStatus: 'DangCheBien' | 'HoanThanh',
  ) => Promise<ActionOutcome>;

  // MOD-06: Thu ngân Read-Only & Thanh toán
  attemptIllegalCashierModification: () => Promise<void>;
  processReadOnlyInvoicePayment: (payload: {
    ma_hoa_don: string;
    phuong_thuc: PaymentMethodType;
    so_tien_nhan: number;
    xuat_vat: boolean;
    ma_so_thue_vat?: string;
    ten_cong_ty_vat?: string;
    diem_su_dung?: number;
  }) => Promise<ActionOutcome>;

  // MOD-07: Nhân sự, Ca kíp, Nghỉ phép & Bảng lương
  upsertStaff: (payload: {
    ma_nhan_vien?: string;
    ho_ten: string;
    so_dien_thoai: string;
    cccd: string;
    ngay_sinh: string;
    chuc_vu: NhanVien['chuc_vu'];
    luong_co_ban_ca: number;
    trang_thai_lam_viec?: NhanVien['trang_thai_lam_viec'];
  }) => Promise<ActionOutcome>;
  upsertShiftDefinition: (payload: CaLamViec) => Promise<ActionOutcome>;
  assignStaffShift: (payload: {
    ma_nhan_vien: string;
    ma_ca: string;
    ngay_lam_viec: string;
    ma_khu_vuc_truc: string;
  }) => Promise<ActionOutcome>;
  submitLeaveRequest: (payload: {
    ma_nhan_vien: string;
    ngay_nghi: string;
    ma_ca_nghi: string;
    ly_do: string;
    ma_nv_thay_ca?: string | null;
  }) => Promise<ActionOutcome<{ ma_don_nghi: string }>>;
  approveOrRejectLeave: (maDonNghi: string, decision: 'DaDuyet' | 'TuChoi') => Promise<ActionOutcome>;
  toggleShiftCheckInOut: (maPhanCong: string) => Promise<ActionOutcome>;
  settleMonthlyPayroll: (
    thangNam: string,
    hinhThucQuy?: 'TienMat' | 'TaiKhoanNganHang',
  ) => Promise<ActionOutcome>;

  // MOD-08: Sổ quỹ, Kho & Nhà cung cấp (Độc quyền Chủ)
  createWarehouseImportOrder: (payload: {
    ma_nha_cung_cap: string;
    ma_nguyen_lieu: string;
    so_luong_nhap: number;
    don_gia_nhap: number;
    han_su_dung_lo: string;
    tien_da_thanh_toan: number;
    hinh_thuc_quy: 'TienMat' | 'TaiKhoanNganHang';
  }) => Promise<ActionOutcome>;
  paySupplierDebt: (payload: {
    ma_nha_cung_cap: string;
    so_tien_tra: number;
    hinh_thuc_quy: 'TienMat' | 'TaiKhoanNganHang';
    ghi_chu?: string;
  }) => Promise<ActionOutcome>;
  adjustInventoryStock: (payload: {
    ma_nguyen_lieu: string;
    so_luong_moi: number;
    ly_do: string;
  }) => Promise<ActionOutcome>;
  recordCashflowEntry: (payload: {
    loai_thu_chi: CashflowType;
    so_tien: number;
    hinh_thuc_quy: 'TienMat' | 'TaiKhoanNganHang';
    ma_chung_tu_goc?: string | null;
    dien_giai: string;
  }) => Promise<ActionOutcome>;

  // MOD-09: Yêu cầu hỗ trợ từ Mobile QR
  sendGuestQrSupportRequest: (
    maBan: string,
    loaiYeuCau: GuestRequestType,
    ghiChu?: string,
  ) => Promise<ActionOutcome>;
  resolveGuestQrRequest: (maYeuCau: string) => Promise<ActionOutcome>;
}

const INITIAL_AUTH = loadInitialAuthSession();

export const useRestaurantStore = create<RestaurantStoreState>((set, get) => {
  function currentActor(forceGuestQr = false): ActorContext {
    if (forceGuestQr) return { role: 'GuestQR' };
    const { authUser, currentRole } = get();
    if (authUser) {
      return {
        role: authUser.role,
        ma_nhan_vien: authUser.ma_nhan_vien,
        ma_tai_khoan: authUser.ma_tai_khoan,
        ten_dang_nhap: authUser.ten_dang_nhap,
      };
    }
    return { role: currentRole };
  }

  function applySuccessToStore<T>(
    nextSnapshot: DatabaseSnapshot,
    actionType: string,
    message: string,
    tingAlert?: TingNotification | null,
    bannerType: 'success' | 'warning' = 'success',
    data?: T,
  ): ActionOutcome<T> {
    if (!get().backendConnected) {
      saveLocalSnapshot(nextSnapshot);
    }
    if (broadcastChannel && !get().backendConnected) {
      broadcastChannel.postMessage({ snapshot: nextSnapshot, actionType, tingAlert: tingAlert ?? undefined });
    }
    if (tingAlert) {
      playKitchenTingSound();
      set((state) => ({
        snapshot: nextSnapshot,
        tingNotifications: [tingAlert, ...state.tingNotifications],
        lastBannerAlert: { type: bannerType, text: message },
      }));
    } else {
      set({
        snapshot: nextSnapshot,
        lastBannerAlert: { type: bannerType, text: message },
      });
    }
    return { ok: true, message, data };
  }

  async function runApiOrLocal<T>(
    endpoint: string,
    method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    body: unknown | undefined,
    localFallback: (current: DatabaseSnapshot, actor: ActorContext) => MutationResult<T>,
    options: {
      forceGuestQr?: boolean;
      bannerType?: 'success' | 'warning';
      onSuccess?: (resultData: T | undefined, snapshot: DatabaseSnapshot) => void;
    } = {},
  ): Promise<ActionOutcome<T>> {
    return enqueueClientMutation(async () => {
      const token = get().authToken;
      if (typeof window !== 'undefined') {
        try {
          const res = await fetch(endpoint, {
            method,
            headers: {
              ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
              ...authHeaders(token),
            },
            body: body !== undefined ? JSON.stringify(body) : undefined,
          });

          const contentType = res.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const json = (await res.json()) as {
              data?: {
                snapshot: DatabaseSnapshot;
                message: string;
                actionType: string;
                tingAlert?: TingNotification | null;
                resultData?: T;
              };
              error?: { message?: string };
            };

            if (res.ok && json.data?.snapshot) {
              set({ backendConnected: true });
              const out = applySuccessToStore<T>(
                json.data.snapshot,
                json.data.actionType,
                json.data.message,
                json.data.tingAlert,
                options.bannerType,
                json.data.resultData,
              );
              options.onSuccess?.(json.data.resultData, json.data.snapshot);
              return out;
            }

            if (res.status >= 400 && res.status < 500) {
              const errMsg = json.error?.message || 'Thao tác không hợp lệ.';
              set({ lastBannerAlert: { type: 'error', text: errMsg } });
              return { ok: false, error: errMsg };
            }
          }
        } catch {
          // Server không chạy riêng — fallback chạy cùng domain engine cục bộ
        }
      }

      const actor = currentActor(options.forceGuestQr);
      const localRes = localFallback(get().snapshot, actor);
      if (!localRes.ok) {
        set({ lastBannerAlert: { type: 'error', text: localRes.message } });
        return { ok: false, error: localRes.message };
      }

      const out = applySuccessToStore<T>(
        localRes.snapshot,
        localRes.actionType,
        localRes.message,
        localRes.tingAlert,
        options.bannerType,
        localRes.data,
      );
      options.onSuccess?.(localRes.data, localRes.snapshot);
      return out;
    });
  }

  return {
    snapshot: loadInitialSnapshot(),
    authUser: INITIAL_AUTH?.user ?? null,
    authToken: INITIAL_AUTH?.token ?? null,
    currentRole: INITIAL_AUTH?.user.role ?? 'Waitstaff',
    activeTab: 'MOD-01-TABLES',
    selectedTableId: 'B-101',
    qrLockedTableId: null,
    tingNotifications: [
      {
        id: 'TING-INIT-1',
        ma_ban: 'VIP-01',
        ten_ban: 'Phòng VIP 01 (Hoàng Kim)',
        ten_mon_an: 'Thuyền Sashimi Cá Hồi & Cá Ngừ Đại Dương',
        thoi_gian: '17:44:00',
        da_doc: false,
      },
    ],
    lastBannerAlert: null,
    backendConnected: false,
    backendEngineLabel: 'Hybrid 3NF Local Engine (27 Tables)',

    initRealtimeSync: async () => {
      if (typeof window === 'undefined') return;

      if ('BroadcastChannel' in window && !broadcastChannel) {
        broadcastChannel = new BroadcastChannel('ac_rms_realtime_bus');
        broadcastChannel.onmessage = (event) => {
          if (get().backendConnected) return; // Khi có Server Socket.io, server là nguồn sự thật duy nhất
          const { snapshot, tingAlert } = event.data || {};
          if (snapshot?.tbl_ban) {
            if (tingAlert) {
              playKitchenTingSound();
              set((state) => ({
                snapshot,
                tingNotifications: [tingAlert, ...state.tingNotifications],
                lastBannerAlert: {
                  type: 'success',
                  text: `🔔 TING! Bếp vừa hoàn thành món "${tingAlert.ten_mon_an}" cho ${tingAlert.ten_ban}!`,
                },
              }));
            } else {
              set({ snapshot });
            }
          }
        };
      }

      try {
        const token = get().authToken;
        const res = await fetch('/api/v1/state', {
          headers: authHeaders(token),
        });
        if (res.ok) {
          const json = await res.json();
          if (json?.data?.tbl_ban) {
            set({
              snapshot: json.data,
              backendConnected: true,
              backendEngineLabel: json.meta?.dbStatus?.engine || 'MySQL 8.0 Server',
            });
          }
        }
      } catch {
        // Offline client-only fallback
      }

      if (!socketClient) {
        socketClient = io({
          path: '/socket.io',
          auth: { token: get().authToken },
          transports: ['websocket', 'polling'],
          reconnectionAttempts: 5,
        });

        socketClient.on('connect', () => {
          set({ backendConnected: true });
          socketClient?.emit('auth:refresh', { token: get().authToken });
        });

        socketClient.on(
          'acrms:state_updated',
          (payload: { snapshot: DatabaseSnapshot; tingAlert?: TingNotification | null }) => {
            if (!payload?.snapshot?.tbl_ban) return;
            if (payload.tingAlert) {
              const alert = payload.tingAlert;
              playKitchenTingSound();
              set((state) => ({
                snapshot: payload.snapshot,
                tingNotifications: state.tingNotifications.some((n) => n.id === alert.id)
                  ? state.tingNotifications
                  : [alert, ...state.tingNotifications],
                lastBannerAlert: {
                  type: 'success',
                  text: `🔔 TING! Bếp vừa hoàn thành món "${alert.ten_mon_an}" cho ${alert.ten_ban}!`,
                },
              }));
            } else {
              set({ snapshot: payload.snapshot });
            }
          },
        );
      } else {
        socketClient.emit('auth:refresh', { token: get().authToken });
      }
    },

    setRole: (role) => {
      // Chỉ giữ tương thích cho test / chuyển sang chế độ QR cô lập; không cho leo thang khi đang đăng nhập khác quyền
      if (get().authUser && role !== 'GuestQR' && get().authUser?.role !== role) {
        return;
      }
      const currentTab = get().activeTab;
      let nextTab: ActiveModuleTab = currentTab;
      if (role === 'Manager' && currentTab === 'MOD-08-OWNER') nextTab = 'MOD-01-TABLES';
      else if (role === 'Waitstaff') nextTab = 'MOD-01-TABLES';
      else if (role === 'Kitchen') nextTab = 'MOD-05-KDS';
      else if (role === 'Cashier') nextTab = 'MOD-06-CASHIER';
      else if (role === 'HR') nextTab = 'MOD-07-HR';
      else if (role === 'GuestQR') nextTab = 'MOD-09-QR';

      set({
        currentRole: role,
        activeTab: nextTab,
        qrLockedTableId: role === 'GuestQR' ? get().selectedTableId : null,
      });
    },

    setActiveTab: (tab) => {
      const role = get().currentRole;
      if (tab === 'MOD-08-OWNER' && role !== 'Owner') {
        set({
          lastBannerAlert: {
            type: 'error',
            text: `[CHẶN BẢO MẬT 403 - FR-19] Tài khoản '${role}' bị ẨN HOÀN TOÀN Doanh thu, Sổ quỹ dòng tiền, Lãi/Lỗ và Giá vốn nhập kho! Chỉ Chủ nhà hàng (Owner) được phép truy cập.`,
          },
        });
        return;
      }
      set({ activeTab: tab });
    },

    setSelectedTableId: (maBan) => {
      if (get().qrLockedTableId && get().qrLockedTableId !== maBan) {
        set({
          lastBannerAlert: {
            type: 'error',
            text: '[KHÓA CỨNG BÀN QR - FR-25] Giao diện khách hàng quét mã QR đã khóa cố định theo bàn, không được phép tự đổi sang bàn khác!',
          },
        });
        return;
      }
      set({ selectedTableId: maBan });
    },

    enterIsolatedQrMode: (maBan) => {
      set({
        currentRole: 'GuestQR',
        activeTab: 'MOD-09-QR',
        selectedTableId: maBan,
        qrLockedTableId: maBan,
      });
    },

    exitIsolatedQrMode: () => {
      set({
        currentRole: get().authUser?.role ?? 'Waitstaff',
        activeTab: 'MOD-01-TABLES',
        qrLockedTableId: null,
      });
    },

    clearAlert: () => set({ lastBannerAlert: null }),

    dismissTingNotification: (id) =>
      set((state) => ({
        tingNotifications: state.tingNotifications.map((n) =>
          n.id === id ? { ...n, da_doc: true } : n,
        ),
      })),

    // ── Auth & Accounts ──
    loginStaff: async (username, password) => {
      try {
        const res = await fetch('/api/v1/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });

        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const json = (await res.json()) as {
            data?: { token: string; user: AuthUser };
            error?: { message?: string };
          };
          if (res.ok && json.data?.user) {
            const { token, user } = json.data;
            saveAuthSession({ user, token });
            set({
              authUser: user,
              authToken: token,
              currentRole: user.role,
              backendConnected: true,
              lastBannerAlert: {
                type: 'success',
                text: `Xin chào ${user.ho_ten} — đã đăng nhập thành công!`,
              },
            });
            await get().initRealtimeSync();
            return { ok: true, user };
          }
          if (res.status >= 400 && res.status < 500) {
            return { ok: false, error: json.error?.message || 'Đăng nhập không thành công.' };
          }
        }
      } catch {
        // Fallback cục bộ khi chạy riêng vite dev client
      }

      const localResult = authenticateStaffFromSnapshot(get().snapshot, username, password);
      if (!localResult.ok) return { ok: false, error: localResult.message };

      saveAuthSession({ user: localResult.user, token: null });
      set({
        authUser: localResult.user,
        authToken: null,
        currentRole: localResult.user.role,
        lastBannerAlert: {
          type: 'success',
          text: `Xin chào ${localResult.user.ho_ten} — đã đăng nhập thành công!`,
        },
      });
      return { ok: true, user: localResult.user };
    },

    logoutStaff: () => {
      saveAuthSession(null);
      socketClient?.emit('auth:refresh', { token: null });
      set({
        authUser: null,
        authToken: null,
        currentRole: 'Waitstaff',
        lastBannerAlert: {
          type: 'success',
          text: 'Đã đăng xuất khỏi phiên làm việc an toàn.',
        },
      });
    },

    changeOwnPassword: async (currentPassword, newPassword, confirmPassword) => {
      const authUser = get().authUser;
      if (!authUser) return { ok: false, error: 'Bạn chưa đăng nhập.' };

      const validationErr = validateNewPassword(currentPassword, newPassword, confirmPassword);
      if (validationErr) return { ok: false, error: validationErr };

      const token = get().authToken;
      if (token) {
        try {
          const res = await fetch('/api/v1/auth/change-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
            body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
          });
          const contentType = res.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const json = (await res.json()) as { status?: string; error?: { message?: string } };
            if (!res.ok) {
              return { ok: false, error: json.error?.message || 'Không thể đổi mật khẩu.' };
            }
            set({
              lastBannerAlert: { type: 'success', text: 'Đã cập nhật mật khẩu mới thành công!' },
            });
            return { ok: true };
          }
        } catch {
          // fallback local
        }
      }

      const next = structuredClone(get().snapshot);
      const acc = next.tbl_tai_khoan.find((tk) => tk.ma_tai_khoan === authUser.ma_tai_khoan);
      if (!acc) return { ok: false, error: 'Không tìm thấy tài khoản.' };
      if (!verifyPasswordAgainstHash(currentPassword, acc.mat_khau_hash)) {
        return { ok: false, error: 'Mật khẩu hiện tại không đúng.' };
      }

      acc.mat_khau_hash = createSaltedPasswordHash(newPassword);
      saveLocalSnapshot(next);
      set({
        snapshot: next,
        lastBannerAlert: { type: 'success', text: 'Đã cập nhật mật khẩu mới thành công!' },
      });
      return { ok: true };
    },

    toggleAccountLock: async (maTaiKhoan) => {
      const target = get().snapshot.tbl_tai_khoan.find((t) => t.ma_tai_khoan === maTaiKhoan);
      const nextLock = target ? !target.trang_thai_khoa : true;
      await runApiOrLocal(
        `/api/v1/accounts/${encodeURIComponent(maTaiKhoan)}/toggle-lock`,
        'POST',
        {},
        (s, actor) => mutateUpdateAccount(s, actor, maTaiKhoan, { trang_thai_khoa: nextLock }),
        { bannerType: nextLock ? 'warning' : 'success' },
      );
    },

    createAccount: (payload) =>
      runApiOrLocal('/api/v1/accounts', 'POST', payload, (s, actor) =>
        mutateCreateAccount(s, actor, payload),
      ),

    updateAccount: (maTaiKhoan, payload) =>
      runApiOrLocal(
        `/api/v1/accounts/${encodeURIComponent(maTaiKhoan)}`,
        'PATCH',
        payload,
        (s, actor) => mutateUpdateAccount(s, actor, maTaiKhoan, payload),
      ),

    linkMemberToTableOrder: async (maBan, maKhachHang) => {
      const res = await runApiOrLocal(
        `/api/v1/orders/${encodeURIComponent(maBan)}/link-member`,
        'POST',
        { ma_khach_hang: maKhachHang },
        (s, actor) => mutateLinkMemberToTableOrder(s, actor, maBan, maKhachHang),
        { forceGuestQr: !get().authUser },
      );
      return res.ok;
    },

    resetAllDataToSeed: async () => {
      if (typeof window !== 'undefined') {
        try {
          const res = await fetch('/api/v1/reset', {
            method: 'POST',
            headers: authHeaders(get().authToken),
          });
          if (res.ok) {
            const json = (await res.json()) as { data?: DatabaseSnapshot };
            if (json.data) {
              set({
                snapshot: json.data,
                lastBannerAlert: {
                  type: 'success',
                  text: 'Đã khôi phục toàn bộ 27 bảng CSDL 3NF về dữ liệu mẫu ban đầu!',
                },
              });
              return;
            }
          } else if (res.status === 401 || res.status === 403) {
            const json = (await res.json()) as { error?: { message?: string } };
            set({
              lastBannerAlert: {
                type: 'error',
                text: json.error?.message || 'Chỉ Chủ nhà hàng được phép khôi phục dữ liệu mẫu.',
              },
            });
            return;
          }
        } catch {
          // offline fallback
        }
      }
      const fresh = createLiveSeedSnapshot(getLocalTodayIso());
      saveLocalSnapshot(fresh);
      set({
        snapshot: fresh,
        lastBannerAlert: {
          type: 'success',
          text: 'Đã khôi phục toàn bộ 27 bảng CSDL 3NF về dữ liệu mẫu ban đầu!',
        },
      });
    },

    // ── MOD-01 ──
    addArea: (area) =>
      runApiOrLocal('/api/v1/areas', 'POST', area, (s, actor) => mutateAddArea(s, actor, area)),

    updateArea: (maKhuVuc, payload) =>
      runApiOrLocal(
        `/api/v1/areas/${encodeURIComponent(maKhuVuc)}`,
        'PATCH',
        payload,
        (s, actor) => mutateUpdateArea(s, actor, maKhuVuc, payload),
      ),

    deleteArea: (maKhuVuc) =>
      runApiOrLocal(
        `/api/v1/areas/${encodeURIComponent(maKhuVuc)}`,
        'DELETE',
        undefined,
        (s, actor) => mutateDeleteArea(s, actor, maKhuVuc),
      ),

    addTable: (table) =>
      runApiOrLocal('/api/v1/tables', 'POST', table, (s, actor) => mutateAddTable(s, actor, table)),

    updateTable: (maBan, payload) =>
      runApiOrLocal(`/api/v1/tables/${encodeURIComponent(maBan)}`, 'PATCH', payload, (s, actor) =>
        mutateUpdateTable(s, actor, maBan, payload),
      ),

    deleteTable: (maBan) =>
      runApiOrLocal(`/api/v1/tables/${encodeURIComponent(maBan)}`, 'DELETE', undefined, (s, actor) =>
        mutateDeleteTable(s, actor, maBan),
      ),

    createReservation: (payload) =>
      runApiOrLocal('/api/v1/reservations', 'POST', payload, (s, actor) =>
        mutateCreateReservation(s, actor, payload),
      ),

    cancelReservation: (maPhieuDat, refundDeposit = false) =>
      runApiOrLocal(
        `/api/v1/reservations/${encodeURIComponent(maPhieuDat)}/cancel`,
        'POST',
        { refundDeposit },
        (s, actor) => mutateCancelReservation(s, actor, maPhieuDat, { refundDeposit }),
        { bannerType: 'warning' },
      ),

    openTableSession: (payload) =>
      runApiOrLocal(
        `/api/v1/tables/${encodeURIComponent(payload.ma_ban)}/open`,
        'POST',
        payload,
        (s, actor) => mutateOpenTableSession(s, actor, payload),
        {
          onSuccess: () => {
            set({ selectedTableId: payload.ma_ban });
          },
        },
      ),

    transferOrMergeTable: (maBanNguon, maBanDich, mode) =>
      runApiOrLocal<{ selectedTableId: string }>(
        '/api/v1/tables/transfer-or-merge',
        'POST',
        { maBanNguon, maBanDich, mode },
        (s, actor) => mutateTransferOrMergeTable(s, actor, maBanNguon, maBanDich, mode),
        {
          onSuccess: (data) => {
            if (data?.selectedTableId) set({ selectedTableId: data.selectedTableId });
          },
        },
      ),

    detachMergedTable: async (childTableId) => {
      const res = await runApiOrLocal<{ selectedTableId: string; newOrderId: string | null }>(
        `/api/v1/tables/${encodeURIComponent(childTableId)}/detach`,
        'POST',
        {},
        (s, actor) => mutateDetachMergedTable(s, actor, childTableId),
        {
          onSuccess: (data) => {
            if (data?.selectedTableId) set({ selectedTableId: data.selectedTableId });
          },
        },
      );
      if (!res.ok) {
        return { ok: false, reason: res.error || 'Không thể tách bàn.' };
      }
      return {
        ok: true,
        kind: res.data?.newOrderId ? 'restored_with_items' : 'returned_empty',
        snapshot: get().snapshot,
        masterTableId: res.data?.selectedTableId || '',
        detachedTableId: childTableId,
        newOrderId: res.data?.newOrderId ?? null,
        restoredItemCount: 0,
        restoredUnitsCount: 0,
        message: res.message || 'Đã tách bàn thành công!',
      };
    },

    deleteReleaseTableSession: (maBan) =>
      runApiOrLocal(
        `/api/v1/tables/${encodeURIComponent(maBan)}/delete-session`,
        'POST',
        {},
        (s, actor) => mutateDeleteReleaseTableSession(s, actor, maBan),
      ),

    // ── MOD-02 ──
    upsertCustomer: (payload) =>
      runApiOrLocal(
        payload.ma_khach_hang
          ? `/api/v1/customers/${encodeURIComponent(payload.ma_khach_hang)}`
          : '/api/v1/customers',
        payload.ma_khach_hang ? 'PATCH' : 'POST',
        payload,
        (s, actor) => mutateUpsertCustomer(s, actor, payload),
      ),

    // ── MOD-03 ──
    upsertCategory: (payload) =>
      runApiOrLocal(
        payload.ma_danh_muc
          ? `/api/v1/categories/${encodeURIComponent(payload.ma_danh_muc)}`
          : '/api/v1/categories',
        payload.ma_danh_muc ? 'PATCH' : 'POST',
        payload,
        (s, actor) => mutateUpsertCategory(s, actor, payload),
      ),

    toggleDishAvailability: (maMonAn, nextState) =>
      runApiOrLocal(
        `/api/v1/menu/dishes/${encodeURIComponent(maMonAn)}/availability`,
        'PATCH',
        { trang_thai_mon: nextState },
        (s, actor) => mutateToggleDishAvailability(s, actor, maMonAn, nextState),
        { bannerType: nextState === 'ConMon' ? 'success' : 'warning' },
      ),

    addDishToMenu: (dish) =>
      runApiOrLocal('/api/v1/menu/dishes', 'POST', dish, (s, actor) =>
        mutateAddDishToMenu(s, actor, dish),
      ),

    updateDish: (maMonAn, payload) =>
      runApiOrLocal(
        `/api/v1/menu/dishes/${encodeURIComponent(maMonAn)}`,
        'PATCH',
        payload,
        (s, actor) => mutateUpdateDish(s, actor, maMonAn, payload),
      ),

    setDishBom: (maMonAn, items) =>
      runApiOrLocal(
        `/api/v1/menu/dishes/${encodeURIComponent(maMonAn)}/bom`,
        'PUT',
        { items },
        (s, actor) => mutateSetDishBom(s, actor, maMonAn, items),
      ),

    setComboComponents: (maCombo, components) =>
      runApiOrLocal(
        `/api/v1/menu/combos/${encodeURIComponent(maCombo)}/items`,
        'PUT',
        { components },
        (s, actor) => mutateSetComboComponents(s, actor, maCombo, components),
      ),

    // ── MOD-04 & MOD-09 ──
    submitOrderItems: (payload) =>
      runApiOrLocal(
        `/api/v1/orders/${encodeURIComponent(payload.ma_ban)}/items`,
        'POST',
        payload,
        (s, actor) => mutateSubmitOrderItems(s, actor, payload),
        { forceGuestQr: payload.nguon_goi === 'MobileQR' && !get().authUser },
      ),

    cancelOrderItemBeforeCooking: (maChiTietOrder) =>
      runApiOrLocal(
        `/api/v1/orders/items/${encodeURIComponent(maChiTietOrder)}`,
        'DELETE',
        undefined,
        (s, actor) => mutateCancelOrderItemBeforeCooking(s, actor, maChiTietOrder),
        { bannerType: 'warning' },
      ),

    markDishServedAtTable: (maChiTietOrder) =>
      runApiOrLocal(
        `/api/v1/orders/items/${encodeURIComponent(maChiTietOrder)}/served`,
        'PATCH',
        {},
        (s, actor) => mutateMarkDishServedAtTable(s, actor, maChiTietOrder),
      ),

    lockBillAndSendToCashier: (maBan) =>
      runApiOrLocal(
        `/api/v1/orders/${encodeURIComponent(maBan)}/lock-bill`,
        'POST',
        {},
        (s, actor) => mutateLockBillAndSendToCashier(s, actor, maBan),
      ),

    // ── MOD-05 ──
    advanceKdsDishStatus: (maChiTietOrder, nextStatus) =>
      runApiOrLocal(
        `/api/v1/kds/items/${encodeURIComponent(maChiTietOrder)}/status`,
        'PATCH',
        { nextStatus },
        (s, actor) => mutateAdvanceKdsDishStatus(s, actor, maChiTietOrder, nextStatus),
        { bannerType: nextStatus === 'DangCheBien' ? 'warning' : 'success' },
      ),

    // ── MOD-06 ──
    attemptIllegalCashierModification: async () => {
      if (typeof window !== 'undefined' && get().authToken) {
        try {
          const res = await fetch('/api/v1/orders/ORD-READONLY/modify-items', {
            method: 'POST',
            headers: authHeaders(get().authToken),
          });
          if (res.status === 403) {
            const json = (await res.json()) as { error?: { message?: string } };
            set({
              lastBannerAlert: {
                type: 'error',
                text: json.error?.message || 'Khóa cứng quyền sửa món tại quầy Thu ngân (HTTP 403)!',
              },
            });
            return;
          }
        } catch {
          // fallback local
        }
      }
      const check = verifyRbacPermission('Cashier', 'MODIFY_INVOICE_ITEMS');
      set({
        lastBannerAlert: {
          type: 'error',
          text: check.message || 'Khóa cứng quyền sửa món tại quầy Thu ngân!',
        },
      });
    },

    processReadOnlyInvoicePayment: (payload) =>
      runApiOrLocal(
        `/api/v1/invoices/${encodeURIComponent(payload.ma_hoa_don)}/pay`,
        'POST',
        payload,
        (s, actor) => mutateProcessInvoicePayment(s, actor, payload),
      ),

    // ── MOD-07 ──
    upsertStaff: (payload) =>
      runApiOrLocal(
        payload.ma_nhan_vien
          ? `/api/v1/hr/staff/${encodeURIComponent(payload.ma_nhan_vien)}`
          : '/api/v1/hr/staff',
        payload.ma_nhan_vien ? 'PATCH' : 'POST',
        payload,
        (s, actor) => mutateUpsertStaff(s, actor, payload),
      ),

    upsertShiftDefinition: (payload) =>
      runApiOrLocal(
        '/api/v1/hr/shift-definitions',
        'POST',
        payload,
        (s, actor) => mutateUpsertShiftDefinition(s, actor, payload),
      ),

    assignStaffShift: (payload) =>
      runApiOrLocal('/api/v1/hr/shifts', 'POST', payload, (s, actor) =>
        mutateAssignStaffShift(s, actor, payload),
      ),

    submitLeaveRequest: (payload) =>
      runApiOrLocal<{ ma_don_nghi: string }>('/api/v1/hr/leaves', 'POST', payload, (s, actor) =>
        mutateSubmitLeaveRequest(s, actor, payload),
      ),

    approveOrRejectLeave: (maDonNghi, decision) =>
      runApiOrLocal(
        `/api/v1/hr/leaves/${encodeURIComponent(maDonNghi)}/decide`,
        'PATCH',
        { decision },
        (s, actor) => mutateDecideLeaveRequest(s, actor, maDonNghi, decision),
        { bannerType: decision === 'DaDuyet' ? 'success' : 'warning' },
      ),

    toggleShiftCheckInOut: (maPhanCong) =>
      runApiOrLocal(
        `/api/v1/hr/shifts/${encodeURIComponent(maPhanCong)}/check-in-out`,
        'POST',
        {},
        (s, actor) => mutateToggleShiftCheckInOut(s, actor, maPhanCong),
      ),

    settleMonthlyPayroll: (thangNam, hinhThucQuy = 'TaiKhoanNganHang') =>
      runApiOrLocal(
        '/api/v1/hr/payroll/settle',
        'POST',
        { thang_nam: thangNam, hinh_thuc_quy: hinhThucQuy },
        (s, actor) =>
          mutateSettleMonthlyPayroll(s, actor, { thang_nam: thangNam, hinh_thuc_quy: hinhThucQuy }),
      ),

    // ── MOD-08 ──
    createWarehouseImportOrder: (payload) =>
      runApiOrLocal('/api/v1/owner/imports', 'POST', payload, (s, actor) =>
        mutateCreateWarehouseImportOrder(s, actor, payload),
      ),

    paySupplierDebt: (payload) =>
      runApiOrLocal(
        `/api/v1/owner/suppliers/${encodeURIComponent(payload.ma_nha_cung_cap)}/pay-debt`,
        'POST',
        payload,
        (s, actor) => mutatePaySupplierDebt(s, actor, payload),
      ),

    adjustInventoryStock: (payload) =>
      runApiOrLocal('/api/v1/owner/inventory/adjust', 'POST', payload, (s, actor) =>
        mutateAdjustInventoryStock(s, actor, payload),
      ),

    recordCashflowEntry: (payload) =>
      runApiOrLocal('/api/v1/owner/cashflow', 'POST', payload, (s, actor) =>
        mutateRecordCashflowEntry(s, actor, payload),
      ),

    // ── MOD-09 ──
    sendGuestQrSupportRequest: (maBan, loaiYeuCau, ghiChu) =>
      runApiOrLocal(
        `/api/v1/qr/${encodeURIComponent(maBan)}/requests`,
        'POST',
        { loai_yeu_cau: loaiYeuCau, ghi_chu_yeu_cau: ghiChu },
        (s, actor) => mutateSendGuestQrSupportRequest(s, actor, maBan, loaiYeuCau, ghiChu),
        { forceGuestQr: true },
      ),

    resolveGuestQrRequest: (maYeuCau) =>
      runApiOrLocal(
        `/api/v1/qr/requests/${encodeURIComponent(maYeuCau)}/resolve`,
        'PATCH',
        {},
        (s, actor) => mutateResolveGuestQrRequest(s, actor, maYeuCau),
      ),
  };
});
