const CACHE = "nowro-shell-v14";
// v13: take over at once so returning visitors stop using an older worker,
// and never pre-cache the home page (it is v4 now and always loaded fresh).
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) =>
        c.addAll([
          "/brand/logo.webp",
          "/favicon.png",
          "/icon-192.png",
          "/icon-512.png",
          "/manifest.webmanifest",
          "/offline.html",
        ]),
      )
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("nowro-shell-") && k !== CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim())
      // v14: pages opened under an older worker may still show the retired
      // in-app home. Reload them once so they get the v4 home, but never a
      // page in the middle of signing in.
      .then(() => self.clients.matchAll ? self.clients.matchAll({ type: "window" }) : [])
      .then((list) =>
        Promise.all(
          list
            .filter((c) => c.url && !/[?&](login|signin_error)=|#/.test(c.url) && c.navigate)
            .map((c) => c.navigate(c.url).catch(() => {})),
        ),
      ),
  ),
);
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (
    e.request.method !== "GET" ||
    u.origin !== location.origin ||
    u.pathname.startsWith("/api/") ||
    u.pathname.startsWith("/.well-known/") ||
    (u.search && e.request.mode !== "navigate")
  )
    return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (
          r.ok &&
          !u.search &&
          ["script", "style", "image"].includes(
            e.request.destination,
          )
        ) {
          const copy = r.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return r;
      })
      .catch(() =>
        e.request.mode === "navigate"
          ? caches.match("/offline.html").then((r) => r || Response.error())
          : caches.match(e.request).then((r) => r || Response.error()),
      ),
  );
});
