import * as THREE from 'three';
import { MAKERS } from '../data/makers';
import type { CarSpec } from '../data/types';
import { Rng } from '../core/math';
import { keep } from './texgen';

/** Pictures shared by all cars: tyre walls and tread, brake discs, makers' badges, dials. v runs downwards from the top. */
const W = 1024, H = 512, FONT = '"Archivo Variable", "Helvetica Neue", Arial, sans-serif';
/** Places in the atlas: u0, v0, u1, v1. */
export const CELL = { wall: [0, 0, 1, 96 / H], tread: [0, 96 / H, 1, 192 / H], disc: [0, 448 / H, 1, 1], dials: [0, 322 / H, 0.25, 446 / H], flute: [0.27, 326 / H, 0.375, 442 / H], cloth: [0.4, 326 / H, 0.5, 442 / H] } as const;
export const badgeCell = (maker: string) => { const i = Math.max(0, MAKERS.findIndex((m) => m.id === maker)); return [(i * 100 + 4) / W, 196 / H, (i * 100 + 96) / W, 288 / H] as const; };

function mark(g: CanvasRenderingContext2D, kind: string, x: number, y: number, r: number) {
  g.save(); g.translate(x, y); g.lineWidth = r * 0.2; g.lineCap = 'butt'; g.lineJoin = 'miter'; const P = (a: number[][], close = false) => { g.beginPath(); a.forEach(([u, v], i) => (i ? g.lineTo(u * r, v * r) : g.moveTo(u * r, v * r))); if (close) g.closePath(); };
  if (kind === 'chevron') for (const d of [-0.25, 0.25]) { P([[-0.55, 0.3 + d], [0, -0.25 + d], [0.55, 0.3 + d]]); g.stroke(); }
  else if (kind === 'ring') { g.beginPath(); g.arc(0, 0, r * 0.45, 0, 7); g.stroke(); P([[-0.75, 0], [0.75, 0]]); g.stroke(); }
  else if (kind === 'bar') { for (const d of [-0.32, 0, 0.32]) g.fillRect((d - 0.09) * r, -0.5 * r, 0.18 * r, r); }
  else if (kind === 'wing') { P([[-0.8, -0.2], [0, 0.35], [0.8, -0.2], [0.35, -0.12], [0, 0.08], [-0.35, -0.12]], true); g.fill(); }
  else if (kind === 'star') { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 - Math.PI / 2, q = (i % 2 ? 0.2 : 0.62) * r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fill(); }
  else if (kind === 'cross') { g.fillRect(-0.55 * r, -0.13 * r, 1.1 * r, 0.26 * r); g.fillRect(-0.13 * r, -0.55 * r, 0.26 * r, 1.1 * r); }
  else if (kind === 'wave') for (const d of [-0.2, 0.2]) { g.beginPath(); for (let i = 0; i <= 20; i++) g.lineTo((-0.6 + i * 0.06) * r, (Math.sin(i * 0.63) * 0.16 + d) * r); g.stroke(); }
  else if (kind === 'drop') { g.beginPath(); g.moveTo(0, -0.62 * r); g.bezierCurveTo(0.6 * r, 0.05 * r, 0.4 * r, 0.55 * r, 0, 0.55 * r); g.bezierCurveTo(-0.4 * r, 0.55 * r, -0.6 * r, 0.05 * r, 0, -0.62 * r); g.fill(); }
  else if (kind === 'peak') { P([[-0.62, 0.36], [-0.15, -0.42], [0.1, 0.02], [0.24, -0.16], [0.62, 0.36]], true); g.fill(); }
  else { P([[0, -0.6], [0.42, -0.05], [0, 0.6], [-0.42, -0.05]], true); g.fill(); }
  g.restore();
}
export const carAtlas = () => keep('car-atlas', () => {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, r = new Rng(5); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  // Sidewall: rubber with raised lettering, a rim-guard ring, fine ribs and dust in the corners. Brighter also means higher (see partsMaterial). The strip covers half the tyre.
  g.fillStyle = '#b9b9b9'; g.fillRect(0, 0, W, 96); for (let i = 0; i < 1400; i++) { const v = 176 + r.next() * 22; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(r.next() * W, r.next() * 96, 9, 1); } for (let x = 0; x < W; x += 6) { g.fillStyle = '#8e8e8e'; g.fillRect(x, 79, 3, 15); g.fillRect(x, 1, 2, 5); } for (const [y, h, c] of [[8, 2, '#8a8a8a'], [11, 4, '#e4e4e4'], [17, 1, '#8f8f8f'], [70, 1, '#8f8f8f'], [72, 3, '#e0e0e0'], [76, 1, '#8a8a8a']] as const) { g.fillStyle = c; g.fillRect(0, y, W, h); }
  g.textBaseline = 'middle'; g.textAlign = 'center'; const text = (t: string, x: number, size: number, col: string, wide = 0) => { g.font = `900 ${size}px ${FONT}`; g.fillStyle = col; g.fillText(t, x, 45, wide || undefined); };
  text('NORDLYS', 200, 46, '#ffffff', 250); text('SPORT N1', 455, 22, '#e4e4e4'); text('HALDEN', 705, 46, '#ffffff', 220); text('RADIAL · MADE IN NORWAY', 920, 12, '#d8d8d8', 170);
  // Tread: grooves round the tyre and cuts across it
  g.fillStyle = '#d2d2d2'; g.fillRect(0, 96, W, 96); for (let i = 0; i < 3000; i++) { const v = 192 + r.next() * 34; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(r.next() * W, 97 + r.next() * 94, 5, 1); } g.fillStyle = '#2c2c2c'; for (const y of [116, 134, 153, 171]) g.fillRect(0, y - 2, W, 5); g.strokeStyle = '#3c3c3c'; g.lineWidth = 2.5; for (let x = 0; x < W; x += 16) { g.beginPath(); g.moveTo(x, 97); g.lineTo(x + 9, 114); g.moveTo(x + 9, 174); g.lineTo(x, 191); g.moveTo(x + 4, 137); g.lineTo(x + 9, 150); g.moveTo(x + 1, 119); g.lineTo(x + 5, 126); g.moveTo(x + 9, 162); g.lineTo(x + 5, 169); g.stroke(); }
  // Brake disc: turned steel with drilled holes
  g.fillStyle = '#d6d6d6'; g.fillRect(0, 448, W, 64); for (let y = 448; y < 512; y++) { const v = 195 + r.next() * 60; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, W, 1); } g.fillStyle = '#5c5c5c'; for (let i = 0; i < 14; i++) for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(((i + k / 3) * W) / 14, 465 + k * 14, 12, 3.6, 0, 0, 7); g.fill(); } g.fillStyle = '#8a8a8a'; g.fillRect(0, 448, W, 5);
  // Badges
  MAKERS.forEach((m, i) => { const x = i * 100 + 50, y = 242; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, 46, 0, 7); g.fill(); g.fillStyle = ['#20262e', '#7d1218', '#16305c', '#10121a', '#16402f'][i % 5]; g.beginPath(); g.arc(x, y, 39, 0, 7); g.fill(); g.fillStyle = g.strokeStyle = '#ffffff'; mark(g, m.mark, x, y, 38); });
  // Dials
  g.fillStyle = '#08090a'; g.fillRect(0, 320, 256, 128); for (const [x, q] of [[70, 50], [186, 50]] as const) { g.strokeStyle = '#d8dcdf'; g.lineWidth = 2; for (let k = 0; k <= 20; k++) { const a = 2.4 + (k / 20) * 4.6, l = k % 2 ? 6 : 11; g.beginPath(); g.moveTo(x + Math.cos(a) * q, 384 + Math.sin(a) * q); g.lineTo(x + Math.cos(a) * (q - l), 384 + Math.sin(a) * (q - l)); g.stroke(); } g.strokeStyle = '#ff4a2a'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 384); g.lineTo(x + Math.cos(4.2) * 40, 384 + Math.sin(4.2) * 40); g.stroke(); }
  // Fluted lamp glass and stitched cloth
  for (let x = 0; x < 128; x++) { const v = 150 + 105 * Math.abs(Math.sin((x / 128) * Math.PI * 8)); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(268 + x, 320, 1, 128); } for (let y = 0; y < 128; y += 2) for (let x = 0; x < 120; x += 2) { const v = 170 + r.next() * 60 + (((x >> 1) + (y >> 1)) % 2) * 25; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(400 + x, 320 + y, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
});

