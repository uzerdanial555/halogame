/**
 * Decides how much detail this phone can carry, from frame times alone.
 *
 * It judges the median of a two-second window, so one long frame (loading, a shader compiling, a
 * notification) never counts. In Low Power Mode an iPhone caps the page at 30 frames a second, and
 * the timing says "slow" however little is drawn. That case is steady, so it gets one short test at
 * the lowest tier: if nothing speeds up it is a cap, and full detail comes back for good.
 */
export class Pace {
  tier = 0; median = 16;
  private buf = new Float32Array(120); private sorted = new Float32Array(120); private n = 0; private quiet = 4;
  private slow = 0; private fast = 0; private patience = 3; private target = 16.7; private climbed = 99; private testing = -1; private tested = false;
  constructor(private worst: number) {}

  /** Ignore the next `sec` seconds. */
  rest(sec: number) { this.quiet = Math.max(this.quiet, sec); this.n = 0; }

  frame(dt: number): number {
    if (dt > 0.12) { this.rest(0.6); return this.tier; }
    if (this.quiet > 0) { this.quiet -= dt; return this.tier; }
    this.climbed += dt; this.buf[this.n++] = dt * 1000;
    let sum = 0; for (let i = 0; i < this.n; i++) sum += this.buf[i]!;
    if (this.n < 120 && sum < (this.testing >= 0 ? 700 : 2000)) return this.tier;
    this.sorted.fill(1e9); for (let i = 0; i < this.n; i++) this.sorted[i] = this.buf[i]!;
    this.sorted.sort(); this.median = this.sorted[this.n >> 1]!;
    const capped = this.median > 31 && this.median < 36 && this.sorted[Math.floor(this.n * 0.85)]! < 37 && this.sorted[Math.floor(this.n * 0.15)]! > 29; this.n = 0;

    if (this.testing >= 0) {
      const back = this.testing; this.testing = -1; this.quiet = 0.3;
      if (capped) { this.target = 33.4; this.tier = back; } else { this.tier = Math.min(this.worst, back + 1); this.tested = true; }
      return this.tier;
    }
    if (this.median > this.target * 1.28) {
      this.fast = 0; if (++this.slow < 2) return this.tier;
      this.slow = 0; if (capped && !this.tested) { this.testing = this.tier; this.tier = this.worst; this.quiet = 0.25; return this.tier; }
      if (this.tier < this.worst) { this.tier++; this.quiet = 0.7; if (this.climbed < 12) this.patience = Math.min(24, this.patience * 2); }
    } else {
      this.slow = 0;
      if (this.target > 20 && this.median < 22) this.target = 16.7; // the cap was lifted
      if (this.median < this.target * 1.1 && this.tier > 0) { if (++this.fast >= this.patience) { this.fast = 0; this.tier--; this.climbed = 0; this.quiet = 0.7; } } else this.fast = 0;
    }
    return this.tier;
  }
}
