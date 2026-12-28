import { useMemo, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';
import { MapTabScreen } from '../components/MapTabScreen';
import { EMPTY_FILTER, filterStores, loadRegions, loadStores } from '../lib/data';
import {
  ROUTE_DOT_LIMIT,
  ROUTE_NUMBERED_PIN_LIMIT,
  distanceKm,
  formatKm,
  kakaoDirectionsUrl,
  planRoutePins,
  sortShortestRoute,
  type RouteCandidate,
} from '../lib/routeSort';
import { filterStoresInViewport, inBounds, type MapViewport } from '../lib/viewport';
import type { AccessRecord, FilterState, MapSubView, RegionsData, Store } from '../types';

// ───────────────────────── 공통 헬퍼 ─────────────────────────

function seedAccess(overrides: Partial<AccessRecord> = {}): AccessRecord {
  const now = Date.now();
  const record: AccessRecord = {
    account: {
      id: 'test-user',
      email: 'guitae@example.com',
      name: '규태',
      createdAt: new Date(now).toISOString(),
      demo: true,
    },
    trial_started_at: new Date(now).toISOString(),
    trial_expires_at: new Date(now + 30 * 60 * 1000).toISOString(),
    subscribed: false,
    planId: null,
    usedTrialEmails: ['guitae@example.com'],
    referralCode: 'PCL-TEST',
    referredBy: null,
    referralCount: 0,
    ...overrides,
  };
  window.localStorage.setItem('pcline:access:v1', JSON.stringify(record));
  return record;
}

async function selectSeoulGangbuk(): Promise<void> {
  await waitFor(() => expect(document.querySelector('.filter-summary')).not.toBeNull());
  const sido = screen.getByLabelText('시·도 선택') as HTMLSelectElement;
  const sgg = screen.getByLabelText('시·군·구 선택') as HTMLSelectElement;
  fireEvent.change(sido, { target: { value: '서울특별시' } });
  await waitFor(() => expect(sgg.disabled).toBe(false));
  fireEvent.change(sgg, { target: { value: '3080000' } });
  await waitFor(() => expect(document.querySelector('.filter-summary')?.textContent).toContain('327곳'));
}

function makeStore(partial: Partial<Store> & { id: string; name: string; lat: number | null; lng: number | null }): Store {
  return {
    sido: '대전광역시',
    sggCode: '3020000',
    addressRoad: '대전 서구 둔산동',
    addressJibun: null,
    tel: null,
    seats: 30,
    areaM2: null,
    licenseDate: '2020-01-01',
    category: 'general',
    ...partial,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  vi.mocked(globalThis.fetch).mockClear();
});

afterEach(() => {
  cleanup();
  // GPS 스텁 정리
  delete (navigator as unknown as { geolocation?: unknown }).geolocation;
  delete window.kakao;
});

// ───────────────────────── 1. 순수 계산 ─────────────────────────

describe('최단 코스 정렬 — sortShortestRoute (상한 없음)', () => {
  const pts: RouteCandidate[] = [
    { id: 'A', name: '탑 인터월드', lat: 37.5, lng: 127.0 },
    { id: 'B', name: 'B', lat: 37.5, lng: 127.01 },
    { id: 'C', name: 'C', lat: 37.5, lng: 127.03 },
    { id: 'D', name: 'D', lat: 37.52, lng: 127.0 },
  ];

  it('출발점이 없으면 첫 항목에서 시작해 가장 가까운 다음 정류장을 이어 붙이고 legKm·totalKm·카카오 길찾기 링크를 만든다', () => {
    const stops = sortShortestRoute(pts);

    expect(stops.map((s) => s.item.id)).toEqual(['A', 'B', 'C', 'D']);
    expect(stops.map((s) => s.order)).toEqual([1, 2, 3, 4]);
    // 첫 정류장은 출발점 그 자체 → 0km
    expect(stops[0].legKm).toBe(0);
    expect(stops[0].totalKm).toBe(0);
    // B → C (0.02°), C → D, 모든 구간이 haversine 거리와 일치
    expect(stops[1].legKm).toBeCloseTo(distanceKm(37.5, 127.0, 37.5, 127.01), 9);
    expect(stops[2].legKm).toBeCloseTo(distanceKm(37.5, 127.01, 37.5, 127.03), 9);
    expect(stops[3].legKm).toBeCloseTo(distanceKm(37.5, 127.03, 37.52, 127.0), 9);
    // totalKm 는 누적 합, 마지막 값이 코스 총 거리
    const total = stops.reduce((sum, s) => sum + s.legKm, 0);
    expect(stops[3].totalKm).toBeCloseTo(total, 9);
    expect(stops[2].totalKm).toBeCloseTo(stops[0].legKm + stops[1].legKm + stops[2].legKm, 9);
    expect(stops[3].totalKm).toBeGreaterThan(stops[2].totalKm);
    // 카카오맵 길찾기 링크 (한글·공백 인코딩 포함)
    expect(stops[0].kakaoDirUrl).toBe(`https://map.kakao.com/link/to/${encodeURIComponent('탑 인터월드')},37.5,127`);
    expect(stops[0].kakaoDirUrl).toBe(kakaoDirectionsUrl('탑 인터월드', 37.5, 127));
    for (const s of stops) {
      expect(s.kakaoDirUrl.startsWith('https://map.kakao.com/link/to/')).toBe(true);
      expect(s.kakaoDirUrl.endsWith(`,${s.item.lat},${s.item.lng}`)).toBe(true);
    }
  });

  it('GPS 출발점이 있으면 그 위치에서 가장 가까운 매장부터 시작하고 첫 구간 거리가 내 위치에서의 거리다', () => {
    const gps = { lat: 37.5005, lng: 127.0299 }; // C 바로 옆
    const stops = sortShortestRoute(pts, gps);

    expect(stops.map((s) => s.item.id)).toEqual(['C', 'B', 'A', 'D']);
    expect(stops[0].legKm).toBeCloseTo(distanceKm(gps.lat, gps.lng, 37.5, 127.03), 9);
    expect(stops[0].legKm).toBeGreaterThan(0);
    expect(stops[0].legKm).toBeLessThan(0.2);
    expect(stops[3].totalKm).toBeCloseTo(stops.reduce((sum, s) => sum + s.legKm, 0), 9);
  });

  it('30곳 상한 없이 좌표가 있는 항목을 모두 정렬한다 (45곳 → 1..45) · 좌표 없는 항목은 건너뛴다', () => {
    const items: RouteCandidate[] = [];
    for (let i = 0; i < 45; i++) {
      const row = Math.floor(i / 9);
      const col = i % 9;
      items.push({ id: `S${i}`, name: `매장 ${i}`, lat: 37.5 + row * 0.01, lng: 127 + col * 0.01 });
    }
    // 좌표 없는 항목 3개는 제외되어야 한다
    items.push({ id: 'N1', name: '좌표없음1', lat: null, lng: null });
    items.push({ id: 'N2', name: '좌표없음2', lat: 37.5, lng: null });
    items.push({ id: 'N3', name: '좌표없음3', lat: null, lng: 127 });

    const stops = sortShortestRoute(items);

    expect(stops.length).toBe(45);
    expect(stops.map((s) => s.order)).toEqual(Array.from({ length: 45 }, (_, i) => i + 1));
    expect(new Set(stops.map((s) => s.item.id)).size).toBe(45);
    expect(stops.some((s) => (s.item.id ?? '').startsWith('N'))).toBe(false);
    expect(stops[stops.length - 1].order).toBe(45);
  });

  it('1,200곳이 넘으면 격자 인덱스로 같은 최근접 이웃 순서를 빠르게 찾는다', () => {
    // 결정적 난수(LCG)로 1,500곳 생성
    let seed = 123456789;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const N = 1500;
    const items: RouteCandidate[] = [];
    for (let i = 0; i < N; i++) {
      items.push({
        id: `P${i}`,
        name: `P${i}`,
        lat: 36.3 + rnd() * 0.08,
        lng: 127.3 + rnd() * 0.12,
      });
    }
    const gps = { lat: 36.35, lng: 127.36 };

    const stops = sortShortestRoute(items, gps);
    expect(stops.length).toBe(N);
    expect(new Set(stops.map((s) => s.item.id)).size).toBe(N);

    // 같은 등장방형 좌표로 전수 비교한 기준 greedy 순서
    const kx = 111.32 * Math.cos((gps.lat * Math.PI) / 180);
    const ky = 110.574;
    const xs = items.map((it) => (it.lng as number) * kx);
    const ys = items.map((it) => (it.lat as number) * ky);
    const used = new Array<boolean>(N).fill(false);
    const reference: string[] = [];
    let px = gps.lng * kx;
    let py = gps.lat * ky;
    for (let k = 0; k < N; k++) {
      let best = -1;
      let bd = Infinity;
      for (let i = 0; i < N; i++) {
        if (used[i]) continue;
        const dx = xs[i] - px;
        const dy = ys[i] - py;
        const d2 = dx * dx + dy * dy;
        if (d2 < bd) {
          bd = d2;
          best = i;
        }
      }
      used[best] = true;
      reference.push(items[best].id as string);
      px = xs[best];
      py = ys[best];
    }
    expect(stops.map((s) => s.item.id)).toEqual(reference);

    // 표기 거리는 haversine — 연속 정류장 쌍마다 일치
    for (let i = 1; i < 50; i++) {
      const a = stops[i - 1].item;
      const b = stops[i].item;
      expect(stops[i].legKm).toBeCloseTo(distanceKm(a.lat as number, a.lng as number, b.lat as number, b.lng as number), 9);
    }
    expect(stops[N - 1].totalKm).toBeCloseTo(stops.reduce((sum, s) => sum + s.legKm, 0), 6);
  });

  it('distanceKm · formatKm · planRoutePins 보조 함수', () => {
    // 서울시청 ↔ 강남역 약 8.8km
    const d = distanceKm(37.5665, 126.978, 37.4979, 127.0276);
    expect(d).toBeGreaterThan(8.4);
    expect(d).toBeLessThan(9.2);
    expect(distanceKm(37.5, 127, 37.5, 127)).toBe(0);

    expect(formatKm(0)).toBe('0km');
    expect(formatKm(0.44)).toBe('0.4km');
    expect(formatKm(1.24)).toBe('1.2km');
    expect(formatKm(12.34)).toBe('12.3km');
    expect(formatKm(0.01)).toBe('0.1km');
    expect(formatKm(120.4)).toBe('120km');

    // 100곳 이하 → 전부 번호 핀
    const all45 = planRoutePins(45);
    expect(all45.numbered.length).toBe(45);
    expect(all45.dots.length).toBe(0);
    expect(planRoutePins(100).numbered.length).toBe(100);
    // 100곳 초과 → 앞 50곳 번호 핀 + 나머지는 점(최대 ROUTE_DOT_LIMIT)
    const big = planRoutePins(321);
    expect(big.numbered.length).toBe(ROUTE_NUMBERED_PIN_LIMIT);
    expect(big.numbered[0]).toBe(0);
    expect(big.numbered[49]).toBe(49);
    expect(big.dots.length).toBe(250);
    expect(Math.min(...big.dots)).toBeGreaterThanOrEqual(50);
    expect(Math.max(...big.dots)).toBeLessThan(321);
    expect(planRoutePins(1000).dots.length).toBe(ROUTE_DOT_LIMIT);
  });
});

// ───────────────────────── 2. 현재 지도 범위(뷰포트) 도우미 ─────────────────────────

describe('현재 지도 범위 — inBounds · filterStoresInViewport', () => {
  // 대전 둔산동 일대
  const dunsan: MapViewport = { swLat: 36.345, swLng: 127.375, neLat: 36.365, neLng: 127.405, level: 6 };

  it('사각 범위 안의 좌표만 통과시키고, 범위 밖·좌표 없음은 거른다', () => {
    expect(inBounds({ lat: 36.35, lng: 127.39 }, dunsan)).toBe(true);
    expect(inBounds({ lat: 36.365, lng: 127.375 }, dunsan)).toBe(true); // 경계 포함
    expect(inBounds({ lat: 37.5, lng: 127.0 }, dunsan)).toBe(false); // 서울
    expect(inBounds({ lat: 36.35, lng: 127.5 }, dunsan)).toBe(false);
    expect(inBounds({ lat: null, lng: 127.39 }, dunsan)).toBe(false);
    expect(inBounds({ lat: 36.35, lng: null }, dunsan)).toBe(false);
    expect(inBounds({ lat: 36.35, lng: 127.39 }, null)).toBe(false);
    // 남서·북동이 뒤바뀌어도 같은 사각형
    expect(inBounds({ lat: 36.35, lng: 127.39 }, { swLat: 36.365, swLng: 127.405, neLat: 36.345, neLng: 127.375 })).toBe(true);

    const stores: Store[] = [
      makeStore({ id: 'in1', name: '둔산 PC', lat: 36.351, lng: 127.389 }),
      makeStore({ id: 'in2', name: '둔산2 PC', lat: 36.36, lng: 127.38 }),
      makeStore({ id: 'out1', name: '서울 PC', lat: 37.5, lng: 127.0, sido: '서울특별시' }),
      makeStore({ id: 'none', name: '좌표없음 PC', lat: null, lng: null }),
    ];
    const visible = filterStoresInViewport(stores, dunsan);
    expect(visible.map((s) => s.id)).toEqual(['in1', 'in2']);
    expect(filterStoresInViewport(stores, null)).toEqual([]);
  });
});

// ───────────────────────── 3. 앱 UI — 강북구 필터 → 최단 코스 정렬 ─────────────────────────

describe('최단 코스 정렬 UI (강북구 321곳)', () => {
  it('목록에서 최단 코스 정렬 → 번호 1..N · 총 약 km · 길찾기 · 더 보기 · 지도 동선 · 정렬 해제', async () => {
    seedAccess();
    render(<App />);
    await selectSeoulGangbuk();

    // 지도 필터 요약 바에서도 최단 코스 정렬 버튼이 보인다
    const mapSortBtn = document.querySelector('.filter-summary .route-sort-btn') as HTMLButtonElement | null;
    expect(mapSortBtn).not.toBeNull();
    expect(mapSortBtn?.textContent).toBe('최단 코스 정렬');

    fireEvent.click(screen.getByRole('button', { name: /필터 결과 327곳 목록 보기/ }));
    await waitFor(() => expect(document.querySelectorAll('.filtered-store-row').length).toBe(50));

    const listSortBtn = document.querySelector('.store-list-actions .route-sort-btn') as HTMLButtonElement;
    expect(listSortBtn.textContent).toBe('최단 코스 정렬');
    fireEvent.click(listSortBtn);

    // 최단 코스 목록 — 상한 없이 좌표 있는 321곳 전부 (50곳씩 더 보기)
    await waitFor(() => expect(document.querySelector('.route-list')).not.toBeNull());
    const summary = document.querySelector('.route-summary') as HTMLElement;
    expect(summary.textContent).toContain('최단 코스 321곳');
    expect(summary.textContent).toMatch(/총 약 \d+(\.\d)?km/);
    expect(summary.textContent).toContain('첫 매장 기준'); // jsdom 에는 GPS 가 없다 → 첫 매장 기준

    const badges = document.querySelectorAll('.route-badge');
    expect(badges.length).toBe(50);
    expect(badges[0].textContent).toBe('1');
    expect(badges[49].textContent).toBe('50');

    const rows = document.querySelectorAll('.route-row');
    expect(rows[0].querySelector('.route-row-leg')?.textContent).toBe('출발');
    expect(rows[1].querySelector('.route-row-leg')?.textContent).toMatch(/^이전에서 \d+(\.\d)?km$/);

    const links = document.querySelectorAll('a.route-dir-link');
    expect(links.length).toBe(50);
    const firstLink = links[0] as HTMLAnchorElement;
    expect(firstLink.getAttribute('href')).toMatch(/^https:\/\/map\.kakao\.com\/link\/to\/.+,37\.\d+,127\.\d+$/);
    expect(firstLink.getAttribute('target')).toBe('_blank');
    expect(firstLink.getAttribute('rel')).toContain('noopener');
    expect(links.length).toBe(document.querySelectorAll('.route-row').length);

    // 더 보기 → 100곳까지
    fireEvent.click(screen.getByRole('button', { name: /더 보기/ }));
    expect(document.querySelectorAll('.route-badge').length).toBe(100);
    expect(document.querySelectorAll('.route-badge')[99].textContent).toBe('100');
    expect(screen.getByRole('button', { name: /더 보기/ }).textContent).toContain('221곳 남음');

    // 지도에서 동선 보기 → 배너 + 미리보기 지도에 초록 동선·번호 핀
    fireEvent.click(screen.getByRole('button', { name: '지도에서 동선 보기' }));
    await waitFor(() => expect(document.querySelector('.map-route-banner')).not.toBeNull());
    const banner = document.querySelector('.map-route-banner') as HTMLElement;
    expect(banner.textContent).toContain('최단 코스 321곳 · 총');
    expect(banner.textContent).toMatch(/총 \d+(\.\d)?km/);
    expect(banner.textContent).toContain('목록 보기');
    expect(banner.textContent).toContain('동선 해제');

    const line = document.querySelector('.fb-route-line');
    expect(line).not.toBeNull();
    expect(line?.getAttribute('stroke')).toBe('#03A94D');
    expect((line?.getAttribute('points') ?? '').trim().split(/\s+/).length).toBe(321); // 모든 정류장을 순서대로 연결
    expect(document.querySelectorAll('.fb-route-pin').length).toBe(50); // 100곳 초과 → 앞 50곳 번호 핀
    const dotCount = document.querySelectorAll('.fb-route-dot').length;
    expect(dotCount).toBe(250); // 나머지는 점 (지도 퍼포먼스 상한)

    // 배너 '목록 보기' → 다시 최단 코스 목록
    fireEvent.click(screen.getByRole('button', { name: '목록 보기' }));
    await waitFor(() => expect(document.querySelector('.route-list')).not.toBeNull());
    expect(document.querySelectorAll('.route-badge').length).toBe(50);

    // '정렬 해제' → 원래 매장 목록 복원
    fireEvent.click(screen.getByRole('button', { name: '정렬 해제' }));
    await waitFor(() => expect(document.querySelector('.route-list')).toBeNull());
    expect(document.querySelectorAll('.filtered-store-row').length).toBe(50);
    expect(document.querySelector('.store-list-actions .route-sort-btn')).not.toBeNull();
  });

  it('위치를 허용하면 내 위치에서 가장 가까운 매장부터 정렬하고 "내 위치 기준"으로 표시한다', async () => {
    seedAccess();
    const geo = {
      getCurrentPosition: (ok: PositionCallback) =>
        ok({ coords: { latitude: 37.6396, longitude: 127.0257 } } as GeolocationPosition),
    };
    Object.defineProperty(navigator, 'geolocation', { value: geo, configurable: true });

    render(<App />);
    await selectSeoulGangbuk();
    fireEvent.click(screen.getByRole('button', { name: /필터 결과 327곳 목록 보기/ }));
    await waitFor(() => expect(document.querySelectorAll('.filtered-store-row').length).toBe(50));
    fireEvent.click(document.querySelector('.store-list-actions .route-sort-btn') as HTMLElement);

    await waitFor(() => expect(document.querySelector('.route-list')).not.toBeNull());
    const summary = document.querySelector('.route-summary') as HTMLElement;
    expect(summary.textContent).toContain('최단 코스 321곳');
    expect(summary.textContent).toContain('내 위치 기준');
    const firstLeg = document.querySelector('.route-row .route-row-leg')?.textContent ?? '';
    expect(firstLeg).toMatch(/^내 위치에서 \d+(\.\d)?km$/);
  });

  it('신규 인허가 화면에서 최단 코스 정렬 → 좌표 있는 변동 공지 49곳을 지도 동선으로 연다', async () => {
    seedAccess();
    render(<App />);
    fireEvent.click(screen.getByRole('tab', { name: /신규 인허가/ }));
    await screen.findByText('리나PC');

    const sortBtn = document.querySelector('.changes-route-btn') as HTMLButtonElement | null;
    expect(sortBtn).not.toBeNull();
    expect(sortBtn?.textContent).toBe('최단 코스 정렬');
    fireEvent.click(sortBtn as HTMLButtonElement);

    await waitFor(() => expect(document.querySelector('.map-route-banner')).not.toBeNull());
    const banner = document.querySelector('.map-route-banner') as HTMLElement;
    expect(banner.textContent).toContain('최단 코스 49곳 · 총');
    expect(banner.textContent).toContain('신규 인허가');
    expect(screen.getByRole('tab', { name: /^지도$/ }).getAttribute('aria-selected')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: '목록 보기' }));
    await waitFor(() => expect(document.querySelector('.route-list')).not.toBeNull());
    expect(document.querySelectorAll('.route-badge').length).toBe(49);
    expect(document.querySelectorAll('.route-kind-permit').length).toBe(49);
  });
});

