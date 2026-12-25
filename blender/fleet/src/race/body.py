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
    e = kit.e; edge = [(c.arch_f, .005, .042), (c.arch_r, .005, .042), (c.lamp, .0015, .010), (c.handle, .002, .02)]+[(f, .0055, q[1]+.003) for f, q in zip(c.recess, p['recess'])]
    for a in ('arch_f', 'arch_r'): rest = cut(rest, Off(getattr(c, a), -.0035*e, True), tol)
    rest = cut(rest, fn(lambda V: np.where(V[:, 2] < .2, p['floor']+.0025-V[:, 2], -1)), tol)   # the flat underside belongs to the floor
    holes = [(n, f, .0030) for n, f in (('mouth', getattr(c, 'mouth', None)), ('gill', getattr(c, 'gill', None))) if f]
    if p['vent'] and p['vent']['depth']: holes += [('vent', c.vent, .0025)]
    if c.louv: holes += [('louv', c.louv, .0030)]
    if c.vents: holes += [('vents', c.vents, .0030)]
    # deep set openings in nose and tail: the edge of the panel is folded in to the depth of a black frame, which carries the opening
    X['frame'] = []; X['holes'] = holes
    if not kit.level: kit.panel('shell', 'paint', rest, special=edge[:2]); return c, X   # far away one closed skin, everything else is in its picture
    for i, f in enumerate(c.recess):
        X['frame'].append(cut(full, Off(f, -.0025*e), tol)); rest = cut(rest, Off(f, -.0055*e, True), tol)
    if kit.level:
        for n, f, m in holes: rest = cut(rest, Off(f, -m*e, True), tol)
    for n, f in (('handle', c.handle), ('lamp', c.lamp))[0 if kit.level else 1:]: rest = cut(rest, Off(f, -.0034*e, True), tol)
    # glass first, then the panels
    s, rest = kit.split(rest, c.screen, .0014, .004); d, rest = kit.split(rest, c.dlo, .0014, .004); X['screen'], X['dlo'] = s, d
    if kit.level:   # the narrow strip between windscreen and bonnet is a black cowl, up to the foot of the pillar
        cowl = fn(lambda V: np.maximum.reduce([-c.valley(V, None), p['win']['pillar']-c.rail(V)[0], yl(V)-1.35, V[:, 2]-1.0, np.where(yl(V) < 1.35, 0*V[:, 0]-1, 1)])); a, rest = kit.split(rest, cowl, .0014, .003); kit.panel('cowl', 'trim', a, .0014, .006)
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
def glass(kit, c, s, d):
    t = kit.tol; low = lambda V: .034-c.U.F.body(*c.U.lwh(V)); rubber = .0045
    for n, q, f, w in (('screen', s, c.screen, .036), ('side', d, c.dlo, .024)):
        inside = Off(f, w)
        if n == 'side':
            b = c.door_glass; g = lambda V, N: np.maximum(f(V, N)+w, -(b(V, N)-.014))
        else: g = lambda V, N: np.maximum(f(V, N)+w, c.sunstrip(V, N))   # the sun strip is painted on the inside of the upper edge
        if False: kit.panel(n+'_border', 'gloss', cut(q, Off(g, 0, True), t), move=.002); kit.panel(n+'_glass', 'gloss', cut(q, g, t), move=.002); continue   # (dark, closed: nothing inside is worth its triangles from there)
        kit.panel(n+'_seal', 'rubber', cut(q, lambda V, N: -(f(V, N)+rubber), t), .0012, .0012, move=.0005)
        z = cut(q, Off(f, rubber+.0006), t)
        if n == 'side':   # door glass and quarter glass with the pillar cover between them
            pil = cut(z, Off(b, .0), t); kit.panel('pillar', 'gloss', pil, .0012, .0012, move=.0012); z = cut(z, Off(b, -.0022, True), t)
        kit.panel(n+'_border', 'paint', cut(z, Off(g, 0, True), t), .0010, .0010, move=.0022); kit.panel(n+'_glass', 'glass', cut(z, g, t), .0002, .0002, move=.0022)
def liner(kit, U, c, holes):
    """dark inner skin 14 mm behind the panels: closes the view through the gaps"""
    F = U.quads; p = refine(Patch(U, U.base, U.N0, np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])), None, .006, 16, .05, 3)
    for f, m in [(c.arch_f, .004), (c.arch_r, .004), (c.screen, -.010), (c.dlo, -.010), (c.tunnel, 0), (c.lamp, 0)]+([(c.guard, 0)] if c.guard else [])+[(h[1], .012) for h in holes]+[(q, .02) for q in c.recess]+([(c.engine, -.010 if c.p.get('rearglass') else .004)] if c.engine else []): p = cut(p, Off(f, -m, True), .006)
    m_ = .016 if kit.level > 1 else .040; p = thin(p, *((.0125, .010, 55, .75) if kit.level > 1 else (.016, .025, 60, .8))); V = p.V-p.N*m_; mid = np.concatenate([V[p.T].mean(1)]+[V[p.T[:, [i, (i+1) % 3]]].mean(1) for i in range(3)]); ok = (U.f(mid).reshape(4, -1) < -m_*.35).all(0) & (U.f(V)[p.T] < -m_*.5).all(1); kit.add('liner', 'interior', V, p.N, p.T[ok], soft=True)
