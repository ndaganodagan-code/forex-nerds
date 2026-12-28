/* Forex Nerds — admin page: members, Nerd Pro upgrades, Academy progress */
(function () {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const A = window.FNAuth, esc = A.esc;
  const TOTAL = A.modules.length;
  const DAY = 86400000;
  let members = [], payments = [], signals = [], filter = "all", query = "", editing = null, days = 30;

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
  function toast(t) { const el = $("#toast"); el.textContent = t; el.classList.add("is-on"); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove("is-on"), 2600); }
  function view(id) { ["vLoading", "vDenied", "vAdmin"].forEach((v) => ($("#" + v).hidden = v !== id)); }

  /* ---------- Status helpers ---------- */
  function status(m) {
    if (m.plan !== "pro") return "free";
    if (m.pro_until && new Date(m.pro_until) <= new Date()) return "ended";
    if (A.isTrial(m)) return "trial";
    if (m.pro_until && new Date(m.pro_until) - new Date() < 7 * DAY) return "soon";
    return "pro";
  }
  const isActivePro = (m) => ["pro", "soon", "trial"].includes(status(m));
  function ago(d) {
    if (!d) return "—";
    const s = (Date.now() - new Date(d)) / 1000;
    if (s < 3600) return Math.max(1, Math.round(s / 60)) + " min ago";
    if (s < 86400) return Math.round(s / 3600) + " h ago";
    if (s < 86400 * 30) return Math.round(s / 86400) + " d ago";
    return A.fmtDate(d);
  }
  function daysLeft(d) { return Math.max(0, Math.ceil((new Date(d) - new Date()) / DAY)); }
  function initials(m) { return ((m.full_name || m.email || "?").split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("")); }

  /* ---------- Load ---------- */
  async function load() {
    const [m, p, s] = await Promise.allSettled([A.listMembers(), A.listPayments(), A.getSignals()]);
    if (m.status === "fulfilled") members = m.value;
    if (p.status === "fulfilled") payments = p.value;
    if (s.status === "fulfilled") signals = s.value || [];
    const old = Date.now() - A.KEEP_DAYS * DAY;      // erase signals that ended long ago
    if (signals.some((x) => x.ends <= old)) { A.tidySignals().catch(() => {}); signals = signals.filter((x) => x.ends > old); }
    const bad = [m, p, s].find((r) => r.status === "rejected");
    if (bad) toast("Couldn't load everything: " + bad.reason.message);
    render(); renderFeed(); renderPayments();
    document.dispatchEvent(new CustomEvent("fn:signals", { detail: signals }));
  }
  document.addEventListener("fn:reload", load);

  /* ---------- Tabs ---------- */
  function tab(name) {
    $$("#tabs .seg__btn").forEach((b) => b.classList.toggle("is-on", b.dataset.tab === name));
    $$("[data-pane]").forEach((p) => (p.hidden = p.dataset.pane !== name));
    history.replaceState(null, "", "#" + name);
  }
  $("#tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) tab(b.dataset.tab); });
  const first = location.hash.slice(1);
  if ($(`[data-pane="${CSS.escape(first)}"]`)) tab(first);

  /* ---------- Activity ---------- */
  const person = (id) => { const m = members.find((x) => x.id === id); return m ? m.full_name || m.email || "A member" : "A member"; };
  const money = (n, cur) => `${cur || "UGX"} ${Number(n || 0).toLocaleString("en-US")}`;
  function renderFeed() {
    const list = [];
    members.forEach((m) => {
      list.push({ at: m.created_at, icon: "👤", text: `${person(m.id)} joined`, sub: m.email });
      // the first visit is the sign-up itself, so only show later ones
      if (m.last_seen && new Date(m.last_seen) - new Date(m.created_at) > 600000) list.push({ at: m.last_seen, icon: "👀", text: `${person(m.id)} visited`, sub: `${m.modules_done}/${TOTAL} Academy modules done` });
    });
    payments.forEach((p) => list.push({ at: p.created_at, icon: "💰", text: `${person(p.uid)} paid ${money(p.amount, p.currency)}`, sub: (p.mode === "live" ? "" : "Practice · ") + bought(p) }));
    signals.forEach((s) => {
      list.push({ at: s.posted, icon: "📈", text: `You posted ${s.instrument}`, sub: s.access === "premium" ? "For all members" : "For everyone" });
      if (s.ends <= Date.now()) list.push({ at: s.ends, icon: "⏱", text: `${s.instrument} ended`, sub: "Removed from the website" });
    });
    list.sort((a, b) => new Date(b.at) - new Date(a.at));
    $("#feed").innerHTML = list.slice(0, 40).map((x) => `<div class="feed"><span class="feed__i">${x.icon}</span><span class="feed__t"><strong>${esc(x.text)}</strong><small>${esc(x.sub || "")}</small></span><time>${ago(x.at)}</time></div>`).join("")
      || '<div class="mtable__empty">Nothing yet. New members, visits, payments and signals will show here.</div>';
  }
  function bought(p) { return p.item === "signal" ? `Signal ${p.name || ""}`.trim() : `${p.days} days of Nerd Pro`; }
  function renderPayments() {
    $("#payList").innerHTML = payments.map((p) => `<div class="feed"><span class="feed__i">💰</span><span class="feed__t"><strong>${esc(person(p.uid))} · ${esc(money(p.amount, p.currency))}</strong><small>${p.mode === "live" ? "" : "Practice · "}${esc(bought(p))} · ${esc(p.id)}</small></span><time>${A.fmtDate(p.created_at)}</time></div>`).join("")
      || '<div class="mtable__empty">No Mobile Money payments yet.</div>';
  }

  function renderStats() {
    const week = Date.now() - 7 * DAY, now = new Date();
    const thisMonth = (d) => { const x = new Date(d); return x.getMonth() === now.getMonth() && x.getFullYear() === now.getFullYear(); };
    const income = {};      // one total for each currency
    payments.filter((p) => p.mode === "live" && thisMonth(p.created_at)).forEach((p) => { const c = p.currency || "UGX"; income[c] = (income[c] || 0) + Number(p.amount || 0); });
    const seen = members.filter((m) => m.last_seen && Date.now() - new Date(m.last_seen) < DAY).length;
    const live = signals.filter((s) => s.ends > Date.now()).length;
    const s = {
      total: members.length,
      pro: members.filter((m) => isActivePro(m) && status(m) !== "trial").length,
      trial: members.filter((m) => status(m) === "trial").length,
      free: members.filter((m) => !isActivePro(m)).length,
      soon: members.filter((m) => status(m) === "soon").length,
      newWeek: members.filter((m) => new Date(m.created_at) > week).length,
      avg: members.length ? Math.round(members.reduce((a, m) => a + m.modules_done, 0) / members.length / TOTAL * 100) : 0
    };
    $("#stats").innerHTML = [
      ["Members", s.total, ""], ["Nerd Pro", s.pro, "gold"], ["On free trial", s.trial, ""], ["Active in last 24 h", seen, "green"], ["Paid this month", Object.entries(income).map(([c, n]) => money(n, c)).join("<br>") || "0", "gold"],
      ["Live signals", live, live ? "green" : "red"],
      ["Pro ending in 7 days", s.soon, s.soon ? "red" : ""], ["New this week", s.newWeek, "green"], ["Avg. Academy progress", s.avg + "%", ""]
    ].map(([l, v, c]) => `<div class="stat ${c ? "stat--" + c : ""}"><span class="stat__v">${v}</span><span class="stat__l">${l}</span></div>`).join("");
  }

  function render() {
    renderStats();
    const q = query.toLowerCase();
    const list = members.filter((m) => {
      const st = status(m);
      if (filter === "pro" && (!isActivePro(m) || st === "trial")) return false;
      if (filter === "free" && st !== "free") return false;
      if (filter === "trial" && st !== "trial") return false;
      if (filter === "soon" && st !== "soon") return false;
      if (filter === "ended" && st !== "ended") return false;
      if (q && !`${m.full_name || ""} ${m.email || ""} ${m.country || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
    $("#countText").textContent = `Showing ${list.length} of ${members.length} member${members.length === 1 ? "" : "s"}`;
    if (!list.length) {
      $("#members").innerHTML = `<div class="mtable__empty">${members.length ? "No members match this search." : "No members yet — share your sign-up page: account.html#signup"}</div>`;
      return;
    }
    $("#members").innerHTML = `<div class="mrow mrow--head" role="row"><span>Member</span><span>Plan</span><span>Academy</span><span>Joined</span><span>Last seen</span><span></span></div>` +
      list.map((m) => {
        const st = status(m);
        const pill = st === "free" ? '<span class="pill">Free</span>'
          : st === "ended" ? `<span class="pill pill--red">${m.trial_until && m.trial_until === m.pro_until ? "Trial" : "Pro"} ended</span>`
          : st === "trial" ? '<span class="pill pill--gold">Free trial</span>'
          : `<span class="pill pill--gold">⭐ Nerd Pro</span>`;
        const until = m.plan !== "pro" ? "" : !m.pro_until ? "No end date"
          : st === "ended" ? "Ended " + A.fmtDate(m.pro_until) : `Until ${A.fmtDate(m.pro_until)} · ${daysLeft(m.pro_until)}d left`;
        const pct = Math.round(m.modules_done / TOTAL * 100);
        const doneTitles = A.modules.filter((x) => (m.modules || []).includes(x.id)).map((x) => x.title).join(", ") || "No modules completed yet";
        return `<div class="mrow" role="row">
          <span class="mrow__who"><span class="acct-av${isActivePro(m) ? " is-pro" : ""}">${esc(initials(m))}</span>
            <span><strong>${esc(m.full_name || "—")}${m.is_admin ? ' <em class="tag">ADMIN</em>' : ""}</strong><small>${esc(m.email || "")}${m.country ? " · " + esc(m.country) : ""}</small></span></span>
          <span class="mrow__plan" data-l="Plan">${pill}<small class="${st === "soon" ? "down" : ""}">${esc(until)}</small></span>
          <span class="mrow__prog" data-l="Academy" title="${esc(doneTitles)}"><span class="pbar"><span style="width:${pct}%"></span></span><small>${m.modules_done}/${TOTAL}</small></span>
          <span data-l="Joined">${A.fmtDate(m.created_at)}</span>
          <span data-l="Last seen">${ago(m.last_seen)}</span>
          <span class="mrow__act"><button class="btn btn--sm ${isActivePro(m) ? "btn--ghost" : "btn--gold"}" data-edit="${esc(m.id)}">${isActivePro(m) ? "Manage" : st === "ended" ? "Renew" : "Upgrade"}</button></span>
        </div>`;
      }).join("");
  }

  /* ---------- Search & filter ---------- */
  $("#search").addEventListener("input", (e) => { query = e.target.value.trim(); render(); });
  $("#filters").addEventListener("click", (e) => {
    const b = e.target.closest("[data-f]"); if (!b) return;
    filter = b.dataset.f; $$("#filters .seg__btn").forEach((x) => x.classList.toggle("is-on", x === b)); render();
  });
  $("#btnRefresh").addEventListener("click", () => { load().then(() => toast("Updated")); });

  /* ---------- Change plan dialog ---------- */
  const modal = $("#planModal");
  function previewUntil() {
    const m = editing; if (!m) return;
    if (!days) { $("#pmUntil").textContent = "Nerd Pro with no end date — you'll need to end it manually."; return; }
    const base = isActivePro(m) && m.pro_until ? new Date(m.pro_until) : new Date();
    $("#pmUntil").textContent = `Nerd Pro will run until ${A.fmtDate(base.getTime() + days * DAY)}.`;
  }
  function openEdit(id) {
    editing = members.find((m) => m.id === id); if (!editing) return;
    const active = isActivePro(editing);
    $("#pmTitle").textContent = active ? "Manage Nerd Pro" : status(editing) === "ended" ? "Renew Nerd Pro" : "Upgrade to Nerd Pro";
    $("#pmWho").textContent = `${editing.full_name || "Member"} · ${editing.email}` + (active && editing.pro_until ? ` · currently until ${A.fmtDate(editing.pro_until)}` : "");
    $("#pmLabel").textContent = active ? "Extend by" : "How long?";
    $("#pmSave").textContent = active ? "Extend Nerd Pro" : "Upgrade to Nerd Pro";
    $("#pmEnd").hidden = !active && status(editing) !== "ended";
    $("#pmEnd").textContent = status(editing) === "ended" ? "Move back to Free" : "End Nerd Pro now";
    days = 30; $$("#pmDurs .dur").forEach((b) => b.classList.toggle("is-on", b.dataset.days === "30"));
    previewUntil();
    modal.hidden = false; document.body.classList.add("modal-open");
  }
  function closeEdit() { modal.hidden = true; document.body.classList.remove("modal-open"); editing = null; }
  $("#members").addEventListener("click", (e) => { const b = e.target.closest("[data-edit]"); if (b) openEdit(b.dataset.edit); });
  $$("[data-close]", modal).forEach((el) => el.addEventListener("click", closeEdit));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) closeEdit(); });
  $("#pmDurs").addEventListener("click", (e) => {
    const b = e.target.closest(".dur"); if (!b) return;
    days = b.dataset.days ? Number(b.dataset.days) : null;
    $$("#pmDurs .dur").forEach((x) => x.classList.toggle("is-on", x === b)); previewUntil();
  });

  async function setPlan(plan, d) {
    const target = editing; if (!target) return;
    const btns = [$("#pmSave"), $("#pmEnd")]; btns.forEach((b) => (b.disabled = true));
    try { await A.setPlan(target.id, plan, d); }
    catch (e) { return toast("Couldn't update: " + e.message); }
    finally { btns.forEach((b) => (b.disabled = false)); }
    toast(plan === "pro" ? `${target.full_name || target.email} is now Nerd Pro ⭐` : `${target.full_name || target.email} moved to Free`);
    closeEdit(); load();
  }
  $("#pmSave").addEventListener("click", () => setPlan("pro", days));
  $("#pmEnd").addEventListener("click", () => {
    if (confirm(`Move ${editing.full_name || editing.email} back to the Free plan?`)) setPlan("free", null);
  });

  /* ---------- CSV ---------- */
  $("#btnCsv").addEventListener("click", () => {
    const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [["Name", "Email", "Country", "Plan", "Pro until", "Modules done", "Joined", "Last seen"]]
      .concat(members.map((m) => [m.full_name, m.email, m.country, status(m) === "free" ? "Free" : status(m) === "ended" ? "Pro (ended)" : "Nerd Pro",
        m.pro_until ? new Date(m.pro_until).toISOString().slice(0, 10) : "", `${m.modules_done}/${TOTAL}`,
        new Date(m.created_at).toISOString().slice(0, 10), m.last_seen ? new Date(m.last_seen).toISOString().slice(0, 10) : ""]));
    const blob = new Blob([rows.map((r) => r.map(cell).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `forex-nerds-members-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  /* ---------- Start ---------- */
  A.ready.then((s) => {
    if (!s.configured) { $("#deniedTitle").textContent = "Accounts aren't set up yet"; $("#deniedText").textContent = "Add your Firebase details to firebase-config.js — see the README."; $("#deniedBtn").href = "index.html"; $("#deniedBtn").textContent = "Back to the site"; return view("vDenied"); }
    if (!s.user) { $("#deniedText").textContent = "Please log in with your admin account."; $("#deniedBtn").textContent = "Log in"; return view("vDenied"); }
    if (!s.profile || !s.profile.is_admin) return view("vDenied");
    view("vAdmin"); load();
  });
})();
