import * as THREE from 'three';
import { clamp, lerp } from '../core/math';
import type { CarSpec } from '../data/types';
import { letters } from './carAtlas';
import { manned } from './carDriver';
import { join } from './carMesh';
import { buildBody, makerWheel, wheelWidth, type Built } from './carBody';
import { clockNow, glassMaterial, paintMaterial, partsMaterial, type Livery } from './carPaint';
import type { V3 } from './carShape';
import type { Stand } from './lightContact';
import { onBelt } from './carSkin';
import { fileCar } from './carFile';
import { createFileCar } from './carFileModel';
import { smearMaterial, wheelGeometry } from './wheels';

export { BodySurface } from './carShape';
export interface CarModel {
  root: THREE.Group; body: THREE.Group; wheels: THREE.Group[]; spinners: THREE.Object3D[];
  paint: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial;
  setLights(head: boolean, brake: number): void; setCockpit(on: boolean): void; dispose(): void;
  length: number; hoodY: number; eye: THREE.Vector3; headZ: number; /** Where the windscreen meets the bonnet. */ screenZ: number; /** least slope at which the driver looks down on the body in front of him; the cockpit view presses the bonnet down to it */ sight?: number;
}
// Materials shared by every car in one scene. Never share them between scenes: three.js keeps the
// shadow and environment state of the scene that used a material last, and the parts then fail to draw.
export const carMaterials = () => ({
  wheel: partsMaterial(null, true), smear: smearMaterial(), glass: glassMaterial(),
});
export type CarMaterials = ReturnType<typeof carMaterials>;
export interface ModelOptions { color: string; wheel?: number; number?: number; clearcoat?: boolean; shadows?: boolean; stripe?: string; mats?: CarMaterials; /** false: nobody in the car */ driver?: boolean; /** race cars from files with sheets: a team's second and third colour, or no dress at all; left out: a team is picked to go with the colour */ dress?: { second: string; third: string; number?: boolean } | 'plain' }

/** Shows the detailed car near the camera, a light one further away and, if there is one, a very light one beyond three times that. What counts is size in the picture, so a long lens keeps the detail. */
export class CarLod extends THREE.LOD {
  /** Called once per view with the choice and the distance as a share of the reach. */ onLevel: ((near: boolean, share: number, level: number) => void) | null = null; private near = true; private far = false;
  constructor(public reach = 14) { super(); }
  override update(camera: THREE.Camera) {
    const cam = camera as THREE.PerspectiveCamera, zoom = cam.isPerspectiveCamera ? Math.tan((cam.getEffectiveFOV() * Math.PI) / 360) / 0.55 : 1; A.setFromMatrixPosition(camera.matrixWorld); B.setFromMatrixPosition(this.matrixWorld); const d = A.distanceTo(B) * zoom; this.near = d < this.reach * (this.near ? 1.12 : 1);
    this.far = this.levels.length > 2 && d > this.reach * (this.far ? 3 : 3.3); const n = this.near ? 0 : this.far ? 2 : 1;
    this.levels.forEach((l, i) => (l.object.visible = i === n)); this.onLevel?.(this.near, d / this.reach, n);
  }
  override copy(o: this) { super.copy(o); this.reach = o.reach; return this; }
}
const A = new THREE.Vector3(), B = new THREE.Vector3();
/** How far a loaded tyre presses into the road, m: enough to close the gap between two round and rough things. */
export const SINK = 0.005;
export const CALIPER = [0xb8232a, 0xe0b020, 0x9a9da0, 0xc4161c, 0x2a2c2f];

/** Draw only part of a mesh's triangles into the shadow map. */
export function shadowPart(m: THREE.Mesh, start: number, count: number) { const g = m.geometry; m.onBeforeShadow = () => { const r = g.drawRange; m.userData.s = r.start; m.userData.c = r.count; g.setDrawRange(start, count); }; m.onAfterShadow = () => g.setDrawRange(m.userData.s, m.userData.c); }

