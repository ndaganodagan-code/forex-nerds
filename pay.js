/* =====================================================================
   FOREX NERDS — PAY WITH MOBILE MONEY (Nylon Pay)
   ---------------------------------------------------------------------
   Runs the payment pop-up that every "Get access" button opens. Members
   buy Nerd Pro for a month. The price is shown in dollars and Mobile
   Money charges it in the money of the visitor's country, picked from
   where they are. The prices are in content.js.
   Keys: see README, "Mobile Money payments".

   • With practice (test) keys, only the admin can pay. Everyone else is
     told payments open soon. Use  index.html?paytest=1  to test logged out
   • index.html?pay=1 opens the pop-up straight away
   ===================================================================== */
(function () {
  "use strict";
  const modal = document.querySelector("#payModal");
  if (!modal) return;
  const $ = (s) => document.querySelector(s);
  const SIG = (window.FN && window.FN.signals) || {}, PRO = (window.FN && window.FN.nerdPro) || {};
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TG = SIG.telegram || "https://t.me/forexnerdsbynotoriety";
  const money = (n, currency) => `${currency || "UGX"} ${Number(n).toLocaleString("en-US")}`;
  const PLACES = PRO.countries || {}, picker = $("#momoCountry");
  const place = () => PLACES[picker.value];        // undefined for "Another country"
  const query = new URLSearchParams(location.search);
  const KEY = "fn_payment", KEEP = 24 * 3600000;   // remember an unfinished payment for a day

  /* The payment in progress survives a refresh or a closed tab */
  const saved = {
    get() { try { const p = JSON.parse(localStorage.getItem(KEY)); return p && Date.now() - p.at < KEEP ? p : null; } catch { return null; } },
    set(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {} },
    clear() { try { localStorage.removeItem(KEY); } catch {} }
  };
  let payment = saved.get();      // { ref, at, amount, currency }
  let mode = "loading";           // loading → ready, login or soon
  let freeAlerts = false;         // free members get the alerts too, so they aren't something Nerd Pro adds
  let timer = null, checking = false, sending = null;   // sending: the payment whose request is still open

  function show(step) { modal.querySelectorAll(".pstep").forEach((s) => (s.hidden = s.dataset.step !== step)); }
  function hint(text) {
    $("#momoHint").textContent = text; $("#momoHint").classList.toggle("is-bad", !!text);
    $("#momoField").classList.toggle("is-bad", !!text);
  }
  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + x.toString(16).padStart(2, "0")).join("");
  }
  async function member() {
    const A = window.FNAuth;
    if (!A) return { token: null, user: null };
    const state = await A.ready;
    return { token: A.getToken ? await A.getToken() : null, user: state.user };
  }
  async function api(path, options = {}) {
    const { token } = await member();
    const headers = { "content-type": "application/json" };
    if (token) headers.authorization = `Bearer ${token}`;
    const res = await fetch(path, { ...options, headers });
    return { code: res.status, body: await res.json().catch(() => ({})) };
  }

  /* ---------- 1. What they get and what it costs ---------- */
  function paintSummary() {
    $("#paySum").innerHTML = `<div><strong>Nerd Pro</strong><small class="muted">${freeAlerts ? "The" : "Live alerts on gold and the"} full Academy</small></div>
      <div><span class="paysum__amt">$${esc(PRO.usd)}</span><small class="muted">${esc(PRO.per)}</small></div>`;
    paintButton();
  }

  function paintButton() {
    const btn = $("#momoPay"), at = place(), away = !at && (mode === "ready" || mode === "login");
    $("#momoPlace").hidden = mode !== "ready" && mode !== "login";
    $("#momoNumber").hidden = mode !== "ready" || away;
    if (at) {
      $("#momoDial").textContent = `+${at.dial}`;
      $("#momoNetworks").textContent = at.networks;
      $("#momoPhone").placeholder = at.example;
    }
    btn.disabled = mode === "loading";
    btn.textContent = away ? "Message us" : { loading: "Loading…", ready: at && `Pay ${money(at.amount, at.currency)}`, login: "Log in to continue", soon: "Message us to join" }[mode];
    $("#payTag").textContent = mode === "ready" && practice ? "Practice mode, no real money" : "Nerd Pro";
    $("#momoNote").textContent = mode === "soon" ? "Mobile Money payments open here soon. Send us a message and we'll tell you as soon as they do."
      : away ? `We can't take payments from your country yet. If you have a Mobile Money number from ${Object.values(PLACES).map((p) => p.name).join(", ").replace(/, ([^,]*)$/, " or $1")}, choose that country above.`
      : !at ? "" : `Mobile Money charges in your own currency: $${PRO.usd} is ${money(at.amount, at.currency)}. You approve with your PIN on your own phone. Never type your PIN on this website. Payments by Nylon Pay.`;
  }

  picker.innerHTML = Object.entries(PLACES).map(([code, p]) => `<option value="${esc(code)}">${esc(p.name)}</option>`).join("") + '<option value="">Another country</option>';
  let chosen = false;             // they picked a country themselves, so don't change it for them
  picker.addEventListener("change", () => { chosen = true; hint(""); paintButton(); });

  let practice = false;
  function start() {
    if (payment) { wait(); return check(); }       // never send a second prompt while one is unfinished
    hint(""); paintSummary(); show("momo");
  }
  document.addEventListener("fn:pay-open", start);

  /* ---------- 2. Send the prompt ---------- */
  $("#momoForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#momoPay"), phone = $("#momoPhone").value, at = place(), country = picker.value;
    if (btn.disabled) return;
    if (!at && mode !== "soon") return void window.open(`${TG}?text=${encodeURIComponent("Hi Notoriety 👋\nI'd like to join Nerd Pro, but I can't pay from my country yet. My country is: ")}`, "_blank", "noopener");
    if (mode === "login") { rememberLogin(); return show("momo-login"); }
    if (mode === "soon") return void window.open(`${TG}?text=${encodeURIComponent("Hi Notoriety 👋\nI'd like to join Nerd Pro. Please tell me when Mobile Money payments open.")}`, "_blank", "noopener");
    if (phone.replace(/\D/g, "").length < 9) return hint(`Enter your full number, like ${at.example}.`);
    hint(""); btn.disabled = true;
    payment = { ref: uuid(), at: Date.now(), amount: at.amount, currency: at.currency };
    saved.set(payment);                              // saved first, so a lost reply can still be checked
    const mine = payment;
    sending = mine;
    // The PIN prompt can reach the phone long before the server answers, so don't keep them on the form
    const early = setTimeout(() => { if (payment === mine) wait(); }, 3000);
    try {
      const r = await api("/api/pay", { method: "POST", body: JSON.stringify({ phone, country, reference: payment.ref, item: "pro", amount: payment.amount }) });
      if (payment !== mine) return;                  // already finished while we waited
      if (r.code >= 400 && r.body.error) {           // refused: no prompt was sent
        forget();
        if (!r.body.login) { show("momo"); return hint(r.body.error); }
        rememberLogin(); return show("momo-login");
      }
      if (r.code === 429) { forget(); show("momo"); return hint("Too many tries. Please wait a minute and try again."); }
      wait();
    } catch { if (payment === mine) wait(); }
    finally { clearTimeout(early); if (sending === mine) { sending = null; btn.disabled = false; } }
  });

  /* After logging in, account.js brings them back here to pay */
  function rememberLogin() { try { sessionStorage.setItem("fn_pay_next", "pro"); } catch {} }

  /* ---------- 3. Wait for Nylon Pay to confirm ---------- */
  function wait() {
    $("#momoWait").innerHTML = `Enter your Mobile Money PIN on your phone to approve${payment.amount ? ` <strong>${money(payment.amount, payment.currency)}</strong>` : " the payment"}.`;
    show("momo-wait"); schedule(3000);
  }
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(check, ms); }
  function forget() { clearTimeout(timer); payment = null; saved.clear(); }

  async function check() {
    if (!payment || checking) return;
    checking = true;
    const mine = payment, age = Date.now() - mine.at;
    let r = null;
    try { r = await api(`/api/pay/status?ref=${mine.ref}`); } catch {}
    checking = false;
    if (payment !== mine) return;

    const status = r && r.body.status;
    if (status === "paid") { forget(); return paid({ ...r.body, ref: mine.ref }); }
    const ended = status === "failed" ? r.body.reason : status === "not_found" && sending !== mine && age > 120000 ? "The prompt couldn't be sent. You have not been charged." : "";
    if (ended) {
      if (modal.hidden) return;                    // pop-up closed: tell them when they open it again
      forget(); return failed(ended);
    }
    if (status === "login") { rememberLogin(); return show("momo-login"); }      // logged out part-way: the payment is kept
    if (age > 60000) $("#momoWait").textContent = "Still waiting for confirmation. If you've entered your PIN, you can close this. Come back to this page later and we'll check again. Please don't pay twice.";
    schedule(age < 120000 ? 3000 : age < 600000 ? 15000 : 60000);
  }

  /* ---------- 4. Result ---------- */
  function failed(reason) { $("#momoReason").textContent = reason; show("momo-failed"); }

  async function paid(r) {
    const { user } = await member();
    const test = r.mode !== "live";
    const until = r.proUntil ? new Date(r.proUntil).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";
    const what = r.item === "signal" ? `the ${r.name} signal` : "Nerd Pro";
    $("#momoPaid").textContent = (test ? "This was a practice payment. No money moved. " : "Thank you! ") + (
      !r.unlocked ? `Tap below to send us your receipt, and we'll open ${what} for you.`
      : r.item === "signal" ? "Your signal is open on this page now."
      : `Nerd Pro is active${until ? ` until ${until}` : ""}.`);
    $("#momoTg").hidden = !!r.unlocked;
    $("#momoDone").textContent = r.unlocked ? "Show my signals" : "Done";
    $("#momoDone").dataset.reload = r.unlocked && r.item !== "signal" ? "1" : "";      // Nerd Pro opens things all over the site
    const msg = [
      test ? "⚠️ PRACTICE PAYMENT, no money received" : null,
      "Hi Notoriety 👋",
      `I've paid ${money(r.amount, r.currency)} for ${what} with Mobile Money.`,
      user ? `Forex Nerds login: ${user.email}` : null,
      `Payment ID: ${r.ref}`,
      r.receipt ? `Receipt: ${r.receipt}` : null,
      "Thank you!"
    ].filter(Boolean).join("\n");
    $("#momoTg").href = `${TG}?text=${encodeURIComponent(msg)}`;
    show("momo-paid");
    modal.hidden = false; document.body.classList.add("modal-open");   // they may have closed the pop-up while waiting
  }

  modal.querySelectorAll("[data-back]").forEach((b) => b.addEventListener("click", () => { paintSummary(); show(b.dataset.back); }));
  $("#momoRetry").addEventListener("click", () => start());
  $("#momoDone").addEventListener("click", (e) => {
    const { reload } = e.currentTarget.dataset;
    window.FNPay.close();
    if (e.currentTarget.textContent === "Done") return;
    location.hash = "setups";
    if (reload) location.reload();
  });

  if (window.FNAuth) window.FNAuth.alertsForEveryone().then((yes) => {
    if (!yes) return;
    freeAlerts = true;
    $("#alertsNote").textContent = "Free with your login. These are chart patterns for learning, not trade signals.";
    $("#freeList").append($("#proAlerts"));      // moves "Live alerts on gold" to the free plan
    if (!modal.hidden) paintSummary();
  });

  /* ---------- Switch on ---------- */
  (async function () {
    let server = {};
    try { server = (await api("/api/pay/status")).body; } catch {}
    const { user } = await member();
    const profile = (window.FNAuth && window.FNAuth.state && window.FNAuth.state.profile) || {};
    practice = server.mode !== "live";
    if (server.country && !chosen) picker.value = PLACES[server.country] ? server.country : "";
    mode = !server.ok || (practice && !query.has("paytest") && !profile.is_admin) ? "soon"
      : server.accounts && !user ? "login" : "ready";
    paintButton();
    if (payment && server.ok) check();
  })();
  if (query.has("pay") || query.has("paytest")) window.FNPay.open();
})();
