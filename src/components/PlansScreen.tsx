import type { AccessRecord, AccessStatus, PlanId } from '../types';
import { PLANS, PLAN_FEATURES } from '../lib/constants';
import { clamp, formatMMSS, formatNumber, formatWon, formatDateTime } from '../lib/format';
import { TRIAL_MS } from '../lib/access';
import {
  AlertIcon,
  CheckIcon,
  ClockIcon,
  CrownIcon,
  LockIcon,
  RefreshCircleIcon,
  ShieldIcon,
  SparklesIcon,
  UserIcon,
} from './Icons';

interface PlansScreenProps {
  status: AccessStatus;
  access: AccessRecord;
  remainingMs: number;
  onOpenSignup: () => void;
  onSelectPlan: (planId: PlanId) => void;
  onDemoGuest: () => void;
  onDemoStartTrial: () => void;
  onDemoTenSeconds: () => void;
  onDemoSubscriber: () => void;
  onDemoSignupModal: () => void;
  onDemoReset: () => void;
  /** 내정보 · 이용권 탭 안에 임베드될 때 (바깥 페이지 래퍼 생략) */
  embedded?: boolean;
}

const STATUS_TITLE: Record<AccessStatus, string> = {
  guest: '비회원 · 무료 체험 전',
  trial_active: '무료 체험 중',
  trial_expired: '무료 체험 종료',
  subscribed: '구독 중',
};

const STATUS_LABEL: Record<AccessStatus, string> = {
  guest: '비회원 잠금',
  trial_active: '무료 체험 중',
  trial_expired: '체험 만료',
  subscribed: '구독자 모드',
};

function StatusIcon({ status }: { status: AccessStatus }) {
  if (status === 'subscribed') return <CrownIcon size={26} />;
  if (status === 'trial_active') return <ClockIcon size={26} />;
  if (status === 'trial_expired') return <AlertIcon size={26} />;
  return <LockIcon size={26} />;
}

