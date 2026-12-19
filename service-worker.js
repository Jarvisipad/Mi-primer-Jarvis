const CACHE = 'jarvis-ipad-v03';
const LAB_CACHE = 'jema-lab-shell-v1';
const LAB_URL = new URL('jema-laboratorio-50.html', self.registration.scope);

const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(FILES))
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  // No tocar las grabaciones de saludo ni otras cachés de este origen.
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // La edición de Windows consulta la red al abrirse; no reutilizar HTML vencido.
  const windowsURL = new URL('jema-conversacion-windows.html', self.registration.scope);
  if (event.request.mode === 'navigate' && url.origin === windowsURL.origin && url.pathname === windowsURL.pathname) {
    event.respondWith(fetch(event.request, {cache: 'no-store'}).catch(async error => {
      const cached = await caches.match(event.request);
      if (cached) return cached;
      throw error;
    }));
    return;
  }

  // El icono de JEMA 5.0 mantiene su URL, pero al abrir en línea busca la versión nueva.
  // No se mezclan las páginas, credenciales o memorias de JARVIS y del laboratorio.
  if (event.request.mode === 'navigate' && url.origin === LAB_URL.origin && url.pathname === LAB_URL.pathname) {
    let write = Promise.resolve();
    const response = fetch(event.request, {cache: 'no-store'}).then(async result => {
      if (result.ok) {
        const copy = result.clone();
        write = caches.open(LAB_CACHE).then(cache => cache.put(LAB_URL.href, copy)).catch(() => {});
        return result;
      }
      if (result.status < 500) return result;
      const cached = await caches.open(LAB_CACHE).then(cache => cache.match(LAB_URL.href)).catch(() => null);
      return cached || result;
    }).catch(async error => {
      const cached = await caches.open(LAB_CACHE).then(cache => cache.match(LAB_URL.href)).catch(() => null);
      if (cached) return cached;
      throw error;
    });
    event.respondWith(response);
    event.waitUntil(response.then(() => write).catch(() => {}));
    return;
  }

  // Consultar siempre la versión más reciente de index.html
  if (
    url.origin === self.location.origin &&
    (url.pathname.endsWith('/') || url.pathname.endsWith('/index.html'))
  ) {
    event.respondWith(
      fetch(event.request).then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then(cache =>
            cache.put(event.request, copy)
          );
        }
        return response;
      }).catch(() => caches.match(event.request))
    );
    return;
  }

  // Para los demás archivos, conservar el funcionamiento de la caché
  event.respondWith(
    caches.match(event.request).then(response =>
      response || fetch(event.request)
    )
  );
});

// RECIBIR NOTIFICACIONES PUSH
self.addEventListener('push', event => {
  let payload = {};

  try {
    payload = event.data ? event.data.json() : {};
  } catch (error) {
    payload = {};
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || 'JARVIS', {
      body: payload.body || 'Tienes un recordatorio.',
      icon: './icon.svg',
      badge: './icon.svg',
      tag: payload.tag || 'jarvis-reminder',
      data: {
        url: payload.url || './'
      }
    })
  );
});

// ABRIR JARVIS AL TOCAR LA NOTIFICACIÓN
self.addEventListener('notificationclick', event => {
  event.notification.close();

  const url = event.notification.data?.url || './';

  event.waitUntil(
    self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    }).then(clients => {
      const client = clients.find(c =>
        c.url.startsWith(self.location.origin)
      );

      if (client) {
        return client.focus();
      }

      return self.clients.openWindow(url);
    })
  );
});
