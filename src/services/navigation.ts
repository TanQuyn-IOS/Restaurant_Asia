import type { Href } from 'expo-router';

export interface SafeBackRouter {
  canGoBack: () => boolean;
  back: () => void;
  replace: (href: Href) => void;
}

/**
 * Quay lại màn hình trước nếu stack còn lịch sử; nếu không (sau replace, deep link
 * hoặc reload trong route group), chuyển an toàn về `fallbackHref` để tránh lỗi
 * "The action 'GO_BACK' was not handled by any navigator".
 */
export function safeGoBack(router: SafeBackRouter, fallbackHref: Href): void {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace(fallbackHref);
  }
}

/** Giải mã an toàn tham số route động (mảng hoặc chuỗi encoded không hợp lệ). */
export function safeDecodeRouteParam(raw: string | string[] | undefined): string {
  const first = Array.isArray(raw) ? raw[0] : raw;
  if (!first) return '';
  try {
    return decodeURIComponent(String(first));
  } catch {
    return String(first);
  }
}
