import type { AccessRecord, AccessStatus, Plan, PlanId } from '../types';
import { PLANS } from '../lib/constants';
import { clamp, formatMMSS, formatNumber, formatWon, formatDateTime } from '../lib/format';
import { TRIAL_MS } from '../lib/access';
import { AlertIcon, ClockIcon, CrownIcon, LockIcon, UserIcon } from './Icons';

interface PlansScreenProps {
  status: AccessStatus;
  access: AccessRecord;
  remainingMs: number;
  onOpenSignup: () => void;
  onSelectPlan: (planId: PlanId) => void;
  /** 내정보 탭 하위 화면으로 들어갈 때 (바깥 페이지 래퍼 생략) */
  embedded?: boolean;
}

const STATUS_TITLE: Record<AccessStatus, string> = {
  guest: '비회원 · 무료 체험 전',
  trial_active: '무료 체험 중',
  trial_expired: '무료 체험 종료',
  subscribed: '구독 중',
};

function StatusIcon({ status }: { status: AccessStatus }) {
  if (status === 'subscribed') return <CrownIcon size={22} />;
  if (status === 'trial_active') return <ClockIcon size={22} />;
  if (status === 'trial_expired') return <AlertIcon size={22} />;
  return <LockIcon size={22} />;
}

function PlanRow({ plan, onSelect }: { plan: Plan; onSelect: (id: PlanId) => void }) {
  return (
    <article className={`plan-row${plan.featured ? ' is-featured' : ''}`}>
      <div className="plan-info">
        <div className="plan-name-line">
          <strong>{plan.label}</strong>
          {plan.badge ? <span className={`plan-badge${plan.featured ? ' is-featured' : ''}`}>{plan.badge}</span> : null}
        </div>
        <span className="plan-tagline">{plan.tagline}</span>
      </div>
      <div className="plan-price">
        <strong>{formatWon(plan.price)}</strong>
        <span>
          {plan.perUnit} {formatNumber(plan.perPrice)}원
        </span>
      </div>
      <button
        type="button"
        className={`btn btn-sm ${plan.featured ? 'btn-primary' : 'btn-secondary'} plan-select`}
        onClick={() => onSelect(plan.id)}
      >
        {plan.label} 구독하기
      </button>
    </article>
  );
}

/** 이용권 · 결제 — 현재 상태 · 6개 요금제(1일·7일 / 1·3·6·12개월) */
export function PlansScreen({ status, access, remainingMs, onOpenSignup, onSelectPlan, embedded = false }: PlansScreenProps) {
  const account = access.account;
  const activePlan = PLANS.find((p) => p.id === access.planId) ?? null;
  const trialPct = clamp(remainingMs / TRIAL_MS, 0, 1) * 100;
  const expiresAt = formatDateTime(access.trial_expires_at);
  const shortPlans = PLANS.filter((p) => p.group === 'short');
  const monthlyPlans = PLANS.filter((p) => p.group === 'monthly');

  const description =
    status === 'guest'
      ? '회원가입하면 30분 동안 전국 PC방 지도(18,069개 핀) · 검색 · 매장 상세 · 찜 · 메모를 무료로 볼 수 있어요.'
      : status === 'trial_active'
        ? '구독자와 동일하게 모든 기능을 쓰고 있어요. 30분이 지나면 자동으로 다시 잠깁니다.'
        : status === 'trial_expired'
          ? '30분 무료 체험이 종료되어 지도·검색·상세가 잠겼어요. 무료 체험은 1계정당 1회만 제공됩니다.'
          : activePlan
            ? `${activePlan.label} 이용 중 · 타이머 없이 모든 기능을 제한 없이 볼 수 있어요.`
            : '모든 기능을 제한 없이 볼 수 있어요.';

  const content = (
    <>
      <section className={`status-card status-${status}`} aria-label="현재 이용 상태">
        <div className="status-icon">
          <StatusIcon status={status} />
        </div>
        <div className="status-text">
          <p className="eyebrow">현재 이용 상태</p>
          <h2>{STATUS_TITLE[status]}</h2>
          <p className="status-desc">{description}</p>

          {status === 'trial_active' ? (
            <div className="status-progress">
              <div className="status-progress-head">
                <span>남은 무료 체험 시간</span>
                <strong>{formatMMSS(remainingMs)}</strong>
              </div>
              <div className="progress-track" aria-hidden="true">
                <span style={{ width: `${trialPct}%` }} />
              </div>
              <small>
                {expiresAt ? `${expiresAt}에 자동 종료` : '30분 후 자동 종료'} · 끝나면 자동으로 잠금 상태로 돌아갑니다
              </small>
            </div>
          ) : null}

          {status === 'subscribed' && activePlan ? (
            <p className="status-plan">
              <CrownIcon size={14} />
              {activePlan.label} · {formatWon(activePlan.price)}
              {account ? ` · ${account.name}님` : ''}
            </p>
          ) : null}

          {account ? (
            <p className="status-account">
              <UserIcon size={13} />
              {account.name} · {account.email}
            </p>
          ) : null}
        </div>
        {status === 'guest' ? (
          <button type="button" className="btn btn-primary btn-lg status-cta" onClick={onOpenSignup}>
            회원가입하고 30분 무료 보기
          </button>
        ) : null}
      </section>

      <section className="plans-section" id="plans">
        <div className="section-head">
          <div>
            <p className="eyebrow">구독 요금제</p>
            <h2>지도 이용권</h2>
          </div>
          <span className="section-note">6가지 기간 · 부가세 포함</span>
        </div>

        <div className="plan-group">
          <h3 className="plan-group-title">단기 이용권</h3>
          <div className="plan-list">
            {shortPlans.map((plan) => (
              <PlanRow key={plan.id} plan={plan} onSelect={onSelectPlan} />
            ))}
          </div>
        </div>

        <div className="plan-group">
          <h3 className="plan-group-title">정기 이용권</h3>
          <div className="plan-list">
            {monthlyPlans.map((plan) => (
              <PlanRow key={plan.id} plan={plan} onSelect={onSelectPlan} />
            ))}
          </div>
        </div>

        <p className="plans-fineprint">
          ※ 결제 수단 연동 후 앱스토어·구글플레이 인앱결제 또는 웹 결제로 구독할 수 있습니다.
        </p>
      </section>
    </>
  );

  if (embedded) {
    return <div className="account-plans">{content}</div>;
  }

  return (
    <div className="page">
      <div className="page-inner plans-page">{content}</div>
    </div>
  );
}
