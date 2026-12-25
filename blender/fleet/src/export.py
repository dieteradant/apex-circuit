"""export.py near,mid,far : packs the built parts of the car CAR into out/<id>_<level>.glb (needs Blender). Paint is one plain colour: exact corner normals, no pictures of the car."""
import sys, os, time, pickle, math, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); t0 = time.time()
import bpy, numpy as np, multiprocessing as mp
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import mats, lib
from params import SPEC, ID
which = [a for a in sys.argv[sys.argv.index('--')+1:]] if '--' in sys.argv else ['near', 'mid', 'far']; out = os.path.expanduser('~/apex-render/fleet/out')
BOX = dict(paint=.060, carbon=.034, trim=.050); PLAIN = {'glass', 'lens', 'redglass', 'smoke', 'gloss', 'rim', 'lamp', 'tail'}; CLEAR = ('glass', 'lens', 'redglass', 'smoke'); SEE = CLEAR+('mesh',)
def rays(a):
    V, N, n, reach = a; f = BVH.ray_cast; A = np.zeros(len(V)); i0 = np.arange(n); g = np.random.default_rng(1); u, b = g.random(n), g.random(n); r = np.sqrt((i0+u)/n); ph = 2*np.pi*(i0*.61803+b*.05); L = np.stack([r*np.cos(ph), r*np.sin(ph), np.sqrt(np.maximum(1-r*r, 0))], 1); up = np.where(np.abs(N[:, 2:]) < .9, [[0, 0, 1.]], [[1., 0, 0]]); T = np.cross(up, N); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9); S = np.cross(N, T); O = V+N*.0025
    for i in range(len(V)):
        o = Vector(O[i]); h = 0
        for d in (L@np.stack([T[i], S[i], N[i]])).tolist():
            q = f(o, Vector(d), reach)[3]
            if q is not None: h += 1-(q/reach)**.5*.6
        A[i] = 1-h/n
    return A
def occlusion(items, bvh, n, reach):
    """items: list of (V, N); shared work over eight processes"""
    global BVH; BVH = bvh; V, N = np.vstack([i[0] for i in items]), np.vstack([i[1] for i in items]); s = np.array_split(np.arange(len(V)), 64)
    with mp.get_context('fork').Pool(8) as p: A = np.concatenate(p.map(rays, [(V[i], N[i], n, reach) for i in s]))
    c = np.cumsum([0]+[len(i[0]) for i in items]); return [A[a:b] for a, b in zip(c, c[1:])]
def boxuv(V, N, T, size, ao):
    n = np.abs(N[T].sum(1)); ax = n.argmax(1); key = T*3+ax[:, None]; u, inv = np.unique(key, return_inverse=True); v, a = u//3, u % 3; X = V[v]; uv = np.where((a == 0)[:, None], X[:, [1, 2]], np.where((a == 1)[:, None], X[:, [0, 2]], X[:, [0, 1]]))/size; return X, N[v], inv.reshape(-1, 3), uv, ao[v]
def mesh(name, V, N, T, ao, uv, mat, parent=None):
    w = (np.cross(V[T[:, 1]]-V[T[:, 0]], V[T[:, 2]]-V[T[:, 0]])*N[T].sum(1)).sum(1) < 0; T = np.where(w[:, None], T[:, ::-1], T); me = bpy.data.meshes.new(name); me.from_pydata(V.tolist(), [], T.tolist()); me.shade_smooth(); L = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', L)
    if uv is not None: me.uv_layers.new(name='uv').data.foreach_set('uv', uv[L].astype(np.float32).ravel())
    if ao is not None: me.uv_layers.new(name='ao').data.foreach_set('uv', np.stack([np.clip(ao[L], .004, .996), np.full(len(L), .5)], 1).astype(np.float32).ravel())
    me.normals_split_custom_set_from_vertices(N.tolist()); me.materials.append(mat); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); ob.parent = parent; return ob
