import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { smoothstep } from '../core/math';
import type { CarSpec } from '../data/types';
import { figure } from './carDriver';
import type { V3 } from './carShape';
export { CELL, OWN } from './carAtlas';

/**
 * Bodies modelled in Blender. scripts/packCars.ts makes one file per kind in public/cars/; here they are fetched, unpacked and fitted to the sizes in data/cars.ts,
 * so that wheels, shadow and physics agree. As long as a file is not there, or if it fails, a car wears the body that buildBody works out (see createCarModel).
 */
/** Which car wears which file. To give a car a modelled body, add a line. `wing`: a road car that keeps the wing and the fins of the race dress. `badge`: the maker's name on the tail is this car's own. `sight`: the driver sits low behind high wings; for his eye only, what lies in front of the windscreen is pressed down below this slope (see bonnet in cockpit.ts). */
export const CAR_FILES: Record<string, { file: string; wing?: boolean; badge?: boolean; sight?: number }> = {
  'norrvik-vidar': { file: 'ostra', wing: true },
  'torvani-imperatrice': { file: 'coupe', badge: true, sight: 0.19 },
};
/** 0: none, 1: as in the table, all: every car, for measurements (dev pages, `file=`). */
export const fileMode: { value: '0' | '1' | 'all' } = { value: '1' };
const entry = (car: CarSpec) => (fileMode.value === '0' ? undefined : CAR_FILES[car.id] ?? (fileMode.value === 'all' ? { file: car.drive === 'FR' || car.drive === 'FF' ? 'coupe' : 'ostra', wing: false } : undefined));

/** Pictures that a corner of the body can ask for. 1 and 2 as in carMesh; wheels only use those. */
export const FILE_TEX = { none: 0, atlas: 1, own: 2, mesh: 3, slats: 4, paint: 5, carbon: 6, grain: 7, gloss: 8, sheet: 9, pane: 10, /** in the middle and far version: spokes, seen while the wheel is slow, and the disc they blur into */ spoke: 11, spun: 12 } as const;
export interface AxleMeta { /** outer plane of the left wheel, height and place of the axle */ x: number; y: number; z: number; /** of the tyre, then of the rim */ R: number; r: number; w: number }
export interface LevelMeta { tris: number }
/** Pictures of the painted skin, one set for all distances: kind_normal, kind_surface, kind_mask (.webp beside the .glb). `normal`: how much a full step of the normal sheet leans; `rows`: heights in the sheet where the top view ends, where the side views end, where the ends stop and where the top view's own part stops; `numbers`: squares for the start number, middle and half side in the sheet. */
export interface Sheets { normal: number; rows: [number, number, number, number]; numbers: { chart: 'left' | 'right' | 'top'; at: [number, number]; half: number }[] }
export type SheetSet = Sheets & Record<'tLean' | 'tSurface' | 'tDress', THREE.Texture>;
/** What the file says about the car. x to the left, y up from the road, z forwards from halfway between the axles; metres. */
export interface CarMeta {
  kind: string; /** half width, height, ends */ size: { w: number; h: number; nose: number; tail: number }; /** where the windscreen meets the bonnet, and how high that is */ foot: number; hood: number; front: AxleMeta; rear: AxleMeta;
  /** middle of the left lamps */ head: V3; tail: V3; /** mouth of the left tail pipe */ pipe: V3 | null; /** middle of the driver's helmet and of the steering wheel */ skull: V3; hands: V3;
  smear: { spokes: number; profile: number[]; col: number; nor: number; w: number; h: number }; levels: LevelMeta[]; sheets?: Sheets;
}
/** Wheels hold: tyre, spokes, round parts, tyre at speed. The first three make a slow wheel, the last two what is left of a fast one under its disc. Order of the stretches in the index of every distance; wheels (left front, right front, left rear, right rear, then their calipers) only where they ride in the mesh. */
export enum Range { badge, main, aero, dress, plate, panes, shadow, shadowAero, wheels }
interface Raw { attrs: Record<string, THREE.BufferAttribute>; index: Uint32Array; ranges: number[] }
export interface RawCar { meta: CarMeta; mesh: Record<string, Raw>; smear: { col: THREE.DataTexture; nor: THREE.DataTexture }; sheets?: SheetSet }

