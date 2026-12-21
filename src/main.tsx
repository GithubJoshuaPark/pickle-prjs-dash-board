import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/dashboard.css';
// Step 4 — 라이브 공통 스크립트가 런타임에 주입하던 스타일을 같은 순서로 import 한다.
import './styles/font-size.css';
import './styles/prj-btn.css';
import './styles/font-select.css';
import './styles/pwa-install.css';
import './styles.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('#root element not found in index.html');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Service Worker(public/sw.js → dist/sw.js) 등록 — 프로덕션 빌드(dist/)에서만.
// 개발 서버(HMR)에서는 캐시 간섭을 막기 위해 등록하지 않는다.
// CACHE_NAME 은 빌드마다 vite.config.ts 가 `dashboard-sw-YYYYMMDD-HHmmss-shortSha` 로 자동 주입한다.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, {
        scope: import.meta.env.BASE_URL,
        updateViaCache: 'none',
      })
      .catch(() => {
        /* 등록 실패(사설 브라우징·권한 등)는 앱 동작에 영향을 주지 않는다 */
      });
  });
}
