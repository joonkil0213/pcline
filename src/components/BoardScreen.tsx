import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type {
  AccessStatus,
  BoardCategory,
  BoardCategoryFilter,
  BoardPost,
  BoardPostDraft,
  ChangeFilter,
  ChangesData,
  ChangesSummary,
  StoreChange,
} from '../types';
import { BOARD_CATEGORIES, CHANGE_TYPE_LABEL } from '../lib/constants';
import { extractSigungu, shortSido } from '../lib/changes';
import { formatNumber } from '../lib/format';
import { AlertIcon, LockIcon, PinIcon, PlusIcon, RefreshIcon, XIcon } from './Icons';
import { AdBannerSlot } from './AdBannerSlot';

interface BoardScreenProps {
  status: AccessStatus;
  canView: boolean;
  posts: BoardPost[];
  changes: ChangesData | null;
  changesSummary: ChangesSummary | null;
  changesError: string | null;
  /** 공공데이터 기준일 (YYYY-MM-DD) */
  dataUpdatedAt: string;
  onRetryChanges: () => void;
  onOpenSignup: () => void;
  onOpenPlans: () => void;
  onCreatePost: (draft: BoardPostDraft) => void;
  onShowChangeOnMap: (item: StoreChange) => void;
  accountName: string | null;
}

const CHANGE_FILTERS: Array<{ key: ChangeFilter; label: string }> = [
  { key: 'all', label: '전체' },
  { key: 'new', label: '신규 허가' },
  { key: 'renamed', label: '상호 변경' },
  { key: 'closed', label: '폐업' },
];

function changeTitle(item: StoreChange): string {
  if (item.type === 'renamed' && item.old_name && item.new_name) return `${item.old_name} → ${item.new_name}`;
  return item.name;
}

