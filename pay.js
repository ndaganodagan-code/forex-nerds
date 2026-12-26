/* =====================================================================
   FOREX NERDS — PAY WITH MOBILE MONEY (Nylon Pay)
   ---------------------------------------------------------------------
   Runs the payment pop-up that every "Get access" button opens. Members
   buy Nerd Pro for a month, or one live signal. Prices: content.js.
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
  const ugx = (n) => "UGX " + Number(n).toLocaleString("en-US");
  const query = new URLSearchParams(location.search);
  const KEY = "fn_payment", KEEP = 24 * 3600000;   // remember an unfinished payment for a day

  /* The payment in progress survives a refresh or a closed tab */
  const saved = {
    get() { try { const p = JSON.parse(localStorage.getItem(KEY)); return p && Date.now() - p.at < KEEP ? p : null; } catch { return null; } },
    set(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {} },
    clear() { try { localStorage.removeItem(KEY); } catch {} }
  };
  let payment = saved.get();      // { ref, at, amount }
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

  /* ---------- 1. Choose what to buy ---------- */
  function paintChoices(wanted) {
    const live = window.FNSignals ? window.FNSignals.onSale() : [];
    const row = (value, title, text, price, per, off) => `<label class="plansel__opt"><input type="radio" name="item" value="${esc(value)}"${off ? " disabled" : ""}>
      <strong>${esc(title)}</strong><small>${esc(text)}</small><b>${ugx(price)}<small>${esc(per)}</small></b></label>`;
    const picked = wanted || (choice() || {}).value;
    $("#planSel").querySelectorAll("label").forEach((l) => l.remove());
    $("#planSel").insertAdjacentHTML("beforeend",
      row("pro", "Nerd Pro", `All 3 signals every week${freeAlerts ? "" : ", live alerts on gold"} and the full Academy`, PRO.amount, PRO.per) +
      (live.length
        ? live.map((s) => row(s.id, `${s.instrument} signal`, `${s.direction}, ${s.timeframe}. Entry, invalidation and target`, SIG.amount, "one signal")).join("")
        : row("", "Single signal", "None on sale right now", SIG.amount, "one signal", true)));
    const inputs = [...$("#planSel").querySelectorAll("input:enabled")];
    (inputs.find((i) => i.value === picked) || inputs[0]).checked = true;
    paintButton();
  }
  const choice = () => $("#planSel").querySelector("input:checked");
  const price = () => (choice().value === "pro" ? PRO.amount : SIG.amount);

  function paintButton() {
    const btn = $("#momoPay");
    $("#momoNumber").hidden = mode !== "ready";
    btn.disabled = mode === "loading";
    btn.textContent = { loading: "Loading…", ready: `Pay ${ugx(price())}`, login: "Log in to continue", soon: "Message us to join" }[mode];
    $("#payTag").textContent = mode === "ready" && practice ? "Practice mode, no real money" : "Nerd Pro";
    $("#momoNote").textContent = mode === "soon" ? "Mobile Money payments open here soon. Send us a message and we'll tell you as soon as they do."
      : "You approve with your PIN on your own phone. Never type your PIN on this website. Payments by Nylon Pay.";
  }
  $("#planSel").addEventListener("change", paintButton);

  let practice = false;
  function start(signal) {
    if (payment) { wait(); return check(); }       // never send a second prompt while one is unfinished
    hint(""); paintChoices(signal); show("momo");
  }
  document.addEventListener("fn:pay-open", (e) => start(e.detail.signal));

  /* ---------- 2. Send the prompt ---------- */
  $("#momoForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#momoPay"), phone = $("#momoPhone").value, item = choice().value;
    if (btn.disabled) return;
    if (mode === "login") { rememberLogin(); return show("momo-login"); }
    if (mode === "soon") return void window.open(`${TG}?text=${encodeURIComponent("Hi Notoriety 👋\nI'd like to join Nerd Pro. Please tell me when Mobile Money payments open.")}`, "_blank", "noopener");
    if (phone.replace(/\D/g, "").length < 9) return hint("Enter your full number, like 772 123 456.");
    hint(""); btn.disabled = true;
    payment = { ref: uuid(), at: Date.now(), amount: price() };
    saved.set(payment);                              // saved first, so a lost reply can still be checked
    const mine = payment;
    sending = mine;
    // The PIN prompt can reach the phone long before the server answers, so don't keep them on the form
    const early = setTimeout(() => { if (payment === mine) wait(); }, 3000);
    try {
      const r = await api("/api/pay", { method: "POST", body: JSON.stringify({ phone, reference: payment.ref, ...(item === "pro" ? { item } : { item: "signal", signal: item }) }) });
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
  function rememberLogin() { try { sessionStorage.setItem("fn_pay_next", choice().value); } catch {} }

  /* ---------- 3. Wait for Nylon Pay to confirm ---------- */
  function wait() {
    $("#momoWait").innerHTML = `Enter your Mobile Money PIN on your phone to approve${payment.amount ? ` <strong>${ugx(payment.amount)}</strong>` : " the payment"}.`;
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
    if (r.signals && r.signals.length && window.FNSignals) window.FNSignals.reveal(r.signals);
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
      `I've paid ${ugx(r.amount)} for ${what} with Mobile Money.`,
      user ? `Forex Nerds login: ${user.email}` : null,
      `Payment ID: ${r.ref}`,
      r.receipt ? `Receipt: ${r.receipt}` : null,
      "Thank you!"
    ].filter(Boolean).join("\n");
    $("#momoTg").href = `${TG}?text=${encodeURIComponent(msg)}`;
    show("momo-paid");
    modal.hidden = false; document.body.classList.add("modal-open");   // they may have closed the pop-up while waiting
  }

  modal.querySelectorAll("[data-back]").forEach((b) => b.addEventListener("click", () => { paintChoices(); show(b.dataset.back); }));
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
    if (choice() && !modal.hidden) paintChoices();
  });

  /* ---------- Switch on ---------- */
  (async function () {
    let server = {};
    try { server = (await api("/api/pay/status")).body; } catch {}
    const { user } = await member();
    const profile = (window.FNAuth && window.FNAuth.state && window.FNAuth.state.profile) || {};
    practice = server.mode !== "live";
    mode = !server.ok || (practice && !query.has("paytest") && !profile.is_admin) ? "soon"
      : server.accounts && !user ? "login" : "ready";
    if (choice()) paintButton();
    if (payment && server.ok) check();

    if (window.FNSignals) await window.FNSignals.ready;
    if (server.accounts && user) {                 // signals bought before, on any device
      const { signals } = (await api("/api/pay/status?mine=1").catch(() => ({ body: {} }))).body;
      if (signals && signals.length && window.FNSignals) window.FNSignals.reveal(signals);
    }
    if (choice() && !modal.hidden) paintChoices(query.get("signal"));   // opened before the signals had loaded
  })();
  if (query.has("pay") || query.has("paytest")) window.FNPay.open(query.get("signal") || undefined);
})();
