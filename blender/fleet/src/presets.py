"""Starting values. BASE[type] holds a complete car of that type; a car file only says what differs. The four sets below write the longer blocks (lamps, tail
lamps, grilles, wheels) from a few numbers, so that a car file stays short. Points are (w, h) from the front or behind, (l, h) from the side, (l, w) from above."""
import copy
SHAPE = ('wheelbase r arch floor floork axis ends plan line above crown below hollow edge deck deckc crest crestw inner outer valley topk crestk side tumble sidec rail roofc roof roofs nose noses nosebow cornerk '
         'tail tail_s tailbow tailcorner join shelf screen screens wrap screenk back backs backbow backk belt cabin creases topcreases endcreases haunch liph lipw lipk recess').split()
def merge(a, b):
    """b over a; blocks are merged entry by entry, lists and numbers replaced. A block with new=True replaces the whole one."""
    o = copy.deepcopy(a)
    for k, v in b.items(): o[k] = merge(o[k], v) if isinstance(v, dict) and isinstance(o.get(k), dict) and not v.get('new') else copy.deepcopy(v)
    return o
def _mix(a, b, t): return tuple(p+(q-p)*t for p, q in zip(a, b))
def _on(line, t):
    """point at share t of the length of a drawn line"""
    s = [0]
    for p, q in zip(line, line[1:]): s.append(s[-1]+((q[0]-p[0])**2+(q[1]-p[1])**2)**.5)
    x = t*s[-1]; k = max(i for i in range(len(line)-1) if s[i] <= x+1e-9); return _mix(line[k][:2], line[k+1][:2], (x-s[k])/max(s[k+1]-s[k], 1e-9))

class lampset:
    """front lamps: each returns a list of lamps. A lamp is an opening in the skin (outline), what covers it, and what stands in it (units)"""
    @staticmethod
    def slim(lower, upper, units=2, r=.024, guide='lower', gap=.0085, round=.010, span=(.18, .74), brow=False, depth=.075, back=.034, **k):
        """modern lamp between two drawn lines (both from the inner end outwards): projectors, light guide along the lower or upper line"""
        out = [(*p[:2], round) for p in lower]+[(*p[:2], round) for p in upper[::-1]]; g, o = (lower, upper) if guide == 'lower' else (upper, lower); L = [_mix(_on(g, t), _on(o, t), gap/max(((_on(g, t)[0]-_on(o, t)[0])**2+(_on(g, t)[1]-_on(o, t)[1])**2)**.5, 1e-3)) for t in [.03+.94*i/8 for i in range(9)]]
        u = [dict(kind='guide', path=L)]
        if brow: u.append(dict(kind='guide', path=[_mix(_on(o, t), _on(g, t), .14) for t in [.10+.80*i/6 for i in range(7)]], mat='chrome', r=.0022))
        for i in range(units): t = span[0]+(span[1]-span[0])*(i/max(units-1, 1)); u.append(dict(kind='projector', at=_mix(_on(lower, t), _on(upper, t), .55), r=min(r, .40*abs(_on(upper, t)[1]-_on(lower, t)[1])), back=back))
        return [dict(outline=out, cover='clear', depth=depth, floor='gloss', units=u, **k)]
    @staticmethod
    def round(w, h, r, ring='chrome', ribbed=True, width=.012, proud=.010, **k):
        """one round sealed-beam lamp with its ring; twin lamps: two calls added together"""
        return [dict(outline=('circle', w, h, r), cover='ribbed' if ribbed else 'clear', dome=proud, ring=ring, ringw=width, depth=.085, floor='trim', units=[dict(kind='bowl', at=(w, h), r=r*.93)], **k)]
    @staticmethod
    def square(w0, w1, h0, h1, amber=None, ring='gloss', lean=0., round=.012, **k):
        """rectangular lamp with ribbed glass; amber: width of the turn signal at the outer end"""
        x = w1-(amber or 0); o = [(w0, h0, round), (w1, h0+lean, round), (w1, h1+lean, round), (w0, h1, round)]; u = [dict(kind='bowl', at=((w0+x)/2, (h0+h1)/2), r=((x-w0)/2*.95, (h1-h0)/2*.93), square=True)]
        if amber: u.append(dict(kind='block', mat='amber', box=(x+.004, w1+.002, h0, h1+lean)))
        return [dict(outline=o, cover='ribbed', ring=ring, ringw=.006, depth=.080, floor='gloss', units=u, **k)]
    wrap = square
    @staticmethod
    def bar(h, t, w1, w0=0., drop=.02, units=2, **k):
        """a band of light across the whole front with small projectors under its ends"""
        return lampset.slim([(w0, h), (w1*.7, h-.002), (w1, h+.004)], [(w0, h+t), (w1*.7, h+t), (w1, h+t+.012)], 0, guide='upper', **k)+lampset.slim([(w1-.20, h-drop-.045), (w1-.03, h-drop-.038)], [(w1-.21, h-drop), (w1-.02, h-drop)], units, r=.018, span=(.25, .75), **k)
    @staticmethod
    def tri(w0, w1, h0, h1, lean=.03, **k):
        """three upright blades side by side"""
        d = (w1-w0)/3; return [dict(outline=[(w0+d*i, h0+lean*i*.4, .006), (w0+d*i+d*.72, h0+lean*(i+.7)*.4, .006), (w0+d*i+d*.72+lean, h1+lean*(i+.7)*.4, .006), (w0+d*i+lean, h1+lean*i*.4, .006)], cover='clear', depth=.06, floor='gloss', units=[dict(kind='projector', at=(w0+d*i+d*.36+lean*.35, h0+(h1-h0)*.34+lean*i*.4), r=d*.26, back=.03), dict(kind='guide', path=[(w0+d*i+d*.12+lean*.6, h0+(h1-h0)*.60+lean*i*.4), (w0+d*i+d*.12+lean*.95, h1-.012+lean*i*.4)], r=.005)], **k) for i in range(3)]
    @staticmethod
    def popup(l0, l1, w0, w1, h, low=None, **k):
        """lids flush in the bonnet, small combined lamps in the bumper"""
        return [dict(lid=[(l0, w0, .012), (l0, w1, .02), (l1, w1, .02), (l1, w0, .012)], units=[])]+(lampset.square(*low, amber=.07) if low else [])

