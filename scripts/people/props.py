"""Things in people's hands, built from simple solids. All in the person's space (x left, y up, z forwards)."""
from paint import *
def solid(name, build, smooth=40):
    bm = bmesh.new(); build(bm); me = bpy.data.meshes.new(name); bm.normal_update(); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); only(o); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth)); me.uv_layers.new(name='UVMap'); return o
def rod(bm, a, b, r, r2=None, seg=10, caps=True):
    a, b = P(*a), P(*b); d = b - a; g = bmesh.ops.create_cone(bm, cap_ends=caps, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=d.length); bmesh.ops.transform(bm, matrix=M.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(), verts=g['verts']); return g['verts']
def block(bm, c, size, rot=None, bevel=0):
    g = bmesh.ops.create_cube(bm, size=1); m = M.Translation(P(*c)) @ (rot.to_matrix().to_4x4() if rot else M()) @ M.Diagonal((size[0], size[2], size[1], 1)); bmesh.ops.transform(bm, matrix=m, verts=g['verts'])
    if bevel: bmesh.ops.bevel(bm, geom=list({e for v in g['verts'] for e in v.link_edges}), offset=bevel, segments=2, affect='EDGES', profile=.7)
def lathe(bm, prof, mat, seg=32):
    """prof: (radius, along); axis = local z of mat"""
    rings = [[bm.verts.new(mat @ V((r * math.cos(a), r * math.sin(a), h))) for a in (i / seg * math.tau for i in range(seg))] for r, h in prof]
    for p, q in zip(rings, rings[1:]):
        for i in range(seg): j = (i + 1) % seg; bm.faces.new((p[i], p[j], q[j], q[i]))
def frame(at, z, x=None):
    z = z.normalized(); x = (x or V((0, 0, 1)) if abs(z.z) < .9 else V((1, 0, 0))); x = (x - z * x.dot(z)).normalized(); y = z.cross(x); m = M((x, y, z)).transposed().to_4x4(); m.translation = at; return m
def phone(c, rot): o = solid('phone', lambda b: block(b, c, (.074, .152, .009), rot, .004)); paint(o, 0, (1, 1, 1), mode='flat', gain=.02, rough=.25, spec=.5); return o
def cup(c):
    o = solid('cup', lambda b: (lathe(b, [(.0005, -.05), (.028, -.05), (.041, .052), (.0425, .054), (.0425, .057), (.036, .06), (.0005, .06)], M.Translation(P(*c)), 20))); paint(o, 0, (1, 1, 1), mode='flat', rough=.6, pattern=lambda x, y, z, v: [mix(.72, .30, within(y, c[1] - .02, c[1] + .025)), mix(.70, .10, within(y, c[1] - .02, c[1] + .025)), mix(.66, .07, within(y, c[1] - .02, c[1] + .025))]); return o
def umbrella(hand, tip, R=.53):
    """hand -> tip: direction of the stick; eight panels hanging between their ribs."""
    a, b = P(*hand), P(*tip); d = (b - a).normalized(); m = frame(b, d); S, K = 8, 5
    def canopy(bm):
        gr = [[None] * (S * K) for _ in range(9)]
        for j in range(9):
            t = j / 8; r = R * math.sin(t * 1.25) / math.sin(1.25); h = -.215 * (1 - math.cos(t * 1.25)) / (1 - math.cos(1.25))
            for i in range(S * K): f = (i % K) / K; sag = 4 * f * (1 - f); a2 = i / (S * K) * math.tau; rr = r * (1 - sag * .055 * t * t) * (math.cos(math.pi / S) / math.cos((f - .5) * math.tau / S)) ** (.55); gr[j][i] = bm.verts.new(m @ V((rr * math.cos(a2), rr * math.sin(a2), h - .012 * sag * t + .02)))
            if j == 0: c = bm.verts.new(m @ V((0, 0, .02))); [bm.verts.remove(v) for v in gr[0]]; gr[0] = [c] * (S * K)
        for j in range(8):
            for i in range(S * K):
                q = [gr[j][i], gr[j + 1][i], gr[j + 1][(i + 1) % (S * K)], gr[j][(i + 1) % (S * K)]]; u = []; [u.append(v) for v in q if v not in u]; bm.faces.new(u)
    o = solid('umbrella', canopy, 28); s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = .003; only(o); bpy.ops.object.modifier_apply(modifier='t'); paint(o, ACC, (.03, .05, .12), mode='flat', gain=.7, rough=.55)
    def stick(bm):
        t = b + d * .055; rod(bm, hand, (b.x, b.z, -b.y), .005, seg=6); rod(bm, (b.x, b.z, -b.y), (t.x, t.z, -t.y), .004, .002, 6); e = a - d * .1; rod(bm, hand, (e.x, e.z, -e.y), .0125, .014, 8)
        for i in range(S): an = i / S * math.tau; r0 = m @ V((R * .97 * math.cos(an), R * .97 * math.sin(an), -.2)); r1 = m @ V((R * .5 * math.cos(an), R * .5 * math.sin(an), -.035)); c0 = m @ V((0, 0, -.19)); f = lambda q: (q.x, q.z, -q.y); rod(bm, f(c0), f(r1), .0022, seg=3)
    k = solid('stick', stick); paint(k, 0, (1, 1, 1), mode='flat', gain=.03, rough=.35, spec=.5); return [o, k]
