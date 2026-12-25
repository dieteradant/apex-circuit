import * as THREE from 'three';
import { clamp, lerp, Rng, TAU } from '../../core/math';
import type { Cell } from './natureTex';

/**
 * Twigs and boughs built leaf by leaf in three dimensions and photographed from above: leaves that overlap, turn their edges and show their undersides,
 * needles set round a shoot, brown wood between them. A picture is 1 wide and 1 high, with the stalk at the bottom centre; the viewer looks down on z.
 */
type RGB = [number, number, number];
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Z = V(0, 0, 1), WOOD: RGB = [0.1, 0.074, 0.052];

/** One leaf, 1 long (y) and 1 wide, folded along its rib and bent back at the tip. `w` = half its width from stalk to tip. */
function blade(w: (t: number) => number, n: number, fold = 0.35, bend = 0.3): THREE.BufferGeometry {
  const p: number[] = [], uv: number[] = [], ix: number[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, h = Math.max(0, w(t)); for (const s of [-1, 0, 1]) { p.push(s * h, t, Math.abs(s) * h * fold - bend * t * t); uv.push(s, t); } if (i < n) for (const c of [0, 1]) { const a = i * 3 + c; ix.push(a, a + 1, a + 4, a, a + 4, a + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
/** A shoot along y, 1 long, with needles that reach 1 out from it; they lean to the tip, where they close up. */
function brush(n: number, thick: number, lean: [number, number]): THREE.BufferGeometry {
  const r = new Rng('brush' + n), p: number[] = [], uv: number[] = [], nor: number[] = [], ix: number[] = [];
  for (let i = 0; i < n; i++) { const t = i / n, a = i * 2.39996, e = lerp(lean[0], lean[1], t) + r.range(-0.15, 0.15), l = r.range(0.8, 1.1), c = Math.cos(a), s = Math.sin(a), k = p.length / 3, x = Math.sin(e) * l, y = Math.cos(e) * l, w = thick; p.push(-s * w, t, c * w, s * w, t, -c * w, c * x, t + y * 0.12, s * x); for (const q of [0, 0, 1]) { nor.push(c * 0.8 - s * 0.3, 0.3, s * 0.8 + c * 0.3); uv.push(0.5, q); } ix.push(k, k + 1, k + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g;
}
const SHAPES = {
  oak: () => blade((t) => 0.5 * Math.pow(Math.sin(Math.PI * Math.pow(t, 1.3)), 0.75) * (0.76 + 0.24 * Math.cos(t * TAU * 3.6 + 0.6)), 14),
  maple: () => blade((t) => { const k = [0.05, 0.62, 0.34, 0.5, 0.86, 0.3, 0.26, 0.34, 0.12, 0], q = t * 9, i = Math.min(8, Math.floor(q)); return 0.62 * lerp(k[i], k[i + 1], q - i); }, 9, 0.25),
  heart: () => blade((t) => 0.52 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.52)), 0.8) * (1 - 0.25 * t), 9),
  oval: () => blade((t) => 0.5 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.9)), 0.9), 7),
  strap: () => blade((t) => 0.5 * Math.min(1, t * 14) * Math.pow(1 - t, 0.6), 7, 0.5, 0.16),
  spruce: () => brush(64, 0.075, [1.15, 0.8]), pine: () => brush(46, 0.02, [1, 0.7]), pineTip: () => brush(60, 0.02, [0.8, 0.05]), scale: () => brush(40, 0.22, [0.75, 0.5]),
  stick: () => { const g = new THREE.CylinderGeometry(0.7, 1, 1, 5, 1, true); g.translate(0, 0.5, 0); return g; },
};
type Part = keyof typeof SHAPES;

