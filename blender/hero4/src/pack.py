"""pack.py kind [near,mid,far] [nobake] : from the built parts to files. One .glb per level (named nodes and materials, corner occlusion, no pictures) and one set of sheets for all levels:
 <kind>_normal  what the mesh normals of the near version lack, along the two car axes of each chart (R, G)
 <kind>_surface R occlusion with dark shut lines, G what the road left behind, B 1 where paint lies bare
 <kind>_mask    R second colour, G third colour, B white film, alpha 1 - black film / 2; white and black together is the black print of the panes
No picture knows the colour of the car."""
import sys, os, json, pickle, time, ctypes, subprocess; D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D); kind = sys.argv[1]; os.environ['HERO_PARAMS'] = json.dumps(dict(kind=kind)); t0 = time.time()
import numpy as np, ray, atlas, livery, skin, panels; from PIL import Image; from params import *; from glb import Glb; from looks import LOOK; from trim import Off
OUT = os.path.join(D, '../out/pack'); os.makedirs(OUT, exist_ok=True); levels = (sys.argv[2] if len(sys.argv) > 2 else 'near,mid,far').split(','); bake = 'nobake' not in sys.argv; RES, SCALE = 2048, .22; say = lambda *a: print(*a, round(time.time()-t0), 's', flush=True)
so = os.path.join(D, '../out/bake_%s.so' % os.uname().sysname)
if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(D+'/bake.c'): subprocess.check_call(['cc', '-O3', '-shared', '-fPIC', '-o', so, D+'/bake.c', '-lm'])
B = ctypes.CDLL(so); q_ = lambda a: a.ctypes.data_as(ctypes.c_void_p)
code = lambda n: 1 if n.endswith('_border') else 2 if n == 'wing_plate' else 3 if n.startswith('mirror') else 0
def halves(p):
    for s in ((1, -1) if p['mirror'] else (1,)): yield s, p['V']*[s, 1, 1], p['N']*[s, 1, 1], p['T'] if s > 0 else p['T'][:, ::-1]
def wind(V, N, T): w = (np.cross(V[T[:, 1]]-V[T[:, 0]], V[T[:, 2]]-V[T[:, 0]])*N[T].sum(1)).sum(1) < 0; return np.where(w[:, None], T[:, ::-1], T)
def box(V, N, T, size):
    n = np.abs(np.cross(V[T[:, 1]]-V[T[:, 0]], V[T[:, 2]]-V[T[:, 0]])); ax = n.argmax(1); key = T*3+ax[:, None]; u, inv = np.unique(key, return_inverse=True); v, a = u//3, u % 3; X = V[v]; return v, inv.reshape(-1, 3), np.where((a == 0)[:, None], X[:, [1, 2]], np.where((a == 1)[:, None], X[:, [0, 2]], X[:, [0, 1]]))/size
def painted(d):
    """all painted pieces of a level as one mesh with places in the sheet"""
    A = [[] for _ in range(6)]; k = 0
    for p in d['parts']:
        if p['mat'] != 'paint': continue
        for s, V, N, T in halves(p): ch, src = atlas.charts(p['name'], V, N, T, p.get('src')); v, T2, uv = atlas.unwrap(V, N, T, src, ch); [a.append(b) for a, b in zip(A, (V[v], N[v], T2+k, uv, np.full(len(T2), code(p['name'])), ch))]; k += len(v)
    return [np.concatenate(a) for a in A]
def fill(m, res):
    V, N, T, uv, part, ch = m; id_ = np.full(res*res, -1, np.int32); ba = np.zeros((res*res, 2), np.float32); swatch = ch >= atlas.ID['swatch']; T_ = T[~swatch]; B.fill(q_(np.ascontiguousarray(uv*res, np.float64)), q_(np.ascontiguousarray(T_, np.int32)), len(T_), res, q_(id_), q_(ba)); k = np.flatnonzero(id_ >= 0); t = T_[id_[k]]; b = np.c_[ba[k], 1-ba[k].sum(1)]
    n = (N[t]*b[..., None]).sum(1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); return k, (V[t]*b[..., None]).sum(1), n, part[~swatch][id_[k]], ch[~swatch][id_[k]]
def grown(k, vals, res, back, steps=8):
    src = np.full(res*res, -1, np.int32); src[k] = k; tmp = np.empty(2*res*res, np.int32); B.grow(q_(src), res, steps, q_(tmp)); full = np.empty((res*res, vals.shape[1]), np.float32); full[:] = back; full[k] = vals; ok = src >= 0; full[ok] = full[src[ok]]; return full.reshape(res, res, -1)
