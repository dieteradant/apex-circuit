"""The outer skin: panels, glass, the dark inner skin."""
import numpy as np, lib
from params import *
from trim import *
from panels import *
import openings
def calm(p, n=24):
    """far version: normals averaged over a hand's width, so that a few large triangles do not pick up single creases as blotches"""
    E = np.unique(np.sort(np.concatenate([p.T[:, [0, 1]], p.T[:, [1, 2]], p.T[:, [2, 0]]]), 1), axis=0); N = p.N.copy(); mid = np.abs(p.V[:, 0]) < 1e-4; k = np.bincount(E.ravel(), minlength=len(N))[:, None]+1.
    for _ in range(n):
        M = N.copy(); np.add.at(M, E[:, 0], N[E[:, 1]]); np.add.at(M, E[:, 1], N[E[:, 0]]); N = M/k; N[mid, 0] = 0; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    return Patch(p.S, p.V, N, p.T)
def build(kit, U):
    c = Lines(U); kit.c = c; kit.U = U; p = U.F.p; t, L, e = kit.tol, kit.level, kit.e; r = .0021 if L > 1 else 0; full = kit.full = kit.base(U); rest = full; print('skin', len(full.T), flush=True)
    edge = [(c.arch_f, .0045, .040), (c.arch_r, .0045, .040)]
    kit.holes = openings.collect(kit, c)                                   # lamps, grilles, ducts: outlines cut out of the panels
    edge += [(h['f'], h.get('r', .0016), h.get('fold', .012)) for h in kit.holes]
    for a in (c.arch_f, c.arch_r): rest = cut(rest, Off(a, -.0035*e, True), t)
    rest = cut(rest, fn(lambda V: np.where(V[:, 2] < p['floor']+.06, p['floor']+.0025-V[:, 2], -1)), t)   # the flat underside belongs to the floor
    for h in kit.holes: rest = cut(rest, Off(h['f'], -h.get('gap', .003)*e, True), t)
    for i, (n, m, f) in enumerate(c.clad): a, rest = kit.split(rest, f, .0016 if L > 1 else 0, .0022); kit.panel('clad_'+n, m, a, .0016, .010, special=edge)
    if p['cabin']: rest = glass(kit, c, rest)
    if not L: kit.panel('shell', 'paint', calm(rest)); return c
    if p['cabin']:
        b_ = np.array([q[:2] for q in p['cut']['bonnet']], float); cw = p['cut'].get('cowl', (b_[:, 0].max()-.15, abs(b_[b_[:, 0] > b_[:, 0].max()-.12, 1]).max()-.03)); f = fn(lambda V: np.maximum.reduce([c.valley(V)-.03, cw[0]-yl(V), yl(V)-1.35, np.abs(V[:, 0])-cw[1], np.where(V[:, 2] > .55, -1, 1.)])); bon, rest = kit.split(rest, c.bonnet, r); 
        if p['cut'].get('cowl', p['cabin_']['style'] == 'modern'): a, rest = kit.split(rest, f, .0014 if L > 1 else 0, .002); kit.panel('cowl', p['cut'].get('cowl_mat', 'trim'), a, .0014, .008)   # older cars: painted up to the screen
    else: bon, rest = kit.split(rest, c.bonnet, r)
    kit.panel('bonnet', 'paint', bon, r, .012, special=edge, seam=True)
    body_only = lambda f: lambda V, N: np.maximum(f(V, N), c.valley(V)-.022)   # up to the window seal
    L_ = [('lid', c.lid)]*bool(c.lid)+[('front_bumper', c.front_bumper), ('rear_bumper', c.rear_bumper)]+[(f'door{i}', body_only(d)) for i, d in enumerate(c.doors)]
    for n, f in L_: a, rest = kit.split(rest, f, r); kit.panel(n, p.get('bumper_mat', 'paint') if 'bumper' in n else 'paint', a, r, .012, special=edge, seam=True)
    if c.flap:   # only on the right-hand side
        q = Patch(rest.S, rest.V, rest.N, rest.T); a, b = kit.split(q, c.flap, .0014 if L > 1 else 0, .003); k = len(kit.parts); near = np.array([1., 1, 1]); lo, hi = c.flap.poly.min(0)-.03, c.flap.poly.max(0)+.03; box = fn(lambda V: np.maximum(np.abs(yl(V)-(lo[0]+hi[0])/2)-(hi[0]-lo[0])/2, np.abs(V[:, 2]-(lo[1]+hi[1])/2)-(hi[1]-lo[1])/2)); plain, ring = cut(rest, box, t), cut(b, box, t); rest = cut(rest, Off(box, 0, True), t)
        kit.panel('flap', 'paint', a, .0014, .008, side=-1); kit.panel('flap_ring', 'paint', ring, .0014, .008, special=edge, side=-1, seam=False); kit.panel('flap_side', 'paint', plain, 1e-5, 1e-5, side=1)
        i = [k for k, q in enumerate(kit.parts) if q['name'] in ('flap_ring', 'flap_side')]
    x = p['cut'].get('fender', p['cut']['doors'][0][0][0]+.05 if p['cut']['doors'] else .7); fend, rest = kit.split(rest, fn(lambda V: np.maximum(yl(V)-x, c.valley(V))), r, .003)
    kit.panel('fenders', 'paint', fend, r, .012, special=edge); kit.panel('side', 'paint', rest, r, .012, special=edge)
    liner(kit, U, c); return c
