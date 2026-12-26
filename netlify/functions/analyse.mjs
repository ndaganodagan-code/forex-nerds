/* =====================================================================
   FOREX NERDS — SCREENSHOT AUTO ANALYSIS (server function)
   ---------------------------------------------------------------------
   Receives 3 to 5 chart screenshots from the website, sends them to an
   AI vision model together with the Forex Nerds
   rulebook (built from the CRT, SMC, XAUUSD Bible and BabyPips material),
   and returns a structured analysis as JSON.

   For every member after a free login, 3 analyses a day each (the owner's
   choice, 26 Dec 2026). The count is kept in netlify/lib/daily-uses.mjs.

   Visitors choose a trading style first:
     swing = Daily + H4 + H1,  scalp = H1 + M15 + M5,
   and may add up to 2 screenshots of other timeframes.
   The reply describes the chart, estimates the chances of each side, says
   where key levels sit so the page can draw them on the screenshot, and may
   include an example plan (entry, stop, targets) if the page asks for one. The page checks every mark
   and plan before showing it. Requests without a style (H4 + H1 + M15/M5)
   still work and never include a plan.

   Pick ONE provider by adding its key in Netlify → Environment variables.
   The first key found is used, in this order:

     GEMINI_API_KEY      FREE  — Google AI Studio (aistudio.google.com)
     GROQ_API_KEY        FREE  — GroqCloud (console.groq.com)
     ANTHROPIC_API_KEY   paid  — Claude (console.anthropic.com)

   Optional:
     GEMINI_MODEL        default: gemini-flash-latest
     GROQ_MODEL          default: qwen/qwen3.6-27b
     ANTHROPIC_MODEL     default: claude-sonnet-5-5
     ALLOWED_ORIGIN      e.g. https://forexnerds.netlify.app (blocks other
                         sites from using your key)
   ===================================================================== */

import { memberFromRequest } from "../lib/members.mjs";
import { DAILY_LIMIT, takeUse } from "../lib/daily-uses.mjs";

export const config = { path: "/api/analyse" };

const MAX_IMAGE_BYTES = 3_000_000; // per image, after base64 decoding

const BASE_RULES = `
You are the analysis engine for "Forex Nerds by Notoriety", a forex research and education website.
You receive three to five chart screenshots of ONE instrument, from the highest timeframe to the lowest.
Analyse them top-down using ONLY the methodology below.

METHODOLOGY

1. Top-down (XAUUSD Bible, CRT guide)
 - Highest timeframe = narrative and reference range. Middle = refine context, see whether a range boundary was swept. Lower = confirmation (reclaim, displacement, market structure shift, fair value gap).
 - Never treat the last, still-forming candle as confirmed.

2. Candle Range Theory (Advanced CRT Gold guide)
 - Reference candle: a COMPLETED candle; its high = Range High (RH), its low = Range Low (RL), Equilibrium EQ = (RH + RL) / 2.
 - Bullish CRT: price trades below RL, then a candle CLOSES back inside the range.
 - Bearish CRT: price trades above RH, then a candle CLOSES back inside the range.
 - A sweep alone is not proof of a reversal. Candle 3 expansion is a hypothesis, not a certainty.
 - Above EQ = premium, below EQ = discount (context, not a trigger).
 - Common failure modes: treating every wick as a sweep, labelling candles after the fact to force a pattern.

3. Smart Money Concepts (SMC guide)
 - Uptrend = higher highs and higher lows; a close above the previous high = bullish Break of Structure (BOS).
 - Downtrend = lower highs and lower lows; a close below the previous low = bearish BOS.
 - Change of Character (CHOCH): in an uptrend, price breaks the last higher low; in a downtrend, price breaks the last lower high.
 - Liquidity grab = false breakout of a recent high/low (or equal highs/lows) followed by reversal.
 - "No change of character after the liquidity grab → the setup is not confirmed."
 - Order blocks = zones where price reversed strongly; stronger on higher timeframes.
 - Fair Value Gap (FVG) = three-candle imbalance after a fast move; price often retraces into it, but not always.

4. Gold & key levels (XAUUSD Bible)
 - Psychological / round-number levels (every 50 pips; on gold every $5) and F&R zones (levels touched frequently and recently) act as support/resistance.
 - More confirmations = higher probability ("3 of 4 is good, 4 of 4 is better").

5. Technical (BabyPips)
 - If moving averages or RSI are visible, use them: price above/below a rising/falling MA, RSI above 70 overbought, below 30 oversold.

HOW TO SCORE
 - Weigh bullish versus bearish evidence across the timeframes. Higher timeframes carry more weight; a confirmed sweep + reclaim + CHOCH/MSS carries the most.
 - "bullish" and "bearish" are whole-number percentages that add up to 100. Use roughly 50/50 when evidence is mixed. Avoid extreme values (above 85) unless the evidence is overwhelming on all timeframes.

STRICT RULES
 - Only describe what is actually visible. If a price is not readable, say "near the previous high" etc. instead of inventing a number. Read prices from the axis only when legible.
 - Be strict with patterns. Set "found" to true only when you can point to the exact candles and price. Most charts show only a few of them; reporting none is a good answer. A pattern that is merely possible is "found": false.
 - If a screenshot is not a price chart, is unreadable, or the images clearly show different instruments, set "valid" to false and explain briefly in "problem".
 - Plain, friendly English for beginners. Short sentences. Each "reading" at most 2 sentences.
`;

