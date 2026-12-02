import { describe, expect, it } from 'vitest';
import { INITIAL_DATABASE_SNAPSHOT } from '../src/data/seedData';
import { verifyPasswordAgainstHash, type AuthUser } from '../src/lib/auth';
import type { DatabaseSnapshot } from '../src/types/database';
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
} from './restOperations';

function cloneSnap(): DatabaseSnapshot {
  return JSON.parse(JSON.stringify(INITIAL_DATABASE_SNAPSHOT)) as DatabaseSnapshot;
}

const OWNER_ACTOR: AuthUser = {
  ma_tai_khoan: 'TK-01',
  ten_dang_nhap: 'owner.quyn',
  ma_nhan_vien: 'NV-01',
  ho_ten: 'Lê Tấn Quyn',
  role: 'Owner',
  ma_vai_tro: 'VT-OWNER',
};

const MANAGER_ACTOR: AuthUser = {
  ma_tai_khoan: 'TK-02',
  ten_dang_nhap: 'manager.thang',
  ma_nhan_vien: 'NV-02',
  ho_ten: 'Trần Quốc Thắng',
  role: 'Manager',
  ma_vai_tro: 'VT-MANAGER',
};

const HR_ACTOR: AuthUser = {
  ma_tai_khoan: 'TK-06',
  ten_dang_nhap: 'hr.trang',
  ma_nhan_vien: 'NV-06',
  ho_ten: 'Võ Thị Trang',
  role: 'HR',
  ma_vai_tro: 'VT-HR',
};

const WAITER_ACTOR: AuthUser = {
  ma_tai_khoan: 'TK-03',
  ten_dang_nhap: 'waiter.thien',
  ma_nhan_vien: 'NV-03',
  ho_ten: 'Nguyễn Văn Thiện',
  role: 'Waitstaff',
  ma_vai_tro: 'VT-WAITSTAFF',
};

