import { clamp, curve } from '../core/math';
import type { CarSpec, Setup, UpgradeLevels } from '../data/types';
import { UPGRADES } from '../data/upgrades';

const G = 9.81, RHO = 1.2;
export const NO_UPGRADES: UpgradeLevels = { engine: 0, turbo: 0, exhaust: 0, weight: 0, brakes: 0, suspension: 0, gearbox: 0, differential: 0, tyres: 0, aero: 0 };
const RACE = (c: CarSpec) => c.cls === 'GT Race' || c.cls === 'Prototype';

export function defaultSetup(c: CarSpec): Setup {
  const race = RACE(c), sporty = race || ['Supercar', 'Coupe', 'Roadster', 'Sports Sedan', 'Hot Hatch'].includes(c.cls);
  return {
    rideF: 0, rideR: 0, springF: 1, springR: 1, damperF: 1, damperR: 1, arbF: 1, arbR: 1,
    camberF: race ? -2.4 : sporty ? -1.2 : -0.7, camberR: race ? -1.6 : sporty ? -1.1 : -0.7,
    bias: Math.round(clamp(c.front + 0.03 + (c.body.height * (race ? 0.28 : 0.37) * c.grip * 0.95) / c.body.wheelbase, 0.5, 0.84) * 100) / 100, final: 1, gearSpread: 0,
    diffAccel: race ? 0.45 : c.drive === 'FF' ? 0.08 : sporty ? 0.25 : 0.08, diffDecel: race ? 0.3 : 0.08,
    wingF: 1, wingR: 1,
  };
}

/** Fully resolved numbers the simulation runs on. Order of wheels: FL, FR, RL, RR. */
export interface VehicleParams {
  spec: CarSpec;
  mass: number; ix: number; iy: number; iz: number;
  wheelbase: number; a: number; b: number; cg: number; trackF: number; trackR: number;
  halfL: number; halfW: number; noseOffset: number; height: number;
  radius: number; wheelI: number;
  k: [number, number]; c: [number, number]; arb: [number, number]; travel: [number, number]; fz0: [number, number];
  mu: [number, number]; peakSlip: number; peakAngle: [number, number]; loadSens: number;
  latCamber: [number, number]; lonCamber: [number, number]; camber: [number, number];
  wetGrip: number; wearRate: number;
  torque: [number, number][]; redline: number; idle: number; engineI: number; boostShare: number; boostLag: number;
  gears: number[]; final: number; shiftTime: number; efficiency: number; reverse: number;
  drive: CarSpec['drive']; frontShare: number; lockAccel: number; lockDecel: number; preload: number;
  brake: number; bias: number;
  cda: number; clF: number; clR: number;
  power: number; peakTorque: number; peakPowerRpm: number;
  electric: boolean;
}

export function resolveSpec(c: CarSpec, up: UpgradeLevels = NO_UPGRADES) {
  const u = (id: keyof UpgradeLevels) => UPGRADES[id].effect[up[id]] ?? 0;
  const turboGain = c.aspiration === 'Electric' ? 0 : u('turbo');
  const powerMul = (1 + u('engine')) * (1 + turboGain) * (1 + (c.aspiration === 'Electric' ? 0 : u('exhaust')));
  const weight = c.weight * (1 - u('weight'));
  const grip = c.grip + u('tyres') * (c.grip > 1.4 ? 0.35 : 1);
  const downforce = c.downforce + u('aero');
  const drag = c.drag * (1 + u('aero') * 0.18);
  return { powerMul, power: c.power * powerMul, weight, grip, downforce, drag };
}

