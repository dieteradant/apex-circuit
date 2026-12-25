"""A plain .glb writer: nodes with meshes, one material per name, no pictures. Car space (x left, y backwards, z up) becomes glTF space (x left, y up, z forwards)."""
import json, struct, numpy as np
turn = lambda V: np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1).astype(np.float32)
class Glb:
    def __init__(s): s.j = dict(asset=dict(version='2.0', generator='hero4/src/pack.py'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[]); s.bin = []; s.at = 0; s.m = {}
    def acc(s, a, kind, target):
        b = a.tobytes(); b += b'\0'*(-len(b) % 4); s.j['bufferViews'].append(dict(buffer=0, byteOffset=s.at, byteLength=len(b), target=target)); s.bin.append(b); s.at += len(b); q = dict(bufferView=len(s.j['bufferViews'])-1, componentType={np.dtype('float32'): 5126, np.dtype('uint32'): 5125}[a.dtype], count=len(a) if kind != 'SCALAR' else a.size, type=kind)
        if kind == 'VEC3' and target == 34962: q.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        s.j['accessors'].append(q); return len(s.j['accessors'])-1
    def material(s, name, col, rough, metal, glow=None):
        if name not in s.m: s.m[name] = len(s.m); q = dict(name=name, doubleSided=False, pbrMetallicRoughness=dict(baseColorFactor=[*map(float, col), 1.], roughnessFactor=float(rough), metallicFactor=float(metal))); glow and q.update(emissiveFactor=[float(min(1, v)) for v in glow]); s.j['materials'].append(q)
        return s.m[name]
    def mesh(s, name, V, N, T, uv, ao, mat):
        at = dict(POSITION=s.acc(turn(V), 'VEC3', 34962), NORMAL=s.acc(turn(N), 'VEC3', 34962))
        at['TEXCOORD_0'] = s.acc((np.zeros((len(V), 2)) if uv is None else uv).astype(np.float32), 'VEC2', 34962); at['TEXCOORD_1'] = s.acc(np.stack([ao, 0*ao], 1).astype(np.float32), 'VEC2', 34962)
        s.j['meshes'].append(dict(name=name, primitives=[dict(attributes=at, indices=s.acc(T.astype(np.uint32).ravel(), 'SCALAR', 34963), material=mat)])); return len(s.j['meshes'])-1
    def node(s, name, mesh=None, parent=None, **k):
        q = dict(name=name, **k); mesh is not None and q.update(mesh=mesh); s.j['nodes'].append(q); i = len(s.j['nodes'])-1; (s.j['scenes'][0]['nodes'] if parent is None else s.j['nodes'][parent].setdefault('children', [])).append(i); return i
    def save(s, path, extras):
        s.j['extras'] = extras; s.j['buffers'] = [dict(byteLength=s.at)]; t = json.dumps(s.j).encode(); t += b' '*(-len(t) % 4); b = b''.join(s.bin); open(path, 'wb').write(struct.pack('<4sIIII', b'glTF', 2, 28+len(t)+len(b), len(t), 0x4e4f534a)+t+struct.pack('<II', len(b), 0x004e4942)+b); return 28+len(t)+len(b)
