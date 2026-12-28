import type { AccessStatus, RegionsData } from '../types';
import { formatNumber } from '../lib/format';
import { LockIcon, TicketIcon, UserIcon } from './Icons';

interface LockedOverlayProps {
  status: AccessStatus;
  regions: RegionsData | null;
  onSignup: () => void;
  onOpenPlans: () => void;
}

/**
 * 잠금 상태(비회원 / 무료 체험 만료)에서 지도 위에 덮이는 페이월.
 * 개별 매장명·주소·전화번호·핀은 절대 표시하지 않고, 16개 시·도 합계만 노출한다.
 */
export function LockedOverlay({ status, regions, onSignup, onOpenPlans }: LockedOverlayProps) {
  const expired = status === 'trial_expired';
  const total = regions?.meta.total ?? 18647;
  const withCoords = regions?.meta.with_coords ?? 18069;

  return (
    <div className="locked-overlay" role="region" aria-label="구독 잠금 안내">
      <div className="locked-card">
        <div className="locked-icon">
          <LockIcon size={26} />
        </div>
        <p className="eyebrow">{expired ? '무료 체험 종료' : '전국 PC방 지도 · 구독 전용'}</p>

        {expired ? (
          <h2>30분 무료 체험이 종료되었어요</h2>
        ) : (
          <h2>
            전국 {formatNumber(total)}곳 PC방,
            <br />
            회원가입하고 30분 무료로 보세요
          </h2>
        )}

        <p className="locked-desc">
          {expired
            ? `지도·검색·매장 상세가 다시 잠겼어요. 이용권을 구독하면 전국 ${formatNumber(withCoords)}개 핀을 계속 볼 수 있어요.`
            : `${formatNumber(withCoords)}개 매장이 지도 핀으로 표시돼요. 가입 즉시 30분 동안 지도·검색·매장 상세·찜·메모를 모두 무료로 써 볼 수 있어요.`}
        </p>

        <div className="locked-actions">
          {expired ? (
            <button type="button" className="btn btn-primary btn-lg" onClick={onOpenPlans}>
              <TicketIcon size={18} />
              이용권 보기
            </button>
          ) : (
            <>
              <button type="button" className="btn btn-primary btn-lg" onClick={onSignup}>
                <UserIcon size={18} />
                회원가입하고 30분 무료 보기
              </button>
              <button type="button" className="btn btn-ghost" onClick={onOpenPlans}>
                이용권 보기
              </button>
            </>
          )}
        </div>

        <p className="locked-note">
          {expired
            ? '무료 체험은 1계정당 1회 제공돼요 · 같은 계정으로는 다시 체험할 수 없어요'
            : '1계정 1회 30분 무료 · 카드 등록 없이 바로 시작'}
        </p>

        <div className="locked-regions">
          <div className="locked-regions-head">
            <strong>시·도별 PC방 현황</strong>
            <span>전국 {formatNumber(total)}곳</span>
          </div>
          <div className="region-grid">
            {regions
              ? regions.sidos.map((s) => (
                  <div key={s.name} className="region-badge" title={`${s.name} · ${formatNumber(s.count)}곳`}>
                    <span className="rb-short">{s.short}</span>
                    <span className="rb-count">{formatNumber(s.count)}</span>
                  </div>
                ))
              : Array.from({ length: 16 }).map((_, i) => <div key={i} className="region-badge skeleton" />)}
          </div>
          <p className="locked-fineprint">
            ※ 시·도별 합계만 공개 · 개별 매장명·주소·전화번호·핀은 무료 체험 또는 구독 후 표시
          </p>
        </div>
      </div>
    </div>
  );
}
