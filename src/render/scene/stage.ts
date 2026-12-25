import type { Pose } from '../../race/replay';
import type { Entrant } from '../../race/session';
import type { CarModel } from '../carModel';
import * as THREE from 'three';
import { clamp, lerp, Rng, wrap } from '../../core/math';
import type { TimeOfDay, Weather } from '../../data/types';
import type { Scenery, Track } from '../../track/track';
import type { FixedLamps } from '../lightStreaks';
import type { Quality } from '../quality';

export interface Theme { grass: [number, number, number]; gravel: [number, number, number]; barrier: 'armco' | 'concrete'; hills: number; hillStart: number; trees: number; tree: 'broad' | 'pine' | 'palm' | 'mixed'; stands: number; ads: number; lamps: number; city?: boolean; sea?: number; rocks?: number; cliff?: number }
export const THEMES: Record<Scenery, Theme> = {
  park: { grass: [0.4, 0.5, 0.2], gravel: [0.78, 0.7, 0.56], barrier: 'armco', hills: 14, hillStart: 60, trees: 900, tree: 'broad', stands: 7, ads: 40, lamps: 0 },
  speedway: { grass: [0.45, 0.5, 0.26], gravel: [0.76, 0.7, 0.6], barrier: 'concrete', hills: 6, hillStart: 160, trees: 260, tree: 'broad', stands: 13, ads: 60, lamps: 26, rocks: 150 },
  technical: { grass: [0.52, 0.5, 0.28], gravel: [0.82, 0.72, 0.56], barrier: 'armco', hills: 20, hillStart: 70, trees: 520, tree: 'mixed', stands: 11, ads: 54, lamps: 0 },
  alpine: { grass: [0.36, 0.43, 0.2], gravel: [0.6, 0.58, 0.54], barrier: 'armco', hills: 150, hillStart: 16, trees: 1700, tree: 'pine', stands: 1, ads: 10, lamps: 0, rocks: 260, cliff: 1 },
  coast: { grass: [0.52, 0.5, 0.27], gravel: [0.85, 0.77, 0.6], barrier: 'concrete', hills: 70, hillStart: 22, trees: 620, tree: 'palm', stands: 5, ads: 30, lamps: 30, sea: -9, rocks: 150 },
  city: { grass: [0.42, 0.43, 0.42], gravel: [0.5, 0.5, 0.5], barrier: 'concrete', hills: 0, hillStart: 300, trees: 110, tree: 'broad', stands: 4, ads: 46, lamps: 150, city: true },
  forest: { grass: [0.27, 0.36, 0.14], gravel: [0.62, 0.55, 0.44], barrier: 'armco', hills: 34, hillStart: 26, trees: 2600, tree: 'mixed', stands: 5, ads: 26, lamps: 0, rocks: 60 },
  endurance: { grass: [0.42, 0.47, 0.22], gravel: [0.8, 0.72, 0.58], barrier: 'armco', hills: 26, hillStart: 60, trees: 1500, tree: 'mixed', stands: 17, ads: 90, lamps: 44 },
};

/**
 * Things too small to see from far off: each is drawn only within its reach, and may have a plain copy for the distance. three.js calls
 * `update` for every camera on anything that says it is an LOD, so both halves of a split screen, the mirror and car paint each get their own choice.
 */
class Nearby extends THREE.Object3D {
  readonly isLOD = true; readonly autoUpdate = true; private list: { o: THREE.Mesh; from: number; to: number; at: THREE.Vector3; r: number; cast?: boolean }[] = [];
  put<T extends THREE.Mesh>(o: T, to: number, from = -1e9): T { const i = o as unknown as THREE.InstancedMesh, g = o.geometry; if (i.isInstancedMesh) i.computeBoundingSphere(); else if (!g.boundingSphere) g.computeBoundingSphere(); const b = (i.isInstancedMesh ? i.boundingSphere : g.boundingSphere)!; this.list.push({ o, from, to, at: b.center, r: b.radius }); this.add(o); return o; }
  /** Long lenses see further; pictures of the surroundings for car paint (drawn upside down) need only what stands close. Beyond 150 m nobody misses the shadow of something small. */
  update(cam: THREE.Camera) { const e = cam.matrixWorld.elements, f = cam.projectionMatrix.elements[5], k = f < 0 ? 8 : 1 / clamp(f / 1.6, 1, 3); for (const q of this.list) { const d = (Math.hypot(q.at.x - e[12], q.at.y - e[13], q.at.z - e[14]) - q.r) * k; q.o.visible = d < q.to && d >= q.from; if (q.cast ??= q.o.castShadow) q.o.castShadow = d < 150; } }
}

