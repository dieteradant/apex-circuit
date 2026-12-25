"""Cloth: garments are cut into loose pieces, made finer, moved with the body from its rest pose into the pose and left to settle, so that every fold belongs to the pose."""
from lib import *

def pieces(o):
    """Connected pieces of a mesh as (vertex indices, lowest, highest, width) in the rest pose."""
    me = o.data; n = len(me.vertices); par = np.arange(n)
    def root(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for e in me.edges: a, b = root(e.vertices[0]), root(e.vertices[1]); par[a] = b
    r = np.array([root(i) for i in range(n)]); co = np.array([v.co for v in me.vertices]); out = []
    for k in np.unique(r): ix = np.where(r == k)[0]; c = co[ix]; out.append((ix, c[:, 2].min(), c[:, 2].max(), np.ptp(c[:, 0]), c.mean(0)))
    return sorted(out, key=lambda q: -len(q[0]))
def cut(o, idx, name):
    """A copy of o that holds only these vertices."""
    n = o.copy(); n.data = o.data.copy(); n.name = name; n.hide_render = n.hide_viewport = False; bpy.context.collection.objects.link(n); keep = set(int(i) for i in idx); bm = bmesh.new(); bm.from_mesh(n.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index not in keep], context='VERTS'); bm.to_mesh(n.data); bm.free(); return n
def fine(o, levels):
    """Subdivide for good, before the armature."""
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts if v.is_boundary], dist=.0025); bm.to_mesh(o.data); bm.free(); only(o); mods = [(m.name, m.object) for m in o.modifiers if m.type == 'ARMATURE']
    for m in list(o.modifiers): o.modifiers.remove(m)
    if levels: m = o.modifiers.new('s', 'SUBSURF'); m.levels = levels; m.render_levels = levels; bpy.ops.object.modifier_apply(modifier='s')
    for n, r in mods: m = o.modifiers.new(n, 'ARMATURE'); m.object = r
def outside(o, body, gap, reach=.06, rounds=3):
    """Lift a garment off the skin (or off another garment) wherever it lies closer than gap or inside; smooth where it was lifted."""
    from mathutils.bvhtree import BVHTree
    bm = bmesh.new(); bm.from_mesh(body.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index >= 13380 and len(body.data.vertices) > 19000], context='VERTS'); bm.normal_update(); t = BVHTree.FromBMesh(bm); bm.free(); me = o.data; ring = [[] for _ in me.vertices]
    for e in me.edges: a, b = e.vertices; ring[a].append(b); ring[b].append(a)
    for r in range(rounds):
        hit = []
        for v in me.vertices:
            q, n, _, d = t.find_nearest(v.co, reach)
            if q is None: continue
            s = (v.co - q).dot(n)
            if s < gap and (s > -reach * .7): v.co += n * (gap - s); hit.append(v.index)
        if r < rounds - 1:
            new = {i: me.vertices[i].co * .5 + sum((me.vertices[j].co for j in ring[i]), V()) / len(ring[i]) * .5 for i in hit if ring[i]}
            for i, c in new.items(): me.vertices[i].co = c
def collider(p, fat=-.003):
    b = p.body; c = cut(b, range(13380), 'collider'); c.modifiers.clear(); 
    if fat:
        no = [v.normal.copy() for v in c.data.vertices]
        for v, n in zip(c.data.vertices, no): v.co += n * fat
    m = c.modifiers.new('a', 'ARMATURE'); m.object = p.rig; k = c.modifiers.new('k', 'COLLISION'); st = c.collision; st.thickness_outer = .003; st.thickness_inner = .03; st.cloth_friction = 6; st.damping = .5; c.hide_render = True; return c
