/**
 * 피씨라인 데모 포인트 저장소.
 *
 * ⚠️ Supabase 연동 전 데모: 포인트는 이 브라우저(localStorage)에만 저장된다.
 *     정식 출시 시 public.profiles.points + public.point_ledger 로 이관한다.
 *     (pcline/supabase/schema.sql 참고)
 */
import type { PointLedgerEntry } from '../types';
import { DEFAULT_POINTS } from './constants';

export const POINTS_STORAGE_KEY = 'pcline:points:v1';
export const POINT_LEDGER_STORAGE_KEY = 'pcline:point-ledger:v1';

function getStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** 보유 포인트 (기본 5,000P) */
export function loadPoints(): number {
  const storage = getStorage();
  if (!storage) return DEFAULT_POINTS;
  try {
    const raw = storage.getItem(POINTS_STORAGE_KEY);
    if (raw === null) return DEFAULT_POINTS;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) return DEFAULT_POINTS;
    return Math.floor(n);
  } catch {
    return DEFAULT_POINTS;
  }
}

export function savePoints(points: number): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(POINTS_STORAGE_KEY, String(Math.max(0, Math.floor(points))));
  } catch {
    // 저장 실패는 조용히 무시
  }
}

function normalizeEntry(v: unknown): PointLedgerEntry | null {
  if (typeof v !== 'object' || v === null) return null;
  const r = v as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.amount !== 'number' || typeof r.reason !== 'string') return null;
  return {
    id: r.id,
    amount: r.amount,
    reason: r.reason,
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
    balanceAfter: typeof r.balanceAfter === 'number' ? r.balanceAfter : 0,
  };
}

export function loadPointLedger(): PointLedgerEntry[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(POINT_LEDGER_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeEntry).filter((e): e is PointLedgerEntry => e !== null);
  } catch {
    return [];
  }
}

export function savePointLedger(entries: PointLedgerEntry[]): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(POINT_LEDGER_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // ignore
  }
}

export function clearPointsData(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(POINTS_STORAGE_KEY);
    storage.removeItem(POINT_LEDGER_STORAGE_KEY);
  } catch {
    // ignore
  }
}
