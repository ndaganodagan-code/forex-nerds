/* Forex Nerds — account page: sign-up, log in and dashboard */
(function () {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const A = window.FNAuth;
  const esc = A.esc;
  const C = window.FN || {};
  const views = ["vLoading", "vOff", "vAuth", "vConfirm", "vDash"];
  let state = null;

  function show(id) { views.forEach((v) => ($("#" + v).hidden = v !== id)); window.scrollTo(0, 0); }
  function toast(t) { const el = $("#toast"); el.textContent = t; el.classList.add("is-on"); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove("is-on"), 2600); }
  function friendly(err) {
    const c = String((err && err.code) || (err && err.message) || "");
    if (/popup-closed|cancelled-popup|user-cancelled/.test(c)) return "Sign-in was closed before it finished. Tap the button to try again.";
    if (/popup-blocked|operation-not-supported|web-storage/.test(c)) return "Your browser blocked the Google window. Allow pop-ups, or open this page in Chrome or Safari.";
    if (/network|unavailable/.test(c)) return "Couldn't connect. Check your internet, then refresh the page.";
    if (/too-many-requests/.test(c)) return "Too many attempts. Please wait a few minutes and try again.";
    if (/user-disabled/.test(c)) return "This account has been turned off. Please contact us on Telegram.";
    if (/email-already-in-use/.test(c)) return "That email already has a membership. Log in instead, or continue with Google if you joined that way.";
    if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return "That email and password don't match. Try again, tap \"Forgot your password?\", or continue with Google if you joined that way.";
    if (/invalid-email|missing-email/.test(c)) return "That email address doesn't look right. Please check it.";
    if (/weak-password|password-does-not-meet/.test(c)) return "Please choose a stronger password, with at least 8 characters.";
    return `Signing in didn't work. Please try again.${err && err.code ? ` (${err.code})` : ""}`;
  }

  /* ---------- Mobile menu ---------- */
  const toggle = $("#navToggle"), links = $("#navLinks");
  toggle.addEventListener("click", () => { const o = links.classList.toggle("is-open"); toggle.setAttribute("aria-expanded", o); });
  const closeNav = () => { links.classList.remove("is-open"); toggle.setAttribute("aria-expanded", "false"); toggle.setAttribute("aria-label", "Open menu"); };
  toggle.addEventListener("click", () => toggle.setAttribute("aria-label", links.classList.contains("is-open") ? "Close menu" : "Open menu"));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && links.classList.contains("is-open")) { closeNav(); toggle.focus(); } });
  document.addEventListener("click", (e) => { if (links.classList.contains("is-open") && !links.contains(e.target) && !toggle.contains(e.target)) closeNav(); });
  window.matchMedia("(min-width: 1200px)").addEventListener("change", (e) => { if (e.matches) closeNav(); });
  links.querySelectorAll("a").forEach((a) => a.addEventListener("click", closeNav));
  /* ---------- Storage (safe) ---------- */
  const KEY = "fn_academy_done";
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} }
  };
  let done = new Set(store.get());

  /* The broker link on the login card follows content.js */
  if (C.links && C.links.openAccount) $("#hfmLink").href = C.links.openAccount;

  /* ---------- Continue with Google ---------- */
  const gBtn = $("#googleBtn"), gMsg = $("#authMsg");
  const say = (el, text, ok) => { el.textContent = text; el.classList.toggle("is-ok", !!ok); };
  $("#inApp").hidden = !/FBAN|FBAV|Instagram|Telegram|TikTok|musical_ly|WhatsApp|; wv\)/i.test(navigator.userAgent);
  gBtn.addEventListener("click", async () => {
    gBtn.disabled = true; say(gMsg, "");
    try { await A.signIn(); toast("You're logged in ✓"); await openDashboard(); }
    catch (e) { console.warn("Sign-in failed", e); show("vAuth"); say(gMsg, friendly(e)); }
    finally { gBtn.disabled = false; }
  });

  /* ---------- Email and password ---------- */
  const query = new URLSearchParams(location.search);
  const form = $("#fAuth"), emailBtn = $("#emailBtn"), pw = form.password;
  let joining = false;
  function setMode(join) {   // the same form signs up (join) or logs in
    joining = join;
    $("#authTitle").textContent = emailBtn.textContent = join ? "Sign up free" : "Log in";
    $("#authLead").textContent = join ? "Join free and get every Nerd Pro feature for 5 trading days. No payment needed." : "Welcome back. Save your Academy progress and manage Nerd Pro.";
    $("#nameField").hidden = !join; $("#forgotBtn").hidden = join;
    pw.autocomplete = join ? "new-password" : "current-password";
    pw.placeholder = join ? "At least 8 characters" : "";
    $("#switchText").textContent = join ? "Already a member?" : "New here?";
    $("#switchBtn").textContent = join ? "Log in" : "Sign up free";
    say(gMsg, "");
  }
  setMode(query.has("new"));   // came from a "Sign up" button
  $("#switchBtn").addEventListener("click", () => setMode(!joining));
  $("#pwEye").addEventListener("click", (e) => {
    const hide = pw.type === "text";
    pw.type = hide ? "password" : "text"; e.target.textContent = hide ? "Show" : "Hide";
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = form.full_name.value.trim(), email = form.email.value.trim(), password = pw.value;
    const wrong = (text, field) => { say(gMsg, text); field.focus(); };
    if (joining && !name) return wrong("Please enter your name.", form.full_name);
    if (!/^\S+@\S+\.\S+$/.test(email)) return wrong("Please enter your email address.", form.email);
    if (!password) return wrong("Please enter your password.", pw);
    if (joining && password.length < 8) return wrong("Please choose a password with at least 8 characters.", pw);
    emailBtn.disabled = true; say(gMsg, "");
    try {
      if (joining) await A.signUpEmail(name, email, password); else await A.logInEmail(email, password);
      pw.value = "";
      if (A.pendingEmail) showConfirm(); else { toast("You're logged in ✓"); await openDashboard(); }
    } catch (err) { console.warn("Email sign-in failed", err); show("vAuth"); say(gMsg, friendly(err)); }
    finally { emailBtn.disabled = false; }
  });

  $("#forgotBtn").addEventListener("click", async (e) => {
    const email = form.email.value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) { say(gMsg, "Type your email above first, then tap \"Forgot your password?\" again."); return form.email.focus(); }
    e.target.disabled = true;
    try { await A.resetPassword(email); say(gMsg, `If ${email} has a membership, a link to choose a new password is on its way. Check your spam folder too.`, true); }
    catch (err) { say(gMsg, friendly(err)); }
    finally { e.target.disabled = false; }
  });

  /* ---------- Waiting for the email to be confirmed ---------- */
  const cMsg = $("#cMsg");
  function showConfirm() { $("#cEmail").textContent = A.pendingEmail; say(cMsg, ""); show("vConfirm"); }
  async function checkConfirm(tapped) {
    if (!(await A.checkConfirmed())) { if (tapped) say(cMsg, "Not confirmed yet. Tap the link in the email first, then try again."); return; }
    if ($("#vConfirm").hidden) return;   // already on its way in
    toast("Email confirmed ✓");
    await openDashboard().catch(() => { show("vAuth"); say(gMsg, "Couldn't connect. Check your internet, then refresh the page."); });
  }
  $("#cDone").addEventListener("click", async (e) => { e.target.disabled = true; await checkConfirm(true); e.target.disabled = false; });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !$("#vConfirm").hidden) checkConfirm(false); });   // back from the email app
  $("#cAgain").addEventListener("click", async (e) => {
    e.target.disabled = true;
    try { await A.sendConfirmation(); say(cMsg, "Sent again ✓ It can take a minute or two.", true); }
    catch (err) { say(cMsg, friendly(err)); }
    setTimeout(() => { e.target.disabled = false; }, 30000);
  });
  $("#cOther").addEventListener("click", async () => { await A.cancelPending(); setMode(true); show("vAuth"); });

  /* ---------- Dashboard ---------- */
  async function openDashboard() {
    show("vLoading");
    const user = A.user;
    if (!user) return show("vAuth");
    const profile = await A.refresh();
    state = { user, profile: profile || { full_name: user.name, plan: "free", modules: [] } };
    // They were buying something on the home page: take them back to it
    let next = null;
    try { next = sessionStorage.getItem("fn_pay_next"); sessionStorage.removeItem("fn_pay_next"); } catch {}
    if (next) return void location.replace("index.html?pay=1");
    // They came from a signal email, the alerts page or the chart analysis: take them back there
    const back = { setups: "index.html#setups", alerts: "alerts.html", gold: "alerts.html", robot: "robot.html", analyse: "index.html?analyse=1" }[new URLSearchParams(location.search).get("next")];
    if (back) return void location.replace(back);
    paintDashboard();
    show("vDash");
    syncProgress();
    window.FNNotify?.check();
  }

  let freeAlerts = false;      // free members get the alerts too, so they aren't something Nerd Pro adds
  const proList = () => [!freeAlerts && "Live alerts on gold, with your choice of strategies", "Full CRT on Gold module in the Academy"]
    .filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join("");
  A.alertsForEveryone().then((yes) => { freeAlerts = yes; if (yes && $("#planList").children.length) $("#planList").innerHTML = proList(); });
  function paintDashboard() {
    const { user, profile } = state;
    const first = (profile.full_name || "").trim().split(/\s+/)[0];
    $("#dName").textContent = first || "trader";
    $("#dEmail").textContent = user.email;
    $("#dAdmin").hidden = !profile.is_admin;
    $("#memberSince").textContent = profile.created_at ? "Member since " + A.fmtDate(profile.created_at) : "";
    const pf = $("#fProfile"); pf.full_name.value = profile.full_name || ""; pf.country.value = profile.country || "";

    const pro = A.isPro(profile);
    const expired = profile.plan === "pro" && !pro;
    const card = $("#planCard");
    card.classList.toggle("is-pro", pro);
    const tg = (C.signals && C.signals.telegram) || "https://t.me/forexnerdsbynotoriety";
    const price = `$${Number(C.nerdPro.usd)} ${C.nerdPro.per}`;
    const btn = $("#planBtn");

    const onTrial = A.isTrial(profile), trialOver = expired && profile.trial_until === profile.pro_until;
    if ($("#planMore")) $("#planMore").remove();

    if (onTrial) {
      $("#planPill").textContent = "Free trial"; $("#planPill").className = "pill pill--gold";
      $("#planTitle").textContent = "You're trying Nerd Pro";
      $("#planText").textContent = `Free until ${A.fmtDate(profile.pro_until)}. That is 5 trading days: weekends don't count. Nothing is charged when it ends. You have:`;
      $("#planList").innerHTML = proList();
      btn.href = "index.html?pay=1"; btn.removeAttribute("target");
      btn.className = "btn btn--gold btn--block"; btn.textContent = `Keep Nerd Pro · ${price}`;
    } else if (pro) {
      const days = profile.pro_until ? Math.max(0, Math.ceil((new Date(profile.pro_until) - new Date()) / 86400000)) : null;
      $("#planPill").textContent = "⭐ Nerd Pro"; $("#planPill").className = "pill pill--gold";
      $("#planTitle").textContent = "You're Nerd Pro";
      $("#planText").textContent = profile.pro_until ? `Active until ${A.fmtDate(profile.pro_until)} · ${days} day${days === 1 ? "" : "s"} left` : "Active — no end date";
      $("#planList").innerHTML = proList();
      const m = `Hi Notoriety 👋\nI'm a Nerd Pro member (${user.email}). Please send me this week's signals. Thank you!`;
      btn.href = `${tg}?text=${encodeURIComponent(m)}`; btn.target = "_blank"; btn.rel = "noopener";
      btn.className = "btn btn--gold btn--block"; btn.textContent = "Get my signals on Telegram";
      if (profile.pro_until) btn.insertAdjacentHTML("afterend", '<a class="btn btn--ghost btn--block" id="planMore" href="index.html?pay=1">Add more time</a>');
    } else {
      $("#planPill").textContent = trialOver ? "Free trial ended" : expired ? "Nerd Pro ended" : "Free member";
      $("#planPill").className = expired && !trialOver ? "pill pill--red" : "pill";
      $("#planTitle").textContent = trialOver ? "Your free trial has ended" : expired ? "Your Nerd Pro has ended" : "Free plan";
      $("#planText").textContent = expired && !trialOver ? `It ended on ${A.fmtDate(profile.pro_until)}. You still get every signal. Renew for:` : `Upgrade to Nerd Pro for ${price} and unlock:`;
      $("#planList").innerHTML = proList();
      btn.href = "index.html?pay=1"; btn.removeAttribute("target");
      btn.className = "btn btn--gold btn--block"; btn.textContent = expired && !trialOver ? "Renew Nerd Pro" : "Get Nerd Pro";
    }
  }

  /* ---------- Academy progress (merges anything saved in this browser) ---------- */
  async function syncProgress() {
    const KEY = "fn_academy_done";
    let local = []; try { local = JSON.parse(localStorage.getItem(KEY) || "[]"); } catch {}
    const remote = state.profile.modules;
    const valid = new Set(A.modules.map((m) => m.id));
    const missing = local.filter((id) => valid.has(id) && !remote.includes(id));
    if (missing.length) {
      try { await A.addModules(missing); } catch (e) { console.warn("Progress not saved", e); }
    }
    const done = new Set([...remote, ...missing]);
    try { localStorage.setItem(KEY, JSON.stringify([...done])); } catch {}
    paintProgress(done);
  }

  function paintProgress(done) {
    const mods = A.modules, n = mods.filter((m) => done.has(m.id)).length;
    const pct = Math.round((n / mods.length) * 100);
    $("#progPct").textContent = pct + "%";
    $("#progRing").style.setProperty("--p", pct);
    $("#progText").textContent = n === mods.length ? "Course complete — well done! 🎉" : `${n} of ${mods.length} modules complete`;
    const pro = A.isPro(state.profile);
    $("#modList").innerHTML = mods.map((m, i) => {
      const isDone = done.has(m.id), locked = m.pro && !pro;
      return `<li class="${isDone ? "is-done" : ""}${locked ? " is-locked" : ""}">
        <a href="academy.html#${m.id}"><span class="mods__tick">${isDone ? "✓" : locked ? "🔒" : String(i + 1).padStart(2, "0")}</span>
        <span class="mods__t">${esc(m.title)}</span>${m.pro ? '<span class="mods__pro">PRO</span>' : ""}</a></li>`;
    }).join("");
    const next = mods.find((m) => !done.has(m.id) && !(m.pro && !pro));
    const c = $("#continueBtn");
    c.href = next ? "academy.html#" + next.id : "academy.html";
    c.textContent = next ? `Continue: ${next.title} →` : "Review the Academy →";
  }

  /* ---------- Profile ---------- */
  $("#fProfile").addEventListener("submit", async (e) => {
    e.preventDefault(); const f = e.target;
    const full_name = f.full_name.value.trim().slice(0, 80), country = f.country.value.trim().slice(0, 60);
    try { await A.saveProfile({ full_name, country }); }
    catch { return toast("Couldn't save — please try again."); }
    state.profile.full_name = full_name; state.profile.country = country;
    paintDashboard(); toast("Saved ✓");
  });

  $("#dLogout").addEventListener("click", () => A.signOut());

  /* ---------- Start ---------- */
  A.ready.then((s) => {
    if (!s.configured) return show("vOff");
    const offline = () => { show("vAuth"); say(gMsg, "Couldn't connect. Check your internet, then refresh the page."); };
    if (s.error) return offline();
    if (s.user) return openDashboard().catch(offline);
    if (A.pendingEmail) return showConfirm();
    show("vAuth");
    if (query.has("confirmed")) say(gMsg, "Your email is confirmed ✓ Log in to continue.", true);
  });
})();
