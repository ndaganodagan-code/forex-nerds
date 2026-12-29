/* =====================================================================
   FOREXNERDS — NERD SCALPER FOR MEMBERS (robot.html)
   ---------------------------------------------------------------------
   GET  /api/robot          { to, admin, can, ready }  can: this member may download it now
   GET  /api/robot?file=1   the MetaTrader 5 file, only for those who can
   POST /api/robot { to }   the admin chooses who gets it: "me", "pro" or "all"
   POST /api/robot?file=1   the admin adds the compiled file (.ex5), or a newer one in its place
   All of them need a login. Saved in settings/robot, which only the server can read or write.
   The file is in settings/robot_file. Never put it in the website folder: every file there is public, and so is the code on GitHub.
   It trades on practice accounts only and checks that itself.
   ===================================================================== */
import { firestore, memberFromRequest, serviceAccount } from "../lib/members.mjs";
import { person } from "../lib/mailing.mjs";
import { json } from "../lib/signals.mjs";

export const config = { path: "/api/robot", method: ["GET", "POST"] };

const NAME = "NerdScalperMembers.ex5", MOST = 700000;     // a database record holds 1 MB at most
const TO = ["me", "pro", "all"];
async function robotFile(mask = "") {
  const res = await firestore(serviceAccount(), `/settings/robot_file${mask}`);
  if (!res.ok && res.status !== 404) throw new Error(`Reading the robot file: ${res.message || res.status}`);
  return res.body.fields || null;
}
async function robotTo() {
  const res = await firestore(serviceAccount(), "/settings/robot");
  if (!res.ok && res.status !== 404) throw new Error(`Reading the robot setting: ${res.message || res.status}`);
  const to = res.body.fields?.to?.stringValue;
  return TO.includes(to) ? to : "me";       // only the admin until they open it
}

export default async (req) => {
  if (!["GET", "POST"].includes(req.method)) return json(405, { error: "Use GET or POST" });
  try {
    if (!serviceAccount()) return json(503, { error: "FIREBASE_SERVICE_ACCOUNT isn't set." });
    const uid = await memberFromRequest(req), me = uid && await person(uid);
    if (!me) return json(401, { error: "Please log in first." });

    if (req.method === "POST") {
      if (!me.admin) return json(403, { error: "Only the admin can change this." });
      if (new URL(req.url, "https://forexnerds.online").searchParams.has("file")) {
        const file = Buffer.from(await req.arrayBuffer());
        // Compiled MetaTrader 5 programs start with "EX5"
        if (file.length < 5000 || file.length > MOST || file.toString("latin1", 0, 3) !== "EX5") return json(400, { error: "That isn't a MetaTrader 5 robot file. Choose NerdScalperMembers.ex5." });
        const at = new Date().toISOString();
        const res = await firestore(serviceAccount(), "/settings/robot_file", { method: "PATCH", body: JSON.stringify({ fields: { data: { bytesValue: file.toString("base64") }, at: { timestampValue: at } } }) });
        if (!res.ok) throw new Error(`Saving the robot file: ${res.message || res.status}`);
        return json(200, { at });
      }
      const { to } = await req.json().catch(() => ({}));
      if (!TO.includes(to)) return json(400, { error: "Bad request" });
      const res = await firestore(serviceAccount(), "/settings/robot?updateMask.fieldPaths=to", { method: "PATCH", body: JSON.stringify({ fields: { to: { stringValue: to } } }) });
      if (!res.ok) throw new Error(`Saving the robot setting: ${res.message || res.status}`);
      return json(200, { to });
    }

    const to = await robotTo(), can = me.admin || to === "all" || (to === "pro" && me.pro);
    if (!new URL(req.url, "https://forexnerds.online").searchParams.has("file")) {
      const file = await robotFile("?mask.fieldPaths=at");
      return json(200, { to, admin: me.admin, can, ready: !!file, at: file?.at?.timestampValue || null });
    }
    if (!can) return json(403, { error: "The robot isn't open to your account." });
    const data = (await robotFile())?.data?.bytesValue;
    if (!data) return json(503, { error: "The robot file isn't ready yet." });
    return new Response(Buffer.from(data, "base64"), { headers: { "content-type": "application/octet-stream", "content-disposition": `attachment; filename="${NAME}"`, "cache-control": "no-store" } });
  } catch (e) {
    console.error("Robot page failed:", e.message);
    return json(502, { error: "This can't be reached right now. Please try again." });
  }
};