/** 이용권 탭 — 현재 상태 · 4개 요금제 · 데모 미리보기 컨트롤 · 서버 보안 안내 */
export function PlansScreen({
  status,
  access,
  remainingMs,
  onOpenSignup,
  onSelectPlan,
  onDemoGuest,
  onDemoStartTrial,
  onDemoTenSeconds,
  onDemoSubscriber,
  onDemoSignupModal,
  onDemoReset,
  embedded = false,
}: PlansScreenProps) {
  const account = access.account;
  const activePlan = PLANS.find((p) => p.id === access.planId) ?? null;
  const trialPct = clamp(remainingMs / TRIAL_MS, 0, 1) * 100;
  const expiresAt = formatDateTime(access.trial_expires_at);

  const description =
    status === 'guest'
      ? '회원가입하면 30분 동안 전국 PC방 지도(18,069개 핀) · 검색 · 매장 상세 · 찜 · 메모를 무료로 볼 수 있어요.'
      : status === 'trial_active'
        ? '구독자와 동일하게 모든 기능을 쓰고 있어요. 30분이 지나면 자동으로 다시 잠겨요.'
        : status === 'trial_expired'
          ? '30분 무료 체험이 종료되어 지도·검색·상세가 잠겼어요. 무료 체험은 1계정당 1회만 제공돼요.'
          : activePlan
            ? `${activePlan.label} 이용 중 · 타이머 없이 모든 기능을 제한 없이 볼 수 있어요.`
            : '모든 기능을 제한 없이 볼 수 있어요.';

  const content = (
    <>
      {embedded ? (
        <div className="account-section-head">
          <div>
            <p className="eyebrow">이용권 · 요금제</p>
            <h2>피씨라인 이용권</h2>
          </div>
          <span className="account-section-count">전국 PC방 18,647곳 · 좌표 핀 18,069개</span>
        </div>
      ) : (
        <header className="page-head">
          <p className="eyebrow">이용권 · 요금제</p>
          <h1>피씨라인 이용권</h1>
          <p className="page-sub">전국 PC방 18,647곳(좌표 핀 18,069개) 지도를 기간제로 이용하세요.</p>
        </header>
      )}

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
                  {expiresAt ? `${expiresAt}에 자동 종료` : '30분 후 자동 종료'} · 끝나면 자동으로 잠금 상태로 돌아가요
                </small>
              </div>
            ) : null}

            {status === 'subscribed' && activePlan ? (
              <p className="status-plan">
                <CrownIcon size={15} />
                {activePlan.label} · {formatWon(activePlan.price)}
                {account ? ` · ${account.name}님` : ''}
              </p>
            ) : null}

            {account ? (
              <p className="status-account">
                <UserIcon size={14} />
                {account.name} · {account.email}
                {account.demo ? ' (데모 계정)' : ''}
              </p>
            ) : null}
          </div>
          {status === 'guest' ? (
            <button type="button" className="btn btn-primary btn-lg status-cta" onClick={onOpenSignup}>
              <SparklesIcon size={18} />
              회원가입하고 30분 무료 보기
            </button>
          ) : null}
          {status === 'trial_expired' ? (
            <a href="#plans" className="btn btn-primary status-cta">
              요금제 보기
            </a>
          ) : null}
        </section>

        <section className="plans-section" id="plans">
          <div className="section-head">
            <div>
              <p className="eyebrow">구독 요금제</p>
              <h2>지도 이용권</h2>
            </div>
            <span className="section-note">확정 요금 · {PLANS.length}가지 기간</span>
          </div>

          <div className="plan-grid">
            {PLANS.map((plan) => {
              const fullPrice = 99000 * plan.months;
              return (
                <article key={plan.id} className={`plan-card${plan.featured ? ' is-featured' : ''}`}>
                  {plan.badge ? <span className={`plan-badge${plan.featured ? ' is-featured' : ''}`}>{plan.badge}</span> : null}
                  <h3>{plan.label}</h3>
                  <p className="plan-tagline">{plan.tagline}</p>
                  <div className="plan-price">
                    <strong>{formatWon(plan.price)}</strong>
                    <span>월 {formatNumber(plan.monthly)}원</span>
                  </div>
                  <p className="plan-saving">
                    {plan.saving > 0
                      ? `정가 ${formatWon(fullPrice)} 대비 ${formatWon(plan.saving)} 절약`
                      : '약정 없이 한 달만 가볍게'}
                  </p>
                  <ul className="plan-features">
                    {PLAN_FEATURES.map((f) => (
                      <li key={f}>
                        <CheckIcon size={14} />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    className={`btn btn-block ${plan.featured ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => onSelectPlan(plan.id)}
                  >
                    {plan.label} 구독하기
                  </button>
                </article>
              );
            })}
          </div>
          <p className="plans-fineprint">
            ※ 지금은 결제 연동 전이라 ‘구독하기’를 누르면 안내 창이 열려요. 실제 결제는 앱스토어·구글플레이 인앱결제 또는 웹 결제로
            연결됩니다.
          </p>
        </section>

        <section className="demo-card" aria-label="데모 미리보기 컨트롤">
          <div className="demo-head">
            <div>
              <p className="eyebrow">미리보기</p>
              <h2>
                데모 미리보기 컨트롤 <span className="preview-chip">PREVIEW</span>
              </h2>
            </div>
            <span className="demo-current">현재 상태: {STATUS_LABEL[status]}</span>
          </div>
          <p className="demo-desc">
            실결제 연동 전에 4가지 접근 상태를 바로 확인하는 버튼이에요. 회원가입·체험 시간·구독 상태는 이 브라우저(localStorage)에만
            저장돼요.
          </p>
          <label className="demo-switch">
            <input
              type="checkbox"
              role="switch"
              checked={status === 'subscribed'}
              onChange={(e) => {
                if (e.target.checked) onDemoSubscriber();
                else onDemoGuest();
              }}
            />
            <span className="demo-switch-track" aria-hidden="true">
              <span />
            </span>
            <span className="demo-switch-text">
              <strong>데모 구독 잠금 해제</strong>
              <small>켜면 구독자 모드로 모든 매장 핀·검색·상세가 열리고, 끄면 비회원 잠금으로 돌아가요</small>
            </span>
            <span className={`demo-switch-state${status === 'subscribed' ? ' is-on' : ''}`}>
              {status === 'subscribed' ? 'ON' : 'OFF'}
            </span>
          </label>
          <div className="demo-grid">
            <button
              type="button"
              className={`demo-btn${status === 'guest' ? ' is-current' : ''}`}
              onClick={onDemoGuest}
            >
              <LockIcon size={17} />
              <span>
                <strong>비회원 잠금</strong>
                <small>시·도 합계만 보이는 잠금 화면</small>
              </span>
            </button>
            <button type="button" className="demo-btn" onClick={onDemoStartTrial}>
              <ClockIcon size={17} />
              <span>
                <strong>30분 체험 시작</strong>
                <small>새 데모 계정 · 30:00부터 시작</small>
              </span>
            </button>
            <button type="button" className="demo-btn is-warn" onClick={onDemoTenSeconds}>
              <AlertIcon size={17} />
              <span>
                <strong>체험 10초 남기기</strong>
                <small>10초 뒤 자동 만료·재잠금 테스트</small>
              </span>
            </button>
            <button
              type="button"
              className={`demo-btn${status === 'subscribed' ? ' is-current' : ''}`}
              onClick={onDemoSubscriber}
            >
              <CrownIcon size={17} />
              <span>
                <strong>구독자 모드</strong>
                <small>타이머 없는 영구 열람</small>
              </span>
            </button>
          </div>
          <div className="demo-links">
            <button type="button" className="link-btn" onClick={onDemoSignupModal}>
              <UserIcon size={14} /> 회원가입 창 열기
            </button>
            <button type="button" className="link-btn danger" onClick={onDemoReset}>
              <RefreshCircleIcon size={14} /> 로컬 데이터 초기화 (찜·메모·체험 기록)
            </button>
          </div>
        </section>

        <section className="security-card" aria-label="출시 전 서버 보안 안내">          <div className="security-head">
            <ShieldIcon size={20} />
            <h2>출시 전 꼭 확인하세요 · 서버 보안</h2>
          </div>
          <ul>
            <li>
              <strong>지금의 30분 체험 기록은 UX 미리보기예요.</strong> <code>trial_started_at</code> ·{' '}
              <code>trial_expires_at</code> 이 브라우저 localStorage에만 저장돼서 저장소를 지우거나 기기 시계를 바꾸면 우회할 수 있어요.
            </li>
            <li>
              <strong>정식 출시에서는 Supabase <code>profiles</code>에 서버 시간으로 저장</strong>하고, 가입 DB 트리거에서 1회만
              설정해야 해요. RLS 정책 <code>now() &lt; trial_expires_at OR sub_until &gt; now()</code> 로 체험 중이거나 구독 중인 회원만
              매장 데이터를 조회하도록 강제해요.
            </li>
            <li>
              <strong>현재 매장 데이터는 정적 JSON(데모)</strong>이라 잠금은 화면 미리보기예요. 프로덕션에서는{' '}
              <code>public.pcbang_stores</code> RLS(또는 서버 API)를 통해서만 내려받아야 완전한 잠금이 돼요.
            </li>
            <li>
              적용 SQL 초안은 <code>src/lib/supabase.ts</code>의 <code>SUPABASE_TRIAL_MIGRATION_SQL</code>과 <code>README.md</code>에
              있어요.
            </li>
          </ul>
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
