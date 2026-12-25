import numpy as np, skin, body, details, gear, interior, wheels, lib, form
from panels import Kit, yl, W, H
from params import *
from details import Y
from panels import LAMPS
def build(kit, U, O):
    c, X = body.build(kit, U, O); D = details
    if kit.level: body.openings(kit, c, X); gear.lamps(kit, c, X); gear.tail(kit, c, X); D.louvres(kit, c, X); D.exhaust(kit, c); gear.fittings(kit, c, X); gear.aero(kit, c, X)
    else: gear.far(kit, c, X)
    D.mirrors(kit, c); D.under(kit, c)
    if kit.level: D.wipers(kit, c)
    if kit.level: interior.build(kit, U, X, c)
    p, _ = D.at(c.O, 'rear', *c.p['exhaust']); q = LAMPS[SPEC['lamp']]['units']; h, _ = D.at(c.O, 'front', *np.mean([u[:2] for u in q], 0)); tb = c.p['tailbar']; t, _ = D.at(c.O, 'rear', tb[2]-.12, (tb[0]+tb[1])/2)
    kit.facts = {**dict(hands=[.345, details.Y(c.p['cab']['seat']-.345), .735+c.p['cab'].get('lift', 0)], skull=[.345, details.Y(c.p['cab']['seat']+.255), .925+c.p['cab'].get('lift', 0)]), **getattr(kit, 'facts', {}), 'pipe': p.tolist(), 'head': h.tolist(), 'tail': t.tolist()}
    if not kit.level:   # far away: lights in front of the flat tray, a dark core against looking through the wheel arches
        for x, a, b in ((.60, -.50, WB+.35),): kit.add('core', 'interior', *lib.move(lib.box((2*x, b-a, .36), .0, 1), None, (0, Y((a+b)/2), .31)), 'body', False)
    for tag, spec, fc, y in (('front', P['tyre_f'], P['face_f'], Y(0)), ('rear', P['tyre_r'], P['face_r'], Y(WB))):
        out, T, cal, at = wheels.build(kit, tag, spec, fc, y, 1); pos = (fc, y, spec[0]); kit.wheels = getattr(kit, 'wheels', [])+[(tag, out, T, pos)]
        for m, g in cal: kit.add('caliper', m, *lib.move(g, None, pos), 'body')
    return c, X
