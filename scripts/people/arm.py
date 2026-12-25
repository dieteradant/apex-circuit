"""arm.py : cuts the right arm out of the finished driver (work/driver.blend) as work/arm.blend, from the shoulder to the finger tips, for the view out of the cockpit."""
import sys; sys.path.insert(0, __import__('os').path.expanduser('~/apex-render/people/src'))
from paint import *
import json
bpy.ops.wm.open_mainfile(filepath=HERE + '/work/driver.blend'); s = bpy.context.scene
for o in list(bpy.data.objects):
    if o.type != 'MESH' or not ('overall' in o.name or 'glove.R' in o.name): bpy.data.objects.remove(o, do_unlink=True); continue
    if 'overall' in o.name:
        g = {q.index: q.name for q in o.vertex_groups}; keep = set()
        for v in o.data.vertices:
            w = sum(q.weight for q in v.groups if g[q.group].endswith('.R') and g[q.group].startswith(('upperarm', 'lowerarm', 'wrist', 'finger', 'metacarpal')))
            if w > .55: keep.add(v.index)
        bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index not in keep], context='VERTS'); bm.to_mesh(o.data); bm.free(); o.name = 'arm.overall'
s['weigh'] = 1; k = json.loads(s['keys'])['at']; q = lambda b: [round(v, 5) for v in (k[b][0][3], k[b][2][3], -k[b][1][3])]
s['joints'] = json.dumps({'shoulder': q('upperarm01.R'), 'elbow': q('lowerarm01.R'), 'wrist': q('wrist.R')}); print('ok arm', s['joints'], list(s['eye']), list(s['wheel'])); bpy.ops.wm.save_as_mainfile(filepath=HERE + '/work/arm.blend', compress=True)
