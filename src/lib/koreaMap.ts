/**
 * 미리보기(SVG) 지도용 좌표 변환 유틸.
 * 프로젝션은 scripts/build_korea_outline.py 와 동일해야 한다:
 *   x = (lng - 124.0) * 125
 *   y = (39.0 - lat)  * 155
 */
export const OUTLINE_W = 1000;
export const OUTLINE_H = 960;
export const LNG0 = 124.0;
export const LAT0 = 39.0;
export const KX = 125.0;
export const KY = 155.0;

export function project(lng: number, lat: number): [number, number] {
  return [(lng - LNG0) * KX, (LAT0 - lat) * KY];
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 사각형을 컨테이너 가로세로 비율(aspect = w/h)에 맞게 중심을 유지하며 확장 */
export function fitRectToAspect(base: Rect, aspect: number): Rect {
  let { x, y, w, h } = base;
  if (w / h > aspect) {
    const nh = w / aspect;
    y -= (nh - h) / 2;
    h = nh;
  } else {
    const nw = h * aspect;
    x -= (nw - w) / 2;
    w = nw;
  }
  return { x, y, w, h };
}

export interface BubblePoint {
  x: number;
  y: number;
  r: number;
}

/**
 * 버블/칩이 서로 겹치지 않도록 조금씩 밀어내는 결정적 충돌 완화.
 * (서울·경기·인천처럼 가까운 시·도나 밀집 시군구 버블 라벨이 겹치는 것을 방지)
 */
export function relaxOverlaps(points: BubblePoint[], width: number, height: number, iterations = 90, gap = 4): BubblePoint[] {
  const pts = points.map((p) => ({ ...p }));
  if (pts.length < 2) return pts;
  for (let iter = 0; iter < iterations; iter++) {
    let moved = false;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i];
        const b = pts[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dist = Math.hypot(dx, dy);
        const minDist = a.r + b.r + gap;
        if (dist < minDist) {
          if (dist < 0.0001) {
            dx = 1;
            dy = 1;
            dist = Math.SQRT2;
          }
          const push = ((minDist - dist) / 2) * 0.55;
          const ux = dx / dist;
          const uy = dy / dist;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
          moved = true;
        }
      }
    }
    for (const p of pts) {
      p.x = Math.min(width - p.r - 2, Math.max(p.r + 2, p.x));
      p.y = Math.min(height - p.r - 2, Math.max(p.r + 2, p.y));
    }
    if (!moved) break;
  }
  return pts;
}
