import * as THREE from 'three';
import { clamp } from '../core/math';
import type { Pose } from '../race/replay';
import type { CarModel } from './carModel';
import { DROP, footing, free, KEEP_ALPHA, OUT, PUFF, quads, SPARK, type Particles, type SkidMarks } from './effects';
import { BeamAir, CarLight } from './effectsLight';
import { Mist, Patter, Spray } from './effectsSpray';
import type { Streaks } from './lightStreaks';

export type WheelInfo = (i: number, w: number) => { x: number; y: number; z: number; surface: string; skid: number } | null;
/** What a cockpit asks for each frame; buildCockpit leaves it in model.root.userData.cockpit. */
export interface CockpitHook { update(dt: number, p: Pose): void; /** Before a view is drawn: draw the mirror. */ before(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera, /** the surroundings were drawn in this frame too */ busy: boolean): void }

/** Where a car's lamps are; the model says so. */
function lampSpots(m: CarModel) { const { head: h, tail: t } = m.root.userData.lamps as { head: number[]; tail: number[] }; return { hx: Math.abs(h[0]), hy: h[1], hz: h[2], tx: Math.abs(t[0]), ty: t[1], tz: t[2] }; }

/** Mouth of the outer tail pipe on the left, found by the soot inside it (see carBody). Cars without one get none lit, see `exhaust`. */
function pipeMouth(root: THREE.Object3D, L: ReturnType<typeof lampSpots>) {
  if (root.userData.pipe) return root.userData.pipe as number[]; const at = [0, 0, 0]; let n = 0, side = 0; root.traverse((o) => {
    const g = (o as THREE.Mesh).geometry, p = g?.attributes.position, m = g?.attributes.aMat?.array, c = g?.attributes.aCol?.array; if (!p || !m || !c || n) return; const soot: number[] = []; for (let i = 0; i < p.count; i++) if (m[i * 4] === 230 && m[i * 4 + 1] === 51 && c[i * 4 + 3] === 51 && p.getZ(i) < 0) { soot.push(i); side = Math.max(side, p.getX(i)); }
    for (const i of soot) if (p.getX(i) > side - 0.08) { at[0] += p.getX(i); at[1] += p.getY(i); at[2] += p.getZ(i); n++; }
  }); return n ? [at[0] / n, at[1] / n, at[2] / n - 0.05] : [L.tx * 0.86, 0.27, L.tz - 0.05];
}

