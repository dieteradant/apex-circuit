"""Panels cut out of a clean surface along drawn curves: error-driven refinement, exact cuts, rolled edges with a flange, pockets behind openings."""
import numpy as np
from params import P, SW, warp_l, warp_h
from skin import spline

# ---- drawn curves: points (x, y, radius[, bulge of the edge that starts here])
def curve(pts, closed=True, n=14):
    pts = [tuple(p)+(0,)*(4-len(p)) for p in pts]; m = len(pts); edges = []
    for i in range(m if closed else m-1):
        a, b = np.array(pts[i][:2], float), np.array(pts[(i+1) % m][:2], float); s = pts[i][3]; t = np.linspace(0, 1, n if s else 2)[:, None]; d = b-a; q = np.array([d[1], -d[0]])/max(np.hypot(*d), 1e-9); edges.append(a+d*t+q*(4*s*t*(1-t)))
    out = []
    def cut(e, d, end):   # shorten a polyline by the length d at one end
        e = e[::-1] if end else e; L = np.r_[0, np.cumsum(np.hypot(*np.diff(e, axis=0).T))]; d = min(d, L[-1]*.49); k = np.searchsorted(L, d, 'right')-1; k = min(k, len(e)-2); p = e[k]+(e[k+1]-e[k])*(d-L[k])/(L[k+1]-L[k]); e = np.vstack([p, e[k+1:]]); return e[::-1] if end else e
    E = [e.copy() for e in edges]; fil = {}
    for i in range(m):
        if not closed and i in (0, m-1): continue
        r = pts[i][2]
        if r <= 0: continue
        a = (i-1) % len(edges); u = edges[a][-2]-edges[a][-1]; v = edges[i][1]-edges[i][0]; u /= np.hypot(*u); v /= np.hypot(*v); th = np.arccos(np.clip(u@v, -1, 1)); d = r/np.tan(max(th, .05)/2)*1.25
        if th > 3.1: continue
        E[a] = cut(E[a], d, True); E[i] = cut(E[i], d, False); fil[i] = True
    for i in range(len(edges)):
        out.append(E[i])
        j = (i+1) % m
        if j in fil:
            p0, p1 = E[i][-1], E[j][0]; c = edges[j][0]; t = np.linspace(0, 1, 11)[1:-1, None]; k = .62; a, b = p0+(c-p0)*k, p1+(c-p1)*k; out.append(p0*(1-t)**3+a*3*t*(1-t)**2+b*3*t*t*(1-t)+p1*t**3)
    q = np.vstack(out); keep = np.r_[True, np.hypot(*np.diff(q, axis=0).T) > 1e-6]; return q[keep]

def dist(poly, X, closed=True):
    A = poly; B = np.roll(poly, -1, 0) if closed else poly[1:]; A = A if closed else A[:-1]; D = B-A; L = np.maximum((D*D).sum(1), 1e-18); best = np.full(len(X), 1e9); G = np.zeros((len(X), 2)); ins = np.zeros(len(X), bool)
    for c in range(0, len(X), 20000):
        x = X[c:c+20000]; R = x[:, None]-A[None]; t = np.clip((R*D[None]).sum(2)/L, 0, 1); q = R-D[None]*t[..., None]; d = (q*q).sum(2); k = d.argmin(1); i = np.arange(len(x)); best[c:c+20000] = np.sqrt(d[i, k]); G[c:c+20000] = q[i, k]
        if closed:
            y = x[:, 1:2]; up = (A[None, :, 1] > y) != (B[None, :, 1] > y); xi = A[None, :, 0]+(y-A[None, :, 1])/np.where(np.abs(D[:, 1]) < 1e-15, 1e-15, D[:, 1])[None]*D[None, :, 0]; ins[c:c+20000] = ((up & (x[:, 0:1] < xi)).sum(1) % 2) == 1
        else:
            j = k; ins[c:c+20000] = (D[j, 0]*R[i, j][:, 1]-D[j, 1]*R[i, j][:, 0]) < 0
    return np.where(ins, -best, best), G/np.maximum(best, 1e-12)[:, None]*np.where(ins, -1, 1)[:, None]

AX = {'side': ((0, 1, 0), (0, 0, 1)), 'top': ((0, 1, 0), (1, 0, 0)), 'front': ((1, 0, 0), (0, 0, 1))}
class Cut:
    """signed distance measured along the surface: below zero inside the drawn outline; where() limits it to one side of the car"""
    def __init__(s, view, pts, where=None, closed=True, raw=False, cabin=False, rear=False):
        s.view = view; s.closed = closed; s.where = where; q = np.asarray(pts, float) if raw else curve(pts, closed)
        l = warp_l(q[:, 0])-P['wheelbase']/2; s.poly = np.stack([l, q[:, 1] if raw else warp_h(q[:, 0], q[:, 1], cabin)], 1) if view == 'side' else np.stack([l, q[:, 1]*SW], 1) if view == 'top' else np.stack([q[:, 0]*SW, warp_h(3.4 if rear else -.8, q[:, 1])], 1)
        s.ax = [np.array(a, float) for a in AX[view]]
    def __call__(s, V, N):
        X = np.stack([V@s.ax[0], V@s.ax[1]], 1); f, g = dist(s.poly, X, s.closed); G = g[:, :1]*s.ax[0]+g[:, 1:]*s.ax[1]; c = np.sqrt(np.clip(1-(G*N).sum(1)**2, .06, 1)); f = f/c
        if s.where is not None: f = np.where(s.where(V, N), f, np.maximum(np.abs(f), .05))
        return f
class Off:
    def __init__(s, f, d=0, neg=False): s.f, s.d, s.neg = f, d, neg
    def __call__(s, V, N): f = s.f(V, N)+s.d; return -f if s.neg else f

