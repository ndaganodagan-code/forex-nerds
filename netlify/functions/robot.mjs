/* =====================================================================
   FOREXNERDS — THE ROBOTS FOR MEMBERS (robot.html): NERD SCALPER AND NERD DUO
   ---------------------------------------------------------------------
   GET  /api/robot                       { admin, can, robots: { scalper: { to, can, at }, duo: … } }
                                         can: this member may download it now. at: when its file was added, or null
   GET  /api/robot?robot=duo&file=1      the MetaTrader 5 file, only for those who can
   POST /api/robot?robot=duo { to }      the admin chooses who gets that robot: "me", "pro" or "all"
   POST /api/robot?robot=duo&file=1      the admin adds the compiled file (.ex5), or a newer one in its place
   All of them need a login. Saved in settings/robot (one field per robot), which only the server can read or write.
   The files are in the settings documents named below. Never put them in the website folder: every file there is public, and so is the code on GitHub.
   The robots trade on practice accounts only and check that themselves.
   ===================================================================== */
import { firestore, memberFromRequest, serviceAccount } from "../lib/members.mjs";
import { person } from "../lib/mailing.mjs";
import { json } from "../lib/signals.mjs";

export const config = { path: "/api/robot", method: ["GET", "POST"] };

const ROBOTS = {
  scalper: { file: "NerdScalperMembers.ex5", field: "to", doc: "robot_file" },
  duo: { file: "NerdDuoMembers.ex5", field: "duo_to", doc: "robot_file_duo" }
};
const MOST = 700000;     // a database record holds 1 MB at most
const TO = ["me", "pro", "all"];
async function read(doc) {
  const res = await firestore(serviceAccount(), `/settings/${doc}`);
  if (!res.ok && res.status !== 404) throw new Error(`Reading settings/${doc}: ${res.message || res.status}`);
  return res.body.fields || {};
}
async function save(path, fields) {
  const res = await firestore(serviceAccount(), `/settings/${path}`, { method: "PATCH", body: JSON.stringify({ fields }) });
  if (!res.ok) throw new Error(`Saving settings/${path}: ${res.message || res.status}`);
}

export default async (req) => {
  if (!["GET", "POST"].includes(req.method)) return json(405, { error: "Use GET or POST" });
  try {
    if (!serviceAccount()) return json(503, { error: "FIREBASE_SERVICE_ACCOUNT isn't set." });
    const uid = await memberFromRequest(req), me = uid && await person(uid);
    if (!me) return json(401, { error: "Please log in first." });
    const q = new URL(req.url, "https://forexnerds.online").searchParams, id = q.get("robot"), wantsFile = q.has("file");
    const robot = Object.hasOwn(ROBOTS, id ?? "") ? ROBOTS[id] : null;
    if (!robot && (req.method === "POST" || wantsFile || id !== null)) return json(400, { error: "Bad request" });

    if (req.method === "POST") {
      if (!me.admin) return json(403, { error: "Only the admin can change this." });
      if (wantsFile) {
        const file = Buffer.from(await req.arrayBuffer());
        // Compiled MetaTrader 5 programs start with "EX5"
        if (file.length < 5000 || file.length > MOST || file.toString("latin1", 0, 3) !== "EX5") return json(400, { error: `That isn't a MetaTrader 5 robot file. Choose ${robot.file}.` });
        const at = new Date().toISOString();
        await save(robot.doc, { data: { bytesValue: file.toString("base64") }, at: { timestampValue: at } });
        return json(200, { at });
      }
      const { to } = await req.json().catch(() => ({}));
      if (!TO.includes(to)) return json(400, { error: "Bad request" });
      await save(`robot?updateMask.fieldPaths=${robot.field}`, { [robot.field]: { stringValue: to } });      // the mask leaves the other robot alone
      return json(200, { to });
    }

    const settings = await read("robot");
    const about = ({ field }) => {
      const to = TO.includes(settings[field]?.stringValue) ? settings[field].stringValue : "me";       // only the admin until they open it
      return { to, can: me.admin || to === "all" || (to === "pro" && me.pro) };
    };
    if (!wantsFile) {
      const robots = Object.fromEntries(await Promise.all(Object.entries(ROBOTS).map(async ([name, r]) =>
        [name, { ...about(r), at: (await read(`${r.doc}?mask.fieldPaths=at`)).at?.timestampValue || null }])));
      return json(200, { admin: me.admin, can: Object.values(robots).some((r) => r.can), robots });
    }
    if (!about(robot).can) return json(403, { error: "This robot isn't open to your account." });
    const data = (await read(robot.doc)).data?.bytesValue;
    if (!data) return json(503, { error: "The robot file isn't ready yet." });
    return new Response(Buffer.from(data, "base64"), { headers: { "content-type": "application/octet-stream", "content-disposition": `attachment; filename="${robot.file}"`, "cache-control": "no-store" } });
  } catch (e) {
    console.error("Robot page failed:", e.message);
    return json(502, { error: "This can't be reached right now. Please try again." });
  }
};
