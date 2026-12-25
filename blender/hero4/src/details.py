"""Everything that sits in or on the skin: lamps, tail light, louvres, aero parts, mirrors, wipers, small fittings, race dress."""
import numpy as np, math, lib, skin, form
from params import *
from trim import *
from panels import *
from body import planar, tube_in, MESH, FRONT, SIDE, TOP
Y = lambda l: float(l)-WB/2
RAY = dict(front=(lambda a, b: (a, Y(-1.9), b), (0, 1, 0)), rear=(lambda a, b: (a, Y(WB+1.9), b), (0, -1, 0)), side=(lambda a, b: (1.6, Y(a), b), (-1, 0, 0)), top=(lambda a, b: (b, Y(a), 1.9), (0, 0, -1)))
def ats(S, view, pts):
    """points and normals on the skin under drawn positions: front/rear (w, h), side (l, h), top (l, w); negative w = other half"""
    o, d = RAY[view]; pts = np.asarray(pts, float); O = np.array([o(*p) for p in pts]); p, ok = S.cast(O, np.tile(d, (len(O), 1)).astype(float), False, 4.); q, n = S.project(p); q = np.where(ok[:, None], q, np.nan); return q, n
def at(S, view, a, b): p, n = ats(S, view, [(a, b)]); return p[0], n[0]
def sweep(rows, sec, closed=True, angle=40, caps=True):
    """section points (k, 2) in the local frame (side, up) of every row: rows = [(origin, side, up)]"""
    G = np.array([[np.asarray(o)+np.asarray(s)*a+np.asarray(u)*b for a, b in (sec(i) if callable(sec) else sec)] for i, (o, s, u) in enumerate(rows)]); return solid(G, closed, angle, caps)
def solid(G, closed=True, angle=40, caps=True):
    """grid of sections as a closed body with outward faces"""
    g = lib.grid(G, False, closed, angle); parts = [g]
    if caps and closed:
        q = G.shape[1]
        for e in (0, -1): c = G[e].mean(0); parts.append(lib.harden(np.vstack([c, G[e]]), np.array([[0, i+1, (i+1) % q+1] for i in range(q)]), 40))
    out = []
    for k, p in enumerate(parts):
        n = np.cross(p[0][p[2][:, 1]]-p[0][p[2][:, 0]], p[0][p[2][:, 2]]-p[0][p[2][:, 0]]); m = p[0][p[2]].mean(1)
        if k == 0: mid = G.mean(1); near = mid[np.abs(m[:, None]-mid[None]).sum(2).argmin(1)]; s = (n*(m-near)).sum()
        else: e = 0 if k == 1 else -1; d = G[e].mean(0)-G[1 if e == 0 else -2].mean(0); s = (n@d).sum()
        out.append(p if s > 0 else (p[0], -p[1], p[2][:, ::-1]))
    return lib.join(*out)
def fix(g, c=None):
    n = np.cross(g[0][g[2][:, 1]]-g[0][g[2][:, 0]], g[0][g[2][:, 2]]-g[0][g[2][:, 0]]); m = g[0][g[2]].mean(1); c = m.mean(0) if c is None else np.asarray(c); return g if (n*(m-c)).sum() > 0 else (g[0], -g[1], g[2][:, ::-1])
def sq(prof, n, e=4., asp=1.0, angle=40):
    """like a turned part, but with a rounded square outline; axis x"""
    a = np.linspace(0, 2*np.pi, n, endpoint=False)+math.pi/n; k = (np.abs(np.cos(a))**e+np.abs(np.sin(a))**e)**(-1/e); return lib.grid(np.array([[(x, r*k_*math.cos(b)*asp, r*k_*math.sin(b)) for x, r in prof] for b, k_ in zip(a, k)]), True, False, angle)
def bolt(kit, p, n, r=.006, mat='metal', name='bolt', up=(0, 0, 1), group='body'):
    if kit.level > 1: M = lib.frame(n, up if abs(np.dot(n, up)) < .95 else (0, 1, 0)); kit.add(name, mat, *lib.move(lib.turned([(-.001, r), (.0018, r*.86), (.0014, 0)], 6, 'z'), M, p), group)
def lamps(kit, c, X):
    U, O, L, t = c.U, c.O, kit.level, kit.tol; LP = LAMPS[SPEC['lamp']]; lens = cut(X['outer'], Off(c.lamp, .0022*kit.e), t); hole = cut(X['outer'], Off(c.lamp, .0005), t); d = np.array([-.10, 1, -.10])
    if L == 0: kit.panel('lamp_far', 'gloss', lens)
    else: kit.panel('lamp_cover', 'lens', lens, .0012, .003)
    if L: tube_in(kit, 'lamp_wall', 'gloss', hole, [((0, 0, 0), 1.), (d*.030, .97), (d*.031, .90), (d*.075, .84)]); kit.add('lamp_floor', 'trim', hole.V.mean(0)+(hole.V-hole.V.mean(0))*.86+d*.072, hole.N, hole.T, soft=True)
    q = np.array(LP['guide']); s = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; u = np.linspace(0, s[-1], [6, 10, 26][L]); g = np.stack([skin.spline(s, q[:, k], u) for k in (0, 1)], 1); p, n = ats(O, 'front', g); p = p+d*(.013 if L else -.006)
    kit.add('light_guide', 'lamp', *lib.tube(p, .0042 if L else .0075, 8 if L > 1 else 4, ry=1.35))
    if L == 0: return
    kit.add('guide_bed', 'chrome', *lib.tube(p+d*.007, .0085, 6, ry=1.3))
    for k, (a, b, r) in enumerate(LP['units']):
        p, n = at(O, 'front', a, b); w = np.array([.16, -1, .05]); M = lib.frame(w); M = np.stack([M[:, 2], M[:, 0], M[:, 1]], 1); o = p+d*.047; m = 18 if L > 1 else 10; put = lambda g: lib.move(g, M, o)
        kit.add('unit_frame', 'gloss', *put(sq([(-.03, r*1.22), (.012, r*1.22), (.014, r*1.16), (.012, r*1.02), (-.004, r*.96)], m))); kit.add('unit_ring', 'metal', *put(sq([(.0122, r*1.165), (.0150, r*1.10), (.0122, r*1.03)], m))); kit.add('unit_cone', 'chrome', *put(sq([(.000, r*.97), (-.014, r*.62)], m))); s = np.linspace(0, 1, 5 if L > 1 else 3); kit.add('unit_lens', 'lens', *put(lib.turned(np.stack([-.012+.016*(1-s[::-1]**2), r*.80*s[::-1]], 1), m))); kit.add('unit_core', 'lamp', *put(sq([(-.0135, r*.52), (-.0125, r*.44), (-.0125, 0)], 12)))
        if L > 1: kit.add('unit_fin', 'trim', *put(lib.move(lib.box((.030, .0025, r*2.1), .0006, 1), None, (-.008, r*1.42, 0))))
