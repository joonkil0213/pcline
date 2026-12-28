/**
 * 변동 공지 데이터 로더.
 *
 * ⚠️ 접근 제어 원칙 (access.ts 상태 머신과 연동)
 *   - pcbang_changes_summary.json : 집계(counts)만 들어 있는 공개 파일. 잠금 사용자(비회원·체험 만료)도 요청 가능.
 *   - pcbang_changes.json         : 매장명·주소·좌표가 들어 있는 구독자 전용 피드.
 *                                    반드시 열람 권한(canView: trial_active | subscribed)이 있을 때만 요청한다.
 *   잠금 상태에서 개별 매장 정보를 화면에 보여 주거나 미리 요청하지 않는다.
 */
import type { ChangeType, ChangesCounts, ChangesData, ChangesSummary, StoreChange } from '../types';

const DATA_BASE = `${import.meta.env.BASE_URL}data/`;

function asNumberOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function asStringOrNull(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v : null;
}

function normalizeCounts(v: unknown): ChangesCounts {
  const r = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  return {
    new: typeof r.new === 'number' ? r.new : 0,
    renamed: typeof r.renamed === 'number' ? r.renamed : 0,
    closed: typeof r.closed === 'number' ? r.closed : 0,
  };
}

function normalizeSummary(raw: unknown): ChangesSummary {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const m = (typeof r.meta === 'object' && r.meta !== null ? r.meta : {}) as Record<string, unknown>;
  const counts = normalizeCounts(r.counts ?? m.counts);
  const rawTotal = r.total ?? m.total;
  const total = typeof rawTotal === 'number' ? rawTotal : counts.new + counts.renamed + counts.closed;
  return {
    meta: {
      version: typeof m.version === 'number' ? m.version : 1,
      generated_at: typeof m.generated_at === 'string' ? m.generated_at : '',
      mode: typeof m.mode === 'string' ? m.mode : undefined,
      note: typeof m.note === 'string' ? m.note : undefined,
      source: typeof m.source === 'string' ? m.source : undefined,
      latest_license_date: asStringOrNull(m.latest_license_date),
      latest_change_date: asStringOrNull(m.latest_change_date),
      window: asStringOrNull(m.window),
    },
    counts,
    total,
  };
}

function normalizeItem(raw: unknown): StoreChange | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const type = r.type === 'new' || r.type === 'renamed' || r.type === 'closed' ? (r.type as ChangeType) : null;
  const id = typeof r.id === 'string' ? r.id : '';
  const name = typeof r.name === 'string' ? r.name : '';
  if (!type || !id || !name) return null;
  return {
    type,
    id,
    name,
    old_name: asStringOrNull(r.old_name),
    new_name: asStringOrNull(r.new_name),
    sido: typeof r.sido === 'string' ? r.sido : '',
    sgg_code: asStringOrNull(r.sgg_code),
    address_road: asStringOrNull(r.address_road),
    license_date: asStringOrNull(r.license_date),
    seats: asNumberOrNull(r.seats),
    lat: asNumberOrNull(r.lat),
    lng: asNumberOrNull(r.lng),
    changed_date: asStringOrNull(r.changed_date),
  };
}

const SIDO_SHORT: Record<string, string> = {
  서울특별시: '서울',
  부산광역시: '부산',
  대구광역시: '대구',
  인천광역시: '인천',
  광주광역시: '광주',
  대전광역시: '대전',
  울산광역시: '울산',
  세종특별자치시: '세종',
  경기도: '경기',
  강원특별자치도: '강원',
  충청북도: '충북',
  충청남도: '충남',
  전북특별자치도: '전북',
  전라남도: '전남',
  경상북도: '경북',
  경상남도: '경남',
  제주특별자치도: '제주',
  전남광주통합특별시: '전남·광주',
};

/** 시·도 이름을 짧게 (경기도 → 경기) */
export function shortSido(sido: string): string {
  return SIDO_SHORT[sido] ?? sido.replace(/(특별자치도|특별자치시|특별시|광역시|도)$/, '');
}

/**
 * 변동 공지 항목의 시·군·구 이름을 도로명 주소에서 뽑는다.
 * 예: '경기도 수원시 영통구 신원로…' → '수원시 영통구', '서울특별시 강북구 …' → '강북구'
 */
export function extractSigungu(item: Pick<StoreChange, 'sido' | 'address_road'>): string {
  const raw = (item.address_road ?? '').trim();
  if (!raw) return '';
  const rest = item.sido && raw.startsWith(item.sido) ? raw.slice(item.sido.length).trim() : raw;
  const tokens = rest.split(/[\s,]+/).filter(Boolean);
  if (tokens.length === 0) return '';
  const first = tokens[0];
  const second = tokens[1];
  if (first.endsWith('시') && second && /(구|군)$/.test(second) && second.length <= 6) {
    return `${first} ${second}`;
  }
  return first;
}

/** 공개 집계 요약 — 누구나 요청 가능 (매장명·주소·좌표 없음). 파일이 작아 매번 새로 읽는다. */
export async function loadChangesSummary(): Promise<ChangesSummary> {
  const res = await fetch(`${DATA_BASE}pcbang_changes_summary.json`);
  if (!res.ok) throw new Error(`변동 공지 요약을 불러오지 못했어요 (HTTP ${res.status})`);
  const raw = (await res.json()) as unknown;
  return normalizeSummary(raw);
}

/**
 * 구독자/무료 체험자 전용 전체 변동 공지 피드.
 * 반드시 canView 가 true 일 때만 호출한다. (호출하지 않으면 네트워크 요청도 나가지 않는다)
 */
export async function loadChanges(): Promise<ChangesData> {
  const res = await fetch(`${DATA_BASE}pcbang_changes.json`);
  if (!res.ok) throw new Error(`변동 공지를 불러오지 못했어요 (HTTP ${res.status})`);
  const raw = (await res.json()) as unknown;
  const summary = normalizeSummary(raw);
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const list = Array.isArray(r.items) ? r.items : [];
  const items = list.map(normalizeItem).filter((x): x is StoreChange => x !== null);
  return { ...summary, items };
}
