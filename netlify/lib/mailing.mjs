/* Forex Nerds — who gets emails, and the record of what was sent.
     settings/email        on: true once the admin has switched emails on
                           gold: who gets gold alerts: "off", "me" (the admin, also if not set), "pro" or "all" (every member)
                           strategies: who can choose the named strategies: "me" (the admin, also if not set), "pro" or "all"
     emails/{id}           one per mailing (a signal or an announcement), so none goes out twice
     emails_gold/{id}      one per gold alert email. main: how many of them count for MAIN_DAY
     pushes/{id}           one per alert, signal, announcement, receipt or reminder sent as an app notification (the devices are in push.mjs)
     emails_once/{id}      one per welcome, receipt or reminder
     email_links/{id}      how many confirmation and password emails were asked for: per address and hour, and per day
     email_optout/{uid}    members who turned emails off on the Alerts page, or pressed "Stop these emails". They still get notifications
     gold_optout/{uid}     the same, for gold alerts only
     gold_choice/{uid}     instruments, kinds and tfs: the alerts a member chose. Without one: every kind, on H4 and H1
                           strategies: the named strategies they ticked. None unless they did. The admin has them all, whatever is saved
   Only the server can read or write these. */
import { createHash } from "node:crypto";
import { firestore, serviceAccount } from "./members.mjs";
import { goldEmail, goldNotice, toNotice } from "./email-texts.mjs";
import { mailConfig, sendMail } from "./mail.mjs";
import { devicesFor, sendPush } from "./push.mjs";
import { STRATEGIES, adminOnly, strategyOf } from "./strategies.mjs";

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
  return { uid, email: f.email?.stringValue || "", name: f.full_name?.stringValue || "", admin: f.is_admin?.booleanValue === true, joined: f.created_at?.timestampValue,
    pro: f.plan?.stringValue === "pro" && (!f.pro_until?.timestampValue || Date.parse(f.pro_until.timestampValue) > Date.now()) };
}

/* "pro": everyone with active Nerd Pro, the free trial too. "all": every member. trial: their Nerd Pro is the free trial (trial.mjs) */
async function members(who) {
  const docs = await query({ from: [{ collectionId: "profiles" }], ...(who === "pro" && { where: { fieldFilter: { field: { fieldPath: "plan" }, op: "EQUAL", value: { stringValue: "pro" } } } }) }, "Reading members");
  return docs.map((d) => ({ uid: idOf(d), email: d.fields.email?.stringValue || "", name: d.fields.full_name?.stringValue || "", until: d.fields.pro_until?.timestampValue,
    pro: d.fields.plan?.stringValue === "pro" && (!d.fields.pro_until?.timestampValue || Date.parse(d.fields.pro_until.timestampValue) > Date.now()),
    trial: !!d.fields.pro_until?.timestampValue && d.fields.trial_until?.timestampValue === d.fields.pro_until.timestampValue }))   // no end date = Pro for good
    .filter((m) => who === "all" || m.pro);
}
const whoStopped = async (list) => new Set((await query({ from: [{ collectionId: list }] }, "Reading stopped emails")).map(idOf));
/* mail: false for anyone who turned emails off. They still get notifications on the devices where they turned those on */
export async function audience(who) {
  const [people, stopped] = await Promise.all([members(who), whoStopped("email_optout")]);
  return people.map((m) => ({ ...m, mail: !!m.email && !stopped.has(m.uid) }));
}

/* A new signal goes to every member as a notification, and by email while Resend's 100 free emails a day last.
   Paying members' emails go first, then trials. Past the limit, the rest get only the notification. */
const paid = (m) => m.pro && !m.trial;
const SIGNAL_DAY = 90;     // leaves a little for receipts and login emails
export async function signalAudience() {
  const [people, used] = await Promise.all([audience("all"), sentToday()]);
  let room = SIGNAL_DAY - used.all - people.filter((m) => m.mail && paid(m)).length;
  return [...people].sort((a, b) => b.pro - a.pro).map((m) => ({ ...m, mail: m.mail && (paid(m) || room-- > 0) }));
}

async function settings() {
  const res = await firestore(serviceAccount(), "/settings/email");
  return res.status === 404 ? {} : check(res, "Reading email settings").body.fields || {};
}
const saveSetting = async (name, value) =>     // the mask leaves the other settings alone
  check(await firestore(serviceAccount(), `/settings/email?updateMask.fieldPaths=${name}`, { method: "PATCH", body: JSON.stringify({ fields: { [name]: value } }) }), "Saving email settings");
