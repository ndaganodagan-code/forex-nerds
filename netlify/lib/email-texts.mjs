/* Forex Nerds — the words of every automatic email.
   optOut: true adds the "Stop these emails" link. Welcome emails and receipts are
   about something the member just did, so they don't have one. */
import { ENDS, adminOnly } from "./strategies.mjs";
import { SITE } from "./mail.mjs";

const day = (t) => new Date(t).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Kampala" });

/* Pair, direction and timeframe are public on the website. The levels stay behind the login. */
export const signalEmail = (s) => ({
  optOut: true,
  subject: `New signal: ${s.instrument} is live`,
  title: `A new ${s.instrument} signal is live`,
  short: `${[s.direction, s.timeframe].filter(Boolean).join(" · ")}\nTap to see it.`.trim(),
  lines: [[s.direction, s.timeframe].filter(Boolean).join(" · "), "Log in to see the entry zone, invalidation and target."].filter(Boolean),
  button: { text: "See the signal", url: `${SITE}/account.html?next=setups` }
});

/* New gold alerts, usually one. The prices are included because it only goes to members the admin sends alerts to. */
const price = (n, digits = 2) => Number(n).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const pairName = (a) => (a.symbol ? `${a.symbol.slice(0, 3)}/${a.symbol.slice(3)} ` : "");
const clock = (t) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Kampala" });
const goldName = (a) => (a.name ? `${a.name} ${a.dir > 0 ? "buy" : "sell"} setup` : a.kind === "SWEEP" ? `sweep of a ${a.dir > 0 ? "low" : "high"}` : a.kind !== "CRT" ? `${a.kind} ${a.dir > 0 ? "up" : "down"}` : `${a.dir > 0 ? "bullish" : "bearish"} CRT`);
/* The named strategies (strategies.mjs) */
function setupDetail(a) {
  const digits = !a.symbol ? 2 : a.symbol.endsWith("JPY") ? 3 : 5, p = (n) => price(n, digits);
  if (a.kind === "TREND") return `Entry ${p(a.entry)}, stop ${p(a.stop)}, no fixed target. The setup ends when the Supertrend turns.`;
  return `Entry ${p(a.entry)}, stop ${p(a.stop)}, target ${p(a.target)}.${ENDS[a.kind] ? ` The setup ends if price doesn't reach the entry ${ENDS[a.kind]}.` : ""}${a.close ? ` ${a.kind === "SCALP" ? "Close the trade" : "Day trade: close it"} by ${clock(a.close)}, Kampala time.` : ""}`;
}
const goldDetail = (a) => (a.name ? setupDetail(a)
  : a.kind === "SWEEP" ? `Reached ${price(a.sweep)}, then closed back ${a.dir > 0 ? "above" : "below"} ${price(a.level)}.`
  : a.kind !== "CRT" ? `Closed ${a.dir > 0 ? "above" : "below"} ${price(a.level)}.`
  : `Swept ${price(a.sweep)}, then closed back inside ${price(a.low)} to ${price(a.high)}. Middle ${price((a.low + a.high) / 2)}.`);
export const goldEmail = (alerts) => {
  const names = alerts.map((a) => `${pairName(a)}${a.tf} ${goldName(a)}`).join(", ");
  const forex = alerts.filter((a) => a.symbol).length, about = !forex ? "Gold" : forex === alerts.length ? "Forex" : "Gold and forex";
  return {
    optOut: "gold",
    subject: `${about}: ${names}`,
    title: `${forex ? about : "Gold (XAU/USD)"}: ${names}`,
    lines: [...alerts.map((a) => (alerts.length > 1 ? `${pairName(a)}${a.tf}: ` : "") + goldDetail(a)), `The candle closed at ${clock(alerts[0].at)}, Kampala time.${alerts.some((a) => !a.name) ? " Chart patterns are for learning, not trade signals." : ""}`,
      ...(alerts.some((a) => a.name) ? ["Strategy setups are automatic and are not financial advice. In our test on past prices they lost more often than they won, and past results don't promise future ones."] : []), "You can choose which alerts you get on the Alerts page."],
    button: { text: "See all alerts", url: `${SITE}/account.html?next=alerts` }
  };
};

/* The same alerts as one app notification. For the admin, a strategy setup opens as a signal that is ready to review, unless it is one that isn't saved */
export function goldNotice(alerts, admin = false) {
  const name = (a) => `${a.symbol ? pairName(a) : "Gold "}${a.tf}: ${goldName(a)}`, one = alerts.length === 1, setups = admin ? alerts.filter((a) => a.name && !adminOnly(a)) : [];
  return {
    title: setups.length ? `To review: ${setups.length === 1 ? name(setups[0]) : `${setups.length} setups`}` : one ? name(alerts[0]) : `${alerts.length} new alerts`,
    body: (setups.length ? "Tap to open it in Admin → Signals, then send it to members or skip it.\n" : "") + (one ? goldDetail(alerts[0]) : alerts.map(name).join("\n").slice(0, 1500)),
    tag: alerts[0].id, at: alerts[0].at, url: setups.length ? `/admin.html?setup=${setups.length === 1 ? encodeURIComponent(setups[0].id) : ""}#signals` : "/alerts.html"
  };
}

