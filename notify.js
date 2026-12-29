/* Forex Nerds — keeps app notifications on, on every page. They are on by default: once a member has allowed them on a
   device, they stay on until that member turns them off on the Alerts page (push.js).
   Phones, iPhones above all, sometimes drop a device by themselves. So every visit checks it, and puts it back without asking.
   A browser asks "Allow?" only after a tap, so a member who was never asked sees a small bar with a button.
   window.FNNotify: here(), start(), turnOn(), turnOff(), check(). auth.js handles logging out. */
(function () {
  "use strict";
  const A = window.FNAuth;
  const HOME = "forexnerds.online";       // one address only, or a member would get everything twice
  const LATER_MS = 7 * 86400000;          // "×" on the bar: ask again after a week
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} }
  };
  const OFF = () => `fn_push_off_${A.user?.id}`, LATER = "fn_push_later";
  const here = () => [HOME, "127.0.0.1", "localhost"].includes(location.hostname);
  const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  let worker = null, key = "", device = null, started = null;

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

  /* Signs this device up if it isn't yet, and tells the server whose it is */
  async function connect() {
    const made = device || await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
    try { await post({ action: "on", device: made }); }
    catch (e) { if (!device) await made.unsubscribe().catch(() => {}); throw e; }
    device = made;
  }
  /* Some iPhones want a tap even when notifications are already allowed: then the next tap anywhere does it */
  function onNextTap() {
    document.addEventListener("click", () => { if (!device && !store.get(OFF())) connect().then(changed).catch((e) => console.warn("Notifications not put back", e)); }, { once: true, capture: true });
  }
  const changed = () => document.dispatchEvent(new CustomEvent("fn:push"));

  /* The device's notifications, or null while they are off. Works once per page */
  const start = () => (started ??= (async () => {
    worker = await Promise.race([navigator.serviceWorker.ready, late(15000)]);
    ({ key } = await post({ action: "key" }));
    device = await worker.pushManager.getSubscription();
    // Made with an older key: the browser would refuse our notifications
    if (device?.options?.applicationServerKey && String(new Uint8Array(device.options.applicationServerKey)) !== String(bytes(key))) { await device.unsubscribe(); device = null; }
    if (Notification.permission !== "granted" || store.get(OFF())) { device = null; return; }
    try { await connect(); }
    catch (e) { if (e.name !== "NotAllowedError") throw e; onNextTap(); }
  })().catch((e) => { started = null; throw e; }));

  async function turnOn() {
    // First thing after the tap, or iPhones refuse to ask
    if ((await Notification.requestPermission()) !== "granted") return false;
    store.set(OFF(), null);
    await start(); await connect();
    await post({ action: "test", endpoint: device.endpoint }).catch((e) => console.warn("Test not sent", e));
    return true;
  }
  async function turnOff() {
    store.set(OFF(), "1");
    const { endpoint } = device;
    await device.unsubscribe(); device = null;
    await post({ action: "off", endpoint }).catch((e) => console.warn("Device not removed", e));   // the server drops it at the next alert anyway
  }
  window.FNNotify = { HOME, here, supported, start, turnOn, turnOff, get device() { return device; }, test: () => post({ action: "test", endpoint: device.endpoint }) };

  /* ---------- The bar, for members who were never asked. The Alerts page has its own button ---------- */
  function bar() {
    if (document.querySelector("#push, #pushBar") || Date.now() - Number(store.get(LATER) || 0) < LATER_MS) return;
    if (document.querySelector(".trialbar")) return;      // one bar at a time
    document.body.insertAdjacentHTML("beforeend", `<div class="trialbar" id="pushBar" role="status">
      <p><strong>Turn on notifications.</strong> Get your alerts, new signals and news on this device, even when ForexNerds is closed.</p>
      <button type="button" class="btn btn--sm btn--gold">Turn on</button>
      <button type="button" class="trialbar__x" aria-label="Not now">×</button></div>`);
    const el = document.querySelector("#pushBar"), go = el.querySelector(".btn");
    el.querySelector(".trialbar__x").addEventListener("click", () => { store.set(LATER, String(Date.now())); el.remove(); });
    go.addEventListener("click", async () => {
      go.disabled = true;
      let text = "Notifications are on ✓ We sent a test.";
      try {
        if (!(await turnOn())) {
          if (Notification.permission !== "denied") { go.disabled = false; return; }      // closed without choosing
          text = "Notifications are blocked on this device. The Alerts page says how to allow them.";
        }
      } catch (e) { console.warn(e); go.disabled = false; text = "That didn't work. Please try again."; el.querySelector("p").textContent = text; return; }
      el.querySelector("p").textContent = text; go.remove();
      setTimeout(() => el.remove(), 6000);
    });
  }

  /* On every page, and right after logging in (account.js) */
  function check() {
    if (!A.user || !here() || !supported() || store.get(OFF())) return;
    if (Notification.permission === "granted") start().then(changed).catch((e) => console.warn("Notifications not checked", e));
    else if (Notification.permission === "default") setTimeout(bar, 1500);
  }
  window.FNNotify.check = check;
  A.ready.then(check);
})();