/** What every part of the scenery needs to know about the circuit: the land, clearances and helpers to lay things along the lap. */
export class Stage {
  readonly group = new THREE.Group(); private near = new Nearby(); readonly disposables: { dispose(): void }[] = []; readonly updates: ((dt: number, cam: THREE.Vector3) => void)[] = []; /** Lamps and signs whose light the wet road throws back, see Streaks. */ lamps: FixedLamps | null = null; /** Moves the mechanics to cars that stop in the pits, see structuresCrew. */ stops: ((dt: number, cars: CarModel[], poses: Pose[], who: Entrant[]) => void) | null = null;
  /** Filled in by ground.ts before anything else is placed. near = metres outside the barrier line. */
  grid!: { n: number; x0: number; z0: number; cell: number; y: Float32Array; near: Float32Array };
  /** Height of the drawn ground beside the road at sample i, d metres from the centre; null beyond the strip along the road. Filled in by ground.ts. */
  verge: (i: number, d: number) => number | null = () => null;
  readonly theme: Theme; readonly rng: Rng; private hash = new Map<string, number[]>();
  constructor(readonly t: Track, readonly time: TimeOfDay, readonly weather: Weather, readonly q: Quality) {
    this.theme = THEMES[t.def.scenery]; /* the same at every quality: a lower one may leave out detail, but everybody races at the same place */ this.rng = new Rng(t.def.id);
    this.group.add(this.near); for (let i = 0; i < t.n; i += 2) { const k = this.key(t.x[i], t.z[i]); (this.hash.get(k) ?? this.hash.set(k, []).get(k)!).push(i); }
  }
  private key(x: number, z: number) { return `${Math.floor(x / 60)},${Math.floor(z / 60)}`; }
  /** Metres from a point to the nearest barrier line; negative inside the circuit corridor. */
  clearance(x: number, z: number): number {
    const t = this.t, cx = Math.floor(x / 60), cz = Math.floor(z / 60); let best = 200;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const i of this.hash.get(`${cx + a},${cz + b}`) ?? []) {
      const dx = x - t.x[i], dz = z - t.z[i], side = dx * t.lx[i] + dz * t.lz[i], d = Math.hypot(dx, dz) - (side > 0 ? t.barL[i] : t.barR[i]);
      if (d < best) best = d;
    }
    return best;
  }
  /** reach: how far it can be seen, m. from: nearer than this something finer stands in its place. */
  mesh(g: THREE.BufferGeometry, m: THREE.Material, o: { cast?: boolean; receive?: boolean; reach?: number; from?: number } = {}) { const q = new THREE.Mesh(g, m); q.castShadow = !!o.cast && this.q.shadows; q.receiveShadow = o.receive !== false; this.show(q, o.reach, o.from); this.disposables.push(g, m); return q; }
  show(o: THREE.Mesh, reach?: number, from?: number) { if (reach || from) this.near.put(o, reach ?? 1e9, from); else this.group.add(o); }
  groundY(x: number, z: number) {
    const g = this.grid, fx = clamp((x - g.x0) / g.cell, 0, g.n - 0.001), fz = clamp((z - g.z0) / g.cell, 0, g.n - 0.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, w = g.n + 1;
    return lerp(lerp(g.y[j * w + i], g.y[j * w + i + 1], u), lerp(g.y[(j + 1) * w + i], g.y[(j + 1) * w + i + 1], u), v);
  }
  /** Where feet meet the ground at any spot, on whichever surface is drawn there. */
  footing(x: number, z: number, near: number) {
    const t = this.t; let best = 1e9, i = near; for (let k = -14; k <= 14; k++) { const j = wrap(near + k, t.n), d = (t.x[j] - x) ** 2 + (t.z[j] - z) ** 2; if (d < best) { best = d; i = j; } }
    const at = (j: number) => this.verge(j, (x - t.x[j]) * t.lx[j] + (z - t.z[j]) * t.lz[j]), f = ((x - t.x[i]) * t.tx[i] + (z - t.z[i]) * t.tz[i]) / t.ds, a = at(i), b = at(wrap(i + (f < 0 ? -1 : 1), t.n)); return a === null || b === null ? this.groundY(x, z) : lerp(a, b, Math.min(Math.abs(f), 1));
  }
  /** Lay a ribbon of quads along the lap. cols(i) gives lateral offsets and heights at sample i. */
  ribbon(from: number, to: number, cols: (i: number) => { d: number; y?: number; c?: [number, number, number]; u?: number }[], vScale: number, step = 1): THREE.BufferGeometry {
    const t = this.t, pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = []; let w = 0, r = 0;
    for (let i = from; i <= to; i += step) {
      const j = wrap(i, t.n), cs = cols(j); w = cs.length;
      for (let c = 0; c < w; c++) { const q = cs[c]; pos.push(t.x[j] + t.lx[j] * q.d, q.y ?? t.heightAt(j, q.d), t.z[j] + t.lz[j] * q.d); uv.push(q.u ?? c / (w - 1), (i * t.ds) / vScale); const k = q.c ?? [1, 1, 1]; col.push(k[0], k[1], k[2]); }
      if (r > 0) for (let c = 0; c < w - 1; c++) { const a = (r - 1) * w + c, b = a + 1, d = a + w, e = d + 1; idx.push(a, b, d, b, e, d); } // left to right, forward: faces up
      r++;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  place(i: number, d: number) { const t = this.t, j = wrap(i, t.n); return { x: t.x[j] + t.lx[j] * d, z: t.z[j] + t.lz[j] * d, y: t.heightAt(j, d), yaw: Math.atan2(t.tx[j], t.tz[j]) }; }
}
