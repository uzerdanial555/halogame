/**
 * Decides how much detail this phone can carry, from frame times alone.
 *
 * It judges the median of a two-second window, so one long frame (loading, a shader compiling, a
 * notification) never counts. Some phones cap the page at 30 frames a second to save power; there
 * the timing says "slow" however little is drawn, so if stepping all the way down buys nothing the
 * cap is accepted and full detail comes back.
 */
export class Pace {
  tier = 0; median = 16;
  private buf = new Float32Array(120); private sorted = new Float32Array(120); private n = 0; private quiet = 4;
  private slow = 0; private fast = 0; private patience = 3; private target = 16.7; private firstSlow = 0; private climbed = 99;
  constructor(private worst: number) {}

  /** Ignore the next `sec` seconds. */
  rest(sec: number) { this.quiet = Math.max(this.quiet, sec); this.n = 0; }

  frame(dt: number): number {
    if (dt > 0.12) { this.rest(0.6); return this.tier; }
    if (this.quiet > 0) { this.quiet -= dt; return this.tier; }
    this.climbed += dt; this.buf[this.n++] = dt * 1000;
    let sum = 0; for (let i = 0; i < this.n; i++) sum += this.buf[i]!;
    if (this.n < 120 && sum < 2000) return this.tier;
    this.sorted.fill(1e9); for (let i = 0; i < this.n; i++) this.sorted[i] = this.buf[i]!;
    this.sorted.sort(); this.median = this.sorted[this.n >> 1]!; this.n = 0;

    if (this.median > this.target * 1.28) {
      this.fast = 0; if (++this.slow < 2) return this.tier;
      this.slow = 0; if (this.tier === 0) this.firstSlow = this.median;
      if (this.tier < this.worst) { this.tier++; this.quiet = 0.7; if (this.climbed < 12) this.patience = Math.min(24, this.patience * 2); }
      else if (this.firstSlow > 0 && this.median > this.firstSlow * 0.9 && this.median < 36) { this.target = this.median; this.tier = 0; this.quiet = 0.7; this.firstSlow = 0; }
    } else {
      this.slow = 0;
      if (this.target > 20 && this.median < 22) this.target = 16.7; // the cap was lifted
      if (this.median < this.target * 1.1 && this.tier > 0) { if (++this.fast >= this.patience) { this.fast = 0; this.tier--; this.climbed = 0; this.quiet = 0.7; } } else this.fast = 0;
    }
    return this.tier;
  }
}