/** How bright each lamp circuit burns, and the tail lamp's light on the panel round it. */
export function circuits(glow: number[], tail: THREE.Vector4, h: boolean, br: number) { const b = clamp(br, 0, 1) > 0.02; glow[1] = h ? 14 : 0; glow[2] = h ? 4 : 2.4; glow[3] = h ? 2.2 : 0; glow[4] = b ? (h ? 7 : 6) : h ? 2.2 : 0.02; /* in the dark the picture is exposed longer, and more than this would bleach the red */ tail.w = b ? (h ? 1.6 : 0.35) : h ? 0.4 : 0; /* by day the lamp's light on the panel beside it is lost in that of the sky */ glow[6] = h ? 0.16 : 0; }
/** Tells when a car is so fast that its wheels are a blur, and which wheels stand still all the same. The clock stands still in a pause, and so does the choice. */
export function gait(spinners: THREE.Object3D[], root: THREE.Object3D) {
  let t0 = 0; const last = new THREE.Vector3(), spin = [0, 0, 0, 0], q = { fast: false, locked: [false, false, false, false], step() { const t = clockNow(); if (t !== t0) { A.setFromMatrixPosition(root.matrixWorld); const v = A.distanceTo(last) / Math.max(Math.abs(t - t0), 1e-3); if (t0) q.fast = v > (q.fast ? 9 : 11) && v < 150; spinners.forEach((s, i) => { q.locked[i] = Math.abs(s.rotation.x - spin[i]) < 1e-4; spin[i] = s.rotation.x; }); last.copy(A); t0 = t; } return q.fast; } }; return q;
}