class Twig {
  parts = new Map<Part, { m: number[]; c: number[] }>();
  constructor(readonly r: Rng) {}
  /** Lay a part from `at` along `dir`, its upper side to `up`. */
  put(part: Part, at: V3, dir: V3, up: V3, wid: number, len: number, thick: number, c: RGB, k = 1) {
    const q = this.parts.get(part) ?? this.parts.set(part, { m: [], c: [] }).get(part)!, d = dir.clone().normalize(), s = V().crossVectors(d, up).normalize(), u = V().crossVectors(s, d);
    q.m.push(s.x * wid, s.y * wid, s.z * wid, 0, d.x * len, d.y * len, d.z * len, 0, u.x * thick, u.y * thick, u.z * thick, 0, at.x, at.y, at.z, 1); q.c.push(c[0] * k, c[1] * k, c[2] * k);
  }
  stick(a: V3, b: V3, w: number, c: RGB = WOOD) { const d = b.clone().sub(a); this.put('stick', a, d, Math.abs(d.z) > 0.9 * d.length() ? V(1) : Z, w, d.length() * 1.04, w, c, this.r.range(0.7, 1.2)); }
  /** One leaf: its own tilt, size and tone; a few are yellow or browned. */
  leaf(part: Part, at: V3, dir: V3, len: number, wid: number, c: RGB, tilt = 0.6) {
    const r = this.r, l = len * r.range(0.65, 1.12), up = V(r.range(-tilt, tilt), r.range(-tilt, tilt), 1), old = r.next(), hue = r.range(-1, 1), k = r.range(0.72, 1.25);
    this.put(part, at, dir, up, wid * (l / len) * r.range(0.8, 1.05), l, l * r.range(-0.3, 1), old < 0.025 ? [0.17, 0.13, 0.03] : [c[0] * (1 + hue * 0.16), c[1], c[2] * (1 - hue * 0.12)], old < 0.025 ? 0.8 : k);
  }
  dispose() { this.parts.clear(); }
}
const turn = (d: V3, a: number, z: number) => V(d.x * Math.cos(a) - d.y * Math.sin(a), d.x * Math.sin(a) + d.y * Math.cos(a), z).normalize();
const inside = (p: V3) => Math.abs(p.x) < 0.468 && p.y > 0 && p.y < 0.968;

interface Habit { leaf: Part; len: number; wid: number; c: RGB; /** between leaves on a shoot */ gap: number; /** between side shoots, their length as a share of the parent's, and their angle */ step: number; share: number; angle: number; /** how often shoots fork */ forks: number; /** bend towards the foot of the picture */ droop?: number; /** height of the shoots over and under the plane of the picture */ deep?: number; tilt?: number; needle?: boolean; /** bare start of a shoot */ bare?: number }
/** A shoot that wanders, forks and carries leaves (or is a needle brush itself). Each has its own tone: from afar, when single leaves melt together, that is what keeps a crown from turning smooth. */
function shoot(T: Twig, h: Habit, from: V3, dir: V3, len: number, order = 0) {
  const r = T.r, n = Math.max(2, Math.round(len / 0.03)), s = len / n, p = from.clone(), d = dir.clone().normalize(), w = (0.0012 + 0.0065 * Math.sqrt(len) * (order ? 0.55 : 1)) * (h.needle ? 0.6 : 1); let side = r.next() < 0.5 ? 1 : -1, next = len * (h.bare ?? 0.1) * r.range(0.5, 1.2) + (order ? 0.01 : 0.05), leaf = order < h.forks ? len * 0.45 : 0.008;
  for (let i = 0; i < n; i++) {
    const t = i / n, a = p.clone(); d.x += r.range(-1, 1) * 0.07; d.y += r.range(-1, 1) * 0.05 - (h.droop ?? 0) * 0.05; d.z += r.range(-1, 1) * 0.06 - p.z * 0.25; d.normalize(); p.addScaledVector(d, s); if (!inside(p)) return;
    T.stick(a, p, w * (1 - 0.75 * t));
    if (h.needle && (h.leaf === 'pine' ? order === h.forks || t > 0.75 : order || t > 0.25)) T.put(h.leaf, a, d, turn(d, 1.57, r.range(0.4, 1)), h.len, s * 1.15, h.len, h.c, r.range(0.7, 1.25) * (0.86 + 0.3 * t));
    for (; order < h.forks && next < (i + 1) * s; next += h.step * (order ? 0.8 : 1) * r.range(0.6, 1.4), side = -side) { const l = (order ? len : 1) * h.share * (1 - 0.72 * Math.pow(next / len, 1.3)) * r.range(0.55, 1.15); if (l > 0.02) { const k = h.needle ? r.range(0.8, 1.2) : r.range(0.55, 1.4); shoot(T, { ...h, c: [h.c[0] * k, h.c[1] * k, h.c[2] * k] }, a, turn(d, side * h.angle * r.range(0.7, 1.25), r.range(-1, 1) * (h.deep ?? 0.4)), l, order + 1); } }
    if (!h.needle) for (; leaf < (i + 1) * s; leaf += h.gap * r.range(0.55, 1.45), side = -side) { const q = a.clone().lerp(p, (leaf - i * s) / s), e = turn(d, side * r.range(0.45, 1.35), r.range(-0.45, 0.25)); q.addScaledVector(e, h.len * 0.12); if (inside(q.clone().addScaledVector(e, h.len))) T.leaf(h.leaf, q, e, h.len, h.wid, h.c, h.tilt); }
  }
  if (h.needle) T.put(h.leaf === 'pine' ? 'pineTip' : h.leaf, p.clone().addScaledVector(d, -s * 0.4), d, Z, h.len * 0.85, s * 1.6, h.len * 0.85, h.c, 1.15); else if (inside(p.clone().addScaledVector(d, h.len))) for (const e of [-0.5, 0.1, 0.55]) T.leaf(h.leaf, p, turn(d, e, r.range(-0.3, 0.2)), h.len, h.wid, h.c, h.tilt);
}
const fan = (T: Twig, h: Habit, n: number, wide: number, len: number) => { for (let i = 0; i < n; i++) { const f = n > 1 ? (i / (n - 1)) * 2 - 1 : 0; shoot(T, h, V(f * 0.02, 0, 0), V(Math.sin(f * wide), Math.cos(f * wide), T.r.range(-0.25, 0.25)), len * (1 - 0.22 * Math.abs(f)) * T.r.range(0.72, 1.05)); } };
/** Twigs that hang from the top edge. */
const hanging = (T: Twig, h: Habit, n: number) => { for (let i = 0; i < n; i++) { const x = T.r.range(-0.4, 0.4), l = T.r.range(0.2, 0.95) * (1 - Math.abs(x) * 0.6); shoot(T, h, V(x * 0.9, 0.96 - 0.4 * T.r.next() ** 2, T.r.range(-0.2, 0.2)), V(x * 0.3, -1, T.r.range(-0.1, 0.1)), l); } };