class tailset:
    """tail lamps, seen from behind. cover red, smoke or clear; sections are coloured plastic lenses in the skin itself"""
    @staticmethod
    def slim(lower, upper, guide=None, gap=.010, round=.010, cells=0, signal=True, hook=True, depth=.05, cover='red', **k):
        """modern lamp: light guide that runs round the outline, a row of cells, amber turn signal"""
        o = [(*p[:2], round) for p in lower]+[(*p[:2], round) for p in upper[::-1]]; a = [_mix(_on(upper, t), _on(lower, t), .22) for t in [.03+.93*i/8 for i in range(9)]]; b = [_mix(_on(lower, t), _on(upper, t), .22) for t in [.96-.70*i/6 for i in range(7)]]
        u = [dict(kind='guide', mat='tail', path=(a+b if hook else a), r=.0050, back=.014)]+([dict(kind='cells', a=_mix(_on(lower, .10), _on(upper, .10), .48), b=_mix(_on(lower, .86), _on(upper, .86), .48), n=cells, amber=3 if signal else 0)] if cells else [])
        return [dict(outline=o, cover=cover, depth=depth, floor='gloss', units=u, **k)]
    @staticmethod
    def round(w, h, r, ring='chrome', mat='redlens', core=None, **k): return [dict(outline=('circle', w, h, r), sections=[(mat, None)]+([(core, ('circle', w, h, r*.42))] if core else []), ring=ring, ringw=.007, dome=.008, units=[], **k)]
    @staticmethod
    def ring(w, h, r, **k):
        import math; return [dict(outline=('circle', w, h, r), cover='red', depth=.05, floor='gloss', units=[dict(kind='guide', mat='tail', path=[(w+r*.72*math.cos(a*math.pi/12), h+r*.72*math.sin(a*math.pi/12)) for a in range(25)], r=.006, back=.012), dict(kind='bowl', at=(w, h), r=r*.42, back=.012)], **k)]
    @staticmethod
    def block(w0, w1, h0, h1, split=(('redlens', .5), ('amber', .25), ('plate', .25)), upright=False, round=.010, ring=None, **k):
        """coloured fields side by side (or one above the other)"""
        s, x = [], 0.
        for m, q in split: a, b = x, x+q; x = b; s.append((m, [(w0-.02, h1-(h1-h0)*b), (w1+.05, h1-(h1-h0)*b), (w1+.05, h1-(h1-h0)*a), (w0-.02, h1-(h1-h0)*a)] if upright else [(w1-(w1-w0)*b, h0-.02), (w1-(w1-w0)*a+(.05 if a == 0 else 0), h0-.02), (w1-(w1-w0)*a+(.05 if a == 0 else 0), h1+.02), (w1-(w1-w0)*b, h1+.02)]))
        return [dict(outline=[(w0, h0, round), (w1, h0, round), (w1, h1, round), (w0, h1, round)], sections=s, ring=ring, ringw=.006, units=[], **k)]
    @staticmethod
    def bar(h, t, w1, **k): return tailset.slim([(0, h), (w1*.8, h), (w1, h-.004)], [(0, h+t), (w1*.8, h+t), (w1, h+t+.01)], hook=False, **k)
    @staticmethod
    def tri(w0, w1, h0, h1, **k): d = (w1-w0)/3; return sum([tailset.block(w0+d*i+.006, w0+d*(i+1)-.006, h0, h1, (('redlens', 1.),), **k) for i in range(3)], [])

