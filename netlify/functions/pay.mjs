/* =====================================================================
   FOREX NERDS — START A PAYMENT (Nylon Pay, Mobile Money)
   ---------------------------------------------------------------------
   POST /api/pay { reference, phone, item: "pro", amount }
   amount is the UGX price the visitor was shown. If it's no longer the
   price, nothing is charged.
   Sends the Mobile Money PIN prompt to the visitor's phone.
   See README → "Mobile Money payments" for the keys it needs.
   ===================================================================== */
import { collectPayment, nylonConfig } from "../lib/nylon.mjs";
import { memberFromRequest, serviceAccount } from "../lib/members.mjs";
import { PRODUCT, json, offer } from "../lib/signals.mjs";

export const config = {
  path: "/api/pay",
  method: "POST",
  // Stops anyone from spamming phones with payment prompts (Netlify only; see tooMany below)
  rateLimit: { windowLimit: 6, windowSize: 60, aggregateBy: ["ip", "domain"] }
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* 0772 123 456, 772123456, +256772123456 → 256772123456 */
export function ugandaNumber(input) {
  let n = String(input || "").replace(/[\s()+-]/g, "");
  if (/^0\d{9}$/.test(n)) n = "256" + n.slice(1);
  else if (/^\d{9}$/.test(n)) n = "256" + n;
  return /^256[37]\d{8}$/.test(n) ? n : null;
}

/* The same limit for hosts that ignore the rule above, such as Vercel. It is
   counted per running copy of this function, so it slows abuse down rather
   than stopping it completely. */
const LIMIT = 6, WINDOW = 60000, recent = new Map();
function tooMany(ip) {
  const now = Date.now();
  if (recent.size > 5000) recent.clear();
  const hits = (recent.get(ip) || []).filter((t) => now - t < WINDOW);
  hits.push(now); recent.set(ip, hits);
  return hits.length > LIMIT;
}

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Use POST" });
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || new URL(req.url).host;
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== host)) return json(403, { error: "Not allowed" });
  const ip = req.headers.get("x-nf-client-connection-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  if (ip && tooMany(ip)) return json(429, { error: "Too many tries. Please wait a minute and try again." });
  if (!nylonConfig()) return json(503, { error: "Mobile Money payments aren't switched on yet." });

  let body;
  try { body = await req.json(); } catch { return json(400, { error: "Bad request" }); }
  if (!body || !UUID.test(body.reference || "")) return json(400, { error: "Bad request" });
  const phoneNumber = ugandaNumber(body.phone);
  if (!phoneNumber) return json(400, { error: "Enter a Ugandan MTN or Airtel number, like 0772 123 456.", field: "phone" });

  try {
    const buying = await offer(body.item);
    if (!buying) return json(409, { error: body.item === "signal" ? "Single signals aren't sold any more. Refresh the page to get Nerd Pro, which includes them all." : "Nerd Pro isn't on sale right now." });
    if (Number(body.amount) !== buying.amount) return json(409, { error: "The price has changed. Refresh the page to see the new one. Nothing was charged." });
    const accounts = !!serviceAccount();
    const uid = accounts ? await memberFromRequest(req) : null;
    if (accounts && !uid) return json(401, { error: "Log in first, so we know who to give it to.", login: true });

    const metadata = { product: PRODUCT, price: String(buying.amount), ...buying.metadata };
    if (uid) metadata.uid = uid;
    await collectPayment({
      reference: body.reference,
      amount: buying.amount,
      currency: "UGX",
      method: "mobileMoney",
      customer: { name: "Forex Nerds member", phoneNumber },
      description: `Forex Nerds: ${buying.name}`.slice(0, 80),
      metadata
    });
    return json(200, { status: "pending" });
  } catch (e) {
    console.error("Payment start failed:", e.type || "error", e.message);
    // No answer doesn't mean no prompt: the page keeps checking this reference
    if (e.type === "unreachable" || e.type === "unverified") return json(202, { status: "unknown" });
    if (e.type === "validation" || e.type === "provider") return json(400, { error: "That number couldn't be charged. Check it and try again.", field: "phone" });
    if (e.type === "rate_limit") return json(429, { error: "Too many payments right now. Please try again in a minute." });
    return json(502, { error: "Mobile Money isn't working right now. Nothing was charged. Please try again later." });
  }
};
