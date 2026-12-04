// The conveyor. One belt, three desks, nobody at them. Unplugged, the lamps are off, the belt is
// still and boxes pile up at each desk. Plugged in, the lamps come on, every box gets its three
// green dots and rides into the trailer; when the trailer is full it leaves and the next backs in.
(() => {
  const { wait, tween, lerp, clamp, easeOut, easeIn, RM } = BF;

  // Measured on the plate (1600 x 900).
  const DESKS = [428, 763, 1093];       // x of each lamp
  const BELT_Y = 568, BELT_END = 1318;  // top of the rollers, and where the belt stops
  const BOX = { w: 76, h: 76 * (190 / 260), gap: 82 };
  const TRAILER = { x: 1392, w: 1620, floor: 0.72, load: 9 };

  const under = document.querySelector("#under"), boxesEl = document.querySelector("#boxes"), trucksEl = document.querySelector("#trucks");
  const tags = [...document.querySelectorAll(".tag")];

  // somebody out in the yard, seen only while no trailer is in the doorway
  const fig = document.createElement("img");
  fig.className = "figure"; fig.src = "../shared/art/figure.webp"; fig.alt = "";
  Object.assign(fig.style, { width: "50px", left: "1486px", top: "452px" });
  under.appendChild(fig);

  const desks = DESKS.map((x) => {
    const dark = document.createElement("div");
    dark.className = "dark cone";
    Object.assign(dark.style, { left: x - 178 + "px", top: "214px", width: "356px", height: "400px" });
    under.appendChild(dark);
    return { x, dark, open: false };
  });
  function setDesk(d, i, open) {
    d.open = open;
    d.dark.classList.toggle("lit", open); tags[i].classList.toggle("open", open);
  }

  // ---------- the trailer ----------
  const th = TRAILER.w * (364 / 1232);
  const trailer = document.createElement("img");
  trailer.className = "truck"; trailer.src = "../shared/art/truck.webp"; trailer.alt = "";
  trailer.style.width = TRAILER.w + "px";
  trucksEl.appendChild(trailer);
  const tr = { x: TRAILER.x, here: true, loaded: 0, swaps: 0 };
  const drawTrailer = () => { trailer.style.transform = `translate3d(${tr.x}px, ${BELT_Y - th * TRAILER.floor}px, 0)`; };
  async function swap() {
    tr.here = false; tr.loaded = 0;
    await wait(250);
    await tween(1100, (e) => { tr.x = lerp(TRAILER.x, 1640, e); }, easeIn);
    if (!RM && tr.swaps++ % 3 === 0) {
      await tween(260, (e) => { fig.style.opacity = e; });
      await wait(800);
      await tween(260, (e) => { fig.style.opacity = 1 - e; });
    } else await wait(400);
    await tween(1000, (e) => { tr.x = lerp(1640, TRAILER.x, e); }, easeOut);
    tr.here = true;
  }

  // ---------- boxes on the belt ----------
  const boxes = []; // index 0 is the newest, furthest left
  let lastSpawn = -1e9;
  function spawn(x, next) {
    const d = document.createElement("div");
    d.className = "box";
    d.innerHTML = '<img src="assets/box.webp" alt="" draggable="false">';
    boxesEl.appendChild(d);
    const b = { el: d, x: x === undefined ? -BOX.w : x, next: next || 0, since: 0, stopped: false };
    boxes.unshift(b); lastSpawn = BF.now();
    return b;
  }
  function dot(b) {
    const i = document.createElement("i");
    i.style.left = 10 + b.el.querySelectorAll("i").length * 16 + "px";
    b.el.appendChild(i);
  }
  function step(dt) {
    const now = BF.now();
    for (let i = boxes.length - 1; i >= 0; i--) {
      const b = boxes[i], ahead = boxes[i + 1];
      // where it is heading: its next desk, then the end of the belt, then into the trailer
      let target = b.next < DESKS.length ? DESKS[b.next] : tr.here && tr.loaded < TRAILER.load ? TRAILER.x + 90 : BELT_END - BOX.w / 2 - 6;
      if (ahead) target = Math.min(target, ahead.x - BOX.gap);
      const d = target - b.x;
      b.x += RM ? d : clamp(d, 0, dt * 0.17);
      // a box waits at each desk until somebody (or something) deals with it
      const atDesk = b.next < DESKS.length && Math.abs(DESKS[b.next] - b.x) < 1;
      if (atDesk && !b.stopped) { b.stopped = true; b.since = now; }
      if (!atDesk) b.stopped = false;
      if (atDesk && desks[b.next].open && now - b.since >= 360) { dot(b); b.next++; b.stopped = false; }
      b.el.style.transform = `translate3d(${b.x - BOX.w / 2}px, ${BELT_Y - BOX.h + 2}px, 0)`;
      if (b.x >= TRAILER.x + 88) {
        b.el.remove(); boxes.splice(i, 1);
        if (++tr.loaded >= TRAILER.load) swap();
      }
    }
    // new boxes keep arriving until the belt is full
    const first = boxes[0];
    if (now - lastSpawn > 1250 && (!first || first.x > BOX.gap - BOX.w / 2)) spawn();
    drawTrailer();
  }
  // start with the belt already in use
  [1010, 700, 428, 250, 60].forEach((x) => spawn(x, DESKS.findIndex((d) => d >= x)));
  boxes.forEach((b) => { for (let i = 0; i < b.next; i++) dot(b); });

  let run = 0;
  BF.start({
    cx: 850, minW: 1500, floor: 70,
    subject: { left: 360, top: 195 }, align: "right",
    scene: {
      layout() {
        DESKS.forEach((x, i) => {
          const [sx, sy] = BF.toScreen(x, 222);
          tags[i].style.left = sx + "px"; tags[i].style.top = sy + "px";
        });
      },
      tick: step,
      async power(on) {
        const mine = ++run;
        if (!on) { desks.forEach((d, i) => setDesk(d, i, false)); return; }
        for (let i = 0; i < desks.length; i++) {
          if (mine !== run) return;
          setDesk(desks[i], i, true);
          await wait(230);
        }
      },
      waiting: () => (BF.isOn() ? 0 : boxes.filter((b) => b.x > -BOX.w / 2).length),
    },
  });
})();
