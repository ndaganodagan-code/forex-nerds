/* =====================================================================
   FOREX NERDS BY NOTORIETY — EDITABLE CONTENT
   ---------------------------------------------------------------------
   Update this file every week to publish new setups and analysis.
   You don't need to touch index.html, styles.css or app.js.

   Tip: open this file in Notepad / VS Code, change the text between
   the quotes, save, and refresh the website.
   ===================================================================== */

window.FN = {

  /* ---------- Your links ---------- */
  links: {
    copyTrading: "https://my.hfm.com/en/copy-trading/provider-details?provider=147068614",
    openAccount: "https://www.hfm.com/sv/en/?refid=30607550",
    // Optional: add your social / contact links (leave "" to hide)
    whatsapp: "https://wa.me/256779652060",
    telegram: "https://t.me/forexnerdsbynotoriety",
    instagram: "",
    tiktok: "",
    email: "info@forexnerds.online"
  },

  /* ---------- Contact details (shown in the "Contact" section) ---------- */
  contact: {
    whatsappNumber: "256779652060",          // digits only, with country code
    whatsappDisplay: "+256 779 652 060",
    email: "info@forexnerds.online",
    telegramHandle: "forexnerdsbynotoriety"  // without the @
  },

  /* ---------- This week's labels ---------- */
  weekLabel: "Week of 23 – 27 Nov 2026",

  /* ---------- Weekly outlook (short summary) ---------- */
  outlook: {
    title: "Weekly Outlook",
    summary: "Dollar strength is the theme to watch. We're tracking how EUR/USD and Gold react at last week's highs and lows before committing to a direction.",
    points: [
      "Watch last week's high and low on the majors for liquidity sweeps.",
      "Gold: wait for a clean H4 range before looking for entries.",
      "High-impact USD data mid-week — reduce size around releases."
    ]
  },

  /* ---------- Trade setups ----------
     access: "free" (everyone sees it) or "premium" (needs a free login)
     direction: "Bullish" or "Bearish"
     Set example:true to show the "Sample" badge (remove when real). */
  setups: [
    {
      access: "free",
      example: true,
      instrument: "XAU/USD",
      direction: "Bullish",
      timeframe: "H1",
      entry: "Published Monday",
      stop: "Published Monday",
      target: "Published Monday",
      note: "Waiting for a CRT sweep of the Asian low, then an SMC break of structure to confirm."
    },
    {
      access: "premium",
      instrument: "EUR/USD",
      direction: "Bearish",
      timeframe: "H4",
      note: "Entry, invalidation and target are free for members. Log in to see them."
    },
    {
      access: "premium",
      instrument: "GBP/USD",
      direction: "Bullish",
      timeframe: "H1",
      note: "Entry, invalidation and target are free for members. Log in to see them."
    }
  ],

  /* ---------- My DAILY analysis (table under the chart) ----------
     Update this every day. It's analysis only — no buy / sell calls.
     One entry per instrument. Each can have one or more rows:
       analysis:  what you see on the chart (structure, liquidity, ranges…)
       levels:    optional — key levels to watch, e.g. "2,650 · 2,632 · 2,610"
     Optional per instrument:
       chart:        your marked-up screenshot. Put the image in assets/analysis/
                     and write its path, e.g. "assets/analysis/xauusd.png"
       chartCaption: a short line under the image
     Set sample:true to show a "Sample" badge until you write your own. */
  instrumentAnalysis: {
    EURUSD: { updated: "25 Nov 2026", sample: true, rows: [
      { analysis: "Price swept last week's low and closed back inside the range. 1.0550 is the swing high that decides the next leg.", levels: "1.0550 · 1.0500 · 1.0460" },
      { analysis: "Pulling back into an order block from the last push up. Structure is mixed for now.", levels: "1.0510 · 1.0485" }
    ]},
    GBPUSD: { updated: "25 Nov 2026", sample: true, rows: [
      { analysis: "Higher lows still holding. Liquidity is resting above the Asian high.", levels: "1.2700 · 1.2640" }
    ]},
    USDJPY: { updated: "25 Nov 2026", sample: true, rows: [
      { analysis: "Rejected from a premium zone, and a CRT candle formed on the daily. Watching how price reacts at equilibrium.", levels: "155.00 · 153.20 · 151.40" }
    ]},
    XAUUSD: { updated: "25 Nov 2026", sample: true, rows: [
      { analysis: "Overall trend is still up. Price is trading in the middle of last week's range.", levels: "2,700 · 2,650 · 2,600" },
      { analysis: "Ranging between key levels with equal highs above and equal lows below — liquidity on both sides.", levels: "2,668 · 2,645 · 2,622" }
    ]},
    USDCHF: { updated: "25 Nov 2026", sample: true, rows: [
      { analysis: "Lower highs forming. The last swing high is the level that would change the structure.", levels: "0.8860 · 0.8790" }
    ]},
    AUDUSD: { updated: "25 Nov 2026", sample: true, rows: [
      { analysis: "Choppy, overlapping candles. No clean structure this week.", levels: "0.6560 · 0.6500" }
    ]},
    NZDUSD: { updated: "25 Nov 2026", sample: true, rows: [
      { analysis: "Moving with AUD. Price is below the weekly open.", levels: "0.5900 · 0.5850" }
    ]},
    USDCAD: { updated: "25 Nov 2026", sample: true, rows: [
      { analysis: "Break of structure to the upside. Price is now pulling back toward the broken level.", levels: "1.4050 · 1.3980" }
    ]},
    XAGUSD: { updated: "25 Nov 2026", sample: true, rows: [
      { analysis: "Tracking Gold. Range is tightening.", levels: "31.80 · 30.90" }
    ]}
  },

  /* ---------- Auto analysis (⚡ button under the chart) ----------
     Free for every member after a free login, 3 a day each (the number is in
     netlify/lib/daily-uses.mjs). They choose swing or scalp and upload their screenshots; the server function
     (netlify/functions/analyse.mjs) reads them with a free AI vision model
     (Google Gemini or Groq). See README for the one-time setup. */
  autoAnalysis: {
    enabled: true,
    endpoint: "/api/analyse",
    showPlan: true   // also show an AI example entry, stop and targets
  },

  /* ---------- Latest analysis cards ---------- */
  analysis: [
    {
      tag: "CRT",
      title: "How the Asian range sets up the London move",
      excerpt: "A simple way to read the first sweep of the day — and why most traders enter too early.",
      read: "4 min read"
    },
    {
      tag: "SMC",
      title: "Order blocks vs. supply zones: what actually matters",
      excerpt: "Cutting through the jargon so you know which levels deserve your attention.",
      read: "6 min read"
    },
    {
      tag: "Risk",
      title: "The 1% rule for small accounts in UGX",
      excerpt: "Position sizing for real-life account sizes, with worked examples.",
      read: "5 min read"
    }
  ],

  /* ---------- Nerd Pro membership ----------
     usd: the price shown everywhere, in US dollars.
     countries: where Mobile Money works, and what it charges in each country's
     own money. The amounts don't follow the exchange rate by themselves. They
     were set on 28 Dec 2026, when $1 was about UGX 4,320, KES 130, TZS 2,794,
     RWF 1,475, CDF 2,263 and XAF 614. To close a country, delete its line.
     Leave dial and number as they are: they check the phone number.
     days: how long one payment lasts. forSale: false stops all buying.
     The website and the payment server both read the prices from here. */
  nerdPro: {
    forSale: true,
    usd: 10,
    days: 30,
    per: "a month",
    countries: {
      UG: { name: "Uganda", currency: "UGX", amount: 43000, networks: "MTN or Airtel", example: "772 123 456", dial: "256", number: /^[37]\d{8}$/ },
      KE: { name: "Kenya", currency: "KES", amount: 1300, networks: "M-Pesa or Airtel", example: "712 345 678", dial: "254", number: /^[17]\d{8}$/ },
      TZ: { name: "Tanzania", currency: "TZS", amount: 28000, networks: "Vodacom, Tigo, Airtel or HaloPesa", example: "754 123 456", dial: "255", number: /^[67]\d{8}$/ },
      RW: { name: "Rwanda", currency: "RWF", amount: 14700, networks: "MTN or Airtel", example: "788 123 456", dial: "250", number: /^7\d{8}$/ },
      CD: { name: "DR Congo", currency: "CDF", amount: 22600, networks: "Vodacom, Airtel or Orange", example: "812 345 678", dial: "243", number: /^[89]\d{8}$/ },
      // Numbers here keep their first 0 after +242
      CG: { name: "Congo (Brazzaville)", currency: "XAF", amount: 6100, networks: "MTN or Airtel", example: "06 123 4567", dial: "242", number: /^0[456]\d{7}$/ }
    }
  },

  /* =================================================================
     SIGNALS — the notification at the top
     -----------------------------------------------------------------
     available: true  → banner and bell show at the top
     available: false → they hide. Nerd Pro can still be bought.
     ================================================================= */
  signals: {
    available: true,
    headline: "New signals are live",
    detail: "2 live · EUR/USD & GBP/USD",
    telegram: "https://t.me/forexnerdsbynotoriety"
  }
};
