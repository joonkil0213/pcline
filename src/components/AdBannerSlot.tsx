import { useState } from 'react';
import type { AdSlotKind } from '../types';
import { ChevronRightIcon } from './Icons';
import { AdInquiryModal } from './AdInquiryModal';

interface AdBannerSlotProps {
  /** 배너가 놓이는 자리 — 상단(매매) / 하단(게시판 · 구인구직) */
  variant?: 'top' | 'bottom';
}

const VARIANT_SUB: Record<'top' | 'bottom', string> = {
  top: '상단 배너 오픈 특가 월 10만원',
  bottom: '하단 배너 오픈 특가 월 7만원',
};

const VARIANT_DEFAULT_SLOT: Record<'top' | 'bottom', AdSlotKind> = {
  top: 'top',
  bottom: 'bottom',
};

/** 한 줄짜리 배너 광고 슬롯 — 문의하기를 누르면 광고 문의 모달이 열린다 */
export function AdBannerSlot({ variant = 'top' }: AdBannerSlotProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="ad-banner-slot" role="region" aria-label="배너 광고 문의">
        <span className="ad-banner-tag" aria-hidden="true">
          AD
        </span>
        <p className="ad-banner-copy">
          <strong>PC방 인테리어·중고장비·프랜차이즈 배너 광고 문의</strong>
          <span>{VARIANT_SUB[variant]}</span>
        </p>
        <button
          type="button"
          className="ad-banner-cta"
          onClick={() => setOpen(true)}
          aria-label="배너 광고 문의하기"
        >
          문의하기
          <ChevronRightIcon size={13} />
        </button>
      </div>
      {open ? <AdInquiryModal defaultSlot={VARIANT_DEFAULT_SLOT[variant]} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
