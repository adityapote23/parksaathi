const staticCache = 'parkzone-demo-v4';
const images = ['/images/river-temple.jpg', '/images/parking.jpg', '/manifest.webmanifest', '/icon.png', '/icon-192.png'];

async function cacheApp() {
  const response = await fetch('/', { cache: 'reload' });
  if (!response.ok) throw new Error('Could not cache the ParkZone page.');
  const app = await response.clone().text();
  const assets = [...app.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g)].map(match => match[1]);
  const cache = await caches.open(staticCache);
  await cache.addAll([...images, ...assets]);
  const styleSheets = await Promise.all(assets.filter(asset => asset.endsWith('.css')).map(async asset => {
    const style = await cache.match(asset);
    return style ? style.text() : '';
  }));
  const fonts = new Set(styleSheets.flatMap(styles => [...styles.matchAll(/url\(["']?(\/assets\/[^"')]+\.woff2)["']?\)/g)].map(match => match[1])));
  await cache.addAll([...fonts]);
  await cache.put('/', response);
}

self.addEventListener('install', event => event.waitUntil(cacheApp().then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('parkzone-') && key !== staticCache).map(key => caches.delete(key))))
    .then(() => self.clients.claim())
));
self.addEventListener('message', event => {
  if (event.data === 'cache-app') event.waitUntil(cacheApp().then(() => event.ports[0]?.postMessage(true), () => event.ports[0]?.postMessage(false)));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match('/', { cacheName: staticCache })));
  } else if (url.pathname.startsWith('/assets/') || images.includes(url.pathname)) {
    // These same-origin files have identical contents for every request origin.
    event.respondWith(caches.match(event.request, { cacheName: staticCache, ignoreVary: true })
      .then(cached => cached || fetch(event.request)));
  }
});
