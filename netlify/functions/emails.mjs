/* =====================================================================
   FOREX NERDS — EMAILS TO NERD PRO MEMBERS (admin only)
   ---------------------------------------------------------------------
   POST /api/emails { action: "status" }
                    { action: "test" }                 to the admin only
                    { action: "switch", on: true }     members get emails from now on
                    { action: "signal", signal: id }   email a posted signal, once
   See README → "Signal emails" for the setup.
   ===================================================================== */
import { memberFromRequest, serviceAccount } from "../lib/members.mjs";
import { MAX_PER_MAILING, SITE, mailConfig, sendMail } from "../lib/mail.mjs";
import { claim, isOn, mailings, person, proMembers, record, release, setOn } from "../lib/mailing.mjs";
import { json, postedSignal } from "../lib/signals.mjs";

export const config = { path: "/api/emails", method: "POST" };

const PROBLEM = {
  login: "Gmail refused the app password. Create a new one and save it in Vercel.",
  limit: "Gmail's daily sending limit was reached. Try again tomorrow.",
  mail: "Gmail didn't accept the email. Please try again."
};

/* Pair, direction and timeframe are public on the website. The levels stay behind the login. */
const signalEmail = (s) => ({
  subject: `New signal: ${s.instrument} is live`,
  title: `A new ${s.instrument} signal is live`,
  lines: [[s.direction, s.timeframe].filter(Boolean).join(" · "), "Log in with your Google account to see the entry zone, invalidation and target."].filter(Boolean),
  button: { text: "See the signal", url: `${SITE}/account.html?next=setups` }
});

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Use POST" });
  let body;
  try { body = await req.json(); } catch { return json(400, { error: "Bad request" }); }
  try {
    if (!serviceAccount()) return json(503, { error: "FIREBASE_SERVICE_ACCOUNT isn't set." });
    const uid = await memberFromRequest(req), me = uid && await person(uid);
    if (!me?.admin) return json(403, { error: "Admins only" });
    const ready = !!mailConfig();

    if (body?.action === "status") {
      const [on, sent] = await Promise.all([isOn(), mailings()]);
      return json(200, { ready, on, sent, email: me.email });
    }
    if (body?.action === "switch") {
      if (body.on === true && !ready) return json(409, { error: "Add the Gmail details in Vercel first." });
      await setOn(body.on === true);
      return json(200, { on: body.on === true });
    }
    if (!ready) return json(409, { error: "Add the Gmail details in Vercel first." });

    if (body?.action === "test") {
      const email = signalEmail({ instrument: "XAU/USD", direction: "Bullish", timeframe: "H1" });
      const res = await sendMail({ ...email, subject: `Test: ${email.subject}` }, [me]);
      return res.sent ? json(200, { sent: 1, email: me.email }) : json(502, { error: PROBLEM[res.error] });
    }

    if (body?.action === "signal") {
      if (!(await isOn())) return json(200, { off: true });
      const signal = await postedSignal(String(body.signal));
      if (!signal) return json(404, { error: "That signal isn't live." });
      const people = await proMembers();
      if (!people.length) return json(200, { sent: 0, failed: 0 });
      if (!(await claim(signal.id))) return json(200, { already: true });

      const now = people.slice(0, MAX_PER_MAILING);
      const res = await sendMail(signalEmail(signal), now);
      if (!res.sent) { await release(signal.id); return json(502, { error: PROBLEM[res.error] }); }   // nobody got it, so it can be tried again
      const total = { sent: res.sent, failed: res.failed + people.length - now.length };
      await record(signal.id, total);
      return json(200, total);
    }
    return json(400, { error: "Bad request" });
  } catch (e) {
    console.error("Emails failed:", e.message);
    return json(502, { error: "Emails aren't working right now. Please try again later." });
  }
};
