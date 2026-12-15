# PROTOTYPE - NOT FOR PRODUCTION
"""rts — the chibi knight for an RTS camera: about 800 triangles in all.

Cartoon proportions on the same bone names: a big flat-topped bucket helm,
a chunky slab torso, stubby slim limbs (legs about 0.7x, arms about 0.85x
of the stocky knight), small mitten fists and short boots. The trunk above
the hips keeps its shape (shoulders, spine, neck relative to the pelvis), so
every upper-body pose authored for the duel still lines up; only the legs
and arms are shorter. The sword keeps its length (an oversized cartoon blade)
and its grips.

Every piece is a faceted loft of a few convex rings in world rest space,
real metres. Materials (glTF material = armorkit group): glaze (ceramic
plate), trim (gold metal), cloth (house colour: helm top, pauldron crowns,
tabard stripe), leather (grip, mittens, boots, visor slit), gambeson
(padded skirt), blade and rune (the sword). Every render vertex carries
COLOR_0 = (1, 1, 1, house), house = 1 on cloth faces.

Pauldrons: a cop on armor_pauldron_<s> (swing-only copy_rotation of
upperarm, 0.3) plus one full-ring lame skinned 0.3 armour bone / 0.7
upperarm that tucks under the cop and over the rerebrace.
"""
import numpy as np

import armorkit as K
import restyle
import rigkit

PLATE = 0.006          # wall thickness used for mass (the render mesh is a closed solid)
FIRST = True


# --------------------------------------------------------------------------- helpers
def loft(R, G, cap0='glaze', cap1='glaze'):
    """Closed solid through rings R (n, m, 3); G (n-1, m) group names per quad;
    ends closed by fans to the ring centroids."""
    R = np.asarray(R, float)
    n, m, _ = R.shape
    G = np.broadcast_to(np.asarray(G, object), (n - 1, m))
    V = list(R.reshape(-1, 3))
    F, FG = [], []
    for i in range(n - 1):
        for j in range(m):
            a, b = i * m + j, i * m + (j + 1) % m
            c, d = b + m, a + m
            if np.linalg.norm(V[a] - V[c]) <= np.linalg.norm(V[b] - V[d]):
                F += [(a, b, c), (a, c, d)]
            else:
                F += [(a, b, d), (b, c, d)]
            FG += [K.gid(G[i, j])] * 2
    s = len(V)
    V.append(R[0].mean(0))
    e = len(V)
    V.append(R[-1].mean(0))
    for j in range(m):
        F.append((s, (j + 1) % m, j))
        FG.append(K.gid(cap0))
        F.append((e, (n - 1) * m + j, (n - 1) * m + (j + 1) % m))
        FG.append(K.gid(cap1))
    mesh = K.Mesh(np.array(V), np.array(F), np.array(FG))
    if K._signed_volume(mesh.v, mesh.f) < 0:
        mesh.f = mesh.f[:, ::-1].copy()
    return mesh


def hollow(R, t=PLATE):
    """A thin-walled stand-in of loft(R) for mass: outer solid minus the rings
    shrunk toward their centroids by t (inner shell wound inward)."""
    R = np.asarray(R, float)
    c = R.mean(1, keepdims=True)
    d = R - c
    L = np.linalg.norm(d, axis=2, keepdims=True)
    Ri = c + d * np.clip(1 - t / np.maximum(L, 1e-6), 0.2, 1)
    ax = R[-1].mean(0) - R[0].mean(0)
    ax = ax / max(np.linalg.norm(ax), 1e-9)
    Ri[0] += ax * t
    Ri[-1] -= ax * t
    out, inn = loft(R, 'glaze'), loft(Ri, 'glaze')
    inn.f = inn.f[:, ::-1].copy()
    return K.merge(out, inn)


def ring(c, U, V, ru, rv, ang):
    """Points c + ru cos(a) U + rv sin(a) V."""
    ang = np.asarray(ang, float)
    return np.asarray(c, float) + np.outer(ru * np.cos(ang), U) + np.outer(rv * np.sin(ang), V)


def deg(*a):
    return np.radians(np.array(a, float))


def bone(n):
    return K.SKEL[n]


def skin_rigid(mesh, k=0):
    mesh.vj = np.zeros((len(mesh.v), 4), np.int64)
    mesh.vj[:, 0] = k
    mesh.vw = np.zeros((len(mesh.v), 4))
    mesh.vw[:, 0] = 1
    return mesh


