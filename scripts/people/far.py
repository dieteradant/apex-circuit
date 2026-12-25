"""far.py name ... : pictures for people far away. Every pose from eight sides, 64 x 128 each, all in one sheet and one render per picture: colour (work/far-colour.png), direction of the surface (far-normal.png), and cover, top, bottom (far-mask.png).
Built only from what low.py wrote, so it shows what the game will get. Order of the rows and sizes: work/far.json. Side v is seen by someone who stands at the angle v * 45 degrees from the person's front, towards the person's left."""
import sys; sys.path.insert(0, __import__('os').path.expanduser('~/apex-render/people/src'))
from paint import *
import json
CW, CH, COLS, WIDE, TALL = 64, 128, 16, 1.1, 2.2
def ramped(t, mode, n, tint):
    m = bpy.data.materials.new(f'{n}-{mode}'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N.t = t; out = t.nodes.new('ShaderNodeOutputMaterial'); em = t.nodes.new('ShaderNodeEmission'); uv = t.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'uv'; tr = t.nodes.new('ShaderNodeBsdfTransparent'); mx = t.nodes.new('ShaderNodeMixShader')
    def pic(k): q = t.nodes.new('ShaderNodeTexImage'); q.image = bpy.data.images.load(HERE + f'/work/{n}-{k}.png', check_existing=True); q.image.colorspace_settings.name = 'sRGB' if k == 'colour' else 'Non-Color'; t.links.new(uv.outputs[0], q.inputs[0]); return q.outputs[0]
    at = lambda k: (lambda a: (setattr(a, 'attribute_name', k), a.outputs['Color'])[1])(t.nodes.new('ShaderNodeAttribute')); mul = lambda a, b: (lambda x: (setattr(x, 'operation', 'MULTIPLY'), t.links.new(a, x.inputs[0]), t.links.new(b, x.inputs[1]), x.outputs[0])[3])(t.nodes.new('ShaderNodeVectorMath'))
    if mode == 'colour': g = t.nodes.new('ShaderNodeCombineXYZ'); v = N(pic('shade')) ** .6; [t.links.new(v.s, g.inputs[i]) for i in range(3)]; c = mul(mul(pic('colour'), at('tint')), g.outputs[0])
    elif mode == 'normal':
        q = t.nodes.new('ShaderNodeNormalMap'); q.uv_map = 'uv'; t.links.new(pic('normal'), q.inputs['Color']); x = t.nodes.new('ShaderNodeVectorTransform'); x.vector_type = 'NORMAL'; x.convert_from = 'WORLD'; x.convert_to = 'CAMERA'; t.links.new(q.outputs[0], x.inputs[0]); a = t.nodes.new('ShaderNodeVectorMath'); a.operation = 'MULTIPLY_ADD'; a.inputs[1].default_value = (.5, .5, .5); a.inputs[2].default_value = (.5, .5, .5); t.links.new(x.outputs[0], a.inputs[0]); c = a.outputs[0]
    else: c = at('mask')
    t.links.new(c, em.inputs['Color']); cut = N.m('GREATER_THAN', N(pic('alpha')), .4); t.links.new(cut.s, mx.inputs[0]); t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(em.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], out.inputs[0]); return m
def shape(n, z, key, tint):
    q = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1); pos = q(z['near_pos' + key]); nor = q(z['near_nor' + key]); tri = z['near_tri']; kind = z['near_kind']; me = bpy.data.meshes.new(n + key); me.from_pydata(pos.tolist(), [], tri.tolist()); me.uv_layers.new(name='uv').data.foreach_set('uv', z['near_uv'][tri.ravel()].astype(np.float32).ravel())
    me.shade_smooth(); me.normals_split_custom_set_from_vertices(nor.tolist())
    for k, v in (('tint', tint[kind]), ('mask', np.stack([kind == 1, kind == 2, kind == 0], 1).astype(np.float32))): a = me.attributes.new(k, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([v, np.ones((len(v), 1))], 1).astype(np.float32).ravel())
    return me, pos
