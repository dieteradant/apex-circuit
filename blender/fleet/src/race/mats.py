"""Materials exactly as they are exported. Small parts share palettes; carbon, plastic grain, flakes and grille mesh are small tiles."""
import os, bpy, numpy as np
PAINT = dict(dark=((.006, .022, .050), .75, .32), white=((.66, .67, .67), 0, .40), red=((.42, .004, .006), .45, .36), grey=((.16, .16, .165), 0, .30), orange=((.72, .13, .004), .25, .36), green=((.010, .085, .040), .6, .34))
# palette: name -> colour, roughness, metallic, glow
PAL = dict(
 trim=dict(trim=((.016, .016, .0165), .55, 0, 0), gloss=((.006, .006, .0065), .10, 0, 0), metal=((.56, .55, .54), .24, 1, 0), cast=((.24, .24, .245), .42, 1, 0), chrome=((.86, .86, .88), .06, 1, 0), disc=((.30, .29, .28), .36, 1, 0), rim=((.050, .051, .055), .30, .85, 0), cut=((.62, .62, .63), .22, 1, 0), machined=((.62, .62, .63), .20, 1, 0), stripe=((.80, .165, .004), .35, 0, 0), nut=((.55, .055, .006), .30, .8, 0), nutring=((.10, .10, .105), .35, 1, 0), caliper=((.78, .30, .004), .28, 0, 0), red=((.50, .010, .008), .40, 0, 0), plate=((.75, .75, .73), .45, 0, 0), soot=((.010, .010, .010), .85, 0, 0), heat1=((.42, .27, .13), .28, 1, 0), heat2=((.20, .19, .33), .30, 1, 0), radiator=((.030, .030, .031), .55, .5, 0), amber=((.60, .17, .0), .15, 0, 0)),
 lamp=dict(lamp=((.9, .93, 1), .3, 0, 9.), lamp_dim=((.8, .84, .9), .3, 0, 3.2), tail=((.42, .004, .003), .25, 0, 2.6), tail_dim=((.42, .006, .004), .25, 0, 1.2), redlens=((.30, .004, .003), .10, 0, .10)),
 interior=dict(interior=((.012, .012, .012), .80, 0, 0), suede=((.030, .030, .032), .92, 0, 0), liner=((.016, .016, .016), .85, 0, 0), cage=((.055, .056, .060), .42, 0, 0), suit=((.030, .045, .110), .85, 0, 0), helmet=((.72, .72, .71), .16, 0, 0), screen=((.006, .012, .018), .15, 0, .30)))
GLOW = dict(lamp=(.90, .95, 1), lamp_dim=(.90, .95, 1), tail=(1, .016, .006), tail_dim=(1, .016, .006), redlens=(1, .02, .01), screen=(.25, .6, 1.))
JOIN = {k: g for g, d in PAL.items() for k in d}
KEYS = {g: list(d) for g, d in PAL.items()}; NP = 24
def image(name, px, col=True):
    h, w = px.shape[:2]; a = px.shape[2] == 4; im = bpy.data.images.new(name, w, h, alpha=a, float_buffer=False); im.colorspace_settings.name = 'sRGB' if col else 'Non-Color'; q = np.ones((h, w, 4), np.float32); q[..., :px.shape[2]] = px
    if col: q[..., :3] = np.where(q[..., :3] <= .0031308, q[..., :3]*12.92, 1.055*np.maximum(q[..., :3], 1e-9)**(1/2.4)-.055)
    im.pixels.foreach_set(q.ravel()); im.pack(); return im
def bump(z, k): dx = (np.roll(z, -1, 1)-np.roll(z, 1, 1))*k; dy = (np.roll(z, -1, 0)-np.roll(z, 1, 0))*k; n = np.stack([-dx, -dy, np.ones_like(z)], -1); n /= np.linalg.norm(n, axis=2, keepdims=True); return n*.5+.5
def smoothnoise(n, cut, seed, pw=0):
    g = np.random.default_rng(seed); f = np.fft.fft2(g.normal(size=(n, n))); k = np.hypot(*np.meshgrid(np.fft.fftfreq(n)*n, np.fft.fftfreq(n)*n)); f *= np.exp(-(k/cut)**2)*(k > cut*.25); z = np.fft.ifft2(f).real; return z/z.std()
def carbon(n=256, tows=8):
    """2/2 twill: one tile holds 8 x 8 tows"""
    y, x = np.meshgrid(np.arange(n), np.arange(n), indexing='ij'); s = n//tows; i, j = x//s, y//s; warp = ((i+j) % 4) < 2; u, v = (x % s+.5)/s, (y % s+.5)/s; across = np.where(warp, u, v); along = np.where(warp, v, u); z = np.sin(np.pi*across)**.7*.9+.25*np.sin(np.pi*along); fib = np.sin(across*np.pi*14)*.05; col = np.where(warp, .021, .012)*(.6+.55*np.sin(np.pi*across)); return np.repeat(col[..., None], 3, 2), bump((z+fib).astype(np.float32), 1.6), np.where(warp, .36, .48)
