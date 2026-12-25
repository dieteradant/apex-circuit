import * as THREE from 'three';
import { Rng } from '../../core/math';
import type { Facade, Walls } from './cityFacade';
import { F, fin, type Kit, tint } from './structuresKit';
import type { Stage } from './stage';

/** Where a building stands and how large it is. l: from the street to its back, h: above y. */
export interface Mass { x: number; z: number; y: number; yaw: number; w: number; l: number; h: number; f: Facade }
type Ring = [number, number][];
/** Outlines in shares of the footprint, left to right as seen from outside, first corner front left. */
const RECT: Ring = [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]];
const cut = (c: number): Ring => [[-0.5 + c, 0.5], [0.5 - c, 0.5], [0.5, 0.5 - c], [0.5, -0.5 + c], [0.5 - c, -0.5], [-0.5 + c, -0.5], [-0.5, -0.5 + c], [-0.5, 0.5 - c]];
const cross = (c: number): Ring => [[-0.5 + c, 0.5], [0.5 - c, 0.5], [0.5 - c, 0.5 - c], [0.5, 0.5 - c], [0.5, -0.5 + c], [0.5 - c, -0.5 + c], [0.5 - c, -0.5], [-0.5 + c, -0.5], [-0.5 + c, -0.5 + c], [-0.5, -0.5 + c], [-0.5, 0.5 - c], [-0.5 + c, 0.5 - c]];
const bow: Ring = [...Array.from({ length: 7 }, (_, i): [number, number] => [-0.5 + i / 6, 0.5 - 0.22 * (i / 3 - 1) ** 2]), [0.5, -0.5], [-0.5, -0.5]];
const NEON = [0xffb060, 0x6fc4ff, 0xff5c8a, 0x8affd8, 0xfff0d8];