# ---- triangle patches lying on a surface
class Patch:
    def __init__(s, S, V, N, T): s.S, s.V, s.N, s.T = S, V, N, T
def edges_of(T):
    e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); k = e[:, 0].astype(np.int64)*(T.max()+1)+e[:, 1]; u, i, inv = np.unique(k, return_index=True, return_inverse=True); return e[i], inv.reshape(3, -1).T
def compact(p):
    u, inv = np.unique(p.T, return_inverse=True); return Patch(p.S, p.V[u], p.N[u], inv.reshape(-1, 3))
def subdivide(p, mark, E, TE, MV, MN, plain=False):
    L = np.linalg.norm(p.V[E[:, 0]]-p.V[E[:, 1]], axis=1); long = TE[np.arange(len(TE)), L[TE].argmax(1)]
    while not plain:
        t = mark[TE].any(1); new = mark.copy(); new[long[t]] = True
        if (new == mark).all(): break
        mark = new
    ids = np.full(len(E), -1); n0 = len(p.V); k = np.flatnonzero(mark); ids[k] = n0+np.arange(len(k)); V = np.vstack([p.V, MV(k)]); N = np.vstack([p.N, MN(k)]); out = [p.T[~mark[TE].any(1)]]
    T = p.T; m = mark[TE]; I = ids[TE]
    three = m.all(1); a, b, c = T[three].T; x, y, z = I[three].T; out += [np.stack(q, 1) for q in ((a, x, z), (x, b, y), (z, y, c), (x, y, z))]
    for r in range(3):   # rotate so that the case is the same
        R = np.roll(T, -r, 1); M = np.roll(m, -r, 1); J = np.roll(I, -r, 1); one = M[:, 0] & ~M[:, 1] & ~M[:, 2]; a, b, c = R[one].T; x = J[one, 0]; out += [np.stack(q, 1) for q in ((a, x, c), (x, b, c))]
        two = M[:, 0] & M[:, 1] & ~M[:, 2]; a, b, c = R[two].T; x, y = J[two, 0], J[two, 1]; s = np.linalg.norm(V[a]-V[y], axis=1) < np.linalg.norm(V[x]-V[c], axis=1); out.append(np.stack([x, b, y], 1))
        out += [np.where(s[:, None], np.stack([a, x, y], 1), np.stack([a, x, c], 1)), np.where(s[:, None], np.stack([a, y, c], 1), np.stack([x, y, c], 1))]
    return Patch(p.S, V, N, np.concatenate(out).astype(int))
def refine(p, f=None, tol=.0006, ang=None, minl=.004, rounds=9, box=None):
    for _ in range(rounds):
        E, TE = edges_of(p.T); a, b = E.T; L = np.linalg.norm(p.V[a]-p.V[b], axis=1); cand = L > minl
        if f is not None: fa = f(p.V, p.N); reach = L*.75; cand &= (np.minimum(np.abs(fa[a]), np.abs(fa[b])) < reach) | (fa[a]*fa[b] < 0)
        if not cand.any(): break
        k = np.flatnonzero(cand); mid = (p.V[a[k]]+p.V[b[k]])/2; R, N = p.S.project(mid); c = (p.V[a[k], 0] == 0) & (p.V[b[k], 0] == 0); R[c, 0] = 0
        if f is None:
            err = np.linalg.norm(R-mid, axis=1); n = p.N[a[k]]+p.N[b[k]]; n /= np.linalg.norm(n, axis=1, keepdims=True); bad = (err > tol) | ((n*N).sum(1) < np.cos(np.radians(ang or 1.2)))
        else:
            fm = f(R, N); lin = (fa[a[k]]+fa[b[k]])/2; near = np.minimum(np.abs(fm), np.abs(lin)) < L[k]*.5; bad = (np.abs(fm-lin) > tol) & near
        if not bad.any(): break
        mark = np.zeros(len(E), bool); mark[k[bad]] = True; pos = np.zeros((len(E), 3)); nor = np.zeros((len(E), 3)); pos[k] = R; nor[k] = N; done = np.zeros(len(E), bool); done[k] = True
        def ensure(q):
            r = q[~done[q]]
            if len(r):
                R2, N2 = p.S.project((p.V[a[r]]+p.V[b[r]])/2); c = (p.V[a[r], 0] == 0) & (p.V[b[r], 0] == 0); R2[c, 0] = 0; pos[r] = R2; nor[r] = N2; done[r] = True
        p = subdivide(p, mark, E, TE, lambda q: (ensure(q), pos[q])[1], lambda q: nor[q])
    return p
def boundary(T):
    E, TE = edges_of(T); c = np.bincount(TE.ravel(), minlength=len(E)); e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); return e[c[TE.T.ravel()] == 1]
