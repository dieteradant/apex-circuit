import { STEPS, type Step } from './loadSteps';
import { pack } from './loadPack';
import { kept } from './texgen';

/** Draws pictures ahead of the first race, away from the page. The drawing code is the page's own; here `document` only hands out canvases. */
const canvas = () => Object.assign(new OffscreenCanvas(1, 1), { style: {} }); Object.assign(self, { document: { createElement: canvas, createElementNS: canvas } });
const sent = new Set<string>();
/** Everything newly kept goes to the page. The leaf atlas and photographs of several trees stay: their parts have been sent. */
const send = () => { for (const [key, v] of kept) { if (sent.has(key) || /^nature:(leaves|far:)/.test(key)) continue; sent.add(key); const move: Transferable[] = []; let value: unknown; try { value = pack(v, move); } catch { continue; } self.postMessage({ key, value }, { transfer: move }); } };
self.onmessage = (e: MessageEvent<Step>) => { let error = ''; try { STEPS[e.data](send); } catch (q) { error = String(q); } send(); self.postMessage({ done: e.data, error }); };