KIND = dict(tee=dict(mass=.2, tension=14, bend=.9, loose=-.022), shirt=dict(mass=.24, tension=18, bend=1.6, loose=-.03), jeans=dict(mass=.45, tension=28, bend=3.2, loose=-.026), coat=dict(mass=.5, tension=30, bend=6, loose=-.035), rain=dict(mass=.16, tension=20, bend=1.8, loose=-.045), suit=dict(mass=.32, tension=24, bend=2.2, loose=-.045))
def drape(o, kind, pin, hit=True, self_hit=False, **over):
    """pin: function of the rest position (x, y up, z forwards) -> how firmly the cloth is held, 0..1"""
    k = {**KIND[kind], **over}; g = o.vertex_groups.new(name='pin'); 
    for v in o.data.vertices: w = max(0, min(1, pin(v.co.x, v.co.z, -v.co.y))); g.add([v.index], w, 'REPLACE')
    big = pieces(o)
    for q in big[1:]:
        if len(q[0]) < .2 * len(big[0][0]): g.add([int(i) for i in q[0]], 1, 'REPLACE')  # collar, buttons, belt loops: go with the body
    m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; c = m.collision_settings; s.quality = 8; s.mass = k['mass'] * .3; s.air_damping = 1.2; s.tension_stiffness = k['tension']; s.compression_stiffness = k['tension'] * .6; s.shear_stiffness = k['tension'] * .35; s.bending_stiffness = k['bend']; s.tension_damping = 8; s.compression_damping = 8; s.shear_damping = 8; s.bending_damping = .8; s.vertex_group_mass = 'pin'; s.pin_stiffness = 2; s.shrink_min = k['loose']
    c.use_collision = True; c.collision_quality = 4; c.distance_min = .004; c.use_self_collision = self_hit; c.self_distance_min = .003; c.self_friction = 5
    m.point_cache.frame_start = 1; m.point_cache.frame_end = 200
    if hit: h = o.modifiers.new('hit', 'COLLISION'); o.collision.thickness_outer = .003; o.collision.thickness_inner = .01; o.collision.cloth_friction = 8
    return m
def settle(p, pose, reach=32, end=58, mid=None):
    s = bpy.context.scene; s.frame_start = 1; s.frame_end = end; p.quiet(True); rest = {n: M() for n in pose}; p.key(1, rest); p.key(3, rest)
    if mid: p.key((reach + 3) // 2, mid)
    p.key(reach, pose); act = p.rig.animation_data.action
    # hold still after arriving
    p.key(end, pose); p.quiet(False)
    for f in range(1, end + 1): s.frame_set(f)

def iron(o, rounds=5):
    """Take the crumple the size of the net out of fallen cloth; folds stay (smooth, then swell back)."""
    me = o.data; n = len(me.vertices); co = np.empty(n * 3, np.float64); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); e = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); deg = np.bincount(e.ravel(), minlength=n)[:, None].astype(float)
    cnt = np.zeros(n, int); ek = {}
    for p in me.polygons:
        for k in p.edge_keys: ek[k] = ek.get(k, 0) + 1
    rim = np.zeros(n, bool); rim[[v for k, c in ek.items() if c == 1 for v in k]] = True; inner = ~(rim[e[:, 0]] ^ rim[e[:, 1]]) | True
    for i in range(rounds):
        for w in (.55, -.5):
            a = np.zeros_like(co); np.add.at(a, e[:, 0], co[e[:, 1]]); np.add.at(a, e[:, 1], co[e[:, 0]]); d = a / np.maximum(deg, 1) - co
            if rim.any():  # an edge is smoothed along itself
                er = e[rim[e[:, 0]] & rim[e[:, 1]]]; b = np.zeros_like(co); c = np.zeros((n, 1)); np.add.at(b, er[:, 0], co[er[:, 1]]); np.add.at(b, er[:, 1], co[er[:, 0]]); np.add.at(c, er[:, 0], 1); np.add.at(c, er[:, 1], 1); d[rim] = (b[rim] / np.maximum(c[rim], 1) - co[rim])
            co = co + d * w
    me.vertices.foreach_set('co', co.ravel()); me.update()
