// Plays the opening: the dots leave the grid of the home page for their places
// on the map. It runs from a script in the HTML, before the bundles arrive, so
// the map does not appear twice.

/** Written into the page as text, so it must not refer to anything outside itself */
function drift(width: number, height: number, columns: number, duration: number) {
  const dots = document.getElementById("store-dots");
  const figure = dots?.closest<HTMLElement>("[data-map]");
  if (!dots || !figure || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const settled = dots.getAttribute("d")!;
  const places = settled.slice(1, -2).split("h0M").map((place) => place.split(" ").map(Number));
  const rows = Math.ceil(places.length / columns);
  const grid = places.map((_, index) => [
    (((index % columns) + 0.5) / columns) * width,
    ((Math.floor(index / columns) + 0.5) / rows) * height,
  ]);
  const start = performance.now() + 150;
  const draw = (now: number) => {
    const time = Math.min(1, Math.max(0, (now - start) / duration));
    if (time === 1) {
      dots.setAttribute("d", settled);
      figure.removeAttribute("data-settling");
      return;
    }
    const share = time < 0.5 ? 4 * time ** 3 : 1 - (2 - 2 * time) ** 3 / 2;
    dots.setAttribute("d", places.map(([x, y], index) => {
      const [fromX, fromY] = grid[index];
      return `M${(fromX + (x - fromX) * share).toFixed(1)} ${(fromY + (y - fromY) * share).toFixed(1)}h0`;
    }).join(""));
    requestAnimationFrame(draw);
  };
  figure.setAttribute("data-settling", "");
  draw(start);
}

export const driftScript = (width: number, height: number) => `(${drift.toString()})(${width},${height},40,1000)`;
