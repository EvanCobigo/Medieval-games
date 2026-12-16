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
HELM_W, HELM_Z = 0.90, 0.90           # helm bowl scale, half width and depth (arms clear it in the oberhau wind-up)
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


def helmet():
    """Bucket helm: an 8-facet pot with a flat lid. Gilt rim -> flared neck -> straight sides with a
    horizontal eye slit split by a gilt nasal bar -> shoulder -> gilt chamfer -> a flat house-colour
    lid. The head shape underneath is untouched."""
    hy = bone('head').head[1]
    # (dy, half width, front, back); the rim (row 0) keeps its size so it still closes on the neck
    # and the pauldron cops clear the widest rings (rows 2-3)
    rows = [(-0.075, 0.084, 0.096, 0.086), (-0.042, 0.114, 0.132, 0.114),
            (0.072, 0.152, 0.166, 0.143), (0.106, 0.152, 0.166, 0.143), (0.200, 0.148, 0.160, 0.138),
            (HELM_TOP, 0.126, 0.138, 0.120)]
    rows = rows[:1] + [(dy, rx * HELM_W, zf * HELM_Z, zb * HELM_Z) for dy, rx, zf, zb in rows[1:]]
    R = []
    for dy, rx, zf, zb in rows:
        s, c = np.sin(OCT), np.cos(OCT)
        R.append(np.stack([rx * s, np.full(8, hy + dy), np.where(c > 0, zf, zb) * c], 1))
    G = np.full((len(rows) - 1, 8), 'glaze', object)
    G[0, :] = 'trim'                      # gilt rim round the neck
    G[4, :] = 'trim'                      # gilt chamfer under the lid
    G[2, 7] = 'trim'                      # nasal bar (quad 7 faces front)
    for j in (6, 0):                      # the eye slit either side of the bar
        G[2, j] = 'leather'
    shell = loft(R, G, cap0='glaze', cap1='cloth')     # the lid in house colour
    # crest: a gilt fin fore and aft over the crown
    yt = hy + HELM_TOP
    st = [(0.118 * HELM_Z, 0.000, 0.022), (0.010, 0.000, 0.060), (-0.110 * HELM_Z, 0.000, 0.030)]
    C = [np.array([[-0.017, yt - 0.006, z], [0.0, yt + h, z], [0.017, yt - 0.006, z]]) for z, _, h in st]
    crest = loft(C, 'trim', 'trim', 'trim')
    mesh = K.merge(shell, crest)
    cols = [np.concatenate(R[:3]), np.concatenate(R[2:] + C)]
    sock = {'plume': (np.array([0.0, yt + 0.004, -0.095 * HELM_Z]), K.unit(np.array([0.0, 0.88, -0.48])))} if PLUME else {}
    p = K.Part('helmet', mesh, 'head', bone('head').head, orient='head', colliders=cols, sockets=sock,
               hit_zone='head', notes='chibi bucket helm, house-colour crown, gilt crest')
    p.phys_mesh = K.merge(hollow(R, 0.004), crest)     # a 4 mm shell: the bucket is oversized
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


def underlayer_rts():
    """Only what shows between plates: the padded skirt, short boots, stubby sabatons."""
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
    parts.append(sk)
    for side in ('l', 'r'):
        c = bone('calf_' + side)
        R = [ring(c.head + c.y * d, c.lateral, c.z, ro, rf, HEX)
             for d, ro, rf in [(0.030, 0.054, 0.058), (SHIN + 0.004, 0.050, 0.056)]]
        parts.append(_skin_to(loft(R, 'leather', 'leather', 'leather'), 'calf_' + side))
        f = bone('foot_' + side)
        x = f.head[0]
        st = [(-0.055, 0.050, 0.052, 0.042), (0.105, 0.030, 0.046, 0.026)]
        R = [ring([x, y, z], [1, 0, 0], [0, 1, 0], hw, hh, HEX) for z, y, hw, hh in st]
        parts.append(_skin_to(loft(R, 'leather', 'leather', 'leather'), 'foot_' + side))
    return K.merge(*parts)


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
    rep['sword'] = sw['mesh'].tris
    rep['TOTAL'] = sum(rep.values())
    return rep
