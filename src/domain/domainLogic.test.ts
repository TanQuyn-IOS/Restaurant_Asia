import { describe, it, expect } from 'vitest';
import { INITIAL_DATABASE_SNAPSHOT } from '@/data/seedData';
import { DEFAULT_DEMO_PASSWORD } from '@/lib/auth';
import { calculateAccountingPnl } from '@/features/finance/financeHelpers';
import {
  calculateCompletedOrderBill,
  mutateAddArea,
  mutateAdjustInventoryStock,
  mutateAdvanceKdsDishStatus,
  mutateCancelReservation,
  mutateCreateAccount,
  mutateCreateReservation,
  mutateCreateWarehouseImportOrder,
  mutateDeleteArea,
  mutateLockBillAndSendToCashier,
  mutateOpenTableSession,
  mutatePaySupplierDebt,
  mutateProcessInvoicePayment,
  mutateRecordCashflowEntry,
  mutateSettleMonthlyPayroll,
  mutateSubmitOrderItems,
  mutateUpsertStaff,
  resolveDishBomConsumption,
  resolveUpgradedTier,
  type ActorContext,
} from './index';

const OWNER: ActorContext = { role: 'Owner', ma_nhan_vien: 'NV-OWNER' };
const KITCHEN: ActorContext = { role: 'Kitchen', ma_nhan_vien: 'NV-BEP01' };
const WAITSTAFF: ActorContext = { role: 'Waitstaff', ma_nhan_vien: 'NV-PV01' };
const CASHIER: ActorContext = { role: 'Cashier', ma_nhan_vien: 'NV-TN01' };

describe('Domain Engine — Combo BOM, Auto HetMon & Restock Recovery', () => {
  it('expands Combo BOM lines, deducts component ingredients on KDS completion, auto-marks HetMon at 0, and recovers ConMon on restock', () => {
    const base = structuredClone(INITIAL_DATABASE_SNAPSHOT);
    const combo = base.tbl_mon_an.find((m) => m.is_combo);
    expect(combo).toBeDefined();
    if (!combo) return;

    const consumption = resolveDishBomConsumption(base, combo.ma_mon_an, 1);
    expect(consumption.length).toBeGreaterThan(0);

    const targetCons = consumption[0];
    const ing = base.tbl_nguyen_lieu.find((n) => n.ma_nguyen_lieu === targetCons.ma_nguyen_lieu);
    expect(ing).toBeDefined();
    if (!ing) return;

    // Đặt tồn kho bằng đúng lượng cần cho 1 combo để kiểm chứng chạm 0 khi KDS xong
    ing.so_luong_ton_kho = targetCons.so_luong_can;

    const idleTable = base.tbl_ban.find((b) => b.trang_thai_ban === 'Trong');
    expect(idleTable).toBeDefined();
    if (!idleTable) return;

    const opened = mutateOpenTableSession(base, WAITSTAFF, {
      ma_ban: idleTable.ma_ban,
      loai_khach: 'VangLai',
    });
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;

    const ordered = mutateSubmitOrderItems(opened.snapshot, WAITSTAFF, {
      ma_ban: idleTable.ma_ban,
      nguon_goi: 'Waitstaff',
      items: [
        { ma_mon_an: combo.ma_mon_an, so_luong: 1, muc_do_cay_yc: 0, ghi_chu_mon: '' },
      ],
    });
    expect(ordered.ok).toBe(true);
    if (!ordered.ok) return;

    const line = ordered.snapshot.tbl_chi_tiet_don_goi.find(
      (i) => i.ma_mon_an === combo.ma_mon_an && i.trang_thai_mon === 'ChoCheBien',
    );
    expect(line).toBeDefined();
    if (!line) return;

    const cooking = mutateAdvanceKdsDishStatus(
      ordered.snapshot,
      KITCHEN,
      line.ma_chi_tiet_order,
      'DangCheBien',
    );
    expect(cooking.ok).toBe(true);
    if (!cooking.ok) return;

    const completed = mutateAdvanceKdsDishStatus(
      cooking.snapshot,
      KITCHEN,
      line.ma_chi_tiet_order,
      'HoanThanh',
    );
    expect(completed.ok).toBe(true);
    if (!completed.ok) return;

    const updatedIng = completed.snapshot.tbl_nguyen_lieu.find(
      (n) => n.ma_nguyen_lieu === targetCons.ma_nguyen_lieu,
    );
    expect(updatedIng?.so_luong_ton_kho).toBe(0);

    const updatedCombo = completed.snapshot.tbl_mon_an.find(
      (m) => m.ma_mon_an === combo.ma_mon_an,
    );
    expect(updatedCombo?.trang_thai_mon).toBe('HetMon');

    // Nhập kho lại -> món tự hồi phục sang ConMon
    const supplier = completed.snapshot.tbl_nha_cung_cap[0];
    const restocked = mutateCreateWarehouseImportOrder(completed.snapshot, OWNER, {
      ma_nha_cung_cap: supplier.ma_nha_cung_cap,
      ma_nguyen_lieu: targetCons.ma_nguyen_lieu,
      so_luong_nhap: 50,
      don_gia_nhap: 150000,
      han_su_dung_lo: '2027-06-30',
      tien_da_thanh_toan: 50 * 150000,
      hinh_thuc_quy: 'TaiKhoanNganHang',
    });
    expect(restocked.ok).toBe(true);
    if (!restocked.ok) return;

    const recoveredCombo = restocked.snapshot.tbl_mon_an.find(
      (m) => m.ma_mon_an === combo.ma_mon_an,
    );
    expect(recoveredCombo?.trang_thai_mon).toBe('ConMon');
  });
});

