"""Draws a car from numbers: side, front, rear and plan. Everything that lies on nose or tail is given once, in the front or rear view (w, h),
and lands in the side view and in the plan through the same surface: l(w, h) = nose(h) + bow(w). So the views cannot contradict each other.
Car space as in form.py: l backwards from the front axle, w outwards, h up, metres."""
import math, re, json, numpy as np
DATA = __import__('os').environ['APEX_WORK']+'/../src/data/cars.ts'
def game():
    """the sizes of the game's own data, read each time, never copied by hand"""
    out = {}
    for b in re.split(r"\n  \{\n", open(DATA).read())[1:]:
        g = lambda k, d=None: (re.search(k+r": '?([^',}\]]+)", b) or [0, d])[1]
        body = re.search(r"body: \{(.*?)\},\n", b, re.S)[1]; h = lambda k, d=None: (re.search(r"\b"+k+r": '?([^',}\]]+)", body) or [0, d])[1]
        out[g('id')] = dict(id=g('id'), name=re.search(r"name: '((?:[^'\\]|\\.)*)'", b)[1], maker=g('maker'), year=int(g('year')), cls=g('cls'), drive=g('drive'), engine=g('engine'), power=int(g('power')), type=h('type'), L=float(h('length')), W=float(h('width')), H=float(h('height')), WB=float(h('wheelbase')), R=float(h('rim')), lights=h('lights'), tail=h('tail'), grille=h('grille'), spoiler=h('spoiler'), wheel=h('wheel'), flare=float(h('flare', 0)), scoop='scoop' in body, stripe='stripe' in body, rack='roofRack' in body, colors=re.findall(r"#\w{6}", b))
    return out
# ---------------------------------------------------------------- curves
def fil(pts, closed=False, n=10):
    """polygon with a tangent length r at each corner, sampled"""
    p = [(q[0], q[1], q[2] if len(q) > 2 else 0) for q in pts]; m = len(p); out = []
    for i in range(m):
        x, y, r = p[i]
        if (not closed and i in (0, m-1)) or r <= 0: out.append((x, y)); continue
        a, b = np.array(p[i-1][:2]), np.array(p[(i+1) % m][:2]); c = np.array((x, y)); da, db = np.linalg.norm(a-c), np.linalg.norm(b-c)
        if da < 1e-6 or db < 1e-6: out.append((x, y)); continue
        fa = .5 if p[i-1][2] > 0 or (not closed and False) else .98; fb = .5 if p[(i+1) % m][2] > 0 else .98; ra = p[i-1][2]; rb = p[(i+1) % m][2]
        ta = min(r, da*(r/(r+ra) if ra > 0 else .98)); tb = min(r, db*(r/(r+rb) if rb > 0 else .98)); A, B = c+(a-c)/da*ta, c+(b-c)/db*tb
        for t in np.linspace(0, 1, n): out.append(tuple((1-t)**2*A+2*t*(1-t)*c+t*t*B))
    return np.array(out)
def dense(p, step=.01, closed=False):
    p = np.asarray(p, float); q = np.vstack([p, p[:1]]) if closed else p; out = []
    for a, b in zip(q, q[1:]): k = max(int(np.hypot(*(b-a))/step), 1); out += [a+(b-a)*t for t in np.arange(k)/k]
    return np.array(out if closed else out+[q[-1]])
def soften(p, r):
    """round every corner of a closed outline, straight stays straight"""
    p = np.asarray(p, float); q = np.vstack([p, p[:1]]); s = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; n = max(int(s[-1]/.004), 24); u = np.arange(n)*s[-1]/n; z = np.stack([np.interp(u, s, q[:, k]) for k in (0, 1)], 1); m = max(int(r/.004/2), 1)
    for _ in range(2): z = sum(np.roll(z, j, 0) for j in range(-m, m+1))/(2*m+1)
    return z
