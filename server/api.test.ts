import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { io as ioClient, type Socket } from 'socket.io-client';
import { createAcRmsApp } from './app';
import { resetDatabaseToSeed } from './db/mysqlPool';
import { DEFAULT_DEMO_PASSWORD } from '../src/lib/auth';
import type { DatabaseSnapshot } from '../src/types/database';

let baseUrl = '';
let closeApp: () => Promise<void>;

async function loginAs(username: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password: DEFAULT_DEMO_PASSWORD }),
  });
  expect(res.status).toBe(200);
  const json = (await res.json()) as { data: { token: string } };
  return json.data.token;
}

describe('AC-RMS Backend API & Socket.io Security Integration', () => {
  beforeAll(async () => {
    const { server, io } = createAcRmsApp();
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
    closeApp = async () => {
      await new Promise<void>((resolve) => {
        io.close(() => {
          server.close(() => resolve());
        });
      });
    };
  });

  beforeEach(async () => {
    await resetDatabaseToSeed();
  });

  afterAll(async () => {
    await closeApp();
  });

  it('enforces RBAC HTTP 401/403 on Cashier Read-Only & Owner endpoints', async () => {
    const unauthCashflow = await fetch(`${baseUrl}/api/v1/owner/cashflow`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        loai_thu_chi: 'ChiVanHanhKhac',
        so_tien: 100000,
        hinh_thuc_quy: 'TienMat',
        dien_giai: 'Unauth test',
      }),
    });
    expect(unauthCashflow.status).toBe(401);

    const cashierToken = await loginAs('cashier.anh');

    // FR-17: Cashier blocked from modifying order items (403)
    const modItemsRes = await fetch(`${baseUrl}/api/v1/orders/ORD-103/modify-items`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cashierToken}` },
    });
    expect(modItemsRes.status).toBe(403);

    // Cashier blocked from Owner cashflow creation (403)
    const cashierCashflow = await fetch(`${baseUrl}/api/v1/owner/cashflow`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cashierToken}`,
      },
      body: JSON.stringify({
        loai_thu_chi: 'ChiVanHanhKhac',
        so_tien: 100000,
        hinh_thuc_quy: 'TienMat',
        dien_giai: 'Illegal test',
      }),
    });
    expect(cashierCashflow.status).toBe(403);

    // Waitstaff receives sanitized snapshot via GET /api/v1/state
    const waiterToken = await loginAs('waiter.thien');
    const waiterStateRes = await fetch(`${baseUrl}/api/v1/state`, {
      headers: { Authorization: `Bearer ${waiterToken}` },
    });
    expect(waiterStateRes.status).toBe(200);
    const waiterStateJson = (await waiterStateRes.json()) as { data: DatabaseSnapshot };
    expect(waiterStateJson.data.tbl_so_quy_dong_tien).toEqual([]);
    expect(waiterStateJson.data.tbl_bang_luong).toEqual([]);
    expect(waiterStateJson.data.tbl_nguyen_lieu.every((n) => n.don_gia_nhap_bq === 0)).toBe(true);
    expect(waiterStateJson.data.tbl_tai_khoan.every((t) => t.mat_khau_hash === '***HIDDEN***')).toBe(
      true,
    );
  });

  it('preserves Owner cashflow & inventory cost basis when Cashier processes payment over HTTP', async () => {
    const ownerToken = await loginAs('owner.quyn');
    const cashierToken = await loginAs('cashier.anh');

    const beforeOwnerStateRes = await fetch(`${baseUrl}/api/v1/state`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const beforeOwner = ((await beforeOwnerStateRes.json()) as { data: DatabaseSnapshot }).data;
    const initialLedgerLen = beforeOwner.tbl_so_quy_dong_tien.length;
    const sortedBefore = [...beforeOwner.tbl_so_quy_dong_tien].sort((a, b) =>
      a.ngay_ghi_so.localeCompare(b.ngay_ghi_so),
    );
    const initialLatestBalance = Number(sortedBefore[sortedBefore.length - 1].so_du_quy_sau_gd);
    const firstIngredientUnitPrice = beforeOwner.tbl_nguyen_lieu[0].don_gia_nhap_bq;
    expect(initialLedgerLen).toBeGreaterThan(0);
    expect(firstIngredientUnitPrice).toBeGreaterThan(0);

    const unpaidInvoice = beforeOwner.tbl_hoa_don.find(
      (h) => h.ma_hoa_don === 'HD-20261124-103' && h.trang_thai_tt === 'ChoThanhToan',
    );
    expect(unpaidInvoice).toBeDefined();
    if (!unpaidInvoice) return;

    const payRes = await fetch(`${baseUrl}/api/v1/invoices/${unpaidInvoice.ma_hoa_don}/pay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cashierToken}`,
      },
      body: JSON.stringify({
        phuong_thuc: 'TienMat',
        so_tien_nhan: unpaidInvoice.tong_tien_phai_tra,
        xuat_vat: false,
      }),
    });
    expect(payRes.status).toBe(200);

    // Sau khi Thu ngân thanh toán, Chủ nhà hàng kiểm tra lại dữ liệu gốc trên server
    const afterOwnerStateRes = await fetch(`${baseUrl}/api/v1/state`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const afterOwner = ((await afterOwnerStateRes.json()) as { data: DatabaseSnapshot }).data;

    expect(afterOwner.tbl_so_quy_dong_tien.length).toBe(initialLedgerLen + 1);
    const newestEntry =
      afterOwner.tbl_so_quy_dong_tien[afterOwner.tbl_so_quy_dong_tien.length - 1];
    expect(newestEntry.loai_thu_chi).toBe('ThuHoaDon');
    expect(newestEntry.so_du_quy_sau_gd).toBe(
      initialLatestBalance + Number(unpaidInvoice.tong_tien_phai_tra),
    );
    expect(afterOwner.tbl_nguyen_lieu[0].don_gia_nhap_bq).toBe(firstIngredientUnitPrice);
  });

  it('serializes concurrent mutations safely without lost updates', async () => {
    const ownerToken = await loginAs('owner.quyn');
    const initStateRes = await fetch(`${baseUrl}/api/v1/state`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const initState = ((await initStateRes.json()) as { data: DatabaseSnapshot }).data;
    const initCount = initState.tbl_so_quy_dong_tien.length;
    const sortedInit = [...initState.tbl_so_quy_dong_tien].sort((a, b) =>
      a.ngay_ghi_so.localeCompare(b.ngay_ghi_so),
    );
    const initBal = Number(sortedInit[sortedInit.length - 1].so_du_quy_sau_gd);

    const [res1, res2] = await Promise.all([
      fetch(`${baseUrl}/api/v1/owner/cashflow`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          loai_thu_chi: 'ChiVanHanhKhac',
          so_tien: 150000,
          hinh_thuc_quy: 'TienMat',
          dien_giai: 'Concurrent #1',
        }),
      }),
      fetch(`${baseUrl}/api/v1/owner/cashflow`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          loai_thu_chi: 'ChiVanHanhKhac',
          so_tien: 250000,
          hinh_thuc_quy: 'TienMat',
          dien_giai: 'Concurrent #2',
        }),
      }),
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);

    const finalStateRes = await fetch(`${baseUrl}/api/v1/state`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const finalState = ((await finalStateRes.json()) as { data: DatabaseSnapshot }).data;
    expect(finalState.tbl_so_quy_dong_tien.length).toBe(initCount + 2);
    const lastEntry =
      finalState.tbl_so_quy_dong_tien[finalState.tbl_so_quy_dong_tien.length - 1];
    expect(Number(lastEntry.so_du_quy_sau_gd)).toBe(initBal - 400000);
  });

  it('isolates Socket.io state broadcasts by role room so Waitstaff never receives Owner financial ledger', async () => {
    const ownerToken = await loginAs('owner.quyn');
    const waiterToken = await loginAs('waiter.thien');

    const connectSocket = (token: string | null) =>
      new Promise<Socket>((resolve, reject) => {
        const client = ioClient(baseUrl, {
          path: '/socket.io',
          auth: { token },
          transports: ['websocket'],
          reconnection: false,
        });
        client.once('connect', () => resolve(client));
        client.once('connect_error', reject);
      });

    const ownerSocket = await connectSocket(ownerToken);
    const waiterSocket = await connectSocket(waiterToken);

    try {
      const ownerPayloadPromise = new Promise<{ snapshot: DatabaseSnapshot }>((resolve) => {
        ownerSocket.once('acrms:state_updated', resolve);
      });
      const waiterPayloadPromise = new Promise<{ snapshot: DatabaseSnapshot }>((resolve) => {
        waiterSocket.once('acrms:state_updated', resolve);
      });

      const res = await fetch(`${baseUrl}/api/v1/owner/cashflow`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          loai_thu_chi: 'ChiVanHanhKhac',
          so_tien: 120000,
          hinh_thuc_quy: 'TienMat',
          dien_giai: 'Socket room broadcast test',
        }),
      });
      expect(res.status).toBe(200);

      const [ownerEv, waiterEv] = await Promise.all([ownerPayloadPromise, waiterPayloadPromise]);
      expect(ownerEv.snapshot.tbl_so_quy_dong_tien.length).toBeGreaterThan(0);
      expect(waiterEv.snapshot.tbl_so_quy_dong_tien).toEqual([]);
      expect(waiterEv.snapshot.tbl_bang_luong).toEqual([]);
      expect(waiterEv.snapshot.tbl_nguyen_lieu.every((n) => n.don_gia_nhap_bq === 0)).toBe(true);
    } finally {
      ownerSocket.disconnect();
      waiterSocket.disconnect();
    }
  });
});
