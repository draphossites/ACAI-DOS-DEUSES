const panel = new URL('vendedor.html', self.registration.scope).href;
const icon = new URL('comandas-192.png', self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('push', (event) => {
  const test = event.data?.text() === 'test';
  event.waitUntil(self.registration.showNotification(test ? 'Açaí dos Deuses' : 'Chegou pedido!', {
    body: test ? 'Notificações de pedidos funcionando.' : 'Novo pedido recebido. Toque para abrir as comandas.',
    icon,
    lang: 'pt-BR',
    silent: false,
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const current = windows.find(({ url }) => url.split('#')[0].split('?')[0] === panel);
    if (current) await current.focus();
    else await self.clients.openWindow(panel);
  })());
});
