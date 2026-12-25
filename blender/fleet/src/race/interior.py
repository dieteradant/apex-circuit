"""Cabin of the circuit car: tub, two shell seats, cage, dash with display, wheel, belts and a driver. Driver on the left (x > 0, the car faces -y)."""
import numpy as np, math, lib, skin
from params import *
from trim import *
from panels import *
from details import at, ats, Y, solid, fix, sq
def shellseat(kit, x, l0, L):
    # sections from the knees to the head: (l, h, half width, height of the side wing)
    prof = np.array([(-.30, .235, .20, .06), (-.20, .215, .205, .10), (-.05, .195, .205, .13), (.08, .200, .20, .13), (.17, .260, .20, .12), (.235, .38, .205, .10), (.29, .52, .215, .10), (.335, .66, .225, .11), (.365, .76, .215, .10), (.385, .84, .165, .12), (.40, .92, .150, .13), (.405, .965, .135, .10)]); u = np.linspace(-1, 1, 9 if L > 1 else 5); d = np.gradient(prof[:, :2], axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); P_ = []
    for (l, z, w, b), t in zip(prof, d): nl, nz = -t[1], t[0]; P_.append([(x+w*np.sign(a)*abs(a)**.8, Y(l0+l)+nl*b*abs(a)**4, z+nz*b*abs(a)**4) for a in u])
    P_ = np.array(P_); lv = 1 if L > 1 else 0; kit.add('seat', 'carbon', *lib.shell(P_, .014, 0) if L < 2 else lib.shell(P_[:, ::2], .014, 1), 'interior', False)
    if L: nn = np.array([(0, -t[1], t[0]) for t in d])[:, None]*.018; i = slice(1, None); q = (P_+nn)[1:-1, 1:-1]; q = x*np.array([1, 0, 0])+(q-[x, 0, 0])*[.90, 1, 1]; kit.add('seat_pad', 'suede', *lib.shell(q, .016, 0), 'interior', False)
def driver(kit, x, l0, L):
    if not L: kit.add('helmet', 'helmet', *lib.move(lib.turned([(-.13, 0), (-.09, .10), (0, .13), (.09, .10), (.13, 0)][::-1], 10, 'z'), None, (x, Y(l0+.27), .925)), 'interior', False); return
    n = 28 if L > 1 else 12; o = np.array([x, Y(l0+.255), .925]); a = np.linspace(-np.pi, np.pi, n+1); e = np.linspace(-1.05, np.pi/2, 15 if L > 1 else 7); f = lambda A, E: o+np.stack([.122*np.cos(E)*np.sin(A), -.150*np.cos(E)*np.cos(A)*(1+.10*np.clip(-np.sin(E), 0, 1)*np.clip(np.cos(A), 0, 1))+.006, .138*np.sin(E)], -1)
    A, E = np.meshgrid(a, e, indexing='ij'); kit.add('helmet', 'helmet', *fix(lib.grid(f(A, E)), o), 'interior', False); A, E = np.meshgrid(np.linspace(-1.25, 1.25, 15), np.linspace(-.18, .46, 6), indexing='ij'); kit.add('visor', 'gloss', *fix(lib.grid(o+(f(A, E)-o)*1.022), o), 'interior', False)
    if L > 1: A, E = np.meshgrid(a, np.linspace(.62, .80, 3), indexing='ij'); kit.add('helmet_band', 'red', *fix(lib.grid(o+(f(A, E)-o)*1.006), o), 'interior', False)
    secs = [(.02, .30, .165, .120), (.10, .42, .160, .120), (.17, .55, .175, .125), (.215, .67, .195, .120), (.235, .755, .185, .095), (.245, .805, .095, .070), (.25, .86, .070, .066)]; b = np.linspace(0, 2*np.pi, 17)[:-1]; G = np.array([[(x+w*np.sign(math.cos(t))*abs(math.cos(t))**.8, Y(l0+l)+d*math.sin(t), z-.35*d*math.sin(t)) for t in b] for l, z, w, d in secs]); kit.add('torso', 'suit', *solid(G, True, 70), 'interior', False)
    pp = lambda pts, r, mat, nm: kit.add(nm, mat, *lib.tube(np.stack([skin.spline(np.linspace(0, 1, len(pts)), [p[k] for p in pts], np.linspace(0, 1, 11 if L > 1 else 5)) for k in range(3)], 1), np.interp(np.linspace(0, 1, 11 if L > 1 else 5), np.linspace(0, 1, len(r)), r), 9 if L > 1 else 5), 'interior', False)
    for s in (1, -1): h = (x+s*.150, Y(l0-.33), .735); pp([(x+s*.175, Y(l0+.235), .745), (x+s*.265, Y(l0+.06), .575), (x+s*.215, Y(l0-.16), .640), (x+s*.155, Y(l0-.30), .735)], [.062, .050, .042, .034], 'suit', 'arm'); kit.add('glove', 'trim', *lib.move(lib.box((.050, .095, .085), .022, 2), lib.rot('x', .5), h), 'interior', False); pp([(x+s*.09, Y(l0+.02), .33), (x+s*.12, Y(l0-.38), .43), (x+s*.10, Y(l0-.72), .27)], [.088, .072, .052], 'suit', 'leg')
    if L > 1:
        for s in (1, -1): p = [(x+s*.095, Y(l0+.345), .82), (x+s*.092, Y(l0+.225), .862 if False else .835), (x+s*.085, Y(l0+.128), .735), (x+s*.060, Y(l0+.045), .56), (x+s*.02, Y(l0-.075), .40)]; q = np.array(p); u = np.linspace(0, 1, 12); q = np.stack([skin.spline(np.linspace(0, 1, 5), q[:, k], u) for k in range(3)], 1); kit.add('belt', 'red', *solid(np.array([[r+[c, 0, 0]+np.array([0, -d, d*.6]) for c, d in ((-.026, 0), (.026, 0), (.026, .004), (-.026, .004))] for r in q]), True, 40), 'interior', False)
