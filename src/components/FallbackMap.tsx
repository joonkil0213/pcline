import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Category, FilterState, OutlineData, RegionsData, Store } from '../types';
import { CATEGORY_META } from '../lib/constants';
import { clamp, formatNumber } from '../lib/format';
import { findSido, findSgg, hasCoords } from '../lib/data';
import { fitRectToAspect, project, relaxOverlaps, type Rect } from '../lib/koreaMap';
import type { RouteStop, RouteStopItem } from '../lib/routeSort';
import { planRoutePins } from '../lib/routeSort';
import { ChevronRightIcon } from './Icons';

interface FallbackMapProps {
  regions: RegionsData | null;
  outline: OutlineData | null;
  filteredStores: Store[];
  filter: FilterState;
  canView: boolean;
  selectedStoreId: string | null;
  onSelectStore: (store: Store) => void;
  onChangeRegion: (sido: string | null, sgg: string | null) => void;
  /** 최단 코스 모드 — 번호 핀 1..30 과 #03A94D 동선을 미리보기 지도에도 그린다 */
  routeStops?: RouteStop<RouteStopItem>[] | null;
}

interface Size {
  w: number;
  h: number;
}

type MapLevel = 'nation' | 'sido' | 'sgg';

function toScreen(lng: number, lat: number, view: Rect, size: Size): [number, number] {
  const [px, py] = project(lng, lat);
  return [((px - view.x) / view.w) * size.w, ((py - view.y) / view.h) * size.h];
}

/**
 * 카카오맵 JS 앱키가 없거나 SDK 를 불러오지 못했을 때 쓰는 미리보기 지도.
 * - 잠금(비회원·체험 만료): 전국 시·도 버블(합계)만 표시하고 MapScreen 의 페이월 뒤에서 흐리게 보인다.
 * - 열람(체험 중·구독): 전국 → 시·도 버블 → 시·군·구 버블 → 개별 매장 핀 순으로 드릴다운.
 *   실제 좌표(lat/lng)와 16개 시·도 / 230개 시·군·구의 정확한 개수·중심좌표를 사용한다.
 */
