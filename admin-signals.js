/* Forex Nerds — admin page: post, edit and delete signals */
(function () {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const A = window.FNAuth, esc = A.esc, DAY = 86400000;
  const mail = window.FNMail;
  const form = $("#sigForm"), modal = $("#sigModal"), F = form.elements;
  let signals = [], editing = null, setup = null;   // setup: the strategy setup being reviewed (admin-setups.js)

  function toast(t) { const el = $("#toast"); el.textContent = t; el.classList.add("is-on"); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove("is-on"), 2600); }
  const when = (t) => new Date(t).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const isLive = (s) => s.ends > Date.now();
  const reload = () => document.dispatchEvent(new CustomEvent("fn:reload"));

  /* ---------- List ---------- */
  function render() {
    const live = signals.filter(isLive).length;
    $("#sigHint").textContent = `${live} live. Signals leave the website by themselves at their end time, and are erased ${A.KEEP_DAYS} days later.`;
    $("#sigList").innerHTML = signals.map((s) => {
      const on = isLive(s);
      const levels = [["Entry", s.entry], ["Invalidation", s.stop], ["Target", s.target]].filter((x) => x[1]).map((x) => `${x[0]} ${x[1]}`).join(" · ");
      return `<div class="srow${on ? "" : " is-ended"}">
        <div class="srow__t"><strong>${esc(s.instrument)}</strong>
          <span class="pill ${s.direction === "Bearish" ? "pill--red" : "pill--green"}">${esc(s.direction)}</span>
          <span class="pill">${esc(s.timeframe)}</span>
          <span class="pill ${s.access === "premium" ? "pill--gold" : "pill--green"}">${s.access === "premium" ? "Nerd Pro" : "Free"}</span>
          <small>${esc(levels || "No levels added")}</small>
          <small>${on ? "Ends" : "Ended"} ${esc(when(s.ends))}${mail.label(s.id) ? ` · ${esc(mail.label(s.id))}` : ""}</small></div>
        <div class="srow__act">
          ${on && mail.canSend(s.id) ? `<button class="btn btn--sm btn--ghost" data-sig-mail="${esc(s.id)}">Email members</button>` : ""}
          <button class="btn btn--sm btn--ghost" data-sig-edit="${esc(s.id)}">${on ? "Edit" : "Post again"}</button>
          <button class="btn btn--sm btn--ghost" data-sig-del="${esc(s.id)}">Delete</button>
        </div></div>`;
    }).join("") || '<div class="mtable__empty">No signals yet. Tap “+ New signal” to post your first one.</div>';
  }
  document.addEventListener("fn:signals", (e) => { signals = e.detail; render(); });
  document.addEventListener("fn:mail", () => { if (signals.length) render(); });

  /* ---------- Add / edit ---------- */
  function privateNote() { $("#sgPrivate").hidden = F.access.value !== "premium"; }
  F.access.addEventListener("change", privateNote);
  function open(s, from = null) {
    setup = from;
    editing = s && isLive(s) ? s : null;     // posting an ended one again makes a fresh signal
    form.reset(); $(".form-msg", form).textContent = "";
    if (s) ["access", "instrument", "timeframe", "direction", "entry", "stop", "target", "note", "details"].forEach((k) => (F[k].value = s[k] || ""));
    $('option[value="keep"]', F.days).hidden = !editing;
    F.days.value = editing ? "keep" : setup ? setup.days : "5";
    $("#sgSetup").hidden = !setup; $("#sgSetup").innerHTML = setup ? setup.html : "";
    $("#sgTitle").textContent = editing ? "Edit signal" : setup ? "Review and send" : "New signal";
    $("button[type=submit]", form).textContent = editing ? "Save changes" : setup ? "Send signal" : "Post signal";
    privateNote();
    modal.hidden = false; document.body.classList.add("modal-open");
    if (!setup) F.instrument.focus({ preventScroll: true });      // a filled-in form is for reading first, without the phone's keyboard
    $(".modal__panel", modal).scrollTop = 0;
  }
  function close() { modal.hidden = true; document.body.classList.remove("modal-open"); editing = setup = null; }
  /* Opens the form filled in from a strategy setup. Nothing is posted until the admin taps Send signal */
  window.FNSignalForm = { review: (values, from) => { if (modal.hidden) open(values, from); } };
  $("#btnNewSig").addEventListener("click", () => open(null));
  $$("[data-close]", modal).forEach((el) => el.addEventListener("click", close));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) close(); });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const v = (k) => F[k].value.trim(), msg = $(".form-msg", form), btn = $("button[type=submit]", form);
    if (!v("instrument")) { msg.textContent = "Enter the pair, like XAU/USD."; return; }
    if (!v("entry") || !v("stop") || !v("target")) { msg.textContent = "Fill in entry, invalidation and target."; return; }
    const now = Date.now();
    const sig = {
      id: editing ? editing.id : now.toString(36) + Math.random().toString(36).slice(2, 7),
      posted: editing ? editing.posted : now,
      ends: v("days") === "keep" ? editing.ends : now + Number(v("days")) * DAY,
      access: v("access"), instrument: v("instrument").toUpperCase(), direction: v("direction"), timeframe: v("timeframe"),
      entry: v("entry"), stop: v("stop"), target: v("target"), note: v("note"),
      details: v("access") === "premium" ? v("details") : ""
    };
    const from = (editing || {}).setup || (setup && setup.id);
    if (from) sig.setup = from;             // so the setup shows as sent
    const isNew = !editing;
    btn.disabled = true; msg.textContent = "";
    try { await A.saveSignal(sig); toast(isNew ? "Signal posted ✓" : "Signal updated ✓"); close(); reload(); if (isNew) mail.send(sig.id); }
    catch (err) { console.warn(err); msg.textContent = "Couldn't save. Check your connection and try again."; }
    finally { btn.disabled = false; }
  });

  /* ---------- Edit and delete buttons ---------- */
  $("#sigList").addEventListener("click", async (e) => {
    const ed = e.target.closest("[data-sig-edit]"), del = e.target.closest("[data-sig-del]"), em = e.target.closest("[data-sig-mail]");
    if (em) { em.disabled = true; return mail.send(em.dataset.sigMail); }
    if (ed) return open(signals.find((s) => s.id === ed.dataset.sigEdit));
    if (!del) return;
    const s = signals.find((x) => x.id === del.dataset.sigDel);
    if (!confirm(`Delete the ${s.instrument} signal? This can't be undone.`)) return;
    del.disabled = true;
    try { await A.deleteSignal(s.id); toast("Signal deleted"); reload(); }
    catch { del.disabled = false; toast("Couldn't delete. Please try again."); }
  });
})();
