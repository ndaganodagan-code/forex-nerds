/* =====================================================================
   FOREX NERDS — APP NOTIFICATIONS (server side)
   ---------------------------------------------------------------------
   Sends notifications to phones and computers through each browser's own
   push service (Web Push). It is free, has no daily limit, and works with
   the website in the browser and with the installed app.

     push_devices/{id}   one per device that turned notifications on
     settings/push       the key pair that proves notifications are ours.
                         Made here the first time. If it is ever deleted,
                         every member has to turn notifications on again.
   Only the server can read or write these.
   ===================================================================== */
import { createCipheriv, createECDH, createHash, createPrivateKey, hkdfSync, randomBytes, sign } from "node:crypto";
import { firestore, serviceAccount } from "./members.mjs";
import { SITE } from "./mail.mjs";

const MAX_DEVICES = 10;        // for one member
const KEEP_S = 60 * 60;        // a phone that is off gets it if it comes back within this time
/* The push services of Chrome, Edge, Firefox and Safari. The server sends to no other address */
const SERVICES = /^(fcm\.googleapis\.com|([\w-]+\.)*(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com))$/;

const check = (res, what) => { if (!res.ok) throw new Error(`${what}: ${res.message || res.status}`); return res; };
const text = (s) => ({ stringValue: s });
const b64 = (b) => Buffer.from(b).toString("base64url"), unb64 = (s) => Buffer.from(String(s), "base64url");
const idOf = (endpoint) => createHash("sha256").update(endpoint).digest("hex").slice(0, 40);

/* ---------- Our key pair ---------- */
let keys = null;
async function ourKeys() {
  if (keys) return keys;
  const sa = serviceAccount(), read = async () => {
    const res = await firestore(sa, "/settings/push");
    return res.status === 404 ? null : check(res, "Reading the notification keys").body.fields;
  };
  let f = await read();
  if (!f) {
    const pair = createECDH("prime256v1"); pair.generateKeys();
    // A private number can be shorter than 32 bytes, so it is filled up from the front
    const secret = Buffer.concat([Buffer.alloc(32), pair.getPrivateKey()]).subarray(-32);
    const res = await firestore(sa, "/settings?documentId=push", { method: "POST", body: JSON.stringify({ fields: { public: text(b64(pair.getPublicKey())), private: text(b64(secret)) } }) });
    if (!res.ok && res.error !== "ALREADY_EXISTS") check(res, "Saving the notification keys");
    f = await read();        // if two servers made one at the same moment, both use the one that was saved
  }
  return (keys = { public: f.public.stringValue, private: f.private.stringValue });
}
export const publicKey = async () => (await ourKeys()).public;

/* ---------- One encrypted message, readable only by that device (RFC 8291) ---------- */
export function encrypt(message, { p256dh, auth }, { salt = randomBytes(16), secret } = {}) {
  const ours = createECDH("prime256v1"), theirs = unb64(p256dh);
  if (secret) ours.setPrivateKey(secret); else ours.generateKeys();
  const mine = ours.getPublicKey(), derive = (key, salted, info, size) => Buffer.from(hkdfSync("sha256", key, salted, info, size));
  const ikm = derive(ours.computeSecret(theirs), unb64(auth), Buffer.concat([Buffer.from("WebPush: info\0"), theirs, mine]), 32);
  const cipher = createCipheriv("aes-128-gcm", derive(ikm, salt, "Content-Encoding: aes128gcm\0", 16), derive(ikm, salt, "Content-Encoding: nonce\0", 12));
  const size = Buffer.alloc(5); size.writeUInt32BE(4096); size[4] = mine.length;
  return Buffer.concat([salt, size, mine, cipher.update(message), cipher.update(Buffer.from([2])), cipher.final(), cipher.getAuthTag()]);
}

