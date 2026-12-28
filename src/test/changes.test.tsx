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

function navButton(name: RegExp): HTMLElement {
  const matches = screen.getAllByRole('button', { name });
  if (!matches.length) throw new Error(`nav button not found: ${name}`);
  return matches[0];
}

function openPermitsTab(): HTMLElement {
  const tab = screen.getByRole('tab', { name: /신규 인허가/ });
  fireEvent.click(tab);
  return tab;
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

describe('PC방지도 > 신규 인허가 — 변동 공지 구독자 전용 접근 제어', () => {
  it('비회원은 PC방지도 > 신규 인허가에서 집계만 보고 매장명·주소를 볼 수 없으며 전체 피드를 요청하지 않는다', async () => {
    render(<App />);
    openPermitsTab();

    await waitFor(() =>
      expect(document.body.textContent ?? '').toMatch(
        /구독 회원 전용 · 신규 50 \/ 상호변경 0 \/ 폐업 0/,
      ),
    );

    // 세그먼트 배지와 잠금 안내 버튼
    expect(screen.getByRole('tab', { name: /신규 인허가/ }).textContent).toContain('50');
    const changesPanel = screen.getByRole('region', { name: '변동 공지' });
    expect(within(changesPanel).getByRole('button', { name: '30분 무료 체험' })).toBeTruthy();

    // 개별 매장명·주소는 절대 노출되지 않는다
    for (const name of ['리나PC', '뉴블랙PC카페 고덕시청점', '바다PC방']) {
      expect(document.body.textContent ?? '').not.toContain(name);
    }
    expect(document.querySelectorAll('.change-item').length).toBe(0);
    // 잠금 상태에서는 지역 필터 UI 자체가 없다 (지역별 집계·건수 누출 방지)
    expect(screen.queryByRole('group', { name: '변동 공지 지역 필터' })).toBeNull();
    expect(within(changesPanel).queryByLabelText('변동 공지 시·도 선택')).toBeNull();

    // 잠금 상태: 요약(집계)만 요청, 전체 피드·매장 목록 JSON 은 요청하지 않음
    const urls = fetchedUrls();
    expect(urls.some((u) => u.includes('pcbang_changes_summary.json'))).toBe(true);
    expect(urls.some((u) => u.includes('pcbang_changes.json'))).toBe(false);
    expect(urls.some((u) => u.includes('pcbang_stores_compact.json'))).toBe(false);

    // 세그먼트 안으로 옮겨져 오른쪽 '변동 공지' 바로가기 버튼과 게시판 탭 배지는 사라졌다
    expect(screen.queryByRole('button', { name: /변동 공지 바로가기/ })).toBeNull();
    expect(navButton(/^게시판/).textContent ?? '').not.toContain('50');
    expect(navButton(/^PC방지도/).textContent ?? '').not.toContain('50');

    // 게시판은 공지사항(전체 공개 집계) + 커뮤니티 글만 — 변동 공지 패널은 없다
    fireEvent.click(navButton(/^게시판/));
    await screen.findByText(/신규 인허가 PC방 50곳 반영 \(2026-12-27 기준\)/);
    expect(document.body.textContent).toContain('[데이터 업데이트] 신규 인허가 PC방 50곳 반영 (2026-12-27 기준)');
    expect(document.body.textContent).toContain('신규 허가·상호변경·폐업은 매일 업데이트됩니다');
    expect(document.body.textContent).toContain(
      '상세 내역과 지도 위치는 PC방지도 > 신규 인허가에서 무료 30분 체험 또는 구독 회원에게 열려 있습니다.',
    );
    expect(screen.queryByRole('region', { name: '변동 공지' })).toBeNull();
    for (const name of ['리나PC', '뉴블랙PC카페 고덕시청점', '바다PC방']) {
      expect(document.body.textContent ?? '').not.toContain(name);
    }
    expect(document.querySelectorAll('.change-item').length).toBe(0);

    // 회원가입 모달에도 같은 공지 하이라이트가 보인다
    fireEvent.click(screen.getAllByRole('button', { name: '회원가입하고 30분 무료로 보기' })[0]);
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('신규 인허가 50곳 · 상호변경 자동 업데이트');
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
    openPermitsTab();

    await waitFor(() =>
      expect(document.body.textContent ?? '').toMatch(
        /구독 회원 전용 · 신규 50 \/ 상호변경 0 \/ 폐업 0/,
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
    expect(within(changesPanel).queryByRole('group', { name: '변동 공지 지역 필터' })).toBeNull();
    expect(within(changesPanel).queryByLabelText('변동 공지 시·도 선택')).toBeNull();
  });

  it('무료 체험 중에는 전체 변동 공지를 보고, 필터와 "지도에서 보기"가 지도 핀으로 이동한다', async () => {
    seedAccess();
    render(<App />);
    openPermitsTab();

    // 전체 피드 로드 — 매장명 표시
    await screen.findByText('리나PC');
    expect(screen.getByRole('tab', { name: /신규 인허가/ }).getAttribute('aria-selected')).toBe('true');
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

    // 변동 항목 클릭 → PC방지도 > 지도 세그먼트로 전환 + 스포트라이트 + 미리보기 지도 핀 1개
    fireEvent.click(screen.getByRole('button', { name: /신규 허가 리나PC 지도에서 보기/ }));

    await waitFor(() => expect(document.querySelector('.map-spotlight')).not.toBeNull());
    expect(screen.getByRole('tab', { name: /^지도$/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: /신규 인허가/ }).getAttribute('aria-selected')).toBe('false');
    expect(document.querySelector('.map-spotlight')?.textContent).toContain('리나PC');
    expect(document.querySelector('.map-spotlight')?.textContent).toContain('변동 공지');
    expect((screen.getByLabelText('시·도 선택') as HTMLSelectElement).value).toBe('경기도');
    await waitFor(() => expect(document.querySelectorAll('circle.fb-pin').length).toBe(1), { timeout: 5000 });
  });

  it('구독·체험 중 변동 공지를 시·도/시·군·구로 좁히고, 칩 건수·빈 상태·초기화가 동작한다', async () => {
    seedAccess();
    render(<App />);
    openPermitsTab();
    await screen.findByText('리나PC');

    const filterGroup = screen.getByRole('group', { name: '변동 공지 필터' });
    const regionGroup = screen.getByRole('group', { name: '변동 공지 지역 필터' });
    const sidoSelect = within(regionGroup).getByLabelText('변동 공지 시·도 선택') as HTMLSelectElement;
    const sggSelect = within(regionGroup).getByLabelText('변동 공지 시·군·구 선택') as HTMLSelectElement;

    // 전국일 때 시·군·구 선택은 잠김 + 초기화 버튼 없음
    expect(sidoSelect.value).toBe('');
    expect(sggSelect.disabled).toBe(true);
    expect(within(regionGroup).queryByRole('button', { name: '초기화' })).toBeNull();
    expect(document.querySelectorAll('.change-item').length).toBe(50);

    // 시·도 선택 → 시·군·구 옵션 활성화 + 해당 시·도만 표시
    fireEvent.change(sidoSelect, { target: { value: '경기도' } });
    expect(sggSelect.disabled).toBe(false);
    expect(document.querySelectorAll('.change-item').length).toBe(20);
    expect(document.body.textContent).toContain('경기 · 20건');
    expect(document.body.textContent).not.toContain('황금PC랜드');

    // 시·군·구 선택 → 좁힌 결과와 칩 건수
    fireEvent.change(sggSelect, { target: { value: '광주시' } });
    expect(document.querySelectorAll('.change-item').length).toBe(3);
    expect(document.body.textContent).toContain('경기 · 광주시 · 3건');
    expect(document.body.textContent).not.toContain('리나PC');
    expect(within(filterGroup).getByRole('button', { name: /전체/ }).textContent).toContain('3');
    expect(within(filterGroup).getByRole('button', { name: /신규 허가/ }).textContent).toContain('3');

    // 다른 조건과 겹쳐 0건 → 지역 빈 상태 + 지역 초기화 버튼
    fireEvent.click(within(filterGroup).getByRole('button', { name: /상호 변경/ }));
    expect(document.body.textContent).toContain('선택한 지역에 변동 공지 내역이 없습니다.');
    expect(document.querySelectorAll('.change-item').length).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: '지역 초기화' }));
    expect(sidoSelect.value).toBe('');
    expect(sggSelect.disabled).toBe(true);
    expect(document.body.textContent).toContain('해당하는 변동 공지가 없어요');

    // 전체 칩으로 돌아오면 다시 50건
    fireEvent.click(within(filterGroup).getByRole('button', { name: /전체/ }));
    expect(document.querySelectorAll('.change-item').length).toBe(50);

    // 시·도만 고르고 초기화 텍스트 버튼으로 해제
    fireEvent.change(sidoSelect, { target: { value: '서울특별시' } });
    expect(document.querySelectorAll('.change-item').length).toBe(3);
    expect(document.body.textContent).toContain('서울 · 3건');
    fireEvent.click(within(regionGroup).getByRole('button', { name: '초기화' }));
    expect(document.querySelectorAll('.change-item').length).toBe(50);
  });
});
