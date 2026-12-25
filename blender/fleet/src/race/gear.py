"""Round 3 parts in and on the skin: lamps, tail lamps, splitter, floor edge, diffuser, dive planes, wing, small fittings."""
import numpy as np, math, lib, skin, form
from params import *
from trim import *
from panels import *
from body import planar, tube_in, MESH, FRONT, SIDE, TOP
from details import Y, ats, at, solid, fix, sq, sweep, bolt, plan
def along(q, n): q = np.asarray(q, float); s = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; u = np.linspace(0, s[-1], n); return np.stack([skin.spline(s, q[:, k], u) if len(q) > 2 else np.interp(u, s, q[:, k]) for k in (0, 1)], 1)
def rod(kit, name, mat, S, view, pts, inset, r, n, k=8, ry=1., group='body', mirror=True, d=None):
    p, m = ats(S, view, along(pts, n)); d = np.array(d if d is not None else dict(front=(0, 1, 0), rear=(0, -1, 0))[view], float); kit.add(name, mat, *lib.tube(p+d*inset, r, k, ry=ry), group, mirror); return p+d*inset
def lamps(kit, c, X):
    """housing with stepped bezel, projector modules with shroud, reflector and lens dome, a light guide in its own channel, clear cover with printed black edge"""
    U, O, L, t = c.U, c.O, kit.level, kit.tol; LP = LAMPS[SPEC['lamp']]; hole = cut(X['outer'], Off(c.lamp, .0005), t); d = np.array([-.12, 1, -.12]); q = cut(X['outer'], Off(c.lamp, .0020*kit.e), t)
    if L > 1: kit.panel('lamp_edge', 'gloss', cut(q, Off(c.lamp, .0085, True), t), .0012, .004); kit.panel('lamp_cover', 'glass', cut(q, Off(c.lamp, .0085), t), .0002, .0002)
    else: kit.panel('lamp_cover', 'glass', q, .0012, .003)
    m0 = hole.V.mean(0); tube_in(kit, 'lamp_wall', 'gloss', hole, [((0, 0, 0), 1.), (d*.016, .985), (d*.0165, .925), (d*.040, .905), (d*.0405, .86), (d*.075, .82)] if L > 1 else [((0, 0, 0), 1.), (d*.060, .86)]); kit.add('lamp_floor', 'trim', m0+(hole.V-m0)*.86+d*.070, hole.N, hole.T, soft=True); n = 28 if L > 1 else 10; e = np.array([0, 1., 0])
    rod(kit, 'light_guide', 'lamp', O, 'front', LP['guide'], .013, .0038, n, 8 if L > 1 else 4, 1.2, d=d)
    if L > 1:
        rod(kit, 'guide_bed', 'chrome', O, 'front', LP['guide'], .0200, .0080, n, 6, 1.2, d=d)
        if LP.get('brow'): rod(kit, 'light_brow', 'lamp_dim', O, 'front', LP['brow'], .012, .0028, 18, 6, 1., d=d); rod(kit, 'brow_bed', 'chrome', O, 'front', LP['brow'], .0165, .0052, 18, 6, 1., d=d)
    for k, (a, b, r) in enumerate(LP['units']):
        p, n_ = at(O, 'front', a, b); w = np.array([.10, -1, .03]); M = lib.frame(w); M = np.stack([M[:, 2], M[:, 0], M[:, 1]], 1); o = p+d*(.040 if k < 2 else .034); m = 22 if L > 1 else 9; put = lambda g: lib.move(g, M, o)
        kit.add('unit_frame', 'gloss', *put(lib.turned([(-.045, r*1.16), (.004, r*1.16), (.0065, r*1.12), (.0065, r*1.05), (.002, r*.98), (-.010, r*.93)], m)))
        if L > 1:
            kit.add('unit_ring', 'metal', *put(lib.turned([(.0068, r*1.12), (.0080, r*1.09), (.0068, r*1.05)], m))); kit.add('unit_cone', 'chrome', *put(lib.turned([(-.010, r*.93), (-.020, r*.70), (-.034, r*.34), (-.036, 0)], m)))
            s = np.linspace(0, 1, 6); kit.add('unit_lens', 'glass', *put(lib.turned(np.stack([-.012+.021*np.sqrt(1-(s[::-1]*.96)**2), r*.90*s[::-1]], 1), m))); kit.add('unit_core', 'lamp', *put(lib.turned([(-.026, r*.62), (-.0235, r*.50), (-.0220, 0)], 14)))
            for z in (-1.36, 1.36):   # cooling ribs of the module carrier
                for x in (-.6, 0, .6): kit.add('unit_fin', 'gloss', *put(lib.move(lib.box((.034, .0022, r*.34), 0), None, (-.022, x*r, z*r))))
        else: kit.add('unit_core', 'chrome', *put(lib.turned([(-.010, r*.93), (.004, r*.5), (.005, 0)], m)))
        if L > 1 and k < len(LP['units'])-1: a2, b2, r2 = LP['units'][k+1]; q2, _ = at(O, 'front', a2, b2); kit.add('unit_bridge', 'trim', *lib.tube([o+[0, .012, 0], q2+d*.045+[0, .012, 0]], .010, 6))
