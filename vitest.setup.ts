import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { vi } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(here, 'public', 'data');

// public/data/*.json 을 실제 파일에서 읽어 돌려주는 fetch 목 (테스트용)
const fetchMock = vi.fn(async (input: unknown): Promise<Response> => {
  let url = '';
  if (typeof input === 'string') url = input;
  else if (input instanceof URL) url = input.href;
  else if (typeof input === 'object' && input !== null && 'url' in input) url = String((input as { url: unknown }).url);

  const match = url.match(/data\/([^/?#]+)$/);
  if (match) {
    const file = path.join(dataDir, decodeURIComponent(match[1]));
    if (fs.existsSync(file)) {
      const text = fs.readFileSync(file, 'utf8');
      return new Response(text, { status: 200, headers: { 'content-type': 'application/json' } });
    }
  }
  return new Response('not found', { status: 404 });
});

vi.stubGlobal('fetch', fetchMock);

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', ResizeObserverMock);

if (typeof globalThis.requestAnimationFrame !== 'function') {
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 0));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
}

// jsdom 은 레이아웃 크기를 계산하지 않으므로 FallbackMap 측정용 가상 뷰포트(390x640)를 돌려준다
const fakeRect = {
  x: 0,
  y: 0,
  top: 0,
  left: 0,
  right: 390,
  bottom: 640,
  width: 390,
  height: 640,
  toJSON() {
    return this;
  },
};
HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
  return fakeRect as unknown as DOMRect;
};
