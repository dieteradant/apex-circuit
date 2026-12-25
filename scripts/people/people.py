"""Everyone, one function each. Numbers are the person's space for a body of normal height (hips .93, shoulders 1.40 m); f.s() scales them to the person."""
from cast import *
WHO = {}
def who(fn): WHO[fn.__name__] = fn; return fn
def sc(f):
    k = f.k; return (lambda *t: tuple(q * k for q in t)), f.p.ankle
def stand(f, weight='.L', out=.05, other=(.16, .1), toe=(10, 26), yaw=0, bend=2, twist=0, roll=5, back=0):
    """Weight on one leg, hip pushed out over it, the other foot loose."""
    p = f.p; s, a = sc(f); k = 1 if weight == '.L' else -1; o = '.R' if weight == '.L' else '.L'
    p.move(x=out * k * f.k, y=-.013 * f.k, z=back, roll=-roll * k, yaw=yaw); p.spine(bend=bend, twist=twist, side=-roll * 1.25 * k); p.leg(weight, (.035 * f.k + .02, a, 0), toe=toe[0]); p.leg(o, (other[0] * f.k, a, other[1] * f.k), toe=toe[1])
def sit(f, h=.44, bend=8, feet=((.12, .40), (.14, .46)), knee=.17, twist=0, lean=0, toe=14):
    p = f.p; s, a = sc(f); p.move(y=h + .085 * f.k - p.head('upperleg01.L').z + .0, z=-.03, pitch=-10 + lean); p.spine(bend=bend + 8, twist=twist)
    for sd, ft in zip(('.L', '.R'), feet): p.leg(sd, (ft[0] * f.k, a, ft[1] * f.k), pole=(knee, 1, .5), toe=toe)
REL = (18, 12, 8)
BOOT = 'toigo_ankle_boots_male'
def shoes(f, n='shoes02', tint=(.8, .8, .8), socks=False, **k):
    o = f.p.add(n)
    if not socks and n.startswith('shoes'): bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > .112 * f.k], context='VERTS'); bm.to_mesh(o.data); bm.free()
    f.rigid(n, SHOE, tint, rough=.6, **k)
def hairy(f, n, **k): f.p.hair.hide_render = False; f.hard.append(f.p.hair); o = f.p.hair; remember(o, f.k); paint(o, HAIR, f.hairtint, picture(find(n)), alpha=True, rough=.55, gain=.8, **k)
def cap(f, tint, drop=0):
    o = f.p.add('toigo_maga_hat'); fine(o, 0); remember(o, f.k); paint(o, ACC, tint, mode='flat', gain=.75, rough=.8, bump=lambda x, y, z: hi(line(x, 0, .002), line(z + ab(x) * .2, .03, .002)) * -.0008); f.hard.append(o); under(f, o)
def under(f, over, gap=.004):
    """Hair keeps inside whatever covers it."""
    from mathutils.bvhtree import BVHTree
    if not f.p.hair: return
    bm = bmesh.new(); bm.from_mesh(over.data); t = BVHTree.FromBMesh(bm); bm.free(); c = f.p.b('head').head.copy(); c.z += .06 * f.k; low = min(v.co.z for v in over.data.vertices)
    for v in f.p.hair.data.vertices:
        d = v.co - c; h = t.ray_cast(c, d.normalized(), .4)
        if h[0] and d.length > (h[0] - c).length - gap: v.co = c + d.normalized() * ((h[0] - c).length - gap)
def shades(f, n='spamrakuen_sagerfrogs_glasses_01'): f.rigid(n, 0, (1, 1, 1), mode='flat', gain=.012, rough=.15, spec=.6)
def specs(f): f.rigid('spamrakuen_tbm_glasses_frames_01', 0, (1, 1, 1), mode='flat', gain=.02, rough=.3)

