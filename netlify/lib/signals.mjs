/* Forex Nerds — what can be bought (Nerd Pro), and what happens once it's paid */
import { grantPro, privateSignals, recordSignal, serviceAccount, signalsBoughtBy } from "./members.mjs";

export const PRODUCT = "nerd-pro-signals";

/* Signals posted on admin.html: pair, direction and end time only, never the levels.
   Anyone may read this document, so no key is needed. */
const POSTED = "https://firestore.googleapis.com/v1/projects/forexnerds-ug/databases/(default)/documents/signals/public";
/* Older signals were saved as Bullish or Bearish */
const SIDES = { Bullish: "Buy", Bearish: "Sell" };
/* One live signal by its id: { id, access, instrument, direction, timeframe }, or null */
export async function postedSignal(id) {
  const res = await fetch(POSTED, { signal: AbortSignal.timeout(4000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Reading the posted signals: HTTP ${res.status}`);
  for (const { mapValue } of (await res.json()).fields?.items?.arrayValue?.values || []) {
    const f = mapValue?.fields || {}, text = (k) => f[k]?.stringValue || "";
    if (text("id") === id && Number(f.ends?.integerValue ?? f.ends?.doubleValue) > Date.now()) {
      return { id, access: text("access"), instrument: text("instrument"), direction: SIDES[text("direction")] || text("direction"), timeframe: text("timeframe") };
    }
  }
  return null;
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
  return pro.forSale !== false && Object.keys(pro.countries || {}).length > 0;
}

/* The country being paid from, as listed in content.js, or null */
export async function payCountry(code) {
  const all = (await content()).nerdPro?.countries || {};
  return Object.hasOwn(all, code) ? all[code] : null;
}

/* 0772 123 456, 772123456, +256772123456 → 256772123456, or null if it isn't a number from there */
export function phoneIn(country, input) {
  let n = String(input || "").replace(/[\s()+.-]/g, "").replace(/^00/, "");
  if (n.startsWith(country.dial) && n.length > 10) n = n.slice(country.dial.length);
  if (!country.number.test(n)) n = n.replace(/^0/, "");
  return country.number.test(n) ? country.dial + n : null;
}

/* What is being bought: { amount, currency, name, metadata }, or null if it isn't on sale.
   country comes from payCountry().
   Single signals were sold until 28 Dec 2026. unlock() and boughtSignals() below
   still serve those, so nobody loses what they paid for. */
export async function offer(item, country) {
  if (item !== "pro" || !(await forSale())) return null;
  const { nerdPro } = await content();
  return { amount: Math.round(country.amount), currency: country.currency, name: "Nerd Pro", metadata: { item, days: String(Math.round(nerdPro.days)) } };
}

/* Is this one of our signals payments, and has the money arrived? */
export const isSignalsPayment = (tx) => !!tx && tx.type === "collection" && !!tx.metadata && tx.metadata.product === PRODUCT;
/* Payments started before 28 Dec 2026 were all in shillings and don't name their currency */
export const isPaid = (tx) =>
  isSignalsPayment(tx) && tx.status === "successful" && tx.currency === (tx.metadata.currency || "UGX") && Number(tx.amount) >= Number(tx.metadata.price);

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
