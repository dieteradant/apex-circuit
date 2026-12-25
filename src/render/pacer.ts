/**
 * Keeps the frame rate at 60 (or at what the screen can show) by drawing fewer pixels when the machine cannot keep up, and gives them back
 * when it can. It moves between a few fixed sizes, because every change makes new pictures. When even the smallest did not help, the limit is
 * the screen (50 Hz, power saving) or the processor, so the pixels come back. A step up that failed is tried again later and later.
 */
const STEPS = [1, 0.88, 0.77, 0.67, 0.6];
export class Pacer {
  private at = 0; private t = 0; private n = -30; private slow = 0; private good = 0; private wait = 10; private top = 0; private from = 0; private climbed = false; private goal = 17.4;
  get scale() { return STEPS[this.at]; }
  private go(to: number) { this.at = to; this.slow = this.good = 0; this.n = -2; return true; }
  /** dt: seconds since the last frame. Returns true when the scale changed. */
  tick(dt: number): boolean {
    if (dt <= 0 || dt > 0.25) return false; if (++this.n <= 0) return false; this.t += dt; if (this.t < 0.5) return false; const ms = (this.t / this.n) * 1000, late = ms > this.goal, up = this.climbed; this.t = this.n = 0; this.climbed = false;
    if (!late) { this.slow = this.top = 0; if (this.at > 0 && ++this.good >= this.wait) { this.climbed = true; return this.go(this.at - 1); } return false; }
    this.good = 0; if (up) { this.wait = Math.min(this.wait * 2, 240); return this.go(this.at + 1); }
    if (++this.slow < 2 && !this.top) return false; if (!this.top) { this.top = ms; this.from = this.at; }
    if (this.at < STEPS.length - 1) return this.go(this.at + 1);
    const helped = ms < this.top * 0.93; this.goal = (helped ? ms : Math.max(this.top, ms)) * 1.12; this.top = 0; return helped ? false : this.go(this.from);
  }
}
