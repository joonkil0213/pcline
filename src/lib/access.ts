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
 *   referralCode(내 코드) · referredBy(입력한 코드, 1회만) · referralCount(초대 완료 수)를
 *   localStorage 에 저장한다. 추천인 보상(양쪽 5,000P)은 포인트 잔액·내역(lib/points.ts)에 기록한다.
 *   실서비스에서는 가입 RPC/트리거에서 추천인 코드 존재 여부·본인 코드 금지·1인 1회·이미 가입한
 *   계정의 재입력 차단을 서버에서 검증하고, 추천인·피추천인 양쪽에 5,000P 를 지급해야 한다.
 *   (profiles.referral_code unique, referrals(referrer_id, referee_id unique) 테이블 권장)
 */
import type { AccessRecord, AccessStatus, Account, StoredAccount } from '../types';

export const TRIAL_SECONDS = 30 * 60;
export const TRIAL_MS = TRIAL_SECONDS * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const REFERRAL_CODE_RE = /^PCL-[A-Z0-9]{4}$/;

export const ACCESS_STORAGE_KEY = 'pcline:access:v1';
export const ACCOUNTS_STORAGE_KEY = 'pcline:accounts:v1';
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
    return parseAccessRecord(JSON.parse(raw));
  } catch {
    return emptyAccessRecord();
  }
}

/** 저장된 JSON 을 AccessRecord 로 검증·정규화한다 (loadAccessRecord · 계정 스냅샷 공용). */
function parseAccessRecord(parsed: unknown): AccessRecord {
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
  };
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
  /** 선택: 친구의 추천인 코드 (PCL-XXXX). 입력 시 나와 친구 모두 5,000P 지급 */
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
  };
  return { ok: true, record: next };
}

/**
 * 내 추천인 코드로 친구 1명이 가입한 것처럼 시뮬레이션한다.
 * 초대 완료 수 +1 (포인트 +5,000P 는 App 에서 포인트 잔액·내역에 기록).
 */
export function simulateReferralInvite(record: AccessRecord): AccessRecord {
  if (!record.account) return record;
  return {
    ...record,
    referralCode: record.referralCode ?? referralCodeFor(record.account.id),
    referralCount: record.referralCount + 1,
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

// ───────────────────────── 가입 계정 저장소 (로그인 · 로그아웃) ─────────────────────────
// pcline:accounts:v1 = 배열, 각 항목은 정규화된 이메일(email)로 구분한다.
// 비밀번호는 평문으로 저장하지 않고 계정별 salt 를 섞은 단방향 해시만 남긴다.
// (UX 미리보기용 — 정식 출시에서는 Supabase Auth 가 서버에서 인증한다.)

export const LOGIN_FAILED_ERROR = '가입된 이메일이 없거나 비밀번호가 맞지 않습니다.';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** 53비트 해시 2개를 이어 붙인 간단한 salted 해시 (동기 · 외부 의존성 없음) */
function cyrb53(text: string, seed: number): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
}

export function hashPassword(password: string, salt: string): string {
  return `h1-${cyrb53(`${salt}:${password}`, 0x9e3779b9)}${cyrb53(`${password}:${salt}:pcline`, 0x85ebca6b)}`;
}

function makeSalt(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(8);
    crypto.getRandomValues(buf);
    return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

function normalizeStoredAccount(v: unknown): StoredAccount | null {
  if (!isRecordObject(v)) return null;
  if (typeof v.email !== 'string' || typeof v.passwordHash !== 'string' || typeof v.passwordSalt !== 'string') return null;
  const email = normalizeEmail(v.email);
  if (!email || !v.passwordHash || !v.passwordSalt) return null;
  const record = parseAccessRecord(v.record);
  const account = record.account;
  return {
    email,
    name: typeof v.name === 'string' && v.name.trim() ? v.name.trim() : (account?.name ?? '회원'),
    passwordHash: v.passwordHash,
    passwordSalt: v.passwordSalt,
    accountId: typeof v.accountId === 'string' && v.accountId ? v.accountId : (account?.id ?? ''),
    createdAt:
      typeof v.createdAt === 'string' && v.createdAt ? v.createdAt : (account?.createdAt ?? new Date().toISOString()),
    demo: Boolean(v.demo),
    record,
    updatedAt: typeof v.updatedAt === 'string' && v.updatedAt ? v.updatedAt : new Date().toISOString(),
  };
}

export function loadAccounts(): StoredAccount[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const list: StoredAccount[] = [];
    for (const item of parsed) {
      const entry = normalizeStoredAccount(item);
      if (entry) list.push(entry);
    }
    return list;
  } catch {
    return [];
  }
}

export function saveAccounts(accounts: StoredAccount[]): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // 저장 공간 부족 등은 조용히 무시 (상태는 메모리에 유지)
  }
}

