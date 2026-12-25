"""Studio, zebra and small preview pictures."""
import bpy, numpy as np, math
from mathutils import Vector
def mesh(name, V, F, N=None, mat=None, mirror=False):
    if mirror:
        n = len(V); V = np.concatenate([V, V*[-1, 1, 1]]); F = np.concatenate([F, F[:, ::-1]+n]); N = None if N is None else np.concatenate([N, N*[-1, 1, 1]])
    me = bpy.data.meshes.new(name); me.from_pydata(V.tolist(), [], F.tolist()); me.shade_smooth()
    if N is not None: me.normals_split_custom_set_from_vertices(N.tolist())
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    if mat: me.materials.append(mat)
    return ob
def material(name, col=(.5, .5, .5), rough=.4, metal=0, coat=0, **k):
    m = bpy.data.materials.new(name); b = m.node_tree.nodes['Principled BSDF'] if m.node_tree else None
    if b is None: m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .02
    for a, v in k.items(): b.inputs[a.replace('_', ' ')].default_value = v
    return m
def zebra(freq=24):
    """stripes by the height angle of the reflected ray: level tubes of light all round the car; no artificial star point as with stripes round the car's axis"""
    m = bpy.data.materials.new('zebra'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputMaterial'); e = t.nodes.new('ShaderNodeEmission'); c = t.nodes.new('ShaderNodeTexCoord'); s = t.nodes.new('ShaderNodeSeparateXYZ')
    a = t.nodes.new('ShaderNodeMath'); a.operation = 'ARCSINE'; b = t.nodes.new('ShaderNodeMath'); b.operation = 'MULTIPLY'; b.inputs[1].default_value = freq; d = t.nodes.new('ShaderNodeMath'); d.operation = 'SINE'; g = t.nodes.new('ShaderNodeMath'); g.operation = 'MULTIPLY_ADD'; g.inputs[1].default_value = 5; g.inputs[2].default_value = .5; g.use_clamp = True
    t.links.new(c.outputs['Reflection'], s.inputs[0]); t.links.new(s.outputs['Z'], a.inputs[0]); t.links.new(a.outputs[0], b.inputs[0]); t.links.new(b.outputs[0], d.inputs[0]); t.links.new(d.outputs[0], g.inputs[0]); t.links.new(g.outputs[0], e.inputs['Color']); t.links.new(e.outputs[0], o.inputs[0]); return m
def world(col=(.02, .02, .022), s=1):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (*col, 1); b.inputs[1].default_value = s
def studio():
    world((.03, .03, .033))
    for k in range(7):
        x = (k-3)*1.0; l = bpy.data.lights.new('s', 'AREA'); l.shape = 'RECTANGLE'; l.size = .30; l.size_y = 9; l.energy = 38; o = bpy.data.objects.new('s', l); bpy.context.scene.collection.objects.link(o); a = x*.42; o.location = (3.6*math.sin(a), 0, 3.6*math.cos(a)); o.rotation_euler = (0, a, 0)
    for y, r in ((-6.5, math.pi/2), (6.5, -math.pi/2)):
        l = bpy.data.lights.new('e', 'AREA'); l.shape = 'RECTANGLE'; l.size = 5; l.size_y = .5; l.energy = 50; o = bpy.data.objects.new('e', l); bpy.context.scene.collection.objects.link(o); o.location = (0, y, 1.7); o.rotation_euler = (r, 0, 0)
    f = material('floor', (.03, .03, .033), .5); g = 12; mesh('floor', np.array([[-g, -g, 0], [g, -g, 0], [g, g, 0], [-g, g, 0.]]), np.array([[0, 1, 2, 3]]), None, f)
CAMS = dict(front34=((-3.9, -5.0, 1.25), (0, -.25, .50), 50), rear34=((3.9, 5.0, 1.55), (0, .15, .55), 50), side=((-11, 0, .85), (0, 0, .58), 82), front=((0, -9, .95), (0, 0, .58), 90), rear=((0, 9, 1.0), (0, 0, .58), 90), chase=((0, 6.6, 2.0), (0, 0, .70), 40), top=((0, .0, 12), (0, 0, 0), 90), high=((-3.4, -4.2, 3.2), (0, -.2, .5), 48), rhigh=((3.0, 4.2, 3.2), (0, .3, .5), 48),
  lamp=((-1.7, -3.4, 1.1), (-.62, -1.8, .55), 70), tail=((1.6, 4.2, 1.1), (.5, 2.0, .6), 60), door=((-4.2, .6, 1.1), (-.8, .3, .6), 50), wheel=((-2.6, -1.9, .6), (-.9, -1.34, .36), 70), cabin=((-2.0, -1.6, 1.7), (0, .2, .85), 50), seat=((-1.75, -.25, 1.15), (.1, .0, .75), 40), under=((1.4, 4.6, .32), (.2, 2.0, .35), 50))
def cam(name):
    p, t, f = CAMS[name]; c = bpy.data.cameras.new(name); c.lens = f; o = bpy.data.objects.new(name, c); bpy.context.scene.collection.objects.link(o); o.location = p; d = Vector(t)-Vector(p); o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    if name == 'top': o.rotation_euler = (0, 0, math.pi/2)
    return o
def setup(w, h, spp, exposure=0):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = spp; s.cycles.use_denoising = spp > 4; s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = .03; s.render.resolution_x, s.render.resolution_y = w, h; s.render.resolution_percentage = 100
    s.render.threads_mode = 'FIXED'; s.render.threads = 8; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = exposure; s.cycles.max_bounces = 8; s.render.image_settings.file_format = 'PNG'; s.render.use_persistent_data = True
def shoot(names, out, tag=''):
    for n in names:
        bpy.context.scene.camera = cam(n); bpy.context.scene.render.filepath = f'{out}/{tag}{n}.png'; bpy.ops.render.render(write_still=True)
