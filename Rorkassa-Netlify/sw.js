/* Rørkassa – service worker (versjon 9.9.11).
   1) Gjør at Android lager en ekte app med eget ikon når du legger Rørkassa på hjemskjermen.
   2) Viser en enkel «Ingen nett»-side i stedet for nettleserens feilside når du er uten dekning.
   3) Push-varsler når en administrator slår dem på under Innstillinger.
   Den mellomlagrer ingen filer og endrer ikke hvordan siden lastes når du har nett. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  try { if (self.registration.navigationPreload) await self.registration.navigationPreload.enable(); } catch (err) {}
  await self.clients.claim();
})()));

const OFFLINE = `<!doctype html><html lang="nb"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#1A3D33"><title>Rørkassa – ingen nett</title>
<style>html,body{margin:0;height:100%;background:#0C211B;color:#F4EEE2;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
main{min-height:100%;display:grid;place-items:center;text-align:center;padding:32px 24px;box-sizing:border-box}
img{width:112px;height:112px;border-radius:26px;box-shadow:0 10px 30px #0008}h1{font-size:22px;margin:22px 0 6px}p{margin:0 auto 22px;max-width:320px;color:#C9D6CF}
button{font:600 16px inherit;font-family:inherit;background:#E07B3C;color:#fff;border:0;border-radius:12px;padding:14px 26px;min-height:48px}</style></head>
<body><main><div><img src="/rorkassa-glassjul-192.png" alt=""><h1>Ingen nett akkurat nå</h1><p>Rørkassa trenger dekning for å åpne. Prøv igjen når du har nett, så er alt som før.</p><button onclick="location.reload()">Prøv igjen</button></div></main>
<script>addEventListener('online',()=>location.reload())</script></body></html>`;

self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith((async () => {
    try {
      const pre = await e.preloadResponse;
      if (pre) return pre;
      return await fetch(e.request);
    } catch (err) {
      return new Response(OFFLINE, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
    }
  })());
});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Rørkassa', {
    body: d.body || '',
    icon: '/rorkassa-glassjul-192.png',
    badge: '/rorkassa-jul-badge-96.png',
    tag: d.tag || undefined,
    data: { url: d.url || '/#oppsett' }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/#oppsett', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const win = list.find(c => new URL(c.url).origin === self.location.origin);
    if (win) {
      win.postMessage({ type: 'rk-open', url });
      return win.focus();
    }
    return self.clients.openWindow(url);
  }));
});
