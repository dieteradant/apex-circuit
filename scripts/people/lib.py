"""Shared helpers for the cast of Apex Circuit: create a MakeHuman body with MPFB, dress it, pose it, let the cloth fall.
Space of all pose numbers: x = to the person's LEFT, y = up, z = forwards, metres. Blender is z up and the person looks along -y: B(x,y,z) = (x,-z,y)."""
import bpy, bmesh, os, sys, math, json, importlib
import numpy as np
from mathutils import Vector as V, Matrix as M, Quaternion as Q
HERE = os.path.expanduser('~/apex-render/people'); DL = HERE + '/dl/'
def P(x, y, z): return V((x, -z, y))
def svc(path):
    return importlib.import_module('bl_ext.user_default.mpfb.' + path)
def start():
    bpy.ops.wm.read_homefile(use_empty=True)
    if 'bl_ext.user_default.mpfb' not in bpy.context.preferences.addons: bpy.ops.preferences.addon_enable(module='bl_ext.user_default.mpfb')
    s = bpy.context.scene; s.render.fps = 30; s.unit_settings.scale_length = 1; return s
def update(): bpy.context.view_layer.update()
def only(o):
    for q in bpy.context.selected_objects: q.select_set(False)
    o.hide_set(False); o.hide_viewport = False; o.select_set(True); bpy.context.view_layer.objects.active = o
def find(name, kinds=('clothes', 'hair', 'eyebrows', 'eyelashes', 'eyes', 'skins', 'teeth')):
    for pack in sorted(os.listdir(DL)):
        for k in kinds:
            d = f'{DL}{pack}/{k}/{name}'
            if os.path.isdir(d):
                f = [x for x in os.listdir(d) if x.endswith('.mhmat' if k == 'skins' else '.mhclo')]
                if f: return d + '/' + sorted(f)[0]
    raise SystemExit('no asset ' + name)

