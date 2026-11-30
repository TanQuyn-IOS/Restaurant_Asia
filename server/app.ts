import express, { Request, Response, NextFunction } from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import cors from 'cors';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import {
  executeServerMutation,
  getCurrentSnapshot,
  getDbConnectionStatus,
  logJson,
  resetDatabaseToSeed,
} from './db/mysqlPool';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  recordLoginFailure,
  signAuthToken,
  verifyAuthToken,
} from './auth';
import {
  authenticateStaffFromSnapshot,
  createSaltedPasswordHash,
  validateNewPassword,
  verifyPasswordAgainstHash,
  type AuthUser,
} from '../src/lib/auth';
import {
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
  type ActorContext,
  type MutationResult,
} from '../src/domain';
import type { DatabaseSnapshot, RoleCode, TingNotification } from '../src/types/database';

export interface AuthedRequest extends Request {
  requestId?: string;
  authUser?: AuthUser | null;
}

type SocketRoomKey = 'room:Owner' | 'room:Manager' | 'room:HR' | 'room:Staff' | 'room:GuestQR';

const ROOM_ROLES: { room: SocketRoomKey; role: RoleCode }[] = [
  { room: 'room:Owner', role: 'Owner' },
  { room: 'room:Manager', role: 'Manager' },
  { room: 'room:HR', role: 'HR' },
  { room: 'room:Staff', role: 'Waitstaff' },
  { room: 'room:GuestQR', role: 'GuestQR' },
];

function roomForRole(role: RoleCode | null): SocketRoomKey {
  if (role === 'Owner') return 'room:Owner';
  if (role === 'Manager') return 'room:Manager';
  if (role === 'HR') return 'room:HR';
  if (role === 'Waitstaff' || role === 'Kitchen' || role === 'Cashier') return 'room:Staff';
  return 'room:GuestQR';
}

/** Lọc dữ liệu nhạy cảm trên snapshot theo đúng vai trò đã xác thực (FR-19 & Bảo mật). */
export function sanitizeSnapshotForRole(
  snapshot: DatabaseSnapshot,
  role: RoleCode | null,
): DatabaseSnapshot {
  const maskedAccounts = snapshot.tbl_tai_khoan.map((tk) => ({
    ...tk,
    mat_khau_hash: '••••••••',
  }));

  if (role === 'Owner') {
    return {
      ...snapshot,
      tbl_tai_khoan: maskedAccounts,
    };
  }

  if (!role || role === 'GuestQR') {
    return {
      ...snapshot,
      tbl_tai_khoan: [],
      tbl_bang_luong: [],
      tbl_phan_cong_ca: [],
      tbl_don_nghi_phep: [],
      tbl_nhan_vien: snapshot.tbl_nhan_vien.map((nv) => ({
        ...nv,
        so_dien_thoai: '••••••••',
        cccd: '••••••••',
        luong_co_ban_ca: 0,
      })),
      tbl_so_quy_dong_tien: [],
      tbl_nha_cung_cap: [],
      tbl_phieu_nhap_hang: [],
      tbl_chi_tiet_phieu_nhap: [],
      tbl_nguyen_lieu: snapshot.tbl_nguyen_lieu.map((nl) => ({
        ...nl,
        don_gia_nhap_bq: 0,
      })),
    };
  }

  // Nhân viên nội bộ phi-Chủ (FR-19: ẩn hoàn toàn sổ quỹ, NCC, nhập kho, giá vốn)
  const canSeePayroll = role === 'Manager' || role === 'HR';
  const canSeeAccountList = role === 'Manager';

  return {
    ...snapshot,
    tbl_tai_khoan: canSeeAccountList ? maskedAccounts : [],
    tbl_bang_luong: canSeePayroll ? snapshot.tbl_bang_luong : [],
    tbl_so_quy_dong_tien: [],
    tbl_nha_cung_cap: [],
    tbl_phieu_nhap_hang: [],
    tbl_chi_tiet_phieu_nhap: [],
    tbl_nguyen_lieu: snapshot.tbl_nguyen_lieu.map((nl) => ({
      ...nl,
      don_gia_nhap_bq: 0,
    })),
  };
}

