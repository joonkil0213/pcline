import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';
import {
  deriveStatus,
  emptyAccessRecord,
  isValidReferralCode,
  referralCodeFor,
  signupWithTrial,
  simulateReferralInvite,
} from '../lib/access';
import { REFERRAL_BONUS_POINTS } from '../lib/constants';
import type { AccessRecord, PointLedgerEntry } from '../types';

function navButton(name: RegExp): HTMLElement {
  const matches = screen.getAllByRole('button', { name });
  if (!matches.length) throw new Error(`nav button not found: ${name}`);
  return matches[0];
}

function text(selector: string): string {
  return document.querySelector(selector)?.textContent ?? '';
}

function ledger(): PointLedgerEntry[] {
  return JSON.parse(window.localStorage.getItem('pcline:point-ledger:v1') ?? '[]') as PointLedgerEntry[];
}

beforeEach(() => {
  window.localStorage.clear();
  vi.mocked(globalThis.fetch).mockClear();
});

afterEach(() => {
  cleanup();
});

describe('추천인 이벤트 — 포인트 보상 (양쪽 5,000P)', () => {
  it('추천인 코드로 가입하면 referredBy 가 기록되고 지도 체험은 30분 그대로이며 초대 시 referralCount 가 올라간다', () => {
    const now = Date.parse('2026-12-28T05:00:00.000Z');
    const res = signupWithTrial(
      emptyAccessRecord(),
      { email: 'friend@example.com', name: '친구', referralCode: 'pcl-ab12' },
      now,
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const rec = res.record;

    expect(REFERRAL_BONUS_POINTS).toBe(5000);
    expect(rec.referredBy).toBe('PCL-AB12');
    expect(rec.referralCode).toMatch(/^PCL-[A-Z0-9]{4}$/);
    expect(rec.referralCode).toBe(referralCodeFor(rec.account!.id));
    expect(rec.referralCount).toBe(0);
    expect('bonusMapUntil' in rec).toBe(false);

    // 지도 체험은 30분 그대로 — 30분이 지나면 잠긴다
    expect(deriveStatus(rec, now)).toBe('trial_active');
    expect(deriveStatus(rec, now + 31 * 60 * 1000)).toBe('trial_expired');

    // 초대 시뮬레이션 → 카운트 +1
    const next = simulateReferralInvite(rec);
    expect(next.referralCount).toBe(1);
    expect(deriveStatus(next, now + 31 * 60 * 1000)).toBe('trial_expired');

    // 형식이 틀린 추천인 코드는 거절
    expect(isValidReferralCode('PCL-AB12')).toBe(true);
    const bad = signupWithTrial(emptyAccessRecord(), { email: 'x@y.com', name: 'x', referralCode: 'ABC' }, now);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toContain('PCL-XXXX');
  });
});

describe('추천인 이벤트 — 화면 흐름', () => {
  it('회원가입 때 추천인 코드를 입력하면 5,000P 가 지급되고, 내정보에서 초대 테스트로 5,000P 를 더 받는다', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /회원가입하고 30분 무료 보기/ }));
    const dialog = await screen.findByRole('dialog');

    // 추천인 코드 입력칸 + 안내 문구
    expect(dialog.textContent).toContain('추천인 코드 (선택)');
    expect(dialog.textContent).toContain('입력 시 양쪽 5,000P 지급');

    fireEvent.change(within(dialog).getByLabelText('이메일'), { target: { value: 'ref@example.com' } });
    fireEvent.change(within(dialog).getByLabelText('이름 (닉네임)'), { target: { value: '규태' } });
    fireEvent.change(within(dialog).getByLabelText('비밀번호'), { target: { value: 'secret1' } });
    // 잘못된 형식은 통과하지 않는다
    fireEvent.change(within(dialog).getByLabelText('추천인 코드 (선택)'), { target: { value: 'ABC' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '가입하고 30분 무료 시작' }));
    expect(dialog.textContent).toContain('추천인 코드는 PCL-XXXX 형식이에요');

    fireEvent.change(within(dialog).getByLabelText('추천인 코드 (선택)'), { target: { value: 'pcl-ab12' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '가입하고 30분 무료 시작' }));

    await waitFor(() => expect(document.querySelector('.filter-summary')).not.toBeNull());
    const saved = JSON.parse(window.localStorage.getItem('pcline:access:v1') ?? '{}') as AccessRecord;
    expect(saved.referredBy).toBe('PCL-AB12');
    expect(saved.referralCode).toMatch(/^PCL-[A-Z0-9]{4}$/);
    expect('bonusMapUntil' in saved).toBe(false);

    // 가입 보상 5,000P · 기본 5,000P = 10,000P
    expect(window.localStorage.getItem('pcline:points:v1')).toBe('10000');
    expect(ledger()[0]).toMatchObject({ amount: 5000, reason: '추천인 가입 보상 +5,000P', balanceAfter: 10000 });

    // 상단 상태 바: 지도 체험은 30분 그대로 (추천인 혜택 D-day 없음)
    expect(text('.topbar')).toContain('무료 체험 중');
    expect(text('.topbar')).not.toContain('추천인');
    expect(text('.trial-bar')).toMatch(/무료 체험 (30:00|29:5\d) 남음/);
    expect(text('.trial-bar')).not.toContain('추천인');

    // 내정보 → 친구 초대 · 추천인 메뉴
    fireEvent.click(navButton(/^내정보/));
    await waitFor(() => expect(document.body.textContent).toContain('양쪽 5,000P'));
    fireEvent.click(screen.getByRole('button', { name: /친구 초대 · 추천인/ }));

    const card = await screen.findByRole('region', { name: '추천인 이벤트' });
    expect(card.textContent).toContain(saved.referralCode!);
    expect(card.textContent).toContain('초대 완료 0명');
    expect(card.textContent).toContain('누적 +0P');
    expect(card.textContent).toContain('추천인 코드 PCL-AB12 입력 완료');

    // 복사 버튼
    fireEvent.click(within(card).getByRole('button', { name: '복사' }));
    expect(within(card).getByRole('button', { name: '복사됨' })).toBeTruthy();

    // 초대 테스트 (+5,000P)
    fireEvent.click(within(card).getByRole('button', { name: /초대 테스트 \(\+5,000P\)/ }));
    await waitFor(() =>
      expect((JSON.parse(window.localStorage.getItem('pcline:access:v1') ?? '{}') as AccessRecord).referralCount).toBe(1),
    );
    expect(window.localStorage.getItem('pcline:points:v1')).toBe('15000');
    expect(ledger()[0]).toMatchObject({ amount: 5000, reason: '친구 초대 보상 +5,000P', balanceAfter: 15000 });

    await waitFor(() => expect(card.textContent).toContain('초대 완료 1명'));
    expect(card.textContent).toContain('누적 +5,000P');
    expect(text('.topbar')).toContain('무료 체험 중');
    expect(text('.trial-bar')).not.toContain('추천인');
  });
});
