"""The kit that collects the parts of a car, and the drawn lines that divide its skin."""
import numpy as np, skin, lib, form, os
from params import *
from trim import *
from form import step
yl = lambda V: V[:, 1]+WB/2
GAP = .0042   # shut lines
def smx(k, *f):
    r = f[0]
    for q in f[1:]: t = np.maximum(k-np.abs(r-q), 0); r = np.maximum(r, q)+t*t*t/(6*max(k, 1e-9)**2)
    return r
def fn(f): return lambda V, N=None: f(V)
def both(*f): return lambda V, N=None: np.maximum.reduce([q(V, N) for q in f])
def spl(pts, n=12):
    """closed curve through points; a third number marks a corner"""
    p = [tuple(q) for q in pts]; m = len(p); out = []; c = [i for i in range(m) if len(p[i]) > 2 and p[i][2]]
    if not c: q = np.array([a[:2] for a in p]); q = np.vstack([q[-2:], q, q[:3]]); t = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T)**.5)]; u = np.concatenate([np.linspace(t[i], t[i+1], n, endpoint=False) for i in range(2, 2+m)]); return np.stack([skin.spline(t, q[:, k], u) for k in (0, 1)], 1)
    for i, a in enumerate(c):
        b = c[(i+1) % len(c)]; idx = [a]; j = a
        while True:
            j = (j+1) % m; idx.append(j)
            if j == b: break
        q = np.array([p[k][:2] for k in idx])
        if len(q) == 2: out.append(np.linspace(q[0], q[1], 2, endpoint=False)); continue
        t = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T)**.5)]; u = np.concatenate([np.linspace(t[k], t[k+1], n, endpoint=False) for k in range(len(q)-1)]); out.append(np.stack([skin.spline(t, q[:, k], u) for k in (0, 1)], 1))
    return np.vstack(out)
