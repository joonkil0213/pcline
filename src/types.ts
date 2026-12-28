// 피씨라인 웹앱 공용 타입 정의

export type AccessStatus = 'guest' | 'trial_active' | 'trial_expired' | 'subscribed';

export type Category = 'general' | 'small' | 'adult_suspect';
export type CategoryFilter = 'all' | Category;

export type TabKey = 'map' | 'regions' | 'favorites' | 'plans';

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
}

export type PlanId = 'm1' | 'm3' | 'm6' | 'm12';

export interface Plan {
  id: PlanId;
  months: number;
  price: number;
  monthly: number;
  discountPct: number;
  label: string;
  badge: string | null;
  featured: boolean;
  /** 정가(월 99,000원 × 개월) 대비 절약 금액 */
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
