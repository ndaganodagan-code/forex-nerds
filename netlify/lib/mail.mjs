/* =====================================================================
   FOREX NERDS — SENDING EMAIL (server side)
   ---------------------------------------------------------------------
   Emails come from info@forexnerds.online, sent by Resend (resend.com),
   because Zoho Mail doesn't allow automatic emails from its mailboxes.
   Resend's free plan allows 100 emails a day. If that runs out, or Resend
   can't send, the rest go out from your Gmail so nobody misses one.

   Vercel → Settings → Environment Variables:
     RESEND_API_KEY       a "Sending access" key from resend.com. SECRET.
     MAIL_SENDER          "info" sends everything from info@. Without it, only
                          your own test emails do, and members' come from Gmail.
     GMAIL_ADDRESS        the Gmail used as the backup
     GMAIL_APP_PASSWORD   a 16-letter app password for that Gmail, from
                          myaccount.google.com/apppasswords (not the normal
                          password). SECRET: never put it in this folder.

   Gmail stops at 500 emails a day, so one mailing stops at 450.
   ===================================================================== */
import { createHmac, randomUUID } from "node:crypto";
import tls from "node:tls";
import { serviceAccount } from "./members.mjs";

export const SITE = (process.env.SITE_URL || "https://forexnerds.vercel.app").replace(/\/$/, "");
export const MAX_PER_MAILING = 450;
const NAME = "ForexNerds", PORT = Number(process.env.SMTP_PORT) || 465;      // SMTP_ values are only for testing
const ADDRESS = /^[^\s<>"(),:;\\@]+@[^\s<>"(),:;\\@]+\.[^\s<>"(),:;\\@]+$/;

function gmail() {
  const user = (process.env.GMAIL_ADDRESS || "").trim(), pass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s/g, "");
  return ADDRESS.test(user) && pass ? { host: process.env.SMTP_HOST || "smtp.gmail.com", user, pass, from: user } : null;
}
function info() {
  const pass = (process.env.RESEND_API_KEY || "").trim();
  return pass ? { host: process.env.SMTP_HOST || "smtp.resend.com", user: "resend", pass, from: "info@forexnerds.online" } : null;
}
/* Who sends, in order: the next one takes over what the one before couldn't send.
   A test uses info@ alone, so that it shows whether info@ works. */
function senders(test) {
  const main = info();
  if (main && test) return [main];
  return [process.env.MAIL_SENDER === "info" && main, gmail()].filter(Boolean);
}
export const mailConfig = () => senders()[0] || null;

/* ---------- Unsubscribe links: only the server can make a valid one ---------- */
/* list: "" stops every email with the link, "gold" only the gold alerts */
export const unsubscribeKey = (uid, list = "") =>
  createHmac("sha256", serviceAccount().private_key).update(`unsubscribe:${list && `${list}:`}${uid}`).digest("base64url");
const unsubscribeUrl = (uid, list) => `${SITE}/api/unsubscribe?u=${encodeURIComponent(uid)}${list && `&l=${list}`}&k=${unsubscribeKey(uid, list)}`;

/* ---------- The look of every email ----------
   Plain on purpose: with a logo, coloured header and big button, Gmail put them in Spam. */
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* { subject, title, lines: [text], button: { text, url }, optOut: true or "gold", why: the reason at the end } for one member */
function compose({ subject, title, lines, button, optOut, why = "You get this email because you're a member of Forex Nerds." }, to) {
  const first = (to.name || "").trim().split(/\s+/)[0], hi = first ? `Hi ${first},` : "Hi,", off = optOut ? unsubscribeUrl(to.uid, optOut === true ? "" : optOut) : null;
  const risk = "Trading is risky. Forex Nerds content is education, not financial advice.";
  return {
    subject, off,
    text: [hi, title, ...lines, `${button.text}: ${button.url}`, "Forex Nerds", risk, why + (off ? ` Stop these emails: ${off}` : "")].join("\n\n"),
    html: `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(subject)}</title></head>
<body style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#14181b">
<p>${esc(hi)}</p>
<p><strong>${esc(title)}</strong></p>
${lines.map((l) => `<p>${esc(l).replace(/\n/g, "<br>")}</p>`).join("\n")}
<p><a href="${esc(button.url)}">${esc(button.text)}</a></p>
<p>Forex Nerds</p>
<p style="font-size:12px;color:#5c666d">${esc(risk)}<br>${esc(why)}${off ? ` <a href="${esc(off)}" style="color:#5c666d">Stop these emails</a>` : ""}</p>
</body></html>`
  };
}

