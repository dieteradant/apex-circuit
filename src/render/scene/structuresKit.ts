import * as THREE from 'three';
import { clamp, lerp, wrap } from '../../core/math';
import { keep, tileFbm, tileNoise } from '../texgen';
import { HIGH, WIDE } from './structuresPress';
import { sheet } from './structuresSheet';
import type { Stage } from './stage';

/** What a surface is made of. Colour is linear; glow is light it gives off (radiance = colour x glow); ao is how much sky it sees. */
export interface Finish { c: [number, number, number]; rough: number; metal: number; glow: number; dirt: number; ao: number }
const C = new THREE.Color();
export const fin = (hex: THREE.ColorRepresentation, rough = 0.7, metal = 0, o: { glow?: number; dirt?: number; ao?: number } = {}): Finish => { C.set(hex); return { c: [C.r, C.g, C.b], rough, metal, glow: o.glow ?? 0, dirt: o.dirt ?? 0.5, ao: o.ao ?? 1 }; };
/** Finishes used all over the circuit. */
export const F = {
  galv: fin(0xa9adaf, 0.5, 0.65, { dirt: 0.7 }), steel: fin(0x5b6064, 0.5, 0.55), dark: fin(0x1d2023, 0.55, 0.2), white: fin(0xd9d9d4, 0.5), concrete: fin(0x9c9992, 0.9, 0, { dirt: 0.9 }), rubber: fin(0x141416, 0.85, 0, { dirt: 0.8 }), alu: fin(0xc3c7ca, 0.35, 0.85, { dirt: 0.3 }), black: fin(0x0b0c0d, 0.6), red: fin(0xa3140f, 0.5), yellow: fin(0xd99e08, 0.55), orange: fin(0xd2470a, 0.6), wood: fin(0x6e553a, 0.85),
};
export const tint = (f: Finish, hex: THREE.ColorRepresentation, o: Partial<Finish> = {}): Finish => ({ ...f, ...o, c: fin(hex).c });

