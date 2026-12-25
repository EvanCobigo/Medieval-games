"""PROTOTYPE - NOT FOR PRODUCTION
Bakes the hall's light with Cycles (CPU). Two light sets are kept apart so the game can balance them:
  A  the slit windows and the sky in the oculus      B  only the bounce of the key: the floor it lights is an emitter, the lamp itself is absent
Values are irradiance in three.js units (baked DIFFUSE without colour, times pi; see hall_calib.py).
  python hall_bake.py light  <out> <scale> <spp>      E on the macro normal, both sets          -> <out>/lm_A.npy lm_B.npy
  python hall_bake.py dir    <out> <scale> <spp>      E on three tilted normals of the mix      -> <out>/dir_0..2.npy
  python hall_bake.py probes <out> <spp>              irradiance round every witness, both sets -> <out>/probes.npz
  python hall_bake.py env    <out> <spp>              512 x 256 equirect at 1.2 m, both sets     -> <out>/env_A.npy env_B.npy
Everything runs with 2 threads; long runs go to the background with a log."""
import json, os, sys, time; from hall_scene import *
FILL = 4.                                               # how strong set A is mixed with B where only the sum is baked
def key_irradiance(x, z):
    k = np.array(KEYL['pos']); ax = k / np.linalg.norm(k); d = np.stack([k[0] - x, np.full_like(x, k[1]), k[2] - z], -1); r = np.linalg.norm(d, axis=-1); c = d @ ax / r; e0, e1 = math.cos(KEYL['angle']), math.cos(KEYL['angle'] * (1 - KEYL['pen'])); t = np.clip((c - e0) / (e1 - e0), 0, 1); return KEYL['cd'] / r ** 2 * d[..., 1] / r * t * t * (3 - 2 * t)
def floor_glow(N=1024):
    """Radiance of the key-lit floor: albedo * E / pi, as an image over the square that holds the disc."""
    c = ((np.arange(N) + .5) / N * 2 - 1) * G.FR; x, z = np.meshgrid(c, c); r = np.hypot(x, z); al = np.full_like(r, ALB['floor'])
    for a, b in INLAY: al = np.where((r > a) & (r < b), ALB['inlay'], al)
    L = (al * key_irradiance(x, z) / math.pi)[..., None] * np.array(KEYL['color']); return L.astype(np.float32)
def floor_bake_mat(glow, img):
    im = bpy.data.images.new('glow', glow.shape[1], glow.shape[0], float_buffer=True, alpha=False); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.concatenate([glow[::-1], np.ones(glow.shape[:2] + (1,), np.float32)], -1).astype(np.float32).ravel()); im.update(); im.pack()
    def f(nt):
        d = nt.nodes.new('ShaderNodeBsdfDiffuse'); nt.links.new(rings_albedo(nt), d.inputs[0]); e = nt.nodes.new('ShaderNodeEmission'); t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; t.extension = 'EXTEND'; g = nt.nodes.new('ShaderNodeNewGeometry'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (.5, .5, 0); mp.inputs['Scale'].default_value = (.5 / G.FR, .5 / G.FR, 1)
        nt.links.new(g.outputs['Position'], mp.inputs[0]); nt.links.new(mp.outputs[0], t.inputs[0]); nt.links.new(t.outputs[0], e.inputs[0]); e.name = 'glow'; a = nt.nodes.new('ShaderNodeAddShader'); nt.links.new(d.outputs[0], a.inputs[0]); nt.links.new(e.outputs[0], a.inputs[1]); return a.outputs[0]
    return material('floorbake', f)
def witnesses():
    """Simple or simulated robes, whatever exists; they only block and bounce light here."""
    rob = diffuse('robe', .10); p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'work', 'robes.npz'); W2 = G.crowd(shapes=3); ms = []
    if os.path.exists(p):
        z = np.load(p); names = [str(s) for s in z['names']]
        shp = [(z[n + '_lowP'], z[n + '_lowT']) for n in names]; W2 = G.crowd(shapes=len(names))
    else: shp = [simple_robe()] * 3
    o = 0; P = []; T = []
    for w in W2:
        p0, t0 = shp[w['shape']]; q = place(p0, w); P.append(q); T.append(t0 + o); o += len(q)
    return mesh('crowd', dict(P=np.concatenate(P), T=np.concatenate(T)), rob, smooth=False), W2
