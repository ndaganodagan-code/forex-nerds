/* Forex Nerds by Notoriety — live market news
   Uses TradingView's free widgets (no API key needed):
     • News feed  → embed-widget-timeline.js
     • Calendar   → embed-widget-events.js
   Widgets only load when the News section scrolls into view,
   so they don't slow down the rest of the page. */
(function () {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const section = $("#news");
  if (!section) return;

  const headlines = $("#newsHeadlines"), calendar = $("#newsCalendar");
  const filters = $("#newsFilters"), impactSwitch = $("#impactSwitch"), highImpact = $("#highImpact");
  let feed = "market", started = false, calendarLoaded = false;

  function embed(container, file, config) {
    container.innerHTML = "";
    const holder = document.createElement("div");
    holder.className = "tradingview-widget-container";
    holder.style.width = "100%"; holder.style.height = "100%";
    const inner = document.createElement("div");
    inner.className = "tradingview-widget-container__widget";
    inner.style.width = "100%"; inner.style.height = "100%";
    holder.appendChild(inner);
    const sc = document.createElement("script");
    sc.src = "https://s3.tradingview.com/external-embedding/" + file;
    sc.async = true;
    sc.text = JSON.stringify(config);
    sc.onerror = () => {
      container.innerHTML = '<div class="chart__msg">Couldn\'t load live news. Check your connection and refresh.</div>';
    };
    holder.appendChild(sc);
    container.appendChild(holder);
  }

  function loadHeadlines() {
    const base = {
      isTransparent: true, displayMode: "regular", colorTheme: "light", locale: "en",
      width: "100%", height: "100%"
    };
    const cfg = feed === "market"
      ? { ...base, feedMode: "market", market: "forex" }
      : { ...base, feedMode: "symbol", symbol: feed };
    embed(headlines, "embed-widget-timeline.js", cfg);
  }

  function loadCalendar() {
    embed(calendar, "embed-widget-events.js", {
      colorTheme: "light", isTransparent: true, locale: "en",
      width: "100%", height: "100%",
      importanceFilter: highImpact.checked ? "1" : "-1,0,1",
      countryFilter: "us,eu,gb,jp,au,ca,ch,nz,cn"
    });
    calendarLoaded = true;
  }

  /* Tabs */
  $$("[data-news-tab]", section).forEach((btn) => btn.addEventListener("click", () => {
    const tab = btn.dataset.newsTab;
    $$("[data-news-tab]", section).forEach((b) => b.classList.toggle("is-on", b === btn));
    headlines.hidden = tab !== "headlines";
    calendar.hidden = tab !== "calendar";
    filters.hidden = tab !== "headlines";
    impactSwitch.hidden = tab !== "calendar";
    if (tab === "calendar" && !calendarLoaded) loadCalendar();
  }));

  /* Headline filters */
  filters.addEventListener("click", (e) => {
    const b = e.target.closest("[data-feed]"); if (!b) return;
    if (b.dataset.feed === feed) return;
    feed = b.dataset.feed;
    $$("[data-feed]", filters).forEach((c) => c.classList.toggle("is-active", c === b));
    loadHeadlines();
  });

  /* High-impact switch */
  highImpact.addEventListener("change", loadCalendar);

  /* Lazy start when the section comes into view */
  function start() { if (started) return; started = true; loadHeadlines(); }
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { start(); io.disconnect(); }
    }, { rootMargin: "300px" });
    io.observe(section);
  } else start();
})();
