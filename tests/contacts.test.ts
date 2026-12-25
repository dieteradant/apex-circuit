import { expect, it } from 'vitest'; import { contactsIn, fieldRace } from '../scripts/contacts';

// Rivals used to lean on each other about 36 times in a two-lap race
it.each([[0, 'forward'], [13, 'reverse'], [6, 'wet']] as const)('a full field gives each other room: layout %i, %s', (k, _what) => {
  const r = contactsIn(fieldRace(k, 2).s);
  expect(r.finished).toBe(12); expect(r.touches).toBeLessThan(15); expect(r.hard).toBeLessThan(8); expect(r.passes).toBeGreaterThan(0);
});
