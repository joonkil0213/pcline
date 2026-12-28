import { describe, it, expect, beforeEach } from 'vitest';
import {
  ACCESS_STORAGE_KEY,
  TRIAL_MS,
  TRIAL_SECONDS,
  activateDemoSubscriber,
  beginDemoTrial,
  clearToGuest,
  deriveStatus,
  emptyAccessRecord,
  getTrialRemainingMs,
  loadAccessRecord,
  saveAccessRecord,
  signupWithTrial,
} from '../lib/access';
import { EMPTY_FILTER, countWithCoords, filterStores, hasCoords, isFilterActive, loadRegions, loadStores } from '../lib/data';
import { formatMMSS, formatPhone, formatWon } from '../lib/format';
import { PLANS } from '../lib/constants';
import type { Store } from '../types';

describe('확정 요금제', () => {
  it('1일·7일 단기권과 1·3·6·12개월 정기권 6개 플랜이 가격표와 일치한다', () => {
    expect(PLANS.map((p) => [p.id, p.label, p.price, p.perPrice, p.perUnit])).toEqual([
      ['d1', '1일권', 13900, 13900, '일'],
      ['d7', '7일권', 49000, 7000, '일'],
      ['m1', '1개월권', 99000, 3300, '일'],
      ['m3', '3개월권', 267000, 89000, '월'],
      ['m6', '6개월권', 462000, 77000, '월'],
      ['m12', '12개월권', 780000, 65000, '월'],
    ]);
    expect(formatWon(13900)).toBe('₩13,900');
    expect(formatWon(49000)).toBe('₩49,000');
    expect(formatWon(99000)).toBe('₩99,000');
    expect(formatWon(780000)).toBe('₩780,000');
  });
});

describe('포맷 유틸', () => {
  it('MM:SS 카운트다운', () => {
    expect(TRIAL_SECONDS).toBe(1800);
    expect(TRIAL_MS).toBe(1_800_000);
    expect(formatMMSS(1_800_000)).toBe('30:00');
    expect(formatMMSS(1_782_000)).toBe('29:42');
    expect(formatMMSS(400)).toBe('00:01');
    expect(formatMMSS(0)).toBe('00:00');
  });

  it('전화번호 정리', () => {
    expect(formatPhone('0222333120')).toBe('02-2233-3120');
    expect(formatPhone('21381234')).toBe('02-2138-1234');
    expect(formatPhone('0311234567')).toBe('031-123-4567');
    expect(formatPhone('01012345678')).toBe('010-1234-5678');
    expect(formatPhone(null)).toBe('');
  });
});

