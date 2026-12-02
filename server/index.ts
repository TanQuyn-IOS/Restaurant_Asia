import express, { Request, Response, NextFunction } from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import dotenv from 'dotenv';
import {
  initDatabaseEngine,
  getCurrentSnapshot,
  persistSnapshotToMySql,
  resetDatabaseToSeed,
  getDbConnectionStatus,
  logJson,
  withMutationLock,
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
  createStaffAccountInSnapshot,
  type CreateStaffAccountInput,
} from '../src/lib/staffAccount';
import { DatabaseSnapshot, RoleCode, TingNotification } from '../src/types/database';
import { mergeClientSnapshotForSync, sanitizeSnapshotForRole } from './syncHelpers';
import {
  addAreaInSnapshot,
  addTableInSnapshot,
  adjustInventoryStockInSnapshot,
  cancelReservationInSnapshot,
  createSupplierInSnapshot,
  deleteAreaInSnapshot,
  deleteTableInSnapshot,
  paySupplierDebtInSnapshot,
  recordCashflowEntryInSnapshot,
  settleMonthlyPayrollInSnapshot,
  updateAccountInSnapshot,
  updateAreaInSnapshot,
  updateTableInSnapshot,
  upsertShiftDefinitionInSnapshot,
  upsertStaffInSnapshot,
  type AdjustInventoryInput,
  type AreaInput,
  type CancelReservationInput,
  type CreateSupplierInput,
  type ManualCashflowInput,
  type PaySupplierDebtInput,
  type RestOpResult,
  type SettlePayrollInput,
  type TableInput,
  type UpdateAccountInput,
  type UpsertShiftDefinitionInput,
  type UpsertStaffInput,
} from './restOperations';

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  },
});

app.use(cors());
app.use(express.json({ limit: '5mb' }));

interface AuthedRequest extends Request {
  requestId?: string;
  authUser?: AuthUser | null;
}

// Structured Correlation ID & Bearer Token Parser Middleware
app.use((req: AuthedRequest, res: Response, next: NextFunction) => {
  const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  res.setHeader('x-request-id', requestId);
  req.requestId = requestId;

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const verified = verifyAuthToken(token);
    if (verified) {
      // Kiểm tra tài khoản chưa bị khóa và nhân sự chưa nghỉ việc trong snapshot mới nhất
      const curSnap = getCurrentSnapshot();
      const acc = curSnap.tbl_tai_khoan.find(
        (tk) => tk.ma_tai_khoan === verified.ma_tai_khoan,
      );
      const staff = acc
        ? curSnap.tbl_nhan_vien.find((nv) => nv.ma_nhan_vien === acc.ma_nhan_vien)
        : undefined;
      const roleRow = acc
        ? curSnap.tbl_vai_tro.find((r) => r.ma_vai_tro === acc.ma_vai_tro)
        : undefined;
      req.authUser =
        acc && !acc.trang_thai_khoa && staff?.trang_thai_lam_viec !== 'DaNghiViec' && roleRow
          ? {
              ...verified,
              role: roleRow.ten_vai_tro,
              ma_vai_tro: roleRow.ma_vai_tro,
            }
          : null;
    } else {
      req.authUser = null;
    }
  } else {
    req.authUser = null;
  }
  next();
});

// ============================================================================
// CHỐT CHẶN BẢO MẬT XÁC THỰC & RBAC TẠI BACKEND API (FR-17, FR-19, FR-26)
// ============================================================================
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

/** Phát realtime tới từng socket, luôn lọc nghiêm ngặt theo đúng vai trò xác thực (mặc định GuestQR nếu chưa xác thực). */
function emitStateUpdated(
  merged: DatabaseSnapshot,
  meta: { actionType?: string; tingAlert?: TingNotification | null },
  excludeSocketId?: string,
): void {
  const timestamp = new Date().toISOString();

  for (const sock of io.sockets.sockets.values()) {
    if (excludeSocketId && sock.id === excludeSocketId) continue;
    const socketRole = (sock.data?.socketRole as RoleCode | null | undefined) ?? 'GuestQR';
    const snapshotForSocket = sanitizeSnapshotForRole(merged, socketRole);

    sock.emit('acrms:state_updated', {
      snapshot: snapshotForSocket,
      actionType: meta.actionType || 'SYNC_STATE',
      tingAlert: meta.tingAlert || null,
      timestamp,
    });
  }
}

