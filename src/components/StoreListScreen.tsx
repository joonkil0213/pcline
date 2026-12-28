import { useEffect, useState } from 'react';
import type { FilterState, RegionsData, Store } from '../types';
import { CATEGORY_META } from '../lib/constants';
import { findSgg, findSido } from '../lib/data';
import { formatNumber, formatPhone } from '../lib/format';
import { ChevronRightIcon } from './Icons';

interface StoreListScreenProps {
  regions: RegionsData | null;
  stores: Store[] | null;
  filteredStores: Store[];
  filter: FilterState;
  onResetFilter: () => void;
  onShowAllRegions: () => void;
  onSelectStore: (store: Store) => void;
}

const PAGE_SIZE = 50;

/** `지도`에서 필터를 건 채 `목록`으로 왔을 때 보여 주는 실제 매장 목록 (50곳씩 더 보기) */
export function StoreListScreen({
  regions,
  stores,
  filteredStores,
  filter,
  onResetFilter,
  onShowAllRegions,
  onSelectStore,
}: StoreListScreenProps) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const filterKey = `${filter.sido ?? ''}|${filter.sgg ?? ''}|${filter.category}|${filter.query.trim()}|${filter.noCoords ? 1 : 0}`;

  useEffect(() => {
    setLimit(PAGE_SIZE);
  }, [filterKey]);

  const sido = findSido(regions, filter.sido);
  const sgg = findSgg(sido, filter.sgg);
  const parts: string[] = [];
  if (sido) parts.push(sido.short);
  if (sgg) parts.push(sgg.name);
  if (filter.category !== 'all') parts.push(CATEGORY_META[filter.category].label);
  if (filter.query.trim()) parts.push(`‘${filter.query.trim()}’ 검색`);
  if (filter.noCoords) parts.push('좌표 없음만');
  const contextLabel = parts.join(' · ') || '전체';

  const total = filteredStores.length;
  const visible = filteredStores.slice(0, limit);

  return (
    <div className="page">
      <div className="page-inner store-list-page">
        <div className="store-list-head-row">
          <header className="page-head">
            <p className="eyebrow">목록 · 필터 결과</p>
            <h1>매장 목록</h1>
            <p className="page-sub">
              <strong>{contextLabel}</strong> · <strong>{formatNumber(total)}곳</strong>
              {!stores ? ' · 불러오는 중' : ''}
            </p>
          </header>
          <div className="store-list-actions">
            <button type="button" className="clear-btn" onClick={onResetFilter}>
              초기화
            </button>
            <button type="button" className="clear-btn" onClick={onShowAllRegions}>
              전체 지역 보기
            </button>
          </div>
        </div>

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