def mirror(mesh):
    out = K.mirror_x(mesh)
    out.vj = None if mesh.vj is None else mesh.vj.copy()
    out.vw = None if mesh.vw is None else mesh.vw.copy()
    return out


def mir(p):
    return np.asarray(p, float) * [-1, 1, 1]


# --------------------------------------------------------------------------- skeleton
UA, LA, HA = 0.215, 0.195, 0.115       # upper arm, forearm, hand (real m; stocky: 0.252, 0.217, 0.148)
THIGH, SHIN = 0.205, 0.205             # (stocky: 0.296, 0.292)
ANK = np.array([0.104, 0.074, -0.010])
TOE = np.array([0.104, 0.017, 0.112])
HELM_TOP = 0.235                       # helm crown above the head joint
PLUME = False                          # the feather plume on the helm (the page hangs it on the 'plume' socket)
TORSO_W, TORSO_Z = 0.91, 0.95          # torso slimming: half width, depth (of TORSO_D and the padded skirt)


def chibi_bones():
    """restyle's bone list re-proportioned: canonical units (x S at build)."""
    S = K.S
    old = {b[0]: b for b in restyle.NEW_BONES}
    real = lambda p: np.asarray(p, float) * S
    hip0 = real(old['thigh_l'][2])
    hip_y = ANK[1] + np.sqrt(THIGH ** 2 + 0.0) + SHIN - 0.004
    drop = np.array([0.0, hip0[1] - hip_y, 0.0])
    hip = hip0 - drop
    knee = (hip + ANK) / 2 + np.array([0.006, 0.0, 0.014])
    sh = real(old['upperarm_l'][2]) - drop
    a45 = K._A45
    el = sh + UA * a45
    wr = el + LA * a45
    he = wr + HA * a45
    J = {'upperarm_l': (sh, el), 'lowerarm_l': (el, wr), 'hand_l': (wr, he), 'thigh_l': (hip, knee),
         'calf_l': (knee, ANK), 'foot_l': (ANK, TOE)}
    out = []
    for n, par, h, t, ref in restyle.NEW_BONES:
        if n in J:
            H, T = J[n]
        elif n == 'root':
            H, T = real(h), real(t)
        else:
            H, T = real(h) - drop, real(t) - drop
            if n == 'clavicle_l':
                T = sh
            if n == 'head':
                T = np.array([0.0, H[1] + HELM_TOP, 0.0])
        out.append((n, par, tuple(H / S), tuple(T / S), ref))
    return out, float(drop[1])


# --------------------------------------------------------------------------- helmet
OCT = deg(*(22.5 + 45 * np.arange(8)))   # flat face straight ahead (+Z)
HEX = deg(*(30 + 60 * np.arange(6)))


# The head is a mannequin's: a featureless egg, chin a little forward, on a plain neck.
# HEAD_EGG rows (dy above the head joint, half width, z centre, half depth) of the bare
# bisque head; the helmet is the same egg grown by HELM_GAP, a snug glazed shell.
HEAD_EGG = [(-0.030, 0.036, 0.018, 0.038), (-0.003, 0.072, 0.013, 0.083), (0.039, 0.094, 0.006, 0.106),
            (0.093, 0.103, 0.000, 0.115), (0.149, 0.097, -0.006, 0.109), (0.196, 0.076, -0.010, 0.085),
            (0.225, 0.045, -0.011, 0.050), (0.237, 0.013, -0.011, 0.016)]
HELM_GAP = 0.010                          # helmet shell stands this far off the bare head
SEG12 = deg(*(15 + 30 * np.arange(12)))    # flat facet straight ahead (+Z)


def egg_rings(rows, hy, seg=SEG12):
    return [np.stack([rx * np.sin(seg), np.full(len(seg), hy + dy), zc + rz * np.cos(seg)], 1)
            for dy, rx, zc, rz in rows]


def helm_rows():
    """The bare-head egg grown by HELM_GAP, with a rim under the chin round the neck."""
    g = HELM_GAP
    rows = [(HEAD_EGG[0][0] - 0.014, 0.050, 0.014, 0.054)]     # the gilt rim round the neck
    rows += [(dy, rx + g, zc, rz + g) for dy, rx, zc, rz in HEAD_EGG[1:-1]]
    rows.append((HEAD_EGG[-1][0] + 0.008, 0.016, -0.010, 0.018))
    return rows