def poly(pts, r=0):
    """shape of the front or rear view; one that touches the middle line is closed by its mirror image"""
    if len(pts) in (3, 4) and not hasattr(pts[0], '__len__'): w, h, a = pts[:3]; b = pts[3] if len(pts) > 3 else a; t = np.linspace(0, 2*np.pi, 40)[:-1]; return np.stack([w+a*np.cos(t), h+b*np.sin(t)], 1), False
    p = [tuple(q) for q in pts]; mid = sum(abs(q[0]) < 1e-9 for q in p) >= 2
    if mid:
        k = [i for i, q in enumerate(p) if abs(q[0]) < 1e-9]; half = p if k[0] == 0 and k[-1] == len(p)-1 else p[k[-1]:]+p[:k[-1]]; half = half if abs(half[0][0]) < 1e-9 else half[::-1]; core = [q for q in half if abs(q[0]) > 1e-9]; full = core+[(-q[0],)+tuple(q[1:]) for q in core[::-1]]
        return fil([(q[0], q[1], q[2] if len(q) > 2 else r) for q in full], True), True
    return fil([(q[0], q[1], q[2] if len(q) > 2 else r) for q in p], True), False
# ---------------------------------------------------------------- shape helpers for the data file
def box(w0, w1, h0, h1, r=0, m='grille'): return (m, [(w0, h0), (w1, h0), (w1, h1), (w0, h1)], r)
def bars(w0, w1, h0, h1, n, m='chrome', t=.008, up=False): return [(m, [(w0+(w1-w0)*(i+1)/(n+1), h0), (w0+(w1-w0)*(i+1)/(n+1), h1)] if up else [(w0, h0+(h1-h0)*(i+1)/(n+1)), (w1, h0+(h1-h0)*(i+1)/(n+1))], -t) for i in range(n)]
MAT = dict(lamp='#d9e4ea', unit='#f7fbff', bowl='#eef3f6', drl='#ffffff', amber='#ee9a2a', red='#c41f1b', dred='#6e1512', glow='#ff4a3a', rev='#eef0ee', grille='#1b1d20', air='#101113', black='#26282b', gloss='#141518', chrome='#cdd2d6', carbon='#34373b', plate='#f3f0e2', pipe='#8d9296', body=None, seam='#23262a', trim='#33363a', glass='#39444d', white='#f4f4f0', bump=None, bodyline='#23262a', rubber='#2b2d30', slat='#6d7276')
class Car:
    def __init__(s, g, d):
        d = {**d, **{k: [(tuple(q)+(0,))[:3] for q in d.get(k, [])] for k in ('front', 'rear', 'side', 'top')}}; s.g, s.d = g, d; s.__dict__.update({k: g[k] for k in ('L', 'W', 'H', 'WB', 'R')}); s.fo = d['fo']; s.ro = s.L-s.WB-s.fo; s.x0, s.x1 = -s.fo, s.WB+s.ro; s.hw = s.W/2; s.y = g['year']
        s.F = [(s.x0+q[0],)+tuple(q[1:]) for q in d['F']]; s.G = [tuple(q) for q in d['G']]; s.T = [(s.x1-q[0],)+tuple(q[1:]) for q in d['T']]
        if not d.get('open') and len(s.G) == 5:   # the rounded roof still reaches the height of the data
            for _ in range(4): t = s.H-fil(s.F+s.G+s.T)[:, 1].max(); s.G[2] = (s.G[2][0], s.G[2][1]+t, *s.G[2][2:])
            d['G'] = s.G
        if d.get('crest'):   # wings need metal over the wheel opening
            c = fil(d['crest']); x = np.arange(c[0][0], c[-1][0]+.001, .04); y = np.interp(x, c[:, 0], c[:, 1]); k = .03
            for cx, R in ((0, s.R), (s.WB, d.get('Rr', s.R))): a = R+d.get('gap', .032)+.058; t = np.clip(a*a-1.35*(x-cx)**2, 0, None); m = R+np.sqrt(t); m = np.where(np.abs(x-cx) < .62*a, m, 0); z = np.clip(k-np.abs(y-m), 0, None); y = np.maximum(y, m)+z*z/(4*k)
            for _ in range(3): y[1:-1] = (y[:-2]+2*y[1:-1]+y[2:])/4
            d['crest'] = [(float(a), float(b), 0) for a, b in zip(x, y)]
        full = s.F+([s.G[0]]+s.G[2:] if d.get('open') else s.G)+s.T; s.prof = fil(full); s.gs = d.get('gs', .19); s.chin, s.val = s.prof[0], s.prof[-1]
        i = int(np.argmin(np.abs(s.prof[:, 0]-s.G[0][0])+np.abs(s.prof[:, 1]-s.G[0][1]))); s.nose = s.prof[:i+1]; j = int(np.argmin(np.abs(s.prof[:, 0]-s.T[0][0])+np.abs(s.prof[:, 1]-s.T[0][1]))); s.tailp = s.prof[j:]
        s.Ra = s.R+d.get('gap', .032); s.Rr = d.get('Rr', s.R); s.belt = d['belt']; s.sec = d['sec']; s.pf, s.pr = d.get('pf', (.55, 3.2)), d.get('pr', (.55, 3.6))
        s.tw = d.get('tw', .205); s.rd = d.get('rd', 16)*.0127+.010; s.face = s.hw-d.get('inset', .022)
    def top(s, l):
        """height of the middle line"""
        p = s.prof; k = [i for i in range(len(p)-1) if min(p[i][0], p[i+1][0])-1e-9 <= l <= max(p[i][0], p[i+1][0])+1e-9]
        return max([p[i][1]+(p[i+1][1]-p[i][1])*((l-p[i][0])/(p[i+1][0]-p[i][0]) if abs(p[i+1][0]-p[i][0]) > 1e-9 else 1) for i in k] or [0.])
    def beltat(s, l): b = np.array(s.belt); return float(np.interp(l, b[:, 0], b[:, 1]))
    def endx(s, h, rear=False):
        """how far back (forward) nose or tail lie at this height"""
        p = s.tailp[::-1] if rear else s.nose; m = np.maximum.accumulate(p[:, 1]); return float(np.interp(h, m, p[:, 0]))
    def bow(s, w, rear=False):
        D, n = s.pr if rear else s.pf; u = np.clip(np.abs(w)/s.hw, 0, 1); return D*(1-np.sqrt(np.clip(1-u**n, 0, 1)))
    def on(s, w, h, rear=False):
        """place along the car of a point given in the front or rear view"""
        return s.endx(h, True)-s.bow(w, True) if rear else s.endx(h)+s.bow(w)
    def widthat(s, l):
        a, b = s.pf, s.pr; f = lambda t, D, n: (1-(1-np.clip(t/D, 0, 1))**2)**(1/n); w = s.hw*min(f(l-s.x0, *a), f(s.x1-l, *b)); return w-s.d.get('waist', 0)*math.sin(math.pi*np.clip((l-.35)/(s.WB-.7), 0, 1))
    def section(s):
        """outline of the widest cross-section, front view"""
        d = s.sec
        if d.get('pts'): return fil([(a, b, r) for a, b, r in d['pts']])
        q = [(s.hw-d['sill'], s.gs, .02), (s.hw-d['sill']*.35, s.gs+.45*(d['line']-s.gs), .10), (s.hw, d['line'], d.get('rl', .05)), (d['wb'], d['hb'], d.get('rb', .03)), (d['wr'], d['hr'], d.get('rr', .10)), (0, s.H+(s.H-d['hr'])*.0, 0)]
        if s.d.get('open'): return fil(q[:4]+[(0, s.G[0][1]+.005, 0)])
        q[-1] = (0, s.H, 0); q.insert(-1, (d['wr']*.45, s.H-.006, .25)); return fil(q)
    def rail(s, l):
        """upper edge of the side windows"""
        D = s.d['dlo']; a, c = D.get('ap', .085), D.get('cp', .06); return min(s.top(l)-D.get('rail', .075), s.top(l-a)-D.get('ah', .035), s.top(l+c)-D.get('ch', .035))
    def dlo(s):
        D = s.d['dlo']; (r0, r1) = D['r']; lo = D.get('f', s.G[0][0]-.05); ls = np.arange(lo, max(r0, r1)+.02, .01); e = D.get('lift', .012); top = np.array([s.rail(l) for l in ls]); bot = np.array([s.beltat(l)+e for l in ls]); k = D.get('kick')
        if k: bot = np.maximum(bot, np.interp(ls, [q[0] for q in k], [q[1] for q in k]))
        hb, ht = s.beltat(r0)+e, s.rail(r1); edge = r0+(r1-r0)*np.clip((np.stack([bot, top])-hb)/max(ht-hb, 1e-3), 0, 1.1); ok = top > bot+.004; P = [(l, h) for l, h, e_, o in zip(ls, bot, edge[0], ok) if o and l <= e_]; Q = [(l, h) for l, h, e_, o in zip(ls, top, edge[1], ok) if o and l <= e_]
        return soften(np.array(P+Q[::-1]), D.get('round', .035))
    def silhouette(s):
        """outer line of body, crest, extra parts (no wheels) in the side view"""
        b = [(s.val[0], s.val[1]), (s.WB+s.Rr+.05, s.gs+.02), (s.WB, s.gs), (0, s.gs), (-s.Ra-.05, s.gs+.02), (s.chin[0], s.chin[1])]; return np.vstack([s.prof, b])
