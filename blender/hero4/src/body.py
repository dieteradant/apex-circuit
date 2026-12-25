"""The outer skin: panels, openings, glass."""
import numpy as np, skin
from params import *
from trim import *
from panels import *
def planar(ax, s): return lambda V: np.stack([V[:, ax[0]]/s, V[:, ax[1]]/s], 1)
MESH = .056   # one tile of the grille texture
FRONT, SIDE, TOP = (0, 2), (1, 2), (0, 1)
def build(kit, U, O):
    c = Lines(U, O); tol = kit.tol; r = .0020; p = U.F.p; X = {}; full = kit.base(O); rest = full; X['full'] = X['outer'] = full; print('skin', len(full.T))
    e = kit.e; edge = [(c.arch_f, .005, .020), (c.arch_r, .005, .020), (c.lamp, .0015, .010), (c.handle, .002, .02)]+[(f, .0055, q[1]+.003) for f, q in zip(c.recess, p['recess'])]
    for a in ('arch_f', 'arch_r'): rest = cut(rest, Off(getattr(c, a), -.0035*e, True), tol)
    rest = cut(rest, fn(lambda V: np.where(V[:, 2] < .2, p['floor']+.0025-V[:, 2], -1)), tol)   # the flat underside belongs to the floor
    holes = [(n, f, .0030) for n, f in (('mouth', getattr(c, 'mouth', None)), ('gill', getattr(c, 'gill', None))) if f]
    if p['vent'] and p['vent']['depth']: holes += [('vent', c.vent, .0025)]
    if c.louv: holes += [('louv', c.louv, .0030)]
    if c.vents: holes += [('vents', c.vents, .0030)]
    # deep set openings in nose and tail: the edge of the panel is folded in to the depth of a black frame, which carries the opening
    X['frame'] = []; X['holes'] = holes
    if not kit.level: far_skin(kit, c, rest, full); return c, X
    for i, f in enumerate(c.recess):
        X['frame'].append(cut(full, Off(f, -.0025*e), tol)); rest = cut(rest, Off(f, -.0055*e, True), tol)
    if kit.level:
        for n, f, m in holes: rest = cut(rest, Off(f, -m*e, True), tol)
    for n, f in (('handle', c.handle), ('lamp', c.lamp))[0 if kit.level else 1:]: rest = cut(rest, Off(f, -.0034*e, True), tol)
    # glass first, then the panels
    m_ = .0014 if kit.level > 1 else 0; s, rest = kit.split(rest, c.screen, m_, .004); d, rest = kit.split(rest, c.dlo, m_, .004); X['screen'], X['dlo'] = s, d
    if kit.level:   # the narrow strip between windscreen and bonnet is a black cowl, up to the foot of the pillar
        cowl = fn(lambda V: np.maximum.reduce([-c.valley(V, None), p['win']['pillar']-c.rail(V)[0], yl(V)-1.35, V[:, 2]-1.0, np.where(yl(V) < 1.35, 0*V[:, 0]-1, 1)])); a, rest = kit.split(rest, cowl, .0014, .003); kit.panel('cowl', 'trim', a, .0014, .006)
    if kit.level:   # a dark strip behind the line round every pane, so that no gap lets the eye into the cabin
        for f in (c.screen, c.dlo)+((c.engine,) if c.engine else ()): b = cut(cut(cut(full, fn(lambda V: np.where((V[:, 2] > .62) & (yl(V) > -.05) & (yl(V) < WB+.75) & (np.abs(c.valley(V, None)) < .07) | (c.valley(V, None) > 0), -1., 1.)), .03), Off(f, -.020), .006), Off(f, .016, True), .006); b = thin(b, *((.004, .004, 25, .3) if kit.level > 1 else (.007, .010, 40, .5))); kit.add('gap_back', 'soot', b.V-b.N*.0150, b.N, b.T, soft=True)
        for f in (c.bumper, c.rearbumper) if kit.level > 1 else (): b = cut(cut(cut(full, (lambda V, N: np.where((V[:, 0] > .62) & ((yl(V) < -.2) | (yl(V) > WB+.2)) & (V[:, 0] > np.where(yl(V) > 2, .80, .62)) & (np.minimum(c.arch_f(V, N), c.arch_r(V, N)) > .020), -1., 1.)), .012), Off(f, -.007), .006), Off(f, .007, True), .006); b = thin(b, .004, .004, 25, .3); kit.add('gap_back', 'soot', b.V-b.N*.0150, b.N, b.T, soft=True)
    if c.engine: X['engine'], rest = kit.split(rest, c.engine, .0014 if c.p.get('rearglass') else .0025, .003)
    for name, f, mat in (('chin', c.chin, 'carbon'), ('bonnet', c.bonnet, 'paint'), ('front_bumper', c.bumper, 'paint'), ('door', lambda V, N: np.maximum(c.door(V, N), c.valley(V, None)), 'paint'), ('rear_lower', c.lower, 'carbon'), ('rear_bumper', c.rearbumper, 'paint'), ('rear_clam', c.clam, 'paint')):
        a, rest = kit.split(rest, f, r)
        if name == 'rear_lower': a = cut(a, Off(c.tunnel, 0, True), tol); a = cut(a, Off(c.guard, 0, True), tol) if c.guard else a
        if name == 'chin': continue   # its place is taken by a strip drawn with the splitter
        if name == 'bonnet': a = cut(a, Off(c.valley, .004), tol)
        kit.panel(name, mat, a, r, .012, special=edge)
    fend, quarter = kit.split(rest, fn(lambda V: np.maximum(yl(V)-1.0, c.valley(V, None))), r, .003)
    if c.flap and kit.level: a, quarter = kit.split(quarter, c.flap, .0015, .003); kit.panel('fuel_flap', 'paint', a, .0015, .008)
    kit.panel('fenders', 'paint', fend, r, .012, special=edge); kit.panel('quarter', 'paint', quarter, r, .012, special=edge)
    if kit.level: liner(kit, U, c, holes)
    glass(kit, c, s, d); X['holes'] = holes; return c, X
