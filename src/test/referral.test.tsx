import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';
import {
  DAY_MS,
  deriveStatus,
  emptyAccessRecord,
  getBonusRemainingMs,
  isValidReferralCode,
  referralCodeFor,
  signupWithTrial,
  simulateReferralInvite,
} from '../lib/access';
import { REFERRAL_BONUS_DAYS } from '../lib/constants';
import type { AccessRecord } from '../types';

function navButton(name: RegExp): HTMLElement {
  const matches = screen.getAllByRole('button', { name });
  if (!matches.length) throw new Error(`nav button not found: ${name}`);
  return matches[0];
}

function text(selector: string): string {
  return document.querySelector(selector)?.textContent ?? '';
}

beforeEach(() => {
  window.localStorage.clear();
  vi.mocked(globalThis.fetch).mockClear();
});

afterEach(() => {
  cleanup();
});

describe('추천인 이벤트 — 접근 상태 (지도 +3일)', () => {
  it('추천인 코드로 가입하면 3일 보너스가 기록되고, 30분 체험이 지나도 보너스 기간 동안 열람된다', () => {
    const now = Date.parse('2026-12-28T05:00:00.000Z');
    const res = signupWithTrial(
      emptyAccessRecord(),
      { email: 'friend@example.com', name: '친구', referralCode: 'pcl-ab12' },
      now,
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const rec = res.record;

    expect(REFERRAL_BONUS_DAYS).toBe(3);
    expect(rec.referredBy).toBe('PCL-AB12');
    expect(rec.referralCode).toMatch(/^PCL-[A-Z0-9]{4}$/);
    expect(rec.referralCode).toBe(referralCodeFor(rec.account!.id));
    expect(rec.referralCount).toBe(0);
    expect(rec.bonusMapUntil).toBe(new Date(now + REFERRAL_BONUS_DAYS * DAY_MS).toISOString());
    expect(getBonusRemainingMs(rec, now)).toBe(REFERRAL_BONUS_DAYS * DAY_MS);

    // 30분이 지나도 추천인 혜택 3일 동안은 열람 가능
    expect(deriveStatus(rec, now + 31 * 60 * 1000)).toBe('trial_active');
    expect(deriveStatus(rec, now + REFERRAL_BONUS_DAYS * DAY_MS - 1)).toBe('trial_active');
    expect(deriveStatus(rec, now + REFERRAL_BONUS_DAYS * DAY_MS)).toBe('trial_expired');

    // 초대 1명 시뮬레이션 → 카운트 +1, 기간 +3일 연장
    const next = simulateReferralInvite(rec, now + 1000);
    expect(next.referralCount).toBe(1);
    expect(Date.parse(next.bonusMapUntil!) - Date.parse(rec.bonusMapUntil!)).toBe(REFERRAL_BONUS_DAYS * DAY_MS);

    // 형식이 틀린 추천인 코드는 거절
    expect(isValidReferralCode('PCL-AB12')).toBe(true);
    const bad = signupWithTrial(emptyAccessRecord(), { email: 'x@y.com', name: 'x', referralCode: 'ABC' }, now);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toContain('PCL-XXXX');
  });
});

describe('추천인 이벤트 — 화면 흐름', () => {
  it('회원가입 모달에서 추천인 코드를 입력하면 상단 바에 D-3과 남은 시간이 뜨고, 내정보에서 초대 시뮬레이션으로 연장된다', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /회원가입하고 30분 무료 보기/ }));
    const dialog = await screen.findByRole('dialog');

    // 추천인 코드 입력칸 + 초록 알약 안내
    expect(dialog.textContent).toContain('추천인 코드 (선택)');
    expect(dialog.textContent).toContain('🎁 입력 시 나도 친구도 지도 3일 무료!');
    expect(dialog.textContent).toContain('데모 환경에서는 PCL-XXXX 형식의 아무 코드나 입력하면');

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
    expect(Date.parse(saved.bonusMapUntil!) - Date.parse(saved.trial_started_at!)).toBe(
      REFERRAL_BONUS_DAYS * DAY_MS,
    );

    // 상단 상태 바: 추천인 혜택 D-3 / 남은 시간
    expect(text('.topbar')).toContain('추천인 혜택 D-3');
    expect(text('.trial-bar')).toContain('추천인 혜택 D-3');
    expect(text('.trial-bar')).toContain('남은 시간');
    expect(text('.trial-bar')).toMatch(/7[12]:\d\d:\d\d/);

    // 내정보 > 추천인 이벤트 카드
    fireEvent.click(navButton(/^내정보/));
    const card = await screen.findByRole('region', { name: '추천인 이벤트' });
    expect(card.textContent).toContain(saved.referralCode!);
    expect(card.textContent).toContain('초대 완료 0명');
    expect(card.textContent).toContain('누적 +0일');
    expect(card.textContent).toContain('추천인 코드 PCL-AB12 입력 완료');
    expect(card.textContent).toContain('추천인 혜택 D-3');

    // 복사 버튼
    fireEvent.click(within(card).getByRole('button', { name: '복사' }));
    expect(within(card).getByRole('button', { name: '복사됨' })).toBeTruthy();

    // 추천 1명 초대 시뮬레이션 (+3일)
    fireEvent.click(within(card).getByRole('button', { name: /추천 1명 초대 시뮬레이션 \(\+3일\)/ }));
    await waitFor(() =>
      expect((JSON.parse(window.localStorage.getItem('pcline:access:v1') ?? '{}') as AccessRecord).referralCount).toBe(1),
    );
    const saved2 = JSON.parse(window.localStorage.getItem('pcline:access:v1') ?? '{}') as AccessRecord;
    expect(Date.parse(saved2.bonusMapUntil!) - Date.parse(saved.bonusMapUntil!)).toBe(REFERRAL_BONUS_DAYS * DAY_MS);

    await waitFor(() => expect(card.textContent).toContain('초대 완료 1명'));
    expect(card.textContent).toContain('누적 +3일');
    expect(text('.topbar')).toContain('추천인 혜택 D-6');
    expect(text('.trial-bar')).toContain('추천인 혜택 D-6');
  });
});