# ---------------------------------------------------------------- pictures
def mix(a, b, t): A, B = [[int(c[i:i+2], 16) for i in (1, 3, 5)] for c in (a, b)]; return '#%02x%02x%02x' % tuple(round(x+(y-x)*t) for x, y in zip(A, B))
class Pic:
    n = 0
    def __init__(s, x, y, k, paint): s.x, s.y, s.k, s.o = x, y, k, []; s.paint = paint; s.lum = sum(int(paint[i:i+2], 16)*f for i, f in ((1, .3), (3, .59), (5, .11))); s.ink = '#0f1113' if s.lum > 62 else '#aeb6bd'; s.flip = 1
    def P(s, p): return s.x+p[0]*s.k*s.flip, s.y-p[1]*s.k
    def path(s, p, closed=True): return 'M'+'L'.join('%.1f %.1f' % s.P(q) for q in p)+('Z' if closed else '')
    def fill(s, p, c, line=None, t=1.2, op=1, extra=''): s.o.append(f'<path d="{s.path(p)}" fill="{c}" fill-opacity="{op}" stroke="{line or "none"}" stroke-width="{t}" stroke-linejoin="round" {extra}/>')
    def line(s, p, c=None, t=1.2, op=1, dash='', cap='round'): s.o.append(f'<path d="{s.path(p, False)}" fill="none" stroke="{c or s.ink}" stroke-width="{t}" stroke-opacity="{op}" stroke-linecap="{cap}" stroke-linejoin="round" {f"stroke-dasharray={chr(34)}{dash}{chr(34)}" if dash else ""}/>')
    def text(s, p, t, size=15, c='#33383d', a='middle', dy=0, w=''): x, y = s.P(p); s.o.append(f'<text x="{x:.1f}" y="{y+dy:.1f}" font-family="Helvetica" font-size="{size}" fill="{c}" text-anchor="{a}" {f"font-weight={chr(34)}{w}{chr(34)}" if w else ""}>{t}</text>')
    def clip(s, p): Pic.n += 1; s.o.append(f'<clipPath id="c{Pic.n}"><path d="{s.path(p)}"/></clipPath><g clip-path="url(#c{Pic.n})">')
    def end(s): s.o.append('</g>')