def helmet():
    hy = bone('head').head[1]
    R = egg_rings(helm_rows(), hy)
    G = np.full((len(R) - 1, len(SEG12)), 'glaze', object)
    G[0, :] = 'trim'                      # gilt rim under the chin
    shell = loft(R, G, cap0='trim', cap1='glaze')
    cols = [np.concatenate(R[:4]), np.concatenate(R[3:])]
    sock = {'plume': (np.array([0.0, R[-1][0, 1] - 0.004, -0.040]), K.unit(np.array([0.0, 0.88, -0.48])))} if PLUME else {}
    p = K.Part('helmet', shell, 'head', bone('head').head, orient='head', colliders=cols, sockets=sock,
               hit_zone='head', notes='mannequin-head helm: a snug glazed egg over the bare head, gilt rim')
    p.phys_mesh = hollow(R, 0.004)
    return [p]


# --------------------------------------------------------------------------- torso
# (dy from spine_02's head, half width, front, back); centre plane z = 0.
TORSO_D = [(-0.172, 0.196, 0.142, 0.132), (-0.124, 0.194, 0.148, 0.138), (0.072, 0.208, 0.172, 0.154),
           (0.188, 0.152, 0.108, 0.104)]
TORSO = []


def torso_plate(front):
    a = deg(-90, -50, -14, 14, 50, 90) if front else deg(90, 130, 166, 194, 230, 270)
    R = []
    for y, w, zf, zb in TORSO:
        z = (zf if front else zb) * np.cos(a)
        R.append(np.stack([w * np.sin(a), np.full(6, y), z], 1))
    G = np.full((len(TORSO) - 1, 6), 'glaze', object)
    G[0, :5] = 'trim'                             # lower rim (quad 5 is the hidden chord)
    G[1:3, 2] = 'cloth'                           # the tabard stripe
    G[2, :2] = G[2, 3:5] = 'glaze'
    mesh = loft(R, G, cap0='glaze', cap1='trim')
    sp = bone('spine_02')
    y = sp.head[1] + 0.046
    if front:
        zf = float(np.interp(y, [r[0] for r in TORSO], [r[2] for r in TORSO]))
        s = {'emblem': (np.array([0.0, y, zf + 0.010]), np.array([0.0, 0.0, 1.0]))}
    else:
        zb = float(np.interp(y + 0.03, [r[0] for r in TORSO], [r[3] for r in TORSO]))
        s = {'back': (np.array([0.0, y + 0.03, -zb - 0.010]), np.array([0.0, 0.0, -1.0]))}
    p = K.Part('breastplate' if front else 'backplate', mesh, 'spine_02', sp.head, orient='spine_02',
               colliders=[np.concatenate(R[:2]), np.concatenate(R[1:])], sockets=s,
               hit_zone='chest' if front else 'back')
    p.phys_mesh = hollow(R)
    return p


# --------------------------------------------------------------------------- arms
def arm_frame(side):
    """(origin, along, front, out) of the upper arm."""
    b = bone('upperarm_' + side)
    return b.head, b.y, b.z, b.lateral


