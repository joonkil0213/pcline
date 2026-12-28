import { useEffect, useMemo, useState } from 'react';
import type { FilterState, RegionsData, Store } from '../types';
import { CATEGORY_META, FILTER_CATEGORY_META } from '../lib/constants';
import { countWithCoords, findSgg, findSido } from '../lib/data';
import { formatNumber, formatPhone } from '../lib/format';
import { formatKm, type ActiveRoute } from '../lib/routeSort';
import { ChevronRightIcon } from './Icons';

interface StoreListScreenProps {
  regions: RegionsData | null;
  stores: Store[] | null;
  filteredStores: Store[];
  filter: FilterState;
  onResetFilter: () => void;
  onShowAllRegions: () => void;
  onSelectStore: (store: Store) => void;
  /** 최단 코스 모드 (최대 30곳 · 지도/목록 공용) */
  route?: ActiveRoute | null;
  routePending?: boolean;
  onStartRoute?: () => void;
  onClearRoute?: () => void;
  onShowRouteOnMap?: () => void;
  /** '현재 지도 범위' — 지도를 확대했을 때 화면에 보이는 매장만 모은 목록 */
  viewportMode?: boolean;
  onExitViewport?: () => void;
}

const PAGE_SIZE = 50;

/** `지도`에서 필터를 건 채 `목록`으로 왔을 때 보여 주는 실제 매장 목록 (50곳씩 더 보기) · 최단 코스 목록 · 현재 지도 범위 목록 */
export function StoreListScreen({
  regions,
  stores,
  filteredStores,
  filter,
  onResetFilter,
  onShowAllRegions,
  onSelectStore,
  route = null,
  routePending = false,
  onStartRoute,
  onClearRoute,
  onShowRouteOnMap,
  viewportMode = false,
  onExitViewport,
}: StoreListScreenProps) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [routeLimit, setRouteLimit] = useState(PAGE_SIZE);
  const filterKey = `${filter.sido ?? ''}|${filter.sgg ?? ''}|${filter.category}|${filter.query.trim()}|${filter.noCoords ? 1 : 0}|${viewportMode ? 'v' : ''}`;
  const routeKey = route ? `${route.source}|${route.stops.length}|${route.totalKm}|${route.start}` : '';

  useEffect(() => {
    setLimit(PAGE_SIZE);
  }, [filterKey]);

  useEffect(() => {
    setRouteLimit(PAGE_SIZE);
  }, [routeKey]);

  const coordCount = useMemo(() => countWithCoords(filteredStores), [filteredStores]);
  const canRoute = coordCount >= 2 && Boolean(onStartRoute);

  const sido = findSido(regions, filter.sido);
  const sgg = findSgg(sido, filter.sgg);
  const parts: string[] = [];
  if (viewportMode) parts.push('현재 지도 범위');
  if (sido) parts.push(sido.short);
  if (sgg) parts.push(sgg.name);
  if (filter.category !== 'all') parts.push(FILTER_CATEGORY_META[filter.category].label);
  if (filter.query.trim()) parts.push(`‘${filter.query.trim()}’ 검색`);
  if (filter.noCoords) parts.push('좌표 없음만');
  const contextLabel = parts.join(' · ') || '전체';

  const total = filteredStores.length;
  const visible = filteredStores.slice(0, limit);

  // ── 최단 코스 모드: 번호 1..30 · 이전에서 X.Xkm · 길찾기 ─────────────
  if (route) {
    return (
      <div className="page">
        <div className="page-inner store-list-page">
          <div className="store-list-head-row">
            <header className="page-head">
              <p className="eyebrow">{route.source === 'permit' ? '신규 인허가 · 최단 코스' : '목록 · 최단 코스'}</p>
              <h1>최단 코스</h1>
              <p className="page-sub">
                <strong>{contextLabel}</strong> · 번호 순서대로 가면 가장 짧아요
              </p>
            </header>
          </div>

          <div className="route-summary" role="status">
            <div className="route-summary-main">
              <strong>
                최단 코스 {route.stops.length}곳 · 총 약 {formatKm(route.totalKm)}
              </strong>
              <span className="route-summary-note">
                {route.start === 'gps' ? '내 위치 기준' : '첫 매장 기준'}
                {route.source === 'permit' ? ' · 신규 인허가' : ''}
              </span>
            </div>
            <div className="route-summary-actions">
              {onShowRouteOnMap ? (
                <button type="button" className="route-summary-btn" onClick={onShowRouteOnMap}>
                  지도에서 동선 보기
                </button>
              ) : null}
              {onClearRoute ? (
                <button type="button" className="route-summary-btn is-ghost" onClick={onClearRoute}>
                  정렬 해제
                </button>
              ) : null}
            </div>
          </div>

          {route.stops.length > PAGE_SIZE ? (
            <p className="route-note">
              {formatNumber(route.stops.length)}곳 전부를 가까운 순서로 이어 붙였어요 · 지금 {formatNumber(Math.min(routeLimit, route.stops.length))}곳까지 표시
            </p>
          ) : null}

          <ol className="route-list">
            {route.stops.slice(0, routeLimit).map((stop) => {
              const it = stop.item;
              const legText =
                stop.order === 1
                  ? route.start === 'gps'
                    ? `내 위치에서 ${formatKm(stop.legKm)}`
                    : '출발'
                  : `이전에서 ${formatKm(stop.legKm)}`;
              return (
                <li key={`${it.kind}-${it.id}-${stop.order}`} className="route-row">
                  <span className="route-badge" aria-label={`${stop.order}번째`}>
                    {stop.order}
                  </span>
                  <div className="route-row-main">
                    {it.store ? (
                      <button
                        type="button"
                        className="route-row-title"
                        onClick={() => onSelectStore(it.store as Store)}
                        aria-label={`${it.name} 매장 상세 보기`}
                      >
                        <strong>{it.name}</strong>
                      </button>
                    ) : (
                      <span className="route-row-title">
                        <strong>{it.name}</strong>
                      </span>
                    )}
                    <span className="route-row-sub">
                      <span
                        className={`mini-badge ${
                          it.kind === 'store' && it.category ? `cat-${it.category}` : 'route-kind-permit'
                        }`}
                      >
                        {it.kindLabel}
                      </span>
                      <span className="route-row-addr">{it.address ?? '주소 정보 없음'}</span>
                    </span>
                    <span className="route-row-leg">{legText}</span>
                  </div>
                  <a
                    className="route-dir-link"
                    href={stop.kakaoDirUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${it.name} 길찾기`}
                  >
                    길찾기
                  </a>
                </li>
              );
            })}
          </ol>

          {routeLimit < route.stops.length ? (
            <button type="button" className="more-btn" onClick={() => setRouteLimit((v) => v + PAGE_SIZE)}>
              더 보기 <span>({formatNumber(route.stops.length - routeLimit)}곳 남음)</span>
            </button>
          ) : (
            <p className="store-list-end">
              {formatNumber(route.stops.length)}곳 모두 표시했습니다 · ‘길찾기’를 누르면 카카오맵으로 그 매장까지 바로 안내해요.
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-inner store-list-page">
        <div className="store-list-head-row">
          <header className="page-head">
            <p className="eyebrow">{viewportMode ? '목록 · 현재 지도 범위' : '목록 · 필터 결과'}</p>
            <h1>매장 목록</h1>
            <p className="page-sub">
              <strong>{contextLabel}</strong> · <strong>{formatNumber(total)}곳</strong>
              {!stores ? ' · 불러오는 중' : ''}
            </p>
          </header>
          <div className="store-list-actions">
            {canRoute ? (
              <button type="button" className="route-sort-btn" onClick={onStartRoute} disabled={routePending}>
                {routePending ? '위치 확인 중…' : '최단 코스 정렬'}
              </button>
            ) : null}
            {viewportMode && onExitViewport ? (
              <button type="button" className="clear-btn" onClick={onExitViewport}>
                해제
              </button>
            ) : (
              <>
                <button type="button" className="clear-btn" onClick={onResetFilter}>
                  초기화
                </button>
                <button type="button" className="clear-btn" onClick={onShowAllRegions}>
                  전체 지역 보기
                </button>
              </>
            )}
          </div>
        </div>

        {viewportMode ? (
          <p className="route-note">지도를 확대한 지금 화면에 보이는 매장만 모았어요.</p>
        ) : null}

        {!stores ? (
          <div className="store-list-empty" role="status">
            <span className="spinner small" aria-hidden="true" /> 매장 목록 불러오는 중…
          </div>
        ) : total === 0 ? (
          <div className="store-list-empty">
            <p>선택한 조건에 맞는 매장이 없습니다.</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onResetFilter}>
              필터 초기화
            </button>
          </div>
        ) : (
          <>
            <div className="filtered-store-list">
              {visible.map((s) => {
                const cat = CATEGORY_META[s.category];
                const missingCoord = s.lat === null || s.lng === null;
                return (
                  <button
                    key={s.id}
                    type="button"
                    className="filtered-store-row"
                    onClick={() => onSelectStore(s)}
                    aria-label={`${s.name} 매장 상세 보기`}
                  >
                    <span className="filtered-store-top">
                      <strong>{s.name}</strong>
                      <span className={`mini-badge cat-${s.category}`}>{cat.label}</span>
                      <ChevronRightIcon size={15} className="filtered-store-chev" />
                    </span>
                    <span className="filtered-store-addr">{s.addressRoad ?? s.addressJibun ?? '주소 정보 없음'}</span>
                    <span className="filtered-store-meta">
                      {s.tel ? <span className="filtered-store-tel">{formatPhone(s.tel)}</span> : null}
                      {s.seats !== null && s.seats > 0 ? <span>{formatNumber(s.seats)}석</span> : null}
                      {missingCoord ? <span className="filtered-store-nocoord">좌표 없음</span> : null}
                    </span>
                  </button>
                );
              })}
            </div>

            {limit < total ? (
              <button type="button" className="more-btn" onClick={() => setLimit((v) => v + PAGE_SIZE)}>
                더 보기 <span>({formatNumber(total - limit)}곳 남음)</span>
              </button>
            ) : (
              <p className="store-list-end">{formatNumber(total)}곳 모두 표시했습니다.</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
