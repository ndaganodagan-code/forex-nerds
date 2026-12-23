# Forex Nerds by Notoriety — website

Open `index.html` to view the site. All weekly edits happen in `content.js`.

## Posting signals (admin page)
Log in and open `admin.html` → **Signals** → **+ New signal**. You can do it from your phone.
- **Free** signals show in full to everyone. For **Nerd Pro** signals, visitors see only the pair, direction, timeframe and short note. Entry, invalidation, target and the Nerd Pro note go only to members with active Nerd Pro.
- Each signal leaves the website by itself at the end time you choose, and is erased 7 days later. You can also edit or delete it at any time.
- The banner, bell and "Get access" buttons follow your live Nerd Pro signals. With none live, buying is switched off.
- Once you post your first signal, the `setups` in `content.js` are no longer shown.

The **Activity** tab shows new members, visits by logged-in members, payments and signals. It doesn't count visitors who aren't logged in.

## Nerd Pro signals (before the first one is posted)
In `content.js` → `signals`:
- `available: true` shows the gold banner at the top, the ringing bell, and the "Get access · UGX 10,000" buttons.
- `available: false` hides the banner. The buttons then say "No signals right now".
- Change `headline` and `detail` each time you post new signals. You can also change `amount` and the `telegram` link there.

## 📱 Mobile Money payments (Nylon Pay)
The signals pop-up can take MTN and Airtel Money directly. The member enters their number, approves with their PIN on their phone, and the website confirms the payment with Nylon Pay. Then:
- **With member accounts on:** the member must be logged in, and Nerd Pro is switched on for them automatically.
- **Without member accounts:** they get a Telegram button with their payment ID and receipt already typed. Check the ID in your Nylon Pay dashboard before sending signals.

Until the keys below are set, the button stays hidden and the pop-up works through Telegram as before.

**Price and length** are in `content.js` → `signals`: `amount` is the price in UGX, and `proDays` is how many days of Nerd Pro each payment adds (7 to start with). Paying again early adds the days on top.

**Cost:** Nylon Pay's price list (checked 23 Dec 2026) says 3% per Ugandan Mobile Money payment, so UGX 300 on UGX 10,000. Moving money out has its own fee.

### Practice first (no real money, no ID needed)
1. Sign up at nylonpay.com and verify your email. You start in sandbox (practice) mode.
2. In **Accounts**, create a collection account. In **API Settings**, click **Create Key**. The secret is shown only once.
3. In Vercel, open the **forexnerds** project → **Settings → Environment Variables** and add:

| Variable | Value |
|---|---|
| `NYLONPAY_API_KEY` | starts with `npk_test_` |
| `NYLONPAY_API_SECRET` | starts with `nps_test_` |
| `NYLONPAY_WEBHOOK_SECRET` | the secret from step 4 |

4. In Nylon Pay → **Webhooks**, add `https://forexnerds.vercel.app/api/pay/webhook` and copy its secret into the table above. This switches Nerd Pro on even if the member closes the page.
5. Redeploy, then open `https://forexnerds.vercel.app/index.html?paytest=1`. With practice keys the button only shows at that address, so visitors never see it. Practice payments can only unlock an admin's own account.

### Going live
1. In Nylon Pay, open **Settings → KYC**. You need your National ID and a phone number registered in your name. They say approval takes 1 to 2 business days.
2. Create a **live** key and replace the first two values in Vercel with the `npk_live_` and `nps_live_` ones. Check the webhook covers live payments too, then redeploy.
3. Pay once yourself with a real number before telling members.

### Switching on Nerd Pro automatically
Needs the Firebase accounts. In Firebase → **Project settings → Service accounts**, click **Generate new private key**. Open the file, copy everything, and add it in Vercel as `FIREBASE_SERVICE_ACCOUNT`. Then delete the file.

⚠ Keys go **only** in Vercel. Never put them in this folder, on GitHub, or in a chat.

