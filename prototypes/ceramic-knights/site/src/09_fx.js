// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 09 fx: sparks, ceramic chips, dust, shattering pieces, blade trails, shake
// ============================================================================
// Every effect is pooled. Shards from a broken piece are cut from the piece's
// own skinned triangles (k-means on triangle centres), get rigid-body motion
// and settle on the sand, where they stay until the next bout.
const PT_VS = `
attribute float size; attribute float alpha; attribute vec3 color;
uniform float uScale; varying float vA; varying vec3 vC;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
  gl_PointSize = max(1.5, size * uScale / -mv.z); vA = alpha; vC = color; }`;
const PT_FS_GLOW = `varying float vA; varying vec3 vC;
void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, r); a *= a; gl_FragColor = vec4(vC * a * vA, a * vA); }`;
const PT_FS_SOFT = `varying float vA; varying vec3 vC;
void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.1, r); gl_FragColor = vec4(vC, a * vA * 0.55); }`;
const LN_VS = `attribute float alpha; attribute vec3 color; varying float vA; varying vec3 vC;
void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vA = alpha; vC = color; }`;
const LN_FS = `varying float vA; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * vA, vA); }`;

class PointPool {
  constructor(scene, n, fs, blending) {
    this.n = n; this.i = 0;
    const g = new T.BufferGeometry();
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3); this.size = new Float32Array(n); this.alpha = new Float32Array(n);
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('color', new T.BufferAttribute(this.col, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('size', new T.BufferAttribute(this.size, 1).setUsage(T.DynamicDrawUsage));
    g.setAttribute('alpha', new T.BufferAttribute(this.alpha, 1).setUsage(T.DynamicDrawUsage));
    this.mat = new T.ShaderMaterial({ uniforms: { uScale: { value: 600 } }, vertexShader: PT_VS, fragmentShader: fs, transparent: true, depthWrite: false, blending });
    this.mesh = new T.Points(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
    scene.add(this.mesh);
    this.p = []; for (let k = 0; k < n; k++) this.p.push({ life: 0, max: 1, x: v3(), v: v3(), s0: 0, s1: 0, c: new T.Color(), c1: new T.Color(), drag: 0, g: 0, a0: 1 });
  }
  emit(x, v, life, s0, s1, c, c1, drag = 1, g = -9.8, a0 = 1) {
    const p = this.p[this.i]; this.i = (this.i + 1) % this.n;
    p.x.copy(x); p.v.copy(v); p.life = life; p.max = life; p.s0 = s0; p.s1 = s1; p.c.set(c); p.c1.set(c1 ?? c); p.drag = drag; p.g = g; p.a0 = a0;
    return p;
  }
  clear() { for (const p of this.p) p.life = 0; }
  update(dt) {
    const { pos, col, size, alpha } = this;
    for (let k = 0; k < this.n; k++) {
      const p = this.p[k];
      if (p.life > 0) {
        p.life -= dt;
        p.v.y += p.g * dt; p.v.multiplyScalar(Math.exp(-p.drag * dt)); p.x.addScaledVector(p.v, dt);
        if (p.x.y < 0.005) { p.x.y = 0.005; p.v.y *= -0.3; p.v.x *= 0.5; p.v.z *= 0.5; }
      }
      const u = p.life > 0 ? 1 - p.life / p.max : 1;
      pos[k * 3] = p.x.x; pos[k * 3 + 1] = p.x.y; pos[k * 3 + 2] = p.x.z;
      const r = p.c.r + (p.c1.r - p.c.r) * u, gg = p.c.g + (p.c1.g - p.c.g) * u, b = p.c.b + (p.c1.b - p.c.b) * u;
      col[k * 3] = r; col[k * 3 + 1] = gg; col[k * 3 + 2] = b;
      size[k] = p.s0 + (p.s1 - p.s0) * u; alpha[k] = p.life > 0 ? p.a0 * (1 - u) * (u < 0.1 ? u / 0.1 : 1) : 0;
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.size.needsUpdate = g.attributes.alpha.needsUpdate = true;
  }
}

// spark streaks: line segments from the spark back along its velocity
class StreakPool {
  constructor(scene, n) {
    this.n = n; this.i = 0;
    const g = new T.BufferGeometry();
    this.pos = new Float32Array(n * 6); this.col = new Float32Array(n * 6); this.alpha = new Float32Array(n * 2);
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('color', new T.BufferAttribute(this.col, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('alpha', new T.BufferAttribute(this.alpha, 1).setUsage(T.DynamicDrawUsage));
    this.mesh = new T.LineSegments(g, new T.ShaderMaterial({ vertexShader: LN_VS, fragmentShader: LN_FS, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; scene.add(this.mesh);
    this.p = []; for (let k = 0; k < n; k++) this.p.push({ life: 0, max: 1, x: v3(), v: v3() });
  }
  emit(x, v, life) { const p = this.p[this.i]; this.i = (this.i + 1) % this.n; p.x.copy(x); p.v.copy(v); p.life = p.max = life; }
  clear() { for (const p of this.p) p.life = 0; }
  update(dt) {
    const { pos, col, alpha } = this;
    for (let k = 0; k < this.n; k++) {
      const p = this.p[k];
      if (p.life > 0) {
        p.life -= dt; p.v.y -= 9.8 * dt; p.v.multiplyScalar(Math.exp(-2.2 * dt)); p.x.addScaledVector(p.v, dt);
        if (p.x.y < 0.01) { p.x.y = 0.01; p.v.y = Math.abs(p.v.y) * 0.35; p.v.x *= 0.6; p.v.z *= 0.6; }
      }
      const u = p.life > 0 ? 1 - p.life / p.max : 1, a = p.life > 0 ? (1 - u) : 0;
      const L = 0.012 + 0.016 * Math.min(1, p.v.length() / 6);
      const vn = p.v.length() || 1;
      pos[k * 6] = p.x.x; pos[k * 6 + 1] = p.x.y; pos[k * 6 + 2] = p.x.z;
      pos[k * 6 + 3] = p.x.x - p.v.x / vn * L; pos[k * 6 + 4] = p.x.y - p.v.y / vn * L; pos[k * 6 + 5] = p.x.z - p.v.z / vn * L;
      // white-hot to orange
      const r = 1, gg = 0.95 - 0.45 * u, b = 0.75 - 0.65 * u;
      col[k * 6] = r; col[k * 6 + 1] = gg; col[k * 6 + 2] = b; col[k * 6 + 3] = r; col[k * 6 + 4] = gg * 0.8; col[k * 6 + 5] = b * 0.6;
      alpha[k * 2] = a; alpha[k * 2 + 1] = a * 0.2;
    }
    const g = this.mesh.geometry; g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.alpha.needsUpdate = true;
  }
}

// small ceramic flakes knocked off by a blow
class ChipPool {
  constructor(scene, n) {
    this.n = n; this.i = 0;
    const g = new T.TetrahedronGeometry(1, 0); g.scale(1, 0.35, 0.8);
    this.mesh = new T.InstancedMesh(g, new T.MeshStandardMaterial({ roughness: 0.4, metalness: 0.05 }), n);
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); this.mesh.castShadow = true; this.mesh.frustumCulled = false;
    this.mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    scene.add(this.mesh);
    this.p = []; for (let k = 0; k < n; k++) this.p.push({ on: false, x: v3(), v: v3(), q: new T.Quaternion(), w: v3(), s: 0.01, rest: false, t: 0 });
    this.m = new T.Matrix4(); this.sv = v3(); this.dq = new T.Quaternion(); this.c = new T.Color();
    this.zero = new T.Matrix4().makeScale(0, 0, 0);
    for (let k = 0; k < n; k++) this.mesh.setMatrixAt(k, this.zero);
  }
  emit(x, v, s, color) {
    const k = this.i, p = this.p[k]; this.i = (this.i + 1) % this.n;
    p.on = true; p.rest = false; p.t = 0; p.x.copy(x); p.v.copy(v); p.s = s;
    p.q.setFromEuler(new T.Euler(rnd() * 6, rnd() * 6, rnd() * 6)); p.w.set(rr(-30, 30), rr(-30, 30), rr(-30, 30));
    this.mesh.setColorAt(k, this.c.set(color)); this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { for (let k = 0; k < this.n; k++) { this.p[k].on = false; this.mesh.setMatrixAt(k, this.zero); } this.mesh.instanceMatrix.needsUpdate = true; }
  update(dt) {
    let any = false;
    for (let k = 0; k < this.n; k++) {
      const p = this.p[k];
      if (!p.on) continue;
      any = true; p.t += dt;
      if (!p.rest) {
        p.v.y -= 9.8 * dt; p.x.addScaledVector(p.v, dt);
        const wl = p.w.length();
        if (wl > 1e-3) { this.dq.setFromAxisAngle(this.sv.copy(p.w).divideScalar(wl), wl * dt); p.q.premultiply(this.dq); }
        if (p.x.y < p.s * 0.3) { p.x.y = p.s * 0.3; p.v.y *= -0.3; p.v.x *= 0.55; p.v.z *= 0.55; p.w.multiplyScalar(0.5); if (p.v.lengthSq() < 0.04) { p.rest = true; } }
      }
      this.mesh.setMatrixAt(k, this.m.compose(p.x, p.q, this.sv.set(p.s, p.s, p.s)));
    }
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// a blade trail: a thin white streak along the path of the point, fading out over TRAIL_LIFE
// seconds. Each sample is the point at one sim step; the strip between them is smoothed with a
// Catmull-Rom curve, faces the camera and is TRAIL_W wide, added on top of the scene (additive),
// so a still frame shows a hairline arc, not a coloured sheet.
const TRAIL_LIFE = 0.1, TRAIL_W = 0.012, TRAIL_SUB = 4;
class Trail {
  constructor(scene, color) {
    this.N = 24; this.samples = []; this.t = 0;
    this.V = (this.N - 1) * TRAIL_SUB + 1;
    const g = new T.BufferGeometry();
    this.pos = new Float32Array(this.V * 2 * 3); this.alpha = new Float32Array(this.V * 2); this.col = new Float32Array(this.V * 2 * 3).fill(1);
    const idx = []; for (let i = 0; i < this.V - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('alpha', new T.BufferAttribute(this.alpha, 1).setUsage(T.DynamicDrawUsage));
    g.setAttribute('color', new T.BufferAttribute(this.col, 3));
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: LN_VS, fragmentShader: LN_FS, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; scene.add(this.mesh);
    this.color = new T.Color(color); this.level = 0;   // colour kept for callers; the streak is white
    this._c = [v3(), v3(), v3(), v3()]; this._p = v3(); this._q = v3(); this._e = v3(); this._w = v3(); this._k = v3();
  }
  // advance the clock and drop samples older than the fade
  tick(dt) {
    this.t += dt;
    while (this.samples.length && this.t - this.samples[this.samples.length - 1].t > TRAIL_LIFE) this.samples.pop();
  }
  // a is kept in the signature for older callers; only the point (b) is traced
  push(a, b, strength) {
    this.samples.unshift({ p: b.clone(), t: this.t, s: strength });
    if (this.samples.length > this.N) this.samples.pop();
  }
  clear() { this.samples.length = 0; this.alpha.fill(0); this.mesh.geometry.attributes.alpha.needsUpdate = true; }
  // centripetal-ish uniform Catmull-Rom between p1 and p2
  cr(p0, p1, p2, p3, u, out) {
    const u2 = u * u, u3 = u2 * u;
    return out.set(0, 0, 0).addScaledVector(p0, -0.5 * u3 + u2 - 0.5 * u).addScaledVector(p1, 1.5 * u3 - 2.5 * u2 + 1)
      .addScaledVector(p2, -1.5 * u3 + 2 * u2 + 0.5 * u).addScaledVector(p3, 0.5 * u3 - 0.5 * u2);
  }
  draw(camPos) {
    const S = this.samples, n = S.length;
    this.alpha.fill(0);
    if (n >= 2 && camPos) {
      // the camera in the trail's own space (a pair's group may be offset on the field)
      const eye = this._e.copy(camPos); if (this.mesh.parent) this.mesh.parent.worldToLocal(eye);
      const pts = [], ag = [];
      for (let i = 0; i < n - 1; i++) {
        const p0 = S[Math.max(0, i - 1)].p, p1 = S[i].p, p2 = S[i + 1].p, p3 = S[Math.min(n - 1, i + 2)].p;
        for (let k = 0; k < TRAIL_SUB; k++) {
          const u = k / TRAIL_SUB;
          pts.push(this.cr(p0, p1, p2, p3, u, v3()));
          ag.push({ t: S[i].t + (S[i + 1].t - S[i].t) * u, s: S[i].s + (S[i + 1].s - S[i].s) * u });
        }
      }
      pts.push(S[n - 1].p.clone()); ag.push({ t: S[n - 1].t, s: S[n - 1].s });
      const m = Math.min(pts.length, this.V);
      for (let i = 0; i < m; i++) {
        const p = pts[i], tan = this._k.copy(pts[Math.min(m - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]);
        const view = this._q.copy(eye).sub(p);
        const w = this._w.crossVectors(tan, view); const L = w.length();
        // full width at the point, narrowing and fading towards the tail
        const life = clamp(1 - (this.t - ag[i].t) / TRAIL_LIFE, 0, 1);
        const half = TRAIL_W * 0.5 * (0.3 + 0.7 * life);
        if (L > 1e-6) w.multiplyScalar(half / L); else w.set(0, 0, 0);
        this.pos.set([p.x + w.x, p.y + w.y, p.z + w.z], i * 6); this.pos.set([p.x - w.x, p.y - w.y, p.z - w.z], i * 6 + 3);
        const a = 0.75 * life * life * ag[i].s;
        this.alpha[i * 2] = this.alpha[i * 2 + 1] = a;
      }
      // collapse unused vertices onto the tail so no stray triangles are drawn
      const last = pts[m - 1];
      for (let i = m; i < this.V; i++) { this.pos.set([last.x, last.y, last.z], i * 6); this.pos.set([last.x, last.y, last.z], i * 6 + 3); }
    }
    const g = this.mesh.geometry; g.attributes.position.needsUpdate = g.attributes.alpha.needsUpdate = true;
  }
}

// colours for baking shard vertex colours from the piece's materials
function matColor(m) { return m && m.color ? m.color.clone() : new T.Color(0.8, 0.8, 0.8); }

class FX {
  constructor(app) {
    this.app = app; const sc = app.scene;
    this.sparks = new PointPool(sc, 260, PT_FS_GLOW, T.AdditiveBlending);
    this.streaks = new StreakPool(sc, 260);
    this.dust = new PointPool(sc, 220, PT_FS_SOFT, T.NormalBlending);
    this.chips = new ChipPool(sc, 360);
    this.shards = []; this.shardMat = {};
    this.trails = app.fighters.map((f) => new Trail(sc, HOUSES[f.house].glow));
    app.shake = 0;
    for (const f of app.fighters) this.makeHood(f);
  }
  // the helmet's loss now shows the bare bisque mannequin head of the underlayer; the old
  // padded hood is kept only for a model without one
  makeHood(f) {
    const head = f.rig.bones.head; if (!head) return;
    let bare = false; f.under && f.under.forEach((m) => { if (m.material && m.material.name === 'bisque') bare = true; });
    if (bare) return;
    const g = new T.Group();
    const cap = new T.Mesh(new T.SphereGeometry(1, 18, 14), f.M.gambeson); cap.scale.set(0.088, 0.108, 0.1); cap.position.set(0, 0.07, -0.004);
    // the shadowed opening faces +Z (anterior in the head bone frame)
    const face = new T.Mesh(new T.SphereGeometry(1, 14, 10, Math.PI / 2 - 0.85, 1.7, 0.98, 1.1), new T.MeshStandardMaterial({ color: 0x15110d, roughness: 1 }));
    face.scale.set(0.09, 0.11, 0.102); face.position.copy(cap.position);
    const quilt = new T.Mesh(new T.TorusGeometry(0.083, 0.012, 6, 20), f.M.gambeson); quilt.rotation.x = Math.PI / 2; quilt.scale.set(1, 1.05, 1);
    [cap, face, quilt].forEach((m) => { m.castShadow = true; g.add(m); });
    g.visible = false; head.add(g); f.hood = g;
  }
  clear() {
    this.sparks.clear(); this.streaks.clear(); this.dust.clear(); this.chips.clear();
    for (const s of this.shards) { this.app.scene.remove(s.obj); if (s.own) s.obj.traverse((m) => m.geometry && m.geometry.dispose()); }
    this.shards = [];
    for (const t of this.trails) t.clear();
    for (const f of this.app.fighters) {
      if (f.hood) f.hood.visible = false;
      // a plume that fell is put back on the new helmet
      for (const n in f.pieces) { const p = f.pieces[n]; if (p.plume && p.plumeHome && p.plume.parent !== p.plumeHome.parent) { p.plumeHome.parent.add(p.plume); p.plume.position.copy(p.plumeHome.p); p.plume.quaternion.copy(p.plumeHome.q); p.plume.scale.copy(p.plumeHome.s); } }
    }
  }
  setRune(f, rune) {
    const m = f.swordMeshes.find((mm) => mm.material.name === 'rune');
    if (!m) return;
    if (!m.userData.own) { m.material = m.material.clone(); m.userData.own = true; }
    f.runeMat = m.material;
    f.runeMat.emissive.set(rune === 'swift' ? 0x8fc4ff : rune === 'keen' ? 0xffa040 : HOUSES[f.house].glow);
    f.runeLevel = rune === 'none' ? 0 : 1;
    this.trails[f.idx].color.set(rune === 'swift' ? 0xd6e8ff : rune === 'keen' ? 0xffe2b8 : 0xf6f2ea);
  }
  rec(name, args) { const r = this.app.recorder; if (r && !this.app.replaying) r.event(name, args); }
  // --- events ---------------------------------------------------------------------
  clash(p, power, f, D, outcome) {
    this.rec('clash', [p.clone(), power, f, D, outcome]);
    const n = Math.round(16 + 26 * power);
    const axis = f.swordW.dir.clone().cross(D.swordW.dir).normalize();
    for (let i = 0; i < n; i++) {
      const v = v3(rr(-1, 1), rr(-0.2, 1.2), rr(-1, 1)).normalize().addScaledVector(axis, rr(-1, 1)).normalize().multiplyScalar(rr(1.5, 5.5) * (0.6 + power * 0.5));
      this.streaks.emit(p, v, rr(0.18, 0.5));
      if (i % 2 === 0) this.sparks.emit(p, v.clone().multiplyScalar(0.9), rr(0.12, 0.3), 0.02, 0.006, 0xfff1c8, 0xff8a30, 2.2);
    }
    this.sparks.emit(p, v3(), 0.12, 0.22 + 0.1 * power, 0.05, 0xfff6e0, 0xffd090, 0, 0, 1.4);
    // ceramic flecks off both blades
    for (let i = 0; i < 3 + 4 * power; i++) this.chips.emit(p, v3(rr(-2, 2), rr(0, 2.5), rr(-2, 2)), rr(0.004, 0.009), 0xf4efe6);
    this.app.shake = Math.max(this.app.shake, 0.012 + 0.012 * power);
    this.app.sound && this.app.sound.clash(power, outcome, p);
  }
  hit(point, dirW, info) {
    this.rec('hit', [point.clone(), dirW.clone(), info]);
    const { D, piece, power, armored, gap, kind } = info;
    const P = piece && D.pieces[piece];
    if (armored && P) {
      const glazeC = HOUSES[D.house].glaze;
      const isPad = pieceBase(piece) === 'cuisse';
      const n = Math.round((isPad ? 6 : 10) + 14 * power);
      for (let i = 0; i < n; i++) {
        const v = dirW.clone().multiplyScalar(rr(0.5, 2.5)).add(v3(rr(-1.5, 1.5), rr(0.3, 2.6), rr(-1.5, 1.5)));
        this.chips.emit(point, v, isPad ? rr(0.006, 0.012) : rr(0.006, 0.016), isPad ? HOUSES[D.house].padding : (i % 3 ? glazeC : HOUSES[D.house].bisque));
      }
      for (let i = 0; i < 6 + 8 * power; i++) this.dust.emit(point, v3(rr(-0.6, 0.6), rr(-0.1, 0.8), rr(-0.6, 0.6)).addScaledVector(dirW, 0.6), rr(0.4, 0.9), 0.04, 0.16, isPad ? 0xa89a7c : 0xe9e2d2, null, 2.6, 0.3, 0.8);
      if (!isPad) for (let i = 0; i < 4 + 6 * power; i++) this.streaks.emit(point, v3(rr(-1, 1), rr(0, 1.5), rr(-1, 1)).normalize().multiplyScalar(rr(1, 3.5)), rr(0.1, 0.3));
    } else {
      // padding and flesh under it: a dull burst of gambeson fibre
      for (let i = 0; i < 10 + 8 * power; i++) this.dust.emit(point, v3(rr(-0.5, 0.5), rr(-0.1, 0.6), rr(-0.5, 0.5)).addScaledVector(dirW, 0.5), rr(0.4, 0.8), 0.03, 0.12, HOUSES[D.house].gamb, null, 3, 0.2, 0.9);
      for (let i = 0; i < 5; i++) this.chips.emit(point, dirW.clone().multiplyScalar(rr(0.5, 1.5)).add(v3(rr(-1, 1), rr(0.5, 2), rr(-1, 1))), rr(0.005, 0.01), HOUSES[D.house].gamb);
    }
    if (kind === 'foot') for (let i = 0; i < 10; i++) this.dust.emit(point, v3(rr(-0.5, 0.5), rr(0, 0.5), rr(-0.5, 0.5)), rr(0.5, 1), 0.06, 0.2, 0xc9b58f, null, 2, 0.2, 0.7);
    if (info.impale) {
      // run through: a dark spray at the wound along the blade, and out of the back when it passes through
      const I = info.impale, ax = I.axis, n = Math.round(10 + 14 * I.share);
      for (let i = 0; i < n; i++) this.chips.emit(I.entry, ax.clone().multiplyScalar(-rr(0.3, 1.2)).add(v3(rr(-0.8, 0.8), rr(0.2, 1.6), rr(-0.8, 0.8))), rr(0.005, 0.011), i % 3 ? 0x7a1414 : HOUSES[D.house].gamb);
      for (let i = 0; i < 6; i++) this.dust.emit(I.entry, v3(rr(-0.3, 0.3), rr(0, 0.4), rr(-0.3, 0.3)), rr(0.3, 0.7), 0.03, 0.1, 0x5e1010, null, 3, 0.2, 0.8);
      if (I.through) {
        for (let i = 0; i < n; i++) this.chips.emit(I.exit, ax.clone().multiplyScalar(rr(1, 3)).add(v3(rr(-0.7, 0.7), rr(0, 1.2), rr(-0.7, 0.7))), rr(0.005, 0.012), i % 2 ? 0x7a1414 : HOUSES[D.house].gamb);
        for (let i = 0; i < 8; i++) this.dust.emit(I.exit, ax.clone().multiplyScalar(rr(0.3, 0.9)).add(v3(rr(-0.2, 0.2), rr(0, 0.3), rr(-0.2, 0.2))), rr(0.4, 0.8), 0.03, 0.12, HOUSES[D.house].gamb, null, 3, 0.2, 0.9);
      }
      this.app.shake = Math.max(this.app.shake, 0.03 + 0.03 * I.share);
    }
    this.app.shake = Math.max(this.app.shake, 0.02 + 0.02 * power + (info.broke ? 0.02 : 0));
    this.app.sound && this.app.sound.hit(info, point);
  }
  shatter(D, piece, point, dirW, power) {
    this.rec('shatter', [D, piece, point.clone(), dirW.clone(), power]);
    const P = D.pieces[piece]; if (!P) return;
    const isPad = pieceBase(piece) === 'cuisse';
    D.group.updateMatrixWorld(true);
    // gather skinned triangles in world space with a colour per material
    const tris = [];
    const vA = v3(), vB = v3(), vC = v3();
    for (const m of P.meshes) {
      if (!m.visible) continue;
      const g = m.geometry, pos = g.attributes.position, idx = g.index;
      const col = matColor(m.material);
      const nT = idx ? idx.count / 3 : pos.count / 3;
      const get = (i, out) => { out.fromBufferAttribute(pos, i); if (m.isSkinnedMesh) m.boneTransform(i, out); return out.applyMatrix4(m.matrixWorld); };
      for (let t = 0; t < nT; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        get(i0, vA); get(i1, vB); get(i2, vC);
        tris.push({ a: vA.clone(), b: vB.clone(), c: vC.clone(), col, m: vA.clone().add(vB).add(vC).multiplyScalar(1 / 3) });
      }
    }
    if (!tris.length) return;
    // k-means on triangle centres
    const box = new T.Box3(); tris.forEach((t) => box.expandByPoint(t.m));
    const size = box.getSize(v3()).length();
    const k = clamp(Math.round(size / 0.055), 4, 13) + (isPad ? -1 : 0);
    let cent = []; for (let i = 0; i < k; i++) cent.push(tris[Math.floor(rnd() * tris.length)].m.clone());
    // bias one seed to the impact so a hole opens there
    cent[0].copy(point);
    const asg = new Int32Array(tris.length);
    for (let it = 0; it < 6; it++) {
      const sum = cent.map(() => v3()), cnt = new Int32Array(k);
      tris.forEach((t, i) => { let best = 0, bd = 1e9; for (let j = 0; j < k; j++) { const d = t.m.distanceToSquared(cent[j]); if (d < bd) { bd = d; best = j; } } asg[i] = best; sum[best].add(t.m); cnt[best]++; });
      cent = sum.map((s, j) => (cnt[j] ? s.multiplyScalar(1 / cnt[j]) : cent[j]));
    }
    const mat = this.shardMat[D.house] || (this.shardMat[D.house] = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.25, side: T.DoubleSide }));
    const padMat = this.shardMat[D.house + 'pad'] || (this.shardMat[D.house + 'pad'] = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: T.DoubleSide }));
    const pieceC = box.getCenter(v3());
    const dark = new T.Color(0x2a2119);
    for (let j = 0; j < k; j++) {
      const mine = []; tris.forEach((t, i) => { if (asg[i] === j) mine.push(t); });
      if (mine.length < 3) continue;
      const c = cent[j];
      const pos = new Float32Array(mine.length * 9), col = new Float32Array(mine.length * 9);
      const cb = new T.Box3();
      mine.forEach((t, i) => {
        [t.a, t.b, t.c].forEach((v, q) => { pos[i * 9 + q * 3] = v.x - c.x; pos[i * 9 + q * 3 + 1] = v.y - c.y; pos[i * 9 + q * 3 + 2] = v.z - c.z; });
        // edges of the chunk read darker: crack grime
        const tc = t.col.clone().lerp(dark, t.m.distanceTo(c) > 0.03 ? 0.12 : 0);
        for (let q = 0; q < 3; q++) col.set([tc.r, tc.g, tc.b], i * 9 + q * 3);
      });
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
      g.computeVertexNormals(); g.computeBoundingBox(); cb.copy(g.boundingBox);
      const nrm = v3(); mine.forEach((t) => nrm.add(t.b.clone().sub(t.a).cross(t.c.clone().sub(t.a))));
      const mesh = new T.Mesh(g, isPad ? padMat : mat); mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.position.copy(c);
      this.app.scene.add(mesh);
      const out = c.clone().sub(pieceC).normalize();
      const v = dirW.clone().multiplyScalar(rr(0.6, 1.8) * power).addScaledVector(out, rr(0.4, 1.6)).add(v3(0, rr(0.3, 1.6), 0));
      if (isPad) v.multiplyScalar(0.5);
      this.addBody(mesh, v, cb, true, isPad, nrm.lengthSq() > 1e-12 ? nrm.normalize() : null);
    }
    // the plume falls with the helmet
    if (P.plume && P.plume.parent && P.plume.parent !== this.app.scene) {
      const pl = P.plume;
      P.plumeHome = P.plumeHome || { parent: pl.parent, p: pl.position.clone(), q: pl.quaternion.clone(), s: pl.scale.clone() };
      const wp = v3(), wq = new T.Quaternion(), ws = v3(); pl.getWorldPosition(wp); pl.getWorldQuaternion(wq); pl.getWorldScale(ws);
      this.app.scene.add(pl); pl.position.copy(wp); pl.quaternion.copy(wq); pl.scale.copy(ws);
      const bb = pl.userData.bb || new T.Box3(v3(-0.03, -0.02, -0.08), v3(0.03, 0.09, 0.03));
      this.addBody(pl, dirW.clone().multiplyScalar(1.4).add(v3(0, 1.6, 0)), bb, false, true);
    }
    // dust and flecks
    for (let i = 0; i < 26; i++) this.dust.emit(point, v3(rr(-0.8, 0.8), rr(0, 1), rr(-0.8, 0.8)), rr(0.6, 1.3), 0.05, 0.25, isPad ? 0xa89a7c : 0xefe8da, null, 2.2, 0.25, 0.85);
    for (let i = 0; i < (isPad ? 10 : 30); i++) this.chips.emit(point, dirW.clone().multiplyScalar(rr(0.5, 2.5)).add(v3(rr(-2, 2), rr(0.4, 3), rr(-2, 2))), rr(0.005, 0.014), isPad ? HOUSES[D.house].padding : (i % 2 ? HOUSES[D.house].glaze : HOUSES[D.house].bisque));
    // hide the piece (and what rode on it)
    P.meshes.forEach((m) => (m.visible = false)); P.charges.forEach((c) => (c !== P.plume) && (c.visible = false));
    (P.reveal || []).forEach((m) => (m.visible = true));
    if (pieceBase(piece) === 'helmet' && D.hood) D.hood.visible = true;
    this.app.shake = Math.max(this.app.shake, 0.05);
    this.app.sound && this.app.sound.shatter(isPad, point);
  }
  addBody(obj, v, box, own, light, nrm = null) {
    const corners = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners.push(v3(x, y, z));
    this.shards.push({ obj, v, w: v3(rr(-12, 12), rr(-12, 12), rr(-12, 12)).multiplyScalar(light ? 0.6 : 1), corners, rest: false, own, born: this.app.simT, replay: !!this.app.replaying, light, nrm });
    if (this.shards.length > 260) { const s = this.shards.shift(); this.app.scene.remove(s.obj); }
  }
  // --- per step -------------------------------------------------------------------
  update(dt) {
    this.sparks.update(dt); this.streaks.update(dt); this.dust.update(dt); this.chips.update(dt);
    const tmp = v3(), dq = new T.Quaternion();
    for (const s of this.shards) {
      if (s.recall) { this.recallStep(s, dt); continue; }
      if (s.rest || s.hidden) continue;
      const o = s.obj;
      s.v.y -= 9.8 * dt * (s.light ? 0.55 : 1);
      if (s.light) s.v.multiplyScalar(Math.exp(-1.6 * dt));
      o.position.addScaledVector(s.v, dt);
      const wl = s.w.length();
      if (wl > 1e-4) { dq.setFromAxisAngle(tmp.copy(s.w).divideScalar(wl), wl * dt); o.quaternion.premultiply(dq); }
      // lowest corner against the sand
      let low = 9, lowC = null;
      for (const c of s.corners) { tmp.copy(c).multiply(o.scale).applyQuaternion(o.quaternion); if (tmp.y < low) { low = tmp.y; lowC = tmp.clone(); } }
      const y = o.position.y + low;
      if (y < 0) {
        o.position.y -= y;
        if (s.v.y < 0) {
          const imp = -s.v.y;
          s.v.y = imp * 0.28; s.v.x *= 0.62; s.v.z *= 0.62;
          // the contact corner spins the shard down onto a face
          s.w.multiplyScalar(0.55).add(v3(lowC.z, 0, -lowC.x).multiplyScalar(imp * 6));
          if (imp > 1.2 && !this.app.replaying && rnd() < 0.5) this.app.sound && this.app.sound.tink(imp);
        }
        // slow on the sand: topple onto the broad face (the shell's own normal)
        if (s.v.lengthSq() < 0.25) {
          s.w.multiplyScalar(Math.exp(-8 * dt)); s.v.x *= Math.exp(-6 * dt); s.v.z *= Math.exp(-6 * dt);
          let aligned = true;
          if (s.nrm) {
            const nw = s.nrm.clone().applyQuaternion(o.quaternion), up = v3(0, nw.y >= 0 ? 1 : -1, 0);
            aligned = Math.abs(nw.y) > 0.985;
            if (!aligned) { dq.setFromUnitVectors(nw, up); const id = new T.Quaternion(); id.slerp(dq, clamp(dt * 7, 0, 1)); o.quaternion.premultiply(id); }
          }
          if (aligned && s.v.lengthSq() < 0.01 && s.w.lengthSq() < 0.5) s.rest = true;
        }
      }
      if (s.settle !== undefined || y < 0.002) {
        // after a turn, put the lowest corner back on the sand
        let lo = 9; for (const c of s.corners) { tmp.copy(c).multiply(o.scale).applyQuaternion(o.quaternion); lo = Math.min(lo, tmp.y); }
        if (o.position.y + lo < 0 || (s.v.lengthSq() < 0.25 && o.position.y + lo < 0.01)) o.position.y = -lo + 0.001;
      }
    }
    // trails: sample both blades while they move fast
    for (const f of this.app.fighters) {
      const tr = this.trails[f.idx], W = f.swordW;
      const vTip = W.tip.distanceTo(W.prevTip) / Math.max(1e-4, dt);
      const a = f.action, swinging = this.app.replaying ? f.repSwing : a && (a.phase === 'strike' || a.phase === 'extend');
      const want = clamp((vTip - 3.5) / 5, 0, 1) * (swinging ? 1 : 0);
      tr.level = damp(tr.level, want, 30, dt);
      tr.tick(dt);
      if (tr.level > 0.02) tr.push(null, W.tip, tr.level);
      // the rune breathes
      if (f.runeMat) f.runeMat.emissiveIntensity = f.runeLevel ? 1.1 + 0.5 * Math.sin(this.app.simT * 3 + f.idx) + 1.4 * tr.level : 0;
    }
    this.app.shake *= Math.exp(-7 * dt);
  }
  // per rendered frame: point sizes follow the canvas
  frame() {
    const R = this.app.R, cam = this.app.cam;
    const sc = R.domElement.height / (2 * Math.tan(T.MathUtils.degToRad(cam.fov) / 2));
    this.sparks.mat.uniforms.uScale.value = sc; this.dust.mat.uniforms.uScale.value = sc;
    for (const t of this.trails) t.draw(cam.position);
  }
  // put a fallen crest back on its helm
  homePlume(p) { if (p.plume && p.plumeHome && p.plume.parent !== p.plumeHome.parent) { p.plumeHome.parent.add(p.plume); p.plume.position.copy(p.plumeHome.p); p.plume.quaternion.copy(p.plumeHome.q); p.plume.scale.copy(p.plumeHome.s); } }
  // one knight made whole mid-scene: their pieces leave the floor, the crest and the bare head are put right
  tidy(f) {
    this.shards = this.shards.filter((s) => { if (s.f !== f && s.obj !== f.pieces.helmet.plume) return true; if (s.own) { this.app.scene.remove(s.obj); s.obj.traverse((m) => m.geometry && m.geometry.dispose()); } return false; });
    this.homePlume(f.pieces.helmet); if (f.hood) f.hood.visible = false;
  }
  // every shard goes back to the knight it came from, glowing, over dur seconds
  // only: just this knight's pieces
  recall(dur, only = null) {
    const hot = this.hotMat || (this.hotMat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.4, emissive: new T.Color(1, 0.5, 0.12), emissiveIntensity: 1.6 }));
    for (const s of this.shards) { if (!s.f || !s.f.pieces[s.piece] || (only && s.f !== only)) continue; s.recall = { t: -rnd() * 0.25 * dur, dur: dur * 0.75, from: s.obj.position.clone(), q: s.obj.quaternion.clone(), off: v3(rr(-0.05, 0.05), rr(-0.05, 0.05), rr(-0.05, 0.05)) }; if (s.own) s.obj.material = hot; }
    this.app.sound && this.app.sound.recall(dur);
  }
  recallStep(s, dt) {
    const r = s.recall; r.t += dt; if (r.t < 0) { s.obj.position.y = r.from.y + 0.05 * (1 + r.t); return; }
    const u = clamp(r.t / r.dur, 0, 1), e = u * u * (3 - 2 * u), f = s.f, b = f.rig.mP[f.pieces[s.piece].bone]; if (!b) return;
    const to = f.toWorld(b.clone()).add(r.off); s.obj.position.lerpVectors(r.from, to, e); s.obj.position.y += Math.sin(Math.PI * e) * 0.55;
    s.obj.rotateY(dt * 9 * (1 - u)); s.obj.rotateX(dt * 6 * (1 - u)); if (s.own) s.obj.scale.setScalar(lerp(1, 0.55, u * u));
    if (rnd() < dt * 9) this.sparks.emit(s.obj.position, v3(rr(-0.2, 0.2), rr(0, 0.4), rr(-0.2, 0.2)), 0.5, 0.03, 0.008, 0xffd890, 0xff7a20, 1.5, -0.4, 0.9);
    if (u >= 1) s.obj.visible = false;
  }
  onSwing(f, act) { this.app.sound && this.app.sound.swoosh(act, f); }
  onStepStart() {}
  onStepLand(f, s, dist) {
    if (dist < 0.12) return;
    const p = f.feet[s].p.clone(); p.y = 0.02;
    for (let i = 0; i < 3 + dist * 10; i++) this.dust.emit(p, v3(rr(-0.35, 0.35), rr(0.05, 0.3), rr(-0.35, 0.35)), rr(0.6, 1.2), 0.05, 0.22, 0xc8b48c, 0xd8c9a8, 2.4, 0.05, 0.4 + 0.3 * Math.min(1, dist));
    this.app.sound && this.app.sound.step(dist, f);
  }
  // replay support: hide live shards born inside the replay window, drop replay ones after
  replayBegin(t0) { for (const s of this.shards) if (s.born >= t0) { s.hidden = true; s.obj.visible = false; } this.sparks.clear(); this.streaks.clear(); this.dust.clear(); for (const t of this.trails) t.clear(); }
  replayEnd() {
    this.shards = this.shards.filter((s) => { if (s.replay) { this.app.scene.remove(s.obj); return false; } return true; });
    for (const s of this.shards) if (s.hidden) { s.hidden = false; s.obj.visible = true; }
    for (const t of this.trails) t.clear();
  }
}
