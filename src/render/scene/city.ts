import { Rng, wrap } from '../../core/math';
import { facadeMaterial, Walls, type Facade } from './cityFacade';
import { finish, person } from './structuresCrowd';
import { beside, casts, F, fin, type Finish, Kit, occupy, tint, yard, type Print } from './structuresKit';
import { addLamp } from './structuresLamps';
import { AD, ADS_N, HSHINE, HSIGN, HSIGN_N, SHUTTER, VSHINE, VSIGN, VSIGN_N } from './structuresSheet';
import { glow } from './cityGlow';
import { hang, LED, LED_N, POSTER, POSTER_N, TENANT, TENANT_N, unhang, VEND, VEND_N } from './citySigns';
import { homes } from './cityHomes';
import { awning, bike, duct, escape, stall } from './cityShops';
import { skyline, tower, veil } from './cityMass';
import { overhead } from './cityStreet';
import type { Stage } from './stage';

export interface Block { x: number; z: number; y: number; yaw: number; w: number; l: number; h: number; f: Facade; /** stands on the street the race runs through */ front: boolean; kind: 'shop' | 'flats' | 'office' | 'tower'; /** nearest point of the lap */ i: number; /** flats: 0 to 2 walls, panes or bars round the decks, 3 a walkway with doors, 4 a deck for each home */ deck?: number; /** light of the town that reaches its walls */ town?: number }
const DECK = { z: 235, from: -400, to: 1000, y: 12.5, w: 11 }, plans = new WeakMap<Stage, Block[]>();
const TILES = [0x9a938a, 0x6e4a3a, 0x8b8f92, 0xa79c86, 0x4d4a48, 0xb0aca4, 0x74675c, 0x5e6a70], GLASS = [0x3c4a52, 0x2f3c46, 0x4a4f50, 0x38464a];