const OAK: Habit = { leaf: 'oak', len: 0.088, wid: 0.058, c: [0.052, 0.076, 0.018], gap: 0.028, step: 0.1, share: 0.4, angle: 0.85, forks: 1, deep: 0.6 }, HEART: Habit = { ...OAK, leaf: 'heart', len: 0.074, wid: 0.066, c: [0.058, 0.084, 0.022], tilt: 0.5 }, BIRCH: Habit = { ...HEART, len: 0.05, wid: 0.036, c: [0.066, 0.096, 0.022], gap: 0.021, step: 0.07, share: 0.36, tilt: 0.9 };
/** The same twig seen from twice as far: a whole bough in the picture. */
const bough = (h: Habit, k = 0.52): Habit => ({ ...h, len: h.len * k, wid: h.wid * k, gap: h.gap * k * 1.15, step: h.step * 1.05, share: h.share * 0.95, forks: 2 });
const SPRUCE: Habit = { leaf: 'spruce', len: 0.0165, wid: 0, c: [0.034, 0.048, 0.02], gap: 0, step: 0.03, share: 0.47, angle: 0.85, forks: 2, deep: 0.25, needle: true, bare: 0.02 }, PINE: Habit = { ...SPRUCE, leaf: 'pine', len: 0.066, c: [0.045, 0.06, 0.024], step: 0.075, share: 0.4, angle: 0.7, deep: 0.7, forks: 1, bare: 0.25 };
const GROW: Record<Exclude<Cell, 'bark'>, (T: Twig) => void> = {
  oakA: (T) => fan(T, OAK, 3, 0.62, 0.95), oakB: (T) => fan(T, bough(OAK), 3, 0.62, 0.96), limeA: (T) => fan(T, { ...HEART, leaf: 'maple', len: 0.088, wid: 0.088 }, 3, 0.6, 0.94), limeB: (T) => fan(T, bough(HEART), 3, 0.62, 0.96),
  birchA: (T) => fan(T, { ...BIRCH, droop: 0.3 }, 4, 0.7, 0.92), birchB: (T) => hanging(T, { ...bough(BIRCH, 0.6), gap: 0.017, step: 0.085, share: 0.15, angle: 0.5, forks: 1, bare: 0, deep: 0.9 }, 17),
  poplar: (T) => fan(T, { ...bough(HEART, 0.5), angle: 0.55, share: 0.26, step: 0.085, forks: 1, deep: 0.8, bare: 0.08, c: [0.057, 0.08, 0.022] }, 4, 0.3, 0.97), shrub: (T) => fan(T, { ...OAK, leaf: 'oval', len: 0.05, wid: 0.03, c: [0.052, 0.068, 0.019], gap: 0.017, step: 0.055, share: 0.36 }, 6, 0.85, 0.94),
  spruceTop: (T) => shoot(T, SPRUCE, V(), V(0, 1, 0), 0.96), spruceHang: (T) => { const r = T.r; for (let i = 0; i < 40; i++) { const f = i / 40, l = r.range(0.3, 0.86) * Math.pow(1 - f, 0.45) + 0.05; shoot(T, { ...SPRUCE, forks: 1, share: 0.13, step: 0.026, angle: 0.6, bare: 0 }, V(-0.46, 0.01 + f * 0.93, r.range(-0.1, 0.1)), V(1, r.range(-0.22, 0.3), 0), l); } },
  pineA: (T) => fan(T, PINE, 3, 0.7, 0.88),
  palm: (T) => { const r = T.r; T.stick(V(), V(0, 0.96, 0), 0.009, [0.17, 0.15, 0.07]); for (let i = 0; i < 46; i++) for (const s of [-1, 1]) { const f = (i + (s > 0 ? 0.4 : 0)) / 46, l = (0.45 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.13 + f * 0.8)), 0.7) + 0.03) * r.range(0.88, 1.05), a = s * lerp(1.25, 0.5, f * f) + r.range(-0.15, 0.15); T.put('strap', V(0, 0.03 + f * 0.92, 0), V(Math.sin(a), Math.cos(a), r.range(-0.1, 0.35)), V(-s * 0.7, 0.2, 0.7), 0.0068 * (1 - 0.3 * f), l, l * 0.5, r.next() < 0.04 ? [0.15, 0.12, 0.05] : [0.056, 0.078, 0.028], r.range(0.7, 1.2)); } },
  cypress: (T) => { const r = T.r, h: Habit = { ...SPRUCE, leaf: 'scale', len: 0.014, c: [0.03, 0.043, 0.021], step: 0.03, share: 0.3, angle: 0.42, deep: 0.7, forks: 1, bare: 0 }; for (let i = 0; i < 46; i++) { const x = r.range(-0.36, 0.36), y = r.range(0, 0.55) ; shoot(T, h, V(x, y, r.range(-0.3, 0.3)), V(x * 0.4 + r.range(-0.12, 0.12), 1, 0), (0.95 - y) * r.range(0.45, 1) * (1 - Math.abs(x) * 1.1)); } },
  fern: (T) => { const r = T.r; // left half: a frond; right half: tall grass with seed heads
    T.stick(V(-0.25), V(-0.25, 0.94, 0), 0.004, [0.12, 0.1, 0.04]); for (let i = 0; i < 30; i++) for (const s of [-1, 1]) { const f = i / 30, l = 0.215 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.2 + f * 0.8)), 0.8) + 0.01, a = s * lerp(1.45, 0.9, f), d = V(Math.sin(a), Math.cos(a), r.range(-0.2, 0.1)), o = V(-0.25, 0.06 + f * 0.87, 0), k = r.range(0.75, 1.2); T.stick(o, o.clone().addScaledVector(d, l), 0.0015, [0.09, 0.09, 0.035]); for (let q = 0.008; q < l; q += 0.0085) for (const e of [-1, 1]) T.put('oval', o.clone().addScaledVector(d, q), turn(d, e * 1.15, r.range(-0.3, 0.3)), Z, 0.011, (0.03 * (1 - q / l) + 0.005) * (1 - 0.4 * f), 0.004, [0.056, 0.086, 0.026], k * r.range(0.8, 1.2)); }
    for (let i = 0; i < 150; i++) { const x = r.range(-0.07, 0.07), h = r.range(0.35, 0.95), lx = x * 1.6 + r.range(-0.1, 0.1), dry = r.next(), a = V(0.25 + x, -0.01, r.range(-0.1, 0.1)), d = V(lx, h, r.range(-0.1, 0.1)), c: RGB = [lerp(0.06, 0.26, dry), lerp(0.085, 0.2, dry), lerp(0.028, 0.095, dry)]; if (dry > 0.62) { T.stick(a, a.clone().add(d), 0.0022, c); T.put('scale', a.clone().add(d).addScaledVector(d, -0.12), d, Z, 0.013, 0.12, 0.013, [0.24, 0.18, 0.09], r.range(0.7, 1.2)); } else T.put('strap', a, d, V(r.range(-1, 1), 0, 1), 0.012, d.length(), h * 0.5, c, r.range(0.7, 1.2)); } },
};