def flag(hand, tip, wind=(1, -.35, .1), size=(.75, .6), tint=(.8, .55, .02)):
    a, b = P(*hand), P(*tip); d = (b - a).normalized(); w = P(*wind).normalized(); n = d.cross(w).normalized(); U, Vn = 22, 16
    def sheet(bm):
        g = [[bm.verts.new(b - d * (size[1] * j / Vn + .01) + w * (size[0] * (i / U) * (.93)) + n * (math.sin(i / U * 7.5 + j / Vn * 1.4) * .062 * (i / U) ** .7 + math.sin(i / U * 15 - j / Vn * 2) * .012) - V((0, 0, .16 * (i / U) ** 1.6))) for i in range(U + 1)] for j in range(Vn + 1)]
        for j in range(Vn):
            for i in range(U): bm.faces.new((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]))
    o = solid('flag', sheet, 180); s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = .002; only(o); bpy.ops.object.modifier_apply(modifier='t'); paint(o, ACC, tint, mode='flat', gain=.85, rough=.7)
    def pole(bm): e = a - d * .16; rod(bm, (e.x, e.z, -e.y), (b.x, b.z, -b.y), .0095, seg=8)
    k = solid('pole', pole); paint(k, 0, (1, 1, 1), mode='flat', gain=.55, rough=.4); return [o, k]
def furled(a, b, tint=(.62, .02, .02)):
    d = (P(*b) - P(*a)); L = d.length
    o = solid('roll', lambda bm: lathe(bm, [(.0005, L * .3), (.016, L * .31), (.024, L * .4), (.021, L * .55), (.027, L * .7), (.024, L * .9), (.012, L * .985), (.0005, L * .99)], frame(P(*a), d), 14)); paint(o, ACC, tint, mode='flat', gain=.8); k = solid('pole', lambda bm: rod(bm, a, b, .0095, seg=8)); paint(k, 0, (1, 1, 1), mode='flat', gain=.55, rough=.4); return [o, k]
def wheel(c, axis, R=.33, W=.27):
    m = frame(P(*c), P(*axis)); h = W / 2
    ty = solid('tyre', lambda b: lathe(b, [(.225, -h * .93), (.24, -h), (.29, -h * 1.02), (.318, -h * .93), (R, -h * .78), (R, -.05), (R - .004, -.048), (R - .004, -.042), (R, -.04), (R, .04), (R - .004, .042), (R - .004, .048), (R, .05), (R, h * .78), (.318, h * .93), (.29, h * 1.02), (.24, h), (.225, h * .93)], m, 40), 50); paint(ty, 0, (1, 1, 1), mode='flat', gain=.022, rough=.9)
    def rim(b):
        lathe(b, [(.225, -h * .93), (.215, -h * .9), (.2, -h * .5), (.2, h * .6), (.215, h * .92), (.226, h * .95)], m, 40)
        for i in range(10): a = i / 10 * math.tau; p = [m @ V((r * math.cos(a), r * math.sin(a), z)) for r, z in ((.03, h * .35), (.208, h * .78))]; f = lambda q: (q.x, q.z, -q.y); rod(b, f(p[0]), f(p[1]), .017, .012, 6)
        lathe(b, [(.0005, h * .55), (.025, h * .55), (.03, h * .45), (.05, h * .4), (.055, h * .2)], m, 20)
    r = solid('rim', rim, 35); paint(r, 0, (1, 1, 1), mode='flat', gain=.09, rough=.35, metal=0, spec=.6); return [ty, r]