const b64 = (s) => Buffer.from(s, "utf8").toString("base64");
/* Quoted-printable: readable text, with other characters as =XX and lines under 76 letters */
const quoted = (s) => s.split(/\r?\n/).map((l) => {
  const units = [...Buffer.from(l, "utf8")].map((c) => ((c > 32 && c < 127 && c !== 61) || c === 32 ? String.fromCharCode(c) : `=${c.toString(16).toUpperCase().padStart(2, "0")}`));
  if (units.at(-1) === " ") units[units.length - 1] = "=20";
  let out = "", room = 75;
  for (const u of units) { if (u.length > room) { out += "=\r\n"; room = 75; } out += u; room -= u.length; }
  return out;
}).join("\r\n");
const header = (s) => { const t = s.replace(/[\r\n]+/g, " "); return /^[\x20-\x7e]*$/.test(t) ? t : `=?UTF-8?B?${b64(t)}?=`; };
function message(from, to, mail) {
  const line = `fn-${randomUUID()}`;
  const part = (type, body) => `--${line}\r\nContent-Type: ${type}; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n${quoted(body)}\r\n`;
  return [
    `From: ${NAME} <${from}>`, `To: <${to}>`, `Subject: ${header(mail.subject)}`,
    `Date: ${new Date().toUTCString().replace("GMT", "+0000")}`,      // the mail server adds the message id
    ...(mail.off ? [`List-Unsubscribe: <${mail.off}>`, "List-Unsubscribe-Post: List-Unsubscribe=One-Click"] : []),
    "MIME-Version: 1.0", `Content-Type: multipart/alternative; boundary="${line}"`, "",
    part("text/plain", mail.text) + part("text/html", mail.html) + `--${line}--`
  ].join("\r\n");
}

/* ---------- One connection to the mail server ---------- */
class Refused extends Error { constructor(code, text) { super(`${code} ${text}`); this.code = code; } }

async function connect({ host, user, pass, from }) {
  const socket = tls.connect({ host, port: PORT, servername: host });
  socket.setEncoding("utf8"); socket.setTimeout(20000, () => socket.destroy(new Error("The mail server stopped answering")));
  let buffer = "", ended = null, wake = () => {};
  socket.on("data", (d) => { buffer += d; wake(); });
  socket.on("error", (e) => { ended ??= e; wake(); });
  socket.on("close", () => { ended ??= new Error("The mail server closed the connection"); wake(); });
  // An answer can have several lines; the last one has a space after its number
  async function answer(want) {
    for (;;) {
      const m = /^(?:\d{3}-.*\r?\n)*(\d{3})(?: (.*))?\r?\n/.exec(buffer);
      if (m) {
        buffer = buffer.slice(m[0].length);
        if (!m[1].startsWith(want)) throw new Refused(Number(m[1]), m[0].trim().replace(/\s+/g, " ").slice(4, 300));
        return;
      }
      if (ended) throw ended;
      await new Promise((r) => (wake = r));
    }
  }
  const say = (line, want) => { socket.write(line + "\r\n"); return answer(want); };
  try {
    await answer("220");
    await say("EHLO forexnerds", "250");
    await say(`AUTH PLAIN ${b64(`\0${user}\0${pass}`)}`, "235");
  } catch (e) { socket.destroy(); throw e; }
  return {
    get open() { return !ended; },
    async send(to, mail) {
      await say(`MAIL FROM:<${from}>`, "250");
      await say(`RCPT TO:<${to}>`, "25");
      await say("DATA", "354");
      await say(message(from, to, mail).replace(/^\./gm, "..") + "\r\n.", "250");
    },
    reset: () => say("RSET", "250"),
    close() { if (!ended) socket.end("QUIT\r\n"); }
  };
}

/* Sends one email each, so nobody sees anyone else's address.
   people = [{ uid, email, name }]. content can also be a function that gets the person
   and returns their own email. test: see senders(). Returns { sent, failed, error }; error is
   "login" (the password or key was refused), "limit" (the daily limit) or "mail". */
export async function sendMail(content, people, { test = false } = {}) {
  const deadline = Date.now() + 240000;      // stop before Vercel cuts the function off at 5 minutes
  let left = people.filter((p) => ADDRESS.test(p.email)), sent = 0, error = left.length < people.length ? "mail" : null;
  for (const config of senders(test)) {
    if (!left.length) break;
    const res = await sendFrom(config, content, left, deadline);
    if (res.sent < left.length) error = res.error || "mail";
    sent += res.sent; left = res.left;
  }
  return { sent, failed: people.length - sent, error: sent === people.length ? null : error };
}

/* Sends what it can through one account. left: the people who still need their email */
async function sendFrom(config, content, people, deadline) {
  const queue = [...people], left = [];
  let sent = 0, error = null, stop = false;
  const problem = (e) => {
    console.error("Email not sent:", e.message);
    if (/5\.4\.5|limit|quota/i.test(e.message)) { error = "limit"; stop = true; }
    else error ??= "mail";
  };
  async function worker() {
    let line = null;
    while (queue.length && !stop && Date.now() < deadline) {
      if (!line?.open) {
        try { line = await connect(config); }
        catch (e) { problem(e); if ([534, 535].includes(e.code)) error = "login"; stop = true; break; }
        if (!queue.length) break;
      }
      const p = queue.shift();
      try { await line.send(p.email, compose(typeof content === "function" ? content(p) : content, p)); sent++; }
      catch (e) {
        if (e instanceof Refused) left.push(p);      // if the connection broke, it may have gone out, so it isn't tried again
        problem(e);
        // After a refusal the same connection can go on; after anything else, start a new one
        if (!(e instanceof Refused)) line = null;
        else if (!stop) await line.reset().catch(() => { line = null; });
      }
    }
    line?.close();
  }
  await Promise.all(Array.from({ length: Math.min(3, queue.length) }, worker));
  return { sent, left: [...left, ...queue], error };
}
