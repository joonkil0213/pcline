import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AccessStatus,
  ChangesData,
  ChangesSummary,
  FilterState,
  FocusTarget,
  MapSpotlight,
  MapSubView,
  OutlineData,
  RegionsData,
  Store,
  StoreChange,
} from '../types';
import type { KakaoSdkState } from '../hooks/useKakaoSdk';
import { EMPTY_FILTER, countWithCoords, isFilterActive } from '../lib/data';
import { formatNumber } from '../lib/format';
import {
  buildActiveRoute,
  changesToRouteItems,
  storesToRouteItems,
  type ActiveRoute,
  type GeoPoint,
  type RouteStopItem,
} from '../lib/routeSort';
import {
  VIEWPORT_MAX_LEVEL,
  filterStoresInViewport,
  sameViewport,
  type MapViewport,
} from '../lib/viewport';
import { ListIcon, MapIcon } from './Icons';
import { MapScreen } from './MapScreen';
import { PermitsPanel } from './PermitsPanel';
import { RegionsScreen } from './RegionsScreen';
import { StoreListScreen } from './StoreListScreen';

interface MapTabScreenProps {
  mapView: MapSubView;
  onMapViewChange: (view: MapSubView) => void;
  status: AccessStatus;
  canView: boolean;
  regions: RegionsData | null;
  outline: OutlineData | null;
  stores: Store[] | null;
  storesError: string | null;
  storesLoading: boolean;
  filteredStores: Store[];
  filter: FilterState;
  onFilterChange: (next: FilterState) => void;
  selectedStoreId: string | null;
  onSelectStore: (store: Store) => void;
  onFocusStore: (store: Store) => void;
  onOpenSignup: () => void;
  onOpenPlans: () => void;
  kakaoState: KakaoSdkState;
  focusTarget: FocusTarget | null;
  onRetryStores: () => void;
  spotlight: MapSpotlight | null;
  onClearSpotlight: () => void;
  /** 목록에서 시·도/시·군·구를 눌러 지도로 갈 때 */
  onGoMap: (sido: string | null, sgg: string | null) => void;
  /** 신규 인허가(변동 공지) — 잠금 상태에서는 집계만 표시 */
  changes: ChangesData | null;
  changesSummary: ChangesSummary | null;
  changesError: string | null;
  onRetryChanges: () => void;
  onShowChangeOnMap: (item: StoreChange) => void;
}

/**
 * 현재 위치를 짧게(2.5초) 물어본다. 거부·미지원·시간 초과면 null —
 * 최단 코스는 그때 '첫 매장 기준'으로 자연스럽게 대체된다 (절대 막지 않는다).
 */
function requestCurrentPosition(timeoutMs: number): Promise<GeoPoint | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    let done = false;
    let timer = 0;
    const finish = (point: GeoPoint | null) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      resolve(point);
    };
    timer = window.setTimeout(() => finish(null), timeoutMs + 300);
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => finish({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => finish(null),
        { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 60000 },
      );
    } catch {
      finish(null);
    }
  });
}

