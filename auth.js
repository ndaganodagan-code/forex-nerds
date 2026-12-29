/* =====================================================================
   FOREX NERDS — MEMBER ACCOUNTS (shared by every page)
   ---------------------------------------------------------------------
   • Email or Google sign-in and the member database, using firebase-config.js
   • Adds "Log in" and "Sign up", or "My profile", to the top bar
   • Makes the site Pro-aware (Nerd Pro members skip the payment prompt)
   • Exposes window.FNAuth for the other scripts:
       FNAuth.ready      → Promise<{ configured, user, profile }>
       FNAuth.isPro(p)   → true if the profile has an active Nerd Pro plan
       FNAuth.isTrial(p) → true if that plan is the free trial
       FNAuth.getToken() → Promise<Firebase ID token, or null if logged out>
       FNAuth.signUpEmail(), logInEmail(), sendConfirmation(), checkConfirmed(), resetPassword()
       FNAuth.signIn() (Google), signOut(), refresh(), saveProfile(), addModules(),
       removeModule(), getSignals(), watchGold()
       Admin only: listMembers(), setPlan(), listPayments(), saveSignal(), deleteSignal()
   ===================================================================== */
(function () {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cfg = window.FN_FIREBASE || {};
  const SDK = "https://www.gstatic.com/firebasejs/13.5.1/";

  function isPro(p) {
    if (!p || p.plan !== "pro") return false;
    return !p.pro_until || new Date(p.pro_until) > new Date();
  }
  /* On the free trial until a payment or the admin moves pro_until on */
  const isTrial = (p) => isPro(p) && !!p.trial_until && p.trial_until === p.pro_until;
  function fmtDate(d) {
    return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  function initials(p, user) {
    const n = (p && p.full_name) || (user && user.email) || "?";
    return n.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  }

  const configured = !!(cfg.apiKey && cfg.projectId);
  let app = null, auth = null, db = null, AU = null, FS = null;   // filled in once Firebase has loaded

  async function connect() {
    const [core, au, fs] = await Promise.all([
      import(SDK + "firebase-app.js"), import(SDK + "firebase-auth.js"), import(SDK + "firebase-firestore-lite.js")
    ]);
    app = core.initializeApp(cfg);
    AU = au; FS = fs;
    db = fs.getFirestore(app);
    /* On the login page, load Google's helper before the button appears. Otherwise a slow connection
       delays the Google window and the browser blocks it. Other pages skip the helper to stay fast. */
    class EagerPopup extends au.browserPopupRedirectResolver { get _shouldInitProactively() { return true; } }
    auth = au.initializeAuth(app, {
      persistence: [au.indexedDBLocalPersistence, au.browserLocalPersistence],
      ...($("#googleBtn") ? { popupRedirectResolver: EagerPopup } : {})
    });
    if (cfg.emulators) {   // only used for testing on a computer
      au.connectAuthEmulator(auth, cfg.emulators.auth, { disableWarnings: true });
      fs.connectFirestoreEmulator(db, "127.0.0.1", cfg.emulators.firestore);
    }
    await auth.authStateReady();
  }

  /* ---------- Member database: one document per member in "profiles" ---------- */
  const profileRef = (id) => FS.doc(db, "profiles", id);
  const iso = (t) => (t && t.toDate ? t.toDate().toISOString() : t || null);
  function toProfile(snap) {
    const d = snap.data();
    return { ...d, id: snap.id, pro_until: iso(d.pro_until), trial_until: iso(d.trial_until), created_at: iso(d.created_at), last_seen: iso(d.last_seen), modules: d.modules || [] };
  }
  /* Someone who signed up with an email address counts as logged in only once they've confirmed it. */
  const isPending = (u) => !!u && !u.emailVerified && !u.providerData.some((p) => p.providerId === "google.com");
  const toUser = (u) => (u && !isPending(u) ? { id: u.uid, email: u.email, name: u.displayName || "" } : null);

  async function loadProfile(user) {
    if (!user) return null;
    let snap = await FS.getDoc(profileRef(user.id));
    if (!snap.exists()) {   // first sign-in: create the free profile
      try {
        await FS.setDoc(profileRef(user.id), {
          email: user.email, full_name: user.name.slice(0, 80), country: "", plan: "free", pro_until: null,
          is_admin: false, created_at: FS.serverTimestamp(), last_seen: FS.serverTimestamp(), modules: []
        });
        auth.currentUser.getIdToken().then((t) => fetch("/api/emails", {      // the welcome email
          method: "POST", keepalive: true, headers: { "content-type": "application/json", authorization: `Bearer ${t}` }, body: '{"action":"welcome"}'
        })).catch(() => {});
      } catch (e) { console.warn("Profile not created", e); }   // another tab may have created it first
      snap = await FS.getDoc(profileRef(user.id));
    }
    if (!snap.exists()) return null;
    let p = toProfile(snap);
    if (await startTrial(p)) p = toProfile(await FS.getDoc(profileRef(user.id)));
    if (!p.email) {   // the payment server made this profile, so fill in who it belongs to
      const fill = { email: user.email, full_name: p.full_name || user.name.slice(0, 80), country: p.country || "", modules: p.modules };
      try { await FS.updateDoc(profileRef(user.id), { ...fill, last_seen: FS.serverTimestamp() }); Object.assign(p, fill); }
      catch (e) { console.warn("Profile not completed", e); }
    }
    return p;
  }

  /* Every member gets one free trial. The server decides and keeps the date. Asked once per browser session at most,
     and never for longer than a few seconds, because the page waits for it. True if it has just started. */
  let trialStarted = false;
  async function startTrial(p) {
    if (p.trial_until || p.is_admin || isPro(p)) return false;
    const KEY = "fn_trial";
    try { if (sessionStorage.getItem(KEY) === p.id) return false; } catch {}
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch("/api/trial", { method: "POST", headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { until, started } = await res.json();
      try { sessionStorage.setItem(KEY, p.id); } catch {}
      trialStarted = !!started;
      return !!until;
    } catch (e) { console.warn("Free trial not started", e); return false; }      // the next page asks again
  }

  /* The link in the email is opened elsewhere, so ask Firebase whether it has been tapped yet. */
  async function recheck() {
    const u = auth.currentUser;
    if (!isPending(u)) return;
    try { await u.reload(); if (!isPending(auth.currentUser)) await auth.currentUser.getIdToken(true); }
    catch (e) { console.warn("Email not checked", e); }
  }
  /* After confirming, they come back to the login page (and on to where they were going) */
  function confirmBack() {
    const q = new URLSearchParams({ confirmed: "1" }), next = new URLSearchParams(location.search).get("next");
    if (next) q.set("next", next);
    return { url: `${location.origin}/account.html?${q}` };
  }

  /* Our server sends the confirmation and password emails from info@. If it can't, Firebase sends its own. */
  async function sendLink(body, backup) {
    let res = null;
    try {
      const token = auth.currentUser ? await auth.currentUser.getIdToken() : null;
      res = await fetch("/api/emails", {
        method: "POST", headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) },
        body: JSON.stringify(body), signal: AbortSignal.timeout(25000)
      });
    } catch (e) { console.warn("Email not sent by our server", e); }
    if (res && res.status === 429) throw new Error("too-many-requests");
    if (!res || !res.ok) await backup();
  }
  const sendConfirm = () => sendLink({ action: "confirm", next: new URLSearchParams(location.search).get("next") }, () => AU.sendEmailVerification(auth.currentUser, confirmBack()));

  /* After logging out, this device gets no more notifications. The server forgets it, but the phone keeps its side, because
     iPhones don't always give a new one. Logging in again puts them back (notify.js) */
  async function stopPush() {
    try {
      const device = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();
      if (!device) return;
      const forgotten = await fetch("/api/push", {
        method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await auth.currentUser.getIdToken()}` },
        body: JSON.stringify({ action: "off", endpoint: device.endpoint }), signal: AbortSignal.timeout(4000)
      }).then((res) => res.ok, () => false);
      if (!forgotten) await device.unsubscribe();
    } catch (e) { console.warn("Notifications not turned off", e); }
  }

  async function load() {
    if (!configured) return { configured: false, user: null, profile: null };
    let user = null;
    try {
      await connect();
      await recheck();
      user = toUser(auth.currentUser);
      const profile = await loadProfile(user);
      // Record a visit once per browser session (helps you see who is active)
      if (user && profile) {
        try {
          if (!sessionStorage.getItem("fn_seen")) {
            sessionStorage.setItem("fn_seen", "1");
            FS.updateDoc(profileRef(user.id), { last_seen: FS.serverTimestamp() }).catch(() => {});
          }
        } catch {}
      }
      return { configured: true, user, profile };
    } catch (e) {
      console.warn("Accounts unavailable", e);
      return { configured: true, user, profile: null, error: e };
    }
  }

  /* ---------- Signals ----------
     signals/public  { items: [...] }     what everyone sees
     signals/pro     { items: { id: … } } entry, stop, target and members' note. Every logged-in member may read it
     Ended signals leave the website at once and are erased for good after KEEP_DAYS. */
  const KEEP_DAYS = 7;
  const sigRef = (which) => FS.doc(db, "signals", which);
  const SECRET = ["entry", "stop", "target", "details"];

  /* Signals say Buy or Sell. Those posted before 28 December 2026 were saved as Bullish or Bearish */
  const SIDES = { Bullish: "Buy", Bearish: "Sell" };
  const whole = (s, pro) => ({ ...s, ...(pro[s.id] || {}), direction: SIDES[s.direction] || s.direction });

  async function readSignals(user) {
    const snap = await FS.getDoc(sigRef("public"));
    if (!snap.exists()) return null;                // nothing has ever been posted
    let pro = {};
    if (user) {
      const p = await FS.getDoc(sigRef("pro")).catch((e) => console.warn("Levels unavailable", e));
      pro = (p && p.exists() && p.data().items) || {};
    }
    return (snap.data().items || []).map((s) => whole(s, pro));
  }
  /* change(items) gets every signal in full and returns the new list. Both records are saved together. */
  function changeSignals(change) {
    return FS.runTransaction(db, async (tx) => {
      const a = await tx.get(sigRef("public")), b = await tx.get(sigRef("pro"));
      const pro = (b.exists() && b.data().items) || {};
      const full = ((a.exists() && a.data().items) || []).map((s) => whole(s, pro));
      const next = change(full).filter((s) => s.ends > Date.now() - KEEP_DAYS * 86400000);
      const secrets = {};
      const open = next.map((s) => {
        if (s.access !== "premium") return s;
        const pub = { ...s }; secrets[s.id] = {};
        SECRET.forEach((k) => { secrets[s.id][k] = s[k] || ""; delete pub[k]; });
        return pub;
      });
      tx.set(sigRef("public"), { items: open });
      tx.set(sigRef("pro"), { items: secrets });
    });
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
  let forEveryone = null;
  async function askGold(token) {
    const res = await fetch("/api/gold-alerts", token ? { headers: { authorization: `Bearer ${token}` } } : {});
    if (!res.ok) throw new Error(`The alerts answered ${res.status}`);
    return res.json();
  }

  window.FNAuth = {
    ready, isPro, isTrial, fmtDate, modules: MODULES, esc,
    get user() { return auth ? toUser(auth.currentUser) : null; },
    async getToken() { await ready; return auth && toUser(auth.currentUser) ? auth.currentUser.getIdToken() : null; },
    /* Opens Google's account chooser. Call it straight from a click, or the browser blocks the window. */
    async signIn() {
      if (!auth) throw new Error("network");
      const google = new AU.GoogleAuthProvider();
      google.setCustomParameters({ prompt: "select_account" });
      return toUser((await AU.signInWithPopup(auth, google)).user);
    },
    /* Email and password. The member is logged in only after tapping the link in the email. */
    async signUpEmail(name, email, password) {
      if (!auth) throw new Error("network");
      const { user } = await AU.createUserWithEmailAndPassword(auth, email, password);
      await AU.updateProfile(user, { displayName: name }).catch((e) => console.warn("Name not saved", e));
      await sendConfirm().catch((e) => console.warn("Confirmation email not sent", e));
    },
    async logInEmail(email, password) {
      if (!auth) throw new Error("network");
      return toUser((await AU.signInWithEmailAndPassword(auth, email, password)).user);
    },
    /* The address still waiting to be confirmed, or null */
    get pendingEmail() { return auth && isPending(auth.currentUser) ? auth.currentUser.email : null; },
    sendConfirmation: sendConfirm,
    async checkConfirmed() { await recheck(); return toUser(auth.currentUser); },
    cancelPending() { return AU.signOut(auth); },
    async resetPassword(email) {
      if (!auth) throw new Error("network");
      await sendLink({ action: "password", email }, () => AU.sendPasswordResetEmail(auth, email, { url: `${location.origin}/account.html` }));
    },
    async signOut() {
      try { sessionStorage.removeItem("fn_seen"); } catch {}
      await Promise.race([stopPush(), new Promise((r) => setTimeout(r, 6000))]);
      if (auth) await AU.signOut(auth);
      location.href = "index.html";
    },
    async refresh() { return auth ? loadProfile(toUser(auth.currentUser)) : null; },
    saveProfile(changes) { return FS.updateDoc(profileRef(auth.currentUser.uid), changes); },
    addModules(ids) { return FS.updateDoc(profileRef(auth.currentUser.uid), { modules: FS.arrayUnion(...ids) }); },
    removeModule(id) { return FS.updateDoc(profileRef(auth.currentUser.uid), { modules: FS.arrayRemove(id) }); },
    /* Every signal still on record, newest first, or null if none was ever posted. Check s.ends for live ones. */
    async getSignals() {
      const state = await ready;
      return db ? readSignals(state.user) : null;
    },
    /* Live gold alerts, for Nerd Pro members and the admin. Calls onData({ items, seen, quiet }) now and after
       every change, or onError if this person may not read them. Returns a function that stops it.
       The first read is a plain one, so the page never waits for the live connection, which some phones
       and networks hold up. Whenever live updates are silent, it asks again every 30 seconds instead. */
    async watchGold(onData, onError) {
      await ready;
      const SILENT = 6 * 60000;   // MetaTrader reports every 5 minutes
      let stopped = false, liveAt = 0, newest = -1, unsub = null;
      const give = (snap) => {
        const d = { items: [], seen: 0, quiet: 0, ...snap.data() };
        if (stopped || d.seen < newest) return;   // a slow answer must not replace a newer one
        newest = d.seen; onData(d);
      };
      const stop = () => { stopped = true; clearInterval(timer); document.removeEventListener("visibilitychange", back); if (unsub) unsub(); };
      const fail = (e) => {
        if (stopped) return;
        liveAt = 0;
        if (e.code === "permission-denied") { stop(); onError(e); } else console.warn("Gold alerts not reached, trying again", e);
      };
      const read = () => FS.getDoc(sigRef("gold")).then(give).catch(fail);
      const back = () => { if (!document.hidden) read(); };   // phones pause pages in the background
      const timer = setInterval(() => { if (!document.hidden && Date.now() - liveAt > SILENT) read(); }, 30000);
      document.addEventListener("visibilitychange", back);
      read();
      import(SDK + "firebase-firestore.js").then((live) => {   // the full database code, needed only for live updates
        if (stopped) return;
        const ldb = live.getFirestore(app);
        if (cfg.emulators) live.connectFirestoreEmulator(ldb, "127.0.0.1", cfg.emulators.firestore);
        unsub = live.onSnapshot(live.doc(ldb, "signals", "gold"), (snap) => {
          if (snap.metadata.fromCache) return;    // not from the server: no news
          liveAt = Date.now(); give(snap);
        }, fail);
      }).catch(fail);
      return stop;
    },
    /* The same for free members, from our server, while the admin sends alerts to everyone. Asks once a minute.
       onEnd: alerts aren't for everyone any more */
    watchFreeGold(onData, onEnd) {
      let stopped = false;
      const stop = () => { stopped = true; clearInterval(timer); document.removeEventListener("visibilitychange", read); };
      async function read() {
        if (document.hidden) return;
        try {
          const d = await askGold(await window.FNAuth.getToken());
          if (stopped) return;
          if (d.items) onData(d); else if (!d.everyone) { stop(); onEnd(); }
        } catch (e) { console.warn("Gold alerts not reached, trying again", e); }
      }
      const timer = setInterval(read, 60000);
      document.addEventListener("visibilitychange", read);
      read();
      return stop;
    },
    /* Do free members get the alerts too? false if we can't tell */
    alertsForEveryone: () => (forEveryone ??= askGold().then((d) => d.everyone === true).catch(() => false)),
    /* Admin only (the database rules refuse everyone else) */
    async listMembers() {
      const res = await FS.getDocs(FS.query(FS.collection(db, "profiles"), FS.orderBy("created_at", "desc")));
      return res.docs.map((d) => { const p = toProfile(d); return { ...p, modules_done: p.modules.length }; });
    },
    async listPayments() {
      const res = await FS.getDocs(FS.query(FS.collection(db, "payments"), FS.orderBy("created_at", "desc"), FS.limit(200)));
      return res.docs.map((d) => ({ ...d.data(), id: d.id, created_at: iso(d.data().created_at) }));
    },
    saveSignal(sig) { return changeSignals((all) => [sig, ...all.filter((s) => s.id !== sig.id)].sort((a, b) => b.posted - a.posted)); },
    deleteSignal(id) { return changeSignals((all) => all.filter((s) => s.id !== id)); },
    /* Erases signals that ended long ago */
    tidySignals() { return changeSignals((all) => all); },
    KEEP_DAYS,
    /* days = 7, 30, 90… (null = no end date). Extends from the current end date if still Pro, otherwise from now. */
    setPlan(id, plan, days) {
      return FS.runTransaction(db, async (tx) => {
        const cur = (await tx.get(profileRef(id))).data();
        const end = cur.plan === "pro" && cur.pro_until ? cur.pro_until.toMillis() : 0;
        const until = plan === "pro" && days ? FS.Timestamp.fromMillis(Math.max(end, Date.now()) + days * 86400000) : null;
        tx.update(profileRef(id), { plan, pro_until: until });
      });
    }
  };

  /* ---------- Top bar: Log in and Sign up / My profile ---------- */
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
      html = `<a href="account.html" class="acct-btn acct-btn--user${pro ? " is-pro" : ""}" title="My profile">
        <span class="acct-av">${esc(initials(state.profile, state.user))}</span>
        <span class="acct-plan">${isTrial(state.profile) ? "TRIAL" : pro ? "PRO" : "FREE"}</span></a>`;
      mobile = `<a href="account.html" class="acct-link">My profile${isTrial(state.profile) ? " · Free trial" : pro ? " · Nerd Pro" : ""}</a>` +
        (admin ? `<a href="admin.html" class="acct-link">Admin</a>` : "");
    } else {
      html = `<a href="account.html" class="btn btn--sm btn--ghost acct-btn acct-btn--in">Log in</a>
        <a href="account.html?new=1" class="btn btn--sm btn--join acct-btn">Sign up</a>`;
      mobile = `<a href="account.html" class="acct-link">Log in or sign up</a>`;
    }
    right.closest(".nav").classList.toggle("nav--guest", !state.user);
    const before = $(".btn--primary", right) || toggle;   // login sits left of the HFM button
    if (before) before.insertAdjacentHTML("beforebegin", html); else right.insertAdjacentHTML("beforeend", html);
    if (links) {
      const cta = $(".nav__cta-mobile", links);
      if (cta) cta.insertAdjacentHTML("beforebegin", mobile); else links.insertAdjacentHTML("beforeend", mobile);
    }
  }

  /* ---------- Home page: Nerd Pro members skip the payment prompt ---------- */
  function paintPro(state) {
    if (state.user && $("#trialOffer")) $("#trialOffer").hidden = true;
    if (!isPro(state.profile)) return;
    const p = state.profile;
    if (isTrial(p)) {      // they can still buy, so the buttons keep opening the payment pop-up
      if ($("#proCta")) $("#proCta").textContent = `Keep Nerd Pro after ${fmtDate(p.pro_until)}`;
      return;
    }
    const tg = (window.FN && window.FN.signals && window.FN.signals.telegram) || "https://t.me/forexnerdsbynotoriety";
    const msg = `Hi Notoriety 👋\nI'm a Nerd Pro member (${state.user.email}). Please send me this week's signals. Thank you!`;
    const tgUrl = `${tg}?text=${encodeURIComponent(msg)}`;

    // Any "Get Nerd Pro" button goes straight to Telegram (runs before the payment pop-up)
    document.addEventListener("click", (e) => {
      const t = e.target.closest("[data-access]");
      if (!t) return;
      e.preventDefault(); e.stopImmediatePropagation();
      window.open(tgUrl, "_blank", "noopener");
    }, true);

    const until = p.pro_until ? `until ${fmtDate(p.pro_until)}` : "";
    const paint = () => {
      $$("[data-access]").forEach((b) => {
        if (b.dataset.proLabel) return;
        b.dataset.proLabel = "1";
        if (b.id === "proCta") b.textContent = `You're Nerd Pro ✓ ${until}`.trim();
      });
    };
    paint();
  }

  /* Told once, on the page where the trial started */
  function paintTrial(state) {
    if (!trialStarted || !isTrial(state.profile)) return;
    document.body.insertAdjacentHTML("beforeend", `<div class="trialbar" role="status">
      <p><strong>Your free Nerd Pro trial has started.</strong> You have every Nerd Pro feature until ${esc(fmtDate(state.profile.pro_until))}. Nothing to pay.</p>
      <a class="btn btn--sm btn--gold" href="alerts.html">Choose my alerts</a>
      <button type="button" class="trialbar__x" aria-label="Close">×</button></div>`);
    $(".trialbar__x").addEventListener("click", () => $(".trialbar").remove());
  }

  /* Visitors see the login buttons at once, without waiting for Firebase. Someone who was logged in
     on this browser last time doesn't, so the buttons don't flash up before their profile does. */
  const SEEN = "fn_member";
  let member = false; try { member = localStorage.getItem(SEEN) === "1"; } catch {}
  if (!member) paintNav({ user: null, profile: null });

  ready.then((state) => {
    try { if (state.user) localStorage.setItem(SEEN, "1"); else if (!state.error) localStorage.removeItem(SEEN); } catch {}
    window.FNAuth.state = state;
    if (member || state.user) paintNav(state);
    paintPro(state);
    paintTrial(state);
    document.dispatchEvent(new CustomEvent("fn:auth", { detail: state }));
  });
})();
