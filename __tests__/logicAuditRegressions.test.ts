import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EMPTY_DATABASE_SNAPSHOT,
  type DatabaseSnapshot,
  type TingNotification,
} from '@/types/database';
import {
  canLockBillForOrder,
  canOperateFloorRole,
  canOperateKdsRole,
  canTransitionKdsDishStatus,
  cloneSnapshot,
  generateEntityId,
  getKdsSortedQueue,
  getLocalIsoDate,
  getLocalTimeString,
  isValidIsoDateString,
  normalizeSqlDateTimeInput,
  sanitizeSnapshotForClient,
} from '@/domain/businessRules';
import { validateCreateStaffInput, validateImportOrderInput } from '@/domain/ownerFinance';
import { applyTransferOrMergeTable } from '@/domain/tableOperations';

const mockSaveCachedSnapshot = vi.fn().mockResolvedValue(undefined);
const mockSaveAuthSession = vi.fn().mockResolvedValue(undefined);
const mockLoadAuthSession = vi.fn().mockResolvedValue(null);
const mockLoadCachedSnapshot = vi.fn().mockResolvedValue(null);
const mockLoadServerUrlOverride = vi.fn().mockResolvedValue(null);
const mockPlayTingHaptic = vi.fn().mockResolvedValue(undefined);
const mockPlayActionImpact = vi.fn().mockResolvedValue(undefined);
const mockPlayErrorHaptic = vi.fn().mockResolvedValue(undefined);
const mockSyncSnapshot = vi.fn().mockResolvedValue({ ok: true, status: 200, data: { status: 'synced', db: { mode: 'memory' } } });
const mockFetchState = vi.fn().mockResolvedValue({ ok: false, status: 0, code: 'NETWORK_ERROR', message: 'offline' });

let capturedSocketCallbacks: {
  onConnect: () => void;
  onDisconnect: () => void;
  onStateUpdated: (payload: {
    snapshot: DatabaseSnapshot;
    actionType?: string;
    tingAlert?: TingNotification | null;
    timestamp?: string;
  }) => void;
} | null = null;
const mockSocketConnect = vi.fn((_url, callbacks) => {
  capturedSocketCallbacks = callbacks;
});

