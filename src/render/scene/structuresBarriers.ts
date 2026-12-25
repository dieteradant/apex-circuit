import * as THREE from 'three';
import { clamp, lerp, loopDelta, Rng, wrap } from '../../core/math';
import type { Track } from '../../track/track';
import { NO_METAL } from '../atmosphere';
import { keep, surface, tileCells, tileFbm, tileNoise } from '../texgen';
import { keepOff, person } from './structuresCrowd';
import { flag } from './structuresFlags';
import { beside, casts, F, fin, grime, Kit, kitMaterial, occupy, REACH, tint, unlit, vergeY, yard, type Finish, type Print } from './structuresKit';
import { AD, ADS_N, sheet, SIGN } from './structuresSheet';
import type { Stage } from './stage';

/** Heavy braking: where it starts to bend, the slowest point, the outside of the bend and the speed lost (m/s). */
interface Corner { turn: number; apex: number; out: 1 | -1; drop: number }
interface Side { /** how far the rail stands back to make room for tyres */ off: Float32Array; fence: Uint8Array; tyres: { from: number; to: number; belt: boolean }[]; open: Uint8Array }
export interface Plan { corners: Corner[]; L: Side; R: Side; garage: { from: number; to: number; n: number; unit: number } | null }
const plans = new WeakMap<Stage, Plan>();
/** Decide once per circuit where walls, tyres, fences and garages go, so every part agrees. */
export function plan(S: Stage): Plan {
  const old = plans.get(S); if (old) return old; const t = S.t, n = t.n, th = S.theme, v = new Float64Array(n), city = !!th.city, side = (): Side => ({ off: new Float32Array(n), fence: new Uint8Array(n), tyres: [], open: new Uint8Array(n) }), L = side(), R = side(), corners: Corner[] = [];
  for (let i = 0; i < n; i++) v[i] = Math.min(80, Math.sqrt(16 / Math.max(Math.abs(t.lineK[i]), 1e-4)));
  for (let k = 2 * n; k--;) { const i = k % n; v[i] = Math.min(v[i], Math.sqrt(v[(i + 1) % n] ** 2 + 20 * t.ds)); } for (let k = 1; k < 2 * n; k++) { const i = k % n; v[i] = Math.min(v[i], Math.sqrt(v[(i + n - 1) % n] ** 2 + 11 * t.ds)); }
  for (let i = 0; i < n; i++) if (v[i] <= v[wrap(i - 1, n)] && v[i] < v[(i + 1) % n]) {
    let b = i, turn = i; while (v[wrap(b - 1, n)] >= v[wrap(b, n)] && i - b < n / 2) b--; for (let j = i; j > b; j--) if (Math.abs(t.kappa[wrap(j, n)]) > 0.005) turn = j; const drop = v[wrap(b, n)] - v[i]; if (drop > 9) corners.push({ turn: wrap(turn, n), apex: i, out: t.kappa[i] > 0 ? -1 : 1, drop });
  }
  // Garages stand at the edge of the pit lane, where the barrier would be
  const { side: ps, to, boxFrom, boxTo } = t.pit, A = Math.round(boxFrom / t.ds) - (boxFrom > to ? n : 0), B = Math.round(boxTo / t.ds) - (boxTo > to ? n : 0), unit = 6.4; let garage: Plan['garage'] = null;
  if (B - A > 16) { const k = Math.min(Math.floor(((B - A) * t.ds + 8) / unit), 26), mid = (A + B) / 2, h = (k * unit) / t.ds / 2; garage = { from: mid - h, to: mid + h, n: k, unit }; const P = ps > 0 ? L : R; for (let i = Math.ceil(garage.from); i <= garage.to; i++) P.open[wrap(i, n)] = 1; }
  for (const c of corners) {
    const s = c.out > 0 ? L : R, a = c.turn + 4, b = c.apex + Math.round(clamp(c.drop, 10, 30) * 0.8); if (th.barrier === 'concrete' && !city) continue; if (c.drop < 13 && city) continue;
    // Tyres need a shelf of level ground behind the barrier line
    let ok = true; for (let i = a - 6; i <= b + 6; i++) { const j = wrap(i, n), bar = c.out > 0 ? t.barL[j] : t.barR[j]; if (s.open[j] || (t.inPitRange(j) && c.out === t.pit.side) || t.heightAt(j, c.out * bar) - vergeY(S, j, c.out, 1.4) > 0.7 || Math.abs(t.kappa[j]) * bar > 0.9 && t.kappa[j] * c.out > 0) ok = false; } if (!ok || b - a < 6 || b - a > 90) continue;
    s.tyres.push({ from: a, to: b, belt: city || corners.indexOf(c) % 5 !== 2 }); for (let i = a - 5; i <= b + 5; i++) { const j = wrap(i, n); s.off[j] = Math.max(s.off[j], 1.45 * clamp(Math.min(i - (a - 5), b + 5 - i) / 5, 0, 1)); }
  }
  // Fences: round a street circuit, along the speedway wall, and elsewhere where cars arrive fast or people stand close
  if (th.stands && !th.cliff && th.sea === undefined) for (const [s, sg] of [[L, 1], [R, -1]] as const) for (let i = 0; i < n; i++) { const far = Math.abs(loopDelta(i, 0, n)) * t.ds; if ((city || t.def.scenery === 'speedway' || (sg !== t.pit.side && far < 150)) && !(sg === t.pit.side && t.inPitRange(i))) s.fence[i] = 1; }
  for (const s of [L, R]) for (const z of s.tyres) for (let i = z.from - 6; i <= z.to + 8; i++) if (th.tree !== 'pine') s.fence[wrap(i, n)] = 1;
  const p = { corners, L, R, garage }; plans.set(S, p); return p;
}

