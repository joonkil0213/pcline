import type { Category, Store, StoreChange } from '../types';
import { CATEGORY_META, CHANGE_TYPE_LABEL } from './constants';

// 피씨라인 — 최단 코스 정렬 (상한 없음 · 외부 API 호출 없음)
// 필터·현재 지도 범위·신규 인허가 목록 중 좌표가 있는 '모든' 매장을
// '가장 가까운 다음 정류장'을 이어 붙이는 탐욕 최근접 이웃(Greedy Nearest-Neighbor) 순으로 정렬한다.

/** 핀에 번호를 모두 그리는 최대 정류장 수 (지도 가독성) */
export const ROUTE_ALL_PINS_LIMIT = 100;
/** 전체가 100곳을 넘을 때 번호를 그리는 앞쪽 정류장 수 */
export const ROUTE_NUMBERED_PIN_LIMIT = 50;
/** 번호 핀 뒤를 작은 점으로 찍는 최대 개수 (지도 퍼포먼스) */
export const ROUTE_DOT_LIMIT = 250;

/** 이 수 이하이면 전수 비교(정확한 greedy), 넘으면 격자 인덱스로 가장 가까운 다음 정류장을 찾는다 */
const GRID_THRESHOLD = 1200;

const KM_PER_DEG_LAT = 110.574;
const KM_PER_DEG_LNG_EQUATOR = 111.32;

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface RouteCandidate {
  id?: string;
  name: string;
  lat: number | null;
  lng: number | null;
}

export interface RouteStop<T extends RouteCandidate = RouteCandidate> {
  item: T;
  /** 1부터 시작하는 방문 순서 */
  order: number;
  /** 직전 정류장(첫 정류장은 출발점)에서 이 정류장까지의 거리(km) */
  legKm: number;
  /** 출발점부터 이 정류장까지의 누적 거리(km) — 마지막 정류장 값이 코스 총 거리 */
  totalKm: number;
  /** 카카오맵 길찾기(도착지) 링크 */
  kakaoDirUrl: string;
}

/** 최단 코스 목록에 그리는 한 줄 — 매장(store) 또는 신규 인허가(permit) */
export interface RouteStopItem extends RouteCandidate {
  id: string;
  name: string;
  lat: number;
  lng: number;
  address: string | null;
  kind: 'store' | 'permit';
  /** 행에 붙는 짧은 분류 배지 (예: 일반 · 소형 · 신규 허가) */
  kindLabel: string;
  category?: Category;
  /** 매장 코스일 때 원본 매장 (행/핀을 누르면 상세 시트를 연다) */
  store?: Store;
}

/** 화면에 유지하는 최단 코스 상태 */
export interface ActiveRoute {
  source: 'store' | 'permit';
  stops: RouteStop<RouteStopItem>[];
  totalKm: number;
  /** 'gps' = 내 위치에서 출발 · 'first' = 목록 첫 매장에서 출발 */
  start: 'gps' | 'first';
  /** 좌표가 있어 후보가 된 항목 수 (= stops.length) */
  candidateCount: number;
}

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** 두 위·경도 사이의 대권 거리 (haversine, km) */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** 카카오맵 길찾기 링크 — 누르면 그 매장까지 바로 길 안내 */
export function kakaoDirectionsUrl(name: string, lat: number, lng: number): string {
  return `https://map.kakao.com/link/to/${encodeURIComponent(name)},${lat},${lng}`;
}

/** 거리 표기 — 0km · 0.4km · 1.2km · 24.6km · 120km */
export function formatKm(km: number): string {
  if (!Number.isFinite(km) || km <= 0) return '0km';
  if (km < 100) {
    const v = Math.max(0.1, Math.round(km * 10) / 10);
    return `${v.toFixed(1)}km`;
  }
  return `${Math.round(km)}km`;
}

function hasValidCoords(item: RouteCandidate): item is RouteCandidate & { lat: number; lng: number } {
  return (
    item.lat !== null &&
    item.lng !== null &&
    Number.isFinite(item.lat) &&
    Number.isFinite(item.lng)
  );
}

/** 좌표가 있어 최단 코스 후보가 될 수 있는 항목 수 */
export function countRouteCandidates(items: RouteCandidate[]): number {
  let n = 0;
  for (const it of items) if (hasValidCoords(it)) n += 1;
  return n;
}

