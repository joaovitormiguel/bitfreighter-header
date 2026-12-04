// On very wide screens a painted plate stops growing, so its top and bottom stay in view instead of
// being cropped. These two panels fade the plate's sides into the page where it no longer reaches.
// BFedges(hero) returns set(left, right, W): the plate's left and right edges in hero pixels.
window.BFedges = (hero) => {
  const make = (side) => {
    const d = document.createElement("div");
    d.className = "edge edge-" + side;
    d.setAttribute("aria-hidden", "true");
    hero.appendChild(d);
    return d;
  };
  const l = make("l"), r = make("r");
  return (left, right, W) => {
    const most = Math.max(70, Math.min(240, W * 0.1));
    [[l, left], [r, W - right]].forEach(([el, gap]) => {
      const f = Math.min(most, gap * 1.6); // the fade grows in with the gap, so nothing pops
      el.style.display = gap > 0.5 ? "block" : "none";
      el.style.width = Math.ceil(gap + f) + "px";
      el.style.setProperty("--f", f + "px");
    });
  };
};