/** Galvanised rail, one 4 m beam: zinc bloom, splice and post bolts, scrapes, rust and dirt in the lower fold. v runs across the profile. */
const railSkin = () => keep('st-rail', () => surface(1024, 128, [4, 0.4], (u, v, o) => {
  const c = tileCells(u, v / 8, 90, 3), z = tileFbm(u, v, 5, 4, 2, 1), x = u * 4, y = v; let g = 0.61 + (c[2] - 0.5) * 0.06 + (z - 0.5) * 0.16, rough = 0.5 + (1 - z) * 0.24, h = 0, r = 0;
  const lap = x < 0.32; if (lap) { h += 0.004; if (x > 0.312 || x < 0.006) g *= 0.35; }
  const bolt = (bx: number, by: number, rad: number) => { const d = Math.hypot(x - bx, (y - by) * 0.4); if (d < rad) { h += 0.009 * Math.sqrt(1 - (d / rad) ** 2); g *= 0.86; } else if (d < rad * 1.7) g *= 0.72; const dy = (by - y) * 0.4; if (dy > 0 && dy < 0.12 && Math.abs(x - bx) < 0.012) r = Math.max(r, (1 - dy / 0.12) * 0.7 * tileNoise(u * 60, v * 6, 60, 6, 4)); };
  for (const bx of [0.05, 0.12, 0.2, 0.27]) for (const by of [0.27, 0.73]) bolt(bx, by, 0.013); bolt(2.16, 0.5, 0.017);
  const sc = tileNoise(u * 9 + tileNoise(u * 4, v * 3, 4, 3, 1), v * 46, 9, 46, 12); if (sc > 0.8 && tileNoise(u * 5, v * 2, 5, 2, 30) > 0.52) { g = lerp(g, 0.8, (sc - 0.8) * 4); rough -= 0.12; }
  const rub = tileFbm(u, v, 7, 3, 40, 3); if (rub > 0.64 && y > 0.12 && y < 0.88) g *= 1 - (rub - 0.64) * 2.2; // tyre rubber and paint
  const dirt = clamp((1 - y) * 0.4 - 0.16 + (z - 0.5) * 0.6 + (Math.abs(y - 0.5) < 0.09 ? 0.14 : 0), 0, 0.55); g *= 1 - 0.42 * Math.max(clamp(1 - Math.abs(y - 0.5) / 0.13, 0, 1), clamp(1 - y / 0.12, 0, 1), clamp((y - 0.93) / 0.07, 0, 1) * 0.6); o.r = lerp(g, 0.36, dirt); o.g = lerp(g * 1.005, 0.335, dirt); o.b = lerp(g * 1.015, 0.29, dirt); o.r = lerp(o.r, 0.4, r); o.g = lerp(o.g, 0.22, r); o.b = lerp(o.b, 0.12, r); o.rough = lerp(rough, 0.9, Math.max(dirt, r)); o.h = h;
}, { relief: 1.6 }));

/** Cast concrete, 8 m by 1.12 m: two panels, pour marks, blow holes, rain streaks, tyre scuffs along car height. */
const wallSkin = (white: boolean) => keep(`st-wall${+white}`, () => surface(1024, 160, [8, 1.12], (u, v, o) => {
  const x = u * 8, y = v * 1.12, big = tileFbm(u, v, 6, 5, 1, 1), fine = tileNoise(u * 512, v * 80, 512, 80, 2), streak = clamp((tileFbm(u, v, 60, 3, 9, 1) - 0.5) * 3.2, 0, 1) * clamp(v * 1.3, 0.2, 1), pit = tileCells(u, v / 7, 110, 6); let g = 0.6 + (big - 0.5) * 0.24 + (fine - 0.5) * 0.06, h = big * 0.004, rough = 0.9, hole = 0;
  if (pit[0] < 0.1 && pit[2] > 0.84) { hole = 1; h -= 0.003; g *= 0.8; }
  let r = g, gr = g * 0.985, b = g * 0.945; if (white) { const chip = tileFbm(u, v, 70, 10, 21, 3) + (big - 0.5) * 0.3, low = clamp(1 - y * 5, 0, 1) * 0.14; if (chip < 0.83 - low && !hole) { const q = 0.79 + (big - 0.5) * 0.09; r = q; gr = q * 0.99; b = q * 0.955; rough = 0.66; h += 0.0012; } }
  const px = x % 4, seam = Math.min(px, 4 - px); if (seam < 0.012) { h -= 0.02; r *= 0.3; gr *= 0.3; b *= 0.3; } else if (seam < 0.03) { h -= 0.006; r *= 0.86; gr *= 0.86; b *= 0.86; }
  const eye = Math.hypot(Math.abs(px - 2) - 1.1, y - 0.86); if (eye < 0.026) { h -= 0.012; r *= 0.55; gr *= 0.55; b *= 0.55; }
  const stain = clamp(streak * (white ? 0.22 : 0.42) + clamp(1 - y * 4.5, 0, 1) * 0.45 * (0.5 + big), 0, 0.8); r = lerp(r, 0.29, stain); gr = lerp(gr, 0.26, stain); b = lerp(b, 0.21, stain);
  const band = clamp(1 - Math.abs(y - 0.42) / 0.3, 0, 1), sc = tileNoise(u * 11 + tileNoise(u * 6, v * 4, 6, 4, 3) * 0.7, v * 30, 11, 30, 14), k = band * clamp((sc - 0.6) * 4, 0, 1) * clamp((tileNoise(u * 7, v * 2, 7, 2, 17) - 0.35) * 2.4, 0, 1) * (white ? 0.14 : 0.4); o.r = lerp(r, 0.2, k); o.g = lerp(gr, 0.2, k); o.b = lerp(b, 0.205, k); o.rough = lerp(rough, 0.6, k); o.h = h;
}, { relief: 1.3 }));

