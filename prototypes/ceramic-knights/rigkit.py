# PROTOTYPE - NOT FOR PRODUCTION
"""rigkit — the knight's full game rig: armour + underlayer + sword + clips.

Builds on armorkit (skeleton, pieces, GLB writer) and adds:
* an underlayer with fists (gloved hands that close on a grip),
* `prop_sword`, a bone under hand_r carrying the skinned sword, its
  convex colliders and its sockets,
* engine-style IK target bones (ik_foot_root/ik_foot_l/r,
  ik_hand_root/ik_hand_l/r, ik_sword) that clips animate to match the FK,
* glTF animation clips (rotation per bone, translation for root, pelvis,
  armour helpers, prop and IK bones).

Grip convention (also used by the animation system in the viewer):
sword-local axes in the hand bone frame are Xs = -Xh, Ys = Zh, Zs = Yh,
and the grip axis passes through hand-local (0, 0.065, 0). The sword's
origin is its crossguard centre; grip_main sits at sword y = -0.055.
"""
import numpy as np

import armorkit as K

GRIP_IN_HAND = np.array([0.0, 0.065, 0.0])
R_GRIP = np.array([[-1.0, 0, 0], [0, 0, 1], [0, 1, 0]])  # columns: sword X, Y, Z in hand coords
GRIP_MAIN_Y = -0.055


def sword_rest_matrix():
    """Model-space rest matrix of the sword held in the right hand (A-pose)."""
    H = K.SKEL['hand_r'].matrix()
    G = np.eye(4)
    G[:3, :3] = R_GRIP
    G[:3, 3] = GRIP_IN_HAND - R_GRIP[:, 1] * GRIP_MAIN_Y
    return H @ G


def _fist(side):
    """A closed gloved fist on hand_<side>, as a closed loft in world rest space."""
    b = K.SKEL['hand_' + side]
    ys = np.array([-0.004, 0.012, 0.032, 0.052, 0.072, 0.088, 0.098])
    hx = np.array([0.020, 0.024, 0.027, 0.028, 0.027, 0.022, 0.012])
    hz = np.array([0.022, 0.030, 0.038, 0.041, 0.040, 0.034, 0.018])
    seg = 12
    ang = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    rings = []
    for y, ax, az in zip(ys, hx, hz):
        loc = np.stack([ax * np.cos(ang), np.full(seg, y), az * np.sin(ang)], 1)
        rings.append(b.to_world(loc))
    fist = K.loft(np.array(rings), group='leather', cap=True)
    # thumb: a short tube on the anterior (+Z, thumb) side, angled toward the knuckles
    t0 = b.to_world([0.0, 0.020, 0.030])
    t1 = b.to_world([0.0, 0.058, 0.040])
    thumb = K._round_cone_mesh(t0, t1, 0.0105, 0.0095, seg=8, rings=2)
    thumb.g[:] = K.gid('leather')
    return K.merge(fist, thumb)


def underlayer():
    """Headless padded body with fists; skinned (vj/vw) like armorkit.underlayer."""
    base = K.underlayer()
    lab = K.components(base)
    bidx = {n: i for i, n in enumerate(K.BONE_ORDER)}
    keep = np.ones(len(base.f), bool)
    # drop the stick hands (components rigidly bound to hand bones)
    for side in ('l', 'r'):
        hb = bidx['hand_' + side]
        for k in range(lab.max() + 1):
            vid = np.unique(base.f[lab == k])
            if np.all(base.vj[vid, 0] == hb):
                keep[lab == k] = False
    f = base.f[keep]
    used = np.unique(f)
    remap = -np.ones(len(base.v), np.int64)
    remap[used] = np.arange(len(used))
    body = K.Mesh(base.v[used], remap[f], base.g[keep], base.uv[used], base.param[used], None,
                  base.vj[used], base.vw[used])
    parts = [body]
    for side in ('l', 'r'):
        m = _fist(side)
        m.vj = np.zeros((len(m.v), 4), np.int64)
        m.vj[:, 0] = bidx['hand_' + side]
        m.vw = np.zeros((len(m.v), 4))
        m.vw[:, 0] = 1
        parts.append(m)
    return K.merge(*parts)


extra_underlayers = None   # () -> [(node name, mesh, node extras)]: more underlayer nodes, see export_knight


EXTRA_BONES = ['prop_sword', 'ik_foot_root', 'ik_foot_l', 'ik_foot_r', 'ik_hand_root', 'ik_hand_r', 'ik_hand_l',
               'ik_sword']


