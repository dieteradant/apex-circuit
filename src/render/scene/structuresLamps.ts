import * as THREE from 'three';
import { Rng } from '../../core/math';
import { setLamps, type Lamp } from '../atmosphere';
import { glow } from './cityGlow';
import { plan } from './structuresBarriers';
import { keepOff } from './structuresCrowd';
import { beside, F, fin, tint, yard } from './structuresKit';
import type { Stage } from './stage';

const lists = new WeakMap<Stage, Lamp[]>();
/** Add light on the ground from something other than a mast: a stand roof, garages, shop fronts. Counted when `lampLight` runs. */
export function addLamp(S: Stage, l: Lamp) { (lists.get(S) ?? lists.set(S, []).get(S)!).push(l); }

/** Floodlight masts at permanent circuits, street lights elsewhere; and at night the light they throw. */
export function masts(S: Stage) {
  const t = S.t, P = plan(S), Y = yard(S), rng = new Rng(t.def.id + 'lamp'), n = Math.round(S.theme.lamps * (S.theme.sea !== undefined ? 2 : S.theme.city ? 0.86 : 1)), night = S.time === 'night', on = night || S.time === 'sunset' || S.weather === 'wet', street = !!S.theme.city || S.theme.sea !== undefined, heads: [number, number, number, THREE.Color][] = [], G = P.garage, sodium = !S.theme.city, hot = new THREE.Color(sodium ? 0xffc27a : 0xfff0de), cool = new THREE.Color(0xf1f4ff), dim = night ? 1 : 0.4;
  for (let k = 0; k < n; k++) {
    const i = Math.floor((k / n) * t.n), sg = G && t.inPitRange(i) ? -t.pit.side : k % 2 ? 1 : -1, D = sg > 0 ? P.L : P.R; const p = beside(S, i, sg, D.off[i] + (street ? 0.85 : 1.6)), bar = sg > 0 ? t.barL[i] : t.barR[i]; if (S.clearance(p.x, p.z) < 0.1) continue; const y = t.heightAt(i, sg * bar); keepOff(S, { ...p, y }, street ? 0.8 : 1.6, street ? -0.4 : -0.8, street ? 0.4 : 0.8); const q = Y.kit(p.x, y, p.z, p.yaw), st = tint(F.galv, street ? 0x4a5055 : 0x8e9497, { rough: 0.5, metal: 0.4 }), c = Math.cos(p.yaw), s = Math.sin(p.yaw), W = (x: number, h: number, z: number, col: THREE.Color, power: number, size: number, halo: number) => { const at = { x: p.x + x * c + z * s, y: y + h, z: p.z - x * s + z * c }; heads.push([at.x, at.y, at.z, col]); if (on) glow(S, { ...at, color: col, power, size, halo, i }); };
    if (street) { // tapered column, bowed arm, flat lamp housing
      const h = 8.6, reach = Math.min(3, bar - t.half[i] + 1.6); q.bar([0, -0.8, 0], [0, 0.9, 0], 0.13, st, 8); q.bar([0, 0.9, 0], [0, h - 0.7, 0], 0.095, st, 8, 0.06); let a: [number, number, number] = [0, h - 0.7, 0]; for (let e = 1; e <= 4; e++) { const f = e / 4, b: [number, number, number] = [0, h - 0.7 + 0.85 * Math.sin(f * 1.57), reach * (1 - Math.cos(f * 1.57))]; q.bar(a, b, 0.055, st, 6, 0.045); a = b; } q.box(0.32, 0.1, 0.85, 0, h + 0.1, reach + 0.3, st); q.box(0.26, 0.025, 0.7, 0, h + 0.075, reach + 0.3, fin(on ? hot.getHex() : 0xd8dad8, 0.3, 0, { glow: on ? 38 : 0, dirt: 0 })); W(0, h + 0.05, reach + 0.3, hot, 4.5 * dim, 0.4, 3.2);
      addLamp(S, { x: p.x + (reach + 0.3) * s, y: y + h, z: p.z + (reach + 0.3) * c, r: S.theme.city ? 19 : 20, color: hot, power: (S.theme.city ? 5.2 : 3.3) * rng.range(0.7, 1.15) });
    } else { // lattice mast with a rack of six floodlights
      const h = 17; q.truss([0, -0.8, 0], [0, h, 0], 0.62, st, 1.1, 0.045); q.box(1.3, 0.7, 1.3, 0, -0.65, 0, F.concrete); q.box(3.6, 0.08, 0.5, 0, h, 0.25, st); for (const x of [-1.8, 1.8]) q.box(0.06, 2.3, 0.06, x, h, 0.2, st); for (let r = 0; r < 2; r++) { q.box(3.7, 0.07, 0.07, 0, h + 0.7 + r * 0.95, 0.2, st); for (const x of [-1.25, 0, 1.25]) { q.box(0.8, 0.62, 0.26, x, h + 0.42 + r * 0.95, 0.38, F.dark); q.quad([x - 0.36, h + 0.46 + r * 0.95, 0.54], [x + 0.36, h + 0.46 + r * 0.95, 0.54], [x + 0.36, h + 1 + r * 0.95, 0.515], [x - 0.36, h + 1 + r * 0.95, 0.515], fin(on ? 0xf4f6ff : 0xc9cdd0, 0.15, 0, { glow: on ? 26 : 0, dirt: 0 })); if (!x && r) W(x, h + 0.75, 0.6, cool, 4 * dim, 1.3, 6); } }
      addLamp(S, { x: p.x + 13 * s, y: y + h, z: p.z + 13 * c, r: 46, color: cool, power: 2.4 });
    }
  }
  // Pit lane and garages
  if (G) for (let g = 0; g < G.n; g += 2) { const p = beside(S, G.from + ((g + 1) * G.unit) / t.ds, t.pit.side, -2.5); addLamp(S, { x: p.x, y: p.y + 5, z: p.z, r: 13, color: 0xfff0da, power: 0.9 }); }
  if (!S.theme.lamps) { const p = beside(S, 11, -t.pit.side, 1); addLamp(S, { x: (p.x + t.x[11]) / 2, y: p.y + 8, z: (p.z + t.z[11]) / 2, r: 30, color: cool, power: 0.8 }); }
  if (!on || !heads.length) return;
  if (S.weather === 'wet' && night && street) cones(S, heads);
}

