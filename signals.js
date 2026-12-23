/* Forex Nerds — shows the signals posted from the admin page.
   Until the first one is posted, the setups in content.js stay as they are. */
(function () {
  "use strict";
  const A = window.FNAuth, list = document.querySelector("#setupList");
  if (!A || !list) return;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = A.esc, SIG = (window.FN && window.FN.signals) || {};
  const ugx = "UGX " + (Number(SIG.amount) || 10000).toLocaleString("en-US");
  let all = [], timer = null;

  const row = (label, v) => `<div><span>${label}</span><span>${esc(v)}</span></div>`;
  function card(s) {
    const premium = s.access === "premium", locked = premium && !s.entry;   // the database only gives levels to Nerd Pro members
    const levels = locked ? ["1.0000 – 1.0000", "1.0000", "1.0000"] : [s.entry, s.stop, s.target];
    const ends = new Date(s.ends).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    return `<article class="setup ${locked ? "setup--locked" : "setup--free"}">
      <div class="setup__top"><span class="setup__sym">${esc(s.instrument)}</span><span class="pill ${premium ? "pill--gold" : "pill--green"}">${premium ? "Nerd Pro" : "Free"}</span></div>
      <div class="setup__meta"><span class="pill ${s.direction === "Bearish" ? "pill--red" : "pill--green"}">${esc(s.direction)}</span><span class="pill">${esc(s.timeframe)}</span></div>
      <div class="setup__levels">${row("Entry zone", levels[0])}${row("Invalidation", levels[1])}${row("Target", levels[2])}</div>
      ${s.note ? `<p class="setup__note">${esc(s.note)}</p>` : ""}
      ${s.details ? `<p class="setup__note"><strong>Nerd Pro:</strong> ${esc(s.details)}</p>` : ""}
      <p class="setup__note">Valid until ${esc(ends)}</p>
      ${locked ? `<div class="setup__lock"><span class="setup__lock-icon">🔒</span><strong>Nerd Pro setup</strong><button class="btn btn--sm btn--gold" data-access data-signal="${esc(s.id)}"><span>Get access · <span data-amount>${esc(ugx)}</span></span></button></div>` : ""}
    </article>`;
  }

  /* The banner and bell follow the live Nerd Pro signals. Nerd Pro itself can always be bought. */
  function offer(live) {
    const pro = live.filter((s) => s.access === "premium");
    const pairs = [...new Set(pro.map((s) => s.instrument))].join(" & ");
    const hero = $("#heroSetup"), free = live.find((s) => s.access !== "premium");
    if (pro.length) {
      SIG.detail = `${pro.length} premium setup${pro.length === 1 ? "" : "s"} · ${pairs}`;
      $("#announceDetail").textContent = SIG.detail;
      return;
    }
    $("#announce").hidden = true; $("#bell").hidden = true;
    const box = hero.closest(".float-card--bottom");
    if (box) { box.removeAttribute("data-access"); const p = $(".pill", box); if (p) { p.textContent = "Signals"; p.className = "pill"; } }
    hero.textContent = free ? `${free.instrument} · ${free.direction} · ${free.timeframe}` : "No live signals right now";
  }

  function paint() {
    const live = all.filter((s) => s.ends > Date.now());
    list.innerHTML = live.map(card).join("") || `<article class="setup"><span class="setup__sym">No live signals right now</span><p class="setup__note">New ones are posted here as soon as they're ready.</p></article>`;
    if (all.length) $("#weekLabel").textContent = "Updated " + A.fmtDate(Math.max(...all.map((s) => s.posted)));
    offer(live);
    clearTimeout(timer);                            // take a signal down the moment it ends
    if (live.length) timer = setTimeout(paint, Math.min(...live.map((s) => s.ends)) - Date.now() + 500);
  }

  /* Used by pay.js: what can be bought, and showing the levels of a signal once it's bought */
  window.FNSignals = {
    onSale: () => all.filter((s) => s.access === "premium" && !s.entry && s.ends > Date.now()),
    reveal(items) {
      all = all.map((s) => { const got = items.find((x) => x.id === s.id); return got ? { ...s, ...got } : s; });
      if (all.length) paint();
    }
  };
  window.FNSignals.ready = A.getSignals().then((s) => { if (s) { all = s; paint(); } }).catch((e) => console.warn("Signals unavailable", e));
})();
