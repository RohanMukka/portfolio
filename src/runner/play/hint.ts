// The keys, on a small label beside him: which start it, then which jump.
// It shows for a few seconds each, and not again once they've been used.

export const makeHint = (layer: HTMLElement) => {
  const label = document.createElement("div");
  label.className = "hud";
  label.style.cssText = "position:absolute;left:0;top:0;padding:5px 11px;border-radius:99px;white-space:nowrap;opacity:0;transition:opacity 0.25s;color:var(--text-primary);background:color-mix(in srgb,var(--bg-primary) 88%,transparent);border:1px solid color-mix(in srgb,var(--text-primary) 22%,transparent)";
  layer.append(label);
  let text = "";
  let known = 0; // 1: can start, 2: can jump
  return {
    show: (what: "start" | "jump" | null, x: number, y: number, height: number) => {
      const next = what === "start" && known < 1 ? "← → Run" : what === "jump" && known < 2 ? "↑ Jump · Esc Stop" : "";
      if (next) {
        if (text !== next) label.textContent = next;
        const half = label.offsetWidth / 2;
        const at = Math.min(innerWidth - half - 12, Math.max(half + 12, x));
        label.style.transform = `translate3d(${Math.round(at - half)}px,${Math.round(Math.max(76, y - height * 0.95))}px,0)`;
      }
      if (text === next) return;
      text = next;
      label.style.opacity = next ? "1" : "0";
    },
    learnt: (step: number) => {
      known = Math.max(known, step);
    },
    dispose: () => label.remove(),
  };
};