/** Follow the lap from sample a to b, with longer steps where it is straight. */
function* steps(S: Stage, a: number, b: number, bar: Float64Array, sg: number, fine: (j: number) => boolean) {
  const t = S.t, n = t.n; let i = a; yield i;
  while (i < b) { // leave a point out only where a straight beam stays within 3 cm of the line the cars are stopped at
    const j = wrap(i, n), m = wrap(i + 1, n), e = wrap(i + 2, n), at = (q: number, l: Float64Array, c: Float64Array) => c[q] + l[q] * sg * bar[q], off = Math.hypot((at(j, t.lx, t.x) + at(e, t.lx, t.x)) / 2 - at(m, t.lx, t.x), (at(j, t.lz, t.z) + at(e, t.lz, t.z)) / 2 - at(m, t.lz, t.z));
    i += i + 2 <= b && off < 0.03 && !fine(j) && !fine(m) ? 2 : 1; yield i;
  }
}
const CH = 110;
interface Strip { pos: number[]; nor: number[]; uv: number[]; ad: number[]; idx: number[] }
const strip = (): Strip => ({ pos: [], nor: [], uv: [], ad: [], idx: [] });
const build = (s: Strip) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(s.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(s.uv, 2)); if (s.ad.length) g.setAttribute('ad', new THREE.Float32BufferAttribute(s.ad, 3)); g.setIndex(s.idx); g.computeBoundingSphere(); return g; };

export function rails(S: Stage) {
  const t = S.t, P = plan(S), three = !S.theme.cliff, n = three ? 3 : 2, sk = railSkin(), Y = yard(S), hi = S.q.level > 0, fine = S.q.level === 2, post = tint(F.galv, 0x74787a, { metal: 0.3, dirt: 0.95 });
  const mat = new THREE.MeshStandardMaterial({ map: sk.map, normalMap: hi ? sk.normalMap : null, roughnessMap: sk.roughnessMap, metalness: 0.3, side: THREE.DoubleSide, normalScale: new THREE.Vector2(0.8, 0.8) });
  mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n float bh=fract(sin(floor(vMapUv.x)*12.99+floor(vMapUv.y)*7.7)*4375.5); diffuseColor.rgb*=.9+.14*bh;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor*=.86+.3*bh;\n#ifdef USE_FOG\n roughnessFactor=mix(roughnessFactor,.2,airMix[0].w*.5);\n#endif').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*(1.-smoothstep(.7,.9,texelRoughness.g));'); }; mat.customProgramCacheKey = () => 'st-rail';
  // Depth from the back and height of the pressed W shape
  const prof: [number, number][] = fine ? [[0, 0], [0.018, 0.008], [0.083, 0.05], [0.083, 0.105], [0.026, 0.14], [0.026, 0.17], [0.083, 0.205], [0.083, 0.26], [0.018, 0.302], [0, 0.31]] : [[0, 0], [0.083, 0.07], [0.026, 0.155], [0.083, 0.24], [0, 0.31]];
  const pn = prof.map((_, i) => { const a = prof[Math.max(i - 1, 0)], b = prof[Math.min(i + 1, prof.length - 1)], dy = b[1] - a[1], dd = b[0] - a[0], l = Math.hypot(dy, dd); return [dy / l, -dd / l]; }), low = three ? 0.1 : 0.2;
  for (let c = 0; c < t.n; c += CH) {
    const s = strip(), end = Math.min(c + CH, t.n);
    for (const sg of [1, -1] as const) {
      const D = sg > 0 ? P.L : P.R, bar = sg > 0 ? t.barL : t.barR; let row = -1; const w = prof.length;
      for (const i of steps(S, c, end, bar, sg, (j) => D.off[j] > 0 || !!D.open[j])) {
        const j = wrap(i, t.n); if (D.open[j]) { row = -1; continue; } const base = s.pos.length / 3, y0 = t.heightAt(j, sg * bar[j]) + low;
        for (let r = 0; r < n; r++) for (let k = 0; k < w; k++) { const d = sg * (bar[j] + D.off[j] + 0.083 - prof[k][0]); s.pos.push(t.x[j] + t.lx[j] * d, y0 + r * 0.312 + prof[k][1], t.z[j] + t.lz[j] * d); s.nor.push(-sg * t.lx[j] * pn[k][0], pn[k][1], -sg * t.lz[j] * pn[k][0]); s.uv.push((i * t.ds) / 4, r + prof[k][1] / 0.311); }
        if (row >= 0) for (let r = 0; r < n; r++) for (let k = 0; k < w - 1; k++) { const a = row + r * w + k, b = base + r * w + k; if (sg < 0) s.idx.push(a, a + 1, b, b, a + 1, b + 1); else s.idx.push(a, b, a + 1, a + 1, b, b + 1); } row = base;
      }
      const gap = t.n > 3000 || !fine ? 2 : 1; for (let i = c; i < end; i += gap) { const j = wrap(i, t.n); if (D.open[j] || D.open[wrap(i + 1, t.n)]) continue; const d = sg * (bar[j] + D.off[j] + 0.15), top = n * 0.312 + low + 0.06; Y.kit(t.x[j] + t.lx[j] * d, t.heightAt(j, sg * bar[j]), t.z[j] + t.lz[j] * d, Math.atan2(t.tx[j], t.tz[j]), 'small').box(0.11, top + 0.7, 0.07, 0, -0.7, 0, post); }
    }
    if (s.idx.length) S.mesh(build(s), mat, { cast: fine && casts(S), reach: REACH.rail });
  }
}