def hexmesh(n=256):
    """grille: a tile of 2 x (rounded to sqrt 3) cells; alpha outside the wires is zero"""
    y, x = np.meshgrid((np.arange(n)+.5)/n, (np.arange(n)+.5)/n, indexing='ij'); X, Y = x*4, y*4*np.sqrt(3)/1.7320508*1.0; best = np.full((n, n), 9.); sec = best.copy()
    for i in range(-1, 6):
        for j in range(-1, 6): cx, cy = i+(.5 if j % 2 else 0), j*1.0; d = np.sqrt((X-cx)**2+((Y-cy)*.92)**2); sec = np.minimum(sec, np.maximum(d, best)); best = np.minimum(best, d)
    e = (sec-best)/2; a = np.clip((.105-e)*22+.5, 0, 1); z = np.sqrt(np.clip(1-(e/.115)**2, 0, 1)); return np.concatenate([np.full((n, n, 3), .014), a[..., None]], 2), bump(z.astype(np.float32), 7.)
def radiator(n=128): y, x = np.meshgrid(np.arange(n)/n, np.arange(n)/n, indexing='ij'); t = np.abs((y*4) % 1-.5) < .16; f = .5+.5*np.sin(2*np.pi*(x*24)+np.where((y*4) % 1 > .5, np.pi, 0)); c = np.where(t, .060, .008+.030*f); return np.repeat(c[..., None], 3, 2)
def raster(*a): import decal; return decal.raster(*a)
def tyretex(lib, W=4096, H=512):
    """slick: outer side wall with printed letters and fine moulded rings, scrubbed tread, plain inner side wall"""
    from wheels import VSPLIT; u, v = np.meshgrid((np.arange(W)+.5)/W, (np.arange(H)+.5)/H); a, b = VSPLIT; z = np.zeros((H, W), np.float32); col = np.repeat(np.full((H, W, 1), .0085, np.float32), 3, 2); ro = np.full((H, W), .62, np.float32); g = np.random.default_rng(5)
    for c, w, k in ((.055, .010, 1.), (.105, .004, .7), (.90, .006, .5)): z += k*np.exp(-((v/a-c)/w)**2)*(v < a)
    m = (v > a*.12) & (v < a*.20); z += m*.18*np.sin(v*H*1.5)
    def soft(n, cx, cy): f = np.fft.fft2(g.normal(size=(H, W))); fy, fx = np.meshgrid(np.fft.fftfreq(H)*H, np.fft.fftfreq(W)*W, indexing='ij'); q = np.fft.ifft2(f*np.exp(-(fx/cx)**2-(fy/cy)**2)).real; return (q/q.std()).astype(np.float32)
    t = np.clip((v-a+.025)/.02, 0, 1)*np.clip((b+.01-v)/.02, 0, 1); streak = soft(0, 26, 160); grain = soft(0, 900, 230); pick = np.clip(soft(0, 500, 70)-1.55, 0, 1)*np.exp(-((v-a-.012)/.030)**2)*1.6
    col += (t*(.0090+.0035*streak*.5+.0022*grain))[..., None]*np.array([1, .97, .93]); ro += t*.20; z += t*grain*.10+pick*1.2; col = np.maximum(col, .003); dust = np.clip(.5+soft(0, 9, 12)*.35, 0, 1)*(1-t)*np.exp(-((v/a-.10)/.16)**2); col += (dust*.010)[..., None]*np.array([1, .86, .70])
    ring = np.exp(-(np.maximum(np.abs(v/a-.90)-.0085, 0)/.0025)**2)*(v < a); yc = np.array([.62, .42, .012]); col = col*(1-ring[..., None]*.9)+yc*ring[..., None]*.9
    def put(txt, y0, y1, k, off, c, w_m, raised=.5):
        y0, y1 = int(H*a*y0), int(H*a*y1); h = y1-y0; import decal; w = int(W*w_m); M_ = decal.word(txt, w, h, .96, 0, 1.06, 3)[:, ::-1]
        for q in range(k): x0 = int(W*((q+off)/k)-w/2); cx = (np.arange(w)+x0) % W; wear = np.clip(1.12-.22*np.abs(grain[y0:y1][:, cx]), 0, 1); A = (M_*wear)[..., None]; col[y0:y1, cx] = col[y0:y1, cx]*(1-A)+np.array(c)*A; z[y0:y1, cx] += M_*raised
    put('TORVANI', .46, .76, 2, .5, (.74, .73, .70), .205); put('CORSA SLICK', .50, .70, 2, 1., yc, .150); put('RACING USE ONLY   NOT FOR HIGHWAY SERVICE   18 INCH', .27, .345, 3, .8, (.035, .035, .035), .20, .7)
    dx = (np.roll(z, -1, 1)-np.roll(z, 1, 1))*.55; dy = np.gradient(z, axis=0)*.55; n = np.stack([-dx, -dy, np.ones_like(z)], -1); n /= np.linalg.norm(n, axis=2, keepdims=True); return n*.5+.5, col, ro
