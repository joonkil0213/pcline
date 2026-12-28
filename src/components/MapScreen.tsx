import { useMemo, useState, type KeyboardEvent } from 'react';
import type {
  AccessStatus,
  CategoryFilter,
  FilterState,
  FocusTarget,
  OutlineData,
  RegionsData,
  Store,
  MapSpotlight,
} from '../types';
import type { KakaoSdkState } from '../hooks/useKakaoSdk';
import { CATEGORY_META, FILTER_CATEGORY_META } from '../lib/constants';
import { formatNumber, normalizeSearch } from '../lib/format';
import { EMPTY_FILTER, countWithCoords, findSido, isFilterActive } from '../lib/data';
import { formatKm, type ActiveRoute } from '../lib/routeSort';
import type { MapViewport } from '../lib/viewport';
import { FallbackMap } from './FallbackMap';
import { KakaoMapView } from './KakaoMapView';
import { LockedOverlay } from './LockedOverlay';
import { AlertIcon, ChevronRightIcon, PinIcon, RefreshIcon, SearchIcon, XIcon } from './Icons';

interface MapScreenProps {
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
  spotlight?: MapSpotlight | null;
  onClearSpotlight?: () => void;
  /** 필터 결과를 '목록' 탭의 실제 매장 목록으로 열기 */
  onOpenList?: () => void;
  /** 최단 코스 모드 상태 */
  route?: ActiveRoute | null;
  routePending?: boolean;
  onStartRoute?: () => void;
  onClearRoute?: () => void;
  onOpenRouteList?: () => void;
  /** 현재 지도 범위(뷰포트) 모드 — 좌표를 고르지 않고 확대했을 때만 켜진다 */
  viewportActive?: boolean;
  visibleCount?: number;
  onOpenViewportList?: () => void;
  onBoundsChange?: (viewport: MapViewport) => void;
}

const CATEGORY_TABS: CategoryFilter[] = ['all', 'general', 'adult_est', 'small', 'adult_suspect'];

function rankStore(s: Store, q: string): number {
  const name = normalizeSearch(s.name);
  if (name === q) return 0;
  if (name.startsWith(q)) return 1;
  if (name.includes(q)) return 2;
  return 3;
}

