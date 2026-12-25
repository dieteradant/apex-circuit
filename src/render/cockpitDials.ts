import * as THREE from 'three';
import type { CarSpec } from '../data/types';
import type { Pose } from '../race/replay';
import type { CabinStyle } from './cockpitParts';

type G = CanvasRenderingContext2D;
const FONT = '"Archivo Variable", "Helvetica Neue", sans-serif', paper = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const text = (g: G, s: string, x: number, y: number, size: number, color: string, weight = 600, align: CanvasTextAlign = 'center') => { g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y); };
/** Symbols on buttons, switches and stalks, all on one sheet of 8 by 8 fields twice as wide as high. The last row holds the car's name. */
export const SIGNS = ['plus', 'minus', 'phone', 'mode', 'left', 'right', 'ok', 'voice', 'fan', 'ac', 'auto', 'max', 'heat', 'rear', 'recirc', 'hazard', 'start', 'esc', 'lane', 'park', 'lights', 'fog', 'wipe', 'indicate', 'pit', 'rain', 'radio', 'drink', 'flash', 'n', 'tcup', 'tcdown', 'absup', 'absdown', 'bias', 'map', 'diff', 'fuel', 'pump', 'ign', 'fire', 'alt', 'light', 'fanr', 'scale', 'up', 'down', 'mark', 'oil', 'water', 'amp'] as const; export type Sign = (typeof SIGNS)[number] | 'name';
/** Corner and size of a field on the sheet. */
export const iconPlace = (n: number): [number, number, number, number] => (n < 0 ? [0.002, 0.004, 0.496, 0.117] : [(n % 8) / 8 + 0.002, 1 - (Math.floor(n / 8) + 1) / 8 + 0.004, 0.121, 0.117]);
export const sign = (s: Sign) => (s === 'name' ? -1 : SIGNS.indexOf(s));
export function signSheet(name: string): THREE.CanvasTexture {
  const c = paper(1024, 512), g = c.getContext('2d')!, line = (...p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); g.stroke(); }, ring = (x: number, y: number, r: number, a = 0, b = 7) => { g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); }; g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, 1024, 512);
  const say: Partial<Record<Sign, string>> = { mode: 'MODE', ok: 'OK', ac: 'A/C', auto: 'AUTO', max: 'MAX', esc: 'ESC', start: 'START', pit: 'PIT', rain: 'RAIN', radio: 'RADIO', drink: 'DRINK', flash: 'FLASH', n: 'N', tcup: 'TC+', tcdown: 'TC−', absup: 'ABS+', absdown: 'ABS−', bias: 'BIAS', map: 'MAP', diff: 'DIFF', fuel: 'FUEL', pump: 'PUMP', ign: 'IGN', fire: 'FIRE', alt: 'ALT', light: 'LIGHT', fanr: 'FAN' };
  SIGNS.forEach((s, i) => {
    g.save(); g.translate((i % 8) * 128 + 64, Math.floor(i / 8) * 64 + 32); g.strokeStyle = g.fillStyle = '#eef2f4'; g.lineWidth = 5; g.lineCap = g.lineJoin = 'round'; const t = say[s];
    if (t) text(g, t, 0, 2, t.length > 4 ? 30 : t.length > 3 ? 34 : 38, s === 'start' ? '#ff6a4a' : '#eef2f4', 700);
    else if (s === 'plus') { line(-14, 0, 14, 0); line(0, -14, 0, 14); } else if (s === 'minus') line(-14, 0, 14, 0); else if (s === 'left' || s === 'up') { if (s === 'up') g.rotate(Math.PI / 2); line(8, -15, -9, 0, 8, 15); } else if (s === 'right' || s === 'down') { if (s === 'down') g.rotate(Math.PI / 2); line(-8, -15, 9, 0, -8, 15); }
    else if (s === 'phone') { g.lineWidth = 9; g.rotate(-0.7); g.beginPath(); g.arc(0, -8, 18, 0.5, 2.64); g.stroke(); g.lineWidth = 13; line(-17, -1, -14, -4); line(17, -1, 14, -4); } else if (s === 'voice') { g.lineWidth = 12; line(0, -11, 0, 0); g.lineWidth = 4; ring(0, 0, 13, 0, Math.PI); line(0, 13, 0, 20); line(-8, 20, 8, 20); }
    else if (s === 'fan') { for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); g.beginPath(); g.ellipse(9, -6, 11, 6, -0.5, 0, 7); g.fill(); } g.beginPath(); g.arc(0, 0, 4, 0, 7); g.fill(); } else if (s === 'heat' || s === 'rear') { line(-24, 18, 24, 18); if (s === 'rear') { line(-28, 18, -20, -20, 20, -20, 28, 18); } for (const x of [-10, 0, 10]) { g.lineWidth = 4; g.beginPath(); g.moveTo(x, 12); g.bezierCurveTo(x + 9, 3, x - 9, -3, x, -13); g.stroke(); } }
    else if (s === 'recirc') { ring(0, 0, 16, 0.6, 5.6); line(8, -18, 14, -9, 4, -6); } else if (s === 'hazard') { g.strokeStyle = '#ff4a30'; line(0, -20, 23, 18, -23, 18, 0, -20); g.lineWidth = 4; line(0, -6, 10, 11, -10, 11, 0, -6); } else if (s === 'lane') { line(-20, 20, -8, -20); line(20, 20, 8, -20); g.setLineDash([8, 9]); line(0, 20, 0, -20); } else if (s === 'park') { ring(0, 0, 21); text(g, 'P', 0, 2, 30, '#eef2f4', 750); }
    else if (s === 'lights' || s === 'fog') { g.beginPath(); g.moveTo(2, -16); g.bezierCurveTo(26, -14, 26, 14, 2, 16); g.closePath(); g.stroke(); g.lineWidth = 4; for (const y of [-12, 0, 12]) line(-8, y, -26, y + (s === 'fog' ? 5 : 0)); } else if (s === 'wipe') { ring(0, 14, 28, 3.7, 5.7); line(0, 16, 14, -12); } else if (s === 'indicate') { g.fillStyle = '#eef2f4'; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 14, -15); g.lineTo(k * 14, -6); g.lineTo(k * 5, -6); g.lineTo(k * 5, 6); g.lineTo(k * 14, 6); g.lineTo(k * 14, 15); g.fill(); } }
    else if (s === 'scale') { for (let k = 0; k < 9; k++) line(-52 + k * 13, 14, -52 + k * 13, k % 4 ? 4 : -8); } else if (s === 'oil' || s === 'water' || s === 'amp') { g.lineWidth = 2.5; g.lineCap = 'butt'; for (let k = 0; k <= 8; k++) { const a = Math.PI * (0.8 + (k / 8) * 1.4), c = Math.cos(a), b = Math.sin(a), q = k % 4 ? 23 : 19; line(c * q, b * q, c * 28, b * 28); } text(g, s === 'oil' ? 'OIL' : s === 'water' ? '°C' : 'AMP', 0, 18, 11, '#c9ccce', 600); g.strokeStyle = '#e8562c'; g.lineWidth = 3; const a = Math.PI * (s === 'amp' ? 1.52 : s === 'oil' ? 1.62 : 1.44); line(-Math.cos(a) * 5, -Math.sin(a) * 5, Math.cos(a) * 24, Math.sin(a) * 24); } else if (s === 'mark') { g.fillStyle = '#ffffff'; g.fillRect(-64, -32, 128, 64); }
    g.restore();
  }); text(g, name.toUpperCase(), 256, 482, name.length > 12 ? 34 : 44, '#dfe3e6', 600);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export interface Dial { /** place in the picture, 0..1 from the bottom left, radius as a part of its height */ x: number; y: number; r: number; a0: number; a1: number; max: number; read: (p: Pose) => number }