/** Unpack a file. Also runs in tests, without a browser. */
export async function readCar(buf: ArrayBuffer): Promise<RawCar> {
  await MeshoptDecoder.ready; const v = new DataView(buf); if (v.getUint32(0, true) !== 0x46546c67) throw new Error('not a glb file'); const nj = v.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, nj))), bin = new Uint8Array(buf, 28 + nj), meta = j.extras as CarMeta;
  const view = (i: number) => { const q = j.bufferViews[i], e = q.extensions?.EXT_meshopt_compression; if (!e) return bin.slice(q.byteOffset, q.byteOffset + q.byteLength); const out = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, bin.subarray(e.byteOffset, e.byteOffset + e.byteLength), e.mode, e.filter); return out; };
  const mesh: Record<string, Raw> = {}; for (const [k, m] of (j.meshes as { name: string; extras: { chart: number; ranges: number[] }; primitives: { attributes: Record<string, number>; indices: number }[] }[]).entries()) {
    const A = m.primitives[0].attributes, S = j.nodes[k].scale[0] as number, d = (n: string) => view(j.accessors[A[n]].bufferView), n = j.accessors[A.POSITION].count as number, p16 = new Int16Array(d('POSITION').buffer), pos = new Float32Array(n * 3), chart = new Float32Array(n * 2), wheel = new Uint8Array(n);
    for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) pos[i * 3 + q] = p16[i * 4 + q] * S; if (A._CHART !== undefined) { const c = new Int16Array(d('_CHART').buffer), s = m.extras.chart / 32767; for (let i = 0; i < n * 2; i++) chart[i] = c[i] * s; if (meta.sheets) { const t = d('_AMAT'); for (let i = 0; i < n; i++) if (t[i * 4 + 3] === FILE_TEX.paint * 20) for (let q = i * 2; q < i * 2 + 2; q++) chart[q] = c[q] / 65534 + 0.5; } /* places in the sheets use the whole range */ } if (A._WHEEL !== undefined) { const w = d('_WHEEL'); for (let i = 0; i < n; i++) wheel[i] = w[i * 4]; }
    const attrs: Raw['attrs'] = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(new Int16Array(d('NORMAL').buffer), 4, true), chart: new THREE.BufferAttribute(chart, 2), aCol: new THREE.BufferAttribute(d('_ACOL'), 4, true), aMat: new THREE.BufferAttribute(d('_AMAT'), 4, true) }; if (A._WHEEL !== undefined) attrs.aWheel = new THREE.BufferAttribute(wheel, 1);
    mesh[m.name] = { attrs, index: new Uint32Array(view(j.accessors[m.primitives[0].indices].bufferView).buffer), ranges: m.extras.ranges };
  }
  const T = (i: number) => { const t = new THREE.DataTexture(view(i), meta.smear.w, meta.smear.h, THREE.RGBAFormat); t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }; return { meta, mesh, smear: { col: T(meta.smear.col), nor: T(meta.smear.nor) } };
}

/** One distance of a fitted body. */
export interface FileLevel { body: THREE.BufferGeometry; /** what shows and what casts the shadow, as start and count in the index */ show: [number, number]; shadow: [number, number]; glass: THREE.BufferGeometry | null; /** corners of the wheels start here in the index; -1: none */ wheelsAt: number }
export interface FileWheel { sharp: THREE.BufferGeometry; round: [left: THREE.BufferGeometry, right: THREE.BufferGeometry]; caliper: [left: THREE.BufferGeometry, right: THREE.BufferGeometry] | null; smear: THREE.BufferGeometry }
export interface FileCar { meta: CarMeta; levels: FileLevel[]; wheel: [front: FileWheel, rear: FileWheel]; /** middle of the wheels on the left */ seat: [front: V3, rear: V3]; half: [number, number]; race: boolean; /** pictures of the wheel at speed */ smear: RawCar['smear']; sheet: THREE.Texture; sheets?: SheetSet }

