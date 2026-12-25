import { clamp, fmtCr } from '../core/math';
import { CARS } from '../data/cars';
import { DRIVE_NAME } from '../data/career';
import { makerById, type Maker } from '../data/makers';
import { trackById } from '../data/tracks';
import type { CarSpec, UpgradeLevels } from '../data/types';
import { NO_UPGRADES, performanceRating, resolveSpec } from '../physics/params';
import { canvas, h } from './dom';
import type { Adjust } from './nav';

export interface RowOpts { k: string; title: string; sub?: string; right?: string | Node; note?: string; onclick?: () => void; onfocus?: () => void; first?: boolean; dim?: boolean; lead?: Node; big?: boolean }
export const row = (o: RowOpts) => h('button.row' + (o.dim ? '.dim' : '') + (o.big ? '.big' : ''), { 'data-k': o.k, 'data-first': o.first, onclick: o.onclick, onfocus: o.onfocus }, o.lead, h('span.t', null, h('b', null, o.title), o.sub && h('small', null, o.sub)), o.right !== undefined && h('span.r', null, o.right, o.note && h('small', null, o.note)));
export const button = (label: string, onclick: () => void, o: { k?: string; first?: boolean; disabled?: boolean; cls?: string } = {}) => h('button.btn' + (o.cls ? '.' + o.cls : ''), { onclick, 'data-k': o.k ?? label, 'data-first': o.first, disabled: o.disabled }, label);

/** A labelled value that left and right change. Click either end, or drag the bar when there is one. */
export function field(o: { k: string; label: string; value: number; min: number; max: number; step: number; fmt: (v: number) => string; on: (v: number) => void; help?: string; bar?: boolean; wrap?: boolean; disabled?: string; onhelp?: (t: string) => void; first?: boolean }): HTMLElement {
  let v = o.value; const val = h('span.v', null, o.fmt(v)), fill = h('i'), bar = o.bar === false ? null : h('span.bar', null, fill), paint = () => { val.textContent = o.fmt(v); if (bar) { const f = (v - o.min) / (o.max - o.min || 1); fill.style.left = `${f * 100}%`; el.setAttribute('aria-valuetext', o.fmt(v)); } };
  const set = (n: number) => { if (o.disabled) return; let q = Math.round((n - o.min) / o.step) * o.step + o.min; q = o.wrap ? (q > o.max + 1e-9 ? o.min : q < o.min - 1e-9 ? o.max : q) : clamp(q, o.min, o.max); q = +q.toFixed(4); if (q === v) return; v = q; paint(); o.on(v); };
  const el = h('div.field' + (o.disabled ? '.off' : ''), { 'data-k': o.k, 'data-focus': true, 'data-first': o.first, tabIndex: 0, role: 'slider', onfocus: () => o.onhelp?.(o.disabled ?? o.help ?? '') }, h('span.l', null, o.label), !o.disabled && h('span.arr', { onclick: (e: Event) => { e.stopPropagation(); set(v - o.step); } }, '‹'), o.disabled ? h('span.v', null, 'Locked') : val, !o.disabled && h('span.arr', { onclick: (e: Event) => { e.stopPropagation(); set(v + o.step); } }, '›'), !o.disabled && bar) as Adjust;
  el.setAttribute('aria-label', o.label); el.adjust = (d) => set(v + d * o.step); if (bar) { const at = (e: PointerEvent) => { const r = bar.getBoundingClientRect(); set(o.min + clamp((e.clientX - r.left) / r.width, 0, 1) * (o.max - o.min)); }; bar.addEventListener('pointerdown', (e) => { bar.setPointerCapture(e.pointerId); at(e); }); bar.addEventListener('pointermove', (e) => { if (bar.hasPointerCapture(e.pointerId)) at(e); }); } else el.addEventListener('click', () => set(v + o.step)); paint(); return el;
}
export const choice = <T,>(k: string, label: string, options: readonly (readonly [T, string])[], value: T, on: (v: T) => void, x: { help?: string; onhelp?: (t: string) => void; first?: boolean } = {}) => field({ k, label, value: Math.max(0, options.findIndex((o) => o[0] === value)), min: 0, max: options.length - 1, step: 1, wrap: true, bar: false, fmt: (i) => options[i][1], on: (i) => on(options[i][0]), ...x });
export const toggle = (k: string, label: string, value: boolean, on: (v: boolean) => void, x: { help?: string; onhelp?: (t: string) => void } = {}) => choice(k, label, [[false, 'Off'], [true, 'On']] as const, value, on, x);

