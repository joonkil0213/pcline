// 피씨라인 웹앱 공용 타입 정의

export type AccessStatus = 'guest' | 'trial_active' | 'trial_expired' | 'subscribed';

export type Category = 'general' | 'small' | 'adult_suspect';
/** 'adult_est' = 소형 + 성인 의심 통합 필터 (10,014곳) */
export type CategoryFilter = 'all' | Category | 'adult_est';

export type TabKey = 'map' | 'market' | 'jobs' | 'board' | 'messages' | 'account';

/** PC방지도 탭 안의 `지도 / 목록 / 신규 인허가` 세그먼트 전환 */
export type MapSubView = 'map' | 'list' | 'permits';

/** 내정보 탭의 기본 화면과 하위 화면 */
export type AccountView = 'home' | 'plan' | 'points' | 'referral' | 'favorites';

export interface Store {
  id: string;
  name: string;
  sido: string;
  sggCode: string;
  addressRoad: string | null;
  addressJibun: string | null;
  tel: string | null;
  seats: number | null;
  areaM2: number | null;
  licenseDate: string;
  category: Category;
  lat: number | null;
  lng: number | null;
}

export interface SggRegion {
  code: string;
  name: string;
  /** 부모 시·도 이름 (pcbang_regions.json 로드 시 주입) */
  sido: string;
  count: number;
  with_coords: number;
  lat: number | null;
  lng: number | null;
  /** [minLat, minLng, maxLat, maxLng] */
  bounds: [number, number, number, number] | null;
  categories: Record<Category, number>;
}

export interface SidoRegion {
  name: string;
  short: string;
  count: number;
  with_coords: number;
  lat: number | null;
  lng: number | null;
  /** [minLat, minLng, maxLat, maxLng] */
  bounds: [number, number, number, number] | null;
  categories: Record<Category, number>;
  sgg_count: number;
  sggs: SggRegion[];
}

export interface RegionsMeta {
  version: number;
  generated_at: string;
  data_updated_at: string | null;
  source: string;
  total: number;
  with_coords: number;
  missing_coords: number;
  sido_count: number;
  sgg_count: number;
  categories: Record<Category, number>;
  bounds_order: string;
}

export interface RegionsData {
  meta: RegionsMeta;
  sidos: SidoRegion[];
}

/** pcbang_stores_compact.json 의 한 행 (meta.columns 순서와 동일) */
export type RawStoreRow = [
  id: string,
  name: string,
  sido: string,
  sgg_code: string,
  address_road: string | null,
  address_jibun: string | null,
  tel: string | null,
  seats: number | null,
  area_m2: number | null,
  license_date: string,
  category: Category,
  lat: number | null,
  lng: number | null,
];

export interface CompactStoresFile {
  meta: {
    version: number;
    source: string;
    data_updated_at: string | null;
    generated_at: string;
    total: number;
    with_coords: number;
    missing_coords: number;
    columns: string[];
  };
  rows: RawStoreRow[];
}

export interface OutlineProvince {
  name: string;
  short: string;
  d: string;
}

export interface OutlineData {
  meta: {
    viewBox: number[];
    projection: { lng0: number; lat0: number; kx: number; ky: number };
    source: string;
    note: string;
  };
  provinces: OutlineProvince[];
}

export interface Account {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  demo: boolean;
}

export interface AccessRecord {
  account: Account | null;
  /** ISO 8601 — 무료 체험 시작 시각 (localStorage + 프로덕션 DB profiles.trial_started_at) */
  trial_started_at: string | null;
  /** ISO 8601 — 무료 체험 종료 시각 (시작 + 30분). 이 시각이 지나면 자동 재잠금 */
  trial_expires_at: string | null;
  subscribed: boolean;
  planId: PlanId | null;
  usedTrialEmails: string[];
  /** 이 계정의 추천인 코드 (PCL-XXXX · 계정 id 기반 결정적) */
  referralCode: string | null;
  /** 가입 시 입력한 추천인 코드 (1회만 · nullable) */
  referredBy: string | null;
  /** 내가 초대한 완료 인원 (초대 1명당 5,000P 지급) */
  referralCount: number;
}

