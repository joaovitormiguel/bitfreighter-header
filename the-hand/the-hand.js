// The hand. Left arm: the EDI connection (a plug it holds in a socket). Right arm: quoting
// (it hangs a price on every truck). A priced truck only leaves once its tender gets through,
// so pulling the plug stops the freight.
// Stage space is 900 units tall; its width follows the hero, so each arm stays on its own edge.
(() => {
  const $ = (s) => document.querySelector(s);
  const NS = "http://www.w3.org/2000/svg";
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Sprite measurements, in stage units.
  const PLUG = { faceX: 745.5, faceY: 409.5, prong: 47.5 };   // front face of the plug body inside arm-plug
  const SOCKET = { faceY: 50, w: 246.5 };                      // receiving face is the sprite's left edge
  const PINCH = { x: 160.4, y: 350.7 };                        // where the string leaves the fingers
  const TRUCK = { w: 420, h: 124, roof: 2, mid: 147 };         // mid = centre of the trailer
  const ROAD_Y = 800, STRING = 44, STRING_ON = 12, LOWER = 127;
  const CABLE = [[178, 47], [220, 58], [236, 99], [211, 141], [158, 167], [106, 202], [84, 246], [88, 269]];

  // Placeholder loads.
  const LOADS = [
    ["Denver", "Salt Lake City", 1840],
    ["Nashville", "Milwaukee", 1620],
    ["Dallas", "Houston", 740],
    ["Atlanta", "Tampa", 1180],
    ["Austin", "Brooklyn", 4350],
    ["San Jose", "Chicago", 5120],
  ];

  const hero = $("#hero"), stage = $("#stage");
  const armPlug = $("#arm-plug"), armPinch = $("#arm-pinch"), socket = $("#socket"), spark = $("#spark");
  const trucksEl = $("#trucks"), tagsEl = $("#tags"), pulses = $("#pulses"), cable = $("#cable");
  const cEdi = $("#c-edi"), cQuote = $("#c-quote"), pEdi = $("#p-edi");
  const hPlug = $("#h-plug"), hHand = $("#h-hand");

  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
  const easeOut = (k) => 1 - Math.pow(1 - k, 3);
  const easeIn = (k) => k * k;
  const usd = (n) => "$" + n.toLocaleString("en-US");

  // ---------- virtual clock ----------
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
  const G = { s: 1, W: 0, H: 0, VW: 1600, oy: 0, sx: 0, sy: 500, px: 0, py: 520, narrow: false };
  function fit() {
    const r = hero.getBoundingClientRect();
    G.W = r.width; G.H = r.height;
    G.s = Math.min(G.H / 900, G.W / 1000);
    G.VW = G.W / G.s;
    G.oy = (G.H / G.s - 900) * 0.5;
    G.sx = clamp(G.VW * 0.34 - 30, 300, 720);   // socket face
    G.px = G.VW - 300;                           // pinch point at rest
    G.narrow = G.W < 700;
    stage.style.width = G.VW + "px";
    stage.style.transform = `translate3d(0, ${G.oy * G.s}px, 0) scale(${G.s})`;
    socket.style.transform = `translate3d(${G.sx}px, ${G.sy - SOCKET.faceY}px, 0)`;
    spark.style.left = G.sx - 60 + "px"; spark.style.top = G.sy - 60 + "px";
  }
  const toScreen = (x, y) => [x * G.s, (y + G.oy) * G.s];
  function put(el, x, y, ax = 0, ay = 0) {
    const [sx, sy] = toScreen(x, y);
    const w = el.offsetWidth;
    const left = clamp(sx - w * ax, 8, Math.max(8, G.W - w - 8)); // never off the side of the hero
    el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(sy - el.offsetHeight * ay)}px, 0)`;
  }
  function hot(el, x, y, w, h) {
    const [sx, sy] = toScreen(x, y);
    el.style.width = w + "px"; el.style.height = h + "px";
    el.style.transform = `translate3d(${sx}px, ${sy}px, 0) scale(${G.s})`;
  }

  // ---------- chips and counters ----------
  function setChip(el, { t, m, off = false } = {}) {
    if (t !== undefined) el.querySelector(".t").textContent = t;
    if (m !== undefined) el.querySelector(".m").textContent = m;
    el.classList.toggle("off", off);
    el.classList.add("on");
    el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
  }
  const count = { priced: 0, accepted: 0 };
  function bump(key) { count[key]++; $("#s-" + key).textContent = count[key]; }

  function sparkle(tone) {
    spark.dataset.tone = tone;
    spark.classList.remove("go"); void spark.offsetWidth; spark.classList.add("go");
  }

  // ---------- pointer, in stage units ----------
  const ptr = { x: 0, y: 0, active: false, touch: false };
  hero.addEventListener("pointermove", (e) => {
    const r = hero.getBoundingClientRect();
    ptr.x = (e.clientX - r.left) / G.s; ptr.y = (e.clientY - r.top) / G.s - G.oy;
    ptr.active = e.pointerType !== "touch" && !RM;
    ptr.touch = e.pointerType === "touch";
  });
  hero.addEventListener("pointerdown", (e) => { ptr.touch = e.pointerType === "touch"; });
  hero.addEventListener("pointerleave", () => { ptr.active = false; });

  // ---------- left arm: the plug ----------
  // (fx, fy) is where the front face of the plug body is. Plugged means flush with the socket face.
  const plug = { state: "free", fx: 0, fy: 0, armed: false, lock: 0, autoAt: 4600, sway: 0 }; // starts unplugged, so the first truck has to wait
  async function plugIn() {
    if (plug.state !== "free") return;
    plug.state = "moving";
    const x0 = plug.fx, y0 = plug.fy;
    await tween(240, (e) => { plug.fx = lerp(x0, G.sx, e); plug.fy = lerp(y0, G.sy, e); }, easeIn);
    plug.state = "plugged";
    sparkle("quote");
    setChip(cEdi, { t: "Connected", m: "Tenders in, answers out" });
  }
  function pullOut() {
    if (plug.state !== "plugged") return;
    plug.state = "free"; plug.armed = false;
    plug.lock = now + 550;
    plug.autoAt = now + (ptr.touch ? 3500 : 7000);
    setChip(cEdi, { t: "Waiting on a human", m: "0 users online", off: true });
  }
  function movePlug() {
    if (plug.state === "plugged") { plug.fx = G.sx; plug.fy = G.sy; }
    if (plug.state === "free") {
      let tx = G.sx - 150, ty = G.sy + 16;
      if (ptr.active && now > plug.lock) {
        tx = clamp(ptr.x, G.sx - 400, G.sx - PLUG.prong - 8);
        ty = clamp(ptr.y, G.sy - 180, G.sy + 180);
      }
      plug.fx += (tx - plug.fx) * 0.14; plug.fy += (ty - plug.fy) * 0.14;
      const near = Math.hypot(ptr.x - G.sx, ptr.y - G.sy);
      if (!plug.armed && (!ptr.active || near > 190)) plug.armed = true;
      const close = Math.hypot(plug.fx - G.sx, plug.fy - G.sy) < 82;
      if (now > plug.lock && ((plug.armed && ptr.active && close) || now > plug.autoAt)) plugIn();
    }
    plug.sway = RM ? 0 : Math.sin(now / 1100) * 0.35;
    const rot = (plug.fy - G.sy) * 0.03 + plug.sway;
    armPlug.style.transform = `translate3d(${plug.fx - PLUG.faceX}px, ${plug.fy - PLUG.faceY}px, 0) rotate(${rot}deg)`;
  }
  hPlug.addEventListener("click", () => {
    if (plug.state === "plugged") pullOut();
    else if (plug.state === "free") { plug.lock = 0; plug.autoAt = 0; }
  });

  // ---------- pulses along the socket's cable ----------
  (function drawCable() {
    const p = CABLE; let d = `M${p[0][0]} ${p[0][1]}`;
    for (let i = 1; i < p.length - 1; i++) {
      const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2;
      d += ` Q${p[i][0]} ${p[i][1]} ${mx} ${my}`;
    }
    d += ` L${p[p.length - 1][0]} ${p[p.length - 1][1]}`;
    cable.setAttribute("d", d);
  })();
  function pulse(up, ms = 750) {
    const len = cable.getTotalLength();
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "pulse");
    g.innerHTML = '<circle class="halo" r="11"/><circle class="core" r="4.5"/>';
    pulses.appendChild(g);
    return tween(ms, (e) => {
      const p = cable.getPointAtLength(len * (up ? 1 - e : e));
      g.setAttribute("transform", `translate(${p.x} ${p.y})`);
      g.style.opacity = clamp((258 - p.y) / 90, 0, 1);
    }).then(() => g.remove());
  }

  // ---------- right arm: the price tag ----------
  const hand = { ox: 0, oy: 0, low: 0, busy: false, x: 0, y: 0, vx: 0 };
  function moveHand() {
    let tx = 0, ty = 0;
    if (ptr.active && !hand.busy) {
      tx = clamp((ptr.x - G.px) * 0.12, -36, 40);
      ty = clamp((ptr.y - G.py) * 0.1, -30, 28);
    }
    hand.ox += (tx - hand.ox) * 0.08; hand.oy += (ty - hand.oy) * 0.08;
    const bob = RM || hand.busy ? 0 : Math.sin(now / 900) * 3;
    const x = G.px + hand.ox, y = G.py + hand.oy + bob + hand.low * (LOWER - hand.oy - bob);
    hand.vx = x - hand.x; hand.x = x; hand.y = y;
    const rot = -hand.low * 5 + hand.ox * 0.05;
    armPinch.style.transform = `translate3d(${x - PINCH.x}px, ${y - PINCH.y}px, 0) rotate(${rot}deg)`;
  }

  const tags = new Set(); // every tag that exists, in the hand or on a truck
  function makeTag(load) {
    const el = document.createElement("div");
    el.className = "tagw";
    el.innerHTML = '<div class="str"></div><div class="tag"></div>';
    tagsEl.appendChild(el);
    const tag = { el, str: el.firstChild, body: el.lastChild, load, price: load[2], truck: null, ang: 0, grow: 0, slack: 0 };
    tag.body.textContent = usd(tag.price);
    tags.add(tag);
    tween(300, (e) => { tag.grow = e; }, easeOut);
    return tag;
  }
  function moveTag(tag) {
    let x, y, len, target;
    if (tag.truck) {
      // hanging from the trailer roof; trails behind when the truck moves
      x = tag.truck.x + TRUCK.mid; y = ROAD_Y - TRUCK.h + TRUCK.roof + 3;
      len = STRING_ON + tag.slack;
      y -= tag.slack;
      target = clamp(tag.truck.vx * 2.4, 0, 58);
    } else {
      x = hand.x; y = hand.y; len = STRING;
      target = clamp(-hand.vx * 3, -24, 24) + (RM ? 0 : Math.sin(now / 760) * 1.6);
    }
    tag.ang += (target - tag.ang) * 0.09;
    tag.str.style.height = len + "px";
    tag.body.style.top = len + "px";
    tag.el.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${tag.ang}deg) scale(${tag.grow})`;
  }

  // ---------- trucks ----------
  // Trucks queue on the road. Slot 0 is under the hand; the rest wait bumper to bumper behind it.
  const trucks = new Set(), queue = [];
  const GAP = TRUCK.w + 26;
  const stopX = () => G.px - TRUCK.mid;
  let newest = null, lastSpawn = 0, frameMs = 16;
  function makeTruck() {
    const el = document.createElement("img");
    el.className = "truck"; el.src = "assets/truck.webp"; el.alt = ""; el.draggable = false;
    trucksEl.appendChild(el);
    const t = { el, x: -TRUCK.w - 40, last: 0, vx: 0, parked: false, leaving: false, ahead: trucks.has(newest) ? newest : null };
    if (t.ahead) t.x = Math.min(t.x, t.ahead.x - GAP);
    t.last = t.x;
    trucks.add(t); queue.push(t); newest = t; lastSpawn = now;
    return t;
  }
  function moveTruck(t) {
    if (!t.leaving) {
      const slot = stopX() - queue.indexOf(t) * GAP;
      if (t.ahead && !trucks.has(t.ahead)) t.ahead = null;
      const target = t.ahead ? Math.min(slot, t.ahead.x - GAP) : slot;
      const d = target - t.x;
      if (RM || Math.abs(d) < 0.6) t.x = target;
      else t.x += clamp(d * (1 - Math.exp(-frameMs / 260)), -frameMs, frameMs);
      t.parked = Math.abs(slot - t.x) < 1;
    }
    t.vx = t.x - t.last; t.last = t.x;
    const idle = t.parked && !RM ? Math.sin(now / 55 + t.x) * 0.4 : 0;
    t.el.style.transform = `translate3d(${t.x}px, ${ROAD_Y - TRUCK.h + 2.6 + idle}px, 0)`;
  }
  // A new truck turns up when the road is clear. With the plug out they keep coming and pile up.
  function traffic() {
    if (!started) return;
    const stuck = plug.state !== "plugged";
    if (queue.length === 0 || (stuck && queue.length < 4 && now - lastSpawn > 2500)) makeTruck();
    const waiting = stuck ? queue.length : Math.max(0, queue.length - 1);
    if (waiting !== shownWaiting) {
      shownWaiting = waiting;
      $("#s-waiting").textContent = waiting;
      if (stuck) setChip(cEdi, { t: "Waiting on a human", m: waiting ? `${waiting} truck${waiting > 1 ? "s" : ""} in line · 0 users online` : "0 users online", off: true });
    }
  }

  // ---------- the loop: price it, tender it, send it ----------
  let n = 0, inHand = null, started = false, shownWaiting = 0;
  const rush = () => (queue.length > 1 && plug.state === "plugged" ? 0.55 : 1); // clear a backlog faster
  async function run() {
    await wait(500);
    inHand = makeTag(LOADS[n++ % LOADS.length]);
    started = true;
    for (;;) {
      await until(() => queue.length > 0 && queue[0].parked);
      const t = queue[0];
      let p = rush();

      // quoting: the hand comes down and hangs the price on it
      hand.busy = true;
      await wait(220 * p);
      await tween(520 * p, (e) => { hand.low = e; });
      const tag = inHand; inHand = null;
      tag.truck = t; tag.slack = STRING - STRING_ON; tag.ang = 0;
      tween(220, (e) => { tag.slack = (STRING - STRING_ON) * (1 - e); }, easeIn);
      bump("priced");
      setChip(cQuote, { t: `${usd(tag.price)} all-in`, m: `${tag.load[0]} → ${tag.load[1]} · 9 seconds` });
      await wait(180 * p);
      await tween(480 * p, (e) => { hand.low = 1 - e; });
      hand.busy = false;
      inHand = makeTag(LOADS[n++ % LOADS.length]);

      // EDI: the tender only gets through while the plug is in
      await until(() => plug.state === "plugged");
      p = rush();
      await pulse(true, 750 * p);
      sparkle("edi");
      bump("accepted");
      setChip(cEdi, { t: "Tender accepted · EDI 990", m: "1 second later" });
      pulse(false, 750 * p);
      await wait(380 * p);

      // and the truck goes; the next one in line pulls up behind it
      queue.shift();
      t.leaving = true; t.parked = false;
      const x0 = t.x;
      tween(1900 * (p < 1 ? 0.7 : 1), (e) => { t.x = lerp(x0, G.VW + 120, e); }, easeIn)
        .then(() => { t.el.remove(); tag.el.remove(); trucks.delete(t); tags.delete(tag); });
    }
  }
  hHand.addEventListener("click", () => {
    const tag = inHand;
    if (!tag || hand.busy) return;
    const next = Math.round((tag.load[2] * (0.93 + Math.random() * 0.14)) / 10) * 10;
    tag.price = next === tag.price ? next + 20 : next;
    tag.body.textContent = usd(tag.price);
    tag.body.classList.remove("flip"); void tag.body.offsetWidth; tag.body.classList.add("flip");
    setChip(cQuote, { t: `${usd(tag.price)} all-in`, m: `${tag.load[0]} → ${tag.load[1]} · priced again` });
  });

  // ---------- frame loop ----------
  function tick(dt) {
    now += dt;
    for (const job of [...jobs]) job();
    frameMs = dt;
    movePlug(); moveHand(); traffic();
    for (const t of trucks) moveTruck(t);
    for (const tag of tags) moveTag(tag);

    put(cEdi, G.sx + 96, G.sy - 76, 0.5, 1);
    const [qx, qy] = toScreen(G.sx + 96, G.sy - 76);
    pEdi.style.transform = `translate3d(${Math.round(qx)}px, ${Math.round(qy)}px, 0)`;
    pEdi.style.height = Math.round(24 * G.s) + "px";
    pEdi.classList.toggle("on", cEdi.classList.contains("on"));
    if (G.narrow) put(cQuote, G.VW - 40, ROAD_Y + 40, 1, 0);
    else put(cQuote, G.px - 110, G.py + 66, 1, 0.5);

    hot(hPlug, G.sx - 340, G.sy - 150, 590, 300);
    hot(hHand, G.px - 120, G.py - 250, 330, 360);
  }
  let last = 0;
  function frame(ts) {
    const dt = Math.min(50, ts - (last || ts)); last = ts;
    tick(dt);
    requestAnimationFrame(frame);
  }
  // For checking the sequence without waiting: __hand.step(5000) runs five seconds at once.
  window.__hand = {
    async step(ms) { for (let t = 0; t < ms; t += 16) { tick(16); await null; await null; await null; } return plug.state; },
    pull: pullOut,
  };

  fit();
  plug.fx = G.sx - 190; plug.fy = G.sy + 30;
  addEventListener("resize", fit);
  requestAnimationFrame(frame);
  run();
})();
