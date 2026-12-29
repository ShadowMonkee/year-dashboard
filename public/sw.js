// Shows reminders, also when the app is closed. It stores nothing and does not touch normal page loads.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch { /* show something, or iOS takes the permission away */ }
  e.waitUntil(self.registration.showNotification(m.title || 'Year Dashboard', { body: m.body || '', tag: m.tag, icon: '/icon-512.png', data: { url: m.url } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const hash = /^#\/[\w/-]*$/.test(e.notification.data?.url) ? e.notification.data.url : '#/today';
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (open) { open.postMessage({ go: hash }); return open.focus(); }
    return self.clients.openWindow(`/${hash}`);
  })());
});