/** pcline:accounts:v1 에 저장되는 가입 계정 — 정규화(소문자·trim) 이메일이 키이고, 비밀번호는 salted 해시만 남긴다 */
export interface StoredAccount {
  /** 정규화(소문자·trim) 이메일 */
  email: string;
  name: string;
  /** 데모용 salted 해시 — 평문 비밀번호는 저장하지 않는다 (실서비스 인증은 서버에서) */
  passwordHash: string;
  passwordSalt: string;
  accountId: string;
  createdAt: string;
  demo: boolean;
  /** 마지막으로 알려진 접근 상태(체험·구독·추천인 코드·초대 수) — 로그인 시 그대로 복원 */
  record: AccessRecord;
  updatedAt: string;
}

export interface FavoriteEntry {
  memo: string;
  savedAt: string;
  updatedAt: string;
}

export type FavoritesMap = Record<string, FavoriteEntry>;

export interface FilterState {
  sido: string | null;
  sgg: string | null;
  category: CategoryFilter;
  query: string;
  /** 좌표 없는 매장만 보기 (지도 필터 결과의 '좌표 없음 N곳' 클릭 시) */
  noCoords?: boolean;
}

export type PlanId = 'd1' | 'd7' | 'm1' | 'm3' | 'm6' | 'm12';

export interface Plan {
  id: PlanId;
  /** short = 1일권·7일권 / monthly = 1·3·6·12개월권 */
  group: 'short' | 'monthly';
  /** 일권이면 일수(1·7), 개월권이면 개월 수(1·3·6·12) */
  duration: number;
  /** 기간 단위 */
  unit: '일' | '개월';
  price: number;
  /** 단위 기간당 환산 요금 (예: 일 7,000원 · 월 89,000원) */
  perPrice: number;
  perUnit: '일' | '월';
  discountPct: number;
  label: string;
  badge: string | null;
  featured: boolean;
  /** 정가 대비 절약 금액 */
  saving: number;
  tagline: string;
}

export interface FocusTarget {
  lat: number;
  lng: number;
  nonce: number;
}

export interface ToastMessage {
  id: number;
  text: string;
}

// ───────────────────────── 직거래 매매 ─────────────────────────

export type ListingKind = 'general' | 'adult' | 'transfer';
export type ListingFilter = 'all' | ListingKind | 'urgent' | 'favorite';
export type ListingSource = '직접' | '외부';

export interface Listing {
  id: string;
  /** 시·도 약칭 (예: 경기) */
  region: string;
  /** 지역 표시 (예: 경기 오산시 궐동) */
  area: string;
  title: string;
  /** 권리금 · 월세 · 보증금 (단위: 만원) */
  premium: number;
  rent: number;
  deposit: number;
  pcCount: number | null;
  pyeong: number | null;
  floor: string | null;
  kind: ListingKind;
  urgent: boolean;
  description: string;
  lat: number | null;
  lng: number | null;
  source: ListingSource;
  pinned: boolean;
  showPhone: boolean;
  phone: string | null;
  time: string;
  views: number;
  createdAt: string;
}

/** '+ 매물 등록' 모달이 넘겨주는 초안 (id·시각·조회수는 App 이 채운다) */
export interface ListingDraft {
  title: string;
  region: string;
  area: string;
  premium: number;
  rent: number;
  deposit: number;
  pcCount: number | null;
  pyeong: number | null;
  floor: string | null;
  kind: ListingKind;
  urgent: boolean;
  description: string;
  lat: number | null;
  lng: number | null;
  showPhone: boolean;
  phone: string | null;
}

// ───────────────────────── 게시판 ─────────────────────────

export type BoardCategory = '자유' | '창업·양도' | '장비·부품' | '광고/홍보';
export type BoardCategoryFilter = 'all' | BoardCategory;

export interface BoardPost {
  id: string;
  category: BoardCategory;
  title: string;
  body: string;
  author: string;
  time: string;
  views: number;
  isAd: boolean;
  createdAt: string;
}

export interface BoardPostDraft {
  category: BoardCategory;
  title: string;
  body: string;
  author: string;
}

// ───────────────────────── 쪽지 ─────────────────────────

