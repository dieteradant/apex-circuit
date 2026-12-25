import type { Nav as Dir } from '../core/input';

export interface Layer { el: HTMLElement; back?: () => void; prev?: () => void; next?: () => void; alt?: () => void; last?: HTMLElement | null }
/** Elements that take left/right themselves (sliders, choosers) carry one of these. */
export type Adjust = HTMLElement & { adjust?: (dir: 1 | -1) => void };
const SEL = 'button:not([disabled]),a[href],input,[data-focus]';

/** Spatial focus for keyboard and gamepad. The DOM's own focus is the only state, so mouse and screen readers agree with it. */
export class Focus {
  private layers: Layer[] = []; onMove: () => void = () => {}; onConfirm: () => void = () => {}; onBack: () => void = () => {};
  constructor() {
    document.addEventListener('pointermove', (e) => { document.body.classList.remove('keys'); const t = (e.target as HTMLElement).closest?.(SEL) as HTMLElement | null; if (t && (e.movementX || e.movementY) && this.top?.el.contains(t) && document.activeElement !== t && !(document.activeElement as HTMLInputElement)?.matches?.('input[type=text]')) t.focus({ preventScroll: true }); });
    document.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest?.('button')) this.onConfirm(); }, true);
  }
  get top() { return this.layers[this.layers.length - 1]; }
  push(l: Layer) { const t = this.top; if (t) t.last = document.activeElement as HTMLElement; this.layers.push(l); this.first(); }
  pop(el?: HTMLElement) { const i = el ? this.layers.findIndex((l) => l.el === el) : this.layers.length - 1; if (i < 0) return; this.layers.splice(i, 1); const t = this.top; if (t?.last?.isConnected) t.last.focus({ preventScroll: true }); else if (t) this.first(); }
  clear() { this.layers = []; }
  private items() { const t = this.top; if (!t) return []; return [...t.el.querySelectorAll<HTMLElement>(SEL)].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }); }
  first() { const t = this.top; if (!t) return; const q = (t.el.querySelector<HTMLElement>('[data-first]:not([disabled])') ?? this.items()[0]); q?.focus({ preventScroll: true }); q?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  handle(n: Dir) {
    const t = this.top; if (!t) return; document.body.classList.add('keys');
    if (n === 'back') { if (t.back) { this.onBack(); t.back(); } return; }
    if (n === 'prev') return t.prev?.(); if (n === 'next') return t.next?.(); if (n === 'alt') return t.alt?.();
    const a = document.activeElement as Adjust | null, inside = !!a && a !== document.body && t.el.contains(a);
    if (n === 'confirm') { if (inside) a!.click(); else this.first(); return; }
    if (!inside) return this.first();
    if ((n === 'left' || n === 'right') && a!.adjust) { a!.adjust(n === 'right' ? 1 : -1); this.onMove(); return; }
    const r = a!.getBoundingClientRect(), hz = n === 'left' || n === 'right', sg = n === 'right' || n === 'down' ? 1 : -1; let best: HTMLElement | null = null, bs = Infinity;
    for (const e of this.items()) {
      if (e === a) continue; const q = e.getBoundingClientRect();
      const along = hz ? (sg > 0 ? q.left - r.right : r.left - q.right) : sg > 0 ? q.top - r.bottom : r.top - q.bottom, c = hz ? q.left + q.width / 2 - r.left - r.width / 2 : q.top + q.height / 2 - r.top - r.height / 2; if (c * sg <= 1 || along < -Math.min(r.height, q.height) * 0.5) continue;
      const over = hz ? Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) : Math.min(r.right, q.right) - Math.max(r.left, q.left), off = over > 0 ? 0 : -over, cross = hz ? Math.abs(q.top + q.height / 2 - r.top - r.height / 2) : Math.abs(q.left - r.left), score = Math.max(0, along) + off * 4 + cross * 0.12;
      if (score < bs) { bs = score; best = e; }
    }
    if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); this.onMove(); }
  }
}