/** Choose every building's place and style. Runs before the lamps, because shop fronts throw light too. */
export function cityPlan(S: Stage): Block[] {
  const old = plans.get(S); if (old) return old; const t = S.t, rng = new Rng(t.def.id + 'city'), list: Block[] = []; plans.set(S, list);
  for (let x = DECK.from; x < DECK.to; x += 30) occupy(S, x + 15, DECK.z, 0, 30, DECK.w + 5);
  const fits = (x: number, z: number, yaw: number, w: number, l: number, gap: number) => { const c = Math.cos(yaw), s = Math.sin(yaw); for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0, 0.5]) if (S.clearance(x + a * w * c + b * l * s, z - a * w * s + b * l * c) < gap) return false; return true; };
  const style = (kind: Block['kind'], seed: number): Facade => {
    if (kind === 'shop') return { wall: rng.pick(TILES), bay: rng.range(1.9, 3), floor: rng.range(3, 3.4), win: [rng.range(0.55, 0.82), rng.range(0.42, 0.58)], shop: 3.6, lit: rng.range(0.16, 0.52), kind: rng.next() < 0.35 ? 2 : 0, seed };
    if (kind === 'flats') return { wall: rng.pick([0xa8a49b, 0x8e8a84, 0x9c8b78, 0xb5b2ab, 0x77706a]), bay: 3.2, floor: 2.95, win: [0.68, 0.7], shop: rng.next() < 0.85 ? 3.8 : 0, lit: rng.range(0.2, 0.5), kind: 0, seed };
    if (kind === 'office') return { wall: rng.pick(TILES), bay: rng.pick([1.6, 3.2]), floor: 3.7, win: [0.82, 0.5], shop: 4.2, lit: rng.next() ** 1.3 * 0.55 + 0.14, kind: 2, seed };
    return { wall: rng.pick(GLASS), bay: 1.5, floor: 3.9, win: [0.95, 0.74], shop: 5.4, lit: rng.next() ** 1.3 * 0.5 + 0.16, kind: 1, seed };
  };
  // Street fronts, wall to wall
  for (const sg of [1, -1]) for (let s = 0; s < t.length;) {
    const r = rng.next(), kind: Block['kind'] = r < 0.46 ? 'shop' : r < 0.7 ? 'flats' : r < 0.9 ? 'office' : 'tower', w = kind === 'shop' ? rng.range(7, 13) : rng.range(14, 25), l = rng.range(12, 19), i = (s + w / 2) / t.ds, pits = t.inPitRange(wrap(Math.round(i), t.n)) && sg === t.pit.side, set = pits ? 36 : 4.9, p = beside(S, i, sg, set + l / 2);
    if (!fits(p.x, p.z, p.yaw, w, l, 3.2)) { s += 5; continue; } const y = t.heightAt(p.j, sg * (sg > 0 ? t.barL[p.j] : t.barR[p.j])); occupy(S, p.x, p.z, p.yaw, Math.max(w - 7, 1), Math.max(l - 7, 1)); // neighbours may touch
    const h = kind === 'shop' ? 3.6 + 3.2 * rng.int(2, 6) : kind === 'flats' ? 3 + 2.95 * rng.int(4, 11) : kind === 'office' ? 4.2 + 3.7 * rng.int(4, 9) : 5.4 + 3.9 * rng.int(11, 24); list.push({ x: p.x, z: p.z, y, yaw: p.yaw, w, l, h: h + 0.9, f: style(kind, list.length * 13 + 1), front: true, kind, i: p.j }); s += w + (rng.next() < 0.22 ? rng.range(2, 6) : 0.15);
    if (S.time === 'night' && list[list.length - 1].f.shop && !pits) { const q = beside(S, i, sg, 3.4); addLamp(S, { x: q.x, y: y + 3, z: q.z, r: 5 + w * 0.2, color: rng.pick([0xffdcae, 0xffc98a, 0xdfeaff]), power: 0.3 + 1.3 * rng.next() ** 2 }); }
  }
  // The town behind, square to the same grid of streets
  const many = list.length + [110, 190, 260][S.q.level]; for (let k = 0; k < 5200 && list.length < many; k++) {
    const i = rng.int(0, t.n - 1), sg = rng.next() < 0.5 ? 1 : -1, d = (sg > 0 ? t.barL[i] : t.barR[i]) + 30 + rng.next() ** 1.4 * 330, x = Math.round((t.x[i] + t.lx[i] * sg * d) / 6) * 6, z = Math.round((t.z[i] + t.lz[i] * sg * d) / 6) * 6, r = rng.next(), kind: Block['kind'] = r < 0.34 ? 'flats' : r < 0.68 ? 'office' : 'tower', w = rng.range(15, 30), l = rng.range(15, 26), yaw = rng.int(0, 3) * (Math.PI / 2); if (!fits(x, z, yaw, w, l, 5.5)) continue; occupy(S, x, z, yaw, w, l);
    const h = kind === 'tower' ? 5.4 + 3.9 * (rng.int(10, 20) + (rng.next() < 0.3 ? rng.int(6, 18) : 0)) : kind === 'flats' ? 3 + 2.95 * rng.int(6, 15) : 4.2 + 3.7 * rng.int(4, 13); list.push({ x, z, y: S.groundY(x, z), yaw, w, l, h: h + 0.9, f: style(kind, list.length * 13 + 1), front: false, kind, i });
  }
  for (const b of list) dress(b, new Rng(t.def.id + 'look' + b.f.seed)); return list;
}
/** What tells one front from the next: its own dice, so that the plan of the town does not depend on them. */
function dress(b: Block, r: Rng) {
  const f = b.f; f.wash = r.next() < 0.3 ? r.pick([0.09, 0.06, -0.16]) : 0; if (b.kind === 'flats') { b.deck = r.int(0, 4); if (!b.front) { f.kind = 5; f.win = [1.3, 0]; } return; }
  if (b.kind === 'shop') f.look = r.next() < 0.3 ? 3 : 0; else if (b.kind === 'office') f.look = r.pick([0, 1, 1, 2, 3, 0]); else { f.look = r.pick([5, 0, 2]); if (r.next() < 0.35) { f.kind = 2; f.wall = r.pick(TILES); f.bay = r.pick([1.8, 3.2]); f.look = r.pick([1, 2]); f.win = [0.74, 0.6]; } }
}

