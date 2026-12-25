"""Small solid shapes: turned parts, tubes, boxes with bevels, grids, subdivided cages, lettering."""
import bpy, bmesh, numpy as np, math
from mathutils import Vector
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
    """profile [(axial, radius)] turned around the axis; outside when radius grows with falling axial"""
    prof = np.asarray(prof, float); a = np.linspace(0, 2*np.pi, n, endpoint=False) if arc is None else np.linspace(*arc, n); r = prof[None, :, 1]; P = np.stack([np.broadcast_to(prof[None, :, 0], (n, len(prof))), r*np.cos(a)[:, None], r*np.sin(a)[:, None]], -1); g = grid(P, arc is None, False, angle)
    return g if axis == 'x' else move(g, {'y': rot('z', math.pi/2), 'z': rot('y', -math.pi/2)}[axis])
def tube(path, r, n=8, closed=False, ry=None, caps=True, angle=50):
    p = np.asarray(path, float); r = np.broadcast_to(np.asarray(r, float), (len(p),)); d = np.roll(p, -1, 0)-np.roll(p, 1, 0)
    if not closed: d[0] = p[1]-p[0]; d[-1] = p[-1]-p[-2]
    d /= np.linalg.norm(d, axis=1, keepdims=True); up = np.eye(3)[[2, 0, 1][int(np.argmin([abs(d[:, 2]).max()-.05, abs(d[:, 0]).max(), abs(d[:, 1]).max()]))]]; s = np.cross(d, up); s /= np.linalg.norm(s, axis=1, keepdims=True); t = np.cross(s, d); a = np.linspace(0, 2*np.pi, n, endpoint=False); k = 1 if ry is None else ry
    P = p[:, None]+r[:, None, None]*(np.cos(a)[None, :, None]*s[:, None]+k*np.sin(a)[None, :, None]*t[:, None]); g = grid(P, closed, True, angle)
    if closed or not caps: return g
    V, F = P.reshape(-1, 3), []; m = len(p)-1; F = [[0, k+1, k] if False else [0, k, k+1] for k in range(1, n-1)]+[[m*n, m*n+k+1, m*n+k] for k in range(1, n-1)]; return join(g, harden(V, np.array(F)[:, ::-1]*1, angle))
def box(size, r=.004, seg=2, angle=50):
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1); [setattr(v, 'co', Vector([v.co[k]*size[k] for k in range(3)])) for v in b.verts]
    if r: bmesh.ops.bevel(b, geom=b.edges[:], offset=r, segments=seg, profile=.5, affect='EDGES')
    bmesh.ops.triangulate(b, faces=b.faces[:]); b.verts.index_update(); V = np.array([v.co[:] for v in b.verts]); T = np.array([[v.index for v in f.verts] for f in b.faces]); b.free(); return harden(V, T, angle)
def prism(poly, depth, r=0, angle=40):
    """outline in the xy plane pulled along z, front face at z = 0 with a small bevel"""
    from mathutils.geometry import tessellate_polygon
    p = np.asarray(poly, float); n = len(p); c = p.mean(0); d = p-c; ln = np.linalg.norm(d, axis=1, keepdims=True); inner = p-d/ln*r; V = np.vstack([np.c_[inner, np.zeros(n)], np.c_[p, np.full(n, -r)], np.c_[p, np.full(n, -depth)]]); T = [list(t) for t in tessellate_polygon([[Vector((*q, 0)) for q in inner]])]; k = np.arange(n); f = (k+1) % n
    a = np.cross(V[T[0][1]]-V[T[0][0]], V[T[0][2]]-V[T[0][0]])[2]; T = np.array(T) if a > 0 else np.array(T)[:, ::-1]; s = sum(p[i, 0]*p[(i+1) % n, 1]-p[(i+1) % n, 0]*p[i, 1] for i in range(n)) > 0; W = []
    for o in (0, n): q = np.stack([k+o, k+o+n, f+o+n, f+o], 1); W.append(tri(q if s else q[:, ::-1]))
    return harden(V, np.concatenate([T]+W), angle)
def subd(V, F, level=2, crease=None):
    me = bpy.data.meshes.new('t'); me.from_pydata(np.asarray(V, float).tolist(), [], [list(map(int, f)) for f in F]); me.update(calc_edges=True); ob = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(ob)
    if crease:
        at = me.attributes.new('crease_edge', 'FLOAT', 'EDGE')
        for e in me.edges: at.data[e.index].value = crease.get(frozenset(e.vertices[:]), 0)
    m = ob.modifiers.new('s', 'SUBSURF'); m.levels = level; dg = bpy.context.evaluated_depsgraph_get(); dg.update(); ev = ob.evaluated_get(dg); e = ev.to_mesh(); W = np.array([v.co[:] for v in e.vertices]); Q = np.array([p.vertices[:] for p in e.polygons]); ev.to_mesh_clear(); bpy.data.objects.remove(ob); return harden(W, tri(Q), 60)