/** Everything the cars give off: lamp glare, beams, tyre smoke, dust and stones, spray and skid marks. */
export class CarEffects {
  readonly group = new THREE.Group(); private glare: THREE.Mesh; private gp: THREE.InstancedBufferAttribute; private gc: THREE.InstancedBufferAttribute; private lamps: ReturnType<typeof lampSpots>[]; private beams: CarLight | null; private due: Float32Array; private chips: Chips; private hooked = false; private inside = false; private busy = false; private wheels: number; private spray: Spray | null; private shine: BeamAir | null; private mist: Mist; private patter: Patter | null; private pops: { was: number; gear: number; left: number; next: number; glow: number; pipe?: number[] }[];
  constructor(private halfW: number[], private models: CarModel[], private skids: SkidMarks, private fx: Particles, private o: { wet: boolean; night: boolean; lampsOn: boolean; streaks?: Streaks | null }) {
    const n = models.length * 6; this.wheels = models.length * 4; this.lamps = models.map(lampSpots); this.pops = models.map(() => ({ was: 0, gear: 1, left: 0, next: 0, glow: 0 })); this.due = new Float32Array(models.length * 8); this.beams = o.night ? new CarLight(models.length, o.wet) : null; this.chips = new Chips(fx.rich ? 420 : 60); this.group.add(this.chips.mesh); this.spray = o.wet ? new Spray(models.length, fx.rich ? (fx.detail > 0.5 ? 2 : 1) : 0, o.night) : null; if (this.spray) this.group.add(this.spray.mesh);
    this.shine = fx.rich && o.night && (o.wet || fx.detail > 0.5) ? new BeamAir(models.length, o.wet ? 0.5 : 0.13) : null; if (this.shine) this.group.add(this.shine.mesh); this.patter = o.wet && fx.rich ? new Patter(fx.detail > 0.5 ? 700 : 400) : null; if (this.patter) this.group.add(this.patter.mesh); this.mist = new Mist([this.patter, this.spray, fx, this.shine].flatMap((l) => (l ? [l.mesh] : []))); this.group.add(this.mist.mesh);
    // Glare of all lamps, one draw call. A lamp is small; what the lens adds is a faint veil of nearly fixed size on the picture, also through a long lens. It sits a little in front, so that the road does not cut it
    const g = quads(new THREE.InstancedBufferGeometry()); this.gp = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.gc = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('p', this.gp); g.setAttribute('c', this.gc); g.instanceCount = n;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, ...KEEP_ALPHA, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { mist: { value: o.night ? (o.wet ? 0.4 : 0.25) : o.wet ? 0.12 : 0 } },
      vertexShader: 'attribute vec4 p,c; uniform float mist; varying vec2 q; varying vec4 k; varying float s; void main(){ q=position.xy*2.; vec4 v=viewMatrix*vec4(p.xyz,1.); float d=length(v.xyz); k=c; s=p.w; if(max(c.r,c.g)<.002||-v.z<.3){ gl_Position=vec4(2.,2.,2.,1.); return; } float w=(.05+mist*.42)+d*p.w*(1.+mist*.6)*min(1.,pow(1.5/projectionMatrix[1][1],.85)); v.xyz*=1.-min((.22+w*(.7+mist*1.3))/d,.5); v.xy+=position.xy*2.*w; gl_Position=projectionMatrix*v; }',
      fragmentShader: `uniform float mist; varying vec2 q; varying vec4 k; varying float s; void main(){ float r=length(q); if(r>1.) discard; float a=atan(q.y,q.x); float ray=pow(abs(cos(a*3.+.4)),60.)*.5+pow(abs(cos(a*7.+1.)),24.)*.14; float f=(.0035+mist*.0085)/(r*r*(1.+mist*4.)+.0035+mist*.0085)+(.05+mist*.03)*(1.-r)*(1.-r)+ray*.05*(1.-r)*(1.-r)*k.a; gl_FragColor=vec4(k.rgb*f*(1.-r)*(1.-r*.3),0.); ${OUT} }` });
    this.glare = new THREE.Mesh(g, m); this.glare.frustumCulled = false; this.glare.renderOrder = 18; this.group.add(this.glare);
  }
  /** Hooks into the scene the first time: beams and mirrors have to be drawn before the picture itself. */
  private hook() {
    const s = this.group.parent as THREE.Scene | null; if (!s?.isScene) return; this.hooked = true;
    s.onBeforeRender = (r, scene, cam) => { if (cam.parent instanceof THREE.CubeCamera) { this.busy = true; return; } /* that one draws the surroundings for the paint, without cars and sky */ if (this.inside) return; this.inside = true; const R = r as THREE.WebGLRenderer; this.beams?.draw(R, cam, this.roadBelow(cam)); for (const m of this.models) (m.root.userData.cockpit as CockpitHook | undefined)?.before(R, scene as THREE.Scene, cam, this.busy); this.inside = this.busy = false; };
  }
  private roadBelow(cam: THREE.Camera) { const e = cam.matrixWorld.elements; let best = 1e9, y = e[13] - 1.2; for (const f of footing) { const d = (f.p.x - e[12]) ** 2 + (f.p.z - e[14]) ** 2; if (d < best) { best = d; y = f.p.y; } } return y; }
  /** wheelInfo gives the contact point of a wheel, or null when it is in the air, paused or too far away to matter. */
  update(dt: number, poses: Pose[], eye: THREE.Vector3, wheelInfo: WheelInfo) {
    if (!this.hooked) this.hook(); const o = this.o, fx = this.fx; fx.eye.copy(eye); footing.length = this.models.length; this.shine?.start();
    this.models.forEach((m, i) => {
      const p = poses[i], root = m.root, L = this.lamps[i], v = p.vel, sp = Math.abs(p.speed); F3.set(0, 0, 1).applyQuaternion(p.q); L3.set(1, 0, 0).applyQuaternion(p.q); const foot = (footing[i] ??= { p: new THREE.Vector3(), up: new THREE.Vector3() }); foot.p.copy(root.position); foot.up.set(0, 1, 0).applyQuaternion(p.q); (root.userData.cockpit as CockpitHook | undefined)?.update(dt, p);
      const brake = p.brake > 0.02, night = o.night;
      for (let q = 0; q < 4; q++) {
        const f = q < 2, sg = q % 2 ? 1 : -1; T.set(sg * (f ? L.hx : L.tx), f ? L.hy : L.ty, f ? L.hz : L.tz).applyQuaternion(root.quaternion).add(root.position); const dx = eye.x - T.x, dy = eye.y - T.y, dz = eye.z - T.z, d = Math.hypot(dx, dy, dz) || 1, face = ((dx * F3.x + dy * F3.y + dz * F3.z) / d) * (f ? 1 : -1);
        // Head lamps throw a narrow beam, tail lamps shine wide. Close by, the lamp itself is bright enough
        const near = night ? clamp((d - 1.5) / (f ? 5 : 9), 0, 1) : clamp((d - 2) / 12, 0, 1), on = f ? (o.lampsOn ? Math.max(0, face) ** 14 * 1 + Math.max(0, face) ** 3 * (night ? 0.3 : 0.1) : 0) : (Math.max(0, face) ** 1.5) * (brake ? 0.8 : o.lampsOn ? 0.22 : 0), k = on * near * (night ? (f ? 1.3 : 0.55) : o.wet ? 2.4 : 2) * clamp(160 / d, 0.15, 1);
        const j = i * 6 + q; this.gp.setXYZW(j, T.x, T.y, T.z, f ? 0.034 : 0.017); if (f) this.gc.setXYZW(j, k * 7, k * 6.4, k * 5.4, 1); else this.gc.setXYZW(j, k * 5, k * 0.16, k * 0.06, 0);
        if (o.streaks) { const e = !o.lampsOn && !(brake && !f) ? 0 : (f ? HEAD : brake ? TAIL * 3.2 : TAIL) * (night ? 1 : 0.6); o.streaks.lamp(i, q, T, f ? 0.07 : 0.1, e, e * (f ? 0.93 : 0.03), e * (f ? 0.82 : 0.012), F3, f ? 1 : -1, foot.p, foot.up); }
      }
      this.beams?.car(i, root.position.x, root.position.z, F3.x, F3.z, L.hx, m.length / 2, root.userData.cockpit ? (o.wet ? -2.4 : -0.8) : 1, brake ? 1.1 : 0.3); // a player's own headlights are real lights, see raceView; here they only add their pool on the road
      if (this.shine && root.position.distanceToSquared(eye) < 4200) this.shine.add(T.set(0, L.hy, L.hz - 0.05).applyQuaternion(root.quaternion).add(root.position), L.hx, F3, foot.up, 1);
      this.exhaust(i, dt, p, L, eye);
      let onRoad = 0; const dist = Math.hypot(root.position.x - eye.x, root.position.z - eye.z), lod = clamp(1.25 - dist / 130, 0.12, 1) * fx.detail, dense = Math.sqrt(0.62 / fx.detail); // fewer puffs are thicker ones
      for (let w = 0; w < 4; w++) {
        const c = wheelInfo(i, w); if (!c) continue; const id = i * 4 + w, road = c.surface === 'asphalt' || c.surface === 'kerb', gravel = c.surface === 'gravel', out = w % 2 ? -1 : 1;
        this.skids.add(id, c.x, c.y, c.z, L3.x, L3.z, 0.105, road ? (o.wet ? 0 : clamp(c.skid * 1.15, 0, 0.92)) : sp > 3 ? (gravel ? 0.62 : 0.5) : 0, road ? 0 : 1);
        if (road && !o.wet && c.skid > 0.12) {
          const fast = 0.7 + sp / 45, g = 0.74, thin = (o.night ? 0.8 : 1) / Math.sqrt(fast); let n = this.count(id, dt * lod * (14 + 64 * c.skid) * fast); // so close together that they make one trail
          while (n-- > 0) { const u = Math.random() * dt, s = Math.random(); fx.add(PUFF, c.x - v.x * u + R(0.12), c.y + 0.12, c.z - v.z * u + R(0.12), v.x * 0.24 + L3.x * out * s * 1.6 + R(1.2), 0.3 + Math.random() * 1.1, v.z * 0.24 + L3.z * out * s * 1.6 + R(1.2), 0.3 + s * 0.3 + sp * 0.008, 2 + Math.random() * 3, 1.5 + Math.random() * 2 + c.skid * 1.4, g, g, g * 1.02, (0.13 + c.skid * 0.5) * dense * thin, c.y, 1.7); }
          if (c.skid > 0.55 && dist < 40) { n = this.count(id, dt * 9, this.wheels); while (n-- > 0) this.chips.throw(c.x, c.y + 0.05, c.z, v.x * 0.4 + R(2), 0.6 + Math.random() * 1.6, v.z * 0.4 + R(2), 0.003 + Math.random() ** 3 * 0.007, 2, c.y); } // crumbs of rubber
        } else if (!road && sp > 4) {
          const wetK = o.wet ? 0.18 : 1, hard = clamp(sp / 26 + c.skid * 0.6, 0.15, 1.5); let n = this.count(id, dt * lod * hard * (gravel ? 58 : 34) * wetK);
          while (n-- > 0) { const u = Math.random() * dt, s = Math.random(), b = 0.85 + s * 0.3; fx.add(PUFF, c.x - v.x * u + R(0.2), c.y + 0.14, c.z - v.z * u + R(0.2), v.x * 0.3 + R(2), 0.8 + s * 2, v.z * 0.3 + R(2), 0.32 + s * 0.35, 2 + Math.random() * 3.4, 1.4 + Math.random() * 2.2, (gravel ? 0.56 : 0.42) * b, (gravel ? 0.48 : 0.36) * b, (gravel ? 0.37 : 0.26) * b, (gravel ? 0.5 : 0.24) * (0.7 + s * 0.5) * dense, c.y, 1.5); }
          if (dist < 70) { n = this.count(id, dt * fx.detail * hard * (gravel ? 150 : 90), this.wheels); while (n-- > 0) { const s = Math.random(); this.chips.throw(c.x + R(0.14), c.y + 0.06, c.z + R(0.14), v.x * (0.25 + s * 0.45) + R(2.6) - F3.x * 2 * s, 1 + s * (2 + sp * 0.09), v.z * (0.25 + s * 0.45) + R(2.6) - F3.z * 2 * s, gravel ? 0.006 + Math.random() ** 4 * 0.022 : 0.008 + Math.random() ** 2 * 0.02, gravel ? 1 : 0, c.y); } }
        } else if (o.wet && road && sp > 9) {
          // Heavy drops close to the tyre; the finer water is in Spray
          const f = clamp((sp - 8) / 34, 0, 1), back = w > 1; if (back) onRoad += 0.5;
          if (dist < 45) { let n = this.count(id, dt * fx.detail * (back ? 30 + 70 * f : 14), this.wheels); while (n-- > 0) { const s = Math.random(); fx.add(DROP, c.x + R(0.2), c.y + 0.05 + s * 0.1, c.z + R(0.2), v.x * (0.5 + s * 0.3) + R(2.2) + L3.x * out * s, 0.8 + s * (1.4 + 2.2 * f), v.z * (0.5 + s * 0.3) + R(2.2) + L3.z * out * s, 0.004 + Math.random() * 0.005, 0, 0.5, 1, 1, 1, 0.5, c.y, 0.5); } }
        }
      }
      this.spray?.car(i, dt, root.position, F3, foot.up, sp, dist > 110 ? 1 : onRoad, this.halfW[i], m.length / 2, o.lampsOn ? (brake ? 0.6 : 0.16) * (o.night ? 0.5 : 1) : 0, eye);
    });
    if (this.patter) { NEAR.length = 0; this.models.forEach((m, i) => NEAR.push({ i, d: m.root.position.distanceToSquared(eye) })); NEAR.sort((a, b) => a.d - b.d); for (let n = 0; n < 3; n++) { const { i } = NEAR[Math.min(n, NEAR.length - 1)], m = this.models[i]; this.patter.car(n, m.root.position, F3.set(0, 0, 1).applyQuaternion(m.root.quaternion), this.halfW[i], m.length, Math.abs(poses[i].speed)); } this.patter.update(dt); }
    this.spray?.update(); this.shine?.end(); this.gp.needsUpdate = this.gc.needsUpdate = true; fx.update(dt); this.mist.update(); this.chips.update(dt, eye);
  }
  /** Strong engines spit a short flame when the driver lifts off at high revs: a blue root with an orange tip, gone in two or three frames. `exhaust` is set by the race screen: power in hp (0 = electric) and red line. */
  private exhaust(i: number, dt: number, p: Pose, L: ReturnType<typeof lampSpots>, eye: THREE.Vector3) {
    const q = this.pops[i], root = this.models[i].root, pipe = () => (q.pipe ??= pipeMouth(root, L)), e = root.userData.exhaust as { power: number; redline: number } | undefined, j = i * 6 + 4; q.glow *= Math.exp(-dt * 34);
    if (e && e.power > 380 && dt > 0) {
      const hot = p.rpm > e.redline * 0.62; if (hot && q.was > 0.7 && p.throttle < 0.35) { q.left = 1 + Math.floor(Math.random() * 3); q.next = 0.03; } q.was += (p.throttle - q.was) * (1 - Math.exp(-dt * 9)); q.gear = p.gear;
      if (q.left > 0 && (q.next -= dt) < 0) { q.left--; q.next = 0.05 + Math.random() * 0.13; q.glow = 0.5 + Math.random() * 0.7; if (root.position.distanceToSquared(eye) < 3600) for (let k = -1; k < 2; k += 2) { const [x, y, z] = pipe(), sx = R(1.6), sy = Math.random() * 1.8; T.set(k * x, y, z).applyQuaternion(root.quaternion).add(root.position); for (let n = 0; n < 3; n++) { const v = 2 + n * 3; this.fx.add(SPARK, T.x + R(0.01), T.y + R(0.01), T.z + R(0.01), p.vel.x - F3.x * v + L3.x * sx * n, p.vel.y + sy * n, p.vel.z - F3.z * v + L3.z * sx * n, 0.042 - n * 0.012, 0, 0.03 + Math.random() * 0.03, ...FLAME[n], q.glow, T.y - 1, 0.1); } } }
    }
    const g = q.glow > 0.04 ? q.glow * (this.o.night ? 0.12 : 0.4) : 0, [x, y, z] = g ? pipe() : NONE; for (let k = 0; k < 2; k++) { T.set((k * 2 - 1) * x, y, z - 0.07).applyQuaternion(root.quaternion).add(root.position); this.gp.setXYZW(j + k, T.x, T.y, T.z, 0.009); this.gc.setXYZW(j + k, g * 5, g * 1.9, g * 0.45, 0); }
  }
  /** Turns a rate into whole particles, carrying the rest over to the next frame. */
  private count(id: number, n: number, shift = 0) { const k = id + shift, t = this.due[k] + n, w = Math.floor(t); this.due[k] = t - w; return Math.min(w, 8); }
  dispose() { const s = this.group.parent as THREE.Scene | null; if (s?.isScene) s.onBeforeRender = () => {}; footing.length = 0; this.glare.geometry.dispose(); free(this.glare.material); this.beams?.dispose(); this.shine?.dispose(); this.spray?.dispose(); this.mist.dispose(); this.patter?.dispose(); this.chips.dispose(); }
}
/** Radiance x area of a head lamp in its beam and of a tail lamp, as the wet road sees them. */
const HEAD = 5, TAIL = 0.6;
const NEAR: { i: number; d: number }[] = [], NONE = [0, 0, 0], FLAME: [number, number, number][] = [[0.12, 0.3, 1.5], [2.2, 0.9, 0.22], [3.4, 1.15, 0.1]], T = new THREE.Vector3(), F3 = new THREE.Vector3(), L3 = new THREE.Vector3(), R = (k: number) => (Math.random() - 0.5) * 2 * k;