export function city(S: Stage) {
  unhang();
  const list = cityPlan(S), t = S.t, night = S.time === 'night', Y = yard(S), bright = night ? 1 : S.time === 'noon' ? 0.05 : 0.45, groups = new Map<string, Walls>(), q = S.q.level, tops = new Kit(), far = new Kit(3);
  const town = night ? (S.q.level ? (S.weather === 'wet' ? 0.15 : 0.125) : 0.06) : 0; for (const b of list) {
    const rng = new Rng(t.def.id + b.f.seed); // each house has dice of its own, and what a low quality leaves out is thrown for all the same: so every house looks the same at every quality
    b.town = town;
    const key = b.front ? `f${b.x < 330 ? 0 : 1}${b.z < 110 ? 0 : 1}` : 'back', W = groups.get(key) ?? groups.set(key, new Walls()).get(key)!, f = b.f, tall = b.kind === 'tower' && b.h > 45;
    if (tall) tower(W, tops, b, new Rng(t.def.id + 'tower' + f.seed), night, b.front ? 3 : f.seed % 3 ? 0 : 2);
    else { const end: Facade = b.kind === 'flats' ? { ...f, kind: 0, bay: 2.8, win: [0.3, 0.34], look: 6, lit: 0.3 } : { ...f, look: f.kind ? f.look : 6 }, door: Facade = { ...f, kind: 5, win: [b.front ? 0 : 1.4, 1] }; W.box(b.x, b.z, b.yaw, b.w, b.l, b.y - 3, b.y + b.h, f, -3, b.kind === 'flats' ? [b.front ? (b.deck === 3 ? door : f) : f.seed % 2 ? door : f, end, b.front ? undefined : f.seed % 2 ? f : door, end] : b.front ? [f, end, f, end] : []); }
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), shine: Shine = (x, y, z, color, power, size, halo) => {
      if (!night || !b.front) return; const at = (u: number, v: number, w: number) => ({ x: b.x + u * c + w * s, y: b.y + v, z: b.z - u * s + w * c }); glow(S, { ...at(x, y, z), color, power, size, halo: y < b.h ? halo * 0.65 : halo, i: b.i, wall: y < b.h ? { at: (u, v) => at(u, v, b.l / 2 + 0.03), x, y, x0: -b.w / 2, x1: b.w / 2, y1: b.h } : undefined });
      if (size > 0.8 && y < 14) addLamp(S, { ...at(x, y + 1, z + 1.6), r: 4 + size * 2.2, color, power: power * 0.42 }); // its colour on the people, the pavement and the road below
    };
    if (!tall) roof(Y.kit(b.x, b.y + b.h, b.z, b.yaw, b.front ? 'big' : 'near'), b, rng, night, bright, q, shine); if (b.front) street(Y.kit(b.x, b.y, b.z, b.yaw), Y.kit(b.x, b.y, b.z, b.yaw, 'near'), Y.kit(b.x, b.y, b.z, b.yaw, 'small'), Y.kit(b.x, b.y, b.z, b.yaw, 'fine'), b, rng, bright, q, shine);
  }
  { const W = new Walls(); groups.set('far', W); skyline(S, W, far, new Rng(t.def.id + 'far')); if (night) veil(S); for (const k of [tops, far]) if (k.n) S.mesh(k.geometry(), Y.mat, { receive: false }); }
  const mat = facadeMaterial(night ? 0.004 : S.time === 'noon' ? 0.14 : 0.06, town, S.q.level > 0); for (const [k, W] of groups) if (!W.empty) S.mesh(W.geometry(), mat, { cast: casts(S) && k !== 'far', receive: casts(S) }).renderOrder = k === 'far' ? 6 : k === 'back' ? 5 : 4; // after what stands before them, so hidden walls cost nothing
  pavement(S, new Rng(t.def.id + 'late')); expressway(S); overhead(S); finish(S);
}

