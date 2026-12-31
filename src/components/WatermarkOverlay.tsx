import { useMemo } from 'react';

interface WatermarkOverlayProps {
  /** 워터마크 문구 — 비회원: 'PCLINE · 무단 복제 금지', 회원: '식별자 · 계정 ID · 날짜시각' */
  text: string;
  /** 화면을 촘촘히 덮도록 반복할 타일 수 */
  tileCount?: number;
}

/**
 * 동적 반투명 워터마크 오버레이 (pointer-events: none).
 * 유료 데이터 영역(지도 · 목록 · 신규 인허가 · 매매 · 매물/매장 상세) 위에 사선(-25deg) 패턴으로 깔린다.
 * 클릭 · 스크롤 · 지도 조작을 전혀 방해하지 않는다.
 */
export function WatermarkOverlay({ text, tileCount = 96 }: WatermarkOverlayProps) {
  const tiles = useMemo(() => Array.from({ length: tileCount }, (_, i) => i), [tileCount]);
  return (
    <div className="watermark-overlay" aria-hidden="true" data-watermark-text={text}>
      <div className="watermark-grid">
        {tiles.map((i) => (
          <span key={i} className="watermark-text">
            {text}
          </span>
        ))}
      </div>
    </div>
  );
}