class grilleset:
    """openings with something in them; end is nose or tail (or side/top with view points)"""
    @staticmethod
    def mesh(name, pts, end='nose', depth=.035, tile=.056, **k): return dict(name=name, end=end, outline=pts, fill='mesh', depth=depth, tile=tile, **k)
    @staticmethod
    def bars(name, pts, n=5, mat='gloss', upright=False, end='nose', depth=.022, thick=.008, frame=None, **k): return dict(name=name, end=end, outline=pts, fill='bars', n=n, mat=mat, upright=upright, depth=depth, thick=thick, frame=frame, **k)
    @staticmethod
    def egg(name, pts, nx=14, ny=5, mat='chrome', frame=('chrome', .014), **k): return dict(name=name, end='nose', outline=pts, fill='egg', nx=nx, n=ny, mat=mat, depth=.020, thick=.005, frame=frame, **k)
    @staticmethod
    def panel(name, pts, mat='gloss', end='nose', depth=.006, **k): return dict(name=name, end=end, outline=pts, fill='panel', mat=mat, depth=depth, **k)
    @staticmethod
    def duct(name, pts, end='nose', depth=.05, **k): return dict(name=name, end=end, outline=pts, fill='duct', depth=depth, **k)

class wheelset:
    """styles; numbers follow the wheel button of the game. rim: tyre width, bead radius in metres"""
    @staticmethod
    def spokes(n=5, twin=False, wide=.030, foot=1.5, face=.35, mat='rim', cut='machined', dish=.030, cap='cap', bolts=5, twist=0., depth=.034, **k): return dict(kind='spokes', n=n, twin=twin, wide=wide, foot=foot, face=face, mat=mat, cut=cut, dish=dish, cap=cap, bolts=bolts, twist=twist, depth=depth, **k)
    @staticmethod
    def steel(holes=10, cap='dome', mat='silver', capmat='chrome', bolts=4, ring=None, **k): return dict(kind='steel', holes=holes, cap=cap, mat=mat, capmat=capmat, bolts=bolts, ring=ring, dish=.045, **k)
    @staticmethod
    def wire(n=60, mat='chrome', **k): return dict(kind='wire', n=n, mat=mat, dish=.05, cap='spinner', **k)
    @staticmethod
    def disc(n=5, mat='silver', **k): return dict(kind='disc', n=n, mat=mat, dish=.012, cap='cap', bolts=0, **k)      # smooth cover of electric cars