/** A print for a sign x metres from the middle of this front. */
const sign = (b: Block, kind: string, n: number, first: number, x = 0) => hang(kind, n, first, b.x + x * Math.cos(b.yaw), b.z - x * Math.sin(b.yaw));
/** Light thrown by something on a front, given in the building's own frame: colour, strength, half its size, and how far it reaches. */
type Shine = (x: number, y: number, z: number, color: string | number, power: number, size: number, halo: number) => void;
// Prints stand some 4 cm before their boxes: seen from 300 m away the depth buffer cannot tell less apart
/** Parapet, lift house, tanks, coolers, masts and hoardings. */
function roof(k: Kit, b: Block, rng: Rng, night: boolean, bright: number, q: number, shine: Shine) {
  const { w, l } = b, cap = tint(F.concrete, b.f.wall), plant = tint(F.galv, 0x92989b, { metal: 0.2 }); for (const [a, c, x, z] of [[w + 0.1, 0.25, 0, l / 2 - 0.12], [w + 0.1, 0.25, 0, -l / 2 + 0.12], [0.25, l, w / 2 - 0.12, 0], [0.25, l, -w / 2 + 0.12, 0]]) k.box(a, 0.75, c, x, 0, z, cap);
  const hx = rng.range(-0.25, 0.25) * w; k.box(3.4, 2.8, 4, hx, 0, -l * 0.22, cap);
  if (!b.front && (!q || rng.next() < 0.7)) return; // seldom seen
  if (b.kind !== 'tower' && rng.next() < 0.45 && q) { const x = -hx * 0.8 + 2, z = -l * 0.1; for (const [a, c] of [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]]) k.bar([x + a, 0, z + c], [x + a, 1.6, z + c], 0.05, F.steel); k.bar([x, 1.6, z], [x, 3.7, z], 1.2, tint(F.white, 0xa9b0ae), 12); k.bar([x, 3.7, z], [x, 4, z], 1.22, tint(F.white, 0xa9b0ae), 12, 0.2); }
  for (let i = rng.int(1, 5); i--;) { const x = rng.range(-0.4, 0.4) * w, z = rng.range(0.05, 0.4) * l; if (!q) continue; k.box(1.5, 1.2, 0.9, x, 0.15, z, plant); k.bar([x, 1.35, z], [x, 1.42, z], 0.38, F.dark, 9); }
  if (rng.next() < 0.5 && q) k.bar([hx, 2.8, -l * 0.2], [hx, 7.5, -l * 0.2], 0.04, F.alu, 4);
  if (b.front && b.h > 10 && b.h < 40 && w > 8.5 && rng.next() < 0.55) { // hoarding on a steel frame, lit from below
    const W = Math.min(w - 0.6, 13), h = (W * 3) / 16, z = l / 2 + 0.1 /* right over the edge: further back the parapet cuts its lower half off for whoever stands in the street */, n = rng.next() < 0.6 ? 2 : 1, a = rng.int(0, HSIGN_N - 1), H = h * n; for (let i = 0; i <= 4; i++) { const x = -W / 2 + (i * W) / 4; k.bar([x, 0, z - 0.2], [x, 1.3 + H, z - 0.2], 0.05, F.steel); k.bar([x, 1 + H, z - 0.2], [x, 0, z - 2.4], 0.05, F.steel); } k.box(W + 0.2, H + 0.2, 0.16, 0, 1.2, z - 0.11, F.dark); for (let i = 0; i < n; i++) { const p = sign(b, 'h', HSIGN_N, (a + i * 3) % HSIGN_N); k.panel(W, h, 0, 1.3 + i * h, z + 0.03, fin(0xffffff, 0.45, 0, { glow: 2.4 * bright, dirt: 0.25 }), HSIGN(p)); shine(0, b.h + 1.3 + (i + 0.5) * h, z + 0.4, HSHINE[p], 1.6, W * 0.3, W * 0.8); }
  } else if (b.front && b.kind === 'office' && rng.next() < 0.4) { k.box(w * 0.8 + 0.1, w * 0.1 + 0.1, 0.34, 0, -1.65, l / 2 + 0.17, F.dark); k.panel(w * 0.8, w * 0.1, 0, -1.6, l / 2 + 0.38, fin(0xffffff, 0.45, 0, { glow: 1.6 * bright, dirt: 0.2 }), AD(sign(b, 'ad', ADS_N, rng.int(0, ADS_N - 1)))); }
  if (!q || b.kind === 'tower') return; const own = new Rng(b.f.seed + 'roof'), r = own.range(-0.3, 0.3) * w, hz = -l * 0.22; // door and louvre of the lift house, an air duct, a row of skylights, planks to walk on
  k.panel(0.95, 2.05, hx + 0.8, 0.05, hz + 2.02, tint(F.steel, own.pick([0x59666a, 0x7a4a38, 0x8d9290]))); k.panel(1.1, 0.7, hx - 0.8, 1.6, hz + 2.02, F.dark); k.box(0.55, 0.45, l * 0.36, r, 0.3, l * 0.12, plant); k.box(w * 0.3, 0.4, 0.5, r, 0.3, l * 0.3, plant); k.box(0.8, 0.07, l * 0.55, hx, 0.02, l * 0.12, tint(F.concrete, 0x8f897c));
  if (own.next() < 0.6) for (let i = 0; i < 3; i++) k.box(1.2, 0.35, 0.9, -r, 0, l * (0.05 + i * 0.12), fin(0x9fb0b6, 0.15, 0.2));
}

