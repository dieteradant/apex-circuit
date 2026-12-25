// Bare race harness: /dev/race.html?ai&n=11&t=redstone&c=norrvik-vidar&rev&wet&time=night&q=high
// Still pictures (scripts/shots.mjs): add shot&at=25&cam=chase. at = seconds driven first. cam = chase, bonnet, cockpit, front, rear, side, low, driver, wheel, heli, boxes, spot:<x:y:z of the eye>:<x:y:z it looks at>, or trackside:<metres round the lap>:<metres off centre, + left>:<height>:<look ahead m>
import '@fontsource-variable/archivo/wdth.css';
import '../src/ui/hud.css'; import '../src/ui/style.css';
import { PerspectiveCamera, Vector3, WebGLRenderer, PCFShadowMap, ACESFilmicToneMapping } from 'three';
import { Input } from '../src/core/input';
import { Focus } from '../src/ui/nav';
import { Sound } from '../src/audio/sound';
import { h } from '../src/ui/dom';
import { RaceScreen } from '../src/race/raceScreen';
import { poseOf, newPose } from '../src/race/replay';
import { Track } from '../src/track/track';
import { TRACKS, trackById } from '../src/data/tracks';
import { CARS, carById } from '../src/data/cars';
import { density, QUALITY } from '../src/render/quality';
import { fetchDriver } from '../src/render/driverFile';
import { fetchPeople, peopleMode } from '../src/render/peopleFile';
import { FACES } from '../src/render/scene/structuresPress';
await Promise.all(FACES.map((f) => document.fonts.load(f, 'AÈ'))); // signs are printed once, so the typeface has to be there first
peopleMode.on = new URLSearchParams(location.search).get('people') !== '0'; await Promise.all([fetchPeople('/people/'), fetchDriver('/people/')]);
const q = new URLSearchParams(location.search), app = document.getElementById('app')!, r = new WebGLRenderer({ antialias: q.get('aa') !== '0', powerPreference: 'high-performance', preserveDrawingBuffer: q.has('shot') }), ui = h('div.ui'); app.append(r.domElement, ui); r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap; r.toneMapping = ACESFilmicToneMapping;
const Q = { ...QUALITY[(q.get('q') ?? 'medium') as 'medium'] }; for (const k of ['scale', 'samples', 'ao', 'around'] as const) if (q.has(k)) Q[k] = Number(q.get(k)); r.setPixelRatio(density(Q)); const input = new Input(), focus = new Focus(), sound = new Sound(); input.onNav = (n) => focus.handle(n); const size = () => ({ w: innerWidth, h: innerHeight }); r.setSize(innerWidth, innerHeight);
const n = Number(q.get('n') ?? 0), tr = new Track(trackById(q.get('t') ?? 'alder-park') ?? TRACKS[0], q.has('rev')), car = carById(q.get('c') ?? 'norrvik-vidar') ?? CARS[0], shot = q.has('shot');
const s = new RaceScreen({ title: tr.def.name, track: tr, weather: q.has('wet') ? 'wet' : 'dry', time: (q.get('time') ?? tr.def.time) as 'noon', laps: 2, mode: n ? 'race' : 'trial', pits: true, entrants: [...Array.from({ length: n }, (_, i) => ({ name: 'Rival ' + i, car: CARS[(i * 7) % CARS.length], color: CARS[(i * 7) % CARS.length].colors[0], level: 0.8 })), { name: 'You', car, color: q.get('color') ?? car.colors[0], player: 0 }] }, { r, input, focus, sound, ui, quality: Q, mph: false, line: !shot, view: (['bonnet', 'cockpit'].includes(q.get('cam') ?? '') ? q.get('cam') : 'chase') as 'chase', size, onView() {}, results: () => h('div'), quit() {}, settings() {} });
if (q.has('ai') || shot) s.s.players[0].auto = true; (window as any).S = s; (window as any).R = r;
if (q.has('check')) console.warn('CHECK ' + (await import('./peopleCheck')).checkPeople(s.view.scene, Number(q.get('check'))));
if (shot) {
  if (!q.has('hud')) ui.style.display = 'none';
  (s.view as any).pacer = { tick() {}, scale: 1 }; // stills at full size, however busy the machine is
  const at = Number(q.get('at') ?? 25), se = s.s, me = se.players[0], cam = q.get('cam') ?? 'chase'; while (se.time < at) { se.step(); se.events.length = 0; }
  if (q.has('stop')) { // stop=<seconds>: drive on to the pits, stand in the box for so long (below 0: that long before)
    const want = Number(q.get('stop')), step = () => { se.step(); se.events.length = 0; }, to = () => ((((tr.pit.from - me.r.s) % tr.length) + tr.length) % tr.length); while (to() > 440 || to() < 380) step(); for (const w of me.v.wheels) w.wear = 0.5; const box = se.boxOf(me); me.driver.comeIn(box, false); (me as any).asked = 99; const left = () => ((((box - me.r.s + 100) % tr.length) + tr.length) % tr.length) - 100;
    if (want < 0) while (left() > -want * 6) step(); else { while (!me.inPit) step(); while (me.pitTime < want) step(); }
  }
  const S = s as any; for (let i = 0; i < 40; i++) s.frame(1 / 60); se.cars.forEach((e, i) => { poseOf(e.v, S.prev[i]); poseOf(e.v, S.cur[i]); });
  if (q.has('wheel')) { for (const p of [S.prev[me.index], S.cur[me.index]]) p.steer = (Number(q.get('wheel')) * Math.PI) / 900; for (let i = 0; i < 24; i++) s.frame(0); } // wheel=<degrees>: how far the steering wheel is turned, left above 0
  if (!['chase', 'bonnet', 'cockpit'].includes(cam)) {
    const c = new PerspectiveCamera(42, 1, 0.1, 4200), p = s.view.poses[me.index], m = s.view.models[me.index], f = new Vector3(0, 0, 1).applyQuaternion(p.q), l = new Vector3(1, 0, 0).applyQuaternion(p.q), put = (z: number, x: number, y: number, lz = 0, lx = 0, ly = 0, fov = 42) => { c.position.copy(p.pos).addScaledVector(f, z).addScaledVector(l, x); c.position.y += y; c.lookAt(p.pos.clone().addScaledVector(f, lz).addScaledVector(l, lx).add(new Vector3(0, ly, 0))); c.fov = fov; }; void newPose; void m;
    const [k, ...a] = cam.split(':'), v = a.map(Number);
    if (k === 'front') put(5.2, 3, 0.75, 0, 0, 0.05); else if (k === 'rear') put(-5.2, 3, 0.9, 0, 0, 0.05); else if (k === 'side') put(0, 6.4, 0.35, 0, 0, 0.1, 40); else if (k === 'spot') { c.position.set(v[0], v[1], v[2]); c.lookAt(v[3], v[4], v[5]); c.fov = 50; p.pos.copy(c.position); } else if (k === 'boxes') put(v[0] || -6, v[1] || 4, v[2] || 1.8, 0, 0, 0.2, 50); else if (k === 'driver') put(2.1, 2.3, 0.75, -0.25, 0.25, 0.42, 26); else if (k === 'low') put(4.2, 1.7, -0.15, 0, 0, 0.1, 50); else if (k === 'wheel') put(2.4, 2.2, 0.1, 1.3, 0.7, -0.15, 34); else if (k === 'heli') put(-26, 9, 16, 12, 0, 0, 46);
    else if (k === 'person') { // person:<name>:<m away>:<which one>:<angle from the front, degrees>:<height of the eye>
      const all: any[] = []; (s.view as any).scene.traverse((o: any) => { if (o.who && o.c) for (const w of o.who) if (o.c.far.list[w.fig].name === a[0] && w.here !== 0) all.push(w); }); const w = all[(v[2] || 0) % all.length]; if (!w) throw new Error('nobody called ' + a[0]); const g = w.yaw + ((v[3] || 0) * Math.PI) / 180, d = v[1] || 5; c.position.set(w.x + Math.sin(g) * d, w.y + (v[4] || 1.6), w.z + Math.cos(g) * d); c.lookAt(w.x, w.y + 1, w.z); c.fov = 45; p.pos.copy(c.position); (window as any).COUNT = all.length; if (q.has('empty')) (s.view as any).scene.traverse((o: any) => { if (o.who && o.c) o.visible = false; });
    } else { const o = { x: 0, y: 0, z: 0, yaw: 0 }; tr.at(v[0], v[1] ?? 0, o); c.position.set(o.x, o.y + (v[2] ?? 1.6), o.z); tr.at(v[0] + (v[3] ?? 60), 0, o); c.lookAt(o.x, o.y + 1, o.z); c.fov = 55; p.pos.copy(c.position); }
    S.view.eye.copy(c.position); S.view.carFx.update(0, s.view.poses, c.position, () => null); S.view.headlights(); // glare and beams for this eye, not for the one of the race
    for (const m of S.view.movers) m.old.copy(m.now); // a still: nothing moves
    for (let i = 0; i < 24; i++) s.view.render(c, p, { x: 0, y: 0, w: innerWidth, h: innerHeight }, false);
    (window as any).again = () => s.view.render(c, p, { x: 0, y: 0, w: innerWidth, h: innerHeight }, false);
  } else (window as any).again = () => s.frame(0);
  // Real cost of a frame: drain the GPU after each one
  (window as any).bench = (k = 60) => { const g = r.getContext(), b = new Uint8Array(4), f = () => { (window as any).again(); g.bindFramebuffer(g.FRAMEBUFFER, null); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, b); }; for (let i = 0; i < 8; i++) f(); const ts: number[] = []; for (let i = 0; i < k; i++) { const t = performance.now(); f(); ts.push(performance.now() - t); } ts.sort((x, y) => x - y); r.info.autoReset = false; r.info.reset(); (window as any).again(); const o = { ms: +ts[k >> 1].toFixed(2), best: +ts[2].toFixed(2), calls: r.info.render.calls, ktris: Math.round(r.info.render.triangles / 1000), textures: r.info.memory.textures }; r.info.autoReset = true; return o; };
  (window as any).READY = true;
} else { let last = performance.now(); r.setAnimationLoop((t) => { const dt = Math.min(0.1, (t - last) / 1000); last = t; s.frame(dt); }); addEventListener('resize', () => { r.setSize(innerWidth, innerHeight); s.resize(); }); }