export const isOn = async () => (await settings()).on?.booleanValue === true;
export const setOn = (on) => saveSetting("on", { booleanValue: on });

/* ---------- Gold alerts ---------- */
export const GOLD_TO = ["off", "me", "pro", "all"];
export const goldTo = async () => { const to = (await settings()).gold?.stringValue; return GOLD_TO.includes(to) ? to : "me"; };
export const setGoldTo = (to) => saveSetting("gold", { stringValue: to });
/* While this is "me", members see nothing of the strategies: not on the Alerts page, not by email. Free members see them only if both settings are "all" */
export const STRATEGIES_TO = ["me", "pro", "all"];
export const strategiesTo = async () => { const to = (await settings()).strategies?.stringValue; return STRATEGIES_TO.includes(to) ? to : "me"; };
export const setStrategiesTo = (to) => saveSetting("strategies", { stringValue: to });

/* What members can choose from. Gold is the only instrument watched for chart patterns. Members are told about these timeframes only. M15 is off until a member ticks it */
export const INSTRUMENTS = ["XAUUSD"], GOLD_KINDS = ["CRT", "CHOCH", "BOS", "SWEEP"], GOLD_TFS = ["H4", "H1", "M15"];
const MAIN_TFS = ["H4", "H1"], isMain = (a) => MAIN_TFS.includes(a.tf) && !a.symbol;   // forex waits like M15 when the daily limit is close
const texts = (f) => (f?.arrayValue?.values || []).map((v) => v.stringValue);
/* A list the member never saved keeps its default. Members who saved before the strategies existed have none */
const DEFAULTS = { instruments: ["XAUUSD"], kinds: GOLD_KINDS, tfs: MAIN_TFS, strategies: [] };
const toChoice = (fields) => Object.fromEntries(Object.entries(DEFAULTS).map(([name, usual]) => [name, fields?.[name] ? texts(fields[name]) : usual]));
/* A strategy has its own instrument and timeframe, so only its own tick counts */
const wants = (choice, a) => (strategyOf(a) ? choice.strategies.includes(strategyOf(a).id) : choice.instruments.includes("XAUUSD") && choice.kinds.includes(a.kind) && choice.tfs.includes(a.tf));
const read = async (path) => { const res = await firestore(serviceAccount(), path); return res.status === 404 ? null : check(res, "Reading the member's email choice").body.fields || {}; };
const EVERY = STRATEGIES.filter((s) => s.live).map((s) => s.id);      // what the admin always has
/* stopped: "all" if they stopped every email, "gold" if only these */
export async function goldChoice(uid, admin = false) {
  const [choice, all, gold] = await Promise.all([read(`/gold_choice/${uid}`), read(`/email_optout/${uid}`), read(`/gold_optout/${uid}`)]);
  return { ...toChoice(choice), ...(admin && { strategies: EVERY }), stopped: all ? "all" : gold ? "gold" : "" };
}
/* Saves only the lists it is given, and leaves the others as they were */
export async function setGoldChoice(uid, lists) {
  const list = (names) => ({ arrayValue: { values: names.map((n) => ({ stringValue: n })) } });
  const names = Object.keys(lists).filter((n) => lists[n]);
  check(await firestore(serviceAccount(), `/gold_choice/${uid}?${names.map((n) => `updateMask.fieldPaths=${n}`).join("&")}`, { method: "PATCH", body: JSON.stringify({ fields: Object.fromEntries(names.map((n) => [n, list(lists[n])])) }) }), "Saving the member's email choice");
}