class Fnline:
    """distance to a drawn open line, across the view direction"""
    def __init__(s, S, view, pts): s.ax = dict(front=(0, 2), side=(1, 2), top=(1, 0))[view]; s.q = np.array(pts, float); s.q = s.q-[WB/2, 0] if view != 'front' else s.q
    def __call__(s, V): return dist(s.q, V[:, s.ax], False)[0].__abs__()
def bar(kit, name, mat, S, pts, inset, hw, dep, view='rear', n=20, mirror=True, taper=0):
    """a rod with rounded front lying at a depth behind the skin along drawn points; hw = half height, dep = depth"""
    q = np.array(pts, float); s = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; u = np.linspace(0, s[-1], n); g = np.stack([skin.spline(s, q[:, k], u) if len(q) > 2 else np.interp(u, s, q[:, k]) for k in (0, 1)], 1); p, m = ats(S, view, g); f = np.array(RAY[view][1], float); tn = np.gradient(p, axis=0); tn /= np.linalg.norm(tn, axis=1, keepdims=True); up = np.cross(tn, f); up /= np.linalg.norm(up, axis=1, keepdims=True); e = np.ones(n) if not taper else np.clip(np.minimum(u, s[-1]-u)/taper+.35, 0, 1); p = p+f*inset
    rows = np.array([[p[i]+up[i]*hw*e[i]*a+f*dep*b for a, b in ((-1, 1), (-1, .25), (-.72, 0), (.72, 0), (1, .25), (1, 1))] for i in range(n)]); kit.add(name, mat, *solid(rows, True, 35), mirror=mirror)
