"""Small solid shapes: turned parts, tubes, boxes with bevels, grids, subdivided cages, lettering. Plain numpy, so that a car can be built without Blender."""
import numpy as np, math, os
def tri(F): F = np.asarray(F); return np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]) if F.shape[1] == 4 else F
def harden(V, T, angle=40):
    """corner normals averaged by area within an angle; vertices split where the edge is sharp"""
    V = np.asarray(V, float); T = np.asarray(T, int); n = np.cross(V[T[:, 1]]-V[T[:, 0]], V[T[:, 2]]-V[T[:, 0]]); a = np.linalg.norm(n, axis=1); ok = a > 1e-14; T, n, a = T[ok], n[ok], a[ok]; u = n/a[:, None]; c = math.cos(math.radians(angle)); inc = [[] for _ in range(len(V))]
    for f, t in enumerate(T.tolist()):
        for k in t: inc[k].append(f)
    oV, oN, new, oT = [], [], {}, np.zeros_like(T)
    for f, t in enumerate(T.tolist()):
        for k, v in enumerate(t):
            g = inc[v]; w = g if len(g) == 1 else [q for q in g if u[q]@u[f] >= c]; key = (v, tuple(w))
            if key not in new: s = n[w].sum(0); new[key] = len(oV); oV.append(V[v]); oN.append(s/max(np.linalg.norm(s), 1e-12))
            oT[f, k] = new[key]
    return np.array(oV), np.array(oN), oT
def join(*g):
    V, N, T, n = [], [], [], 0
    for v, m, t in g: V.append(v); N.append(m); T.append(t+n); n += len(v)
    return np.vstack(V), np.vstack(N), np.concatenate(T)
def move(g, M=None, at=(0, 0, 0), s=1):
    V, N, T = g; M = np.eye(3) if M is None else np.asarray(M, float); return V@M.T*s+np.asarray(at, float), N@M.T, (T if np.linalg.det(M) > 0 else T[:, ::-1])
def rot(ax, a):
    c, s = math.cos(a), math.sin(a); return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax])
def frame(d, up=(0, 0, 1)):
    """columns: right, up, forward d"""
    d = np.asarray(d, float); d = d/np.linalg.norm(d); r = np.cross(up, d); r /= np.linalg.norm(r); return np.stack([r, np.cross(d, r), d], 1)
def grid(P, closeu=False, closev=False, angle=40, flip=False):
    """P[u, v] points to a shaded surface"""
    P = np.asarray(P, float); nu, nv = P.shape[:2]; i, j = np.meshgrid(np.arange(nu if closeu else nu-1), np.arange(nv if closev else nv-1), indexing='ij'); i2, j2 = (i+1) % nu, (j+1) % nv; F = np.stack([i*nv+j, i2*nv+j, i2*nv+j2, i*nv+j2], -1).reshape(-1, 4); F = F[:, ::-1] if flip else F; return harden(P.reshape(-1, 3), tri(F), angle)
def turned(prof, n=32, axis='x', angle=40, arc=None):
    """profile [(axial, radius)] turned around the axis; seen from outside when it runs from the front tip (axial large) back and outwards"""
    prof = np.asarray(prof, float)[::-1]; a = np.linspace(0, 2*np.pi, n, endpoint=False) if arc is None else np.linspace(*arc, n); r = prof[None, :, 1]; P = np.stack([np.broadcast_to(prof[None, :, 0], (n, len(prof))), r*np.cos(a)[:, None], r*np.sin(a)[:, None]], -1); g = grid(P, arc is None, False, angle)
    return g if axis == 'x' else move(g, {'y': rot('z', math.pi/2), 'z': rot('y', -math.pi/2)}[axis])
