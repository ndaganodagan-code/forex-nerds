/* Forex Nerds by Notoriety — site behaviour
   Content lives in content.js. Live charts: TradingView widgets. */
(function () {
  "use strict";
  const C = window.FN || {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- Links ---------- */
  document.querySelectorAll("[data-link]").forEach((a) => {
    const url = C.links && C.links[a.dataset.link];
    if (url) a.href = url;
  });
  $("#year").textContent = new Date().getFullYear();

  /* ---------- Mobile nav ---------- */
  const toggle = $("#navToggle"), links = $("#navLinks");
  toggle.addEventListener("click", () => {
    const open = links.classList.toggle("is-open");
    toggle.setAttribute("aria-expanded", open);
  });
  links.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => {
    links.classList.remove("is-open"); toggle.setAttribute("aria-expanded", "false");
  }));

  const closeNav = () => { links.classList.remove("is-open"); toggle.setAttribute("aria-expanded", "false"); toggle.setAttribute("aria-label", "Open menu"); };
  toggle.addEventListener("click", () => toggle.setAttribute("aria-label", links.classList.contains("is-open") ? "Close menu" : "Open menu"));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && links.classList.contains("is-open")) { closeNav(); toggle.focus(); } });
  document.addEventListener("click", (e) => { if (links.classList.contains("is-open") && !links.contains(e.target) && !toggle.contains(e.target)) closeNav(); });
  window.matchMedia("(min-width: 1200px)").addEventListener("change", (e) => { if (e.matches) closeNav(); });
  /* ---------- Socials ---------- */
  const socialNames = { whatsapp: "WhatsApp", telegram: "Telegram", instagram: "Instagram", tiktok: "TikTok", email: "Email" };
  const soc = $("#socials");
  Object.keys(socialNames).forEach((k) => {
    let url = C.links && C.links[k];
    if (!url) return;
    if (k === "email" && !url.startsWith("mailto:")) url = "mailto:" + url;
    soc.insertAdjacentHTML("beforeend", `<a href="${esc(url)}" target="_blank" rel="noopener">${socialNames[k]}</a>`);
  });

  /* ---------- Content: setups ---------- */
  if (C.weekLabel) $("#weekLabel").textContent = C.weekLabel;
  const setupList = $("#setupList");
  (C.setups || []).forEach((s) => {
    const locked = s.access === "premium";
    const dirPill = s.direction === "Bearish" ? "pill--red" : "pill--green";
    const accessPill = locked ? `<span class="pill pill--gold">Nerd Pro</span>` : `<span class="pill pill--green">Free</span>`;
    const levels = locked
      ? `<div><span>Entry zone</span><span>1.0000 – 1.0000</span></div><div><span>Invalidation</span><span>1.0000</span></div><div><span>Target</span><span>1.0000</span></div>`
      : `<div><span>Entry zone</span><span>${esc(s.entry)}</span></div><div><span>Invalidation</span><span>${esc(s.stop)}</span></div><div><span>Target</span><span>${esc(s.target)}</span></div>`;
    setupList.insertAdjacentHTML("beforeend", `
      <article class="setup reveal ${locked ? "setup--locked" : "setup--free"}">
        ${s.example ? `<span class="badge-sample">SAMPLE</span>` : ""}
        <div class="setup__top"><span class="setup__sym">${esc(s.instrument)}</span>${accessPill}</div>
        <div class="setup__meta"><span class="pill ${dirPill}">${esc(s.direction)}</span><span class="pill">${esc(s.timeframe)}</span></div>
        <div class="setup__levels">${levels}</div>
        <p class="setup__note">${esc(s.note)}</p>
        ${locked ? `<div class="setup__lock"><span class="setup__lock-icon">🔒</span><strong>Nerd Pro setup</strong><button class="btn btn--sm btn--gold" data-access><span>Get access · <span data-amount>UGX 10,000</span></span></button></div>` : ""}
      </article>`);
  });
  const free = (C.setups || []).find((s) => s.access === "free");
  if (free) $("#heroSetup").textContent = `${free.instrument} · ${free.direction} · ${free.timeframe}`;

  /* ---------- Content: outlook ---------- */
  if (C.outlook) {
    $("#outlookTitle").textContent = C.outlook.title || "Weekly Outlook";
    $("#outlookSummary").textContent = C.outlook.summary || "";
    $("#outlookPoints").innerHTML = (C.outlook.points || []).map((p) => `<li>${esc(p)}</li>`).join("");
  }

  /* ---------- Content: analysis ---------- */
  $("#analysisList").innerHTML = (C.analysis || []).map((a) => `
    <article class="card reveal">
      <span class="pill">${esc(a.tag)}</span>
      <h3>${esc(a.title)}</h3>
      <p class="muted">${esc(a.excerpt)}</p>
      <div class="card__foot"><span>${esc(a.read)}</span><span>Coming soon</span></div>
    </article>`).join("");

  /* ---------- Nerd Pro price / CTA ---------- */
  const pro = C.nerdPro || {};
  if (pro.price) {
    $("#proPrice").innerHTML = `${esc(pro.price)} <small>${esc(pro.interval || "")}</small>`;
    $("#proCta").textContent = "Join Nerd Pro";
  }
  const proCta = $("#proCta");
  proCta.setAttribute("data-access", "");
  proCta.textContent = "Get Nerd Pro signals";

  /* ---------- Reveal on scroll ---------- */
  const io = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } });
  }, { threshold: 0.12 }) : null;
  document.querySelectorAll(".reveal").forEach((el) => io ? io.observe(el) : el.classList.add("is-in"));

  /* =========================================================
     MARKET DATA — TradingView free widgets
     ========================================================= */
  const INSTRUMENTS = [
    { label: "EUR/USD", tv: "FX:EURUSD", code: "EURUSD" },
    { label: "GBP/USD", tv: "FX:GBPUSD", code: "GBPUSD" },
    { label: "USD/JPY", tv: "FX:USDJPY", code: "USDJPY" },
    { label: "Gold", tv: "OANDA:XAUUSD", code: "XAUUSD" },
    { label: "USD/CHF", tv: "FX:USDCHF", code: "USDCHF" },
    { label: "AUD/USD", tv: "FX:AUDUSD", code: "AUDUSD" },
    { label: "NZD/USD", tv: "FX:NZDUSD", code: "NZDUSD" },
    { label: "USD/CAD", tv: "FX:USDCAD", code: "USDCAD" },
    { label: "Silver", tv: "OANDA:XAGUSD", code: "XAGUSD" }
  ];
  const TIMEFRAMES = [
    { code: "M15", tv: "15", name: "15 minutes" },
    { code: "H1", tv: "60", name: "1 hour" },
    { code: "H4", tv: "240", name: "4 hours" },
    { code: "D1", tv: "D", name: "Daily" },
    { code: "W1", tv: "W", name: "Weekly" }
  ];
  /* index.html?chart=XAUUSD&tf=H4 opens straight into the big chart (used by "Open in new tab") */
  const chartQuery = new URLSearchParams(location.search);
  let current = INSTRUMENTS.find((i) => i.code === chartQuery.get("chart")) || INSTRUMENTS[0];
  let tf = TIMEFRAMES.find((t) => t.code === chartQuery.get("tf")) || TIMEFRAMES[1];

  function embed(container, file, config, onFail) {
    container.innerHTML = "";
    const holder = document.createElement("div");
    holder.className = "tradingview-widget-container";
    holder.style.width = "100%"; holder.style.height = "100%";
    const inner = document.createElement("div");
    inner.className = "tradingview-widget-container__widget";
    inner.style.width = "100%"; inner.style.height = "100%";
    holder.appendChild(inner);
    const sc = document.createElement("script");
    sc.src = "https://s3.tradingview.com/external-embedding/" + file;
    sc.async = true;
    sc.type = "text/javascript";
    sc.text = JSON.stringify(config);
    if (onFail) sc.onerror = onFail;
    holder.appendChild(sc);
    container.appendChild(holder);
  }

  /* Ticker tape */
  embed($("#ticker"), "embed-widget-ticker-tape.js", {
    symbols: INSTRUMENTS.map((i) => ({ proName: i.tv, title: i.label })),
    showSymbolLogo: true, isTransparent: true, displayMode: "adaptive",
    colorTheme: "dark", locale: "en"
  });

  /* Chips */
  const symChips = $("#symbolChips"), tfChips = $("#tfChips");
  symChips.innerHTML = INSTRUMENTS.map((i, n) => `<button class="chip${i === current ? " is-active" : ""}" data-sym="${n}" role="tab">${i.label}</button>`).join("");
  tfChips.innerHTML = TIMEFRAMES.map((t, n) => `<button class="chip${t === tf ? " is-active" : ""}" data-tf="${n}" role="tab">${t.code}</button>`).join("");
  symChips.addEventListener("click", (e) => {
    const b = e.target.closest("[data-sym]"); if (!b) return;
    current = INSTRUMENTS[+b.dataset.sym];
    symChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("is-active", c === b));
    loadChart();
    renderAnalysis();
  });
  tfChips.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tf]"); if (!b) return;
    tf = TIMEFRAMES[+b.dataset.tf];
    tfChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("is-active", c === b));
    loadChart();
  });

  /* Main chart */
  const chartEl = $("#chart"), statusEl = $("#status"), statusText = $("#statusText");
  function loadChart() {
    $("#chartSym").textContent = current.label;
    $("#chartTf").textContent = tf.name;
    $("#chartTab").href = `index.html?chart=${current.code}&tf=${tf.code}`;
    embed(chartEl, "embed-widget-advanced-chart.js", {
      autosize: true,
      symbol: current.tv,
      interval: tf.tv,
      timezone: "Africa/Nairobi",
      theme: "dark",
      style: "1",
      locale: "en",
      backgroundColor: "rgba(16, 20, 23, 1)",
      gridColor: "rgba(255, 255, 255, 0.04)",
      hide_top_toolbar: true,
      hide_side_toolbar: true,
      hide_legend: false,
      allow_symbol_change: false,
      save_image: false,
      calendar: false,
      support_host: "https://www.tradingview.com"
    }, () => {
      chartEl.innerHTML = '<div class="chart__msg">Couldn\'t load the live chart. Check your internet connection and refresh.</div>';
      statusEl.classList.remove("is-live"); statusEl.classList.add("is-down"); statusText.textContent = "Offline";
    });
  }
  loadChart();

  /* Full screen chart. Uses the browser's own full screen where it exists;
     elsewhere (iPhone) the card simply fills the whole window. */
  const chartCard = $("#chartCard"), chartFull = $("#chartFull"), chartFullLabel = $("#chartFullLabel");
  const chartIsBig = () => chartCard.classList.contains("is-full");
  function setBigChart(on, exitLabel) {
    chartCard.classList.toggle("is-full", on);
    document.documentElement.classList.toggle("chart-open", on);
    chartFullLabel.textContent = on ? exitLabel || "Exit full screen" : "Full screen";
    if (!on) {
      if (new URLSearchParams(location.search).has("chart")) history.replaceState(null, "", location.pathname + "#markets");
      chartCard.scrollIntoView({ block: "center", behavior: "instant" });
    }
  }
  chartFull.addEventListener("click", () => {
    if (chartIsBig()) {
      if (document.fullscreenElement) document.exitFullscreen(); else setBigChart(false);
      return;
    }
    setBigChart(true);
    if (chartCard.requestFullscreen) chartCard.requestFullscreen().catch(() => {});
  });
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && chartIsBig()) setBigChart(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && chartIsBig() && !document.fullscreenElement) setBigChart(false); });
  if (chartQuery.has("chart")) setBigChart(true, "Back to website");

  /* ---------- My daily analysis (analysis only — no buy / sell calls) ---------- */
  function rowsHTML(rows) {
    return rows.map((r) => `<tr>
        <td data-label="Analysis" class="ana__text">${esc(r.analysis)}</td>
        <td data-label="Key levels" class="ana__levels">${r.levels ? esc(r.levels) : '<span class="muted">—</span>'}</td>
      </tr>`).join("");
  }

  function renderAnalysis() {
    const data = (C.instrumentAnalysis || {})[current.code];
    $("#anaTitle").innerHTML = esc(current.label) + (data && data.sample ? ' <span class="badge-inline">SAMPLE</span>' : "");
    $("#anaUpdated").textContent = data && data.updated ? "Updated " + data.updated : "";
    const rows = (data && data.rows) || [];
    $("#anaBody").innerHTML = rows.length
      ? rowsHTML(rows)
      : `<tr><td colspan="2" class="ana__empty">No analysis for ${esc(current.label)} today — check back soon.</td></tr>`;

    const fig = $("#anaChart");
    if (data && data.chart) {
      $("#anaChartImg").onerror = () => { fig.hidden = true; };
      $("#anaChartImg").src = data.chart;
      $("#anaChartImg").alt = current.label + " chart analysis";
      $("#anaChartLink").href = data.chart;
      $("#anaChartCap").textContent = data.chartCaption || "My marked-up chart · tap to open full size";
      fig.hidden = false;
    } else {
      fig.hidden = true;
      $("#anaChartImg").removeAttribute("src");
    }
  }
  renderAnalysis();

  /* =========================================================
     ⚡ AUTO ANALYSIS — swing or scalp, then one screenshot per timeframe
     The server function reads them with the Forex Nerds rulebook
     (CRT + SMC + top-down) and returns bullish / bearish chances.
     ========================================================= */
  const AUTO = C.autoAnalysis || {};
  const autoEl = $("#auto"), autoBtn = $("#autoBtn");
  const panes = { gate: $("#paneGate"), upload: $("#paneUpload"), loading: $("#paneLoading"), error: $("#paneError"), result: $("#paneResult") };
  const upInput = $("#upInput"), analyseBtn = $("#analyseBtn"), uploads = $("#uploads"), upAdd = $("#upAdd");
  const TF_NAMES = { W1: "Weekly", D1: "Daily", H4: "H4", H1: "H1", M30: "M30", M15: "M15", M5: "M5", M1: "M1" };
  const STYLE_TFS = { swing: ["D1", "H4", "H1"], scalp: ["H1", "M15", "M5"] };
  const MAX_EXTRA = 2;
  const tfName = (tf) => TF_NAMES[tf] || tf;
  let style = "", slots = [], pickSlot = null, busy = false; // slot = { tf, extra, file, url }

  function pane(name) {
    Object.entries(panes).forEach(([k, el]) => (el.hidden = k !== name));
    $("#autoTitle").textContent = name === "result" ? "Your chart analysis" : name === "loading" ? "Analysing your charts…" : name === "gate" ? "For Nerd Pro members" : "Upload your charts";
    $("#autoSub").hidden = name === "result" || name === "loading" || name === "gate";
  }

  /* Nerd Pro members (and the admin) only. The server checks this too, so hiding the page isn't the lock. */
  function gate(kind) {
    const SIG = C.signals || {}, tg = SIG.telegram || "https://t.me/forexnerdsbynotoriety";
    const btn = (href, text, attr = "") => `<a href="${href}" class="btn btn--gold"${attr}>${text}</a>`;
    const [text, buttons] = {
      checking: ["Checking your membership…", ""],
      login: ["Log in to use this tool. You need an active Nerd Pro membership.", btn("account.html", "Member login")],
      free: ["Your membership doesn't include this tool yet. Get Nerd Pro to use it.", SIG.available ? btn("#", "Get Nerd Pro", " data-access")
        : btn(`${tg}?text=${encodeURIComponent("Hi Notoriety 👋 I'd like Nerd Pro so I can use the AI chart analysis.")}`, "Ask for Nerd Pro on Telegram", ' target="_blank" rel="noopener"')],
      error: ["We couldn't check your membership. Check your connection and refresh the page.", ""]
    }[kind];
    $("#gateText").textContent = text; $("#gateBtns").innerHTML = buttons;
    pane("gate");
  }
  async function openAuto() {
    autoEl.hidden = false;
    if (!busy && panes.result.hidden) gate("checking");
    autoEl.scrollIntoView({ behavior: "smooth", block: "start" });
    if (busy || !panes.result.hidden) return;
    const A = window.FNAuth;
    let state = null, profile = null;
    try {
      state = A && await A.ready;
      profile = state && state.user ? await A.refresh() : null; // read again, in case they upgraded since the page opened
    } catch (e) { console.warn("Membership check failed", e); }
    if (busy || !panes.result.hidden) return;
    if (!state || state.error) return gate("error");
    if (!state.user) return gate("login");
    if (!profile) return gate("error");
    if (profile.is_admin || A.isPro(profile)) pane("upload"); else gate("free");
  }
  autoBtn.addEventListener("click", openAuto);
  $("#autoClose").addEventListener("click", () => { autoEl.hidden = true; });
  if (AUTO.enabled === false) autoBtn.hidden = true;

  /* --- trading style and screenshots --- */
  function clearSlot(s) { if (s.url) URL.revokeObjectURL(s.url); s.file = null; s.url = null; s.view = null; }
  function setStyle(name) {
    style = name;
    const before = slots; // keep screenshots already added for a timeframe the new style also uses
    const keep = (tf) => before.find((s) => s.tf === tf && s.file);
    slots = STYLE_TFS[name].map((tf) => { const s = keep(tf); return { tf, extra: false, file: s ? s.file : null, url: s ? s.url : null }; });
    before.filter((s) => s.extra && s.file && !STYLE_TFS[name].includes(s.tf)).forEach((s) => slots.push(s));
    before.forEach((s) => { if (s.url && !slots.some((n) => n.url === s.url)) URL.revokeObjectURL(s.url); });
    $$(".style").forEach((b) => { const on = b.dataset.style === name; b.classList.toggle("is-on", on); b.setAttribute("aria-checked", on); });
    $("#upArea").hidden = false;
    renderTiles();
  }
  $$(".style").forEach((b) => b.addEventListener("click", () => setStyle(b.dataset.style)));

  function renderTiles() {
    uploads.innerHTML = slots.map((s, i) => {
      const name = s.tf ? tfName(s.tf) : "extra";
      const label = s.extra
        ? `<select class="up__tf up__pick" aria-label="Timeframe of this screenshot"><option value="">Timeframe?</option>${Object.keys(TF_NAMES)
            .filter((tf) => tf === s.tf || !slots.some((o) => o.tf === tf)).map((tf) => `<option value="${tf}"${tf === s.tf ? " selected" : ""}>${tfName(tf)}</option>`).join("")}</select>`
        : `<span class="up__tf">${name}</span>`;
      return `<div class="up__tile${s.file ? " has-img" : ""}" data-i="${i}">
        <button type="button" class="up__open" aria-label="${s.file ? "Change" : "Add"} ${name} screenshot">${s.file ? `<img alt="" src="${s.url}" />` : `<span class="up__empty"><span class="up__icon">＋</span><span>Add screenshot</span></span>`}</button>
        ${label}
        ${s.file || s.extra ? `<button class="up__x" type="button" aria-label="Remove ${name} screenshot">×</button>` : ""}
      </div>`;
    }).join("");
    upAdd.hidden = slots.filter((s) => s.extra).length >= MAX_EXTRA;
    const missing = slots.filter((s) => !s.file).length, unnamed = slots.some((s) => !s.tf);
    analyseBtn.disabled = !!missing || unnamed;
    $("#analyseLabel").textContent = missing ? `Add ${missing} more screenshot${missing === 1 ? "" : "s"}` : unnamed ? "Choose the extra timeframe" : "⚡ Analyse my charts";
  }
  function setFile(s, file) {
    if (!s || !file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { toastMsg("Please use a PNG, JPG or WebP screenshot."); return; }
    clearSlot(s); s.file = file; s.url = URL.createObjectURL(file);
    renderTiles();
  }
  const slotOf = (e) => { const t = e.target.closest(".up__tile"); return t ? slots[+t.dataset.i] : null; };
  uploads.addEventListener("click", (e) => {
    const s = slotOf(e); if (!s) return;
    if (e.target.closest(".up__x")) { clearSlot(s); if (s.extra) slots = slots.filter((o) => o !== s); renderTiles(); return; }
    if (e.target.closest(".up__open")) { pickSlot = s; upInput.value = ""; upInput.click(); }
  });
  uploads.addEventListener("change", (e) => { const s = slotOf(e); if (s && e.target.matches(".up__pick")) { s.tf = e.target.value; renderTiles(); } });
  uploads.addEventListener("dragover", (e) => { const t = e.target.closest(".up__tile"); if (t) { e.preventDefault(); t.classList.add("is-drag"); } });
  uploads.addEventListener("dragleave", (e) => { const t = e.target.closest(".up__tile"); if (t && !t.contains(e.relatedTarget)) t.classList.remove("is-drag"); });
  uploads.addEventListener("drop", (e) => { const s = slotOf(e); if (s) { e.preventDefault(); setFile(s, e.dataTransfer.files[0]); } });
  upInput.addEventListener("change", () => setFile(pickSlot, upInput.files[0]));
  upAdd.addEventListener("click", () => {
    if (slots.filter((s) => s.extra).length >= MAX_EXTRA) return;
    slots.push({ tf: "", extra: true, file: null, url: null }); renderTiles();
    uploads.lastElementChild.querySelector(".up__pick").focus();
  });

  function toastMsg(t) {
    const el = $("#toast"); if (!el) return;
    el.textContent = t; el.classList.add("is-on"); setTimeout(() => el.classList.remove("is-on"), 2400);
  }

  /* Shrink screenshots before upload (keeps them fast on mobile data) */
  function compress(file, maxW = 1600) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(img.src);
        // Five screenshots must fit in one 4.5 MB request, so keep each under about 800 KB
        const render = (scale, quality) => {
          const cv = document.createElement("canvas");
          cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
          const ctx = cv.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.drawImage(img, 0, 0, cv.width, cv.height);
          return cv.toDataURL("image/jpeg", quality).split(",")[1];
        };
        const scale = Math.min(1, maxW / img.width, 2600 / img.height);
        let out = "";
        for (const [k, q] of [[1, .85], [1, .7], [.8, .7], [.6, .65], [.45, .6]]) { out = render(scale * k, q); if (out.length <= 800_000) break; }
        resolve(out);
      };
      img.onerror = () => reject(new Error("Couldn't read one of the images."));
      img.src = URL.createObjectURL(file);
    });
  }

  /* Find the printed prices on a screenshot, so marks can be placed exactly (chart-marks.js) */
  const loadImg = (url) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = url; });
  async function readView(s) {
    const im = await loadImg(s.url);
    if (!im) throw new Error("Couldn't read one of the images.");
    const cv = document.createElement("canvas"), k = Math.min(1, 1600 / im.width);
    cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
    const c = cv.getContext("2d", { willReadFrequently: true }); c.drawImage(im, 0, 0, cv.width, cv.height);
    const px = c.getImageData(0, 0, cv.width, cv.height), labels = ChartMarks.findLabels(px);
    s.view = { cv, px, labels };
    return labels ? ChartMarks.labelStrip(cv, labels).toDataURL("image/jpeg", .85).split(",")[1] : "";
  }

  /* --- loading steps --- */
  let stepTimer = null;
  function startSteps() {
    const items = $$("#autoSteps li"); let i = 0;
    items.forEach((li) => (li.className = "")); items[0].className = "is-doing";
    clearInterval(stepTimer);
    stepTimer = setInterval(() => { if (i < items.length - 1) { items[i].className = "is-done"; i++; items[i].className = "is-doing"; } }, 2600);
  }

  /* --- run --- */
  analyseBtn.addEventListener("click", async () => {
    if (busy || !slots.length || slots.some((s) => !s.file || !s.tf)) return;
    busy = true; pane("loading"); startSteps();
    try {
      const images = await Promise.all(slots.map(async (s) => ({ tf: s.tf, type: "image/jpeg", data: await compress(s.file), scale: await readView(s) })));
      const token = await window.FNAuth.getToken();
      const res = await fetch(AUTO.endpoint || "/api/analyse", {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ style, images, plan: AUTO.showPlan === true })
      });
      let body = null; try { body = await res.json(); } catch {}
      if (body && body.code === "login") return gate("login");
      if (body && body.code === "pro_only") return gate("free");
      if (!res.ok || !body) {
        const notLive = [404, 405, 501].includes(res.status) || (body && body.error === "not_configured");
        const err = new Error(notLive ? "Auto analysis isn't switched on for this website yet. Please check back soon." : (body && body.error) || "Something went wrong. Please try again.");
        err.code = body && body.code ? body.code : "http_" + res.status;
        throw err;
      }
      if (!body.valid) { const err = new Error(body.problem || "Those screenshots couldn't be read as price charts. Try clearer, cropped screenshots of the same pair."); err.code = "not_charts"; throw err; }
      renderResult(body);
      autoEl.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
      const offline = !navigator.onLine;
      $("#errText").textContent = offline ? "You seem to be offline. Check your connection and try again." :
        (e instanceof TypeError ? "Auto analysis isn't available here yet. Please check back soon." : e.message);
      $("#errCode").textContent = e.code ? "Error code: " + e.code : "";
      pane("error");
    } finally {
      clearInterval(stepTimer); busy = false;
    }
  });
  $("#errBack").addEventListener("click", () => pane("upload"));
  $("#newAnalysis").addEventListener("click", () => {
    slots.forEach(clearSlot); slots = slots.filter((s) => !s.extra);
    renderTiles(); pane("upload");
  });

  /* --- results --- */
  /* Check the AI's marks against each screenshot's own price scale (chart-marks.js) */
  function markCharts(r) {
    const charts = [];
    for (const t of r.timeframes) {
      const s = slots.find((x) => x.tf === t.tf);
      if (!s || !s.view) continue;
      const { cv, px, labels } = s.view, axis = (r.axis || []).find((a) => a.tf === t.tf);
      const placed = ChartMarks.place(px, labels, axis && axis.labels, (r.marks || []).filter((m) => m.tf === t.tf));
      charts.push({ tf: t.tf, cv, placed });
    }
    return charts;
  }

  let marked = [], shownChart = 0;
  function showChart(i) {
    const ch = marked[i]; if (!ch) return;
    shownChart = i;
    $$("#chartTabs .seg__btn").forEach((b, n) => { b.classList.toggle("is-on", n === i); b.setAttribute("aria-selected", n === i); });
    const canvas = $("#markedChart"), n = ch.placed.marks.length;
    ChartMarks.draw(canvas, ch.cv, ch.placed, canvas.clientWidth || 600);
    canvas.setAttribute("aria-label", `Your ${tfName(ch.tf)} chart with ${n} mark${n === 1 ? "" : "s"}`);
    $("#markedNotes").innerHTML = ch.placed.marks.map((m) => `<li class="is-${m.bias}"><strong>${esc(m.label)}</strong>${m.note ? `<span>${esc(m.note)}</span>` : ""}</li>`).join("");
    $("#markedInfo").textContent = n ? "Marks are placed from your chart's price scale. Check them before you trust them."
      : ch.placed.scale ? "Nothing on this chart was clear enough to mark." : "We couldn't read this chart's price scale well enough to draw on it. Include the full price scale and avoid zooming out too far.";
  }
  $("#chartTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (b) showChart(+b.dataset.i); });
  let resizeTimer; window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (!panes.result.hidden) showChart(shownChart); }, 200); });

  /* Example plan: only when it matches the overall lean and its prices are on a chart we could read */
  function renderPlan(r) {
    const box = $("#planBlock");
    box.hidden = !r.style || AUTO.showPlan !== true;
    if (box.hidden) { box.innerHTML = ""; return; }
    const p = r.plan, onChart = (v) => marked.some((c) => { if (!c.placed.scale) return false; const y = c.placed.scale.y(v); return y >= 0 && y <= c.cv.height; });
    const ok = p && (p.direction === "long" ? r.bullish : r.bearish) >= 55 && [p.entry, p.stop, p.targets[0]].every(onChart);
    if (!ok) { box.innerHTML = `<h4>Example plan</h4><div class="plan plan--none"><strong>No clear plan right now</strong><p class="muted">The charts don't line up well enough to show an entry, stop and targets. Waiting is a decision too.</p></div>`; return; }
    const risk = Math.abs(p.entry - p.stop), targets = p.targets.filter(onChart);
    const cell = (k, v, sub, cls = "") => `<div class="plan__cell ${cls}"><span>${k}</span><strong class="mono">${v}</strong>${sub ? `<small>${sub}</small>` : ""}</div>`;
    box.innerHTML = `<h4>Example ${r.style} plan</h4><div class="plan">
      <div class="plan__top"><span class="pill ${p.direction === "long" ? "pill--green" : "pill--red"}">${p.direction === "long" ? "Long idea" : "Short idea"}</span>${p.condition ? `<p><strong>Only if:</strong> ${esc(p.condition)}</p>` : ""}</div>
      <div class="plan__grid">${cell("Entry", p.entry)}${cell("Stop", p.stop, "", "is-stop")}${targets.map((t, i) => cell(targets.length > 1 ? `Target ${i + 1}` : "Target", t, `${(Math.abs(t - p.entry) / risk).toFixed(1)}× the risk`, "is-target")).join("")}</div>
      ${p.why ? `<p>${esc(p.why)}</p>` : ""}
      <p class="muted small">Made by AI from your screenshots, for learning only. It can be wrong. It isn't a Nerd Pro signal or financial advice.</p></div>`;
  }

  function renderResult(r) {
    marked = r.style ? markCharts(r) : [];
    pane("result");
    $("#autoTitle").textContent = r.instrument && r.instrument !== "Unknown" ? `${r.instrument} — chart analysis` : "Your chart analysis";
    $("#oBull").textContent = r.bullish + "%"; $("#oBear").textContent = r.bearish + "%";
    $("#oBullBar").style.width = r.bullish + "%"; $("#oBearBar").style.width = r.bearish + "%";
    const odds = $(".odds");
    odds.classList.toggle("lean-bull", r.bullish >= 55); odds.classList.toggle("lean-bear", r.bearish >= 55);
    $("#resHeadline").textContent = r.headline;

    const verdict = $("#resVerdict");
    verdict.className = "pill" + (r.bullish >= 55 ? " pill--green" : r.bearish >= 55 ? " pill--red" : "");
    verdict.textContent = r.bullish >= 55 ? "Leaning bullish" : r.bearish >= 55 ? "Leaning bearish" : "Mixed";

    renderPlan(r);
    $("#chartsBlock").hidden = !marked.length;
    $("#chartTabs").innerHTML = marked.map((c, i) => `<button class="seg__btn" role="tab" data-i="${i}">${esc(tfName(c.tf))}</button>`).join("");
    // open on the lowest timeframe that has marks
    const withMarks = marked.map((c, i) => (c.placed.marks.length ? i : -1)).filter((i) => i >= 0);
    showChart(withMarks.length ? withMarks[withMarks.length - 1] : 0);

    // timeframe cards, highest first
    $("#tfCards").innerHTML = r.timeframes.map((t) => {
      const cls = t.structure === "bullish" ? "pill--green" : t.structure === "bearish" ? "pill--red" : "";
      return `<div class="tfcard">
        <div class="tfcard__top"><strong class="tfcard__tf">${esc(tfName(t.tf))}</strong><span class="pill ${cls}">${esc(t.structure[0].toUpperCase() + t.structure.slice(1))}</span></div>
        <div class="tfcard__odds"><span class="up">${t.bullish}% bullish</span><span class="down">${100 - t.bullish}% bearish</span></div>
        <div class="meter__bar"><span class="meter__buy" style="width:${t.bullish}%"></span><span class="meter__sell" style="width:${100 - t.bullish}%"></span></div>
        <p>${esc(t.reading)}</p></div>`;
    }).join("");

    // possible patterns: found ones as a list, the rest in one line
    const found = r.concepts.filter((c) => c.found), missing = r.concepts.filter((c) => !c.found);
    $("#conceptsBlock").hidden = !r.concepts.length;
    $("#conceptList").innerHTML = found.map((c) => `<li><strong>${esc(c.name)}</strong>${c.note ? `<span>${esc(c.note)}</span>` : ""}</li>`).join("");
    $("#conceptNone").textContent = missing.length ? "Not seen: " + missing.map((c) => c.name).join(", ") : "";

    // key levels like a price ladder: highest price first, unpriced ones last
    const price = (l) => { const m = /^\s*[$~]?(\d[\d,]*\.?\d*)/.exec(l.value); return m ? parseFloat(m[1].replace(/,/g, "")) : -Infinity; };
    const levels = r.levels.map((l) => ({ l, p: price(l) })).sort((a, b) => (a.p === b.p ? 0 : b.p - a.p)).map((x) => x.l);
    $("#levelsBlock").hidden = !levels.length;
    $("#levelList").innerHTML = levels.map((l) => `<li><span>${esc(l.label)}</span><strong class="mono">${esc(l.value)}</strong></li>`).join("");

    const li = (a) => a.length ? a.map((x) => `<li>${esc(x)}</li>`).join("") : "<li>—</li>";
    $("#bullCase").innerHTML = li(r.bullishCase);
    $("#bearCase").innerHTML = li(r.bearishCase);
  }

  /* Forex session clock (hero card) — times in UTC */
  const SESSIONS = [
    { name: "Sydney", open: 21, close: 6 },
    { name: "Tokyo", open: 0, close: 9 },
    { name: "London", open: 8, close: 17 },
    { name: "New York", open: 13, close: 22 }
  ];
  function inSession(h, s) { return s.open < s.close ? h >= s.open && h < s.close : h >= s.open || h < s.close; }
  function updateSessions() {
    const now = new Date();
    const day = now.getUTCDay(), h = now.getUTCHours();
    const weekend = day === 6 || (day === 5 && h >= 22) || (day === 0 && h < 21);
    const eat = now.toLocaleTimeString("en-GB", { timeZone: "Africa/Kampala", hour: "2-digit", minute: "2-digit" });
    if (weekend) {
      $("#sessionLabel").textContent = "Forex market";
      $("#sessionName").textContent = "Closed for the weekend";
    } else {
      const open = SESSIONS.filter((s) => inSession(h, s)).map((s) => s.name);
      $("#sessionLabel").textContent = open.length > 1 ? "Sessions open" : "Session open";
      $("#sessionName").textContent = open.join(" + ") || "Between sessions";
    }
    $("#sessionTime").textContent = `${eat} EAT`;
  }
  updateSessions();
  setInterval(updateSessions, 30000);
})();

