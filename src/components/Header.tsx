import type { AccessStatus, Account } from '../types';
import { clamp, formatMMSS } from '../lib/format';
import { TRIAL_MS } from '../lib/access';
import { APP_NAME, APP_NAME_EN } from '../lib/constants';
import { ArrowRightIcon, ClockIcon, CrownIcon, PinIcon, SparklesIcon } from './Icons';

interface HeaderProps {
  status: AccessStatus;
  account: Account | null;
  onBrand: () => void;
  onStatusClick: () => void;
}

export function Header({ status, account, onBrand, onStatusClick }: HeaderProps) {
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
          {status === 'trial_active' && (
            <>
              <ClockIcon size={14} />
              <span>무료 체험 중</span>
            </>
          )}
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
}

/** 무료 체험 중 항상 상단에 고정되는 카운트다운 바 */
export function TrialBar({ remainingMs, onOpenPlans }: TrialBarProps) {
  const pct = clamp(remainingMs / TRIAL_MS, 0, 1) * 100;
  const urgent = remainingMs <= 60_000;
  const timeText = formatMMSS(remainingMs);

  return (
    <div className={`trial-bar${urgent ? ' is-urgent' : ''}`} role="timer" aria-label={`무료 체험 ${timeText} 남음`}>
      <div className="trial-bar-inner">
        <div className="trial-bar-label">
          <span className="trial-dot" aria-hidden="true" />
          <ClockIcon size={15} />
          <span>
            무료 체험 <strong className="trial-time">{timeText}</strong> 남음
          </span>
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