/* Every timeframe a visitor can upload, highest first */
const ALL_TFS = ["W1", "D1", "H4", "H1", "M30", "M15", "M5", "M1"];
const MAX_EXTRA = 2;

/* Which screenshots each trading style needs, highest timeframe first */
const STYLES = {
  swing: { tfs: ["D1", "H4", "H1"], about: "a SWING trader, who holds trades for days: wider stops beyond a major swing point and bigger targets at higher-timeframe levels" },
  scalp: { tfs: ["H1", "M15", "M5"], about: "a SCALPER, who holds trades for minutes to a few hours: tight stops just beyond the latest M5/M15 swing point and quick targets at the nearest levels" }
};

function buildRules(style, tfs, wantPlan) {
  const a = tfs[0];
  const plan = wantPlan ? `
EXAMPLE PLAN
 - The reader is ${STYLES[style].about}.
 - "plan" is an educational example, not an instruction. If "bullish" or "bearish" is 60 or more, give a plan in that direction. Set "plan" to null when the picture is more mixed than that, or when you can't read the prices it needs.
 - Entry, stop and targets must sit inside the price range shown on the charts. The entry may wait for price to come back to a level.
 - long: stop below entry, targets above entry. short: stop above entry, targets below entry. The first target must be at least as far from the entry as the stop is.
 - "condition" = what must happen first (for example a candle close back above a level). "why" = one short sentence.
` : `
 - Do NOT tell the user to buy or sell. Do NOT give entries, stop losses, take profits or lot sizes. Describe what the chart shows and the chances of each side only.
`;
  const drawing = style ? `
DRAWING ON THE CHART
 The website draws your marks on the reader's own screenshots, so positions must be exact. All positions are whole numbers from 0 to 1000, relative to that image: y from the top, x from the left.
 - "axis": some charts are followed by a "price labels" picture: numbered rows cut from that chart's price scale. For each one, give the number printed in every row: "n" is the blue row number, "price" is the full number exactly as printed, or null if the row is not a complete price. Do not guess and do not fill in a pattern.
 - "marks": usually 2 to 4 per image, only the ones that matter most. Cover the levels you talk about in "levels" and "plan".
     type "line": a horizontal level at "price".
     type "zone": an area between "price" and "price2" (fair value gap, order block, supply or demand), starting at the candles at "x".
     type "point": one candle's wick tip at "price" and "x" (a swing high, swing low or liquidity sweep). "side" is "high" if it marks the top of a candle, "low" if the bottom.
   "label" at most 3 words. "note" one short sentence saying why it matters. "bias" is bullish, bearish or neutral.
 - Leave out any mark whose price you cannot read reliably.
` : "";
  const extra = style ? `,
  "axis": [ { "tf": "${a}", "labels": [ { "n": 1, "price": 2650.0 }, { "n": 2, "price": null } ] } ],
  "marks": [ { "tf": "${a}", "type": "line", "price": 2650.5, "price2": null, "x": null, "side": "", "label": "Range high", "note": "...", "bias": "bearish" } ]${wantPlan ? `,
  "plan": { "direction": "long | short", "entry": 2640.0, "stop": 2632.0, "targets": [2650.0, 2662.0], "condition": "...", "why": "..." }` : ""}` : "";
  return BASE_RULES + plan + drawing + `
Reply with ONLY a JSON object, no markdown, in exactly this shape:
{
  "valid": true,
  "problem": "",
  "instrument": "e.g. XAU/USD or Unknown",
  "headline": "one short sentence describing the overall picture",
  "bullish": 60,
  "bearish": 40,
  "timeframes": [
${tfs.map((tf) => `    { "tf": "${tf}", "structure": "bullish | bearish | ranging", "bullish": 55, "reading": "..." }`).join(",\n")}
  ],
  "concepts": [
    { "name": "CRT", "found": true, "note": "short note" },
    { "name": "Liquidity sweep", "found": false, "note": "" },
    { "name": "BOS / CHOCH", "found": false, "note": "" },
    { "name": "Fair value gap", "found": false, "note": "" },
    { "name": "Order block", "found": false, "note": "" },
    { "name": "Premium / discount", "found": true, "note": "" }
  ],
  "levels": [ { "label": "Range high", "value": "2650 or 'previous high'" } ],
  "bullishCase": ["what would strengthen the bullish side", "..."],
  "bearishCase": ["what would strengthen the bearish side", "..."]${extra}
}
Use exactly these timeframe names: ${tfs.join(", ")}. Give at most 5 levels and at most 3 points per case.
`;
}

