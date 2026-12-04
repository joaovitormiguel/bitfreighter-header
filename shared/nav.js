// Shared nav for every header option. Mirrors the live site's nav structure.
(() => {
  const caret = '<svg viewBox="0 0 9 6" fill="none" aria-hidden="true"><path d="M1 1l3.5 3.5L8 1" stroke="currentColor" stroke-width="1.4"/></svg>';
  const el = document.querySelector("header.nav");
  if (!el) return;
  const root = el.dataset.root || "..";
  el.innerHTML = `
    <a class="nav-logo" href="${root}/" aria-label="Bitfreighter header options"><img src="${root}/shared/logo.png" alt="Bitfreighter"></a>
    <nav class="nav-links" aria-label="Main">
      <a href="#">Solutions ${caret}</a>
      <a href="#">Partners</a>
      <a href="#">Resources ${caret}</a>
      <a href="#">User Tournament</a>
    </nav>
    <div class="nav-actions">
      <a href="#">Login</a>
      <a class="btn" href="#">Book a demo</a>
    </div>`;
})();
