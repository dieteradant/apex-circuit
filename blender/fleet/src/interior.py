"""A road car's cabin: seats, belts, dash, steering wheel, console, door cards, floor, rear bench, headlining. The driver himself belongs to the game: only a
helmet and two gloves are stored (group driver) as marks for his place. Everything hangs on a few numbers: P['cabin_']."""
import numpy as np, math, lib
from params import *
from trim import *
from panels import *
from paths import *
def pad(kit, name, mat, path, W, D, side=.0, n=None, x=0., angle=70, group='interior', mirror=False):
    """stuffed cushion: rounded sections along a path [(l, h, half width, half thickness, bolster height)]"""
    L = kit.level; q = np.array(path, float); q = along(q, [4, 6, 8][L]); d = np.gradient(q[:, :2], axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); a = np.linspace(0, 2*np.pi, [8, 10, 14][L], endpoint=False)+.2; G = []
    for i, ((l, h, w, t, b), (dl, dh)) in enumerate(zip(q, d)):
        c, s = np.cos(a), np.sin(a); X = np.sign(c)*np.abs(c)**.55; Z = np.sign(s)*np.abs(s)**.62; bol = b*np.abs(X)**3.2*(Z > -.1); u = Z*t+bol; G.append([(x+w*xx, Y(l)-dh*uu, h+dl*uu) for xx, uu in zip(X, u)])
    G = np.array(G); first, last = G[0].mean(0), G[-1].mean(0); G = np.concatenate([[first+(G[0]-first)*.80-(G[1].mean(0)-first)*.06], G, [last+(G[-1]-last)*.80+(last-G[-2].mean(0))*.06]]) if L else G; kit.add(name, mat, *solid(G, True, angle), group, mirror)
def seat(kit, q, x):
    l, f = q['seat'], q['floor']; z = float(np.clip((float(kit.U.F.roof(l+.30))-f)/1.12, .72, 1)); h = f+q.get('cushion', .235)*z; col = q['colours']; sp = q['seats'] == 'sport'; b = .050 if sp else .018; W_ = min(.245 if q['seats'] != 'bench' else .30, abs(x)-.015, at(kit.U, 'side', l, h+.25)[0][0]-abs(x)-.075); up = q.get('back', .60)*z; L = kit.level; rake = q.get('rake', .30)   # small cars get smaller seats
    pad(kit, 'seat_cushion', col['seat'], [(l-.40, h-.035, W_, .055, b*.5), (l-.25, h+.010, W_, .065, b), (l-.05, h-.012, W_, .07, b), (l+.08, h-.02, W_*.95, .06, b*.7)], 0, 0, x=x)
    B = lambda t: (l+.10+rake*up*t+.02*math.sin(3*t), h+.02+up*t); pad(kit, 'seat_back', col['seat'], [(*B(0), W_*.95, .06, b), (*B(.30), W_*1.0, .062, b*1.35), (*B(.62), W_*1.02, .058, b*1.35), (*B(.86), W_*.86, .050, b*.6), (*B(1.0), W_*.62, .042, 0)], 0, 0, x=x)
    if L > 1 and col.get('insert') and col['insert'] != col['seat']:
        ins = [(*B(t), w) for t, w in ((.05, .13), (.3, .14), (.6, .145), (.84, .125))]; e = along(ins, 10); d = np.gradient(e[:, :2], axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); G = np.array([[(x+w*s, Y(a)-dh*(.0665-.004*s*s), hh+dl*(.0665-.004*s*s)) for s in np.linspace(-1, 1, 5)] for (a, hh, w), (dl, dh) in zip(e, d)]); kit.add('seat_insert', col['insert'], *facing(lib.grid(G, angle=60), (0, -1, .3)), 'interior', False)
    t = q.get('headrest', SPEC['year'] >= 1970)
    if t:
        c = B(1.0); hr = (c[0]+.045, c[1]+.115); pad(kit, 'headrest', col['seat'], [(hr[0]-.012, hr[1]-.080, .115, .038, 0), (hr[0], hr[1]-.03, .135, .048, 0), (hr[0]+.012, hr[1]+.04, .130, .045, 0), (hr[0]+.02, hr[1]+.085, .100, .032, 0)], 0, 0, x=x)
        if L > 1: [kit.add('headrest_post', 'chrome', *lib.tube([(x+s*.05, Y(c[0]+.01), c[1]-.03), (x+s*.05, Y(hr[0]), hr[1]-.05)], .0065, 6), 'interior', False) for s in (1, -1)]
    if L: kit.add('seat_base', 'interior', *lib.move(lib.box((W_*1.6, .44, h-f-.07), .02, 1), None, (x, Y(l-.14), (f+h-.09)/2)), 'interior', False)
    if L > 1:   # belt: strap from the pillar over the shoulder, buckle
        s = 1 if x > 0 else -1; bl = q.get('pillar_l', l+.36); p0, _ = at(kit.U, 'side', bl, q.get('belt_h', 1.12)); top = p0*[s, 1, 1]+[-s*.06, 0, 0]; pts = np.array([top, top+[-s*.03, -.10, -.02], (x+s*.13, Y(B(.86)[0])-.09, B(.86)[1]+.03), (x+s*.02, Y(B(.55)[0])-.085, B(.55)[1]), (x-s*.20, Y(l+.03), h+.02)]); r = along(pts, 16); kit.add('belt', col.get('belt', 'belt'), *solid(np.array([[p+[0, a, -a*.0]+np.array([0, -c, c*.4]) if i < 4 else p+[a, 0, a*.5*s]+np.array([0, -c, c*.4]) for a, c in ((-.023, 0), (.023, 0), (.023, .003), (-.023, .003))] for i, p in enumerate(r)]), True, 40), 'interior', False); kit.add('belt_buckle', 'red', *lib.move(lib.box((.03, .018, .05), .004, 1), None, (x-s*.262, Y(l+.02), h+.05)), 'interior', False)