if __name__ == '__main__':
    names = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; rows = []; objs = []
    for n in names:
        z = np.load(HERE + f'/work/{n}.npz'); tint = z['tint'].copy(); tint[1] = tint[2] = 1; mats = {k: ramped(None, k, n, tint) for k in ('colour', 'normal', 'mask')}
        for key in [''] + sorted(k[8:] for k in z.files if k.startswith('near_pos_')):
            me, pos = shape(n, z, key, tint); me.materials.append(mats['colour']); me['who'] = n; r = np.hypot(pos[:, 0], pos[:, 1]).max(); size = max(1, r * 2.04 / WIDE, pos[:, 2].max() * 1.02 / TALL); row = len(rows); rows.append({'name': n, 'key': key.strip('_'), 'size': round(float(size), 4)})
            for v in range(8):
                i = row * 8 + v; o = bpy.data.objects.new(f'{n}{key}-{v}', me); bpy.context.collection.objects.link(o); o.scale = (1 / size,) * 3; o.rotation_euler = (0, 0, -v * math.pi / 4); o.location = ((i % COLS + .5) * WIDE, 0, (i // COLS) * TALL); objs.append((o, mats))
    R = -(-len(rows) * 8 // COLS); s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 48; s.cycles.use_denoising = False; s.cycles.max_bounces = 0; s.cycles.transparent_max_bounces = 12; s.render.film_transparent = True; s.render.threads_mode = 'FIXED'; s.render.threads = 8; s.render.resolution_x = COLS * CW; s.render.resolution_y = R * CH; s.render.resolution_percentage = 100; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.compression = 60; s.cycles.pixel_filter_type = 'BOX'
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = max(COLS * WIDE, R * TALL); c.clip_end = 100; co = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(co); co.location = (COLS * WIDE / 2, -20, R * TALL / 2); co.rotation_euler = (math.pi / 2, 0, 0); s.camera = co; s.world = bpy.data.worlds.new('w')
    for k in ('colour', 'normal', 'mask'):
        for o, m in objs: o.data.materials[0] = m[k]
        s.display_settings.display_device = 'sRGB'; s.view_settings.view_transform = 'Standard' if k == 'colour' else 'Raw'; s.render.filepath = HERE + f'/work/far-{k}.png'; bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(s.render.filepath); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; h, w = im.size[1], im.size[0]; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4); rgb, cov = a[..., :3].copy(), a[..., 3].copy()
        if k == 'mask': rgb = np.stack([cov, rgb[..., 0], rgb[..., 1]], -1)
        else:  # let the colour run out past the edge, so that no dark fringe gets into the smaller versions
            have = cov > .02
            for _ in range(8):
                sm = np.zeros_like(rgb); ct = np.zeros_like(cov)
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)): hh = np.roll(have, (dy, dx), (0, 1)); sm += np.roll(rgb, (dy, dx), (0, 1)) * hh[..., None]; ct += hh
                new = ~have & (ct > 0); rgb[new] = sm[new] / ct[new][:, None]; have |= new
            rgb[~have] = .5
        out = bpy.data.images.new(k, w, h, alpha=False); out.colorspace_settings.name = 'Non-Color'; out.pixels.foreach_set(np.concatenate([rgb, np.ones((h, w, 1), np.float32)], -1).astype(np.float32).ravel())
        for ext, fmt in (('png', 'PNG'), ('webp', 'WEBP')): out.filepath_raw = HERE + f'/work/far-{k}.{ext}'; out.file_format = fmt; out.save(quality=86 if k != 'normal' else 80)
    json.dump({'cols': COLS, 'rows': R, 'wide': WIDE, 'tall': TALL, 'list': rows}, open(HERE + '/work/far.json', 'w')); print('ok far', len(rows), 'poses', R, 'rows', [(r['name'] + r['key'], r['size']) for r in rows])