def cut(p, f, tol=.0005, snap=.22, fine=True):
    """keep f < 0; the new edge lies exactly on f = 0"""
    if len(p.T) == 0: return p
    if VERBOSE: import time, sys; t_, n_ = time.time(), len(p.T)
    if fine: p = refine(p, f, tol, None, .010, 5)
    if VERBOSE: print(f'  cut {n_} -> {len(p.T)} {time.time()-t_:.1f} s line {sys._getframe(1).f_lineno}', flush=True)
    V, N, T = p.V.copy(), p.N.copy(), p.T; F = f(V, N); F[np.abs(F) < 1e-7] = 0
    if (F < 0).all(): return p
    if (F >= 0).all(): return Patch(p.S, V[:0], N[:0], T[:0])
    be = np.zeros(len(V), bool); B = boundary(T); be[B.ravel()] = True; bset = set(map(tuple, np.sort(B, 1).tolist()))
    def root(a, b):
        t0, t1 = np.zeros(len(a)), np.ones(len(a)); fa, fb = F[a].copy(), F[b].copy(); A, C = V[a], V[b]; cen = (A[:, 0] == 0) & (C[:, 0] == 0)
        for _ in range(5):
            t = np.clip(t0-fa*(t1-t0)/(fb-fa), t0+(t1-t0)*.02, t1-(t1-t0)*.02); X, M = p.S.project(A+(C-A)*t[:, None]); X[cen, 0] = 0; g = f(X, M); s = g*fa > 0; t0, fa = np.where(s, t, t0), np.where(s, g, fa); t1, fb = np.where(s, t1, t), np.where(s, fb, g)
        return t, X, M
    E, TE = edges_of(T); x = np.flatnonzero(F[E[:, 0]]*F[E[:, 1]] < 0)
    if len(x):   # move vertices that nearly lie on the curve
        a, b = E[x].T; t, X, M = root(a, b); best = {}
        for i in range(len(x)):
            for v, s, o in ((a[i], t[i], b[i]), (b[i], 1-t[i], a[i])):
                if s < snap and (not be[v] or (min(v, o), max(v, o)) in bset) and s < best.get(v, (9,))[0]: best[v] = (s, i)
        for v, (s, i) in best.items(): V[v] = X[i]; N[v] = M[i]; F[v] = 0
    x = np.flatnonzero(F[E[:, 0]]*F[E[:, 1]] < 0); ids = np.full(len(E), -1)
    if len(x): t, X, M = root(*E[x].T); ids[x] = len(V)+np.arange(len(x)); V = np.vstack([V, X]); N = np.vstack([N, M]); F = np.r_[F, np.zeros(len(x))]
    s = np.sign(F[T]); keep = (s <= 0).all(1) & (s < 0).any(1); out = [T[keep]]; mix = np.flatnonzero((s < 0).any(1) & (s > 0).any(1)); add = []
    for i in mix:
        poly = []
        for k in range(3):
            v = T[i, k]
            if F[v] <= 0: poly.append(v)
            e = ids[TE[i, k]]
            if e >= 0: poly.append(e)
        if len(poly) == 3: add.append(poly)
        elif len(poly) == 4:
            a, b, c, d = poly
            if np.linalg.norm(V[a]-V[c]) < np.linalg.norm(V[b]-V[d]): add += [[a, b, c], [a, c, d]]
            else: add += [[a, b, d], [b, c, d]]
    T = np.concatenate(out+([np.array(add)] if add else [])); area = np.linalg.norm(np.cross(V[T[:, 1]]-V[T[:, 0]], V[T[:, 2]]-V[T[:, 0]]), axis=1); return compact(Patch(p.S, V, N, T[area > 1e-10]))

def loops(p, skip=None):
    """chains of open edges, without those on the middle plane"""
    B = boundary(p.T); c = (p.V[B[:, 0], 0] == 0) & (p.V[B[:, 1], 0] == 0)
    if skip is not None: c |= skip(p.V[B].mean(1), (p.N[B[:, 0]]+p.N[B[:, 1]])/2)
    B = B[~c]; nxt = {}
    for a, b in B.tolist(): nxt.setdefault(a, []).append(b)
    indeg = np.bincount(B[:, 1], minlength=len(p.V)) if len(B) else []; out = []; starts = [a for a in nxt if indeg[a] == 0]+list(nxt)
    for a in starts:
        while nxt.get(a):
            L = [a]
            while nxt.get(L[-1]):
                L.append(nxt[L[-1]].pop())
                if L[-1] == a: break
            out.append((np.array(L[:-1]) if L[-1] == a else np.array(L), L[-1] == a))
    return [o for o in out if len(o[0]) > 1]
def rolled(p, r=.0022, depth=.012, steps=2, skip=None, special=(), src=None, flange=None):
    """fold the edge of the panel inwards: a quarter round and then a flange; special = (cut, radius, depth) for edges that lie on that cut"""
    V, N, T = [p.V], [p.N], [p.T]; n = len(p.V)
    if r < .0005: return p.V, p.N, p.T
    for L, closed in loops(p, skip):
        v, m = p.V[L], p.N[L]; q = np.roll(v, -1, 0)-v; q = q if closed else np.vstack([q[:-1], q[-2:-1]]); prev = np.roll(q, 1, 0)
        if not closed: prev[0] = q[0]
        b0 = np.cross(q, m); b1 = np.cross(prev, m); b0 /= np.maximum(np.linalg.norm(b0, axis=1, keepdims=True), 1e-12); b1 /= np.maximum(np.linalg.norm(b1, axis=1, keepdims=True), 1e-12); b = b0+b1; ln = np.linalg.norm(b, axis=1, keepdims=True); b /= np.maximum(ln, 1e-9); mit = np.minimum(1/np.maximum(ln/2, .5), 1.6)
        b[v[:, 0] == 0, 0] = 0; m = m.copy(); rows = []; rr = np.full((len(L), 1), r); dd = np.full((len(L), 1), depth)
        free = np.ones(len(L), bool)
        for f, r2, d2 in special: on = np.abs(f(v, m)) < .0065; rr[on] = r2; dd[on] = d2; free[on] = False
        for k in range(1, steps+1): a = k/steps*np.pi/2; rows.append((v+b*mit*rr*np.sin(a)-m*rr*(1-np.cos(a)), m*np.cos(a)+b*np.sin(a)))
        if (dd > rr*1.02).any(): rows.append((v+b*mit*rr-m*dd, b))
        base = L; k = len(L); e = np.arange(k if closed else k-1); f = (e+1) % k
        for R, M in rows: src is not None and src.append(L); V.append(R); N.append(M); idx = n+np.arange(k); T += [np.stack([base[f], base[e], idx[e]], 1), np.stack([base[f], idx[e], idx[f]], 1)]; base = idx; n += k
        if flange is not None and len(rows) > steps: q_ = free[e] & free[f]; flange += [T[-2][q_], T[-1][q_]]; T[-2], T[-1] = T[-2][~q_], T[-1][~q_]   # the wall of the gap, for a dark material
    return np.vstack(V), np.vstack(N), np.concatenate(T)

