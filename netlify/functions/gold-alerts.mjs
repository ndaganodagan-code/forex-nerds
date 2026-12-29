/* =====================================================================
   FOREX NERDS — LIVE GOLD ALERTS, RECEIVING SIDE
   ---------------------------------------------------------------------
   POST /api/gold-alerts, only by the MetaTrader 5 sender (ForexNerdsGoldSender):
     { quiet: seconds since gold's price last moved, alerts: [...] }
   An alert's "next" is when the candle after it began. After a market break that is later than "at", the
   moment its candle closed. Members are told only soon after "next".
   A DAY or SCALP setup also has "close", when to close the trade that day.
   It calls every 5 minutes even without alerts, so the page can tell
   members whether the watcher is running.
   POST /api/gold-alerts?results=1, also only by the sender: { results: [...] }, how setups went. The answer is the list of
   setups that haven't ended, for it to look at next (netlify/lib/results.mjs).
   GET /api/gold-alerts, by the website:
     not logged in   { everyone } true if free members get alerts too
     logged in       the same, and if true also the alerts: { items, seen, quiet }. Nerd Pro members read them
                     from the database, which refuses free members, so this is how those see them
     ?setups=1       the admin only: { items }, the setups members can't see, for "Setups to review" (admin-setups.js)
     ?history=1      the admin only: { items }, every setup of the last three months and how it ended (admin-results.js)

   New H4, H1 and M15 alerts are also sent by app notification and email (alerts.html → Your alert settings),
   to each member the kinds and timeframes they chose on the Alerts page (M15 only if they ticked it).
   GAP, CRTENTRY, DAY, SCALP, TREND, PIN and BREAK are the named strategies (netlify/lib/strategies.mjs), on gold and nine forex pairs
   (those carry a symbol). Until the admin opens those to
   members, they are only sent to the admin and kept out of signals/gold, because every Nerd Pro member can read signals/gold.
   Those, and the ones for the admin alone (ADMIN_ONLY there), are saved in admin_setups/gold, which only the server can read.
   Saved in signals/gold, which only Nerd Pro members and the admin can read
   directly (firestore.rules). alerts.html shows it live.
   ===================================================================== */
import { createHash, timingSafeEqual } from "node:crypto";
import { firestore, memberFromRequest, serviceAccount } from "../lib/members.mjs";
import { GOLD_TFS, goldTo, person, strategiesTo, tellGold } from "../lib/mailing.mjs";
import { history, track } from "../lib/results.mjs";
import { json } from "../lib/signals.mjs";
import { SAME_DAY, STRATEGY_PRICES, adminOnly, strategyOf } from "../lib/strategies.mjs";

export const config = { path: "/api/gold-alerts", method: ["GET", "POST"] };

/* A fingerprint of the sender's key. The key itself is only in MetaTrader and can't be worked out from this. */
const KEY_SHA256 = "ebfea528bfe93ff513cdc16fc42625c611be04f6d631e65b81cd9ac03736ecf0";
const KEEP = 400, MAX_SENT = 100, MAX_RESULTS = 300, KEEP_MS = 7 * 86400000, NEWEST_MS = 5 * 60000, OLDEST_MS = 5 * 86400000;
const TELL_MS = 15 * 60000;   // older ones are catch-up after a break, so nobody is told
const TIMEFRAMES = ["M1", "M5", "M15", "H1", "H4"];
const PRICES = { CHOCH: ["level"], BOS: ["level"], SWEEP: ["level", "sweep"], CRT: ["low", "high", "sweep"], ...STRATEGY_PRICES };

const allowed = (req) => timingSafeEqual(
  createHash("sha256").update(req.headers.get("x-gold-key") || "").digest(), Buffer.from(KEY_SHA256, "hex"));