def bent(pts, r, k):
    """straight tubes with bends of one radius, as a tube bender makes them"""
    P_ = [np.asarray(p, float) for p in pts]; out = [P_[0]]
    for a, b, c in zip(P_, P_[1:], P_[2:]):
        u, v = a-b, c-b; lu, lv = np.linalg.norm(u), np.linalg.norm(v); d = min(r, lu*.45, lv*.45); s, e = b+u/lu*d, b+v/lv*d
        for t in np.linspace(0, 1, k): out.append(s*(1-t)**2+2*b*t*(1-t)+e*t*t)
    return np.array(out+[P_[-1]])
def cage(kit, U, L, top):
    if not L: return
    r, n = .020, 9 if L > 1 else 5; T = lambda pts, m=22, r=r: kit.add('cage', 'cage', *lib.tube(bent(pts, .11, 5 if L > 1 else 2), r, n), 'interior')
    s = lambda l, h, d=.060: (lambda q: q[0]-q[1]*d)(at(U, 'side', l, h)); t = lambda l, w, d=.050: (lambda q: q[0]-q[1]*d)(at(U, 'top', l, w)); lb = c_['bulk']+.0
    dl = c_['dash']; bl = c_.get('belt', .82); sw = lambda l, h, d: np.array([float(U.F.side(l)-U.F.p['tumble']*(h-.78)-U.F.p['sidec']*(h-.78)**2)-d, Y(l), h]); hoop = [sw(lb, bl, .14)*[1, 1, 0]+[0, 0, .2], sw(lb, bl, .11), t(lb, .46), t(lb, .22), t(lb, 0)]; T(hoop, 30); T([t(lb, .50), t(lb-.35, .50), t(c_['head']+.10, .49), s(c_['head']-.32, bl+.10, .055), s(dl-.10, bl-.02, .16), s(dl-.10, bl-.04, .19)*[1, 1, 0]+[0, 0, .22]], 34); T([t(c_['head']+.10, .47), t(c_['head']+.10, 0)], 10); T([sw(lb, bl-.02, .14), np.array([0, Y(lb), .30])], 8, .018); bx = lambda l, h, d: at(U, 'side', l, h)[0]*[1, 1, 0]+[-d, 0, h]; T([bx(dl+.10, .30, .20), bx(lb, .62, .24)], 6, .018); T([bx(dl+.10, .60, .22), bx(lb, .30, .20)], 6, .018)
