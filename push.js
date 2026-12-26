/* Forex Nerds — the "Notifications on this device" part of the Alerts page. sw-push.js shows the notifications, /api/push sends them. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s), A = window.FNAuth;
  const HOME = "forexnerds.online";       // one address only, or a member would get everything twice
  const buttons = { on: $("#pushOn"), test: $("#pushTest"), off: $("#pushOff") };
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  let worker = null, device = null, key = "", pro = false;

  function say(text, ...shown) {
    $("#pushText").textContent = text;
    for (const [name, b] of Object.entries(buttons)) b.hidden = !shown.includes(name);
  }
  const message = (text, good) => { $("#pushMsg").textContent = text; $("#pushMsg").classList.toggle("is-ok", !!good); };
  async function post(body) {
    const res = await fetch("/api/push", {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await A.getToken()}` }, body: JSON.stringify(body)
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out.error || `Notifications answered ${res.status}`);
    return out;
  }
  const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const late = (ms) => new Promise((_, no) => setTimeout(() => no(new Error("The app part of the website didn't start")), ms));

  function paint() {
    if (Notification.permission === "denied") {
      return say(ios ? "Notifications are blocked. On your phone, open Settings, then Notifications, then ForexNerds, and allow them. Then open this page again."
        : "Notifications are blocked for this website. Open the site settings next to the address bar, allow notifications, then reload this page.");
    }
    if (device) say(`On. ${pro ? "The alerts you chose below, new signals, news and reminders" : "New signals, news and your receipts"} come to this device, even when the website is closed.`, "test", "off");
    else say(`Get ${pro ? "the alerts you chose below, new signals, news and reminders" : "new signals, news and your receipts"} on this device, even when the website is closed.`, "on");
  }

  async function start(e) {
    pro = e.detail;
    $("#push").hidden = false;
    if (![HOME, "127.0.0.1", "localhost"].includes(location.hostname)) return say(`To turn on notifications, open this page at ${HOME}.`);
    if (ios && !installed) return say("On an iPhone or iPad, notifications work only in the app. In Safari, tap Share, then Add to Home Screen. Open ForexNerds from your Home Screen, log in there, and come back to this page.");
    if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) return say("This browser can't show notifications. Try Chrome, Edge, Firefox or Safari, and keep it up to date.");
    say("Checking this device…");
    try {
      worker = await Promise.race([navigator.serviceWorker.ready, late(15000)]);
      ({ key } = await post({ action: "key" }));
      device = await worker.pushManager.getSubscription();
      // Made with an older key: the browser would refuse our notifications
      if (device?.options?.applicationServerKey && String(new Uint8Array(device.options.applicationServerKey)) !== String(bytes(key))) { await device.unsubscribe(); device = null; }
      if (device && Notification.permission === "granted") await post({ action: "on", device });    // keeps our record right, also if someone else logged in here
      paint();
    } catch (e) { console.warn("Notifications unavailable", e); say("Notifications can't be reached right now. Reload the page to try again."); }
  }

  const TAPS = {
    async on() {
      // First thing after the tap, or iPhones refuse to ask
      if ((await Notification.requestPermission()) !== "granted") return Notification.permission === "denied" ? "" : "To get notifications, tap the button again and choose Allow.";
      const made = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
      try { await post({ action: "on", device: made }); } catch (e) { await made.unsubscribe().catch(() => {}); throw e; }
      device = made;
      await post({ action: "test", endpoint: device.endpoint }).catch((e) => console.warn("Test not sent", e));
      return "Notifications are on ✓ We sent a test.";
    },
    async test() { await post({ action: "test", endpoint: device.endpoint }); return "Test sent ✓ It should show in a few seconds."; },
    async off() {
      const { endpoint } = device;
      await device.unsubscribe(); device = null;
      await post({ action: "off", endpoint }).catch((e) => console.warn("Device not removed", e));   // the server drops it at the next alert anyway
      return "Notifications are off on this device.";
    }
  };
  for (const [name, b] of Object.entries(buttons)) {
    b.addEventListener("click", async () => {
      b.disabled = true; message("");
      try { const text = await TAPS[name](); message(text, text.includes("✓")); }
      catch (e) { console.warn(e); message("That didn't work. Please try again."); }
      finally { b.disabled = false; paint(); }
    });
  }
  document.addEventListener("fn:alerts", start, { once: true });
})();
