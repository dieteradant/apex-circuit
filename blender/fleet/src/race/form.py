"""The master shape as studios build it: simple primary surfaces (each one curve swept with one low-order section), trimmed against each other and joined
with blends of a chosen radius. No control cage, so no poles; a character line is simply two surfaces meeting with a small radius.
Car space: l backwards from the front axle, w outwards (>= 0), h up. All in metres. Every number lives in SPEC."""
import numpy as np
class K:
    """fair curve through a few keys: the polygon of the keys smoothed with a cubic B-spline kernel of half width s (straight stays straight, nothing overshoots)"""
    D = .004
    def __init__(k, keys, s=.30):
        x, y = np.array(keys, float).T; k.x0 = x[0]-2*s-.8; n = int((x[-1]+2*s+.8-k.x0)/k.D); q = k.x0+np.arange(n)*k.D
        a = (y[1]-y[0])/(x[1]-x[0]) if len(x) > 1 else 0; b = (y[-1]-y[-2])/(x[-1]-x[-2]) if len(x) > 1 else 0
        t = np.interp(q, x, y)+np.where(q < x[0], a*(q-x[0]), 0)+np.where(q > x[-1], b*(q-x[-1]), 0); m = max(int(s/2/k.D), 1)
        for _ in range(4):
            c = np.r_[0, np.cumsum(np.r_[t[0]-(t[1]-t[0])*np.arange(m, 0, -1), t, t[-1]+(t[-1]-t[-2])*np.arange(1, m+1)])]; t = (c[2*m+1:]-c[:-2*m-1])/(2*m+1)
        k.t = t; k.n = n
    def __call__(k, x):
        q = np.clip((np.asarray(x, float)-k.x0)/k.D, 1, k.n-3.001); i = q.astype(int); u = q-i; a, b, c, d = k.t[i-1], k.t[i], k.t[i+1], k.t[i+2]
        return b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)))
    def d(k, x): return (k(np.asarray(x)+.01)-k(np.asarray(x)-.01))/.02
TAP = None   # while a list, every blend adds (a-b, radius): the places where the mesh needs an edge line
def smax(a, b, k):
    if TAP is not None: TAP.append((a-b, np.broadcast_to(np.asarray(k, float), np.shape(a-b))))
    t = np.maximum(k-np.abs(a-b), 0); return np.maximum(a, b)+t*t*t/(6*np.maximum(k, 1e-9)**2)
def smin(a, b, k): return -smax(-a, -b, k)
def step(a, b, x): t = np.clip((x-a)/(b-a), 0, 1); return t*t*t*(t*(6*t-15)+10)