def far_skin(kit, c, rest, full):
    """far away: one closed skin without folds, cut only where the material changes, since no colour may be baked: glass, black and strip print, lamps, grilles, outlets, dark lower parts"""
    S = lambda p, f: (cut(p, Off(f, 0), kit.tol), cut(p, Off(f, 0, True), kit.tol)); flat = lambda n, m, p, **k: len(p.T) and kit.panel(n, m, p, **k)
    for i, f in enumerate(c.recess): a, rest = S(rest, f); q = c.p['recess'][i]; flat('tail_far' if len(q) > 3 else 'grille_far', 'gloss' if len(q) > 3 else 'mesh', a, uv=planar(FRONT, MESH))
    s, rest = S(rest, c.screen); d, rest = S(rest, c.dlo)
    for n, q, f, w in (('screen', s, c.screen, .040), ('side', d, c.dlo, .030)):
        b = c.door_glass; g = (lambda V, N: np.maximum(np.maximum(f(V, N)+w, -(np.abs(b(V, N)+.030)-.045)), -1)) if n == 'side' else (lambda V, N: np.maximum(f(V, N)+w, c.sunstrip(V, N))); a, z = S(q, g); flat(n+'_glass', 'glass', a); flat(n+'_border', 'paint', z)
    if c.engine: a, rest = S(rest, c.engine); flat('engine_far', 'glass' if c.p.get('rearglass') else 'slats', a, uv=lambda V: np.stack([V[:, 0], V[:, 1]/.125], 1)/1.)
    a, rest = S(rest, c.lamp); flat('lamp_far', 'gloss', a)
    for n in ('mouth', 'gill', 'vents', 'louv'):
        f = getattr(c, n, None)
        if f is not None and (n != 'mouth' or c.p['wingr'].get('open', True)): a, rest = S(rest, f); flat(n+'_far', 'slats' if n in ('vents', 'louv') else 'soot', a, uv=lambda V: np.stack([V[:, 0], V[:, 1]/.05], 1)/1.)
    a, rest = S(rest, c.lower); a = cut(a, Off(c.tunnel, 0, True), kit.tol); a = cut(a, Off(c.guard, 0, True), kit.tol) if c.guard else a; flat('rear_lower', 'satin', a); a, rest = S(rest, c.chin); flat('chin', 'satin', a); kit.panel('shell', 'paint', rest)
