"""Shut lines, windows and openings. Most of them are taken from the form itself (distance to the crest, to the window rail, to the edge of a hollow), so they follow any body."""
import numpy as np, copy, skin, form
from params import *
from trim import *
GAP = .0042
def yl(V): return V[:, 1]+WB/2
def W(V): return np.abs(V[:, 0])
def H(V): return V[:, 2]
def spl(pts, n=8):
    """dense polygon through points; a point with a third value 1 is a corner"""
    pts = [tuple(p)+(0,)*(3-len(p)) for p in pts]; m = len(pts); c = [i for i in range(m) if pts[i][2]]; q = np.array([p[:2] for p in pts], float); out = []
    if not c: q3 = np.vstack([q, q, q]); t = np.r_[0, np.cumsum(np.hypot(*np.diff(q3, axis=0).T))]; s = np.linspace(t[m], t[2*m], m*n+1)[:-1]; return np.stack([skin.spline(t, q3[:, k], s) for k in (0, 1)], 1)
    for a, b in zip(c, c[1:]+[c[0]+m]):
        r = q[[i % m for i in range(a, b+1)]]; t = np.r_[0, np.cumsum(np.hypot(*np.diff(r, axis=0).T))]; s = np.linspace(0, t[-1], max((len(r)-1)*n, 2)+1)[:-1] if len(r) > 2 else np.array([0.]); out.append(np.stack([skin.spline(t, r[:, k], s) for k in (0, 1)], 1) if len(r) > 2 else r[:1])
    return np.vstack(out)
def soft(poly, r):
    """round every corner of a polygon by the radius r (sampled)"""
    return curve([(x, y, r) for x, y in poly])
fn = lambda f: (lambda V, N: f(V))
def smx(k, *a):
    r = a[0]
    for b in a[1:]: r = form.smax(r, b, k)
    return r
