import { cityPlan } from './city';
import { boards, fences, rails, trackside, tyreWalls, walls } from './structuresBarriers';
import { finish } from './structuresCrowd';
import { masts } from './structuresLamps';
export { lampLight } from './structuresLamps';
import { surroundings } from './structuresPaddock';
import { pitBuilding, pitLane, startLine } from './structuresPit';
import { villages } from './cityVillage';
import { grandstands } from './structuresStands';
import type { Stage } from './stage';

/** Everything built beside the road. Each part lives in its own structures*.ts; small shapes gather in one yard per circuit and are drawn at the end. */
export function barriers(S: Stage) { if (S.theme.barrier === 'armco') rails(S); else walls(S); tyreWalls(S); fences(S); }
export const start = startLine;
export function pit(S: Stage) { pitLane(S); pitBuilding(S); }
export function ads(S: Stage) { boards(S); trackside(S); }
export function stands(S: Stage) { grandstands(S); surroundings(S); villages(S); }
export function lamps(S: Stage) { if (S.theme.city) cityPlan(S); masts(S); if (!S.theme.city) finish(S); }
