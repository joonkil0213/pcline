import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { JobFilter, JobKind, JobPayUnit, JobPost, JobPostDraft, JobRole, PointPackage } from '../types';
import { JOB_HIGHLIGHT_EXTRA, POINT_PACKAGES } from '../lib/constants';
import { formatNumber, normalizeSearch } from '../lib/format';
import { formatPay, jobPostCost } from '../lib/jobs';
import { AlertIcon, ClockIcon, MailIcon, PinIcon, PlusIcon, SearchIcon, XIcon } from './Icons';

interface JobsScreenProps {
  jobs: JobPost[];
  points: number;
  accountName: string | null;
  onChargePackage: (pkg: PointPackage) => void;
  onCreateJob: (draft: JobPostDraft, cost: number) => void;
  onInquireJob: (job: JobPost) => void;
  onOpenAccount: () => void;
}

const JOB_FILTERS: Array<{ key: JobFilter; label: string }> = [
  { key: 'all', label: '전체' },
  { key: '구인', label: '구인' },
  { key: '구직', label: '구직' },
  { key: '알바', label: '알바' },
  { key: '매니저·점장', label: '매니저·점장' },
];

function matchesJobFilter(job: JobPost, filter: JobFilter): boolean {
  if (filter === 'all') return true;
  if (filter === '구인' || filter === '구직') return job.kind === filter;
  return job.role === filter;
}