@who
def film(f=None):
    """Man of 45 in cap and T-shirt, films with both hands."""
    f = Figure('film', dict(gender=1, age=.62, muscle=.5, weight=.62, height=.55), 'middleage_caucasian_male', 'short02', hairtint=(.09, .06, .04)); p = f.p
    f.wear('male_casualsuit04', 'bottom', 'jeans', BOT, (.13, .2, .33)); f.wear('male_casualsuit04', 'top', 'tee', TOP, (.32, .06, .05), mode='flat', gain=.74, pattern=band(1.2, 1.27, 1.5)); shoes(f); hairy(f, 'short02'); cap(f, (.05, .07, .12)); s, a = sc(f)
    stand(f, bend=-2, twist=4); p.look(yaw=6, down=-2)
    for sd in ('.L', '.R'): p.arm(sd, s(.075, 1.505, .33), (.45, -1, .1), (-.42, .85, .32), (-.8, -.1, -.55), lift=6); p.curl(sd, 30, thumb=(28, 10, 8))
    f.pose(); h = (p.b('finger3-1.L').head + p.b('finger3-1.R').head) / 2; f.thing(phone((h.x, h.z + .045, -h.y + .012), Q((0, 1, 0), math.pi / 2)), 'wrist.R'); return f
@who
def wave():
    """Young woman with a pony tail waves to a driver."""
    f = Figure('wave', dict(gender=0, age=.5, muscle=.45, weight=.45, height=.5, cupsize=.45), 'young_caucasian_female', 'ponytail01', 'eyebrow003', hairtint=(.16, .09, .045)); p = f.p; s, a = sc(f)
    f.wear('female_casualsuit01', 'bottom', 'jeans', BOT, (.05, .07, .12)); f.wear('female_casualsuit01', 'top', 'tee', TOP, (.75, .72, .66), mode='flat', gain=.74, pattern=stripes(.042, .16), longer=.085); shoes(f, 'shoes04', (.7, .68, .64)); hairy(f, 'ponytail01'); shades(f)
    stand(f, '.R', twist=-6, other=(.17, .06)); p.look(yaw=-14, down=-4, tilt=5); p.arm('.L', s(.235, .985, .06), (1, 0, -.9), (-.55, -.45, .6), (-.7, .2, -.6)); p.curl('.L', 22, thumb=REL)
    up = lambda x, fx: (p.arm('.R', s(x, 1.70 - abs(x - .3) * .25, .1), (1, .15, -.1), (fx, 1, .05), (.05, 0, 1), lift=16), p.curl('.R', 7, spread=6, thumb=(4, 4, 0)))
    b0 = p.grab(); up(.30, .1); f.pose(); f.key('0'); p.put(b0); up(.42, .5); f.key('1'); p.put(b0); up(.17, -.35); f.key('2'); return f
@who
def fold():
    """Heavy man of 60 in a field jacket, arms folded."""
    f = Figure('fold', dict(gender=1, age=.78, muscle=.5, weight=.86, height=.5), 'middleage_caucasian_male', 'short04', 'eyebrow007', hairtint=(.30, .29, .27)); p = f.p; s, a = sc(f)
    f.wear('toigo_wool_pants', 'all', 'jeans', BOT, (.24, .2, .14), mode='flat', gain=.75, lv=1, pin=lambda x, y, z: (y - .98 * f.k) / .03); f.wear('male_casualsuit05', 'top', 'coat', TOP, (.36, .27, .16), gamma=.75, gain=.72); shoes(f, 'shoes01', (.35, .22, .12)); hairy(f, 'short04')
    stand(f, out=.03, bend=-4, roll=3, other=(.17, .04), toe=(16, 24)); p.look(yaw=22, down=4)
    p.arm('.L', s(-.085, 1.20, .285), (.8, -1, .1), (-1, .12, -.15), (0, -.1, -1)); p.curl('.L', 14, thumb=REL); p.arm('.R', s(-.10, 1.135, .315), (.8, -1, .1), (-1, .3, -.25), (0, -.2, -1)); p.curl('.R', 12, thumb=REL); f.pose(); return f
@who
def clap():
    """Woman of 40 in shorts claps."""
    f = Figure('clap', dict(gender=0, age=.6, muscle=.5, weight=.6, height=.48), 'middleage_caucasian_female', 'toigo_inverted_bob', 'eyebrow003', hairtint=(.13, .06, .03)); p = f.p; s, a = sc(f)
    f.wear('female_casualsuit02', 'bottom', 'jeans', BOT, (.36, .36, .33)); f.wear('female_casualsuit02', 'top', 'tee', TOP, (.05, .22, .24), mode='flat', gain=.74, longer=.07); shoes(f, 'shoes02', (.8, .78, .75), socks=True); hairy(f, 'toigo_inverted_bob')
    stand(f, twist=8); p.look(yaw=16, down=0, tilt=-4); b0 = p.grab()
    def hands(x):
        p.arm('.L', s(x + .012, 1.215, .27), (.8, -1, -.1), (-.18 - x, .55, .8), (-1, .1, -.05)); p.arm('.R', s(x + .012, 1.185, .275), (.8, -1, -.1), (-.18 - x, .85, .5), (-1, 0, 0)); [p.curl(sd, 8, thumb=(6, 4, 2)) for sd in ('.L', '.R')]
    hands(.07); f.pose(); p.put(b0); hands(.02); f.key('1'); p.put(b0); hands(.12); f.key('2'); return f
