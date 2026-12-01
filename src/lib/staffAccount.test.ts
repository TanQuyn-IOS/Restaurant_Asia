import { describe, it, expect } from 'vitest';
import { INITIAL_DATABASE_SNAPSHOT } from '@/data/seedData';
import { authenticateStaffFromSnapshot } from './auth';
import {
  createStaffAccountInSnapshot,
  generateNextAccountId,
  generateNextStaffId,
  type CreateStaffAccountInput,
} from './staffAccount';

function buildValidInput(overrides: Partial<CreateStaffAccountInput> = {}): CreateStaffAccountInput {
  return {
    ho_ten: 'Trần Minh Khôi',
    so_dien_thoai: '0905888999',
    cccd: '048200088999',
    ngay_sinh: '2001-06-15',
    ma_vai_tro: 'ROLE-WAITSTAFF',
    luong_co_ban_ca: 220000,
    ten_dang_nhap: 'waiter.khoi',
    mat_khau: 'Khoi@2026',
    xac_nhan_mat_khau: 'Khoi@2026',
    ...overrides,
  };
}

describe('Staff & Account Creation (Owner RBAC)', () => {
  it('creates a new staff record + hashed login account and allows immediate login', () => {
    const fixedDate = new Date(2026, 10, 30, 19, 15, 0);
    const result = createStaffAccountInSnapshot(
      INITIAL_DATABASE_SNAPSHOT,
      buildValidInput({ ten_dang_nhap: '  Waiter.Khoi  ', so_dien_thoai: '0905-888-999' }),
      fixedDate,
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.staff.ma_nhan_vien).toBe('NV-PV03');
    expect(result.staff.chuc_vu).toBe('PhucVu');
    expect(result.staff.so_dien_thoai).toBe('0905888999');
    expect(result.staff.trang_thai_lam_viec).toBe('DangLamViec');

    expect(result.account.ma_tai_khoan).toBe('TK-08');
    expect(result.account.ten_dang_nhap).toBe('waiter.khoi');
    expect(result.account.ma_nhan_vien).toBe('NV-PV03');
    expect(result.account.ma_vai_tro).toBe('ROLE-WAITSTAFF');
    expect(result.account.trang_thai_khoa).toBe(false);
    expect(result.account.mat_khau_hash.startsWith('sha256$')).toBe(true);
    expect(result.account.mat_khau_hash).not.toContain('Khoi@2026');

    const loginOk = authenticateStaffFromSnapshot(
      result.nextSnapshot,
      'waiter.khoi',
      'Khoi@2026',
    );
    expect(loginOk.ok).toBe(true);
    if (loginOk.ok) {
      expect(loginOk.user.role).toBe('Waitstaff');
      expect(loginOk.user.ma_nhan_vien).toBe('NV-PV03');
    }

    const loginBad = authenticateStaffFromSnapshot(result.nextSnapshot, 'waiter.khoi', 'wrongpass');
    expect(loginBad.ok).toBe(false);
  });

  it('returns 400 validation errors for invalid profile or credential fields', () => {
    const result = createStaffAccountInSnapshot(
      INITIAL_DATABASE_SNAPSHOT,
      buildValidInput({
        ho_ten: 'A',
        so_dien_thoai: '123',
        cccd: '12345',
        ngay_sinh: '2020-01-01',
        ma_vai_tro: 'ROLE-UNKNOWN',
        luong_co_ban_ca: -5000,
        ten_dang_nhap: 'bad user!',
        mat_khau: '123',
        xac_nhan_mat_khau: '456',
      }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.statusCode).toBe(400);
    expect(result.code).toBe('VALIDATION_ERROR');
    expect(result.fieldErrors.ho_ten).toBeTruthy();
    expect(result.fieldErrors.so_dien_thoai).toBeTruthy();
    expect(result.fieldErrors.cccd).toBeTruthy();
    expect(result.fieldErrors.ngay_sinh).toBeTruthy();
    expect(result.fieldErrors.ma_vai_tro).toBeTruthy();
    expect(result.fieldErrors.luong_co_ban_ca).toBeTruthy();
    expect(result.fieldErrors.ten_dang_nhap).toBeTruthy();
    expect(result.fieldErrors.mat_khau).toBeTruthy();
    expect(result.fieldErrors.xac_nhan_mat_khau).toBeTruthy();
  });

  it('returns 409 conflict when username, phone, or CCCD already exists', () => {
    const existingStaff = INITIAL_DATABASE_SNAPSHOT.tbl_nhan_vien[0];
    const existingAcc = INITIAL_DATABASE_SNAPSHOT.tbl_tai_khoan[0];

    const result = createStaffAccountInSnapshot(
      INITIAL_DATABASE_SNAPSHOT,
      buildValidInput({
        ten_dang_nhap: existingAcc.ten_dang_nhap.toUpperCase(),
        so_dien_thoai: existingStaff.so_dien_thoai,
        cccd: existingStaff.cccd,
      }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.statusCode).toBe(409);
    expect(result.code).toBe('DUPLICATE_ENTRY');
    expect(result.fieldErrors.ten_dang_nhap).toBeTruthy();
    expect(result.fieldErrors.so_dien_thoai).toBeTruthy();
    expect(result.fieldErrors.cccd).toBeTruthy();
  });

  it('generates sequential non-colliding staff and account IDs across roles', () => {
    expect(generateNextStaffId(['NV-BEP01', 'NV-BEP03'], 'Kitchen')).toBe('NV-BEP04');
    expect(generateNextStaffId(['NV-OWNER'], 'Owner')).toBe('NV-OWN01');
    expect(generateNextAccountId(['TK-01', 'TK-07', 'TK-10'])).toBe('TK-11');
  });
});
