import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertIcon, SparklesIcon, XIcon } from './Icons';

interface SignupModalProps {
  onClose: () => void;
  onSubmit: (input: { email: string; name: string }) => { ok: true } | { ok: false; error: string };
  onQuickDemo: () => { ok: true } | { ok: false; error: string };
}

interface FieldErrors {
  email?: string;
  name?: string;
  password?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * 경량 회원가입 모달.
 * 가입 완료 즉시 30분 무료 체험이 시작된다. (현재는 Supabase 연동 전 데모 저장 = localStorage)
 */
export function SignupModal({ onClose, onSubmit, onQuickDemo }: SignupModalProps) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    emailRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const next: FieldErrors = {};
    const trimmedEmail = email.trim();
    const trimmedName = name.trim();
    if (!trimmedEmail) next.email = '이메일을 입력해 주세요.';
    else if (!EMAIL_RE.test(trimmedEmail)) next.email = '올바른 이메일 형식이 아니에요. (예: name@example.com)';
    if (!trimmedName) next.name = '이름(닉네임)을 입력해 주세요.';
    else if (trimmedName.length > 20) next.name = '이름(닉네임)은 20자 이하로 입력해 주세요.';
    if (password.length < 6) next.password = '비밀번호는 6자 이상 입력해 주세요.';

    setErrors(next);
    setFormError('');
    if (Object.keys(next).length > 0) return;

    const result = onSubmit({ email: trimmedEmail, name: trimmedName });
    if (!result.ok) setFormError(result.error);
  };

  const handleQuick = () => {
    setFormError('');
    const result = onQuickDemo();
    if (!result.ok) setFormError(result.error);
  };

  return (
    <div className="modal-root" role="dialog" aria-modal="true" aria-labelledby="signup-title">
      <button type="button" className="modal-backdrop" aria-label="회원가입 닫기" onClick={onClose} />
      <div className="modal-card signup-card">
        <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="닫기">
          <XIcon size={20} />
        </button>

        <div className="modal-badge emerald">
          <SparklesIcon size={22} />
        </div>
        <p className="eyebrow">30분 무료 체험</p>
        <h2 id="signup-title">회원가입하고 30분 무료로 보기</h2>
        <p className="modal-desc">
          가입 즉시 30분 카운트다운이 시작돼요. 30분 동안 전국 18,069개 매장 핀·검색·상세·찜·메모를 모두 써 볼 수 있어요.
        </p>

        <form onSubmit={handleSubmit} noValidate>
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

        <div className="divider">
          <span>또는</span>
        </div>

        <button type="button" className="btn btn-secondary btn-block" onClick={handleQuick}>
          데모 간편 가입으로 바로 시작
        </button>

        <p className="modal-fineprint">
          무료 체험은 1계정 1회 30분 · 지금은 Supabase 연동 전 데모 저장(localStorage)이라 이 브라우저에만 기록돼요.
        </p>
      </div>
    </div>
  );
}
