import type { CarSpec, Setup, UpgradeId, UpgradeLevels } from './types';

export interface UpgradeDef {
  name: string; stages: [string, string, string]; blurb: string;
  effect: [number, number, number, number]; // indexed by level 0..3
  unit: string;                             // how to describe the effect
  base: number; share: number;              // price = (base + share × car price) × stage factor
}
export const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  engine: { name: 'Engine', stages: ['Balanced and blueprinted', 'High-lift cams, big valves', 'Full race build'], blurb: 'More torque everywhere and a slightly higher redline.', effect: [0, 0.07, 0.15, 0.25], unit: 'power', base: 1100, share: 0.055 },
  turbo: { name: 'Turbo', stages: ['Low-boost kit', 'Mid-size turbo', 'Large single turbo'], blurb: 'Big power, with lag that grows with the turbo.', effect: [0, 0.11, 0.21, 0.34], unit: 'power', base: 2200, share: 0.08 },
  exhaust: { name: 'Exhaust', stages: ['Sports back box', 'Full cat-back', 'Race manifold'], blurb: 'A little power for a little money.', effect: [0, 0.025, 0.05, 0.08], unit: 'power', base: 550, share: 0.018 },
  weight: { name: 'Weight reduction', stages: ['Strip the cabin', 'Light panels', 'Carbon shell'], blurb: 'Improves acceleration, braking and cornering together.', effect: [0, 0.04, 0.085, 0.14], unit: 'lighter', base: 950, share: 0.05 },
  brakes: { name: 'Brakes', stages: ['Sports pads', 'Vented discs', 'Race calipers'], blurb: 'More braking torque. Unlocks brake bias.', effect: [0, 1, 2, 3], unit: 'stage', base: 600, share: 0.02 },
  suspension: { name: 'Suspension', stages: ['Sports springs', 'Adjustable coilovers', 'Race dampers'], blurb: 'Lower and stiffer. Unlocks ride height, springs, dampers, bars and camber.', effect: [0, 1, 2, 3], unit: 'stage', base: 900, share: 0.03 },
  gearbox: { name: 'Gearbox', stages: ['Short-shift kit', 'Close-ratio set', 'Sequential'], blurb: 'Faster shifts. Unlocks gear ratios.', effect: [0, 1, 2, 3], unit: 'stage', base: 1000, share: 0.03 },
  differential: { name: 'Differential', stages: ['Limited slip', 'Plated LSD', 'Fully adjustable'], blurb: 'Puts power down on corner exit. Unlocks locking rates.', effect: [0, 1, 2, 3], unit: 'stage', base: 850, share: 0.028 },
  tyres: { name: 'Tyres', stages: ['Sports', 'Semi-slick', 'Race slick'], blurb: 'The biggest single gain in lap time. Softer tyres wear faster.', effect: [0, 0.06, 0.13, 0.22], unit: 'grip', base: 800, share: 0.03 },
  aero: { name: 'Aero', stages: ['Lip and duck tail', 'Splitter and wing', 'GT package'], blurb: 'Downforce for fast corners, at the cost of drag. Unlocks wing angles.', effect: [0, 0.25, 0.6, 1.1], unit: 'downforce', base: 1200, share: 0.035 },
};
export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];
const STAGE = [0, 1, 2.1, 4.2];
export const upgradePrice = (c: CarSpec, id: UpgradeId, level: number) => {
  const u = UPGRADES[id];
  return Math.round(((u.base + u.share * Math.min(c.price, 400000)) * STAGE[level]) / 50) * 50;
};
/** Turbos do not fit electric cars, and neither do exhausts. */
export const upgradeFits = (c: CarSpec, id: UpgradeId) => !(c.engine === 'electric' && (id === 'turbo' || id === 'exhaust'));
export const upgradeSpend = (c: CarSpec, up: UpgradeLevels) =>
  UPGRADE_IDS.reduce((sum, id) => { for (let l = 1; l <= up[id]; l++) sum += upgradePrice(c, id, l); return sum; }, 0);

