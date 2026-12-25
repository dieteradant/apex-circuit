"""The master form as something the cutting tools can work on: exact projection, exact normals, a regular quad grid as start, mesh edges along the feature lines.
Blender space: x = w (right half, x >= 0), y = l - wheelbase/2 (nose at -y), z = h."""
import numpy as np, form
from params import *
def spline(x, y, q):
    x = np.asarray(x, float); y = np.asarray(y, float); n = len(x); h = np.diff(x); A = np.zeros((n, n)); r = np.zeros(n); A[0, 0] = A[-1, -1] = 1
    for i in range(1, n-1): A[i, i-1], A[i, i], A[i, i+1] = h[i-1], 2*(h[i-1]+h[i]), h[i]; r[i] = 3*((y[i+1]-y[i])/h[i]-(y[i]-y[i-1])/h[i-1])
    c = np.linalg.solve(A, r); d = np.diff(c)/(3*h); b = np.diff(y)/h-h*(2*c[:-1]+c[1:])/3; q = np.asarray(q, float); k = np.clip(np.searchsorted(x, q)-1, 0, n-2); t = q-x[k]; return y[k]+b[k]*t+c[k]*t*t+d[k]*t**3
def vnormals(V, F):
    n = np.zeros_like(V); d = np.cross(V[F[:, 2]]-V[F[:, 0]], V[F[:, 3 % F.shape[1]]]-V[F[:, 1]]) if F.shape[1] == 4 else np.cross(V[F[:, 1]]-V[F[:, 0]], V[F[:, 2]]-V[F[:, 0]])
    for k in range(F.shape[1]):
        for a in range(3): n[:, a] += np.bincount(F[:, k], d[:, a], len(V))
    return n/np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
def cached(key):
    """file in out/ named after everything that decides the content"""
    import hashlib, os; d = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../out'); os.makedirs(d, exist_ok=True); return os.path.join(d, hashlib.md5(repr(key).encode()).hexdigest()[:14]+'.npz')
def source(*names):
    import os; return [open(os.path.join(os.path.dirname(os.path.abspath(__file__)), n)).read() for n in names]
