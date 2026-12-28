import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1' },
  test: {
    // 로컬 .env 에 실제 카카오 키가 있어도 테스트는 항상 '미리보기 모드' 기준으로 결정적으로 돌아가게 고정
    env: { VITE_KAKAO_MAP_KEY: '' },
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    css: false,
    restoreMocks: true,
    testTimeout: 20000,
    hookTimeout: 20000,
  },
});
