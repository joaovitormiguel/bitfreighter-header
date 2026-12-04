// The night road. Three booths on one road, each a step that needs somebody: quote the load,
// accept the tender, send the update. Unplugged, the booths are dark, the lights are red, the
// barriers are down and a truck waits at each. Plugged in, everything opens and the trucks roll.
(() => {
  const { wait, tween, easeOut, easeIn, RM } = BF;
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e);
    return e;
  };

  // Measured on the plate (1600 x 900): window rect, lamp x / red y / green y, where the label sits.
  const GATES = [
    { win: [236, 448, 120, 70], lamp: [434.5, 437, 462], tag: [312, 358] },
    { win: [740, 448, 123, 70], lamp: [920, 437, 462], tag: [800, 358] },
    { win: [1246, 448, 120, 70], lamp: [1422.5, 437, 463], tag: [1292, 358] },
  ];
  const fx = document.querySelector("#fx"), under = document.querySelector("#under");
  const tags = [...document.querySelectorAll(".tag")];

  // somebody is in the last booth, now and then
  const peek = document.createElement("div");
  peek.className = "peek";
  Object.assign(peek.style, { left: "1246px", top: "448px", width: "120px", height: "70px" });
  const fig = document.createElement("img");
  fig.className = "figure"; fig.src = "../shared/art/figure.webp"; fig.alt = "";
  Object.assign(fig.style, { width: "62px", left: "50px", opacity: 1, transform: RM ? "translateY(74px)" : "translateY(16px)" });
  peek.appendChild(fig); under.appendChild(peek);

  GATES.forEach((g, i) => {
    const [x, y, w, h] = g.win, [lx, ry, gy] = g.lamp;
    g.dark = document.createElement("div");
    g.dark.className = "dark";
    Object.assign(g.dark.style, { left: x + "px", top: y + "px", width: w + "px", height: h + "px" });
    under.appendChild(g.dark);
    g.g = el("g", { class: "gate" }, fx);
    el("circle", { class: "lamp-red-glow", cx: lx, cy: ry, r: 13 }, g.g);
    el("circle", { class: "lamp-red", cx: lx, cy: ry, r: 5.6 }, g.g);
    el("circle", { class: "lamp-cover", cx: lx, cy: gy, r: 6.8 }, g.g);
    el("circle", { class: "lamp-green-glow", cx: lx, cy: gy, r: 15 }, g.g);
    // the barrier: a post on the far side of the road and a boom that reaches across it
    g.px = lx + 24; g.py = 574;
    el("rect", { class: "post", x: g.px - 5, y: g.py - 18, width: 10, height: 26, rx: 2 }, g.g);
    g.boom = ["boom-ink", "boom-base", "boom-stripe"].map((c) => el("line", { class: c, x1: g.px, y1: g.py - 6 }, g.g));
    g.up = 0; g.open = false;
    drawBoom(g);
  });
  function drawBoom(g) {
    // lowered it points across the road toward the viewer; raised it stands on its post
    const a = (g.up * Math.PI) / 2;
    const x = g.px + Math.cos(a) * -36 + Math.sin(a) * 2, y = g.py - 6 + Math.cos(a) * 80 + Math.sin(a) * -84;
    for (const l of g.boom) { l.setAttribute("x2", x); l.setAttribute("y2", y); }
  }
  function setGate(g, i, open) {
    g.open = open;
    g.g.classList.toggle("open", open); g.dark.classList.toggle("lit", open); tags[i].classList.toggle("open", open);
    const from = g.up;
    tween(open ? 420 : 240, (e) => { g.up = from + ((open ? 1 : 0) - from) * e; drawBoom(g); }, open ? easeOut : easeIn);
  }

  const road = BF.road({
    el: document.querySelector("#trucks"), y: 648, width: 250,
    stops: GATES.map((g) => g.lamp[0] - 14),
    canPass: (i) => GATES[i].open && GATES[i].up > 0.85,
    hold: 520, spawnEvery: 2500, max: 5,
  });
  road.spawn(1158); road.spawn(656); road.spawn(170);

  let run = 0;
  BF.start({
    cx: 828, minW: 1330, floor: 70,
    subject: { left: 225, top: 335, block: true }, align: "right",
    scene: {
      layout() {
        GATES.forEach((g, i) => {
          const [x, y] = BF.toScreen(g.tag[0], g.tag[1]);
          tags[i].style.left = x + "px"; tags[i].style.top = y + "px";
        });
      },
      tick(dt) { road.step(dt); },
      async power(on) {
        const mine = ++run;
        if (!on) { GATES.forEach((g, i) => setGate(g, i, false)); fig.style.transform = "translateY(16px)"; return; }
        for (let i = 0; i < GATES.length; i++) {
          if (mine !== run) return;
          setGate(GATES[i], i, true);
          await wait(230);
        }
        if (RM) return;
        // the light catches somebody in the last booth; a moment later the chair is empty again
        await wait(1100);
        await tween(320, (e) => { fig.style.transform = `translateY(${16 + 58 * e}px)`; }, easeIn);
      },
      waiting: () => (BF.isOn() ? 0 : road.trucks.filter((t) => t.stopped).length + road.trucks.filter((t) => !t.stopped && t.x < 170).length),
    },
  });
})();
