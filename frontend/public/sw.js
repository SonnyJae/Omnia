// Omnia 서비스 워커: 앱 화면(정적 파일)만 캐시한다.
// /api 응답은 캐시하지 않는다 → 오프라인 데이터는 로드맵 6단계(IndexedDB)에서 처리.
// 캐시 구조를 바꾸면 VERSION 을 올릴 것 (이전 캐시는 activate 때 삭제됨).
const VERSION = 'v2' // v2: 하위 경로 배포(GitHub Pages /Omnia/) 대응
const CACHE = `omnia-${VERSION}`
// 앱이 올라간 경로 ('/' 또는 '/Omnia/'). 서비스 워커는 앱 루트에 있으므로 scope 가 곧 앱 경로
const BASE = new URL(self.registration.scope).pathname
const PRECACHE = ['', 'manifest.webmanifest', 'favicon.svg', 'icons/icon-192.png'].map((p) => BASE + p)

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith(BASE + 'api/')) {
    return // 브라우저 기본 동작
  }

  // 페이지 이동: 네트워크 우선 (항상 최신 index.html), 오프라인이면 캐시된 앱 셸
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(BASE, copy))
          return res
        })
        .catch(() => caches.match(BASE)),
    )
    return
  }

  // 빌드 산출물(assets/*)은 파일명에 해시가 있어 불변 → 캐시 우선
  if (url.pathname.startsWith(BASE + 'assets/')) {
    event.respondWith(
      caches.match(req).then((hit) => hit ?? fetch(req).then((res) => {
        const copy = res.clone()
        caches.open(CACHE).then((c) => c.put(req, copy))
        return res
      })),
    )
    return
  }

  // 그 외(아이콘 등): 캐시 먼저 보여주고 뒤에서 갱신
  event.respondWith(
    caches.match(req).then((hit) => {
      const network = fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(req, copy))
        }
        return res
      })
      return hit ?? network
    }),
  )
})
