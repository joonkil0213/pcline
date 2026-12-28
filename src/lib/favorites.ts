/**
 * 관심 매장(찜) · 매장별 메모 저장소.
 * 지금은 브라우저 localStorage 에만 저장한다.
 * 정식 출시 시 pcline/supabase/schema.sql 의 public.favorites (user_id, target_type='store', target_id, memo)
 * 테이블로 그대로 옮길 수 있게 storeId → { memo, savedAt, updatedAt } 형태를 유지한다.
 */
import type { FavoriteEntry, FavoritesMap } from '../types';
import { FAVORITES_STORAGE_KEY } from './access';

export function loadFavorites(): FavoritesMap {
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return {};
    const out: FavoritesMap = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value !== 'object' || value === null) continue;
      const v = value as Record<string, unknown>;
      const memo = typeof v.memo === 'string' ? v.memo : '';
      const savedAt = typeof v.savedAt === 'string' ? v.savedAt : new Date().toISOString();
      const updatedAt = typeof v.updatedAt === 'string' ? v.updatedAt : savedAt;
      out[id] = { memo, savedAt, updatedAt } satisfies FavoriteEntry;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveFavorites(map: FavoritesMap): void {
  try {
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // 저장 실패는 조용히 무시
  }
}