def tail(kit, c, X):
    """black panel behind clear lens: on each side a hook-shaped light guide in a channel round a row of separate cells, turn signal below"""
    O, L = c.O, kit.level; k = [i for i, q in enumerate(c.p['recess']) if len(q) > 3 and q[3] == 'light']
    if not k: return
    f = c.recess[k[0]]; h0, h1, we = c.p['tailbar']; lens = cut(X['outer'], Off(f, .0010), kit.tol); kit.panel('tail_lens', 'glass', lens, .0012, .004); hm = (h0+h1)/2; wi = we-.36
    hook = curve([(wi, h1, 0), (we, h1, .022), (we-.028, h0, .020), (we-.21, h0, 0)], False); p = rod(kit, 'tail_guide', 'tail', O, 'rear', hook[::1 if L > 1 else 3], .014, .0050, 38 if L > 1 else 14, 7 if L > 1 else 4)
    if L > 1:
        rod(kit, 'tail_bed', 'gloss', O, 'rear', hook, .0215, .0100, 30, 6); m = 9
        for i in range(m):
            w = wi+.055+(we-.040-wi-.055)*(i+.5)/m; q, n = at(O, 'rear', w, hm); M = lib.frame((n[0], n[1], 0)); a = (we-.040-wi-.055)/m*.74; turn_ = i < 3
            kit.add('tail_cell', 'amber' if turn_ else 'tail_dim', *lib.move(lib.box((a, .016, .006), 0), M, q-[0, .020, 0])); kit.add('tail_cell_frame', 'gloss', *lib.move(lib.box((a*1.18, .023, .010), 0), M, q-[0, .0265, 0]))
        rod(kit, 'tail_line', 'tail_dim', O, 'rear', [(.0, h1), (wi-.020, h1)], .016, .0018, 14, 6)
        x = np.array([-.5, -.335, -.165, 0, .165, .335, .5])*.40
        for ch, a in zip('TORVANI', x): p, m_ = at(O, 'rear', -a, hm-.006); dep = c.p['recess'][k[0]][1]; kit.add('letter', 'metal', *lib.move(lib.text(ch, .034, .0008, 3, font=True), lib.frame(m_), p-m_*(dep-.0012)), 'body', False)
    else: rod(kit, 'tail_line', 'tail_dim', O, 'rear', [(.0, h1), (wi-.02, h1)], .016, .0035, 5, 4)