function actorFromRequest(req: AuthedRequest, fallbackGuest = false): ActorContext {
  if (req.authUser) {
    return {
      role: req.authUser.role,
      ma_nhan_vien: req.authUser.ma_nhan_vien,
      ma_tai_khoan: req.authUser.ma_tai_khoan,
      ten_dang_nhap: req.authUser.ten_dang_nhap,
    };
  }
  return { role: fallbackGuest ? 'GuestQR' : 'GuestQR' };
}

function resolveValidAuthUser(token: string | undefined | null): AuthUser | null {
  if (!token) return null;
  const verified = verifyAuthToken(token);
  if (!verified) return null;
  const acc = getCurrentSnapshot().tbl_tai_khoan.find(
    (tk) => tk.ma_tai_khoan === verified.ma_tai_khoan,
  );
  return acc && !acc.trang_thai_khoa ? verified : null;
}

export function createAcRmsApp() {
  const app = express();
  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    },
  });

  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  // Correlation ID & Bearer JWT Parser
  app.use((req: AuthedRequest, res: Response, next: NextFunction) => {
    const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    res.setHeader('x-request-id', requestId);
    req.requestId = requestId;

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      req.authUser = resolveValidAuthUser(authHeader.slice(7).trim());
    } else {
      req.authUser = null;
    }
    next();
  });

  function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
    if (!req.authUser) {
      logJson('WARN', 'Unauthenticated request blocked (401)', {
        requestId: req.requestId,
        path: req.path,
        method: req.method,
      });
      res.status(401).json({
        error: {
          code: 'AUTH_REQUIRED_401',
          message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
        },
      });
      return;
    }
    next();
  }

  function requireRole(allowedRoles: RoleCode[], customErrorMsg?: string) {
    return (req: AuthedRequest, res: Response, next: NextFunction) => {
      if (!req.authUser) {
        res.status(401).json({
          error: {
            code: 'AUTH_REQUIRED_401',
            message: 'Yêu cầu đăng nhập bằng tài khoản nội bộ để truy cập tài nguyên này.',
          },
        });
        return;
      }

      const userRole = req.authUser.role;
      if (!allowedRoles.includes(userRole)) {
        logJson('WARN', 'RBAC Security Guard blocked unauthorized API call', {
          requestId: req.requestId,
          attemptedRole: userRole,
          username: req.authUser.ten_dang_nhap,
          path: req.path,
          method: req.method,
          allowedRoles,
        });
        res.status(403).json({
          error: {
            code: 'RBAC_FORBIDDEN_403',
            message:
              customErrorMsg ||
              `[CHẶN BẢO MẬT 403] Vai trò '${userRole}' bị từ chối truy cập vào tài nguyên này!`,
          },
        });
        return;
      }
      next();
    };
  }

  function broadcastToRoleRooms(
    snapshot: DatabaseSnapshot,
    actionType: string,
    tingAlert?: TingNotification,
  ) {
    const timestamp = new Date().toISOString();
    for (const { room, role } of ROOM_ROLES) {
      io.to(room).emit('acrms:state_updated', {
        snapshot: sanitizeSnapshotForRole(snapshot, role),
        actionType,
        tingAlert: tingAlert || null,
        timestamp,
      });
    }
  }

  async function handleMutation<T>(
    req: AuthedRequest,
    res: Response,
    mutator: (current: DatabaseSnapshot, actor: ActorContext) => MutationResult<T>,
    options: { allowGuestQr?: boolean } = {},
  ) {
    if (!options.allowGuestQr && !req.authUser) {
      res.status(401).json({
        error: {
          code: 'AUTH_REQUIRED_401',
          message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
        },
      });
      return;
    }

    const actor = actorFromRequest(req, options.allowGuestQr);
    const result = await executeServerMutation((current) => mutator(current, actor));

    if (!result.ok) {
      res.status(result.statusCode).json({
        error: {
          code: result.code,
          message: result.message,
        },
      });
      return;
    }

    broadcastToRoleRooms(result.snapshot, result.actionType, result.tingAlert);

    res.json({
      data: {
        snapshot: sanitizeSnapshotForRole(result.snapshot, actor.role),
        message: result.message,
        actionType: result.actionType,
        tingAlert: result.tingAlert ?? null,
        resultData: result.data ?? null,
      },
      meta: {
        dbStatus: getDbConnectionStatus(),
      },
    });
  }

  // ── 1. Health Check ──
  app.get('/api/v1/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      db: getDbConnectionStatus(),
    });
  });

  // ── 2. Auth & Accounts (MOD-10) ──
  app.post('/api/v1/auth/login', (req: AuthedRequest, res: Response) => {
    const { username, password } = (req.body ?? {}) as { username?: string; password?: string };
    const clientKey = `${req.ip || 'local'}:${String(username || '').trim().toLowerCase()}`;
    const rate = checkLoginRateLimit(clientKey);
    if (!rate.allowed) {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED_429',
          message: `Thử đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ${rate.retryAfterSec} giây.`,
        },
      });
      return;
    }

    const result = authenticateStaffFromSnapshot(
      getCurrentSnapshot(),
      String(username ?? ''),
      String(password ?? ''),
    );

    if (!result.ok) {
      recordLoginFailure(clientKey);
      const status =
        result.code === 'ACCOUNT_LOCKED' ? 403 : result.code === 'EMPTY_FIELDS' ? 400 : 401;
      res.status(status).json({ error: { code: result.code, message: result.message } });
      return;
    }

    clearLoginFailures(clientKey);
    const token = signAuthToken(result.user);
    res.json({ data: { token, user: result.user } });
  });

  app.get('/api/v1/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ data: { user: req.authUser } });
  });

  app.post('/api/v1/auth/change-password', requireAuth, async (req: AuthedRequest, res: Response) => {
    const { currentPassword, newPassword, confirmPassword } = (req.body ?? {}) as {
      currentPassword?: string;
      newPassword?: string;
      confirmPassword?: string;
    };

    const errMsg = validateNewPassword(
      String(currentPassword ?? ''),
      String(newPassword ?? ''),
      String(confirmPassword ?? ''),
    );
    if (errMsg) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: errMsg } });
      return;
    }

    const mutation = await executeServerMutation((current) => {
      const next = structuredClone(current);
      const acc = next.tbl_tai_khoan.find((tk) => tk.ma_tai_khoan === req.authUser?.ma_tai_khoan);
      if (!acc) {
        return { ok: false, statusCode: 404, code: 'NOT_FOUND', message: 'Không tìm thấy tài khoản.' };
      }
      if (!verifyPasswordAgainstHash(String(currentPassword), acc.mat_khau_hash)) {
        return {
          ok: false,
          statusCode: 401,
          code: 'INVALID_CURRENT_PASSWORD',
          message: 'Mật khẩu hiện tại không đúng.',
        };
      }
      acc.mat_khau_hash = createSaltedPasswordHash(String(newPassword));
      return {
        ok: true,
        snapshot: next,
        actionType: 'CHANGE_PASSWORD',
        touchedTables: ['tbl_tai_khoan'],
        message: 'Đã cập nhật mật khẩu mới thành công!',
      };
    });

    if (!mutation.ok) {
      res.status(mutation.statusCode).json({ error: { code: mutation.code, message: mutation.message } });
      return;
    }
    res.json({ status: 'password_updated' });
  });

  app.post('/api/v1/accounts', requireRole(['Owner']), (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) => mutateCreateAccount(s, actor, req.body ?? {})),
  );

  app.patch('/api/v1/accounts/:maTaiKhoan', requireRole(['Owner']), (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateUpdateAccount(s, actor, String(req.params.maTaiKhoan), req.body ?? {}),
    ),
  );

  app.post(
    '/api/v1/accounts/:maTaiKhoan/toggle-lock',
    requireRole(['Owner'], 'Chỉ Chủ nhà hàng được phép khóa hoặc mở khóa tài khoản nhân viên.'),
    (req: AuthedRequest, res: Response) =>
      handleMutation(req, res, (s, actor) => {
        const target = s.tbl_tai_khoan.find((t) => t.ma_tai_khoan === String(req.params.maTaiKhoan));
        if (!target) {
          return { ok: false, statusCode: 404, code: 'NOT_FOUND', message: 'Không tìm thấy tài khoản.' };
        }
        return mutateUpdateAccount(s, actor, target.ma_tai_khoan, {
          trang_thai_khoa: !target.trang_thai_khoa,
        });
      }),
  );

  // ── 3. State Snapshot (Sanitized per Role) ──
  app.get('/api/v1/state', (req: AuthedRequest, res: Response) => {
    const role = req.authUser?.role ?? null;
    const safeSnapshot = sanitizeSnapshotForRole(getCurrentSnapshot(), role);
    res.json({
      data: safeSnapshot,
      meta: {
        role: role ?? 'GuestQR',
        authenticated: Boolean(req.authUser),
        financialHiddenByRbac: role !== 'Owner',
        dbStatus: getDbConnectionStatus(),
      },
    });
  });

  // ── 4. MOD-01: Areas, Tables, Reservations, Table Lifecycle ──
  app.post('/api/v1/areas', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) => mutateAddArea(s, actor, req.body ?? {})),
  );
  app.patch('/api/v1/areas/:maKhuVuc', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateUpdateArea(s, actor, String(req.params.maKhuVuc), req.body ?? {}),
    ),
  );
  app.delete('/api/v1/areas/:maKhuVuc', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) => mutateDeleteArea(s, actor, String(req.params.maKhuVuc))),
  );

  app.post('/api/v1/tables', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) => mutateAddTable(s, actor, req.body ?? {})),
  );
  app.patch('/api/v1/tables/:maBan', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateUpdateTable(s, actor, String(req.params.maBan), req.body ?? {}),
    ),
  );
  app.delete('/api/v1/tables/:maBan', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) => mutateDeleteTable(s, actor, String(req.params.maBan))),
  );

  app.post('/api/v1/reservations', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) => mutateCreateReservation(s, actor, req.body ?? {})),
  );
  app.post('/api/v1/reservations/:maPhieuDat/cancel', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateCancelReservation(s, actor, String(req.params.maPhieuDat), req.body ?? {}),
    ),
  );

  app.post('/api/v1/tables/:maBan/open', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateOpenTableSession(s, actor, { ...(req.body ?? {}), ma_ban: String(req.params.maBan) }),
    ),
  );
  app.post('/api/v1/tables/transfer-or-merge', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateTransferOrMergeTable(
        s,
        actor,
        String(req.body?.maBanNguon ?? ''),
        String(req.body?.maBanDich ?? ''),
        req.body?.mode === 'transfer' ? 'transfer' : 'merge',
      ),
    ),
  );
  app.post('/api/v1/tables/:maBan/detach', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) => mutateDetachMergedTable(s, actor, String(req.params.maBan))),
  );
  app.post('/api/v1/tables/:maBan/delete-session', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateDeleteReleaseTableSession(s, actor, String(req.params.maBan)),
    ),
  );

  // ── 5. MOD-02: Customers & Member Linking ──
  app.post('/api/v1/customers', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) => mutateUpsertCustomer(s, actor, req.body ?? {})),
  );
  app.patch('/api/v1/customers/:maKhachHang', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateUpsertCustomer(s, actor, { ...(req.body ?? {}), ma_khach_hang: String(req.params.maKhachHang) }),
    ),
  );
  app.post('/api/v1/orders/:maBan/link-member', (req: AuthedRequest, res: Response) =>
    handleMutation(
      req,
      res,
      (s, actor) =>
        mutateLinkMemberToTableOrder(
          s,
          actor,
          String(req.params.maBan),
          String(req.body?.ma_khach_hang ?? ''),
        ),
      { allowGuestQr: true },
    ),
  );

  // ── 6. MOD-03: Menu, Categories, BOM & Combo ──
  app.post('/api/v1/categories', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) => mutateUpsertCategory(s, actor, req.body ?? {})),
  );
  app.patch('/api/v1/categories/:maDanhMuc', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateUpsertCategory(s, actor, { ...(req.body ?? {}), ma_danh_muc: String(req.params.maDanhMuc) }),
    ),
  );
  app.post('/api/v1/menu/dishes', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) => mutateAddDishToMenu(s, actor, req.body ?? {})),
  );
  app.patch('/api/v1/menu/dishes/:maMonAn', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateUpdateDish(s, actor, String(req.params.maMonAn), req.body ?? {}),
    ),
  );
  app.patch('/api/v1/menu/dishes/:maMonAn/availability', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateToggleDishAvailability(
        s,
        actor,
        String(req.params.maMonAn),
        req.body?.trang_thai_mon,
      ),
    ),
  );
  app.put('/api/v1/menu/dishes/:maMonAn/bom', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateSetDishBom(s, actor, String(req.params.maMonAn), req.body?.items ?? []),
    ),
  );
  app.put('/api/v1/menu/combos/:maCombo/items', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateSetComboComponents(s, actor, String(req.params.maCombo), req.body?.components ?? []),
    ),
  );

  // ── 7. MOD-04, MOD-05, MOD-09: Orders & Kitchen KDS ──
  app.post('/api/v1/orders/:maBan/items', (req: AuthedRequest, res: Response) =>
    handleMutation(
      req,
      res,
      (s, actor) =>
        mutateSubmitOrderItems(s, actor, { ...(req.body ?? {}), ma_ban: String(req.params.maBan) }),
      { allowGuestQr: true },
    ),
  );
  app.delete('/api/v1/orders/items/:maChiTietOrder', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateCancelOrderItemBeforeCooking(s, actor, String(req.params.maChiTietOrder)),
    ),
  );
  app.patch('/api/v1/orders/items/:maChiTietOrder/served', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateMarkDishServedAtTable(s, actor, String(req.params.maChiTietOrder)),
    ),
  );
  app.patch('/api/v1/kds/items/:maChiTietOrder/status', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateAdvanceKdsDishStatus(
        s,
        actor,
        String(req.params.maChiTietOrder),
        req.body?.nextStatus,
      ),
    ),
  );
  app.post('/api/v1/orders/:maBan/lock-bill', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateLockBillAndSendToCashier(s, actor, String(req.params.maBan)),
    ),
  );

  // ── 8. MOD-06: Cashier Read-Only POS ──
  app.post(
    '/api/v1/orders/:maOrder/modify-items',
    requireRole(
      ['Waitstaff', 'Manager', 'Owner', 'GuestQR'],
      '[CHẶN CHỐNG THẤT THOÁT 403 - FR-17] Quầy Thu ngân ở chế độ CHỈ ĐỌC (Read-Only)! Tuyệt đối không cho phép Thu ngân tự ý thêm, sửa hoặc xóa món trên hóa đơn.',
    ),
    (_req: Request, res: Response) => {
      res.json({ status: 'allowed' });
    },
  );
  app.post('/api/v1/invoices/:maHoaDon/pay', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateProcessInvoicePayment(s, actor, {
        ...(req.body ?? {}),
        ma_hoa_don: String(req.params.maHoaDon),
      }),
    ),
  );

  // ── 9. MOD-07: HR, Shifts, Leaves & Payroll ──
  app.post('/api/v1/hr/staff', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) => mutateUpsertStaff(s, actor, req.body ?? {})),
  );
  app.patch('/api/v1/hr/staff/:maNhanVien', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateUpsertStaff(s, actor, { ...(req.body ?? {}), ma_nhan_vien: String(req.params.maNhanVien) }),
    ),
  );
  app.post('/api/v1/hr/shift-definitions', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) => mutateUpsertShiftDefinition(s, actor, req.body ?? {})),
  );
  app.patch('/api/v1/hr/shift-definitions/:maCa', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateUpsertShiftDefinition(s, actor, { ...(req.body ?? {}), ma_ca: String(req.params.maCa) }),
    ),
  );
  app.post('/api/v1/hr/shifts', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) => mutateAssignStaffShift(s, actor, req.body ?? {})),
  );
  app.post('/api/v1/hr/shifts/:maPhanCong/check-in-out', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateToggleShiftCheckInOut(s, actor, String(req.params.maPhanCong)),
    ),
  );
  app.post('/api/v1/hr/leaves', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) => mutateSubmitLeaveRequest(s, actor, req.body ?? {})),
  );
  app.patch('/api/v1/hr/leaves/:maDonNghi/decide', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateDecideLeaveRequest(
        s,
        actor,
        String(req.params.maDonNghi),
        req.body?.decision === 'TuChoi' ? 'TuChoi' : 'DaDuyet',
      ),
    ),
  );
  app.post('/api/v1/hr/payroll/settle', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) => mutateSettleMonthlyPayroll(s, actor, req.body ?? {})),
  );

  // ── 10. MOD-08: Owner Finance, Warehouse, Suppliers & Cashflow ──
  app.get(
    '/api/v1/owner/cashflow',
    requireRole(
      ['Owner'],
      '[CHẶN BẢO MẬT 403 - FR-19] Quản lý sảnh và nhân viên bị ẨN HOÀN TOÀN Doanh thu, Dòng tiền, Lãi/Lỗ và Nhập kho! Chỉ Chủ nhà hàng (Owner) được phép truy cập.',
    ),
    (_req: Request, res: Response) => {
      const snapshot = getCurrentSnapshot();
      res.json({
        data: {
          soQuy: snapshot.tbl_so_quy_dong_tien,
          phieuNhap: snapshot.tbl_phieu_nhap_hang,
          hoaDon: snapshot.tbl_hoa_don,
        },
      });
    },
  );
  app.post('/api/v1/owner/cashflow', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) => mutateRecordCashflowEntry(s, actor, req.body ?? {})),
  );
  app.post('/api/v1/owner/imports', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) => mutateCreateWarehouseImportOrder(s, actor, req.body ?? {})),
  );
  app.post('/api/v1/owner/suppliers/:maNhaCungCap/pay-debt', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutatePaySupplierDebt(s, actor, {
        ...(req.body ?? {}),
        ma_nha_cung_cap: String(req.params.maNhaCungCap),
      }),
    ),
  );
  app.post('/api/v1/owner/inventory/adjust', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) => mutateAdjustInventoryStock(s, actor, req.body ?? {})),
  );

  // ── 11. MOD-09: QR Guest Support Requests ──
  app.post('/api/v1/qr/:maBan/requests', (req: AuthedRequest, res: Response) =>
    handleMutation(
      req,
      res,
      (s, actor) =>
        mutateSendGuestQrSupportRequest(
          s,
          actor,
          String(req.params.maBan),
          req.body?.loai_yeu_cau,
          req.body?.ghi_chu_yeu_cau,
        ),
      { allowGuestQr: true },
    ),
  );
  app.patch('/api/v1/qr/requests/:maYeuCau/resolve', (req: AuthedRequest, res: Response) =>
    handleMutation(req, res, (s, actor) =>
      mutateResolveGuestQrRequest(s, actor, String(req.params.maYeuCau)),
    ),
  );

  // ── 12. Reset Seed (Owner only) ──
  app.post(
    '/api/v1/reset',
    requireRole(['Owner'], 'Chỉ Chủ nhà hàng được phép khôi phục dữ liệu mẫu hệ thống.'),
    async (_req: Request, res: Response) => {
      const fresh = await resetDatabaseToSeed();
      broadcastToRoleRooms(fresh, 'RESET_SEED_DATA');
      res.json({
        status: 'reset_complete',
        data: sanitizeSnapshotForRole(fresh, 'Owner'),
      });
    },
  );

  // ── Socket.io Room Isolation (Tuyệt đối không cho client push ghi đè toàn bộ snapshot) ──
  const joinSocketRoleRoom = (socket: Socket, token?: string | null) => {
    for (const { room } of ROOM_ROLES) {
      void socket.leave(room);
    }
    const user = resolveValidAuthUser(token);
    const room = roomForRole(user?.role ?? null);
    void socket.join(room);
    socket.data.role = user?.role ?? 'GuestQR';
  };

  io.on('connection', (socket) => {
    const token =
      typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : null;
    joinSocketRoleRoom(socket, token);

    socket.on('auth:refresh', (payload: { token?: string | null }) => {
      joinSocketRoleRoom(socket, payload?.token ?? null);
    });
  });

  // ── Static Frontend SPA (Production Unified Web Service) ──
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api')) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'API route not found' } });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return { app, server, io };
}