def gun(at, to):
    a, b = P(*at), P(*to); d = (b - a).normalized(); f = lambda q: (q.x, q.z, -q.y); dn = V((0, 0, -1)); 
    def bd(bm):
        rod(bm, f(a - d * .1), f(a + d * .07), .042, .045, 14); rod(bm, f(a + d * .07), f(a + d * .11), .045, .028, 14); rod(bm, f(a + d * .11), f(a + d * .2), .026, .032, 12); rod(bm, f(a - d * .1), f(a - d * .125), .042, .03, 14)
        rod(bm, f(a - d * .05 + dn * .03), f(a - d * .075 + dn * .16), .019, .02, 8)
        q = [a - d * .075 + dn * .16, a - d * .1 + dn * .26, a - d * .3 + dn * .3, a - d * .6 + dn * .3 + V((.1, 0, 0)), a - d * .9 + dn * .3 + V((-.05, 0, 0))]; q = [V((v.x, v.y, max(v.z, .012))) for v in q]; [rod(bm, f(u), f(v), .011, seg=6) for u, v in zip(q, q[1:])]
    o = solid('gun', bd, 40); paint(o, 0, (1, 1, 1), mode='flat', gain=.1, rough=.4, spec=.5, pattern=lambda x, y, z, v: [.32 * hi(within(y, at[1] - .06, at[1] + .06), 0) + .02, .33 * within(y, at[1] - .06, at[1] + .06) + .02, .34 * within(y, at[1] - .06, at[1] + .06) + .022]); return [o]
def jack(grip):
    """A long trolley jack: handle bar in the hands, two wheels on the ground, saddle in front."""
    y, z = grip
    def bd(b):
        rod(b, (-.2, y, z), (.2, y, z), .015, seg=8); rod(b, (-.1, y, z), (-.1, .16, z + .72), .017, seg=8); rod(b, (.1, y, z), (.1, .16, z + .72), .017, seg=8); rod(b, (-.1, .5, z + .43), (.1, .5, z + .43), .012, seg=6)
        rod(b, (-.1, .16, z + .72), (-.1, .13, z + 1.15), .02, seg=8); rod(b, (.1, .16, z + .72), (.1, .13, z + 1.15), .02, seg=8); block(b, (0, .15, z + 1.15), (.26, .04, .1), None, .006); rod(b, (-.16, .09, z + .78), (.16, .09, z + .78), .012, seg=8)
    o = solid('jack', bd); paint(o, 0, (1, 1, 1), mode='flat', gain=.5, rough=.35, pattern=lambda x, y, z, v: [N.m('ADD', .55, 0), N.m('ADD', .025, 0), N.m('ADD', .02, 0)])
    w = solid('jackwheels', lambda b: [rod(b, (s * .13, .09, z + .78), (s * .175, .09, z + .78), .09, seg=20) for s in (-1, 1)]); paint(w, 0, (1, 1, 1), mode='flat', gain=.025); return [o, w]
def board(a, b, R=.2):
    """Pit board on a stick, a round disc, two halves in the team's colour and white."""
    o = solid('boardpole', lambda bm: rod(bm, a, b, .014, seg=10)); paint(o, 0, (1, 1, 1), mode='flat', gain=.6, rough=.4); d = (P(*b) - P(*a)).normalized(); c = P(*b) + d * R * .9
    k = solid('board', lambda bm: lathe(bm, [(.0005, -.006), (R - .004, -.006), (R, 0), (R - .004, .006), (.0005, .006)], frame(c, V((0, -1, .0))), 36)); paint(k, ACC, (.65, .03, .03), mode='flat', rough=.45, pattern=lambda x, y, z, v: mix(.85, .12, hi(line((x - c.x) * (x - c.x) + (y - c.z) * (y - c.z), (R * .86) ** 2, .003), within(x, c.x - .035, c.x + .035)))); return [o, k]
def muffs(p):
    """Ear defenders on the head of a person at rest: moved by the head bone afterwards."""
    e = [v.co for v in p.body.data.vertices if v.index < 13380 and v.co.z > p.b('head').head.z + .01]; w = max(v.x for v in e); top = max(v.z for v in e); y0 = p.b('head').head.z + .055; z0 = -np.mean([v.y for v in e if abs(v.x) > w * .9]); c = V((0, 0, 0)); 
    def bd(b):
        for s in (-1, 1): rod(b, (s * (w - .008), y0, z0), (s * (w + .02), y0, z0), .036, .034, 16); rod(b, (s * (w + .02), y0, z0), (s * (w + .03), y0, z0), .034, .024, 16)
        q = [(math.sin(t) * (w + .018), y0 + math.cos(t) * (top - y0 + .022), z0) for t in np.linspace(-1.57, 1.57, 15)]; [rod(b, u, v, .008, seg=6) for u, v in zip(q, q[1:])]
    o = solid('muffs', bd); paint(o, 0, (1, 1, 1), mode='flat', gain=.3, rough=.45, pattern=lambda x, y, z, v: [N.m('ADD', .45, 0), N.m('ADD', .32, 0), N.m('ADD', .02, 0)]); return o
