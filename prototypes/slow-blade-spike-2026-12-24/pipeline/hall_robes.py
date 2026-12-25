"""PROTOTYPE - NOT FOR PRODUCTION
The witnesses: heavy robes draped by Blender's cloth solver over a standing CC0 MakeHuman body, then cut down to about
2,000 triangles with the folds baked into a tangent normal map plus occlusion.
  python hall_robes.py sim  <shape 0..3>     -> work/robe_<n>.npz  (the draped cloth, dense)
  python hall_robes.py low                    -> work/robes.npz + work/robes_n.png, robes_ao.png (one atlas, 4 columns)
Shapes: 0 hooded mantle, hands folded  1 long veil over the head, face lost behind it  2 broad, bent, deep hood  3 tall narrow veil and shoulder cloth"""
import sys, os, time, math; from hall_scene import *
from scipy.spatial import cKDTree
KIT = '/tmp/claude-0/s/994392000619/scratchpad/swarm/kit/'; WK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'work')
SH = [dict(base='bone', bow=.24, wide=1.0, lean=.03, hood=1, tall=1.0, thick=.10, hands=(.0, 1.02, .27)), dict(base='bone', bow=.12, wide=.95, lean=.0, hood=0, tall=1.02, thick=.09, hands=(.02, .98, .24)),
      dict(base='ink', bow=.42, wide=1.05, lean=.09, hood=1, tall=.97, thick=.12, hands=(.03, 1.06, .30)), dict(base='bone', bow=.05, wide=.88, lean=-.02, hood=0, tall=1.07, thick=.08, hands=(-.04, 1.10, .22))]
def capsule(a, b, r0, r1, n=12, m=5):
    a, b = np.array(a, float), np.array(b, float); d = unit = (b - a) / max(np.linalg.norm(b - a), 1e-9); u = np.cross(d, [0, 0, 1.] if abs(d[2]) < .9 else [1., 0, 0]); u /= np.linalg.norm(u); v = np.cross(d, u); P = []; T = []
    for i in range(m + 1): t = -math.pi / 2 + math.pi / 2 * i / m; P += [a + d * r0 * math.sin(t) + (u * math.cos(k / n * G.TAU) + v * math.sin(k / n * G.TAU)) * r0 * math.cos(t) for k in range(n)]
    for i in range(m + 1): t = math.pi / 2 * i / m; P += [b + d * r1 * math.sin(t) + (u * math.cos(k / n * G.TAU) + v * math.sin(k / n * G.TAU)) * r1 * math.cos(t) for k in range(n)]
    for i in range(2 * m + 1):
        for k in range(n): q = (k + 1) % n; T += [(i * n + k, i * n + q, (i + 1) * n + q), (i * n + k, (i + 1) * n + q, (i + 1) * n + k)]
    return np.array(P), np.array(T)
