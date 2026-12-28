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
    ...overrides,
  };
  window.localStorage.setItem('pcline:access:v1', JSON.stringify(record));
  return record;
}

beforeEach(() => {
  window.localStorage.clear();
  vi.mocked(globalThis.fetch).mockClear();
});

afterEach(() => {
  cleanup();
});

async function selectSeoulGangbuk(): Promise<void> {
  await waitFor(() => expect(document.querySelector('.filter-summary')).not.toBeNull());
  const sido = screen.getByLabelText('시·도 선택') as HTMLSelectElement;
  const sgg = screen.getByLabelText('시·군·구 선택') as HTMLSelectElement;
  fireEvent.change(sido, { target: { value: '서울특별시' } });
  await waitFor(() => expect(sgg.disabled).toBe(false));
  fireEvent.change(sgg, { target: { value: '3080000' } });
  await waitFor(() => expect(document.querySelector('.filter-summary')?.textContent).toContain('327곳'));
  expect(document.querySelector('.filter-summary')?.textContent).toContain('좌표 표시 321곳');
}

describe('지도 필터 → 목록: 실제 매장 목록 보기', () => {
  it('서울 강북구 필터 후 목록으로 전환하면 매장 행이 50곳씩 보이고, 더 보기·상세 시트·전체 지역 보기가 동작한다', async () => {
    seedAccess();
    render(<App />);
    await selectSeoulGangbuk();

    // 지도 필터 요약 바의 "필터 결과 327곳 목록 보기" → 목록 탭의 실제 매장 목록
    fireEvent.click(screen.getByRole('button', { name: /필터 결과 327곳 목록 보기/ }));

    await waitFor(() => expect(document.querySelectorAll('.filtered-store-row').length).toBe(50));
    const page = document.querySelector('.store-list-page') as HTMLElement;
    expect(page.textContent).toContain('매장 목록');
    expect(page.textContent).toContain('서울 · 강북구');
    expect(page.textContent).toContain('327곳');
    expect(page.textContent).toContain('탑 인터월드');
    expect(page.querySelector('.filtered-store-row .mini-badge')?.textContent).toBe('일반');

    // 50곳씩 더 보기
    fireEvent.click(within(page).getByRole('button', { name: /더 보기/ }));
    expect(document.querySelectorAll('.filtered-store-row').length).toBe(100);
    expect(within(page).getByRole('button', { name: /더 보기/ }).textContent).toContain('227곳 남음');

    // 행 클릭 → 기존 매장 상세 시트
    fireEvent.click(screen.getByRole('button', { name: '탑 인터월드 매장 상세 보기' }));
    await waitFor(() => expect(document.querySelector('.detail-sheet')).not.toBeNull());
    const sheet = document.querySelector('.detail-sheet') as HTMLElement;
    expect(sheet.querySelector('.detail-name')?.textContent).toBe('탑 인터월드');
    expect(sheet.textContent).toContain('서울특별시 강북구 도봉로 41-1');
    fireEvent.click(within(sheet).getByRole('button', { name: '닫기' }));
    await waitFor(() => expect(document.querySelector('.detail-sheet')).toBeNull());

    // 전체 지역 보기 → 16 시·도 / 230 시·군·구 집계 화면, 다시 필터 결과 목록으로 복귀
    fireEvent.click(screen.getByRole('button', { name: '전체 지역 보기' }));
    await waitFor(() => expect(document.body.textContent).toContain('지역별 PC방 목록'));
    expect(document.querySelectorAll('.filtered-store-row').length).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: /필터 결과 327곳 목록 보기/ }));
    await waitFor(() => expect(document.querySelectorAll('.filtered-store-row').length).toBe(50));

    // 지도로 돌아갔다가 다시 목록 → 필터가 걸려 있으면 자동으로 매장 목록
    fireEvent.click(screen.getByRole('tab', { name: /^지도$/ }));
    await waitFor(() => expect(document.querySelector('.filter-summary')).not.toBeNull());
    fireEvent.click(screen.getByRole('tab', { name: /목록/ }));
    await waitFor(() => expect(document.querySelectorAll('.filtered-store-row').length).toBe(50));

    // 초기화 → 지역 집계 화면
    fireEvent.click(screen.getByRole('button', { name: '초기화' }));
    await waitFor(() => expect(document.body.textContent).toContain('지역별 PC방 목록'));
    expect(document.querySelectorAll('.filtered-store-row').length).toBe(0);
  });

  it('"좌표 없음 6곳"을 누르면 좌표 없는 매장 6곳만 목록으로 보여 주고, 비회원은 지역 필터·매장 행을 볼 수 없다', async () => {
    seedAccess();
    render(<App />);
    await selectSeoulGangbuk();

    fireEvent.click(screen.getByRole('button', { name: '좌표 없음 6곳 목록으로 보기' }));
    await waitFor(() => expect(document.querySelectorAll('.filtered-store-row').length).toBe(6));
    const page = document.querySelector('.store-list-page') as HTMLElement;
    expect(page.textContent).toContain('좌표 없음만');
    expect(page.textContent).toContain('6곳');
    expect(page.querySelectorAll('.filtered-store-row .filtered-store-nocoord').length).toBe(6);

    cleanup();

    // 비회원: 목록 탭은 지역별 집계만, 매장 행·필터 없음
    window.localStorage.clear();
    render(<App />);
    await waitFor(() => expect(document.querySelector('.locked-overlay')).not.toBeNull());
    fireEvent.click(screen.getByRole('tab', { name: /목록/ }));
    await waitFor(() => expect(document.body.textContent).toContain('지역별 PC방 목록'));
    expect(document.querySelectorAll('.filtered-store-row').length).toBe(0);
    expect(document.querySelector('.filter-panel')).toBeNull();
  });
});
