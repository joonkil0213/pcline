import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';
import type { AccessRecord, PointLedgerEntry } from '../types';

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

function clickListingMain(fragment: string): void {
  const btn = Array.from(document.querySelectorAll('button.listing-main')).find((b) =>
    b.textContent?.includes(fragment),
  );
  if (!btn) throw new Error(`listing main button not found: ${fragment}`);
  fireEvent.click(btn);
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

describe('지도 탭 — 지도 / 목록 세그먼트', () => {
  it('지도 탭 안에서 목록(지역별)으로 전환했다가 지도로 돌아온다', async () => {
    render(<App />);
    await waitFor(() => expect(document.querySelector('.locked-overlay')).not.toBeNull());

    fireEvent.click(screen.getByRole('tab', { name: /목록/ }));
    await waitFor(() => expect(document.body.textContent).toContain('지역별 PC방 목록'));
    expect(document.querySelector('.locked-overlay')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: /^지도$/ }));
    await waitFor(() => expect(document.querySelector('.locked-overlay')).not.toBeNull());
  });
});

describe('직거래 매매 — 비회원 열람 · 필터 · 상세 · 지도 연계', () => {
  it('비회원도 매물을 보고 필터·검색할 수 있으며, 지도에서 보기는 30분 무료 체험을 안내한다', async () => {
    render(<App />);
    fireEvent.click(navButton(/^매매/));

    await screen.findByText('수원 인계동 1층 일반PC 급매');
    const martPage = document.querySelector('.market-page') as HTMLElement;
    expect(martPage.textContent).toContain('권리금 1,200만');
    expect(martPage.textContent).toContain('보 1,000 / 월 90');
    expect(martPage.textContent).toContain('22대');
    expect(martPage.textContent).toContain('22평');
    expect(martPage.textContent).toContain('일반 PC방');
    expect(martPage.textContent).toContain('성인 PC방');
    expect(martPage.textContent).toContain('양도');

    const filters = screen.getByRole('group', { name: '매물 필터' });
    // 급매 필터
    fireEvent.click(within(filters).getByRole('button', { name: '급매' }));
    expect(document.body.textContent).toContain('수원 인계동 1층 일반PC 급매');
    expect(document.body.textContent).not.toContain('오산 궐동 성인피시방 팝니다');

    // 성인 PC방 필터
    fireEvent.click(within(filters).getByRole('button', { name: '성인 PC방' }));
    expect(document.body.textContent).toContain('오산 궐동 성인피시방 팝니다');
    expect(document.body.textContent).not.toContain('수원 인계동 1층 일반PC 급매');

    // 전체 + 검색
    fireEvent.click(within(filters).getByRole('button', { name: '전체' }));
    const search = screen.getByLabelText('매물 제목·지역 검색');
    fireEvent.change(search, { target: { value: '양산' } });
    expect(document.body.textContent).toContain('양산 평산동 신규 PC');
    expect(document.body.textContent).not.toContain('수원 인계동 1층 일반PC 급매');
    fireEvent.click(screen.getByRole('button', { name: '매물 검색어 지우기' }));

    // 상세 시트
    clickListingMain('수원 인계동 1층 일반PC 급매');
    await waitFor(() => expect(document.querySelector('.listing-sheet')).not.toBeNull());
    const sheet = document.querySelector('.listing-sheet') as HTMLElement;
    expect(sheet.textContent).toContain('권리금');
    expect(sheet.textContent).toContain('1,200만');
    expect(sheet.textContent).toContain('PC 대수');
    expect(sheet.textContent).toContain('약 22평');
    expect(sheet.textContent).toContain('지도에서 보기');
    expect(sheet.textContent).toContain('1:1 쪽지 문의');
    expect(sheet.textContent).toContain('찜하기');

    // 비회원: 지도에서 보기 → 회원가입(30분 무료 체험) 안내 + 지도 탭 잠금 화면
    fireEvent.click(within(sheet).getByRole('button', { name: '지도에서 보기' }));
    const signupDialog = await screen.findByRole('dialog');
    expect(signupDialog.textContent).toContain('회원가입하고 30분 무료로 보기');
    expect(document.querySelector('.locked-overlay')).not.toBeNull();
    expect(document.querySelector('.listing-sheet')).toBeNull();

    // 잠금 상태이므로 매장 데이터 JSON 을 요청하지 않음
    const urls = vi.mocked(globalThis.fetch).mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.includes('pcbang_stores_compact.json'))).toBe(false);
    expect(urls.some((u) => u.includes('pcbang_changes.json'))).toBe(false);
  });

  it('무료 체험 중에는 "지도에서 보기"가 지도 탭으로 전환해 매물 위치를 강조 표시한다', async () => {
    seedAccess();
    render(<App />);
    await waitFor(() => expect(document.querySelector('.filter-summary')).not.toBeNull());

    fireEvent.click(navButton(/^매매/));
    await screen.findByText('오산 궐동 성인피시방 팝니다');
    clickListingMain('오산 궐동 성인피시방 팝니다');
    const sheet = await waitFor(() => {
      const el = document.querySelector('.listing-sheet') as HTMLElement | null;
      if (!el) throw new Error('listing sheet not ready');
      return el;
    });

    fireEvent.click(within(sheet).getByRole('button', { name: '지도에서 보기' }));
    await waitFor(() => expect(document.querySelector('.map-spotlight')).not.toBeNull());
    const spotlight = document.querySelector('.map-spotlight') as HTMLElement;
    expect(spotlight.textContent).toContain('매물 연계');
    expect(spotlight.textContent).toContain('오산 궐동 성인피시방 팝니다');
    expect(document.querySelector('.filter-summary')).not.toBeNull();
    expect(document.querySelector('.locked-overlay')).toBeNull();

    // 스포트라이트 닫기
    fireEvent.click(within(spotlight).getByRole('button', { name: '지도 표시 지우기' }));
    await waitFor(() => expect(document.querySelector('.map-spotlight')).toBeNull());
  });

  it('매물 등록 모달로 새 매물을 로컬 저장하고, 찜한 매물이 내정보에 보인다', async () => {
    render(<App />);
    fireEvent.click(navButton(/^매매/));
    await screen.findByText('수원 인계동 1층 일반PC 급매');

    fireEvent.click(screen.getByRole('button', { name: '매물 등록' }));
    const dialog = await screen.findByRole('dialog');

    // 제목 없이 제출 → 검증
    fireEvent.click(within(dialog).getByRole('button', { name: '매물 등록하기' }));
    expect(dialog.textContent).toContain('매물 제목을 입력해 주세요.');

    fireEvent.change(within(dialog).getByLabelText('매물 제목'), { target: { value: '테스트 매물 인계동' } });
    fireEvent.change(within(dialog).getByLabelText('지역 상세'), { target: { value: '인계동' } });
    fireEvent.change(within(dialog).getByLabelText('권리금 (만원)'), { target: { value: '1300' } });
    fireEvent.change(within(dialog).getByLabelText('월세 (만원)'), { target: { value: '85' } });
    fireEvent.change(within(dialog).getByLabelText('PC 대수'), { target: { value: '18' } });
    fireEvent.change(within(dialog).getByLabelText('평수'), { target: { value: '19' } });
    fireEvent.click(within(dialog).getByLabelText('급매로 표시'));
    fireEvent.click(within(dialog).getByRole('button', { name: '매물 등록하기' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await screen.findByText('테스트 매물 인계동');
    const saved = JSON.parse(window.localStorage.getItem('pcline:listings:v1') ?? '[]') as Array<{
      title: string;
      premium: number;
      urgent: boolean;
      region: string;
    }>;
    expect(saved).toHaveLength(1);
    expect(saved[0].title).toBe('테스트 매물 인계동');
    expect(saved[0].premium).toBe(1300);
    expect(saved[0].urgent).toBe(true);
    expect(saved[0].region).toBe('경기');

    // 찜하기 → localStorage + 내정보 찜한 매매 매물
    fireEvent.click(screen.getByRole('button', { name: '테스트 매물 인계동 찜하기' }));
    expect((screen.getByRole('button', { name: '테스트 매물 인계동 찜 해제' }) as HTMLButtonElement).getAttribute('aria-pressed')).toBe(
      'true',
    );
    const favIds = JSON.parse(window.localStorage.getItem('pcline:listing-favorites:v1') ?? '[]') as string[];
    expect(favIds).toHaveLength(1);

    fireEvent.click(navButton(/^내정보/));
    fireEvent.click(screen.getByRole('button', { name: /관심 매장 · 찜한 매물/ }));
    await waitFor(() => expect(document.body.textContent).toContain('찜한 매매 매물'));
    const favSection = screen.getByRole('region', { name: '찜한 매매 매물' });
    expect(favSection.textContent).toContain('테스트 매물 인계동');
    expect(favSection.textContent).toContain('권리금 1,300만');
    expect(favSection.textContent).toContain('보 1,000 / 월 85');
  });
});

describe('게시판 · 쪽지', () => {
  it('글쓰기 모달로 글을 등록하고 상세 보기를 연다', async () => {
    render(<App />);
    fireEvent.click(navButton(/^게시판/));
    await screen.findByText('요즘 인천지역 매물이 쏟아지는 이유가 뭘까요?');

    fireEvent.click(screen.getByRole('button', { name: '글쓰기' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('+ 글쓰기');

    fireEvent.click(within(dialog).getByRole('button', { name: '등록하기' }));
    expect(dialog.textContent).toContain('글 제목을 입력해 주세요.');

    fireEvent.change(within(dialog).getByLabelText('제목'), { target: { value: '테스트 글 제목' } });
    fireEvent.change(within(dialog).getByLabelText('내용'), { target: { value: '테스트 내용입니다.' } });
    fireEvent.change(within(dialog).getByLabelText('작성자'), { target: { value: '규태' } });
    fireEvent.change(within(dialog).getByLabelText('카테고리'), { target: { value: '장비·부품' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '등록하기' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await screen.findByText('테스트 글 제목');
    const saved = JSON.parse(window.localStorage.getItem('pcline:board-posts:v1') ?? '[]') as Array<{
      title: string;
      category: string;
      body: string;
    }>;
    expect(saved[0]).toMatchObject({ title: '테스트 글 제목', category: '장비·부품', body: '테스트 내용입니다.' });

    // 게시글 카테고리 필터
    const catGroup = screen.getByRole('group', { name: '게시판 카테고리 필터' });
    fireEvent.click(within(catGroup).getByRole('button', { name: '광고/홍보' }));
    expect(document.body.textContent).toContain('PC방 인테리어·창업·허가 한 번에 상담');
    expect(document.body.textContent).not.toContain('테스트 글 제목');
    fireEvent.click(within(catGroup).getByRole('button', { name: '전체' }));

    // 상세 보기
    fireEvent.click(screen.getByRole('button', { name: /테스트 글 제목/ }));
    const detail = await screen.findByRole('dialog', { name: /테스트 글 제목 글 상세/ });
    expect(detail.textContent).toContain('테스트 내용입니다.');
    expect(detail.textContent).toContain('규태');
    fireEvent.click(within(detail).getByRole('button', { name: '목록으로' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('매물 1:1 쪽지 문의로 스레드를 열고 메시지를 로컬 저장한다', async () => {
    render(<App />);
    fireEvent.click(navButton(/^매매/));
    await screen.findByText('수원 인계동 1층 일반PC 급매');

    // 새 스레드가 만들어지는 매물
    clickListingMain('수원 인계동 1층 일반PC 급매');
    const sheet = await waitFor(() => {
      const el = document.querySelector('.listing-sheet') as HTMLElement | null;
      if (!el) throw new Error('listing sheet not ready');
      return el;
    });
    fireEvent.click(within(sheet).getByRole('button', { name: '1:1 쪽지 문의' }));

    await waitFor(() => expect(document.querySelector('.chat-thread')).not.toBeNull());
    expect(document.querySelector('.chat-head-title')?.textContent).toContain('수원 인계동 1층 일반PC 급매');
    expect(document.body.textContent).toContain('아직 주고받은 쪽지가 없어요');

    const input = screen.getByLabelText('쪽지 내용 입력');
    fireEvent.change(input, { target: { value: '권리금 협의 가능한가요?' } });
    fireEvent.click(screen.getByRole('button', { name: '쪽지 전송' }));

    await waitFor(() => expect(document.querySelector('.chat-bubble.is-me')?.textContent).toContain('권리금 협의 가능한가요?'));
    const convs = JSON.parse(window.localStorage.getItem('pcline:messages:v1') ?? '[]') as Array<{
      listingTitle: string;
      messages: Array<{ fromMe: boolean; text: string }>;
    }>;
    const thread = convs.find((c) => c.listingTitle === '수원 인계동 1층 일반PC 급매');
    expect(thread?.messages.some((m) => m.fromMe && m.text === '권리금 협의 가능한가요?')).toBe(true);

    // 쪽지 목록으로 → 대화 목록에 표시
    fireEvent.click(screen.getByRole('button', { name: '쪽지 목록으로' }));
    await waitFor(() => expect(document.querySelectorAll('.thread-item').length).toBe(2));
    expect(document.body.textContent).toContain('수원 인계동 1층 일반PC 급매');
    expect(document.body.textContent).toContain('오산 궐동 성인피시방 팝니다');

    // 기존 시드 스레드 문의 (오산) — 판매자 인사말이 보임
    fireEvent.click(navButton(/^매매/));
    await screen.findByText('오산 궐동 성인피시방 팝니다');
    clickListingMain('오산 궐동 성인피시방 팝니다');
    const osanSheet = await waitFor(() => {
      const el = document.querySelector('.listing-sheet') as HTMLElement | null;
      if (!el) throw new Error('osan listing sheet not ready');
      return el;
    });
    fireEvent.click(within(osanSheet).getByRole('button', { name: '1:1 쪽지 문의' }));
    await waitFor(() =>
      expect(document.querySelector('.chat-thread')?.textContent).toContain(
        '안녕하세요! 권리금·시설 관련해서 편하게 쪽지 주세요.',
      ),
    );
  });
});

describe('구인구직 · 데모 포인트', () => {
  it('구인구직 필터·검색과 샘플 표시, 1:1 쪽지 지원/문의를 제공한다', async () => {
    render(<App />);
    fireEvent.click(navButton(/^구인구직/));

    await screen.findByText('수원 인계동 PC방 주말 알바 구합니다');
    expect(document.body.textContent).toContain('샘플 데이터');
    expect(document.body.textContent).toContain('직업안정법');
    expect(document.body.textContent).toContain('시급 12,000원');
    expect(document.body.textContent).toContain('월급 2,800,000원');

    const filters = screen.getByRole('group', { name: '구인구직 필터' });
    fireEvent.click(within(filters).getByRole('button', { name: '구직' }));
    expect(document.body.textContent).toContain('야간·주말 알바 자리 찾고 있어요 (용인·수지)');
    expect(document.body.textContent).not.toContain('수원 인계동 PC방 주말 알바 구합니다');

    fireEvent.click(within(filters).getByRole('button', { name: '매니저·점장' }));
    expect(document.body.textContent).toContain('PC방 매니저 경력 3년, 수도권 구직 중');
    expect(document.body.textContent).toContain('강남 역삼동 PC방 오전 매니저(점장) 모십니다');

    fireEvent.click(within(filters).getByRole('button', { name: '전체' }));
    const search = screen.getByLabelText('구인구직 지역·제목 검색');
    fireEvent.change(search, { target: { value: '부산' } });
    expect(document.body.textContent).toContain('부산 서면 PC방 평일 오후 알바');
    expect(document.body.textContent).not.toContain('수원 인계동 PC방 주말 알바 구합니다');
    fireEvent.click(screen.getByRole('button', { name: '구인구직 검색어 지우기' }));

    // 1:1 쪽지 지원/문의 → 쪽지 탭 스레드
    fireEvent.click(screen.getByRole('button', { name: '수원 인계동 PC방 주말 알바 구합니다 1:1 쪽지 지원/문의' }));
    await waitFor(() => expect(document.querySelector('.chat-thread')).not.toBeNull());
    expect(document.querySelector('.chat-head-title')?.textContent).toContain('수원 인계동 PC방 주말 알바 구합니다');
    expect(document.body.textContent).toContain('1:1 안심 쪽지 · 인계동 점주');

    fireEvent.change(screen.getByLabelText('쪽지 내용 입력'), { target: { value: '주말 알바 지원하고 싶습니다!' } });
    fireEvent.click(screen.getByRole('button', { name: '쪽지 전송' }));
    await waitFor(() =>
      expect(document.querySelector('.chat-bubble.is-me')?.textContent).toContain('주말 알바 지원하고 싶습니다!'),
    );
  });

  it('글 등록 시 포인트가 차감되고, 부족하면 충전 패키지로 데모 충전하며 내역이 기록된다', async () => {
    render(<App />);
    fireEvent.click(navButton(/^구인구직/));
    await screen.findByText('수원 인계동 PC방 주말 알바 구합니다');

    // 기본 보유 5,000P
    expect(window.localStorage.getItem('pcline:points:v1')).toBeNull();
    expect(document.querySelector('.points-chip')?.textContent).toContain('5,000P');

    fireEvent.click(screen.getByRole('button', { name: '글쓰기' }));
    let dialog = await screen.findByRole('dialog');

    // 기본: 구인 3,000P → 잔액 2,000P
    let summary = dialog.querySelector('.point-summary') as HTMLElement;
    expect(summary.textContent).toContain('5,000P');
    expect(summary.textContent).toContain('-3,000P');
    expect(summary.textContent).toContain('2,000P');
    expect(within(dialog).getByRole('button', { name: '3,000P 차감하고 등록하기' })).toBeTruthy();

    // 구직 1,000P
    fireEvent.change(within(dialog).getByLabelText('구분'), { target: { value: '구직' } });
    expect(within(dialog).getByRole('button', { name: '1,000P 차감하고 등록하기' })).toBeTruthy();
    summary = dialog.querySelector('.point-summary') as HTMLElement;
    expect(summary.textContent).toContain('-1,000P');
    expect(summary.textContent).toContain('4,000P');

    // 상단 강조 +2,000P → 구직 3,000P
    fireEvent.click(within(dialog).getByLabelText(/상단 강조/));
    expect(within(dialog).getByRole('button', { name: '3,000P 차감하고 등록하기' })).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText('제목'), { target: { value: '테스트 구직 글 (주말 알바 가능)' } });
    fireEvent.change(within(dialog).getByLabelText('지역'), { target: { value: '경기 수원시 인계동' } });
    fireEvent.change(within(dialog).getByLabelText('작성자'), { target: { value: '규태' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '3,000P 차감하고 등록하기' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await screen.findByText('테스트 구직 글 (주말 알바 가능)');
    expect(window.localStorage.getItem('pcline:points:v1')).toBe('2000');
    expect(ledger()[0]).toMatchObject({ amount: -3000, reason: '구직 글 등록', balanceAfter: 2000 });

    // 상단 강조 글이 맨 위에
    const firstJobTitle = document.querySelector('.job-card .job-title')?.textContent;
    expect(firstJobTitle).toBe('테스트 구직 글 (주말 알바 가능)');
    expect(document.querySelector('.job-card .job-highlight-badge')?.textContent).toBe('상단 강조');

    // 내정보 > 포인트 충전 · 내역: 보유 포인트 · 최근 내역 · 충전 패키지(1,000P 단위 보너스)
    fireEvent.click(navButton(/^내정보/));
    fireEvent.click(screen.getByRole('button', { name: /포인트 충전 · 내역/ }));
    const pointsSection = await waitFor(() => screen.getByRole('region', { name: '포인트 충전' }));
    expect(pointsSection.textContent).toContain('2,000P');
    expect(pointsSection.textContent).toContain('구직 글 등록');
    expect(pointsSection.textContent).toContain('-3,000P');
    expect(pointsSection.textContent).toContain('11,000P');
    expect(pointsSection.textContent).toContain('34,000P');
    expect(pointsSection.textContent).toContain('58,000P');
    expect(pointsSection.textContent).toContain('120,000P');
    expect(pointsSection.textContent).toContain('보너스 4,000P (13%)');
    expect(pointsSection.textContent).toContain('보너스 8,000P (16%)');
    expect(pointsSection.textContent).toContain('BEST');
    expect(pointsSection.textContent).toContain('충전하기');

    // 100,000원 충전 → +120,000P
    fireEvent.click(within(pointsSection).getByRole('button', { name: /100,000원 충전 → 120,000P/ }));
    await waitFor(() => expect(window.localStorage.getItem('pcline:points:v1')).toBe('122000'));
    expect(pointsSection.textContent).toContain('122,000P');
    expect(pointsSection.textContent).toContain('+120,000P');
    expect(ledger()[0].amount).toBe(120000);

    // 다시 2,000P 상태로 되돌려 부족 시나리오 검증 (로컬 포인트 2,000)
    window.localStorage.setItem('pcline:points:v1', '2000');
    cleanup();
    render(<App />);
    fireEvent.click(navButton(/^구인구직/));
    fireEvent.click(await screen.findByRole('button', { name: '글쓰기' }));
    dialog = await screen.findByRole('dialog');

    // 구인 3,000P > 2,000P → 부족 안내 + 제출 비활성화 + 충전 패키지
    expect(dialog.textContent).toContain('포인트가 부족해요');
    const submit = within(dialog).getByRole('button', { name: '3,000P 차감하고 등록하기' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    expect(within(dialog).getByRole('group', { name: '포인트 충전 패키지' }).textContent).toContain('120,000P');

    // 부족 안내 안의 10,000원 패키지 → +11,000P
    fireEvent.click(within(dialog).getByRole('button', { name: '10,000원 충전 11,000P' }));
    await waitFor(() => expect(window.localStorage.getItem('pcline:points:v1')).toBe('13000'));
    await waitFor(() => {
      const btn = within(dialog).getByRole('button', { name: '3,000P 차감하고 등록하기' }) as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
    });
    expect((dialog.querySelector('.point-summary') as HTMLElement).textContent).toContain('13,000P');
    expect(ledger()[0]).toMatchObject({ amount: 11000, balanceAfter: 13000 });
  });
});
