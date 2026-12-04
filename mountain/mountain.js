// The mountain. The shipper is on the left, your office on the right, and a mountain between them.
// With nobody on the summit every message stops there and waits on a human. When Bitfreighter is
// up there it prices rate requests and translates EDI both ways, and the trucks start moving.
// Everything is positioned in a 1600 x 900 stage space that matches the painted plate.
(() => {
  const $ = (s) => document.querySelector(s);
  const NS = "http://www.w3.org/2000/svg";
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SW = 1600, SH = 900;

  // Points measured on the plate.
  const SHIP = [350, 648], YOU = [1438, 648], SUMMIT = [800, 152];
  const LANE_Y = 834;                        // where the wheels sit on the road
  const TW = 236, TH = TW * 364 / 1232;      // truck sprite
  const CURB = 1215, DOCK = 255;             // truck's left edge: parked by the office, stopped at the shipper

  // Placeholder loads.
  const LOADS = [
    ["Denver", "Salt Lake City", 1840],
    ["Nashville", "Milwaukee", 1620],
    ["Dallas", "Houston", 740],
    ["Atlanta", "Tampa", 1180],
    ["Austin", "Brooklyn", 4350],
    ["San Jose", "Chicago", 5120],
  ];

  const hero = $("#hero"), stage = $("#stage"), fg = $("#fg");
  const wL = $("#w-left"), wR = $("#w-right");
  const packets = $("#packets"), rings = $("#rings"), beadsEl = $("#beads"), trucksEl = $("#trucks");
  const cShip = $("#c-ship"), cYou = $("#c-you"), cMid = $("#c-mid"), cInfo = $("#c-info");
  const pShip = $("#p-ship"), pYou = $("#p-you");
  const hShip = $("#h-ship"), hOffice = $("#h-office"), hPeak = $("#h-peak");
  const glow = $("#glow"), perch = document.querySelector(".perch"), h1 = hero.querySelector(".headline");

  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (v, lo, hi) => Math.min(Math.max(v, Math.min(lo, hi)), Math.max(lo, hi));
  const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
  const easeOut = (k) => 1 - Math.pow(1 - k, 3);
  const easeIn = (k) => k * k;
  const usd = (n) => "$" + n.toLocaleString("en-US");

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

  // ---------- view ----------
  const view = { s: 1, tx: 0, ty: 0, px: 0, py: 0, W: 0, H: 0 };
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const snow = { el: $("#snow"), ctx: null, flakes: [], dpr: 1 };
  const edges = BFedges(hero);
  function fit() {
    const r = hero.getBoundingClientRect();
    view.W = r.width; view.H = r.height;
    // Wide heroes are covered by the plate. Tall ones keep both buildings in view instead
    // and sit the plate at the bottom, under the headline.
    // On very wide screens covering would crop the summit, so the plate stops growing there
    // (summit to road is about 860 units) and its sides fade into the page.
    const s = Math.min(Math.max(view.W / SW, Math.min(view.H / SH, view.W / 1420)) * 1.05, view.H / 860);
    const m = 14;
    view.s = s;
    view.tx = SW * s < view.W + 2 * m
      ? (view.W - SW * s) / 2
      : clamp(view.W * 0.5 - 800 * s, view.W - SW * s + m, -m);
    edges(view.tx, view.tx + SW * s, view.W);
    view.ty = SH * s <= view.H + 2 * m
      ? view.H - SH * s * 0.985
      : clamp(view.H - 886 * s, view.H - SH * s + m, -m); // keep the road in view
    // the hint and the counters sit under the headline, so the road stays clear for the trucks
    hero.style.setProperty("--under", Math.round(h1.offsetTop + h1.offsetHeight + 18) + "px");
    snow.dpr = Math.min(2, window.devicePixelRatio || 1);
    snow.el.width = Math.round(view.W * snow.dpr);
    snow.el.height = Math.round(view.H * snow.dpr);
  }
  const toScreen = (x, y) => [view.tx + view.px + x * view.s, view.ty + view.py + y * view.s];
  function put(el, x, y, ax = 0, ay = 0) {
    const [sx, sy] = toScreen(x, y);
    const w = el.offsetWidth;
    const left = clamp(sx - w * ax, 8, Math.max(8, view.W - w - 8));
    el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(sy - el.offsetHeight * ay)}px, 0)`;
  }
  function pin(el, x, y0, y1) {
    const [sx, sy] = toScreen(x, y0);
    el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0)`;
    el.style.height = Math.max(0, Math.round((y1 - y0) * view.s)) + "px";
  }
  function hot(el, x, y, w, h) {
    const [sx, sy] = toScreen(x, y);
    el.style.width = w + "px"; el.style.height = h + "px";
    el.style.transform = `translate3d(${sx}px, ${sy}px, 0) scale(${view.s})`;
  }

  // ---------- chips ----------
  function setChip(el, { l, t, m, tone } = {}) {
    if (l !== undefined) el.querySelector(".l").textContent = l;
    if (t !== undefined) el.querySelector(".t").textContent = t;
    if (m !== undefined) el.querySelector(".m").textContent = m;
    if (tone !== undefined) el.dataset.tone = tone;
    el.classList.add("on");
    el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
  }
  const hide = (el) => el.classList.remove("on");
  const setMid = (tone, t, m) => setChip(cMid, { tone, t, m, l: tone === "quote" ? "Bitfreighter · LiveQuote" : "Bitfreighter · ShipperConnect" });
  const info = { x: 0, y: 0, ax: 0.5, ay: 1, until: 0 };
  function showInfo(x, y, text, ax = 0.5, ay = 1) {
    Object.assign(info, { x, y, ax, ay, until: now + 3800 });
    setChip(cInfo, text);
  }
  function pulse(tone) {
    glow.dataset.tone = tone === "quote" ? "quote" : "edi";
    glow.classList.remove("go"); void glow.offsetWidth; glow.classList.add("go");
  }

  // ---------- the night clock ----------
  const NIGHT = 150000; // one 10 PM to 6 AM shift, in milliseconds
  const minutes = () => (now / NIGHT) * 480; // minutes since 10 PM, keeps counting
  function clockText() {
    const mins = (22 * 60 + Math.floor(minutes() % 480)) % 1440;
    const h = Math.floor(mins / 60), m = mins % 60;
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  }
  const count = { priced: 0, accepted: 0 };
  function bump(key) { count[key]++; $("#s-" + key).textContent = count[key]; }

  // ---------- messages on the wires ----------
  // A wire fraction runs 0 (the building) to 1 (the summit) on both sides.
  const floaters = new Set();
  function pointOn(side, f) {
    const path = side === "L" ? wL : wR, len = path.getTotalLength();
    return path.getPointAtLength(len * (side === "L" ? f : 1 - f));
  }
  function packet(side, { from = 0, to = 1, tone = "white", label = "", ms = 1300 } = {}) {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "pkt " + tone);
    g.innerHTML = '<circle class="halo" r="11"/><circle class="core" r="4.5"/>';
    packets.appendChild(g);
    const f = { x: 0, y: 0, el: null };
    if (label) {
      f.el = document.createElement("div");
      f.el.className = "tag"; f.el.dataset.tone = tone; f.el.textContent = label;
      hero.appendChild(f.el);
    }
    floaters.add(f);
    return tween(ms, (e, k) => {
      const p = pointOn(side, lerp(from, to, e));
      f.x = p.x; f.y = p.y;
      g.setAttribute("transform", `translate(${p.x} ${p.y})`);
      const o = Math.min(1, k * 8, (1 - k) * 8 + 0.15);
      g.style.opacity = o; if (f.el) f.el.style.opacity = o;
    }).then(() => { g.remove(); if (f.el) f.el.remove(); floaters.delete(f); });
  }
  function ring(x, y) {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("class", "ring"); c.setAttribute("cx", x); c.setAttribute("cy", y);
    rings.appendChild(c);
    tween(900, (e) => { c.setAttribute("r", 6 + e * 46); c.style.opacity = 1 - e; }, easeOut).then(() => c.remove());
  }

  // ---------- the summit ----------
  // here = Bitfreighter is on the summit. When it is not, messages queue just below it as beads.
  let here = false, returnAt = 3400;
  const beads = { L: [], R: [] };
  const waiting = () => beads.L.length + beads.R.length;
  function reserve(side, tone) {
    const taken = beads[side].map((b) => b.slot);
    let slot = 0; while (taken.includes(slot)) slot++;
    const b = { side, tone, slot, to: 0.94 - slot * 0.055, since: minutes(), go: 0, el: null };
    beads[side].push(b);
    return b;
  }
  function showBead(b) {
    const p = pointOn(b.side, b.to);
    b.el = document.createElementNS(NS, "g");
    b.el.setAttribute("class", "bead " + b.tone);
    b.el.setAttribute("transform", `translate(${p.x} ${p.y})`);
    b.el.innerHTML = '<circle class="core" r="5.5"/>';
    beadsEl.appendChild(b.el);
  }
  function arrive() {
    if (here) return;
    here = true;
    perch.classList.add("up"); stage.classList.remove("away");
    const n = waiting();
    [...beads.L, ...beads.R].sort((a, b) => a.since - b.since).forEach((b, i) => { b.go = now + 500 + i * 330; });
    setChip(cMid, { tone: "quote", l: "Bitfreighter", t: "On it", m: n ? `Clearing ${n} waiting` : "Nothing waiting" });
    pulse("quote");
  }
  function leave() {
    if (!here) return;
    here = false; returnAt = now + 14000;
    perch.classList.remove("up"); stage.classList.add("away");
    [...beads.L, ...beads.R].forEach((b) => { b.go = 0; });
    idleOffice();
  }
  // Carry a message from its building up to the summit. Resolves once it is through.
  async function climb(side, { tone = "white", label = "", ms = 1300 } = {}) {
    let b = here ? null : reserve(side, tone);
    await packet(side, { to: b ? b.to : 1, tone, label, ms: ms * (b ? b.to : 1) });
    if (!b && !here) b = reserve(side, tone);
    if (b) {
      showBead(b);
      if (here && !b.go) b.go = now + 300;
      await until(() => here && b.go && now >= b.go);
      b.el.remove(); beads[b.side].splice(beads[b.side].indexOf(b), 1);
      await packet(side, { from: b.to, to: 1, tone, ms: 220 });
    }
    pulse(tone);
  }
  const idleOffice = () => setChip(cYou, { t: "No new loads", m: "Truck parked" });
  function waitText() {
    const all = [...beads.L, ...beads.R];
    const n = all.length;
    if (!n) return ["Nobody up here", "0 users online", ""];
    const age = Math.max(1, Math.round(minutes() - Math.min(...all.map((b) => b.since))));
    const old = age >= 60 ? `${Math.floor(age / 60)} h ${age % 60} min` : `${age} min`;
    return [`${n} waiting on a human`, `0 users online · oldest ${old}`, old];
  }

  // ---------- trucks ----------
  const trucks = new Set();
  let parked = null;
  function makeTruck() {
    const el = document.createElement("img");
    el.className = "truck"; el.src = "assets/truck.webp"; el.alt = ""; el.draggable = false;
    trucksEl.appendChild(el);
    const t = { el, x: SW + 120, idle: false };
    trucks.add(t);
    tween(2300, (e) => { t.x = lerp(SW + 120, CURB, e); }, easeOut).then(() => { t.idle = true; parked = t; });
  }
  function moveTruck(t) {
    const bob = t.idle && !RM ? Math.sin(now / 55) * 0.35 : 0;
    t.el.style.transform = `translate3d(${t.x}px, ${LANE_Y - TH * 0.978 + bob}px, 0) scaleX(-1)`;
  }
  // The truck goes and picks the load up; its status goes back over the mountain as EDI.
  async function dispatch() {
    await until(() => parked);
    const t = parked; parked = null; t.idle = false;
    wait(1200).then(makeTruck);
    await tween(3800, (e) => { t.x = lerp(CURB, DOCK, e); });
    t.idle = true;
    await wait(400);
    ring(t.x + TW / 2, LANE_Y - TH - 6);
    setChip(cYou, { m: "Picked up" });
    if (here) climb("R", { label: "Picked up", ms: 900 }).then(() => {
      setMid("edi", "Picked up → EDI 214", "Sent to the shipper");
      packet("L", { from: 1, to: 0, label: "EDI 214", tone: "edi", ms: 1100 });
    });
    await wait(900);
    t.idle = false;
    await tween(1700, (e) => { t.x = lerp(DOCK, -TW - 80, e); }, easeIn);
    t.el.remove(); trucks.delete(t);
  }

  // ---------- what crosses the mountain ----------
  let next = 0;
  async function quote(load, fast) {
    const [a, b, price] = load;
    await climb("L", { label: "Rate request", ms: fast ? 950 : 1500 });
    bump("priced");
    setMid("quote", `${usd(price)} all-in`, `${a} → ${b} · priced in 9 seconds`);
    await packet("L", { from: 1, to: 0, label: usd(price), tone: "quote", ms: fast ? 950 : 1300 });
  }
  async function runLoad() {
    const load = LOADS[next++ % LOADS.length];
    const id = 48213 + next - 1;
    setChip(cShip, { t: `${load[0]} → ${load[1]}`, m: "Rate request · " + clockText() });
    await quote(load, false);
    setChip(cShip, { m: "Awarded · tender sent" });
    await wait(350);
    await climb("L", { label: "EDI 204", tone: "edi", ms: 1300 });
    setMid("edi", "EDI 204 → new load", "Translated for your TMS");
    await packet("R", { from: 1, to: 0, label: "New load", ms: 1200 });
    setChip(cYou, { t: `Load #${id}`, m: `${load[0]} → ${load[1]}` });
    await wait(450);
    await climb("R", { label: "Accepted", ms: 1100 });
    bump("accepted");
    setMid("edi", "Accepted → EDI 990", "1 second later");
    await packet("L", { from: 1, to: 0, label: "EDI 990", tone: "edi", ms: 1200 });
    setChip(cShip, { m: "Accepted in 1 second" });
    setChip(cYou, { m: "Truck dispatched" });
    dispatch();
    await wait(2600);
  }
  async function night() {
    makeTruck();
    await wait(600);
    for (;;) await runLoad();
  }
  // While nobody is on the summit the shipper keeps asking, and the queue grows.
  let lastExtra = 0, extra = 0, shownWait = "";
  function backlog() {
    if (here) { shownWait = ""; return; }
    if (now - lastExtra > 2300 && beads.L.length < 5 && now > 900) {
      lastExtra = now;
      quote(LOADS[(next + beads.L.length + 1) % LOADS.length], true);
    }
    const [t, m, old] = waitText();
    if (t + m !== shownWait) {
      if (old && cShip.classList.contains("on")) cShip.querySelector(".m").textContent = `No reply yet · ${old}`;
      const grew = t !== cMid.querySelector(".t").textContent;
      shownWait = t + m;
      if (grew) setChip(cMid, { tone: "wait", l: "Without Bitfreighter", t, m });
      else cMid.querySelector(".m").textContent = m;
    }
  }

  // ---------- things to click ----------
  hPeak.addEventListener("click", () => { if (here) leave(); else arrive(); });
  hShip.addEventListener("click", () => {
    if (extra >= 3 || beads.L.length >= 6) return; // keep the wire readable
    extra++;
    quote(LOADS[(next + extra + 2) % LOADS.length], true).then(() => extra--);
  });
  hOffice.addEventListener("click", () => {
    showInfo(1392, 470, { l: "Your office · " + clockText(), t: "0 users online", m: here ? "Nothing to report" : `${waiting()} things need a human` });
  });
  hero.addEventListener("pointermove", (e) => {
    if (RM || e.pointerType === "touch") return;
    const r = hero.getBoundingClientRect();
    mouse.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.ty = ((e.clientY - r.top) / r.height) * 2 - 1;
  });
  hero.addEventListener("pointerleave", () => { mouse.tx = mouse.ty = 0; });

  // ---------- snow ----------
  function seedSnow() {
    snow.ctx = snow.el.getContext("2d");
    snow.flakes = Array.from({ length: RM ? 0 : 80 }, () => ({
      x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.5,
      v: 0.018 + Math.random() * 0.03, sway: Math.random() * 6.28, o: 0.2 + Math.random() * 0.5,
    }));
  }
  function drawSnow(dt) {
    const c = snow.ctx, w = snow.el.width, h = snow.el.height;
    c.clearRect(0, 0, w, h);
    c.fillStyle = "#eef3ea";
    for (const f of snow.flakes) {
      f.y += f.v * dt / 1000 * (0.6 + f.r * 0.5);
      f.sway += dt / 1400;
      if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
      const x = (f.x + Math.sin(f.sway) * 0.006 - mouse.x * 0.004 * f.r) * w;
      c.globalAlpha = f.o;
      c.beginPath(); c.arc(x, f.y * h, f.r * snow.dpr, 0, 6.2832); c.fill();
    }
  }

  // ---------- frame loop ----------
  const sClock = $("#s-clock"), sWaiting = $("#s-waiting");
  function tick(dt) {
    now += dt;
    for (const job of [...jobs]) job();
    if (!here && returnAt && now > returnAt) arrive();
    backlog();

    mouse.x += (mouse.tx - mouse.x) * 0.06; mouse.y += (mouse.ty - mouse.y) * 0.06;
    view.px = -mouse.x * 9; view.py = -mouse.y * 4;
    stage.style.transform = `translate3d(${view.tx + view.px}px, ${view.ty + view.py}px, 0) scale(${view.s})`;
    fg.style.transform = `translate3d(${view.tx - mouse.x * 30}px, ${view.ty - mouse.y * 10}px, 0) scale(${view.s})`;
    for (const t of trucks) moveTruck(t);

    put(cShip, 300, 528, 0.5, 1); pin(pShip, 300, 528, 556);
    pShip.classList.toggle("on", cShip.classList.contains("on"));
    put(cYou, 1392, 562, 0.5, 1); pin(pYou, 1392, 562, 590);
    pYou.classList.toggle("on", cYou.classList.contains("on"));
    if (view.W < 720) put(cMid, 800, 114, 0.5, 1); // on phones it sits above the summit
    else put(cMid, 842, 138, 0, 1);
    put(cInfo, info.x, info.y, info.ax, info.ay);
    if (info.until && now > info.until) { info.until = 0; hide(cInfo); }
    for (const f of floaters) if (f.el) { const [x, y] = toScreen(f.x, f.y); f.el.style.transform = `translate3d(${Math.round(x + 13)}px, ${Math.round(y - 25)}px, 0)`; }

    hot(hShip, 60, 545, 480, 215);
    hot(hOffice, 1290, 585, 200, 150);
    hot(hPeak, 760, 110, 80, 100);

    sClock.textContent = clockText();
    const w = waiting();
    if (sWaiting.textContent !== String(w)) sWaiting.textContent = w;
    if (!RM) drawSnow(dt);
  }
  let last = 0;
  function frame(ts) {
    const dt = Math.min(50, ts - (last || ts)); last = ts;
    tick(dt);
    requestAnimationFrame(frame);
  }
  // For checking the sequence without waiting: __mountain.step(5000) runs five seconds at once.
  window.__mountain = {
    async step(ms) { for (let t = 0; t < ms; t += 16) { tick(16); await null; await null; await null; } return `${clockText()} here=${here} waiting=${waiting()}`; },
    leave, arrive,
  };

  fit(); seedSnow(); stage.classList.add("away"); idleOffice();
  addEventListener("resize", fit);
  if (document.fonts) document.fonts.ready.then(fit);
  requestAnimationFrame(frame);
  night();
})();
