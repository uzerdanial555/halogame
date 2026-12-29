/** Difficulty ramp from the spec table, linearly blended across each boundary. */
type Curve = readonly (readonly [number, number])[];

function at(c: Curve, t: number): number {
  if (t <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) {
    if (t <= c[i][0]) {
      const [t0, v0] = c[i - 1], [t1, v1] = c[i];
      return v0 + (v1 - v0) * (t - t0) / (t1 - t0);
    }
  }
  return c[c.length - 1][1];
}

const SPEED: Curve = [[24, 18], [36, 22], [84, 22], [96, 27], [174, 27], [186, 32], [300, 32], [540, 40]];
const GAP: Curve = [[24, 2.2], [36, 1.8], [84, 1.8], [96, 1.5], [174, 1.5], [186, 1.25], [300, 1.25], [540, 1.0]];
const WARN: Curve = [[84, 1.3], [96, 1.1], [174, 1.1], [186, 0.95], [300, 0.95], [540, 0.8]];
const GROUND: Curve = [[24, 1], [36, 2], [84, 2], [96, 3], [174, 3], [186, 4], [294, 4], [306, 5]];

export const speedAt = (t: number): number => at(SPEED, t);
export const gapAt = (t: number): number => at(GAP, t);
export const warnAt = (t: number): number => at(WARN, t);
/** Ground enemies per 10 s. */
export const groundAt = (t: number): number => at(GROUND, t);
/** Kite-Jaws alive at once. */
export const kitesAt = (t: number): number => t < 30 ? 0 : t < 90 ? 1 : t < 180 ? 2 : t < 300 ? 3 : 4;

/** Exact integral of the piecewise-linear speed curve. */
export function distAt(t: number): number {
  let d = SPEED[0][1] * Math.min(t, SPEED[0][0]);
  for (let i = 1; i < SPEED.length && t > SPEED[i - 1][0]; i++) {
    const [t0, v0] = SPEED[i - 1], [t1] = SPEED[i];
    const e = Math.min(t, t1);
    d += (v0 + at(SPEED, e)) * 0.5 * (e - t0);
  }
  const last = SPEED[SPEED.length - 1];
  if (t > last[0]) d += last[1] * (t - last[0]);
  return d;
}