// 1. Health Check Endpoint (dùng cho Render Health Check)
app.get('/api/v1/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    db: getDbConnectionStatus(),
  });
});

// 2. Xác thực Đăng nhập Nhân viên nội bộ (FR-26)
app.post('/api/v1/auth/login', (req: AuthedRequest, res: Response) => {
  const { username, password } = (req.body ?? {}) as { username?: string; password?: string };
  const clientKey = `${req.ip || 'local'}:${String(username || '').trim().toLowerCase()}`;
  const rate = checkLoginRateLimit(clientKey);
  if (!rate.allowed) {
    logJson('WARN', 'Login rate limit exceeded', { requestId: req.requestId, clientKey });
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
    logJson('WARN', 'Staff login rejected', {
      requestId: req.requestId,
      username: String(username ?? '').trim().toLowerCase(),
      code: result.code,
    });
    const status = result.code === 'ACCOUNT_LOCKED' ? 403 : result.code === 'EMPTY_FIELDS' ? 400 : 401;
    res.status(status).json({
      error: { code: result.code, message: result.message },
    });
    return;
  }

  clearLoginFailures(clientKey);
  const token = signAuthToken(result.user);
  logJson('INFO', 'Staff login succeeded', {
    requestId: req.requestId,
    username: result.user.ten_dang_nhap,
    role: result.user.role,
  });

  res.json({
    data: {
      token,
      user: result.user,
    },
  });
});

// 2b. Kiểm tra phiên đăng nhập hiện tại
app.get('/api/v1/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({ data: { user: req.authUser } });
});

// 2c. Đổi mật khẩu tài khoản đang đăng nhập (FR-26)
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

    await withMutationLock(async () => {
      const next = structuredClone(getCurrentSnapshot());
      const acc = next.tbl_tai_khoan.find((tk) => tk.ma_tai_khoan === req.authUser?.ma_tai_khoan);
      if (!acc) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Không tìm thấy tài khoản.' } });
        return;
      }

      if (!verifyPasswordAgainstHash(String(currentPassword), acc.mat_khau_hash)) {
        res.status(401).json({
          error: { code: 'INVALID_CURRENT_PASSWORD', message: 'Mật khẩu hiện tại không đúng.' },
        });
        return;
      }

      acc.mat_khau_hash = createSaltedPasswordHash(String(newPassword));
      await persistSnapshotToMySql(next);

      logJson('INFO', 'Staff changed password', {
        requestId: req.requestId,
        username: acc.ten_dang_nhap,
      });
      res.json({ status: 'password_updated' });
    });
  });

