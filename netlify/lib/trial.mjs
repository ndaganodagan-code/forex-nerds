/* Forex Nerds — the free Nerd Pro trial.
   Every member gets one, once: new members when they join, members from before the trial on their next visit.
     profiles/{uid}.trial_until    when their trial ends or ended. While it equals pro_until, they are on the trial;
                                   a payment or the admin moves pro_until on, and then they are Nerd Pro.
   Members can't change these fields themselves (see firestore.rules). */
import { firestore, serviceAccount } from "./members.mjs";

export const TRIAL_DAYS = 5;      // trading days. The website also names this number: README → "Free trial"
const DAY = 86400000, UGANDA = 3 * 3600000;

/* Days when the markets are closed: weekends, Christmas and New Year's Day, by the date in Uganda */
function closed(t) {
  const d = new Date(t + UGANDA);
  return [0, 6].includes(d.getUTCDay()) || ["01-01", "12-25"].includes(d.toISOString().slice(5, 10));
}
/* Counts only the hours of trading days. Joining on Wednesday at 15:00 gives until next Wednesday at 15:00;
   joining on a weekend gives Monday to Friday */
export function trialEnd(from, days = TRIAL_DAYS) {
  let t = from, left = days * DAY;
  for (;;) {
    const midnight = (Math.floor((t + UGANDA) / DAY) + 1) * DAY - UGANDA;
    if (!closed(t)) {
      if (left < midnight - t) return t + left;
      left -= midnight - t;
      if (!left) return midnight - 1000;      // still the last trading day, so the date we show is right
    }
    t = midnight;
  }
}

/* Starts the trial if this member never had one. Returns { until, started }; until is null if they have none. */
export async function startTrial(uid) {
  const sa = serviceAccount(), path = `/profiles/${uid}`;
  for (let attempt = 0; attempt < 5; attempt++) {
    const doc = await firestore(sa, path);
    if (doc.status === 404) return { until: null, started: false };
    if (!doc.ok) throw new Error(`Reading member ${uid}: ${doc.message}`);
    const f = doc.body.fields || {}, had = f.trial_until?.timestampValue, end = f.pro_until?.timestampValue;
    if (had) return { until: had, started: false };
    const pro = f.plan?.stringValue === "pro" && (!end || Date.parse(end) > Date.now());
    if (pro || f.is_admin?.booleanValue) return { until: null, started: false };      // they get it after their paid time, if they still want it

    const until = new Date(trialEnd(Date.now())).toISOString(), at = { timestampValue: until };
    const res = await firestore(sa, ":commit", {
      method: "POST",
      body: JSON.stringify({ writes: [{
        update: { name: `projects/${sa.project_id}/databases/(default)/documents${path}`, fields: { plan: { stringValue: "pro" }, pro_until: at, trial_until: at } },
        updateMask: { fieldPaths: ["plan", "pro_until", "trial_until"] }, currentDocument: { updateTime: doc.body.updateTime }
      }] })
    });
    if (res.ok) return { until, started: true };
    // Something else saved at the same moment, such as a payment: look again
    if (!["FAILED_PRECONDITION", "ABORTED"].includes(res.error)) throw new Error(`Starting the trial: ${res.message}`);
    await new Promise((ok) => setTimeout(ok, 50 + Math.random() * 150));
  }
  throw new Error("Starting the trial: too many attempts");
}
