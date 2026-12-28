/* Forex Nerds — tells members their Nerd Pro ends within 3 days, or their free trial by tomorrow evening, by email and notification.
   Vercel opens /api/email-reminders once a day (see "schedules" in vercel.json).
   Each member gets one reminder per end date, so opening it more often changes nothing. */
import { serviceAccount } from "../lib/members.mjs";
import { audience, goldTo, isOn, sendOnce } from "../lib/mailing.mjs";
import { endingEmail, trialEndingEmail } from "../lib/email-texts.mjs";
import { json } from "../lib/signals.mjs";

export const config = { path: "/api/email-reminders", method: "GET" };

export default async (req) => {
  if (req.method !== "GET") return json(405, { error: "Use GET" });
  try {
    if (!serviceAccount() || !(await isOn())) return json(200, { ok: true });
    const soon = (await audience("pro")).filter((m) => m.until && Date.parse(m.until) - Date.now() < (m.trial ? 1.5 : 3) * 86400000);
    const everyone = soon.length > 0 && (await goldTo()) === "all";
    for (const m of soon) await sendOnce(`ending-${m.uid}-${Date.parse(m.until)}`, (m.trial ? trialEndingEmail : endingEmail)(m.until, everyone), m);
    return json(200, { ok: true });
  } catch (e) {
    console.error("Reminders failed:", e.message);
    return json(502, { ok: false });
  }
};