export function walls(S: Stage) {
  const t = S.t, P = plan(S), white = !S.theme.city, sk = wallSkin(white), rng = new Rng(t.def.id + 'wall'), H = 1.05;
  const mat = new THREE.MeshStandardMaterial({ map: sk.map, normalMap: S.q.level ? sk.normalMap : null, roughnessMap: sk.roughnessMap, metalness: 0 });
  // Adverts are painted on: the wall's own relief, chips and scuffs show through
  mat.onBeforeCompile = (s) => { s.uniforms.sheet = { value: sheet() }; s.uniforms.grime = { value: grime() }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 ad; varying vec3 vAd;').replace('#include <uv_vertex>', '#include <uv_vertex>\n vAd=ad;'); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', unlit()).replace('#include <common>', '#include <common>\nvarying vec3 vAd; uniform sampler2D sheet,grime;').replace('#include <map_fragment>', `
    // Every 4 m panel shows one of the two cast ones, as it is or turned round, so that no stain comes back at a steady beat
    float pn=floor(vMapUv.x*2.),ph=fract(sin(pn*12.9898)*43758.55),turn=step(.5,fract(ph*7.3))*2.-1.,pq=fract(vMapUv.x*2.); vec2 pu=vec2(((turn>0.?pq:1.-pq)+step(.5,ph))*.5,vMapUv.y),pdx=dFdx(vMapUv),pdy=dFdy(vMapUv); vec4 wl=textureGrad(map,pu,pdx,pdy); float hy=vMapUv.y*1.12; diffuseColor.rgb*=wl.rgb*(.86+.2*fract(ph*31.7));
    { float l=dot(diffuseColor.rgb,vec3(.33)); vec3 a=texture2D(sheet,vAd.xy).rgb; vec4 g1=texture2D(grime,vMapUv*vec2(.31,.2)),g2=texture2D(grime,vMapUv*vec2(2.7,.6)); float keepIt=vAd.z*smoothstep(.02,.1,l)*(.975+.025*smoothstep(.2,.55,g2.b)); diffuseColor.rgb=mix(diffuseColor.rgb,a*(.45+min(l,.75)*.62),keepIt)*(.74+.4*g1.r);
      vec4 g3=texture2D(grime,vMapUv*vec2(.43,1.)+.37); float low=smoothstep(.1+.16*g2.r,.0,hy),scuff=g3.a*smoothstep(.46,.6,texture2D(grime,vMapUv*vec2(.17,.02)).r)*smoothstep(.12,.3,hy)*smoothstep(.85,.6,hy); // soil thrown up along the foot, rubber at the height of a tyre, runs from the top edge
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.064,.05),low*.72+.3*g2.g*smoothstep(.25,1.,hy)*g1.r); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02),scuff*.75); }`)
    .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0', '(textureGrad(normalMap,pu,pdx,pdy).xyz*2.-1.)*vec3(turn,1.,1.)')).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness*textureGrad(roughnessMap,pu,pdx,pdy).g;\n#ifdef USE_FOG\n roughnessFactor=mix(roughnessFactor,.22,airMix[0].w*.55); diffuseColor.rgb*=1.-.35*airMix[0].w;\n#endif').replace('#include <metalnessmap_fragment>', NO_METAL); }; mat.customProgramCacheKey = () => 'st-wall';
  const prof: [number, number][] = [[0, -0.5], [0, H - 0.05], [0.05, H], [0.27, H], [0.32, H - 0.05], [0.32, -0.7]], AL = 4, every = S.theme.city ? 1 : t.def.scenery === 'speedway' ? 1.4 : 0.8;
  const paint = [new Int8Array(t.n).fill(-1), new Int8Array(t.n).fill(-1)], pos = [new Uint8Array(t.n), new Uint8Array(t.n)];
  // Runs of two to four boards, each of another company: the same one side by side reads as a copy
  for (const q of [0, 1]) for (let i = 4; i < t.n - AL * 4;) { const run = rng.int(2, 4), a = rng.int(0, ADS_N - 1), D = q ? P.R : P.L; if (rng.next() < every * 0.6) for (let r = 0; r < run; r++) for (let k = 0; k < AL; k++) { const j = i + r * (AL + 1) + k; if (j < t.n && !D.off[j] && !D.open[j]) { paint[q][j] = (a + r * 5) % ADS_N; pos[q][j] = k; } } i += run * (AL + 1) + rng.int(3, 26); }
  for (let c = 0; c < t.n; c += CH) {
    const s = strip(), end = Math.min(c + CH, t.n);
    for (const sg of [1, -1] as const) {
      const D = sg > 0 ? P.L : P.R, bar = sg > 0 ? t.barL : t.barR, q = sg > 0 ? 0 : 1, list = [...steps(S, c, end, bar, sg, (j) => D.off[j] > 0 || !!D.open[j] || paint[q][j] >= 0)];
      for (let z = 0; z < list.length - 1; z++) {
        const i0 = list[z], i1 = list[z + 1], j0 = wrap(i0, t.n), j1 = wrap(i1, t.n); if (D.open[j0] || D.open[j1]) continue; const a = paint[q][j0], y0 = t.heightAt(j0, sg * bar[j0]), y1 = t.heightAt(j1, sg * bar[j1]);
        for (let k = 0; k < prof.length - 1; k++) {
          const p = prof[k], r = prof[k + 1], dd = r[0] - p[0], dy = r[1] - p[1], l = Math.hypot(dd, dy), nl = -sg * (dy / l), ny = dd / l, b = s.pos.length / 3, face = k === 0 && a >= 0, pr: Print | null = face ? AD(a) : null, m = pos[q][j0];
          for (const [j, i, y] of [[j0, i0, y0], [j1, i1, y1]] as const) for (const e of [p, r]) {
            const lowEdge = face && e === p, h = lowEdge ? 0.05 : e[1], d = sg * (bar[j] + D.off[j] + e[0]); s.pos.push(t.x[j] + t.lx[j] * d, y + (lowEdge ? 0.05 : e[1]), t.z[j] + t.lz[j] * d); s.nor.push(t.lx[j] * nl, ny, t.lz[j] * nl); s.uv.push((i * t.ds) / 8, k === 0 || k === 4 ? clamp(h, 0.01, H) / 1.12 : 0.9 + k * 0.02);
            if (pr) { const f = (m + (i === i0 ? 0 : 1)) / AL, g = sg > 0 ? f : 1 - f; s.ad.push(lerp(pr[0], pr[2], g), e === p ? pr[1] : pr[3], 1); } else s.ad.push(0, 0, 0);
          }
          if (sg < 0) s.idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); else s.idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
          if (face) { const o = s.pos.length / 3; for (const [j, i, y] of [[j0, i0, y0], [j1, i1, y1]] as const) for (const h of [-0.5, 0.05]) { const d = sg * (bar[j] + D.off[j]); s.pos.push(t.x[j] + t.lx[j] * d, y + h, t.z[j] + t.lz[j] * d); s.nor.push(t.lx[j] * nl, 0, t.lz[j] * nl); s.uv.push((i * t.ds) / 8, 0.02); s.ad.push(0, 0, 0); } if (sg < 0) s.idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); else s.idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
        }
      }
    }
    if (s.idx.length) S.mesh(build(s), mat, { cast: casts(S), receive: casts(S), reach: REACH.rail });
  }
}

/** Woven wire drawn from its exact average over each pixel, so it turns into a thin veil with distance and never sparkles. */
function fenceMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x4c5052, roughness: 0.55, metalness: 0.45, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vF=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vF; float sumTo(float x,float d){ return floor(x)*d+min(fract(x),d); }
      float wires(float x,float d){ float w=max(fwidth(x),1e-4); return clamp((sumTo(x+w*.5+d*.5,d)-sumTo(x-w*.5+d*.5,d))/w,0.,1.); }`)
      .replace('#include <map_fragment>', 'float a1=wires((vF.x+vF.y*1.1)/.062,.08),a2=wires((vF.x-vF.y*1.1)/.062,.08),a3=wires(vF.y/.62,.034); diffuseColor.a=1.-(1.-a1)*(1.-a2)*(1.-a3);');
  }; m.customProgramCacheKey = () => 'st-fence'; return m;
}
export function fences(S: Stage) {
  const t = S.t, P = plan(S), Y = yard(S), mat = fenceMaterial(), wall = S.theme.barrier === 'concrete', lo = wall ? 1.03 : 0.15, hi = wall ? 3.7 : 3.5, back = wall ? 0.16 : 0.42, tip = 0.62, rows: [number, number][] = [[lo, 0], [hi, 0], [hi + 0.42, tip]]; let any = false;
  for (let c = 0; c < t.n; c += CH) {
    const s = strip(), end = Math.min(c + CH, t.n);
    for (const sg of [1, -1] as const) {
      const D = sg > 0 ? P.L : P.R, bar = sg > 0 ? t.barL : t.barR; let row = -1;
      for (let i = c; i <= end; i += 1) {
        const j = wrap(i, t.n); if (!D.fence[j] || D.open[j]) { row = -1; continue; } const d = sg * (bar[j] + D.off[j] + back), y = t.heightAt(j, sg * bar[j]), b = s.pos.length / 3, x = t.x[j] + t.lx[j] * d, z = t.z[j] + t.lz[j] * d;
        for (const [h, e] of rows) { s.pos.push(x - t.lx[j] * sg * e, y + h, z - t.lz[j] * sg * e); s.nor.push(-sg * t.lx[j], 0, -sg * t.lz[j]); s.uv.push(i * t.ds, h + e * 0.5); } if (row >= 0) for (const q of [0, 1]) s.idx.push(row + q, b + q, row + q + 1, row + q + 1, b + q, b + q + 1); row = b;
        if (i % 2 === 0 && i < end) { const k = Y.kit(x, y, z, Math.atan2(-sg * t.lx[j], -sg * t.lz[j]), 'near'); k.box(0.07, hi - (wall ? 0.9 : -0.5), 0.07, 0, wall ? 0.9 : -0.5, -0.06, F.galv); k.bar([0, hi - 0.03, -0.06], [0, hi + 0.42, tip - 0.06], 0.035, F.galv); if (S.q.level) { const q = Y.kit(x, y, z, Math.atan2(-sg * t.lx[j], -sg * t.lz[j]), 'fine'); for (const [h, e] of [[lo + 0.1, 0], [(lo + hi) / 2, 0], [hi, 0], [hi + 0.42, tip]]) q.box(0.1, 0.05, 0.05, 0, h - 0.02, e, F.steel); } if (i % 8 === 0) k.bar([0, hi * 0.72, -0.08], [0, wall ? 0.6 : 0, -0.85], 0.03, F.galv); }
      }
    }
    if (s.idx.length) (any = true), S.mesh(build(s), mat, { receive: false, reach: REACH.fence });
  }
  if (!any) mat.dispose();
}

