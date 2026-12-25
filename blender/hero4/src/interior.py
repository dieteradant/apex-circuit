"""Cabin of the circuit car: tub, two shell seats, cage, dash with display, wheel, belts and a driver. Driver on the left (x > 0, the car faces -y)."""
import numpy as np, math, lib, skin
from params import *
from trim import *
from panels import *
from details import at, ats, Y, solid, fix, sq
def shellseat(kit, x, l0, L, z0=0):
    # sections from the knees to the head: (l, h, half width, height of the side wing)
    prof = np.array([(-.30, .235, .20, .06), (-.20, .215, .205, .10), (-.05, .195, .205, .13), (.08, .200, .20, .13), (.17, .260, .20, .12), (.235, .38, .205, .10), (.29, .52, .215, .10), (.335, .66, .225, .11), (.362, .74, .232, .125), (.380, .81, .190, .20), (.394, .89, .160, .215), (.402, .945, .148, .19), (.406, .965, .130, .12)]); prof[:, 1] += z0; u = np.linspace(-1, 1, 13 if L > 1 else 5); d = np.gradient(prof[:, :2], axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); P_ = []
    for (l, z, w, b), t in zip(prof, d): nl, nz = -t[1], t[0]; P_.append([(x+w*np.sign(a)*abs(a)**.8, Y(l0+l)+nl*b*abs(a)**4, z+nz*b*abs(a)**4) for a in u])
    P_ = np.array(P_); lv = 1 if L > 1 else 0; kit.add('seat', 'carbon', *lib.shell(P_[:, ::2] if L < 2 else P_, .014, 0), 'interior', False)
    if L: nn = np.array([(0, -t[1], t[0]) for t in d])[:, None]*.018; q = P_+nn; pads = [(1, 5, 2, -2), (5, 8, 2, -2), (8, 10, 2, -2), (9, 12, 1, 4), (9, 12, -4, -1)] if L > 1 else [(1, -1, 1, -1)]
    for a, b, e, f in pads if L else ():
        w = q[a:b, e:f].copy(); m = w.mean((0, 1)); w = m+(w-m)*.95; kit.add('seat_pad', 'suede', *lib.shell(w, .014, 0), 'interior', False)
