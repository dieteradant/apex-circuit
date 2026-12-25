import * as THREE from 'three';
import type { TimeOfDay, Weather } from '../data/types';
import type { Track } from '../track/track';
import type { Quality } from './quality';
import { city } from './scene/city';
import { road, terrain } from './scene/ground';
import { quickClearance } from './scene/loadClearance';
import { rocks, sea, trees } from './scene/nature';
import { Stage } from './scene/stage';
import { ads, barriers, lampLight, lamps, pit, stands, start } from './scene/structures';
import { flushWires } from './scene/structuresWires';

/** Everything around the cars. The parts live in ./scene and share one Stage. */
export class TrackScene {
  readonly stage: Stage; readonly group: THREE.Group;
  constructor(readonly t: Track, readonly time: TimeOfDay, readonly weather: Weather, readonly q: Quality) {
    const S = (this.stage = new Stage(t, time, weather, q)); this.group = S.group; S.clearance = quickClearance(t);
    terrain(S); road(S); barriers(S); start(S); pit(S); ads(S); stands(S); trees(S); lamps(S);
    if (S.theme.city) city(S); if (S.theme.rocks) rocks(S, S.theme.rocks); if (S.theme.sea !== undefined) sea(S, S.theme.sea); lampLight(S); flushWires(S);
    this.group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  }
  update(dt: number, cam: THREE.Vector3) { for (const u of this.stage.updates) u(dt, cam); }
  dispose() { this.stage.disposables.forEach((d) => d.dispose()); this.group.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); }); this.group.clear(); }
}
