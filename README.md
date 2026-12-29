# Forex Nerds by Notoriety — website

Open `index.html` to view the site. All weekly edits happen in `content.js`.

## Posting signals (admin page)
Log in and open `admin.html` → **Signals** → **+ New signal**. You can do it from your phone.
- Every signal is free for every member. Visitors who aren't logged in see only the pair, direction, timeframe and short note. Entry, invalidation, target and the members' note need a free login. Choose **Everyone, no login needed** to show a signal in full to visitors too.
- **Setups to review:** each new setup from the named strategies (Nerd Gap, Nerd CRT and the others) waits at the top of **Signals** while it can still be used. Tap **Review** to open it as a signal with the pair, direction, entry, stop, target and notes filled in. Check it on the chart, change what you like, then tap **Send signal**. Nothing is sent until you do. **Skip** hides it on that device. For every one of them you also get a "To review" app notification on each device where you turned notifications on. There is nothing to tick: the admin always has every strategy, new ones too. Tapping it opens the filled-in form. Setups members can't see are saved apart in `admin_setups/gold`, which only the server can read, and the admin gets them through `/api/gold-alerts?setups=1`. Code: `admin-setups.js`.
- **Results:** every setup from the named strategies, whether you sent it or not, with what happened to it: won, lost, still running, waiting for its entry, or no trade because price never reached the entry. Only the admin sees it. MetaTrader works it out: about every 5 minutes ForexNerdsGoldSender (version 1.70 or newer) asks for the setups that haven't ended, checks the 1-minute prices since it last looked, and reports back. If the computer was off, it catches up. Saved in `admin_setups/history-YYYY-MM`, which only the server can read. It starts with the setups from 28 December 2026 and the page shows the last three months. Code: `admin-results.js` and `netlify/lib/results.mjs`.
- Each signal leaves the website by itself at the end time you choose, and is erased 7 days later. You can also edit or delete it at any time.
- The banner and bell follow your live signals.
- Once you post your first signal, the `setups` in `content.js` are no longer shown.

The **Activity** tab shows new members, visits by logged-in members, payments and signals. It doesn't count visitors who aren't logged in.

## 📧 Emails to members
`admin.html` → **Emails**. Once switched on, these go out by themselves:
- **New signal**, to every member, when you post one. Only about 90 emails a day go to signals, with Nerd Pro members first, so on a busy day some free members get only the notification. It shows the pair, direction and timeframe, never the levels. Editing a signal doesn't send another email.
- **Welcome**, when someone joins.
- **Payment receipt**, when a Mobile Money payment arrives.
- **Reminder**, 3 days before someone's Nerd Pro ends, or the day before a free trial ends. Checked once a day.

Under **Write to your members** you can send your own announcement to everyone or only Nerd Pro. This works even while automatic emails are off.

**Alerts by email** sends each new H4 and H1 gold alert, and M15 to members who tick it on the **Alerts** page (about 20 more emails a day). M5 and M1 patterns are never emailed (Nerd Scalper, a strategy on M5, is, to members who tick it). In **Your alert settings** at the top of the Alerts page, choose **Nobody**, **Only me**, **Nerd Pro members** or **Everyone** (every member with a login, free ones too). Each member chooses the instruments, kinds and timeframes they get there, under **Choose your patterns**. They see that box only once alerts go to them. Free members see the strategies only if both choices are on **Everyone**. The website then stops calling alerts a part of Nerd Pro by itself. It starts on **Only me** and has its own "Stop" link, so members can stop these and keep the other emails. To protect your other emails, it pauses once about 350 emails have gone out in 24 hours. M15 and forex emails, and those to free members, pause sooner, so there is always room for a full day of H4 and H1 emails to Nerd Pro members. Alerts older than 15 minutes, such as catch-up after your computer was off, aren't emailed.

Signals, reminders and announcements have a "Stop these emails" link, and members who use it are skipped from then on. Members can also turn emails off and on under **Emails** on the Alerts page. Receipts, the welcome and the emails about logging in always go out.