def pauldron(side):
    sh = bone('upperarm_' + side).head
    m = 1.0 if side == 'l' else -1.0
    # the cop: a broad faceted cap over the joint, sitting on the plates; rows
    # (dy, dx out, r out, r fwd, k): k scales the cop's neck-side half, so the pad
    # stays broad over the arm but its upper flange keeps off the helm
    rows = [(0.097, 0.022, 0.050, 0.058, 0.8), (0.064, 0.034, 0.112, 0.122, 0.8), (-0.012, 0.048, 0.128, 0.132, 0.9)]
    R = []
    for dy, dx, rx, rz, kin in rows:
        c = sh[0] + m * dx
        r = ring([c, sh[1] + dy, 0.0], [m, 0, 0], [0, 0, 1], rx, rz, OCT)
        inner = np.cos(OCT) < 0
        r[inner, 0] = c + (r[inner, 0] - c) * kin
        R.append(r)
    G = np.full((2, 8), 'cloth', object)
    G[1, :] = 'glaze'
    cop = loft(R, G, cap0='cloth', cap1='trim')
    o, Y, Z, X = arm_frame(side)        # X: outward from the arm, Z: forward
    # one full-ring lame round the arm: turning the arm in its socket shows no gap
    R1 = [ring(o + Y * d + X * lift, X, Z, r, r, HEX) for d, r, lift in ((0.004, 0.090, 0.010), (0.104, 0.080, 0.006))]
    l1 = loft(R1, 'glaze', cap0='glaze', cap1='trim')
    cop = skin_rigid(cop, 0)               # local joints [armour bone, upperarm]
    l1.vj = np.tile([0, 1, 0, 0], (len(l1.v), 1))
    l1.vw = np.tile([0.3, 0.7, 0, 0], (len(l1.v), 1))
    mesh = K.merge(cop, l1)
    cols = [np.concatenate(R), np.concatenate(R1)]
    p = K.Part('pauldron', mesh, 'clavicle_' + side, sh, side=side, orient='upperarm_' + side, colliders=cols,
               sockets={'roundel': (R[1].mean(0) + np.array([m * 0.05, 0.0, 0.0]),
                                    K.unit(np.array([m * 0.55, 0.83, 0.0])))},
               constraint={'type': 'copy_rotation', 'source': 'upperarm_' + side, 'factor': 0.3, 'swing_only': True},
               hit_zone='shoulder', mirror=False)
    p.skin = ['armor_pauldron_' + side, 'upperarm_' + side]
    p.phys_mesh = K.merge(hollow(R), hollow(R1))
    return p


def limb(name, bname, side, rows, parent=None, orient=None, pivot=None, constraint=None, hit=None,
         arc=None, groups=None, sockets=None, push=0.0):
    """A plate tube along bone `bname`: rows (d along the bone, r out, r forward)."""
    b = bone(bname)
    Y, Z, X = b.y, b.z, b.lateral
    ang = HEX if arc is None else arc
    R = [ring(b.head + Y * d + X * push, X, Z, ro, rf, ang) for d, ro, rf in rows]
    G = np.full((len(rows) - 1, len(ang)), 'glaze', object)
    for k, g in (groups or {}).items():
        G[k, :] = g
    mesh = loft(R, G, cap0='glaze', cap1='glaze')
    p = K.Part(name, mesh, parent or bname, b.head if pivot is None else pivot, side=side,
               orient=orient or bname, colliders=[np.concatenate(R)], constraint=constraint,
               hit_zone=hit or name, sockets=sockets or {}, mirror=False)
    p.phys_mesh = hollow(R)
    return p


def arms(side):
    out = [pauldron(side)]
    out.append(limb('rerebrace', 'upperarm_' + side, side,
                    [(0.080, 0.052, 0.050), (UA - 0.008, 0.050, 0.048)], hit='upper_arm'))
    wr = bone('hand_' + side)
    # a stubby forearm with a flared gauntlet cuff at the wrist
    out.append(limb('vambrace', 'lowerarm_' + side, side,
                    [(-0.020, 0.054, 0.052), (LA - 0.050, 0.045, 0.043), (LA + 0.004, 0.058, 0.056)],
                    hit='forearm', groups={1: 'trim'}, sockets={'wrist': (wr.head - wr.y * 0.012, wr.y)}))
    return out


def legs(side):
    cu = limb('cuisse', 'thigh_' + side, side, [(0.000, 0.076, 0.088), (THIGH - 0.035, 0.062, 0.068)],
              hit='thigh', push=0.010)
    c = bone('calf_' + side)
    po = limb('poleyn', 'calf_' + side, side, [(-0.040, 0.06, 0.06), (0.040, 0.06, 0.06)],
              parent='thigh_' + side, orient='calf_' + side, pivot=c.head,
              constraint={'type': 'copy_rotation', 'source': 'calf_' + side, 'factor': 0.5}, hit='knee')
    # the poleyn is a forward arc (knee cop) with a gilt ridge
    R = [ring(c.head + c.y * d, c.z, c.lateral, rf, ro, deg(-95, -45, 0, 45, 95))
         for d, ro, rf in [(-0.044, 0.060, 0.062), (0.0, 0.070, 0.082), (0.042, 0.058, 0.060)]]
    G = np.full((2, 5), 'glaze', object)
    G[:, 1:3] = 'trim'
    po.mesh = loft(R, G)
    po.colliders = [np.concatenate(R)]
    po.phys_mesh = hollow(R)
    return [cu, po]


