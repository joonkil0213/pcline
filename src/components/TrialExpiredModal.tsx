import { useEffect } from 'react';
import type { PlanId } from '../types';
import { PLANS } from '../lib/constants';
import { formatWon } from '../lib/format';
import { ChevronRightIcon, ClockIcon, CrownIcon, XIcon } from './Icons';

interface TrialExpiredModalProps {
  onClose: () => void;
  onOpenPlans: (planId?: PlanId) => void;
}

/** 30분 카운트다운이 00:00 에 도달했을 때 자동으로 뜨는 구독 안내 모달 */
export function TrialExpiredModal({ onClose, onOpenPlans }: TrialExpiredModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-root" role="alertdialog" aria-modal="true" aria-labelledby="expired-title">
      <button type="button" className="modal-backdrop" aria-label="닫기" onClick={onClose} />
      <div className="modal-card expired-card">
        <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="닫기">
          <XIcon size={20} />
        </button>

        <div className="modal-badge amber">
          <ClockIcon size={24} />
        </div>
        <p className="eyebrow">무료 체험 종료</p>
        <h2 id="expired-title">30분 무료 체험이 종료되었어요</h2>
        <p className="modal-desc">
          지도·검색·매장 상세가 다시 잠겼어요. 이용권을 구독하면 전국 18,069개 핀을 기간 제한 없이 계속 볼 수 있어요.
        </p>

        <div className="expired-plans" role="group" aria-label="구독 요금제">
          {PLANS.map((plan) => (
            <button key={plan.id} type="button" className={`expired-plan${plan.featured ? ' is-featured' : ''}`} onClick={() => onOpenPlans(plan.id)}>
              <span className="ep-left">
                <strong>{plan.label}</strong>
                <small>{plan.badge ? plan.badge : `월 ${formatWon(plan.monthly).replace('₩', '')}`}</small>
              </span>
              <span className="ep-price">{formatWon(plan.price)}</span>
              <ChevronRightIcon size={16} />
            </button>
          ))}
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => onOpenPlans()}>
            <CrownIcon size={18} />
            이용권 보기
          </button>
          <button type="button" className="btn btn-ghost btn-block" onClick={onClose}>
            닫기
          </button>
        </div>

        <p className="modal-fineprint">무료 체험은 1계정당 1회 제공돼요 · 같은 계정으로는 다시 체험할 수 없어요</p>
      </div>
    </div>
  );
}