def tail(kit, c, X):
    O, L = c.O, kit.level; k = [i for i, q in enumerate(c.p['recess']) if len(q) > 3 and q[3] == 'light']
    if not k: return
    f = c.recess[k[0]]; n = [6, 12, 34][L]; h0, h1, we = c.p['tailbar']; lens = cut(X['outer'], Off(f, .0010), kit.tol)
    if L: kit.panel('tail_lens', 'lens', lens, .0012, .004)
    ins = .010 if L else .001; bar(kit, 'tail_bar', 'tail', O, [(.0, h1), (we-.012, h1)], ins, .0048 if L else .007, .016, n=n); w0 = we-.250
    for i, h in enumerate(np.linspace(h1-.024, h0, 3 if L else 1)): bar(kit, 'tail_blade', 'tail' if i != 1 else 'redlens', O, [(w0+.028*i, h), (we-.004-.004*i, h+.003)], ins+.004, .0044 if L else .02, .014, n=max(n//2, 4), taper=.012)
    if L > 1:
        bar(kit, 'tail_rib', 'trim', O, [(.0, h1-.018), (w0-.03, h1-.018)], .012, .0016, .012, n=14); x = np.array([-.5, -.335, -.165, 0, .165, .335, .5])*.34
        for ch, a in zip('TORVANI', x): p, m = at(O, 'rear', -a, (h0+h1)/2-.012); kit.add('letter', 'plate', *lib.move(lib.text(ch, .030, .0016, 2, font=True), lib.frame((0, 1, .05)), p+[0, -.020, 0]), 'body', False)
def louvres(kit, c, X):
    if not c.engine: return
    if c.p.get('rearglass'):   # a window instead of the louvres
        t, q = kit.tol, X['engine']; kit.panel('rear_border', 'gloss', cut(q, Off(c.engine, .030, True), t), .0010, .0010, move=.0022); kit.panel('rear_glass', 'glass', cut(q, Off(c.engine, .030), t), .0002, .0002, move=.0022); return
    U, L = c.U, kit.level; q = X['engine']; poly = c.engine.poly; l0, l1 = poly[:, 0].min()+WB/2+.055, poly[:, 0].max()+WB/2-.045
    if L == 0: kit.panel('engine_far', 'gloss', q); return
    tube_in(kit, 'engine_wall', 'trim', cut(X['full'], Off(c.engine, .001), kit.tol*2), [((0, 0, 0), 1.), ((0, 0, -.05), .985), ((0, 0, -.30), 1.04)]); q_ = thin(cut(X['full'], Off(c.engine, -.01), kit.tol*4), .004, .003, 20, .4); kit.add('engine_tray', 'interior', q_.V*[1.04, 1, 1]-[0, 0, .295], q_.N, q_.T, soft=True); m = 7
    for k in range(m):
        l = l0+(l1-l0)*k/(m-1); side = [p for p in poly if p[1] > 0]; s = np.array(sorted([(p[0]+WB/2, p[1]) for p in side])); we = np.interp(l, s[:, 0], s[:, 1])-.006; w = np.linspace(-we, we, [5, 5, 13][L]); p, n = ats(U, 'top', np.stack([np.full(len(w), l), np.abs(w)], 1)); p[:, 0] = w; dz = np.array([0, .955, -.30]); dz /= np.linalg.norm(dz)
        sec = [(-.040, -.020), (-.036, -.0165), (.030, .0005), (.036, -.0005), (.037, -.0035), (.030, -.0045)]; sec = sec if L > 1 else [sec[0], sec[3], sec[5]]; rows = np.array([[[x, y_+a, z+b-.30*0] for a, b in sec] for x, y_, z in p]); sl = np.gradient(p[:, 2])*0; tilt = (at(U, 'top', l+.03, 0)[0][2]-at(U, 'top', l-.03, 0)[0][2])/.06; rows[..., 2] += tilt*np.array([a for a, _ in sec])[None]; kit.add('engine_louvre', 'carbon', *solid(rows, True, 35), mirror=False)
    if L > 1: engine(kit, l0, l1)
def engine(kit, l0, l1):
    ym = Y((l0+l1)/2); B = lib.box; A = lambda n, m, g, **k: kit.add(n, m, *g, 'body', k.get('mirror', False)); z = .70
    A('engine_block', 'cast', lib.move(B((.44, .62, .22), .02, 1), None, (0, ym, z-.12))); A('plenum', 'carbon', lib.move(B((.24, .54, .085), .028, 2), None, (0, ym, z+.055)))
    for k in range(4): y = ym-.20+k*.133; A('runner', 'cast', lib.tube([(.09, y, z+.05), (.15, y, z+.045), (.19, y, z+.01), (.20, y, z-.04)], .023, 8), mirror=True)
    A('head_cover', 'red', lib.move(B((.10, .56, .05), .012, 2), lib.rot('y', .5), (.235, ym, z-.01)), mirror=True); A('brace', 'metal', lib.tube([(.36, ym-.34, z+.075), (0, ym+.02, z+.125)], .011, 8), mirror=True); A('brace', 'metal', lib.tube([(.32, ym+.36, z+.0), (0, ym+.02, z+.125)], .011, 8), mirror=True)
    A('bay', 'interior', lib.grid([[(-.50, ym-.5, z-.22), (-.50, ym+.55, z-.22)], [(.50, ym-.5, z-.22), (.50, ym+.55, z-.22)]], flip=True))
def plan(S, h, a0, a1, n, o=(0, -.10)):
    """points of the outline in plan at height h, seen from (0, l) over the angles a0..a1 from straight ahead; with outward normals in plan"""
    a = np.radians(np.linspace(a0, a1, n)); D = np.stack([np.sin(a), -np.cos(a), 0*a], 1); Oo = np.tile([0, Y(o[1]), 0.], (n, 1)); Oo[:, 2] = h; p, ok = S.cast(Oo+D*2.2, -D, False, 3.); q, m = S.project(p); m[:, 2] = 0; m /= np.linalg.norm(m, axis=1, keepdims=True); return p, m
def aero(kit, c, X):
    U, L = c.O, kit.level
    # splitter: a blade with real thickness under the nose, ending in a small fence in front of the wheel
    n = [9, 18, 44][L]; p, m = plan(U, .150, 0, 67, n); s = np.linspace(0, 1, n); e = .040+.012*form.step(.35, .8, s)-.030*form.step(.90, 1, s); sec = [(-.10, .1190), (0, .1195), (.55, .1180), (.94, .1150), (1, .1125), (.985, .1095), (.90, .1080), (-.10, .1080)] if L else [(-.1, .119), (1, .114), (.9, .108), (-.1, .108)]
    G = np.array([[p[i]*[1, 1, 0]+m[i]*(e[i]*a if a > 0 else a)+[0, 0, z] for a, z in sec] for i in range(n)]); G[0, :, 0] = 0; kit.add('splitter', 'carbon', *fix(lib.grid(G, False, True, 30), G.mean((0, 1))))
    if L > 1:
        i = n-4; f = np.array([[p[k]*[1, 1, 0]+m[k]*(e[k]*.96)+[0, 0, .116], p[k]*[1, 1, 0]+m[k]*(e[k]*.96+.004)+[0, 0, .116], p[k]*[1, 1, 0]+m[k]*(e[k]*.96+.004)+[0, 0, .116+.05*g], p[k]*[1, 1, 0]+m[k]*(e[k]*.96)+[0, 0, .116+.05*g]] for k, g in zip(range(n-14, n-3), np.r_[.15, .45, .7, .88, 1, 1, 1, .95, .85, .6, .3])]); kit.add('splitter_fence', 'carbon', *solid(f, True, 35))
        for w in (.30,): b, _ = at(U, 'front', w, .175); k = np.argmin(np.abs(p[:, 0]-w)); kit.add('splitter_stay', 'metal', *lib.tube([b+[0, .03, .02], p[k]*[1, 1, 0]+m[k]*.034+[0, 0, .117]], .0045, 8)); bolt(kit, p[k]*[1, 1, 0]+m[k]*.034+[0, 0, .118], np.array([0, 0, 1.]), .009)
    # skirts
    n = [6, 10, 30][L]; l = np.linspace(.405, WB-.415, n); q, _ = ats(U, 'side', np.stack([l, np.full(n, .150)], 1)); u = np.linspace(0, 1, n); e = .034*form.step(0, .06, u)*(1-.65*form.step(.95, 1, u))+.004; sec = [(-.08, .1230), (0, .1235), (.60, .1225), (.95, .1200), (1, .1172), (.97, .1140), (.85, .1120), (-.08, .1120)] if L else [(-.08, .123), (1, .118), (.9, .112), (-.08, .112)]
    G = np.array([[(q[i, 0]+(e[i]*a if a > 0 else a), q[i, 1], z) for a, z in sec] for i in range(n)]); kit.add('skirt', 'carbon', *solid(G, True, 30))
    if L > 1: k = slice(n-8, n-1); g = np.r_[.2, .55, .85, 1, 1, .9, .55]; f = np.array([[(x+.030, y, .119), (x+.034, y, .119), (x+.032, y, .119+.055*h), (x+.028, y, .119+.055*h)] for (x, y, _), h in zip(q[k], g)]); kit.add('skirt_fence', 'carbon', *solid(f, True, 35))
    # diffuser: a shaped tunnel, thick strakes with rounded lower edges, joined to the valance
    l0, l1 = WB+.27, WB+.86; ht = c.p['cut']['tunnel'][2][1]; wt = c.p['cut']['tunnel'][2][0]; z = lambda l: .114+(ht-.116)*np.clip((l-l0)/(l1-l0), 0, 1)**1.45; back = lambda w, h: at(c.O, 'rear', w, h)[0][1]; m = [4, 8, 14][L]; ws = np.linspace(0, 1, [4, 6, 12][L]); yb = np.array([back(w*(wt-.012), ht+.004) for w in ws])
    G = np.array([[(w*(.60+(wt-.60)*t), Y(l0)+(yb[i]-Y(l0))*t, z(l0+(l1-l0)*t)) for t in np.linspace(0, 1, m)] for i, w in enumerate(ws)]); kit.add('diffuser', 'carbon', *(lambda g: g if g[1][:, 2].mean() < 0 else (g[0], -g[1], g[2][:, ::-1]))(lib.grid(G)))
    if L: # lip over the tunnel
        G = np.array([[(w*(wt-.004), yb[i]+a, ht+b) for a, b in ((-.03, .004), (.006, .004), (.010, .000), (.010, -.007), (.004, -.010), (-.03, -.010))] for i, w in enumerate(ws)]); kit.add('diffuser_lip', 'carbon', *solid(G, True, 35, False))
    for w in ((.115, .30, .48, .655) if L else (.2, .6)):
        n = [3, 5, 9][L]; t = np.linspace(0, 1, n); wb_ = w/wt; y1 = back(w, ht)+.022; G = []
        for s in t: x = w*(.90+.10*s); y = Y(l0)+.05+(y1-Y(l0)-.05)*s; top = z(l0+(l1-l0)*min((y-Y(l0))/(y1-.02-Y(l0)), 1))+.004; low = .110+.030*max(0, (s-.55)/.45)**2; low = min(low, top-.002); hw = .0052 if L else .003; G.append([(x-hw, y, top), (x-hw, y, low+.006), (x-hw*.5, y, low), (x+hw*.5, y, low), (x+hw, y, low+.006), (x+hw, y, top)])
        kit.add('diffuser_strake', 'carbon', *solid(np.array(G), True, 40))
    if L > 1:   # rain light
        p, _ = at(c.O, 'rear', 0, ht+.05); kit.add('rain_light', 'redlens', *lib.move(lib.box((.075, .02, .034), .004, 2), None, p+[0, .002, 0]), 'body', False); [kit.add('rain_led', 'tail', *lib.move(lib.box((.008, .004, .008), 0), None, p+[x, .0125, y]), 'body', False) for x in (-.024, -.012, 0, .012, .024) for y in (-.007, .007)]
def exhaust(kit, c):
    U, L = c.U, kit.level; x, h = c.p['exhaust']; p, _ = at(c.O, 'rear', x, h); n = [7, 14, 32][L]; o = p*[1, 1, 1]+[0, .010, 0]; R = .050; T = lambda pr: lib.move(lib.turned([(a, b) for a, b in pr], n, 'y'), None, o); f = lambda g: g
    rows = dict(metal=[(-.020, R+.0035), (.000, R+.0035)], heat1=[(-.055, R+.003), (-.020, R+.0035)], heat2=[(-.13, R+.002), (-.055, R+.003)]) if L else dict(metal=[(-.03, R+.003), (.002, R+.002)])
    for k, pr in rows.items(): kit.add('exhaust', k, *fix(T(pr), o+[0, -.05, 0]))
    if L: kit.add('exhaust', 'metal', *T([(.000, R+.0035), (.0022, R+.0018), (.0022, R-.0012), (.0, R-.003)]))
    inn = lambda pr: (lambda g: g if (g[1]*(g[0]-o)*[1, 0, 1]).sum() < 0 else (g[0], -g[1], g[2][:, ::-1]))(T(pr)); L and kit.add('exhaust_bore', 'heat1', *inn([(0, R-.003), (-.035, R-.0035)])); kit.add('exhaust_bore', 'soot', *inn([(-.035, R-.0035), (-.16, R-.006), (-.17, .0)] if L else [(.002, R-.002), (-.004, 0)]))
    if L > 1: kit.add('exhaust_collar', 'gloss', *T([(-.03, R+.020), (-.004, R+.020), (-.001, R+.017), (-.004, R+.010), (-.03, R+.009)]))
def mirrors(kit, c):
    U, L = c.U, kit.level; stalk = c.p.get('mirrorkind') == 'stalk'; n = [10, 14, 40][L]; a = np.linspace(0, 2*np.pi, n+1); l, h, w = c.p['mirror']; o = np.array([w, Y(l), h]); W_, H_ = (.106, .046) if stalk else (.098, .058)
    ca, sa = np.cos(a), np.sin(a); e = 5.5 if stalk else 2.8; k = (np.abs(ca)**e+np.abs(sa)**e)**(-1/e); X_, Z_ = k*ca, k*sa; Z_ = np.where(Z_ < 0, Z_*.92, Z_); X_ = X_*(1+.06*Z_)
    prof = [(-.098, .05, .10), (-.095, .30, .26), (-.084, .55, .47), (-.064, .76, .69), (-.036, .92, .87), (-.004, .990, .965), (.024, 1.0, 1.0), (.031, .992, .992), (.0335, .972, .968)]; prof = prof if L else prof[1::2]+prof[-1:]
    G = np.array([np.stack([o[0]+W_*kx*X_-.030*(1-kx)+0*X_, o[1]+y+.022*X_*kx, o[2]+H_*kz*Z_-.006*(1-kz)], 1) for y, kx, kz in prof])   # rows from the nose of the shell to its rim, leaning back outwards
    split = lambda lo, hi, mat, nm: kit.add(nm, mat, *fix(lib.grid(G[:, lo:hi+1], angle=50), o)); q = n*17//32; r0, r1 = n//2+max(n//16, 1), n-max(n//16, 1)
    if L > 1: split(0, r0, 'paint', 'mirror_shell'); split(r0, r1, 'gloss', 'mirror_base'); split(r1, n, 'paint', 'mirror_shell'); g = (G-o)*[.965, .97, .95]+o; s = slice(1, 6); kit.add('mirror_signal', 'amber', *fix(lib.grid(((G-o)*[1.004, 1.0, 1.02]+o)[3:7, 0:2]*1.0, angle=60), o))
    else: split(0, n, 'paint', 'mirror_shell')
    rim = G[-1]; ctr = rim.mean(0); rows = np.array([rim, ctr+(rim-ctr)*.93+[0, -.002, 0], ctr+(rim-ctr)*.915+[0, -.012, 0]]); inward = lambda g: g if g[1][:, 1].mean() > 0 else (g[0], -g[1], g[2][:, ::-1]); kit.add('mirror_rim', 'gloss', *inward(lib.grid(rows, angle=30))); q = rows[-1][:-1]; kit.add('mirror_glass', 'chrome', *inward(lib.harden(np.vstack([q.mean(0), q]), np.array([[0, i+1, (i+1) % n+1] for i in range(n)]), 80)))
    if stalk:   # two thin tubes to a plate on the door
        f, m = at(U, 'top', l+.10, c.p['mirrorfoot'])
        for dy, dx in ((-.030, -.050), (.030, .035)):
            pa = f+np.array([0, dy, -.004]); pb = o+[dx, .004, -H_*.88]; t = np.linspace(0, 1, 9 if L > 1 else 4)[:, None]; pc = (pa+pb)/2+np.array([.02, 0, -.012]); kit.add('mirror_arm', 'gloss', *lib.tube(pa*(1-t)**2+2*pc*t*(1-t)+pb*t*t, .0062, 8 if L > 1 else 5))
        L > 1 and kit.add('mirror_foot', 'gloss', *lib.move(lib.box((.036, .105, .008), .003, 2), lib.frame(m, (0, 1, 0)), f+m*.002)); return
    f, m = at(U, 'top', l+.055, c.p['mirrorfoot']); t = np.linspace(0, 1, [4, 6, 12][L]); pa = f+[0, 0, -.002]; pb = o+[-.045, -.012, -H_*.86]; pc = pa*[.35, .5, 0]+pb*[.65, .5, 0]+[0, 0, pa[2]+.018]; path = pa*(1-t[:, None])**2+2*pc*(t*(1-t))[:, None]+pb*t[:, None]**2; tn = np.gradient(path, axis=0); tn /= np.linalg.norm(tn, axis=1, keepdims=True); rows = []
    for i, x in enumerate(path): s = np.array([0, 1., 0]); u = np.cross(tn[i], s); u /= np.linalg.norm(u); s = np.cross(u, tn[i]); ch = .034-.008*math.sin(math.pi*t[i]); rows.append([x+s*a_*ch+u*b_*.0058 for a_, b_ in ((-1, 0), (-.8, .75), (-.2, 1), (.5, .7), (1, 0), (.5, -.7), (-.2, -1), (-.8, -.75))])
    kit.add('mirror_arm', 'gloss', *solid(np.array(rows), True, 60))
    if L > 1:   # foot with gasket, following the door
        for nm, mat, k1, off in (('mirror_gasket', 'rubber', 1.10, .0012), ('mirror_foot', 'gloss', 1.0, .0050)):
            b = np.linspace(0, 2*np.pi, 25)[:-1]; ring = [at(U, 'top', l+.055+.052*k1*math.cos(x), c.p['mirrorfoot']+.017*k1*math.sin(x)) for x in b]; P0 = np.array([p for p, _ in ring]); N0 = np.array([n_ for _, n_ in ring]); m0 = P0.mean(0); kit.add(nm, mat, *fix(lib.grid(np.array([P0, P0+N0*off, m0+(P0+N0*off-m0)*.93+N0*.001, np.repeat((m0+N0.mean(0)*(off+.001))[None], 24, 0)]), False, True, 40), m0-N0.mean(0)*.05))
def wipers(kit, c):
    U = c.U; L = kit.level; w = c.p['wiper']; u = np.linspace(0, 1, 16 if L > 1 else 7); b = np.array(w['blade']); g = b[0]*(1-u[:, None])+b[1]*u[:, None]; p, n = ats(U, 'top', np.stack([g[:, 0], np.abs(g[:, 1])], 1)); p[:, 0] *= np.sign(g[:, 1]); n[:, 0] *= np.sign(g[:, 1]); d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); s = np.cross(n, d); R = lambda sec, mat, nm: kit.add(nm, mat, *solid(np.array([[p[i]+s[i]*a_+n[i]*b_ for a_, b_ in sec] for i in range(len(p))]), True, 40), 'body', False)
    R([(-.001, .0005), (.001, .0005), (.0035, .008), (-.0035, .008)], 'rubber', 'wiper_blade'); R([(-.0065, .008), (.0065, .008), (.0045, .0135), (-.0045, .0135)], 'trim', 'wiper_spine'); q, m = at(U, 'top', w['pivot'][0], abs(w['pivot'][1])); sg = np.sign(w['pivot'][1]) or 1; q = q*[sg, 1, 1]; mid = p[len(p)//2]+n[len(p)//2]*.020; k = np.linspace(0, 1, 9)[:, None]; path = q+m*[sg, 1, 1]*.016+(mid-q-m*[sg, 1, 1]*.016)*k+np.array([0, 0, 1])*.010*np.sin(np.pi*k); kit.add('wiper_arm', 'trim', *lib.tube(path, np.linspace(.0105, .0055, 9), 6, ry=.5), 'body', False); kit.add('wiper_hub', 'trim', *lib.move(lib.turned([(-.004, .017), (.016, .015), (.021, .010), (.021, 0)], 16, 'z'), lib.frame(m*[sg, 1, 1], (0, 1, 0)), q), 'body', False)
def fittings(kit, c, X):
    """small things that give the scale: badge, handles, tow strap, sensors, side markers, pins, sill letters, aerial"""
    U, O, L = c.U, c.O, kit.level; t = kit.tol; full = X['outer']
    kit.pocket('handle_floor', 'gloss', X['full'], Off(c.handle, -.002*kit.e), .010 if L else 0); q = cut(full, Off(c.handle, .0030), t); q = cut(q, Cut('side', [(1.2, .2, 0), (1.2, 1, 0), (1.528, 1, 0), (1.522, .2, 0)], None), t); kit.panel('handle', 'paint', q, .0015, .008, move=.0012)
    if L < 2: return
    p, m = at(O, 'front', 0, c.p['badge']); M = lib.frame(m); n = 28; a = np.linspace(0, 2*np.pi, n, endpoint=False); shield = np.stack([.019*np.cos(a)*(1-.22*np.clip(-np.sin(a), 0, 1)), .025*np.sin(a)], 1); put = lambda nm, mat, g, z: kit.add(nm, mat, *lib.move(g, M, p+m*z), 'body', False)
    put('badge', 'metal', lib.prism(shield, .005, .0013), .0035); put('badge_field', 'red', lib.prism(shield*.82, .002, .0004), .0040); v = np.array([(-.0105, .011), (-.0042, .011), (0, -.004), (.0042, .011), (.0105, .011), (.0024, -.016), (-.0024, -.016)]); put('badge_mark', 'metal', lib.prism(v, .002, .0002), .0048)
    for w, h, view in ((.33, .418, 'front'), (.70, .438, 'front'), (.30, .672, 'rear'), (.62, .672, 'rear')):   # parking sensors
        p, m = at(O, view, w, h); G = lib.frame(m); kit.add('sensor', 'trim', *lib.move(lib.turned([(-.002, .0105), (.0004, .0105), (.0004, .0085)], 12, 'z'), G, p)); kit.add('sensor', 'paint', *lib.move(lib.turned([(-.004, .0080), (.0010, .0080), (.0018, 0)], 12, 'z'), G, p))
    mk = Cut('side', soft([(-.565, .470+.055), (-.455, .470+.050), (-.450, .470+.064), (-.560, .470+.070)], .004), lambda V, N: W(V) > .7, raw=True); kit.panel('side_marker', 'amber', cut(full, mk, t), .001, .002, move=-.0016); mr = Cut('side', soft([(WB+.46, .688), (WB+.56, .692), (WB+.56, .706), (WB+.46, .703)], .004), lambda V, N: W(V) > .7, raw=True); kit.panel('side_marker', 'redlens', cut(full, mr, t), .001, .002, move=-.0016)
    p, m = at(U, 'side', 1.99, .215+.0); kit.add('jack_point', 'trim', *lib.move(lib.turned([(-.002, .016), (.003, .016), (.004, .014), (.001, .011), (-.006, .010), (-.006, 0)], 18, 'z'), lib.frame(m), p))
    for l, w in c.p['pins']: p, m = at(O, 'top', l, w); M = lib.frame(m, (0, 1, 0)); kit.add('pin', 'metal', *lib.move(lib.turned([(-.001, .017), (.0016, .017), (.0024, .015), (.0010, .0125), (.0010, .0055), (.0080, .0050), (.0085, 0)], 14, 'z'), M, p)); kit.add('pin', 'red', *lib.move(lib.box((.0045, .034, .003), .001, 1), M, p+m*.0045))
    p, m = at(U, 'top', 1.60, 0); s = np.linspace(0, 1, 9); G = np.array([[(x*.012*(1-z*.75), Y(1.60)+(y-.5)*.12*(1-.55*z)+.05*z, p[2]-.004+z*.052) for x, y in ((0, 0), (.8, .18), (1, .45), (.7, .8), (0, 1), (-.7, .8), (-1, .45), (-.8, .18))] for z in (0, .3, .6, .85, .97)]); kit.add('aerial', 'gloss', *solid(G, True, 60), 'body', False)
def rounded(poly, z, th, e=.002):
    """plate with rounded rim from an outline in the plane (y, z) at x"""
def race(kit, c, X):
    """what turns the road car into the circuit car; own group, so that the game can switch it off"""
    if not P['dress']: return
    U, O, L = c.U, c.O, kit.level; g_ = 'race'; add = lambda nm, mat, g, mirror=True: kit.add(nm, mat, *g, g_, mirror)
    # rear wing on two swan necks
    w_ = c.p['wing']; l0, h0, chord, half = w_; n = [10, 14, 26][L]; s = np.linspace(0, 1, [3, 5, 9][L]); x = .5-.5*np.cos(np.linspace(0, math.pi, n//2+1)); th = .115*(1.4845*np.sqrt(x)-.63*x-1.758*x**2+1.4215*x**3-.5075*x**4)*1.0; cam = -.085*(1-(1-x)**2)*x*2.2+.0; up = np.stack([x, cam*0-.16*x*(1-x)*1.0+th*.55], 1); lo = np.stack([x, -.16*x*(1-x)-th], 1)[::-1]; sec = np.vstack([up, lo[1:-1]]); G = []
    for q in s:
        a = math.radians(9-3.5*q**2); C = sec-[.25, 0]; R = np.stack([C[:, 0]*math.cos(a)-C[:, 1]*math.sin(a)*-1, C[:, 0]*math.sin(a)+C[:, 1]*math.cos(a)], 1)*chord; G.append(np.stack([np.full(len(R), q*half), Y(l0)+chord*.25+R[:, 0], h0+R[:, 1]], 1))
    G = np.array(G); add('wing', 'carbon', fix(lib.grid(G, False, True, 35), G.mean((0, 1)))); gy = G[:, n//2]; add('wing_gurney', 'gloss', solid(np.array([[p_+[0, a, b] for a, b in ((-.004, -.002), (.0, -.002), (.001, .013), (-.002, .013))] for p_ in gy]), True, 30))
    ep = np.array([(-.05, -.115), (.315, -.095), (.345, .075), (.055, .070), (-.045, .020)]); ep = curve([(x, y, .035) for x, y in ep], n=14)[::{2: 2, 1: 5}[L]] if L else ep; E = [np.stack([np.full(len(ep), half+a), Y(l0)+c_[0]+(ep[:, 0]-c_[0])*k, h0+c_[1]+(ep[:, 1]-c_[1])*k], 1) for c_ in (ep.mean(0),) for a, k in ((-.001, .97), (.0, 1.), (.005, 1.), (.0065, .985))]; add('wing_plate', 'carbon', solid(np.array(E), True, 40)); 
    neck = [(-.52, -.0), (-.47, .10), (-.30, .185), (-.05, .112), (.10, .05)]; wn = .30; b, _ = at(U, 'top', l0-.40, wn); q = np.array([(Y(l0-.40), b[2]-.02), (Y(l0-.335), b[2]+.085), (Y(l0-.20), h0+.020), (Y(l0-.03), h0+.055), (Y(l0+.110), h0+.014)]); u = np.linspace(0, 1, [6, 10, 22][L]); d = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; r = np.stack([skin.spline(d, q[:, k], u*d[-1]) for k in (0, 1)], 1); tn = np.gradient(r, axis=0); tn /= np.linalg.norm(tn, axis=1, keepdims=True); hw = np.interp(u, [0, .25, .6, 1], [.062, .034, .026, .030]); G = np.array([[(wn+a*.0055, r[i, 0]-tn[i, 1]*b_*hw[i], r[i, 1]+tn[i, 0]*b_*hw[i]) for a, b_ in ((-1, .9), (-.4, 1), (.4, 1), (1, .9), (1, -.9), (.4, -1), (-.4, -1), (-1, -.9))] for i in range(len(u))]); add('wing_neck', 'gloss', solid(G, True, 40))
    if L > 1:
        for k in (2, -3): bolt(kit, np.array([wn+.0062, r[k, 0], r[k, 1]]), np.array([1., 0, 0]), .008)
        kit.add('wing_foot', 'gloss', *lib.move(lib.box((.050, .17, .010), .004, 2), lib.rot('x', math.atan((at(U, 'top', l0-.36, wn)[0][2]-at(U, 'top', l0-.46, wn)[0][2])/.10)), at(U, 'top', l0-.41, wn)[0]+[0, 0, .003]), g_)
    # dive planes on the front corners
    for h, a0, a1, e in ((.300, 41, 60, .062), (.395, 45, 61, .048)):
        n = [4, 7, 16][L]; p, m = plan(O, h, a0, a1, n); s = np.linspace(0, 1, n); up = .055*s**1.6; hz = np.array([plan(O, h+u, a, a, 1) for u, a in zip(up, np.linspace(a0, a1, n))], object); p = np.array([q[0][0] for q in hz], float); m = np.array([q[1][0] for q in hz], float); ex = e*np.sin(np.pi*np.clip(s*.80+.17, 0, 1))**.6; G = np.array([[p[i]-m[i]*.006+[0, 0, .0022], p[i]+m[i]*ex[i]*.95+[0, 0, .0030], p[i]+m[i]*ex[i]+[0, 0, .010], p[i]+m[i]*(ex[i]+.002)+[0, 0, .009], p[i]+m[i]*(ex[i]+.001)+[0, 0, -.002], p[i]-m[i]*.006+[0, 0, -.0022]] for i in range(n)]); add('canard', 'carbon', solid(G, True, 35))
    if L > 1:   # tow straps
        for view, w, h, d in (('front', .40, .395, -1), ('rear', .46, .43, 1)):
            p, _ = at(U, view, w, h); q = [p+np.array([0, d*y, z]) for y, z in ((-.03, .004), (.02, .004), (.052, -.004), (.060, -.020), (.050, -.034), (.018, -.040), (-.03, -.040))]; add('tow_strap', 'red', (lambda V: lib.join(lib.grid(V, angle=60), lib.grid(V, angle=60, flip=True)))(np.array([[x+[a, 0, 0] for a in (-.014, .014)] for x in q])), False)
    if L: decals(kit, c, X)
CELLS = {}   # filled by decal.py: name -> (u0, v0, u1, v1)
def decals(kit, c, X):
    import decal
    O = c.O; t = max(kit.tol, .001)
    def put(name, view, cx, cy, wid, rot=0, flip=1, where=None, both=True, grow=.0016):
        if kit.level == 1: grow = .0085
        u0, v0, u1, v1 = decal.CELLS[name]; hgt = wid*(v1-v0)/(u1-u0); ca, sa = math.cos(rot), math.sin(rot); q = np.array([(-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)])*[wid, hgt]; q = np.stack([cx+q[:, 0]*ca-q[:, 1]*sa, cy+q[:, 0]*sa+q[:, 1]*ca], 1) if view != 'top' else np.stack([cx+q[:, 1], cy+q[:, 0]], 1); f = Cut(view, q, where or (lambda V, N: N[:, dict(side=0, top=2, front=1, rear=1)[view]]*(-1 if view == 'front' else 1) > .15), raw=True); p = thin(cut(X['outer'], f, t), .0002, .0002, 3, .2)
        if not len(p.T): print('EMPTY decal', name); return
        for sd in ((1, -1) if both or cy == 0 else (1,)):
            a, b = (p.V[:, 1]+WB/2, p.V[:, 2]) if view == 'side' else (p.V[:, 1]+WB/2, p.V[:, 0]) if view == 'top' else (p.V[:, 0], p.V[:, 2]); a, b = a-cx, b-cy; x, y = (a*ca+b*sa)/wid+.5, (-a*sa+b*ca)/hgt+.5
            if view == 'side': x = x if sd > 0 else 1-x          # x > 0 is the left side of the car: the nose points to the left there
            if view == 'top': x, y = (p.V[:, 0]*sd-cy)/wid+.5, (p.V[:, 1]+WB/2-cx)/hgt+.5
            if view == 'front': x = 1-x if sd < 0 else x
            uv = np.stack([u0+(u1-u0)*x, v0+(v1-v0)*y], 1); V = (p.V+p.N*grow)*[sd, 1, 1]; kit.add('decal_'+name, 'decal', V, p.N*[sd, 1, 1], p.T if sd > 0 else p.T[:, ::-1], 'race', False, uv=uv)
    for a in c.p['decals']: put(*[q for q in a if not isinstance(q, dict)], **([q for q in a if isinstance(q, dict)] or [{}])[0])
def under(kit, c):
    L = kit.level; n = [7, 11, 20][L]; U = c.U
    for y, (R, W_, r), fc in ((Y(0), P['tyre_f'], P['face_f']), (Y(WB), P['tyre_r'], P['face_r'])):
        q = R+P['arch']+.010; open_ = y > 0 and c.guard; a = np.radians(np.linspace(math.degrees(math.asin((max(q_[1] for q_ in c.p['cut']['guard'])-R)/q))+1 if open_ else -32, 212, n)); xi = fc-W_-.055; xs = np.linspace(fc-.030, xi, 5 if L > 1 else 2); wave = lambda i: .004*(i % 2) if L > 1 else 0
        G = np.array([[(x, y+(q+wave(i))*math.cos(t), max(R+(q+wave(i))*math.sin(t), .10)) for i, x in enumerate(xs)] for t in a]); sk = np.nan_to_num(ats(c.O, 'side', [(yy-Y(0), zz) for yy, zz in G[:, 0, 1:]])[0][:, 0], nan=0); sk = np.where(sk > .80, sk-.016, fc-.030); G[:, 0, 0] = np.clip(sk, xs[1]+.03 if L > 1 else xi+.05, .99); top, _ = ats(U, 'top', [(yy-Y(0), min(x, .95)) for x, yy in G[:, :, :2].reshape(-1, 3 if False else 2)]); G[..., 2] = np.minimum(G[..., 2], np.nan_to_num(top[:, 2].reshape(G.shape[:2]), nan=9)-.016); g = lib.grid(G, angle=50); m = np.array([0, y, R]); s = (g[1]*(g[0]-m)*[0, 1, 1]).sum() < 0; kit.add('wheel_well', 'liner', *(g if s else (g[0], -g[1], g[2][:, ::-1])))
        w = lib.grid(np.array([[(xi, y+q*k*math.cos(t), max(min(R+q*k*math.sin(t), G[i, -1, 2]), .10)) for k in (1, .1)] for i, t in enumerate(a)])); kit.add('wheel_wall', 'liner', *(w if w[1][:, 0].mean() > 0 else (w[0], -w[1], w[2][:, ::-1])))
    f = lambda a, b, l0, l1: kit.add('floor', 'interior', *lib.grid([[(a, Y(l0), .1135), (a, Y(l1), .1135)], [(b, Y(l0), .1135), (b, Y(l1), .1135)]]))
    gz = max(q[1] for q in c.p['cut']['guard'])+.004 if c.guard else 0
    if c.guard:   # roof and side wall of the opening behind the rear tyre
        G = lambda a, b, out: (lambda g: g if (g[1]@np.array(out, float)).sum() > 0 else (g[0], -g[1], g[2][:, ::-1]))(lib.grid([a, b]))
        kit.add('guard_roof', 'interior', *G([(.63, Y(WB+.37), gz), (.63, Y(WB+.74), gz)], [(.965, Y(WB+.37), gz), (.925, Y(WB+.62), gz)], (0, 0, -1))); kit.add('guard_wall', 'satin', *solid(np.array([[(.664, Y(WB+a_), z0_), (.664, Y(WB+a_), gz), (.655, Y(WB+a_), gz), (.655, Y(WB+a_), z0_)] for a_, z0_ in ((.20, .11), (.64, .16), (.735, .24))]), True, 40))
    if c.guard and L:   # bumper return: a rolled lip under the skin and three shaped blades of the arch vent, the tyre stays visible below
        ws = np.linspace(.672, .935, 9 if L > 1 else 4); pr = ats(c.O, 'rear', np.stack([ws, 0*ws+gz+.006], 1))[0]; ok = np.isfinite(pr).all(1); pr = pr[ok]; kit.add('return_lip', 'satin', *solid(np.array([[p+[0, a_, b_] for a_, b_ in ((.001, .004), (.001, -.004), (-.006, -.010), (-.030, -.012), (-.030, -.006), (-.008, -.003))] for p in pr]), True, 40))
        for i in range(3):
            z_ = gz-.034-.040*i; G_ = np.array([[(p[0]*(1-.012*i), p[1]-.036-.012*i+a_, z_+b_) for a_, b_ in ((0, 0), (-.004, -.007), (-.034, .006), (-.060, .022), (-.034, .014), (-.004, .003))] for p in pr]); kit.add('arch_vane', 'satin', *solid(G_, True, 40))
    f(0, .62, -.80, WB+.29); f(.62, .93, .42, WB-.42); f(.62, .80, -.60, -.42)
