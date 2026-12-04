// Night yard. The office works the night shift on its own: rate requests come in from the
// shipper, get priced, the tender is accepted over EDI and the truck is dispatched.
// Everything is positioned in a 1600 x 900 stage space that matches the painted plate.
(() => {
  const $ = (s) => document.querySelector(s);
  const NS = "http://www.w3.org/2000/svg";
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SW = 1600, SH = 900;

  // Points measured on the plate.
  const DOCK = [393, 651];
  const OFFICE = [944, 587];
  const ROAD = [[1262, 499], [1395, 547], [1512, 593], [1600, 634], [1830, 742]];
  const TRUCK_W = 175, TRUCK_RATIO = 445 / 640;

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
  const wDock = $("#w-dock"), wTruck = $("#w-truck");
  const packets = $("#packets"), rings = $("#rings");
  const cDock = $("#c-dock"), cQuote = $("#c-quote"), cEdi = $("#c-edi"), cTruck = $("#c-truck"), cInfo = $("#c-info");
  const pair = $("#c-office"), pDock = $("#p-dock"), pOffice = $("#p-office");
  const hDock = $("#h-dock"), hOffice = $("#h-office"), hPrints = $("#h-prints"), hTruck = $("#h-truck");
  const glow = $("#glow"), truckEl = $("#truck");

  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (v, lo, hi) => Math.min(Math.max(v, Math.min(lo, hi)), Math.max(lo, hi));
  const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
  const easeIn = (k) => k * k;
  const usd = (n) => "$" + n.toLocaleString("en-US");

  // ---------- virtual clock: every wait and tween runs off the frame loop ----------
  let now = 0;
  const jobs = new Set();
  const wait = (ms) => new Promise((res) => {
    const end = now + ms;
    const job = () => { if (now >= end) { jobs.delete(job); res(); } };
    jobs.add(job);
  });
  const tween = (ms, fn, ease = easeInOut) => new Promise((res) => {
    const t0 = now;
    if (RM) ms = 0;
    const job = () => {
      const k = ms <= 0 ? 1 : Math.min(1, (now - t0) / ms);
      fn(ease(k), k);
      if (k >= 1) { jobs.delete(job); res(); }
    };
    jobs.add(job);
  });

  // ---------- view: cover the hero with the stage, keep the office in frame ----------
  const view = { s: 1, tx: 0, ty: 0, px: 0, py: 0, fx: 0, fy: 0, W: 0, H: 0 };
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const snow = { el: $("#snow"), ctx: null, flakes: [], dpr: 1 };

  const edges = BFedges(hero);
  function fit() {
    const r = hero.getBoundingClientRect();
    view.W = r.width; view.H = r.height;
    // Wide heroes are covered by the plate. Tall ones keep the whole yard in view instead
    // (dock to truck is about 1100 units) and sit the plate at the bottom, under the headline.
    // On very wide screens covering would crop the docks and the ridge, so the plate stops
    // growing there (750 of its 900 units stay in view) and its sides fade into the page.
    const s = Math.min(Math.max(view.W / SW, Math.min(view.H / SH, view.W / 1100)) * 1.05, view.H / 750);
    const m = 14;
    view.s = s;
    view.tx = SW * s < view.W + 2 * m
      ? (view.W - SW * s) / 2
      : clamp(view.W * 0.5 - (view.W < 900 ? 830 : 860) * s, view.W - SW * s + m, -m);
    edges(view.tx, view.tx + SW * s, view.W);
    view.ty = SH * s <= view.H + 2 * m
      ? view.H - SH * s * 0.97
      : clamp(view.H * 0.5 - 470 * s, view.H - SH * s + m, -m);
    snow.dpr = Math.min(2, window.devicePixelRatio || 1);
    snow.el.width = Math.round(view.W * snow.dpr);
    snow.el.height = Math.round(view.H * snow.dpr);
  }
  const toScreen = (x, y) => [view.tx + view.px + x * view.s, view.ty + view.py + y * view.s];

  // Place an HTML element at a stage point, anchored by a fraction of its own size.
  function put(el, x, y, ax = 0, ay = 0) {
    const [sx, sy] = toScreen(x, y);
    const w = el.offsetWidth;
    const left = clamp(sx - w * ax, 8, Math.max(8, view.W - w - 8)); // never off the side of the hero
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
  function setChip(el, { l, t, m } = {}) {
    if (l !== undefined) el.querySelector(".l").textContent = l;
    if (t !== undefined) el.querySelector(".t").textContent = t;
    if (m !== undefined) el.querySelector(".m").textContent = m;
    el.classList.add("on");
    el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
  }
  const hide = (el) => el.classList.remove("on");

  const info = { x: 0, y: 0, ax: 0, ay: 0.5, until: 0 };
  function showInfo(x, y, text, ax = 0, ay = 0.5) {
    Object.assign(info, { x, y, ax, ay, until: now + 3800 });
    setChip(cInfo, text);
  }

  function pulse(tone) {
    glow.dataset.tone = tone;
    glow.classList.remove("go"); void glow.offsetWidth; glow.classList.add("go");
  }

  // ---------- messages travelling along the wires ----------
  const floaters = new Set();
  function packet(path, { reverse = false, tone = "white", label = "", ms = 1300 } = {}) {
    const len = path.getTotalLength();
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
      const p = path.getPointAtLength(len * (reverse ? 1 - e : e));
      f.x = p.x; f.y = p.y;
      g.setAttribute("transform", `translate(${p.x} ${p.y})`);
      const o = Math.min(1, k * 8, (1 - k) * 8 + 0.15);
      g.style.opacity = o; if (f.el) f.el.style.opacity = o;
    }).then(() => { g.remove(); if (f.el) f.el.remove(); floaters.delete(f); });
  }
  function tempPath(x0, y0, x1, y1, lift = 90) {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", `M${x0} ${y0} Q ${(x0 + x1) / 2} ${Math.min(y0, y1) - lift} ${x1} ${y1}`);
    return p;
  }
  function ring(x, y) {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("class", "ring"); c.setAttribute("cx", x); c.setAttribute("cy", y);
    rings.appendChild(c);
    tween(900, (e) => { c.setAttribute("r", 6 + e * 46); c.style.opacity = 1 - e; }, (k) => 1 - (1 - k) * (1 - k)).then(() => c.remove());
  }

  // ---------- truck ----------
  const roadLen = [0];
  for (let i = 1; i < ROAD.length; i++) roadLen.push(roadLen[i - 1] + Math.hypot(ROAD[i][0] - ROAD[i - 1][0], ROAD[i][1] - ROAD[i - 1][1]));
  const truck = { k: 0, x: 0, y: 0, sc: 1, top: 0, driving: false, pinged: false, id: 0 };
  function setTruck(k) {
    truck.k = k;
    const d = k * roadLen[roadLen.length - 1];
    let i = 1; while (i < ROAD.length - 1 && roadLen[i] < d) i++;
    const u = (d - roadLen[i - 1]) / (roadLen[i] - roadLen[i - 1]);
    truck.x = lerp(ROAD[i - 1][0], ROAD[i][0], u);
    truck.y = lerp(ROAD[i - 1][1], ROAD[i][1], u);
    truck.sc = 0.85 + ((truck.y - ROAD[0][1]) / (ROAD[ROAD.length - 1][1] - ROAD[0][1])) * 0.8;
    const w = TRUCK_W * truck.sc, h = w * TRUCK_RATIO;
    const idle = truck.driving || RM ? 0 : Math.sin(now / 55) * 0.35;
    truck.top = truck.y - h * 0.62;
    truckEl.style.transform = `translate3d(${truck.x - w / 2}px, ${truck.top + idle}px, 0) scale(${truck.sc})`;
  }

  async function sendTracking() {
    if (truck.pinged) return;
    truck.pinged = true;
    ring(truck.x, truck.y - 20);
    setChip(cTruck, { m: "EDI 214 · In transit" });
    const p = tempPath(truck.x, truck.y - 20, OFFICE[0], OFFICE[1], 110);
    await packet(p, { label: "EDI 214", tone: "edi", ms: 1000 });
    pulse("edi");
  }

  // ---------- the night ----------
  const NIGHT = 150000; // one 10 PM to 6 AM shift, in milliseconds
  const count = { priced: 0, accepted: 0 };
  const sClock = $("#s-clock"), sPriced = $("#s-priced"), sAccepted = $("#s-accepted");
  let shift = 0;
  function clockText() {
    const mins = (22 * 60 + Math.floor(((now % NIGHT) / NIGHT) * 480)) % 1440;
    const h = Math.floor(mins / 60), m = mins % 60;
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  }
  function bump(key) {
    count[key]++;
    sPriced.textContent = count.priced; sAccepted.textContent = count.accepted;
  }

  let next = 0;
  async function quote(load, fast) {
    const [a, b, price] = load;
    await packet(wDock, { label: "Rate request", ms: fast ? 950 : 1500 });
    pulse("quote");
    await wait(fast ? 200 : 450);
    bump("priced");
    setChip(cQuote, { t: `${usd(price)} all-in`, m: `${a} → ${b} · 9 seconds` });
    await packet(wDock, { reverse: true, label: usd(price), tone: "quote", ms: fast ? 950 : 1300 });
  }

  async function runLoad() {
    const load = LOADS[next++ % LOADS.length];
    truck.id = 48213 + next - 1;
    setChip(cDock, { t: `${load[0]} → ${load[1]}`, m: "Rate request · " + clockText() });
    await quote(load, false);
    setChip(cDock, { m: "Awarded · tender sent" });
    await wait(350);
    await packet(wDock, { label: "EDI 204", tone: "edi", ms: 1300 });
    pulse("edi");
    await wait(350);
    bump("accepted");
    setChip(cEdi, { t: "Tender accepted · EDI 990", m: "1 second later" });
    packet(wDock, { reverse: true, label: "EDI 990", tone: "edi", ms: 1200 });
    await packet(wTruck, { label: "Dispatch", ms: 1000 });
    setChip(cTruck, { t: `Load #${truck.id}`, m: "Dispatched" });
    await wait(500);
    truck.driving = true; truck.pinged = false;
    await tween(4200, (e, k) => {
      setTruck(e);
      if (k > 0.42) sendTracking();
      if (k > 0.8) hide(cTruck);
    }, easeIn);
    truck.driving = false;
    hide(cTruck);
    await wait(700);
    // the next truck pulls up
    setTruck(0);
    truckEl.style.opacity = 0;
    await tween(700, (e) => { truckEl.style.opacity = e; });
    await wait(900);
  }

  async function night() {
    await wait(700);
    for (;;) {
      const s = Math.floor(now / NIGHT);
      if (s !== shift) {
        shift = s;
        showInfo(1012, 560, { l: "6:00 AM", t: `${count.priced} priced · ${count.accepted} accepted`, m: "Nothing to report" });
        await wait(4200);
        count.priced = count.accepted = 0;
        sPriced.textContent = sAccepted.textContent = 0;
      }
      await runLoad();
    }
  }

  // ---------- things to click ----------
  let extra = 0;
  hDock.addEventListener("click", () => {
    if (extra >= 3) return; // keep the wire readable
    extra++;
    quote(LOADS[(next + extra + 2) % LOADS.length], true).then(() => extra--);
  });
  hOffice.addEventListener("click", () => {
    showInfo(1012, 560, { l: "Office · " + clockText(), t: "0 users online", m: "Nothing to report" });
  });
  hPrints.addEventListener("click", () => {
    showInfo(1012, 455, { l: "Yard cam 2", t: "Motion detected · " + clockText(), m: "Nothing on tape" });
  });
  hTruck.addEventListener("click", () => {
    if (truck.driving) { sendTracking(); return; }
    showInfo(truck.x, truck.top - 14, { l: "Carrier", t: "Waiting on a load", m: "Engine running" }, 0.5, 1);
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
  let last = 0;
  function frame(ts) {
    const dt = Math.min(50, ts - (last || ts)); last = ts;
    tick(dt);
    requestAnimationFrame(frame);
  }
  function tick(dt) {
    now += dt;
    for (const job of [...jobs]) job();

    mouse.x += (mouse.tx - mouse.x) * 0.06; mouse.y += (mouse.ty - mouse.y) * 0.06;
    view.px = -mouse.x * 9; view.py = -mouse.y * 5;
    view.fx = -mouse.x * 30; view.fy = -mouse.y * 12;
    stage.style.transform = `translate3d(${view.tx + view.px}px, ${view.ty + view.py}px, 0) scale(${view.s})`;
    fg.style.transform = `translate3d(${view.tx + view.fx}px, ${view.ty + view.fy}px, 0) scale(${view.s})`;
    if (!truck.driving) setTruck(truck.k);

    put(cDock, DOCK[0], DOCK[1] - 74, 0.5, 1); pin(pDock, DOCK[0], DOCK[1] - 74, DOCK[1] - 11);
    pDock.classList.toggle("on", cDock.classList.contains("on"));
    put(pair, OFFICE[0], 385, 0.5, 1); pin(pOffice, OFFICE[0], 385, OFFICE[1] - 11);
    pOffice.classList.toggle("on", cQuote.classList.contains("on"));
    put(cTruck, truck.x, truck.top - 12, 0.5, 1);
    put(cInfo, info.x, info.y, info.ax, info.ay);
    if (info.until && now > info.until) { info.until = 0; hide(cInfo); }
    for (const f of floaters) if (f.el) { const [x, y] = toScreen(f.x, f.y); f.el.style.transform = `translate3d(${Math.round(x + 13)}px, ${Math.round(y - 25)}px, 0)`; }

    hot(hDock, 215, 540, 370, 240);
    hot(hOffice, 742, 505, 430, 160);
    hot(hPrints, 742, 395, 430, 110);
    const tw = TRUCK_W * truck.sc;
    hot(hTruck, truck.x - tw / 2, truck.top, tw, tw * TRUCK_RATIO);

    sClock.textContent = clockText();
    if (!RM) drawSnow(dt);
  }
  // For checking the sequence without waiting: __yard.step(5000) runs five seconds at once.
  window.__yard = {
    async step(ms) { for (let t = 0; t < ms; t += 16) { tick(16); await null; await null; await null; } return clockText(); },
  };

  fit(); seedSnow(); setTruck(0);
  addEventListener("resize", fit);
  requestAnimationFrame(frame);
  night();
})();
