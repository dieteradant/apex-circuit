"""Run once in Blender: outlines of the letters used on cars, triangles in units of the letter size, into src/glyphs.npz"""
import bpy, numpy as np, os
f = bpy.data.fonts.load('/usr/share/fonts/julietaula-montserrat/Montserrat-ExtraBold.otf'); out = {}
for ch in 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-./':
    c = bpy.data.curves.new('t', 'FONT'); c.body = ch; c.size = 1; c.resolution_u = 2; c.font = f; o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o); d = bpy.context.evaluated_depsgraph_get(); d.update(); m = o.evaluated_get(d).to_mesh(); m.calc_loop_triangles(); V = np.array([v.co[:2] for v in m.vertices]); T = np.array([t.vertices[:] for t in m.loop_triangles]); out[f'V{ord(ch)}'] = V.astype(np.float32); out[f'T{ord(ch)}'] = T.astype(np.int32); bpy.data.objects.remove(o)
np.savez_compressed(os.path.expanduser('~/apex-render/fleet/src/glyphs.npz'), **out); print('letters', len(out)//2)