def steering(kit, q, x):
    L = kit.level; o = np.array([x, Y(q['wheel_l'] if 'wheel_l' in q else q['seat']-.43), q['wheel_h']]); M = lib.rot('x', math.radians(q.get('wheel_tilt', 24))); R = q.get('wheel_r', .180); st = q['style']; n = [12, 20, 40][L]; a = np.linspace(0, 2*np.pi, n, endpoint=False); flat = np.where(np.sin(a) < -.75, .965, 1.) if st == 'modern' else 1.; thin_ = st in ('classic', 'sixties'); put = lambda nm, m, g, at=(0, 0, 0): kit.put(nm, m, lib.move(g, None, at), False, 'interior', M, o)
    kit.facts['steering'] = dict(at=o.tolist(), axis=M[:, 1].tolist(), r=R)
    put('steering_wheel', 'wood' if thin_ and q.get('wood') else 'interior', lib.tube(np.stack([R*np.cos(a)*flat**0, 0*a, R*np.sin(a)*flat], 1), .0115 if thin_ else .0165, [5, 6, 9][L], True))
    if not L: return
    if thin_: S = [math.radians(v) for v in (0, 180, 270)]; [put('steering_spoke', 'chrome', lib.move(lib.box((R-.03, .003, .020), 0), lib.rot('y', -v), (math.cos(v)*(R+.02)/2, -.012, math.sin(v)*(R+.02)/2))) for v in S]; put('steering_hub', 'interior', lib.turned([(.012, 0), (.008, .030), (-.03, .042)], 18, 'y')); 
    else:
        put('steering_hub', 'interior', lib.box((.150, .036, .118), .018, 2 if L > 1 else 1), (0, -.018, -.006))
        for s in (1, -1): put('steering_spoke', 'interior', lib.box((R-.055, .016, .052), .006, 1), (s*(R/2+.020), -.010, -.004)); put('steering_trim', 'silver', lib.box((R-.10, .004, .008), 0), (s*(R/2+.030), .0005, -.026))
        put('steering_spoke', 'interior', lib.box((.050, .014, R-.055), .006, 1), (0, -.012, -(R/2+.022))); put('steering_mark', 'chrome', lib.turned([(.003, 0), (.002, .014), (-.002, .016)], 14, 'y'), (0, .001, 0))
        if L > 1: [put('paddle', 'silver', lib.box((.05, .004, .085), .002, 1), (s*(R-.045), -.040, .018)) for s in (1, -1)]
    kit.add('column', 'interior', *lib.move(lib.box((.10, .30, .085), .02, 1), M, o+M@np.array([0, -.185, -.012])), 'interior', False)
    if L > 1: [kit.add('stalk', 'gloss', *lib.tube([o+M@np.array([s*.05, -.055, .0]), o+M@np.array([s*.165, -.048, .022])], [.006, .0085], 6), 'interior', False) for s in (1, -1)]