// 2d. Chủ nhà hàng khóa / mở khóa tài khoản nhân viên (FR-26)
app.post(
  '/api/v1/accounts/:maTaiKhoan/toggle-lock',
  requireRole(['Owner'], 'Chỉ Chủ nhà hàng được phép khóa hoặc mở khóa tài khoản nhân viên.'),
  async (req: AuthedRequest, res: Response) => {
    const { maTaiKhoan } = req.params;
    if (maTaiKhoan === req.authUser?.ma_tai_khoan) {
      res.status(400).json({
        error: { code: 'SELF_LOCK_FORBIDDEN', message: 'Không thể tự khóa tài khoản Chủ nhà hàng đang đăng nhập.' },
      });
      return;
    }

    await withMutationLock(async () => {
      const next = structuredClone(getCurrentSnapshot());
      const acc = next.tbl_tai_khoan.find((tk) => tk.ma_tai_khoan === maTaiKhoan);
      if (!acc) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Không tìm thấy mã tài khoản.' } });
        return;
      }

      const targetRole = next.tbl_vai_tro.find((r) => r.ma_vai_tro === acc.ma_vai_tro);
      if (targetRole?.ten_vai_tro === 'Owner') {
        res.status(403).json({
          error: { code: 'OWNER_PROTECTED', message: 'Không thể khóa tài khoản Chủ nhà hàng khác.' },
        });
        return;
      }

      acc.trang_thai_khoa = !acc.trang_thai_khoa;
      await persistSnapshotToMySql(next);
      emitStateUpdated(next, { actionType: 'TOGGLE_ACCOUNT_LOCK' });

      logJson('INFO', 'Owner toggled staff account lock status', {
        requestId: req.requestId,
        targetAccount: acc.ten_dang_nhap,
        locked: acc.trang_thai_khoa,
      });
      res.json({
        data: { ma_tai_khoan: acc.ma_tai_khoan, trang_thai_khoa: acc.trang_thai_khoa },
      });
    });
  },
);

// 2e. Chủ nhà hàng thêm hồ sơ nhân viên & cấp tài khoản đăng nhập mới (FR-26)
app.post(
  '/api/v1/staff',
  requireRole(['Owner'], 'Chỉ Chủ nhà hàng được phép thêm nhân sự và tạo tài khoản đăng nhập mới.'),
  async (req: AuthedRequest, res: Response) => {
    try {
      await withMutationLock(async () => {
        const result = createStaffAccountInSnapshot(
          getCurrentSnapshot(),
          (req.body ?? {}) as CreateStaffAccountInput,
        );

        if (!result.ok) {
          res.status(result.statusCode).json({
            error: {
              code: result.code,
              message: result.message,
              details: result.fieldErrors,
            },
          });
          return;
        }

        await persistSnapshotToMySql(result.nextSnapshot);
        emitStateUpdated(result.nextSnapshot, { actionType: 'CREATE_STAFF_ACCOUNT' });

        const safeAccount = { ...result.account, mat_khau_hash: '••••••••' };
        logJson('INFO', 'Owner created new staff profile and login account', {
          requestId: req.requestId,
          createdBy: req.authUser?.ten_dang_nhap,
          maNhanVien: result.staff.ma_nhan_vien,
          maTaiKhoan: result.account.ma_tai_khoan,
          username: result.account.ten_dang_nhap,
          maVaiTro: result.account.ma_vai_tro,
        });

        res.status(201).json({
          data: {
            staff: result.staff,
            account: safeAccount,
          },
        });
      });
    } catch (err) {
      logJson('ERROR', 'Failed to create staff account on /api/v1/staff', {
        requestId: req.requestId,
        error: err instanceof Error ? err.message : String(err),
      });
      res.status(500).json({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Không thể tạo tài khoản nhân sự lúc này. Vui lòng thử lại.',
        },
      });
    }
  },
);

