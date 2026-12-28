import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ListingDraft, ListingKind, RegionsData } from '../types';
import { formatNumber } from '../lib/format';
import { XIcon } from './Icons';

interface ListingFormModalProps {
  regions: RegionsData | null;
  onClose: () => void;
  onSubmit: (draft: ListingDraft) => void;
}

const DEFAULT_CENTER = { lat: 36.35, lng: 127.8 };

function toInt(value: string): number {
  const n = parseInt(value.replace(/[^\d]/g, ''), 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function toIntOrNull(value: string): number | null {
  const t = value.trim();
  if (!t) return null;
  const n = parseInt(t.replace(/[^\d]/g, ''), 10);
  return Number.isFinite(n) ? n : null;
}

/** '+ 매물 등록' 모달 — Supabase 연동 전 localStorage 에만 저장 */
export function ListingFormModal({ regions, onClose, onSubmit }: ListingFormModalProps) {
  const [title, setTitle] = useState('');
  const [sidoName, setSidoName] = useState('경기도');
  const [areaDetail, setAreaDetail] = useState('');
  const [kind, setKind] = useState<ListingKind>('general');
  const [urgent, setUrgent] = useState(false);
  const [premium, setPremium] = useState('1200');
  const [deposit, setDeposit] = useState('1000');
  const [rent, setRent] = useState('90');
  const [pcCount, setPcCount] = useState('20');
  const [pyeong, setPyeong] = useState('20');
  const [floor, setFloor] = useState('1층');
  const [description, setDescription] = useState('');
  const [showPhone, setShowPhone] = useState(true);
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    titleRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const sidos = regions?.sidos ?? [];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('매물 제목을 입력해 주세요.');
      return;
    }
    const sido = sidos.find((s) => s.name === sidoName) ?? null;
    const short = sido?.short ?? sidoName.slice(0, 2) ?? '전국';
    const detail = areaDetail.trim();
    const area = detail ? (detail.startsWith(short) ? detail : `${short} ${detail}`) : `${short} 일대`;
    const lat = sido?.lat ?? DEFAULT_CENTER.lat;
    const lng = sido?.lng ?? DEFAULT_CENTER.lng;

    onSubmit({
      title: trimmedTitle,
      region: short,
      area,
      premium: toInt(premium),
      deposit: toInt(deposit),
      rent: toInt(rent),
      pcCount: toIntOrNull(pcCount),
      pyeong: toIntOrNull(pyeong),
      floor: floor.trim() || null,
      kind,
      urgent,
      description: description.trim(),
      lat,
      lng,
      showPhone,
      phone: showPhone && phone.trim() ? phone.trim() : null,
    });
  };

  return (
    <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="listing-form-title">
      <button type="button" className="modal-backdrop" aria-label="매물 등록 닫기" onClick={onClose} />
      <div className="modal-card listing-form-card">
        <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="닫기">
          <XIcon size={20} />
        </button>

        <p className="eyebrow">직거래 매물 등록</p>
        <h2 id="listing-form-title">+ 매물 등록</h2>
        <p className="modal-desc">지금은 Supabase 연동 전이라 이 브라우저(localStorage)에만 저장돼요.</p>

        <form onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="listing-title">매물 제목</label>
            <input
              ref={titleRef}
              id="listing-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              placeholder="예: 수원 인계동 1층 깔끔 매장"
              maxLength={60}
              aria-invalid={Boolean(error)}
            />
            {error ? (
              <p className="field-error" role="alert">
                {error}
              </p>
            ) : null}
          </div>

          <div className="field-row two">
            <div className="field">
              <label htmlFor="listing-sido">시·도</label>
              <select id="listing-sido" value={sidoName} onChange={(e) => setSidoName(e.target.value)}>
                {sidos.length === 0 ? (
                  <option value={sidoName}>{sidoName}</option>
                ) : (
                  sidos.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.short} ({formatNumber(s.count)}곳)
                    </option>
                  ))
                )}
              </select>
            </div>
            <div className="field">
              <label htmlFor="listing-area">지역 상세</label>
              <input
                id="listing-area"
                type="text"
                value={areaDetail}
                onChange={(e) => setAreaDetail(e.target.value)}
                placeholder="예: 오산시 궐동"
                maxLength={40}
              />
            </div>
          </div>

          <div className="field-row two">
            <div className="field">
              <label htmlFor="listing-kind">구분</label>
              <select id="listing-kind" value={kind} onChange={(e) => setKind(e.target.value as ListingKind)}>
                <option value="general">일반 PC방</option>
                <option value="adult">성인 PC방</option>
                <option value="transfer">양도</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="listing-floor">층</label>
              <input
                id="listing-floor"
                type="text"
                value={floor}
                onChange={(e) => setFloor(e.target.value)}
                placeholder="예: 1층 / 2층"
                maxLength={20}
              />
            </div>
          </div>

          <label className="check-row">
            <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />
            <span>급매로 표시</span>
          </label>

          <div className="field-row three">
            <div className="field">
              <label htmlFor="listing-premium">권리금 (만원)</label>
              <input
                id="listing-premium"
                type="number"
                inputMode="numeric"
                value={premium}
                onChange={(e) => setPremium(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="listing-deposit">보증금 (만원)</label>
              <input
                id="listing-deposit"
                type="number"
                inputMode="numeric"
                value={deposit}
                onChange={(e) => setDeposit(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="listing-rent">월세 (만원)</label>
              <input
                id="listing-rent"
                type="number"
                inputMode="numeric"
                value={rent}
                onChange={(e) => setRent(e.target.value)}
              />
            </div>
          </div>

          <div className="field-row two">
            <div className="field">
              <label htmlFor="listing-pc">PC 대수</label>
              <input
                id="listing-pc"
                type="number"
                inputMode="numeric"
                value={pcCount}
                onChange={(e) => setPcCount(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="listing-pyeong">평수</label>
              <input
                id="listing-pyeong"
                type="number"
                inputMode="numeric"
                value={pyeong}
                onChange={(e) => setPyeong(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="listing-desc">상세 설명</label>
            <textarea
              id="listing-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="시설·입지·양도 조건 등을 간단히 적어 주세요."
              maxLength={500}
            />
          </div>

          <label className="check-row">
            <input type="checkbox" checked={showPhone} onChange={(e) => setShowPhone(e.target.checked)} />
            <span>전화·문자 바로 문의 허용 (해제 시 쪽지 전용)</span>
          </label>

          {showPhone ? (
            <div className="field">
              <label htmlFor="listing-phone">연락처 (선택)</label>
              <input
                id="listing-phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="010-0000-0000"
                maxLength={20}
              />
            </div>
          ) : null}

          <button type="submit" className="btn btn-primary btn-lg btn-block">
            매물 등록하기
          </button>
        </form>

        <p className="modal-fineprint">※ Supabase 연동 전 로컬 저장 · 등록한 매물은 이 브라우저에만 보여요.</p>
      </div>
    </div>
  );
}
