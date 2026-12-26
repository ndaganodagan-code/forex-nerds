/* ForexNerds app: the "no internet" page, and alert notifications (sw-push.js).

   Every page, price, alert, login and payment comes straight from the internet, as on
   the normal website. The only thing kept on the phone is offline.html, shown when a page
   can't be reached. Don't add other files to the cache: members would see old versions.

   If you edit offline.html, change the number in CACHE so phones fetch the new one. */
importScripts("/sw-push.js");

const CACHE = "forexnerds-offline-2";
const OFFLINE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const res = await fetch(OFFLINE, { cache: "reload" });
    if (!res.ok) throw new Error(`offline page: ${res.status}`);
    // A fresh Response, because browsers refuse a redirected one for a page load
    const page = new Response(await res.text(), { headers: { "Content-Type": "text/html; charset=utf-8" } });
    await (await caches.open(CACHE)).put(OFFLINE, page);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    // Lets the browser start loading the page without waiting for this file to wake up
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  // Only opening a page is handled. Scripts, data, sign-in and payments are left alone
  if (request.mode !== "navigate" || request.method !== "GET") return;
  if (new URL(request.url).pathname.startsWith("/api/")) return;
  event.respondWith((async () => {
    try {
      return (await event.preloadResponse) || (await fetch(request));
    } catch {
      return (await caches.match(OFFLINE, { cacheName: CACHE })) || Response.error();
    }
  })());
});
