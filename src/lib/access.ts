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
 *
 *   [추천인 이벤트 — 정식 출시 시 서버 검증 필수]
 *   referralCode(내 코드) · referredBy(입력한 코드, 1회만) · referralCount(초대 완료 수) ·
 *   bonusMapUntil(+3일 지도 이용 만료 시각)을 localStorage 에 저장한다.
 *   실서비스에서는 가입 RPC/트리거에서 추천인 코드 존재 여부·본인 코드 금지·1인 1회·이미 가입한
 *   계정의 재입력 차단을 서버에서 검증하고, 추천인·피추천인 양쪽의 bonus_until 을 +3일 연장해야
 *   한다. (profiles.referral_code unique, referrals(referrer_id, referee_id unique) 테이블 권장)
 */
import type { AccessRecord, AccessStatus, Account } from '../types';
import { REFERRAL_BONUS_DAYS } from './constants';

export const TRIAL_SECONDS = 30 * 60;
export const TRIAL_MS = TRIAL_SECONDS * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const REFERRAL_BONUS_MS = REFERRAL_BONUS_DAYS * DAY_MS;
export const REFERRAL_CODE_RE = /^PCL-[A-Z0-9]{4}$/;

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
    referralCode: null,
    referredBy: null,
    referralCount: 0,
    bonusMapUntil: null,
  };
}

/** 계정 id 로부터 결정적인 추천인 코드(PCL-XXXX)를 만든다. 서버에서는 profiles.referral_code 로 저장. */
export function referralCodeFor(accountId: string): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let h = 2166136261;
  for (let i = 0; i < accountId.length; i += 1) {
    h ^= accountId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let x = h >>> 0;
  let out = '';
  for (let i = 0; i < 4; i += 1) {
    out += alphabet[x % alphabet.length];
    x = Math.floor(x / alphabet.length);
  }
  return `PCL-${out}`;
}

export function isValidReferralCode(code: string): boolean {
  return REFERRAL_CODE_RE.test(code.trim().toUpperCase());
}

/** 추천인 혜택(지도 +3일) 남은 시간(ms) */
export function getBonusRemainingMs(record: AccessRecord, nowMs: number): number {
  if (!record.account || !record.bonusMapUntil) return 0;
  const until = Date.parse(record.bonusMapUntil);
  if (Number.isNaN(until)) return 0;
  return Math.max(0, until - nowMs);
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
    const rawReferralCode = typeof parsed.referralCode === 'string' && parsed.referralCode.trim() ? parsed.referralCode.trim() : null;
    const referralCode = rawReferralCode ?? (account ? referralCodeFor(account.id) : null);
    const referredBy =
      typeof parsed.referredBy === 'string' && REFERRAL_CODE_RE.test(parsed.referredBy.trim().toUpperCase())
        ? parsed.referredBy.trim().toUpperCase()
        : null;
    const referralCount =
      typeof parsed.referralCount === 'number' && Number.isFinite(parsed.referralCount) && parsed.referralCount > 0
        ? Math.floor(parsed.referralCount)
        : 0;
    const rawBonus = typeof parsed.bonusMapUntil === 'string' ? parsed.bonusMapUntil : null;
    const bonusMapUntil = rawBonus && !Number.isNaN(Date.parse(rawBonus)) ? rawBonus : null;
    return {
      account,
      trial_started_at,
      trial_expires_at,
      subscribed,
      planId,
      usedTrialEmails,
      referralCode,
      referredBy,
      referralCount,
      bonusMapUntil,
    };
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
  // 추천인 혜택(지도 +3일) 기간이 남아 있으면 무료 체험과 동일하게 전체 열람 가능
  if (record.bonusMapUntil) {
    const bonusUntil = Date.parse(record.bonusMapUntil);
    if (!Number.isNaN(bonusUntil) && nowMs < bonusUntil) return 'trial_active';
  }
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
  /** 선택: 친구의 추천인 코드 (PCL-XXXX). 입력 시 나와 친구 모두 지도 +3일 */
  referralCode?: string;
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
  let referredBy: string | null = null;

  if (!demo) {
    const rawCode = (input.referralCode ?? '').trim().toUpperCase();
    if (rawCode) {
      if (!REFERRAL_CODE_RE.test(rawCode)) {
        return { ok: false, error: '추천인 코드는 PCL-XXXX 형식이에요. (예: PCL-AB12)' };
      }
      referredBy = rawCode;
    }
  }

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
  const referralCode = referralCodeFor(account.id);
  // 데모 환경에서도 본인 추천인 코드는 사용할 수 없다 (실서비스에서는 서버 RPC 에서 검증)
  if (referredBy && referredBy === referralCode) {
    return { ok: false, error: '본인 추천인 코드는 입력할 수 없어요.' };
  }
  const next: AccessRecord = {
    account,
    trial_started_at: new Date(nowMs).toISOString(),
    trial_expires_at: new Date(nowMs + TRIAL_MS).toISOString(),
    subscribed: false,
    planId: null,
    usedTrialEmails: [...record.usedTrialEmails, email],
    referralCode,
    referredBy,
    referralCount: 0,
    bonusMapUntil: referredBy ? new Date(nowMs + REFERRAL_BONUS_MS).toISOString() : null,
  };
  return { ok: true, record: next };
}

/**
 * 데모: 내 추천인 코드로 친구 1명이 가입한 것처럼 시뮬레이션한다.
 * 초대 완료 수 +1, 남은 추천인 혜택 기간(또는 지금)부터 +3일 연장.
 */
export function simulateReferralInvite(record: AccessRecord, nowMs: number): AccessRecord {
  if (!record.account) return record;
  const currentUntil = record.bonusMapUntil ? Date.parse(record.bonusMapUntil) : 0;
  const base = Math.max(nowMs, Number.isNaN(currentUntil) ? 0 : currentUntil);
  return {
    ...record,
    referralCode: record.referralCode ?? referralCodeFor(record.account.id),
    referralCount: record.referralCount + 1,
    bonusMapUntil: new Date(base + REFERRAL_BONUS_MS).toISOString(),
  };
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
    referralCode: referralCodeFor(account.id),
    referredBy: null,
    referralCount: 0,
    bonusMapUntil: null,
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
    referralCode: record.referralCode ?? referralCodeFor(account.id),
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
