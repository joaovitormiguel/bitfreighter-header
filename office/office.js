// The office. A freight office cut open like a dollhouse: four rooms, four jobs, nobody in.
// Unplugged, every room is dark, the phones ring and trucks line up outside. Plugged in, the rooms
// light up one by one, the work gets done with nobody at the desks, and the trucks leave.
(() => {
  const { wait, tween, easeIn, RM } = BF;
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e);
    return e;
  };

  // Measured on the plate (1600 x 900): room interior, phone, monitor, where the label sits.
  const ROOMS = [
    { box: [523, 247, 273, 199], phone: [650, 372], screen: [604, 352], tag: [578, 276] },
    { box: [814, 247, 272, 199], phone: [990, 370], screen: [832, 344], tag: [869, 276] },
    { box: [523, 462, 273, 191], phone: [655, 573], screen: [608, 552], tag: [578, 490] },
    { box: [814, 462, 272, 191], phone: [952, 571], screen: [1000, 552], tag: [869, 490] },
  ];
  const fx = document.querySelector("#fx"), under = document.querySelector("#under");
  const tags = [...document.querySelectorAll(".tag")];

  // somebody is standing in the last room when its light comes on
  const peek = document.createElement("div");
  peek.className = "peek";
  const [bx, by, bw, bh] = ROOMS[3].box;
  Object.assign(peek.style, { left: bx + "px", top: by + "px", width: bw + "px", height: bh + "px" });
  const fig = document.createElement("img");
  fig.className = "figure"; fig.src = "../shared/art/figure.webp"; fig.alt = "";
  Object.assign(fig.style, { width: "84px", left: "176px", top: "36px", opacity: 1, transform: RM ? "translateX(130px)" : "none" });
  peek.appendChild(fig); under.appendChild(peek);

  ROOMS.forEach((r) => {
    const [x, y, w, h] = r.box;
    r.dark = document.createElement("div");
    r.dark.className = "dark";
    Object.assign(r.dark.style, { left: x + "px", top: y + "px", width: w + "px", height: h + "px" });
    under.appendChild(r.dark);
    // a ringing phone: three little strokes that blink while nobody answers
    r.ring = el("g", { class: "ring", transform: `translate(${r.phone[0]} ${r.phone[1]})` }, fx);
    el("path", { d: "M-13 -4 L-21 -12 M0 -9 L0 -21 M13 -4 L21 -12" }, r.ring);
    r.open = false; r.nextTick = 0;
  });
  const allOpen = () => ROOMS.every((r) => r.open);
  function setRoom(r, i, open) {
    r.open = open;
    r.dark.classList.toggle("lit", open); tags[i].classList.toggle("open", open);
  }
  // work getting done: a tick floats up from a screen
  function tick(r) {
    const t = el("path", { class: "tick", d: "M-7 0 L-2 5 L8 -6" }, fx);
    tween(1000, (e, k) => {
      t.setAttribute("transform", `translate(${r.screen[0]} ${r.screen[1] - 14 - e * 30})`);
      t.style.opacity = Math.min(1, k * 6, (1 - k) * 2.5);
    }).then(() => t.remove());
  }

  const road = BF.road({
    el: document.querySelector("#trucks"), y: 757, width: 250,
    stops: [1090], canPass: allOpen, hold: 900, spawnEvery: 2700, max: 5,
  });
  road.spawn(840);

  let run = 0;
  BF.start({
    cx: 800, minW: 1010, floor: 64,
    subject: { left: 500, top: 190 },
    scene: {
      layout() {
        ROOMS.forEach((r, i) => {
          const [x, y] = BF.toScreen(r.tag[0], r.tag[1]);
          tags[i].style.left = x + "px"; tags[i].style.top = y + "px";
        });
      },
      tick(dt) {
        road.step(dt);
        const t = BF.now();
        ROOMS.forEach((r, i) => {
          r.ring.style.opacity = r.open ? 0 : RM || Math.sin(t / 95 + i * 1.7) > -0.2 ? (Math.sin(t / 520 + i * 2.1) > -0.35 ? 1 : 0) : 0.2;
          if (r.open && !RM && t >= r.nextTick) { r.nextTick = t + 1500 + Math.random() * 1900; tick(r); }
        });
      },
      async power(on) {
        const mine = ++run;
        if (!on) { ROOMS.forEach((r, i) => setRoom(r, i, false)); fig.style.transform = RM ? "translateX(130px)" : "none"; return; }
        for (let i = 0; i < ROOMS.length; i++) {
          if (mine !== run) return;
          setRoom(ROOMS[i], i, true);
          ROOMS[i].nextTick = BF.now() + 500 + i * 260;
          await wait(260);
        }
        if (RM) return;
        // the light catches somebody in the last room; a moment later he has stepped out
        await wait(900);
        await tween(420, (e) => { fig.style.transform = `translateX(${130 * e}px)`; }, easeIn);
      },
      waiting: () => (BF.isOn() ? 0 : ROOMS.length + road.trucks.filter((t) => t.x > -200).length),
    },
  });
})();
