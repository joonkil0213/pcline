import { useState } from 'react';
import type {
  AccessRecord,
  AccessStatus,
  ChangesSummary,
  FavoritesMap,
  Listing,
  PlanId,
  PointLedgerEntry,
  PointPackage,
  Store,
} from '../types';
import { ACCOUNT_BENEFITS, LISTING_KIND_LABEL, POINT_PACKAGES, REFERRAL_BONUS_DAYS } from '../lib/constants';
import { formatDateTime, formatHMS, formatNumber } from '../lib/format';
import { BellIcon, CheckIcon, ChevronRightIcon, HeartIcon, LockIcon } from './Icons';
import { FavoritesScreen } from './FavoritesScreen';
import { PlansScreen } from './PlansScreen';

interface AccountScreenProps {
  status: AccessStatus;
  access: AccessRecord;
  remainingMs: number;
  canView: boolean;
  stores: Store[] | null;
  storeIndex: Map<string, Store>;
  favorites: FavoritesMap;
  listings: Listing[];
  listingFavorites: string[];
  changesSummary: ChangesSummary | null;
  points: number;
  pointLedger: PointLedgerEntry[];
  onChargePackage: (pkg: PointPackage) => void;
  /** 추천인 혜택 남은 일수(D-day) · 남은 시간(ms) */
  bonusDday: number;
  bonusRemainingMs: number;
  onSimulateReferral: () => void;
  onOpenSignup: () => void;
  onOpenPlans: () => void;
  onOpenBoard: () => void;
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

/** 내정보 · 이용권 탭 — 이용 상태/요금제 + 관심매장(지도 찜·메모) + 찜한 매매 매물 + 변동 공지 바로가기 */
export function AccountScreen({
  status,
  access,
  remainingMs,
  canView,
  stores,
  storeIndex,
  favorites,
  listings,
  listingFavorites,
  changesSummary,
  points,
  pointLedger,
  onChargePackage,
  bonusDday,
  bonusRemainingMs,
  onSimulateReferral,
  onOpenSignup,
  onOpenPlans,
  onOpenBoard,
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
  const favListings = listingFavorites
    .map((id) => listings.find((l) => l.id === id))
    .filter((l): l is Listing => Boolean(l));
  const newCount = changesSummary?.counts.new ?? null;
  const referralCode = access.referralCode;
  const referralDays = access.referralCount * REFERRAL_BONUS_DAYS;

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

  return (
    <div className="page">
      <div className="page-inner plans-page account-page">
        <header className="page-head">
          <p className="eyebrow">내정보 · 이용권</p>
          <h1>내정보 · 이용권</h1>
          <p className="page-sub">
            {account
              ? `${account.name}님 (${account.email}) · 관심 매장 · 찜한 매매 매물 · 이용권을 한곳에서 확인하세요.`
              : '관심 매장 · 찜한 매매 매물 · 이용권을 한곳에서 확인하세요.'}
          </p>
        </header>

        {/* 변동 공지 바로가기 — 구독자·잠금 사용자 모두 집계만 표시 (매장명·주소 없음) */}
        <button type="button" className="account-changes-link" onClick={onOpenBoard} aria-label="게시판 공지사항 · 변동 공지 보기">
          <span className={`account-changes-icon${canView ? ' is-live' : ''}`}>
            {canView ? <BellIcon size={19} /> : <LockIcon size={18} />}
          </span>
          <span className="account-changes-text">
            <strong>
              변동 공지 · 최근 신규 인허가 {newCount !== null ? `${formatNumber(newCount)}건` : '…'}
            </strong>
            <small>
              {canView
                ? '새로 허가·상호변경·폐업한 PC방을 게시판에서 확인하고 지도에서 바로 보세요'
                : '🔒 구독자 전용 상세 · 게시판 공지사항에서 전체 내용을 확인하세요'}
            </small>
          </span>
          <ChevronRightIcon size={17} />
        </button>

        {/* 추천인 이벤트 — 친구 초대 1명당 양쪽 모두 지도 +3일 */}
        <section className="account-section referral-card" aria-label="추천인 이벤트">
          <div className="account-section-head">
            <div>
              <p className="eyebrow">친구 초대 이벤트</p>
              <h2>추천인 이벤트</h2>
            </div>
            <span className="referral-bonus-pill">🎁 양쪽 모두 지도 +{REFERRAL_BONUS_DAYS}일</span>
          </div>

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
                  추천인 코드 <strong>{access.referredBy}</strong> 입력 완료 · 친구와 나 모두 +{REFERRAL_BONUS_DAYS}일 지급됨
                </p>
              ) : null}
              {bonusRemainingMs > 0 ? (
                <p className="referral-bonus-status">
                  추천인 혜택 <strong>D-{bonusDday}</strong> · 남은 시간 <strong>{formatHMS(bonusRemainingMs)}</strong>
                </p>
              ) : null}
              <div className="referral-stats">
                <span>
                  초대 완료 <strong>{access.referralCount}명</strong>
                </span>
                <span>
                  누적 <strong>+{referralDays}일</strong>
                </span>
              </div>
              <button type="button" className="btn btn-primary btn-block" onClick={onSimulateReferral}>
                추천 1명 초대 시뮬레이션 (+{REFERRAL_BONUS_DAYS}일)
              </button>
              <p className="point-note">
                ※ 데모: 버튼을 누르면 친구가 내 코드를 입력한 것처럼 지도 이용 기간이 +{REFERRAL_BONUS_DAYS}일 연장돼요.
                실서비스에서는 서버 RPC/트리거로 1회만 검증해요.
              </p>
            </>
          ) : (
            <>
              <p className="referral-guest-desc">
                회원가입하면 내 추천인 코드(PCL-XXXX)가 발급돼요. 친구가 내 코드를 입력하면 나와 친구 모두 지도{' '}
                {REFERRAL_BONUS_DAYS}일 무료!
              </p>
              <button type="button" className="btn btn-primary btn-lg" onClick={onOpenSignup}>
                회원가입하고 내 추천인 코드 받기
              </button>
            </>
          )}
        </section>

        {/* 포인트 충전 — 데모 (실결제 연동 전 테스트) · 충전 금액이 클수록 보너스 비율 상승 */}
        <section className="account-section points-section" aria-label="포인트 충전">
          <div className="account-section-head">
            <div>
              <p className="eyebrow">데모 포인트 · Supabase 연동 전</p>
              <h2>포인트 충전</h2>
            </div>
            <span className="points-balance">
              보유 <strong>{formatNumber(points)}P</strong>
            </span>
          </div>

          <div className="point-packages" role="group" aria-label="포인트 충전 패키지">
            {POINT_PACKAGES.map((pkg) => (
              <button
                key={pkg.id}
                type="button"
                className={`point-package${pkg.badge === 'BEST' ? ' is-best' : ''}`}
                onClick={() => onChargePackage(pkg)}
                aria-label={`데모 충전 ${formatNumber(pkg.price)}원 → ${formatNumber(pkg.total)}P (보너스 ${formatNumber(pkg.bonus)}P ${pkg.bonusPct}%)`}
              >
                {pkg.badge ? <span className="pp-badge">{pkg.badge}</span> : null}
                <span className="pp-price">{formatNumber(pkg.price)}원</span>
                <span className="pp-total">{formatNumber(pkg.total)}P</span>
                <span className="pp-bonus">
                  기본 {formatNumber(pkg.base)}P + 보너스 {formatNumber(pkg.bonus)}P ({pkg.bonusPct}%)
                </span>
                <span className="pp-cta">데모 충전 (실결제 연동 전 테스트)</span>
              </button>
            ))}
          </div>
          <p className="point-note">※ 실제 결제 연동 전 테스트용이에요 · 누르면 보너스 포함 포인트가 바로 충전되고 내역에 기록돼요.</p>

          <div className="point-ledger">
            <h3>최근 포인트 내역</h3>
            {pointLedger.length === 0 ? (
              <p className="card-empty">아직 포인트 내역이 없어요. 충전하거나 구인구직 글을 올리면 여기에 기록돼요.</p>
            ) : (
              <ul>
                {pointLedger.slice(0, 8).map((e) => (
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
                      {l.area} · 권 {formatNumber(l.premium)}만 / 월 {formatNumber(l.rent)}만 / 보 {formatNumber(l.deposit)}만
                    </span>
                  </button>
                  <div className="fav-actions">
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => onOpenListing(l)}>
                      상세 보기
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm danger" onClick={() => onToggleListingFavorite(l.id)}>
                      <HeartIcon size={14} filled /> 찜 해제
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="benefit-card" aria-label="이용권 혜택">
          <div className="account-section-head">
            <div>
              <p className="eyebrow">구독 혜택</p>
              <h2>이용권 혜택</h2>
            </div>
          </div>
          <ul>
            {ACCOUNT_BENEFITS.map((b) => (
              <li key={b}>
                <CheckIcon size={15} />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </section>

        <PlansScreen
          embedded
          status={status}
          access={access}
          remainingMs={remainingMs}
          onOpenSignup={onOpenSignup}
          onSelectPlan={onSelectPlan}
          onDemoGuest={onDemoGuest}
          onDemoStartTrial={onDemoStartTrial}
          onDemoTenSeconds={onDemoTenSeconds}
          onDemoSubscriber={onDemoSubscriber}
          onDemoSignupModal={onDemoSignupModal}
          onDemoReset={onDemoReset}
        />
      </div>
    </div>
  );
}
