// PROTOTYPE - NOT FOR PRODUCTION
// SB.Body: turns the planned paths of dagger, free hand, feet, body centre and gaze into a whole human pose.
//
//   B = SB.Body.create(rig);  B.solve(T, t, dt, pose);  B.hit(point, impulse N s);  B.guess(T, t, out);  B.reset();
//   B.miss  metres the blade hand could not reach;  B.info  joint angles of the last step (radians) for checks.
//
// How it works. A "ghost" runs 0.275 s ahead: at that moment it finds the trunk that suits both hands, both legs and
// the hints best (hands pull the trunk like springs, posture pulls back). Its answers are smoothed over a short window
// that is centred ahead of now: hips furthest ahead, then chest, then shoulder. So the body starts first and is never
// abrupt. At time t itself only small corrections are made, then arms and legs are solved exactly on the paths.
//
// What T must give (all angles in radians, yaw + = own left, seen from above):
//   root.p centre of mass over the ground, root.yaw pelvis heading. Write yaw, twist and hands IN PHASE: the lead
//   (pelvis turn about 125 ms, chest 65, shoulder 40 before the hand) is added here.
//   body: crouch 0..1 lowers the pelvis by crouch * 0.42 m * height / 1.78; lean chest forward from vertical;
//   side chest towards own left; twist chest against pelvis; weight 0 rear .. 1 front; effort 0..1.
//   kneel 0..1 optional: rear knee to the floor. Give the rear foot roll 1 to 1.2; the hips go 0.41 m ahead of its ankle.
//   blade: p grip centre, d to the tip, edge (knife +z) a wish kept to about 30 degrees, grip 0 normal .. 1 ice-pick.
//   foot: p ground point under the ankle of the flat foot; roll > 0 turns about the ball, < 0 about the heel.
// guess(): body points for any t, without state: shR shL shoulder joints, neck base, head / chest / belly centres.
'use strict';
window.SB = window.SB || {};
(() => {
  const R = SB.Rig, I = R.I, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
  const PI = Math.PI, D = PI / 180, abs = Math.abs, sqrt = Math.sqrt, sin = Math.sin, cos = Math.cos, exp = Math.exp;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, ss = (x, a, b) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const wrap = a => a - 2 * PI * Math.round(a / (2 * PI));
  const soft = (x, w) => { x /= w; return x > 30 ? x * w : x < -30 ? 0 : w * Math.log(1 + exp(x)); };      // smooth max(0, x)
  const sig = x => x > 30 ? 1 : x < -30 ? 0 : 1 / (1 + exp(-x));
  const lim = (x, m) => m * Math.tanh(x / m);                                                                // smooth limit to +-m
  const smax = (a, b, w) => b + soft(a - b, w);
  /** Smooth clamp: free inside, bends over the last `w` before each end. */
  const sclamp = (x, a, b, w) => x > b - w ? b - w * exp(-(x - b + w) / w) : x < a + w ? a + w * exp(-(a + w - x) / w) : x;
  const cfg = (k, d) => (typeof tune !== 'undefined' && typeof CONFIG !== 'undefined' && CONFIG[k] ? tune[k] : d);
  const SIDE = ['R', 'L'], X = V(1, 0, 0), Y = V(0, 1, 0), m0 = new THREE.Matrix4(), qa = Q(), qb = Q(), qc = Q(), ta = V(), tb = V(), tc = V(), td = V();
  /** Yaw, then pitch forward, then lean to own left. */
  function eul(y, p, l, o) {
    const c1 = cos(p / 2), s1 = sin(p / 2), c2 = cos(y / 2), s2 = sin(y / 2), c3 = cos(l / 2), s3 = -sin(l / 2);
    return o.set(s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 - s1 * s2 * c3, c1 * c2 * c3 + s1 * s2 * s3);
  }
  const basis = (d, h, o) => { m0.makeBasis(d, h, tc.crossVectors(d, h)); return o.setFromRotationMatrix(m0); };

  // ---- Channels the ghost writes and the smoother reads ---------------------------------------
  const PX = 0, PY = 1, PZ = 2, YAW = 3, PIT = 4, ROL = 5, CHY = 6, FLX = 7, SID = 8, CRE = 9, HY = 13, HP = 14, HL = 15, ER = 16, PSI = 19, TIL = 20, EL = 21, HEEL = 24, LOAD = 26, EFF = 27, CH = 28;
  const GDT = 1 / 120, NG = 64, AHEAD = 0.275;
  // lead s, half window s, most the lead may shift the value
  const KER = []; const ker = (i, n, L, W, M) => { for (let k = 0; k < n; k++) KER[i + k] = { L, W, M }; };
  ker(PX, 3, .03, .075, .04); ker(YAW, 1, .15, .12, .8); ker(PIT, 2, .07, .12, .25); ker(CHY, 1, .095, .085, .6); ker(FLX, 2, .055, .10, .22);
  ker(CRE, 4, .055, .06, .3); ker(HY, 1, .03, .11, .3); ker(HP, 2, 0, .12, 1); ker(ER, 3, 0, .058, 1); ker(PSI, 1, 0, .058, 1); ker(TIL, 1, 0, .058, 1); ker(EL, 3, .005, .05, 1);
  ker(HEEL, 2, .02, .06, .3); ker(LOAD, 1, .07, .11, 1); ker(EFF, 1, 0, .2, 1);
  for (const k of KER) { k.n = Math.round(k.W / GDT); k.h = new Float64Array(2 * k.n + 1); let s = 0; for (let i = -k.n; i <= k.n; i++) s += k.h[i + k.n] = 1 + cos(PI * i / (k.n + 1)); for (let i = 0; i < k.h.length; i++) k.h[i] /= s; }

  // spine shares, low to high. Twist: 70 percent between pelvis and lower ribs (measured), little at the very bottom
  const TW = [.22, .46, .32], FL = [.42, .36, .22], SD = [.30, .42, .28];
  // stiffness of the 13 trunk variables: pelvis x y z, yaw pitch left, twist flex side, blade elevation + protraction, R then L
  const KG = [.9, .8, .9, .045, .30, .35, .018, .20, .16, .06, .012, .06, .012];     // ghost: free to follow the hands
  const KF = [5, 5, 5, .30, .9, .9, .05, .35, .35, .06, .016, .06, .016];            // now: shoulder gives first, hips hardly
  // where an arm likes to be: hand place (out, up, forward in arm lengths from the shoulder) and elbow direction there
  const POLE = [[0, -.2, .7, .42, -.86, -.25], [-.45, -.1, .55, .62, -.74, .15], [.5, -.2, .4, .05, -.85, -.5], [.05, .55, .5, .72, -.62, .05], [.1, -.75, .1, .5, .05, -.85],
    [-.1, -.45, .3, .62, -.40, -.62], [.2, -.4, -.25, .35, .1, -.92], [.15, .35, -.1, .85, -.35, .2], [-.45, .35, .45, .75, -.55, .3], [-.35, -.55, .35, .75, -.2, -.45], [.45, .4, .1, .35, -.85, -.1]];

  const mkS = () => { const f = () => ({ p: V(), yaw: 0, lift: 0, roll: 0, planted: true }); return { root: { p: V(), yaw: 0 }, blade: { p: V(), d: V(0, 0, 1), edge: V(), v: V(), grip: 0 }, free: { p: V(), fwd: V(0, 1, 0), palm: V(0, 0, 1), shape: null }, R: f(), L: f(), body: { crouch: 0, lean: 0, side: 0, twist: 0, weight: .5, effort: .3, kneel: -1 }, gaze: { p: V() }, hasEdge: false }; };
  const O = mkS(), own = (o, k, m) => { if (o[k] !== m && o[k]) m.copy(o[k]); o[k] = m; };
  const VK = { root: ['p'], blade: ['p', 'd', 'edge', 'v'], free: ['p', 'fwd', 'palm'], R: ['p'], L: ['p'], gaze: ['p'] };
  /** Ask T for everything at time t. Works whether T fills our vectors or hands back its own. */
  function sample(T, t, s) {
    const m = s.mine || (s.mine = Object.fromEntries(Object.entries(VK).map(([k, a]) => [k, a.map(n => s[k][n])])));
    s.blade.edge.set(0, 0, 0); s.blade.grip = 0; s.body.kneel = -1; s.body.effort = .3; s.body.weight = .5; s.R.lift = s.R.roll = s.L.lift = s.L.roll = 0; s.R.planted = s.L.planted = true;
    T.root(t, s.root); T.blade(t, s.blade); T.free(t, s.free); T.foot('R', t, s.R); T.foot('L', t, s.L); T.body(t, s.body); T.gaze(t, s.gaze);
    for (const k in VK) for (let i = 0; i < VK[k].length; i++) own(s[k], VK[k][i], m[k][i]);
    s.blade.d.normalize(); const e = s.blade.edge, d = s.blade.d; e.addScaledVector(d, -e.dot(d)); s.hasEdge = e.lengthSq() > 1e-3; if (s.hasEdge) e.normalize();
    const f = s.free; f.fwd.normalize(); f.palm.addScaledVector(f.fwd, -f.palm.dot(f.fwd)); if (f.palm.lengthSq() < 1e-6) f.palm.set(0, -f.fwd.z, f.fwd.y).addScaledVector(X, 1e-3); f.palm.normalize();
    return s;
  }

  class Body {
    constructor(rig) {
      this.rig = rig; this.k = rig.height / 1.78; const off = n => rig.off[I[n]];
      this.o = { s1: off('spine1'), s2: off('spine2'), s3: off('spine3'), nk: off('neck'), hd: off('head'), cR: off('clavR'), cL: off('clavL'), aR: off('armR'), aL: off('armL'), tR: off('thighR'), tL: off('thighL') };
      this.standY = rig.rest[0].y - .012; this.arm = {}; this.leg = {};
      for (const s of SIDE) {
        const a = rig.limb['arm' + s], h = rig.hand[s], l = rig.limb['leg' + s], g = V().copy(h.grip).sub(rig.rest[I['hand' + s]]);
        const inv = (d, hh) => { const u = V().copy(hh).addScaledVector(d, -hh.dot(d)).normalize(); return basis(d, u, Q()).invert(); };
        this.arm[s] = { s, sg: s === 'R' ? 1 : -1, la: a.la, lb: a.lb, L: a.la + a.lb, i1: inv(a.da, a.h), i2: inv(a.db, a.h), ih: inv(h.fwd, h.thumb), gf: g.dot(h.fwd), gt: g.dot(h.thumb), gp: g.dot(h.palm), ph: s === 'R' ? -1 : 1,
          E: V(), W: V(), u: V(), uf: V(), h: V(), e: V(), fwd: V(), th: V(), pa: V(), eb: V(), n: V(), P: V(), flex: 0, dev: 0, pron: 0, over: 0, psi: 0, a: 1 };
        this.leg[s] = { s, sg: s === 'R' ? -1 : 1, la: l.la, lb: l.lb, L: l.la + l.lb, i1: inv(l.da, l.h), i2: inv(l.db, l.h2), A: V(), rho: 0, u: V(), uf: V(), h: V(), e: V(), K: V() };
      }
      this.F = this.mkF(); this.GF = this.mkF(); this.HF = this.mkF(); this.q = new Float64Array(13); this.gq = new Float64Array(13); this.hq = new Float64Array(13); this.ref = new Float64Array(13);
      this.y = new Float64Array(CH); this.G = new Float64Array(NG * CH); this.J = [0, 0, 0].map(() => new Float64Array(13)); this.A = new Float64Array(169); this.b = new Float64Array(13);
      this.S = mkS(); this.GS = mkS(); this.HS = mkS(); this.info = { flex: 0, dev: 0, pron: 0, lflex: 0, ldev: 0, lpron: 0, kneeR: 0, kneeL: 0, twist: 0, headYaw: 0, loadR: .5, dorsR: 0, dorsL: 0 };
      this.shock = []; this.spr = SPR.map(() => [0, 0]); this.reset();
    }
    mkF() { const f = { Qp: Q(), Q1: Q(), Q2: Q(), Q3: Q(), cR: Q(), cL: Q(), P: V(), J1: V(), J2: V(), J3: V(), JN: V(), CR: V(), CL: V(), SR: V(), SL: V(), HR: V(), HL: V(), ax: [], x: V(), y: V(), z: V() }; for (let i = 0; i < 12; i++) f.ax.push(V()); return f; }
    /** Forget everything: the next solve starts from the paths alone. */
    reset() { this.t = null; this.miss = 0; this.shock.length = 0; for (const s of this.spr) s[0] = s[1] = 0; this.breath = this.rig.name === 'ink' ? 2 : 0; this.g = null; this.dq = null; this.wlOn = false; this.blink = 1.5; this.pain = 0; }

    // ---- Trunk: positions from the 13 variables, and how each variable moves a point ----------
    fk(q, F) {
      const o = this.o; eul(q[3], q[4], q[5], F.Qp); F.P.set(q[0], q[1], q[2]);
      F.J1.copy(o.s1).applyQuaternion(F.Qp).add(F.P); F.Q1.copy(F.Qp).multiply(eul(q[6] * TW[0], q[7] * FL[0], q[8] * SD[0], qa));
      F.J2.copy(o.s2).applyQuaternion(F.Q1).add(F.J1); F.Q2.copy(F.Q1).multiply(eul(q[6] * TW[1], q[7] * FL[1], q[8] * SD[1], qa));
      F.J3.copy(o.s3).applyQuaternion(F.Q2).add(F.J2); F.Q3.copy(F.Q2).multiply(eul(q[6] * TW[2], q[7] * FL[2], q[8] * SD[2], qa));
      F.JN.copy(o.nk).applyQuaternion(F.Q3).add(F.J3);
      F.CR.copy(o.cR).applyQuaternion(F.Q3).add(F.J3); F.cR.copy(F.Q3).multiply(eul(q[10], 0, q[9], qa)); F.SR.copy(o.aR).applyQuaternion(F.cR).add(F.CR);
      F.CL.copy(o.cL).applyQuaternion(F.Q3).add(F.J3); F.cL.copy(F.Q3).multiply(eul(-q[12], 0, -q[11], qa)); F.SL.copy(o.aL).applyQuaternion(F.cL).add(F.CL);
      F.HR.copy(o.tR).applyQuaternion(F.Qp).add(F.P); F.HL.copy(o.tL).applyQuaternion(F.Qp).add(F.P);
      F.x.set(1, 0, 0).applyQuaternion(F.Q3); F.y.set(0, 1, 0).applyQuaternion(F.Q3); F.z.set(0, 0, 1).applyQuaternion(F.Q3);
      return F;
    }
    axes(q, F) {
      const a = F.ax; a[0].set(0, 1, 0); a[1].set(cos(q[3]), 0, -sin(q[3])); a[2].set(0, 0, -1).applyQuaternion(F.Qp); let k = 3;
      for (const p of [F.Qp, F.Q1, F.Q2]) { a[k++].set(0, 1, 0).applyQuaternion(p); a[k++].set(1, 0, 0).applyQuaternion(p); a[k++].set(0, 0, -1).applyQuaternion(p); }
    }
    jac(F, P, part) { // part: 0 hip, 1 right shoulder, 2 left shoulder, 3 point on the chest
      const [x, y, z] = this.J, a = F.ax; x.fill(0); y.fill(0); z.fill(0); x[0] = y[1] = z[2] = 1;
      const add = (c, w, ax, o) => { const rx = P.x - o.x, ry = P.y - o.y, rz = P.z - o.z; x[c] += w * (ax.y * rz - ax.z * ry); y[c] += w * (ax.z * rx - ax.x * rz); z[c] += w * (ax.x * ry - ax.y * rx); };
      add(3, 1, a[0], F.P); add(4, 1, a[1], F.P); add(5, 1, a[2], F.P); if (!part) return;
      add(6, TW[0], a[3], F.J1); add(7, FL[0], a[4], F.J1); add(8, SD[0], a[5], F.J1); add(6, TW[1], a[6], F.J2); add(7, FL[1], a[7], F.J2); add(8, SD[1], a[8], F.J2); add(6, TW[2], a[9], F.J3); add(7, FL[2], a[10], F.J3); add(8, SD[2], a[11], F.J3);
      if (part === 1) { add(9, -1, F.z, F.CR); add(10, 1, F.y, F.CR); } else if (part === 2) { add(11, 1, F.z, F.CL); add(12, -1, F.y, F.CL); }
    }
    row(nx, ny, nz, r, w) { // task: change of (n . point) should be -r
      const [x, y, z] = this.J, A = this.A, b = this.b, c = this.c || (this.c = new Float64Array(13)); for (let i = 0; i < 13; i++) c[i] = nx * x[i] + ny * y[i] + nz * z[i];
      for (let i = 0; i < 13; i++) { const ci = c[i] * w; if (!ci) continue; b[i] -= ci * r; for (let j = 0; j <= i; j++) A[i * 13 + j] += ci * c[j]; }
    }
    /** Find trunk q near ref that lets both hands (wr, wl) and both ankles be reached. ghost: hands also pull gently. */
    relax(q, ref, K, wr, wl, F, ghost, iters) {
      const A = this.A, b = this.b;
      for (let it = 0; it < iters; it++) {
        this.fk(q, F); this.axes(q, F); A.fill(0); for (let i = 0; i < 13; i++) { A[i * 14] = K[i]; b[i] = K[i] * (ref[i] - q[i]); }
        for (let s = 0; s < 2; s++) {
          const W = s ? wl : wr, S = s ? F.SL : F.SR, arm = this.arm[SIDE[s]], L = arm.L, v = ta.copy(W).sub(S), len = v.length() || 1e-6, nx = v.x / len, ny = v.y / len, nz = v.z / len;
          this.jac(F, S, s + 1);
          const h = (e, w, k, sign) => { const x = sign * (len - e) / w; if (x > -8) { const g = sig(x); this.row(-nx * g * sign, -ny * g * sign, -nz * g * sign, soft(x * w, w), k); } };
          if (ghost) { h(.72 * L, .05, s ? .55 : 1, 1); h(.925 * L, .012, 14, 1); h(.36 * L, .03, .6, -1); h(.31 * L, .01, 14, -1); } else { h(.984 * L, .007, 400, 1); for (const J of this.J) J[s ? 12 : 10] = 0; h(.275 * L, .012, 60, -1); }
          if (ghost) { // the comfortable place in front of the shoulder follows the hand
            const c = tb.set(s ? -.02 : .02, -.36, .58).multiplyScalar(L).applyQuaternion(F.Q3).add(S); this.jac(F, c, 3); const k = s ? .010 : .030; this.row(1, 0, 0, c.x - W.x, k); this.row(0, 1, 0, c.y - W.y, k * .5); this.row(0, 0, 1, c.z - W.z, k);
          }
        }
        for (const s of SIDE) {
          const l = this.leg[s], H = s === 'R' ? F.HR : F.HL, v = ta.copy(l.A).sub(H), len = v.length(), e = (ghost ? .968 : .9885) * l.L, w = ghost ? .012 : .005, x = (len - e) / w;
          if (x > -8) { const g = sig(x) / len; this.jac(F, H, 0); this.row(-v.x * g, -v.y * g, -v.z * g, soft(len - e, w), ghost ? 25 : 700); }
        }
        // Cholesky
        for (let i = 0; i < 13; i++) for (let j = 0; j <= i; j++) { let s = A[i * 13 + j]; for (let k = 0; k < j; k++) s -= A[i * 13 + k] * A[j * 13 + k]; A[i * 13 + j] = i === j ? sqrt(s > 1e-12 ? s : 1e-12) : s / A[j * 14]; }
        for (let i = 0; i < 13; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= A[i * 13 + k] * b[k]; b[i] = s / A[i * 14]; }
        for (let i = 12; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < 13; k++) s -= A[k * 13 + i] * b[k]; b[i] = s / A[i * 14]; q[i] += clamp(b[i], -.35, .35); }
      }
      return this.fk(q, F);
    }

    // ---- Arms ----------------------------------------------------------------------------------
    /** Natural elbow direction (chest frame) for a hand at W seen from shoulder S. */
    pole(a, F, S, W, out) {
      const v = ta.copy(W).sub(S).multiplyScalar(1 / a.L), o = -a.sg * v.dot(F.x), u = v.dot(F.y), f = v.dot(F.z); let x = 0, y = 0, z = 0;
      for (const p of POLE) { const w = exp(-((o - p[0]) ** 2 + (u - p[1]) ** 2 + (f - p[2]) ** 2) / .16) + 1e-6; x += w * p[3]; y += w * p[4]; z += w * p[5]; }
      return out.set(-a.sg * x, y, z).normalize();
    }
    /** One trial arm: swivel df, hand roll psi, grip angle ang. Fills a.*, returns discomfort. */
    trial(a, F, S, T, df, psi, ang, w) {
      const blade = !!T.d, d = T.d;
      if (blade) { // hand from the blade: fwd and thumb span the plane the grip turns in
        const c = cos(psi), s = sin(psi), n0 = T.n, nx = n0.x * c + (d.y * n0.z - d.z * n0.y) * s, ny = n0.y * c + (d.z * n0.x - d.x * n0.z) * s, nz = n0.z * c + (d.x * n0.y - d.y * n0.x) * s, g = T.grip, an = ang * (1 - g) + g * (-1.71 - (1.43 - ang) * .4), ca = cos(an), sa = sin(an);
        a.fwd.set(ca * d.x - sa * nx, ca * d.y - sa * ny, ca * d.z - sa * nz); a.th.set(sa * d.x + ca * nx, sa * d.y + ca * ny, sa * d.z + ca * nz); a.pa.crossVectors(a.fwd, a.th).multiplyScalar(a.ph);
        a.W.copy(T.p).addScaledVector(a.fwd, -a.gf).addScaledVector(a.th, -a.gt).addScaledVector(a.pa, -a.gp);
      } else a.W.copy(T.p);
      const W = a.W, vx = W.x - S.x, vy = W.y - S.y, vz = W.z - S.z, L = sqrt(vx * vx + vy * vy + vz * vz) || 1e-6, ax = vx / L, ay = vy / L, az = vz / L, la = a.la, lb = a.lb, len = clamp(L, .27 * a.L, .9985 * a.L); a.over = L - len;
      let ex = a.eb.x, ey = a.eb.y, ez = a.eb.z, k = ex * ax + ey * ay + ez * az; ex -= k * ax; ey -= k * ay; ez -= k * az; k = 1 / (sqrt(ex * ex + ey * ey + ez * ez) || 1e-6); ex *= k; ey *= k; ez *= k;
      const cf = cos(df), sf = sin(df), cx = ay * ez - az * ey, cy = az * ex - ax * ez, cz = ax * ey - ay * ex, e = a.e.set(ex * cf + cx * sf, ey * cf + cy * sf, ez * cf + cz * sf);
      const A = clamp((la * la + len * len - lb * lb) / (2 * la * len), -1, 1), B = sqrt(1 - A * A), u = a.u.set(ax * A + e.x * B, ay * A + e.y * B, az * A + e.z * B); a.E.copy(S).addScaledVector(u, la);
      const uf = a.uf.set(S.x + ax * len - a.E.x, S.y + ay * len - a.E.y, S.z + az * len - a.E.z).multiplyScalar(1 / lb), h = a.h.set(e.y * az - e.z * ay, e.z * ax - e.x * az, e.x * ay - e.y * ax);
      const al = uf.dot(a.fwd), be = uf.dot(a.th), ga = uf.dot(a.pa), r = Math.atan2(-be, al), f = Math.asin(clamp(-ga, -1, 1)), sr = sin(r), cr = cos(r), tx = sr * a.fwd.x + cr * a.th.x, ty = sr * a.fwd.y + cr * a.th.y, tz = sr * a.fwd.z + cr * a.th.z;
      const r0x = h.y * uf.z - h.z * uf.y, r0y = h.z * uf.x - h.x * uf.z, r0z = h.x * uf.y - h.y * uf.x, c0 = tx * r0x + ty * r0y + tz * r0z, c1 = tx * (uf.y * r0z - uf.z * r0y) + ty * (uf.z * r0x - uf.x * r0z) + tz * (uf.x * r0y - uf.y * r0x), pr = -a.sg * Math.atan2(c1, c0);
      a.flex = f; a.dev = r; a.pron = pr; // flex + palm side, dev + thumb side, pron + palm down
      const hi = (x, m) => x > m ? (x - m) * (x - m) : 0;
      const eP = e.x * a.P.x + e.y * a.P.y + e.z * a.P.z; let c = w.wr * (.5 * (f + .15) * (f + .15) + (r + .08) * (r + .08) + .3 * (pr - .2) * (pr - .2)) + w.lim * (hi(abs(f), .87) + 2 * hi(r, .24) + 2 * hi(-r, .50) + hi(abs(pr), 1.3));
      c += w.pole * (1 - eP) + w.fence * hi(-eP, -.45) + 60 * hi(L, .985 * a.L) + w.sm * df * df;
      if (blade) c += w.edge * (.35 * (1 - cos(psi)) + .65 * sin(psi) * sin(psi)) + .25 * w.wr * (ang - 1) * (ang - 1) + w.sm * .5 * ((psi - a.psi) ** 2 + (ang - a.a) ** 2);
      // elbow and forearm out of the ribs
      for (let i = 0; i < 2; i++) { const t = i ? .45 : 0, px = a.E.x + uf.x * lb * t - F.J3.x, py = a.E.y + uf.y * lb * t - F.J3.y, pz = a.E.z + uf.z * lb * t - F.J3.z, yy = px * F.y.x + py * F.y.y + pz * F.y.z; if (yy > .16) continue; const xx = (px * F.x.x + py * F.x.y + pz * F.x.z) / (.20 * this.k), zz = (px * F.z.x + py * F.z.y + pz * F.z.z - .055) / (.165 * this.k), m = 1 - sqrt(xx * xx + zz * zz); if (m > 0) c += 6 * m * m; }
      return c;
    }
    /** Walk swivel, roll and grip downhill in discomfort; small smooth steps, so an elbow can never flip. */
    settle(a, F, S, T, w, sweeps, cap) {
      const blade = !!T.d, x = [0, a.psi, a.a], H = .03, n = blade ? 3 : 1; let f0 = this.trial(a, F, S, T, 0, x[1], x[2], w);
      for (let s = 0; s < sweeps; s++) for (let i = 0; i < n; i++) {
        const v = x[i]; x[i] = v + H; const fp = this.trial(a, F, S, T, x[0], x[1], x[2], w); x[i] = v - H; const fm = this.trial(a, F, S, T, x[0], x[1], x[2], w);
        const g = (fp - fm) / (2 * H), c = Math.max((fp - 2 * f0 + fm) / (H * H), .5); x[i] = v + lim(-g / c, cap); if (i === 2) x[2] = sclamp(x[2], .5236, 1.431, .03); f0 = this.trial(a, F, S, T, x[0], x[1], x[2], w);
      }
      a.psi = x[1]; a.a = x[2]; a.eb.copy(a.e); return f0;
    }
    /** Is there a clearly better arm than the one being followed? Tries hand rolls with the natural elbow; the smoother turns the change into a quick roll of the forearm. */
    better(a, F, S, T, w) {
      const p0 = a.psi, a0 = a.a, e0 = (this.e0 || (this.e0 = V())).copy(a.e); let c0 = this.trial(a, F, S, T, 0, p0, a0, w), b = c0 - .5, bp = null, ba = 0; a.eb.copy(a.P);
      for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) { const p = -PI + (i + .5) * 2 * PI / 9, an = j ? 1.15 : .65; a.psi = p; a.a = an; const c = this.trial(a, F, S, T, 0, p, an, w); if (c < b) { b = c; bp = p; ba = an; } }
      if (bp !== null) { a.psi = bp; a.a = ba; a.eb.copy(a.P); this.settle(a, F, S, T, w, 4, .3); a.psi = p0 + wrap(a.psi - p0); } else { a.psi = p0; a.a = a0; a.eb.copy(e0); this.trial(a, F, S, T, 0, p0, a0, w); }
    }
    handTask(s, a) { // the blade as a task for the arm; n is the hand's own axis square to the blade
      const T = a.T || (a.T = { p: V(), d: V(), n: V(), grip: 0 }); T.p.copy(s.blade.p); T.d.copy(s.blade.d); T.grip = s.blade.grip || 0;
      if (s.hasEdge) T.n.copy(s.blade.edge).multiplyScalar(a.ph); else { T.n.copy(a.nPrev || (a.nPrev = V(0, 1, 0))).addScaledVector(T.d, -a.nPrev.dot(T.d)); if (T.n.lengthSq() < 1e-4) T.n.set(T.d.y, -T.d.x, 0.01); T.n.normalize(); }
      (a.nPrev || (a.nPrev = V())).copy(T.n); return T;
    }
    freeTask(s, a) { const T = a.T || (a.T = { p: V(), d: null }); T.p.copy(s.free.p); a.fwd.copy(s.free.fwd); a.pa.copy(s.free.palm); a.th.crossVectors(a.pa, a.fwd); return T; } // left hand: palm = fwd x thumb

    // ---- Legs ----------------------------------------------------------------------------------
    /** Ankle joint for a foot path with heel angle rho (about the ball when up, about the heel when down). */
    ankle(ft, rho, out) {
      const so = this.rig.sole, h = so.ankle, b = rho > 0 ? so.ball : so.heel, c = cos(rho), s = sin(rho), z = b + h * s - b * c, y = h * c + b * s; // from the ground point of the flat foot
      return out.set(ft.p.x + sin(ft.yaw) * z, (ft.p.y || 0) + (ft.lift || 0) + y, ft.p.z + cos(ft.yaw) * z);
    }
    legSolve(l, H, ft, yaw) {
      const v = ta.copy(l.A).sub(H), L = v.length(), len = clamp(L, .22 * l.L, .9985 * l.L), a = v.multiplyScalar(1 / L), up = clamp((ft.lift || 0) / .15, 0, 1), k = mix(.68, .45, up);
      const e = l.e.set(sin(ft.yaw) * k + sin(yaw) * (1 - k) + l.sg * cos(yaw) * .16, .12, cos(ft.yaw) * k + cos(yaw) * (1 - k) - l.sg * sin(yaw) * .16); e.addScaledVector(a, -e.dot(a)).normalize();
      const A = clamp((l.la * l.la + len * len - l.lb * l.lb) / (2 * l.la * len), -1, 1), B = sqrt(1 - A * A); l.u.copy(a).multiplyScalar(A).addScaledVector(e, B); l.K.copy(H).addScaledVector(l.u, l.la);
      l.uf.copy(H).addScaledVector(a, len).sub(l.K).multiplyScalar(1 / l.lb); l.h.crossVectors(e, a); l.over = L - len; return l;
    }
    /** The knee swings round the line from hip to ankle no faster than a leg can. */
    knee(l, H, dt) {
      const p = l.ep || (l.ep = V()); if (l.kt !== undefined && this.dq0) { const a = ta.copy(l.A).sub(H).normalize(); p.addScaledVector(a, -p.dot(a)); if (p.lengthSq() > .01) { p.normalize(); const an = Math.atan2(tb.crossVectors(p, l.e).dot(a), p.dot(l.e)), m = 11 * dt; if (abs(an) > m) { p.applyAxisAngle(a, clamp(an, -m, m)); l.e.copy(p); const len = Math.min(ta.copy(l.A).sub(H).length(), .9985 * l.L); a.normalize(); const A = clamp((l.la * l.la + len * len - l.lb * l.lb) / (2 * l.la * len), -1, 1), B = sqrt(1 - A * A); l.u.copy(a).multiplyScalar(A).addScaledVector(p, B); l.K.copy(H).addScaledVector(l.u, l.la); l.uf.copy(H).addScaledVector(a, len).sub(l.K).multiplyScalar(1 / l.lb); l.h.crossVectors(l.e, a); } } }
      p.copy(l.e); l.kt = 1;
    }
    /** How far the shin leans over the toes beyond what the ankle allows: the heel must come up by that much. */
    dors(l, yaw) { return Math.asin(clamp(-(l.uf.x * sin(yaw) + l.uf.z * cos(yaw)), -1, 1)); }

    // ---- What the hints ask of the trunk --------------------------------------------------------
    refs(s, F, r, load) {
      const b = s.body, k = this.k, cr = b.crouch, y = s.root.yaw, fx = sin(y), fz = cos(y), lean = b.lean, side = b.side, un = (load - .5) * 2; // un > 0: standing on the right leg
      // the body centre goes over root.p: a trunk that leans forward pushes the hips back
      const sl = sin(lean) * .20 * k, ss2 = sin(side) * .20 * k; let mx = 0, mz = 0; { const R1 = s.R.p, L1 = s.L.p; mx = L1.x + (R1.x - L1.x) * load - s.root.p.x; mz = L1.z + (R1.z - L1.z) * load - s.root.p.z; }
      const f = mx * fx + mz * fz, l = mx * fz - mz * fx, sf = clamp(f * .10, -.04, .04) - sl * .7, slat = clamp(l * .30, -.05, .05) - ss2 * .7;
      r[0] = s.root.p.x + fx * sf + fz * slat; r[2] = s.root.p.z + fz * sf - fx * slat; r[1] = this.standY - cr * .42 * k; r[3] = y;
      if (b.kneel > 0) { const rear = (s.R.p.x - s.L.p.x) * fx + (s.R.p.z - s.L.p.z) * fz > 0 ? s.L : s.R, kn = Math.min(1, b.kneel), h = .41 * k, t = rear.yaw * .4 + y * .6; r[0] = mix(r[0], rear.p.x + sin(t) * h, kn); r[2] = mix(r[2], rear.p.z + cos(t) * h, kn); r[1] = mix(r[1], .555 * k, kn); } /* hips over the knee that goes down */ r[4] = .42 * lean + .02; r[5] = .28 * side + un * .05; r[6] = b.twist; r[7] = .58 * lean + .03; r[8] = .72 * side - un * .035;
      // shoulder blades: up with the arm, forward on a reach, back on a draw
      for (let i = 0; i < 2; i++) { const a = this.arm[SIDE[i]], W = i ? s.free.p : (a.gW || s.blade.p), S = i ? F.SL : F.SR, v = ta.copy(W).sub(S).multiplyScalar(1 / a.L), up = v.dot(F.y), fw = v.dot(F.z), ou = -a.sg * v.dot(F.x), ln = v.length() || 1, ra = Math.acos(clamp(-up / ln * (.55 + .45 * clamp(ln, 0, 1)), -1, 1));
        r[9 + 2 * i] = .05 + .05 * b.effort + .29 * soft(ra - 1.0, .15); r[10 + 2 * i] = .10 + .30 * ss(fw, .15, 1) - .30 * ss(-fw, -.25, .45) - .12 * ss(ou, .1, .7); }
      return r;
    }
    /** Ghost: the comfortable body at time tau, appended to the ring of channels. */
    ghost(T, tau) {
      const s = sample(T, tau, this.GS), g = this.g, q = this.gq, F = this.GF, aR = this.arm.R, aL = this.arm.L, first = !g.on, row = this.gi = (this.gi + 1) % NG, o = row * CH, G = this.G;
      // load on each foot; both read ahead, so weight is over before a foot leaves
      const fr = (s.R.p.x - s.L.p.x) * sin(s.root.yaw) + (s.R.p.z - s.L.p.z) * cos(s.root.yaw), w = clamp(s.body.weight, 0, 1), pr = s.R.planted !== false, pl = s.L.planted !== false, wR = mix(1 - w, w, ss(fr, -.12, .12)), load = pr && pl ? mix(.5, wR, .9) : pr ? .97 : pl ? .03 : .5;
      if (first) { q.fill(0); q[0] = s.root.p.x; q[1] = this.standY; q[2] = s.root.p.z; q[3] = s.root.yaw; this.fk(q, F); g.load = load; g.pr = pr; g.pl = pl; g.dip = g.dv = 0; }
      g.load += (load - g.load) * .35;
      if ((pr && !g.pr) || (pl && !g.pl)) g.dv -= .20; g.pr = pr; g.pl = pl; g.dv += (-g.dip * 300 - g.dv * 20) * GDT; g.dip += g.dv * GDT;          // knees give a little on landing
      // start from the last ghost, carried along with the root
      if (!first) { q[0] += s.root.p.x - g.x; q[2] += s.root.p.z - g.z; q[3] += s.root.yaw - g.yaw; this.fk(q, F); } g.x = s.root.p.x; g.z = s.root.p.z; g.yaw = s.root.yaw;
      const r = this.refs(s, F, this.ref, g.load); r[1] += g.dip;
      // heel: up when the leg runs out of length or the shin leans too far over the toes; rear heel light in guard
      for (const k of SIDE) { const l = this.leg[k], ft = s[k], H = k === 'R' ? F.HR : F.HL, fwd = (ft.p.x - s.root.p.x) * sin(s.root.yaw) + (ft.p.z - s.root.p.z) * cos(s.root.yaw), ld = k === 'R' ? g.load : 1 - g.load; const roll = ft.roll || 0;
        this.ankle(ft, roll, l.A); const d = l.A.distanceTo(H); let n = ft.planted === false ? 0 : 2.2 * soft(d - .955 * l.L, .012) / l.L * 2.4 + .16 * ss(-fwd, .1, .3) * (1 - ld); this.ankle(ft, Math.max(roll, l.rho || 0), l.A); this.legSolve(l, H, ft, q[3]); if (ft.planted !== false) n = smax(n, this.dors(l, ft.yaw) - .56, .05);
        n = clamp(n, 0, 1.15); l.rho = first ? n : l.rho + (n - l.rho) * .3; const rho = roll < -.02 ? roll : smax(roll, l.rho, .04); this.ankle(ft, rho, l.A); G[o + HEEL + (k === 'R' ? 0 : 1)] = l.rho; }
      const tR = this.handTask(s, aR); if (first) { aR.psi = 0; aR.a = 1; aR.over = 0; this.pole(aR, F, F.SR, s.blade.p, aR.eb).applyQuaternion(F.Q3); this.pole(aL, F, F.SL, s.free.p, aL.eb).applyQuaternion(F.Q3); } else { aR.eb.copy(g.eR).applyQuaternion(F.Q3); aL.eb.copy(g.eL).applyQuaternion(F.Q3); aR.psi = g.psi; aR.a = g.a; }
      this.trial(aR, F, F.SR, tR, 0, aR.psi, aR.a, WG); (aR.gW || (aR.gW = V())).copy(aR.W); this.refs(s, F, r, g.load); r[1] += g.dip;
      if (SB.BodyNet && SB.BodyNet.refs) SB.BodyNet.refs(this, s, r);      // optional: learned posture may overwrite the 13 references
      this.relax(q, r, KG, aR.gW, s.free.p, F, true, first ? 6 : 2);
      const tw = q[6]; q[6] = sclamp(tw, -.85, .85, .2); q[9] = clamp(q[9], -.12, .62); q[11] = clamp(q[11], -.12, .62); q[10] = clamp(q[10], -.34, .52); q[12] = clamp(q[12], -.34, .52); this.fk(q, F);
      this.pole(aR, F, F.SR, aR.gW, aR.P).applyQuaternion(F.Q3); this.settle(aR, F, F.SR, tR, WG, first ? 12 : 2, first ? .5 : .12); if ((g.n = (g.n || 0) + 1) % 2 === 0 || first) this.better(aR, F, F.SR, tR, WG); aR.gW.copy(aR.W);
      const tL = this.freeTask(s, aL); this.pole(aL, F, F.SL, tL.p, aL.P).applyQuaternion(F.Q3); this.settle(aL, F, F.SL, tL, WL, first ? 12 : 2, first ? .5 : .12);
      qa.copy(F.Q3).invert(); (g.eR || (g.eR = V())).copy(aR.e).applyQuaternion(qa); (g.eL || (g.eL = V())).copy(aL.e).applyQuaternion(qa); g.psi = aR.psi; g.a = aR.a;
      // head: stays on the target; in a spin it holds back, then whips round ahead of the body
      const cy = q[3] + q[6], hx = s.gaze.p.x - F.JN.x, hz = s.gaze.p.z - F.JN.z, hy = s.gaze.p.y - F.JN.y - .1 * this.k; let rel = wrap(Math.atan2(hx, hz) - cy); rel = first ? rel : g.rel + wrap(rel - g.rel); if (rel < -1.95) rel += 2 * PI; else if (rel > 1.95 + (rel > PI ? 9 : 0) && g.rel < 1.95 && g.rel > 0) rel -= 2 * PI; if (rel > 1.5 * PI + .5) rel -= 2 * PI; g.rel = rel;
      G[o + HY] = cy + sclamp(rel * .86, -1.22, 1.22, .25); G[o + HP] = clamp(-Math.atan2(hy, sqrt(hx * hx + hz * hz)), -.7, .7) * .85 + .11; G[o + HL] = .18 * (q[5] + q[8]);
      for (let i = 0; i < 13; i++) G[o + i] = q[i]; G[o + PX] -= s.root.p.x; G[o + PZ] -= s.root.p.z; // as an offset from the planned place: a new plan then moves body and hands together
      G[o + CHY] = cy; g.eR.toArray(G, o + ER); g.eL.toArray(G, o + EL); G[o + PSI] = g.psi; G[o + TIL] = g.a; G[o + LOAD] = g.load; G[o + EFF] = s.body.effort; g.on = true; this.tg = tau;
    }
    /** Smoothed channels at time t. */
    smooth(t) {
      const G = this.G, y = this.y, at = (i, c, k) => { const j = Math.floor(c), f = c - j; let a = 0, b = 0; for (let n = -k.n; n <= k.n; n++) { const w = k.h[n + k.n], e = Math.min(0, j + n), e1 = Math.min(0, j + n + 1); a += w * G[((this.gi + e + 4 * NG) % NG) * CH + i]; if (f > 1e-4) b += w * G[((this.gi + e1 + 4 * NG) % NG) * CH + i]; } return f > 1e-4 ? a + (b - a) * f : a; };
      const c0 = (t - this.tg) / GDT, snap = c => { const r = Math.round(c); return abs(c - r) < 1e-3 ? r : c; }, lk = this.leadK;
      for (let i = 0; i < CH; i++) { const k = KER[i], a = at(i, snap(c0 + (k.L * lk) / GDT), k); if (k.L > .01 && k.M < 1) { const b = at(i, snap(c0), k); y[i] = b + lim(a - b, k.M); } else y[i] = a; }
    }

    // ---- Shocks ---------------------------------------------------------------------------------
    /** A blow or a block of `impulse` (N s, world) at `point` runs through the body from there. Call after solve(). */
    hit(point, impulse) {
      const F = this.F; if (!this.t) return; const J = impulse.length(); if (J < .01) return; const P = [this.arm.R.W, this.arm.R.E, F.SR, F.J3, this.hd || F.JN, F.P, F.SL, this.arm.L.E, this.arm.L.W]; let n = 0, bd = 9; P.forEach((p, i) => { const d = p.distanceTo(point) * (i === 3 ? .8 : 1); if (d < bd) { bd = d; n = i; } });
      const dst = [[0, 1, 2, 3, 4.5, 5, 4, 5, 6], [1, 0, 1, 2, 3.5, 4, 3, 4, 5], [2, 1, 0, 1, 2.5, 3, 2, 3, 4], [3, 2, 1, 0, 1.5, 2, 1, 2, 3], [4.5, 3.5, 2.5, 1.5, 0, 3.5, 2.5, 3.5, 4.5], [5, 4, 3, 2, 3.5, 0, 3, 4, 5], [4, 3, 2, 1, 2.5, 3, 0, 1, 2], [5, 4, 3, 2, 3.5, 4, 1, 0, 1], [6, 5, 4, 3, 4.5, 5, 2, 1, 0]][n];
      const S = this.S, st = sqrt((S.R.p.x - S.L.p.x) ** 2 + (S.R.p.z - S.L.p.z) ** 2), brace = clamp(1.25 - .5 * ss(st, .2, .6) - .35 * S.body.effort, .45, 1.25) * cfg('shock', 1), dl = i => dst[i] * .009, sc = 1 / (1 + J / 45);
      const j = ta.copy(impulse).multiplyScalar(brace * sc), r = tb.copy(point).sub(F.J2), m = tc.crossVectors(r, j), lx = j.dot(F.x), lz = j.dot(F.z), arm = n <= 1 || n >= 7 ? .45 : 1, c = (i, v, d) => this.shock.push([i, v, d, 0]); // angular push about the chest's own axes
      const mx = clamp(m.dot(F.x), -14, 14), my = clamp(m.dot(F.y), -9, 9), mz = clamp(m.dot(F.z), -14, 14), hk = n === 4 ? .30 : -.045;
      c(0, my * .55 * arm, dl(3)); c(1, mx * .16 * arm, dl(3)); c(2, -mz * .16 * arm, dl(3)); c(3, j.x * .016 * (n === 5 ? 1.6 : 1), dl(5)); c(4, j.z * .016 * (n === 5 ? 1.6 : 1), dl(5)); c(5, -J * brace * sc * .010 + j.y * .01, dl(5) + .01);
      c(6, lz * hk * (n === 4 ? 1 : 1), dl(4)); c(7, -lx * hk, dl(4)); c(8, (n === 4 ? -.12 : .05) * my, dl(4));
      const sh = (i, a, k) => { const v = j.dot(F.y), b = j.dot(F.z); c(i, clamp(v * .07 * k, -2, 2), dl(a)); c(i + 1, clamp(b * .11 * k, -2.5, 2.5), dl(a)); }; sh(9, 2, n <= 2 ? 1 : .35); sh(11, 6, n >= 6 ? 1 : .35);
      const el = (i, a, k) => c(i, clamp(tb.crossVectors(tc.copy(a.W).sub(a.i ? F.SL : F.SR).normalize(), a.e).dot(j) * .55 * k + J * .04 * k, -4, 4), dl(i === 13 ? 1 : 7)); el(13, this.arm.R, n <= 2 ? 1 : .25); this.arm.L.i = 1; el(14, this.arm.L, n >= 6 ? 1 : .25);
      if (n === 4 || (n > 1 && n < 7 && J > 6)) this.pain = Math.min(1, this.pain + J * .05);
    }
    shocks(dt) {
      const E = this.shock, w = .022; for (let i = E.length - 1; i >= 0; i--) { const e = E[i], a = e[3]; e[3] += dt; const f = x => x <= 0 ? 0 : x >= 1 ? 1 : x - sin(2 * PI * x) / (2 * PI), p = f((e[3] - e[2]) / w) - f((a - e[2]) / w); this.spr[e[0]][1] += e[1] * p; if (e[3] > e[2] + w) E.splice(i, 1); }
      for (let i = 0; i < SPR.length; i++) { const s = this.spr[i], [f, z] = SPR[i], o = 2 * PI * f, n = dt > .009 ? 2 : 1, h = dt / n; for (let k = 0; k < n; k++) { s[1] += (-o * o * s[0] - 2 * z * o * s[1]) * h; s[0] += s[1] * h; } }
    }

    // ---- One step ------------------------------------------------------------------------------
    solve(T, t, dt, pose) {
      this.leadK = cfg('bodyLead', 1);
      if (this.t === null || t < this.t - 1e-6 || t > this.t + .1) { const br = this.breath; this.g = { on: false, rel: 0 }; this.dq = null; this.gi = 0; for (const k of SIDE) this.leg[k].rho = 0; const n0 = Math.round(.13 / GDT), n1 = Math.round(AHEAD / GDT); this.tg = t - n0 * GDT; for (let i = -n0; i <= n1; i++) this.ghost(T, t + i * GDT); this.breath = br; }
      else while (this.tg < t + AHEAD - 1e-6) this.ghost(T, this.tg + GDT);
      this.t = t; this.smooth(t); { const r = this.rt || (this.rt = { p: V(), yaw: 0 }), p = r.p; T.root(t + .03 * this.leadK, r); this.y[PX] += r.p.x; this.y[PZ] += r.p.z; r.p = p; } if (dt > 0) this.shocks(dt);
      const s = sample(T, t, this.S), y = this.y, F = this.F, q = this.q, ref = this.ref, sp = this.spr, k = this.k, info = this.info, eff = y[EFF], aR = this.arm.R, aL = this.arm.L;
      // breath, sway: a body is never still
      this.breath += dt * mix(.32, .75, eff); const br = sin(2 * PI * this.breath + .5 * sin(2 * PI * this.breath)) * cfg('breath', 1), sw = cfg('sway', 1) * k * (1 - .5 * eff), id = this.rig.name === 'ink' ? 40 : 0, n = (f, p) => sin(2 * PI * f * (t + id) + p), n1 = n(.43, 0) * .6 + n(.71, 1.3) * .4 + n(.97, 4) * .25, n2 = n(.37, 2) * .6 + n(.66, 5) * .4 + n(.89, .7) * .25;
      for (let i = 0; i < 13; i++) ref[i] = y[i]; let tw = y[CHY] - y[YAW]; ref[6] = tw = sclamp(tw, -.9, .9, .25);
      ref[0] += n1 * .006 * sw + sp[3][0]; ref[2] += n2 * .006 * sw + sp[4][0]; ref[1] += (n(.8, 1) * .0015) * sw + sp[5][0]; ref[4] += n2 * .004 * sw; ref[5] += n1 * .006 * sw; ref[6] += sp[0][0] + n(.31, 3) * .012 * sw; ref[7] += sp[1][0] - br * mix(.008, .02, eff) - n2 * .006 * sw; ref[8] += sp[2][0] - n1 * .008 * sw;
      const bs = br * mix(.012, .035, eff); ref[9] += sp[9][0] + bs; ref[10] += sp[10][0]; ref[11] += sp[11][0] + bs; ref[12] += sp[12][0];
      // feet exactly on their paths, heel up where the leg needs it
      for (const c of SIDE) { const l = this.leg[c], ft = s[c], h = y[HEEL + (c === 'R' ? 0 : 1)], ro = ft.roll || 0; l.now = ro < 0 ? mix(smax(0, h, .04), ro, ss(-ro, 0, .12)) : smax(ro, h, .04); this.ankle(ft, l.now, l.A); }
      // wrist of the blade hand from the smoothed grip; own body kept out of the way
      const tR = this.handTask(s, aR), tL = s.free.p; for (let i = 0; i < 13; i++) q[i] = ref[i]; this.fk(q, F); aR.psi = y[PSI]; aR.a = y[TIL]; aR.eb.set(y[ER], y[ER + 1], y[ER + 2]).normalize().applyQuaternion(F.Q3); aL.eb.set(y[EL], y[EL + 1], y[EL + 2]).normalize().applyQuaternion(F.Q3);
      this.clear(F, tR.p, .035); this.clear(F, tL, .03);
      const p0 = aR.psi, a0 = aR.a; this.trial(aR, F, F.SR, tR, 0, p0, a0, WF); tb.copy(aR.W); aR.gN = (aR.gN || V()).copy(tb); this.relax(q, ref, KF, aR.gN, tL, F, false, 3); this.calm(q, ref, F, dt);
      // arms: start from the smoothed elbow, move only as far as wrist and forearm ask
      aR.eb.set(y[ER], y[ER + 1], y[ER + 2]).applyQuaternion(F.Q3); if (sp[13][0]) this.swing(aR, F.SR, aR.gN, sp[13][0]); aR.P.copy(aR.eb); this.settle(aR, F, F.SR, tR, WF, 2, .25); this.still(aR, F, F.SR, tR, dt);
      if (aR.over > 1e-5 || aR.W.distanceTo(F.SR) > .992 * aR.L) { aR.gN.copy(aR.W); this.relax(q, ref, KF, aR.gN, tL, F, false, 2); this.calm(q, ref, F, dt); aR.eb.copy(aR.e); aR.a = clamp(aR.a, .5236, 1.431); this.trial(aR, F, F.SR, tR, 0, aR.psi, aR.a, WF); }
      this.miss = abs(aR.over); info.flex = aR.flex; info.dev = aR.dev; info.pron = aR.pron;
      const fT = this.freeTask(s, aL); aL.eb.set(y[EL], y[EL + 1], y[EL + 2]).applyQuaternion(F.Q3); if (sp[14][0]) this.swing(aL, F.SL, fT.p, sp[14][0]); aL.P.copy(aL.eb); this.settle(aL, F, F.SL, fT, WF, 2, .25); this.still(aL, F, F.SL, fT, dt); this.dq0 = !!this.dq; this.dq = this.dn; qa.copy(F.Q3).invert(); for (const a of [aR, aL]) { (a.ep || (a.ep = V())).copy(a.e).applyQuaternion(qa); a.pp = a.psi; a.ap = a.a; } (aR.pn || (aR.pn = V())).copy(tR.n);
      // ---- write the pose: trunk
      pose.setP(0, F.P); pose.setQ(0, F.Qp); pose.setQ(1, F.Q1); pose.setQ(2, F.Q2); pose.setQ(3, F.Q3); pose.setQ('clavR', F.cR); pose.setQ('clavL', F.cL);
      for (let c = 0; c < 2; c++) { const a = c ? aL : aR, z = SIDE[c]; basis(a.u, a.h, qa).multiply(a.i1); pose.setQ('arm' + z, qa); pose.setQ('armTw' + z, qa); basis(a.uf, a.h, qa).multiply(a.i2); pose.setQ('fore' + z, qa); pose.setQ('foreTw' + z, qa); }
      pose.setQ('handR', basis(aR.fwd, aR.th, qa).multiply(aR.ih)); this.bound(aL); basis(aL.fwd, aL.th, qa).multiply(aL.ih); { const f = basis(aL.uf, aL.h, qb).multiply(aL.i2), w = this.wl || (this.wl = Q()); qc.copy(f).invert().multiply(qa); if (this.wlOn) { const an = w.angleTo(qc); if (an > 1e-5) w.slerp(qc, Math.min(1 - exp(-dt / .014), 24 * dt / an)); } else w.copy(qc); this.wlOn = true; qa.copy(f).multiply(w); } pose.setQ('handL', qa); // the free wrist never snaps
      info.lflex = aL.flex; info.ldev = aL.dev; info.lpron = aL.pron;
      // legs
      for (const c of SIDE) { const l = this.leg[c], ft = s[c]; this.legSolve(l, c === 'R' ? F.HR : F.HL, ft, q[3]); this.knee(l, c === 'R' ? F.HR : F.HL, dt); basis(l.u, l.h, qa).multiply(l.i1); pose.setQ('thigh' + c, qa); pose.setQ('thighTw' + c, qa); basis(l.uf, l.h, qa).multiply(l.i2); pose.setQ('shin' + c, qa); pose.setQ('shinTw' + c, qa);
        eul(ft.yaw, l.now, 0, qa); pose.setQ('foot' + c, qa); const air = ss(ft.lift || 0, 0, .06); pose.setQ('toe' + c, eul(ft.yaw, l.now > 0 ? l.now * mix(clamp(1 - 1 / Math.max(1, l.now / 1.05), 0, 1), .75, air) : l.now * 1.15, 0, qa)); info['knee' + c] = Math.acos(clamp(l.u.dot(l.uf), -1, 1)); info['dors' + c] = this.dors(l, ft.yaw) - l.now; }
      // head: level and on the target, within what the neck allows
      const cy = q[3] + q[6], hr = sclamp(y[HY] - cy, -1.31, 1.31, .2); info.headYaw = hr; info.twist = q[6]; info.loadR = y[LOAD];
      const cp = Math.asin(clamp(-F.z.y, -1, 1)); eul(cy + hr + sp[8][0], cp + sclamp(y[HP] - cp - br * .01 * eff, -.95, .7, .2) + sp[6][0], y[HL] + sp[7][0], qb); pose.setQ('head', qb); qc.copy(F.Q3).slerp(qb, .46); pose.setQ('neck', qc);
      pose.fk(1); (this.hd || (this.hd = V())).set(0, .07 * k, .03 * k).applyQuaternion(qb); pose.getP('head', ta); this.hd.add(ta);
      // hand shapes, face, eyes, dagger
      pose.tilt = clamp((82 - aR.a / D) / 52, 0, 1); const g = s.blade.grip || 0, fr = pose.fingers.R; fr.grip = 1; fr.relaxed = 1.2 * 4 * g * (1 - g); const fl = pose.fingers.L; let any = false; if (s.free.shape) { for (const c in fl) if (!(c in s.free.shape)) delete fl[c]; for (const c in s.free.shape) { fl[c] = s.free.shape[c]; any = true; } } if (!any) fl.guard = 1;
      this.blink -= dt; if (this.blink < -.14) this.blink = 1.8 + 2.6 * (.5 + .5 * sin(t * 12.9898 + id)); this.pain *= exp(-dt / .5); const fc = pose.face; fc.blink = this.blink < 0 ? sin(clamp(-this.blink / .14, 0, 1) * PI) * (eff > .75 ? .5 : 1) : 0; fc.effort = clamp(eff, 0, 1); fc.pain = this.pain; fc.jaw = clamp(.10 * eff + .12 * eff * Math.max(0, br) + .5 * this.pain, 0, 1);
      pose.gaze = (pose.gaze || V()).copy(s.gaze.p); R.finish(pose);
      if (g > 0) { const z = ta.crossVectors(aR.pa, tR.d); m0.makeBasis(aR.pa, tR.d, z); pose.knife.q.setFromRotationMatrix(m0); if (this.miss < 1e-4) pose.knife.p.copy(tR.p); }
      return pose;
    }
    /** The last-moment corrections of the trunk come in quickly but never at once. */
    calm(q, ref, F, dt) {
      const o = this.dq, n = this.dn = new Float64Array(13), k = 1 - exp(-dt / .022); for (let i = 0; i < 13; i++) { const e = q[i] - ref[i], m = CALM[i] * dt; n[i] = o ? o[i] + clamp((e - o[i]) * k, -m, m) : e; q[i] = ref[i] + n[i]; } this.fk(q, F);
    }
    /** Same for elbow swivel, roll of the hand round the grip, and grip angle. */
    still(a, F, S, T, dt) {
      if (!this.dq || !a.ep) { a.pn = null; return; } const k = 1 - exp(-dt / .012); if (T.d) { if (a.pn) { const o = tb.copy(a.pn).addScaledVector(T.d, -a.pn.dot(T.d)); if (o.lengthSq() > .01) { o.normalize(); a.pp -= Math.atan2(tc.crossVectors(o, T.n).dot(T.d), o.dot(T.n)); } } const p = a.pp + wrap(a.psi - a.pp); // counted from the hand as it was, even if the wished edge has jumped
        a.psi = a.pp + clamp((p - a.pp) * k, -26 * dt, 26 * dt); a.a = a.ap + clamp((a.a - a.ap) * k, -12 * dt, 12 * dt); this.trial(a, F, S, T, 0, a.psi, a.a, WF); }
      const ax = ta.copy(a.W).sub(S).normalize(), p = td.copy(a.ep).applyQuaternion(F.Q3); p.addScaledVector(ax, -p.dot(ax)); if (p.lengthSq() < .01) return; p.normalize(); const an = Math.atan2(tb.crossVectors(p, a.e).dot(ax), p.dot(a.e)), go = clamp(an * k, -20 * dt, 20 * dt); a.eb.copy(p.applyAxisAngle(ax, go)); this.trial(a, F, S, T, 0, a.psi, a.a, WF);
    }
    swing(a, S, W, ang) { ta.copy(W).sub(S).normalize(); a.eb.applyAxisAngle(ta, ang); }
    /** Move a hand target softly out of the fighter's own ribs, belly and face. */
    clear(F, p, m) {
      const v = ta.copy(p).sub(F.J3), y = v.dot(F.y), k = this.k; if (y < .20 * k && y > -.42 * k) { const x = v.dot(F.x), z = v.dot(F.z) - .03 * k, a = (.152 + m) * k, b = (.108 + m) * k, r = sqrt(x * x / (a * a) + z * z / (b * b)) || 1e-3, e = ss(y, -.42 * k, -.30 * k) * (1 - ss(y, .12 * k, .20 * k)), g = soft(1 - r, .04) * e / r; if (g > 1e-4) p.addScaledVector(F.x, x * g).addScaledVector(F.z, z * g); }
      const c = tb.set(0, .17 * k, .045 * k).applyQuaternion(F.Q3).add(F.JN); v.copy(p).sub(c); const r = v.length() || 1e-3, g = soft((.115 + m) * k - r, .008) / r; if (g > 1e-4) p.addScaledVector(v, g);
    }
    /** Free hand: bring wrist and forearm inside their range, then rebuild the hand from the angles. */
    bound(a) {
      const f = sclamp(a.flex, -1.05, 1.05, .25), r = sclamp(a.dev, -.61, .35, .12), pr = sclamp(a.pron, -1.45, 1.45, .25); if (f === a.flex && r === a.dev && pr === a.pron) return; const ch = -a.sg * pr;
      const r0 = ta.crossVectors(a.h, a.uf), r1 = tb.crossVectors(a.uf, r0), t1 = td.copy(r0).multiplyScalar(cos(ch)).addScaledVector(r1, sin(ch)), p1 = tc.crossVectors(a.uf, t1).multiplyScalar(a.ph), ff = r1.copy(a.uf).multiplyScalar(cos(f)).addScaledVector(p1, sin(f));
      a.fwd.copy(ff).multiplyScalar(cos(r)).addScaledVector(t1, sin(r)).normalize(); a.th.copy(ff).multiplyScalar(-sin(r)).addScaledVector(t1, cos(r)).normalize(); a.flex = f; a.dev = r; a.pron = pr;
    }
    /** Where the body will roughly be at any time t: no state, no limbs. */
    guess(T, t, out) {
      const s = sample(T, t, this.HS), q = this.hq, F = this.HF, r = this.hr || (this.hr = new Float64Array(13)); q.fill(0); q[0] = s.root.p.x; q[1] = this.standY; q[2] = s.root.p.z; q[3] = s.root.yaw; q[6] = s.body.twist; this.fk(q, F);
      const gw = this.arm.R.gW, w = (this.gwr || (this.gwr = V())).copy(s.blade.p); w.addScaledVector(td.copy(F.SR).sub(w).normalize(), .085); this.arm.R.gW = w; this.refs(s, F, r, .5); this.arm.R.gW = gw; for (let i = 0; i < 13; i++) q[i] = r[i];
      const A = this.leg.R.A, B = this.leg.L.A, ax = A.x, ay = A.y, az = A.z, bx = B.x, by = B.y, bz = B.z; for (const c of SIDE) { const ft = s[c], back = (ft.p.x - s.root.p.x) * sin(s.root.yaw) + (ft.p.z - s.root.p.z) * cos(s.root.yaw) < -.3; this.ankle(ft, Math.max(ft.roll || 0, back ? .35 : 0), this.leg[c].A); }
      this.relax(q, r, KG, w, s.free.p, F, true, 2); A.set(ax, ay, az); B.set(bx, by, bz);
      const pt = (n, x, y, z, qq, o) => (out[n] || (out[n] = V())).set(x * this.k, y * this.k, z * this.k).applyQuaternion(qq).add(o); pt('shR', 0, 0, 0, F.Q3, F.SR); pt('shL', 0, 0, 0, F.Q3, F.SL); pt('neck', 0, 0, 0, F.Q3, F.JN); pt('chest', 0, .02, .03, F.Q3, F.J3); pt('belly', 0, 0, .035, F.Q1, F.J2);
      pt('head', 0, .135, .04, qa.copy(F.Q3).slerp(eul(q[3] + q[6], 0, 0, qb), .5), F.JN); return out;
    }
  }
  // springs a shock excites: frequency Hz, damping. chest yaw pitch left, hips x z y, head pitch left yaw, blades R e p, L e p, elbows R L
  const SPR = [[3.6, .5], [3.4, .5], [3.4, .5], [2.6, .6], [2.6, .6], [3.2, .6], [4.6, .5], [4.6, .5], [4.6, .5], [6, .5], [6, .5], [6, .5], [6, .5], [7.5, .5], [7.5, .5]];
  // how much each kind of discomfort counts: for the ghost's blade arm, its free arm, and the final touch
  const WG = { wr: .5, lim: 30, pole: .8, fence: 9, edge: .5, sm: 2 }, WL = { wr: .22, lim: 1.2, pole: .8, fence: 9, edge: 0, sm: 2 }, WF = { wr: .02, lim: 40, pole: 1.2, fence: 9, edge: .005, sm: 5 };
  const CALM = [.8, .7, .8, 2.5, 2.5, 2.5, 4, 3, 3, 4, 4, 4, 4]; // most speed of a correction, m/s and rad/s, order of the 13 trunk variables
  SB.Body = { create: rig => new Body(rig), sample, mkSample: mkS };
})();
