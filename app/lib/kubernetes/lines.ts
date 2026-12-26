// The lines of the cluster drawings, as SVG paths in pixels. The same paths
// carry the dots that travel, so a dot never leaves its line.

export type Point = { x: number; y: number };

const round = (value: number) => Math.round(value * 10) / 10;

/** From the service down to an instance, leaving and arriving upright */
export function wayDown(from: Point, to: Point): string {
  const bend = (to.y - from.y) * 0.62;
  return `M${round(from.x)} ${round(from.y)}C${round(from.x)} ${round(from.y + bend)} ${round(to.x)} ${round(to.y - bend)} ${round(to.x)} ${round(to.y)}`;
}

/** From one storage drum to another, hanging below both */
export function copyLine(from: Point, to: Point, depth: number): string {
  return `M${round(from.x)} ${round(from.y)}C${round(from.x)} ${round(from.y + depth)} ${round(to.x)} ${round(to.y + depth)} ${round(to.x)} ${round(to.y)}`;
}

/** The middle of one of three equal columns */
export const columnAt = (id: number, width: number) => (width * (id * 2 - 1)) / 6;
