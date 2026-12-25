"""low.py name ... : from work/<name>.blend make the near version (up to 9000 triangles) and the middle one (1500), one picture layout, and bake colour, cut-out, folds and shade. Result: work/<name>.npz and work/<name>-*.png"""
import sys; sys.path.insert(0, __import__('os').path.expanduser('~/apex-render/people/src'))
from paint import *
import json, time, traceback
from mathutils.bvhtree import BVHTree
RES = 1024
HEADB = ('neck', 'head', 'jaw', 'levator', 'oculi', 'orbic', 'oris', 'risor', 'special', 'tempor', 'tongue', 'eye'); HANDB = ('wrist', 'finger', 'metacarpal')
def dirs(n):
    i = np.arange(n) + .5; z = 1 - i / n * .97; a = i * 2.399963; r = np.sqrt(1 - z * z); return np.stack([r * np.cos(a), r * np.sin(a), z], 1)
FAN = [V(d) for d in dirs(26)]
def dup(o, name): n = o.copy(); n.data = o.data.copy(); n.name = name; bpy.context.collection.objects.link(n); return n
def region(o):
    g = {q.index: q.name for q in o.vertex_groups}; out = []
    for v in o.data.vertices:
        w = [(q.weight, g[q.group]) for q in v.groups if g[q.group] != 'pin' and not g[q.group].startswith(('Delete', 'helper', 'joint', 'body', 'scalp', 'Left', 'Right', 'Mid', 'seen', 'Helper'))]; n = max(w)[1] if w else ''; out.append(0 if n.startswith(HEADB) else 1 if n.startswith(HANDB) else 2)
    return np.array(out)
def drop(o, keep):
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep[f.index]], context='FACES'); bm.to_mesh(o.data); bm.free()
def split(o, r, k):
    n = dup(o, o.name + f'.{k}'); vr = r; keep = [max(set(q := [int(vr[i]) for i in f.vertices]), key=q.count) == k for f in n.data.polygons]; drop(n, keep); return n
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
def reduce(o, target, sym=False):
    t = tris(o)
    if t <= target: 
        only(o); m = o.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t'); return
    only(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = target / t; m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
def unhidden(objs):
    """Take away every face from which no ray gets out: skin under cloth, linings, socks in trousers."""
    vs, fs, k = [], [], 0
    for o in objs:
        if o.get('alpha'): continue
        vs += [v.co[:] for v in o.data.vertices]; fs += [[i + k for i in p.vertices] for p in o.data.polygons]; k += len(o.data.vertices)
    t = BVHTree.FromPolygons(vs, fs)
    def free(c, n):
        q = V((0, 0, 1)).rotation_difference(n); c = c + n * .0008; e = 0
        for d in FAN:
            if t.ray_cast(c, q @ d, 1.2)[0] is None: return True
        return False
    return free
def bake(kind, low, hi_, img, samples, ext=.009):
    s = bpy.context.scene; s.cycles.samples = samples; b = s.render.bake; b.use_selected_to_active = bool(hi_); b.cage_extrusion = ext; b.max_ray_distance = .03; b.margin = 2; b.margin_type = 'EXTEND'; b.use_clear = False
    for q in bpy.context.selected_objects: q.select_set(False)
    for h in hi_: h.select_set(True)
    low.select_set(True); bpy.context.view_layer.objects.active = low
    for m in low.data.materials:
        n = m.node_tree.nodes.get('TARGET') or m.node_tree.nodes.new('ShaderNodeTexImage'); n.name = 'TARGET'; n.image = img; m.node_tree.nodes.active = n
        for q in m.node_tree.nodes: q.select = q == n
    bpy.ops.object.bake(type=kind)
def emit(mats, what):
    for m in mats:
        t = m.node_tree; pr = t.nodes['Principled BSDF']; out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'); em = t.nodes.get('EMIT') or t.nodes.new('ShaderNodeEmission'); em.name = 'EMIT'; tint = t.nodes.get('TINT')
        for l in list(out.inputs['Surface'].links): t.links.remove(l)
        if what is None: t.links.new(pr.outputs[0], out.inputs['Surface']); continue
        for l in list(em.inputs['Color'].links): t.links.remove(l)
        if what == 'colour': 
            tint.inputs[7].default_value = (1, 1, 1, 1) if m.name not in OWN else (*OWN[m.name], 1); t.links.new(tint.outputs[2], em.inputs['Color'])
        else:
            a = pr.inputs['Alpha']; 
            if a.links: t.links.new(a.links[0].from_socket, em.inputs['Color'])
            else: em.inputs['Color'].default_value = (1, 1, 1, 1)
        t.links.new(em.outputs[0], out.inputs['Surface'])
OWN = {}
def collar(o, head):
    """A stand-up collar out of the open neck of a grown suit, so that nobody looks into it."""
    at = o.data.attributes['rest']; q = np.empty(len(o.data.vertices) * 3, np.float32); at.data.foreach_get('vector', q); y = q.reshape(-1, 3)[:, 1]; bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    es = [e for e in bm.edges if e.is_boundary and min(y[v.index] for v in e.verts) > 1.36]
    if len(es) < 8: bm.free(); print('no neck', o.name); return
    vs = {v for e in es for v in e.verts}; c = sum((v.co for v in vs), V((0, 0, 0))) / len(vs); up = (head - c).normalized(); base = {}
    for v in vs: q = v.co - c; h = q.dot(up); flat = q - up * h; base[v] = (flat.normalized(), flat.length, h)
    old = {v: v for v in vs}
    for rise, wide in ((.014, .55), (.030, .95), (.044, 1.0), (.047, .93), (.034, .86)):
        g = bmesh.ops.extrude_edge_only(bm, edges=es)['geom']; nv = [e for e in g if isinstance(e, bmesh.types.BMVert)]; es = [e for e in g if isinstance(e, bmesh.types.BMEdge)]; nw = {}
        for v in nv:
            b = next(w for e in v.link_edges for w in e.verts if w is not v and w in old); d, ln, h = base[old[b]]; nw[v] = old[b]; w = min(wide, 1); v.co = c + up * (h * (1 - .4 * w) + rise) + d * ((ln + (.074 - ln) * w) if wide > .93 or rise < .04 else .074 * wide)
        es = [e for e in es if all(v in nw for v in e.verts)]; old = nw
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); o.data.update(); print('collar', o.name, len(vs))
def image(name, col, data=True):
    i = bpy.data.images.new(name, RES, RES, alpha=False, float_buffer=False); i.generated_color = (*col, 1); 
    if data: i.colorspace_settings.name = 'Non-Color'
    return i