def glass(kit, c, s, d):
    t = kit.tol; low = lambda V: .034-c.U.F.body(*c.U.lwh(V)); rubber = .0045 if kit.level > 1 else -.0010   # without the rubber the print of the pane reaches the edge
    for n, q, f, w in (('screen', s, c.screen, .036), ('side', d, c.dlo, .024)):
        inside = Off(f, w)
        if n == 'side':
            b = c.door_glass; g = lambda V, N: np.maximum(f(V, N)+w, -(b(V, N)-.014))
        else: g = lambda V, N: np.maximum(f(V, N)+w, c.sunstrip(V, N))   # the sun strip is painted on the inside of the upper edge
        if False: kit.panel(n+'_border', 'gloss', cut(q, Off(g, 0, True), t), move=.002); kit.panel(n+'_glass', 'gloss', cut(q, g, t), move=.002); continue   # (dark, closed: nothing inside is worth its triangles from there)
        if kit.level > 1: kit.panel(n+'_seal', 'rubber', cut(q, lambda V, N: -(f(V, N)+rubber), t), .0012, .0012, move=.0005)
        z = cut(q, Off(f, rubber+.0006), t)
        if n == 'side':   # door glass and quarter glass with the pillar cover between them
            pil = cut(z, Off(b, .0), t); kit.panel('pillar', 'gloss', pil, .0012, .0012, move=.0012); z = cut(z, Off(b, -.0022, True), t)
        kit.panel(n+'_border', 'paint', cut(z, Off(g, 0, True), t), .0010, .0010, move=.0022); kit.panel(n+'_glass', 'glass', cut(z, g, t), .0002, .0002, move=.0022)
def liner(kit, U, c, holes):
    """dark inner skin 14 mm behind the panels: closes the view through the gaps"""
    F = U.quads; p = refine(Patch(U, U.base, U.N0, np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])), None, .006, 16, .05, 3)
    for f, m in [(c.arch_f, .024), (c.arch_r, .024), (c.screen, -.010), (c.dlo, -.010), (c.tunnel, 0), (c.lamp, 0)]+([(c.guard, 0)] if c.guard else [])+[(h[1], .012) for h in holes]+[(q, .02) for q in c.recess]+([(c.engine, -.010 if c.p.get('rearglass') else .004)] if c.engine else []): p = cut(p, Off(f, -m, True), .006)
    m_ = .016 if kit.level > 1 else .040; p = thin(p, *((.020, .022, 75, 1.2) if kit.level > 1 else (.022, .035, 70, .9))); V = p.V-p.N*m_; mid = np.concatenate([V[p.T].mean(1)]+[V[p.T[:, [i, (i+1) % 3]]].mean(1) for i in range(3)]); ok = (U.f(mid).reshape(4, -1) < -m_*.35).all(0) & (U.f(V)[p.T] < -m_*.5).all(1); near_ = np.zeros(len(V), bool)
    for y_ in (-WB/2, WB/2): near_ |= (np.hypot(V[:, 1]-y_, V[:, 2]-P['tyre_f'][0]) < P['tyre_f'][0]+.06) & (V[:, 0] > .635)   # clear of the tyres
    ok &= ~near_[p.T].any(1); q_ = np.array([[a_, b_, 4-a_-b_] for a_ in range(5) for b_ in range(5-a_)])/4; Z = np.einsum('kj,tjc->tkc', q_, V[p.T]); [np.logical_and(ok, ~((np.hypot(Z[..., 1]-y_, Z[..., 2]-P['tyre_f'][0]) < P['tyre_f'][0]+.02) & (Z[..., 0] > .635)).any(1), out=ok) for y_ in (-WB/2, WB/2)]; kit.add('liner', 'interior', V, p.N, p.T[ok], soft=True)