def body(sh):
    """Dummy under the cloth: the kit body's head and trunk, arms replaced by folded ones, feet a little apart."""
    d = np.load(KIT + f"base_{sh['base']}.npz"); v = d['v'].copy().astype(float); names = [str(n) for n in d['names']]; hd = {n: d['heads'][i] for i, n in enumerate(names)}
    wi, ww = d['wi'], d['ww']; arm = np.array([any(s in n for s in ('arm', 'fore', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')) for n in names]); wa = (arm[wi] * ww).sum(1); head = np.array([n in ('head', 'jaw', 'eyeL', 'eyeR', 'neck') for n in names]); wh = (head[wi] * ww).sum(1)
    pv = hd['neck']; a = sh['bow'] * wh; y, z = v[:, 1] - pv[1], v[:, 2] - pv[2]; v[:, 1] = pv[1] + y * np.cos(a) - z * np.sin(a); v[:, 2] = pv[2] + y * np.sin(a) + z * np.cos(a)
    q = d['faces']; keep = (wa[q] < .5).all(1); q = q[keep]; T = np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]]; parts = [(v, T)]
    hx, hy, hz = sh['hands']
    for s, nm in ((-1, 'R'), (1, 'L')):
        S = hd['arm' + nm]; E = np.array([s * (abs(S[0]) + .10), hy + .03, .02]); H2 = np.array([hx - s * .05, hy, hz]); parts += [capsule(S, E, .062, .052), capsule(E, H2, .058, .062)]
    parts.append(capsule((hx - .08, hy, hz + .01), (hx + .08, hy - .01, hz + .01), .055, .055))
    o = 0; P = []; Tt = []
    for p, t in parts: P.append(p); Tt.append(t + o); o += len(p)
    P = np.concatenate(P); P[:, 2] += sh['lean'] * (P[:, 1] / 1.5) ** 2; P *= [sh['wide'], sh['tall'], sh['wide']]; return dict(P=P, T=np.concatenate(Tt)), (hd['head'] * [1, sh['tall'], 1])
def obj_cloth(name, P, F, uv=None):
    me = bpy.data.meshes.new(name); me.from_pydata(np.c_[P[:, 0], -P[:, 2], P[:, 1]].tolist(), [], F.tolist()); me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def tube(rows, n):
    """Closed rings (y, rx front/back pair, rz, oz) top to bottom, n columns; quads."""
    P = []; F = []
    for y, rx, rz, oz, amp in rows: P += [(rx * math.sin(t) * (1 + amp * math.cos(11 * t + 1.3) + amp * .6 * math.cos(17 * t)), y, oz + rz * math.cos(t) * (1 + amp * math.cos(11 * t + 1.3) + amp * .6 * math.cos(17 * t))) for t in np.arange(n) / n * G.TAU]
    for i in range(len(rows) - 1): F += [(i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n, i * n + (k + 1) % n) for k in range(n)]
    return np.array(P), np.array(F)
def sim(k):
    sh = SH[k]; sc = reset(2); b, hc = body(sh); bo = mesh('body', b, None, smooth=False); m = bo.modifiers.new('c', 'COLLISION'); bo.collision.thickness_outer = .012; bo.collision.cloth_friction = 12; tl = sh['tall']; w = sh['wide']; objs = []
    gp = capsule((0, -.6, 0), (0, -.6, .001), .6, .6); gm = bpy.data.meshes.new('g'); gm.from_pydata([(-2, -2, 0), (2, -2, 0), (2, 2, 0), (-2, 2, 0)], [], [(0, 1, 2, 3)]); go = bpy.data.objects.new('g', gm); sc.collection.objects.link(go); go.modifiers.new('c', 'COLLISION'); go.collision.cloth_friction = 25
    def cloth(o, pin, mass, bend, gravity=1., dist=.010):
        c = o.modifiers.new('cl', 'CLOTH'); s = c.settings; s.quality = 5; s.mass = mass; s.tension_stiffness = 25; s.compression_stiffness = 20; s.shear_stiffness = 12; s.bending_stiffness = bend; s.air_damping = 2.; s.tension_damping = 12; s.compression_damping = 12; s.shear_damping = 10; s.bending_damping = 1.5; s.effector_weights.gravity = gravity
        cs = c.collision_settings; cs.collision_quality = 3; cs.distance_min = dist; cs.use_self_collision = False; c.point_cache.frame_start = 1; c.point_cache.frame_end = 170
        if pin is not None and len(pin): vg = o.vertex_groups.new(name='pin'); vg.add([int(i) for i in pin], 1., 'REPLACE'); s.vertex_group_mass = 'pin'
        objs.append(o)
    # the gown: hangs from the shoulders to the floor, with far more cloth than body
    n = 176; ys = np.linspace(1.44, -.03, 78) * tl; rows = []
    for y in ys: u = 1 - y / (1.44 * tl); rows.append((y, (.115 + .25 * min(1, (u / .10)) ** .7 + .10 * u) * w, (.10 + .165 * min(1, (u / .10)) ** .7 + .12 * u) * w + .05 * math.exp(-((u - .32) / .15) ** 2), .03 + .06 * math.exp(-((u - .3) / .2) ** 2) + sh['lean'] * (y / 1.5) ** 2, .05 * min(1, u * 2.)))
    P, F = tube(rows, n); g = obj_cloth('gown', P, F); cloth(g, range(2 * n), .5, 1.2)
    # what covers head and shoulders: a sheet dropped from above; hooded shapes keep a deep opening over the face
    hy = hc[1] + .20 * tl; hz = hc[2] + .02 + math.sin(sh['bow']) * .12; N = 120; ln = {0: .62, 1: .98, 2: .74, 3: .72}[k]; u = np.linspace(-1, 1, N); X, Z = np.meshgrid(u, u, indexing='ij'); r = np.maximum(np.hypot(X, Z), 1e-9); sq = np.maximum(abs(X), abs(Z)); D = sq; ang = np.arctan2(X, Z); fr = np.where(np.cos(ang) > 0, 1, 1.08)
    s = D * ln * fr; cap = .105; th = np.minimum(s / cap, 1.45); rr = np.where(s < cap * 1.45, cap * np.sin(th), cap * math.sin(1.45) + (s - cap * 1.45) * .20); yy = np.where(s < cap * 1.45, cap * np.cos(th), cap * math.cos(1.45) - (s - cap * 1.45) * .975); am = 1 + .10 * np.sin(9 * ang + 1.) * np.minimum(1, s * 1.5)
    P = np.stack([rr * np.sin(ang) * am, hy + .015 + yy, hz - .015 + rr * np.cos(ang) * am * 1.18], -1).reshape(-1, 3); idx = np.arange(N * N).reshape(N, N); F = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
    a = ang.reshape(-1); ss = s.reshape(-1)
    if sh['hood']:                                      # cut the face opening: a pointed slot from the brow down
        op = (np.abs(a) < (.66 - .30 * np.clip((ss - .28) / .3, 0, 1)) * np.clip((ss - .135) / .10, 0, 1) ** .6) & (ss > .14) ; F = F[~op[F].any(1)]; brow = (np.abs(a) < 1.0) & (ss > .10) & (ss < .33); P[brow] += np.array([0, .012, .075]) * np.exp(-((ss[brow] - .17) / .10) ** 2)[:, None]
    us = np.unique(F); mp = -np.ones(len(P), int); mp[us] = np.arange(len(us)); P = P[us]; F = mp[F]; a = a[us]; ss = ss[us]; h = obj_cloth('hood', P, F); top = np.where(ss < .05)[0]; rim = np.where((np.abs(a) < .75) & (ss > .13) & (ss < .24))[0] if sh['hood'] else np.array([], int); cloth(h, np.r_[top, rim], .35, 2.0 if sh['hood'] else .5, dist=.032)
    t = time.time(); FR = 80
    for f in range(1, FR + 1):
        sc.frame_set(f)
        if f % 10 == 0 and len(sys.argv) > 3: print(f, round(time.time() - t, 1), max(abs(c) for o in objs for v in o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices for c in v.co), flush=True)
    dg = bpy.context.evaluated_depsgraph_get(); out = {}
    for o, nm in zip(objs, ('gown', 'hood')):
        e = o.evaluated_get(dg); me = e.to_mesh(); q = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', q); q = q.reshape(-1, 3); out[nm + 'P'] = np.c_[q[:, 0], q[:, 2], -q[:, 1]]; out[nm + 'F'] = np.array([p.vertices[:] for p in me.polygons])
    out['bodyP'], out['bodyT'], out['head'] = b['P'], b['T'], hc; np.savez(f'{WK}/robe_{k}.npz', **out); print('robe', k, round(time.time() - t, 1), 's', {x: v.shape for x, v in out.items()}, 'y', out['gownP'][:, 1].min(), out['hoodP'][:, 1].max(), 'maxabs', np.abs(out['hoodP']).max(), flush=True)
def smooth_obj(name, P, F, sub=1, th=.0):
    o = obj_cloth(name, P, F); [setattr(p, 'use_smooth', True) for p in o.data.polygons]
    if th: m = o.modifiers.new('t', 'SOLIDIFY'); m.thickness = th; m.offset = 0
    if sub: m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = sub
    return o
def low():
    """Decimates, unwraps, bakes normals and occlusion from the dense cloth; one 2048 x 1024 atlas, a 512 column per shape."""
    ks = [k for k in range(4) if os.path.exists(f'{WK}/robe_{k}.npz')]; AW, AH = 512, 1024; imN = np.zeros((AH, AW * 4, 3), np.float32); imA = np.ones((AH, AW * 4), np.float32); out = {'names': np.array([str(k) for k in ks])}
    for c, k in enumerate(ks):
        d = np.load(f'{WK}/robe_{k}.npz'); sc = reset(2); hi = [smooth_obj('gh', d['gownP'], d['gownF'], 1), smooth_obj('hh', d['hoodP'], d['hoodF'], 1)]; lo = []
        for nm, ratio, (v0, v1) in (('gown', .046, (.0, .60)), ('hood', .060, (.615, 1.))):
            o = smooth_obj(nm, d[nm + 'P'], d[nm + 'F'], 0); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True; bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.modifier_apply(modifier='d')
            me = o.data; uv = me.uv_layers.new(name='uv1'); co = np.array([v.co[:] for v in me.vertices]); y = co[:, 2]
            for p in me.polygons:                       # gown: unrolled round the back seam; hood: seen from the crown outwards
                q = co[list(p.vertices)]
                if nm == 'gown':
                    a = np.arctan2(q[:, 0], -q[:, 1]) / G.TAU + .5; a = np.where(a - a[0] > .5, a - 1, np.where(a - a[0] < -.5, a + 1, a)); a = a - (1 if a.mean() > 1 else 0) + (1 if a.mean() < 0 else 0); U = np.c_[.03 + .94 * a, v0 + .01 + (v1 - v0 - .02) * np.clip(q[:, 2] / 1.6, 0, 1)]
                else: U = None
                for li, uu in zip(p.loop_indices, U if U is not None else np.zeros((len(p.vertices), 2))): uv.data[li].uv = uu
            if nm == 'hood':                            # angle-based unwrap, packed into the top part of the column
                bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='MINIMUM_STRETCH' if 'MINIMUM_STRETCH' in bpy.ops.uv.unwrap.get_rna_type().properties['method'].enum_items.keys() else 'ANGLE_BASED', margin=.01); bpy.ops.object.mode_set(mode='OBJECT'); uv = me.uv_layers['uv1']; q = np.zeros(len(uv.data) * 2); uv.data.foreach_get('uv', q); q = q.reshape(-1, 2); q = (q - q.min(0)) / (q.max(0) - q.min(0)); q = np.c_[.02 + .96 * q[:, 0], v0 + .008 + (v1 - v0 - .016) * q[:, 1]]; uv.data.foreach_set('uv', q.ravel())
            lo.append(o)
        nim = bpy.data.images.new('n', AW, AH, float_buffer=True, alpha=False); nim.colorspace_settings.name = 'Non-Color'; aim = bpy.data.images.new('a', AW, AH, float_buffer=True, alpha=False); aim.colorspace_settings.name = 'Non-Color'; mt = diffuse('low', 1.); tn = mt.node_tree.nodes.new('ShaderNodeTexImage'); mt.node_tree.nodes.active = tn
        for o in lo: o.data.materials.append(mt); o.hide_render = True
        dk = diffuse('dk', .5); [o.data.materials.append(dk) for o in hi]; bo = mesh('body', dict(P=d['bodyP'], T=d['bodyT']), dk, smooth=False); gm = mesh('ground', dict(P=np.array([(-3, 0, -3), (3, 0, -3), (3, 0, 3), (-3, 0, 3)], float), T=np.array([(0, 2, 1), (0, 3, 2)])), dk, smooth=False)
        for i, (l, h) in enumerate(zip(lo, hi)):
            l.hide_render = False; bpy.ops.object.select_all(action='DESELECT'); h.select_set(True); l.select_set(True); bpy.context.view_layer.objects.active = l
            tn.image = nim; sc.cycles.samples = 4; bpy.ops.object.bake(type='NORMAL', use_selected_to_active=True, cage_extrusion=.03, max_ray_distance=.08, margin=6, use_clear=(i == 0))
            tn.image = aim; sc.cycles.samples = 48; sc.world.light_settings.distance = 1.2; bpy.ops.object.bake(type='AO', use_selected_to_active=True, cage_extrusion=.03, max_ray_distance=.08, margin=6, use_clear=(i == 0)); l.hide_render = True
        a = np.array(nim.pixels[:], np.float32).reshape(AH, AW, 4)[::-1, :, :3]; imN[:, c * AW:(c + 1) * AW] = np.where(a.sum(-1, keepdims=True) < .05, [.5, .5, 1.], a); a = np.array(aim.pixels[:], np.float32).reshape(AH, AW, 4)[::-1, :, 0]; imA[:, c * AW:(c + 1) * AW] = a
        PP, NN, UU, TT, KK, TG = [], [], [], [], [], []; off = 0
        for i, o in enumerate(lo):
            me = o.data; me.calc_tangents(uvmap='uv1'); key = {}; lay = me.uv_layers['uv1'].data
            for p in me.polygons:
                t = []
                for li in p.loop_indices:
                    lp = me.loops[li]; u = tuple(round(x, 5) for x in lay[li].uv); q = (lp.vertex_index, u, lp.bitangent_sign)
                    if q not in key: key[q] = off + len(key); v = me.vertices[lp.vertex_index]; PP.append((v.co[0], v.co[2], -v.co[1])); n = lp.normal; NN.append((n[0], n[2], -n[1])); tg = lp.tangent; TG.append((tg[0], tg[2], -tg[1], lp.bitangent_sign)); UU.append(((u[0] + c) / 4, u[1])); KK.append(i)
                    t.append(key[q])
                TT.append(t)
            off += len(key)
        for x, v in (('lowP', PP), ('lowN', NN), ('lowU', UU), ('lowT', TT), ('lowG', TG), ('lowK', KK)): out[f'{k}_{x}'] = np.array(v)
        print('shape', k, len(PP), 'verts', len(TT), 'tris', flush=True)
    np.savez(f'{WK}/robes.npz', **out); from PIL import Image; Image.fromarray((np.clip(imN, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{WK}/robes_n.png'); Image.fromarray((np.clip(imA, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{WK}/robes_ao.png')
def look():
    from PIL import Image; sc = reset(2); mt = diffuse('m', .35)
    for k in range(4):
        p = f'{WK}/robe_{k}.npz'
        if not os.path.exists(p): continue
        d = np.load(p)
        for i, (a, x) in enumerate(((0., k * 1.05 - 3.7), (2.2, k * 1.05 + .55))):
            for nm in ('gown', 'hood'): o = smooth_obj(nm, d[nm + 'P'], d[nm + 'F'], 0, .008); o.data.materials.append(mt); o.location = (x, 0, 0); o.rotation_euler = (0, 0, a)
            bo = mesh('b', dict(P=d['bodyP'], T=d['bodyT']), diffuse('b', .01), smooth=False); bo.location = (x, 0, 0); bo.rotation_euler = (0, 0, a)
    mesh('g', dict(P=np.array([(-9, 0, -9), (9, 0, -9), (9, 0, 9), (-9, 0, 9)], float), T=np.array([(0, 2, 1), (0, 3, 2)])), diffuse('g', .2), smooth=False)
    for loc, e, s in (((-5, -3, 5), 500, 1.), ((5, 4, 4), 900, .6)): l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = s; o = bpy.data.objects.new('l', l); o.location = loc; o.rotation_euler = (Vector((0, 0, 1)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
    camera(sc, (0, 1.3, 11), (0, .95, 0), 12.5, 1600, 440); im = render(sc, f'{WK}/robes_look.exr', 24); Image.fromarray(tonemap(im, 0)).save(f'{WK}/robes_look.png')
if __name__ == '__main__': {'sim': lambda: sim(int(sys.argv[2])), 'low': low, 'look': look}[sys.argv[1]]()