def simple_robe():
    a = np.linspace(0, G.TAU, 17)[:-1]; n = 16; pr = [(0, .33), (.4, .29), (.9, .25), (1.25, .25), (1.42, .2), (1.5, .115), (1.62, .13), (1.74, .1), (1.8, .0)]; P = np.array([[(r * np.cos(t), y, r * .75 * np.sin(t)) for t in a] for y, r in pr]).reshape(-1, 3); T = np.array([[(i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n), (i * n + k, (i + 1) * n + (k + 1) % n, i * n + (k + 1) % n)] for i in range(8) for k in range(n)]).reshape(-1, 3); return P, T
def place(p, w):
    """A witness faces the centre (local +z), turned by w.turn, scaled s in height and s*w in girth; flip mirrors x."""
    th = facing(w); c, s = math.cos(th), math.sin(th); x = p[:, 0] * w['s'] * w['w'] * (-1 if w['flip'] else 1); z = p[:, 2] * w['s'] * w['w']; return np.c_[w['r'] * math.cos(w['a']) + x * c + z * s, w['y'] + p[:, 1] * w['s'], w['r'] * math.sin(w['a']) - x * s + z * c]
def facing(w): return math.atan2(-math.cos(w['a']), -math.sin(w['a'])) + w['turn']
def setup(threads=2, crowd=True, solid=True):
    sc = reset(threads); sc.cycles.max_bounces = 6; sc.cycles.diffuse_bounces = 5; sc.cycles.use_denoising = False; sc.render.use_persistent_data = True; sc.cycles.use_light_tree = True
    st = diffuse('stone', ALB['stone']); fl = floor_bake_mat(floor_glow(), None); pr = G.all_proxies(); fd = G.floor_disc(); n0 = len(pr['T']); m = G.join([pr, fd]); o = mesh('hall', m, st); o.data.materials.append(fl); mi = np.zeros(len(m['T']), np.int32); mi[n0:] = 1; o.data.polygons.foreach_set('material_index', mi); lm = lamps(sc, key=False); W2 = None
    if crowd: _, W2 = witnesses()
    return sc, o, (st, fl), lm, W2
def use(lm, mats, A, B2):
    """Switches the two light sets by strength."""
    for k, r in (('win', WINL['rad']), ('sky', SKY['rad'])): [setattr(n.inputs[1], 'default_value', r * A) for n in lm[k].data.materials[0].node_tree.nodes if n.type == 'EMISSION']
    mats[1].node_tree.nodes['glow'].inputs[1].default_value = B2
def target(mats, w, h):
    im = bpy.data.images.new('bk', w, h, float_buffer=True, alpha=False); im.colorspace_settings.name = 'Non-Color'
    for m in mats: t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; m.node_tree.nodes.active = t; t.select = True
    return im
def tilt(mats, v):
    """Shading normal of the receiving stone in the light map's own frame; None = the surface normal."""
    for m in mats:
        nt = m.node_tree; d = next(n for n in nt.nodes if n.type == 'BSDF_DIFFUSE'); nm = nt.nodes.get('tilt')
        if v is None:
            if nm: nt.nodes.remove(nm)
            continue
        if not nm: nm = nt.nodes.new('ShaderNodeNormalMap'); nm.name = 'tilt'; nm.uv_map = 'uv1'
        nm.inputs[1].default_value = tuple(.5 + .5 * x for x in v) + (1,); nt.links.new(nm.outputs[0], d.inputs['Normal'])
