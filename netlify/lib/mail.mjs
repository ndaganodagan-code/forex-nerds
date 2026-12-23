/* =====================================================================
   FOREX NERDS — SENDING EMAIL (server side)
   ---------------------------------------------------------------------
   Sends through your own Gmail, so emails come from an address members
   already know and no web address of your own is needed.

   Vercel → Settings → Environment Variables:
     GMAIL_ADDRESS        the Gmail that emails are sent from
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
const HOST = process.env.SMTP_HOST || "smtp.gmail.com", PORT = Number(process.env.SMTP_PORT) || 465;  // only changed for testing
const ADDRESS = /^[^\s<>"(),:;\\@]+@[^\s<>"(),:;\\@]+\.[^\s<>"(),:;\\@]+$/;

export function mailConfig() {
  const user = (process.env.GMAIL_ADDRESS || "").trim(), pass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s/g, "");
  return ADDRESS.test(user) && pass ? { user, pass } : null;
}

/* ---------- Unsubscribe links: only the server can make a valid one ---------- */
export const unsubscribeKey = (uid) =>
  createHmac("sha256", serviceAccount().private_key).update(`unsubscribe:${uid}`).digest("base64url");
const unsubscribeUrl = (uid) => `${SITE}/api/unsubscribe?u=${encodeURIComponent(uid)}&k=${unsubscribeKey(uid)}`;

/* ---------- The look of every email ---------- */
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* { subject, title, lines: [text], button: { text, url }, optOut } for one member */
function compose({ subject, title, lines, button, optOut }, to) {
  const first = (to.name || "").trim().split(/\s+/)[0], hi = first ? `Hi ${first},` : "Hi,", off = optOut ? unsubscribeUrl(to.uid) : null;
  const why = "You get this email because you're a member of Forex Nerds.";
  const risk = "Trading is risky. Forex Nerds content is education, not financial advice.";
  return {
    subject, off,
    text: [hi, title, ...lines, `${button.text}: ${button.url}`, risk, why + (off ? ` Stop these emails: ${off}` : "")].join("\n\n"),
    html: `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(subject)}</title></head>
<body style="margin:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#14181b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#050607;padding:16px 24px;color:#ffffff;font-size:17px;font-weight:bold"><img src="${SITE}/assets/logo.jpg" width="36" height="36" alt="" style="border-radius:8px;vertical-align:middle;margin-right:10px">Forex Nerds</td></tr>
<tr><td style="padding:26px 24px 8px;font-size:16px;line-height:1.55">
<p style="margin:0 0 12px">${esc(hi)}</p>
<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">${esc(title)}</h1>
${lines.map((l) => `<p style="margin:0 0 12px">${esc(l).replace(/\n/g, "<br>")}</p>`).join("\n")}
<p style="margin:22px 0"><a href="${esc(button.url)}" style="display:inline-block;background:#1fdc4f;color:#04140a;font-weight:bold;text-decoration:none;padding:14px 26px;border-radius:12px">${esc(button.text)}</a></p>
</td></tr>
<tr><td style="padding:16px 24px 24px;border-top:1px solid #e3e7ea;font-size:12px;line-height:1.5;color:#5c666d">${esc(risk)}<br>${esc(why)}${off ? ` <a href="${esc(off)}" style="color:#5c666d">Stop these emails</a>` : ""}</td></tr>
</table></td></tr></table></body></html>`
  };
}

const b64 = (s) => Buffer.from(s, "utf8").toString("base64");
const wrap = (s) => b64(s).replace(/.{76}/g, "$&\r\n");
const header = (s) => { const t = s.replace(/[\r\n]+/g, " "); return /^[\x20-\x7e]*$/.test(t) ? t : `=?UTF-8?B?${b64(t)}?=`; };
function message(from, to, mail) {
  const line = `fn-${randomUUID()}`;
  const part = (type, body) => `--${line}\r\nContent-Type: ${type}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(body)}\r\n`;
  return [
    `From: Forex Nerds <${from}>`, `To: <${to}>`, `Subject: ${header(mail.subject)}`,
    `Date: ${new Date().toUTCString().replace("GMT", "+0000")}`, `Message-ID: <${randomUUID()}@${from.split("@")[1]}>`,
    ...(mail.off ? [`List-Unsubscribe: <${mail.off}>`, "List-Unsubscribe-Post: List-Unsubscribe=One-Click"] : []),
    "MIME-Version: 1.0", `Content-Type: multipart/alternative; boundary="${line}"`, "",
    part("text/plain", mail.text) + part("text/html", mail.html) + `--${line}--`
  ].join("\r\n");
}

/* ---------- One connection to the mail server ---------- */
class Refused extends Error { constructor(code, text) { super(`${code} ${text}`); this.code = code; } }

async function connect({ user, pass }) {
  const socket = tls.connect({ host: HOST, port: PORT, servername: HOST });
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
      await say(`MAIL FROM:<${user}>`, "250");
      await say(`RCPT TO:<${to}>`, "25");
      await say("DATA", "354");
      await say(message(user, to, mail).replace(/^\./gm, "..") + "\r\n.", "250");
    },
    reset: () => say("RSET", "250"),
    close() { if (!ended) socket.end("QUIT\r\n"); }
  };
}

/* Sends one email each, so nobody sees anyone else's address.
   people = [{ uid, email, name }]. Returns { sent, failed, error }; error is
   "login" (Gmail refused the password), "limit" (Gmail's daily limit) or "mail". */
export async function sendMail(content, people) {
  const config = mailConfig(), queue = people.filter((p) => ADDRESS.test(p.email));
  const deadline = Date.now() + 240000;      // stop before Vercel cuts the function off at 5 minutes
  let sent = 0, failed = people.length - queue.length, error = failed ? "mail" : null, stop = false;
  const problem = (e) => {
    console.error("Email not sent:", e.message);
    if (/5\.4\.5|limit/i.test(e.message)) { error = "limit"; stop = true; }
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
      try { await line.send(p.email, compose(content, p)); sent++; }
      catch (e) {
        failed++; problem(e);
        // After a refusal the same connection can go on; after anything else, start a new one
        if (!(e instanceof Refused)) line = null;
        else if (!stop) await line.reset().catch(() => { line = null; });
      }
    }
    line?.close();
  }
  await Promise.all(Array.from({ length: Math.min(3, queue.length) }, worker));
  return { sent, failed: failed + queue.length, error };
}
