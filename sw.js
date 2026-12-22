const CACHE = 'hwloader-v3';

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return c.addAll(['./', './index.html', './style.css', './script.js', './manifest.webmanifest'])
        .catch(function () {});
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.map(function (k) { if (k !== CACHE) return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.searchParams.has('nocache')) {
    e.respondWith((async function () {
      try { await self.registration.unregister(); } catch (err) {}
      const ks = await caches.keys();
      await Promise.all(ks.map(function (k) { return caches.delete(k); }));
      return fetch(req);
    })());
    return;
  }

  if (url.hostname.endsWith('supabase.co') && url.pathname.indexOf('/storage/v1/object/public/') === 0) {
    e.respondWith(caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && (res.ok || res.type === 'opaque')) {
          const cp = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, cp); });
        }
        return res;
      });
    }));
    return;
  }

  if (url.origin === location.origin || url.hostname.endsWith('jsdelivr.net')) {
    e.respondWith(fetch(req).then(function (res) {
      if (res && res.ok) {
        const cp = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, cp); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        if (hit) return hit;
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    }));
    return;
  }
});
