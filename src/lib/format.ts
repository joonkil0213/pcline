const numberFormatter = new Intl.NumberFormat('ko-KR');

export function formatNumber(n: number): string {
  return numberFormatter.format(n);
}

export function formatWon(n: number): string {
  return `₩${numberFormatter.format(n)}`;
}

/** 남은 시간(ms)을 MM:SS 로 표시. 0.3초 남았을 때 00:01 로 보이도록 올림한다. */
export function formatMMSS(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** 남은 시간(ms)을 HH:MM:SS 로 표시 (24시간 이상도 시간으로 이어서 표시. 예: 3일 = 72:00:00) */
export function formatHMS(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** 공공데이터 전화번호(숫자 문자열)를 보기 좋게 정리한다. (형식이 애매하면 원본 유지) */
export function formatPhone(raw: string | null | undefined): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return raw;
  if (digits.length === 8) {
    // 앞자리 0/02 가 빠진 서울 번호 형태 (예: 22164372 -> 02-2216-4372)
    return `02-${digits.slice(0, 4)}-${digits.slice(4)}`;
  }
  if (digits.startsWith('02')) {
    const rest = digits.slice(2);
    if (rest.length === 7) return `02-${rest.slice(0, 3)}-${rest.slice(3)}`;
    if (rest.length === 8) return `02-${rest.slice(0, 4)}-${rest.slice(4)}`;
    if (rest.length === 6) return `02-${rest.slice(0, 2)}-${rest.slice(2, 4)}-${rest.slice(4)}`;
    return raw;
  }
  if (digits.length === 10) return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  if (digits.length === 11) return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
  return digits;
}

/** '2008-07-30' -> '2008.07.30' */
export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  return dateStr.slice(0, 10).replace(/-/g, '.');
}

/** ISO 타임스탬프 -> '12월 28일 오후 2:43' */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('ko-KR', {
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(d);
  } catch {
    return d.toLocaleString();
  }
}

/** '2026-12-27 22:34:20' -> '2026.12.27' */
export function formatDataUpdatedAt(value: string | null | undefined): string {
  if (!value) return '';
  return value.slice(0, 10).replace(/-/g, '.');
}

/** 검색 비교용: 소문자 + 공백 제거 */
export function normalizeSearch(s: string): string {
  return s.toLowerCase().replace(/\s+/g, '');
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function areaToPyeong(areaM2: number): number {
  return Math.round(areaM2 / 3.305785);
}
