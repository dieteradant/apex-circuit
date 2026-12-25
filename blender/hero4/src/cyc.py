"""The packed car in Cycles: the same corners, the same three sheets and the same rule for the colours as the game's shader. Called by scene.py."""
import os, numpy as np, bpy, mats, view
from looks import LOOK
lin = lambda h: tuple((c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4) for c in (int(h[i:i+2], 16)/255 for i in (0, 2, 4)))
def pixels(path):
    im = bpy.data.images.load(path); w, h = im.size; q = np.empty(w*h*4, np.float32); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; im.pixels.foreach_get(q); return q.reshape(h, w, 4)[::-1]
def car(out, kind, level, paint, second=None, third=None, number='', metal=.35):
    """builds the car; second None: plain paint"""
    Z = np.load(f'{out}/cyc_{kind}_{level}.npz', allow_pickle=True); M = {}
    def mat(n):
        if n in M: return M[n]
        m = bpy.data.materials.new(n); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; I = b.inputs; q = LOOK[n]; I['Base Color'].default_value = (*q[0], 1); I['Roughness'].default_value = q[1]; I['Metallic'].default_value = q[2]
        if len(q) > 3: I['Emission Color'].default_value = (*q[3], 1); I['Emission Strength'].default_value = dict(lamp=9., lamp_dim=3., tail=2.6, tail_dim=1., redlens=.1, screen=.6).get(n, 1.)
        def tx(im, uv='uv'): x = t.nodes.new('ShaderNodeTexImage'); x.image = im; u = t.nodes.new('ShaderNodeUVMap'); u.uv_map = uv; t.links.new(u.outputs[0], x.inputs[0]); return x
        def nrm(im, s=1., socks=('Normal',), space='TANGENT'): k = t.nodes.new('ShaderNodeNormalMap'); k.uv_map = 'uv'; k.space = space; k.inputs['Strength'].default_value = s; t.links.new(tx(im).outputs[0], k.inputs['Color']); [t.links.new(k.outputs[0], I[v]) for v in socks]
        def occ(col):   # corner occlusion darkens the colour a little: the picture has its own shadows, this only keeps cracks calm
            pass
        if n == 'glass': I['Transmission Weight'].default_value = 1; I['IOR'].default_value = 1.01; I['Coat Weight'].default_value = 1; I['Coat Roughness'].default_value = 0; I['Base Color'].default_value = (.62, .66, .65, 1); I['Roughness'].default_value = 0
        elif n == 'carbon': c, k, _ = mats.carbon(); t.links.new(tx(mats.image('carbon', c)).outputs[0], I['Base Color']); nrm(mats.image('carbon_n', k, False), .55); I['Roughness'].default_value = .42; I['Coat Weight'].default_value = .25; I['Coat Roughness'].default_value = .25
        elif n == 'mesh': c, k = mats.hexmesh(); x = tx(mats.image('mesh', c)); g = t.nodes.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .5; t.links.new(x.outputs[1], g.inputs[0]); t.links.new(g.outputs[0], I['Alpha']); nrm(mats.image('mesh_n', k, False))
        elif n == 'radiator': t.links.new(tx(mats.image('radiator', mats.radiator())).outputs[0], I['Base Color'])
        elif n == 'rubber' and level == 'near':
            import lib; k, c, r = mats.tyretex(lib); t.links.new(tx(mats.image('tyre', c)).outputs[0], I['Base Color']); nrm(mats.image('tyre_n', k, False)); r = tx(mats.image('tyre_r', np.repeat(r[..., None], 3, 2), False)); t.links.new(r.outputs[0], I['Roughness'])
        elif n in ('trim', 'satin', 'suede', 'interior'): x = t.nodes.new('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = 900; g = t.nodes.new('ShaderNodeNewGeometry'); t.links.new(g.outputs['Position'], x.inputs[0]); k = t.nodes.new('ShaderNodeBump'); k.inputs['Strength'].default_value = .12; k.inputs['Distance'].default_value = .001; t.links.new(x.outputs[0], k.inputs['Height']); t.links.new(k.outputs[0], I['Normal'])
        elif n == 'paint': skin(t, I, tx, nrm)
        M[n] = m; return m
    def skin(t, I, tx, nrm):
        N, L = t.nodes, t.links
        def math(op, a, b=None, c=None, clamp=False):
            n = N.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
            for i, v in enumerate((a, b, c)):
                if v is None: continue
                if isinstance(v, (int, float)): n.inputs[i].default_value = v
                else: L.new(v, n.inputs[i])
            return n.outputs[0]
        def mix(f, a, b):
            n = N.new('ShaderNodeMix'); n.data_type = 'RGBA'; L.new(f, n.inputs[0])
            for i, v in ((6, a), (7, b)):
                if isinstance(v, tuple): n.inputs[i].default_value = (*v, 1)
                else: L.new(v, n.inputs[i])
            return n.outputs[2]
        def sheet(name, px): im = mats.image(name, np.ascontiguousarray(px[::-1]), False); im.alpha_mode = 'CHANNEL_PACKED'; x = tx(im); x.extension = 'EXTEND'; s = N.new('ShaderNodeSeparateColor'); L.new(x.outputs[0], s.inputs[0]); return s.outputs[0], s.outputs[1], s.outputs[2], x.outputs[1]
        import json, struct; d = open(f'{out}/{kind}_near.glb', 'rb').read(); numbers = json.loads(d[20:20+struct.unpack('<I', d[12:16])[0]])['extras']['sheets']['numbers']
        def place(q):
            u = N.new('ShaderNodeUVMap'); u.uv_map = 'uv'; s = N.new('ShaderNodeSeparateXYZ'); L.new(u.outputs[0], s.inputs[0]); x = math('MULTIPLY_ADD', s.outputs[0], 1/q['half'], -q['at'][0]/q['half']); y = math('MULTIPLY_ADD', math('SUBTRACT', 1., s.outputs[1]), 1/q['half'], -q['at'][1]/q['half'])
            return (y, x) if q['chart'] == 'top' else (math('MULTIPLY', x, -1.), y) if q['chart'] == 'right' else (x, y)
        k = pixels(f'{out}/{kind}_mask.webp').copy(); k[..., 3] = (1-k[..., 3])*2; r, g, w, b = [math('MULTIPLY_ADD', v, 5., -2., clamp=True) for v in sheet('mask', k[..., :4])]; ao, road, _, _ = sheet('surface', pixels(f'{out}/{kind}_surface.webp')[..., :3]); pane = sheet('pane', np.repeat((k[..., 2:3] > .5) & (k[..., 3:4] > .5), 3, 2).astype(np.float32))[0]
        col = paint; met = math('MULTIPLY', 1., metal)
        if second: v = mix(r, tuple(paint), tuple(second)); col = mix(g, v, tuple(third)); lay = w; met = math('MULTIPLY', math('MULTIPLY', math('SUBTRACT', 1., r), math('SUBTRACT', 1., g)), metal)
        else: lay = w = b = math('MULTIPLY', w, b)
        ink = lambda c: (.012, .013, .015) if .3*c[0]+.6*c[1]+.1*c[2] > .34 else (.78, .78, .77); panel = None
        if second:
            for q in numbers: x, y = place(q); z = math('LESS_THAN', math('MAXIMUM', math('ABSOLUTE', x), math('ABSOLUTE', y)), 1.06); panel = z if panel is None else math('MAXIMUM', panel, z)
            col = mix(w, col, mix(panel, mix(g, mix(r, ink(paint), ink(second)), ink(third)), (.78, .78, .77)))
        else: col = mix(w, col, (.78, .78, .77))
        col = mix(b, col, (.008, .008, .0085)); film = math('MAXIMUM', w, b)
        if number:
            import decal; m = decal.word(number, 512, 512, .60, .10); im = mats.image('number', np.repeat(m[..., None], 3, 2).astype(np.float32), False)
            for q in numbers:
                x, y = place(q)
                c = N.new('ShaderNodeCombineXYZ'); L.new(math('MULTIPLY_ADD', x, .5, .5), c.inputs[0]); L.new(math('MULTIPLY_ADD', y, .5, .5), c.inputs[1]); z = N.new('ShaderNodeTexImage'); z.image = im; z.extension = 'CLIP'; L.new(c.outputs[0], z.inputs[0]); col = mix(math('MULTIPLY', z.outputs[0], w), col, (.012, .012, .013))
        dark = N.new('ShaderNodeMix'); dark.data_type = 'RGBA'; dark.blend_type = 'MULTIPLY'; dark.inputs[0].default_value = 1; L.new(mix(math('MULTIPLY_ADD', ao, 1.6, -.1, clamp=True), (0., 0., 0.), (1., 1., 1.)), dark.inputs[7]); L.new(col, dark.inputs[6]) if not isinstance(col, tuple) else setattr(dark.inputs[6], 'default_value', (*col, 1))
        L.new(mix(math('MULTIPLY', road, .45), dark.outputs[2], (.082, .074, .064)), I['Base Color']); L.new(math('MULTIPLY', met, math('SUBTRACT', 1., film)), I['Metallic']); L.new(math('MULTIPLY_ADD', film, .10, .32), I['Roughness']); L.new(math('SUBTRACT', 1., math('MULTIPLY', math('MULTIPLY', film, math('SUBTRACT', 1., pane)), .45)), I['Coat Weight']); I['Coat Roughness'].default_value = .012
        if level == 'near' and os.path.exists(f'{out}/exact_{kind}.npz'): e = np.load(f'{out}/exact_{kind}.npz')['n'].astype(np.float32); im = bpy.data.images.new('exact', 2048, 2048, alpha=False, float_buffer=True, is_data=True); q = np.ones((2048, 2048, 4), np.float32); q[..., :3] = e[::-1]*.5+.5; im.pixels.foreach_set(q.ravel()); im.pack(); nrm(im, 1., ('Normal', 'Coat Normal'), 'OBJECT')
    def mesh(name, V, N, T, uv, m):
        me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel()); me.loops.add(3*len(T)); me.loops.foreach_set('vertex_index', T.astype(np.int32).ravel()); me.polygons.add(len(T)); me.polygons.foreach_set('loop_start', np.arange(0, 3*len(T), 3)); me.update(calc_edges=True); me.validate(clean_customdata=False)
        if len(me.polygons) == len(T) and uv is not None: u = np.asarray(uv, np.float32)[T.ravel()].copy(); u[:, 1] = 1-u[:, 1] if m == 'paint' else u[:, 1]; me.uv_layers.new(name='uv').data.foreach_set('uv', u.ravel())
        elif uv is not None: print('lost triangles in', name, len(T)-len(me.polygons))
        me.shade_smooth(); me.normals_split_custom_set_from_vertices(N.tolist()); me.materials.append(mat(m)); return me
    def put(me, at=(0, 0, 0), turn=0): o = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(o); o.location = at; o.rotation_euler = (0, 0, turn); return o
    names = sorted({k.split('/')[0] for k in Z.files if '/' in k}); pos = {w[0]: [float(v) for v in w[1:]] for w in Z['wheels']}
    for n in names:
        a = [Z[f'{n}/{i}'] for i in range(5) if f'{n}/{i}' in Z.files]
        if n.startswith('wheel_'):
            tag, m = n[6:].split(':'); me = mesh(n, a[0], a[1], a[2], a[3] if len(a) > 3 else None, m); x, y, z = pos[tag]; put(me, (x, y, z)); put(me, (-x, y, z), 3.14159265)
        else: put(mesh(n, a[0], a[1], a[2], a[3], n))
    return M
