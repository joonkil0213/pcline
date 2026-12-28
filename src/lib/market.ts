/**
 * 피씨라인 직거래 매매 · 게시판 · 쪽지 로컬 저장소.
 *
 * 지금은 Supabase 연동 전이라 모두 브라우저 localStorage 에만 저장한다.
 * 정식 출시 시 pcline/supabase/schema.sql 의
 *   public.listings (target: 'listing') / public.favorites (target_type='listing')
 *   public.board_posts / public.messages
 * 테이블로 그대로 옮길 수 있게 필드 이름을 맞춰 두었다.
 */
import type { BoardPost, ChatMessage, Conversation, Listing } from '../types';

export const LISTINGS_STORAGE_KEY = 'pcline:listings:v1';
export const LISTING_FAVORITES_STORAGE_KEY = 'pcline:listing-favorites:v1';
export const BOARD_POSTS_STORAGE_KEY = 'pcline:board-posts:v1';
export const CONVERSATIONS_STORAGE_KEY = 'pcline:messages:v1';

export const MARKET_STORAGE_KEYS = [
  LISTINGS_STORAGE_KEY,
  LISTING_FAVORITES_STORAGE_KEY,
  BOARD_POSTS_STORAGE_KEY,
  CONVERSATIONS_STORAGE_KEY,
] as const;

/** 구 피씨라인 미니앱(pc-bang-market)에서 이관한 예시 매물 + 구분/급매 샘플 */
export const BASE_LISTINGS: Listing[] = [
  {
    id: 'yangju_p',
    region: '경기',
    area: '경기 양주시 덕계동',
    title: '양주 덕계동 성인PC 팝니다 (예시)',
    premium: 1600,
    rent: 80,
    deposit: 1000,
    pcCount: 20,
    pyeong: 15,
    floor: '2층',
    kind: 'adult',
    urgent: false,
    description: '덕계역 도보 5분, 성인 PC방 15평 · 2층. 권리금·시설 협의 가능해요. (프로토타입 예시 매물)',
    lat: 37.302845,
    lng: 126.866533,
    source: '직접',
    pinned: true,
    showPhone: true,
    phone: '010-0000-0000',
    time: '12/1',
    views: 539,
    createdAt: '2026-12-01T09:00:00+09:00',
  },
  {
    id: 'suwon_inge',
    region: '경기',
    area: '경기 수원시 인계동',
    title: '수원 인계동 1층 깔끔 매장 (급매)',
    premium: 1200,
    rent: 90,
    deposit: 1000,
    pcCount: 22,
    pyeong: 22,
    floor: '1층',
    kind: 'general',
    urgent: true,
    description: '수원 인계동 1층 22평 · PC 22대. 사정상 급하게 처분해요. 시설 상태 깔끔합니다.',
    lat: 37.263574,
    lng: 127.028637,
    source: '직접',
    pinned: false,
    showPhone: true,
    phone: '010-0000-0000',
    time: '오늘',
    views: 31,
    createdAt: '2026-12-28T10:00:00+09:00',
  },
  {
    id: 'osan',
    region: '경기',
    area: '경기 오산시 궐동',
    title: '오산 궐동 성인피시방 팝니다',
    premium: 1400,
    rent: 115,
    deposit: 2000,
    pcCount: 8,
    pyeong: 13,
    floor: '1층',
    kind: 'adult',
    urgent: false,
    description: '오산 궐동 1층 약 13평 · PC 8대. 유동인구 많고 즉시 영업 가능해요.',
    lat: 37.162191,
    lng: 127.051082,
    source: '외부',
    pinned: false,
    showPhone: true,
    phone: '010-0000-0000',
    time: '25분 전',
    views: 12,
    createdAt: '2026-12-28T09:30:00+09:00',
  },
  {
    id: 'yeoju',
    region: '경기',
    area: '경기 여주시 하동',
    title: '여주 하동 성인PC 양도',
    premium: 1500,
    rent: 60,
    deposit: 500,
    pcCount: 6,
    pyeong: 14,
    floor: '1층',
    kind: 'transfer',
    urgent: false,
    description: '여주 하동 1층 14평 · PC 6대. 기존 시설 그대로 양도해요. 쪽지로 문의해 주세요.',
    lat: 37.299937,
    lng: 127.626316,
    source: '외부',
    pinned: false,
    showPhone: false,
    phone: null,
    time: '1시간 전',
    views: 18,
    createdAt: '2026-12-28T08:30:00+09:00',
  },
  {
    id: 'yangsan',
    region: '경남',
    area: '경남 양산시 평산동',
    title: '양산 평산동 신규 PC',
    premium: 1950,
    rent: 75,
    deposit: 1000,
    pcCount: 24,
    pyeong: 24,
    floor: '1층',
    kind: 'general',
    urgent: false,
    description: '양산 평산동 24평 · PC 24대. 신규 오픈 매장이에요.',
    lat: 35.381562,
    lng: 129.146975,
    source: '외부',
    pinned: false,
    showPhone: true,
    phone: '010-0000-0000',
    time: '어제',
    views: 9,
    createdAt: '2026-12-27T18:00:00+09:00',
  },
];

