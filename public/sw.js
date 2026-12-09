const CACHE_NAME = 'pfm-shell-v0.19.2'
const PRECACHE_URLS = [
  '/manifest.webmanifest',
  '/favicon.svg',
  '/offline.html',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('pfm-shell-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

function isCacheableSameOriginStatic(request, url) {
  if (request.method !== 'GET') return false
  if (url.origin !== self.location.origin) return false
  if (request.headers.has('authorization')) return false
  if (url.pathname === '/sw.js') return false
  return true
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)

  if (!isCacheableSameOriginStatic(request, url)) {
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const contentType = response.headers.get('content-type') || ''
          const cacheControl = (response.headers.get('cache-control') || '').toLowerCase()
          const isPrivateOrNoStore = cacheControl.includes('no-store') || cacheControl.includes('private')
          if (response.ok && response.type === 'basic' && contentType.includes('text/html') && !isPrivateOrNoStore) {
            const copy = response.clone()
            void caches.open(CACHE_NAME).then((cache) => cache.put('/', copy))
          }
          return response
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME)
          const cachedShell = await cache.match('/')
          if (cachedShell) return cachedShell
          const offlineFallback = await cache.match('/offline.html')
          return offlineFallback || Response.error()
        }),
    )
    return
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request)
        if (cached) return cached
        const response = await fetch(request)
        if (response.ok && response.type === 'basic') {
          void cache.put(request, response.clone())
        }
        return response
      }),
    )
    return
  }

  if (
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/favicon.svg' ||
    url.pathname === '/manifest.webmanifest'
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request)
        const networkFetch = fetch(request)
          .then((response) => {
            if (response.ok && response.type === 'basic') {
              void cache.put(request, response.clone())
            }
            return response
          })
          .catch(() => cached)
        return cached || networkFetch
      }),
    )
  }
})
