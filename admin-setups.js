/* Forex Nerds — admin page: setups from the named strategies, ready to review and send as signals.
   The setups come from MetaTrader through /api/gold-alerts (signals/gold, and own: the ones only the admin may see). Nothing here posts a signal by itself:
   Review opens the signal form filled in, and only the admin's tap on Send signal posts it. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const A = window.FNAuth, esc = A.esc, HOUR = 3600000, OFFLINE_MS = 12 * 60000, SKIPPED = "fn_setups_skipped";
  let data = null, own = [], signals = [], about = new Map(), loaded = false;
  let wanted = new URLSearchParams(location.search).get("setup");      // from a tapped notification

  const store = {
    get() { try { return JSON.parse(localStorage.getItem(SKIPPED) || "[]"); } catch { return []; } },
    add(id) { try { localStorage.setItem(SKIPPED, JSON.stringify([id, ...this.get()].slice(0, 200))); } catch {} }
  };
  let skipped = new Set(store.get());

  /* ---------- One setup in words ---------- */
  const ZONE = { timeZone: "Africa/Kampala" };
  const when = (t) => new Date(t).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", ...ZONE });
  const pair = (a) => (a.symbol ? `${a.symbol.slice(0, 3)}/${a.symbol.slice(3)}` : "XAU/USD");
  const digits = (a) => (!a.symbol ? 2 : a.symbol.endsWith("JPY") ? 3 : 5);
  const price = (a, n) => Number(n).toLocaleString("en-US", { minimumFractionDigits: digits(a), maximumFractionDigits: digits(a) });

  /* Our own chart, or TradingView's for the two pairs ours doesn't have (INSTRUMENTS in app.js) */
  const chart = (a) => (["GBPJPY", "EURJPY"].includes(a.symbol) ? `https://www.tradingview.com/chart/?symbol=FX%3A${a.symbol}&interval=${{ H1: "60", H4: "240", D1: "D" }[a.tf]}`
    : `index.html?chart=${a.symbol || "XAUUSD"}&tf=${a.tf}`);

  /* The market is closed from about Friday 22:00 to Sunday 22:00 UTC, and candles don't count then */
  function closedAt(t) {
    const d = new Date(t), day = d.getUTCDay(), h = d.getUTCHours();
    return day === 6 || (day === 5 && h >= 22) || (day === 0 && h < 22);
  }
  function afterOpenHours(t, hours) { while (hours > 0) { if (!closedAt(t)) hours--; t += HOUR; } return t; }
  /* Until when a setup is worth reviewing. GAP waits 20 candles for its entry and CRTENTRY 8 hours and SCALP one (ENDS in
     netlify/lib/strategies.mjs). The others enter at once, so they stay a day */
  const WAITS = { CRTENTRY: 8, SCALP: 1 }, waits = (a) => a.kind === "GAP" || a.kind in WAITS;
  const until = (a) => (a.kind === "GAP" ? afterOpenHours(a.at, a.tf === "H1" ? 20 : 80) : waits(a) ? a.at + WAITS[a.kind] * HOUR : a.close || a.at + 24 * HOUR);
  const DAYS = { CRTENTRY: "1", DAY: "1", SCALP: "1", TREND: "7" };      // how long the signal stays on the website. 5 days for the others

  function timing(a) {
    if (waits(a)) return `Entry good until ${a.kind === "GAP" ? "about " : ""}${when(until(a))}`;
    return a.close ? `Close the trade by ${when(a.close)}` : "Entry was the price when the candle closed";
  }
  function details(a) {
    const side = a.dir > 0 ? "buy" : "sell";
    if (waits(a)) return `Wait for the entry with a ${side} limit order. If price hasn't reached it by ${a.kind === "GAP" ? "about " : ""}${when(until(a))}, Kampala time, the setup ends.${a.close ? ` Close the trade by ${when(a.close)}.` : ""}`;
    const start = `The entry is the price when the candle closed on ${when(a.at)}, Kampala time.`;
    return a.close ? `${start} Day trade: close it by ${when(a.close)}, Kampala time.` : a.kind === "TREND" ? `${start} There is no fixed target: exit when the Supertrend (10, 3) changes direction.` : start;
  }
  const values = (a) => ({
    access: "premium", instrument: pair(a), timeframe: a.tf, direction: a.dir > 0 ? "Buy" : "Sell",
    entry: price(a, a.entry), stop: price(a, a.stop), target: a.kind === "TREND" ? "When the Supertrend turns" : price(a, a.target),
    note: `${[(about.get(a.strategy) || {}).adminOnly ? "" : a.name, (about.get(a.strategy) || {}).rule].filter(Boolean).join(": ")}.`.slice(0, 300), details: details(a)
  });
  function summary(a) {
    const s = about.get(a.strategy), risk = Math.abs(a.entry - a.stop), past = s && Math.round(Math.abs(s.total));
    return `<strong>${esc(pair(a))} ${esc(a.tf)}: ${esc(a.name)} ${a.dir > 0 ? "buy" : "sell"} setup</strong>
      <span>Candle closed ${esc(when(a.at))}. ${esc(timing(a))}.</span>
      <span>Risk ${price(a, risk)}${a.kind === "TREND" ? "" : `, reward ${price(a, Math.abs(a.target - a.entry))} (${(Math.abs(a.target - a.entry) / risk).toFixed(1)} times the risk)`}.</span>
      ${s ? `<span>Past test: won ${esc(s.wins)}% of ${esc(s.trades)} trades and ${s.total < 0 ? "lost" : "made"} ${s.total <= -100 ? "more than the whole account" : `about ${past}% in total`}, risking 1% a trade.</span>` : ""}
      <span>Price may have moved since. <a href="${esc(chart(a))}" target="_blank" rel="noopener">Check the chart</a> before you send it.</span>`;
  }

  /* ---------- The list ---------- */
  const setups = () => (data ? [...new Map([...own, ...data.items].map((a) => [a.id, a])).values()].filter((a) => a.name && a.strategy).sort((a, b) => b.at - a.at) : []);
  /* The setups members can't see. The server gives them to the admin only */
  async function loadOwn() {
    const res = await fetch("/api/gold-alerts?setups=1", { headers: { authorization: `Bearer ${await A.getToken()}` } });
    if (!res.ok) throw new Error(`The admin's setups answered ${res.status}`);
    own = (await res.json()).items;
  }
  const noOwn = (e) => console.warn("The admin's own setups unavailable", e);
  const sent = (id) => signals.some((s) => s.setup === id);
  const open = () => setups().filter((a) => until(a) > Date.now() && !skipped.has(a.id));
  function paint() {
    if (!data) return;
    const list = open(), age = Date.now() - data.seen;
    $("#setupHint").textContent = data.seen && age > OFFLINE_MS ? `MetaTrader hasn't reported since ${when(data.seen)}, so new setups can't arrive. Open it on your computer.`
      : "New setups from your strategies wait here. Nothing goes to members until you review it and tap Send signal.";
    $("#setupRows").innerHTML = list.map((a) => {
      const v = values(a), done = sent(a.id);
      return `<div class="srow">
        <div class="srow__t"><strong>${esc(v.instrument)}</strong>
          <span class="pill ${a.dir > 0 ? "pill--green" : "pill--red"}">${v.direction}</span>
          <span class="pill">${esc(a.tf)}</span> <span class="pill">${esc(a.name)}</span>
          <small>Entry ${esc(v.entry)} · Invalidation ${esc(v.stop)} · Target ${esc(v.target)}</small>
          <small>Came ${esc(when(a.at))} · ${esc(timing(a))}</small></div>
        <div class="srow__act">${done ? '<span class="pill pill--green">Sent ✓</span>' : `
          <button class="btn btn--sm btn--primary" data-setup="${esc(a.id)}">Review</button>
          <button class="btn btn--sm btn--ghost" data-setup-skip="${esc(a.id)}">Skip</button>`}</div></div>`;
    }).join("") || '<div class="mtable__empty">No setups waiting right now.</div>';
    $("#setupBox").hidden = false;
  }
  const review = (a) => window.FNSignalForm.review(values(a), { id: a.id, days: DAYS[a.kind] || (a.tf === "H1" ? "2" : "5"), html: summary(a) });

  $("#setupRows").addEventListener("click", (e) => {
    const go = e.target.closest("[data-setup]"), skip = e.target.closest("[data-setup-skip]");
    if (skip) { store.add(skip.dataset.setupSkip); skipped.add(skip.dataset.setupSkip); return paint(); }
    const a = go && setups().find((x) => x.id === go.dataset.setup);
    if (a) review(a);
  });

  /* Opens the setup of the tapped notification, once the posted signals and the strategies' details are here too */
  function openWanted() {
    if (!wanted || !data || !loaded) return;
    const a = setups().find((x) => x.id === wanted), t = $("#toast");
    wanted = null;
    history.replaceState(null, "", `${location.pathname}#signals`);      // so a refresh doesn't open it again
    if (a && until(a) > Date.now() && !sent(a.id)) return review(a);
    t.textContent = a && sent(a.id) ? "You already sent this setup" : "This setup has ended"; t.classList.add("is-on"); setTimeout(() => t.classList.remove("is-on"), 4000);
  }

  /* The strategies' rules and past results, from the same list as the Alerts page */
  async function loadAbout() {
    const res = await fetch("/api/emails", {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await A.getToken()}` }, body: JSON.stringify({ action: "gold-choice" })
    });
    if (!res.ok) throw new Error(`The strategies answered ${res.status}`);
    const { list, extra = [] } = await res.json();
    about = new Map([...list, ...extra].map((s) => [s.id, s]));
  }

  document.addEventListener("fn:signals", (e) => { signals = e.detail; paint(); });
  A.ready.then((s) => {
    if (!s.profile || !s.profile.is_admin) return;
    const first = A.getSignals().then((all) => { signals = all || []; }).catch((e) => console.warn("Posted signals unavailable", e));
    Promise.all([first, loadOwn().catch(noOwn), loadAbout().catch((e) => console.warn("Strategy details unavailable", e))]).then(() => { loaded = true; paint(); openWanted(); });
    A.watchGold((d) => { data = d; paint(); openWanted(); if (loaded) setTimeout(() => loadOwn().then(paint, noOwn), 3000); }, (e) => console.warn("Setups unavailable", e));
    setInterval(paint, 60000);      // takes a setup away when it ends
  });
})();
