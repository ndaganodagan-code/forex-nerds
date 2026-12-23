/* Forex Nerds — who gets emails, and the record of what was sent.
     settings/email        on: true once the admin has switched emails on
     emails/{id}           one per mailing (a signal or an announcement), so none goes out twice
     emails_once/{id}      one per welcome, receipt or reminder
     email_optout/{uid}    members who pressed "Stop these emails"
   Only the server can read or write these. */
import { firestore, serviceAccount } from "./members.mjs";
import { mailConfig, sendMail } from "./mail.mjs";

const check = (res, what) => { if (!res.ok) throw new Error(`${what}: ${res.message || res.status}`); return res; };
const query = async (structuredQuery, what) =>
  check(await firestore(serviceAccount(), ":runQuery", { method: "POST", body: JSON.stringify({ structuredQuery }) }), what)
    .body.map((r) => r.document).filter(Boolean);
const idOf = (doc) => doc.name.split("/").pop();
const num = (n) => ({ integerValue: String(n) });

export async function person(uid) {
  const res = await firestore(serviceAccount(), `/profiles/${uid}`);
  if (res.status === 404) return null;
  const f = check(res, "Reading member").body.fields || {};
  return { uid, email: f.email?.stringValue || "", name: f.full_name?.stringValue || "", admin: f.is_admin?.booleanValue === true, joined: f.created_at?.timestampValue };
}

/* "pro": everyone with active Nerd Pro. "all": every member. Never anyone who stopped the emails. */
export async function audience(who) {
  const [members, out] = await Promise.all([
    query({ from: [{ collectionId: "profiles" }], ...(who === "pro" && { where: { fieldFilter: { field: { fieldPath: "plan" }, op: "EQUAL", value: { stringValue: "pro" } } } }) }, "Reading members"),
    query({ from: [{ collectionId: "email_optout" }] }, "Reading stopped emails")
  ]);
  const stopped = new Set(out.map(idOf));
  return members.map((d) => ({ uid: idOf(d), email: d.fields.email?.stringValue || "", name: d.fields.full_name?.stringValue || "", until: d.fields.pro_until?.timestampValue }))
    .filter((m) => m.email && !stopped.has(m.uid) && (who === "all" || !m.until || Date.parse(m.until) > Date.now()));   // no end date = Pro for good
}

export async function isOn() {
  const res = await firestore(serviceAccount(), "/settings/email");
  return res.status === 404 ? false : check(res, "Reading email settings").body.fields?.on?.booleanValue === true;
}
export async function setOn(on) {
  check(await firestore(serviceAccount(), "/settings/email", { method: "PATCH", body: JSON.stringify({ fields: { on: { booleanValue: on } } }) }), "Saving email settings");
}

/* ---------- The record of each mailing ---------- */
export async function claim(where, id) {      // false if this one was already emailed
  const res = await firestore(serviceAccount(), `/${where}?documentId=${id}`, {
    method: "POST", body: JSON.stringify({ fields: { sent: num(0), failed: num(0), created_at: { timestampValue: new Date().toISOString() } } })
  });
  if (res.error === "ALREADY_EXISTS") return false;
  check(res, "Saving the mailing");
  return true;
}
export async function release(where, id) { check(await firestore(serviceAccount(), `/${where}/${id}`, { method: "DELETE" }), "Clearing the mailing"); }
export async function record(id, { sent, failed }) {
  check(await firestore(serviceAccount(), `/emails/${id}?updateMask.fieldPaths=sent&updateMask.fieldPaths=failed`, {
    method: "PATCH", body: JSON.stringify({ fields: { sent: num(sent), failed: num(failed) } })
  }), "Saving the mailing");
}
export async function mailings() {     // { id: { sent, failed } }
  const docs = await query({ from: [{ collectionId: "emails" }], orderBy: [{ field: { fieldPath: "created_at" }, direction: "DESCENDING" }], limit: 50 }, "Reading mailings");
  return Object.fromEntries(docs.map((d) => [idOf(d), { sent: Number(d.fields.sent.integerValue), failed: Number(d.fields.failed.integerValue) }]));
}

export async function setStopped(uid, stopped) {
  check(await firestore(serviceAccount(), `/email_optout/${uid}`, stopped
    ? { method: "PATCH", body: JSON.stringify({ fields: { at: { timestampValue: new Date().toISOString() } } }) }
    : { method: "DELETE" }), "Saving the member's email choice");
}

/* One automatic email to one member, never twice. It never throws, because an email must not
   get in the way of what caused it, such as a payment. */
export async function sendOnce(id, content, to) {
  try {
    if (!mailConfig() || !to?.email || !(await isOn()) || !(await claim("emails_once", id))) return;
    if (!(await sendMail(content, [to])).sent) await release("emails_once", id);
  } catch (e) { console.error(`Email ${id} failed:`, e.message); }
}