def aero(kit, c, X):
    U, L = c.O, kit.level; near = L > 1; add = lambda n, m, g, mirror=True: kit.add(n, m, *g, 'body', mirror)
    # ---- splitter: a 17 mm blade carried on under the car, following the bumper right round to the wheel arch, with a wear strip and an end fence
    n = 52 if near else 16; p, m = plan(U, .150, 0, 71, n); s = np.linspace(0, 1, n); e = .058+.022*form.step(.35, .8, s)-.052*form.step(.90, 1, s); base = p*[1, 1, 0]
    sec = [(-.16, .1215), (0, .1215), (.70, .1205), (.93, .1185), (.985, .1155), (1, .1115), (.985, .1075), (.94, .1050), (-.16, .1045)] if near else [(-.12, .1215), (1, .117), (.97, .1055), (-.12, .1045)]
    G = np.array([[base[i]+m[i]*(e[i]*a if a > 0 else a)+[0, 0, z] for a, z in sec] for i in range(n)]); G[0, :, 0] = 0; add('splitter', 'carbon', fix(lib.grid(G, False, True, 30), G.mean((0, 1)))); g = lib.harden(np.vstack([G[-1].mean(0), G[-1]]), np.array([[0, i+1, (i+1) % len(sec)+1] for i in range(len(sec))]), 30); add('splitter_end', 'carbon', g)
    q = [plan(U, h_, 0, 71, n)[0] for h_ in (.150, .134)]; z_ = [(q[0][i], m[i]) for i in range(n)]; G = np.array([[q[0][i]*[1, 1, 0]-m[i]*.016+[0, 0, .1500], q[0][i]*[1, 1, 0]-m[i]*.0025+[0, 0, .1500], q[0][i]*[1, 1, 0]-m[i]*.0012+[0, 0, .1485], q[1][i]*[1, 1, 0]-m[i]*.0030+[0, 0, .1340], q[1][i]*[1, 1, 0]-m[i]*.0100+[0, 0, .1185]] for i in range(n)]); G[0, :, 0] = 0; g = lib.grid(G, False, False, 30); g = g if (g[1]*np.array([0, -1, 0])).sum(1).mean() > 0 else (g[0], -g[1], g[2][:, ::-1]); add('chin', 'carbon', g)
    top = lambda i, a: base[i]+m[i]*e[i]*a+[0, 0, .1205]
    if near:
        W = np.array([[base[i]+m[i]*e[i]*a+[0, 0, z] for a, z in ((.42, .1052), (.45, .1012), (.86, .1012), (.90, .1052))] for i in range(n-3)]); W[0, :, 0] = 0; add('splitter_skid', 'cast', solid(W, True, 30))
        i0 = n-19; k = np.arange(i0, n-3); h = .012+.070*form.step(0, .55, np.linspace(0, 1, len(k)))*(1-.45*form.step(.80, 1, np.linspace(0, 1, len(k)))); F = np.array([[top(i, .90)+m[i]*x+[0, 0, z*hh-.006*(z == 0)] for x, z in ((-.0025, 0), (.0025, 0), (.0025, .94), (.001, 1), (-.001, 1), (-.0025, .94))] for i, hh in zip(k, h)]); add('splitter_fence', 'carbon', solid(F, True, 35))
        for w, hb in ((.455, .235), (.740, .195)):   # threaded stays between two forked brackets
            i = np.argmin(np.abs(p[:, 0]-w)); b, nb = at(U, 'front', w, hb); a = top(i, .62); d = b-a; d /= np.linalg.norm(d); M = lib.frame((0, 0, 1), m[i]); add('stay', 'metal', lib.tube([a+[0, 0, .020], b+nb*.012-[0, 0, .006]], .0040, 10)); add('stay_nut', 'cast', lib.tube([a+[0, 0, .020]+d*.012, a+[0, 0, .020]+d*.034], .0062, 6))
            for x in (-.0075, .0075): add('stay_fork', 'cast', lib.move(lib.box((.0035, .024, .026), .0015, 1), M, a+M[:, 0]*x+[0, 0, .012])); add('stay_fork', 'cast', lib.move(lib.box((.0035, .020, .022), .0015, 1), lib.frame(nb), b+nb*.009+lib.frame(nb)[:, 0]*x))
            add('stay_plate', 'cast', lib.move(lib.box((.030, .046, .003), .001, 1), M, a+[0, 0, .001])); add('stay_plate', 'cast', lib.move(lib.box((.030, .030, .003), .001, 1), lib.frame(nb), b+nb*.0005))
            for sy in (-.017, .017): bolt(kit, a+M[:, 1]*sy+[0, 0, .003], np.array([0, 0, 1.]), .0048)
    # ---- floor edge: thin blade out from under the shelf between the wheels, with a turned-up rear end
    n = 34 if near else 10; l = np.linspace(.440, WB-.435, n); q = np.stack([U.F.sw(l), l-WB/2, 0*l], 1); shelf(kit, U, l); u = np.linspace(0, 1, n); e = .036*form.step(0, .05, u)*(1-.5*form.step(.97, 1, u))+.003; z0 = .022*form.step(.86, 1, u); sec = [(-.10, .1130), (0, .1130), (.60, .1125), (.94, .1110), (1, .1085), (.97, .1050), (.85, .1030), (-.10, .1030)] if near else [(-.10, .113), (1, .110), (.9, .103), (-.10, .103)]
    G = np.array([[(q[i, 0]+(e[i]*a if a > 0 else a), q[i, 1], z+z0[i]) for a, z in sec] for i in range(n)]); add('skirt', 'carbon', solid(G, True, 30))
    if near:
        for i0 in (n-9,): k = np.arange(i0, n-1); hh = .085*np.sqrt(np.clip(np.linspace(.12, 1, len(k)), 0, 1)); F = np.array([[(G[i, 4, 0]-.006+x, G[i, 4, 1], .108+z0[i]+z*h) for x, z in ((-.002, 0), (.002, 0), (.002, .95), (0, 1), (-.002, .95))] for i, h in zip(k, hh)]); add('skirt_fence', 'carbon', solid(F, True, 35))
    # ---- diffuser: floor that sweeps up from the rear axle, goes out beyond the bumper, seven shaped fins of different length, side plates
    ht, wt = c.p['cut']['tunnel'][2][1]-.012, .655; l0 = WB+.10; back = lambda w: at(c.O, 'rear', abs(w), ht+.03)[0][1]; ext = lambda w: .115-.075*(abs(w)/wt)**2.2; ws = np.linspace(0, wt, 14 if near else 5); yb = np.array([back(w)+ext(w) for w in ws]); nt = 16 if near else 6; T_ = np.linspace(0, 1, nt); hw = lambda w: ht-.030*(abs(w)/wt)**2; zf = lambda w, t: .112+(hw(w)-.112)*(.10*t+.90*t**1.55)
    low = np.array([[(w, Y(l0)+(yb[i]-Y(l0))*t, zf(w, t)) for t in T_] for i, w in enumerate(ws)]); add('diffuser', 'carbon', (lambda g: g if g[1][:, 2].mean() < 0 else (g[0], -g[1], g[2][:, ::-1]))(lib.grid(low)))
    G = np.array([[(w, y+a, hw(w)+b) for a, b in ((-.16, .006), (-.05, .0075), (-.014, .0110), (-.004, .0165), (.0005, .0165), (.0010, .0080), (-.004, .0005), (-.030, -.0030))] for w, y in zip(ws, yb)]); G[..., 1] = np.where(np.arange(8) == 0, np.maximum(G[..., 1], 0), G[..., 1]); add('diffuser_lip', 'carbon', solid(G, True, 25, False))
    for j, (w, l1, dz) in enumerate(((.105, 1.0, .0), (.235, .93, .014), (.385, 1.0, .0), (.525, .92, .016), (wt, 1.02, .0)) if near else ((.235, 1., 0), (wt, 1., 0))):
        nn = 14 if near else 4; t = np.linspace(.18, 1, nn); y1 = (back(w)+ext(w))*1.; G = []; th = .0032 if w < wt else .0042
        for s_ in t:
            tt = s_*l1; y = Y(l0)+(y1-Y(l0))*tt; z1 = zf(w, min(tt, 1))+.002-(.004 if tt > .97 else 0); v = np.clip((s_-.62)/.38, 0, 1); z0_ = .100+dz+(z1-.100-dz)*(.62 if w < wt else .30)*v**2.4; z0_ = min(z0_, z1-.004); x = w*(1-.10*(1-s_)); G.append([(x-th, y, z1), (x-th, y, z0_+.006), (x-th*.5, y, z0_), (x+th*.5, y, z0_), (x+th, y, z0_+.006), (x+th, y, z1)])
        add('diffuser_fin', 'carbon', solid(np.array(G), True, 40))
    if near:
        for w in (.20, .50):   # stays from the bumper to the end of the diffuser
            b, nb = at(c.O, 'rear', w, ht+.085); a = np.array([w, back(w)+ext(w)-.030, hw(w)+.010]); add('stay', 'metal', lib.tube([a+[0, 0, .008], b+nb*.004], .0038, 8)); add('stay_plate', 'cast', lib.move(lib.box((.024, .034, .003), .001, 1), None, a)); add('stay_plate', 'cast', lib.move(lib.box((.024, .024, .003), .001, 1), lib.frame(nb), b))
        p, nb = at(c.O, 'rear', 0, ht+.062); kit.add('rain_light', 'gloss', *lib.move(lib.box((.100, .020, .044), .005, 2), None, p+[0, -.002, 0]), 'body', False); [kit.add('rain_led', 'tail_dim', *lib.move(lib.box((.009, .004, .009), 0), None, p+[x, .0085, y]), 'body', False) for x in np.linspace(-.036, .036, 7) for y in (-.0115, 0, .0115)]
        for w, view, h, s_ in ((.300, 'front', .195, -1), (.50, 'rear', ht+.07, 1)):   # towing eyes
            p, nb = at(c.O, view, w, h); a = np.linspace(0, 2*np.pi, 21)[:-1]; f_ = np.array([0, s_, 0]); kit.add('tow_eye', 'red', *lib.tube(np.stack([p+f_*(.028+.027*math.cos(b))+np.array([.0, 0, .027*math.sin(b)]) for b in a]), .0062, 8, True), 'body', False); kit.add('tow_foot', 'gloss', *lib.move(lib.box((.034, .034, .010), .003, 1), lib.frame(nb), p+nb*.002), 'body', False)
    canards(kit, c, U); wing(kit, c)