/** One of eight kinds of tower: steps, cut corners, two slabs with a dark core between, a notched plan, a leaning roof, a bowed front, a lantern on top. Everything on its roof goes into k. */
export function tower(W: Walls, k: Kit, b: Mass, rng: Rng, night: boolean, foot: number) {
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw), { w, l, h: H } = b, fl = b.f.floor, form = rng.int(0, 7), top = tint(F.concrete, b.f.wall), dark = fin(0x33383c, 0.6, 0.2), lamp = (hex: number, g: number) => fin(hex, 0.4, 0, { glow: night ? g : 0, dirt: 0 }), red = lamp(0xff1408, 16), at = (y: number, z = 0, x = 0) => k.at(b.x + x * c + z * s, b.y + y, b.z - x * s + z * c, b.yaw);
  const put = (r: Ring, kx: number, kz: number, y0: number, y1: number, o: Partial<Facade> = {}, dx = 0, dz = 0, tops?: number[]) => W.ring(r.map(([u, v]): [number, number] => { const X = u * w * kx + dx, Z = v * l * kz + dz; return [b.x + X * c + Z * s, b.z - X * s + Z * c]; }), b.y + y0, b.y + y1, { ...b.f, ...o }, y0, [], tops?.map((t) => b.y + t)), snap = (y: number) => b.f.shop + Math.round((y - b.f.shop) / fl) * fl, blind: Partial<Facade> = { kind: 3, wall: 0x4a4f53 };
  const y0 = foot ? b.f.shop + foot * fl : -3, lamps = (r: Ring, kx: number, kz: number, y: number, dx = 0, dz = 0) => { at(y, dz, dx); for (const [u, v] of r.length > 4 ? [r[0], r[r.length >> 1]] : r) k.box(0.55, 0.55, 0.55, u * w * kx, 0, v * l * kz, red); }, rim = (kx: number, kz: number, y: number, dz = 0) => { at(y, dz); for (const e of [-1, 1]) { k.box(w * kx + 0.3, 1, 0.3, 0, -0.1, (e * l * kz) / 2, top); k.box(0.3, 1, l * kz, (e * w * kx) / 2, -0.1, 0, top); } }, mast = (y: number, h: number, x = 0) => { at(y); k.bar([x, 0, 0], [x, h, 0], 0.32, F.steel, 5, 0.09); for (const e of [0.5, 0.99]) k.box(0.6, 0.6, 0.6, x, h * e, 0, red); };
  if (foot) put(RECT, 1, 1, -3, y0);
  const lit = night && rng.next() < 0.5, hue = NEON[rng.int(0, NEON.length - 1)], edge = (x: number, z: number, a: number, e: number) => { if (lit) { at(a); k.box(0.3, e - a, 0.3, x, 0, z, lamp(hue, 5)); } };
  if (form === 0) { const a = snap(H * 0.68), e = snap(H * 0.88); put(RECT, 0.94, 0.94, y0, a); rim(0.94, 0.94, a); put(RECT, 0.78, 0.78, a, e); rim(0.78, 0.78, e); put(RECT, 0.52, 0.52, e, H); lamps(RECT, 0.78, 0.78, e + 1); mast(H, 16); }
  else if (form === 1) { const r = cut(0.17); put(r, 0.96, 0.96, y0, H, { look: b.f.kind === 1 ? 5 : b.f.look }); put(r, 0.8, 0.8, H, H + 5, blind); at(H + 5); k.box(w * 0.5, 0.3, l * 0.5, 0, 1.6, 0, tint(F.white, 0xa7adaf)); for (const e of [-1, 1]) k.box(0.3, 1.6, 0.3, e * w * 0.2, 0, 0, dark); lamps(r, 0.96, 0.96, H + 0.2); if (lit) { at(H); k.box(w * 0.66, 0.6, 0.3, 0, 1, l * 0.48, lamp(hue, 6)); k.box(w * 0.66, 0.6, 0.3, 0, 1, -l * 0.48, lamp(hue, 6)); } }
  else if (form === 2) { const e = snap(H * 0.9), g = w * 0.46; put(RECT, 0.44, 0.96, y0, H, {}, -g / 2 - w * 0.03); put(RECT, 0.44, 0.96, y0, e, {}, g / 2 + w * 0.03); put(RECT, 0.12, 0.8, y0, H + 7, blind); lamps(RECT, 0.44, 0.96, H + 0.2, -g / 2 - w * 0.03); at(H + 7); k.bar([0, 0, 0], [0, 13, 0], 0.2, F.steel, 5, 0.06); k.box(0.5, 0.5, 0.5, 0, 12.8, 0, red); edge(0, l * 0.41, y0 + 4, H); }
  else if (form === 3) { const r = cross(0.16), e = snap(H * 0.93); put(r, 0.97, 0.97, y0, e); put(RECT, 0.64, 0.64, e, H + 4, { ...blind, wall: b.f.wall }); lamps(RECT, 0.64, 0.64, H + 4); at(H + 4); for (const x of [-0.2, 0.1, 0.22]) k.bar([x * w, 0, 0], [x * w, 5 + x * 9, 0], 0.09, F.alu, 4); k.bar([0, 0.4, 2], [0, 1.6, 2.6], 1.3, F.white, 10, 1.5); }
  else if (form === 4) { put(RECT, 0.94, 0.9, y0, H, {}, 0, 0, [H * 0.9, H + 6, H + 6, H * 0.9]); mast(H + 5, 9, w * 0.4); edge(w * 0.47, l * 0.46, y0, H + 6); }
  else if (form === 5) { put(bow, 1, 0.96, y0, H, { look: b.f.kind === 1 ? 5 : b.f.look }); put(bow, 0.8, 0.7, H, H + 4.5, blind); lamps(RECT, 0.8, 0.7, H + 4.5); at(H + 4.5); k.bar([0, 0.2, 0], [0, 0.6, 0], 5, tint(F.white, 0x9ea3a4), 14); }
  else if (form === 6) { const e = snap(H * 0.94); put(RECT, 0.92, 0.92, y0, e); put(RECT, 0.8, 0.8, e, e + 2.4, blind); put(cut(0.12), 0.86, 0.86, e + 2.4, e + 7.6, { kind: 4, floor: 5.2, shop: 0, bay: 2.2, win: [0.94, 0.86], look: 0 }); at(e + 7.6); k.box(w * 0.9, 0.7, l * 0.9, 0, 0, 0, dark); lamps(RECT, 0.9, 0.9, e + 8.3); mast(e + 8.3, 11); }
  else { put(RECT, 0.94, 0.94, y0, H, { look: b.f.kind === 2 ? 1 : 5 }); at(H); const n = 7; for (const z of [-1, 1]) { for (let i = 0; i <= n; i++) k.box(0.5, 7, 0.5, (i / n - 0.5) * w * 0.92, 0, z * l * 0.455, top); k.box(w * 0.95, 0.7, 0.7, 0, 7, z * l * 0.455, top); if (lit) k.box(w * 0.9, 0.4, 0.2, 0, 0.6, z * l * 0.43, lamp(hue, 9)); } for (const x of [-1, 1]) { k.box(0.7, 0.7, l * 0.92, x * w * 0.46, 7, 0, top); for (let i = 1; i < 4; i++) k.box(0.5, 7, 0.5, x * w * 0.46, 0, (i / 4 - 0.5) * l * 0.92, top); } k.box(w * 0.5, 5, l * 0.5, 0, 0, 0, dark); lamps(RECT, 0.94, 0.94, H + 7.7); }
}