def tube_in(kit, name, mat, q, steps, uvs=None, mirror=True):
    """walls of a duct: the outline of an opening carried through a few shifts (offset vector, scale about its middle)"""
    V, N, T, n = [], [], [], 0
    for L, closed in loops(q):
        if kit.level < 2 and len(steps) > 3: steps = [steps[0], steps[1], steps[-1]]
        v = q.V[L]; m = v.mean(0); m = m*[0 if np.abs(v[:, 0]).min() < 1e-6 else 1, 1, 1]; rows = [m+(v-m)*s+np.array(o) for o, s in steps]; G = np.array(rows)
        if closed: G = np.concatenate([G, G[:, :1]], 1)
        g = lib.grid(G, angle=50); c = (g[0]-m); s = (np.cross(g[0][g[2][:, 1]]-g[0][g[2][:, 0]], g[0][g[2][:, 2]]-g[0][g[2][:, 0]])*(g[0][g[2]].mean(1)-G.mean((0, 1)))).sum(1); g = (g[0], -g[1], g[2][:, ::-1]) if np.sum(s) > 0 else g; kit.add(name, mat, *g, mirror=mirror)
import lib
def openings(kit, c, X):
    U, O = c.U, c.O; t = kit.tol; L = kit.level; frame = X['frame']; full = X['full']
    inn = [.020, .018, .016, .012]
    for i, a in enumerate(frame):
        f = c.recess[i]; dep = c.p['recess'][i][1] if L else .004; kind = U.F.p['recess'][i][0]; big = c.p['recess'][i][3] if len(c.p['recess'][i]) > 3 else 'mesh'
        if big == 'light': kit.panel('tail_tray', 'gloss', a, .0004, .0004, move=dep); continue
        w = inn[min(i, 3)]; kit.panel('grille_frame', 'gloss', cut(a, Off(f, w+.003, True), t), .0030 if L else 0, .020, move=dep)
        hole = cut(a, Off(f, w+.001), t)
        if kind == 'tail' and L > 1: ex, eh = c.p['exhaust']; hole = cut(hole, fn(lambda V: .056-np.hypot(np.abs(V[:, 0])-ex, V[:, 2]-eh)), t)   # the pipes pass through the mesh
        hole = thin(hole, kit.thin[0]*2, .0006, 20, .4); hole = Patch(hole.S, hole.V-hole.N*dep, hole.N, hole.T); d = 1 if kind == 'nose' else -1
        kit.add('grille_mesh', 'mesh', hole.V+[0, .012*d, 0], hole.N, hole.T, soft=True, uv=planar(FRONT, MESH)(hole.V))
        if not L: kit.add('grille_back', 'trim', hole.V+[0, .030*d, 0], hole.N, hole.T)
        if L: tube_in(kit, 'grille_duct', 'trim', hole, [((0, .004*d, 0), 1.), ((0, .06*d, 0), .97), ((0, .17*d, 0), .90)]); opening_back(kit, c, hole, d, kind)
    for n, f, m in X['holes']:
        hole = thin(cut(full, Off(f, .0), t), kit.thin[0]*2, .0006, 20, .4)
        if not len(hole.T): print('EMPTY', n); continue
        d, k = dict(mouth=((-.034, .10, 0), 1.), gill=((-.030, -.07, 0), .42), vent=((0, -.07, -.030), 1.), vents=((0, -.05, -.075), 1.), louv=((0, -.02, -.08), .40))[n]; d = np.array(d); shift = d/np.linalg.norm(d)
        slat = n in ('vents', 'louv')
        tube_in(kit, n+'_duct', 'trim', hole, [((0, 0, 0), 1.), (shift*.03*k, .985), (shift*.09*k, .95), (shift*.16*k+np.array([-.02 if n == 'mouth' else 0, 0, 0]), .90)]); ctr = hole.V.mean(0)
        if n == 'mouth' and L > 1: intake(kit, hole, f, c)
        if slat: slats(kit, c, n)
        else: kit.add(n+'_mesh', 'mesh', hole.V+shift*(.055 if n == 'mouth' else .010), hole.N, hole.T, soft=True, uv=planar((0, 2), MESH*.8)(hole.V))
        kit.add(n+'_core', 'radiator' if n in ('mouth', 'vents') else 'interior', ctr+(hole.V-ctr)*.92+shift*.155*k, hole.N, hole.T, soft=True)
