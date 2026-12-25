// The studio behind the menus, on its own. Open /dev/showroom.html?c=<car id>&color=%23rrggbb&yaw=0.7&q=high&shift=0&file=0|1|all&wheel=<style>
import { PCFShadowMap, WebGLRenderer } from 'three';
import { CARS } from '../src/data/cars';
import { carsReady, fileMode } from '../src/render/carFile';
import { QUALITY, type QualityName } from '../src/render/quality';
import { Showroom } from '../src/render/showroom';
const q = new URLSearchParams(location.search), Q = QUALITY[(q.get('q') ?? 'high') as QualityName], r = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap; r.setPixelRatio(Math.min(Q.pixelRatio, devicePixelRatio * 1.6)); r.setSize(innerWidth, innerHeight); document.body.append(r.domElement);
const room = new Showroom(r, () => Q), car = CARS.find((c) => c.id === q.get('c')) ?? CARS[+(q.get('i') ?? 0)]; fileMode.value = (q.get('file') ?? '1') as '1'; await carsReady([car], false); room.idle = false; room.show(car, q.get('color') ?? '', q.has('wheel') ? +q.get('wheel')! : null); room.pose({ shift: +(q.get('shift') ?? 0), dist: +(q.get('dist') ?? 9) }); room.tilt(+(q.get('tilt') ?? 0)); room.rotate((+(q.get('yaw') ?? 0.7) - 0.7) / 1.4);
for (let i = 0; i < 240; i++) room.frame(1 / 60, innerWidth, innerHeight);
Object.assign(window, { room, r });
let last = performance.now(); const loop = (t: number) => { room.frame(Math.min(0.05, (t - last) / 1000), innerWidth, innerHeight); last = t; requestAnimationFrame(loop); }; requestAnimationFrame(loop);