/* One alert exactly as we store it, or null if anything about it is wrong */
function clean(a, now) {
  const names = PRICES[a?.kind], at = Number(a?.at) * 1000;
  if (!names || !Object.hasOwn(PRICES, a.kind) || ![1, -1].includes(a.dir)) return null;
  if (!Number.isInteger(at) || at > now + NEWEST_MS || at < now - OLDEST_MS) return null;
  if (!names.every((n) => Number.isFinite(a[n]) && a[n] > 0 && a[n] < 1e6)) return null;
  const strategy = strategyOf(a), pair = a.symbol ? { symbol: a.symbol } : {};
  if (Object.hasOwn(STRATEGY_PRICES, a.kind)) {   // the stop must be on the losing side and the target on the winning side
    if (!strategy || (a.entry - a.stop) * a.dir <= 0 || (names.includes("target") && (a.target - a.entry) * a.dir <= 0)) return null;
    if (SAME_DAY.includes(a.kind) && !(Number.isInteger(a.close) && a.close * 1000 > at && a.close * 1000 <= at + 86400000)) return null;
  } else if (!TIMEFRAMES.includes(a.tf) || a.symbol !== undefined) return null;
  return { id: `${a.symbol ? `${a.symbol}-` : ""}${a.tf}-${a.kind}-${a.dir}-${at}`, tf: a.tf, kind: a.kind, dir: a.dir, at, ...pair, ...Object.fromEntries(names.map((n) => [n, a[n]])), ...(SAME_DAY.includes(a.kind) && { close: a.close * 1000 }), ...(strategy && { name: strategy.name, strategy: strategy.id }) };
}

/* When members could first act on it. Senders before version 1.30 don't send "next" */
const began = (a, now) => { const t = Number(a.next) * 1000; return Number.isInteger(t) && t >= Number(a.at) * 1000 && t <= now + NEWEST_MS ? t : Number(a.at) * 1000; };

/* ---------- Database format ---------- */
const pack = (v) => (typeof v === "string" ? { stringValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v });
const packItem = (o) => ({ mapValue: { fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, pack(v)])) } });
const field = (item, k) => { const v = item.mapValue?.fields?.[k] || {}; return v.stringValue ?? Number(v.integerValue ?? v.doubleValue); };

const MEMBERS = "signals/gold", ADMIN = "admin_setups/gold";
async function save(path, alerts, quiet, now) {
  const sa = serviceAccount();
  for (let attempt = 0; attempt < 4; attempt++) {
    const doc = await firestore(sa, `/${path}`);
    if (!doc.ok && doc.status !== 404) throw new Error(`Reading alerts: ${doc.message || doc.status}`);
    const old = doc.body.fields?.items?.arrayValue?.values || [], known = new Set(old.map((i) => field(i, "id")));
    const fresh = alerts.filter((a) => !known.has(a.id) && known.add(a.id));
    const items = [...fresh.map(packItem), ...old]
      .filter((i) => field(i, "at") > now - KEEP_MS)
      .sort((a, b) => field(b, "at") - field(a, "at")).slice(0, KEEP);
    const res = await firestore(sa, ":commit", {
      method: "POST",
      body: JSON.stringify({ writes: [{
        update: {
          name: `projects/${sa.project_id}/databases/(default)/documents/${path}`,
          fields: { items: { arrayValue: { values: items } }, seen: pack(now), quiet: pack(quiet) }
        },
        currentDocument: doc.ok ? { updateTime: doc.body.updateTime } : { exists: false }
      }] })
    });
    if (res.ok) return fresh;
    // Someone else saved at the same moment: look again
    if (!["ALREADY_EXISTS", "FAILED_PRECONDITION", "ABORTED"].includes(res.error)) throw new Error(`Saving alerts: ${res.message || res.status}`);
  }
  throw new Error("Saving alerts: too many attempts");
}

/* Vercel keeps the function running for this after the answer is sent, so MetaTrader doesn't wait for the notifications and emails */
async function afterwards(work) {
  const vercel = globalThis[Symbol.for("@vercel/request-context")]?.get?.();
  if (vercel?.waitUntil) vercel.waitUntil(work); else await work;
}

const itemsOf = (doc) => (doc.body?.fields?.items?.arrayValue?.values || []).map((i) => Object.fromEntries(Object.keys(i.mapValue.fields).map((k) => [k, field(i, k)])));

