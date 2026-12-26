/* Installing the website as an app: the "Get the app" buttons, and sw.js (the no-internet page). */
(() => {
  "use strict";

  if ("serviceWorker" in navigator) {
    addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
  }

  const inApp = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  // The old address still works, but the app should be installed from forexnerds.online
  if (inApp || location.hostname.endsWith(".vercel.app")) return;

  const card = document.querySelector("#getApp"), links = document.querySelector("#navLinks");
  let promptEvent = null, opener = null;

  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); promptEvent = e; });
  addEventListener("appinstalled", () => {
    promptEvent = null;
    document.querySelectorAll("[data-install]").forEach((el) => { el.hidden = true; });
    if (card) card.hidden = true;
  });

  /* ---------- Steps, for browsers that can't open the install window themselves ---------- */
  const ua = navigator.userAgent;
  const iphone = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const insideApp = /FBAN|FBAV|Instagram|Telegram|TikTok|musical_ly|WhatsApp|Snapchat/i.test(ua) || (android && /; wv\)/.test(ua));

  function steps() {
    if (insideApp) return [
      `Open the menu (<b>⋯</b> or <b>⋮</b>) and choose <b>Open in ${iphone ? "Safari" : "Chrome"}</b>.`,
      "On the page that opens, tap <b>Get the app</b> again."
    ];
    if (iphone) return [
      "Tap your browser's <b>Share</b> button, the square with an arrow. If you don't see it, tap <b>⋯</b> first.",
      "Scroll down and tap <b>Add to Home Screen</b>.",
      "Tap <b>Add</b>. Open ForexNerds from your home screen and log in once."
    ];
    if (android) return [
      "Tap your browser's menu, usually <b>⋮</b>.",
      "Tap <b>Install app</b> or <b>Add to Home screen</b>.",
      "Open ForexNerds from your home screen."
    ];
    if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Edg/.test(ua)) return [
      "In the menu bar, click <b>File</b>, then <b>Add to Dock</b>.",
      "Click <b>Add</b>."
    ];
    return [
      "Open forexnerds.online in <b>Chrome</b> or <b>Edge</b>.",
      "Click the install icon at the right of the address bar, or look for <b>Install</b> in the browser's menu."
    ];
  }

  function closeSteps() {
    const modal = document.querySelector("#installModal");
    if (!modal) return;
    modal.remove();
    document.body.style.overflow = "";
    if (opener) opener.focus({ preventScroll: true });
  }

  function showSteps() {
    closeSteps();
    document.body.insertAdjacentHTML("beforeend", `
      <div class="modal" id="installModal" role="dialog" aria-modal="true" aria-labelledby="installTitle">
        <div class="modal__backdrop"></div>
        <div class="modal__panel">
          <button type="button" class="modal__x" aria-label="Close">×</button>
          <h3 id="installTitle">Get the ForexNerds app</h3>
          <ol class="install-steps">${steps().map((s) => `<li>${s}</li>`).join("")}</ol>
          <p class="muted small">Already added it? Look for the ForexNerds icon on your device.</p>
        </div>
      </div>`);
    document.body.style.overflow = "hidden";
    const modal = document.querySelector("#installModal");
    modal.querySelectorAll(".modal__backdrop, .modal__x").forEach((el) => el.addEventListener("click", closeSteps));
    modal.querySelector(".modal__x").focus();
  }
  addEventListener("keydown", (e) => { if (e.key === "Escape") closeSteps(); });

  async function install(e) {
    e.preventDefault();
    opener = e.currentTarget;
    const toggle = document.querySelector("#navToggle");
    if (links && links.classList.contains("is-open") && toggle) { toggle.click(); opener = toggle; }
    if (!promptEvent) return showSteps();
    const ready = promptEvent;
    promptEvent = null;   // the browser lets each one be used once
    try { await ready.prompt(); } catch { showSteps(); }
  }

  /* ---------- Buttons: a card on the home page, and a line in the phone menu ---------- */
  if (links) {
    const item = document.createElement("a");
    item.href = "#";
    item.className = "nav__menu-only";
    item.dataset.install = "";
    item.textContent = "Get the app";
    links.insertBefore(item, links.querySelector(".nav__cta-mobile"));
  }
  if (card) card.hidden = false;
  document.querySelectorAll("[data-install]").forEach((el) => el.addEventListener("click", install));
})();