// ───────────────────────── 4. 카카오맵 — 현재 지도 범위(뷰포트) + 최단 코스 핀/폴리라인 ─────────────────────────

interface FakeGeo {
  swLat: number;
  swLng: number;
  neLat: number;
  neLng: number;
}

interface FakeOverlay {
  opts: { position: { lat: number; lng: number }; content: HTMLElement | string; map: unknown };
  handlers: Record<string, (...args: unknown[]) => void>;
  map: unknown;
}

describe('카카오맵 현재 지도 범위 — 확대하면 "현재 지도 N곳 목록 보기" → 목록 → 최단 코스', () => {
  it('idle 범위로 걸러진 매장만 목록에 보여 주고, 최단 코스 핀·폴리라인이 그려지며 해제하면 클러스터가 돌아온다', async () => {
    const [regions, allStores] = await Promise.all([loadRegions(), loadStores()]);
    const stores = allStores.filter((s) => s.sido === '대전광역시');
    expect(stores.length).toBeGreaterThan(500);
    const coordStores = stores.filter((s) => s.lat !== null && s.lng !== null);
    expect(coordStores.length).toBeLessThan(stores.length); // 좌표 없는 매장이 일부 있다 (클러스터 제외)

    // 대전 둔산동 일대 — 좌표 있는 매장 25곳
    const dunsan: FakeGeo = { swLat: 36.345, swLng: 127.375, neLat: 36.365, neLng: 127.405 };
    const expectedVisible = stores.filter(
      (s) => s.lat !== null && s.lng !== null && s.lat >= dunsan.swLat && s.lat <= dunsan.neLat && s.lng >= dunsan.swLng && s.lng <= dunsan.neLng,
    );
    expect(expectedVisible.length).toBe(25);

    let liveBounds: FakeGeo = { swLat: 32.5, swLng: 124.0, neLat: 40.5, neLng: 133.0 };
    const state = {
      maps: [] as Array<{ handlers: Record<string, () => void>; level: number; boundsCalls: unknown[] }>,
      clusterer: null as null | { markers: unknown[]; map: unknown },
      polylines: [] as Array<{ opts: Record<string, unknown>; map: unknown }>,
      overlays: [] as FakeOverlay[],
      circles: [] as Array<{ map: unknown }>,
    };

    class FakeLatLng {
      constructor(
        public lat: number,
        public lng: number,
      ) {}
      getLat() {
        return this.lat;
      }
      getLng() {
        return this.lng;
      }
    }
    class FakeLatLngBounds {
      constructor(
        public sw: FakeLatLng,
        public ne: FakeLatLng,
      ) {}
      getSouthWest() {
        return this.sw;
      }
      getNorthEast() {
        return this.ne;
      }
    }
    class FakeMap {
      level = 12;
      handlers: Record<string, () => void> = {};
      boundsCalls: unknown[] = [];
      draggable = true;
      zoomable = true;
      constructor(_el: HTMLElement, opts: { level: number }) {
        this.level = opts.level;
        state.maps.push(this as unknown as FakeMap);
      }
      setCenter() {}
      getCenter() {
        return null;
      }
      getBounds() {
        return new FakeLatLngBounds(new FakeLatLng(liveBounds.swLat, liveBounds.swLng), new FakeLatLng(liveBounds.neLat, liveBounds.neLng));
      }
      setLevel(l: number) {
        this.level = l;
      }
      getLevel() {
        return this.level;
      }
      setBounds(b: unknown) {
        this.boundsCalls.push(b);
      }
      panTo() {}
      relayout() {}
      setDraggable(v: boolean) {
        this.draggable = v;
      }
      setZoomable(v: boolean) {
        this.zoomable = v;
      }
    }
    class FakeMarker {
      handlers: Record<string, () => void> = {};
      constructor(public opts: unknown) {}
      setMap() {}
      getMap() {
        return null;
      }
      setTitle() {}
    }
    class FakeMarkerClusterer {
      markers: unknown[] = [];
      map: unknown;
      constructor(opts: { map: unknown }) {
        this.map = opts.map;
        state.clusterer = this as unknown as { markers: unknown[]; map: unknown };
      }
      addMarkers(list: unknown[]) {
        this.markers.push(...list);
      }
      addMarker(m: unknown) {
        this.markers.push(m);
      }
      removeMarkers(list: unknown[]) {
        this.markers = this.markers.filter((m) => !list.includes(m));
      }
      clear() {
        this.markers = [];
      }
      getMarkers() {
        return this.markers;
      }
      setMap(m: unknown) {
        this.map = m;
      }
      getMap() {
        return this.map;
      }
      redraw() {}
    }
    class FakePolyline {
      map: unknown;
      constructor(public opts: Record<string, unknown>) {
        this.map = opts.map;
        state.polylines.push(this as unknown as { opts: Record<string, unknown>; map: unknown });
      }
      setMap(m: unknown) {
        this.map = m;
      }
      setPath() {}
      setOptions() {}
    }
    class FakeCustomOverlay {
      map: unknown;
      handlers: Record<string, (...args: unknown[]) => void> = {};
      constructor(public opts: { position: { lat: number; lng: number }; content: HTMLElement | string; map: unknown }) {
        this.map = opts.map;
        state.overlays.push(this as unknown as FakeOverlay);
      }
      setMap(m: unknown) {
        this.map = m;
      }
      setPosition() {}
      setContent() {}
      getContent() {
        return this.opts.content;
      }
    }
    class FakeCircle {
      map: unknown;
      constructor(public opts: Record<string, unknown>) {
        this.map = opts.map;
        state.circles.push(this as unknown as { map: unknown });
      }
      setMap(m: unknown) {
        this.map = m;
      }
      setRadius() {}
    }

    window.kakao = {
      maps: {
        load: (cb: () => void) => cb(),
        Map: FakeMap,
        LatLng: FakeLatLng,
        LatLngBounds: FakeLatLngBounds,
        Marker: FakeMarker,
        MarkerClusterer: FakeMarkerClusterer,
        Polyline: FakePolyline,
        CustomOverlay: FakeCustomOverlay,
        Circle: FakeCircle,
        event: {
          addListener(target: unknown, type: string, handler: (...args: unknown[]) => void) {
            const t = target as { handlers?: Record<string, (...args: unknown[]) => void> };
            if (!t.handlers) t.handlers = {};
            t.handlers[type] = handler;
          },
          removeListener() {},
        },
      },
    } as unknown as NonNullable<Window['kakao']>;

    function Harness() {
      const [mapView, setMapView] = useState<MapSubView>('map');
      const [filter, setFilter] = useState<FilterState>({ ...EMPTY_FILTER });
      const filteredStores = useMemo(() => filterStores(stores, filter), [filter]);
      return (
        <MapTabScreen
          mapView={mapView}
          onMapViewChange={setMapView}
          status="trial_active"
          canView
          regions={regions as RegionsData}
          outline={null}
          stores={stores}
          storesError={null}
          storesLoading={false}
          filteredStores={filteredStores}
          filter={filter}
          onFilterChange={setFilter}
          selectedStoreId={null}
          onSelectStore={() => {}}
          onFocusStore={() => {}}
          onOpenSignup={() => {}}
          onOpenPlans={() => {}}
          kakaoState="ready"
          focusTarget={null}
          onRetryStores={() => {}}
          spotlight={null}
          onClearSpotlight={() => {}}
          onGoMap={() => {}}
          changes={null}
          changesSummary={null}
          changesError={null}
          onRetryChanges={() => {}}
          onShowChangeOnMap={() => {}}
        />
      );
    }

    render(<Harness />);
    await waitFor(() => expect(state.maps.length).toBe(1));
    const map = state.maps[0];
    // 클러스터러에 대전 좌표 매장 전부가 올라간다
    await waitFor(() => expect(state.clusterer?.markers.length).toBe(coordStores.length), { timeout: 5000 });

    // 전국 범위(축소 상태)에서는 기존처럼 "전체 590곳 목록 보기"
    await waitFor(() => expect(document.querySelector('.filter-list-link')?.textContent).toContain('전체 590곳 목록 보기'));

    // 지도를 대전 둔산동으로 확대 → idle → 현재 지도 범위 25곳
    liveBounds = dunsan;
    map.level = 6;
    map.handlers.idle();
    await waitFor(() => expect(document.querySelector('.filter-list-link')?.textContent).toContain('현재 지도 25곳 목록 보기'), {
      timeout: 3000,
    });
    expect(document.querySelector('.filter-list-link.is-viewport')).not.toBeNull();

    // '현재 지도 25곳 목록 보기' → 목록 탭에 그 25곳만
    fireEvent.click(screen.getByRole('button', { name: /현재 지도 25곳 목록 보기/ }));
    await waitFor(() => expect(document.querySelector('.store-list-page')).not.toBeNull());
    const page = document.querySelector('.store-list-page') as HTMLElement;
    expect(page.textContent).toContain('현재 지도 범위');
    expect(page.textContent).toContain('25곳');
    expect(document.querySelectorAll('.filtered-store-row').length).toBe(25);
    expect(screen.getByRole('button', { name: '해제' })).toBeTruthy();

    // 이 25곳을 최단 코스로 정렬
    fireEvent.click(document.querySelector('.store-list-actions .route-sort-btn') as HTMLElement);
    await waitFor(() => expect(document.querySelector('.route-list')).not.toBeNull());
    const summary = document.querySelector('.route-summary') as HTMLElement;
    expect(summary.textContent).toContain('최단 코스 25곳 · 총 약');
    expect(document.querySelectorAll('.route-badge').length).toBe(25);
    expect(document.querySelectorAll('.route-badge')[24].textContent).toBe('25');

    // 지도에서 동선 보기 → 번호 핀 25개(100곳 이하) + #03A94D 폴리라인 25점 + 클러스터 숨김
    fireEvent.click(screen.getByRole('button', { name: '지도에서 동선 보기' }));
    await waitFor(() => expect(state.polylines.length).toBe(1));
    await waitFor(() => expect(state.overlays.length).toBe(25));
    const line = state.polylines[0];
    expect(line.opts.strokeColor).toBe('#03A94D');
    expect(line.opts.strokeWeight).toBe(4);
    expect((line.opts.path as unknown[]).length).toBe(25);
    expect(state.circles.length).toBe(0);
    const numbers = state.overlays.map((o) => (o.opts.content as HTMLElement).textContent);
    expect(numbers).toEqual(Array.from({ length: 25 }, (_, i) => String(i + 1)));
    expect((state.overlays[0].opts.content as HTMLElement).className).toBe('route-pin');
    await waitFor(() => expect(state.clusterer?.map).toBeNull());
    // 목록 → 지도로 다시 들어오면 카카오맵 인스턴스가 새로 만들어지고, 그 지도가 코스 전체 범위로 맞춰진다
    const mapAfter = state.maps[state.maps.length - 1];
    expect(state.maps.length).toBeGreaterThan(1);
    expect(mapAfter.boundsCalls.length).toBeGreaterThan(0);

    // 동선 해제 → 핀·선 제거 + 클러스터 복귀
    fireEvent.click(screen.getByRole('button', { name: '동선 해제' }));
    await waitFor(() => expect(document.querySelector('.map-route-banner')).toBeNull());
    expect(state.polylines[0].map).toBeNull();
    expect(state.overlays.every((o) => o.map === null)).toBe(true);
    await waitFor(() => expect(state.clusterer?.map).not.toBeNull());
    await waitFor(() => expect(state.clusterer?.markers.length).toBe(coordStores.length), { timeout: 5000 });
  });
});
