import type { Store } from '../types';

// 피씨라인 — 현재 지도 범위(뷰포트) 필터
// 시·도/시·군·구를 고르지 않고 지도를 확대(예: 대전 둔산동)했을 때도
// 화면에 보이는 매장만 목록·최단 코스로 바로 볼 수 있게 한다.

/** 현재 지도 화면의 남서·북동 모서리와 줌 레벨 */
export interface MapViewport {
  swLat: number;
  swLng: number;
  neLat: number;
  neLng: number;
  /** 카카오맵 줌 레벨 (1 = 가장 확대 · 14 = 가장 축소). 없으면 레벨 조건을 건너뛴다 */
  level?: number;
}

/** 이 레벨 이하로 확대했을 때만 '현재 지도 범위' 모드를 켠다 (전국 레벨 12·시·도 레벨 ~7 보다 좁은 도시/동 단위) */
export const VIEWPORT_MAX_LEVEL = 9;

/** 위·경도가 사각 범위 안에 있는가 */
export function inBounds(point: { lat: number | null; lng: number | null }, b: MapViewport | null | undefined): boolean {
  if (!b) return false;
  if (point.lat === null || point.lng === null) return false;
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return false;
  const minLat = Math.min(b.swLat, b.neLat);
  const maxLat = Math.max(b.swLat, b.neLat);
  const minLng = Math.min(b.swLng, b.neLng);
  const maxLng = Math.max(b.swLng, b.neLng);
  return point.lat >= minLat && point.lat <= maxLat && point.lng >= minLng && point.lng <= maxLng;
}

/** 지도 범위 안에 좌표가 있는 매장만 남긴다 (좌표 없는 매장은 뺀다) */
export function filterStoresInViewport(stores: Store[], b: MapViewport | null | undefined): Store[] {
  if (!b) return [];
  const out: Store[] = [];
  for (const s of stores) {
    if (s.lat === null || s.lng === null) continue;
    if (inBounds(s, b)) out.push(s);
  }
  return out;
}

/** 두 범위가 사실상 같은지 (불필요한 상태 갱신 방지) */
export function sameViewport(a: MapViewport | null, b: MapViewport | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    Math.abs(a.swLat - b.swLat) < 1e-7 &&
    Math.abs(a.swLng - b.swLng) < 1e-7 &&
    Math.abs(a.neLat - b.neLat) < 1e-7 &&
    Math.abs(a.neLng - b.neLng) < 1e-7 &&
    a.level === b.level
  );
}
