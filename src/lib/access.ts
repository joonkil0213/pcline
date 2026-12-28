/**
 * 피씨라인 접근 상태 머신 (무료 30분 체험 · 구독 잠금)
 * ─────────────────────────────────────────────────────────────
 * 상태:
 *   guest         비회원 / 미체험 — 지도·검색·상세 잠금. 시·도별 합계만 노출
 *   trial_active  무료 체험 중 (30분 = 1,800초) — 구독자와 동일한 전체 열람 + 상단 카운트다운
 *   trial_expired 무료 체험 만료 — 다시 잠금. 같은 계정으로 재체험 불가(1계정 1회)
 *   subscribed    유료 구독 중 — 영구 열람, 타이머 없음
 *
 * ⚠️ 보안 안내 (정식 출시 전 필수)
 *   이 파일의 localStorage 저장은 'UX 미리보기' 전용이다. 사용자가 브라우저 저장소를 지우거나
 *   기기 시계를 바꾸면 우회할 수 있다. 정식 출시에서는 trial_started_at / trial_expires_at 을
 *   반드시 Supabase `profiles` 테이블에 서버 시간으로 저장하고(가입 DB 트리거에서 1회만 설정),
 *   RLS 정책 `now() < trial_expires_at OR sub_until > now()` 로 매장 데이터 조회를 강제해야 한다.
 *   자세한 SQL 은 src/lib/supabase.ts 및 README.md 참고.
 */
import type { AccessRecord, AccessStatus, Account } from '../types';

export const TRIAL_SECONDS = 30 * 60;
export const TRIAL_MS = TRIAL_SECONDS * 1000;

export const ACCESS_STORAGE_KEY = 'pcline:access:v1';
export const FAVORITES_STORAGE_KEY = 'pcline:favorites:v1';

export function emptyAccessRecord(): AccessRecord {
  return {
    account: null,
    trial_started_at: null,
    trial_expires_at: null,
    subscribed: false,
    planId: null,
    usedTrialEmails: [],
  };
}