**App notifications:** new signals, announcements, reminders and receipts also go to every device where the member turned notifications on, even if their emails are off. When you send yourself a test announcement, it comes as a notification too.

### Setting it up
Emails come from **ForexNerds <info@forexnerds.online>**, sent by Resend (https://resend.com), because Zoho Mail doesn't allow automatic emails from its mailboxes. Replies arrive in your Zoho inbox. Resend's free plan allows 100 emails a day and 3,000 a month. If that runs out, the rest go out from your Gmail so nobody misses a signal.
- In Vercel, `RESEND_API_KEY` holds the Resend key (secret). With it, the test buttons send from info@. Members' emails move to info@ once `MAIL_SENDER` is `info`. Redeploy after changing either. Delete `MAIL_SENDER` to go back to Gmail.
- In Namecheap, Resend's own records (on `send` and `resend._domainkey`) must stay, next to the Zoho ones.

The Gmail backup allows 500 a day. One mailing stops at 450. To set it up:
1. Log in to the Gmail you want to send from, and turn on 2-Step Verification: https://myaccount.google.com/signinoptions/twosv
2. Create an app password named "Forex Nerds": https://myaccount.google.com/apppasswords. Google shows 16 letters, once.
3. In Vercel, open the **forexnerds** project → **Settings → Environment Variables** and add `GMAIL_ADDRESS` (the Gmail address) and `GMAIL_APP_PASSWORD` (the 16 letters). Then redeploy.
4. In `admin.html` → **Emails**, tap **Send me a test**. If they look right, tap **Switch on**.

⚠ The app password opens that whole mailbox. It goes only in Vercel, never in this folder or a chat. Changing the Gmail password cancels it, and you then need a new one.

The words are in `netlify/lib/email-texts.mjs`. The daily check is under `schedules` in `vercel.json`. In the database, `emails` and `emails_once` record what was sent, `email_optout` lists members who stopped the emails, `gold_choice` holds which gold alerts each member chose, and `settings` holds the on/off switch. Only the website's server can use them.

## 🥇 Alerts (Nerd Pro)
`alerts.html` shows each CRT, change of character (CHOCH), break of structure (BOS) and liquidity sweep on gold as it happens, on H4, H1, M15, M5 and M1. Only members with active Nerd Pro and the admin can see it. Members don't need MetaTrader.

**How it works:** MetaTrader 5 runs **ForexNerdsGoldSender** on an XAUUSD chart. It calls `/api/gold-alerts` for each alert and every 5 minutes, and the page updates by itself. If MetaTrader closes or the computer sleeps, the page says "Watcher offline" within about 12 minutes. When it comes back, it adds the H4, H1 and M15 alerts it missed in the last day.

**App notifications:** members get the alerts they chose by email, and also as notifications on every device where they tap **Turn on notifications** on the Alerts page. It works in the browser and in the installed app, and only on forexnerds.online. On iPhones and iPads it works only in the installed app, which has its own login. Notifications are free and have no daily limit. Logging out turns them off on that device. Every member can turn them on. Free members get new signals (what the website shows everyone, without prices), your announcements and their receipts, but no alerts unless you send those to **Everyone**. `sw-push.js` shows them (loaded by `sw.js`), and `netlify/lib/push.mjs` sends them. In the database, `push_devices` lists the devices, `pushes` records what was sent, and `settings/push` holds the keys. Never delete or share `settings/push`: without it, everyone has to turn notifications on again.

**Setting up the sender:** in MetaTrader 5, open **Tools → Options → Expert Advisors**, tick **Allow WebRequest for listed URL** and add `https://forexnerds.vercel.app`. Then add ForexNerdsGoldSender to one XAUUSD chart. **Algo Trading** can stay off, because it never trades. The bottom left of the chart should say "Website alerts: connected".

⚠ The secret key is in `ForexNerdsGoldKey.mq5`, next to the sender in MetaTrader's `MQL5\Experts` folder. Never delete or share that file, or put it in this folder. To change the key, change it there, compile the sender again, and put its SHA-256 fingerprint in `KEY_SHA256` in `netlify/functions/gold-alerts.mjs`.

**Named strategies:** the names, descriptions and past results are in `netlify/lib/strategies.mjs`. The list under **Choose your strategies** on the Alerts page ranks itself by past result. Five are for gold and three for nine forex pairs. Who sees them is set in **Your alert settings** at the top of the Alerts page, which only the admin sees. No member is alerted about one they haven't ticked. The admin always has them all, plus Nerd Fast Gap (`ADMIN_ONLY`), which members never see and which is saved apart in `admin_setups/gold`, for **Setups to review** only.

Members reach it from the home page, the phone bar and **My profile**. The alerts are in the database under `signals/gold`: the latest 400, for up to 7 days.

## 🤖 Trading robots for members (robot.html)
- There are two: **Nerd Scalper** and **Nerd Duo** (Nerd Gap and Nerd Trend together). Members download them and run them in their own MetaTrader 5, on a **practice account only**. We never hold their passwords.
- Each one is closed to members until you open it: log in as admin, open `robot.html`, and choose who can see and download it.
- The code of the robots is not in this folder. To publish a new version, compile it in MetaEditor, then add the `.ex5` file on `robot.html`. Never put it in this folder, because every file here is public.

## Prices
In `content.js`:
- `nerdPro` → `usd` (10) and `days` (30): Nerd Pro, with every feature. This is the price shown on the website.
- `nerdPro` → `countries`: where Mobile Money works and what it charges in each country's own money (Uganda UGX 43,000, Kenya KES 1,300, Tanzania TZS 28,000, Rwanda RWF 14,700, DR Congo CDF 22,600, Congo-Brazzaville XAF 6,100). These don't follow the exchange rate by themselves, so check them now and then. The rates used on 28 Dec 2026 are in the note above them. Delete a line to close that country.
- Single signals aren't sold any more. Members who bought one keep it.
- `nerdPro` → `forSale: false` stops all buying.
- `signals` → `available: false` hides the banner and bell. Until your first posted signal, `headline` and `detail` are the banner text.

## 📱 Mobile Money payments (Nylon Pay)
Every "Get access" and "Get Nerd Pro" button opens the same pop-up. The country is picked from where the visitor is, and they can change it. The member sees the price in dollars and in their own currency, enters their Mobile Money number and approves with their PIN on their phone. The website confirms the payment with Nylon Pay. Then:
- **With `FIREBASE_SERVICE_ACCOUNT` set:** the member must be logged in, and Nerd Pro opens for them automatically.
- **Without it:** they get a Telegram button with their payment ID and receipt already typed. Check the ID in your Nylon Pay dashboard, then upgrade them from `admin.html`.

Paying for Nerd Pro again early adds the days on top.

**Cost:** Nylon Pay's price list (checked 23 Dec 2026) says 3% per Ugandan Mobile Money payment, so UGX 1,290 on UGX 43,000. Kenya, Tanzania, Rwanda and DR Congo are 4% and Congo-Brazzaville 5%, with a minimum of RWF 1,500 in Rwanda (checked 28 Dec 2026). Money paid in another country stays in that currency's balance at Nylon Pay. Moving money out has its own fee.

### Practice first (no real money, no ID needed)
1. Sign up at nylonpay.com and verify your email. You start in sandbox (practice) mode.
2. In **Accounts**, create a collection account. In **API Settings**, click **Create Key**. The secret is shown only once.
3. In Vercel, open the **forexnerds** project → **Settings → Environment Variables** and add:

| Variable | Value |
|---|---|
| `NYLONPAY_API_KEY` | starts with `npk_` |
| `NYLONPAY_API_SECRET` | starts with `nps_` |
| `NYLONPAY_WEBHOOK_SECRET` | the secret from step 4 |

4. In the same **Create API Key** form, choose the Forex Nerds account and fill in the webhook address `https://forexnerds.vercel.app/api/pay/webhook`. Click **Generate** next to the signing secret and copy it into the table above. This opens what they paid for even if the member closes the page.
5. Redeploy, then open `https://forexnerds.vercel.app/index.html?paytest=1`. With practice keys, only you (logged in as admin) and that address can pay. Everyone else is told that payments open soon. Practice payments can only unlock an admin's own account.

### Going live
1. In Nylon Pay, open **Settings → KYC**. You need your National ID and a phone number registered in your name. They say approval takes 1 to 2 business days.
2. Create a **live** key and replace all three values in Vercel. Live and practice keys look alike, so also add `NYLONPAY_MODE` with the value `live`. Check the webhook covers live payments too, then redeploy. To go back to practice, remove `NYLONPAY_MODE` and put practice keys back.
3. Pay once yourself with a real number before telling members.

### Switching on Nerd Pro automatically
Needs the Firebase accounts. In Firebase → **Project settings → Service accounts**, click **Generate new private key**. Open the file, copy everything, and add it in Vercel as `FIREBASE_SERVICE_ACCOUNT`. Then delete the file.

⚠ Keys go **only** in Vercel. Never put them in this folder, on GitHub, or in a chat.

**If something looks wrong:** `https://forexnerds.vercel.app/api/pay/status` should show `"ok": true` and `"mode": "live"`. Vercel → your project → **Logs** shows details. Search there for `PAID BUT NOT UNLOCKED` if a member paid but isn't Pro yet, and upgrade them from `admin.html`.

## ⚡ Auto analysis (screenshot upload, free with a login)
Members tap **Auto analyse my charts** under the chart. They choose **Swing trader** (Daily, H4, H1) or **Scalper** (H1, M15, M5), add one screenshot per timeframe of the same pair, and can add up to two more timeframes. The result shows:
- the **bullish vs bearish chances**, with a one-line summary
- an **example plan** with entry, stop and targets, only when the charts agree. It's labelled as made by AI, for learning only. To remove it, set `autoAnalysis.showPlan` to `false` in `content.js`
- **their own charts with pencil marks**: levels, zones and swing points
- a reading for **each timeframe**, **key levels**, what would strengthen each side, and possible patterns

`chart-marks.js` places the marks using the prices printed on the screenshot. If it can't confirm the price scale, it draws nothing on that chart and says so.

**Who can use it:** every member, free or Nerd Pro, after logging in. Each person gets **3 finished analyses a day**, starting again at midnight in Uganda. An analysis that fails, or screenshots that aren't charts, don't count (up to 10 tries a day). The server checks this, so it can't be skipped from the browser. To change the number, edit `DAILY_LIMIT` in `netlify/lib/daily-uses.mjs` and the "3" in `index.html` and `app.js`. It needs `FIREBASE_SERVICE_ACCOUNT` in Vercel.

**How many a day for the whole website:** on Google's free plan, about 40 analyses a day use the two better models, and after that a simpler model takes over (up to about 500 a day). These numbers are per Google project, can change, and start again at about 11 AM in Uganda. Check yours at aistudio.google.com/rate-limit.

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

## 📲 The app (installed from the website)
Visitors tap **Get the app** on the home page or in the phone menu. Android, Chrome and Edge open an install window; iPhones show the steps for **Add to Home Screen**. The app is the website itself, so anything you publish shows in it straight away.
- `manifest.webmanifest` holds the app's name, colours and icons (`assets/app-icon-*.png`). `pwa.js` runs the buttons.
- `sw.js` only shows `offline.html` when there is no internet. It never keeps pages, prices, alerts, logins or payments. Don't delete `sw.js` from the website: phones that already have it keep using their copy.
- On iPhone the app has its own login, so members log in once more after adding it.

## 👤 Member accounts (Firebase)
Members sign up and log in at `account.html`, with their name, email and a password, or with Google. Someone who uses an email address has to tap a link sent to it before they get in. That email and the "forgot password" one come from info@forexnerds.online, at most 50 a day together. Beyond that, or if our server can't send them, Firebase sends its own version from a firebaseapp.com address (wording under **Authentication → Templates**).
- **Members** get a dashboard showing their plan (Free or Nerd Pro, with the end date) and their Academy progress. Progress is saved to their account, so it follows them to any device. Anything they ticked before signing up carries over the first time they log in.
- **You** get `admin.html`. It lists every member with search, Free / Nerd Pro / ending-soon filters, each person's Academy progress and when they were last seen. It also has a CSV download and one-click **Upgrade / Extend / End Nerd Pro**.
- **Nerd Pro members** skip the payment pop-up and go straight to Telegram. Locked setups show "You're Nerd Pro", and Academy Module 8 (CRT on Gold) unlocks.

### Where it lives
- Firebase project **Forex Nerds** (`forexnerds-ug`): https://console.firebase.google.com/project/forexnerds-ug
- `firebase-config.js` connects the website to it. Those values are safe to be public.
- The database rules are in the `firebase` folder next to `website` (`firestore.rules`). Changing that file does nothing until it is published to Firebase.
- `signals` holds two records: `public` (what everyone sees) and `pro` (the levels, for logged-in members).
- `profiles` holds one record per member: name, email, plan, Pro end date and Academy progress. `payments` holds Nylon Pay payments and only the website's server can write to it.

### If the website address changes
In Firebase, open **Authentication → Settings → Authorized domains** and add the new address, or signing in is refused there.

### Making someone an admin
1. They log in once at `account.html`.
2. In Firebase, open **Firestore Database → profiles**, find their record by email and change `is_admin` to `true`.
3. They refresh the site, and an **Admin** button appears on their account page.

### Free trial
Every member gets all of Nerd Pro free for **5 trading days**, once. Weekends, 25 December and 1 January don't count. New members start when they join. Members from before the trial start on their next visit while logged in. Someone who is on paid Nerd Pro gets theirs after it ends. When it runs out they go back to Free, and nothing is charged. Paying during the trial adds the 30 days after it.
- The server starts it (`/api/trial`, `netlify/lib/trial.mjs`) and saves `trial_until` in the member's profile, so nobody can restart it from the website. Someone who joins again with another email address does get another one.
- In `admin.html` they show as **Free trial**. **Extend** adds time and makes them Nerd Pro.
- Paying members' alert and signal emails go first when the daily email limit is close.
- To change the length, edit `TRIAL_DAYS` in `trial.mjs` and the words "5 trading days" in `index.html`, `account.js`, `academy.js` and `email-texts.mjs`.

### Day-to-day: upgrading someone to Nerd Pro
1. Normally you don't need to: paying on the website does it. Do it by hand for a member whose payment didn't open Nerd Pro. Their receipt message on Telegram includes their login email.
2. Open `admin.html`, search their email and click **Upgrade**.
3. Choose 1 week / 1 month / 3 months / 1 year / no end date, then confirm.

Clicking **Extend** on someone who is already Pro adds the time onto their current end date. When it runs out, they automatically go back to Free.

### The look: light and dark
- The website and the app follow the phone's or computer's own light or dark setting. There is no switch on the site.
- All colours are named once at the top of `styles.css`, one set for light and one for dark. Change them there.
- Shapes, type sizes and motion are in `look.css`, which every page loads last. People who turn on "reduce motion" on their device get no animations.

### Good to know
- **Free plan limits:** Firebase's free plan allows about 50,000 database reads and 20,000 writes a day, which is plenty to start. If a day's limit is reached, accounts stop loading until the next day.
- **Apps like Instagram or Facebook** open links in their own small browser, where Google sign-in may not work. Members should open the site in Chrome or Safari.
- **The Module 8 lock is a "soft" lock.** The lesson text is still inside `academy.html`, so a tech-savvy person could read the page source. Plan levels and progress are fully protected by the database rules.
