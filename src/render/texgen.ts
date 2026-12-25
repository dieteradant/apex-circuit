import * as THREE from 'three';
import { clamp } from '../core/math';

/** Tools for drawing seamless surface pictures in code: colour, relief (normal map) and roughness from one description. */
const hash = (a: number, b: number, s: number) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const mod = (a: number, n: number) => ((a % n) + n) % n;
/** hash() with the three numbers already multiplied: noise below asks for four corners at a time. */
const mix = (q: number) => { let n = q | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
/** Value noise 0..1 that repeats every `px` by `py` cells. */
export function tileNoise(x: number, y: number, px: number, py = px, seed = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), x0 = xi >= 0 && xi < px ? xi : mod(xi, px), x1 = x0 + 1 < px ? x0 + 1 : 0, y0 = yi >= 0 && yi < py ? yi : mod(yi, py), y1 = y0 + 1 < py ? y0 + 1 : 0;
  const S = Math.imul(seed, 1274126177), X0 = Math.imul(x0, 374761393), X1 = Math.imul(x1, 374761393), Y0 = (Math.imul(y0, 668265263) + S) | 0, Y1 = (Math.imul(y1, 668265263) + S) | 0, p = mix(X0 + Y0), q = mix(X1 + Y0), r = mix(X0 + Y1), s = mix(X1 + Y1); return p + (q - p) * a + (r - p + (p - q - r + s) * a) * b;
}
/** Layered noise 0..1. u, v in 0..1 cover the picture; `cells` is the size of the largest layer. */
export function tileFbm(u: number, v: number, cells: number, oct = 4, seed = 0, cellsV = cells): number { let a = 0.5, s = 0, n = 0, c = cells, d = cellsV; for (let i = 0; i < oct; i++) { s += a * tileNoise(u * c, v * d, c, d, seed + i * 17); n += a; a *= 0.5; c *= 2; d *= 2; } return s / n; }
/** Distance to the nearest and second nearest random point (in cells) and that point's own random value. For stones, chips and cracks. */
export function tileCells(u: number, v: number, cells: number, seed = 0): [number, number, number] {
  const x = u * cells, y = v * cells, xi = Math.floor(x), yi = Math.floor(y); let a = 9, b = 9, id = 0;
  if (xi !== nine.x || yi !== nine.y || cells !== nine.n || seed !== nine.s) { nine.x = xi; nine.y = yi; nine.n = cells; nine.s = seed; for (let j = -1, k = 0; j <= 1; j++) for (let i = -1; i <= 1; i++) { const cx = mod(xi + i, cells), cy = mod(yi + j, cells); nine.p[k++] = xi + i + hash(cx, cy, seed); nine.p[k++] = yi + j + hash(cx, cy, seed + 5); nine.p[k++] = hash(cx, cy, seed + 9); } }
  for (let k = 0; k < 27; k += 3) { const dx = nine.p[k] - x, dy = nine.p[k + 1] - y, d = Math.sqrt(dx * dx + dy * dy); if (d < a) { b = a; a = d; id = nine.p[k + 2]; } else if (d < b) b = d; }
  return [a, b, id];
}
/** The points round the cell asked about last: neighbouring texels mostly share them. */
const nine = { x: 0.5, y: 0, n: 0, s: 0, p: new Float64Array(27) };
export interface Texel { /** sRGB 0..1 */ r: number; g: number; b: number; /** 0..1 */ a: number; /** height in the same unit as `metres` */ h: number; /** 0 mirror .. 1 matt */ rough: number }
export interface Surface { map: THREE.DataTexture; normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture; dispose(): void }
/** Draw a surface. `metres` is how much ground one repeat covers, so relief has the right steepness; `relief` exaggerates it. */
export function surface(w: number, h: number, metres: [number, number], draw: (u: number, v: number, o: Texel, x: number, y: number) => void, o: { relief?: number; anisotropy?: number; repeat?: boolean; normalScaleDown?: boolean } = {}): Surface {
  const col = new Uint8Array(w * h * 4), nor = new Uint8Array(w * h * 4), rou = new Uint8Array(w * h * 4), H = new Float32Array(w * h), t: Texel = { r: 0, g: 0, b: 0, a: 1, h: 0, rough: 1 }, B = (x: number) => clamp(Math.round(x * 255), 0, 255);
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) { t.a = 1; t.rough = 1; t.h = 0; draw((x + 0.5) / w, (y + 0.5) / h, t, x, y); const q = k * 4; col[q] = B(t.r); col[q + 1] = B(t.g); col[q + 2] = B(t.b); col[q + 3] = B(t.a); H[k] = t.h; rou[q] = 255; rou[q + 1] = B(t.rough); rou[q + 2] = 0; rou[q + 3] = 255; }
  const kx = ((o.relief ?? 1) * w) / metres[0] / 2, ky = ((o.relief ?? 1) * h) / metres[1] / 2;
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) { const dx = (H[y * w + ((x + 1) % w)] - H[y * w + ((x + w - 1) % w)]) * kx, dy = (H[((y + 1) % h) * w + x] - H[((y + h - 1) % h) * w + x]) * ky, l = 1 / Math.sqrt(dx * dx + dy * dy + 1), q = k * 4; nor[q] = B(-dx * l * 0.5 + 0.5); nor[q + 1] = B(-dy * l * 0.5 + 0.5); nor[q + 2] = B(l * 0.5 + 0.5); nor[q + 3] = 255; }
  const T = (d: Uint8Array, srgb: boolean) => { const q = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, w, h, THREE.RGBAFormat); if (o.repeat !== false) q.wrapS = q.wrapT = THREE.RepeatWrapping; q.magFilter = THREE.LinearFilter; q.minFilter = THREE.LinearMipmapLinearFilter; q.generateMipmaps = true; q.anisotropy = o.anisotropy ?? 8; if (srgb) q.colorSpace = THREE.SRGBColorSpace; q.needsUpdate = true; return q; };
  const s = { map: T(col, true), normalMap: T(nor, false), roughnessMap: T(rou, false), dispose() { s.map.dispose(); s.normalMap.dispose(); s.roughnessMap.dispose(); } }; return s;
}
/** Keep a picture for the life of the page: tracks are left and entered often, and drawing takes a while. */
export const kept = new Map<string, unknown>();
export function keep<T>(key: string, make: () => T): T { let v = kept.get(key) as T | undefined; if (v === undefined) { v = make(); kept.set(key, v); } return v; }
