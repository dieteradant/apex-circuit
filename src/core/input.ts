import { approach, clamp, lerp, smoothstep } from './math';
import { MAX_STEER, type Vehicle } from '../physics/vehicle';

export type Nav = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back' | 'prev' | 'next' | 'alt';
export type Action = 'camera' | 'reset' | 'pause' | 'lookback';
interface Binding { thr: string[]; brk: string[]; left: string[]; right: string[]; hand: string[]; up: string[]; down: string[]; cam: string[]; look: string[]; reset: string[] }
const WASD: Binding = { thr: ['KeyW'], brk: ['KeyS'], left: ['KeyA'], right: ['KeyD'], hand: ['Space'], up: ['KeyE'], down: ['KeyQ'], cam: ['KeyC'], look: ['KeyB'], reset: ['KeyR'] };
const ARROWS: Binding = { thr: ['ArrowUp'], brk: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], hand: ['ShiftRight', 'Slash'], up: ['Period'], down: ['Comma'], cam: ['KeyM'], look: ['KeyN'], reset: ['Backspace'] };
const SOLO = Object.fromEntries((Object.keys(WASD) as (keyof Binding)[]).map((k) => [k, k === 'cam' || k === 'reset' || k === 'look' ? WASD[k] : [...WASD[k], ...ARROWS[k]]])) as unknown as Binding;