function getStorage(): Storage | null {
  try {
    const s = window.localStorage;
    const probe = '__pcline_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

function isRecordObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function normalizeAccount(v: unknown): Account | null {
  if (!isRecordObject(v)) return null;
  if (typeof v.id !== 'string' || typeof v.email !== 'string' || typeof v.name !== 'string') return null;
  return {
    id: v.id,
    email: v.email,
    name: v.name,
    createdAt: typeof v.createdAt === 'string' ? v.createdAt : new Date().toISOString(),
    demo: Boolean(v.demo),
  };
}

export function loadAccessRecord(): AccessRecord {
  const storage = getStorage();
  if (!storage) return emptyAccessRecord();
  try {
    const raw = storage.getItem(ACCESS_STORAGE_KEY);
    if (!raw) return emptyAccessRecord();
    const parsed: unknown = JSON.parse(raw);
    if (!isRecordObject(parsed)) return emptyAccessRecord();
    const account = normalizeAccount(parsed.account);
    // 저장 키는 DB 스키마(profiles)와 동일한 snake_case: trial_started_at / trial_expires_at
    const rawStarted = typeof parsed.trial_started_at === 'string' ? parsed.trial_started_at : null;
    const rawExpires = typeof parsed.trial_expires_at === 'string' ? parsed.trial_expires_at : null;
    const trial_started_at = rawStarted && !Number.isNaN(Date.parse(rawStarted)) ? rawStarted : null;
    const trial_expires_at = rawExpires && !Number.isNaN(Date.parse(rawExpires)) ? rawExpires : null;
    const subscribed = Boolean(parsed.subscribed);
    const planId = typeof parsed.planId === 'string' ? (parsed.planId as AccessRecord['planId']) : null;
    const usedTrialEmails = Array.isArray(parsed.usedTrialEmails)
      ? parsed.usedTrialEmails.filter((e): e is string => typeof e === 'string')
      : [];
    return { account, trial_started_at, trial_expires_at, subscribed, planId, usedTrialEmails };
  } catch {
    return emptyAccessRecord();
  }
}

export function saveAccessRecord(record: AccessRecord): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(ACCESS_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // 저장 공간 부족·사파리 프라이빗 모드 등은 조용히 무시 (상태는 메모리에 유지)
  }
}

/** 현재 시각(nowMs) 기준으로 4가지 상태 중 하나를 계산한다. */
export function deriveStatus(record: AccessRecord, nowMs: number): AccessStatus {
  if (!record.account) return 'guest';
  if (record.subscribed) return 'subscribed';
  if (record.trial_expires_at) {
    const expires = Date.parse(record.trial_expires_at);
    if (!Number.isNaN(expires) && nowMs < expires) return 'trial_active';
  }
  return 'trial_expired';
}

export function getTrialRemainingMs(record: AccessRecord, nowMs: number): number {
  if (!record.trial_expires_at) return 0;
  const expires = Date.parse(record.trial_expires_at);
  if (Number.isNaN(expires)) return 0;
  return Math.max(0, expires - nowMs);
}

export function canViewStores(status: AccessStatus): boolean {
  return status === 'trial_active' || status === 'subscribed';
}

function randomId(prefix: string, nowMs: number): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${nowMs.toString(36)}-${rand}`;
}

function makeDemoAccount(nowMs: number): Account {
  const suffix = randomId('x', nowMs).slice(-8);
  return {
    id: randomId('demo', nowMs),
    email: `demo_${suffix}@pcline.demo`,
    name: '체험회원',
    createdAt: new Date(nowMs).toISOString(),
    demo: true,
  };
}

export interface SignupInput {
  email: string;
  name: string;
  demo?: boolean;
}

export type SignupResult = { ok: true; record: AccessRecord } | { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * 회원가입 + 무료 30분 체험 시작 (1계정 1회).
 * 같은 이메일로 이미 체험을 사용한 기록(usedTrialEmails)이 있으면 거절한다.
 */
export function signupWithTrial(record: AccessRecord, input: SignupInput, nowMs: number): SignupResult {
  const demo = Boolean(input.demo);
  let email: string;
  let name: string;

  if (demo) {
    const acc = makeDemoAccount(nowMs);
    email = acc.email;
    name = input.name.trim() || '체험회원';
  } else {
    email = input.email.trim().toLowerCase();
    name = input.name.trim();
    if (!EMAIL_RE.test(email)) return { ok: false, error: '올바른 이메일 주소를 입력해 주세요.' };
    if (!name) return { ok: false, error: '이름(닉네임)을 입력해 주세요.' };
    if (record.usedTrialEmails.map((e) => e.toLowerCase()).includes(email)) {
      return {
        ok: false,
        error: '이미 30분 무료 체험을 사용한 이메일이에요. 같은 계정으로는 다시 체험할 수 없어요. (1계정 1회)',
      };
    }
  }

  const account: Account = {
    id: randomId('user', nowMs),
    email,
    name,
    createdAt: new Date(nowMs).toISOString(),
    demo,
  };
  const next: AccessRecord = {
    account,
    trial_started_at: new Date(nowMs).toISOString(),
    trial_expires_at: new Date(nowMs + TRIAL_MS).toISOString(),
    subscribed: false,
    planId: null,
    usedTrialEmails: [...record.usedTrialEmails, email],
  };
  return { ok: true, record: next };
}

/** 데모 컨트롤: 새 데모 계정으로 체험 시작 (durationMs 만큼 남은 상태로 시작) */
export function beginDemoTrial(record: AccessRecord, nowMs: number, durationMs: number = TRIAL_MS): AccessRecord {
  const safeDuration = Math.max(1000, Math.min(TRIAL_MS, durationMs));
  const account = makeDemoAccount(nowMs);
  const startedAt = nowMs - (TRIAL_MS - safeDuration);
  return {
    ...record,
    account,
    trial_started_at: new Date(startedAt).toISOString(),
    trial_expires_at: new Date(nowMs + safeDuration).toISOString(),
    subscribed: false,
    planId: null,
    usedTrialEmails: [...record.usedTrialEmails, account.email],
  };
}

/** 데모 컨트롤: 구독자 모드로 전환 */
export function activateDemoSubscriber(record: AccessRecord, nowMs: number, planId: AccessRecord['planId'] = 'm12'): AccessRecord {
  const account = record.account ?? makeDemoAccount(nowMs);
  return {
    ...record,
    account,
    subscribed: true,
    planId,
  };
}

/** 데모 컨트롤: 비회원 잠금 상태로 전환 (사용 기록 usedTrialEmails 는 유지) */
export function clearToGuest(record: AccessRecord): AccessRecord {
  return {
    ...emptyAccessRecord(),
    usedTrialEmails: record.usedTrialEmails,
  };
}

/** 로컬 저장 데이터 전체 초기화 (접근 기록 + 찜/메모) */
export function resetAllLocalData(): AccessRecord {
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem(ACCESS_STORAGE_KEY);
      storage.removeItem(FAVORITES_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  return emptyAccessRecord();
}
