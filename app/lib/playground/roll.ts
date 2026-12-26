// A database is drawn as a cylinder, and the wall of a cylinder unrolls into a
// flat rectangle. The field of documents uses that: `flat` goes from 0 (rolled
// up into the drum of the logo) to 1 (laid out as a grid).
//
// The home page also runs this function from an inline script, before any
// bundle has loaded, so it must not refer to anything outside itself.
export function rollPoint(
  u: number, // distance from the middle of the field, along the row
  v: number, // distance from the middle of the field, down the column
  width: number,
  flat: number,
  spin: number,
  scale: number,
): [x: number, y: number, size: number, facing: number, depth: number] {
  const curl = (1 - flat) * 2 * Math.PI / width;
  const tilt = (1 - flat) * 0.38;
  const size = 1 - (1 - flat) * (1 - scale);
  let x = u;
  let z = 0;
  let facing = 1;
  if (curl > 1e-7) {
    const angle = curl * u + spin * (1 - flat);
    x = (Math.sin(angle) - Math.sin(spin * (1 - flat)) * flat) / curl;
    z = (Math.cos(angle) - 1) / curl;
    facing = Math.cos(angle);
  }
  // Seen from slightly above, turning about the middle of the drum
  const axis = curl > 1e-7 ? -1 / curl : 0;
  const lean = Math.sin(tilt);
  const depth = (z - axis * (1 - flat)) * Math.cos(tilt) - v * lean;
  const y = v * Math.cos(tilt) + (z - axis * (1 - flat)) * lean;
  const eye = width * 1.6;
  const near = eye / (eye - depth);
  return [x * near * size, y * near * size, near * size, facing, depth];
}
