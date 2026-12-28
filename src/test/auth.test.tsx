import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';
import {
  ACCOUNTS_STORAGE_KEY,
  LOGIN_FAILED_ERROR,
  activateDemoSubscriber,
  clearToGuest,
  deriveStatus,
  emptyAccessRecord,
  findStoredAccount,
  loadAccounts,
  loginWithSavedAccount,
  registerStoredAccount,
  signupWithTrial,
  syncStoredAccount,
} from '../lib/access';
import type { AccessRecord } from '../types';

function text(selector: string): string {
  return document.querySelector(selector)?.textContent ?? '';
}

function navButton(name: RegExp): HTMLElement {
  const matches = screen.getAllByRole('button', { name });
  if (!matches.length) throw new Error(`nav button not found: ${name}`);
  return matches[0];
}

function topbar(): HTMLElement {
  return document.querySelector('.topbar') as HTMLElement;
}

beforeEach(() => {
  window.localStorage.clear();
  vi.mocked(globalThis.fetch).mockClear();
});

afterEach(() => {
  cleanup();
});

describe('계정 저장 · 로그인 (pcline:accounts:v1)', () => {
  it('비밀번호는 평문이 아닌 salted 해시로 저장하고, 오답은 거절하며, 정답이면 이전 상태·추천인 코드를 복원한다', () => {
    const now = Date.parse('2026-12-28T05:00:00.000Z');
    const res = signupWithTrial(
      emptyAccessRecord(),
      { email: 'Guitae@Example.com', name: '규태', referralCode: 'PCL-AB12' },
      now,
    );
    if (!res.ok) throw new Error('signup failed');
    const record = res.record;

    registerStoredAccount({ email: 'Guitae@Example.com', name: '규태', password: 'secret1', record });

    const raw = window.localStorage.getItem(ACCOUNTS_STORAGE_KEY) ?? '';
    expect(raw).not.toContain('secret1');
    const stored = JSON.parse(raw) as Array<{ email: string; passwordHash: string; record: AccessRecord }>;
    expect(stored).toHaveLength(1);
    expect(stored[0].email).toBe('guitae@example.com');
    expect(stored[0].passwordHash).not.toBe('secret1');
    expect(stored[0].record.referralCode).toBe(record.referralCode);
    expect(findStoredAccount('GUITAE@example.com')?.name).toBe('규태');

    // 로그아웃한 비회원 상태에서 오답·미가입 이메일은 같은 안내 문구로 거절
    const guest = clearToGuest(record);
    const wrong = loginWithSavedAccount(guest, { email: 'guitae@example.com', password: 'wrong-pw' });
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) expect(wrong.error).toBe(LOGIN_FAILED_ERROR);
    const unknown = loginWithSavedAccount(guest, { email: 'nobody@example.com', password: 'secret1' });
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.error).toBe(LOGIN_FAILED_ERROR);

    // 정답 → 계정·체험 시각·추천인 코드·입력한 추천인 코드가 그대로 복원
    const login = loginWithSavedAccount(guest, { email: 'GUITAE@example.com', password: 'secret1' });
    expect(login.ok).toBe(true);
    if (!login.ok) return;
    expect(login.record.account?.name).toBe('규태');
    expect(login.record.account?.email).toBe('guitae@example.com');
    expect(login.record.trial_expires_at).toBe(record.trial_expires_at);
    expect(login.record.referralCode).toBe(record.referralCode);
    expect(login.record.referredBy).toBe('PCL-AB12');
    expect(login.record.usedTrialEmails).toContain('guitae@example.com');
    expect(deriveStatus(login.record, now)).toBe('trial_active');
    expect(deriveStatus(login.record, now + 31 * 60 * 1000)).toBe('trial_expired');

    // 구독 상태로 바뀌면 스냅샷도 갱신되어 다시 로그인해도 구독 상태가 유지된다
    const subscribed = activateDemoSubscriber(record, now + 10_000, 'm12');
    syncStoredAccount(subscribed);
    const again = loginWithSavedAccount(guest, { email: 'guitae@example.com', password: 'secret1' });
    expect(again.ok).toBe(true);
    if (again.ok) {
      expect(again.record.subscribed).toBe(true);
      expect(again.record.planId).toBe('m12');
      expect(deriveStatus(again.record, now + 31 * 60 * 1000)).toBe('subscribed');
    }
  });
});

