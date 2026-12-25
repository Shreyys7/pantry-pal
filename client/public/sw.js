self.addEventListener('push', event => {
  const data = (() => { try { return event.data?.json() || {}; } catch { return { body: event.data?.text() || '' }; } })();
  event.waitUntil(self.registration.showNotification(data.title || 'Pantry Pal reminder', {
    body: data.body || 'Something in your kitchen needs attention.',
    tag: data.tag || 'pantrypal-reminder',
    data: { url: data.url || '/#pantry' },
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const destination = new URL(event.notification.data?.url || '/#pantry', self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
    const existing = windows.find(client => client.url.startsWith(self.location.origin));
    if (existing) return existing.navigate(destination).then(() => existing.focus());
    return self.clients.openWindow(destination);
  }));
});