**If something looks wrong:** `https://forexnerds.vercel.app/api/pay/status` should show `"ok": true` and `"mode": "live"`. Vercel → your project → **Logs** shows details. Search there for `PAID BUT NOT UNLOCKED` if a member paid but isn't Pro yet, and upgrade them from `admin.html`.

## How a member requests signals
1. Taps **Get access**, which opens a short window showing the price and what's included. They can add their name if they want.
2. Taps **Request on Telegram**. A message saying they're interested in the signals is written for them and copied.
3. A reminder pops up: **"Don't forget your proof of payment"**.
4. Taps **Got it — open Telegram**. Telegram opens at t.me/forexnerdsbynotoriety with the message already typed. They attach their payment screenshot and send.

## ⚡ Auto analysis (screenshot upload, Nerd Pro only)
Members tap **Auto analyse my charts** under the chart. They choose **Swing trader** (Daily, H4, H1) or **Scalper** (H1, M15, M5), add one screenshot per timeframe of the same pair, and can add up to two more timeframes. The result shows:
- the **bullish vs bearish chances**, with a one-line summary
- an **example plan** with entry, stop and targets, only when the charts agree. It's labelled as made by AI, for learning only. To remove it, set `autoAnalysis.showPlan` to `false` in `content.js`
- **their own charts with pencil marks**: levels, zones and swing points
- a reading for **each timeframe**, **key levels**, what would strengthen each side, and possible patterns

`chart-marks.js` places the marks using the prices printed on the screenshot. If it can't confirm the price scale, it draws nothing on that chart and says so.

**Who can use it:** members with active Nerd Pro, and you as the admin. Everyone else sees a login or "Get Nerd Pro" message. The server checks this too (`netlify/lib/pro.mjs`), so it can't be skipped from the browser. Upgrade or end someone's access in `admin.html`.

### How it works
The screenshots are sent to `netlify/functions/analyse.mjs`, a small server function. It passes them to an AI vision model along with the Forex Nerds rulebook, which is built from the reading material (CRT gold guide, SMC guide, XAUUSD Bible, BabyPips). Your API key stays on the server and is never visible to visitors.

### Choose a provider (free options available)
| Provider | Cost | Where to get the key | Netlify variable |
|---|---|---|---|
| **Google Gemini** (recommended) | Free tier | aistudio.google.com → Get API key | `GEMINI_API_KEY` |
| **Groq** | Free tier | console.groq.com → API Keys | `GROQ_API_KEY` |
| Claude | Paid per request | console.anthropic.com | `ANTHROPIC_API_KEY` |

Add only one key. If you add several, the order above decides which one is used. Free tiers have daily and per-minute limits; when a limit is hit, visitors see "the free analysis limit is busy right now".

On Gemini's free tier, Google may use the uploaded screenshots to improve its products. That's fine for chart screenshots, but it's worth knowing.

### Switching it on (one-time setup)
1. **Get a free key** from Google AI Studio (aistudio.google.com).
2. **Put the site on GitHub.** Create a repository and upload everything in this `website` folder, including the `netlify` folder and `netlify.toml`.
3. **Connect it to Netlify.** At app.netlify.com, choose **Add new site → Import from GitHub** and pick the repository. No build command is needed.
4. **Add your key.** In Netlify, go to **Site configuration → Environment variables** and add `GEMINI_API_KEY` = your key. Then redeploy.
5. **Optional:** add `ALLOWED_ORIGIN` = your site's address (e.g. `https://forexnerds.netlify.app`) so other websites can't use your key.

Note: Netlify's drag-and-drop upload doesn't run server functions, so use the GitHub route above. Until a key is added, visitors who try it see "Auto analysis isn't switched on for this website yet."

**Checking it's working:** open `https://YOUR-SITE.netlify.app/api/analyse` in a browser. It should show `"ok": true` with the provider and model. If an analysis fails, the error screen shows a short **error code**, and Netlify → Logs → Functions → `analyse` shows the details.