# --------------------------------------------------------------------------- body
BIDX = None


def _skin_to(mesh, bname):
    return skin_rigid(mesh, BIDX[bname])


# The body under the plates: a bisque artist's mannequin. Rigid segments, one bone
# each, meet at ball joints (shoulder, elbow, hip, knee), so bending a joint never
# opens a gap or stretches a face. Every segment stays inside the plate that covers
# it (fit checked by body_fit.py); between plates (elbows, knees, neck) it shows.
# Rows: (d along the bone, half width on `lateral`, half depth on `z`).
UA_ROWS = [(0.088, 0.034, 0.033), (0.140, 0.033, 0.032), (UA - 0.012, 0.029, 0.028)]   # inside the rerebrace
UA_ROOT = [(0.010, 0.029, 0.029), (0.095, 0.034, 0.033)]   # shoulder to rerebrace: shown only without the pauldron
FA_ROWS = [(0.020, 0.031, 0.030), (0.100, 0.029, 0.028), (LA - 0.010, 0.023, 0.022)]
TH_ROWS = [(0.030, 0.048, 0.050), (0.110, 0.045, 0.047), (THIGH - 0.020, 0.040, 0.041)]
BALL = {'shoulder': 0.030, 'elbow': 0.034, 'hip': 0.050, 'knee': 0.043}
NECK_R = 0.034
NECK_Y = [0.930, 0.966, 0.990]       # neck rings (real m, rest) below the one inside the head
NECK_HEAD_W = [0.0, 0.5, 1.0, 1.0]   # each ring's weight on the head (the rest on the neck bone): the
                                     # neck rides with the head from just under the helm rim up
# The shoulder ball sits on the joint pivot, which the pauldron also turns about, so the
# cop and lame never cut it. The cop follows only 30% of the arm's swing: a rigid arm root
# showed through it (body_fit.py), even skinned like the lame. So the arm between the ball and
# the rerebrace is its own node, `arm_roots`, hidden while the pauldron is on and shown once
# it shatters.
SHOULDER_OUT = 0.0
# trunk rows (y, half width, front, back), real metres at rest: chest on spine_02, waist on
# spine_01, hips on pelvis
CHEST = [(0.600, 0.108, 0.080, 0.076), (0.700, 0.124, 0.098, 0.090), (0.820, 0.140, 0.110, 0.100),
         (0.895, 0.128, 0.090, 0.084), (0.932, 0.080, 0.060, 0.056)]
WAIST = [(0.560, 0.112, 0.082, 0.078), (0.640, 0.104, 0.078, 0.072), (0.700, 0.110, 0.082, 0.076)]
HIPS = [(0.452, 0.118, 0.082, 0.080), (0.510, 0.128, 0.090, 0.086), (0.560, 0.112, 0.082, 0.076)]
OCT8 = OCT


def ball(c, r, n=8, lat=3):
    """A low-poly sphere: `lat` rings between the poles."""
    th = np.linspace(0, np.pi, lat + 2)[1:-1]
    R = [ring([c[0], c[1] + r * np.cos(t), c[2]], [1, 0, 0], [0, 0, 1], r * np.sin(t), r * np.sin(t), deg(*(360 / n * np.arange(n))))
         for t in th]
    m = loft(R[::-1], 'bisque', 'bisque', 'bisque')
    return m


def trunk(rows):
    R = [np.stack([w * np.sin(OCT8), np.full(8, y), np.where(np.cos(OCT8) > 0, zf, zb) * np.cos(OCT8)], 1)
         for y, w, zf, zb in rows]
    return loft(R, 'bisque', 'bisque', 'bisque')


def seg(bname, rows, n=OCT8):
    b = bone(bname)
    R = [ring(b.head + b.y * d, b.lateral, b.z, ru, rv, n) for d, ru, rv in rows]
    return loft(R, 'bisque', 'bisque', 'bisque')


