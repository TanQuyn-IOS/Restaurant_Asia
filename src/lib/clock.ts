import { useEffect, useState } from 'react';
import { getLocalMonthIso, getLocalTodayIso } from '@/domain/dateUtils';

/** Mốc ngày tham chiếu cố định của bộ test unit (giữ tương thích backward). */
export const DEMO_TODAY = '2026-11-24';

/** Trả về ngày hôm nay thực tế theo múi giờ máy (YYYY-MM-DD). */
export function getTodayIso(): string {
  return getLocalTodayIso();
}

/** Trả về tháng hiện tại thực tế theo múi giờ máy (YYYY-MM). */
export function getCurrentMonthIso(): string {
  return getLocalMonthIso();
}

/** Đồng hồ sống — cập nhật mỗi `intervalMs` (mặc định 30s). */
export function useNow(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