describe('Backend REST Operations — Areas, Tables & Reservations', () => {
  it('allows Manager to add, update, and delete an empty area and blocks deleting an area with tables', () => {
    const snap = cloneSnap();
    const added = addAreaInSnapshot(snap, MANAGER_ACTOR, {
      ma_khu_vuc: 'KV-SANVUON',
      ten_khu_vuc: 'Sân Vườn Đèn Lồng',
      suc_chua_toi_da: 40,
      mo_ta: 'Không gian ngoài trời',
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.statusCode).toBe(201);

    const updated = updateAreaInSnapshot(added.nextSnapshot, MANAGER_ACTOR, 'KV-SANVUON', {
      ten_khu_vuc: 'Sân Vườn Đèn Lồng Tầng 2',
      suc_chua_toi_da: 48,
      trang_thai: 'BaoTri',
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.resultData?.trang_thai).toBe('BaoTri');

    // Area with existing tables cannot be deleted
    const firstExistingAreaId = snap.tbl_ban[0].ma_khu_vuc;
    const blocked = deleteAreaInSnapshot(updated.nextSnapshot, MANAGER_ACTOR, firstExistingAreaId);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.statusCode).toBe(409);

    // Area with active/reserved tables cannot be switched to BaoTri
    const activeTableAreaId = snap.tbl_ban.find((b) => b.trang_thai_ban !== 'Trong')!.ma_khu_vuc;
    const baoTriBlocked = updateAreaInSnapshot(
      updated.nextSnapshot,
      MANAGER_ACTOR,
      activeTableAreaId,
      {
        ten_khu_vuc: 'Sảnh Đang Bận',
        suc_chua_toi_da: 60,
        trang_thai: 'BaoTri',
      },
    );
    expect(baoTriBlocked.ok).toBe(false);
    if (!baoTriBlocked.ok) expect(baoTriBlocked.statusCode).toBe(409);

    // Empty area deletes cleanly
    const deleted = deleteAreaInSnapshot(updated.nextSnapshot, MANAGER_ACTOR, 'KV-SANVUON');
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(deleted.nextSnapshot.tbl_khu_vuc.some((k) => k.ma_khu_vuc === 'KV-SANVUON')).toBe(false);
  });

  it('allows Manager to add, update, and delete a fresh table while blocking Waitstaff and in-use tables', () => {
    const snap = cloneSnap();
    const denied = addTableInSnapshot(snap, WAITER_ACTOR, {
      ten_ban: 'Bàn Thử',
      ma_khu_vuc: snap.tbl_khu_vuc[0].ma_khu_vuc,
      loai_ban: 'Thuong',
      so_ghe: 4,
    });
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.statusCode).toBe(403);

    const created = addTableInSnapshot(snap, MANAGER_ACTOR, {
      ma_ban: 'B-TEST99',
      ten_ban: 'Bàn Sân Vườn 99',
      ma_khu_vuc: snap.tbl_khu_vuc[0].ma_khu_vuc,
      loai_ban: 'VIP',
      so_ghe: 8,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const updated = updateTableInSnapshot(created.nextSnapshot, MANAGER_ACTOR, 'B-TEST99', {
      ten_ban: 'Bàn Sân Vườn 99B',
      ma_khu_vuc: snap.tbl_khu_vuc[0].ma_khu_vuc,
      loai_ban: 'BanDai',
      so_ghe: 10,
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.resultData?.so_ghe).toBe(10);

    const delOk = deleteTableInSnapshot(updated.nextSnapshot, MANAGER_ACTOR, 'B-TEST99');
    expect(delOk.ok).toBe(true);

    // Table with active session or history must be blocked (409)
    const busyTable = snap.tbl_ban.find((b) => b.trang_thai_ban !== 'Trong');
    if (busyTable) {
      const delBusy = deleteTableInSnapshot(snap, OWNER_ACTOR, busyTable.ma_ban);
      expect(delBusy.ok).toBe(false);
      if (!delBusy.ok) expect(delBusy.statusCode).toBe(409);

      // Moving an occupied/reserved table to another area must also be blocked (409)
      const otherArea = snap.tbl_khu_vuc.find((k) => k.ma_khu_vuc !== busyTable.ma_khu_vuc);
      if (otherArea) {
        const moveBusy = updateTableInSnapshot(snap, OWNER_ACTOR, busyTable.ma_ban, {
          ten_ban: busyTable.ten_ban,
          ma_khu_vuc: otherArea.ma_khu_vuc,
          loai_ban: busyTable.loai_ban,
          so_ghe: busyTable.so_ghe,
        });
        expect(moveBusy.ok).toBe(false);
        if (!moveBusy.ok) expect(moveBusy.statusCode).toBe(409);
      }
    }
  });

  it('cancels an active reservation, frees table, and appends deposit refund to ledger when requested', () => {
    const snap = cloneSnap();
    const activeRes = snap.tbl_phieu_dat_ban.find((p) => p.trang_thai_dat === 'DaNhan');
    expect(activeRes).toBeDefined();
    if (!activeRes) return;
    activeRes.tien_dat_coc = 500_000;
    const prevLedgerLen = snap.tbl_so_quy_dong_tien.length;

    const result = cancelReservationInSnapshot(snap, WAITER_ACTOR, activeRes.ma_phieu_dat, {
      refundDeposit: true,
      hinh_thuc_quy: 'TienMat',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const updatedRes = result.nextSnapshot.tbl_phieu_dat_ban.find(
      (p) => p.ma_phieu_dat === activeRes.ma_phieu_dat,
    );
    expect(updatedRes?.trang_thai_dat).toBe('DaHuy');
    expect(result.resultData?.refundedAmount).toBe(500_000);
    expect(result.nextSnapshot.tbl_so_quy_dong_tien).toHaveLength(prevLedgerLen + 1);
    const refundEntry =
      result.nextSnapshot.tbl_so_quy_dong_tien[result.nextSnapshot.tbl_so_quy_dong_tien.length - 1];
    expect(refundEntry.loai_thu_chi).toBe('ChiVanHanhKhac');
    expect(refundEntry.so_tien).toBe(500_000);
  });
});

describe('Backend REST Operations — HR Staff, Shift Definitions & Payroll', () => {
  it('upserts staff profiles and shift definitions while blocking creating Owner position', () => {
    const snap = cloneSnap();
    const blockOwner = upsertStaffInSnapshot(snap, HR_ACTOR, {
      ho_ten: 'Giả Mạo Chủ',
      so_dien_thoai: '0911222333',
      cccd: '048099001122',
      ngay_sinh: '1995-05-10',
      chuc_vu: 'ChuNhaHang',
      luong_co_ban_ca: 500_000,
    });
    expect(blockOwner.ok).toBe(false);
    if (!blockOwner.ok) expect(blockOwner.statusCode).toBe(403);

    const createdStaff = upsertStaffInSnapshot(snap, HR_ACTOR, {
      ho_ten: 'Phạm Minh Khôi',
      so_dien_thoai: '0911222333',
      cccd: '048099001122',
      ngay_sinh: '1999-04-20',
      chuc_vu: 'PhucVu',
      luong_co_ban_ca: 240_000,
    });
    expect(createdStaff.ok).toBe(true);
    if (!createdStaff.ok || !createdStaff.resultData) return;

    const updatedStaff = upsertStaffInSnapshot(
      createdStaff.nextSnapshot,
      HR_ACTOR,
      {
        ho_ten: 'Phạm Minh Khôi (Tổ trưởng)',
        so_dien_thoai: '0911222333',
        cccd: '048099001122',
        ngay_sinh: '1999-04-20',
        chuc_vu: 'PhucVu',
        luong_co_ban_ca: 280_000,
      },
      createdStaff.resultData.ma_nhan_vien,
    );
    expect(updatedStaff.ok).toBe(true);
    if (!updatedStaff.ok) return;
    expect(updatedStaff.resultData?.luong_co_ban_ca).toBe(280_000);

    const shiftRes = upsertShiftDefinitionInSnapshot(updatedStaff.nextSnapshot, HR_ACTOR, {
      ma_ca: 'CA-GAY',
      ten_ca: 'Ca Gãy Trưa-Tối',
      gio_bat_dau: '10:30',
      gio_ket_thuc: '14:30',
      he_so_luong_ca: 1.25,
      mo_ta: 'Hỗ trợ giờ cao điểm',
    });
    expect(shiftRes.ok).toBe(true);
    if (!shiftRes.ok) return;
    expect(shiftRes.resultData?.gio_bat_dau).toBe('10:30:00');

    // HR cannot change position of staff who already has a login account (prevents RBAC drift)
    const staffWithAcc = snap.tbl_nhan_vien.find((nv) => nv.ma_nhan_vien === 'NV-PV01')!;
    const hrEscalate = upsertStaffInSnapshot(
      snap,
      HR_ACTOR,
      {
        ho_ten: staffWithAcc.ho_ten,
        so_dien_thoai: staffWithAcc.so_dien_thoai,
        cccd: staffWithAcc.cccd,
        ngay_sinh: staffWithAcc.ngay_sinh,
        chuc_vu: 'QuanLy',
        luong_co_ban_ca: staffWithAcc.luong_co_ban_ca,
      },
      staffWithAcc.ma_nhan_vien,
    );
    expect(hrEscalate.ok).toBe(false);
    if (!hrEscalate.ok) expect(hrEscalate.statusCode).toBe(403);

    // Owner changing position + setting DaNghiViec syncs role & auto-locks linked account
    const ownerStaffEdit = upsertStaffInSnapshot(
      snap,
      OWNER_ACTOR,
      {
        ho_ten: staffWithAcc.ho_ten,
        so_dien_thoai: staffWithAcc.so_dien_thoai,
        cccd: staffWithAcc.cccd,
        ngay_sinh: staffWithAcc.ngay_sinh,
        chuc_vu: 'ThuNgan',
        luong_co_ban_ca: staffWithAcc.luong_co_ban_ca,
        trang_thai_lam_viec: 'DaNghiViec',
      },
      staffWithAcc.ma_nhan_vien,
    );
    expect(ownerStaffEdit.ok).toBe(true);
    if (!ownerStaffEdit.ok) return;
    const syncedAcc = ownerStaffEdit.nextSnapshot.tbl_tai_khoan.find(
      (tk) => tk.ma_nhan_vien === 'NV-PV01',
    );
    expect(syncedAcc?.ma_vai_tro).toBe('ROLE-CASHIER');
    expect(syncedAcc?.trang_thai_khoa).toBe(true);
  });

  it('settles unpaid monthly payroll and records a ChiLuong entry in cashbook', () => {
    const snap = cloneSnap();
    // Ensure at least one unpaid record for 2026-11
    snap.tbl_bang_luong.forEach((b) => {
      if (b.thang_nam === '2026-11') b.ngay_chi_tra = null;
    });
    const prevLedgerLen = snap.tbl_so_quy_dong_tien.length;

    const settled = settleMonthlyPayrollInSnapshot(
      snap,
      OWNER_ACTOR,
      {
        thang_nam: '2026-11',
        hinh_thuc_quy: 'TaiKhoanNganHang',
      },
      '2026-11-24',
    );
    expect(settled.ok).toBe(true);
    if (!settled.ok) return;
    expect(settled.resultData?.settledCount).toBeGreaterThan(0);
    expect(settled.resultData?.totalDisbursed).toBeGreaterThan(0);
    expect(settled.nextSnapshot.tbl_so_quy_dong_tien).toHaveLength(prevLedgerLen + 1);
    const lastTx =
      settled.nextSnapshot.tbl_so_quy_dong_tien[
        settled.nextSnapshot.tbl_so_quy_dong_tien.length - 1
      ];
    expect(lastTx.loai_thu_chi).toBe('ChiLuong');

    // Re-settling the same month returns 409
    const duplicate = settleMonthlyPayrollInSnapshot(settled.nextSnapshot, OWNER_ACTOR, {
      thang_nam: '2026-11',
    });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.statusCode).toBe(409);
  });
});

describe('Backend REST Operations — Owner Exclusive Finance, Inventory & Accounts', () => {
  it('blocks Manager (403) and lets Owner record cashflow, pay supplier debt, and adjust stock', () => {
    const snap = cloneSnap();

    expect(
      recordCashflowEntryInSnapshot(snap, MANAGER_ACTOR, {
        loai_thu_chi: 'ChiVanHanhKhac',
        so_tien: 300_000,
        hinh_thuc_quy: 'TienMat',
        dien_giai: 'Tiền điện nước',
      }).ok,
    ).toBe(false);

    const manual = recordCashflowEntryInSnapshot(snap, OWNER_ACTOR, {
      loai_thu_chi: 'ChiVanHanhKhac',
      so_tien: 350_000,
      hinh_thuc_quy: 'TienMat',
      dien_giai: 'Mua hoa trang trí sảnh VIP',
    });
    expect(manual.ok).toBe(true);
    if (!manual.ok) return;

    const supplierWithDebt = manual.nextSnapshot.tbl_nha_cung_cap.find(
      (s) => Number(s.cong_no_hien_tai) > 0,
    );
    expect(supplierWithDebt).toBeDefined();
    if (!supplierWithDebt) return;
    const payAmt = Math.min(500_000, Number(supplierWithDebt.cong_no_hien_tai));

    const overpay = paySupplierDebtInSnapshot(
      manual.nextSnapshot,
      OWNER_ACTOR,
      supplierWithDebt.ma_nha_cung_cap,
      {
        so_tien: Number(supplierWithDebt.cong_no_hien_tai) + 100_000,
        hinh_thuc_quy: 'TaiKhoanNganHang',
      },
    );
    expect(overpay.ok).toBe(false);
    if (!overpay.ok) expect(overpay.statusCode).toBe(400);

    const paid = paySupplierDebtInSnapshot(
      manual.nextSnapshot,
      OWNER_ACTOR,
      supplierWithDebt.ma_nha_cung_cap,
      {
        so_tien: payAmt,
        hinh_thuc_quy: 'TaiKhoanNganHang',
      },
    );
    expect(paid.ok).toBe(true);
    if (!paid.ok) return;
    expect(paid.resultData?.remainingDebt).toBe(
      Math.round(Number(supplierWithDebt.cong_no_hien_tai)) - payAmt,
    );

    const firstIng = paid.nextSnapshot.tbl_nguyen_lieu[0];
    const adj = adjustInventoryStockInSnapshot(paid.nextSnapshot, OWNER_ACTOR, {
      ma_nguyen_lieu: firstIng.ma_nguyen_lieu,
      so_luong_ton_kho: 14.5,
      nguong_ton_toi_thieu: 6,
      ly_do: 'Kiểm kê cuối ngày',
    });
    expect(adj.ok).toBe(true);
    if (!adj.ok) return;
    expect(adj.resultData?.newQty).toBe(14.5);
  });

  it('enforces RBAC & Owner protection when updating staff accounts', () => {
    const snap = cloneSnap();
    const ownerRole = snap.tbl_vai_tro.find((r) => r.ten_vai_tro === 'Owner');
    const cashierRole = snap.tbl_vai_tro.find((r) => r.ten_vai_tro === 'Cashier');
    const waiterAcc = snap.tbl_tai_khoan.find((tk) => tk.ten_dang_nhap === 'waiter.thien');
    expect(ownerRole && cashierRole && waiterAcc).toBeTruthy();
    if (!ownerRole || !cashierRole || !waiterAcc) return;

    // Cannot promote anyone to Owner
    const promote = updateAccountInSnapshot(snap, OWNER_ACTOR, waiterAcc.ma_tai_khoan, {
      ma_vai_tro: ownerRole.ma_vai_tro,
    });
    expect(promote.ok).toBe(false);
    if (!promote.ok) expect(promote.statusCode).toBe(403);

    // Cannot self-lock or self-demote
    const selfLock = updateAccountInSnapshot(snap, OWNER_ACTOR, OWNER_ACTOR.ma_tai_khoan, {
      trang_thai_khoa: true,
    });
    expect(selfLock.ok).toBe(false);

    // Valid role change + password reset by Owner
    const updated = updateAccountInSnapshot(snap, OWNER_ACTOR, waiterAcc.ma_tai_khoan, {
      ma_vai_tro: cashierRole.ma_vai_tro,
      new_password: 'NewPass2026',
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.resultData?.passwordReset).toBe(true);
    const accAfter = updated.nextSnapshot.tbl_tai_khoan.find(
      (tk) => tk.ma_tai_khoan === waiterAcc.ma_tai_khoan,
    );
    expect(accAfter?.ma_vai_tro).toBe(cashierRole.ma_vai_tro);
    expect(accAfter && verifyPasswordAgainstHash('NewPass2026', accAfter.mat_khau_hash)).toBe(true);
  });

  it('allows Owner to create suppliers with auto/custom codes while enforcing RBAC and uniqueness', () => {
    const snap = cloneSnap();
    const initialCount = snap.tbl_nha_cung_cap.length;

    // Non-Owner blocked
    const forbidden = createSupplierInSnapshot(snap, MANAGER_ACTOR, {
      ten_nha_cung_cap: 'Nông Sản Đà Lạt',
      nguoi_lien_he: 'Anh Minh',
      so_dien_thoai: '0905888999',
    });
    expect(forbidden.ok).toBe(false);
    if (!forbidden.ok) expect(forbidden.statusCode).toBe(403);

    // Invalid phone & negative debt rejected
    const badPhone = createSupplierInSnapshot(snap, OWNER_ACTOR, {
      ten_nha_cung_cap: 'Nông Sản Đà Lạt',
      nguoi_lien_he: 'Anh Minh',
      so_dien_thoai: '123',
    });
    expect(badPhone.ok).toBe(false);
    if (!badPhone.ok) expect(badPhone.statusCode).toBe(400);

    const badDebt = createSupplierInSnapshot(snap, OWNER_ACTOR, {
      ten_nha_cung_cap: 'Nông Sản Đà Lạt',
      nguoi_lien_he: 'Anh Minh',
      so_dien_thoai: '0905888999',
      cong_no_hien_tai: -100,
    });
    expect(badDebt.ok).toBe(false);
    if (!badDebt.ok) expect(badDebt.statusCode).toBe(400);

    // Happy path with auto-generated code
    const created = createSupplierInSnapshot(snap, OWNER_ACTOR, {
      ten_nha_cung_cap: 'Công ty Nông Sản Sạch Đà Lạt',
      nguoi_lien_he: 'Nguyễn Văn Minh',
      so_dien_thoai: '0905 888 999',
      dia_chi: 'Đà Lạt, Lâm Đồng',
      so_tai_khoan: 'ACB - 123456789',
      cong_no_hien_tai: 1_500_000,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.statusCode).toBe(201);
    expect(created.actionType).toBe('CREATE_SUPPLIER');
    expect(created.resultData?.ma_nha_cung_cap).toBe(`NCC-${String(initialCount + 1).padStart(2, '0')}`);
    expect(created.resultData?.so_dien_thoai).toBe('0905888999');
    expect(created.resultData?.cong_no_hien_tai).toBe(1_500_000);
    expect(created.nextSnapshot.tbl_nha_cung_cap).toHaveLength(initialCount + 1);

    // Duplicate phone / name / code rejected with 409
    const dupPhone = createSupplierInSnapshot(created.nextSnapshot, OWNER_ACTOR, {
      ten_nha_cung_cap: 'NCC Khác',
      nguoi_lien_he: 'Chị Lan',
      so_dien_thoai: '0905888999',
    });
    expect(dupPhone.ok).toBe(false);
    if (!dupPhone.ok) expect(dupPhone.statusCode).toBe(409);

    const dupCode = createSupplierInSnapshot(created.nextSnapshot, OWNER_ACTOR, {
      ma_nha_cung_cap: created.resultData!.ma_nha_cung_cap,
      ten_nha_cung_cap: 'NCC Khác 2',
      nguoi_lien_he: 'Chị Lan',
      so_dien_thoai: '0905777666',
    });
    expect(dupCode.ok).toBe(false);
    if (!dupCode.ok) expect(dupCode.statusCode).toBe(409);
  });
});