/** 게시판 탭 — 전체 공개 공지사항 + 구독자 전용 변동 공지 + 커뮤니티 글 */
export function BoardScreen({
  status,
  canView,
  posts,
  changes,
  changesSummary,
  changesError,
  dataUpdatedAt,
  onRetryChanges,
  onOpenSignup,
  onOpenPlans,
  onCreatePost,
  onShowChangeOnMap,
  accountName,
}: BoardScreenProps) {
  const [postCat, setPostCat] = useState<BoardCategoryFilter>('all');
  const [changeFilter, setChangeFilter] = useState<ChangeFilter>('all');
  const [changeSido, setChangeSido] = useState('');
  const [changeSigungu, setChangeSigungu] = useState('');
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [writeOpen, setWriteOpen] = useState(false);

  // 전체 공개 집계 (요약 파일에는 매장명·주소가 없다)
  const publicCounts = changesSummary?.counts ?? (canView ? changes?.counts : null) ?? null;
  const newCountText = publicCounts ? formatNumber(publicCounts.new) : '…';
  const renamedCountText = publicCounts ? formatNumber(publicCounts.renamed) : '…';
  const closedCountText = publicCounts ? formatNumber(publicCounts.closed) : '…';

  const selectedPost = selectedPostId ? posts.find((p) => p.id === selectedPostId) ?? null : null;
  const visiblePosts = posts.filter((p) => postCat === 'all' || p.category === postCat);

  const allChanges = useMemo(() => changes?.items ?? [], [changes]);
  const regionActive = Boolean(changeSido);

  // 시·도 옵션 — 변동 공지에 실제로 있는 시·도만, 건수 많은 순
  const sidoOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of allChanges) {
      if (it.sido) counts.set(it.sido, (counts.get(it.sido) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
  }, [allChanges]);

  // 시·군·구 옵션 — 선택한 시·도의 항목에서 주소로 추출
  const sigunguOptions = useMemo(() => {
    if (!changeSido) return [];
    const counts = new Map<string, number>();
    for (const it of allChanges) {
      if (it.sido !== changeSido) continue;
      const g = extractSigungu(it);
      if (g) counts.set(g, (counts.get(g) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
  }, [allChanges, changeSido]);

  // 지역(시·도/시·군·구)만 적용한 목록 — 칩 건수는 이 범위 안에서 다시 센다
  const regionScoped = useMemo(() => {
    if (!changeSido) return allChanges;
    return allChanges.filter(
      (it) => it.sido === changeSido && (!changeSigungu || extractSigungu(it) === changeSigungu),
    );
  }, [allChanges, changeSido, changeSigungu]);

  const regionCounts = useMemo(() => {
    const c = { new: 0, renamed: 0, closed: 0 };
    for (const it of regionScoped) c[it.type] += 1;
    return c;
  }, [regionScoped]);

  const visibleChanges = regionScoped.filter((it) => changeFilter === 'all' || it.type === changeFilter);

  const resetRegion = () => {
    setChangeSido('');
    setChangeSigungu('');
  };

  return (
    <div className="page">
      <div className="page-inner board-page">
        <div className="page-head-row">
          <header className="page-head">
            <p className="eyebrow">커뮤니티</p>
            <h1>게시판</h1>
            <p className="page-sub">변동 공지와 PC방 창업·양도 커뮤니티</p>
          </header>
          <button type="button" className="btn btn-primary" onClick={() => setWriteOpen(true)}>
            <PlusIcon size={16} />
            글쓰기
          </button>
        </div>

        {/* ── 공지사항: 모든 사용자에게 공개 (집계만 — 매장명·주소 없음) ── */}
        <section className="notice-board" aria-label="공지사항">
          <div className="notice-head">
            <span className="notice-tag">공지</span>
            <span className="notice-public">전체 공개</span>
          </div>
          <div className="notice-item">
            <div>
              <strong>
                [데이터 업데이트] 신규 인허가 PC방 {newCountText}곳 반영 ({dataUpdatedAt} 기준)
              </strong>
              <p>전국 영업/정상 PC방 18,647곳 공공데이터를 새로 반영했습니다.</p>
            </div>
          </div>
          <div className="notice-item">
            <div>
              <strong>신규 허가·상호변경·폐업은 매일 업데이트됩니다</strong>
              <p>상세 내역과 지도 위치는 무료 30분 체험 또는 구독 회원에게 열려 있습니다.</p>
            </div>
          </div>
          <div className="notice-actions">
            {status === 'guest' ? (
              <button type="button" className="btn btn-primary btn-sm" onClick={onOpenSignup}>
                회원가입하고 30분 무료로 보기
              </button>
            ) : null}
            {status === 'trial_expired' ? (
              <button type="button" className="btn btn-primary btn-sm" onClick={onOpenPlans}>
                이용권 보기
              </button>
            ) : null}
            {canView ? (
              <span className="notice-sub">구독·체험 회원입니다 — 아래 변동 공지에서 매장별 상세를 확인하세요.</span>
            ) : status === 'guest' ? (
              <span className="notice-sub">가입 즉시 30분 무료 · 1계정 1회</span>
            ) : null}
          </div>
        </section>

        <AdBannerSlot variant="bottom" />

        {/* ── 변동 공지: 잠금 상태에서는 집계만, 열람 권한이 있으면 전체 피드 ── */}
        <section className="changes-panel" aria-label="변동 공지">
          <div className="changes-head">
            <div>
              <p className="eyebrow">구독자 전용</p>
              <h2>변동 공지</h2>
            </div>
            {canView ? (
              <span className="changes-count-badge">
                신규 {formatNumber(changes?.counts.new ?? 0)} · 상호변경 {formatNumber(changes?.counts.renamed ?? 0)} · 폐업{' '}
                {formatNumber(changes?.counts.closed ?? 0)}
              </span>
            ) : (
              <span className="changes-lock-badge">
                <LockIcon size={12} /> 구독자 전용
              </span>
            )}
          </div>

          {!canView ? (
            <div className="changes-locked">
              <p className="changes-locked-text">
                구독 회원 전용 · 신규 {newCountText} / 상호변경 {renamedCountText} / 폐업 {closedCountText}
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={status === 'trial_expired' ? onOpenPlans : onOpenSignup}
              >
                {status === 'trial_expired' ? '이용권 보기' : '30분 무료 체험'}
              </button>
            </div>
          ) : (
            <>
              {changesError ? (
                <div className="changes-error" role="alert">
                  <AlertIcon size={18} />
                  <span>{changesError}</span>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={onRetryChanges}>
                    <RefreshIcon size={14} />
                    다시 시도
                  </button>
                </div>
              ) : null}

              {!changes && !changesError ? (
                <div className="changes-loading" role="status">
                  <span className="spinner small" aria-hidden="true" /> 변동 공지 불러오는 중…
                </div>
              ) : null}

              {changes ? (
                <>
                  <p className="changes-meta">
                    {changes.meta.latest_license_date ? `최신 인허가 ${changes.meta.latest_license_date}` : null}
                    {changes.meta.window ? ` · ${changes.meta.window}` : ''} · 항목을 누르면 지도에서 위치를 바로 열어요
                  </p>
                  <div className="chip-row" role="group" aria-label="변동 공지 필터">
                    {CHANGE_FILTERS.map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        className={`chip${changeFilter === f.key ? ' is-active' : ''}`}
                        onClick={() => setChangeFilter(f.key)}
                        aria-pressed={changeFilter === f.key}
                      >
                        {f.label}
                        {f.key !== 'all' ? (
                          <span className="chip-count">
                            {formatNumber(regionActive ? regionCounts[f.key] : changes.counts[f.key])}
                          </span>
                        ) : (
                          <span className="chip-count">
                            {formatNumber(regionActive ? regionScoped.length : changes.items.length)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  <div className="changes-region-row" role="group" aria-label="변동 공지 지역 필터">
                    <select
                      className="select changes-region-select"
                      value={changeSido}
                      onChange={(e) => {
                        setChangeSido(e.target.value);
                        setChangeSigungu('');
                      }}
                      aria-label="변동 공지 시·도 선택"
                    >
                      <option value="">전국</option>
                      {sidoOptions.map(([name, count]) => (
                        <option key={name} value={name}>
                          {name} ({formatNumber(count)})
                        </option>
                      ))}
                    </select>

                    <select
                      className="select changes-region-select"
                      value={changeSigungu}
                      disabled={!changeSido}
                      onChange={(e) => setChangeSigungu(e.target.value)}
                      aria-label="변동 공지 시·군·구 선택"
                    >
                      <option value="">시·군·구 전체</option>
                      {sigunguOptions.map(([name, count]) => (
                        <option key={name} value={name}>
                          {name} ({formatNumber(count)})
                        </option>
                      ))}
                    </select>

                    {regionActive ? (
                      <button type="button" className="changes-region-reset" onClick={resetRegion}>
                        초기화
                      </button>
                    ) : null}
                  </div>

                  {regionActive ? (
                    <p className="changes-result" aria-live="polite">
                      <strong>
                        {shortSido(changeSido)}
                        {changeSigungu ? ` · ${changeSigungu}` : ''}
                      </strong>{' '}
                      · {formatNumber(visibleChanges.length)}건
                    </p>
                  ) : null}

                  {visibleChanges.length === 0 ? (
                    regionActive ? (
                      <div className="changes-empty changes-empty-region">
                        <p>선택한 지역에 변동 공지 내역이 없습니다.</p>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={resetRegion}>
                          지역 초기화
                        </button>
                      </div>
                    ) : (
                      <p className="changes-empty">해당하는 변동 공지가 없어요. 다음 데이터 갱신 때 자동으로 반영됩니다.</p>
                    )
                  ) : (
                    <div className="change-list">
                      {visibleChanges.map((item) => {
                        const hasCoords = item.lat !== null && item.lng !== null;
                        return (
                          <button
                            key={`${item.type}-${item.id}`}
                            type="button"
                            className="change-item"
                            onClick={() => onShowChangeOnMap(item)}
                            aria-label={`${CHANGE_TYPE_LABEL[item.type]} ${changeTitle(item)} 지도에서 보기`}
                          >
                            <span className={`change-badge change-${item.type}`}>{CHANGE_TYPE_LABEL[item.type]}</span>
                            <span className="change-main">
                              <strong>{changeTitle(item)}</strong>
                              <small>
                                {item.sido}
                                {item.address_road ? ` · ${item.address_road}` : ''}
                              </small>
                            </span>
                            <span className="change-side">
                              <span className="change-date">{item.license_date ?? item.changed_date ?? ''}</span>
                              {hasCoords ? (
                                <span className="change-map">
                                  <PinIcon size={11} /> 지도
                                </span>
                              ) : (
                                <span className="change-nomap">좌표 없음</span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : null}
            </>
          )}
        </section>

        {/* ── 커뮤니티 게시판 ── */}
        <section className="board-section" aria-label="게시판 글">
          <div className="account-section-head">
            <div>
              <p className="eyebrow">자유 · 창업·양도 · 장비·부품 · 광고/홍보</p>
              <h2>게시판 글</h2>
            </div>
            <span className="account-section-count">{formatNumber(visiblePosts.length)}건</span>
          </div>

          <div className="chip-row board-chips" role="group" aria-label="게시판 카테고리 필터">
            <button
              type="button"
              className={`chip${postCat === 'all' ? ' is-active' : ''}`}
              onClick={() => setPostCat('all')}
              aria-pressed={postCat === 'all'}
            >
              전체
            </button>
            {BOARD_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`chip${postCat === cat ? ' is-active' : ''}`}
                onClick={() => setPostCat(cat)}
                aria-pressed={postCat === cat}
              >
                {cat}
              </button>
            ))}
          </div>

          {visiblePosts.length === 0 ? (
            <div className="card-empty">이 카테고리에 등록된 글이 없어요. 첫 글을 남겨 보세요.</div>
          ) : (
            <div className="post-list">
              {visiblePosts.map((p) => (
                <button key={p.id} type="button" className="post-card" onClick={() => setSelectedPostId(p.id)}>
                  <span className={`post-cat-badge${p.isAd ? ' is-ad' : ''}`}>{p.category}</span>
                  <span className="post-main">
                    <span className="post-title">{p.title}</span>
                    <span className="post-meta">
                      <span>{p.author}</span>
                      <span>·</span>
                      <span>{p.time}</span>
                      <span>·</span>
                      <span>조회 {formatNumber(p.views)}</span>
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {selectedPost ? <PostDetailSheet post={selectedPost} onClose={() => setSelectedPostId(null)} /> : null}

      {writeOpen ? (
        <PostFormModal
          defaultAuthor={accountName ?? ''}
          onClose={() => setWriteOpen(false)}
          onSubmit={(draft) => {
            onCreatePost(draft);
            setWriteOpen(false);
            setPostCat('all');
          }}
        />
      ) : null}
    </div>
  );
}

function PostDetailSheet({ post, onClose }: { post: BoardPost; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="sheet-root" role="dialog" aria-modal="true" aria-label={`${post.title} 글 상세`}>
      <button type="button" className="sheet-backdrop" aria-label="글 상세 닫기" onClick={onClose} />
      <aside className="detail-sheet post-sheet">
        <div className="sheet-handle" aria-hidden="true" />
        <header className="detail-head">
          <div className="detail-badges">
            <span className={`post-cat-badge${post.isAd ? ' is-ad' : ''}`}>{post.category}</span>
            {post.isAd ? <span className="status-badge">광고 슬롯</span> : null}
          </div>
          <button type="button" className="icon-btn sheet-close" onClick={onClose} aria-label="닫기">
            <XIcon size={20} />
          </button>
        </header>
        <div className="detail-scroll">
          <h2 className="detail-name">{post.title}</h2>
          <p className="listing-sheet-meta">
            {post.author} · {post.time} · 조회 {formatNumber(post.views)}
          </p>
          <div className="post-body">
            {post.body.split('\n').map((line, i) => (
              <p key={i}>{line || '\u00a0'}</p>
            ))}
          </div>
          <button type="button" className="btn btn-secondary btn-block" onClick={onClose}>
            목록으로
          </button>
        </div>
      </aside>
    </div>
  );
}

function PostFormModal({
  defaultAuthor,
  onClose,
  onSubmit,
}: {
  defaultAuthor: string;
  onClose: () => void;
  onSubmit: (draft: BoardPostDraft) => void;
}) {
  const [category, setCategory] = useState<BoardCategory>('자유');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [author, setAuthor] = useState(defaultAuthor);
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

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('글 제목을 입력해 주세요.');
      return;
    }
    if (!body.trim()) {
      setError('글 내용을 입력해 주세요.');
      return;
    }
    onSubmit({
      category,
      title: title.trim(),
      body: body.trim(),
      author: author.trim() || '익명',
    });
  };

  return (
    <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="post-form-title">
      <button type="button" className="modal-backdrop" aria-label="글쓰기 닫기" onClick={onClose} />
      <div className="modal-card post-form-card">
        <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="닫기">
          <XIcon size={20} />
        </button>
        <p className="eyebrow">커뮤니티 글쓰기</p>
        <h2 id="post-form-title">+ 글쓰기</h2>

        <form onSubmit={handleSubmit} noValidate>
          <div className="field-row two">
            <div className="field">
              <label htmlFor="post-category">카테고리</label>
              <select id="post-category" value={category} onChange={(e) => setCategory(e.target.value as BoardCategory)}>
                {BOARD_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="post-author">작성자</label>
              <input
                id="post-author"
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="예: 예비사장님"
                maxLength={20}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="post-title">제목</label>
            <input
              ref={titleRef}
              id="post-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              placeholder="글 제목을 입력하세요"
              maxLength={80}
              aria-invalid={Boolean(error)}
            />
          </div>

          <div className="field">
            <label htmlFor="post-body">내용</label>
            <textarea
              id="post-body"
              rows={4}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                if (error) setError('');
              }}
              placeholder="내용을 입력하세요"
              maxLength={1000}
              aria-invalid={Boolean(error)}
            />
          </div>

          {error ? (
            <p className="form-error" role="alert">
              <AlertIcon size={15} />
              <span>{error}</span>
            </p>
          ) : null}

          <button type="submit" className="btn btn-primary btn-lg btn-block">
            등록하기
          </button>
        </form>
      </div>
    </div>
  );
}