def materials(tex, scale):
    """tex: pictures of the painted skin (colour, normal, orm); scale: strength the baked normals were stored with"""
    import lib; M = {}
    def m(n, col=(.5, .5, .5), rough=.5, metal=0, coat=0, cr=.02, ior=1.5, trans=0):
        x = bpy.data.materials.new(n); x.use_nodes = True; b = x.node_tree.nodes['Principled BSDF']; I = b.inputs; I['Base Color'].default_value = (*col, 1); I['Roughness'].default_value = rough; I['Metallic'].default_value = metal; I['Coat Weight'].default_value = coat; I['Coat Roughness'].default_value = cr; I['IOR'].default_value = ior; I['Transmission Weight'].default_value = trans; x.use_backface_culling = False; M[n] = x; return x.node_tree, b
    ng = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); ng.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat'); ng.nodes.new('NodeGroupInput'); ramp = image('occlusion_ramp', np.repeat(np.linspace(0, 1, 256)[None, :, None], 4, 0).repeat(3, 2), False)
    def tx(t, im, uv='uv', near=False): n = t.nodes.new('ShaderNodeTexImage'); n.image = im; n.interpolation = 'Closest' if near else 'Linear'; n.extension = 'EXTEND' if uv == 'ao' else 'REPEAT'; q = t.nodes.new('ShaderNodeUVMap'); q.uv_map = uv; t.links.new(q.outputs[0], n.inputs[0]); return n
    def nrm(t, b, im, s=1., socks=('Normal',)):
        q = t.nodes.new('ShaderNodeNormalMap'); q.uv_map = 'uv'; q.inputs['Strength'].default_value = s; t.links.new(tx(t, im).outputs[0], q.inputs['Color']); [t.links.new(q.outputs[0], b.inputs[k]) for k in socks]
    def orm(t, b, im, near=False, occ=False):
        n = tx(t, im, near=near); s = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(n.outputs[0], s.inputs[0]); t.links.new(s.outputs[1], b.inputs['Roughness']); t.links.new(s.outputs[2], b.inputs['Metallic'])
        if occ: g = t.nodes.new('ShaderNodeGroup'); g.node_tree = ng; t.links.new(s.outputs[0], g.inputs[0])
    t, b = m('paint', coat=1., cr=.015); t.links.new(tx(t, tex['colour']).outputs[0], b.inputs['Base Color']); nrm(t, b, tex['normal'], scale, ('Normal', 'Coat Normal')); orm(t, b, tex['orm'], occ=True); M['paint'].use_backface_culling = True
    m('glass', (.66, .70, .69), .0, 0, 1., cr=0, ior=1.01, trans=1); cc, cn, cr_ = carbon(); t, b = m('carbon', rough=.42, coat=1., cr=.06); t.links.new(tx(t, image('carbon_colour', cc)).outputs[0], b.inputs['Base Color']); nrm(t, b, image('carbon_normal', cn, False), .7)
    hx, hn = hexmesh(); t, b = m('mesh', rough=.45, metal=.0); n = tx(t, image('mesh_cutout', hx)); t.links.new(n.outputs[0], b.inputs['Base Color']); g = t.nodes.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .5; t.links.new(n.outputs[1], g.inputs[0]); t.links.new(g.outputs[0], b.inputs['Alpha']); nrm(t, b, image('mesh_normal', hn, False), 1.)
    nm, co, ro = tyretex(lib); t, b = m('rubber', rough=.7); t.links.new(tx(t, image('tyre_colour', co)).outputs[0], b.inputs['Base Color']); nrm(t, b, image('tyre_normal', nm, False), 1.); orm(t, b, image('tyre_surface', np.stack([np.ones_like(ro), ro[:], 0*ro], -1)[::2, ::2], False))
    for g, d in PAL.items():
        a, r, e = [np.zeros((4, NP*4, 3)) for _ in range(3)]
        for i, (k, (col, ro_, me_, gl)) in enumerate(d.items()): q = slice(i*4, i*4+4); a[:, q] = col; r[:, q] = (1, ro_, me_); e[:, q] = np.array(GLOW.get(k, (0, 0, 0)))*gl/9
        t, b = m(g); t.links.new(tx(t, image(g+'_colour', a), near=True).outputs[0], b.inputs['Base Color']); orm(t, b, image(g+'_surface', r, False), True)
        if e.any(): t.links.new(tx(t, image(g+'_glow', e), near=True).outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 9
    for k, x in M.items():
        if k in ('paint', 'glass'): continue
        t = x.node_tree; g = t.nodes.new('ShaderNodeGroup'); g.node_tree = ng; n = tx(t, ramp, 'ao'); sp = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(n.outputs[0], sp.inputs[0]); t.links.new(sp.outputs[0], g.inputs[0])
    return M
