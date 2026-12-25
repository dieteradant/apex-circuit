"""high.py name ... : dress, pose and drape; keeps the finished fine shapes of a person in work/<name>.blend, with the bones of every key position."""
import sys; sys.path.insert(0, __import__('os').path.expanduser('~/apex-render/people/src'))
import time, traceback, json
from people import *
def handmade(f, what, grow=0):
    """Visible part of the body as its own object: skin or gloves."""
    p = f.p; b = p.body; ix = [i for i, w in enumerate(f.where) if w in what]; masks = [m for m in b.modifiers if m.type == 'MASK' and m.name.startswith('Delete')]
    gi = {b.vertex_groups[m.vertex_group].index for m in masks if m.vertex_group in b.vertex_groups}; gone = {v.index for v in b.data.vertices if any(g.group in gi and g.weight > .5 for g in v.groups)} if not f.gloves else set(); ix = sorted(ix); no = {i: b.data.vertices[i].normal.copy() for i in gone}
    o = cut(b, ix, f.name + '.' + '_'.join(sorted(what))); [o.modifiers.remove(m) for m in list(o.modifiers) if m.type != 'ARMATURE']
    if gone and not grow:  # skin under cloth stays, a little deeper, so that nobody is hollow where a sleeve or a hem opens
        for v, i in zip(o.data.vertices, ix):
            if i in gone: v.co -= no[i] * (.012 if abs(v.co.x) < .2 else .008)
    if grow:
        no = [v.normal.copy() for v in o.data.vertices]
        for v, n in zip(o.data.vertices, no): v.co += n * grow
    fine(o, 1); remember(o, f.k); return o
def finish(f, frames=60):
    p = f.p; col = collider(p)
    skin = picture(find(f.skin)); body = []
    if f.gloves:
        h = handmade(f, {'head'}); paint(h, SKIN, f.skintint, skin, mode='raw', rough=.55); g = handmade(f, {'hand'}, .0022); paint(g, f.gloves[1], f.gloves[0], mode='flat', gain=.8, rough=.75, bump=lambda x, y, z: noise(60, 4, N.t.nodes['Attribute'].outputs['Vector']) * .0012); body = [h, g]
    else: h = handmade(f, f.show - ({'foot'})); paint(h, SKIN, f.skintint, skin, mode='raw', rough=.55); body = [h]
    for n, o in p.wear.items():
        if n in ('low-poly', 'high-poly'): remember(o, f.k); paint(o, 0, (1, 1, 1), picture(find(n)), mode='raw', rough=.12, spec=.5); body.append(o)
        elif n.startswith('eyebrow'): remember(o, f.k); paint(o, HAIR, f.hairtint, picture(find(n)), alpha=True, gain=.7); body.append(o)
    for i, (o, kind, pin, *rest) in enumerate(f.soft): drape(o, kind, pin, hit=(i < len(f.soft) - 1), **({'loose': rest[0]} if rest and rest[0] is not None else {}))
    settle(p, f.at, end=frames, mid=f.mid); out = []
    for o in body + [q[0] for q in f.soft] + f.hard: n = frozen(o, o.name); any(o is q[0] for q in f.soft) and iron(n); [n.__setitem__(k, o[k]) for k in ('id', 'tint', 'alpha', 'rough') if k in o]; n['part'] = 'soft' if any(o is q[0] for q in f.soft) else 'body' if o in body else 'hard'; out.append(n)
    hd = p.b('head'); hm = p.rig.matrix_world @ hd.matrix @ hd.bone.matrix_local.inverted()
    for o in f.things:
        if o.get('rest'): o.data.transform(hm); o.data.update()
        b = o.get('bone') or 'root'; g = o.vertex_groups.new(name=b); g.add(range(len(o.data.vertices)), 1, 'REPLACE'); o['part'] = 'thing'; out.append(o)
    keys = {k: {b: [list(r) for r in m] for b, m in v.items()} for k, v in {'at': p.bones(), **f.keys}.items()}
    keep = set(out)
    for o in list(bpy.data.objects):
        if o not in keep: bpy.data.objects.remove(o, do_unlink=True)
    for o in out: o.animation_data_clear(); o.hide_render = o.hide_viewport = False
    bpy.context.scene['keys'] = json.dumps(keys); bpy.context.scene['k'] = f.k; bpy.data.orphans_purge(do_recursive=True); os.makedirs(HERE + '/work', exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=HERE + f'/work/{f.name}.blend', compress=True); return out
def views(n, tag, res=(560, 640)):
    s = bpy.context.scene; daylight(s, res, 16); camera(s, (.9, -3.7, 1.45), (0, -.1, .88), 58); shoot(s, HERE + f'/out/{tag}-{n}-a.jpg'); camera(s, (-2.8, -2.3, 1.45), (0, -.1, .88), 55); shoot(s, HERE + f'/out/{tag}-{n}-b.jpg')
if __name__ == '__main__':
    for n in sys.argv[sys.argv.index('--') + 1:]:
        t = time.time(); start()
        try: f = WHO[n](); finish(f); views(n, 'high'); print('ok', n, round(time.time() - t), 's', [(o.name, len(o.data.vertices)) for o in bpy.data.objects if o.type == 'MESH'])
        except Exception: traceback.print_exc(); print('FAILED', n)
