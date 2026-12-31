import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';
import type { AccessRecord } from '../types';
import {
  PRINT_NOTICE_TITLE,
  WATERMARK_GUEST_TEXT,
  buildWatermarkText,
  formatWatermarkTimestamp,
  isBlockedShortcut,
  isEditableTarget,
  maskEmail,
  maskPhone,
} from '../lib/protection';

function seedAccess(overrides: Partial<AccessRecord> = {}): AccessRecord {
  const now = Date.now();
  const record: AccessRecord = {
    account: {
      id: 'user-abc123',
      email: 'guitae@example.com',
      name: '규태',
      createdAt: new Date(now).toISOString(),
      demo: false,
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

function pageWatermark(): HTMLElement | null {
  return document.querySelector('.app-main-wrap > .watermark-overlay');
}

beforeEach(() => {
  window.localStorage.clear();
  vi.mocked(globalThis.fetch).mockClear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/* ───────────────────────── 순수 유틸리티 ───────────────────────── */

describe('유출 방지 유틸리티', () => {
  it('워터마크 문구 — 비회원은 PCLINE · 무단 복제 금지, 회원은 마스킹 식별자 · 계정 ID · 날짜시각', () => {
    const at = new Date(2026, 11, 31, 14, 45);
    expect(buildWatermarkText(null, at)).toBe(WATERMARK_GUEST_TEXT);
    expect(WATERMARK_GUEST_TEXT).toBe('PCLINE · 무단 복제 금지');

    const account = {
      id: 'user-abc123',
      email: 'guitae@example.com',
      name: '규태',
      createdAt: at.toISOString(),
      demo: false,
    };
    expect(buildWatermarkText(account, at)).toBe('gu***@ex***.com · user-abc123 · 2026-12-31 14:45');
    // 전화번호가 있으면 마스킹 전화번호를 식별자로 쓴다
    expect(buildWatermarkText(account, at, '010-3333-6024')).toBe('010-****-6024 · user-abc123 · 2026-12-31 14:45');
    // 긴 계정 ID 는 줄여 표시
    expect(buildWatermarkText({ ...account, id: 'user-m9z5x1-12345678-abcdef' }, at)).toContain('user-m9z5x1-1234…');
    expect(formatWatermarkTimestamp(new Date(2026, 0, 5, 9, 7))).toBe('2026-01-05 09:07');
    expect(maskEmail('guitae@example.com')).toBe('gu***@ex***.com');
    expect(maskPhone('010-3333-6024')).toBe('010-****-6024');
  });

  it('입력 요소(input · textarea · contenteditable)만 복사·우클릭 예외로 판별한다', () => {
    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const div = document.createElement('div');
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    const inner = document.createElement('span');
    editable.appendChild(inner);

    expect(isEditableTarget(input)).toBe(true);
    expect(isEditableTarget(textarea)).toBe(true);
    expect(isEditableTarget(inner)).toBe(true);
    expect(isEditableTarget(div)).toBe(false);
    expect(isEditableTarget(document)).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });

  it('차단 단축키 목록 — PrintScreen · F12 · Ctrl/Cmd+P·S(Shift 포함) · Ctrl/Cmd+Shift+I/J/C · Ctrl/Cmd+U', () => {
    expect(isBlockedShortcut({ key: 'PrintScreen' })).toBe(true);
    expect(isBlockedShortcut({ key: 'F12' })).toBe(true);
    expect(isBlockedShortcut({ key: 'p', ctrlKey: true })).toBe(true);
    expect(isBlockedShortcut({ key: 'P', metaKey: true })).toBe(true);
    expect(isBlockedShortcut({ key: 's', ctrlKey: true })).toBe(true);
    expect(isBlockedShortcut({ key: 'S', ctrlKey: true, shiftKey: true })).toBe(true);
    expect(isBlockedShortcut({ key: 'S', metaKey: true, shiftKey: true })).toBe(true);
    expect(isBlockedShortcut({ key: 'I', ctrlKey: true, shiftKey: true })).toBe(true);
    expect(isBlockedShortcut({ key: 'i', metaKey: true, shiftKey: true })).toBe(true);
    expect(isBlockedShortcut({ key: 'j', ctrlKey: true, shiftKey: true })).toBe(true);
    expect(isBlockedShortcut({ key: 'u', ctrlKey: true })).toBe(true);

    expect(isBlockedShortcut({ key: 'p' })).toBe(false);
    expect(isBlockedShortcut({ key: 's', shiftKey: true })).toBe(false);
    expect(isBlockedShortcut({ key: 'i', ctrlKey: true })).toBe(false);
    expect(isBlockedShortcut({ key: 'c', ctrlKey: true })).toBe(false);
    expect(isBlockedShortcut({ key: 'Escape' })).toBe(false);
  });
});

/* ───────────────────────── 워터마크 오버레이 ───────────────────────── */

describe('동적 워터마크 오버레이', () => {
  it('비회원 화면에도 "PCLINE · 무단 복제 금지" 워터마크가 본문 위에 깔리고 잠금 화면 조작을 막지 않는다', async () => {
    render(<App />);
    await screen.findByRole('button', { name: /회원가입하고 30분 무료 보기/ });

    const wm = pageWatermark();
    expect(wm).not.toBeNull();
    expect(wm?.getAttribute('data-watermark-text')).toBe('PCLINE · 무단 복제 금지');
    expect(wm?.getAttribute('aria-hidden')).toBe('true');
    expect(wm?.textContent).toContain(WATERMARK_GUEST_TEXT);
    expect(wm?.querySelectorAll('.watermark-text').length).toBeGreaterThan(10);

    // 워터마크 아래의 잠금 화면 버튼은 정상 클릭된다 (오버레이는 pointer-events: none)
    fireEvent.click(screen.getByRole('button', { name: /회원가입하고 30분 무료 보기/ }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('로그인·체험 회원 워터마크는 마스킹 이메일 · 계정 ID · 날짜시각을 표시하고 지도 · 목록 · 신규 인허가 · 매매 · 상세 시트를 덮는다', async () => {
    seedAccess();
    render(<App />);
    await waitFor(() => expect(document.querySelector('.filter-summary')).not.toBeNull());

    const wmText = pageWatermark()?.getAttribute('data-watermark-text') ?? '';
    expect(wmText).toMatch(/^gu\*\*\*@ex\*\*\*\.com · user-abc123 · \d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    // 날짜는 오늘 날짜와 같다
    expect(wmText).toContain(formatWatermarkTimestamp(new Date()).slice(0, 10));

    // 목록
    fireEvent.click(screen.getByRole('tab', { name: /목록/ }));
    await waitFor(() => expect(document.querySelector('.map-tab-scroll')).not.toBeNull());
    expect(pageWatermark()).not.toBeNull();

    // 신규 인허가
    fireEvent.click(screen.getByRole('tab', { name: /신규 인허가/ }));
    await waitFor(() => expect(document.querySelector('.map-tab-scroll')).not.toBeNull());
    expect(pageWatermark()).not.toBeNull();

    // 매매
    fireEvent.click(navButton(/^매매/));
    await waitFor(() => expect(document.querySelector('.listing-card')).not.toBeNull());
    expect(pageWatermark()).not.toBeNull();

    // 매물 상세 시트
    fireEvent.click(document.querySelector('button.listing-main') as Element);
    await waitFor(() => expect(document.querySelector('.listing-sheet')).not.toBeNull());
    const listingSheet = document.querySelector('.listing-sheet') as HTMLElement;
    const listingWm = listingSheet.querySelector('.watermark-overlay') as HTMLElement;
    expect(listingWm).not.toBeNull();
    expect(listingWm.textContent).toContain('gu***@ex***.com');
    expect(listingWm.textContent).toContain('user-abc123');
    fireEvent.click(within(listingSheet).getByRole('button', { name: '닫기' }));
    await waitFor(() => expect(document.querySelector('.listing-sheet')).toBeNull());

    // 매장 상세 시트 (검색 → 결과 클릭)
    fireEvent.click(navButton(/^PC방지도/));
    fireEvent.click(screen.getByRole('tab', { name: /지도/ }));
    await waitFor(() => expect(document.querySelector('.filter-summary')).not.toBeNull());
    const search = screen.getByLabelText('매장명 또는 주소 검색');
    fireEvent.focus(search);
    fireEvent.change(search, { target: { value: '제우스' } });
    fireEvent.click(await screen.findByRole('button', { name: /제우스 PC방 대학로점/ }));
    await waitFor(() => expect(document.querySelector('.detail-sheet')).not.toBeNull());
    const storeSheet = document.querySelector('.detail-sheet') as HTMLElement;
    const storeWm = storeSheet.querySelector('.watermark-overlay') as HTMLElement;
    expect(storeWm).not.toBeNull();
    expect(storeWm.textContent).toContain('gu***@ex***.com');
  });
});

/* ───────────────────────── 복사 · 우클릭 · 드래그 차단 ───────────────────────── */

describe('복사 · 우클릭 · 드래그 차단', () => {
  it('유료 데이터 영역에서는 contextmenu · copy · cut · dragstart 가 막히고, 검색창 · 매장 메모(textarea)는 예외다', async () => {
    seedAccess();
    render(<App />);
    await waitFor(() => expect(document.querySelector('.filter-summary')).not.toBeNull());

    const summary = document.querySelector('.filter-summary') as HTMLElement;
    const input = screen.getByLabelText('매장명 또는 주소 검색') as HTMLInputElement;

    for (const type of ['contextmenu', 'copy', 'cut', 'dragstart']) {
      const blocked = new Event(type, { bubbles: true, cancelable: true });
      summary.dispatchEvent(blocked);
      expect(blocked.defaultPrevented, `${type} on data`).toBe(true);

      const allowed = new Event(type, { bubbles: true, cancelable: true });
      input.dispatchEvent(allowed);
      expect(allowed.defaultPrevented, `${type} on input`).toBe(false);
    }

    // 검색창 입력은 정상 동작
    fireEvent.change(input, { target: { value: '평택' } });
    expect(input.value).toBe('평택');

    // 매장 상세의 메모 textarea 도 정상 입력 · 복사 허용
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '제우스' } });
    fireEvent.click(await screen.findByRole('button', { name: /제우스 PC방 대학로점/ }));
    await waitFor(() => expect(document.querySelector('.detail-sheet')).not.toBeNull());
    const textarea = document.querySelector('#store-memo') as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    const memoCopy = new Event('copy', { bubbles: true, cancelable: true });
    textarea.dispatchEvent(memoCopy);
    expect(memoCopy.defaultPrevented).toBe(false);
    fireEvent.change(textarea, { target: { value: '사장님 연락처 메모' } });
    expect(textarea.value).toBe('사장님 연락처 메모');

    // 상세 시트의 일반 텍스트(매장명) 복사는 막힌다
    const sheetCopy = new Event('copy', { bubbles: true, cancelable: true });
    (document.querySelector('.detail-name') as HTMLElement).dispatchEvent(sheetCopy);
    expect(sheetCopy.defaultPrevented).toBe(true);
  });
});

/* ───────────────────────── 단축키 차단 ───────────────────────── */

describe('단축키 차단', () => {
  it('PrintScreen · F12 · Ctrl/Cmd+P·S·Shift+S·Shift+I 를 막고 일반 키 입력은 통과시킨다', async () => {
    seedAccess();
    render(<App />);
    await waitFor(() => expect(document.querySelector('.filter-summary')).not.toBeNull());

    const cases: Array<[string, KeyboardEventInit, boolean]> = [
      ['PrintScreen', {}, true],
      ['F12', {}, true],
      ['p', { ctrlKey: true }, true],
      ['P', { metaKey: true }, true],
      ['s', { ctrlKey: true }, true],
      ['S', { ctrlKey: true, shiftKey: true }, true],
      ['S', { metaKey: true, shiftKey: true }, true],
      ['I', { ctrlKey: true, shiftKey: true }, true],
      ['i', { metaKey: true, shiftKey: true }, true],
      ['p', {}, false],
      ['i', { ctrlKey: true }, false],
      ['Escape', {}, false],
    ];

    for (const [key, init, blocked] of cases) {
      const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
      window.dispatchEvent(ev);
      expect(ev.defaultPrevented, `${key} ${JSON.stringify(init)}`).toBe(blocked);
    }

    // 차단되지 않은 일반 타이핑은 검색창에 그대로 들어간다
    const input = screen.getByLabelText('매장명 또는 주소 검색') as HTMLInputElement;
    fireEvent.keyDown(input, { key: 'p' });
    fireEvent.change(input, { target: { value: '강남' } });
    expect(input.value).toBe('강남');
  });
});

/* ───────────────────────── 화면 이탈 가림 ───────────────────────── */

describe('탭 이탈 · 창 포커스 이탈 가림', () => {
  it('탭이 숨겨지거나 창이 blur 되면 유료 화면을 블러 가림 처리하고, 돌아오면 즉시 해제한다', async () => {
    seedAccess();
    render(<App />);
    await waitFor(() => expect(document.querySelector('.filter-summary')).not.toBeNull());

    const shell = () => document.querySelector('.app-shell') as HTMLElement;
    expect(shell().classList.contains('is-capture-shielded')).toBe(false);

    const original = Object.getOwnPropertyDescriptor(document, 'hidden');
    let hidden = true;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });

    try {
      // 탭 숨김(visibilitychange → hidden)
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await waitFor(() => expect(shell().classList.contains('is-capture-shielded')).toBe(true));
      expect(document.querySelector('.capture-shield')).not.toBeNull();
      expect(document.querySelector('.capture-shield')?.textContent).toContain('화면 보호 중');

      // 다시 보이면 해제
      hidden = false;
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await waitFor(() => expect(shell().classList.contains('is-capture-shielded')).toBe(false));
      expect(document.querySelector('.capture-shield')).toBeNull();

      // 창 포커스 이탈(window blur) → 가림, 다시 포커스(window focus) → 해제
      act(() => {
        window.dispatchEvent(new Event('blur'));
      });
      await waitFor(() => expect(shell().classList.contains('is-capture-shielded')).toBe(true));
      expect(document.querySelector('.capture-shield')).not.toBeNull();

      act(() => {
        window.dispatchEvent(new Event('focus'));
      });
      await waitFor(() => expect(shell().classList.contains('is-capture-shielded')).toBe(false));
      expect(document.querySelector('.capture-shield')).toBeNull();
    } finally {
      hidden = false;
      if (original) Object.defineProperty(document, 'hidden', original);
      else delete (document as unknown as { hidden?: boolean }).hidden;
    }
  });
});

/* ───────────────────────── 인쇄 안내 · 사업자 정보 footer ───────────────────────── */

describe('인쇄 제한 안내와 사업자 정보 footer', () => {
  it('인쇄 시 앱 화면 대신 "인쇄 및 PDF 저장이 제한된 서비스입니다" 안내문이 표시되도록 print-notice 가 있다', async () => {
    render(<App />);
    await screen.findByRole('button', { name: /회원가입하고 30분 무료 보기/ });

    const notice = document.querySelector('.print-notice') as HTMLElement;
    expect(notice).not.toBeNull();
    expect(notice.textContent).toContain(PRINT_NOTICE_TITLE);
    expect(notice.textContent).toContain('무단 복제 및 유출이 금지');
  });

  it('하단 footer 에 토스페이먼츠 PG 심사용 사업자 정보가 모두 표시된다', async () => {
    render(<App />);
    await screen.findByRole('button', { name: /회원가입하고 30분 무료 보기/ });

    const footer = document.querySelector('footer.app-footer') as HTMLElement;
    expect(footer).not.toBeNull();
    expect(footer.getAttribute('aria-label')).toBe('사업자 정보');
    for (const piece of [
      '상호 피씨라인',
      '대표자 박규태',
      '사업자등록번호 560-09-03220',
      '통신판매업 신고번호 신고 진행 중',
      '사업장 소재지 경기도 의정부시 범골로82번길 52, 203호(의정부동)',
      '고객문의 010-3333-6024',
    ]) {
      expect(footer.textContent?.replace(/\s+/g, ' ')).toContain(piece);
    }

    // footer 는 본문(app-body)과 하단 내비 사이, 앱 셸의 맨 아래에 붙는다
    expect(footer.parentElement?.classList.contains('app-shell')).toBe(true);
  });
});
