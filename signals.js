/* Forex Nerds — shows the signals posted from the admin page.
   Until the first one is posted, the setups in content.js stay as they are. */
(function () {
  "use strict";
  const A = window.FNAuth, list = document.querySelector("#setupList");
  if (!A || !list) return;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = A.esc, SIG = (window.FN && window.FN.signals) || {};
  let all = [], timer = null;

  const row = (label, v) => `<div><span>${label}</span><span>${esc(v)}</span></div>`;
  function card(s) {
    const premium = s.access === "premium", locked = premium && !s.entry;   // the database only gives levels to logged-in members
    const levels = locked ? ["1.0000 – 1.0000", "1.0000", "1.0000"] : [s.entry, s.stop, s.target];
    const ends = new Date(s.ends).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    return `<article class="setup ${locked ? "setup--locked" : "setup--free"}">
      <div class="setup__top"><span class="setup__sym">${esc(s.instrument)}</span><span class="pill pill--green">${locked ? "Free login" : "Live"}</span></div>
      <div class="setup__meta"><span class="pill ${s.direction === "Bearish" ? "pill--red" : "pill--green"}">${esc(s.direction)}</span><span class="pill">${esc(s.timeframe)}</span></div>
      <div class="setup__levels">${row("Entry zone", levels[0])}${row("Invalidation", levels[1])}${row("Target", levels[2])}</div>
      ${s.note ? `<p class="setup__note">${esc(s.note)}</p>` : ""}
      ${s.details ? `<p class="setup__note">${esc(s.details)}</p>` : ""}
      <p class="setup__note">Valid until ${esc(ends)}</p>
      ${locked ? `<div class="setup__lock"><span class="setup__lock-icon">🔒</span>${A.user ? `<strong>Couldn't load the levels</strong><a class="btn btn--sm btn--gold" href="index.html#setups" data-refresh>Try again</a>` : `<strong>Free for members</strong><a class="btn btn--sm btn--gold" href="account.html?next=setups">Log in or sign up free</a>`}</div>` : ""}
    </article>`;
  }

  /* The banner and bell follow the live signals */
  function offer(live) {
    const pairs = [...new Set(live.map((s) => s.instrument))].join(" & ");
    if (live.length) {
      SIG.detail = `${live.length} live · ${pairs}`;
      $("#announceDetail").textContent = SIG.detail;
      return;
    }
    $("#announce").hidden = true; $("#bell").hidden = true;
    const hero = $("#heroSetup"), pill = $(".float-card--bottom .pill");
    if (pill) { pill.textContent = "Signals"; pill.className = "pill"; }
    hero.textContent = "No live signals right now";
  }

  function paint() {
    const live = all.filter((s) => s.ends > Date.now());
    list.innerHTML = live.map(card).join("") || `<article class="setup"><span class="setup__sym">No live signals right now</span><p class="setup__note">New ones are posted here as soon as they're ready.</p></article>`;
    if (all.length) $("#weekLabel").textContent = "Updated " + A.fmtDate(Math.max(...all.map((s) => s.posted)));
    offer(live);
    clearTimeout(timer);                            // take a signal down the moment it ends
    if (live.length) timer = setTimeout(paint, Math.min(...live.map((s) => s.ends)) - Date.now() + 500);
  }

  list.addEventListener("click", (e) => { if (e.target.closest("[data-refresh]")) { e.preventDefault(); location.reload(); } });
  A.getSignals().then((s) => { if (s) { all = s; paint(); } }).catch((e) => console.warn("Signals unavailable", e));
})();
