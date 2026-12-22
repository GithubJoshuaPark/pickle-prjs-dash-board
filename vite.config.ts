import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// Pickle Projects Dashboard — React 19 + Vite 6 + TypeScript.
// 엔트리는 루트 index.html 하나다(Step 5에서 index.vite.html 을 index.html 로 전환).
// 정적 자산(assets/ · data/ · 아이콘 · manifest · sw.js)은 public/ 에서 dist/ 로 그대로 복사된다.
// Service Worker 캐시 버전은 빌드마다 dist/sw.js 의 CACHE_NAME 을
// `dashboard-sw-YYYYMMDD-HHmmss-shortSha` 로 자동 주입한다(수동 범프 불필요).

const ROOT = dirname(fileURLToPath(import.meta.url));
const SW_PREFIX = 'dashboard-sw';

/** UTC 빌드 시각(YYYYMMDD-HHmmss) + git short SHA(실패 시 local) → 예: dashboard-sw-20261222-073015-a1b2c3d */
function swCacheVersion(): string {
  const iso = new Date().toISOString(); // YYYY-MM-DDTHH:mm:ss.sssZ
  const stamp = `${iso.slice(0, 10).replace(/-/g, '')}-${iso.slice(11, 19).replace(/:/g, '')}`;
  let sha = 'local';
  try {
    sha = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim() || 'local';
  } catch {
    /* git 이 없거나 저장소 밖이면 local */
  }
  return `${SW_PREFIX}-${stamp}-${sha}`;
}

/**
 * 빌드 산출물 dist/sw.js 의 `const CACHE_NAME = '...';` 한 줄을 자동 버전으로 치환한다.
 * public/sw.js 의 `dashboard-sw-dev` 는 개발/미빌드용 기본값이며, 빌드 결과에는 절대 남지 않는다.
 * 치환 대상이 없으면(또는 dist/sw.js 가 없으면) 빌드를 실패시킨다.
 */
function swCacheVersionPlugin(): Plugin {
  return {
    name: 'dashboard-sw-cache-version',
    apply: 'build',
    closeBundle() {
      const swFile = resolve(ROOT, 'dist', 'sw.js');
      if (!existsSync(swFile)) {
        throw new Error('[sw-cache-version] dist/sw.js 가 없습니다. public/sw.js 를 확인하세요.');
      }
      const version = swCacheVersion();
      const before = readFileSync(swFile, 'utf8');
      const after = before.replace(
        /^const CACHE_NAME = '[^']*';/m,
        `const CACHE_NAME = '${version}';`
      );
      if (after === before) {
        throw new Error("[sw-cache-version] dist/sw.js 에서 const CACHE_NAME = '...'; 를 찾지 못했습니다.");
      }
      writeFileSync(swFile, after, 'utf8');
      console.log(`[sw-cache-version] dist/sw.js CACHE_NAME = '${version}'`);
    },
  };
}

export default defineConfig({
  plugins: [react(), swCacheVersionPlugin()],
  base: '/pickle-prjs-dash-board/',
  build: {
    outDir: 'dist',
  },
});