/* ---------------- AI providers ----------------
   Each returns the model's raw text reply, or throws { status, message }. */
const fail = (status, message) => Object.assign(new Error(message), { status });

/* Each chart, followed by the numbered strip of its price labels if the page sent one */
const withStrips = (images) => images.flatMap((i) => [
  { name: `${i.tf} chart`, type: i.type, data: i.data },
  ...(i.scale ? [{ name: `${i.tf} price labels`, type: "image/jpeg", data: i.scale }] : [])
]);

/* Google's models are sometimes overloaded (503), out of free quota (429) or
   retired (404). When that happens, try the next model in this list. */
const GEMINI_BACKUPS = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"];
const GEMINI_TOTAL_MS = 100_000; // give up after this (Vercel allows up to 300 seconds)
const GEMINI_MODEL_MS = 35_000;  // longest wait for one model while backups remain

async function callGemini(images, prompt, rules, deadline) {
  const models = [...new Set([process.env.GEMINI_MODEL || "gemini-flash-latest", ...GEMINI_BACKUPS])];
  const queue = [...models, ...models]; // overloads often pass in seconds, so go round twice
  let last;
  for (const [i, model] of queue.entries()) {
    if (i === models.length) {
      if (last.status === 429) break; // out of free quota: trying again won't help
      await new Promise((ok) => setTimeout(ok, 3000));
    }
    const left = deadline - Date.now();
    if (last && left < 5000) break;
    const wait = i === queue.length - 1 ? left : Math.min(left, GEMINI_MODEL_MS);
    try {
      return await callGeminiModel(model, images, prompt, rules, AbortSignal.timeout(Math.max(wait, 1000)));
    } catch (e) {
      last = e.name === "TimeoutError" ? fail(504, "timeout") : e;
      console.warn("Gemini model failed", model, last.status, String(last.message).slice(0, 300));
      if (![404, 429, 500, 502, 503, 504].includes(last.status)) break;
    }
  }
  throw last;
}

async function callGeminiModel(model, images, prompt, rules, signal) {
  const parts = [];
  for (const img of withStrips(images)) {
    parts.push({ text: `${img.name}:` });
    parts.push({ inline_data: { mime_type: img.type, data: img.data } });
  }
  parts.push({ text: prompt });
  const generationConfig = { responseMimeType: "application/json", temperature: 0.2, maxOutputTokens: 24000 };
  // Gemini 3 models think at length by default, which made visitors wait over a minute
  if (/^gemini-(3|flash)/.test(model)) generationConfig.thinkingConfig = { thinkingLevel: "low" };
  const started = Date.now();
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: rules }] },
      contents: [{ role: "user", parts }],
      generationConfig
    })
  });
  if (!r.ok) throw fail(r.status, await r.text());
  const d = await r.json();
  const cand = (d.candidates || [])[0];
  if (!cand) throw fail(502, "no_candidate " + JSON.stringify(d.promptFeedback || {}).slice(0, 200));
  const text = (cand.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");
  if (!text) throw fail(502, "empty_reply finishReason=" + cand.finishReason);
  console.log("Gemini answered", model, d.modelVersion || "", `${Math.round((Date.now() - started) / 1000)}s`);
  return { text, finish: cand.finishReason };
}