export interface ChatMessage {
  id: string;
  fromMe: boolean;
  text: string;
  at: string;
}

export interface Conversation {
  id: string;
  listingId: string;
  listingTitle: string;
  peerName: string;
  messages: ChatMessage[];
  updatedAt: string;
}

// ───────────────────────── 변동 공지 ─────────────────────────

export type ChangeType = 'new' | 'renamed' | 'closed';
export type ChangeFilter = 'all' | ChangeType;

export interface ChangesCounts {
  new: number;
  renamed: number;
  closed: number;
}

export interface StoreChange {
  type: ChangeType;
  id: string;
  /** 표시 이름 (renamed 면 새 이름) */
  name: string;
  old_name: string | null;
  new_name: string | null;
  sido: string;
  sgg_code: string | null;
  address_road: string | null;
  license_date: string | null;
  seats: number | null;
  lat: number | null;
  lng: number | null;
  changed_date?: string | null;
}

export interface ChangesMeta {
  version: number;
  generated_at: string;
  mode?: string;
  note?: string;
  source?: string;
  latest_license_date: string | null;
  latest_change_date: string | null;
  window?: string | null;
}

/** 잠금 사용자도 받아도 되는 집계 전용 (매장명·주소·좌표 없음) */
export interface ChangesSummary {
  meta: ChangesMeta;
  counts: ChangesCounts;
  total: number;
}

/** 열람 권한(무료 체험 중 · 구독)이 있을 때만 요청하는 전체 피드 */
export interface ChangesData extends ChangesSummary {
  meta: ChangesMeta & { counts?: ChangesCounts; total?: number };
  items: StoreChange[];
}

/** 지도 위에서 강조 표시하는 위치 (매물 또는 변동 공지) */
export interface MapSpotlight {
  kind: 'listing' | 'change';
  title: string;
  subtitle: string;
  lat: number;
  lng: number;
}

// ───────────────────────── 구인구직 ─────────────────────────

export type JobKind = '구인' | '구직';
export type JobRole = '알바' | '매니저·점장' | '기타';
export type JobPayUnit = '시급' | '월급';
export type JobFilter = 'all' | JobKind | '알바' | '매니저·점장';

export interface JobPost {
  id: string;
  kind: JobKind;
  role: JobRole;
  title: string;
  /** 지역 표시 (예: 경기 수원시 인계동) */
  region: string;
  pay: number;
  payUnit: JobPayUnit;
  schedule: string;
  contactMethod: string;
  description: string;
  author: string;
  time: string;
  highlighted: boolean;
  /** 화면 확인용 샘플 데이터인지 */
  sample: boolean;
  createdAt: string;
}

export interface JobPostDraft {
  kind: JobKind;
  role: JobRole;
  title: string;
  region: string;
  pay: number;
  payUnit: JobPayUnit;
  schedule: string;
  contactMethod: string;
  description: string;
  author: string;
  highlighted: boolean;
}

// ───────────────────────── 데모 포인트 ─────────────────────────

export interface PointLedgerEntry {
  id: string;
  /** 양수 = 충전, 음수 = 차감 */
  amount: number;
  reason: string;
  createdAt: string;
  balanceAfter: number;
}

/** 포인트 충전 패키지 (10,000원 → 11,000P …) */
export interface PointPackage {
  id: string;
  /** 결제 금액 (원) */
  price: number;
  /** 기본 포인트 */
  base: number;
  /** 보너스 포인트 */
  bonus: number;
  /** 보너스 비율 (%) */
  bonusPct: number;
  /** 충전 합계 (기본 + 보너스) */
  total: number;
  badge: string | null;
}

// ───────────────────────── 배너 광고 문의 ─────────────────────────

/** 희망 배너 위치 — 상단 / 하단 / 상단+하단 */
export type AdSlotKind = 'top' | 'bottom' | 'both';

export interface AdInquiry {
  id: string;
  company: string;
  /** 전화번호 또는 이메일 */
  contact: string;
  slot: AdSlotKind;
  message: string;
  createdAt: string;
}

export type AdInquiryDraft = Omit<AdInquiry, 'id' | 'createdAt'>;
