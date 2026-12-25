cd $APEX_WORK/hero4; ../.venv/bin/python - <<'P'
: "${APEX_WORK:?see blender/README.md}"
import numpy as np,pickle
z=np.load('out/tb.npz'); pickle.dump(dict(parts=[dict(name='base',mat='paint',V=z['V'],N=z['N'],T=z['T'],mirror=True,uv=None,src=None,group='body',soft=True)],wheels=[]),open('out/basev.pkl','wb'))
P
