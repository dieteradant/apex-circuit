"""The racing driver from chest to hands: overall that crumples at the elbow, gloves whose fingers close on the rim by touch, helmet, neck collar, belts. Keeps work/driver.blend.
Measures as in the cockpit of the game: rim .176 m round, tube .0165, its middle .33 m below and .51 m ahead of the eyes, tilted by .37."""
import sys; sys.path.insert(0, __import__('os').path.expanduser('~/apex-render/people/src'))
import time, json
from high import *
R, TUBE, DOWN, AHEAD, TILT, HA = .176, .0165, .335, .51, .37, .17
def limb_marks(o, p, sd):
    """Attribute 'limb': angle round the forearm (0..1), metres from the wrist up the arm, 0; attribute 'glove': angle round the finger from the back of the hand, metres from the knuckle, what (0 hand, 1 finger, 2 thumb)."""
    k = 1 if sd == '.L' else -1; B = p.rig.data.bones; e, w = B['lowerarm01' + sd].head_local, B['wrist' + sd].head_local; ax = (e - w).normalized(); f = (B['finger3-1' + sd].head_local - w).normalized(); t = B['finger2-1' + sd].head_local - B['finger5-1' + sd].head_local; t = (t - f * t.dot(f)).normalized(); n = f.cross(t).normalized() * k
    g = {q.index: q.name for q in o.vertex_groups}; me = o.data; A = np.zeros((len(me.vertices), 3), np.float32); G = np.zeros((len(me.vertices), 3), np.float32); u0 = ax.cross(n).normalized(); v0 = u0.cross(ax)
    for v in me.vertices:
        d = v.co - w; A[v.index] = (math.atan2(d.dot(u0), d.dot(v0)) / math.tau % 1, d.dot(ax), 0); bs = [(q.weight, g[q.group]) for q in v.groups if g[q.group].startswith('finger') and g[q.group][6].isdigit()]
        if bs and sum(q for q, _ in bs) > .5:
            b = max(bs)[1]; i = int(b[6]); j = int(b[8]); dd = (B[b].tail_local - B[b].head_local).normalized(); q = v.co - B[b].head_local; s0 = sum(B[f'finger{i}-{m}{sd}'].length for m in range(1, j)); s_ = s0 + q.dot(dd); pr = q - dd * q.dot(dd); nn = (n - dd * n.dot(dd)).normalized() if i > 1 else (n * .5 + t * -.5 - dd * (n * .5 + t * -.5).dot(dd)).normalized(); side = dd.cross(nn); G[v.index] = (math.atan2(pr.dot(side), -pr.dot(nn)) / math.pi, s_, 2 if i == 1 else 1)
        else: q = v.co - w; G[v.index] = (0, 0, 0)
    for name, a in (('limb', A), ('glove', G)):
        at = me.attributes.get(name) or me.attributes.new(name, 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', a.ravel())
def attr(name):
    n = N.t.nodes.new('ShaderNodeAttribute'); n.attribute_name = name; s = N.t.nodes.new('ShaderNodeSeparateXYZ'); N.t.links.new(n.outputs['Vector'], s.inputs[0]); return [N(s.outputs[i]) for i in range(3)]
def sine(a): return N.m('SINE', a)
JOINTS = (.0, .043, .069)
def glove_bump(x, y, z):
    phi, s, w = attr('glove'); an, up, _ = attr('limb'); fin = ramp(w, .4, .6); seam = lo(ab(ab(phi) - .5), 1) * .026  # metres round the finger
    far_ = ramp(s, .012, .024); ridge = (1 - ramp(seam, .0006, .0016)) * fin * far_; back = 1 - ramp(ab(phi), .3, .42); pleat = 0
    for j in JOINTS[1:]: pleat = hi(pleat, (1 - ramp(ab(s - j), .004, .011)) * back * fin) if not isinstance(pleat, int) else (1 - ramp(ab(s - j), .004, .011)) * back * fin
    grain = noise(900, 2, N.t.nodes['Attribute'].outputs['Vector']); soft = noise(70, 3, N.t.nodes['Attribute'].outputs['Vector']); strap = within(up, .008, .034, .0008); hem = within(up, .052, .057, .0008)
    return ridge * .0011 + pleat * sine(s * 2100) * .00055 + grain * .00022 + soft * .0022 + strap * .0016 + hem * .0014 + line(up, .031, .0012) * strap * -.0006
def glove_paint(x, y, z, v):
    phi, s, w = attr('glove'); an, up, _ = attr('limb'); fin = ramp(w, .4, .6); seam = ab(ab(phi) - .5) * .026; stitch = (1 - ramp(seam, .0007, .0012)) * fin * within(frac(s * 230), .12, .68, .06) * ramp(s, .012, .024); palm = ramp(ab(phi), .5, .53) * fin * ramp(s, .008, .03); strap = within(up, .008, .034, .0006)
    base = mix(mix(.72, .36, palm), .16, strap); grain = noise(260, 3, N.t.nodes['Attribute'].outputs['Vector']); base = base * (.78 + grain * .45); tip = ramp(s, .072, .074) * fin * palm; base = mix(base, .2, tip); return mix(base, 1.0, stitch * .85)
def suit_bump(x, y, z):
    an, up, _ = attr('limb'); cuff = within(up, -.03, .038, .001); quilt = noise(240, 2, N.t.nodes['Attribute'].outputs['Vector'])
    side = hi(line(an, .25, .004), line(an, .75, .004)) * ramp(up, .04, .042)
    lump = noise(9, 2, N.t.nodes['Attribute'].outputs['Vector']); crease = lambda f, k, a: hi(sine(up * f + sine(an * 6.2832 + a) * k + lump * 13), 0) ** 2; folds = (crease(95, 1.9, .6) * within(up, .055, .16, .02) * .0042 + crease(58, 2.6, 2.4) * within(up, .15, .52, .05) * .0062)
    return overall_bump(x, y, z) + folds + sine(an * 6.2832 * 46) * cuff * .0007 + line(up, .040, .002) * .001 + side * -.0009 + quilt * .0005
def suit_paint(x, y, z, v):
    an, up, _ = attr('limb'); arm_ = ramp(ab(x), .2, .21); cuff = within(up, -.03, .039, .0008); stripe = within(an, .40, .60, .003) * ramp(up, .05, .052) * arm_; edge = hi(line(an, .388, .008), line(an, .612, .008)) * ramp(up, .05, .052) * arm_; shoulder = within(ab(x) - (y - 1.38) * .12, .12, .19) * ramp(y, 1.40, 1.402); d = 1 - hi(seams(x, y, z), hi(line(an, .25, .003), line(an, .75, .003)) * ramp(up, .04, .042)) * .4
    grain = noise(300, 2, N.t.nodes['Attribute'].outputs['Vector']); return v * d * (.88 + grain * .22) * mix(mix(1, .2, hi(stripe, shoulder)), .16, cuff) + edge * .0
def ribbon(name, pts, nrm, w, th, seg=6):
    """A strap through points, lying flat on the direction nrm."""
    def bd(bm):
        rows = []
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); n = (nrm[i] - t * nrm[i].dot(t)).normalized(); s = t.cross(n); rows.append([bm.verts.new(p + s * w * a + n * th * b) for a, b in ((-.5, 0), (-.46, 1), (.46, 1), (.5, 0))])
        for r, q in zip(rows, rows[1:]):
            for i in range(3): bm.faces.new((r[i], r[i + 1], q[i + 1], q[i]))
    return solid(name, bd, 50)
