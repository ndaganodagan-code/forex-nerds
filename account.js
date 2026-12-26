/* Forex Nerds — account page: Google sign-in and dashboard */
(function () {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const A = window.FNAuth;
  const esc = A.esc;
  const C = window.FN || {};
  const views = ["vLoading", "vOff", "vAuth", "vDash"];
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
    return `Google sign-in didn't work. Please try again.${err && err.code ? ` (${err.code})` : ""}`;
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
  $("#inApp").hidden = !/FBAN|FBAV|Instagram|Telegram|TikTok|musical_ly|WhatsApp|; wv\)/i.test(navigator.userAgent);
  gBtn.addEventListener("click", async () => {
    gBtn.disabled = true; gMsg.textContent = "";
    try { await A.signIn(); toast("You're logged in ✓"); await openDashboard(); }
    catch (e) { console.warn("Sign-in failed", e); show("vAuth"); gMsg.textContent = friendly(e); }
    finally { gBtn.disabled = false; }
  });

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
    if (next) return void location.replace(`index.html?pay=1&signal=${encodeURIComponent(next)}`);
    // They came from a signal email or the alerts page: take them back there
    const back = { setups: "index.html#setups", alerts: "alerts.html", gold: "alerts.html" }[new URLSearchParams(location.search).get("next")];
    if (back) return void location.replace(back);
    paintDashboard();
    show("vDash");
    syncProgress();
    loadGold();
  }

  function paintDashboard() {
    const { user, profile } = state;
    const first = (profile.full_name || "").trim().split(/\s+/)[0];
    $("#dName").textContent = first || "trader";
    $("#dEmail").textContent = user.email;
    $("#dAdmin").hidden = !profile.is_admin;
    $("#dGold").hidden = !(profile.is_admin || A.isPro(profile));
    $("#memberSince").textContent = profile.created_at ? "Member since " + A.fmtDate(profile.created_at) : "";
    const pf = $("#fProfile"); pf.full_name.value = profile.full_name || ""; pf.country.value = profile.country || "";

    const pro = A.isPro(profile);
    const expired = profile.plan === "pro" && !pro;
    const card = $("#planCard");
    card.classList.toggle("is-pro", pro);
    const tg = (C.signals && C.signals.telegram) || "https://t.me/forexnerdsbynotoriety";
    const price = `UGX ${Number(C.nerdPro.amount).toLocaleString("en-US")} ${C.nerdPro.per}`;
    const btn = $("#planBtn");

    if (pro) {
      const days = profile.pro_until ? Math.max(0, Math.ceil((new Date(profile.pro_until) - new Date()) / 86400000)) : null;
      $("#planPill").textContent = "⭐ Nerd Pro"; $("#planPill").className = "pill pill--gold";
      $("#planTitle").textContent = "You're Nerd Pro";
      $("#planText").textContent = profile.pro_until ? `Active until ${A.fmtDate(profile.pro_until)} · ${days} day${days === 1 ? "" : "s"} left` : "Active — no end date";
      $("#planList").innerHTML = ["All 3 signals every week, at no extra cost", "AI analysis of your own chart screenshots", "Live alerts on gold", "Full CRT on Gold module in the Academy", "Setup updates when levels change"].map((x) => `<li>${esc(x)}</li>`).join("");
      const m = `Hi Notoriety 👋\nI'm a Nerd Pro member (${user.email}). Please send me this week's signals. Thank you!`;
      btn.href = `${tg}?text=${encodeURIComponent(m)}`; btn.target = "_blank"; btn.rel = "noopener";
      btn.className = "btn btn--gold btn--block"; btn.textContent = "Get my signals on Telegram";
      if (profile.pro_until && !$("#planMore")) btn.insertAdjacentHTML("afterend", '<a class="btn btn--ghost btn--block" id="planMore" href="index.html?pay=1">Add more time</a>');
    } else {
      $("#planPill").textContent = expired ? "Nerd Pro ended" : "Free member";
      $("#planPill").className = expired ? "pill pill--red" : "pill";
      $("#planTitle").textContent = expired ? "Your Nerd Pro has ended" : "Free plan";
      $("#planText").textContent = expired ? `It ended on ${A.fmtDate(profile.pro_until)}. Renew to keep getting every signal.` : `Upgrade to Nerd Pro for ${price} and unlock:`;
      $("#planList").innerHTML = ["All 3 signals every week, at no extra cost", "AI analysis of your own chart screenshots", "Live alerts on gold", "Full CRT on Gold module in the Academy", "Setup updates when levels change"].map((x) => `<li>${esc(x)}</li>`).join("");
      btn.href = "index.html?pay=1"; btn.removeAttribute("target");
      btn.className = "btn btn--gold btn--block"; btn.textContent = expired ? "Renew Nerd Pro" : "Get Nerd Pro";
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

  /* ---------- Alerts by email ---------- */
  const goldForm = $("#fGold"), goldBoxes = () => $$("input", goldForm);
  async function askGold(changes) {
    const res = await fetch("/api/emails", {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await A.getToken()}` },
      body: JSON.stringify({ action: "gold-choice", ...changes })
    });
    if (!res.ok) throw new Error(`Gold emails: ${res.status}`);
    paintGold(await res.json());
  }
  function paintGold(c) {
    $("#goldCard").hidden = !!c.hidden;
    if (c.hidden) return;
    paintStrategies(c.list || []);
    goldBoxes().forEach((b) => (b.checked = c[b.name].includes(b.value)));
    goldForm.hidden = !!c.stopped; $("#goldStart").hidden = !c.stopped;
    $("#goldText").textContent = c.stopped === "all" ? "You stopped our emails, so you don't get alerts, signals or reminders."
      : c.stopped ? "You stopped alert emails."
      : (c.instruments.length && c.kinds.length && c.tfs.length) || c.strategies.length ? "We email you when one of these forms and the candle closes."
      : "You don't get any alert emails. Tick at least one instrument, one alert and one timeframe to get them.";
  }
  /* The named strategies, already ranked by the server. Empty until the admin opens them to members */
  function paintStrategies(list) {
    $("#goldStrats").hidden = !list.length;
    const pct = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 });
    $("#goldStratList").innerHTML = [...new Set(list.map((s) => s.group))].map((group) => `<fieldset><legend>${esc(group)}</legend><ol>` +
      list.filter((s) => s.group === group).map((s, i) => `<li><label class="check"><input type="checkbox" name="strategies" value="${esc(s.id)}"${s.live ? "" : " disabled"} />
        <span class="strat"><strong>${i + 1}. ${esc(s.name)}</strong><span>${esc(s.rule)}</span>
        <span class="muted small">Past test: +${pct(s.total)}% in total over ${pct(s.trades)} trades, about ${(s.total / s.trades).toFixed(2)}% a trade${s.wins ? `. Won ${s.wins}%, worst drop ${s.drop}%` : ""}</span>
        ${s.live ? "" : '<span class="muted small">Alerts not ready yet</span>'}</span></label></li>`).join("") + "</ol></fieldset>").join("");
  }
  async function loadGold() {
    if (!state.profile.is_admin && !A.isPro(state.profile)) return;
    try { await askGold(); if (location.hash === "#goldCard") $("#goldCard").scrollIntoView(); } catch (e) { console.warn("Gold email choices unavailable", e); }
  }
  async function saveGold(btn, changes) {
    btn.disabled = true;
    try { await askGold(changes); toast("Saved ✓"); }
    catch (e) { console.warn(e); toast("Couldn't save. Please try again."); }
    finally { btn.disabled = false; }
  }
  const ticked = (name) => goldBoxes().filter((b) => b.name === name && b.checked).map((b) => b.value);
  goldForm.addEventListener("submit", (e) => { e.preventDefault(); saveGold($("button", goldForm), { instruments: ticked("instruments"), kinds: ticked("kinds"), tfs: ticked("tfs"), strategies: ticked("strategies") }); });
  $("#goldStart").addEventListener("click", (e) => saveGold(e.currentTarget, { start: true }));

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
    const offline = () => { show("vAuth"); gMsg.textContent = "Couldn't connect. Check your internet, then refresh the page."; };
    if (s.error) return offline();
    if (s.user) return openDashboard().catch(offline);
    show("vAuth");
  });
})();
