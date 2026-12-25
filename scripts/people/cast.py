"""The cast: who they are, what they wear, how they stand. make(name) gives a posed person with garments ready to fall."""
from cloth import *
from paint import *
from props import *

HEADB = ('neck', 'head', 'jaw', 'levator', 'oculi', 'orbic', 'oris', 'risor', 'special', 'tempor', 'tongue', 'eye'); HANDB = ('wrist', 'finger', 'metacarpal')
def parts_of(p, k):
    """Main bone of every body vertex: head, hand, arm, leg, foot, trunk."""
    g = {q.index: q.name for q in p.body.vertex_groups}; bn = {b.name for b in p.rig.data.bones}; out = []
    for v in p.body.data.vertices[:13380]:
        w = [(q.weight, g[q.group]) for q in v.groups if g[q.group] in bn]; n = max(w)[1] if w else 'root'
        out.append('head' if n.startswith(HEADB) else 'hand' if n.startswith(HANDB) else 'arm' if 'arm' in n else 'foot' if n.startswith(('foot', 'toe')) else 'leg' if 'leg' in n else 'trunk')
    return np.array(out)

class Figure:
    def __init__(f, name, look, skin, hair=None, brow='eyebrow001', targets=None, eyes='low-poly', skintint=(1, 1, 1), hairtint=(.05, .03, .02)):
        f.p = p = Person(name, look, [], skin, hair, [(eyes, 'Eyes')] + ([(brow, 'Eyebrows')] if brow else []), targets); f.name = name; f.soft = []; f.hard = []; f.things = []; f.skintint = skintint; f.hairtint = hairtint; f.keys = {}; f.mid = None
        p.begin(); f.k = p.hip.z / .9314; f.where = parts_of(p, f.k); f.show = {'head', 'hand', 'arm', 'leg', 'trunk'}; f.gloves = None; f.skin = skin; f.brow = brow
        co = np.array([v.co for v in p.body.data.vertices[:13380]]); f.top = co[:, 2].max()
    # ---- garments
    def wear(f, asset, which, kind, ident, tint, neck=None, lv=2, shape=None, **kw):
        """A garment of the wardrobe: 'top' or 'bottom' pieces or 'all' of it."""
        p = f.p; g = p.wear.get(asset) or p.add(asset); ps = pieces(g); h = .62 * f.top; ix = np.concatenate([q[0] for q in ps if which == 'all' or (q[4][2] > h) == (which == 'top')]); o = cut(g, ix, f.name + '.' + asset + '.' + which); g.hide_render = True; g.hide_viewport = True
        for c in o.data.vertices:
            if shape: c.co = V(P(*shape(c.co.x, c.co.z, -c.co.y)))
        if which == 'top' or asset in ('namuhekam_male_polo_shirt', 'toigo_fisherman_sweater'):
            z0 = min(c.co.z for c in o.data.vertices); add = kw.pop('longer', .05) * f.k
            for c in o.data.vertices: w = max(0, 1 - (c.co.z - z0) / (.2 * f.k)) if abs(c.co.x) < .3 * f.k else 0; c.co.z -= add * w; c.co.x *= 1 + .05 * w; c.co.y *= 1 + .05 * w
        fine(o, lv); remember(o, f.k); outside(o, p.body, .006 if which != 'bottom' else .0045)
        if which != 'bottom' and f.soft: outside(o, f.soft[-1][0], .005, .03, 2)
        z = [v.co.z for v in o.data.vertices]; a, b = max(z), min(z)
        pin = kw.pop('pin', None) or ((lambda x, y, z: (y - (a - .06)) / .035) if which == 'bottom' else (lambda x, y, z: (y - (a - .05)) / .02)); paint(o, ident, tint, picture(find(asset)), **kw); f.soft.append((o, kind, pin)); return o
    def rigid(f, asset, ident, tint, kind='Clothes', lv=0, **kw):
        p = f.p; o = p.wear.get(asset) or p.add(asset, kind)
        fine(o, lv); remember(o, f.k); paint(o, ident, tint, picture(find(asset)), **kw); f.hard.append(o); return o
    def suit(f, kind, ident, tint, off, y0=.1, y1=9, lv=2, loose=None, pin=None, flare=None, name='suit', arm=9, **kw):
        """A garment grown from the body itself: off(part of the body, x, y, z) -> distance from the skin. y0..y1: from hem to collar (of a body of normal height)."""
        p = f.p; b = p.body; k = f.k; o = cut(b, range(15328, 18002), f.name + '.' + name); m = o.data
        bm = bmesh.new(); bm.from_mesh(m); bm.normal_update(); no = {v: v.normal.copy() for v in bm.verts}
        for v in bm.verts:
            x, y, z = v.co.x / k, v.co.z / k, -v.co.y / k; v.co += no[v] * off(abs(x), y, z) * k
        for _ in range(2): bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        [bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=c, plane_no=nn, clear_outer=True) for c, nn in ((V((0, 0, y1 * k)), V((0, 0, 1))), (V((0, 0, y0 * k)), V((0, 0, -1))), (V((arm * k, 0, 0)), V((1, 0, 0))), (V((-arm * k, 0, 0)), V((-1, 0, 0))))]; bm.to_mesh(m); bm.free()
        if flare:
            for v in m.vertices: v.co = V(P(*[q * k for q in flare(v.co.x / k, v.co.z / k, -v.co.y / k)]))
        fine(o, lv); remember(o, k); outside(o, b, .005, rounds=2); f.soft and outside(o, f.soft[-1][0], .006, .03, 2); paint(o, ident, tint, mode='flat', **kw); f.soft.append((o, kind, (lambda x, y, z: pin(abs(x) / k, y / k, z / k)) if pin else (lambda x, y, z: 0), loose)); return o
    def thing(f, objs, bone=None):
        for o in objs if isinstance(objs, (list, tuple)) else [objs]: o['bone'] = bone or ''; f.things.append(o)
    def onhead(f, o): o['bone'] = 'head'; o['rest'] = 1; f.things.append(o)
    def pose(f): f.at = f.p.grab(); return f.at
    def key(f, name): f.keys[name] = f.p.bones(); f.p.put(f.at)