def dash(kit, q, x):
    L = kit.level; hd, z0, col, st = q['dash'], q['dash_h'], q['colours'], q['style']; front = q.get('dash_front', .42); w1 = q.get('dash_w', .70); wl = q.get('wheel_h')
    ws = np.linspace(-w1, w1, [7, 13, 31][L]); hump = lambda w: .042*np.exp(-((w-x)/.19)**4); rows = []
    head = lambda l, w: np.nan_to_num(ats(kit.U, 'top', [(l, abs(w))])[0][0, 2], nan=9)-.022
    prof = [(front, -.015), (front+.10, -.005), (hd-.10, .000), (hd-.03, .0), (hd, -.012), (hd-.02, -.045), (hd-.035, -.125), (hd-.01, -.150), (hd-.01, -.235), (hd-.10, -.31), (hd-.16, -.44)] if st == 'modern' else [(front, -.01), (hd-.06, 0), (hd-.015, .002), (hd, -.012), (hd-.006, -.05), (hd-.012, -.14), (hd-.03, -.165), (hd-.15, -.19), (hd-.20, -.35)]
    for w in ws: h = hump(w); rows.append([(w, Y(l+.05*(1-(w/w1)**2)*(j > 1)-.06*(w/w1)**4), min(z0+dz+h*(1 if 1 < j < 5 else .35 if j == 1 else 0), head(l, w))) for j, (l, dz) in enumerate(prof)])
    kit.add('dash', col['dash'], *facing(lib.grid(rows, angle=50), (0, 1, .4)), 'interior', False)
    if not L: return
    Yd = Y(hd+.05); put = lambda nm, m, g, a=0.: None
    if st == 'modern':
        kit.add('instruments', 'screen', *lib.move(lib.box((.26, .008, .092), .003, 1), lib.rot('x', -.18), (x, Yd+.004, z0-.025)), 'interior', False); kit.add('centre_screen_frame', 'gloss', *lib.move(lib.box((.265, .016, .155), .006, 1), lib.rot('x', -.12), (0, Yd+.006, z0-.015)), 'interior', False); kit.add('centre_screen', 'screen', *lib.move(lib.box((.245, .004, .135), 0), lib.rot('x', -.12), (0, Yd+.0145, z0-.015)), 'interior', False); kit.add('dash_strip', 'silver', *lib.move(lib.box((.50, .010, .014), .003, 1), None, (-.40, Yd-.045, z0-.105)), 'interior', False)
        for a, w in ((.085, .10), (-.085, .10), (.60, .10), (-.60, .10)): kit.add('air_vent', 'gloss', *lib.move(lib.box((w, .020, .048), .005, 1), None, (a, Yd-.036-.03*(abs(a) > .3), z0-.122)), 'interior', False)
        if L > 1: [kit.add('climate_knob', 'silver', *lib.move(lib.turned([(.020, 0), (.020, .017), (0, .019)], 14, 'y'), None, (a, Yd-.055, z0-.205)), 'interior', False) for a in (-.075, 0, .075)]
    else:
        r = .052
        for a in q.get('dials', (-.062, .062)): kit.add('dial', 'chrome', *lib.move(lib.turned([(.010, r*.94), (.012, r), (-.01, r*1.04)], 24 if L > 1 else 10, 'y', 50), None, (x+a, Yd-.012, z0-.045)), 'interior', False); kit.add('dial_face', 'screen', *lib.move(lib.turned([(.004, 0), (.004, r*.95)], 24 if L > 1 else 10, 'y'), None, (x+a, Yd-.012, z0-.045)), 'interior', False)
        kit.add('radio', 'gloss', *lib.move(lib.box((.19, .018, .056), .003, 1), None, (0, Yd-.02, z0-.12)), 'interior', False); kit.add('dash_strip', q.get('dashtrim', 'silver'), *lib.move(lib.box((.9, .008, .016), .002, 1), None, (-.22, Yd-.022, z0-.080)), 'interior', False)
