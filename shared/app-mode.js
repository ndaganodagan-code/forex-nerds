/* ForexNerds apps — this runs inside every page the Android and iPhone apps open from forexnerds.online, before the
   page's own scripts. The website itself is not changed. It does two things:
   1. Takes prices and pay buttons off the page: members pay on the website, never in the app.
   2. Hands "Continue with Google" to the phone, because Google refuses its login window inside apps. */
(() => {
  "use strict";
  if (window.top !== window || window.FNApp) return;
  window.FNApp = true;

  /* ---------- Links that open the payment pop-up, such as ?pay=1 in an old email ---------- */
  const url = new URL(location.href), PAY = ["pay", "paytest", "signal"];
  if (PAY.some((k) => url.searchParams.has(k))) {
    PAY.forEach((k) => url.searchParams.delete(k));
    history.replaceState(history.state, "", url);
  }

  /* ---------- Hidden in the app ---------- */
  const css = `:is(#announce, #bell, #membership, #payModal, #getApp, #inApp, [data-install], a[href$="#membership"],
    a[href*="pay=1"], button[data-access], #push > div:first-child) { display: none !important; }`;
  // Sentences that talk about buying, and what they say in the app
  const WORDS = [
    [/, or you can buy a single signal/, ""],
    [/Tap to get Nerd Pro signals/, "Tap to see the signals"],
    [/ New here\? Sign up free first, then get Nerd Pro\./, ""],
    [/Save your Academy progress and manage Nerd Pro\./, "Your Academy progress is saved to your login."],
    [/ your Academy progress and get Nerd Pro\./, " your Academy progress."],
    [/Upgrade to Nerd Pro for .* and unlock:/, "Nerd Pro members get:"],
    [/ Renew to keep getting every signal\./, ""]
  ];
  function reword(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (/^(SCRIPT|STYLE|TEXTAREA)$/.test(node.parentNode?.nodeName)) return;
      const text = WORDS.reduce((t, [from, to]) => t.replace(from, to), node.data);
      if (text !== node.data) node.data = text;
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) reword(walk.currentNode);
  }
  let styled = false;
  const dress = () => {
    if (styled || !document.documentElement) return;
    styled = true;
    const style = document.createElement("style");
    style.textContent = css;
    document.documentElement.append(style);
  };
  dress();
  new MutationObserver((changes) => {
    dress();
    for (const c of changes) c.type === "characterData" ? reword(c.target) : c.addedNodes.forEach(reword);
  }).observe(document, { childList: true, subtree: true, characterData: true });

  // The card on the home page's photo opens the payment pop-up on the website. Here it goes to the signals
  document.addEventListener("click", (e) => {
    if (!e.target.closest?.("[data-access]")) return;
    e.preventDefault(); e.stopImmediatePropagation();
    document.querySelector("#setups")?.scrollIntoView({ behavior: "smooth" });
  }, true);

  /* ---------- Google login ---------- */
  // Asks the phone to show its Google account chooser. Answers with a Google ID token
  function askPhone() {
    if (window.webkit?.messageHandlers?.FNNative) return window.webkit.messageHandlers.FNNative.postMessage("google");   // iPhone
    return new Promise((yes, no) => {                                                                                    // Android
      if (!window.FNNative) return no(new Error("operation-not-supported"));
      window.FNNative.onmessage = (e) => { const r = JSON.parse(e.data); r.token ? yes(r.token) : no(new Error(r.error)); };
      window.FNNative.postMessage("google");
    });
  }
  async function signIn() {
    const token = await askPhone();
    // The page's own copy of Firebase: same addresses, so the same login
    const sdk = performance.getEntriesByType("resource").map((r) => r.name).find((n) => /\/firebasejs\/.*\/firebase-auth\.js$/.test(n));
    if (!sdk) throw new Error("network");
    const [core, au] = await Promise.all([import(sdk.replace("firebase-auth.js", "firebase-app.js")), import(sdk)]);
    const { user } = await au.signInWithCredential(au.getAuth(core.getApp()), au.GoogleAuthProvider.credential(token));
    return { id: user.uid, email: user.email, name: user.displayName || "" };
  }
  document.addEventListener("DOMContentLoaded", () => { if (window.FNAuth) window.FNAuth.signIn = signIn; });
})();