def pack(items):
    G = {}
    for m, V, N, T, uv, ao in items:
        k = mats.JOIN.get(m, m)
        if m in mats.JOIN: uv = np.tile([(mats.KEYS[k].index(m)+.5)/mats.NP, .5], (len(V), 1))
        elif m in BOX: V, N, T, uv, ao = boxuv(V, N, T, BOX[m], ao)
        g = G.setdefault(k, [[], [], [], [], [], 0]); g[0].append(V); g[1].append(N); g[2].append(T+g[5]); g[3].append(np.zeros((len(V), 2)) if uv is None else uv); g[4].append(ao); g[5] += len(V)
    return {k: (np.vstack(g[0]), np.vstack(g[1]), np.concatenate(g[2]), None if k in PLAIN else np.vstack(g[3]), None if k in CLEAR else np.concatenate(g[4])) for k, g in G.items()}
def tree(gs):
    V, T, n = [], [], 0
    for v, t in gs: V.append(v); T.append(t+n); n += len(v)
    return BVHTree.FromPolygons(np.vstack(V).tolist(), np.concatenate(T).tolist())
for w in which:
    bpy.ops.wm.read_factory_settings(use_empty=True); d = pickle.load(open(f'{out}/car_{ID}_{w}.pkl', 'rb')); M = mats.materials(SPEC['colour'], SPEC); parts = [p for p in d['parts'] if len(p['T'])]; rr = dict(near=(36, 22), mid=(28, 20), far=(28, 20))[w]
    bvh = tree([(p['V']*[s, 1, 1], p['T']) for p in parts if p['mat'] not in SEE and p['group'] != 'driver' for s in ((1, -1) if p['mirror'] else (1,))]); need = [p for p in parts if p['mat'] not in CLEAR and p['name'] not in ('liner', 'headliner')]
    for p, a in zip(need, occlusion([(p['V'], p['N']) for p in need], bvh, rr[0], 1.2)): p['ao'] = a if p['mat'] not in ('chrome', 'lamp', 'tail') and p['group'] != 'badge' else np.maximum(a, .7)
    root = bpy.data.objects.new('car', None); bpy.context.scene.collection.objects.link(root); root['facts'] = json.dumps(d['facts']); groups = {}
    for p in parts:
        ao = p.get('ao', np.full(len(p['V']), .25 if p['name'] in ('liner', 'headliner') else 1.))
        for s in ((1, -1) if p['mirror'] else (1,)): groups.setdefault(p['group'], []).append((p['mat'], p['V']*[s, 1, 1], p['N']*[s, 1, 1], p['T'] if s > 0 else p['T'][:, ::-1], p.get('uv'), ao))
    print(w, 'occlusion', round(time.time()-t0)); total = 0
    for g, items in groups.items():
        for k, (V, N, T, uv, ao) in pack(items).items(): mesh(f'{g}_{k}', V, N, T, ao, uv, M[k], root); total += len(T)*(g != 'driver')
    for tag, o, (V, N, T, uv), pos in d['wheels']:
        items = [(k, *g, None) for k, g in o.items()]+[('rubber', V, N, T, uv)]; b = tree([(i[1], i[3]) for i in items]); A = occlusion([(i[1], i[2]) for i in items], b, rr[1], .25); items = [(*i, a) for i, a in zip(items, A)]; first = None
        for side, sx in (('left', 1), ('right', -1)):
            e = bpy.data.objects.new(f'wheel_{tag}_{side}', None); bpy.context.scene.collection.objects.link(e); e.parent = root; e.location = (sx*pos[0], pos[1], pos[2]); e.rotation_euler = (0, 0, 0 if sx > 0 else math.pi)
            if first is None: first = [mesh(f'wheel_{tag}_{k}', V_, N_, T_, ao, uv_, M[k], e) for k, (V_, N_, T_, uv_, ao) in pack(items).items()]
            else:
                for ob in first: c = bpy.data.objects.new(ob.name+'_r', ob.data); bpy.context.scene.collection.objects.link(c); c.parent = e
        total += 2*sum(len(o_.data.polygons) for o_ in first)
    f = f'{out}/{ID}_{w}.glb'; bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', export_yup=True, export_apply=False, export_normals=True, export_tangents=False, export_materials='EXPORT', export_image_format='AUTO', export_animations=False, export_skins=False, export_morph=False, export_extras=True); print(w, 'exported triangles', total, 'bytes', os.path.getsize(f), 'seconds', round(time.time()-t0), flush=True)