def wheel(P, c, r, rd, style, w=1):
    t = np.linspace(0, 2*np.pi, 60); C = lambda q, a=0, b=2*np.pi: [(c[0]+q*math.cos(x), c[1]+q*math.sin(x)) for x in np.linspace(a, b, 60)]
    P.fill(C(r), '#1c1d1f', '#000'); P.fill(C(r-.012), '#26282a'); st = int(style); met = {3: '#c9cdd0', 6: '#d5d9dc', 7: '#3a3d41', 8: '#4a4d51'}.get(st, '#b9bfc4'); P.fill(C(rd), '#101113', met, 3)
    def sp(a, w0, w1, r0=.06, off0=0, off1=0): u, v = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)]); q = np.array(c); P.fill([q+u*r0*rd/.2+v*(off0-w0)*rd, q+u*rd*.97+v*(off1-w1)*rd, q+u*rd*.97+v*(off1+w1)*rd, q+u*r0*rd/.2+v*(off0+w0)*rd], met, '#000', .5)
    n, kind = {0: (5, .17), 1: (8, .09), 2: (6, 0), 3: (16, 0), 4: (7, .10), 5: (5, 0), 6: (0, 0), 7: (5, .2), 8: (10, .05)}.get(st, (5, .15))
    if st == 6: P.fill(C(rd*.97), '#d5d9dc', '#555', 1); P.fill(C(rd*.55), '#c2c7cb', '#777', 1); [P.fill([(c[0]+(rd*.78+.012*math.cos(x))*math.cos(a)-.012*math.sin(x)*math.sin(a), c[1]+(rd*.78+.012*math.cos(x))*math.sin(a)+.012*math.sin(x)*math.cos(a)) for x in np.linspace(0, 6.28, 10)], '#15171a') for a in np.arange(10)*2*np.pi/10]
    for i in range(n):
        a = math.pi/2+2*math.pi*i/n
        if st == 2: sp(a, .05, .05, .05, -.07, -.13); sp(a, .05, .05, .05, .07, .13)
        elif st == 3: sp(a, .022, .02, .05, -.04, .28); sp(a, .022, .02, .05, .04, -.28)
        elif st == 5: sp(a, .06, .045, .05, -.05, -.19); sp(a, .06, .045, .05, .05, .19)
        elif st == 7: sp(a, .11, .22, .05)
        else: sp(a, kind*1.1, kind*.8, .04)
    P.fill(C(rd*.17), met, '#333', .8)