/** What sticks out of a street front: shop signs, awnings, shutters, balconies, blade signs, coolers and pipes. */
function street(k: Kit, nr: Kit, sm: Kit, fi: Kit, b: Block, rng: Rng, bright: number, q: number, shine: Shine) {
  k.stuck = nr.stuck = sm.stuck = true; const own = new Rng(b.f.seed + 'street'); const { w, f } = b, z = b.l / 2, neon = (g: number) => fin(0xffffff, 0.4, 0, { glow: g * bright, dirt: 0.2 }), over = f.shop - 0.2 + Math.min((w / Math.max(1, Math.round(w / 7))) * 0.86, 5.6) * 0.1875; /* just above the shop signs: what climbs the front begins there, not in the middle of a name */ let wall = false, board = 0;
  if (f.shop && b.kind !== 'tower') {
    const n = Math.max(1, Math.round(w / 7)), u = w / n; for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * u, W = Math.min(u * 0.86, 5.6), h = (W * 3) / 16, r = rng.next(); k.box(W + 0.1, h + 0.1, 0.2, x, f.shop - 0.42, z + 0.1, F.dark); { const p = sign(b, 'h', HSIGN_N, rng.int(0, HSIGN_N - 1), x); k.panel(W, h, x, f.shop - 0.37, z + 0.24, neon(2.6), HSIGN(p)); shine(x, f.shop, z + 0.6, HSHINE[p], 1.5, W * 0.3, 3.4); } if (r < 0.45) awning(k, x, u * 0.88, f.shop - 0.5, z, own); if (r < 0.82) { if (q) stall(sm, fi, x, u * 0.9, z, f.shop - (r < 0.45 ? 0.7 : 0.5), own, bright === 1, shine); } else if (r > 0.82) k.panel(u * 0.84, f.shop - 0.7, x, 0.1, z + 0.03, fin(0xa9adaf, 0.5, 0.3, { dirt: 0.7 }), SHUTTER); }
    if (rng.next() < 0.6) for (let i = 0, n = rng.int(1, 3); i < n; i++) { const x = w / 2 - 0.9 - i * 1.05; k.box(1, 1.9, 0.75, x, 0.1, z + 0.41, F.dark); k.panel(0.98, 1.86, x, 0.12, z + 0.83, neon(1.7), VEND(rng.int(0, VEND_N - 1))); if (!i) shine(x, 1.3, z + 1, 0xdfeeff, 0.7, 0.7, 1.8); } // drinks machines
    for (const s of [-1, 1]) if (rng.next() < 0.6) { const y = rng.range(0.8, 1.5), p = sign(b, 'p', POSTER_N, rng.int(0, POSTER_N - 1), s * w / 2); if (q) k.panel(0.5, 1, s * (w / 2 - 0.32), y, z + 0.02, fin(0xffffff, 0.6, 0, { dirt: 0.5 }), POSTER(p)); }
  } else if (f.shop) { k.box(Math.min(w * 0.5, 9), 0.25, 3, 0, 4.1, z + 1.5, F.steel); k.box(Math.min(w * 0.45, 8), 0.03, 0.5, 0, 4.07, z + 1.5, fin(0xfff2dc, 0.4, 0, { glow: 9 * bright, dirt: 0 })); shine(0, 4, z + 1.6, 0xfff2dc, 1.6, 1.5, 3); }
  if (b.w > 13 && b.h > 19 && b.kind !== 'flats' && rng.next() < 0.45) { wall = true; const p = sign(b, 'led', LED_N, rng.int(0, LED_N - 1)), W = Math.min(w * 0.72, 12), h = W * 0.5625, y = f.shop + 1.6; k.box(W + 0.5, h + 0.5, 0.5, 0, y - 0.25, z + 0.25, F.dark); k.panel(W, h, 0, y, z + 0.56, fin(0xffffff, 0.25, 0, { glow: 2.4 * bright, dirt: 0 }), LED(p)); shine(0, y + h / 2, z + 1.4, ['#ff6a72', '#1fb8ea', '#f0a860', '#9a5cff'][p], 5, W * 0.4, W * 0.9); } // picture wall
  if (b.kind === 'flats') homes(k, sm, fi, b, own, bright === 1 ? 1 : 0, q);
  if (b.kind !== 'flats' && b.kind !== 'tower' && b.h > f.shop + 9 && rng.next() < 0.6) { // one board for all who rent a floor
    const x = (board = rng.next() < 0.5 ? -1 : 1) * (w / 2 - 0.3), W = 1.25, H = Math.min(7.5, b.h - f.shop - 1), y = f.shop + 0.4, a = z + 0.25, c = a + W, p = TENANT(sign(b, 't', TENANT_N, rng.int(0, TENANT_N - 1), x)), g = neon(2.3); p[1] = p[3] - ((p[3] - p[1]) * H) / 7.5; k.box(0.17, H + 0.1, W + 0.06, x, y, a + W / 2, F.dark); k.quad([x + 0.13, y, c], [x + 0.13, y, a], [x + 0.13, y + H, a], [x + 0.13, y + H, c], g, p); k.quad([x - 0.13, y, a], [x - 0.13, y, c], [x - 0.13, y + H, c], [x - 0.13, y + H, a], g, p); for (const h of [0.6, H - 0.6]) k.box(0.07, 0.07, 0.3, x, y + h, z + 0.12, F.steel); shine(x, y + H * 0.6, z + 0.9, rng.pick([0xfff0d8, 0xffd9a0, 0xe8f0ff]), 1.7, 1.8, 4.2);
  } else if (b.kind === 'shop') { // blade signs stacked beside the stairs
    if (rng.next() < 0.9) { const x = (board = rng.next() < 0.5 ? -1 : 1) * (w / 2 - 0.35), W = 1.05, H = 4.2; let y = f.shop + 0.5; for (let i = 0; i < 3 && y + H < b.h - 0.5; i++, y += H + 0.35) { const v = sign(b, 'v', VSIGN_N, rng.int(0, VSIGN_N - 1), x), p: Print = VSIGN(v), g = neon(2.8), a = z + 0.3, c = a + W; k.box(0.15, H, W, x, y, a + W / 2, F.dark); k.quad([x + 0.12, y + 0.04, c], [x + 0.12, y + 0.04, a], [x + 0.12, y + H - 0.04, a], [x + 0.12, y + H - 0.04, c], g, p); k.quad([x - 0.12, y + 0.04, a], [x - 0.12, y + 0.04, c], [x - 0.12, y + H - 0.04, c], [x - 0.12, y + H - 0.04, a], g, p); for (const h of [0.6, H - 0.6]) k.box(0.06, 0.06, 0.35, x, y + h, z + 0.15, F.steel); shine(x, y + H / 2, z + 0.8, VSHINE[v], 1.6, 1.2, 3.6); if (rng.next() < 0.5) break; } }
  }
  if (q && f.shop && b.kind !== 'tower') for (let i = own.int(-2, 4), x = own.range(-w / 2 + 1, 0); i-- > 0; x += 0.62) if (x < w / 2 - 1) bike(fi, x, z + 3.1 + own.next() * 0.3, own);
  if (q && (b.kind === 'shop' || b.kind === 'office')) { relief(nr, sm, b, new Rng(f.seed)); if (wall) { /* a picture wall leaves no room */ } else if (b.h > 12 && w > 9 && own.next() < 0.36) escape(nr, sm, b, -board || (own.next() < 0.5 ? -1 : 1), over, bright === 1, own); else if (own.next() < 0.5) duct(nr, b, own.range(-0.3, 0.3) * w, over, tint(F.galv, own.pick([0x8f9698, 0x6a5a4c, 0x9a9890]), { dirt: 0.8, glow: b.town })); }
  if (b.kind === 'shop') { // neon tube round the edge
    if (bright === 1 && rng.next() < 0.3) { const col = rng.pick([0xff2f7a, 0x27c8ff, 0xffa21c, 0x7d4bff]), g = fin(col, 0.4, 0, { glow: 9, dirt: 0 }), y = b.h - 0.35; k.bar([-w / 2, y, z + 0.16], [w / 2, y, z + 0.16], 0.035, g, 5); for (const x of [-1, 1]) k.bar([(x * w) / 2, f.shop + 0.4, z + 0.16], [(x * w) / 2, y, z + 0.16], 0.035, g, 5); shine(0, y, z + 0.6, col, 1.4, w * 0.35, w * 0.55); }
  }
  if (b.kind === 'office') for (let x = -w / 2; x <= w / 2 + 0.01; x += w / Math.max(2, Math.round(w / 6.4))) k.box(0.45, b.h - over, 0.4, x, over, z + 0.12, tint(F.concrete, f.wall));
  k.stuck = nr.stuck = sm.stuck = false;
}

