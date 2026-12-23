/* =====================================================================
   FOREX NERDS — IS THIS VISITOR A NERD PRO MEMBER? (server side)
   ---------------------------------------------------------------------
   Reads the member's own profile from the database, using the login the
   page sent. Firebase refuses a forged or expired login, and members can't
   change their own plan (see firestore.rules), so this can't be faked from
   the browser. It needs no secret key.

   Returns "pro", "free" or "login" (not logged in, or the login ended).
   Throws if the database can't be reached.
   ===================================================================== */
const PROJECT = "forexnerds-ug"; // the same project as in firebase-config.js

/* The member's id inside the login token. Firebase checks the token itself. */
function uidOf(token) {
  try {
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    return claims.aud === PROJECT && /^[\w-]{1,128}$/.test(claims.sub) ? claims.sub : null;
  } catch { return null; }
}

export async function membership(req) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const uid = uidOf(token);
  if (!uid) return "login";

  const res = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/profiles/${uid}`, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000)
  });
  if (res.status === 401 || res.status === 403) return "login";
  if (res.status === 404) return "free"; // logged in, but no profile yet
  if (!res.ok) throw new Error(`Reading the member's profile: HTTP ${res.status}`);

  const f = (await res.json()).fields || {};
  if (f.is_admin?.booleanValue === true) return "pro";
  if (f.plan?.stringValue !== "pro") return "free";
  const until = f.pro_until?.timestampValue; // no end date = Pro for good
  return !until || Date.parse(until) > Date.now() ? "pro" : "free";
}