/* =========================================================
   NERD PRO SIGNALS — banner, access buttons, Telegram request
   ========================================================= */
(function () {
  "use strict";
  const C = window.FN || {};
  const SIG = C.signals || {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const amount = Number(SIG.amount) || 10000;
  const ugx = "UGX " + amount.toLocaleString("en-US");
  const TG = SIG.telegram || "https://t.me/forexnerdsbynotoriety";

  const store = {
    get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch {} }
  };

  $$("[data-amount]").forEach((el) => (el.textContent = ugx));
  if (SIG.payNumber) $("#payNumber").textContent = SIG.payNumber;

  /* ---------- Availability: banner, bell, buttons ---------- */
  const announce = $("#announce"), bell = $("#bell");
  if (SIG.available) {
    if (SIG.headline) $("#announceHead").textContent = SIG.headline;
    if (SIG.detail) { $("#announceDetail").textContent = SIG.detail; $("#paySignalDetail").textContent = SIG.detail; }
    if (store.get("fn_announce_closed") !== "1") announce.hidden = false;
    bell.hidden = false;
    const heroCard = $(".float-card--bottom");
    if (heroCard) {
      heroCard.setAttribute("data-access", "");
      const pill = heroCard.querySelector(".pill");
      pill.textContent = "Signals live"; pill.className = "pill pill--gold";
      $("#heroSetup").textContent = "Tap to get Nerd Pro signals";
    }
  } else {
    $$("[data-access]").forEach((b) => {
      if (b.closest("#announce") || b === bell) return;
      if (b.id === "proCta") { b.textContent = "Get notified on Telegram"; b.href = TG; b.target = "_blank"; b.rel = "noopener"; b.removeAttribute("data-access"); return; }
      b.disabled = true; b.textContent = "No signals right now";
    });
  }
  $("#announceClose").addEventListener("click", () => { announce.hidden = true; store.set("fn_announce_closed", "1"); });

  /* ---------- Toast + copy ---------- */
  const toastEl = $("#toast"); let toastT;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add("is-on");
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("is-on"), 2200);
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch {
      const ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch {}
      ta.remove(); return ok;
    }
  }

  /* ---------- Modal ---------- */
  const modal = $("#payModal");
  let lastFocus = null;
  function show(step) { $$(".pstep", modal).forEach((s) => (s.hidden = s.dataset.step !== String(step))); }
  function open() {
    if (!SIG.available) return;
    lastFocus = document.activeElement;
    modal.hidden = false; document.body.classList.add("modal-open");
    show(1);
  }
  function close() {
    modal.hidden = true; document.body.classList.remove("modal-open");
    if (lastFocus) lastFocus.focus();
  }
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-access]");
    if (t && !t.disabled) { e.preventDefault(); open(); }
  });
  $$("[data-close]", modal).forEach((el) => el.addEventListener("click", close));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) close(); });
  $$("[data-back]", modal).forEach((b) => b.addEventListener("click", () => show(b.dataset.back)));

  function buildMessage() {
    const name = $("#payName").value.trim();
    return [
      "Hi Notoriety 👋",
      "",
      `I'm interested in this week's Nerd Pro signals (${ugx}).`,
      SIG.detail ? `Signals: ${SIG.detail}` : null,
      name ? `Name: ${name}` : null,
      "",
      "📎 My proof of payment is attached.",
      "Thank you!"
    ].filter((l) => l !== null).join("\n");
  }

  /* Step 1 → reminder popup */
  $("#requestBtn").addEventListener("click", async () => {
    const msg = buildMessage();
    $("#tgMessage").textContent = msg;
    $("#tgBtn").href = `${TG}?text=${encodeURIComponent(msg)}`;
    show(2);
    if (await copyText(msg)) toast("Message copied ✓");
  });

  /* Step 2 → Telegram */
  $("#tgBtn").addEventListener("click", () => setTimeout(close, 300));

  $$("[data-copy]", modal).forEach((b) => b.addEventListener("click", async () => {
    const src = $(b.dataset.copy, modal);
    if (src && await copyText(src.textContent.trim())) {
      const old = b.textContent; b.textContent = "Copied ✓"; setTimeout(() => (b.textContent = old), 1500);
    }
  }));
})();

