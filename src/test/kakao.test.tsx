import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import { KakaoMapView } from '../components/KakaoMapView';
import { EMPTY_FILTER, filterStores, loadRegions, loadStores } from '../lib/data';
import type { FilterState, RegionsData, Store } from '../types';

interface FakeMarker {
  opts: { position: { lat: number; lng: number }; title?: string; clickable?: boolean };
  handlers: Record<string, () => void>;
}

interface FakeClusterer {
  opts: Record<string, unknown>;
  markers: FakeMarker[];
  map: unknown;
  cleared: number;
}

interface FakeMap {
  opts: { center: { lat: number; lng: number }; level: number };
  level: number;
  center: { lat: number; lng: number } | null;
  bounds: unknown[];
  panned: Array<{ lat: number; lng: number }>;
  draggable: boolean;
  zoomable: boolean;
  relayouts: number;
}

interface FakeState {
  maps: FakeMap[];
  clusterers: FakeClusterer[];
  markers: FakeMarker[];
}

/**
 * 카카오맵 JS SDK 를 가짜로 대체해 MarkerClusterer 옵션·마커 18,069개 생성·필터 교체·
 * 영역 이동·포커스·잠금 전환 코드 경로를 검증한다. (실제 카카오 서버 호출 없음)
 */
describe('KakaoMapView — MarkerClusterer 연동 로직 (SDK 목)', () => {
  let state: FakeState;

  beforeEach(() => {
    state = { maps: [], clusterers: [], markers: [] };

    class FakeLatLng {
      constructor(
        public lat: number,
        public lng: number,
      ) {}
    }
    class FakeLatLngBounds {
      constructor(
        public sw: FakeLatLng,
        public ne: FakeLatLng,
      ) {}
    }
    class FakeMap {
      opts: { center: { lat: number; lng: number }; level: number };
      level: number;
      center: { lat: number; lng: number } | null;
      bounds: unknown[] = [];
      panned: Array<{ lat: number; lng: number }> = [];
      draggable = true;
      zoomable = true;
      relayouts = 0;
      constructor(_el: HTMLElement, opts: { center: { lat: number; lng: number }; level: number }) {
        this.opts = opts;
        this.level = opts.level;
        this.center = opts.center;
        state.maps.push(this as unknown as FakeMap);
      }
      setCenter(ll: { lat: number; lng: number }) {
        this.center = ll;
      }
      getCenter() {
        return this.center;
      }
      setLevel(level: number) {
        this.level = level;
      }
      getLevel() {
        return this.level;
      }
      setBounds(b: unknown) {
        this.bounds.push(b);
        this.level = 9;
      }
      panTo(ll: { lat: number; lng: number }) {
        this.panned.push(ll);
        this.center = ll;
      }
      relayout() {
        this.relayouts += 1;
      }
      setDraggable(v: boolean) {
        this.draggable = v;
      }
      setZoomable(v: boolean) {
        this.zoomable = v;
      }
    }
    class FakeKakaoMarker {
      opts: { position: { lat: number; lng: number }; title?: string; clickable?: boolean };
      handlers: Record<string, () => void> = {};
      constructor(opts: FakeMarker['opts']) {
        this.opts = opts;
        state.markers.push(this as unknown as FakeMarker);
      }
      setMap() {}
      getMap() {
        return null;
      }
      setTitle() {}
    }
    class FakeMarkerClusterer {
      opts: Record<string, unknown>;
      markers: FakeMarker[] = [];
      map: unknown;
      cleared = 0;
      constructor(opts: Record<string, unknown>) {
        this.opts = opts;
        this.map = opts.map;
        state.clusterers.push(this as unknown as FakeClusterer);
      }
      addMarkers(list: FakeMarker[]) {
        this.markers.push(...list);
      }
      addMarker(m: FakeMarker) {
        this.markers.push(m);
      }
      removeMarkers(list: FakeMarker[]) {
        this.markers = this.markers.filter((m) => !list.includes(m));
      }
      clear() {
        this.cleared += 1;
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

    window.kakao = {
      maps: {
        load: (cb: () => void) => cb(),
        Map: FakeMap,
        LatLng: FakeLatLng,
        LatLngBounds: FakeLatLngBounds,
        Marker: FakeKakaoMarker,
        MarkerClusterer: FakeMarkerClusterer,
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
  });

  afterEach(() => {
    cleanup();
    delete window.kakao;
  });

  it('전체 18,069개 마커를 클러스터러에 등록하고 필터·영역이동·포커스·잠금이 동작한다', async () => {
    const [regions, stores] = await Promise.all([loadRegions(), loadStores()]);
    const onSelect = vi.fn<(s: Store) => void>();

    const baseProps = {
      regions: regions as RegionsData,
      stores,
      filteredStores: stores,
      filter: EMPTY_FILTER as FilterState,
      filterActive: false,
      canView: true,
      focusTarget: null,
      onSelectStore: onSelect,
    };

    const { rerender } = render(<KakaoMapView {...baseProps} />);
    const map = state.maps[0];
    expect(map).toBeDefined();
    expect(map.opts.level).toBe(12);

    // 청크 단위(rAF)로 18,069개 마커가 모두 등록된다
    await waitFor(() => expect(state.clusterers[0]?.markers.length).toBe(18069), { timeout: 5000 });
    const clusterer = state.clusterers[0];
    expect(clusterer.opts.averageCenter).toBe(true);
    expect(clusterer.opts.minLevel).toBe(6);
    expect(clusterer.opts.minClusterSize).toBe(2);
    expect(clusterer.opts.disableClickZoom).toBe(false);
    expect(clusterer.opts.calculator).toEqual([10, 100, 1000]);
    expect(Array.isArray(clusterer.opts.styles)).toBe(true);
    expect((clusterer.opts.styles as unknown[]).length).toBe(4);
    expect(state.markers.length).toBe(18069);
    const first = state.markers[0];
    expect(first.opts.clickable).toBe(true);
    expect(first.opts.position.lat).toBeGreaterThan(33);
    expect(first.opts.position.lat).toBeLessThan(39);

    // 마커 클릭 → onSelectStore(store)
    first.handlers.click();
    expect(onSelect).toHaveBeenCalledTimes(1);
    const clickedStore = onSelect.mock.calls[0][0];
    expect(clickedStore.id).toBeTruthy();
    expect(clickedStore.lat).toBe(first.opts.position.lat);

    // 경기도 필터 → 해당 시·도(좌표 4,710개)만 클러스터러에 남고 지도 영역이 이동한다
    const gyeonggiFilter: FilterState = { ...EMPTY_FILTER, sido: '경기도' };
    const gyeonggiStores = filterStores(stores, gyeonggiFilter);
    rerender(
      <KakaoMapView {...baseProps} filter={gyeonggiFilter} filterActive filteredStores={gyeonggiStores} />,
    );
    await waitFor(() => expect(clusterer.markers.length).toBe(4710), { timeout: 5000 });
    expect(map.bounds.length).toBeGreaterThan(0);

    // 시·군·구 필터
    const sggFilter: FilterState = { ...EMPTY_FILTER, sido: '경기도', sgg: '3910000' };
    const sggStores = filterStores(stores, sggFilter);
    rerender(<KakaoMapView {...baseProps} filter={sggFilter} filterActive filteredStores={sggStores} />);
    await waitFor(() => expect(clusterer.markers.length).toBe(553), { timeout: 5000 });

    // 필터 해제 → 전체 복원
    rerender(<KakaoMapView {...baseProps} />);
    await waitFor(() => expect(clusterer.markers.length).toBe(18069), { timeout: 5000 });

    // 검색 결과 포커스 → 레벨 4 + panTo
    rerender(<KakaoMapView {...baseProps} focusTarget={{ lat: 37.582543, lng: 126.998768, nonce: 1 }} />);
    await waitFor(() => expect(map.panned.length).toBeGreaterThan(0));
    expect(map.panned[map.panned.length - 1]).toEqual({ lat: 37.582543, lng: 126.998768 });
    expect(map.level).toBe(4);

    // 잠금 전환 → 마커 제거 + 드래그/줌 비활성화
    rerender(<KakaoMapView {...baseProps} canView={false} filteredStores={[]} />);
    await waitFor(() => expect(clusterer.markers.length).toBe(0));
    expect(map.draggable).toBe(false);
    expect(map.zoomable).toBe(false);
  });
});
