import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Pickle Projects Dashboard — React 19 + Vite 6 + TypeScript.
// 엔트리는 루트 index.html 하나다(Step 5에서 index.vite.html 을 index.html 로 전환).
// 정적 자산(assets/ · data/ · 아이콘 · manifest)은 public/ 에서 dist/ 로 그대로 복사된다.
export default defineConfig({
  plugins: [react()],
  base: '/pickle-prjs-dash-board/',
  build: {
    outDir: 'dist',
  },
});