export function peakTorque(c: CarSpec) { return c.torque.reduce((m, q) => (q[1] > m[1] ? q : m)); }
export const carTitle = (c: CarSpec) => `${makerById(c.maker).name} ${c.name}`;
/** Name and headline figures, sitting beside the car in the showroom. */
export function specs(c: CarSpec, up: UpgradeLevels = NO_UPGRADES, extra: [string, string][] = [], next?: UpgradeLevels): HTMLElement {
  const a = resolveSpec(c, up), pr = performanceRating(c, up), b = next && resolveSpec(c, next), delta = (x: number, y: number | undefined, f: (v: number) => string) => (y !== undefined && Math.round(x) !== Math.round(y) ? h('span', null, f(x), h('ins', null, f(y))) : f(x)), n = (v: number) => Math.round(v).toLocaleString('en-US');
  const tq = peakTorque(c), items: [string, string | HTMLElement][] = [['Rating', delta(pr, next && performanceRating(c, next), n)], ['Power', delta(a.power, b?.power, (v) => `${n(v)} hp`)], ['Weight', delta(a.weight, b?.weight, (v) => `${n(v)} kg`)], ['Torque', delta(tq[1] * a.powerMul, b && tq[1] * b.powerMul, (v) => `${n(v)} Nm`)], ['Layout', c.drive], ['Gears', c.engine === 'electric' ? 'Direct' : String(c.gears.length)], ...extra];
  return h('div.specs', null, h('p.mk', null, mark(makerById(c.maker), 22), `${makerById(c.maker).name}, ${c.year}`), h('h2', null, c.name), h('p.cls', null, `${c.cls === 'GT Race' ? 'GT race car' : c.cls}, ${DRIVE_NAME[c.drive]}`), h('dl', null, items.map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v)))));
}
const MARK: Record<Maker['mark'], string> = {
  chevron: 'M3 9l9-5 9 5v4l-9-5-9 5zM3 16l9-5 9 5v4l-9-5-9 5z', ring: 'M12 3a9 9 0 100 18 9 9 0 000-18zm0 4a5 5 0 110 10 5 5 0 010-10z', bar: 'M4 4h4v16H4zM10 4h4v16h-4zM16 4h4v16h-4z', wing: 'M2 7c7 0 9 2 10 5 1-3 3-5 10-5-1 6-5 8-10 11C7 15 3 13 2 7z', star: 'M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z', cross: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z', wave: 'M2 8c4-4 6-4 10 0s6 4 10 0v4c-4 4-6 4-10 0s-6-4-10 0zM2 15c4-4 6-4 10 0s6 4 10 0v3c-4 4-6 4-10 0s-6-4-10 0z', drop: 'M12 2c5 7 7 9 7 13a7 7 0 01-14 0c0-4 2-6 7-13z', peak: 'M12 3l10 18h-6l-4-8-4 8H2z', kite: 'M12 2l7 8-7 12-7-12zM12 7l-3 3.4L12 16l3-5.6z' };
export function mark(m: Maker, size = 24): Node { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', String(size)); s.setAttribute('height', String(size)); s.setAttribute('class', 'mark'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', MARK[m.mark]); p.setAttribute('fill', 'currentColor'); p.setAttribute('fill-rule', 'evenodd'); s.append(p); return s; }

