import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Conversation } from '../types';
import { formatNumber } from '../lib/format';
import { ChevronRightIcon, MailIcon, SendIcon } from './Icons';

interface MessagesScreenProps {
  conversations: Conversation[];
  activeThreadId: string | null;
  accountName: string | null;
  onSelectThread: (id: string | null) => void;
  onSendMessage: (threadId: string, text: string) => void;
  onGoMarket: () => void;
}

function timeLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

/** 쪽지 탭 — 1:1 대화 목록 + 스레드 보기 + 메시지 보내기 (localStorage) */
export function MessagesScreen({
  conversations,
  activeThreadId,
  accountName,
  onSelectThread,
  onSendMessage,
  onGoMarket,
}: MessagesScreenProps) {
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const sorted = useMemo(
    () =>
      [...conversations].sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0)),
    [conversations],
  );

  const active = activeThreadId ? conversations.find((c) => c.id === activeThreadId) ?? null : null;
  const activeMessageCount = active?.messages.length ?? 0;

  useEffect(() => {
    if (!active) return;
    const el = endRef.current;
    if (el && typeof el.scrollIntoView === 'function') {
      try {
        el.scrollIntoView({ block: 'end' });
      } catch {
        // jsdom 등에서 무시
      }
    }
  }, [active, activeMessageCount]);

  useEffect(() => {
    setText('');
  }, [activeThreadId]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!active) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    onSendMessage(active.id, trimmed);
    setText('');
  };

  if (active) {
    const lastMe = active.messages[active.messages.length - 1]?.fromMe ?? false;
    return (
      <div className="page">
        <div className="page-inner messages-page">
          <div className="chat-head">
            <button type="button" className="icon-btn" onClick={() => onSelectThread(null)} aria-label="쪽지 목록으로">
              <ChevronRightIcon size={18} style={{ transform: 'rotate(180deg)' }} />
            </button>
            <div className="chat-head-title">
              <p className="eyebrow">1:1 안심 쪽지 · {active.peerName}</p>
              <h1>{active.listingTitle}</h1>
            </div>
            <span className="chat-safe-badge">
              <MailIcon size={13} /> 쪽지
            </span>
          </div>

          <div className="chat-thread" aria-label="쪽지 대화 내용">
            {active.messages.length === 0 ? (
              <p className="chat-empty">아직 주고받은 쪽지가 없어요. 첫 문의를 남겨 보세요.</p>
            ) : (
              active.messages.map((m) => (
                <div key={m.id} className={`chat-row${m.fromMe ? ' is-me' : ''}`}>
                  {!m.fromMe ? <span className="chat-avatar">{active.peerName.slice(0, 1)}</span> : null}
                  <div className={`chat-bubble${m.fromMe ? ' is-me' : ''}`}>
                    <span>{m.text}</span>
                    <small>{timeLabel(m.at)}</small>
                  </div>
                </div>
              ))
            )}
            <div ref={endRef} />
          </div>

          <form className="chat-form" onSubmit={handleSubmit}>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="판매자에게 궁금한 점을 남겨보세요"
              aria-label="쪽지 내용 입력"
              autoComplete="off"
            />
            <button type="submit" className="btn btn-primary" aria-label="쪽지 전송">
              <SendIcon size={15} />
              전송
            </button>
          </form>
          <p className="market-note">
            ※ 전화번호 노출 없이 쪽지로 문의해요 · 받은 쪽지는 이 브라우저(localStorage)에 저장돼요 (Supabase 연동 전)
          </p>
          {lastMe ? <span className="sr-only">내가 마지막으로 보냈어요</span> : null}
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-inner messages-page">
        <header className="page-head">
          <p className="eyebrow">1:1 쪽지</p>
          <h1>쪽지</h1>
          <p className="page-sub">
            대화 <strong>{formatNumber(sorted.length)}</strong>개 · 전화번호 노출 없이 쪽지로 문의하고, 이 브라우저에
            저장돼요.
          </p>
        </header>

        {sorted.length === 0 ? (
          <div className="empty-lock-card">
            <div className="empty-icon">
              <MailIcon size={28} />
            </div>
            <h2>아직 주고받은 쪽지가 없어요</h2>
            <p>매매 탭에서 마음에 드는 매물을 골라 ‘1:1 쪽지 문의’를 눌러 보세요.</p>
            <div className="empty-actions">
              <button type="button" className="btn btn-primary btn-lg" onClick={onGoMarket}>
                매매 매물 보러 가기
              </button>
            </div>
          </div>
        ) : (
          <div className="thread-list">
            {sorted.map((c) => {
              const last = c.messages[c.messages.length - 1];
              return (
                <button key={c.id} type="button" className="thread-item" onClick={() => onSelectThread(c.id)}>
                  <span className="thread-avatar" aria-hidden="true">
                    {c.peerName.slice(0, 1)}
                  </span>
                  <span className="thread-main">
                    <span className="thread-top">
                      <strong>{c.listingTitle}</strong>
                      <small>{timeLabel(c.updatedAt)}</small>
                    </span>
                    <span className="thread-preview">
                      {last ? `${last.fromMe ? '나: ' : ''}${last.text}` : '아직 메시지가 없어요'}
                    </span>
                    <span className="thread-peer">{c.peerName} · {formatNumber(c.messages.length)}개 쪽지</span>
                  </span>
                  <ChevronRightIcon size={16} className="thread-chev" />
                </button>
              );
            })}
          </div>
        )}

        <p className="market-note">
          ※ 쪽지는 지금 브라우저(localStorage)에만 저장돼요 · Supabase 연동 시 판매자에게 실시간 알림이 나가요.
          {accountName ? ` (${accountName}님으로 로그인 중)` : ''}
        </p>
      </div>
    </div>
  );
}
