/**
 * 피씨라인 캡처·무단 유출 방지 유틸리티
 * ─────────────────────────────────────────────────────────────
 * 웹 브라우저에서 할 수 있는 범위의 실전 방어 세트:
 *   1) 동적 반투명 워터마크 문구 (로그인/체험 회원은 식별자 · 날짜시각, 비회원은 PCLINE · 무단 복제 금지)
 *   2) 복사 · 우클릭 · 드래그 차단 (단, input/textarea/contenteditable 은 정상 입력·복사 예외)
 *   3) 인쇄 · PDF 저장 · 개발자도구 · 스크린샷 단축키 차단
 *   4) 탭 이탈(visibilitychange · blur) 시 유료 화면 블러 가림
 *
 * ⚠️ 한계: OS 레벨 스크린샷(외부 카메라 · OS 캡처 도구 · 일부 모바일 기기)은 웹에서 100% 원천 차단할 수 없다.
 *    네이티브 앱(Android FLAG_SECURE / iOS isSecure)으로 전환할 때 완전 차단이 가능하다.
 */
import type { Account } from '../types';

export const WATERMARK_GUEST_TEXT = 'PCLINE · 무단 복제 금지';
export const PRINT_NOTICE_TITLE = '인쇄 및 PDF 저장이 제한된 서비스입니다.';
export const PRINT_NOTICE_DESC = '피씨라인의 지도·매장·매물 데이터는 무단 복제 및 유출이 금지된 유료 콘텐츠입니다.';

/** 입력·작성 중인 요소(검색창 · 글쓰기 · 로그인 입력창 · 상세 메모)인지 — 이 요소들만 복사·우클릭 예외 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as HTMLElement;
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA') return true;
  if (el.isContentEditable === true) return true;
  if (typeof el.closest === 'function') {
    const editable = el.closest('input, textarea, [contenteditable="true"]');
    if (editable) return true;
  }
  return false;
}

export interface ShortcutLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
}

/**
 * 차단할 단축키:
 *   PrintScreen, F12, Ctrl/Cmd+P(인쇄), Ctrl/Cmd+S(저장 · Shift 포함), Ctrl/Cmd+Shift+I/J/C(개발자도구),
 *   Ctrl/Cmd+U(페이지 소스 보기)
 */
export function isBlockedShortcut(e: ShortcutLike): boolean {
  const key = e.key;
  const lower = key.length === 1 ? key.toLowerCase() : key;
  const mod = Boolean(e.ctrlKey || e.metaKey);
  if (key === 'PrintScreen' || key === 'F12') return true;
  if (!mod) return false;
  if (lower === 'p' || lower === 's' || lower === 'u') return true;
  if (e.shiftKey && (lower === 'i' || lower === 'j' || lower === 'c')) return true;
  return false;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** 'YYYY-MM-DD HH:mm' (사용자 기기 로컬 시각) */
export function formatWatermarkTimestamp(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** 이메일 마스킹: guitae@example.com → gu***@ex***.com */
export function maskEmail(email: string): string {
  const trimmed = email.trim();
  const at = trimmed.indexOf('@');
  if (at <= 0) return maskWord(trimmed);
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  const localHead = local.slice(0, Math.min(2, local.length));
  const dot = domain.indexOf('.');
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : '';
  const hostHead = host.slice(0, Math.min(2, host.length));
  return `${localHead}***@${hostHead}***${tld}`;
}

/** 전화번호 마스킹: 010-1234-5678 → 010-****-5678 */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '****';
  const head = digits.length >= 10 ? digits.slice(0, 3) : digits.slice(0, 2);
  return `${head}-****-${digits.slice(-4)}`;
}

function maskWord(word: string): string {
  if (!word) return '****';
  return `${word.slice(0, Math.min(2, word.length))}***`;
}

export function shortAccountId(id: string): string {
  const trimmed = id.trim();
  if (trimmed.length <= 16) return trimmed;
  return `${trimmed.slice(0, 16)}…`;
}

/**
 * 워터마크 문구.
 *   - 회원(로그인 · 체험 · 구독): `식별자 · 계정 ID · YYYY-MM-DD HH:mm`
 *     (피씨라인은 전화번호를 수집하지 않으므로, 전화번호가 있으면 마스킹 전화번호를, 없으면 마스킹 이메일을 식별자로 쓴다)
 *   - 비회원: `PCLINE · 무단 복제 금지`
 */
export function buildWatermarkText(account: Account | null, now: Date, phone?: string | null): string {
  if (!account) return WATERMARK_GUEST_TEXT;
  const identifier = phone && phone.trim() ? maskPhone(phone) : maskEmail(account.email);
  return `${identifier} · ${shortAccountId(account.id)} · ${formatWatermarkTimestamp(now)}`;
}
