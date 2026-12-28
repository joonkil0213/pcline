import type { Category, Plan } from '../types';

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
  regions: '목록',
  favorites: '관심매장',
  plans: '이용권',
};
