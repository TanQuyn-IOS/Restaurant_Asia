import type { Ban } from '@/types/database';

export type QrParseResult =
  | { ok: true; table: Ban }
  | { ok: false; message: string };

/**
 * Giải mã dữ liệu từ Camera QR hoặc nhập tay thành đúng mã bàn trong `tbl_ban`.
 * Hỗ trợ:
 * - Mã QR cố định: `QR-ACRMS-B101`, `QR-ACRMS-VIP01`
 * - Mã bàn trực tiếp: `B-101`, `VIP-01`, `b101`
 * - URL Web / Deep link: `https://ac-rms-asian-restaurant.onrender.com/qr/B-101`, `acrms://qr/B-101`
 * - JSON: `{"ma_ban":"B-101"}` hoặc `{"tableId":"B-101"}`
 */
export function resolveTableFromQrInput(tables: Ban[], rawInput: string): QrParseResult {
  const cleaned = rawInput.trim();
  if (!cleaned) {
    return { ok: false, message: 'Vui lòng quét mã QR trên bàn hoặc nhập mã bàn (vd: B-101).' };
  }

  if (tables.length === 0) {
    return {
      ok: false,
      message: 'Chưa tải được danh sách bàn từ máy chủ. Vui lòng thử kết nối lại.',
    };
  }

  let candidate = cleaned;

  // 1. Trường hợp JSON
  if (candidate.startsWith('{') && candidate.endsWith('}')) {
    try {
      const parsed = JSON.parse(candidate) as {
        ma_ban?: string;
        tableId?: string;
        ma_qr_code?: string;
      };
      candidate = String(parsed.ma_ban || parsed.tableId || parsed.ma_qr_code || '').trim();
    } catch {
      // bỏ qua, tiếp tục parse theo chuỗi
    }
  }

  // 2. Trường hợp URL chứa `/qr/:tableId`
  const qrPathMatch = candidate.match(/\/qr\/([A-Za-z0-9_-]+)/i);
  if (qrPathMatch && qrPathMatch[1]) {
    candidate = qrPathMatch[1];
  }

  const upper = candidate.toUpperCase();
  const compactUpper = upper.replace(/[^A-Z0-9]/g, '');

  // 3. Khớp chính xác `ma_ban` hoặc `ma_qr_code`
  const exact = tables.find(
    (b) =>
      b.ma_ban.toUpperCase() === upper ||
      b.ma_qr_code.toUpperCase() === upper ||
      b.ma_ban.toUpperCase().replace(/[^A-Z0-9]/g, '') === compactUpper ||
      b.ma_qr_code.toUpperCase().replace(/[^A-Z0-9]/g, '') === compactUpper,
  );

  if (exact) {
    return { ok: true, table: exact };
  }

  return {
    ok: false,
    message: `Không tìm thấy bàn ăn tương ứng với mã "${cleaned}". Vui lòng kiểm tra lại mã bàn (vd: B-101, VIP-01).`,
  };
}