describe('접근 상태 머신 (guest / trial_active / trial_expired / subscribed)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('비회원은 guest, 가입 직후 30분은 trial_active, 지나면 trial_expired', () => {
    const guest = emptyAccessRecord();
    expect(deriveStatus(guest, 1000)).toBe('guest');

    const now = Date.parse('2026-12-28T05:00:00.000Z');
    const res = signupWithTrial(guest, { email: 'Guitae@Example.com', name: '규태' }, now);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const rec = res.record;
    expect(rec.account?.name).toBe('규태');
    expect(rec.account?.email).toBe('guitae@example.com');
    expect(rec.trial_started_at).toBe('2026-12-28T05:00:00.000Z');
    expect(rec.trial_expires_at).toBe('2026-12-28T05:30:00.000Z');
    expect(Date.parse(rec.trial_expires_at!) - Date.parse(rec.trial_started_at!)).toBe(TRIAL_MS);

    expect(deriveStatus(rec, now)).toBe('trial_active');
    expect(getTrialRemainingMs(rec, now)).toBe(1_800_000);
    expect(getTrialRemainingMs(rec, now + 18_000)).toBe(1_782_000);
    expect(deriveStatus(rec, now + 1_799_999)).toBe('trial_active');
    expect(deriveStatus(rec, now + 1_800_000)).toBe('trial_expired');
    expect(getTrialRemainingMs(rec, now + 2_000_000)).toBe(0);
  });

  it('같은 이메일은 1계정 1회 — 두 번째 무료 체험을 거절한다', () => {
    const now = Date.now();
    const first = signupWithTrial(emptyAccessRecord(), { email: 'a@b.com', name: '규태' }, now);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = signupWithTrial(first.record, { email: 'A@B.com', name: '규태2' }, now + TRIAL_MS + 1000);
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.error).toContain('이미 30분 무료 체험을 사용한 이메일');
  });

  it('데모 간편 가입은 매번 새 데모 계정으로 30분 체험을 시작한다', () => {
    const now = Date.now();
    const a = signupWithTrial(emptyAccessRecord(), { email: '', name: '체험회원', demo: true }, now);
    const b = signupWithTrial(emptyAccessRecord(), { email: '', name: '체험회원', demo: true }, now);
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) {
      expect(a.record.account?.demo).toBe(true);
      expect(a.record.account?.email).not.toBe(b.record.account?.email);
      expect(deriveStatus(a.record, now)).toBe('trial_active');
    }
  });

  it('구독자는 만료 시각이 지나도 subscribed 이고 타이머가 없다', () => {
    const now = Date.now();
    const res = signupWithTrial(emptyAccessRecord(), { email: 'a@b.com', name: '규태' }, now);
    if (!res.ok) throw new Error('signup failed');
    const sub = activateDemoSubscriber(res.record, now + 10_000, 'm12');
    expect(sub.subscribed).toBe(true);
    expect(sub.planId).toBe('m12');
    expect(deriveStatus(sub, now + TRIAL_MS * 10)).toBe('subscribed');
  });

  it('체험 10초 남기기 컨트롤은 진행률(시작 시각)을 유지한 채 10초만 남긴다', () => {
    const now = Date.parse('2026-12-28T05:00:00.000Z');
    const rec = beginDemoTrial(emptyAccessRecord(), now, 10_000);
    expect(getTrialRemainingMs(rec, now)).toBe(10_000);
    expect(deriveStatus(rec, now)).toBe('trial_active');
    expect(deriveStatus(rec, now + 10_000)).toBe('trial_expired');
    const started = Date.parse(rec.trial_started_at!);
    expect(now - started).toBe(TRIAL_MS - 10_000);
  });

  it('비회원 잠금 전환은 계정만 지우고 체험 사용 이메일 기록은 남긴다', () => {
    const now = Date.now();
    const res = signupWithTrial(emptyAccessRecord(), { email: 'a@b.com', name: '규태' }, now);
    if (!res.ok) throw new Error('signup failed');
    const guest = clearToGuest(res.record);
    expect(guest.account).toBeNull();
    expect(guest.trial_expires_at).toBeNull();
    expect(guest.subscribed).toBe(false);
    expect(guest.usedTrialEmails).toContain('a@b.com');
    expect(deriveStatus(guest, now)).toBe('guest');
  });

  it('localStorage 저장 레코드는 trial_started_at / trial_expires_at 키를 쓰고 다시 읽힌다', () => {
    const now = Date.parse('2026-12-28T05:00:00.000Z');
    const res = signupWithTrial(emptyAccessRecord(), { email: 'a@b.com', name: '규태' }, now);
    if (!res.ok) throw new Error('signup failed');
    saveAccessRecord(res.record);
    const raw = JSON.parse(window.localStorage.getItem(ACCESS_STORAGE_KEY) ?? '{}');
    expect(typeof raw.trial_started_at).toBe('string');
    expect(typeof raw.trial_expires_at).toBe('string');
    expect(raw.trial_started_at).toBe('2026-12-28T05:00:00.000Z');
    expect(raw.trial_expires_at).toBe('2026-12-28T05:30:00.000Z');
    const loaded = loadAccessRecord();
    expect(loaded).toEqual(res.record);
  });

  it('저장 값이 깨져 있으면 안전하게 비회원 상태로 돌아간다', () => {
    window.localStorage.setItem(ACCESS_STORAGE_KEY, '{not-json');
    expect(loadAccessRecord()).toEqual(emptyAccessRecord());
    window.localStorage.setItem(ACCESS_STORAGE_KEY, JSON.stringify({ account: null, trial_expires_at: 'nope' }));
    expect(loadAccessRecord().trial_expires_at).toBeNull();
  });
});