HATCHES = ('hatch87', 'hatch02', 'hatch19', 'glace18', 'city95', 'kei98', 'ev-small22', 'estate95', 'n1-95', 'estate17', 'ev-cross22', 'tsubame87')
def lidline(s):
    """boot lid, tailgate or engine lid as an outline for one half: ('rear', [(w, h, r)]) down to the bumper joint and between the lamps, or ('top', [(l, w, r)]) for an engine behind the seats"""
    d = s.d; T = d.get('boot')
    if not T or s.g['cls'] == 'Prototype': return None
    w0, h0, w1 = T[:3]; hd = d['T'][0][1]; foot = s.G[-1]; near = s.x1-foot[0]; id = s.g['id']
    if s.g['drive'] in ('MR', 'RR') and id not in ('zelenka-130-r',): return 'top', [(foot[0]+.05, -.02), (foot[0]+.05, min(w1, d['sec']['wb']-.06), .06), (s.x1-.16, w0, .06), (s.x1-.16, -.02)]
    br = d.get('br') or (.3, .3, 'none', .7); h1 = (max(br[1], .42) if br[2] != 'none' else .52)+.012; W = min(w0, .76*s.hw); inner = [min(p[0] for p in q[1]) if isinstance(q[1], list) else q[1][0]-q[1][2] for q in d.get('rear', []) if q[0] in ('red', 'dred', 'lamp', 'gloss', 'chrome', 'glow') and q[2 if isinstance(q[1], list) else 0] is not None]; inner = [a for a in inner if a > .28]
    W = min([W]+[a-.030 for a in inner]); q = [(-.02, h1), (W, h1, .035)]
    if near < .55 and s.G[-2][1] > hd+.2 and not (id == 'wrenfield-finch' or s.y < 1982): return 'rear', q+[(W+.012, hd-.06, .05), (max(w1, W+.02), foot[1]+.02, .05), (d['sec']['wr']*.97, s.G[-2][1]+.03), (d['sec']['wr']*.97-.04, 1.9), (-.02, 1.9)]
    return 'rear', q+[(W+.012, hd-.07, .04), (max(w1, W+.02), hd+.03), (max(w1, W+.02)-.02, 1.7), (-.02, 1.7)]
