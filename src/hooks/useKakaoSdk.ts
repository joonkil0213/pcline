import { useEffect, useState } from 'react';

export type KakaoSdkState = 'no_key' | 'loading' | 'ready' | 'error';

let loadPromise: Promise<void> | null = null;
let loadedKey = '';

function scriptSrc(key: string): string {
  return `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&autoload=false&libraries=clusterer,services`;
}

/**
 * 카카오맵 JS SDK 를 동적으로 로드한다.
 * - autoload=false + libraries=clusterer,services
 * - 스크립트 로드 후 kakao.maps.load(callback) 이 완료되어야 지도 API 사용 가능
 */
export function loadKakaoSdk(key: string): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if (loadPromise && loadedKey === key) return loadPromise;

  loadedKey = key;
  loadPromise = new Promise<void>((resolve, reject) => {
    let settled = false;
    const finish = (ok: boolean, error?: unknown) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (ok) resolve();
      else reject(error instanceof Error ? error : new Error('카카오맵 SDK를 불러오지 못했어요'));
    };

    const timer = window.setTimeout(() => finish(false, new Error('카카오맵 SDK 로드 시간 초과')), 12000);

    const bootMaps = () => {
      try {
        const kakao = window.kakao;
        if (!kakao || !kakao.maps || typeof kakao.maps.load !== 'function') {
          finish(false, new Error('카카오맵 SDK 객체가 없어요'));
          return;
        }
        kakao.maps.load(() => finish(true));
      } catch (err) {
        finish(false, err);
      }
    };

    const existing = document.getElementById('kakao-maps-sdk') as HTMLScriptElement | null;
    if (existing) {
      if (window.kakao?.maps) {
        bootMaps();
      } else {
        existing.addEventListener('load', bootMaps, { once: true });
        existing.addEventListener('error', () => finish(false, new Error('카카오맵 스크립트 오류')), { once: true });
      }
      return;
    }

    const script = document.createElement('script');
    script.id = 'kakao-maps-sdk';
    script.type = 'text/javascript';
    script.async = true;
    script.src = scriptSrc(key);
    script.onload = () => bootMaps();
    script.onerror = () => finish(false, new Error('카카오맵 스크립트를 불러오지 못했어요'));
    document.head.appendChild(script);
  }).catch((err: unknown) => {
    loadPromise = null;
    loadedKey = '';
    throw err;
  });

  return loadPromise;
}

export function useKakaoSdk(appKey: string): KakaoSdkState {
  const key = appKey.trim();
  const [state, setState] = useState<KakaoSdkState>(() => (key ? 'loading' : 'no_key'));

  useEffect(() => {
    if (!key) {
      setState('no_key');
      return;
    }
    let alive = true;
    setState('loading');
    loadKakaoSdk(key)
      .then(() => {
        if (alive) setState('ready');
      })
      .catch(() => {
        if (alive) setState('error');
      });
    return () => {
      alive = false;
    };
  }, [key]);

  return state;
}