/* Any other email as an app notification. short: the few words that fit, if the email's own lines don't */
export const toNotice = ({ subject, lines, short, button }, tag) => ({
  title: subject, body: (short || lines.join("\n")).slice(0, 900), tag, at: Date.now(), url: button.url.replace(SITE, "")
});

/* Asked for by someone who may not be a member yet, so these say why they came */
export const confirmEmail = (url) => ({
  subject: "Confirm your email for ForexNerds",
  title: "One step left: confirm your email",
  lines: ["Tap the link below to confirm this is your address. Then go back to the website, and you're in."],
  button: { text: "Confirm my email", url },
  why: "You get this email because someone signed up at forexnerds.online with this address. If it wasn't you, ignore it."
});

export const passwordEmail = (url) => ({
  subject: "Choose a new ForexNerds password",
  title: "Choose a new password",
  lines: ["Tap the link below to choose a new password. The link works for about an hour."],
  button: { text: "Choose a new password", url },
  why: "You get this email because someone asked for a new password for this address at forexnerds.online. If it wasn't you, ignore it. Your password stays the same."
});

/* everyone: free members get the alerts too. trial: when their free trial ends, if they have one */
export const welcomeEmail = (everyone, trial) => ({
  subject: "Welcome to Forex Nerds",
  title: "Your free membership is ready",
  lines: [
    ...(trial ? [`Your free trial of Nerd Pro is on until ${day(trial)}. That is 5 trading days: weekends don't count. You have every Nerd Pro feature until then, and nothing is charged when it ends. Choose your alerts on the Alerts page.`] : []),
    "Start with the Academy. Your progress is saved, so you can carry on from any phone or computer.",
    `Every signal is free for you, with the entry, invalidation and target. So ${everyone ? "are the live alerts on gold and " : "is "}the AI analysis of your own chart screenshots. Nerd Pro adds ${everyone ? "" : "live alerts on gold and "}the full Academy. You can get it on the website whenever you like.`,
    "To make sure our emails reach you, add this address to your contacts."
  ],
  button: { text: "Start the Academy", url: `${SITE}/academy.html` }
});

export const receiptEmail = (tx, proUntil) => ({
  subject: `${tx.mode === "live" ? "" : "Practice payment: "}Receipt for ${tx.currency} ${Number(tx.amount).toLocaleString("en-US")}`,
  title: "We've received your payment",
  short: `${tx.metadata.item === "signal" ? `Signal: ${tx.metadata.name}` : "Nerd Pro"}${proUntil ? `, active until ${day(proUntil)}` : ""}. Thank you!`,
  lines: [
    [tx.metadata.item === "signal" ? `Signal: ${tx.metadata.name}` : "Nerd Pro", `Amount: ${tx.currency} ${Number(tx.amount).toLocaleString("en-US")}`,
      proUntil && `Active until: ${day(proUntil)}`, tx.operatorTid && `Mobile Money ID: ${tx.operatorTid}`, `Payment ID: ${tx.reference}`].filter(Boolean).join("\n"),
    ...(tx.mode === "live" ? [] : ["This was a practice payment. No real money moved."])
  ],
  button: tx.metadata.item === "signal" ? { text: "See the signal", url: `${SITE}/account.html?next=setups` } : { text: "Open my profile", url: `${SITE}/account.html` }
});

export const endingEmail = (until, everyone) => ({
  optOut: true,
  subject: `Your Nerd Pro ends on ${day(until)}`,
  title: `Your Nerd Pro ends on ${day(until)}`,
  short: `Tap to add more time and keep ${everyone ? "" : "the live alerts and "}the full Academy.`,
  lines: [`Add more time to keep ${everyone ? "" : "the live alerts and "}the full Academy. Signals stay free. If you renew early, the new days are added on top of the ones you have left.`],
  button: { text: "Add more time", url: `${SITE}/index.html?pay=1` }
});

export const trialEndingEmail = (until, everyone) => ({
  optOut: true,
  subject: `Your free trial ends on ${day(until)}`,
  title: `Your free trial of Nerd Pro ends on ${day(until)}`,
  short: `Tap to keep ${everyone ? "" : "the live alerts and "}the full Academy. If you do nothing, nothing is charged.`,
  lines: [`To keep ${everyone ? "" : "the live alerts and "}the full Academy, get Nerd Pro on the website. If you pay early, the new days are added after your trial.`, "If you do nothing, you go back to the free plan. Nothing is charged, and signals stay free."],
  button: { text: "Keep Nerd Pro", url: `${SITE}/index.html?pay=1` }
});

export const announcementEmail = ({ subject, message }) => ({
  optOut: true, subject, title: subject,
  lines: message.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
  button: { text: "Open Forex Nerds", url: `${SITE}/index.html` }
});
