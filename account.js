/* Forex Nerds — account page: log in, sign up, reset password, dashboard */
(function () {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const A = window.FNAuth;
  const esc = A.esc;
  const C = window.FN || {};
  const views = ["vLoading", "vOff", "vAuth", "vReset", "vCheck", "vDash"];
  let state = null, recovering = false;

  function show(id) { views.forEach((v) => ($("#" + v).hidden = v !== id)); window.scrollTo(0, 0); }
  function toast(t) { const el = $("#toast"); el.textContent = t; el.classList.add("is-on"); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove("is-on"), 2600); }
  function msg(form, text, ok) { const p = $(".form-msg", form); p.textContent = text || ""; p.classList.toggle("is-ok", !!ok); }
  function busy(form, on, label) {
    const b = $("button[type=submit]", form);
    if (on) { b.dataset.label = b.textContent; b.textContent = label || "Please wait…"; b.disabled = true; }
    else { b.textContent = b.dataset.label || b.textContent; b.disabled = false; }
  }
  const pageUrl = () => location.href.split("#")[0].split("?")[0];
  function friendly(err) {
    const m = String((err && err.message) || err || "");
    if (/invalid login credentials/i.test(m)) return "Wrong email or password. Please try again.";
    if (/email not confirmed/i.test(m)) return "Please confirm your email first — check your inbox (and spam folder) for our link.";
    if (/already registered|already exists/i.test(m)) return "There's already an account with this email. Try logging in instead.";
    if (/rate limit|too many/i.test(m)) return "Too many attempts. Please wait a few minutes and try again.";
    if (/password should be|at least/i.test(m)) return "Your password needs to be at least 8 characters.";
    if (/failed to fetch|network/i.test(m)) return "Couldn't connect. Check your internet and try again.";
    return m || "Something went wrong. Please try again.";
  }
  const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

  /* ---------- Mobile menu ---------- */
  const toggle = $("#navToggle"), links = $("#navLinks");
  toggle.addEventListener("click", () => { const o = links.classList.toggle("is-open"); toggle.setAttribute("aria-expanded", o); });
  const closeNav = () => { links.classList.remove("is-open"); toggle.setAttribute("aria-expanded", "false"); toggle.setAttribute("aria-label", "Open menu"); };
  toggle.addEventListener("click", () => toggle.setAttribute("aria-label", links.classList.contains("is-open") ? "Close menu" : "Open menu"));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && links.classList.contains("is-open")) { closeNav(); toggle.focus(); } });
  document.addEventListener("click", (e) => { if (links.classList.contains("is-open") && !links.contains(e.target) && !toggle.contains(e.target)) closeNav(); });
  window.matchMedia("(min-width: 861px)").addEventListener("change", (e) => { if (e.matches) closeNav(); });
  links.querySelectorAll("a").forEach((a) => a.addEventListener("click", closeNav));
  /* ---------- Storage (safe) ---------- */
  const KEY = "fn_academy_done";
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} }
  };
  let done = new Set(store.get());

  /* ---------- Show / hide password ---------- */
  $$(".pw__eye").forEach((b) => b.addEventListener("click", () => {
    const i = b.previousElementSibling; const showIt = i.type === "password";
    i.type = showIt ? "text" : "password"; b.textContent = showIt ? "Hide" : "Show";
  }));

  /* ---------- Log in / sign up / forgot switching ---------- */
  function authForm(which) {
    $("#fLogin").hidden = which !== "login";
    $("#fSignup").hidden = which !== "signup";
    $("#fForgot").hidden = which !== "forgot";
    $$(".mem-tabs .seg__btn").forEach((b) => b.classList.toggle("is-on", b.dataset.tab === which));
    $(".mem-tabs").hidden = which === "forgot";
    $("#authTitle").textContent = which === "signup" ? "Create your free account" : which === "forgot" ? "Reset your password" : "Welcome back";
    $("#authSub").textContent = which === "signup" ? "Save your Academy progress and get Nerd Pro access on your account." :
      which === "forgot" ? "" : "Log in to see your Academy progress and Nerd Pro status.";
    $$(".form-msg").forEach((p) => (p.textContent = ""));
  }
  $$(".mem-tabs .seg__btn").forEach((b) => b.addEventListener("click", () => authForm(b.dataset.tab)));
  $$("[data-show]").forEach((b) => b.addEventListener("click", () => authForm(b.dataset.show)));
  $$("[data-go-login]").forEach((b) => b.addEventListener("click", () => { show("vAuth"); authForm("login"); }));

  /* ---------- Log in ---------- */
  $("#fLogin").addEventListener("submit", async (e) => {
    e.preventDefault(); const f = e.target;
    const email = f.email.value.trim(), password = f.password.value;
    if (!emailOk(email) || !password) return msg(f, "Enter your email and password.");
    busy(f, true, "Logging in…"); msg(f, "");
    const { error } = await A.client.auth.signInWithPassword({ email, password });
    busy(f, false);
    if (error) return msg(f, friendly(error));
    toast("Welcome back!");
    openDashboard();
  });

  /* ---------- Sign up ---------- */
  $("#fSignup").addEventListener("submit", async (e) => {
    e.preventDefault(); const f = e.target;
    const full_name = f.full_name.value.trim(), email = f.email.value.trim(), password = f.password.value, country = f.country.value;
    if (!full_name) return msg(f, "Please enter your name.");
    if (!emailOk(email)) return msg(f, "Please enter a valid email address.");
    if (password.length < 8) return msg(f, "Your password needs to be at least 8 characters.");
    if (!f.terms.checked) return msg(f, "Please tick the box to continue.");
    busy(f, true, "Creating account…"); msg(f, "");
    const { data, error } = await A.client.auth.signUp({
      email, password, options: { data: { full_name, country }, emailRedirectTo: pageUrl() }
    });
    busy(f, false);
    if (error) return msg(f, friendly(error));
    if (data.session) { toast("Account created 🎉"); openDashboard(); }
    else {
      $("#checkText").textContent = `We've sent a confirmation link to ${email}. Open it to finish signing up — check your spam folder if you can't see it.`;
      show("vCheck");
    }
  });

  /* ---------- Forgot password ---------- */
  $("#fForgot").addEventListener("submit", async (e) => {
    e.preventDefault(); const f = e.target; const email = f.email.value.trim();
    if (!emailOk(email)) return msg(f, "Please enter a valid email address.");
    busy(f, true, "Sending…");
    const { error } = await A.client.auth.resetPasswordForEmail(email, { redirectTo: pageUrl() });
    busy(f, false);
    if (error) return msg(f, friendly(error));
    $("#checkText").textContent = `If there's an account for ${email}, we've sent a link to set a new password. Check your spam folder too.`;
    show("vCheck");
  });

  /* ---------- Set new password ---------- */
  $("#fReset").addEventListener("submit", async (e) => {
    e.preventDefault(); const f = e.target; const password = f.password.value;
    if (password.length < 8) return msg(f, "Your password needs to be at least 8 characters.");
    busy(f, true, "Saving…");
    const { error } = await A.client.auth.updateUser({ password });
    busy(f, false);
    if (error) return msg(f, friendly(error));
    recovering = false;
    history.replaceState(null, "", pageUrl());
    toast("Password updated ✓");
    openDashboard();
  });

  /* ---------- Dashboard ---------- */
  async function openDashboard() {
    show("vLoading");
    const { data } = await A.client.auth.getSession();
    const user = data.session && data.session.user;
    if (!user) { show("vAuth"); authForm("login"); return; }
    let profile = await A.refresh();
    if (!profile) { await new Promise((r) => setTimeout(r, 1200)); profile = await A.refresh(); }   // new accounts: profile is created a moment later
    state = { user, profile: profile || { full_name: "", plan: "free" } };
    paintDashboard();
    show("vDash");
    syncProgress();
  }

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
    const price = (C.nerdPro && C.nerdPro.price) || "UGX 10,000";
    const btn = $("#planBtn");

    if (pro) {
      const days = profile.pro_until ? Math.max(0, Math.ceil((new Date(profile.pro_until) - new Date()) / 86400000)) : null;
      $("#planPill").textContent = "⭐ Nerd Pro"; $("#planPill").className = "pill pill--gold";
      $("#planTitle").textContent = "You're Nerd Pro";
      $("#planText").textContent = profile.pro_until ? `Active until ${A.fmtDate(profile.pro_until)} · ${days} day${days === 1 ? "" : "s"} left` : "Active — no end date";
      $("#planList").innerHTML = ["2 premium setups every week", "Full CRT on Gold module in the Academy", "Setup updates when levels change"].map((x) => `<li>${esc(x)}</li>`).join("");
      const m = `Hi Notoriety 👋\nI'm a Nerd Pro member (${user.email}). Please send me this week's signals. Thank you!`;
      btn.href = `${tg}?text=${encodeURIComponent(m)}`; btn.target = "_blank"; btn.rel = "noopener";
      btn.className = "btn btn--gold btn--block"; btn.textContent = "Get my signals on Telegram";
    } else {
      $("#planPill").textContent = expired ? "Nerd Pro ended" : "Free member";
      $("#planPill").className = expired ? "pill pill--red" : "pill";
      $("#planTitle").textContent = expired ? "Your Nerd Pro has ended" : "Free plan";
      $("#planText").textContent = expired ? `It ended on ${A.fmtDate(profile.pro_until)}. Renew to keep getting premium setups.` : `Upgrade to Nerd Pro for ${price} and unlock:`;
      $("#planList").innerHTML = ["2 premium setups every week", "Full CRT on Gold module in the Academy", "Setup updates when levels change"].map((x) => `<li>${esc(x)}</li>`).join("");
      const m = `Hi Notoriety 👋\nI'd like to ${expired ? "renew" : "join"} Nerd Pro (${price}).\nMy account email: ${user.email}\n\n📎 My proof of payment is attached.`;
      btn.href = `${tg}?text=${encodeURIComponent(m)}`; btn.target = "_blank"; btn.rel = "noopener";
      btn.className = "btn btn--gold btn--block"; btn.textContent = expired ? "Renew Nerd Pro" : "Get Nerd Pro";
    }
  }

  /* ---------- Academy progress (merges anything saved in this browser) ---------- */
  async function syncProgress() {
    const KEY = "fn_academy_done";
    let local = []; try { local = JSON.parse(localStorage.getItem(KEY) || "[]"); } catch {}
    const { data, error } = await A.client.from("academy_progress").select("module_id").eq("user_id", state.user.id);
    const remote = error ? [] : data.map((r) => r.module_id);
    const valid = new Set(A.modules.map((m) => m.id));
    const missing = local.filter((id) => valid.has(id) && !remote.includes(id));
    if (missing.length) {
      await A.client.from("academy_progress").upsert(missing.map((module_id) => ({ user_id: state.user.id, module_id })), { onConflict: "user_id,module_id", ignoreDuplicates: true });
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
    const { error } = await A.client.from("profiles").update({ full_name, country }).eq("id", state.user.id);
    if (error) return toast("Couldn't save — please try again.");
    state.profile.full_name = full_name; state.profile.country = country;
    paintDashboard(); toast("Saved ✓");
  });

  $("#dLogout").addEventListener("click", () => A.signOut());

  /* ---------- Start ---------- */
  if (/type=recovery/.test(location.hash)) recovering = true;
  if (A.client) {
    A.client.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") { recovering = true; show("vReset"); }
    });
  }
  A.ready.then((s) => {
    if (!s.configured) return show("vOff");
    if (recovering) return show("vReset");
    if (s.user) return openDashboard();
    show("vAuth");
    authForm(/signup/.test(location.hash) ? "signup" : "login");
  });
})();
