// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does a real flight model stay fun when you race it through gates?
// Date: 2026-12-27
// The aircraft, its cockpit with live instruments, and the pilot. All geometry is built here in code, in
// body axes (forward -Z, right +X, up +Y, origin at the centre of gravity) and in its rest pose, so a
// vertex's own position is also its paint coordinate. Moving parts turn about pivots given in that frame.
'use strict';
(function () {
  const { sat, lerp, smooth, damp, clamp } = IC, V3 = THREE.Vector3, DEG = Math.PI / 180, PI = Math.PI;
  const LO = IC.CHEAP ? 0.5 : 1;                       // coarser mesh in headless checks
  const N = n => Math.max(3, Math.round(n * LO));
  // What a surface is made of (first number of its tag) ...
  const M = { PAINT: 0, METAL: 1, RUBBER: 2, DARK: 3, LEATHER: 4, JACKET: 5, CLOTH: 6, GLOVE: 7, HELMET: 8, VISOR: 9, RED: 10, GREEN: 11,
    WHITE: 12, LAMP: 13, EXHAUST: 14, VOID: 15, STEEL: 16, BLADE: 17, SKIN: 18, LINING: 19, ENGINE: 20, STRAP: 21, KNOB: 22, HUB: 23, TAIL: 24 };
  // ... and which part of the aircraft it belongs to (second number), for the paint scheme.
  const P = { HULL: 0, WING: 1, STAB: 2, FIN: 3, OTHER: 4 };
  const EYE = new V3(0, 0.78, 0.35);
  // The instrument panel: a plane facing aft. The canvas covers it exactly.
  const PAN = { w: 0.70, h: 0.35, top: 0.575, z: -0.42, cw: 1536, ch: 768 };

  // ================================================================ geometry building
  const _p = new V3(), _a = new V3(), _b = new V3(), _n = new V3(), _r = new V3(), _t = new V3();
  const lin = (a, b, n) => { const o = []; for (let i = 0; i <= n; i++) o.push(a + (b - a) * i / n); return o; };
  const cosine = (a, b, n) => lin(0, 1, n).map(t => a + (b - a) * (0.5 - 0.5 * Math.cos(PI * t))); // denser at both ends
  const mat4 = (x, y, z, rx, ry, rz) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new V3(1, 1, 1));

  // A growing mesh. Every surface is a grid of a function (u, v) -> point; normals come from the
  // function itself, so they are smooth inside a grid and creased where two grids meet.
  class Geo {
    constructor() { this.pos = []; this.nrm = []; this.uv = []; this.tag = []; this.idx = []; this.n = 0; this.xf = null; }
    // us, vs: parameter values. o: mat, part, ao, tear (metres to a break line; number or fn(p)), uv(fn), wrap (u is
    // periodic), ref (point or fn(p, out): normals face away from it) or dir (normals face along it), flip.
    grid(us, vs, fn, o) {
      const nu = us.length, nv = vs.length, base = this.n, u0 = us[0], u1 = us[nu - 1], v0 = vs[0], v1 = vs[nv - 1];
      const eu = (u1 - u0) * 1e-3, ev = (v1 - v0) * 1e-3, ps = [], ns = [], c = new V3(); let vote = 0;
      const lu = Math.min(u0, u1), hu = Math.max(u0, u1), lv = Math.min(v0, v1), hv = Math.max(v0, v1);
      const slope = (u, v, out) => {
        const ua = o.wrap ? u - eu : clamp(u - eu, lu, hu), ub = o.wrap ? u + eu : clamp(u + eu, lu, hu), va = clamp(v - ev, lv, hv), vb = clamp(v + ev, lv, hv);
        fn(ub, v, _a); fn(ua, v, _b); _r.subVectors(_a, _b); fn(u, vb, _a); fn(u, va, _b); _t.subVectors(_a, _b);
        const m = _r.length() * _t.length(); out.crossVectors(_r, _t); return m > 1e-14 && out.length() / m > 1e-3 && _r.length() > 1e-7;
      };
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const u = us[i], v = vs[j]; fn(u, v, _p);
        if (!slope(u, v, _n)) { // a pole or a pinched edge: look a little way inside
          const vm = (v0 + v1) / 2, um = (u0 + u1) / 2;
          for (let k = 0.004; k < 0.1 && !slope(lerp(u, um, k * 0.3), lerp(v, vm, k), _n); k *= 2);
        }
        if (_n.lengthSq() < 1e-24) _n.set(0, 1, 0); _n.normalize();
        if (o.dir) vote += _n.dot(o.dir); else { if (typeof o.ref === 'function') o.ref(_p, c); else if (o.ref) c.copy(o.ref); vote += Math.sign(_n.dot(_r.subVectors(_p, c))); }
        ps.push(_p.x, _p.y, _p.z); ns.push(_n.x, _n.y, _n.z);
      }
      const s = (vote < 0 ? -1 : 1) * (o.flip ? -1 : 1), uvo = [0, 0];
      let mirror = 1, nm = null; if (this.xf) { mirror = this.xf.determinant() < 0 ? -1 : 1; nm = new THREE.Matrix3().getNormalMatrix(this.xf); }
      for (let k = 0, j = 0; j < nv; j++) for (let i = 0; i < nu; i++, k += 3) {
        _p.set(ps[k], ps[k + 1], ps[k + 2]); _n.set(ns[k] * s, ns[k + 1] * s, ns[k + 2] * s);
        if (o.uv) o.uv(us[i], vs[j], _p, uvo); else { uvo[0] = us[i]; uvo[1] = vs[j]; }
        const ao = o.ao === undefined ? 1 : typeof o.ao === 'function' ? o.ao(_p, _n) : o.ao, tear = o.tear === undefined ? 9 : typeof o.tear === 'function' ? o.tear(_p) : o.tear;
        if (this.xf) { _p.applyMatrix4(this.xf); _n.applyMatrix3(nm).normalize(); }
        this.pos.push(_p.x, _p.y, _p.z); this.nrm.push(_n.x, _n.y, _n.z); this.uv.push(uvo[0], uvo[1]); this.tag.push(o.mat || 0, o.part === undefined ? P.OTHER : o.part, ao, tear);
      }
      const front = s * mirror > 0;
      for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) {
        const a = base + j * nu + i, b = a + 1, d = a + nu, e = d + 1;
        if (front) this.idx.push(a, b, d, b, e, d); else this.idx.push(a, d, b, b, d, e);
      }
      this.n += nu * nv; return this;
    }
    // A round bar along points [x, y, z, radius], with rounded ends. sx squashes it along the side axis.
    tube(pts, seg, o) {
      const c = new THREE.CatmullRomCurve3(pts.map(q => new V3(q[0], q[1], q[2])), false, 'centripetal'), m = pts.length - 1, up = o.up || new V3(0, 0, 1), sx = o.sx || 1;
      const T = new V3(), A = new V3(), B = new V3(), rad = t => { const f = clamp(t, 0, 1) * m, i = Math.min(m - 1, Math.floor(f)); return lerp(pts[i][3], pts[i + 1][3], f - i); };
      const fn = (u, v, out) => {
        const t = clamp(v, 0, 1), over = v < 0 ? v : v > 1 ? v - 1 : 0, r = rad(t);
        c.getPoint(t, out); c.getTangent(t, T).normalize(); A.crossVectors(up, T); if (A.lengthSq() < 1e-6) A.set(1, 0, 0).cross(T); A.normalize(); B.crossVectors(T, A);
        const k = Math.cos(over * PI / 2) * r; out.addScaledVector(T, Math.sin(over * PI / 2) * r * (o.cap === undefined ? 1 : o.cap)).addScaledVector(A, Math.cos(u) * k * sx).addScaledVector(B, Math.sin(u) * k);
      };
      const vs = [-1, -0.7, -0.35].concat(lin(0, 1, seg), [1.35, 1.7, 2]), mid = new V3();
      return this.grid(lin(0, 2 * PI, N(o.around || 14)), vs, fn, Object.assign({ wrap: true, ref: (p, q) => { let best = 1e9; for (let i = 0; i <= 8; i++) { c.getPoint(i / 8, mid); const d = mid.distanceToSquared(p); if (d < best) { best = d; q.copy(mid); } } } }, o));
    }
    ball(x, y, z, rx, ry, rz, o) {
      return this.grid(lin(0, 2 * PI, N(o.around || 20)), lin(-PI / 2, PI / 2, N(o.up || 12)), (u, v, q) => q.set(x + rx * Math.cos(v) * Math.cos(u), y + ry * Math.sin(v), z + rz * Math.cos(v) * Math.sin(u)), Object.assign({ wrap: true, ref: new V3(x, y, z) }, o));
    }
    // A box with rounded edges: centre, half sizes, edge radius.
    box(x, y, z, sx, sy, sz, r, o) {
      const us = [], vs = [], k = 3; r = Math.min(r, sx, sy, sz);
      for (let q = 0; q < 4; q++) for (let i = 0; i <= k; i++) us.push(q * 10 + i / k); us.push(40);
      for (let h = 0; h < 2; h++) for (let i = 0; i <= k; i++) vs.push(h * 10 + i / k);
      const ang = (w, q) => (q + Math.min(1, w - q * 10)) * PI / 2, d = new V3(), start = this.n, fn = (u, v, out) => {
        const q = Math.min(3, Math.floor(u / 10 + 1e-9)), a = u >= 40 ? 0 : ang(u, q), qq = u >= 40 ? 0 : q, h = v >= 10 ? 1 : 0, b = h ? (v - 10) * PI / 2 : (v - 1) * PI / 2;
        d.set(Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a));
        out.set(x + (qq === 0 || qq === 3 ? 1 : -1) * (sx - r) + d.x * r, y + (h ? 1 : -1) * (sy - r) + d.y * r, z + (qq < 2 ? 1 : -1) * (sz - r) + d.z * r);
      };
      // The grid's own slopes break on the flat jumps, so normals are set from the direction afterwards.
      this.grid(us, vs, fn, Object.assign({ ref: new V3(x, y, z) }, o));
      const nm = this.xf && new THREE.Matrix3().getNormalMatrix(this.xf); let i = start;
      for (const v of vs) for (const u of us) { fn(u, v, _p); _n.copy(d); if (nm) _n.applyMatrix3(nm).normalize(); this.nrm[i * 3] = _n.x; this.nrm[i * 3 + 1] = _n.y; this.nrm[i * 3 + 2] = _n.z; i++; }
      for (const s of [-1, 1]) this.grid([-1, 1], [-1, 1], (u, v, out) => out.set(x + u * (sx - r), y + s * sy, z + v * (sz - r)), Object.assign({}, o, { dir: new V3(0, s, 0) }));
      return this;
    }
    // Turned on an axis: profile [[radius, along], ...]; crease: each step flat with a hard edge.
    lathe(m, prof, o) {
      const keep = this.xf; this.xf = keep ? keep.clone().multiply(m) : m;
      const run = (pr, vs) => this.grid(lin(0, 2 * PI, N(o.around || 32)), vs, (u, v, q) => {
        const i = Math.min(pr.length - 2, Math.floor(v)), f = v - i, r = lerp(pr[i][0], pr[i + 1][0], f), a = lerp(pr[i][1], pr[i + 1][1], f); q.set(Math.cos(u) * r, Math.sin(u) * r, a);
      }, Object.assign({ wrap: true, ref: (p, q) => q.set(0, 0, o.mid === undefined ? p.z : o.mid) }, o));
      if (o.crease) for (let i = 0; i < prof.length - 1; i++) run([prof[i], prof[i + 1]], [0, 1]); else run(prof, lin(0, prof.length - 1, (prof.length - 1) * (o.fine || 1)));
      this.xf = keep; return this;
    }
    at(m, fn) { const keep = this.xf; this.xf = keep ? keep.clone().multiply(m) : m; fn(this); this.xf = keep; return this; }
    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('aTag', new THREE.Float32BufferAttribute(this.tag, 4));
      g.setIndex(this.idx); g.computeBoundingBox(); IC.Plane.triangles += this.idx.length / 3; return g;
    }
  }

  // ================================================================ the shapes
  // Fuselage sections, nose to tail: z, half width, top, bottom, superellipse power.
  const HULL = [
    [-2.545, 0.225, 0.225, -0.225, 2], [-2.575, 0.265, 0.258, -0.27, 2.05], [-2.568, 0.385, 0.325, -0.365, 2.15], [-2.50, 0.435, 0.365, -0.42, 2.25], [-2.36, 0.462, 0.395, -0.462, 2.35],
    [-2.1, 0.486, 0.418, -0.503, 2.45], [-1.7, 0.503, 0.438, -0.532, 2.5], [-1.15, 0.52, 0.468, -0.55, 2.6], [-0.55, 0.53, 0.503, -0.56, 2.6], [0, 0.53, 0.508, -0.565, 2.6],
    [0.5, 0.52, 0.507, -0.56, 2.6], [1.0, 0.485, 0.506, -0.542, 2.5], [1.5, 0.43, 0.498, -0.502, 2.4], [2.2, 0.335, 0.47, -0.405, 2.3], [3.0, 0.225, 0.425, -0.24, 2.2],
    [3.6, 0.14, 0.382, -0.09, 2.1], [3.98, 0.078, 0.342, 0.01, 2], [4.14, 0.045, 0.30, 0.07, 2], [4.19, 0.002, 0.19, 0.17, 2]];
  const cr = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const row = [0, 0, 0, 0, 0];
  const hullQ = q => { const i = clamp(Math.floor(q), 0, HULL.length - 2), t = q - i, A = HULL[Math.max(0, i - 1)], B = HULL[i], C = HULL[i + 1], D = HULL[Math.min(HULL.length - 1, i + 2)]; for (let k = 0; k < 5; k++) row[k] = cr(A[k], B[k], C[k], D[k], t); return row; };
  const qAt = z => { let a = 3, b = HULL.length - 1; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (hullQ(m)[0] < z) a = m; else b = m; } return (a + b) / 2; };
  const hullPt = (th, q, out, grow) => { const [z, w, t, b, n] = hullQ(q), W = Math.max(w + (grow || 0), 1e-4), H = Math.max((t - b) / 2 + (grow || 0), 1e-4), s = Math.sin(th), c = Math.cos(th), r = Math.pow(Math.pow(Math.abs(s / W), n) + Math.pow(Math.abs(c / H), n), -1 / n); return out.set(s * r, (t + b) / 2 + c * r, z); };
  // Height of the skin above (top) or below a point; NaN-free outside the hull.
  const hullY = (x, z, top) => { const [, w, t, b, n] = hullQ(qAt(z)), k = Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(x) / w), n)), 1 / n); return (t + b) / 2 + (top ? 1 : -1) * (t - b) / 2 * k; };
  const hullX = (y, z) => { const [, w, t, b, n] = hullQ(qAt(z)), k = Math.min(1, Math.abs(y - (t + b) / 2) / ((t - b) / 2)); return w * Math.pow(1 - Math.pow(k, n), 1 / n); };
  // The cockpit opening in plan: a rounded rectangle. The shader cuts it out of the skin with the same numbers.
  const OPEN = { x: 0.40, z: 0.40, l: 0.95 };
  const openX = z => OPEN.x * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(z - OPEN.z) / OPEN.l, 4)), 0.25);
  const TOP = [[-0.55, 0.506], [-0.45, 0.618], [-0.30, 0.765], [-0.10, 0.915], [0.15, 1.03], [0.40, 1.07], [0.70, 1.02], [0.95, 0.90], [1.15, 0.755], [1.28, 0.62], [1.35, 0.50]];
  const canopyTop = z => { let i = 0; while (i < TOP.length - 2 && z > TOP[i + 1][0]) i++; const s = k => (TOP[Math.min(TOP.length - 1, k + 1)][1] - TOP[Math.max(0, k - 1)][1]) / (TOP[Math.min(TOP.length - 1, k + 1)][0] - TOP[Math.max(0, k - 1)][0]), h = TOP[i + 1][0] - TOP[i][0], t = clamp((z - TOP[i][0]) / h, 0, 1), t2 = t * t, t3 = t2 * t;
    return TOP[i][1] * (2 * t3 - 3 * t2 + 1) + s(i) * h * (t3 - 2 * t2 + t) + TOP[i + 1][1] * (3 * t2 - 2 * t3) + s(i + 1) * h * (t3 - t2); };
  // Canopy surface: f runs 0 (front) to PI (back), th 0 (right sill) over the top to PI (left sill).
  const canopyPt = (th, f, out, grow) => { const z = OPEN.z - OPEN.l * Math.cos(f), w = openX(z), ys = hullY(w, z, true), yt = canopyTop(z), s = Math.max(0, Math.sin(th)), g = grow || 0;
    return out.set((w + g) * Math.cos(th) * (1 + 0.06 * s), ys + (Math.max(yt - ys, 0) + g) * Math.pow(s, 0.9), z); };

  // A wing-like surface. c = cos(PI s): s = 0 upper trailing edge, 0.5 leading edge, 1 lower trailing edge.
  const thick = c => { const a = Math.abs(c), x = c * c; return 5 * (0.2969 * a - x * (0.126 + x * (0.3516 - x * (0.2843 - 0.1036 * x)))) * Math.sign(c); };
  const FLAP = [0.72, 2.60], AIL = [2.68, 4.52], HC = 0.745; // flap and aileron spans, hinge line as a share of the chord
  const TAN5 = Math.tan(5 * DEG);
  const wingZ = X => { const t = sat((X - 4.55) / 0.45), k = Math.sqrt(Math.max(0, 1 - t * t)), f = Math.exp(-Math.max(X - 0.49, 0) / 0.07); return [-0.75 + 0.056 * X + (1 - k) * 0.40, 0.75 - 0.064 * X - (1 - k) * 0.20 + 0.36 * f, k, f]; };
  const wingPt = (X, s, out) => { const [le, te, k, f] = wingZ(X), ch = te - le, c = Math.cos(PI * s), x = c * c, th = lerp(0.155, 0.12, X / 5), cam = 0.02 * (x < 0.4 ? (0.8 * x - x * x) / 0.16 : (0.2 + 0.8 * x - x * x) / 0.36), z = le + ch * x;
    const base = 1.5 - 0.12 * X; // the root fillet stretches the chord but not the thickness
    const y = -0.35 + X * TAN5 + (cam * base + thick(c) * th * base) * k - 0.03 * z + f * smooth(0.02, 0.5, x) * (c > 0 ? 0.15 : -0.05); return out.set(X, y, z); };
  const stabPt = (X, s, out) => { const t = sat((X - 1.5) / 0.2), k = Math.sqrt(Math.max(0, 1 - t * t)), le = 3.62 + 0.10 * X + (1 - k) * 0.22, te = 4.46 - 0.05 * X - (1 - k) * 0.12, c = Math.cos(PI * s), f = Math.exp(-Math.max(X - 0.09, 0) / 0.05);
    return out.set(X, 0.17 + 0.02 * X + thick(c) * lerp(0.082, 0.05, X / 1.7) * k + f * 0.025 * Math.sign(c) * smooth(0, 0.4, c * c), le + (te - le) * c * c); };
  const STAB_H = 4.13;
  const finPt = (y, s, out) => { const t = sat((y - 1.5) / 0.2), k = Math.sqrt(Math.max(0, 1 - t * t)), le = 3.50 + 0.46 * (y - 0.38) - 0.85 * Math.min(1, Math.exp(-(y - 0.36) / 0.11)) + (1 - k) * 0.30, te = 4.70 - 0.015 * y - (1 - k) * 0.12, c = Math.cos(PI * s), f = Math.min(1, Math.exp(-(y - 0.40) / 0.05));
    return out.set((thick(c) * lerp(0.09, 0.048, sat(y / 1.7)) + f * 0.03 * Math.sign(c) * smooth(0, 0.4, c * c)) * k, y, le + (te - le) * c * c); };
  const finH = y => 4.235 + 0.085 * y;
  // s where a section meets a given z (upper side).
  const sAt = (pt, X, z) => { let a = 0, b = 0.5; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (pt(X, m, _a).z > z) a = m; else b = m; } return (a + b) / 2; };

  // Skin of one spanwise stretch. cut(X): z of the hinge line, or null for the full section.
  function skin(g, pt, side, Xs, cut, o, n) {
    const flip = (X, s, out) => { pt(X, s, out); if (o.vertical) return out; out.x *= side; return out; };
    const s0 = X => cut ? sAt(pt, X, cut(X)) : 0, memo = new Map(), S0 = X => { const k = Math.round(X * 1e5); let v = memo.get(k); if (v === undefined) memo.set(k, v = s0(X)); return v; };
    const uv = (v, X, p, out) => { const c = Math.cos(PI * lerp(S0(X), 1 - S0(X), v)); out[0] = c * c * Math.sign(c); out[1] = X; };
    const mid = new V3(), ref = (p, q) => { const X = o.vertical ? p.y : Math.abs(p.x); pt(X, 0.3, q); pt(X, 0.7, mid); q.add(mid).multiplyScalar(0.5); if (!o.vertical) q.x *= side; q.z = lerp(q.z, p.z, 0.9); };
    g.grid(cosine(0, 1, N(n || 44)), Xs, (v, X, out) => flip(X, lerp(S0(X), 1 - S0(X), v), out), Object.assign({ uv, ref }, o));
    if (!cut) g.grid([0, 1], Xs, (v, X, out) => { flip(X, 0, out); flip(X, 1, mid); out.lerp(mid, v); }, Object.assign({}, o, { dir: new V3(0, 0, 1), uv })); // the blunt edge itself
    else { // the hollow the control surface turns in
      const U = new V3(), L = new V3();
      g.grid(lin(0, PI, N(8)), Xs, (a, X, out) => { flip(X, S0(X), U); flip(X, 1 - S0(X), L); const h = U.distanceTo(L) * 0.45; out.copy(U).add(L).multiplyScalar(0.5); mid.copy(U).sub(L).multiplyScalar(0.5); out.addScaledVector(mid, Math.cos(a)); out.z -= h * Math.sin(a); }, Object.assign({}, o, { mat: M.LINING, ao: 0.35, dir: new V3(0, 0, 1) }));
    }
  }
  // A flat rib across the section at X, from s0 to the leading edge (or the trailing part only with tail = true).
  function rib(g, pt, side, X, dirX, o, s0, s1) {
    const q = new V3(), dir = o.vertical ? new V3(0, dirX, 0) : new V3(dirX * side, 0, 0);
    g.grid(cosine(s0 || 0, s1 === undefined ? 0.5 : s1, N(18)), [0, 1], (s, v, out) => { pt(X, s, out); pt(X, 1 - s, q); out.lerp(q, v); if (!o.vertical) out.x *= side; }, Object.assign({}, o, { dir }));
  }
  // A hinged surface behind the hinge line: rounded nose, sharp trailing edge, closed ends. Returns {a, axis}.
  function hinged(g, pt, side, X0, X1, cut, o, n) {
    const U = new V3(), L = new V3(), m = new V3(), memo = new Map(), S1 = X => { const k = Math.round(X * 1e5); let v = memo.get(k); if (v === undefined) memo.set(k, v = sAt(pt, X, cut(X))); return v; };
    const at = (v, X, out) => { const s = S1(X); if (v < 1) pt(X, s * v, out); else if (v > 2) pt(X, 1 - s * (3 - v), out); else { pt(X, s, U); pt(X, 1 - s, L); const a = (v - 1) * PI, h = U.distanceTo(L) * 0.42; m.copy(U).sub(L).multiplyScalar(0.5); out.copy(U).add(L).multiplyScalar(0.5).addScaledVector(m, Math.cos(a)); out.z -= h * Math.sin(a); } if (!o.vertical) out.x *= side; return out; };
    const uv = (v, X, p, out) => { out[0] = (v < 1.5 ? 1 : -1) * lerp(1, HC, Math.min(1, v < 1.5 ? v : 3 - v)); out[1] = X; }, vs = lin(0, 1, N(8)).concat(lin(1, 2, N(8)).slice(1), lin(2, 3, N(8)).slice(1)), q = new V3();
    g.grid(vs, lin(X0, X1, N(n || 16)), at, Object.assign({ uv, ref: (p, c) => { const X = o.vertical ? p.y : Math.abs(p.x); at(0.5, X, c); at(2.5, X, q); c.add(q).multiplyScalar(0.5); } }, o));
    for (const [X, d] of [[X0, -1], [X1, 1]]) g.grid(lin(0, 1.5, 12), [0, 1], (v, w, out) => { at(v, X, out); at(3 - v, X, q); out.lerp(q, w); }, Object.assign({}, o, { dir: o.vertical ? new V3(0, d, 0) : new V3(d * side, 0, 0), uv: (v, w, p, out) => { out[0] = 0.9; out[1] = X; } }));
    const a = at(1.5, X0, new V3()).clone(), b = at(1.5, X1, new V3()).clone(); const e1 = new V3(), e2 = new V3(); at(1, X0, e1); at(2, X0, e2); a.copy(e1).add(e2).multiplyScalar(0.5); at(1, X1, e1); at(2, X1, e2); b.copy(e1).add(e2).multiplyScalar(0.5);
    const axis = b.sub(a).normalize(); if (!o.vertical && axis.x < 0) axis.negate(); return { a, axis };
  }

  // ================================================================ materials
  const U = {
    uFlex: { value: 0 }, uDmg: { value: 0 }, uWell: { value: new THREE.Vector3() }, // wells open: main leg slots, main wheels, nose
    uGlow: { value: new THREE.Vector4() },                                         // nav, strobe, landing lamp, tail light
    uBlade: { value: 1 }, uCock: { value: 0 }, uLimb: { value: [] }, uCoat: { value: 1 }, uPanel: { value: null }, uBack: { value: 0.3 },
    uDisc: { value: new THREE.Vector3() }, uGlass: { value: 1 }, uFwd: { value: new V3(0, 0, -1) },
  };
  for (let i = 0; i < 16; i++) U.uLimb.value.push(new V3());
  const VS = /* glsl */`
in vec4 aTag; uniform float uFlex, uDmg; uniform vec3 uLimb[16];
out vec3 vPos, vRel, vW, vN, vNo; out vec2 vUv; out vec4 vTag;
void main(){
  vec3 p = position, n = normal;
#ifdef LIMB
  // Arms and legs: a tube bent through shoulder, elbow and wrist, which the pilot's inverse kinematics set.
  int k = int(aTag.y + .5) * 4; vec3 a = uLimb[k], b = uLimb[k + 1], c = uLimb[k + 2], nn = uLimb[k + 3]; float t = position.x, w = .28;
  vec3 q0 = mix(b, a, w), q2 = mix(b, c, w), at, T;
  if (t < 1. - w) { at = a + (b - a) * t; T = b - a; }
  else if (t > 1. + w) { at = b + (c - b) * (t - 1.); T = c - b; }
  else { float s = (t - 1. + w) / (2. * w); at = mix(mix(q0, b, s), mix(b, q2, s), s); T = mix(b - q0, q2 - b, s); }
  T = normalize(T); vec3 S = normalize(cross(T, nn)), Q = cross(S, T);
  p = at + Q * position.y + S * position.z; n = normalize(T * normal.x + Q * normal.y + S * normal.z);
#else
  p.y += uFlex * sq(max(abs(p.x) - 1.2, 0.) / 3.8);
#endif
  vPos = position; vNo = normal; vUv = uv; vTag = aTag;
  vec4 e = modelViewMatrix * vec4(p, 1.); // the product is made on the CPU in doubles: no jitter far from the origin
  vRel = e.xyz * mat3(viewMatrix); vW = (modelMatrix * vec4(p, 1.)).xyz; vN = mat3(modelMatrix) * n;
  gl_Position = projectionMatrix * e;
}`;
  const CUTS = /* glsl */`
in vec3 vPos, vRel, vW, vN, vNo; in vec2 vUv; in vec4 vTag; uniform float uDmg, uBlade; uniform vec3 uWell;
bool cutOut(){
  int id = int(vTag.x + .5), part = int(vTag.y + .5); vec3 p = vPos;
#ifndef LIMB
  if (id == 0 && part == 0) {
    if (p.y > .2) { vec2 q = abs(vec2(p.x, p.z - ${OPEN.z.toFixed(2)})) / vec2(${OPEN.x.toFixed(2)}, ${OPEN.l.toFixed(2)}); q *= q; q *= q; if (q.x + q.y < 1.) return true; }
    if (p.z < -2.3) { vec2 q = (vec2(abs(p.x), p.y) - vec2(.31, 0.)) / vec2(.056, .085); if (dot(q, q) < 1.) return true; }
    if (uWell.z > .5 && p.y < -.3 && abs(p.x) < .125 && p.z > -1.62 && p.z < -.28) return true;
  }
  if (id == 0 && part < 2 && vNo.y < -.1 && p.y < -.2) {
    float ax = abs(p.x), dz = p.z - .12;
    if (uWell.x > .5 && ax > .48 && ax < 1.43 && abs(dz) < .072) return true;
    if (uWell.y > .5 && length(vec2(ax - .26, dz)) < .235) return true;
  }
  if (id == 0 && part == 1 && vNo.y > 0. && abs(p.x) < .49 && p.z < .70) return true; // the fillet inside the cockpit walls
  if (id == 17 && uBlade < .999 && ign(gl_FragCoord.xy + mod(uTime * 60., 16.) * 5.588238) > uBlade) return true;
  if (uDmg > .5 && vTag.w < 8.) { float j = .015 + .10 * vnoise(p.xy * 23. + p.z * 31.) + .05 * vnoise(p.zy * 71. + p.x * 40.); if (vTag.w < j) return true; }
#endif
  return false; }
`;
  const FS = CUTS + /* glsl */`
uniform vec4 uGlow; uniform float uCoat, uCock;
float px;
float ln(float d, float w){ return (1. - smoothstep(w * .5, w * .5 + px, abs(d))) * min(1., w / px); }
float dot2(vec2 q, float r){ return (1. - smoothstep(r - px * .5, r + px * .5, length(q))) * sat(1.6 - px / r); }
float rp(float x, float t){ return (fract(x / t + .5) - .5) * t; }
float rr(vec2 q, vec2 b, float r){ q = abs(q) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
const vec3 CREAM = vec3(.72, .635, .455), REDP = vec3(.40, .020, .014), INK = vec3(.028, .027, .030);
void main(){
  if (cutOut()) discard;
  int id = int(vTag.x + .5), part = int(vTag.y + .5); vec3 p = vPos, v = normalize(-vRel); float ao = vTag.z;
  px = max(length(fwidth(p)) * .7, 1e-5);
  vec3 n = normalize(vN); bool back = !gl_FrontFacing; if (back) n = -n;
  vec3 alb = vec3(.5), emi = vec3(0.), trans = vec3(0.); float rough = .5, metal = 0., coat = 0., h = 0.; // h: height in metres, for the bump
  float grain = vnoise(p.xz * 190. + p.y * 137.), blot = vnoise(p.xz * 7. + p.y * 5.3);
  if (id == 0) { // ---- painted skin
    float X = abs(p.x), line = 0., riv = 0., soot = 0.; coat = uCoat; rough = .32; alb = CREAM;
    float red = 0., ink = 0.;
    if (part == 0) {
      float top = .055 + .05 * smoothstep(-2.5, -1., p.z) + .31 * pow(sat((p.z + .6) / 4.2), 2.2);
      float bot = -.05 - .05 * smoothstep(-2.5, -1., p.z) + .36 * pow(sat((p.z + .2) / 4.4), 2.3);
      red = smoothstep(bot - px, bot + px, p.y) * smoothstep(top + px, top - px, p.y);
      ink = ln(p.y - bot + .034, .016);
      float gl = smoothstep(.0, px * 2., .30 - .10 * smoothstep(-1.4, -2.6, p.z) - X) * step(.05, p.y) * smoothstep(-.42, -.42 - px * 2., p.z) * smoothstep(-2.46, -2.46 + px * 2., p.z);
      alb = mix(mix(alb, REDP, red), INK, ink); alb = mix(alb, INK * .8, gl); rough = mix(rough, .72, gl); coat *= 1. - gl;
      float dz = min(min(abs(p.z + 2.32), abs(p.z + 1.15)), min(min(abs(p.z + .68), abs(p.z - 1.55)), min(abs(p.z - 2.2), min(abs(p.z - 2.85), abs(p.z - 3.5)))));
      float dy = min(abs(p.y + .235) + step(-1.15, p.z) * 9., abs(p.y + .16 - .11 * (p.z - 1.55)) + step(p.z, 1.55) * 9.);
      line = max(ln(dz, .0045), ln(dy, .004));
      riv = max(dot2(vec2(rp(p.y + p.x * step(.4, abs(vNo.y)), .042), dz - .02), .0032), dot2(vec2(rp(p.z, .045), dy - .018), .0032));
      vec2 q = vec2(p.z, p.y); float side = step(.35, abs(vNo.x));
      float hat = min(abs(rr(q - vec2(-1.72, .18), vec2(.15, .075), .03)), min(abs(rr(q - vec2(2.52, -.07), vec2(.12, .08), .03)), abs(rr(q - vec2(1.0, -.33), vec2(.16, .07), .03))));
      line = max(line, side * ln(hat, .004));
      riv = max(riv, side * max(dot2(abs(q - vec2(-1.72, .18)) - vec2(.13, .055), .006), dot2(abs(q - vec2(2.52, -.07)) - vec2(.10, .06), .006)));
      // Louvres that let the engine heat out.
      vec2 lq = q - vec2(-1.36, .19); float lo = side * step(abs(lq.x), .10) * step(abs(lq.y), .065), lf = fract(lq.x / .034);
      h += lo * lf * .004 * sat(1. - px / .012); alb *= 1. - lo * .55 * smoothstep(.65, .95, lf) * sat(1.2 - px / .02);
      float ey = p.y + .43 - .03 * (p.z + 1.1);
      soot = exp(-sq(ey / (.045 + .05 * sat((p.z + 1.2) / 2.)))) * smoothstep(-1.28, -1.12, p.z) * exp(-max(p.z + 1.1, 0.) / .95) * (.6 + .7 * vnoise(vec2(p.z * 2.5, p.y * 46.)));
      soot += .25 * smoothstep(-.3, -.56, p.y) * smoothstep(-1.6, -.4, p.z) * (.3 + .7 * vnoise(vec2(p.z * 1.8, p.x * 31.)));
      soot += .5 * (1. - smoothstep(.0, .03, abs(length((vec2(X, p.y) - vec2(.31, 0.)) / vec2(.056, .085)) - 1.) * .07)) * step(p.z, -2.3) * .4;
      if (uDmg > .5) { float w = (1. - smoothstep(.02, .10, abs(p.y + .35 + .03 * p.z) - .09 * sqrt(sat(1. - sq(p.z / .8))) )) * step(abs(p.z), .8 + .1 * blot); alb = mix(alb, vec3(.03, .035, .025), w); coat *= 1. - w; rough = mix(rough, .8, w); }
    } else if (part == 1) {
      float cx = abs(vUv.x), up = step(0., vUv.x), s = X + p.z * .30;
      red = max(smoothstep(4.50 - px, 4.50 + px, X), smoothstep(.13 + px, .13 - px, abs(s - 3.78)));
      ink = max(ln(s - 3.98, .022), ln(X - 4.45, .018)); alb = mix(mix(alb, REDP, red), INK, ink);
      float wk = up * smoothstep(px, -px, rr(vec2(X - .79, p.z + .10), vec2(.17, .36), .04));
      alb = mix(alb, vec3(.035) * (.7 + .6 * grain), wk); rough = mix(rough, .9, wk); coat *= 1. - wk; h += wk * grain * .0006 * sat(1. - px / .004);
      float ribs = min(min(abs(X - 1.55), abs(X - 2.64)), min(abs(X - 3.35), abs(X - 4.40))), c1 = abs(cx - .13) * 1.2, c2 = abs(cx - .46) * 1.2;
      line = max(ln(ribs, .0045), ln(c1, .004)) * step(.6, X); float seam = min(c1, c2);
      riv = max(dot2(vec2(rp(p.z, .045), ribs - .018), .003), dot2(vec2(rp(X, .05), seam - .016), .003)) * step(.98, X);
      vec2 q = vec2(X - 1.75, p.z + .22); line = max(line, up * ln(length(q) - .045, .004)); alb = mix(alb, vec3(.5, .5, .48), up * smoothstep(px, -px, length(q) - .040) * .85);
      line = max(line, (1. - up) * ln(length(vec2(rp(X - 2.2, .75), p.z - .02)) - .05, .004));
      soot = .30 * (1. - up) * smoothstep(1.9, 1.0, X) * smoothstep(-.3, .5, p.z) * (.4 + .6 * vnoise(vec2(X * 18., p.z * 2.))) + .16 * smoothstep(.95, .55, X) * up * smoothstep(-.2, .7, p.z) * vnoise(vec2(X * 26., p.z * 2.2));
    } else if (part == 2) {
      red = smoothstep(1.36 - px, 1.36 + px, X); ink = ln(X - 1.32, .014); alb = mix(mix(alb, REDP, red), INK, ink);
      line = max(ln(X - .75, .004), ln(X - 1.50, .003)); riv = dot2(vec2(rp(p.z, .04), X - .735), .003);
    } else if (part == 3) {
      float s = p.z - 3.62 - .46 * (p.y - .38), hi = p.y - .38;
      red = smoothstep(-px, px, s - .02 - .16 * hi) * smoothstep(px, -px, s - .60 + .06 * hi);
      ink = ln(s - .655 + .06 * hi, .02); alb = mix(mix(alb, REDP, red), INK, ink);
      // The mark: a rising sun of three bars over a chevron, in cream on the red.
      vec2 q = vec2(p.z - 4.205, p.y - 1.02); q.x -= q.y * .30; float m = 0.;
      float ch = abs(q.y + .055 - .55 * (.095 - abs(q.x))) - .013; m = max(m, step(abs(q.x), .095) * smoothstep(px, -px, ch)); ch = abs(q.y + .010 - .55 * (.095 - abs(q.x))) - .013; m = max(m, step(abs(q.x), .095) * smoothstep(px, -px, ch));
      float su = length(q - vec2(0., .085)) - .052; m = max(m, smoothstep(px, -px, su) * step(.060, q.y) * (1. - smoothstep(px, -px, abs(q.y - .092) - .004)));
      alb = mix(alb, CREAM, m); line = max(ln(p.y - 1.05 - .1 * (p.z - 4.), .0035) * step(p.z, 4.0), ln(p.y - 1.525, .003)); riv = dot2(vec2(rp(p.z, .04), p.y - 1.03 - .1 * (p.z - 4.)), .003) * step(p.z, 4.0);
    }
    line = min(line, 1.); alb *= 1. - .62 * line; coat *= 1. - line; h -= line * .0011 * sat(1.3 - px / .006); h += riv * .0007; alb *= 1. - .16 * riv;
    soot = sat(soot); alb = mix(alb, vec3(.022, .019, .017), soot * .82); rough = mix(rough, .75, soot); coat *= 1. - .85 * soot;
    alb *= .93 + .10 * blot; rough += .05 * blot; h += .00003 * grain * sat(1. - px / .003);
  } else if (id == 1) { alb = vec3(.86, .84, .80); metal = 1.; rough = .16 + .05 * abs(sin(atan(p.y, p.x) * 1. + length(p.xy) * 420.)) * sat(1. - px / .004) + .05 * blot;
    alb *= 1. - .5 * ln(p.z + 2.628, .004);
  } else if (id == 2) { alb = vec3(.022, .021, .021) * (.8 + .5 * blot); rough = .78; h += .002 * smoothstep(.35, .5, abs(fract(vUv.y * 9.) - .5)) * sat(1. - px / .006);
  } else if (id == 3) { alb = vec3(.030, .030, .032); rough = .62; h += .00022 * grain * sat(1. - px / .002);
  } else if (id == 4) { alb = vec3(.170, .066, .028) * (.8 + .35 * blot); rough = .46; float s = rp(p.x, .055); alb *= 1. - .5 * ln(s, .004); h += .004 * cos(s / .055 * PI) + .0002 * grain * sat(1. - px / .002);
  } else if (id == 5 || id == 6) { // cloth and jacket: folds gather at the joints
    alb = id == 5 ? vec3(.105, .048, .022) : vec3(.075, .068, .048); rough = id == 5 ? .48 : .92;
#ifdef LIMB
    float t = vUv.y, j = exp(-sq((t - 1.) / .33)) + .6 * exp(-sq((t - 1.82) / .16)), a = vUv.x; vec2 f = vec2(a * 1.1, t * 17. + sin(a * 2. + t * 5.) * .9);
    float fo = 1. - abs(vnoise(f) * 2. - 1.); fo *= fo; h += (.0065 * j + .0018) * fo; alb *= .72 + .42 * mix(1., fo, .7 * sat(j + .2)); ao *= .8 + .2 * fo;
    if (id == 5) { float cuff = smoothstep(1.86, 1.88, t); alb = mix(alb, vec3(.035, .022, .014), cuff); h += cuff * .0012 * sin(a * 40.) * sat(1. - px / .004); }
    float seam = ln((a - PI * .5) * .045, .0025); h -= seam * .001; alb *= 1. - .3 * seam;
#else
    vec2 f = vec2(p.x * 9. + p.y * 5. * sign(p.x), p.y * 26. + abs(p.x) * 30.); float fo = 1. - abs(vnoise(f) * 2. - 1.); h += .005 * fo * fo; alb *= .75 + .4 * fo;
    float zip = ln(p.x, .009) * step(p.z, .44) * step(.05, p.y); alb = mix(alb, vec3(.45, .38, .22), zip);
#endif
    h += .0002 * grain * sat(1. - px / .002);
  } else if (id == 7) { alb = vec3(.23, .135, .062) * (.8 + .4 * blot); rough = .58; h += .0003 * grain * sat(1. - px / .002);
  } else if (id == 8) { float s = abs(p.x); alb = mix(CREAM, REDP, smoothstep(.024 + px, .024 - px, s)); alb = mix(alb, INK, ln(s - .031, .005)); rough = .3; coat = 1.;
  } else if (id == 9) { alb = vec3(.012, .010, .009); rough = .1; coat = 1.;
  } else if (id == 10) { alb = vec3(.3, .01, .01); rough = .1; coat = 1.; emi = vec3(1., .035, .012) * uGlow.x;
  } else if (id == 11) { alb = vec3(.01, .3, .06); rough = .1; coat = 1.; emi = vec3(.02, 1., .22) * uGlow.x;
  } else if (id == 12) { alb = vec3(.6); rough = .1; coat = 1.; emi = vec3(1., .97, .95) * uGlow.y;
  } else if (id == 13) { alb = vec3(.75); metal = .5; rough = .12; coat = 1.; emi = vec3(1., .86, .66) * uGlow.z * (.25 + .75 * smoothstep(.055, .0, length(p.xy - vec2(0., -.83))));
  } else if (id == 24) { alb = vec3(.6); rough = .1; coat = 1.; emi = vec3(1., .9, .75) * uGlow.w;
  } else if (id == 14) { alb = mix(vec3(.42, .33, .27), vec3(.10, .07, .06), blot); metal = 1.; rough = .52 + .2 * blot;
  } else if (id == 15) { alb = vec3(.006); rough = .95; ao *= .3;
  } else if (id == 16) { alb = vec3(.72, .72, .72); metal = 1.; rough = .24 + .1 * blot;
  } else if (id == 17) { float r = length(p.xy); alb = vec3(.026); rough = .38; coat = .6; alb = mix(alb, vec3(.62, .40, .035), smoothstep(.955 - px, .955 + px, r)); alb = mix(alb, vec3(.5), smoothstep(px, -px, abs(r - .30) - .012) * .6);
  } else if (id == 18) { alb = vec3(.46, .25, .165); rough = .5; trans = vec3(.10, .02, .01);
  } else if (id == 19) { alb = vec3(.085, .088, .078); rough = .7; vec2 q = vec2(p.z, p.y); float r = ln(rp(p.z + .1, .32), .005); h -= r * .001; h += dot2(vec2(rp(p.y, .04), abs(rp(p.z + .1, .32)) - .018), .003) * .0007; alb *= 1. - .4 * r;
  } else if (id == 20) { alb = vec3(.20, .19, .18); metal = .8; rough = .55; float f = abs(rp(abs(p.x), .013)) / .0065; alb *= mix(.35, 1., f) ; ao *= .5;
  } else if (id == 21) { alb = vec3(.20, .18, .13); rough = .9; h += .0006 * sin(p.y * 900.) * sat(1. - px / .003);
  } else if (id == 22) { alb = vec3(.33, .02, .015); rough = .35; coat = .5;
  } else if (id == 23) { alb = vec3(.62, .60, .55); rough = .35; metal = .4; float r = length(vUv); }
  if (back && (id == 0)) { alb = vec3(.060, .066, .046); rough = .75; metal = 0.; coat = 0.; ao *= .28; h = 0.; }
  if (uDmg > .5 && vTag.w < 8.) { float s = smoothstep(.55, .02, vTag.w + .16 * blot); alb = mix(alb, vec3(.012), s * .9); rough = mix(rough, .9, s); coat *= 1. - s; float bare = smoothstep(.05, .0, abs(vTag.w - .13 - .07 * grain)); alb = mix(alb, vec3(.4), bare * .35); }
  // Bump from the height, worked out in screen space (camera-relative, so it stays exact far from the origin).
  vec3 dx = dFdx(vRel), dy = dFdy(vRel), r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1), hx = dFdx(h), hy = dFdy(h);
  float lim = length(dx) + length(dy) + 1e-9; hx = clamp(hx, -lim, lim); hy = clamp(hy, -lim, lim);
  vec3 bn = abs(det) * n - sign(det) * (hx * r1 + hy * r2); if (dot(bn, bn) > 1e-20) n = normalize(mix(n, normalize(bn), .85));
  float nv = max(dot(n, v), 1e-3); if (dot(n, v) < 0.) n = normalize(n - v * (dot(n, v) - .01));
  vec3 c = litPBR(vW, n, v, alb, sat(rough), metal, ao, trans);
  if (coat > .01) { // the clear lacquer over the paint: a second, sharper mirror
    vec3 gn = normalize(mix(n, normalize(vN) * (back ? -1. : 1.), .5)); nv = max(dot(gn, v), 1e-3); float F = (.04 + .96 * pow(1. - nv, 5.)) * coat; vec3 r = reflect(-v, gn), hv = normalize(uSunDir + v);
    float nl = sat(dot(gn, uSunDir)), nh = sat(dot(gn, hv)), a2 = .0004, D = a2 / (PI * sq(nh * nh * (a2 - 1.) + 1.));
    float under = sat(1. + r.y * 2.2) * .85 + .15;
    c = c * (1. - F) + envRad(r, .05) * F * mix(.35, 1., ao) * under + uSunColor * sunVis(vW, gn) * nl * min(D * .25 / max(nl * nv, .08), 220.) * (.04 + .96 * pow(1. - sat(dot(v, hv)), 5.)) * coat;
  }
  oColor = vec4(max(c + emi, vec3(0.)), .5);
}`;
  const FS_SHADOW = CUTS + 'void main(){ if (cutOut()) discard; oColor = vec4(1.); }';
  // Instruments: the canvas is the paint, a clear cover glints over it, and a lamp behind the figures glows faintly.
  const FS_PANEL = /* glsl */`
in vec3 vPos, vRel, vW, vN, vNo; in vec2 vUv; in vec4 vTag; uniform sampler2D uPanel; uniform float uBack;
void main(){ vec3 t = texture(uPanel, vUv).rgb, n = normalize(vN), v = normalize(-vRel); if (dot(n, v) < 0.) n = -n;
  vec3 c = litPBR(vW, n, v, t * .8, .42, 0., .62, vec3(0.)); c += t * t * uBack;
  oColor = vec4(c, .5); }`;
  // ---- things you see through. Each tests the opaque depth itself; light is added, alpha covers what is behind.
  const DEEP = /* glsl */`
in vec3 vPos, vRel, vW, vN, vNo; in vec2 vUv; in vec4 vTag; uniform vec3 uDisc, uFwd; uniform vec4 uGlow; uniform float uGlass, uCock, uDmg;
float room(float slack){ float z = dot(vRel, -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])); return viewZ(textureLod(uDepthTex, gl_FragCoord.xy / uRes, 0.).r) - z + slack; }
`;
  const FS_GLASS = DEEP + /* glsl */`
float scratch(vec2 q){ float s = 0.; for (int i = 0; i < 3; i++) { float a = 1.1 + float(i) * 2.13; vec2 r = mat2(cos(a), -sin(a), sin(a), cos(a)) * q; vec2 c = floor(vec2(r.x * 3., r.y * 26.)); vec2 f = fract(vec2(r.x * 3., r.y * 26.)); float o = hash12(c + float(i) * 57.); s += step(.72, o) * exp(-sq((f.y - .5 - .3 * sin(f.x * 2. + o * 9.)) * 26.)) * smoothstep(0., .2, f.x) * smoothstep(1., .7, f.x); } return s; }
void main(){ if (room(.012) < 0.) discard;
  vec3 v = normalize(-vRel), n = normalize(vN); if (dot(n, v) < 0.) n = -n; float nv = max(dot(n, v), .02), F = .04 + .96 * pow(1. - nv, 5.);
  vec3 r = reflect(-v, n), hv = normalize(uSunDir + v); float nh = sat(dot(n, hv)), nl = sat(dot(n, uSunDir)), a2 = .00012, D = a2 / (PI * sq(nh * nh * (a2 - 1.) + 1.));
  float sv = sunVis(vW, n), k = uGlass; vec3 c = envRad(r, .03) * F * k * (.25 + .75 * sat(1. + r.y * 2.));
  c += uSunColor * sv * nl * min(D * .25 / max(nl * nv, .1), 260.) * F * k;
  float a = .055 + F * .8 * k; vec3 tint = vec3(.012, .016, .016);
  if (uCock > .5) { float g = pow(sat(dot(-v, uSunDir)), 10.), sc = scratch(vPos.zy * 1.6 + vPos.x * .7) * .6 + .25 * smoothstep(.78, .92, vnoise(vPos.zy * 210. + vPos.x * 90.)); c += uSunColor * sv * sc * (.0002 + .0035 * g); a = .02 + F * .35 * k; }
  oColor = vec4(c + tint * a * uSunColor * .2, a); }`;
  const FS_DISC = DEEP + /* glsl */`
void main(){ if (uDisc.x < .002 || room(0.) < 0.) discard; float r = vUv.y, a = vUv.x;
  float chord = mix(.10, .145, smoothstep(.15, .5, r)) * (1. - .45 * smoothstep(.6, 1.05, r)), cov = 3. * chord / (6.283 * r) * (1. - smoothstep(1.03, 1.06, r));
  float lobe = pow(.5 + .5 * cos(3. * (a - uDisc.y)), 5.), lob2 = pow(.5 + .5 * cos(3. * (a + uDisc.y * .37) + 1.), 9.); cov *= .62 + 1.0 * lobe + .5 * lob2;
  vec3 n = normalize(vN), v = normalize(-vRel); if (dot(n, v) < 0.) n = -n; vec3 alb = mix(vec3(.035), vec3(.62, .38, .03), smoothstep(.95, .965, r));
  // Blade faces are twisted, so the sun runs around the disc as a soft bright wedge.
  vec3 tg = normalize(cross(n, normalize(vNo.xyz + 1e-4) )); float sheen = pow(sat(1. - abs(dot(normalize(vW - uCam + v * 1e-3), uSunDir))), 1.);
  vec3 sun = uSunColor * sunVis(vW, n); float wedge = pow(sat(.5 + .5 * cos(a * 2. - 1.1)), 6.);
  vec3 c = alb * (skyIrr(n) + sun * (.25 + .75 * sat(dot(n, uSunDir))) / PI) + (envRad(reflect(-v, n), .5) * .05 + sun * .02 * wedge * sheen);
  float al = sat(cov) * uDisc.x * (1. - .55 * uCock); oColor = vec4(c * al, al); }`;
  const VS_GLOW = /* glsl */`
in vec4 aTag; uniform float uFlex; out vec3 vPos, vRel, vW, vN, vNo; out vec2 vUv; out vec4 vTag;
void main(){ vec3 p = position; p.y += uFlex * sq(max(abs(p.x) - 1.2, 0.) / 3.8); vec4 e = modelViewMatrix * vec4(p, 1.); vUv = uv; vTag = aTag; vPos = p; vN = mat3(modelMatrix) * normal; vNo = normal;
  float d = length(e.xyz); e.xyz *= max(0.3, 1. - .10 / max(d, .01)); e.xy += uv * aTag.y * (1. + d * .012); vRel = e.xyz * mat3(viewMatrix); vW = (modelMatrix * vec4(p, 1.)).xyz; gl_Position = projectionMatrix * e; }`;
  const FS_GLOW = DEEP + /* glsl */`
void main(){ float q = dot(vUv, vUv); if (q > 1. || uDmg > .5) discard; float s = sat(room(.03) / .06); int k = int(vTag.x + .5);
  vec3 v = normalize(-vRel); float f = dot(v, normalize(vN)); vec3 c = k == 0 ? vec3(1., .05, .02) * uGlow.x : k == 1 ? vec3(.03, 1., .25) * uGlow.x : k == 2 ? vec3(1., .96, .93) * uGlow.y : k == 3 ? vec3(1., .86, .66) * uGlow.z * pow(sat(f), 6.) * 2. : vec3(1., .9, .75) * uGlow.w;
  if (k != 3 && k != 2) c *= .25 + .75 * smoothstep(-.4, .3, f);
  float g = pow(1. - q, 3.) * (.0012 + .10 * exp(-q * 34.)); /* a small core and a faint halo */ oColor = vec4(c * g * s, 0.); }`;

  // ================================================================ building the aircraft
  let scene, fx, group, body, fxRoot, mats, built = false;
  const pieces = [];    // what can come off: {name, outer, inner, c, ...}
  const node = {};      // every moving mesh or joint by name
  const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), IDQ = new THREE.Quaternion(), ONE = new V3(1, 1, 1);

  function mesh(g, parent, name, o) {
    const m = new THREE.Mesh(g.build ? g.build() : g, (o && o.mat) || mats.skin); m.name = name; m.frustumCulled = false; m.matrixAutoUpdate = false; parent.add(m); node[name] = m;
    if (!(o && o.quiet) && IC.Render && IC.Render.addCaster) IC.Render.addCaster(m, (o && o.shadow) || mats.shadow, true);
    return m;
  }
  function joint(parent, name) { const j = new THREE.Object3D(); j.matrixAutoUpdate = false; parent.add(j); node[name] = j; return j; }
  // A piece turns about its own middle once it flies off, but its meshes stay in body coordinates.
  function piece(name, x, y, z, o) { const outer = new THREE.Object3D(), inner = new THREE.Object3D(), c = new V3(x, y, z); outer.position.copy(c); inner.position.set(-x, -y, -z); outer.add(inner); body.add(outer);
    pieces.push(Object.assign({ name, outer, inner, c, v: new V3(), w: new V3(), pts: [], k2: 0.3, rest: 0, floats: true }, o)); return inner; }
  // Turn a mesh that is authored in body coordinates about a pivot: out = T(p + shift) R T(-p).
  const turn = (m, p, q, sx, sy, sz) => { m.matrix.compose(_a.set(p.x + (sx || 0), p.y + (sy || 0), p.z + (sz || 0)), q, ONE); _m2.makeTranslation(-p.x, -p.y, -p.z); m.matrix.multiply(_m2); m.matrixWorldNeedsUpdate = true; };

  // ---- fuselage
  function buildHull() {
    const th = lin(0, 2 * PI, N(72)), ref = (p, q) => q.set(0, 0.0, p.z + 0.02), Q = (z0, z1, n) => lin(qAt(z0), qAt(z1), n), opt = tear => ({ mat: M.PAINT, part: P.HULL, wrap: true, ref, tear });
    const bulk = (g, z, dz, m) => { const q = qAt(z); g.grid(lin(0, 2 * PI, N(48)), [0.02, 1], (u, r, out) => { hullPt(u, q, out, -0.008); const c = (hullQ(q)[2] + row[3]) / 2; out.x *= r; out.y = c + (out.y - c) * r; }, { mat: m || M.LINING, dir: new V3(0, 0, dz), ao: 0.4, wrap: true }); };
    // Nose: the cowling, which comes off as one shell with its intakes and exhausts.
    let g = new Geo(); const nose = piece('nose', 0, -0.03, -1.85, { floats: false });
    g.grid(th, lin(0, 4, N(26)).concat(lin(4, qAt(-1.15), N(16)).slice(1)), (u, q, out) => hullPt(u, q, out), opt(p => -1.15 - p.z));
    for (const s of [-1, 1]) {
      // Rolled lips round the cooling inlets, following the curved front.
      const zAt = (x, y) => { for (let q = 1; q < 6; q += 0.02) { const [z, w, t, b, n] = hullQ(q); if (Math.pow(Math.abs(x) / w, n) + Math.pow(Math.abs(y - (t + b) / 2) / ((t - b) / 2), n) < 1) return z; } return -2.4; };
      const ring = lin(0, 2 * PI, N(28)).map(a => { const x = s * (0.31 + 0.058 * Math.cos(a)), y = 0.088 * Math.sin(a); return new V3(x, y, zAt(x, y) + 0.003); }), c = new THREE.CatmullRomCurve3(ring.slice(0, -1), true), T = new V3(), A = new V3(), F = new V3(0, 0, -1), mid = new V3(s * 0.31, 0, -2.55);
      g.grid(lin(0, 2 * PI, N(12)), lin(0, 1, N(40)), (a, t, out) => { c.getPoint(t % 1, out); A.copy(out).sub(mid); A.z = 0; A.normalize(); out.addScaledVector(A, Math.cos(a) * 0.010).addScaledVector(F, Math.sin(a) * 0.010); }, { mat: M.PAINT, part: P.OTHER, wrap: true, ref: (p, q) => { q.copy(p).sub(mid); q.z = 0; q.normalize(); const x = mid.x + q.x * 0.058, y = q.y * 0.088; q.set(x, y, zAt(x, y)); } });
      // Exhaust stub: a bent pipe under each cheek, open at the end.
      const pipe = [[s * 0.30, -0.36, -1.62, 0.036], [s * 0.39, -0.445, -1.50, 0.036], [s * 0.435, -0.495, -1.36, 0.037], [s * 0.45, -0.51, -1.22, 0.039], [s * 0.455, -0.513, -1.17, 0.040]];
      const pc = new THREE.CatmullRomCurve3(pipe.map(q => new V3(q[0], q[1], q[2])));
      for (const [k, mat, fl] of [[1, M.EXHAUST, false], [0.82, M.VOID, true]]) g.grid(lin(0, 2 * PI, N(18)), k < 1 ? lin(0.55, 1, 4) : lin(0, 1, N(14)), (u, t, out) => { pc.getPoint(t, out); pc.getTangent(t, T).normalize(); A.set(0, 1, 0).cross(T).normalize(); _t.crossVectors(T, A); const r = 0.038 * k; const cx = Math.cos(u) * r, cy = Math.sin(u) * r; out.addScaledVector(A, cx).addScaledVector(_t, cy); }, { mat, wrap: true, flip: fl, ref: (p, q) => { let bd = 9; for (let i = 0; i <= 10; i++) { pc.getPoint(i / 10, mid2); const d = mid2.distanceToSquared(p); if (d < bd) { bd = d; q.copy(mid2); } } } });
      pc.getPoint(1, _r); const ex = _r.clone(); pc.getTangent(1, T); const Tz = T.clone().normalize();
      g.grid(lin(0, 2 * PI, N(18)), [0.031, 0.038], (u, r, out) => { A.set(0, 1, 0).cross(Tz).normalize(); _t.crossVectors(Tz, A); out.copy(ex).addScaledVector(A, Math.cos(u) * r).addScaledVector(_t, Math.sin(u) * r); }, { mat: M.EXHAUST, dir: Tz, wrap: true });
    }
    // Chin scoop that feeds the oil cooler.
    const scoop = (u, z, out, k) => { const t = sat((z + 2.38) / 0.95), w = lerp(0.135, 0.09, t) * k, hh = lerp(0.062, 0.03, t) * k, s = Math.sin(u), c = Math.cos(u), r = Math.pow(Math.pow(Math.abs(s), 3) + Math.pow(Math.abs(c), 3), -1 / 3), lip = 1 - 0.10 * Math.pow(1 - sat((z + 2.38) / 0.04), 2); return out.set(s * r * w * lip, lerp(-0.515, -0.50, smooth(0, 1, t)) - 0.012 * Math.sin(t * PI) + c * r * hh * lip, z); };
    g.grid(lin(0, 2 * PI, N(36)), [-2.38, -2.374, -2.365, -2.35, -2.33].concat(lin(-2.28, -1.43, N(12))), (u, z, out) => scoop(u, z, out, 1), { mat: M.PAINT, part: P.OTHER, wrap: true, ref: (p, q) => q.set(0, -0.51, p.z) });
    g.grid(lin(0, 2 * PI, N(36)), [-2.38, -2.36, -2.32, -2.2], (u, z, out) => scoop(u, z, out, 0.90), { mat: M.VOID, wrap: true, flip: true, ref: (p, q) => q.set(0, -0.51, p.z) });
    g.grid(lin(0, 2 * PI, N(36)), [0.90, 1], (u, k, out) => scoop(u, -2.38, out, k), { mat: M.PAINT, part: P.OTHER, wrap: true, dir: new V3(0, 0, -1) });
    g.grid([-1, 1], [-1, 1], (u, v, out) => out.set(u * 0.12, -0.515 + v * 0.055, -2.2), { mat: M.VOID, dir: new V3(0, 0, -1) });
    mesh(g, nose, 'cowl');

    // Middle: from the firewall to behind the canopy, with the cockpit inside. This is what stays after a crash.
    g = new Geo();
    g.grid(th, Q(-1.15, 2.2, N(52)), (u, q, out) => hullPt(u, q, out), opt(p => Math.min(p.z + 1.15, 2.2 - p.z)));
    bulk(g, -1.10, -1); bulk(g, 2.05, 1);
    engine(g); cockpit(g); mesh(g, body, 'hull');

    // Tail: rear fuselage, tailplane and fin, in one piece when it breaks away.
    g = new Geo(); const tail = piece('tail', 0, 0.35, 3.6);
    g.grid(th, Q(2.2, 4.0, N(20)).concat(lin(qAt(4.0), HULL.length - 1, N(10)).slice(1)), (u, q, out) => hullPt(u, q, out), opt(p => p.z - 2.2)); bulk(g, 2.42, -1);
    const so = { mat: M.PAINT, part: P.STAB };
    for (const s of [-1, 1]) {
      skin(g, stabPt, s, [0.02, 0.06, 0.09, 0.115, 0.14, 0.18, 0.24].concat(lin(0.32, 1.52, N(12))), () => STAB_H - 0.012, so, 36);
      skin(g, stabPt, s, lin(0, 1, N(10)).map(t => 1.53 + 0.17 * Math.sin(t * PI / 2)), null, so, 36); rib(g, stabPt, s, 1.53, -1, so, 0, 0.3);
    }
    const fo = { mat: M.PAINT, part: P.FIN, vertical: true };
    skin(g, finPt, 1, lin(0.30, 0.62, N(22)).concat(lin(0.66, 1.52, N(16))), y => finH(y) - 0.012, fo, 44);
    skin(g, finPt, 1, lin(0, 1, N(10)).map(t => 1.53 + 0.17 * Math.sin(t * PI / 2)), null, fo, 44); rib(g, finPt, 1, 1.53, -1, fo, 0, 0.3);
    g.tube([[0, 0.44, 1.98, 0.012], [0, 0.56, 2.05, 0.008], [0, 0.66, 2.12, 0.004]], 6, { mat: M.PAINT, part: P.OTHER, sx: 0.4 }); // aerial
    mesh(g, tail, 'tail');
    g = new Geo(); const e = []; for (const s of [-1, 1]) e.push(hinged(g, stabPt, s, 0.155, 1.522, () => STAB_H, so, 14));
    mesh(g, tail, 'elevator'); node.elevator.hinge = { a: new V3(0, e[0].a.y, STAB_H), axis: new V3(1, 0, 0) };
    g = new Geo(); const r = hinged(g, finPt, 1, 0.04, 1.522, finH, fo, 24); if (r.axis.y < 0) r.axis.negate(); g.ball(0, 0.42, 4.695, 0.014, 0.022, 0.03, { mat: M.TAIL, around: 12, up: 8 }); mesh(g, tail, 'rudder'); node.rudder.hinge = r;
  }
  const mid2 = new V3();

  // A flat-four behind the cowling: seen through the inlets, and in full once the nose has gone.
  function engine(g) {
    const o = { mat: M.ENGINE };
    g.box(0, -0.02, -1.85, 0.13, 0.15, 0.40, 0.04, o); g.box(0, 0.16, -1.75, 0.16, 0.05, 0.28, 0.02, { mat: M.STEEL, ao: 0.5 });
    for (const s of [-1, 1]) for (const z of [-2.08, -1.72]) { g.box(s * 0.24, 0.0, z, 0.12, 0.085, 0.10, 0.03, o); g.box(s * 0.375, 0.0, z, 0.022, 0.095, 0.11, 0.015, { mat: M.STEEL, ao: 0.5 }); g.tube([[s * 0.27, -0.08, z, 0.022], [s * 0.29, -0.24, z + 0.05, 0.022], [s * 0.25, -0.33, z + 0.28, 0.026]], 8, { mat: M.EXHAUST, around: 10, ao: 0.6 }); }
    for (const s of [-1, 1]) g.tube([[s * 0.12, 0.2, -1.15, 0.012], [s * 0.2, 0.12, -1.5, 0.012], [s * 0.1, -0.1, -2.1, 0.012]], 8, { mat: M.STEEL, around: 8, ao: 0.5 });
  }

  // ---- wings
  function buildWings() {
    const o = { mat: M.PAINT, part: P.WING };
    const zc = X => { const w = wingZ(X); return -0.75 + 0.056 * X + HC * (1.5 - 0.12 * X); };
    for (const s of [-1, 1]) {
      const n = s < 0 ? 'L' : 'R', cut = X => zc(X) - 0.010;
      const inn = piece('wing' + n + '1', s * 1.6, -0.22, 0.02), out = piece('wing' + n + '2', s * 3.8, -0.02, 0.0);
      let g = new Geo(), oi = Object.assign({ tear: p => Math.min(Math.abs(p.x) - 0.50, 2.64 - Math.abs(p.x)) }, o);
      skin(g, wingPt, s, [0.34, 0.42].concat(lin(0.47, 0.712, N(14))), null, oi, 60); skin(g, wingPt, s, lin(0.712, 2.608, N(20)), cut, oi, 60); skin(g, wingPt, s, [2.608, 2.64], null, oi, 60);
      const s1 = X => sAt(wingPt, X, cut(X)); rib(g, wingPt, s, 0.712, 1, o, 0, s1(0.712)); rib(g, wingPt, s, 2.608, -1, o, 0, s1(2.6)); rib(g, wingPt, s, 2.50, 1, { mat: M.LINING, ao: 0.4 }, s1(2.5)); rib(g, wingPt, s, 0.70, -1, { mat: M.LINING, ao: 0.4 }, s1(0.72));
      mesh(g, inn, 'wing' + n + '1');
      g = new Geo(); node['flap' + n] = null; let h = hinged(g, wingPt, s, FLAP[0], FLAP[1], zc, o, 18); mesh(g, inn, 'flap' + n); node['flap' + n].hinge = h;
      g = new Geo(); oi = Object.assign({ tear: p => Math.abs(p.x) - 2.64 }, o);
      skin(g, wingPt, s, [2.64, 2.672], null, oi, 60); skin(g, wingPt, s, lin(2.672, 4.53, N(20)), cut, oi, 60); skin(g, wingPt, s, lin(0, 1, N(18)).map(t => 4.53 + 0.47 * Math.sin(t * PI / 2)), null, oi, 60);
      rib(g, wingPt, s, 2.672, 1, o, 0, s1(2.68)); rib(g, wingPt, s, 4.53, -1, o, 0, s1(4.52)); rib(g, wingPt, s, 2.80, -1, { mat: M.LINING, ao: 0.4 }, s1(2.8));
      // Tip lights: a coloured lens in the leading edge corner and a white strobe behind it.
      const L = wingPt(4.80, 0.5, new V3()); g.ball(s * 4.81, L.y, L.z + 0.012, 0.055, 0.022, 0.030, { mat: s < 0 ? M.RED : M.GREEN, around: 16, up: 10 });
      const L2 = wingPt(4.985, 0.40, new V3()); g.ball(s * 4.99, L2.y, 0.09, 0.020, 0.020, 0.055, { mat: M.WHITE, around: 14, up: 8 }); lightAt['strobe' + n] = [s * 5.0, L2.y, 0.09]; lightAt['nav' + n] = [s * 4.83, L.y, L.z - 0.01];
      if (s < 0) { const y = wingPt(3.1, 0.7, new V3()).y; g.tube([[-3.1, y + 0.01, -0.25, 0.012], [-3.1, y - 0.07, -0.29, 0.011], [-3.1, y - 0.09, -0.42, 0.009], [-3.1, y - 0.09, -0.72, 0.007]], 10, { mat: M.STEEL, around: 10 }); } // pitot
      mesh(g, out, 'wing' + n + '2');
      g = new Geo(); h = hinged(g, wingPt, s, AIL[0], AIL[1], zc, o, 18); mesh(g, out, 'aileron' + n); node['aileron' + n].hinge = h;
    }
  }
  const lightAt = {};

  // ---- propeller and spinner
  const CHORD = r => (0.10 + 0.05 * smooth(0.12, 0.5, r)) * (1 - 0.42 * smooth(0.55, 1.05, r));
  function buildProp() {
    const inner = piece('prop', 0, 0, -2.75, { floats: false }), spin = joint(inner, 'spin');
    let g = new Geo(); const prof = lin(0, 1, N(18)).map(t => [0.215 * Math.pow(Math.sin(Math.acos(1 - t) * 0.985), 0.86), -2.90 + 0.30 * t]); prof[0][0] = 0.0005;
    g.lathe(new THREE.Matrix4(), prof, { mat: M.METAL, around: 48, mid: -2.6 }); g.lathe(new THREE.Matrix4(), [[0.214, -2.60], [0.214, -2.588], [0.02, -2.586]], { mat: M.METAL, around: 48, crease: true, mid: -2.65 });
    mesh(g, spin, 'spinner');
    g = new Geo();
    for (let k = 0; k < 3; k++) {
      const a = k * 2 * PI / 3, e = new V3(Math.sin(a), Math.cos(a), 0), tg = new V3(Math.cos(a), -Math.sin(a), 0), F = new V3(0, 0, -1);
      const pt = (s, r, out) => { const t = sat((r - 0.93) / 0.12), kk = Math.sqrt(Math.max(0, 1 - t * t)), b = Math.atan(0.42 / Math.max(r, 0.08)), c = Math.cos(PI * s), hub = 1 - smooth(0.12, 0.30, r);
        const ch = CHORD(r) * (0.25 + 0.75 * kk) * lerp(1, 0.55, hub), along = (0.35 - c * c) * ch, up = thick(c) * ch * lerp(0.10, 0.42, hub) * (0.05 + 0.95 * kk) + 0.03 * ch * (1 - sq2(2 * c * c - 1));
        return out.set(0, 0, -2.75).addScaledVector(e, r).addScaledVector(tg, along * Math.cos(b) - up * Math.sin(b)).addScaledVector(F, along * Math.sin(b) + up * Math.cos(b)); };
      g.grid(cosine(0, 1, N(26)), lin(0.10, 0.93, N(18)).concat(lin(0, 1, N(8)).slice(1).map(t => 0.93 + 0.12 * Math.sin(t * PI / 2))), pt, { mat: M.BLADE, ref: (p, q) => { const r = Math.hypot(p.x, p.y); q.set(0, 0, -2.75).addScaledVector(e, r); } });
    }
    mesh(g, spin, 'blades', { shadow: mats.shadow });
    // The blurred disc lives with the other see-through things.
    const d = new Geo(); d.grid(lin(0, 2 * PI, 48), [0.16, 0.3, 0.6, 0.9, 1.06], (u, r, out) => out.set(Math.cos(u) * r, Math.sin(u) * r, -2.75), { mat: 0, dir: new V3(0, 0, 1), wrap: true });
    mesh(d, fxRoot, 'disc', { mat: mats.disc, quiet: true });
  }
  const sq2 = x => x * x;

  // ---- landing gear: nose, left, right. Authored wheels down; the stowed turn folds each leg into its bay.
  const GEAR = [
    { n: 'N', p: new V3(0, -0.38, -1.47), w: new V3(0, -1.35, -1.55), to: new V3(0, 0.0, 1) },
    { n: 'L', p: new V3(-1.35, -0.28, 0.12), w: new V3(-1.35, -1.35, 0.45), to: new V3(1, -0.06, 0) },
    { n: 'R', p: new V3(1.35, -0.28, 0.12), w: new V3(1.35, -1.35, 0.45), to: new V3(-1, -0.06, 0) }];
  function buildGear() {
    GEAR.forEach((G, i) => {
      const d = G.d = G.w.clone().sub(G.p), len = d.length(); d.normalize(); G.stow = new THREE.Quaternion().setFromUnitVectors(d, G.to.clone().normalize());
      const inner = piece('gear' + G.n, (G.p.x + G.w.x) / 2, (G.p.y + G.w.y) / 2 - 0.2, (G.p.z + G.w.z) / 2, { floats: false }), leg = joint(inner, 'leg' + G.n), at = (t, r, dx) => [G.p.x + d.x * len * t + (dx || 0), G.p.y + d.y * len * t, G.p.z + d.z * len * t, r];
      let g = new Geo(); const s = Math.sign(G.w.x);
      g.tube([at(-0.02, 0.045), at(0.12, 0.042), at(0.5, 0.038), at(0.54, 0.042), at(0.56, 0.042)], 14, { mat: M.HUB, around: 18, cap: 0.3 });
      g.box(G.p.x, G.p.y, G.p.z, i ? 0.05 : 0.10, 0.035, i ? 0.10 : 0.035, 0.015, { mat: M.HUB });
      const a = at(0.42, 0.014), back = i ? [G.p.x - s * 0.24, G.p.y - 0.0, G.p.z + 0.02, 0.014] : [0, G.p.y + 0.0, G.p.z + 0.28, 0.014]; // side brace
      g.tube([a, back], 4, { mat: M.STEEL, around: 10 });
      g.tube([at(0.1, 0.006, 0.047), at(0.3, 0.006, 0.047), at(0.52, 0.006, 0.05)], 6, { mat: M.RUBBER, around: 6 }); // brake hose
      if (!i) { g.at(mat4(0, -0.83, -1.565), h => { h.lathe(new THREE.Matrix4(), [[0.001, -0.062], [0.030, -0.060], [0.05, -0.052], [0.058, -0.044]], { mat: M.LAMP, around: 20, mid: 0.05 }); h.lathe(new THREE.Matrix4(), [[0.058, -0.048], [0.064, -0.050], [0.064, -0.02], [0.035, 0.02], [0.001, 0.03]], { mat: M.DARK, around: 20, mid: -0.02 }); }); lightAt.lamp = [0, -0.83, -1.63]; }
      if (i) { // the leg carries its own door; drawn flush with the wing, then turned to where the leg starts
        const lay = new THREE.Matrix4().makeTranslation(G.p.x, G.p.y, G.p.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(G.stow)).multiply(new THREE.Matrix4().makeTranslation(-G.p.x, -G.p.y, -G.p.z)).invert();
        g.at(lay, h => door(h, (u, v, out, off) => { const X = lerp(0.486, 1.424, u), z = lerp(0.054, 0.186, v); let lo = 0.5, hi = 1; for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (wingPt(X, m, _b).z < z) lo = m; else hi = m; } wingPt(X, lo, out); out.x *= s; out.y -= off; }, N(16), 4, P.WING));
      }
      mesh(g, leg, 'legMesh' + G.n);
      const slide = joint(leg, 'slide' + G.n); g = new Geo();
      g.tube([at(0.46, 0.025), at(i ? 0.93 : 0.74, 0.025)], 4, { mat: M.STEEL, around: 14 });
      if (i) { g.tube([at(0.90, 0.034), at(0.985, 0.036), [G.w.x, G.w.y, G.w.z, 0.036]], 4, { mat: M.HUB, around: 14 }); g.tube([[G.w.x - s * 0.03, G.w.y, G.w.z, 0.022], [G.w.x + s * 0.13, G.w.y, G.w.z, 0.020]], 3, { mat: M.STEEL, around: 12 }); }
      else for (const k of [-1, 1]) g.tube([at(0.72, 0.022), at(0.74, 0.024, k * 0.05), at(0.80, 0.022, k * 0.082), [k * 0.082, G.w.y, G.w.z, 0.020]], 12, { mat: M.HUB, around: 10 });
      if (!i) g.tube([[-0.09, G.w.y, G.w.z, 0.012], [0.09, G.w.y, G.w.z, 0.012]], 2, { mat: M.STEEL, around: 10 });
      // Torque links behind the leg.
      const bk = at(0.60, 0), kx = G.w.x; g.tube([[kx, bk[1] + 0.06, bk[2] + 0.03, 0.009], [kx, bk[1] - 0.02, bk[2] + 0.11, 0.010], [kx, bk[1] - 0.13, bk[2] + 0.045, 0.009]], 10, { mat: M.HUB, around: 8, sx: 2.2 });
      // Wheel fairing over the tyre.
      const fx0 = G.w.x + (i ? s * 0.075 : 0), hw = i ? 0.085 : 0.066;
      g.grid(lin(0, 2 * PI, N(28)), lin(0, 1, N(18)), (u, t, out) => { const a = lerp(-0.12, 1.06, t) * PI, r = 0.232 + 0.05 * sq2(Math.max(0, -Math.cos(a))) , e = Math.pow(Math.sin(PI * clamp(t, 0, 1)), 0.45), c = Math.cos(u), q = Math.sin(u); const rr = r * (0.80 + 0.20 * e) + c * 0.012; out.set(fx0 + q * hw * (0.55 + 0.45 * e), G.w.y + 0.01 + Math.sin(a) * rr, G.w.z - Math.cos(a) * rr * (a > PI / 2 ? (i ? 1.06 : 1.18) : 1.0)); }, { mat: M.PAINT, part: P.OTHER, wrap: true, ref: G.w });
      mesh(g, slide, 'slideMesh' + G.n);
      const wheel = joint(slide, 'wheel' + G.n); g = new Geo(); const hw2 = i ? 0.055 : 0.045;
      g.at(new THREE.Matrix4().makeTranslation(fx0, G.w.y, G.w.z).multiply(new THREE.Matrix4().makeRotationY(PI / 2)), h => {
        h.grid(lin(0, 2 * PI, N(36)), lin(0, 2 * PI, N(16)), (u, v, out) => { const r = 0.145 + 0.055 * Math.sign(Math.cos(v)) * Math.pow(Math.abs(Math.cos(v)), 0.7), z = hw2 * Math.sign(Math.sin(v)) * Math.pow(Math.abs(Math.sin(v)), 0.7); out.set(Math.cos(u) * r, Math.sin(u) * r, z); }, { mat: M.RUBBER, wrap: true, ref: (p, q) => { const l = Math.hypot(p.x, p.y); q.set(p.x / l * 0.145, p.y / l * 0.145, 0); }, uv: (u, v, p, out) => { out[0] = u; out[1] = Math.cos(v) > 0 ? p.z / 0.05 : 0; } });
        for (const k of [-1, 1]) { h.lathe(new THREE.Matrix4(), [[0.108, k * 0.030], [0.102, k * 0.036], [0.085, k * 0.020], [0.045, k * 0.022], [0.032, k * 0.042], [0.001, k * 0.044]], { mat: M.HUB, around: 28, dir: new V3(0, 0, k), mid: 0 });
          for (let b = 0; b < 5; b++) { const an = b * 2 * PI / 5; h.ball(Math.cos(an) * 0.066, Math.sin(an) * 0.066, k * 0.022, 0.012, 0.012, 0.006, { mat: M.STEEL, around: 8, up: 6 }); } }
      });
      mesh(g, wheel, 'wheelMesh' + G.n);
    });
    // Bay doors that stay with the fuselage.
    for (const s of [-1, 1]) {
      let g = new Geo(); door(g, (u, v, out, off) => { const a = u * 2 * PI, r = 0.232 * (0.02 + 0.98 * v), x = 0.26 + Math.cos(a) * r, z = 0.12 + Math.sin(a) * r; out.set(s * x, hullY(x, z, false) - off, z); }, N(28), 5, P.HULL, true); mesh(g, body, 'bay' + (s < 0 ? 'L' : 'R'), { quiet: true });
      g = new Geo(); door(g, (u, v, out, off) => { const z = lerp(-1.615, -0.285, u), x = lerp(0.002, 0.123, v); out.set(s * x, hullY(x, z, false) - off, z); }, N(20), 4, P.HULL); mesh(g, body, 'nosedoor' + (s < 0 ? 'L' : 'R'), { quiet: true });
    }
  }
  // A thin sheet flush with the skin: painted outside, lined inside.
  function door(g, fn, nu, nv, part, wrap) {
    const down = new V3(0, -1, 0), upv = new V3(0, 1, 0);
    g.grid(lin(0, 1, nu), lin(0, 1, nv), (u, v, out) => fn(u, v, out, 0.002), { mat: M.PAINT, part: part === P.HULL ? P.OTHER : part, dir: down, uv: (u, v, p, out) => { out[0] = -0.6; out[1] = Math.abs(p.x); } });
    g.grid(lin(0, 1, nu), lin(0, 1, nv), (u, v, out) => fn(u, v, out, -0.010), { mat: M.LINING, dir: upv, ao: 0.7 });
  }

  // ================================================================ cockpit
  const arch = x => 0.575 - 1.1 * x * x;
  // Keep things under the skin where the skin is, and free inside the opening.
  const under = (x, z, y) => Math.min(y, hullY(x, z, true) - 0.010 + 0.2 * smooth(0, 0.12, openX(z) - Math.abs(x)));
  const GRIP = new V3(0, 0.24, 0.06), STICK = new V3(0, -0.15, 0.0), QUAD = -0.385; // stick top and pivot, x of the lever console
  const LEV = { thr: { p: new V3(QUAD, 0.10, 0.03), l: 0.15 }, gear: { p: new V3(QUAD, 0.10, -0.16), l: 0.12 }, flap: { p: new V3(QUAD, 0.10, 0.20), l: 0.11 } };
  function cockpit(g) {
    const aoY = p => 0.22 + 0.68 * smooth(-0.12, 0.5, p.y), th0 = z => { const x = Math.max(openX(z), 0.06), y = hullY(x, z, true), [, , t, b] = hullQ(qAt(z)); return Math.atan2(x, y - (t + b) / 2); };
    // Tub: the skin again, 25 mm inside, from the sill down to a flat floor.
    for (const s of [-1, 1]) g.grid(lin(0, 1, N(22)), lin(-0.98, 0.72, N(22)), (u, z, out) => { hullPt(lerp(th0(clamp(z, -0.5, 1.2)) - 0.03, PI, Math.pow(u, 0.9)), qAt(z), out, -0.025); out.y = Math.max(out.y, -0.17); if (out.y <= -0.1699) out.x = Math.max(0, out.x); out.x *= s; }, { mat: M.LINING, ref: (p, q) => q.set(p.x * 0.5, 0.1, p.z), flip: true, ao: aoY });
    g.grid(lin(-1, 1, 12), lin(0, 1, 6), (u, v, out) => { const y = lerp(-0.17, 0.44, v); out.set(u * (hullX(Math.max(y, -0.1), -0.98) - 0.02), y, -0.965); }, { mat: M.LINING, dir: new V3(0, 0, 1), ao: 0.2 });
    g.grid(lin(-1, 1, 12), lin(0, 1, 6), (u, v, out) => { const y = lerp(-0.17, 0.375, v); out.set(u * (hullX(y, 0.70) - 0.02), y, 0.70); }, { mat: M.LINING, dir: new V3(0, 0, -1), ao: 0.4 });
    g.grid(lin(-1, 1, 12), lin(0.69, 1.335, 14), (u, z, out) => { const w = openX(z) + 0.02; out.set(u * w, Math.min(0.372 + 0.10 * smooth(1.0, 1.33, z), hullY(w * Math.abs(u) , z, true) - 0.012), z); }, { mat: M.LEATHER, dir: new V3(0, 1, 0), ao: 0.8 });
    // Panel backing, a little behind the instruments and wider than them.
    g.grid(lin(-1, 1, N(28)), lin(0, 1, 6), (u, v, out) => { const x = u * 0.47; out.set(x, lerp(0.17, Math.max(0.18, Math.min(under(x, PAN.z, arch(x)), hullY(x, PAN.z, true) - 0.012 + 0.2 * smooth(0, 0.12, openX(PAN.z) - Math.abs(x)))), v), PAN.z - 0.006); }, { mat: M.DARK, dir: new V3(0, 0, 1), ao: 0.55 });
    g.tube([[-0.44, 0.17, PAN.z - 0.004, 0.012], [0, 0.17, PAN.z - 0.004, 0.012], [0.44, 0.17, PAN.z - 0.004, 0.012]], 6, { mat: M.DARK, around: 8, ao: 0.5, up: new V3(0, 1, 0) });
    // Glareshield: a padded hood that shades the dials.
    const hood = (x, t) => { const z = lerp(-0.345, -0.535, t); return [under(x, z, arch(x) + 0.022 - 0.085 * Math.pow(t, 1.5)), z]; }, hx = lin(-1, 1, N(30));
    g.grid(hx, lin(0, 1, N(12)), (u, t, out) => { const x = u * lerp(0.375, 0.30, t * t), h = hood(x, t); out.set(x, h[0], h[1]); }, { mat: M.DARK, dir: new V3(0, 1, 0), ao: 0.95 });
    g.grid(hx, lin(0, 1, N(8)), (u, t, out) => { const x = u * 0.375, h = hood(x, t * 0.6); out.set(x, h[0] - 0.012, h[1]); }, { mat: M.VOID, dir: new V3(0, -1, 0), ao: 0.3 });
    g.tube(lin(-1, 1, 14).map(u => { const h = hood(u * 0.375, 0); return [u * 0.375, h[0] - 0.006, h[1], 0.0095]; }), N(28), { mat: M.LEATHER, around: 10, ao: 0.9, up: new V3(0, 1, 0) });
    // Bezels and screws of each dial.
    for (const d of DIALS) { const x = (d.x / PAN.cw - 0.5) * PAN.w, y = PAN.top - d.y / PAN.ch * PAN.h, r = d.r / PAN.cw * PAN.w; g.at(mat4(x, y, PAN.z), h => h.lathe(new THREE.Matrix4(), [[r * 1.0, 0.001], [r * 1.0, 0.007], [r * 1.05, 0.009], [r * 1.10, 0.007], [r * 1.12, 0]], { mat: M.DARK, around: 40, ao: 0.75, mid: -0.03 })); }
    // Compass on the hood; its card is drawn on a spare corner of the canvas.
    const cy = hood(COMPASS.x, 0.3)[0]; COMPASS.y = cy + 0.034; g.box(COMPASS.x, COMPASS.y, COMPASS.z - 0.028, 0.040, 0.027, 0.026, 0.012, { mat: M.DARK }); g.box(COMPASS.x, cy + 0.003, COMPASS.z - 0.03, 0.022, 0.012, 0.022, 0.005, { mat: M.DARK });
    // Seat, headrest and the roll bar behind.
    g.box(0, -0.055, 0.37, 0.20, 0.055, 0.22, 0.04, { mat: M.LEATHER, ao: 0.5 });
    g.at(mat4(0, 0.28, 0.625, 0.10), h => { h.box(0, 0, 0, 0.20, 0.31, 0.045, 0.035, { mat: M.LEATHER, ao: 0.7 }); h.box(0, 0, 0.045, 0.215, 0.32, 0.018, 0.015, { mat: M.DARK, ao: 0.6 }); });
    g.box(0, 0.735, 0.675, 0.11, 0.075, 0.035, 0.03, { mat: M.LEATHER, ao: 0.9 });
    g.tube([[-0.29, 0.30, 0.74, 0.017], [-0.27, 0.62, 0.74, 0.017], [-0.17, 0.86, 0.74, 0.017], [0, 0.925, 0.74, 0.017], [0.17, 0.86, 0.74, 0.017], [0.27, 0.62, 0.74, 0.017], [0.29, 0.30, 0.74, 0.017]], N(36), { mat: M.PAINT, part: P.OTHER, around: 14 });
    for (const s of [-1, 1]) g.tube([[s * 0.07, 0.70, 0.70, 0.010], [s * 0.07, 0.62, 0.74, 0.010]], 3, { mat: M.STEEL, around: 8 });
    // Left console with the lever slots, right console with switches.
    for (const s of [-1, 1]) g.box(s * 0.425, 0.085, 0.02, 0.060, 0.028, 0.36, 0.012, { mat: M.DARK, ao: 0.6 });
    for (const k in LEV) g.box(QUAD, 0.115, LEV[k].p.z, 0.010, 0.004, 0.065, 0.003, { mat: M.VOID });
    for (let i = 0; i < 5; i++) { g.tube([[0.41, 0.112, -0.2 + i * 0.045, 0.006], [0.408, 0.14, -0.205 + i * 0.045, 0.004]], 2, { mat: M.STEEL, around: 8 }); }
    for (let i = 0; i < 3; i++) g.at(mat4(0.42, 0.118, 0.08 + i * 0.07, -PI / 2), h => h.lathe(new THREE.Matrix4(), [[0.019, 0], [0.018, 0.016], [0.001, 0.017]], { mat: M.DARK, around: 16, crease: true, mid: 0 }));
    g.box(0, -0.11, -0.51, 0.068, 0.095, 0.32, 0.03, { mat: M.DARK, ao: 0.4 }); // tunnel over the stowed nose wheel
    // Rudder pedal hangers and the stick's leather boot.
    g.tube([[-0.20, 0.10, -0.60, 0.010], [0.20, 0.10, -0.60, 0.010]], 2, { mat: M.STEEL, around: 8, ao: 0.4, up: new V3(0, 1, 0) });
    g.at(mat4(0, -0.17, 0.0, -PI / 2), h => h.lathe(new THREE.Matrix4(), [[0.085, 0], [0.075, 0.02], [0.078, 0.032], [0.056, 0.05], [0.058, 0.062], [0.032, 0.085], [0.016, 0.10]], { mat: M.LEATHER, around: 24, ao: 0.45, fine: 2, mid: 0 }));
  }
  function buildCockpitParts() {
    // Panel face: a grid cut to the arch, its texture coordinates laid straight onto the canvas.
    let g = new Geo(); const x0 = PAN.w / 2;
    g.grid(lin(-1, 1, 40), lin(0, 1, 6), (u, v, out) => { const x = u * x0, top = under(x, PAN.z, arch(x)); out.set(x, lerp(PAN.top - PAN.h, top, v), PAN.z); }, { dir: new V3(0, 0, 1), uv: (u, v, p, out) => { out[0] = p.x / PAN.w + 0.5; out[1] = 1 - (PAN.top - p.y) / PAN.h; } });
    g.grid([0, 1], [0, 1], (u, v, out) => out.set(COMPASS.x + (u - 0.5) * 0.064, COMPASS.y + (v - 0.5) * 0.034, COMPASS.z), { dir: new V3(0, 0, 1), uv: (u, v, p, out) => { out[0] = (COMPASS.cx + (u - 0.5) * COMPASS.cw) / PAN.cw; out[1] = 1 - (COMPASS.cy - (v - 0.5) * COMPASS.ch) / PAN.ch; } });
    mesh(g, body, 'panel', { mat: mats.panel, quiet: true });
    g = new Geo(); g.tube([[STICK.x, STICK.y, STICK.z, 0.011], [0, -0.02, 0.0, 0.011], [0, 0.10, 0.035, 0.011], [0, 0.17, 0.056, 0.012]], 12, { mat: M.STEEL, around: 12 });
    g.tube([[0, 0.165, 0.056, 0.017], [0, 0.20, 0.059, 0.0175], [0, 0.24, 0.060, 0.0165], [0, 0.285, 0.056, 0.019], [0, 0.315, 0.050, 0.017]], 14, { mat: M.DARK, around: 14, sx: 0.9 }); g.ball(-0.005, 0.324, 0.052, 0.006, 0.006, 0.006, { mat: M.KNOB, around: 8, up: 6 }); mesh(g, body, 'stick');
    const lever = (name, L, knob) => { const q = new Geo(); q.box(L.p.x, L.p.y + L.l * 0.45, L.p.z, 0.004, L.l * 0.5, 0.009, 0.003, { mat: M.STEEL }); knob(q, L.p.x, L.p.y + L.l, L.p.z); mesh(q, body, name, { quiet: true }); };
    lever('levThr', LEV.thr, (q, x, y, z) => q.tube([[x, y - 0.03, z, 0.015], [x, y + 0.03, z, 0.017]], 4, { mat: M.DARK, around: 14 }));
    lever('levGear', LEV.gear, (q, x, y, z) => q.at(mat4(x, y, z, 0, PI / 2), h => { h.lathe(new THREE.Matrix4(), [[0.001, -0.010], [0.022, -0.011], [0.027, -0.006], [0.027, 0.006], [0.022, 0.011], [0.001, 0.010]], { mat: M.KNOB, around: 22, mid: 0 }); }));
    lever('levFlap', LEV.flap, (q, x, y, z) => q.box(x, y, z, 0.013, 0.012, 0.030, 0.006, { mat: M.HUB }));
    for (const s of [-1, 1]) { const q = new Geo(); q.at(mat4(s * 0.125, -0.02, -0.565, -0.42), h => { h.box(0, 0, 0, 0.055, 0.045, 0.008, 0.006, { mat: M.HUB, ao: 0.4 }); h.tube([[0, 0.02, -0.01, 0.009], [0, 0.13, -0.035, 0.009]], 3, { mat: M.STEEL, around: 8, ao: 0.4 }); }); mesh(q, body, 'pedal' + (s < 0 ? 'L' : 'R'), { quiet: true }); }
    // Canopy frame and glass.
    const inner = piece('canopy', 0, 0.75, 0.40); g = new Geo();
    const strip = (f, rake, w) => { const pt = (th, k, off, out) => canopyPt(th, f + rake * Math.sin(th) + k / OPEN.l / Math.sin(f), out, off), ths = lin(0, PI, N(40)), C = (p, q) => q.set(0, 0.45, p.z);
      g.grid(ths, [-w, -w * 0.4, w * 0.4, w], (t, k, out) => pt(t, k, 0.007, out), { mat: M.PAINT, part: P.OTHER, ref: C }); g.grid(ths, [-w, w], (t, k, out) => pt(t, k, -0.016, out), { mat: M.DARK, ref: C, flip: true, ao: 0.8 });
      for (const k of [-w, w]) g.grid(ths, [-0.016, 0.007], (t, o2, out) => pt(t, k, o2, out), { mat: M.DARK, dir: new V3(0, 0, Math.sign(k)), ao: 0.85 }); };
    strip(Math.acos((OPEN.z + 0.10) / OPEN.l), 0.10, 0.016); strip(Math.acos((OPEN.z - 0.80) / OPEN.l), 0.03, 0.020);
    // The rail along the sill, one closed loop on the skin.
    const loop = []; for (let i = 0; i < 64; i++) { const f = i / 64 * 2 * PI, z = OPEN.z - OPEN.l * Math.cos(f), x = openX(z) * Math.sign(Math.sin(f) || 0); loop.push(new V3(x, hullY(x, z, true), z)); }
    const rail = new THREE.CatmullRomCurve3(loop, true, 'centripetal'), T = new V3(), A = new V3(), B = new V3(), cc = new V3();
    g.grid(lin(0, 2 * PI, N(14)), lin(0, 1, N(150)), (a, t, out) => { rail.getPoint(t % 1, out); rail.getTangent(t % 1, T).normalize(); A.set(0, 1, 0).cross(T).normalize(); B.crossVectors(T, A); out.addScaledVector(A, Math.cos(a) * 0.017).addScaledVector(B, Math.sin(a) * 0.013); }, { mat: M.PAINT, part: P.OTHER, wrap: true, ref: (p, q) => { let bd = 9; for (let i = 0; i < 64; i++) { const d = loop[i].distanceToSquared(p); if (d < bd) { bd = d; q.copy(loop[i]); } } } });
    g.box(-0.385, 0.42, 0.12, 0.010, 0.008, 0.05, 0.004, { mat: M.STEEL }); mesh(g, inner, 'frame');
    g = new Geo(); g.grid(lin(0, PI, N(44)), lin(0.02, PI - 0.02, N(56)), (t, f, out) => canopyPt(t, f, out, -0.004), { ref: new V3(0, 0.45, 0.4) }); mesh(g, fxRoot, 'glass', { mat: mats.glass, quiet: true });
  }

  // ================================================================ the pilot
  const pose = { sh: [new V3(-0.195, 0.505, 0.475), new V3(0.195, 0.505, 0.475)], hip: [new V3(-0.095, 0.045, 0.40), new V3(0.095, 0.045, 0.40)] };
  const NECK = new V3(0, 0.625, 0.47);
  function buildPilot() {
    // Trunk, pelvis to collar.
    const R = [[-0.10, 0.42, 0.11, 0.08], [-0.05, 0.42, 0.165, 0.125], [0.05, 0.425, 0.175, 0.135], [0.17, 0.44, 0.162, 0.122], [0.30, 0.452, 0.178, 0.128], [0.42, 0.468, 0.198, 0.122], [0.495, 0.478, 0.185, 0.105], [0.55, 0.482, 0.125, 0.085], [0.585, 0.482, 0.078, 0.070], [0.60, 0.48, 0.066, 0.062]];
    const at = (u, v, out, grow) => { const i = Math.min(R.length - 2, Math.floor(v)), t = v - i, A = R[Math.max(0, i - 1)], B = R[i], C = R[i + 1], D = R[Math.min(R.length - 1, i + 2)], k = j => cr(A[j], B[j], C[j], D[j], t), n = 2.4, s = Math.sin(u), c = Math.cos(u), g = grow || 0, r = Math.pow(Math.pow(Math.abs(s) / (k(2) + g), n) + Math.pow(Math.abs(c) / (k(3) + g), n), -1 / n); return out.set(s * r, k(0), k(1) + c * r); };
    let g = new Geo(); const ref = (p, q) => q.set(0, p.y, 0.45);
    g.grid(lin(0, 2 * PI, N(40)), lin(0, R.length - 1, N(36)), (u, v, out) => at(u, v, out), { mat: M.JACKET, wrap: true, ref, ao: 0.9 });
    g.at(mat4(0, 0.575, 0.478, -PI / 2 - 0.16), h => h.lathe(new THREE.Matrix4(), [[0.070, -0.01], [0.092, 0.0], [0.094, 0.025], [0.080, 0.040], [0.066, 0.032], [0.062, 0.0]], { mat: M.JACKET, around: 28, fine: 2, ref: (p, q) => { const l = Math.hypot(p.x, p.y) || 1; q.set(p.x / l * 0.078, p.y / l * 0.078, 0.015); } })); // collar
    for (const s of [-1, 1]) g.grid(lin(-1, 1, 3), lin(1.6, 7.3, N(26)), (k, v, out) => { const u = PI - s * lerp(0.62, 0.50, v / 8) + k * 0.12 * 0.9; at(u, v, out, 0.004); }, { mat: M.STRAP, ref, ao: 0.9 }); // shoulder straps
    g.grid(lin(PI * 0.42, PI * 1.58, N(26)), [2.05, 2.5], (u, v, out) => at(u, v, out, 0.006), { mat: M.STRAP, ref, ao: 0.8 }); g.box(0, 0.08, 0.286, 0.026, 0.022, 0.006, 0.004, { mat: M.STEEL });
    mesh(g, body, 'trunk');
    // Limbs: x along the limb, y and z across it. The shader bends them.
    g = new Geo(); const prof = (list, t) => { let i = 0; while (i < list.length - 2 && t > list[i + 1][0]) i++; const a = list[i], b = list[i + 1], f = smooth(0, 1, (t - a[0]) / (b[0] - a[0])); return lerp(a[1], b[1], f); };
    const ARM = [[-0.20, 0.005], [-0.17, 0.040], [-0.08, 0.062], [0.05, 0.071], [0.35, 0.061], [0.8, 0.052], [1.0, 0.054], [1.25, 0.053], [1.6, 0.044], [1.84, 0.038], [1.88, 0.043], [1.97, 0.042], [2.0, 0.034]], LEG = [[-0.12, 0.03], [-0.02, 0.085], [0.2, 0.090], [0.6, 0.078], [0.95, 0.066], [1.1, 0.066], [1.4, 0.064], [1.75, 0.051], [1.95, 0.052], [2.0, 0.040]];
    for (let L = 0; L < 4; L++) { const leg = L > 1, tab = leg ? LEG : ARM, len = leg ? 0.43 : 0.285; const rad = (a, t) => { const j = Math.exp(-sq2((t - 1) / 0.3)); return prof(tab, t) * (1 + (0.05 * j + 0.018) * Math.sin(t * 34 + Math.sin(a * 2) * 1.3 + L) + 0.03 * Math.sin(a * 3 + t * 6)); };
      const us = lin(0, 2 * PI, N(22)), ts = lin(tab[0][0], 2, N(64)), base = g.n; g.grid(us, ts, (a, t, out) => { const r = rad(a, t); out.set(t, Math.cos(a) * r, Math.sin(a) * r); }, { mat: leg ? M.CLOTH : M.JACKET, part: L, wrap: true, ref: (p, q) => q.set(p.x, 0, 0), ao: leg ? 0.55 : 0.9 });
      for (let i = base; i < g.n; i++) { g.nrm[i * 3] *= 1 / len * 0.6; const l = Math.hypot(g.nrm[i * 3], g.nrm[i * 3 + 1], g.nrm[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) g.nrm[i * 3 + k] /= l; } }
    mesh(g, body, 'limbs', { mat: mats.limb, shadow: mats.limbShadow });
    // Gloved hands closed round a grip. Local frame: origin in the fist, +Y along the grip, wrist behind (+Z).
    for (const s of [-1, 1]) { g = new Geo(); g.at(new THREE.Matrix4().makeScale(s, 1, 1), h => {
      const o = { mat: M.GLOVE, around: 10 };
      h.tube([[0.036, -0.012, 0.098, 0.030], [0.040, -0.008, 0.070, 0.031], [0.043, -0.004, 0.040, 0.036], [0.043, -0.002, 0.012, 0.036], [0.038, 0, -0.010, 0.026]], 12, { mat: M.GLOVE, around: 18, sx: 0.55, up: new V3(0, 1, 0) });
      h.tube([[0.036, -0.012, 0.112, 0.039], [0.036, -0.012, 0.080, 0.036]], 3, { mat: M.GLOVE, around: 18, up: new V3(0, 1, 0), cap: 0.2 });
      for (let f = 0; f < 4; f++) { const y = 0.031 - f * 0.0205, r = [0.0102, 0.0108, 0.0102, 0.0088][f], e = f === 3 ? 0.92 : 1; h.tube([[0.042, y, 0.012, r * 1.08], [0.036 * e, y, -0.018, r * 1.08], [0.016 * e, y - 0.001, -0.033, r], [-0.010 * e, y - 0.002, -0.031, r], [-0.027 * e, y - 0.003, -0.014, r * 0.96], [-0.026 * e, y - 0.003, 0.006, r * 0.88]], N(18), Object.assign({ up: new V3(0, 1, 0) }, o)); }
      h.tube([[0.040, 0.014, 0.052, 0.015], [0.024, 0.032, 0.036, 0.0135], [0.002, 0.040, 0.027, 0.012], [-0.020, 0.040, 0.016, 0.0105]], N(14), Object.assign({ up: new V3(0, 1, 0) }, o)); }); mesh(g, body, 'hand' + (s < 0 ? 'L' : 'R')); }
    // Boots, ankle at the origin, sole pressed on the pedal.
    for (const s of [-1, 1]) { g = new Geo(); g.at(mat4(0, 0, 0, 0.95), h => { h.tube([[0, -0.052, 0.055, 0.034], [0, -0.048, 0.0, 0.040], [0, -0.050, -0.08, 0.037], [0, -0.058, -0.15, 0.030], [0, -0.062, -0.185, 0.022]], 14, { mat: M.DARK, around: 16, sx: 1.15, up: new V3(0, 1, 0), ao: 0.5 }); h.box(0, -0.090, -0.06, 0.040, 0.010, 0.135, 0.008, { mat: M.RUBBER, ao: 0.4 }); }); g.tube([[0, 0.06, 0.02, 0.050], [0, 0.0, 0.0, 0.048], [0, -0.05, 0.0, 0.040]], 6, { mat: M.DARK, around: 16, ao: 0.5 }); mesh(g, body, 'boot' + (s < 0 ? 'L' : 'R'), { quiet: true }); }
    // Head: face, helmet cut round the face, dark visor, ear cups, microphone.
    g = new Geo(); const HC2 = new V3(0, 0.80, 0.45), sk = { mat: M.SKIN };
    g.tube([[0, 0.585, 0.482, 0.052], [0, 0.64, 0.470, 0.050], [0, 0.70, 0.455, 0.052]], 6, { mat: M.SKIN, around: 16 });
    g.ball(0, 0.765, 0.402, 0.070, 0.092, 0.092, { mat: M.SKIN, around: 28, up: 18 }); g.ball(0, 0.705, 0.362, 0.046, 0.034, 0.048, { mat: M.SKIN, around: 20, up: 12 });
    g.tube([[0, 0.790, 0.318, 0.008], [0, 0.765, 0.300, 0.011], [0, 0.752, 0.292, 0.014], [0, 0.745, 0.304, 0.012]], 8, { mat: M.SKIN, around: 12 }); g.tube([[-0.020, 0.724, 0.322, 0.004], [0, 0.726, 0.314, 0.006], [0.020, 0.724, 0.322, 0.004]], 6, { mat: M.SKIN, around: 8, ao: 0.6 });
    const low = a => { const f = Math.sin(a); return f < 0 ? lerp(-0.95, 0.42, smooth(0.35, 0.80, -f)) : -0.95; }, hel = (a, v, out, k) => { const e = lerp(low(a), PI / 2, v), c = Math.cos(e); return out.set(HC2.x + 0.128 * k * c * Math.cos(a), HC2.y + 0.132 * k * Math.sin(e), HC2.z + 0.152 * k * c * Math.sin(a)); };
    g.grid(lin(0, 2 * PI, N(56)), lin(0, 1, N(22)), (a, v, out) => hel(a, v, out, 1), { mat: M.HELMET, wrap: true, ref: HC2 });
    g.grid(lin(0, 2 * PI, N(56)), [0, 0.12, 0.3], (a, v, out) => hel(a, v, out, 0.93), { mat: M.DARK, wrap: true, ref: HC2, flip: true });
    const rim = lin(0, 1, 40).slice(0, -1).map(t => hel(t * 2 * PI, 0, new V3(), 0.968)), rc = new THREE.CatmullRomCurve3(rim, true); g.grid(lin(0, 2 * PI, N(10)), lin(0, 1, N(72)), (a, t, out) => { rc.getPoint(t % 1, out); rc.getTangent(t % 1, T3).normalize(); A3.copy(out).sub(HC2).normalize(); B3.crossVectors(T3, A3).normalize(); out.addScaledVector(A3, Math.cos(a) * 0.007).addScaledVector(B3, Math.sin(a) * 0.007); }, { mat: M.DARK, wrap: true, ref: (p, q) => { let bd = 9; for (const r of rim) { const d = r.distanceToSquared(p); if (d < bd) { bd = d; q.copy(r); } } } });
    g.grid(lin(-PI / 2 - 1.12, -PI / 2 + 1.12, N(28)), lin(-0.20, 0.46, N(10)), (a, e, out) => { const k = 1.0 + 0.02 * Math.cos((a + PI / 2) * 1.2), c = Math.cos(e), d = 1 - 0.10 * sq2(sat((0.0 - e) / 0.2)) * sq2(sat(1 - Math.abs(a + PI / 2) / 0.4)); out.set(0.133 * k * c * Math.cos(a) * d, HC2.y + 0.135 * Math.sin(e), HC2.z + 0.158 * k * c * Math.sin(a) * d); }, { mat: M.VISOR, ref: HC2 });
    for (const s of [-1, 1]) { g.at(mat4(s * 0.118, 0.768, 0.455, 0, s * PI / 2), h => h.lathe(new THREE.Matrix4(), [[0.046, -0.012], [0.046, 0.010], [0.036, 0.022], [0.001, 0.024]], { mat: M.DARK, around: 24, fine: 2, mid: 0 })); }
    g.tube([[-0.125, 0.745, 0.44, 0.004], [-0.11, 0.708, 0.36, 0.004], [-0.055, 0.700, 0.298, 0.004], [-0.022, 0.708, 0.290, 0.005]], 12, { mat: M.DARK, around: 8 }); g.ball(-0.016, 0.710, 0.290, 0.013, 0.009, 0.010, { mat: M.RUBBER, around: 10, up: 8 });
    mesh(g, body, 'head');
  }
  const T3 = new V3(), A3 = new V3(), B3 = new V3();

  // Two-bone inverse kinematics: shoulder S, target H, bone lengths, and the way the elbow should point.
  const _d = new V3(), _pole = new V3();
  function solve(k, S, H, l1, l2, px, py, pz) {
    const L = U.uLimb.value, E = L[k * 4 + 1], Nn = L[k * 4 + 3]; _d.subVectors(H, S); const len = Math.max(_d.length(), 1e-4), l = clamp(len, Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.998); _d.multiplyScalar(1 / len);
    _pole.set(px, py, pz).addScaledVector(_d, -(px * _d.x + py * _d.y + pz * _d.z)); if (_pole.lengthSq() < 1e-6) _pole.set(0, -1, 0); _pole.normalize();
    const a = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    E.copy(S).addScaledVector(_d, a).addScaledVector(_pole, h); L[k * 4].copy(S); L[k * 4 + 2].copy(H); Nn.crossVectors(_d, _pole).normalize();
  }

  // ================================================================ instruments
  const DIALS = [ // centre and radius on the canvas
    { id: 'asi', x: 428, y: 236, r: 158 }, { id: 'ai', x: 768, y: 196, r: 168 }, { id: 'alt', x: 1108, y: 236, r: 158 },
    { id: 'turn', x: 428, y: 586, r: 158 }, { id: 'hdg', x: 768, y: 566, r: 164 }, { id: 'vsi', x: 1108, y: 586, r: 158 },
    { id: 'g', x: 146, y: 378, r: 98 }, { id: 'rpm', x: 1390, y: 378, r: 98 }];
  const COMPASS = { x: 0.17, y: 0.6, z: -0.375, cx: 104, cy: 56, cw: 200, ch: 106 }; // where it stands, and its patch of the canvas
  let cv, cx, face, tex, card, attitude, drawAge = 9; const SC = IC.CHEAP ? 0.5 : 1, FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif', WH = '#f1ecdc', DIM = '#8d8a80';
  const rad = d => (d - 90) * DEG; // degrees clockwise from the top
  const asiDeg = kt => 30 + clamp(kt, 0, 260) / 260 * 310, vsiDeg = f => 270 + clamp(Math.sign(f) * Math.pow(Math.min(1, Math.abs(f) / 6000), 0.62) * 165, -168, 168), gDeg = g => 270 + clamp(g - 1, -4.5, 8) * 25, rpmDeg = r => 225 + clamp(r, 0, 3000) / 3000 * 270;
  function text(c, s, x, y, size, col, bold) { c.font = (bold === false ? '500 ' : '700 ') + size + 'px ' + FONT; c.fillStyle = col || WH; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y + size * 0.04); }
  function tick(c, d, a, r0, r1, w, col) { const s = Math.cos(rad(a)), t = Math.sin(rad(a)); c.strokeStyle = col || WH; c.lineWidth = w; c.beginPath(); c.moveTo(d.x + s * r0, d.y + t * r0); c.lineTo(d.x + s * r1, d.y + t * r1); c.stroke(); }
  function arc(c, d, a0, a1, r, w, col) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(d.x, d.y, r, rad(a0), rad(a1)); c.stroke(); }
  function label(c, d, s, a, r, size) { text(c, s, d.x + Math.cos(rad(a)) * r, d.y + Math.sin(rad(a)) * r, size); }
  const dial = id => DIALS.find(d => d.id === id), D = {}; DIALS.forEach(d => D[d.id] = d);
  function makeFaces() {
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w * SC); c.height = Math.round(h * SC); const k = c.getContext('2d'); k.scale(SC, SC); return [c, k]; };
    [cv, cx] = mk(PAN.cw, PAN.ch); let c; [face, c] = mk(PAN.cw, PAN.ch);
    // The board: dark crinkle paint, screws, labels.
    c.fillStyle = '#26272a'; c.fillRect(0, 0, PAN.cw, PAN.ch); const rnd = IC.rand(77); for (let i = 0; i < 9000 * SC; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.10)'; c.fillRect(rnd() * PAN.cw, rnd() * PAN.ch, 3, 3); }
    for (const [x, y] of [[262, 440], [262, 740], [1274, 440], [1274, 740], [598, 400], [938, 400], [30, 330], [1506, 330], [30, 740], [1506, 740]]) { c.fillStyle = '#77736a'; c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); c.strokeStyle = '#1a1a1b'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 6, y - 4); c.lineTo(x + 6, y + 4); c.stroke(); }
    for (const d of DIALS) { const g = c.createRadialGradient(d.x, d.y - d.r * 0.3, d.r * 0.2, d.x, d.y, d.r); g.addColorStop(0, '#121315'); g.addColorStop(1, '#08080a'); c.fillStyle = g; c.beginPath(); c.arc(d.x, d.y, d.r, 0, 7); c.fill(); }
    // Airspeed, knots.
    let d = D.asi; const t = IC.tune; arc(c, d, asiDeg(t.plane_asi_stall), asiDeg(t.plane_asi_flap), d.r - 24, 7, '#e9e6da'); arc(c, d, asiDeg(t.plane_asi_clean), asiDeg(t.plane_asi_cruise), d.r - 13, 12, '#2f9b4b'); arc(c, d, asiDeg(t.plane_asi_cruise), asiDeg(t.plane_asi_max), d.r - 13, 12, '#e0b41e'); tick(c, d, asiDeg(t.plane_asi_max), d.r - 32, d.r - 4, 7, '#d8301e');
    for (let k = 0; k <= 260; k += 10) tick(c, d, asiDeg(k), d.r - (k % 20 ? 30 : 40), d.r - 5, k % 20 ? 3 : 5); for (let k = 40; k <= 260; k += 20) label(c, d, String(k), asiDeg(k), d.r - 60, k % 40 ? 22 : 29);
    text(c, 'AIRSPEED', d.x, d.y - 46, 17, DIM); text(c, 'KNOTS', d.x, d.y + 46, 20);
    // Altimeter, feet.
    d = D.alt; for (let k = 0; k < 50; k++) tick(c, d, k * 7.2, d.r - (k % 5 ? 22 : 34), d.r - 5, k % 5 ? 3 : 6); for (let k = 0; k < 10; k++) label(c, d, String(k), k * 36, d.r - 56, 38); text(c, '100 FT', d.x, d.y - 48, 17, DIM); text(c, 'ALT', d.x, d.y + 84, 18, DIM); c.fillStyle = '#000'; c.fillRect(d.x - 58, d.y + 32, 116, 38); c.strokeStyle = '#55534c'; c.lineWidth = 2; c.strokeRect(d.x - 58, d.y + 32, 116, 38);
    // Turn and slip.
    d = D.turn; for (const a of [90, 110, 250, 270]) tick(c, d, a, d.r - 34, d.r - 8, 8); text(c, 'L', d.x - d.r + 34, d.y + 62, 26); text(c, 'R', d.x + d.r - 34, d.y + 62, 26); text(c, 'TURN', d.x, d.y - 108, 19, DIM); text(c, '2 MIN', d.x, d.y + 122, 18, DIM); c.strokeStyle = '#d9d2b8'; c.lineWidth = 30; c.lineCap = 'round'; c.beginPath(); c.arc(d.x, d.y - 190, 262, rad(180 - 17), rad(180 + 17)); c.stroke(); c.lineCap = 'butt'; for (const s of [-1, 1]) { c.fillStyle = '#111'; c.fillRect(d.x + s * 19 - 2, d.y + 55, 4, 32); }
    // Climb, thousands of feet a minute.
    d = D.vsi; for (const f of [0, 500, 1000, 2000, 3000, 4000, 6000]) for (const s of f ? [-1, 1] : [1]) { tick(c, d, vsiDeg(f * s), d.r - 34, d.r - 6, 6); if (f !== 500 && f !== 3000) label(c, d, String(f / 1000), vsiDeg(f * s), d.r - 54, 32); } for (const f of [250, 750, 1500, 2500, 3500, 5000]) for (const s of [-1, 1]) tick(c, d, vsiDeg(f * s), d.r - 20, d.r - 6, 3); text(c, 'CLIMB', d.x + 18, d.y - 44, 19, DIM); text(c, '1000 FT/MIN', d.x + 20, d.y + 44, 17, DIM);
    // g and rpm.
    d = D.g; arc(c, d, gDeg(-2), gDeg(6), d.r - 9, 7, '#2f9b4b'); tick(c, d, gDeg(8), d.r - 26, d.r - 4, 6, '#d8301e'); tick(c, d, gDeg(-3), d.r - 26, d.r - 4, 6, '#d8301e'); for (let k = -3; k <= 8; k++) { tick(c, d, gDeg(k), d.r - 22, d.r - 5, 4); if (k % 2 === 0) label(c, d, String(k), gDeg(k), d.r - 38, 25); } text(c, 'G', d.x + 4, d.y + 42, 24);
    d = D.rpm; arc(c, d, rpmDeg(1800), rpmDeg(2600), d.r - 9, 7, '#2f9b4b'); tick(c, d, rpmDeg(2700), d.r - 28, d.r - 3, 6, '#d8301e'); for (let k = 0; k <= 30; k += 5) { tick(c, d, rpmDeg(k * 100), d.r - 22, d.r - 5, 4); if (k % 10 === 0) label(c, d, String(k / 10), rpmDeg(k * 100), d.r - 40, 29); } text(c, 'RPM', d.x, d.y + 38, 19); text(c, 'x1000', d.x, d.y + 60, 16, DIM);
    // Left: throttle and flap gauges. Right: wheels and stall lamps.
    for (const [x, n] of [[92, 'POWER'], [200, 'FLAP']]) { c.fillStyle = '#070708'; c.fillRect(x - 24, 510, 48, 186); c.strokeStyle = '#5b5850'; c.lineWidth = 3; c.strokeRect(x - 24, 510, 48, 186); for (let i = 0; i <= 4; i++) { c.fillStyle = WH; c.fillRect(x + 28, 519 + i * 42 - 2, i % 2 ? 9 : 15, 4); } text(c, n, x + 2, 720, 21); }
    text(c, 'WHEELS', 1390, 512, 21); text(c, 'STALL', 1390, 640, 21);
    // Heading card and attitude ball, drawn once and turned later.
    let k; const R = D.hdg.r - 6;[card, k] = mk(R * 2, R * 2); const cd = { x: R, y: R }; k.fillStyle = '#0b0b0d'; k.beginPath(); k.arc(R, R, R, 0, 7); k.fill(); for (let a = 0; a < 360; a += 5) tick(k, cd, a, R - (a % 10 ? 14 : 24), R - 2, a % 10 ? 3 : 4); for (let a = 0; a < 360; a += 30) { k.save(); k.translate(R, R); k.rotate(a * DEG); text(k, a % 90 ? String(a / 10) : 'NESW'[a / 90], 0, -R + 44, a % 90 ? 28 : 38, a === 0 ? '#ff9a3c' : WH); k.restore(); }
    const AR = 300;[attitude, k] = mk(400, AR * 2 + 400); let g = k.createLinearGradient(0, 0, 0, 500); g.addColorStop(0, '#1d4f8c'); g.addColorStop(1, '#5e9bd0'); k.fillStyle = g; k.fillRect(0, 0, 400, 500); g = k.createLinearGradient(0, 500, 0, 1000); g.addColorStop(0, '#8a5a2c'); g.addColorStop(1, '#4a2c14'); k.fillStyle = g; k.fillRect(0, 500, 400, 500); k.fillStyle = '#fff'; k.fillRect(0, 497, 400, 6);
    for (let a = -90; a <= 90; a += 5) if (a) { const y = 500 - a * 5, w = a % 10 ? 26 : 58; k.fillStyle = '#fff'; k.fillRect(200 - w, y - 1.5, w * 2, 3); if (a % 10 === 0) { text(k, String(Math.abs(a)), 200 - w - 22, y, 20, '#fff'); text(k, String(Math.abs(a)), 200 + w + 22, y, 20, '#fff'); } }
    tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; U.uPanel.value = tex;
  }
  function needle(d, a, len, w, col, tail) { const c = cx; c.save(); c.translate(d.x, d.y); c.rotate(a * DEG); c.shadowColor = 'rgba(0,0,0,0.8)'; c.shadowBlur = 5 * SC; c.shadowOffsetY = 4 * SC; c.fillStyle = col || '#fff7e6'; c.beginPath(); c.moveTo(-w, 0); c.lineTo(-w * 0.8, -len + w * 2.5); c.lineTo(0, -len); c.lineTo(w * 0.8, -len + w * 2.5); c.lineTo(w, 0); c.lineTo(w * 0.7, tail || 20); c.lineTo(-w * 0.7, tail || 20); c.closePath(); c.fill(); c.restore(); }
  const hub = (d, r) => { cx.fillStyle = '#2b2b2e'; cx.beginPath(); cx.arc(d.x, d.y, r, 0, 7); cx.fill(); cx.fillStyle = '#4b4a48'; cx.beginPath(); cx.arc(d.x, d.y, r * 0.5, 0, 7); cx.fill(); };
  // What the dials show. Taken from the flight state, never made up: attitude and turn rate come from the aircraft itself.
  const look = { kt: 0, ft: 0, fpm: 0, hdg: 0, rpm: 0, g: 1, pitch: 0, bank: 0, turn: 0, ball: 0, thr: 0, flap: 0, gear: 1, stall: 0, t: 0 };
  function drawPanel() {
    const c = cx, s = look; c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(face, 0, 0); c.scale(SC, SC); let d;
    // Attitude.
    d = D.ai; c.save(); c.beginPath(); c.arc(d.x, d.y, d.r - 4, 0, 7); c.clip(); c.translate(d.x, d.y); c.rotate(-s.bank); c.save(); c.beginPath(); c.rect(-200, -200, 400, 400); c.clip(); c.drawImage(attitude, -200, -500 + clamp(s.pitch / DEG, -85, 85) * 5, 400, 1000); c.restore();
    c.fillStyle = '#fff'; for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) { c.save(); c.rotate(a * DEG); c.fillRect(-2.5, -d.r + 5, 5, a % 30 ? 15 : 25); c.restore(); } c.restore();
    c.fillStyle = '#ff9a3c'; c.beginPath(); c.moveTo(d.x, d.y - d.r + 32); c.lineTo(d.x - 13, d.y - d.r + 56); c.lineTo(d.x + 13, d.y - d.r + 56); c.fill();
    c.strokeStyle = '#1a1206'; c.lineWidth = 13; for (let k = 0; k < 2; k++) { c.beginPath(); c.moveTo(d.x - 96, d.y); c.lineTo(d.x - 34, d.y); c.lineTo(d.x - 20, d.y + 18); c.moveTo(d.x + 96, d.y); c.lineTo(d.x + 34, d.y); c.lineTo(d.x + 20, d.y + 18); c.stroke(); c.strokeStyle = '#ff9a3c'; c.lineWidth = 8; } c.fillStyle = '#ff9a3c'; c.beginPath(); c.arc(d.x, d.y, 7, 0, 7); c.fill();
    // Airspeed, altitude, climb.
    needle(D.asi, asiDeg(s.kt), D.asi.r - 28, 8); hub(D.asi, 18);
    d = D.alt; const ft = Math.max(0, s.ft); text(c, String(Math.round(ft / 10) * 10).padStart(5, '0'), d.x, d.y + 51, 31); needle(d, ft / 10000 * 360, d.r - 78, 12, '#fff7e6', 24); needle(d, (ft % 1000) / 1000 * 360, d.r - 26, 7); hub(d, 17);
    needle(D.vsi, vsiDeg(s.fpm), D.vsi.r - 30, 8); hub(D.vsi, 18);
    // Turn: a small aircraft that banks with the rate; the mark is a full circle in two minutes.
    d = D.turn; c.save(); c.translate(d.x, d.y - 8); c.rotate(clamp(s.turn / (3 * DEG), -2.2, 2.2) * 20 * DEG); c.fillStyle = '#fff7e6'; c.beginPath(); c.moveTo(-112, -4); c.lineTo(-20, -9); c.lineTo(20, -9); c.lineTo(112, -4); c.lineTo(112, 4); c.lineTo(20, 9); c.lineTo(-20, 9); c.lineTo(-112, 4); c.fill(); c.beginPath(); c.arc(0, 0, 18, 0, 7); c.fill(); c.fillRect(-5, -46, 10, 40); c.fillRect(-30, -32, 60, 7); c.restore();
    const ba = clamp(s.ball, -1, 1) * 13 * DEG; c.fillStyle = '#121212'; c.beginPath(); c.arc(d.x + Math.sin(ba) * 262, d.y - 190 + Math.cos(ba) * 262, 14, 0, 7); c.fill();
    // Heading: the card turns under a fixed aircraft.
    d = D.hdg; const R = d.r - 6; c.save(); c.translate(d.x, d.y); c.rotate(-s.hdg * DEG); c.drawImage(card, -R, -R, R * 2, R * 2); c.restore(); c.strokeStyle = '#ff9a3c'; c.lineWidth = 7; c.lineJoin = 'round'; c.beginPath(); c.moveTo(d.x, d.y - 62); c.lineTo(d.x, d.y + 52); c.moveTo(d.x - 50, d.y + 2); c.lineTo(d.x, d.y - 16); c.lineTo(d.x + 50, d.y + 2); c.moveTo(d.x - 20, d.y + 54); c.lineTo(d.x, d.y + 44); c.lineTo(d.x + 20, d.y + 54); c.stroke(); c.fillStyle = '#ff9a3c'; c.beginPath(); c.moveTo(d.x, d.y - d.r + 36); c.lineTo(d.x - 11, d.y - d.r + 6); c.lineTo(d.x + 11, d.y - d.r + 6); c.fill();
    needle(D.g, gDeg(s.g), D.g.r - 20, 6); hub(D.g, 12); needle(D.rpm, rpmDeg(s.rpm), D.rpm.r - 20, 6); hub(D.rpm, 12);
    c.fillStyle = '#e8e2cf'; const ty = lerp(687, 519, sat(s.thr)); c.fillRect(74, ty, 36, 694 - ty); c.fillStyle = '#ff9a3c'; c.fillRect(70, ty - 4, 44, 8); const fy = lerp(519, 687, sat(s.flap)); c.fillStyle = '#e8e2cf'; c.fillRect(182, 512, 36, fy - 512); c.fillStyle = '#ff9a3c'; c.fillRect(178, fy - 4, 44, 8);
    // Lamps: three greens when down and locked, amber while moving, dark when up. Stall lamp flashes.
    const lamp = (x, y, r, on, col) => { c.fillStyle = '#0a0a0b'; c.beginPath(); c.arc(x, y, r + 5, 0, 7); c.fill(); const g = c.createRadialGradient(x, y - r * 0.3, 1, x, y, r); if (on) { g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, col); g.addColorStop(1, col); } else { g.addColorStop(0, '#3a3a38'); g.addColorStop(1, '#1c1c1b'); } c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
    const gl = s.gear > 0.99 ? '#2dff6a' : '#ffb02e', on = s.gear > 0.99 || s.gear > 0.01; lamp(1390, 548, 17, on, gl); lamp(1336, 590, 17, on, gl); lamp(1444, 590, 17, on, gl);
    const st = s.stall > IC.tune.plane_stall_light && (IC.settings.reducedMotion || s.t * 5 % 1 < 0.6); c.fillStyle = '#0a0a0b'; c.fillRect(1306, 660, 168, 60); c.fillStyle = st ? '#ff3420' : '#3b1512'; c.fillRect(1312, 666, 156, 48); text(c, 'STALL', 1390, 690, 30, st ? '#fff' : '#7a4a42');
    // Compass card in its corner patch.
    c.save(); c.beginPath(); c.rect(COMPASS.cx - 100, COMPASS.cy - 53, 200, 106); c.clip(); c.fillStyle = '#0d0e10'; c.fillRect(0, 0, 210, 120); for (let a = Math.ceil((s.hdg - 45) / 10) * 10; a <= s.hdg + 45; a += 10) { const x = COMPASS.cx + Math.sin((a - s.hdg) * DEG * 1.6) * 100, n = ((a % 360) + 360) % 360; c.fillStyle = WH; c.fillRect(x - 2, COMPASS.cy + 18, 4, n % 30 ? 16 : 26); if (n % 30 === 0) text(c, n % 90 ? String(n / 10) : 'NESW'[n / 90], x, COMPASS.cy - 8, 40); } c.fillStyle = '#ff9a3c'; c.fillRect(COMPASS.cx - 2.5, 0, 5, 112); c.restore();
    tex.needsUpdate = true;
  }

  // ================================================================ lights' glow
  function buildGlow() {
    const pos = [], uv = [], tag = [], nrm = [], idx = [], add = (p, kind, size, n) => { const b = pos.length / 3; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(p[0], p[1], p[2]); uv.push(u, v); tag.push(kind, size, 1, 9); nrm.push(n[0], n[1], n[2]); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    add(lightAt.navL, 0, 0.22, [-0.6, 0, -0.6]); add(lightAt.navR, 1, 0.22, [0.6, 0, -0.6]); add(lightAt.strobeL, 2, 0.30, [-1, 0, 0]); add(lightAt.strobeR, 2, 0.30, [1, 0, 0]); add(lightAt.lamp, 3, 0.36, [0, 0, -1]); add([0, 0.42, 4.73], 4, 0.18, [0, 0, 1]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aTag', new THREE.Float32BufferAttribute(tag, 4)); g.setIndex(idx); g.computeBoundingBox();
    mesh(g, fxRoot, 'glow', { mat: mats.glow, quiet: true });
  }

  // ================================================================ start, animate
  function init(sc, fxs) {
    if (built) return; built = true; scene = sc; fx = fxs; IC.Plane.triangles = 0;
    group = IC.Plane.group = new THREE.Object3D(); group.name = 'aircraft'; body = new THREE.Object3D(); group.add(body); scene.add(group); fxRoot = new THREE.Object3D(); fxRoot.name = 'aircraft-glass'; fxRoot.matrixAutoUpdate = false; fx.add(fxRoot);
    const see = (name, vs, fs) => { const m = IC.mat({ name, vs, fs, uniforms: U, side: THREE.DoubleSide, transparent: true, depthTest: false, blending: THREE.CustomBlending }); // light adds, alpha covers; the alpha mask underneath is left alone
      m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; return m; };
    mats = { skin: IC.mat({ name: 'aircraft', vs: VS, fs: FS, uniforms: U, side: THREE.DoubleSide }), limb: IC.mat({ name: 'pilot-limbs', vs: VS, fs: FS, uniforms: U, side: THREE.DoubleSide, defines: { LIMB: 1 } }),
      panel: IC.mat({ name: 'instruments', vs: VS, fs: FS_PANEL, uniforms: U, side: THREE.DoubleSide }), glass: see('canopy', VS, FS_GLASS), disc: see('prop-disc', VS, FS_DISC), glow: see('lights', VS_GLOW, FS_GLOW) };
    mats.shadow = IC.shadowMat(mats.skin, FS_SHADOW); mats.limbShadow = IC.shadowMat(mats.limb, FS_SHADOW);
    makeFaces(); buildHull(); buildWings(); buildProp(); buildGear(); buildCockpitParts(); buildPilot(); buildGlow();
    node.glow.renderOrder = 3; node.disc.renderOrder = 2; node.glass.renderOrder = 1; pieces.forEach(measure); drawPanel();
    IC.onSettings(s => { if (tex) { tex.anisotropy = Math.min(16, Math.max(1, s.anisotropy)); tex.needsUpdate = true; } });
  }
  // Corners that touch the ground when the piece tumbles, from its own size.
  function measure(p) {
    const box = new THREE.Box3(), b = new THREE.Box3(); p.outer.traverse(o => { if (o.isMesh) { b.copy(o.geometry.boundingBox); box.union(b); } });
    const s = box.getSize(new V3()), c = box.getCenter(new V3()).sub(p.c), h = s.multiplyScalar(0.5); p.k2 = Math.max(0.03, (h.x * h.x + h.y * h.y + h.z * h.z) / 3.2); p.r = Math.max(0.12, Math.min(h.x, h.y, h.z)); p.half = h.length();
    for (let i = 0; i < 8; i++) p.pts.push(new V3(c.x + (i & 1 ? 1 : -1) * h.x * 0.92, c.y + (i & 2 ? 1 : -1) * h.y * 0.85, c.z + (i & 4 ? 1 : -1) * h.z * 0.92)); p.home = new V3().copy(p.c); p.q = new THREE.Quaternion(); p.p = new V3();
  }

  const st = { t: 0, prop: 0, ghost: 0, flex: 0, flexV: 0, hand: 0, task: '', taskT: 9, gearL: 1, flapL: 0, lastGear: 1, lastFlap: 0, headP: 0, headR: 0, headY: 0, lean: 0, pitch: 0, roll: 0, yaw: 0, thr: 0, vib: 0, broken: false };
  const _v = new V3(), _w = new V3(), _hR = new THREE.Matrix4(), _hL = new THREE.Matrix4(), _e = new THREE.Euler(), hl = new V3(), tgt = new V3(), XA = new V3(1, 0, 0), ZA = new V3(0, 0, 1), YA = new V3(0, 1, 0), HB = new V3(), qs = new THREE.Quaternion(), fwd = new V3(), upW = new V3(), rtW = new V3(), WR = new V3(0.036, -0.012, 0.104), WL = new V3(-0.036, -0.012, 0.104);
  const num = (v, d) => (typeof v === 'number' && v === v ? v : d);
  // Where a lever's grip is for a swing angle about its pivot (swing + leans it forward).
  const gripAt = (L, a, out) => out.set(L.p.x, L.p.y + Math.cos(a) * L.l, L.p.z - Math.sin(a) * L.l);

  /** Pose the aircraft, pilot and instruments for this drawn frame. pos and quat are already blended between steps. */
  function update(dt, fl, cmd, pos, quat, view) {
    if (!built) return; dt = clamp(num(dt, 0.016), 0, 0.1); const T = IC.tune, S = fl.surf, A = fl.air, set = IC.settings, cock = view === 'cockpit', calm = set.reducedMotion; cmd = cmd || S; st.t += dt;
    const rpm = num(A.rpm, 0), spinning = st.broken ? 0 : rpm; group.position.copy(pos); group.quaternion.copy(quat);
    // A little shake from the engine and the air. Everything, cockpit included, moves together.
    const amp = (calm ? 0.2 : 1) * T.plane_vibration * (0.25 * sat(spinning / 2500) + 1.6 * num(A.buffet, 0)); st.vib += dt * (18 + spinning * 0.012); body.position.set(Math.sin(st.vib * 1.31) * amp * 0.6, Math.sin(st.vib * 1.97 + 1) * amp, 0);
    fwd.set(0, 0, -1).applyQuaternion(quat); upW.set(0, 1, 0).applyQuaternion(quat); rtW.set(1, 0, 0).applyQuaternion(quat); U.uFwd.value.copy(fwd);

    // Wing bend: a sprung mass that g pulls on, so gusts and landings ring through it.
    const g = clamp(num(A.g, 1), -4, 10), want = st.broken ? 0 : T.plane_flex * (g - (fl.onGround ? 1.6 : 0)), n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n; for (let i = 0; i < n; i++) { st.flexV += ((want - st.flex) * 420 - st.flexV * 9) * h; st.flex = clamp(st.flex + st.flexV * h, -0.15, 0.32); } U.uFlex.value = st.broken ? 0 : st.flex;

    // Control surfaces. Trailing edge up is a negative turn about +X.
    const swing = (name, ang) => { const m = node[name]; _q.setFromAxisAngle(m.hinge.axis, ang); turn(m, m.hinge.a, _q); };
    swing('elevator', -S.elevator * 24 * DEG); swing('aileronR', -S.aileron * 21 * DEG); swing('aileronL', S.aileron * 21 * DEG); swing('rudder', S.rudder * 25 * DEG); swing('flapL', S.flaps * 36 * DEG); swing('flapR', S.flaps * 36 * DEG);

    // Propeller: solid blades while it turns slowly, a soft disc once the eye cannot follow.
    st.prop = (st.prop - spinning * 2 * PI / 60 * dt) % (2 * PI); st.ghost = (st.ghost + dt * (calm ? 0 : 1.7 + Math.sin(rpm * 0.011) * 2.2)) % (2 * PI * 100); _q.setFromAxisAngle(ZA, st.prop); node.spin.matrix.makeRotationFromQuaternion(_q); node.spin.matrixWorldNeedsUpdate = true;
    const blur = smooth(180, 480, spinning); U.uBlade.value = 1 - blur; node.blades.visible = blur < 0.995; U.uDisc.value.set(blur * T.plane_disc, st.ghost, 0); node.disc.visible = blur > 0.01 && !st.broken;

    // Landing gear.
    const gr = num(S.gear, 1), doors = smooth(0.01, 0.28, gr) * (1 - smooth(0.80, 0.985, gr)); U.uWell.value.set(gr > 0.002 || st.broken ? 1 : 0, doors > 0.003 ? 1 : 0, gr > 0.002 || st.broken ? 1 : 0);
    const out = smooth(0.14, 0.94, gr), wh = fl.wheels || [];
    for (let i = 0; i < 3; i++) { const G = GEAR[i], w = wh[i], comp = w ? clamp(num(w.comp, 0), 0, 1) : 0; _q.copy(G.stow).slerp(IDQ, out); turn(node['leg' + G.n], G.p, _q); const up = -comp * 0.25 / Math.max(0.3, -G.d.y);
      if (i === 0) _q2.setFromAxisAngle(YA, S.rudder * 0.42 * out); else _q2.copy(IDQ); turn(node['slide' + G.n], G.w, _q2, G.d.x * up, G.d.y * up, G.d.z * up);
      _q2.setFromAxisAngle(XA, -(w ? num(w.spin, 0) % (2 * PI) : 0)); HB.copy(G.w); if (i) HB.x += Math.sign(G.w.x) * 0.075; turn(node['wheel' + G.n], HB, _q2); }
    const nd = smooth(0.0, 0.25, gr) * 100 * DEG; for (const s of [-1, 1]) { const k = s < 0 ? 'L' : 'R'; HB.set(s * 0.03, -0.558, 0.12); _q.setFromAxisAngle(ZA, -s * doors * 95 * DEG); turn(node['bay' + k], HB, _q); HB.set(s * 0.124, hullNose, -0.95); _q.setFromAxisAngle(ZA, s * nd); turn(node['nosedoor' + k], HB, _q); }

    // Lights.
    const p = (st.t + 0.4) % 1.1, flash = calm ? 0.05 : (p > 0.85 && p < 0.89 || p > 1.0 && p < 1.04 ? 1 : 0), alive = st.broken ? 0 : 1; U.uGlow.value.set(T.plane_nav_light * alive, T.plane_strobe * flash * alive, T.plane_lamp * smooth(0.7, 1, gr) * alive, T.plane_nav_light * 0.5 * alive);
    U.uCock.value = cock ? 1 : 0; U.uGlass.value = cock ? T.plane_glass_inside : T.plane_glass; U.uCoat.value = T.plane_coat; U.uBack.value = T.plane_panel_glow; U.uDmg.value = st.broken ? 1 : 0;

    poseHands(dt, fl, cmd, cock, g);
    // See-through parts copy where their solid parents are.
    group.updateMatrixWorld(true); fxRoot.matrix.copy(body.matrixWorld); fxRoot.matrixWorldNeedsUpdate = true;
    const can = pieces.find(isCanopy); if (st.broken) { can.outer.updateMatrixWorld(true); node.glass.matrix.copy(_m.copy(body.matrixWorld).invert()).multiply(can.inner.matrixWorld); } else node.glass.matrix.identity(); node.glass.matrixWorldNeedsUpdate = true; node.glow.visible = !st.broken;

    // Instruments. Redrawn only as often as the eye needs.
    drawAge += dt; if (drawAge >= 1 / (cock ? T.plane_panel_rate : 4)) { drawAge = 0; read(fl); drawPanel(); }
  }
  const isCanopy = p => p.name === 'canopy'; let hullNose = -0.545;
  function read(fl) {
    const A = fl.air, s = look; s.t = st.t; s.kt = num(A.ias, 0) * 1.943844; s.ft = num(fl.pos.y, 0) * 3.28084; s.fpm = num(A.vs, 0) * 196.8504; s.rpm = num(A.rpm, 0); s.g = num(A.g, 1); s.thr = fl.surf.throttle; s.flap = fl.surf.flaps; s.gear = fl.surf.gear; s.stall = num(A.stall, 0);
    s.pitch = Math.asin(clamp(fwd.y, -1, 1)); s.bank = Math.atan2(-rtW.y, upW.y); if (Math.hypot(fwd.x, fwd.z) > 0.02) s.hdg = (Math.atan2(fwd.x, -fwd.z) / DEG + 360) % 360; // right wing low is a positive bank
    const om = fl.om; s.turn = -(om.x * 0 + _v.set(om.x, om.y, om.z).applyQuaternion(group.quaternion).y); // to the right is positive, about the world's up
    // Ball: which way things slide in the seat. Side force on the aircraft comes from sideslip.
    _w.copy(fl.vel); if (fl.wind && !fl.onGround) _w.sub(fl.wind); const sp = _w.length(); s.ball = sp > 8 ? clamp(_w.dot(rtW) / sp / (9 * DEG), -1, 1) : 0;
  }

  function poseHands(dt, fl, cmd, cock, g) {
    const S = fl.surf, T = IC.tune, calm = IC.settings.reducedMotion; st.pitch = damp(st.pitch, S.elevator, 18, dt); st.roll = damp(st.roll, S.aileron, 18, dt); st.yaw = damp(st.yaw, S.rudder, 14, dt); st.thr = damp(st.thr, S.throttle, 14, dt);
    const breath = Math.sin(st.t * 1.6) * 0.0035;
    // Stick: back for nose up (+Z), right for roll right (+X).
    qs.setFromEuler(_e.set(st.pitch * 13 * DEG, 0, -st.roll * 14 * DEG)); turn(node.stick, STICK, qs);
    _v.copy(GRIP).sub(STICK).applyQuaternion(qs).add(STICK); _hR.compose(_v, _q.copy(qs).multiply(_q2.setFromEuler(_e.set(-0.10, -0.05, 0))), ONE); node.handR.matrix.copy(_hR); node.handR.matrixWorldNeedsUpdate = true;
    // Left hand: rests on the throttle, goes to the wheel or flap lever when that changes, then returns.
    const wantG = num(cmd.gear, S.gear) > 0.5 ? 1 : 0, wantF = num(cmd.flaps, S.flaps); if (wantG !== st.lastGear) { st.task = 'gear'; st.taskT = 0; st.lastGear = wantG; } else if (Math.abs(wantF - st.lastFlap) > 0.02) { if (st.task !== 'flap' || st.taskT > 0.9) st.taskT = st.task === 'flap' && st.taskT < 1.3 ? 0.5 : 0; st.task = 'flap'; st.lastFlap = wantF; } st.taskT += dt;
    const held = st.taskT > 0.34; if (held || st.task !== 'gear') st.gearL = damp(st.gearL, wantG, 9, dt); if (held || st.task !== 'flap') st.flapL = damp(st.flapL, wantF, 9, dt); st.hand = damp(st.hand, st.taskT < 0.95 && st.task ? 1 : 0, 9, dt);
    const aT = lerp(-0.42, 0.42, st.thr), aG = lerp(0.40, -0.40, st.gearL), aF = lerp(0.42, -0.42, st.flapL); // the wheel lever goes down (back) for wheels down
    for (const [nm, L, a] of [['levThr', LEV.thr, aT], ['levGear', LEV.gear, aG], ['levFlap', LEV.flap, aF]]) turn(node[nm], L.p, _q.setFromAxisAngle(XA, -a));
    gripAt(LEV.thr, aT, hl); const other = st.task === 'flap' ? LEV.flap : LEV.gear, ao = st.task === 'flap' ? aF : aG; gripAt(other, ao, tgt); const k = smooth(0, 1, st.hand); hl.lerp(tgt, k); hl.y += Math.sin(k * PI) * 0.045; hl.x += Math.sin(k * PI) * 0.02;
    _hL.compose(hl, _q.setFromEuler(_e.set(-lerp(aT, ao, k) * 0.7 - 0.12, 0.10, 0)), ONE); node.handL.matrix.copy(_hL); node.handL.matrixWorldNeedsUpdate = true;
    // Trunk breathes and leans; shoulders carry the arms.
    const bank = Math.atan2(-rtW.y, upW.y), lx = clamp(-Math.sin(bank) * 0.012, -0.02, 0.02) * (calm ? 0 : 1), sink = clamp((g - 1) * 0.004, -0.01, 0.018); st.lean = damp(st.lean, lx, 3, dt); _q.setFromAxisAngle(ZA, -st.lean * 1.6); HB.set(0, 0, 0.42); turn(node.trunk, HB, _q, 0, breath - sink, 0);
    const arm = (i, H, W) => { _w.copy(W).applyMatrix4(H); _v.copy(pose.sh[i]); _v.x += st.lean; _v.y += breath - sink; const d = _v.distanceTo(_w), reach = 0.555; if (d > reach) _v.lerp(_w, (d - reach) / d); solve(i, _v, _w, 0.292, 0.272, i ? 0.55 : -0.42, -1, 0.35); }; arm(0, _hL, WL); arm(1, _hR, WR);
    // Feet on the pedals: right rudder pushes the right foot forward.
    for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, push = -(i ? 1 : -1) * st.yaw * 0.05, nm = i ? 'R' : 'L'; node['pedal' + nm].matrix.makeTranslation(0, 0, push); node['pedal' + nm].matrixWorldNeedsUpdate = true; _v.set(s * 0.125, -0.075, -0.415 + push); node['boot' + nm].matrix.makeTranslation(_v.x, _v.y, _v.z); node['boot' + nm].matrixWorldNeedsUpdate = true; _v.y += 0.045; _v.z += 0.012; solve(2 + i, pose.hip[i], _v, 0.425, 0.425, s * 0.22, 1, 0); }
    // Head: stays level against the bank a little, looks into the turn, nods with g.
    const amt = calm ? 0.3 : 1; st.headR = damp(st.headR, clamp(bank, -1.2, 1.2) * 0.22 * amt, 5, dt); st.headY = damp(st.headY, -clamp(Math.sin(bank) * 0.42 + st.yaw * 0.12, -0.6, 0.6) * amt, 4, dt); st.headP = damp(st.headP, (clamp((1 - g) * 0.035, -0.22, 0.12) + st.pitch * 0.05) * amt, 6, dt);
    turn(node.head, NECK, _q.setFromEuler(_e.set(st.headP, st.headY, st.headR, 'YXZ')), st.lean * 1.6, breath * 1.3 - sink, 0); _e.order = 'XYZ'; node.head.visible = !cock;
  }

  // ================================================================ breaking up
  const G9 = 9.81, _c = new V3(), _f = new V3(), _nn = new V3(), _rv = new V3(), _j = new V3(), _tmp = new V3();
  // The parts share most of the wreck's own forward slide (it brakes hard on land and sea), so they come
  // to rest around it, where the crash camera looks. p.v is only their motion apart from that slide.
  let wreck = null;
  /** Tear the aircraft apart where it is: the loose parts slide on with it, turning and spreading. */
  function breakUp(fl) {
    if (!built || st.broken) return; st.broken = true; wreck = fl; const rnd = IC.rand(9173), T = IC.tune; U.uDmg.value = 1; group.position.copy(fl.pos); group.quaternion.copy(fl.quat);
    for (const p of pieces) { p.off = true; p.rest = 0; p.p.copy(p.c).applyQuaternion(fl.quat).add(fl.pos); p.q.copy(fl.quat); _w.copy(fl.om).applyQuaternion(fl.quat); _v.subVectors(p.p, fl.pos); p.v.crossVectors(_w, _v).multiplyScalar(0.6); p.share = 0.88 + 0.2 * rnd();
      _v.normalize(); p.v.addScaledVector(_v, T.plane_spread * (0.6 + rnd())); p.v.x += (rnd() - 0.5) * T.plane_spread; p.v.z += (rnd() - 0.5) * T.plane_spread; p.v.y = Math.min(4, Math.abs(p.v.y)) * 0.25 + T.plane_spread * (0.3 + 0.55 * rnd()); p.w.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(11 / Math.sqrt(1 + p.k2)).add(_w);
      scene.add(p.outer); p.outer.position.copy(p.p); p.outer.quaternion.copy(p.q); }
  }
  /** Move the loose parts one fixed step: fall, bounce on the ground, float or sink in the sea. */
  function step(dt) {
    if (!st.broken) return; const W = IC.World, T = IC.tune, has = W && W.height;
    for (const p of pieces) { if (p.rest > 1.2 && Math.abs(wreck.vel.x) + Math.abs(wreck.vel.z) < 0.05) continue;
      p.v.y -= G9 * dt; p.v.multiplyScalar(1 - 0.12 * dt); p.w.multiplyScalar(1 - 0.25 * dt);
      const gh = has ? W.height(p.p.x, p.p.z) : 0;
      if (has && gh < 0 && p.p.y < p.r) { const wave = 0.12 * Math.sin(p.p.x * 0.21 + st.t * 1.3), s = sat((wave - p.p.y + p.r) / (2 * p.r)); p.v.y += G9 * (p.floats ? 2.7 : 0.55) * s * dt; if (p.floats) { _tmp.set(0, 1, 0).applyQuaternion(p.q); _f.set(0, _tmp.y < 0 ? -1 : 1, 0); p.w.addScaledVector(_j.crossVectors(_tmp, _f), 7 * s * dt); } // floats come to lie flat
        const k = Math.exp(-3.2 * s * dt); p.v.x *= k; p.v.z *= k; p.v.y *= Math.exp(-(p.floats ? 9 : 4) * s * dt); p.w.multiplyScalar(Math.exp(-2.4 * s * dt)); }
      p.p.addScaledVector(p.v, dt); p.p.x += wreck.vel.x * p.share * dt; p.p.z += wreck.vel.z * p.share * dt; const wl = p.w.length(); if (wl > 1e-5) { _q.setFromAxisAngle(_tmp.copy(p.w).multiplyScalar(1 / wl), Math.min(wl, 25) * dt); p.q.premultiply(_q).normalize(); }
      let hit = false;
      if (p.p.y < gh + p.half + 1.5) for (let it = 0; it < 3; it++) { // push out the deepest corner, with a bounce and rubbing
        let deep = 0; for (const c of p.pts) { _c.copy(c).applyQuaternion(p.q); const y = has ? W.height(p.p.x + _c.x, p.p.z + _c.z) : 0, d = y - (p.p.y + _c.y); if (d > deep) { deep = d; _f.copy(_c); } } if (deep <= 0) break; hit = true;
        if (has && W.normal) W.normal(p.p.x + _f.x, p.p.z + _f.z, _nn); else _nn.set(0, 1, 0); if (!(_nn.lengthSq() > 0.5)) _nn.set(0, 1, 0);
        p.p.y += deep * 0.7; _rv.crossVectors(p.w, _f).add(p.v); const vn = _rv.dot(_nn); if (vn > 0) continue;
        const im = r => { _tmp.crossVectors(_f, r); return 1 / (1 + _tmp.lengthSq() / p.k2); }, jn = -(1 + (vn < -1 ? T.plane_bounce : 0)) * vn * im(_nn); _j.copy(_nn).multiplyScalar(jn); _rv.addScaledVector(_nn, -vn); const vt = _rv.length();
        if (vt > 1e-4) { _rv.multiplyScalar(1 / vt); const jt = Math.min(0.55 * jn, vt * im(_rv)); _j.addScaledVector(_rv, -jt); } p.v.add(_j); _tmp.crossVectors(_f, _j); p.w.addScaledVector(_tmp, 1 / p.k2); }
      if (hit) { p.w.multiplyScalar(1 - 1.6 * dt); if (p.v.lengthSq() < 0.09 && p.w.lengthSq() < 0.09) p.rest += dt; else p.rest = 0; }
      p.outer.position.copy(p.p); p.outer.quaternion.copy(p.q);
    }
  }
  /** Put every part back exactly where it was built. */
  function mend() { if (!built || !st.broken) return; st.broken = false; U.uDmg.value = 0; st.flex = st.flexV = 0; for (const p of pieces) { p.off = false; p.v.set(0, 0, 0); p.w.set(0, 0, 0); p.rest = 0; body.add(p.outer); p.outer.position.copy(p.c); p.outer.quaternion.identity(); } }

  IC.Plane = { init, update, step, mend, break: breakUp, group: null, triangles: 0, pieces, node, EYE, get broken() { return st.broken; } };
})();