def build():
    f = Figure('driver', dict(gender=1, age=.54, muscle=.58, weight=.47, height=.55), 'young_caucasian_male', None, 'eyebrow001'); p = f.p; k = f.k; f.gloves = ((.115, .117, .124), BOT); f.show = {'head', 'hand'}
    off = overall_off(torso=.026, arm=.021)
    o = f.suit('suit', TOP, (.055, .06, .075), off, y0=.90, y1=1.485, pin=lambda x, y, z: max(1 if y > 1.465 else 0, 1 if y < .93 else 0), gain=.78, rough=.9, pattern=suit_paint, bump=suit_bump, name='overall')
    # mark both forearms before the paint asks for them
    a, b = o.copy(), None; limb_marks(o, p, '.R'); la = np.empty(len(o.data.vertices) * 3, np.float32); o.data.attributes['limb'].data.foreach_get('vector', la); la = la.reshape(-1, 3).copy(); limb_marks(o, p, '.L'); lb = np.empty(len(o.data.vertices) * 3, np.float32); o.data.attributes['limb'].data.foreach_get('vector', lb); lb = lb.reshape(-1, 3); xs = np.array([v.co.x for v in o.data.vertices]); la[xs > 0] = lb[xs > 0]; lb[:] = la; lb[np.abs(xs) < .2 * k, 1] = .3; o.data.attributes['limb'].data.foreach_set('vector', lb.ravel()); bpy.data.objects.remove(a)
    # cuffs lie close to the wrist
    helmet(f, (.72, .7, .66), lambda x, y, z, v: v * mix(mix(1, .1, within(ab(x), .018, .036, .001) * ramp(y, .056, .058)), .22, within(y + z * .12, -.075, -.045, .001) * (1 - ramp(z, -.022, -.02))))
    p.move(pitch=-12); p.spine(bend=6); p.look(down=7)
    eye = (p.head('eye.L') + p.head('eye.R')) / 2; f.eye = eye.copy(); C = eye + P(0, -DOWN, AHEAD); nw = P(0, math.sin(TILT), -math.cos(TILT)); up = P(0, math.cos(TILT), math.sin(TILT)); f.wheel = C
    for sd, sg in (('.R', -1), ('.L', 1)):
        x = V((sg, 0, 0)); rim = C + (x * math.cos(HA) + up * math.sin(HA)) * R; T = (up * math.cos(HA) - x * math.sin(HA)).normalized(); o2 = x * math.cos(HA) + up * math.sin(HA); fd = (-nw * .94 + T * .34).normalized(); pn = (-o2 * .95 - nw * .22).normalized(); loc = lambda q: (q.x * sg, q.z, -q.y); w = rim - fd * .09 - pn * .03; b0 = p.grab()
        for it in range(4):
            p.put(b0); p.arm(sd, loc(w), (1, -1.25, -.25), loc(fd), loc(pn), lift=-2); c, a = p.grasp(sd, TUBE, slant=.34, thumb=(.050, .62, -.62), depth=.0128, finger=.0100, most=96); w += rim - c
        print(sd, 'grip off by', (rim - c).length, 'rim direction', a.dot(T))
    f.pose(); return f
