import { useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  AccessStatus,
  BoardCategory,
  BoardCategoryFilter,
  BoardPost,
  BoardPostDraft,
  ChangesSummary,
} from '../types';
import { BOARD_CATEGORIES } from '../lib/constants';
import { formatNumber } from '../lib/format';
import { AlertIcon, PlusIcon, XIcon } from './Icons';
import { AdBannerSlot } from './AdBannerSlot';

interface BoardScreenProps {
  status: AccessStatus;
  canView: boolean;
  posts: BoardPost[];
  /** 공개 집계 전용 (매장명·주소 없음) */
  changesSummary: ChangesSummary | null;
  /** 공공데이터 기준일 (YYYY-MM-DD) */
  dataUpdatedAt: string;
  onOpenSignup: () => void;
  onOpenPlans: () => void;
  onCreatePost: (draft: BoardPostDraft) => void;
  accountName: string | null;
}

/** 게시판 탭 — 전체 공개 공지사항 + 커뮤니티 글 (변동 공지 상세는 PC방지도 > 신규 인허가) */
export function BoardScreen({
  status,
  canView,
  posts,
  changesSummary,
  dataUpdatedAt,
  onOpenSignup,
  onOpenPlans,
  onCreatePost,
  accountName,
}: BoardScreenProps) {
  const [postCat, setPostCat] = useState<BoardCategoryFilter>('all');
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [writeOpen, setWriteOpen] = useState(false);

  // 전체 공개 집계 (요약 파일에는 매장명·주소가 없다)
  const publicCounts = changesSummary?.counts ?? null;
  const newCountText = publicCounts ? formatNumber(publicCounts.new) : '…';

  const selectedPost = selectedPostId ? posts.find((p) => p.id === selectedPostId) ?? null : null;
  const visiblePosts = posts.filter((p) => postCat === 'all' || p.category === postCat);

  return (
    <div className="page">
      <div className="page-inner board-page">
        <div className="page-head-row">
          <header className="page-head">
            <p className="eyebrow">커뮤니티</p>
            <h1>게시판</h1>
            <p className="page-sub">공지사항과 PC방 창업·양도 커뮤니티</p>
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
              <p>
                상세 내역과 지도 위치는 <strong>PC방지도 &gt; 신규 인허가</strong>에서 무료 30분 체험 또는 구독 회원에게
                열려 있습니다.
              </p>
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
              <span className="notice-sub">구독·체험 회원입니다 — PC방지도 &gt; 신규 인허가에서 매장별 상세를 확인하세요.</span>
            ) : status === 'guest' ? (
              <span className="notice-sub">가입 즉시 30분 무료 · 1계정 1회</span>
            ) : null}
          </div>
        </section>

        <AdBannerSlot variant="bottom" />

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
