/* =====================================================================
   FOREX NERDS — MEMBER ACCOUNTS (shared by every page)
   ---------------------------------------------------------------------
   • Connects to Supabase using supabase-config.js
   • Adds "Log in" / "My account" to the top bar
   • Makes the site Pro-aware (Nerd Pro members skip the payment prompt)
   • Exposes window.FNAuth for the other scripts:
       FNAuth.ready      → Promise<{ configured, client, user, profile }>
       FNAuth.isPro(p)   → true if the profile has an active Nerd Pro plan
       FNAuth.signOut()
   ===================================================================== */
(function () {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cfg = window.FN_SUPABASE || {};

  function isPro(p) {
    if (!p || p.plan !== "pro") return false;
    return !p.pro_until || new Date(p.pro_until) > new Date();
  }
  function fmtDate(d) {
    return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  function initials(p, user) {
    const n = (p && p.full_name) || (user && user.email) || "?";
    return n.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  }

  let client = null;
  const configured = !!(cfg.url && cfg.anonKey && window.supabase && window.supabase.createClient);
  if (configured) {
    client = window.supabase.createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
  }

  async function loadProfile(user) {
    if (!client || !user) return null;
    const { data } = await client.from("profiles").select("*").eq("id", user.id).maybeSingle();
    return data || null;
  }

  async function load() {
    if (!configured) return { configured: false, client: null, user: null, profile: null };
    try {
      const { data } = await client.auth.getSession();
      const user = data.session ? data.session.user : null;
      const profile = await loadProfile(user);
      // Record a visit once per browser session (helps you see who is active)
      if (user && profile) {
        try {
          if (!sessionStorage.getItem("fn_seen")) {
            sessionStorage.setItem("fn_seen", "1");
            client.from("profiles").update({ last_seen: new Date().toISOString() }).eq("id", user.id).then(() => {});
          }
        } catch {}
      }
      return { configured: true, client, user, profile };
    } catch (e) {
      console.warn("Accounts unavailable", e);
      return { configured: true, client, user: null, profile: null, error: e };
    }
  }

  /* Academy modules (must match the ids in academy.html) */
  const MODULES = [
    { id: "m1", title: "Forex foundations", level: 1 },
    { id: "m2", title: "Charts & candlesticks", level: 1 },
    { id: "m3", title: "Price action essentials", level: 1 },
    { id: "m4", title: "Risk & money management", level: 1 },
    { id: "m5", title: "Indicators & tools", level: 2 },
    { id: "m6", title: "Timeframes, sessions & top-down analysis", level: 2 },
    { id: "m7", title: "Smart Money Concepts (SMC)", level: 2 },
    { id: "m8", title: "CRT on Gold (XAU/USD)", level: 3, pro: true },
    { id: "m9", title: "Trading plan, journal & backtesting", level: 3 },
    { id: "m10", title: "Trading psychology & discipline", level: 3 }
  ];

  const ready = load();
  window.FNAuth = {
    ready, isPro, fmtDate, modules: MODULES, esc,
    get client() { return client; },
    async signOut() { if (client) await client.auth.signOut(); location.href = "index.html"; },
    async refresh() { const { data } = await client.auth.getSession(); return loadProfile(data.session && data.session.user); }
  };

  /* ---------- Top bar: Log in / My account ---------- */
  function paintNav(state) {
    const right = $(".nav__right"), links = $("#navLinks");
    if (!right) return;
    $$(".acct-btn, .acct-link").forEach((el) => el.remove());
    const toggle = $(".nav__toggle", right);
    const here = location.pathname.split("/").pop();
    if (here === "account.html" && !state.user) return;   // the page itself is the login form

    let html, mobile;
    if (state.user) {
      const pro = isPro(state.profile);
      const admin = state.profile && state.profile.is_admin;
      html = `<a href="account.html" class="acct-btn acct-btn--user${pro ? " is-pro" : ""}" title="My account">
        <span class="acct-av">${esc(initials(state.profile, state.user))}</span>
        <span class="acct-plan">${pro ? "PRO" : "FREE"}</span></a>`;
      mobile = `<a href="account.html" class="acct-link">My account${pro ? " · Nerd Pro" : ""}</a>` +
        (admin ? `<a href="admin.html" class="acct-link">Admin</a>` : "");
    } else {
      html = `<a href="account.html" class="btn btn--sm btn--ghost acct-btn">Log in</a>`;
      mobile = `<a href="account.html" class="acct-link">Log in / Sign up</a>`;
    }
    if (toggle) toggle.insertAdjacentHTML("beforebegin", html); else right.insertAdjacentHTML("beforeend", html);
    if (links) {
      const cta = $(".nav__cta-mobile", links);
      if (cta) cta.insertAdjacentHTML("beforebegin", mobile); else links.insertAdjacentHTML("beforeend", mobile);
    }
  }

  /* ---------- Home page: Nerd Pro members skip the payment prompt ---------- */
  function paintPro(state) {
    if (!isPro(state.profile)) return;
    const p = state.profile;
    const tg = (window.FN && window.FN.signals && window.FN.signals.telegram) || "https://t.me/forexnerdsbynotoriety";
    const msg = `Hi Notoriety 👋\nI'm a Nerd Pro member (${state.user.email}). Please send me this week's signals. Thank you!`;
    const tgUrl = `${tg}?text=${encodeURIComponent(msg)}`;

    // Any "Get access" button goes straight to Telegram (runs before the payment pop-up)
    document.addEventListener("click", (e) => {
      const t = e.target.closest("[data-access]");
      if (!t) return;
      e.preventDefault(); e.stopImmediatePropagation();
      window.open(tgUrl, "_blank", "noopener");
    }, true);

    const until = p.pro_until ? `until ${fmtDate(p.pro_until)}` : "";
    const paint = () => {
      $$(".setup--locked .setup__lock").forEach((box) => {
        if (box.dataset.pro) return;
        box.dataset.pro = "1";
        box.innerHTML = `<span class="setup__lock-icon">⭐</span><strong>You're Nerd Pro</strong>
          <a href="${esc(tgUrl)}" target="_blank" rel="noopener" class="btn btn--sm btn--gold">Get this setup on Telegram</a>`;
      });
      $$("[data-access]").forEach((b) => {
        if (b.dataset.proLabel || b.closest("#announce") || b.id === "bell") return;
        b.dataset.proLabel = "1";
        if (b.id === "proCta") b.textContent = `You're Nerd Pro ✓ ${until}`.trim();
      });
      const announceBtn = $("#announce .announce__btn");
      if (announceBtn && !announceBtn.dataset.pro) { announceBtn.dataset.pro = "1"; announceBtn.textContent = "Get my signals →"; }
    };
    paint();
    // setup cards are drawn by app.js — repaint once they exist
    setTimeout(paint, 300); setTimeout(paint, 1200);
  }

  ready.then((state) => {
    window.FNAuth.state = state;
    paintNav(state);
    paintPro(state);
    document.dispatchEvent(new CustomEvent("fn:auth", { detail: state }));
  });

  if (client) {
    client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") { try { sessionStorage.removeItem("fn_seen"); } catch {} }
    });
  }
})();
