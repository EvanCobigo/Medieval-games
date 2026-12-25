"""PROTOTYPE - NOT FOR PRODUCTION
Light calibration for the hall bake. A white test plane (albedo 1) is lit in Cycles by (a) one slit window, (b) the key
spot rebuilt with nodes so its cone matches three.js. The baked DIFFUSE value times pi must equal the irradiance three.js
works with (a lightMap texel). Prints Cycles, analytic values and what the three.js test page (calib.html) has to show.
  python hall_calib.py            -> calib.json"""
import bpy, json, math, sys, numpy as np
from mathutils import Vector
L = dict(key=dict(pos=(2.4, 10.5, -3.6), angle=.36, pen=.35, cd=1500.), win=dict(r=15.5, y=5.4, w=.34, h=6.5, a=.1, rad=7.))
B = lambda p: (p[0], -p[2], p[1])                       # three.js (y up) to Blender (z up)
def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.samples = 512; s.render.threads_mode = 'FIXED'; s.render.threads = 2
    s.cycles.use_denoising = False; s.cycles.max_bounces = 0; s.cycles.diffuse_bounces = 0; s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True
    s.world.node_tree.nodes['Background'].inputs[1].default_value = 0
    return s
def plane(name, c, ux, uy, img=8, normal=None):
    me = bpy.data.meshes.new(name); c, ux, uy = map(np.array, (c, ux, uy))
    v = [c - ux - uy, c + ux - uy, c + ux + uy, c - ux + uy]; me.from_pydata([B(p) for p in v], [], [(0, 1, 2, 3)]); me.update()
    uv = me.uv_layers.new(name='uv1'); [setattr(uv.data[i], 'uv', q) for i, q in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)])]
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); m = bpy.data.materials.new(name); m.use_nodes = True; me.materials.append(m)
    nt = m.node_tree; nt.nodes.clear(); out = nt.nodes.new('ShaderNodeOutputMaterial'); return o, nt, out
def white(o, nt, out, ntan=None):
    d = nt.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (1, 1, 1, 1); nt.links.new(d.outputs[0], out.inputs[0])
    if ntan:
        nm = nt.nodes.new('ShaderNodeNormalMap'); nm.uv_map = 'uv1'; nm.inputs[1].default_value = tuple(.5 + .5 * x for x in ntan) + (1,); nt.links.new(nm.outputs[0], d.inputs['Normal'])
    im = bpy.data.images.new('bk', 8, 8, float_buffer=True, alpha=False); im.colorspace_settings.name = 'Non-Color'
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; nt.nodes.active = t; return im
def bake(o, im):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0, use_clear=True)
    a = np.array(im.pixels[:]).reshape(8, 8, 4)[..., :3]; return a.mean((0, 1))
def emit(nt, out, s):
    e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (1, 1, 1, 1); e.inputs[1].default_value = s; nt.links.new(e.outputs[0], out.inputs[0])
def spot_light(sc, key, name='key'):
    """Point light whose emission follows three.js: candela * smoothstep(cos(angle), cos(angle*(1-penumbra)), cos(theta))."""
    l = bpy.data.lights.new(name, 'POINT'); l.shadow_soft_size = 0.0; l.energy = 4 * math.pi ** 2 * key['cd']; l.use_nodes = True   # watts: I = P / (4 pi^2) W/sr (checked below)
    nt = l.node_tree; nt.nodes.clear(); out = nt.nodes.new('ShaderNodeOutputLight'); em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(em.outputs[0], out.inputs[0])
    g = nt.nodes.new('ShaderNodeNewGeometry'); ax = Vector(B(key['pos'])).normalized()      # incoming points from the shaded point to ... tested both signs
    dt = nt.nodes.new('ShaderNodeVectorMath'); dt.operation = 'DOT_PRODUCT'; nt.links.new(g.outputs['Incoming'], dt.inputs[0]); dt.inputs[1].default_value = -ax
    ab = nt.nodes.new('ShaderNodeMath'); ab.operation = 'ABSOLUTE'; nt.links.new(dt.outputs['Value'], ab.inputs[0])
    mr = nt.nodes.new('ShaderNodeMapRange'); mr.interpolation_type = 'SMOOTHSTEP'; nt.links.new(ab.outputs[0], mr.inputs['Value'])
    mr.inputs['From Min'].default_value = math.cos(key['angle']); mr.inputs['From Max'].default_value = math.cos(key['angle'] * (1 - key['pen']))
    nt.links.new(mr.outputs[0], em.inputs['Strength'])
    o = bpy.data.objects.new(name, l); o.location = B(key['pos']); sc.collection.objects.link(o); return o