/**
 * 최단 코스 정렬 — 좌표가 있는 모든 항목(상한 없음)을 Greedy Nearest-Neighbor 순서로 이어 붙인다.
 *
 * - startPoint(브라우저 GPS)가 있으면 출발점에서 가장 가까운 항목부터, 첫 구간 legKm 는 출발점에서의 거리.
 * - startPoint 가 없으면 목록의 첫 번째(좌표 있는) 항목에서 출발하며, 첫 정류장의 legKm 는 0.
 * - 수백 곳 이하는 전수 비교, 그보다 많으면 격자 인덱스로 가장 가까운 다음 정류장을 찾는다 (같은 greedy, 더 빠름).
 *   거리 표기(legKm·totalKm)는 항상 haversine 대권 거리로 계산한다.
 *
 * @param items 필터로 보이는 매장(또는 신규 인허가) 목록
 * @param startPoint 현재 위치. 없거나 좌표가 이상하면 첫 항목에서 출발한다.
 */
export function sortShortestRoute<T extends RouteCandidate>(
  items: T[],
  startPoint?: GeoPoint | null,
): RouteStop<T>[] {
  const valid = items.filter(hasValidCoords) as Array<T & { lat: number; lng: number }>;
  const n = valid.length;
  if (n === 0) return [];

  const gps =
    startPoint && Number.isFinite(startPoint.lat) && Number.isFinite(startPoint.lng)
      ? { lat: startPoint.lat, lng: startPoint.lng }
      : null;

  // 선택용 등장방형(equirectangular) 좌표 (km) — trig 없이 거의 정확한 근접 비교
  const lat0 = gps ? gps.lat : valid[0].lat;
  const kx = KM_PER_DEG_LNG_EQUATOR * Math.cos(toRad(lat0));
  const ky = KM_PER_DEG_LAT;
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = valid[i].lng * kx;
    const y = valid[i].lat * ky;
    xs[i] = x;
    ys[i] = y;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const visited = new Uint8Array(n);

  // 큰 목록: 격자 인덱스 (평균 1~2곳/칸)
  const useGrid = n > GRID_THRESHOLD;
  const s = useGrid ? Math.max(0.05, Math.sqrt(Math.max((maxX - minX) * (maxY - minY), 1e-6) / n) * 1.6) : 1;
  let grid: Map<string, number[]> | null = null;
  let gxMin = 0;
  let gxMax = 0;
  let gyMin = 0;
  let gyMax = 0;
  if (useGrid) {
    grid = new Map<string, number[]>();
    gxMin = Math.floor(minX / s);
    gxMax = Math.floor(maxX / s);
    gyMin = Math.floor(minY / s);
    gyMax = Math.floor(maxY / s);
    for (let i = 0; i < n; i++) {
      const key = `${Math.floor(xs[i] / s)},${Math.floor(ys[i] / s)}`;
      const cell = grid.get(key);
      if (cell) cell.push(i);
      else grid.set(key, [i]);
    }
  }

  const nearestUnvisited = (px: number, py: number): number => {
    let best = -1;
    let bestD2 = Infinity;
    if (!grid || !useGrid) {
      for (let i = 0; i < n; i++) {
        if (visited[i]) continue;
        const dx = xs[i] - px;
        const dy = ys[i] - py;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = i;
        }
      }
      return best;
    }

    const g = grid;
    const scanCell = (gx: number, gy: number) => {
      if (gx < gxMin || gx > gxMax || gy < gyMin || gy > gyMax) return;
      const cell = g.get(`${gx},${gy}`);
      if (!cell) return;
      for (let j = 0; j < cell.length; j++) {
        const i = cell[j];
        if (visited[i]) continue;
        const dx = xs[i] - px;
        const dy = ys[i] - py;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = i;
        }
      }
    };

    const cx = Math.floor(px / s);
    const cy = Math.floor(py / s);
    const rStart = Math.max(0, gxMin - cx, cx - gxMax, gyMin - cy, cy - gyMax);
    const rMax = Math.max(Math.abs(cx - gxMin), Math.abs(cx - gxMax), Math.abs(cy - gyMin), Math.abs(cy - gyMax));
    for (let r = rStart; r <= rMax; r++) {
      // ring r 안의 어떤 점이든 (r-1)*s 보다 멀다 — 이미 찾은 최선보다 멀면 멈춘다
      const lb = Math.max(0, r - 1) * s;
      if (best >= 0 && lb * lb > bestD2) break;
      if (r === 0) {
        scanCell(cx, cy);
      } else {
        for (let gx = cx - r; gx <= cx + r; gx++) {
          scanCell(gx, cy - r);
          scanCell(gx, cy + r);
        }
        for (let gy = cy - r + 1; gy <= cy + r - 1; gy++) {
          scanCell(cx - r, gy);
          scanCell(cx + r, gy);
        }
      }
    }
    if (best < 0) {
      // 안전망 (이론상 도달하지 않음)
      for (let i = 0; i < n; i++) {
        if (!visited[i]) return i;
      }
    }
    return best;
  };

  const stops: RouteStop<T>[] = [];
  let totalKm = 0;
  let px = gps ? gps.lng * kx : xs[0];
  let py = gps ? gps.lat * ky : ys[0];
  let prevLat = gps ? gps.lat : 0;
  let prevLng = gps ? gps.lng : 0;
  let hasPrev = Boolean(gps);

  while (stops.length < n) {
    let idx: number;
    if (stops.length === 0 && !gps) {
      idx = 0; // GPS 없음 → 목록 첫 항목(좌표 있는)에서 출발
    } else {
      idx = nearestUnvisited(px, py);
    }
    visited[idx] = 1;
    const item = valid[idx];
    const legKm = hasPrev ? distanceKm(prevLat, prevLng, item.lat, item.lng) : 0;
    totalKm += legKm;
    stops.push({
      item,
      order: stops.length + 1,
      legKm,
      totalKm,
      kakaoDirUrl: kakaoDirectionsUrl(item.name, item.lat, item.lng),
    });
    prevLat = item.lat;
    prevLng = item.lng;
    hasPrev = true;
    px = xs[idx];
    py = ys[idx];
  }

  return stops;
}

