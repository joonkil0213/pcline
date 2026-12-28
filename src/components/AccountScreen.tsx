import { useState } from 'react';
import type {
  AccessRecord,
  AccessStatus,
  AccountView,
  FavoritesMap,
  Listing,
  PlanId,
  PointLedgerEntry,
  PointPackage,
  Store,
} from '../types';
import { LISTING_KIND_LABEL, PLANS, POINT_PACKAGES, REFERRAL_BONUS_POINTS } from '../lib/constants';
import { formatDateTime, formatMMSS, formatNumber } from '../lib/format';
import { ChevronRightIcon, ClockIcon, CrownIcon, HeartIcon, LockIcon, UserIcon } from './Icons';
import { FavoritesScreen } from './FavoritesScreen';
import { PlansScreen } from './PlansScreen';

interface AccountScreenProps {
  view: AccountView;
  onViewChange: (view: AccountView) => void;
  status: AccessStatus;
  access: AccessRecord;
  remainingMs: number;
  canView: boolean;
  stores: Store[] | null;
  storeIndex: Map<string, Store>;
  favorites: FavoritesMap;
  listings: Listing[];
  listingFavorites: string[];
  points: number;
  pointLedger: PointLedgerEntry[];
  onChargePackage: (pkg: PointPackage) => void;
  onSimulateReferral: () => void;
  onOpenSignup: () => void;
  onOpenPlans: () => void;
  onLogout: () => void;
  onSelectStore: (store: Store) => void;
  onRemoveFavorite: (id: string) => void;
  onGoMap: () => void;
  onOpenListing: (listing: Listing) => void;
  onToggleListingFavorite: (id: string) => void;
  onGoMarket: () => void;
  onSelectPlan: (planId: PlanId) => void;
  onDemoGuest: () => void;
  onDemoStartTrial: () => void;
  onDemoTenSeconds: () => void;
  onDemoSubscriber: () => void;
  onDemoSignupModal: () => void;
  onDemoReset: () => void;
}

function SubHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="acct-sub-head">
      <button type="button" className="acct-back" onClick={onBack} aria-label="내정보로 돌아가기">
        ← 내정보
      </button>
      <h1>{title}</h1>
    </div>
  );
}

