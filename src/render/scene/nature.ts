import { farWoods } from './natureFar';
import { placeRocks } from './natureRocks';
import { openSea } from './natureSea';
import { plantWoods } from './natureWoods';
import type { Stage } from './stage';

/**
 * Everything that grew or lies there by itself. natureTwig photographs twigs, natureTex lays them into one picture, natureGrow the plant shapes, natureFlora shows
 * thousands of plants at three levels of detail, natureWoods decides where they stand. natureFar draws the woods on the hills beyond.
 */
export function trees(S: Stage) { plantWoods(S); farWoods(S); }
/** Loose stones along the track and bedrock on steep land; n is a rough number of stones. */
export function rocks(S: Stage, n: number) { placeRocks(S, n); }
/** Water up to `level` metres. */
export function sea(S: Stage, level: number) { openSea(S, level); }
