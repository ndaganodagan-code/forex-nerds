/* ForexNerds — Nerd Scalper for members (robot.html). The server decides who may download it: /api/robot */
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
    login: ["Log in to see the robot", "Nerd Scalper is for ForexNerds members. Log in the same way you joined.", "Log in or sign up", "account.html?next=robot"],
    soon: ["Coming soon", "Nerd Scalper isn't open to members yet.", "Go to my profile", "account.html"],
    pro: ["Nerd Scalper is for Nerd Pro", "Nerd Pro members can run it on their own practice account.", "Get Nerd Pro", "index.html?pay=1"],
    error: ["Couldn't load this page", "Check your internet, then try again.", "Try again", "robot.html"],
    off: ["Member accounts are coming soon", "The robot will open here for members.", "Back to the site", "index.html"]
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

  $("#get").addEventListener("click", async (e) => {
    const btn = e.currentTarget, msg = $("#getMsg");
    btn.disabled = true; msg.textContent = ""; msg.classList.remove("is-ok");
    try {
      const url = URL.createObjectURL(await (await api("?file=1")).blob());
      const a = Object.assign(document.createElement("a"), { href: url, download: "NerdScalperMembers.ex5" });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      msg.textContent = "Downloaded ✓ Now follow the steps below."; msg.classList.add("is-ok");
    } catch (err) { console.warn(err); msg.textContent = err.message; }
    finally { btn.disabled = false; }
  });

  const SURE = { pro: "Let all Nerd Pro members download the robot? It trades on practice accounts only.", all: "Let every member with a login download the robot, free ones too? It trades on practice accounts only." };
  function startAdmin(state) {
    const select = $("#robotTo"), msg = $("#adminMsg");
    select.value = state.to;
    select.addEventListener("change", async () => {
      const to = select.value;
      if (SURE[to] && !confirm(SURE[to])) { select.value = state.to; return; }
      select.disabled = true; msg.textContent = ""; msg.classList.remove("is-ok");
      try { state.to = (await (await api("", { method: "POST", body: JSON.stringify({ to }) })).json()).to; msg.textContent = "Saved ✓"; msg.classList.add("is-ok"); }
      catch (e) { console.warn(e); msg.textContent = "Couldn't save. Please try again."; }
      finally { select.value = state.to; select.disabled = false; }
    });
    const input = $("#fileIn"), fileMsg = $("#fileMsg");
    const paintFile = () => { $("#fileState").textContent = state.at ? `Added ${A.fmtDate(state.at)}. Choose a newer one to replace it.` : "Not added yet. Choose NerdScalperMembers.ex5."; };
    paintFile();
    $("#fileBtn").addEventListener("click", () => input.click());
    input.addEventListener("change", async () => {
      const file = input.files[0];
      if (!file) return;
      $("#fileBtn").disabled = true; fileMsg.textContent = ""; fileMsg.classList.remove("is-ok");
      try {
        state.at = (await (await api("?file=1", { method: "POST", body: file })).json()).at;
        paintFile(); $("#get").disabled = false; $("#getMsg").textContent = "";
        fileMsg.textContent = "Saved ✓"; fileMsg.classList.add("is-ok");
      } catch (e) { console.warn(e); fileMsg.textContent = e.message; }
      finally { input.value = ""; $("#fileBtn").disabled = false; }
    });
    $("#admin").hidden = false;
  }

  /* ---------- Start ---------- */
  setTimeout(() => { if (!$("#vLoading").hidden) $("#slow").hidden = false; }, 6000);
  A.ready.then(async (s) => {
    if (!s.configured) return gate("off");
    if (s.error) return gate("error");
    if (!s.user) return gate("login");
    const state = await (await api()).json();
    if (!state.can) return gate(state.to === "me" ? "soon" : "pro");
    if (state.admin) startAdmin(state);
    if (!state.ready) { $("#get").disabled = true; $("#getMsg").textContent = "The robot file isn't ready yet."; }
    paintTimes(); setInterval(paintTimes, 15000);
    show("vRobot");
  }).catch((e) => { console.warn("Robot page unavailable", e); gate("error"); });
})();
