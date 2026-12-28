import { useEffect } from 'react';
import type { Listing } from '../types';
import { LISTING_KIND_LABEL } from '../lib/constants';
import { formatNumber, formatPhone } from '../lib/format';
import { HeartIcon, MailIcon, MapIcon, PhoneIcon, XIcon } from './Icons';

interface ListingDetailSheetProps {
  listing: Listing;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onShowOnMap: (listing: Listing) => void;
  onInquire: (listing: Listing) => void;
  onClose: () => void;
}

/** 직거래 매매 상세 시트 — 스펙·설명·지도에서 보기·1:1 쪽지 문의·찜하기 */
export function ListingDetailSheet({
  listing,
  isFavorite,
  onToggleFavorite,
  onShowOnMap,
  onInquire,
  onClose,
}: ListingDetailSheetProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const hasCoords = listing.lat !== null && listing.lng !== null;
  const phone = listing.showPhone && listing.phone ? listing.phone : null;

  return (
    <div className="sheet-root" role="dialog" aria-modal="true" aria-label={`${listing.title} 매물 상세`}>
      <button type="button" className="sheet-backdrop" aria-label="매물 상세 닫기" onClick={onClose} />

      <aside className="detail-sheet listing-sheet">
        <div className="sheet-handle" aria-hidden="true" />

        <header className="detail-head">
          <div className="detail-badges">
            <span className={`listing-kind-badge kind-${listing.kind}`}>{LISTING_KIND_LABEL[listing.kind]}</span>
            {listing.urgent ? <span className="listing-badge urgent">급매</span> : null}
            {listing.pinned ? <span className="listing-badge pinned">고정</span> : null}
            <span className="status-badge">{listing.source === '직접' ? '직접 등록' : '외부 출처'}</span>
            {isFavorite ? (
              <span className="fav-badge">
                <HeartIcon size={12} filled />
                찜함
              </span>
            ) : null}
          </div>
          <button type="button" className="icon-btn sheet-close" onClick={onClose} aria-label="닫기">
            <XIcon size={20} />
          </button>
        </header>

        <div className="detail-scroll">
          <h2 className="detail-name">{listing.title}</h2>
          <p className="listing-sheet-meta">
            {listing.area} · {listing.time} · 조회 {formatNumber(listing.views)}
          </p>

          <div className="listing-price-grid" aria-label="가격 정보">
            <div className="listing-price-cell">
              <span>권리금</span>
              <strong className="c-green">{formatNumber(listing.premium)}만</strong>
            </div>
            <div className="listing-price-cell">
              <span>월세</span>
              <strong className="c-red">{formatNumber(listing.rent)}만</strong>
            </div>
            <div className="listing-price-cell">
              <span>보증금</span>
              <strong className="c-amber">{formatNumber(listing.deposit)}만</strong>
            </div>
          </div>

          <div className="detail-grid">
            <div className="info-cell">
              <span className="info-label">PC 대수</span>
              <strong>{listing.pcCount !== null ? `${formatNumber(listing.pcCount)}대` : '정보 없음'}</strong>
            </div>
            <div className="info-cell">
              <span className="info-label">평수</span>
              <strong>{listing.pyeong !== null ? `약 ${formatNumber(listing.pyeong)}평` : '정보 없음'}</strong>
            </div>
            <div className="info-cell">
              <span className="info-label">층</span>
              <strong>{listing.floor ?? '정보 없음'}</strong>
            </div>
            <div className="info-cell">
              <span className="info-label">지역</span>
              <strong>{listing.area}</strong>
            </div>
          </div>

          <section className="listing-desc">
            <h3>매물 설명</h3>
            <p>{listing.description.trim() ? listing.description : '등록된 상세 설명이 없어요. 쪽지로 판매자에게 문의해 보세요.'}</p>
          </section>

          <div className="listing-sheet-actions">
            <button type="button" className="btn btn-primary btn-lg" onClick={() => onShowOnMap(listing)}>
              <MapIcon size={17} />
              지도에서 보기
            </button>
            <button type="button" className="btn btn-secondary btn-lg" onClick={() => onInquire(listing)}>
              <MailIcon size={17} />
              1:1 쪽지 문의
            </button>
          </div>

          <button
            type="button"
            className={`fav-button${isFavorite ? ' is-active' : ''}`}
            onClick={() => onToggleFavorite(listing.id)}
            aria-pressed={isFavorite}
          >
            <HeartIcon size={18} filled={isFavorite} />
            {isFavorite ? '찜 해제' : '찜하기'}
          </button>

          {phone ? (
            <div className="listing-contact">
              <a className="btn btn-ghost btn-sm" href={`tel:${phone.replace(/\D/g, '')}`}>
                <PhoneIcon size={14} />
                {formatPhone(phone)}
              </a>
              <span>판매자가 전화·문자 문의를 허용한 매물이에요 (예시 번호).</span>
            </div>
          ) : (
            <p className="listing-contact-note">판매자가 쪽지 전용으로 설정한 매물이에요.</p>
          )}

          {!hasCoords ? (
            <p className="listing-contact-note">이 매물은 좌표 정보가 없어 지도 핀으로 표시되지 않아요.</p>
          ) : null}

          <footer className="detail-foot">
            <span>매물 ID</span>
            <code>{listing.id}</code>
          </footer>
          <p className="modal-fineprint">
            ※ 직거래 매물 등록·쪽지는 지금 이 브라우저(localStorage)에만 저장돼요 · Supabase 연동 전 로컬 저장
          </p>
        </div>
      </aside>
    </div>
  );
}