def glass(kit, c, rest):
    """windows: rubber seal, black printed border, pane; door frames and pillar covers in gloss black; a bright strip where the car has one"""
    p = c.p; t, L = kit.tol, kit.level; q = p['glass']; low = lambda V: c.valley(V)
    for n, f, k in (('screen', c.screen, 'screen'), ('side', c.dlo, 'side'), ('rear', c.rear, 'rear')):
        if f is None: continue
        s, rest = kit.split(rest, f, .0014 if L > 1 else 0, .004); d = q[k]; w = d['border']; border = d.get('mat', 'gloss')
        if k == 'screen': h = d.get('header', w); g = lambda V, N, f=f, w=w, h=h: np.maximum(f(V, N)+w, c.gr(V)+d['top']+h)
        elif k == 'side':
            pil = c.pillars; g = lambda V, N, f=f, w=w: np.maximum.reduce([f(V, N)+w]+[.006-z(V, N) for z in pil])
        else: g = lambda V, N, f=f, w=w: f(V, N)+w
        if not L:
            old = k == 'side' and p['cabin_']['style'] != 'modern'; tr = q.get('trim') if k in (q.get('trim_on') or ('side',)) else None; b = cut(s, Off(g, 0, True), t)
            if tr: b0 = max(tr[1]*1.3, .012); kit.panel(n+'_strip', tr[0], cut(b, lambda V, N, f=f: -(f(V, N)+b0), t)); b = cut(b, Off(f, b0), t)
            kit.panel(n+'_border', q.get('frame', 'paint') if old else border, b); kit.panel(n+'_glass', 'glass', cut(s, g, t)); continue
        tr = q.get('trim') if k in (q.get('trim_on') or ('side',)) else None; rub = .0045; b0 = 0
        if tr: b0 = tr[1]; kit.panel(n+'_strip', tr[0], cut(s, lambda V, N, f=f: -(f(V, N)+b0), t), .0018, .004, move=.0020)
        kit.panel(n+'_seal', 'rubber', cut(cut(s, Off(f, b0), t) if b0 else s, lambda V, N, f=f: -(f(V, N)+b0+rub), t), .0012, .0014, move=.0006)
        z = cut(s, Off(f, b0+rub+.0006), t); mv = d.get('proud', .0018 if k == 'side' else .0022)
        if k == 'side' and p['cabin_']['style'] == 'modern' or k != 'side': kit.panel(n+'_border', border, cut(z, Off(g, 0, True), t), .0010, .0012, move=mv)
        else: kit.panel(n+'_frame', p['glass'].get('frame', 'paint'), cut(z, Off(g, 0, True), t), .0022, .006, move=mv+.002)
        kit.panel(n+'_glass', 'glass', cut(z, g, t), .0002, .0002, move=mv)
    return rest
def liner(kit, U, c):
    """dark inner skin behind the panels: closes the view through the gaps"""
    F = U.quads; p = refine(Patch(U, U.base, U.N0, np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])), None, .006, 16, .05, 3)
    for f, m in [(c.arch_f, .024), (c.arch_r, .024)]+[(h['f'], .010) for h in kit.holes]+([(f, -.010) for f in (c.screen, c.dlo, c.rear) if f] if c.p['cabin'] else []): p = cut(p, Off(f, -m, True), .006)
    m_ = .016 if kit.level > 1 else .040; p = thin(p, *((.0125, .010, 55, .75) if kit.level > 1 else (.022, .035, 70, .9))); V = p.V-p.N*m_; mid = np.concatenate([V[p.T].mean(1)]+[V[p.T[:, [i, (i+1) % 3]]].mean(1) for i in range(3)]); ok = (U.f(mid).reshape(4, -1) < -m_*.35).all(0) & (U.f(V)[p.T] < -m_*.5).all(1); kit.add('liner', 'interior', V, p.N, p.T[ok], soft=True)
