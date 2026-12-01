import type {
  AuthUser,
  DatabaseSnapshot,
  HoaDon,
  NhanVien,
  PhieuNhapHang,
  RoleCode,
  SoQuyDongTien,
  TaiKhoan,
  TingNotification,
} from '@/types/database';
import type { CreateStaffAccountInput } from '@/domain/ownerFinance';
import { logJson } from './logger';

export interface ApiErrorResult {
  ok: false;
  status: number;
  code: string;
  message: string;
  details?: Record<string, string>;
  isNetworkError: boolean;
  isTimeout: boolean;
}

export interface OwnerCashflowResponse {
  data: {
    soQuy: SoQuyDongTien[];
    phieuNhap: PhieuNhapHang[];
    hoaDon: HoaDon[];
  };
}

export interface CreateStaffResponse {
  data: {
    staff: NhanVien;
    account: TaiKhoan;
  };
}

export interface ToggleLockResponse {
  data: {
    ma_tai_khoan: string;
    trang_thai_khoa: boolean;
  };
}

export type ApiResult<T> = { ok: true; status: number; data: T } | ApiErrorResult;

export interface RequestOptions {
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface HealthResponse {
  status: string;
  timestamp: string;
  db: {
    mode: string;
    engine?: string;
    tables?: number;
  };
}

export interface StateResponse {
  data: DatabaseSnapshot;
  meta: {
    role: RoleCode;
    authenticated: boolean;
    financialHiddenByRbac: boolean;
    dbStatus?: {
      mode?: string;
      engine?: string;
    };
  };
}

export interface LoginResponse {
  data: {
    token: string;
    user: AuthUser;
  };
}

const DEFAULT_WAKE_TIMEOUT_MS = 45000;
const DEFAULT_REQUEST_TIMEOUT_MS = 25000;

async function requestJson<T>(
  baseUrl: string,
  path: string,
  init: RequestInit & { token?: string | null } = {},
  options: RequestOptions = {},
): Promise<ApiResult<T>> {
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const url = `${baseUrl.replace(/\/+$/, '')}${path}`;
  const requestId = `mob-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'x-client-platform': 'react-native-expo',
      'x-client-request-id': requestId,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      ...(init.headers as Record<string, string> | undefined),
    };

    const res = await fetchFn(url, {
      ...init,
      headers,
      signal: controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const body = isJson ? ((await res.json()) as Record<string, unknown>) : null;

    if (!res.ok) {
      const errObj =
        (body?.error as
          | { code?: string; message?: string; details?: Record<string, string> }
          | undefined) ?? undefined;
      const message =
        errObj?.message ||
        (res.status === 401
          ? 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'
          : res.status === 403
            ? 'Bạn không có quyền thực hiện thao tác này.'
            : res.status === 429
              ? 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.'
              : `Máy chủ trả về lỗi HTTP ${res.status}.`);
      const code = errObj?.code || `HTTP_${res.status}`;

      logJson('WARN', 'API request returned non-OK status', {
        requestId,
        path,
        status: res.status,
        code,
      });

      return {
        ok: false,
        status: res.status,
        code,
        message,
        details: errObj?.details,
        isNetworkError: false,
        isTimeout: false,
      };
    }

    if (!isJson || body === null) {
      logJson('ERROR', 'Expected JSON response from API', { requestId, path, contentType });
      return {
        ok: false,
        status: res.status,
        code: 'INVALID_RESPONSE_FORMAT',
        message: 'Phản hồi từ máy chủ không phải JSON hợp lệ. Kiểm tra lại URL Backend.',
        isNetworkError: false,
        isTimeout: false,
      };
    }

    return { ok: true, status: res.status, data: body as T };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    logJson('ERROR', isTimeout ? 'API request timed out' : 'API network request failed', {
      requestId,
      path,
      error: err instanceof Error ? err.message : String(err),
    });

    return {
      ok: false,
      status: 0,
      code: isTimeout ? 'REQUEST_TIMEOUT' : 'NETWORK_ERROR',
      message: isTimeout
        ? 'Máy chủ phản hồi quá lâu (có thể Render Free Tier đang khởi động lại). Vui lòng thử lại.'
        : 'Không thể kết nối tới máy chủ. Kiểm tra Wi-Fi/4G hoặc cấu hình URL Backend.',
      isNetworkError: !isTimeout,
      isTimeout,
    };
  } finally {
    clearTimeout(timer);
  }
}

export const apiClient = {
  checkHealth(baseUrl: string, options?: RequestOptions) {
    return requestJson<HealthResponse>(
      baseUrl,
      '/api/v1/health',
      { method: 'GET' },
      { timeoutMs: DEFAULT_WAKE_TIMEOUT_MS, ...options },
    );
  },

  loginStaff(baseUrl: string, username: string, password: string, options?: RequestOptions) {
    return requestJson<LoginResponse>(
      baseUrl,
      '/api/v1/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      },
      { timeoutMs: DEFAULT_WAKE_TIMEOUT_MS, ...options },
    );
  },

  fetchAuthMe(baseUrl: string, token: string, options?: RequestOptions) {
    return requestJson<{ data: { user: AuthUser } }>(
      baseUrl,
      '/api/v1/auth/me',
      { method: 'GET', token },
      { timeoutMs: DEFAULT_WAKE_TIMEOUT_MS, ...options },
    );
  },

  changePassword(
    baseUrl: string,
    token: string,
    payload: { currentPassword: string; newPassword: string; confirmPassword: string },
    options?: RequestOptions,
  ) {
    return requestJson<{ status: string }>(
      baseUrl,
      '/api/v1/auth/change-password',
      {
        method: 'POST',
        token,
        body: JSON.stringify(payload),
      },
      options,
    );
  },

  fetchState(baseUrl: string, token?: string | null, options?: RequestOptions) {
    return requestJson<StateResponse>(
      baseUrl,
      '/api/v1/state',
      { method: 'GET', token },
      { timeoutMs: DEFAULT_WAKE_TIMEOUT_MS, ...options },
    );
  },

  syncSnapshot(
    baseUrl: string,
    payload: {
      snapshot: DatabaseSnapshot;
      actionType?: string;
      tingAlert?: TingNotification;
    },
    token?: string | null,
    options?: RequestOptions,
  ) {
    return requestJson<{ status: string }>(
      baseUrl,
      '/api/v1/sync',
      {
        method: 'POST',
        token,
        body: JSON.stringify(payload),
      },
      options,
    );
  },

  verifyModifyOrderItemsGuard(
    baseUrl: string,
    token: string | null | undefined,
    maOrder: string,
    options?: RequestOptions,
  ) {
    return requestJson<{ status: string }>(
      baseUrl,
      `/api/v1/orders/${encodeURIComponent(maOrder)}/modify-items`,
      {
        method: 'POST',
        token,
        body: JSON.stringify({ attemptedAction: 'CASHIER_MODIFY_CHECK' }),
      },
      options,
    );
  },

  fetchOwnerCashflow(
    baseUrl: string,
    token: string | null | undefined,
    options?: RequestOptions,
  ) {
    return requestJson<OwnerCashflowResponse>(
      baseUrl,
      '/api/v1/owner/cashflow',
      { method: 'GET', token },
      { timeoutMs: DEFAULT_WAKE_TIMEOUT_MS, ...options },
    );
  },

  createStaffAccount(
    baseUrl: string,
    token: string | null | undefined,
    payload: CreateStaffAccountInput,
    options?: RequestOptions,
  ) {
    return requestJson<CreateStaffResponse>(
      baseUrl,
      '/api/v1/staff',
      {
        method: 'POST',
        token,
        body: JSON.stringify(payload),
      },
      options,
    );
  },

  toggleAccountLock(
    baseUrl: string,
    token: string | null | undefined,
    maTaiKhoan: string,
    options?: RequestOptions,
  ) {
    return requestJson<ToggleLockResponse>(
      baseUrl,
      `/api/v1/accounts/${encodeURIComponent(maTaiKhoan)}/toggle-lock`,
      {
        method: 'POST',
        token,
      },
      options,
    );
  },
};
