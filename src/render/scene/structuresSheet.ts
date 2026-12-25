import * as THREE from 'three';
import { Rng } from '../../core/math';
import { keep } from '../texgen';
import { citySigns, FLAT, UP } from './citySigns';
import type { Print } from './structuresKit';
import { at as place, column, disc, FACES, type G, HIGH, poly, print, ring, type, WIDE } from './structuresPress';
import { circuitPrints } from './structuresPrints';

/**
 * Everything printed or painted on the circuit and in the city, on one 2048 x 4096 sheet: adverts, boards, screens, shutters, signs.
 * One sheet means one material, so a board costs no draw call of its own. The lower half holds large city signs (citySigns) and circuit prints (structuresPrints).
 */
/** Adverts, 8 wide by 1 high. */
export const AD = (i: number): Print => print((i & 1) * 1024, (i >> 1) * 128, 1024, 128); export const ADS_N = 16;
export const BANNER = print(0, 1024, 2048, 128);
/** Square signs: 0 to 2 = 150, 100, 50 m; 3, 4 arrows; 5 pit limit; 6 stripes; 7 marshal post; 8 exit; 9 pit entry; 10 flag; 11 to 14 numbers. */
export const SIGN = (i: number): Print => print(i * 128, 1152, 128, 128);
export const TEAM = (i: number): Print => print((i % 4) * 512, 1280 + (i >> 2) * 64, 512, 64); export const TEAMS_N = 8;
export const SCREEN = (i: number): Print => print(i * 512, 1408, 512, 256, 3);
export const SHUTTER = print(1024, 1408, 256, 256), LIVERY = print(1280, 1408, 512, 256);
/** City signs: upright 1 x 4 and level 16 x 3. */
export const VSIGN = (i: number): Print => (i < 10 ? print(i * 96, 1664, 96, 384) : print((i - 10) * 96, 2816, 96, 384)); export const VSIGN_N = 24;
export const HSIGN = (i: number): Print => print(1024 + (i & 1) * 512, (i < 8 ? 1664 : 2240) + (i >> 1) * 96, 512, 96); export const HSIGN_N = 12;

const back = (g: G, c: string) => { g.fillStyle = c; g.fillRect(0, 0, 1024, 128); };