def mannequin_parts():
    """The bisque mannequin as named parts: egg head, neck, trunk, limbs and ball joints.
    Rigid per bone except the neck, whose top ring rides with the head."""
    out = []
    hd = bone('head')
    out.append(('head', _skin_to(loft(egg_rings(HEAD_EGG, hd.head[1]), 'bisque', 'bisque', 'bisque'), 'head')))
    nk = bone('neck')
    ys = NECK_Y + [hd.head[1] + 0.030]
    neck = loft([ring([0, y, nk.head[2]], [1, 0, 0], [0, 0, 1], NECK_R, NECK_R * 1.05, OCT8) for y in ys],
                'bisque', 'bisque', 'bisque')
    k = np.abs(neck.v[:, 1][:, None] - np.array(ys)[None]).argmin(1)
    wh = np.array(NECK_HEAD_W)[k]                  # weight on the head, per ring
    neck.vj = np.zeros((len(neck.v), 4), np.int64)
    neck.vw = np.zeros((len(neck.v), 4))
    neck.vj[:, 0], neck.vj[:, 1] = BIDX['neck'], BIDX['head']
    neck.vw[:, 0], neck.vw[:, 1] = 1 - wh, wh
    out.append(('neck', neck))
    out.append(('chest', _skin_to(trunk(CHEST), 'spine_02')))
    out.append(('waist', _skin_to(trunk(WAIST), 'spine_01')))
    out.append(('hips', _skin_to(trunk(HIPS), 'pelvis')))
    for s in ('l', 'r'):
        ua = bone('upperarm_' + s)
        out.append(('shoulder_' + s, _skin_to(ball(ua.head + ua.y * SHOULDER_OUT, BALL['shoulder']), 'upperarm_' + s)))
        out.append(('upperarm_' + s, _skin_to(seg('upperarm_' + s, UA_ROWS), 'upperarm_' + s)))
        out.append(('elbow_' + s, _skin_to(ball(bone('lowerarm_' + s).head, BALL['elbow']), 'lowerarm_' + s)))
        out.append(('forearm_' + s, _skin_to(seg('lowerarm_' + s, FA_ROWS), 'lowerarm_' + s)))
        out.append(('hip_' + s, _skin_to(ball(bone('thigh_' + s).head, BALL['hip']), 'thigh_' + s)))
        out.append(('thigh_' + s, _skin_to(seg('thigh_' + s, TH_ROWS), 'thigh_' + s)))
        out.append(('knee_' + s, _skin_to(ball(bone('calf_' + s).head, BALL['knee']), 'calf_' + s)))
    return out


# Mannequin parts always inside a plate (or the skirt) while the armour is whole: their own
# node, flagged `covered`, which the battle crowd (whose units keep their armour) leaves out.
COVERED = ('head', 'chest', 'waist', 'hips', 'shoulder_l', 'shoulder_r', 'upperarm_l', 'upperarm_r',
           'forearm_l', 'forearm_r', 'hip_l', 'hip_r')


def mannequin(covered=None):
    """The mannequin merged: all of it, or only the covered (True) / open (False) parts."""
    return K.merge(*[m for n, m in mannequin_parts() if covered is None or (n in COVERED) == covered])


def arm_roots():
    """[(node name, mesh, piece)]: the upper arm from the shoulder ball to the rerebrace,
    shown only once `piece` (the pauldron over it) is gone."""
    return [('underlayer_armroot_' + s, _skin_to(seg('upperarm_' + s, UA_ROOT), 'upperarm_' + s), 'pauldron_' + s)
            for s in ('l', 'r')]


def extra_underlayers():
    """rigkit hook: the covered mannequin and the two arm roots, each its own underlayer node."""
    out = [('underlayer_mannequin', mannequin(covered=True), {'covered': True})]
    return out + [(n, m, {'shown_without': p}) for n, m, p in arm_roots()]