type V3 = [number, number, number];
/** x0, y0, x1, y1 on the shared printed sheet, in texture coordinates (y up). */
export type Print = [number, number, number, number];
/** Collects solid shapes into one mesh. Shapes are given in a local frame set by `at`: x right, y up, z towards the viewer. */
export class Kit {
  private pos = new Float32Array(6144); private nor = new Int8Array(8192); private col = new Uint8Array(8192); private sur = new Uint8Array(8192); private uv = new Uint16Array(4096); /** For bars: from their axis to this corner (length 1, of square ones), and half their thickness in quarters of a metre. */ private rod = new Int8Array(8192); private idx: number[] = []; n = 0;
  /** thin: sides of the slender bars in a girder. */
  constructor(private thin = 4) {}
  /** Boxes made now lean against a wall: their backs are left out. */ stuck = false;
  private ox = 0; private oy = 0; private oz = 0; private co = 1; private si = 0;
  at(x: number, y: number, z: number, yaw = 0) { this.ox = x; this.oy = y; this.oz = z; this.co = Math.cos(yaw); this.si = Math.sin(yaw); return this; }
  private grow() { const g = <T extends Float32Array | Int8Array | Uint8Array | Uint16Array>(a: T): T => { const b = new (a.constructor as new (n: number) => T)(a.length * 2); b.set(a as never); return b; }; this.pos = g(this.pos); this.nor = g(this.nor); this.col = g(this.col); this.sur = g(this.sur); this.uv = g(this.uv); this.rod = g(this.rod); }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, f: Finish, u = WHITE[0], v = WHITE[1], ao = f.ao) {
    const i = this.n++, c = this.co, s = this.si; if (i * 3 + 3 > this.pos.length) this.grow();
    this.pos[i * 3] = this.ox + x * c + z * s; this.pos[i * 3 + 1] = this.oy + y; this.pos[i * 3 + 2] = this.oz - x * s + z * c;
    this.nor[i * 4] = (nx * c + nz * s) * 127; this.nor[i * 4 + 1] = ny * 127; this.nor[i * 4 + 2] = (-nx * s + nz * c) * 127;
    const q = i * 4; for (let k = 0; k < 3; k++) this.col[q + k] = Math.sqrt(clamp(f.c[k], 0, 1)) * 255; this.col[q + 3] = ao * 255;
    this.sur[q] = f.rough * 255; this.sur[q + 1] = f.metal * 255; this.sur[q + 2] = Math.sqrt(clamp(f.glow / 40, 0, 1)) * 255; this.sur[q + 3] = f.dirt * 255; this.uv[i * 2] = u * 65535; this.uv[i * 2 + 1] = v * 65535; return i;
  }
  /** Joins four corners already made, anticlockwise from the front. */
  face(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }
  /** Flat four-sided face, corners anticlockwise from the bottom left as seen from the front. */
  quad(a: V3, b: V3, c: V3, d: V3, f: Finish, print?: Print, ao?: [number, number]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const p = print ?? [WHITE[0], WHITE[1], WHITE[0], WHITE[1]], lo = ao?.[0] ?? f.ao, hi = ao?.[1] ?? f.ao, i = this.vert(...a, nx, ny, nz, f, p[0], p[1], lo); this.vert(...b, nx, ny, nz, f, p[2], p[1], lo); this.vert(...c, nx, ny, nz, f, p[2], p[3], hi); this.vert(...d, nx, ny, nz, f, p[0], p[3], hi); this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** Upright picture facing the viewer, centred on x, bottom at y. */
  panel(w: number, h: number, x: number, y: number, z: number, f: Finish, print?: Print) { this.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], f, print); if (w < 0.1 && h > 0.3 && f.metal > 0.3) for (let i = 0; i < 4; i++) { const v = (this.n - 4 + i) * 4, s = i % 3 ? 90 : -90; this.rod[v] = this.co * s; this.rod[v + 2] = -this.si * s; this.rod[v + 3] = Math.max(1, w * 254); } /* a flat iron is a rod too */ }
  /** Box centred on x, z with its bottom at y. */
  box(w: number, h: number, l: number, x: number, y: number, z: number, f: Finish, front?: Print) {
    const a = x - w / 2, b = x + w / 2, c = y + h, d = z - l / 2, e = z + l / 2; if (!front) { const T = 0.075, r = Math.min(w, h, l) / 2; if (w < T && l < T && h > 0.3) return this.bar([x, y, z], [x, c, z], r, f); if (h < T && l < T && w > 0.3) return this.bar([a, y + h / 2, z], [b, y + h / 2, z], r, f); if (h < T && w < T && l > 0.3) return this.bar([x, y + h / 2, d], [x, y + h / 2, e], r, f); } // rods, which may not get lost between two pixels
    this.quad([a, y, e], [b, y, e], [b, c, e], [a, c, e], f, front); if (!this.stuck) this.quad([b, y, d], [a, y, d], [a, c, d], [b, c, d], f); this.quad([b, y, e], [b, y, d], [b, c, d], [b, c, e], f); this.quad([a, y, d], [a, y, e], [a, c, e], [a, c, d], f);
    this.quad([a, c, e], [b, c, e], [b, c, d], [a, c, d], f); if (y > 0.3) this.quad([a, y, d], [b, y, d], [b, y, e], [a, y, e], f); // nobody looks under what stands on the ground
  }
  /** Bar from a to b: round when sides > 4, otherwise square. */
  bar(a: V3, b: V3, r: number, f: Finish, sides = 4, r2 = r) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1, tx = dx / l, ty = dy / l, tz = dz / l; let ux = Math.abs(ty) > 0.9 ? 1 : tz, uy = 0, uz = Math.abs(ty) > 0.9 ? 0 : -tx; const d = ux * tx + uy * ty + uz * tz; ux -= tx * d; uy -= ty * d; uz -= tz * d; const m = Math.hypot(ux, uy, uz); ux /= m; uy /= m; uz /= m;
    const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux, flat = sides <= 4, off = flat ? Math.PI / 4 : 0, k = flat ? Math.SQRT2 : 1, st = this.n;
    for (let i = 0; i < sides; i++) for (const q of flat ? [0, 1] : [0]) {
      const an = ((i + q) / sides) * Math.PI * 2 + off, nn = flat ? ((i + 0.5) / sides) * Math.PI * 2 + off : an, cx = Math.cos(an) * k, cy = Math.sin(an) * k, px = ux * cx + vx * cy, py = uy * cx + vy * cy, pz = uz * cx + vz * cy, qx = ux * Math.cos(nn) + vx * Math.sin(nn), qy = uy * Math.cos(nn) + vy * Math.sin(nn), qz = uz * Math.cos(nn) + vz * Math.sin(nn);
      for (const [e, R] of [[a, r], [b, r2]] as const) { const v = this.vert(e[0] + px * R, e[1] + py * R, e[2] + pz * R, qx, qy, qz, f) * 4, c = this.co, s = this.si, h = 127 / Math.SQRT2; if (R < 0.12) { this.rod[v] = (px * c + pz * s) * h; this.rod[v + 1] = py * h; this.rod[v + 2] = (-px * s + pz * c) * h; this.rod[v + 3] = Math.max(1, R * 508); } }
    }
    for (let i = 0; i < sides; i++) { const p = flat ? st + i * 4 : st + i * 2, q = flat ? p + 2 : st + ((i + 1) % sides) * 2; this.idx.push(p, q, q + 1, p, q + 1, p + 1); }
    if (sides > 6) for (const [e, rr, sg] of [[a, r, -1], [b, r2, 1]] as const) { const c = this.vert(e[0], e[1], e[2], tx * sg, ty * sg, tz * sg, f); for (let i = 0; i <= sides; i++) { const an = (i / sides) * Math.PI * 2, x = Math.cos(an) * rr, y = Math.sin(an) * rr; this.vert(e[0] + ux * x + vx * y, e[1] + uy * x + vy * y, e[2] + uz * x + vz * y, tx * sg, ty * sg, tz * sg, f); if (i) { if (sg > 0) this.idx.push(c, c + i, c + i + 1); else this.idx.push(c, c + i + 1, c + i); } } } // closed ends on round ones
  }
  /** Lattice girder between two points: four chords and zig-zag braces. */
  truss(a: V3, b: V3, size: number, f: Finish, cell = size, chord = size * 0.055) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.round(L / cell)), upright = Math.abs(b[1] - a[1]) > L * 0.7, h = size / 2, P = (t: number, i: number, j: number): V3 => { const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t; return upright ? [x + i * h, y, z + j * h] : Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]) ? [x, y + i * h, z + j * h] : [x + j * h, y + i * h, z]; };
    const cs: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (const [i, j] of cs) this.bar(P(0, i, j), P(1, i, j), chord, f, this.thin);
    for (let k = 0; k < n; k++) cs.forEach(([i, j], q) => { const [i2, j2] = cs[(q + 1) % 4], e = (k + q) % 2; this.bar(P((k + e) / n, i, j), P((k + 1 - e) / n, i2, j2), chord * 0.55, f, this.thin); });
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.n; g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, n * 4), 4, true)); g.setAttribute('kc', new THREE.BufferAttribute(this.col.slice(0, n * 4), 4, true)); g.setAttribute('ks', new THREE.BufferAttribute(this.sur.slice(0, n * 4), 4, true)); g.setAttribute('rod', new THREE.BufferAttribute(this.rod.slice(0, n * 4), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2, true));
    g.setIndex(this.idx); g.computeBoundingSphere(); return g;
  }
}
/** Middle of a plain white field on the sheet: what shapes without a print point at. */
const WHITE: [number, number] = [1984 / WIDE, 1 - 1216 / HIGH];

