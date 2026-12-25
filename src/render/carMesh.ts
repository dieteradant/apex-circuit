import * as THREE from 'three';
import type { V3 } from './carShape';

/** What a piece of a car is made of. Colour, polish and light source are stored per vertex, so one draw call covers every part. */
export interface Stuff { /** sRGB */ c: number; /** 0 mirror .. 1 matt */ r: number; m: number; /** how much open sky it sees, 0..1 */ ao?: number; /** which lamp circuit lights it */ glow?: Glow; /** picture: 0 none, 1 shared atlas, 2 this car's own lettering, 3 honeycomb, 4 slats (3 and 4 drawn by the shader) */ tex?: 0 | 1 | 2 | 3 | 4 }
export enum Glow { none, head, day, tail, brake, turn, plate }
/** Growing triangle mesh. */
export class Mesh {
  p: number[] = []; n: number[] = []; uv: number[] = []; col: number[] = []; mat: number[] = []; ix: number[] = []; private s: [number, number, number, number, number, number, number, number] = [0, 0, 0, 1, 0, 0, 0, 0]; private C = new THREE.Color();
  constructor(/** shape only, no colours: for painted skin */ private bare = false) {}
  get count() { return this.p.length / 3; }
  use(s: Stuff, k = 1) { this.C.set(s.c); const q = (v: number) => Math.sqrt(Math.min(v * k, 1)) * 255; this.s = [q(this.C.r), q(this.C.g), q(this.C.b), (s.ao ?? 1) * 255, s.r * 255, s.m * 255, (s.glow ?? 0) * 20, (s.tex ?? 0) * 60]; return this; }
  v(p: V3, n: V3, u = 0, v = 0) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(u, v); if (this.bare) return this.count - 1; const s = this.s; this.col.push(s[0], s[1], s[2], s[3]); this.mat.push(s[4], s[5], s[6], s[7]); return this.count - 1; }
  tri(a: number, b: number, c: number) { this.ix.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number) { this.ix.push(a, b, c, a, c, d); }
  /** Join a block of nu by nv vertices that starts at `b` (v runs fastest). The front is where du x dv points. */
  net(b: number, nu: number, nv: number) { for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) { const a = b + i * nv + j; this.quad(a, a + nv, a + nv + 1, a + 1); } }
  /** Grid of points with smooth normals worked out from the neighbours. */
  grid(nu: number, nv: number, f: (i: number, j: number) => V3, uv?: (i: number, j: number) => [number, number], flip = false, /** the last column lies on the first */ closed = false) {
    const P: V3[] = [], N: (V3 | null)[] = []; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) P.push(f(i, j)); const b = this.count, sg = flip ? -1 : 1;
    const d = (a: V3, m: V3, c: V3): V3 => { const h0 = Math.hypot(m[0] - a[0], m[1] - a[1], m[2] - a[2]) || 1e-9, h1 = Math.hypot(c[0] - m[0], c[1] - m[1], c[2] - m[2]) || 1e-9, k0 = a === m ? 0 : c === m ? 1 : h1 / h0, k1 = c === m ? 0 : a === m ? 1 : h0 / h1; return [0, 1, 2].map((q) => (m[q] - a[q]) * k0 + (c[q] - m[q]) * k1) as V3; };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const m = P[i * nv + j], u = d(P[(i ? i - 1 : closed ? nu - 2 : 0) * nv + j], m, P[(i < nu - 1 ? i + 1 : closed ? 1 : i) * nv + j]), w = d(P[i * nv + Math.max(j - 1, 0)], m, P[i * nv + Math.min(j + 1, nv - 1)]); let x = u[1] * w[2] - u[2] * w[1], y = u[2] * w[0] - u[0] * w[2], z = u[0] * w[1] - u[1] * w[0]; if (x * x + y * y + z * z < 1e-16) { const q = w[0] || w[1] || w[2] ? P[i * nv + (j ? 0 : nv - 1)] : m; x = (m[0] - q[0]) * sg; y = (m[1] - q[1]) * sg; z = (m[2] - q[2]) * sg; } const l = Math.hypot(x, y, z) * sg; N.push(l ? [x / l, y / l, z / l] : null); }
    // Where a whole edge of the grid shrinks to a point or a line there is no slope to measure: such a corner takes the direction of the nearest ones that have it. A shader cannot do anything with a normal of no length
    const lean = (i: number, j: number): V3 => { for (let k = 1; k < Math.max(nu, nv); k++) { const s: V3 = [0, 0, 0]; for (const [a, c] of [[i - k, j], [i + k, j], [i, j - k], [i, j + k]]) { const n = a >= 0 && a < nu && c >= 0 && c < nv ? N[a * nv + c] : null; if (n) for (let q = 0; q < 3; q++) s[q] += n[q]; } const l = Math.hypot(...s); if (l > 0.1) return [s[0] / l, s[1] / l, s[2] / l]; } return [0, 1, 0]; };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const t = uv?.(i, j) ?? [0, 0]; this.v(P[i * nv + j], N[i * nv + j] ?? lean(i, j), t[0], t[1]); }
    for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) { const a = b + i * nv + j; if (flip) this.quad(a, a + 1, a + nv + 1, a + nv); else this.quad(a, a + nv, a + nv + 1, a + 1); }
  }
  /** Flat polygon (convex or star-shaped about its middle), given anticlockwise as seen from the front. */
  fan(pts: V3[], uv?: (p: V3, i: number) => [number, number]) { const c: V3 = [0, 0, 0]; for (const p of pts) for (let q = 0; q < 3; q++) c[q] += p[q] / pts.length; let nx = 0, ny = 0, nz = 0; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }); const l = Math.hypot(nx, ny, nz) || 1, n: V3 = [nx / l, ny / l, nz / l], T = (p: V3, i: number) => uv?.(p, i) ?? [0, 0], m = this.v(c, n, ...T(c, -1)), b = this.count; pts.forEach((p, i) => this.v(p, n, ...T(p, i))); pts.forEach((_, i) => this.tri(m, b + i, b + ((i + 1) % pts.length))); }
  /** Any three.js geometry. */
  geo(g: THREE.BufferGeometry, keepUv = false) { const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, b = this.count; for (let i = 0; i < p.count; i++) this.v([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], keepUv ? t.getX(i) : 0, keepUv ? t.getY(i) : 0); const x = g.index; if (x) for (let i = 0; i < x.count; i++) this.ix.push(b + x.getX(i)); else for (let i = 0; i < p.count; i++) this.ix.push(b + i); g.dispose(); }
  /** Box with chamfered edges: w along x, h along y, d along z, then turned and moved. */
  box(w: number, h: number, d: number, at: V3, rot: V3 = [0, 0, 0], ch = 0.004) {
    const e = Math.min(ch, w * 0.45, h * 0.45, d * 0.45), X = w / 2, Y = h / 2, Z = d / 2, m = E.set(rot[0], rot[1], rot[2]), M = MX.makeRotationFromEuler(m), put = (x: number, y: number, z: number, n: V3) => { const p = A.set(x, y, z).applyMatrix4(M), q = B.set(...n).applyMatrix4(M); return this.v([p.x + at[0], p.y + at[1], p.z + at[2]], [q.x, q.y, q.z]); };
    for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) { const H = [X, Y, Z], o = [(ax + 1) % 3, (ax + 2) % 3], q: number[] = []; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0], n = [0, 0, 0]; p[ax] = s * H[ax]; p[o[0]] = a * (H[o[0]] - e); p[o[1]] = b * (H[o[1]] - e); n[ax] = s; q.push(put(p[0], p[1], p[2], n as V3)); } if (s > 0) this.quad(q[0], q[1], q[2], q[3]); else this.quad(q[3], q[2], q[1], q[0]); }
    if (e < 1e-4) return;
    for (let ax = 0; ax < 3; ax++) { const a = (ax + 1) % 3, b = (ax + 2) % 3, H = [X, Y, Z]; for (const sa of [1, -1]) for (const sb of [1, -1]) { const q: number[] = []; for (const [t, k] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const p = [0, 0, 0], n = [0, 0, 0]; p[ax] = t * (H[ax] - e); p[a] = sa * (H[a] - (k ? e : 0)); p[b] = sb * (H[b] - (k ? 0 : e)); n[a] = sa * 0.707; n[b] = sb * 0.707; q.push(put(p[0], p[1], p[2], n as V3)); } if (sa * sb > 0) this.quad(q[0], q[3], q[2], q[1]); else this.quad(q[0], q[1], q[2], q[3]); } }
  }
  /** Shape turned about an axis. Profile points are [radius, distance along the axis]; `at` and `dir` place it. */
  turned(prof: [number, number][], at: V3, dir: V3, seg = 16, uv?: (i: number, j: number) => [number, number], flip = false) {
    const z = A.set(...dir).normalize(), x = Math.abs(z.y) > 0.9 ? B.set(1, 0, 0) : B.set(0, 1, 0).cross(z).normalize(), y = C3.copy(z).cross(x), X: V3 = [x.x, x.y, x.z], Y: V3 = [y.x, y.y, y.z], Z: V3 = [z.x, z.y, z.z];
    this.grid(seg + 1, prof.length, (i, j) => { const t = (i / seg) * Math.PI * 2, [r, h] = prof[j], c = Math.cos(t) * Math.max(r, 1e-4), s = Math.sin(t) * Math.max(r, 1e-4); return [at[0] + X[0] * c + Y[0] * s + Z[0] * h, at[1] + X[1] * c + Y[1] * s + Z[1] * h, at[2] + X[2] * c + Y[2] * s + Z[2] * h]; }, uv, flip, true);
  }
  /** Round bar along a path. */
  tube(path: V3[], r: number, seg = 8, closed = false) { const c = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)), closed, 'catmullrom', 0.3); this.geo(new THREE.TubeGeometry(c, Math.max(path.length * 3, 4), r, seg, closed)); }
  /** Add the other half of the car. */
  mirror(from = 0, ixFrom = 0) { const n = this.count, d = n - from; for (let i = from; i < n; i++) { this.p.push(-this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]); this.n.push(-this.n[i * 3], this.n[i * 3 + 1], this.n[i * 3 + 2]); this.uv.push(this.uv[i * 2], this.uv[i * 2 + 1]); if (!this.bare) for (let q = 0; q < 4; q++) { this.col.push(this.col[i * 4 + q]); this.mat.push(this.mat[i * 4 + q]); } } const m = this.ix.length; for (let i = ixFrom; i < m; i += 3) this.ix.push(this.ix[i] + d, this.ix[i + 2] + d, this.ix[i + 1] + d); }
  /** Another mesh, as it is. */
  add(o: Mesh) { const n = this.count; for (const k of ['p', 'n', 'uv', 'col', 'mat'] as const) { if (this.bare && (k === 'col' || k === 'mat')) continue; const a = this[k], b = o[k]; for (let i = 0; i < b.length; i++) a.push(b[i]); } for (let i = 0; i < o.ix.length; i++) this.ix.push(o.ix[i] + n); }
  /** `skin` meshes carry only map coordinates; others also colour and material. */
  build(skin: boolean): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = new Int8Array(this.count * 4); for (let i = 0; i < this.count; i++) for (let q = 0; q < 3; q++) n[i * 4 + q] = Math.round(this.n[i * 3 + q] * 127); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', skin ? new THREE.Float32BufferAttribute(this.n, 3) : new THREE.BufferAttribute(n, 4, true)); g.setAttribute('chart', new THREE.Float32BufferAttribute(this.uv, 2));
    if (!skin) { const B8 = (a: number[]) => new THREE.BufferAttribute(new Uint8Array(a.map((v) => Math.max(0, Math.min(255, Math.round(v))))), 4, true); g.setAttribute('aCol', B8(this.col)); g.setAttribute('aMat', B8(this.mat)); } g.setIndex(this.ix); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