const N = new THREE.Vector3();
/** Least and most room between a standing tyre and its arch, in metres. */
const CLEAR = 0.02, WIDE = 0.03;
/** Fit to the sizes of the car. Along the car the stretch between the axles and the two ends have a scale of their own, so the axles stand where physics has them. */
export function fitCar(raw: RawCar, car: CarSpec, wing: boolean, badge: boolean, driver: boolean, sheet: THREE.Texture): FileCar {
  const M = raw.meta, b = car.body, race = b.type === 'gt' || b.type === 'prototype', rim = b.rim ?? 0.3, sx = b.width / 2 / M.size.w, sy = b.height / M.size.h, zF = b.wheelbase / 2, zR = -zF, kz = b.wheelbase / (M.front.z - M.rear.z), ends = (b.length - b.wheelbase) / (M.size.nose - M.front.z + M.rear.z - M.size.tail);
  const Z = (z: number) => (z > M.front.z ? zF + (z - M.front.z) * ends : z < M.rear.z ? zR + (z - M.rear.z) * ends : zR + (z - M.rear.z) * kz), at = (p: V3): V3 => [p[0] * sx, p[1] * sy, Z(p[2])];
  const half: [number, number] = [(M.front.w * sx) / 2, (M.rear.w * sx) / 2], seat: [V3, V3] = [[M.front.x * sx - half[0], rim, zF], [M.rear.x * sx - half[1], rim, zR]], ws = [rim / M.front.R, rim / M.rear.R];
  // Tyres have to fit the car's data, the arches of the model were cut for its own: the wheel moves in until it stands behind the lip, and the arch opens until the tyre has room to move, or closes round a small tyre
  const N0 = raw.mesh.near, P0 = N0.attrs.position.array, M0 = N0.attrs.aMat, open: [number, number] = [0, 0]; ([M.front, M.rear] as const).forEach((o, a) => {
    const out = o.x * sx; let lip = -9, room = 9; const near: [number, number][] = []; for (let k = N0.ranges[Range.main]; k < N0.ranges[Range.main + 1]; k++) { const j = N0.index[k], x = P0[j * 3] * sx - out, y = P0[j * 3 + 1] * sy - rim, z = Z(P0[j * 3 + 2]) - seat[a][2]; if (x < -0.075 || y < rim * 0.7 || y > rim * 1.3 || Math.abs(z) > rim * 0.6 || Math.round(M0.getW(j) * 12.75) !== FILE_TEX.paint) continue; const d = Math.hypot(y, z) - rim; if (d > 0.1) continue; near.push([x, d]); room = Math.min(room, d); }
    for (const [x, d] of near) if (d < room + 0.025) lip = Math.max(lip, x);
    if (lip < -8) return; seat[a][0] -= Math.max(0, Math.min(0.04, 0.006 - lip)); open[a] = room < CLEAR ? Math.min(0.042, CLEAR - room) : Math.min(0, Math.max(-0.05, WIDE - room));
  });
  /** Near the lip this is a plain enlargement about the axle, so corners that meet the middle of a neighbour's edge stay on it; further out it fades away. */
  const arch = (p: Float32Array, i: number) => { const a = p[i + 2] > 0 ? 0 : 1; if (!open[a]) return; const side = Math.abs(p[i]) - seat[a][0], y = p[i + 1] - rim, z = p[i + 2] - seat[a][2], d = Math.hypot(y, z), k = (open[a] / rim) * smoothstep(-0.42, -0.16, side) * smoothstep(-0.32, 0.02, y) * smoothstep(rim * 0.5, rim * 0.85, d) * smoothstep(rim + 0.36, rim + 0.05, d); p[i + 1] += y * k; p[i + 2] += z * k; };
  const fit = (r: Raw) => {
    const p = (r.attrs.position.array as Float32Array).slice(), n = (r.attrs.normal.array as Int16Array).slice(), w = r.attrs.aWheel?.array as Uint8Array | undefined; for (let i = 0; i < p.length / 3; i++) {
      const c = w ? w[i] : 0, x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; if (c) { const q = (c - 1) % 4, a = q > 1 ? 1 : 0, s = q % 2 ? -1 : 1, o = a ? M.rear : M.front; p[i * 3] = s * seat[a][0] + (x - s * (o.x - o.w / 2)) * sx; p[i * 3 + 1] = rim + (y - o.y) * ws[a]; p[i * 3 + 2] = seat[a][2] + (z - o.z) * ws[a]; continue; }
      const dz = z > M.front.z || z < M.rear.z ? ends : kz; p[i * 3] = x * sx; p[i * 3 + 1] = y * sy; p[i * 3 + 2] = Z(z); arch(p, i * 3); N.set(n[i * 4] / sx, n[i * 4 + 1] / sy, n[i * 4 + 2] / dz).normalize(); n[i * 4] = N.x * 32767; n[i * 4 + 1] = N.y * 32767; n[i * 4 + 2] = N.z * 32767; n[i * 4 + 3] = 0;
    } return { ...r.attrs, position: new THREE.BufferAttribute(p, 3), normal: new THREE.BufferAttribute(n, 4, true) };
  };
  const make = (attrs: Raw['attrs'], index: Uint32Array) => { const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(attrs)) g.setAttribute(k, a); g.setIndex(new THREE.BufferAttribute(attrs.position.count > 65535 ? index : new Uint16Array(index), 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g; }, meta: CarMeta = { ...M, size: { w: b.width / 2, h: b.height, nose: Z(M.size.nose), tail: Z(M.size.tail) }, foot: Z(M.foot), hood: M.hood * sy, head: at(M.head), tail: at(M.tail), pipe: M.pipe && at(M.pipe), skull: at(M.skull), hands: at(M.hands) };
  { const up = Math.max(0, Math.min(meta.hood + 0.2, b.height - 0.2) - meta.skull[1]); meta.skull[1] += up; meta.hands[1] += up * 0.6; } // a driver must see over the bonnet
  const levels = ['near', 'mid', 'far'].filter((k) => raw.mesh[k]).map((k): FileLevel => {
    const r = raw.mesh[k], far = k === 'far', part = (q: Range) => (r.ranges[q + 1] > r.ranges[q] ? r.index.subarray(r.ranges[q], r.ranges[q + 1]) : new Uint32Array(0)), take = [Range.main]; if (badge) take.push(Range.badge); if (race || wing) take.push(Range.aero); take.push(race ? Range.dress : Range.plate, Range.panes); let attrs: Raw['attrs'] = fit(r); const show = take.map(part);
    if (driver && !far) { const d = figure(car, { sx: meta.skull[0], hy: meta.skull[1], zs: meta.skull[2], wy: meta.hands[1], wz: meta.hands[2], race, open: false }, k === 'near'), n = attrs.position.count; show.push(new Uint32Array(d.index!.array).map((i) => i + n)); attrs = append(attrs, d); d.dispose(); }
    const count = (l: Uint32Array[]) => l.reduce((s, a) => s + a.length, 0), wheelsAt = r.ranges.length > Range.wheels + 1 ? count(show) : -1; if (wheelsAt >= 0) show.push(r.index.subarray(r.ranges[Range.wheels], r.ranges[r.ranges.length - 1])); const casts = [part(Range.shadow), ...(race || wing ? [part(Range.shadowAero)] : [])], all = new Uint32Array(count(show) + count(casts)); let o = 0; for (const a of [...show, ...casts]) { all.set(a, o); o += a.length; }
    const g = raw.mesh[k + '_glass']; return { body: make(attrs, all), show: [0, count(show)], shadow: [count(show), count(casts)], glass: g ? make(fit(g), g.index) : null, wheelsAt };
  });
  const wheel = (['front', 'rear'] as const).map((k, i): FileWheel => {
    const r = raw.mesh['wheel_' + k], c = raw.mesh['caliper_' + k], scaled = (q: Raw, flip = false) => { const p = (q.attrs.position.array as Float32Array).slice(), n = (q.attrs.normal.array as Int16Array).slice(), m = (q.attrs.aMat.array as Uint8Array).map((v, j) => (j % 4 === 3 ? v * 3 : v)); /* the material of the wheels counts in sixtieths */ for (let j = 0; j < p.length / 3; j++) { p[j * 3] *= sx; p[j * 3 + 1] *= ws[i]; p[j * 3 + 2] *= flip ? -ws[i] : ws[i]; if (flip) n[j * 4 + 2] *= -1; } return { ...q.attrs, position: new THREE.BufferAttribute(p, 3), normal: new THREE.BufferAttribute(n, 4, true), aMat: new THREE.BufferAttribute(m, 4, true) }; }, A = scaled(r), turned = (ix: Uint32Array) => { const o = ix.slice(); for (let q = 0; q < o.length; q += 3) { o[q + 1] = ix[q + 2]; o[q + 2] = ix[q + 1]; } return o; };
    const quick = r.index.subarray(r.ranges[2], r.ranges[4]), cal = c ? ([make(scaled(c), c.index), make(scaled(c, true), turned(c.index))] as [THREE.BufferGeometry, THREE.BufferGeometry]) : null, both = (g?: THREE.BufferGeometry) => { if (!g) return make(A, quick); const n = A.position.count, o = new Uint32Array(quick.length + g.index!.count); o.set(quick); for (let q = 0; q < g.index!.count; q++) o[quick.length + q] = g.index!.getX(q) + n; return make(append(A, g), o); };
    return { sharp: make(A, r.index.subarray(0, r.ranges[3])), caliper: cal, round: [both(cal?.[0]), both(cal?.[1])], smear: disc(M, (i ? M.rear : M.front).r * ws[i], half[i], sx) };
  }) as [FileWheel, FileWheel];
  return { meta, levels, wheel, seat, half, race, smear: raw.smear, sheet, sheets: raw.sheets };
}
/** Corners of one mesh and then those of another. */
function append(a: Raw['attrs'], g: THREE.BufferGeometry): Raw['attrs'] {
  const out: Raw['attrs'] = {}, n = a.position.count, m = g.attributes.position.count; for (const [k, q] of Object.entries(a)) { const s = q.itemSize, d = new (q.array.constructor as new (n: number) => THREE.TypedArray)((n + m) * s), e = g.attributes[k]; d.set(q.array); if (e) { const f = q.array instanceof Int16Array && e.array instanceof Int8Array ? 258 : 1; for (let i = 0; i < m * s; i++) d[n * s + i] = e.array[i] * f; } out[k] = new THREE.BufferAttribute(d, s, q.normalized); } return out;
}
/** The disc that stands for the spokes at speed; chart as in wheels.ts. */
function disc(M: CarMeta, r: number, half: number, sx: number) {
  const seg = 60, ROW = 48, p: number[] = [], n: number[] = [], c: number[] = [], ix: number[] = [], P = M.smear.profile, ring = (list: [number, number, number][], turns: number) => { const b = p.length / 3, k = list.length; for (let i = 0; i <= seg; i++) for (const [rr, x, v] of list) { const a = (i / seg) * Math.PI * 2; p.push(x, Math.cos(a) * rr, Math.sin(a) * rr); n.push(1, 0, 0); c.push((i / seg) * turns, v); } for (let i = 0; i < seg; i++) for (let q = 0; q < k - 1; q++) { const a = b + i * k + q; ix.push(a, a + 1, a + k + 1, a, a + k + 1, a + k); } };
  ring(P.map((x, i) => [Math.max(0.001, r * 0.97 * (i / (P.length - 1))), half + x * sx, (0.5 + (i / (P.length - 1)) * (ROW - 1)) / ROW]), M.smear.spokes); const m = new Uint8Array((p.length / 3) * 4); for (let i = 0; i < m.length; i += 4) { m[i] = 90; m[i + 1] = 90; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('chart', new THREE.Float32BufferAttribute(c, 2)); g.setAttribute('aMat', new THREE.BufferAttribute(m, 4, true)); g.setIndex(ix); g.computeBoundingSphere(); return g;
}

const files = new Map<string, Promise<RawCar | null>>(), got = new Map<string, RawCar>(), failed = new Set<string>(), fitted = new Map<string, FileCar>(); let print: THREE.Texture | null = null;
const url = (f: string) => new URL(`${import.meta.env?.BASE_URL ?? './'}cars/${f}`, document.baseURI).href;
/** When the last piece of any file came in. */
let news = 0;
async function body(r: Response) { if (!r.ok) throw new Error(`${r.status}`); if (!r.body) return r.arrayBuffer(); const parts: Uint8Array[] = [], from = r.body.getReader(); let n = 0; for (;;) { const { done, value } = await from.read(); news = performance.now(); if (done) break; parts.push(value); n += value.length; } const out = new Uint8Array(n); n = 0; for (const p of parts) { out.set(p, n); n += p.length; } return out.buffer; }
/** Numbers, not colours: no colour space. The browser must not multiply the mask by its alpha; that alpha never falls below a half, so nothing is lost where it does. */
const picture = (f: string) => new Promise<THREE.Texture>((ok, no) => { const i = new Image(); i.onload = () => { news = performance.now(); const t = new THREE.Texture(i); t.flipY = false; t.premultiplyAlpha = false; t.anisotropy = 8; t.needsUpdate = true; ok(t); }; i.onerror = () => no(new Error(f)); i.src = url(f); });
async function withSheets(c: RawCar) { const k = c.meta.kind; if (c.meta.sheets) { const [tLean, tSurface, tDress] = await Promise.all(['normal', 'surface', 'mask'].map((q) => picture(`${k}_${q}.webp`))); c.sheets = { ...c.meta.sheets, tLean, tSurface, tDress }; } return c; }
const fetchCar = (kind: string) => files.get(kind) ?? files.set(kind, ((news = performance.now()), fetch(url(kind + '.glb'))).then(body).then(readCar).then(withSheets).then((c) => (got.set(kind, c), c), (e) => { failed.add(kind); console.warn(`Body ${kind} did not load, the drawn one is used: ${e}`); return null; })).get(kind)!;
/** A line that says nothing for STILL milliseconds is not waited for, nor one that takes longer than LONG. The file may still arrive for a later race. */
const STILL = 5000, LONG = 20000;
const patient = (all: Promise<unknown>) => new Promise<void>((ok) => { const t0 = (news = performance.now()), t = setInterval(() => { const now = performance.now(); if (now - news > STILL || now - t0 > LONG) end(); }, 250), end = () => { clearInterval(t); ok(); }; all.then(end, end); });
/** What the sponsors have printed on race cars, one sheet for all. Wide lines of text on nothing: mip levels keep it calm. */
let sheetTask: Promise<void> | null = null;
const sheet = () => { if (!print) { print = new THREE.Texture(); print.colorSpace = THREE.SRGBColorSpace; print.flipY = false; print.wrapS = print.wrapT = THREE.RepeatWrapping; print.anisotropy = 8; } return print; };
const loadSheet = () => (sheetTask ??= new Promise((ok) => { const i = new Image(); i.onload = () => { sheet().image = i; sheet().needsUpdate = true; ok(); }; i.onerror = () => ok(); i.src = url('dress.png'); }));
/** Resolves once the bodies of these cars are there, fitted, or known to be missing. Between two cars the page gets a turn. */
export async function carsReady(cars: CarSpec[], driver = true) {
  const list = [...new Map(cars.filter(entry).map((c) => [c.id, c])).values()]; if (!list.length) return; const race = list.some((c) => c.body.type === 'gt' || c.body.type === 'prototype'); await patient(Promise.all([...[...new Set(list.map((c) => entry(c)!.file))].map(fetchCar), race && loadSheet()]));
  for (const c of list) if (!fitted.has(name(c, driver)) && fileCar(c, driver)) await new Promise((r) => setTimeout(r));
}
/** All files of the table, fetched while the player is in the menu. */
export const fetchCars = () => { if (fileMode.value !== '0') for (const f of new Set(Object.values(CAR_FILES).map((q) => q.file))) void fetchCar(f); };
const name = (car: CarSpec, driver: boolean) => `${car.id}|${entry(car)!.file}|${driver}`;
/** The body of a car if it comes from a file that has arrived. */
export function fileCar(car: CarSpec, driver: boolean): FileCar | null {
  const e = entry(car), raw = e && got.get(e.file); if (!e || !raw) return null; const k = name(car, driver), hit = fitted.get(k); if (hit) { fitted.delete(k); fitted.set(k, hit); return hit; }
  const out = fitCar(raw, car, !!e.wing || ['wing', 'gt'].includes(car.body.spoiler ?? ''), !!e.badge, driver, sheet()); fitted.set(k, out);
  if (fitted.size > 26) { const [id, o] = fitted.entries().next().value!; fitted.delete(id); for (const l of o.levels) { l.body.dispose(); l.glass?.dispose(); } for (const w of o.wheel) for (const g of [w.sharp, w.smear, ...w.round, ...(w.caliper ?? [])]) g.dispose(); } return out;
}
/** True if this car will get a body from a file that is still on its way; asks for the file if nobody has. */
export const expected = (car: CarSpec) => { const e = entry(car); if (!e || got.has(e.file) || failed.has(e.file)) return false; void fetchCar(e.file); return true; };
export const sightOf = (car: CarSpec) => entry(car)?.sight;