/** 구 피씨라인 미니앱 게시판 글을 새 카테고리(자유/창업·양도/장비·부품/광고/홍보)로 이관 */
export const BASE_BOARD_POSTS: BoardPost[] = [
  {
    id: 'post_incheon',
    category: '자유',
    title: '요즘 인천지역 매물이 쏟아지는 이유가 뭘까요?',
    body: '최근 인천 쪽 매물이 갑자기 늘었는데 다들 어떻게 보고 계세요? 급매인지 시세가 내려가는 건지 궁금하네요.',
    author: '예비사장님',
    time: '3시간 전',
    views: 14,
    isAd: false,
    createdAt: '2026-12-28T11:00:00+09:00',
  },
  {
    id: 'post_seongnam',
    category: '창업·양도',
    title: '경기도 성남 전지역 매물 구합니다.',
    body: '성남 일대 PC방 매물 정보 있으면 공유 부탁드려요. 권리금 1,500~2,000만 원대, 20평 이상 찾고 있습니다.',
    author: '창업준비',
    time: '8시간 전',
    views: 21,
    isAd: false,
    createdAt: '2026-12-28T06:00:00+09:00',
  },
  {
    id: 'post_parts',
    category: '장비·부품',
    title: '중고 PC 본체 10대 일괄 처분합니다',
    body: 'RTX 3060 · 32인치 모니터 포함, 일괄 우선이에요. 상태 좋습니다. 가격은 쪽지로 문의해 주세요.',
    author: '점주A',
    time: '1일 전',
    views: 36,
    isAd: false,
    createdAt: '2026-12-27T10:00:00+09:00',
  },
  {
    id: 'post_ad_interior',
    category: '광고/홍보',
    title: 'PC방 인테리어·창업·허가 한 번에 상담 (광고 슬롯 예시)',
    body: 'PC방 창업·인테리어·허가 절차를 한 번에 상담해 드려요. (광고 슬롯 예시)',
    author: '업체광고',
    time: '고정',
    views: 128,
    isAd: true,
    createdAt: '2026-12-26T10:00:00+09:00',
  },
];

function defaultConversations(): Conversation[] {
  return [
    {
      id: 'thread_osan',
      listingId: 'osan',
      listingTitle: '오산 궐동 성인피시방 팝니다',
      peerName: '판매자',
      messages: [
        {
          id: 'seed_osan_1',
          fromMe: false,
          text: '안녕하세요! 권리금·시설 관련해서 편하게 쪽지 주세요.',
          at: '2026-12-28T09:31:00+09:00',
        },
      ],
      updatedAt: '2026-12-28T09:31:00+09:00',
    },
  ];
}

function getStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readJson<T>(key: string): T | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (raw === null) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // 저장 실패는 조용히 무시 (사파리 프라이빗 모드 등)
  }
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function normalizeListing(v: unknown): Listing | null {
  if (!isObj(v)) return null;
  if (typeof v.id !== 'string' || typeof v.title !== 'string' || typeof v.area !== 'string') return null;
  const kind = v.kind === 'adult' || v.kind === 'transfer' || v.kind === 'general' ? v.kind : 'general';
  return {
    id: v.id,
    region: typeof v.region === 'string' ? v.region : '',
    area: v.area,
    title: v.title,
    premium: typeof v.premium === 'number' ? v.premium : 0,
    rent: typeof v.rent === 'number' ? v.rent : 0,
    deposit: typeof v.deposit === 'number' ? v.deposit : 0,
    pcCount: typeof v.pcCount === 'number' ? v.pcCount : null,
    pyeong: typeof v.pyeong === 'number' ? v.pyeong : null,
    floor: typeof v.floor === 'string' ? v.floor : null,
    kind,
    urgent: Boolean(v.urgent),
    description: typeof v.description === 'string' ? v.description : '',
    lat: typeof v.lat === 'number' ? v.lat : null,
    lng: typeof v.lng === 'number' ? v.lng : null,
    source: v.source === '외부' ? '외부' : '직접',
    pinned: Boolean(v.pinned),
    showPhone: Boolean(v.showPhone),
    phone: typeof v.phone === 'string' && v.phone.trim() ? v.phone : null,
    time: typeof v.time === 'string' ? v.time : '방금 전',
    views: typeof v.views === 'number' ? v.views : 1,
    createdAt: typeof v.createdAt === 'string' ? v.createdAt : new Date().toISOString(),
  };
}