/** Instruments of one car. Dials are printed once and get real needles; screens are redrawn while they are in view. */
export class Instruments {
  readonly texture: THREE.CanvasTexture; /** 1 in a frame that shows a new picture. */ readonly fresh = { value: 0 }; readonly dials: Dial[] = []; private c: HTMLCanvasElement; private g: G; private face: HTMLCanvasElement; private t = 0; private seen = ''; readonly live: boolean; private top: number; private gx = 0; private gy = 0; private was = new THREE.Vector3(); private first = true;
  constructor(private car: CarSpec, private style: CabinStyle, readonly w = 1024, readonly h = 420) {
    this.c = paper(w, h); this.g = this.c.getContext('2d')!; this.face = paper(w, h); this.live = style === 'modern' || style === 'race'; this.top = Math.ceil((car.redline * 1.08) / 1000);
    this.print(this.face.getContext('2d')!); this.g.drawImage(this.face, 0, 0); if (this.live) this.draw(IDLE); this.texture = new THREE.CanvasTexture(this.c); this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 4;
  }
  private get electric() { return this.car.engine === 'electric'; }
  private dial(g: G, x: number, y: number, r: number, max: number, step: number, sub: number, label: (v: number) => string, unit: string, read: Dial['read'], red = 1e9, big = 0.2, a0 = 225, a1 = -45) {
    const old = this.style === 'classic', ink = old ? '#efe9d8' : '#eef1f3', R = (d: number) => (d * Math.PI) / 180, A = (v: number) => R(a0 + (a1 - a0) * (v / max)); const f = g.createRadialGradient(x, y, r * 0.1, x, y, r); f.addColorStop(0, old ? '#1a1917' : '#15171a'); f.addColorStop(0.82, '#0c0d0f'); f.addColorStop(1, '#050506'); g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    if (red < max) { g.strokeStyle = '#c4281a'; g.lineWidth = r * 0.075; g.beginPath(); g.arc(x, y, r * 0.9, -A(red), -A(max)); g.stroke(); }
    for (let v = 0; v <= max + 1e-6; v += step / sub) { const q = Math.abs(v / step - Math.round(v / step)) < 1e-6, a = A(v), i = q ? 0.8 : 0.87; g.strokeStyle = v >= red && !q ? '#f0c8c0' : ink; g.lineWidth = r * (q ? 0.03 : 0.012); g.beginPath(); g.moveTo(x + Math.cos(a) * r * i, y - Math.sin(a) * r * i); g.lineTo(x + Math.cos(a) * r * 0.94, y - Math.sin(a) * r * 0.94); g.stroke(); if (q) text(g, label(v), x + Math.cos(a) * r * 0.62, y - Math.sin(a) * r * 0.62, r * big, ink, old ? 500 : 650); }
    text(g, unit, x, y + r * 0.42, r * 0.105, 'rgba(238,240,240,.72)', 500); this.dials.push({ x: x / this.w, y: 1 - y / this.h, r: r / this.h, a0: R(a0), a1: R(a1), max, read });
  }
  private print(g: G) {
    const { w, h, style } = this, y = h * 0.5, R = h * 0.44, kmh = Math.ceil((this.vmax() + 15) / 20) * 20, vstep = kmh > 260 ? 40 : 20, rpm = (p: Pose) => p.rpm / 1000, v = (p: Pose) => Math.abs(p.speed) * 3.6; g.fillStyle = style === 'classic' ? '#0b0a09' : '#070809'; g.fillRect(0, 0, w, h); if (this.live) return;
    this.dial(g, w * 0.27, y, R, this.top, 1, style === 'classic' ? 2 : 5, (q) => String(Math.round(q)), '×1000 rpm', rpm, this.car.redline / 1000); this.dial(g, w * 0.73, y, R, kmh, vstep, vstep === 40 ? 4 : 2, (q) => String(Math.round(q)), 'km/h', v, 1e9, kmh > 260 ? 0.145 : 0.155);
  }
  private vmax() { return Math.min(420, 95 * Math.cbrt(this.car.power / this.car.drag / 0.9) * 0.4 + 30); }
  /** The changing part of a screen. */
  private draw(p: Pose) {
    const g = this.g, { w, h } = this, kmh = String(Math.round(Math.abs(p.speed) * 3.6)), gear = p.gear < 0 ? 'R' : p.gear === 0 ? 'N' : this.electric ? 'D' : String(p.gear), f = Math.min(p.rpm / 1000 / this.top, 1), rf = this.car.redline / 1000 / this.top, hot = p.rpm > this.car.redline * 0.96;
    if (this.style === 'race') {
      g.fillStyle = '#050708'; g.fillRect(0, 0, w, h); const n = 36, x0 = w * 0.05, bw = (w * 0.9) / n; for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, on = k < f; g.fillStyle = on ? (k > rf ? '#ff2a1a' : k > rf * 0.86 ? '#ffb31a' : '#35d07a') : '#161b1e'; g.fillRect(x0 + i * bw, h * 0.06 + (1 - Math.min(1, k * 1.6)) * h * 0.07, bw * 0.78, h * 0.17 - (1 - Math.min(1, k * 1.6)) * h * 0.07); } for (let i = 0; i <= this.top; i += 1) text(g, String(i), x0 + (i / this.top) * w * 0.9, h * 0.285, h * 0.058, '#b4bec3', 600);
      g.strokeStyle = '#2a3236'; g.lineWidth = 3; g.strokeRect(w * 0.405, h * 0.35, w * 0.19, h * 0.58); text(g, gear, w * 0.5, h * 0.655, h * 0.55, hot ? '#ff3a28' : '#f6f8f8', 750); text(g, kmh, w * 0.21, h * 0.55, h * 0.3, '#f6f8f8', 700); text(g, 'km/h', w * 0.21, h * 0.76, h * 0.075, '#b4bec3', 600); text(g, String(Math.round(p.rpm / 50) * 50), w * 0.79, h * 0.47, h * 0.17, '#f6f8f8', 650); text(g, 'rpm', w * 0.79, h * 0.6, h * 0.065, '#b4bec3', 600);
      this.bar(g, w * 0.64, h * 0.72, w * 0.3, h * 0.055, p.throttle, '#35d07a'); this.bar(g, w * 0.64, h * 0.83, w * 0.3, h * 0.055, p.brake, '#ff3a28');
    } else {
      const cx = w * 0.5, cy = h * 0.53, R = h * 0.43, a0 = 2.35, a1 = 7.07, A = (k: number) => a0 + (a1 - a0) * k; g.fillStyle = '#05070a'; g.fillRect(0, 0, w, h); const q = g.createRadialGradient(cx, cy, R * 0.3, cx, cy, R * 1.5); q.addColorStop(0, '#0e1622'); q.addColorStop(1, '#05070a'); g.fillStyle = q; g.fillRect(cx - R * 1.6, 0, R * 3.2, h);
      g.lineCap = 'butt'; g.lineWidth = R * 0.12; g.strokeStyle = '#1d2835'; g.beginPath(); g.arc(cx, cy, R * 0.93, a0, a1); g.stroke(); g.strokeStyle = '#7d1a12'; g.beginPath(); g.arc(cx, cy, R * 0.93, A(rf), a1); g.stroke(); g.strokeStyle = hot ? '#ff3423' : '#dfe8ef'; g.beginPath(); g.arc(cx, cy, R * 0.93, a0, A(f)); g.stroke();
      for (let i = 0; i <= this.top; i++) { const a = A(i / this.top); g.strokeStyle = '#f2f5f7'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx + Math.cos(a) * R * 0.84, cy + Math.sin(a) * R * 0.84); g.lineTo(cx + Math.cos(a) * R * 0.99, cy + Math.sin(a) * R * 0.99); g.stroke(); if (!this.electric) text(g, String(i), cx + Math.cos(a) * R * 0.71, cy + Math.sin(a) * R * 0.71, R * 0.13, i >= this.car.redline / 1000 ? '#ff6a58' : '#cfd8de', 600); }
      text(g, kmh, cx, cy - R * 0.12, R * 0.56, '#f8fafb', 700); text(g, 'km/h', cx, cy + R * 0.2, R * 0.11, '#b9c6cf', 550); text(g, gear, cx, cy + R * 0.5, R * 0.32, hot ? '#ff6a58' : '#dfe8ef', 700);
      // Left: pedals. Right: how hard the car pulls
      text(g, 'Throttle', w * 0.16, h * 0.43, h * 0.062, '#b9c6cf', 550, 'left'); this.bar(g, w * 0.16, h * 0.49, w * 0.15, h * 0.045, p.throttle, '#dfe8ef'); text(g, 'Brake', w * 0.16, h * 0.64, h * 0.062, '#b9c6cf', 550, 'left'); this.bar(g, w * 0.16, h * 0.7, w * 0.15, h * 0.045, p.brake, '#ff5a3c');
      const mx = w * 0.8, my = h * 0.46, mr = h * 0.24; g.strokeStyle = '#2c3a48'; g.lineWidth = 3; for (const k of [1, 0.5]) { g.beginPath(); g.arc(mx, my, mr * k, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(mx - mr, my); g.lineTo(mx + mr, my); g.moveTo(mx, my - mr); g.lineTo(mx, my + mr); g.stroke(); const l = Math.max(1, Math.hypot(this.gx, this.gy) / 1.5); g.fillStyle = '#ff5a3c'; g.beginPath(); g.arc(mx + (this.gx / 1.5 / l) * mr, my + (this.gy / 1.5 / l) * mr, h * 0.028, 0, 7); g.fill(); text(g, `${Math.hypot(this.gx, this.gy).toFixed(1)} g`, mx, my + mr * 1.32, h * 0.07, '#cfd8de', 600);
    }
  }
  private bar(g: G, x: number, y: number, w: number, h: number, k: number, c: string) { g.fillStyle = '#182028'; g.fillRect(x, y, w, h); g.fillStyle = c; g.fillRect(x, y, w * Math.min(1, Math.max(0, k)), h); }
  update(dt: number, p: Pose) {
    this.fresh.value = 0;
    if (!this.live || dt <= 0) return; V.copy(p.vel).sub(this.was).multiplyScalar(1 / (dt * 9.81)); this.was.copy(p.vel); if (this.first || V.lengthSq() > 36) { this.first = false; return; } V.applyQuaternion(Q.copy(p.q).invert()); const k = Math.min(1, dt * 7); this.gx += (V.x - this.gx) * k; this.gy += (V.z - this.gy) * k; // the ball moves against the force on the car: braking sends it up
    this.t -= dt; if (this.t > 0) return; this.t = 0.05; const s = `${Math.round(p.speed * 3.6)}|${p.gear}|${Math.round(p.rpm / 60)}|${p.throttle.toFixed(1)}|${p.brake.toFixed(1)}|${this.gx.toFixed(1)}|${this.gy.toFixed(1)}`; if (s === this.seen) return; this.seen = s; this.draw(p); this.texture.needsUpdate = true; this.fresh.value = 1;
  }
}
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), IDLE = { rpm: 900, speed: 0, gear: 1, throttle: 0, brake: 0 } as Pose;
