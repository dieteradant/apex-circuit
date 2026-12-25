"""Quick look at poses, garments not yet fallen: look.py name ... -> out/look-<n>.jpg"""
import sys; sys.path.insert(0, __import__('os').path.expanduser('~/apex-render/people/src'))
import time, traceback
from people import *
names = sys.argv[sys.argv.index('--') + 1:] or list(WHO)
for n in names:
    t = time.time(); s = start()
    try: f = WHO[n]()
    except Exception: traceback.print_exc(); print('FAILED', n); continue
    p = f.p; p.put(f.at); p.quiet(False)
    if f.gloves or f.show != {'head', 'hand', 'arm', 'leg', 'trunk'}:
        g = p.body.vertex_groups.new(name='seen'); g.add([int(i) for i, w in enumerate(f.where) if w in f.show], 1, 'REPLACE'); m = p.body.modifiers.new('seen', 'MASK'); m.vertex_group = 'seen'
    for o in f.things:
        if o.get('rest'): h = p.b('head'); o.matrix_world = h.matrix @ h.bone.matrix_local.inverted()
    daylight(s, (560, 640), 12); camera(s, (.9, -3.7, 1.45), (0, -.1, .88), 58); shoot(s, HERE + f'/out/look-{n}-a.jpg'); camera(s, (-2.8, -2.3, 1.45), (0, -.1, .88), 55); shoot(s, HERE + f'/out/look-{n}-b.jpg'); print('ok', n, round(time.time() - t, 1), 'k', round(f.k, 3))
