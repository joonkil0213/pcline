import { useMemo } from 'react';
import type { AccessStatus, FavoritesMap, Store } from '../types';
import { CATEGORY_META } from '../lib/constants';
import { formatNumber } from '../lib/format';
import { HeartIcon, LockIcon, MapIcon } from './Icons';

interface FavoritesScreenProps {
  canView: boolean;
  status: AccessStatus;
  stores: Store[] | null;
  storeIndex: Map<string, Store>;
  favorites: FavoritesMap;
  onSelectStore: (store: Store) => void;
  onRemoveFavorite: (id: string) => void;
  onGoMap: () => void;
  onOpenSignup: () => void;
  onOpenPlans: () => void;
  /** 내정보 · 이용권 탭 안에 섹션으로 넣을 때 (페이지 래퍼·자체 헤더 생략) */
  embedded?: boolean;
}

/** 관심매장(지도 찜·메모) — 내정보 탭에 임베드되거나 단독 페이지로 쓰인다 */
export function FavoritesScreen({
  canView,
  status,
  stores,
  storeIndex,
  favorites,
  onSelectStore,
  onRemoveFavorite,
  onGoMap,
  onOpenSignup,
  onOpenPlans,
  embedded = false,
}: FavoritesScreenProps) {
  const entries = useMemo(
    () =>
      Object.entries(favorites).sort((a, b) => {
        const ta = Date.parse(a[1].savedAt) || 0;
        const tb = Date.parse(b[1].savedAt) || 0;
        return tb - ta;
      }),
    [favorites],
  );

  const sectionHead = (
    <div className="account-section-head">
      <div>
        <p className="eyebrow">관심매장 · 지도 찜 · 메모</p>
        <h2>관심매장</h2>
      </div>
      {canView ? (
        <span className="account-section-count">찜한 매장 {formatNumber(entries.length)}곳</span>
      ) : null}
    </div>
  );

  if (!canView) {
    const locked = (
      <>
        {embedded ? sectionHead : (
          <header className="page-head">
            <p className="eyebrow">관심매장 · 찜 · 메모</p>
            <h1>관심매장</h1>
          </header>
        )}
        <div className="empty-lock-card">
          <div className="empty-icon">
            <LockIcon size={30} />
          </div>
          <h2>{status === 'trial_expired' ? '무료 체험이 종료되었어요' : '관심매장은 회원가입 후 볼 수 있어요'}</h2>
          <p>
            {entries.length > 0
              ? `찜해 둔 매장 ${formatNumber(entries.length)}곳은 무료 체험 또는 구독을 시작하면 다시 볼 수 있어요.`
              : '지도에서 매장 핀을 눌러 찜하고, 나만의 메모를 남겨 보세요. 회원가입 후 30분 무료 체험으로 바로 써 볼 수 있어요.'}
          </p>
          <div className="empty-actions">
            {status === 'trial_expired' ? (
              <button type="button" className="btn btn-primary btn-lg" onClick={onOpenPlans}>
                이용권 보기
              </button>
            ) : (
              <>
                <button type="button" className="btn btn-primary btn-lg" onClick={onOpenSignup}>
                  회원가입하고 30분 무료 보기
                </button>
                <button type="button" className="btn btn-ghost" onClick={onOpenPlans}>
                  이용권 보기
                </button>
              </>
            )}
          </div>
          {entries.length > 0 ? (
            <p className="modal-fineprint">※ 찜한 개수는 이 브라우저에 저장된 내역이에요 · 매장명·메모는 잠금 해제 후 표시돼요</p>
          ) : null}
        </div>
      </>
    );
    if (embedded) {
      return (
        <section className="account-section" aria-label="관심매장">
          {locked}
        </section>
      );
    }
    return (
      <div className="page">
        <div className="page-inner">{locked}</div>
      </div>
    );
  }

  const content = (
    <>
      {embedded ? sectionHead : (
        <header className="page-head">
          <p className="eyebrow">관심매장 · 찜 · 메모</p>
          <h1>관심매장</h1>
          <p className="page-sub">
            찜한 매장 <strong>{formatNumber(entries.length)}</strong>곳 · 메모는 이 브라우저에 저장돼요
          </p>
        </header>
      )}

      {!stores ? (
        <div className="page-loading">
          <span className="spinner big" aria-hidden="true" />
          <span>매장 정보를 불러오는 중…</span>
        </div>
      ) : entries.length === 0 ? (
        <div className="empty-lock-card">
          <div className="empty-icon rose">
            <HeartIcon size={30} />
          </div>
          <h2>아직 찜한 매장이 없어요</h2>
          <p>지도에서 매장 핀을 누르고 ‘관심 매장 찜하기’를 눌러 보세요. 매장별 메모도 남길 수 있어요.</p>
          <div className="empty-actions">
            <button type="button" className="btn btn-primary btn-lg" onClick={onGoMap}>
              <MapIcon size={18} />
              지도에서 매장 찾기
            </button>
          </div>
        </div>
      ) : (
        <div className="fav-list">
          {entries.map(([id, entry]) => {
            const store = storeIndex.get(id);
            if (!store) {
              return (
                <article key={id} className="fav-card is-missing">
                  <div className="fav-main static">
                    <span className="fav-name">삭제된 매장</span>
                    <span className="fav-addr">공공데이터 갱신으로 목록에서 빠진 매장이에요.</span>
                  </div>
                  <div className="fav-actions">
                    <button type="button" className="btn btn-ghost btn-sm danger" onClick={() => onRemoveFavorite(id)}>
                      찜 해제
                    </button>
                  </div>
                </article>
              );
            }
            return (
              <article key={id} className="fav-card">
                <button type="button" className="fav-main" onClick={() => onSelectStore(store)}>
                  <span className="fav-top">
                    <span className={`cat-badge cat-${store.category}`}>
                      <span className="cat-dot" style={{ background: CATEGORY_META[store.category].color }} />
                      {CATEGORY_META[store.category].label}
                    </span>
                    <strong className="fav-name">{store.name}</strong>
                  </span>
                  <span className="fav-addr">{store.addressRoad ?? store.addressJibun ?? '주소 정보 없음'}</span>
                  {entry.memo ? (
                    <span className="fav-memo">
                      <b>메모</b>
                      {entry.memo}
                    </span>
                  ) : (
                    <span className="fav-memo is-empty">메모 없음 · 상세에서 남겨 보세요</span>
                  )}
                </button>
                <div className="fav-actions">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSelectStore(store)}>
                    상세·메모
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm danger" onClick={() => onRemoveFavorite(id)}>
                    <HeartIcon size={14} filled /> 찜 해제
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );

  if (embedded) {
    return (
      <section className="account-section" aria-label="관심매장">
        {content}
      </section>
    );
  }
  return (
    <div className="page">
      <div className="page-inner">{content}</div>
    </div>
  );
}
