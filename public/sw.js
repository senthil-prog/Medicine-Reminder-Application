'use strict';
const CACHE = 'mediminder-v1';
const SHELL = ['/', '/css/styles.css', '/js/app.js', '/manifest.webmanifest', '/icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first (always fresh), fall back to cache when offline. API calls are never cached.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || caches.match('/')))
  );
});

self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch { data = {}; }
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      const focused = wins.find((w) => w.visibilityState === 'visible' && w.focused);
      if (focused) {
        focused.postMessage({ type: 'reminder', data });
        return;
      }
      const hasDoses = data.doses && data.doses.length;
      return self.registration.showNotification(data.title || 'MediMinder', {
        body: data.body || '',
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag: 'dose-' + (data.time || 'test'),
        renotify: true,
        requireInteraction: !!hasDoses,
        vibrate: [200, 100, 200, 100, 300],
        data,
        actions: hasDoses ? [{ action: 'taken', title: 'Mark as taken' }] : [],
      });
    })
  );
});

self.addEventListener('notificationclick', (e) => {
  const data = e.notification.data || {};
  e.notification.close();
  if (e.action === 'taken' && data.doses && data.doses.length) {
    e.waitUntil(
      Promise.all(
        data.doses.map((d) =>
          fetch('/api/doses', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ schedule_id: d.schedule_id, date: d.date, status: 'taken' }),
          })
        )
      ).catch(() => {})
    );
    return;
  }
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      if (wins.length) return wins[0].focus();
      return self.clients.openWindow('/#/today');
    })
  );
});
