/* Pickle Projects Dashboard — Service Worker (React + Vite 단일 SPA · CACHE_NAME 자동 버전)
 *
 *  - 프리캐시: 앱 셸(`./`, `./index.html`, `./manifest.webmanifest`, 아이콘, `data/*.json`) +
 *    설치 시 `index.html` 에서 읽은 Vite 해시 번들(`/assets/index-<hash>.js|css`)
 *    — 실패한 항목이 있어도 설치는 깨지지 않는다(`Promise.allSettled`).
 *  - HTML 네비게이션 · `data/dashboard.json` · `data/pickle-prjs-dash-board_i18n.json`:
 *    Network-First (실패 시 캐시 폴백, HTML 은 캐시된 앱 셸로 폴백).
 *  - 정적 JS/CSS/이미지/폰트(`assets/` 등): Cache-First — 캐시에 없으면 네트워크 후 저장,
 *    해시가 없는 작은 스크립트(`public/assets/*.js`)는 캐시를 돌려주며 백그라운드로 갱신한다.
 *  - 같은 오리진 GET 만 처리 — Firebase( gstatic SDK · Firestore · RTDB · Storage ) ·
 *    GitHub API · 웹폰트 같은 외부 요청과 `/api/` · `sw.js` 는 가로채지도 캐싱하지도 않는다.
 *  - activate 에서 현재 CACHE_NAME 외 이전 `dashboard-sw-*` 캐시만 삭제한다
 *    (같은 `github.io` 오리진의 다른 앱 캐시 `tld-*` · `daily-express-sw-*` 는 절대 건드리지 않는다).
 *  - CACHE_NAME 은 빌드할 때마다 vite.config.ts(sw-cache-version 플러그인)가 dist/sw.js 의 값을
 *    'dashboard-sw-YYYYMMDD-HHmmss-shortSha' 로 자동 치환한다 — 수동 버전 범프는 필요 없다.
 */
const CACHE_NAME = 'dashboard-sw-dev';
const PREFIX = 'dashboard-sw-';
const SCOPE = self.registration.scope; // 예: https://githubjoshuapark.github.io/pickle-prjs-dash-board/
const INDEX_URL = new URL('./index.html', SCOPE).href;

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './data/dashboard.json',
  './data/pickle-prjs-dash-board_i18n.json',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './favicon-32.png'
];

// Network-First 로 항상 최신 데이터를 우선하는 JSON (실패 시 캐시 폴백)
const NETWORK_FIRST_FILES = [
  '/data/dashboard.json',
  '/data/pickle-prjs-dash-board_i18n.json'
];