async function callGroq(images, prompt, rules) {
  const model = process.env.GROQ_MODEL || "qwen/qwen3.6-27b";
  const content = [];
  for (const img of withStrips(images)) {
    content.push({ type: "text", text: `${img.name}:` });
    content.push({ type: "image_url", image_url: { url: `data:${img.type};base64,${img.data}` } });
  }
  content.push({ type: "text", text: prompt });
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify({
      model, temperature: 0.2, max_tokens: 8000,
      messages: [{ role: "system", content: rules }, { role: "user", content }]
    })
  });
  if (!r.ok) throw fail(r.status, await r.text());
  const d = await r.json();
  return { text: d.choices?.[0]?.message?.content || "", finish: d.choices?.[0]?.finish_reason };
}

async function callAnthropic(images, prompt, rules) {
  const model = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
  const content = [];
  for (const img of withStrips(images)) {
    content.push({ type: "text", text: `${img.name}:` });
    content.push({ type: "image", source: { type: "base64", media_type: img.type, data: img.data } });
  }
  content.push({ type: "text", text: prompt });
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model, max_tokens: 6000, system: rules, messages: [{ role: "user", content }] })
  });
  if (!r.ok) throw fail(r.status, await r.text());
  const d = await r.json();
  return { text: (d.content || []).filter((c) => c.type === "text").map((c) => c.text).join(""), finish: d.stop_reason };
}

/* Pull a JSON object out of a model reply, tolerating code fences,
   <think> blocks, smart quotes and trailing commas. */
