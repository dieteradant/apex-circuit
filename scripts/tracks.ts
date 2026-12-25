import { TRACKS } from '../src/data/tracks';
import { Track } from '../src/track/track';
for (const d of TRACKS) for (const rev of [false, true]) {
  const t0 = performance.now(), t = new Track(d, rev), ms = performance.now() - t0; let k = 0, lk = 0, sl = 0, run = 1e9, bk = 0; for (let i = 0; i < t.n; i++) { k = Math.max(k, Math.abs(t.kappa[i])); lk = Math.max(lk, Math.abs(t.lineK[i])); sl = Math.max(sl, Math.abs(t.slope[i])); bk = Math.max(bk, Math.abs(t.bank[i])); run = Math.min(run, t.barL[i] - t.half[i], t.barR[i] - t.half[i]); }
  const wr = (v: number) => (v > t.length / 2 ? v - t.length : v);
  console.log(t.key.padEnd(18), `len ${t.length.toFixed(0)} minR ${(1 / k).toFixed(1)} lineR ${(1 / lk).toFixed(1)} slope ${(sl * 100).toFixed(1)}% bank ${(Math.atan(bk) * 57.3).toFixed(1)} minRunoff ${run.toFixed(1)} pit ${wr(t.pit.from).toFixed(0)}..${wr(t.pit.to).toFixed(0)} climb ${(Math.max(...t.y) - Math.min(...t.y)).toFixed(0)} ${ms.toFixed(0)}ms`);
}