def go(n, near=8600, mid=1500):
    bpy.ops.wm.open_mainfile(filepath=HERE + f'/work/{n}.blend'); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.render.threads_mode = 'FIXED'; s.render.threads = 4
    keys = {k: {b: M(m) for b, m in v.items()} for k, v in json.loads(s['keys']).items()}; hi_ = [o for o in bpy.data.objects if o.type == 'MESH']; free = unhidden(hi_); low = []
    # ---- one colour per material number and person: whoever disagrees with the biggest part keeps his own colour for good
    helm = any('helmet' in h.name for h in hi_)
    for h in hi_:
        if helm and h['part'] == 'body' and 'head' in h.name: h['id'] = 0; h['tint'] = (.05, .05, .055)  # a fireproof hood under the helmet
        if 'overall' in h.name and n != 'arm' or 'coat' in h.name and n != 'fold': collar(h, V([keys['at']['head'][i][3] for i in range(3)]))
    for h in hi_:
        if h['id']:
            boss = max((q for q in hi_ if q['id'] == h['id'] or q.get('was') == h['id']), key=lambda q: sum(p.area for p in q.data.polygons))
            if max(abs(a - b) for a, b in zip(boss['tint'], h['tint'])) > .004: h['was'] = h['id']; h['own'] = True
    for h in hi_:
        if h.get('own'): h['id'] = 0
        h['self'] = bool(h.get('alpha')) or h['part'] == 'thing' or 'helmet' in h.name  # painted from itself, not from a finer shape
        if 'boots' in h.name:
            at = h.data.attributes['rest']; v = np.empty(len(h.data.vertices) * 3, np.float32); at.data.foreach_get('vector', v); z = v.reshape(-1, 3)[:, 1]; drop(h, [max(z[i] for i in f.vertices) < .125 for f in h.data.polygons])
    free = unhidden(hi_)
    # ---- how much each part is worth: triangles, and texels against the plain cloth
    for o in hi_:
        ident = o['id']; name = o.name; parts = []
        while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(next(l for l in o.data.uv_layers if not l.active_render))
        if len(o.data.uv_layers): o.data.uv_layers[0].name = 'src'
        else: o.data.uv_layers.new(name='src')
        body = o['part'] == 'body'
        if body and ('head' in name or 'hand' in name):
            r = region(o); 
            for k, bud, dens in ((0, 2300, 2.0), (1, 1500, 1.25), (2, 900, .85)):
                if (r == k).sum() > 50: parts.append((split(o, r, k), bud, dens))
        else:
            big = max(o.dimensions); w = {'eyebrow': (70, 1.6), 'low-poly': (150, 2.2), 'high-poly': (150, 2.2), 'glasses': (420, 1.0), 'shoes': (620, .9), 'boots': (620, .8), 'glove': (3600, 1.7), 'belt': (120, .5), 'hans': (260, .6), 'tether': (24, .4), 'buckle': (60, .5), 'hat': (460, 1.0), 'fedora': (420, .9), 'helmet': (1500, 1.1), 'robe_hood': (560, .9), 'overall': (3300, 1.0), 'coat': (1700, .95), '.top': (1700, 1.05), 'sweater': (1500, 1), '.bottom': (1300, .85), 'pants': (1200, .85), 'umbrella': (900, .5), 'stick': (150, .3), 'phone': (60, .8), 'cup': (280, .8), 'muffs': (420, .7), 'tyre': (640, .45), 'rim': (900, .6), 'gun': (420, .7), 'jack': (700, .5), 'board': (160, .8), 'flag': (700, .5), 'pole': (48, .3), 'roll': (150, .5)}
            hit = [v for q, v in w.items() if q in name]; hit = [(700, .8)] if n == 'driver' and 'glove' in name else [(4600, 1.0)] if n == 'arm' and 'overall' in name else hit; bud, dens = hit[0] if hit else ((1500, 1.0) if ident == HAIR else (300, .6)); parts.append((dup(o, name + '.l'), bud, dens))
        for q, bud, dens in parts:
            if o['part'] != 'thing' and not o.get('alpha'):
                nm = q.data.polygons; vv = q.data.vertices; g = {k.index: k.name for k in q.vertex_groups}; lips = [v.co for v in vv if any(g[w.group].startswith('oris') and w.weight > .5 for w in v.groups)] if o['part'] == 'body' and 'head' in q.name else []; mouth = sum(lips, V((0, 0, 0))) / len(lips) if lips else None
                under = lambda f: n == 'fold' and o['part'] == 'body' and sum(1 for i in f.vertices if any(g[w.group].startswith(('upperarm', 'shoulder', 'clavicle', 'breast', 'spine')) and w.weight > .3 for w in vv[i].groups)) * 2 > len(f.vertices)  # his shoulder would come through the jacket
                drop(q, [not under(f) and (mouth is not None and (f.center - mouth).length < .034 or free(f.center, f.normal) or any(free(vv[i].co * .8 + f.center * .2, f.normal) for i in f.vertices)) for f in nm])
            if not len(q.data.polygons): bpy.data.objects.remove(q); continue
            reduce(q, bud); q['bud'] = bud; q['dens'] = dens; q['kind'] = ident; q['cut'] = o['self']; q['src'] = name; low.append(q)
    total = sum(tris(q) for q in low); print('parts', [(q['src'][-24:], tris(q)) for q in low], total)
    if total > near:
        for q in low:
            if tris(q) > 300: reduce(q, int(tris(q) * near / total))
    # ---- soft normals of the fine shape
    for q in low:
        h = bpy.data.objects[q['src']]; only(q); bpy.ops.object.shade_smooth(); m = q.modifiers.new('n', 'DATA_TRANSFER'); m.object = h; m.use_loop_data = True; m.data_types_loops = {'CUSTOM_NORMAL'}; m.loop_mapping = 'POLYINTERP_NEAREST'; me = q.data; own_ = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', own_); own_ = own_.reshape(-1, 3); bpy.ops.object.modifier_apply(modifier='n')
        me = q.data; got = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', got); got = got.reshape(-1, 3); wrong = (got * own_).sum(1) < .35; got[wrong] = own_[wrong]; me.normals_split_custom_set(got.tolist())  # taken from a lining that looks the other way
    # ---- one layout for all: even density, more for faces and hands
    for q in low:
        me = q.data; at = me.uv_layers.new(name='atlas'); me.uv_layers.active = at
        if q['src'] in ('phone', 'cup', 'umbrella', 'stick', 'flag', 'pole', 'roll', 'tyre', 'rim', 'gun', 'jack', 'jackwheels', 'boardpole', 'board', 'muffs') or 'helmet' in q['src']: only(q); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.1, island_margin=.01); bpy.ops.object.mode_set(mode='OBJECT')
        elif q['cut']: pass
        else: only(q); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=False, margin=.004, margin_method='SCALED', merge_overlap=False, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
        me = q.data; at = me.uv_layers['atlas']; uv = np.empty(len(me.loops) * 2, np.float32); at.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); co = np.array([v.co for v in me.vertices]); a3 = a2 = 0
        for p in me.polygons:
            i = list(p.loop_indices); v = co[list(p.vertices)]; u = uv[i]; a3 += np.linalg.norm(np.cross(v[1] - v[0], v[2] - v[0])); a2 += abs(np.cross(u[1] - u[0], u[2] - u[0]))
        uv = (uv - uv.min(0)) * math.sqrt(a3 / max(a2, 1e-9)) * q['dens']; uv[:, 0] += low.index(q) * 20; at.data.foreach_set('uv', uv.ravel().astype(np.float32))
        fa = me.attributes.new('kind', 'INT', 'FACE'); fa.data.foreach_set('value', np.full(len(me.polygons), q['kind'], np.int32)); fb = me.attributes.new('piece', 'INT', 'FACE'); fb.data.foreach_set('value', np.full(len(me.polygons), low.index(q), np.int32)); fc = me.attributes.new('cut', 'INT', 'FACE'); fc.data.foreach_set('value', np.full(len(me.polygons), int(q['cut']), np.int32))
    cuts = [q['cut'] for q in low]; mids = [(q['bud'], q['src']) for q in low]
    for q in low: q.select_set(False)
    for q in low: q.select_set(True)
    bpy.context.view_layer.objects.active = low[0]; bpy.ops.object.join(); L = bpy.context.view_layer.objects.active; L.name = 'LOW'; L.data.uv_layers.active = L.data.uv_layers['atlas']
    only(L); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, margin=.004, margin_method='ADD', merge_overlap=True, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
    # ---- bake: solid parts from the fine shapes, cut-out parts from themselves
    me = L.data; cut = np.empty(len(me.polygons), np.int32); me.attributes['cut'].data.foreach_get('value', cut); A = dup(L, 'CUT'); drop(A, cut == 1); B = dup(L, 'SOLID'); drop(B, cut == 0); L.hide_render = True; solid = [h for h in hi_ if not h['self']]; hair = [h for h in hi_ if h['self']]; kinds = np.empty(len(B.data.polygons), np.int32); B.data.attributes['kind'].data.foreach_get('value', kinds); B2 = dup(B, 'SKIN'); drop(B2, kinds == 3); drop(B, kinds != 3)
    def own():  # skin takes its colour straight from its own picture: rays go astray between lips and lids
        if len(B2.data.polygons):
            for k in ('src', 'atlas'): B2.data.uv_layers[k].active_render = k == 'src'
            B2.data.uv_layers.active = B2.data.uv_layers['atlas']; bake('EMIT', B2, [], I['colour'], 4)
            for k in ('src', 'atlas'): B2.data.uv_layers[k].active_render = k == 'atlas'
            B2.data.materials.clear(); B2.data.materials.append(bm)
            for p in B2.data.polygons: p.material_index = 0
    bm = bpy.data.materials.new('B'); bm.use_nodes = True; BB = [(q, e) for q, e in ((B, .010), (B2, .0035)) if len(q.data.polygons)]
    for q, _ in BB[:1] if len(B.data.polygons) else []:
        q.data.materials.clear(); q.data.materials.append(bm)
        for p in q.data.polygons: p.material_index = 0
    OWN.clear(); OWN.update({m.name: tuple(h['tint']) for h in hi_ if h['id'] == 0 for m in h.data.materials if m}); mats = {m for h in hi_ for m in h.data.materials if m} | {m for m in A.data.materials if m}
    I = {'colour': image('colour', (1, 0, 1), False), 'alpha': image('alpha', (1, 1, 1)), 'normal': image('normal', (.5, .5, 1)), 'shade': image('shade', (1, 1, 1))}
    for q in (A, B, B2): q.visible_shadow = q.visible_diffuse = q.visible_glossy = q.visible_transmission = False
    w = bpy.data.worlds.new('w'); s.world = w; w.light_settings.distance = .55
    seen = lambda on, objs: [setattr(o, 'hide_render', not on) for o in objs]
    fine_ = lambda what, img, n: [bake(what, q, solid, img, n, e) for q, e in BB if q is not B2 or what == 'AO']; has = len(A.data.polygons) > 0
    if has: [setattr(A.data.uv_layers[k], 'active_render', k == 'src') for k in ('src', 'atlas')]; A.data.uv_layers.active = A.data.uv_layers['atlas']
    seen(False, hair); emit(mats, 'colour'); own(); fine_('EMIT', I['colour'], 4); has and bake('EMIT', A, [], I['colour'], 4)
    emit(mats, 'alpha'); has and bake('EMIT', A, [], I['alpha'], 4)
    emit(mats, None); fine_('NORMAL', I['normal'], 8); has and bake('NORMAL', A, [], I['normal'], 8)
    seen(True, hair); f = bpy.data.meshes.new('floor'); f.from_pydata([(-3, -3, 0), (3, -3, 0), (3, 3, 0), (-3, 3, 0)], [], [(0, 1, 2, 3)]); fo = bpy.data.objects.new('floor', f); bpy.context.collection.objects.link(fo); fine_('AO', I['shade'], 64); seen(False, hair); has and bake('AO', A, [], I['shade'], 64)
    a = {k: (lambda q: (i.pixels.foreach_get(q), q.reshape(RES, RES, 4))[1])(np.empty(RES * RES * 4, np.float32)) for k, i in I.items()}; c = a['colour']; have = ~((c[..., 0] > .99) & (c[..., 1] < .01) & (c[..., 2] > .99)); bare = ~have; astray = have & ((a['normal'][..., 2] < .62) | (a['shade'][..., 0] < .03)); have &= ~astray  # rays that met a lining or another garment
    for _ in range(48):  # colours run on past the edge of each piece
        edge = np.zeros_like(have); src = {k: np.zeros_like(v) for k, v in a.items()}; n_ = np.zeros(have.shape, np.float32)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            hh = np.roll(have, (dy, dx), (0, 1)); n_ += hh
            for k in a: src[k] += np.roll(a[k], (dy, dx), (0, 1)) * hh[..., None]
        new = ~have & (n_ > 0)
        for k in a: a[k][new] = src[k][new] / n_[new][:, None]
        have |= new
    skin = image('skin', (0, 0, 0))
    if len(B2.data.polygons):
        em = bpy.data.materials.new('white'); em.use_nodes = True; emit([em], None); em.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (1, 1, 1, 1); em.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 1; B2.data.materials.clear(); B2.data.materials.append(em); bake('EMIT', B2, [], skin, 1); q = np.empty(RES * RES * 4, np.float32); skin.pixels.foreach_get(q); k = q.reshape(RES, RES, 4)[..., 0] > .5; a['shade'][k, :3] = .42 + .58 * a['shade'][k, :3]
    a['shade'][..., :3] = np.maximum(a['shade'][..., :3], .2); a['colour'][~have] = (.5, .5, .5, 1); lost = astray & ~have; a['colour'][lost, :3] = .74; a['normal'][lost, :3] = (.5, .5, 1); a['shade'][lost, :3] = .5
    for k, i in I.items(): i.pixels.foreach_set(a[k].ravel()); i.update()
    print('used', round(1 - bare.mean(), 2), 'astray', round(astray.mean(), 3))
    for k, i in I.items(): i.filepath_raw = HERE + f'/work/{n}-{k}.png'; i.file_format = 'PNG'; i.save()
    # ---- numbers for the game: near and middle
    out = {}
    def read(o, tag):
        me = o.data; me.calc_loop_triangles(); nl = len(me.loops); lv = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', lv); uv = np.empty(nl * 2, np.float32); me.uv_layers['atlas'].data.foreach_get('uv', uv); no = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', no); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co)
        t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', t); tp = np.empty(len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('polygon_index', tp); kd = np.empty(len(me.polygons), np.int32); me.attributes['kind'].data.foreach_get('value', kd); ct = np.empty(len(me.polygons), np.int32); me.attributes['cut'].data.foreach_get('value', ct); lk = np.empty(nl, np.int32); lp = np.concatenate([np.full(p.loop_total, p.index) for p in me.polygons]); co = co.reshape(-1, 3); uv = uv.reshape(-1, 2); no = no.reshape(-1, 3)
        # corners that agree become one vertex
        key = np.concatenate([lv[:, None], np.round(uv * 4096).astype(np.int64), np.round(no * 14).astype(np.int64), kd[lp][:, None]], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        g = {q.index: q.name for q in o.vertex_groups}; bn = keys['at']; W = [[(q.weight, g[q.group]) for q in v.groups if g.get(q.group) in bn] for v in me.vertices]; P0 = co[lv[first]]; d = {}
        for k, mv in keys.items():
            if k in ('at', '0'): continue
            rel = {b: np.array(mv[b] @ bn[b].inverted()) for b in bn}; mats4 = []
            for ws in W:
                ws = sorted(ws, reverse=True)[:4]; t0 = sum(w for w, _ in ws); mats4.append(sum((w / t0 * rel[b] for w, b in ws), np.zeros((4, 4))) if t0 > 0 else np.eye(4))
            m4 = np.array(mats4)[lv[first]]; p1 = np.einsum('nij,nj->ni', m4[:, :3, :3], P0) + m4[:, :3, 3]; n1 = np.einsum('nij,nj->ni', m4[:, :3, :3], no[first]); d[k] = (p1, n1 / np.maximum(np.linalg.norm(n1, axis=1, keepdims=True), 1e-6))
        flip = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1).astype(np.float32); out[tag + '_pos'] = flip(P0); out[tag + '_nor'] = flip(no[first]); out[tag + '_uv'] = uv[first]; out[tag + '_kind'] = kd[lp][first].astype(np.uint8); out[tag + '_tri'] = inv[t].reshape(-1, 3).astype(np.uint32)
        for k, (p1, n1) in d.items(): out[f'{tag}_pos_{k}'] = flip(p1); out[f'{tag}_nor_{k}'] = flip(n1)
        if s.get('weigh'):
            groups = [('upperarm', 'shoulder', 'clavicle'), ('lowerarm',), ('wrist', 'finger', 'metacarpal')]; Q = np.array([[sum(w for w, b in ws if b.startswith(q)) for q in groups] for ws in W], np.float32); bad = Q.sum(1) < 1e-4; Q[bad, 0] = 1; Q /= Q.sum(1, keepdims=True); out[tag + '_w'] = Q[lv[first]]
        print(tag, len(first), 'vertices', len(t) // 3, 'triangles')
    read(L, 'near'); pc = np.empty(len(L.data.polygons), np.int32); L.data.attributes['piece'].data.foreach_get('value', pc); ms = []; tot = len(pc)
    for i in range(len(cuts)):
        if not (pc == i).any(): continue
        q = dup(L, f'mid{i}'); drop(q, pc == i); bud, src = mids[i]
        if 'eyebrow' in src or 'poly' in src and mid < 1000: bpy.data.objects.remove(q); continue
        share = .8 if 'overall' in src else 1.25 if cuts[i] else 1; reduce(q, max(12, int(tris(q) / tot * mid * share))); ms.append(q)
    for q in bpy.context.selected_objects: q.select_set(False)
    for q in ms: q.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]; bpy.ops.object.join(); Z = bpy.context.view_layer.objects.active; read(Z, 'mid')
    T = np.ones((7, 3), np.float32)
    for h in hi_:
        if h['id']: T[h['id']] = np.array(h['tint'])
    out['tint'] = T; np.savez_compressed(HERE + f'/work/{n}.npz', **out)
    # ---- the near version with its pictures, as the game will show it
    return L