def shelf(kit, U, l):
    """the flat floor stands out from under the drawn-in flank: a separate plate with a rounded edge"""
    w = U.F.sw(l); sec = [(-.24, .186), (-.10, .1655), (-.030, .1585), (-.009, .1560), (-.0025, .1520), (0, .1450), (0, .1200), (-.004, .1130), (-.24, .1125)] if kit.level > 1 else [(-.24, .186), (-.02, .157), (0, .145), (0, .113), (-.24, .1125)]
    kit.add('shelf', 'carbon', *solid(np.array([[(a+x, y-WB/2, z) for x, z in sec] for a, y in zip(w, l)]), True, 30))
def canards(kit, c, U):
    """dive planes screwed with a flange to the solid outer skin of the bumper"""
    L = kit.level; near = L > 1; n = 18 if near else 6
    for h, a0, a1, e, rise in ((.268, 50.5, 66, .070, .060), (.372, 53, 67, .054, .052)):
        a = np.linspace(a0, a1, n); s = np.linspace(0, 1, n); up = rise*s**1.7; q = [plan(U, h+z, b, b, 1) for z, b in zip(up, a)]; p = np.array([x[0][0] for x in q], float); m = np.array([x[1][0] for x in q], float); ex = e*(form.step(-.10, .42, s)**.8)*(1-.55*form.step(.80, 1., s)); th = .0017
        G = np.array([[p[i]-m[i]*.004+[0, 0, th], p[i]+m[i]*ex[i]*.93+[0, 0, th], p[i]+m[i]*(ex[i]*.98)+[0, 0, .0070], p[i]+m[i]*(ex[i]+.0005)+[0, 0, .0070], p[i]+m[i]*(ex[i]*.97+.0008)+[0, 0, -th], p[i]-m[i]*.004+[0, 0, -th]] for i in range(n)]); kit.add('canard', 'carbon', *solid(G, True, 35))
        if near:
            fl = [plan(U, h+z-.017, b, b, 1) for z, b in zip(up, a)]; pf = np.array([x[0][0] for x in fl], float); mf = np.array([x[1][0] for x in fl], float); F = np.array([[p[i]+m[i]*.0002-[0, 0, .0005], p[i]+m[i]*.0030-[0, 0, .0005], pf[i]+mf[i]*.0026, pf[i]-mf[i]*.0010] for i in range(1, n-1)]); kit.add('canard_flange', 'carbon', *solid(F, True, 35))
            for i in np.linspace(2, n-3, 4).astype(int): bolt(kit, (p[i]+pf[i])/2+mf[i]*.0022, mf[i], .0042)