/** Tiling dirt: r broad patches, g rain streaks (long in v), b fine grain, a scratches. */
export const grime = () => keep('st-grime', () => {
  const n = 256, d = new Uint8Array(n * n * 4);
  for (let y = 0, k = 0; y < n; y++) for (let x = 0; x < n; x++, k += 4) { const u = x / n, v = y / n, s = tileFbm(u, v, 28, 3, 5, 2); d[k] = tileFbm(u, v, 4, 5, 1) * 255; d[k + 1] = clamp((s - 0.36) * 2.4, 0, 1) * 255; d[k + 2] = tileFbm(u, v, 48, 2, 3) * 255; d[k + 3] = clamp((tileNoise(u * 6 + tileNoise(u * 5, v * 5, 5) * 0.6, v * 90, 6, 90, 8) - 0.72) * 4, 0, 1) * 255; }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
});
/** World position and normal for shaders that lay dirt over things. */
export const WORLD_V = ['#include <fog_vertex>', '#include <fog_vertex>\n { vec4 wp=vec4(transformed,1.); vec3 wn=objectNormal;\n#ifdef USE_INSTANCING\n wp=instanceMatrix*wp; wn=mat3(instanceMatrix)*wn;\n#endif\n vWp=(modelMatrix*wp).xyz; vWn=mat3(modelMatrix)*wn; }'] as const;

