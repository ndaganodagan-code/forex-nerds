/* Forex Nerds — what can be bought (Nerd Pro or one signal), and what happens once it's paid */
import { grantPro, privateSignals, recordSignal, serviceAccount, signalsBoughtBy } from "./members.mjs";

export const PRODUCT = "nerd-pro-signals";

/* Signals posted on admin.html: pair, direction and end time only, never the levels.
   Anyone may read this document, so no key is needed. */
const POSTED = "https://firestore.googleapis.com/v1/projects/forexnerds-ug/databases/(default)/documents/signals/public";
/* One live signal by its id: { id, access, instrument, direction, timeframe }, or null */
export async function postedSignal(id) {
  const res = await fetch(POSTED, { signal: AbortSignal.timeout(4000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Reading the posted signals: HTTP ${res.status}`);
  for (const { mapValue } of (await res.json()).fields?.items?.arrayValue?.values || []) {
    const f = mapValue?.fields || {}, text = (k) => f[k]?.stringValue || "";
    if (text("id") === id && Number(f.ends?.integerValue ?? f.ends?.doubleValue) > Date.now()) {
      return { id, access: text("access"), instrument: text("instrument"), direction: text("direction"), timeframe: text("timeframe") };
    }
  }
  return null;
}
async function liveSignal(id) {
  const s = await postedSignal(id);
  return s && s.access === "premium" ? { id, name: [s.instrument, s.direction, s.timeframe].filter(Boolean).join(" · ") } : null;
}

/* Prices come from content.js, the same file the page uses, so a visitor
   can't change the price in their browser. */
async function content() {
  globalThis.window ??= {};
  await import("../../content.js");
  return globalThis.window.FN || {};
}
export async function forSale() {
  const pro = (await content()).nerdPro || {};
  return pro.forSale !== false && Number(pro.amount) >= 500;
}

/* What is being bought: "pro" or "signal". Returns { amount, name, metadata } or null if it isn't on sale */
export async function offer(item, signalId) {
  if (!(await forSale())) return null;
  const { nerdPro, signals = {} } = await content();
  if (item === "pro") {
    return { amount: Math.round(nerdPro.amount), name: "Nerd Pro", metadata: { item, days: String(Math.round(nerdPro.days)) } };
  }
  const amount = Math.round(Number(signals.amount)) || 0;
  const live = item === "signal" && amount >= 500 && typeof signalId === "string" ? await liveSignal(signalId) : null;
  return live && { amount, name: `Signal ${live.name}`, metadata: { item, signal: live.id, name: live.name } };
}

/* Is this one of our signals payments, and has the money arrived? */
export const isSignalsPayment = (tx) => !!tx && tx.type === "collection" && !!tx.metadata && tx.metadata.product === PRODUCT;
export const isPaid = (tx) =>
  isSignalsPayment(tx) && tx.status === "successful" && tx.currency === "UGX" && Number(tx.amount) >= Number(tx.metadata.price);

/* Gives the member what they paid for. Safe to call again for the same payment.
   Guests (while member accounts are off) have nothing to unlock. */
export async function unlock(tx) {
  const m = tx.metadata;
  if (!m.uid || !serviceAccount()) return {};
  const payment = { uid: m.uid, reference: tx.reference, amount: Number(tx.amount), currency: tx.currency, operatorTid: tx.operatorTid, mode: tx.mode };
  if (m.item !== "signal") return grantPro({ ...payment, days: Number(m.days) || 7 });
  const saved = await recordSignal({ ...payment, signal: m.signal, name: m.name });
  return saved.skipped ? saved : { signals: await levels([m.signal]) };
}

/* Entry, invalidation, target and note of the signals a member bought */
async function levels(ids) {
  if (!ids.length) return [];
  const all = await privateSignals();
  return ids.filter((id) => all[id]).map((id) => ({ ...all[id], id }));
}
export const boughtSignals = async (uid) => levels(await signalsBoughtBy(uid));

export const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