// 3. Lấy Snapshot 27 bảng (Tự động lọc theo quyền RBAC của Bearer Token)
app.get('/api/v1/state', (req: AuthedRequest, res: Response) => {
  const role = req.authUser?.role ?? null;
  const snapshot = getCurrentSnapshot();
  const safeSnapshot = sanitizeSnapshotForRole(snapshot, role);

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

// 4. API Độc quyền Chủ nhà hàng: Xem Sổ quỹ Dòng tiền & Lãi/Lỗ (Chặn 401/403 - FR-19, FR-23)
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

// 5. API Kiểm tra chốt chặn Thu ngân Read-only (Chặn 403 nếu Thu ngân gọi API sửa món - FR-17)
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

// ============================================================================
// 5b. REST API NGHIỆP VỤ CHI TIẾT (TÁCH KHỎI /api/v1/sync ĐỂ TRÁNH GHI ĐÈ SNAPSHOT)
// ============================================================================
async function executeRestMutation<T>(
  req: AuthedRequest,
  res: Response,
  operation: (snapshot: DatabaseSnapshot, actor: AuthUser) => RestOpResult<T>,
): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({
      error: {
        code: 'AUTH_REQUIRED_401',
        message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
      },
    });
    return;
  }

  const authActor = req.authUser;
  try {
    await withMutationLock(async () => {
      const result = operation(getCurrentSnapshot(), authActor);
      if (!result.ok) {
        logJson('WARN', 'REST mutation rejected', {
          requestId: req.requestId,
          path: req.path,
          method: req.method,
          role: authActor.role,
          code: result.code,
          status: result.statusCode,
        });
        res.status(result.statusCode).json({
          error: { code: result.code, message: result.message },
        });
        return;
      }

      await persistSnapshotToMySql(result.nextSnapshot);
      emitStateUpdated(result.nextSnapshot, { actionType: result.actionType });

      const safeSnapshot = sanitizeSnapshotForRole(result.nextSnapshot, authActor.role);
      logJson('INFO', 'REST mutation persisted', {
        requestId: req.requestId,
        path: req.path,
        method: req.method,
        actionType: result.actionType,
        actor: authActor.ten_dang_nhap,
        role: authActor.role,
      });

      res.status(result.statusCode).json({
        data: {
          snapshot: safeSnapshot,
          actionType: result.actionType,
          message: result.message,
          resultData: result.resultData,
        },
      });
    });
  } catch (err) {
    logJson('ERROR', 'Unhandled REST mutation error', {
      requestId: req.requestId,
      path: req.path,
      method: req.method,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Không thể lưu thay đổi lên máy chủ lúc này. Vui lòng thử lại.',
      },
    });
  }
}

// Khu vực (Areas CRUD)
app.post('/api/v1/areas', requireAuth, (req: AuthedRequest, res: Response) => {
  void executeRestMutation(req, res, (snap, actor) =>
    addAreaInSnapshot(snap, actor, (req.body ?? {}) as AreaInput),
  );
});

app.patch('/api/v1/areas/:maKhuVuc', requireAuth, (req: AuthedRequest, res: Response) => {
  void executeRestMutation(req, res, (snap, actor) =>
    updateAreaInSnapshot(snap, actor, req.params.maKhuVuc, (req.body ?? {}) as AreaInput),
  );
});

app.delete('/api/v1/areas/:maKhuVuc', requireAuth, (req: AuthedRequest, res: Response) => {
  void executeRestMutation(req, res, (snap, actor) =>
    deleteAreaInSnapshot(snap, actor, req.params.maKhuVuc),
  );
});

// Bàn ăn (Tables CRUD)
app.post('/api/v1/tables', requireAuth, (req: AuthedRequest, res: Response) => {
  void executeRestMutation(req, res, (snap, actor) =>
    addTableInSnapshot(snap, actor, (req.body ?? {}) as TableInput),
  );
});

app.patch('/api/v1/tables/:maBan', requireAuth, (req: AuthedRequest, res: Response) => {
  void executeRestMutation(req, res, (snap, actor) =>
    updateTableInSnapshot(snap, actor, req.params.maBan, (req.body ?? {}) as TableInput),
  );
});

app.delete('/api/v1/tables/:maBan', requireAuth, (req: AuthedRequest, res: Response) => {
  void executeRestMutation(req, res, (snap, actor) =>
    deleteTableInSnapshot(snap, actor, req.params.maBan),
  );
});

// Đặt bàn — Hủy phiếu kèm tùy chọn hoàn tiền cọc
app.post('/api/v1/reservations/:maPhieuDat/cancel', requireAuth, (req: AuthedRequest, res: Response) => {
  void executeRestMutation(req, res, (snap, actor) =>
    cancelReservationInSnapshot(
      snap,
      actor,
      req.params.maPhieuDat,
      (req.body ?? {}) as CancelReservationInput,
    ),
  );
});