def harness(kit, x, l0, L, z0):
    """empty seat with its six-point belts laid over the shell"""
    if L < 2: return
    for s in (1, -1):
        for p, w in (([(x+s*.085, l0+.40, .800), (x+s*.080, l0+.318, .730), (x+s*.062, l0+.262, .58), (x+s*.040, l0+.185, .40), (x+s*.018, l0+.095, .285)], .024), ([(x+s*.200, l0+.13, .30), (x+s*.120, l0+.11, .262), (x+s*.02, l0+.085, .272)], .024)):
            q = np.array(p); q[:, 1] -= WB/2; q[:, 2] += z0; u = np.linspace(0, 1, 11); t = np.linspace(0, 1, len(q)); q = np.stack([skin.spline(t, q[:, a], u) for a in range(3)], 1); d = np.gradient(q, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); n = np.cross(d, [1, 0, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True); n *= np.sign(n[:, 2:3]+1e-9); b = np.cross(n, d)
            kit.add('belt', 'red', *solid(np.array([[r+b_*c+n_*e for c, e in ((-w, .008), (w, .008), (w, .012), (-w, .012))] for r, n_, b_ in zip(q, n, b)]), True, 40), 'interior', False)
    o = np.array([x, Y(l0+.082), .288+z0]); kit.add('buckle', 'metal', *lib.move(lib.turned([(-.004, .034), (.010, .032), (.014, .026), (.014, 0)], 18, 'z'), lib.rot('x', .35), o), 'interior', False)
def bent(pts, r, k):
    """straight tubes with bends of one radius, as a tube bender makes them"""
    P_ = [np.asarray(p, float) for p in pts]; out = [P_[0]]
    for a, b, c in zip(P_, P_[1:], P_[2:]):
        u, v = a-b, c-b; lu, lv = np.linalg.norm(u), np.linalg.norm(v); d = min(r, lu*.45, lv*.45); s, e = b+u/lu*d, b+v/lv*d
        for t in np.linspace(0, 1, k): out.append(s*(1-t)**2+2*b*t*(1-t)+e*t*t)
    return np.array(out+[P_[-1]])
def cage(kit, U, L, top):
    """straight tubes close to pillar and roof: main hoop, roof cross, a leg that follows the windscreen pillar down to the dash, door bars, gussets at the joints"""
    if not L: return
    r, n = .021, 10 if L > 1 else 4; T = lambda pts, r=r, R=.075: kit.add('cage', 'cage', *lib.tube(bent(pts, R, 5 if L > 1 else 2), r, n), 'interior')
    t = lambda l, w, d=.052: (lambda q: q[0]-q[1]*d)(at(U, 'top', l, w)); bx = lambda l, h, d: (lambda q: np.array([min(q[0]-d, .585 if h > .5 else .572), q[1], h]))(at(U, 'side', l, h)[0]); lb = c_['bulk']; dl = c_['dash']; bl = c_.get('belt', .82)
    # where the pillar really runs: the edge of the windscreen, looked up from in front at a few heights
    S = c_['lines']; pil = []; zt = t(c_['head']+.02, .30)[2]
    for h in np.linspace(bl+.06, zt-.02, 4):
        w = np.linspace(.30, .85, 56); p, m = ats(U, 'front', np.stack([w, 0*w+h], 1)); ok = np.isfinite(p).all(1); v = np.full(56, 9.); v[ok] = S.screen(p[ok], m[ok]); k = np.flatnonzero(v < .0)
        if len(k): q, nn = p[k[-1]], m[k[-1]]; pil.append(q-nn*.050+np.array([.012, 0, 0]))
    pil = np.array(pil); f = lambda z: np.array([np.interp(z, pil[:, 2], pil[:, a]) for a in range(3)]) if len(pil) > 1 else pil[0]
    side = lambda l, h, d: np.array([float(U.F.side(l)-U.F.p['tumble']*(h-.78)-U.F.p['sidec']*(h-.78)**2)-d, Y(l), h]); a_top = pil[-1]; a_low = pil[0]; foot = np.array([a_low[0]+.02, a_low[1]-.02, .30]); w_ = min(a_top[0], .56); corner = t(c_['head']+.03, w_)
    T([side(lb, bl, .13)*[1, 1, 0]+[0, 0, .20], side(lb, bl+.02, .10), t(lb, .48), t(lb, 0)], R=.13); T([t(lb, .47), corner, a_low, foot], R=.10); T([corner*[1, 1, 1], t(c_['head']+.03, 0)*[1, 1, 1]], .019); T([side(lb, bl, .12), np.array([0, Y(lb), .30])], .018); T([t(lb, .02), side(lb, .40, .16)], .017)
    T([bx(dl+.10, .34, .200), bx(lb-.03, .60, .190)], .018); T([bx(dl+.10, .60, .200), bx(lb-.03, .34, .190)], .018); T([bx(dl+.10, .66, .175)+[.02, 0, 0], bx(lb-.03, .66, .175)+[.045, 0, 0]], .018)
    if L > 1:   # gusset plates with a hole's worth of dark in the corner of the joints
        for a, b, c in ((corner, corner+(t(lb, .47)-corner)*.16, corner+(a_low-corner)*.16), (t(lb, .47), t(lb, .47)+(corner-t(lb, .47))*.16, t(lb, .47)+(side(lb, bl+.02, .10)-t(lb, .47))*.20)):
            m = np.cross(b-a, c-a); m /= np.linalg.norm(m); P0 = np.array([a, b, c]); kit.add('gusset', 'cage', *lib.harden(np.vstack([P0+m*.003, P0-m*.003]), np.array([[0, 1, 2], [3, 5, 4]]), 30), 'interior')
def net(kit, U, c, L):
    """window net inside the driver's door: straps two centimetres wide, held by a rod at the top"""
    if L < 2: return
    l0, l1 = c_['dash']+.36, c_['bulk']-.20; hv = lambda l: c.valley_h(l)+.012; lo = [hv(l) for l in (l0, l1)]; side = lambda l, h: (lambda q: q[0]-q[1]*.045)(at(U, 'side', l, h)); hi = []
    for l in (l0, l1):
        z = np.linspace(.82, 1.12, 31); p, m = ats(U, 'side', np.stack([0*z+l, z], 1)); ok = np.isfinite(p).all(1); v = np.full(31, 9.); v[ok] = c.dlo(p[ok], m[ok]); k = np.flatnonzero(v < 0); hi.append(z[k[-1]]+.012 if len(k) else 1.0)
    P_ = lambda u, v: side(l0+(l1-l0)*u, (lo[0]+(lo[1]-lo[0])*u)*(1-v)+(hi[0]+(hi[1]-hi[0])*u)*v); V, T, N, n = [], [], [], 0
    def strap(a, b, w, k=6):
        nonlocal n
        q = np.array([P_(*(np.array(a)*(1-t)+np.array(b)*t)) for t in np.linspace(0, 1, k)]); d = np.gradient(q, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); m = np.array([.95, 0, .3]); s = np.cross(d, m); s /= np.linalg.norm(s, axis=1, keepdims=True); V.append(np.concatenate([q-s*w/2, q+s*w/2])); N.append(np.tile(m/np.linalg.norm(m), (2*k, 1))); i = np.arange(k-1); T.append(n+np.concatenate([np.stack([i, i+1, i+k+1], 1), np.stack([i, i+k+1, i+k], 1)])); n += 2*k
    for v in (.12, .40, .68): strap((0, v), (1, v), .020)
    for u in np.linspace(.04, .96, 6): strap((u, 0), (u, .98), .018, 4)
    V, N, T = np.vstack(V), np.vstack(N), np.concatenate(T); kit.add('window_net', 'net', np.vstack([V, V-N*.002]), np.vstack([N, -N]), np.concatenate([T, T[:, ::-1]+len(V)]), 'interior', False); q = np.array([P_(u, 1.) for u in np.linspace(-.04, 1.04, 7)]); kit.add('net_rod', 'metal', *lib.tube(q, .006, 7), 'interior', False)
c_ = {}
def build(kit, U, X, c):
    L = kit.level; cab = c.p['cab']; c_.clear(); c_.update(cab); c_['lines'] = c; lf = cab.get('lift', 0); l0 = cab['seat']; xd = .345; fl = .175; hd = cab['dash']
    headroom = lambda l, x: np.nan_to_num(ats(U, 'top', [(l, abs(x))])[0][0, 2], nan=9)
    ws = np.linspace(-.72, .72, [7, 11, 27][L]); rows = []
    for w in ws: h = .030*np.exp(-((w-xd)/.17)**4); rows.append([(w*(.86 if l < hd-.05 and z < .6 else 1), Y(l), min(z+lf*.8, headroom(l, w)-.030)) for l, z in ((hd-.30, hd*0+.70), (hd-.16, .735), (hd-.06, .748+h*.8), (hd, .752+h), (hd+.012, .735+h), (hd-.005, .70), (hd+.01, .655), (hd+.03, .630), (hd+.02, .56), (hd-.10, .46), (hd-.25, .36))])
    kit.add('dash', 'suede', *(lambda g: g if g[1][:, 1].mean() > 0 or g[1][:, 2].mean() > 0 else (g[0], -g[1], g[2][:, ::-1]))(lib.grid(rows, angle=50)), 'interior', False)
    if L:
        kit.add('display_frame', 'gloss', *lib.move(lib.box((.235, .022, .115), .008, 2), lib.rot('x', -.22), (xd, Y(hd+.020), .745+lf*.8)), 'interior', False); kit.add('display', 'screen', *lib.move(lib.box((.215, .004, .097), .002, 1), lib.rot('x', -.22), (xd, Y(hd+.0325), .746+lf*.8)), 'interior', False)
        kit.add('switch_panel', 'carbon', *lib.move(lib.box((.24, .02, .20), .008, 1), lib.rot('x', -.30), (0, Y(hd+.055), .600+lf*.8)), 'interior', False); [kit.add('switch', m, *lib.move(lib.turned([(0, .008), (.012, .007), (.014, .005), (.014, 0)], 5, 'y'), lib.rot('x', -.30), (x, Y(hd+.066), z+lf*.8)), 'interior', False) for z, y in ((.65, 0), (.605, .01), (.56, .02)) for x, m in ((-.075, 'red'), (-.025, 'metal'), (.025, 'amber'), (.075, 'metal')) if L > 1]
        for x in (-.55, -.12, .12, .60): kit.add('air_vent', 'gloss', *lib.move(sq([(.012, .030), (.012, .026), (-.02, .022), (-.02, 0)], 16) if False else lib.turned([(-.02, 0), (-.02, .022), (.012, .026), (.012, .030), (0, .032)][::-1], 14, 'y'), None, (x, Y(hd+.028), .690+lf*.8)), 'interior', False)
        o = np.array([xd, Y(l0-.345), .735+lf]); kit.facts = {**getattr(kit, 'facts', {}), 'hands': o.tolist(), 'skull': [xd, Y(l0+.255), .925+lf]}; M = lib.rot('x', .30); q = np.array([(-.135, .070), (-.150, .020), (-.140, -.055), (-.080, -.085), (.080, -.085), (.140, -.055), (.150, .020), (.135, .070)]); rim = curve([(a, b, .03) for a, b in q[[0, 1, 2, 3]]], False); g = [lib.tube(np.c_[s*rim[:, 0], 0*rim[:, 0], rim[:, 1]], .0155, 8 if L > 1 else 4, ry=1.2) for s in (1, -1)]+[lib.tube([(-.135, 0, .070), (0, .006, .080), (.135, 0, .070)], .010, 6), lib.box((.215, .022, .115), .012, 2)]; kit.add('steering_wheel', 'suede', *lib.move(lib.join(*g), M, o), 'interior', False); kit.add('wheel_display', 'screen', *lib.move(lib.box((.10, .004, .055), .002, 1), M, o+M@np.array([0, .013, .018])), 'interior', False); kit.add('column', 'trim', *lib.tube([o, o+M@np.array([0, -.30, -.0])], .030, 8), 'interior', False)
        if L > 1: [kit.add('wheel_button', m, *lib.move(lib.turned([(0, .007), (.006, .006), (.006, 0)], 8, 'y'), M, o+M@np.array([x, .011, z])), 'interior', False) for x, z, m in ((-.082, .03, 'red'), (.082, .03, 'metal'), (-.082, 0, 'amber'), (.082, 0, 'metal'), (-.04, -.035, 'metal'), (.04, -.035, 'red'))]
    shellseat(kit, xd, l0, L, lf); harness(kit, xd, l0, L, lf); cage(kit, U, L, headroom); net(kit, U, c, L)
    if L > 1:   # the passenger's side holds the bottle, the electronics and the cooler hose
        A = lambda nm, m, g: kit.add(nm, m, *g, 'interior', False); A('bottle', 'red', lib.move(lib.turned([(-.20, 0), (-.20, .045), (-.17, .062), (.14, .062), (.18, .035), (.21, .020), (.215, 0)][::-1], 18, 'x'), None, (-.36, Y(l0+.02), .265))); [A('bottle_strap', 'metal', lib.move(lib.turned([(-.010, .0645), (.010, .0645)], 18, 'x'), None, (-.36+x, Y(l0+.02), .265))) for x in (-.09, .08)]
        A('ecu', 'trim', lib.move(lib.box((.22, .17, .07), .008, 2), None, (-.36, Y(l0-.36), .225))); [A('ecu_plug', 'metal', lib.move(lib.turned([(0, .013), (.022, .013), (.022, 0)], 8, 'y'), None, (-.42+.05*i, Y(l0-.275), .225))) for i in range(3)]
    kit.add('tunnel_box', 'carbon', *lib.move(lib.box((.17, 1.15, .22), .03, 1), None, (0, Y(l0-.05), .27)), 'interior', False); lb = cab['bulk']+.08
    wf = min(at(U, 'side', q, .22)[0][0] for q in np.linspace(.65, lb, 5))-.09; kit.add('cabin_floor', 'interior', *lib.grid([[(-wf, Y(-.1), fl), (-wf, Y(lb), fl)], [(wf, Y(-.1), fl), (wf, Y(lb), fl)]], flip=True), 'interior', False)
    zs = np.linspace(.16, 1.12, 10); side = np.array([(lambda q: q[0, 0] if np.isfinite(q[0, 0]) else 0.)(ats(U, 'side', [(lb-.05, z)])[0])-.048 for z in zs]).clip(0); kit.add('bulkhead', 'suede', *(lambda g: g if g[1][:, 1].mean() < 0 else (g[0], -g[1], g[2][:, ::-1]))(lib.grid([[(x*w, Y(lb-.05), z) for z, w in zip(zs, side)] for x in np.linspace(-1, 1, 5)])), 'interior', False)
    if L:
        xc = cab.get('card', 0); lg = SPEC['wingf'] and cab.get('gill', .74); ls = np.linspace(hd-.07, lb-.06, 12); hs = [(c.valley_h(l)-.004, .035) for l in ls]; rows = [[(lambda q: (min(q[0], at(U, 'side', l, .20)[0][0]+(.0 if z < .3 else .03) if z < .5 else 9)-dx-(.12*float(np.clip((lg-l)/.10, 0, 1)) if z < .66 else 0), q[1], z))(at(U, 'side', l, min(max(z, .32), .70))[0]) for z, dx in ((hv, .050+xc), (hv-.03, .070+xc), (.62, .078), (.52, .086), (.49, .074), (.36, .070), (.215, .070))] for l, (hv, _) in zip(ls, hs)]; kit.add('door_card', 'suede', *(lambda g: g if g[1][:, 0].mean() < 0 else (g[0], -g[1], g[2][:, ::-1]))(lib.grid(rows, angle=50)), 'interior')
        p = cut(X['full'], lambda V, N: np.maximum.reduce([-c.valley(V, N)+.01, yl(V)-lb-.02, -c.screen(V, N)+.02, -c.dlo(V, N)+.02]), .008); p = thin(p, .004, .003, 12, .4); kit.add('headliner', 'suede', p.V-p.N*.018, -p.N, p.T[:, ::-1], 'interior', soft=True)
        kit.add('rear_view_mirror', 'gloss', *lib.move(lib.box((.23, .018, .050), .008, 2), lib.rot('x', .1), (0, Y(cab['head']-.10), cab['mirror_h'])), 'interior', False)
