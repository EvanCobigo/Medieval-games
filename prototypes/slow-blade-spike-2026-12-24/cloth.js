// PROTOTYPE - NOT FOR PRODUCTION
// The loose cloth of both fighters: skirt panels and sash ends. Every piece is an even net of points, nu wide
// and nv long, hung from its top two rows. SB.Cloth.create(name, view, { quality }) -> { meshes, step(pose, dt),
// write(alpha), reset(pose), setQuality(q) }.
//
// A step moves every point, pulls the threads back to length from the belt down, keeps the points out of the
// legs, and at last holds each point within reach of its own place on the belt, so the cloth can never stretch
// away however fast the fighter turns.
'use strict';
window.SB = window.SB || {};
(() => {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  // stretch and shear: share of the error repaired each round. bend: how stiffly a fold opens. drag: how fast the air stops it (1/s)
  const FABRIC = { linen: { shear: 0.35, bend: 0.10, drag: 3.4, thick: 0.007 }, wool: { shear: 0.5, bend: 0.22, drag: 3.4, thick: 0.009 }, sash: { shear: 0.6, bend: 0.16, drag: 2.8, thick: 0.010 } };
  // legs and hips as tapered capsules between two bones, radii with the trousers on, for a body 1.78 m tall
  const LIMBS = [['thighR', 'shinR', 0.090, 0.072], ['thighL', 'shinL', 0.090, 0.072], ['shinR', 'footR', 0.076, 0.055], ['shinL', 'footL', 0.076, 0.055], ['thighR', 'thighL', 0.098, 0.098], ['armR', 'foreR', 0.058, 0.055], ['armL', 'foreL', 0.058, 0.055], ['foreR', 'handR', 0.055, 0.045], ['foreL', 'handL', 0.055, 0.045]];

  class Piece {
    constructor(name, view, meta, g, rig) {
      const [nu, nv] = meta.grid, n = this.n = nu * nv, P = g.attributes.position; Object.assign(this, { nu, nv, rig, fab: FABRIC[meta.cloth.type] || FABRIC.linen });
      this.rest = new Float32Array(n * 3); for (let i = 0; i < n; i++) { this.rest[i * 3] = P.getX(i); this.rest[i * 3 + 1] = P.getY(i); this.rest[i * 3 + 2] = P.getZ(i); }
      this.si = g.attributes.skinIndex; this.sw = g.attributes.skinWeight; this.T = new Float64Array(n * 3); this.x = new Float64Array(n * 3); this.p = new Float64Array(n * 3); this.o = new Float64Array(n * 3); this.sent = new Float32Array(n * 3);
      const L = (a, b) => Math.hypot(this.rest[a * 3] - this.rest[b * 3], this.rest[a * 3 + 1] - this.rest[b * 3 + 1], this.rest[a * 3 + 2] - this.rest[b * 3 + 2]), at = (i, j) => j * nu + i;
      const warp = [], weft = [], diag = [], bend = [];
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        if (j) warp.push([at(i, j - 1), at(i, j)]); if (i) weft.push([at(i - 1, j), at(i, j)]); if (i && j) diag.push([at(i - 1, j - 1), at(i, j)], [at(i, j - 1), at(i - 1, j)]);
        if (j > 1) bend.push([at(i, j - 2), at(i, j)]); if (i > 1) bend.push([at(i - 2, j), at(i, j)]);
      }
      const pack = l => ({ I: Int32Array.from(l.flat().map(k => k * 3)), R: Float64Array.from(l.map(([a, b]) => L(a, b))) }); this.warp = pack(warp); this.weft = pack(weft); this.diag = pack(diag); this.bend = pack(bend);
      this.reach = new Float64Array(n); for (let j = 1; j < nv; j++) for (let i = 0; i < nu; i++) this.reach[at(i, j)] = this.reach[at(i, j - 1)] + L(at(i, j - 1), at(i, j));
      const geo = this.geo = new THREE.BufferGeometry(); const dyn = k => { const a = new THREE.BufferAttribute(new Float32Array(n * 3), 3); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); return a.array; };
      this.pos = dyn('position'); this.nor = dyn('normal'); this.prev = dyn('prevPosition'); geo.setAttribute('uv', g.attributes.uv); geo.setIndex(g.index); if (g.attributes.color) geo.setAttribute('color', g.attributes.color);
      // which way the drawn side looks: compare the net's own normal with the art's
      this.sign = 1; this.normals(this.rest); const N = g.attributes.normal; let d = 0; for (let i = 0; i < n; i++) d += this.nor[i * 3] * N.getX(i) + this.nor[i * 3 + 1] * N.getY(i) + this.nor[i * 3 + 2] * N.getZ(i); if (d < 0) this.sign = -1;
      const m = this.mesh = new THREE.Mesh(geo, view.clothMaterial(name)); m.name = name; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.userData.blur = true; m.matrixAutoUpdate = false; view.group.add(m);
    }
    /** Where the skeleton alone would put each point. */
    skin(pose) {
      const { n, T, rest, si, sw, rig } = this, R = rig.rest;
      for (let i = 0; i < n; i++) {
        let X = 0, Y = 0, Z = 0;
        for (let k = 0; k < 4; k++) {
          const w = sw.getComponent(i, k); if (!w) continue; const b = si.getComponent(i, k), qx = pose.q[b * 4], qy = pose.q[b * 4 + 1], qz = pose.q[b * 4 + 2], qw = pose.q[b * 4 + 3], r = R[b], vx = rest[i * 3] - r.x, vy = rest[i * 3 + 1] - r.y, vz = rest[i * 3 + 2] - r.z;
          const tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx);
          X += w * (vx + qw * tx + qy * tz - qz * ty + pose.p[b * 3]); Y += w * (vy + qw * ty + qz * tx - qx * tz + pose.p[b * 3 + 1]); Z += w * (vz + qw * tz + qx * ty - qy * tx + pose.p[b * 3 + 2]);
        }
        T[i * 3] = X; T[i * 3 + 1] = Y; T[i * 3 + 2] = Z;
      }
    }
    /** Near the belt the cloth may lie as deep in a body shape as it was cut; farther down the shape counts in full. */
    fit(caps) {
      const { n, rest, rig, reach, fab } = this, m = caps.length; this.pad = new Float64Array(n * m);
      for (let i = 0; i < n; i++) caps.forEach((q, e) => { const a = rig.rest[q.a / 3], b = rig.rest[q.b / 3], d = b.clone().sub(a), w = new THREE.Vector3(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]).sub(a), t = clamp(w.dot(d) / d.lengthSq(), 0, 1), dist = w.addScaledVector(d, -t).length(); this.pad[i * m + e] = Math.max(0, q.r0 + (q.r1 - q.r0) * t + fab.thick - dist + 0.002) * clamp(1 - (reach[i] - 0.06) / 0.16, 0, 1); });
    }
    reset(pose) { this.skin(pose); this.x.set(this.T); this.p.set(this.T); this.o.set(this.T); this.fresh = true; }
    pull(set, share, top) {
      const { x } = this, { I, R } = set, pin = this.nu * 6;
      for (let e = 0, k = 0; e < R.length; e++, k += 2) {
        const a = I[k], b = I[k + 1], pa = a < pin, pb = b < pin; if (pa && pb) continue; const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9; let s = share * (d - R[e]) / d; if (d < R[e]) s *= 0.5;
        const wa = pa ? 0 : pb ? 1 : top, wb = 1 - wa; x[a] += dx * s * wa; x[a + 1] += dy * s * wa; x[a + 2] += dz * s * wa; x[b] -= dx * s * wb; x[b + 1] -= dy * s * wb; x[b + 2] -= dz * s * wb;
      }
    }
    step(pose, dt, caps, carry, sub, time) {
      const { n, x, p, T, fab } = this, pin = this.nu * 2, h = dt / sub; this.o.set(x); this.T0 = this.T0 || new Float64Array(n * 3); this.T0.set(this.T); this.skin(pose);
      for (let s = 1; s <= sub; s++) {
        const f = s / sub, keep = Math.exp(-fab.drag * h);
        for (let i = pin; i < n; i++) for (let k = 0; k < 3; k++) {
          const c = i * 3 + k, air = carry[k] * 0.35; let v = ((x[c] - p[c]) / h - air) * keep + air; v = clamp(v, -9, 9); if (k === 1) v -= 9.81 * h; else v += Math.sin(time * (5 + k) + this.rest[i * 3] * 21 + this.rest[i * 3 + 1] * 9) * 0.35 * h * (1 + Math.abs(v)); p[c] = x[c]; x[c] += v * h;
        }
        for (let c = 0; c < pin * 3; c++) { p[c] = x[c]; x[c] = this.T0[c] + (T[c] - this.T0[c]) * f; }
        for (let r = 0; r < 3; r++) { this.pull(this.weft, 0.9, 0.5); this.pull(this.diag, fab.shear, 0.5); if (!r) this.pull(this.bend, fab.bend, 0.5); this.pull(this.warp, 1, 0.5); }
        // out of the legs; what rubs there loses part of its slide
        for (let i = pin; i < n; i++) {
          const c = i * 3; for (let e = 0; e < caps.length; e++) {
            const q = caps[e], wx = x[c] - q.ax, wy = x[c + 1] - q.ay, wz = x[c + 2] - q.az, t = clamp((wx * q.dx + wy * q.dy + wz * q.dz) / q.L2, 0, 1), ex = wx - q.dx * t, ey = wy - q.dy * t, ez = wz - q.dz * t, r = q.r0 + (q.r1 - q.r0) * t + fab.thick - this.pad[i * caps.length + e], d2 = ex * ex + ey * ey + ez * ez;
            if (d2 >= r * r || d2 < 1e-10) continue; const d = Math.sqrt(d2), m = (r - d) / d; x[c] += ex * m; x[c + 1] += ey * m; x[c + 2] += ez * m;
            const nx = ex / d, ny = ey / d, nz = ez / d, vx = x[c] - p[c] - q.vx * h, vy = x[c + 1] - p[c + 1] - q.vy * h, vz = x[c + 2] - p[c + 2] - q.vz * h, vn = vx * nx + vy * ny + vz * nz; p[c] += (vx - nx * vn) * 0.25 + nx * vn; p[c + 1] += (vy - ny * vn) * 0.25 + ny * vn; p[c + 2] += (vz - nz * vn) * 0.25 + nz * vn;
          }
          // a skirt lifts in a turn, but never stands out flat: it stays within a share of its length from where the hips carry it
          const hx = x[c] - T[c], hy = x[c + 1] - T[c + 1], hz = x[c + 2] - T[c + 2], hd = Math.sqrt(hx * hx + hy * hy + hz * hz), lim = 0.05 + (fab === FABRIC.sash ? 0.75 : 0.52) * this.reach[i]; if (hd > lim) { const m = (hd - lim) / hd * 0.5; x[c] -= hx * m; x[c + 1] -= hy * m; x[c + 2] -= hz * m; }
          if (x[c + 1] < 0.012) { x[c + 1] = 0.012; p[c] += (x[c] - p[c]) * 0.5; p[c + 2] += (x[c + 2] - p[c + 2]) * 0.5; }
          // never farther from its place on the belt than the cloth is long
          const a = (this.nu + i % this.nu) * 3, dx = x[c] - x[a], dy = x[c + 1] - x[a + 1], dz = x[c + 2] - x[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), R = this.reach[i] * 1.03; if (d > R) { const m = R / d, ox = x[c], oy = x[c + 1], oz = x[c + 2]; x[c] = x[a] + dx * m; x[c + 1] = x[a + 1] + dy * m; x[c + 2] = x[a + 2] + dz * m; const g = 0.8; p[c] += (x[c] - ox) * g; p[c + 1] += (x[c + 1] - oy) * g; p[c + 2] += (x[c + 2] - oz) * g; }
        }
      }
    }
    normals(P) {
      const { nu, nv, nor } = this, s = this.sign;
      for (let j = 0, c = 0; j < nv; j++) for (let i = 0; i < nu; i++, c += 3) {
        const l = c - (i ? 3 : 0), r = c + (i < nu - 1 ? 3 : 0), u = c - (j ? nu * 3 : 0), d = c + (j < nv - 1 ? nu * 3 : 0), ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[d] - P[u], by = P[d + 1] - P[u + 1], bz = P[d + 2] - P[u + 2];
        const x = by * az - bz * ay, y = bz * ax - bx * az, z = bx * ay - by * ax, k = s / (Math.sqrt(x * x + y * y + z * z) || 1); nor[c] = x * k; nor[c + 1] = y * k; nor[c + 2] = z * k;
      }
    }
    write(a) {
      const { x, o, pos, prev, sent, n } = this; prev.set(this.fresh ? x : sent); for (let c = 0; c < n * 3; c++) pos[c] = o[c] + (x[c] - o[c]) * a; sent.set(pos); if (this.fresh) { prev.set(pos); this.fresh = false; }
      this.normals(pos); const A = this.geo.attributes; A.position.needsUpdate = A.normal.needsUpdate = A.prevPosition.needsUpdate = true;
    }
  }

  function create(name, view, { quality = 'high' } = {}) {
    const rig = view.rig || SB.Rig.get(name), I = SB.Rig.I, k = rig.height / 1.78, sub = q => (q === 'high' ? 4 : q === 'medium' ? 3 : 2); let S = sub(quality), time = 0, last = null;
    const pieces = SB.assets.names().filter(n => n.startsWith(name + '.cloth.') && SB.assets.meta(n).grid).map(n => new Piece(n, view, SB.assets.meta(n), SB.assets.mesh(n), rig));
    const caps = LIMBS.map(([a, b, r0, r1]) => ({ a: I[a] * 3, b: I[b] * 3, r0: r0 * k, r1: r1 * k, ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: 0, L2: 1, vx: 0, vy: 0, vz: 0, old: null })), carry = [0, 0, 0]; for (const q of pieces) q.fit(caps);
    const read = (pose, dt) => { for (const c of caps) { const p = pose.p, mx = (p[c.a] + p[c.b]) / 2, my = (p[c.a + 1] + p[c.b + 1]) / 2, mz = (p[c.a + 2] + p[c.b + 2]) / 2; if (c.old && dt) { c.vx = (mx - c.old[0]) / dt; c.vy = (my - c.old[1]) / dt; c.vz = (mz - c.old[2]) / dt; } else c.vx = c.vy = c.vz = 0; c.old = [mx, my, mz]; c.ax = p[c.a]; c.ay = p[c.a + 1]; c.az = p[c.a + 2]; c.dx = p[c.b] - c.ax; c.dy = p[c.b + 1] - c.ay; c.dz = p[c.b + 2] - c.az; c.L2 = c.dx ** 2 + c.dy ** 2 + c.dz ** 2 || 1e-9; } };
    return {
      name, meshes: pieces.map(p => p.mesh), pieces,
      step(pose, dt) { time += dt; read(pose, dt); const p = [pose.p[0], pose.p[1], pose.p[2]]; if (last) for (let i = 0; i < 3; i++) carry[i] += (clamp((p[i] - last[i]) / dt, -4, 4) - carry[i]) * 0.08; last = p; for (const q of pieces) q.step(pose, dt, caps, carry, S, time); },
      write(a) { for (const q of pieces) q.write(a); },
      /** Hang the cloth anew: used at the start of a round. */
      reset(pose) { for (const c of caps) c.old = null; last = null; carry.fill(0); read(pose, 0); for (const q of pieces) { q.reset(pose); for (let i = 0; i < 90; i++) q.step(pose, 1 / 120, caps, carry, 2, i / 120); q.o.set(q.x); q.fresh = true; } },
      setQuality(q) { S = sub(q); },
    };
  }
  SB.Cloth = { create };
})();
