import { useEffect, useRef, useState, type FormEvent } from 'react';
import { REFERRAL_CODE_RE, normalizeEmail } from '../lib/access';
import { REFERRAL_BONUS_POINTS } from '../lib/constants';
import { formatNumber } from '../lib/format';
import { AlertIcon, XIcon } from './Icons';

export type AuthTab = 'login' | 'signup';

interface SignupModalProps {
  /** 처음 열릴 때 보여 줄 탭 (기본: 회원가입) */
  initialTab?: AuthTab;
  onClose: () => void;
  onSubmit: (input: {
    email: string;
    name: string;
    password: string;
    referralCode?: string;
  }) => { ok: true } | { ok: false; error: string };
  onLogin: (input: { email: string; password: string }) => { ok: true } | { ok: false; error: string };
  /** 공개 집계 요약의 최근 신규 인허가 건수 (매장명·주소 없음) */
  noticeNewCount?: number | null;
  noticeLatestDate?: string | null;
}

interface FieldErrors {
  email?: string;
  name?: string;
  password?: string;
  referral?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 로그인 · 회원가입 모달 — 회원가입 완료 즉시 30분 무료 체험이 시작되고, 가입한 계정으로 다시 로그인할 수 있다. */
export function SignupModal({
  initialTab = 'signup',
  onClose,
  onSubmit,
  onLogin,
  noticeNewCount,
  noticeLatestDate,
}: SignupModalProps) {
  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // 탭이 바뀌면 오류를 지우고 이메일 칸으로 포커스
  useEffect(() => {
    setErrors({});
    setFormError('');
    emailRef.current?.focus();
  }, [tab]);

  const switchTab = (next: AuthTab) => {
    if (next !== tab) setTab(next);
  };

  const handleSignupSubmit = (e: FormEvent) => {
    e.preventDefault();
    const next: FieldErrors = {};
    const trimmedEmail = email.trim();
    const trimmedName = name.trim();
    if (!trimmedEmail) next.email = '이메일을 입력해 주세요.';
    else if (!EMAIL_RE.test(trimmedEmail)) next.email = '올바른 이메일 형식이 아니에요. (예: name@example.com)';
    if (!trimmedName) next.name = '이름(닉네임)을 입력해 주세요.';
    else if (trimmedName.length > 20) next.name = '이름(닉네임)은 20자 이하로 입력해 주세요.';
    if (password.length < 6) next.password = '비밀번호는 6자 이상 입력해 주세요.';
    const trimmedReferral = referralCode.trim().toUpperCase();
    if (trimmedReferral && !REFERRAL_CODE_RE.test(trimmedReferral)) {
      next.referral = '추천인 코드는 PCL-XXXX 형식이에요. (예: PCL-AB12)';
    }

    setErrors(next);
    setFormError('');
    if (Object.keys(next).length > 0) return;

    const result = onSubmit({
      email: trimmedEmail,
      name: trimmedName,
      password,
      referralCode: trimmedReferral || undefined,
    });
    if (!result.ok) setFormError(result.error);
  };

  const handleLoginSubmit = (e: FormEvent) => {
    e.preventDefault();
    const next: FieldErrors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) next.email = '이메일을 입력해 주세요.';
    else if (!EMAIL_RE.test(trimmedEmail)) next.email = '올바른 이메일 형식이 아니에요. (예: name@example.com)';
    if (!loginPassword) next.password = '비밀번호를 입력해 주세요.';

    setErrors(next);
    setFormError('');
    if (Object.keys(next).length > 0) return;

    const result = onLogin({ email: normalizeEmail(trimmedEmail), password: loginPassword });
    if (!result.ok) setFormError(result.error);
  };

  const bonusText = `${formatNumber(REFERRAL_BONUS_POINTS)}P`;

