import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: 기본은 './' — Capacitor WebView(file:// 또는 https://localhost)와 로컬 미리보기에서 동작하는 상대 경로.
// GitHub Pages(https://joonkil0213.github.io/pcline/) 빌드에서는 VITE_BASE=/pcline/ 를 넘겨
// 자산과 데이터(pcbang_*.json)가 모두 /pcline/ 아래에서 로드되도록 한다.
const base = process.env.VITE_BASE || './';

export default defineConfig({
  plugins: [react()],
  base,
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
});