/** A ledge high on a wall, seen from the street: only its front and its underside. */
const ledge = (k: Kit, w: number, h: number, l: number, x: number, y: number, z: number, f: Finish) => { k.panel(w, h, x, y, z + l / 2, f); k.quad([x - w / 2, y, z - l / 2], [x + w / 2, y, z - l / 2], [x + w / 2, y, z + l / 2], [x - w / 2, y, z + l / 2], f); };

/** What keeps a front from being flat: floor bands, sills, a balcony here and there, coolers under windows, pipes with their brackets. All of it follows the windows of the facade. */
function relief(k: Kit, sm: Kit, b: Block, rng: Rng) {
  const { w, f } = b, z = b.l / 2, n = Math.max(1, Math.round(w / f.bay)), u = w / n, floors = Math.floor((b.h - 0.9 - f.shop) / f.floor + 0.05), lo = f.floor * (1 - f.win[1]) * (f.kind ? 0.5 : 0.68), W = u * f.win[0], stone = tint(F.concrete, f.wall, { dirt: 0.8, glow: b.town }), box = tint(F.white, 0x9fa29f, { dirt: 0.75, glow: b.town }), band = rng.next() < 0.55, cool = rng.range(0.08, 0.4), decks = !f.kind && rng.next() < 0.45 ? rng.range(0.15, 0.5) : 0, pipe = tint(F.galv, 0x7e8284, { dirt: 0.9, glow: b.town });
  for (let r = 0; r < floors; r++) { const y = f.shop + r * f.floor; if (band || !r) k.box(w, 0.16, 0.24, 0, y - 0.1, z + 0.1, stone);
    for (let c = 0; c < n; c++) { const x = -w / 2 + (c + 0.5) * u; if (rng.next() < decks) { k.box(W + 0.3, 0.12, 0.95, x, y - 0.02, z + 0.46, stone); if (c % 2) k.box(W + 0.3, 0.85, 0.07, x, y + 0.1, z + 0.9, stone); else { for (const h of [0.55, 1]) sm.bar([x - W / 2 - 0.13, y + h, z + 0.92], [x + W / 2 + 0.13, y + h, z + 0.92], 0.02, F.steel); for (let e = 0; e < 8; e++) sm.panel(0.04, 1, x - W / 2 - 0.13 + (e * (W + 0.26)) / 7, y + 0.1, z + 0.92, F.steel); } if (rng.next() < 0.5) sm.box(0.8, 0.6, 0.3, x + W * 0.2, y + 0.1, z + 0.3, box); continue; }
      if (!f.kind) ledge(sm, W + 0.12, 0.07, 0.16, x, y + lo - 0.05, z + 0.07, stone); if (rng.next() < cool && r) { // not on the first floor, where the signs of the shops hang
        const h = Math.max(0.05, lo - 0.72), e = x + rng.range(-0.2, 0.2) * W; sm.box(0.82, 0.58, 0.32, e, y + h, z + 0.22, box); sm.panel(0.42, 0.42, e - 0.12, y + h + 0.08, z + 0.385, F.dark); ledge(sm, 0.9, 0.05, 0.4, e, y + h - 0.05, z + 0.2, F.steel); } } }
  for (const x of [-w / 2 + 0.22, ...(n > 3 ? [-w / 2 + u * rng.int(1, n - 1)] : [])]) { k.bar([x, 0, z + 0.09], [x, b.h - 0.2, z + 0.09], 0.055, pipe, 5); for (let y = 1.4; y < b.h; y += f.floor) sm.box(0.18, 0.05, 0.14, x, y, z + 0.07, pipe); }
}

