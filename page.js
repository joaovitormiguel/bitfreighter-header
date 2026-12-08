// One connection, one cord. The hand in the hero holds the plug. The first small scroll puts it in,
// and the socket's cord feeds a rail above the six steps of a load. A small truck crosses the rail
// once and each step lights as it passes, with nothing to click. Add ?mode=interactive to let the visitor plug it in (and pull it out).
//
// Hero art is laid out in "art space": the arm reaches in from the left, as painted. By default
// the whole art layer is mirrored so the arm comes from the right and the headline keeps the left.
// Add ?hand=left to the URL to see it the other way round.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const NS = "http://www.w3.org/2000/svg";
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const NARROW = matchMedia("(max-width: 999px)");               // same breakpoint as page.css
  const Q = new URLSearchParams(location.search);
  const MIRROR = Q.get("hand") !== "left";
  const HANDS_ON = Q.get("mode") === "interactive";
  document.body.classList.toggle("hand-left", !MIRROR);
  document.body.classList.toggle("hands-on", HANDS_ON);

  // Sprite measurements, in art units (1 unit = 1px when k = 1).
  const ARM = { faceX: 745.5, faceY: 409.5, prong: 47.5 };          // front face of the plug body
  const SOCKET = { faceY: 50, mid: 123, w: 246.5, cordY: 204 };     // face = sprite's left edge; cordY = where the drawn cord takes over
  // the painted cable's centre line, traced off the sprite from where it leaves the strain relief to
  // where it hangs straight down. The cable is about 16.5 units thick.
  const CABLE = [[185.2, 50.7], [195.1, 52.6], [204.7, 55.9], [213.6, 60.6], [221.5, 66.7], [228.3, 74.1], [233.3, 82.8], [236.2, 92.4],
    [237.4, 102.3], [236.4, 112.3], [233.3, 121.8], [228, 130.4], [221.1, 137.6], [213.4, 144.1], [205.1, 149.6], [196.2, 154.2],
    [186.9, 158.1], [177.5, 161.2], [168, 164.3], [158.4, 167.3], [148.9, 170.5], [139.6, 174.1], [130.5, 178.1], [121.8, 183.1],
    [113.8, 189.2], [106.4, 195.9], [99.9, 203.5], [94.8, 212.2], [90.7, 221.3], [88.2, 230.9], [86.8, 240.9], [86.6, 252]];
  const CABLE_X = 86.6, CABLE_Y = 252;                               // where the cable ends
  const CORD_W = 17.6;                                               // the painted cable's thickness
  // The drawn cord is painted the way the socket's cable is: ink outline, a lit side, a shaded side and
  // loose highlight strokes. w and o are fractions of the cord's width; o > 0 is towards the lit side.
  const PAINT = [
    { c: "#0a0c0c", w: 1, o: 0 },
    { c: "#45494c", w: 0.84, o: 0 },
    { c: "#383c3f", w: 0.14, o: -0.07 },
    { c: "#1b1f22", w: 0.25, o: -0.26 },
    { c: "#2e3235", w: 0.04, o: -0.39 },
    { c: "#5d6366", w: 0.15, o: 0.15, dash: [11, 2.5, 5, 4, 17, 1.5, 3, 6] },
    { c: "#8a9194", w: 0.07, o: 0.13, dash: [5, 9, 9, 4, 2.5, 13, 7, 6] },
  ];
  const RAIL_UP = 28;            // the rail sits this far above the row of steps
  const NODE_IN = 7;             // each step's node sits this far in from its card's left edge
  const STEP_MS = 270;           // the truck's time from one step to the next
  const TRUCK = { w: 42, h: 19, scale: 1.25 };

  const page = $("#page"), hero = $("#hero"), art = $("#art"), hText = $("#h-text"), headline = $("#headline"), lede = $("#lede");
  const arm = $("#arm"), socket = $("#socket"), glow = $("#glow"), spark = $("#spark");
  const chip = $("#c-main"), hot = $("#h-plug"), hint = $("#hint");
  const railEl = $("#c-rail"), truckEl = $("#c-truck"), leadsEl = $("#c-leads"), nodesEl = $("#c-nodes"), pulsesEl = $("#c-pulses");
  const cGlow = $("#c-glow"), cLit = $("#c-lit");
  const row = $("#row"), dlg = $("#dlg"), prompt = $("#prompt");
  const sv = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const a in attrs) e.setAttribute(a, attrs[a]);
    parent.appendChild(e);
    return e;
  };
  const paint = PAINT.map((p, i) => {
    const g = sv("linearGradient", { id: "g-paint" + i, gradientUnits: "userSpaceOnUse", x1: 0, x2: 0 }, $("#c-defs"));
    g.innerHTML = `<stop offset="0" stop-color="${p.c}" stop-opacity="0"/><stop offset="1" stop-color="${p.c}"/>`;
    return { ...p, g, el: sv("path", { stroke: `url(#g-paint${i})` }, $("#c-paint")) };
  });
  const truck = sv("g", { class: "truck" }, truckEl);               // drives right: trailer, cab, three wheels
  truck.innerHTML = '<path d="M1 2.5h25v11.5H1z"/><path d="M28 6.5h7l5.5 5V14H28z"/><circle cx="7" cy="15.6" r="2.6"/><circle cx="13.6" cy="15.6" r="2.6"/><circle cx="35" cy="15.6" r="2.6"/>';
  const steps = [...document.querySelectorAll(".step")].map((el) => ({
    el, card: $(".card", el), more: $(".more", el), exp: $(".exp", el), res: $(".res", el),
    live: null, s: Infinity, pt: null, lead: null, node: null,
  }));

  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const easeIn = (k) => k * k;

  // ---------- virtual clock ----------
  let now = 0;
  const jobs = new Set();
  const until = (test) => new Promise((res) => {
    const job = () => { if (test()) { jobs.delete(job); res(); } };
    jobs.add(job);
  });
  const tween = (ms, fn, ease = (k) => k) => {
    const t0 = now;
    if (RM) ms = 0;
    return until(() => {
      const k = ms <= 0 ? 1 : Math.min(1, (now - t0) / ms);
      fn(ease(k));
      return k >= 1;
    });
  };

  // ---------- layout ----------
  // G.sx, G.sy: the socket's face in art space. toPage flips x when the art is mirrored.
  const G = { W: 0, H: 0, k: 1, sx: 0, sy: 0, cw: 20, narrow: false, top: 0, railY: 0, rx0: 0, rx1: 0, col: 200, chipSide: false };
  const toPage = (ax) => (MIRROR ? G.W - ax : ax);

  let L = 0, table = new Float32Array(0), minLit = 0;
  const STEP = 6;
  function sAtY(y) {
    let lo = 0, hi = table.length - 1;
    if (hi < 0 || y <= table[0]) return 0;
    if (y >= table[hi]) return L;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (table[mid] < y) lo = mid; else hi = mid; }
    return Math.min(L, (lo + (y - table[lo]) / Math.max(0.001, table[hi] - table[lo])) * STEP);
  }

  function layout() {
    const W = page.clientWidth;
    G.W = W; G.narrow = NARROW.matches;
    const k = G.k = G.narrow ? clamp(W / 780, 0.44, 0.66) : clamp(W / 2350, 0.5, 0.74);
    G.cw = clamp(CORD_W * k, 7.5, 24);
    hero.style.minHeight = "";
    const hr = hero.getBoundingClientRect(), pl = page.getBoundingClientRect().left;
    const headBottom = headline.getBoundingClientRect().bottom - hr.top;
    const textBottom = hText.getBoundingClientRect().bottom - hr.top;
    const cableDrop = (CABLE_Y - SOCKET.faceY) * k;
    G.sx = Math.min((ARM.faceX - 60) * k, W * (G.narrow ? 0.6 : 0.52));

    if (G.narrow) {
      // the art sits under the text; the chip goes above the socket
      G.chipSide = false;
      G.sy = textBottom + 250 * k + 24;
      hero.style.minHeight = Math.round(G.sy + 150 * k) + "px";
    } else {
      // slide the socket sideways so its cable comes down midway between two steps
      const xs = steps.map((s) => s.card.getBoundingClientRect().left - pl + NODE_IN);
      // ...and far enough out that the hand, once plugged in, stays clear of the headline's end
      const cx = toPage(G.sx + CABLE_X * k);
      const hl = headline.getBoundingClientRect();
      const clear = (m) => (MIRROR ? m + (CABLE_X + 70) * k > hl.right - pl + 14 : m - (CABLE_X + 70) * k < hl.left - pl - 14);
      const mids = xs.slice(1).map((x, i) => (xs[i] + x) / 2);
      const pool = mids.filter(clear);
      let best = pool.length ? null : mids[MIRROR ? mids.length - 1 : 0];
      for (const m of pool) if (best === null || Math.abs(m - cx) < Math.abs(best - cx)) best = m;
      if (best !== null) G.sx = MIRROR ? W - best - CABLE_X * k : best - CABLE_X * k;
      // the chip goes beside the socket when the lede leaves room for it; otherwise above, as on a phone
      const far = toPage(G.sx + SOCKET.w * k), lr = lede.getBoundingClientRect();
      G.chipSide = MIRROR ? far - 14 - chip.offsetWidth > lr.right - pl + 22 : far + 14 + chip.offsetWidth < lr.left - pl - 22;
      const least = G.chipSide ? headBottom + 44 * k + 12 : headBottom + chip.offsetHeight + 64 * k + 14;
      G.sy = Math.max(least, Math.min(hr.height * 0.56, hr.height - cableDrop - 40));
      if (G.sy + cableDrop > hr.height) hero.style.minHeight = Math.round(G.sy + cableDrop) + "px";
    }
    G.H = hero.offsetHeight;

    art.style.setProperty("--k", k);
    socket.style.transform = `translate3d(${G.sx}px, ${G.sy - SOCKET.faceY * k}px, 0)`;
    glow.style.transform = `translate3d(${G.sx}px, ${G.sy}px, 0)`;
    spark.style.left = G.sx + "px"; spark.style.top = G.sy + "px";

    layoutChip();
    const hx0 = G.sx - 360 * k, hx1 = G.sx + 250 * k;                // click area over the plug and socket
    hot.style.width = (hx1 - hx0) + "px"; hot.style.height = 320 * k + "px";
    hot.style.transform = `translate3d(${Math.min(toPage(hx0), toPage(hx1))}px, ${G.sy - 170 * k}px, 0)`;

    drawCord();
  }
  function layoutChip() {
    const k = G.k, w = chip.offsetWidth, h = chip.offsetHeight;
    let x, y;
    if (G.chipSide) {
      const far = toPage(G.sx + SOCKET.w * k);                       // the socket's far edge
      x = MIRROR ? far - 14 - w : far + 14;
      y = G.sy + 14 * k - h / 2;
    } else {
      x = toPage(G.sx + SOCKET.mid * k) - w / 2;
      y = G.sy - 64 * k - h;
    }
    chip.style.transform = `translate3d(${Math.round(clamp(x, 8, G.W - w - 8))}px, ${Math.round(y)}px, 0)`;
    // the hint sits under the gap between the plug and the socket
    const hx = toPage(G.sx - 70 * k) - hint.offsetWidth / 2;
    hint.style.transform = `translate3d(${Math.round(clamp(hx, 8, G.W - hint.offsetWidth - 8))}px, ${Math.round(G.sy + 104 * k)}px, 0)`;
  }

  // The cord. Wide: straight down from the socket into a rail that runs above the six steps.
  // Narrow: over to the left margin and down past each step, with vertical tangents so it hangs.
  let junction = null;
  function drawCord() {
    const k = G.k, cw = G.cw;
    const pr = page.getBoundingClientRect();
    G.top = hero.getBoundingClientRect().top - pr.top;
    const rowTop = row.getBoundingClientRect().top - pr.top;
    const cab = CABLE.map(([x, y]) => ({ x: toPage(G.sx + x * k), y: G.top + G.sy + (y - SOCKET.faceY) * k }));
    const nC = cab.length, p0 = cab[nC - 1];
    const fadeY = G.top + G.sy + (SOCKET.cordY - SOCKET.faceY) * k;
    const pts = [p0];
    railEl.textContent = ""; leadsEl.textContent = ""; nodesEl.textContent = "";
    junction = null;

    if (G.narrow) {
      const spine = 24;
      pts.push({ x: spine, y: Math.max(p0.y + 50, rowTop - 6) });
      steps.forEach((s) => {
        const r = s.card.getBoundingClientRect();
        s.pt = { x: spine, y: r.top - pr.top + 24 };
        s.leadD = `M${spine} ${s.pt.y.toFixed(1)} H${(r.left - pr.left - 8).toFixed(1)}`;
        pts.push(s.pt);
      });
    } else {
      const railY = G.railY = rowTop - RAIL_UP;
      steps.forEach((s) => {
        const r = s.card.getBoundingClientRect();
        s.pt = { x: r.left - pr.left + NODE_IN, y: railY };
        s.leadD = `M${s.pt.x.toFixed(1)} ${railY.toFixed(1)} V${(r.top - pr.top - 4).toFixed(1)}`;
      });
      pts.push({ x: p0.x, y: railY });
      // the rail runs the width of the row, with room at its start for the truck to wait
      const rr = row.getBoundingClientRect();
      G.rx0 = Math.max(4, steps[0].pt.x - TRUCK.w * TRUCK.scale - 10); G.rx1 = rr.right - pr.left;
      G.col = steps[1].pt.x - steps[0].pt.x;
      sv("path", { class: "rail", d: `M${G.rx0.toFixed(1)} ${railY.toFixed(1)} H${G.rx1.toFixed(1)}` }, railEl);
    }

    let d = `M${cab[0].x.toFixed(2)} ${cab[0].y.toFixed(2)}`;
    for (let i = 0; i < nC - 1; i++) {                    // a spline that passes through every traced point
      const a = cab[Math.max(0, i - 1)], b = cab[i], c = cab[i + 1], e = cab[Math.min(nC - 1, i + 2)];
      d += ` C${(b.x + (c.x - a.x) / 6).toFixed(2)} ${(b.y + (c.y - a.y) / 6).toFixed(2)} ${(c.x - (e.x - b.x) / 6).toFixed(2)} ${(c.y - (e.y - b.y) / 6).toFixed(2)} ${c.x.toFixed(2)} ${c.y.toFixed(2)}`;
    }
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], dy = b.y - a.y;
      d += ` C${a.x.toFixed(1)} ${(a.y + dy * 0.5).toFixed(1)} ${b.x.toFixed(1)} ${(b.y - dy * 0.5).toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
    }
    cGlow.setAttribute("d", d); cLit.setAttribute("d", d);
    cGlow.setAttribute("stroke-width", cw * 0.7);
    cLit.setAttribute("stroke-width", (cw * 0.86).toFixed(2));  // just inside the cable's painted edge
    // the drawn cord fades in over the last of the painted one, before the painted one fades out
    const side = MIRROR ? 1 : -1;                        // which way the cable's lit side faces on the page
    for (const p of paint) {
      p.el.setAttribute("d", d);
      p.el.setAttribute("stroke-width", Math.max(1, cw * p.w).toFixed(2));
      p.el.setAttribute("transform", `translate(${(side * p.o * cw).toFixed(2)} 0)`);
      if (p.dash) p.el.setAttribute("stroke-dasharray", p.dash.map((v) => (v * cw).toFixed(0)).join(" "));
      p.g.setAttribute("y1", fadeY); p.g.setAttribute("y2", fadeY + 30 * k);
    }

    L = cLit.getTotalLength();
    const n = Math.ceil(L / STEP) + 1;
    table = new Float32Array(n);
    for (let i = 0; i < n; i++) table[i] = cLit.getPointAtLength(Math.min(L, i * STEP)).y;
    for (let i = 1; i < n; i++) if (table[i] < table[i - 1]) table[i] = table[i - 1];
    minLit = G.narrow ? sAtY(pts[1].y) : L;

    // a node for each step, and the lead from the cord (or the rail) to its card
    const box = clamp(cw * 0.95, 10, 14);
    const node = (pt, w, h) => {
      const g = sv("g", {}, nodesEl);
      g.innerHTML = `<rect class="box" x="${pt.x - w / 2}" y="${pt.y - h / 2}" width="${w}" height="${h}"/><rect class="led" x="${pt.x - w / 5}" y="${pt.y - h / 5}" width="${w / 2.5}" height="${h / 2.5}"/>`;
      return g;
    };
    steps.forEach((s) => {
      s.s = G.narrow ? sAtY(s.pt.y) : Infinity;
      s.lead = sv("path", { d: s.leadD }, leadsEl);
      s.node = node(s.pt, box, box);
      s.lead.classList.toggle("live", !!s.live); s.node.classList.toggle("live", !!s.live);
    });
    if (!G.narrow) {                                      // where the cord meets the rail
      junction = node(pts[1], cw * 1.7, 11);
      junction.classList.toggle("live", railLive);
    }

    cLit.style.strokeDasharray = cGlow.style.strokeDasharray = `${L} ${L}`;
    reach = 0;
    lit = on && !G.narrow && railLive ? L : Math.min(lit, L);
    shownLit = -1;
  }

  // ---------- on / off ----------
  let on = false, onAt = 0, lit = 0, reach = 0, shownLit = -1, railLive = false, runAt = Infinity;
  function setOn(v) {
    if (on === v) return;
    on = v; onAt = now;
    document.body.classList.toggle("on", on);
    hot.setAttribute("aria-pressed", String(on));
    hot.textContent = on ? "Pull the plug" : "Plug Bitfreighter in";
    hint.textContent = on ? "Pull the plug" : "Plug it in";
    $(".t", chip).textContent = on ? "Connected" : "Disconnected";
    chip.classList.remove("flash"); void chip.offsetWidth; chip.classList.add("flash");
    if (!on) { lit = 0; reach = 0; }
    layoutChip();
  }
  function setLive(s, live) {
    if (s.live === live) return;
    const first = s.live === null;
    s.live = live;
    s.el.classList.toggle("live", live);
    if (s.lead) { s.lead.classList.toggle("live", live); s.node.classList.toggle("live", live); }
    if (!first && live) { s.res.classList.remove("flash"); void s.res.offsetWidth; s.res.classList.add("flash"); }
  }

  // ---------- the plug ----------
  // (fx, fy): front face of the plug body, in art space. Plugged means flush with the socket face.
  const plug = { state: "free", fx: 0, fy: 0, armed: false, lock: 0 };
  const ptr = { x: 0, y: 0, active: false };

  function sparkle() { spark.classList.remove("go"); void spark.offsetWidth; spark.classList.add("go"); }
  async function plugIn() {
    if (plug.state !== "free") return;
    plug.state = "moving";
    const x0 = plug.fx, y0 = plug.fy;
    await tween(260, (e) => { plug.fx = lerp(x0, G.sx, e); plug.fy = lerp(y0, G.sy, e); }, easeIn);
    plug.state = "plugged";
    sparkle();
    setOn(true);
  }
  function pullOut() {
    if (plug.state !== "plugged") return;
    plug.state = "free"; plug.armed = false; plug.lock = now + 550;
    setOn(false);
  }

  function movePlug(dt) {
    const k = G.k;
    if (plug.state === "plugged") { plug.fx = G.sx; plug.fy = G.sy; }
    if (plug.state === "free") {
      let tx = G.sx - 150 * k, ty = G.sy + 16 * k;
      const free = ptr.active && now > plug.lock;
      if (free) {
        tx = clamp(ptr.x, G.sx - 400 * k, G.sx - (ARM.prong + 8) * k);
        ty = clamp(ptr.y, G.sy - 180 * k, G.sy + 180 * k);
      }
      const f = RM ? 1 : 1 - Math.exp(-dt / 105);
      plug.fx += (tx - plug.fx) * f; plug.fy += (ty - plug.fy) * f;
      // bring the plug up to the socket and it goes in; it has to leave first after being pulled
      const near = Math.hypot(ptr.x - G.sx, ptr.y - G.sy);
      if (!plug.armed && (!ptr.active || near > 190 * k)) plug.armed = true;
      if (free && plug.armed && Math.hypot(plug.fx - G.sx, plug.fy - G.sy) < 84 * k) plugIn();
    }
    const sway = RM ? 0 : Math.sin(now / 1100) * 0.35;
    const rot = (plug.fy - G.sy) / k * 0.03 + sway;
    arm.style.transform = `translate3d(${plug.fx - ARM.faceX * k}px, ${plug.fy - ARM.faceY * k}px, 0) rotate(${rot}deg)`;
  }

  // ---------- current ----------
  // Once a step is running it stays running while the plug is in, so a relayout never restarts the show.
  const pulses = new Set();
  let lastPulse = 0;
  function current(dt) {
    const viewTop = -page.getBoundingClientRect().top, vh = innerHeight;
    if (on) {
      // wide: the whole cord. Narrow: as far down as the visitor can see, so each step plays as it arrives.
      reach = Math.max(reach, minLit, G.narrow ? sAtY(viewTop + vh * 0.94) : L);
      if (lit < reach) lit = RM ? reach : Math.min(reach, lit + (G.narrow ? 1300 : 1900) * dt / 1000);
    }
    if (lit !== shownLit) {
      shownLit = lit;
      cLit.style.strokeDashoffset = cGlow.style.strokeDashoffset = L - lit;
    }

    const powered = on && !G.narrow && (railLive || lit >= L - 1);
    if (powered !== railLive) {
      railLive = powered;
      railEl.classList.toggle("on", powered);
      if (junction) junction.classList.toggle("live", powered);
      runAt = powered ? now + 140 : Infinity;
    }
    // wide: the truck waits at the start of the rail, crosses it once and stops at the far end.
    // Each step lights as the truck's nose passes its node.
    let nose = 0;
    if (!G.narrow) {
      const from = steps[0].pt.x - 4, to = G.rx1 - 2;
      nose = !powered ? from : RM ? to : Math.min(to, from + Math.max(0, now - runAt) / STEP_MS * G.col);
      truck.setAttribute("transform", `translate(${(nose - TRUCK.w * TRUCK.scale).toFixed(1)} ${(G.railY - TRUCK.h * TRUCK.scale).toFixed(1)}) scale(${TRUCK.scale})`);
    }
    truck.style.display = G.narrow ? "none" : "";
    for (const s of steps) {
      const reached = G.narrow ? lit >= s.s - 1 : powered && nose >= s.pt.x;
      setLive(s, on && (s.live || reached));
    }

    // narrow: pulses run down the lit part of the cord that is on screen
    if (G.narrow && on && !RM && now - lastPulse > 2400 && lit > 40) {
      lastPulse = now;
      const g = sv("g", { class: "pulse" }, pulsesEl);
      g.innerHTML = `<circle class="halo" r="${(G.cw * 0.5).toFixed(1)}"/><circle class="core" r="${Math.max(2.2, G.cw * 0.17).toFixed(1)}"/>`;
      pulses.add({ g, s: Math.max(0, sAtY(viewTop - 60)) });
    }
    for (const p of pulses) {
      p.s += 0.95 * dt;
      const pt = cLit.getPointAtLength(Math.min(p.s, L));
      if (!on || !G.narrow || p.s > lit || pt.y > viewTop + vh + 80) { p.g.remove(); pulses.delete(p); continue; }
      p.g.setAttribute("transform", `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);
    }
  }

  // ---------- opening a step ----------
  steps.forEach((s) => s.card.addEventListener("click", () => {
    const open = s.more.hidden;
    for (const t of steps) {
      const o = t === s && open;
      t.more.hidden = !o;
      t.el.classList.toggle("open", o);
      t.card.setAttribute("aria-expanded", String(o));
      t.exp.textContent = o ? "Less" : "More";
    }
    layout();
    if (open) s.more.scrollIntoView({ block: "nearest", behavior: RM ? "auto" : "smooth" });
  }));

  // ---------- "See the product in action" ----------
  // The prompt comes to the visitor once the steps have had a moment to play, or after a few seconds
  // if they never scroll. Dismissing it lasts for the visit.
  let promptUp = false, promptOff = false;
  try { promptOff = sessionStorage.getItem("bf-prompt") === "off"; } catch (e) { /* private mode */ }
  function showPrompt(v) {
    promptUp = v;
    prompt.classList.toggle("show", v);
  }
  function dismissPrompt() {
    promptOff = true; showPrompt(false);
    try { sessionStorage.setItem("bf-prompt", "off"); } catch (e) { /* private mode */ }
  }
  document.addEventListener("click", (e) => {
    const el = e.target.closest ? e.target : e.target.parentElement;
    if (!el) return;
    if (el.closest("[data-demo]")) { showPrompt(false); promptOff = true; if (!dlg.open) dlg.showModal(); }
    else if (el.closest("[data-close]")) dlg.close();
    else if (el.closest("[data-dismiss]")) dismissPrompt();
    else if (el === dlg) {                                            // outside the box: the backdrop
      const r = dlg.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
    }
  });
  // the page's last block has the same button: the strip steps aside while that is on screen
  let atEnd = false;
  if (window.IntersectionObserver) {
    new IntersectionObserver((es) => { atEnd = es[0].isIntersecting; prompt.classList.toggle("aside", atEnd); }).observe($(".end-cta"));
  }
  function promptTick() {
    if (promptUp || promptOff || dlg.open || atEnd) return;
    if (on ? now - onAt > 2600 : !HANDS_ON && now > 6000) showPrompt(true);
  }

  // ---------- who plugs it in ----------
  if (HANDS_ON) {
    // the visitor does: bring the plug to the socket, or click it; click again to pull it out
    hot.hidden = false; hint.hidden = false;
    hero.addEventListener("pointermove", (e) => {
      const r = hero.getBoundingClientRect();
      const px = e.clientX - r.left;
      ptr.x = MIRROR ? G.W - px : px; ptr.y = e.clientY - r.top;
      ptr.active = e.pointerType !== "touch" && !RM;
    });
    hero.addEventListener("pointerleave", () => { ptr.active = false; });
    hot.addEventListener("click", () => (plug.state === "plugged" ? pullOut() : plugIn()));
  } else {
    // the page does, on the first sign of a scroll
    const kinds = ["wheel", "touchmove", "scroll", "keydown"];
    const go = (e) => {
      if (e.type === "keydown" && !["ArrowDown", "PageDown", "End", " "].includes(e.key)) return;
      kinds.forEach((t) => removeEventListener(t, go));
      plugIn();
    };
    kinds.forEach((t) => addEventListener(t, go, { passive: true }));
  }

  // ---------- frame loop ----------
  function tick(dt) {
    now += dt;
    for (const job of [...jobs]) job();
    movePlug(dt);
    current(dt);
    promptTick();
  }
  let last = 0;
  function frame(ts) {
    const dt = Math.min(50, ts - (last || ts)); last = ts;
    tick(dt);
    requestAnimationFrame(frame);
  }

  // For checking without waiting on real frames: __page.step(2000) runs two seconds at once.
  window.__page = {
    async step(ms) { for (let t = 0; t < ms; t += 16) { tick(16); await null; await null; } return this.state(); },
    plug: plugIn,
    pull: pullOut,
    state: () => ({
      on, plug: plug.state, lit: Math.round(lit), length: Math.round(L), rail: railLive,
      live: steps.filter((s) => s.live).length, narrow: G.narrow, prompt: promptUp, mode: HANDS_ON ? "interactive" : "auto",
    }),
  };

  // ---------- go ----------
  layout();
  plug.fx = G.sx - 190 * G.k; plug.fy = G.sy + 30 * G.k;
  for (const s of steps) setLive(s, false);
  // no motion wanted, or the page opened part-way down: it is simply plugged in
  if (!HANDS_ON && (RM || scrollY > 2)) { plug.state = "plugged"; setOn(true); }
  let raf = 0;
  const relayout = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(layout); };
  addEventListener("resize", relayout);
  addEventListener("load", layout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  if (window.ResizeObserver) new ResizeObserver(relayout).observe(page);
  requestAnimationFrame(frame);
})();
