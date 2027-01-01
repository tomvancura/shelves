// Keeps the app's own files so it opens quickly and without a connection. Library data always comes from Supabase.
// The build fills in the version and the files (see vite.config.ts).
const VERSION = __VERSION__;
const FILES = __FILES__;
const HOME = self.registration.scope;
const MINE = `shelves ${HOME} `; // previews share the live app's storage, so each address names its own
const CACHE = MINE + VERSION;

self.addEventListener("install", e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map(f => new Request(new URL(f, HOME), { cache: "reload" })));
  await self.skipWaiting();
})()));

self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const name of await caches.keys()) {
    // "shelves" was the only cache before the app was built with Vite. The live app clears it, previews leave it.
    if ((name.startsWith(MINE) && name !== CACHE) || (name === "shelves" && !HOME.includes("/preview/"))) await caches.delete(name);
  }
  await clients.claim();
})()));

self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || !u.href.startsWith(HOME) || u.search) return;
  const path = u.href.slice(HOME.length);
  if (path.startsWith("preview/") || path.endsWith(".mp4")) return; // films are played straight from the network
  // The page itself comes from the network when there is one, so a new version shows at once.
  if (e.request.mode === "navigate") e.respondWith(fetch(e.request, { cache: "no-cache" }).catch(() => kept(HOME)));
  // The names of built files change with their contents, so a kept one is never out of date.
  else if (path.startsWith("assets/")) e.respondWith(kept(u.href).then(r => r.ok ? r : fetch(e.request)));
  else e.respondWith(fetch(e.request).catch(() => kept(u.href)));
});

// A photo has been read while the app was closed or out of sight. Phones insist that every message is shown.
self.addEventListener("push", e => {
  const { title, body } = e.data?.json() ?? { title: "Shelves", body: "Your photo has been read." };
  e.waitUntil(self.registration.showNotification(title, { body, icon: "icon-192.png", tag: "reading" }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil((async () => {
    const open = (await clients.matchAll({ type: "window", includeUncontrolled: true })).filter(c => c.url.startsWith(HOME) && !c.url.slice(HOME.length).startsWith("preview/"));
    await (open[0] ? open[0].focus() : clients.openWindow(HOME));
  })());
});

const kept = async url => (await (await caches.open(CACHE)).match(url)) || Response.error();