u8 = lambda a: np.clip(a*255+.5, 0, 255).astype(np.uint8)
data = {w: pickle.load(open(f'{D}/../out/car_{kind}_{w}.pkl', 'rb')) for w in levels}; SKIP = ('glass', 'mesh', 'net', 'lens')
if bake:
    livery.words(); O = skin.Skin({**SPEC, 'recess': []}); c = panels.Lines(skin.Skin(), O); near = painted(data['near']); far = painted(data['far']); k, V, N, part, ch = fill(near, RES)
    # ---- normals: what is missing between the interpolated corner and the drawn surface
    E = N.copy(); s = np.flatnonzero(part < 2); Q, M = np.concatenate([np.stack(O.project(V[i])) for i in np.array_split(s, 40)], 1); good = ((M*N[s]).sum(1) > .55) & (np.linalg.norm(Q-V[s], axis=1) < .014); E[s[good]] = M[good]; g = lambda n: np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1); dn = g(E)-g(N); nm = np.array(atlas.NAMES)[ch]; top = np.isin(nm, ['top', 'pane']); end = np.isin(nm, ['nose', 'tail', 'infront', 'inrear', 'mir0', 'mir1']); ab = np.where(top[:, None], dn[:, [0, 2]], np.where(end[:, None], dn[:, [0, 1]], dn[:, [2, 1]]))
    a_ = np.degrees(np.arccos(np.clip((E*N).sum(1), -1, 1))); say(kind, 'mesh normals off by degrees at 50 90 98 99.8 %', np.percentile(a_, [50, 90, 98, 99.8]).round(2), 'beyond the range', (np.abs(ab) > SCALE).mean().round(5), 'texels', len(k))
    im = np.full((RES, RES, 3), 128, np.uint8); im[..., :2] = np.clip(np.round(grown(k, np.sign(ab)*np.sqrt(np.clip(np.abs(ab)/SCALE, 0, 1)), RES, 0)*127+128), 1, 255); im[..., 2] = 128; Image.fromarray(im).save(f'{OUT}/{kind}_normal.webp', lossless=True, quality=100, method=6); back = (im.reshape(-1, 3)[k, :2]-128.)/127; say('normal sheet', os.path.getsize(f'{OUT}/{kind}_normal.webp')//1024, 'KB, lost in steps, degrees rms', np.degrees(np.sqrt(((back*np.abs(back)*SCALE-ab.clip(-SCALE, SCALE))**2).sum(1).mean())).round(3))
    np.savez(f'{D}/../out/exact_{kind}.npz', n=grown(k, E, RES, 0).astype(np.float16))
    # ---- places that only the closed skin of the far version covers
    kf, Vf, Nf, pf, _ = fill(far, RES); new = ~np.isin(kf, k); K, VV, NN, PP = np.r_[k, kf[new]], np.vstack([V, Vf[new]]), np.vstack([N, Nf[new]]), np.r_[part, pf[new]]; px = atlas.S/RES
    M = np.concatenate([livery.masks(VV[i], NN[i], PP[i], px, c) for i in np.array_split(np.arange(len(K)), 12)]); im = grown(K, M, RES, 0); im[..., 3] = 1-im[..., 3]*.5; Image.fromarray(u8(im), 'RGBA').save(f'{OUT}/{kind}_mask.webp', lossless=True, quality=100, method=6, exact=True); say('mask sheet', os.path.getsize(f'{OUT}/{kind}_mask.webp')//1024, 'KB')
    # ---- occlusion at half size, then the shut lines at full size
    Vs, Ns, Ts, _, _ = ray.soup(data['near'], SKIP); ray.build(Vs, Ts); r2 = RES//2; k2, V2, N2, p2, _ = fill(near, r2); ao = ray.ao(V2, N2, 56, 1.2); im2 = grown(k2, ao[:, None], r2, .9, 24)[..., 0]; pil = Image.fromarray(im2).resize((RES, RES), Image.BILINEAR); AO = np.asarray(pil).reshape(-1)[K].clip(0, 1); say('occlusion')
    X, A = VV.copy(), NN.copy(); X[:, 0] = np.abs(X[:, 0]); A[:, 0] = np.abs(A[:, 0]); line = np.full(len(X), 9.)
    for f in (c.door, c.bonnet, c.clam, c.bumper, c.rearbumper, c.flap):
        if f is not None: line = np.minimum(line, np.maximum(np.abs(f(X, A)), c.valley(X, None)-.002))
    line = np.where(PP == 0, line, 9.); AO = (.24+.76*AO**.85)*(1-.90*np.clip(1.05-(line-.0022)/.0032, 0, 1)); W = livery.wear(VV, NN, PP); film = np.maximum(M[:, 2], M[:, 3]); S = np.c_[AO, W, 1-film]; im = grown(K, S, RES, (.9, 0, 1)); Image.fromarray(u8(im)).save(f'{OUT}/{kind}_surface.webp', quality=88, method=6); say('surface sheet', os.path.getsize(f'{OUT}/{kind}_surface.webp')//1024, 'KB')
for w in levels:
    d = data[w]; g = Glb(); root = g.node('car'); parent = {}; Vs, Ns, Ts, _, _ = ray.soup(d, SKIP); ray.build(Vs, Ts); total = 0; keep = {}
    def mat(m): q = LOOK[m]; return g.material(m, *q)
    def put(group, name, m, V, N, T, uv, ao):
        global total; T = wind(V, N, T)
        if group not in parent: parent[group] = g.node(group, parent=root)
        g.node(name, g.mesh(name, V, N, T, uv, ao, mat(m)), parent[group]); total += len(T); q = keep.setdefault(m, [[], [], [], [], [], 0]); q[0].append(V); q[1].append(N); q[2].append(T+q[5]); q[3].append(np.zeros((len(V), 2)) if uv is None else uv); q[4].append(ao); q[5] += len(V)
    for i, p in enumerate(d['parts']):
        m = p['mat']; ao = np.ones(len(p['V'])) if m in SKIP else np.full(len(p['V']), .25) if p['name'] in ('liner', 'headliner', 'gap_back') else ray.ao(p['V'], p['N'], 40, 1.2); group = 'brake' if p['name'] == 'caliper' else p['group']; name = p['name']+'_'+m if group == 'brake' else p['name']; H = [[] for _ in range(5)]; n = 0
        for s, V, N, T in halves(p):
            uv = p.get('uv'); a = ao
            if m == 'paint': ch, src = atlas.charts(p['name'], V, N, T, p.get('src')); v, T, uv = atlas.unwrap(V, N, T, src, ch); V, N, a = V[v], N[v], a[v]
            elif m == 'carbon': v, T, uv = box(V, N, T, .017); V, N, a = V[v], N[v], a[v]
            [h.append(x) for h, x in zip(H, (V, N, T+n, np.zeros((len(V), 2)) if uv is None else uv, a))]; n += len(V)
        put(group, name, m, *[np.concatenate(h) for h in H])
    for tag, o, (V, N, T, uv), pos in d['wheels']:
        it = [(m, *x[:3], None) for m, x in o.items()]+[('rubber', V, N, T, uv)]; ray.build(np.vstack([x[1] for x in it]), np.concatenate([x[3]+sum(len(y[1]) for y in it[:j]) for j, x in enumerate(it)])); ids = [(m, g.mesh(f'wheel_{tag}_{m}', v, n, wind(v, n, t), u, ray.ao(v, n, 40, .22, False), mat(m))) for m, v, n, t, u in it]; total += 2*sum(len(x[3]) for x in it)
        for side, sx in (('left', 1), ('right', -1)):
            e = g.node(f'wheel_{tag}_{side}', parent=root, translation=[float(sx*pos[0]), float(pos[2]), float(-pos[1])], **({} if sx > 0 else dict(rotation=[0, 1, 0, 0]))); [g.node(f'wheel_{tag}_{side}_{m}', i, e) for m, i in ids]
    f = {k_: ([float(v[0]), float(v[2]), float(-v[1])] if v is not None else None) for k_, v in d['facts'].items() if k_ in ('hands', 'skull', 'pipe', 'head', 'tail')}
    chart_no = dict(left=1, right=1, top=0); num = []
    for ch, (x, l, h), r in livery.numbers(): uvc = atlas.place(np.array([atlas.ID[ch]]), np.array([[x, l-WB/2, h]]))[0]/atlas.S; num.append(dict(chart=ch, at=[float(v) for v in uvc], half=float(r/atlas.S)))
    size = g.save(f'{OUT}/{kind}_{w}.glb', dict(kind=kind, name=SPEC.get('livery', {}).get('name', 'OSTRA'), facts=f, sheets=dict(normal=SCALE, rows=[2.17/atlas.S, 4.47/atlas.S, 5.36/atlas.S, 2.04/atlas.S], numbers=num))); np.savez(f'{D}/../out/cyc_{kind}_{w}.npz', wheels=np.array([(t, *p) for t, _, _, p in d['wheels']], object), **{f'{m}/{i}': (np.concatenate(q[i]) if i != 0 else np.vstack(q[0])) for m, q in keep.items() for i in range(5)}, **{f'wheel_{t}:{m}/{i}': x[i] for t, o, r_, _ in d['wheels'] for m, x in list(o.items())+[('rubber', r_)] for i in range(len(x))}); say(kind, w, total, 'triangles', size//1024, 'KB')
