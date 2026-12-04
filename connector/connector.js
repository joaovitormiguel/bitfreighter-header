// The connector. Four lanes run between the shipper and your TMS, and each has a gate that needs
// a human. At 2 AM nobody is there, so messages pile up at all four gates and the trucks wait.
// One Bitfreighter rail feeds every gate: plug it in and all four open; pull it and they close.
// Geometry is laid out in hero pixels on every resize; pulses keep their place as a lane fraction.
(() => {
  const $ = (s) => document.querySelector(s);
  const NS = "http://www.w3.org/2000/svg";
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const el = (tag, attrs = {}, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };

  // dir 1 runs shipper → TMS, -1 runs TMS → shipper. echo sends the answer back to the shipper.
  const LANES = [
    { name: "Quote", dir: 1, every: 1700, echo: true },
    { name: "Accept", dir: 1, every: 2900, echo: true, dispatch: true },
    { name: "Update", dir: -1, every: 2300 },
    { name: "Invoice", dir: -1, every: 3700 },
  ].map((l, i) => ({ ...l, i, q: [], open: false, openAt: Infinity, releaseAt: 0, nextAt: 400 + i * 420, y: 0, gx: 0, gf: 0, maxq: 5 }));
  const TRUCK_RATIO = 364 / 1232;
  const ARM = { w: 1229, px: 382, py: 835 }; // sprite width and where the fingers pinch, in sprite pixels
  const CROSS = 3800;                        // milliseconds for a pulse to cross a whole lane

  const hero = $("#hero"), svg = $("#circuit"), stat = $("#static"), pulsesEl = $("#pulses"), trucksEl = $("#trucks");
  const armEl = $("#arm"), h1 = hero.querySelector(".headline"), hPlug = $("#h-plug"), cBf = $("#c-bf");
  const tShip = $("#t-ship"), tYou = $("#t-you");
  LANES.forEach((l) => { l.label = document.querySelector(`.glabel[data-lane="${l.i}"]`); });

  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
  const easeOut = (k) => 1 - Math.pow(1 - k, 3);
  const easeIn = (k) => k * k;

  // ---------- virtual clock: every wait and tween runs off the frame loop ----------
  let now = 0;
  const jobs = new Set();
  const until = (test) => new Promise((res) => {
    const job = () => { if (test()) { jobs.delete(job); res(); } };
    jobs.add(job);
  });
  const wait = (ms) => { const end = now + ms; return until(() => now >= end); };
  const tween = (ms, fn, ease = easeInOut) => {
    const t0 = now;
    if (RM) ms = 0;
    return until(() => {
      const k = ms <= 0 ? 1 : Math.min(1, (now - t0) / ms);
      fn(ease(k), k);
      return k >= 1;
    });
  };

  // ---------- layout ----------
  const G = {};
  function layout() {
    const r = hero.getBoundingClientRect();
    const W = r.width, H = r.height;
    const k = clamp(W / 1440, 0.62, 1);
    const pad = clamp(W * 0.044, 20, 64);
    const tw = clamp(W * 0.19, 150, 270), th = tw * TRUCK_RATIO;
    const roadY = H - (W < 560 ? 70 : 96);
    const railY = roadY - th - 58;
    const laneB = railY - 132;
    let laneT = h1.offsetTop + h1.offsetHeight + 58;
    let gap = (laneB - laneT) / 3;
    if (gap > 80) { gap = 80; laneT = laneB - 3 * gap; }
    const x0 = pad + 2, x1 = W - pad - 2, L = x1 - x0;
    const fr = W < 720 ? [0.42, 0.56, 0.7, 0.84] : [0.38, 0.52, 0.66, 0.8];
    const gw = 58 * k, gh = 42 * k;
    const railX0 = pad + clamp(W * 0.17, 104, 250); // the socket's face
    const sw = 16 * k, sh = 36 * k, bw = 36 * k, bh = 24 * k;
    const lampY = roadY - th - 18;
    const armW = clamp(W * 0.3, 280, 430);
    Object.assign(G, {
      W, H, k, pad, tw, th, roadY, railY, x0, x1, L, gw, gh, railX0, sw, sh, bw, bh, lampY, armW,
      lead: 13 * k, step: 12.5 * k, out: 42 * k, tail: bw + 9 * k,
      stopX: x1 - 24 - tw, gapT: tw + 22,
    });
    G.maxTrucks = clamp(Math.floor((G.stopX + tw) / G.gapT), 1, 4);

    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    stat.textContent = "";
    el("line", { class: "road", x1: 0, x2: W, y1: roadY, y2: roadY }, stat);

    const tapXs = LANES.map((l, i) => x0 + L * fr[i] - l.dir * gw * 0.26);
    G.rail = el("line", { class: "rail", x1: railX0 + sw, x2: Math.max(...tapXs), y1: railY, y2: railY }, stat);
    G.flow = el("line", { class: "flow", x1: railX0 + sw, x2: Math.max(...tapXs), y1: railY, y2: railY }, stat);

    LANES.forEach((l, i) => {
      const d = l.dir;
      l.y = laneT + i * gap; l.gx = x0 + L * fr[i]; l.gf = d > 0 ? fr[i] : 1 - fr[i];
      l.maxq = clamp(Math.floor((l.gf * L - gw / 2 - G.lead - 18) / G.step), 2, 6);
      const g = el("g", { class: "lane" + (l.open ? " open" : "") }, stat);
      l.g = g;
      el("line", { class: "tap", x1: tapXs[i], x2: tapXs[i], y1: l.y + gh / 2, y2: railY }, g);
      el("circle", { class: "dot", cx: tapXs[i], cy: railY, r: 3 * k }, g);
      el("line", { class: "pre", x1: d > 0 ? x0 : x1, x2: l.gx - d * gw / 2, y1: l.y, y2: l.y }, g);
      el("line", { class: "post", x1: l.gx + d * gh / 2, x2: d > 0 ? x1 : x0, y1: l.y, y2: l.y }, g);
      el("path", { class: "gate", d: `M${l.gx - d * gw / 2} ${l.y - gh / 2} H${l.gx} A${gh / 2} ${gh / 2} 0 0 ${d > 0 ? 1 : 0} ${l.gx} ${l.y + gh / 2} H${l.gx - d * gw / 2} Z` }, g);
      l.lamp = el("circle", { class: "glamp", cx: l.gx - d * gw * 0.06, cy: l.y, r: 5 * k }, g);
      l.label.style.left = l.gx + "px";
      l.label.style.top = l.y - gh / 2 - 8 + "px";
    });

    // the two ends, and the line from your TMS down to the dispatch lamp by the road
    el("line", { class: "term", x1: x0, x2: x0, y1: laneT - 12, y2: laneB + 12 }, stat);
    el("line", { class: "term", x1, x2: x1, y1: laneT - 12, y2: laneB + 12 }, stat);
    el("line", { class: "trace", x1, x2: x1, y1: laneB + 12, y2: lampY - 7 * k }, stat);
    G.lamp = el("circle", { class: "lamp", cx: x1, cy: lampY, r: 6 * k }, stat);
    tShip.style.left = x0 - 2 + "px"; tYou.style.left = x1 + 2 + "px";
    tShip.style.top = tYou.style.top = laneT - 34 + "px";

    // cord, plug, then the socket on top so the prongs slide into it
    G.cord = el("path", { class: "cord" }, stat);
    G.plug = el("g", { class: "plug" }, stat);
    el("rect", { class: "prong", x: -1, y: -7.5 * k, width: 12 * k, height: 3.4 * k }, G.plug);
    el("rect", { class: "prong", x: -1, y: 4.1 * k, width: 12 * k, height: 3.4 * k }, G.plug);
    el("path", { class: "body", d: `M0 ${-bh / 2} H${-bw + 6 * k} L${-bw} ${-bh / 4} H${-G.tail} V${bh / 4} H${-bw} L${-bw + 6 * k} ${bh / 2} H0 Z` }, G.plug);
    G.socket = el("g", { class: "socket" }, stat);
    el("rect", { class: "body", x: railX0, y: railY - sh / 2, width: sw, height: sh, rx: 3 * k }, G.socket);
    el("line", { class: "slot", x1: railX0 + sw * 0.3, x2: railX0 + sw * 0.7, y1: railY - 5.8 * k, y2: railY - 5.8 * k }, G.socket);
    el("line", { class: "slot", x1: railX0 + sw * 0.3, x2: railX0 + sw * 0.7, y1: railY + 5.8 * k, y2: railY + 5.8 * k }, G.socket);
    G.spark = el("path", { class: "spark", d: "M-4 -22 L-8 -36 M-14 -12 L-28 -20 M-14 12 L-28 22 M-4 22 L-8 36", transform: `translate(${railX0 - 4} ${railY})` }, stat);

    armEl.style.width = armW + "px";
    armEl.style.transformOrigin = `${ARM.px * armW / ARM.w}px ${ARM.py * armW / ARM.w}px`;
    for (const t of trucks) t.el.style.width = tw + "px";
    hPlug.style.width = G.out + G.tail + sw + 44 + "px"; hPlug.style.height = "64px";
    hPlug.style.transform = `translate3d(${railX0 - G.out - G.tail - 22}px, ${railY - 32}px, 0)`;
  }

  // ---------- the plug ----------
  let on = false;                               // Bitfreighter is connected
  const plug = { pos: 0, busy: false };         // 0 = pulled out, 1 = all the way in
  const arm = { k: 0, busy: false };            // 0 = out of sight, 1 = holding the plug
  let cameoAt = RM ? Infinity : 3600;           // when the hand next comes to plug it in
  function tailPoint() {
    const u = 1 - plug.pos, a = (-7 * u * Math.PI) / 180;
    const bx = G.railX0 - G.out * u, by = G.railY + 5 * u;
    return [bx - G.tail * Math.cos(a), by - G.tail * Math.sin(a), bx, by, -7 * u];
  }
  function drawPlug() {
    const [tx, ty, bx, by, deg] = tailPoint();
    G.plug.setAttribute("transform", `translate(${bx} ${by}) rotate(${deg})`);
    G.cord.setAttribute("d", `M${tx} ${ty} C${tx - 70 * G.k} ${ty + 4} ${G.pad * 0.7} ${ty + 34 * G.k} ${-30} ${ty + 96 * G.k}`);
    const off = 1 - arm.k, w = G.armW, s = w / ARM.w;
    armEl.style.opacity = arm.k > 0.01 ? 1 : 0;
    armEl.style.transform = `translate3d(${tx - 2 - off * w * 0.8 - ARM.px * s}px, ${ty + 2 + off * w * 0.7 - ARM.py * s}px, 0) rotate(180deg)`;
  }
  function setChip(t, m, flash) {
    cBf.dataset.tone = on ? "on" : "wait";
    cBf.querySelector(".t").textContent = t;
    cBf.querySelector(".m").textContent = m;
    cBf.classList.add("on");
    if (flash) { cBf.classList.remove("flash"); void cBf.offsetWidth; cBf.classList.add("flash"); }
  }
  async function connect() {
    if (on || plug.busy) return;
    plug.busy = true;
    await tween(230, (e) => { plug.pos = e; }, easeIn);
    on = true; plug.busy = false; cameoAt = Infinity;
    svg.classList.add("on");
    LANES.forEach((l, i) => { l.openAt = now + 160 + i * 150; }); // power runs down the rail
    setChip("Connected", "0 users online. Still moving.", true);
    tween(520, (e) => { G.spark.style.opacity = 1 - e; }, easeOut);
    if (RM) for (const p of [...pulses]) kill(p);
  }
  async function disconnect() {
    if (!on || plug.busy) return;
    on = false; plug.busy = true; cameoAt = now + 9500;
    svg.classList.remove("on");
    LANES.forEach((l) => { l.openAt = Infinity; });
    shown = ""; setChip("Disconnected", "Waiting on a human", true);
    if (RM) LANES.forEach((l) => { for (let i = 0; i < 3; i++) emit(l, true); });
    await tween(300, (e) => { plug.pos = 1 - e; }, easeOut);
    plug.busy = false;
  }
  // Left unplugged, a hand comes out of the dark, pushes it back in and goes.
  async function cameo() {
    if (arm.busy || on) return;
    arm.busy = true;
    await tween(950, (e) => { arm.k = e; }, easeOut);
    await wait(140);
    if (!on) await connect();
    await wait(200);
    await tween(760, (e) => { arm.k = 1 - e; }, easeIn);
    arm.busy = false;
  }
  hPlug.addEventListener("click", () => { if (on) disconnect(); else connect(); });

  // ---------- pulses ----------
  // f is how far along its lane a pulse is: 0 at the end it starts from, 1 at the far end.
  const pulses = new Set();
  function emit(l, parked) {
    const g = el("g", { class: "pulse" }, pulsesEl);
    g.innerHTML = `<circle class="halo" r="${10 * G.k}"/><circle class="core" r="${4.4 * G.k}"/>`;
    const p = { lane: l, f: 0, state: "in", pass: false, el: g };
    if (parked) { p.state = "queued"; l.q.push(p); p.f = slot(l, l.q.length - 1); }
    pulses.add(p);
    return p;
  }
  function kill(p) {
    const i = p.lane.q.indexOf(p);
    if (i >= 0) p.lane.q.splice(i, 1);
    p.el.remove(); pulses.delete(p);
  }
  const slot = (l, i) => l.gf - (G.gw / 2 + G.lead + i * G.step) / G.L;
  let releases = 0;
  function through(p) {
    const l = p.lane;
    p.state = "out"; p.el.classList.add("done");
    if (l.echo) { const e = emit(l); e.f = l.gf; e.state = "echo"; e.el.classList.add("done"); }
  }
  function movePulses(dt) {
    const v = dt / CROSS;
    for (const p of [...pulses]) {
      const l = p.lane;
      if (p.state === "in") {
        p.f += v;
        const s = slot(l, l.q.length);
        if (!p.pass && (!l.open || l.q.length) && p.f >= s) { p.f = s; p.state = "queued"; l.q.push(p); }
        else if (p.f >= l.gf) {
          if (l.open) { p.f = l.gf; through(p); }
          else { p.state = "queued"; p.pass = false; l.q.unshift(p); } // the gate shut in its face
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
      const x = l.dir > 0 ? G.x0 + p.f * G.L : G.x1 - p.f * G.L;
      p.el.setAttribute("transform", `translate(${x} ${l.y})`);
    }
  }
  function runLanes() {
    for (const l of LANES) {
      const open = on && now >= l.openAt;
      if (open !== l.open) {
        l.open = open;
        l.g.classList.toggle("open", open); l.label.classList.toggle("open", open);
        if (open) l.releaseAt = now + 120;
      }
      // closed gates blink, waiting for somebody
      l.lamp.style.opacity = open || RM ? 1 : Math.sin(now / 240 + l.i * 1.3) > 0 ? 1 : 0.25;
      if (!RM && now >= l.nextAt && l.q.length < l.maxq) {
        emit(l);
        l.nextAt = now + l.every * (0.8 + Math.random() * 0.4) * (open ? 1 : 0.7);
      }
    }
  }

  // ---------- trucks ----------
  // They stop at the lamp and leave when a tender is accepted. No accepts, no trucks.
  const trucks = new Set(), queue = [];
  let newest = null, lastSpawn = -1e9, frameMs = 16, releasing = false;
  function makeTruck() {
    const img = document.createElement("img");
    img.className = "truck"; img.src = "assets/truck.webp"; img.alt = ""; img.draggable = false;
    img.style.width = G.tw + "px";
    trucksEl.appendChild(img);
    const t = { el: img, x: -G.tw - 40, parked: false, leaving: false, ahead: trucks.has(newest) ? newest : null };
    if (t.ahead) t.x = Math.min(t.x, t.ahead.x - G.gapT);
    trucks.add(t); queue.push(t); newest = t; lastSpawn = now;
  }
  function moveTruck(t) {
    if (!t.leaving) {
      const slotX = G.stopX - queue.indexOf(t) * G.gapT;
      if (t.ahead && !trucks.has(t.ahead)) t.ahead = null;
      const target = t.ahead ? Math.min(slotX, t.ahead.x - G.gapT) : slotX;
      const d = target - t.x;
      if (RM || Math.abs(d) < 0.6) t.x = target;
      else t.x += clamp(d * (1 - Math.exp(-frameMs / 260)), -frameMs, frameMs);
      t.parked = Math.abs(slotX - t.x) < 1;
    }
    const idle = t.parked && !RM ? Math.sin(now / 55 + t.x) * 0.35 : 0;
    t.el.style.transform = `translate3d(${t.x}px, ${G.roadY - G.th + 2 + idle}px, 0)`;
  }
  async function release(t) {
    releasing = true;
    G.lamp.classList.add("go");
    queue.shift(); t.leaving = true; t.parked = false;
    const from = t.x;
    wait(500).then(() => { G.lamp.classList.remove("go"); });
    await tween(1500, (e) => { t.x = lerp(from, G.W + 60, e); }, easeIn);
    t.el.remove(); trucks.delete(t);
    releasing = false;
  }
  function traffic() {
    const stuck = !LANES[1].open;
    const pause = stuck ? 2400 : 3000;
    if (queue.length === 0 ? now - lastSpawn > 700 : queue.length < (stuck ? G.maxTrucks : 2) && now - lastSpawn > pause) makeTruck();
    if (stuck) releases = 0;
    else if (releases > 0 && !releasing && queue.length && queue[0].parked) { releases--; release(queue[0]); }
  }

  // ---------- frame loop ----------
  const sClock = $("#s-clock"), sWaiting = $("#s-waiting");
  let shown = "";
  function tick(dt) {
    now += dt; frameMs = dt;
    for (const job of [...jobs]) job();
    if (!on && !arm.busy && !plug.busy && now >= cameoAt) cameo();
    runLanes(); movePulses(dt); traffic();
    for (const t of trucks) moveTruck(t);
    drawPlug();
    G.flow.setAttribute("stroke-dashoffset", -now * 0.05);

    const n = LANES.reduce((s, l) => s + l.q.length, 0) + (on ? 0 : queue.filter((t) => t.parked).length);
    if (!on) {
      const m = n ? `${n} waiting on a human` : "Waiting on a human";
      if (m !== shown) { shown = m; setChip("Disconnected", m, false); }
    }
    if (sWaiting.textContent !== String(n)) sWaiting.textContent = n;
    cBf.style.transform = `translate3d(${Math.round(G.pad)}px, ${Math.round(G.railY - 30 - cBf.offsetHeight)}px, 0)`;
    const mins = 120 + Math.floor(now / 2500);
    sClock.textContent = `${Math.floor(mins / 60) % 12 || 12}:${String(mins % 60).padStart(2, "0")} AM`;
  }
  let last = 0;
  function frame(ts) {
    const dt = Math.min(50, ts - (last || ts)); last = ts;
    tick(dt);
    requestAnimationFrame(frame);
  }
  // For checking the sequence without waiting: __connector.step(5000) runs five seconds at once.
  window.__connector = {
    async step(ms) { for (let t = 0; t < ms; t += 16) { tick(16); await null; await null; await null; } return `on=${on} waiting=${sWaiting.textContent} trucks=${queue.length}`; },
    connect, disconnect,
  };

  layout();
  setChip("Disconnected", "Waiting on a human", false);
  addEventListener("resize", layout);
  if (document.fonts) document.fonts.ready.then(layout);
  if (RM) connect();
  requestAnimationFrame(frame);
})();
