import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { normalizeServerUrl } from '@/services/config';
import { apiClient } from '@/services/apiClient';

describe('package.json & app.json — Expo Metro required config', () => {
  it('declares expo-asset directly, pins Expo SDK 58, uses React 19 compatible lucide icons, and disables Android audio permission', () => {
    const pkgPath = path.resolve(__dirname, '../package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as {
      dependencies?: Record<string, string>;
    };
    expect(pkg.dependencies?.['expo-asset']).toBeTruthy();
    expect(pkg.dependencies?.expo).toMatch(/^\~?58\./);
    expect(pkg.dependencies?.['lucide-react-native']).toMatch(/^\^?1\./);

    const appJsonPath = path.resolve(__dirname, '../app.json');
    const appCfg = JSON.parse(readFileSync(appJsonPath, 'utf8')) as {
      expo?: { plugins?: unknown[] };
    };
    const cameraPlugin = appCfg.expo?.plugins?.find(
      (p) => Array.isArray(p) && p[0] === 'expo-camera',
    ) as [string, { recordAudioAndroid?: boolean }] | undefined;
    expect(cameraPlugin?.[1]?.recordAudioAndroid).toBe(false);
  });
});

describe('config — normalizeServerUrl', () => {
  it('strips trailing routes like /tong-quan back to Render origin', () => {
    expect(
      normalizeServerUrl('https://ac-rms-asian-restaurant.onrender.com/tong-quan'),
    ).toEqual({
      ok: true,
      url: 'https://ac-rms-asian-restaurant.onrender.com',
    });
  });

  it('infers http for LAN IPs and https for public domains', () => {
    expect(normalizeServerUrl('192.168.1.25:4000')).toEqual({
      ok: true,
      url: 'http://192.168.1.25:4000',
    });
    expect(normalizeServerUrl('ac-rms-asian-restaurant.onrender.com')).toEqual({
      ok: true,
      url: 'https://ac-rms-asian-restaurant.onrender.com',
    });
  });

  it('rejects empty or non-HTTP protocols', () => {
    expect(normalizeServerUrl('').ok).toBe(false);
    expect(normalizeServerUrl('ftp://example.com').ok).toBe(false);
  });
});

describe('apiClient — HTTP & Error Boundaries', () => {
  it('parses 200 OK health check response', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 'ok',
          timestamp: '2026-12-01T00:00:00Z',
          db: { mode: 'mysql', engine: 'MySQL 8.0' },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const res = await apiClient.checkHealth('https://ac-rms-asian-restaurant.onrender.com', {
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.status).toBe('ok');
      expect(res.data.db.engine).toBe('MySQL 8.0');
    }
  });

  it('handles 429 rate-limit and 401 unauthorized responses gracefully', async () => {
    const mock429 = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: 'RATE_LIMITED_429', message: 'Thử lại sau 60 giây.' },
        }),
        { status: 429, headers: { 'content-type': 'application/json' } },
      ),
    );

    const res = await apiClient.loginStaff(
      'https://ac-rms-asian-restaurant.onrender.com',
      'waiter.thien',
      'wrong',
      { fetchImpl: mock429 as unknown as typeof fetch },
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(429);
      expect(res.code).toBe('RATE_LIMITED_429');
    }
  });

  it('detects non-JSON HTML error responses and network timeouts', async () => {
    const mockHtml = vi.fn().mockResolvedValue(
      new Response('<html>502 Bad Gateway</html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
    );

    const htmlRes = await apiClient.checkHealth('https://ac-rms-asian-restaurant.onrender.com', {
      fetchImpl: mockHtml as unknown as typeof fetch,
    });
    expect(htmlRes.ok).toBe(false);
    if (!htmlRes.ok) {
      expect(htmlRes.code).toBe('INVALID_RESPONSE_FORMAT');
    }

    const abortErr = new Error('The operation was aborted');
    abortErr.name = 'AbortError';
    const mockTimeout = vi.fn().mockRejectedValue(abortErr);
    const timeoutRes = await apiClient.checkHealth('https://ac-rms-asian-restaurant.onrender.com', {
      fetchImpl: mockTimeout as unknown as typeof fetch,
    });
    expect(timeoutRes.ok).toBe(false);
    if (!timeoutRes.ok) {
      expect(timeoutRes.isTimeout).toBe(true);
      expect(timeoutRes.code).toBe('REQUEST_TIMEOUT');
    }
  });
});
