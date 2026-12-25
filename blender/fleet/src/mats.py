"""Materials exactly as they are exported. Small parts share palettes; carbon, plastic grain, flakes and grille mesh are small tiles."""
import os, bpy, numpy as np
PAINT = dict(dark=((.006, .022, .050), .75, .32), white=((.66, .67, .67), 0, .40), red=((.42, .004, .006), .45, .36), grey=((.16, .16, .165), 0, .30))
# palette: name -> colour, roughness, metallic, glow. The order is part of the file format (the game reads the place in the row): only add at the end, 16 at most
PAL = dict(
 metal=dict(metal=((.56, .55, .54), .24, 1, 0), disc=((.36, .35, .34), .34, 1, 0), chrome=((.86, .86, .88), .05, 1, 0), machined=((.62, .62, .63), .20, 1, 0), cast=((.30, .30, .30), .48, 1, 0), heat1=((.42, .27, .13), .26, 1, 0), heat2=((.20, .19, .33), .28, 1, 0), nut=((.26, .27, .29), .30, 1, 0), nutring=((.55, .015, .015), .28, 1, 0), silver=((.50, .51, .52), .30, .9, 0), gunmetal=((.12, .122, .128), .32, .85, 0), gold=((.52, .34, .10), .30, .9, 0)),
 detail=dict(caliper=((.55, .012, .010), .28, 0, 0), red=((.45, .008, .008), .42, 0, 0), redlens=((.30, .004, .003), .07, 0, .06), amber=((.62, .19, .0), .12, 0, .02), plate=((.75, .75, .73), .45, 0, 0), soot=((.012, .011, .010), .9, 0, 0), screen=((.006, .012, .018), .15, 0, .30), whitelens=((.60, .61, .62), .10, 0, 0), wheelwhite=((.70, .70, .69), .30, 0, 0)),
 interior=dict(interior=((.014, .014, .0145), .80, 0, 0), suede=((.040, .040, .043), .92, 0, 0), liner=((.016, .016, .016), .85, 0, 0), cage=((.30, .31, .33), .40, 0, 0), suit=((.045, .055, .080), .85, 0, 0), helmet=((.70, .70, .69), .18, 0, 0), cloth=((.070, .072, .078), .95, 0, 0), belt=((.018, .018, .019), .7, 0, 0), leather=((.020, .019, .019), .45, 0, 0), tan=((.30, .150, .060), .50, 0, 0), cream=((.55, .49, .38), .55, 0, 0), wood=((.16, .060, .018), .22, 0, 0), redhide=((.22, .012, .012), .50, 0, 0), blue=((.035, .055, .110), .90, 0, 0), light=((.42, .42, .41), .85, 0, 0)))
JOIN = {k: g for g, d in PAL.items() for k in d}
KEYS = {g: list(d) for g, d in PAL.items()}; NP = 16
def image(name, px, col=True):
    h, w = px.shape[:2]; a = px.shape[2] == 4; im = bpy.data.images.new(name, w, h, alpha=a, float_buffer=False); im.colorspace_settings.name = 'sRGB' if col else 'Non-Color'; q = np.ones((h, w, 4), np.float32); q[..., :px.shape[2]] = px
    if col: q[..., :3] = np.where(q[..., :3] <= .0031308, q[..., :3]*12.92, 1.055*np.maximum(q[..., :3], 1e-9)**(1/2.4)-.055)
    im.pixels.foreach_set(q.ravel()); im.pack(); return im
def bump(z, k): dx = (np.roll(z, -1, 1)-np.roll(z, 1, 1))*k; dy = (np.roll(z, -1, 0)-np.roll(z, 1, 0))*k; n = np.stack([-dx, -dy, np.ones_like(z)], -1); n /= np.linalg.norm(n, axis=2, keepdims=True); return n*.5+.5
def smoothnoise(n, cut, seed, pw=0):
    g = np.random.default_rng(seed); f = np.fft.fft2(g.normal(size=(n, n))); k = np.hypot(*np.meshgrid(np.fft.fftfreq(n)*n, np.fft.fftfreq(n)*n)); f *= np.exp(-(k/cut)**2)*(k > cut*.25); z = np.fft.ifft2(f).real; return z/z.std()
