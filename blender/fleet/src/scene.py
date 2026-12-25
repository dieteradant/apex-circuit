"""The exported model in daylight on asphalt. Reads the .glb back in, nothing from the build is used."""
import sys, os, time, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); t0 = time.time()
import bpy, numpy as np, view
from mathutils import Vector
import mats
from params import ID, SPEC, WB
A = dict(a.split('=') for a in sys.argv[sys.argv.index('--')+1:]); out = os.path.expanduser('~/apex-render/fleet/out'); W = int(A.get('w', 960)); spp = int(A.get('spp', 32)); mode = A.get('mode', 'day'); shots = A.get('shots', 'front34').split(','); paint = A.get('paint', SPEC['colour']); tag = A.get('tag', '')
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f"{out}/{ID}_{A.get('lod', 'near')}.glb"); S = bpy.context.scene; obs = [o for o in S.objects if o.type == 'MESH']
for o in [o for o in obs if o.name.startswith('driver_')]: obs.remove(o); bpy.data.objects.remove(o)   # marks for the game's own driver
def spray(k):
    for m in bpy.data.materials:
        if m.node_tree and m.name.split('.')[0] == 'paint': c, me_, ro_ = mats.paint(k); I = m.node_tree.nodes['Principled BSDF'].inputs; I['Base Color'].default_value = (*c, 1); I['Metallic'].default_value = me_; I['Roughness'].default_value = ro_
spray(paint)
def nodes(m): t = m.node_tree; return t, t.nodes, t.links
def ramp(t, src, stops):
    r = t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position, r.color_ramp.elements[0].color = stops[0][0], (*stops[0][1], 1); r.color_ramp.elements[1].position, r.color_ramp.elements[1].color = stops[-1][0], (*stops[-1][1], 1)
    for p, c in stops[1:-1]: e = r.color_ramp.elements.new(p); e.color = (*c, 1)
    t.links.new(src, r.inputs[0]); return r.outputs[0]
def noise(t, scale, detail=4, rough=.5, co=None):
    n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough
    if co: t.links.new(co, n.inputs['Vector'])
    return n.outputs[0]
DL = os.path.expanduser('~/apex-render/assets/dl/')
def photo(name, folder, size, tint=(1, 1, 1), bump=1., files=('Diffuse.jpg', 'Rough.jpg', 'nor_gl.jpg'), line=False, rough=1.):
    """ground from photographs, a second larger scale hides the repeat"""
    m = bpy.data.materials.new(name); m.use_nodes = True; t, N, L = nodes(m); b = N['Principled BSDF']; co = N.new('ShaderNodeNewGeometry').outputs['Position']; mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1/size,)*3; L.new(co, mp.inputs[0]); im = []
    for i, f in enumerate(files): x = N.new('ShaderNodeTexImage'); x.image = bpy.data.images.load(DL+folder+'/'+f, check_existing=True); x.image.colorspace_settings.name = 'sRGB' if i == 0 else 'Non-Color'; x.image.pack(); L.new(mp.outputs[0], x.inputs[0]); im.append(x)
    v = ramp(t, noise(t, .33, 6, .6, co), [(.3, tuple(c*.80 for c in tint)), (.7, tuple(c*1.12 for c in tint))]); mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.clamp_result = False; mx.inputs[0].default_value = 1; L.new(im[0].outputs[0], mx.inputs[6]); L.new(v, mx.inputs[7]); col = mx.outputs[2]
    if line:
        sx = N.new('ShaderNodeSeparateXYZ'); L.new(co, sx.inputs[0]); a = N.new('ShaderNodeMath'); a.operation = 'ADD'; a.inputs[1].default_value = -3.6; L.new(sx.outputs[0], a.inputs[0]); c = N.new('ShaderNodeMath'); c.operation = 'ABSOLUTE'; L.new(a.outputs[0], c.inputs[0]); w = N.new('ShaderNodeMath'); w.operation = 'ADD'; L.new(c.outputs[0], w.inputs[0]); k = N.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = .06; L.new(noise(t, 45, 8, .75, co), k.inputs[0]); L.new(k.outputs[0], w.inputs[1]); ln = ramp(t, w.outputs[0], [(.098, (.78, .78, .78)), (.112, (0, 0, 0))]); m2 = N.new('ShaderNodeMix'); m2.data_type = 'RGBA'; L.new(ln, m2.inputs[0]); L.new(col, m2.inputs[6]); m2.inputs[7].default_value = (.60, .60, .57, 1); col = m2.outputs[2]
    L.new(col, b.inputs['Base Color']); r = N.new('ShaderNodeMath'); r.operation = 'MULTIPLY'; r.inputs[1].default_value = rough; L.new(im[1].outputs[0], r.inputs[0]); L.new(r.outputs[0], b.inputs['Roughness']); nm = N.new('ShaderNodeNormalMap'); nm.uv_map = 'uv'; nm.inputs[0].default_value = bump; L.new(im[2].outputs[0], nm.inputs[1]); L.new(nm.outputs[0], b.inputs['Normal']); return m