export interface SetupField { key: keyof Setup; label: string; group: string; min: number; max: number; step: number; needs: UpgradeId; fmt: (v: number) => string; help: string }
const pct = (v: number) => `${Math.round(v * 100)}%`, deg = (v: number) => `${v.toFixed(1)}°`, mm = (v: number) => `${v > 0 ? '+' : ''}${v} mm`;
export const SETUP_FIELDS: SetupField[] = [
  { key: 'rideF', label: 'Ride height, front', group: 'Suspension', min: -40, max: 30, step: 5, needs: 'suspension', fmt: mm, help: 'Lower drops the centre of gravity and adds downforce, but bottoms out sooner over kerbs.' },
  { key: 'rideR', label: 'Ride height, rear', group: 'Suspension', min: -40, max: 30, step: 5, needs: 'suspension', fmt: mm, help: 'Raising the rear shifts aero balance forward and helps the car turn.' },
  { key: 'springF', label: 'Springs, front', group: 'Suspension', min: 0.6, max: 1.8, step: 0.05, needs: 'suspension', fmt: pct, help: 'Stiffer front springs respond faster and push the balance towards understeer.' },
  { key: 'springR', label: 'Springs, rear', group: 'Suspension', min: 0.6, max: 1.8, step: 0.05, needs: 'suspension', fmt: pct, help: 'Stiffer rear springs push the balance towards oversteer.' },
  { key: 'damperF', label: 'Dampers, front', group: 'Suspension', min: 0.5, max: 1.8, step: 0.05, needs: 'suspension', fmt: pct, help: 'Controls how quickly weight moves on and off the front tyres.' },
  { key: 'damperR', label: 'Dampers, rear', group: 'Suspension', min: 0.5, max: 1.8, step: 0.05, needs: 'suspension', fmt: pct, help: 'Controls how quickly weight moves on and off the rear tyres.' },
  { key: 'arbF', label: 'Anti-roll bar, front', group: 'Suspension', min: 0.2, max: 2, step: 0.1, needs: 'suspension', fmt: pct, help: 'Stiffer reduces roll and adds understeer.' },
  { key: 'arbR', label: 'Anti-roll bar, rear', group: 'Suspension', min: 0.2, max: 2, step: 0.1, needs: 'suspension', fmt: pct, help: 'Stiffer reduces roll and adds oversteer.' },
  { key: 'camberF', label: 'Camber, front', group: 'Suspension', min: -5, max: 0, step: 0.1, needs: 'suspension', fmt: deg, help: 'Negative camber adds cornering grip up to about −2.6°, but costs braking grip.' },
  { key: 'camberR', label: 'Camber, rear', group: 'Suspension', min: -5, max: 0, step: 0.1, needs: 'suspension', fmt: deg, help: 'Less negative rear camber helps traction out of slow corners.' },
  { key: 'bias', label: 'Brake bias', group: 'Brakes', min: 0.45, max: 0.88, step: 0.01, needs: 'brakes', fmt: (v) => `${Math.round(v * 100)}% front`, help: 'Forward is stable. Rearward turns in on the brakes, until the rear locks.' },
  { key: 'final', label: 'Final drive', group: 'Gearbox', min: 0.7, max: 1.4, step: 0.02, needs: 'gearbox', fmt: pct, help: 'Higher accelerates harder. Lower raises top speed.' },
  { key: 'gearSpread', label: 'Gear spacing', group: 'Gearbox', min: -1, max: 1, step: 0.1, needs: 'gearbox', fmt: (v) => (v === 0 ? 'Standard' : v < 0 ? `Close ${Math.round(-v * 10)}` : `Wide ${Math.round(v * 10)}`), help: 'Close ratios keep the engine in its power band.' },
  { key: 'diffAccel', label: 'Locking, on power', group: 'Differential', min: 0, max: 1, step: 0.05, needs: 'differential', fmt: pct, help: 'More lock improves drive out of corners, then starts to push or slide.' },
  { key: 'diffDecel', label: 'Locking, off power', group: 'Differential', min: 0, max: 1, step: 0.05, needs: 'differential', fmt: pct, help: 'More lock steadies the car on corner entry.' },
  { key: 'wingF', label: 'Front downforce', group: 'Aero', min: 0.4, max: 1.6, step: 0.05, needs: 'aero', fmt: pct, help: 'More front wing cuts high-speed understeer.' },
  { key: 'wingR', label: 'Rear downforce', group: 'Aero', min: 0.4, max: 1.6, step: 0.05, needs: 'aero', fmt: pct, help: 'More rear wing steadies fast corners and adds drag.' },
];
export const setupUnlocked = (c: CarSpec, up: UpgradeLevels, f: SetupField) => c.cls === 'GT Race' || c.cls === 'Prototype' || up[f.needs] > 0;
