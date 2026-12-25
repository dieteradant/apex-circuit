type Props = Record<string, unknown>;
type Child = Node | string | number | null | undefined | false | Child[];
/** Minimal element builder: h('button.primary', { onclick }, 'Race'). */
export function h<T extends HTMLElement = HTMLElement>(sel: string, props?: Props | null, ...kids: Child[]): T {
  const [tag, ...cls] = sel.split('.'), e = document.createElement(tag || 'div') as T;
  if (cls.length) e.className = cls.join(' ');
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'style') e.setAttribute('style', String(v));
    else if (k in e && k !== 'list' && !k.startsWith('data')) (e as unknown as Props)[k] = v; else e.setAttribute(k, v === true ? '' : String(v));
  }
  add(e, kids); return e;
}
function add(e: HTMLElement, kids: Child[]) { for (const c of kids) { if (Array.isArray(c)) add(e, c); else if (c !== null && c !== undefined && c !== false) e.append(c instanceof Node ? c : String(c)); } }
export const setText = (e: HTMLElement, t: string) => { if (e.firstChild?.nodeValue !== t || e.childNodes.length !== 1) e.textContent = t; };
export const show = (e: HTMLElement, on: boolean) => { if (e.hidden === on) e.hidden = !on; };
export function canvas(w: number, ht: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas'), r = Math.min(2, devicePixelRatio || 1); c.width = w * r; c.height = ht * r; const g = c.getContext('2d')!; g.scale(r, r); return [c, g];
}