export function trackMap(key: string, size = 260, color = '#16181a', width = 5): HTMLCanvasElement {
  const def = trackById(key.split(':')[0]), pts = def.points.map((p) => [p[0], p[1]]), xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]), x1 = Math.max(...xs), x0 = Math.min(...xs), z1 = Math.max(...zs), z0 = Math.min(...zs), k = (size - 36) / Math.max(x1 - x0, z1 - z0), ox = (size - (x1 - x0) * k) / 2, oz = (size - (z1 - z0) * k) / 2, P = (p: number[]) => [ox + (x1 - p[0]) * k, oz + (z1 - p[1]) * k] as const;
  const [c, g] = canvas(size, size); c.style.width = c.style.height = size + 'px'; c.className = 'map'; g.beginPath(); const n = pts.length, mid = (i: number) => { const a = P(pts[i % n]), b = P(pts[(i + 1) % n]); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const; }; g.moveTo(...mid(0)); for (let i = 1; i <= n; i++) g.quadraticCurveTo(...P(pts[i % n]), ...mid(i)); g.closePath(); g.lineWidth = width; g.lineJoin = 'round'; g.strokeStyle = color; g.stroke();
  const a = P(pts[0]), rev = key.endsWith(':r'), b = P(pts[rev ? n - 1 : 1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]); g.translate(...a); g.rotate(ang); g.fillStyle = '#d8371d'; g.beginPath(); g.moveTo(13, 0); g.lineTo(-5, -9); g.lineTo(-5, 9); g.fill(); return c;
}
/** Power and torque against engine speed, drawn from the same table the physics uses. */
export function dyno(c: CarSpec, up: UpgradeLevels, next?: UpgradeLevels): HTMLCanvasElement {
  const W = 330, H = 130, [cv, g] = canvas(W, H); cv.style.width = W + 'px'; cv.style.height = H + 'px'; const mul = (u: UpgradeLevels) => resolveSpec(c, u).powerMul, top = mul(next ?? up), pw = c.torque.map(([r, t]) => [r, (t * r) / 7127] as const), mp = Math.max(...pw.map((q) => q[1])) * top * 1.08, mt = Math.max(...c.torque.map((q) => q[1])) * top * 1.08, X = (r: number) => 2 + (r / c.redline) * (W - 4);
  g.strokeStyle = 'rgba(22,24,26,.16)'; g.lineWidth = 1; for (let r = 0; r <= c.redline; r += c.redline > 12000 ? 4000 : 2000) { g.beginPath(); g.moveTo(X(r), 0); g.lineTo(X(r), H - 16); g.stroke(); g.fillStyle = '#4c5257'; g.font = '11px "Archivo Variable"'; if (r) g.fillText(`${r / 1000}k`, X(r) + 3, H - 4); }
  const line = (pts: readonly (readonly [number, number])[], m: number, max: number, col: string, dash: number[]) => { g.beginPath(); pts.forEach(([r, v]) => { if (r <= c.redline * 1.001) g.lineTo(X(r), (H - 18) * (1 - (v * m) / max)); }); g.setLineDash(dash); g.strokeStyle = col; g.lineWidth = 2; g.stroke(); g.setLineDash([]); };
  if (next && mul(next) !== mul(up)) { line(pw, mul(up), mp, 'rgba(22,24,26,.35)', []); line(c.torque, mul(up), mt, 'rgba(22,24,26,.35)', [4, 4]); line(pw, top, mp, '#d8371d', []); line(c.torque, top, mt, '#d8371d', [4, 4]); } else { line(pw, top, mp, '#16181a', []); line(c.torque, top, mt, '#16181a', [4, 4]); } return cv;
}
export const cheapest = (ok: (c: CarSpec) => boolean) => CARS.filter(ok).sort((a, b) => a.price - b.price)[0] as CarSpec | undefined;
export { fmtCr };
