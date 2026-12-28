import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { AdSlotKind } from '../types';
import { addAdInquiry } from '../lib/adInquiry';
import { AlertIcon, CheckIcon, XIcon } from './Icons';

interface AdInquiryModalProps {
  /** 배너가 놓인 위치에서 미리 골라 둘 희망 위치 */
  defaultSlot?: AdSlotKind;
  onClose: () => void;
}

const SLOT_OPTIONS: Array<{ value: AdSlotKind; label: string }> = [
  { value: 'top', label: '상단 배너' },
  { value: 'bottom', label: '하단 배너' },
  { value: 'both', label: '상단+하단' },
];

/** 배너 광고 문의 모달 — 요금표 + 간단 문의 폼, 접수 내용은 localStorage 에 저장 */
export function AdInquiryModal({ defaultSlot = 'top', onClose }: AdInquiryModalProps) {
  const [company, setCompany] = useState('');
  const [contact, setContact] = useState('');
  const [slot, setSlot] = useState<AdSlotKind>(defaultSlot);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const companyRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // 처음 열릴 때만 업체명 입력칸으로 포커스 + ESC 닫기 등록 (부모 리렌더로 포커스가 뺏기지 않게)
  useEffect(() => {
    companyRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedCompany = company.trim();
    const trimmedContact = contact.trim();
    if (!trimmedCompany) {
      setError('업체명을 입력해 주세요.');
      return;
    }
    if (!trimmedContact) {
      setError('연락처를 입력해 주세요.');
      return;
    }
    addAdInquiry({
      company: trimmedCompany,
      contact: trimmedContact,
      slot,
      message: message.trim(),
    });
    setError('');
    setSubmitted(true);
  };

  return (
    <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="ad-inquiry-title">
      <button type="button" className="modal-backdrop" aria-label="광고 문의 닫기" onClick={onClose} />
      <div className="modal-card ad-inquiry-card">
        <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="닫기">
          <XIcon size={20} />
        </button>

        <p className="eyebrow">배너 광고</p>
        <h2 id="ad-inquiry-title">광고 문의</h2>

        {submitted ? (
          <div className="ad-inquiry-done" role="status">
            <span className="ad-done-mark" aria-hidden="true">
              <CheckIcon size={20} />
            </span>
            <p className="ad-done-text">광고 문의가 접수되었습니다. 담당자 확인 후 연락드리겠습니다.</p>
            <button type="button" className="btn btn-secondary btn-block" onClick={onClose}>
              확인
            </button>
          </div>
        ) : (
          <>
            <table className="ad-price-table">
              <caption className="sr-only">배너 광고 요금</caption>
              <tbody>
                <tr>
                  <th scope="row">
                    <strong>상단 고정 배너</strong>
                    <small>매매 · 게시판 상단</small>
                  </th>
                  <td>
                    <div className="ad-price-cell">
                      <span className="ad-price-badge">오픈 특가</span>
                      <strong className="ad-price-now">월 100,000원</strong>
                      <span className="ad-price-was">정상가 150,000원</span>
                    </div>
                  </td>
                </tr>
                <tr>
                  <th scope="row">
                    <strong>하단 고정 배너</strong>
                    <small>게시판 · 구인구직</small>
                  </th>
                  <td>
                    <div className="ad-price-cell">
                      <span className="ad-price-badge">오픈 특가</span>
                      <strong className="ad-price-now">월 70,000원</strong>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>

            <form className="ad-inquiry-form" onSubmit={handleSubmit} noValidate>
              <div className="field">
                <label htmlFor="ad-company">업체명</label>
                <input
                  ref={companyRef}
                  id="ad-company"
                  type="text"
                  value={company}
                  onChange={(e) => {
                    setCompany(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="예: OO PC방 인테리어"
                  maxLength={40}
                  autoComplete="organization"
                />
              </div>

              <div className="field">
                <label htmlFor="ad-contact">연락처 (전화 또는 이메일)</label>
                <input
                  id="ad-contact"
                  type="text"
                  value={contact}
                  onChange={(e) => {
                    setContact(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="예: 010-1234-5678 또는 name@example.com"
                  maxLength={60}
                  autoComplete="tel"
                />
              </div>

              <div className="field">
                <label htmlFor="ad-slot">희망 위치</label>
                <select id="ad-slot" value={slot} onChange={(e) => setSlot(e.target.value as AdSlotKind)}>
                  {SLOT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="ad-message">간단 문의 내용</label>
                <textarea
                  id="ad-message"
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="업종·홍보 내용 등을 간단히 적어 주세요."
                  maxLength={500}
                />
              </div>

              {error ? (
                <p className="form-error" role="alert">
                  <AlertIcon size={15} />
                  <span>{error}</span>
                </p>
              ) : null}

              <button type="submit" className="btn btn-primary btn-lg btn-block">
                광고 문의 접수하기
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
