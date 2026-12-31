import { useEffect, useState } from 'react';
import { isBlockedShortcut, isEditableTarget } from '../lib/protection';

/**
 * 캡처 · 유출 방지 전역 방어 훅.
 *   - 우클릭(contextmenu) · 복사(copy) · 잘라내기(cut) · 드래그(dragstart) 차단
 *     → 단, input / textarea / contenteditable 안에서는 정상 동작 (검색 · 글쓰기 · 로그인 · 메모)
 *   - 단축키 차단: PrintScreen · F12 · Ctrl/Cmd+P · Ctrl/Cmd+S(Shift 포함) · Ctrl/Cmd+Shift+I/J/C · Ctrl/Cmd+U
 *   - 탭 이탈(visibilitychange → hidden) · 창 포커스 이탈(window.blur) 시 유료 화면을 블러 가림 처리
 *     → 다시 보이거나(window focus · 포커스 복귀) 다시 만지면(pointerdown · keydown · touchstart) 즉시 해제
 *
 * 반환값 shielded: true 면 App 이 `.app-shell.is-capture-shielded` 와 가림 안내를 표시한다.
 * CSS 블러만 켜고 끄므로 지도 인스턴스·스크롤·입력 상태를 건드리지 않는다 (모바일 스크롤 오작동 없음).
 */
export function useContentProtection(): boolean {
  const [shielded, setShielded] = useState(false);

  useEffect(() => {
    const blockUnlessEditable = (e: Event) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!isBlockedShortcut(e)) return;
      e.preventDefault();
      e.stopPropagation();
      // PrintScreen 은 일부 브라우저에서 기본 동작을 막을 수 없으므로, 클립보드에 남은 캡처본을 비우려고 시도한다 (권한 없으면 조용히 무시).
      if (e.key === 'PrintScreen') {
        try {
          const clip = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
          if (clip && typeof clip.writeText === 'function') {
            void clip.writeText('').catch(() => undefined);
          }
        } catch {
          /* 권한 없음 · 미지원 브라우저 무시 */
        }
      }
    };

    const onVisibility = () => {
      setShielded(Boolean(document.hidden));
    };
    const onBlur = () => setShielded(true);
    const release = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setShielded(false);
    };

    document.addEventListener('contextmenu', blockUnlessEditable, true);
    document.addEventListener('copy', blockUnlessEditable, true);
    document.addEventListener('cut', blockUnlessEditable, true);
    document.addEventListener('dragstart', blockUnlessEditable, true);
    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', release);
    document.addEventListener('pointerdown', release, true);
    document.addEventListener('keydown', release, true);
    document.addEventListener('touchstart', release, { capture: true, passive: true });

    return () => {
      document.removeEventListener('contextmenu', blockUnlessEditable, true);
      document.removeEventListener('copy', blockUnlessEditable, true);
      document.removeEventListener('cut', blockUnlessEditable, true);
      document.removeEventListener('dragstart', blockUnlessEditable, true);
      window.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', release);
      document.removeEventListener('pointerdown', release, true);
      document.removeEventListener('keydown', release, true);
      document.removeEventListener('touchstart', release, true);
    };
  }, []);

  return shielded;
}
