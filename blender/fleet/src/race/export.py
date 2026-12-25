"""Packs the built parts into a .glb and bakes the painted skin: exact normals of the design surface, occlusion, colour scheme with wear. Wheels are nodes of their own."""
import sys, os, time, pickle, math, ctypes, subprocess; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); t0 = time.time()
import bpy, numpy as np, multiprocessing as mp
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import mats, lib, atlas, livery, skin, panels
from params import P, SPEC, WB
TAG = '' if P['kind'] == 'ostra' else P['kind']+'_'; D_ = os.path.dirname(os.path.abspath(__file__))
A_ = sys.argv[sys.argv.index('--')+1:]; which = A_[0].split(','); schemes = (A_[1] if len(A_) > 1 else 'dark').split(','); out = os.path.expanduser(os.environ.get('HERO_OUT', '~/apex-render/hero/r3/out')); PROC = 8
BOX = dict(carbon=.022); RES = dict(near=(4096, 2048), mid=(2048, 1024), far=(1024, 512)); SCALE = dict(near=.22, mid=.35, far=.70); LIM = dict(near=1, mid=1, far=1)
RAY = None
def occ(args):
    """share of the sky seen from points, with the ground below the car counted as half dark"""
    V, N, rays, reach, ground = args; g = np.random.default_rng(1); a, b = g.random(rays), g.random(rays); r = np.sqrt((np.arange(rays)+a)/rays); ph = 2*np.pi*(np.arange(rays)*.61803+b*.05); L = np.stack([r*np.cos(ph), r*np.sin(ph), np.sqrt(np.maximum(1-r*r, 0))], 1); up = np.where(np.abs(N[:, 2:]) < .9, [[0, 0, 1.]], [[1., 0, 0]]); T = np.cross(up, N); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9); S = np.cross(N, T); O = V+N*.003; A = np.zeros(len(V)); f = RAY.ray_cast
    for i in range(len(V)):
        D = L@np.stack([T[i], S[i], N[i]]); o = Vector(O[i]); h = 0; z = O[i, 2]
        for d in D.tolist():
            q = f(o, Vector(d), reach)[3]
            if q is not None: h += 1-(q/reach)**.5*.6
            elif ground and d[2] < -.02 and z/-d[2] < reach: h += .6*(1-(z/-d[2]/reach)**.5*.6)
        A[i] = 1-h/rays
    return A
def par(f, items): 
    with mp.get_context('fork').Pool(PROC) as p: return p.map(f, items, 1)
