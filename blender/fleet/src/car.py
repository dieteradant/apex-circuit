"""All parts of the car in order."""
import body, openings, trims, under, interior, wheels, time, traceback, os
from params import *
from paths import Y
def build(kit, U):
    t = time.time(); body.build(kit, U)
    for n, f in (('openings', openings.build), ('trims', trims.build), ('under', under.build), ('interior', interior.build), ('wheels', lambda k: [wheels.build(k, *a) for a in (('front', Y(0)), ('rear', Y(WB)))])):
        try: f(kit)
        except Exception:
            if not os.environ.get('LOOSE'): raise
            traceback.print_exc()
        print(n, round(time.time()-t), flush=True)
