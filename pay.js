/* =====================================================================
   FOREX NERDS — PAY FOR SIGNALS WITH MOBILE MONEY (Nylon Pay)
   ---------------------------------------------------------------------
   Adds a "Pay with Mobile Money" button to the signals pop-up. The button
   only appears once the keys are set in Vercel (see README). Until then
   the pop-up works as before, through Telegram.

   • With practice (test) keys it only appears at  index.html?paytest=1
   • index.html?pay=1 opens the pop-up straight away
   ===================================================================== */
(function () {
  "use strict";
  const modal = document.querySelector("#payModal");
  if (!modal) return;
  const $ = (s) => document.querySelector(s);
  const SIG = (window.FN && window.FN.signals) || {};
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
  let payment = saved.get();      // { ref, at }
  let server = null, timer = null, checking = false;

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

  /* ---------- 1. Ask for the number ---------- */
  async function start() {
    if (payment) { wait(); return check(); }       // never send a second prompt while one is unfinished
    if (server.accounts && !(await member()).token) return show("momo-login");
    hint(""); show("momo"); $("#momoPhone").focus();
  }

  /* ---------- 2. Send the prompt ---------- */
  $("#momoForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#momoPay"), phone = $("#momoPhone").value;
    if (btn.disabled) return;
    if (phone.replace(/\D/g, "").length < 9) return hint("Enter your full number, like 772 123 456.");
    hint(""); btn.disabled = true;
    payment = { ref: uuid(), at: Date.now() };
    saved.set(payment);                              // saved first, so a lost reply can still be checked
    try {
      const r = await api("/api/pay", { method: "POST", body: JSON.stringify({ phone, name: $("#payName").value, reference: payment.ref }) });
      if (r.code >= 400 && r.body.error) {           // refused: no prompt was sent
        forget();
        return r.body.login ? show("momo-login") : hint(r.body.error);
      }
      if (r.code === 429) { forget(); return hint("Too many tries. Please wait a minute and try again."); }
      wait();
    } catch { wait(); }
    finally { btn.disabled = false; }
  });

  /* ---------- 3. Wait for Nylon Pay to confirm ---------- */
  function wait() {
    $("#momoWait").innerHTML = `Enter your Mobile Money PIN on your phone to approve <strong>${ugx(SIG.amount)}</strong>.`;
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
    const ended = status === "failed" ? r.body.reason : status === "not_found" && age > 45000 ? "The prompt couldn't be sent. You have not been charged." : "";
    if (ended) {
      if (modal.hidden) return;                    // pop-up closed: tell them when they open it again
      forget(); return failed(ended);
    }
    if (status === "login") return show("momo-login");      // logged out part-way: the payment is kept
    if (age > 60000) $("#momoWait").textContent = "Still waiting for confirmation. If you've entered your PIN, you can close this. Come back to this page later and we'll check again. Please don't pay twice.";
    schedule(age < 120000 ? 3000 : age < 600000 ? 15000 : 60000);
  }

  /* ---------- 4. Result ---------- */
  function failed(reason) { $("#momoReason").textContent = reason; show("momo-failed"); }

  async function paid(r) {
    const { user } = await member();
    const test = r.mode !== "live";
    const until = r.proUntil ? new Date(r.proUntil).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";
    $("#momoPaid").textContent = test ? "This was a practice payment. No money moved."
      : r.unlocked ? `Thank you! Nerd Pro is active on your membership${until ? ` until ${until}` : ""}.`
      : "Thank you! Tap below to get your signals. Your receipt is already in the message.";
    const msg = [
      test ? "⚠️ PRACTICE PAYMENT, no money received" : null,
      "Hi Notoriety 👋",
      `I've paid ${ugx(r.amount)} for this week's Nerd Pro signals with Mobile Money.`,
      SIG.detail ? `Signals: ${SIG.detail}` : null,
      $("#payName").value.trim() ? `Name: ${$("#payName").value.trim()}` : null,
      user ? `Forex Nerds login: ${user.email}` : null,
      `Payment ID: ${r.ref}`,
      r.receipt ? `Receipt: ${r.receipt}` : null,
      "Thank you!"
    ].filter(Boolean).join("\n");
    $("#momoTg").href = `${TG}?text=${encodeURIComponent(msg)}`;
    show("momo-paid");
    modal.hidden = false; document.body.classList.add("modal-open");   // they may have closed the pop-up while waiting
  }

  $("#momoBtn").addEventListener("click", start);
  $("#momoRetry").addEventListener("click", start);
  $("#momoDone").addEventListener("click", () => modal.querySelector("[data-close]").click());

  /* Opening the pop-up while a payment is unfinished goes back to that payment */
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-access]") && !modal.hidden && payment && server) { wait(); check(); }
  });

  /* ---------- Switch on ---------- */
  (async function () {
    try { server = (await api("/api/pay/status")).body; } catch { return; }
    if (!server.ok || (server.mode !== "live" && !query.has("paytest"))) { server = null; return; }
    $("#momoBtn").hidden = false;
    $("#requestBtn span").textContent = "Request on Telegram instead";
    if (payment) check();
  })();
  if (query.has("pay") || query.has("paytest")) { const b = $("#announce [data-access]"); if (b) b.click(); }
})();