/** Keyboard and gamepad for menus and for up to two drivers. */
export class Input {
  private keys = new Set<string>(); private hit = new Set<string>();
  private padPrev: Record<number, boolean[]> = {}; private navT: Record<string, number> = {};
  onNav: (n: Nav) => void = () => {}; onKey: ((code: string) => void) | null = null;
  lastDevice: 'keyboard' | 'gamepad' = 'keyboard';
  private st = [{ s: 0, t: 0, b: 0 }, { s: 0, t: 0, b: 0 }];
  driving = false; split = false;
  constructor() {
    addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.matches?.('input[type=text],textarea')) return;
      this.lastDevice = 'keyboard';
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'NumpadEnter', 'Tab', 'Backspace', 'Slash'].includes(e.code)) e.preventDefault();
      if (!e.repeat) { this.keys.add(e.code); this.hit.add(e.code); }
      if (!this.driving) {
        const n = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Enter: 'confirm', NumpadEnter: 'confirm', Space: 'confirm', Escape: 'back', Backspace: 'back', KeyQ: 'prev', KeyE: 'next', KeyX: 'alt' } as Record<string, Nav>)[e.code] ?? (e.code === 'Tab' ? (e.shiftKey ? 'up' : 'down') : undefined);
        if (n && !(e.repeat && (n === 'confirm' || n === 'back'))) this.onNav(n);
      }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }
  pads() { return [...(navigator.getGamepads?.() ?? [])].filter((p): p is Gamepad => !!p && p.connected && p.mapping === 'standard'); }
  private down(b: string[]) { return b.some((k) => this.keys.has(k)); }
  private pressed(b: string[]) { return b.some((k) => this.hit.has(k)); }
  private padFor(player: number): Gamepad | undefined { const p = this.pads(); return this.split ? (p.length > 1 ? p[player] : player === 0 ? p[0] : undefined) : p[0]; }
  private bind(player: number): Binding { return !this.split ? SOLO : player === 0 ? WASD : ARROWS; }
  private padHit(p: Gamepad, i: number) { return p.buttons[i]?.pressed && !this.padPrev[p.index]?.[i]; }

  /** Once per rendered frame: edge-triggered actions and menu navigation. */
  frame(dt: number): { player: number; action: Action }[] {
    const out: { player: number; action: Action }[] = [];
    if (this.driving) {
      for (let pl = 0; pl < (this.split ? 2 : 1); pl++) {
        const b = this.bind(pl), p = this.padFor(pl);
        if (this.pressed(b.cam) || (p && this.padHit(p, 3))) out.push({ player: pl, action: 'camera' });
        if (this.pressed(b.reset) || (p && this.padHit(p, 8))) out.push({ player: pl, action: 'reset' });
        if (p && this.padHit(p, 9)) out.push({ player: pl, action: 'pause' });
      }
      if (this.pressed(['Escape', 'KeyP'])) out.push({ player: 0, action: 'pause' });
    } else for (const p of this.pads()) {
      const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0, q: [Nav, boolean, boolean][] = [['up', p.buttons[12]?.pressed || ay < -0.55, true], ['down', p.buttons[13]?.pressed || ay > 0.55, true], ['left', p.buttons[14]?.pressed || ax < -0.55, true], ['right', p.buttons[15]?.pressed || ax > 0.55, true], ['confirm', p.buttons[0]?.pressed, false], ['back', p.buttons[1]?.pressed, false], ['alt', p.buttons[2]?.pressed, false], ['prev', p.buttons[4]?.pressed, false], ['next', p.buttons[5]?.pressed, false]];
      for (const [n, on, rep] of q) {
        const k = p.index + n;
        if (!on) { this.navT[k] = -1; continue; }
        this.lastDevice = 'gamepad'; const t = this.navT[k] ?? -1;
        if (t < 0) { this.navT[k] = 0.38; this.onNav(n); } else if (rep) { this.navT[k] = t - dt; if (this.navT[k] <= 0) { this.navT[k] = 0.11; this.onNav(n); } }
      }
    }
    // Shift requests latch until the next physics step consumes them
    for (let pl = 0; pl < 2; pl++) { const b = this.bind(pl), p = this.padFor(pl); if (this.pressed(b.up) || (p && this.padHit(p, 5))) this.shift[pl] = 1; if (this.pressed(b.down) || (p && this.padHit(p, 4))) this.shift[pl] = -1; }
    for (const p of this.pads()) this.padPrev[p.index] = p.buttons.map((b) => b.pressed);
    this.hit.clear(); return out;
  }
  private shift = [0, 0];
  lookBack(player: number) { const p = this.padFor(player); return this.down(this.bind(player).look) || !!p?.buttons[11]?.pressed; }

  /** Fill in the car's controls. Digital keys are shaped into what the front tyres can actually use. */
  drive(player: number, v: Vehicle, dt: number) {
    const b = this.bind(player), p = this.padFor(player), s = this.st[player], c = v.controls;
    const dig = (this.down(b.left) ? 1 : 0) - (this.down(b.right) ? 1 : 0);
    let ax = p ? -(p.axes[0] ?? 0) : 0; ax = Math.abs(ax) < 0.08 ? 0 : Math.sign(ax) * ((Math.abs(ax) - 0.08) / 0.92) ** 1.35;
    const pt = p?.buttons[7]?.value ?? 0, pb = p?.buttons[6]?.value ?? 0, analogue = !dig && (Math.abs(ax) > 0 || (s.s !== 0 && !!p && this.lastDevice === 'gamepad'));
    if (Math.abs(ax) > 0.1 || pt > 0.1) this.lastDevice = 'gamepad';
    const target = dig || ax, rate = analogue ? 9 : dig ? (Math.sign(dig) !== Math.sign(s.s) && s.s ? 7.5 : lerp(4.6, 3.1, clamp(v.speed / 55, 0, 1))) : 6;
    s.s = approach(s.s, target, dt * rate);
    const kt = this.down(b.thr) ? 1 : 0, kb = this.down(b.brk) ? 1 : 0;
    s.t = pt > 0.02 ? pt : approach(s.t, kt, dt * (kt ? 5 : 9)); s.b = pb > 0.02 ? pb : approach(s.b, kb, dt * (kb ? 5.5 : 12));
    const sp = Math.abs(v.speed), t = smoothstep(3.5, 13, sp), peak = v.p.peakAngle[0] * 1.06;
    const angle = lerp(s.s * 0.52, clamp(v.frontFlow() * (dig || !analogue ? 0.92 : 0.8), -0.5, 0.5) + s.s * peak, v.speed < 0 ? 0 : t);
    c.steer = clamp(angle / MAX_STEER, -1, 1); c.throttle = s.t; c.brake = s.b;
    c.handbrake = this.down(b.hand) || p?.buttons[0]?.pressed ? 1 : 0;
    if (this.shift[player] > 0) c.up = true; if (this.shift[player] < 0) c.down = true; this.shift[player] = 0;
  }
  rumble(player: number, strong: number, weak: number, ms: number) { try { void (this.padFor(player) as any)?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) }); } catch { /* not supported */ } }
  resetDrive() { this.st.forEach((s) => { s.s = s.t = s.b = 0; }); this.shift = [0, 0]; }
}
