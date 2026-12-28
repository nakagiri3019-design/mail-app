const CACHE_PREFIX = 'sbi-app-cache-';
const CACHE_NAME = CACHE_PREFIX + 'v240';
const PRECACHE_URLS = [
  './',
  './index.html',
  './bankcheck.js',
  './cloudsync.js',
  './admin.js',
  './statement.js',
  './meisai_mincho.ttf',
  './manifest.json',
  './manifest-nakagiri.json',
  './manifest-avantia.json',
  './manifest-efstyle.json',
  './manifest-mentor.json',
  './manifest-levanta.json',
  './manifest-vaion.json',
  './manifest-sys.json',
  './manifest-eightrun.json',
  './manifest-yks.json',
  './sbi_icon_192.png',
  './sbi_icon_512.png',
  './sbi_icon_maskable_192.png',
  './sbi_icon_maskable_512.png',
  './apple-touch-icon.png',
  './icons/icon_atm.png',
  './icons/icon_debit.png',
  './icons/icon_furikomi.png',
  './icons/icon_meisai.png',
  './icons/icon_member.png',
  './icons/icon_payeasy.png',
  './icons/icon_zandaka.png',
  './icons/loan_robot.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      )
    ).then(() => self.clients.claim())
  );
});

// Network-first: 常に最新を取得し、オフライン時はキャッシュにフォールバック
// cache: 'no-cache' … ブラウザに残った古いファイル（GitHub Pages は最大10分）をそのまま使わず、毎回サーバーに最新か確認する
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (new URL(event.request.url).origin !== self.location.origin) return;   // クラウド同期などの外部通信には関わらない
  event.respondWith(
    fetch(event.request, { cache: 'no-cache' }).then((response) => {
      if (response.ok && response.type === 'basic') {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
      }
      return response;
    }).catch(() => caches.match(event.request))
  );
});
