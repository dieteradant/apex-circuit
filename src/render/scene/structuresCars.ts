import * as THREE from 'three';
import { casts, F, fin, type Finish, Kit, REACH, yard } from './structuresKit';
import type { Stage } from './stage';

/** Road cars that stand about: four bodies, each modelled once from smooth cross-sections and drawn many times in different paint. */
type V3 = [number, number, number]; const PAINT = fin(0xffffff, 0.2, 0.05, { dirt: 0.22 }), GLASS = fin(0x090c0f, 0.05, 0.25, { dirt: 0.1 }), BLACK = fin(0x0b0c0d, 0.7), HUB = fin(0x8d9296, 0.35, 0.6, { dirt: 0.3 }), LAMP = fin(0xdfe6ea, 0.12, 0.2, { dirt: 0.1 }), TAIL = fin(0x6a0808, 0.2), PLATE = fin(0xc9c9c0, 0.5);
interface Shape { /** z, half width, sill and top of the lower body, nose to tail */ low: [number, number, number, number][]; /** z, top, half width of the roof: windscreen foot, its top, .. rear window */ cab: [number, number, number][]; belt: number; axle: number; r: number; /** cells of the cabin that are not glass at the sides */ solid: number[] }
const SHAPES: Shape[] = [
  { low: [[2.24, 0.6, 0.3, 0.52], [2.17, 0.76, 0.2, 0.68], [1.85, 0.86, 0.18, 0.79], [1.1, 0.9, 0.17, 0.9], [0.2, 0.91, 0.17, 0.95], [-1, 0.91, 0.17, 0.98], [-1.75, 0.89, 0.18, 1], [-2.15, 0.8, 0.22, 0.96], [-2.27, 0.66, 0.34, 0.8]], cab: [[1.12, 0.9, 0.7], [0.68, 1.18, 0.66], [0.25, 1.4, 0.58], [-0.35, 1.44, 0.58], [-0.42, 1.44, 0.58], [-0.95, 1.4, 0.57], [-1.3, 1.24, 0.6], [-1.75, 0.99, 0.66]], belt: 0.93, axle: 1.36, r: 0.33, solid: [0, 3, 5, 6] },
  { low: [[1.94, 0.6, 0.32, 0.56], [1.88, 0.75, 0.2, 0.72], [1.6, 0.84, 0.18, 0.84], [0.95, 0.88, 0.17, 0.95], [0.1, 0.89, 0.17, 0.99], [-0.9, 0.89, 0.17, 1.01], [-1.5, 0.87, 0.18, 1.02], [-1.86, 0.8, 0.22, 0.98], [-1.95, 0.7, 0.34, 0.84]], cab: [[1.12, 0.95, 0.7], [0.68, 1.24, 0.65], [0.25, 1.46, 0.58], [-0.35, 1.5, 0.58], [-0.42, 1.5, 0.58], [-1.1, 1.46, 0.57], [-1.5, 1.3, 0.6], [-1.82, 1, 0.68]], belt: 0.98, axle: 1.25, r: 0.32, solid: [0, 3, 5, 6] },
  { low: [[2.26, 0.62, 0.38, 0.68], [2.2, 0.78, 0.26, 0.84], [1.9, 0.88, 0.23, 0.96], [1.1, 0.92, 0.22, 1.04], [0.2, 0.93, 0.22, 1.08], [-1, 0.93, 0.22, 1.09], [-1.8, 0.91, 0.23, 1.1], [-2.17, 0.84, 0.28, 1.06], [-2.26, 0.74, 0.4, 0.9]], cab: [[1.25, 1.04, 0.72], [0.85, 1.34, 0.67], [0.45, 1.6, 0.61], [-0.4, 1.66, 0.62], [-0.48, 1.66, 0.62], [-1.5, 1.63, 0.62], [-1.92, 1.48, 0.64], [-2.16, 1.08, 0.72]], belt: 1.06, axle: 1.36, r: 0.36, solid: [0, 3, 6] },
  { low: [[2.45, 0.66, 0.36, 0.72], [2.38, 0.84, 0.25, 0.95], [2.1, 0.92, 0.22, 1.06], [1.3, 0.95, 0.22, 1.1], [0.2, 0.96, 0.22, 1.1], [-1, 0.96, 0.22, 1.1], [-1.9, 0.96, 0.22, 1.1], [-2.4, 0.94, 0.26, 1.1], [-2.46, 0.9, 0.4, 1.02]], cab: [[1.95, 1.08, 0.78], [1.55, 1.45, 0.76], [1.15, 1.8, 0.72], [0.2, 1.93, 0.74], [0.1, 1.93, 0.74], [-1.6, 1.93, 0.74], [-2.3, 1.9, 0.75], [-2.42, 1.08, 0.86]], belt: 1.08, axle: 1.55, r: 0.34, solid: [0, 3, 4, 5, 6] },
];
/** Skin over a net of points with rounded shading; `paint` says what each field is made of, null leaves it open. */
function skin(k: Kit, net: V3[][], paint: (i: number, j: number) => Finish | null, ao = (_i: number, _j: number) => 1) {
  const I = net.length - 1, J = net[0].length - 1, N = net.map((row, i) => row.map((_, j) => { const a = net[Math.max(i - 1, 0)][j], b = net[Math.min(i + 1, I)][j], c = row[Math.max(j - 1, 0)], d = row[Math.min(j + 1, J)], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], l = Math.hypot(n[0], n[1], n[2]) || 1; return [n[0] / l, n[1] / l, n[2] / l]; }));
  for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) { const f = paint(i, j); if (!f) continue; const v = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([a, b]) => k.vert(...net[a][b], N[a][b][0], N[a][b][1], N[a][b][2], f, undefined, undefined, f.ao * ao(a, b))); k.face(v[0], v[1], v[2], v[3]); }
}
/** Half a cross-section, mirrored: from the left sill over the top to the right one. */
const both = (z: number, h: [number, number][]): V3[] => [...h.map(([x, y]) => [-x, y, z] as V3), ...h.slice(0, -1).reverse().map(([x, y]) => [x, y, z] as V3)];
function shape(kind: number, fine: boolean) {
  const k = new Kit(), s = SHAPES[kind], pick = <T,>(a: T[]) => (fine ? a : a.filter((_, i) => i % 2 === 0 || i === a.length - 1)), L = s.low;
  const low = pick(L).map(([z, w, a, t]) => both(z, fine ? [[w * 0.86, a - 0.03], [w * 0.98, a + 0.1], [w, a + (t - a) * 0.5], [w * 0.975, t - 0.09], [w * 0.88, t], [w * 0.45, t + 0.025], [0, t + 0.03]] : [[w * 0.9, a], [w, a + (t - a) * 0.5], [w * 0.9, t], [0, t + 0.03]])), J = low[0].length;
  skin(k, low, () => PAINT, (_, j) => (j === 0 || j === J - 1 ? 0.35 : 1));
  for (const [z, w, a, t, d] of [[...L[0], 1], [...L[L.length - 1], -1]]) k.quad([-w * d, a, z], [w * d, a, z], [w * d, t, z], [-w * d, t, z], PAINT);
  const cab = s.cab.map(([z, y, w]) => both(z, [[THREE.MathUtils.lerp(0.8, 0.84, kind / 3), s.belt - 0.03], [w + 0.035, Math.max(y - 0.1, s.belt - 0.01)], [w - 0.03, Math.max(y - 0.012, s.belt)], [0, y + 0.02]])), last = s.cab.length - 2;
  skin(k, cab, (i, j) => { const side = j === 0 || j === 5, rim = j === 1 || j === 4; if (side) return s.solid.includes(i) ? (i === 3 ? BLACK : PAINT) : GLASS; if (i < 2) return rim ? PAINT : GLASS; return i >= last - (kind === 3 ? 0 : 1) && !rim ? GLASS : PAINT; });
  for (const q of [-1, 1]) { for (const e of [-s.axle, s.axle]) { const w = 0.9 + (kind > 1 ? 0.03 : 0) - (kind === 1 ? 0.02 : 0); if (fine) k.bar([q * (w + 0.008), s.r + 0.03, e], [q * (w - 0.1), s.r + 0.03, e], s.r * 1.19, BLACK, 14); k.bar([q * (w + 0.018), s.r, e], [q * (w - 0.2), s.r, e], s.r, F.rubber, fine ? 14 : 7); if (fine) { k.bar([q * (w + 0.026), s.r, e], [q * (w - 0.02), s.r, e], s.r * 0.66, HUB, 12); k.bar([q * (w + 0.03), s.r, e], [q * (w - 0.02), s.r, e], s.r * 0.2, BLACK, 7); } }
    const f = L[1], b = L[L.length - 2]; k.quad([q * 0.36 - 0.16, f[3] - 0.17, f[0] + 0.062], [q * 0.36 + 0.16, f[3] - 0.17, f[0] + 0.062], [q * 0.4 + 0.17, f[3] - 0.06, f[0] + 0.02], [q * 0.4 - 0.17, f[3] - 0.06, f[0] + 0.02], LAMP); k.quad([q * 0.55 + 0.15, b[3] - 0.3, b[0] - 0.105], [q * 0.55 - 0.15, b[3] - 0.3, b[0] - 0.105], [q * 0.55 - 0.15, b[3] - 0.09, b[0] - 0.08], [q * 0.55 + 0.15, b[3] - 0.09, b[0] - 0.08], TAIL); if (fine) { k.box(0.17, 0.11, 0.1, q * 0.98, s.belt + 0.02, s.cab[1][0] - 0.05, PAINT); k.box(0.015, 0.025, 0.14, q * 0.925, s.belt - 0.13, -0.35, BLACK); k.box(0.012, 0.012, s.axle * 1.6, q * 0.925, s.belt * 0.5, 0, BLACK); } }
  const f = L[0], b = L[L.length - 1]; k.quad([-0.45, f[2] + 0.02, f[0] + 0.012], [0.45, f[2] + 0.02, f[0] + 0.012], [0.45, f[3] - 0.05, f[0] + 0.012], [-0.45, f[3] - 0.05, f[0] + 0.012], BLACK); for (const [z, d] of [[f[0] + 0.02, 1], [b[0] - 0.012, -1]]) k.quad([-0.26 * d, 0.44, z], [0.26 * d, 0.44, z], [0.26 * d, 0.55, z], [-0.26 * d, 0.55, z], PLATE); k.box(1.6, 0.12, s.axle * 3, 0, 0.16, 0, BLACK);
  return k.geometry();
}