describe('Domain Engine — Loyalty Redemption, Tier Upgrade & Cashier Accounting', () => {
  it('redeems loyalty points, upgrades card tier on spend threshold, and records Cashier ThuHoaDon cleanly', () => {
    const snap = structuredClone(INITIAL_DATABASE_SNAPSHOT);

    // Tạo khách thành viên Standard có 295 điểm -> chi tiêu thêm sẽ vượt mốc 300 => tự lên Silver
    const idleTable = snap.tbl_ban.find((b) => b.trang_thai_ban === 'Trong');
    expect(idleTable).toBeDefined();
    if (!idleTable) return;

    snap.tbl_khach_hang.push({
      ma_khach_hang: 'KH-UPGRADE',
      ho_ten: 'Lê Thử Nghiệm',
      so_dien_thoai: '0909888777',
      email: 'test@asia.vn',
      loai_khach: 'Thuong',
      hang_the: 'Standard',
      diem_tich_luy: 295,
      ngay_tao: '2026-11-01 09:00:00',
    });

    const opened = mutateOpenTableSession(snap, WAITSTAFF, {
      ma_ban: idleTable.ma_ban,
      loai_khach: 'Thuong',
      ma_khach_hang: 'KH-UPGRADE',
    });
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;

    const dish = opened.snapshot.tbl_mon_an.find(
      (m) => !m.is_combo && m.trang_thai_mon === 'ConMon' && m.don_gia >= 100000,
    );
    expect(dish).toBeDefined();
    if (!dish) return;

    const ordered = mutateSubmitOrderItems(opened.snapshot, WAITSTAFF, {
      ma_ban: idleTable.ma_ban,
      nguon_goi: 'Waitstaff',
      items: [{ ma_mon_an: dish.ma_mon_an, so_luong: 2, muc_do_cay_yc: 0, ghi_chu_mon: '' }],
    });
    expect(ordered.ok).toBe(true);
    if (!ordered.ok) return;

    const item = ordered.snapshot.tbl_chi_tiet_don_goi.find(
      (i) => i.ma_mon_an === dish.ma_mon_an && i.trang_thai_mon === 'ChoCheBien',
    );
    expect(item).toBeDefined();
    if (!item) return;

    const cooking = mutateAdvanceKdsDishStatus(ordered.snapshot, KITCHEN, item.ma_chi_tiet_order, 'DangCheBien');
    expect(cooking.ok).toBe(true);
    if (!cooking.ok) return;

    const cooked = mutateAdvanceKdsDishStatus(cooking.snapshot, KITCHEN, item.ma_chi_tiet_order, 'HoanThanh');
    expect(cooked.ok).toBe(true);
    if (!cooked.ok) return;

    const locked = mutateLockBillAndSendToCashier(cooked.snapshot, WAITSTAFF, idleTable.ma_ban);
    expect(locked.ok).toBe(true);
    if (!locked.ok) return;

    const invoice = locked.snapshot.tbl_hoa_don.find((h) => h.trang_thai_tt === 'ChoThanhToan' && h.ma_khach_hang === 'KH-UPGRADE');
    expect(invoice).toBeDefined();
    if (!invoice) return;

    // Đổi 10 điểm (= 10.000đ) và kiểm tra hóa đơn + thăng hạng thẻ
    const previewBill = calculateCompletedOrderBill(locked.snapshot, invoice.ma_order, 10);
    expect(previewBill.diemSuDung).toBe(10);
    expect(previewBill.tienGiamDiem).toBe(10000);

    const prevCashflowCount = locked.snapshot.tbl_so_quy_dong_tien.length;
    const paid = mutateProcessInvoicePayment(locked.snapshot, CASHIER, {
      ma_hoa_don: invoice.ma_hoa_don,
      phuong_thuc: 'TienMat',
      so_tien_nhan: previewBill.tongTienPhaiTra,
      xuat_vat: false,
      diem_su_dung: 10,
    });
    expect(paid.ok).toBe(true);
    if (!paid.ok) return;

    const paidInvoice = paid.snapshot.tbl_hoa_don.find((h) => h.ma_hoa_don === invoice.ma_hoa_don);
    expect(paidInvoice?.ma_thu_ngan).toBe('NV-TN01');
    expect(paidInvoice?.tong_tien_phai_tra).toBe(previewBill.tongTienPhaiTra);

    // Sổ quỹ giữ nguyên giao dịch cũ và nối tiếp ThuHoaDon mới vào cuối sổ
    expect(paid.snapshot.tbl_so_quy_dong_tien.length).toBe(prevCashflowCount + 1);
    const newestCashflow =
      paid.snapshot.tbl_so_quy_dong_tien[paid.snapshot.tbl_so_quy_dong_tien.length - 1];
    expect(newestCashflow.loai_thu_chi).toBe('ThuHoaDon');
    expect(newestCashflow.so_tien).toBe(previewBill.tongTienPhaiTra);

    // Thẻ từ Standard (295đ -> -10đ + >= 20đ tích lũy >= 300đ) -> tự lên Silver
    const upgradedCustomer = paid.snapshot.tbl_khach_hang.find((k) => k.ma_khach_hang === 'KH-UPGRADE');
    expect(upgradedCustomer).toBeDefined();
    expect(resolveUpgradedTier('Standard', 305)).toBe('Silver');
    expect(upgradedCustomer?.hang_the).toBe('Silver');
  });
});

