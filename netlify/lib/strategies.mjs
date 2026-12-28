/* Forex Nerds — the named strategies members can be alerted about.
   Change a name or description HERE and it changes on the website and in the emails. Never change an id:
   members' choices are saved under it.

   total, trades, wins, drop: the test on past prices up to December 2026, spreads included. wins is a percentage.
   total and drop are in R, where 1R is the amount risked on one trade (so with 1% risked, 26R is about 26%). Minus = it lost.
   Corrected 27 December 2026: the first test knew in advance which waiting orders would fill, and skipped trades that reversed.
   Source: website-six.py, one trade at a time in each market. The website ranks each group from the highest total to the lowest by itself.
   Removed 27 December 2026: Nerd Fast Gap (FX-GAP-H1, H1 fair value gap), which lost more than the whole account in the test.
   MetaTrader still sends its setups, and gold-alerts.mjs refuses them because it isn't on this list.
   Added 27 December 2026: Nerd CRT, at the admin's request. Same engine (run_causal in causal.py), files in gold-alerts/crt-strategy.
   Added 27 December 2026: Nerd Day, at the admin's request. Tested on every price change with $0.10 slippage, files in day-trading-test.
   Added 28 December 2026: Nerd Scalper, at the admin's request. Tested like Nerd Day, files in scalping-test and scalping-robot.
   live: false keeps one on the list without letting members pick it. */
const GOLD = "Gold (since January 2024)", FOREX = "Forex, nine pairs together (since March 2024)";
const LIST = [
  { id: "XAUUSD-GAP-H4", group: GOLD, name: "Nerd Gap", rule: "H4 fair value gap in the direction of the trend", total: -2.6, trades: 174, wins: 34, drop: 21, live: true },
  { id: "XAUUSD-TREND-H4", group: GOLD, name: "Nerd Trend", rule: "H4 Supertrend (10, 3) changes direction", total: 26.3, trades: 102, wins: 44, drop: 8, live: true },
  { id: "XAUUSD-DAY-H1", group: GOLD, name: "Nerd Day", rule: "For day trades: H1 change of character in the direction of the H4 trend. The stop is beyond the opposite swing, the target is twice the risk, and the trade closes the same day", total: 16.1, trades: 246, wins: 49, drop: 8, live: true,
    note: "Picked as the best of 266 versions we tested, so luck may have helped. It isn't proven on live prices" },
  { id: "XAUUSD-SCALP-M5", group: GOLD, name: "Nerd Scalper", rule: "For scalping: M5 fair value gap in the direction of the H1 trend, only between 10 and 11 AM New York time (6 to 7 PM in Kampala, or 5 to 6 PM in the US summer). The entry is good for an hour, the target is twice the risk, and the trade closes by 4 PM New York time", total: 19.6, trades: 333, wins: 39, drop: 15, live: true,
    note: "Setups are rare: usually 2 to 5 a week. About half of trading days have none, and about 1 week in 20 has none at all. In 2023, which this result leaves out, it lost about 15%. From 2023 to 2026 it made only about 5% in total, and slightly higher costs would turn that into a loss. We picked it as the best of 168 scalping versions, so luck may have helped. It isn't proven on live prices" },
  { id: "XAUUSD-CRTENTRY-H1", group: GOLD, name: "Nerd CRT", rule: "H1 CRT, then an entry at a gap or order block on M15. The target is twice the risk", total: -25.4, trades: 862, wins: 34, drop: 63, live: true,
    note: "On MetaTrader's candles, the other CRT versions we tested lost more" },
  { id: "FX-GAP-H4", group: FOREX, name: "Nerd Gap FX", rule: "H4 fair value gap in the direction of the trend", total: -63.1, trades: 1202, wins: 33, drop: 112, live: true },
  { id: "FX-PIN-D1", group: FOREX, name: "Nerd Pin", rule: "Daily pin bar", total: 19.4, trades: 205, wins: 40, drop: 15, live: true },
  { id: "FX-BREAK-H4", group: FOREX, name: "Nerd Break", rule: "H4 break of structure", total: 8.3, trades: 400, wins: 37, drop: 47, live: true }
];
const groups = [GOLD, FOREX];
export const STRATEGIES = LIST.sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group) || b.total - a.total);

/* The admin is always notified about these, ticked or not, to review them on admin.html and send them as signals */
export const REVIEW = ["XAUUSD-GAP-H4", "XAUUSD-CRTENTRY-H1"];

/* The nine forex pairs. An alert without a symbol is gold */
export const PAIRS = ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "USDCHF", "NZDUSD", "GBPJPY", "EURJPY"];

/* The prices each strategy alert carries. GAP waits at entry for 20 candles, CRTENTRY for 8 hours, SCALP for an hour. PIN, BREAK and DAY enter at once.
   DAY and SCALP also carry "close", the time to close the trade that day (SAME_DAY).
   TREND has no target: it ends when the Supertrend turns */
export const STRATEGY_PRICES = { GAP: ["entry", "stop", "target"], CRTENTRY: ["entry", "stop", "target"], DAY: ["entry", "stop", "target"], SCALP: ["entry", "stop", "target"], TREND: ["entry", "stop"], PIN: ["entry", "stop", "target"], BREAK: ["entry", "stop", "target"] };
export const SAME_DAY = ["DAY", "SCALP"];

/* When a setup that waits at its entry ends. admin-setups.js works out the time from the same rules */
export const ENDS = { GAP: "within 20 candles", CRTENTRY: "within 8 hours", SCALP: "within an hour" };

/* The strategy an alert belongs to. Undefined for CRT, CHOCH, BOS and sweeps */
export const strategyOf = (a) => (Object.hasOwn(STRATEGY_PRICES, a.kind) && (a.symbol === undefined || PAIRS.includes(a.symbol))
  ? STRATEGIES.find((s) => s.live && s.id === `${a.symbol ? "FX" : "XAUUSD"}-${a.kind}-${a.tf}`) : undefined);
