/* Forex Nerds Academy — navigation, search and progress */
(function () {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  $("#year").textContent = new Date().getFullYear();

  /* ---------- Mobile nav ---------- */
  const toggle = $("#navToggle"), links = $("#navLinks");
  toggle.addEventListener("click", () => {
    const open = links.classList.toggle("is-open");
    toggle.setAttribute("aria-expanded", open);
  });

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

  /* ---------- Build roadmap + table of contents ---------- */
  const mods = $$(".mod[data-level]");
  const levelName = { 1: "Beginner", 2: "Intermediate", 3: "Advanced" };
  const road = $("#road"), toc = $("#toc");
  let lessonTotal = 0, totalMins = 0;

  mods.forEach((m, i) => {
    const lessons = $$(".lesson", m);
    lessonTotal += lessons.length;
    lessons.forEach((l, j) => {
      const h = $("h3", l);
      h.insertAdjacentHTML("afterbegin", `<span class="ln">${i + 1}.${j + 1}</span>`);
    });
    const words = m.textContent.split(/\s+/).length;
    const mins = Math.max(3, Math.round(words / 200));
    totalMins += mins;
    const n = String(i + 1).padStart(2, "0");
    road.insertAdjacentHTML("beforeend",
      `<li data-mod="${m.id}"><a href="#${m.id}">
        <span class="road__bar" style="background:var(--lvl${m.dataset.level})"></span>
        <span class="road__n">${n}</span>
        <span class="road__t">${esc(m.dataset.title)}</span>
        <span class="road__m"><span class="lvl lvl--${m.dataset.level}">${levelName[m.dataset.level]}</span><span>${lessons.length} lessons · ${mins} min</span></span>
      </a></li>`);
    toc.insertAdjacentHTML("beforeend",
      `<a class="toc__mod" data-mod="${m.id}" href="#${m.id}"><span class="n">${n}</span><span>${esc(m.dataset.title)}</span></a>
       <div class="toc__sub">${lessons.map((l) => `<a href="#${l.id}" data-lesson="${l.id}">${esc($("h3", l).lastChild.textContent.trim())}</a>`).join("")}</div>`);
  });
  $("#lessonCount").textContent = lessonTotal;
  $("#readTime").textContent = totalMins >= 90 ? "~" + Math.round(totalMins / 60) + " hrs" : "~" + totalMins + " min";

  /* ---------- Progress ---------- */
  function paintProgress() {
    $$(".done-btn").forEach((b) => {
      const on = done.has(b.dataset.done);
      b.classList.toggle("is-done", on);
      b.textContent = on ? `Module ${b.dataset.done.slice(1)} complete` : `Mark Module ${b.dataset.done.slice(1)} as complete`;
    });
    $$("[data-mod]").forEach((el) => el.classList.toggle("is-done", done.has(el.dataset.mod)));
    const pct = Math.round((done.size / mods.length) * 100);
    $("#progPct").textContent = pct + "%";
    $("#progBar").style.width = pct + "%";
  }
  $$(".done-btn").forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.done;
    if (done.has(id)) done.delete(id);
    else {
      done.add(id);
      const next = document.getElementById("m" + (Number(id.slice(1)) + 1));
      toast(next ? "Nice! Up next: " + next.dataset.title : "Course complete 🎉");
    }
    store.set([...done]); paintProgress();
    saveRemote(id, done.has(id));
  }));
  paintProgress();

  /* ---------- Member accounts: progress follows the member to any device ---------- */
  let member = null;
  async function saveRemote(id, isDone) {
    if (!member) return;
    const db = window.FNAuth.client;
    const q = isDone
      ? db.from("academy_progress").upsert({ user_id: member.id, module_id: id }, { onConflict: "user_id,module_id", ignoreDuplicates: true })
      : db.from("academy_progress").delete().eq("user_id", member.id).eq("module_id", id);
    const { error } = await q;
    if (error) toast("Couldn't save to your account — check your connection.");
  }

  /* Nerd Pro lock for Pro-only modules */
  function lockProModules(state) {
    const pro = window.FNAuth.isPro(state.profile);
    $$(".mod[data-pro]").forEach((m) => {
      const card = $(".pro-lock", m);
      if (pro) { m.classList.remove("mod--locked"); if (card) card.remove(); return; }
      if (card) return;
      m.classList.add("mod--locked");
      const C = window.FN || {};
      const tg = (C.signals && C.signals.telegram) || "https://t.me/forexnerdsbynotoriety";
      const price = (C.nerdPro && C.nerdPro.price) || "UGX 10,000";
      const email = state.user ? state.user.email : "";
      const text = `Hi Notoriety 👋\nI'd like to join Nerd Pro (${price}) to unlock the CRT on Gold module.${email ? `\nMy account email: ${email}` : ""}\n\n📎 My proof of payment is attached.`;
      const first = $(".lesson", m);
      const html = `<div class="pro-lock">
          <span class="pro-lock__icon">🔒</span>
          <h3>This module is part of Nerd Pro</h3>
          <p>The full CRT on Gold method — entry model, examples and checklist — is for Nerd Pro members.</p>
          <div class="pro-lock__btns">
            ${state.user ? "" : '<a class="btn btn--ghost" href="account.html">Log in</a>'}
            <a class="btn btn--gold" href="${tg}?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">Get Nerd Pro · ${esc(price)}</a>
          </div>
        </div>`;
      if (first) first.insertAdjacentHTML("afterend", html); else m.insertAdjacentHTML("beforeend", html);
    });
  }

  if (window.FNAuth) {
    window.FNAuth.ready.then(async (state) => {
      if (!state.configured) return;
      lockProModules(state);
      const badge = $("#acctBadge");
      if (badge) badge.hidden = false;
      if (!state.user) return;
      member = state.user;
      const db = window.FNAuth.client;
      const { data, error } = await db.from("academy_progress").select("module_id").eq("user_id", member.id);
      if (error) return;
      const remote = new Set(data.map((r) => r.module_id));
      const valid = new Set(mods.map((m) => m.id));
      const missing = [...done].filter((id) => valid.has(id) && !remote.has(id));
      if (missing.length) {
        await db.from("academy_progress").upsert(missing.map((module_id) => ({ user_id: member.id, module_id })), { onConflict: "user_id,module_id", ignoreDuplicates: true });
      }
      done = new Set([...remote, ...missing]);
      store.set([...done]); paintProgress();
      if (badge) { badge.textContent = "Saved to your account ✓"; badge.classList.add("is-on"); }
    });
  }

  /* ---------- Toast ---------- */
  const toastEl = $("#toast"); let tT;
  function toast(msg) { toastEl.textContent = msg; toastEl.classList.add("is-on"); clearTimeout(tT); tT = setTimeout(() => toastEl.classList.remove("is-on"), 2600); }

  /* ---------- Active section highlighting ---------- */
  const tocMods = $$(".toc__mod"), tocLessons = $$(".toc__sub a");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target;
        const modId = el.classList.contains("mod") ? el.id : el.closest(".mod").id;
        tocMods.forEach((a) => a.classList.toggle("is-active", a.dataset.mod === modId));
        if (el.classList.contains("lesson")) tocLessons.forEach((a) => a.classList.toggle("is-active", a.dataset.lesson === el.id));
      });
    }, { rootMargin: "-30% 0px -60% 0px" });
    mods.forEach((m) => io.observe(m));
    $$(".lesson").forEach((l) => io.observe(l));
  }

  /* ---------- Mobile contents drawer ---------- */
  const side = $("#acSide"), tocBtn = $("#tocBtn");
  tocBtn.addEventListener("click", () => {
    const open = side.classList.toggle("is-open");
    tocBtn.setAttribute("aria-expanded", open);
  });
  side.addEventListener("click", (e) => { if (e.target.closest("a")) { side.classList.remove("is-open"); tocBtn.setAttribute("aria-expanded", "false"); } });

  /* ---------- Back to top ---------- */
  const topBtn = $("#acTop");
  window.addEventListener("scroll", () => topBtn.classList.toggle("is-on", window.scrollY > 900), { passive: true });

  /* ---------- Search ---------- */
  const index = [];
  $$(".lesson").forEach((l) => {
    const mod = l.closest(".mod");
    const h = $("h3", l);
    const body = Array.from(l.children).filter((c) => c !== h).map((c) => c.textContent).join(" ").replace(/\s+/g, " ").trim();
    index.push({ id: l.id, title: h.lastChild.textContent.trim(), mod: mod.dataset.title, text: body });
  });
  $$("#gloss > div").forEach((d, i) => {
    d.id = d.id || "g" + i;
    index.push({ id: d.id, title: $("dt", d).textContent, mod: "Glossary", text: $("dd", d).textContent.replace(/\s+/g, " "), gloss: true });
  });

  const input = $("#acSearch"), box = $("#acResults");
  let sel = -1;

  function hl(str, words) {
    let out = esc(str);
    words.forEach((w) => { if (w.length > 1) out = out.replace(new RegExp("(" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig"), "<mark>$1</mark>"); });
    return out;
  }
  function snippet(text, word) {
    const i = text.toLowerCase().indexOf(word);
    if (i < 0) return text.slice(0, 110) + "…";
    const s = Math.max(0, i - 45);
    return (s > 0 ? "…" : "") + text.slice(s, s + 130) + "…";
  }
  function search(q) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) { box.hidden = true; return; }
    const res = index.map((it) => {
      const t = it.title.toLowerCase(), x = t + " " + it.text.toLowerCase();
      let score = 0;
      for (const w of words) {
        if (!x.includes(w)) return null;
        if (t.includes(w)) score += 10;
        if (t.startsWith(w)) score += 5;
        score += Math.min(5, x.split(w).length - 1);
      }
      if (it.gloss) score += 2;
      return { it, score };
    }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 8);

    sel = -1;
    box.innerHTML = res.length
      ? res.map(({ it }) => `<a class="ac-res" href="#${it.id}" data-go="${it.id}"><span class="ac-res__m">${esc(it.mod)}</span><span class="ac-res__t">${hl(it.title, words)}</span><span class="ac-res__s">${hl(snippet(it.text, words[0]), words)}</span></a>`).join("")
      : `<div class="ac-res__none">No matches for "${esc(q)}". Try a simpler word — e.g. "pip", "liquidity", "risk".</div>`;
    box.hidden = false;
  }
  function go(id) {
    const el = document.getElementById(id); if (!el) return;
    box.hidden = true;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    el.classList.add("is-hit"); setTimeout(() => el.classList.remove("is-hit"), 2200);
    history.replaceState(null, "", "#" + id);
  }

  input.addEventListener("input", () => search(input.value.trim()));
  input.addEventListener("focus", () => { if (input.value.trim()) search(input.value.trim()); });
  input.addEventListener("keydown", (e) => {
    const items = $$(".ac-res", box);
    if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(0, sel - 1); }
    else if (e.key === "Enter") { e.preventDefault(); const t = items[sel] || items[0]; if (t) go(t.dataset.go); return; }
    else if (e.key === "Escape") { box.hidden = true; input.blur(); return; }
    items.forEach((it, i) => it.classList.toggle("is-sel", i === sel));
    if (items[sel]) items[sel].scrollIntoView({ block: "nearest" });
  });
  box.addEventListener("click", (e) => { const a = e.target.closest("[data-go]"); if (a) { e.preventDefault(); go(a.dataset.go); } });
  document.addEventListener("click", (e) => { if (!e.target.closest(".ac-search")) box.hidden = true; });
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement !== input && !/input|textarea|select/i.test(document.activeElement.tagName)) {
      e.preventDefault(); input.focus(); input.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  });
})();
