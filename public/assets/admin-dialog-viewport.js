(() => {
  "use strict";

  const root = document.documentElement;
  const visual = window.visualViewport || null;
  const layoutHeight = () => Math.max(1, window.innerHeight || root.clientHeight || 1);

  function syncViewport() {
    const fullHeight = layoutHeight();
    const top = Math.max(0, visual ? visual.offsetTop : 0);
    const height = Math.max(1, Math.min(visual ? visual.height : fullHeight, fullHeight - top));
    const bottom = Math.max(0, fullHeight - top - height);
    root.style.setProperty("--admin-visual-viewport-top", `${top}px`);
    root.style.setProperty("--admin-visual-viewport-bottom", `${bottom}px`);
    root.style.setProperty("--admin-visual-viewport-height", `${height}px`);
  }

  function revealFocusedControl() {
    if (!visual || visual.height >= layoutHeight() - 4) return;
    const active = document.activeElement;
    if (!active || !active.closest?.("dialog[open]") || !active.matches?.('input:not([type="hidden"]), textarea, select, [contenteditable="true"]')) return;
    active.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function viewportChanged() {
    syncViewport();
    window.requestAnimationFrame(revealFocusedControl);
  }

  syncViewport();
  visual?.addEventListener("resize", viewportChanged, { passive: true });
  visual?.addEventListener("scroll", syncViewport, { passive: true });
  window.addEventListener("resize", viewportChanged, { passive: true });
  document.addEventListener("focusin", () => window.requestAnimationFrame(revealFocusedControl), true);
})();