@who
def lean():
    """Man of 30 in a shirt leans on the rail with both forearms (rail 1.02 m high, .36 m in front)."""
    f = Figure('lean', dict(gender=1, age=.52, muscle=.6, weight=.45, height=.58, race=(0, 0, 1)), 'young_african_male', 'short01', 'eyebrow002', hairtint=(.012, .01, .009)); p = f.p; s, a = sc(f)
    f.wear('male_casualsuit03', 'bottom', 'jeans', BOT, (.03, .035, .045)); f.suit('tee', ACC, (.05, .055, .065), lambda x, y, z: .004, y0=.88, y1=1.445, lv=1, pin=lambda x, y, z: 1, gain=.8, name='vest', arm=.185); f.wear('male_casualsuit03', 'top', 'shirt', TOP, (.42, .52, .62), gamma=.35, gain=.78); shoes(f, 'shoes04', (.6, .58, .52)); hairy(f, 'short01')
    p.move(x=.03, y=-.035 * f.k, z=-.14, pitch=16, roll=-4); p.spine(bend=26, twist=-6, side=-4); p.leg('.L', (.07, a, -.16), toe=8); p.leg('.R', (.10, a, -.34), toe=20, pitch=0); p.look(yaw=-18, down=-26)
    p.arm('.L', (.005, 1.075, .43), (1, -.45, -.6), (-.9, -.05, .4), (0, -1, 0)); p.arm('.R', (.035, 1.085, .37), (1, -.45, -.6), (-.9, -.25, .35), (0, -1, -.2)); p.curl('.L', 24, thumb=REL); p.curl('.R', 26, thumb=REL); f.pose(); return f
@who
def boy():
    """Boy of eleven with both arms in the air."""
    f = Figure('boy', dict(gender=.85, age=.215, muscle=.45, weight=.5, height=.5), 'young_caucasian_male', 'short02', 'eyebrow002', hairtint=(.23, .14, .07)); p = f.p; s, a = sc(f)
    f.wear('male_casualsuit04', 'bottom', 'jeans', BOT, (.2, .23, .2), mode='flat', gain=.7); f.wear('male_casualsuit04', 'top', 'tee', TOP, (.70, .36, .03), mode='flat', gain=.74, pattern=number()); shoes(f, 'shoes06', (.8, .8, .8)); hairy(f, 'short02')
    b1 = p.grab(); stand(f, bend=-6, roll=2, out=.02, other=(.15, .03)); p.look(yaw=10, down=-6); p.turn('jaw', Q((1, 0, 0), math.radians(12))); b0 = p.grab()
    def up(h, x, z): p.arm('.L', s(x, h, z), (1, 0, .25), (.12, 1, 0), (0, 0, 1), lift=20); p.arm('.R', s(x + .04, h - .05, z + .03), (1, 0, .25), (.1, 1, .1), (0, 0, 1), lift=20); [p.grasp(sd, .006, thumb=(.012, .9, .3), k=f.k) for sd in ('.L', '.R')]
    up(1.80, .24, .08); f.pose(); p.put(b0); up(1.58, .33, .12); f.key('1'); return f
