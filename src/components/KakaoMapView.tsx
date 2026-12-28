import { useEffect, useMemo, useRef, useState } from 'react';
import type { FilterState, FocusTarget, RegionsData, Store } from '../types';
import { formatNumber } from '../lib/format';
import { hasCoords } from '../lib/data';

interface KakaoMapViewProps {
  regions: RegionsData | null;
  stores: Store[] | null;
  filteredStores: Store[];
  filter: FilterState;
  filterActive: boolean;
  canView: boolean;
  focusTarget: FocusTarget | null;
  onSelectStore: (store: Store) => void;
}

/** 클러스터 개수 구간: [10, 100, 1000] → 4개 스타일 (10 미만 / 100 미만 / 1000 미만 / 1000 이상) */
const CLUSTER_STYLES: Array<Record<string, string>> = [
  {
    width: '32px',
    height: '32px',
    background: '#10B981',
    borderRadius: '16px',
    color: '#ffffff',
    fontSize: '12px',
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: '32px',
    fontFamily: 'Pretendard, sans-serif',
    boxShadow: '0 0 0 3px #ffffff, 0 4px 12px rgba(15,23,42,0.28)',
  },
  {
    width: '38px',
    height: '38px',
    background: '#059669',
    borderRadius: '19px',
    color: '#ffffff',
    fontSize: '13px',
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: '38px',
    fontFamily: 'Pretendard, sans-serif',
    boxShadow: '0 0 0 3px #ffffff, 0 4px 12px rgba(15,23,42,0.28)',
  },
  {
    width: '46px',
    height: '46px',
    background: '#047857',
    borderRadius: '23px',
    color: '#ffffff',
    fontSize: '14px',
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: '46px',
    fontFamily: 'Pretendard, sans-serif',
    boxShadow: '0 0 0 3px #ffffff, 0 6px 14px rgba(15,23,42,0.3)',
  },
  {
    width: '56px',
    height: '56px',
    background: '#0F172A',
    borderRadius: '28px',
    color: '#34D399',
    fontSize: '15px',
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: '56px',
    fontFamily: 'Pretendard, sans-serif',
    boxShadow: '0 0 0 3px #10B981, 0 6px 16px rgba(15,23,42,0.35)',
  },
];

const NATION_CENTER = { lat: 36.35, lng: 127.8, level: 12 };

/**
 * 카카오맵 JS SDK (clusterer, services) 실제 지도.
 * - 열람 상태(체험 중·구독): 좌표가 있는 18,069개 매장을 MarkerClusterer 로 표시
 *   (averageCenter: true, minLevel: 6, 커스텀 클러스터 스타일, 클러스터 클릭 시 확대)
 * - 필터 변경 시 클러스터러의 마커만 교체, 시·도/시·군·구 선택 시 해당 영역으로 이동
 * - 잠금 상태: 마커 없이 지도 타일만 표시 (MapScreen 페이월이 위를 덮고 흐리게 처리)
 */
