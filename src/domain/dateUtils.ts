// ============================================================================
// AC-RMS — TIỆN ÍCH NGÀY GIỜ LOCAL & SINH MÃ ĐỊNH DANH AN TOÀN
// ============================================================================

/** Trả về ngày hiện tại theo múi giờ máy (local) dạng YYYY-MM-DD. */
export function getLocalTodayIso(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Trả về tháng hiện tại theo múi giờ máy dạng YYYY-MM. */
export function getLocalMonthIso(date: Date = new Date()): string {
  return getLocalTodayIso(date).slice(0, 7);
}

/** Trả về timestamp SQL theo múi giờ máy dạng "YYYY-MM-DD HH:mm:ss". */
export function toLocalSqlTimestamp(date: Date = new Date()): string {
  const day = getLocalTodayIso(date);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${day} ${hh}:${mm}:${ss}`;
}

/** Lấy phần ngày YYYY-MM-DD từ chuỗi datetime SQL hoặc ISO. */
export function extractSqlDate(ts: string | null | undefined): string {
  if (!ts) return '';
  return ts.trim().slice(0, 10);
}

/** Sinh mã định danh duy nhất không trùng lặp, bảo đảm không vượt quá `maxLen` của cột MySQL. */
export function createUniqueId(
  prefix: string,
  existingIds: Iterable<string>,
  maxLen = 30,
): string {
  const used = existingIds instanceof Set ? existingIds : new Set(existingIds);
  for (let attempt = 0; attempt < 32; attempt++) {
    const tsPart = Date.now().toString(36).slice(-5).toUpperCase();
    const randPart = Math.random().toString(36).slice(2, 6).toUpperCase();
    const candidate = `${prefix}${tsPart}${randPart}`.slice(0, maxLen);
    if (!used.has(candidate)) {
      return candidate;
    }
  }
  return `${prefix}${Date.now().toString(36).toUpperCase()}`.slice(0, maxLen);
}

/** Chuẩn hóa chuỗi tìm kiếm tiếng Việt không dấu. */
export function normalizeViSearch(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}
