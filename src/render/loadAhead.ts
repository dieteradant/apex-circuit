import type { Scenery } from '../track/track';
import { unpack } from './loadPack';
import { fetchDriver } from './driverFile';
import { fetchPeople } from './peopleFile';
import type { Step } from './loadSteps';
import { sheet, sheetAhead } from './scene/structuresSheet';
import { kept } from './texgen';

/**
 * Pictures and tree shapes that every race needs take seconds to draw, so workers draw them while the player is in the menu.
 * What they finish lands in `keep`; whatever is missing when a race is built, or all of it where workers do not run, is drawn there and then.
 */
const GREEN: Scenery[] = ['park', 'speedway', 'technical', 'alpine', 'coast', 'forest', 'endurance'];
/** In this order, with the landscapes that need them: first what every race waits for, then the trees, which take longest. */
const PLAN: [Step, Scenery[]?][] = [['bush', GREEN], ['cliff'], ['cabin'], ['people'], ['turf'], ['oak', ['park', 'speedway', 'technical', 'endurance']], ['lime', ['park', 'technical', 'endurance']], ['spruce', ['technical', 'alpine', 'forest']], ['conifer', ['alpine', 'forest', 'endurance']], ['south', ['coast']], ['palms', ['coast']], ['tall', ['speedway', 'endurance']], ['plane', ['city']], ['bark'], ['stone'], ['land'], ['armco', ['park', 'technical', 'alpine', 'forest', 'endurance']], ['pits'], ['smoke'], ['concrete', ['speedway', 'city']], ['white', ['coast']], ['sea', ['coast']]];
let todo: typeof PLAN = [], hands: { w: Worker; at: (typeof PLAN)[number] | null }[] = [], asleep: (() => void)[] = [], news = 0;
const wake = () => { news = performance.now(); asleep.splice(0).forEach((f) => f()); };
/** Without workers nothing is lost but time. */
const stop = () => { hands.forEach((h) => h.w.terminate()); hands = []; todo = []; wake(); };
function next(h: (typeof hands)[number]) { h.at = todo.shift() ?? null; if (h.at) h.w.postMessage(h.at[0]); else { h.w.terminate(); hands = hands.filter((q) => q !== h); } }

/** The printed sheet needs the page's own typeface, so it is drawn here, a few milliseconds at a time. */
function sheetSteps() { const t = performance.now(); let more = true; while (more && performance.now() - t < 5) more = sheetAhead(); if (more) setTimeout(sheetSteps, 30); }
export function drawAhead() {
  setTimeout(sheetSteps, 500); void fetchPeople(); void fetchDriver();
  if (hands.length || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return; todo = [...PLAN];
  try {
    for (let i = Math.min(5, Math.max(2, (navigator.hardwareConcurrency || 4) - 1)); i--; ) {
      const h: (typeof hands)[number] = { w: new Worker(new URL('./loadWorker.ts', import.meta.url), { type: 'module' }), at: null }; hands.push(h); h.w.onerror = (e) => { e.preventDefault(); stop(); };
      h.w.onmessage = ({ data: d }) => { news = performance.now(); if (d.key) { if (!kept.has(d.key)) kept.set(d.key, unpack(d.value)); return; } if (d.error && import.meta.env.DEV) console.warn(`${d.done} was not drawn ahead: ${d.error}`); next(h); wake(); }; next(h);
    }
  } catch { stop(); }
}
/** Resolves once everything drawn ahead for this landscape is there. It moves to the front of the queue; a worker that says nothing for four seconds is given up. */
export async function drawn(at: Scenery) {
  const needed = (q: (typeof PLAN)[number] | null) => !!q && (!q[1] || q[1].includes(at)); todo = [...todo.filter(needed), ...todo.filter((q) => !needed(q))]; news = performance.now();
  sheet(); await Promise.race([Promise.all([fetchPeople(), fetchDriver()]), new Promise((r) => setTimeout(r, 4000))]);
  while (todo.some(needed) || hands.some((h) => needed(h.at))) { if (performance.now() - news > 4000) return stop(); await new Promise<void>((r) => { const t = setTimeout(r, 1000); asleep.push(() => { clearTimeout(t); r(); }); }); }
}
