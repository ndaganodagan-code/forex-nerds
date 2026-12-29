/* Forex Nerds — the named strategies members can be alerted about.
   Change a name or description HERE and it changes on the website and in the emails. Never change an id:
   members' choices are saved under it.

   total, trades, wins, drop: the test on past prices up to December 2026, spreads included. wins is a percentage.
   total and drop are in R, where 1R is the amount risked on one trade (so with 1% risked, 26R is about 26%). Minus = it lost.
   Corrected 27 December 2026: the first test knew in advance which waiting orders would fill, and skipped trades that reversed.
   Source: website-six.py, one trade at a time in each market. The website ranks each group from the highest total to the lowest by itself.
   Removed 27 December 2026: Nerd Fast Gap (FX-GAP-H1, H1 fair value gap), which lost more than the whole account in the test.
   Since 29 December 2026 the admin is notified about it again (ADMIN_ONLY). Members never see it.
   Added 27 December 2026: Nerd CRT, at the admin's request. Same engine (run_causal in causal.py), files in gold-alerts/crt-strategy.
   Added 27 December 2026: Nerd Day, at the admin's request. Tested on every price change with $0.10 slippage, files in day-trading-test.
   Added 28 December 2026: Nerd Scalper, at the admin's request. Tested like Nerd Day, files in scalping-test and scalping-robot.
   Forex rerun on 28 December 2026 (website-years.py): Nerd Break went from +8 to -1.4, because its result depends on the day the test starts.
   ABOUT holds what "About this strategy" shows. Change it together with the numbers and with the rules in ForexNerdsGoldSender.mq5.
   live: false keeps one on the list without letting members pick it. */
const GOLD = "Gold (since January 2024)", FOREX = "Forex, nine pairs together (since March 2024)";
const LIST = [
  { id: "XAUUSD-GAP-H4", group: GOLD, name: "Nerd Gap", rule: "H4 fair value gap in the direction of the trend", total: -2.6, trades: 174, wins: 34, drop: 21, live: true },
  { id: "XAUUSD-TREND-H4", group: GOLD, name: "Nerd Trend", rule: "H4 Supertrend (10, 3) changes direction", total: 26.3, trades: 102, wins: 44, drop: 8, live: true },
  { id: "XAUUSD-DAY-H1", group: GOLD, name: "Nerd Day", rule: "For day trades: H1 change of character in the direction of the H4 trend. The stop is beyond the opposite swing, the target is twice the risk, and the trade closes the same day", total: 16.1, trades: 246, wins: 49, drop: 8, live: true },
  { id: "XAUUSD-SCALP-M5", group: GOLD, name: "Nerd Scalper", rule: "For scalping: M5 fair value gap in the direction of the H1 trend, only between 10 and 11 AM New York time (6 to 7 PM in Kampala, or 5 to 6 PM in the US summer). The entry is good for an hour, the target is twice the risk, and the trade closes by 4 PM New York time", total: 19.6, trades: 333, wins: 39, drop: 15, live: true },
  { id: "XAUUSD-CRTENTRY-H1", group: GOLD, name: "Nerd CRT", rule: "H1 CRT, then an entry at a gap or order block on M15. The target is twice the risk", total: -25.4, trades: 862, wins: 34, drop: 63, live: true },
  { id: "FX-GAP-H4", group: FOREX, name: "Nerd Gap FX", rule: "H4 fair value gap in the direction of the trend", total: -70.7, trades: 1207, wins: 33, drop: 117, live: true },
  { id: "FX-PIN-D1", group: FOREX, name: "Nerd Pin", rule: "Daily pin bar", total: 24.6, trades: 205, wins: 40, drop: 15, live: true },
  { id: "FX-BREAK-H4", group: FOREX, name: "Nerd Break", rule: "H4 break of structure", total: -1.4, trades: 397, wins: 36, drop: 47, live: true }
];

/* The list shows only the name and one line, asked by the admin on 28 December 2026. Everything else is in the details.
   line: the short description under the name. gold.js adds that a strategy lost money. how: the idea in simple words. often: setups, not trades (the test takes one trade at a time). run: most losses in a row.
   years: result in R. 2023 is not in total for gold, and the forex prices start in March 2024 */
