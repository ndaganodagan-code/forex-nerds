/* Forex Nerds — the "Notifications on this device" part of the Alerts page. notify.js does the work and keeps them on,
   sw-push.js shows the notifications, /api/push sends them. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s), N = window.FNNotify;
  const buttons = { on: $("#pushOn"), test: $("#pushTest"), off: $("#pushOff") };
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  let what = "", checked = false;

  function say(text, ...shown) {
    $("#pushText").textContent = text;
    for (const [name, b] of Object.entries(buttons)) b.hidden = !shown.includes(name);
  }
  const message = (text, good) => { $("#pushMsg").textContent = text; $("#pushMsg").classList.toggle("is-ok", !!good); };

  function paint() {
    if (Notification.permission === "denied") {
      return say(ios ? "Notifications are blocked. On your phone, open Settings, then Notifications, then ForexNerds, and allow them. Then open this page again."
        : "Notifications are blocked for this website. Open the site settings next to the address bar, allow notifications, then reload this page.");
    }
    if (N.device) say(`On. ${what[0].toUpperCase() + what.slice(1)} come to this device, even when the website is closed.`, "test", "off");
    else say(`Get ${what} on this device, even when the website is closed.`, "on");
  }

  async function start(e) {
    what = e.detail;
    $("#push").hidden = false;
    if (!N.here()) return say(`To turn on notifications, open this page at ${N.HOME}.`);
    if (ios && !installed) return say("On an iPhone or iPad, notifications work only in the app. In Safari, tap Share, then Add to Home Screen. Open ForexNerds from your Home Screen, log in there, and come back to this page.");
    if (!N.supported()) return say("This browser can't show notifications. Try Chrome, Edge, Firefox or Safari, and keep it up to date.");
    say("Checking this device…");
    try { await N.start(); checked = true; paint(); }
    catch (e) { console.warn("Notifications unavailable", e); say("Notifications can't be reached right now. Reload the page to try again."); }
  }

  const TAPS = {
    async on() {
      if (await N.turnOn()) return "Notifications are on ✓ We sent a test.";
      return Notification.permission === "denied" ? "" : "To get notifications, tap the button again and choose Allow.";
    },
    async test() { await N.test(); return "Test sent ✓ It should show in a few seconds."; },
    async off() { await N.turnOff(); return "Notifications are off on this device. They stay off until you turn them on again."; }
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
  document.addEventListener("fn:push", () => { if (checked) paint(); });
})();
