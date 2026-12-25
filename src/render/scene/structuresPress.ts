import type { Print } from './structuresKit';

/** Tools shared by everything that is printed on the one large sheet (structuresSheet): places on it, type and simple shapes. */
export type G = CanvasRenderingContext2D;
/** Size of the sheet in texels. */
export const WIDE = 2048, HIGH = 4096;
const SANS = '"Archivo Variable", "Helvetica Neue", Arial, sans-serif'; export const FACES = [`800 60px ${SANS}`, `italic 800 60px ${SANS}`, `300 60px ${SANS}`];
export const print = (x: number, y: number, w: number, h: number, inset = 1): Print => [(x + inset) / WIDE, 1 - (y + h - inset) / HIGH, (x + w - inset) / WIDE, 1 - (y + inset) / HIGH];

/** Set type at a given width (62 to 125 % for Archivo) and weight, squeezed to fit. */
export function type(g: G, s: string, x: number, y: number, size: number, o: { w?: number; stretch?: string; it?: boolean; align?: CanvasTextAlign; max?: number; gap?: number } = {}) {
  g.font = `${o.it ? 'italic ' : ''}${o.w ?? 800} ${size}px ${SANS}`; g.fontStretch = (o.stretch ?? 'normal') as CanvasFontStretch; g.letterSpacing = `${o.gap ?? 0}px`; g.textAlign = o.align ?? 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y + size * 0.045, o.max); g.letterSpacing = '0px'; g.fontStretch = 'normal';
}
/** Characters one below the other, filling a strip `h` high. */
export const column = (g: G, s: string, x: number, y: number, h: number, big: number) => { const c = [...s.replace(' ', '')], z = Math.min(big, h / c.length); c.forEach((k, q) => type(g, k, x, y + h / 2 + (q - (c.length - 1) / 2) * z * 1.04, z * 0.95, { w: 800 })); };
export const poly = (g: G, p: number[], fill: string) => { g.fillStyle = fill; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
export const disc = (g: G, x: number, y: number, r: number, fill: string) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
export const ring = (g: G, x: number, y: number, r: number, w: number, c: string, a = 0, b = 7) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
export const fade = (g: G, x0: number, y0: number, x1: number, y1: number, ...c: string[]) => { const q = g.createLinearGradient(x0, y0, x1, y1); c.forEach((k, i) => q.addColorStop(i / (c.length - 1), k)); return q; };
/** A soft round spot of light. */
export const spot = (g: G, x: number, y: number, r: number, c: string) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
/** Draw into one place on the sheet, measured from its corner. */
export const at = (g: G, x: number, y: number, w: number, h: number, f: () => void) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(); g.restore(); };