class Lines:
    def __init__(s, U, O):
        """U the skin, O the same skin without its recesses"""
        s.U, s.O = U, O; F = U.F; p = F.p; s.p = p; L = U.lwh; s.rf, s.rr = p['rf']+p['arch'], p['rr']+p['arch']
        s.valley = fn(lambda V: F.body(*L(V))-F.cabin(*L(V)))                    # < 0 on the body, > 0 on the glasshouse
        def rail(V): l, w, h = L(V); q = l-p['wrap']*w*w*form.step(1.7, .4, l); r = (h-F.roof(q)+p['roofc']*w*w)/np.sqrt(1+F.roof.d(q)**2); d = h-.78; g = (w-(F.side(l)-p['tumble']*d-p['sidec']*d*d))/np.sqrt(1+(p['tumble']+p['sidec']*np.maximum(d, 0))**2); return r-g, q
        s.rail = rail; w_ = p['win']; low = lambda V, m: m-F.body(*L(V))
        s.screen = fn(lambda V: smx(.05, w_['pillar']-rail(V)[0], (rail(V)[1]-w_['header'])/1.10, np.where(yl(V) < 1.5, low(V, .016), -1)))
        def dlo(V): l, w, h = L(V); a, b = w_['rear']; return smx(w_['round'], rail(V)[0]+w_['frame'], low(V, .014), (l-a-(h-.80)*b)/np.hypot(1, b))
        s.sunstrip = fn(lambda V: np.where(yl(V) < 1.6, rail(V)[1]-w_['header']+w_.get('strip', .115), -1))
        s.dlo = fn(lambda V: np.where(V[:, 2] > .55, dlo(V), .3)); s.door_glass = Cut('side', w_['bpillar'], None)
        s.arch_f = Cut('side', s.circle(0, p['rf'], s.rf), lambda V, N: W(V) > .78, raw=True); s.arch_r = Cut("side", s.circle(WB, p["rr"], s.rr), lambda V, N: W(V) > .78, raw=True)
        r = lambda i, V: (lambda l, w, h, q: smx(p['recessk'], *[(a*w+b*h-c)/np.hypot(a, b) for a, b, c in q[2]]))(*L(V), p['recess'][i]); front = lambda V: yl(V) < .1; tail = lambda V: yl(V) > WB+.2; s.rec = r
        s.recess = [fn(lambda V, i=i, e=q[0]: np.where((front if e == 'nose' else tail)(V), r(i, V), .3)) for i, q in enumerate(p['recess'])]
        s.lamp = Cut('front', LAMPS[p['lamp']]['outline'](), lambda V, N: front(V) & (N[:, 2] > -.2), raw=True)
        s.bonnet = Cut('top', soft_c(p['cut']['bonnet']), lambda V, N: V[:, 2] > .33, raw=True); s.bumper = Cut('side', p['cut']['bumper'], None, raw=True)
        s.door = Cut('side', curve(p['cut']['door']), lambda V, N: W(V) > .60, raw=True);  s.chin = fn(lambda V: np.where(yl(V) < -.3, V[:, 2]-p['cut']['chin'], .3)); clam = Cut('top', soft_c(p['cut']['clam']), None, raw=True); s.clam = lambda V, N: np.maximum(clam(V, N), .75-V[:, 2]); s.rearbumper = Cut('side', p['cut']['rearbumper'], None, raw=True)
        s.engine = Cut('top', curve(p['cut']['engine']), lambda V, N: N[:, 2] > .3, raw=True) if p['cut'].get('engine') else None; s.lower = fn(lambda V: np.where(yl(V) > WB+.3, V[:, 2]-p['cut']['lower'], .3)); s.tunnel = Cut('front', curve(p['cut']['tunnel']), lambda V, N: yl(V) > WB+.3, raw=True)
        s.guard = Cut('front', p['cut']['guard'], lambda V, N: yl(V) > WB+.1, raw=True) if p['cut'].get('guard') else None   # open behind the rear tyre
        if F.wf is not None:   # openings in the end faces of the wing boxes: air out behind the front wheel, air in ahead of the rear one
            def gill(V): l, w, h = L(V); return np.where(l < 1.35, smx(.014, .016-F.core(l, w, h), F.boxf(l, w, h)+.013, np.abs(F.facef(l, h))-.008, .215-h, h-.640), .3)
            def mouth(V): l, w, h = L(V); return np.where(l > 1.2, smx(.014, .014-F.core(l, w, h), F.boxr(l, w, h)+.015, np.abs(F.facer(l, h))-.008, .205-h, h-.690), .3)
            s.gill, s.mouth = fn(gill), fn(mouth) if p['wingr'].get('open', True) else None
        v = p['vent']
        if v and v['depth']:
            def vent(V): l, w, h = L(V); d = F.deck(l)-F.deckc(l)*w*w; dep = v['depth']*(1-form.step(v['l0'], v['l1'], l)); return smx(.006, np.abs(l-(v['l0']-.10*w))-.007, h-d+.008, d-dep-h+.006, np.abs(w-(v['w0']+v['w1'])/2)-(v['w1']-v['w0'])/2+.010)
            s.vent = fn(vent)
        s.vents = Cut('top', curve(p['cut']['vents']), lambda V, N: V[:, 2] > .33, raw=True) if p['cut'].get('vents') else None
        s.louv = Cut('top', curve(p['cut']['louv']), lambda V, N: V[:, 2] > .5, raw=True) if p['cut'].get('louv') else None
        s.flap = Cut('side', soft([(x+p['cut']['flap'][0], y+p['cut']['flap'][1]) for x, y in ((-.066, -.060), (.066, -.052), (.066, .052), (-.066, .044))], .022), lambda V, N: (W(V) > .7) & (N[:, 0] > .35), raw=True) if p['cut'].get('flap') else None
        s.handle = Cut('side', curve(p['cut']['handle']), lambda V, N: W(V) > .7, raw=True)
    def valley_h(s, l):
        """height at which the side glass meets the body"""
        h = np.linspace(.60, .98, 80); L_ = np.full(80, float(l)); F = s.U.F; w = np.array([np.interp(0, [a, b], [0, 1]) if False else 0 for a, b in [(0, 1)]*80]); W_ = np.linspace(.4, 1.0, 61); G = np.maximum(F.body(np.repeat(L_, 61), np.tile(W_, 80), np.repeat(h, 61)), -9).reshape(80, 61); C = F.cabin(np.repeat(L_, 61), np.tile(W_, 80), np.repeat(h, 61)).reshape(80, 61); wb = np.array([np.interp(0, g, W_) for g in G]); wc = np.array([np.interp(0, g, W_) for g in C]); k = np.flatnonzero(wc > wb); return float(h[k[0]]) if len(k) else .75
    def circle(s, c, r0, r):
        a = np.radians(np.linspace(-30, 210, 90)); q = np.stack([c+r*np.cos(a), r0+r*np.sin(a)], 1); return np.vstack([[q[0, 0], -.2], q, [q[-1, 0], -.2]])