@who
def fist():
    """Young man punches the air."""
    f = Figure('fist', dict(gender=1, age=.5, muscle=.62, weight=.48, height=.55, race=(1, 0, 0)), 'young_asian_male', 'short04', 'eyebrow002', hairtint=(.012, .01, .01)); p = f.p; s, a = sc(f)
    f.wear('male_casualsuit06', 'bottom', 'jeans', BOT, (.3, .27, .2), gamma=.6); f.wear('male_casualsuit06', 'top', 'tee', TOP, (.8, .79, .76), mode='flat', gain=.74, pattern=raglan(.1)); shoes(f, 'shoes06', (.7, .7, .7)); hairy(f, 'short04')
    stand(f, '.R', bend=-5, twist=14, other=(.2, .12)); p.look(yaw=-8, down=-5); p.turn('jaw', Q((1, 0, 0), math.radians(14))); b0 = p.grab()
    def up(h, x, z): p.arm('.R', s(x, h, z), (1, -.2, .2), (-.05, 1, .05), (-.2, 0, 1), lift=18); p.grasp('.R', .006, thumb=(.012, .9, .3)); p.arm('.L', s(.2, 1.14, .24), (.6, -1, -.7), (-.2, .75, .7), (-.7, 0, -.7)); p.grasp('.L', .006, thumb=(.012, .9, .3))
    up(1.76, .22, .13); f.pose(); p.put(b0); up(1.50, .27, .24); f.key('1'); return f
@who
def hipp():
    """Woman of 65, hand on her hip, cup in the other."""
    f = Figure('hipp', dict(gender=0, age=.83, muscle=.4, weight=.66, height=.42), 'old_caucasian_female', 'bob02', 'eyebrow003', hairtint=(.52, .5, .47)); p = f.p; s, a = sc(f)
    f.wear('female_casualsuit01', 'bottom', 'jeans', BOT, (.42, .38, .3), mode='flat', gain=.75); f.suit('coat', TOP, (.34, .13, .2), lambda x, y, z: .013 + .012 * (y < 1.12) + .006 * (x > .3), y0=.90, y1=1.475, pin=lambda x, y, z: max(1 if y > 1.415 else 0, .4 if x > .62 else 0), gain=.78, rough=.95, pattern=lambda x, y, z, v: v * (.9 + N.m('SINE', (x + z) * 520) * .1) * mix(1, .85, line(y, .955, .004)), bump=lambda x, y, z: N.m('SINE', (x + z) * 520) * .0012 + line(y, .955, .006) * -.001, name='knit'); shoes(f, 'shoes01', (.3, .28, .26)); hairy(f, 'bob02'); specs(f)
    stand(f, twist=-5); p.look(yaw=-20, down=2, tilt=-3); p.arm('.L', s(.225, 1.0, .07), (1, 0, -.8), (-.45, -.35, .8), (-.75, -.1, -.65)); p.curl('.L', 24, thumb=REL)
    p.arm('.R', s(.10, 1.19, .28), (.7, -1, -.3), (-.75, .12, .75), (-.65, .0, -.6)); g, a2 = p.grasp('.R', .037, thumb=(.012, .3, -1), k=f.k); f.pose(); f.thing(cup((g.x, g.z + .012, -g.y)), 'wrist.R'); return f
@who
def sknee():
    """Man of 50 on the stand, elbows on his knees, hands clasped."""
    f = Figure('sknee', dict(gender=1, age=.68, muscle=.52, weight=.6, height=.52), 'middleage_caucasian_male', 'short01', 'eyebrow007', skintint=(.92, .88, .86), hairtint=(.10, .09, .085)); p = f.p; s, a = sc(f)
    f.wear('male_casualsuit02', 'bottom', 'jeans', BOT, (.12, .19, .3)); f.wear('male_casualsuit02', 'top', 'shirt', TOP, (.13, .15, .2), mode='flat', gain=.74, pattern=band(1.22, 1.33, 2.0), pin=lambda x, y, z: max((abs(x) - .12) / .05, (y - 1.36) / .04)); shoes(f, 'shoes01', (.28, .17, .1)); hairy(f, 'short01')
    sit(f, bend=26, lean=10, feet=((.15, .40), (.17, .46)), knee=.26); p.look(yaw=12, down=-26); p.arm('.L', s(.035, .70, .54), (1, -1.2, -.6), (-.75, -.15, .75), (-.5, -.3, -.7)); p.arm('.R', s(.035, .685, .565), (1, -1.2, -.6), (-.75, -.05, .75), (-.5, -.3, -.7)); p.curl('.L', 34, thumb=REL); p.curl('.R', 38, thumb=REL); f.pose(); return f