/** The lighting step for things that ask for no shadow, as nothing built does at night: skip the light thrown back by sunny ground too, which costs a shadow lookup of its own. */
export const unlit = () => THREE.ShaderChunk.lights_fragment_begin.replace('if(low>.03)', 'if(receiveShadow&&low>.03)');

/** One material for everything built from Kit shapes: per-vertex colour, roughness, metal, glow and dirt, plus the printed sheet. fine: a second, finer layer of dirt. */
/** Rods never get thinner than about this many pixels: thinner ones fall between the middles of the pixels and break up into dashes. What has been widened shines less, by night it is darker too, and below a sixth of this width it is left out. */
const ROD = 0.8;
export function kitMaterial(fine = true, /** lines in the picture */ lines = 800, night = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, map: sheet() });
  m.onBeforeCompile = (s) => {
    s.uniforms.grime = { value: grime() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 kc,ks,rod; varying vec4 vKc,vKs; varying vec3 vWp,vWn; varying float vThin;').replace(...WORLD_V).replace('#include <begin_vertex>', `#include <begin_vertex>\n vThin=1.; if(rod.w>0.){ float r=rod.w*.25,d=distance((modelMatrix*vec4(position,1.)).xyz,cameraPosition),w=d*${(ROD / lines).toFixed(6)}/abs(projectionMatrix[1][1]); vThin=min(r/w,1.); transformed+=rod.xyz*1.4142*(vThin<.17?-r:max(w-r,0.)); }`).replace('#include <uv_vertex>', '#include <uv_vertex>\n vKc=vec4(kc.rgb*kc.rgb,kc.a); vKs=vec4(ks.xy,ks.z*ks.z*40.,ks.w);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vKc,vKs; varying vec3 vWp,vWn; varying float vThin; uniform sampler2D grime;')
      .replace('#include <color_fragment>', `diffuseColor.rgb*=vKc.rgb; vec3 lit=diffuseColor.rgb*vKs.z*vKc.a;
        vec3 own=diffuseColor.rgb;
        #include <color_fragment>
        diffuseColor.rgb=mix(own,diffuseColor.rgb,step(.97,min(vKc.r,min(vKc.g,vKc.b)))); // each piece's own colour goes on what is pure white
        vec3 wn=normalize(vWn); vec2 gu=abs(wn.y)>.7?vWp.xz:vec2(dot(vWp.xz,vec2(-wn.z,wn.x)),vWp.y); vec4 g1=texture2D(grime,gu*vec2(.13,.09)),g2=${fine ? 'texture2D(grime,gu*.7)' : 'g1'}; float top=smoothstep(.5,.9,wn.y),soil=vKs.w*clamp(.15+g1.r*.75+(1.-top)*g1.g*.45*smoothstep(.4,.66,g1.r)-.28+(g2.b-.5)*.35,0.,1.);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.066,.054),soil*.62)*(.93+.14*g2.b);${night ? ' { float k=.2+.8*vThin; diffuseColor.rgb*=k; lit*=k; }' : ''}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=clamp(mix(mix(.95,vKs.x,vThin)+(g2.b-.5)*.16,.92,soil*.7),.04,1.);
        #ifdef USE_FOG
          { float w=airMix[0].w*(.35+.65*top); roughnessFactor=mix(roughnessFactor,.16,w*.7); diffuseColor.rgb*=1.-.3*w; }
        #endif`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vKs.y*(1.-soil*.8)*vThin;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=lit;')
      .replace('#include <lights_fragment_begin>', unlit()).replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse*=vKc.a; reflectedLight.indirectSpecular*=vKc.a*vKc.a;');
  };
  m.customProgramCacheKey = () => `st-kit${+fine}|${lines}|${+night}`; return m;
}

/** Moonlight is far weaker than the lamps, so at night nothing built is worth a shadow pass. */
export const casts = (S: Stage) => S.time !== 'night';
/** How a shape is drawn: 'big' always, 'flat' always but without a shadow, 'near' and 'small' the same but only close to the camera. Only high quality gives the near ones a shadow. 'fine' is for bolts, clamps and rungs. */
type Kind = 'big' | 'flat' | 'near' | 'small' | 'fine';
/** How far rails, walls and small things beside the road can be made out, m. */
export const REACH = { rail: 420, small: 330, people: 300, fence: 230, fine: 95 };
/** Shapes sorted into areas of the map, so what is out of sight costs nothing. */
export class Yard {
  private kits = new Map<string, Kit>(); readonly mat: THREE.MeshStandardMaterial;
  constructor(readonly S: Stage, private cell = S.q.level ? 200 : 300) { this.mat = kitMaterial(S.q.level > 0, 1080 * S.q.scale, S.time === 'night'); }
  /** The kit for this spot. */
  kit(x: number, y: number, z: number, yaw = 0, kind: Kind = 'big') { if (this.S.q.level < 2 && kind === 'near') kind = 'small'; if (!this.S.q.shadows && kind === 'flat') kind = 'big'; const e = kind === 'big' || kind === 'flat' ? this.cell : kind === 'fine' ? this.cell * 0.6 : this.cell * 0.85, k = `${Math.floor(x / e)},${Math.floor(z / e)},${kind}`; let q = this.kits.get(k); if (!q) this.kits.set(k, (q = new Kit(this.S.q.level < 2 ? 3 : 4))); return q.at(x, y, z, yaw); }
  flush() { for (const [k, q] of this.kits) if (q.n) { const kind = k.split(',')[2] as Kind; this.S.mesh(q.geometry(), this.mat, { cast: (kind === 'big' || kind === 'near') && casts(this.S), receive: casts(this.S), reach: kind === 'fine' ? REACH.fine : kind === 'near' || kind === 'small' ? REACH.small * (this.S.theme.city ? 0.5 : this.S.q.level < 2 ? 0.75 : 1) : kind === 'big' && this.S.theme.city ? 520 : 0 }); } this.kits.clear(); }
}
const yards = new WeakMap<Stage, Yard>();
export const yard = (S: Stage) => { let y = yards.get(S); if (!y) yards.set(S, (y = new Yard(S))); return y; };

/** A spot beside the lap: d metres outside the barrier on side sg, seen from the road (z points back to the road, x to the viewer's right). */
export function beside(S: Stage, i: number, sg: number, d: number) {
  const t = S.t, n = t.n, a = wrap(Math.floor(i), n), e = wrap(a + 1, n), f = i - Math.floor(i), j = f < 0.5 ? a : e, L = (q: Float64Array) => lerp(q[a], q[e], f), lx = L(t.lx), lz = L(t.lz), b = L(sg > 0 ? t.barL : t.barR) + d;
  return { j, x: L(t.x) + lx * sg * b, z: L(t.z) + lz * sg * b, y: lerp(vergeY(S, a, sg, d), vergeY(S, e, sg, d), f), yaw: Math.atan2(-sg * lx, -sg * lz) };
}
/** Height of the ground d metres outside the barrier. */
export function vergeY(S: Stage, j: number, sg: number, d: number) { const t = S.t, b = sg > 0 ? t.barL[j] : t.barR[j], h = t.heightAt(j, sg * b); if (d <= 0.4) return h; const x = t.x[j] + t.lx[j] * sg * (b + 9), z = t.z[j] + t.lz[j] * sg * (b + 9), o = Math.min(S.groundY(x, z) - 0.3, h + 6); return d < 9 ? h + ((o - h) * (d - 0.4)) / 8.6 : S.groundY(t.x[j] + t.lx[j] * sg * (b + d), t.z[j] + t.lz[j] * sg * (b + d)); }

interface Plot { x: number; z: number; c: number; s: number; w: number; l: number }
const plots = new WeakMap<Stage, Plot[]>();
/** Reserve ground: everything placed later (trees, rocks, buildings) sees this footprint as an obstacle. */
export function occupy(S: Stage, x: number, z: number, yaw: number, w: number, l: number) {
  let list = plots.get(S);
  if (!list) {
    const all: Plot[] = (list = []), free = S.clearance.bind(S); plots.set(S, all);
    S.clearance = (px, pz) => { let d = free(px, pz); for (const p of all) { const dx = px - p.x, dz = pz - p.z, u = Math.abs(dx * p.c - dz * p.s) - p.w, v = Math.abs(dx * p.s + dz * p.c) - p.l; if (u < d && v < d) d = Math.min(d, u > 0 && v > 0 ? Math.hypot(u, v) : Math.max(u, v)); } return d; };
  }
  list.push({ x, z, c: Math.cos(yaw), s: Math.sin(yaw), w: w / 2, l: l / 2 });
}