If a model name ever stops working, set `GEMINI_MODEL` (or `GROQ_MODEL`) in Netlify to a current vision model name from the provider's model list.

To turn the button off, set `autoAnalysis.enabled` to `false` in `content.js`.

`analysis-engine.js` is from the earlier candle-based version. It's no longer used and can be deleted.

## Contact & feedback

The **Contact** section (`#contact`) shows your WhatsApp, email and Telegram, plus a
**Send feedback** form. Visitors pick WhatsApp, Email or Telegram and their app opens
with the message ready to send. Change the details in `content.js` → `contact` (and
`links` for the footer buttons).

## Daily analysis (table under the chart)

Update `content.js` → `instrumentAnalysis` every day. It's **analysis only**: there's
no buy/sell percentage and no buy/sell opinion. Every table ends with a note saying
it isn't a trade call.

For each instrument:
- `updated`: today's date, e.g. `"26 Nov 2026"`
- `rows`: one or more rows, each with `analysis` and an optional `levels`
- `chart` (optional): your marked-up screenshot. Save the image in `assets/analysis/`
  (e.g. `xauusd.png`) and set `chart: "assets/analysis/xauusd.png"`. It shows under the
  table, and visitors can tap it to see it full size. Add `chartCaption` for a short line under it.
- Remove `sample: true` once the analysis is your own.

## 👤 Member accounts (Firebase)
Members sign up and log in with their Google (Gmail) account at `account.html`.
- **Members** get a dashboard showing their plan (Free or Nerd Pro, with the end date) and their Academy progress. Progress is saved to their account, so it follows them to any device. Anything they ticked before signing up carries over the first time they log in.
- **You** get `admin.html`. It lists every member with search, Free / Nerd Pro / ending-soon filters, each person's Academy progress and when they were last seen. It also has a CSV download and one-click **Upgrade / Extend / End Nerd Pro**.
- **Nerd Pro members** skip the payment pop-up and go straight to Telegram. Locked setups show "You're Nerd Pro", and Academy Module 8 (CRT on Gold) unlocks.

### Where it lives
- Firebase project **Forex Nerds** (`forexnerds-ug`): https://console.firebase.google.com/project/forexnerds-ug
- `firebase-config.js` connects the website to it. Those values are safe to be public.
- The database rules are in the `firebase` folder next to `website` (`firestore.rules`). Changing that file does nothing until it is published to Firebase.
- `signals` holds two records: `public` (what everyone sees) and `pro` (the locked details).
- `profiles` holds one record per member: name, email, plan, Pro end date and Academy progress. `payments` holds Nylon Pay payments and only the website's server can write to it.

### If the website address changes
In Firebase, open **Authentication → Settings → Authorized domains** and add the new address, or Google sign-in is refused there.

### Making someone an admin
1. They log in once at `account.html`.
2. In Firebase, open **Firestore Database → profiles**, find their record by email and change `is_admin` to `true`.
3. They refresh the site, and an **Admin** button appears on their account page.

### Day-to-day: upgrading someone to Nerd Pro
1. They pay and send proof on Telegram. The message the site prepares for them includes their account email.
2. Open `admin.html`, search their email and click **Upgrade**.
3. Choose 1 week / 1 month / 3 months / 1 year / no end date, then confirm.

Clicking **Extend** on someone who is already Pro adds the time onto their current end date. When it runs out, they automatically go back to Free.

### Good to know
- **Free plan limits:** Firebase's free plan allows about 50,000 database reads and 20,000 writes a day, which is plenty to start. If a day's limit is reached, accounts stop loading until the next day.
- **Apps like Instagram or Facebook** open links in their own small browser, where Google sign-in may not work. Members should open the site in Chrome or Safari.
- **The Module 8 lock is a "soft" lock.** The lesson text is still inside `academy.html`, so a tech-savvy person could read the page source. Plan levels and progress are fully protected by the database rules.
