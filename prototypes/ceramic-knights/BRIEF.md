<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Ceramic knight: modular armour brief (read all of it before modelling)

You are modelling ONE piece of armour for a 1.52 m (5 ft) knight in an
economy-first medieval RTS. The armour is **glazed ceramic plate with brass
(gilt) edging over a quilted gambeson**. Seven pieces are being modelled in
parallel by seven modellers; a shared kit and a placement contract make sure
they fit together when assembled. The person you work for wants every piece
**fully modelled as a solid**: real wall thickness, closed volume, not a
single-sided surface. Pieces are **medium-to-low poly** and **hollow** (there
is no head or face inside the helmet; there is a padded body mannequin for
fit only).

## Look

Reference images (open them with the Read tool):
- `/root/.claude/uploads/9d379068-110b-51d5-be47-0efe4daa288c/a8b421e7-image.jpg` (stylised plate knight, blue plume)
- `/root/.claude/uploads/9d379068-110b-51d5-be47-0efe4daa288c/f7ec45d9-image.jpg` (its front/back wireframe turnaround)
- `/root/.claude/uploads/9d379068-110b-51d5-be47-0efe4daa288c/c4bc563b-image.webp` (gold knight sketch sheet, sun roundels)

Stylised, chunky, readable silhouette at RTS camera distance; rounded,
slightly exaggerated forms; bold rolled edges (`bead`), brass edge bands
(`trim_rows`), a few rivets; clean low-poly faceting is fine. Real medieval
construction logic (overlapping lames, straps and buckles) but simplified.
Materials are groups: `glaze` (outer ceramic), `bisque` (unglazed inner
ceramic), `trim` (brass), `padding` (quilted cloth), `leather`, `iron`.
House colours are swapped later by group name, so just use the right groups.

## Where you work

Folder: this prototype folder (`prototypes/ceramic-knights/`)

- You may create and edit **only** `parts/<your_module>.py` (and scratch files
  under `out/`). Do NOT edit `armorkit.py`, `check_part.py`, `preview.*`,
  `BRIEF.md` or other modules' files: six other modellers depend on them. If
  the kit has a bug that blocks you, work around it inside your own module
  and say so in your report.
- You are authorised to write that file without asking. Do not ask the user
  questions; make sensible decisions and note them in your report.
- Run: `python3 check_part.py <your_module>`
  It builds, validates, applies your contract rules, exports GLBs, and renders
  a 3x3 contact sheet to `out/preview/<your_module>.png` (front, side, back,
  3/4, top, **section** with the cut wall shown red, two wireframes, from
  below). **Look at the PNG with the Read tool after every run** and judge the
  shape like an artist, not only the numbers. Iterate until it PASSES and
  looks good; about 6-14 runs is normal.
- For quick experiments: `cd .../armor && PYTHONPATH=pylib:. python3 -c "import armorkit as K; ..."`

## Conventions

- Metres. **Y up. The knight faces +Z. +X is the knight's LEFT.** A-pose:
  arms straight, 45 deg below horizontal.
- Model **the LEFT piece** (or the centre piece) in **world rest-pose
  coordinates**. The kit mirrors left pieces to the right and converts every
  piece into its armour bone's local frame for export. Never model the right.