describe('로그인 · 로그아웃 화면 흐름', () => {
  it('회원가입 → 로그아웃(비회원 헤더) → 오답 로그인 오류 → 정답 로그인으로 상태 복원', async () => {
    render(<App />);

    // 비회원 헤더: 로그인(외곽선) · 회원가입(초록 버튼)
    expect(within(topbar()).getByRole('button', { name: '로그인' }).className).toContain('topbar-login');
    const signupBtn = within(topbar()).getByRole('button', { name: '회원가입' });
    expect(signupBtn.className).toContain('topbar-signup');

    // 회원가입 (추천인 코드 포함)
    fireEvent.click(signupBtn);
    let dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('회원가입하고 30분 무료로 보기');
    fireEvent.change(within(dialog).getByLabelText('이메일'), { target: { value: 'Guitae@Example.com' } });
    fireEvent.change(within(dialog).getByLabelText('이름 (닉네임)'), { target: { value: '규태' } });
    fireEvent.change(within(dialog).getByLabelText('비밀번호'), { target: { value: 'secret1' } });
    fireEvent.change(within(dialog).getByLabelText('추천인 코드 (선택)'), { target: { value: 'PCL-AB12' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '가입하고 30분 무료 시작' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(text('.topbar')).toContain('규태님');
    expect(text('.topbar')).toContain('무료 체험 중');

    const savedRecord = JSON.parse(window.localStorage.getItem('pcline:access:v1') ?? '{}') as AccessRecord;
    expect(loadAccounts()).toHaveLength(1);
    expect(loadAccounts()[0].email).toBe('guitae@example.com');
    expect(window.localStorage.getItem(ACCOUNTS_STORAGE_KEY) ?? '').not.toContain('secret1');

    // 내정보: 4개 메뉴 아래 조용한 로그아웃 버튼
    fireEvent.click(navButton(/^내정보/));
    await waitFor(() => expect(document.body.textContent).toContain('미리보기 상태 전환'));
    expect(document.querySelectorAll('.acct-menu .acct-menu-row').length).toBe(4);
    const logout = document.querySelector('.acct-logout') as HTMLElement;
    expect(logout.textContent).toBe('로그아웃');

    fireEvent.click(logout);
    await waitFor(() => expect(within(topbar()).getByRole('button', { name: '로그인' })).toBeTruthy());
    expect(within(topbar()).getByRole('button', { name: '회원가입' })).toBeTruthy();
    expect(text('.topbar')).not.toContain('무료 체험 중');
    expect(text('.acct-profile')).toContain('비회원');
    // 로그아웃해도 저장된 계정·포인트는 그대로 남는다
    expect(loadAccounts()).toHaveLength(1);
    expect(loadAccounts()[0].record.referralCode).toBe(savedRecord.referralCode);
    expect(window.localStorage.getItem('pcline:points:v1')).toBe('10000');

    // 헤더 '로그인' → 로그인 탭 모달
    fireEvent.click(within(topbar()).getByRole('button', { name: '로그인' }));
    dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('tab', { name: '로그인' }).getAttribute('aria-selected')).toBe('true');
    expect(dialog.textContent).toContain('로그인하기');

    // 오답 비밀번호 → 안내 문구, 모달 유지
    fireEvent.change(within(dialog).getByLabelText('이메일'), { target: { value: 'guitae@example.com' } });
    fireEvent.change(within(dialog).getByLabelText('비밀번호'), { target: { value: 'wrong-pw' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '로그인하기' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain(
      '가입된 이메일이 없거나 비밀번호가 맞지 않습니다.',
    );
    expect(screen.queryByRole('dialog')).not.toBeNull();

    // 정답 → 로그인 완료, 체험 중 상태와 추천인 코드 복원
    fireEvent.change(within(dialog).getByLabelText('비밀번호'), { target: { value: 'secret1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '로그인하기' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(text('.topbar')).toContain('규태님');
    expect(text('.topbar')).toContain('무료 체험 중');
    expect(text('.trial-bar')).toContain('무료 체험');
    const restored = JSON.parse(window.localStorage.getItem('pcline:access:v1') ?? '{}') as AccessRecord;
    expect(restored.account?.email).toBe('guitae@example.com');
    expect(restored.referralCode).toBe(savedRecord.referralCode);
    expect(restored.referredBy).toBe('PCL-AB12');
    expect(restored.trial_expires_at).toBe(savedRecord.trial_expires_at);
  });

  it('구독 상태로 전환한 계정은 로그아웃 후 다시 로그인해도 구독 상태가 그대로 복원된다', async () => {
    render(<App />);
    fireEvent.click(within(topbar()).getByRole('button', { name: '회원가입' }));
    let dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('이메일'), { target: { value: 'sub@example.com' } });
    fireEvent.change(within(dialog).getByLabelText('이름 (닉네임)'), { target: { value: '구독자' } });
    fireEvent.change(within(dialog).getByLabelText('비밀번호'), { target: { value: 'secret1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '가입하고 30분 무료 시작' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // 내정보 > 이용권 · 결제 > 12개월권 구독 상태로 전환
    fireEvent.click(navButton(/^내정보/));
    fireEvent.click(screen.getByRole('button', { name: /이용권 · 결제/ }));
    await waitFor(() => expect(document.body.textContent).toContain('지도 이용권'));
    fireEvent.click(screen.getByRole('button', { name: '12개월권 구독하기' }));
    const notice = await screen.findByRole('dialog');
    fireEvent.click(within(notice).getByRole('button', { name: /이 플랜으로 구독 상태 보기/ }));
    await waitFor(() => expect(text('.status-card')).toContain('구독 중'));
    expect(text('.topbar')).toContain('구독 중');

    // 로그아웃 → 비회원 헤더, 저장된 구독 스냅샷은 유지
    fireEvent.click(screen.getByRole('button', { name: '내정보로 돌아가기' }));
    fireEvent.click(await screen.findByRole('button', { name: '로그아웃' }));
    await waitFor(() => expect(within(topbar()).getByRole('button', { name: '로그인' })).toBeTruthy());
    expect(within(topbar()).getByRole('button', { name: '회원가입' })).toBeTruthy();
    expect(loadAccounts()[0].record.subscribed).toBe(true);
    expect(loadAccounts()[0].record.planId).toBe('m12');

    // 다시 로그인 → 구독 상태 복원
    fireEvent.click(within(topbar()).getByRole('button', { name: '로그인' }));
    dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('이메일'), { target: { value: 'sub@example.com' } });
    fireEvent.change(within(dialog).getByLabelText('비밀번호'), { target: { value: 'secret1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '로그인하기' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(text('.topbar')).toContain('구독자님');
    expect(text('.topbar')).toContain('구독 중');
    expect(document.querySelector('.trial-bar')).toBeNull();
    const restored = JSON.parse(window.localStorage.getItem('pcline:access:v1') ?? '{}') as AccessRecord;
    expect(restored.subscribed).toBe(true);
    expect(restored.planId).toBe('m12');
  });
});