interface Parked { x: number; y: number; z: number; yaw: number; kind: number; color: number }
const lists = new WeakMap<Stage, Parked[]>();
/** Somebody's road car, nose towards +z in the frame of p. kind: 0 saloon, 1 hatchback, 2 tall estate, 3 van. */
export function park(S: Stage, p: { x: number; y: number; z: number; yaw: number }, x: number, y: number, z: number, turn: number, kind: number, color: number) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw); (lists.get(S) ?? lists.set(S, []).get(S)!).push({ x: p.x + x * c + z * s, y: p.y + y, z: p.z - x * s + z * c, yaw: p.yaw + turn, kind, color }); }
export function flushCars(S: Stage) {
  const list = lists.get(S); if (!list) return; lists.delete(S); const cells = new Map<string, Parked[]>(), forms = new Map<string, THREE.BufferGeometry>(), o = new THREE.Object3D(), c = new THREE.Color(), mat = yard(S).mat, fine = S.q.level ? 34 + S.q.level * 16 : 0;
  for (const q of list) { const k = `${Math.floor(q.x / 110)},${Math.floor(q.z / 110)},${q.kind}`; (cells.get(k) ?? cells.set(k, []).get(k)!).push(q); }
  for (const l of cells.values()) for (const near of fine ? [true, false] : [false]) {
    const k = `${l[0].kind}${near}`; let g = forms.get(k); if (!g) { forms.set(k, (g = shape(l[0].kind, near))); S.disposables.push(g); } const im = new THREE.InstancedMesh(g, mat, l.length); l.forEach((q, i) => { o.position.set(q.x, q.y, q.z); o.rotation.y = q.yaw; o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.set(q.color)); }); im.castShadow = S.q.shadows && casts(S); im.receiveShadow = casts(S); S.show(im, near ? fine : REACH.small, near ? undefined : fine || undefined);
  }
}