def dress(o, n, tint):
    """Material from the baked pictures, for a look in Blender."""
    m = bpy.data.materials.new('baked'); m.use_nodes = True; t = m.node_tree; N.t = t; pr = t.nodes['Principled BSDF']; pr.inputs['Roughness'].default_value = .75; uvn = t.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'atlas'; tex = {}
    for k in ('colour', 'alpha', 'normal', 'shade'):
        q = t.nodes.new('ShaderNodeTexImage'); q.image = bpy.data.images.load(HERE + f'/work/{n}-{k}.png', check_existing=False); q.image.colorspace_settings.name = 'sRGB' if k == 'colour' else 'Non-Color'; t.links.new(uvn.outputs[0], q.inputs[0]); tex[k] = q
    at = t.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'tinted'; mu = lambda a, b: (lambda x: (setattr(x, 'data_type', 'RGBA'), setattr(x, 'blend_type', 'MULTIPLY'), setattr(x.inputs['Factor'], 'default_value', 1), t.links.new(a, x.inputs[6]), t.links.new(b, x.inputs[7]), x.outputs[2])[-1])(t.nodes.new('ShaderNodeMix'))
    c = mu(tex['colour'].outputs[0], at.outputs['Color']); g = t.nodes.new('ShaderNodeCombineColor'); v = N(tex['shade'].outputs[0]) ** .35; [t.links.new(v.s, g.inputs[i]) for i in range(3)]; t.links.new(mu(c, g.outputs[0]), pr.inputs['Base Color'])
    nm = t.nodes.new('ShaderNodeNormalMap'); nm.uv_map = 'atlas'; t.links.new(tex['normal'].outputs[0], nm.inputs['Color']); t.links.new(nm.outputs[0], pr.inputs['Normal']); q = N(tex['alpha'].outputs[0]); t.links.new(N.m('GREATER_THAN', q, .45).s, pr.inputs['Alpha'])
    me = o.data; kd = np.empty(len(me.polygons), np.int32); me.attributes['kind'].data.foreach_get('value', kd); a = me.attributes.new('tinted', 'FLOAT_COLOR', 'CORNER'); lp = np.concatenate([np.full(p.loop_total, kd[p.index]) for p in me.polygons]); a.data.foreach_set('color', np.concatenate([tint[lp], np.ones((len(lp), 1))], 1).astype(np.float32).ravel()); me.materials.clear(); me.materials.append(m)
    for p in me.polygons: p.material_index = 0
if __name__ == '__main__':
    for n in sys.argv[sys.argv.index('--') + 1:]:
        t = time.time()
        try:
            L = go(n, *{'driver': (4600, 1300), 'arm': (8200, 2600)}.get(n, (8600, 1500))); tint = np.load(HERE + f'/work/{n}.npz')['tint']
            for o in list(bpy.data.objects):
                if o is not L: bpy.data.objects.remove(o, do_unlink=True)
            L.hide_render = False; dress(L, n, tint); s = bpy.context.scene; daylight(s, (560, 640), 16); camera(s, (.9, -3.7, 1.45), (0, -.1, .88), 58); shoot(s, HERE + f'/out/low-{n}-a.jpg'); camera(s, (-2.8, -2.3, 1.45), (0, -.1, .88), 55); shoot(s, HERE + f'/out/low-{n}-b.jpg')
            k = json.loads(s['keys'])['at']['head']; c = V((k[0][3], k[1][3] - .03, k[2][3] + .03)); camera(s, c + V((.35, -1, .12)).normalized() * 1.2, c, 85); shoot(s, HERE + f'/out/low-{n}-c.jpg'); print('ok', n, round(time.time() - t), 's')
        except Exception: traceback.print_exc(); print('FAILED', n)
