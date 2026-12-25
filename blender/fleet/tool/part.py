"""part.py level module.function ... : builds single trims on the bare form, quick check for errors (about 20 s). CAR as always"""
import sys, os, time; D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D+'/../src'); import skin, panels, traceback; from params import *; import trims
U = skin.Skin(); k = panels.Kit(level=int(sys.argv[1])); k.U = U; k.c = panels.Lines(U)
for n in sys.argv[2:]:
    a = len(k.parts)
    try: getattr(trims, n)(k, U.F.p); print(n, 'ok', sum(len(q['T']) for q in k.parts[a:]))
    except Exception: traceback.print_exc()
