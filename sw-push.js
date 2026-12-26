/* Forex Nerds — app notifications, loaded by sw.js. It only shows what our server sends (netlify/lib/push.mjs)
   and opens the page when one is tapped. */
self.addEventListener("push", (e) => {
  let n = {};
  try { n = e.data.json(); } catch {}
  // Phones take the permission away from sites that receive a message and show nothing, so there is always one
  e.waitUntil(self.registration.showNotification(n.title || "New alert", {
    body: n.body || "Open ForexNerds to see it.", tag: n.tag || "alert", renotify: true,
    icon: "/assets/app-icon-192.png", timestamp: n.at || Date.now(), data: { url: n.url || "/alerts.html" }
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "/alerts.html", self.location.origin);
  e.waitUntil((async () => {
    const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = !url.search && pages.find((p) => new URL(p.url).pathname === url.pathname);
    if (open) return open.focus();
    return self.clients.openWindow(url.href);
  })());
});
