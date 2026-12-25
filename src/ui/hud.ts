import { clamp, fmtGap, fmtTime, lerp } from '../core/math';
import type { Entrant, Session } from '../race/session';
import type { Track } from '../track/track';
import { canvas, h, setText, show } from './dom';

export interface HudOptions { mph: boolean; targets?: [number, number, number]; stop?: [number, number] }
/** One driver's instruments. Only changed values touch the DOM. */
export class Hud {
  readonly root: HTMLElement; private pos = h('span.big'); private of = h('span.of'); private lap = h('div.lap'); private near = h('div.near'); private rows: { row: HTMLElement; p: HTMLElement; n: HTMLElement; g: HTMLElement }[] = [];
  private cur = h('div.cur'); private last = h('span'); private best = h('span'); private split = h('div.split'); private msg = h('div.msg'); private sub = h('div.sub'); private lights = h('div.lights', { hidden: true }, [0, 1, 2].map(() => h('i')));
  private dial: CanvasRenderingContext2D; private map: CanvasRenderingContext2D; private mapImg: HTMLCanvasElement; private mx = 0; private mz = 0; private ms = 1; private msgT = 0; private subT = 0; private nearT = 0; private lastWarn = ''; private warn = h('div.warn', { hidden: true }); private tgt = h('div.targets'); private rpm = 0; private speed = h('span.spd'); private gear = h('span.gear'); private readonly posBox: HTMLElement;
  constructor(readonly s: Session, readonly e: Entrant, track: Track, readonly o: HudOptions) {
    const [dc, dg] = canvas(250, 250), [mc, mg] = canvas(190, 190), [img, ig] = canvas(190, 190); this.dial = dg; this.map = mg; this.mapImg = img;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < track.n; i++) { x0 = Math.min(x0, track.x[i]); x1 = Math.max(x1, track.x[i]); z0 = Math.min(z0, track.z[i]); z1 = Math.max(z1, track.z[i]); }
    this.ms = 166 / Math.max(x1 - x0, z1 - z0); this.mx = (x0 + x1) / 2; this.mz = (z0 + z1) / 2;
    ig.beginPath(); for (let i = 0; i < track.n; i += 2) ig.lineTo(...this.mp(track.x[i], track.z[i])); ig.closePath(); ig.lineJoin = 'round'; ig.lineWidth = 6.5; ig.strokeStyle = 'rgba(12,14,16,.55)'; ig.stroke(); ig.lineWidth = 3; ig.strokeStyle = 'rgba(255,255,255,.92)'; ig.stroke();
    const i0 = 0, [sx, sy] = this.mp(track.x[i0], track.z[i0]); ig.save(); ig.translate(sx, sy); ig.rotate(Math.atan2(-track.lz[i0], -track.lx[i0])); ig.fillStyle = '#e4462b'; ig.fillRect(-5.5, -1.3, 11, 2.6); ig.restore();
    for (let i = 0; i < 4; i++) { const p = h('b'), n = h('span'), g = h('em'), row = h('div.nr', null, p, n, g); this.rows.push({ row, p, n, g }); this.near.append(row); }
    const race = s.def.mode === 'race'; this.posBox = h('div.pos', { hidden: !race }, this.pos, this.of);
    if (o.targets) this.tgt.append(...(['Gold', 'Silver', 'Bronze'] as const).map((m, i) => h(`span.m${i}`, null, m, ' ', fmtTime(o.targets![i]))));
    this.root = h('div.hud', null, h('div.shade'), h('div.tl', null, this.posBox, this.lap, race && s.cars.length > 1 && this.near), h('div.tr', null, this.cur, h('div.lt', null, h('label', null, 'Last'), this.last), h('div.lt', null, h('label', null, 'Best'), this.best), this.split, this.tgt), h('div.bl', null, mc), h('div.br', null, dc, h('div.rd', null, this.gear, this.speed, h('span.unit', null, o.mph ? 'mph' : 'km/h'))), h('div.tc', null, this.lights, this.msg, this.sub, this.warn));
  }
  private mp(x: number, z: number): [number, number] { return [95 - (x - this.mx) * this.ms, 95 - (z - this.mz) * this.ms]; }
  resize(w: number, ht: number) { this.root.style.setProperty('--u', clamp(Math.min(w / 1360, ht / 760), 0.55, 1.7).toFixed(3) + 'px'); }
  say(t: string, sub = '', secs = 2.2) { setText(this.msg, t); setText(this.sub, sub); this.msgT = secs; this.subT = secs; this.msg.classList.add('on'); this.sub.classList.add('on'); }
  light(n: number) { show(this.lights, n > 0); [...this.lights.children].forEach((c, i) => c.classList.toggle('on', i < n)); }
  go() { [...this.lights.children].forEach((c) => { c.classList.remove('on'); c.classList.add('go'); }); setTimeout(() => show(this.lights, false), 900); }
  update(dt: number) {
    const { s, e } = this, v = e.v, race = s.def.mode === 'race', seg = s.def.segment, L = s.track.length;
    if ((this.msgT -= dt) <= 0) this.msg.classList.remove('on'); if ((this.subT -= dt) <= 0) this.sub.classList.remove('on');
    if (race) {
      setText(this.pos, String(e.position)); setText(this.of, '/' + s.cars.length); setText(this.lap, `Lap ${clamp(e.lap + 1, 1, s.def.laps)} of ${s.def.laps}`);
      if ((this.nearT -= dt) <= 0 && s.cars.length > 1) {
        this.nearT = 0.25; const at = s.order.indexOf(e), from = clamp(at - 1, 0, Math.max(0, s.order.length - 4)); // the car ahead, you, and the ones behind
        this.rows.forEach((r, i) => { const c = s.order[from + i]; show(r.row, !!c); if (!c) return; setText(r.p, String(from + i + 1)); setText(r.n, c.def.name); r.row.classList.toggle('me', c === e); const g = c === e ? null : (e.progress - c.progress) / Math.max(v.speed, 14); setText(r.g, c === e ? '' : c.finished ? 'Finished' : c.inPit ? 'Pit' : Math.abs(e.progress - c.progress) > L ? `${Math.floor(Math.abs(e.progress - c.progress) / L)} lap` : `${g! > 0 ? '+' : '−'}${Math.abs(g!).toFixed(1)}`); });
      }
    } else if (seg) setText(this.lap, 'Licence test'); else setText(this.lap, e.progress < 0 ? 'Out lap' : `Lap ${e.lap + 1}`);
    const t = seg ? s.time : s.time - e.lapStart; setText(this.cur, !s.started ? fmtTime(0) : !race && !seg && e.progress < 0 ? fmtTime(0) : e.finished ? fmtTime(race ? e.finishTime : e.finishTime) : fmtTime(Math.max(0, t))); this.cur.classList.toggle('bad', !e.lapValid && !race);
    setText(this.last, e.laps.length ? fmtTime(e.laps[e.laps.length - 1]) : '–'); setText(this.best, e.best < Infinity ? fmtTime(e.best) : '–');
    const ds = s.time - e.splitAt < 3 && e.splitDelta !== null; show(this.split, ds); if (ds) { setText(this.split, `Split ${e.splits.length || 2}  ${fmtGap(e.splitDelta!)}`); this.split.classList.toggle('up', e.splitDelta! <= 0); }
    let w = ''; if (e.wrongWay && !e.finished) w = 'Wrong way'; else if (this.o.stop) { const d = this.o.stop[0] - (e.progress + v.p.noseOffset + v.p.halfL); w = d > 0 ? `${Math.ceil(d)} m to the box` : ''; } else if (e.inPit) w = `Changing tyres  ${Math.max(0, 5 - e.pitTime).toFixed(1)}`; else if (v.pitLimiter && !e.finished) w = 'Pit limiter  75 km/h'; else if (!e.lapValid && s.def.mode === 'trial') w = 'Lap will not count'; else if (Math.max(...v.wheels.map((q) => q.wear)) > 0.7) w = s.def.pits ? 'Tyres worn: pit this lap' : 'Tyres worn';
    if (w !== this.lastWarn) { this.lastWarn = w; setText(this.warn, w); show(this.warn, !!w); }
    this.drawMap(); this.drawDial(dt);
  }
  private drawMap() {
    const g = this.map; g.clearRect(0, 0, 190, 190); g.drawImage(this.mapImg, 0, 0, 190, 190);
    const dot = (e: Entrant, r: number, fill: string) => { const [x, y] = this.mp(e.v.pos.x, e.v.pos.z); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 1.4; g.strokeStyle = 'rgba(12,14,16,.85)'; g.stroke(); };
    for (const e of this.s.cars) if (e !== this.e) dot(e, 3.6, e.def.player !== undefined ? '#6cc3e8' : '#aab2b8'); dot(this.e, 5.4, '#e4462b');
  }
  private drawDial(dt: number) {
    const g = this.dial, v = this.e.v, red = v.p.redline, el = v.p.spec.engine === 'electric', max = Math.ceil((red * 1.06) / 1000) * 1000, A = Math.PI * 0.78, B = Math.PI * 2.0, C = 125, R = 108, ang = (r: number) => lerp(A, B, clamp(r / max, 0, 1));
    this.rpm = lerp(this.rpm, v.rpm, 1 - Math.exp(-dt * 30)); g.clearRect(0, 0, 250, 250); g.lineCap = 'butt';
    g.beginPath(); g.arc(C, C, R, A, B); g.lineWidth = 9; g.strokeStyle = 'rgba(10,12,14,.42)'; g.stroke(); g.beginPath(); g.arc(C, C, R, ang(red * 0.965), B); g.strokeStyle = 'rgba(228,70,43,.55)'; g.stroke();
    const hot = this.rpm > red * 0.965; g.beginPath(); g.arc(C, C, R, A, ang(this.rpm)); g.strokeStyle = hot ? '#ff5a3c' : '#fff'; g.stroke();
    const stepR = max > 12000 ? 2000 : 1000; g.fillStyle = 'rgba(255,255,255,.82)'; g.font = '600 11px "Archivo Variable",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let r = 0; r <= max; r += stepR / 2) { const a = ang(r), big = r % stepR === 0; g.beginPath(); g.moveTo(C + Math.cos(a) * (R - 8), C + Math.sin(a) * (R - 8)); g.lineTo(C + Math.cos(a) * (R - (big ? 15 : 11)), C + Math.sin(a) * (R - (big ? 15 : 11))); g.lineWidth = big ? 2 : 1; g.strokeStyle = r >= red * 0.965 ? '#ff6a4e' : 'rgba(255,255,255,.7)'; g.stroke(); if (big && !el) g.fillText(String(r / 1000), C + Math.cos(a) * (R - 25), C + Math.sin(a) * (R - 25)); }
    // Pedals
    const bar = (x: number, f: number, c: string) => { g.fillStyle = 'rgba(10,12,14,.42)'; g.fillRect(x, 150, 5, 60); g.fillStyle = c; g.fillRect(x, 210 - 60 * f, 5, 60 * f); }; bar(236, v.throttleOut, '#fff'); bar(226, v.brakeOut, '#ff5a3c');
    // Tyres: colour is temperature, height of the fill is what is left of the tread
    for (let i = 0; i < 4; i++) { const w = v.wheels[i], x = i % 2 ? 196 : 176, y = i < 2 ? 154 : 185, T = w.temp, c = T < 55 ? '#6fb6e6' : T < 100 ? '#e9eef0' : T < 118 ? '#f0b64a' : '#ff5a3c', l = clamp(1 - w.wear, 0, 1); g.fillStyle = 'rgba(10,12,14,.5)'; g.fillRect(x, y, 11, 25); g.fillStyle = c; g.fillRect(x, y + 25 * (1 - l), 11, 25 * l); }
    setText(this.speed, String(Math.round(Math.abs(v.speed) * (this.o.mph ? 2.23694 : 3.6)))); setText(this.gear, v.gear < 0 ? 'R' : v.gear === 0 ? 'N' : el ? 'D' : String(v.gear)); this.gear.classList.toggle('hot', hot && !el);
  }
}
