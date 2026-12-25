import type { BodySpec } from './types';
/** A maker's design identity: any car that does not override a cue inherits it. */
export interface Maker {
  id: string; name: string; country: string; region: string; since: number; motto: string; about: string;
  design: Pick<BodySpec, 'lights' | 'tail' | 'grille'> & { wheel: number };
  mark: 'chevron' | 'ring' | 'bar' | 'wing' | 'star' | 'cross' | 'wave' | 'drop' | 'peak' | 'kite';
}
export const MAKERS: Maker[] = [
  { id: 'auvrel', name: 'Auvrel', country: 'France', region: 'Europe', since: 1922, motto: 'Légèreté', about: 'Small, quick front-drivers from Lyon with a rally habit.', design: { lights: 'tri', tail: 'tri', grille: 'slot', wheel: 1 }, mark: 'chevron' },
  { id: 'shirogane', name: 'Shirogane', country: 'Japan', region: 'Asia', since: 1948, motto: 'Precision, then speed', about: 'From tiny city cars to turbocharged all-wheel-drive coupes.', design: { lights: 'square', tail: 'ring', grille: 'mouth', wheel: 2 }, mark: 'star' },
  { id: 'reinhalt', name: 'Reinhalt', country: 'Germany', region: 'Europe', since: 1916, motto: 'Form follows force', about: 'Straight-six sedans, and a rear-engined coupe that refuses to retire.', design: { lights: 'twin', tail: 'block', grille: 'split', wheel: 3 }, mark: 'bar' },
  { id: 'torvani', name: 'Torvani', country: 'Italy', region: 'Europe', since: 1951, motto: 'Sempre più forte', about: 'Mid-engined exotics built in a hangar outside Modena.', design: { lights: 'slim', tail: 'round', grille: 'egg', wheel: 0 }, mark: 'wing' },
  { id: 'wrenfield', name: 'Wrenfield', country: 'United Kingdom', region: 'Europe', since: 1934, motto: 'Add nothing', about: 'Featherweight roadsters and long-bonnet grand tourers, all named after birds.', design: { lights: 'round', tail: 'round', grille: 'shield', wheel: 4 }, mark: 'kite' },
  { id: 'stallard', name: 'Stallard', country: 'United States', region: 'Americas', since: 1909, motto: 'More of everything', about: 'Big-displacement muscle from the banks of the Ohio.', design: { lights: 'wrap', tail: 'bar', grille: 'wide', wheel: 0 }, mark: 'cross' },
  { id: 'norrvik', name: 'Norrvik', country: 'Sweden', region: 'Europe', since: 1927, motto: 'Built for February', about: 'Turbocharged bricks, and one very fast secret project.', design: { lights: 'square', tail: 'block', grille: 'bars', wheel: 1 }, mark: 'ring' },
  { id: 'barrimal', name: 'Barrimal', country: 'Australia', region: 'Oceania', since: 1948, motto: 'Long roads, loud cars', about: 'Rear-drive V8 family sedans that go racing every October.', design: { lights: 'wrap', tail: 'slim', grille: 'mouth', wheel: 0 }, mark: 'wave' },
  { id: 'zelenka', name: 'Zelenka', country: 'Czechia', region: 'Europe', since: 1905, motto: 'Clever, not costly', about: 'Rear-engined oddities, sensible hatchbacks and hill-climb specials.', design: { lights: 'round', tail: 'tri', grille: 'bars', wheel: 3 }, mark: 'drop' },
  { id: 'daon', name: 'Daon', country: 'South Korea', region: 'Asia', since: 1967, motto: 'Everything arrives', about: 'The newest name on the grid, and the quickest to go electric.', design: { lights: 'bar', tail: 'bar', grille: 'none', wheel: 2 }, mark: 'peak' },
];
export const makerById = (id: string) => MAKERS.find((m) => m.id === id)!;