export function buildParams(c: CarSpec, up: UpgradeLevels = NO_UPGRADES, setup: Setup = defaultSetup(c)): VehicleParams {
  const r = resolveSpec(c, up), race = RACE(c), b = c.body, electric = c.engine === 'electric';
  const driver = 75, mass = r.weight + driver, L = b.wheelbase, fw = c.front;
  const tall = b.height;
  const cg0 = clamp(tall * (race ? 0.28 : electric ? 0.33 : 0.37), 0.28, 0.62);
  const susp = up.suspension, rideMean = (setup.rideF + setup.rideR) / 2000;
  const cg = Math.max(0.24, cg0 + rideMean - susp * 0.008);
  const trackF = b.width - 0.24, trackR = b.width - 0.24;
  const sporty = race ? 2 : ['Supercar', 'Coupe', 'Roadster', 'Hot Hatch', 'Sports Sedan'].includes(c.cls) ? 1 : 0;
  const freq = (race ? 3.1 : sporty ? 1.9 : 1.55) * (1 + susp * 0.1);
  const mF = (mass * fw) / 2, mR = (mass * (1 - fw)) / 2;
  const k = (m: number, f: number, s: number) => m * (2 * Math.PI * f) ** 2 * s;
  const kF = k(mF, freq, setup.springF), kR = k(mR, freq * 1.06, setup.springR);
  const zeta = race ? 0.62 : 0.42 + susp * 0.05;
  const ride = race ? 0.045 : sporty ? 0.075 : 0.095;
  // Roll stiffness: more front bar on powerful rear-drive cars keeps them honest
  const arbBase = (race ? 0.7 : 0.5) + susp * 0.08;
  // Grip balance: rear-heavy and powerful cars wear wider rear rubber
  const rearTyre = c.drive === 'FF' ? 1.015 : c.drive === 'AWD' ? 1.03 : clamp(1.035 + (r.power / mass) * 0.12 + (0.5 - fw) * 0.4, 1.03, 1.13);
  const frontTyre = c.drive === 'FF' ? 1.0 : 0.985;
  const opt = -2.6; // ideal static camber for pure cornering, deg
  const lat = (cam: number) => 1 - 0.011 * (cam - opt) ** 2 + 0.011 * 1.96;
  const lon = (cam: number) => 1 - 0.0075 * cam * cam;
  const torque = c.torque.map(([rpm, t]) => [rpm, t * r.powerMul] as [number, number]);
  // An upgraded engine keeps pulling a little higher
  const redline = c.redline * (1 + up.engine * 0.012);
  let peakPower = 0, peakPowerRpm = 0, peakTorque = 0;
  for (let rpm = 800; rpm <= redline; rpm += 50) {
    const t = curve(torque, rpm), p = (t * rpm) / 7121;
    if (p > peakPower) { peakPower = p; peakPowerRpm = rpm; }
    peakTorque = Math.max(peakTorque, t);
  }
  const n = c.gears.length;
  const gears = c.gears.map((g) => {
    if (n === 1) return g;
    const mid = Math.sqrt(c.gears[0] * c.gears[n - 1]);
    return mid * (g / mid) ** (1 + setup.gearSpread * 0.18);
  });
  const radius = b.rim ?? (race ? 0.335 : clamp(0.27 + (b.length - 3.4) * 0.03, 0.27, 0.35));
  const rideAero = 1 + clamp(-(setup.rideF + setup.rideR) / 2, -30, 40) * 0.0045;
  const rake = clamp((setup.rideR - setup.rideF) * 0.003, -0.08, 0.08);
  const clTotal = r.downforce * rideAero, aeroF = 0.42 + rake;
  const turboish = c.aspiration === 'Turbo' || up.turbo > 0;
  const tyreRace = r.grip > 1.35;
  return {
    spec: c, mass,
    ix: (mass / 12) * (b.length ** 2 * 0.82 + b.height ** 2), iy: (mass / 12) * (b.length ** 2 + b.width ** 2) * (c.drive === 'MR' ? 0.84 : 0.96), iz: (mass / 12) * (b.width ** 2 + b.height ** 2) * 1.0,
    wheelbase: L, a: L * (1 - fw), b: L * fw, cg, trackF, trackR,
    halfL: b.length / 2, halfW: b.width / 2, noseOffset: L * (0.5 - fw), height: b.height,
    radius, wheelI: race ? 1.0 : 0.9 + mass * 0.0003,
    k: [kF, kR], c: [2 * zeta * Math.sqrt(kF * mF) * setup.damperF, 2 * zeta * Math.sqrt(kR * mR) * setup.damperR],
    arb: [kF * arbBase * (c.drive === 'FF' ? 0.55 : 1.05) * setup.arbF, kR * arbBase * (c.drive === 'FF' ? 0.95 : 0.62) * setup.arbR],
    travel: [Math.max(0.012, ride + setup.rideF / 1000 - susp * 0.006), Math.max(0.012, ride + setup.rideR / 1000 - susp * 0.006)],
    fz0: [mF * G, mR * G],
    mu: [r.grip * frontTyre, r.grip * rearTyre], peakSlip: tyreRace ? 0.085 : 0.11,
    peakAngle: [tyreRace ? 0.105 : 0.14, tyreRace ? 0.1 : 0.132], loadSens: tyreRace ? 0.07 : 0.1,
    latCamber: [lat(setup.camberF), lat(setup.camberR)], lonCamber: [lon(setup.camberF), lon(setup.camberR)], camber: [setup.camberF, setup.camberR],
    wetGrip: tyreRace ? 0.72 : 0.78, wearRate: (tyreRace ? 1.35 : 0.8) * (1 + up.tyres * 0.12),
    torque, redline, idle: electric ? 0 : race ? 1400 : 850, engineI: electric ? 0.05 : 0.09 + c.torque.reduce((m, q) => Math.max(m, q[1]), 0) * 0.00022,
    boostShare: turboish ? 0.35 + up.turbo * 0.04 : 0, boostLag: 0.35 + up.turbo * 0.1,
    gears, final: c.final * setup.final, shiftTime: electric ? 0.02 : (race ? 0.07 : sporty ? 0.24 : 0.34) * (1 - 0.26 * up.gearbox), efficiency: 0.9, reverse: gears[0] * 1.05,
    drive: c.drive, frontShare: c.drive === 'FF' ? 1 : c.drive === 'AWD' ? c.frontShare ?? 0.4 : 0,
    lockAccel: setup.diffAccel, lockDecel: setup.diffDecel, preload: 20 + up.differential * 20,
    brake: mass * G * (r.grip * 1.12 + 0.12) * (0.94 + 0.1 * up.brakes + (race ? 0.25 : 0)) * radius, bias: setup.bias,
    cda: r.drag * (1 + (setup.wingF * 0.4 + setup.wingR * 0.6 - 1) * Math.min(0.3, clTotal * 0.08)),
    clF: clTotal * clamp(aeroF, 0.3, 0.55) * setup.wingF, clR: clTotal * (1 - clamp(aeroF, 0.3, 0.55)) * setup.wingR,
    power: peakPower, peakTorque, peakPowerRpm, electric,
  };
}

/** Performance Rating, 100..1000. Purely a function of the specs. */
export function performanceRating(c: CarSpec, up: UpgradeLevels = NO_UPGRADES): number {
  const r = resolveSpec(c, up), m = r.weight + 75;
  const pw = r.power / (m / 1000);                         // hp per tonne
  const v = 45;
  const grip = r.grip * (1 + (0.5 * RHO * r.downforce * v * v) / (m * G));
  const top = Math.cbrt((r.power * 745.7 * 0.88) / (0.5 * RHO * r.drag)); // m/s
  const traction = c.drive === 'AWD' ? 1.03 : c.drive === 'FF' ? 0.975 : c.drive === 'FR' ? 0.995 : 1.01;
  const accel = Math.pow(pw, 0.52) * traction;
  const parts = up.suspension * 5 + up.brakes * 3 + up.gearbox * 3 + up.differential * 3;
  const score = accel * 13.2 + (grip - 0.8) * 330 + (top - 45) * 1.5 + parts;
  return Math.round(clamp(score, 100, 999));
}
