"""PROTOTYPE - NOT FOR PRODUCTION
Builds the hall in Blender from hall_geo.py: smooth proxies (for baking) or the real blocks (for pictures), lamps as in
G/lights.js. Shared by hall_bake.py and hall_look.py."""
import bpy, math, os, sys, numpy as np
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hall_geo as G
from hall_calib import spot_light, B
KEYL = dict(pos=(2.4, 10.5, -3.6), angle=.36, pen=.35, cd=1500., color=(1, .975, .94)); WINL = dict(color=(.70, .80, 1.), rad=7.); SKY = dict(color=(.76, .85, 1.), rad=7.)
ALB = dict(stone=.13, floor=.38, inlay=.08, glass=0.)   # mean reflectance used for the bounced light; the game's textures are graded to the same means
def reset(threads=2):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.render.threads_mode = 'FIXED'; s.render.threads = threads
    s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[1].default_value = 0; s.view_settings.view_transform = 'Standard'; return s
def mesh(name, m, mat=None, smooth=True, uv1=True):
    P = np.asarray(m['P'], np.float32); T = np.asarray(m['T'], np.int32); me = bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set('co', np.c_[P[:, 0], -P[:, 2], P[:, 1]].astype(np.float32).ravel())
    me.loops.add(len(T) * 3); me.loops.foreach_set('vertex_index', T.ravel()); me.polygons.add(len(T)); me.polygons.foreach_set('loop_start', np.arange(0, len(T) * 3, 3, dtype=np.int32)); me.update(calc_edges=True)
    if uv1 and 'L' in m: l = me.uv_layers.new(name='uv1'); q = np.asarray(m['L'])[T.ravel()]; l.data.foreach_set('uv', np.c_[q[:, 0] / G.W, 1 - q[:, 1] / G.H].astype(np.float32).ravel())
    if 'U' in m: l = me.uv_layers.new(name='uv'); l.data.foreach_set('uv', np.asarray(m['U'])[T.ravel()].astype(np.float32).ravel())
    if 'C' in m: c = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.asarray(m['C'], np.float32).ravel())
    if 'N' in m and smooth: n = np.asarray(m['N'], np.float32); me.normals_split_custom_set_from_vertices(np.c_[n[:, 0], -n[:, 2], n[:, 1]])
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if mat: me.materials.append(mat)
    return o
def material(name, build):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); out = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(build(nt), out.inputs[0]); return m
def diffuse(name, c):
    c = (c, c, c) if np.isscalar(c) else c
    def f(nt): d = nt.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = tuple(c) + (1,); return d.outputs[0]
    return material(name, f)
def emission(name, c, s):
    def f(nt): e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = tuple(c) + (1,); e.inputs[1].default_value = s; return e.outputs[0]
    return material(name, f)
def rings_albedo(nt):
    """The floor's inlay as the bounce sees it: same rings as in hall.js."""
    g = nt.nodes.new('ShaderNodeNewGeometry'); s = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(g.outputs['Position'], s.inputs[0]); c = nt.nodes.new('ShaderNodeCombineXYZ'); nt.links.new(s.outputs[0], c.inputs[0]); nt.links.new(s.outputs[1], c.inputs[1])
    ln = nt.nodes.new('ShaderNodeVectorMath'); ln.operation = 'LENGTH'; nt.links.new(c.outputs[0], ln.inputs[0]); tot = None
    for r0, r1 in INLAY:
        a = nt.nodes.new('ShaderNodeMath'); a.operation = 'GREATER_THAN'; a.inputs[1].default_value = r0; nt.links.new(ln.outputs['Value'], a.inputs[0]); b = nt.nodes.new('ShaderNodeMath'); b.operation = 'LESS_THAN'; b.inputs[1].default_value = r1; nt.links.new(ln.outputs['Value'], b.inputs[0]); m = nt.nodes.new('ShaderNodeMath'); m.operation = 'MULTIPLY'; nt.links.new(a.outputs[0], m.inputs[0]); nt.links.new(b.outputs[0], m.inputs[1])
        if tot is None: tot = m
        else: p = nt.nodes.new('ShaderNodeMath'); p.operation = 'ADD'; nt.links.new(tot.outputs[0], p.inputs[0]); nt.links.new(m.outputs[0], p.inputs[1]); tot = p
    mx = nt.nodes.new('ShaderNodeMapRange'); nt.links.new(tot.outputs[0], mx.inputs['Value']); mx.inputs['To Min'].default_value = ALB['floor']; mx.inputs['To Max'].default_value = ALB['inlay']; return mx.outputs[0]
INLAY = [(1.47, 1.50), (1.58, 1.62), (3.62, 3.86), (3.94, 3.965), (5.70, 5.73), (6.86, 7.46)]
def floor_mat(name='floor'):
    def f(nt): d = nt.nodes.new('ShaderNodeBsdfDiffuse'); nt.links.new(rings_albedo(nt), d.inputs[0]); return d.outputs[0]
    return material(name, f)
def lamps(sc, key=True, windows=True, sky=True):
    o = {}
    if windows:
        em = emission('glass', WINL['color'], WINL['rad']); q = [G.glass(i) for i in range(9)]; o['win'] = mesh('glass', dict(P=np.concatenate(q), T=np.concatenate([np.array([[0, 1, 2], [0, 2, 3]]) + 4 * i for i in range(9)])), em)
    if sky:
        ax = G.KEY / G.KEY[1]; c = ax * (G.OY + 1.55); a = np.linspace(0, G.TAU, 49)[:-1]; P = np.c_[c[0] + (G.OR + .02) * np.cos(a), np.full(48, c[1]), c[2] + (G.OR + .02) * np.sin(a)]; P = np.r_[[c], P]; T = np.array([(0, 1 + i, 1 + (i + 1) % 48) for i in range(48)]); o['sky'] = mesh('sky', dict(P=P, T=T), emission('sky', SKY['color'], SKY['rad']))
    if key:
        k = spot_light(sc, KEYL); k.data.energy = 4 * math.pi * KEYL['cd']; k.data.color = KEYL['color']; k.data.shadow_soft_size = .10; o['key'] = k
    return o
def camera(sc, p, t, fov, w, h):
    c = bpy.data.cameras.new('cam'); o = bpy.data.objects.new('cam', c); sc.collection.objects.link(o); o.location = B(p); o.rotation_euler = (Vector(B(t)) - Vector(B(p))).to_track_quat('-Z', 'Y').to_euler(); c.sensor_fit = 'VERTICAL'; c.sensor_height = 24; c.lens = 12 / math.tan(math.radians(fov) / 2); sc.camera = o; sc.render.resolution_x = w; sc.render.resolution_y = h; return o
def render(sc, path, spp=32, denoise=True, exr=True):
    """Renders to linear pixels (numpy h, w, 3)."""
    sc.cycles.samples = spp; sc.cycles.use_denoising = denoise; sc.cycles.use_adaptive_sampling = False; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'; sc.render.filepath = path; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path, check_existing=False); im.colorspace_settings.name = 'Non-Color'; a = np.array(im.pixels[:], np.float32).reshape(im.size[1], im.size[0], -1)[::-1, :, :3]; bpy.data.images.remove(im); return a
def tonemap(a, ev=0.): # plain filmic curve for looking at things, close to what render.js will do
    x = np.maximum(a, 0) * 2 ** ev; y = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14); y = np.clip(y, 0, 1); return (np.where(y <= .0031308, y * 12.92, 1.055 * np.maximum(y, 1e-9) ** (1 / 2.4) - .055) * 255 + .5).astype(np.uint8)
