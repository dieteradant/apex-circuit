"""close.py name:what ... close views of finished people: head, handL, handR, waist"""
import sys; sys.path.insert(0, __import__('os').path.expanduser('~/apex-render/people/src'))
from lib import *
import json
last = None
for a in sys.argv[sys.argv.index('--') + 1:]:
    n, w = a.split(':')
    if n != last: bpy.ops.wm.open_mainfile(filepath=HERE + f'/work/{n}.blend'); s = bpy.context.scene; daylight(s, (480, 480), 16); last = n
    k = json.loads(s['keys'])['at']; q = lambda b: V([k[b][i][3] for i in range(3)])
    c, d, l = {'head': (q('head') + V((0, -.03, .07)), 1.0, 85), 'handL': (q('finger3-1.L'), .8, 85), 'handR': (q('finger3-1.R'), .8, 85), 'waist': (q('root') + V((0, 0, .12)), 1.6, 60)}[w]
    camera(s, c + V((.35, -1, .12)).normalized() * d, c, l); shoot(s, HERE + f'/out/close-{n}-{w}.jpg')