def wall(p, d0, d1, skip=None):
    """the inside of an opening: a strip along the outline from d0 to d1 below the skin, seen from within"""
    V, N, T, n = [], [], [], 0
    for L, closed in loops(p, skip):
        v, m = p.V[L], p.N[L]; q = np.roll(v, -1, 0)-np.roll(v, 1, 0)
        if not closed: q[0] = v[1]-v[0]; q[-1] = v[-1]-v[-2]
        b = -np.cross(q, m); b /= np.maximum(np.linalg.norm(b, axis=1, keepdims=True), 1e-9); k = len(L); V += [v-m*d0, v-m*d1]; N += [b, b]; e = np.arange(k if closed else k-1); f = (e+1) % k; T += [np.stack([n+f, n+k+e, n+e], 1), np.stack([n+f, n+k+f, n+k+e], 1)]; n += 2*k
    return np.vstack(V), np.vstack(N), np.concatenate(T)

def insert(p, fn, ang=2.0, snap=.2, F=None, info=None):
    """lay mesh edges along fn = 0 where the surface turns there"""
    F = fn(p.V) if F is None else F; a, b, c = p.T.T; hot = (F[a]*F[b] < 0) | (F[b]*F[c] < 0)
    if not (hot & ((p.N[a]*p.N[b]).sum(1) < np.cos(np.radians(ang))) | hot & ((p.N[c]*p.N[b]).sum(1) < np.cos(np.radians(ang))) | hot & ((p.N[a]*p.N[c]).sum(1) < np.cos(np.radians(ang)))).any(): return p
    E, TE = edges_of(p.T); a, b = E.T; turn = (p.N[a]*p.N[b]).sum(1) < np.cos(np.radians(ang)); x = np.flatnonzero((F[a]*F[b] < 0) & turn & np.isfinite(F[a]+F[b]))
    if not len(x): return p
    be = np.zeros(len(p.V), bool); be[boundary(p.T).ravel()] = True; be |= p.V[:, 0] < 1e-6; V, N = p.V.copy(), p.N.copy(); a, b = E[x].T; t0, t1 = np.zeros(len(x)), np.ones(len(x)); fa, fb = F[a].copy(), F[b].copy(); cen = (V[a, 0] == 0) & (V[b, 0] == 0)
    for _ in range(5):
        t = np.clip(t0-fa*(t1-t0)/(fb-fa), t0+(t1-t0)*.03, t1-(t1-t0)*.03); X, M = p.S.project(V[a]+(V[b]-V[a])*t[:, None]); X[cen, 0] = 0; g = fn(X); s = g*fa > 0; t0, fa = np.where(s, t, t0), np.where(s, g, fa); t1, fb = np.where(s, t1, t), np.where(s, fb, g)
    moved = {}
    for i in range(len(x)):
        for v, s in ((a[i], t[i]), (b[i], 1-t[i])):
            if s < snap and not be[v] and s < moved.get(v, (9,))[0]: moved[v] = (s, i)
    for v, (s, i) in moved.items(): V[v] = X[i]; N[v] = M[i]
    keep = np.array([not (a[i] in moved or b[i] in moved) for i in range(len(x))], bool); mark = np.zeros(len(E), bool); mark[x[keep]] = True; pos, nor = np.zeros((len(E), 3)), np.zeros((len(E), 3)); pos[x], nor[x] = X, M
    if info is not None: info.append((np.array(list(moved)), np.flatnonzero(mark)))
    q = subdivide(Patch(p.S, V, N, p.T), mark, E, TE, lambda k: pos[k], lambda k: nor[k], True); n = np.cross(q.V[q.T[:, 1]]-q.V[q.T[:, 0]], q.V[q.T[:, 2]]-q.V[q.T[:, 0]]); return Patch(q.S, q.V, q.N, q.T[np.linalg.norm(n, axis=1) > 1e-9])
def weld_flips(p, rounds=3):
    """swap the diagonal of neighbouring triangles where the other one follows the surface better"""
    for _ in range(rounds):
        T = p.T; E, TE = edges_of(T); own = np.full((len(E), 2), -1); order = np.argsort(TE.ravel(), kind='stable'); e = TE.ravel()[order]; f = order//3; first = np.r_[True, e[1:] != e[:-1]]; own[e[first], 0] = f[first]; own[e[~first], 1] = f[~first]; k = np.flatnonzero(own[:, 1] >= 0); f, g = own[k].T; a, b = E[k].T
        c = T[f].sum(1)-a-b; d = T[g].sum(1)-a-b; V, N = p.V, p.N; dev = lambda i, j: np.linalg.norm(V[i]-V[j], axis=1)*(.15+np.sqrt(np.maximum(0, 2-2*(N[i]*N[j]).sum(1))))
        gain = dev(a, b)-dev(c, d)*1.08; flat = lambda i, j, q: np.cross(V[j]-V[i], V[q]-V[i]); n1, n2 = flat(a, d, c), flat(b, c, d); mn = N[a]+N[b]; l1, l2 = np.linalg.norm(n1, axis=1), np.linalg.norm(n2, axis=1); s = np.sign((np.cross(V[T[f][:, 1]]-V[T[f][:, 0]], V[T[f][:, 2]]-V[T[f][:, 0]])*mn).sum(1))
        n1s, n2s = (n1*mn).sum(1), (n2*mn).sum(1); area = l1+l2; long = np.maximum(np.linalg.norm(V[c]-V[d], axis=1), 1e-9); ok = (gain > 0) & (n1s*n2s > 0) & (np.minimum(l1, l2) > .08*long**2*.5) & (np.minimum(np.abs(n1s)/np.maximum(l1, 1e-12), np.abs(n2s)/np.maximum(l2, 1e-12)) > 1.6)
        used = np.zeros(len(T), bool); T = T.copy(); m = 0
        for i in np.flatnonzero(ok)[np.argsort(-gain[ok])]:
            if used[f[i]] or used[g[i]]: continue
            used[f[i]] = used[g[i]] = True; q = [[a[i], d[i], c[i]], [b[i], c[i], d[i]]]; o = T[f[i]].tolist(); j = o.index(a[i])
            if n1s[i] < 0: q = [r[::-1] for r in q]
            T[f[i]], T[g[i]] = q; m += 1
        p = Patch(p.S, p.V, p.N, T)
        if m < 20: break
    return p