def occlusion(V, N, bvh, rays=40, reach=1.2, ground=True):
    global RAY; RAY = bvh; n = len(V); k = np.array_split(np.arange(n), max(1, min(64, n//2000+1))); it = [(V[i], N[i], rays, reach, ground) for i in k]; return np.concatenate(par(occ, it) if n > 4000 else [occ(i) for i in it])
def boxuv(V, N, T, size, ao):
    n = np.abs(N[T].sum(1)); ax = n.argmax(1); key = T*3+ax[:, None]; u, inv = np.unique(key, return_inverse=True); v, a = u//3, u % 3; X = V[v]; uv = np.where((a == 0)[:, None], X[:, [1, 2]], np.where((a == 1)[:, None], X[:, [0, 2]], X[:, [0, 1]]))/size; return X, N[v], inv.reshape(-1, 3), uv, ao[v]
def mesh(name, V, N, T, ao, uv, mat, parent=None):
    w = (np.cross(V[T[:, 1]]-V[T[:, 0]], V[T[:, 2]]-V[T[:, 0]])*N[T].sum(1)).sum(1) < 0; T = np.where(w[:, None], T[:, ::-1], T)   # the winding follows the normals
    me = bpy.data.meshes.new(name); me.from_pydata(V.tolist(), [], T.tolist()); me.shade_smooth(); L = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', L)
    if uv is not None: me.uv_layers.new(name='uv').data.foreach_set('uv', uv[L].astype(np.float32).ravel())
    if ao is not None: me.uv_layers.new(name='ao').data.foreach_set('uv', np.stack([np.clip(ao[L], .004, .996), np.full(len(L), .5)], 1).astype(np.float32).ravel())
    me.normals_split_custom_set_from_vertices(N.tolist())
    if mat: me.materials.append(mat)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); ob.parent = parent; return ob
def pack(items):
    """items: (material, V, N, T, uv or None, ao) -> per final material one mesh"""
    G = {}
    for m, V, N, T, uv, ao in items:
        k = mats.JOIN.get(m, m)
        if m in mats.JOIN: uv = np.tile([(mats.KEYS[k].index(m)+.5)/mats.NP, .5], (len(V), 1))
        elif m in BOX: V, N, T, uv, ao = boxuv(V, N, T, BOX[m], ao)
        g = G.setdefault(k, [[], [], [], [], [], 0]); g[0].append(V); g[1].append(N); g[2].append(T+g[5]); g[3].append(np.zeros((len(V), 2)) if uv is None else uv); g[4].append(ao); g[5] += len(V)
    return {k: (np.vstack(g[0]), np.vstack(g[1]), np.concatenate(g[2]), None if k == 'glass' else np.vstack(g[3]), None if k == 'glass' else np.concatenate(g[4])) for k, g in G.items()}
_c = None
def clib():
    global _c
    if _c is None:
        so = out+'/bake.so'
        if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(D_+'/bake.c'): subprocess.check_call(['gcc', '-O2', '-shared', '-fPIC', '-o', so, D_+'/bake.c', '-lm'])
        _c = ctypes.CDLL(so)
    return _c
q_ = lambda a: a.ctypes.data_as(ctypes.c_void_p)
class Sheet:
    """texels of the painted skin at one resolution: place, shading normal and tangents of every covered texel"""
    def __init__(s, me, part, chart, exact, res):
        n = len(me.polygons); me.calc_tangents(uvmap='uv'); L = np.empty(3*n, np.int32); me.loops.foreach_get('vertex_index', L); get = lambda a, k, t=np.float32: (lambda b: (me.loops.foreach_get(a, b), b.reshape(-1, k))[1])(np.empty(3*n*k, t)); s.cN, s.cT, s.cS = get('normal', 3), get('tangent', 3), get('bitangent_sign', 1); uv = np.empty(6*n, np.float32); me.uv_layers['uv'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); X = np.empty(3*len(me.vertices), np.float32); me.vertices.foreach_get('co', X); s.cV = X.reshape(-1, 3)[L]
        s.res = res; id_ = np.full(res*res, -1, np.int32); ba = np.zeros((res*res, 2), np.float32); T = np.arange(3*n, dtype=np.int32); U = np.ascontiguousarray(uv.astype(np.float64)*res); clib().fill(q_(U), q_(T), n, res, q_(id_), q_(ba)); s.k = np.flatnonzero(id_ >= 0); t = id_[s.k]; b = ba[s.k]; s.b = np.c_[b, 1-b.sum(1)].astype(np.float32); s.t = t; s.part, s.chart, s.exact = part[t], chart[t], exact[t]
        src = np.where(id_ >= 0, np.arange(res*res), -1).astype(np.int32); tmp = np.empty(2*res*res, np.int32); clib().grow(q_(src), res, 10 if res > 1500 else 5, q_(tmp)); s.src = src
    def at(s, C, i): return (C.reshape(-1, 3, C.shape[1])[s.t[i]]*s.b[i][..., None]).sum(1)
    def picture(s, vals, back):
        full = np.empty((s.res*s.res, vals.shape[1]), np.float32); full[:] = back; full[s.k] = vals; ok = s.src >= 0; full[ok] = full[s.src[ok]]; return full.reshape(s.res, s.res, -1)
    def chunks(s, m=200000): return [slice(a, min(a+m, len(s.k))) for a in range(0, len(s.k), m)]
SH, OSK, ARG = None, None, None
def j_normal(i):
    s = SH; V, N, T = s.at(s.cV, i).astype(float), s.at(s.cN, i).astype(float), s.at(s.cT, i).astype(float); N /= np.linalg.norm(N, axis=1, keepdims=True); sg = s.cS[3*s.t[i], 0]; M = N.copy(); e = np.flatnonzero(s.exact[i]); T = T-N*(T*N).sum(1, keepdims=True); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9); B = np.cross(N, T)*sg[:, None]
    if len(e): Q, E = OSK.project(V[e]); good = ((E*N[e]).sum(1) > .55) & (np.linalg.norm(Q-V[e], axis=1) < .012); M[e[good]] = E[good]
    d = np.maximum((M*N).sum(1), .2); return np.stack([(M*T).sum(1)/d, (M*B).sum(1)/d], 1).astype(np.float32)
def j_colour(i):
    s = SH; scheme, px, extra = ARG; V, N = s.at(s.cV, i).astype(float), s.at(s.cN, i).astype(float); N /= np.linalg.norm(N, axis=1, keepdims=True); C, R, M = livery.paint(V, N, s.part[i], s.chart[i], scheme, px, extra); return np.c_[C, R, M].astype(np.float32)
def j_occ(i): s = SH; V, N = s.at(s.cV, i).astype(float), s.at(s.cN, i).astype(float); N /= np.linalg.norm(N, axis=1, keepdims=True); return occ((V, N, ARG, 1.2, True)).astype(np.float32)
def srgb(c): return np.where(c <= .0031308, c*12.92, 1.055*np.maximum(c, 1e-9)**(1/2.4)-.055)
def save(im, path, jpg=False): im.filepath_raw = path; im.file_format = 'JPEG' if jpg else 'PNG'; im.save(filepath=path, quality=94) if jpg else im.save()
livery.words(); U_, O_ = skin.Skin(), skin.Skin({**SPEC, 'recess': []}); OSK = O_
for w in which:
    d = pickle.load(open(f'{out}/car_{TAG}{w}.pkl', 'rb')); near = d['parts']; tV, tT, n = [], [], 0
    for p in near:
        if p['mat'] in ('glass', 'mesh'): continue
        for s in ((1, -1) if p['mirror'] else (1,)): tV.append(p['V']*[s, 1, 1]); tT.append(p['T']+n); n += len(p['V'])
    for tag, o, (V, N, T, uv), pos in d['wheels']:   # the wheels shade the arches, too
        for sx in (1, -1): tV.append(V*[sx, 1, 1]+[sx*pos[0], pos[1], pos[2]]); tT.append(T+n); n += len(V)
    bvh = BVHTree.FromPolygons(np.vstack(tV).tolist(), np.concatenate(tT).tolist())
    # ---- the painted skin: one mesh, one sheet
    pv, pn, pt, pu, ppart, pch, pex, k = [], [], [], [], [], [], [], 0; items = []
    for p in near:
        if p['mat'] != 'paint':
            ao = np.full(len(p['V']), .25) if p['name'] in ('liner', 'headliner') else np.ones(len(p['V'])) if p['mat'] == 'glass' else occlusion(p['V'], p['N'], bvh, 32)
            for s in ((1, -1) if p['mirror'] else (1,)): items.append((p['mat'], p['V']*[s, 1, 1], p['N']*[s, 1, 1], p['T'] if s > 0 else p['T'][:, ::-1], p.get('uv'), ao))
            continue
        for s in ((1, -1) if p['mirror'] else (1,)):
            V, N, T = p['V']*[s, 1, 1], p['N']*[s, 1, 1], p['T'] if s > 0 else p['T'][:, ::-1]; ch, src = atlas.charts(p['name'], V, N, T, p.get('src')); v, T2, uv = atlas.unwrap(V, N, T, src, ch); pv.append(V[v]); pn.append(N[v]); pt.append(T2+k); pu.append(uv); k += len(v); part = 1 if p['name'].endswith('_border') else 2 if p['name'] == 'wing_plate' else 3 if p['name'].startswith('mirror') else 0; ppart.append(np.full(len(T), part)); pch.append(ch); pex.append(np.full(len(T), part < 2 and p['name'] not in ('handle',)))
    print(w, 'part occlusion', round(time.time()-t0), flush=True)
    for ii, scheme in enumerate(schemes):
        bpy.ops.wm.read_factory_settings(use_empty=True); rn, ro_ = RES[w]
        if ii == 0:
            ob = mesh('body_paint', np.vstack(pv), np.vstack(pn), np.concatenate(pt), None, np.vstack(pu), None); me = ob.data; part, chart, exact = map(np.concatenate, (ppart, pch, pex)); V0 = [np.vstack(pv), np.vstack(pn), np.concatenate(pt), np.vstack(pu)]
            SH = Sheet(me, part, chart, exact, rn); sN = SH; ab = np.concatenate(par(j_normal, SH.chunks())); sc = SCALE[w]; pc = np.degrees(np.arctan(np.percentile(np.hypot(*ab.T), [50, 90, 98, 99.8]))); print(w, 'deviation of the mesh normals, degrees at 50 90 98 99.8 %', pc.round(2), 'beyond range', (np.abs(ab) > sc).mean().round(5), 'texels', len(ab), round(time.time()-t0), flush=True)
            nx, ny = np.clip(ab.T/sc, -1, 1); l = np.sqrt(1+nx*nx+ny*ny); NORM = SH.picture((np.stack([nx/l, ny/l, 1/l], 1)*.5+.5), .5); NORM[..., 2] = np.where(SH.src.reshape(rn, rn) < 0, 1, NORM[..., 2])
            SH = Sheet(me, part, chart, exact, ro_); sA = SH; ARG = 48 if w == 'near' else 32; AO = np.concatenate(par(j_occ, SH.chunks(8000))); print(w, 'occlusion', round(time.time()-t0), flush=True)
        else: mesh('x', *V0[:3], None, V0[3], None)
        extra = None
        if w == 'far': c_ = panels.Lines(U_, O_); extra = livery.farlook(c_, O_)
        SH = sN; ARG = (scheme, atlas.S/rn, extra); K = np.concatenate(par(j_colour, SH.chunks())); COL = SH.picture(K[:, :3], livery.SCHEME[scheme][0][0]); f = rn//ro_; RM = SH.picture(K[:, 3:], (.4, 0)); RM = RM.reshape(ro_, f, ro_, f, 2).mean((1, 3)); ORM = np.concatenate([sA.picture(np.clip(AO, 0, 1)[:, None], 1.), RM], 2); print(w, scheme, 'colour', round(time.time()-t0), flush=True)
        bpy.ops.wm.read_factory_settings(use_empty=True); tex = dict(colour=mats.image('paint_colour', COL), normal=mats.image('paint_normal', NORM, False), orm=mats.image('paint_orm', ORM, False)); M = mats.materials(tex, sc); base = f"{out}/{P['kind']}_{w}"
        if ii == 0: save(tex['normal'], f'{base}_normal.png')
        save(tex['colour'], f'{base}_{scheme}_colour.png'); save(tex['orm'], f'{base}_{scheme}_orm.png')
        root = bpy.data.objects.new('car', None); bpy.context.scene.collection.objects.link(root); total = 0; ob = mesh('body_paint', *V0[:3], None, V0[3], M['paint'], root); total += len(V0[2])
        for k_, (V, N, T, uv, ao) in pack(items).items(): mesh(f'body_{k_}', V, N, T, ao, uv, M[k_], root); total += len(T)
        for tag, o, (V, N, T, uv), pos in d['wheels']:
            it = [(k_, *g, None, None) for k_, g in o.items()]+[('rubber', V, N, T, uv, None)]; b = BVHTree.FromPolygons(np.vstack([i[1] for i in it]).tolist(), np.concatenate([i[3]+sum(len(j[1]) for j in it[:q]) for q, i in enumerate(it)]).tolist()); it = [(*i[:5], occlusion(i[1], i[2], b, 32, .22, False)) for i in it]; first = None
            for side, sx in (('left', 1), ('right', -1)):
                e = bpy.data.objects.new(f'wheel_{tag}_{side}', None); bpy.context.scene.collection.objects.link(e); e.parent = root; e.location = (sx*pos[0], pos[1], pos[2]); e.rotation_euler = (0, 0, 0 if sx > 0 else math.pi)
                if first is None: first = [mesh(f'wheel_{tag}_{k_}', V_, N_, T_, ao, uv_, M[k_], e) for k_, (V_, N_, T_, uv_, ao) in pack(it).items()]
                else:
                    for ob in first: c = bpy.data.objects.new(ob.name+'_r', ob.data); bpy.context.scene.collection.objects.link(c); c.parent = e
            total += 2*sum(len(o_.data.polygons) for o_ in first)
        fn = f'{base}_{scheme}.glb'; opt = dict(filepath=fn, export_format='GLB', export_yup=True, export_apply=False, export_normals=True, export_tangents=True, export_materials='EXPORT', export_image_format='AUTO', export_animations=False, export_skins=False, export_morph=False); bpy.ops.export_scene.gltf(**opt); raw = os.path.getsize(fn); msh = [o for o in bpy.data.objects if o.type == 'MESH']; print(w, scheme, 'triangles', total, 'meshes', len(msh), 'materials', len({o.data.materials[0].name for o in msh}), sorted({o.data.materials[0].name for o in msh}), 'bytes', raw, 'time', round(time.time()-t0), flush=True)
        if ii == 0: print({o.name: len(o.data.polygons) for o in msh})
print('DONE')