def wing(kit, c):
    """main plane with twist, slotted flap, end plates, two swan necks from above"""
    if not P['dress']: return
    U, L = c.U, kit.level; near = L > 1; g_ = 'body'; add = lambda nm, mat, g, mirror=True: kit.add(nm, mat, *g, g_, mirror); l0, h0, chord, half = c.p['wing']; ns = 11 if near else 4
    def foil(q, chord, a, at_, camber, thick, n):
        x = .5-.5*np.cos(np.linspace(0, math.pi, n)); th = thick*5*(.2969*np.sqrt(x)-.126*x-.3516*x**2+.2843*x**3-.1036*x**4); cam = -camber*4*x*(1-x); up = np.stack([x, cam+th], 1); lo = np.stack([x, cam-th], 1)[::-1]; C = np.vstack([up, lo[1:-1]])-[.25, 0]; ca, sa = math.cos(a), math.sin(a); R = np.stack([C[:, 0]*ca-C[:, 1]*sa, C[:, 0]*sa+C[:, 1]*ca], 1)*chord; return np.stack([np.full(len(R), q), at_[0]+R[:, 0], at_[1]+R[:, 1]], 1)
    s = np.linspace(0, half, ns); tw = lambda q: math.radians(7.5-3.5*(q/half)**2); n = 14 if near else 5
    G = np.array([foil(q, chord*.80, tw(q), (Y(l0)+chord*.20, h0), .055, .105, n) for q in s]); add('wing', 'carbon', fix(lib.grid(G, False, True, 35), G.mean((0, 1))))
    F = np.array([foil(q, chord*.30, tw(q)+math.radians(19), (Y(l0)+chord*.845, h0+.030+chord*.8*(math.sin(tw(q))-math.sin(tw(0)))*.5), .045, .10, 9 if near else 4) for q in s]); add('wing_flap', 'carbon', fix(lib.grid(F, False, True, 35), F.mean((0, 1))))
    ep = [(-.045, -.135, .030), (.285, -.150, .050), (.375, -.060, .025), (.385, .080, .020), (.120, .076, .10), (-.045, .010, .05)]; ep = curve(ep, n=14) if near else np.array([e_[:2] for e_ in ep]); ep = ep[::2] if near else ep; m_ = ep.mean(0); E = [np.stack([np.full(len(ep), half+a), Y(l0)+m_[0]+(ep[:, 0]-m_[0])*k, h0+m_[1]+(ep[:, 1]-m_[1])*k], 1) for a, k in ((-.0035, .985), (-.0025, 1.), (.0025, 1.), (.0035, .985))]; add('wing_plate', 'paint', solid(np.array(E), True, 40))
    if near:
        for y_, z_ in ((.03, -.03), (.22, .005), (.27, .038)): bolt(kit, np.array([half+.0035, Y(l0)+y_, h0+z_]), np.array([1., 0, 0]), .006)
        for i in range(5): z_ = h0-.055-.016*i; add('plate_louvre', 'gloss', lib.move(lib.box((.0030, .085-.006*i, .0040), .001, 1), None, (half+.0040, Y(l0)+.215+.012*i, z_)))
    wn = .29; b, _ = at(U, 'top', l0-.42, wn); q = np.array([(Y(l0-.42), b[2]-.02), (Y(l0-.355), b[2]+.080), (Y(l0-.21), h0+.030), (Y(l0-.03), h0+.070), (Y(l0+.115), h0+.026)]); u = np.linspace(0, 1, 24 if near else 9); d = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; r = np.stack([skin.spline(d, q[:, k], u*d[-1]) for k in (0, 1)], 1); tn = np.gradient(r, axis=0); tn /= np.linalg.norm(tn, axis=1, keepdims=True); hw = np.interp(u, [0, .25, .6, 1], [.070, .034, .024, .030]); G = np.array([[(wn+a*.0050, r[i, 0]-tn[i, 1]*b_*hw[i], r[i, 1]+tn[i, 0]*b_*hw[i]) for a, b_ in ((-1, .9), (-.4, 1), (.4, 1), (1, .9), (1, -.9), (.4, -1), (-.4, -1), (-1, -.9))] for i in range(len(u))]); add('wing_neck', 'gloss', solid(G, True, 40))
    if near:
        for k in (2, 4, -2, -4): bolt(kit, np.array([wn+.0052, r[k, 0], r[k, 1]]), np.array([1., 0, 0]), .0065)
        a_ = at(U, 'top', l0-.33, wn)[0]; b_ = at(U, 'top', l0-.51, wn)[0]; f = (a_-b_)/np.linalg.norm(a_-b_); up = np.cross([1, 0, 0], f); up *= np.sign(up[2]); M = np.stack([[1, 0, 0], f, up], 1); add('wing_foot', 'gloss', lib.move(lib.box((.060, .21, .008), .003, 2), M, at(U, 'top', l0-.42, wn)[0]+up*.002)); [bolt(kit, at(U, 'top', l0-.42, wn)[0]+up*.006+f*y_+np.array([x_, 0, 0]), up, .0055) for x_ in (-.020, .020) for y_ in (-.085, 0, .085)]
