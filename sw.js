const CACHE_NAME = 'mums-games-v10';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/apple-touch-icon.png',
  './shared/css/tokens.css',
  './shared/css/base.css',
  './shared/css/hub.css',
  './shared/js/app.js',
  './shared/js/daily.js',
  './shared/js/games-registry.js',
  './shared/js/pwa.js',
  './shared/js/share.js',
  './shared/js/sound.js',
  './shared/js/storage.js',
  './games/spider-solitaire/spider.css',
  './games/spider-solitaire/engine.js',
  './games/spider-solitaire/hints.js',
  './games/spider-solitaire/storage.js',
  './games/spider-solitaire/renderer.js',
  './games/spider-solitaire/drag.js',
  './games/spider-solitaire/index.js',
  './games/wordle/wordle.css',
  './games/wordle/words.js',
  './games/wordle/engine.js',
  './games/wordle/storage.js',
  './games/wordle/index.js',
  './games/connections/connections.css',
  './games/connections/puzzles.js',
  './games/connections/engine.js',
  './games/connections/storage.js',
  './games/connections/index.js',
  './games/village-mystery/mystery.css',
  './games/village-mystery/themes.js',
  './games/village-mystery/engine.js',
  './games/village-mystery/storage.js',
  './games/village-mystery/index.js',
  './games/missing-vowels/missing-vowels.css',
  './games/missing-vowels/categories.js',
  './games/missing-vowels/engine.js',
  './games/missing-vowels/storage.js',
  './games/missing-vowels/index.js',
  './games/picture-cross/picture-cross.css',
  './games/picture-cross/puzzles.js',
  './games/picture-cross/engine.js',
  './games/picture-cross/storage.js',
  './games/picture-cross/index.js',
  './games/mini-crossword/crossword.css',
  './games/mini-crossword/puzzles.js',
  './games/mini-crossword/engine.js',
  './games/mini-crossword/storage.js',
  './games/mini-crossword/index.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

function isStaticImage(pathname) {
  return /\.(png|svg|jpg|jpeg|webp|ico)$/i.test(pathname);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (isStaticImage(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => {
          if (cached) return cached;
          if (request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return undefined;
        })
      )
  );
});