def dressup(f, out):
    """Collar for the neck and belts, laid on the fallen overall."""
    from mathutils.bvhtree import BVHTree
    p = f.p; suit = next(o for o in out if 'overall' in o.name); bm = bmesh.new(); bm.from_mesh(suit.data); t = BVHTree.FromBMesh(bm); bm.free(); neck = f.neck; chest = f.chest; things = []
    def on(q, d): h = t.ray_cast(q + d * .5, -d); return (h[0], h[1] if h[1].dot(d) > 0 else -h[1]) if h[0] else (q, d)
    fw = V((0, -1, 0)); upv = V((0, 0, 1))
    for s in (-1, 1):
        pts, ns = [], []
        for i in range(15):
            u = i / 14; ang = u * 2.0 - .42; d = (fw * math.sin(ang) + upv * math.cos(ang)).normalized(); q = V((s * (.088 - .045 * max(0, u - .3) / .7), neck.y - .0, neck.z - .06 - .30 * max(0, u - .35) / .65)); h, n = on(q, d); pts.append(h + n * .004); ns.append(n)
        b = ribbon(f'belt{s}', pts, ns, .05, .0028); paint(b, ACC, (.42, .02, .025), mode='flat', gain=.8, rough=.7); things.append((b, 'spine01'))
        a = ribbon(f'hansleg{s}', [q + n * .006 for q, n in zip(pts[:9], ns[:9])], ns[:9], .068, .013); paint(a, 0, (1, 1, 1), mode='flat', gain=.035, rough=.3, spec=.6); things.append((a, 'spine01'))
        e = p.b('head').head; st = [V((s * .085, neck.y + .075, neck.z + .035)), V((s * .118, neck.y + .02, neck.z + .055)), V((s * .134, neck.y - .035, neck.z + .072))]; r = ribbon(f'tether{s}', st, [V((s, .2, .5))] * 3, .018, .002); paint(r, 0, (1, 1, 1), mode='flat', gain=.05); things.append((r, 'neck01'))
    def yoke(bm):
        rows = []
        for i in range(17):
            a = (i / 16 - .5) * 2.1; r = .108; c = neck + V((math.sin(a) * r, math.cos(a) * r * .95 - .012, 0)); hgt = .058 * math.cos(a * .8) ** 2; ou = V((math.sin(a), math.cos(a), 0)); rows.append([bm.verts.new(c + ou * q + V((0, 0, z))) for q, z in ((0, -.035), (.0, hgt), (.006, hgt + .006), (.013, hgt), (.022, -.035))])
        for r, q in zip(rows, rows[1:]):
            for i in range(4): bm.faces.new((r[i], q[i], q[i + 1], r[i + 1]))
    y = solid('hanscollar', yoke, 50); paint(y, 0, (1, 1, 1), mode='flat', gain=.035, rough=.3, spec=.6); things.append((y, 'spine01'))
    bk = solid('buckle', lambda b: lathe(b, [(.0005, .012), (.026, .012), (.03, .008), (.031, 0)], frame(chest, fw), 20)); paint(bk, 0, (1, 1, 1), mode='flat', gain=.3, rough=.3); things.append((bk, 'spine03')); return things