c_ = {}
def build(kit, U, X, c):
    L = kit.level; cab = c.p['cab']; c_.update(cab); l0 = cab['seat']; xd = .345; fl = .175; hd = cab['dash']
    headroom = lambda l, x: np.nan_to_num(ats(U, 'top', [(l, abs(x))])[0][0, 2], nan=9)
    ws = np.linspace(-.72, .72, [7, 11, 27][L]); rows = []
    for w in ws: h = .030*np.exp(-((w-xd)/.17)**4); rows.append([(w, Y(l), min(z, headroom(l, w)-.030)) for l, z in ((hd-.30, hd*0+.70), (hd-.16, .735), (hd-.06, .748+h*.8), (hd, .752+h), (hd+.012, .735+h), (hd-.005, .70), (hd+.01, .655), (hd+.03, .630), (hd+.02, .56), (hd-.10, .46), (hd-.25, .36))])
    kit.add('dash', 'suede', *(lambda g: g if g[1][:, 1].mean() > 0 or g[1][:, 2].mean() > 0 else (g[0], -g[1], g[2][:, ::-1]))(lib.grid(rows, angle=50)), 'interior', False)
    if L:
        kit.add('display_frame', 'gloss', *lib.move(lib.box((.235, .022, .115), .008, 2), lib.rot('x', -.22), (xd, Y(hd+.020), .745)), 'interior', False); kit.add('display', 'screen', *lib.move(lib.box((.215, .004, .097), .002, 1), lib.rot('x', -.22), (xd, Y(hd+.0325), .746)), 'interior', False)
        kit.add('switch_panel', 'carbon', *lib.move(lib.box((.24, .02, .20), .008, 1), lib.rot('x', -.30), (0, Y(hd+.055), .600)), 'interior', False); [kit.add('switch', m, *lib.move(lib.turned([(0, .008), (.012, .007), (.014, .005), (.014, 0)], 8, 'y'), lib.rot('x', -.30), (x, Y(hd+.066), z)), 'interior', False) for z, y in ((.65, 0), (.605, .01), (.56, .02)) for x, m in ((-.075, 'red'), (-.025, 'metal'), (.025, 'amber'), (.075, 'metal')) if L > 1]
        for x in (-.55, -.12, .12, .60): kit.add('air_vent', 'gloss', *lib.move(sq([(.012, .030), (.012, .026), (-.02, .022), (-.02, 0)], 16) if False else lib.turned([(-.02, 0), (-.02, .022), (.012, .026), (.012, .030), (0, .032)][::-1], 14, 'y'), None, (x, Y(hd+.028), .690)), 'interior', False)
        o = np.array([xd, Y(l0-.345), .735]); M = lib.rot('x', .30); q = np.array([(-.135, .070), (-.150, .020), (-.140, -.055), (-.080, -.085), (.080, -.085), (.140, -.055), (.150, .020), (.135, .070)]); rim = curve([(a, b, .03) for a, b in q[[0, 1, 2, 3]]], False); g = [lib.tube(np.c_[s*rim[:, 0], 0*rim[:, 0], rim[:, 1]], .0155, 8 if L > 1 else 4, ry=1.2) for s in (1, -1)]+[lib.tube([(-.135, 0, .070), (0, .006, .080), (.135, 0, .070)], .010, 6), lib.box((.215, .022, .115), .012, 2)]; kit.add('steering_wheel', 'suede', *lib.move(lib.join(*g), M, o), 'interior', False); kit.add('wheel_display', 'screen', *lib.move(lib.box((.10, .004, .055), .002, 1), M, o+M@np.array([0, .013, .018])), 'interior', False); kit.add('column', 'trim', *lib.tube([o, o+M@np.array([0, -.30, -.0])], .030, 8), 'interior', False)
        if L > 1: [kit.add('wheel_button', m, *lib.move(lib.turned([(0, .007), (.006, .006), (.006, 0)], 8, 'y'), M, o+M@np.array([x, .011, z])), 'interior', False) for x, z, m in ((-.082, .03, 'red'), (.082, .03, 'metal'), (-.082, 0, 'amber'), (.082, 0, 'metal'), (-.04, -.035, 'metal'), (.04, -.035, 'red'))]
    for x in (xd, -xd): shellseat(kit, x, l0, L)
    if P['dress']: driver(kit, xd, l0, L); cage(kit, U, L, headroom)
    kit.add('tunnel_box', 'carbon', *lib.move(lib.box((.17, 1.15, .22), .03, 1), None, (0, Y(l0-.05), .27)), 'interior', False); lb = cab['bulk']+.08
    wf = min(at(U, 'side', q, .22)[0][0] for q in np.linspace(.65, lb, 5))-.09; kit.add('cabin_floor', 'interior', *lib.grid([[(-wf, Y(-.1), fl), (-wf, Y(lb), fl)], [(wf, Y(-.1), fl), (wf, Y(lb), fl)]], flip=True), 'interior', False)
    zs = np.linspace(.16, 1.12, 10); side = np.array([(lambda q: q[0, 0] if np.isfinite(q[0, 0]) else 0.)(ats(U, 'side', [(lb-.05, z)])[0])-.03 for z in zs]).clip(0); kit.add('bulkhead', 'suede', *(lambda g: g if g[1][:, 1].mean() < 0 else (g[0], -g[1], g[2][:, ::-1]))(lib.grid([[(x*w, Y(lb-.05), z) for z, w in zip(zs, side)] for x in np.linspace(-1, 1, 5)])), 'interior', False)
    if L:
        xc = cab.get('card', 0); ls = np.linspace(hd-.07, lb-.06, 12); hs = [(c.valley_h(l)-.004, .035) for l in ls]; rows = [[(lambda q: (q[0]-dx, q[1], z))(at(U, 'side', l, min(max(z, .32), .70))[0]) for z, dx in ((hv, .050+xc), (hv-.03, .085+xc), (.60, .115), (.52, .150), (.49, .130), (.36, .10), (.18, .09))] for l, (hv, _) in zip(ls, hs)]; kit.add('door_card', 'suede', *(lambda g: g if g[1][:, 0].mean() < 0 else (g[0], -g[1], g[2][:, ::-1]))(lib.grid(rows, angle=50)), 'interior')
        p = cut(X['full'], lambda V, N: np.maximum.reduce([-c.valley(V, N)+.01, yl(V)-lb-.02, -c.screen(V, N)+.02, -c.dlo(V, N)+.02]), .008); p = thin(p, .004, .003, 12, .4); kit.add('headliner', 'suede', p.V-p.N*.018, -p.N, p.T[:, ::-1], 'interior', soft=True)
        kit.add('rear_view_mirror', 'gloss', *lib.move(lib.box((.23, .018, .050), .008, 2), lib.rot('x', .1), (0, Y(cab['head']-.10), cab['mirror_h'])), 'interior', False)