/* Tells the push service who we are (RFC 8292) */
function authorization(endpoint, own) {
  const point = unb64(own.public), part = (o) => b64(JSON.stringify(o));
  const key = createPrivateKey({ format: "jwk", key: { kty: "EC", crv: "P-256", d: own.private, x: b64(point.subarray(1, 33)), y: b64(point.subarray(33)) } });
  const unsigned = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SITE })}`;
  return `vapid t=${unsigned}.${b64(sign("sha256", Buffer.from(unsigned), { key, dsaEncoding: "ieee-p1363" }))}, k=${own.public}`;
}

/* ---------- The devices ---------- */
/* What the browser gave us, or null if it isn't a real one */
export function cleanDevice(sub) {
  const endpoint = String(sub?.endpoint || ""), p256dh = String(sub?.keys?.p256dh || ""), auth = String(sub?.keys?.auth || "");
  let url; try { url = new URL(endpoint); } catch { return null; }
  if (url.protocol !== "https:" || url.port || url.username || !SERVICES.test(url.hostname) || endpoint.length > 1000) return null;
  if (unb64(auth).length !== 16 || unb64(p256dh).length !== 65 || unb64(p256dh)[0] !== 4) return null;
  try { const e = createECDH("prime256v1"); e.generateKeys(); e.computeSecret(unb64(p256dh)); } catch { return null; }   // not a point on the curve
  return { endpoint, p256dh, auth };
}
async function devices(where) {
  const res = check(await firestore(serviceAccount(), ":runQuery", { method: "POST", body: JSON.stringify({ structuredQuery: { from: [{ collectionId: "push_devices" }], ...where } }) }), "Reading devices");
  return res.body.map((r) => r.document).filter(Boolean).map((d) => ({ id: d.name.split("/").pop(), ...Object.fromEntries(["uid", "endpoint", "p256dh", "auth"].map((k) => [k, d.fields[k].stringValue])), at: Date.parse(d.fields.created_at.timestampValue) }));
}
const devicesOf = (uid) => devices({ where: { fieldFilter: { field: { fieldPath: "uid" }, op: "EQUAL", value: text(uid) } } });
/* Every device of these members */
export async function devicesFor(uids) {
  if (uids.length === 1) return devicesOf(uids[0]);
  const wanted = new Set(uids);
  return wanted.size ? (await devices({})).filter((d) => wanted.has(d.uid)) : [];
}
const forget = async (id) => check(await firestore(serviceAccount(), `/push_devices/${id}`, { method: "DELETE" }), "Removing a device");

/* A device belongs to whoever turned it on last. */
export async function addDevice(uid, d) {
  const fields = { uid: text(uid), endpoint: text(d.endpoint), p256dh: text(d.p256dh), auth: text(d.auth), created_at: { timestampValue: new Date().toISOString() } };
  check(await firestore(serviceAccount(), `/push_devices/${idOf(d.endpoint)}`, { method: "PATCH", body: JSON.stringify({ fields }) }), "Saving the device");
  const extra = (await devicesOf(uid)).sort((a, b) => b.at - a.at).slice(MAX_DEVICES);
  await Promise.all(extra.map((x) => forget(x.id)));
}
export async function removeDevice(uid, endpoint) {
  const mine = (await devicesOf(uid)).find((d) => d.endpoint === endpoint);
  if (mine) await forget(mine.id);
}
export const findDevice = async (uid, endpoint) => (await devicesOf(uid)).find((d) => d.endpoint === endpoint) || null;

/* ---------- Sending ---------- */
async function sendOne(device, notice, own) {
  const res = await fetch(device.endpoint, {
    method: "POST", redirect: "manual", signal: AbortSignal.timeout(10000),
    headers: { authorization: authorization(device.endpoint, own), "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: String(KEEP_S), urgency: "high" },
    body: encrypt(Buffer.from(JSON.stringify(notice)), device)
  });
  if (res.ok) return true;
  const why = (await res.text().catch(() => "")).slice(0, 200);
  if (res.status === 404 || res.status === 410) await forget(device.id);     // turned off, or the app was removed
  else console.error(`Notification refused by ${new URL(device.endpoint).hostname}: ${res.status} ${why}`);
  return false;
}
/* list = [{ device, notice: { title, body, tag, url, at } }]. Returns { sent, failed } */
export async function sendPush(list) {
  const own = await ourKeys(), queue = [...list];
  let sent = 0, failed = 0;
  async function worker() {
    for (let job; (job = queue.shift());) {
      try { if (await sendOne(job.device, job.notice, own)) sent++; else failed++; }
      catch (e) { failed++; console.error("Notification not sent:", e.message); }
    }
  }
  await Promise.all(Array.from({ length: Math.min(20, queue.length) }, worker));
  return { sent, failed };
}
