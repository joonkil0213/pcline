/**
 * 피씨라인 배너 광고 문의 저장소.
 *
 * Supabase 연동 전에는 이 브라우저(localStorage)에만 접수 내역을 보관한다.
 */
import type { AdInquiry, AdInquiryDraft, AdSlotKind } from '../types';

export const AD_INQUIRIES_STORAGE_KEY = 'pcline:ad-inquiries:v1';

function getStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isSlotKind(v: unknown): v is AdSlotKind {
  return v === 'top' || v === 'bottom' || v === 'both';
}

function normalizeInquiry(v: unknown): AdInquiry | null {
  if (typeof v !== 'object' || v === null) return null;
  const r = v as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.company !== 'string' || typeof r.contact !== 'string') return null;
  if (!isSlotKind(r.slot)) return null;
  return {
    id: r.id,
    company: r.company,
    contact: r.contact,
    slot: r.slot,
    message: typeof r.message === 'string' ? r.message : '',
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
  };
}

export function loadAdInquiries(): AdInquiry[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(AD_INQUIRIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeInquiry).filter((e): e is AdInquiry => e !== null);
  } catch {
    return [];
  }
}

export function saveAdInquiries(list: AdInquiry[]): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(AD_INQUIRIES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // 저장 실패는 조용히 무시
  }
}

/** 새 광고 문의를 목록 맨 앞에 추가하고 저장한다 */
export function addAdInquiry(draft: AdInquiryDraft): AdInquiry {
  const entry: AdInquiry = {
    ...draft,
    id: `ad_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };
  saveAdInquiries([entry, ...loadAdInquiries()]);
  return entry;
}