/** Stacked tyres: the visible front half, or only the upper tyre for rows hidden behind. */
function stack(top: boolean) {
  const k = new Kit(), rub = { ...F.rubber, c: [1, 1, 1] as [number, number, number], dirt: 0.95 }, R = 0.33, H = 0.2, seg = top ? 7 : 6, a0 = top ? 0 : -0.35, a1 = top ? Math.PI * 2 : Math.PI + 0.35, ring: [number, number, number, number][] = top ? [[R, 0.08, 1, 0], [0.285, 0.195, 0.75, 0.66]] : [[0.285, 0.005, 0.8, -0.6], [R, 0.1, 1, 0], [0.285, 0.195, 0.8, 0.6]], idx: number[] = [];
  const rows = (list: [number, number, number, number, number][]) => { const s = k.n; for (const [r, y, nr, ny, ao] of list) for (let q = 0; q <= seg; q++) { const a = a0 + ((a1 - a0) * q) / seg; k.vert(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a) * nr, ny, Math.sin(a) * nr, rub, undefined, undefined, ao); } for (let r = 0; r < list.length - 1; r++) for (let q = 0; q < seg; q++) { const p = s + r * (seg + 1) + q, u = p + seg + 1; idx.push(p, u, p + 1, p + 1, u, u + 1); } };
  for (let i = top ? 4 : 0; i < 5; i++) rows(ring.map(([r, y, a, b], q) => [r, y + i * H, a, b, q === 1 || top ? 1 : 0.3]));
  const y = 5 * H; rows([[0.285, y - 0.005, 0.3, 0.95, 1], [0.205, y - 0.02, -0.2, 0.98, 0.9], [0.19, y - 0.16, -1, 0, 0.2]]); const g = k.geometry(); g.setIndex(idx); return g;
}
export function tyreWalls(S: Stage) {
  const t = S.t, P = plan(S), Y = yard(S), full = stack(false), cap = stack(true), mat = kitMaterial(), o = new THREE.Object3D(), col = new THREE.Color(), rng = new Rng(t.def.id + 'tyre'), sell = new Rng(t.def.id + 'belt'); S.disposables.push(full, cap, mat); let zone = 0;
  for (const sg of [1, -1] as const) for (const z of (sg > 0 ? P.L : P.R).tyres) {
    const bar = sg > 0 ? t.barL : t.barR, rows = [[], [], []] as THREE.Matrix4[][], cols: number[][] = [[], [], []], o3 = { x: 0, y: 0, z: 0, yaw: 0 }, colour = [0x8c1d17, 0x23436f, 0xb58a1c][zone++ % 3];
    for (let s = z.from * t.ds, k = 0; s < z.to * t.ds; s += 0.69, k++) for (let r = 0; r < (S.q.level || !z.belt ? 2 : 1); r++) {
      const at = s + (r % 2) * 0.34, d = sg * (t.sample(bar, at) + 0.37 + r * 0.6 + (z.belt ? 0.05 : 0)); t.at(at, d, o3); const j = Math.floor(wrap(at, t.length) / t.ds) % t.n; o.position.set(o3.x, t.heightAt(j, sg * t.sample(bar, at)) - 0.02, o3.z); o.rotation.set(0, Math.atan2(-sg * t.lx[j], -sg * t.lz[j]) + (rng.next() - 0.5) * 0.12, 0); o.scale.set(1, 0.97 + rng.next() * 0.05, 1); o.updateMatrix(); const q = r || z.belt ? 1 : 0; rows[q].push(o.matrix.clone()); cols[q].push(!z.belt && !r && Math.floor(k / 6) % 2 ? (Math.floor(k / 12) % 2 ? 0xa9a9a1 : colour) : 0x17171a);
    }
    rows.forEach((ms, q) => { if (!ms.length) return; const im = new THREE.InstancedMesh(q ? cap : full, mat, ms.length); ms.forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, col.set(cols[q][i])); }); im.castShadow = S.q.shadows && casts(S) && !q; im.receiveShadow = casts(S); S.show(im, REACH.small); });
    if (z.belt) { // conveyor belt bolted across the front, painted and sold by the metre
      const A = 4, a = sell.int(0, ADS_N - 1), P2 = AD(a), bases = [colour, 0xd4d4ce]; let run = 0;
      for (let i = z.from; i < z.to; i++, run++) {
        const j0 = wrap(i, t.n), j1 = wrap(i + 1, t.n), pt = (j: number, h: number, back = 0): [number, number, number] => { const d = sg * (bar[j] + 0.03 + back); return [t.x[j] + t.lx[j] * d - t.x[j0], t.heightAt(j, sg * bar[j]) + h - t.y[j0], t.z[j] + t.lz[j] * d - t.z[j0]]; }, k = Y.kit(t.x[j0], t.y[j0], t.z[j0], 0, 'small');
        const L = sg > 0 ? j0 : j1, R = sg > 0 ? j1 : j0, block = Math.floor(run / A), sold = block % 3 === 1 && i - (run % A) + A <= z.to, f = (run % A) / A, e = f + 1 / A, pr: Print | undefined = sold ? (sg < 0 ? [lerp(P2[0], P2[2], 1 - e), P2[1], lerp(P2[0], P2[2], 1 - f), P2[3]] : [lerp(P2[0], P2[2], f), P2[1], lerp(P2[0], P2[2], e), P2[3]]) : undefined, fi = fin(sold ? 0xffffff : bases[(block >> 1) % 2], 0.62, 0, { dirt: 0.75 });
        k.quad(pt(L, 0.03), pt(R, 0.03), pt(R, 0.98), pt(L, 0.98), fi, pr); k.quad(pt(L, 0.98), pt(R, 0.98), pt(R, 0.98, 0.03), pt(L, 0.98, 0.03), F.black);
        if (S.q.level) { const g = Y.kit(t.x[j0], t.y[j0], t.z[j0], 0, 'fine'), P = (u: number, h: number, back: number) => { const a = pt(L, h, back), b = pt(R, h, back); return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)] as [number, number, number]; }, w = 0.028 / t.ds, patch = (u: number, h: number, hw: number, hh: number, out: number, f: Finish) => g.quad(P(u - hw, h - hh, -out), P(u + hw, h - hh, -out), P(u + hw, h + hh, -out), P(u - hw, h + hh, -out), f);
          if (run % 2 === 0) patch(w, 0.5, w * 0.35, 0.47, 0.004, F.black); for (const u of run % 2 ? [0.5] : [3 * w, 0.5]) for (const h of [0.2, 0.8]) { patch(u, h - 0.012, w * 1.35, 0.046, 0.005, F.black); patch(u, h, w * 1.1, 0.034, 0.012, F.galv); patch(u, h, w * 0.45, 0.014, 0.024, F.steel); } } // sewn every other metre or so, held by bolts on big washers
      }
    }
  }
}