const GOLD_DAY = 350;      // Gmail allows 500 a day. The rest is kept for signals, receipts and reminders
const MAIN_DAY = 15;       // the most H4 and H1 emails one person gets in a day. M15 and forex emails, and those to trials and free members, never use up this room
/* Emails sent in the last 24 hours. main: those for H4 and H1 gold alerts to Nerd Pro members and the admin */
async function sentToday() {
  const since = { timestampValue: new Date(Date.now() - 86400000).toISOString() };
  const lists = await Promise.all(["emails", "emails_gold"].map((collectionId) =>
    query({ from: [{ collectionId }], where: { fieldFilter: { field: { fieldPath: "created_at" }, op: "GREATER_THAN", value: since } } }, "Reading mailings")));
  const count = (docs, name) => docs.reduce((n, d) => n + Number(d.fields[name]?.integerValue || 0), 0);
  return { all: count(lists.flat(), "sent"), main: count(lists[1], "main") };
}
/* Everyone who may get alerts, with the ones they chose. Strategies go to the admin only until members may choose them. The admin gets them too when they go to members. pro: Nerd Pro or the admin.
   notices: the alerts for the notification. For the admin these include every strategy, ticked or not, and the ones in ADMIN_ONLY, which are not emailed. reviews: true for the admin, unless the setups aren't saved.
   mail: false if they stopped these emails. That doesn't stop notifications, which each device turns off by itself */