/** Raised footway behind the wall, a kerb, and a few people out late. */
function pavement(S: Stage, rng: Rng) {
  const t = S.t, Y = yard(S), slab = fin(0x86847e, 0.85, 0, { dirt: 0.6 }), kerb = fin(0xa09d95, 0.8); for (const sg of [1, -1]) for (let i = 0; i < t.n; i += 2) {
    const j = i, e = wrap(i + 2, t.n); if (t.inPitRange(j) && sg === t.pit.side) continue; const bar = sg > 0 ? t.barL : t.barR; if (sg * t.kappa[j] > 0 && Math.abs(t.kappa[j]) * (bar[j] + 5) > 0.92) continue; const P = (n: number, d: number, y: number): [number, number, number] => { const q = sg * (bar[n] + d); return [t.x[n] + t.lx[n] * q - t.x[j], t.heightAt(n, sg * bar[n]) + y - t.y[j], t.z[n] + t.lz[n] * q - t.z[j]]; }, k = Y.kit(t.x[j], t.y[j], t.z[j], 0, 'small'), [L, R] = sg > 0 ? [j, e] : [e, j]; // seen from the road
    k.quad(P(L, 0.95, -0.2), P(R, 0.95, -0.2), P(R, 0.95, 0.13), P(L, 0.95, 0.13), kerb); k.quad(P(L, 0.95, 0.13), P(R, 0.95, 0.13), P(R, 5.6, 0.16), P(L, 5.6, 0.16), slab); k.quad(P(R, 5.6, -3), P(L, 5.6, -3), P(L, 5.6, 0.16), P(R, 5.6, 0.16), slab);
  }
  for (let k = [20, 110, 190][S.q.level]; k--;) { const i = rng.int(0, t.n - 1), sg = rng.next() < 0.5 ? 1 : -1; if (t.inPitRange(i) && sg === t.pit.side) continue; const p = beside(S, i, sg, 0); person(S, { ...p, y: t.heightAt(p.j, sg * (sg > 0 ? t.barL[p.j] : t.barR[p.j])) + 0.14 }, 0, 0, -rng.range(1.5, 4), 'stand'); }
}

