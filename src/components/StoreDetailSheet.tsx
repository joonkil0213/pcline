import { useEffect, useRef, useState } from 'react';
import type { Store } from '../types';
import { CATEGORY_META } from '../lib/constants';
import { areaToPyeong, formatDate, formatNumber, formatPhone } from '../lib/format';
import { WatermarkOverlay } from './WatermarkOverlay';
import {
  CheckIcon,
  CopyIcon,
  ExternalIcon,
  HeartIcon,
  InfoIcon,
  NavigationIcon,
  PhoneIcon,
  RoadviewIcon,
  XIcon,
} from './Icons';

interface StoreDetailSheetProps {
  store: Store;
  isFavorite: boolean;
  memo: string;
  /** 동적 워터마크 문구 (회원 식별자 · 날짜시각 / 비회원 PCLINE) */
  watermarkText: string;
  onToggleFavorite: (id: string) => void;
  onMemoChange: (id: string, memo: string) => void;
  onClose: () => void;
}

/** 매장 상세 드로어(데스크톱) / 바텀 시트(모바일) */
export function StoreDetailSheet({
  store,
  isFavorite,
  memo,
  watermarkText,
  onToggleFavorite,
  onMemoChange,
  onClose,
}: StoreDetailSheetProps) {
  const [memoText, setMemoText] = useState(memo);
  const [savedVisible, setSavedVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  const savedTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setMemoText(memo);
    // store.id 가 바뀌면 상위에서 key 로 리마운트하지만, 안전하게 한 번 더 동기화
  }, [store.id, memo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const flashSaved = () => {
    setSavedVisible(true);
    if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => setSavedVisible(false), 1800);
  };

  // 입력이 멈추고 350ms 뒤 자동 저장
  useEffect(() => {
    if (memoText === memo) return;
    const t = window.setTimeout(() => {
      onMemoChange(store.id, memoText);
      flashSaved();
    }, 350);
    return () => window.clearTimeout(t);
  }, [memoText, memo, store.id, onMemoChange]);

  const flushMemo = () => {
    if (memoText !== memo) {
      onMemoChange(store.id, memoText);
      flashSaved();
    }
  };

  const copyText = async (text: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = window.setTimeout(() => setCopied(false), 1500);
      }
    } catch {
      // 클립보드 권한이 없으면 조용히 무시
    }
  };

  const hasLoc = store.lat !== null && store.lng !== null;
  const query = [store.name, store.addressRoad ?? store.addressJibun ?? ''].filter(Boolean).join(' ');
  const kakaoSearchUrl = `https://map.kakao.com/?q=${encodeURIComponent(query)}`;
  const directionsUrl = hasLoc
    ? `https://map.kakao.com/link/to/${encodeURIComponent(store.name)},${store.lat},${store.lng}`
    : kakaoSearchUrl;
  const roadviewUrl = hasLoc ? `https://map.kakao.com/link/roadview/${store.lat},${store.lng}` : null;
  const cat = CATEGORY_META[store.category];
  const telDigits = store.tel ? store.tel.replace(/\D/g, '') : '';

  return (
    <div className="sheet-root" role="dialog" aria-modal="true" aria-label={`${store.name} 매장 상세`}>
      <button type="button" className="sheet-backdrop" aria-label="매장 상세 닫기" onClick={onClose} />

      <aside className="detail-sheet">
        <WatermarkOverlay text={watermarkText} tileCount={48} />
        <div className="sheet-handle" aria-hidden="true" />

        <header className="detail-head">
          <div className="detail-badges">
            <span className={`cat-badge cat-${store.category}`} title={cat.description}>
              <span className="cat-dot" style={{ background: cat.color }} />
              {cat.label}
            </span>
            <span className="status-badge">영업/정상</span>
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
          <h2 className="detail-name">{store.name}</h2>

          <section className="detail-address">
            <div className="addr-row">
              <span className="addr-tag">도로명</span>
              <p>{store.addressRoad ?? '도로명 주소 정보 없음'}</p>
              {store.addressRoad ? (
                <button
                  type="button"
                  className="icon-btn small"
                  onClick={() => copyText(store.addressRoad ?? '')}
                  aria-label="도로명 주소 복사"
                >
                  {copied ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
                </button>
              ) : null}
            </div>
            <div className="addr-row">
              <span className="addr-tag">지번</span>
              <p>{store.addressJibun ?? '지번 주소 정보 없음'}</p>
            </div>
            {copied ? (
              <span className="copy-toast">
                <CheckIcon size={13} /> 주소 복사됨
              </span>
            ) : null}
          </section>

          <div className="detail-grid">
            <div className="info-cell">
              <span className="info-label">좌석수</span>
              <strong>{store.seats !== null ? `${formatNumber(store.seats)}석` : '정보 없음'}</strong>
            </div>
            <div className="info-cell">
              <span className="info-label">시설면적</span>
              <strong>{store.areaM2 !== null ? `${formatNumber(store.areaM2)}㎡` : '정보 없음'}</strong>
              {store.areaM2 !== null ? <small>약 {areaToPyeong(store.areaM2)}평</small> : null}
            </div>
            <div className="info-cell">
              <span className="info-label">인허가일자</span>
              <strong>{formatDate(store.licenseDate)}</strong>
            </div>
            <div className="info-cell">
              <span className="info-label">전화번호</span>
              {store.tel ? (
                <a href={`tel:${telDigits}`} className="info-tel">
                  <PhoneIcon size={14} />
                  {formatPhone(store.tel)}
                </a>
              ) : (
                <strong>정보 없음</strong>
              )}
            </div>
          </div>

          {!hasLoc ? (
            <div className="detail-notice">
              <InfoIcon size={16} />
              <span>이 매장은 공공데이터에 좌표가 없어 지도 핀으로 표시되지 않아요. ‘카카오맵에서 검색’으로 위치를 확인할 수 있어요.</span>
            </div>
          ) : null}

          <div className="detail-actions">
            <a className="btn btn-primary" href={directionsUrl} target="_blank" rel="noopener noreferrer">
              <NavigationIcon size={16} />
              {hasLoc ? '카카오맵 길찾기' : '카카오맵에서 검색'}
            </a>
            {roadviewUrl ? (
              <a className="btn btn-secondary" href={roadviewUrl} target="_blank" rel="noopener noreferrer">
                <RoadviewIcon size={16} />
                로드뷰
              </a>
            ) : null}
            {hasLoc ? (
              <a className="btn btn-secondary" href={kakaoSearchUrl} target="_blank" rel="noopener noreferrer">
                <ExternalIcon size={16} />
                카카오맵
              </a>
            ) : null}
          </div>

          <button
            type="button"
            className={`fav-button${isFavorite ? ' is-active' : ''}`}
            onClick={() => onToggleFavorite(store.id)}
            aria-pressed={isFavorite}
          >
            <HeartIcon size={18} filled={isFavorite} />
            {isFavorite ? '관심 매장 찜 해제' : '관심 매장 찜하기'}
          </button>

          <section className="memo-card">
            <div className="memo-head">
              <label htmlFor="store-memo">
                <strong>매장 메모</strong> <span className="private-tag">나만 보기</span>
              </label>
              <span className={`memo-saved${savedVisible ? ' is-visible' : ''}`}>
                <CheckIcon size={12} /> 저장됨
              </span>
            </div>
            <textarea
              id="store-memo"
              value={memoText}
              onChange={(e) => setMemoText(e.target.value)}
              onBlur={flushMemo}
              rows={3}
              maxLength={500}
              placeholder="예: 사장님 연락처, 권리금·월세 메모, 방문 일정…"
            />
            <p className="memo-hint">입력하면 자동으로 저장됩니다.</p>
          </section>

          <footer className="detail-foot">
            <span>공공데이터 ID</span>
            <code>{store.id}</code>
          </footer>
        </div>
      </aside>
    </div>
  );
}
