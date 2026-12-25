"""see.py id out.jpg shots width [mode]: a file of design/cars drawn with the modeller's own quick viewer (tool/design.py), straight from the numbers, without a mesh."""
import sys, os, types, warnings; warnings.filterwarnings('ignore'); H = os.path.dirname(os.path.abspath(__file__)); S = H+'/../kit2/src'; sys.path[:0] = [S]
import presets; id, *a = sys.argv[1:]; n = dict(presets=presets); exec(open(f'{H}/../cars/{id}.py').read(), n)
m = types.ModuleType('params'); m.ID = id; m.SPEC = presets.merge(presets.BASE[n['CAR'].get('base', 'hatch')], n['CAR']); m.SPEC['sensors'] = []; m.WB = m.SPEC['wheelbase']; m.P = dict(wheelbase=m.WB, name=m.SPEC['name'], maker=m.SPEC['maker']); m.SW = 1.; m.warp_l = lambda l: l; m.warp_h = lambda l, h, cabin=False: h; sys.modules['params'] = m
f = H+'/../kit2/tool/design.py'; sys.argv = [f]+a; exec(compile(open(f).read(), f, 'exec'), {'__file__': f, '__name__': '__main__'})