def rig_bones(pieces):
    """Ordered bone list with model-space rest matrices and parents."""
    names = list(K.BONE_ORDER)
    mats = {n: K.SKEL[n].matrix() for n in names}
    parent = {n: K.SKEL[n].parent for n in names}
    for p in pieces:
        names.append(p.bone_name)
        mats[p.bone_name] = p.frame()
        parent[p.bone_name] = p.parent
    S0 = sword_rest_matrix()
    extra = {
        'prop_sword': ('hand_r', S0),
        'ik_foot_root': ('root', np.eye(4)),
        'ik_foot_l': ('ik_foot_root', K.SKEL['foot_l'].matrix()),
        'ik_foot_r': ('ik_foot_root', K.SKEL['foot_r'].matrix()),
        'ik_hand_root': ('root', np.eye(4)),
        'ik_hand_r': ('ik_hand_root', K.SKEL['hand_r'].matrix()),
        'ik_hand_l': ('ik_hand_root', K.SKEL['hand_l'].matrix()),
        'ik_sword': ('ik_hand_root', S0),
    }
    for n in EXTRA_BONES:
        parent[n], mats[n] = extra[n]
        names.append(n)
    return names, mats, parent


def export_knight(pieces, sword, path, animations=None, scene_extras=None):
    """Write the game-ready knight GLB.

    pieces: armour Parts (both sides). sword: dict from props/sword.py build()
    (mesh, sockets, colliders in sword-local space). animations: list of
    {'name', 'fps', 'frames', 'tracks': {bone: {'r': [[x,y,z,w]..], 't': [[x,y,z]..]}}, 'extras'}
    with LOCAL bone transforms per frame.
    """
    g = K.GLB()
    names, mats, parent = rig_bones(pieces)
    node_of = {}
    for n in names:
        M = mats[n]
        if parent[n] is not None:
            M = np.linalg.inv(mats[parent[n]]) @ M
        t, q = K._trs(M)
        node_of[n] = g.node(n, parent=node_of.get(parent[n]), translation=t, rotation=q,
                            extras={'bone': True, 'armor_helper': n.startswith('armor_'),
                                    'ik_target': n.startswith('ik_'), 'prop': n.startswith('prop_')})
    joints = [node_of[n] for n in names]
    ibm = np.stack([np.linalg.inv(mats[n]).T.reshape(-1) for n in names])
    g.j['skins'] = [{'name': 'knight', 'joints': joints, 'inverseBindMatrices': g.accessor(ibm, 5126, 'MAT4'),
                     'skeleton': node_of['root']}]
    jidx = {n: i for i, n in enumerate(names)}
    manifest = []
    for p in pieces:
        phys, hulls = K.part_physics(p)
        if getattr(p, 'skin', None):
            # per-vertex weights over a few named bones (articulated pauldron lames)
            sm_ = p.mesh.copy()
            lut = np.array([jidx[n] for n in p.skin])
            sm_.vj = lut[p.mesh.vj]
            mi = g.mesh(p.full_name, sm_, joint='mesh')
        else:
            mi = g.mesh(p.full_name, p.mesh, joint=jidx[p.bone_name])
        ex = K.part_extras(p, phys)
        g.node(p.full_name, mesh=mi, skin=0, extras=ex)
        Minv = np.linalg.inv(p.frame())
        for i, h in enumerate(hulls):
            hm = g.mesh(f'UCX_{p.full_name}_{i:02d}', K.transform(h, Minv), crease=0, material='collider')
            g.node(f'UCX_{p.full_name}_{i:02d}', parent=node_of[p.bone_name], mesh=hm,
                   extras={'collider': True, 'shape': 'convex', 'part': p.full_name})
        for k, e in ex['sockets'].items():
            y = np.array(e['direction'])
            z = K.unit(np.cross([1, 0, 0] if abs(y[0]) < 0.9 else [0, 0, 1], y))
            x = np.cross(y, z)
            g.node(f'SOCKET_{p.full_name}_{k}', parent=node_of[p.bone_name], translation=e['position'],
                   rotation=K._quat(np.stack([x, y, z], 1)), extras={'socket': k, 'part': p.full_name})
        manifest.append(ex)
    # sword, skinned to prop_sword
    sm = sword['mesh']
    S0 = mats['prop_sword']
    smw = K.transform(sm, S0)
    mass, com, I, comps = K.mass_props(sm)
    if sword.get('mass_kg'):   # the render mesh is solid: scale to the stated mass
        k = sword['mass_kg'] / mass; mass, I = mass * k, I * k
    hulls = [K.convex_hull(c) for c in sword['colliders']] if not isinstance(sword['colliders'], str) else \
        [K.convex_hull(c) for c in K.auto_colliders(sm, 2)]
    sword_ex = {'prop': 'sword', 'bone': 'prop_sword', 'tris': int(len(sm.f)),
                'frame': 'origin at the crossguard centre; +Y toward the tip; +Z true edge',
                'physics': {'mass_kg': round(mass, 4), 'center_of_mass': com.round(5).tolist(),
                            'inertia_kgm2': I.round(7).tolist(), 'collider_count': len(hulls), 'material': 'ceramic',
                            'friction': 0.45, 'restitution': 0.18},
                'sockets': {k: {'position': np.asarray(p, float).round(5).tolist(),
                                'direction': K.unit(np.asarray(d, float)).round(5).tolist()}
                            for k, (p, d) in sword['sockets'].items()},
                'grip_convention': 'sword axes in hand frame: Xs=-Xh, Ys=Zh, Zs=Yh; grip axis through hand (0,0.065,0)'}
    mi = g.mesh('sword', smw, joint=jidx['prop_sword'], crease=34)
    g.node('sword', mesh=mi, skin=0, extras=sword_ex)
    for i, h in enumerate(hulls):
        hm = g.mesh(f'UCX_sword_{i:02d}', h, crease=0, material='collider')
        g.node(f'UCX_sword_{i:02d}', parent=node_of['prop_sword'], mesh=hm,
               extras={'collider': True, 'shape': 'convex', 'part': 'sword'})
    for k, e in sword_ex['sockets'].items():
        y = np.array(e['direction'])
        z = K.unit(np.cross([1, 0, 0] if abs(y[0]) < 0.9 else [0, 0, 1], y))
        x = np.cross(y, z)
        g.node(f'SOCKET_sword_{k}', parent=node_of['prop_sword'], translation=e['position'],
               rotation=K._quat(np.stack([x, y, z], 1)), extras={'socket': k, 'part': 'sword'})
    u = underlayer()
    mi = g.mesh('underlayer', u, joint='mesh', crease=50)
    g.node('underlayer', mesh=mi, skin=0, extras={'underlayer': True})
    # body parts that show only once an armour piece is gone (the arm under a pauldron)
    for nm, m, ex in (extra_underlayers() if extra_underlayers else []):
        mi = g.mesh(nm, m, joint='mesh', crease=50)
        g.node(nm, mesh=mi, skin=0, extras=dict({'underlayer': True}, **ex))
    # animations
    if animations:
        g.j['animations'] = []
        for a in animations:
            n = a['frames']
            times = np.arange(n, dtype=np.float32) / a['fps']
            tin = g.accessor(times.reshape(-1, 1), 5126, 'SCALAR')
            g.j['accessors'][tin]['min'] = [0.0]
            g.j['accessors'][tin]['max'] = [float(times[-1])]
            samplers, channels = [], []
            for bname, tr in a['tracks'].items():
                if bname not in node_of:
                    continue
                if 'r' in tr:
                    q = np.asarray(tr['r'], np.float32)
                    # keep quaternion signs continuous for clean interpolation
                    for i in range(1, len(q)):
                        if np.dot(q[i], q[i - 1]) < 0:
                            q[i] = -q[i]
                    samplers.append({'input': tin, 'output': g.accessor(q, 5126, 'VEC4'), 'interpolation': 'LINEAR'})
                    channels.append({'sampler': len(samplers) - 1, 'target': {'node': node_of[bname], 'path': 'rotation'}})
                if 't' in tr:
                    tt = np.asarray(tr['t'], np.float32)
                    samplers.append({'input': tin, 'output': g.accessor(tt, 5126, 'VEC3'), 'interpolation': 'LINEAR'})
                    channels.append({'sampler': len(samplers) - 1, 'target': {'node': node_of[bname], 'path': 'translation'}})
            g.j['animations'].append({'name': a['name'], 'samplers': samplers, 'channels': channels,
                                      'extras': a.get('extras', {})})
    ex = dict(scene_extras or {})
    ex['bones'] = names
    g.j['scenes'][0]['extras'] = ex
    g.save(path)
    return manifest, sword_ex
