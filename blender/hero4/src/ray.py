"""Rays against the built car: closest hit, occlusion, crossing parts (rt.c)."""
import os, ctypes, subprocess, numpy as np
D = os.path.dirname(os.path.abspath(__file__)); so = os.path.join(D, '../out/rt_%s.so' % os.uname().sysname); src = os.path.join(D, 'rt.c')
if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(src): subprocess.check_call(['cc', '-O3', '-shared', '-fPIC', '-o', so, src, '-lm'])
C = ctypes.CDLL(so); q = lambda a: a.ctypes.data_as(ctypes.c_void_p); d_ = ctypes.c_double; f8 = lambda a: np.ascontiguousarray(a, np.float64)
def build(V, T): C.build(q(f8(V)), q(np.ascontiguousarray(T, np.int32)), len(T))
def cast(O, Dv, t0=1e-4, t1=99.):
    t, i = np.empty(len(O)), np.empty(len(O), np.int32); C.cast(q(f8(O)), q(f8(Dv)), len(O), d_(t0), d_(t1), q(t), q(i)); return t, i
def ao(V, N, rays=48, reach=1.2, ground=True, off=.003):
    o = np.empty(len(V), np.float32); C.ao(q(f8(V)), q(f8(N)), len(V), rays, d_(reach), int(ground), d_(off), q(o)); return o
def cross(part, most=200000): p = np.empty((most, 2), np.int32); n = C.cross(q(np.ascontiguousarray(part, np.int32)), most, q(p)); return p[:n]
def soup(d, skip=(), wheels=True):
    """all triangles of a built car, both halves: V, N, T, part number per triangle, names"""
    V, N, T, K, names, n = [], [], [], [], [], 0
    def put(v, m, t, nm):
        nonlocal n; V.append(v); N.append(m); T.append(t+n); K.append(np.full(len(t), len(names))); names.append(nm); n += len(v)
    for p in d['parts']:
        if p['mat'] in skip or p['name'] in skip: continue
        for s in ((1, -1) if p['mirror'] else (1,)): put(p['V']*[s, 1, 1], p['N']*[s, 1, 1], p['T'] if s > 0 else p['T'][:, ::-1], p['name']+':'+p['mat'])
    if wheels:
        for tag, o, t, pos in d['wheels']:
            for s in (1, -1):
                for m, g in [(k, g[:3]) for k, g in o.items()]+[('rubber', t[:3])]: put(g[0]*[s, s, 1]+[s*pos[0], pos[1], pos[2]], g[1]*[s, s, 1], g[2], 'wheel_'+tag+':'+m)
    return np.vstack(V), np.vstack(N), np.concatenate(T), np.concatenate(K), names
