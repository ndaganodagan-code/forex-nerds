/* =====================================================================
   FOREX NERDS — MEMBER DATABASE, SERVER SIDE (Firebase)
   ---------------------------------------------------------------------
   Lets the payment functions check who is logged in and switch on Nerd
   Pro after a confirmed payment. Visitors can never do either themselves.

   Vercel → Settings → Environment Variables:
     FIREBASE_SERVICE_ACCOUNT   the whole JSON key file from Firebase →
                                Project settings → Service accounts.
                                This one is SECRET. Never put it in the
                                website folder.

   Data:
     profiles/{uid}         plan, pro_until, is_admin
     payments/{reference}   one per confirmed payment
     signals/pro            the levels of every Nerd Pro signal
   ===================================================================== */
import { createPublicKey, createSign, createVerify } from "node:crypto";

const CERTS = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
const DAY = 86400000;

export function serviceAccount() {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || "").trim();
  if (!raw) return null;
  const sa = JSON.parse(raw);
  if (!sa.project_id || !sa.client_email || !sa.private_key) throw new Error("FIREBASE_SERVICE_ACCOUNT is not a complete key file");
  return sa;
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const unb64 = (s) => JSON.parse(Buffer.from(s, "base64url").toString("utf8"));

/* ---------- Who is logged in? Returns the member's uid, or null ---------- */
export async function memberFromRequest(req) {
  const claims = await loginFromRequest(req);
  return claims && claims.email_verified === true ? claims.sub : null;   // not until they've tapped the link in the confirmation email
}
/* What a genuine login token says (sub, email, email_verified…), or null */
let certs = { at: 0, keys: {} };
export async function loginFromRequest(req) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const [h, p, s] = token.split(".");
  if (!h || !p || !s) return null;
  let head, claims;
  try { head = unb64(h); claims = unb64(p); } catch { return null; }

  if (head.alg !== "RS256") return null;
  if (!certs.keys[head.kid] || Date.now() - certs.at > 3600000) {
    const res = await fetch(CERTS, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`Google certificates: HTTP ${res.status}`);
    certs = { at: Date.now(), keys: await res.json() };
  }
  const cert = Object.hasOwn(certs.keys, head.kid) ? certs.keys[head.kid] : null;
  if (!cert) return null;
  const good = createVerify("RSA-SHA256").update(`${h}.${p}`).verify(createPublicKey(cert), Buffer.from(s, "base64url"));

  const project = serviceAccount().project_id, now = Date.now() / 1000;
  if (!good || claims.aud !== project || claims.iss !== `https://securetoken.google.com/${project}` || !(claims.exp > now) || !(claims.iat <= now + 300)) return null;
  return typeof claims.sub === "string" && claims.sub ? claims : null;
}

/* ---------- Database access ---------- */
const passes = {};      // one per scope
async function accessToken(sa, scope = "datastore") {
  if (passes[scope] && Date.now() < passes[scope].until) return passes[scope].token;
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: sa.client_email, scope: `https://www.googleapis.com/auth/${scope}`,
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600
  })}`;
  const assertion = `${unsigned}.${createSign("RSA-SHA256").update(unsigned).sign(sa.private_key, "base64url")}`;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    signal: AbortSignal.timeout(5000)
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`Firebase sign-in failed: ${body.error_description || res.status}`);
  passes[scope] = { token: body.access_token, until: Date.now() + (body.expires_in - 120) * 1000 };
  return passes[scope].token;
}

/* The link for a "confirm your email" (VERIFY_EMAIL) or "forgot password" (PASSWORD_RESET) email,
   or null if nobody signed up with that address. Firebase makes the link and we send it. */
export async function accountLink(requestType, email, continueUrl) {
  const sa = serviceAccount();
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${sa.project_id}/accounts:sendOobCode`, {
    method: "POST", headers: { authorization: `Bearer ${await accessToken(sa, "identitytoolkit")}`, "content-type": "application/json" },
    body: JSON.stringify({ requestType, email, continueUrl, returnOobLink: true }), signal: AbortSignal.timeout(8000)
  });
  const body = await res.json();
  if (res.ok) return body.oobLink || null;
  if (/^(EMAIL_NOT_FOUND|USER_NOT_FOUND|INVALID_EMAIL)/.test(body.error?.message || "")) return null;
  throw new Error(`Making the ${requestType} link: ${body.error?.message || res.status}`);
}

export async function firestore(sa, path, options = {}) {
  const res = await fetch(`https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents${path}`, {
    ...options,
    headers: { authorization: `Bearer ${await accessToken(sa)}`, "content-type": "application/json" },
    signal: AbortSignal.timeout(5000)
  });
  const body = await res.json();
  return { ok: res.ok, status: res.status, error: body.error && body.error.status, message: body.error && body.error.message, body };
}

/* ---------- Turn a confirmed payment into Nerd Pro time ----------
   The payment record and the new end date are saved together, and the
   record can only be created once, so one payment never counts twice.
   Returns { proUntil } or { skipped } */
