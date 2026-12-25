import * as THREE from 'three';
import { clamp } from '../core/math';

/**
 * The drawing on a car's skin: shut lines, window and lamp openings, black trim. It is stored as distances to edges, not as
 * a picture, so a small map gives crisp lines at any size. One map holds four views of the car: side, top, nose and tail.
 */
export type Chart = 'side' | 'top' | 'nose' | 'tail'; export type P2 = [number, number];
export const PPM = 160, MASK_W = 1024, MASK_H = 512, REACH = 0.06; // texels per metre; furthest distance stored
/** Channels: lids that lie on other panels, panels, openings, black trim. */
export type Layer = 0 | 1 | 2 | 3;
const BOX: Record<Chart, [number, number, number, number]> = { side: [0, 0, 816, 256], top: [0, 256, 816, 192], nose: [820, 0, 204, 256], tail: [820, 256, 204, 256] }; // x, y, w, h in texels
const MID = 2.55, OFF = 0.1; // metres from a chart's corner to the car's middle

export class CarMask {
  private d = new Uint8ClampedArray(MASK_W * MASK_H * 4).fill(255);
  /** Chart coordinates in metres. side: (z, y). top: (z, |x|). nose, tail: (|x|, y). */
  static uv(c: Chart, a: number, b: number): P2 { const [x, y] = BOX[c]; return c === 'side' ? [(x + (a + MID) * PPM) / MASK_W, (y + b * PPM) / MASK_H] : c === 'top' ? [(x + (a + MID) * PPM) / MASK_W, (y + (b + OFF) * PPM) / MASK_H] : [(x + (a + OFF) * PPM) / MASK_W, (y + b * PPM) / MASK_H]; }
  /** Add an area to a layer. `grow` makes it larger all round, metres. */
  area(layer: Layer, c: Chart, poly: P2[], grow = 0) {
    const [bx, by, bw, bh] = BOX[c], D = this.d, p: P2[] = [], band = REACH * PPM + 1, far = band * band; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    poly.forEach(([a, b]) => { const [u, v] = CarMask.uv(c, a, b), X = u * MASK_W, Y = v * MASK_H, n = p.length; if (n > 1) { const [ax, ay] = p[n - 2], [mx, my] = p[n - 1], l = Math.hypot(X - ax, Y - ay); if (l < 60 && Math.abs((mx - ax) * (Y - ay) - (my - ay) * (X - ax)) < 0.05 * l && (mx - ax) * (X - mx) + (my - ay) * (Y - my) > 0) p.pop(); } p.push([X, Y]); if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }); // points on a straight line are left out
    x0 = Math.floor(clamp(x0 - band, bx, bx + bw - 1)); x1 = Math.ceil(clamp(x1 + band, bx, bx + bw - 1)); y0 = Math.floor(clamp(y0 - band, by, by + bh - 1)); y1 = Math.ceil(clamp(y1 + band, by, by + bh - 1)); const w = x1 - x0 + 1, h = y1 - y0 + 1; if (w < 2 || h < 2) return; const t = new Float32Array(w * h).fill(far);
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], ax = a[0] - 0.5, ay = a[1] - 0.5, ex = b[0] - a[0], ey = b[1] - a[1], ll = 1 / (ex * ex + ey * ey || 1e-9), lx = Math.max(x0, Math.floor(Math.min(a[0], b[0]) - band)), hx = Math.min(x1, Math.ceil(Math.max(a[0], b[0]) + band)), ly = Math.max(y0, Math.floor(Math.min(a[1], b[1]) - band)), hy = Math.min(y1, Math.ceil(Math.max(a[1], b[1]) + band));
      for (let y = ly; y <= hy; y++) { const dy = y - ay, r = (y - y0) * w - x0; for (let x = lx; x <= hx; x++) { const dx = x - ax; let k = (dx * ex + dy * ey) * ll; k = k < 0 ? 0 : k > 1 ? 1 : k; const qx = dx - ex * k, qy = dy - ey * k, dd = qx * qx + qy * qy; if (dd < t[r + x]) t[r + x] = dd; } } }
    const xs: number[] = [], K = 127.5 / REACH;
    for (let y = 0; y < h; y++) { xs.length = 0; const Y = y + y0 + 0.5; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; if (a[1] <= Y !== b[1] <= Y) xs.push(a[0] + ((Y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); } xs.sort((a, b) => a - b); let n = 0;
      for (let x = 0, j = y * w, k = ((y + y0) * MASK_W + x0) * 4 + layer; x < w; x++, j++, k += 4) { while (n < xs.length && xs[n] <= x + x0 + 0.5) n++; const q = t[j]; if (q >= far) { if (n & 1) D[k] = 0; continue; } const v = Math.sqrt(q) / PPM, s = ((n & 1 ? -v : v) - grow) * K + 127.5; if (s < D[k]) D[k] = s; } }
  }
  /** Whether a face lies wholly inside (1) or outside (-1) the openings, or on an edge (0). `uv`: its corners, `r`: half its longest diagonal, metres. */
  side(uv: P2[], r: number): number { let lo = 9, hi = -9; for (const [u, v] of uv) { const d = ((this.d[(Math.floor(v * MASK_H) * MASK_W + Math.floor(u * MASK_W)) * 4 + 2] - 127.5) / 127.5) * REACH; if (d < lo) lo = d; if (d > hi) hi = d; } r += 0.008; return r > REACH ? 0 : hi < -r ? 1 : lo > r ? -1 : 0; }
  texture(): THREE.DataTexture { const t = new THREE.DataTexture(new Uint8Array(this.d.buffer), MASK_W, MASK_H, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; }
}
/** Round the corners of a polygon. r: one radius, or one per corner. */
export function rounded(p: P2[], r: number | number[], n = 5): P2[] {
  const o: P2[] = []; p.forEach((b, i) => { const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), R = Math.min(typeof r === 'number' ? r : r[i], la * 0.48, lc * 0.48); if (R < 1e-3) { o.push(b); return; }
    const s: P2 = [b[0] + ((a[0] - b[0]) * R) / la, b[1] + ((a[1] - b[1]) * R) / la], e: P2 = [b[0] + ((c[0] - b[0]) * R) / lc, b[1] + ((c[1] - b[1]) * R) / lc]; for (let k = 0; k <= n; k++) { const t = k / n, u = 1 - t; o.push([s[0] * u * u + 2 * b[0] * u * t + e[0] * t * t, s[1] * u * u + 2 * b[1] * u * t + e[1] * t * t]); } }); return o;
}
export const circle = (x: number, y: number, r: number, n = 24, ry = r): P2[] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, y + Math.sin((i / n) * Math.PI * 2) * ry]);