/** index.html 의 <script src> · <link rel="stylesheet" href> 에서 Vite 해시 번들(/assets/*.js|css) URL 을 찾는다. */
function extractBundleUrls(html) {
  const urls = new Set();
  const tagRe = /<(script|link)\b[^>]*>/gi;
  let m;
  while ((m = tagRe.exec(html))) {
    const tag = m[0];
    if (m[1].toLowerCase() === 'link' && !/rel=["']stylesheet["']/i.test(tag)) continue;
    const attr = tag.match(/(?:src|href)=["']([^"']+)["']/i);
    if (!attr) continue;
    try {
      const u = new URL(attr[1], SCOPE);
      if (u.origin !== self.location.origin) continue;
      if (!/\/assets\/.+\.(?:js|css)$/.test(u.pathname)) continue;
      urls.add(u.href);
    } catch (_e) {
      /* ignore */
    }
  }
  return Array.from(urls);
}

/** Vite 가 해시를 붙인 번들 파일명인가? (내용이 바뀌면 파일명이 바뀌므로 백그라운드 갱신이 불필요) */
function isHashedAsset(pathname) {
  return /\/assets\/[A-Za-z0-9._-]+-[A-Za-z0-9_-]{6,}\.(?:js|css)$/.test(pathname);
}

/** 네트워크 응답을 캐시에 저장할 때 쓰는 키 — 원본 요청의 cache 모드(no-store 등)와 무관하게 저장한다. */
function cacheKey(url) {
  return new Request(url.href);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE_NAME);
        await Promise.allSettled(
          CORE_ASSETS.map((url) => cache.add(new Request(url, { cache: 'reload' })))
        );
        // 설치 시점의 index.html 을 다시 읽어 최신 해시 번들도 함께 프리캐시한다.
        const res = await fetch(INDEX_URL, { cache: 'reload' });
        if (res && res.ok) {
          const html = await res.clone().text();
          const bundles = extractBundleUrls(html);
          await Promise.allSettled(
            bundles.map((url) => cache.add(new Request(url, { cache: 'reload' })))
          );
          await cache.put(INDEX_URL, res);
        }
      } catch (_e) {
        /* 오프라인 설치 등 — 프리캐시 실패로 설치를 깨뜨리지 않는다 */
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME && k.startsWith(PREFIX))
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (_e) {
    return;
  }
  // 같은 오리진의 http(s) 정적 자산만 다룬다 — 외부 요청(Firebase SDK gstatic · Firestore · RTDB · Storage · GitHub API · 웹폰트)은 통과.
  if (url.origin !== self.location.origin) return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  // Service Worker 스크립트 자체와 /api/ 경로는 캐시 오염을 막기 위해 그대로 네트워크로 보낸다.
  if (url.pathname.endsWith('/sw.js')) return;
  if (/\/api\//.test(url.pathname)) return;

  // 1) 페이지 네비게이션(HTML) — Network-First + 실패 시 캐시된 앱 셸 폴백
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const scopePath = new URL(SCOPE).pathname;
        const indexPath = new URL(INDEX_URL).pathname;
        try {
          const fresh = await fetch(req);
          if (fresh && fresh.ok) {
            if (url.pathname === scopePath || url.pathname === indexPath) {
              cache.put(INDEX_URL, fresh.clone()).catch(() => undefined);
            }
            return fresh;
          }
          if (url.pathname.startsWith(scopePath)) {
            const shell = (await cache.match(INDEX_URL)) || (await cache.match(SCOPE));
            if (shell) return shell;
          }
          return fresh;
        } catch (_err) {
          const exact = await cache.match(req, { ignoreSearch: true });
          if (exact) return exact;
          const shell = (await cache.match(INDEX_URL)) || (await cache.match(SCOPE));
          if (shell) return shell;
          return Response.error();
        }
      })()
    );
    return;
  }

  // 2) 대시보드 데이터 JSON — Network-First(최신 데이터 우선) → 캐시 폴백
  if (NETWORK_FIRST_FILES.some((p) => url.pathname.endsWith(p))) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          const fresh = await fetch(req);
          if (fresh && fresh.ok) {
            cache.put(cacheKey(url), fresh.clone()).catch(() => undefined);
          }
          return fresh;
        } catch (_err) {
          const cached = await cache.match(cacheKey(url), { ignoreSearch: true });
          return cached || Response.error();
        }
      })()
    );
    return;
  }

  // 3) 정적 JS/CSS/이미지/폰트 — Cache-First (+ 캐시에 없으면 저장 · 해시 없는 스크립트는 백그라운드 갱신)
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const key = cacheKey(url);
      const cached = await cache.match(key, { ignoreSearch: true });
      if (cached) {
        if (/\.(?:js|css)$/.test(url.pathname) && !isHashedAsset(url.pathname)) {
          fetch(req)
            .then((fresh) => {
              if (fresh && fresh.ok && fresh.type === 'basic') {
                cache.put(key, fresh.clone()).catch(() => undefined);
              }
            })
            .catch(() => undefined);
        }
        return cached;
      }
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok && fresh.type === 'basic') {
          cache.put(key, fresh.clone()).catch(() => undefined);
        }
        return fresh;
      } catch (_err) {
        return Response.error();
      }
    })()
  );
});