def carbon(n=256, tows=8):
    """2/2 twill: one tile holds 8 x 8 tows"""
    y, x = np.meshgrid(np.arange(n), np.arange(n), indexing='ij'); s = n//tows; i, j = x//s, y//s; warp = ((i+j) % 4) < 2; u, v = (x % s+.5)/s, (y % s+.5)/s; across = np.where(warp, u, v); along = np.where(warp, v, u); z = np.sin(np.pi*across)**.7*.9+.25*np.sin(np.pi*along); fib = np.sin(across*np.pi*14)*.05; col = np.where(warp, .024, .010)*(.6+.55*np.sin(np.pi*across)); return np.repeat(col[..., None], 3, 2), bump((z+fib).astype(np.float32), 1.6), np.where(warp, .36, .48)
def hexmesh(n=256):
    """grille: a tile of 2 x (rounded to sqrt 3) cells; alpha outside the wires is zero"""
    y, x = np.meshgrid((np.arange(n)+.5)/n, (np.arange(n)+.5)/n, indexing='ij'); X, Y = x*4, y*4*np.sqrt(3)/1.7320508*1.0; best = np.full((n, n), 9.); sec = best.copy()
    for i in range(-1, 6):
        for j in range(-1, 6): cx, cy = i+(.5 if j % 2 else 0), j*1.0; d = np.sqrt((X-cx)**2+((Y-cy)*.92)**2); sec = np.minimum(sec, np.maximum(d, best)); best = np.minimum(best, d)
    e = (sec-best)/2; a = np.clip((.105-e)*22+.5, 0, 1); z = np.sqrt(np.clip(1-(e/.115)**2, 0, 1)); return np.concatenate([np.full((n, n, 3), .014), a[..., None]], 2), bump(z.astype(np.float32), 7.)
def radiator(n=128): y, x = np.meshgrid(np.arange(n)/n, np.arange(n)/n, indexing='ij'); t = np.abs((y*4) % 1-.5) < .16; f = .5+.5*np.sin(2*np.pi*(x*24)+np.where((y*4) % 1 > .5, np.pi, 0)); c = np.where(t, .060, .008+.030*f); return np.repeat(c[..., None], 3, 2)
def raster(g, w, h, view):
    """flat letters to a picture"""
    V, T = g[0], g[2]; x0, y0, x1, y1 = view; P = np.c_[(V[:, 0]-x0)/(x1-x0)*w, (V[:, 1]-y0)/(y1-y0)*h]; im = np.zeros((h*3, w*3), np.float32)
    for a, b, c in P[T]*3:
        lo, hi = np.floor(np.minimum(np.minimum(a, b), c)).astype(int), np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)+1; lo = np.maximum(lo, 0); hi = np.minimum(hi, [w*3, h*3])
        if (hi <= lo).any(): continue
        x, y = np.meshgrid(np.arange(lo[0], hi[0])+.5, np.arange(lo[1], hi[1])+.5); e = lambda p, q: (q[0]-p[0])*(y-p[1])-(q[1]-p[1])*(x-p[0]); u, v, z = e(a, b), e(b, c), e(c, a); im[lo[1]:hi[1], lo[0]:hi[0]] = np.maximum(im[lo[1]:hi[1], lo[0]:hi[0]], ((u >= 0) & (v >= 0) & (z >= 0)) | ((u <= 0) & (v <= 0) & (z <= 0)))
    return im.reshape(h, 3, w, 3).mean((1, 3))