VERBOSE = 0
def quality(V, N, T):
    """1 for a good triangle, near 0 for a sliver, negative when it is turned over"""
    a, b, c = V[T[..., 0]], V[T[..., 1]], V[T[..., 2]]; n = np.cross(b-a, c-a); m = N[T].sum(-2); e = np.maximum(np.maximum(((b-a)**2).sum(-1), ((c-b)**2).sum(-1)), ((a-c)**2).sum(-1)); return (n*m).sum(-1)/np.maximum(np.linalg.norm(m, axis=-1), 1e-9)/np.maximum(e, 1e-12)
def collapse(V, N, T, cand, stay, floor=.03):
    """merge the first vertex of every pair into the second where the triangles stay sound; stay = vertices that must not vanish"""
    T = T.copy(); live = np.ones(len(T), bool); inc = {}; need = set(); [need.update(c) for c in cand]
    ring = np.isin(T, np.fromiter(need, int)).any(1) if need else np.zeros(len(T), bool)
    for f in np.flatnonzero(ring):
        for v in T[f].tolist(): inc.setdefault(v, set()).add(int(f))
    gone = {}; m = 0
    for u, v in cand:
        if u in gone or v in gone or stay[u] or u not in inc or v not in inc: continue
        fu = [f for f in inc[u] if live[f]]; fv = {f for f in inc[v] if live[f]}; both = [f for f in fu if f in fv]; rest = [f for f in fu if f not in fv]
        if not both or not rest: continue
        nu = set(T[fu].ravel().tolist())-{u}; nv = set(T[list(fv)].ravel().tolist())-{v}
        if len((nu & nv)-{u, v}) != len(both): continue
        t = T[rest]; old = quality(V, N, t).min(); t = np.where(t == u, v, t)
        if quality(V, N, t).min() < min(floor, old): continue
        T[rest] = t; live[both] = False; gone[u] = v; m += 1
        for f in rest: inc[v].add(f)
        for w in nu:   # rings of the neighbours are only complete where they were collected
            if w in inc: inc[w] = {f for f in inc[w] if live[f]}
    return T[live], m
def tidy(S, V, N, T, lock, rounds=3, low=.12):
    for r in range(rounds):
        rim = np.zeros(len(V), bool); rim[boundary(T).ravel()] = True; stay = lock | rim | (V[:, 0] == 0); bt = T[quality(V, N, T) < .06]; cand = []
        for t in bt.tolist():
            e = sorted(((t[i], t[(i+1) % 3]) for i in range(3)), key=lambda e: np.sum((V[e[0]]-V[e[1]])**2))
            for u, v in e[:2]: cand += [(u, v)] if not stay[u] else [(v, u)] if not stay[v] else []
        if cand: T, _ = collapse(V, N, T, cand, stay)
        q0 = quality(V, N, T); bad = q0 < low
        if not bad.any(): break
        E, TE = edges_of(T); own = np.full((len(E), 2), -1); o = np.argsort(TE.ravel(), kind='stable'); e = TE.ravel()[o]; f = o//3; first = np.r_[True, e[1:] != e[:-1]]; own[e[first], 0] = f[first]; own[e[~first], 1] = f[~first]; k = np.flatnonzero((own[:, 1] >= 0) & (bad[own[:, 0]] | bad[own[:, 1]]) & ~lock[E].all(1)); f, g = own[k].T; a, b = E[k].T; c, d = T[f].sum(1)-a-b, T[g].sum(1)-a-b
        i = np.argmax(T[f] == a[:, None], 1); fw = T[f][np.arange(len(f)), (i+1) % 3] == b; t1 = np.where(fw[:, None], np.stack([a, d, c], 1), np.stack([a, c, d], 1)); t2 = np.where(fw[:, None], np.stack([b, c, d], 1), np.stack([b, d, c], 1)); new = np.minimum(quality(V, N, t1), quality(V, N, t2)); gain = new-np.minimum(q0[f], q0[g]); used = np.zeros(len(T), bool); T = T.copy()
        for j in np.argsort(-gain):
            if gain[j] < .02: break
            if used[f[j]] or used[g[j]] or c[j] == d[j]: continue
            used[f[j]] = used[g[j]] = True; T[f[j]], T[g[j]] = t1[j], t2[j]
        q0 = quality(V, N, T); near = np.zeros(len(V), bool); near[T[(q0 < low*2)].ravel()] = True; near[T[near[T].any(1)].ravel()] = True; free = near & ~lock & (V[:, 0] > 0); free[boundary(T).ravel()] = False; z = np.flatnonzero(free)
        if len(z):
            E, _ = edges_of(T); s = np.zeros_like(V); np.add.at(s, E[:, 0], V[E[:, 1]]); np.add.at(s, E[:, 1], V[E[:, 0]]); cn = np.bincount(E.ravel(), minlength=len(V)); W, M = S.project(V[z]+(s[z]/cn[z, None]-V[z])*.7); V = V.copy(); N = N.copy(); V[z], N[z] = W, M
    return V, N, T
