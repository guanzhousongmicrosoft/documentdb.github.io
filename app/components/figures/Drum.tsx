/** How far the drum tips toward the viewer: the height of its lid is this share of its width */
export const LID = 0.35;

/**
 * The database drum of the logo, for SVG figures: an elliptical lid, straight
 * walls, and optional ink bands. `x` is its middle and `y` the top of the lid;
 * `wall` is the height of the wall, so the whole drum is `wall + width * LID` tall.
 */
export default function Drum({ x, y, width, wall, bands = 0, stroke = 1.75, className = "fill-paper stroke-ink" }: {
  x: number;
  y: number;
  width: number;
  wall: number;
  bands?: number;
  stroke?: number;
  /** Fill and line colours, as utilities */
  className?: string;
}) {
  const rx = width / 2;
  const ry = (width * LID) / 2;
  const top = y + ry;
  const arc = (level: number, sweep: 0 | 1) =>
    sweep === 0
      ? `M${x - rx} ${level}A${rx} ${ry} 0 0 0 ${x + rx} ${level}`
      : `A${rx} ${ry} 0 0 1 ${x - rx} ${level}`;
  // Bands divide the wall evenly and leave a margin above the first and below the last
  const step = wall / (bands * 2 + 1);

  return (
    <g strokeWidth={stroke} strokeLinejoin="round" className={className}>
      <path d={`${arc(top, 0)}V${top + wall}${arc(top + wall, 1)}Z`} />
      {Array.from({ length: bands }, (_, index) => {
        const start = top + step * (index * 2 + 1);
        return (
          <path key={index} d={`${arc(start, 0)}V${start + step}${arc(start + step, 1)}Z`} className="fill-ink stroke-none" />
        );
      })}
      <ellipse cx={x} cy={top} rx={rx} ry={ry} />
    </g>
  );
}