/** Stones and clods: small solid pieces that fly, bounce once or twice and are gone. */
class Chips {
  readonly mesh: THREE.InstancedMesh; private s: Float32Array; private i = 0; private n: number; private c = new THREE.Color(); private busy = 0;
  constructor(n: number) { this.n = n; this.s = new Float32Array(n * 10); const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.7 + 0.5 * Math.abs(Math.sin(p.getX(i) * 7 + p.getY(i) * 13 + p.getZ(i) * 5)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.75, p.getZ(i) * k); } g.computeVertexNormals(); this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.95 }), n); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < n; i++) { this.mesh.setMatrixAt(i, ZERO); this.mesh.setColorAt(i, this.c); } this.mesh.visible = false; }
  throw(x: number, y: number, z: number, vx: number, vy: number, vz: number, r: number, /** 0 grass and earth, 1 stone, 2 rubber */ kind: 0 | 1 | 2, ground: number) { const i = this.i, k = i * 10; this.i = (i + 1) % this.n; this.s.set([x, y, z, vx, vy, vz, r, 1.1, ground, Math.random() * 6], k); const b = 0.6 + Math.random() * 0.7; if (kind === 1) this.c.setRGB(0.42 * b, 0.36 * b, 0.27 * b); else if (kind === 2) this.c.setScalar(0.02); else if (Math.random() < 0.62) this.c.setRGB(0.12 * b, 0.19 * b, 0.04 * b); else this.c.setRGB(0.09 * b, 0.065 * b, 0.04 * b); this.mesh.setColorAt(i, this.c); this.mesh.instanceColor!.needsUpdate = true; this.busy = 1.3; }
  /** Pieces that fly at the camera shrink away before they fill the picture. */
  update(dt: number, eye: THREE.Vector3) {
    this.busy -= dt; this.mesh.visible = this.busy > 0; if (this.busy <= 0) return; const s = this.s;
    for (let i = 0; i < this.n; i++) { const k = i * 10; if (s[k + 7] <= 0) continue; s[k + 7] -= dt; s[k + 4] -= 9.8 * dt; for (let q = 0; q < 3; q++) s[k + q] += s[k + 3 + q] * dt; if (s[k + 1] < s[k + 8] && s[k + 4] < 0) { s[k + 1] = s[k + 8]; s[k + 4] *= -0.35; s[k + 3] *= 0.6; s[k + 5] *= 0.6; } const a = s[k + 9] + s[k + 7] * 11, r = s[k + 7] > 0 ? s[k + 6] * Math.min(1, s[k + 7] * 6) * clamp(Math.hypot(s[k] - eye.x, s[k + 1] - eye.y, s[k + 2] - eye.z) * 0.6 - 1.2, 0, 1) : 0; Q4.setFromEuler(E3.set(a, a * 0.7, a * 0.4)); M4.compose(T.set(s[k], s[k + 1], s[k + 2]), Q4, S3.setScalar(r)); this.mesh.setMatrixAt(i, M4); }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), E3 = new THREE.Euler(), S3 = new THREE.Vector3();
