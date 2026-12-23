/* Forex Nerds — what a signals payment buys, and what happens once it's paid */
import { grantPro, serviceAccount } from "./members.mjs";

export const PRODUCT = "nerd-pro-signals";

/* Price, days and on/off come from content.js, the same file the page uses,
   so a visitor can't change the price in their browser. */
export async function signalsOffer() {
  globalThis.window ??= {};
  await import("../../content.js");
  const s = (globalThis.window.FN && globalThis.window.FN.signals) || {};
  return {
    available: !!s.available,
    amount: Math.round(Number(s.amount)) || 0,
    days: Math.round(Number(s.proDays)) || 7
  };
}

/* Is this one of our signals payments, and has the money arrived? */
export const isSignalsPayment = (tx) => !!tx && tx.type === "collection" && !!tx.metadata && tx.metadata.product === PRODUCT;
export const isPaid = (tx) =>
  isSignalsPayment(tx) && tx.status === "successful" && tx.currency === "UGX" && Number(tx.amount) >= Number(tx.metadata.price);

/* Members get Nerd Pro switched on. Guests (before accounts exist) have nothing to unlock. */
export async function unlock(tx) {
  if (!tx.metadata.uid || !serviceAccount()) return {};
  return grantPro({
    uid: tx.metadata.uid, reference: tx.reference, days: Number(tx.metadata.days) || 7,
    amount: Number(tx.amount), currency: tx.currency, operatorTid: tx.operatorTid, mode: tx.mode
  });
}

export const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