class Person:
    def __init__(s, name, look, wear, skin, hair=None, extra=(), targets=None):
        HS = svc('services.humanservice').HumanService; TS = svc('services.targetservice').TargetService
        race = dict(zip(('asian', 'caucasian', 'african'), look.pop('race', (0, 1, 0))))
        d = dict(gender=1, age=.5, muscle=.5, weight=.5, proportions=.6, height=.5, cupsize=.5, firmness=.5); d.update(look); d['race'] = race
        s.name = name; s.body = b = HS.create_human(macro_detail_dict=d, scale=.1)
        for t, w in (targets or {}).items(): TS.load_target(b, TS.target_full_path(t), weight=w, name=t)
        TS.bake_targets(b); lo = min(v.co.z for v in b.data.vertices if v.index < 13380)
        for v in b.data.vertices: v.co.z -= lo
        s.rig = HS.add_builtin_rig(b, 'default_no_toes'); s.wear = {}; s.hair = None
        HS.set_character_skin(find(skin), b, skin_type='MAKESKIN')
        for w in wear: s.add(w)
        if hair: s.hair = s.add(hair, 'Hair')
        for e, k in extra: s.add(e, k)
        s.meshes = [b] + list(s.wear.values()); s.rest = {p.name: p.bone.matrix_local.copy() for p in s.rig.pose.bones}
        for p in s.rig.pose.bones: p.rotation_mode = 'QUATERNION'
        for o in s.meshes:
            for m in o.modifiers:
                if m.type == 'SUBSURF': o.modifiers.remove(m); break
    def add(s, what, kind='Clothes'):
        HS = svc('services.humanservice').HumanService
        o = HS.add_mhclo_asset(find(what), s.body, asset_type=kind, subdiv_levels=0, material_type='MAKESKIN'); s.wear[what] = o; return o
    # ---- posing
    def quiet(s, on):
        for o in s.meshes:
            for m in o.modifiers: m.show_viewport = not on
        update()
    def b(s, n): return s.rig.pose.bones[n]
    def head(s, n): return s.b(n).head.copy()
    def turn(s, n, q, pivot=None):
        """Rotate bone n and all behind it by world rotation q about its head."""
        p = s.b(n); c = pivot or p.head.copy(); p.matrix = M.Translation(c) @ q.to_matrix().to_4x4() @ M.Translation(-c) @ p.matrix; update()
    def aim(s, n, end, to, share=1):
        a = s.head(n); s.turn(n, (s.head(end) - a).rotation_difference(to - a) if share == 1 else Q().slerp((s.head(end) - a).rotation_difference(to - a), share))
    def spine(s, bend=0, twist=0, side=0, names=('spine05', 'spine04', 'spine03', 'spine02', 'spine01')):
        """bend forwards, twist to the left, side to the left; degrees, spread over the back."""
        k = len(names)
        for n in names: s.turn(n, Q((0, 0, 1), math.radians(twist / k)) @ Q((1, 0, 0), math.radians(bend / k)) @ Q((0, 1, 0), math.radians(side / k)))
    def look(s, yaw=0, down=0, tilt=0):
        for n, k in (('neck01', .2), ('neck02', .2), ('neck03', .2), ('head', .4)): s.turn(n, Q((0, 0, 1), math.radians(yaw * k)) @ Q((1, 0, 0), math.radians(down * k)) @ Q((0, 1, 0), math.radians(tilt * k)))
    def limb(s, up, lo, end, target, pole):
        a, e, w = s.head(up), s.head(lo), s.head(end); l1, l2 = (e - a).length, (w - e).length; d = target - a; L = min(d.length, (l1 + l2) * .998); n = d.normalized(); x = (l1 * l1 - l2 * l2 + L * L) / (2 * L); h = math.sqrt(max(l1 * l1 - x * x, 0)); p = (pole - n * pole.dot(n)).normalized()
        s.aim(up, lo, a + n * x + p * h); s.aim(lo, end, a + n * L)
    def palm(s, sd):
        """Directions of a hand: fingers, out of the palm, towards the thumb."""
        w = s.head('wrist' + sd); f = (s.head('finger3-1' + sd) - w).normalized(); t = (s.head('finger2-1' + sd) - s.head('finger5-1' + sd)); t = (t - f * t.dot(f)).normalized(); n = f.cross(t) * (1 if sd == '.L' else -1)
        return f, n.normalized(), t
    def arm(s, sd, target, pole, fingers=None, palm=None, lift=0):
        """Hand to target, elbow towards pole (person's space, x outwards for either side), fingers and palm as directions."""
        k = 1 if sd == '.L' else -1; w = lambda t: P(t[0] * k, t[1], t[2])
        if lift: s.turn('clavicle' + sd, Q((0, 1, 0), math.radians(-lift * k)))
        for _ in range(2): s.limb('upperarm01' + sd, 'lowerarm01' + sd, 'wrist' + sd, w(target), w(pole))
        if fingers:
            f, n = w(fingers).normalized(), w(palm).normalized(); n = (n - f * n.dot(f)).normalized(); f0, n0, _ = s.palm(sd); q1 = f0.rotation_difference(f); n1 = q1 @ n0; an = math.atan2(f.dot(n1.cross(n)), n1.dot(n))
            ax = (s.head('wrist' + sd) - s.head('lowerarm01' + sd)).normalized(); fa = f0.dot(ax)
            s.turn('lowerarm02' + sd, Q(ax, an * .62)); f0, n0, _ = s.palm(sd); q1 = f0.rotation_difference(f); s.turn('wrist' + sd, q1); f0, n0, _ = s.palm(sd); s.turn('wrist' + sd, Q(f, math.atan2(f.dot(n0.cross(n)), n0.dot(n))))
    def leg(s, sd, ankle, pole=(.12, 0, 1), toe=12, pitch=0):
        k = 1 if sd == '.L' else -1; w = lambda t: P(t[0] * k, t[1], t[2]); foot = s.head('toe1-1' + sd) - s.head('foot' + sd)
        for _ in range(2): s.limb('upperleg01' + sd, 'lowerleg01' + sd, 'foot' + sd, w(ankle), w(pole))
        f0 = s.head('toe1-1' + sd) - s.head('foot' + sd); a = math.radians(toe); r = s.restfoot[sd]; hor = math.hypot(r.x, r.y); t = P(math.sin(a) * k * hor, r.z, math.cos(a) * hor); t = Q((math.cos(a), math.sin(a) * k, 0), math.radians(pitch)) @ t
        s.turn('foot' + sd, f0.rotation_difference(t))
    def curl(s, sd, amount, spread=0, thumb=(20, 15, 10), only=None, tip=1.0):
        """Bend the fingers into the palm: degrees per joint, one number for all or one per finger from the forefinger."""
        am = amount if hasattr(amount, '__len__') else [amount * q for q in (.85, 1, 1.08, 1.15)]
        for i, a in enumerate(am):
            for j in (1, 2, 3):
                n = f'finger{i + 2}-{j}{sd}'; f, pn, t = s.palm(sd); d = (s.b(n).tail - s.b(n).head).normalized(); ax = f.cross(pn).normalized(); s.turn(n, Q(ax, math.radians(a * (1 if j < 3 else .7 * tip))))
                if j == 1 and spread: s.turn(n, Q(pn, math.radians(spread * (1.5 - i) * (1 if sd == '.L' else -1))))
        for j, a in enumerate(thumb):
            n = f'finger1-{j + 1}{sd}'; f, pn, t = s.palm(sd); d = (s.b(n).tail - s.b(n).head).normalized(); to = (-t * .75 + pn * (.9 if j == 0 else .25) + f * .1).normalized(); ax = d.cross(to)
            if ax.length > .05: s.turn(n, Q(ax.normalized(), math.radians(a)))
    def grasp(s, sd, r, slant=0.0, thumb=(.02, .85, -.45), depth=.0135, finger=.0088, most=100, k=1):
        """Close a hand round a bar of radius r that lies across the palm: every joint bends until its bone touches. thumb: where its tip rests (along the bar, out of the palm, along the fingers). Returns a point on the bar and its direction (towards the thumb)."""
        f, pn, t = s.palm(sd); a = (t + f * slant).normalized(); C = (s.head('finger3-1' + sd) + s.head('finger4-1' + sd)) / 2 + pn * (r + depth * k) + f * .006 * k; ax = f.cross(pn).normalized(); far = lambda q: ((q - C) - a * (q - C).dot(a)).length
        for i in range(2, 6):
            for j in (1, 2, 3):
                n = f'finger{i}-{j}{sd}'; best = 0; h = s.b(n).head.copy(); d = s.b(n).tail - h; goal = r + finger * k * (1.05 - .1 * j)
                for an in range(0, most, 3):
                    q = h + Q(ax, math.radians(an)) @ d; m = h + Q(ax, math.radians(an)) @ d * .6
                    best = an
                    if min(far(q), far(m)) <= goal and an > 0: break
                    if an > 40 and far(q) > far(h + Q(ax, math.radians(an - 3)) @ d) and far(q) < goal * 1.6: break
                s.turn(n, Q(ax, math.radians(best)))
        side = (pn * thumb[1] + f * thumb[2]).normalized(); T = C + a * thumb[0] * k + side * (r + .0105 * k)
        for _ in range(8):
            for n, w in ((f'finger1-3{sd}', .5), (f'finger1-2{sd}', .55), (f'finger1-1{sd}', .28)):
                h = s.b(n).head.copy(); tip = s.b(f'finger1-3{sd}').tail.copy(); s.turn(n, Q().slerp((tip - h).rotation_difference(T - h), w))
        return C, a
    def begin(s):
        s.quiet(True)
        for p in s.rig.pose.bones: p.matrix_basis = M()
        update(); s.restfoot = {sd: s.head('toe1-1' + sd) - s.head('foot' + sd) for sd in ('.L', '.R')}; s.hip = s.head('root').copy(); s.ankle = s.head('foot.L').z
    def move(s, x=0, y=0, z=0, roll=0, pitch=0, yaw=0):
        """Shift and tilt the hips: roll lowers the right side, pitch bends forwards."""
        p = s.b('root'); c = p.head.copy(); q = Q((0, 0, 1), math.radians(yaw)) @ Q((1, 0, 0), math.radians(pitch)) @ Q((0, 1, 0), math.radians(-roll)); p.matrix = M.Translation(c + P(x, y, z)) @ q.to_matrix().to_4x4() @ M.Translation(-c) @ p.matrix; update()
    def grab(s): return {p.name: p.matrix_basis.copy() for p in s.rig.pose.bones}
    def put(s, g):
        for n, m in g.items(): s.b(n).matrix_basis = m
        update()
    def bones(s): return {p.name: (s.rig.matrix_world @ p.matrix).copy() for p in s.rig.pose.bones}
    def key(s, frame, g=None):
        if g: s.put(g)
        for p in s.rig.pose.bones: p.keyframe_insert('rotation_quaternion', frame=frame); p.keyframe_insert('location', frame=frame)