def tyretex(lib, W=4096, H=512):
    """relief of tread and side wall round the tyre, as normal map and colour; v follows the section of the tyre"""
    u, v = np.meshgrid((np.arange(W)+.5)/W, (np.arange(H)+.5)/H); z = np.zeros((H, W), np.float32); col = np.full((H, W), .0075, np.float32); m = np.minimum(v, 1-v); ph = lambda n, sl: (u*n+(m-.3)*sl) % 1; s = lambda a, b, x: np.clip((x-a)/(b-a), 0, 1); T0 = .262
    tread = s(T0-.012, T0, m); slot = (np.abs(ph(56, 7)-.5) < .070) & (m > T0-.004) & (m < .335); fine_ = (np.abs(ph(112, -9)-.5) < .045) & (m > .375) & (m < .425); z[slot] -= 1.1; z[fine_] -= .6; col += tread*.0065*(1-slot); blocks = (np.abs(ph(56, 0)-.5) < .10) & (m > .222) & (m < T0-.012); z[blocks] -= .5; z[np.abs(m-.425) < .009] -= 1.1; z[np.abs(m-.337) < .004] = 0
    rib = s(.140, .146, m)*(1-s(.206, .212, m)); z += rib*.22*np.sin(m*H*1.15); ring = np.exp(-((m-.128)/.0022)**2)+np.exp(-((m-.214)/.0022)**2); z += ring*.6
    def put(txt, a, b, size, k, bright):
        g = lib.text(txt, 1, .001, spacing=1.06, side=False); lo, hi = g[0].min(0), g[0].max(0); y0, y1 = int(H*a), int(H*b); h = y1-y0; span = (hi[0]-lo[0])/(hi[1]-lo[1])*h*size; w = int(span); t = raster(g, w, h, (lo[0], lo[1]-.02, hi[0], hi[1]+.02))[:, ::-1]
        for q in range(k): x0 = int(W*(q+.5)/k-w/2); c = (np.arange(w)+x0) % W; z[y0:y1, c] += t*1.0-rib[y0:y1, c]*.0; col[y0:y1, c] += t*bright; z[H-y1:H-y0, c] += t[::-1, ::-1]*1.0
    q = SPEC['wheels']['front']; side_ = SPEC['r']-q['rim']; size = f"{round((q['width']*1000-5)/10)*10+5}/{round(side_/q['width']*20)*5} R{round((q['rim']-.006)*2/.0254)}   TUBELESS   RADIAL"; put('TORVANI', .150, .200, 5.6, 2, .010); put(size, .102, .118, 5.6, 3, .003); z = np.clip(z, -1.2, 1.4)
    dx = (np.roll(z, -1, 1)-np.roll(z, 1, 1))*.9; dy = np.gradient(z, axis=0)*1.7; n = np.stack([-dx, -dy, np.ones_like(z)], -1); n /= np.linalg.norm(n, axis=2, keepdims=True); return n*.5+.5, np.repeat(np.maximum(col, .004)[..., None], 3, 2)