def bevels(p, kmax=.034, minturn=7., snap=.36, near_=.014):
    """every sharp blend of the form gets a strip of its own: the nearest vertices move onto its middle line, the mesh is opened there and two rows are laid in at +-0.75 of the blend width"""
    S = p.S; V, N, T = p.V.copy(), p.N.copy(), p.T.copy(); D, Kk = S.taps(V); lock = np.zeros(len(V), bool); role = np.zeros(len(V), int); cos = np.cos(np.radians(minturn)); bad = 0
    def offset(X, i, c, cen):
        q = X.copy()
        for _ in range(4):
            d, k = S.taps(q); g = np.stack([S.taps(q+np.eye(3)[a]*2e-4)[0][:, i]-d[:, i] for a in range(3)], 1)/2e-4; gn = S.grad(q); n = gn/np.maximum(np.linalg.norm(gn, axis=1, keepdims=True), 1e-9); g -= n*(g*n).sum(1)[:, None]; st = (c*k[:, i]-d[:, i])[:, None]*g/np.maximum((g*g).sum(1), .05)[:, None]; q = q+st*np.minimum(1, .03/np.maximum(np.linalg.norm(st, axis=1), 1e-9))[:, None]; q[cen, 0] = 0; f = S.f(q); gn = S.grad(q); q = q-f[:, None]*gn/np.maximum((gn*gn).sum(1), .25)[:, None]
        q, n = S.project(q); q[cen, 0] = 0
        return q, n
    for i in range(D.shape[1]):
        d = np.where(Kk[:, i] < kmax, D[:, i], np.nan)
        if np.isnan(d).all() or np.nanmin(d) >= 0 or np.nanmax(d) <= 0: continue
        E, TE = edges_of(T); a, b = E.T; x = np.flatnonzero(d[a]*d[b] < 0)
        if not len(x): continue
        a, b = E[x].T; t0, t1 = np.zeros(len(x)), np.ones(len(x)); fa, fb = d[a].copy(), d[b].copy(); cen = (V[a, 0] == 0) & (V[b, 0] == 0)
        for _ in range(7):
            t = np.clip(t0-fa*(t1-t0)/(fb-fa), t0+(t1-t0)*.04, t1-(t1-t0)*.04); X, M = S.project(V[a]+(V[b]-V[a])*t[:, None]); X[cen, 0] = 0; g = S.taps(X)[0][:, i]; s = g*fa > 0; t0, fa = np.where(s, t, t0), np.where(s, g, fa); t1, fb = np.where(s, t1, t), np.where(s, fb, g)
        far_ = np.abs(S.taps(X)[0][:, i]) > .0004
        if far_.any(): X2, M2 = offset(offset(offset(X[far_], i, 0, cen[far_])[0], i, 0, cen[far_])[0], i, 0, cen[far_]); ok_ = np.linalg.norm(X2-X[far_], axis=1) < .09; q_ = np.flatnonzero(far_)[ok_]; X[q_], M[q_] = X2[ok_], M2[ok_]
        L, NL = offset(X, i, -.75, cen); R, NR = offset(X, i, .75, cen); on = ((NL*NR).sum(1) < cos) & (np.abs(S.taps(X)[0][:, i]) < .002) & (np.linalg.norm(L-X, axis=1) < .06) & (np.linalg.norm(R-X, axis=1) < .06)
        if VERBOSE: print(i, 'where', X.mean(0).round(2)+[0, 1.35, 0], 'cross', len(on), 'turn', ((NL*NR).sum(1) < cos).sum(), 'zero', (np.abs(S.taps(X)[0][:, i]) < .002).sum(), 'near', ((np.linalg.norm(L-X, axis=1) < .06) & (np.linalg.norm(R-X, axis=1) < .06)).sum(), 'on', on.sum())
        if not on.any(): continue
        x, a, b, t, X, M = x[on], a[on], b[on], t[on], X[on], M[on]; fixed = lock.copy(); fixed[boundary(T).ravel()] = True; fixed |= V[:, 0] == 0; moved = {}
        for q in range(len(x)):
            for v, s in ((a[q], t[q]), (b[q], 1-t[q])):
                if s < snap and not fixed[v] and s < moved.get(v, (9,))[0]: moved[v] = (s, q)
        for v, (s, q) in moved.items(): V[v] = X[q]; N[v] = M[q]
        keep = np.array([a[q] not in moved and b[q] not in moved for q in range(len(x))], bool); mark = np.zeros(len(E), bool); mark[x[keep]] = True; pos, nor = np.zeros((len(E), 3)), np.zeros((len(E), 3)); pos[x], nor[x] = X, M; n0 = len(V); q = subdivide(Patch(S, V, N, T), mark, E, TE, lambda k: pos[k], lambda k: nor[k], True); V, N, T = q.V, q.N, q.T
        Zc = np.zeros(len(V), bool); Zc[list(moved)] = True; Zc[n0:] = True; E, _ = edges_of(T); ln = np.linalg.norm(V[E[:, 0]]-V[E[:, 1]], axis=1); rim = np.zeros(len(V), bool); rim[boundary(T).ravel()] = True; lk = np.r_[lock, np.zeros(len(V)-len(lock), bool)] | rim | (V[:, 0] == 0); k = np.flatnonzero(Zc[E].all(1) & (ln < near_)); T, _ = collapse(V, N, T, [(u, v) if not lk[u] else (v, u) for u, v in E[k[np.argsort(ln[k])]].tolist()], lk, -.2)
        ar = np.linalg.norm(np.cross(V[T[:, 1]]-V[T[:, 0]], V[T[:, 2]]-V[T[:, 0]]), axis=1); T = T[ar > 1e-12]; m = len(V)-n0; lock = np.r_[lock, np.zeros(m, bool)]; role = np.r_[role, np.zeros(m, int)]; Z = Zc & (np.bincount(T.ravel(), minlength=len(V)) > 0); dd, kk = S.taps(V); dv = np.where(Z, 0, dd[:, i]); near = Z[T].any(1); sg = np.zeros(len(T)); sg[near] = np.sign(dv[T[near]].sum(1)); z = near & (sg == 0)
        if z.any(): sg[z] = np.sign(S.taps(S.project(V[T[z]].mean(1))[0])[0][:, i]); sg[z & (sg == 0)] = 1
        rim = np.zeros(len(V), bool); rim[boundary(T).ravel()] = True; ring = np.zeros(len(V), bool); ring[T[Z[T].any(1)].ravel()] = True; kn = np.maximum(kk[:, i], 1e-6); pu = np.flatnonzero(ring & ~Z & ~lock & ~rim & (V[:, 0] > 0) & (np.abs(dd[:, i]) < 1.15*kn) & (kk[:, i] < kmax))
        if len(pu):   # neighbours make room for the strip
            for sd in (-1, 1):
                q = pu[np.sign(dd[pu, i]) == sd]
                if len(q): W, M = offset(V[q], i, 1.35*sd, np.zeros(len(q), bool)); go = np.linalg.norm(W-V[q], axis=1) < .05; V[q[go]], N[q[go]] = W[go], M[go]
            dd, kk = S.taps(V); dv = np.where(Z, 0, dd[:, i]); sg[near] = np.sign(dv[T[near]].sum(1))
        E, TE = edges_of(T); own = np.full((len(E), 2), -1); o = np.argsort(TE.ravel(), kind='stable'); e = TE.ravel()[o]; f = o//3; first = np.r_[True, e[1:] != e[:-1]]; own[e[first], 0] = f[first]; own[e[~first], 1] = f[~first]; two = own[:, 1] >= 0; chg = two & (sg[own[:, 0]]*sg[np.maximum(own[:, 1], 0)] < 0); line = chg & Z[E].all(1); cl, cc = np.bincount(E[line].ravel(), minlength=len(V)), np.bincount(E[chg].ravel(), minlength=len(V)); rim = np.zeros(len(V), bool); rim[boundary(T).ravel()] = True
        zi = np.flatnonzero(Z); cen = V[zi, 0] == 0; L, NL = offset(V[zi], i, -.75, cen); R, NR = offset(V[zi], i, .75, cen); turn = np.zeros(len(V), bool); turn[zi] = ((NL*NR).sum(1) < cos) & (np.linalg.norm(L-V[zi], axis=1) < .05) & (np.linalg.norm(R-V[zi], axis=1) < .05); dup = Z & turn & ~lock & (cl == cc) & ((cl == 2) | ((cl == 1) & rim)); idx = np.full(len(V), -1); idx[zi] = np.arange(len(zi)); dz = np.flatnonzero(dup); n1 = len(V); Li, Ri = np.arange(n1), np.arange(n1); Li[dz] = n1+np.arange(len(dz)); Ri[dz] = n1+len(dz)+np.arange(len(dz)); j = idx[dz]; V = np.vstack([V, L[j], R[j]]); N = np.vstack([N, NL[j], NR[j]]); T0 = T.copy(); T = np.where((sg < 0)[:, None], Li[T0], np.where((sg > 0)[:, None], Ri[T0], T0)); strips = []
        for e_ in np.flatnonzero(line):
            f1, f2 = own[e_]; f1 = f1 if sg[f1] < 0 else f2; tr = T0[f1].tolist(); u, v = E[e_].tolist(); k = tr.index(u); a_, b_ = (u, v) if tr[(k+1) % 3] == v else (v, u)
            for q in ((Li[b_], Li[a_], a_), (Li[b_], a_, b_), (b_, a_, Ri[a_]), (b_, Ri[a_], Ri[b_])):
                if len(set(q)) == 3: strips.append(q)
        if strips: T = np.vstack([T, np.array(strips)])
        T = T.astype(int); sl = np.ones(2*len(dz)); full_ = V[n1:].copy(); mid_ = np.vstack([V[dz], V[dz]])   # a strip narrows where the next line is too close
        for _ in range(7):
            w_ = quality(V, N, T) < .004; hit = np.unique(T[w_]); own2 = np.zeros(len(V), bool); own2[hit] = True; h = own2[n1:].copy(); cz = own2[dz]; near2 = np.zeros(2*len(dz), bool)
            for q_ in (0, 1): near2[q_*len(dz):(q_+1)*len(dz)] = cz & ~h[:len(dz)] & ~h[len(dz):]
            h |= near2
            if not h.any(): break
            sl[h] *= .5; z = np.flatnonzero(h); W, M = S.project(mid_[z]+(full_[z]-mid_[z])*sl[z, None]); c0 = mid_[z, 0] == 0; W[c0, 0] = 0; V[n1+z], N[n1+z] = W, M
        T = T.astype(int); V, N, T = tidy(S, V, N, T, np.r_[lock | Z, np.ones(2*len(dz), bool)])
        if VERBOSE: fl = lambda T_: ((np.cross(V[T_[:, 1]]-V[T_[:, 0]], V[T_[:, 2]]-V[T_[:, 0]])*N[T_].sum(1)).sum(1) < 0).sum(); print(i, 'width', round(float(np.median(Kk[np.isfinite(d) & (np.abs(np.nan_to_num(d, nan=9)) < .05), i])), 4), 'line', line.sum(), 'on', Z.sum(), 'open', len(dz), 'wrong before', fl(T0), 'after', fl(T), 'slivers', (quality(V, N, T) < .05).sum(), 'strips', len(strips), flush=True)
        lock = np.r_[lock | Z, np.ones(2*len(dz), bool)]; role = np.r_[np.where(Z, 4*i+1, role), np.full(len(dz), 4*i+2), np.full(len(dz), 4*i+3)]; D, Kk = S.taps(V)
    p = Patch(S, V, N, T.astype(int)); p.role = role; return p
