import type { Track } from '../../track/track';

/** Stage.clearance, the same number to the last bit but some ten times quicker: hundreds of thousands of points are asked about while a track loads. */
export function quickClearance(t: Track): (x: number, z: number) => number {
  const C = 60, key = (a: number, b: number) => (a + 512) * 1024 + b + 512, own = new Map<number, number[]>(), around = new Map<number, Float64Array>(); for (let i = 0; i < t.n; i += 2) { const k = key(Math.floor(t.x[i] / C), Math.floor(t.z[i] / C)), l = own.get(k); if (l) l.push(i); else own.set(k, [i]); }
  /** All samples of the 3 x 3 squares round one, side by side: x, z, direction to the left, barriers left and right. */
  const gather = (a: number, b: number) => { const l: number[] = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of own.get(key(a + i, b + j)) ?? []) l.push(t.x[q], t.z[q], t.lx[q], t.lz[q], t.barL[q], t.barR[q]); return Float64Array.from(l); };
  return (x, z) => {
    const a = Math.floor(x / C), b = Math.floor(z / C), k = key(a, b); let L = around.get(k), best = 200; if (!L) around.set(k, (L = gather(a, b)));
    for (let i = 0; i < L.length; i += 6) { const dx = x - L[i], dz = z - L[i + 1], bar = dx * L[i + 2] + dz * L[i + 3] > 0 ? L[i + 4] : L[i + 5], far = best + bar; if (far > 0 && dx * dx + dz * dz > far * far * 1.000001) continue; const d = Math.hypot(dx, dz) - bar; if (d < best) best = d; }
    return best;
  };
}
