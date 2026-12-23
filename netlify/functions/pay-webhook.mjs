/* =====================================================================
   FOREX NERDS — NYLON PAY WEBHOOK
   ---------------------------------------------------------------------
   Nylon Pay calls this when a payment finishes, so Nerd Pro is switched
   on even if the member closed the page before it went through.
   Address to give Nylon Pay: https://YOUR-SITE/api/pay/webhook
   ===================================================================== */
import { getTransaction, verifyWebhook } from "../lib/nylon.mjs";
import { isPaid, json, unlock } from "../lib/signals.mjs";
import { serviceAccount } from "../lib/members.mjs";
import { person, sendOnce } from "../lib/mailing.mjs";
import { receiptEmail } from "../lib/email-texts.mjs";

export const config = { path: "/api/pay/webhook", method: "POST" };

/* Emails the receipt. A problem here must not make Nylon Pay think the payment failed */
async function receipt(tx, proUntil) {
  try { await sendOnce(`receipt-${tx.reference}`, receiptEmail(tx, proUntil), await person(tx.metadata.uid)); }
  catch (e) { console.error(`Receipt for ${tx.reference} failed:`, e.message); }
}

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Use POST" });
  const raw = Buffer.from(await req.arrayBuffer());
  const event = verifyWebhook(raw, req.headers.get("x-nylon-signature"));
  if (!event) return json(401, { error: "Invalid signature" });
  const p = event.payload;
  if (event.event !== "transaction.successful" || !p || p.type !== "collection") return json(200, { ok: true });

  try {
    const tx = await getTransaction(p.reference);
    if (isPaid(tx)) {
      const got = await unlock(tx);
      if (tx.metadata.uid && serviceAccount() && !got.skipped) await receipt(tx, got.proUntil);
    }
    return json(200, { ok: true });
  } catch (e) {
    console.error(`Webhook for ${p.reference} failed, Nylon Pay will retry:`, e.message);
    return json(500, { error: "Try again" });
  }
};
