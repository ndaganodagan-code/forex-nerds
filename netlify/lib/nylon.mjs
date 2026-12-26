/* =====================================================================
   FOREX NERDS — NYLON PAY CLIENT (server only)
   ---------------------------------------------------------------------
   Talks to https://api.nylonpay.com the same way Nylon Pay's own SDK
   (@nile-squad/nylonpay-ts) does: every request is signed, and every
   answer is checked, so nobody can fake a "paid" reply.

   Vercel → Settings → Environment Variables:
     NYLONPAY_API_KEY          starts npk_
     NYLONPAY_API_SECRET       starts nps_
     NYLONPAY_MODE             "live" when the keys take real money. Their
                               keys look the same as practice ones, so we
                               have to say it here. Leave it out for practice.
     NYLONPAY_WEBHOOK_SECRET   from Nylon Pay → Webhooks
   ===================================================================== */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import os from "node:os";

const API = "https://api.nylonpay.com/api/services";
const WEBHOOK_TOLERANCE_MS = 5 * 60 * 1000;

const FINGERPRINT = createHash("sha256")
  .update([`type:${os.type()}`, `platform:${os.platform()}`, `arch:${os.arch()}`, `release:${os.release()}`, `hostname:${os.hostname()}`].join("|"))
  .digest("hex");

export function nylonConfig() {
  const apiKey = (process.env.NYLONPAY_API_KEY || "").trim();
  const apiSecret = (process.env.NYLONPAY_API_SECRET || "").trim();
  if (!apiKey.startsWith("npk_") || !apiSecret.startsWith("nps_")) return null;
  const live = apiKey.startsWith("npk_live_") || (!apiKey.startsWith("npk_test_") && (process.env.NYLONPAY_MODE || "").trim().toLowerCase() === "live");
  return { apiKey, apiSecret, mode: live ? "live" : "test" };
}

/* Same JSON for both sides: keys sorted, no spaces (RFC 8785) */
function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, x]) => [k, sortKeys(x)]));
  }
  return v;
}
const hmac = (secret, data) => createHmac("sha256", secret).update(data).digest("hex");
function sameHex(given, expected) {
  return /^[0-9a-f]{64}$/.test(given || "") && timingSafeEqual(Buffer.from(given, "hex"), Buffer.from(expected, "hex"));
}

export class NylonError extends Error {
  /* type: auth | validation | limit | rate_limit | account | provider | duplicate | not_found | internal | unreachable */
  constructor(message, type) { super(message); this.type = type; }
}

async function call(action, input, timeoutMs) {
  const cfg = nylonConfig();
  if (!cfg) throw new NylonError("Nylon Pay keys are not set", "auth");

  const payload = { ...input, _fingerprint: FINGERPRINT };
  const nonce = randomBytes(16).toString("hex");
  const timestamp = Date.now().toString();
  const signature = hmac(cfg.apiSecret, `${FINGERPRINT}.${nonce}.${timestamp}.${JSON.stringify(sortKeys(payload))}`);

  let res, body;
  try {
    res = await fetch(API, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-nylon-key": cfg.apiKey,
        "x-nylon-nonce": nonce,
        "x-nylon-signature": signature,
        "x-nylon-timestamp": timestamp
      },
      body: JSON.stringify({ intent: "execute", service: "sdk", action, payload }),
      signal: AbortSignal.timeout(timeoutMs)
    });
    body = await res.json();
  } catch (e) {
    throw new NylonError(`Nylon Pay did not answer: ${e.message}`, "unreachable");
  }

  if (!res.ok || !body || body.status !== true) {
    const raw = String((body && body.message) || `HTTP ${res.status}`);
    const tag = /\s*--\s*error-type:\s*([a-z_]+)/i.exec(raw);
    throw new NylonError(tag ? raw.slice(0, tag.index) : raw, tag ? tag[1].toLowerCase() : res.status >= 500 ? "unreachable" : "internal");
  }

  const { _responseSignature, ...signed } = body.data || {};
  if (!sameHex(_responseSignature, hmac(cfg.apiSecret, JSON.stringify(sortKeys(signed)))) || signed._requestNonce !== nonce) {
    throw new NylonError("The reply from Nylon Pay could not be verified", "unverified");
  }
  const { _requestNonce, ...data } = signed;
  return data;
}

/* Sends the Mobile Money prompt. Re-sending the same reference never charges twice.
   Nylon Pay can hold a real payment open for over a minute before it answers, so
   wait nearly as long as their own SDK does (90 seconds). Hanging up early loses it. */
export const collectPayment = (input) => call("sdk-collect-payment", input, 85000);

/* The full record, including the metadata we attached when the payment started. */
export const getTransaction = (reference) => call("sdk-get-transaction", { reference }, 15000);

/* Checks that a webhook really came from Nylon Pay and is recent. rawBody = Buffer. */
export function verifyWebhook(rawBody, signature) {
  const secret = (process.env.NYLONPAY_WEBHOOK_SECRET || "").trim();
  if (!secret || !sameHex(signature, hmac(secret, rawBody))) return null;
  let event;
  try { event = JSON.parse(rawBody.toString("utf8")); } catch { return null; }
  const raw = event && event.timestamp;
  const n = Number(raw);
  const at = raw !== "" && Number.isFinite(n) ? (n < 1e12 ? n * 1000 : n) : Date.parse(raw);
  return Math.abs(Date.now() - at) <= WEBHOOK_TOLERANCE_MS ? event : null;
}