/** An elevated road that crosses the circuit twice on its way through town. */
function expressway(S: Stage) {
  const t = S.t, Y = yard(S), { z, from, to, y, w } = DECK, conc = fin(0x8d8b85, 0.85, 0, { dirt: 0.95 }), night = S.time === 'night', base = Math.min(...t.y); let last = from;
  const free = (x: number) => { let d = 1e9; for (let i = 0; i < t.n; i++) { const a = x - t.x[i], b = z - t.z[i]; if (Math.abs(a) > 60 || Math.abs(b) > 60) continue; d = Math.min(d, Math.hypot(a, b) - (a * t.lx[i] + b * t.lz[i] > 0 ? t.barL[i] : t.barR[i])); } return d; };
  for (let x = from; x < to; x += 10) {
    const k = Y.kit(x + 5, base, z); k.box(10, 0.45, w, 0, y, 0, conc); for (const q of [-3.4, 0, 3.4]) k.box(10, 1.3, 0.7, 0, y - 1.3, q, tint(F.steel, 0x5d6d70, { metal: 0.1, dirt: 0.8 })); for (const s of [-1, 1]) { k.box(10, 1.15, 0.25, 0, y + 0.45, s * (w / 2 - 0.12), conc); k.box(9.9, 1.4, 0.05, 0, y + 1.6, s * (w / 2 - 0.12), tint(F.steel, 0x6f7f84, { metal: 0.1 })); for (const e of [-5, 0]) k.box(0.1, 1.5, 0.12, e, y + 1.6, s * (w / 2 - 0.05), F.galv); }
    if (x - last >= 30 && free(x) > 3) { last = x; const p = Y.kit(x, base, z); p.box(2.2, y + 2, 2.6, 0, -3.6, 0, conc); p.box(2.2, 1.3, w - 1, 0, y - 2.6, 0, conc); }
    if ((x - from) % 40 === 0) { k.bar([0, y + 1.6, 0], [0, y + 9, 0], 0.09, F.steel, 6); for (const s of [-1, 1]) { k.bar([0, y + 8.8, 0], [0, y + 9.2, s * 2.4], 0.05, F.steel, 5); k.box(0.3, 0.09, 0.8, 0, y + 9.16, s * 2.6, fin(night ? 0xffd09a : 0xcfd2d2, 0.4, 0, { glow: night ? 20 : 0, dirt: 0 })); } }
  }
}