def tube_in(kit, name, mat, q, steps, uvs=None, mirror=True):
    """walls of a duct: the outline of an opening carried through a few shifts (offset vector, scale about its middle)"""
    V, N, T, n = [], [], [], 0
    for L, closed in loops(q):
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
        if L: tube_in(kit, 'grille_duct', 'trim', hole, [((0, .004*d, 0), 1.), ((0, .06*d, 0), .97), ((0, .17*d, 0), .90)]); kit.add('radiator', 'radiator', (hole.V-hole.V.mean(0)*[0, 1, 1])*.92+hole.V.mean(0)*[0, 1, 1]+[0, .165*d, 0], hole.N, hole.T, soft=True)
    for n, f, m in X['holes']:
        hole = thin(cut(full, Off(f, .0), t), kit.thin[0]*2, .0006, 20, .4)
        if not len(hole.T): print('EMPTY', n); continue
        d, k = dict(mouth=((-.034, .10, 0), 1.), gill=((-.030, -.07, 0), .42), vent=((0, -.07, -.030), 1.), vents=((0, -.05, -.075), 1.), louv=((0, -.02, -.08), .40))[n]; d = np.array(d); shift = d/np.linalg.norm(d)
        slat = n in ('vents', 'louv')
        tube_in(kit, n+'_duct', 'trim', hole, [((0, 0, 0), 1.), (shift*.03*k, .985), (shift*.09*k, .95), (shift*.16*k+np.array([-.02 if n == 'mouth' else 0, 0, 0]), .90)]); ctr = hole.V.mean(0)
        if slat: slats(kit, c, n)
        else: kit.add(n+'_mesh', 'mesh', hole.V+shift*(.055 if n == 'mouth' else .010), hole.N, hole.T, soft=True, uv=planar((0, 2), MESH*.8)(hole.V))
        kit.add(n+'_core', 'radiator' if n in ('mouth', 'vents') else 'interior', ctr+(hole.V-ctr)*.92+shift*.155*k, hole.N, hole.T, soft=True)
def slats(kit, c, n):
    """separate flat blades of constant section across an outlet, their rear edges flush with the skin, and a low lip ahead of it"""
    from details import ats, solid; q = c.p['cut'][n]; fi, fo, ro, ri = [np.array(q[k][:2], float) for k in range(4)]; m = {'vents': 5, 'louv': 5}[n] if kit.level > 1 else 4; top = kit.level > 1
    def row(a, b, k=7): u = np.linspace(0, 1, k)[:, None]; g = a+(b-a)*u; p, nn = ats(c.O, 'top', g); C = np.polyfit(u[:, 0], p[:, 2], 2); p[:, 2] = np.polyval(C, u[:, 0]); return p, nn
    for k in range(m):
        u = (k+.98)/m; a, b = fi+(ri-fi)*u, fo+(ro-fo)*u; d = (b-a)/np.linalg.norm(b-a); p, nn = row(a-d*.004, b+d*.004, 7 if top else 3); z = nn.mean(0); z /= np.linalg.norm(z); y = np.array([0, 1., 0]); y -= z*(y@z); y /= np.linalg.norm(y); ch = np.linalg.norm(ri-fi)/m*1.05
        sec = [(-ch, -.026), (-ch*.5, -.0115), (-.004, -.0022), (.0005, -.0026), (0, -.0048), (-ch*.5, -.0150), (-ch, -.0290)]; kit.add(n+'_blade', 'carbon' if n == 'louv' else 'gloss', *solid(np.array([[x+y*a_+z*b_ for a_, b_ in sec] for x in p]), True, 25))
    if top and n == 'vents':
        d = (fo-fi)/np.linalg.norm(fo-fi); p, nn = row(fi-d*.008+[-.003, 0], fo+d*.008+[-.003, 0], 12); s = np.linspace(-1, 1, 12); hgt = .013*np.sqrt(np.clip(1-np.abs(s)**4, 0, 1))+.0005; kit.add('vent_lip', 'carbon', *solid(np.array([[x-w*.001-[0, .016, 0], x+w*h_*.8-[0, .002, 0], x+w*h_, x+w*h_*.8+[0, .0025, 0], x-w*.001+[0, .003, 0]] for x, w, h_ in zip(p, nn, hgt)]), True, 40))
