"""Everything set into the skin: grilles, ducts, front lamps, tail lamps. An outline is cut out of the panels, closed again by walls, and filled."""
import numpy as np, math, lib, skin
from params import *
from trim import *
from panels import *
from paths import *
IN = dict(nose=np.array([0, 1., 0]), tail=np.array([0, -1., 0]), side=np.array([-1., 0, 0]), top=np.array([0, 0, -1.])); VIEW = dict(nose='front', tail='rear', side='side', top='top')
def outline(o):
    if isinstance(o, dict) and 'poly' in o: return o['poly']
    q = o['outline'] if isinstance(o, dict) else o
    if q[0] == 'circle': _, w, h, r = q; a = np.linspace(0, 2*np.pi, 41)[:-1]; return np.stack([w+r*np.cos(a), h+r*np.sin(a)], 1)
    return curve(q)
def grown(poly, d):
    """the outline moved outwards by d"""
    p = np.asarray(poly, float); a = (p[:, 0]*np.roll(p[:, 1], -1)-np.roll(p[:, 0], -1)*p[:, 1]).sum(); e = np.roll(p, -1, 0)-p; e /= np.maximum(np.linalg.norm(e, axis=1, keepdims=True), 1e-12); m = np.stack([e[:, 1], -e[:, 0]], 1)*np.sign(a); b = m+np.roll(m, 1, 0); return p+d*b/np.maximum((b*b).sum(1, keepdims=True)/2, .4)
def region(c, o, end=None): return c.draw(VIEW[end or o['end']], outline(o))
def collect(kit, c):
    H = []
    for kind, end, L in (('open', None, c.p['openings']), ('lamp', 'nose', c.p['lamps']), ('tail', 'tail', c.p['tails'])):
        for i, o in enumerate(L):
            if 'outline' not in o and 'lid' not in o: continue
            if 'lid' in o: H.append(dict(kind='lid', end='top', o=o, f=c.draw('top', curve(o['lid']), where=lambda V, N: V[:, 2] > .4), gap=.0030, name=f'lampdoor{i}')); continue
            e = o.get('end', end); H.append(dict(kind=kind, end=e, o=o, f=region(c, o, e), gap=.0022 if kind != 'open' else .0008, name=o.get('name', f'{kind}{i}'), r=.0018 if kind == 'open' else .0014, fold=.012))
    q = c.p['exhaust']
    if q and q.get('cut', True):   # room in the bumper round every pipe
        for i, (x, h) in enumerate(q['at']): R = q['size']; r = np.array([R, R] if np.ndim(R) == 0 else R)+q.get('room', .013); o = dict(outline=[('raw',)], poly=np.array([x, h])+oval(*r, 32, 3.2 if q['shape'] != 'rect' else 7), end='tail', fill='duct', depth=.05, wall=q.get('wall', 'gloss')); H.append(dict(kind='open', end='tail', o=o, f=region(c, o, 'tail'), gap=.0008, name=f'pipe{i}', r=.0018, fold=.012))
    for a in H:   # lamps and grilles that sit in a recessed panel start at the depth of that panel, which leaves room for them
        if a['kind'] != 'open' or a['o'].get('fill') != 'panel' or a['end'] == 'top': continue
        A = np.asarray(outline(a['o'])); a['inside'] = []
        for b in H:
            if b is a or b['end'] != a['end'] or 'lid' in b['o']: continue
            m = np.abs(np.asarray(outline(b['o'])).mean(0)) if np.asarray(outline(b['o']))[:, 0].min() >= 0 else np.array([0, np.asarray(outline(b['o']))[:, 1].mean()]); hit = spans(A, m[1], 1)
            if any(x0 <= m[0] <= x1 for x0, x1 in hit): b['sink'] = a['o'].get('depth', .03); a['inside'].append(b)
    return H
def pane(kit, h, d=0.):
    q = cut(kit.full, Off(h['f'], d), kit.tol); return q if not h.get('sink') else Patch(q.S, q.V+IN[h['end']]*h['sink'], q.N, q.T)
