import { useEffect, useMemo, useState } from 'react';
import type { AccessStatus, RegionsData, SggRegion, Store } from '../types';
import { CATEGORY_META } from '../lib/constants';
import { formatDataUpdatedAt, formatNumber } from '../lib/format';
import { ChevronDownIcon, LockIcon, PinIcon } from './Icons';

interface RegionsScreenProps {
  regions: RegionsData | null;
  canView: boolean;
  status: AccessStatus;
  stores: Store[] | null;
  onGoMap: (sido: string | null, sgg: string | null) => void;
  onSelectStore: (store: Store) => void;
  onOpenSignup: () => void;
  onOpenPlans: () => void;
}

interface SggStoreListProps {
  stores: Store[] | null;
  sggCode: string;
  onSelectStore: (store: Store) => void;
}

function SggStoreList({ stores, sggCode, onSelectStore }: SggStoreListProps) {
  const [limit, setLimit] = useState(20);
  const list = useMemo(() => (stores ? stores.filter((s) => s.sggCode === sggCode) : []), [stores, sggCode]);

  useEffect(() => {
    setLimit(20);
  }, [sggCode]);

  if (!stores) {
    return (
      <div className="sgg-stores-empty">
        <span className="spinner small" aria-hidden="true" /> 매장 목록 불러오는 중…
      </div>
    );
  }
  if (list.length === 0) {
    return <div className="sgg-stores-empty">이 지역에 표시할 매장이 없어요.</div>;
  }

  const visible = list.slice(0, limit);
  return (
    <div className="sgg-stores">
      <div className="sgg-stores-head">
        <span>매장 목록</span>
        <span>총 {formatNumber(list.length)}곳</span>
      </div>
      {visible.map((s) => (
        <button key={s.id} type="button" className="store-row" onClick={() => onSelectStore(s)}>
          <span className="cat-dot" style={{ background: CATEGORY_META[s.category].color }} />
          <span className="store-row-main">
            <strong>{s.name}</strong>
            <small>{s.addressRoad ?? s.addressJibun ?? '주소 정보 없음'}</small>
          </span>
          <span className="store-row-meta">
            <span className={`mini-badge cat-${s.category}`}>{CATEGORY_META[s.category].label}</span>
            <small>
              {s.seats !== null ? `${s.seats}석` : '좌석 정보 없음'}
              {s.lat === null ? ' · 좌표 없음' : ''}
            </small>
          </span>
        </button>
      ))}
      {limit < list.length ? (
        <button type="button" className="more-btn" onClick={() => setLimit((v) => v + 30)}>
          더 보기 <span>({formatNumber(list.length - limit)}곳 남음)</span>
        </button>
      ) : null}
    </div>
  );
}