export function FallbackMap({
  regions,
  outline,
  filteredStores,
  filter,
  canView,
  selectedStoreId,
  onSelectStore,
  onChangeRegion,
  routeStops = null,
}: FallbackMapProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ w: 0, h: 0 });
  const routeMode = Boolean(canView && routeStops && routeStops.length > 0);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setSize((prev) => {
        const w = Math.round(rect.width);
        const h = Math.round(rect.height);
        if (Math.abs(prev.w - w) < 1 && Math.abs(prev.h - h) < 1) return prev;
        return { w, h };
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const sido = useMemo(() => findSido(regions, filter.sido), [regions, filter.sido]);
  const sgg = useMemo(() => findSgg(sido, filter.sgg), [sido, filter.sgg]);
  const level: MapLevel = canView && sgg ? 'sgg' : canView && sido ? 'sido' : 'nation';

  // 현재 화면에 보여줄 프로젝션 사각형 (컨테이너 비율에 맞게 확장)
  const view = useMemo<Rect | null>(() => {
    if (size.w < 10 || size.h < 10) return null;
    let base: Rect = { x: 0, y: 0, w: 1000, h: 960 };

    if (routeMode && routeStops) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const s of routeStops) {
        const [px, py] = project(s.item.lng, s.item.lat);
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
      const padX = Math.max((maxX - minX) * 0.12, 14);
      const padY = Math.max((maxY - minY) * 0.12, 14);
      let x = minX - padX;
      let y = minY - padY;
      let w = maxX - minX + padX * 2;
      let h = maxY - minY + padY * 2;
      const MIN_SPAN = 90;
      if (w < MIN_SPAN) {
        x -= (MIN_SPAN - w) / 2;
        w = MIN_SPAN;
      }
      if (h < MIN_SPAN) {
        y -= (MIN_SPAN - h) / 2;
        h = MIN_SPAN;
      }
      base = { x, y, w, h };
    } else if (canView && sido) {
      const bounds = sgg?.bounds ?? sido.bounds;
      if (bounds) {
        const [minLat, minLng, maxLat, maxLng] = bounds;
        const padLat = Math.max((maxLat - minLat) * 0.12, 0.012);
        const padLng = Math.max((maxLng - minLng) * 0.12, 0.012);
        const sw = project(minLng - padLng, minLat - padLat);
        const ne = project(maxLng + padLng, maxLat + padLat);
        let x = Math.min(sw[0], ne[0]);
        let y = Math.min(sw[1], ne[1]);
        let w = Math.abs(ne[0] - sw[0]);
        let h = Math.abs(ne[1] - sw[1]);
        // 너무 작은 시군구(매장 몇 곳)도 최소 90px 프로젝션 단위(약 700m) 이상 보이게
        const MIN_SPAN = 90;
        if (w < MIN_SPAN) {
          x -= (MIN_SPAN - w) / 2;
          w = MIN_SPAN;
        }
        if (h < MIN_SPAN) {
          y -= (MIN_SPAN - h) / 2;
          h = MIN_SPAN;
        }
        base = { x, y, w, h };
      }
    }
    return fitRectToAspect(base, size.w / size.h);
  }, [size.w, size.h, canView, sido, sgg, routeMode, routeStops]);

  // 필터 기준 시도/시군구별 개수 (열람 상태에서만 계산)
  const sidoCounts = useMemo(() => {
    const m = new Map<string, number>();
    if (!canView) return m;
    for (const s of filteredStores) m.set(s.sido, (m.get(s.sido) ?? 0) + 1);
    return m;
  }, [filteredStores, canView]);

  const sggCounts = useMemo(() => {
    const m = new Map<string, number>();
    if (!canView) return m;
    for (const s of filteredStores) m.set(s.sggCode, (m.get(s.sggCode) ?? 0) + 1);
    return m;
  }, [filteredStores, canView]);

  interface Bubble {
    key: string;
    name: string;
    short: string;
    count: number;
    x: number;
    y: number;
    d: number;
    targetSgg: string | null;
    title: string;
  }

  const bubbles = useMemo<Bubble[]>(() => {
    if (!view || size.w < 10 || routeMode) return [];

    if (level === 'nation') {
      if (!regions) return [];
      const raw = regions.sidos
        .map((s) => {
          const count = canView ? (sidoCounts.get(s.name) ?? 0) : s.count;
          if (count <= 0 || s.lat === null || s.lng === null) return null;
          const [x, y] = toScreen(s.lng, s.lat, view, size);
          return {
            key: s.name,
            name: s.name,
            short: s.short,
            count,
            px: x,
            py: y,
            targetSgg: null as string | null,
            title: `${s.name} · ${formatNumber(count)}곳`,
          };
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);
      if (!raw.length) return [];
      const maxCount = Math.max(...raw.map((r) => r.count), 1);
      const factor = clamp(Math.min(size.w, size.h) / 420, 0.8, 1.12);
      const sized = raw.map((r) => ({
        ...r,
        d: clamp(30 + 46 * Math.sqrt(r.count / maxCount), 30, 84) * factor,
      }));
      const relaxed = relaxOverlaps(
        sized.map((r) => ({ x: r.px, y: r.py, r: r.d / 2 })),
        size.w,
        size.h,
        100,
        3,
      );
      return sized.map((r, i) => ({
        key: r.key,
        name: r.name,
        short: r.short,
        count: r.count,
        x: relaxed[i].x,
        y: relaxed[i].y,
        d: r.d,
        targetSgg: r.targetSgg,
        title: r.title,
      }));
    }

    if (level === 'sido' && sido) {
      const raw = sido.sggs
        .map((g) => {
          const count = sggCounts.get(g.code) ?? 0;
          if (count <= 0 || g.lat === null || g.lng === null) return null;
          const [x, y] = toScreen(g.lng, g.lat, view, size);
          return {
            key: g.code,
            name: `${g.name}`,
            short: g.name,
            count,
            px: x,
            py: y,
            targetSgg: g.code,
            title: `${g.name} · ${formatNumber(count)}곳 · 누르면 매장 핀 보기`,
          };
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);
      if (!raw.length) return [];
      const maxCount = Math.max(...raw.map((r) => r.count), 1);
      const factor = clamp(Math.min(size.w, size.h) / 420, 0.8, 1.08);
      const sized = raw.map((r) => ({
        ...r,
        d: clamp(24 + 26 * Math.sqrt(r.count / maxCount), 24, 52) * factor,
      }));
      const relaxed = relaxOverlaps(
        sized.map((r) => ({ x: r.px, y: r.py, r: r.d / 2 })),
        size.w,
        size.h,
        90,
        2,
      );
      return sized.map((r, i) => ({
        key: r.key,
        name: r.name,
        short: r.short,
        count: r.count,
        x: relaxed[i].x,
        y: relaxed[i].y,
        d: r.d,
        targetSgg: r.targetSgg,
        title: r.title,
      }));
    }

    return [];
  }, [view, size, level, regions, sido, sggCounts, sidoCounts, canView, routeMode]);

  // 시·도 레벨 밀집 도트 (전체 매장 위치를 점으로)
  const dotGroups = useMemo(() => {
    const empty: Record<Category, Array<{ id: string; x: number; y: number }>> = {
      general: [],
      small: [],
      adult_suspect: [],
    };
    if (level !== 'sido' || !canView || routeMode) return empty;
    for (const s of filteredStores) {
      if (s.lat === null || s.lng === null) continue;
      const [px, py] = project(s.lng, s.lat);
      empty[s.category].push({ id: s.id, x: px, y: py });
    }
    return empty;
  }, [level, canView, filteredStores, routeMode]);

  // 시·군·구 레벨 개별 매장 핀
  const pins = useMemo(() => {
    if (level !== 'sgg' || !canView || routeMode) return [];
    return filteredStores.filter(hasCoords);
  }, [level, canView, filteredStores, routeMode]);

  const selectedPin = useMemo(() => {
    if (level !== 'sgg' || !selectedStoreId) return null;
    return pins.find((p) => p.id === selectedStoreId) ?? null;
  }, [level, pins, selectedStoreId]);

  const interactive = canView;

  return (
    <div ref={wrapRef} className={`fallback-map${interactive ? '' : ' is-static'}`} aria-label="한국 시·도 버블 지도 (미리보기)">
      <div className="fb-ocean" aria-hidden="true" />

      {view && size.w > 0 && size.h > 0 ? (
        <>
          <svg
            className="fb-svg"
            viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {outline ? (
              <g className="fb-outline">
                {outline.provinces.map((prov) => (
                  <path key={prov.name} d={prov.d} />
                ))}
              </g>
            ) : null}

            {level === 'sido' && canView && !routeMode
              ? (() => {
                  const totalDots =
                    dotGroups.general.length + dotGroups.small.length + dotGroups.adult_suspect.length;
                  const dotRpx = totalDots > 2500 ? 1.25 : totalDots > 800 ? 1.55 : 2;
                  const dotR = dotRpx * (view.w / size.w) * (size.w < 480 ? 0.92 : 1);
                  return (
                    <g className="fb-dots">
                      {(Object.keys(dotGroups) as Category[]).map((cat) => {
                        const list = dotGroups[cat];
                        if (!list.length) return null;
                        return (
                          <g key={cat} fill={CATEGORY_META[cat].color} opacity={0.58}>
                            {list.map((d) => (
                              <circle key={d.id} cx={d.x} cy={d.y} r={dotR} />
                            ))}
                          </g>
                        );
                      })}
                    </g>
                  );
                })()
              : null}

            {level === 'sgg' && canView && !routeMode ? (
              <g className="fb-pins">
                {pins.map((s) => {
                  const cx = (s.lng! - 124.0) * 125;
                  const cy = (39.0 - s.lat!) * 155;
                  const rPx = pins.length > 450 ? 4.6 : pins.length > 180 ? 5.6 : 7;
                  const rU = rPx * (view.w / size.w);
                  return (
                    <circle
                      key={s.id}
                      className="fb-pin"
                      cx={cx}
                      cy={cy}
                      r={rU}
                      fill={CATEGORY_META[s.category].color}
                      stroke="#ffffff"
                      strokeWidth={1.4 * (view.w / size.w)}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectStore(s);
                      }}
                    >
                      <title>{s.name}</title>
                    </circle>
                  );
                })}
                {selectedPin ? (
                  <circle
                    className="fb-pin-ring"
                    cx={(selectedPin.lng! - 124.0) * 125}
                    cy={(39.0 - selectedPin.lat!) * 155}
                    r={(pins.length > 450 ? 4.6 : pins.length > 180 ? 5.6 : 7) * 2.2 * (view.w / size.w)}
                    fill="none"
                    stroke="#0F172A"
                    strokeWidth={2 * (view.w / size.w)}
                  />
                ) : null}
              </g>
            ) : null}

            {routeMode && routeStops ? (
              <g className="fb-route">
                <polyline
                  className="fb-route-line"
                  points={routeStops
                    .map((s) => {
                      const [px, py] = project(s.item.lng, s.item.lat);
                      return `${px},${py}`;
                    })
                    .join(' ')}
                  fill="none"
                  stroke="#03A94D"
                  strokeWidth={3.2 * (view.w / size.w)}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeOpacity={0.92}
                />
                {(() => {
                  const plan = planRoutePins(routeStops.length);
                  return (
                    <>
                      {plan.dots.map((idx) => {
                        const s = routeStops[idx];
                        const [px, py] = project(s.item.lng, s.item.lat);
                        return (
                          <circle
                            key={`dot-${s.item.id}-${idx}`}
                            className="fb-route-dot"
                            cx={px}
                            cy={py}
                            r={4.5 * (view.w / size.w)}
                            fill="#03A94D"
                            stroke="#ffffff"
                            strokeWidth={1 * (view.w / size.w)}
                          >
                            <title>{`${s.order}. ${s.item.name}`}</title>
                          </circle>
                        );
                      })}
                      {plan.numbered.map((idx) => {
                        const s = routeStops[idx];
                        const [px, py] = project(s.item.lng, s.item.lat);
                        const rU = 11 * (view.w / size.w);
                        return (
                          <g
                            key={`pin-${s.item.id}-${idx}`}
                            className="fb-route-pin"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (s.item.store) onSelectStore(s.item.store);
                            }}
                          >
                            <circle
                              cx={px}
                              cy={py}
                              r={rU}
                              fill="#03A94D"
                              stroke="#ffffff"
                              strokeWidth={2 * (view.w / size.w)}
                            />
                            <text
                              x={px}
                              y={py}
                              textAnchor="middle"
                              dominantBaseline="central"
                              fontSize={11 * (view.w / size.w)}
                              fontWeight="700"
                              fill="#ffffff"
                            >
                              {s.order}
                            </text>
                            <title>{`${s.order}. ${s.item.name}`}</title>
                          </g>
                        );
                      })}
                    </>
                  );
                })()}
              </g>
            ) : null}
          </svg>

          <div className="fb-overlay">
            {bubbles.map((b) => {
              const style: CSSProperties = {
                left: `${b.x}px`,
                top: `${b.y}px`,
                width: `${b.d}px`,
                height: `${b.d}px`,
              };
              if (level === 'nation') {
                const nameSize = clamp(b.d * 0.2, 9, 14);
                const countSize = clamp(b.d * 0.25, 10, 18);
                if (!interactive) {
                  return (
                    <div
                      key={b.key}
                      className="fb-bubble fb-bubble-sido is-static"
                      style={style}
                      role="img"
                      aria-label={b.title}
                    >
                      <span className="fb-bubble-name" style={{ fontSize: nameSize }}>
                        {b.short}
                      </span>
                      <span className="fb-bubble-count" style={{ fontSize: countSize }}>
                        {formatNumber(b.count)}
                      </span>
                    </div>
                  );
                }
                return (
                  <button
                    key={b.key}
                    type="button"
                    className="fb-bubble fb-bubble-sido"
                    style={style}
                    aria-label={b.title}
                    title={b.title}
                    onClick={() => onChangeRegion(b.name, null)}
                  >
                    <span className="fb-bubble-name" style={{ fontSize: nameSize }}>
                      {b.short}
                    </span>
                    <span className="fb-bubble-count" style={{ fontSize: countSize }}>
                      {formatNumber(b.count)}
                    </span>
                  </button>
                );
              }
              const countSize = clamp(b.d * 0.34, 11, 15);
              return (
                <button
                  key={b.key}
                  type="button"
                  className="fb-bubble fb-bubble-sgg"
                  style={style}
                  aria-label={b.title}
                  title={b.title}
                  onClick={() => onChangeRegion(sido?.name ?? null, b.targetSgg)}
                >
                  <span style={{ fontSize: countSize }}>{formatNumber(b.count)}</span>
                </button>
              );
            })}
          </div>

          {canView && regions && level !== 'nation' && !routeMode ? (
            <div className="fb-breadcrumb" aria-label="지역 경로">
              <button type="button" onClick={() => onChangeRegion(null, null)}>
                전국
              </button>
              {sido ? (
                <>
                  <ChevronRightIcon size={12} />
                  <button
                    type="button"
                    className={level === 'sido' ? 'is-current' : ''}
                    onClick={() => onChangeRegion(sido.name, null)}
                  >
                    {sido.short}
                  </button>
                </>
              ) : null}
              {level === 'sgg' && sgg ? (
                <>
                  <ChevronRightIcon size={12} />
                  <span className="is-current">{sgg.name}</span>
                </>
              ) : null}
            </div>
          ) : null}

          {canView && bubbles.length === 0 && level !== 'sgg' && !routeMode ? (
            <div className="fb-empty">
              <strong>조건에 맞는 매장이 없어요</strong>
              <span>필터를 초기화하거나 다른 지역을 선택해 보세요.</span>
            </div>
          ) : null}

          {canView && level === 'sgg' && pins.length === 0 && !routeMode ? (
            <div className="fb-empty">
              <strong>이 지역에는 표시할 좌표 매장이 없어요</strong>
              <span>좌표가 없는 매장은 목록 탭에서 확인할 수 있어요.</span>
            </div>
          ) : null}

          {canView && routeMode ? (
            <div className="fb-hint">번호 순서대로 최단 코스 동선이에요 · 핀을 누르면 매장 상세</div>
          ) : null}
          {canView && !routeMode && level === 'nation' && bubbles.length > 0 ? (
            <div className="fb-hint">시·도 버블을 누르면 지역별로 확대돼요</div>
          ) : null}
          {canView && !routeMode && level === 'sido' ? (
            <div className="fb-hint">시·군·구 버블을 누르면 매장 핀을 볼 수 있어요</div>
          ) : null}
          {canView && !routeMode && level === 'sgg' ? (
            <div className="fb-hint">핀을 누르면 매장 상세와 메모를 볼 수 있어요</div>
          ) : null}
        </>
      ) : (
        <div className="fb-loading" aria-hidden="true" />
      )}
    </div>
  );
}
