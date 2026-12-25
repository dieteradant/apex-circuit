"""Finding places on the skin and pulling shapes along them. View names: front/rear (w, h), side (l, h), top (l, w)."""
import numpy as np, math, lib, skin
from params import WB
Y = lambda l: float(l)-WB/2
RAY = dict(front=(lambda a, b: (a, Y(-1.9), b), (0, 1, 0)), rear=(lambda a, b: (a, Y(WB+1.9), b), (0, -1, 0)), side=(lambda a, b: (1.6, Y(a), b), (-1, 0, 0)), top=(lambda a, b: (b, Y(a), 2.4), (0, 0, -1)))
AXES = dict(front=(0, 2), rear=(0, 2), side=(1, 2), top=(1, 0))
def ats(S, view, pts):
    """points and normals on the skin under drawn positions"""
    o, d = RAY[view]; pts = np.asarray(pts, float).reshape(-1, 2); O = np.array([o(*p) for p in pts]); p, ok = S.cast(O, np.tile(d, (len(O), 1)).astype(float), False, 4.); q, n = S.project(p); q = np.where(ok[:, None], q, np.nan); return q, n
def at(S, view, a, b): p, n = ats(S, view, [(a, b)]); return p[0], n[0]
def fix(g, c=None):
    """all faces and normals away from the middle"""
    n = np.cross(g[0][g[2][:, 1]]-g[0][g[2][:, 0]], g[0][g[2][:, 2]]-g[0][g[2][:, 0]]); m = g[0][g[2]].mean(1); c = m.mean(0) if c is None else np.asarray(c); return g if (n*(m-c)).sum() > 0 else (g[0], -g[1], g[2][:, ::-1])
def facing(g, d):
    """an open sheet turned so that it looks towards d"""
    return g if (g[1]@np.asarray(d, float)).sum() > 0 else (g[0], -g[1], g[2][:, ::-1])
def solid(G, closed=True, angle=40, caps=True):
    """grid of sections as a closed body with outward faces"""
    G = np.asarray(G, float); g = lib.grid(G, False, closed, angle); parts = [g]
    if caps and closed:
        q = G.shape[1]
        for e in (0, -1): c = G[e].mean(0); parts.append(lib.harden(np.vstack([c, G[e]]), np.array([[0, i+1, (i+1) % q+1] for i in range(q)]), 40))
    out = []
    for k, p in enumerate(parts):
        n = np.cross(p[0][p[2][:, 1]]-p[0][p[2][:, 0]], p[0][p[2][:, 2]]-p[0][p[2][:, 0]]); m = p[0][p[2]].mean(1)
        if k == 0: mid = G.mean(1); near = mid[np.abs(m[:, None]-mid[None]).sum(2).argmin(1)]; s = (n*(m-near)).sum()
        else: s = (n.sum(0)*(G[0].mean(0)-G[1].mean(0) if k == 1 else G[-1].mean(0)-G[-2].mean(0))).sum()
        out.append(p if s > 0 else (p[0], -p[1], p[2][:, ::-1]))
    return lib.join(*out)
def frames(p, n):
    """right-handed frames along a path on the skin: along, across (in the skin), outwards"""
    d = np.gradient(p, axis=0); d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9); a = np.cross(n, d); a /= np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-9); return d, a, np.cross(d, a)
def strip(p, n, sec, angle=35, caps=True, scale=None):
    """section [(across, outwards)] pulled along a path with normals n; closed section = solid. scale: size of the section along the path"""
    d, a, o = frames(p, n); k = np.ones(len(p)) if scale is None else np.asarray(scale, float); return solid(np.array([[p[i]+(a[i]*x+o[i]*y)*k[i] for x, y in sec] for i in range(len(p))]), True, angle, caps)
def along(q, n, smooth=True):
    """n points evenly along a drawn line"""
    q = np.asarray(q, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; u = np.linspace(0, s[-1], n); return np.stack([skin.spline(s, q[:, k], u) if len(q) > 2 and smooth else np.interp(u, s, q[:, k]) for k in range(q.shape[1])], 1)
def oval(w, h, n, e=2.6, turn=0.):
    a = np.linspace(0, 2*np.pi, n, endpoint=False)+turn; c, s = np.cos(a), np.sin(a); return np.stack([w*np.sign(c)*np.abs(c)**(2/e), h*np.sign(s)*np.abs(s)**(2/e)], 1)
def plan(S, h, a0, a1, n, o=(0, 0.), end='nose'):
    """points of the outline in plan at height h, seen from the middle of the front (or rear) axle over the angles a0..a1 from straight ahead; with outward normals in plan"""
    sg = -1 if end == 'nose' else 1; y0 = Y(o[1] if end == 'nose' else WB+o[1]); a = np.radians(np.linspace(a0, a1, n)); D = np.stack([np.sin(a), sg*np.cos(a), 0*a], 1); O = np.tile([0, y0, 0.], (n, 1)); O[:, 2] = h; p, ok = S.cast(O+D*2.2, -D, False, 3.); q, m = S.project(p); m[:, 2] = 0; m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9); return p, m
def basis(n, up=(0, 0, 1)):
    """columns: right, up, outwards n (for flat drawings laid on the skin; text reads from outside)"""
    n = np.asarray(n, float); n = n/np.linalg.norm(n); r = np.cross(up, n); r /= np.linalg.norm(r); return np.stack([r, np.cross(n, r), n], 1)