@who
def slap():
    """Young woman on the stand with her phone in her lap, looks up at the track."""
    f = Figure('slap', dict(gender=0, age=.48, muscle=.42, weight=.5, height=.5, race=(0, .1, .9)), 'young_african_female', 'braid01', 'eyebrow003', hairtint=(.02, .013, .01)); p = f.p; s, a = sc(f)
    f.wear('female_casualsuit01', 'bottom', 'jeans', BOT, (.18, .27, .4), pin=lambda x, y, z: 1); f.wear('female_casualsuit01', 'top', 'tee', TOP, (.72, .3, .2), mode='flat', gain=.74, longer=.08); shoes(f, 'shoes02', (.85, .83, .8)); hairy(f, 'braid01'); shades(f, 'spamrakuen_sagerfrogs_glasses_03')
    sit(f, bend=-2, feet=((.06, .36), (.09, .50)), knee=.03, twist=6); p.look(yaw=18, down=0, tilt=4); p.arm('.L', s(.07, .69, .30), (1, -.3, -.9), (-.7, .1, .8), (0, .8, -.5)); p.arm('.R', s(.03, .685, .33), (1, -.3, -.9), (-.45, .15, .9), (-.45, .8, -.3)); p.curl('.L', 26, thumb=REL); p.curl('.R', 30, thumb=(14, 12, 8)); f.pose()
    h = p.b('finger3-1.R').head; f.thing(phone((h.x + .012, h.z + .035, -h.y + .035), Q((1, 0, 0), math.radians(-62)) @ Q((0, 0, 1), math.radians(8))), 'wrist.R'); return f
@who
def sclap():
    """Man of 35 claps sitting."""
    f = Figure('sclap', dict(gender=1, age=.56, muscle=.55, weight=.52, height=.55, race=(.3, .7, 0)), 'young_caucasian_male2', 'short03', 'eyebrow002', skintint=(.86, .8, .74), hairtint=(.035, .022, .015)); p = f.p; s, a = sc(f)
    f.wear('male_casualsuit04', 'bottom', 'jeans', BOT, (.05, .06, .08)); f.wear('male_casualsuit04', 'top', 'tee', TOP, (.16, .3, .22), mode='flat', gain=.74); shoes(f, 'shoes04', (.75, .72, .66)); hairy(f, 'short03')
    sit(f, bend=6, feet=((.14, .37), (.16, .47)), knee=.2); p.look(yaw=-14, down=-2); b0 = p.grab()
    def hands(x): p.arm('.L', s(x + .012, .955, .33), (.9, -1, -.2), (-.18 - x, .5, .85), (-1, .1, -.05)); p.arm('.R', s(x + .012, .925, .335), (.9, -1, -.2), (-.18 - x, .8, .55), (-1, 0, 0)); [p.curl(sd, 8, thumb=(6, 4, 2)) for sd in ('.L', '.R')]
    hands(.08); f.pose(); p.put(b0); hands(.022); f.key('1'); p.put(b0); hands(.14); f.key('2'); return f
@who
def sshade():
    """Old man on the stand shades his eyes with one hand."""
    f = Figure('sshade', dict(gender=1, age=.88, muscle=.42, weight=.58, height=.45), 'old_caucasian_male', None, 'eyebrow007', hairtint=(.5, .49, .47)); p = f.p; s, a = sc(f)
    f.wear('toigo_wool_pants', 'all', 'jeans', BOT, (.3, .27, .21), mode='flat', gain=.75, lv=1, pin=lambda x, y, z: (y - .98 * f.k) / .03); f.suit('tee', ACC, (.62, .6, .56), lambda x, y, z: .004, y0=.88, y1=1.445, lv=1, pin=lambda x, y, z: 1, gain=.8, name='vest', arm=.185); f.wear('male_casualsuit03', 'top', 'shirt', TOP, (.62, .6, .5), gamma=.45, gain=.78); shoes(f, 'shoes01', (.25, .16, .1)); f.rigid('fedora01', ACC, (.55, .5, .38), mode='flat', gain=.8, pattern=lambda x, y, z, v: v)
    sit(f, bend=10, feet=((.13, .40), (.15, .43)), knee=.2, twist=-8); p.look(yaw=-16, down=-4); p.arm('.R', s(.175, 1.235, .19), (1, -.35, -.2), (-.86, .22, .30), (.1, -.93, -.3), lift=12); p.curl('.R', 9, thumb=(6, 4, 2)); p.arm('.L', s(.17, .665, .36), (1, .1, -.8), (-.1, -.12, 1), (-.1, -1, -.1)); p.curl('.L', 16, thumb=REL); f.pose(); return f
