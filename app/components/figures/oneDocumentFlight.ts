export type Form = "tables" | "document";

/** One moving thing: x runs from 0 (tables) to 1 (document) */
type Spring = { x: number; speed: number; wait: number };
type Piece = Spring & { element: HTMLElement; dx: number; dy: number; scale: number };

// Critically damped: starts gently, never overshoots, and is within 1% of its goal after about 0.65 seconds
const STIFFNESS = 10.5;
const STAGGER = 0.014;

function advance(spring: Spring, goal: number, seconds: number) {
  const time = seconds - spring.wait;
  spring.wait = Math.max(0, spring.wait - seconds);
  if (time <= 0) return;
  const distance = spring.x - goal;
  const pull = spring.speed + STIFFNESS * distance;
  const decay = Math.exp(-STIFFNESS * time);
  spring.x = goal + (distance + pull * time) * decay;
  spring.speed = (spring.speed - STIFFNESS * pull * time) * decay;
}

const isDone = (spring: Spring, goal: number) =>
  spring.wait === 0 && Math.abs(spring.x - goal) < 0.002 && Math.abs(spring.speed) < 0.05;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/**
 * Moves the values between the two forms of the figure. The pieces of the
 * document do the travelling; the stylesheet hides their twins in the tables
 * and fades everything else while the figure has `data-moving`.
 */
export function createFlight(figure: HTMLElement) {
  let pieces: Piece[] = [];
  let backdrop: Spring = { x: 0, speed: 0, wait: 0 };
  let goal = 1;
  let frame = 0;
  let before = 0;

  function paint() {
    figure.style.setProperty("--tables", String(clamp(1 - backdrop.x / 0.5)));
    figure.style.setProperty("--document", String(clamp((backdrop.x - 0.6) / 0.4)));
    for (const { element, x, dx, dy, scale } of pieces) {
      const left = 1 - x;
      element.style.transform = `translate(${dx * left}px, ${dy * left}px) scale(${1 + (scale - 1) * left})`;
      element.style.setProperty("--x", String(clamp(x)));
    }
  }

  function settle() {
    cancelAnimationFrame(frame);
    frame = 0;
    delete figure.dataset.moving;
    figure.style.removeProperty("--tables");
    figure.style.removeProperty("--document");
    for (const { element } of pieces) {
      element.style.removeProperty("transform");
      element.style.removeProperty("--x");
    }
    pieces = [];
  }

  function step(now: number) {
    const seconds = Math.min(0.04, (now - before) / 1000);
    before = now;
    for (const spring of [backdrop, ...pieces]) advance(spring, goal, seconds);
    if (isDone(backdrop, goal) && pieces.every((piece) => isDone(piece, goal))) {
      settle();
      return;
    }
    paint();
    frame = requestAnimationFrame(step);
  }

  function measure(form: Form) {
    const start = form === "document" ? 0 : 1;
    const boxes = (layer: Form) =>
      [...figure.querySelectorAll<HTMLElement>(`[data-form="${layer}"] [data-piece]`)]
        .map((element) => ({ element, name: element.dataset.piece, box: element.getBoundingClientRect() }));
    const homes = new Map(boxes("tables").map(({ name, box }) => [name, box]));
    const placed = boxes("document").flatMap(({ element, name, box }) => {
      const home = homes.get(name);
      return home ? [{ element, box, home }] : [];
    });
    // The values leave in the order someone would read them where they land
    const landing = placed
      .map(({ box, home }, index) => ({ index, spot: form === "document" ? box : home }))
      .sort((a, b) => a.spot.top - b.spot.top || a.spot.left - b.spot.left)
      .map(({ index }) => index);

    backdrop = { x: start, speed: 0, wait: 0 };
    pieces = placed.map(({ element, box, home }, index) => ({
      element,
      x: start,
      speed: 0,
      wait: landing.indexOf(index) * STAGGER,
      dx: home.left - box.left,
      dy: home.top + home.height / 2 - (box.top + box.height / 2),
      scale: home.width / box.width,
    }));
  }

  return {
    settle,
    /** Called again on the way, it turns the pieces round where they are */
    go(form: Form) {
      goal = form === "document" ? 1 : 0;
      if (frame) {
        for (const piece of pieces) piece.wait = 0;
        return;
      }
      measure(form);
      figure.dataset.moving = "";
      paint();
      before = performance.now();
      frame = requestAnimationFrame(step);
    },
  };
}
