import * as THREE from 'three';
import { clamp, lerp, Rng, smoothstep, TAU } from '../../core/math';
import { keep, kept, surface, tileFbm, tileNoise, type Surface } from '../texgen';
import { photographTwig } from './natureTwig';

/**
 * Pictures for everything that grows: one atlas of 4 x 4 twigs and boughs (natureTwig), a second picture with the way each leaf
 * faces and the light it gets, plus seamless bark and wave relief. Names in A are twigs of a good metre, in B boughs twice as long.
 */
export const CELL = { oakA: 0, oakB: 1, birchA: 2, birchB: 3, limeA: 4, limeB: 5, poplar: 6, shrub: 7, spruceTop: 8, spruceHang: 9, pineA: 10, palm: 12, cypress: 13, fern: 14, bark: 15 } as const;
export type Cell = keyof typeof CELL;
export const BARKS = ['oak', 'birch', 'pine', 'palm'] as const; export type Bark = (typeof BARKS)[number];
/** Corner and size of a cell in uv, with a margin so mip-maps do not leak between neighbours. v runs up, from the stalk to the tip. */
export const cellRect = (c: number): [number, number, number] => [(c % 4) / 4 + 0.004, 1 - (Math.floor(c / 4) + 1) / 4 + 0.004, 0.242];