export function findStoredAccount(email: string, accounts: StoredAccount[] = loadAccounts()): StoredAccount | null {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  return accounts.find((a) => a.email === normalized) ?? null;
}

export interface RegisterAccountInput {
  email: string;
  name: string;
  password: string;
  record: AccessRecord;
}

/** 회원가입한 계정을 pcline:accounts:v1 에 저장한다 (비밀번호는 salted 해시만). */
export function registerStoredAccount(
  input: RegisterAccountInput,
  accounts: StoredAccount[] = loadAccounts(),
): StoredAccount {
  const email = normalizeEmail(input.email);
  const existing = accounts.find((a) => a.email === email);
  const salt = existing?.passwordSalt ?? makeSalt();
  const account = input.record.account;
  const entry: StoredAccount = {
    email,
    name: input.name.trim() || existing?.name || account?.name || '회원',
    passwordHash: hashPassword(input.password, salt),
    passwordSalt: salt,
    accountId: account?.id ?? existing?.accountId ?? '',
    createdAt: account?.createdAt ?? existing?.createdAt ?? new Date().toISOString(),
    demo: false,
    record: input.record,
    updatedAt: new Date().toISOString(),
  };
  const next = existing ? accounts.map((a) => (a.email === email ? entry : a)) : [...accounts, entry];
  saveAccounts(next);
  return entry;
}

/** 로그인된 계정의 최신 접근 기록(체험·구독·추천인 등)을 저장된 계정에 반영한다. */
export function syncStoredAccount(record: AccessRecord): void {
  const account = record.account;
  if (!account || account.demo) return;
  const email = normalizeEmail(account.email);
  const accounts = loadAccounts();
  const index = accounts.findIndex((a) => a.email === email);
  if (index < 0) return;
  const next = accounts.slice();
  next[index] = {
    ...accounts[index],
    name: account.name,
    accountId: account.id,
    record,
    updatedAt: new Date().toISOString(),
  };
  saveAccounts(next);
}

export interface LoginInput {
  email: string;
  password: string;
}

export type LoginResult = { ok: true; record: AccessRecord } | { ok: false; error: string };

/**
 * 저장된 계정으로 로그인 — 마지막 접근 기록(체험 중/종료/구독 · 추천인 코드 · 초대 수)을 그대로 복원한다.
 * 이메일이 없거나 비밀번호가 다르면 같은 안내 문구를 돌려준다.
 */
export function loginWithSavedAccount(
  current: AccessRecord,
  input: LoginInput,
  accounts: StoredAccount[] = loadAccounts(),
): LoginResult {
  const email = normalizeEmail(input.email);
  if (!email) return { ok: false, error: '이메일을 입력해 주세요.' };
  if (!input.password) return { ok: false, error: '비밀번호를 입력해 주세요.' };

  const entry = accounts.find((a) => a.email === email);
  if (!entry || hashPassword(input.password, entry.passwordSalt) !== entry.passwordHash) {
    return { ok: false, error: LOGIN_FAILED_ERROR };
  }

  const saved = parseAccessRecord(entry.record);
  const account: Account =
    saved.account && normalizeEmail(saved.account.email) === email
      ? { ...saved.account, email }
      : {
          id: entry.accountId || randomId('user', Date.now()),
          email,
          name: entry.name,
          createdAt: entry.createdAt,
          demo: false,
        };
  const usedTrialEmails = Array.from(
    new Set([
      ...current.usedTrialEmails.map((e) => e.toLowerCase()),
      ...saved.usedTrialEmails.map((e) => e.toLowerCase()),
      email,
    ]),
  );
  return {
    ok: true,
    record: {
      ...saved,
      account,
      usedTrialEmails,
      referralCode: saved.referralCode ?? referralCodeFor(account.id),
    },
  };
}

/** 로그아웃 — 현재 세션만 비회원으로 되돌린다 (저장된 계정·체험 이메일 기록은 유지). */
export function logoutToGuest(record: AccessRecord): AccessRecord {
  return clearToGuest(record);
}

/** 로컬 저장 데이터 전체 초기화 (접근 기록 + 찜/메모 + 가입 계정) */
export function resetAllLocalData(): AccessRecord {
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem(ACCESS_STORAGE_KEY);
      storage.removeItem(FAVORITES_STORAGE_KEY);
      storage.removeItem(ACCOUNTS_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  return emptyAccessRecord();
}
