/* =====================================================================
   FOREX NERDS — EMAILS TO MEMBERS
   ---------------------------------------------------------------------
   POST /api/emails, by any logged-in member:
     { action: "welcome" }                 once, right after they join
     { action: "gold-choice" }             which gold alerts they are emailed about (Nerd Pro and the admin)
                    + kinds and tfs, strategies, or all three   saves a new choice
                    + start: true          turns emails they stopped back on
   By the admin only:
     { action: "status" }
     { action: "test" }                    one of each automatic email, to the admin only
     { action: "switch", on: true }        automatic emails go out from now on
     { action: "gold", to: "off" | "me" | "pro" }   who gets gold alerts
     { action: "strategies", to: "me" | "pro" }     who can choose the named strategies
     { action: "gold-test" }               an example gold alert, to the admin only
     { action: "signal", signal: id }      email a posted signal, once
     { action: "announce", to: "pro" | "all", subject, message, id }
                    + test: true           to the admin only
                    + count: true          only says how many people would get it
   See README → "Emails to members" for the setup.
   ===================================================================== */
import { memberFromRequest, serviceAccount } from "../lib/members.mjs";
import { MAX_PER_MAILING, mailConfig, sendMail } from "../lib/mail.mjs";
import { GOLD_KINDS, GOLD_TFS, INSTRUMENTS, GOLD_TO, STRATEGIES_TO, audience, claim, goldChoice, goldTo, isOn, mailings, person, record, release, sendOnce, setGoldChoice, setGoldTo, setOn, setStopped, setStrategiesTo, strategiesTo } from "../lib/mailing.mjs";
import { announcementEmail, endingEmail, goldEmail, receiptEmail, signalEmail, welcomeEmail } from "../lib/email-texts.mjs";
import { json, postedSignal } from "../lib/signals.mjs";
import { STRATEGIES } from "../lib/strategies.mjs";

export const config = { path: "/api/emails", method: "POST" };

const PROBLEM = {
  login: "The email service refused its password. Create a new one and save it in Vercel.",
  limit: "The daily sending limit was reached. Try again tomorrow.",
  mail: "The email service didn't accept the email. Please try again."
};

const samples = () => [
  signalEmail({ instrument: "XAU/USD", direction: "Bullish", timeframe: "H1" }),
  welcomeEmail(),
  receiptEmail({ mode: "live", amount: 30000, operatorTid: "123456789", reference: "example", metadata: { item: "pro" } }, Date.now() + 30 * 86400000),
  endingEmail(Date.now() + 3 * 86400000)
].map((m) => ({ ...m, subject: `Test: ${m.subject}` }));

/* One mailing to many people. kept in "emails" under this id, so it can't go out twice */
async function mailing(id, content, people) {
  if (!people.length) return json(200, { sent: 0, failed: 0 });
  if (!(await claim("emails", id))) return json(200, { already: true });
  const now = people.slice(0, MAX_PER_MAILING);
  const res = await sendMail(content, now);
  if (!res.sent) { await release("emails", id); return json(502, { error: PROBLEM[res.error] }); }   // nobody got it, so it can be tried again
  const total = { sent: res.sent, failed: res.failed + people.length - now.length };
  await record(id, total);
  return json(200, total);
}

async function announce(body, me) {
  const to = body.to === "all" ? "all" : "pro";
  if (body.count) return json(200, { count: (await audience(to)).length, max: MAX_PER_MAILING });
  const subject = String(body.subject || "").trim().slice(0, 100), message = String(body.message || "").trim().slice(0, 4000);
  if (!subject || !message) return json(400, { error: "Write a subject and a message first." });
  const content = announcementEmail({ subject, message });
  if (body.test) {
    const res = await sendMail({ ...content, subject: `Test: ${subject}` }, [me], { test: true });
    return res.sent ? json(200, { sent: 1, email: me.email }) : json(502, { error: PROBLEM[res.error] });
  }
  if (!/^[a-z0-9]{8,40}$/.test(body.id || "")) return json(400, { error: "Bad request" });
  return mailing(`announcement-${body.id}`, content, await audience(to));
}

