// What each setup slider does on its own: identical scripted inputs (launch, lane change, braking turn), no driver correcting.
import { Vehicle } from '../src/physics/vehicle'; import { buildParams, defaultSetup, NO_UPGRADES } from '../src/physics/params'; import { Track } from '../src/track/track'; import { trackById } from '../src/data/tracks'; import { carById } from '../src/data/cars'; import { SETUP_FIELDS } from '../src/data/upgrades'; import type { Setup } from '../src/data/types';
export function scripted(id: string, setup: Partial<Setup>, track: Track) {
  const c = carById(id)!, v = new Vehicle(buildParams(c, NO_UPGRADES, { ...defaultSetup(c), ...setup }), track); v.place(60, 0);
  const out: { x: number; z: number; pitch: number; roll: number; speed: number }[] = [];
  for (let i = 0; i < 120 * 11; i++) { const t = i / 120; v.controls.throttle = t < 7 ? 1 : 0; v.controls.brake = t > 8.6 ? 0.9 : 0; v.controls.steer = t > 7 && t < 7.7 ? 0.09 : t >= 7.7 && t < 8.4 ? -0.09 : t > 9 ? 0.06 : 0; v.step(1 / 120, { wet: 0 }); out.push({ x: v.pos.x, z: v.pos.z, pitch: Math.asin(v.fwd.y), roll: Math.asin(v.left.y), speed: v.speed }); }
  return out;
}
export function effect(id: string, key: keyof Setup, min: number, max: number, track: Track) {
  const a = scripted(id, { [key]: min }, track), b = scripted(id, { [key]: max }, track); let path = 0, att = 0, sp = 0;
  a.forEach((p, i) => { path = Math.max(path, Math.hypot(p.x - b[i].x, p.z - b[i].z)); att = Math.max(att, Math.abs(p.pitch - b[i].pitch), Math.abs(p.roll - b[i].roll)); sp = Math.max(sp, Math.abs(p.speed - b[i].speed)); });
  return { path, att: att * 57.3, speed: sp * 3.6 };
}
if (process.argv[1]?.match(/setup\.mjs$/)) { const t = new Track(trackById('redstone'), false); for (const f of SETUP_FIELDS) { const e = effect('reinhalt-elf-pokal', f.key, f.min, f.max, t); console.log(f.label.padEnd(26), 'path m', e.path.toFixed(2).padStart(7), ' attitude deg', e.att.toFixed(2), ' speed km/h', e.speed.toFixed(2)); } }
