/* Forex Nerds — the "Stop these emails" link at the bottom of every email.
   Opening the link only shows a button, because mail apps open links by themselves to scan them.
   Gmail's own Unsubscribe button sends a POST straight here. */
import { timingSafeEqual } from "node:crypto";
import { serviceAccount } from "../lib/members.mjs";
import { unsubscribeKey } from "../lib/mail.mjs";
import { setStopped } from "../lib/mailing.mjs";

export const config = { path: "/api/unsubscribe" };

const page = (status, title, text, button = "") => new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title} — Forex Nerds</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#050607;color:#eef1f3;font:16px/1.55 Manrope,Arial,sans-serif}main{max-width:420px;margin:20px;padding:32px;border-radius:20px;background:#101417;border:1px solid rgba(255,255,255,.08);text-align:center}h1{font-size:1.5rem;margin:0 0 10px}p{color:#9aa3aa;margin:0 0 22px}button{border:0;border-radius:12px;background:#1fdc4f;color:#04140a;font:700 1rem inherit;font-family:inherit;padding:14px 24px;cursor:pointer}a{color:#1fdc4f}</style></head>
<body><main><h1>${title}</h1><p>${text}</p>${button}<p style="margin:22px 0 0"><a href="/index.html">Go to Forex Nerds</a></p></main></body></html>`,
  { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" } });
const form = (choice, label) => `<form method="post"><input type="hidden" name="choice" value="${choice}"><button>${label}</button></form>`;

export default async (req) => {
  const q = new URL(req.url).searchParams, uid = q.get("u") || "", gold = q.get("l") === "gold", key = Buffer.from(q.get("k") || "");
  try {
    const good = /^[\w-]{1,128}$/.test(uid) && serviceAccount() ? Buffer.from(unsubscribeKey(uid, gold ? "gold" : "")) : null;
    if (!good || good.length !== key.length || !timingSafeEqual(good, key)) {
      return page(400, "This link doesn't work", "Reply to the email with the word STOP and we'll take you off the list.");
    }
    if (req.method !== "POST") return page(200, gold ? "Stop gold alert emails?" : "Stop these emails?", gold ? "You'll still see every alert on the website, and still get our other emails." : "You'll stop getting signal alerts, reminders and news. Your membership stays the same, and we'll still send receipts when you pay.", form("stop", "Stop these emails"));
    const start = new URLSearchParams(await req.text()).get("choice") === "start";
    await setStopped(uid, !start, gold ? "gold" : "");
    return start ? page(200, "Emails are back on", gold ? "We'll email you the gold alerts you chose on My profile." : "We'll email you about new signals, reminders and news.")
      : page(200, "You won't get these emails any more", "Changed your mind?", form("start", "Turn them back on"));
  } catch (e) {
    console.error("Unsubscribe failed:", e.message);
    return page(502, "That didn't save", "Please try again in a few minutes.");
  }
};