if __name__ == '__main__':
    t = time.time(); start(); f = build(); p = f.p; mode = sys.argv[-1]
    g = handmade(f, {'hand', 'arm'}, .0019)  # glove with a cuff that runs on under the sleeve
    # keep hand and the last bit of the forearm; both sides marked
    B = p.rig.data.bones; keep = []
    for sd in ('.L', '.R'):
        w = B['wrist' + sd].head_local; ax = (B['lowerarm01' + sd].head_local - w).normalized(); keep += [v.index for v in g.data.vertices if (v.co.x > 0) == (sd == '.L') and (v.co - w).dot(ax) < .058]
    g2 = cut(g, keep, 'driver.glove'); bpy.data.objects.remove(g); fine(g2, 1); hs = []
    for sd in ('.L', '.R'):
        h = cut(g2, [v.index for v in g2.data.vertices if (v.co.x > 0) == (sd == '.L')], 'driver.glove' + sd); limb_marks(h, p, sd); remember(h, f.k); iron(h, 3); paint(h, BOT, f.gloves[0], mode='flat', gain=.8, rough=.72, pattern=glove_paint, bump=glove_bump); hs.append(h)
    bpy.data.objects.remove(g2)
    if mode == 'look':
        p.quiet(False); daylight(bpy.context.scene, (800, 600), 24); c = f.wheel; bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=TUBE * .97, major_segments=80, minor_segments=20, location=c, rotation=(math.pi / 2 - TILT, 0, 0)); p.body.hide_render = True
        s = bpy.context.scene; camera(s, f.eye + P(0, .03, .0), c + P(0, .03, 0), 24); shoot(s, HERE + '/out/drv-eye.jpg'); r = hs[1]; q = p.head('finger3-1.R'); camera(s, q + P(.05, .22, -.28), q, 45); shoot(s, HERE + '/out/drv-hand.jpg'); camera(s, q + P(.30, .06, .25), q, 45); shoot(s, HERE + '/out/drv-front.jpg'); camera(s, f.eye + P(-.9, .15, 1.3), f.eye + P(0, -.22, .15), 45); shoot(s, HERE + '/out/drv-out.jpg'); print('ok look', round(time.time() - t)); sys.exit()
    f.gloves_made = hs; f.neck = None
    col = collider(p); [drape(o, kind, pin, hit=False, loose=-.055) for o, kind, pin, _ in f.soft]; settle(p, f.at, end=62); suit = frozen(f.soft[0][0], 'driver.overall'); iron(suit, 3); suit['part'] = 'soft'; suit['id'] = TOP; suit['tint'] = f.soft[0][0]['tint']; suit['alpha'] = False
    out = [suit]
    for h in hs + f.hard: n = frozen(h, h.name); [n.__setitem__(q, h[q]) for q in ('id', 'tint', 'alpha')]; n['part'] = 'hard'; out.append(n)
    hd = handmade(f, {'head'}); paint(hd, SKIN, (1, 1, 1), picture(find(f.skin)), mode='raw', rough=.55); n = frozen(hd, 'driver.head'); n['id'] = SKIN; n['tint'] = (1, 1, 1); n['alpha'] = False; n['part'] = 'body'; out.append(n)
    f.neck = p.head('neck01') + V((0, -.012, .035)); f.chest = None; q = p.head('spine03'); v = min((v.co for v in suit.data.vertices if abs(v.co.x) < .03 and abs(v.co.z - q.z) < .03), key=lambda c: c.y); f.chest = v + V((0, .004, 0))
    for o, b in dressup(f, out): g = o.vertex_groups.new(name=b); g.add(range(len(o.data.vertices)), 1, 'REPLACE'); o['part'] = 'thing'; out.append(o)
    s = bpy.context.scene; bn = p.bones(); s['keys'] = json.dumps({'at': {b: [list(r) for r in m] for b, m in bn.items()}}); s['k'] = f.k; s['eye'] = list(f.eye); s['wheel'] = list(f.wheel)
    for o in list(bpy.data.objects):
        if o not in set(out): bpy.data.objects.remove(o, do_unlink=True)
    for o in out: o.hide_render = o.hide_viewport = False
    bpy.data.orphans_purge(do_recursive=True); bpy.ops.wm.save_as_mainfile(filepath=HERE + '/work/driver.blend', compress=True)
    daylight(s, (800, 600), 24); c = V(s['wheel']); e = V(s['eye']); bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=TUBE * .97, major_segments=80, minor_segments=20, location=c, rotation=(math.pi / 2 - TILT, 0, 0)); T = bpy.context.object; m = bpy.data.materials.new('rim'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.02, .02, .022, 1); T.data.materials.append(m)
    q = V([json.loads(s['keys'])['at']['finger3-1.R'][i][3] for i in range(3)]); hid = [o for o in out if 'helmet' in o.name or 'head' in o.name or 'hans' in o.name or 'tether' in o.name]
    camera(s, e + P(-.9, .15, 1.3), e + P(0, -.22, .15), 45); shoot(s, HERE + '/out/drv-out.jpg'); camera(s, e + P(-1.3, .05, -.7), e + P(0, -.15, .1), 45); shoot(s, HERE + '/out/drv-back.jpg')
    for o in hid: o.hide_render = True
    camera(s, e + P(0, .03, 0), c + P(0, .03, 0), 24); shoot(s, HERE + '/out/drv-eye.jpg'); camera(s, q + P(.05, .22, -.28), q, 45); shoot(s, HERE + '/out/drv-hand.jpg'); print('ok driver', round(time.time() - t))
