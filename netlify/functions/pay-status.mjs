/* =====================================================================
   FOREX NERDS — PAYMENT STATUS
   ---------------------------------------------------------------------
   GET /api/pay/status             is Mobile Money switched on, and which country is the visitor in?
   GET /api/pay/status?ref=<id>    has this payment gone through?
   GET /api/pay/status?mine=1      signals this member has bought
   The answer always comes from Nylon Pay itself, never from the browser.
   ===================================================================== */
import { getTransaction, nylonConfig } from "../lib/nylon.mjs";
import { memberFromRequest, serviceAccount } from "../lib/members.mjs";
import { boughtSignals, forSale, isPaid, isSignalsPayment, json, unlock } from "../lib/signals.mjs";

export const config = { path: "/api/pay/status", method: "GET" };

const REASONS = {
  insufficient_balance: "There wasn't enough money on that number.",
  customer_timeout: "The PIN wasn't entered in time.",
  prompt_expired: "The PIN wasn't entered in time.",
  pin_invalid: "The PIN was wrong.",
  invalid_number: "That number isn't registered for Mobile Money.",
  limit_exceeded: "That number has reached its Mobile Money limit.",
  cancelled: "The payment was cancelled."
};

export default async (req) => {
  if (req.method !== "GET") return json(405, { error: "Use GET" });
  const cfg = nylonConfig();
  const query = new URL(req.url).searchParams, ref = query.get("ref");

  if (query.has("mine")) {
    try {
      const uid = serviceAccount() && await memberFromRequest(req);
      return json(200, { signals: uid ? await boughtSignals(uid) : [] });
    } catch (e) {
      console.error("Couldn't list bought signals:", e.message);
      return json(502, { signals: [] });
    }
  }

  if (!ref) {
    let accounts = false;
    try { accounts = !!serviceAccount(); } catch (e) { console.error(e.message); return json(200, { ok: false }); }
    return json(200, { ok: !!cfg && await forSale(), mode: cfg ? cfg.mode : "none", accounts, country: req.headers.get("x-vercel-ip-country") || "" });
  }
  if (!cfg) return json(503, { error: "not_configured" });

  let tx;
  try {
    tx = await getTransaction(ref);
  } catch (e) {
    if (e.type === "not_found") return json(404, { status: "not_found" });
    console.error("Payment check failed:", e.type || "error", e.message);
    return json(502, { status: "unknown" });
  }
  if (!isSignalsPayment(tx)) return json(404, { status: "not_found" });

  try {
    if (tx.metadata.uid && tx.metadata.uid !== await memberFromRequest(req)) return json(401, { status: "login" });
  } catch (e) {
    console.error("Login check failed:", e.message);
    return json(502, { status: "unknown" });
  }

  if (tx.status === "failed" || tx.status === "cancelled") {
    console.warn(`Payment ${tx.reference} ${tx.status}:`, tx.failureCode || "no code", tx.failureReason || "");
    return json(200, { status: "failed", reason: REASONS[tx.failureCode] || (tx.status === "cancelled" ? REASONS.cancelled : "The payment didn't go through.") });
  }
  if (!isPaid(tx)) return json(200, { status: "pending", delayed: !!tx.delayed });

  let pro = {};
  try {
    pro = await unlock(tx);
  } catch (e) {
    // The money arrived, so say so. The webhook tries again.
    console.error(`PAID BUT NOT UNLOCKED ${tx.reference}:`, e.message);
    pro = { failed: true };
  }
  return json(200, {
    status: "paid", mode: tx.mode, amount: Number(tx.amount), currency: tx.currency,
    receipt: tx.operatorTid || "", proUntil: pro.proUntil || null, unlocked: "proUntil" in pro || "signals" in pro,
    item: tx.metadata.item || "pro", name: tx.metadata.name || "", signals: pro.signals || []
  });
};
