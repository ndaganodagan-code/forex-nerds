/* Forex Nerds — admin page: emails to Nerd Pro members about new signals */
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
    $("#mailText").textContent = !state ? "Couldn't check signal emails. Refresh to try again."
      : !state.ready ? "Signal emails aren't set up yet. The steps are in the README."
      : state.on ? "Signal emails are on. Nerd Pro members get one when you post a new signal."
      : "Signal emails are off. Send yourself a test, then switch them on.";
    if (state) { flip.textContent = state.on ? "Switch off" : "Switch on"; flip.className = `btn btn--sm ${state.on ? "btn--ghost" : "btn--primary"}`; }
    document.dispatchEvent(new CustomEvent("fn:mail"));
  }
  async function load() { try { state = await ask({ action: "status" }); } catch (e) { console.warn(e); state = null; } paint(); }
  async function run(btn, work) { btn.disabled = true; try { await work(); } catch (e) { toast(e.message); } finally { btn.disabled = false; } }

  test.addEventListener("click", () => run(test, async () => { const r = await ask({ action: "test" }); toast(`Test sent to ${r.email} ✓`); }));
  flip.addEventListener("click", () => {
    const on = !state.on;
    if (on && !confirm("Switch on signal emails? From now on, every new signal you post is emailed to your Nerd Pro members.")) return;
    run(flip, async () => { state.on = (await ask({ action: "switch", on })).on; paint(); });
  });

  window.FNMail = {
    canSend: (id) => !!(state && state.ready && state.on && !state.sent[id]),
    label(id) { const m = state && state.sent[id]; return !m ? "" : `Emailed to ${m.sent} member${m.sent === 1 ? "" : "s"}${m.failed ? `, ${m.failed} not sent` : ""}`; },
    /* Emails one signal. Does nothing while emails are off, and the server never sends the same one twice. */
    async send(id) {
      if (!this.canSend(id)) return;
      toast("Signal posted ✓ Emailing members…");
      try {
        const r = await ask({ action: "signal", signal: id });
        toast(r.already ? "Members were already emailed about this one." : r.off ? "Signal emails are off."
          : !r.sent ? "No Nerd Pro members to email yet." : `Emailed ${r.sent} member${r.sent === 1 ? "" : "s"} ✓${r.failed ? ` ${r.failed} not sent.` : ""}`);
      } catch (e) { toast("The signal is posted, but no email went out. " + e.message); }
      await load();
    }
  };

  A.ready.then((s) => { if (s.profile && s.profile.is_admin) load(); });
})();