/** 필터된 매장 → 최단 코스 항목 (좌표 없는 매장은 뺀다) */
export function storesToRouteItems(stores: Store[]): RouteStopItem[] {
  const out: RouteStopItem[] = [];
  for (const s of stores) {
    if (s.lat === null || s.lng === null) continue;
    out.push({
      id: s.id,
      name: s.name,
      lat: s.lat,
      lng: s.lng,
      address: s.addressRoad ?? s.addressJibun ?? null,
      kind: 'store',
      kindLabel: CATEGORY_META[s.category].label,
      category: s.category,
      store: s,
    });
  }
  return out;
}

/** 변동 공지(신규 인허가 등) → 최단 코스 항목 (좌표 없는 항목은 뺀다) */
export function changesToRouteItems(items: StoreChange[]): RouteStopItem[] {
  const out: RouteStopItem[] = [];
  for (const c of items) {
    if (c.lat === null || c.lng === null) continue;
    out.push({
      id: `${c.type}-${c.id}`,
      name: c.name,
      lat: c.lat,
      lng: c.lng,
      address: c.address_road,
      kind: 'permit',
      kindLabel: CHANGE_TYPE_LABEL[c.type],
    });
  }
  return out;
}

/** 정렬 결과 → 화면 상태 (모든 좌표 항목을 정렬 · 상한 없음) */
export function buildActiveRoute(
  source: ActiveRoute['source'],
  items: RouteStopItem[],
  startPoint?: GeoPoint | null,
): ActiveRoute | null {
  const stops = sortShortestRoute(items, startPoint);
  if (stops.length === 0) return null;
  const usedGps = Boolean(startPoint && Number.isFinite(startPoint.lat) && Number.isFinite(startPoint.lng));
  return {
    source,
    stops,
    totalKm: stops[stops.length - 1].totalKm,
    start: usedGps ? 'gps' : 'first',
    candidateCount: stops.length,
  };
}

/**
 * 지도에 그릴 핀 계획 — 100곳 이하는 모두 번호 핀, 넘으면 앞 50곳 번호 핀 + 나머지는 점(최대 ROUTE_DOT_LIMIT개).
 * (목록에는 항상 1..N 전체가 나온다)
 */
export interface RoutePinPlan {
  /** 번호 원형 핀을 그릴 정류장 (index 는 stops 기준) */
  numbered: number[];
  /** 작은 점으로만 찍을 정류장 (index 는 stops 기준) */
  dots: number[];
}

export function planRoutePins(stopCount: number): RoutePinPlan {
  const numbered: number[] = [];
  const dots: number[] = [];
  if (stopCount <= ROUTE_ALL_PINS_LIMIT) {
    for (let i = 0; i < stopCount; i++) numbered.push(i);
    return { numbered, dots };
  }
  for (let i = 0; i < Math.min(ROUTE_NUMBERED_PIN_LIMIT, stopCount); i++) numbered.push(i);
  const rest = stopCount - ROUTE_NUMBERED_PIN_LIMIT;
  const dotCount = Math.min(rest, ROUTE_DOT_LIMIT);
  if (dotCount > 0) {
    const step = rest / dotCount;
    for (let k = 0; k < dotCount; k++) {
      dots.push(ROUTE_NUMBERED_PIN_LIMIT + Math.floor(k * step));
    }
  }
  return { numbered, dots };
}
