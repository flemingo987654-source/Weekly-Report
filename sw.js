const CACHE = 'msb-wr-v7';
const STATE_CACHE = 'wr-state';
const ASSETS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS))
      .catch(() => {})
  );
  /* Do NOT auto-call skipWaiting() here: lets installed PWAs show ONE clean "Update available" popup */
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(k => k !== CACHE && k !== STATE_CACHE)
          .map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isNav = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');

  if (isNav) {
    /* Network-first for HTML so Vercel / GitHub updates appear right away, with offline cache fallback */
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put('./index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('./index.html').then(r => r || caches.match('./')))
    );
    return;
  }

  /* Stale-while-revalidate for icons & manifest */
  event.respondWith(
    caches.match(req).then(cached => {
      const fresh = fetch(req).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => cached);
      return cached || fresh;
    })
  );
});

/* Background periodic sync check for report-day notifications (Android installed PWA) */
self.addEventListener('periodicsync', event => {
  if (event.tag !== 'wr-check') return;
  event.waitUntil((async () => {
    try {
      const sc = await caches.open(STATE_CACHE);
      const res = await sc.match('state.json');
      if (!res) return;
      const st = await res.json();
      const now = new Date();
      const pad = n => String(n).padStart(2, '0');
      const todayIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

      /* Respect Vacation Mode (manual pause, current vacation week, or scheduled vacation date range) */
      const inVacRange = !!(st.vacFrom || st.vacTo)
        && (!st.vacFrom || todayIso >= st.vacFrom)
        && (!st.vacTo || todayIso <= st.vacTo);
      if (st.vacManual || st.vacWeek || inVacRange) return;

      const dow = now.getDay(); // 0=Sun starts the new week, so report days are Thu/Fri/Sat
      const due = dow >= (st.day || 5) && dow !== 0;
      const parts = [];
      if (due && st.left > 0) {
        parts.push(`${st.left} class(es) still pending for this week.`);
      }
      if (st.prevUnsent > 0) {
        parts.push(`${st.prevUnsent} unsent report(s) from previous week(s).`);
      }
      if (!parts.length) return;
      await self.registration.showNotification('Weekly Register — MSB Mumbai', {
        body: parts.join(' '),
        icon: './icon-192.png',
        badge: './icon-192.png',
        tag: 'wr-due',
        data: { url: './' }
      });
    } catch (e) {}
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const client of list) {
        if ('focus' in client) return client.focus();
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