def fittings(kit, c, X):
    U, O, L = c.U, c.O, kit.level; t = kit.tol; full = X['outer']
    kit.pocket('handle_floor', 'gloss', X['full'], Off(c.handle, -.002*kit.e), .010 if L else 0); h = c.p['cut']['handle']; q = cut(full, Off(c.handle, .0030), t); q = cut(q, Cut('side', [(1.2, .2, 0), (1.2, 1, 0), (h[1][0]-.032, 1, 0), (h[1][0]-.038, .2, 0)], None), t); kit.panel('handle', 'paint', q, .0015, .008, move=.0012)
    if L < 2: return
    p, m = at(O, 'front', 0, c.p['badge']); M = lib.frame(m); n = 28; a = np.linspace(0, 2*np.pi, n, endpoint=False); shield = np.stack([.019*np.cos(a)*(1-.22*np.clip(-np.sin(a), 0, 1)), .025*np.sin(a)], 1); put = lambda nm, mat, g, z: kit.add(nm, mat, *lib.move(g, M, p+m*z), 'body', False)
    put('badge', 'metal', lib.prism(shield, .005, .0013), .0030); put('badge_field', 'red', lib.prism(shield*.82, .002, .0004), .0034); v = np.array([(-.0105, .011), (-.0042, .011), (0, -.004), (.0042, .011), (.0105, .011), (.0024, -.016), (-.0024, -.016)]); put('badge_mark', 'metal', lib.prism(v, .002, .0002), .0040)
    for l, w in c.p['pins']:   # flush bonnet latch: oval body, sprung lever, release button
        p, m = at(O, 'top', l, w); M = lib.frame(m, (0, 1, 0)); a = np.linspace(0, 2*np.pi, 17)[:-1]; ov = lambda x, y, e=2.6: np.stack([x*np.sign(np.cos(a))*np.abs(np.cos(a))**(2/e), y*np.sign(np.sin(a))*np.abs(np.sin(a))**(2/e)], 1); kit.add('latch', 'gloss', *lib.move(lib.prism(ov(.0125, .036), .004, .0012), M, p+m*.0016)); kit.add('latch', 'cast', *lib.move(lib.prism(ov(.0085, .0205), .002, .0006), M, p+m*.0022+M[:, 1]*.007)); kit.add('latch', 'red', *lib.move(lib.prism(ov(.0060, .0060, 2), .002, .0005), M, p+m*.0022-M[:, 1]*.0225))
    p, m = at(U, 'side', 2.06 if c.U.F.wf is not None else 1.99, .30); kit.add('jack_point', 'metal', *lib.move(lib.turned([(-.002, .021), (.004, .021), (.005, .018), (.001, .014), (-.012, .013), (-.012, 0)], 22, 'z'), lib.frame(m), p))
    for w in (.10, -.16):   # aerials on the roof
        lr = c.p['cab']['head']+.55; p, m = at(U, 'top', lr, abs(w)); s = np.linspace(0, 1, 9); G = np.array([[(w+x*.009*(1-z*.6), Y(lr)+(y-.5)*.085*(1-.45*z)+.035*z, p[2]-.004+z*.060) for x, y in ((0, 0), (.8, .18), (1, .45), (.7, .8), (0, 1), (-.7, .8), (-1, .45), (-.8, .18))] for z in (0, .3, .6, .85, .97)]); kit.add('aerial', 'gloss', *solid(G, True, 60), 'body', False)
    p, m = at(O, 'top', c.p['cut']['louv'][3][0]+.17 if c.louv else .4, .70); 
