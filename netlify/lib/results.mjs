/* =====================================================================
   FOREX NERDS — HOW EACH SETUP ENDED
   ---------------------------------------------------------------------
   Every setup from the named strategies is kept here with its result, for the admin only (admin.html → Results).
   The prices come from MetaTrader: ForexNerdsGoldSender asks for the setups that haven't ended, reads what price
   did since it last looked, and sends back what happened. If the computer was off, it catches up when it is on again.

   Saved in admin_setups/history-YYYY-MM, by the month the setup came. Only the server can read those.
   state   new       not looked at yet
           waiting   price hasn't reached the entry yet
           open      the trade is running
           missed    price never reached the entry in time, so there was no trade
           won, lost
   filled, price     when and at what price the trade started
   ended, exit       when and at what price it ended. While it is open, exit is the latest price
   checked           how far the prices have been read
   r                 the result, where 1 is the amount risked. The spread is in it, overnight fees aren't
   Times are in milliseconds, UTC.
   ===================================================================== */
import { firestore, serviceAccount } from "./members.mjs";

const HOUR = 3600000, MONTHS = 3, MAX_ASKED = 300;
const OPEN = ["new", "waiting", "open"], REPORTED = ["waiting", "open", "missed", "done"];
const WAITS = { CRTENTRY: 8 * HOUR, SCALP: HOUR };      // the same as ENDS in strategies.mjs. GAP waits 20 candles, which MetaTrader counts
const SOURCES = ["/signals/gold", "/admin_setups/gold"];

/* ---------- Database format ---------- */
const pack = (v) => (typeof v === "string" ? { stringValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v });
const unpack = (i) => Object.fromEntries(Object.entries(i.mapValue.fields).map(([k, v]) => [k, v.stringValue ?? Number(v.integerValue ?? v.doubleValue)]));
const listOf = (doc) => (doc.body?.fields?.items?.arrayValue?.values || []).map(unpack);
const month = (t) => new Date(t).toISOString().slice(0, 7);
function lastMonths(now) {
  const d = new Date(now);
  return Array.from({ length: MONTHS }, (_, i) => month(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)));
}
async function read(path) {
  const doc = await firestore(serviceAccount(), path);
  if (!doc.ok && doc.status !== 404) throw new Error(`Reading ${path}: ${doc.message || doc.status}`);
  return doc;
}

export async function history(now = Date.now()) {
  const docs = await Promise.all(lastMonths(now).map((m) => read(`/admin_setups/history-${m}`)));
  return docs.flatMap(listOf).sort((a, b) => b.at - a.at);
}

/* ---------- One report from MetaTrader, put into the setup it belongs to. False if it can't be right ---------- */
export function apply(a, x, now) {
  const t = (v) => (Number.isInteger(v) && v * 1000 >= a.at && v * 1000 <= now + 5 * 60000 ? v * 1000 : null);
  const p = (v) => (Number.isFinite(v) && v > 0 && v < 1e6 ? v : null);
  if (!OPEN.includes(a.state) || !REPORTED.includes(x?.state)) return false;
  const checked = t(x.checked), filled = t(x.filled), ended = t(x.ended), price = p(x.price), exit = p(x.exit);
  if (!checked || checked < (a.checked || 0)) return false;
  if (x.state === "waiting" || x.state === "missed") {
    if (a.state === "open") return false;
    return Object.assign(a, { state: x.state, checked }, x.state === "missed" && { ended: ended || checked });
  }
  if (!filled || !price || !exit || (price - a.stop) * a.dir <= 0 || (x.state === "done" && !ended)) return false;
  const r = Math.round(((exit - price) / (price - a.stop)) * 1000) / 1000;
  return Object.assign(a, { state: x.state === "open" ? "open" : r > 0 ? "won" : "lost", checked, filled, price, exit, r }, ended && { ended });
}

/* What MetaTrader needs for one setup: id|symbol|kind|tf|dir|entry|stop|target|at|until|close|filled|price|checked, times in seconds.
   until: when a waiting entry ends, 0 if MetaTrader counts the candles. close: when a day trade ends, 0 for the others */
export const line = (a) => [a.id, a.symbol || "", a.kind, a.tf, a.dir, a.entry, a.stop, a.target || 0, a.at / 1000,
  a.kind in WAITS ? (a.at + WAITS[a.kind]) / 1000 : 0, (a.close || 0) / 1000, (a.filled || 0) / 1000, a.price || 0, (a.checked || a.at) / 1000].join("|");

/* Takes in the new setups and the reports, and returns the setups that haven't ended, one per line */
export async function track(reports, now = Date.now()) {
  const sa = serviceAccount(), months = lastMonths(now), root = `projects/${sa.project_id}/databases/(default)/documents`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const [sources, docs] = await Promise.all([Promise.all(SOURCES.map(read)), Promise.all(months.map((m) => read(`/admin_setups/history-${m}`)))]);
    const books = months.map((m, i) => ({ m, doc: docs[i], items: listOf(docs[i]), changed: false }));
    const known = new Map(books.flatMap((b) => b.items.map((a) => [a.id, [a, b]])));
    for (const a of sources.flatMap(listOf)) {
      const b = a.strategy && !known.has(a.id) && books.find((x) => x.m === month(a.at));
      if (!b) continue;
      const item = { ...a, state: "new" };
      b.items.push(item); known.set(a.id, [item, b]); b.changed = true;
    }
    let refused = 0;
    for (const x of reports) {
      const [a, b] = known.get(x?.id) || [];
      if (a && apply(a, x, now)) b.changed = true; else refused++;
    }
    if (refused) console.warn("Setup results refused:", refused);
    const writes = books.filter((b) => b.changed).map((b) => ({
      update: { name: `${root}/admin_setups/history-${b.m}`, fields: { items: { arrayValue: { values: b.items.map((o) => ({ mapValue: { fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, pack(v)])) } })) } } } },
      currentDocument: b.doc.ok ? { updateTime: b.doc.body.updateTime } : { exists: false }
    }));
    if (writes.length) {
      const res = await firestore(sa, ":commit", { method: "POST", body: JSON.stringify({ writes }) });
      if (!res.ok) {
        // Someone else saved at the same moment: look again
        if (["ALREADY_EXISTS", "FAILED_PRECONDITION", "ABORTED"].includes(res.error)) continue;
        throw new Error(`Saving results: ${res.message || res.status}`);
      }
    }
    // The ones not looked at for longest first
    return books.flatMap((b) => b.items).filter((a) => OPEN.includes(a.state)).sort((a, b) => (a.checked || 0) - (b.checked || 0)).slice(0, MAX_ASKED).map(line);
  }
  throw new Error("Saving results: too many attempts");
}
