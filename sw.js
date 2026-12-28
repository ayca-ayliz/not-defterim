// Not Defterim — service worker
// Görevi: defterin dosyalarını ve Firebase kodunu telefona/bilgisayara kaydetmek,
// böylece internet hiç yokken de defter açılır. Notların kendisine dokunmaz:
// notlar her zaman cihazın kendi kaydında (localStorage) ve Firebase'de durur.
//
// Yeni bir sürüm yayınlarken CACHE adındaki sayıyı bir artır (v1 → v2);
// böylece eski kayıt silinir ve herkes yeni dosyaları alır.
// index.html içindeki id="appVer" numarasını da aynı yap (Ayarlar'da görünür).
const CACHE = 'not-defterim-v13';
const CORE = ['./', './index.html', './manifest.json', './icon.svg', './icon-192.png', './icon-512.png'];
const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const SDK_FILES = ['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(f => SDK + f);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE);
    // Firebase kodu: biri alınamazsa kurulum yine de tamamlansın
    await Promise.all(SDK_FILES.map(u => cache.add(u).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Sayfanın kendisi: önce internetten en yeni hâli, internet yoksa kayıtlı hâli
  if (req.mode === 'navigate' || (url.origin === location.origin && url.pathname.endsWith('/index.html'))) {
    event.respondWith((async () => {
      try {
        // tarayıcının kendi önbelleğini atla: her açılışta sitedeki en yeni sürüm gelsin
        const fresh = await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' });
        if (!fresh.ok) throw new Error('sayfa alınamadı');
        const cache = await caches.open(CACHE);
        cache.put('./index.html', fresh.clone());
        return fresh;
      } catch (e) {
        return (await caches.match('./index.html')) || (await caches.match('./')) || Response.error();
      }
    })());
    return;
  }

  // Simgeler, manifest, Firebase kodu ve yazı tipi: önce kayıtlı hâli (hızlı ve internetsiz çalışır)
  const cacheFirst = url.origin === location.origin || url.href.startsWith(SDK) ||
    url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!cacheFirst) return;   // Firebase giriş ve veritabanı istekleri doğrudan internete gider

  event.respondWith((async () => {
    const hit = await caches.match(req);
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') (await caches.open(CACHE)).put(req, res.clone());
      return res;
    } catch (e) {
      return Response.error();
    }
  })());
});