class Lines:
    """all drawn lines as signed functions (below zero inside)"""
    def __init__(s, U):
        F = U.F; p = s.p = F.p; s.U = U; L = U.lwh; s.R = p['r']+p['arch']; mid = s.mid = p['middle']
        s.body = fn(lambda V: F.body(*L(V))); s.valley = fn(lambda V: F.body(*L(V))-F.cabin(*L(V)) if p['cabin'] else np.full(len(V), -1.))   # < 0 on the body, > 0 on the glasshouse
        a = p['archshape']; arch = lambda c: s.draw('side', s.circle(c, p['r'], s.R, a), where=lambda V, N: np.abs(V[:, 0]) > p.get('arch_in', .35))   # arch_in: no wheel opening further in than this (low bonnets)
        s.arch_f, s.arch_r = arch(0), arch(WB); s.arches = fn(lambda V: np.minimum(s.arch_f(V), s.arch_r(V)))
        if p['cabin']:
            q = p['glass']; gs, gr, gw, gb = (lambda V: F.sidef(*L(V))), (lambda V: F.rooff(*L(V))), (lambda V: F.screenf(*L(V))), (lambda V: F.backf(*L(V))); s.gs, s.gr, s.gw, s.gb = gs, gr, gw, gb; low = lambda V, m: m-F.body(*L(V)); a, b, d = q['screen'], q['side'], q['rear']
            s.screen = fn(lambda V: np.where(yl(V) < mid, smx(a['round'], gs(V)+a['side'], gr(V)+a['top'], low(V, a['low'])), .3))
            poly = s.draw('side', curve(b['outline']), where=lambda V, N: np.abs(V[:, 0]) > .25); s.dlo = fn(lambda V: smx(b['round'], poly(V), gw(V)+b['front'], gr(V)+b['top'], gb(V)+b.get('back', .05), low(V, b['low'])))
            s.rear = fn(lambda V: np.where(yl(V) > mid, smx(d['round'], gs(V)+d['side'], gr(V)+d['top'], d['bottom']+d.get('sag', 0)*V[:, 0]**2-V[:, 2], gb(V)*0-.2, low(V, .012)), .3)) if d else None
            s.pillars = [s.draw('side', x) for x in b['pillars']]
        c = p['cut']; s.bonnet = s.draw('top', spl(c['bonnet'], 10), where=lambda V, N: V[:, 2] > c['bonnet_low']); s.front_bumper = s.draw('side', curve(c['front_bumper']), where=lambda V, N: yl(V) < s.mid); s.rear_bumper = s.draw('side', curve(c['rear_bumper']), where=lambda V, N: yl(V) > s.mid)
        s.doors = [s.draw('side', curve(d)) for d in c['doors']]; s.lid = s.draw(c['lid_view'], curve(c['lid'])) if c['lid'] else None
        if c['lid'] and c.get('lid_from'):   # the lid reaches further forward than the tail view allows: its front edge lies across the car at this l
            d_ = s.draw(c['lid_view'], curve(c['lid']), where=lambda V, N: np.ones(len(V), bool)); s.lid = lambda V, N=None: np.maximum(d_(V, N), c['lid_from']-yl(V))
        s.flap = s.draw('side', curve(c['flap'])) if c['flap'] else None; s.clad = [(q[0], q[1], s.region(q[2])) for q in p['clad']]
    def draw(s, view, pts, where=None):
        """a closed outline in one of the views, valid on that end of the car only"""
        lim = dict(front=lambda V, N: yl(V) < -.27, rear=lambda V, N: yl(V) > WB+.24, side=lambda V, N: np.abs(V[:, 0]) > .35, top=lambda V, N: V[:, 2] > .4)[view]; q = Cut('front' if view == 'rear' else view, np.asarray(pts, float), None, raw=True); s_ = where or lim
        def f(V, N=None):
            N = np.zeros_like(V) if N is None else N; A = np.where(np.arange(3) == 0, np.abs(V), V); M = N.copy(); M[:, 0] = np.where(V[:, 0] < 0, -N[:, 0], N[:, 0]); d = q(A, M); return np.where(s_(V, N), d, np.maximum(np.abs(d), .05))
        f.poly = np.asarray(pts, float); return f
    def region(s, d):
        """from the parameter file: a function of (l, w, h, form), or (view, points for curve())"""
        if callable(d): return fn(lambda V: d(*s.U.lwh(V), s.U.F))
        return s.draw(d[0], curve(d[1]))
    def circle(s, c, r0, r, shape):
        """wheel opening: round, or flattened above (flat) and drawn out along the car (long), as cut on older cars"""
        a = np.radians(np.linspace(-30, 210, 90)); y = r*np.sin(a); y = np.where(y > 0, r*np.sin(a)*(1-shape.get('flat', 0)*np.abs(np.sin(a))**4), y); q = np.stack([c+r*np.cos(a)*(1+shape.get('long', 0)*np.abs(np.cos(a))), r0+y], 1); return np.vstack([[q[0, 0], -.3], q, [q[-1, 0], -.3]])