- Bone frame: origin at bone head, +Y along the bone, +Z anterior, X = Y x Z.
  `bone.cyl(t, theta, r)` gives world points around a bone: t 0..1 along it,
  theta 0 = front, +pi/2 = **outer (lateral) side of a left limb** (or the
  knight's left for centre bones), pi = back, -pi/2 = inner (medial) side.

Key numbers (already scaled to 1.52 m):

| bone | head (joint) | tail | length |
|---|---|---|---|
| spine_02 (chest) | (0, 1.0857, 0) | (0, 1.2768, 0) | 0.191 |
| neck | (0, 1.2768, -0.004) | (0, 1.368, 0) | 0.091 |
| head | (0, 1.368, 0) | (0, 1.5287, 0) | 0.161 |
| clavicle_l | (0.0217, 1.2377, 0.026) | (0.165, 1.2377, 0) | 0.146 |
| upperarm_l (shoulder joint) | (0.165, 1.2377, 0) | (0.3431, 1.0596, 0) | 0.252 |
| lowerarm_l (elbow) | (0.3431, 1.0596, 0) | (0.4967, 0.9061, 0) | 0.217 |
| thigh_l (hip) | (0.0782, 0.8078, 0) | (0.0825, 0.4386, 0.0104) | 0.369 |
| calf_l (knee) | (0.0825, 0.4386, 0.0104) | (0.0869, 0.0738, -0.0104) | 0.365 |

Body proxy (padded body the armour sits on; `K.sdf` gives signed distance):
head ellipsoid centre (0, 1.4201, 0.0104), radii (0.0799, 0.106, 0.0921)
(arming cap included; chin ~1.314, crown ~1.526, eyes ~1.415-1.425); neck
radius ~0.052; torso is a loft of ellipses `K.torso_sections()` rows
(y, rx, rz, cz), chest widest at y~1.19 (rx 0.142, rz 0.1025, cz 0.010);
shoulder joint sphere r 0.0486; limb radii via `K.limb_radius(prim, t)` with
prims `upperarm_l` (0.047->0.038), `lowerarm_l` (0.039->0.030), `thigh_l`
(0.071->0.049), `knee_l` sphere 0.0495, `calf_l` (0.047->0.050 over the
first 30% of the shin).

## Kit API (`import armorkit as K`)

- `K.SKEL[name]` -> Bone: `.head .tail .length .x .y .z .lateral .R`,
  `.cyl(t, theta, r)`, `.at(t)`, `.t_of(points)`, `.to_local(p)`, `.to_world(q)`.
- `K.sdf(points, prims=None)`, `K.sdf_grad(points)`,
  `K.conform(points, offset, prims=None)` (pushes points along the proxy
  gradient until they sit `offset` m outside it; great for conforming a
  rough grid), `K.limb_radius(prim, t)`, `K.head_proxy()`, `K.torso_sections()`.
- `K.shell(P, thickness=0.005, mask=None, wrap_u=False, side='inner', outward='auto', bead=0.0, trim_rows=1, cell_group=None, outer='glaze', inner='bisque', rim='trim')`
  -> closed solid from a (nu, nv, 3) surface grid. `side='inner'` means P is
  the body-side surface and the wall grows outward (best for clearance).
  `mask` (cu, cv) of active cells (cu = nu if wrap_u else nu-1, cv = nv-1):
  masked-out cells become **holes with rim walls through the thickness**
  (eye slits, breaths, arm holes). Avoid two holes touching only at a corner.
  Coincident grid points are welded, so a collapsed row (a pole) is fine.
  `wrap_u=True` closes a full ring (do not repeat the first column).
  `thickness` may be an (nu, nv) array (e.g. quilted channels).
- `K.loft(rings, group, cap=True)` -> closed tube through (n_rings, m, 3)
  rings (ridges, plume holders, hinge pins, buckle frames).
- `K.rivet(p, n, r=0.0045, h=0.0025)` -> small closed dome rivet.
- `K.merge(*meshes)` -> one mesh; each input stays a separate closed
  component (overlapping lames, straps, rivets). Components may touch or
  sink slightly into each other; each must be closed on its own.
- `K.Part(name, mesh, parent, pivot, side='l' or None, orient=None, colliders='auto', collider_nseg=3, collider_axis=0, sockets={name: (pos, dir)}, constraint=None, hit_zone=..., notes='...')`
  `build()` in your module returns a Part (or a list of Parts). `colliders`
  may instead be a list of (k, 3) world point arrays, one convex hull each
  (<= 10 hulls; follow the shape's curvature with 3-8 hulls).

Minimal example (a plain tube, NOT a design to copy):

```python
import numpy as np
import armorkit as K

def build():
    b = K.SKEL['lowerarm_l']
    th = np.linspace(-0.85 * np.pi, 0.85 * np.pi, 14)   # u: around the arm
    t = np.linspace(0.1, 0.9, 8)                        # v: along the arm
    T, TH = np.meshgrid(t, th)                          # (nu, nv)
    P = K.conform(b.cyl(T, TH, K.limb_radius('lowerarm_l', T) + 0.004), 0.004)
    m = K.shell(P, thickness=0.005, bead=0.0015, trim_rows=1)
    return K.Part('vambrace', m, parent='lowerarm_l', pivot=b.head, side='l')
```

## Quality bar (all required)

1. `check_part.py` prints `RESULT: PASS`: every component is a closed,
   consistently wound volume; tris within budget; your contract rules pass.
2. Ceramic walls 4-6 mm thick, with thicker rolled edges (bead 1.5-3 mm) on
   free edges. The section view must show a continuous red wall.
3. Medium-to-low poly: spend triangles on silhouette and curvature, not on
   flat areas. Typical grids are 10-30 by 6-20.
4. Hollow: nothing inside the helmet; nothing fills any piece.
5. Rigging and physics prep: correct `parent`, `pivot`, `orient`, `side`,
   sockets and constraint as given in your task. Colliders follow the shape.
   Pivot is a joint centre, so the piece rotates correctly when the bone moves.
6. It reads as a stylised ceramic-and-brass knight piece that matches the
   references and sits snugly on the mannequin with no gaps that look broken.

## Report back (under 200 words)

Module path; tris per side; mass; components; the final check line; the
preview PNG path; design decisions; any kit problems you worked around.