/** One geometry from a base and copies of others, each moved to `at` and, with `back`, turned half round. All must come from Mesh.build(false). */
export function join(base: THREE.BufferGeometry, more: { g: THREE.BufferGeometry; at: V3; back: boolean }[]): THREE.BufferGeometry {
  const all = [{ g: base, at: [0, 0, 0] as V3, back: false }, ...more], out = new THREE.BufferGeometry(), total = all.reduce((n, a) => n + a.g.attributes.position.count, 0), ix: number[] = [];
  for (const k of ['position', 'normal', 'chart', 'aCol', 'aMat']) { const a0 = base.attributes[k], size = a0.itemSize, d = new (a0.array.constructor as new (n: number) => THREE.TypedArray)(total * size); let o = 0; for (const { g, at, back } of all) { const a = g.attributes[k].array; d.set(a, o); if (k === 'position' || (k === 'normal' && back)) for (let i = o; i < o + a.length; i += size) for (let q = 0; q < 3; q++) d[i + q] = (back && q !== 1 ? -d[i + q] : d[i + q]) + (k === 'position' ? at[q] : 0); o += a.length; } out.setAttribute(k, new THREE.BufferAttribute(d, size, a0.normalized)); }
  let b = 0; for (const { g } of all) { const x = g.index!; for (let i = 0; i < x.count; i++) ix.push(b + x.getX(i)); b += g.attributes.position.count; } out.setIndex(ix); out.computeBoundingSphere(); out.computeBoundingBox(); return out;
}
const A = new THREE.Vector3(), B = new THREE.Vector3(), C3 = new THREE.Vector3(), E = new THREE.Euler(), MX = new THREE.Matrix4();