def green(name, a, b_, scale):
    m = bpy.data.materials.new(name); m.use_nodes = True; t, N, L = nodes(m); b = N['Principled BSDF']; co = N.new('ShaderNodeNewGeometry').outputs['Position']; L.new(ramp(t, noise(t, scale, 8, .7, co), [(.32, a), (.68, b_)]), b.inputs['Base Color']); b.inputs['Roughness'].default_value = .9; return m
SKY = dict(partly='kloofendal_48d_partly_cloudy_puresky/kloofendal_48d_partly_cloudy_puresky.hdr', clear='table_mountain_2_puresky/table_mountain_2_puresky.hdr', clouds='wasteland_clouds_puresky/wasteland_clouds_puresky.hdr')
def daylight():
    """photographed sky (its sun is measured in the picture and capped), the same sun as a lamp"""
    global SUNDIR; w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; t = w.node_tree; e = t.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(DL+SKY[A.get('sky', 'partly')]); e.image.pack(); iw, ih = e.image.size; px = np.empty(iw*ih*4, np.float32); e.image.pixels.foreach_get(px); px = px.reshape(ih, iw, 4)[..., :3]; lum = px.sum(2); j, i = np.unravel_index(np.argmax(lum), lum.shape); az = (i+.5)/iw*2*math.pi-math.pi; el = ((j+.5)/ih-.5)*math.pi; print('sky', iw, ih, 'peak', px[j, i], 'elevation', math.degrees(el), 'mean', px[ih//2:].mean((0, 1)))
    SUNDIR = (az, el); mp = t.nodes.new('ShaderNodeMapping'); mp.name = 'turn'; tc = t.nodes.new('ShaderNodeTexCoord'); t.links.new(tc.outputs['Generated'], mp.inputs[0]); t.links.new(mp.outputs[0], e.inputs[0]); cap = t.nodes.new('ShaderNodeMix'); cap.data_type = 'RGBA'; cap.blend_type = 'DARKEN'; cap.inputs[0].default_value = 1; cap.inputs[7].default_value = (14, 14, 14, 1); t.links.new(e.outputs[0], cap.inputs[6]); bg = t.nodes['Background']; bg.inputs[1].default_value = float(A.get('amb', 1.0)); t.links.new(cap.outputs[2], bg.inputs[0])
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = float(A.get('sunpow', 5.0)); l.angle = math.radians(.55); l.color = (1, .95, .88); o = bpy.data.objects.new('sun', l); S.collection.objects.link(o)
def turn(az):
    """sky and lamp turned together so that the sun stands at the azimuth az (from +y towards +x)"""
    a0, el = SUNDIR; a = math.radians(az); d = Vector((math.sin(a)*math.cos(el), math.cos(a)*math.cos(el), math.sin(el))); bpy.data.objects['sun'].rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    # Blender's sky picture: u = 1/2 - atan2(y, x)/2pi
    s0 = -a0; s1 = math.atan2(d.y, d.x); S.world.node_tree.nodes['turn'].inputs['Rotation'].default_value = (0, 0, s0-s1)
    if 'road' in bpy.data.objects: return   # the ground stands once
    q = lambda x0, x1, y0, y1, z: (np.array([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z.real]], float), np.array([[0, 1, 2, 3]])); g = 900; view.mesh('road', *q(-7.5, 9, -g, g, 0.), None, photo('road', A.get('road', 'asphalt_track'), 3.0, (1.25, 1.25, 1.27), .9, line=True)); view.mesh('grass', *q(-g, g, -g, g, -.03), None, photo('grass', 'leafy_grass', 2.4, (.42, .60, .30)))
    rng = np.random.default_rng(4); me = []
    for k in range(4):   # crowns of leaf clumps, not solid blobs
        C_ = [(rng.normal(size=3)*[1.5, 1.5, 1.0]+[0, 0, 3.5+1.3*rng.random()], rng.uniform(1.1, 2.1)) for _ in range(13)]; P_ = []
        for c, r in C_: d_ = rng.normal(size=(900, 3)); d_ /= np.linalg.norm(d_, axis=1, keepdims=True); P_.append(c+d_*r*rng.uniform(.72, 1.05, (900, 1))*[1, 1, .8])
        P_ = np.vstack(P_); n = len(P_); a_ = rng.normal(size=(n, 3)); a_ /= np.linalg.norm(a_, axis=1, keepdims=True); b_ = np.cross(a_, rng.normal(size=(n, 3))); b_ /= np.linalg.norm(b_, axis=1, keepdims=True); z_ = rng.uniform(.10, .22, (n, 1)); V = np.stack([P_-a_*z_, P_-b_*z_*.6, P_+a_*z_, P_+b_*z_*.6], 1).reshape(-1, 3); F = np.arange(4*n).reshape(-1, 4); ob = view.mesh('t', V, F, None, green('leaf%d' % k, (.030, .050, .012), (.095, .130, .035), .9)); tr = view.mesh('trunk', *[np.array([[.16*math.cos(q)*(1-.4*h), .16*math.sin(q)*(1-.4*h), h*3.4] for h in (0, 1) for q in np.linspace(0, 6.283, 7)]), np.array([[i, i+1, i+8, i+7] for i in range(6)])], None, view.material('bark', (.06, .045, .03), .9)); me.append((ob.data, tr.data)); bpy.data.objects.remove(ob); bpy.data.objects.remove(tr)
    for k in range(900):
        a = rng.random()*2*math.pi; r = rng.uniform(60, 170); x, y = r*math.cos(a)*1.0, r*math.sin(a)*1.6
        if abs(x) < 30: continue
        s = rng.uniform(.6, 1.5)*(1 if k % 3 else .5); z_ = rng.random()*6
        for d_ in me[k % 4]: ob = bpy.data.objects.new('tree', d_); S.collection.objects.link(ob); ob.scale = (s, s, s*rng.uniform(.95, 1.1)); ob.location = (x, y, -.1); ob.rotation_euler = (0, 0, z_)
    for o_ in S.objects:
        if o_.name in ('road', 'grass'): lay = o_.data.uv_layers.new(name='uv'); [setattr(lay.data[i_], 'uv', o_.data.vertices[o_.data.loops[i_].vertex_index].co.xy) for i_ in range(len(o_.data.loops))]
    st = view.material('rail', (.42, .43, .44), .38, 1)
    for x, s in ((-10.5, 1), (12, -1)):
        prof = [(0, .42), (.05, .46), (.05, .52), (0, .57), (.05, .62), (.05, .68), (0, .72)]; V = np.array([[x+s*a, y, z] for y in (-g/3, g/3) for a, z in prof]); n = len(prof); view.mesh('rail', V, np.array([[i, i+1, n+i+1, n+i] for i in range(n-1)]), None, st)
        for y in range(-60, 61, 4): c = np.array([[a, b, z] for a in (-.05, .05) for b in (-.04, .04) for z in (0, .72)]); view.mesh('post', c+[x-s*.06, y, 0], np.array([[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6]]), None, st)
def slope(m):
    """glTF normal scale exactly (Blender's own strength mixes instead of scaling); returns the node that gives the normal"""
    t, N, L = nodes(m); last = None
    for q in [n for n in N if n.type == 'NORMAL_MAP']:
        k = q.inputs['Strength'].default_value; src = q.inputs['Color'].links[0].from_socket; a = N.new('ShaderNodeVectorMath'); a.operation = 'MULTIPLY_ADD'; a.inputs[1].default_value = (2*k, 2*k, 2); a.inputs[2].default_value = (-k, -k, -1); L.new(src, a.inputs[0]); n = N.new('ShaderNodeVectorMath'); n.operation = 'NORMALIZE'; L.new(a.outputs[0], n.inputs[0]); b = N.new('ShaderNodeVectorMath'); b.operation = 'MULTIPLY_ADD'; b.inputs[1].default_value = b.inputs[2].default_value = (.5, .5, .5); L.new(n.outputs[0], b.inputs[0]); L.new(b.outputs[0], q.inputs['Color']); q.inputs['Strength'].default_value = 1; last = q
    return last
def look(grey=False):
    for m in bpy.data.materials:
        b = m.node_tree and m.node_tree.nodes.get('Principled BSDF')
        if b and grey and m.name.split('.')[0] == 'paint':
            for k, v in (('Base Color', (.30, .30, .30, 1)), ('Roughness', .35), ('Metallic', 0)): b.inputs[k].default_value = v
def zebra(m, freq=24):
    """level tubes of light, seen in the surface with the corner normals of the file"""
    q = None; t, N, L = nodes(m); g = N.new('ShaderNodeNewGeometry'); neg = N.new('ShaderNodeVectorMath'); neg.operation = 'SCALE'; neg.inputs['Scale'].default_value = -1; L.new(g.outputs['Incoming'], neg.inputs[0]); r = N.new('ShaderNodeVectorMath'); r.operation = 'REFLECT'; L.new(neg.outputs[0], r.inputs[0]); L.new(q.outputs[0] if q else g.outputs['Normal'], r.inputs[1]); s = N.new('ShaderNodeSeparateXYZ'); L.new(r.outputs[0], s.inputs[0]); p = s.outputs['Z']
    for op, k in (('ARCSINE', None), ('MULTIPLY', freq), ('SINE', None), ('MULTIPLY_ADD', 5)):
        n = N.new('ShaderNodeMath'); n.operation = op; L.new(p, n.inputs[0]); p = n.outputs[0]
        if k: n.inputs[1].default_value = k
    n.inputs[2].default_value = .5; n.use_clamp = True; e = N.new('ShaderNodeEmission'); L.new(p, e.inputs['Color']); o = [x for x in N if x.type == 'OUTPUT_MATERIAL'][0]; L.new(e.outputs[0], o.inputs[0])
k = float(SPEC.get('camera', (WB/2+.85)/2.2)); f = -WB/2; r = WB/2; R_ = SPEC['r']   # cameras stand relative to the wheels, further off for longer cars
view.CAMS.update(front34=((-3.75*k, -5.35*k, 1.20), (.10, -.33, .60), 52), rear34=((3.75*k, 5.25*k, 1.38), (-.10, .26, .64), 51), side=((-9.6*k, .05, .98), (0, .05, .68), 66), front=((0, -8.6*k, 1.0), (0, 0, .68), 82), rear=((0, 8.6*k, 1.15), (0, 0, .70), 82), chase=((0, 6.3*k, 1.95), (0, -1., .85), 34),
 lamp=((-1.75, f-2.25, .98), (-.62, f-.62, .62), 66), nose=((-.9, f-2.9, .85), (-.15, f-.70, .48), 58), wheel=((-2.75, f-.80, .58), (-.92, f+.02, .36), 66), wheelr=((-2.75, r+.85, .62), (-.92, r+.02, .38), 66), tail=((1.75, r+2.7, 1.05), (.50, r+.70, .80), 60), diff=((1.2, r+2.8, .50), (.20, r+.80, .36), 56), mirror=((-2.4, f-.45, 1.25), (-.92, f+.85, .95), 66), cabin=((-1.75, f-.20, 1.48), (.12, f+1.25, .98), 48), door=((-3.6, .4, 1.05), (-.85, .35, .72), 48), glass=((-2.1, 1.0, 1.30), (-.3, .45, .95), 45), low=((-2.6, f-2.2, .30), (-.3, f+.1, .42), 50), deck=((1.7, r+2.6, 2.1), (0, r+.1, 1.0), 48))
if mode == 'day': daylight(); look()
elif mode == 'zebra':
    view.world((.25, .25, .26)); view.studio()
    for m in list(bpy.data.materials):
        if m.name.split('.')[0] in ('paint', 'glass', 'lens', 'redglass'): zebra(m)
elif mode == 'wire':
    view.world((.75, .76, .78), 1.0); m = bpy.data.materials.new('wire'); m.use_nodes = True; t, N, L = nodes(m); b = N['Principled BSDF']; wi = N.new('ShaderNodeWireframe'); wi.use_pixel_size = True; wi.inputs[0].default_value = float(A.get('px', .55)); mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L.new(wi.outputs[0], mx.inputs[0]); mx.inputs[6].default_value = (.60, .62, .65, 1); mx.inputs[7].default_value = (.02, .05, .12, 1); L.new(mx.outputs[2], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .7
    for o in obs: o.data.materials.clear(); o.data.materials.append(m)
    view.mesh('g', np.array([[-9, -9, 0], [9, -9, 0], [9, 9, 0], [-9, 9, 0.]]), np.array([[0, 1, 2, 3]]), None, view.material('g', (.5, .5, .52), .8))
else: view.studio(); look(mode == 'clay')
view.setup(W, W*9//16, spp, float(A.get('ev', (.15 if min(mats.paint(paint)[0]) > .35 else .50) if mode == 'day' else 0))); S.cycles.transparent_max_bounces = 16
if mode in ('zebra', 'wire'): S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'
if mode == 'day': S.view_settings.look = 'AgX - Medium High Contrast'
AZ = dict(nose=222, low=235, glass=215, mirror=235, deck=60, diff=42, wheelr=235, front34=250, rear34=66, side=205, front=222, rear=42, chase=52, lamp=235, wheel=250, cabin=250, tail=55, door=250)
for n in shots:   # name or name@colour
    n, _, k = n.partition('@'); k = k or paint; spray(k)
    if mode == 'day' and 'ev' not in A: S.view_settings.exposure = .15 if min(mats.paint(k)[0]) > .35 else .50
    if mode == 'day': turn(float(A.get('az', AZ.get(n, 60))))
    c = view.cam(n); S.camera = c
    if mode == 'day': c.data.dof.use_dof = n in ('front34', 'rear34', 'side', 'front', 'rear', 'chase'); c.data.dof.focus_distance = (Vector(view.CAMS[n][1])-Vector(view.CAMS[n][0])).length-1.4; c.data.dof.aperture_fstop = 5.6
    S.render.filepath = f'{out}/{tag}{n}.png'; bpy.ops.render.render(write_still=True); print(n, round(time.time()-t0))
