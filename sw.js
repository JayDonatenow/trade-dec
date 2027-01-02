/* Keeps the app's own files on the device so it opens fast and works offline.
   Live prices always come fresh from Coinbase and are never stored here. */
const CACHE = 'trade-desk-v15';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/tokens.css', 'css/base-from-desk.css', 'css/practice.css', 'css/school.css', 'css/theme.css', 'css/upush.css', 'css/site.css', 'css/app.css', 'css/polish.css', 'css/desk.css', 'css/steel.css', 'js/config.js', 'js/vendor/supabase.js', 'js/runtime.js', 'js/stream.js', 'js/chart.js', 'js/stocks.js', 'js/auth.js', 'js/live.js', 'js/alerts.js', 'css/doc.css', 'terms.html', 'privacy.html', 'risk.html', 'setup.html', 'js/practice.js', 'js/school.js', 'js/shell.js', 'img/icon.svg', 'img/icon-192.png', 'img/icon-512.png', 'img/icon-180.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // prices, fonts and account data go straight to the network
  // network first, so a new version shows at once; the stored copy is the fallback when offline
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match('index.html'))));
});

// Alerts: show the notification the alerts service sent, even when Trade Desk is closed.
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch { m = { title: 'Trade Desk', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(m.title || 'Trade Desk', {
    body: m.body || '', tag: m.tag || 'trade-desk', icon: 'img/icon-192.png', badge: 'img/icon-192.png',
    data: { url: m.url || './' }, renotify: true,
  }));
});
// Tapping it opens Trade Desk (or brings the open tab forward).
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url.startsWith(self.registration.scope)) { c.focus(); if ('navigate' in c) c.navigate(url).catch(() => {}); return; }
    return clients.openWindow(url);
  }));
});