def frozen(o, name=None, frame=None):
    """The object as it is now, modifiers applied, as a new plain mesh in world space. Vertex groups stay."""
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); me.transform(o.matrix_world); n = bpy.data.objects.new(name or o.name + '.hi', me); bpy.context.collection.objects.link(n)
    for g in o.vertex_groups:
        if g.name not in n.vertex_groups: n.vertex_groups.new(name=g.name)
    return n

def daylight(s, res=(960, 540), samples=24, ground=(.33, .34, .32)):
    s.render.engine = 'CYCLES'; c = s.cycles; c.samples = samples; c.use_denoising = True; c.device = 'CPU'; s.render.resolution_x, s.render.resolution_y = res; s.render.threads_mode = 'FIXED'; s.render.threads = 8; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = 0
    w = bpy.data.worlds.new('sky'); s.world = w; w.use_nodes = True; n = w.node_tree.nodes; bg = n.get('Background') or n.new('ShaderNodeBackground'); bg.inputs[0].default_value = (.42, .58, .85, 1); bg.inputs[1].default_value = .85
    su = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); su.data.energy = 4.2; su.data.angle = .009; su.data.color = (1, .95, .86); su.rotation_euler = (math.radians(48), 0, math.radians(-38)); bpy.context.collection.objects.link(su)
    me = bpy.data.meshes.new('floor'); me.from_pydata([(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)]); f = bpy.data.objects.new('floor', me); bpy.context.collection.objects.link(f); mt = bpy.data.materials.new('floor'); mt.use_nodes = True; mt.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*ground, 1); mt.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .9; me.materials.append(mt); return f
def camera(s, eye, at, lens=50):
    c = s.camera or bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    if not s.camera: bpy.context.collection.objects.link(c); s.camera = c
    c.data.lens = lens; c.location = eye; c.rotation_euler = (V(at) - V(eye)).to_track_quat('-Z', 'Y').to_euler(); return c
def shoot(s, path): s.render.image_settings.file_format = 'JPEG'; s.render.image_settings.quality = 92; s.render.filepath = path; bpy.ops.render.render(write_still=True)
