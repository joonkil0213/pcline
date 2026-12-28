import type { AccessStatus, Account } from '../types';
import { clamp, formatHMS, formatMMSS } from '../lib/format';
import { TRIAL_MS } from '../lib/access';
import { APP_NAME, APP_NAME_EN, REFERRAL_BONUS_DAYS } from '../lib/constants';
import { ArrowRightIcon, ClockIcon, CrownIcon, PinIcon, SparklesIcon } from './Icons';

const DAY_MS = 24 * 60 * 60 * 1000;

interface HeaderProps {
  status: AccessStatus;
  account: Account | null;
  onBrand: () => void;
  onStatusClick: () => void;
  /** 추천인 혜택(지도 +3일) 기간이 활성인지 */
  bonusActive?: boolean;
  /** 추천인 혜택 D-day (D-3 등) */
  bonusDday?: number;
}

export function Header({ status, account, onBrand, onStatusClick, bonusActive = false, bonusDday = 0 }: HeaderProps) {
  return (
    <header className="topbar">
      <button type="button" className="brand" onClick={onBrand} aria-label={`${APP_NAME} 지도 홈으로`}>
        <span className="brand-mark">
          <PinIcon size={20} />
        </span>
        <span className="brand-text">
          <strong>{APP_NAME}</strong>
          <small>{APP_NAME_EN}</small>
        </span>
      </button>

      <div className="topbar-right">
        {status === 'trial_active' && account ? (
          <span className="top-user">{account.name}님</span>
        ) : null}
        <button
          type="button"
          className={`status-chip status-${status}`}
          onClick={onStatusClick}
          aria-label="이용 상태 · 요금제 보기"
        >
          {status === 'guest' && (
            <>
              <SparklesIcon size={14} />
              <span>무료 체험 30분</span>
            </>
          )}
          {status === 'trial_active' && bonusActive ? (
            <>
              <SparklesIcon size={14} />
              <span>추천인 혜택 D-{bonusDday}</span>
            </>
          ) : null}
          {status === 'trial_active' && !bonusActive ? (
            <>
              <ClockIcon size={14} />
              <span>무료 체험 중</span>
            </>
          ) : null}
          {status === 'trial_expired' && (
            <>
              <ClockIcon size={14} />
              <span>체험 종료</span>
            </>
          )}
          {status === 'subscribed' && (
            <>
              <CrownIcon size={14} />
              <span>구독 중</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}

interface TrialBarProps {
  remainingMs: number;
  onOpenPlans: () => void;
  /** 추천인 혜택(지도 +3일) 기간이면 D-day · 남은 시간을 표시 */
  bonusActive?: boolean;
  bonusDday?: number;
}

/** 무료 체험 · 추천인 혜택 중 항상 상단에 고정되는 카운트다운 바 */
export function TrialBar({ remainingMs, onOpenPlans, bonusActive = false, bonusDday = 0 }: TrialBarProps) {
  const pct = bonusActive
    ? clamp(remainingMs / (REFERRAL_BONUS_DAYS * DAY_MS), 0, 1) * 100
    : clamp(remainingMs / TRIAL_MS, 0, 1) * 100;
  const urgent = remainingMs <= 60_000;
  const timeText = bonusActive ? formatHMS(remainingMs) : formatMMSS(remainingMs);

  return (
    <div
      className={`trial-bar${urgent ? ' is-urgent' : ''}${bonusActive ? ' is-bonus' : ''}`}
      role="timer"
      aria-label={bonusActive ? `추천인 혜택 D-${bonusDday} · 남은 시간 ${timeText}` : `무료 체험 ${timeText} 남음`}
    >
      <div className="trial-bar-inner">
        <div className="trial-bar-label">
          <span className="trial-dot" aria-hidden="true" />
          {bonusActive ? <SparklesIcon size={15} /> : <ClockIcon size={15} />}
          {bonusActive ? (
            <span>
              추천인 혜택 <strong className="trial-time">D-{bonusDday}</strong> · 남은 시간{' '}
              <strong className="trial-time">{timeText}</strong>
            </span>
          ) : (
            <span>
              무료 체험 <strong className="trial-time">{timeText}</strong> 남음
            </span>
          )}
        </div>
        <button type="button" className="trial-bar-btn" onClick={onOpenPlans}>
          이용권 보기
          <ArrowRightIcon size={14} />
        </button>
      </div>
      <div className="trial-progress" aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