def do_bake(sc, o, im, spp):
    sc.cycles.samples = spp; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; o.data.uv_layers.active = o.data.uv_layers['uv1']; t = time.time()
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0, use_clear=True); a = np.zeros(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(im.size[1], im.size[0], 4)[::-1, :, :3] * math.pi; print('   baked', im.size[:], spp, 'spp', round(time.time() - t, 1), 's', 'mean', a.mean(), flush=True); return a.copy()
RNM = [(math.sqrt(2 / 3), 0, 1 / math.sqrt(3)), (-1 / math.sqrt(6), 1 / math.sqrt(2), 1 / math.sqrt(3)), (-1 / math.sqrt(6), -1 / math.sqrt(2), 1 / math.sqrt(3))]
DIRS = np.array([[math.cos(e) * math.sin(a), math.sin(e), math.cos(e) * math.cos(a)] for e, n in ((-.75, 6), (0., 10), (.75, 6)) for a in np.arange(n) / n * G.TAU] + [[0, 1, 0]])   # 23 directions, local to the hall (not to the witness)
def probe_mesh(W2):
    """23 tiny tiles on a capsule round each witness, each with its own texel."""
    P = []; T = []; L = []; n = len(DIRS)
    for i, w in enumerate(W2):
        for k, d in enumerate(DIRS):
            c = np.array([w['r'] * math.cos(w['a']), w['y'] + 1.12 * w['s'], w['r'] * math.sin(w['a'])]) + d * np.array([.50, .82, .50]); u = np.cross(d, [0, 1, 0]) if abs(d[1]) < .9 else np.array([1., 0, 0]); u = u / np.linalg.norm(u); v = np.cross(d, u); q = len(P); P += [c - .01 * u - .01 * v, c + .01 * u - .01 * v, c + .01 * u + .01 * v, c - .01 * u + .01 * v]
            t = np.array([[0, 1, 2], [0, 2, 3]]); g = np.cross(P[q + 1] - P[q], P[q + 2] - P[q]); t = t if g @ d > 0 else t[:, ::-1]; T += (t + q).tolist(); L += [(k * 4 + a, i * 4 + b) for a, b in ((0, 0), (4, 0), (4, 4), (0, 4))]
    return np.array(P), np.array(T), np.array(L, float)
if __name__ == '__main__':
    what, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True)
    if what in ('light', 'dir'):
        sc_, spp = float(sys.argv[3]), int(sys.argv[4]); sc, o, mats, lm, W2 = setup(); w, h = int(G.W * sc_), int(G.H * sc_); im = target(mats, w, h)
        if what == 'light':
            for nm, a, b in (('A', 1., 0.), ('B', 0., 1.)): use(lm, mats, a, b); np.save(f'{out}/lm_{nm}.npy', do_bake(sc, o, im, spp).astype(np.float32))
        else:
            use(lm, mats, FILL, 1.)
            for i, v in enumerate(RNM): tilt(mats, v); np.save(f'{out}/dir_{i}.npy', do_bake(sc, o, im, spp).astype(np.float32))
    elif what == 'probes':
        spp = int(sys.argv[3]); sc, o, mats, lm, W2 = setup(); P, T, L = probe_mesh(W2); n = len(DIRS); m = diffuse('probe', 1.); pm = mesh('probes', dict(P=P, T=T), m, smooth=False); l = pm.data.uv_layers.new(name='uv1'); q = L[T.ravel()]; l.data.foreach_set('uv', np.c_[q[:, 0] / (n * 4), 1 - q[:, 1] / (len(W2) * 4)].astype(np.float32).ravel()); im = target([m], n * 4, len(W2) * 4); r = {}
        for nm, a, b in (('A', 1., 0.), ('B', 0., 1.)): use(lm, mats, a, b); e = do_bake(sc, pm, im, spp); r[nm] = e.reshape(len(W2), 4, n, 4, 3).mean((1, 3))
        np.savez(f'{out}/probes.npz', dirs=DIRS, **r); print('A', r['A'].mean((0, 1)), 'B', r['B'].mean((0, 1)))
    elif what == 'env':
        spp = int(sys.argv[3]); sc, o, mats, lm, W2 = setup(); c = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co; c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'; co.location = B((0, 1.2, 0)); co.rotation_euler = (math.pi / 2, 0, 0); sc.render.resolution_x, sc.render.resolution_y = 512, 256
        for nm, a, b in (('A', 1., 0.), ('B', 0., 1.)): use(lm, mats, a, b); t = time.time(); im = render(sc, f'{out}/env_{nm}.exr', spp); np.save(f'{out}/env_{nm}.npy', im); print('env', nm, round(time.time() - t, 1), 's', im.mean((0, 1)), im.max(), flush=True)
