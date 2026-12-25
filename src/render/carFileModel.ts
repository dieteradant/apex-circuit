import * as THREE from 'three';
import { clamp } from '../core/math';
import type { CarSpec } from '../data/types';
import { letters } from './carAtlas';
import { sightOf, type FileCar } from './carFile';
import { fileMaterial } from './carFilePaint';
import { CALIPER, CarLod, circuits, gait, shadowPart, SINK, type CarMaterials, type CarModel, type ModelOptions } from './carModel';
import type { Livery } from './carPaint';
import type { Stand } from './lightContact';
import { smearMaterial, wheelGeometry } from './wheels';

/** Spokes at speed, one material for each kind of file in a scene; it goes when the glass of that scene goes. */
const smears = new WeakMap<CarMaterials, Map<object, THREE.Material>>();
function smearOf(M: CarMaterials, pic: FileCar['smear']) { const all = smears.get(M) ?? smears.set(M, new Map()).get(M)!; let m = all.get(pic); if (!m) { all.set(pic, (m = smearMaterial(pic))); M.smear.addEventListener('dispose', () => m!.dispose()); } return m; }
const BLANK = new THREE.Texture();

/** The same as createCarModel, for a body that comes from a file. */
export function createFileCar(car: CarSpec, o: ModelOptions, F: FileCar, M: CarMaterials): CarModel {
  const m = F.meta, race = F.race, b = car.body, root = new THREE.Group(), body = new THREE.Group(), shadows = o.shadows !== false, rim = b.rim ?? 0.3, twin = b.stripe && !race;
  const col = new THREE.Color(o.color), lum = col.getHSL({ h: 0, s: 0, l: 0 }).l, livery: Livery = { mask: BLANK, stripe: new THREE.Color(o.stripe ?? (lum > 0.5 ? 0x15171a : 0xe4e6e4)), bands: new THREE.Vector4(twin ? 0.17 : 0, twin ? 0.085 : 0, 0, 0), trim: new THREE.Color(), trimRM: new THREE.Vector2(), flap: new THREE.Vector3(), tail: { value: new THREE.Vector4(...m.tail, 0) }, dirt: new THREE.Vector3(o.driver === false ? 0.04 : race ? 0.75 : 0.5, b.wheelbase / 2, -b.wheelbase / 2) };
  const turn = Array.from({ length: 8 }, () => new THREE.Matrix4()), blur = { value: new THREE.Vector4() }, paint = fileMaterial(o.color, car.year, o.clearcoat !== false, livery, letters(car, o.number ?? 7), F.sheet, turn, blur, F.sheets && { sheets: F.sheets, team: o.dress === 'plain' || !race ? null : o.dress ?? teamOf(o.color, `${car.id}${o.number}`) });
  // A wheel chosen in the garage replaces the modelled one, also in the versions that carry their wheels
  const chosen = o.wheel !== undefined && o.wheel !== b.wheel ? o.wheel : null, lod = new CarLod(o.clearcoat === false ? 8 : 14);
  F.levels.forEach((l, i) => {
    const g = new THREE.Group(), skin = new THREE.Mesh(l.body, paint), [a, n] = chosen !== null && l.wheelsAt >= 0 ? [0, l.wheelsAt] : l.show; skin.castShadow = skin.receiveShadow = shadows; if (l.body.drawRange.count !== n) { if (l.body.drawRange.count === Infinity) l.body.setDrawRange(a, n); else { skin.geometry = same(l.body); skin.geometry.setDrawRange(a, n); } }
    shadowPart(skin, ...l.shadow); g.add(skin); if (l.glass) { const p = new THREE.Mesh(l.glass, M.glass); p.renderOrder = 3; g.add(p); } lod.addLevel(g, i * lod.reach);
  });
  body.add(lod); root.add(body);
  const wheels: THREE.Group[] = [], spinners: THREE.Object3D[] = [], hash = [...car.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7) >>> 0, looks: { sharp: THREE.Mesh; cal: THREE.Mesh; still: THREE.Mesh; smear: THREE.Mesh; plain: THREE.Mesh | null }[] = [];
  for (let i = 0; i < 4; i++) {
    const e = i > 1 ? 1 : 0, W = F.wheel[e], left = i % 2 === 0, side = left ? 0 : 1, G = chosen === null ? null : wheelGeometry(chosen, rim, F.half[e] * 2, car.maker, CALIPER[car.power > 220 || race ? hash % 4 : 2], race), g = new THREE.Group(), spin = new THREE.Group(), hold = new THREE.Group(), fix = new THREE.Group(); g.position.set((left ? 1 : -1) * F.seat[e][0], rim - SINK, F.seat[e][2]); if (!left) hold.rotation.y = fix.rotation.y = Math.PI;
    const mk = (geo: THREE.BufferGeometry | undefined, mat: THREE.Material, to: THREE.Object3D) => { const q = new THREE.Mesh(geo ?? NONE, mat); q.receiveShadow = shadows; q.matrixAutoUpdate = false; to.add(q); return q; }, q = { sharp: mk(G?.sharp ?? W.sharp, M.wheel, hold), cal: mk(G?.caliper ?? W.caliper?.[side], M.wheel, fix), still: mk(G?.still ?? W.round[side], M.wheel, fix), smear: mk(G?.smear ?? W.smear, G ? M.smear : smearOf(M, F.smear), hold), plain: G ? mk(G.far, M.wheel, hold) : null };
    q.smear.renderOrder = 3; q.still.visible = q.smear.visible = false; if (q.plain) q.plain.visible = false; for (const o of [hold, fix]) { o.updateMatrix(); o.matrixAutoUpdate = false; } spin.add(hold); g.add(spin, fix); root.add(g); wheels.push(g); spinners.push(spin); looks.push(q);
  }
  root.userData.stand = { wheels, R: rim - SINK, x: [F.seat[0][0], F.seat[1][0]], half: F.half } satisfies Stand; root.userData.lamps = { head: m.head, tail: m.tail }; root.userData.pipe = m.pipe ? [m.pipe[0], m.pipe[1], m.pipe[2] - 0.04] : null;
  // Near the camera the wheels are meshes of their own; further away they are part of the body and are turned by its shader
  const run = gait(spinners, root), show = (level: number, fast: boolean) => {
    looks.forEach((q, i) => { const f = fast && !run.locked[i], near = level === 0; blur.value.setComponent(i, f ? 1 : 0); q.sharp.visible = q.cal.visible = near && !f; q.still.visible = q.smear.visible = near && f; if (q.plain) q.plain.visible = !near; });
    if (level && chosen === null) for (let i = 0; i < 4; i++) { const g = wheels[i], p = F.seat[i > 1 ? 1 : 0]; g.updateMatrix(); BACK.makeTranslation((i % 2 ? 1 : -1) * p[0], -rim, -p[2]); turn[i + 4].multiplyMatrices(g.matrix, BACK); spinners[i].updateMatrix(); turn[i].multiplyMatrices(g.matrix, spinners[i].matrix).multiply(BACK); }
  };
  lod.onLevel = (_near, _share, l) => show(l, run.step());
  const eye = new THREE.Vector3(m.skull[0], m.skull[1] + 0.02, clamp(m.skull[2] + 0.06, m.foot - 1.45, m.foot - 0.98)), glow = paint.glow;
  return {
    root, body, wheels, spinners, paint, length: b.length, hoodY: m.hood, eye, headZ: m.size.nose, screenZ: m.foot, sight: sightOf(car),
    setLights: (h, br) => circuits(glow, livery.tail.value, h, br), setCockpit(on) { lod.visible = !on; if (on) show(0, run.fast); },
    dispose() { paint.dispose(); if (!o.mats) Object.values(M).forEach((q) => q.dispose()); },
  };
}
const NONE = new THREE.BufferGeometry(), BACK = new THREE.Matrix4(); NONE.setAttribute('position', new THREE.Float32BufferAttribute([], 3)); NONE.setAttribute('normal', new THREE.Float32BufferAttribute([], 3)); // without normals three.js compiles a version for flat faces, in which vNormal does not exist and lightShadow.ts fails
/** Second and third colours of the teams. */
const TEAMS: [string, string][] = [['#ff6a00', '#f2f2f0'], ['#f2f2f0', '#12161c'], ['#ffc814', '#12161c'], ['#c40d22', '#f2f2f0'], ['#12a5c8', '#f2f2f0'], ['#7ccb1e', '#12161c'], ['#12161c', '#ff6a00']];
/** One that stands out from the car's own colour, the same one every time. */
function teamOf(color: string, name: string) { const c = new THREE.Color(color), far = (h: string) => { const q = new THREE.Color(h); return Math.hypot(Math.sqrt(q.r) - Math.sqrt(c.r), Math.sqrt(q.g) - Math.sqrt(c.g), Math.sqrt(q.b) - Math.sqrt(c.b)); }, ok = TEAMS.filter(([a]) => far(a) > 0.55), h = [...name].reduce((s, q) => (s * 31 + q.charCodeAt(0)) >>> 0, 7), [second, third] = ok[h % ok.length]; return { second, third }; }
/** The same corners with a drawn stretch of its own. */
function same(g: THREE.BufferGeometry) { const q = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) q.setAttribute(k, g.attributes[k]); q.setIndex(g.index); q.boundingBox = g.boundingBox; q.boundingSphere = g.boundingSphere; return q; }
