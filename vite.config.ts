import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Step 1 — Vite + React + TypeScript 전환 골격.
// 라이브 GitHub Pages 앱(index.html · css/ · js/ · assets/ · data/)은 Step 5까지 그대로 보존한다.
// 따라서 Step 1의 Vite 엔트리는 index.vite.html 이고, Step 5에서 index.html 로 교체한다.
export default defineConfig({
  plugins: [react()],
  base: '/pickle-prjs-dash-board/',
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: 'index.vite.html',
    },
  },
});