if __name__ == '__main__':
    R = {}
    # (a) slit window onto a horizontal plane at the centre of the floor and onto a vertical one facing it at 3 m
    w = L['win']; ca, sa = math.cos(w['a']), math.sin(w['a']); wc = np.array([ca * w['r'], w['y'], sa * w['r']]); wt = np.array([-sa, 0, ca]); wn = np.array([-ca, 0, -sa])
    def analytic(p, n, N=400):
        ys = (np.arange(N) + .5) / N - .5; q = wc + ys[:, None] * w['h'] * np.array([0, 1, 0]); d = q - p; r2 = (d ** 2).sum(1); r = np.sqrt(r2)
        return float((w['rad'] * np.maximum(0, (d @ n) / r) * np.maximum(0, -(d @ wn) / r) / r2).mean() * w['w'] * w['h'])
    for nm, c, n, ux, uy in [('floor', (0, 0, 0), (0, 1, 0), (.05, 0, 0), (0, 0, -.05)), ('wall3m', (ca * 12.5, 4, sa * 12.5), (ca, 0, sa), tuple(.05 * wt * -1), (0, .05, 0))]:
        sc = scene(); o, nt, out = plane('t', c, ux, uy); im = white(o, nt, out); ow, ntw, outw = plane('win', wc, wt * w['w'] / 2, (0, w['h'] / 2, 0)); emit(ntw, outw, w['rad'])
        v = bake(o, im); R['window_' + nm] = dict(cycles_baked=float(v.mean()), times_pi=float(v.mean() * math.pi), analytic_irradiance=analytic(np.array(c, float), np.array(n, float)))
    # (b) the key spot onto the floor at the centre and at 3.4 m from it
    k = L['key']; kp = np.array(k['pos']); ax = kp / np.linalg.norm(kp)
    def spot(p):
        d = kp - p; r = np.linalg.norm(d); c = (d / r) @ ax; e0, e1 = math.cos(k['angle']), math.cos(k['angle'] * (1 - k['pen'])); t = min(1, max(0, (c - e0) / (e1 - e0)))
        return k['cd'] / r ** 2 * d[1] / r * t * t * (3 - 2 * t)
    for nm, x in [('centre', 0.), ('x3.4', 3.4)]:
        sc = scene(); o, nt, out = plane('t', (x, 0, 0), (.02, 0, 0), (0, 0, -.02)); im = white(o, nt, out); spot_light(sc, k); v = bake(o, im)
        R['key_' + nm] = dict(cycles_baked=float(v.mean()), times_pi=float(v.mean() * math.pi), three_irradiance=float(spot(np.array([x, 0, 0.]))))
    # (c) how far tilted shading normals (for the directional bake) follow the cosine: lamp at theta from the plane normal, normal tilted 54.7 deg
    T = {}
    for th in (0, 30, 60, 75, 85):
        for nmn, tn in [('N', None), ('b1', (math.sqrt(2 / 3), 0, 1 / math.sqrt(3)))]:
            sc = scene(); o, nt, out = plane('t', (0, 0, 0), (.05, 0, 0), (0, 0, -.05)); im = white(o, nt, out, tn)
            l = bpy.data.lights.new('s', 'SUN'); l.energy = 1; l.angle = 0; ol = bpy.data.objects.new('s', l); d = Vector(B((math.sin(math.radians(th)), math.cos(math.radians(th)), 0)))
            ol.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(ol); T[f'{nmn}@{th}'] = float(bake(o, im).mean())
        c = math.cos(math.radians(th)); cb = math.sqrt(2 / 3) * math.sin(math.radians(th)) + c / math.sqrt(3); T[f'want b1/N@{th}'] = cb / max(c, 1e-6); T[f'got  b1/N@{th}'] = T[f'b1@{th}'] / max(T[f'N@{th}'], 1e-9)
    R['tilt'] = T
    json.dump(R, open('calib.json', 'w'), indent=1); print(json.dumps(R, indent=1))