/* =========================================================
   CONTACT + FEEDBACK — send via WhatsApp, Email or Telegram
   ========================================================= */
(function () {
  "use strict";
  const C = window.FN || {};
  const K = C.contact || {};
  const $ = (s, el = document) => el.querySelector(s);
  const form = $("#fbForm");
  if (!form) return;

  const waNum = String(K.whatsappNumber || "256779652060").replace(/\D/g, "");
  const email = K.email || "forexnerdsbynotoriety@gmail.com";
  const tgHandle = String(K.telegramHandle || "forexnerdsbynotoriety").replace(/^@/, "");

  /* Fill the contact cards from content.js */
  $("#cWa").href = "https://wa.me/" + waNum;
  $("#cWaText").textContent = K.whatsappDisplay || "+" + waNum;
  $("#cMail").href = "mailto:" + email;
  $("#cMailText").textContent = email;
  $("#cTg").href = "https://t.me/" + tgHandle;
  $("#cTgText").textContent = "@" + tgHandle;

  const CH = {
    whatsapp: { label: "WhatsApp", btn: "btn--wa",   hint: "WhatsApp opens with your message ready — just tap send." },
    email:    { label: "Email",    btn: "btn--mail", hint: "Your email app opens with the message ready — just hit send." },
    telegram: { label: "Telegram", btn: "btn--tg",   hint: "We copy your message, then open Telegram — paste it and send." }
  };
  const btn = $("#fbSend"), hint = $("#fbHint");
  const channel = () => (form.querySelector('input[name="fbChannel"]:checked') || {}).value || "whatsapp";

  function paint() {
    const c = CH[channel()];
    btn.textContent = "Send via " + c.label;
    btn.classList.remove("btn--primary", "btn--wa", "btn--mail", "btn--tg");
    btn.classList.add(c.btn);
    hint.textContent = c.hint;
  }
  form.querySelectorAll('input[name="fbChannel"]').forEach((r) => r.addEventListener("change", paint));
  paint();

  const toastEl = $("#toast"); let t;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg; toastEl.classList.add("is-on");
    clearTimeout(t); t = setTimeout(() => toastEl.classList.remove("is-on"), 3200);
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch {
      const ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch {}
      ta.remove(); return ok;
    }
  }

  const msgEl = $("#fbMsg");
  msgEl.addEventListener("input", () => msgEl.classList.remove("is-bad"));

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("#fbName").value.trim();
    const topic = $("#fbTopic").value;
    const msg = msgEl.value.trim();
    if (!msg) { msgEl.classList.add("is-bad"); msgEl.focus(); toast("Please write your feedback first"); return; }

    const text = [
      "Hi Notoriety 👋",
      "",
      "📝 Feedback — " + topic,
      name ? "From: " + name : null,
      "",
      msg
    ].filter((l) => l !== null).join("\n");

    const ch = channel();
    if (ch === "whatsapp") {
      window.open("https://wa.me/" + waNum + "?text=" + encodeURIComponent(text), "_blank", "noopener");
    } else if (ch === "email") {
      const subject = "Forex Nerds feedback: " + topic + (name ? " — " + name : "");
      window.location.href = "mailto:" + email + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(text);
    } else {
      const copied = await copyText(text);
      toast(copied ? "Message copied ✓ Paste it in Telegram" : "Opening Telegram…");
      window.open("https://t.me/" + tgHandle + "?text=" + encodeURIComponent(text), "_blank", "noopener");
    }
  });
})();