def opening_back(kit, c, hole, d, kind):
    """what lies behind a mesh: at the nose a radiator that leans back, held in a frame with side tanks, and round ducts to the brakes in the corners; at the tail a heat shield"""
    m = hole.V.mean(0); lo, hi = hole.V.min(0), hole.V.max(0); mid = lo[0] < .01; q = (hole.V-m*[0, 1, 1])*[.95, 1, .97]+m*[0, 1, 1] if mid else (hole.V-m)*.95+m; lean = .55 if kind == 'nose' else 0.
    V = q+np.stack([0*q[:, 0], (.050+(q[:, 2]-lo[2])*lean)*d, 0*q[:, 0]], 1); kit.add('radiator', 'radiator' if kind == 'nose' else 'heat1' if False else 'radiator', V, hole.N, hole.T, soft=True, uv=np.stack([V[:, 0], V[:, 2]], 1)/.055)
    if kit.level < 2 or kind != 'nose': return
    y = lambda z: float(m[1])+(.046+(z-lo[2])*lean)*d
    for z in (lo[2]+.012, hi[2]-.012): add_bar(kit, 'radiator_frame', 'cast', (0 if mid else lo[0]+.02, y(z), z), (hi[0]-(.03 if mid else .02), y(z), z), .010)
    if mid:
        for x in (hi[0]*.34, hi[0]*.70): add_bar(kit, 'radiator_frame', 'cast', (x, y(lo[2]+.01), lo[2]+.01), (x, y(hi[2]-.01), hi[2]-.01), .006)
    else:
        a = np.linspace(0, 2*np.pi, 25); r = min(hi[2]-lo[2], hi[0]-lo[0])*.30; o = np.array([m[0], y(m[2])-.004*d, m[2]])
        rows = np.array([[o+[rr*np.cos(t), yy*d, rr*np.sin(t)] for t in a] for yy, rr in ((-.004, r*1.08), (-.014, r*1.05), (-.014, r*.97), (.03, r*.90), (.09, r*.88))]); g = lib.grid(rows, angle=30); s = (g[1]*(g[0]-o)*[1, 0, 1]).sum() < 0; kit.add('brake_duct', 'metal', *(g if s else (g[0], -g[1], g[2][:, ::-1])))
        cap = np.array([o+[r*.88*np.cos(t), .09*d, r*.88*np.sin(t)] for t in a[:-1]]); kit.add('brake_duct_end', 'soot', *lib.harden(np.vstack([cap.mean(0), cap]), np.array([[0, i+1, (i+1) % 24+1] for i in range(24)]), 80))
def add_bar(kit, name, mat, a, b, r): kit.add(name, mat, *lib.tube([np.array(a, float), np.array(b, float)], r, 6))
def intake(kit, hole, f, c):
    """side intake: a rounded lip of dark carbon round the mouth and one upright vane that splits the air"""
    for L, closed in loops(hole):
        v, m = hole.V[L], hole.N[L]; q = np.roll(v, -1, 0)-np.roll(v, 1, 0); q[0], q[-1] = (q[0], q[-1]) if closed else (v[1]-v[0], v[-1]-v[-2]); b = np.cross(q, m); b /= np.maximum(np.linalg.norm(b, axis=1, keepdims=True), 1e-9); b = b*np.sign(((v-v.mean(0))*b).sum()); k = len(L)
        if k < 12: continue
        i = np.linspace(0, k, 73)[:-1].astype(int) if k > 72 else np.arange(k); v, m, b = v[i], m[i], b[i]
        for _ in range(4): v, m, b = [(np.roll(z, 1, 0)+2*z+np.roll(z, -1, 0))/4 for z in (v, m, b)]
        m /= np.linalg.norm(m, axis=1, keepdims=True); sec = [(-.0010, -.010), (-.0010, .0015), (.0015, .0048), (.0052, .0062), (.0090, .0050), (.0112, .0010), (.0112, -.030)]; G = np.array([v-b*(a-.0012)+m*z for a, z in sec]); G = np.concatenate([G, G[:, :1]], 1); g = lib.grid(G, angle=60); s = (g[1][:len(g[1])]*np.repeat(m.mean(0)[None], len(g[1]), 0)).sum() > 0; kit.add('intake_lip', 'carbon', *(g if s else (g[0], -g[1], g[2][:, ::-1])), soft=True)
        o = v.mean(0); up = np.array([0, 0, 1.]); n_ = m.mean(0); n_ /= np.linalg.norm(n_); h = np.linspace(.04, .96, 12); z0, z1 = v[:, 2].min(), v[:, 2].max(); rows = []
        for t in h: z = z0+(z1-z0)*t; e = v[np.abs(v[:, 2]-z).argsort()[:6]].mean(0); w = np.array([e[0], (v[np.abs(v[:, 2]-z) < .03][:, 1].min()+v[np.abs(v[:, 2]-z) < .03][:, 1].max())/2, z]); w[0] = np.interp(w[1], [v[:, 1].min(), v[:, 1].max()], [v[v[:, 1].argmin(), 0], v[v[:, 1].argmax(), 0]]); rows.append([w+n_*a+np.array([-.4, .9, 0])*b_ for a, b_ in ((.004, 0), (.001, .006), (-.030, .013), (-.085, .010), (-.110, 0), (-.085, -.004), (-.030, -.003), (.001, -.003))])
        from details import solid
        kit.add('intake_vane', 'carbon', *solid(np.array(rows), True, 50))
