"""Racing wheel: 18 inch forged rim with seven slim twin spokes, centre lock, slotted vented disc, six-piston caliper, slick tyre with printed side wall.
The axle is x, the outer face looks to +x, x = 0 is the outer plane of the tyre."""
import numpy as np, math, lib
from params import *
VSPLIT = (.62, .80)   # share of the texture height: outer side wall | tread | inner side wall
def tyre_profile(R, W, r):
    """(axial from the outer face, radius) from the outer bead to the middle"""
    h = R-r; o = [(.026, r+.001), (.0165, r+.0065), (.0095, r+.0125), (.0050, r+h*.24), (.0016, r+h*.38), (.0002, r+h*.52), (.0010, r+h*.66), (.0042, r+h*.79), (.0098, R-.0145), (.0180, R-.0062), (.0290, R-.0020), (.0460, R-.0004)]; s = o+[(W*.30, R), (W/2, R)]; return s+[(W-a, b) for a, b in s[::-1][1:]]
def tyre(R, W, r, n, fine=2):
    p = np.array(tyre_profile(R, W, r)); m = len(p); L = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; k0, k1 = L[10], L[m-11]; a, b = VSPLIT; v = np.where(L < k0, L/k0*a, np.where(L < k1, a+(L-k0)/(k1-k0)*(b-a), b+(L-k1)/(L[-1]-k1)*(1-b)))
    if fine == 2: k = list(range(m//2+1))+[m-1-i for i in (10, 8, 5, 3, 0)]; p, v = p[k], v[k]
    if fine < 2: k = {1: [0, 2, 4, 6, 8, 9, 10, 13], 0: [1, 6, 9, 13]}[fine]; k = k+[m-1-i for i in k[::-1][1:]]; p, v = p[k], v[k]
    a = np.linspace(0, 2*np.pi, n+1); nv = len(p); P_ = np.stack([np.broadcast_to(-p[None, :, 0], (n+1, nv)), p[None, :, 1]*np.cos(a)[:, None], p[None, :, 1]*np.sin(a)[:, None]], -1); UV = np.stack(np.broadcast_arrays(a[:, None]/(2*np.pi), v[None]), -1)
    i, j = np.meshgrid(np.arange(n), np.arange(nv-1), indexing='ij'); F = np.stack([i*nv+j, i*nv+j+1, (i+1)*nv+j+1, (i+1)*nv+j], -1).reshape(-1, 4); V = P_.reshape(-1, 3); T = lib.tri(F)
    e = np.diff(p, axis=0); en = np.stack([e[:, 1], e[:, 0]], 1); en /= np.linalg.norm(en, axis=1, keepdims=True); nr = np.vstack([en[:1], en[:-1]+en[1:], en[-1:]]); nr /= np.linalg.norm(nr, axis=1, keepdims=True); nr = nr*(1 if nr[nv//2, 1] > 0 else -1)
    N = np.stack([np.broadcast_to(nr[None, :, 0], (n+1, nv)), nr[None, :, 1]*np.cos(a)[:, None], nr[None, :, 1]*np.sin(a)[:, None]], -1).reshape(-1, 3); c = np.cross(V[T[:, 1]]-V[T[:, 0]], V[T[:, 2]]-V[T[:, 0]]); T = T if (c*N[T[:, 0]]).sum() > 0 else T[:, ::-1]; return V, N, T, UV.reshape(-1, 2)
def spokes(r, conc, lv, n=7, style=0, wide=1.):
    """every spoke is a loft of its own: I-section with a machined channel in the face, deep flanks drawn in at the back, feet that widen into hub and rim"""
    rh, rr = .046, r-.0095; ks = {2: 8, 1: 4, 0: 3}[lv]; s = np.linspace(0, 1, ks); s = s+.10*np.sin(2*np.pi*s)*-.55 if lv > 1 else s; rim, cut = [], []; ext = lambda x, a, b: np.interp(s, x, a) if b is None else None
    rad = rh+(rr-rh)*s; face = -conc+(conc-.0230)*(.16*s+.84*s**2.3); hw = np.interp(s, [0, .10, .40, .82, .93, 1], [.0150, .0120, .0088, .0080, .0105, .0190])*np.interp(s, [0, .5, 1], [1, wide, wide]); dep = np.interp(s, [0, .3, .8, 1], [.040, .034, .025, .030]); ch = .0016
    for k in range(n):
        for side in (1, -1):
            a0 = 2*math.pi*k/n+(math.pi/n if style else 0); half = math.pi/n; ang = a0+side*(half*(.33+.17*s**.75)); tw = side*.0
            y, z = rad*np.cos(ang), rad*np.sin(ang); ty, tz = -np.sin(ang), np.cos(ang)
            if lv > 1: sec = lambda i: [(-hw[i]*.80, -dep[i]), (-hw[i]*.98, -dep[i]*.45), (-hw[i], -ch), (-hw[i]+ch, 0), (-hw[i]*.42, 0), (-hw[i]*.30, -.0042*min(1, 6*min(s[i], 1-s[i]))), (hw[i]*.30, -.0042*min(1, 6*min(s[i], 1-s[i]))), (hw[i]*.42, 0), (hw[i]-ch, 0), (hw[i], -ch), (hw[i]*.98, -dep[i]*.45), (hw[i]*.80, -dep[i])]
            else: sec = lambda i: [(-hw[i]*.85, -dep[i]), (-hw[i], -ch), (-hw[i]*.8, 0), (hw[i]*.8, 0), (hw[i], -ch), (hw[i]*.85, -dep[i])] if lv else [(-hw[i], -.012), (0, 0), (hw[i], -.012)]
            G = np.array([[(face[i]+b, y[i]+ty[i]*a, z[i]+tz[i]*a) for a, b in sec(i)] for i in range(ks)]); q = G.shape[1]
            faces = {2: [(0, 3, 'rim'), (2, 3, 'cut'), (3, 4, 'rim'), (4, 7, 'rim'), (7, 8, 'rim'), (8, 9, 'cut'), (9, 11, 'rim')], 1: [(0, 5, 'rim')], 0: [(0, 2, 'rim')]}[lv]
            if lv > 1: faces[0] = (0, 2, 'rim')
            for a, b, m in faces: g = lib.grid(G[:, a:b+1], angle=32); mid = (G[:, 0]+G[:, -1]).mean(0)/2; (cut if m == 'cut' else rim).append(g)
    def out(g):   # faces look away from the spoke's own middle line: decided by the front, which looks to +x
        V, N, T = g; return g
    return rim, cut
def orient(g, ref):
    V, N, T = g; n = np.cross(V[T[:, 1]]-V[T[:, 0]], V[T[:, 2]]-V[T[:, 0]]); return g if (n*(V[T].mean(1)-ref)).sum() > 0 else (V, -N, T[:, ::-1])
def build(kit, tag, spec, facex, y, seg=1.0):
    R, W, r = spec; lv = kit.level; front = tag == 'front'; conc = .062 if front else .104; out = {}; n = {2: 56, 1: 28, 0: 18}[lv]; T_ = lambda pr, m=n, ang=32: lib.turned(pr, m, 'x', ang)
    xh = -conc; sn, sk = SPEC.get('wheel', (7, 1.)); rim, mach = spokes(r, conc, lv, sn, 0, sk)
    # ring: rolled lip, bright turned step, deep barrel with drop centre and safety hump, inner lip
    lip = [(-.0175, r+.0085), (-.0125, r+.0090), (-.0098, r+.0070), (-.0095, r+.0030)]; step_ = [(-.0095, r+.0030), (-.0100, r-.0035), (-.0125, r-.0058)]; barrel = [(-.0125, r-.0058), (-.0300, r-.0085), (-.0500, r-.0135), (-.0800, r-.0240), (-.1150, r-.0290), (-W*.62, r-.0290), (-W+.060, r-.0170), (-W+.030, r-.0080), (-W+.016, r+.0020), (-W+.012, r+.0085)]
    if lv < 2: barrel = [barrel[0], barrel[2], barrel[4], barrel[-2], barrel[-1]] if lv else [barrel[0], (-.09, r-.03)]
    if lv == 0: lip = [lip[0], lip[-1]]; step_ = [step_[0], step_[-1]]
    fine = 66 if lv > 1 else n; rim.append(T_(lip, fine)); mach.append(T_(step_, fine)); rim.append(T_(barrel, 44 if lv > 1 else n))
    if lv > 1: out['stripe'] = T_([(-.0126, r-.0060), (-.0165, r-.0066)], 64) ; out['stripe'] = (out['stripe'][0]*[1, .9985, .9985]+[.0004, 0, 0], *out['stripe'][1:])
    # hub: dish, centre lock nut with six drive slots, red locking ring, drive pins
    m = {2: 36, 1: 18, 0: 10}[lv]; rim.append(lib.turned([(xh-.030, .058), (xh+.0005, .056), (xh+.0030, .052), (xh+.0030, .0465), (xh-.004, .0445), (xh-.004, .030)][::1] if lv > 1 else [(xh-.030, .058), (xh+.003, .054), (xh+.003, .02)], m, 'x', 32))
    NQ = 36 if lv > 1 else 12; a = np.linspace(0, 2*np.pi, NQ, endpoint=False); slot = (np.arange(NQ) % (NQ//6)) < NQ//6*.42 if lv > 1 else np.zeros(NQ, bool)
    rows = [(xh-.006, .0410*np.ones(NQ)), (xh+.012, np.where(slot, .0345, .0405)), (xh+.0150, np.where(slot, .0338, .0380)), (xh+.0155, np.full(NQ, .0290)), (xh+.0070, np.full(NQ, .0255)), (xh+.0070, np.full(NQ, .0205)), (xh+.0180, np.full(NQ, .0195)), (xh+.0205, np.full(NQ, .0165)), (xh+.0205, np.full(NQ, .0001))]; G = np.array([[[x, q*np.cos(b), q*np.sin(b)] for q, b in zip(rad, a)] for x, rad in rows])
    if lv > 1: out['nut'] = lib.grid(G[:4], False, True, 30, True); out['nutring'] = lib.grid(G[3:6], False, True, 30, True); out['metal'] = lib.join(lib.grid(G[5:], False, True, 30, True), *[lib.move(lib.turned([(0, .0040), (.0014, .0034), (.0014, 0)], 6), None, (xh+.0028, .0492*math.cos(b), .0492*math.sin(b))) for b in 2*np.pi*(np.arange(7)+.5)/7]); b = math.pi/7*.0; out['rubber_'] = lib.move(lib.tube([(-.022, r-.012, 0), (-.012, r-.026, 0)], .0028, 8), lib.rot('x', math.pi/7*.0+math.pi/7))
    elif lv: out['nut'] = lib.grid(G[[0, 1, 2, 3]], False, True, 30, True); out['nutring'] = lib.grid(G[[3, 5]], False, True, 30, True); out['metal'] = lib.grid(G[[5, 7, 8]], False, True, 30, True)
    else: out['nut'] = lib.turned([(xh+.003, .04), (xh+.02, .035), (xh+.02, 0)], 8)
    if 'rubber_' in out: out['soot'] = out.pop('rubber_')
    out['rim'] = lib.join(*rim); out['machined'] = lib.join(*mach); T = tyre(R, W, r, {2: 64, 1: 28, 0: 16}[lv], lv)
    # disc: two rings with vanes between them, curved slots, bell with floating bobbins
    dr = r-.040; dx = -.128 if front else -.172; ri = dr*.66; th = .034; md = {2: 44, 1: 24, 0: 10}[lv]
    disc = lib.turned([(dx-th, ri), (dx-th, dr-.0015), (dx-th+.0015, dr), (dx-th+.012, dr), (dx-th+.012, dr-.010), (dx-.012, dr-.010), (dx-.012, dr), (dx-.0015, dr), (dx, dr-.0015), (dx, ri), (dx-.012, ri)] if lv > 1 else [(dx-th, dr), (dx, dr), (dx, ri)], md, 'x', 32); out['disc'] = disc
    if lv > 1:
        k = 36; van = []
        for i in range(k): b = 2*np.pi*i/k; van.append(lib.move((lambda V: lib.harden(V, np.array([[0, 1, 2], [0, 2, 3]])))(np.array([(dx-th+.012, dr-.0012, -.0045), (dx-.012, dr-.0012, -.0045), (dx-.012, dr-.0012, .0045), (dx-th+.012, dr-.0012, .0045)])), lib.rot('x', b)))
        out['cast'] = lib.join(*van); sl = []
        for i in range(12):
            u = np.linspace(0, 1, 5); q = ri+.010+(dr-ri-.020)*u; an = 2*np.pi*i/12+.55*u**1.4; w = .0017; P0 = np.stack([np.full(5, dx+.0003), q*np.cos(an)+w*np.sin(an), q*np.sin(an)-w*np.cos(an)], 1); P1 = np.stack([np.full(5, dx+.0003), q*np.cos(an)-w*np.sin(an), q*np.sin(an)+w*np.cos(an)], 1); sl.append(lib.grid(np.stack([P0, P1], 1)))
        sl = [g if g[1][:, 0].mean() > 0 else (g[0], -g[1], g[2][:, ::-1]) for g in sl]; out['soot'] = lib.join(out['soot'], *sl)
    bell = [lib.turned([(dx-.012, ri+.004), (dx-.002, ri+.003), (dx-.001, ri-.006), (dx+.006, ri-.020), (dx+.030, ri-.030), (dx+.034, .060), (dx+.034, 0)] if lv > 1 else [(dx-.01, ri), (dx+.03, ri*.7), (dx+.03, 0)], 36 if lv > 1 else 14 if lv else 10)]
    if lv > 1: bell += [lib.move(lib.turned([(-.002, .0075), (.0030, .0068), (.0030, 0)], 6), None, (dx, (ri+.001)*math.cos(b), (ri+.001)*math.sin(b))) for b in 2*np.pi*np.arange(12)/12]
    out['trim'] = lib.join(*bell)
    # caliper: monobloc with raised bridge, window, piston bosses, cross-over pipe
    a0, a1 = (math.radians(148), math.radians(226)) if front else (math.radians(-40), math.radians(28)); m = {2: 14, 1: 6, 0: 4}[lv]; A = np.linspace(a0, a1, m); C = []
    for k, b in enumerate(A):
        u = k/(m-1); e = min(1, min(u, 1-u)*8); f = .74+.26*math.sqrt(1-(1-e)**2); boss = .0055*(.5-.5*math.cos(2*math.pi*u*3))**.8 if lv > 1 else 0; win = .010*math.exp(-((u-.5)/.13)**4) if lv > 1 else 0
        sec = np.array([(dx-th-.034, dr*.70), (dx-th-.036, dr*.95), (dx-th-.022, dr+.012-win*.6), (dx-.008, dr+.0165-win), (dx+.018, dr+.0145-win*.5), (dx+.029, dr+.008-win*.2), (dx+.0365, dr-.004), (dx+.0405+boss*.6, dr*.945), (dx+.0415+boss, dr*.875), (dx+.0405+boss*.8, dr*.80), (dx+.0365, dr*.725), (dx+.028, dr*.688), (dx+.010, dr*.675)] if lv > 1 else [(dx-th-.034, dr*.68), (dx-th-.036, dr*.96), (dx-th-.020, dr+.014), (dx-.008, dr+.016), (dx+.020, dr+.013), (dx+.035, dr+.001), (dx+.040, dr*.93), (dx+.040, dr*.78), (dx+.033, dr*.69), (dx+.010, dr*.675)]); c = sec.mean(0); s = c+(sec-c)*[1, f]; C.append(np.stack([s[:, 0], s[:, 1]*np.cos(b), s[:, 1]*np.sin(b)], 1))
    C = np.array(C); q = C.shape[1]; ctr = C.reshape(-1, 3).mean(0); cal = lib.grid(C, False, True, 62 if lv > 1 else 40); caps = [lib.harden(C[e], np.array([[0, i, i+1] for i in range(1, q-1)])[:, ::s], 40) for e, s in ((0, 1), (-1, -1))]; piece = [('caliper', orient(g, ctr)) for g in [cal]+caps]
    if lv > 1:
        b = (a0+a1)/2; sg = -1 if front else 1; M = np.stack([[0, -math.sin(b), math.cos(b)], [0, math.cos(b), math.sin(b)], [1, 0, 0]], 1)*[sg, sg, 1]; piece.append(('letter', lib.move(lib.text('STRAAL', .022, .0002, 1, font=True, side=False), M, (dx+.0474, dr*.855*math.cos(b), dr*.855*math.sin(b)))))
        for b in (a0+.07, a1-.07): piece.append(('metal', lib.move(lib.turned([(-.004, .0065), (.004, .0062), (.004, .0038), (.002, .0034), (.002, 0)], 10), None, (dx+.040, dr*.75*math.cos(b), dr*.75*math.sin(b)))))
        u = np.linspace(a0+.05, a1-.05, 14); piece.append(('metal', lib.tube(np.stack([np.full(14, dx+.026), (dr+.021)*np.cos(u), (dr+.021)*np.sin(u)], 1), .0028, 6)))
    return out, T, piece, (facex, y, R)
