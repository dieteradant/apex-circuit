import * as THREE from 'three';
import { clamp } from '../core/math';
import type { TimeOfDay, Weather } from '../data/types';
import type { Pose } from '../race/replay';
import { newPose, poseOf } from '../race/replay';
import type { Session } from '../race/session';
import type { Scenery, Track } from '../track/track';
import { aimLamps, air, BEAMS, installAtmosphere, setLamps } from './atmosphere';
import { carMaterials, createCarModel, type CarModel } from './carModel';
import { CarEffects } from './carEffects';
import { buildCockpit } from './cockpit';
import { Particles, Rain, SkidMarks } from './effects';
import { ContactShade } from './lightContact';
import { coverSky } from './lightCover';
import { Around } from './lightMirror';
import { RaceSun } from './lightShadow';
import { Streaks } from './lightStreaks';
import { Pacer } from './pacer';
import { alphaHint, Post } from './post';
import { density, type Quality } from './quality';
import { lighting, Sky, type Light } from './sky';
import type { Mover } from './temporal';
import { grime } from './scene/structuresKit';
import { TrackScene } from './trackScene';

/** How much a city nearby lights the night sky. */
const TOWN: Record<Scenery, number> = { city: 1, speedway: 0.5, endurance: 0.45, coast: 0.35, park: 0.35, technical: 0.3, forest: 0.12, alpine: 0.1 };
/** How much of the air's haze hangs near the ground: more between trees and by the sea, less up in the mountains and in dry country. */
const AIR: Partial<Record<Scenery, number>> = { forest: 2, park: 1.5, coast: 1.4, alpine: 0.4, speedway: 0.7 };
/** One three.js world showing a session: track, cars, light, weather and effects. */
export class RaceView {
  readonly scene = new THREE.Scene(); readonly light: Light; readonly models: CarModel[] = []; poses: Pose[] = []; private sky: Sky; private sun: RaceSun; private env: THREE.WebGLRenderTarget; readonly trackScene: TrackScene;
  private turn = 0; readonly skids = new SkidMarks(); readonly fx: Particles; private rain: Rain | null = null; private lineMesh: THREE.Mesh | null = null; private beams: { i: number; d: number }[] = []; private contact: ContactShade; private around: Around | null = null; private solid = new Set<THREE.Object3D>(); private carFx: CarEffects; private cockpit: Record<number, THREE.Group> = {}; private post: Post | null = null; /** On low; else they belong to Post */ private streaks: Streaks | null = null; private pacer = new Pacer(); private dt = 0; private clock = 0;
  private ghost: CarModel | null = null; private mats = carMaterials(); readonly night: boolean; private lampsOn: boolean; private wheel: Record<number, THREE.Object3D> = {}; private drivers: number[]; private eye = new THREE.Vector3();
  constructor(readonly r: THREE.WebGLRenderer, readonly session: Session, readonly track: Track, time: TimeOfDay, readonly weather: Weather, readonly q: Quality) {
    this.drivers = session.players.map((e) => e.index); const players = this.drivers.length;
    const L = (this.light = lighting(time, weather, TOWN[track.def.scenery])); if (track.def.scenery === 'speedway' && weather === 'dry') L.fogD *= 0.5; /* desert air: far ranges keep their colour, a low sun does not drown the road */ this.night = L.night > 0.9; this.lampsOn = L.night > 0.2 || weather === 'wet';
    installAtmosphere(); r.setOpaqueSort(nearFirst); r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = L.exposure;
    this.sky = new Sky(r, L, q.sky, track.def.id.length * 3.1); this.scene.add(this.sky.mesh); this.env = this.sky.environment(); this.scene.environment = this.env.texture; this.scene.environmentIntensity = L.env; this.sky.apply(this.scene, Math.min(...track.y));
    air.airMix.value[0].z = 0; air.airMix.value[0].w = weather === 'wet' ? 1 : 0; setLamps([]); air.beamN.value[0].x = 0;
    const [shade, fall] = air.airCloud.value, far = track.def.id.length * 731; shade.set(far, far * 0.6, weather === 'dry' && time === 'noon' ? 0.72 : 0, 0); fall.set(L.sun.x / L.sun.y, L.sun.z / L.sun.y, 0, 0);
    const sun = (this.sun = new RaceSun(L.sunColor, L.sunI)); sun.position.copy(L.sun); sun.castShadow = q.shadows && L.sunI > 0.05; sun.shadow.mapSize.setScalar(q.shadowSize); sun.shadow.camera.far = q.shadowFar; sun.shadow.radius = q.level > 1 ? 2 : 1; if (L.sunI > 0) this.scene.add(sun);
    this.trackScene = new TrackScene(track, time, weather, q); this.scene.add(this.trackScene.group); if (q.post) coverSky(r, this.trackScene.stage); else air.coverRect.value[0].set(0, 0, 0, 0);
    for (const e of session.cars) {
      const m = createCarModel(e.def.car, { color: e.def.color, wheel: e.def.wheel, number: e.index + 2, clearcoat: q.clearcoat, shadows: q.shadows, mats: this.mats }); m.root.userData.cg = e.v.p.cg; m.root.userData.nose = e.v.p.noseOffset; this.models.push(m); this.scene.add(m.root); this.poses.push(newPose());
    }
    this.scene.add(this.skids.mesh); this.fx = new Particles(q.particles); this.scene.add(this.fx.mesh);
    if (weather === 'wet') { this.rain = new Rain(q.level === 0 ? 900 : 2200, L.night); this.scene.add(this.rain.mesh); }
    this.models.forEach((m) => m.root.traverse((o) => (o.userData.moving = true)));
    this.contact = new ContactShade(this.models.map((m, i) => ({ root: m.root, length: m.length, halfW: session.cars[i].v.p.halfW })), L.sunI > 1 ? 0.62 : 0.86, q.shadows || L.sunI < 1 ? null : L.sun); this.scene.add(this.contact.mesh);
    if (q.around) { this.around = new Around(q.around); this.solid.add(this.trackScene.group).add(sun); }
    const streaks = weather === 'wet' && (q.mirror || !q.post) ? new Streaks(session.cars.length, q.post ? this.trackScene.stage.lamps : null, grime(), L.fogD, !q.post) : null; if (streaks && !q.post) { this.streaks = streaks; this.scene.add(streaks.mesh); }
    this.carFx = new CarEffects(session.cars.map((e) => e.v.p.halfW), this.models, this.skids, this.fx, { wet: weather === 'wet', night: this.night, lampsOn: this.lampsOn, streaks }); this.scene.add(this.carFx.group);
    for (const i of this.drivers) { const c = buildCockpit(this.models[i], session.cars[i].def.car, session.cars[i].v.p.halfW); this.cockpit[i] = c.group; this.wheel[i] = c.wheel; c.group.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of ([] as THREE.Material[]).concat(o.material)) if (m.customProgramCacheKey().startsWith('cabin')) m.defines = { ...m.defines, INDOORS: 1 }; }); }
    if (q.post) { const p = (this.post = new Post(r, q, weather === 'wet', weather === 'dry' && q.level > 1 ? (this.night ? 0.12 : 0.2) : 0, sun, new THREE.Vector4(Math.min(...track.y), L.mist, L.beams * L.fogD * (AIR[track.def.scenery] ?? 1), this.night && air.lampRect.value[0].z > 0 ? (weather === 'wet' ? 0.0005 : 0.0004) : 0), this.night, weather === 'dry' && time === 'noon')); p.streaks = streaks; if (this.night) { p.air.setRGB(1, 0.94, 0.84); p.film.value = 1.6; } else { p.air.copy(L.sunColor).multiplyScalar(L.sunI); if (time === 'sunset') p.air.multiply(L.sunColor); } p.exposure = L.exposure; p.glare = L.glare; p.saturation = L.saturation; p.contrast = L.contrast; p.tint.copy(L.tint); p.sun.copy(L.skySun); if (L.sunI > 1) p.rays.copy(this.sky.glow).lerp(T1.setScalar(Math.max(this.sky.glow.r, this.sky.glow.g)), 0.5).multiplyScalar(0.07); p.key = L.night > 0.9 ? 0.05 : weather === 'wet' ? 0.17 : 0.2; }
    if (q.post) { const seen = new Set<THREE.Material>(); this.models.forEach((m) => m.root.traverse((o) => { if (o instanceof THREE.Mesh) for (const c of ([] as THREE.Material[]).concat(o.material)) if (!c.transparent && !seen.has(c)) { seen.add(c); c.defines = { ...c.defines, CALM: 1 }; if (c instanceof THREE.ShaderMaterial) c.fragmentShader = c.fragmentShader.replace(',2.);', ',3.);'); /* mirrors */ else alphaHint(c, c.userData.fresh ? '2.+2.*fresh' : '2.', c.userData.fresh); } })); } // cars and cockpit stay sharp
    this.movers = this.models.map((m, i) => ({ now: new THREE.Matrix4(), old: new THREE.Matrix4().makeScale(0, 0, 0), half: new THREE.Vector3(session.cars[i].v.p.halfW + 0.35, 1.3, m.length / 2 + 0.35), mid: new THREE.Vector3(0, 0.9, 0) }));
    if (this.around) { const seen = new Set<THREE.Material>(); this.models.forEach((m) => this.around!.use(m.root, seen)); }
  }
  setCockpit(i: number, on: boolean) { if (this.cockpit[i] && this.cockpit[i].visible !== on) { this.cockpit[i].visible = on; this.models[i].setCockpit(on); } }
  setGhost(car: Parameters<typeof createCarModel>[0], color: string) {
    this.dropGhost(); this.ghost = createCarModel(car, { color, clearcoat: false, shadows: false }); const p = this.session.cars[0].v.p; this.ghost.root.userData.cg = p.cg; this.ghost.root.userData.nose = p.noseOffset;
    this.ghost.root.traverse((o) => { if (o instanceof THREE.Mesh) { o.material = new THREE.MeshStandardMaterial({ color: 0xbfe2ee, transparent: true, opacity: 0.2, depthWrite: false, roughness: 0.4 }); o.castShadow = false; } }); this.scene.add(this.ghost.root); this.ghost.root.visible = false;
  }
  private dropGhost() { if (!this.ghost) return; this.scene.remove(this.ghost.root); this.ghost.root.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.Material).dispose(); }); this.ghost.dispose(); this.ghost = null; }
  /** Not while the camera sits inside it: from there its glassy shell would cover the road. */
  showGhost(p: Pose | null) { if (this.ghost) { this.ghost.root.visible = !!p && p.pos.distanceToSquared(this.eye) > 9; if (p) this.pose(this.ghost, p); } }

  private pose(m: CarModel, p: Pose) {
    const cg = m.root.userData.cg, nose = m.root.userData.nose; m.root.quaternion.copy(p.q); m.root.position.set(0, -cg, nose).applyQuaternion(p.q).add(p.pos);
    for (let i = 0; i < 4; i++) { const w = m.wheels[i]; w.userData.y0 ??= w.position.y; w.position.y = w.userData.y0 + p.comp[i]; m.wheels[i].rotation.y = i < 2 ? p.steer : 0; m.spinners[i].rotation.x = p.spin % (Math.PI * 2); }
  }
  /** Push poses to the scene and spawn effects. */
  update(dt: number, wheelInfo: (i: number, w: number) => { x: number; y: number; z: number; surface: string; skid: number } | null) {
    this.dt = dt; const now = performance.now(); if (this.clock && dt > 0) this.pacer.tick((now - this.clock) / 1000); this.clock = now;
    if (!this.q.post) { const d = density(this.q) * this.pacer.scale; if (Math.abs(this.r.getPixelRatio() - d) > 1e-3) this.r.setPixelRatio(d); } // low draws straight to the screen, so the screen itself gets coarser
    air.airMix.value[0].z += dt; air.airCloud.value[0].x += dt * 7; air.airCloud.value[0].y += dt * 3; this.trackScene.update(dt, this.eye); this.rain?.update(dt);
    this.models.forEach((m, i) => { const p = this.poses[i]; this.pose(m, p); m.setLights(this.lampsOn, p.brake); if (this.wheel[i]) this.wheel[i].rotation.z = -p.steer * 5; });
    this.trackScene.stage.stops?.(dt, this.models, this.poses, this.session.cars);
    this.movers.forEach((v, i) => { v.old.copy(v.now); const r = this.models[i].root; r.updateMatrix(); v.now.copy(r.matrix); if (!v.old.elements[0] && !v.old.elements[2]) v.old.copy(v.now); });
    this.carFx.update(dt, this.poses, this.eye, wheelInfo);
    this.contact.update(); this.sky.update(air.airMix.value[0].z); if (this.lampsOn) this.headlights();
  }
  /** Where each car is and was, so that the picture can follow it from frame to frame. */ private movers: Mover[] = [];
  /** The players' headlights and those of the rivals nearest to the camera light the scene. */
  private headlights() {
    const b = this.beams; b.length = 0; this.models.forEach((m, i) => { if (m.root.visible) b.push({ i, d: this.drivers.includes(i) ? -1 : m.root.position.distanceToSquared(this.eye) }); }); b.sort((x, y) => x.d - y.d); const own = this.drivers.length, near = b.findIndex((q) => q.d > 3600), n = Math.min(near < 0 ? b.length : near, own + [0, 1, 3][this.q.level], BEAMS); air.beamN.value[0].x = n; air.beamN.value[0].y = own; air.beamN.value[0].w = this.post?.streaks ? 1 : 0; /* the wet road's shine of single lamps is drawn by those */
    for (let k = 0; k < n; k++) { const m = this.models[b[k].i], e = m.root.matrixWorld.elements, z = m.length / 2 - 0.2, p = air.airBeam.value; F3.set(e[8], e[9] - 0.012, e[10]).normalize(); p[k * 2].set(e[12] + e[4] * 0.66 + e[8] * z, e[13] + e[5] * 0.66 + e[9] * z, e[14] + e[6] * 0.66 + e[10] * z, m.length * 0.15); p[k * 2 + 1].set(F3.x, F3.y, F3.z, (this.night ? 50 : 4) * (b[k].d < 0 ? 1 : 0.1)); }
  }
  sparks(p: Pose, n: number) { for (let i = 0; i < n; i++) this.fx.emit(p.pos.x + (Math.random() - 0.5) * 2, p.pos.y + Math.random() * 0.3, p.pos.z + (Math.random() - 0.5) * 2, p.vel.x * 0.5 + (Math.random() - 0.5) * 6, 1 + Math.random() * 3, p.vel.z * 0.5 + (Math.random() - 0.5) * 6, 0.1, -0.05, 0.45, 1, 0.72, 0.32, 1); }

  /** Coloured guide on the road: green to accelerate, red to brake. */
  racingLine(show: boolean, s: number, speed: number, profile: Float64Array) {
    if (!show) { if (this.lineMesh) this.lineMesh.visible = false; return; }
    const N = 90, t = this.track;
    if (!this.lineMesh) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 12), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 16), 4)); const ix: number[] = []; for (let i = 0; i < N; i++) ix.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3); g.setIndex(ix); this.lineMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, toneMapped: false })); this.lineMesh.frustumCulled = false; this.lineMesh.renderOrder = 2; this.scene.add(this.lineMesh); }
    this.lineMesh.visible = true; const p = this.lineMesh.geometry.attributes.position as THREE.BufferAttribute, c = this.lineMesh.geometry.attributes.color as THREE.BufferAttribute, i0 = Math.floor(s / t.ds) + 3;
    for (let k = 0; k < N; k++) { const i = (i0 + k) % t.n, j = (i + 1) % t.n, dash = i % 3 !== 0, over = speed - profile[i], r = clamp(0.5 + over * 0.13, 0, 1), a = dash ? 0.62 * (1 - k / N) * Math.min(1, k / 4) : 0; for (const [q, ii, sg] of [[0, i, 1], [1, i, -1], [2, j, 1], [3, j, -1]] as const) { const d = t.line[ii] + sg * 0.22; p.setXYZ(k * 4 + q, t.x[ii] + t.lx[ii] * d, t.heightAt(ii, d) + 0.03, t.z[ii] + t.lz[ii] * d); c.setXYZW(k * 4 + q, r > 0.5 ? 0.95 : r * 1.7, r < 0.5 ? 0.78 : (1 - r) * 1.5, 0.12, a); } }
    p.needsUpdate = c.needsUpdate = true;
  }
  /**
   * Behind the loading screen: build every shader program, then draw everything once, first as seen from behind the car and then with nothing
   * left out. The graphics card finishes programs, pictures and shapes at their first use, which would otherwise be a stall in mid race.
   */
  prepare(cam: THREE.PerspectiveCamera) {
    if (this.post) this.post.prepare(this.scene, cam); else this.r.compile(this.scene, cam);
    this.session.cars.forEach((e, i) => poseOf(e.v, this.poses[i])); this.update(0, () => null); const me = this.drivers[0] ?? 0, p = this.poses[me], s = this.r.getSize(new THREE.Vector2()), two = this.drivers.length > 1, rect = { x: 0, y: 0, w: s.x, h: two ? s.y / 2 : s.y };
    cam.position.set(0, 1.6, -6).applyQuaternion(p.q).add(p.pos); cam.lookAt(p.pos); this.racingLine(true, 0, 0, new Float64Array(this.track.n)); this.render(cam, p, rect, two); this.lineMesh!.visible = false;
    const back: (() => void)[] = []; this.drivers.forEach((i) => { this.setCockpit(i, true); back.push(() => this.setCockpit(i, false)); });
    this.scene.traverse((o) => {
      const l = o as unknown as { isLOD?: boolean; autoUpdate: boolean }, q = o as THREE.InstancedMesh, v = o.visible, c = o.frustumCulled; if ((o as THREE.Light).isLight) return; o.visible = true; o.frustumCulled = false; back.push(() => { o.visible = v; o.frustumCulled = c; });
      if (l.isLOD) { const a = l.autoUpdate; l.autoUpdate = false; back.push(() => (l.autoUpdate = a)); } if (q.isInstancedMesh && !q.count) { q.count = 1; back.push(() => (q.count = 0)); }
    });
    this.render(cam, p, rect, two); back.reverse().forEach((f) => f()); const g = this.r.getContext(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); // wait for the card
  }
  render(cam: THREE.PerspectiveCamera, focus: Pose, rect: { x: number; y: number; w: number; h: number }, multi: boolean) {
    this.rain?.follow(cam.position, focus.vel); let turn = (this.turn = (this.turn + 1) % 64), z = 0; for (let f = 0.5; turn; turn >>= 1, f /= 2) z += (turn & 1) * f; air.beamN.value[0].z = z; /* steps of ever other length: even ones could keep pace with the road */
    this.eye.copy(cam.position); cam.aspect = rect.w / rect.h; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); if (this.night) aimLamps(focus.pos.distanceToSquared(cam.position) < 900 ? focus.pos : cam.position);
    if (this.around && !multi) this.around.update(this.r, this.scene, T.copy(focus.pos).setY(focus.pos.y + 0.5), this.solid, this.sun);
    if (this.post) { this.post.movers = this.movers; this.post.render(this.scene, cam, rect, this.dt, this.pacer.scale * this.q.scale); return; }
    this.r.setScissorTest(multi); this.r.setViewport(rect.x, rect.y, rect.w, rect.h); this.r.setScissor(rect.x, rect.y, rect.w, rect.h); this.r.render(this.scene, cam);
  }
  resize(_w: number, _h: number) { this.clock = 0; }
  dispose() {
    // Take every picture used here off the graphics card. Those kept for the next race (texgen keep) are simply sent again when needed.
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) for (const m of ([] as THREE.Material[]).concat(o.material)) for (const v of Object.values(m)) if (v instanceof THREE.Texture && v !== this.env.texture) v.dispose(); });
    this.models.forEach((m) => m.dispose()); this.dropGhost(); if (this.lineMesh) { this.lineMesh.geometry.dispose(); (this.lineMesh.material as THREE.Material).dispose(); } Object.values(this.mats).forEach((m) => m.dispose()); this.trackScene.dispose(); this.skids.dispose(); this.carFx.dispose(); this.fx.dispose(); this.rain?.dispose(); this.env.dispose(); this.contact.dispose(); this.around?.dispose(); air.airCloud.value[0].z = air.beamN.value[0].x = air.beamN.value[0].w = air.airMix.value[0].w = 0; air.airFill.value[0].set(1, 1, 1, 1); this.sky.dispose(); this.post?.dispose(); this.streaks?.dispose(this.r); this.sun.dispose(); setLamps([]); this.r.setOpaqueSort(null as never); this.scene.clear();
  }
}
type Item = { groupOrder: number; renderOrder: number; z: number; id: number; materialVariant: number; material: THREE.Material };
/** Cabin and nearest car first, far things last, so that what they hide is not shaded. In between, things of one material stay together, because changing it costs time. */
const step = (z: number) => (z < 4 && z > -4 ? 0 : z < 60 ? 1 : 2);
const nearFirst = (a: Item, b: Item) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || step(a.z) - step(b.z) || a.material.id - b.material.id || a.materialVariant - b.materialVariant || a.z - b.z || a.id - b.id;
const T = new THREE.Vector3(), F3 = new THREE.Vector3(), T1 = new THREE.Color();