/** Towers far beyond the town: three high quarters with lower streets between, one row behind the other in the haze. */
export function skyline(S: Stage, W: Walls, k: Kit, rng: Rng) {
  const t = S.t, X = [Math.min(...t.x), Math.max(...t.x)], Z = [Math.min(...t.z), Math.max(...t.z)], cx = (X[0] + X[1]) / 2, cz = (Z[0] + Z[1]) / 2, y = Math.min(...t.y) - 4, night = S.time === 'night', a0 = rng.next() * 6.28, hubs = [0, 1.9, 3.7].map((a, i) => ({ a: a0 + a + rng.range(-0.3, 0.3), d: 560 + i * 130, h: [150, 215, 120][i] }));
  for (let i = 0, n = [40, 110, 160][S.q.level]; i < n; i++) {
    const r = new Rng(`${t.def.id}far${i}`), hub = i % 5 < 3 ? hubs[i % 3] : null, a = hub ? hub.a + (r.next() + r.next() - 1) * 0.42 : r.next() * 6.283, d = hub ? hub.d + r.range(-90, 260) : 430 + r.next() * 900, w = r.range(24, 44), l = r.range(22, 38), h = hub ? 45 + hub.h * r.next() ** 1.3 : 24 + r.next() ** 2.4 * 90, kind = r.next() < 0.45 ? 1 : 2;
    const b: Mass = { x: cx + Math.cos(a) * ((X[1] - X[0]) / 2 + d), z: cz + Math.sin(a) * ((Z[1] - Z[0]) / 2 + d), y, yaw: r.int(0, 5) * 0.31, w, l, h, f: { wall: r.pick([0x6a7278, 0x7d7a73, 0x4a565f, 0x8d8a84, 0x5d5148]), bay: kind === 1 ? 1.8 : r.pick([2.4, 3.2]), floor: 3.8, win: [0.86, 0.62], shop: 0, lit: r.range(0.3, 0.72), kind, seed: 900 + i * 13, look: r.int(0, 2), wash: r.next() < 0.3 ? r.pick([0.05, -0.12]) : 0 } };
    if (h > 62) tower(W, k, b, r, night, 0); else W.box(b.x, b.z, b.yaw, w, l, y, y + h, b.f, 0);
  }
}

/** Light of the town caught in the damp air: two thin veils round it, between the blocks behind the street and the far towers, and behind those. */
export function veil(S: Stage) {
  const t = S.t, X = [Math.min(...t.x), Math.max(...t.x)], Z = [Math.min(...t.z), Math.max(...t.z)], y = Math.min(...t.y) - 6, wet = S.weather === 'wet', pos: number[] = [], up: number[] = [], idx: number[] = [], N = 40;
  for (const [d, h, g] of [[400, 190, 0.5], [1500, 1300, 0.8]]) for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, x = (X[0] + X[1]) / 2 + Math.cos(a) * ((X[1] - X[0]) / 2 + d), z = (Z[0] + Z[1]) / 2 + Math.sin(a) * ((Z[1] - Z[0]) / 2 + d), n = pos.length / 3; pos.push(x, y, z, x, y + h, z); up.push(0, g, 1, g); if (i) idx.push(n - 2, n, n - 1, n - 1, n, n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('up', new THREE.Float32BufferAttribute(up, 2)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { c: { value: new THREE.Color(0.021, 0.0165, 0.0135).multiplyScalar(wet ? 1.2 : 5) } }, vertexShader: 'attribute vec2 up; varying vec2 u; void main(){ u=up; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; uniform vec3 c; void main(){ float h=1.-u.x; gl_FragColor=vec4(c*u.y*h*h*h*(1.-.2*h),0.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 1; S.group.add(o); S.disposables.push(g, m);
}