# ---- clothing patterns, in the rest position of a person of normal height (x left, y up, z forwards)
def plain_tee(x, y, z, v): return N.m('ADD', .74, 0)
def stripes(w=.05, dark=.25, lo_=.98, hi_=1.40): return lambda x, y, z, v: v * mix(1, dark, within(frac(y / w), 0, .42, .03) * within(y, lo_, hi_, .001))
def band(y0, y1, k=.2): return lambda x, y, z, v: v * mix(1, k, within(y, y0, y1))
def raglan(k=.25): return lambda x, y, z, v: v * mix(1, k, ramp(ab(x) - (.30 - (y - 1.2) * .55) , -.002, .002) * ramp(y, 1.05, 1.06))
def number(y0=1.18): 
    return lambda x, y, z, v: v * mix(1, .18, ramp(z, 0, .01) * hi(within(ab(x + .0), .028, .05) * within(y, y0, y0 + .15), within(ab(x), 0, .05) * hi(within(y, y0 + .128, y0 + .15), hi(within(y, y0, y0 + .022), within(y, y0 + .064, y0 + .086)))))
def zipline(x, y, z, y0=.92, y1=1.47): return ramp(z, 0, .01) * within(ab(x), -1, .004, .001) * within(y, y0, y1)
def seams(x, y, z):
    """Sewing lines of an overall: sides, shoulders, arm holes, belt, knees."""
    return hi(hi(line(z, -.015, .003) * ramp(ab(x), .06, .07), line(y, 1.03, .003)), hi(line(y, .985, .003), line(ab(x) - (y - 1.38) * .35, .205, .003) * ramp(y, 1.2, 1.21)))
def overall_off(torso=.032, leg=.036, arm=.027):
    def off(x, y, z):
        if x > .2 and y > .9 and x + y > 1.45: return (arm if x < .44 else arm * max(.25, 1 - (x - .44) / .05)) * (1 if y < 1.38 else .7)  # sleeve, narrow at the wrist
        if y > 1.42: return .006 + max(0, 1.50 - y) * .2
        if y > .97 and y < 1.045: return .012
        if y > .9: return torso
        return leg * (1 if y > .2 else max(.35, (y - .06) / .14))
    return off
def overall_pin(x, y, z): return max(1 if y > 1.475 else 0, .75 if .985 < y < 1.03 and x < .25 else 0, 1 if x > .505 else 0, .5 if y < .09 else 0)
def overall_bump(x, y, z): return seams(x, y, z) * -.0012 + within(y, .985, 1.03) * .0015 + zipline(x, y, z) * .001 + within(y, 1.474, 2) * .001