// Nhân sự — Thêm/Sửa hồ sơ NV, Khung ca & Chốt bảng lương tháng
app.post('/api/v1/hr/staff', requireAuth, (req: AuthedRequest, res: Response) => {
  void executeRestMutation(req, res, (snap, actor) =>
    upsertStaffInSnapshot(snap, actor, (req.body ?? {}) as UpsertStaffInput),
  );
});

app.patch('/api/v1/hr/staff/:maNhanVien', requireAuth, (req: AuthedRequest, res: Response) => {
  void executeRestMutation(req, res, (snap, actor) =>
    upsertStaffInSnapshot(snap, actor, (req.body ?? {}) as UpsertStaffInput, req.params.maNhanVien),
  );
});

app.post('/api/v1/hr/shift-definitions', requireAuth, (req: AuthedRequest, res: Response) => {
  void executeRestMutation(req, res, (snap, actor) =>
    upsertShiftDefinitionInSnapshot(snap, actor, (req.body ?? {}) as UpsertShiftDefinitionInput),
  );
});

app.post('/api/v1/hr/payroll/settle', requireAuth, (req: AuthedRequest, res: Response) => {
  void executeRestMutation(req, res, (snap, actor) =>
    settleMonthlyPayrollInSnapshot(snap, actor, (req.body ?? {}) as SettlePayrollInput),
  );
});

// Chủ nhà hàng — Ghi sổ quỹ tay, Trả công nợ NCC, Kiểm kê tồn kho, Cập nhật tài khoản
app.post('/api/v1/owner/cashflow', requireAuth, (req: AuthedRequest, res: Response) => {
  void executeRestMutation(req, res, (snap, actor) =>
    recordCashflowEntryInSnapshot(snap, actor, (req.body ?? {}) as ManualCashflowInput),
  );
});

app.post('/api/v1/owner/suppliers', requireAuth, (req: AuthedRequest, res: Response) => {
  void executeRestMutation(req, res, (snap, actor) =>
    createSupplierInSnapshot(snap, actor, (req.body ?? {}) as CreateSupplierInput),
  );
});

app.post(
  '/api/v1/owner/suppliers/:maNhaCungCap/pay-debt',
  requireAuth,
  (req: AuthedRequest, res: Response) => {
    void executeRestMutation(req, res, (snap, actor) =>
      paySupplierDebtInSnapshot(
        snap,
        actor,
        req.params.maNhaCungCap,
        (req.body ?? {}) as PaySupplierDebtInput,
      ),
    );
  },
);

app.post('/api/v1/owner/inventory/adjust', requireAuth, (req: AuthedRequest, res: Response) => {
  void executeRestMutation(req, res, (snap, actor) =>
    adjustInventoryStockInSnapshot(snap, actor, (req.body ?? {}) as AdjustInventoryInput),
  );
});

app.patch('/api/v1/accounts/:maTaiKhoan', requireAuth, (req: AuthedRequest, res: Response) => {
  void executeRestMutation(req, res, (snap, actor) =>
    updateAccountInSnapshot(
      snap,
      actor,
      req.params.maTaiKhoan,
      (req.body ?? {}) as UpdateAccountInput,
    ),
  );
});

// 6. Đồng bộ Snapshot 27 bảng xuống MySQL & Broadcast qua Socket.io tới mọi thiết bị
app.post('/api/v1/sync', async (req: AuthedRequest, res: Response) => {
  try {
    const { snapshot, actionType, tingAlert } = req.body as {
      snapshot: DatabaseSnapshot;
      actionType?: string;
      tingAlert?: TingNotification;
    };

    if (!snapshot || !snapshot.tbl_ban) {
      res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Invalid 27-table database snapshot payload' },
      });
      return;
    }

    await withMutationLock(async () => {
      // Bảo vệ các bảng nhạy cảm trên server & giữ đúng giá vốn + bút toán hợp lệ
      const serverCurrent = getCurrentSnapshot();
      const role = req.authUser?.role ?? null;
      const merged = mergeClientSnapshotForSync(serverCurrent, snapshot, role);

      await persistSnapshotToMySql(merged);
      emitStateUpdated(merged, { actionType, tingAlert });
    });

    res.json({
      status: 'synced',
      db: getDbConnectionStatus(),
    });
  } catch (err) {
    logJson('ERROR', 'Failed to sync state on /api/v1/sync', {
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json({
      error: { code: 'INTERNAL_ERROR', message: 'Could not persist snapshot' },
    });
  }
});