SPEC = dict(
 wheelbase=2.70, rf=.343, rr=.358, arch=.026,
 # plan: half width at the character line of the waisted core and of the two wing boxes that stand on it; height of that line
 plan=[(-1.1,.84),(-.5,.880),(0,.895),(.6,.888),(1.05,.874),(1.5,.874),(2.0,.888),(2.6,.915),(3.2,.920),(3.7,.885)],
 line=[(-1.1,.50),(-.5,.545),(0,.590),(1.0,.612),(2.0,.670),(2.7,.735),(3.7,.80)],
 above=[(-1,.28),(0,.22),(1,.30),(2,.34),(2.8,.24),(3.6,.16)], below=[(-1,.05),(0,.12),(.8,.16),(1.7,.20),(2.6,.12),(3.6,.10)], hollow=[(-1,.2),(.4,.45),(1.7,.62),(2.8,.3),(3.6,.2)],
 edge=[(-1,.05),(-.4,.030),(.4,.016),(2.0,.012),(2.8,.016),(3.6,.02)],   # blend at the line
 # wing boxes: half width, slope of the skin below the line, end of the front box / start of the rear box over the height, blends at that edge and at its foot
 wingf=dict(plan=[(-1.1,.905),(-.6,.968),(-.2,1.000),(.2,1.004),(.55,.984),(.80,.940),(1.05,.880),(1.35,.80),(3.7,.5)], below=.055, hollow=.10, end=[(.05,.478),(.25,.482),(.45,.515),(.58,.590),(.68,.720),(.75,.880),(.82,1.10)], ends=.05),
 wingr=dict(plan=[(-1,.5),(1.15,.80),(1.42,.876),(1.70,.948),(2.0,.990),(2.4,1.012),(2.8,1.014),(3.2,.985),(3.7,.915)], below=.05, hollow=.10, start=[(.05,2.03),(.25,2.01),(.42,1.94),(.55,1.82),(.64,1.67),(.71,1.49),(.78,1.27)], starts=.05),
 wingk=.013, footk=.020, liph=.009, lipw=.032, lipk=.007,
 # top: bonnet and deck on the centre line, crest of the wings with its place, slopes to both sides
 deck=[(-1.1,.365),(-.75,.482),(-.3,.594),(.1,.676),(.5,.757),(2.0,.80),(2.8,.848),(3.7,.915)], deckc=[(-1,.10),(0,.05),(2.6,.03),(3.6,.02)],
 crest=[(-1.1,.41),(-.75,.590),(-.35,.752),(.05,.832),(.5,.800),(1.1,.742),(1.7,.786),(2.3,.892),(2.8,.934),(3.7,.920)], crestw=[(-1,.70),(-.4,.775),(.2,.835),(1.0,.850),(2.0,.850),(2.8,.845),(3.7,.80)],
 inner=[(-1,.18),(-.4,.42),(.2,.50),(1.0,.30),(2.0,.36),(2.8,.32),(3.7,.06)], outer=[(-1,.50),(0,.42),(1,.55),(2,.55),(2.8,.42),(3.6,.35)], crestk=[(-1.1,.022),(2.2,.022),(2.8,.055),(3.7,.070)], valley=[(-1,.10),(0,.16),(1,.10),(2,.12),(3.6,.10)],
 topk=[(-1.05,.07),(-.6,.08),(0,.08),(.8,.05),(1.8,.05),(2.5,.10),(2.95,.05),(3.15,.026),(3.4,.020),(3.6,.020)],
 # nose and tail: position over height, bow over width
 nose=[(.05,-.90),(.13,-.945),(.22,-.965),(.33,-.985),(.42,-1.020),(.50,-1.005),(.62,-.96),(.75,-.90)], nosebow=.37, cornerk=.20,
 tail=[(.05,3.28),(.30,3.38),(.40,3.47),(.47,3.515),(.60,3.505),(.70,3.485),(.80,3.480),(.890,3.575),(1.0,3.64)], tailbow=.21, tailk=.018, tailcorner=.16, floor=.105,
 shelf=[(.30,.955),(.45,.966),(1.6,.978),(2.4,.985)],
 # recesses that follow the skin at a depth: end, depth, sides as half planes (nw, nh, c): nw*w + nh*h < c
 recess=[('nose',.040,[(0,1,.380),(0,-1,-.186),(1,-.42,.335)]), ('nose',.040,[(-1,.42,-.398),(0,-1,-.186),(1,-.05,.775),(-.25,1,.268)]), ('tail',.036,[(0,1,.800),(0,-1,-.704),(1,-.25,.680)],'light'), ('tail',.034,[(0,1,.672),(0,-1,-.476),(1,.30,.960)])], recessk=.012,
 # outlet in the bonnet
 vent=dict(l0=-.46, l1=.12, w0=.10, w1=.52, depth=0),
 # windows: distance of the glass from the roof rail, header, end of the side window (l at h = .80, slope), pillar between door and quarter glass
 win=dict(pillar=.034, header=.965, frame=.030, round=.050, rear=(2.16,-1.15), bpillar=[(1.555,.4),(1.625,.4),(1.760,1.25),(1.690,1.25)]), lamp='blade',
 # shut lines: side view (l, h), top view (l, w), front view (w, h)
 cut=dict(guard=[(.660,-.2),(.664,.452),(1.3,.452),(1.3,-.2)], bonnet=[(-.885,-.3,1),(-.880,.0),(-.850,.22),(-.765,.44),(-.60,.575),(-.30,.665),(.05,.700),(.36,.690,1),(.60,.5,1),(.6,-.3,1)], bumper=[(-1.5,-.2),(-.2,-.2),(-.2,.470),(-.42,.470),(-.62,.492),(-.80,.462),(-1.05,.452),(-1.5,.452)],
  door=[(.650,.205,.045),(1.690,.205,.06),(1.720,.45,.4),(1.605,.90,0),(.560,.90,0),(.620,.60,.5)], chin=.152, louv=[(-.165,.735,.022),(-.150,.880,.022),(.190,.890,.022),(.205,.745,.022)],
  vents=[(-.520,.115,.030),(-.425,.500,.040),(-.165,.470,.030),(-.255,.130,.040)], clam=[(1.72,-.4,1),(1.72,.0),(1.735,.30),(1.80,.500,1),(2.15,.640),(2.6,.745),(3.1,.765),(3.42,.735),(3.70,.700,1),(3.7,-.4,1)], rearbumper=[(3.0,-.2),(4.2,-.2),(4.2,.712),(3.36,.712),(3.18,.690),(2.9,.655)], lower=.448,
  engine=[(1.86,-.36,.04),(1.86,.36,.05),(2.72,.300,.05),(2.78,.0,.4),(2.72,-.30,.05)], tunnel=[(-.66,.05,.0),(.66,.05,.0),(.735,.335,.03),(-.735,.335,.03)], flap=(2.10,.780), handle=[(1.165,.668,.010),(1.320,.674,.010),(1.320,.698,.010),(1.165,.692,.010)]),
 # places of parts
 tailbar=(.716,.779,.800), exhaust=(.125,.562), mirror=(.72,.905,.955), mirrorfoot=.815, wiper=dict(blade=[(.60,.10),(.145,-.50)], pivot=(.10,.06)), badge=.452, pins=[(-.70,.33),(.18,.52)],
 cab=dict(seat=1.02, dash=.52, bulk=1.62, head=.98, mirror_h=1.00), wing=(3.20,1.115,.30,.86),
 decals=[('number','side',1.13,.455,.30,-.02),('orbane','side',.86,.285,.34),('halverk','side',2.62,.790,.30,.0),('torvani','side',1.45,.150,.50),('number','top',-.60,0,.25),('tessaro','top',.875,0,.56),('nyvel','side',2.10,.300,.17),('class_','side',3.26,.60,.10)],
 # glasshouse
 roof=[(-.4,.36),(.22,.700),(.62,.930),(.98,1.088),(1.35,1.150),(1.80,1.118),(2.4,1.012),(3.0,.890),(3.6,.770)], roofs=.26, wrap=.30, roofc=.10,
 side=[(-.2,.85),(.5,.812),(1.0,.785),(1.6,.752),(2.1,.700),(2.7,.600),(3.5,.46)], tumble=.50, sidec=.35, rail=[(0,.05),(.8,.055),(1.5,.07),(2.4,.12),(3.5,.14)], join=[(-1,.006),(1.55,.006),(1.95,.06),(2.4,.15),(2.9,.12),(3.25,.012),(3.6,.012)],
)
class Form:
    def __init__(s, spec=None):
        s.p = p = {**SPEC, **(spec or {})}; c = lambda n, sm=.30: K(p[n], sm)
        for n in ('plan', 'line', 'above', 'below', 'hollow', 'edge', 'deck', 'deckc', 'crest', 'crestw', 'inner', 'outer', 'valley', 'topk', 'side', 'rail', 'crestk'): setattr(s, n, c(n))
        s.join = K(p['join'], .18); s.roof = K(p['roof'], p['roofs']); s.nose = K(p['nose'], .055); s.tail = K(p['tail'], .040); s.sw = K(p['shelf'], .3)
        a, b = p['wingf'], p['wingr']; s.wf, s.wr, s.we, s.ws = (K(a['plan'], .22), K(b['plan'], .22), K(a['end'], a['ends']), K(b['start'], b['starts'])) if a else (None,)*4
    # --- primaries, each scaled to a true distance near itself
    def flank(s, l, w, h, C, b, q):
        """one side of the car: straight fall above the character line, tucked in below it"""
        d = h-s.line(l); a = s.above(l); k = s.edge(l)
        up = (w-(C-a*d-.30*d*d))/np.sqrt(1+(a+.6*np.maximum(d, 0))**2); lo = (w-(C+b*d-q*d*d))/np.sqrt(1+(b-2*q*np.minimum(d, 0))**2); return smax(up, lo, k)
    def core(s, l, w, h): return s.flank(l, w, h, s.plan(l), s.below(l), s.hollow(l))
    def boxf(s, l, w, h): p = s.p['wingf']; return s.flank(l, w, h, s.wf(l), p['below'], p['hollow'])
    def boxr(s, l, w, h): p = s.p['wingr']; return s.flank(l, w, h, s.wr(l), p['below'], p['hollow'])
    def facef(s, l, h): return (l-s.we(h))/np.sqrt(1+s.we.d(h)**2)      # > 0 behind the front wing
    def facer(s, l, h): return (s.ws(h)-l)/np.sqrt(1+s.ws.d(h)**2)      # > 0 in front of the rear wing
    def sidef(s, l, w, h):
        f = s.core(l, w, h)
        if s.wf is None: return f
        k, q = s.p['wingk'], s.p['footk']; kf, kr = s.p['wingf'].get('k', k), s.p['wingr'].get('k', k); f = smin(f, smax(s.boxf(l, w, h), s.facef(l, h), kf), s.p['wingf'].get('foot', q)); return smin(f, smax(s.boxr(l, w, h), s.facer(l, h), kr), s.p['wingr'].get('foot', q))
    def topf(s, l, w, h):
        e = s.deck(l)-s.deckc(l)*w*w; dk = (h-e)/np.sqrt(1+s.deck.d(l)**2); c, cw = s.crest(l), s.crestw(l); a, o = s.inner(l), s.outer(l); n = np.sqrt(1+s.crest.d(l)**2)
        wing = smax((h-c+a*(cw-w)+.25*(cw-w)**2)/(n*np.sqrt(1+a*a)), (h-c+o*(w-cw))/(n*np.sqrt(1+o*o)), s.crestk(l)); return smin(dk, wing, s.valley(l))
    def nosef(s, l, w, h): return (s.nose(h)+s.p['nosebow']*w*w*(.55+.45*w*w)-l)/np.sqrt(1+(1.4*s.p['nosebow']*w)**2)
    def tailf(s, l, w, h): return l-(s.tail(h)-s.p['tailbow']*w*w)
    def cabin(s, l, w, h):
        p = s.p; end = np.maximum(.62-h, l-3.30); q = l-p['wrap']*w*w*step(1.7, .4, l); r = (h-s.roof(q)+p['roofc']*w*w)/np.sqrt(1+s.roof.d(q)**2); d = h-.78; g = (w-(s.side(l)-p['tumble']*d-p['sidec']*d*d))/np.sqrt(1+(p['tumble']+p['sidec']*np.maximum(d, 0))**2); return np.maximum(smax(r, g, s.rail(l)), end)
    def body(s, l, w, h):
        p = s.p; f = s.sidef(l, w, h)
        for c, R in ((0, p['rf']), (p['wheelbase'], p['rr'])):   # one lip of constant width and height round the arch, on whatever skin lies there
            r = np.where(h < R, np.abs(l-c), np.hypot(l-c, h-R))-R-p['arch']-p['lipw']; f = smin(f, smax(f-p['liph'], r, p['lipk']), p['lipk'])
        f = smax(f, s.nosef(l, w, h), p['cornerk']); f = smax(f, s.tailf(l, w, h), p['tailcorner'])   # the outline in plan first, so that the corner is one upright cylinder ...
        f = smax(f, s.topf(l, w, h), s.topk(l))                                                        # ... then the top trims it with a constant radius
        for end, dep, sides, *_ in p['recess']:
            r = np.full(np.shape(l), -9.)
            for a, b, c in sides: r = smax(r, (a*w+b*h-c)/np.hypot(a, b), p['recessk'])
            f = smax(f, -smax(smax(r, -(f+dep), .006), l+.35 if end == 'nose' else 3.2-l, .001), .007)
        v = p['vent']
        if v['depth']:
            dep = v['depth']*(1-step(v['l0'], v['l1'], l)); rec = smax(smax(s.deck(l)-s.deckc(l)*w*w-dep-h, v['l0']-.10*w-l, .006), np.abs(w-(v['w0']+v['w1'])/2)-(v['w1']-v['w0'])/2+.25*(l-v['l0']), .012); f = smax(f, -rec, .008)
        return smax(f, p['floor']-h, .03)
    def __call__(s, l, w, h): return smin(s.body(l, w, h), s.cabin(l, w, h), s.join(l))
    def grad(s, l, w, h, f=None, e=2e-4):
        f = f or s; g = np.stack([f(l+e, w, h)-f(l-e, w, h), f(l, w+e, h)-f(l, w-e, h), f(l, w, h+e)-f(l, w, h-e)], -1)/(2*e); return g
