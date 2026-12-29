/* ForexNerds — the robots for members (robot.html): Nerd Scalper and Nerd Duo. The server decides who may download each one: /api/robot */
(function () {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const A = window.FNAuth;

  /* ---------- Mobile menu ---------- */
  const toggle = $("#navToggle"), links = $("#navLinks");
  function menu(open) {
    links.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", open);
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  }
  toggle.addEventListener("click", () => menu(!links.classList.contains("is-open")));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && links.classList.contains("is-open")) { menu(false); toggle.focus(); } });
  document.addEventListener("click", (e) => { if (!links.contains(e.target) && !toggle.contains(e.target)) menu(false); });
  links.addEventListener("click", (e) => { if (e.target.closest("a")) menu(false); });
  window.matchMedia("(min-width: 1200px)").addEventListener("change", () => menu(false));

  /* ---------- What the visitor sees ---------- */
  function show(id) { ["vLoading", "vGate", "vRobot"].forEach((v) => ($("#" + v).hidden = v !== id)); }
  const GATES = {
    login: ["Log in to see the robots", "The trading robots are for ForexNerds members. Log in the same way you joined.", "Log in or sign up", "account.html?next=robot"],
    soon: ["Coming soon", "The trading robots aren't open to members yet.", "Go to my profile", "account.html"],
    pro: ["The robots are for Nerd Pro", "Nerd Pro members can run them on their own practice account.", "Get Nerd Pro", "index.html?pay=1"],
    error: ["Couldn't load this page", "Check your internet, then try again.", "Try again", "robot.html"],
    off: ["Member accounts are coming soon", "The robots will open here for members.", "Back to the site", "index.html"]
  };
  function gate(why) {
    const [title, text, label, href] = GATES[why];
    $("#gateTitle").textContent = title; $("#gateText").textContent = text;
    $("#gateBtn").textContent = label; $("#gateBtn").href = href;
    show("vGate");
  }
  async function api(path = "", options = {}) {
    const res = await fetch(`/api/robot${path}`, { ...options, headers: { authorization: `Bearer ${await A.getToken()}`, "content-type": "application/json" }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `The robot page answered ${res.status}`);
    return res;
  }

  /* ---------- New York's hours, in the member's own time ---------- */
  const NY = "America/New_York";
  const time = (t, timeZone) => new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone }).replace(/^12:00\sAM$/, "midnight");
  function newYork(hour) {      // today at this hour in New York
    const now = Date.now() - Date.now() % 60000, p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: NY, hourCycle: "h23", hour: "numeric", minute: "numeric" }).formatToParts(now).map((x) => [x.type, Number(x.value)]));
    return now + ((hour - p.hour) * 60 - p.minute) * 60000;
  }
  function paintTimes() {
    $("#hours").textContent = `${time(newYork(10))} to ${time(newYork(11))} your time (10 to 11 AM in New York)`;
    $("#flat").textContent = `${time(newYork(16))} your time (4 PM in New York)`;
    $("#ny").textContent = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: NY });
  }

  /* ---------- One card for each robot ---------- */
  const say = (el, text, good) => { el.textContent = text; el.classList.toggle("is-ok", !!good); };
  function startRobot(card, state, admin) {
    const { robot, file, name } = card.dataset, path = `?robot=${robot}`, get = $("[data-get]", card), getMsg = $("[data-get-msg]", card);
    const paint = () => { get.disabled = !state.at; say(getMsg, state.at ? "" : "The robot file isn't ready yet."); };
    paint();
    get.addEventListener("click", async () => {
      get.disabled = true; say(getMsg, "");
      try {
        const url = URL.createObjectURL(await (await api(`${path}&file=1`)).blob());
        const a = Object.assign(document.createElement("a"), { href: url, download: `${file}.ex5` });
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        say(getMsg, "Downloaded ✓ Now follow the steps below.", true);
      } catch (e) { console.warn(e); say(getMsg, e.message); }
      finally { get.disabled = false; }
    });
    card.hidden = false;
    if (!admin) return;

    const select = $("[data-to]", card), msg = $("[data-admin-msg]", card), input = $("[data-in]", card), choose = $("[data-choose]", card);
    const SURE = { pro: `Let all Nerd Pro members download ${name}? It trades on practice accounts only.`, all: `Let every member with a login download ${name}, free ones too? It trades on practice accounts only.` };
    const paintFile = () => { $("[data-file-state]", card).textContent = state.at ? `File added ${A.fmtDate(state.at)}. Choose a newer one to replace it.` : `No file yet. Choose ${file}.ex5.`; };
    select.value = state.to; paintFile();
    select.addEventListener("change", async () => {
      const to = select.value;
      if (SURE[to] && !confirm(SURE[to])) { select.value = state.to; return; }
      select.disabled = true; say(msg, "");
      try { state.to = (await (await api(path, { method: "POST", body: JSON.stringify({ to }) })).json()).to; say(msg, "Saved ✓", true); }
      catch (e) { console.warn(e); say(msg, "Couldn't save. Please try again."); }
      finally { select.value = state.to; select.disabled = false; }
    });
    choose.addEventListener("click", () => input.click());
    input.addEventListener("change", async () => {
      const picked = input.files[0];
      if (!picked) return;
      if (!picked.name.startsWith(file)) { input.value = ""; return say(msg, `That is ${picked.name}. Choose ${file}.ex5.`); }      // not the other robot's file
      choose.disabled = true; say(msg, "");
      try { state.at = (await (await api(`${path}&file=1`, { method: "POST", body: picked })).json()).at; paint(); paintFile(); say(msg, "Saved ✓", true); }
      catch (e) { console.warn(e); say(msg, e.message); }
      finally { input.value = ""; choose.disabled = false; }
    });
    $("[data-admin]", card).hidden = false;
  }

  /* ---------- Start ---------- */
  setTimeout(() => { if (!$("#vLoading").hidden) $("#slow").hidden = false; }, 6000);
  A.ready.then(async (s) => {
    if (!s.configured) return gate("off");
    if (s.error) return gate("error");
    if (!s.user) return gate("login");
    const state = await (await api()).json();
    if (!state.can) return gate(Object.values(state.robots).every((r) => r.to === "me") ? "soon" : "pro");
    const open = [...document.querySelectorAll("[data-robot]")].filter((card) => state.robots[card.dataset.robot]?.can);
    open.forEach((card) => startRobot(card, state.robots[card.dataset.robot], state.admin));
    $("[data-names]").textContent = open.map((card) => card.dataset.file).join(" or ");
    document.querySelectorAll("[data-only]").forEach((el) => { el.hidden = !open.some((card) => card.dataset.robot === el.dataset.only); });
    paintTimes(); setInterval(paintTimes, 15000);
    show("vRobot");
  }).catch((e) => { console.warn("Robot page unavailable", e); gate("error"); });
})();