let lab: THREE.WebGLRenderer | null = null;
/** A private renderer for photographs. Close it when the last one is taken. */
export const studio = () => (lab ??= new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }));
const rooms = new Map<string, Darkroom>(), films = new Map<number, THREE.ShaderMaterial>(), mode = { value: 0 };
export const darkroom = (w: number, h: number) => rooms.get(`${w},${h}`) ?? rooms.set(`${w},${h}`, new Darkroom(w, h)).get(`${w},${h}`)!;
export const closeStudio = () => { rooms.forEach((r) => r.dispose()); rooms.clear(); films.forEach((m) => m.dispose()); films.clear(); lab?.dispose(); lab?.forceContextLoss(); lab = null; };
/** Something drawn four times as large, then averaged 16 points to one into a part of `to`. `crisp` brings out edges and the contrast of blue against its surroundings. */
class Darkroom {
  private big: THREE.WebGLRenderTarget; private page: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  constructor(readonly w: number, readonly h: number) {
    this.big = new THREE.WebGLRenderTarget(w * 4, h * 4, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
    this.page = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { map: { value: this.big.texture }, crisp: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D map; uniform float crisp; varying vec2 vUv; void main(){ vec4 c=textureLod(map,vUv,2.); if(crisp>0.&&c.a>0.){ vec4 w=textureLod(map,vUv,4.3); float a=clamp((c.a-.5)*(1.+crisp*.5)+.5,0.,1.); c.rgb/=c.a; c.b=clamp(c.b+(c.b-w.b/w.a)*crisp,.02,1.); c=vec4(c.rgb*a,a); } gl_FragColor=c; }' })); this.page.frustumCulled = false;
  }
  take(scene: THREE.Scene, cam: THREE.Camera, to: THREE.WebGLRenderTarget, x = 0, y = 0, crisp = 0) { this.page.material.uniforms.crisp.value = crisp; const r = studio(); r.setClearColor(0, 0); r.setRenderTarget(this.big); r.render(scene, cam); to.scissorTest = true; to.viewport.set(x, y, this.w, this.h); to.scissor.copy(to.viewport); r.setRenderTarget(to); r.render(this.page, cam); }
  dispose() { this.big.dispose(); this.page.geometry.dispose(); this.page.material.dispose(); }
}

/** Paints wood (0), leaves (1) or needles (2). */
const film = (kind: number) => films.get(kind) ?? films.set(kind, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { mode, kind: { value: kind } },
      vertexShader: 'attribute vec3 tint; varying vec3 vC,vN; varying vec2 vS; varying float vZ; void main(){ mat3 m=mat3(instanceMatrix); vec3 s=vec3(dot(m[0],m[0]),dot(m[1],m[1]),max(dot(m[2],m[2]),1e-9)); vN=m*(normal/s); vC=tint; vS=uv; vec4 p=instanceMatrix*vec4(position,1.); vZ=p.z; gl_Position=projectionMatrix*modelViewMatrix*p; }',
      fragmentShader: `uniform int mode,kind; varying vec3 vC,vN; varying vec2 vS; varying float vZ;
        void main(){ vec3 n=normalize(vN+vec3(0.,0.,1e-5)); bool under=n.z<0.; if(under) n=-n; vec3 c=vC;
          if(kind==1){ float x=abs(vS.x),vein=smoothstep(.07,.0,x)*.5+smoothstep(.16,.0,abs(fract(vS.y*7.-x*1.1)-.5))*.16*(1.-x); c*=1.+vein-.12*smoothstep(.8,1.,x); if(under) c=mix(c,vec3(dot(c,vec3(.3,.6,.1))),.25)*1.25; } else if(kind==2) c*=.75+.5*vS.y;
          if(mode==0) gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.); else if(mode==1) gl_FragColor=vec4(n.xy*.5+.5,clamp(vZ+.5,0.,1.),1.); else gl_FragColor=vec4(vec3(kind==0?0.:kind==1?1.:.45),1.); }` })).get(kind)!;
