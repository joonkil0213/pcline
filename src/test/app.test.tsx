import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';
import type { AccessRecord } from '../types';

function text(selector: string): string {
  return document.querySelector(selector)?.textContent ?? '';
}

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

beforeEach(() => {
  window.localStorage.clear();
  vi.mocked(globalThis.fetch).mockClear();
});

afterEach(() => {
  cleanup();
});

describe('지도 화면 — 잠금(비회원) 상태', () => {
  it('시·도 합계 배지 16개만 노출하고 개별 매장명은 보여 주지 않으며 매장 데이터를 요청하지 않는다', async () => {
    render(<App />);

    expect(await screen.findByRole('button', { name: /회원가입하고 30분 무료 보기/ })).toBeTruthy();
    await waitFor(() => expect(document.querySelectorAll('.region-badge').length).toBe(16));

    const grid = text('.region-grid');
    expect(grid).toContain('경기');
    expect(grid).toContain('4,877');
    expect(grid).toContain('서울');
    expect(grid).toContain('2,607');
    expect(grid).toContain('전남·광주');
    expect(grid).toContain('1,391');
    expect(grid).toContain('세종');

    expect(document.body.textContent ?? '').not.toContain('제우스 PC방');
    expect(document.querySelector('.filter-panel')).toBeNull();
    expect(document.querySelector('.locked-overlay')).not.toBeNull();

    const urls = vi.mocked(globalThis.fetch).mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.includes('pcbang_regions.json'))).toBe(true);
    expect(urls.some((u) => u.includes('pcbang_stores_compact.json'))).toBe(false);

    // 미리보기 지도(버블 16개)가 흐리게 뒤에 깔린다
    await waitFor(() => expect(document.querySelectorAll('.fb-bubble-sido').length).toBe(16));
    expect(document.querySelector('.map-layer.is-blurred')).not.toBeNull();
  });

  it('내정보는 간단한 메뉴 목록으로 열리고, 이용권 · 결제에서 6개 요금제가 보인다', async () => {
    render(<App />);
    fireEvent.click(navButton(/^내정보/));
    await waitFor(() => expect(document.body.textContent).toContain('미리보기 상태 전환'));
    for (const row of ['이용권 · 결제', '포인트 충전 · 내역', '친구 초대 · 추천인', '관심 매장 · 찜한 매물']) {
      expect(document.body.textContent).toContain(row);
    }
    expect(document.body.textContent).toContain('양쪽 5,000P');

    fireEvent.click(screen.getByRole('button', { name: /이용권 · 결제/ }));
    await waitFor(() => expect(document.body.textContent).toContain('지도 이용권'));
    for (const price of ['₩13,900', '₩49,000', '₩99,000', '₩267,000', '₩462,000', '₩780,000']) {
      expect(document.body.textContent).toContain(price);
    }
    expect(document.body.textContent).toContain('일 13,900원');
    expect(document.body.textContent).toContain('일 7,000원');
    expect(document.body.textContent).toContain('일 3,300원');
    expect(document.body.textContent).toContain('월 89,000원');
    expect(document.body.textContent).toContain('월 77,000원');
    expect(document.body.textContent).toContain('월 65,000원');
    expect(document.body.textContent).toContain('단기 이용권');
    expect(document.body.textContent).toContain('정기 이용권');
    // 잠금 상태에서는 매장 데이터를 여전히 요청하지 않는다
    const urls = vi.mocked(globalThis.fetch).mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.includes('pcbang_stores_compact.json'))).toBe(false);
  });
});

