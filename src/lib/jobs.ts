/**
 * 피씨라인 구인구직 게시판 데이터 · 포인트 요금 계산.
 *
 * ⚠️ 글 등록 포인트는 Supabase 연동 전 데모(localStorage)이며,
 *     정식 출시 시 public.board_posts(또는 별도 jobs 테이블) + public.point_ledger 로 이관한다.
 *     샘플 글은 화면 확인용 예시 데이터다.
 */
import type { JobKind, JobPayUnit, JobPost, JobRole } from '../types';
import { JOB_HIGHLIGHT_EXTRA, JOB_POST_COST, JOB_SEEK_POST_COST } from './constants';

export const JOBS_STORAGE_KEY = 'pcline:jobs:v1';

/** 구인구직 글 등록 비용 — 구인 3,000P · 구직 1,000P · 상단 강조 +2,000P */
export function jobPostCost(kind: JobKind, highlighted: boolean): number {
  const base = kind === '구인' ? JOB_POST_COST : JOB_SEEK_POST_COST;
  return base + (highlighted ? JOB_HIGHLIGHT_EXTRA : 0);
}

/** 화면 확인용 샘플 데이터 */
export const BASE_JOB_POSTS: JobPost[] = [
  {
    id: 'job_suwon_alba',
    kind: '구인',
    role: '알바',
    title: '수원 인계동 PC방 주말 알바 구합니다',
    region: '경기 수원시 인계동',
    pay: 12000,
    payUnit: '시급',
    schedule: '토·일 12:00~20:00 (8시간)',
    contactMethod: '쪽지 지원 · 면접 후 즉시 근무',
    description: '주말 낮 시간대 PC방 홀·카운터 알바 구해요. 초보 가능, 친절하게 알려 드려요.',
    author: '인계동 점주',
    time: '1시간 전',
    highlighted: true,
    sample: true,
    createdAt: '2026-12-28T12:00:00+09:00',
  },
  {
    id: 'job_gangnam_manager',
    kind: '구인',
    role: '매니저·점장',
    title: '강남 역삼동 PC방 오전 매니저(점장) 모십니다',
    region: '서울 강남구 역삼동',
    pay: 2800000,
    payUnit: '월급',
    schedule: '오전 8:00~오후 5:00 · 주 5일',
    contactMethod: '쪽지 문의 · 경력 간단히 남겨 주세요',
    description: '역삼동 대형 PC방 오전 매니저 구합니다. 3개월 이상 경력자 우대, 4대보험·식사 제공.',
    author: '역삼 PC방',
    time: '3시간 전',
    highlighted: false,
    sample: true,
    createdAt: '2026-12-28T10:00:00+09:00',
  },
  {
    id: 'job_yongin_seek',
    kind: '구직',
    role: '알바',
    title: '야간·주말 알바 자리 찾고 있어요 (용인·수지)',
    region: '경기 용인시 수지구',
    pay: 11000,
    payUnit: '시급',
    schedule: '평일 야간 / 주말 종일 가능',
    contactMethod: '쪽지로 연락 주세요',
    description: 'PC방 알바 경력 1년 있습니다. 수지·죽전·동천 근처 희망해요. 성실하게 오래 하겠습니다.',
    author: '알바구해요',
    time: '5시간 전',
    highlighted: false,
    sample: true,
    createdAt: '2026-12-28T08:00:00+09:00',
  },
  {
    id: 'job_busan_alba',
    kind: '구인',
    role: '알바',
    title: '부산 서면 PC방 평일 오후 알바',
    region: '부산 부산진구 서면',
    pay: 11500,
    payUnit: '시급',
    schedule: '월~금 15:00~21:00',
    contactMethod: '전화·문자 문의 (010-0000-0000) · 쪽지 가능',
    description: '서면 PC방 평일 오후 알바 구해요. 주 5일 근무 가능한 분 우대합니다.',
    author: '서면 PC',
    time: '어제',
    highlighted: false,
    sample: true,
    createdAt: '2026-12-27T15:00:00+09:00',
  },
  {
    id: 'job_seongnam_seek',
    kind: '구직',
    role: '매니저·점장',
    title: 'PC방 매니저 경력 3년, 수도권 구직 중',
    region: '경기 성남시 분당구',
    pay: 3000000,
    payUnit: '월급',
    schedule: '주 5일 · 시간대 협의 가능',
    contactMethod: '쪽지로 연락 주세요',
    description: '분당·판교·수내 PC방 매니저 3년 경력입니다. 운영·인사·시설 관리 가능합니다.',
    author: '매니저경력',
    time: '2일 전',
    highlighted: false,
    sample: true,
    createdAt: '2026-12-26T14:00:00+09:00',
  },
];

function getStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function normalizeJob(v: unknown): JobPost | null {
  if (typeof v !== 'object' || v === null) return null;
  const r = v as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.title !== 'string' || typeof r.region !== 'string') return null;
  const kind: JobKind = r.kind === '구직' ? '구직' : '구인';
  const role: JobRole = r.role === '매니저·점장' || r.role === '기타' ? r.role : '알바';
  const payUnit: JobPayUnit = r.payUnit === '월급' ? '월급' : '시급';
  return {
    id: r.id,
    kind,
    role,
    title: r.title,
    region: r.region,
    pay: typeof r.pay === 'number' && Number.isFinite(r.pay) ? r.pay : 0,
    payUnit,
    schedule: typeof r.schedule === 'string' ? r.schedule : '',
    contactMethod: typeof r.contactMethod === 'string' ? r.contactMethod : '쪽지 문의',
    description: typeof r.description === 'string' ? r.description : '',
    author: typeof r.author === 'string' && r.author.trim() ? r.author : '익명',
    time: typeof r.time === 'string' ? r.time : '방금 전',
    highlighted: Boolean(r.highlighted),
    sample: Boolean(r.sample),
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
  };
}

export function loadCustomJobs(): JobPost[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(JOBS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeJob).filter((j): j is JobPost => j !== null);
  } catch {
    return [];
  }
}

export function saveCustomJobs(list: JobPost[]): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(JOBS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function clearJobsData(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(JOBS_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** 상단 강조 글이 먼저, 그다음 최신순 */
export function sortJobs(list: JobPost[]): JobPost[] {
  return [...list].sort((a, b) => {
    if (a.highlighted !== b.highlighted) return a.highlighted ? -1 : 1;
    return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0);
  });
}

export function formatPay(pay: number, unit: JobPayUnit): string {
  return `${unit} ${pay.toLocaleString('ko-KR')}원`;
}
