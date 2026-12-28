import { useMemo, useState } from 'react';
import type { Listing, ListingDraft, ListingFilter, RegionsData } from '../types';
import { LISTING_KIND_LABEL } from '../lib/constants';
import { formatNumber, normalizeSearch } from '../lib/format';
import { HeartIcon, PlusIcon, SearchIcon, XIcon } from './Icons';
import { ListingFormModal } from './ListingFormModal';
import { AdBannerSlot } from './AdBannerSlot';

interface MarketScreenProps {
  listings: Listing[];
  favorites: string[];
  regions: RegionsData | null;
  onToggleFavorite: (id: string) => void;
  onOpenListing: (listing: Listing) => void;
  onCreateListing: (draft: ListingDraft) => void;
}

const FILTERS: Array<{ key: ListingFilter; label: string }> = [
  { key: 'all', label: '전체' },
  { key: 'general', label: '일반 PC방' },
  { key: 'adult', label: '성인 PC방' },
  { key: 'transfer', label: '양도' },
  { key: 'urgent', label: '급매' },
  { key: 'favorite', label: '찜한 매물' },
];

function matchesFilter(x: Listing, filter: ListingFilter, favorites: string[]): boolean {
  switch (filter) {
    case 'general':
    case 'adult':
    case 'transfer':
      return x.kind === filter;
    case 'urgent':
      return x.urgent;
    case 'favorite':
      return favorites.includes(x.id);
    default:
      return true;
  }
}

/** 직거래 매매 탭 — 누구나 무료로 열람 (지도 위치 보기는 체험·구독 회원) */
export function MarketScreen({
  listings,
  favorites,
  regions,
  onToggleFavorite,
  onOpenListing,
  onCreateListing,
}: MarketScreenProps) {
  const [filter, setFilter] = useState<ListingFilter>('all');
  const [query, setQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);

  const visible = useMemo(() => {
    const q = normalizeSearch(query.trim());
    return listings.filter((x) => {
      if (!matchesFilter(x, filter, favorites)) return false;
      if (q) {
        const haystack = normalizeSearch(`${x.title} ${x.area} ${x.region} ${x.description}`);
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [listings, filter, favorites, query]);

  const handleCreated = (draft: ListingDraft) => {
    onCreateListing(draft);
    setFormOpen(false);
    setFilter('all');
    setQuery('');
  };

  return (
    <div className="page">
      <div className="page-inner market-page">
        <div className="page-head-row">
          <header className="page-head">
            <p className="eyebrow">직거래</p>
            <h1>매매</h1>
            <p className="page-sub">
              매매 <strong>{formatNumber(listings.length)}</strong>건
            </p>
          </header>
          <button type="button" className="btn btn-primary market-add-btn" onClick={() => setFormOpen(true)}>
            <PlusIcon size={16} />
            매물 등록
          </button>
        </div>

        <div className="market-tools">
          <div className="search-box market-search">
            <SearchIcon size={17} className="search-icon" />
            <input
              type="search"
              inputMode="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="매물 제목·지역 검색 (예: 오산, 수원, 성인)"
              aria-label="매물 제목·지역 검색"
              autoComplete="off"
            />
            {query ? (
              <button type="button" className="icon-btn search-clear" onClick={() => setQuery('')} aria-label="매물 검색어 지우기">
                <XIcon size={15} />
              </button>
            ) : null}
          </div>

          <div className="chip-row market-chips" role="group" aria-label="매물 필터">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                className={`chip${filter === f.key ? ' is-active' : ''}`}
                onClick={() => setFilter(f.key)}
                aria-pressed={filter === f.key}
              >
                {f.key === 'favorite' ? <HeartIcon size={12} /> : null}
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <AdBannerSlot variant="top" />

        {visible.length === 0 ? (
          <div className="empty-lock-card market-empty">
            <h2>조건에 맞는 매물이 없어요</h2>
            <p>필터를 초기화하거나 검색어를 바꿔 보세요.</p>
            {filter !== 'all' || query ? (
              <div className="empty-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setFilter('all');
                    setQuery('');
                  }}
                >
                  필터 초기화
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="listing-grid">
            {visible.map((x) => {
              const fav = favorites.includes(x.id);
              return (
                <article key={x.id} className={`listing-card${x.pinned ? ' is-pinned' : ''}`}>
                  <button type="button" className="listing-main" onClick={() => onOpenListing(x)}>
                    <span className="listing-top">
                      <span className="listing-badges">
                        <span className="listing-badge region">{x.region}</span>
                        {x.pinned ? <span className="listing-badge pinned">고정</span> : null}
                        <span className={`listing-kind-badge kind-${x.kind}`}>{LISTING_KIND_LABEL[x.kind]}</span>
                        {x.urgent ? <span className="listing-badge urgent">급매</span> : null}
                      </span>
                    </span>
                    <span className="listing-title">{x.title}</span>
                    <span className="listing-price">
                      <span className="lp-premium">권리금 {formatNumber(x.premium)}만</span>
                      <span className="lp-sep">·</span>
                      <span className="lp-monthly">
                        보 {formatNumber(x.deposit)} / 월 {formatNumber(x.rent)}
                      </span>
                    </span>
                    <span className="listing-spec">
                      {x.pcCount !== null ? `${formatNumber(x.pcCount)}대` : 'PC 정보 없음'} ·{' '}
                      {x.pyeong !== null ? `${formatNumber(x.pyeong)}평` : '평수 정보 없음'}
                      {x.floor ? ` · ${x.floor}` : ''}
                    </span>
                    <span className="listing-foot">
                      <span>{x.area}</span>
                      <span>
                        {x.source} · {x.time} · 조회 {formatNumber(x.views)}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`listing-fav${fav ? ' is-on' : ''}`}
                    onClick={() => onToggleFavorite(x.id)}
                    aria-label={fav ? `${x.title} 찜 해제` : `${x.title} 찜하기`}
                    aria-pressed={fav}
                  >
                    <HeartIcon size={18} filled={fav} />
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {formOpen ? (
        <ListingFormModal regions={regions} onClose={() => setFormOpen(false)} onSubmit={handleCreated} />
      ) : null}
    </div>
  );
}
