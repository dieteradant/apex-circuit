import type { TrackDef } from '../track/track';

type P = [number, number, number, number?, number?];
/** Right-angle street corners: straight lines joined by arcs. corners: x, z, height, radius */
function streets(corners: [number, number, number, number][]): P[] {
  const out: P[] = [], n = corners.length;
  corners.forEach(([x, z, y, r], i) => {
    const a = corners[(i + n - 1) % n], b = corners[(i + 1) % n], la = Math.hypot(a[0] - x, a[1] - z), lb = Math.hypot(b[0] - x, b[1] - z), ax = (a[0] - x) / la, az = (a[1] - z) / la, bx = (b[0] - x) / lb, bz = (b[1] - z) / lb;
    const ang = Math.acos(ax * bx + az * bz) / 2, t = r / Math.tan(ang), mx = ax + bx, mz = az + bz, ml = Math.hypot(mx, mz) || 1, c = r / Math.sin(ang);
    out.push([x + ax * t, z + az * t, y], [x + (mx / ml) * (c - r), z + (mz / ml) * (c - r), y], [x + bx * t, z + bz * t, y]);
    const gap = lb - t - b[3] / Math.tan(Math.PI / 4); if (gap > 90) for (let k = 1, m = Math.floor(gap / 60); k <= m; k++) { const f = t + (gap * k) / (m + 1); out.push([x + bx * f, z + bz * f, y + ((b[2] - y) * f) / lb]); }
  });
  return out;
}
/** Rotate a loop so it starts at the point nearest x, z. */
function from(x: number, z: number, p: P[]): P[] { let b = 0; p.forEach((q, i) => { if (Math.hypot(q[0] - x, q[1] - z) < Math.hypot(p[b][0] - x, p[b][1] - z)) b = i; }); return [...p.slice(b), ...p.slice(0, b)]; }
const scale = (k: number, p: P[]): P[] => p.map(([x, z, ...r]) => [x * k, z * k, ...r] as P);
/** Points run in the default driving direction; the start line is at the first point, and needs about 200 m of straight before it. */
export const TRACKS: TrackDef[] = [
  {
    id: 'alder-park', name: 'Alder Park', place: 'Kent, England', kind: 'Beginner circuit', scenery: 'park', time: 'noon', laps: 3,
    blurb: 'Short, wide and forgiving. One hairpin, one fast sweep, and room to learn from both.',
    width: 13, runoff: 14, pitSide: 1, autoBank: 3,
    points: [[0, 110, 0], [0, 240, 1], [18, 345, 3], [95, 400, 5], [175, 365, 6], [215, 290, 5], [290, 245, 3], [370, 270, 2], [440, 235, 2], [445, 150, 3], [385, 105, 5], [290, 110, 7], [215, 85, 7], [195, 10, 5], [235, -80, 3], [215, -170, 1], [130, -215, 0], [40, -190, 0], [0, -110, 0], [0, 0, 0]],
  },
  {
    id: 'redstone', name: 'Redstone Speedway', place: 'Nevada, USA', kind: 'Speedway', scenery: 'speedway', time: 'sunset', laps: 4,
    blurb: 'Nearly three kilometres of banked oval. Flat out for most cars, if you hold your nerve and the slipstream.',
    width: 19, runoff: 7, runoffKind: 'asphalt', pitSide: 1, autoBank: 2,
    points: [[-34, 0, 0], [-30, 130, 0], [-12, 260, 0, 19, 4], [6, 380, 0, 19, 10], [42, 490, 0, 19, 15], [118, 575, 0, 19, 16], [225, 608, 0, 19, 16], [332, 575, 0, 19, 16], [408, 490, 0, 19, 15], [440, 380, 0, 19, 10], [446, 240, 0, 19, 3], [446, 80, 0], [446, -80, 0], [446, -240, 0, 19, 3], [436, -370, 0, 19, 10], [396, -465, 0, 19, 14], [320, -528, 0, 19, 15], [225, -550, 0, 19, 15], [130, -528, 0, 19, 15], [52, -465, 0, 19, 14], [8, -370, 0, 19, 10], [-12, -255, 0, 19, 4], [-30, -130, 0]],
  },
  {
    id: 'tessenhof', name: 'Tessenhof Ring', place: 'Thuringia, Germany', kind: 'Technical circuit', scenery: 'technical', time: 'noon', laps: 3,
    blurb: 'Corner after corner and no rest. Rewards patience on entry and a car that puts its power down.',
    width: 11.5, runoff: 13, pitSide: 1, autoBank: 2.5,
    points: [[0, 40, 0], [0, 180, 2], [2, 300, 5], [40, 385, 8], [125, 395, 10], [172, 330, 10], [185, 245, 8], [250, 200, 6], [322, 240, 7], [338, 325, 10], [356, 415, 13], [430, 455, 15], [505, 410, 15], [512, 320, 12], [455, 255, 9], [450, 175, 7], [505, 105, 6], [490, 20, 6], [405, -12, 8], [320, 35, 10], [235, 78, 10], [165, 35, 8], [175, -50, 5], [255, -90, 4], [350, -105, 5], [420, -160, 6], [405, -245, 5], [320, -275, 4], [240, -225, 4], [165, -215, 3], [120, -285, 1], [50, -315, 0], [5, -255, 0], [0, -160, 0], [0, -60, 0]],
  },
  {
    id: 'col-de-verane', name: 'Col de Vérane', place: 'Savoie, France', kind: 'Mountain road', scenery: 'alpine', time: 'dawn', laps: 2, cliff: true,
    blurb: 'A closed pass road that climbs 118 metres through stacked hairpins, then falls all the way back down.',
    width: 10, runoff: 3.2, pitSide: 1, autoBank: 4,
    points: [[0, 0, 0], [0, 150, 3], [0, 290, 9], [40, 385, 17], [130, 410, 25], [240, 372, 34], [350, 362, 43], [425, 415, 50], [402, 502, 56], [300, 522, 64], [180, 512, 73], [60, 532, 82], [-22, 590, 88], [-2, 678, 93], [90, 702, 99], [210, 664, 107], [330, 652, 114], [450, 668, 118], [545, 618, 118], [570, 510, 113], [548, 400, 105], [582, 290, 97], [548, 192, 88], [450, 172, 79], [350, 208, 70], [262, 168, 62], [280, 75, 54], [370, 20, 46], [385, -75, 37], [300, -132, 29], [195, -110, 21], [125, -170, 14], [85, -262, 8], [15, -275, 3], [-3, -190, 0], [0, -90, -1]],
  },
  {
    id: 'costa-serrada', name: 'Costa Serrada', place: 'Alentejo, Portugal', kind: 'Coastal road', scenery: 'coast', time: 'sunset', laps: 2,
    blurb: 'Fast sweepers above the Atlantic. The wall is close and the sea is on the other side of it.',
    width: 11, runoff: 4.5, pitSide: -1, autoBank: 3.5,
    points: [[0, 0, 6], [0, 150, 6], [8, 290, 8], [65, 385, 12], [175, 420, 18], [270, 475, 24], [345, 572, 28], [440, 625, 26], [540, 590, 20], [585, 490, 14], [555, 385, 10], [598, 285, 8], [645, 175, 9], [605, 72, 14], [622, -40, 18], [676, -145, 15], [655, -260, 10], [562, -322, 7], [462, -290, 6], [385, -340, 8], [350, -440, 12], [250, -482, 16], [150, -442, 16], [115, -340, 12], [42, -292, 8], [5, -205, 6], [0, -100, 6]],
  },
  {
    id: 'hoshino-bay', name: 'Hoshino Bay', place: 'Kanagawa, Japan', kind: 'Night city', scenery: 'city', time: 'night', laps: 3,
    blurb: 'Right angles, concrete and streetlight. Brake in a straight line and let the walls be someone else’s problem.',
    width: 13, runoff: 2.6, runoffKind: 'asphalt', pitSide: 1, autoBank: 1, smoothing: 24,
    points: from(0, 0, streets([[0, 420, 2, 38], [190, 420, 4, 34], [190, 570, 6, 32], [440, 570, 8, 44], [440, 310, 8, 34], [590, 310, 6, 32], [590, 20, 4, 40], [330, 20, 3, 34], [330, -150, 3, 32], [620, -150, 3, 36], [620, -350, 2, 38], [180, -350, 1, 34], [180, -230, 1, 32], [0, -230, 1, 34]])),
  },
  {
    id: 'jarnskog', name: 'Järnskog', place: 'Värmland, Sweden', kind: 'Forest circuit', scenery: 'forest', time: 'dawn', laps: 2,
    blurb: 'Blind crests between the pines. The road goes where the ground goes, and the ground does not flatten out for anyone.',
    width: 11, runoff: 6, pitSide: -1, autoBank: 4,
    points: [[0, 0, 10], [0, 160, 12], [-18, 300, 18], [22, 425, 26], [125, 485, 30], [225, 440, 24], [262, 330, 16], [338, 248, 12], [440, 262, 16], [495, 350, 24], [490, 455, 32], [550, 548, 38], [660, 560, 34], [738, 475, 24], [730, 355, 14], [660, 268, 8], [632, 165, 6], [692, 70, 10], [716, -40, 16], [650, -132, 22], [538, -138, 24], [440, -72, 20], [345, -22, 14], [248, -65, 10], [225, -172, 12], [290, -268, 18], [282, -380, 22], [185, -436, 20], [80, -405, 14], [15, -310, 10], [0, -190, 9], [0, -90, 9]],
  },
  {
    id: 'lorval', name: 'Circuit de Lorval', place: 'Loire, France', kind: 'Endurance circuit', scenery: 'endurance', time: 'dawn', laps: 2,
    blurb: 'Eight kilometres of public road and permanent circuit. Two long straights and a chicane that has ended many afternoons.',
    width: 13, runoff: 12, pitSide: 1, autoBank: 3,
    points: scale(1.25, [[0, 0, 20], [0, 200, 20], [0, 400, 21], [42, 520, 23], [36, 640, 26], [86, 752, 30], [200, 815, 34], [360, 800, 34], [520, 836, 30], [760, 895, 24], [1060, 938, 18], [1360, 962, 14], [1550, 955, 12], [1662, 895, 12], [1652, 785, 13], [1570, 705, 15], [1575, 600, 17], [1670, 510, 19], [1780, 430, 20], [1815, 300, 18], [1775, 60, 14], [1715, -240, 10], [1660, -520, 8], [1602, -700, 8], [1492, -775, 10], [1378, -722, 13], [1335, -605, 16], [1232, -548, 18], [1110, -592, 17], [980, -562, 15], [860, -474, 15], [705, -432, 17], [565, -500, 20], [500, -640, 22], [380, -712, 23], [242, -672, 22], [178, -560, 21], [90, -495, 20], [15, -410, 20], [0, -270, 20], [0, -130, 20]]),
  },
];
export const trackById = (id: string) => TRACKS.find((t) => t.id === id)!;
