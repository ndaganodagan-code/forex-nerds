/* Forex Nerds — the words of every automatic email.
   optOut: true adds the "Stop these emails" link. Welcome emails and receipts are
   about something the member just did, so they don't have one. */
import { SITE } from "./mail.mjs";

const day = (t) => new Date(t).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Kampala" });

/* Pair, direction and timeframe are public on the website. The levels stay behind the login. */
export const signalEmail = (s) => ({
  optOut: true,
  subject: `New signal: ${s.instrument} is live`,
  title: `A new ${s.instrument} signal is live`,
  lines: [[s.direction, s.timeframe].filter(Boolean).join(" · "), "Log in with your Google account to see the entry zone, invalidation and target."].filter(Boolean),
  button: { text: "See the signal", url: `${SITE}/account.html?next=setups` }
});

export const welcomeEmail = () => ({
  subject: "Welcome to Forex Nerds",
  title: "Your free membership is ready",
  lines: [
    "Start with the Academy. Your progress is saved, so you can carry on from any phone or computer.",
    "Nerd Pro adds every signal and AI analysis of your own chart screenshots. You can get it on the website whenever you like.",
    "To make sure our emails reach you, add this address to your contacts."
  ],
  button: { text: "Start the Academy", url: `${SITE}/academy.html` }
});

export const receiptEmail = (tx, proUntil) => ({
  subject: `${tx.mode === "live" ? "" : "Practice payment: "}Receipt for UGX ${Number(tx.amount).toLocaleString("en-US")}`,
  title: "We've received your payment",
  lines: [
    [tx.metadata.item === "signal" ? `Signal: ${tx.metadata.name}` : "Nerd Pro", `Amount: UGX ${Number(tx.amount).toLocaleString("en-US")}`,
      proUntil && `Active until: ${day(proUntil)}`, tx.operatorTid && `Mobile Money ID: ${tx.operatorTid}`, `Payment ID: ${tx.reference}`].filter(Boolean).join("\n"),
    ...(tx.mode === "live" ? [] : ["This was a practice payment. No real money moved."])
  ],
  button: tx.metadata.item === "signal" ? { text: "See the signal", url: `${SITE}/account.html?next=setups` } : { text: "Open my profile", url: `${SITE}/account.html` }
});

export const endingEmail = (until) => ({
  optOut: true,
  subject: `Your Nerd Pro ends on ${day(until)}`,
  title: `Your Nerd Pro ends on ${day(until)}`,
  lines: ["Add more time to keep every signal and the AI chart analysis. If you renew early, the new days are added on top of the ones you have left."],
  button: { text: "Add more time", url: `${SITE}/index.html?pay=1` }
});

export const announcementEmail = ({ subject, message }) => ({
  optOut: true, subject, title: subject,
  lines: message.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
  button: { text: "Open Forex Nerds", url: `${SITE}/index.html` }
});