export async function grantPro({ uid, reference, days, amount, currency, operatorTid, mode }) {
  const sa = serviceAccount();
  const root = `projects/${sa.project_id}/databases/(default)/documents`;
  const payPath = `/payments/${reference}`, profPath = `/profiles/${uid}`;   // both are plain ids from Nylon Pay and Firebase

  for (let attempt = 0; attempt < 4; attempt++) {
    const done = await firestore(sa, payPath);
    if (done.ok) return { proUntil: done.body.fields.pro_until.timestampValue || null };
    if (done.status !== 404) throw new Error(`Reading payment: ${done.message}`);

    const prof = await firestore(sa, profPath);
    if (!prof.ok && prof.status !== 404) throw new Error(`Reading member ${uid}: ${prof.message}`);
    const f = (prof.ok && prof.body.fields) || {};

    // Practice payments may only unlock the owner's own account
    if (mode !== "live" && !(f.is_admin && f.is_admin.booleanValue)) return { skipped: "test_payment" };

    const pro = f.plan && f.plan.stringValue === "pro";
    const current = f.pro_until && f.pro_until.timestampValue;
    const forever = pro && !current;             // Pro with no end date stays that way
    const base = Math.max(Date.now(), pro ? Date.parse(current) || 0 : 0);
    const until = forever ? { nullValue: null } : { timestampValue: new Date(base + days * DAY).toISOString() };

    // Normally only the plan changes. A member whose profile is missing gets a fresh one.
    const now = { timestampValue: new Date().toISOString() }, plan = { plan: { stringValue: "pro" }, pro_until: until };
    const profile = prof.ok
      ? { update: { name: root + profPath, fields: plan }, updateMask: { fieldPaths: ["plan", "pro_until"] }, currentDocument: { updateTime: prof.body.updateTime } }
      : { update: { name: root + profPath, fields: {
          ...plan, email: { stringValue: "" }, full_name: { stringValue: "" }, country: { stringValue: "" },
          is_admin: { booleanValue: false }, modules: { arrayValue: {} }, created_at: now, last_seen: now
        } }, currentDocument: { exists: false } };

    const res = await firestore(sa, ":commit", {
      method: "POST",
      body: JSON.stringify({ writes: [
        {
          update: { name: root + payPath, fields: {
            uid: { stringValue: uid }, amount: { integerValue: String(amount) }, currency: { stringValue: currency },
            operator_tid: { stringValue: operatorTid || "" }, mode: { stringValue: mode }, days: { integerValue: String(days) },
            item: { stringValue: "pro" }, pro_until: until, created_at: now
          } },
          currentDocument: { exists: false }
        },
        profile
      ] })
    });
    if (res.ok) return { proUntil: until.timestampValue || null };
    // Someone else saved at the same moment: look again
    if (!["ALREADY_EXISTS", "FAILED_PRECONDITION", "ABORTED"].includes(res.error)) throw new Error(`Saving payment: ${res.message}`);
  }
  throw new Error("Saving payment: too many attempts");
}

/* ---------- One signal, without Nerd Pro ----------
   The payment record is the proof of purchase. Returns { saved } or { skipped } */
export async function recordSignal({ uid, reference, signal, name, amount, currency, operatorTid, mode }) {
  const sa = serviceAccount();
  // Practice payments may only unlock signals for the owner
  if (mode !== "live") {
    const prof = await firestore(sa, `/profiles/${uid}`);
    if (!prof.ok && prof.status !== 404) throw new Error(`Reading member ${uid}: ${prof.message}`);
    if (!prof.body.fields?.is_admin?.booleanValue) return { skipped: "test_payment" };
  }
  const res = await firestore(sa, `/payments?documentId=${reference}`, {
    method: "POST",
    body: JSON.stringify({ fields: {
      uid: { stringValue: uid }, amount: { integerValue: String(amount) }, currency: { stringValue: currency },
      operator_tid: { stringValue: operatorTid || "" }, mode: { stringValue: mode },
      item: { stringValue: "signal" }, signal: { stringValue: signal }, name: { stringValue: name || "" },
      created_at: { timestampValue: new Date().toISOString() }
    } })
  });
  if (!res.ok && res.error !== "ALREADY_EXISTS") throw new Error(`Saving payment: ${res.message}`);
  return { saved: true };
}

/* Ids of the signals a member has bought */
export async function signalsBoughtBy(uid) {
  const res = await firestore(serviceAccount(), ":runQuery", {
    method: "POST",
    body: JSON.stringify({ structuredQuery: {
      from: [{ collectionId: "payments" }],
      where: { fieldFilter: { field: { fieldPath: "uid" }, op: "EQUAL", value: { stringValue: uid } } }
    } })
  });
  if (!res.ok) throw new Error(`Reading purchases of ${uid}: ${res.message || res.status}`);
  return [...new Set(res.body.map((r) => r.document?.fields?.signal?.stringValue).filter(Boolean))];
}

/* { id: { entry, stop, target, details } } */
export async function privateSignals() {
  const res = await firestore(serviceAccount(), "/signals/pro");
  if (res.status === 404) return {};
  if (!res.ok) throw new Error(`Reading signals: ${res.message}`);
  const items = res.body.fields?.items?.mapValue?.fields || {};
  return Object.fromEntries(Object.entries(items).map(([id, v]) => [id,
    Object.fromEntries(Object.entries(v.mapValue?.fields || {}).filter(([, x]) => "stringValue" in x).map(([k, x]) => [k, x.stringValue]))]));
}
