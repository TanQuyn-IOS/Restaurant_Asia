// Quản lý & chuẩn hóa URL Backend (Render HTTPS hoặc IP LAN)
// Thuần TypeScript để dễ kiểm thử Unit Test trong Node/Vitest.

export const DEFAULT_RENDER_API_URL = 'https://ac-rms-asian-restaurant.onrender.com';

const LOCAL_HOST_RE = /^(localhost|127\.0\.0\.1|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i;

/**
 * Chuẩn hóa chuỗi người dùng nhập (vd: "https://ac-rms-asian-restaurant.onrender.com/tong-quan")
 * về đúng origin gốc ("https://ac-rms-asian-restaurant.onrender.com").
 */
export function normalizeServerUrl(raw: string): { ok: true; url: string } | { ok: false; message: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, message: 'Vui lòng nhập địa chỉ máy chủ backend.' };
  }

  let withProtocol = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(withProtocol)) {
    withProtocol = LOCAL_HOST_RE.test(withProtocol)
      ? `http://${withProtocol}`
      : `https://${withProtocol}`;
  }

  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, message: 'URL máy chủ chỉ hỗ trợ giao thức http:// hoặc https://.' };
    }
    return { ok: true, url: parsed.origin };
  } catch {
    return {
      ok: false,
      message: 'Địa chỉ máy chủ không hợp lệ. Ví dụ: https://ac-rms-asian-restaurant.onrender.com',
    };
  }
}

export function getDefaultApiUrl(): string {
  const envUrl =
    typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_URL
      ? process.env.EXPO_PUBLIC_API_URL
      : DEFAULT_RENDER_API_URL;
  const normalized = normalizeServerUrl(envUrl);
  return normalized.ok ? normalized.url : DEFAULT_RENDER_API_URL;
}
