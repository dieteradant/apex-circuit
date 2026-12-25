import { Color, Vector3 } from 'three';
import { trackById } from '../data/tracks';
import { Track } from '../track/track';
import { handGeometry, sleeveGeometry } from './cockpitHands';
import { cabinMaterials } from './cockpitParts';
import { Particles } from './effects';
import { Spray } from './effectsSpray';
import { QUALITY } from './quality';
import { picture } from './scene/groundTextures';
import { quickClearance } from './scene/loadClearance';
import { Flora } from './scene/natureFlora';
import { cellsOf, type Species } from './scene/natureGrow';
import { cellPicture, skipBark, waves } from './scene/natureTex';
import { closeStudio } from './scene/natureTwig';
import { Stage } from './scene/stage';
import { rails, walls } from './scene/structuresBarriers';
import { finish, person } from './scene/structuresCrowd';
import { pitLane } from './scene/structuresPit';
import { smearPicture } from './wheels';

/** One of each of these trees, set up as in a race, which draws their leaves, shapes and photographs. The number is how many shapes the species comes in. */
function trees(send: () => void, list: Partial<Record<Species, 1 | 2 | 3>>) {
  const all = Object.entries(list).flatMap(([s, n]) => Array.from({ length: n }, (_, v) => ({ species: s as Species, variant: v, near: 1, mid: 2, far: s !== 'fern' && s !== 'reed' && s !== 'log', shadow: false, thru: 1 }))); skipBark(); for (const k of all) for (const c of cellsOf(k.species)) if (c !== 'bark') cellPicture(c); send();
  new Flora({ q: { ...QUALITY.high, shadows: false }, weather: 'dry', disposables: [] } as unknown as Stage, all, all.map((_, kind) => ({ kind, x: 0, y: 0, z: 0, yaw: 0, s: 1, sy: 1, r: 1, g: 1, b: 1, shade: 0 })), new Vector3(0, 1, 0)); closeStudio();
}
/** A circuit on flat, empty land: enough for whatever stands beside the road to draw its surfaces. */
function flat(id: string) { const t = new Track(trackById(id)), S = new Stage(t, 'noon', 'dry', QUALITY.high), n = 8, m = (n + 1) ** 2; S.clearance = quickClearance(t); S.grid = { n, x0: -2000, z0: -2000, cell: 500, y: new Float32Array(m), near: new Float32Array(m) }; return S; }

/** What the workers do, longest first where it matters. Each step calls the code a race calls; the pictures it leaves in `keep` are the result. */
export const STEPS = {
  oak: (send) => trees(send, { oak: 2 }), lime: (send) => trees(send, { lime: 2 }), bush: (send) => trees(send, { shrub: 2, birch: 1, reed: 1, log: 1 }), conifer: (send) => trees(send, { pine: 3 }), spruce: (send) => trees(send, { spruce: 2, fern: 1 }), south: (send) => trees(send, { stonePine: 2 }), palms: (send) => trees(send, { cypress: 2, palm: 1 }), tall: (send) => trees(send, { poplar: 2 }), plane: (send) => trees(send, { plane: 1 }),
  bark: () => cellPicture('bark'), cliff: () => picture('cliff'), turf: () => { picture('turf'); picture('tarmac'); }, stone: () => { picture('gravel'); picture('rock'); picture('soil'); }, land: () => { for (const k of ['macro', 'fields', 'wear', 'blades'] as const) picture(k); }, sea: () => waves(),
  cabin: () => { handGeometry(); sleeveGeometry(); for (const s of ['race', 'modern'] as const) cabinMaterials(s, new Color()); smearPicture(); }, smoke: () => { new Particles(1); new Spray(1, 0, false); },
  armco: () => rails(flat('alder-park')), concrete: () => walls(flat('redstone')), white: () => walls(flat('costa-serrada')), pits: () => pitLane(flat('alder-park')), people: () => { const S = flat('alder-park'); person(S, { x: 0, y: 0, z: 0, yaw: 0 }, 0, 0, 0, 'stand'); finish(S); },
} satisfies Record<string, (send: () => void) => void>;
export type Step = keyof typeof STEPS;
