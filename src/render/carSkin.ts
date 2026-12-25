import { lerp } from '../core/math';
import { CarMask, type Chart, type P2 } from './carMask';
import { Mesh } from './carMesh';
import { ROW, TAG, type BodySurface, type V3 } from './carShape';

/** Turns the finished surface of a body into meshes: the painted skin with its rolled wheel arches, the panes behind its openings, and patches that follow it. */
const CHARTS: Chart[] = ['side', 'top', 'nose', 'tail'], NOT_BODY = TAG.ghost;
export const chartAt = (c: Chart, p: ArrayLike<number>, i = 0): P2 => (c === 'side' ? CarMask.uv(c, p[i + 2], p[i + 1]) : c === 'top' ? CarMask.uv(c, p[i + 2], p[i]) : CarMask.uv(c, p[i], p[i + 1]));
/** Far cars are drawn from the cage itself, its corners moved out onto the finished surface. */
export function buildSkin(S: BodySurface, fine: boolean, mask: CarMask): Mesh {
  const m = new Mesh(true), s = S.skin, net = fine ? { f: s.f, tag: s.tag } : s.coarse[0], own = new Map<number, number>(), seen = new Int32Array(s.of.length).fill(-1), P = fine ? s.p : null;
  const vert = (c: number, h: number) => { const k = c * 4 + h; let i = own.get(k); if (i === undefined) { const a = P ? c * 3 : s.of[c] * 3, q = P ?? s.at; i = m.v([q[a], q[a + 1], q[a + 2]], [s.n[c * 3], s.n[c * 3 + 1], s.n[c * 3 + 2]], ...chartAt(CHARTS[h], q, a)); own.set(k, i); seen[c] = h; } return i; };
  for (let i = 0; i < net.tag.length; i++) { if (net.tag[i] & NOT_BODY) continue; const h = net.tag[i] & 3, q = [0, 1, 2, 3].map((k) => vert(s.c[fine ? i * 4 + k : 16 * (i * 4 + k)], h)); if (!fine || mask.side(q.map((v): P2 => [m.uv[v * 2], m.uv[v * 2 + 1]]), reach(m, q)) < 1) m.quad(q[0], q[1], q[2], q[3]); } // nothing is drawn where glass or lamps will show
  if (fine) for (let i = 0; i < s.bevel.length; i += 4) { const q = [0, 1, 2, 3].map((k) => s.bevel[i + k]), h = q.map((c) => seen[c]); if (h.includes(-1)) continue; const [a, b, c, d] = q.map((v) => vert(v, h[0])); for (const [x, y, z] of c === d ? [[a, b, c]] : [[a, b, c], [a, c, d]]) if (faces(m, x, y, z)) m.tri(x, y, z); else m.tri(x, z, y); }
  if (fine) for (const [ax, id] of [[S.axF, ROW.archF], [S.axR, ROW.archR]] as const) archLip(S, m, ax, id);
  m.mirror(); return m;
}
/** Half the longest diagonal of a face. */
const reach = (m: Mesh, q: number[]) => { const p = m.p, l = (a: number, b: number) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]) / 2; return Math.max(l(q[0], q[2]), l(q[1], q[3])); };
/** Whether a triangle shows its front on the side its normals point to: where a line folds tightly, the strip along it can turn over. */
function faces(m: Mesh, a: number, b: number, c: number): boolean { const p = m.p, n = m.n, e = (i: number, q: number) => p[i * 3 + q] - p[a * 3 + q], N = (q: number) => n[a * 3 + q] + n[b * 3 + q] + n[c * 3 + q]; return (e(b, 1) * e(c, 2) - e(b, 2) * e(c, 1)) * N(0) + (e(b, 2) * e(c, 0) - e(b, 0) * e(c, 2)) * N(1) + (e(b, 0) * e(c, 1) - e(b, 1) * e(c, 0)) * N(2) >= 0; }
/** The edge of a wheel arch is folded inwards round a small radius; behind the fold it is black. */
function archLip(S: BodySurface, m: Mesh, ax: number, id: number) {
  const path = S.line(id), deep = S.wheelFace(ax) - 0.05, b = m.count; if (path[0][2] < path[path.length - 1][2]) path.reverse();
  for (const p of path) { const a = p[1] > S.rim ? Math.atan2(p[1] - S.rim, p[2] - ax) : p[2] > ax ? 0 : Math.PI, r: V3 = [0, -Math.sin(a), -Math.cos(a)], uv = chartAt('side', p), dark = CarMask.uv('side', 0, 0.01); for (const [dx, dr, w, t] of [[0, 0, 0, uv], [-0.0012, 0.003, 0.4, uv], [-0.005, 0.006, 0.8, uv], [-0.011, 0.007, 1, uv], [-0.022, 0.007, 1, uv], [-0.022, 0.007, 1, dark], [-1, 0.007, 1, dark]] as const) { const nx = 1 - w; m.v([dx < -0.5 ? Math.min(deep, p[0] - 0.02) : p[0] + dx, p[1] + r[1] * dr, p[2] + r[2] * dr], [nx, r[1] * w, r[2] * w], t[0], t[1]); } }
  m.net(b, path.length, 7);
}
/** The panes, set in behind the skin. Tint in use. Their map coordinates say where on the glass: 1 + place round the car (0 windscreen, 1 front door, 2 behind it, 3 rear screen), height 0..1. */
export function addPanes(S: BodySurface, m: Mesh, fine: boolean, mask: CarMask, /** opacity behind the front doors */ rear: number, /** where they end */ split: number, back = 0.013) {
  const s = S.skin, net = fine ? { f: s.f, tag: s.tag } : s.coarse[0], own = new Map<number, number>(), foot = S.line(ROW.foot), head = S.line(ROW.head), rf = S.line(ROW.rearFoot), rh = S.line(ROW.rearHead);
  const vert = (c: number, kind: number) => { const k = c * 4 + kind; let i = own.get(k); if (i !== undefined) return i; const a = s.of[c] * 3, n: V3 = [s.n[c * 3], s.n[c * 3 + 1], s.n[c * 3 + 2]], p: V3 = [s.at[a] - n[0] * back, s.at[a + 1] - n[1] * back, s.at[a + 2] - n[2] * back], [lo, hi] = kind === 2 ? [rf[0][1], rh[0][1]] : [foot[0][1], head[0][1]], behind = kind === 2 || (kind === 1 && p[2] < split);
    i = m.v([Math.max(p[0], 0), p[1], p[2]], n, kind === 0 ? 1.3 : kind === 2 ? 3.7 : p[2] < split ? 2.8 : 2.1, (p[1] - lo) / Math.max(hi - lo, 0.1)); if (behind) m.col[i * 4 + 3] = rear * 255; own.set(k, i); return i; };
  for (let i = 0; i < net.tag.length; i++) { const t = net.tag[i]; if (t & NOT_BODY || !(t & (TAG.front | TAG.pane | TAG.back))) continue; const kind = t & TAG.front ? 0 : t & TAG.pane ? 1 : 2, q = [0, 1, 2, 3].map((k) => vert(s.c[fine ? i * 4 + k : 16 * (i * 4 + k)], kind)); if (!fine || mask.side(q.map((v) => chartAt(CHARTS[t & 3], m.p, v * 3)), reach(m, q)) > -1) m.quad(q[0], q[1], q[2], q[3]); }
}
/** Point on the lower body, `a` metres round from the middle of the nose or tail, sunk by `d`. A negative `a` lies on the car's right. */
export function onBelt(S: BodySurface, a: number, y: number, rear: boolean, d = 0): V3 { const h = S.on(a, y, rear); return [h.p[0] - h.n[0] * d, h.p[1] - h.n[1] * d, h.p[2] - h.n[2] * d]; }
/** Patch of the lower body between two distances and two heights (heights may vary along it). */
export function beltPatch(S: BodySurface, m: Mesh, a0: number, a1: number, y0: (a: number) => number, y1: (a: number) => number, rear: boolean, d: number, na: number, ny: number, uv?: (i: number, j: number) => P2) {
  const base = m.count; for (let i = 0; i <= na; i++) { const a = lerp(a0, a1, i / na); for (let j = 0; j <= ny; j++) { const { p, n } = S.on(a, lerp(y0(a), y1(a), j / ny), rear), t = uv?.(i, j) ?? [0, 0]; m.v([p[0] - n[0] * d, p[1] - n[1] * d, p[2] - n[2] * d], n, t[0], t[1]); } }
  if (rear) for (let i = 0; i < na; i++) for (let j = 0; j < ny; j++) { const v = base + i * (ny + 1) + j; m.quad(v, v + 1, v + ny + 2, v + ny + 1); } else m.net(base, na + 1, ny + 1);
}
/** Break long edges so that a shape bends with the body. */
export function dense(p: P2[], step = 0.04): P2[] { const o: P2[] = []; p.forEach((a, i) => { const b = p[(i + 1) % p.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) o.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); }); return o; }