RAINBUMP = lambda x, y, z: hi(line(ab(x), .16, .003) * ramp(z, 0, .01), line(y, 1.28, .003)) * -.001 + zipline(x, y, z, .7, 1.5) * .0015
def raincoat(f, tint, hood=True, hem=.80, **k):
    off = lambda x, y, z: .030 if x > .2 and x + y > 1.45 else .012 if y > 1.42 else .030 if y > 1.0 else .040
    o = f.suit('rain', TOP, tint, off, y0=hem, y1=1.50, name='coat', pin=lambda x, y, z: 1 if y > 1.455 else 0, gain=.74, rough=.42, spec=.5, bump=RAINBUMP, flare=lambda x, y, z: (x * (1 + max(0, 1.1 - y) * .35) if abs(x) < .3 else x, y, z * (1 + max(0, 1.1 - y) * .3)), pattern=lambda x, y, z, v: v * mix(1, .35, zipline(x, y, z, .7, 1.5)), **k)
    if hood: f.rigid('donitz_monk_robe_hood', TOP, tint, mode='flat', gain=.74, lv=1, spec=.5)
@who
def rumb():
    """Man in a rain jacket under his umbrella."""
    f = Figure('rumb', dict(gender=1, age=.6, muscle=.5, weight=.55, height=.54), 'middleage_caucasian_male', 'short02', 'eyebrow001', hairtint=(.05, .035, .025)); p = f.p; s, a = sc(f)
    f.wear('male_casualsuit04', 'bottom', 'jeans', BOT, (.05, .065, .1)); raincoat(f, (.04, .16, .12), hood=False); f.show = {'head', 'hand'}; shoes(f, 'shoes03', (.5, .45, .4)); hairy(f, 'short02')
    stand(f, twist=5); p.look(yaw=12, down=2); p.arm('.R', s(.13, 1.17, .24), (.8, -1, -.2), (-.35, .15, .9), (-.9, .1, -.3)); g, a2 = p.grasp('.R', .013); p.arm('.L', s(.225, .955, .10), (1, 0, -.7), (-.35, -.8, .35), (-1, .1, -.1)); p.curl('.L', 14, thumb=REL); f.pose()
    d = (a2 * .55 + P(.12, .97, -.15) * .45).normalized(); q = lambda v: (v.x, v.z, -v.y); f.thing(umbrella(q(g), q(g + d * .84)), 'wrist.R'); return f
@who
def shood():
    """Woman on the stand in a hooded rain coat."""
    f = Figure('shood', dict(gender=0, age=.55, muscle=.45, weight=.52, height=.5), 'young_caucasian_female2', None, 'eyebrow003'); p = f.p; s, a = sc(f)
    f.wear('female_casualsuit01', 'bottom', 'jeans', BOT, (.07, .09, .13), pin=lambda x, y, z: 1); raincoat(f, (.62, .42, .03), hem=.76); f.show = {'head', 'hand'}; shoes(f, 'shoes03', (.4, .38, .35))
    sit(f, bend=12, feet=((.10, .37), (.11, .41)), knee=.1); p.look(yaw=8, down=0); p.arm('.L', s(.02, .69, .30), (1, -.2, -.7), (-.8, -.1, .6), (0, -1, -.1)); p.arm('.R', s(.0, .72, .33), (1, -.2, -.7), (-.85, -.1, .5), (0, -1, -.1)); p.curl('.L', 22, thumb=REL); p.curl('.R', 24, thumb=REL); f.pose(); return f

ORANGE = (.86, .17, .012)
def hivis(x, y, z, v):
    b = hi(hi(within(y, 1.10, 1.15), within(ab(x), .10, .145) * ramp(y, 1.10, 1.11) * within(y, 0, 1.47)), hi(within(y, .30, .35), within(y, .42, .47)) * within(ab(x), 0, .4)); b = hi(b, within(ab(x) - (y - 1.2) * 0, .385, .425) * ramp(y, 1.0, 1.01)); d = 1 - seams(x, y, z) * .45
    return [mix(d * o, .62, b) for o in ORANGE]