export function MapScreen({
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
  spotlight = null,
  onClearSpotlight,
  onOpenList,
  route = null,
  routePending = false,
  onStartRoute,
  onClearRoute,
  onOpenRouteList,
  viewportActive = false,
  visibleCount = 0,
  onOpenViewportList,
  onBoundsChange,
}: MapScreenProps) {
  const [searchFocused, setSearchFocused] = useState(false);

  const selectedSido = useMemo(() => findSido(regions, filter.sido), [regions, filter.sido]);
  const adultEstTotal = regions
    ? regions.meta.categories.small + regions.meta.categories.adult_suspect
    : null;
  const adultEstTitle =
    adultEstTotal !== null
      ? `소형 + 성인 의심 통합 (${formatNumber(adultEstTotal)}곳)`
      : '소형 + 성인 의심 통합';
  const active = isFilterActive(filter);
  const trimmedQuery = filter.query.trim();

  const filteredCount = filteredStores.length;
  const coordCount = useMemo(() => countWithCoords(filteredStores), [filteredStores]);
  const missingCount = filteredCount - coordCount;

  const searchResults = useMemo(() => {
    if (!trimmedQuery || !stores) return [];
    const q = normalizeSearch(trimmedQuery);
    return filteredStores
      .map((s) => ({ store: s, rank: rankStore(s, q) }))
      .sort((a, b) => a.rank - b.rank)
      .slice(0, 8)
      .map((x) => x.store);
  }, [trimmedQuery, filteredStores, stores]);

  const update = (patch: Partial<FilterState>) => onFilterChange({ ...filter, ...patch });

  const handleRegionFromMap = (sido: string | null, sgg: string | null) => {
    update({ sido, sgg });
  };

  const handleReset = () => {
    setSearchFocused(false);
    onFilterChange({ ...EMPTY_FILTER });
  };

  const onSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setSearchFocused(false);
      e.currentTarget.blur();
    }
  };

  const mapReady = Boolean(stores);
  const mapCanView = canView && mapReady;
  const fallbackMode = kakaoState !== 'ready';
  const previewText =
    kakaoState === 'error'
      ? '카카오맵을 불러오지 못해 미리보기 지도로 표시 중'
      : kakaoState === 'loading'
        ? '카카오맵 연결 중… 미리보기 지도로 표시 중'
        : '카카오맵 JS 앱키 연결 전 미리보기 모드';

  return (
    <section className={`map-screen${canView ? '' : ' is-locked'}`} aria-label="전국 PC방 지도">
      {canView && stores ? (
        <div className="filter-panel" role="search">
          <div className="search-box">
            <SearchIcon size={18} className="search-icon" />
            <input
              type="search"
              inputMode="search"
              enterKeyHint="search"
              value={filter.query}
              onChange={(e) => update({ query: e.target.value })}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              onKeyDown={onSearchKeyDown}
              placeholder="매장명·주소 검색 (예: 강남, 평택)"
              aria-label="매장명 또는 주소 검색"
              autoComplete="off"
            />
            {filter.query ? (
              <button
                type="button"
                className="icon-btn search-clear"
                onClick={() => update({ query: '' })}
                aria-label="검색어 지우기"
              >
                <XIcon size={16} />
              </button>
            ) : null}

            {searchFocused && trimmedQuery.length > 0 ? (
              <div className="search-results" onMouseDown={(e) => e.preventDefault()}>
                <div className="sr-head">
                  {filteredCount > 0 ? (
                    <>
                      검색 결과 <strong>{formatNumber(filteredCount)}</strong>곳
                      {filteredCount > 8 ? ' · 상위 8곳' : ''}
                    </>
                  ) : (
                    '검색 결과'
                  )}
                </div>
                {searchResults.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className="sr-item"
                    onClick={() => {
                      setSearchFocused(false);
                      onFocusStore(s);
                    }}
                  >
                    <span className="cat-dot" style={{ background: CATEGORY_META[s.category].color }} />
                    <span className="sr-main">
                      <strong>{s.name}</strong>
                      <small>{s.addressRoad ?? s.addressJibun ?? '주소 정보 없음'}</small>
                    </span>
                    <span className="sr-meta">
                      {CATEGORY_META[s.category].label}
                      {s.seats !== null ? ` · ${s.seats}석` : ''}
                      {s.lat === null ? ' · 좌표 없음' : ''}
                    </span>
                  </button>
                ))}
                {filteredCount === 0 ? <div className="sr-empty">검색 결과가 없어요. 다른 단어로 검색해 보세요.</div> : null}
              </div>
            ) : null}
          </div>

          <div className="filter-row">
            <select
              className="select"
              value={filter.sido ?? ''}
              onChange={(e) => update({ sido: e.target.value || null, sgg: null })}
              aria-label="시·도 선택"
            >
              <option value="">전국</option>
              {regions?.sidos.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.short} · {formatNumber(s.count)}곳
                </option>
              ))}
            </select>

            <select
              className="select"
              value={filter.sgg ?? ''}
              disabled={!selectedSido}
              onChange={(e) => update({ sgg: e.target.value || null })}
              aria-label="시·군·구 선택"
            >
              <option value="">{selectedSido ? '전체 시·군·구' : '시·도를 먼저 선택'}</option>
              {selectedSido?.sggs.map((g) => (
                <option key={g.code} value={g.code}>
                  {g.name} ({formatNumber(g.count)})
                </option>
              ))}
            </select>

            {active ? (
              <button type="button" className="clear-btn" onClick={handleReset}>
                <RefreshIcon size={14} />
                초기화
              </button>
            ) : null}
          </div>

          <div className="chip-row" role="group" aria-label="매장 분류 필터">
            {CATEGORY_TABS.map((cat) => {
              const meta = cat === 'all' ? null : FILTER_CATEGORY_META[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  className={`chip${filter.category === cat ? ' is-active' : ''}${cat !== 'all' ? ` cat-${cat}` : ''}`}
                  onClick={() => update({ category: cat })}
                  aria-pressed={filter.category === cat}
                  title={cat === 'adult_est' ? adultEstTitle : undefined}
                  aria-label={cat === 'adult_est' ? `${meta?.label}: ${adultEstTitle}` : undefined}
                >
                  {meta ? <span className="cat-dot" style={{ background: meta.color }} /> : null}
                  {cat === 'all' ? '전체' : meta?.label}
                </button>
              );
            })}
          </div>

          <div className="filter-summary" aria-live="polite">
            <div className="filter-summary-line">
              <span className="summary-pin">
                <PinIcon size={14} />
              </span>
              <span>
                {active ? '필터 결과 ' : '전국 '}
                <strong>{formatNumber(filteredCount)}</strong>곳
                <span className="muted"> (좌표 표시 {formatNumber(coordCount)}곳)</span>
              </span>
              {missingCount > 0 ? (
                <button
                  type="button"
                  className="summary-missing"
                  onClick={() => {
                    update({ noCoords: true });
                    onOpenList?.();
                  }}
                  aria-label={`좌표 없음 ${formatNumber(missingCount)}곳 목록으로 보기`}
                >
                  좌표 없음 {formatNumber(missingCount)}곳
                </button>
              ) : null}
              {filter.noCoords ? (
                <button
                  type="button"
                  className="summary-no-coords-tag"
                  onClick={() => update({ noCoords: false })}
                  aria-label="좌표 없음만 보기 해제"
                >
                  좌표 없음만 ×
                </button>
              ) : null}
            </div>
            {onStartRoute && coordCount >= 2 ? (
              <button
                type="button"
                className={`route-sort-btn${route ? ' is-active' : ''}`}
                onClick={onStartRoute}
                disabled={routePending}
                title={viewportActive ? `지금 지도에 보이는 ${formatNumber(visibleCount)}곳을 최단 코스로 정렬` : '현재 조건의 매장을 최단 코스로 정렬'}
              >
                {routePending ? '위치 확인 중…' : '최단 코스 정렬'}
              </button>
            ) : null}
            {onOpenList && !route ? (
              viewportActive && onOpenViewportList ? (
                <button type="button" className="filter-list-link is-viewport" onClick={onOpenViewportList}>
                  현재 지도 {formatNumber(visibleCount)}곳 목록 보기
                  <ChevronRightIcon size={13} />
                </button>
              ) : (
                <button type="button" className="filter-list-link" onClick={onOpenList}>
                  {active ? `필터 결과 ${formatNumber(filteredCount)}곳` : `전체 ${formatNumber(filteredCount)}곳`} 목록 보기
                  <ChevronRightIcon size={13} />
                </button>
              )
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="map-stage">
        <div className={`map-layer${canView ? '' : ' is-blurred'}`} aria-hidden={!canView}>
          {kakaoState === 'ready' ? (
            <KakaoMapView
              regions={regions}
              stores={stores}
              filteredStores={mapCanView ? filteredStores : []}
              filter={mapCanView ? filter : EMPTY_FILTER}
              filterActive={mapCanView && active}
              canView={mapCanView}
              focusTarget={mapCanView ? focusTarget : null}
              onSelectStore={onSelectStore}
              routeStops={mapCanView ? route?.stops ?? null : null}
              onBoundsChange={onBoundsChange}
            />
          ) : (
            <FallbackMap
              regions={regions}
              outline={outline}
              filteredStores={mapCanView ? filteredStores : []}
              filter={mapCanView ? filter : EMPTY_FILTER}
              canView={mapCanView}
              selectedStoreId={selectedStoreId}
              onSelectStore={onSelectStore}
              onChangeRegion={handleRegionFromMap}
              routeStops={mapCanView ? route?.stops ?? null : null}
            />
          )}
        </div>

        {canView && route ? (
          <div className="map-route-banner" role="status">
            <span className="map-route-badge">최단 코스</span>
            <span className="map-route-text">
              <strong>
                최단 코스 {route.stops.length}곳 · 총 {formatKm(route.totalKm)}
              </strong>
              <small>
                {route.start === 'gps' ? '내 위치 기준' : '첫 매장 기준'}
                {route.source === 'permit' ? ' · 신규 인허가' : ''}
                {route.stops.length > 100 ? ' · 번호 핀은 앞 50곳, 나머지는 점' : ''}
              </small>
            </span>
            {onOpenRouteList ? (
              <button type="button" className="map-route-btn" onClick={onOpenRouteList}>
                목록 보기
              </button>
            ) : null}
            {onClearRoute ? (
              <button type="button" className="map-route-btn is-ghost" onClick={onClearRoute}>
                동선 해제
              </button>
            ) : null}
          </div>
        ) : null}

        {canView && spotlight ? (
          <div className={`map-spotlight${spotlight.kind === 'change' ? ' is-change' : ''}`} role="status">
            <span className="map-spotlight-badge">{spotlight.kind === 'listing' ? '매물 연계' : '변동 공지'}</span>
            <span className="map-spotlight-text">
              <strong>{spotlight.title}</strong>
              <small>{spotlight.subtitle}</small>
            </span>
            {onClearSpotlight ? (
              <button
                type="button"
                className="icon-btn small map-spotlight-close"
                onClick={onClearSpotlight}
                aria-label="지도 표시 지우기"
              >
                <XIcon size={15} />
              </button>
            ) : null}
          </div>
        ) : null}

        {canView && fallbackMode ? (
          <div className={`preview-banner${kakaoState === 'error' ? ' is-warn' : ''}`} role="status">
            <span>{previewText}</span>
          </div>
        ) : null}

        {canView && storesLoading ? (
          <div className="map-loading" role="status">
            <div className="loading-card">
              <span className="spinner big" aria-hidden="true" />
              <strong>전국 PC방 18,647곳 불러오는 중…</strong>
              <span>약 4.5MB 데이터 · 잠시만 기다려 주세요</span>
            </div>
          </div>
        ) : null}

        {canView && storesError ? (
          <div className="map-loading" role="alert">
            <div className="loading-card is-error">
              <AlertIcon size={26} />
              <strong>매장 데이터를 불러오지 못했어요</strong>
              <span>{storesError}</span>
              <button type="button" className="btn btn-primary" onClick={onRetryStores}>
                다시 시도
              </button>
            </div>
          </div>
        ) : null}

        {!canView ? (
          <LockedOverlay status={status} regions={regions} onSignup={onOpenSignup} onOpenPlans={onOpenPlans} />
        ) : null}
      </div>
    </section>
  );
}
