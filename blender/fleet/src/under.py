"""Wheel wells and floor."""
import numpy as np, math, lib
from params import *
from panels import *
from paths import *
def build(kit):
    L = kit.level; n = [8, 14, 22][L]; U, p = kit.U, kit.c.p; fl = p['floor']; hs_ = fl+np.linspace(.003, .30, 100)
    def low(l, x):   # height of the lower edge of the body at l, x: tails and noses often sweep up
        v = U.f(np.stack([np.full(100, float(x)), np.full(100, Y(l)), hs_], 1)) < -.003; return hs_[v.argmax()] if v.any() else fl+.003
    for tag, y, c in (('front', Y(0), 0), ('rear', Y(WB), WB)):
        q = p['wheels'][tag]; R = p['r']; fc, W_ = q['face'], q['width']; r = R+p['arch']+.012; a = np.radians(np.linspace(-28, 208, n)); xi = fc-W_-.070; xs = np.linspace(fc-.030, xi, 5 if L > 1 else 2); wave = lambda i: .004*(i % 2) if L > 1 else 0
        has = lambda t: math.sin(t) > .5 or bool((U.f(np.stack([np.full(100, xi+.05), np.full(100, Y(c+r*math.cos(t))), hs_], 1)) < -.003).any()); good = np.array([has(t) for t in a]); a = a if good.all() else a[np.abs(a[:, None]-np.where(good, a, 99)[None]).argmin(1)]   # nothing of the body left there: the well ends earlier
        wl = [max(low(c+r*math.cos(t), xi+.05), fl+.003)+(.006 if low(c+r*math.cos(t), xi+.05) > fl+.02 else 0) if math.sin(t) < .3 else fl+.003 for t in a]
        sk, _ = ats(U, 'side', [(c+(r+.004)*math.cos(t), max(R+r*math.sin(t), fl+.012, wl[k]+.008 if wl[k] > fl+.01 else 0)) for k, t in enumerate(a)]); x0 = np.clip(np.nan_to_num(sk[:, 0], nan=xi+.06)-.012, xi+.05, fc-.012)   # the well ends just inside the skin, also where the body draws in below
        G = np.array([[(x0[k]+(xi-x0[k])*(x-xs[0])/(xi-xs[0]), y+(r+wave(i))*math.cos(t), max(R+(r+wave(i))*math.sin(t), wl[k])) for i, x in enumerate(xs)] for k, t in enumerate(a)]); top, _ = ats(U, 'top', [(yy-Y(0), min(x, .95)) for x, yy in G[:, :, :2].reshape(-1, 2)]); G[..., 2] = np.minimum(G[..., 2], np.nan_to_num(top[:, 2].reshape(G.shape[:2]), nan=9)-.018); g = lib.grid(G, angle=50); m = np.array([0, y, R]); s = (g[1]*(g[0]-m)*[0, 1, 1]).sum() < 0; kit.add('wheel_well', 'liner', *(g if s else (g[0], -g[1], g[2][:, ::-1])))
        w = lib.grid(np.array([[(xi, y+r*k*math.cos(t), max(min(R+r*k*math.sin(t), G[i, -1, 2]), wl[i])) for k in (1, .1)] for i, t in enumerate(a)])); kit.add('wheel_wall', 'liner', *facing(w, (1, 0, 0)))
    zc = fl+.009; zf, zr = [fl+.075 if max(low(l, 0) for l in e) > fl+.012 else zc for e in ((-.42, -.50), (WB+.30, WB+.38))]; ends, _ = U.cast(np.array([[0, Y(0), zf], [0, Y(WB), zr]]), np.array([[0, -1., 0], [0, 1., 0]])); e0, e1 = ends[0, 1]-Y(0)+.012, ends[1, 1]-Y(0)-.012; ls = np.r_[np.r_[e0, e0+(-.40-e0)*np.array([.08, .25, .55, 1])], -.36, .36, np.linspace(.42, WB-.42, 5), WB-.36, WB+.36, np.r_[WB+.42+(e1-WB-.42)*np.array([0, .45, .75, .92, 1])]]; xi = min(p['wheels'][k]['face']-p['wheels'][k]['width']-.070 for k in ('front', 'rear')); G = []
    for l in ls:   # flat floor that follows the lower edge of the body and leaves the wheel wells open
        z = max(zc, low(l, 0)+.035) if low(l, 0) > fl+.012 else zc;
        if U.f(np.array([[0, Y(l), z]]))[0] > -.004: continue   # past the end of the body
        o = np.array([[0, Y(l), z]]); q, ok = U.cast(o, np.array([[1., 0, 0]]), True, 1.2); w = q[0, 0]-.012 if np.all(ok) else .3; w = min(w, xi) if abs(l) < .40 or abs(l-WB) < .40 else w; G.append([(0, Y(l), z-.002), (w, Y(l), z-.002)])
    kit.add('floor', 'interior', *facing(lib.grid(np.array(G)), (0, 0, -1)))
    if L > 1:   # exhaust box and axle beam, seen from low behind
        kit.add('silencer', 'metal', *lib.move(lib.box((.56, .20, .13), .03, 2), None, (0, Y(min(WB+.56, e1-.14)), fl+.075+max(low(min(WB+.56, e1-.14), 0)-fl-.012, 0))), 'body', False)