/** Where marshals keep watch: sample of the lap and side of the road, always outside the bend. */
export const posts = (t: Track) => { const n = Math.max(3, Math.round(t.length / 420)); return Array.from({ length: n }, (_, q) => { const i = Math.round(((q + 0.5) / n) * t.n); return { i, sg: (t.kappa[wrap(i, t.n)] > 0 ? -1 : 1) as 1 | -1 }; }); };
/** Boards that count down to the braking point, bend markers, marshal posts, and cameras on scaffolds. */
export function trackside(S: Stage) {
  const t = S.t, P = plan(S), Y = yard(S), rng = new Rng(t.def.id + 'side'), clear = (i: number, sg: number) => !(t.inPitRange(wrap(i, t.n)) && sg === t.pit.side);
  const facing = (i: number, sg: number, d: number, kind: 'near' | 'small' = 'near') => { const p = beside(S, i, sg, d), j = p.j; return Y.kit(p.x, p.y, p.z, Math.atan2(-t.tx[j], -t.tz[j]), kind); };
  for (const c of P.corners) {
    if (c.drop > 15 && !S.theme.cliff) [150, 100, 50].forEach((m, q) => { const i = c.turn - Math.round(m / t.ds); if (!clear(i, c.out)) return; const D = c.out > 0 ? P.L : P.R, up = D.fence[wrap(i, t.n)] ? 1.1 : 1.2, k = facing(i, c.out, D.off[wrap(i, t.n)] + 0.62); for (const x of [-0.36, 0.36]) k.box(0.06, up + 1.5, 0.05, x, -0.6, -0.06, F.galv); k.box(1, 1, 0.03, 0, up, 0, F.white, SIGN(q)); });
    if (S.theme.city || S.theme.cliff) for (let q = 0; q < 3; q++) { const i = c.apex - 6 + q * 6, D = c.out > 0 ? P.L : P.R; if (!clear(i, c.out)) continue; const p = beside(S, i, c.out, D.off[wrap(i, t.n)] + 0.5), k = Y.kit(p.x, p.y, p.z, p.yaw, 'small'); for (const x of [-0.6, 0.6]) k.box(0.07, 2.3, 0.06, x, -0.5, -0.06, F.galv); k.box(1.7, 0.85, 0.04, 0, 1.05, 0, F.white, SIGN(c.out > 0 ? 4 : 3)); }
  }
  for (const { i, sg } of posts(t)) {
    const j = wrap(i, t.n); if (!clear(i, sg) || S.theme.city) continue; const p = beside(S, i, sg, 2.6), D = sg > 0 ? P.L : P.R; if (D.off[j] || S.clearance(p.x, p.z) < 1.8 || Math.abs(p.y - t.heightAt(j, sg * (sg > 0 ? t.barL[j] : t.barR[j]))) > 1.2) continue;
    p.y += 0.5; occupy(S, p.x, p.z, p.yaw, 3.6, 2.4); const k = Y.kit(p.x, p.y, p.z, p.yaw, 'near'), or = F.orange; k.box(2.6, 2.2, 2, 0, -1.9, 0, F.concrete); // high enough to see over the boards
    for (const x of [-1.2, 1.2]) for (const z of [-0.9, 0.9]) k.box(0.07, 2.5, 0.07, x, 0.3, z, F.galv); k.box(2.8, 0.09, 2.3, 0, 2.75, 0, or); k.box(2.5, 1, 0.05, 0, 0.3, 0.92, F.white, SIGN(6)); k.box(2.5, 1.9, 0.05, 0, 0.6, -0.92, tint(F.white, 0x8f9499)); k.box(0.8, 0.8, 0.04, -0.8, 1.55, 0.95, F.white, SIGN(7)); k.bar([-1, 0.3, 0.6], [-1, 0.85, 0.6], 0.09, F.red, 7);
    for (const x of [-0.12, 0.72]) person(S, { ...p, y: p.y + 0.3 }, x, 0, 0.35, 'marshal'); for (let r = 0; r < 4; r++) k.box(0.28, 0.05, 0.9, 2.35 - r * 0.27, -0.66 + r * 0.23, -0.3, F.galv); for (const z of [-0.73, 0.13]) k.bar([2.45, -0.72, z], [1.4, 0.2, z], 0.03, F.galv, 4); k.box(0.5, 0.45, 0.4, 0.9, 0.3, -0.55, tint(F.white, 0x3a4046)); flag(S, p.x + 1.32 * Math.cos(p.yaw), p.y + 0.3, p.z - 1.32 * Math.sin(p.yaw), 3.1, 0xd6a50c); // two on watch, their steps, box and flag
    const l = facing(i - 3, sg, 0.75, 'small'); l.box(0.09, 2.6, 0.07, 0, -0.5, -0.08, F.galv); l.box(0.95, 0.75, 0.09, 0, 1.7, 0, F.dark); l.box(1.01, 0.03, 0.24, 0, 2.45, 0.08, F.dark); l.panel(0.83, 0.63, 0, 1.76, 0.05, fin(0x0b100e, 0.3, 0, { dirt: 0.3 })); for (let r = 0; r < 12; r++) l.panel(0.07, 0.07, ((r % 4) - 1.5) * 0.2, 1.84 + (r >> 2) * 0.2, 0.055, fin(0x1f9a58, 0.4, 0, { glow: S.time === 'night' ? 0.7 : 0.4, dirt: 0 })); // a panel of lamps, green while the road is clear
  }
  let towers = 0; for (const c of [...P.corners].sort((a, b) => b.drop - a.drop)) {
    if (towers >= 5 || S.theme.city) break; const i = c.apex - 14, p = beside(S, i, c.out, 5.5); if (!clear(i, c.out) || S.clearance(p.x, p.z) < 3 || Math.abs(p.y - t.heightAt(p.j, 0)) > 3) continue; towers++; const k = Y.kit(p.x, p.y, p.z, p.yaw), H = 5.2, w = 1.1;
    for (const x of [-w, w]) for (const z of [-w, w]) k.bar([x, -0.8, z], [x, H + 1.1, z], 0.028, F.galv, 5); for (let l = 0; l < 3; l++) { const y = l * 1.75, a = l % 2 ? 1 : -1; for (const z of [-w, w]) { k.bar([-w, y + 1.75, z], [w, y + 1.75, z], 0.024, F.galv, 4); k.bar([-w * a, y, z], [w * a, y + 1.75, z], 0.022, F.galv, 4); } for (const x of [-w, w]) { k.bar([x, y + 1.75, -w], [x, y + 1.75, w], 0.024, F.galv, 4); k.bar([x, y, -w * a], [x, y + 1.75, w * a], 0.022, F.galv, 4); } }
    k.box(2.4, 0.06, 2.4, 0, H, 0, F.wood); for (const z of [-w, w]) k.bar([-w, H + 1.05, z], [w, H + 1.05, z], 0.024, F.galv, 4); k.box(2.2, 0.72, 0.03, 0, H + 0.12, w + 0.04, F.white, AD(rng.int(0, ADS_N - 1)));
    person(S, { ...p, y: p.y + H + 0.06 }, 0.1, 0, -0.35, 'stand', 0x15181d, 0x1a1d22); for (const x of [-w, w]) for (const z of [-w, w]) k.bar([x, H + 1.1, z], [x, H + 2.35, z], 0.022, F.galv, 4); k.box(2.5, 0.05, 2.5, 0, H + 2.35, 0, fin(0x23374f, 0.75)); for (let r = 0; r < 14; r++) k.box(0.4, 0.03, 0.03, -w - 0.12, 0.2 + r * 0.36, 0.5, F.alu); k.bar([0.2, H, 0.5], [0.2, H + 1.25, 0.5], 0.05, F.dark, 5); k.box(0.3, 0.34, 0.75, 0.2, H + 1.25, 0.55, F.dark); k.bar([0.2, H + 1.42, 0.9], [0.2, H + 1.42, 1.3], 0.11, F.black, 8);
  }
}