/** Rain caught in the light below each street lamp: one upright sheet of light per lamp, turned to the eye. */
function cones(S: Stage, heads: [number, number, number, THREE.Color][]) {
  const g = new THREE.InstancedBufferGeometry(), P = new THREE.PlaneGeometry(2, 1, 4, 3); g.setIndex(P.index); g.setAttribute('position', P.getAttribute('position')); g.instanceCount = heads.length; g.setAttribute('at', new THREE.InstancedBufferAttribute(Float32Array.from(heads.flatMap((h) => [h[0], h[1], h[2]])), 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: heads[0][3] } }, vertexShader: 'attribute vec3 at; varying vec3 q; void main(){ float h=.5-position.y,d=distance(at,cameraPosition); q=vec3(position.x,h,smoothstep(3.,14.,d)*smoothstep(120.,80.,d)); vec3 w=at+vec3(viewMatrix[0][0],0.,viewMatrix[2][0])*position.x*mix(.3,3.6,h)*step(.01,q.z)-vec3(0.,h*7.5*step(.01,q.z),0.); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }', fragmentShader: 'varying vec3 q; uniform vec3 c; void main(){ float x=1.-q.x*q.x; gl_FragColor=vec4(c*(x*x*pow(1.-q.y,1.8)*.11*q.z),0.); }' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 5; S.group.add(o); S.disposables.push(g, m, P);
}
/** All light gathered from masts, stands, garages, shops and signs, once the last of them is built. */
export function lampLight(S: Stage) { if (S.time === 'night') setLamps(lists.get(S) ?? []); lists.delete(S); }