def shell(P, thick, level=1, angle=60):
    """grid of control points with a back side, closed at the rim, subdivided; thick may be an array"""
    P = np.asarray(P, float); nu, nv = P.shape[:2]; du = np.gradient(P, axis=0); dv = np.gradient(P, axis=1); n = np.cross(du, dv); n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9); B = P-n*np.asarray(thick)[..., None] if np.ndim(thick) else P-n*thick; V = np.vstack([P.reshape(-1, 3), B.reshape(-1, 3)]); o = nu*nv; F = []
    for i in range(nu-1):
        for j in range(nv-1): a = [i*nv+j, (i+1)*nv+j, (i+1)*nv+j+1, i*nv+j+1]; F.append(a); F.append([o+k for k in a[::-1]])
    for i in range(nu-1): F.append([(i+1)*nv, i*nv, o+i*nv, o+(i+1)*nv]); a = i*nv+nv-1; F.append([a, a+nv, o+a+nv, o+a])
    for j in range(nv-1): F.append([j, j+1, o+j+1, o+j]); a = (nu-1)*nv+j; F.append([a+1, a, o+a, o+a+1])
    return subd(V, F, level)
def fontfile(): return bpy.data.fonts.get('Montserrat-ExtraBold') or bpy.data.fonts.load('/usr/share/fonts/julietaula-montserrat/Montserrat-ExtraBold.otf', check_existing=True)
def text(s, size=.05, depth=.001, res=2, bold=False, spacing=1.0, font=False, shear=0):
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = size; c.extrude = depth; c.resolution_u = res; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.space_character = spacing; c.shear = shear; c.font = fontfile() if font else c.font; ob = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(ob); dg = bpy.context.evaluated_depsgraph_get(); dg.update(); me = ob.evaluated_get(dg).to_mesh(); me.calc_loop_triangles(); V = np.array([v.co[:] for v in me.vertices]); T = np.array([t.vertices[:] for t in me.loop_triangles]); ob.evaluated_get(dg).to_mesh_clear(); bpy.data.objects.remove(ob); return harden(V, T, 30)

def decimate(g, ratio):
    """fewer triangles for a smooth part; the exact normals are read back from the dense part"""
    from mathutils.bvhtree import BVHTree
    V, N, T = g; me = bpy.data.meshes.new('d'); me.from_pydata(V.tolist(), [], T.tolist()); ob = bpy.data.objects.new('d', me); bpy.context.scene.collection.objects.link(ob); m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True; dg = bpy.context.evaluated_depsgraph_get(); dg.update(); ev = ob.evaluated_get(dg); e = ev.to_mesh(); W = np.array([v.co[:] for v in e.vertices]); Q = np.array([p.vertices[:] for p in e.polygons]); ev.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    W[np.abs(W[:, 0]) < 2e-4, 0] = 0; b = BVHTree.FromPolygons(V.tolist(), T.tolist()); fn = np.zeros_like(W); c = np.cross(W[Q[:, 1]]-W[Q[:, 0]], W[Q[:, 2]]-W[Q[:, 0]]); [np.add.at(fn, Q[:, k], c) for k in range(3)]; fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12); M = np.zeros_like(W); tn = np.cross(V[T[:, 1]]-V[T[:, 0]], V[T[:, 2]]-V[T[:, 0]]); tn /= np.maximum(np.linalg.norm(tn, axis=1, keepdims=True), 1e-12)
    for i, p in enumerate(W):
        r = b.find_nearest(Vector(p)); q, k = np.array(r[0]), r[2]
        if tn[k]@fn[i] < .3:
            near = b.find_nearest_range(Vector(p), r[3]+.004); near = max(near, key=lambda z: tn[z[2]]@fn[i]) if near else r; q, k = np.array(near[0]), near[2]
        A, B, C = V[T[k]]; e1, e2, h = B-A, C-A, q-A; a, bb, d = e1@e1, e1@e2, e2@e2; D = max(a*d-bb*bb, 1e-18); v = (d*(h@e1)-bb*(h@e2))/D; w = (a*(h@e2)-bb*(h@e1))/D; n = N[T[k, 0]]*(1-v-w)+N[T[k, 1]]*v+N[T[k, 2]]*w; M[i] = n/max(np.linalg.norm(n), 1e-12)
    return W, M, Q
