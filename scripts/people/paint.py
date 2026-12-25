"""Materials. Final colour = picture x tint of the part, so that one figure gives many looks. ids: 0 fixed, 1 top, 2 bottom, 3 skin, 4 hair, 5 shoes, 6 accent (cap, scarf, umbrella, trim)."""
from lib import *
TOP, BOT, SKIN, HAIR, SHOE, ACC = 1, 2, 3, 4, 5, 6
class N:
    """Shader arithmetic written as ordinary formulas."""
    t = None
    def __init__(s, sock): s.s = sock
    @staticmethod
    def m(op, *a, clamp=False):
        n = N.t.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
        for i, q in enumerate(a):
            if isinstance(q, N): N.t.links.new(q.s, n.inputs[i])
            else: n.inputs[i].default_value = q
        return N(n.outputs[0])
    def __add__(a, b): return N.m('ADD', a, b)
    __radd__ = __add__
    def __sub__(a, b): return N.m('SUBTRACT', a, b)
    def __rsub__(a, b): return N.m('SUBTRACT', b, a)
    def __mul__(a, b): return N.m('MULTIPLY', a, b)
    __rmul__ = __mul__
    def __truediv__(a, b): return N.m('DIVIDE', a, b)
    def __pow__(a, b): return N.m('POWER', a, b)
def ab(a): return N.m('ABSOLUTE', a)
def lo(a, b): return N.m('MINIMUM', a, b)
def hi(a, b): return N.m('MAXIMUM', a, b)
def ramp(a, x0, x1): return N.m('ADD', (a - x0) * (1 / (x1 - x0)), 0, clamp=True)
def within(a, x0, x1, e=.0015): return ramp(a, x0 - e, x0 + e) * (1 - ramp(a, x1 - e, x1 + e))
def line(a, x, w=.0025): return 1 - ramp(ab(a - x), w * .5, w)
def mix(a, b, k): return a * (1 - k) + b * k if isinstance(k, N) else a + (b - a) * k
def frac(a): return N.m('FRACT', a)
def noise(scale, detail=3, vec=None):
    n = N.t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail
    if vec: N.t.links.new(vec, n.inputs['Vector'])
    return N(n.outputs[0])

def picture(mhmat):
    r = {}; d = os.path.dirname(mhmat)
    if mhmat.endswith('.mhclo'):
        q = [l.split(None, 1)[1].strip() for l in open(mhmat, errors='ignore') if l.startswith('material ')]; mhmat = os.path.normpath(os.path.join(d, q[0])) if q else ''; d = os.path.dirname(mhmat)
        if not os.path.isfile(mhmat): return r
    for l in open(mhmat, errors='ignore'):
        q = l.split()
        if len(q) > 1 and q[0] in ('diffuseTexture', 'normalmapTexture', 'bumpmapTexture', 'aomapTexture'):
            f = os.path.join(d, ' '.join(q[1:]))
            if os.path.exists(f): r[q[0]] = f
    return r
def meantone(img, o):
    """Median brightness of a picture where the mesh uses it."""
    w, h = img.size; px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(h, w, 4); uv = np.empty(len(o.data.loops) * 2, np.float32); o.data.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2) % 1; c = px[(uv[:, 1] * (h - 1)).astype(int), (uv[:, 0] * (w - 1)).astype(int)]; c = c[c[:, 3] > .5] if (c[:, 3] > .5).any() else c; return np.median(c[:, :3], 0)
def paint(o, ident, tint, files=None, mode='lum', gain=.72, gamma=1.0, rough=.85, pattern=None, bump=None, alpha=False, metal=0, nstr=1.0, spec=.35):
    """mode: lum = brightness of the picture round a common middle; raw = picture as it is; flat = no picture. pattern(x, y, z, v) -> brightness (N) or three of them, in rest coordinates."""
    remember(o); files = files or {}; mt = bpy.data.materials.new(o.name); mt.use_nodes = True; t = mt.node_tree; N.t = t; pr = t.nodes['Principled BSDF']; pr.inputs['Roughness'].default_value = rough; pr.inputs['Metallic'].default_value = metal; pr.inputs['Specular IOR Level'].default_value = spec
    rgb = None; img = None; al = None
    if mode != 'flat' and 'diffuseTexture' in files:
        img = bpy.data.images.load(files['diffuseTexture'], check_existing=True); n = t.nodes.new('ShaderNodeTexImage'); n.image = img
        if alpha: al = N(n.outputs['Alpha'])
        if mode == 'raw': rgb = n.outputs['Color']
        else: q = t.nodes.new('ShaderNodeRGBToBW'); t.links.new(n.outputs['Color'], q.inputs[0]); lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); md = float(lin(meantone(img, o)) @ [.2126, .7152, .0722]); val = lo((N(q.outputs[0]) / max(md, .004)) ** gamma * gain, .98)
    if mode == 'flat' or 'diffuseTexture' not in files: val = N.m('ADD', gain, 0)
    if rgb is None and mode == 'raw': rgb = val.s
    at = t.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'rest'; sp = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(at.outputs['Vector'], sp.inputs[0]); x, y, z = (N(sp.outputs[i]) for i in range(3)); out = None
    if mode != 'raw': out = [val] * 3
    if pattern:
        r = pattern(x, y, z, val if mode != 'raw' else None); out = list(r) if isinstance(r, (list, tuple)) else [r] * 3
    if out: c = t.nodes.new('ShaderNodeCombineColor'); [t.links.new(q.s, c.inputs[i]) if isinstance(q, N) else setattr(c.inputs[i], 'default_value', q) for i, q in enumerate(out)]; rgb = c.outputs[0]
    mu = t.nodes.new('ShaderNodeMix'); mu.data_type = 'RGBA'; mu.blend_type = 'MULTIPLY'; mu.inputs['Factor'].default_value = 1; t.links.new(rgb, mu.inputs[6]); mu.inputs[7].default_value = (*tint, 1); mu.name = 'TINT'; mu.label = 'TINT'; t.links.new(mu.outputs[2], pr.inputs['Base Color'])
    nm = None
    if 'normalmapTexture' in files:
        i2 = bpy.data.images.load(files['normalmapTexture'], check_existing=True); i2.colorspace_settings.name = 'Non-Color'; n = t.nodes.new('ShaderNodeTexImage'); n.image = i2; nm = t.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = nstr; t.links.new(n.outputs[0], nm.inputs['Color'])
    if bump:
        b = t.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = 1; b.inputs['Distance'].default_value = 1; t.links.new(bump(x, y, z).s, b.inputs['Height'])
        if nm: t.links.new(nm.outputs[0], b.inputs['Normal'])
        nm = b
    if nm: t.links.new(nm.outputs[0], pr.inputs['Normal'])
    if al: t.links.new(al.s, pr.inputs['Alpha'])
    o.data.materials.clear(); o.data.materials.append(mt); 
    for p in o.data.polygons: p.material_index = 0
    o['id'] = ident; o['tint'] = list(tint); o['alpha'] = bool(alpha); o['rough'] = rough; return mt
def remember(o, k=1):
    """Keep the rest position (person's space, scaled to a body of normal height) for patterns."""
    if 'rest' in o.data.attributes: return
    a = o.data.attributes.new('rest', 'FLOAT_VECTOR', 'POINT'); co = np.array([v.co for v in o.data.vertices], np.float32); a.data.foreach_set('vector', (np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1) / k).ravel())
