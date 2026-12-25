import { ACESFilmicToneMapping, BufferGeometry, type Material, Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, type WebGLProgram, WebGLRenderer } from 'three';
import { Sound } from '../audio/sound';
import { Input, type Nav } from '../core/input';
import { fmtCr } from '../core/math';
import { carById } from '../data/cars';
import { trackName } from '../data/career';
import { trackById } from '../data/tracks';
import type { CarSpec, TimeOfDay, Weather } from '../data/types';
import { carsReady } from '../render/carFile';
import { drawAhead, drawn } from '../render/loadAhead';
import { density, QUALITY } from '../render/quality';
import { Showroom } from '../render/showroom';
import { RaceScreen, type RaceConfig, type RaceHost, type RaceResult } from '../race/raceScreen';
import { ghostKey, load, loadGhost, newProfile, save, saveGhost, topLicence, type OwnedCar, type Profile } from '../save/profile';
import type { GhostData } from '../race/replay';
import { Track } from '../track/track';
import { h } from './dom';
import { button, trackMap } from './kit';
import { Focus } from './nav';

export interface Screen { title: string; intro?: string; wide?: boolean; body: () => (Node | null | false | undefined)[]; foot?: () => (Node | null | false)[]; side?: () => Node | null; car?: () => [CarSpec, string, number | null] | null; prev?: () => void; next?: () => void; alt?: () => void; hints?: [string, string][]; back?: () => void; home?: boolean }
export type RaceRequest = Omit<RaceConfig, 'track'> & { trackKey: string };
export const TIME_NAME: Record<TimeOfDay, string> = { dawn: 'Dawn', noon: 'Midday', sunset: 'Sunset', night: 'Night' }; export const WEATHER_NAME: Record<Weather, string> = { dry: 'Dry', wet: 'Rain' };
const NAV_TEXT: Record<'keyboard' | 'gamepad', [string, string][]> = { keyboard: [['Arrows', 'Move'], ['Enter', 'Select'], ['Esc', 'Back']], gamepad: [['Stick', 'Move'], ['A', 'Select'], ['B', 'Back']] };