/** PC방지도 탭 — `지도 / 목록 / 신규 인허가` 세그먼트 전환 + 지도(KakaoMap)/전국 목록/변동 공지 + 최단 코스·현재 지도 범위 */
export function MapTabScreen({
  mapView,
  onMapViewChange,
  status,
  canView,
  regions,
  outline,
  stores,
  storesError,
  storesLoading,
  filteredStores,
  filter,
  onFilterChange,
  selectedStoreId,
  onSelectStore,
  onFocusStore,
  onOpenSignup,
  onOpenPlans,
  kakaoState,
  focusTarget,
  onRetryStores,
  spotlight,
  onClearSpotlight,
  onGoMap,
  changes,
  changesSummary,
  changesError,
  onRetryChanges,
  onShowChangeOnMap,
}: MapTabScreenProps) {
  // 필터가 걸린 상태에서 목록 탭을 열면 실제 매장 목록을 먼저 보여 준다.
  // '전체 지역 보기'를 눌렀을 때만 16 시·도 → 230 시·군·구 집계로 전환.
  const [showAggregate, setShowAggregate] = useState(false);
  // 현재 지도 화면 범위(카카오맵 idle 마다 갱신) — 시·도를 고르지 않고 확대해도 목록·최단 코스로 볼 수 있다
  const [viewport, setViewport] = useState<MapViewport | null>(null);
  // 목록 탭에서 '현재 지도 범위'만 보여 주는 중인지
  const [viewportList, setViewportList] = useState(false);
  // 최단 코스 모드 (최대 30곳 · 지도/목록 공용)
  const [route, setRoute] = useState<ActiveRoute | null>(null);
  const [routePending, setRoutePending] = useState(false);
  const routeReqRef = useRef(0);

  const filterActive = isFilterActive(filter);
  const filterKey = `${filter.sido ?? ''}|${filter.sgg ?? ''}|${filter.category}|${filter.query.trim()}|${filter.noCoords ? 1 : 0}`;

  useEffect(() => {
    setShowAggregate(false);
    if (mapView !== 'list') setViewportList(false);
  }, [mapView]);

  useEffect(() => {
    if (!filterActive) setShowAggregate(false);
  }, [filterActive]);

  // 필터 조건이 바뀌면 이전 목록 기준의 최단 코스는 해제한다
  useEffect(() => {
    routeReqRef.current += 1;
    setRoute(null);
    setRoutePending(false);
  }, [filterKey]);

  // 열람 권한이 사라지면 최단 코스 상태 정리
  useEffect(() => {
    if (!canView) {
      routeReqRef.current += 1;
      setRoute(null);
      setRoutePending(false);
      setViewportList(false);
    }
  }, [canView]);

  const coordCount = useMemo(() => countWithCoords(filteredStores), [filteredStores]);
  const visibleInMap = useMemo(() => filterStoresInViewport(filteredStores, viewport), [filteredStores, viewport]);
  // 확대(level <= 9)해서 실제로 필터 결과의 일부만 화면에 들어올 때만 '현재 지도 범위' 모드
  const viewportActive = Boolean(
    canView &&
      viewport &&
      (viewport.level === undefined || viewport.level <= VIEWPORT_MAX_LEVEL) &&
      visibleInMap.length > 0 &&
      visibleInMap.length < coordCount,
  );

  useEffect(() => {
    if (viewportList && !viewportActive) setViewportList(false);
  }, [viewportList, viewportActive]);

  const handleBoundsChange = useCallback((next: MapViewport) => {
    setViewport((prev) => (sameViewport(prev, next) ? prev : next));
  }, []);

  const startRoute = useCallback(
    async (source: ActiveRoute['source'], items: RouteStopItem[]): Promise<ActiveRoute | null> => {
      const reqId = ++routeReqRef.current;
      setRoutePending(true);
      const gps = await requestCurrentPosition(2500);
      if (reqId !== routeReqRef.current) return null;
      const next = buildActiveRoute(source, items, gps);
      setRoutePending(false);
      setRoute(next);
      return next;
    },
    [],
  );

  const clearRoute = useCallback(() => {
    routeReqRef.current += 1;
    setRoutePending(false);
    setRoute(null);
  }, []);

  // 지도에서 정렬 — 확대해서 '현재 지도 범위'가 켜져 있으면 그 보이는 매장만, 아니면 필터 결과 전체
  const startStoreRouteFromMap = () => {
    const pool = viewportActive ? visibleInMap : filteredStores;
    void startRoute('store', storesToRouteItems(pool));
  };

  // 목록에서 정렬 — 목록이 '현재 지도 범위'를 보여 주고 있으면 그 목록, 아니면 필터 결과 목록
  const startStoreRouteFromList = () => {
    const pool = viewportList && viewportActive ? visibleInMap : filteredStores;
    void startRoute('store', storesToRouteItems(pool));
  };

  // 신규 인허가에서 정렬 — 그 화면에 보이는 변동 공지(좌표 있는 곳)를 최단 코스로 지도에 연다
  const startPermitRoute = (items: StoreChange[]) => {
    void startRoute('permit', changesToRouteItems(items)).then((next) => {
      if (!next) return;
      setShowAggregate(false);
      onMapViewChange('map');
    });
  };

  const openFilteredList = () => {
    setShowAggregate(false);
    setViewportList(false);
    onMapViewChange('list');
  };

  // '현재 지도 N곳 목록 보기' → 목록 탭에서 지금 지도에 보이는 매장만 표시
  const openViewportList = () => {
    setShowAggregate(false);
    setViewportList(true);
    onMapViewChange('list');
  };

  // 최단 코스 배너의 '목록 보기' → 최단 코스 목록으로
  const openRouteList = () => {
    setShowAggregate(false);
    onMapViewChange('list');
  };

  // 세그먼트 배지 — 누구나 볼 수 있는 공개 집계(신규 인허가 건수)
  const permitCount = changesSummary?.counts.new ?? (canView ? changes?.counts.new ?? null : null);

  const listCommon = {
    regions,
    stores,
    filter,
    onResetFilter: () => onFilterChange({ ...EMPTY_FILTER }),
    onShowAllRegions: () => setShowAggregate(true),
    onSelectStore,
    routePending,
    onStartRoute: startStoreRouteFromList,
    onClearRoute: clearRoute,
    onShowRouteOnMap: () => onMapViewChange('map'),
  };

  return (
    <div className="map-tab">
      <div className="map-tab-bar">
        <div className="segmented" role="tablist" aria-label="PC방지도 구분">
          <button
            type="button"
            role="tab"
            aria-selected={mapView === 'map'}
            className={`segmented-btn${mapView === 'map' ? ' is-active' : ''}`}
            onClick={() => onMapViewChange('map')}
          >
            <MapIcon size={15} />
            지도
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mapView === 'list'}
            className={`segmented-btn${mapView === 'list' ? ' is-active' : ''}`}
            onClick={() => onMapViewChange('list')}
          >
            <ListIcon size={15} />
            목록
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mapView === 'permits'}
            className={`segmented-btn segmented-permits${mapView === 'permits' ? ' is-active' : ''}`}
            onClick={() => onMapViewChange('permits')}
          >
            신규 인허가
            {permitCount !== null ? <span className="segmented-count">{formatNumber(permitCount)}</span> : null}
          </button>
        </div>
      </div>

      {mapView === 'map' ? (
        <MapScreen
          status={status}
          canView={canView}
          regions={regions}
          outline={outline}
          stores={stores}
          storesError={storesError}
          storesLoading={storesLoading}
          filteredStores={filteredStores}
          filter={filter}
          onFilterChange={onFilterChange}
          selectedStoreId={selectedStoreId}
          onSelectStore={onSelectStore}
          onFocusStore={onFocusStore}
          onOpenSignup={onOpenSignup}
          onOpenPlans={onOpenPlans}
          kakaoState={kakaoState}
          focusTarget={focusTarget}
          onRetryStores={onRetryStores}
          spotlight={spotlight}
          onClearSpotlight={onClearSpotlight}
          onOpenList={openFilteredList}
          route={route}
          routePending={routePending}
          onStartRoute={startStoreRouteFromMap}
          onClearRoute={clearRoute}
          onOpenRouteList={openRouteList}
          viewportActive={viewportActive}
          visibleCount={visibleInMap.length}
          onOpenViewportList={openViewportList}
          onBoundsChange={handleBoundsChange}
        />
      ) : mapView === 'list' ? (
        <div key="list" className="map-tab-scroll">
          {canView && route ? (
            <StoreListScreen {...listCommon} filteredStores={filteredStores} route={route} />
          ) : canView && viewportList && viewportActive ? (
            <StoreListScreen
              {...listCommon}
              filteredStores={visibleInMap}
              route={null}
              viewportMode
              onExitViewport={() => setViewportList(false)}
            />
          ) : canView && filterActive && !showAggregate ? (
            <StoreListScreen {...listCommon} filteredStores={filteredStores} route={null} />
          ) : (
            <>
              {canView && filterActive ? (
                <div className="list-filter-bar">
                  <span>
                    <strong>{formatNumber(filteredStores.length)}곳</strong> 필터 적용 중
                  </span>
                  <button type="button" className="link-btn" onClick={() => setShowAggregate(false)}>
                    필터 결과 {formatNumber(filteredStores.length)}곳 목록 보기
                  </button>
                </div>
              ) : null}
              <RegionsScreen
                regions={regions}
                canView={canView}
                status={status}
                stores={stores}
                onGoMap={onGoMap}
                onSelectStore={onSelectStore}
                onOpenSignup={onOpenSignup}
                onOpenPlans={onOpenPlans}
              />
            </>
          )}
        </div>
      ) : (
        <div key="permits" className="map-tab-scroll">
          <PermitsPanel
            status={status}
            canView={canView}
            changes={changes}
            changesSummary={changesSummary}
            changesError={changesError}
            onRetryChanges={onRetryChanges}
            onOpenSignup={onOpenSignup}
            onOpenPlans={onOpenPlans}
            onShowChangeOnMap={onShowChangeOnMap}
            onStartRoute={startPermitRoute}
            routePending={routePending}
          />
        </div>
      )}
    </div>
  );
}