function parseReply(text) {
  let t = String(text || "").replace(/<think>[\s\S]*?<\/think>/g, "").replace(/```(?:json)?/gi, "");
  const start = t.indexOf("{"), end = t.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no_json");
  t = t.slice(start, end + 1);
  try { return JSON.parse(t); } catch {}
  const fixed = t.replace(/[\u201C\u201D]/g, '"').replace(/,\s*([}\]])/g, "$1").replace(/[\u0000-\u0019]+/g, " ");
  return JSON.parse(fixed);
}

function pickProvider() {
  if (process.env.GEMINI_API_KEY) return callGemini;
  if (process.env.GROQ_API_KEY) return callGroq;
  if (process.env.ANTHROPIC_API_KEY) return callAnthropic;
  return null;
}

const json = (status, body, origin) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": origin || "*",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Allow-Methods": "POST, OPTIONS"
    }
  });

const clamp = (n, d = 50) => {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : d;
};

/* ---------------- drawing data and example plan ---------------- */
const num = (v) => {
  const n = typeof v === "string" ? parseFloat(v.replace(/[,\s]/g, "")) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const pos = (v) => { const n = num(v); return n !== null && n >= 0 && n <= 1000 ? n : null; };
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);

function cleanAxis(axis, order) {
  return list(axis).filter((a) => order.includes(a.tf)).slice(0, order.length).map((a) => ({
    tf: a.tf,
    labels: list(a.labels).slice(0, 20).map((l) => ({ n: num(l.n), price: num(l.price) }))
      .filter((l) => l.price !== null && l.price > 0 && Number.isInteger(l.n) && l.n > 0)
  }));
}

function cleanMarks(marks, order) {
  const perTf = {};
  return list(marks).map((m) => ({
    tf: m.tf, type: m.type, price: num(m.price), price2: num(m.price2), x: pos(m.x),
    side: m.side === "high" || m.side === "low" ? m.side : "",
    label: String(m.label || "").slice(0, 40), note: String(m.note || "").slice(0, 200),
    bias: ["bullish", "bearish"].includes(m.bias) ? m.bias : "neutral"
  })).filter((m) => {
    if (!order.includes(m.tf) || !m.label || m.price === null) return false;
    if (m.type === "zone" && (m.price2 === null || m.price2 === m.price || m.x === null)) return false;
    if (m.type === "point" && (m.x === null || !m.side)) return false;
    if (!["line", "zone", "point"].includes(m.type)) return false;
    return (perTf[m.tf] = (perTf[m.tf] || 0) + 1) <= 4;
  });
}

/* Drop any plan that doesn't add up: wrong-side stop or targets, or a first
   target closer than the stop. */
function cleanPlan(p) {
  if (!p || typeof p !== "object" || !["long", "short"].includes(p.direction)) return null;
  const dir = p.direction === "long" ? 1 : -1, entry = num(p.entry), stop = num(p.stop);
  if (entry === null || stop === null || entry <= 0 || stop <= 0) return null;
  const risk = (entry - stop) * dir;
  if (risk <= 0) return null;
  const targets = (Array.isArray(p.targets) ? p.targets : []).map(num).filter((t) => t !== null && (t - entry) * dir > 0)
    .sort((a, b) => (a - b) * dir).slice(0, 3);
  if (!targets.length || (targets[0] - entry) * dir < risk * 0.999) return null;
  return { direction: p.direction, entry, stop, targets, condition: String(p.condition || "").slice(0, 240), why: String(p.why || "").slice(0, 240) };
}

export default async (req) => {
  const allowed = process.env.ALLOWED_ORIGIN;
  const origin = req.headers.get("origin") || "";
  const corsOrigin = allowed || "*";

  if (req.method === "OPTIONS") return json(204, {}, corsOrigin);
  if (req.method === "GET") {
    // Quick health check: open /api/analyse in a browser
    const p = process.env.GEMINI_API_KEY ? "gemini" : process.env.GROQ_API_KEY ? "groq" : process.env.ANTHROPIC_API_KEY ? "anthropic" : "none";
    const model = p === "gemini" ? (process.env.GEMINI_MODEL || "gemini-flash-latest") : p === "groq" ? (process.env.GROQ_MODEL || "qwen/qwen3.6-27b") : p === "anthropic" ? (process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5") : "";
    return json(200, { ok: p !== "none", provider: p, model, version: 6 }, corsOrigin);
  }
  if (req.method !== "POST") return json(405, { error: "Use POST" }, corsOrigin);
  // Only pages of this website may use the AI key, not other websites
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || new URL(req.url).host;
  if (origin && origin !== allowed && origin.replace(/^https?:\/\//, "") !== host) return json(403, { error: "Not allowed" }, corsOrigin);
  const provider = pickProvider();
  if (!provider) return json(503, { error: "not_configured" }, corsOrigin);

  const unsure = { error: "We couldn't check your login just now. Please try again in a minute.", code: "login_check" };
  let uid;
  try { uid = await memberFromRequest(req); }
  catch (e) { console.error("Login not checked", e); return json(503, unsure, corsOrigin); }
  if (!uid) return json(401, { error: "Please log in to analyse your charts.", code: "login" }, corsOrigin);

  let body;
  try { body = await req.json(); } catch { return json(400, { error: "Bad request" }, corsOrigin); }

  const images = Array.isArray(body.images) ? body.images : [];
  const tfs = images.map((i) => i && i.tf);
  const style = Object.hasOwn(STYLES, body.style) ? body.style : "";
  const needed = style ? STYLES[style].tfs : ["H4", "H1", tfs.includes("M5") ? "M5" : "M15"];
  if (!needed.every((tf) => tfs.includes(tf))) {
    return json(400, { error: `Please upload ${needed[0] === "D1" ? "Daily" : needed[0]}, ${needed[1]} and ${style ? needed[2] : "M15 (or M5)"} screenshots.` }, corsOrigin);
  }
  if (new Set(tfs).size !== tfs.length || !tfs.every((tf) => ALL_TFS.includes(tf)) || tfs.length > needed.length + (style ? MAX_EXTRA : 0)) {
    return json(400, { error: `Add each timeframe once, with up to ${MAX_EXTRA} extra screenshots.` }, corsOrigin);
  }
  const wantPlan = !!style && body.plan === true;
  const order = ALL_TFS.filter((tf) => tfs.includes(tf));
  for (const img of images) {
    if (!/^image\/(jpeg|png|webp)$/.test(img.type || "") || typeof img.data !== "string") {
      return json(400, { error: "Screenshots must be JPG, PNG or WebP images." }, corsOrigin);
    }
    img.scale = style && typeof img.scale === "string" && img.scale.length < 400_000 ? img.scale : "";
    if (img.data.length * 0.75 > MAX_IMAGE_BYTES) return json(413, { error: "One of the screenshots is too large." }, corsOrigin);
  }

  const ordered = order.map((tf) => images.find((i) => i.tf === tf));
  const pair = String(body.pair || "").slice(0, 20).replace(/[^\w/ .-]/g, "");
  const prompt = `Analyse these ${order.length} screenshots top-down (${order.join(" → ")})${pair ? ` for ${pair}` : ""}. Reply with the JSON object only.`;

  const rules = buildRules(style, order, wantPlan);
  let use;
  try { use = await takeUse(uid); }
  catch (e) { console.error("Daily uses not checked", e); return json(503, unsure, corsOrigin); }
  if (use.refused) {
    return json(429, {
      error: use.refused === "used"
        ? `You've used your ${DAILY_LIMIT} free analyses for today. You get ${DAILY_LIMIT} more after midnight, Uganda time.`
        : "Too many of today's screenshots couldn't be read as charts. Please try again after midnight, Uganda time.",
      code: "daily_limit"
    }, corsOrigin);
  }

  const deadline = Date.now() + GEMINI_TOTAL_MS;
  let out = null, lastInfo = "";
  for (let attempt = 1; attempt <= 2 && !out; attempt++) {
    const ask = attempt === 1 ? prompt : prompt + " IMPORTANT: your previous reply was not valid JSON. Reply with one complete, valid JSON object only — keep every text field short.";
    let reply;
    try {
      reply = await provider(ordered, ask, rules, deadline);
    } catch (e) {
      console.error("AI provider error", e.status, String(e.message).slice(0, 1500));
      await use.giveBack();
      if (e.status === 429) return json(429, { error: "The free analysis limit is busy right now — please try again in a minute.", code: "rate_limited" }, corsOrigin);
      if (e.status === 400 || e.status === 404) return json(502, { error: "The analysis service rejected the request. Check the model name and API key.", code: `provider_${e.status}` }, corsOrigin);
      if (e.status === 401 || e.status === 403) return json(502, { error: "The API key was refused. Check the key in the environment variables.", code: `provider_${e.status}` }, corsOrigin);
      if (e.status === 503 || e.status === 504) return json(503, { error: "The AI is very busy right now. Your screenshots are still here, so please try again in a minute.", code: "busy" }, corsOrigin);
      return json(502, { error: "The analysis service had a problem. Please try again.", code: `provider_${e.status || "error"}` }, corsOrigin);
    }
    try {
      out = parseReply(reply.text);
    } catch (e) {
      lastInfo = `finish=${reply.finish || "?"} len=${(reply.text || "").length}`;
      console.error(`Unreadable reply (attempt ${attempt}) ${lastInfo}:`, String(reply.text).slice(0, 3000));
    }
  }
  if (!out || out.valid === false) await use.giveBack(true);
  if (!out) return json(502, { error: "Couldn't read the analysis. Please try again.", code: "bad_json " + lastInfo }, corsOrigin);

  // Normalise so the page can trust the shape
  const bull = clamp(out.bullish);
  const result = {
    valid: out.valid !== false,
    problem: String(out.problem || ""),
    instrument: String(out.instrument || "Unknown"),
    headline: String(out.headline || ""),
    bullish: bull,
    bearish: 100 - bull,
    timeframes: (Array.isArray(out.timeframes) ? out.timeframes : []).slice(0, order.length).map((t, i) => ({
      tf: String(t.tf || order[i]),
      structure: ["bullish", "bearish", "ranging"].includes(String(t.structure).toLowerCase()) ? String(t.structure).toLowerCase() : "ranging",
      bullish: clamp(t.bullish),
      reading: String(t.reading || "")
    })),
    concepts: (Array.isArray(out.concepts) ? out.concepts : []).slice(0, 8).map((c) => ({
      name: String(c.name || ""), found: !!c.found, note: String(c.note || "")
    })),
    levels: (Array.isArray(out.levels) ? out.levels : []).slice(0, 5).map((l) => ({ label: String(l.label || ""), value: String(l.value || "") })),
    bullishCase: (Array.isArray(out.bullishCase) ? out.bullishCase : []).slice(0, 3).map(String),
    bearishCase: (Array.isArray(out.bearishCase) ? out.bearishCase : []).slice(0, 3).map(String)
  };
  if (style) Object.assign(result, { style, axis: cleanAxis(out.axis, order), marks: cleanMarks(out.marks, order), plan: wantPlan ? cleanPlan(out.plan) : null });
  if (result.valid) result.left = use.left;
  return json(200, result, corsOrigin);
};
