/* =====================================================================
   FOREX NERDS — HOW MANY CHART ANALYSES A MEMBER HAS RUN TODAY
   ---------------------------------------------------------------------
   Data: usage/{uid}  day (Uganda date), used, tries
   Only the server can read or write it: the database rules don't mention
   it, so they refuse everyone else.

   A use is taken BEFORE the AI is asked, so sending several requests at
   once can't get past the limit, and given back if no analysis came out.
   ===================================================================== */
import { firestore, serviceAccount } from "./members.mjs";

export const DAILY_LIMIT = 3;   // finished analyses per member per day
const DAILY_TRIES = 10;         // also counts pictures that weren't charts, because those use up the AI too

const today = () => new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);   // the day changes at midnight in Uganda

/* change({ used, tries }) returns the new numbers, or null to leave them. Returns what was saved, or null. */
async function update(uid, day, change) {
  const sa = serviceAccount(), path = `/usage/${uid}`;
  for (let attempt = 0; attempt < 6; attempt++) {
    const doc = await firestore(sa, path);
    if (!doc.ok && doc.status !== 404) throw new Error(`Reading uses of ${uid}: ${doc.message}`);
    const f = (doc.ok && doc.body.fields) || {}, same = f.day?.stringValue === day;
    const next = change({ used: same ? Number(f.used?.integerValue) || 0 : 0, tries: same ? Number(f.tries?.integerValue) || 0 : 0 }, same);
    if (!next) return null;
    const res = await firestore(sa, ":commit", {
      method: "POST",
      body: JSON.stringify({ writes: [{
        update: {
          name: `projects/${sa.project_id}/databases/(default)/documents${path}`,
          fields: { day: { stringValue: day }, used: { integerValue: String(next.used) }, tries: { integerValue: String(next.tries) } }
        },
        currentDocument: doc.ok ? { updateTime: doc.body.updateTime } : { exists: false }
      }] })
    });
    if (res.ok) return next;
    // Another request saved at the same moment: look again
    if (!["ALREADY_EXISTS", "FAILED_PRECONDITION", "ABORTED"].includes(res.error)) throw new Error(`Saving uses of ${uid}: ${res.message}`);
    await new Promise((ok) => setTimeout(ok, 50 + Math.random() * 200));
  }
  throw new Error(`Saving uses of ${uid}: too many attempts`);
}

/* Returns { left, giveBack } or { refused: "used" | "tries" } */
export async function takeUse(uid) {
  const day = today();
  let refused = "";
  const saved = await update(uid, day, ({ used, tries }) => {
    refused = used >= DAILY_LIMIT ? "used" : tries >= DAILY_TRIES ? "tries" : "";
    return refused ? null : { used: used + 1, tries: tries + 1 };
  });
  if (!saved) return { refused };
  return {
    left: DAILY_LIMIT - saved.used,
    /* keepTry: the AI did the work, but there was nothing to show for it */
    async giveBack(keepTry = false) {
      try {
        await update(uid, day, ({ used, tries }, same) => same && { used: Math.max(0, used - 1), tries: Math.max(0, tries - (keepTry ? 0 : 1)) });
      } catch (e) { console.error("Use not given back", e); }
    }
  };
}