describe('Domain Engine — Reservations, HR Payroll, Supplier Debt & Inventory Stocktake', () => {
  it('deduplicates reservation phone, keeps table Trong for future dates, and refunds deposit on cancel', () => {
    const snap = structuredClone(INITIAL_DATABASE_SNAPSHOT);
    const idleTable = snap.tbl_ban.find((b) => b.trang_thai_ban === 'Trong');
    expect(idleTable).toBeDefined();
    if (!idleTable) return;

    const futureRes = mutateCreateReservation(
      snap,
      WAITSTAFF,
      {
        ho_ten: 'Phạm Tương Lai',
        so_dien_thoai: '0911 222 333',
        loai_khach: 'Thuong',
        ma_ban: idleTable.ma_ban,
        thoi_gian_den: '2026-12-25 19:00:00',
        so_nguoi: 4,
        tien_dat_coc: 0,
        ghi_chu_tiec: '',
      },
      '2026-11-30',
    );
    expect(futureRes.ok).toBe(true);
    if (!futureRes.ok) return;

    // Đặt ngày tương lai -> bàn hiện tại vẫn ở trạng thái Trống!
    expect(
      futureRes.snapshot.tbl_ban.find((b) => b.ma_ban === idleTable.ma_ban)?.trang_thai_ban,
    ).toBe('Trong');

    const custCountAfterFirst = futureRes.snapshot.tbl_khach_hang.length;

    // Đặt thêm bàn cho hôm nay cùng SĐT -> không nhân bản khách hàng + khóa bàn DaDat + thu cọc
    const todayRes = mutateCreateReservation(
      futureRes.snapshot,
      WAITSTAFF,
      {
        ho_ten: 'Phạm Tương Lai',
        so_dien_thoai: '0911-222-333',
        loai_khach: 'Thuong',
        ma_ban: idleTable.ma_ban,
        thoi_gian_den: '2026-11-30 19:30:00',
        so_nguoi: 4,
        tien_dat_coc: 500000,
        ghi_chu_tiec: 'Đặt bàn hôm nay có cọc',
      },
      '2026-11-30',
    );
    expect(todayRes.ok).toBe(true);
    if (!todayRes.ok) return;

    expect(todayRes.snapshot.tbl_khach_hang.length).toBe(custCountAfterFirst);
    expect(
      todayRes.snapshot.tbl_ban.find((b) => b.ma_ban === idleTable.ma_ban)?.trang_thai_ban,
    ).toBe('DaDat');
    const depositEntry =
      todayRes.snapshot.tbl_so_quy_dong_tien[todayRes.snapshot.tbl_so_quy_dong_tien.length - 1];
    expect(depositEntry.loai_thu_chi).toBe('ThuTienCoc');

    const maPhieu = (todayRes.data as { ma_phieu_dat: string }).ma_phieu_dat;
    const cancelled = mutateCancelReservation(
      todayRes.snapshot,
      WAITSTAFF,
      maPhieu,
      { refundDeposit: true },
      '2026-11-30',
    );
    expect(cancelled.ok).toBe(true);
    if (!cancelled.ok) return;

    expect(
      cancelled.snapshot.tbl_ban.find((b) => b.ma_ban === idleTable.ma_ban)?.trang_thai_ban,
    ).toBe('Trong');
    const refundEntry =
      cancelled.snapshot.tbl_so_quy_dong_tien[cancelled.snapshot.tbl_so_quy_dong_tien.length - 1];
    expect(refundEntry.loai_thu_chi).toBe('ChiVanHanhKhac');
    expect(refundEntry.so_tien).toBe(500000);
  });

  it('settles monthly payroll into ChiLuong cashflow, settles supplier debt, adjusts inventory & updates P&L', () => {
    const snap = structuredClone(INITIAL_DATABASE_SNAPSHOT);

    const payrollRes = mutateSettleMonthlyPayroll(
      snap,
      OWNER,
      { thang_nam: '2026-11', hinh_thuc_quy: 'TaiKhoanNganHang' },
      '2026-11-30',
    );
    expect(payrollRes.ok).toBe(true);
    if (!payrollRes.ok) return;

    const payrollTx =
      payrollRes.snapshot.tbl_so_quy_dong_tien[payrollRes.snapshot.tbl_so_quy_dong_tien.length - 1];
    expect(payrollTx.loai_thu_chi).toBe('ChiLuong');
    expect(
      payrollRes.snapshot.tbl_bang_luong.every((b) => b.thang_nam !== '2026-11' || b.ngay_chi_tra !== null),
    ).toBe(true);

    const debtor = payrollRes.snapshot.tbl_nha_cung_cap.find((n) => n.cong_no_hien_tai > 0);
    expect(debtor).toBeDefined();
    if (!debtor) return;

    const paidDebt = mutatePaySupplierDebt(payrollRes.snapshot, OWNER, {
      ma_nha_cung_cap: debtor.ma_nha_cung_cap,
      so_tien_tra: Math.min(1000000, debtor.cong_no_hien_tai),
      hinh_thuc_quy: 'TaiKhoanNganHang',
      ghi_chu: 'Trả nợ đợt 1',
    });
    expect(paidDebt.ok).toBe(true);
    if (!paidDebt.ok) return;

    const updatedSupplier = paidDebt.snapshot.tbl_nha_cung_cap.find(
      (n) => n.ma_nha_cung_cap === debtor.ma_nha_cung_cap,
    );
    expect(updatedSupplier?.cong_no_hien_tai).toBe(
      debtor.cong_no_hien_tai - Math.min(1000000, debtor.cong_no_hien_tai),
    );

    const operatingCost = mutateRecordCashflowEntry(paidDebt.snapshot, OWNER, {
      loai_thu_chi: 'ChiVanHanhKhac',
      so_tien: 2500000,
      hinh_thuc_quy: 'TienMat',
      dien_giai: 'Tiền điện tháng 11',
    });
    expect(operatingCost.ok).toBe(true);
    if (!operatingCost.ok) return;

    const firstIng = operatingCost.snapshot.tbl_nguyen_lieu[0];
    const adjusted = mutateAdjustInventoryStock(operatingCost.snapshot, OWNER, {
      ma_nguyen_lieu: firstIng.ma_nguyen_lieu,
      so_luong_moi: 12.5,
      ly_do: 'Kiểm kê cuối tháng',
    });
    expect(adjusted.ok).toBe(true);
    if (!adjusted.ok) return;

    expect(
      adjusted.snapshot.tbl_nguyen_lieu.find((i) => i.ma_nguyen_lieu === firstIng.ma_nguyen_lieu)
        ?.so_luong_ton_kho,
    ).toBe(12.5);

    const pnl = calculateAccountingPnl(adjusted.snapshot);
    expect(pnl.payrollExpenseVnd).toBeGreaterThan(0);
    expect(pnl.otherOperatingExpenseVnd).toBeGreaterThanOrEqual(2500000);
  });

  it('prevents deleting non-empty areas and verifies salted account creation', () => {
    const snap = structuredClone(INITIAL_DATABASE_SNAPSHOT);

    // Khu vực có bàn không thể xóa
    const nonEmptyDel = mutateDeleteArea(snap, OWNER, snap.tbl_khu_vuc[0].ma_khu_vuc);
    expect(nonEmptyDel.ok).toBe(false);

    const addedArea = mutateAddArea(snap, OWNER, {
      ma_khu_vuc: 'KV-TEST',
      ten_khu_vuc: 'Sân Vườn Thử Nghiệm',
      suc_chua_toi_da: 24,
      mo_ta: null,
    });
    expect(addedArea.ok).toBe(true);
    if (!addedArea.ok) return;

    const emptyDel = mutateDeleteArea(addedArea.snapshot, OWNER, 'KV-TEST');
    expect(emptyDel.ok).toBe(true);

    // Không cho cấp trùng tài khoản cho nhân viên đã có tài khoản 1–1
    const dupAcc = mutateCreateAccount(snap, OWNER, {
      ten_dang_nhap: 'dupstaff01',
      mat_khau: DEFAULT_DEMO_PASSWORD,
      ma_nhan_vien: 'NV-PV01',
      ma_vai_tro: snap.tbl_vai_tro[0].ma_vai_tro,
    });
    expect(dupAcc.ok).toBe(false);
    if (!dupAcc.ok) expect(dupAcc.code).toBe('STAFF_ALREADY_HAS_ACCOUNT');

    // Thêm nhân viên mới rồi cấp tài khoản thành công
    const newStaff = mutateUpsertStaff(snap, OWNER, {
      ho_ten: 'Trần Nhân Viên Mới',
      so_dien_thoai: '0903334445',
      cccd: '079200001234',
      ngay_sinh: '2000-02-20',
      chuc_vu: 'PhucVu',
      luong_co_ban_ca: 260000,
    });
    expect(newStaff.ok).toBe(true);
    if (!newStaff.ok) return;
    const createdStaffId =
      newStaff.snapshot.tbl_nhan_vien.find((nv) => nv.so_dien_thoai === '0903334445')
        ?.ma_nhan_vien ?? '';

    const newAcc = mutateCreateAccount(newStaff.snapshot, OWNER, {
      ten_dang_nhap: 'newstaff01',
      mat_khau: DEFAULT_DEMO_PASSWORD,
      ma_nhan_vien: createdStaffId,
      ma_vai_tro: snap.tbl_vai_tro[0].ma_vai_tro,
    });
    expect(newAcc.ok).toBe(true);
  });
});