def underlayer_parts():
    """The padded skirt, short boots and stubby sabatons, named."""
    parts = []
    py = bone('pelvis').head[1]
    rows = [(-0.105, 0.192, 0.146, 0.136), (0.060, 0.156, 0.112, 0.104)]
    rows = [(dy, w * kw, zf * TORSO_Z, zb * TORSO_Z) for (dy, w, zf, zb), kw in zip(rows, (0.95, TORSO_W))]
    R = [np.stack([w * np.sin(OCT), np.full(8, py + dy), np.where(np.cos(OCT) > 0, zf, zb) * np.cos(OCT)], 1)
         for dy, w, zf, zb in rows]
    sk = loft(R, 'gambeson', 'gambeson', 'gambeson')
    sk.vj = np.zeros((len(sk.v), 4), np.int64)
    sk.vw = np.zeros((len(sk.v), 4))
    sk.vj[:, 0] = np.where(sk.v[:, 1] < py + 0.03, BIDX['pelvis'], BIDX['spine_01'])
    sk.vw[:, 0] = 1
    parts.append(('skirt', sk))
    for side in ('l', 'r'):
        c = bone('calf_' + side)
        R = [ring(c.head + c.y * d, c.lateral, c.z, ro, rf, HEX)
             for d, ro, rf in [(0.030, 0.054, 0.058), (SHIN + 0.004, 0.050, 0.056)]]
        parts.append(('boot_' + side, _skin_to(loft(R, 'leather', 'leather', 'leather'), 'calf_' + side)))
        f = bone('foot_' + side)
        x = f.head[0]
        st = [(-0.055, 0.050, 0.052, 0.042), (0.105, 0.030, 0.046, 0.026)]
        R = [ring([x, y, z], [1, 0, 0], [0, 1, 0], hw, hh, HEX) for z, y, hw, hh in st]
        parts.append(('sabaton_' + side, _skin_to(loft(R, 'leather', 'leather', 'leather'), 'foot_' + side)))
    return parts


def underlayer_rts():
    """The padded skirt, short boots, stubby sabatons and the mannequin's open parts (neck,
    elbows, thighs, knees); the covered parts and the arm roots are their own nodes."""
    return K.merge(*[m for _, m in underlayer_parts()], mannequin(covered=False))


def fist_rts(side):
    """A small mitten round the grip axis (hand-local y = 0.065)."""
    b = bone('hand_' + side)
    R = [b.to_world(np.stack([ax * np.cos(HEX), np.full(6, y), az * np.sin(HEX)], 1))
         for y, ax, az in [(-0.004, 0.026, 0.028), (0.054, 0.032, 0.040), (0.104, 0.020, 0.024)]]
    return loft(R, 'leather', 'leather', 'leather')


def rig_underlayer():
    """Replaces rigkit.underlayer: the skirt and boots plus two fists."""
    body = underlayer_rts()
    parts = [body]
    for side in ('l', 'r'):
        parts.append(_skin_to(fist_rts(side), 'hand_' + side))
    return K.merge(*parts)


# --------------------------------------------------------------------------- sword
def sword():
    """A thick low-poly longsword. Sword-local frame as props/sword.py:
    origin at the crossguard centre, +Y to the tip (0.72), +Z true edge,
    flats +-X, pommel end at y = -0.232, grips at -0.055 / -0.155."""
    TIP, POM = 0.72, -0.232

    def hexsec(y, hz, hx):        # edges at +-Z, flats facing +-X
        return np.array([[0, y, hz], [hx, y, 0.42 * hz], [hx, y, -0.42 * hz], [0, y, -hz],
                         [-hx, y, -0.42 * hz], [-hx, y, 0.42 * hz]])
    rows = [(0.000, 0.038, 0.0110), (0.420, 0.031, 0.0095), (0.590, 0.025, 0.0085)]
    R = [hexsec(*r) for r in rows]
    G = np.full((2, 6), 'blade', object)
    G[0, 1] = G[0, 4] = 'rune'            # the fuller flats glow (both faces)
    blade = loft(R, G, cap0='blade', cap1='blade')
    v = blade.v                            # point: the far cap's centre becomes the tip
    tipv = np.array([0.0, TIP, 0.0])
    v[np.all(np.isclose(v, R[-1].mean(0)), axis=1)] = tipv
    blade.v = v
    # crossguard: a chunky square bar along Z
    cg = [ring([0, -0.004, z], [1, 0, 0], [0, 1, 0], 0.019, 0.021, deg(45, 135, 225, 315)) for z in (-0.125, 0.125)]
    guard = loft(cg, 'trim', 'trim', 'trim')
    grip = loft([ring([0, y, 0], [1, 0, 0], [0, 0, 1], r, r, HEX) for y, r in
                 [(-0.020, 0.019), (-0.192, 0.019)]], 'leather', 'leather', 'leather')
    pc = POM + 0.034
    pom = loft([ring([x, pc, 0], [0, 1, 0], [0, 0, 1], r, r, HEX) for x, r in
                [(-0.017, 0.036), (0.017, 0.036)]], 'trim', 'trim', 'trim')
    mesh = K.merge(blade, guard, grip, pom)
    up = (0.0, 1.0, 0.0)
    sockets = {
        'grip_main': ((0.0, -0.055, 0.0), up), 'grip_off': ((0.0, -0.155, 0.0), up),
        'halfsword': ((0.0, 0.37, 0.0), up), 'murder_a': ((0.0, 0.59, 0.0), up),
        'murder_b': ((0.0, 0.48, 0.0), up), 'percussion': ((0.0, 0.52, 0.0), up),
        'tip': ((0.0, TIP, 0.0), up), 'pommel': ((0.0, POM, 0.0), (0.0, -1.0, 0.0)),
        'rune': ((0.0, 0.25, 0.0), (1.0, 0.0, 0.0))}
    colliders = [np.concatenate(R[:2]), np.concatenate([R[1], R[2], tipv[None]]),
                 np.concatenate([cg[0], np.array([[0, 0, 0.0]])]), np.concatenate([cg[1], np.array([[0, 0, 0.0]])]),
                 np.concatenate([grip.v, pom.v])]
    notes = ('Chibi longsword, 0.95 m (oversized against the 1.1 m knight): 76 mm wide at the cross, 22 mm thick, '
             'hexagonal section with glowing fuller flats (rune), square bar guard, hexagonal grip and pommel. '
             'Frame and sockets as before. Colliders: blade base, blade tip, guard halves, grip+pommel.')
    return {'mesh': mesh, 'sockets': sockets, 'colliders': colliders, 'notes': notes, 'mass_kg': 1.6}