def polish(p, tol, ang, minl, rounds=6):
    """split edges until the normals between them are right; not across the narrow strips of the bevels"""
    for _ in range(rounds):
        E, TE = edges_of(p.T); a, b = E.T; ln = np.linalg.norm(p.V[a]-p.V[b], axis=1); ra, rb = p.role[a], p.role[b]; ok = (ln > minl) & ~((ra//4 == rb//4) & (ra != rb) & (ra > 0) & (rb > 0)); k = np.flatnonzero(ok)
        if not len(k): break
        mid = (p.V[a[k]]+p.V[b[k]])/2; R, N = p.S.project(mid); c = (p.V[a[k], 0] == 0) & (p.V[b[k], 0] == 0); R[c, 0] = 0; n = p.N[a[k]]+p.N[b[k]]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); bad = (np.linalg.norm(R-mid, axis=1) > tol) | ((n*N).sum(1) < np.cos(np.radians(ang)))
        if not bad.any(): break
        slot = np.full(len(E), -1); slot[k] = np.arange(len(k)); V2, N2 = np.vstack([p.V, R]), np.vstack([p.N, N]); q0 = quality(p.V, p.N, p.T)   # no split that would turn a triangle over
        for r_ in range(3):
            e_ = slot[TE[:, r_]]; f_ = np.flatnonzero((e_ >= 0) & (q0 > .003)); f_ = f_[bad[e_[f_]]]; u, v, w = p.T[f_, r_], p.T[f_, (r_+1) % 3], p.T[f_, (r_+2) % 3]; m_ = len(p.V)+e_[f_]; worst = np.minimum(quality(V2, N2, np.stack([u, m_, w], 1)), quality(V2, N2, np.stack([m_, v, w], 1))); bad[e_[f_[worst < .003]]] = False
        if not bad.any(): break
        mark = np.zeros(len(E), bool); mark[k[bad]] = True; pos, nor, done = np.zeros((len(E), 3)), np.zeros((len(E), 3)), np.zeros(len(E), bool); pos[k], nor[k], done[k] = R, N, True; r = np.flatnonzero(~done)
        if len(r): R, N = p.S.project((p.V[a[r]]+p.V[b[r]])/2); c = (p.V[a[r], 0] == 0) & (p.V[b[r], 0] == 0); R[c, 0] = 0; pos[r], nor[r] = R, N
        used = []; q = subdivide(p, mark, E, TE, lambda k: (used.append(k), pos[k])[1], lambda k: nor[k]); u = used[0]; q.role = np.r_[p.role, np.where(ra[u] == rb[u], ra[u], 0)]; V, N, T = tidy(q.S, q.V, q.N, q.T, q.role > 0, 1, .05); r_ = q.role; p = Patch(q.S, V, N, T); p.role = r_
    return p
def heal(p, tol, ang, minl, rounds=4):
    """where the mesh is folded or leans away from the surface: even the vertices out on the surface, turn edges, split again"""
    for k in range(rounds):
        g = np.cross(p.V[p.T[:, 1]]-p.V[p.T[:, 0]], p.V[p.T[:, 2]]-p.V[p.T[:, 0]]); n = np.linalg.norm(g, axis=1); q = (g*p.N[p.T].sum(1)).sum(1)/np.maximum(n, 1e-12)/3; bad = (q < .62) & (n > 2e-6)
        if not bad.any(): break
        on = np.zeros(len(p.V), bool); on[p.T[bad]] = True
        for _ in range(2): on[p.T[on[p.T].any(1)]] = True
        on[boundary(p.T).ravel()] = False; on[p.V[:, 0] == 0] = False; E, _ = edges_of(p.T); c = np.bincount(E.ravel(), minlength=len(p.V)); V, N = p.V.copy(), p.N.copy(); i = np.flatnonzero(on & (c > 0))
        for _ in range(8):
            S = np.zeros_like(V); np.add.at(S, E[:, 0], V[E[:, 1]]); np.add.at(S, E[:, 1], V[E[:, 0]]); V[i], N[i] = p.S.project(V[i]+(S[i]/c[i, None]-V[i])*.6)
        r = p.role.copy(); r[i] = 0; V, N, T = tidy(p.S, V, N, p.T, r > 0, 2, .05); p = Patch(p.S, V, N, T); p.role = r
        p = polish(p, tol, ang, minl, 3); print('heal', int(bad.sum()), 'triangles', len(p.T), flush=True)
    return p
_lib = None
def thin(p, tol=.0004, rtol=.00015, ang=1.2, maxl=.14):
    """fewer triangles with a bounded error: vertices are dropped, never moved (thin.c)"""
    global _lib; import ctypes, os, subprocess
    if len(p.T) < 8: return p
    if _lib is None:
        d = os.path.dirname(os.path.abspath(__file__)); f, so = os.path.join(d, 'thin.c'), os.path.join(d, '../out/thin.so')
        if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(f): subprocess.check_call(['gcc', '-O2', '-shared', '-fPIC', '-o', so, f, '-lm'])
        _lib = ctypes.CDLL(so)
    p = compact(p); V, N = np.ascontiguousarray(p.V, float).copy(), np.ascontiguousarray(p.N, float).copy(); T = np.ascontiguousarray(p.T, np.int32).copy(); r = np.zeros(len(V), np.int8); r[boundary(p.T).ravel()] = 1; o = np.zeros(len(T), np.int8); q = lambda a: a.ctypes.data_as(ctypes.c_void_p); D = ctypes.c_double
    _lib.thin(q(V), q(N), len(V), q(T), len(T), q(r), D(tol), D(rtol), D(np.radians(ang)), D(maxl), q(o)); return compact(Patch(p.S, V, N, T[o > 0].astype(int)))