export class App {
  p!: Profile; readonly r: WebGLRenderer; readonly input = new Input(); readonly focus = new Focus(); readonly sound = new Sound(); readonly room: Showroom; private ui = h('div.ui'); private shell: HTMLElement | null = null; private sideEl: HTMLElement | null = null; private stack: Screen[] = []; race: RaceScreen | null = null; private last = 0; private tracks = new Map<string, Track>(); private device = 'keyboard'; storageOk = true; private busy = false;
  constructor(root: HTMLElement, private home: (a: App) => Screen, private first: (a: App) => Screen) {
    const r = (this.r = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })); r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap; r.toneMapping = ACESFilmicToneMapping; r.debug.checkShaderErrors = !!import.meta.env.DEV; /* asking costs a quarter of a second of loading */ root.append(r.domElement, this.ui); const old = load(); this.p = old ?? newProfile('Driver'); this.room = new Showroom(r, () => QUALITY[this.p.settings.quality]); this.apply();
    this.focus.onMove = () => this.sound.tick(); this.focus.onConfirm = () => this.sound.select(); this.focus.onBack = () => this.sound.backSound();
    this.input.onNav = (n: Nav) => { if (!this.busy) this.focus.handle(n); }; addEventListener('resize', () => this.resize());
    let px = 0, py = 0, down = false; r.domElement.addEventListener('pointerdown', (e) => { down = true; px = e.clientX; py = e.clientY; }); addEventListener('pointerup', () => (down = false)); addEventListener('pointermove', (e) => { if (down && !this.race) { this.room.rotate((e.clientX - px) * -0.006); this.room.tilt((e.clientY - py) * 0.003); px = e.clientX; py = e.clientY; } });
    void document.fonts.ready.then(() => { this.start(!!old); r.setAnimationLoop((t) => this.frame(t)); setTimeout(drawAhead, 100); });
  }
  private start(has: boolean) { this.stack = []; this.open(has ? this.home(this) : this.first(this)); }
  /** Start again from the opening screen, for a new or imported save. */
  restart(p: Profile | null) { this.p = p ?? newProfile('Driver', this.p.settings); this.apply(); if (p) this.persist(); this.start(!!p); }
  apply() { const s = this.p.settings; this.sound.volumes(s.vol); this.resize(); }
  persist() { const ok = save(this.p); if (!ok && this.storageOk) this.toast('This browser is not saving progress. Export your save from Settings.'); this.storageOk = ok; }
  private resize() { this.r.setPixelRatio(density(QUALITY[this.p.settings.quality])); this.r.setSize(innerWidth, innerHeight); this.race?.resize(); }
  size = () => ({ w: innerWidth, h: innerHeight });
  get active(): OwnedCar | null { return this.p.cars.find((c) => c.uid === this.p.active) ?? null; }

  // --- Screens ---
  open(s: Screen) { this.remember(); this.stack.push(s); this.draw(); }
  back() { if (this.stack.length < 2) return; this.stack.pop(); this.draw(true); }
  goHome() { this.stack = [this.home(this)]; this.draw(); }
  private keys = new WeakMap<Screen, { k: string | null; y: number }>();
  private remember() { const s = this.stack[this.stack.length - 1]; if (s && this.shell) this.keys.set(s, { k: (document.activeElement as HTMLElement)?.dataset?.k ?? null, y: this.shell.querySelector('.list')?.scrollTop ?? 0 }); }
  refresh() { this.remember(); this.draw(true); }
  private draw(keep = false) {
    const s = this.stack[this.stack.length - 1], p = this.p; if (this.shell) { this.focus.pop(this.shell); this.shell.remove(); }
    const back = this.stack.length > 1 ? () => (s.back ? s.back() : this.back()) : undefined, lic = topLicence(p), dev = this.input.lastDevice;
    const left = h('div.left' + (keep ? '' : '.stagein'), null, h('div.brand', null, logo(), 'Apex Circuit'), h('h1', null, s.title), s.intro && h('p.intro', null, s.intro), s.wide ? h('div.split2', null, s.body() as Node[]) : h('div.list', null, s.body() as Node[]), h('div.foot', null, s.foot && h('div.btns', { style: 'margin-top:0' }, s.foot() as Node[]), h('div.keys-hint', null, [...NAV_TEXT[dev].slice(0, back ? 3 : 2), ...(s.hints ?? [])].map(([k, t]) => h('span', null, h('b', null, k), ' ', t)))));
    this.sideEl = h('div.side', null, s.side?.()); const top = h('div.top', null, h('div', null, h('span', null, 'Licence'), lic ?? 'None'), h('div', null, h('span', null, 'Credits'), p.credits.toLocaleString('en-US')));
    this.shell = h('div.shell' + (s.wide ? '.wide' : ''), null, left, top, this.sideEl); this.ui.append(this.shell); const c = s.car ? s.car() : this.activeLook(); this.room.show(c?.[0] ?? null, c?.[1], c?.[2] ?? null); this.framing();
    const k = keep ? this.keys.get(s) : undefined, list = this.shell.querySelector('.list'); if (list && k) list.scrollTop = k.y; const el = k?.k ? this.shell.querySelector<HTMLElement>(`[data-k="${CSS.escape(k.k)}"]`) : null; this.focus.push({ el: this.shell, back, prev: s.prev, next: s.next, alt: s.alt }); if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest' }); }
  }
  activeLook(): [CarSpec, string, number | null] | null { const c = this.active; return c ? [carById(c.id)!, c.color, c.wheel] : null; }
  /** Point the showroom and the side panel at something while a row has focus. */
  preview(look: [CarSpec, string, number | null] | null, side?: Node | null) { this.room.show(look?.[0] ?? null, look?.[1], look?.[2] ?? null); if (side !== undefined) this.sideEl?.replaceChildren(...(side ? [side] : [])); this.framing(); }
  /** Keep the car clear of the menu and of whatever the side panel is showing. */
  private framing() { const f = (this.sideEl?.offsetHeight ?? 0) / innerHeight; this.room.pose({ shift: 0.17, dist: 11 + Math.max(0, f - 0.36) * 9, lift: 0.075 + Math.max(0, f - 0.36) * 0.42 }); }
  toast(t: string) { this.ui.querySelector('.toast')?.remove(); const e = h('div.toast', { role: 'status' }, t); this.ui.append(e); setTimeout(() => e.remove(), 3200); }
  /** A modal panel. Returns a function that closes it. */
  modal(title: string, text: string | null, make: (close: () => void) => (Node | null | false)[], onBack?: () => void): () => void {
    let open = true; const close = () => { if (!open) return; open = false; this.focus.pop(el); el.remove(); }, el = h('div.overlay', { role: 'dialog', 'aria-label': title }, h('div.panel', null, h('h2', null, title), text && h('p', null, text), make(() => close()) as Node[])); (this.race ? this.ui : this.ui).append(el); this.focus.push({ el, back: () => { close(); onBack?.(); } }); return close;
  }
  ask(title: string, text: string, yes: string, on: () => void, no = 'Cancel') { this.modal(title, text, (close) => [h('div.btns', null, button(yes, () => { close(); on(); }, { first: true }), button(no, close))]); }

  // --- Racing ---
  track(key: string) { let t = this.tracks.get(key); if (!t) { const [id, r] = key.split(':'); t = new Track(trackById(id), !!r); this.tracks.set(key, t); if (this.tracks.size > 6) this.tracks.delete(this.tracks.keys().next().value!); } return t; }
  /** Load a track, run the session, and hand the result to `done`, which returns the results panel. */
  async play(req: RaceRequest, done: (res: RaceResult, leave: () => void, screen: RaceScreen) => HTMLElement, left?: () => void) {
    if (this.busy) return; this.busy = true; this.remember(); (document.activeElement as HTMLElement)?.blur(); const cover = h('div.loading', null, trackMap(req.trackKey, 200, '#ffffff', 5), h('h2', null, trackName(req.trackKey)), h('p', null, `${WEATHER_NAME[req.weather]}, ${TIME_NAME[req.time].toLowerCase()}`)); this.ui.append(cover);
    const paint = () => new Promise<void>((r) => { const t = setTimeout(r, 120); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); })); }); await paint();
    try {
      this.drop(); if (this.shell) this.shell.hidden = true; this.room.show(null); this.focus.clear(); const track = this.track(req.trackKey), s = this.p.settings; await Promise.all([drawn(track.def.scenery), carsReady(req.entrants.map((e) => e.car))]);
      const leave = () => { this.drop(); this.r.setScissorTest(false); if (this.shell) this.shell.hidden = false; this.r.toneMapping = ACESFilmicToneMapping; this.draw(true); };
      const host: RaceHost = { r: this.r, input: this.input, focus: this.focus, sound: this.sound, ui: this.ui, quality: QUALITY[s.quality], mph: s.units === 'mph', line: s.line, view: s.view, size: this.size, onView: (v) => { s.view = v; this.persist(); }, results: (res, screen) => done(res, leave, screen), quit: () => { leave(); left?.(); }, retry: () => void this.play(req, done, left), settings: () => this.quickSettings(), onGhost: (g) => this.keepGhost(req.trackKey, req.weather, g) };
      this.race = new RaceScreen({ ...req, track }, host); this.race.view.prepare(new PerspectiveCamera()); this.holdPrograms(); await paint();
    } catch (e) { console.error(e); this.drop(); if (this.shell) this.shell.hidden = false; this.draw(true); this.toast('That track could not be loaded.'); }
    this.last = performance.now(); cover.remove(); this.busy = false;
  }
  /** The race may have drawn fewer pixels, or have started at another quality than the one set now. */
  private drop() { const old = this.race; this.race = null; old?.dispose(); this.resize(); }
  private held: Material | null = null;
  /** Building shader programs is the longest single wait of a load, and most of them serve the next race too. three.js frees a program with its last material, so a stand-in holds a share in all those of the latest race, and of that one only. */
  private holdPrograms() { this.held?.dispose(); const m = (this.held = new MeshBasicMaterial()); this.r.compile(new Mesh(new BufferGeometry(), m), new PerspectiveCamera()); const own = (this.r.properties.get(m) as { programs: Map<string, WebGLProgram> }).programs; for (const p of this.r.info.programs!) if (!own.has(p.cacheKey)) { p.usedTimes++; own.set(p.cacheKey, p); } }
  quickSettings: () => void = () => {};
  /** Stores a trial lap when it beats the ghost already saved for this track and weather. */
  private keepGhost(track: string, weather: Weather, g: GhostData) { const k = ghostKey(track, weather), old = loadGhost(k); if (old && old.time <= g.time) return; if (!saveGhost(k, g)) this.toast('No room left to save this ghost.'); const r = this.p.records[k]; if (!r || r.time > g.time) this.p.records[k] = { time: g.time, car: g.car }; this.persist(); }
  private frame(t: number) {
    const dt = Math.min(0.1, Math.max(0, (t - this.last) / 1000)); this.last = t; if (this.race) { if (!this.busy) this.race.frame(dt); return; }
    this.input.frame(dt); if (this.input.lastDevice !== this.device) { this.device = this.input.lastDevice; const el = this.shell?.querySelector('.keys-hint'); if (el && this.stack.length) { const s = this.stack[this.stack.length - 1]; el.replaceChildren(...[...NAV_TEXT[this.input.lastDevice].slice(0, this.stack.length > 1 ? 3 : 2), ...(s.hints ?? [])].map(([k, q]) => h('span', null, h('b', null, k), ' ', q))); } }
    const pad = this.input.pads()[0]; if (pad && Math.abs(pad.axes[2] ?? 0) > 0.15) this.room.rotate(-pad.axes[2] * dt * 2.4); if (pad && Math.abs(pad.axes[3] ?? 0) > 0.15) this.room.tilt(pad.axes[3] * dt * 0.8); this.room.frame(dt, innerWidth, innerHeight);
  }
}
export const credits = fmtCr;
function logo() { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 34 22'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = '<path d="M2 21C7 21 10 18 12.5 12.5S18 3 24 3h8" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="14.6" cy="9.2" r="3.4" fill="#d8371d"/>'; return s; }