/** Free-standing advert boards on posts behind a rail. */
export function boards(S: Stage) {
  const t = S.t, P = plan(S), Y = yard(S), post = S.theme.city ? [] : posts(t), rng = new Rng(t.def.id + 'ads'), night = S.time === 'night'; if (S.theme.barrier === 'concrete') return;
  for (let k = 0; k < S.theme.ads; k++) {
    const i0 = Math.floor(((k + rng.next() * 0.6) / S.theme.ads) * t.n), sg = rng.next() < 0.5 ? 1 : -1, a = rng.int(0, ADS_N - 1), count = rng.int(2, 5), D = sg > 0 ? P.L : P.R;
    for (let q = 0; q < count; q++) { const i = i0 + q * 5, j = wrap(i, t.n); if (post.some((m) => m.sg === sg && Math.abs(loopDelta(m.i, i, t.n)) * t.ds < 6.5)) continue; if ((t.inPitRange(j) && sg === t.pit.side) || Math.abs(t.kappa[j]) > 0.012 || D.off[j] || D.off[wrap(i + 3, t.n)] || D.off[wrap(i - 3, t.n)]) break; const p = beside(S, i, sg, D.fence[j] ? 0.75 : 0.95); if (S.clearance(p.x, p.z) < 0.4) break; const y = t.heightAt(j, sg * (sg > 0 ? t.barL[j] : t.barR[j])), f = fin(0xffffff, 0.55, 0, { glow: night ? 0.25 : 0, dirt: 0.55 }), b = Y.kit(p.x, y, p.z, p.yaw, 'near'); keepOff(S, { ...p, y }, 9.4, -1.5, 0.4); b.box(9, 1.12, 0.05, 0, 0.95, 0, F.alu); b.panel(8.94, 1.08, 0, 0.97, 0.035, f, AD((a + q * 5) % ADS_N)); for (const x of [-4, -1.35, 1.35, 4]) { b.box(0.08, 2.9, 0.08, x, -0.9, -0.08, F.galv); b.bar([x, 1.6, -0.1], [x, -0.4, -1], 0.03, F.galv); } }
  }
}