export function loadCustomListings(): Listing[] {
  const raw = readJson<unknown>(LISTINGS_STORAGE_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizeListing).filter((x): x is Listing => x !== null);
}

export function saveCustomListings(list: Listing[]): void {
  writeJson(LISTINGS_STORAGE_KEY, list);
}

export function loadListingFavorites(): string[] {
  const raw = readJson<unknown>(LISTING_FAVORITES_STORAGE_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.filter((x): x is string => typeof x === 'string');
}

export function saveListingFavorites(ids: string[]): void {
  writeJson(LISTING_FAVORITES_STORAGE_KEY, Array.from(new Set(ids)));
}

function normalizePost(v: unknown): BoardPost | null {
  if (!isObj(v)) return null;
  if (typeof v.id !== 'string' || typeof v.title !== 'string') return null;
  const cats = ['자유', '창업·양도', '장비·부품', '광고/홍보'] as const;
  const category = cats.find((c) => c === v.category) ?? '자유';
  return {
    id: v.id,
    category,
    title: v.title,
    body: typeof v.body === 'string' ? v.body : '',
    author: typeof v.author === 'string' && v.author.trim() ? v.author : '익명',
    time: typeof v.time === 'string' ? v.time : '방금 전',
    views: typeof v.views === 'number' ? v.views : 1,
    isAd: category === '광고/홍보' || Boolean(v.isAd),
    createdAt: typeof v.createdAt === 'string' ? v.createdAt : new Date().toISOString(),
  };
}

export function loadBoardPosts(): BoardPost[] {
  const raw = readJson<unknown>(BOARD_POSTS_STORAGE_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizePost).filter((x): x is BoardPost => x !== null);
}

export function saveBoardPosts(list: BoardPost[]): void {
  writeJson(BOARD_POSTS_STORAGE_KEY, list);
}

function normalizeMessage(v: unknown): ChatMessage | null {
  if (!isObj(v)) return null;
  if (typeof v.id !== 'string' || typeof v.text !== 'string') return null;
  return {
    id: v.id,
    fromMe: Boolean(v.fromMe),
    text: v.text,
    at: typeof v.at === 'string' ? v.at : new Date().toISOString(),
  };
}

function normalizeConversation(v: unknown): Conversation | null {
  if (!isObj(v)) return null;
  if (typeof v.id !== 'string' || typeof v.listingId !== 'string') return null;
  const messages = Array.isArray(v.messages)
    ? v.messages.map(normalizeMessage).filter((m): m is ChatMessage => m !== null)
    : [];
  return {
    id: v.id,
    listingId: v.listingId,
    listingTitle: typeof v.listingTitle === 'string' ? v.listingTitle : '매물 문의',
    peerName: typeof v.peerName === 'string' ? v.peerName : '판매자',
    messages,
    updatedAt:
      typeof v.updatedAt === 'string'
        ? v.updatedAt
        : (messages[messages.length - 1]?.at ?? new Date().toISOString()),
  };
}

/**
 * 쪽지 대화 목록. 저장된 적이 없으면(첫 방문) 예시 대화 1건을 시드로 돌려준다.
 * (구 피씨라인 미니앱의 기본 판매자 인사말)
 */
export function loadConversations(): Conversation[] {
  const storage = getStorage();
  if (!storage) return defaultConversations();
  const raw = storage.getItem(CONVERSATIONS_STORAGE_KEY);
  if (raw === null) return defaultConversations();
  const parsed = readJson<unknown>(CONVERSATIONS_STORAGE_KEY);
  if (!Array.isArray(parsed)) return defaultConversations();
  return parsed.map(normalizeConversation).filter((c): c is Conversation => c !== null);
}

export function saveConversations(list: Conversation[]): void {
  writeJson(CONVERSATIONS_STORAGE_KEY, list);
}

/** 데모 초기화 시 이 브라우저에 저장된 매매·게시판·쪽지 로컬 데이터 삭제 */
export function clearMarketLocalData(): void {
  const storage = getStorage();
  if (!storage) return;
  for (const key of MARKET_STORAGE_KEYS) {
    try {
      storage.removeItem(key);
    } catch {
      // ignore
    }
  }
}

export function sortListings(list: Listing[]): Listing[] {
  return [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0);
  });
}

export function sortPosts(list: BoardPost[]): BoardPost[] {
  return [...list].sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
}
