import type { BoardCategory, Category, ChangeType, ListingKind, Plan, PointPackage } from '../types';

export const APP_NAME = '피씨라인';
export const APP_NAME_EN = 'PC LINE';

export interface CategoryMeta {
  label: string;
  description: string;
  /** 지도 핀·도트 색 */
  color: string;
  /** 배지 배경 */
  soft: string;
  /** 배지 글자색 */
  text: string;
}

export const CATEGORY_META: Record<Category, CategoryMeta> = {
  general: {
    label: '일반',
    description: '총 게임기수 20석 이상인 일반 PC방',
    color: '#059669',
    soft: '#ECFDF5',
    text: '#047857',
  },
  small: {
    label: '소형',
    description: '총 게임기수 20석 미만 소형 매장',
    color: '#0284C7',
    soft: '#E0F2FE',
    text: '#0369A1',
  },
  adult_suspect: {
    label: '성인 의심',
    description: '매장명에 성인·포커·홀덤 등 키워드가 포함된 매장 (공공데이터 기반 분류)',
    color: '#D97706',
    soft: '#FEF3C7',
    text: '#B45309',
  },
};

/** 확정 요금제 (pcline/README.md 와 동일) */
export const PLANS: Plan[] = [
  {
    id: 'm1',
    months: 1,
    price: 99000,
    monthly: 99000,
    discountPct: 0,
    label: '지도 1개월',
    badge: null,
    featured: false,
    saving: 0,
    tagline: '가볍게 한 달만 시작',
  },
  {
    id: 'm3',
    months: 3,
    price: 267000,
    monthly: 89000,
    discountPct: 10,
    label: '지도 3개월',
    badge: '10% 할인',
    featured: false,
    saving: 30000,
    tagline: '분기 단위로 부담 없이',
  },
  {
    id: 'm6',
    months: 6,
    price: 462000,
    monthly: 77000,
    discountPct: 22,
    label: '지도 6개월',
    badge: '22% 할인',
    featured: false,
    saving: 132000,
    tagline: '반년 동안 넉넉하게',
  },
  {
    id: 'm12',
    months: 12,
    price: 780000,
    monthly: 65000,
    discountPct: 34,
    label: '지도 12개월',
    badge: '34% 할인 · BEST',
    featured: true,
    saving: 408000,
    tagline: '가장 저렴한 월 요금',
  },
];

export const PLAN_FEATURES = [
  '전국 PC방 18,647곳 지도 · 좌표 핀 18,069개',
  '시·도 / 시·군·구 · 분류 필터 · 즉시 검색',
  '매장 상세 정보 · 카카오맵 길찾기 · 로드뷰',
  '관심 매장 찜 · 매장별 메모',
];

export const TAB_LABELS: Record<string, string> = {
  map: '지도',
  market: '매매',
  jobs: '구인구직',
  board: '게시판',
  messages: '쪽지',
  account: '내정보',
};

/** 구인구직 글 등록 포인트 (데모 요금 — Supabase 연동 전) */
export const JOB_POST_COST = 3000; // 구인 글
/** 구직 글 등록 포인트 */
export const JOB_SEEK_POST_COST = 1000; // 구직 글
/** '상단 강조' 체크 시 추가 포인트 */
export const JOB_HIGHLIGHT_EXTRA = 2000;

/** 데모 포인트 기본 지급량 */
export const DEFAULT_POINTS = 5000;

/** 추천인 이벤트: 친구 초대 1명당 양쪽 모두 지도 +3일 무료 */
export const REFERRAL_BONUS_DAYS = 3;

/** 포인트 충전 패키지 — 1,000P 단위로 올림한 보너스 (데모 충전, 실결제 연동 전 테스트) */
export const POINT_PACKAGES: PointPackage[] = [
  { id: 'p10000', price: 10000, base: 10000, bonus: 1000, bonusPct: 10, total: 11000, badge: null },
  { id: 'p30000', price: 30000, base: 30000, bonus: 4000, bonusPct: 13, total: 34000, badge: '13% 보너스' },
  { id: 'p50000', price: 50000, base: 50000, bonus: 8000, bonusPct: 16, total: 58000, badge: '16% 보너스' },
  { id: 'p100000', price: 100000, base: 100000, bonus: 20000, bonusPct: 20, total: 120000, badge: 'BEST' },
];

/** 첫 번째 패키지(10,000원 → 11,000P) 충전량 — 기본 추천 */
export const DEMO_CHARGE_POINTS = POINT_PACKAGES[0].total;

/** 직거래 매매 구분 */
export const LISTING_KIND_LABEL: Record<ListingKind, string> = {
  general: '일반 PC방',
  adult: '성인 PC방',
  transfer: '양도',
};

/** 게시판 카테고리 */
export const BOARD_CATEGORIES: BoardCategory[] = ['자유', '창업·양도', '장비·부품', '광고/홍보'];

/** 변동 공지 유형 */
export const CHANGE_TYPE_LABEL: Record<ChangeType, string> = {
  new: '신규 허가',
  renamed: '상호 변경',
  closed: '폐업',
};

/** 내정보 · 이용권 혜택 체크리스트 (구 피씨라인 미니앱 이관) */
export const ACCOUNT_BENEFITS = [
  '전국 PC방 위치 정보 (18,647곳 · 좌표 핀 18,069개)',
  '매장 상세 정보 (PC대수, 면적, 인허가일 등)',
  '관심 매장 등록 & 매장별 메모',
  '내비게이션 연동 (카카오맵 길찾기 · 로드뷰)',
  '지역별 권리금·월세 시세 비교 & 신규 허가·상호변경 변동 공지',
];