def tube(path, r, n=8, closed=False, ry=None, caps=True, angle=50):
    p = np.asarray(path, float); r = np.broadcast_to(np.asarray(r, float), (len(p),)); d = np.roll(p, -1, 0)-np.roll(p, 1, 0)
    if not closed: d[0] = p[1]-p[0]; d[-1] = p[-1]-p[-2]
    d /= np.linalg.norm(d, axis=1, keepdims=True); up = np.eye(3)[[2, 0, 1][int(np.argmin([abs(d[:, 2]).max()-.05, abs(d[:, 0]).max(), abs(d[:, 1]).max()]))]]; s = np.cross(d, up); s /= np.linalg.norm(s, axis=1, keepdims=True); t = np.cross(s, d); a = np.linspace(0, 2*np.pi, n, endpoint=False); k = 1 if ry is None else ry
    P = p[:, None]+r[:, None, None]*(np.cos(a)[None, :, None]*s[:, None]+k*np.sin(a)[None, :, None]*t[:, None]); g = grid(P, closed, True, angle)
    if closed or not caps: return g
    V, F = P.reshape(-1, 3), []; m = len(p)-1; F = [[0, k+1, k] if False else [0, k, k+1] for k in range(1, n-1)]+[[m*n, m*n+k+1, m*n+k] for k in range(1, n-1)]; return join(g, harden(V, np.array(F)[:, ::-1]*1, angle))
def box(size, r=.004, seg=1, angle=50):
    """box with bevelled edges; seg 1 is one flat bevel (44 triangles), 2 and more are rounded"""
    h = np.asarray(size, float)/2; r = min(r, h.min()*.98)
    if r <= 0: V = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)])*h; return harden(V, np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]]), angle)
    if seg == 1:
        ix, V = {}, []
        for c in np.ndindex(2, 2, 2):
            for a in range(3): sg = np.array(c)*2-1; p = sg*(h-r); p[a] = sg[a]*h[a]; ix[c, a] = len(V); V.append(p)
        F = []
        for a in range(3):
            b, c = (a+1) % 3, (a+2) % 3
            for e in (0, 1):
                k = [tuple({a: e, b: i, c: j}[q] for q in range(3)) for i, j in ((0, 0), (1, 0), (1, 1), (0, 1))]; F.append([ix[q, a] for q in k])
            for i in (0, 1):
                for j in (0, 1): k0, k1 = (tuple({a: e, b: i, c: j}[q] for q in range(3)) for e in (0, 1)); F.append([ix[k0, b], ix[k1, b], ix[k1, c], ix[k0, c]])
        T = tri(np.array(F)); T = np.concatenate([T, [[ix[c, 0], ix[c, 1], ix[c, 2]] for c in np.ndindex(2, 2, 2)]])
    else:
        m = seg//2+1; g = np.tan(np.linspace(-1, 0, m)*math.pi/4); u = np.r_[g, -g[::-1]]; q = np.r_[np.full(m, -1), np.full(m, 1)]; V, F, n = [], [], 2*m
        for a in range(3):
            for e in (-1, 1): i, j = np.meshgrid(np.arange(n), np.arange(n), indexing='ij'); d = np.zeros((n, n, 3)); d[..., a] = e; d[..., (a+1) % 3] = u[i]; d[..., (a+2) % 3] = u[j]; s = np.zeros((n, n, 3)); s[..., a] = e; s[..., (a+1) % 3] = q[i]; s[..., (a+2) % 3] = q[j]; k = sum(len(v) for v in V); V.append((s*(h-r)+r*d/np.linalg.norm(d, axis=2, keepdims=True)).reshape(-1, 3)); o = np.arange(n*n).reshape(n, n)+k; F.append(np.stack([o[:-1, :-1], o[1:, :-1], o[1:, 1:], o[:-1, 1:]], -1).reshape(-1, 4))
        V, w = np.unique(np.round(np.vstack(V), 7), axis=0, return_inverse=True); T = w.reshape(-1)[tri(np.vstack(F))]
    V = np.asarray(V, float); n = np.cross(V[T[:, 1]]-V[T[:, 0]], V[T[:, 2]]-V[T[:, 0]]); f = (n*V[T].mean(1)).sum(1) < 0; T = T.copy(); T[f] = T[f][:, ::-1]; return harden(V, T, angle)