# --------------------------------------------------------------------------- assembly
DROP = None


def apply():
    global BIDX, DROP
    restyle.apply()
    if DROP is None:                       # the chibi skeleton, once
        K._BONES, DROP = chibi_bones()
        K.SKEL = K._build_skeleton()
        assert list(K.SKEL.keys()) == K.BONE_ORDER
        y2 = K.SKEL['spine_02'].head[1]
        TORSO[:] = [(y2 + dy, w * TORSO_W, zf * TORSO_Z, zb * TORSO_Z) for dy, w, zf, zb in TORSO_D]
    if 'cloth' not in K.GROUPS:
        K.GROUPS.append('cloth')
        K.DENSITY['cloth'] = 400.0
        K.MATERIALS['cloth'] = ('8e2a22', 0.0, 0.85)
    BIDX = {n: i for i, n in enumerate(K.BONE_ORDER)}
    rigkit.underlayer = rig_underlayer
    rigkit.extra_underlayers = extra_underlayers
    global FIRST
    if FIRST:
        FIRST = False
        base = K.GLB.mesh

        def mesh_with_mask(self, name, mesh, joint=None, crease=38.0, material=None):
            mi = base(self, name, mesh, joint=joint, crease=crease, material=material)
            # COLOR_0 = (1, 1, 1, house): house = 1 where the per-instance house colour applies
            for pr in self.j['meshes'][mi]['primitives']:
                mname = self.j['materials'][pr['material']]['name']
                if mname == 'collider':
                    continue
                n = self.j['accessors'][pr['attributes']['POSITION']]['count']
                col = np.ones((n, 4))
                col[:, 3] = 1.0 if mname == 'cloth' else 0.0
                pr['attributes']['COLOR_0'] = self.accessor(col, 5126, 'VEC4', 34962)
            return mi
        K.GLB.mesh = mesh_with_mask


def pieces():
    apply()
    out = helmet() + [torso_plate(True), torso_plate(False)]
    for s in ('l', 'r'):
        out += arms(s) + legs(s)
    return out


def torso_hull(step=0.02):
    """Rows (y, half-width, z front, z back) of the armoured torso, rest pose."""
    T = np.array(TORSO)
    rows = []
    for y in np.arange(T[0, 0], T[-1, 0] + 1e-6, step):
        w, zf, zb = (np.interp(y, T[:, 0], T[:, k]) for k in (1, 2, 3))
        rows.append([float(y), w + 0.004, zf + 0.008, -(zb + 0.006)])
    return np.round(rows, 4).tolist()


def tri_report(ps, sw, under):
    rep = {p.full_name: p.mesh.tris for p in ps}
    rep['underlayer'] = under.tris
    for n, m, _ in extra_underlayers():
        rep[n] = m.tris
    rep['sword'] = sw['mesh'].tris
    rep['TOTAL'] = sum(rep.values())
    return rep
