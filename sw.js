/* Service Worker — 离线可用 + 首屏快 */
const CACHE = 'eng-trainer-v20';
const CORE = [
  './',
  './index.html',
  './manifest.json',
  './assets/css/app.css?v=19',
  './assets/js/content.js?v=19',
  './assets/js/store.js?v=19',
  './assets/js/audio.js?v=19',
  './assets/js/speech.js?v=19',
  './assets/js/app.js?v=19',
  './assets/js/vendor/transformers.min.js?v=19',
  './assets/icon.svg',
  './assets/icon-180.png',
  './assets/icon-192.png',
  './assets/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  /* 模型文件（models/）：交给 transformers.js 自己的缓存，Service Worker 不重复存一份 */
  if (req.url.indexOf('/models/') >= 0) return;

  /* 页面导航：网络优先，离线回退缓存 */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
    );
    return;
  }

  /* 静态资源：先用缓存，后台更新（stale-while-revalidate） */
  e.respondWith(
    caches.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res.ok && new URL(req.url).origin === location.origin) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
