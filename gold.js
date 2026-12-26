/* Forex Nerds — the alerts page (alerts.html), gold only for now. The alerts come from MetaTrader 5 through /api/gold-alerts. */
(function () {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const A = window.FNAuth, esc = A.esc;
  const OFFLINE_MS = 12 * 60000;   // the sender reports every 5 minutes
  const QUIET_S = 15 * 60;         // no price for this long: the gold market is closed
  const FRESH_MS = 3 * 60000;      // only an alert this recent makes a sound
  let data = null, tf = "", seenIds = null, stop = null, sound = null;

  /* ---------- Mobile menu ---------- */
  const toggle = $("#navToggle"), links = $("#navLinks");
  function menu(open) {
    links.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", open);
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  }
  toggle.addEventListener("click", () => menu(!links.classList.contains("is-open")));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && links.classList.contains("is-open")) { menu(false); toggle.focus(); } });
  document.addEventListener("click", (e) => { if (!links.contains(e.target) && !toggle.contains(e.target)) menu(false); });
  links.addEventListener("click", (e) => { if (e.target.closest("a")) menu(false); });
  window.matchMedia("(min-width: 1200px)").addEventListener("change", () => menu(false));

  /* ---------- What the visitor sees ---------- */
  function show(id) { ["vLoading", "vGate", "vGold"].forEach((v) => ($("#" + v).hidden = v !== id)); }
  const GATES = {
    login: ["Log in to see alerts", "Live alerts are part of Nerd Pro. Members, log in with the Gmail you joined with. New here? Log in with any Gmail first, then get Nerd Pro.", "Member login", "account.html?next=alerts"],
    free: ["Alerts are for Nerd Pro", "Nerd Pro members see CRT, change of character, break of structure and liquidity sweeps on gold the moment a candle closes, on five timeframes.", "Get Nerd Pro", "index.html?pay=1"],
    error: ["Couldn't load the alerts", "Check your internet, then try again.", "Try again", "alerts.html"],
    off: ["Member accounts are coming soon", "Alerts will open here for Nerd Pro members.", "Back to the site", "index.html"]
  };
  function gate(why) {
    if (stop) { stop(); stop = null; }
    const [title, text, label, href] = GATES[why];
    $("#gateTitle").textContent = title; $("#gateText").textContent = text;
    $("#gateBtn").textContent = label; $("#gateBtn").href = href;
    show("vGate");
  }

  /* ---------- The alerts ---------- */
  const price = (n) => Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const clock = (t) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  function day(t) {
    const d = new Date(t).toDateString();
    if (d === new Date().toDateString()) return "Today";
    const y = new Date(); y.setDate(y.getDate() - 1);
    return d === y.toDateString() ? "Yesterday" : new Date(t).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  }
  function words(a) {
    if (a.name) return [`${esc(a.name)}, ${a.dir > 0 ? "buy" : "sell"} setup`,    // a named strategy
      `Entry ${price(a.entry)}, stop ${price(a.stop)}, ${a.target ? `target ${price(a.target)}. Ends if the entry isn't reached within 20 candles` : "no fixed target. Ends when the Supertrend turns"}`];
    if (a.kind === "SWEEP") return [`Sweep of a ${a.dir > 0 ? "low" : "high"}`, `Reached ${price(a.sweep)}, then closed back ${a.dir > 0 ? "above" : "below"} ${price(a.level)}`];
    if (a.kind !== "CRT") return [`${esc(a.kind)} ${a.dir > 0 ? "up" : "down"}`, `Closed ${a.dir > 0 ? "above" : "below"} ${price(a.level)}`];
    return [`${a.dir > 0 ? "Bullish" : "Bearish"} CRT`,
      `Swept ${price(a.sweep)}, then closed back inside ${price(a.low)} to ${price(a.high)}. Middle ${price((a.low + a.high) / 2)}`];
  }
  function row(a, isNew) {
    const [what, more] = words(a);
    return `<li class="gold__row${isNew ? " is-new" : ""}"><time class="gold__time" datetime="${new Date(a.at).toISOString()}">${clock(a.at)}</time>
      <span class="gold__tf">${esc(a.tf)}</span><span class="gold__what ${a.dir > 0 ? "is-up" : "is-down"}">${what}</span><span class="gold__more">${more}</span></li>`;
  }

  function paintState() {
    const el = $("#goldState"), age = Date.now() - data.seen;
    const [cls, text] = !data.seen ? ["", "The watcher hasn't started yet"]
      : age > OFFLINE_MS ? ["is-off", `Watcher offline since ${age > 86400000 ? A.fmtDate(data.seen) + ", " : ""}${clock(data.seen)}. New alerts are paused`]
      : data.quiet > QUIET_S ? ["", "The gold market is closed. Alerts start again when it opens"]
      : ["is-live", "Watching gold now"];
    el.className = `gold__state ${cls}`;
    if (el.textContent !== text) el.textContent = text;
  }
  function paintList(fresh) {
    const items = data.items.filter((a) => !tf || a.tf === tf);
    let last = "";
    $("#goldList").innerHTML = items.map((a) => {
      const d = day(a.at), head = d === last ? "" : `<li class="gold__day">${d}</li>`;
      last = d;
      return head + row(a, fresh.has(a.id));
    }).join("") || `<li class="gold__empty">No ${tf ? tf + " " : ""}alerts in the last 7 days. New ones appear here by themselves.</li>`;
  }

  function onData(d) {
    if (!allowed()) return gate("free");       // Nerd Pro ended while the page was open
    data = d;
    const fresh = new Set(seenIds ? d.items.filter((a) => !seenIds.has(a.id)).map((a) => a.id) : []);
    const changed = !seenIds || fresh.size > 0;
    seenIds = new Set(d.items.map((a) => a.id));
    paintState();
    if (changed) paintList(fresh);
    if (d.items.some((a) => fresh.has(a.id) && Date.now() - a.at < FRESH_MS)) beep();
    show("vGold");
  }

  $("#goldTfs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tf]");
    if (!b) return;
    tf = b.dataset.tf;
    $$("[data-tf]").forEach((x) => { x.classList.toggle("is-on", x === b); x.setAttribute("aria-pressed", x === b); });
    paintList(new Set());
  });

  /* ---------- Sound: browsers allow it only after a tap ---------- */
  function beep() {
    if (!sound) return;
    [0, 0.18].forEach((wait, i) => {
      const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime + wait;
      o.frequency.value = i ? 1175 : 880;
      g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      o.connect(g).connect(sound.destination); o.start(t); o.stop(t + 0.36);
    });
  }
  $("#goldSound").addEventListener("click", (e) => {
    if (sound) { sound.close(); sound = null; }
    else { sound = new (window.AudioContext || window.webkitAudioContext)(); beep(); }
    e.currentTarget.textContent = sound ? "Turn sound off" : "Turn sound on";
    e.currentTarget.setAttribute("aria-pressed", !!sound);
  });

  /* ---------- Start ---------- */
  let profile = null;
  const allowed = () => !!profile && (profile.is_admin || A.isPro(profile));
  let step = "login";   // named on the page if loading gets stuck, so we know where
  setTimeout(() => { if (!$("#vLoading").hidden) $("#slow").hidden = false; }, 6000);
  setTimeout(() => {      // never load forever. If the alerts still arrive later, they replace this
    if ($("#vLoading").hidden) return;
    gate("error");
    $("#gateText").textContent = `This is taking too long. Check your internet, then try again. (Stuck at: ${step})`;
  }, 20000);
  A.ready.then(async (s) => {
    if (!s.configured) return gate("off");
    if (s.error) return gate("error");
    if (!s.user) return gate("login");
    profile = s.profile;
    if (!allowed()) return gate("free");
    step = "alerts";
    stop = await A.watchGold(onData, (e) => { console.warn("Alerts unavailable", e); gate("error"); });
    setInterval(() => { if (data && stop) allowed() ? paintState() : gate("free"); }, 30000);
  }).catch((e) => { console.warn("Alerts unavailable", e); gate("error"); });
})();