/** Two pictures of a cell, n and n / 2 pixels wide, rows from the bottom up: colour with coverage; the way the leaves face (red, green), the light that reaches them between the others (blue) and leaf (1), needle (0.45) or wood (0, alpha). */
export function photographTwig(c: Exclude<Cell, 'bark'>, n: number): [Uint8Array, Uint8Array] {
  const T = new Twig(new Rng('twig ' + c)); GROW[c](T); const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-0.5, 0.5, 1, 0, 0, 2), junk: { dispose(): void }[] = [], h = n / 2; cam.position.z = 1;
  for (const [part, { m, c: tint }] of T.parts) {
    const g = SHAPES[part](), q = new THREE.InstancedMesh(g, film(part === 'stick' ? 0 : ['spruce', 'pine', 'pineTip', 'scale'].includes(part) ? 2 : 1), m.length / 16);
    (q.instanceMatrix.array as Float32Array).set(m); g.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(tint), 3)); q.frustumCulled = false; scene.add(q); junk.push(g, q);
  }
  // All three on one sheet, as fetching a picture from the graphics card is slow however small it is
  const rt = new THREE.WebGLRenderTarget(n, n + h, { depthBuffer: false }), sheet = new Uint8Array(n * (n + h) * 4), half = (x: number) => { const o = new Uint8Array(h * h * 4); for (let y = 0; y < h; y++) o.set(sheet.subarray(((n + y) * n + x) * 4, ((n + y) * n + x + h) * 4), y * h * 4); return o; };
  [[n, 0, 0], [h, 0, n], [h, h, n]].forEach(([size, x, y], k) => { mode.value = k; darkroom(size, size).take(scene, cam, rt, x, y); }); studio().readRenderTargetPixels(rt, 0, 0, n, n + h, sheet); rt.dispose();
  const map = sheet.slice(0, n * n * 4), aux = half(0), leafy = half(h); junk.forEach((j) => j.dispose());
  // Leaves that lie below the others around them get less light
  const shade = new Float32Array(h * h).fill(1), a = new Float32Array(h * h), z = new Float32Array(h * h); for (let i = 0; i < h * h; i++) { a[i] = aux[i * 4 + 3] / 255; z[i] = aux[i * 4 + 2] / 255; }
  for (const [rad, k] of [[3, 5], [9, 3.4], [24, 1.6]]) { const A = soft(a, h, rad), H = soft(z, h, rad); for (let i = 0; i < h * h; i++) if (a[i] > 0) shade[i] *= 1 / (1 + k * Math.max(0, H[i] - z[i] / a[i] * A[i]) * 3); }
  bleed(map, n, n, 0); bleed(aux, h, h, 0); for (let i = 0; i < h * h; i++) { aux[i * 4 + 2] = Math.round(255 * clamp(shade[i], 0, 1)); aux[i * 4 + 3] = a[i] > 0 ? Math.min(255, leafy[i * 4] / a[i]) : 200; }
  return [map, aux];
}
/** Mean over a square, 2 * r + 1 wide. */
export function soft(v: Float32Array, w: number, r: number, h = w): Float32Array {
  const run = (src: Float32Array, n: number, m: number, dx: number, dy: number) => { const o = new Float32Array(w * h); for (let j = 0; j < m; j++) { let s = 0; const at = (i: number) => src[clamp(i, 0, n - 1) * dx + j * dy]; for (let i = -r; i <= r; i++) s += at(i); for (let i = 0; i < n; i++) { o[i * dx + j * dy] = s / (2 * r + 1); s += at(i + r + 1) - at(i - r); } } return o; };
  return run(run(v, w, h, 1, w), h, w, w, 1);
}
/** A picture averaged with an empty background has dark edges: take that out, and fill the empty part with the mean colour, so that smaller versions stay clean. */
export function bleed(d: Uint8Array, w: number, h: number, x0: number, W = w, y0 = 0) {
  const s = [0, 0, 0]; let n = 0; const each = (f: (q: number) => void) => { for (let y = y0; y < y0 + h; y++) for (let q = (y * W + x0) * 4, e = q + w * 4; q < e; q += 4) f(q); };
  each((q) => { const a = d[q + 3]; if (!a) return; const k = 255 / a; for (let c = 0; c < 3; c++) s[c] += (d[q + c] = Math.min(255, d[q + c] * k)); n++; }); if (!n) return; for (let c = 0; c < 3; c++) s[c] /= n; each((q) => { if (!d[q + 3]) { d[q] = s[0]; d[q + 1] = s[1]; d[q + 2] = s[2]; } });
}