type RGB = [number, number, number];
const N = 2048, S = 512, A = 1024;
export interface Leaves { map: THREE.DataTexture; aux: THREE.DataTexture }
const drawn = new Set<Cell>();
/** Photographs show the near models, whose trunks have a bark of their own, so who only takes photographs can do without the atlas's. */
export const skipBark = () => drawn.add('bark');
/** Pictures of one cell, ready to be laid into the atlas row by row: a twig photographed leaf by leaf, or strips of every bark. */
export const cellPicture = (c: Cell): Uint8Array[] => keep('nature:cell:' + c, () => {
  if (c !== 'bark') return photographTwig(c, S);
  const m = new Uint8Array(S * S * 4), a = new Uint8Array((S / 2) ** 2 * 4); BARKS.forEach((k, i) => { const src = bark(k).map.image, d = src.data as Uint8Array; for (let y = 0; y < S; y++) for (let x = 0; x < 128; x++) { const q = ((((y * src.height) >> 8) % src.height) * src.width + ((x * src.width) >> 7)) * 4; m.set([d[q], d[q + 1], d[q + 2], 255], (y * S + x + i * 128) * 4); } }); for (let i = 0; i < a.length; i += 4) a.set([128, 128, 255, 0], i); return [m, a];
});
/** The leaf atlas, with at least these cells drawn. Cells are added as landscapes first need them. */
export function leaves(need: Iterable<Cell> = []): Leaves {
  const L = keep('nature:leaves', () => { const T = (n: number, srgb: boolean) => { const t = new THREE.DataTexture(new Uint8Array(n * n * 4), n, n, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }; return { map: T(N, true), aux: T(A, false) }; });
  for (const c of need) {
    if (drawn.has(c)) continue; drawn.add(c); const k = CELL[c], pic = cellPicture(c); kept.delete('nature:cell:' + c); // from here on it lives in the atlas
    [L.map, L.aux].forEach((t, i) => { const W = t.image.width, n = W / 4, out = t.image.data as Uint8Array; for (let y = 0; y < n; y++) out.set(pic[i].subarray(y * n * 4, (y + 1) * n * 4), ((W - Math.floor(k / 4) * n - n + y) * W + (k % 4) * n) * 4); t.needsUpdate = true; });
  }
  return L;
}

/** Seamless bark, u round the trunk and v up it. */
export const bark = (k: Bark): Surface => keep('nature:bark:' + k, () => surface(k === 'oak' || k === 'pine' ? 192 : 128, k === 'oak' || k === 'pine' ? 384 : 256, [0.9, 1.8], (u, v, o) => {
  const n = tileFbm(u, v, 6, 4, 3, 12), fine = tileFbm(u, v, 40, 2, 8, 40);
  if (k === 'birch') { const w = tileNoise(u * 5, v * 44, 5, 44, 2), dash = smoothstep(0.66, 0.78, w) * smoothstep(0.35, 0.6, tileNoise(u * 9 + 0.5, v * 13, 9, 13, 4)), scar = smoothstep(0.7, 0.8, tileFbm(u, v, 4, 3, 21, 5)), d = Math.max(dash, scar), g = 0.68 + 0.16 * n + 0.05 * fine; o.r = lerp(g, 0.14, d); o.g = lerp(g * 0.97, 0.12, d); o.b = lerp(g * 0.9, 0.1, d); o.h = -0.006 * d + 0.002 * n; o.rough = 0.8; return; }
  if (k === 'palm') { // scars of old fronds: broad diamonds in a spiral, each a torn lip over dark fibre
    const wob = 0.5 * (n - 0.5), a = (((u * 8 + v * 11 + wob) % 1) + 1) % 1, b = (((v * 11 - u * 8 + wob) % 1) + 1) % 1, seam = smoothstep(0.02, 0.2, Math.min(a, b, 1 - a, 1 - b)), lip = smoothstep(0.25, 1, (a + b) / 2) * seam, thread = tileNoise(u * 70, v * 9, 70, 9, 5), g = 0.23 + (0.12 + 0.12 * n) * seam * (0.5 + 0.7 * lip) + 0.12 * (thread - 0.5) + 0.08 * (fine - 0.5), dry = 0.5 + 0.5 * n;
    o.r = g * lerp(1.12, 1.24, dry); o.g = g * 1.05; o.b = g * lerp(0.95, 0.84, dry); o.h = 0.04 * lip + 0.02 * seam + 0.008 * thread; o.rough = 0.95; return; }
  // Furrows and flakes that run up the trunk: ridged noises of three sizes, stretched and bent
  const pine = k === 'pine', wu = u + 0.09 * (tileFbm(u, v, 5, 3, 11, 5) - 0.5), wv = v + 0.05 * (n - 0.5), rn = (cu: number, cv: number, sd: number) => Math.abs(2 * tileNoise(((wu % 1) + 1) * cu, ((wv % 1) + 1) * cv, cu, cv, sd) - 1), id = tileNoise(u * 7, v * 9, 7, 9, 3);
  const h = clamp((rn(pine ? 9 : 13, 3, 6) * 0.5 + rn(21, pine ? 9 : 6, 9) * 0.32 + rn(43, 19, 4) * 0.18) * 1.35 * (0.7 + 0.6 * n) + 0.16 * (fine - 0.5), 0, 1);
  const base: RGB = pine ? [lerp(0.47, 0.56, id), lerp(0.345, 0.385, id), 0.255] : [0.37, 0.34, 0.295], m = pine ? 0.62 + 0.5 * h : 0.38 + 0.86 * h, moss = k === 'oak' ? smoothstep(0.55, 0.75, tileFbm(u, v, 3, 3, 31, 4)) * 0.4 : 0;
  const dull = (1 - h) * 0.6, mean = (base[0] + base[1] + base[2]) / 3; for (let i = 0; i < 3; i++) base[i] = lerp(base[i], mean, dull);
  o.r = lerp(base[0] * m, 0.25 * m, moss); o.g = lerp(base[1] * m, 0.32 * m, moss); o.b = lerp(base[2] * m, 0.14 * m, moss); o.h = 0.03 * h; o.rough = 0.95;
}, { anisotropy: 4 }));

/** Relief of a wind-blown sea, 24 m a repeat: crests are sharper than troughs. */
export const waves = (): THREE.DataTexture => keep('nature:waves', () => {
  const n = 256, H = new Float32Array(n * n), d = new Uint8Array(n * n * 4), r = new Rng('waves'), W: [number, number, number, number][] = [];
  for (let i = 0; i < 26; i++) { const k = Math.round(lerp(2, 20, (i / 26) ** 1.4)), a = r.range(-1.25, 1.25), kx = Math.round(k * Math.cos(a)), ky = Math.round(k * Math.sin(a)); W.push([kx, ky, r.range(0, TAU), 0.75 / Math.pow(Math.max(1, Math.hypot(kx, ky)), 1.15)]); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let h = 0; for (const [kx, ky, p, a] of W) { const s = 0.5 + 0.5 * Math.sin((TAU * (kx * x + ky * y)) / n + p); h += a * s * s; } H[y * n + x] = h; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = (y * n + x) * 4, g = (24 / n) * 2, dx = (H[y * n + ((x + 1) % n)] - H[y * n + ((x + n - 1) % n)]) / g, dy = (H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x]) / g; d[q] = clamp(dx * 0.5 + 0.5, 0, 1) * 255; d[q + 1] = clamp(dy * 0.5 + 0.5, 0, 1) * 255; d[q + 2] = clamp(H[y * n + x] / 3, 0, 1) * 255; d[q + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
});