describe('회원가입 → 무료 30분 체험 → 미리보기 지도 드릴다운', () => {
  it('가입 즉시 30분 카운트다운이 시작되고 전체 매장·필터·핀·상세·찜·메모가 동작한다', async () => {
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: /회원가입하고 30분 무료 보기/ }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('회원가입하고 30분 무료로 보기');

    // 잘못된 입력 검증
    fireEvent.change(within(dialog).getByLabelText('이메일'), { target: { value: 'not-an-email' } });
    fireEvent.change(within(dialog).getByLabelText('이름 (닉네임)'), { target: { value: '규태' } });
    fireEvent.change(within(dialog).getByLabelText('비밀번호'), { target: { value: '123' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '가입하고 30분 무료 시작' }));
    expect(dialog.textContent).toContain('올바른 이메일 형식이 아니에요');
    expect(dialog.textContent).toContain('비밀번호는 6자 이상');

    // 정상 가입
    fireEvent.change(within(dialog).getByLabelText('이메일'), { target: { value: 'Guitae@Example.com' } });
    fireEvent.change(within(dialog).getByLabelText('비밀번호'), { target: { value: 'secret1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '가입하고 30분 무료 시작' }));

    await waitFor(() => expect(document.querySelector('.filter-summary')).not.toBeNull());
    expect(text('.filter-summary')).toContain('18,647');
    expect(text('.filter-summary')).toContain('좌표 표시 18,069곳');
    expect(document.querySelector('.locked-overlay')).toBeNull();

    // 상단 카운트다운 바 (MM:SS)
    expect(text('.trial-bar')).toMatch(/무료 체험 (30:00|29:5\d) 남음/);
    expect(text('.trial-bar')).toContain('이용권 보기');
    expect(document.querySelector('.trial-progress span')).not.toBeNull();

    // localStorage 저장 내용
    const saved = JSON.parse(window.localStorage.getItem('pcline:access:v1') ?? '{}') as AccessRecord;
    expect(saved.account?.name).toBe('규태');
    expect(saved.account?.email).toBe('guitae@example.com');
    expect(Date.parse(saved.trial_expires_at!) - Date.parse(saved.trial_started_at!)).toBe(1_800_000);
    expect(saved.trial_expires_at).toBe(new Date(Date.parse(saved.trial_started_at!) + 1_800_000).toISOString());

    // 미리보기 배너 · 매장 데이터 로드
    expect(document.body.textContent).toContain('카카오맵 JS 앱키 연결 전 미리보기 모드');
    const urls = vi.mocked(globalThis.fetch).mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.includes('pcbang_stores_compact.json'))).toBe(true);

    // 전국 시·도 버블 16개
    await waitFor(() => expect(document.querySelectorAll('.fb-bubble-sido').length).toBe(16));

    // 경기도 버블 클릭 → 31개 시·군·구 버블 + 카운트 갱신
    fireEvent.click(screen.getByRole('button', { name: /경기도 · 4,877곳/ }));
    await waitFor(() => expect(document.querySelectorAll('.fb-bubble-sgg').length).toBe(31));
    expect(text('.filter-summary')).toContain('4,877');
    expect(text('.filter-summary')).toContain('좌표 표시 4,710곳');
    expect(document.querySelectorAll('.fb-dots circle').length).toBeGreaterThan(4000);

    // 평택시 버블 클릭 → 개별 매장 핀 553개
    fireEvent.click(screen.getByRole('button', { name: /평택시 · 585곳/ }));
    await waitFor(() => expect(document.querySelectorAll('circle.fb-pin').length).toBe(553));
    expect(text('.filter-summary')).toContain('585');
    expect(text('.filter-summary')).toContain('좌표 표시 553곳');
    expect(text('.summary-missing')).toContain('32');

    // 핀 클릭 → 상세 시트
    fireEvent.click(document.querySelector('circle.fb-pin') as Element);
    await waitFor(() => expect(document.querySelector('.detail-sheet')).not.toBeNull());
    const sheet = document.querySelector('.detail-sheet') as HTMLElement;
    expect(sheet.querySelector('.detail-name')?.textContent).toBeTruthy();
    expect(sheet.textContent).toContain('평택시');
    expect(sheet.textContent).toContain('공공데이터 ID');

    // 찜 + 메모 자동 저장
    fireEvent.click(within(sheet).getByRole('button', { name: /관심 매장 찜하기/ }));
    expect(within(sheet).getByRole('button', { name: /관심 매장 찜 해제/ })).toBeTruthy();
    fireEvent.change(sheet.querySelector('textarea') as HTMLTextAreaElement, {
      target: { value: '사장님 연락처 메모' },
    });
    await waitFor(
      () => {
        const favs = JSON.parse(window.localStorage.getItem('pcline:favorites:v1') ?? '{}') as Record<
          string,
          { memo: string }
        >;
        const entry = Object.values(favs)[0];
        expect(entry?.memo).toBe('사장님 연락처 메모');
      },
      { timeout: 3000 },
    );

    // 상세 닫기
    fireEvent.click(within(sheet).getByRole('button', { name: '닫기' }));
    await waitFor(() => expect(document.querySelector('.detail-sheet')).toBeNull());

    // 내정보 > 관심 매장 · 찜한 매물에 찜·메모 표시 → 찜 해제
    fireEvent.click(navButton(/^내정보/));
    fireEvent.click(screen.getByRole('button', { name: /관심 매장 · 찜한 매물/ }));
    await waitFor(() => expect(document.querySelector('.fav-card')).not.toBeNull());
    expect(text('.fav-card')).toContain('평택시');
    expect(text('.fav-card')).toContain('사장님 연락처 메모');
    fireEvent.click(screen.getByRole('button', { name: /찜 해제/ }));
    await waitFor(() => expect(document.querySelector('.fav-card')).toBeNull());
    expect(document.body.textContent).toContain('아직 찜한 매장이 없어요');
  });

  it('검색으로 매장을 찾아 상세 정보(주소·좌석·면적·카카오맵 링크)를 연다', async () => {
    seedAccess();
    render(<App />);
    await waitFor(() => expect(document.querySelector('.filter-summary')).not.toBeNull());

    const input = screen.getByLabelText('매장명 또는 주소 검색');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '제우스' } });

    const item = await screen.findByRole('button', { name: /제우스 PC방 대학로점/ });
    fireEvent.click(item);

    await waitFor(() => expect(document.querySelector('.detail-sheet')).not.toBeNull());
    const sheet = document.querySelector('.detail-sheet') as HTMLElement;
    expect(sheet.querySelector('.detail-name')?.textContent).toBe('제우스 PC방 대학로점');
    expect(sheet.textContent).toContain('서울특별시 종로구 창경궁로 236');
    expect(sheet.textContent).toContain('94석');
    expect(sheet.textContent).toContain('253.75㎡');
    expect(sheet.textContent).toContain('2008.07.30');
    expect(sheet.querySelector('.cat-badge')?.textContent).toContain('일반');

    const hrefs = Array.from(sheet.querySelectorAll('a')).map((a) => a.getAttribute('href') ?? '');
    expect(hrefs.some((h) => h.startsWith('https://map.kakao.com/link/to/'))).toBe(true);
    expect(hrefs.some((h) => h.startsWith('https://map.kakao.com/link/roadview/37.582543,126.998768'))).toBe(true);
  });

  it('저장된 체험 기록이 남아 있으면 새로고침해도 30분 시계가 이어지고 바로 열람 상태로 시작한다', async () => {
    const now = Date.now();
    seedAccess({
      trial_started_at: new Date(now - 18 * 60 * 1000).toISOString(),
      trial_expires_at: new Date(now + 12 * 60 * 1000).toISOString(),
    });
    render(<App />);
    await waitFor(() => expect(document.querySelector('.filter-summary')).not.toBeNull());
    expect(text('.trial-bar')).toMatch(/무료 체험 (12:00|11:5\d) 남음/);
    expect(document.querySelector('.locked-overlay')).toBeNull();
  });
});