HATCH = dict(
 name='Hatch', maker='', year=2015, base='hatch', colour='#c4161c', wheelbase=2.60, r=.315, arch=.027, floor=.150, floork=.03, axis=.58, ends=(-.32, .24), cabin=True, middle=2.2,
 archshape={}, liph=.007, lipw=.030, lipk=.007,
 plan=[(-1.1, .78), (-.5, .845), (0, .868), (.7, .868), (1.4, .872), (2.0, .876), (2.6, .880), (3.1, .862), (3.6, .81)], line=[(-1.1, .56), (0, .60), (1.3, .62), (2.6, .68), (3.6, .70)],
 above=.09, crown=.32, below=[(-1, .04), (0, .08), (.7, .11), (1.9, .11), (2.6, .08), (3.6, .06)], hollow=[(-1, .10), (.3, .30), (1.3, .42), (2.2, .30), (3.6, .10)], edge=.10,
 haunch=[dict(at=0, amp=.040, reach=.66, h=(.58, .92)), dict(at=2.60, amp=.045, reach=.72, h=(.62, .98))], creases=[], topcreases=[], endcreases=[],
 deck=[(-1.1, .62), (-.80, .750), (-.55, .835), (-.20, .905), (.20, .955), (.55, .985), (2.0, .985), (3.0, 1.01), (3.7, 1.0)], deckc=.075,
 crest=[(-1.1, .58), (-.80, .705), (-.55, .795), (-.2, .872), (.2, .918), (.6, .942), (1.5, .962), (2.5, .995), (3.2, 1.015), (3.7, 1.01)], crestw=[(-1, .70), (0, .77), (1.5, .80), (3, .78), (3.7, .74)], inner=.05, outer=.42, crestk=.05, valley=.10,
 topk=[(-1.05, .07), (-.6, .07), (0, .055), (.6, .030), (2.4, .030), (3.0, .05), (3.7, .06)],
 nose=[(.05, -.66), (.14, -.78), (.24, -.825), (.36, -.84), (.50, -.840), (.62, -.825), (.72, -.785), (.84, -.68)], noses=.075, nosebow=.34, cornerk=.17,
 tail=[(.05, 3.15), (.16, 3.28), (.28, 3.39), (.42, 3.44), (.58, 3.445), (.70, 3.43), (.80, 3.405), (.92, 3.375), (1.02, 3.35), (1.12, 3.32)], tail_s=.06, tailbow=.13, tailcorner=.15, shelf=.80,
 belt=.95, screen=[(.88, .24), (.985, .42), (1.10, .64), (1.25, .92), (1.385, 1.19), (1.5, 1.42)], screens=.10, wrap=.22, screenk=.10,
 roof=[(.9, 1.31), (1.25, 1.365), (1.65, 1.397), (2.05, 1.398), (2.5, 1.378), (3.0, 1.335), (3.4, 1.290)], roofs=.26, roofc=.10,
 side=[(0, .70), (.5, .775), (1.0, .800), (1.6, .806), (2.2, .788), (2.8, .742), (3.3, .69), (3.7, .64)], tumble=.32, sidec=.22, rail=[(0, .06), (1.0, .075), (2.2, .085), (3.2, .11)],
 back=[(.85, 3.41), (.98, 3.345), (1.10, 3.27), (1.22, 3.18), (1.33, 3.09), (1.45, 2.98)], backs=.12, backbow=.16, backk=.07, join=[(-.5, .010), (.6, .006), (2.35, .006), (2.8, .05), (3.2, .06), (3.6, .04)],
 recess=[],
 glass=dict(screen=dict(side=.040, top=.030, low=.014, round=.045, border=.034, header=.075), side=dict(outline=[(.5, .80, 0), (2.62, .80, 0), (2.62, 1.0, .03), (2.44, 1.60, 0), (.5, 1.60, 0)], front=.055, top=.045, low=.012, round=.035, border=.020, pillars=[]), rear=dict(side=.075, top=.02, bottom=1.02, round=.05, border=.030), trim=None, tint='glass'),
 cut=dict(bonnet=[(-.800, -.3, 1), (-.795, 0), (-.775, .30), (-.70, .56), (-.52, .70), (-.10, .775), (.45, .785, 1), (.75, .6, 1), (.75, -.3, 1)], bonnet_low=.60,
  front_bumper=[(-1.6, -.2), (-.2, -.2), (-.2, .50), (-.36, .56, .03), (-.50, .66, .03), (-1.6, .735)], rear_bumper=[(2.7, -.2), (4.2, -.2), (4.2, .60), (3.1, .60, .02), (2.95, .54, .03), (2.7, .50)],
  doors=[], lid=None, lid_view='rear', flap=None),
 clad=[], openings=[], lamps=[], tails=[], bumpers=[], strips=[], gutter=None,
 handles=dict(kind='pull', at=[], mat='paint'), mirror=dict(kind='modern', at=(.74, 1.015, .965), foot='door', size=(.110, .066)), wipers=dict(arms=[dict(blade=[(.50, .50), (.60, -.02)], pivot=(.36, .42)), dict(blade=[(.44, -.06), (.52, -.46)], pivot=(.33, -.10))], rear=dict(blade=[(.0, 1.05), (.28, 1.06)], pivot=(0, 1.03))),
 exhaust=dict(at=[(.50, .24)], shape='round', size=.040, mat='chrome'), spoiler=None, plates=dict(front=.40, rear=.78, size=(.52, .11)), badge=dict(front=.68, rear=.93, size=.034, letters=None), aerial=dict(l=2.7, kind='fin'), sensors=[],
 lip=None, diffuser=None, skirt=None,
 cabin_=dict(seat=1.32, x=.37, floor=.30, dash=.70, dash_h=.965, wheel_h=.90, head=1.44, head_h=1.18, rear_seat=2.10, bulk=2.62, doors=2, style='modern', seats='sport', colours=dict(dash='interior', seat='suede', insert='cloth', belt='belt')),
 wheels=dict(front=dict(width=.225, rim=.230, face=.915), rear=dict(width=.225, rim=.230, face=.915), style=wheelset.spokes(), brake=dict(disc=.160, kind='vented', caliper='caliper', rear='disc')),
)
BASE = dict(hatch=HATCH)