/** Lettering that belongs to one car: number plate, model name, maker's name, race number. Cells as above. */
export const OWN = { plate: [0, 0, 0.5625, 0.125], name: [0, 0.125, 1, 0.25], maker: [0, 0.25, 1, 0.375], number: [0, 0.5, 0.5, 1], panel: [0.5, 0.5, 1, 0.75] } as const;
export const letters = (car: CarSpec, num: number) => keep(`car-letters|${car.id}|${num}`, () => {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!, r = new Rng(car.id + num), A = 'ABCDEFGHJKLMNPRSTUVWXYZ', L = (n: number) => Array.from({ length: n }, () => A[Math.floor(r.next() * A.length)]).join(''), D = (n: number) => Array.from({ length: n }, () => Math.floor(r.next() * 10)).join(''); g.textBaseline = 'middle'; g.textAlign = 'center';
  const yellow = car.maker === 'wrenfield' || car.maker === 'barrimal'; g.fillStyle = yellow ? '#d9b63a' : '#dcdedc'; g.fillRect(0, 0, 288, 64); g.strokeStyle = '#1a1c1f'; g.lineWidth = 3; g.strokeRect(4, 4, 280, 56); g.fillStyle = '#1f3f8a'; if (!yellow) g.fillRect(6, 6, 22, 52); g.fillStyle = '#111316'; g.font = `700 50px ${FONT}`; g.fillText(`${L(2)} ${D(3)} ${L(2)}`, 156, 35, 232);
  // Chrome letters: bright above, dark below, so that they read on any paint
  const chrome = (y: number) => { const q = g.createLinearGradient(0, y - 22, 0, y + 22); q.addColorStop(0, '#f2f4f5'); q.addColorStop(0.45, '#8e9397'); q.addColorStop(0.55, '#3a3e42'); q.addColorStop(1, '#85898c'); g.fillStyle = q; }; chrome(97); g.textAlign = 'left'; g.font = `800 50px ${FONT}`; g.fillText(car.name.toUpperCase(), 4, 97, 500); const maker = MAKERS.find((m) => m.id === car.maker)!.name.toUpperCase(); g.textAlign = 'center'; chrome(161); g.font = `800 44px ${FONT}`; g.fillText(maker.split('').join('\u2009'), 256, 161, 500);
  g.fillStyle = '#f0f1ee'; g.fillRect(0, 256, 256, 256); g.fillStyle = '#c4161c'; g.fillRect(0, 256, 256, 34); g.fillStyle = '#14161a'; g.font = `900 176px ${FONT}`; g.fillText(String(num), 128, 408, 236); g.fillStyle = '#ffffff'; g.font = `800 24px ${FONT}`; g.fillText('APEX SERIES', 128, 275);
  g.fillStyle = '#17191c'; g.fillRect(256, 256, 256, 128); g.fillStyle = '#ffffff'; g.font = `800 40px ${FONT}`; g.fillText('HALDEN', 384, 300, 220); g.fillStyle = '#e8c33a'; g.fillText('NORDLYS', 384, 346, 220);
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
});