  return (
    <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <button
        type="button"
        className="modal-backdrop"
        aria-label={tab === 'login' ? '로그인 닫기' : '회원가입 닫기'}
        onClick={onClose}
      />
      <div className="modal-card signup-card">
        <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="닫기">
          <XIcon size={20} />
        </button>

        <div className="auth-tabs" role="tablist" aria-label="로그인 · 회원가입">
          <button
            type="button"
            role="tab"
            id="auth-tab-login"
            aria-selected={tab === 'login'}
            aria-controls="auth-panel"
            className={`auth-tab${tab === 'login' ? ' is-active' : ''}`}
            onClick={() => switchTab('login')}
          >
            로그인
          </button>
          <button
            type="button"
            role="tab"
            id="auth-tab-signup"
            aria-selected={tab === 'signup'}
            aria-controls="auth-panel"
            className={`auth-tab${tab === 'signup' ? ' is-active' : ''}`}
            onClick={() => switchTab('signup')}
          >
            회원가입
          </button>
        </div>

        <div id="auth-panel" role="tabpanel" aria-labelledby={`auth-tab-${tab}`}>
          {tab === 'login' ? (
            <>
              <h2 id="auth-title">로그인</h2>
              <p className="modal-desc">
                가입한 이메일과 비밀번호로 로그인하세요. 무료 체험·구독 상태와 추천인 코드는 그대로 이어집니다.
              </p>

              <form onSubmit={handleLoginSubmit} noValidate>
                <div className="field">
                  <label htmlFor="login-email">이메일</label>
                  <input
                    ref={emailRef}
                    id="login-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    aria-invalid={Boolean(errors.email)}
                  />
                  {errors.email ? <p className="field-error">{errors.email}</p> : null}
                </div>

                <div className="field">
                  <label htmlFor="login-password">비밀번호</label>
                  <input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="비밀번호"
                    aria-invalid={Boolean(errors.password)}
                  />
                  {errors.password ? <p className="field-error">{errors.password}</p> : null}
                </div>

                {formError ? (
                  <p className="form-error" role="alert">
                    <AlertIcon size={15} />
                    <span>{formError}</span>
                  </p>
                ) : null}

                <button type="submit" className="btn btn-primary btn-lg btn-block">
                  로그인하기
                </button>
              </form>

              <p className="modal-fineprint">
                계정이 없으면 회원가입 탭에서 가입하고 30분 무료 체험을 시작할 수 있습니다.
              </p>
            </>
          ) : (
            <>
              <p className="eyebrow">30분 무료 체험</p>
              <h2 id="auth-title">회원가입하고 30분 무료로 보기</h2>
              <p className="modal-desc">
                가입 즉시 30분 카운트다운이 시작됩니다. 30분 동안 전국 18,069개 매장 핀·검색·상세·찜·메모를 모두 써 볼 수
                있어요.
              </p>

              <div className="signup-notice" role="note" aria-label="공지 요약">
                <p>
                  <strong>신규 인허가 {noticeNewCount ?? 0}곳 · 상호변경 자동 업데이트</strong> — 지금 가입하시면 30분 동안
                  전국 18,647곳 지도와 변동 공지를 무료로 보실 수 있어요.
                  {noticeLatestDate ? <span className="signup-notice-date"> ({noticeLatestDate} 기준)</span> : null}
                </p>
              </div>

              <form onSubmit={handleSignupSubmit} noValidate>
                <div className="field">
                  <label htmlFor="signup-email">이메일</label>
                  <input
                    ref={emailRef}
                    id="signup-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    aria-invalid={Boolean(errors.email)}
                  />
                  {errors.email ? <p className="field-error">{errors.email}</p> : null}
                </div>

                <div className="field-row">
                  <div className="field">
                    <label htmlFor="signup-name">이름 (닉네임)</label>
                    <input
                      id="signup-name"
                      type="text"
                      autoComplete="nickname"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="예: 규태"
                      maxLength={20}
                      aria-invalid={Boolean(errors.name)}
                    />
                    {errors.name ? <p className="field-error">{errors.name}</p> : null}
                  </div>
                  <div className="field">
                    <label htmlFor="signup-password">비밀번호</label>
                    <input
                      id="signup-password"
                      type="password"
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="6자 이상"
                      aria-invalid={Boolean(errors.password)}
                    />
                    {errors.password ? <p className="field-error">{errors.password}</p> : null}
                  </div>
                </div>

                <div className="field referral-field">
                  <div className="referral-label-row">
                    <label htmlFor="signup-referral">추천인 코드 (선택)</label>
                    <span className="referral-points-note">입력 시 양쪽 {bonusText} 지급</span>
                  </div>
                  <input
                    id="signup-referral"
                    type="text"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value)}
                    placeholder="PCL-XXXX"
                    maxLength={8}
                    autoCapitalize="characters"
                    autoComplete="off"
                    aria-invalid={Boolean(errors.referral)}
                  />
                  {errors.referral ? <p className="field-error">{errors.referral}</p> : null}
                </div>

                {formError ? (
                  <p className="form-error" role="alert">
                    <AlertIcon size={15} />
                    <span>{formError}</span>
                  </p>
                ) : null}

                <button type="submit" className="btn btn-primary btn-lg btn-block">
                  가입하고 30분 무료 시작
                </button>
              </form>

              <p className="modal-fineprint">무료 체험은 1계정 1회 30분 제공됩니다.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