/* The "Choose your strategies" and "Choose your patterns" boxes on the Alerts page. Members see them only once the admin sends them these emails. */
async function choose(uid, me, body) {
  if (!me || !(me.admin || (me.pro && (await goldTo()) === "pro"))) return json(200, { hidden: true });
  const open = (await strategiesTo()) === "pro", strategies = me.admin || open ? STRATEGIES : [];   // the ones this person may see
  if (body.start === true) await Promise.all([setStopped(uid, false), setStopped(uid, false, "gold")]);
  const lists = {};
  if (body.kinds !== undefined || body.tfs !== undefined) {
    if (!Array.isArray(body.kinds) || !Array.isArray(body.tfs)) return json(400, { error: "Bad request" });
    const instruments = Array.isArray(body.instruments) ? body.instruments : INSTRUMENTS;
    Object.assign(lists, { instruments: INSTRUMENTS.filter((i) => instruments.includes(i)), kinds: GOLD_KINDS.filter((k) => body.kinds.includes(k)), tfs: GOLD_TFS.filter((t) => body.tfs.includes(t)) });
  }
  if (strategies.length && Array.isArray(body.strategies)) lists.strategies = strategies.filter((s) => s.live && body.strategies.includes(s.id)).map((s) => s.id);
  if (Object.keys(lists).length) await setGoldChoice(uid, lists);
  const choice = await goldChoice(uid);
  return json(200, { ...choice, strategies: choice.strategies.filter((id) => strategies.some((s) => s.id === id)), list: strategies, open });
}

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Use POST" });
  let body;
  try { body = await req.json(); } catch { return json(400, { error: "Bad request" }); }
  try {
    if (!serviceAccount()) return json(503, { error: "FIREBASE_SERVICE_ACCOUNT isn't set." });
    const uid = await memberFromRequest(req), me = uid && await person(uid), action = body?.action;

    if (action === "welcome") {      // only for someone who joined in the last hour
      if (me && Date.now() - Date.parse(me.joined) < 3600000) await sendOnce(`welcome-${uid}`, welcomeEmail(), me);
      return json(200, { ok: true });
    }
    if (action === "gold-choice") return await choose(uid, me, body);
    if (!me?.admin) return json(403, { error: "Admins only" });
    const ready = !!mailConfig();

    if (action === "status") {
      const [on, gold, strategies, sent] = await Promise.all([isOn(), goldTo(), strategiesTo(), mailings()]);
      return json(200, { ready, on, gold, strategies, sent, email: me.email });
    }
    if (action === "gold") {
      if (!GOLD_TO.includes(body.to)) return json(400, { error: "Bad request" });
      await setGoldTo(body.to);
      return json(200, { gold: body.to });
    }
    if (action === "strategies") {
      if (!STRATEGIES_TO.includes(body.to)) return json(400, { error: "Bad request" });
      await setStrategiesTo(body.to);
      return json(200, { strategies: body.to });
    }
    if (action === "switch" && body.on !== true) { await setOn(false); return json(200, { on: false }); }
    if (!ready) return json(409, { error: "Add the email details in Vercel first." });

    if (action === "switch") { await setOn(true); return json(200, { on: true }); }
    if (action === "test") {
      let sent = 0, error;
      for (const m of samples()) { const res = await sendMail(m, [me], { test: true }); sent += res.sent; error ??= res.error; if (!res.sent) break; }
      return error ? json(502, { error: PROBLEM[error] }) : json(200, { sent, email: me.email });
    }
    if (action === "gold-test") {
      const m = goldEmail([{ tf: "H1", kind: "CRT", dir: 1, at: Date.now(), low: 3636.5, high: 3649.6, sweep: 3635.7 }]);
      const res = await sendMail({ ...m, subject: `Test: ${m.subject}` }, [me], { test: true });
      return res.sent ? json(200, { email: me.email }) : json(502, { error: PROBLEM[res.error] });
    }
    if (action === "announce") return await announce(body, me);
    if (action === "signal") {
      if (!(await isOn())) return json(200, { off: true });
      const signal = await postedSignal(String(body.signal));
      if (!signal) return json(404, { error: "That signal isn't live." });
      return await mailing(signal.id, signalEmail(signal), await audience("pro"));
    }
    return json(400, { error: "Bad request" });
  } catch (e) {
    console.error("Emails failed:", e.message);
    return json(502, { error: "Emails aren't working right now. Please try again later." });
  }
};
