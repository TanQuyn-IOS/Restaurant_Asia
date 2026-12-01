import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type { AuthSession, DatabaseSnapshot } from '@/types/database';
import { logJson } from './logger';

const SECURE_AUTH_KEY = 'acrms_auth_session_v1';
const CACHE_SNAPSHOT_KEY = 'acrms_snapshot_cache_v1';
const SERVER_URL_KEY = 'acrms_server_url_v1';

const useWebStorageFallback = Platform.OS === 'web';

export const storageService = {
  async loadAuthSession(): Promise<AuthSession | null> {
    try {
      const raw = useWebStorageFallback
        ? await AsyncStorage.getItem(SECURE_AUTH_KEY)
        : await SecureStore.getItemAsync(SECURE_AUTH_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AuthSession;
      if (parsed?.token && parsed?.user?.ma_tai_khoan && parsed?.user?.role) {
        return parsed;
      }
      return null;
    } catch (err) {
      logJson('WARN', 'Failed to load auth session from SecureStore', {
        error: err instanceof Error ? err.message : String(err),
      });
      return null;
    }
  },

  async saveAuthSession(session: AuthSession | null): Promise<void> {
    try {
      if (useWebStorageFallback) {
        if (session) {
          await AsyncStorage.setItem(SECURE_AUTH_KEY, JSON.stringify(session));
        } else {
          await AsyncStorage.removeItem(SECURE_AUTH_KEY);
        }
        return;
      }
      if (session) {
        await SecureStore.setItemAsync(SECURE_AUTH_KEY, JSON.stringify(session));
      } else {
        await SecureStore.deleteItemAsync(SECURE_AUTH_KEY);
      }
    } catch (err) {
      logJson('WARN', 'Failed to persist auth session to SecureStore', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  async loadCachedSnapshot(): Promise<DatabaseSnapshot | null> {
    try {
      const raw = await AsyncStorage.getItem(CACHE_SNAPSHOT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as DatabaseSnapshot;
      if (parsed?.tbl_ban && parsed?.tbl_mon_an) {
        return parsed;
      }
      return null;
    } catch (err) {
      logJson('WARN', 'Failed to read cached snapshot', {
        error: err instanceof Error ? err.message : String(err),
      });
      return null;
    }
  },

  async saveCachedSnapshot(snapshot: DatabaseSnapshot): Promise<void> {
    try {
      await AsyncStorage.setItem(CACHE_SNAPSHOT_KEY, JSON.stringify(snapshot));
    } catch (err) {
      logJson('WARN', 'Failed to cache snapshot to AsyncStorage', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  async loadServerUrlOverride(): Promise<string | null> {
    try {
      return await AsyncStorage.getItem(SERVER_URL_KEY);
    } catch {
      return null;
    }
  },

  async saveServerUrlOverride(url: string | null): Promise<void> {
    try {
      if (url) {
        await AsyncStorage.setItem(SERVER_URL_KEY, url);
      } else {
        await AsyncStorage.removeItem(SERVER_URL_KEY);
      }
    } catch {
      // ignore storage write errors
    }
  },
};