describe('이용권 탭 · 데모 컨트롤', () => {
  it('미리보기 상태 전환으로 비회원 ↔ 구독자 미리보기를 전환한다', async () => {
    render(<App />);
    fireEvent.click(navButton(/^내정보/));
    await waitFor(() => expect(document.body.textContent).toContain('미리보기 상태 전환'));
    expect(text('.acct-status')).toContain('비회원');

    fireEvent.click(screen.getByRole('button', { name: '구독 중' }));
    await waitFor(() => expect(text('.acct-status')).toContain('구독 중'));
    fireEvent.click(screen.getByRole('button', { name: /이용권 · 결제/ }));
    await waitFor(() => expect(text('.status-card')).toContain('구독 중'));

    fireEvent.click(screen.getByRole('button', { name: '내정보로 돌아가기' }));
    fireEvent.click(screen.getByRole('button', { name: '비회원' }));
    await waitFor(() => expect(text('.acct-status')).toContain('비회원'));
    fireEvent.click(screen.getByRole('button', { name: /이용권 · 결제/ }));
    await waitFor(() => expect(text('.status-card')).toContain('비회원'));
  });

  it('구독자 모드와 비회원 잠금을 전환하고 플랜 안내 모달에서 구독 상태를 볼 수 있다', async () => {
    render(<App />);
    fireEvent.click(navButton(/^내정보/));
    fireEvent.click(screen.getByRole('button', { name: /이용권 · 결제/ }));
    await waitFor(() => expect(document.body.textContent).toContain('지도 이용권'));

    // 플랜 구독하기 → 결제 연동 안내 모달
    fireEvent.click(screen.getByRole('button', { name: '12개월권 구독하기' }));
    const notice = await screen.findByRole('dialog');
    expect(notice.textContent).toContain('구독 결제 안내');
    expect(notice.textContent).toContain('결제 연동 준비 중');
    expect(notice.textContent).toContain('₩780,000');

    // 이 플랜으로 구독 상태 보기
    fireEvent.click(within(notice).getByRole('button', { name: /이 플랜으로 구독 상태 보기/ }));
    await waitFor(() => expect(text('.status-card')).toContain('구독 중'));
    expect(text('.status-card')).toContain('12개월권');

    // 지도 탭: 타이머 없이 열람, 상단 배지 '구독 중'
    fireEvent.click(navButton(/^PC방지도$/));
    await waitFor(() => expect(document.querySelector('.filter-summary')).not.toBeNull());
    expect(document.querySelector('.trial-bar')).toBeNull();
    expect(text('.topbar')).toContain('구독 중');

    // 비회원 잠금
    fireEvent.click(navButton(/^내정보/));
    fireEvent.click(screen.getByRole('button', { name: '비회원' }));
    await waitFor(() => expect(text('.acct-status')).toContain('비회원'));
    fireEvent.click(navButton(/^PC방지도$/));
    await waitFor(() => expect(document.querySelector('.locked-overlay')).not.toBeNull());
    expect(document.querySelector('.filter-panel')).toBeNull();

    // 체험 10초 남기기 → 카운트다운 바 등장
    fireEvent.click(navButton(/^내정보/));
    fireEvent.click(screen.getByRole('button', { name: '10초 남기기' }));
    await waitFor(() => expect(text('.acct-status')).toContain('무료 체험'));
    expect(text('.acct-status')).toMatch(/00:(09|10)/);
    fireEvent.click(navButton(/^PC방지도$/));
    await waitFor(() => expect(document.querySelector('.filter-summary')).not.toBeNull());
    expect(text('.trial-bar')).toMatch(/무료 체험 00:(09|10) 남음/);
    expect(document.querySelector('.trial-bar.is-urgent')).not.toBeNull();
  });

  it('무료 체험 30분이 끝나면 자동으로 다시 잠기고 만료 모달이 뜬다', async () => {
    const now = Date.now();
    seedAccess({
      trial_started_at: new Date(now - 1_798_200).toISOString(),
      trial_expires_at: new Date(now + 1_800).toISOString(),
    });
    render(<App />);

    await waitFor(() => expect(document.querySelector('.filter-summary')).not.toBeNull());
    expect(document.querySelector('.trial-bar')).not.toBeNull();

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeNull(), { timeout: 6000 });
    const modal = screen.getByRole('alertdialog');
    expect(modal.textContent).toContain('30분 무료 체험이 종료되었어요');
    expect(modal.textContent).toContain('₩99,000');
    expect(modal.textContent).toContain('₩780,000');

    // 자동 재잠금 — 필터·검색·상세 없음, 만료 안내 오버레이
    expect(document.querySelector('.filter-panel')).toBeNull();
    expect(document.querySelector('.trial-bar')).toBeNull();
    expect(document.querySelector('.locked-overlay')).not.toBeNull();
    expect(text('.locked-overlay')).toContain('30분 무료 체험이 종료되었어요');
    // 만료 상태에서는 회원가입 CTA 대신 이용권 보기
    expect(within(document.querySelector('.locked-overlay') as HTMLElement).queryByRole('button', { name: /회원가입하고 30분 무료 보기/ })).toBeNull();
    expect(within(document.querySelector('.locked-overlay') as HTMLElement).getByRole('button', { name: '이용권 보기' })).toBeTruthy();

    // 모달에서 이용권 보기 → 요금제 탭
    fireEvent.click(within(modal).getByRole('button', { name: '이용권 보기' }));
    await waitFor(() => expect(document.body.textContent).toContain('지도 이용권'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(text('.status-card')).toContain('무료 체험 종료');
  });

  it('만료된 체험 기록으로 새로고침하면 모달 없이 바로 잠금(체험 만료) 상태다', async () => {
    const now = Date.now();
    seedAccess({
      trial_started_at: new Date(now - 3_600_000).toISOString(),
      trial_expires_at: new Date(now - 1_800_000).toISOString(),
    });
    render(<App />);
    await waitFor(() => expect(document.querySelector('.locked-overlay')).not.toBeNull());
    expect(text('.locked-overlay')).toContain('30분 무료 체험이 종료되었어요');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(text('.topbar')).toContain('체험 종료');
    // 잠금 상태이므로 매장 JSON 을 요청하지 않는다
    const urls = vi.mocked(globalThis.fetch).mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.includes('pcbang_stores_compact.json'))).toBe(false);
  });
});