def linear(h): return tuple((lambda v: v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4)(int(h[i:i+2], 16)/255) for i in (1, 3, 5))
def paint(k): return PAINT[k] if k in PAINT else (linear(k), .35 if min(linear(k)) < .5 else 0, .36)
def materials(colour, spec):
    """colour: '#rrggbb' or a name from PAINT"""
    global SPEC; SPEC = spec; import lib; c, me, ro = paint(colour); M = {}
    def m(n, col=(.5, .5, .5), rough=.5, metal=0, coat=0, emit=None, power=0, cr=.02, ior=1.5, trans=0):
        x = bpy.data.materials.new(n); x.use_nodes = True; b = x.node_tree.nodes['Principled BSDF']; I = b.inputs; I['Base Color'].default_value = (*col, 1); I['Roughness'].default_value = rough; I['Metallic'].default_value = metal; I['Coat Weight'].default_value = coat; I['Coat Roughness'].default_value = cr; I['IOR'].default_value = ior; I['Transmission Weight'].default_value = trans
        if emit: I['Emission Color'].default_value = (*emit, 1); I['Emission Strength'].default_value = power
        x.use_backface_culling = False; M[n] = x; return x.node_tree, b
    ng = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); ng.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat'); ng.nodes.new('NodeGroupInput'); ramp = image('occlusion_ramp', np.repeat(np.linspace(0, 1, 256)[None, :, None], 4, 0).repeat(3, 2), False)
    def tx(t, im, uv='uv', near=False): n = t.nodes.new('ShaderNodeTexImage'); n.image = im; n.interpolation = 'Closest' if near else 'Linear'; n.extension = 'EXTEND' if uv == 'ao' else 'REPEAT'; q = t.nodes.new('ShaderNodeUVMap'); q.uv_map = uv; t.links.new(q.outputs[0], n.inputs[0]); return n
    def nrm(t, b, im, s=1., sock='Normal'): q = t.nodes.new('ShaderNodeNormalMap'); q.uv_map = 'uv'; q.inputs['Strength'].default_value = s; t.links.new(tx(t, im).outputs[0], q.inputs['Color']); t.links.new(q.outputs[0], b.inputs[sock])
    fl = np.random.default_rng(3).normal(size=(256, 256, 2)); fl = np.concatenate([fl*.10, np.ones((256, 256, 1))], 2); fl /= np.linalg.norm(fl, axis=2, keepdims=True); flakes = image('paint_flakes', fl*.5+.5, False); peel = image('paint_peel', bump(smoothnoise(256, 26, 5).astype(np.float32), .010), False); cc, cn, cr_ = carbon(); hx, hn = hexmesh(); grain = image('plastic_grain', bump(smoothnoise(256, 60, 7).astype(np.float32), .06), False)
    t, b = m('paint', c, ro, me, 1., cr=.015); nrm(t, b, flakes, 1.); nrm(t, b, peel, 1., 'Coat Normal')
    m('glass', (.42, .47, .46), .0, 0, 1., cr=0, ior=1.01, trans=1); m('redglass', (.75, .035, .025), .0, 0, 1., cr=0, ior=1.01, trans=1); m('smoke', (.30, .30, .31), .0, 0, 1., cr=0, ior=1.01, trans=1); m('lens', (.95, .96, .97), .0, 0, 1., cr=0, ior=1.01, trans=1); m('gloss', (.006, .006, .0065), .10, 0, .6)
    t, b = m('trim', (.014, .014, .0145), .58); nrm(t, b, grain); t, b = m('carbon', rough=.50, coat=.45, cr=.22); t.links.new(tx(t, image('carbon_colour', cc)).outputs[0], b.inputs['Base Color']); nrm(t, b, image('carbon_normal', cn, False), .8)
    t, b = m('mesh', rough=.45, metal=.0); n = tx(t, image('mesh_cutout', hx)); t.links.new(n.outputs[0], b.inputs['Base Color']); g = t.nodes.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .5; t.links.new(n.outputs[1], g.inputs[0]); t.links.new(g.outputs[0], b.inputs['Alpha']); nrm(t, b, image('mesh_normal', hn, False), 1.)
    t, b = m('radiator', rough=.6, metal=.4); t.links.new(tx(t, image('radiator_colour', radiator())).outputs[0], b.inputs['Base Color'])
    nm, co = tyretex(lib); t, b = m('rubber', rough=.74); t.links.new(tx(t, image('tyre_colour', co)).outputs[0], b.inputs['Base Color']); nrm(t, b, image('tyre_normal', nm, False), 1.)
    m('rim', spec['wheels'].get('colour', (.028, .029, .032)), .34, .7, .35, cr=.12); m('lamp', (.9, .93, 1), .3, emit=(.90, .95, 1), power=9); m('tail', (.35, .0, .0), .25, emit=(1, .012, .004), power=3.0)
    for g, d in PAL.items():
        a, r, e = [np.zeros((4, NP*4, 3)) for _ in range(3)]
        for i, (k, (col, ro_, me_, gl)) in enumerate(d.items()): q = slice(i*4, i*4+4); a[:, q] = col; r[:, q] = (1, ro_, me_); e[:, q] = np.array(col if k != 'screen' else (.25, .6, 1.))*gl
        t, b = m(g); t.links.new(tx(t, image(g+'_colour', a), near=True).outputs[0], b.inputs['Base Color']); n = tx(t, image(g+'_surface', r, False), near=True); s = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(n.outputs[0], s.inputs[0]); t.links.new(s.outputs[1], b.inputs['Roughness']); t.links.new(s.outputs[2], b.inputs['Metallic'])
        if e.any(): t.links.new(tx(t, image(g+'_glow', e), near=True).outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1
    for k, x in M.items():
        if k in ('glass', 'lens', 'redglass', 'smoke'): continue
        t = x.node_tree; g = t.nodes.new('ShaderNodeGroup'); g.node_tree = ng; n = tx(t, ramp, 'ao'); sp = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(n.outputs[0], sp.inputs[0]); t.links.new(sp.outputs[0], g.inputs[0]); x.use_backface_culling = k in ('paint',)
    return M