def keep_in(kit, first, m=.018):
    """nothing of the cabin may stand out of the body or through the glass: corners too close to the skin are moved in"""
    for q in kit.parts[first:]:
        if q['group'] != 'interior' or q['name'] == 'headliner': continue
        k = np.flatnonzero(kit.U.f(q['V']) > -m)
        if len(k): P_, N_ = kit.U.project(q['V'][k]); q['V'] = q['V'].copy(); q['V'][k] = P_-N_*m
def build(kit):
    q = kit.c.p['cabin_']; p = kit.c.p; L = kit.level; x = q['x']; U = kit.U; c = kit.c
    if not p['cabin']: return
    first = len(kit.parts)
    hx = [x, Y(q['head']), q['head_h']]; kit.facts['head'] = hx; steering(kit, q, x); dash(kit, q, x)
    kit.add('helmet', 'helmet', *lib.move(lib.turned([(.135, 0), (.10, .09), (0, .128), (-.10, .10), (-.13, .05)], 12, 'z', 70), None, hx), 'driver', False)
    o = np.array(kit.facts['steering']['at']); [kit.add('glove', 'trim', *lib.move(lib.box((.05, .09, .085), .02, 1), None, o+[s*.165, .02, .03]), 'driver', False) for s in (1, -1)]
    for s in (1, -1): seat(kit, q, s*x)
    f = q['floor']; lb = q['bulk']; col = q['colours']; w0 = min(at(U, 'side', l, f+.05)[0][0] for l in np.linspace(.62, lb-.1, 5))-.07; rw = p['r']+p['arch']+.045; free = min(q_['face']-q_['width'] for q_ in (p['wheels']['front'], p['wheels']['rear']))-.085; lf = min(lb, WB-rw-.02)
    over = lambda l: p['r']+math.sqrt(max(rw*rw-(l-WB)**2, 0)) if abs(l-WB) < rw else 0.   # height of the rear wheel box at l: the lining stays above it
    kit.add('cabin_floor', 'interior', *facing(lib.grid([[(-w0, Y(.15), f), (-w0, Y(lf), f)], [(w0, Y(.15), f), (w0, Y(lf), f)]]), (0, 0, 1)), 'interior', False)
    if q.get('rear_seat'):   # rear bench
        l = q['rear_seat']; z = float(np.clip((float(U.F.roof(l+.25))-f)/1.08, .66, 1)); h = f+.26*z; w = q.get('rear_w', min(.60, at(U, 'side', l, h+.25)[0][0]-.13)); pad(kit, 'rear_cushion', col['seat'], [(l-.38, h-.02, w, .06, .0), (l-.2, h+.02, w, .07, 0), (l+.06, h-.01, w, .07, 0)], 0, 0); pad(kit, 'rear_back', col['seat'], [(l+.10, h+.02, w, .06, 0), (l+.18, h+.28*z, w, .06, 0), (l+.27, h+.52*z, w*.95, .05, 0)], 0, 0)
        if L and q.get('rear_rests', SPEC['year'] >= 1988): [pad(kit, 'rear_headrest', col['seat'], [(l+.275, h+.56*z, .11, .035, 0), (l+.295, h+.64*z, .12, .038, 0), (l+.31, h+.70*z, .10, .028, 0)], 0, 0, x=a) for a in (w*.58, -w*.58)]
    sh = q.get('shelf_h', p['belt']-.02); zs = np.linspace(f, sh, 4); wz = [max(at(U, 'side', lb-.02, max(z, .30))[0][0]-.05, .3) if z > over(lb) else free for z in zs]; kit.add('bulkhead', 'interior', *facing(lib.grid([[(a*w, Y(lb), z) for z, w in zip(zs, wz)] for a in np.linspace(-1, 1, 5)]), (0, -1, 0)), 'interior', False)
    le = q.get('shelf_to', WB+.45); rows = []
    for l in np.linspace(lb, le, 4): w = at(U, 'side', l, sh+.03)[0][0]; w = (w if np.isfinite(w) else .5)-.03; rows.append([(-w, Y(l), sh), (w, Y(l), sh)])
    kit.add('parcel_shelf', 'interior', *facing(lib.grid(rows), (0, 0, 1)), 'interior', False)
    if not L: return keep_in(kit, first)
    z = f+.10; kit.add('console', 'interior', *lib.move(lib.box((.155, .95, .22), .03, 1), None, (0, Y(q['seat']-.22), z)), 'interior', False); g = np.array([0, Y(q['seat']-.30), z+.11])
    kit.add('gear_boot', 'interior', *lib.move(lib.turned([(.06, .012), (.02, .040), (0, .050)], 12, 'z'), None, g), 'interior', False); kit.add('gear_lever', 'silver', *lib.tube([g+[0, 0, .05], g+[0, .015, .12]], .005, 6), 'interior', False); kit.add('gear_knob', 'gloss', *lib.move(lib.turned([(.026, 0), (.018, .018), (0, .023), (-.018, .015), (-.024, .006)], 12, 'z', 70), None, g+[0, .018, .138]), 'interior', False)
    if L > 1: kit.add('handbrake', 'interior', *lib.tube([g+[.045, .22, .0], g+[.045, .10, .075]], [.011, .014], 8), 'interior', False)
    # door cards: from the window line down to the sill, arm rest and pocket
    l0, l1 = q.get('card_from', q['dash']-.12), lb-.02; ls = np.linspace(l0, l1, 14 if L > 1 else 7); rows = []; clear = lambda l: max(over(l+(ls[1]-ls[0])*k) for k in (-1, -.5, 0, .5, 1)) if L < 2 else over(l)   # few columns: stay clear of the arch between them too
    for l in ls:
        r = []
        for h, dx in ((p['belt']+.005, .040), (p['belt']-.035, .070), (.80, .085), (.735, .125), (.705, .125), (.690, .090), (.50, .085), (.46, .110), (.34, .105), (f, .09)): h = max(h, clear(l)); s = at(U, 'side', l, h)[0]; r.append((s[0]-dx, s[1], h))
        rows.append(r)
    kit.add('door_card', col.get('card', 'interior'), *facing(lib.grid(rows, angle=45), (-1, 0, 0)), 'interior')
    if L > 1:
        for l in q.get('card_handles', (q['seat']-.30,)): s = at(U, 'side', l, .78)[0]; kit.add('door_pull', 'silver', *lib.move(lib.box((.010, .11, .016), .003, 1), None, (s[0]-.095, s[1], .815)), 'interior')
    full = kit.full; h = cut(full, lambda V, N: np.maximum.reduce([-c.valley(V, N)-.004, -c.screen(V, N)+.004, -c.dlo(V, N)+.004]+([-c.rear(V, N)+.004] if c.rear else [])), .008); h = thin(h, .004, .003, 12, .4); kit.add('headliner', col.get('roof', 'suede'), h.V-h.N*.020, -h.N, h.T[:, ::-1], 'interior', soft=True)
    m, nn = at(U, 'top', q.get('mirror_l', 1.0), 0); kit.add('rear_view_mirror', 'gloss', *lib.move(lib.box((.24, .022, .062), .009, 2 if L > 1 else 1), lib.rot('x', -.1), m+[0, .055, -.085]), 'interior', False)
    if L > 1: kit.add('mirror_pane', 'chrome', *lib.move(lib.box((.225, .002, .050), 0), lib.rot('x', -.1), m+[0, .067, -.086]), 'interior', False); kit.add('mirror_stem', 'gloss', *lib.tube([m-nn*.012, m+[0, .045, -.075]], .008, 6), 'interior', False)
    if p['glass'].get('visors', True) and L > 1: [kit.add('sun_visor', col.get('roof', 'suede'), *lib.move(lib.box((.36, .15, .014), .005, 1), lib.rot('x', q.get('visor_tilt', .25)), (s*x, Y(q.get('mirror_l', 1.0)+.20), float(U.F.roof(q.get('mirror_l', 1.)+.20))-.085)), 'interior', False) for s in (1, -1)]

    keep_in(kit, first)