def fill(poly):
    """triangles of a flat outline without holes, counterclockwise"""
    p = np.asarray(poly, float); n = len(p); x, y = p.T; idx = list(range(n)); T = []
    if (x*np.roll(y, -1)-np.roll(x, -1)*y).sum() < 0: idx = idx[::-1]
    cr = lambda a, b, c: (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]); P = p.tolist()
    while len(idx) > 3:
        best, bk = -9, None; m = len(idx)
        for k in range(m):
            i, j, l = idx[k-1], idx[k], idx[(k+1) % m]; a, b, c = P[i], P[j], P[l]; z = cr(a, b, c)
            if z <= 1e-14: continue
            if any(cr(a, b, P[q]) >= 0 and cr(b, c, P[q]) >= 0 and cr(c, a, P[q]) >= 0 for q in idx if q not in (i, j, l)): continue
            q = z/max((a[0]-c[0])**2+(a[1]-c[1])**2, (a[0]-b[0])**2+(a[1]-b[1])**2, (b[0]-c[0])**2+(b[1]-c[1])**2, 1e-18)
            if q > best: best, bk = q, k
        if bk is None: bk = min(range(m), key=lambda k: abs(cr(P[idx[k-1]], P[idx[k]], P[idx[(k+1) % m]])))
        else: T.append([idx[bk-1], idx[bk], idx[(bk+1) % m]])
        idx.pop(bk)
    T.append(idx); return np.array(T)
def prism(poly, depth, r=0, angle=40, back=False):
    """outline in the xy plane pulled along z, front face at z = 0 with a small bevel"""
    p = np.asarray(poly, float); n = len(p)
    if (p[:, 0]*np.roll(p[:, 1], -1)-np.roll(p[:, 0], -1)*p[:, 1]).sum() < 0: p = p[::-1]
    e = np.roll(p, -1, 0)-p; e /= np.maximum(np.linalg.norm(e, axis=1, keepdims=True), 1e-12); m = np.stack([-e[:, 1], e[:, 0]], 1); b = m+np.roll(m, 1, 0); b /= np.maximum((b*b).sum(1, keepdims=True)/2, .5); inner = p+b*r if r else p
    T = [fill(inner)]; V = [np.c_[inner, np.zeros(n)]]; k = np.arange(n); f = (k+1) % n; o = 0
    if r: V.append(np.c_[p, np.full(n, -r)]); T.append(tri(np.stack([k, k+n, f+n, f], 1))); o = n
    V.append(np.c_[p, np.full(n, -depth)]); T.append(tri(np.stack([k+o, k+o+n, f+o+n, f+o], 1)))
    if back: T.append(fill(p)[:, ::-1]+o+n)
    return harden(np.vstack(V), np.concatenate(T), angle)
