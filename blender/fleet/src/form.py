"""The master shape of a road car: a few simple surfaces (bonnet, flanks, nose, tail; windscreen, roof, sides, back), each one or two curves swept, trimmed
against each other and joined with blends of a chosen radius. No control cage. Every number comes from the car's own file (cars/<id>.py) on top of presets.py.
Car space: l backwards from the front axle, w outwards (>= 0), h up from the road; metres."""
import numpy as np
class K:
    """fair curve through a few keys: the polygon of the keys smoothed with a cubic B-spline kernel of half width s (straight stays straight, nothing overshoots)"""
    D = .004
    def __init__(k, keys, s=.30):
        if np.ndim(keys) == 0: keys = [(0, keys), (1, keys)]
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
def bump(t): return np.maximum(1-t*t, 0)**3
def window(x, f):
    """1 between f[1] and f[2], fading out to f[0] and f[3]"""
    return step(f[0], f[1], x)*(1-step(f[2], f[3], x))

class Form:
    def __init__(s, p):
        s.p = p; c = lambda n, sm=.30: K(p[n], sm)
        for n in ('plan', 'line', 'above', 'crown', 'below', 'hollow', 'edge', 'deck', 'deckc', 'crest', 'crestw', 'inner', 'outer', 'valley', 'topk', 'crestk', 'side', 'tumble', 'rail', 'roofc'): setattr(s, n, c(n))
        s.roof = K(p['roof'], p['roofs']); s.nose = K(p['nose'], p['noses']); s.tail = K(p['tail'], p['tail_s']); s.join = K(p['join'], .16); s.sw = K(p['shelf'], .3)
        s.ws = K(p['screen'], p['screens']); s.bk = K(p['back'], p['backs']) if p.get('back') else None
        s.cr = [dict(q, k=K(q['line'], q.get('smooth', .25))) for q in p['creases']]; s.tcr = [dict(q, k=K(q['line'], q.get('smooth', .25))) for q in p['topcreases']]; s.fcr = [dict(q, k=K(q['line'], .12)) for q in p['endcreases']]
    # ---- a drawn edge: on one side of a line the surface drops at once and comes back slowly
    def crease(s, q, x, y, fade):
        """x along the line, y across it; q: line [(x, y)], depth, width, side (+1: the part with larger y is set in), fade (4 numbers along x), r half width of the rounding"""
        t = (y-q['k'](x))*q.get('side', -1)/q['width']; a = q['depth']*fade; g = 9.48*a; rise = np.where(t > 0, g*t*np.maximum(1-t, 0)**3, g*t); return smax(0*rise, rise, np.maximum(g*q.get('r', .006)/q['width'], 1e-9))
    # ---- body
    def width(s, l, h):
        """extra half width of the flank: swellings over the wheels, drawn edges"""
        e = 0*h
        for q in s.p['haunch']: e = e+q['amp']*bump((l-q['at'])/np.where(l < q['at'], q.get('fore', q['reach']), q['reach']))*(1-step(*q['h'], h))
        for q in s.cr: e = e-s.crease(q, l, h, window(l, q['fade']))
        return e
    def flank(s, l, w, h):
        d = h-s.line(l); a, cr, b, q = s.above(l), s.crown(l), s.below(l), s.hollow(l); C = s.plan(l)+s.width(l, h)
        up = (w-(C-a*d-cr*d*np.abs(d)))/np.sqrt(1+(a+2*cr*np.maximum(d, 0))**2); lo = (w-(C+b*d-q*d*d))/np.sqrt(1+(b-2*q*np.minimum(d, 0))**2); return smax(up, lo, s.edge(l))
    def top(s, l, w):
        """height of the bonnet, the shoulder beside the cabin and the deck"""
        e = s.deck(l)-s.deckc(l)*w*w
        for q in s.tcr: e = e-s.crease(q, l, w, window(l, q['fade']))
        return e
    def topf(s, l, w, h):
        dk = (h-s.top(l, w))/np.sqrt(1+s.deck.d(l)**2); c, cw = s.crest(l), s.crestw(l); a, o = s.inner(l), s.outer(l); n = np.sqrt(1+s.crest.d(l)**2)
        wing = smax((h-c+a*(cw-w)+.25*(cw-w)**2)/(n*np.sqrt(1+a*a)), (h-c+o*(w-cw))/(n*np.sqrt(1+o*o)), s.crestk(l)); return smin(dk, wing, s.valley(l))
    def bow(s, k, w): return k*w*w*(.55+.45*w*w)
    def nosef(s, l, w, h):
        e = 0*l
        for q in s.fcr:
            if q['end'] == 'nose': e = e+s.crease(q, w, h, window(w, q['fade']))
        return (s.nose(h)+s.bow(s.p['nosebow'], w)+e-l)/np.sqrt(1+(1.4*s.p['nosebow']*w)**2)/np.sqrt(1+np.clip(s.nose.d(h), -.9, .9)**2)
    def tailf(s, l, w, h):
        e = 0*l
        for q in s.fcr:
            if q['end'] == 'tail': e = e+s.crease(q, w, h, window(w, q['fade']))
        return (l-(s.tail(h)-s.p['tailbow']*w*w-e))/np.sqrt(1+(2*s.p['tailbow']*w)**2)
    def lips(s, f, l, h):
        p = s.p
        if p['liph'] <= 0: return f
        for c in (0, p['wheelbase']):   # one lip of constant width and height round the arch, on whatever skin lies there
            R = p['r']; r = np.where(h < R, np.abs(l-c), np.hypot(l-c, h-R))-R-p['arch']-p['lipw']; f = smin(f, smax(f-p['liph'], r, p['lipk']), p['lipk'])
        return f
    def body(s, l, w, h):
        p = s.p; f = s.lips(s.flank(l, w, h), l, h)
        f = smax(f, s.nosef(l, w, h), p['cornerk']); f = smax(f, s.tailf(l, w, h), p['tailcorner'])   # the outline in plan first, so that the corner is one upright cylinder ...
        f = smax(f, s.topf(l, w, h), s.topk(l))                                                        # ... then the top trims it
        for q in p['recess']:   # hollows that follow the skin at a depth, bounded by half planes a*x + b*h < c in the view of their end
            x = l if q['end'] == 'side' else w; r = np.full(np.shape(l), -9.)
            for a, b, c in q['in']: r = smax(r, (a*x+b*h-c)/np.hypot(a, b), q.get('round', .02))
            lim = l+.30 if q['end'] == 'nose' else p['wheelbase']+.35-l if q['end'] == 'tail' else .5-w; f = smax(f, -smax(smax(r, -(f+q['depth']), q.get('foot', .010)), lim, .001), q.get('lip', .006))
        return smax(f, p['floor']-h, p['floork'])
    # ---- glasshouse: four surfaces, their values are also used to draw the windows
    def tuck(s, h): return 6*np.maximum(s.p['belt']-.02-h, 0)**2   # below the belt the glasshouse draws in, so that it never comes out of the body
    def screenf(s, l, w, h): return (s.ws(h)+s.p['wrap']*w*w+s.tuck(h)-l)/np.sqrt(1+s.ws.d(h)**2+(2*s.p['wrap']*w)**2)
    def rooff(s, l, w, h): c = s.roofc(l); return (h-s.roof(l)+c*w*w)/np.sqrt(1+s.roof.d(l)**2+(2*c*w)**2)
    def sidef(s, l, w, h): d = h-s.p['belt']; t, c = s.tumble(l), s.p['sidec']; return (w-(s.side(l)-t*d-c*d*np.abs(d)-s.tuck(h)))/np.sqrt(1+(t+2*c*np.maximum(d, 0))**2)
    def backf(s, l, w, h): return (l-(s.bk(h)-s.p['backbow']*w*w-s.tuck(h)))/np.sqrt(1+s.bk.d(h)**2+(2*s.p['backbow']*w)**2) if s.bk is not None else np.full(np.shape(l), -1.)
    def cabin(s, l, w, h):
        p = s.p; f = smax(s.rooff(l, w, h), s.sidef(l, w, h), s.rail(l)); f = smax(f, s.screenf(l, w, h), p['screenk'])
        if s.bk is not None: f = smax(f, s.backf(l, w, h), p['backk'])
        return np.maximum(f, p['belt']-.36-h)
    def __call__(s, l, w, h): return smin(s.body(l, w, h), s.cabin(l, w, h), s.join(l)) if s.p['cabin'] else s.body(l, w, h)
    def grad(s, l, w, h, f=None, e=2e-4):
        f = f or s; return np.stack([f(l+e, w, h)-f(l-e, w, h), f(l, w+e, h)-f(l, w-e, h), f(l, w, h+e)-f(l, w, h-e)], -1)/(2*e)
