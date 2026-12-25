export type CarClass = 'City' | 'Hot Hatch' | 'Sports Sedan' | 'Coupe' | 'Roadster' | 'Muscle' | 'Classic' | 'Supercar' | 'GT Race' | 'Prototype' | 'Electric';
export type Drivetrain = 'FF' | 'FR' | 'MR' | 'RR' | 'AWD';
export type EngineType = 'i3' | 'i4' | 'i5' | 'i6' | 'f4' | 'f6' | 'v6' | 'v8x' | 'v8f' | 'v10' | 'v12' | 'rotary' | 'electric';
export type BodyType = 'city' | 'kei' | 'hatch' | 'sedan' | 'wagon' | 'coupe' | 'fastback' | 'roadster' | 'muscle' | 'classic' | 'supercar' | 'gt' | 'prototype' | 'monovolume';
export type Aspiration = 'NA' | 'Turbo' | 'Super' | 'Electric';

/** Visual proportions. Everything except `type` is optional: the body type supplies defaults. */
export interface BodySpec {
  type: BodyType;
  length: number; width: number; height: number; wheelbase: number;
  hood?: number; deck?: number; cabin?: [number, number, number, number]; // windscreen base, roof front, roof rear, rear glass base as 0..1 from nose
  round?: number; // 2 = soft, 6 = boxy
  flare?: number; // arch flare, metres
  lights?: 'round' | 'twin' | 'slim' | 'square' | 'wrap' | 'bar' | 'popup' | 'tri';
  tail?: 'round' | 'bar' | 'block' | 'slim' | 'tri' | 'ring';
  grille?: 'none' | 'wide' | 'slot' | 'split' | 'shield' | 'egg' | 'mouth' | 'bars';
  spoiler?: 'none' | 'lip' | 'duck' | 'wing' | 'roof' | 'gt';
  scoop?: boolean; stripe?: boolean; roofRack?: boolean;
  wheel?: number; // default wheel style index
  rim?: number; // tyre outer radius, metres
}
export interface CarSpec {
  id: string; name: string; maker: string; year: number; cls: CarClass; price: number;
  power: number;                     // hp at the crank
  torque: [number, number][];        // [rpm, Nm]
  redline: number;
  weight: number;                    // kg
  front: number;                     // front weight fraction
  drive: Drivetrain;
  frontShare?: number;               // AWD torque to the front axle
  gears: number[]; final: number;
  drag: number;                      // CdA, m²
  downforce: number;                 // ClA, m²
  grip: number;                      // peak tyre friction, dry asphalt
  engine: EngineType; aspiration: Aspiration;
  body: BodySpec;
  colors: string[];                  // factory paints
}
export type UpgradeId = 'engine' | 'turbo' | 'exhaust' | 'weight' | 'brakes' | 'suspension' | 'gearbox' | 'differential' | 'tyres' | 'aero';
export type UpgradeLevels = Record<UpgradeId, number>;
/** All values are relative to the car's baseline so a neutral setup is all zeros / ones. */
export interface Setup {
  rideF: number; rideR: number;       // mm offset, -40..+30
  springF: number; springR: number;   // multiplier
  damperF: number; damperR: number;   // multiplier
  arbF: number; arbR: number;         // multiplier
  camberF: number; camberR: number;   // degrees, negative
  bias: number;                       // front brake fraction
  final: number;                      // final-drive multiplier
  gearSpread: number;                 // -1 close .. +1 wide
  diffAccel: number; diffDecel: number; // locking fraction 0..1
  wingF: number; wingR: number;       // multiplier
}
export type Weather = 'dry' | 'wet';
export type TimeOfDay = 'dawn' | 'noon' | 'sunset' | 'night';
