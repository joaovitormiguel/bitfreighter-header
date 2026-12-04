// The drawbridges. A map seen from above: the shipper's warehouse on the left bank, your office on
// the right, and four roads between them, one per job. Each road crosses the river on its own
// drawbridge. Unplugged, every bridge is up and the trucks wait at the water. Plugged in, all four
// come down at once and the trucks cross. Quote and Tender trucks drive to your office; Update and
// Invoice trucks drive back to the shipper.
(() => {
  const { wait, tween, clamp, lerp, easeInOut, easeOut, RM } = BF;
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const $ = (s) => document.querySelector(s);

  // ---------- measured on the plate (1600 x 900) ----------
  // Road centre lines, left to right: from the warehouse, out to the straight, across, into the office.
  const START = [380, 468], END = [1246, 486];
  const ROADS = [
    { y: 340, gap: [780, 897], dir: 1,
      left: [[400, 446], [420, 432], [440, 412], [460, 388], [480, 366], [500, 350], [520, 343], [540, 340]],
      right: [[1080, 340], [1100, 346], [1120, 358], [1140, 377], [1160, 400], [1180, 424], [1200, 440], [1220, 454]] },
    { y: 455, gap: [771, 887], dir: 1,
      left: [[400, 466], [420, 468], [440, 467], [460, 464], [480, 460], [500, 457], [520, 455], [540, 455]],
      right: [[1080, 455], [1100, 456], [1120, 458], [1140, 462], [1160, 466], [1180, 471], [1200, 475], [1220, 480]] },
    { y: 570, gap: [762, 877], dir: -1,
      left: [[400, 486], [420, 504], [440, 522], [460, 539], [480, 553], [500, 563], [520, 568], [540, 570]],
      right: [[1080, 570], [1100, 566], [1120, 558], [1140, 546], [1160, 531], [1180, 512], [1200, 496], [1220, 490]] },
    { y: 686, gap: [759, 873], dir: -1,
      left: [[400, 510], [420, 546], [440, 580], [460, 615], [480, 646], [500, 669], [520, 682], [540, 686]],
      right: [[1080, 684], [1100, 676], [1120, 658], [1140, 630], [1160, 596], [1180, 561], [1200, 532], [1220, 506]] },
  ];
  const TRUCK = { len: 74, gap: 16, speed: 0.105 };   // units, units, units per ms
  const RIVER_X = 828;

  const fx = $("#fx"), gLine = $("#g-line"), gBridges = $("#g-bridges"), gTrucks = $("#g-trucks"), gPrints = $("#g-prints");
  const tags = [...document.querySelectorAll(".tag")];

  // ---------- paths: a dense polyline with arc length, so trucks can be placed by distance ----------
  function catmull(pts, steps = 8) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let k = 0; k < steps; k++) {
        const t = k / steps, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  function makePath(pts) {
    const p = catmull(pts), d = [0];
    for (let i = 1; i < p.length; i++) d.push(d[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const at = (s) => {
      s = clamp(s, 0, d[d.length - 1]);
      let lo = 0, hi = d.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (d[m] <= s) lo = m; else hi = m; }
      const k = (s - d[lo]) / (d[hi] - d[lo] || 1);
      return [lerp(p[lo][0], p[hi][0], k), lerp(p[lo][1], p[hi][1], k)];
    };
    // distance along the path where it first passes x (in its direction of travel)
    const sAtX = (x) => {
      const fwd = p[p.length - 1][0] > p[0][0];
      for (let i = 1; i < p.length; i++) if (fwd ? p[i][0] >= x : p[i][0] <= x) {
        const k = (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0] || 1);
        return lerp(d[i - 1], d[i], k);
      }
      return d[d.length - 1];
    };
    return { at, sAtX, length: d[d.length - 1] };
  }

  // ---------- the power line: up the middle of the river, touching every bridge ----------
  el("path", { class: "line", d: `M${RIVER_X} 900 C ${RIVER_X - 10} 800, ${RIVER_X + 8} 720, ${RIVER_X - 2} 640 S ${RIVER_X + 4} 420, ${RIVER_X} 300` }, gLine);
  const pulse = el("circle", { class: "pulse", cx: RIVER_X, cy: 900, r: 5 }, gLine);

  // ---------- bridges ----------
  ROADS.forEach((r, i) => {
    const pts = [START, ...r.left, ...r.right, END];
    r.path = makePath(r.dir > 0 ? pts : pts.reverse());
    const [lx, rx] = r.gap;
    r.mid = (lx + rx) / 2;
    // trucks stop with their nose a little short of the water on the near bank
    r.stopX = r.dir > 0 ? lx - 12 : rx + 12;
    r.sStop = r.path.sAtX(r.stopX);
    r.sExit = r.path.sAtX(r.dir > 0 ? rx + 4 : lx - 4) + TRUCK.len;
    r.up = 1;           // 1 = raised, 0 = down
    r.open = false;     // barrier up and light green
    r.trucks = [];      // index 0 is furthest along
    r.nextSpawn = 0;

    const g = el("g", { class: "bridge" }, gBridges);
    r.shadow = [el("polygon", { class: "leaf-shadow" }, g), el("polygon", { class: "leaf-shadow" }, g)];
    r.leaves = [0, 1].map(() => {
      const lg = el("g", {}, g);
      return { deck: el("polygon", { class: "deck" }, lg), line: el("line", { class: "deck-line" }, lg), tip: el("line", { class: "leaf-tip" }, lg) };
    });
    // barrier and light on the approach side
    const side = r.dir > 0 ? lx - 4 : rx + 4, top = r.y - 19, bottom = r.y + 19;
    r.boomPivot = [side, bottom + 4];
    r.boomInk = el("line", { class: "boom-ink" }, g);
    r.boom = el("line", { class: "boom" }, g);
    r.boomRed = el("line", { class: "boom-red" }, g);
    el("circle", { class: "post", cx: side, cy: bottom + 4, r: 5 }, g);
    r.glow = el("circle", { class: "lamp-glow", cx: side, cy: top - 10, r: 13 }, g);
    r.lamp = el("circle", { class: "lamp", cx: side, cy: top - 10, r: 6 }, g);
    drawBridge(r);
    setLight(r, false);
  });

  // A leaf is drawn from above: lowered it lies flat across half the gap; raised, its far end comes
  // up towards us, so it gets shorter and a little wider, and it throws a shadow on the water.
  function drawBridge(r) {
    const [lx, rx] = r.gap, half = (rx - lx) / 2 + 1, w = 17;
    const a = r.up * 1.18, L = half * Math.cos(a), grow = 1 + 0.62 * Math.sin(a);
    [[lx, 1], [rx, -1]].forEach(([hx, d], j) => {
      const tx = hx + d * L, tw = w * grow;
      r.leaves[j].deck.setAttribute("points", `${hx},${r.y - w} ${tx},${r.y - tw} ${tx},${r.y + tw} ${hx},${r.y + w}`);
      const ln = r.leaves[j].line;
      ln.setAttribute("x1", hx + d * 4); ln.setAttribute("x2", tx - d * 4);
      ln.setAttribute("y1", r.y); ln.setAttribute("y2", r.y);
      ln.style.opacity = 0.7 * (1 - r.up);
      // the leaf's end, striped like a barrier, faces us when it is up
      const tp = r.leaves[j].tip;
      tp.setAttribute("x1", tx); tp.setAttribute("x2", tx);
      tp.setAttribute("y1", r.y - tw + 3); tp.setAttribute("y2", r.y + tw - 3);
      tp.style.opacity = Math.min(1, r.up * 1.6);
      const sh = 26 * Math.sin(a);
      r.shadow[j].setAttribute("points", `${hx},${r.y + w} ${hx + d * (L + sh * 0.6)},${r.y + w + sh * 0.5} ${hx + d * (L + sh * 0.6)},${r.y + tw + sh} ${hx},${r.y + w + 2}`);
      r.shadow[j].style.opacity = 0.35 * Math.sin(a);
    });
    // the barrier: across the road when closed; lifted, it points up at us and looks short
    const [px, py] = r.boomPivot, reach = lerp(44, 7, r.boomK || 0);
    [r.boomInk, r.boom, r.boomRed].forEach((b) => { b.setAttribute("x1", px); b.setAttribute("y1", py); b.setAttribute("x2", px); b.setAttribute("y2", py - reach); });
  }
  function setLight(r, green) {
    const c = green ? "#3fd800" : "#e5462e";
    r.lamp.setAttribute("fill", c); r.glow.setAttribute("fill", c);
  }

  // ---------- trucks, drawn from above ----------
  function makeTruck() {
    const g = el("g", { class: "truck" }, gTrucks);
    el("path", { class: "beam", d: "M2 -9 L40 -20 L40 -2 Z M2 9 L40 20 L40 2 Z" }, g);
    el("rect", { class: "trailer", x: -74, y: -10, width: 58, height: 20, rx: 2 }, g);
    [-62, -50, -38, -26].forEach((x) => el("line", { class: "rib", x1: x, x2: x, y1: -8, y2: 8 }, g));
    el("rect", { class: "cab", x: -14, y: -9, width: 15, height: 18, rx: 3 }, g);
    el("rect", { class: "glass", x: -4, y: -7, width: 3.5, height: 14, rx: 1 }, g);
    return g;
  }
  function spawn(r, s = 0) {
    const t = { el: makeTruck(), s, stopped: false };
    r.trucks.push(t);
    place(r, t);
    return t;
  }
  function place(r, t) {
    const [x, y] = r.path.at(t.s), [bx, by] = r.path.at(t.s - 24);
    const ang = (Math.atan2(y - by, x - bx) * 180) / Math.PI;
    t.el.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${ang.toFixed(1)})`);
    // fade in leaving one building, fade out going into the other
    t.el.style.opacity = Math.min(1, t.s / 50, (r.path.length - t.s) / 40);
  }
  const onSpan = (r) => r.trucks.some((t) => t.s > r.sStop + 1 && t.s - TRUCK.len < r.sExit - TRUCK.len + 4);

  function stepRoad(r, dt) {
    const now = BF.now();
    for (let i = 0; i < r.trucks.length; i++) {
      const t = r.trucks[i], ahead = r.trucks[i - 1];
      let limit = r.path.length + 10;
      if (ahead) limit = Math.min(limit, ahead.s - TRUCK.len - TRUCK.gap);
      if (t.s <= r.sStop + 0.5 && !r.open) limit = Math.min(limit, r.sStop);
      const v = TRUCK.speed * dt;
      const next = Math.min(t.s + v, limit);
      t.stopped = next - t.s < v * 0.5;
      t.s = Math.max(t.s, next);
      place(r, t);
    }
    // gone into a building
    while (r.trucks.length && r.trucks[0].s >= r.path.length) r.trucks.shift().el.remove();
    // a new truck leaves the yard when there is room behind the last one (a short queue while unplugged)
    const last = r.trucks[r.trucks.length - 1];
    if (now >= r.nextSpawn && r.trucks.length < (BF.isOn() ? 5 : 3) && (!last || last.s > TRUCK.len + TRUCK.gap + 8)) {
      spawn(r);
      r.nextSpawn = now + 2100 + Math.random() * 1900;
    }
  }

  // Power: every bridge comes down together (with a beat between them); off, each goes up as soon as
  // nothing is on it.
  let run = 0;
  async function lower(r, i, mine) {
    await wait(i * 120);
    if (mine !== run) return;
    await tween(700, (e) => { if (mine === run) { r.up = 1 - e; drawBridge(r); } }, easeInOut);
    if (mine !== run) return;
    setLight(r, true); tags[i].classList.add("open");
    await tween(260, (e) => { if (mine === run) { r.boomK = e; drawBridge(r); } }, easeOut);
    if (mine === run) r.open = true;
  }
  async function raise(r, i, mine) {
    r.open = false; setLight(r, false); tags[i].classList.remove("open");
    await tween(220, (e) => { r.boomK = 1 - e; drawBridge(r); });
    while (onSpan(r) && mine === run) await wait(100);
    if (mine !== run) return;
    const from = r.up;
    await tween(650, (e) => { if (mine === run) { r.up = lerp(from, 1, e); drawBridge(r); } }, easeInOut);
  }

  // Bigfoot leaves the office a moment after the bridges come down.
  async function prints() {
    if (RM) return;
    await wait(1400);
    const steps = [];
    for (let k = 0; k < 9; k++) {
      const x = 1336 + k * 19, y = 586 + k * 20, side = k % 2 ? 1 : -1;
      const p = el("ellipse", { class: "print", cx: x + side * 6, cy: y, rx: 5, ry: 8.5, transform: `rotate(-40 ${x + side * 6} ${y})` }, gPrints);
      p.style.opacity = 0; steps.push(p);
      await wait(260);
      p.style.opacity = 0.9;
    }
    await wait(5000);
    await tween(1200, (e) => steps.forEach((p) => { p.style.opacity = 0.9 * (1 - e); }));
    steps.forEach((p) => p.remove());
  }

  // Start with trucks already waiting at every bridge.
  ROADS.forEach((r, i) => {
    const n = [2, 1, 3, 2][i];
    for (let k = 0; k < n; k++) spawn(r, r.sStop - k * (TRUCK.len + TRUCK.gap));
    r.trucks.sort((a, b) => b.s - a.s);
    r.nextSpawn = 1500 + i * 700;
  });

  let pulseT = 0;
  BF.start({
    cx: RIVER_X, minW: innerWidth < 600 ? 860 : 1000, floor: 66,
    subject: { left: 110, top: 215, block: true },
    scene: {
      layout() {
        ROADS.forEach((r, i) => {
          const [x, y] = BF.toScreen(r.mid, r.y - 34);
          tags[i].style.left = x + "px"; tags[i].style.top = y + "px";
        });
      },
      tick(dt) {
        ROADS.forEach((r) => stepRoad(r, dt));
        // a green pulse climbs the line while connected
        if (BF.isOn() && !RM) {
          pulseT = (pulseT + dt / 1600) % 1;
          pulse.setAttribute("cy", lerp(900, 300, pulseT));
          pulse.setAttribute("cx", RIVER_X + Math.sin(pulseT * 6) * 3);
          pulse.style.opacity = Math.sin(pulseT * Math.PI);
        } else pulse.style.opacity = 0;
      },
      power(on) {
        const mine = ++run;
        if (on) { ROADS.forEach((r, i) => lower(r, i, mine)); prints(); }
        else ROADS.forEach((r, i) => raise(r, i, mine));
      },
      waiting: () => (BF.isOn() ? 0 : ROADS.reduce((n, r) => n + r.trucks.filter((t) => t.s <= r.sStop + 1).length, 0)),
    },
  });
})();