THIN = {2: (.0008, .0005, 6., .22), 1: (.005, .003, 15., .55), 0: (.011, .004, 24., .8)}
SKIN = {2: (.0007, .0005, 2.4, .15), 1: (.0030, .0020, 9., .40), 0: (.006, .003, 13., .55)}          # painted panels: error, error at the rim, degrees, longest edge
SMALL = {2: (.0016, .0009, 11., .40), 1: (.004, .0025, 16., .6), 0: (.011, .004, 26., .9)}         # rubber, black, plastic
SEAL = {2: (.0022, .0012, 16., .5), 1: SMALL[1], 0: SMALL[0]}
class Kit:
    """collects the parts: name, material, V, N, T, group. level 2 near (gaps, folded edges), 1 middle (dark lines instead of gaps), 0 far"""
    def __init__(s, level=2, tol=.0006, ang=3.0, minl=.012):
        s.parts = []; s.wheels = []; s.thin = THIN[level]; s.tol, s.ang, s.level, s.minl = tol, ang, level, minl; s.e = 1 if level > 1 else 0; s.facts = {}
    def pick(s, far, mid, near): return (far, mid, near)[s.level]
    def base(s, S):
        F = S.quads; f = skin.cached(('base', S.key, s.tol, s.ang, s.minl, s.level, skin.source('form.py', 'skin.py', 'trim.py')))
        if os.path.exists(f): d = np.load(f); return Patch(S, d['V'], d['N'], d['T'])
        p = weld_flips(Patch(S, S.base, S.N0, np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])))
        if s.level: p = bevels(p, minturn=7 if s.level > 1 else 14)
        else: p.role = np.zeros(len(p.V), int)
        n0 = len(p.T); p = polish(p, s.tol, s.ang, s.minl, 5); p = heal(p, s.tol, s.ang, s.minl) if s.level else p; g = np.cross(p.V[p.T[:, 1]]-p.V[p.T[:, 0]], p.V[p.T[:, 2]]-p.V[p.T[:, 0]]); print('base', len(F)*2, 'with edges', n0, 'polished', len(p.T), 'turned over', int(((g*p.N[p.T].sum(1)).sum(1) < 0).sum()), flush=True); np.savez(f, V=p.V, N=p.N, T=p.T); return p
    def add(s, name, mat, V, N, T, group='body', mirror=True, soft=False, uv=None, sharp=None):
        if not len(T): print('EMPTY', name); return
        s.parts.append(dict(name=name, mat=mat, V=np.asarray(V, float), N=np.asarray(N, float), T=np.asarray(T, int), group=group, mirror=mirror, soft=soft, uv=uv))
    def put(s, name, mat, g, mirror=True, group='body', M=None, at=None):
        if M is not None or at is not None: g = lib.move(g, M, (0, 0, 0) if at is None else at)
        s.add(name, mat, *g[:3], group, mirror)
    def slim(s, p, mat='paint', kind=None): return thin(p, *(kind or (SKIN if mat == 'paint' else SEAL if mat == 'rubber' else SMALL))[s.level])
    def panel(s, name, mat, p, r=.0022, depth=.012, group='body', move=0, special=(), uv=None, seam=False, side=0):
        """a piece of the skin as sheet metal: edges rounded and folded in. side: only on one side of the car (+1 left, -1 right)"""
        if len(p.T) == 0: print('EMPTY', name); return
        if move: p = Patch(p.S, p.V-p.N*move, p.N, p.T)
        p = s.slim(p, mat); gap = [] if mat == 'paint' and not side else None; g = rolled(p, r, depth, 1 if mat != 'paint' else 2, None, special, flange=gap) if s.level > 1 else (p.V, p.N, p.T)
        if gap:   # inside a shut line it is dark, whatever the paint
            T_ = np.concatenate(gap); k_, t_ = np.unique(T_, return_inverse=True); s.add(name+'_gap', 'soot', g[0][k_], g[1][k_], t_.reshape(-1, 3), group)
        i = len(s.parts); s.add(name, mat, *g, group, soft=True, uv=None if uv is None else uv(g[0]))
        if side: s.parts[i].update(mirror=False); s.parts[i].update(s.flip(s.parts[i]) if side < 0 else {})
        if seam and s.level == 1: s.seam(name, p, side)
    def flip(s, q): return dict(V=q['V']*[-1, 1, 1], N=q['N']*[-1, 1, 1], T=q['T'][:, ::-1])
    def seam(s, name, p, side=0, w=.0030, up=.0016):
        """middle version: the joint is a thin dark line on the closed skin"""
        V, N, T, n = [], [], [], 0
        for L, closed in loops(p):
            v, m = p.V[L], p.N[L]; q = np.roll(v, -1, 0)-np.roll(v, 1, 0)
            if not closed: q[0] = v[1]-v[0]; q[-1] = v[-1]-v[-2]
            b = np.cross(q, m); b /= np.maximum(np.linalg.norm(b, axis=1, keepdims=True), 1e-9); k = len(L); e = np.arange(k if closed else k-1); f = (e+1) % k; V += [v+m*up+b*w, v+m*up-b*w]; N += [m, m]; T += [np.stack([n+e, n+f, n+k+f], 1), np.stack([n+e, n+k+f, n+k+e], 1)]; n += 2*k
        if n:
            g = facing((np.vstack(V), np.vstack(N), np.concatenate(T)), None) if False else (np.vstack(V), np.vstack(N), np.concatenate(T)); s.add(name+'_seam', 'soot', *g); 
            if side: s.parts[-1].update(mirror=False); s.parts[-1].update(s.flip(s.parts[-1]) if side < 0 else {})
    def split(s, rest, f, r=.0022, gap=GAP): d = (gap/2+r)*s.e; return cut(rest, Off(f, d), s.tol), cut(rest, Off(f, -d, True), s.tol)
