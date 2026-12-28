/* Forex Nerds — POST /api/trial, by any logged-in member: starts their free Nerd Pro trial if they never had one.
   auth.js asks for it by itself. The server decides, so asking again changes nothing. */
import { memberFromRequest, serviceAccount } from "../lib/members.mjs";
import { startTrial } from "../lib/trial.mjs";
import { json } from "../lib/signals.mjs";

export const config = { path: "/api/trial", method: "POST" };

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Use POST" });
  try {
    if (!serviceAccount()) return json(503, { error: "FIREBASE_SERVICE_ACCOUNT isn't set." });
    const uid = await memberFromRequest(req);
    if (!uid) return json(401, { error: "Log in first" });
    return json(200, await startTrial(uid));
  } catch (e) {
    console.error("Trial failed:", e.message);
    return json(502, { error: "The free trial isn't working right now. Please try again later." });
  }
};
