/* =====================================================================
   FOREX NERDS — NYLON PAY WEBHOOK
   ---------------------------------------------------------------------
   Nylon Pay calls this when a payment finishes, so Nerd Pro is switched
   on even if the member closed the page before it went through.
   Address to give Nylon Pay: https://YOUR-SITE/api/pay/webhook
   ===================================================================== */
import { getTransaction, verifyWebhook } from "../lib/nylon.mjs";
import { isPaid, json, unlock } from "../lib/signals.mjs";

export const config = { path: "/api/pay/webhook", method: "POST" };

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Use POST" });
  const raw = Buffer.from(await req.arrayBuffer());
  const event = verifyWebhook(raw, req.headers.get("x-nylon-signature"));
  if (!event) return json(401, { error: "Invalid signature" });
  const p = event.payload;
  if (event.event !== "transaction.successful" || !p || p.type !== "collection") return json(200, { ok: true });

  try {
    const tx = await getTransaction(p.reference);
    if (isPaid(tx)) await unlock(tx);
    return json(200, { ok: true });
  } catch (e) {
    console.error(`Webhook for ${p.reference} failed, Nylon Pay will retry:`, e.message);
    return json(500, { error: "Try again" });
  }
};
