import { useEffect } from 'react';
import type { Plan, PlanId } from '../types';
import { formatWon } from '../lib/format';
import { CrownIcon, XIcon } from './Icons';

interface PlanNoticeModalProps {
  plan: Plan;
  onClose: () => void;
  onDemoSubscribe: (planId: PlanId) => void;
}

/**
 * 결제 연동 전 '구독하기' 버튼 안내.
 * 실제 결제(앱스토어·구글플레이 인앱결제 / 웹 결제)는 아직 연결되지 않았다.
 */
export function PlanNoticeModal({ plan, onClose, onDemoSubscribe }: PlanNoticeModalProps) {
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

        <div className="modal-badge emerald">
          <CrownIcon size={22} />
        </div>
        <p className="eyebrow">구독 결제 안내</p>
        <h2 id="plan-notice-title">
          {plan.label} · {formatWon(plan.price)}
        </h2>
        <p className="modal-desc">
          지금은 <strong>결제 연동 준비 중</strong>이에요. 앱스토어·구글플레이 인앱결제 또는 웹 결제가 연결되면 이 플랜으로 바로
          구독할 수 있어요. 결제 내역은 Supabase <code>subscriptions</code> 테이블에 기록될 예정이에요.
        </p>
        <ul className="notice-list">
          <li>월 {formatWon(plan.monthly).replace('₩', '')} · {plan.months}개월 이용</li>
          <li>구독 기간 동안 전국 18,069개 핀 · 검색 · 상세 · 찜 · 메모 무제한</li>
          <li>구독 기간이 끝나면 자동으로 잠금 상태로 돌아가요</li>
        </ul>

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary btn-block" onClick={() => onDemoSubscribe(plan.id)}>
            데모: 이 플랜으로 구독 상태 미리보기
          </button>
          <button type="button" className="btn btn-ghost btn-block" onClick={onClose}>
            닫기
          </button>
        </div>
        <p className="modal-fineprint">데모 구독은 결제 없이 localStorage 에만 기록돼요</p>
      </div>
    </div>
  );
}