def workwear(f, tint, pattern, ident=TOP, **k): return f.suit('suit', ident, tint, overall_off(), y0=.07, y1=1.50, pin=overall_pin, gain=.74, rough=.85, pattern=pattern, bump=overall_bump, name='overall', **k)
def gloved(f, tint=(.03, .03, .032), ident=0): f.gloves = (tint, ident); f.show = {'head', 'hand'}
@who
def mflag():
    """Marshal with the yellow flag."""
    f = Figure('mflag', dict(gender=1, age=.6, muscle=.55, weight=.58, height=.52), 'middleage_caucasian_male', 'short02', 'eyebrow001', skintint=(.95, .9, .88), hairtint=(.06, .04, .03)); p = f.p; s, a = sc(f)
    workwear(f, (1, 1, 1), hivis, ident=0); gloved(f, (.5, .48, .42)); shoes(f, BOOT, (.35, .3, .26)); hairy(f, 'short02'); cap(f, (.75, .74, .7)); f.onhead(muffs(p))
    stand(f, '.R', twist=10, other=(.18, .12)); p.look(yaw=24, down=4); p.arm('.R', s(.27, 1.16, .30), (.7, -1, -.4), (-.3, .1, .95), (-.95, .1, -.2)); g, a2 = p.grasp('.R', .0095); p.arm('.L', s(.27, .93, .07), (.6, 0, -1), (.02, -1, .16), (-1, 0, .15)); p.curl('.L', 24, thumb=REL); f.pose()
    d = (a2 * .7 + P(-.25, .85, .35) * .3).normalized(); q = lambda v: (v.x, v.z, -v.y); f.thing(flag(q(g), q(g + d * .86), wind=(-1, -.2, -.25)), 'wrist.R'); return f
@who
def mwait():
    """Marshal waits, furled red flag across his body, both hands on the stick."""
    f = Figure('mwait', dict(gender=0, age=.56, muscle=.55, weight=.55, height=.55, race=(.2, .8, 0)), 'middleage_asian_female', 'ponytail01', 'eyebrow003', hairtint=(.03, .02, .015)); p = f.p; s, a = sc(f)
    workwear(f, (1, 1, 1), hivis, ident=0); gloved(f, (.5, .48, .42)); shoes(f, BOOT, (.35, .3, .26)); hairy(f, 'ponytail01'); f.onhead(muffs(p))
    stand(f, twist=-6, other=(.17, .1)); p.look(yaw=-26, down=3); p.arm('.L', s(.13, .985, .22), (1, -.3, -.7), (-.4, -.65, .65), (-.6, -.2, -.75)); p.arm('.R', s(.13, .94, .22), (1, -.3, -.7), (-.4, -.65, .65), (-.6, -.2, -.75)); g = [p.grasp(sd, .0095, k=f.k)[0] for sd in ('.R', '.L')]; f.pose()
    q = lambda v: (v.x, v.z, -v.y); d = (g[1] - g[0]).normalized(); f.thing(furled(q(g[0] - d * .1), q(g[0] + d * .78)), 'wrist.R'); return f

TEAM = (.42, .02, .025)
def crewdark(x, y, z, v):
    """Dark overall with a light yoke and side panels; the light areas stay light with any tint up to 8 to 1."""
    w = hi(ramp(y - ab(x) * .28, 1.27, 1.273) * within(ab(x), 0, .36, .002), within(ab(x) - (.9 - y) * .1, .205, .245) * within(y, .14, .95)); d = 1 - seams(x, y, z) * .5; return v * d * mix(.32, 1, w)
def visor(f, extra=None):
    e = f.p.rest['eye.L'].translation; ey = e.z / f.k; ez = -e.y / f.k
    def g(x, y, z, v):
        gl = ramp(z, ez - .075, ez - .073) * within(y - ab(x) * .06, ey - .036, ey + .044, .001); rim = ramp(z, ez - .082, ez - .080) * within(y - ab(x) * .06, ey - .043, ey + .051, .001); chin = ramp(z, ez + .0, ez + .002) * within(ab(x), .012, .034, .001) * within(y, ey - .098, ey - .088, .001); b = extra(x, y - ey, z - ez, v) if extra else v
        return b * (1 - hi(rim, chin)) + .018 * hi(rim, chin) + 0 * gl
    return g
def helmet(f, tint, pattern=None):
    pattern = visor(f, pattern)
    o = f.rigid('culturalibre_motorcycle_helmet', ACC, tint, mode='flat', gain=.8, rough=.22, spec=.5, pattern=pattern); f.helmet = o; return o