def far(kit, c, X):
    """far away: closed skin with a picture; only what makes the outline stands free"""
    n = 9; p, m = plan(c.O, .150, 0, 71, n); s = np.linspace(0, 1, n); e = .058+.022*form.step(.35, .8, s)-.052*form.step(.90, 1, s); G = np.array([[p[i]*[1, 1, 0]+m[i]*(e[i]*a if a > 0 else a)+[0, 0, z] for a, z in ((-.12, .1215), (1, .115), (-.12, .104))] for i in range(n)]); G[0, :, 0] = 0; kit.add('splitter', 'carbon', *fix(lib.grid(G, False, True, 30), G.mean((0, 1))))
    kit.add('diffuser', 'carbon', *solid(np.array([[(w, Y(WB+.25), .115), (w, Y(WB+.90), .30), (w, Y(WB+.90), .315), (w, Y(WB+.25), .40)] for w in (0, .655)]), True, 30))
    for w in (.235, .52): kit.add('diffuser_fin', 'carbon', *solid(np.array([[(w-.004, y, a), (w-.004, y, b), (w+.004, y, b), (w+.004, y, a)] for y, a, b in ((Y(WB+.45), .16, .10), (Y(WB+.75), .24, .11), (Y(WB+.90), .30, .19))]), True, 30))
    canards(kit, c, c.O) if False else None; wing(kit, c)
