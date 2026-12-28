import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';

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

describe('배너 광고 슬롯 · 광고 문의 모달', () => {
  it('매매 화면 상단 배너에서 광고 문의 모달을 열어 요금을 확인하고 문의를 접수한다', async () => {
    render(<App />);
    fireEvent.click(navButton(/^매매/));
    await screen.findByText('수원 인계동 1층 일반PC 급매');

    const banner = screen.getByRole('region', { name: '배너 광고 문의' });
    expect(banner.textContent).toContain('AD');
    expect(banner.textContent).toContain('PC방 인테리어·중고장비·프랜차이즈 배너 광고 문의');
    expect(banner.textContent).toContain('상단 배너 오픈 특가 월 10만원');

    fireEvent.click(within(banner).getByRole('button', { name: /문의하기/ }));
    const dialog = await screen.findByRole('dialog', { name: '광고 문의' });
    expect(dialog.textContent).toContain('상단 고정 배너');
    expect(dialog.textContent).toContain('매매 · 게시판 상단');
    expect(dialog.textContent).toContain('오픈 특가');
    expect(dialog.textContent).toContain('월 100,000원');
    expect(dialog.textContent).toContain('정상가 150,000원');
    expect(dialog.textContent).toContain('하단 고정 배너');
    expect(dialog.textContent).toContain('게시판 · 구인구직');
    expect(dialog.textContent).toContain('월 70,000원');

    // 상단 배너에서 열면 희망 위치 기본값은 상단 배너
    expect((within(dialog).getByLabelText('희망 위치') as HTMLSelectElement).value).toBe('top');

    // 업체명 없이 제출 → 안내
    fireEvent.click(within(dialog).getByRole('button', { name: '광고 문의 접수하기' }));
    expect(within(dialog).getByRole('alert').textContent).toContain('업체명을 입력해 주세요.');

    // 업체명만 입력하고 제출 → 연락처 안내
    fireEvent.change(within(dialog).getByLabelText('업체명'), { target: { value: '피시월드 인테리어' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '광고 문의 접수하기' }));
    expect(within(dialog).getByRole('alert').textContent).toContain('연락처를 입력해 주세요.');

    // 모두 입력하고 접수
    fireEvent.change(within(dialog).getByLabelText('연락처 (전화 또는 이메일)'), { target: { value: '010-1234-5678' } });
    fireEvent.change(within(dialog).getByLabelText('희망 위치'), { target: { value: 'both' } });
    fireEvent.change(within(dialog).getByLabelText('간단 문의 내용'), {
      target: { value: '상단·하단 배너 한 달 노출 문의드립니다.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: '광고 문의 접수하기' }));

    await waitFor(() =>
      expect(dialog.textContent).toContain('광고 문의가 접수되었습니다. 담당자 확인 후 연락드리겠습니다.'),
    );

    const saved = JSON.parse(window.localStorage.getItem('pcline:ad-inquiries:v1') ?? '[]') as Array<{
      company: string;
      contact: string;
      slot: string;
      message: string;
      createdAt: string;
    }>;
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      company: '피시월드 인테리어',
      contact: '010-1234-5678',
      slot: 'both',
      message: '상단·하단 배너 한 달 노출 문의드립니다.',
    });
    expect(saved[0].createdAt).toBeTruthy();

    // 확인 → 모달 닫힘
    fireEvent.click(within(dialog).getByRole('button', { name: '확인' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('게시판·구인구직에는 하단 배너가 노출되고, 지도 화면에는 배너를 두지 않는다', async () => {
    render(<App />);

    // 지도 탭(잠금 상태)에는 배너가 없다
    await waitFor(() => expect(document.querySelector('.locked-overlay')).not.toBeNull());
    expect(screen.queryByRole('region', { name: '배너 광고 문의' })).toBeNull();
    expect(document.querySelector('.map-stage .ad-banner-slot')).toBeNull();

    // PC방지도 > 신규 인허가 세그먼트에도 배너를 두지 않는다
    fireEvent.click(screen.getByRole('tab', { name: /신규 인허가/ }));
    await screen.findByRole('region', { name: '변동 공지' });
    expect(screen.queryByRole('region', { name: '배너 광고 문의' })).toBeNull();

    // 게시판: 공지사항과 게시판 글 사이에 노출 — 변동 공지 패널은 PC방지도 > 신규 인허가로 이동
    fireEvent.click(navButton(/^게시판/));
    await screen.findByText('요즘 인천지역 매물이 쏟아지는 이유가 뭘까요?');
    const boardBanner = screen.getByRole('region', { name: '배너 광고 문의' });
    expect(boardBanner.textContent).toContain('PC방 인테리어·중고장비·프랜차이즈 배너 광고 문의');
    expect(boardBanner.textContent).toContain('하단 배너 오픈 특가 월 7만원');
    const notice = document.querySelector('.notice-board') as HTMLElement;
    const posts = document.querySelector('.board-section') as HTMLElement;
    expect(notice.compareDocumentPosition(boardBanner) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(boardBanner.compareDocumentPosition(posts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.querySelector('.changes-panel')).toBeNull();

    // 구인구직: 하단 배너 문구 + 모달의 희망 위치 기본값이 하단 배너
    fireEvent.click(navButton(/^구인구직/));
    await screen.findByText('수원 인계동 PC방 주말 알바 구합니다');
    const jobsBanner = screen.getByRole('region', { name: '배너 광고 문의' });
    expect(jobsBanner.textContent).toContain('하단 배너 오픈 특가 월 7만원');

    fireEvent.click(within(jobsBanner).getByRole('button', { name: /문의하기/ }));
    const dialog = await screen.findByRole('dialog', { name: '광고 문의' });
    expect((within(dialog).getByLabelText('희망 위치') as HTMLSelectElement).value).toBe('bottom');

    // 배경(또는 닫기)으로 닫기
    fireEvent.click(within(dialog).getByRole('button', { name: '닫기' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