/** Build a drivable car model: a body group, four wheel groups and the light callback are all the game needs. The body comes from a file if the car has one and it has arrived (carFile.ts); otherwise it is worked out here. */
export function createCarModel(car: CarSpec, o: ModelOptions): CarModel {
  const file = fileCar(car, o.driver !== false); if (file) return createFileCar(car, o, file, o.mats ?? carMaterials());
  const built: Built = buildBody(car), M = o.mats ?? carMaterials(), S = built.surface, d = built.design, root = new THREE.Group(), body = new THREE.Group(), sh = S.sh, race = S.race, shadows = o.shadows !== false;
  const col = new THREE.Color(o.color), lum = col.getHSL({ h: 0, s: 0, l: 0 }).l, hash = [...car.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7) >>> 0, twin = car.body.stripe && !race;
  const livery: Livery = { mask: built.mask, stripe: new THREE.Color(o.stripe ?? (lum > 0.5 ? 0x15171a : 0xe4e6e4)), bands: new THREE.Vector4(twin ? 0.17 : 0, car.body.stripe ? (twin ? 0.085 : 0.12) : 0, race ? S.W * 0.62 : 0, (hash % 7) / 7), trim: new THREE.Color(d.chromeTrim ? 0xd6d9db : 0x0b0c0e), trimRM: new THREE.Vector2(d.chromeTrim ? 0.08 : d.era === 1 ? 0.5 : 0.14, d.chromeTrim ? 1 : 0), flap: new THREE.Vector3(...d.flap), tail: { value: new THREE.Vector4() }, dirt: new THREE.Vector3(o.driver === false ? 0.04 : race ? 0.75 : 0.5, S.axF, S.axR) };
  const paint = paintMaterial(o.color, car.year, o.clearcoat !== false, livery), parts = partsMaterial(letters(car, o.number ?? 7)), own: THREE.Material[] = [paint, parts];
  const full = manned(car, built, o.driver !== false), levelParts: THREE.Mesh[] = [], lod = new CarLod(o.clearcoat === false ? 8 : 14); built.levels.forEach((l, i) => {
    const g = new THREE.Group(), skin = new THREE.Mesh(l.skin, paint), rest = new THREE.Mesh(full[i], parts), glass = new THREE.Mesh(l.glass, M.glass); skin.castShadow = shadows; skin.receiveShadow = rest.receiveShadow = shadows; glass.renderOrder = 3; shadowPart(skin, i ? 0 : built.split[0], Infinity); g.add(skin, rest, glass); lod.addLevel(g, i ? lod.reach : 0); levelParts.push(rest);
  });
  body.add(lod); root.add(body);
  const wheels: THREE.Group[] = [], spinners: THREE.Object3D[] = [], style = o.wheel ?? makerWheel(car), caliper = CALIPER[car.power > 220 || race ? hash % 4 : 2], looks: { sharp: THREE.Mesh; cal: THREE.Mesh; still: THREE.Mesh; smear: THREE.Mesh; plain: THREE.Mesh }[] = [], seats: Parameters<typeof join>[1] = [];
  for (let i = 0; i < 4; i++) {
    const w = wheelWidth(car, i > 1), z = i < 2 ? S.axF : S.axR, g = new THREE.Group(), turn = new THREE.Group(), hold = new THREE.Group(), fix = new THREE.Group(), G = wheelGeometry(style, S.rim, w, car.maker, caliper, race), left = i % 2 === 0; g.position.set((left ? 1 : -1) * (S.wheelFace(z) - w / 2 - 0.014), S.rim - SINK, z); if (!left) hold.rotation.y = fix.rotation.y = Math.PI; seats.push({ g: G.far, at: g.position.toArray(), back: !left });
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, to: THREE.Object3D) => { const m = new THREE.Mesh(geo, mat); m.receiveShadow = shadows; m.matrixAutoUpdate = false; to.add(m); return m; }, q = { sharp: mk(G.sharp, M.wheel, hold), cal: mk(G.caliper, M.wheel, fix), still: mk(G.still, M.wheel, fix), smear: mk(G.smear, M.smear, hold), plain: mk(G.far, M.wheel, hold) }; q.smear.renderOrder = 3; q.still.visible = q.smear.visible = q.plain.visible = false; for (const o of [hold, fix]) { o.updateMatrix(); o.matrixAutoUpdate = false; }
    turn.add(hold); g.add(turn, fix); root.add(g); wheels.push(g); spinners.push(turn); looks.push(q);
  }
  root.userData.stand = { wheels, R: S.rim - SINK, x: [wheels[0].position.x, wheels[2].position.x], half: [wheelWidth(car, false) / 2, wheelWidth(car, true) / 2] } satisfies Stand;
  // The far level carries its wheels in the same mesh as the other parts
  const look = o.driver === false ? style + 100 : style; let farParts = built.far.get(look); if (!farParts) built.far.set(look, (farParts = join(full[1], seats))); levelParts[1].geometry = farParts;
  // Where the lamps are, for halos and beams: the outermost light that burns on the car's left, or else the middle of the outer lamp's opening
  const lampAt = (use: 'lamp' | 'rear'): V3 => { const h = d.holes.filter((q) => q.use === use), q = h.find((k) => !k.mid) ?? h[0], a0 = q ? Math.max(...q.poly.map((p) => p[0])) : 0.6, y = q ? q.poly.reduce((s, p) => s + p[1], 0) / q.poly.length : 0.65, low = q ? Math.min(...q.poly.map((p) => Math.abs(p[0]))) : 0.4, on = h.flatMap((k) => k.units ?? []).filter((v) => v.a > 0 && v.glow === (use === 'lamp' ? 'head' : 'tail')).sort((v, w) => w.a - v.a)[0], p = on ? onBelt(S, (on.a + (on.a2 ?? on.a)) / 2, (on.y + (on.y2 ?? on.y)) / 2, use === 'rear') : onBelt(S, q?.mid ? a0 * 0.85 : lerp(low, a0, 0.55), y, use === 'rear'); return p; }; root.userData.lamps = { head: lampAt('lamp'), tail: lampAt('rear') }; livery.tail.value.set(...(root.userData.lamps.tail as V3), 0);
  // Fast wheels are a blur, and a plain disc will do for it a few car lengths away
  let near = true, close = true; const run = gait(spinners, root);
  const show = () => looks.forEach((q, i) => { const f = run.fast && !run.locked[i]; q.sharp.visible = q.cal.visible = near && !f; q.still.visible = q.smear.visible = near && f && close; q.plain.visible = near && f && !close; });
  lod.onLevel = (n, share) => { near = n; close = share < (close ? 0.6 : 0.52); run.step(); show(); };
  const [c0, c1] = sh.cabin, top = (u: number) => S.Y(0, S.z(u)), eye = new THREE.Vector3(S.proto ? 0 : 0.378 * S.W, lerp(top(c0), S.H, 0.62), S.z(lerp(c0, c1, S.open ? 1.35 : 1.15)) - 0.12), glow = parts.glow;
  return {
    root, body, wheels, spinners, paint, length: S.L, hoodY: top(c0 * 0.9), eye, headZ: S.zN, screenZ: S.z(c0),
    setLights: (h, br) => circuits(glow, livery.tail.value, h, br),
    setCockpit(on) { lod.visible = !on; if (on) { near = close = true; show(); } },
    dispose() { own.forEach((m) => m.dispose()); if (!o.mats) Object.values(M).forEach((m) => m.dispose()); },
  };
}