// 7. Khôi phục dữ liệu mẫu gốc 27 bảng (Độc quyền Chủ nhà hàng)
app.post(
  '/api/v1/reset',
  requireRole(['Owner'], 'Chỉ Chủ nhà hàng được phép khôi phục dữ liệu mẫu hệ thống.'),
  async (_req: Request, res: Response) => {
    const safeFresh = await withMutationLock(async () => {
      const fresh = await resetDatabaseToSeed();
      emitStateUpdated(fresh, { actionType: 'RESET_SEED_DATA' });
      return sanitizeSnapshotForRole(fresh, 'Owner');
    });
    res.json({ status: 'reset_complete', data: safeFresh });
  },
);

// ============================================================================
// SOCKET.IO REALTIME HUB (Phục vụ ↔ Bếp KDS ↔ Thu ngân ↔ Mobile QR)
// ============================================================================
io.on('connection', (socket) => {
  const handshakeAuth = socket.handshake?.auth as { token?: string; role?: string } | undefined;
  if (handshakeAuth?.token) {
    const verified = verifyAuthToken(String(handshakeAuth.token));
    const curSnap = getCurrentSnapshot();
    const acc = verified
      ? curSnap.tbl_tai_khoan.find((tk) => tk.ma_tai_khoan === verified.ma_tai_khoan)
      : undefined;
    const staff = acc
      ? curSnap.tbl_nhan_vien.find((nv) => nv.ma_nhan_vien === acc.ma_nhan_vien)
      : undefined;
    const roleRow = acc
      ? curSnap.tbl_vai_tro.find((r) => r.ma_vai_tro === acc.ma_vai_tro)
      : undefined;
    socket.data.socketRole =
      verified && acc && !acc.trang_thai_khoa && staff?.trang_thai_lam_viec !== 'DaNghiViec' && roleRow
        ? roleRow.ten_vai_tro
        : 'GuestQR';
  } else {
    socket.data.socketRole = 'GuestQR';
  }

  socket.on('acrms:push_update', async (payload: {
    snapshot: DatabaseSnapshot;
    actionType?: string;
    tingAlert?: TingNotification;
  }) => {
    if (payload?.snapshot?.tbl_ban) {
      await withMutationLock(async () => {
        const serverCurrent = getCurrentSnapshot();
        const socketRole = (socket.data?.socketRole as RoleCode | undefined) ?? 'GuestQR';
        const safeMerge = mergeClientSnapshotForSync(serverCurrent, payload.snapshot, socketRole);
        await persistSnapshotToMySql(safeMerge);
        emitStateUpdated(
          safeMerge,
          { actionType: payload.actionType, tingAlert: payload.tingAlert },
          socket.id,
        );
      });
    }
  });
});

// ============================================================================
// PHỤC VỤ GIAO DIỆN REACT BUILD TĨNH TRÊN RENDER (UNIFIED WEB SERVICE)
// ============================================================================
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

const PORT = Number(process.env.PORT || 4000);

initDatabaseEngine().then((dbInfo) => {
  if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
    logJson('WARN', 'JWT_SECRET is not set in production; using ephemeral per-process secret');
  }
  server.listen(PORT, () => {
    logJson('INFO', `AC-RMS Full-Stack Server (Express + Socket.io + MySQL 3NF) running on port ${PORT}`, {
      port: PORT,
      databaseMode: dbInfo.mode,
      tables: dbInfo.tables,
    });
  });
});
