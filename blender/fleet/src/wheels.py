"""Road wheels by numbers: alloys with single or twin spokes, pressed steel with hub cap, wire, smooth covers; tyre with printed side wall; vented or plain disc
with caliper, or drum. The axle is x, the outer face looks to +x, x = 0 is the outer plane of the tyre."""
import numpy as np, math, lib
from params import *
from paths import facing, solid
TREAD = .262   # share of the texture height of one side wall (tyretex in mats.py)
def tyre_profile(R, W, r):
    h = R-r; k = min(1, h/.09); o = [(.024, r+.001), (.0155, r+.0065), (.0085, r+.0125), (.0042, r+h*.24), (.0012, r+h*.38), (.0001, r+h*.52), (.0010, r+h*.66), (.0044, r+h*.80), (.0105+.004*k, R-.0125-.004*k), (.0200+.006*k, R-.0052-.0015*k), (.0330+.008*k, R-.0018), (.0500+.008*k, R-.0004)]; s = o+[(W*.36, R), (W/2, R)]; return s+[(W-a, b) for a, b in s[::-1][1:]]
def tyre(R, W, r, n, fine=2):
    p = np.array(tyre_profile(R, W, r)); m = len(p); L = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; k0, k1 = L[9], L[m-10]; a, b = TREAD, 1-TREAD; v = np.where(L < k0, L/k0*a, np.where(L < k1, a+(L-k0)/(k1-k0)*(b-a), b+(L-k1)/(L[-1]-k1)*(1-b)))
    if fine == 2: k = list(range(m//2+1))+[m-1-i for i in (10, 8, 5, 3, 0)]; p, v = p[k], v[k]
    if fine < 2: k = {1: [0, 2, 4, 6, 8, 9, 10, 13], 0: [1, 9]}[fine]; k = k+[m-1-i for i in k[::-1][1:]]; p, v = p[k], v[k]
    a = np.linspace(0, 2*np.pi, n+1); nv = len(p); P_ = np.stack([np.broadcast_to(-p[None, :, 0], (n+1, nv)), p[None, :, 1]*np.cos(a)[:, None], p[None, :, 1]*np.sin(a)[:, None]], -1); UV = np.stack(np.broadcast_arrays(a[:, None]/(2*np.pi), v[None]), -1)
    i, j = np.meshgrid(np.arange(n), np.arange(nv-1), indexing='ij'); F = np.stack([i*nv+j, i*nv+j+1, (i+1)*nv+j+1, (i+1)*nv+j], -1).reshape(-1, 4); V = P_.reshape(-1, 3); T = lib.tri(F)
    e = np.diff(p, axis=0); en = np.stack([e[:, 1], e[:, 0]], 1); en /= np.linalg.norm(en, axis=1, keepdims=True); nr = np.vstack([en[:1], en[:-1]+en[1:], en[-1:]]); nr /= np.linalg.norm(nr, axis=1, keepdims=True); nr = nr*(1 if nr[nv//2, 1] > 0 else -1)
    N = np.stack([np.broadcast_to(nr[None, :, 0], (n+1, nv)), nr[None, :, 1]*np.cos(a)[:, None], nr[None, :, 1]*np.sin(a)[:, None]], -1).reshape(-1, 3); c = np.cross(V[T[:, 1]]-V[T[:, 0]], V[T[:, 2]]-V[T[:, 0]]); T = T if (c*N[T[:, 0]]).sum() > 0 else T[:, ::-1]; return V, N, T, UV.reshape(-1, 2)
def orient(g, ref): V, N, T = g; n = np.cross(V[T[:, 1]]-V[T[:, 0]], V[T[:, 2]]-V[T[:, 0]]); return g if (n*(V[T].mean(1)-ref)).sum() > 0 else (V, -N, T[:, ::-1])
class Bin(dict):
    def put(s, m, *g): s.setdefault(m, []).extend(x[:3] for x in g)
    def done(s): return {k: lib.join(*v) for k, v in s.items()}
def alloy(o, q, r, lv):
    """spokes: lofts from hub to rim with a flat machined face, drawn-in flanks and widened feet"""
    n, wide, dish, m, cm = q['n'], q['wide'], q['dish'], q['mat'], q['cut'] or q['mat']; rh, rr = q.get('hub', .058), r-.0085; ks = {2: 9, 1: 4, 0: 2}[lv]; s = np.linspace(0, 1, ks); s = s-.055*np.sin(2*np.pi*s) if lv > 1 else s; rad = rh+(rr-rh)*s; x0 = -dish; x1 = -q.get('edge', .016); face = x0+(x1-x0)*s**q.get('curve', 1.6); ft = q['foot']; hw = wide/2*np.interp(s, [0, .10, .45, .80, .93, 1], [ft*.9, ft*.72, 1., q.get('taper', .95), q.get('taper', .95)*1.06, 1.30]); dep = q['depth']*np.interp(s, [0, .3, 1], [1.1, 1, .85]); ch = q.get('chamfer', .0022)
    for k in range(n):
        for side in ((1, -1) if q['twin'] else (0,)):
            op = q.get('open', (.18, .46)); a0 = 2*math.pi*k/n+math.pi/2; ang = a0+side*math.pi/n*(op[0]+(op[1]-op[0])*s**q.get('spread', 1.))+q['twist']*s; y, z = rad*np.cos(ang), rad*np.sin(ang); d = np.gradient(np.stack([y, z], 1), axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); ty, tz = -d[:, 1], d[:, 0]
            if lv > 1: sec = lambda i: [(-hw[i]*.72, -dep[i]), (-hw[i]*.96, -dep[i]*.45), (-hw[i], -ch*1.6), (-hw[i]+ch, 0), (hw[i]-ch, 0), (hw[i], -ch*1.6), (hw[i]*.96, -dep[i]*.45), (hw[i]*.72, -dep[i])]; F = [(0, 3, m), (3, 4, cm), (4, 7, m)]
            elif lv: sec = lambda i: [(-hw[i]*.8, -dep[i]), (-hw[i], -ch), (hw[i], -ch), (hw[i]*.8, -dep[i])]; F = [(0, 1, m), (1, 2, cm), (2, 3, m)]
            else: sec = lambda i: [(-hw[i], -.014), (-hw[i]*.5, 0), (hw[i]*.5, 0), (hw[i], -.014)]; F = [(0, 1, m), (1, 2, cm), (2, 3, m)]
            G = np.array([[(face[i]+b, y[i]+ty[i]*a, z[i]+tz[i]*a) for a, b in sec(i)] for i in range(ks)]); ref = (G[:, 0]+G[:, -1]).mean(0)/2
            for a, b, mt in F: g = lib.grid(G[:, a:b+1], angle=34); g = g if (g[1]*(g[0]-G[:, [0, -1]].mean(1)[np.abs(g[0][:, None]-G[:, 0][None]).sum(2).argmin(1)])).sum() > 0 else (g[0], -g[1], g[2][:, ::-1]); o.put(mt, g)
    hb = q.get('hubr', .070); N = {2: 44, 1: 18, 0: 10}[lv]; o.put(m, lib.turned([(x0+.0015, .034), (x0+.0015, hb-.012), (x0-.002, hb-.004), (x0-.014, hb+.002), (x0-.040, hb+.002)] if lv > 1 else [(x0+.001, .02), (x0+.001, hb-.01), (x0-.03, hb)], N, 'x', 34)); return x0+.0015
def cap(o, kind, x, lv, q):
    n = {2: 28, 1: 14, 0: 8}[lv]
    if kind == 'cap': o.put('gloss', lib.turned([(x+.0040, 0), (x+.0036, .020), (x+.0015, .0285), (x-.004, .030)], n)); lv > 1 and o.put('chrome', lib.turned([(x+.0048, 0), (x+.0046, .0095), (x+.0038, .0105)], 14), lib.turned([(x+.0040, .0245), (x+.0044, .0258), (x+.0034, .0272)], n))
    if kind == 'nut': o.put('nut', lib.turned([(x+.020, 0), (x+.020, .020), (x+.012, .030), (x-.002, .036)], 6 if lv < 2 else 12, 'x', 20))
    if kind == 'spinner':
        o.put('chrome', lib.turned([(x+.030, 0), (x+.027, .014), (x+.014, .026), (x-.004, .034)], n))
        for k in range(2 if q.get('ears', 2) == 2 else 3): a = 2*math.pi*k/q.get('ears', 2); g = lib.move(lib.box((.010, .055, .020), .003, 1), lib.rot('x', a), (x+.016, .035*math.cos(a), .035*math.sin(a))); o.put('chrome', g)
def rim(o, W, r, m, lv, lipm=None, deep=0):
    n = {2: 60, 1: 32, 0: 18}[lv]; T_ = lambda pr: lib.turned(pr[::-1], n, 'x', 32); lip = [(-.0165, r+.0085), (-.0115, r+.0092), (-.0088, r+.0070), (-.0086, r+.0020), (-.0100, r-.0045), (-.0130, r-.0068)]; b = [(-.0130, r-.0068), (-.0300, r-.0095), (-.0480, r-.0140), (-.0750, r-.0240), (-.1050, r-.0290), (-W*.62, r-.0290), (-W+.060, r-.0170), (-W+.030, r-.0080), (-W+.016, r+.0020), (-W+.012, r+.0085)]
    if lv < 2: b = [b[0], b[2], b[4], b[-2], b[-1]] if lv else [b[0], (-.09, r-.03), (-W+.02, r-.006)]; lip = [lip[0], lip[2], lip[-1]] if lv else [lip[0], lip[-1]]
    o.put(lipm or m, T_(lip)); o.put(m, T_(b))
def bolts(o, k, x, R, lv, mat='metal'):
    if lv > 1 and k: o.put(mat, *[lib.move(lib.turned([(.0060, 0), (.0060, .0060), (.0045, .0080), (-.004, .0085)], 6, 'x', 25), None, (x, R*math.cos(b), R*math.sin(b))) for b in 2*np.pi*(np.arange(k)+.5)/k+math.pi/2]); o.put('soot', *[lib.move(lib.turned([(.0004, .0088), (.0003, .0125)], 12), None, (x, R*math.cos(b), R*math.sin(b))) for b in 2*np.pi*(np.arange(k)+.5)/k+math.pi/2])
def steel(o, q, r, lv):
    """pressed disc with holes near the rim, or a full trim over it; domed or flat cap"""
    n = {2: 60, 1: 28, 0: 14}[lv]; d = q['dish']; m = q['mat']; k = q['holes']; a = np.linspace(0, 2*np.pi, n, endpoint=False); x = lambda t: -d+.022*np.exp(-((t-.55)/.16)**2)+(d-.030)*np.clip((t-.8)/.2, 0, 1)**2; t = np.array([.0, .14, .30, .42, .52, .62, .72, .84, 1.]) if lv > 1 else np.array([.2, .5, .7, 1.]); R0, R1 = .02, r-.008; G = np.array([[(x(u), (R0+(R1-R0)*u)*math.cos(b), (R0+(R1-R0)*u)*math.sin(b)) for u in t] for b in a]); g = lib.grid(G, True, False, 50); o.put(m, facing(g, (1, 0, 0)))
    if lv and k: rr = R0+(R1-R0)*.80; w = min(math.pi*rr/k*.55, .020); o.put('soot', *[lib.move(lib.turned([(.0012, 0), (.0010, w*.92), (-.004, w)], 12 if lv > 1 else 6), None, (x(.80)+.0005, rr*math.cos(b), rr*math.sin(b))) for b in 2*np.pi*np.arange(k)/k])
    c = q['cap']; rc = q.get('capr', r*.42); N = {2: 40, 1: 20, 0: 10}[lv]
    if c == 'dome': o.put(q['capmat'], lib.turned([(-d+.052, 0), (-d+.051, rc*.18), (-d+.045, rc*.45), (-d+.033, rc*.72), (-d+.018, rc*.92), (-d+.006, rc)], N, 'x', 50))
    if c == 'flat': o.put(q['capmat'], lib.turned([(-d+.030, 0), (-d+.030, rc*.62), (-d+.024, rc*.80), (-d+.004, rc*.86)], N, 'x', 40))
    if c == 'full': o.put(q['capmat'], lib.turned([(-.018, 0), (-.017, r*.25), (-.022, r*.42), (-.030, r*.55), (-.022, r*.80), (-.010, r*.97), (-.012, r)], N, 'x', 50))
    if q['ring']: o.put(q['ring'], lib.turned([(-.010, r*.80), (-.006, r*.88), (-.0065, r*.97), (-.012, r+.001)], n, 'x', 50))
    if c in ('flat', None): bolts(o, q['bolts'], -d+.010, .052, lv, 'chrome')
def wire(o, q, r, lv):
    n = q['n'] if lv > 1 else 20 if lv else 12; d = q['dish']; N = {2: 28, 1: 14, 0: 8}[lv]; o.put(q['mat'], lib.turned([(-d+.030, .030), (-d+.026, .036), (-d-.03, .038), (-d-.06, .046)], N))
    for i in range(n): a = 2*math.pi*i/n; s = 1 if i % 2 else -1; f = i % 4 < 2; p0 = np.array([-d+(.018 if f else -.050), .037*math.cos(a), .037*math.sin(a)]); b = a+s*.42; p1 = np.array([-.035 if f else -.055, (r-.012)*math.cos(b), (r-.012)*math.sin(b)]); o.put(q['mat'], lib.tube([p0, p1], .0017 if lv > 1 else .003, 4 if lv > 1 else 3, caps=False))
def cover(o, q, r, lv):
    """aero wheel: nearly closed disc with slim slots"""
    n = {2: 60, 1: 30, 0: 14}[lv]; o.put(q['mat'], lib.turned([(-.014, 0), (-.013, r*.3), (-.010, r*.62), (-.0125, r*.90), (-.018, r-.006)], n, 'x', 60)); k = q['n']; u = np.linspace(.42, .90, 6 if lv > 1 else 3)*r
    if lv:
        for i in range(k):
            for s in (1, -1): b = 2*math.pi*i/k+s*.10; a = b+s*.28*((u/r-.42)/.48); w = .0055*np.interp(u/r, [.42, .6, .9], [.4, 1, .7])*1.6; X = np.interp(u/r, [.3, .62, .90, 1], [-.0125, -.0092, -.0115, -.017]); g = lib.grid(np.stack([np.stack([X, u*np.cos(a)-e*w*np.sin(a), u*np.sin(a)+e*w*np.cos(a)], 1) for e in (1, -1)], 1)); o.put('soot', facing(g, (1, 0, 0)))
def brake(o, q, r, front, lv):
    """returns the pieces of the caliper; disc and bell join the wheel"""
    if (q.get('rear') == 'drum' and not front) or q['kind'] == 'drum': d = min(q['disc'], r-.03); o.put('cast', lib.turned([(-.070, 0), (-.070, d*.86), (-.078, d*.97), (-.085, d), (-.150, d)], {2: 36, 1: 18, 0: 10}[lv])); return []
    dr = min(q['disc'], r-.030)*(1 if front else .94); dx = q.get('x', -.098); ri = dr*.62; th = .026 if q['kind'] == 'vented' else .012; md = {2: 44, 1: 24, 0: 14}[lv]; T_ = lambda pr, n=md: lib.turned(pr, n, 'x', 32)
    o.put('disc', T_([(dx, ri), (dx, dr-.0015), (dx-.0015, dr), (dx-th*.32, dr), (dx-th*.32, dr-.008), (dx-th*.68, dr-.008), (dx-th*.68, dr), (dx-th, dr-.0015), (dx-th, ri)] if lv > 1 else [(dx, ri), (dx, dr), (dx-th, dr)])); o.put('cast', T_([(dx+.030, 0), (dx+.030, .066), (dx+.022, ri-.012), (dx-.001, ri-.006), (dx-.001, ri+.001)]))
    if lv > 1 and q['kind'] == 'vented': o.put('soot', *[lib.move(lib.turned([(.0004, 0), (.0003, .0028)], 6), None, (dx, (ri+(dr-ri)*(.2+.2*(i % 4)))*math.cos(a), (ri+(dr-ri)*(.2+.2*(i % 4)))*math.sin(a))) for i, a in enumerate(np.linspace(0, 2*np.pi, 32, endpoint=False))])
    a0, a1 = (math.radians(150), math.radians(214)) if front else (math.radians(-28), math.radians(24)); m = {2: 13, 1: 5, 0: 3}[lv]; C = []; f0 = q.get('depth', 1.)
    for k, b in enumerate(np.linspace(a0, a1, m)): u = k/(m-1); e = min(1, min(u, 1-u)*7); f = .74+.26*math.sqrt(1-(1-e)**2); sec = np.array([(dx-th-.030, dr*.72), (dx-th-.030, dr*.97), (dx-th-.012, dr+.012), (dx-.004, dr+.013), (dx+.018, dr+.011), (dx+.031*f0, dr*.99), (dx+.034*f0, dr*.92), (dx+.034*f0, dr*.79), (dx+.028, dr*.70), (dx+.008, dr*.70)]); c = sec.mean(0); s = c+(sec-c)*[1, f]; C.append(np.stack([s[:, 0], s[:, 1]*np.cos(b), s[:, 1]*np.sin(b)], 1))
    C = np.array(C); q_ = C.shape[1]; ctr = C.reshape(-1, 3).mean(0); g = [lib.grid(C, False, True, 34)]+[lib.harden(C[e], np.array([[0, i, i+1] for i in range(1, q_-1)])[:, ::s], 40) for e, s in ((0, 1), (-1, -1))]; out = [(q['caliper'], orient(x, ctr)) for x in g]
    if lv > 1 and q['caliper'] == 'caliper':
        b = (a0+a1)/2; sg = -1 if front else 1; M = np.stack([[0, -math.sin(b), math.cos(b)], [0, math.cos(b), math.sin(b)], [1, 0, 0]], 1)*[sg, sg, 1]; out.append(('plate', lib.move(lib.text(SPEC['maker'].upper(), .017, .0002), M, (dx+.0344*f0, dr*.855*math.cos(b), dr*.855*math.sin(b)))))
    return out
def build(kit, tag, y):
    q = SPEC['wheels']; w = q[tag]; R, W, r = SPEC['r'], w['width'], w['rim']; lv = kit.level; st = w.get('style', q['style']); o = Bin(); k = st['kind']
    rim(o, W, r, st['mat'], lv, st.get('lip'))
    if k == 'spokes': x = alloy(o, st, r, lv); cap(o, st['cap'], x, lv, st); bolts(o, st['bolts'], x-.001, st.get('hubr', .070)-.0195, lv, st.get('boltmat', 'cast'))
    elif k == 'steel': steel(o, st, r, lv)
    elif k == 'wire': wire(o, st, r, lv); cap(o, st['cap'], -st['dish']+.030, lv, st)
    elif k == 'disc': cover(o, st, r, lv)
    cal = brake(o, q['brake'], r, tag == 'front', lv); T = tyre(R, W, r, {2: 60, 1: 32, 0: 18}[lv], lv)
    if q.get('white'): b = q['white']; h = R-r; o.put('plate', lib.move(lib.turned([(.0004, r+h*b[0]), (.0012, r+h*(b[0]+b[1])/2), (.0004, r+h*b[1])], {2: 60, 1: 32, 0: 24}[lv]), None, (-.0008, 0, 0)))
    kit.wheels.append((tag, o.done(), T, (w['face'], y, R)))
    for m, g in cal: kit.add('caliper_'+tag, m, *lib.move(g, None, (w['face'], y, R)))