describe('전국 데이터 자산', () => {
  it('지역 요약: 16개 시·도 / 230개 시·군·구 / 18,647곳 / 좌표 18,069곳', async () => {
    const regions = await loadRegions();
    expect(regions.meta.total).toBe(18647);
    expect(regions.meta.with_coords).toBe(18069);
    expect(regions.meta.missing_coords).toBe(578);
    expect(regions.meta.sido_count).toBe(16);
    expect(regions.meta.sgg_count).toBe(230);
    expect(regions.sidos.length).toBe(16);
    expect(regions.sidos.reduce((n, s) => n + s.sggs.length, 0)).toBe(230);
    expect(regions.sidos.reduce((n, s) => n + s.count, 0)).toBe(18647);
    const gyeonggi = regions.sidos.find((s) => s.name === '경기도');
    expect(gyeonggi?.count).toBe(4877);
    expect(gyeonggi?.sggs.length).toBe(31);
    expect(gyeonggi?.sggs[0]).toMatchObject({ name: '평택시', count: 585, with_coords: 553 });
    expect(gyeonggi?.sggs.some((g) => g.name === '수원시 권선구')).toBe(true);
    const sejong = regions.sidos.find((s) => s.name === '세종특별자치시');
    expect(sejong?.sggs.length).toBe(1);
    expect(sejong?.sggs[0].name).toBe('세종특별자치시');
    expect(regions.meta.categories).toEqual({ general: 8454, small: 10003, adult_suspect: 190 });
  });

  it('컴팩트 매장 데이터: 18,647행 보존 · 좌표 18,069행 · 필터/검색 동작', async () => {
    const stores = await loadStores();
    expect(stores.length).toBe(18647);
    expect(countWithCoords(stores)).toBe(18069);
    expect(stores.filter(hasCoords).length).toBe(18069);
    expect(stores.filter((s) => !hasCoords(s)).length).toBe(578);

    const first = stores.find((s) => s.id === '3000000_CDFF2241022008000058');
    expect(first).toBeDefined();
    expect(first?.name).toBe('제우스 PC방 대학로점');
    expect(first?.category).toBe('general');
    expect(first?.seats).toBe(94);
    expect(first?.areaM2).toBe(253.75);
    expect(first?.tel).toBeNull();

    expect(isFilterActive(EMPTY_FILTER)).toBe(false);
    expect(filterStores(stores, EMPTY_FILTER)).toBe(stores);

    expect(filterStores(stores, { ...EMPTY_FILTER, sido: '경기도' }).length).toBe(4877);
    const pyeongtaek = filterStores(stores, { ...EMPTY_FILTER, sido: '경기도', sgg: '3910000' });
    expect(pyeongtaek.length).toBe(585);
    expect(countWithCoords(pyeongtaek)).toBe(553);
    expect(filterStores(stores, { ...EMPTY_FILTER, category: 'adult_suspect' }).length).toBe(190);
    expect(filterStores(stores, { ...EMPTY_FILTER, category: 'small' }).length).toBe(10003);
    const adultEst = filterStores(stores, { ...EMPTY_FILTER, category: 'adult_est' });
    expect(adultEst.length).toBe(10193);
    expect(adultEst.every((s) => s.category === 'small' || s.category === 'adult_suspect')).toBe(true);
    expect(adultEst.some((s) => s.category === 'general')).toBe(false);
    expect(filterStores(stores, { ...EMPTY_FILTER, query: '제우스 pc방 대학로점' }).length).toBe(1);
    expect(filterStores(stores, { ...EMPTY_FILTER, query: '제우스pc방대학로점' }).length).toBe(1);
    expect(filterStores(stores, { ...EMPTY_FILTER, query: '강남' }).length).toBe(127);
    const combined: Store[] = filterStores(stores, {
      sido: '경기도',
      sgg: '3910000',
      category: 'general',
      query: '',
    });
    expect(combined.length).toBe(228);
    expect(filterStores(stores, { ...EMPTY_FILTER, query: '존재하지않는매장명xyz' }).length).toBe(0);
  });
});