export function KakaoMapView({
  regions,
  stores,
  filteredStores,
  filter,
  filterActive,
  canView,
  focusTarget,
  onSelectStore,
}: KakaoMapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<KakaoMap | null>(null);
  const clustererRef = useRef<KakaoMarkerClusterer | null>(null);
  const markerByIdRef = useRef<Map<string, KakaoMarker>>(new Map());
  const selectStoreRef = useRef(onSelectStore);
  selectStoreRef.current = onSelectStore;

  const [allMarkersReady, setAllMarkersReady] = useState(false);
  const [builtCount, setBuiltCount] = useState(0);
  const prevFilterActiveRef = useRef(false);

  const coordTotal = useMemo(() => {
    if (!stores) return 0;
    let n = 0;
    for (const s of stores) if (s.lat !== null && s.lng !== null) n += 1;
    return n;
  }, [stores]);

  // 1) 지도 생성
  useEffect(() => {
    const k = window.kakao;
    const el = containerRef.current;
    if (!k || !el) return;
    const map = new k.maps.Map(el, {
      center: new k.maps.LatLng(NATION_CENTER.lat, NATION_CENTER.lng),
      level: NATION_CENTER.level,
    });
    mapRef.current = map;

    const ro = new ResizeObserver(() => {
      try {
        map.relayout();
      } catch {
        // ignore
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      const c = clustererRef.current;
      if (c) {
        c.clear();
        c.setMap(null);
      }
      clustererRef.current = null;
      markerByIdRef.current = new Map();
      mapRef.current = null;
    };
  }, []);

  // 2) 전체 마커 + 클러스터러 구축 (열람 상태일 때만 · rAF 로 나눠 그려 UI 블로킹 최소화)
  useEffect(() => {
    const k = window.kakao;
    const map = mapRef.current;
    if (!k || !map) return;

    const old = clustererRef.current;
    if (old) {
      old.clear();
      old.setMap(null);
      clustererRef.current = null;
    }
    markerByIdRef.current = new Map();
    setAllMarkersReady(false);
    setBuiltCount(0);
    prevFilterActiveRef.current = false;

    if (!canView || !stores) return;

    const clusterer = new k.maps.MarkerClusterer({
      map,
      averageCenter: true,
      minLevel: 6,
      minClusterSize: 2,
      disableClickZoom: false,
      calculator: [10, 100, 1000],
      styles: CLUSTER_STYLES,
    });
    clustererRef.current = clusterer;

    const coordStores = stores.filter(hasCoords);
    const markerById = new Map<string, KakaoMarker>();
    markerByIdRef.current = markerById;

    let cancelled = false;
    let raf = 0;
    let index = 0;
    const BATCH = 1200;

    const step = () => {
      if (cancelled) return;
      const end = Math.min(index + BATCH, coordStores.length);
      const batch: KakaoMarker[] = [];
      for (; index < end; index++) {
        const s = coordStores[index];
        const marker = new k.maps.Marker({
          position: new k.maps.LatLng(s.lat, s.lng),
          title: s.name,
          clickable: true,
        });
        k.maps.event.addListener(marker, 'click', () => {
          selectStoreRef.current(s);
        });
        markerById.set(s.id, marker);
        batch.push(marker);
      }
      clusterer.addMarkers(batch);
      setBuiltCount(index);
      if (index < coordStores.length) {
        raf = requestAnimationFrame(step);
      } else {
        setAllMarkersReady(true);
      }
    };
    raf = requestAnimationFrame(step);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      clusterer.clear();
      clusterer.setMap(null);
      if (clustererRef.current === clusterer) clustererRef.current = null;
      if (markerByIdRef.current === markerById) markerByIdRef.current = new Map();
    };
  }, [canView, stores]);

  // 3) 필터 변경 시 클러스터러 마커 교체 (전체 ↔ 필터 결과)
  useEffect(() => {
    if (!allMarkersReady || !canView) {
      prevFilterActiveRef.current = filterActive;
      return;
    }
    const clusterer = clustererRef.current;
    if (!clusterer) return;

    const wasActive = prevFilterActiveRef.current;
    prevFilterActiveRef.current = filterActive;
    if (!filterActive && !wasActive) return; // 첫 전체 표시는 2)에서 이미 추가됨

    const markerById = markerByIdRef.current;
    let targets: KakaoMarker[];
    if (filterActive) {
      targets = [];
      for (const s of filteredStores) {
        if (s.lat === null || s.lng === null) continue;
        const m = markerById.get(s.id);
        if (m) targets.push(m);
      }
    } else {
      targets = Array.from(markerById.values());
    }

    let cancelled = false;
    let raf = 0;
    clusterer.clear();

    let i = 0;
    const BATCH = 2500;
    const step = () => {
      if (cancelled) return;
      const chunk = targets.slice(i, i + BATCH);
      i += BATCH;
      if (chunk.length) clusterer.addMarkers(chunk);
      if (i < targets.length) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [allMarkersReady, canView, filterActive, filteredStores]);

  // 4) 시·도 / 시·군·구 선택 시 해당 영역으로 이동
  useEffect(() => {
    const k = window.kakao;
    const map = mapRef.current;
    if (!k || !map) return;

    if (!filter.sido || !regions) {
      map.setCenter(new k.maps.LatLng(NATION_CENTER.lat, NATION_CENTER.lng));
      map.setLevel(NATION_CENTER.level);
      return;
    }
    const sido = regions.sidos.find((s) => s.name === filter.sido);
    if (!sido) return;
    const sgg = filter.sgg ? sido.sggs.find((g) => g.code === filter.sgg) : null;
    const bounds = sgg?.bounds ?? sido.bounds;
    if (!bounds) return;

    const [minLat, minLng, maxLat, maxLng] = bounds;
    const padLat = Math.max((maxLat - minLat) * 0.08, 0.008);
    const padLng = Math.max((maxLng - minLng) * 0.08, 0.008);
    const sw = new k.maps.LatLng(minLat - padLat, minLng - padLng);
    const ne = new k.maps.LatLng(maxLat + padLat, maxLng + padLng);
    map.setBounds(new k.maps.LatLngBounds(sw, ne));
    if (map.getLevel() < 4) map.setLevel(4);
  }, [filter.sido, filter.sgg, regions]);

  // 5) 검색 결과 선택 등 특정 매장으로 포커스
  useEffect(() => {
    const k = window.kakao;
    const map = mapRef.current;
    if (!k || !map || !focusTarget) return;
    map.setLevel(4);
    map.panTo(new k.maps.LatLng(focusTarget.lat, focusTarget.lng));
  }, [focusTarget]);

  // 6) 잠금 상태에서는 지도 드래그·줌 비활성화
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setDraggable(canView);
    map.setZoomable(canView);
  }, [canView]);

  return (
    <div className="kakao-map" aria-label="카카오맵 전국 PC방 지도">
      <div ref={containerRef} className="kakao-map-root" />
      {canView && stores && !allMarkersReady ? (
        <div className="kakao-progress" role="status">
          <span className="spinner" aria-hidden="true" />
          지도 핀 준비 중… {formatNumber(builtCount)} / {formatNumber(coordTotal)}
        </div>
      ) : null}
    </div>
  );
}