async function forAdmin(req, past) {
  const uid = await memberFromRequest(req);
  if (!uid || !(await person(uid))?.admin) return json(403, { error: "Admins only" });
  if (past) return json(200, { items: await history() });
  const doc = await firestore(serviceAccount(), `/${ADMIN}`);
  if (!doc.ok && doc.status !== 404) throw new Error(`Reading setups: ${doc.message || doc.status}`);
  return json(200, { items: itemsOf(doc) });
}

async function forWebsite(req) {
  try {
    if (!serviceAccount()) return json(503, { error: "FIREBASE_SERVICE_ACCOUNT isn't set." });
    const asked = new URL(req.url).searchParams;
    if (asked.has("setups") || asked.has("history")) return await forAdmin(req, asked.has("history"));
    const everyone = (await goldTo()) === "all";
    if (!everyone || !(await memberFromRequest(req))) return json(200, { everyone });
    const [doc, strategies] = await Promise.all([firestore(serviceAccount(), "/signals/gold"), strategiesTo()]);
    if (!doc.ok && doc.status !== 404) throw new Error(`Reading alerts: ${doc.message || doc.status}`);
    const f = doc.body?.fields || {}, items = itemsOf(doc);
    return json(200, { everyone, items: strategies === "all" ? items : items.filter((a) => !a.strategy), seen: Number(f.seen?.integerValue || 0), quiet: Number(f.quiet?.integerValue || 0) });
  } catch (e) {
    console.error("Showing alerts failed:", e.message);
    return json(502, { error: "Alerts can't be reached right now." });
  }
}

/* How the setups went. Kept apart from the alerts, so a problem here never stops those */
async function results(body) {
  if (!Array.isArray(body?.results) || body.results.length > MAX_RESULTS) return json(400, { error: "Bad request" });
  try {
    if (!serviceAccount()) return json(503, { error: "FIREBASE_SERVICE_ACCOUNT isn't set." });
    return new Response((await track(body.results)).join("\n"), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  } catch (e) {
    console.error("Setup results failed:", e.message);
    return json(502, { error: "Not saved. Try again." });
  }
}

export default async (req) => {
  if (req.method === "GET") return forWebsite(req);
  if (req.method !== "POST") return json(405, { error: "Use GET or POST" });
  if (!allowed(req)) return json(401, { error: "Wrong key" });
  let body;
  try { body = await req.json(); } catch { return json(400, { error: "Bad request" }); }
  if (new URL(req.url).searchParams.has("results")) return results(body);
  if (!Array.isArray(body?.alerts) || body.alerts.length > MAX_SENT) return json(400, { error: "Bad request" });
  try {
    if (!serviceAccount()) return json(503, { error: "FIREBASE_SERVICE_ACCOUNT isn't set." });
    const now = Date.now(), pairs = body.alerts.map((a) => [clean(a, now), a]).filter(([a]) => a), good = pairs.map(([a]) => a);
    const recent = new Set(pairs.filter(([, sent]) => now - began(sent, now) < TELL_MS).map(([a]) => a.id));
    if (good.length < body.alerts.length) console.warn("Gold alerts refused:", body.alerts.length - good.length);
    const quiet = Number.isFinite(body.quiet) ? Math.min(Math.max(0, Math.round(body.quiet)), 1e7) : 0;
    const hidden = good.some(strategyOf) ? good.filter((await strategiesTo()) === "me" ? strategyOf : adminOnly) : [];
    const open = await save(MEMBERS, good.filter((a) => !hidden.includes(a)), quiet, now);
    // If only the admin's list fails, they are still notified
    const own = hidden.length ? await save(ADMIN, hidden, quiet, now).catch((e) => { console.error("Admin setups:", e.message); return hidden; }) : [];
    const fresh = [...open, ...own];
    const news = fresh.filter((a) => (strategyOf(a) || GOLD_TFS.includes(a.tf)) && recent.has(a.id));
    if (news.length) await afterwards(tellGold(`gold-${news.map((a) => a.id).join("_")}`, news));
    return json(200, { saved: open.length });
  } catch (e) {
    console.error("Gold alerts failed:", e.message);
    return json(502, { error: "Not saved. Try again." });
  }
};
