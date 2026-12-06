// Orbit offline cache: every program opens without internet. The version changes with each build.
const CACHE = "orbit-202612061817";
const FILES = ["./", "apple-touch-icon.png", "assist.js", "assistant.html", "calendar.html", "cards.html", "diary.html", "echo.html", "focus.html", "goals.html", "icon-192.png", "icon-512.png", "index.html", "kit.css", "kit.js", "manifest.webmanifest", "notes.html", "projects.html", "remind.html", "stories.js", "summa.html", "themes.css", "today.html", "manifest.webmanifest"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("orbit-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match("index.html"))));
});
self.addEventListener("notificationclick", e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: "window" }).then(cs => cs.length ? cs[0].focus() : self.clients.openWindow("./remind.html"))); });