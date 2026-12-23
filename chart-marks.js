/* =====================================================================
   FOREX NERDS — PENCIL MARKS ON THE VISITOR'S SCREENSHOT
   ---------------------------------------------------------------------
   The AI says which prices matter. It is poor at saying where things are,
   so this file works out the positions from the picture itself:
     1. Finds the printed price labels in the screenshot's pixels and makes
        a numbered strip of them, which the AI reads.
     2. Works out price -> height from at least 3 labels that agree.
     3. Drops any mark that is off the chart or has no candle where the
        AI says there is one.
   If the scale can't be confirmed, nothing is drawn on that chart.
   ===================================================================== */
(function (root) {
  const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

  /* Most common colour in an area = its background */
  function background(px, x0, x1, y0, y1) {
    const seen = new Map(); let best = 0, key = 0;
    for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) {
      const i = (y * px.width + x) * 4;
      const k = ((px.data[i] >> 3) << 10) | ((px.data[i + 1] >> 3) << 5) | (px.data[i + 2] >> 3);
      const n = (seen.get(k) || 0) + 1; seen.set(k, n);
      if (n > best) { best = n; key = k; }
    }
    return [((key >> 10) & 31) * 8 + 4, ((key >> 5) & 31) * 8 + 4, (key & 31) * 8 + 4];
  }
  const isInk = (px, x, y, bg, min) => {
    const i = (y * px.width + x) * 4;
    return Math.max(Math.abs(px.data[i] - bg[0]), Math.abs(px.data[i + 1] - bg[1]), Math.abs(px.data[i + 2] - bg[2])) > min;
  };

  /* Vertical centres of the rows of text printed between x0 and x1 */
  function textRows(px, x0, x1, tall) {
    const bg = background(px, x0, x1, 0, px.height), rows = [];
    let start = -1, gap = 0;
    for (let y = 0; y <= px.height; y++) {
      let ink = 0;
      if (y < px.height) for (let x = x0; x < x1; x++) if (isInk(px, x, y, bg, 70)) ink++;
      if (ink >= 2) { if (start < 0) start = y; gap = 0; }
      else if (start >= 0 && (++gap > 1 || y === px.height)) {
        const end = y - gap, h = end - start + 1;
        if (h >= 5 && h <= Math.max(14, px.height * 0.06)) { rows.push((start + end) / 2); if (tall) tall.push(h); }
        start = -1; gap = 0;
      }
    }
    return rows;
  }

  /* The largest group of evenly spaced rows, which is how a price scale is printed */
  function evenRows(rows, tol) {
    let best = [];
    for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
      const gap = rows[j] - rows[i], hit = [rows[i], rows[j]];
      if (gap < 12) continue;
      for (let y = rows[j] + gap, miss = 0; miss < 2 && y <= rows[rows.length - 1] + tol; y += gap) {
        const r = rows.find((q) => Math.abs(q - y) <= tol);
        if (r === undefined) miss++; else { hit.push(r); y = r; miss = 0; }
      }
      if (hit.length > best.length) best = hit;
    }
    return best;
  }

  /* Finds the price scale on the right of the screenshot.
     Returns { x, rows } (left edge of the numbers, height of every printed row), or null. */
  function findLabels(px) {
    const W = px.width, H = px.height, tol = Math.max(1.6, H * 0.002);
    let best = null;
    for (const part of [.03, .045, .06, .08, .1, .13, .16]) {
      const x0 = Math.round(W * (1 - part)), rows = textRows(px, x0, W), even = evenRows(rows, tol);
      if (even.length >= 3 && (!best || even.length > best.even.length)) best = { x0, rows, even };
    }
    if (!best) return null;
    // walk left from there until the numbers end
    const tall = []; textRows(px, best.x0, W, tall);
    const bg = background(px, best.x0, W, 0, H), size = median(tall), half = Math.ceil(size / 2);
    const reach = Math.round(W * .75), blank = Math.max(6, Math.round(size * .8));
    const edges = best.even.map((y) => {
      let edge = best.x0, gap = 0;
      for (let x = best.x0; x > reach && gap < blank; x--) {
        let ink = false;
        for (let d = -half; d <= half && !ink; d++) { const q = Math.round(y) + d; ink = q >= 0 && q < H && isInk(px, x, q, bg, 70); }
        if (ink) { edge = x; gap = 0; } else gap++;
      }
      return edge;
    });
    const rows = best.rows.length <= 20 ? best.rows : best.even.slice(0, 20);
    return { x: Math.max(0, median(edges) - 3), rows };
  }

  /* A picture of those rows, numbered 1, 2, 3…, for the AI to read. The AI only reads
     the numbers. Where they sit comes from the pixels, so it can't guess a position. */
  function labelStrip(img, labels) {
    const rowH = 44, W = img.width, gaps = labels.rows.slice(1).map((y, i) => y - labels.rows[i]);
    const h = Math.min(Math.max(16, W * .022), Math.max(12, Math.min(...gaps))), k = 38 / h, w = W - labels.x;
    const cv = document.createElement("canvas"); cv.width = Math.ceil(70 + w * k + 10); cv.height = rowH * labels.rows.length;
    const c = cv.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, cv.width, cv.height);
    c.font = "bold 24px sans-serif"; c.textBaseline = "middle"; c.textAlign = "center"; c.imageSmoothingQuality = "high";
    labels.rows.forEach((y, i) => {
      c.fillStyle = "#0044cc"; c.fillText(`${i + 1}:`, 34, rowH * (i + .5));
      c.drawImage(img, labels.x, y - h / 2, w, h, 70, rowH * i + 3, w * k, 38);
    });
    return cv;
  }

  /* Price scale: { y(price), left, right } in pixels, or null when it can't be trusted.
     read = [{ n, price }], the numbers the AI read from the strip. */
  function findScale(px, labels, read) {
    const H = px.height, W = px.width;
    if (!labels || !read) return null;
    const pts = read.filter((r) => labels.rows[r.n - 1] !== undefined).map((r) => ({ price: r.price, y: labels.rows[r.n - 1] }));
    let best = [];
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const k = (pts[j].y - pts[i].y) / (pts[j].price - pts[i].price);
      if (!(k < 0) || !Number.isFinite(k) || Math.abs(pts[j].y - pts[i].y) < H * 0.05) continue;
      const fits = pts.filter((p) => Math.abs(pts[i].y + (p.price - pts[i].price) * k - p.y) <= Math.max(2, H * 0.003));
      if (fits.length > best.length) best = fits;
    }
    if (best.length < 3 || best.length < pts.length * (best.length === 3 ? .6 : .5)) return null;
    if (Math.max(...best.map((p) => p.y)) - Math.min(...best.map((p) => p.y)) < H * 0.2) return null;
    const mp = best.reduce((s, p) => s + p.price, 0) / best.length, my = best.reduce((s, p) => s + p.y, 0) / best.length;
    const k = best.reduce((s, p) => s + (p.price - mp) * (p.y - my), 0) / best.reduce((s, p) => s + (p.price - mp) ** 2, 0);
    return { y: (price) => my + (price - mp) * k, left: 0, right: labels.x, used: best.length };
  }

  /* A swing point needs candle ink at the spot and clear space beyond it.
     Returns the exact wick tip, or null. */
  function findTip(px, x, y, side, scale, bg) {
    const H = px.height, reachX = Math.round(px.width * 0.03), reachY = Math.max(4, Math.round(H * 0.02));
    const up = side === "high", step = up ? 1 : -1;
    let best = null;
    for (let cx = Math.max(scale.left, Math.round(x) - reachX); cx < Math.min(scale.right, Math.round(x) + reachX); cx++) {
      for (let d = -reachY; d <= reachY; d++) {
        const cy = Math.round(y) + d * step;
        if (cy < 0 || cy >= H || !isInk(px, cx, cy, bg, 90)) continue;
        // skip thin horizontal lines: a wick continues into the candle
        let run = 0; for (let k = 0; k < 6; k++) { const q = cy + k * step; if (q >= 0 && q < H && isInk(px, cx, q, bg, 90)) run++; }
        if (run < 5) continue;
        if (!best || (up ? cy < best.y : cy > best.y)) best = { x: cx, y: cy };
        break;
      }
    }
    if (!best) return null;
    // the candle must carry on from the tip further than a line of text would
    const half = Math.max(2, Math.round(px.width * 0.006)), tall = H * 0.03;
    let body = 0, miss = 0;
    for (let k = 0; k < tall + 3 && miss < 3; k++) {
      const q = best.y + k * step; let hit = false;
      if (q >= 0 && q < H) for (let cx = best.x - half; cx <= best.x + half && !hit; cx++) hit = cx >= 0 && cx < px.width && isInk(px, cx, q, bg, 90);
      if (hit) { body = k; miss = 0; } else miss++;
    }
    if (body < tall - 1) return null;
    for (let k = 3; k < H * 0.03; k++) { // nothing directly beyond the tip
      const q = best.y - k * step; if (q < 0 || q >= H) break;
      if (isInk(px, best.x, q, bg, 90)) return null;
    }
    return best;
  }

  /* Turn the AI's marks into pixel positions, keeping only the confirmed ones */
  function place(px, labels, read, marks) {
    const scale = findScale(px, labels, read);
    if (!scale) return { scale: null, marks: [] };
    const H = px.height, W = px.width, bg = background(px, Math.round(scale.left), Math.round(scale.right), 0, H);
    const inside = (y) => y >= H * 0.01 && y <= H * 0.99;
    const out = [];
    marks.forEach((m) => {
      const y = scale.y(m.price);
      if (!inside(y)) return;
      if (m.type === "line") out.push({ ...m, y });
      if (m.type === "zone") {
        const y2 = scale.y(m.price2), x = m.x / 1000 * W;
        if (!inside(y2) || Math.abs(y2 - y) > H * 0.35 || x < scale.left || x > scale.right - W * 0.02) return;
        out.push({ ...m, y: Math.min(y, y2), y2: Math.max(y, y2), px: x });
      }
      if (m.type === "point") {
        const tip = findTip(px, m.x / 1000 * W, y, m.side, scale, bg);
        if (tip) out.push({ ...m, y: tip.y, px: tip.x });
      }
    });
    return { scale, bg, marks: out };
  }

  /* ---------- pencil drawing ---------- */
  function rng(seed) { let s = seed || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
  function stroke(c, x1, y1, x2, y2, u, rand) {
    const n = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / (60 * u)));
    for (let pass = 0; pass < 2; pass++) {
      c.beginPath();
      for (let i = 0; i <= n; i++) {
        const j = i === 0 || i === n ? 0.6 : 1.1, t = i / n;
        c[i ? "lineTo" : "moveTo"](x1 + (x2 - x1) * t + (rand() - .5) * j * u, y1 + (y2 - y1) * t + (rand() - .5) * j * u);
      }
      c.stroke();
    }
  }

  /* Draws the screenshot plus marks. `shown` = width on screen, so text and
     lines stay readable on phones. Marks must come from place(). */
  function draw(canvas, img, placed, shown) {
    const W = canvas.width = img.width, H = canvas.height = img.height, c = canvas.getContext("2d");
    c.drawImage(img, 0, 0);
    if (!placed.scale) return;
    const u = W / Math.max(200, shown), { left, right } = placed.scale, rand = rng(7);
    const dark = placed.bg[0] + placed.bg[1] + placed.bg[2] < 380;
    const ink = dark ? { bullish: "#5dff8b", bearish: "#ff7d7d", neutral: "#ffd76b" } : { bullish: "#0a7a34", bearish: "#c01818", neutral: "#8a5a00" };
    const paper = dark ? "rgba(8,10,12,.86)" : "rgba(255,255,255,.9)";
    c.lineCap = c.lineJoin = "round";
    const badges = [];
    placed.marks.forEach((m, i) => {
      const col = ink[m.bias]; c.strokeStyle = col; c.lineWidth = 1.5 * u;
      let bx = left + 14 * u, by = m.y;
      if (m.type === "line") stroke(c, left, m.y, right, m.y, u, rand);
      if (m.type === "zone") {
        c.save(); c.globalAlpha = .16; c.fillStyle = col; c.fillRect(m.px, m.y, right - m.px, m.y2 - m.y); c.restore();
        stroke(c, m.px, m.y, right, m.y, u, rand); stroke(c, m.px, m.y2, right, m.y2, u, rand); stroke(c, m.px, m.y, m.px, m.y2, u, rand);
        bx = right - 16 * u; by = (m.y + m.y2) / 2;
      }
      if (m.type === "point") {
        const s = m.side === "high" ? -1 : 1, len = 26 * u;
        const room = s < 0 ? m.y - len - 12 * u > 0 : m.y + len + 12 * u < H, d = room ? s : -s;
        const tip = m.y + d * 4 * u, tail = m.y + d * len;
        stroke(c, m.px, tail, m.px, tip, u, rand);
        stroke(c, m.px, tip, m.px - 6 * u, tip + d * 8 * u, u, rand); stroke(c, m.px, tip, m.px + 6 * u, tip + d * 8 * u, u, rand);
        bx = m.px; by = tail + d * 9 * u;
      }
      badges.push({ n: i + 1, x: bx, y: by, col });
    });
    // numbered circles last, nudged sideways so they never cover each other
    const r = 9.5 * u, put = [];
    badges.forEach((b) => {
      const dir = b.x > (left + right) / 2 ? -1 : 1;
      for (let k = 0; k < 12 && put.some((p) => Math.hypot(p.x - b.x, p.y - b.y) < 2.2 * r); k++) b.x += dir * 2.3 * r;
      b.x = Math.min(right - r, Math.max(left + r, b.x)); b.y = Math.min(H - r - 1, Math.max(r + 1, b.y)); put.push(b);
      c.beginPath(); c.arc(b.x, b.y, r, 0, 7); c.fillStyle = paper; c.fill(); c.strokeStyle = b.col; c.lineWidth = 1.6 * u; c.stroke();
      c.fillStyle = b.col; c.font = `800 ${11.5 * u}px sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(b.n, b.x, b.y + .5 * u);
    });
  }

  root.ChartMarks = { findLabels, labelStrip, place, findScale, draw };
})(typeof window !== "undefined" ? window : globalThis);