async function goldPeople(to, alerts) {
  const [open, admins, people, out, outAll, chosen] = await Promise.all([
    strategiesTo(),
    query({ from: [{ collectionId: "profiles" }], where: { fieldFilter: { field: { fieldPath: "is_admin" }, op: "EQUAL", value: { booleanValue: true } } } }, "Reading admins"),
    to === "pro" || to === "all" ? members(to) : [],
    whoStopped("gold_optout"), whoStopped("email_optout"),
    query({ from: [{ collectionId: "gold_choice" }] }, "Reading gold choices")
  ]);
  const choices = new Map(chosen.map((d) => [idOf(d), d.fields]));
  const adminIds = new Set(admins.map(idOf)), may = (m, a) => !strategyOf(a) || (!adminOnly(a) && (open === "all" || (open === "pro" && m.pro))) || adminIds.has(m.uid);
  const all = [...people, ...admins.map((d) => ({ uid: idOf(d), email: d.fields.email?.stringValue || "", name: d.fields.full_name?.stringValue || "", pro: true }))];
  return [...new Map(all.map((m) => [m.uid, m])).values()].map((m) => {
    const admin = adminIds.has(m.uid), choice = { ...toChoice(choices.get(m.uid)), ...(admin && { strategies: EVERY }) }, reviews = admin && open !== "me";
    const notices = alerts.filter((a) => may(m, a) && (wants(choice, a) || (admin && strategyOf(a))));
    return { ...m, reviews, notices, choice, mail: !!m.email && !out.has(m.uid) && !outAll.has(m.uid), alerts: alerts.filter((a) => may(m, a) && wants(choice, a)) };
  });
}
/* Tells members about new alerts, once, by app notification and by email. It never throws, because the alerts are already saved and on the page. */
export async function tellGold(id, alerts) {
  try {
    const to = await goldTo();
    if (to === "off") return;
    const everyone = await goldPeople(to, alerts);
    await Promise.all([pushGold(id, everyone), mailConfig() && mailGold(id, everyone.filter((m) => m.mail))]);
  } catch (e) { console.error(`Gold alert ${id} failed:`, e.message); }
}
async function pushGold(id, everyone) {
  const wanted = new Map(everyone.filter((m) => m.notices.length).map((m) => [m.uid, m]));
  await pushOnce(id, [...wanted.keys()], (uid) => goldNotice(wanted.get(uid).notices, wanted.get(uid).reviews));
}
async function mailGold(id, everyone) {
  try {
    const all = everyone.filter((m) => m.alerts.length), used = await sentToday();
    const mainPeople = everyone.filter((m) => paid(m) && m.choice.instruments.length && m.choice.kinds.length && MAIN_TFS.some((tf) => m.choice.tfs.includes(tf))).length;   // how many of them get H4 or H1 emails
    const first = (m) => paid(m) && m.alerts.some(isMain), main = all.filter(first), rest = all.filter((m) => !first(m));
    if (main.length && used.all + main.length > GOLD_DAY) return console.warn(`Gold emails skipped: ${used.all} emails already sent in 24 hours, ${main.length} more needed`);
    // M15 and forex emails, and those to trials and free members, go out only while a full day of H4 and H1 emails to Nerd Pro members would still fit
    const room = Math.max(0, GOLD_DAY - used.all - Math.max(main.length, mainPeople * MAIN_DAY - used.main));
    const extra = [...rest.filter((m) => m.pro), ...rest.filter((m) => !m.pro)].slice(0, room), people = [...main, ...extra];
    if (extra.length < rest.length) console.warn(`${rest.length - extra.length} M15, forex, trial or free members' emails skipped: ${used.all} emails already sent in 24 hours, room is kept for H4 and H1 to Nerd Pro`);
    if (!people.length) return;
    if (!(await claim("emails_gold", id))) return;
    const res = await sendMail((p) => goldEmail(p.alerts), people);
    await record(id, { ...res, main: Math.min(main.length, res.sent) }, "emails_gold");
  } catch (e) { console.error(`Gold email ${id} failed:`, e.message); }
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
export async function record(id, { sent, failed, main = 0 }, where = "emails") {
  const fields = { sent: num(sent), failed: num(failed), ...(main && { main: num(main) }) };
  check(await firestore(serviceAccount(), `/${where}/${id}?${Object.keys(fields).map((f) => `updateMask.fieldPaths=${f}`).join("&")}`, {
    method: "PATCH", body: JSON.stringify({ fields })
  }), "Saving the mailing");
}
export async function mailings() {     // { id: { sent, failed } }
  const docs = await query({ from: [{ collectionId: "emails" }], orderBy: [{ field: { fieldPath: "created_at" }, direction: "DESCENDING" }], limit: 50 }, "Reading mailings");
  return Object.fromEntries(docs.map((d) => [idOf(d), { sent: Number(d.fields.sent.integerValue), failed: Number(d.fields.failed.integerValue) }]));
}

export async function setStopped(uid, stopped, list = "") {
  check(await firestore(serviceAccount(), `/${list === "gold" ? "gold_optout" : "email_optout"}/${uid}`, stopped
    ? { method: "PATCH", body: JSON.stringify({ fields: { at: { timestampValue: new Date().toISOString() } } }) }
    : { method: "DELETE" }), "Saving the member's email choice");
}

/* Confirmation and password emails can be asked for by anyone, so they are counted. The daily limit
   keeps them from using up the 100 emails a day that signals and receipts need.
   Returns "ok", "person" (this address asked too often) or "day". */
const LINKS_PERSON = 4, LINKS_DAY = 50;
export async function countLink(email) {
  const sa = serviceAccount(), now = new Date().toISOString();
  const who = createHash("sha256").update(email.toLowerCase()).digest("hex").slice(0, 24);
  const add = (id) => ({ transform: { document: `projects/${sa.project_id}/databases/(default)/documents/email_links/${id}`, fieldTransforms: [{ fieldPath: "asked", increment: num(1) }] } });
  const res = check(await firestore(sa, ":commit", { method: "POST", body: JSON.stringify({ writes: [add(`${who}-${now.slice(0, 13)}`), add(`day-${now.slice(0, 10)}`)] }) }), "Counting emails");
  const [person, day] = res.body.writeResults.map((w) => Number(w.transformResults[0].integerValue));
  return person > LINKS_PERSON ? "person" : day > LINKS_DAY ? "day" : "ok";
}

/* One notification to every device of these members, never twice. notice(uid) gives the words. Returns how many
   devices got it. It never throws, because it must not get in the way of the email or of what caused it. */
export async function pushOnce(id, uids, notice) {
  try {
    const devices = await devicesFor(uids);
    if (!devices.length || !(await claim("pushes", id))) return 0;
    const res = await sendPush(devices.map((device) => ({ device, notice: notice(device.uid) })));
    await record(id, res, "pushes");
    return res.sent;
  } catch (e) { console.error(`Notification ${id} failed:`, e.message); return 0; }
}

/* One automatic message to one member, by email and notification, never twice. to.mail false: notification only.
   It never throws, because it must not get in the way of what caused it, such as a payment. */
export async function sendOnce(id, content, to) {
  try {
    if (!to || !(await isOn())) return;
    await Promise.all([pushOnce(id, [to.uid], () => toNotice(content, id)), mailOnce(id, content, to)]);
  } catch (e) { console.error(`Message ${id} failed:`, e.message); }
}
async function mailOnce(id, content, to) {
  try {
    if (!mailConfig() || !to.email || to.mail === false || !(await claim("emails_once", id))) return;
    if (!(await sendMail(content, [to])).sent) await release("emails_once", id);
  } catch (e) { console.error(`Email ${id} failed:`, e.message); }
}
