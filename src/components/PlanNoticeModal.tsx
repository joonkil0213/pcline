import { useEffect } from 'react';
import type { Plan, PlanId } from '../types';
import { formatNumber, formatWon } from '../lib/format';
import { XIcon } from './Icons';

interface PlanNoticeModalProps {
  plan: Plan;
  onClose: () => void;
  onSelect: (planId: PlanId) => void;
}

/** '구독하기' 버튼을 눌렀을 때 뜨는 구독 결제 안내 */
export function PlanNoticeModal({ plan, onClose, onSelect }: PlanNoticeModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="plan-notice-title">
      <button type="button" className="modal-backdrop" aria-label="닫기" onClick={onClose} />
      <div className="modal-card plan-notice-card">
        <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="닫기">
          <XIcon size={20} />
        </button>

        <p className="eyebrow">구독 결제 안내</p>
        <h2 id="plan-notice-title">
          {plan.label} · {formatWon(plan.price)}
        </h2>
        <p className="modal-desc">
          지금은 <strong>결제 연동 준비 중</strong>입니다. 앱스토어·구글플레이 인앱결제 또는 웹 결제가 연결되면 이 플랜으로 바로
          구독할 수 있어요.
        </p>
        <ul className="notice-list">
          <li>
            {plan.unit === '일' ? `${plan.duration}일 이용` : `${plan.duration}개월 이용`} · {plan.perUnit}{' '}
            {formatNumber(plan.perPrice)}원
          </li>
          <li>구독 기간 동안 전국 18,069개 핀 · 검색 · 상세 · 찜 · 메모 무제한</li>
          <li>구독 기간이 끝나면 자동으로 잠금 상태로 돌아갑니다</li>
        </ul>

        <div className="modal-actions">
          <button type="button" className="btn btn-primary btn-block" onClick={() => onSelect(plan.id)}>
            이 플랜으로 구독 상태 보기
          </button>
          <button type="button" className="btn btn-ghost btn-block" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