def flat(kit, q, k=2): return kit.slim(q, 'trim', {2: (.0015, .0010, 12, .5), 1: (.004, .003, 20, .7), 0: (.011, .004, 26, .9)})
def tube_in(kit, name, mat, q, steps, mirror=True, angle=50):
    """walls of a hole: its outline carried through shifts (vector, scale about the middle)"""
    for L, closed in loops(q):
        v = q.V[L]; half = np.abs(v[:, 0]).min() < 1e-6; m = v.mean(0)*[0 if half else 1, 1, 1]
        if kit.level < 2: k = max(1, len(v)//(40 if kit.level else 16)); i = np.arange(0, len(v), k); i = np.unique(np.r_[i, len(v)-1]) if not closed else i; v = v[i]
        G = np.array([m+(v-m)*(s if np.ndim(s) == 0 else np.array(s))+np.array(o) for o, s in steps]); G = np.concatenate([G, G[:, :1]], 1) if closed else G; g = lib.grid(G, angle=angle); f = np.cross(g[0][g[2][:, 1]]-g[0][g[2][:, 0]], g[0][g[2][:, 2]]-g[0][g[2][:, 0]]); g = g if (f*(g[0][g[2]].mean(1)-G.mean((0, 1)))).sum() < 0 else (g[0], -g[1], g[2][:, ::-1]); kit.add(name, mat, *g, mirror=mirror)
def back(kit, name, mat, q, off, s=1., N=None):
    half = np.abs(q.V[:, 0]).min() < 1e-6; m = q.V.mean(0)*[0 if half else 1, 1, 1]; kit.add(name, mat, m+(q.V-m)*s+off, q.N if N is None else np.tile(N, (len(q.V), 1)), q.T, soft=True)
def build(kit):
    for h in kit.holes: dict(open=grille, lamp=lamp, tail=lamp, lid=lid)[h['kind']](kit, h)
# ---------------------------------------------------------------- grilles and ducts
def grille(kit, h):
    o, L, c, U = h['o'], kit.level, kit.c, kit.U; n, d = h['name'], IN[h['end']]; dep = o.get('depth', .03); q = flat(kit, pane(kit, h)); poly = outline(o); fill = o['fill']
    if not L: kit.add('grille_'+n, o.get('mat', 'trim') if fill == 'panel' or fill == 'bars' and o.get('mat') == 'chrome' and False else 'trim', q.V+d*.004, q.N, q.T); return
    if o.get('frame'): ring(kit, 'grille_ring_'+n, o['frame'][0], h, poly, o['frame'][1])
    if fill == 'panel':
        tube_in(kit, 'grille_wall_'+n, 'trim', q, [(0*d, 1.), (d*dep, .995)]); s = pane(kit, h, .001)
        for b in h.get('inside', []): s = cut(s, Off(b['f'], -.0008, True), kit.tol)
        s = flat(kit, s); kit.add('grille_'+n, o.get('mat', 'gloss'), s.V+d*dep, s.N, s.T, soft=True); return
    deep = max(dep+.07, .10); wall = o.get('wall', 'gloss'); tube_in(kit, 'grille_wall_'+n, wall, q, [(-d*.0005, 1.), (d*dep, .985)]); tube_in(kit, 'grille_duct_'+n, 'trim', q, [(d*dep, .985), (d*deep, .93)]); back(kit, 'grille_back_'+n, 'radiator' if fill == 'mesh' and o.get('radiator', True) and np.ptp(poly[:, 1]) > .10 else 'soot', q, d*deep*.98, .93)
    ax = (0, 2) if h['end'] in ('nose', 'tail') else (1, 2) if h['end'] == 'side' else (0, 1)
    if fill == 'mesh': V = q.V+d*dep; kit.add('grille_mesh_'+n, 'mesh', V, q.N, q.T, soft=True, uv=V[:, ax]/o['tile'])
    if fill in ('bars', 'egg'): bars(kit, h, poly, d*dep)
    if fill == 'duct' and o.get('blade'):
        a, b, m = o['blade']; pts = along([a, b], 7); p, nn = ats(U, VIEW[h['end']], pts); kit.add('duct_blade_'+n, m, *strip(p+d*.010, nn, [(-.004, -.014), (.004, -.014), (.004, .003), (0, .005), (-.004, .003)]))
def ring(kit, name, mat, h, poly, w, up=.006):
    """frame of constant width round an outline, standing on the skin"""
    p, n = ats(kit.U, VIEW[h['end']], along(np.vstack([poly, poly[:1]]), 2+int(len(poly)*(1.2 if kit.level > 1 else .5)), False)); full = poly[:, 0].min() >= 0 or h['end'] in ('side', 'top'); r = min(.004, w*.35)
    sec = np.array([(-w*.15, -.010), (-w*.15, up*.5), (-w*.15+r*.4, up), (w*.5, up*1.25), (w*.85-r*.4, up), (w*.85, up*.5), (w*.85, -.004)] if kit.level > 1 else [(-w*.15, -.008), (0, up), (w*.7, up), (w*.85, -.004)]); d, a, o = frames(p, n); d[0] = d[-1] = (p[1]-p[-2])/np.linalg.norm(p[1]-p[-2]); a = np.cross(n, d); a /= np.linalg.norm(a, axis=1, keepdims=True); o = np.cross(d, a); mid = p.mean(0); sg = 1 if ((p-mid)*a).sum() > 0 else -1; G = p[:, None]+a[:, None]*sg*sec[None, :, :1]+o[:, None]*sec[None, :, 1:]; g = lib.grid(G, angle=50); kit.add(name, mat, *(g if (g[1]*n[np.minimum(0*g[1][:, 0].astype(int), 0)]).sum() > 0 or (g[1]@n.mean(0)).sum() > 0 else (g[0], -g[1], g[2][:, ::-1])), mirror=full)
def spans(poly, v, ax):
    """where a line x[ax] = v runs inside an outline"""
    a, b = poly, np.roll(poly, -1, 0); k = (a[:, ax]-v)*(b[:, ax]-v) < 0; t = (v-a[k, ax])/(b[k, ax]-a[k, ax]); x = np.sort(a[k, 1-ax]+(b[k, 1-ax]-a[k, 1-ax])*t); return [(x[i], x[i+1]) for i in range(0, len(x)-1, 2)]
def bars(kit, h, poly, off):
    o, U, L = h['o'], kit.U, kit.level; m = o['mat']; w = o['thick']; full = poly[:, 0].min() >= 0; lo, hi = poly.min(0), poly.max(0); d = IN[h['end']]
    def one(pts, w, deep):
        p, n = ats(U, VIEW[h['end']], pts); n = 0*n-d; sec = [(-w/2, -deep), (-w/2, -.002), (-w*.25, .001), (w*.25, .001), (w/2, -.002), (w/2, -deep)] if L > 1 else [(-w/2, -deep), (-w/2, 0), (w/2, 0), (w/2, -deep)]; kit.add('grille_bar_'+h['name'], m, *strip(p+off, n, sec, 30), mirror=full)
    H = o['n'] if not o.get('upright') else 0; X = o['nx'] if o['fill'] == 'egg' else o['n'] if o.get('upright') else 0
    for i in range(H):
        v = lo[1]+(hi[1]-lo[1])*(i+1)/(H+1)
        for a, b in spans(poly, v, 1): one(np.stack([np.linspace(a, b, 13 if L > 1 else 5), np.full(13 if L > 1 else 5, v)], 1), w, o.get('deep', .016))
    for i in range(X):
        v = lo[0]+(hi[0]-lo[0])*(i+1)/(X+1)
        for a, b in spans(poly, v, 0): one(np.stack([np.full(4, v), np.linspace(a, b, 4)], 1), w*(.8 if H else 1), o.get('deep', .016)*.9)
# ---------------------------------------------------------------- lamps
def lamp(kit, h):
    o, L, U = h['o'], kit.level, kit.U; end = h['end']; d, view, n = IN[end], VIEW[end], h['name']; poly = outline(o); q = pane(kit, h, .0010*kit.e); sec = o.get('sections'); cover = o.get('cover', 'clear'); red = end == 'tail'
    if o.get('ring'): ring(kit, n+'_ring', o['ring'], h, poly, o.get('ringw', .008), .004+.5*o.get('dome', 0))
    if sec:   # coloured plastic, each field its own piece of the skin
        rest = q
        for i, (m, r) in enumerate(sec):
            a, rest = (rest, rest) if r is None and i == len(sec)-1 else kit.split(rest, kit.c.draw(view, outline(r)), .0006, .0015) if r is not None else (rest, None)
            if r is None and len(sec) > 1: f = kit.c.draw(view, outline(sec[1][1])); a = cut(rest or q, Off(f, -.001*kit.e, True), kit.tol); rest = cut(q, Off(f, .001), kit.tol)
            kit.panel(f'{n}_{i}', m, a, .0012, .006, move=o.get('dome', .001))
        if L: tube_in(kit, n+'_seat', 'rubber', flat(kit, q), [(d*.001, 1.0), (d*.015, 1.0)])
        return
    if not L:
        a = flat(kit, q); bowls = [u for u in o['units'] if u['kind'] == 'bowl']; kit.panel(n+'_far', o.get('floor', 'gloss') if not bowls else 'redlens' if red else 'chrome', q)   # a dark housing stays dark, a reflector bright
        for u in o['units']:
            if u['kind'] == 'guide': rod(kit, n+'_guide', u.get('mat', 'lamp'), view, u['path'], -.008, u.get('r', .0045)*1.8, 7, 4)
        return
    # cover
    cov = q; dome = o.get('dome', 0)
    if cover == 'ribbed' and L > 1: cov = refine(cov, None, .0004, 4, .010, 5)
    m = 'redglass' if o.get('cover') == 'red' else 'smoke' if o.get('cover') == 'smoke' else 'lens'; kit.panel(n+'_cover', m, cov, .0010, .003, move=.0006+dome*.6)
    f = flat(kit, pane(kit, h, .0015)); dep = o.get('depth', .06); fl = o.get('floor', 'gloss'); bs = [setback(kit, h, u, dep)[0]+.066 for u in o['units'] if u['kind'] == 'bowl']; dep = max([dep]+bs); fl = 'silver' if bs and fl == 'trim' else fl; tube_in(kit, n+'_wall', fl, f, [(d*.002, .997), (d*dep*.45, .985), (d*dep, .95)]); back(kit, n+'_floor', fl, f, d*dep*.98, .955)
    s = .0045   # a bright inner edge follows the outline just behind the cover
    if L > 1 and not o.get('ring'): tube_in(kit, n+'_rim', 'trim', f, [(d*.0025, .999), (d*.0060, .985), (d*.0100, .980)])
    for i, u in enumerate(o['units']): unit(kit, h, u, i, dep)
def rod(kit, name, mat, view, path, inward, r, n, k, group='body'):
    pts = along(path, n); p, nn = ats(kit.U, view, pts); p = p-nn*inward; kit.add(name, mat, *lib.tube(p, r, k), group); return p
def setback(kit, h, u, dep):
    """how far behind the cover a round unit sits: deep enough that its rim stays under a slanting cover"""
    _, nn = at(kit.U, VIEW[h['end']], *u['at']); r = u['r']; R_ = r if np.ndim(r) == 0 else max(r); return min(u.get('back', .012)+R_*1.1*math.hypot(nn[0], nn[2])/max(abs(nn[1]), .35), dep+.02), nn
def unit(kit, h, u, i, dep):
    L, U = kit.level, kit.U; end = h['end']; d, view, n = IN[end], VIEW[end], h['name']; k = u['kind']; hi = L > 1; put = lambda nm, m, g, M=None, at=None: kit.put(f'{n}_{nm}', m, g, True, 'body', M, at)
    if k == 'guide':   # light guide lying in a bright channel
        r = u.get('r', .0045); b = u.get('back', .010)+h.get('sink', 0); rod(kit, n+'_guide', u.get('mat', 'lamp'), view, u['path'], b, r, 26 if hi else 9, 7 if hi else 4)
        if hi and u.get('mat', 'lamp') != 'chrome': rod(kit, n+'_channel', 'gloss' if end == 'tail' else 'chrome', view, u['path'], b+r*1.25, r*1.7, 18, 6)
        return
    if k == 'cells':
        a, b, m = np.array(u['a']), np.array(u['b']), u['n']; w = np.linalg.norm(b-a)/m
        for j in range(m): p, nn = at(U, view, *(a+(b-a)*(j+.5)/m)); M = lib.frame((nn[0]*.6, nn[1], 0)); am = j < u.get('amber', 0); put('cell', 'amber' if am else 'redlens', lib.box((w*.74, .017, .006), .0012, 1), M, p-nn*.022); put('cell_frame', 'gloss', lib.box((w*.90, .024, .012), .001, 1), M, p-nn*.030)
        return
    if k == 'block':
        w0, w1, h0, h1 = u['box']; f = kit.c.draw(view, np.array([(w0, h0-.01), (w1+.05, h0-.01), (w1+.05, h1+.01), (w0, h1+.01)])); q = cut(cut(kit.full, Off(h['f'], .002), kit.tol), f, kit.tol); q = flat(kit, q); kit.add(n+'_block', u['mat'], q.V+d*.006, q.N, q.T, soft=True); return
    p, nn = at(U, view, *u['at']); p = p+d*h.get('sink', 0); ax = -d; M = lib.frame(ax if k == 'projector' else (ax+.0*nn)); r = u['r']; b, _ = setback(kit, h, u, h['o'].get('depth', .06))
    if k == 'projector':   # barrel, bright ring, glass ball in front of a shutter with a cut-off edge
        o = p+d*b; m = 28 if hi else 12; T = lambda pr, a=35, m=m: lib.turned(pr, m, 'z', a)
        put('barrel', 'gloss', T([(.005, r*1.08), (.003, r*1.15), (-.004, r*1.16), (-.045, r*1.10)]), M, o); put('bezel', 'chrome', T([(-.004, r*.97), (.0040, r*1.00), (.0065, r*1.06), (.0050, r*1.10)]), M, o)
        a = np.linspace(0, 1, 7 if hi else 4)*1.15; put('ball', 'lens', T([(-.004+r*.62*(math.cos(x)-math.cos(1.15))/(1-math.cos(1.15)), r*.97*math.sin(x)/math.sin(1.15)) for x in a], 80), M, o)
        put('shutter', 'metal', T([(-.022, 0), (-.020, r*.95)], 80), M, o); put('glow', 'lamp', lib.move(lib.box((r*1.15, r*.62, .002), 0), None, (0, r*.34, -.0165)), M, o)
    if k == 'bowl':   # pressed reflector with bulb and cap
        sq_ = u.get('square'); rx, ry = r if sq_ else (r, r); m = 36 if hi else 14; e = 5. if sq_ else 2.; rows = []
        for x in np.linspace(1, .16, 7 if hi else 4): rows.append(np.c_[oval(rx*x, ry*x, m, 2+(e-2)*x**2), np.full(m, -.062*(1-x*x))])
        G = np.array(rows); g = lib.grid(G, False, True, 60); g = facing(g, (0, 0, 1)); o = p+d*b; put('bowl', 'chrome', g, M, o); put('bulb', 'lamp', lib.turned([(-.018, 0), (-.020, .006), (-.030, .009), (-.055, .009)], 12, 'z', 60), M, o); put('bulb_cap', 'chrome', lib.turned([(-.010, 0), (-.012, .010), (-.020, .0125), (-.030, .0125)], 12, 'z', 50), M, o)
def lid(kit, h):
    """pop-up lamp, closed: a lid of body colour with its own shut line"""
    a = pane(kit, h, .0020*kit.e); kit.panel(h['name'], 'paint', a, .0020 if kit.level > 1 else 0, .010, seam=True)