soft_c = lambda pts: spl(pts, 10)
PAINT = eval(__import__('os').environ.get('THP', '(.0013, .0008, 15., .26)'))
class Kit:
    """collects the parts: name, material, V, N, T, group"""
    def __init__(s, tol=.0006, ang=3.0, steps=2, level=2, minl=.012): s.parts = []; s.thin = {2: (.0008, .0005, 6., .22), 1: (.010, .008, 29., .9), 0: (.010, .004, 16., .6)}[level]; s.tol, s.ang, s.steps, s.level, s.minl = tol, ang, steps, level, minl; s.flat = level == 0; s.e = 0 if s.flat else 1   # level 2 near, 1 middle, 0 far (no gaps, no folds)
    def base(s, S):
        F = S.quads if s.level else S.quads; p = weld_flips(Patch(S, S.base, S.N0, np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])))
        import hashlib, pickle, os; key = hashlib.md5(repr((sorted(map(str, S.F.p.items())), s.tol, s.ang, s.minl, s.level, [open(os.path.join(os.path.dirname(__file__), f)).read().split('_lib = None')[0].split('def quality')[-1] for f in ('form.py', 'skin.py', 'trim.py')])).encode()).hexdigest()[:12]; f = os.path.join(os.path.dirname(__file__), '../out', f'base_{key}.npz')
        if os.path.exists(f): d = np.load(f); return Patch(S, d['V'], d['N'], d['T'])
        p = bevels(p, minturn=7 if s.level > 1 else 14)
        n0 = len(p.T); p = polish(p, s.tol, s.ang, s.minl, 5); p = heal(p, s.tol, s.ang, s.minl); g = np.cross(p.V[p.T[:, 1]]-p.V[p.T[:, 0]], p.V[p.T[:, 2]]-p.V[p.T[:, 0]]); print('base', len(s_ := S.quads)*2, 'bevelled', n0, 'polished', len(p.T), 'against normal', int(((g*p.N[p.T].sum(1)).sum(1) < 0).sum()), flush=True); np.savez(f, V=p.V, N=p.N, T=p.T); return p
    def add(s, name, mat, V, N, T, group='body', mirror=True, soft=False, uv=None, src=None):
        if not len(T): print('EMPTY', name); return
        s.parts.append(dict(soft=soft, name=name, mat=mat, V=np.asarray(V, float), N=np.asarray(N, float), T=np.asarray(T, int), group=group, mirror=mirror, uv=uv, src=src))
    def panel(s, name, mat, p, r=.0022, depth=.012, skip=None, group='body', move=0, special=(), uv=None):
        if len(p.T) == 0: print('EMPTY', name); return
        if move: p = Patch(p.S, p.V-p.N*move, p.N, p.T)
        p = thin(p, *(PAINT if s.level > 1 and mat == 'paint' else (.015, .011, 35., .9) if name == 'shell' else (.010, .0065, 30., .9) if s.level == 0 and not name.startswith('wing') else (.0014, .0008, 9., .35) if s.level > 1 and mat in ('rubber', 'gloss') else (.004, .0025, 12., .5) if s.level == 1 and mat in ('rubber', 'gloss', 'carbon') else s.thin))
        src = []; gap = [] if mat == 'paint' and s.level > 1 else None; g = (p.V, p.N, p.T) if s.flat else rolled(p, r, depth if s.level > 1 else r, s.steps, skip, special, src, flange=gap)
        if gap: k_, t_ = np.unique(np.concatenate(gap), return_inverse=True); s.add(name+'_gap', 'soot', g[0][k_], g[1][k_], t_.reshape(-1, 3), group)   # inside a shut line it is dark, whatever the paint
        if s.level == 1 and mat == 'paint' and name not in ('wing_plate', 'handle') and not name.endswith('_border'): s.seam(name, p)
        s.add(name, mat, *g, group, soft=True, uv=None if uv is None else uv(g[0]), src=np.concatenate([np.arange(len(p.V))]+src).astype(int))
    def seam(s, name, p, w=.0032, up=.0012):
        """middle version: a thin dark line along the joint, on the skin"""
        V, N, T, n = [], [], [], 0
        for L, closed in loops(p):
            v, m = p.V[L], p.N[L]; q = np.roll(v, -1, 0)-np.roll(v, 1, 0)
            if not closed: q[0] = v[1]-v[0]; q[-1] = v[-1]-v[-2]
            b = np.cross(q, m); b /= np.maximum(np.linalg.norm(b, axis=1, keepdims=True), 1e-9); k = len(L); e = np.arange(k if closed else k-1); f = (e+1) % k; V += [v+m*up+b*w, v+m*up-b*w*.4]; N += [m, m]; T += [np.stack([n+e, n+f, n+k+f], 1), np.stack([n+e, n+k+f, n+k+e], 1)]; n += 2*k
        if n:
            V, N, T = np.vstack(V), np.vstack(N), np.concatenate(T); c = np.cross(V[T[:, 1]]-V[T[:, 0]], V[T[:, 2]]-V[T[:, 0]]); fl = (c*N[T[:, 0]]).sum(1) < 0; T[fl] = T[fl][:, ::-1]; s.add(name+'_seam', 'soot', V, N, T, soft=True)
    def split(s, rest, f, r=.0022, gap=GAP): d = (gap/2+r)*s.e; return cut(rest, Off(f, d), s.tol), cut(rest, Off(f, -d, True), s.tol)
    def pocket(s, name, mat, p, f, depth, wall=.0, uv=None, shift=None):
        """floor of an opening: the piece of skin inside the outline, moved inwards along the normal (or by a fixed shift)"""
        q = cut(p, Off(f, wall), s.tol*2)
        if not len(q.T): print('EMPTY', name); return q
        d = depth(q.V, q.N) if callable(depth) else np.full(len(q.V), depth); V = q.V-q.N*np.asarray(d)[:, None]+(0 if shift is None else np.asarray(shift)); N = skin.vnormals(V, q.T); s.add(name, mat, V, N, q.T, soft=True, uv=None if uv is None else uv(V)); return q
# ---- lamp graphics in front view (w, h)
LAMPS = dict(
 blade=dict(outline=lambda: curve([(.560, .462, .010), (.70, .474, .25), (.872, .522, .022), (.915, .655, .010, -.012), (.735, .566, .20, .004)]), guide=[(.632, .4820), (.70, .4890), (.846, .5350), (.868, .566), (.884, .618)], brow=[(.622, .4890), (.735, .5440), (.846, .5960)], units=[(.692, .5140, .0205), (.765, .5385, .0205), (.827, .5680, .0150)]),
 slim=dict(outline=lambda: curve([(.545, .500, .010), (.80, .528, .016), (.900, .572, .014), (.880, .628, .020), (.66, .572, .06), (.548, .532, .010)]), guide=[(.590, .5165), (.785, .5430), (.858, .5740), (.864, .602)], brow=[(.575, .5265), (.690, .5560), (.845, .6040)], units=[(.680, .5400, .0165), (.750, .5520, .0165), (.815, .5670, .0165)]))