const ABOUT = {
  "XAUUSD-GAP-H4": {
    line: "Enters when gold returns to a gap",
    how: "When gold moves fast, three candles in a row can leave a gap where almost nobody traded. Price often comes back to that gap before it moves on. Nerd Gap waits for that return, and only trades in the direction of the trend: buys above the 50-candle average, sells below it.",
    market: "Gold, on the 4-hour chart (H4)",
    entry: "A waiting order at the edge of the gap. If price doesn't come back within 20 candles (a little over 3 trading days), the setup ends.",
    stop: "Just beyond the first of the three candles.", target: "Twice the risk.",
    often: "About 3 a week.", lasts: "Usually about 2 days.", run: 9, years: { 2023: 0.1, 2024: -8.5, 2025: -6.1, 2026: 11.9 },
    know: "Corrected on 27 December 2026: a mistake in our first test made it look profitable. It lost a little."
  },
  "XAUUSD-TREND-H4": {
    line: "Follows gold's big moves for days or weeks",
    how: "Supertrend (10, 3) is a line that follows price and changes side when the trend turns. Nerd Trend buys when it turns up, sells when it turns down, and stays in for as long as the move lasts. Many small losses are paid for by a few big wins.",
    market: "Gold, on the 4-hour chart (H4)",
    entry: "Straight away, when the H4 candle that turns the line has closed.",
    stop: "Three times the average candle size away from the entry.", target: "No fixed target. The trade ends when the Supertrend turns the other way.",
    often: "About 3 a month. Nearly half of all weeks have none.", lasts: "Usually about a week, sometimes two or more.", run: 5, years: { 2023: 7.3, 2024: 1.2, 2025: 9.6, 2026: 15.5 },
    know: "All the profit since 2024 came from buys, while gold was rising strongly. The sells lost a little. If gold stops rising, expect less."
  },
  "XAUUSD-DAY-H1": {
    line: "Gold day trades, closed the same day",
    how: "A change of character is the first sign that a move is turning: price closes beyond the last high or low that stood against it. Nerd Day takes that turn only when it goes back in the direction of the bigger H4 trend.",
    market: "Gold, on the 1-hour chart (H1), with the trend from H4",
    entry: "Straight away, when the H1 candle has closed. No new trades from 4 PM New York time until the next trading day begins.",
    stop: "Beyond the last swing on the other side, often about $22 away.", target: "Twice the risk. If neither is reached, close the trade at 4:45 PM New York time: 12:45 AM in Kampala, or 11:45 PM in the US summer.",
    often: "1 or 2 a week.", lasts: "Usually about 8 hours. It always closes before the trading day ends.", run: 6, years: { 2023: 20.3, 2024: 3.4, 2025: 5.5, 2026: 7.3 },
    know: "More than half of its profit came in 2023. The years since then were much smaller. We picked it as the best of 266 versions we tested, so luck may have helped. It isn't proven on live prices."
  },
  "XAUUSD-SCALP-M5": {
    line: "Quick gold trades on the 5-minute chart",
    how: "The first hour after 10 AM in New York is often a fast one for gold. Nerd Scalper looks for a price gap left by three quick candles, and enters when price comes back to it, only in the direction of the H1 trend.",
    market: "Gold, on the 5-minute chart (M5), with the trend from H1",
    entry: "A waiting order at the edge of the gap, good for one hour. Setups come between 6 and 7 PM in Kampala, or 5 and 6 PM in the US summer.",
    stop: "Just beyond the first of the three candles, often about $6 away.", target: "Twice the risk. If neither is reached, close the trade at 4 PM New York time: midnight in Kampala, or 11 PM in the US summer.",
    often: "2 to 5 a week. About half of trading days have none, and about 1 week in 20 has none at all.", lasts: "Usually about an hour.", run: 9, years: { 2023: -14.5, 2024: 1.2, 2025: 8.5, 2026: 9.8 },
    know: "The stop is small, so the spread takes a big part of every trade. From 2023 to 2026 it made only about 5% in total, and slightly higher costs would turn that into a loss. We picked it as the best of 168 scalping versions, so luck may have helped. It isn't proven on live prices."
  },
  "XAUUSD-CRTENTRY-H1": {
    line: "Trades gold after a false breakout",
    how: "CRT means candle range theory. One H1 candle goes past the high or low of the candle before it, takes out the stops there, and closes back inside. That often means the move was a trap. Nerd CRT then looks for a good price on M15 to trade the other way.",
    market: "Gold, found on the 1-hour chart (H1), entered on the 15-minute chart (M15)",
    entry: "A waiting order at a gap or order block that forms on M15 within 4 hours. The entry is good for 8 hours.",
    stop: "Beyond the point where the trap ended.", target: "Twice the risk.",
    often: "About 9 a week.", lasts: "Usually 2 to 3 hours.", run: 12, years: { 2023: -51.3, 2024: -54.9, 2025: 3.7, 2026: 25.7 },
    know: "It lost heavily for two years before its better ones. Since 2024 its buys made money and its sells lost more than that. The other CRT versions we tested on MetaTrader's candles lost even more."
  },
  "FX-GAP-H4": {
    line: "Enters when price returns to a gap",
    how: "The same idea as Nerd Gap, on forex. When price moves fast, three candles in a row can leave a gap. Nerd Gap FX waits for price to come back to it, and only trades in the direction of the trend.",
    market: "Nine forex pairs, on the 4-hour chart (H4)",
    entry: "A waiting order at the edge of the gap. If price doesn't come back within 20 candles (a little over 3 trading days), the setup ends.",
    stop: "Just beyond the first of the three candles.", target: "Twice the risk.",
    often: "About 27 a week on all nine pairs together.", lasts: "Usually about 2 days.", run: 21, years: { 2024: -10.6, 2025: -48.0, 2026: -12.1 },
    know: "It lost in every year we tested, and on seven of the nine pairs. Corrected on 27 December 2026: a mistake in our first test made it look profitable."
  },
  "FX-PIN-D1": {
    line: "Trades long wicks on the daily chart",
    how: "A pin bar is a daily candle with a long wick and a small body. Price went far in one direction, was pushed back, and closed near where it started. Nerd Pin trades in the direction of that push back.",
    market: "Nine forex pairs, on the daily chart (D1)",
    entry: "Straight away, when the daily candle has closed. The candle must be at least as big as an average day, and its wick at least twice its body.",
    stop: "Just beyond the end of the wick.", target: "Twice the risk.",
    often: "About 2 a week on all nine pairs together. About 1 week in 3 has none.", lasts: "Usually about 6 days.", run: 11, years: { 2024: 10.5, 2025: 4.5, 2026: 9.6 },
    know: "It made money in each year we tested, but 205 trades is a small number, so this could still be luck. All the profit came from buys."
  },
  "FX-BREAK-H4": {
    line: "Joins a trend that keeps going",
    how: "A trend moves in steps. When price closes beyond the last high in an uptrend, or the last low in a downtrend, the trend is still alive. Nerd Break joins it at that moment.",
    market: "Nine forex pairs, on the 4-hour chart (H4)",
    entry: "Straight away, when the H4 candle has closed beyond the last swing.",
    stop: "Beyond the last swing on the other side.", target: "Twice the risk.",
    often: "About 10 a week on all nine pairs together.", lasts: "Usually about a week.", run: 15, years: { 2024: 12.9, 2025: -24.4, 2026: 10.0 },
    know: "Treat it as break-even. Starting the test a few days earlier or later moved the result between about -10% and +8%. Until 28 December 2026 we showed the +8%."
  }
};
LIST.forEach((s) => { s.about = ABOUT[s.id]; });
const groups = [GOLD, FOREX];
export const STRATEGIES = LIST.sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group) || b.total - a.total);

/* The admin gets a notification for every strategy, new ones too, with nothing to tick: asked by the admin on 29 December 2026.
   These are for the admin alone. Members never see them, so they are saved apart (gold-alerts.mjs). Test result: the one from 27 December 2026, up to December 2026 */
export const ADMIN_ONLY = [{ id: "FX-GAP-H1", name: "Nerd Fast Gap", rule: "H1 fair value gap in the direction of the trend", total: -382.9, trades: 4436, wins: 32, live: true, adminOnly: true }];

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
  ? [...STRATEGIES, ...ADMIN_ONLY].find((s) => s.live && s.id === `${a.symbol ? "FX" : "XAUUSD"}-${a.kind}-${a.tf}`) : undefined);
export const adminOnly = (a) => strategyOf(a)?.adminOnly === true;
