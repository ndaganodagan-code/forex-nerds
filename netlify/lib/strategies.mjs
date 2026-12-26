/* Forex Nerds — the named strategies members can be alerted about.
   Change a name or description HERE and it changes on the website and in the emails. Never change an id:
   members' choices are saved under it.

   total, trades, wins, drop: the test on past prices up to December 2026, spreads included. total and drop
   are in R, where 1R is the amount risked on one trade (so with 1% risked, 26R is about 26%).
   Source: strategy-ranking.csv. The website ranks each group from the highest total to the lowest by itself.
   live: false until the MetaTrader sender watches it. Members can't pick it before then. */
const LIST = [
  { id: "XAUUSD-GAP-H4", group: "Gold (since January 2024)", name: "Nerd Gap", rule: "H4 fair value gap in the direction of the trend", total: 26.2, trades: 163, wins: 40, drop: 13, live: true },
  { id: "XAUUSD-TREND-H4", group: "Gold (since January 2024)", name: "Nerd Trend", rule: "H4 Supertrend (10, 3) changes direction", total: 19.7, trades: 59, wins: 41, drop: 8, live: true },
  { id: "FX-GAP-H4", group: "Forex, nine pairs together (since March 2024)", name: "Nerd Gap FX", rule: "H4 fair value gap in the direction of the trend", total: 33.2, trades: 1179, live: false },
  { id: "FX-PIN-D1", group: "Forex, nine pairs together (since March 2024)", name: "Nerd Pin", rule: "Daily pin bar", total: 20.2, trades: 204, live: false },
  { id: "FX-GAP-H1", group: "Forex, nine pairs together (since March 2024)", name: "Nerd Fast Gap", rule: "H1 fair value gap in the direction of the trend", total: 12.8, trades: 4144, live: false },
  { id: "FX-BOS-H4", group: "Forex, nine pairs together (since March 2024)", name: "Nerd Break", rule: "H4 break of structure", total: 7.4, trades: 394, live: false }
];
const groups = [...new Set(LIST.map((s) => s.group))];
export const STRATEGIES = LIST.sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group) || b.total - a.total);

/* The prices each strategy alert carries. GAP waits at entry for 20 candles. TREND has no target: it ends when the Supertrend turns */
export const STRATEGY_PRICES = { GAP: ["entry", "stop", "target"], TREND: ["entry", "stop"] };

/* The strategy an alert belongs to. Undefined for CRT, CHOCH, BOS and sweeps. The sender only watches gold */
export const strategyOf = (a) => (Object.hasOwn(STRATEGY_PRICES, a.kind) ? STRATEGIES.find((s) => s.live && s.id === `XAUUSD-${a.kind}-${a.tf}`) : undefined);