class Skin:
    def __init__(s, spec=None, mesh=True):
        import os, presets; s.F = form.Form(spec or SPEC); s.wb = s.F.p['wheelbase']/2; s.key = sorted((k, str(v)) for k, v in s.F.p.items() if k in presets.SHAPE)
        if not mesh: return
        f = cached(('start', s.key, source('form.py', 'skin.py')))
        if os.path.exists(f): q = np.load(f); s.base, s.quads, s.N0, s.okay = q['V'], q['Q'], q['N'], True
        else: s.base, s.quads = s.start(); np.savez(f, V=s.base, Q=s.quads, N=s.N0)
    lwh = lambda s, V: (V[:, 1]+s.wb, np.abs(V[:, 0]), V[:, 2])
    def f(s, V): return s.F(*s.lwh(V))
    def grad(s, V): g = s.F.grad(*s.lwh(V)); return np.stack([g[:, 1]*np.where(V[:, 0] < 0, -1, 1), g[:, 0], g[:, 2]], 1)
    def project(s, X):
        X = np.array(X, float)
        if not len(X): return X, X.copy()
        for i in range(5):
            f = s.f(X); g = s.grad(X) if i < 3 else g; d = f[:, None]*g/np.maximum((g*g).sum(1), .25)[:, None]; X = X-d*np.minimum(1, .06/np.maximum(np.linalg.norm(d, axis=1), 1e-9))[:, None]
            if np.abs(f).max() < 2e-7: break
        N = s.grad(X); N[np.abs(X[:, 0]) < 1e-7, 0] = 0; return X, N/np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    def cast(s, O, D, inside=True, reach=3.):
        D = D/np.linalg.norm(D, axis=1, keepdims=True); t = np.zeros(len(O)); sg = -1 if inside else 1; act = np.arange(len(O))
        for _ in range(160 if inside else 420):   # from outside in smaller steps: the form is no true distance out there
            f = sg*s.f(O[act]+D[act]*t[act, None]); t[act] += np.maximum(f*(.75 if inside else .30), 1e-5); act = act[(f > 2e-5) & (t[act] < reach)]
            if not len(act): break
        return O+D*t[:, None], t < reach
    def start(s):
        p = s.F.p; wb = p['wheelbase']; l0, l1 = p['ends'][0], wb+p['ends'][1]; H = p['axis']; n1, n2, nt = 18, 20, 9; m = 64; v = np.linspace(-.90, 1, n1+1); u = np.linspace(1, 0, n2+1)[1:]; prof = np.r_[np.c_[np.ones(n1+1), v], np.c_[u, np.ones(n2)]]; k = len(prof); sc = np.array([1, .62]); O, D = [], []
        L = [(l0, -t) for t in np.linspace(1, 0, nt+1)[:-1]]+[(l, 0) for l in np.linspace(l0, l1, m+1)]+[(l1, t) for t in np.linspace(0, 1, nt+1)[1:]]
        need = (H-p['floor']+.05)/.558; known = {}
        def deep(l, x, e, v):   # rays towards the ends are aimed lower, so that they reach the underside: a level ray low on the body tells how far away the skin is
            q = (round(l, 6), round(x, 6), round(e, 6))
            if q not in known: h, ok = s.cast(np.array([[0, l-s.wb, p['floor']+.075]]), np.array([[x, e, 0.]])); known[q] = float(np.clip(np.hypot(h[0, 0], h[0, 1]-(l-s.wb))/np.hypot(x, e), .12, 1.3)) if ok[0] else .80
            return 1+(max(1., need/known[q])-1)*np.clip(-1.4*np.asarray(v), 0, 1)
        for l, t in L: O.append(np.tile([0, l-s.wb, H], (k, 1))); D.append(np.c_[prof[:, 0], np.full(k, t*1.0), prof[:, 1]*sc[1]*deep(l, 1., t*1., prof[:, 1])])
        O, D = np.vstack(O), np.vstack(D); nr = len(L); Q = [[(i, j), (i, j+1), (i+1, j+1), (i+1, j)] for i in range(nr-1) for j in range(k-1)]; Q = np.array([[a*k+b for a, b in q] for q in Q]); extra = []
        for e, l, row in ((-1, l0, 0), (1, l1, nr-1)):   # end faces: rows v, columns from the side to the middle
            idx = np.full((n1+1, n2+1), -1); idx[:, 0] = row*k+np.arange(n1+1); idx[n1] = row*k+n1+np.arange(n2+1); o, d = [], []
            for i in range(n1):
                for j in range(1, n2+1): idx[i, j] = len(O)+len(o); o.append([0, l-s.wb, H]); d.append([1-j/n2, e, v[i]*sc[1]*float(deep(l, 1-j/n2, e*1., v[i]))])   # deep enough for the lower lip
            O = np.vstack([O, o]); D = np.vstack([D, d]); q = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4); extra.append(q if e < 0 else q[:, ::-1])
        Q = np.vstack([Q]+extra); V, ok = s.cast(O, D); cen = D[:, 0] == 0; V[cen, 0] = 0; e = np.vstack([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]]); e = np.unique(np.sort(e, 1), axis=0); cnt = np.zeros(len(V)); bot = np.zeros(len(V), bool); bot[np.arange(nr)*k] = True   # the lowest row stays where it is
        nb = nr*k; m_ = n1*n2; bot[nb:nb+n2] = True; bot[nb+m_:nb+m_+n2] = True
        for _ in range(26):   # even out the grid on the surface
            S = np.zeros_like(V); np.add.at(S, e[:, 0], V[e[:, 1]]); np.add.at(S, e[:, 1], V[e[:, 0]]); c = np.bincount(e.ravel(), minlength=len(V)); W = V+(S/c[:, None]-V)*.6
            if cen.any(): ec = e[cen[e].all(1)]; S = np.zeros_like(V); np.add.at(S, ec[:, 0], V[ec[:, 1]]); np.add.at(S, ec[:, 1], V[ec[:, 0]]); c = np.bincount(ec.ravel(), minlength=len(V)); k_ = cen & (c == 2); W[cen] = V[cen]; W[k_] = V[k_]+(S[k_]/2-V[k_])*.6
            W[bot] = V[bot]; W[cen, 0] = 0; V, N = s.project(W); V[cen, 0] = 0
        V[np.abs(V[:, 0]) < 1e-9, 0] = 0; nq = (nr-1)*(k-1); m = n1*n2; blk = [slice(0, nq), slice(nq, nq+m), slice(nq+m, nq+2*m)]; Q = np.vstack([q if (np.cross(V[q[:, 2]]-V[q[:, 0]], V[q[:, 3]]-V[q[:, 1]])*N[q[:, 0]]).sum() > 0 else q[:, ::-1] for q in (Q[b] for b in blk)]); s.N0 = N; s.okay = ok.all(); return V, Q
    def taps(s, V):
        """signed position across every blend and its width"""
        form.TAP = []; s.f(V); r, form.TAP = form.TAP, None; return np.stack([d for d, _ in r], 1), np.stack([k for _, k in r], 1)
