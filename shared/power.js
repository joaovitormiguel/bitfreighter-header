// Shared by the plug-in scenes (night road, office, conveyor).
// It owns the clock, the plug and socket in the bottom-left corner, the hand that plugs it back in,
// the Bitfreighter chip and the status line. Each scene passes BF.start() an object with:
//   layout(view)   place the scene; view = { W, H, s, tx, ty } maps the 1600 x 900 plate to the hero
//   tick(dt)       advance the scene by dt milliseconds
//   power(on)      the plug went in (true) or came out (false)
//   waiting()      how many things are stuck right now
window.BF = (() => {
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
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

  // Sprite geometry, in each sprite's own pixels.
  const PLUG = { w: 700, faceX: 598.5, faceY: 91.3, prong: 101, tailX: 372, tailY: 96 };
  const SOCKET = { w: 246.5, faceY: 50, prong: 47.5 };
  const ARM = { w: 1229, px: 382, py: 835 };

  let hero, scene, opts, h1;
  const E = {}, view = {}, P = {};
  let on = false;                          // Bitfreighter is connected
  const plug = { pos: 0, busy: false };    // 0 = pulled out, 1 = all the way in
  const arm = { k: 0, busy: false };       // 0 = out of sight, 1 = holding the plug
  let cameoAt = RM ? Infinity : 3800;      // when the hand next comes to plug it in
  let shown = "";

  const make = (tag, cls, parent, attrs = {}) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    Object.assign(e, attrs);
    (parent || hero).appendChild(e);
    return e;
  };

  let edges = () => {};
  function layout() {
    const r = hero.getBoundingClientRect();
    const W = r.width, H = r.height;
    // Tall heroes show the part that matters, with a strip of floor underneath for the plug.
    // Wide ones are covered by the plate, until covering would push the picture's subject under
    // the headline or off the top: from there the plate stops growing and its sides fade out.
    const narrow = W / H < 1.3;
    let s, tx, ty;
    if (narrow) {
      s = W / opts.minW; tx = W / 2 - opts.cx * s; ty = H - (opts.floor || 64) - 900 * s;
    } else {
      const c = opts.subject || { left: 0, top: 0 };          // where the subject starts on the plate
      const headR = h1.offsetLeft + h1.offsetWidth + 44;       // the headline block, in hero pixels
      const headB = h1.offsetTop + h1.offsetHeight + (c.block ? 110 : 14); // block: the counters and hint too
      const below = (H - headB) / (900 - c.top);               // the subject clears the headline from below
      const beside = Math.min((W - headR) / (1600 - c.left), (H - 24) / (900 - c.top + 40)); // or from the side
      s = Math.min(Math.max(W / 1600, H / 900), Math.max(below, beside));
      const w = 1600 * s;
      if (w >= W) tx = clamp(W / 2 - 800 * s, W - w, 0);
      else if (opts.align === "right") tx = W - w;
      else tx = Math.min(W - w, Math.max((W - w) / 2, beside > below ? headR - c.left * s : 0));
      ty = H - 900 * s + (opts.drop || 0) * s;
    }
    Object.assign(view, { W, H, s, narrow, tx, ty });
    edges(tx, tx + 1600 * s, W);
    E.stage.style.transform = `translate3d(${view.tx}px, ${view.ty}px, 0) scale(${s})`;
    view.under = Math.round(h1.offsetTop + h1.offsetHeight + 18);
    hero.style.setProperty("--under", view.under + "px");

    // the plug and socket, in hero pixels so they stay finger-sized on a phone
    const ws = clamp(W * 0.15, 150, 230);            // socket sprite width
    const sp = (SOCKET.prong * ws) / SOCKET.w / PLUG.prong; // plug scale that matches its prongs to the socket
    const pad = clamp(W * 0.044, 20, 64);
    Object.assign(P, {
      ws, sp, pad,
      fx: pad + PLUG.faceX * sp * 0.78,              // the socket's face
      fy: H - clamp(H * 0.14, 78, 108),
      out: ws * 0.34,
      armW: clamp(W * 0.3, 280, 430),
    });
    E.socket.style.width = ws + "px";
    E.socket.style.transform = `translate3d(${P.fx}px, ${P.fy - (SOCKET.faceY * ws) / SOCKET.w}px, 0)`;
    E.plug.style.width = PLUG.w * sp + "px";
    E.plug.style.transformOrigin = `${PLUG.faceX * sp}px ${PLUG.faceY * sp}px`;
    E.glow.style.transform = E.spark.style.transform = `translate3d(${P.fx}px, ${P.fy}px, 0)`;
    E.arm.style.width = P.armW + "px";
    E.arm.style.transformOrigin = `${(ARM.px * P.armW) / ARM.w}px ${(ARM.py * P.armW) / ARM.w}px`;
    const left = P.fx - P.out - PLUG.faceX * sp * 0.45;
    E.hot.style.width = P.fx + ws * 0.42 - left + "px"; E.hot.style.height = ws * 0.62 + "px";
    E.hot.style.transform = `translate3d(${left}px, ${P.fy - ws * 0.31}px, 0)`;
    scene.layout(view);
  }
  const toScreen = (x, y) => [view.tx + x * view.s, view.ty + y * view.s];

  function drawPlug() {
    const u = 1 - plug.pos, deg = -6 * u, a = (deg * Math.PI) / 180;
    const bx = P.fx - P.out * u, by = P.fy + 7 * u;
    E.plug.style.transform = `translate3d(${bx - PLUG.faceX * P.sp}px, ${by - PLUG.faceY * P.sp}px, 0) rotate(${deg}deg)`;
    // where the fingers hold it: the back of the plug body
    const dx = (PLUG.tailX - PLUG.faceX) * P.sp, dy = (PLUG.tailY - PLUG.faceY) * P.sp;
    const tx = bx + dx * Math.cos(a) - dy * Math.sin(a), ty = by + dx * Math.sin(a) + dy * Math.cos(a);
    const off = 1 - arm.k, w = P.armW, k = w / ARM.w;
    E.arm.style.opacity = arm.k > 0.01 ? 1 : 0;
    E.arm.style.transform = `translate3d(${tx - off * w * 0.8 - ARM.px * k}px, ${ty + 4 + off * w * 0.7 - ARM.py * k}px, 0) rotate(180deg)`;
  }
  function setChip(t, m, flash) {
    E.chip.dataset.tone = on ? "on" : "wait";
    E.chip.querySelector(".t").textContent = t;
    E.chip.querySelector(".m").textContent = m;
    E.chip.classList.add("on");
    if (flash) { E.chip.classList.remove("flash"); void E.chip.offsetWidth; E.chip.classList.add("flash"); }
  }
  async function connect() {
    if (on || plug.busy) return;
    plug.busy = true;
    await tween(230, (e) => { plug.pos = e; }, easeIn);
    on = true; plug.busy = false; cameoAt = Infinity;
    hero.classList.add("on");
    setChip("Connected", "0 users online. Still moving.", true);
    tween(520, (e) => { E.spark.style.opacity = 1 - e; }, easeOut);
    scene.power(true);
  }
  async function disconnect() {
    if (!on || plug.busy) return;
    on = false; plug.busy = true; cameoAt = now + 10000;
    hero.classList.remove("on");
    shown = ""; setChip("Disconnected", "Waiting on a human", true);
    scene.power(false);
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

  function tick(dt) {
    now += dt;
    for (const job of [...jobs]) job();
    if (!on && !arm.busy && !plug.busy && now >= cameoAt) cameo();
    scene.tick(dt);
    drawPlug();

    const n = scene.waiting();
    if (!on) {
      const m = n ? `${n} waiting on a human` : "Waiting on a human";
      if (m !== shown) { shown = m; setChip("Disconnected", m, false); }
    }
    if (E.waiting && E.waiting.textContent !== String(n)) E.waiting.textContent = n;
    // the chip sits beside the socket; on a phone there is no room there, so it goes under the hint
    const cw = E.chip.offsetWidth, ch = E.chip.offsetHeight;
    let cx = P.fx + P.ws * 0.5 + 14, cy = P.fy - ch / 2 - 4;
    if (cx + cw > view.W - 8) { cx = P.pad; cy = view.under + 46; }
    E.chip.style.transform = `translate3d(${Math.round(cx)}px, ${Math.round(cy)}px, 0)`;
    if (E.clock) {
      const mins = 120 + Math.floor(now / 2500);
      E.clock.textContent = `${Math.floor(mins / 60) % 12 || 12}:${String(mins % 60).padStart(2, "0")} AM`;
    }
  }
  let last = 0;
  function frame(ts) {
    const dt = Math.min(50, ts - (last || ts)); last = ts;
    tick(dt);
    requestAnimationFrame(frame);
  }

  // o: { scene, cx, minW, floor, drop }. cx and minW say which part of the plate a tall screen keeps.
  function start(o) {
    opts = o; scene = o.scene;
    hero = document.querySelector("#hero"); h1 = hero.querySelector(".headline");
    if (window.BFedges) edges = BFedges(hero);
    E.stage = document.querySelector("#stage");
    E.clock = document.querySelector("#s-clock"); E.waiting = document.querySelector("#s-waiting");
    E.glow = make("div", "pw-glow");
    E.plug = make("img", "pw-plug", null, { src: "../shared/art/plug.webp", alt: "", draggable: false });
    E.socket = make("img", "pw-socket", null, { src: "../shared/art/socket.webp", alt: "", draggable: false });
    E.spark = make("div", "pw-spark");
    E.spark.innerHTML = '<svg viewBox="-60 -60 120 120"><path d="M-8 -24 L-16 -46 M-22 -8 L-46 -16 M-22 12 L-44 24 M-8 26 L-16 48"/></svg>';
    E.arm = make("img", "pw-arm", null, { src: "../shared/art/arm.webp", alt: "", draggable: false });
    E.hot = make("button", "hot");
    E.hot.setAttribute("aria-label", "Unplug Bitfreighter, or plug it back in");
    E.chip = make("div", "chip");
    E.chip.id = "c-bf";
    E.chip.innerHTML = '<div class="l">Bitfreighter</div><div class="t"></div><div class="m"></div>';
    E.hot.addEventListener("click", () => { if (on) disconnect(); else connect(); });

    layout();
    setChip("Disconnected", "Waiting on a human", false);
    addEventListener("resize", layout);
    if (document.fonts) document.fonts.ready.then(layout);
    if (RM) connect();
    requestAnimationFrame(frame);
    // For checking without waiting: __bf.step(5000) runs five seconds at once.
    window.__bf = {
      async step(ms) { for (let t = 0; t < ms; t += 16) { tick(16); await null; await null; await null; } return `on=${on} waiting=${scene.waiting()}`; },
      connect, disconnect,
    };
  }

  // ---------- trucks on a straight road, shared by the scenes that have one ----------
  // Trucks drive left to right and stop with their nose at each stop in turn. canPass(i) says
  // whether stop i lets them through. They never overlap: each waits for room ahead.
  function road({ el, y, stops, width = 250, canPass, hold = 600, spawnEvery = 2600, max = 6 }) {
    const h = width * (364 / 1232), gap = width + 26;
    const trucks = [];
    let lastSpawn = -1e9, frameMs = 16;
    function spawn(x) {
      const img = document.createElement("img");
      img.className = "truck"; img.src = "../shared/art/truck.webp"; img.alt = ""; img.draggable = false;
      img.style.width = width + "px";
      el.appendChild(img);
      const t = { el: img, x: x === undefined ? -width - 30 : x, next: 0, since: 0, stopped: false };
      if (x !== undefined) { t.next = stops.findIndex((sx) => sx - width >= x - 1); if (t.next < 0) t.next = stops.length; }
      trucks.unshift(t); // index 0 is the newest, furthest left
      lastSpawn = now;
      return t;
    }
    function step(dt) {
      frameMs = dt;
      for (let i = trucks.length - 1; i >= 0; i--) {
        const t = trucks[i], ahead = trucks[i + 1];
        let target = t.next < stops.length ? stops[t.next] - width : 1600 + 80;
        if (ahead) target = Math.min(target, ahead.x - gap);
        const d = target - t.x;
        if (RM || Math.abs(d) < 0.7) t.x = target;
        else t.x += clamp(d * (1 - Math.exp(-frameMs / 240)), 0, frameMs * 0.36);
        const atStop = t.next < stops.length && Math.abs(stops[t.next] - width - t.x) < 1;
        if (atStop && !t.stopped) { t.stopped = true; t.since = now; }
        if (!atStop) t.stopped = false;
        if (atStop && canPass(t.next) && now - t.since >= hold) { t.next++; t.stopped = false; }
        const idle = t.stopped && !RM ? Math.sin(now / 55 + i * 2) * 0.35 : 0;
        t.el.style.transform = `translate3d(${t.x}px, ${y - h + idle}px, 0)`;
        if (t.x > 1600 + 60) { t.el.remove(); trucks.splice(i, 1); }
      }
      const first = trucks[0];
      if (trucks.length < max && now - lastSpawn > spawnEvery && (!first || first.x > gap - width - 30)) spawn();
    }
    const stuck = () => trucks.filter((t) => t.stopped && !canPass(t.next)).length;
    return { step, spawn, stuck, trucks };
  }

  return { start, road, wait, tween, until, lerp, clamp, easeInOut, easeOut, easeIn, RM, toScreen, now: () => now, isOn: () => on };
})();
