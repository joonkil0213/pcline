import type {
  Category,
  CategoryFilter,
  CompactStoresFile,
  FilterState,
  OutlineData,
  RawStoreRow,
  RegionsData,
  SidoRegion,
  SggRegion,
  Store,
} from '../types';
import { normalizeSearch } from './format';

const DATA_BASE = `${import.meta.env.BASE_URL}data/`;

let regionsPromise: Promise<RegionsData> | null = null;
let outlinePromise: Promise<OutlineData> | null = null;
let storesPromise: Promise<Store[]> | null = null;

async function fetchJson<T>(file: string): Promise<T> {
  const res = await fetch(`${DATA_BASE}${file}`);
  if (!res.ok) throw new Error(`데이터를 불러오지 못했어요 (HTTP ${res.status})`);
  return (await res.json()) as T;
}

/** 시·도 + 230개 시·군·구 요약 (항상 로드 · 잠금 화면 배지에도 사용) */
export function loadRegions(): Promise<RegionsData> {
  if (!regionsPromise) {
    regionsPromise = fetchJson<RegionsData>('pcbang_regions.json')
      .then((data) => {
        const sidos: SidoRegion[] = data.sidos.map((sido) => ({
          ...sido,
          sggs: sido.sggs.map((sgg) => ({ ...sgg, sido: sido.name }) satisfies SggRegion),
        }));
        return { ...data, sidos };
      })
      .catch((err: unknown) => {
        regionsPromise = null;
        throw err;
      });
  }
  return regionsPromise;
}

/** 미리보기(SVG) 지도 외곽선 */
export function loadOutline(): Promise<OutlineData> {
  if (!outlinePromise) {
    outlinePromise = fetchJson<OutlineData>('korea_outline.json').catch((err: unknown) => {
      outlinePromise = null;
      throw err;
    });
  }
  return outlinePromise;
}

function rowToStore(r: RawStoreRow): Store {
  return {
    id: r[0],
    name: r[1],
    sido: r[2],
    sggCode: r[3],
    addressRoad: r[4],
    addressJibun: r[5],
    tel: r[6],
    seats: r[7],
    areaM2: r[8],
    licenseDate: r[9],
    category: r[10],
    lat: r[11],
    lng: r[12],
  };
}

/**
 * 컴팩트 매장 데이터(18,647행 · gzip 약 850KB)는
 * 열람 권한이 있을 때(무료 체험 중 / 구독 중)만 호출한다.
 * 잠금 상태(비회원·체험 만료)에서는 이 파일을 요청조차 하지 않는다.
 */
export function loadStores(): Promise<Store[]> {
  if (!storesPromise) {
    storesPromise = fetchJson<CompactStoresFile>('pcbang_stores_compact.json')
      .then((file) => file.rows.map(rowToStore))
      .catch((err: unknown) => {
        storesPromise = null;
        throw err;
      });
  }
  return storesPromise;
}

export const EMPTY_FILTER: FilterState = {
  sido: null,
  sgg: null,
  category: 'all',
  query: '',
  noCoords: false,
};

export function isFilterActive(filter: FilterState): boolean {
  return Boolean(
    filter.sido || filter.sgg || filter.category !== 'all' || filter.query.trim() || filter.noCoords,
  );
}

/** 'adult_est' 는 소형 + 성인 의심 통합 필터 (10,014곳) — 기존 분류 값은 그대로 보존 */
export function matchesCategoryFilter(storeCategory: Category, filter: CategoryFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'adult_est') return storeCategory === 'small' || storeCategory === 'adult_suspect';
  return storeCategory === filter;
}

export function filterStores(stores: Store[], filter: FilterState): Store[] {
  if (!isFilterActive(filter)) return stores;
  const { sido, sgg, category, noCoords } = filter;
  const q = normalizeSearch(filter.query.trim());

  return stores.filter((s) => {
    if (sido && s.sido !== sido) return false;
    if (sgg && s.sggCode !== sgg) return false;
    if (!matchesCategoryFilter(s.category, category)) return false;
    if (noCoords && s.lat !== null && s.lng !== null) return false;
    if (q) {
      const haystack = normalizeSearch(`${s.name} ${s.addressRoad ?? ''} ${s.addressJibun ?? ''}`);
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function countWithCoords(stores: Store[]): number {
  let n = 0;
  for (const s of stores) {
    if (s.lat !== null && s.lng !== null) n += 1;
  }
  return n;
}

export function hasCoords(store: Store): store is Store & { lat: number; lng: number } {
  return store.lat !== null && store.lng !== null;
}

export function findSido(regions: RegionsData | null, name: string | null): SidoRegion | null {
  if (!regions || !name) return null;
  return regions.sidos.find((s) => s.name === name) ?? null;
}

export function findSgg(sido: SidoRegion | null, code: string | null): SggRegion | null {
  if (!sido || !code) return null;
  return sido.sggs.find((g) => g.code === code) ?? null;
}