vi.mock('@/services/storage', () => ({
  storageService: {
    loadAuthSession: mockLoadAuthSession,
    saveAuthSession: mockSaveAuthSession,
    loadCachedSnapshot: mockLoadCachedSnapshot,
    saveCachedSnapshot: mockSaveCachedSnapshot,
    loadServerUrlOverride: mockLoadServerUrlOverride,
    saveServerUrlOverride: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('@/services/tingFeedback', () => ({
  tingFeedback: {
    playTingHaptic: mockPlayTingHaptic,
    playActionImpact: mockPlayActionImpact,
    playErrorHaptic: mockPlayErrorHaptic,
  },
}));

vi.mock('@/services/socketClient', () => ({
  socketService: {
    connect: mockSocketConnect,
    disconnect: vi.fn(),
    isConnected: vi.fn(() => true),
  },
}));

vi.mock('@/services/apiClient', () => ({
  apiClient: {
    checkHealth: vi.fn(),
    fetchState: mockFetchState,
    syncSnapshot: mockSyncSnapshot,
    loginStaff: vi.fn(),
    fetchAuthMe: vi.fn(),
    changePassword: vi.fn(),
    verifyModifyOrderItemsGuard: vi.fn(),
    fetchOwnerCashflow: vi.fn(),
    createStaffAccount: vi.fn(),
    toggleAccountLock: vi.fn(),
  },
}));

vi.mock('@/services/config', () => ({
  getDefaultApiUrl: () => 'http://localhost:4000',
  normalizeServerUrl: (raw: string) => ({ ok: true, url: raw }),
}));

const { useMobileStore } = await import('@/store/useMobileStore');

function createTestSnapshot(): DatabaseSnapshot {
  const s = cloneSnapshot(EMPTY_DATABASE_SNAPSHOT);
  s.tbl_ban = [
    { ma_ban: 'B-101', ma_khu_vuc: 'KV-T1', ten_ban: 'Bàn 101', so_ghe: 4, loai_ban: 'Thuong', ma_qr_code: 'QR-101', ma_ban_chinh: null, trang_thai_ban: 'Trong' },
    { ma_ban: 'B-102', ma_khu_vuc: 'KV-T1', ten_ban: 'Bàn 102', so_ghe: 4, loai_ban: 'Thuong', ma_qr_code: 'QR-102', ma_ban_chinh: null, trang_thai_ban: 'DangPhucVu' },
  ];
  s.tbl_khach_hang = [
    {
      ma_khach_hang: 'KH-VIP01',
      ho_ten: 'Lê Minh Quân',
      so_dien_thoai: '0905123456',
      email: null,
      loai_khach: 'VIP',
      hang_the: 'Gold',
      diem_tich_luy: 120,
      ngay_tao: '2026-11-24 10:00:00',
    },
  ];
  s.tbl_mon_an = [
    {
      ma_mon_an: 'MA-01',
      ma_danh_muc: 'DM-01',
      ten_mon_an: 'Phở Bò Wagyu',
      don_gia: 185000,
      hinh_anh_url: null,
      mo_ta: null,
      muc_do_cay: 0,
      thoi_gian_nau_tb: 10,
      trang_thai_mon: 'ConMon',
      is_combo: false,
    },
  ];
  s.tbl_nguyen_lieu = [
    {
      ma_nguyen_lieu: 'NL-01',
      ten_nguyen_lieu: 'Thịt bò Wagyu',
      don_vi_tinh: 'kg',
      so_luong_ton_kho: 10,
      nguong_ton_toi_thieu: 2,
      don_gia_nhap_bq: 950000,
      han_su_dung: '2026-12-30',
    },
  ];
  s.tbl_dinh_muc_mon = [
    {
      ma_dinh_muc: 'BM-01',
      ma_mon_an: 'MA-01',
      ma_nguyen_lieu: 'NL-01',
      dinh_luong_tieu_hao: 0.25,
      don_vi_dinh_muc: 'kg',
      ty_le_hao_hut: 0,
    },
  ];
  s.tbl_don_goi_mon = [
    {
      ma_order: 'ORD-102',
      ma_ban: 'B-102',
      ma_phieu_dat: null,
      ma_khach_hang: null,
      ma_nhan_vien_phuc_vu: 'NV-PV01',
      loai_khach_phien: 'VangLai',
      vip_flag: false,
      thoi_gian_mo_ban: '2026-12-01 11:00:00',
      trang_thai_order: 'DangPhucVu',
    },
  ];
  s.tbl_chi_tiet_don_goi = [
    {
      ma_chi_tiet_order: 'CT-01',
      ma_order: 'ORD-102',
      ma_mon_an: 'MA-01',
      so_luong: 2,
      don_gia_thoi_diem: 185000,
      muc_do_cay_yc: 0,
      ghi_chu_mon: null,
      lan_goi: 1,
      nguon_goi: 'Waitstaff',
      thoi_gian_goi: '2026-12-01 11:05:00',
      trang_thai_mon: 'DangCheBien',
    },
  ];
  s.tbl_nhat_ky_bep = [
    {
      ma_log_bep: 'LOG-CT-01',
      ma_chi_tiet_order: 'CT-01',
      ma_dau_bep: 'NV-BEP01',
      thoi_gian_tiep_nhan: '2026-12-01 11:05:00',
      thoi_gian_bat_dau: '2026-12-01 11:06:00',
      thoi_gian_hoan_thanh: null,
      trang_thai_che_bien: 'DangCheBien',
    },
  ];
  s.tbl_so_quy_dong_tien = [
    {
      ma_giao_dich_quy: 'SQ-INIT',
      ngay_ghi_so: '2026-12-01 08:00:00',
      loai_thu_chi: 'ThuHoaDon',
      so_tien: 1000000,
      hinh_thuc_quy: 'TienMat',
      ma_chung_tu_goc: 'HD-00',
      so_du_quy_sau_gd: 125000000,
      dien_giai: 'Số dư đầu ca',
    },
  ];
  s.tbl_phieu_nhap_hang = [
    {
      ma_phieu_nhap: 'PN-01',
      ma_nha_cung_cap: 'NCC-01',
      ma_nguoi_nhan: 'NV-OWNER',
      ngay_nhap: '2026-12-01 07:00:00',
      tong_tien_hang: 5000000,
      tien_da_thanh_toan: 5000000,
      tien_no_lai: 0,
      nguoi_giao_hang: 'Anh Minh',
    },
  ];
  return s;
}

describe('Logic Audit Regressions — Domain Rules', () => {
  it('enforces floor and KDS role boundaries aligned with Web', () => {
    expect(canOperateFloorRole('Owner')).toBe(true);
    expect(canOperateFloorRole('Manager')).toBe(true);
    expect(canOperateFloorRole('Waitstaff')).toBe(true);
    expect(canOperateFloorRole('Cashier')).toBe(false);
    expect(canOperateFloorRole('Kitchen')).toBe(false);
    expect(canOperateFloorRole('HR')).toBe(false);
    expect(canOperateFloorRole('GuestQR')).toBe(false);
    expect(canOperateFloorRole(null)).toBe(false);

    expect(canOperateKdsRole('Kitchen')).toBe(true);
    expect(canOperateKdsRole('Cashier')).toBe(false);
    expect(canOperateKdsRole('GuestQR')).toBe(false);
  });

  it('guards one-way KDS dish state transitions to prevent double BOM deduction', () => {
    expect(canTransitionKdsDishStatus('ChoCheBien', 'DangCheBien')).toBe(true);
    expect(canTransitionKdsDishStatus('ChoCheBien', 'HoanThanh')).toBe(true);
    expect(canTransitionKdsDishStatus('DangCheBien', 'HoanThanh')).toBe(true);
    expect(canTransitionKdsDishStatus('DangCheBien', 'DangCheBien')).toBe(false);
    expect(canTransitionKdsDishStatus('HoanThanh', 'HoanThanh')).toBe(false);
    expect(canTransitionKdsDishStatus('HoanThanh', 'DangCheBien')).toBe(false);
    expect(canTransitionKdsDishStatus('DaPhucVu', 'HoanThanh')).toBe(false);
    expect(canTransitionKdsDishStatus('DaHuy', 'DangCheBien')).toBe(false);
  });

  it('normalizes booking arrival times into valid MySQL DATETIME strings', () => {
    const ref = new Date(2026, 11, 1, 14, 0, 0);
    expect(normalizeSqlDateTimeInput('19:00 hôm nay', ref)).toEqual({
      ok: true,
      value: '2026-12-01 19:00:00',
    });
    expect(normalizeSqlDateTimeInput('9:05', ref)).toEqual({
      ok: true,
      value: '2026-12-01 09:05:00',
    });
    expect(normalizeSqlDateTimeInput('02/12/2026 18:30', ref)).toEqual({
      ok: true,
      value: '2026-12-02 18:30:00',
    });
    expect(normalizeSqlDateTimeInput('2026-12-03T20:15:30', ref)).toEqual({
      ok: true,
      value: '2026-12-03 20:15:30',
    });
    expect(normalizeSqlDateTimeInput('25:99', ref).ok).toBe(false);
    expect(normalizeSqlDateTimeInput('2026-02-30 19:00', ref).ok).toBe(false);
    expect(normalizeSqlDateTimeInput('31/02/2026 19:00', ref).ok).toBe(false);
    expect(normalizeSqlDateTimeInput('ngày mai tối', ref).ok).toBe(false);
    expect(normalizeSqlDateTimeInput('', ref).ok).toBe(false);
  });

  it('generates collision-free entity IDs within MySQL column budgets', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const id = generateEntityId('CT', 31);
      expect(id.length).toBeLessThanOrEqual(31);
      expect(`LOG-${id}`.length).toBeLessThanOrEqual(35);
      ids.add(id);
    }
    expect(ids.size).toBe(500);
    expect(generateEntityId('KH', 20).length).toBeLessThanOrEqual(20);
  });

  it('sanitizes financial and cost fields by role on client', () => {
    const full = createTestSnapshot();
    const waitstaffView = sanitizeSnapshotForClient(full, 'Waitstaff');
    expect(waitstaffView.tbl_so_quy_dong_tien).toEqual([]);
    expect(waitstaffView.tbl_phieu_nhap_hang).toEqual([]);
    expect(waitstaffView.tbl_nguyen_lieu[0].don_gia_nhap_bq).toBe(0);

    const guestView = sanitizeSnapshotForClient(full, 'GuestQR');
    expect(guestView.tbl_bang_luong).toEqual([]);
    expect(guestView.tbl_tai_khoan).toEqual([]);
    expect(guestView.tbl_so_quy_dong_tien).toEqual([]);

    const ownerView = sanitizeSnapshotForClient(full, 'Owner');
    expect(ownerView.tbl_so_quy_dong_tien).toHaveLength(1);
    expect(ownerView.tbl_nguyen_lieu[0].don_gia_nhap_bq).toBe(950000);
  });
});

describe('Logic Audit Regressions — Store & Socket Flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedSocketCallbacks = null;
    useMobileStore.setState({
      snapshot: createTestSnapshot(),
      hasLoadedSnapshot: true,
      authToken: 'jwt-waitstaff',
      authUser: {
        ma_tai_khoan: 'TK-03',
        ten_dang_nhap: 'pv.minh',
        ma_nhan_vien: 'NV-PV01',
        ho_ten: 'Lê Văn Minh',
        role: 'Waitstaff',
        ma_vai_tro: 'ROLE-WAIT',
      },
      tingNotifications: [],
      lastBannerAlert: null,
      isOffline: false,
    });
  });

  it('normalizes SQL datetime, deduplicates phone, and records deposit cashbook entry for Waitstaff', () => {
    useMobileStore.setState((s) => ({
      snapshot: { ...s.snapshot, tbl_so_quy_dong_tien: [] },
    }));

    const ok = useMobileStore.getState().createReservation({
      ho_ten: 'Lê Minh Quân',
      so_dien_thoai: '0905123456',
      loai_khach: 'VIP',
      ma_ban: 'B-101',
      thoi_gian_den: '19:30 hôm nay',
      so_nguoi: 4,
      tien_dat_coc: 500000,
      ghi_chu_tiec: 'Phòng yên tĩnh',
    });

    expect(ok).toBe(true);
    const snap = useMobileStore.getState().snapshot;
    expect(snap.tbl_khach_hang).toHaveLength(1);
    expect(snap.tbl_phieu_dat_ban[0].ma_khach_hang).toBe('KH-VIP01');
    expect(snap.tbl_phieu_dat_ban[0].thoi_gian_den).toMatch(/^\d{4}-\d{2}-\d{2} 19:30:00$/);
    expect(snap.tbl_so_quy_dong_tien).toHaveLength(1);
    expect(snap.tbl_so_quy_dong_tien[0].loai_thu_chi).toBe('ThuTienCoc');
    expect(snap.tbl_so_quy_dong_tien[0].so_tien).toBe(500000);
  });

  it('blocks Cashier from Waitstaff floor mutations and prevents double BOM deduction on KDS double-tap', () => {
    useMobileStore.setState({
      authUser: {
        ma_tai_khoan: 'TK-05',
        ten_dang_nhap: 'cashier.anh',
        ma_nhan_vien: 'NV-TN01',
        ho_ten: 'Thu ngân Ánh',
        role: 'Cashier',
        ma_vai_tro: 'ROLE-CASH',
      },
    });
    expect(
      useMobileStore.getState().openTableSession({ ma_ban: 'B-101', loai_khach: 'VangLai' }),
    ).toBe(false);
    expect(useMobileStore.getState().lastBannerAlert?.type).toBe('error');

    useMobileStore.setState({
      authUser: {
        ma_tai_khoan: 'TK-04',
        ten_dang_nhap: 'bep.hai',
        ma_nhan_vien: 'NV-BEP01',
        ho_ten: 'Đầu bếp Hải',
        role: 'Kitchen',
        ma_vai_tro: 'ROLE-KITCHEN',
      },
    });

    useMobileStore.getState().advanceKdsDishStatus('CT-01', 'HoanThanh');
    useMobileStore.getState().advanceKdsDishStatus('CT-01', 'HoanThanh');
    useMobileStore.getState().advanceKdsDishStatus('CT-01', 'DangCheBien');

    const stateAfter = useMobileStore.getState();
    expect(stateAfter.snapshot.tbl_nguyen_lieu[0].so_luong_ton_kho).toBe(9.5);
    expect(stateAfter.snapshot.tbl_chi_tiet_don_goi[0].trang_thai_mon).toBe('HoanThanh');
    expect(stateAfter.tingNotifications).toHaveLength(1);
    expect(mockPlayTingHaptic).toHaveBeenCalledTimes(1);
  });

  it('rejects non-positive order quantities while allowing valid GuestQR orders', () => {
    useMobileStore.setState({ authUser: null, authToken: null });
    expect(
      useMobileStore.getState().submitOrderItems({
        ma_ban: 'B-102',
        nguon_goi: 'MobileQR',
        items: [{ ma_mon_an: 'MA-01', so_luong: 0, muc_do_cay_yc: 0, ghi_chu_mon: '' }],
      }),
    ).toBe(false);

    expect(
      useMobileStore.getState().submitOrderItems({
        ma_ban: 'B-102',
        nguon_goi: 'MobileQR',
        items: [{ ma_mon_an: 'MA-01', so_luong: 2, muc_do_cay_yc: 1, ghi_chu_mon: 'Ít hành' }],
      }),
    ).toBe(true);
  });

  it('prevents duplicate Ting echo and scrubs Owner financial cache on offline logout', async () => {
    await useMobileStore.getState().setApiBaseUrl('http://localhost:4000');
    expect(capturedSocketCallbacks).not.toBeNull();

    useMobileStore.setState({
      authUser: {
        ma_tai_khoan: 'TK-04',
        ten_dang_nhap: 'bep.hai',
        ma_nhan_vien: 'NV-BEP01',
        ho_ten: 'Bếp Hải',
        role: 'Kitchen',
        ma_vai_tro: 'ROLE-KITCHEN',
      },
    });

    useMobileStore.getState().advanceKdsDishStatus('CT-01', 'HoanThanh');
    const localTing = useMobileStore.getState().tingNotifications[0];
    expect(mockPlayTingHaptic).toHaveBeenCalledTimes(1);

    capturedSocketCallbacks!.onStateUpdated({
      snapshot: createTestSnapshot(),
      actionType: 'KDS_COMPLETE_DISH',
      tingAlert: localTing,
    });
    expect(mockPlayTingHaptic).toHaveBeenCalledTimes(1);
    expect(useMobileStore.getState().snapshot.tbl_so_quy_dong_tien).toEqual([]);

    useMobileStore.setState({
      snapshot: createTestSnapshot(),
      authUser: {
        ma_tai_khoan: 'TK-01',
        ten_dang_nhap: 'owner.quyn',
        ma_nhan_vien: 'NV-OWNER',
        ho_ten: 'Chủ quán',
        role: 'Owner',
        ma_vai_tro: 'ROLE-OWNER',
      },
      authToken: 'jwt-owner',
    });

    await useMobileStore.getState().logoutStaff();
    const afterLogout = useMobileStore.getState();
    expect(afterLogout.authUser).toBeNull();
    expect(afterLogout.snapshot.tbl_so_quy_dong_tien).toEqual([]);
    expect(afterLogout.snapshot.tbl_phieu_nhap_hang).toEqual([]);
    expect(afterLogout.snapshot.tbl_nguyen_lieu[0].don_gia_nhap_bq).toBe(0);
    expect(mockSaveCachedSnapshot).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tbl_so_quy_dong_tien: [],
        tbl_phieu_nhap_hang: [],
      }),
    );
  });

  it('enforces calendar dates, working-age check, KDS Waitstaff read-only, and active-order KDS filter', () => {
    expect(isValidIsoDateString('2026-12-01')).toBe(true);
    expect(isValidIsoDateString('2026-02-31')).toBe(false);
    expect(isValidIsoDateString('bad')).toBe(false);

    expect(canOperateKdsRole('Kitchen')).toBe(true);
    expect(canOperateKdsRole('Manager')).toBe(true);
    expect(canOperateKdsRole('Owner')).toBe(true);
    expect(canOperateKdsRole('Waitstaff')).toBe(false);

    const invalidImport = validateImportOrderInput(
      {
        ma_nha_cung_cap: 'NCC-01',
        ma_nguyen_lieu: 'NL-01',
        so_luong_nhap: 5,
        don_gia_nhap: 100000,
        han_su_dung_lo: '2026-02-31',
        tien_da_thanh_toan: 500000,
        hinh_thuc_quy: 'TienMat',
      },
      '2026-01-01',
    );
    expect(invalidImport.valid).toBe(false);
    expect(invalidImport.errors.han_su_dung_lo).toBeTruthy();

    const underageStaff = validateCreateStaffInput({
      ho_ten: 'Nguyễn Nhí',
      so_dien_thoai: '0905123123',
      cccd: '048200112233',
      ngay_sinh: '2018-05-01',
      ma_vai_tro: 'ROLE-WAIT',
      luong_co_ban_ca: 220000,
      ten_dang_nhap: 'waiter.nhi',
      mat_khau: '123456',
      xac_nhan_mat_khau: '123456',
    });
    expect(underageStaff.valid).toBe(false);
    expect(underageStaff.fieldErrors.ngay_sinh).toBeTruthy();

    const snap = createTestSnapshot();
    snap.tbl_don_goi_mon[0].trang_thai_order = 'ChoThanhToan';
    expect(getKdsSortedQueue(snap)).toHaveLength(0);
  });

  it('blocks locking bill while dishes are still DangCheBien and allows 0đ deposit-covered invoice payment', () => {
    const blocked = useMobileStore.getState().lockBillAndSendToCashier('B-102');
    expect(blocked).toBe(false);

    useMobileStore.setState((s) => {
      const next = cloneSnapshot(s.snapshot);
      next.tbl_chi_tiet_don_goi[0].trang_thai_mon = 'HoanThanh';
      next.tbl_hoa_don.push({
        ma_hoa_don: 'HD-ZERO',
        ma_order: 'ORD-102',
        ma_khach_hang: 'KH-VIP01',
        ma_thu_ngan: 'NV-TN01',
        ngay_lap_hoa_don: '2026-12-01 12:00:00',
        tong_tien_mon: 370000,
        tien_giam_gia: 37000,
        tien_coc_tru: 500000,
        tien_thue_vat: 26640,
        tong_tien_phai_tra: 0,
        xuat_vat: false,
        ma_so_thue_vat: null,
        ten_cong_ty_vat: null,
        trang_thai_tt: 'ChoThanhToan',
      });
      next.tbl_so_quy_dong_tien = [];
      return {
        snapshot: next,
        authUser: {
          ma_tai_khoan: 'TK-05',
          ten_dang_nhap: 'cashier.anh',
          ma_nhan_vien: 'NV-TN01',
          ho_ten: 'Thu ngân Ánh',
          role: 'Cashier',
          ma_vai_tro: 'ROLE-CASH',
        },
      };
    });

    const paidRes = useMobileStore.getState().processReadOnlyInvoicePayment({
      ma_hoa_don: 'HD-ZERO',
      phuong_thuc: 'TienMat',
      so_tien_nhan: 0,
      xuat_vat: false,
    });
    expect(paidRes.ok).toBe(true);
    const afterPay = useMobileStore.getState().snapshot;
    expect(afterPay.tbl_hoa_don[0].trang_thai_tt).toBe('DaThanhToan');
    expect(afterPay.tbl_giao_dich_thanh_toan).toHaveLength(0);
    expect(afterPay.tbl_so_quy_dong_tien).toHaveLength(0);
  });

  it('preserves VIP flag and customer link on table merge and enforces HR leave & shift invariants', () => {
    const snap = createTestSnapshot();
    snap.tbl_ban[0].trang_thai_ban = 'DangPhucVu';
    snap.tbl_don_goi_mon.push({
      ma_order: 'ORD-101',
      ma_ban: 'B-101',
      ma_phieu_dat: null,
      ma_khach_hang: 'KH-VIP01',
      ma_nhan_vien_phuc_vu: 'NV-PV01',
      loai_khach_phien: 'VIP',
      vip_flag: true,
      thoi_gian_mo_ban: '2026-12-01 11:10:00',
      trang_thai_order: 'DangPhucVu',
    });

    const merged = applyTransferOrMergeTable(snap, 'B-102', 'B-101', 'merge');
    expect(merged.ok).toBe(true);
    if (merged.ok) {
      const masterOrder = merged.snapshot.tbl_don_goi_mon.find((o) => o.ma_order === 'ORD-102');
      expect(masterOrder?.vip_flag).toBe(true);
      expect(masterOrder?.ma_khach_hang).toBe('KH-VIP01');
      expect(masterOrder?.loai_khach_phien).toBe('VIP');
    }

    // Waitstaff cannot submit leave for someone else or with invalid calendar date
    expect(
      useMobileStore.getState().submitLeaveRequest({
        ma_nhan_vien: 'NV-TN01',
        ngay_nghi: '2026-12-05',
        ma_ca_nghi: 'CA-SANG',
        ly_do: 'Nghỉ việc riêng',
      }).ok,
    ).toBe(false);

    expect(
      useMobileStore.getState().submitLeaveRequest({
        ma_nhan_vien: 'NV-PV01',
        ngay_nghi: '2026-02-31',
        ma_ca_nghi: 'CA-SANG',
        ly_do: 'Ngày không tồn tại',
      }).ok,
    ).toBe(false);

    expect(
      useMobileStore.getState().submitLeaveRequest({
        ma_nhan_vien: 'NV-PV01',
        ngay_nghi: '2026-12-05',
        ma_ca_nghi: 'CA-SANG',
        ly_do: 'Khám sức khỏe',
        ma_nv_thay_ca: 'NV-PV02',
      }).ok,
    ).toBe(true);

    // Duplicate leave for same staff/date/shift blocked
    expect(
      useMobileStore.getState().submitLeaveRequest({
        ma_nhan_vien: 'NV-PV01',
        ngay_nghi: '2026-12-05',
        ma_ca_nghi: 'CA-SANG',
        ly_do: 'Trùng đơn',
      }).ok,
    ).toBe(false);

    // HR approves once; second approval blocked; existing shift for cover staff not duplicated
    const leaveId = useMobileStore.getState().snapshot.tbl_don_nghi_phep[0].ma_don_nghi;
    useMobileStore.setState((s) => {
      const next = cloneSnapshot(s.snapshot);
      next.tbl_phan_cong_ca.push(
        {
          ma_phan_cong: 'PC-ORIG',
          ma_nhan_vien: 'NV-PV01',
          ma_ca: 'CA-SANG',
          ngay_lam_viec: '2026-12-05',
          ma_khu_vuc_truc: 'KV-T1',
          gio_check_in: null,
          gio_check_out: null,
          trang_thai_ca: 'ChuaTruc',
        },
        {
          ma_phan_cong: 'PC-COVER',
          ma_nhan_vien: 'NV-PV02',
          ma_ca: 'CA-SANG',
          ngay_lam_viec: '2026-12-05',
          ma_khu_vuc_truc: 'KV-T1',
          gio_check_in: null,
          gio_check_out: null,
          trang_thai_ca: 'ChuaTruc',
        },
      );
      return {
        snapshot: next,
        authUser: {
          ma_tai_khoan: 'TK-06',
          ten_dang_nhap: 'hr.trang',
          ma_nhan_vien: 'NV-HR01',
          ho_ten: 'HR Trang',
          role: 'HR',
          ma_vai_tro: 'ROLE-HR',
        },
      };
    });

    expect(useMobileStore.getState().approveOrRejectLeave(leaveId, 'DaDuyet')).toBe(true);
    expect(useMobileStore.getState().approveOrRejectLeave(leaveId, 'DaDuyet')).toBe(false);
    const origShift = useMobileStore
      .getState()
      .snapshot.tbl_phan_cong_ca.find((p) => p.ma_phan_cong === 'PC-ORIG');
    expect(origShift?.trang_thai_ca).toBe('VangCoPhep');
    // Cannot check-in on a VangCoPhep shift
    expect(useMobileStore.getState().toggleShiftCheckInOut('PC-ORIG')).toBe(false);
  });

  it('validates canLockBillForOrder across DangCheBien, empty completed items, and ready orders', () => {
    const snap = createTestSnapshot();
    expect(canLockBillForOrder(snap, 'ORD-102').allowed).toBe(false);

    snap.tbl_chi_tiet_don_goi[0].trang_thai_mon = 'ChoCheBien';
    expect(canLockBillForOrder(snap, 'ORD-102').allowed).toBe(false);

    snap.tbl_chi_tiet_don_goi[0].trang_thai_mon = 'HoanThanh';
    expect(canLockBillForOrder(snap, 'ORD-102').allowed).toBe(true);
  });

  it('formats local ISO date and local clock string cleanly', () => {
    const dt = new Date(2026, 11, 2, 0, 15, 9);
    expect(getLocalIsoDate(dt)).toBe('2026-12-02');
    expect(getLocalTimeString(dt)).toBe('00:15:09');
  });

  it('closes empty DangPhucVu tables with 0 items and blocks closing once items exist', () => {
    expect(useMobileStore.getState().cancelEmptyTableSession('B-102')).toBe(false);

    expect(
      useMobileStore.getState().openTableSession({ ma_ban: 'B-101', loai_khach: 'VangLai' }),
    ).toBe(true);
    expect(
      useMobileStore.getState().snapshot.tbl_ban.find((b) => b.ma_ban === 'B-101')?.trang_thai_ban,
    ).toBe('DangPhucVu');

    expect(useMobileStore.getState().cancelEmptyTableSession('B-101')).toBe(true);
    expect(
      useMobileStore.getState().snapshot.tbl_ban.find((b) => b.ma_ban === 'B-101')?.trang_thai_ban,
    ).toBe('Trong');
  });

  it('triggers authoritative server resync when /api/v1/sync rejects with HTTP 4xx', async () => {
    const authoritativeSnap = createTestSnapshot();
    mockSyncSnapshot.mockResolvedValueOnce({
      ok: false,
      status: 409,
      code: 'CONFLICT',
      message: 'Xung đột trạng thái bàn trên server',
      isNetworkError: false,
      isTimeout: false,
    });
    mockFetchState.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { data: authoritativeSnap, meta: { role: 'Waitstaff', authenticated: true, financialHiddenByRbac: true } },
    });

    useMobileStore.getState().openTableSession({ ma_ban: 'B-101', loai_khach: 'VangLai' });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(mockFetchState).toHaveBeenCalledTimes(1);
    expect(
      useMobileStore.getState().snapshot.tbl_ban.find((b) => b.ma_ban === 'B-101')?.trang_thai_ban,
    ).toBe('Trong');
    expect(useMobileStore.getState().lastBannerAlert?.type).toBe('error');
  });

  it('prevents assigning cover staff who already has an approved leave on the same shift', () => {
    useMobileStore.setState((s) => {
      const next = cloneSnapshot(s.snapshot);
      next.tbl_don_nghi_phep.push(
        {
          ma_don_nghi: 'NP-COVER-OFF',
          ma_nhan_vien: 'NV-PV02',
          ngay_nghi: '2026-12-06',
          ma_ca_nghi: 'CA-SANG',
          ly_do: 'Đã duyệt nghỉ trước',
          ma_nv_thay_ca: null,
          trang_thai_duyet: 'DaDuyet',
          trang_thai_nghi: 'SapNghi',
        },
        {
          ma_don_nghi: 'NP-REQ',
          ma_nhan_vien: 'NV-PV01',
          ngay_nghi: '2026-12-06',
          ma_ca_nghi: 'CA-SANG',
          ly_do: 'Xin nghỉ đột xuất',
          ma_nv_thay_ca: 'NV-PV02',
          trang_thai_duyet: 'ChoDuyet',
          trang_thai_nghi: 'SapNghi',
        },
      );
      next.tbl_phan_cong_ca.push({
        ma_phan_cong: 'PC-06',
        ma_nhan_vien: 'NV-PV01',
        ma_ca: 'CA-SANG',
        ngay_lam_viec: '2026-12-06',
        ma_khu_vuc_truc: 'KV-T1',
        gio_check_in: null,
        gio_check_out: null,
        trang_thai_ca: 'ChuaTruc',
      });
      return {
        snapshot: next,
        authUser: {
          ma_tai_khoan: 'TK-06',
          ten_dang_nhap: 'hr.trang',
          ma_nhan_vien: 'NV-HR01',
          ho_ten: 'HR Trang',
          role: 'HR',
          ma_vai_tro: 'ROLE-HR',
        },
      };
    });

    expect(useMobileStore.getState().approveOrRejectLeave('NP-REQ', 'DaDuyet')).toBe(true);
    const snap = useMobileStore.getState().snapshot;
    const coverShift = snap.tbl_phan_cong_ca.find((p) => p.ma_nhan_vien === 'NV-PV02');
    expect(coverShift).toBeUndefined();
    expect(snap.tbl_phan_cong_ca.find((p) => p.ma_phan_cong === 'PC-06')?.trang_thai_ca).toBe(
      'VangCoPhep',
    );
    expect(useMobileStore.getState().lastBannerAlert?.type).toBe('warning');
  });

  it('truncates warehouse import cashbook description to 255 chars and guards non-finite payment', () => {
    useMobileStore.setState((s) => {
      const next = cloneSnapshot(s.snapshot);
      next.tbl_nha_cung_cap.push({
        ma_nha_cung_cap: 'NCC-LONG',
        ten_nha_cung_cap: 'Nhà cung cấp thực phẩm tươi sống siêu dài '.repeat(6),
        nguoi_lien_he: 'Anh Long',
        so_dien_thoai: '0909123123',
        dia_chi: null,
        so_tai_khoan: null,
        cong_no_hien_tai: 0,
      });
      next.tbl_hoa_don.push({
        ma_hoa_don: 'HD-FINITE',
        ma_order: 'ORD-102',
        ma_khach_hang: null,
        ma_thu_ngan: 'NV-TN01',
        ngay_lap_hoa_don: '2026-12-01 12:00:00',
        tong_tien_mon: 370000,
        tien_giam_gia: 0,
        tien_coc_tru: 0,
        tien_thue_vat: 29600,
        tong_tien_phai_tra: 399600,
        xuat_vat: false,
        ma_so_thue_vat: null,
        ten_cong_ty_vat: null,
        trang_thai_tt: 'ChoThanhToan',
      });
      return {
        snapshot: next,
        authUser: {
          ma_tai_khoan: 'TK-01',
          ten_dang_nhap: 'owner.quyn',
          ma_nhan_vien: 'NV-OWNER',
          ho_ten: 'Chủ quán',
          role: 'Owner',
          ma_vai_tro: 'ROLE-OWNER',
        },
      };
    });

    const impRes = useMobileStore.getState().createWarehouseImportOrder({
      ma_nha_cung_cap: 'NCC-LONG',
      ma_nguyen_lieu: 'NL-01',
      so_luong_nhap: 5,
      don_gia_nhap: 100000,
      han_su_dung_lo: '2099-12-31',
      tien_da_thanh_toan: 500000,
      hinh_thuc_quy: 'TienMat',
    });
    expect(impRes.ok).toBe(true);
    const lastEntry = useMobileStore.getState().snapshot.tbl_so_quy_dong_tien.slice(-1)[0];
    expect((lastEntry.dien_giai ?? '').length).toBeLessThanOrEqual(255);

    const payRes = useMobileStore.getState().processReadOnlyInvoicePayment({
      ma_hoa_don: 'HD-FINITE',
      phuong_thuc: 'TienMat',
      so_tien_nhan: Number.NaN,
      xuat_vat: false,
    });
    expect(payRes.ok).toBe(false);
  });
});
