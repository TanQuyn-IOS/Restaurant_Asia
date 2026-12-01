// Structured JSON Logger cho các biên mạng, lỗi và sự kiện nghiệp vụ chính

export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

export function logJson(
  level: LogLevel,
  message: string,
  context?: Record<string, unknown>,
): void {
  const entry = {
    ts: new Date().toISOString(),
    level,
    app: 'ac-rms-mobile',
    message,
    ...(context ? { context } : {}),
  };

  const serialized = JSON.stringify(entry);
  if (level === 'ERROR') {
    console.error(serialized);
  } else if (level === 'WARN') {
    console.warn(serialized);
  } else if ((globalThis as { __DEV__?: boolean }).__DEV__ !== false) {
    console.log(serialized);
  }
}