/** Trackside advertising for companies that do not exist. Each draws into 1024 x 128. */
const ADS: ((g: G) => void)[] = [
  (g) => { back(g, '#b4121a'); poly(g, [0, 0, 250, 0, 190, 128, 0, 128], '#8c0c13'); disc(g, 104, 64, 40, '#fff'); poly(g, [104, 28, 126, 72, 104, 96, 82, 72], '#b4121a'); disc(g, 104, 76, 21, '#b4121a'); g.fillStyle = '#fff'; type(g, 'HALDEN', 500, 64, 92, { w: 900, stretch: 'expanded', gap: 2, max: 520 }); type(g, 'OIL', 862, 64, 92, { w: 300, stretch: 'expanded', max: 170 }); },
  (g) => { back(g, '#e6e6e1'); g.fillStyle = '#17377f'; type(g, 'Quillfoil', 560, 60, 100, { w: 700, it: true }); poly(g, [150, 98, 250, 20, 262, 44, 196, 98], '#17377f'); poly(g, [120, 98, 222, 18, 238, 20, 142, 98], '#d8451b'); g.fillStyle = '#17377f'; type(g, 'aero composites', 905, 90, 24, { w: 500 }); },
  (g) => { back(g, '#101214'); g.fillStyle = '#eab308'; g.fillRect(0, 0, 1024, 10); g.fillRect(0, 118, 1024, 10); ring(g, 96, 64, 33, 15, '#eab308'); ring(g, 96, 64, 15, 3, '#eab308'); type(g, 'NORDLYS', 420, 65, 86, { w: 900, stretch: 'expanded', it: true, max: 440 }); g.fillStyle = '#f2f2ee'; type(g, 'TYRES', 824, 65, 86, { w: 300, stretch: 'expanded', max: 320 }); },
  (g) => { back(g, '#123f38'); g.fillStyle = '#ece6d4'; type(g, 'PONTICELLO', 540, 56, 74, { w: 500, gap: 16 }); type(g, 'CAFFÈ  ·  DAL 1931', 540, 105, 21, { w: 600, gap: 7 }); ring(g, 98, 70, 30, 7, '#ece6d4', 0, Math.PI); g.fillRect(64, 62, 68, 7); ring(g, 134, 78, 11, 5, '#ece6d4', -1.6, 1.8); },
  (g) => { back(g, '#f0f0ed'); poly(g, [0, 0, 210, 0, 120, 128, 0, 128], '#c0142a'); poly(g, [230, 0, 262, 0, 172, 128, 140, 128], '#c0142a'); g.fillStyle = '#c0142a'; type(g, 'kitsune', 510, 58, 104, { w: 800, stretch: 'semi-condensed', max: 360 }); g.fillStyle = '#23272d'; type(g, 'AIR', 780, 64, 74, { w: 300, stretch: 'expanded', gap: 8, max: 150 }); poly(g, [36, 88, 84, 26, 98, 54, 148, 40, 104, 76, 88, 100], '#fff'); },
  (g) => { back(g, '#1b1f24'); g.fillStyle = '#d3b77a'; type(g, 'OBERON', 540, 56, 82, { w: 300, stretch: 'expanded', gap: 22 }); type(g, 'GENÈVE  CHRONOMÈTRES', 540, 106, 19, { w: 500, gap: 9 }); ring(g, 118, 64, 42, 4, '#d3b77a'); g.lineWidth = 5; g.beginPath(); g.moveTo(118, 34); g.lineTo(118, 64); g.lineTo(140, 78); g.stroke(); },
  (g) => { back(g, '#1a4aa0'); for (let i = 0; i < 5; i++) poly(g, [60 + i * 26, 100, 100 + i * 26, 28, 114 + i * 26, 28, 74 + i * 26, 100], i % 2 ? '#7fb2ee' : '#fff'); g.fillStyle = '#fff'; type(g, 'MERIDIEM', 600, 64, 88, { w: 800, stretch: 'expanded', max: 560 }); type(g, 'BANK', 940, 92, 28, { w: 600, gap: 4 }); },
  (g) => { back(g, '#e8b20c'); for (let i = 0; i < 8; i++) poly(g, [i * 34 - 20, 128, i * 34 + 44, 0, i * 34 + 61, 0, i * 34 - 3, 128], '#16181a'); g.fillStyle = '#e8b20c'; g.fillRect(262, 0, 762, 128); g.fillStyle = '#16181a'; type(g, 'BRACKWATER', 610, 50, 82, { w: 900, stretch: 'condensed', gap: 3 }); type(g, 'PROFESSIONAL TOOLS', 610, 104, 25, { w: 700, gap: 11 }); },
  (g) => { const q = g.createLinearGradient(0, 0, 1024, 0); q.addColorStop(0, '#e4460f'); q.addColorStop(1, '#a50f3c'); g.fillStyle = q; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#fff'; type(g, 'VOLTARRA', 470, 64, 98, { w: 900, it: true, stretch: 'semi-expanded', max: 490 }); type(g, 'ENERGY', 846, 66, 46, { w: 400, stretch: 'expanded', it: true, max: 210 }); poly(g, [110, 8, 58, 74, 92, 74, 70, 122, 134, 50, 98, 50], '#fff'); },
  (g) => { back(g, '#e9e9e6'); g.fillStyle = '#0f7a4a'; g.fillRect(0, 0, 176, 128); ring(g, 88, 64, 30, 11, '#fff', 0.5, 5.6); poly(g, [88, 58, 128, 58, 128, 70, 88, 70], '#fff'); g.fillStyle = '#0f7a4a'; type(g, 'Greenlund', 500, 60, 94, { w: 750, max: 460 }); g.fillStyle = '#555c5a'; type(g, 'Försäkring', 862, 72, 42, { w: 400, max: 230 }); },
  (g) => { back(g, '#0b0c0f'); g.fillStyle = '#fff'; type(g, 'STRAAL', 430, 64, 104, { w: 900, stretch: 'expanded', gap: 10, max: 540 }); g.fillStyle = '#e0261c'; g.fillRect(724, 30, 236, 68); g.fillStyle = '#fff'; type(g, 'BRAKES', 842, 64, 48, { w: 700, stretch: 'semi-expanded', max: 196 }); },
  (g) => { back(g, '#dfe7ec'); g.fillStyle = '#0d2f57'; type(g, 'aldermoor', 470, 58, 92, { w: 600, stretch: 'semi-expanded', max: 470 }); disc(g, 96, 64, 38, '#0d2f57'); disc(g, 110, 54, 34, '#38a3c9'); disc(g, 122, 46, 26, '#dfe7ec'); g.fillStyle = '#38a3c9'; type(g, 'telecom', 850, 66, 54, { w: 400, max: 240 }); },
  (g) => { back(g, '#5b1230'); g.fillStyle = '#f3dfc2'; type(g, 'Maison Perrault', 540, 54, 80, { w: 400, it: true }); type(g, 'CHAMPAGNE — REIMS', 540, 106, 21, { w: 600, gap: 10 }); poly(g, [94, 22, 106, 22, 108, 52, 118, 70, 118, 108, 82, 108, 82, 70, 92, 52], '#f3dfc2'); },
  (g) => { back(g, '#f4f4f1'); g.fillStyle = '#111'; g.fillRect(0, 0, 1024, 7); g.fillRect(0, 121, 1024, 7); type(g, 'SHIRANE', 360, 64, 100, { w: 900, stretch: 'expanded', max: 460 }); g.fillStyle = '#cf1f1f'; type(g, 'SUSPENSION', 770, 64, 54, { w: 700, it: true, max: 300 }); disc(g, 82, 64, 34, '#cf1f1f'); g.fillStyle = '#f4f4f1'; for (let i = 0; i < 4; i++) g.fillRect(54, 40 + i * 14, 56, 5); },
  (g) => { back(g, '#17324f'); poly(g, [0, 128, 120, 26, 170, 78, 214, 44, 300, 128], '#dfe8ee'); poly(g, [120, 26, 98, 46, 118, 58, 134, 50, 146, 54], '#8fb4cc'); g.fillStyle = '#fff'; type(g, 'STEINBRUNN', 590, 56, 84, { w: 800 }); g.fillStyle = '#9fc4da'; type(g, 'NATÜRLICHES MINERALWASSER', 590, 106, 22, { w: 600, gap: 6 }); },
  (g) => { back(g, '#e06a10'); g.fillStyle = '#1a1512'; g.fillRect(0, 88, 1024, 40); g.fillStyle = '#fff'; type(g, 'Fennick & Sons', 480, 44, 74, { w: 800, stretch: 'semi-condensed' }); g.fillStyle = '#f3c08d'; type(g, 'HAULAGE   ·   STORAGE   ·   EUROPE-WIDE', 480, 108, 26, { w: 600, gap: 4 }); poly(g, [842, 20, 930, 20, 980, 54, 930, 80, 842, 80, 890, 54], '#fff'); },
];
const TEAMS: [string, string, string][] = [['ARCLIGHT RACING', '#12315f', '#ffffff'], ['SCUDERIA VENTRESCA', '#9b1116', '#f4e9d0'], ['TEAM NORRLAND', '#e9e9e4', '#0c4d70'], ['HOLT MOTORSPORT', '#174a35', '#e9d27a'], ['KUROSAWA WORKS', '#16181b', '#e0391d'], ['ECURIE BASTIDE', '#2f63b8', '#ffffff'], ['VANTONGEREN', '#d9660b', '#15171a'], ['BLACKMERE GT', '#23262b', '#c9cfd4']];
const NAMES = ['ARC', 'VEN', 'NOR', 'HOL', 'KUR', 'BAS', 'VAN', 'BLA', 'OST', 'REI'];
const V: [string, string, string][] = [['ラーメン', '#c51212', '#fff'], ['カラオケ', '#3a1a86', '#ffe34d'], ['ホテル', '#0d2b52', '#cfe6ff'], ['居酒屋', '#f3efe2', '#b01515'], ['BAR KOI', '#0c0c10', '#ff4f8f'], ['薬', '#0c7a45', '#fff'], ['すし', '#10356e', '#fff'], ['喫茶', '#3a2012', '#ffcf8a'], ['ゲーム', '#0d0d18', '#39e0ff'], ['歯科', '#e8eef2', '#1b6fb0']];
const HS: [string, string, string][] = [['MIZUKI MART 24', '#0f7f55', '#fff'], ['ひかり電機', '#d01818', '#fff'], ['Café Lune', '#23160f', '#ffd9a0'], ['HOSHINO BAY HOTEL', '#101820', '#d9e6f2'], ['PACHI·PARLOR ACE', '#22104a', '#ff5ad0'], ['Yamabuki Bank', '#e9e6da', '#1c4c33'], ['TSUBAME AUDIO', '#0a0c12', '#5fe1ff'], ['うみねこ書店', '#f1c22e', '#2a1c08']];
/** The light a sign throws: its face if that is bright, otherwise its writing. */
const shine = ([, a, b]: [string, string, string]) => (parseInt(a.slice(1, 3), 16) + parseInt(a.slice(3, 5), 16) + parseInt(a.slice(5, 7), 16) > 270 ? a : b); export const VSHINE = [...V, ...UP].map(shine), HSHINE = [...HS, ...FLAT].map(shine);

/** The whole sheet, in small steps so that it can be drawn between frames. */
function* draw(g: G) {
  const at = (x: number, y: number, w: number, h: number, f: () => void) => place(g, x, y, w, h, f);
  g.fillStyle = '#fff'; g.fillRect(0, 0, WIDE, HIGH);
  for (const [i, f] of ADS.entries()) { at((i & 1) * 1024, (i >> 1) * 128, 1024, 128, () => f(g)); yield; }
  // Square signs
  const sq = (i: number, f: () => void) => at(i * 128, 1152, 128, 128, f), full = (c: string) => { g.fillStyle = c; g.fillRect(0, 0, 128, 128); };
  ['150', '100', '50'].forEach((s, i) => sq(i, () => { full('#ecece7'); g.fillStyle = '#c1121b'; for (let k = 0; k < 3 - i; k++) poly(g, [0, 128 - k * 15, 0, 118 - k * 15, 128, 100 - k * 15, 128, 110 - k * 15], '#c1121b'); g.fillStyle = '#111'; type(g, s, 64, 46, 64, { w: 900, stretch: 'condensed' }); }));
  for (const i of [3, 4]) sq(i, () => { full('#ecece7'); const m = (x: number) => (i === 3 ? x : 128 - x); for (let k = 0; k < 2; k++) poly(g, [m(20 + k * 48), 64, m(62 + k * 48), 10, m(86 + k * 48), 10, m(44 + k * 48), 64, m(86 + k * 48), 118, m(62 + k * 48), 118], '#c1121b'); });
  sq(5, () => { full('#e6e6e2'); disc(g, 64, 64, 56, '#c1121b'); disc(g, 64, 64, 43, '#f2f2ee'); g.fillStyle = '#111'; type(g, '80', 64, 64, 54, { w: 800 }); });
  sq(6, () => { full('#e9e9e4'); for (let k = -1; k < 5; k++) poly(g, [k * 43, 128, k * 43 + 43, 0, k * 43 + 64, 0, k * 43 + 21, 128], '#d2540c'); });
  sq(7, () => { full('#d2540c'); g.fillStyle = '#fff'; type(g, 'POST', 64, 34, 34, { w: 800 }); type(g, 'M', 64, 84, 66, { w: 900 }); });
  sq(8, () => { full('#0f7a4a'); g.fillStyle = '#fff'; type(g, 'PIT EXIT', 64, 64, 30, { w: 800 }); }); sq(9, () => { full('#17377f'); g.fillStyle = '#fff'; type(g, 'PIT', 64, 40, 44, { w: 900 }); poly(g, [64, 118, 30, 82, 98, 82], '#fff'); });
  sq(10, () => { for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { g.fillStyle = (a + b) % 2 ? '#f0f0ee' : '#141618'; g.fillRect(a * 16, b * 16, 16, 16); } });
  for (let i = 11; i < 15; i++) sq(i, () => { full('#16181b'); g.fillStyle = '#f0f0ec'; type(g, String(i - 10), 64, 64, 96, { w: 900 }); });
  yield; TEAMS.forEach(([s, a, b], i) => at((i % 4) * 512, 1280 + (i >> 2) * 64, 512, 64, () => { g.fillStyle = a; g.fillRect(0, 0, 512, 64); g.fillStyle = b; g.fillRect(0, 56, 512, 3); g.fillRect(16, 12, 6, 34); type(g, s, 34, 30, 34, { w: 800, stretch: 'semi-expanded', align: 'left', max: 460 }); }));
  yield;
  // Timing screen, and a live picture of the lap
  at(0, 1408, 512, 256, () => { g.fillStyle = '#0a1020'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#d8232a'; g.fillRect(0, 0, 512, 30); g.fillStyle = '#fff'; type(g, 'CLASSIFICATION', 14, 15, 20, { w: 800, align: 'left' }); type(g, 'LIVE', 496, 15, 18, { w: 700, align: 'right' }); const r = new Rng(4); let gap = 0; NAMES.forEach((s, i) => { const y = 44 + i * 21; g.fillStyle = i % 2 ? '#111a30' : '#0d1528'; g.fillRect(0, y - 10, 512, 21); g.fillStyle = '#fff'; type(g, String(i + 1), 26, y, 17, { w: 800 }); g.fillStyle = TEAMS[i % 8][1]; g.fillRect(46, y - 7, 6, 14); g.fillStyle = '#e8edf5'; type(g, s, 62, y, 17, { w: 700, align: 'left' }); gap += r.range(0.2, 3); g.fillStyle = i ? '#a9b6cf' : '#ffd23c'; type(g, i ? `+${gap.toFixed(3)}` : 'LEADER', 330, y, 16, { w: 500, align: 'right' }); g.fillStyle = r.next() < 0.3 ? '#4bd37b' : '#a9b6cf'; type(g, `1:${r.range(31, 36).toFixed(3)}`, 490, y, 16, { w: 500, align: 'right' }); }); });
  yield; at(512, 1408, 512, 256, () => { const q = g.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, '#6f9fd0'); q.addColorStop(0.4, '#cfe0ea'); q.addColorStop(0.41, '#4b7234'); q.addColorStop(1, '#365a26'); g.fillStyle = q; g.fillRect(0, 0, 512, 256); poly(g, [150, 256, 240, 104, 262, 104, 470, 256], '#55585c'); poly(g, [140, 256, 238, 104, 241, 104, 152, 256], '#e8e8e4'); for (const [x, y, s, c] of [[300, 188, 1.5, '#c41a1f'], [262, 142, 0.75, '#e0b41c'], [251, 118, 0.35, '#dfe3e6']] as const) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x - 40 * s, y + 12 * s, 84 * s, 9 * s); g.fillStyle = c; g.beginPath(); g.roundRect(x - 36 * s, y - 14 * s, 72 * s, 27 * s, 6 * s); g.fill(); poly(g, [x - 26 * s, y - 13 * s, x - 18 * s, y - 28 * s, x + 18 * s, y - 28 * s, x + 26 * s, y - 13 * s], '#15181c'); g.fillStyle = '#ff5038'; g.fillRect(x - 32 * s, y - 6 * s, 13 * s, 5 * s); g.fillRect(x + 19 * s, y - 6 * s, 13 * s, 5 * s); } g.fillStyle = 'rgba(8,12,20,.8)'; g.fillRect(18, 206, 150, 32); g.fillStyle = '#fff'; type(g, '1  ARCLIGHT', 28, 222, 20, { w: 700, align: 'left' }); });
  at(1024, 1408, 256, 256, () => { for (let i = 0; i < 24; i++) { const y = i * (256 / 24), q = g.createLinearGradient(0, y, 0, y + 10.7); q.addColorStop(0, '#8d9296'); q.addColorStop(0.35, '#e2e4e5'); q.addColorStop(0.8, '#c4c8ca'); q.addColorStop(1, '#5d6266'); g.fillStyle = q; g.fillRect(0, y, 256, 11); } });
  at(1280, 1408, 512, 256, () => { g.fillStyle = '#f1f1ee'; g.fillRect(0, 0, 512, 256); poly(g, [0, 256, 0, 150, 300, 40, 512, 20, 512, 90, 320, 110, 120, 256], '#d9d9d4'); g.fillStyle = '#d5d5d0'; for (let i = 1; i < 8; i++) g.fillRect(i * 64, 0, 1.5, 256); });
  yield; V.forEach(([s, a, b], i) => at(i * 96, 1664, 96, 384, () => { g.fillStyle = a; g.fillRect(0, 0, 96, 384); g.strokeStyle = b; g.lineWidth = 4; g.strokeRect(6, 6, 84, 372); g.fillStyle = b; column(g, s, 48, 17, 350, 74); }));
  yield; HS.forEach(([s, a, b], i) => at(1024 + (i & 1) * 512, 1664 + (i >> 1) * 96, 512, 96, () => { g.fillStyle = a; g.fillRect(0, 0, 512, 96); g.fillStyle = b; type(g, s, 256, 48, 54, { w: 800, max: 470, stretch: i === 3 ? 'expanded' : 'normal' }); g.fillRect(0, 88, 512, 3); }));
  yield; yield* citySigns(g); yield* circuitPrints(g);
}
let banner = '';
const paint = (g: G) => { g.fillStyle = '#14171b'; g.fillRect(0, 1024, WIDE, 128); g.fillStyle = '#c1121b'; g.fillRect(0, 1140, WIDE, 12); g.save(); g.translate(0, 1024); for (let i = 0; i < 24; i++) { g.fillStyle = (i + (i >> 1)) % 2 ? '#f0f0ec' : '#14171b'; g.fillRect((i >> 1) * 20, (i % 2) * 20 + 40, 20, 20); g.fillRect(WIDE - 20 - (i >> 1) * 20, (i % 2) * 20 + 40, 20, 20); } g.fillStyle = '#f2f2ee'; type(g, banner, WIDE / 2, 58, 84, { w: 800, stretch: 'expanded', gap: 8, max: 1500 }); g.restore(); };

let begun: { t: THREE.CanvasTexture; rest: Generator } | null = null;
const begin = () => { const c = document.createElement('canvas'); c.width = WIDE; c.height = HIGH; const g = c.getContext('2d')!, t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { t, rest: draw(g) }; };
/** Draw a little more of the sheet; false once there is nothing left to do before a race asks for it. */
export const sheetAhead = (): boolean => !(begun ??= begin()).rest.next().done;
export const sheet = () => keep('st-sheet', () => {
  const { t, rest } = (begun ??= begin()), g = (t.image as HTMLCanvasElement).getContext('2d')!; for (const _ of rest); paint(g);
  // The typeface may still be on its way: print again once it has arrived
  const all = () => { for (const _ of draw(g)); paint(g); t.needsUpdate = true; };
  if (document.fonts && !document.fonts.check(FACES[0])) void Promise.all(FACES.map((f) => document.fonts.load(f, 'AÈ'))).then(all, () => {});
  return t;
});
/** Put this circuit's name on the start gantry. */
export function setBanner(name: string) { const s = name.toUpperCase(); if (s === banner) return; banner = s; const t = sheet(), g = (t.image as HTMLCanvasElement).getContext('2d')!; paint(g); t.needsUpdate = true; }
