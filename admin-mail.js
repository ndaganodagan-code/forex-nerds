/* Forex Nerds — admin page: automatic emails and announcements to members */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const A = window.FNAuth, bar = $("#mailBar"), test = $("#mailTest"), flip = $("#mailSwitch");
  let state = null;

  function toast(t) { const el = $("#toast"); el.textContent = t; el.classList.add("is-on"); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove("is-on"), 5000); }
  async function ask(body) {
    const res = await fetch("/api/emails", {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await A.getToken()}` },
      body: JSON.stringify(body), keepalive: true       // keeps going if you leave the page
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out.error || "Couldn't reach the email service.");
    return out;
  }
  function paint() {
    bar.hidden = false;
    test.hidden = flip.hidden = !state || !state.ready;
    $("#mailText").textContent = !state ? "Couldn't check the emails. Refresh to try again."
      : !state.ready ? "Emails aren't set up yet. The steps are in the README."
      : state.on ? "Automatic emails are on."
      : "Automatic emails are off. Send yourself a test, then switch them on.";
    if (state) { flip.textContent = state.on ? "Switch off" : "Switch on"; flip.className = `btn btn--sm ${state.on ? "btn--ghost" : "btn--primary"}`; }
    $("#goldBar").hidden = !state || !state.ready;
    if (state) { $("#goldTo").value = state.gold; $("#stratTo").value = state.strategies; }
    document.dispatchEvent(new CustomEvent("fn:mail"));
  }
  async function load() { try { state = await ask({ action: "status" }); } catch (e) { console.warn(e); state = null; } paint(); }
  async function run(btn, work) { btn.disabled = true; try { await work(); } catch (e) { toast(e.message); } finally { btn.disabled = false; } }

  test.addEventListener("click", () => run(test, async () => { const r = await ask({ action: "test" }); toast(`${r.sent} tests sent to ${r.email} ✓`); }));
  flip.addEventListener("click", () => {
    const on = !state.on;
    if (on && !confirm("Switch on automatic emails? From now on, members get an email for new signals (Nerd Pro only), when they join, when they pay, and 3 days before their Nerd Pro ends.")) return;
    run(flip, async () => { state.on = (await ask({ action: "switch", on })).on; paint(); });
  });

  /* ---------- Alerts (gold for now) ---------- */
  const goldTo = $("#goldTo"), goldTest = $("#goldTest");
  goldTo.addEventListener("change", () => {
    const to = goldTo.value;
    if (to === "pro" && !confirm("Email every new H4 and H1 gold alert to all Nerd Pro members from now on? That is usually about 8 emails a day each, and up to 15 on a busy day. Members can choose fewer on the Alerts page, or add M15.")) { goldTo.value = state.gold; return; }
    run(goldTo, async () => {
      try { state.gold = (await ask({ action: "gold", to })).gold; toast("Saved ✓"); }
      finally { goldTo.value = state.gold; }
    });
  });
  const stratTo = $("#stratTo");
  stratTo.addEventListener("change", () => {
    const to = stratTo.value;
    if (to === "pro" && !confirm("Let all Nerd Pro members see the strategies and choose them? Their setups will also show on the alerts page. The strategies did well on past prices, but aren't proven.")) { stratTo.value = state.strategies; return; }
    run(stratTo, async () => {
      try { state.strategies = (await ask({ action: "strategies", to })).strategies; toast("Saved ✓"); }
      finally { stratTo.value = state.strategies; }
    });
  });
  goldTest.addEventListener("click", () => run(goldTest, async () => { const r = await ask({ action: "gold-test" }); toast(`Test sent to ${r.email} ✓`); }));

  window.FNMail = {
    canSend: (id) => !!(state && state.ready && state.on && !state.sent[id]),
    label(id) { const m = state && state.sent[id]; return !m ? "" : `Emailed to ${m.sent} member${m.sent === 1 ? "" : "s"}${m.failed ? `, ${m.failed} not sent` : ""}`; },
    /* Emails one signal. Does nothing while emails are off, and the server never sends the same one twice. */
    async send(id) {
      if (!this.canSend(id)) return;
      toast("Signal posted ✓ Emailing members…");
      try {
        const r = await ask({ action: "signal", signal: id });
        toast(r.already ? "Members were already emailed about this one." : r.off ? "Automatic emails are off."
          : !r.sent ? "No Nerd Pro members to email yet." : `Emailed ${r.sent} member${r.sent === 1 ? "" : "s"} ✓${r.failed ? ` ${r.failed} not sent.` : ""}`);
      } catch (e) { toast("The signal is posted, but no email went out. " + e.message); }
      await load();
    }
  };

  /* ---------- Announcements ---------- */
  const form = $("#annForm"), msg = form.querySelector(".form-msg"), go = form.querySelector("[type=submit]");
  let id = null;                                    // the same announcement keeps its id, so a second tap can't send it twice
  const draft = () => ({ action: "announce", to: form.to.value, subject: form.subject.value, message: form.message.value });
  const written = () => { msg.textContent = form.subject.value.trim() && form.message.value.trim() ? "" : "Write a subject and a message first."; return !msg.textContent; };
  form.addEventListener("input", () => { id = null; });
  $("#annTest").addEventListener("click", (e) => { if (written()) run(e.target, async () => { const r = await ask({ ...draft(), test: true }); toast(`Test sent to ${r.email} ✓`); }); });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!written()) return;
    run(go, async () => {
      const mail = draft(), { count, max } = await ask({ ...mail, count: true });
      if (!count) return toast("There's nobody to email yet.");
      const extra = count > max ? ` Gmail's daily limit means only the first ${max} will get it.` : "";
      if (!confirm(`Send "${mail.subject.trim()}" to ${count} member${count === 1 ? "" : "s"} now? This can't be undone.${extra}`)) return;
      id ??= Date.now().toString(36) + Math.random().toString(36).slice(2, 8).padEnd(6, "0");
      toast("Sending…");
      const r = await ask({ ...mail, id });
      if (r.already) return toast("This one was already sent.");
      toast(`Sent to ${r.sent} member${r.sent === 1 ? "" : "s"} ✓${r.failed ? ` ${r.failed} not sent.` : ""}`);
      form.reset(); id = null;
    });
  });

  A.ready.then((s) => { if (s.profile && s.profile.is_admin) load(); });
})();