/** 목록(지역별) 탭 — 시·도/시·군·구 합계는 누구나, 개별 매장 목록은 열람 권한이 있을 때만 */
export function RegionsScreen({
  regions,
  canView,
  status,
  stores,
  onGoMap,
  onSelectStore,
  onOpenSignup,
  onOpenPlans,
}: RegionsScreenProps) {
  const [openSido, setOpenSido] = useState<string | null>(null);
  const [openSgg, setOpenSgg] = useState<string | null>(null);
  const [lockedSgg, setLockedSgg] = useState<string | null>(null);

  if (!regions) {
    return (
      <div className="page">
        <div className="page-loading">
          <span className="spinner big" aria-hidden="true" />
          <span>지역 데이터를 불러오는 중…</span>
        </div>
      </div>
    );
  }

  const { meta, sidos } = regions;
  const maxCount = Math.max(...sidos.map((s) => s.count), 1);
  const updatedAt = formatDataUpdatedAt(meta.data_updated_at);

  const toggleSido = (name: string) => {
    setOpenSido((prev) => (prev === name ? null : name));
    setOpenSgg(null);
    setLockedSgg(null);
  };

  const handleSggClick = (sgg: SggRegion) => {
    if (!canView) {
      setLockedSgg((prev) => (prev === sgg.code ? null : sgg.code));
      return;
    }
    setOpenSgg((prev) => (prev === sgg.code ? null : sgg.code));
  };

  return (
    <div className="page">
      <div className="page-inner">
        <header className="page-head">
          <p className="eyebrow">목록 · 지역별</p>
          <h1>지역별 PC방 목록</h1>
          <p className="page-sub">
            전국 <strong>{formatNumber(meta.total)}곳</strong> · {meta.sido_count}개 시·도 · {meta.sgg_count}개 시·군·구
            {updatedAt ? ` · 공공데이터 ${updatedAt} 기준` : ''}
          </p>
        </header>

        <div className="stats-row" aria-label="전국 매장 현황">
          <div className="stat-card">
            <span>전체</span>
            <strong>{formatNumber(meta.total)}</strong>
          </div>
          <div className="stat-card">
            <span>
              <i className="cat-dot" style={{ background: CATEGORY_META.general.color }} />
              일반
            </span>
            <strong>{formatNumber(meta.categories.general)}</strong>
          </div>
          <div className="stat-card">
            <span>
              <i className="cat-dot" style={{ background: CATEGORY_META.small.color }} />
              소형
            </span>
            <strong>{formatNumber(meta.categories.small)}</strong>
          </div>
          <div className="stat-card">
            <span>
              <i className="cat-dot" style={{ background: CATEGORY_META.adult_suspect.color }} />
              성인 의심
            </span>
            <strong>{formatNumber(meta.categories.adult_suspect)}</strong>
          </div>
        </div>

        {!canView ? (
          <div className="inline-lock-banner">
            <LockIcon size={18} />
            <div>
              <strong>
                {status === 'trial_expired'
                  ? '무료 체험이 종료되어 매장 목록이 잠겼어요'
                  : '매장명·주소 목록은 무료 체험 또는 구독 후 열려요'}
              </strong>
              <span>지역별 합계는 누구나 볼 수 있어요. 시·군·구를 눌러 잠금 안내를 확인해 보세요.</span>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={status === 'trial_expired' ? onOpenPlans : onOpenSignup}
            >
              {status === 'trial_expired' ? '이용권 보기' : '30분 무료 보기'}
            </button>
          </div>
        ) : null}

        <div className="sido-list">
          {sidos.map((sido, index) => {
            const isOpen = openSido === sido.name;
            const pct = Math.max(4, Math.round((sido.count / maxCount) * 100));
            return (
              <section key={sido.name} className={`sido-card${isOpen ? ' is-open' : ''}`}>
                <button type="button" className="sido-head" onClick={() => toggleSido(sido.name)} aria-expanded={isOpen}>
                  <span className="sido-rank">{index + 1}</span>
                  <span className="sido-titles">
                    <strong>{sido.short}</strong>
                    <small>
                      {sido.name} · {sido.sgg_count}개 시·군·구
                    </small>
                  </span>
                  <span className="sido-count">
                    {formatNumber(sido.count)}
                    <small>곳</small>
                  </span>
                  <ChevronDownIcon size={18} className="sido-chev" />
                </button>
                <div className="sido-bar" aria-hidden="true">
                  <span style={{ width: `${pct}%` }} />
                </div>

                {isOpen ? (
                  <div className="sido-body">
                    <div className="sido-body-head">
                      <span>
                        시·군·구 <strong>{sido.sgg_count}</strong>곳 · 좌표 보유{' '}
                        <strong>{formatNumber(sido.with_coords)}</strong>
                      </span>
                      <button type="button" className="link-btn" onClick={() => onGoMap(sido.name, null)}>
                        <PinIcon size={13} /> 이 시·도 지도에서 보기
                      </button>
                    </div>

                    <div className="sgg-list">
                      {sido.sggs.map((sgg) => {
                        const sggOpen = canView && openSgg === sgg.code;
                        return (
                          <div key={sgg.code} className={`sgg-item${sggOpen ? ' is-open' : ''}`}>
                            <div className="sgg-row">
                              <button
                                type="button"
                                className="sgg-main"
                                onClick={() => handleSggClick(sgg)}
                                aria-expanded={canView ? sggOpen : lockedSgg === sgg.code}
                              >
                                <span className="sgg-name">{sgg.name}</span>
                                <span className="sgg-meta">
                                  {formatNumber(sgg.count)}곳
                                  {sgg.with_coords < sgg.count ? ` · 좌표 ${formatNumber(sgg.with_coords)}` : ''}
                                </span>
                                {canView ? (
                                  <ChevronDownIcon size={15} className={`sgg-chev${sggOpen ? ' is-open' : ''}`} />
                                ) : (
                                  <LockIcon size={14} className="sgg-lock" />
                                )}
                              </button>
                              <button
                                type="button"
                                className="sgg-map-btn"
                                onClick={() => onGoMap(sido.name, sgg.code)}
                                aria-label={`${sgg.name} 지도에서 보기`}
                              >
                                <PinIcon size={13} />
                                지도
                              </button>
                            </div>

                            {sggOpen ? (
                              <SggStoreList stores={stores} sggCode={sgg.code} onSelectStore={onSelectStore} />
                            ) : null}

                            {!canView && lockedSgg === sgg.code ? (
                              <div className="sgg-locked-note">
                                <LockIcon size={15} />
                                <span>
                                  {status === 'trial_expired'
                                    ? '무료 체험이 종료되어 매장 목록이 잠겼어요.'
                                    : '매장명·주소는 회원가입 후 30분 무료 체험 또는 구독으로 볼 수 있어요.'}
                                </span>
                                <button
                                  type="button"
                                  className="link-btn"
                                  onClick={status === 'trial_expired' ? onOpenPlans : onOpenSignup}
                                >
                                  {status === 'trial_expired' ? '이용권 보기' : '30분 무료 보기'}
                                </button>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
