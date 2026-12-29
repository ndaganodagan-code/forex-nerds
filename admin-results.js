/* Forex Nerds — admin page: how every past setup ended. The results come from MetaTrader (netlify/lib/results.mjs).
   Only the admin gets them, through GET /api/gold-alerts?history=1. r is the result in amounts risked, shown as % at 1% risk. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const A = window.FNAuth, esc = A.esc, DAY = 86400000, PAGE = 40, FRESH = 60000, LATE = 30 * 60000;
  let items = null, signals = [], days = 92, state = "", strategy = "", shown = PAGE, at = 0, busy = false;

  const when = (t) => new Date(t).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Kampala" });
  const pair = (a) => (a.symbol ? `${a.symbol.slice(0, 3)}/${a.symbol.slice(3)}` : "XAU/USD");
  const digits = (a) => (!a.symbol ? 2 : a.symbol.endsWith("JPY") ? 3 : 5);
  const price = (a, n) => Number(n).toLocaleString("en-US", { minimumFractionDigits: digits(a), maximumFractionDigits: digits(a) });
  const pct = (r) => `${r < 0 ? "−" : "+"}${Math.abs(r).toFixed(1)}%`, tone = (r) => (r > 0 ? "is-up" : r < 0 ? "is-down" : "");
  const ended = (a) => a.state === "won" || a.state === "lost", running = (a) => ["new", "waiting", "open"].includes(a.state);
  const sum = (l) => l.reduce((t, a) => t + a.r, 0);

  const LABEL = { won: ["pill--green", "Won"], lost: ["pill--red", "Lost"], open: ["", "Running"], waiting: ["", "Waiting for entry"], new: ["", "Not checked yet"], missed: ["", "No trade"] };
  function story(a) {
    if (a.state === "missed") return "Price never reached the entry in time";
    if (a.state === "waiting") return "Price hasn't reached the entry yet";
    if (a.state === "new") return "MetaTrader checks it the next time it reports";
    if (a.state === "open") return `Started ${when(a.filled)} at ${price(a, a.price)}. Latest price ${price(a, a.exit)}`;
    return `Started ${when(a.filled)} at ${price(a, a.price)}. Ended ${when(a.ended)} at ${price(a, a.exit)}`;
  }

  function paint() {
    const list = items.filter((a) => a.at > Date.now() - days * DAY), done = list.filter(ended), won = done.filter((a) => a.state === "won"), total = sum(done);
    const checked = Math.max(0, ...items.map((a) => a.checked || 0)), waiting = items.some(running);
    $("#resHint").textContent = !items.length ? "No results yet. They appear here once MetaTrader has checked your setups."
      : !checked ? "Your setups are here, but MetaTrader hasn't checked their prices yet."
        : `Prices checked up to ${when(checked)}, Kampala time.${waiting && Date.now() - checked > LATE ? " Nothing newer has come in: the market is closed, or MetaTrader isn't running." : ""}`;
    $("#resBox").hidden = !items.length;
    $("#resStats").innerHTML = [["Won", won.length, "stat--green"], ["Lost", done.length - won.length, "stat--red"], ["Not ended yet", list.filter(running).length, ""],
      ["Result at 1% risk a trade", done.length ? pct(total) : "–", total > 0 ? "stat--green" : total < 0 ? "stat--red" : ""]]
      .map(([l, v, c]) => `<div class="stat ${c}"><span class="stat__v">${v}</span><span class="stat__l">${l}</span></div>`).join("");

    const names = [...new Set(list.map((a) => a.name))].map((n) => { const l = list.filter((a) => a.name === n), d = l.filter(ended); return { n, d, w: d.filter((a) => a.state === "won").length, go: l.filter(running).length, no: l.filter((a) => a.state === "missed").length, r: sum(d) }; })
      .sort((a, b) => !!b.d.length - !!a.d.length || b.r - a.r || a.n.localeCompare(b.n));
    $("#resBy").innerHTML = names.map((s) => `<div class="srow"><div class="srow__t"><strong>${esc(s.n)}</strong>
        <small>${[`${s.w} won`, `${s.d.length - s.w} lost`, s.go && `${s.go} not ended`, s.no && `${s.no} no trade`].filter(Boolean).join(" · ")}</small></div>
        <div class="srow__r"><strong class="${tone(s.r)}">${s.d.length ? pct(s.r) : "–"}</strong><small>${s.d.length ? `${Math.round((s.w / s.d.length) * 100)}% won` : "None ended yet"}</small></div></div>`).join("") || '<div class="mtable__empty">No setups in this time.</div>';

    const all = [...new Set(items.map((a) => a.name))].sort();
    $("#resStrategy").innerHTML = `<option value="">All strategies</option>${all.map((n) => `<option${n === strategy ? " selected" : ""}>${esc(n)}</option>`).join("")}`;
    const rows = list.filter((a) => (!strategy || a.name === strategy) && (!state || (state === "open" ? running(a) : a.state === state)));
    $("#resRows").innerHTML = rows.slice(0, shown).map((a) => {
      const [c, l] = LABEL[a.state] || LABEL.new;
      return `<div class="srow"><div class="srow__t"><strong>${esc(pair(a))}</strong> <span class="pill">${a.dir > 0 ? "Buy" : "Sell"}</span> <span class="pill">${esc(a.tf)}</span> <span class="pill">${esc(a.name)}</span>${signals.some((s) => s.setup === a.id) ? ' <span class="pill pill--gold">Sent as signal</span>' : ""}
        <small>Came ${esc(when(a.at))} · Entry ${price(a, a.entry)} · Invalidation ${price(a, a.stop)} · Target ${a.target ? price(a, a.target) : "when the Supertrend turns"}</small>
        <small>${esc(story(a))}</small></div>
        <div class="srow__r"><span class="pill ${c}">${l}</span>${ended(a) || a.state === "open" ? `<small class="${tone(a.r)}">${pct(a.r)}${a.state === "open" ? " now" : ""}</small>` : ""}</div></div>`;
    }).join("") || '<div class="mtable__empty">Nothing here.</div>';
    $("#resMore").hidden = rows.length <= shown;
  }

  async function load() {
    if (busy || Date.now() - at < FRESH) return;
    busy = true;
    try {
      const res = await fetch("/api/gold-alerts?history=1", { headers: { authorization: `Bearer ${await A.getToken()}` } });
      if (!res.ok) throw new Error(`Results answered ${res.status}`);
      items = (await res.json()).items; at = Date.now(); paint();
    } catch (e) {
      console.warn("Results unavailable", e);
      if (!items) $("#resHint").textContent = "The results can't be reached right now. Open this tab again in a moment.";
    } finally { busy = false; }
  }

  const choose = (box, set) => $(box).addEventListener("click", (e) => {
    const b = e.target.closest(".seg__btn");
    if (!b || !items) return;
    $(box).querySelectorAll(".seg__btn").forEach((x) => x.classList.toggle("is-on", x === b));
    set(b.dataset); shown = PAGE; paint();
  });
  choose("#resDays", (d) => { days = Number(d.d); });
  choose("#resState", (d) => { state = d.s; });
  $("#resStrategy").addEventListener("change", (e) => { strategy = e.target.value; shown = PAGE; paint(); });
  $("#resMore").addEventListener("click", () => { shown += PAGE; paint(); });
  $("#toResults").addEventListener("click", () => { $('#tabs [data-tab="results"]').click(); window.scrollTo({ top: 0 }); });
  document.addEventListener("fn:signals", (e) => { signals = e.detail; if (items) paint(); });

  const visible = () => !$('[data-pane="results"]').hidden && !document.hidden;
  A.ready.then((s) => {
    if (!s.profile || !s.profile.is_admin) return;
    $("#tabs").addEventListener("click", () => { if (visible()) load(); });
    if (visible()) load();
    setInterval(() => { if (visible()) load(); }, 5 * 60000);
  });
})();