def pit(name, look, skin):
    f = Figure(name, look, skin, None, 'eyebrow001'); workwear(f, (.62, .05, .045), crewdark); gloved(f); shoes(f, BOOT, (.2, .2, .2)); helmet(f, (.7, .69, .66), lambda x, y, z, v: v * mix(1, .12, within(ab(x), .022, .034, .001) * ramp(y, .06, .062))); return f
@who
def pgun():
    """Kneels at the wheel with the gun (hub .34 m high, .80 m in front)."""
    f = pit('pgun', dict(gender=1, age=.52, muscle=.62, weight=.5, height=.52), 'young_caucasian_male'); p = f.p; s, a = sc(f)
    p.move(y=-.47 * f.k, z=-.05, pitch=8, roll=3); p.spine(bend=24, twist=-6); p.leg('.L', (.14, a, .33), pole=(.35, 1, .8), toe=8); 
    p.leg('.R', (.13, .115, -.36), pole=(.12, -1, .8), toe=5, pitch=62); p.look(yaw=0, down=8); p.arm('.R', (.02, .47, .47), (1, -.3, -.9), (-.25, -.25, .95), (-.95, .1, -.2)); p.arm('.L', (-.02, .375, .62), (1, -.5, -.3), (-.55, .25, .8), (-.3, .95, 0)); g, a2 = p.grasp('.R', .02); p.curl('.L', 34, thumb=(18, 12, 10)); f.pose(); q = lambda v: (v.x, v.z, -v.y); d = P(0, -.22, 1).normalized(); at = g + a2 * .115 + d * .06; f.thing(gun(q(at), q(at + d * .3)), 'wrist.R'); return f
@who
def pwheel():
    """Carries a wheel to the car."""
    f = pit('pwheel', dict(gender=1, age=.5, muscle=.68, weight=.55, height=.58), 'young_african_male'); p = f.p; s, a = sc(f)
    p.move(y=-.10 * f.k, z=-.10, pitch=6); p.spine(bend=12); p.leg('.L', (.17, a, .12), pole=(.25, 0, 1), toe=14); p.leg('.R', (.16, a, -.20), pole=(.25, 0, 1), toe=20, pitch=0); p.look(yaw=6, down=6); c = (0, .80, .46)
    for sd in ('.L', '.R'): p.arm(sd, (.345, .70, .33), (1, -.1, -.8), (-.12, -.35, .95), (-.9, .5, .1)); p.curl(sd, (14, 15, 16, 18), thumb=(8, 8, 6))
    f.pose(); f.thing(wheel(c, (.12, .05, 1)), None); return f
@who
def pjack():
    """Leans on the jack."""
    f = pit('pjack', dict(gender=1, age=.58, muscle=.6, weight=.66, height=.54), 'middleage_caucasian_male'); p = f.p; s, a = sc(f)
    p.move(y=-.09 * f.k, z=-.12, pitch=14); p.spine(bend=22); p.leg('.L', (.12, a, .16), pole=(.2, 0, 1), toe=10); p.leg('.R', (.13, a, -.42), pole=(.15, 0, 1), toe=18, pitch=22); p.look(yaw=-5, down=-18)
    for sd in ('.L', '.R'): p.arm(sd, (.145, .935, .40), (1, .1, -.8), (-.1, -.35, .95), (0, -.95, -.3)); g = p.grasp(sd, .015)[0]
    f.pose(); f.thing(jack((g.z, -g.y)), None); return f
@who
def pboard():
    """Stands with the board on its stick."""
    f = pit('pboard', dict(gender=0, age=.54, muscle=.55, weight=.5, height=.55), 'young_caucasian_female'); p = f.p; s, a = sc(f)
    stand(f, '.R', twist=6, other=(.18, .10)); p.look(yaw=16, down=2); p.arm('.R', s(.02, 1.0, .27), (1, -.5, -.6), (-.6, -.1, .8), (-.6, .1, -.8)); p.arm('.L', s(-.0, 1.24, .27), (1, -.8, -.4), (-.6, .15, .8), (-.6, 0, -.8)); g = [p.grasp(sd, .014, k=f.k)[0] for sd in ('.R', '.L')]; f.pose()
    d = (g[1] - g[0]).normalized(); q = lambda v: (v.x, v.z, -v.y); f.thing(board(q(g[0] - d * .35), q(g[1] + d * .55)), 'wrist.R'); return f
