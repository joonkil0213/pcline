import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';
import type { AccessRecord } from '../types';

function seedAccess(overrides: Partial<AccessRecord> = {}): AccessRecord {
  const now = Date.now();
  const record: AccessRecord = {
    account: {
      id: 'test-user',
      email: 'guitae@example.com',
      name: '규태',
      createdAt: new Date(now).toISOString(),
      demo: true,
    },
    trial_started_at: new Date(now).toISOString(),
    trial_expires_at: new Date(now + 30 * 60 * 1000).toISOString(),
    subscribed: false,
    planId: null,
    usedTrialEmails: ['guitae@example.com'],
    referralCode: 'PCL-TEST',
    referredBy: null,
    referralCount: 0,
    bonusMapUntil: null,
    ...overrides,
  };
  window.localStorage.setItem('pcline:access:v1', JSON.stringify(record));
  return record;
}

function navButton(name: RegExp): HTMLElement {
  const matches = screen.getAllByRole('button', { name });
  if (!matches.length) throw new Error(`nav button not found: ${name}`);
  return matches[0];
}

function fetchedUrls(): string[] {
  return vi.mocked(globalThis.fetch).mock.calls.map((c) => String(c[0]));
}

beforeEach(() => {
  window.localStorage.clear();
  vi.mocked(globalThis.fetch).mockClear();
});

afterEach(() => {
  cleanup();
});

describe('변동 공지 — 구독자 전용 접근 제어', () => {
  it('비회원은 공지사항의 집계만 보고 매장명·주소를 볼 수 없으며 전체 피드를 요청하지 않는다', async () => {
    render(<App />);
    fireEvent.click(navButton(/^게시판/));

    // 공지사항(전체 공개) — 집계 + 2026-12-27 기준 (공공데이터 로드 후)
    await screen.findByText(/최근 신규 인허가 PC방 50곳 반영 완료 \(2026-12-27 기준\)/);

    await waitFor(() =>
      expect(document.body.textContent ?? '').toMatch(
        /구독자 전용 변동 공지 · 최근 신규 인허가 50건 \/ 상호변경 0건 \/ 폐업 0건/,
      ),
    );
    expect(document.body.textContent).toContain('[데이터 업데이트] 최근 신규 인허가 PC방 50곳 반영 완료 (2026-12-27 기준)');
    expect(document.body.textContent).toContain('전국 PC방 신규 허가 · 상호변경 · 폐업 소식은 매일 업데이트됩니다.');
    expect(document.body.textContent).toContain('상세 내역과 지도 위치는 무료 30분 체험 또는 구독 회원 전용!');

    // 개별 매장명·주소는 절대 노출되지 않는다
    for (const name of ['리나PC', '뉴블랙PC카페 고덕시청점', '바다PC방']) {
      expect(document.body.textContent ?? '').not.toContain(name);
    }
    expect(document.querySelectorAll('.change-item').length).toBe(0);

    // 잠금 상태: 요약(집계)만 요청, 전체 피드·매장 목록 JSON 은 요청하지 않음
    const urls = fetchedUrls();
    expect(urls.some((u) => u.includes('pcbang_changes_summary.json'))).toBe(true);
    expect(urls.some((u) => u.includes('pcbang_changes.json'))).toBe(false);
    expect(urls.some((u) => u.includes('pcbang_stores_compact.json'))).toBe(false);

    // 회원가입 모달에도 같은 공지 하이라이트가 보인다
    fireEvent.click(screen.getAllByRole('button', { name: '회원가입하고 30분 무료로 보기' })[0]);
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('📢 신규 인허가 50곳 · 상호변경 자동 업데이트!');
    expect(dialog.textContent).toContain('지금 가입하시면 30분 동안 전국 18,647곳 지도와 변동 공지를 무료로 보실 수 있어요.');
    for (const name of ['리나PC', '뉴블랙PC카페 고덕시청점', '바다PC방']) {
      expect(dialog.textContent ?? '').not.toContain(name);
    }
  });

  it('무료 체험이 만료된 사용자도 집계만 보고 전체 피드를 요청하지 않는다', async () => {
    const now = Date.now();
    seedAccess({
      trial_started_at: new Date(now - 3_600_000).toISOString(),
      trial_expires_at: new Date(now - 1_800_000).toISOString(),
    });
    render(<App />);
    fireEvent.click(navButton(/^게시판/));

    await waitFor(() =>
      expect(document.body.textContent ?? '').toMatch(
        /구독자 전용 변동 공지 · 최근 신규 인허가 50건 \/ 상호변경 0건 \/ 폐업 0건/,
      ),
    );
    expect(document.body.textContent ?? '').not.toContain('리나PC');
    expect(document.querySelectorAll('.change-item').length).toBe(0);

    const urls = fetchedUrls();
    expect(urls.some((u) => u.includes('pcbang_changes_summary.json'))).toBe(true);
    expect(urls.some((u) => u.includes('pcbang_changes.json'))).toBe(false);
    expect(urls.some((u) => u.includes('pcbang_stores_compact.json'))).toBe(false);

    // 체험 만료 사용자는 이용권 안내 CTA
    const changesPanel = screen.getByRole('region', { name: '변동 공지' });
    expect(within(changesPanel).getByRole('button', { name: '이용권 보기' })).toBeTruthy();
  });

  it('무료 체험 중에는 전체 변동 공지를 보고, 필터와 "지도에서 보기"가 지도 핀으로 이동한다', async () => {
    seedAccess();
    render(<App />);
    fireEvent.click(navButton(/^게시판/));

    // 전체 피드 로드 — 매장명 표시
    await screen.findByText('리나PC');
    expect(document.body.textContent).toContain('신규 50 · 상호변경 0 · 폐업 0');
    expect(fetchedUrls().some((u) => u.includes('pcbang_changes.json'))).toBe(true);
    expect(document.querySelectorAll('.change-item').length).toBe(50);

    const filterGroup = screen.getByRole('group', { name: '변동 공지 필터' });

    // 상호 변경 필터 → 0건 안내
    fireEvent.click(within(filterGroup).getByRole('button', { name: /상호 변경/ }));
    await waitFor(() => expect(document.body.textContent).toContain('해당하는 변동 공지가 없어요'));
    expect(document.body.textContent ?? '').not.toContain('리나PC');

    // 신규 허가 필터 → 다시 표시
    fireEvent.click(within(filterGroup).getByRole('button', { name: /신규 허가/ }));
    await screen.findByText('리나PC');

    // 변동 항목 클릭 → 지도 탭으로 이동 + 스포트라이트 + 미리보기 지도 핀 1개
    fireEvent.click(screen.getByRole('button', { name: /신규 허가 리나PC 지도에서 보기/ }));

    await waitFor(() => expect(document.querySelector('.map-spotlight')).not.toBeNull());
    expect(document.querySelector('.map-spotlight')?.textContent).toContain('리나PC');
    expect(document.querySelector('.map-spotlight')?.textContent).toContain('변동 공지');
    expect((screen.getByLabelText('시·도 선택') as HTMLSelectElement).value).toBe('경기도');
    await waitFor(() => expect(document.querySelectorAll('circle.fb-pin').length).toBe(1), { timeout: 5000 });
  });
});