def slats(kit, c, n):
    """separate flat blades of constant section across an outlet, their rear edges flush with the skin, and a low lip ahead of it"""
    from details import ats, solid; q = c.p['cut'][n]; fi, fo, ro, ri = [np.array(q[k][:2], float) for k in range(4)]; m = {'vents': 5, 'louv': 5}[n] if kit.level > 1 else 4; top = kit.level > 1
    fl = getattr(c, n)
    def row(a, b, k=7):
        s_ = np.linspace(-.12, 1.12, 63); g = a+(b-a)*s_[:, None]; p, nn = ats(c.O, 'top', g); ins = np.flatnonzero(fl(p, nn) < -.0012)   # a blade ends inside the drawn outline, also in its rounded corners
        if len(ins) > 3: a, b = g[ins[0]], g[ins[-1]]
        u = np.linspace(0, 1, k)[:, None]; g = a+(b-a)*u; p, nn = ats(c.O, 'top', g); C = np.polyfit(u[:, 0], p[:, 2], 2); p[:, 2] = np.polyval(C, u[:, 0]); return p, nn
    for k in range(m):
        u = (k+.92)/m; a, b = fi+(ri-fi)*u, fo+(ro-fo)*u; d = (b-a)/np.linalg.norm(b-a); p, nn = row(a-d*.004, b+d*.004, 7 if top else 3); z = nn.mean(0); z /= np.linalg.norm(z); y = np.array([0, 1., 0]); y -= z*(y@z); y /= np.linalg.norm(y); ch = np.linalg.norm(ri-fi)/m*1.05
        sec = [(-ch, -.026), (-ch*.5, -.0115), (-.004, -.0022), (.0005, -.0026), (0, -.0048), (-ch*.5, -.0150), (-ch, -.0290)]; sec = sec if kit.level > 1 else sec[::2]; kit.add(n+'_blade', 'carbon' if n == 'louv' else 'gloss', *solid(np.array([[x+y*a_+z*b_ for a_, b_ in sec] for x in p]), True, 25))
    if top and n == 'vents':
        d = (fo-fi)/np.linalg.norm(fo-fi); p, nn = row(fi-d*.008+[-.003, 0], fo+d*.008+[-.003, 0], 12); s = np.linspace(-1, 1, 12); hgt = .013*np.sqrt(np.clip(1-np.abs(s)**4, 0, 1))+.0005; kit.add('vent_lip', 'carbon', *solid(np.array([[x-w*.001-[0, .016, 0], x+w*h_*.8-[0, .002, 0], x+w*h_, x+w*h_*.8+[0, .0025, 0], x-w*.001+[0, .003, 0]] for x, w, h_ in zip(p, nn, hgt)]), True, 40))
