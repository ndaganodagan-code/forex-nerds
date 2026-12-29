/* Forex Nerds — the alerts page (alerts.html): gold, and the named strategies on gold and forex. The alerts come from MetaTrader 5 through /api/gold-alerts. */
(function () {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const A = window.FNAuth, esc = A.esc;
  const OFFLINE_MS = 12 * 60000;   // the sender reports every 5 minutes
  const QUIET_S = 15 * 60;         // no price for this long: the gold market is closed
  const FRESH_MS = 3 * 60000;      // only an alert this recent makes a sound
  let data = null, tf = "", chosen = new Set(), seenIds = null, stop = null, sound = null;

  /* ---------- Mobile menu ---------- */
  const toggle = $("#navToggle"), links = $("#navLinks");
  function menu(open) {
    links.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", open);
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  }
  toggle.addEventListener("click", () => menu(!links.classList.contains("is-open")));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && links.classList.contains("is-open")) { menu(false); toggle.focus(); } });
  document.addEventListener("click", (e) => { if (!links.contains(e.target) && !toggle.contains(e.target)) menu(false); });
  links.addEventListener("click", (e) => { if (e.target.closest("a")) menu(false); });
  window.matchMedia("(min-width: 1200px)").addEventListener("change", () => menu(false));

  /* ---------- What the visitor sees ---------- */
  function show(id) { ["vLoading", "vGate", "vGold"].forEach((v) => ($("#" + v).hidden = v !== id)); }
  const GATES = {
    login: ["Log in to see alerts", "Live alerts are part of Nerd Pro. Members, log in the same way you joined. New here? Sign up free first, then get Nerd Pro.", "Log in or sign up", "account.html?next=alerts"],
    free: ["Alerts are for Nerd Pro", "Nerd Pro members see CRT, change of character, break of structure and liquidity sweeps on gold the moment a candle closes, on five timeframes.", "Get Nerd Pro", "index.html?pay=1"],
    error: ["Couldn't load the alerts", "Check your internet, then try again.", "Try again", "alerts.html"],
    off: ["Member accounts are coming soon", "Alerts will open here for Nerd Pro members.", "Back to the site", "index.html"]
  };
  const OPEN = "Live alerts on gold are free for every member. Log in the same way you joined. New here? Sign up free.";      // the login text while the admin sends alerts to everyone
  /* Free members can still turn on notifications for news, new signals and receipts */
  const freeBox = () => $("#vGate").after($("#push"));
  function gate(why) {
    if (stop) { stop(); stop = null; }
    const [title, text, label, href] = GATES[why];
    $("#gateTitle").textContent = title; $("#gateText").textContent = text;
    $("#gateBtn").textContent = label; $("#gateBtn").href = href;
    if (why === "free") freeBox();
    if (why === "login") A.alertsForEveryone().then((yes) => { if (yes) $("#gateText").textContent = OPEN; });
    show("vGate");
  }

  /* ---------- The alerts ---------- */
  const price = (n, digits = 2) => Number(n).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const clock = (t) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  function day(t) {
    const d = new Date(t).toDateString();
    if (d === new Date().toDateString()) return "Today";
    const y = new Date(); y.setDate(y.getDate() - 1);
    return d === y.toDateString() ? "Yesterday" : new Date(t).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  }
  const ENDS = { GAP: "within 20 candles", CRTENTRY: "within 8 hours", SCALP: "within an hour" };   // the same as in netlify/lib/strategies.mjs
  function words(a) {
    if (a.name) {    // a named strategy, on gold or a forex pair
      const p = (n) => price(n, !a.symbol ? 2 : a.symbol.endsWith("JPY") ? 3 : 5), pair = a.symbol ? `${a.symbol.slice(0, 3)}/${a.symbol.slice(3)} ` : "";
      return [`${esc(pair + a.name)}, ${a.dir > 0 ? "buy" : "sell"} setup`, `Entry ${p(a.entry)}, stop ${p(a.stop)}, ${a.kind === "TREND" ? "no fixed target. Ends when the Supertrend turns"
        : `target ${p(a.target)}${ENDS[a.kind] ? `. Ends if the entry isn't reached ${ENDS[a.kind]}` : ""}${a.close ? `. ${a.kind === "SCALP" ? "Close the trade" : "Day trade: close it"} by ${clock(a.close)}` : ""}`}`];
    }
    if (a.kind === "SWEEP") return [`Sweep of a ${a.dir > 0 ? "low" : "high"}`, `Reached ${price(a.sweep)}, then closed back ${a.dir > 0 ? "above" : "below"} ${price(a.level)}`];
    if (a.kind !== "CRT") return [`${esc(a.kind)} ${a.dir > 0 ? "up" : "down"}`, `Closed ${a.dir > 0 ? "above" : "below"} ${price(a.level)}`];
    return [`${a.dir > 0 ? "Bullish" : "Bearish"} CRT`,
      `Swept ${price(a.sweep)}, then closed back inside ${price(a.low)} to ${price(a.high)}. Middle ${price((a.low + a.high) / 2)}`];
  }
  function row(a, isNew) {
    const [what, more] = words(a);
    return `<li class="gold__row${isNew ? " is-new" : ""}"><time class="gold__time" datetime="${new Date(a.at).toISOString()}">${clock(a.at)}</time>
      <span class="gold__tf">${esc(a.tf)}</span><span class="gold__what ${a.dir > 0 ? "is-up" : "is-down"}">${what}</span><span class="gold__more">${more}</span></li>`;
  }

  function paintState() {
    const el = $("#goldState"), age = Date.now() - data.seen;
    const [cls, text] = !data.seen ? ["", "The watcher hasn't started yet"]
      : age > OFFLINE_MS ? ["is-off", `Watcher offline since ${age > 86400000 ? A.fmtDate(data.seen) + ", " : ""}${clock(data.seen)}. New alerts are paused`]
      : data.quiet > QUIET_S ? ["", "The gold market is closed. Alerts start again when it opens"]
      : ["is-live", "Watching gold now"];
    el.className = `gold__state ${cls}`;
    if (el.textContent !== text) el.textContent = text;
  }
  /* Strategy setups show only to members who ticked that strategy */
  const shown = () => data.items.filter((a) => !a.name || chosen.has(a.strategy));
  function paintList(fresh) {
    const items = shown().filter((a) => !tf || a.tf === tf);
    let last = "";
    $("#goldList").innerHTML = items.map((a) => {
      const d = day(a.at), head = d === last ? "" : `<li class="gold__day">${d}</li>`;
      last = d;
      return head + row(a, fresh.has(a.id));
    }).join("") || `<li class="gold__empty">No ${tf ? tf + " " : ""}alerts in the last 7 days. New ones appear here by themselves.</li>`;
  }

  function onData(d) {
    if (!allowed()) return gate("free");       // Nerd Pro ended while the page was open
    data = d;
    const fresh = new Set(seenIds ? d.items.filter((a) => !seenIds.has(a.id)).map((a) => a.id) : []);
    const changed = !seenIds || fresh.size > 0;
    seenIds = new Set(d.items.map((a) => a.id));
    paintState();
    if (changed) paintList(fresh);
    if (shown().some((a) => fresh.has(a.id) && Date.now() - a.at < FRESH_MS)) beep();
    show("vGold");
  }

  $("#goldTfs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tf]");
    if (!b) return;
    tf = b.dataset.tf;
    $$("[data-tf]").forEach((x) => { x.classList.toggle("is-on", x === b); x.setAttribute("aria-pressed", x === b); });
    paintList(new Set());
  });

  /* ---------- Choosing alerts: the named strategies in one box, and the chart patterns to be alerted about in the other ---------- */
  const FORMS = { "#fStrats": ["strategies"], "#fPatterns": ["instruments", "kinds", "tfs"] };
  const boxes = () => $$("#fStrats input, #fPatterns input");
  const ticked = (name) => boxes().filter((b) => b.name === name && b.checked).map((b) => b.value);
  const whole = (x) => Number(x).toLocaleString("en-US", { maximumFractionDigits: 0 });
  /* A loss or a drop of 100% or more means the account would have been empty */
  const made = (s) => `${s.total < 0 ? "Lost" : "Made"} ${s.total <= -100 ? "more than the whole account" : `${whole(Math.abs(s.total))}%`}`;
  const result = (s) => {
    const each = Math.abs(s.total / s.trades);
    return `${made(s)} in total, ${each < 0.01 ? "less than 0.01" : `about ${each.toFixed(2)}`}% a trade.${
      s.total <= -100 ? "" : s.drop >= 100 ? " Its worst drop was bigger than the whole account" : ` Worst drop ${whole(s.drop)}%`}`;
  };
  /* "About this strategy" holds everything except the name and the one line under it. It sits outside the label, so opening it doesn't tick the box */
  const about = (s, a) => `<details class="about"><summary aria-label="About ${esc(s.name)}">About this strategy</summary><div class="about__in">
    <p>${esc(a.how)}</p>
    <dl>${[["Market", a.market], ["Entry", a.entry], ["Stop", a.stop], ["Target", a.target], ["How often", a.often], ["How long a trade lasts", a.lasts]]
      .map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    <h4>Test on past prices</h4>
    <p>Since ${s.group.includes("March") ? "March" : "January"} 2024: won ${whole(s.wins)}% of ${whole(s.trades)} trades. ${result(s)}.</p>
    <ul class="about__years">${Object.entries(a.years).map(([y, r]) => `<li><span>${esc(y)}</span><strong class="${r <= -0.5 ? "is-loss" : ""}">${r <= -0.5 ? "−" : r >= 0.5 ? "+" : ""}${whole(Math.abs(r))}%</strong></li>`).join("")}</ul>
    <p class="muted small">With 1% of the starting account at risk on each trade, one trade at a time in each market, after spreads. ${a.years[2023] === undefined ? "Our forex prices start in March 2024." : "2023 is not part of the total."} Most losses in a row: ${whole(a.run)}.</p>
    ${a.know ? `<p><strong>Good to know:</strong> ${esc(a.know)}</p>` : ""}
    <p class="muted small">Past results don't promise future ones. Try it on a practice account first.</p></div></details>`;
  const strategy = (s, i) => `<li><label class="check"><input type="checkbox" name="strategies" value="${esc(s.id)}"${s.live ? "" : " disabled"} />
    <span class="strat"><strong>${i + 1}. ${esc(s.name)}</strong><span class="muted small">${esc(s.about.line)}.${s.total < 0 ? ' <span class="is-loss">Lost money in our test.</span>' : ""}</span>${s.live ? "" : '<span class="muted small">Alerts not ready yet</span>'}</span></label>${about(s, s.about)}</li>`;
  async function post(body) {
    const res = await fetch("/api/emails", {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await A.getToken()}` },
      body: JSON.stringify(body)
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out.error || `The alert settings answered ${res.status}`);
    return out;
  }
  const ask = async (changes) => paintPicker(await post({ action: "gold-choice", ...changes }), changes && Object.keys(changes));
  /* list: the strategies this person may see, already ranked by the server. Empty for members until the admin opens them.
     only: the lists just saved. The other box keeps its ticks, because they may not be saved yet */
  function paintPicker(c, only) {
    $("#pickPatterns").hidden = !!c.hidden;
    $("#pickStrats").hidden = !!c.hidden || !c.list.length;
    everyone = c.everyone;
    $("#goldFor").textContent = everyone ? "Members" : "Nerd Pro";
    paintMail(c.stopped);
    // push.js shows the notifications box, with what comes to the device
    document.dispatchEvent(new CustomEvent("fn:alerts", { detail: `${allowed() ? "the alerts you chose below, " : ""}new signals, news and ${isPro() ? "reminders" : "your receipts"}` }));
    if (c.hidden) return;
    chosen = new Set(c.strategies);
    if (!only) $("#pickList").innerHTML = [...new Set(c.list.map((s) => s.group))].map((group) =>
      `<fieldset><legend>${esc(group)}</legend><ol>${c.list.filter((s) => s.group === group).map(strategy).join("")}</ol></fieldset>`).join("");
    $("#tfD1").hidden = !c.list.length;      // only the strategies use daily candles
    $("#pickOnly").hidden = c.open; $("#pickHow").hidden = !c.open;
    boxes().forEach((b) => { if (!only || only.includes(b.name)) b.checked = c[b.name].includes(b.value); });
    /* The admin always has every strategy, so there is nothing to tick or save */
    $("#pickAll").hidden = !c.all; $("#pickExtra").textContent = c.extra?.length ? ` You also get notifications for ${c.extra.map((s) => s.name).join(", ")}, which members never see.` : ""; if (c.all) $("#pickHow").hidden = true;
    $("#fStrats .pick__save").hidden = !!c.all;
    if (c.all) boxes().forEach((b) => { if (b.name === "strategies") b.disabled = true; });
    const count = (n, all) => (n ? `You chose ${n} of ${all}` : "None chosen yet");
    $("#stratCount").textContent = c.all ? "All of them are on for you" : count(chosen.size, c.list.length);
    $("#patternCount").textContent = count(c.instruments.length && c.tfs.length ? c.kinds.length : 0, $$('[name="kinds"]').length);
    if (data) paintList(new Set());
  }
  for (const [id, names] of Object.entries(FORMS)) {
    const form = $(id), btn = $("button", form), msg = $(".form-msg", form);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      btn.disabled = true; msg.textContent = ""; msg.classList.remove("is-ok");
      try { await ask(Object.fromEntries(names.map((n) => [n, ticked(n)]))); msg.textContent = "Saved ✓"; msg.classList.add("is-ok"); }
      catch (err) { console.warn(err); msg.textContent = "Couldn't save. Please try again."; }
      finally { btn.disabled = false; }
    });
  }
  let mailOn = true;
  /* stopped: "all" emails, "gold" for only the alerts, or "" */
  function paintMail(stopped) {
    const pro = isPro(), alerts = allowed();
    mailOn = alerts ? !stopped : stopped !== "all";
    $("#mailState").textContent = !mailOn && stopped === "gold" ? `Alert emails are off. ${pro ? "Signals, news and reminders still come" : "Signals and news still come"} by email.`
      : !mailOn ? `Off. ${pro ? "Alerts, signals, news and reminders come" : alerts ? "Alerts, signals and news come" : "Signals and news come"} only to devices where notifications are on. We still email your receipts and anything about your login.`
      : pro ? "On. The alerts you chose below, new signals, news and reminders also come by email."
      : alerts ? "On. The alerts you chose below, new signals and our news also come by email. On busy days, alerts and signals may come only as notifications." : "On. New signals and our news also come by email. On busy days, signals may come only as notifications.";
    $("#mailSwitch").textContent = mailOn ? "Turn off emails" : "Turn emails back on";
  }
  $("#mailSwitch").addEventListener("click", async (e) => {
    const btn = e.currentTarget, msg = $("#mailMsg");
    btn.disabled = true; msg.textContent = "";
    try { await ask({ emails: !mailOn }); }
    catch (err) { console.warn(err); msg.textContent = "Couldn't save. Please try again."; }
    finally { btn.disabled = false; }
  });

  /* ---------- The admin's settings ---------- */
  const adminMsg = (text, good) => { $("#adminMsg").textContent = text; $("#adminMsg").classList.toggle("is-ok", !!good); };
  const SURE = {
    gold: {
      pro: "Send every new H4 and H1 gold alert to all Nerd Pro members from now on, by email and notification? That is usually about 8 a day each, and up to 15 on a busy day. Members can choose fewer, or add M15.",
      all: "Send every new H4 and H1 gold alert to every member from now on, free ones too? They no longer need Nerd Pro for alerts. That is usually about 8 a day each, and up to 15 on a busy day. Emails have a daily limit, so some free members may get only the notification."
    },
    strategies: {
      pro: "Let all Nerd Pro members see the strategies and choose them? Some of them lost money on past prices, and none is proven.",
      all: "Let every member see the strategies and choose them, free ones too? Some of them lost money on past prices, and none is proven. Free members see them only while alerts also go to Everyone."
    }
  };
  async function startAdmin() {
    const state = await post({ action: "status" });
    if (!state.ready) return;
    const selects = { gold: $("#goldTo"), strategies: $("#stratTo") }, test = $("#goldTest");
    for (const [name, select] of Object.entries(selects)) {
      select.value = state[name];
      select.addEventListener("change", async () => {
        const to = select.value;
        if (SURE[name][to] && !confirm(SURE[name][to])) { select.value = state[name]; return; }
        select.disabled = true; adminMsg("");
        try { state[name] = (await post({ action: name, to }))[name]; adminMsg("Saved ✓", true); ask().catch(console.warn); }
        catch (e) { console.warn(e); adminMsg("Couldn't save. Please try again."); }
        finally { select.value = state[name]; select.disabled = false; }
      });
    }
    test.addEventListener("click", async () => {
      test.disabled = true; adminMsg("");
      try { adminMsg(`Test sent to ${(await post({ action: "gold-test" })).email} ✓`, true); }
      catch (e) { console.warn(e); adminMsg(e.message); }
      finally { test.disabled = false; }
    });
    $("#admin").hidden = false;
  }

  /* The link to robot.html, only for those who can download a robot */
  async function linkRobot() {
    const res = await fetch("/api/robot", { headers: { authorization: `Bearer ${await A.getToken()}` } });
    if (res.ok) $("#robotLink").hidden = !(await res.json()).can;
  }

  /* ---------- Sound: on unless turned off, and remembered. Browsers allow it only after a tap, so the first tap on the page starts it ---------- */
  const QUIET = "fn_sound_off";
  let loud = true; try { loud = localStorage.getItem(QUIET) !== "1"; } catch {}
  function wake() {
    if (!loud) return;
    sound ??= new (window.AudioContext || window.webkitAudioContext)();
    if (sound.state !== "running") sound.resume().catch(() => {});      // phones pause it in the background
  }
  for (const type of ["click", "keydown"]) document.addEventListener(type, wake, true);
  function beep() {
    if (!loud || sound?.state !== "running") return;      // a paused one would play every missed beep at once later
    [0, 0.18].forEach((wait, i) => {
      const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime + wait;
      o.frequency.value = i ? 1175 : 880;
      g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      o.connect(g).connect(sound.destination); o.start(t); o.stop(t + 0.36);
    });
  }
  function paintSound() {
    $("#goldSound").textContent = loud ? "Turn sound off" : "Turn sound on";
    $("#goldSound").setAttribute("aria-pressed", loud);
  }
  $("#goldSound").addEventListener("click", async () => {
    loud = !loud; paintSound();
    try { loud ? localStorage.removeItem(QUIET) : localStorage.setItem(QUIET, "1"); } catch {}
    if (!loud) return;
    wake();
    try { await sound.resume(); beep(); } catch (e) { console.warn(e); }
  });
  paintSound();

  /* ---------- Start ---------- */
  let profile = null;
  let everyone = false;   // the admin sends alerts to free members too
  const isPro = () => !!profile && (profile.is_admin || A.isPro(profile));
  const allowed = () => isPro() || (everyone && !!profile);
  let step = "login";   // named on the page if loading gets stuck, so we know where
  setTimeout(() => { if (!$("#vLoading").hidden) $("#slow").hidden = false; }, 6000);
  setTimeout(() => {      // never load forever. If the alerts still arrive later, they replace this
    if ($("#vLoading").hidden) return;
    gate("error");
    $("#gateText").textContent = `This is taking too long. Check your internet, then try again. (Stuck at: ${step})`;
  }, 20000);
  A.ready.then(async (s) => {
    if (!s.configured) return gate("off");
    if (s.error) return gate("error");
    if (!s.user) return gate("login");
    profile = s.profile;
    linkRobot().catch((e) => console.warn("Robot link unavailable", e));
    if (!isPro()) {
      step = "settings";
      await ask().catch((e) => console.warn("Notification settings unavailable", e));
      if (!everyone) return gate("free");
      stop = A.watchFreeGold(onData, () => { everyone = false; gate("free"); ask().catch(console.warn); });
      setInterval(() => { if (data && stop) paintState(); }, 30000);
      return;
    }
    step = "alerts";
    ask().catch((e) => console.warn("Alert choices unavailable", e));
    if (profile.is_admin) startAdmin().catch((e) => console.warn("Alert settings unavailable", e));
    stop = await A.watchGold(onData, (e) => { console.warn("Alerts unavailable", e); gate("error"); });
    setInterval(() => { if (data && stop) allowed() ? paintState() : gate("free"); }, 30000);
  }).catch((e) => { console.warn("Alerts unavailable", e); gate("error"); });
})();
