/* =====================================================================
   FOREX NERDS — TURNING APP NOTIFICATIONS ON AND OFF
   ---------------------------------------------------------------------
   POST /api/push, by any logged-in member, for the device they are on:
     { action: "key" }                     the key their browser needs first
     { action: "on", device }              what the browser gave back
     { action: "off", endpoint }
     { action: "test", endpoint }          an example, to that device only
   Free members get news, new signals (without prices) and receipts. Alerts are part of Nerd Pro.
   Which alerts they get is chosen on the Alerts page (netlify/functions/emails.mjs).
   ===================================================================== */
import { memberFromRequest, serviceAccount } from "../lib/members.mjs";
import { person } from "../lib/mailing.mjs";
import { addDevice, cleanDevice, findDevice, publicKey, removeDevice, sendPush } from "../lib/push.mjs";
import { json } from "../lib/signals.mjs";

export const config = { path: "/api/push", method: "POST" };

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Use POST" });
  let body;
  try { body = await req.json(); } catch { return json(400, { error: "Bad request" }); }
  try {
    if (!serviceAccount()) return json(503, { error: "FIREBASE_SERVICE_ACCOUNT isn't set." });
    const uid = await memberFromRequest(req), me = uid && await person(uid), action = body?.action;
    if (!me) return json(401, { error: "Log in first" });
    if (action === "off") { await removeDevice(uid, String(body.endpoint)); return json(200, { on: false }); }
    if (action === "key") return json(200, { key: await publicKey() });
    if (action === "on") {
      const device = cleanDevice(body.device);
      if (!device) return json(400, { error: "This browser's notifications aren't supported" });
      await addDevice(uid, device);
      return json(200, { on: true });
    }
    if (action === "test") {
      const device = await findDevice(uid, String(body.endpoint));
      if (!device) return json(404, { error: "Notifications are off on this device" });
      const { sent } = await sendPush([{ device, notice: { title: "Test from ForexNerds", body: "Notifications work on this device.", tag: `test-${Date.now()}`, at: Date.now(), url: "/alerts.html" } }]);
      return sent ? json(200, { sent }) : json(502, { error: "The test didn't go through" });
    }
    return json(400, { error: "Bad request" });
  } catch (e) {
    console.error("Notifications failed:", e.message);
    return json(502, { error: "Notifications aren't working right now. Please try again later." });
  }
};
