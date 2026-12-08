// One connection, one cord. The hand in the hero holds the plug; the socket's cord runs down
// the page through six steps of a load. Plugged in, current follows you down the cord and each
// step it reaches starts running. Unplugged, every step waits on a human.
//
// Hero art is laid out in "art space": the arm reaches in from the left, as painted. By default
// the whole art layer is mirrored so the arm comes from the right and the headline keeps the left.
// Add ?hand=left to the URL to see it the other way round.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const NS = "http://www.w3.org/2000/svg";
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const MIRROR = new URLSearchParams(location.search).get("hand") !== "left";
  document.body.classList.toggle("hand-left", !MIRROR);

  // Sprite measurements, in art units (1 unit = 1px when k = 1).
  const ARM = { faceX: 745.5, faceY: 409.5, prong: 47.5 };          // front face of the plug body
  const SOCKET = { faceY: 50, mid: 123, cordY: 204 };               // face = sprite's left edge; cordY = where the drawn cord takes over
  // the painted cable's centre line, measured off the sprite; it ends where the cable hangs straight down
  const CABLE = [[178, 47], [205, 50], [220, 60], [229, 76], [236, 92], [237.5, 100], [235.5, 116], [226, 132], [205.5, 148],
    [185, 157.5], [165, 165.5], [144, 173.5], [127, 181], [114.5, 189], [106, 197], [99.7, 205], [94.5, 213], [91, 220.5],
    [88.8, 228], [87.3, 236], [86.8, 244], [86.7, 252]];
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

  const page = $("#page"), hero = $("#hero"), art = $("#art"), hText = $("#h-text"), headline = $("#headline");
  const arm = $("#arm"), socket = $("#socket"), glow = $("#glow"), spark = $("#spark");
  const chip = $("#c-main"), hot = $("#h-plug"), hint = $("#hint");
  const svg = $("#cord"), leadsEl = $("#c-leads"), nodesEl = $("#c-nodes"), pulsesEl = $("#c-pulses");
  const cGlow = $("#c-glow"), cLit = $("#c-lit");
  const paint = PAINT.map((p, i) => {
    const g = document.createElementNS("http://www.w3.org/2000/svg", "linearGradient");
    g.id = "g-paint" + i; g.setAttribute("gradientUnits", "userSpaceOnUse"); g.setAttribute("x1", 0); g.setAttribute("x2", 0);
    g.innerHTML = `<stop offset="0" stop-color="${p.c}" stop-opacity="0"/><stop offset="1" stop-color="${p.c}"/>`;
    $("#c-defs").appendChild(g);
    const el = document.createElementNS("http://www.w3.org/2000/svg", "path");
    el.setAttribute("stroke", `url(#g-paint${i})`);
    $("#c-paint").appendChild(el);
    return { ...p, g, el };
  });
  const end = $("#demo"), tally = $("#tally"), endH = $("#demo h2"), endP = $("#demo .copy");
  const sw = $("#switch"), swLbl = $("#sw-lbl"), swBtn = $("#sw-btn");
  const steps = [...document.querySelectorAll(".step")].map((el) => ({
    el, st: $(".st", el), t: $(".st .t", el), m: $(".st .m", el), live: null, s: Infinity, lead: null, node: null,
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
  const G = { W: 0, H: 0, k: 1, sx: 0, sy: 0, cw: 20, narrow: false, top: 0, heroBottom: 0 };
  const toPage = (ax) => (MIRROR ? G.W - ax : ax);
  const pageY = (el) => el.getBoundingClientRect().top - page.getBoundingClientRect().top;

  let L = 0, table = new Float32Array(0), minLit = 0;
  const STEP = 6;
  function sAtY(y) {
    let lo = 0, hi = table.length - 1;
    if (hi < 0 || y <= table[0]) return 0;
    if (y >= table[hi]) return L;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (table[mid] < y) lo = mid; else hi = mid; }
    return (lo + (y - table[lo]) / Math.max(0.001, table[hi] - table[lo])) * STEP;
  }

  function layout() {
    const W = page.clientWidth, H = hero.offsetHeight;
    G.W = W; G.H = H; G.narrow = W < 900;
    G.k = G.narrow ? clamp(W / 780, 0.44, 0.7) : clamp(Math.min(H / 900, W / 1560), 0.5, 1.15);
    const k = G.k;
    G.sx = Math.min((ARM.faceX - 60) * k, W * (G.narrow ? 0.6 : 0.52));
    const textBottom = hText.offsetTop + hText.offsetHeight;
    // on short windows the big headline reaches down to the chip above the socket: keep them apart
    const headBottom = hText.offsetTop + headline.offsetHeight;
    G.sy = G.narrow ? Math.max(H * 0.55, textBottom + 300 * k + 24) : Math.max(H * 0.57, headBottom + chip.offsetHeight + 64 * k + 14);
    G.sy = Math.min(G.sy, H - 250 * k);
    G.cw = clamp(CORD_W * k, 7.5, 24);

    art.style.setProperty("--k", k);
    socket.style.transform = `translate3d(${G.sx}px, ${G.sy - SOCKET.faceY * k}px, 0)`;
    glow.style.transform = `translate3d(${G.sx}px, ${G.sy}px, 0)`;
    spark.style.left = G.sx + "px"; spark.style.top = G.sy + "px";

    // chip above the socket, click area over the plug and socket
    layoutChip();
    const hx0 = G.sx - 360 * k, hx1 = G.sx + 250 * k;
    hot.style.width = (hx1 - hx0) + "px"; hot.style.height = 320 * k + "px";
    hot.style.transform = `translate3d(${Math.min(toPage(hx0), toPage(hx1))}px, ${G.sy - 170 * k}px, 0)`;

    // the cord's line down the page: the middle on wide windows, the left margin on narrow ones
    G.spine = G.narrow ? clamp(parseFloat(getComputedStyle(page).getPropertyValue("--pad")) || 20, 20, 40) + 4 : W / 2;
    layoutGrid();                                         // sets the grid's height, so it goes before the cord
    drawCord();
  }

  // The cord: vertical tangents at every waypoint, so it hangs and never doubles back.
  function drawCord() {
    const k = G.k, W = G.W, cw = G.cw;
    G.top = pageY(hero); G.heroBottom = G.top + G.H;
    const spine = G.spine;
    const amp = G.narrow ? 0 : clamp(W * 0.02, 14, 30);
    // The path starts on the painted cable (so the current can light it) and takes over from it lower down.
    const cab = CABLE.map(([x, y]) => ({ x: toPage(G.sx + x * k), y: G.top + G.sy + (y - SOCKET.faceY) * k }));
    const nC = cab.length;
    const p0 = cab[nC - 1];
    const fadeY = G.top + G.sy + (SOCKET.cordY - SOCKET.faceY) * k;
    const pts = [p0];
    if (G.narrow) pts.push({ x: spine, y: G.heroBottom + 26 });

    steps.forEach((s, i) => {
      const r = s.st.getBoundingClientRect(), pr = page.getBoundingClientRect();
      const y = r.top - pr.top + r.height / 2;
      const left = r.left - pr.left, right = left + r.width;
      const textRight = left > spine;                    // chip sits to the right of the cord
      const x = G.narrow ? spine : spine + (textRight ? 1 : -1) * amp;
      s.pt = { x, y };
      s.leadTo = textRight ? left : right;
      pts.push(s.pt);
    });

    const tr = tally.getBoundingClientRect(), pr = page.getBoundingClientRect();
    const endPt = G.narrow
      ? { x: spine, y: tr.top - pr.top + tr.height / 2 }
      : { x: tr.left - pr.left + tr.width / 2, y: tr.top - pr.top - 1 };
    pts.push(endPt);

    let d = `M${cab[0].x.toFixed(1)} ${cab[0].y.toFixed(1)}`;
    for (let i = 1; i < nC - 1; i++) {
      const mx = (cab[i].x + cab[i + 1].x) / 2, my = (cab[i].y + cab[i + 1].y) / 2;
      d += ` Q${cab[i].x.toFixed(1)} ${cab[i].y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
    }
    d += ` L${p0.x.toFixed(1)} ${p0.y.toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], dy = b.y - a.y;
      const c1x = a.x, c1y = a.y + dy * 0.5;
      d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${b.x.toFixed(1)} ${(b.y - dy * 0.5).toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
    }
    cGlow.setAttribute("d", d); cLit.setAttribute("d", d);
    cGlow.setAttribute("stroke-width", cw * 0.9);
    cLit.setAttribute("stroke-width", Math.max(2.5, cw * 0.22));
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
    minLit = sAtY(G.heroBottom + 30);

    // nodes and the leads from the cord to each step's chip
    leadsEl.textContent = ""; nodesEl.textContent = "";
    const box = clamp(cw * 0.8, 10, 16);
    const mk = (pt, leadTo) => {
      const lead = document.createElementNS(NS, "path");
      if (leadTo !== null) lead.setAttribute("d", `M${pt.x} ${pt.y} H${leadTo}`);
      leadsEl.appendChild(lead);
      const g = document.createElementNS(NS, "g");
      g.innerHTML = `<rect class="box" x="${pt.x - box / 2}" y="${pt.y - box / 2}" width="${box}" height="${box}"/><rect class="led" x="${pt.x - box / 5}" y="${pt.y - box / 5}" width="${box / 2.5}" height="${box / 2.5}"/>`;
      nodesEl.appendChild(g);
      return [lead, g];
    };
    steps.forEach((s) => {
      s.s = sAtY(s.pt.y);
      [s.lead, s.node] = mk(s.pt, s.leadTo);
      s.lead.classList.toggle("live", !!s.live); s.node.classList.toggle("live", !!s.live);
    });
    if (G.narrow) {
      [endLead, endNode] = mk(endPt, tr.left - pr.left);
      endLead.classList.toggle("live", endLive); endNode.classList.toggle("live", endLive);
    } else { endLead = endNode = null; }
    endS = L - 2;

    cLit.style.strokeDasharray = cGlow.style.strokeDasharray = `${L} ${L}`;
    shownLit = -1;
  }
  let endLead = null, endNode = null, endS = Infinity, endLive = false;

  // ---------- on / off ----------
  let on = false, lit = 0, reach = 0, shownLit = -1;
  function setOn(v) {
    if (on === v) return;
    on = v;
    document.body.classList.toggle("on", on);
    hot.setAttribute("aria-pressed", String(on));
    hot.textContent = on ? "Pull the plug" : "Plug Bitfreighter in";
    swLbl.textContent = on ? "Connected" : "Unplugged · waiting on a human";
    swBtn.textContent = on ? "Pull the plug" : "Plug it in";
    hint.textContent = on ? "Pull the plug" : "Plug it in";
    $(".t", chip).textContent = on ? "Connected" : "Disconnected";
    chip.classList.remove("flash"); void chip.offsetWidth; chip.classList.add("flash");
    if (!on) { lit = 0; reach = 0; }
    endH.textContent = end.dataset[on ? "onH" : "offH"];
    endP.textContent = end.dataset[on ? "onP" : "offP"];
    layoutChip();
  }
  function layoutChip() {
    const k = G.k, cx = toPage(G.sx + SOCKET.mid * k), cy = G.sy - 64 * k;
    chip.style.transform = `translate3d(${Math.round(clamp(cx - chip.offsetWidth / 2, 8, G.W - chip.offsetWidth - 8))}px, ${Math.round(cy - chip.offsetHeight)}px, 0)`;
    // the hint sits under the gap between the plug and the socket
    const hx = toPage(G.sx - 70 * k) - hint.offsetWidth / 2;
    hint.style.transform = `translate3d(${Math.round(clamp(hx, 8, G.W - hint.offsetWidth - 8))}px, ${Math.round(G.sy + 118 * k)}px, 0)`;
  }
  function setLive(s, live) {
    if (s.live === live) return;
    const first = s.live === null;
    s.live = live;
    s.el.classList.toggle("live", live);
    s.t.textContent = s.el.dataset[live ? "onT" : "offT"];
    s.m.textContent = s.el.dataset[live ? "onM" : "offM"];
    if (s.lead) { s.lead.classList.toggle("live", live); s.node.classList.toggle("live", live); }
    if (!first) { s.st.classList.remove("flash"); void s.st.offsetWidth; s.st.classList.add("flash"); }
  }
  let shownCount = -1, shownOn = null;
  function updateTally() {
    const n = steps.filter((s) => s.live).length;
    if (n === shownCount && on === shownOn) return;
    shownCount = n; shownOn = on;
    tally.innerHTML = `<b>${n} of ${steps.length}</b> steps running` + (on ? "" : " · waiting on a human");
  }

  // ---------- the plug ----------
  // (fx, fy): front face of the plug body, in art space. Plugged means flush with the socket face.
  const plug = { state: "free", fx: 0, fy: 0, armed: false, lock: 0 };
  const ptr = { x: 0, y: 0, active: false };
  hero.addEventListener("pointermove", (e) => {
    const r = hero.getBoundingClientRect();
    const px = e.clientX - r.left;
    ptr.x = MIRROR ? G.W - px : px; ptr.y = e.clientY - r.top;
    ptr.active = e.pointerType !== "touch" && !RM;
  });
  hero.addEventListener("pointerleave", () => { ptr.active = false; });

  function sparkle() { spark.classList.remove("go"); void spark.offsetWidth; spark.classList.add("go"); }
  async function plugIn() {
    if (plug.state !== "free") return;
    plug.state = "moving";
    const x0 = plug.fx, y0 = plug.fy;
    await tween(240, (e) => { plug.fx = lerp(x0, G.sx, e); plug.fy = lerp(y0, G.sy, e); }, easeIn);
    plug.state = "plugged";
    sparkle();
    setOn(true);
  }
  function pullOut() {
    if (plug.state !== "plugged") return;
    plug.state = "free"; plug.armed = false; plug.lock = now + 550;
    setOn(false);
  }
  const toggle = () => (plug.state === "plugged" ? pullOut() : plugIn());
  hot.addEventListener("click", toggle);
  swBtn.addEventListener("click", toggle);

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

  // ---------- current and pulses ----------
  const pulses = new Set();
  let lastPulse = 0;
  function current(dt) {
    const pageTop = page.getBoundingClientRect().top;      // negative once scrolled
    const viewTop = -pageTop, vh = innerHeight;
    if (on) {
      reach = Math.max(reach, minLit, sAtY(viewTop + vh * 0.72));
      if (lit < reach) lit = RM ? reach : Math.min(reach, lit + Math.max(1900, (reach - lit) * 5) * dt / 1000);
    }
    if (lit !== shownLit) {
      shownLit = lit;
      cLit.style.strokeDashoffset = cGlow.style.strokeDashoffset = L - lit;
    }
    for (const s of steps) setLive(s, on && lit >= s.s - 1);
    const e = on && lit >= endS - 1;
    if (e !== endLive) {
      endLive = e; end.classList.toggle("live", e); grid.classList.toggle("live", e);
      if (endLead) { endLead.classList.toggle("live", e); endNode.classList.toggle("live", e); }
    }
    updateTally();

    // pulses run down the lit part of the cord that is on screen
    if (on && !RM && now - lastPulse > 1150 && lit > 40) {
      lastPulse = now;
      const g = document.createElementNS(NS, "g");
      g.setAttribute("class", "pulse");
      g.innerHTML = `<circle class="halo" r="${(G.cw * 0.5).toFixed(1)}"/><circle class="core" r="${Math.max(2.2, G.cw * 0.17).toFixed(1)}"/>`;
      pulsesEl.appendChild(g);
      pulses.add({ g, s: Math.max(0, sAtY(viewTop - 60)) });
    }
    for (const p of pulses) {
      p.s += 0.95 * dt;
      const pt = cLit.getPointAtLength(Math.min(p.s, L));
      if (!on || p.s > lit || pt.y > viewTop + vh + 80) { p.g.remove(); pulses.delete(p); continue; }
      p.g.setAttribute("transform", `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);
    }

    sw.classList.toggle("show", viewTop > G.heroBottom - vh * 0.45);
  }

  // ---------- the grid at the end of the cord ----------
  // Six lanes run between the shipper and your TMS, one for each step, and each has a gate that needs
  // a human. The cord feeds one rail that reaches every gate: when the current gets there they all
  // open. Without it, messages pile up at the gates and the trucks wait on the road.
  // dir 1 runs shipper → TMS, -1 runs TMS → shipper. echo sends the answer back to the shipper.
  const TRUCK_RATIO = 364 / 1232;
  const CROSS = 3800;                                       // milliseconds for a pulse to cross a whole lane
  const grid = $("#grid"), gSvg = $("#circuit"), gStat = $("#g-static"), gPulses = $("#g-pulses"), gTrucks = $("#g-trucks");
  const tShip = $("#t-ship"), tYou = $("#t-you");
  const LANES = [
    { name: "Quote", dir: 1, every: 1700, echo: true },
    { name: "Accept", dir: 1, every: 2900, echo: true, dispatch: true },
    { name: "Receive", dir: 1, every: 3300 },
    { name: "Update", dir: -1, every: 2300 },
    { name: "Track", dir: -1, every: 1900 },
    { name: "Invoice", dir: -1, every: 3700 },
  ].map((l, i) => ({ ...l, i, q: [], open: false, openAt: Infinity, releaseAt: 0, nextAt: 400 + i * 420, y: 0, gx: 0, gf: 0, maxq: 5 }));
  LANES.forEach((l) => {
    l.label = document.createElement("div");
    l.label.className = "glabel" + (l.dir < 0 ? " rev" : "");
    l.label.textContent = l.name;
    l.label.setAttribute("aria-hidden", "true");
    grid.appendChild(l.label);
  });
  const sv = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const a in attrs) e.setAttribute(a, attrs[a]);
    parent.appendChild(e);
    return e;
  };

  const GR = { ready: false };
  function layoutGrid() {
    const W = G.W, narrow = G.narrow;
    const k = clamp(W / 1440, 0.62, 1);
    const cs = getComputedStyle(grid);
    const padL = parseFloat(cs.paddingLeft) || 20, padR = parseFloat(cs.paddingRight) || 20;
    const inner = Math.min(W - padL - padR, 1280 - 2 * padR);
    const x0 = (narrow ? padL : (W - inner) / 2) + 2, x1 = (narrow ? W - padR : (W + inner) / 2) - 2, L = x1 - x0;
    const tw = clamp(W * 0.19, 150, 270), th = tw * TRUCK_RATIO;
    const tB = tally.offsetTop + tally.offsetHeight, tC = tally.offsetTop + tally.offsetHeight / 2;
    const railY = tB + (narrow ? 22 : 30);
    const gap = narrow ? 46 : 66;
    const laneT = railY + (narrow ? 62 : 74), laneB = laneT + gap * (LANES.length - 1);
    const roadY = laneB + 12 + th + (narrow ? 50 : 72), lampY = roadY - th - 18;
    const H = Math.round(roadY + (narrow ? 30 : 44));
    grid.style.height = H + "px";
    // where each gate sits along its lane. The taps drop from the rail, so no gate may sit under another lane's tap.
    const fr = narrow ? [0.54, 0.67, 0.8, 0.17, 0.29, 0.41] : [0.25, 0.35, 0.45, 0.55, 0.65, 0.75];
    const gw = 58 * k, gh = 42 * k;
    Object.assign(GR, {
      ready: true, W, H, k, tw, th, roadY, railY, x0, x1, L, gw, gh, lampY,
      lead: 13 * k, step: 12.5 * k, stopX: x1 - 24 - tw, gapT: tw + 22,
    });
    GR.maxTrucks = clamp(Math.floor((GR.stopX + tw) / GR.gapT), 1, 4);

    gStat.textContent = "";
    sv("line", { class: "road", x1: 0, x2: W, y1: roadY, y2: roadY }, gStat);

    // the rail: on wide windows it hangs under the tally, on narrow ones it comes off the cord in the margin
    const tapXs = LANES.map((l, i) => x0 + L * fr[i] - l.dir * gw * 0.26);
    const feedX = G.spine, rx0 = Math.min(feedX, ...tapXs), rx1 = Math.max(feedX, ...tapXs);
    const feed = narrow ? `M${feedX} ${tC + 9} V${railY} H${rx1}` : `M${feedX} ${tB} V${railY} M${rx0} ${railY} H${rx1}`;
    sv("path", { class: "rail", d: feed }, gStat);
    GR.flow = sv("path", { class: "flow", d: feed }, gStat);

    LANES.forEach((l, i) => {
      const d = l.dir, tx = tapXs[i];
      l.y = laneT + i * gap; l.gx = x0 + L * fr[i]; l.gf = d > 0 ? fr[i] : 1 - fr[i];
      l.maxq = clamp(Math.floor((l.gf * L - gw / 2 - GR.lead - 18) / GR.step), 2, 6);
      const g = sv("g", { class: "lane" + (l.open ? " open" : "") }, gStat);
      l.g = g;
      sv("line", { class: "tap", x1: tx, x2: tx, y1: railY, y2: l.y - gh / 2 }, g);
      sv("circle", { class: "dot", cx: tx, cy: railY, r: 3 * k }, g);
      sv("line", { class: "pre", x1: d > 0 ? x0 : x1, x2: l.gx - d * gw / 2, y1: l.y, y2: l.y }, g);
      sv("line", { class: "post", x1: l.gx + d * gh / 2, x2: d > 0 ? x1 : x0, y1: l.y, y2: l.y }, g);
      sv("path", { class: "gate", d: `M${l.gx - d * gw / 2} ${l.y - gh / 2} H${l.gx} A${gh / 2} ${gh / 2} 0 0 ${d > 0 ? 1 : 0} ${l.gx} ${l.y + gh / 2} H${l.gx - d * gw / 2} Z` }, g);
      l.lamp = sv("circle", { class: "glamp", cx: l.gx - d * gw * 0.06, cy: l.y, r: 5 * k }, g);
      l.label.style.left = tx + d * 4 + "px";              // beside its own tap; other lanes' taps pass behind it
      l.label.style.top = l.y - gh / 2 - 4 + "px";
    });

    // the two ends, and the line from your TMS down to the dispatch lamp by the road
    sv("line", { class: "term", x1: x0, x2: x0, y1: laneT - 12, y2: laneB + 12 }, gStat);
    sv("line", { class: "term", x1, x2: x1, y1: laneT - 12, y2: laneB + 12 }, gStat);
    sv("line", { class: "trace", x1, x2: x1, y1: laneB + 12, y2: lampY - 7 * k }, gStat);
    GR.lamp = sv("circle", { class: "lamp", cx: x1, cy: lampY, r: 6 * k }, gStat);
    tShip.style.left = x0 - 2 + "px"; tYou.style.left = x1 + 2 + "px";
    tShip.style.top = tYou.style.top = laneT - 34 + "px";
    for (const t of trucks) t.el.style.width = tw + "px";
  }

  // f is how far along its lane a pulse is: 0 at the end it starts from, 1 at the far end.
  const gp = new Set();
  function emit(l, parked) {
    const g = sv("g", { class: "gp" }, gPulses);
    g.innerHTML = `<circle class="halo" r="${10 * GR.k}"/><circle class="core" r="${4.4 * GR.k}"/>`;
    const p = { lane: l, f: 0, state: "in", pass: false, el: g };
    if (parked) { p.state = "queued"; l.q.push(p); p.f = slot(l, l.q.length - 1); }
    gp.add(p);
    return p;
  }
  function kill(p) {
    const i = p.lane.q.indexOf(p);
    if (i >= 0) p.lane.q.splice(i, 1);
    p.el.remove(); gp.delete(p);
  }
  const slot = (l, i) => l.gf - (GR.gw / 2 + GR.lead + i * GR.step) / GR.L;
  let releases = 0;
  function through(p) {
    const l = p.lane;
    p.state = "out"; p.el.classList.add("done");
    if (l.echo) { const e = emit(l); e.f = l.gf; e.state = "echo"; e.el.classList.add("done"); }
  }
  function movePulses(dt) {
    const v = dt / CROSS;
    for (const p of [...gp]) {
      const l = p.lane;
      if (p.state === "in") {
        p.f += v;
        const s = slot(l, l.q.length);
        if (!p.pass && (!l.open || l.q.length) && p.f >= s) { p.f = s; p.state = "queued"; l.q.push(p); }
        else if (p.f >= l.gf) {
          if (l.open) { p.f = l.gf; through(p); }
          else { p.state = "queued"; p.pass = false; l.q.unshift(p); }   // the gate shut in its face
        }
      } else if (p.state === "queued") {
        const i = l.q.indexOf(p);
        p.f += (slot(l, i) - p.f) * Math.min(1, dt / 90);
        if (l.open && i === 0 && now >= l.releaseAt) { l.q.shift(); p.state = "in"; p.pass = true; l.releaseAt = now + 170; }
      } else if (p.state === "out") {
        p.f += v;
        if (p.f >= 1) { if (l.dispatch) releases = Math.min(3, releases + 1); kill(p); continue; }
      } else {
        p.f -= v * 1.15;
        if (p.f <= 0) { kill(p); continue; }
      }
      const x = l.dir > 0 ? GR.x0 + p.f * GR.L : GR.x1 - p.f * GR.L;
      p.el.setAttribute("transform", `translate(${x.toFixed(1)} ${l.y})`);
    }
  }
  function runLanes(power) {
    for (const l of LANES) {
      if (!power) l.openAt = Infinity;
      else if (l.openAt === Infinity) l.openAt = now + 160 + l.i * 150;   // power runs along the rail
      const open = power && now >= l.openAt;
      if (open !== l.open) {
        l.open = open;
        l.g.classList.toggle("open", open); l.label.classList.toggle("open", open);
        if (open) l.releaseAt = now + 120;
      }
      // closed gates blink, waiting for somebody
      l.lamp.style.opacity = open || RM ? 1 : Math.sin(now / 240 + l.i * 1.3) > 0 ? 1 : 0.25;
      if (RM) {                                             // no motion: a short queue when shut, nothing when open
        if (open) for (const p of [...gp]) { if (p.lane === l) kill(p); }
        else while (l.q.length < 3) emit(l, true);
      } else if (now >= l.nextAt && l.q.length < l.maxq) {
        emit(l);
        l.nextAt = now + l.every * (0.8 + Math.random() * 0.4) * (open ? 1 : 0.7);
      }
    }
  }

  // Trucks stop at the lamp and leave when a tender is accepted. No accepts, no trucks.
  const trucks = new Set(), queue = [];
  let newest = null, lastSpawn = -1e9, frameMs = 16, releasing = false;
  function makeTruck() {
    const img = document.createElement("img");
    img.src = "../assets/truck.webp"; img.alt = ""; img.draggable = false;
    img.style.width = GR.tw + "px";
    gTrucks.appendChild(img);
    const t = { el: img, x: -GR.tw - 40, parked: false, leaving: false, ahead: trucks.has(newest) ? newest : null };
    if (t.ahead) t.x = Math.min(t.x, t.ahead.x - GR.gapT);
    trucks.add(t); queue.push(t); newest = t; lastSpawn = now;
  }
  function moveTruck(t) {
    if (!t.leaving) {
      const slotX = GR.stopX - queue.indexOf(t) * GR.gapT;
      if (t.ahead && !trucks.has(t.ahead)) t.ahead = null;
      const target = t.ahead ? Math.min(slotX, t.ahead.x - GR.gapT) : slotX;
      const d = target - t.x;
      if (RM || Math.abs(d) < 0.6) t.x = target;
      else t.x += clamp(d * (1 - Math.exp(-frameMs / 260)), -frameMs, frameMs);
      t.parked = Math.abs(slotX - t.x) < 1;
    }
    const idle = t.parked && !RM ? Math.sin(now / 55 + t.x) * 0.35 : 0;
    t.el.style.transform = `translate3d(${t.x.toFixed(1)}px, ${(GR.roadY - GR.th + 2 + idle).toFixed(2)}px, 0)`;
  }
  async function release(t) {
    releasing = true;
    GR.lamp.classList.add("go");
    queue.shift(); t.leaving = true; t.parked = false;
    const from = t.x, t0 = now;
    until(() => now - t0 >= 500).then(() => { GR.lamp.classList.remove("go"); });
    await tween(1500, (e) => { t.x = lerp(from, GR.W + 60, e); }, easeIn);
    t.el.remove(); trucks.delete(t);
    releasing = false;
  }
  function traffic() {
    const stuck = !LANES[1].open;
    const pause = stuck ? 2400 : 3000;
    if (queue.length === 0 ? now - lastSpawn > 700 : queue.length < (stuck ? GR.maxTrucks : 2) && now - lastSpawn > pause) makeTruck();
    if (stuck) releases = 0;
    else if (releases > 0 && !releasing && queue.length && queue[0].parked) { releases--; release(queue[0]); }
  }
  let gridOn = null;
  function gridTick(dt, force) {
    if (!GR.ready) return;
    const r = grid.getBoundingClientRect();
    if (!force && (r.bottom < -200 || r.top > innerHeight + 200)) return;   // nothing to see: let it rest
    const power = on && endLive;
    if (power !== gridOn) { gridOn = power; gSvg.classList.toggle("on", power); }
    frameMs = dt;
    runLanes(power); movePulses(dt); traffic();
    for (const t of trucks) moveTruck(t);
    if (power && !RM) GR.flow.setAttribute("stroke-dashoffset", (-now * 0.05).toFixed(1));
  }

  // ---------- frame loop ----------
  function tick(dt) {
    now += dt;
    for (const job of [...jobs]) job();
    movePlug(dt);
    current(dt);
    gridTick(dt);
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
      on, plug: plug.state, lit: Math.round(lit), length: Math.round(L), live: steps.filter((s) => s.live).length,
      gates: LANES.filter((l) => l.open).length, waiting: LANES.reduce((n, l) => n + l.q.length, 0), trucks: queue.length,
    }),
  };

  // ---------- go ----------
  layout();
  plug.fx = G.sx - 190 * G.k; plug.fy = G.sy + 30 * G.k;
  for (const s of steps) setLive(s, false);
  updateTally();
  let raf = 0;
  const relayout = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(layout); };
  addEventListener("resize", relayout);
  addEventListener("load", layout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  if (window.ResizeObserver) new ResizeObserver(relayout).observe(page);
  requestAnimationFrame(frame);
})();
