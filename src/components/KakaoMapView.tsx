import { useEffect, useMemo, useRef, useState } from 'react';
import type { FilterState, FocusTarget, RegionsData, Store } from '../types';
import { formatNumber } from '../lib/format';
import { hasCoords } from '../lib/data';
import type { RouteStop, RouteStopItem } from '../lib/routeSort';
import { planRoutePins } from '../lib/routeSort';
import type { MapViewport } from '../lib/viewport';

interface KakaoMapViewProps {
  regions: RegionsData | null;
  stores: Store[] | null;
  filteredStores: Store[];
  filter: FilterState;
  filterActive: boolean;
  canView: boolean;
  focusTarget: FocusTarget | null;
  onSelectStore: (store: Store) => void;
  /** 최단 코스 모드 — 번호 핀 1..30 과 #03A94D 동선(폴리라인)을 그린다 */
  routeStops?: RouteStop<RouteStopItem>[] | null;
  /** 현재 지도 화면 범위(뷰포트) — idle 마다 부모로 올린다 */
  onBoundsChange?: (viewport: MapViewport) => void;
}

/** 클러스터 개수 구간: [10, 100, 1000] → 4개 스타일 (10 미만 / 100 미만 / 1000 미만 / 1000 이상) */
const CLUSTER_STYLES: Array<Record<string, string>> = [
  {
    width: '32px',
    height: '32px',
    background: '#03A94D',
    borderRadius: '16px',
    color: '#ffffff',
    fontSize: '12px',
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: '32px',
    fontFamily: 'Pretendard, sans-serif',
    boxShadow: '0 0 0 2px #ffffff',
  },
  {
    width: '38px',
    height: '38px',
    background: '#029645',
    borderRadius: '19px',
    color: '#ffffff',
    fontSize: '13px',
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: '38px',
    fontFamily: 'Pretendard, sans-serif',
    boxShadow: '0 0 0 2px #ffffff',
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
    boxShadow: '0 0 0 2px #ffffff',
  },
  {
    width: '56px',
    height: '56px',
    background: '#14532D',
    borderRadius: '28px',
    color: '#ffffff',
    fontSize: '15px',
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: '56px',
    fontFamily: 'Pretendard, sans-serif',
    boxShadow: '0 0 0 2px #ffffff',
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
  routeStops = null,
  onBoundsChange,
}: KakaoMapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<KakaoMap | null>(null);
  const clustererRef = useRef<KakaoMarkerClusterer | null>(null);
  const markerByIdRef = useRef<Map<string, KakaoMarker>>(new Map());
  const selectStoreRef = useRef(onSelectStore);
  selectStoreRef.current = onSelectStore;
  const onBoundsChangeRef = useRef(onBoundsChange);
  onBoundsChangeRef.current = onBoundsChange;

  const [allMarkersReady, setAllMarkersReady] = useState(false);
  const [builtCount, setBuiltCount] = useState(0);
  const prevFilterActiveRef = useRef(false);
  const prevRouteActiveRef = useRef(false);
  const routeActive = Boolean(canView && routeStops && routeStops.length > 0);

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

    // 현재 지도 범위(뷰포트)를 idle 마다 부모로 올린다 — 드래그·줌이 멈춘 뒤 120ms 디바운스
    let idleTimer = 0;
    const emitBounds = () => {
      const m = mapRef.current;
      if (!m || typeof m.getBounds !== 'function') return;
      const bounds = m.getBounds();
      if (!bounds || typeof bounds.getSouthWest !== 'function' || typeof bounds.getNorthEast !== 'function') return;
      const sw = bounds.getSouthWest();
      const ne = bounds.getNorthEast();
      onBoundsChangeRef.current?.({
        swLat: sw.getLat(),
        swLng: sw.getLng(),
        neLat: ne.getLat(),
        neLng: ne.getLng(),
        level: m.getLevel(),
      });
    };
    k.maps.event.addListener(map, 'idle', () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(emitBounds, 120);
    });
    // 맵 생성 직후 초기 범위도 한 번 알린다
    idleTimer = window.setTimeout(emitBounds, 0);

    const ro = new ResizeObserver(() => {
      try {
        map.relayout();
      } catch {
        // ignore
      }
    });
    ro.observe(el);

    return () => {
      window.clearTimeout(idleTimer);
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
    prevRouteActiveRef.current = false;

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

  // 3) 필터 변경 시 클러스터러 마커 교체 (전체 ↔ 필터 결과) · 최단 코스 중에는 클러스터 숨김
  useEffect(() => {
    if (!allMarkersReady || !canView) {
      prevFilterActiveRef.current = filterActive;
      prevRouteActiveRef.current = routeActive;
      return;
    }
    const clusterer = clustererRef.current;
    const map = mapRef.current;
    if (!clusterer || !map) return;

    const wasActive = prevFilterActiveRef.current;
    const wasRoute = prevRouteActiveRef.current;
    prevFilterActiveRef.current = filterActive;
    prevRouteActiveRef.current = routeActive;

    if (routeActive) {
      // 최단 코스 모드: 클러스터 점 대신 번호 핀(1..30)만 보이도록 클러스터러를 지도에서 뗀다
      clusterer.clear();
      clusterer.setMap(null);
      return;
    }
    if (!filterActive && !wasActive && !wasRoute) return; // 첫 전체 표시는 2)에서 이미 추가됨
    clusterer.setMap(map); // 최단 코스 해제 시 다시 붙인다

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
  }, [allMarkersReady, canView, filterActive, filteredStores, routeActive]);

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

  // 5-b) 최단 코스 모드 — #03A94D 폴리라인 + 번호 원형 핀(1..30) + 코스 전체가 보이게 자동 맞춤
  useEffect(() => {
    const k = window.kakao;
    const map = mapRef.current;
    if (!k || !map) return;
    if (!canView || !routeStops || routeStops.length === 0) return;

    const path = routeStops.map((s) => new k.maps.LatLng(s.item.lat, s.item.lng));
    const line = new k.maps.Polyline({
      map,
      path,
      strokeWeight: 4,
      strokeColor: '#03A94D',
      strokeOpacity: 0.92,
      strokeStyle: 'solid',
      zIndex: 5,
    });

    const overlays: KakaoCustomOverlay[] = [];
    const dots: KakaoCircle[] = [];
    const plan = planRoutePins(routeStops.length);
    for (const idx of plan.numbered) {
      const stop = routeStops[idx];
      const el = document.createElement('div');
      el.className = 'route-pin';
      el.textContent = String(stop.order);
      el.setAttribute('title', `${stop.order}. ${stop.item.name}`);
      el.setAttribute('aria-label', `${stop.order}번 ${stop.item.name}`);
      const overlay = new k.maps.CustomOverlay({
        map,
        position: new k.maps.LatLng(stop.item.lat, stop.item.lng),
        content: el,
        xAnchor: 0.5,
        yAnchor: 0.5,
        zIndex: 10 + stop.order,
        clickable: true,
      });
      k.maps.event.addListener(overlay, 'click', () => {
        if (stop.item.store) selectStoreRef.current(stop.item.store);
      });
      overlays.push(overlay);
    }
    // 100곳을 넘으면 나머지 정류장은 작은 점으로 (지도 가독성·속도)
    const dotRadius = Math.max(8, 10 * Math.pow(2, Math.max(0, map.getLevel() - 5)));
    for (const idx of plan.dots) {
      const stop = routeStops[idx];
      const dot = new k.maps.Circle({
        map,
        center: new k.maps.LatLng(stop.item.lat, stop.item.lng),
        radius: dotRadius,
        strokeWeight: 1,
        strokeColor: '#ffffff',
        strokeOpacity: 0.9,
        strokeStyle: 'solid',
        fillColor: '#03A94D',
        fillOpacity: 0.85,
        zIndex: 4,
      });
      dots.push(dot);
    }

    // 코스 전체가 한눈에 보이도록 경계 상자로 맞춤
    let minLat = Infinity;
    let minLng = Infinity;
    let maxLat = -Infinity;
    let maxLng = -Infinity;
    for (const s of routeStops) {
      if (s.item.lat < minLat) minLat = s.item.lat;
      if (s.item.lat > maxLat) maxLat = s.item.lat;
      if (s.item.lng < minLng) minLng = s.item.lng;
      if (s.item.lng > maxLng) maxLng = s.item.lng;
    }
    const span = Math.max(maxLat - minLat, maxLng - minLng);
    const pad = Math.max(span * 0.1, 0.004);
    const sw = new k.maps.LatLng(minLat - pad, minLng - pad);
    const ne = new k.maps.LatLng(maxLat + pad, maxLng + pad);
    map.setBounds(new k.maps.LatLngBounds(sw, ne), 36, 24, 72, 24);

    return () => {
      line.setMap(null);
      for (const o of overlays) o.setMap(null);
      for (const d of dots) d.setMap(null);
    };
  }, [canView, routeStops]);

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