def subd(V, F, level=2, crease=None):
    """Catmull-Clark on a closed cage of quads and triangles"""
    V = np.asarray(V, float); F = [list(map(int, f)) for f in F]
    for _ in range(level):
        n = len(V); fp = np.array([V[f].mean(0) for f in F]); E = {}; efs = []
        for i, f in enumerate(F):
            for a, b in zip(f, f[1:]+f[:1]):
                k = (min(a, b), max(a, b))
                if k not in E: E[k] = len(E); efs.append([])
                efs[E[k]].append(i)
        ed = np.array(list(E)); mid = V[ed].mean(1); ep = np.array([(V[ed[i]].sum(0)+fp[q].sum(0))/(2+len(q)) if len(q) == 2 else mid[i] for i, q in enumerate(efs)])
        val = np.zeros(n); np.add.at(val, ed.ravel(), 1); R = np.zeros((n, 3)); np.add.at(R, ed.ravel(), np.repeat(mid, 2, 0)); Q = np.zeros((n, 3)); c = np.zeros(n)
        for i, f in enumerate(F): Q[f] += fp[i]; c[f] += 1
        v = val[:, None]; W = (Q/np.maximum(c, 1)[:, None]+2*R/np.maximum(v, 1)+(v-3)*V)/np.maximum(v, 1); rim = {}
        for i, q in enumerate(efs):
            if len(q) < 2: [rim.setdefault(int(x), []).append(mid[i]) for x in ed[i]]
        for x, m in rim.items(): W[x] = (sum(m)/len(m)+V[x])/2
        G = [[f[k], n+E[min(f[k], f[(k+1) % len(f)]), max(f[k], f[(k+1) % len(f)])], n+len(E)+i, n+E[min(f[k-1], f[k]), max(f[k-1], f[k])]] for i, f in enumerate(F) for k in range(len(f))]; V, F = np.vstack([W, ep, fp]), G
    T = np.concatenate([tri(np.array([f])) if len(f) == 4 else np.array([f]) for f in F]) if any(len(f) != 4 for f in F) else tri(np.array(F)); return harden(V, T, 60)
def shell(P, thick, level=1, angle=60):
    """grid of control points with a back side, closed at the rim, subdivided; thick may be an array"""
    P = np.asarray(P, float); nu, nv = P.shape[:2]; du = np.gradient(P, axis=0); dv = np.gradient(P, axis=1); n = np.cross(du, dv); n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9); B = P-n*np.asarray(thick)[..., None] if np.ndim(thick) else P-n*thick; V = np.vstack([P.reshape(-1, 3), B.reshape(-1, 3)]); o = nu*nv; F = []
    for i in range(nu-1):
        for j in range(nv-1): a = [i*nv+j, (i+1)*nv+j, (i+1)*nv+j+1, i*nv+j+1]; F.append(a); F.append([o+k for k in a[::-1]])
    for i in range(nu-1): F.append([(i+1)*nv, i*nv, o+i*nv, o+(i+1)*nv]); a = i*nv+nv-1; F.append([a, a+nv, o+a+nv, o+a])
    for j in range(nv-1): F.append([j, j+1, o+j+1, o+j]); a = (nu-1)*nv+j; F.append([a+1, a, o+a, o+a+1])
    return subd(V, F, level)
GLYPH = None
def text(s, size=.05, depth=.001, spacing=1.0, shear=0, side=True, **k):
    """flat letters in the xy plane, centred, front face at z = depth; outlines from glyphs.npz (tool/glyphs.py)"""
    global GLYPH
    f = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'glyphs.npz')
    if GLYPH is None and not os.path.exists(f): print('no letters yet: run tool/glyphs.py once'); return box((len(s)*.7*size, .7*size, max(depth, 1e-4)), 0)
    if GLYPH is None: GLYPH = np.load(f)
    x, out = 0., []
    for ch in s:
        if ch == ' ': x += .30*spacing; continue
        i = ord(ch); V, T = GLYPH[f'V{i}'].astype(float), GLYPH[f'T{i}'].astype(int); w = V[:, 0].max()-V[:, 0].min(); P = np.c_[V[:, 0]-V[:, 0].min()+x+shear*V[:, 1], V[:, 1], np.zeros(len(V))]; x += w+.075*spacing; f = P.copy(); f[:, 2] = depth/size; out.append((f, np.tile([0, 0, 1.], (len(f), 1)), T))
        if side and depth > 0:
            e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); q = {tuple(a) for a in e.tolist()}; e = np.array([a for a in e.tolist() if (a[1], a[0]) not in q]); m = len(P); out.append(harden(np.vstack([f, P]), tri(np.stack([e[:, 1], e[:, 0], e[:, 0]+m, e[:, 1]+m], 1)), 40))
    g = join(*out); V = g[0]*size; V[:, :2] -= (V[:, :2].max(0)+V[:, :2].min(0))/2; return V, g[1], g[2]