/** 내정보 탭 — 기본 화면은 한눈에 들어오는 메뉴 목록, 하위 화면은 뒤로가기로 열린다 */
export function AccountScreen({
  view,
  onViewChange,
  status,
  access,
  remainingMs,
  canView,
  stores,
  storeIndex,
  favorites,
  listings,
  listingFavorites,
  points,
  pointLedger,
  onChargePackage,
  onSimulateReferral,
  onOpenSignup,
  onOpenPlans,
  onLogout,
  onSelectStore,
  onRemoveFavorite,
  onGoMap,
  onOpenListing,
  onToggleListingFavorite,
  onGoMarket,
  onSelectPlan,
  onDemoGuest,
  onDemoStartTrial,
  onDemoTenSeconds,
  onDemoSubscriber,
  onDemoSignupModal,
  onDemoReset,
}: AccountScreenProps) {
  const [copied, setCopied] = useState(false);
  const account = access.account;
  const activePlan = PLANS.find((p) => p.id === access.planId) ?? null;
  const favListings = listingFavorites
    .map((id) => listings.find((l) => l.id === id))
    .filter((l): l is Listing => Boolean(l));
  const favStoreCount = Object.keys(favorites).length;
  const favoriteTotal = favStoreCount + listingFavorites.length;
  const referralCode = access.referralCode;
  const referralPoints = access.referralCount * REFERRAL_BONUS_POINTS;

  const statusLabel =
    status === 'guest'
      ? '비회원'
      : status === 'trial_active'
        ? `무료 체험 ${formatMMSS(remainingMs)}`
        : status === 'trial_expired'
          ? '체험 종료'
          : `구독 중${activePlan ? ` · ${activePlan.label}` : ''}`;

  const planSummary =
    status === 'subscribed' ? activePlan?.label ?? '구독 중' : status === 'trial_active' ? '무료 체험 중' : status === 'trial_expired' ? '체험 종료' : '미구독';

  const copyReferralCode = async () => {
    if (!referralCode) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(referralCode);
      }
    } catch {
      // 클립보드 권한이 없어도 복사됨 표시는 유지
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  // ── 하위 화면: 이용권 · 결제 ────────────────────────────────────────
  if (view === 'plan') {
    return (
      <div className="page">
        <div className="page-inner account-page">
          <SubHeader title="이용권 · 결제" onBack={() => onViewChange('home')} />
          <PlansScreen
            embedded
            status={status}
            access={access}
            remainingMs={remainingMs}
            onOpenSignup={onOpenSignup}
            onSelectPlan={onSelectPlan}
          />
        </div>
      </div>
    );
  }

  // ── 하위 화면: 포인트 충전 · 내역 ──────────────────────────────────
  if (view === 'points') {
    return (
      <div className="page">
        <div className="page-inner account-page">
          <SubHeader title="포인트 충전 · 내역" onBack={() => onViewChange('home')} />
          <section className="points-section" aria-label="포인트 충전">
            <div className="point-top">
              <span className="point-top-label">보유 포인트</span>
              <strong className="point-top-balance">{formatNumber(points)}P</strong>
            </div>

            <div className="point-packages" role="group" aria-label="포인트 충전 패키지">
              {POINT_PACKAGES.map((pkg) => (
                <button
                  key={pkg.id}
                  type="button"
                  className={`point-package${pkg.badge === 'BEST' ? ' is-best' : ''}`}
                  onClick={() => onChargePackage(pkg)}
                  aria-label={`${formatNumber(pkg.price)}원 충전 → ${formatNumber(pkg.total)}P (보너스 ${formatNumber(pkg.bonus)}P ${pkg.bonusPct}%)`}
                >
                  {pkg.badge ? <span className="pp-badge">{pkg.badge}</span> : null}
                  <span className="pp-price">{formatNumber(pkg.price)}원</span>
                  <span className="pp-total">{formatNumber(pkg.total)}P</span>
                  <span className="pp-bonus">
                    기본 {formatNumber(pkg.base)}P + 보너스 {formatNumber(pkg.bonus)}P ({pkg.bonusPct}%)
                  </span>
                  <span className="pp-cta">충전하기</span>
                </button>
              ))}
            </div>
            <p className="point-note">충전한 포인트는 바로 잔액에 반영되고 아래 내역에 기록됩니다.</p>

            <div className="point-ledger">
              <h3>최근 포인트 내역</h3>
              {pointLedger.length === 0 ? (
                <p className="card-empty">아직 포인트 내역이 없어요. 충전하거나 구인구직 글을 올리면 여기에 기록됩니다.</p>
              ) : (
                <ul>
                  {pointLedger.slice(0, 20).map((e) => (
                    <li key={e.id}>
                      <span className="pl-reason">
                        {e.reason}
                        <small>{formatDateTime(e.createdAt)}</small>
                      </span>
                      <span className={`pl-amount${e.amount >= 0 ? ' is-plus' : ' is-minus'}`}>
                        {e.amount >= 0 ? '+' : ''}
                        {formatNumber(e.amount)}P
                      </span>
                      <span className="pl-balance">잔액 {formatNumber(e.balanceAfter)}P</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    );
  }

  // ── 하위 화면: 친구 초대 · 추천인 ──────────────────────────────────
  if (view === 'referral') {
    const bonusText = `${formatNumber(REFERRAL_BONUS_POINTS)}P`;
    return (
      <div className="page">
        <div className="page-inner account-page">
          <SubHeader title="친구 초대 · 추천인" onBack={() => onViewChange('home')} />
          <section className="referral-panel" aria-label="추천인 이벤트">
            <p className="referral-lead">친구가 내 추천인 코드를 입력하고 가입하면 나와 친구 모두 {bonusText}가 지급됩니다.</p>
            {account ? (
              <>
                <div className="referral-code-box">
                  <span className="referral-code-label">내 추천인 코드</span>
                  <strong className="referral-code">{referralCode ?? '—'}</strong>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={copyReferralCode}>
                    {copied ? '복사됨' : '복사'}
                  </button>
                </div>
                {access.referredBy ? (
                  <p className="referral-referred">
                    추천인 코드 <strong>{access.referredBy}</strong> 입력 완료 · 양쪽 {bonusText} 지급됨
                  </p>
                ) : null}
                <div className="referral-stats">
                  <span>
                    초대 완료 <strong>{access.referralCount}명</strong>
                  </span>
                  <span>
                    누적 <strong>+{formatNumber(referralPoints)}P</strong>
                  </span>
                </div>
                <button type="button" className="btn btn-primary btn-block" onClick={onSimulateReferral}>
                  초대 테스트 (+{bonusText})
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn btn-primary btn-lg btn-block" onClick={onOpenSignup}>
                  회원가입하고 내 추천인 코드 받기
                </button>
              </>
            )}
          </section>
        </div>
      </div>
    );
  }

  // ── 하위 화면: 관심 매장 · 찜한 매물 ────────────────────────────────
  if (view === 'favorites') {
    return (
      <div className="page">
        <div className="page-inner account-page">
          <SubHeader title="관심 매장 · 찜한 매물" onBack={() => onViewChange('home')} />
          <FavoritesScreen
            embedded
            canView={canView}
            status={status}
            stores={stores}
            storeIndex={storeIndex}
            favorites={favorites}
            onSelectStore={onSelectStore}
            onRemoveFavorite={onRemoveFavorite}
            onGoMap={onGoMap}
            onOpenSignup={onOpenSignup}
            onOpenPlans={onOpenPlans}
          />

          <section className="account-section" aria-label="찜한 매매 매물">
            <div className="account-section-head">
              <div>
                <p className="eyebrow">직거래 매매 · 찜</p>
                <h2>찜한 매매 매물</h2>
              </div>
              <span className="account-section-count">{formatNumber(favListings.length)}건</span>
            </div>
            {favListings.length === 0 ? (
              <div className="card-empty">
                아직 찜한 매매 매물이 없어요.{' '}
                <button type="button" className="link-btn" onClick={onGoMarket}>
                  매매 매물 보기
                </button>
              </div>
            ) : (
              <div className="fav-list">
                {favListings.map((l) => (
                  <article key={l.id} className="fav-card">
                    <button type="button" className="fav-main" onClick={() => onOpenListing(l)}>
                      <span className="fav-top">
                        <span className={`listing-kind-badge kind-${l.kind}`}>{LISTING_KIND_LABEL[l.kind]}</span>
                        <strong className="fav-name">{l.title}</strong>
                      </span>
                      <span className="fav-addr">
                        {l.area} · 권리금 {formatNumber(l.premium)}만 · 보 {formatNumber(l.deposit)} / 월 {formatNumber(l.rent)}
                      </span>
                    </button>
                    <div className="fav-actions">
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => onOpenListing(l)}>
                        상세 보기
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm danger" onClick={() => onToggleListingFavorite(l.id)}>
                        <HeartIcon size={13} filled /> 찜 해제
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  // ── 기본 화면: 한눈에 보는 내정보 ──────────────────────────────────
  return (
    <div className="page">
      <div className="page-inner account-page acct-home">
        <header className="page-head acct-head">
          <h1>내정보</h1>
        </header>

        <section className="acct-profile" aria-label="내 정보">
          <div className="acct-profile-row">
            <span className="acct-avatar" aria-hidden="true">
              {account ? account.name.slice(0, 1) : <UserIcon size={20} />}
            </span>
            <div className="acct-profile-text">
              <strong>{account ? `${account.name}님` : '비회원'}</strong>
              <small>{account ? account.email : '회원가입하면 30분 무료 체험이 시작됩니다.'}</small>
            </div>
            <span className={`acct-status acct-status-${status}`}>
              {status === 'subscribed' ? (
                <CrownIcon size={13} />
              ) : status === 'trial_active' || status === 'trial_expired' ? (
                <ClockIcon size={13} />
              ) : (
                <LockIcon size={13} />
              )}
              {statusLabel}
            </span>
          </div>

          <div className="acct-summary">
            <button type="button" className="acct-summary-cell" onClick={() => onViewChange('points')}>
              <span>보유 포인트</span>
              <strong>{formatNumber(points)}P</strong>
            </button>
            <button type="button" className="acct-summary-cell" onClick={() => onViewChange('plan')}>
              <span>이용권</span>
              <strong>{planSummary}</strong>
            </button>
          </div>
        </section>

        <nav className="acct-menu" aria-label="내정보 메뉴">
          <button type="button" className="acct-menu-row" onClick={() => onViewChange('plan')}>
            <span className="acct-menu-label">이용권 · 결제</span>
            <span className="acct-menu-value">{status === 'subscribed' && activePlan ? activePlan.label : '구독 플랜 보기'}</span>
            <ChevronRightIcon size={17} className="acct-chev" />
          </button>
          <button type="button" className="acct-menu-row" onClick={() => onViewChange('points')}>
            <span className="acct-menu-label">포인트 충전 · 내역</span>
            <span className="acct-menu-value">{formatNumber(points)}P</span>
            <ChevronRightIcon size={17} className="acct-chev" />
          </button>
          <button type="button" className="acct-menu-row" onClick={() => onViewChange('referral')}>
            <span className="acct-menu-label">친구 초대 · 추천인</span>
            <span className="acct-menu-value">양쪽 {formatNumber(REFERRAL_BONUS_POINTS)}P</span>
            <ChevronRightIcon size={17} className="acct-chev" />
          </button>
          <button type="button" className="acct-menu-row" onClick={() => onViewChange('favorites')}>
            <span className="acct-menu-label">관심 매장 · 찜한 매물</span>
            <span className="acct-menu-value">{formatNumber(favoriteTotal)}건</span>
            <ChevronRightIcon size={17} className="acct-chev" />
          </button>
        </nav>

        {account ? (
          <button type="button" className="acct-logout" onClick={onLogout}>
            로그아웃
          </button>
        ) : null}

        <div className="acct-preview" aria-label="미리보기 상태 전환">
          <span className="acct-preview-label">미리보기 상태 전환</span>
          <div className="acct-preview-btns">
            <button type="button" className={status === 'guest' ? 'is-on' : ''} onClick={onDemoGuest}>
              비회원
            </button>
            <button
              type="button"
              className={status === 'trial_active' ? 'is-on' : ''}
              onClick={onDemoStartTrial}
            >
              30분 체험
            </button>
            <button type="button" onClick={onDemoTenSeconds}>
              10초 남기기
            </button>
            <button type="button" className={status === 'subscribed' ? 'is-on' : ''} onClick={onDemoSubscriber}>
              구독 중
            </button>
          </div>
          <div className="acct-preview-links">
            <button type="button" onClick={onDemoSignupModal}>
              회원가입 창
            </button>
            <span aria-hidden="true">·</span>
            <button type="button" onClick={onDemoReset}>
              초기화
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