/** 구인구직 탭 — 구인/구직/알바/매니저·점장 + 지역 검색 + 포인트 차감 글 등록 */
export function JobsScreen({
  jobs,
  points,
  accountName,
  onChargePackage,
  onCreateJob,
  onInquireJob,
  onOpenAccount,
}: JobsScreenProps) {
  const [filter, setFilter] = useState<JobFilter>('all');
  const [query, setQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);

  const visible = jobs.filter((job) => {
    if (!matchesJobFilter(job, filter)) return false;
    const q = normalizeSearch(query.trim());
    if (!q) return true;
    const haystack = normalizeSearch(
      `${job.title} ${job.region} ${job.description} ${job.author} ${job.role} ${job.kind} ${job.contactMethod}`,
    );
    return haystack.includes(q);
  });

  return (
    <div className="page">
      <div className="page-inner jobs-page">
        <div className="page-head-row">
          <header className="page-head">
            <p className="eyebrow">구인구직 · PC방 일자리</p>
            <h1>구인구직</h1>
            <p className="page-sub">
              PC방 알바 · 매니저·점장 구인구직 <strong>{formatNumber(jobs.length)}</strong>건 · 화면 확인용 샘플 데이터를
              포함해요. 글 등록은 포인트가 차감돼요.
            </p>
          </header>
          <div className="job-head-actions">
            <span className="points-chip" aria-label="보유 포인트">
              보유 <strong>{formatNumber(points)}P</strong>
            </span>
            <button type="button" className="btn btn-primary" onClick={() => setFormOpen(true)}>
              <PlusIcon size={17} />
              글 올리기
            </button>
          </div>
        </div>

        <div className="market-tools">
          <div className="search-box market-search">
            <SearchIcon size={18} className="search-icon" />
            <input
              type="search"
              inputMode="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="지역·제목 검색 (예: 수원, 강남, 알바)"
              aria-label="구인구직 지역·제목 검색"
              autoComplete="off"
            />
            {query ? (
              <button type="button" className="icon-btn search-clear" onClick={() => setQuery('')} aria-label="구인구직 검색어 지우기">
                <XIcon size={16} />
              </button>
            ) : null}
          </div>

          <div className="chip-row market-chips" role="group" aria-label="구인구직 필터">
            {JOB_FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                className={`chip${filter === f.key ? ' is-active' : ''}`}
                onClick={() => setFilter(f.key)}
                aria-pressed={filter === f.key}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="empty-lock-card market-empty">
            <h2>조건에 맞는 구인구직 글이 없어요</h2>
            <p>필터를 초기화하거나 다른 지역명으로 검색해 보세요.</p>
            {filter !== 'all' || query ? (
              <div className="empty-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setFilter('all');
                    setQuery('');
                  }}
                >
                  필터 초기화
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="job-list">
            {visible.map((job) => (
              <article key={job.id} className={`job-card${job.highlighted ? ' is-highlighted' : ''}`}>
                <div className="job-card-top">
                  <div className="job-badges">
                    <span className={`job-kind-badge kind-${job.kind === '구인' ? 'hire' : 'seek'}`}>{job.kind}</span>
                    <span className="job-role-badge">{job.role}</span>
                    {job.highlighted ? <span className="job-highlight-badge">상단 강조</span> : null}
                    {job.sample ? <span className="job-sample-badge">샘플 데이터</span> : null}
                  </div>
                  <span className="job-time">{job.time}</span>
                </div>

                <h3 className="job-title">{job.title}</h3>

                <div className="job-facts">
                  <span className="job-fact">
                    <PinIcon size={13} />
                    {job.region}
                  </span>
                  <span className="job-pay">{formatPay(job.pay, job.payUnit)}</span>
                  <span className="job-fact">
                    <ClockIcon size={13} />
                    {job.schedule || '시간 협의'}
                  </span>
                  <span className="job-fact">
                    <MailIcon size={13} />
                    {job.contactMethod || '쪽지 문의'}
                  </span>
                </div>

                {job.description ? <p className="job-desc">{job.description}</p> : null}

                <div className="job-foot">
                  <span className="job-author">{job.author}</span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onInquireJob(job)}
                    aria-label={`${job.title} 1:1 쪽지 지원/문의`}
                  >
                    <MailIcon size={14} />
                    1:1 쪽지 지원/문의
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        <p className="job-legal-note">
          ※ 실제 유료 직업정보제공 서비스를 운영할 때는 「직업안정법」상 직업정보제공사업 신고 등 관련 법령 확인이 필요해요.
          지금은 화면 확인용 샘플 데이터와 데모 포인트로 동작합니다.
        </p>
      </div>

      {formOpen ? (
        <JobFormModal
          points={points}
          accountName={accountName}
          onClose={() => setFormOpen(false)}
          onSubmit={(draft, cost) => {
            onCreateJob(draft, cost);
            setFormOpen(false);
            setFilter('all');
            setQuery('');
          }}
          onChargePackage={onChargePackage}
          onOpenAccount={() => {
            setFormOpen(false);
            onOpenAccount();
          }}
        />
      ) : null}
    </div>
  );
}

interface JobFormModalProps {
  points: number;
  accountName: string | null;
  onClose: () => void;
  onSubmit: (draft: JobPostDraft, cost: number) => void;
  onChargePackage: (pkg: PointPackage) => void;
  onOpenAccount: () => void;
}

const DEFAULT_PAY: Record<JobKind, string> = { 구인: '12000', 구직: '11000' };

function JobFormModal({
  points,
  accountName,
  onClose,
  onSubmit,
  onChargePackage,
  onOpenAccount,
}: JobFormModalProps) {
  const [kind, setKind] = useState<JobKind>('구인');
  const [role, setRole] = useState<JobRole>('알바');
  const [title, setTitle] = useState('');
  const [region, setRegion] = useState('');
  const [pay, setPay] = useState(DEFAULT_PAY.구인);
  const [payUnit, setPayUnit] = useState<JobPayUnit>('시급');
  const [schedule, setSchedule] = useState('');
  const [contactMethod, setContactMethod] = useState('쪽지 지원 · 상세 내용은 쪽지로 안내');
  const [description, setDescription] = useState('');
  const [author, setAuthor] = useState(accountName ?? '');
  const [highlighted, setHighlighted] = useState(false);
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

  const cost = jobPostCost(kind, highlighted);
  const insufficient = points < cost;
  const balanceAfter = points - cost;

  const changeKind = (next: JobKind) => {
    setKind(next);
    setPay(DEFAULT_PAY[next]);
    if (next === '구인') setPayUnit('시급');
    else setPayUnit('시급');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (insufficient) {
      setError('포인트가 부족해요. 아래 데모 충전으로 포인트를 채워 주세요.');
      return;
    }
    if (!title.trim()) {
      setError('글 제목을 입력해 주세요.');
      return;
    }
    if (!region.trim()) {
      setError('지역을 입력해 주세요. (예: 경기 수원시 인계동)');
      return;
    }
    const payNum = parseInt(pay.replace(/[^\d]/g, ''), 10);
    onSubmit(
      {
        kind,
        role,
        title: title.trim(),
        region: region.trim(),
        pay: Number.isFinite(payNum) && payNum > 0 ? payNum : 0,
        payUnit,
        schedule: schedule.trim(),
        contactMethod: contactMethod.trim() || '쪽지 문의',
        description: description.trim(),
        author: author.trim() || '익명',
        highlighted,
      },
      cost,
    );
  };

  return (
    <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="job-form-title">
      <button type="button" className="modal-backdrop" aria-label="글 올리기 닫기" onClick={onClose} />
      <div className="modal-card job-form-card">
        <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="닫기">
          <XIcon size={20} />
        </button>

        <p className="eyebrow">구인구직 · 포인트 차감 등록</p>
        <h2 id="job-form-title">+ 글 올리기</h2>
        <p className="modal-desc">
          구인 <strong>{formatNumber(3000)}P</strong> · 구직 <strong>{formatNumber(1000)}P</strong> · 상단 강조 추가{' '}
          <strong>+{formatNumber(JOB_HIGHLIGHT_EXTRA)}P</strong> (Supabase 연동 전 데모 포인트)
        </p>

        <div className="point-summary" aria-label="포인트 계산">
          <div>
            <span>현재 보유 포인트</span>
            <strong>{formatNumber(points)}P</strong>
          </div>
          <div>
            <span>차감 예정 포인트</span>
            <strong className="is-cost">-{formatNumber(cost)}P</strong>
          </div>
          <div>
            <span>등록 후 잔액</span>
            <strong className={insufficient ? 'is-short' : 'is-ok'}>{formatNumber(Math.max(0, balanceAfter))}P</strong>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="field-row two">
            <div className="field">
              <label htmlFor="job-kind">구분</label>
              <select id="job-kind" value={kind} onChange={(e) => changeKind(e.target.value as JobKind)}>
                <option value="구인">구인 (3,000P)</option>
                <option value="구직">구직 (1,000P)</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="job-role">분류</label>
              <select id="job-role" value={role} onChange={(e) => setRole(e.target.value as JobRole)}>
                <option value="알바">알바</option>
                <option value="매니저·점장">매니저·점장</option>
                <option value="기타">기타</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="job-title">제목</label>
            <input
              ref={titleRef}
              id="job-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              placeholder="예: 수원 인계동 PC방 주말 알바 구합니다"
              maxLength={70}
              aria-invalid={Boolean(error)}
            />
          </div>

          <div className="field">
            <label htmlFor="job-region">지역</label>
            <input
              id="job-region"
              type="text"
              value={region}
              onChange={(e) => {
                setRegion(e.target.value);
                if (error) setError('');
              }}
              placeholder="예: 경기 수원시 인계동"
              maxLength={40}
            />
          </div>

          <div className="field-row two">
            <div className="field">
              <label htmlFor="job-pay">급여</label>
              <input
                id="job-pay"
                type="number"
                inputMode="numeric"
                value={pay}
                onChange={(e) => setPay(e.target.value)}
                placeholder="예: 12000"
              />
            </div>
            <div className="field">
              <label htmlFor="job-pay-unit">급여 단위</label>
              <select id="job-pay-unit" value={payUnit} onChange={(e) => setPayUnit(e.target.value as JobPayUnit)}>
                <option value="시급">시급</option>
                <option value="월급">월급</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="job-schedule">근무 시간 · 요일</label>
            <input
              id="job-schedule"
              type="text"
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
              placeholder="예: 토·일 12:00~20:00"
              maxLength={60}
            />
          </div>

          <div className="field">
            <label htmlFor="job-contact">연락 · 지원 방식</label>
            <input
              id="job-contact"
              type="text"
              value={contactMethod}
              onChange={(e) => setContactMethod(e.target.value)}
              placeholder="예: 쪽지 지원 · 면접 후 즉시 근무"
              maxLength={80}
            />
          </div>

          <div className="field">
            <label htmlFor="job-desc">상세 설명</label>
            <textarea
              id="job-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="근무 내용·자격 요건 등을 간단히 적어 주세요."
              maxLength={500}
            />
          </div>

          <div className="field">
            <label htmlFor="job-author">작성자</label>
            <input
              id="job-author"
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="예: 인계동 점주"
              maxLength={20}
            />
          </div>

          <label className="check-row">
            <input type="checkbox" checked={highlighted} onChange={(e) => setHighlighted(e.target.checked)} />
            <span>
              상단 강조 (+{formatNumber(JOB_HIGHLIGHT_EXTRA)}P) — 목록 맨 위에 강조 표시
            </span>
          </label>

          {error ? (
            <p className="form-error" role="alert">
              <AlertIcon size={15} />
              <span>{error}</span>
            </p>
          ) : null}

          {insufficient ? (
            <div className="point-insufficient" role="alert">
              <p className="point-insufficient-title">
                <strong>포인트가 부족해요 → +10,000P 데모 충전</strong>
                <span> ({formatNumber(cost - points)}P 더 필요해요)</span>
              </p>
              <div className="point-packages compact" role="group" aria-label="데모 포인트 충전 패키지">
                {POINT_PACKAGES.map((pkg) => (
                  <button
                    key={pkg.id}
                    type="button"
                    className={`point-package compact${pkg.badge === 'BEST' ? ' is-best' : ''}`}
                    onClick={() => onChargePackage(pkg)}
                    aria-label={`데모 충전 ${formatNumber(pkg.price)}원 ${formatNumber(pkg.total)}P`}
                  >
                    <span className="pp-price">{formatNumber(pkg.price)}원</span>
                    <span className="pp-total">{formatNumber(pkg.total)}P</span>
                    <span className="pp-bonus">
                      +{formatNumber(pkg.bonus)}P ({pkg.bonusPct}%)
                    </span>
                  </button>
                ))}
              </div>
              <p className="point-note">
                데모 충전 (실결제 연동 전 테스트) · 실서비스에서는{' '}
                <button type="button" className="link-btn" onClick={onOpenAccount}>
                  내정보 &gt; 포인트 충전
                </button>
                에서 충전해요.
              </p>
            </div>
          ) : null}

          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={insufficient}>
            {formatNumber(cost)}P 차감하고 등록하기
          </button>
        </form>

        <p className="modal-fineprint">
          ※ Supabase 연동 전 데모 포인트(localStorage) · 등록한 글은 이 브라우저에만 저장돼요.
        </p>
      </div>
    </div>
  );
}
