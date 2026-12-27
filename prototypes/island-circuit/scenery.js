// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does a real flight model stay fun when you race it through gates?
// Date: 2026-12-27
// Everything that stands on or floats over the island: the eight gates and their airships, the
// woods, the airfield, the village, the lighthouse, boats, birds and a windsock of real cloth.
'use strict';
(function () {
  const { U, clamp, sat, lerp, smooth, damp } = IC;
  const TAU = Math.PI * 2;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const rnd = IC.rand(4711); // looks only

  // ---- A small modelling kit: every solid thing here is drawn with it and merged per area ------
  // Surface patterns, drawn by the fragment shader from metre-scaled uv (or 0..1 where noted).
  const PLAIN = 0, RIBBED = 1, TILES = 2, PLASTER = 3, PLANKS = 4, WINDOW = 5, HULL = 6, STRIP = 7, STONE = 8,
    CONCRETE = 9, PLATE = 10, LAMP = 11, MESH = 12, ALU = 13, INSIDE = 14, SOCK = 15;
  /** A surface: linear albedo, pattern, roughness, metalness, light 0..1, and whether it stands on the ground. */
  const mat = (c, p, r, m, l, g) => ({ c, p: p || 0, r: r === undefined ? 0.7 : r, m: m || 0, l: l || 0, g: g === undefined ? 1 : g });
  const tint = (m, c) => Object.assign({}, m, { c });
  const lit = (m, l) => Object.assign({}, m, { l });

  const _p = V(), _n = V(), _u = V(), _w = V(), _a = V(), _b = V(), _q = V();
  class Kit {
    constructor() { this.pos = []; this.nrm = []; this.uv = []; this.col = []; this.mat = []; this.aux = []; this.ix = []; this.M = new THREE.Matrix4(); this.stack = []; this.m = mat([0.5, 0.5, 0.5]); this.phase = 0; this.sway = 0; this.thin = 0; }
    /** Enter a local frame: moved to x, y, z and turned by ry, then rx, then rz. */
    push(x, y, z, ry, rx, rz) {
      this.stack.push(this.M.clone());
      this.M.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, 'YXZ')).setPosition(x, y, z)); return this;
    }
    pop() { this.M = this.stack.pop(); return this; }
    vert(p, n, u, v, phase, sway) {
      _p.copy(p).applyMatrix4(this.M); _n.copy(n).transformDirection(this.M);
      this.pos.push(_p.x, _p.y, _p.z); this.nrm.push(_n.x, _n.y, _n.z); this.uv.push(u, v);
      const m = this.m, e = x => Math.round(Math.sqrt(sat(x)) * 255);
      this.col.push(e(m.c[0]), e(m.c[1]), e(m.c[2]), m.p); this.mat.push(Math.round(m.r * 255), Math.round(m.m * 255), Math.round(m.l * 255), m.g * 255);
      this.aux.push(phase === undefined ? this.phase : phase, sway === undefined ? this.sway : sway, this.thin);
      return this.pos.length / 3 - 1;
    }
    /** A flat convex polygon. uv in metres along its first edge, or 0..1 across a quad when unit is set. */
    poly(pts, unit) {
      _u.copy(pts[1]).sub(pts[0]); _w.copy(pts[pts.length - 1]).sub(pts[0]);
      const n = _u.clone().cross(_w); if (n.lengthSq() < 1e-12) n.set(0, 1, 0); n.normalize();
      const ux = _u.clone().normalize(), uy = n.clone().cross(ux), Q = [[0, 0], [1, 0], [1, 1], [0, 1]], first = this.pos.length / 3;
      pts.forEach((p, i) => { _q.copy(p).sub(pts[0]); this.vert(p, n, unit ? Q[i][0] : _q.dot(ux), unit ? Q[i][1] : _q.dot(uy)); });
      for (let i = 2; i < pts.length; i++) this.ix.push(first, first + i - 1, first + i);
      return this;
    }
    box(x0, y0, z0, x1, y1, z1) {
      const c = (x, y, z) => V(x ? x1 : x0, y ? y1 : y0, z ? z1 : z0);
      this.poly([c(0, 0, 1), c(1, 0, 1), c(1, 1, 1), c(0, 1, 1)]).poly([c(1, 0, 0), c(0, 0, 0), c(0, 1, 0), c(1, 1, 0)]);
      this.poly([c(1, 0, 1), c(1, 0, 0), c(1, 1, 0), c(1, 1, 1)]).poly([c(0, 0, 0), c(0, 0, 1), c(0, 1, 1), c(0, 1, 0)]);
      return this.poly([c(0, 1, 1), c(1, 1, 1), c(1, 1, 0), c(0, 1, 0)]).poly([c(0, 0, 0), c(1, 0, 0), c(1, 0, 1), c(0, 0, 1)]);
    }
    /** A convex outline in x, y swept from z0 to z1, with end caps. */
    prism(out, z0, z1, caps, capMat) {
      for (let i = 0; i < out.length; i++) { const a = out[i], b = out[(i + 1) % out.length]; this.poly([V(a[0], a[1], z0), V(a[0], a[1], z1), V(b[0], b[1], z1), V(b[0], b[1], z0)]); }
      if (caps !== false) { const m = this.m; if (capMat) this.m = capMat; this.poly(out.map(a => V(a[0], a[1], z1))).poly(out.map(a => V(a[0], a[1], z0))); this.m = m; }
      return this;
    }
    /** A flat panel with thickness, grown away from its first face. */
    slab(pts, t) {
      const n = pts[1].clone().sub(pts[0]).cross(pts[pts.length - 1].clone().sub(pts[0])).normalize().multiplyScalar(-t), under = pts.map(p => p.clone().add(n));
      this.poly(pts).poly(under);
      for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; this.poly([pts[i], pts[j], under[j], under[i]]); }
      return this;
    }
    /** A round bar or cone from a to b. thin bars are fattened with distance so they never break up. */
    tube(a, b, r0, r1, seg, caps, sa, sb) {
      const ax = b.clone().sub(a), len = ax.length(); if (len < 1e-6) return this; ax.divideScalar(len);
      const s = Math.abs(ax.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), x = s.cross(ax).normalize(), y = ax.clone().cross(x), first = this.pos.length / 3, k = (r0 - r1) / len;
      for (let i = 0; i <= seg; i++) {
        const t = i / seg * TAU; _a.copy(x).multiplyScalar(Math.cos(t)).addScaledVector(y, Math.sin(t)); _b.copy(_a).addScaledVector(ax, k).normalize();
        const u = i / seg * TAU * Math.max(r0, r1);
        this.vert(_q.copy(a).addScaledVector(_a, r0), _b, u, 0, undefined, sa); this.vert(_q.copy(b).addScaledVector(_a, r1), _b, u, len, undefined, sb);
        if (i) { const q = first + i * 2; this.ix.push(q - 2, q, q - 1, q, q + 1, q - 1); }
      }
      if (caps) for (const [c, r] of [[a, r0], [b, r1]]) if (r > 0.01) { const o = []; for (let i = 0; i < seg; i++) { const t = i / seg * TAU; o.push(c.clone().addScaledVector(x, Math.cos(t) * r).addScaledVector(y, Math.sin(t) * r)); } this.poly(o); }
      return this;
    }
    /** Stacked cones around the local y axis: profile is [radius, height] pairs. */
    lathe(prof, seg) { for (let i = 1; i < prof.length; i++) if (Math.abs(prof[i][1] - prof[i - 1][1]) + Math.abs(prof[i][0] - prof[i - 1][0]) > 1e-4) { const y1 = prof[i][1] === prof[i - 1][1] ? prof[i][1] + 1e-3 : prof[i][1]; this.tube(V(0, prof[i - 1][1], 0), V(0, y1, 0), prof[i - 1][0], prof[i][0], seg); } return this; }
    /** A smooth skin over rows of points (fuselages, hulls, sails). closed joins each row's ends. */
    skin(rows, closed, uvFn) {
      const R = rows.length, C = rows[0].length, first = this.pos.length / 3, du = V(), dv = V(), n = V(), mid = V(), mid2 = V();
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        const wrap = closed && (c === 0 || c === C - 1);
        du.copy(rows[r][wrap ? 1 : Math.min(c + 1, C - 1)]).sub(rows[r][wrap ? C - 2 : Math.max(c - 1, 0)]);
        dv.copy(rows[Math.min(r + 1, R - 1)][c]).sub(rows[Math.max(r - 1, 0)][c]); n.copy(du).cross(dv);
        if (n.lengthSq() < 1e-10) { // a pole: point away from the next row
          const o = r === 0 ? 1 : R - 2; mid.set(0, 0, 0); mid2.set(0, 0, 0);
          for (let i = 0; i < C; i++) { mid.add(rows[r][i]); mid2.add(rows[o][i]); }
          n.copy(mid).sub(mid2); const q = rows[o][0].clone().sub(mid2.multiplyScalar(1 / C)), side = rows[o][1].clone().sub(rows[o][0]).cross(rows[clamp(o + (r === 0 ? 1 : -1), 0, R - 1)][0].clone().sub(rows[o][0]));
          if (side.dot(q) * (r === 0 ? 1 : -1) < 0 && r === 0) n.multiplyScalar(1); if (n.lengthSq() < 1e-10) n.set(0, 1, 0);
          // Keep the pole's normal on the same side as its neighbours, whichever way the skin winds.
          du.copy(rows[o][closed ? 1 : Math.min(1, C - 1)]).sub(rows[o][closed ? C - 2 : 0]); dv.copy(rows[Math.min(o + 1, R - 1)][0]).sub(rows[Math.max(o - 1, 0)][0]); du.cross(dv);
          if (du.dot(q) < 0) n.multiplyScalar(-1);
        }
        n.normalize(); const t = uvFn ? uvFn(r / (R - 1), c / (C - 1)) : [c / (C - 1), r / (R - 1)]; this.vert(rows[r][c], n, t[0], t[1]);
      }
      for (let r = 1; r < R; r++) for (let c = 1; c < C; c++) { const q = first + r * C + c; this.ix.push(q - C - 1, q - C, q - 1, q - C, q, q - 1); }
      return this;
    }
    build() {
      const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n), B = a => new THREE.BufferAttribute(new Uint8Array(a), 4, true);
      g.setAttribute('position', F(this.pos, 3)); g.setAttribute('normal', F(this.nrm, 3)); g.setAttribute('uv', F(this.uv, 2));
      g.setAttribute('aCol', B(this.col)); g.setAttribute('aMat', B(this.mat)); g.setAttribute('aAux', F(this.aux, 3));
      g.setIndex(this.ix); g.computeBoundingSphere(); return g;
    }
  }

  // Shared look uniforms of this file.
  const wind = { value: V(2.4, 0, 0.5) }, plateTex = { value: null }, dither = { value: 0 };
  const KIT_VS = /* glsl */`
uniform float uThin; in vec4 aCol, aMat; in vec3 aAux; out vec3 vP, vN, vCol, vL; out vec2 vUv; out vec4 vMat; out float vPhase; flat out int vId;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.); vec3 n = normalize(mat3(modelMatrix) * normal);
  float s = length(modelMatrix[0].xyz), q = modelMatrix[3].x * .013;
  w.xyz += aAux.y * s * vec3(sin(uTime * .31 + q), .35 * sin(uTime * .43 + q), cos(uTime * .27 + q)) * .8; // airships drift on their cables
#ifndef SHADOW_PASS
  if (aAux.z > 0.) w.xyz += n * clamp(distance(w.xyz, uCam) * uThin - aAux.z * s, 0., .5); // thin bars keep about half a pixel
#endif
  vP = w.xyz; vN = n; vL = position; vUv = uv; vCol = aCol.rgb * aCol.rgb; vMat = aMat; vPhase = aAux.x; vId = int(aCol.a * 255. + .5);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
  const KIT_FS = /* glsl */`
in vec3 vP, vN, vCol, vL; in vec2 vUv; in vec4 vMat; in float vPhase; flat in int vId;
uniform vec4 uGate; uniform sampler2D uPlate; uniform float uDither;
void main(){
  vec3 v = uCam - vP; float dist = max(length(v), 1e-3); v /= dist;
  vec3 px = dFdx(vP), py = dFdy(vP), g = cross(px, py); if (dot(g, v) < 0.) g = -g;
  vec3 n = normalize(vN); if (dot(n, g) < 0.) n = -n;           // both faces of every panel are lit
  vec2 ux = dFdx(vUv), uy = dFdy(vUv), fw = abs(ux) + abs(uy) + 1e-6;
  vec3 pa = cross(py, n), pb = cross(n, px), T = pa * ux.x + pb * uy.x, B = pa * ux.y + pb * uy.y;
  float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-18)); T *= im; B *= im;
  vec4 plate = texture(uPlate, vUv);
  vec3 al = vCol, em = vec3(0.), tr = vec3(0.); float ro = vMat.x, me = vMat.y, li = vMat.z, ao = 1.; vec2 dh = vec2(0.);
  float up = vP.y - max(textureLod(uGeoTex, clamp(worldUv(vP.xz), 0., 1.), 0.).g, 0.);
  if (vMat.w > .5){ ao = .5 + .5 * smoothstep(-.2, 2.4, up); al *= mix(vec3(.62, .55, .47), vec3(1.), smoothstep(.1, 1.3, up + .5 * vnoise(vP.xz * 2.))); } // splashed earth
  if (vId == ${PLAIN}) { al *= .9 + .2 * vnoise(vUv * 3.); ro = sat(ro + .15 * (vnoise(vUv * 5.) - .5)); }
  else if (vId == ${RIBBED}) {
    float k = sat(1.3 - fw.x / .15), a = vUv.x * 2. * PI / .3; dh.x = cos(a) * .7 * k; al *= 1. - .3 * k * (.5 - .5 * sin(a));
    float seam = fract(vUv.y / 2.4); al *= 1. - .35 * smoothstep(.03, 0., min(seam, 1. - seam)) * sat(1.4 - fw.y / .1);
    float st = fbm2(vec2(vUv.x * 1.7, vUv.y * .22)); al = mix(al, vec3(.13, .06, .03), smoothstep(.52, .78, st) * .55); al *= .75 + .5 * fbm2(vUv * .4); ro = mix(ro, .85, st * .5);
  } else if (vId == ${TILES}) {
    vec2 q = vUv / vec2(.26, .36), f = fract(q), id = floor(q); float k = sat(1.4 - max(fw.x / .26, fw.y / .36) * 1.4);
    dh = vec2(cos(PI * f.x) * 1.1, .3) * k; al *= mix(1., .55 + .8 * hash12(id + 7.), k) ; al *= 1. - .6 * k * smoothstep(.2, 0., f.y) - .35 * k * smoothstep(.14, 0., min(f.x, 1. - f.x));
    float m = fbm2(vUv * .8 + 3.); al = mix(al * (.7 + .6 * m), vec3(.055, .06, .03), smoothstep(.5, .75, m) * .5);
  } else if (vId == ${PLASTER}) {
    float m = fbm2(vUv * .9 + vL.xz * .1), s = vnoise(vec2(vUv.x * 5., vUv.y * .35)); al *= .74 + .36 * m; al *= 1. - .22 * smoothstep(.55, .95, s); dh = (vec2(vnoise(vUv * 9.), vnoise(vUv * 9. + 40.)) - .5) * .35 * sat(1.3 - fw.x * 9.);
  } else if (vId == ${PLANKS}) {
    float q = vUv.x / .19, f = fract(q), id = floor(q), k = sat(1.4 - fw.x / .12); al *= mix(1., .6 + .75 * hash12(vec2(id, 3.)), k);
    al *= .8 + .4 * vnoise(vec2(vUv.x * 46., vUv.y * 2.3 + id * 9.)); al *= 1. - .75 * k * smoothstep(.1, 0., min(f, 1. - f)); dh.x = (smoothstep(.12, 0., f) - smoothstep(.12, 0., 1. - f)) * -.8 * k;
  } else if (vId == ${WINDOW}) { // uv 0..1 over the pane; two by three lights
    vec2 c = abs(fract(vUv * vec2(2., 3.) + .5) - .5) / vec2(2., 3.), aa = fw * .7; float bar = max(smoothstep(.028 + aa.x, .028 - aa.x, c.x), smoothstep(.02 + aa.y, .02 - aa.y, c.y));
    float cur = smoothstep(.2, .3, abs(vUv.x - .5)) * step(.12, vUv.y); float inside = .55 + .45 * vnoise(vUv * 4. + vL.xz);
    em = vec3(1., .5, .17) * li * 3.4 * mix(inside, .62, cur) * (1. - bar) * (.6 + .5 * vUv.y); al = mix(vec3(.012, .014, .015) + cur * .05, vec3(.42, .4, .36), bar); ro = mix(.06, .5, bar);
  } else if (vId == ${HULL}) { // striped airship cloth: uv.x around, uv.y nose to tail
    float s = abs(fract(vUv.x * 7.) - .5) * 2., aa = fw.x * 14.; vec3 cream = vec3(.62, .54, .4); al = mix(al, cream, smoothstep(.5 - aa, .5 + aa, s));
    float gore = abs(fract(vUv.x * 14. + .5) - .5), ring = abs(fract(vUv.y * 9.) - .5); al *= 1. - .4 * smoothstep(.035, .0, gore) * sat(1.3 - fw.x * 90.) - .25 * smoothstep(.05, 0., ring) * sat(1.3 - fw.y * 50.);
    dh.x = sin(vUv.x * 14. * 2. * PI) * .14 * sat(1.3 - fw.x * 30.); tr = al * .3; al *= .93 + .12 * vnoise(vUv * vec2(60., 14.));
  } else if (vId == ${STRIP}) { // the gate's light: phase runs from its foot, up both sides, to its crown
    float run = exp(-5. * fract(vPhase * 3. - uTime * .95)), cell = abs(fract(vUv.x / .62) - .5), k = mix(.72, smoothstep(.49, .42, cell), sat(1.3 - fw.x / .3));
    em = vec3(1., .36, .035) * uGate.x * mix(.9, .3 + 2.1 * run, uGate.w) * k * 15. + vec3(.85, .92, 1.) * uGate.y * k * 1.3 + vec3(1., .75, .42) * uGate.z * 26.; al = vec3(.12); ro = .25;
  } else if (vId == ${STONE}) {
    vec2 q = vUv / vec2(.62, .3); q.x += .5 * mod(floor(q.y), 2.) + .2 * hash12(vec2(floor(q.y), 1.)); vec2 f = fract(q), id = floor(q); float k = sat(1.4 - max(fw.x / .5, fw.y / .24));
    float e = min(min(f.x, 1. - f.x) * 2.1, min(f.y, 1. - f.y)); al *= mix(1., .62 + .7 * hash12(id), k) * (.75 + .5 * vnoise(vUv * 7.)); al = mix(al, vec3(.3, .27, .22), smoothstep(.09, .03, e) * k * .6);
    dh = vec2(smoothstep(.12, 0., f.x) - smoothstep(.12, 0., 1. - f.x), smoothstep(.16, 0., f.y) - smoothstep(.16, 0., 1. - f.y)) * -.7 * k;
  } else if (vId == ${CONCRETE}) {
    vec2 f = abs(fract(vUv / 4.) - .5) * 4.; float j = smoothstep(1.965, 1.99, max(f.x, f.y)) * sat(1.3 - fw.x / .08); al *= .68 + .55 * fbm2(vUv * .55); al *= 1. - .55 * j; al *= 1. - .35 * smoothstep(.62, .8, fbm2(vUv * .23 + 9.));
  } else if (vId == ${PLATE}) { al = pow(plate.rgb, vec3(2.2)); em = al * (uGate.x * 1.6 + uGate.z * 4.); }
  else if (vId == ${LAMP}) { em = al * li * 40.; al *= .2; }
  else if (vId == ${MESH}) { // chain link, thinning to an even veil far away
    vec2 q = vec2(vUv.x + vUv.y, vUv.x - vUv.y) / .1, f = abs(fract(q) - .5); float w = max(smoothstep(.4, .47, f.x), smoothstep(.4, .47, f.y)), k = sat(1.5 - fw.x / .035);
    if (mix(.24, w, k) < ign(gl_FragCoord.xy + uDither) * .98 + .01) discard;
  } else if (vId == ${ALU}) { al *= .85 + .25 * vnoise(vec2(vUv.x * 30., vUv.y * 1.6)); ro = sat(ro + .2 * (vnoise(vUv * vec2(9., 2.)) - .5)); }
  else if (vId == ${SOCK}) { float s = fract(vUv.y * 2.5), aa = fw.y * 2.5; al = mix(vec3(.55, .13, .02), vec3(.62, .6, .56), smoothstep(.5 - aa, .5 + aa, s) * smoothstep(1., 1. - aa, s)); tr = al * .5; }
  if (vId == ${INSIDE}) { oColor = vec4(al * (.8 + .3 * vnoise(vUv)) * skyIrr(vec3(0., .4, 0.)) * vPhase + em, 1.); return; } // deep in a building: a little sky light only
  n = normalize(n - (T * dh.x + B * dh.y));
  oColor = vec4(litPBR(vP, n, v, al, clamp(ro, .05, 1.), me, ao, tr) + em, 1.);
}`;
  const NO_GATE = { value: new THREE.Vector4(0, 0, 0, 0) };
  const kitMat = (gate, thin) => IC.mat({ name: 'kit', vs: KIT_VS, fs: KIT_FS, side: THREE.DoubleSide, uniforms: { uThin: { value: thin || 0.00034 }, uGate: gate || NO_GATE, uPlate: plateTex, uDither: dither } });
  let theKit, theKitShadow, scene;
  /** Put a finished kit in the world as one mesh, casting a shadow if it should. */
  function place(k, cast, material, shadow) {
    if (!k.ix.length) return null;
    const m = new THREE.Mesh(k.build(), material || theKit); scene.add(m);
    if (cast && !IC.CHEAP && IC.Render && IC.Render.addCaster) IC.Render.addCaster(m, shadow || theKitShadow, false);
    return m;
  }

  // ---- Surfaces (linear albedo) ----------------------------------------------------------------
  const ALUM = mat([0.62, 0.61, 0.58], ALU, 0.34, 1, 0, 0), STEEL = mat([0.2, 0.2, 0.2], PLAIN, 0.45, 0.8), CABLE = mat([0.05, 0.05, 0.05], PLAIN, 0.5, 0.6, 0, 0);
  const WHITE = mat([0.5, 0.48, 0.44], PLAIN, 0.5), DARK = mat([0.02, 0.02, 0.022], PLAIN, 0.6), RUBBER = mat([0.015, 0.015, 0.015], PLAIN, 0.9);
  const GLASS = mat([0.02, 0.02, 0.02], WINDOW, 0.06), ROOF = mat([0.27, 0.105, 0.055], TILES, 0.8), PLAST = mat([0.52, 0.45, 0.34], PLASTER, 0.85), WALL = mat([0.24, 0.2, 0.155], STONE, 0.9);
  const TIMBER = mat([0.12, 0.08, 0.05], PLANKS, 0.85), GREYWOOD = mat([0.17, 0.145, 0.115], PLANKS, 0.9), CONC = mat([0.24, 0.225, 0.2], CONCRETE, 0.9), SHEET = mat([0.27, 0.28, 0.27], RIBBED, 0.55, 0.35), ROOM = mat([0.12, 0.11, 0.1], INSIDE, 0.9);

  /** Glazed window with frame and sill on a wall that faces local +z. */
  function windowAt(k, x, y, z, ry, w, h, light, shutter) {
    k.push(x, y, z, ry); const a = w / 2, f = 0.08; k.m = lit(GLASS, light); k.poly([V(-a, 0, 0.03), V(a, 0, 0.03), V(a, h, 0.03), V(-a, h, 0.03)], true);
    k.m = WHITE; k.box(-a - f, -f, 0, -a, h + f, 0.09).box(a, -f, 0, a + f, h + f, 0.09).box(-a, h, 0, a, h + f, 0.09).box(-a - 0.14, -f - 0.05, 0, a + 0.14, -0.01, 0.17);
    if (shutter) { k.m = tint(TIMBER, shutter); k.box(-a - f - w * 0.48, 0, 0, -a - f - 0.02, h, 0.06).box(a + f + 0.02, 0, 0, a + f + w * 0.48, h, 0.06); }
    k.pop();
  }
  /** Tiled gable roof over a length L (x) by depth W (z) block, eaves at y. */
  function gableRoof(k, L, W, y, rise, over, m) {
    const a = L / 2 + over, b = W / 2 + over, d = rise * over / (W / 2), t = 0.14; k.m = m || ROOF;
    k.slab([V(-a, y - d, b), V(a, y - d, b), V(a, y + rise, 0), V(-a, y + rise, 0)], -t).slab([V(a, y - d, -b), V(-a, y - d, -b), V(-a, y + rise, 0), V(a, y + rise, 0)], -t);
    k.m = tint(m || ROOF, (m || ROOF).c.map(c => c * 0.8)); k.m.p = PLAIN; k.tube(V(-a, y + rise + t, 0), V(a, y + rise + t, 0), 0.15, 0.15, 7, true);
    k.m = STEEL; for (const s of [1, -1]) { k.tube(V(-a, y - d + 0.02, s * (b + 0.06)), V(a, y - d + 0.02, s * (b + 0.06)), 0.065, 0.065, 5, true); k.tube(V(a - over, y - d, s * (b + 0.02)), V(a - over, 0.2, s * (W / 2 + 0.08)), 0.045, 0.045, 5); }
  }
  const WALLS = [[0.52, 0.45, 0.34], [0.5, 0.35, 0.2], [0.55, 0.52, 0.46], [0.46, 0.27, 0.18], [0.5, 0.43, 0.26]], SHUT = [[0.05, 0.1, 0.09], [0.035, 0.06, 0.11], [0.16, 0.045, 0.03], [0.09, 0.1, 0.06]];
  function house(k, w, h, d) {
    const turn = d > w, L = turn ? d : w, W = turn ? w : d, rise = Math.min(h * 0.4, W * 0.42), H = h - rise, sh = SHUT[Math.floor(rnd() * 4)];
    k.push(0, 0, 0, turn ? Math.PI / 2 : 0); k.m = WALL; k.box(-L / 2 - 0.08, -1.6, -W / 2 - 0.08, L / 2 + 0.08, 0.5, W / 2 + 0.08);
    k.m = tint(PLAST, WALLS[Math.floor(rnd() * WALLS.length)]);
    k.poly([V(-L / 2, 0.5, W / 2), V(L / 2, 0.5, W / 2), V(L / 2, H, W / 2), V(-L / 2, H, W / 2)]).poly([V(L / 2, 0.5, -W / 2), V(-L / 2, 0.5, -W / 2), V(-L / 2, H, -W / 2), V(L / 2, H, -W / 2)]);
    for (const s of [1, -1]) k.poly([V(s * L / 2, 0.5, -W / 2), V(s * L / 2, 0.5, W / 2), V(s * L / 2, H, W / 2), V(s * L / 2, h, 0), V(s * L / 2, H, -W / 2)]);
    gableRoof(k, L, W, H, rise, 0.45);
    const floors = H > 4.6 ? 2 : 1, n = Math.max(2, Math.floor(L / 2.7)), glow = () => rnd() < 0.4 ? 0.5 + rnd() * 0.5 : 0;
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
      const x = (i + 0.5) / n * L - L / 2, y = 1.05 + f * (H - 0.9) / floors, wh = Math.min(1.35, H - y - 0.25), door = f === 0 && i === Math.floor(n / 2);
      if (door) { k.m = tint(TIMBER, sh); k.box(x - 0.5, 0.05, W / 2, x + 0.5, 2.2, W / 2 + 0.07); k.m = WALL; k.box(x - 0.85, -0.6, W / 2, x + 0.85, 0.18, W / 2 + 1); k.m = ROOF; k.slab([V(x - 1, 2.45, W / 2 + 1), V(x + 1, 2.45, W / 2 + 1), V(x + 1, 2.95, W / 2), V(x - 1, 2.95, W / 2)], -0.1); k.m = TIMBER; for (const s of [-0.9, 0.9]) k.tube(V(x + s, 2.45, W / 2 + 0.9), V(x + s, 1.7, W / 2), 0.05, 0.05, 4); }
      else windowAt(k, x, y, W / 2, 0, 0.95, wh, glow(), sh);
      windowAt(k, x, y, -W / 2, Math.PI, 0.95, wh, glow(), sh);
    }
    for (const s of [1, -1]) for (let f = 0; f < floors; f++) windowAt(k, s * L / 2, 1.05 + f * (H - 0.9) / floors, W * 0.12 * s, s * Math.PI / 2, 0.9, 1.3, glow(), sh);
    k.m = tint(WALL, [0.2, 0.11, 0.075]); const cx = L * (0.22 + rnd() * 0.12) * (rnd() < 0.5 ? -1 : 1); k.box(cx - 0.4, H, -0.35, cx + 0.4, h + 1, 0.35); k.m = CONC; k.box(cx - 0.5, h + 1, -0.45, cx + 0.5, h + 1.12, 0.45);
    k.m = tint(ROOF, [0.22, 0.09, 0.05]); k.m.p = PLAIN; for (const s of [-0.17, 0.17]) k.push(cx + s, h + 1.12, 0).lathe([[0.12, 0], [0.14, 0.05], [0.1, 0.42], [0.13, 0.46], [0.02, 0.46]], 7).pop();
    k.pop();
  }
  /** Round-headed window or door outline, facing +z. */
  const arch = (x, y, w, h, z) => { const o = [V(x - w / 2, y, z), V(x + w / 2, y, z)]; for (let i = 0; i <= 6; i++) o.push(V(x + Math.cos(i / 6 * Math.PI) * w / 2, y + h - w / 2 + Math.sin(i / 6 * Math.PI) * w / 2, z)); return o; };
  function chapel(k, w, h, d) {
    const turn = w > d, L = turn ? w : d, W = turn ? d : w, t = Math.min(W * 0.52, 4), nave = L - t * 0.7, H = Math.min(h * 0.38, 5.5), rise = W * 0.55; // the nave runs along local z, tower at +z
    k.push(0, 0, 0, turn ? Math.PI / 2 : 0); const zc = -L / 2 + nave / 2; k.push(0, 0, zc, Math.PI / 2);
    k.m = WALL; k.box(-nave / 2, -1.6, -W / 2, nave / 2, H, W / 2); for (const s of [1, -1]) k.poly([V(s * nave / 2, H, -W / 2), V(s * nave / 2, H, W / 2), V(s * nave / 2, H + rise, 0)]); gableRoof(k, nave, W, H, rise, 0.35);
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const x = (i + 0.5) / 4 * nave - nave / 2; k.push(x, 0, s * W / 2, s > 0 ? 0 : Math.PI); k.m = CONC; k.poly(arch(0, H * 0.28, 1.05, H * 0.56, 0.03)); k.m = lit(mat([0.015, 0.017, 0.02], PLAIN, 0.08), 0); k.poly(arch(0, H * 0.31, 0.75, H * 0.48, 0.06)); k.m = WALL; k.box(nave / 8 - 0.3, -0.6, 0, nave / 8 + 0.3, H * 0.8, 0.55); k.pop(); }
    k.pop(); const tz = L / 2 - t / 2, TH = h * 0.62; k.push(0, 0, tz); k.m = WALL; k.box(-t / 2, -1.6, -t / 2, t / 2, TH, t / 2);
    k.m = CONC; for (const y of [TH * 0.62, TH]) k.box(-t / 2 - 0.15, y - 0.14, -t / 2 - 0.15, t / 2 + 0.15, y + 0.12, t / 2 + 0.15);
    for (let i = 0; i < 4; i++) { k.push(0, 0, 0, i * Math.PI / 2); k.m = DARK; k.poly(arch(-t * 0.18, TH * 0.68, t * 0.26, TH * 0.24, t / 2 + 0.03)).poly(arch(t * 0.18, TH * 0.68, t * 0.26, TH * 0.24, t / 2 + 0.03)); k.pop(); }
    k.m = tint(TIMBER, [0.1, 0.045, 0.03]); k.poly(arch(0, 0, 1.5, 2.8, t / 2 + 0.05)); k.m = tint(ROOF, [0.1, 0.1, 0.105]);
    const b = t / 2 + 0.2, top = V(0, h, 0), c = [V(-b, TH + 0.12, b), V(b, TH + 0.12, b), V(b, TH + 0.12, -b), V(-b, TH + 0.12, -b)]; for (let i = 0; i < 4; i++) k.poly([c[i], c[(i + 1) % 4], top]);
    k.m = STEEL; k.thin = 0.04; k.tube(V(0, h - 0.2, 0), V(0, h + 1.5, 0), 0.04, 0.03, 5).tube(V(-0.5, h + 1.1, 0), V(0.55, h + 1.1, 0), 0.03, 0.03, 4); k.thin = 0; k.poly([V(0.2, h + 1.15, 0), V(0.7, h + 1.15, 0), V(0.75, h + 1.5, 0), V(0.35, h + 1.35, 0)]); // a weathervane
    k.pop().pop();
  }
  function barn(k, w, h, d) {
    const turn = w > d, L = turn ? w : d, W = turn ? d : w, a = W / 2, H = h * 0.5, ky = h * 0.82, kx = a * 0.62; k.push(0, 0, 0, turn ? Math.PI / 2 : 0);
    k.m = WALL; k.box(-a - 0.1, -1.6, -L / 2 - 0.1, a + 0.1, 0.6, L / 2 + 0.1); k.m = tint(TIMBER, [0.15, 0.05, 0.033]);
    k.poly([V(a, 0.6, L / 2), V(a, 0.6, -L / 2), V(a, H, -L / 2), V(a, H, L / 2)]).poly([V(-a, 0.6, -L / 2), V(-a, 0.6, L / 2), V(-a, H, L / 2), V(-a, H, -L / 2)]);
    for (const s of [1, -1]) k.poly([V(-a, 0.6, s * L / 2), V(a, 0.6, s * L / 2), V(a, H, s * L / 2), V(kx, ky, s * L / 2), V(0, h, s * L / 2), V(-kx, ky, s * L / 2), V(-a, H, s * L / 2)]);
    k.m = tint(SHEET, [0.17, 0.165, 0.155]); const o = L / 2 + 0.5; for (const s of [1, -1]) { k.slab([V(s * (a + 0.35), H - 0.4, -o * s), V(s * (a + 0.35), H - 0.4, o * s), V(s * kx, ky, o * s), V(s * kx, ky, -o * s)], -0.08); k.slab([V(s * kx, ky, -o * s), V(s * kx, ky, o * s), V(0, h, o * s), V(0, h, -o * s)], -0.08); }
    for (const s of [1, -1]) { k.push(0, 0, s * (L / 2 + 0.03), s > 0 ? 0 : Math.PI); const D = Math.min(1.9, a * 0.5), T = Math.min(3.8, H); k.m = tint(TIMBER, [0.12, 0.04, 0.028]); k.box(-D, 0.1, 0, D, T, 0.07); k.m = WHITE; for (const q of [-1, 0]) { const x0 = q * D, x1 = x0 + D; k.box(x0, 0.1, 0.07, x0 + 0.16, T, 0.12).box(x1 - 0.16, 0.1, 0.07, x1, T, 0.12).box(x0, T - 0.16, 0.07, x1, T, 0.12).box(x0, 0.1, 0.07, x1, 0.26, 0.12); k.tube(V(x0 + 0.1, 0.2, 0.1), V(x1 - 0.1, T - 0.1, 0.1), 0.07, 0.07, 4).tube(V(x1 - 0.1, 0.2, 0.1), V(x0 + 0.1, T - 0.1, 0.1), 0.07, 0.07, 4); } windowAt(k, 0, ky * 0.86, 0, 0, 1.1, 1.1, 0); k.pop(); }
    k.pop();
  }
  const lightTops = []; // lighthouse lamps, for the beam
  function lighthouse(k, w, h, d, b, y) {
    const R = Math.min(w, d) * 0.46, T = h * 0.8, seg = 20, r = q => lerp(R, R * 0.6, Math.pow(q, 0.8)); k.m = WALL; k.lathe([[R * 1.25, -2.5], [R * 1.22, 0.7], [R, 0.9]], seg);
    for (let i = 0; i < 5; i++) { k.m = tint(PLAST, i % 2 ? [0.3, 0.05, 0.03] : [0.58, 0.55, 0.49]); const p = []; for (let j = 0; j <= 3; j++) { const q = (i + j / 3) / 5; p.push([r(q), 0.9 + q * (T - 0.9)]); } k.lathe(p, seg); }
    k.m = tint(TIMBER, [0.05, 0.09, 0.08]); k.poly(arch(0, 0.8, 1.1, 2.3, R + 0.02)); for (let i = 1; i < 4; i++) { const q = i / 4; windowAt(k, Math.sin(i * 1.4) * r(q), 0.9 + q * (T - 0.9), Math.cos(i * 1.4) * r(q) - 0.05, i * 1.4, 0.6, 0.95, i === 2 ? 0.8 : 0); }
    const g = R * 0.92, c = R * 0.45; k.m = CONC; k.lathe([[R * 0.6, T - 0.5], [g, T], [g, T + 0.2], [0.1, T + 0.2]], seg); k.m = STEEL; k.thin = 0.03;
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, a2 = (i + 1) / 16 * TAU, x = Math.cos(a) * g * 0.96, z = Math.sin(a) * g * 0.96, x2 = Math.cos(a2) * g * 0.96, z2 = Math.sin(a2) * g * 0.96; k.tube(V(x, T + 0.2, z), V(x, T + 1.25, z), 0.03, 0.03, 4); for (const u of [0.55, 0.9, 1.25]) k.tube(V(x, T + u, z), V(x2, T + u, z2), 0.022, 0.022, 4); }
    k.thin = 0; k.m = tint(PLAST, [0.55, 0.52, 0.46]); k.lathe([[c, T + 0.2], [c, T + 1]], 12); const y0 = T + 1, y1 = h * 0.93; k.m = STEEL; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, x = Math.cos(a) * c, z = Math.sin(a) * c; k.tube(V(x, y0, z), V(x, y1, z), 0.04, 0.04, 4); }
    k.m = mat([0.55, 0.5, 0.4], PLAIN, 0.1, 0, 0, 0); k.lathe([[0.12, y0], [c * 0.42, y0 + 0.3], [c * 0.5, (y0 + y1) / 2], [c * 0.42, y1 - 0.2], [0.1, y1]], 10); k.m = mat([1, 0.75, 0.42], LAMP, 0.3, 0, 0.55, 0); k.lathe([[0.05, y0 + 0.4], [c * 0.53, (y0 + y1) / 2 - 0.2], [c * 0.53, (y0 + y1) / 2 + 0.2], [0.05, y1 - 0.3]], 8);
    k.m = tint(SHEET, [0.24, 0.045, 0.03]); k.m.p = PLAIN; k.lathe([[c * 1.25, y1], [c * 1.2, y1 + 0.1], [c * 0.85, lerp(y1, h, 0.45)], [c * 0.35, lerp(y1, h, 0.8)], [0.1, h * 0.985], [0.16, h], [0.02, h + 0.2]], 14); k.m = STEEL; k.thin = 0.03; k.tube(V(0, h, 0), V(0, h + 1.6, 0), 0.035, 0.015, 4); k.thin = 0;
    lightTops.push(V(b.x, y + (y0 + y1) / 2, b.z));
  }

  // ---- The airfield ---------------------------------------------------------------------------
  /** A parked light aircraft (high wing, our own shape), nose along -z, wheels at y = 0. */
  function parkedPlane(k, main, trim, inside) {
    const paint = c => inside ? Object.assign(mat(c, INSIDE, 0.5)) : mat(c, PLAIN, 0.3, 0, 0, 0), old = k.phase; if (inside) k.phase = 0.28;
    const S = [[-3.1, 0.06, 0.06, 1.15], [-2.95, 0.3, 0.3, 1.15], [-2.2, 0.46, 0.45, 1.2], [-1.4, 0.52, 0.56, 1.3], [-0.6, 0.55, 0.74, 1.45], [0.6, 0.54, 0.74, 1.46], [1.6, 0.4, 0.5, 1.38], [3.2, 0.2, 0.26, 1.42], [4.4, 0.06, 0.1, 1.5]];
    const rows = S.map(([z, a, b, y]) => { const o = []; for (let i = 0; i <= 14; i++) { const t = i / 14 * TAU, c = Math.cos(t), s = Math.sin(t); o.push(V(Math.sign(c) * Math.pow(Math.abs(c), 0.8) * a, y + Math.sign(s) * Math.pow(Math.abs(s), 0.8) * b, z)); } return o; });
    k.m = paint(main); k.skin(rows, true); const foil = [[-0.75, 0], [-0.6, 0.11], [-0.2, 0.16], [0.3, 0.1], [0.8, 0], [0.2, -0.04], [-0.5, -0.05]];
    const wing = (y, z, half, c0, c1, dih) => { for (const s of [1, -1]) { const st = [[0, c0], [half * 0.55, c0], [half * 0.94, c1], [half, c1 * 0.7]]; k.skin(st.map(([x, c]) => foil.concat([foil[0]]).map(([u, v]) => V(s * x, y + v * c + x * dih, z + u * c))), true); } };
    wing(2.2, -0.35, 4.7, 1, 0.82, 0.02); wing(1.6, 3.95, 1.65, 0.62, 0.45, 0); k.m = paint(trim);
    k.slab([V(0.05, 1.6, 3.2), V(0.05, 1.6, 4.45), V(0.05, 2.75, 4.65), V(0.05, 2.7, 4.15)], 0.1); for (const s of [1, -1]) { k.box(s * 0.53 - 0.012, 1.24, -2, s * 0.53 + 0.012, 1.42, 1.2); k.tube(V(s * 0.45, 0.85, -0.4), V(s * 2.4, 2.2, -0.45), 0.045, 0.045, 5); }
    k.m = inside ? paint([0.02, 0.025, 0.03]) : mat([0.015, 0.02, 0.025], PLAIN, 0.06, 0, 0, 0); k.poly([V(-0.42, 1.72, -1.52), V(0.42, 1.72, -1.52), V(0.44, 2.18, -0.85), V(-0.44, 2.18, -0.85)]); for (const s of [1, -1]) k.poly([V(s * 0.57, 1.62, -1), V(s * 0.57, 1.62, 0.95), V(s * 0.5, 2.1, 0.7), V(s * 0.5, 2.1, -0.75)]);
    k.m = paint([0.03, 0.03, 0.03]); for (const [x, z] of [[-1.1, 0.35], [1.1, 0.35], [0, -2.25]]) { k.tube(V(x - 0.08, 0.24, z), V(x + 0.08, 0.24, z), 0.24, 0.24, 10, true); k.tube(V(x, 0.24, z), V(x * 0.4, 0.95, z), 0.04, 0.05, 5); }
    k.push(0, 1.15, -3.12, 0, 0, 0.5); for (const s of [1, -1]) k.slab([V(0.02, s * 0.1, 0), V(0.11, s * 0.5, -0.02), V(0.05, s * 0.98, 0), V(-0.05, s * 0.98, 0.03), V(-0.09, s * 0.45, 0.05)], 0.02); k.m = paint(trim); k.tube(V(0, 0, 0.1), V(0, 0, -0.3), 0.16, 0.02, 9); k.pop(); k.phase = old;
  }
  function hangar(k, w, h, d, n) { // open front toward local +z
    const a = w / 2, e = h * 0.42, seg = 14, out = [], arc = t => { const q = t * Math.PI; return [Math.cos(q) * -a, e + Math.sin(q) * (h - e)]; };
    for (let i = 0; i <= seg; i++) out.push(arc(i / seg)); const F = d / 2; let run = 0;
    k.m = CONC; k.box(-a - 0.15, -1.6, -F - 0.1, a + 0.15, 0.06, F + 0.4); k.m = SHEET;
    for (const s of [1, -1]) k.poly([V(s * a, 0, s * F), V(s * a, 0, -s * F), V(s * a, e, -s * F), V(s * a, e, s * F)]);
    for (let i = 0; i < seg; i++) { // ribs run up and over: u along the building, v along the arc
      const p = out[i], q = out[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]), f = k.pos.length / 3, nn = j => V(Math.cos(j / seg * Math.PI) * -(h - e), Math.sin(j / seg * Math.PI) * a, 0).normalize();
      k.vert(V(p[0], p[1], F + 0.35), nn(i), 0, run); k.vert(V(p[0], p[1], -F - 0.2), nn(i), d + 0.55, run); k.vert(V(q[0], q[1], -F - 0.2), nn(i + 1), d + 0.55, run + L); k.vert(V(q[0], q[1], F + 0.35), nn(i + 1), 0, run + L); k.ix.push(f, f + 1, f + 2, f, f + 2, f + 3); run += L;
    }
    k.m = tint(STEEL, [0.16, 0.17, 0.17]); for (let j = 0; j <= 5; j++) { const z = lerp(-F, F + 0.28, j / 5); for (let i = 0; i < seg; i++) k.tube(V(out[i][0] * 1.006, out[i][1] + 0.05, z), V(out[i + 1][0] * 1.006, out[i + 1][1] + 0.05, z), 0.09, 0.09, 5); }
    k.m = SHEET; k.poly(out.map(o => V(o[0], o[1], -F)).concat([V(a, 0, -F), V(-a, 0, -F)]));
    const D = a * 0.82, T = Math.min(h * 0.66, e + 2.4), xAt = y => y <= e ? a : a * Math.sqrt(Math.max(0, 1 - sq((y - e) / (h - e)))), xT = xAt(T); // front: gable above, side panels, and doors slid open
    const top = [V(-xT, T, F), V(xT, T, F)]; for (let i = seg; i >= 0; i--) if (out[i][1] > T) top.push(V(out[i][0], out[i][1], F)); k.poly(top);
    for (const s of [1, -1]) { const o = [V(s * a, 0, F), V(s * a, e, F)]; for (let i = 1; i < seg; i++) if (out[i][1] > e && out[i][1] < T && out[i][0] * s > 0) o.push(V(out[i][0], out[i][1], F)); if (s > 0) o.splice(2, o.length, ...o.slice(2).reverse()); o.push(V(s * xT, T, F), V(s * D, T, F), V(s * D, 0, F)); k.poly(o); }
    k.m = tint(SHEET, [0.1, 0.17, 0.18]); for (const s of [1, -1]) for (let i = 0; i < 2; i++) { const x0 = s * (D - 0.4 - i * 0.5), z = F + 0.15 + i * 0.14; k.box(Math.min(x0, x0 + s * a * 0.3), 0.05, z, Math.max(x0, x0 + s * a * 0.3), T - 0.1, z + 0.08); }
    k.m = STEEL; k.box(-a * 1.02, T - 0.08, F + 0.05, a * 1.02, T + 0.14, F + 0.5); k.m = tint(WHITE, [0.55, 0.5, 0.4]); k.box(-1.6, T + 0.35, F + 0.02, 1.6, T + 1.05, F + 0.08);
    k.m = ROOM; const I = 0.25, q = (x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, p0, p1) => { const f = k.pos.length / 3, nn = V(0, 1, 0); k.vert(V(x0, y0, z0), nn, 0, 0, p0); k.vert(V(x1, y1, z1), nn, 4, 0, p0); k.vert(V(x2, y2, z2), nn, 4, 4, p1); k.vert(V(x3, y3, z3), nn, 0, 4, p1); k.ix.push(f, f + 1, f + 2, f, f + 2, f + 3); };
    const A = a - I, B = F - I; q(-A, 0.08, F, A, 0.08, F, A, 0.08, -B, -A, 0.08, -B, 0.75, 0.12); q(-A, 0, -B, A, 0, -B, A, e, -B, -A, e, -B, 0.14, 0.07); for (const s of [1, -1]) q(s * A, 0, F - 0.05, s * A, e, F - 0.05, s * A, e, -B, s * A, 0, -B, 0.5, 0.08);
    const inner = out.map(o => [o[0] * (A / a), o[1] - I]); for (let i = 0; i < seg; i++) q(inner[i][0], inner[i][1], F - 0.05, inner[i + 1][0], inner[i + 1][1], F - 0.05, inner[i + 1][0], inner[i + 1][1], -B, inner[i][0], inner[i][1], -B, 0.4, 0.05); k.poly(inner.map(o => V(o[0], o[1], -B)));
    k.push(n % 2 ? 1.2 : -1.2, 0.09, -F * 0.15, Math.PI + 0.18); parkedPlane(k, [0.4, 0.38, 0.33], [0.05, 0.09, 0.16], true); k.pop();
    k.m = mat([1, 0.62, 0.3], LAMP, 0.4, 0, 0.22, 0); for (const s of [-0.5, 0.5]) k.box(s * a - 0.7, h * 0.72, 0, s * a + 0.7, h * 0.72 + 0.08, 0.25);
  }
  const sq = x => x * x;
  function tower(k, w, h, d) {
    const R = Math.min(w, d) * 0.5, c = R * 0.72, T = h * 0.7, oct = (r, y) => Array.from({ length: 8 }, (_, i) => V(Math.cos((i + 0.5) / 8 * TAU) * r, y, Math.sin((i + 0.5) / 8 * TAU) * r));
    const band = (r0, y0, r1, y1) => { const a = oct(r0, y0), b = oct(r1, y1); for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; k.poly([a[j], a[i], b[i], b[j]]); } }, lid = (r, y) => k.poly(oct(r, y));
    k.m = tint(PLAST, [0.5, 0.47, 0.41]); band(c, -1.6, c * 0.94, T); k.m = tint(PLAST, [0.3, 0.07, 0.035]); band(c * 0.97, T - 1.1, c * 0.965, T - 0.5); k.m = CONC; band(c, T - 0.4, R * 1.12, T); band(R * 1.12, T, R * 1.12, T + 0.22); lid(R * 1.12, T + 0.22);
    for (let i = 0; i < 3; i++) for (const s of [0, 1]) { const a = s * Math.PI + Math.PI / 2; windowAt(k, Math.cos(a) * c * 0.9, 1.6 + i * (T - 3) / 3, Math.sin(a) * c * 0.9, s ? Math.PI : 0, 0.8, 1.3, i === 1 ? 0.7 : 0); } k.m = tint(TIMBER, [0.06, 0.09, 0.1]); k.box(c * 0.87, 0, -0.5, c * 0.95, 2.1, 0.5);
    const y0 = T + 0.22, y1 = y0 + 0.95, y2 = h * 0.93, r0 = R * 0.84, r1 = R * 1.02; k.m = tint(PLAST, [0.5, 0.47, 0.41]); band(r0, y0, r0, y1); const a = oct(r0, y1), b = oct(r1, y2);
    k.m = mat([0.012, 0.02, 0.02], PLAIN, 0.05, 0, 0, 0); for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; k.poly([a[j], a[i], b[i], b[j]]); } k.m = mat([1, 0.6, 0.28], LAMP, 0.5, 0, 0.12, 0); band(r1 * 0.965, y2 - 0.5, r1 * 1.004, y2 - 0.42);
    k.m = tint(WHITE, [0.2, 0.2, 0.19]); for (let i = 0; i < 8; i++) { k.tube(a[i], b[i], 0.07, 0.07, 5); const j = (i + 1) % 8; k.tube(a[i].clone().lerp(a[j], 0.5), b[i].clone().lerp(b[j], 0.5), 0.035, 0.035, 4); }
    k.m = tint(WHITE, [0.45, 0.43, 0.39]); band(r1 * 1.02, y2, r1 * 1.16, y2 + 0.12); band(r1 * 1.16, y2 + 0.12, r1 * 1.12, h - 0.1); lid(r1 * 1.12, h - 0.1); k.m = STEEL; k.box(-0.8, h - 0.1, -0.5, 0.5, h + 0.6, 0.6); k.thin = 0.03;
    const rail = oct(R * 1.08, 0); for (let i = 0; i < 8; i++) { const p = rail[i], q = rail[(i + 1) % 8]; k.tube(V(p.x, T + 0.2, p.z), V(p.x, T + 1.25, p.z), 0.03, 0.03, 4); for (const u of [0.75, 1.25]) k.tube(V(p.x, T + u, p.z), V(q.x, T + u, q.z), 0.025, 0.025, 4); }
    k.tube(V(1, h, 0.4), V(1, h + 4.2, 0.4), 0.05, 0.02, 5).tube(V(-1.1, h, -0.7), V(-1.1, h + 2.8, -0.7), 0.04, 0.02, 5); for (let i = 0; i < 4; i++) k.tube(V(1 - 0.5 + i * 0.05, h + 2 + i * 0.5, 0.4), V(1.5 - i * 0.05, h + 2 + i * 0.5, 0.4), 0.018, 0.018, 4); k.thin = 0;
  }
  function shed(k, w, h, d) {
    k.m = CONC; k.box(-w / 2 - 0.1, -1.6, -d / 2 - 0.1, w / 2 + 0.1, 0.12, d / 2 + 0.1); k.m = GREYWOOD; const f = h * 0.95, b = h * 0.7, a = w / 2, c = d / 2;
    k.poly([V(-a, 0.1, c), V(a, 0.1, c), V(a, f, c), V(-a, f, c)]).poly([V(a, 0.1, -c), V(-a, 0.1, -c), V(-a, b, -c), V(a, b, -c)]); for (const s of [1, -1]) k.poly([V(s * a, 0.1, -c), V(s * a, 0.1, c), V(s * a, f, c), V(s * a, b, -c)]);
    k.m = SHEET; k.slab([V(-a - 0.3, f + 0.12, c + 0.4), V(a + 0.3, f + 0.12, c + 0.4), V(a + 0.3, b - 0.02, -c - 0.3), V(-a - 0.3, b - 0.02, -c - 0.3)], -0.07); k.m = tint(TIMBER, [0.05, 0.09, 0.1]); k.box(-a * 0.55, 0.1, c, -a * 0.55 + 1, 2.05, c + 0.06); windowAt(k, a * 0.4, 1, c, 0, Math.min(1.2, a * 0.6), 0.9, 0.8);
  }
  function wheel(k, x, y, z, r, t) { k.m = RUBBER; k.tube(V(x - t, y, z), V(x + t, y, z), r, r, 12, true); k.m = tint(STEEL, [0.35, 0.35, 0.34]); k.tube(V(x - t - 0.01, y, z), V(x + t + 0.01, y, z), r * 0.55, r * 0.55, 8, true); }
  /** A pick-up or a small tanker, nose along +x of its frame. */
  function truck(k, c, tank) {
    const body = mat(c, PLAIN, 0.32, 0, 0, 0); k.m = body; k.prism([[-2.6, 0.55], [2.35, 0.55], [2.5, 0.8], [2.42, 1.08], [1.25, 1.2], [-2.6, 1.12]], -0.92, 0.92); k.prism([[-0.55, 1.12], [1.32, 1.16], [0.75, 1.86], [0.45, 1.95], [-0.42, 1.95]], -0.82, 0.82);
    k.m = mat([0.012, 0.016, 0.018], PLAIN, 0.06, 0, 0, 0); k.poly([V(1.26, 1.24, -0.72), V(1.26, 1.24, 0.72), V(0.8, 1.83, 0.66), V(0.8, 1.83, -0.66)]); for (const s of [1, -1]) k.poly([V(-0.42, 1.25, s * 0.832), V(1.1, 1.25, s * 0.832), V(0.68, 1.82, s * 0.832), V(-0.34, 1.82, s * 0.832)]);
    k.m = STEEL; k.box(2.4, 0.5, -0.95, 2.56, 0.7, 0.95).box(-2.72, 0.5, -0.92, -2.58, 0.7, 0.92); k.m = mat([0.6, 0.55, 0.45], PLAIN, 0.1, 0.5, 0, 0); for (const s of [1, -1]) k.tube(V(2.4, 0.9, s * 0.66), V(2.49, 0.9, s * 0.66), 0.13, 0.13, 9, true);
    if (tank) { k.m = mat([0.5, 0.48, 0.42], PLAIN, 0.3, 0.2, 0, 0); k.tube(V(-2.5, 1.62, 0), V(-0.75, 1.62, 0), 0.62, 0.62, 16, true); k.m = mat([0.4, 0.06, 0.03], PLAIN, 0.4, 0, 0, 0); k.tube(V(-1.75, 1.62, 0), V(-1.5, 1.62, 0), 0.63, 0.63, 16); }
    else { k.m = DARK; k.poly([V(-2.45, 1.135, -0.8), V(-2.45, 1.135, 0.8), V(-0.6, 1.135, 0.8), V(-0.6, 1.135, -0.8)]); k.m = TIMBER; k.box(-2, 1.12, -0.5, -1.2, 1.6, 0.35); }
    for (const x of [-1.7, 1.6]) for (const s of [1, -1]) { k.push(x, 0, s * 0.86, Math.PI / 2); wheel(k, 0, 0.38, 0, 0.38, 0.13); k.pop(); }
  }

  // ---- Boats (bow toward -z, waterline at y = 0) -------------------------------------------------
  function hull(k, L, B, draft, free, paint, deck) {
    const rows = [], N = 10, M = 10, bw = t => B / 2 * Math.pow(Math.max(0, 1 - Math.pow(t, 2.8)), 0.62) * (0.8 + 0.2 * Math.min(1, t * 3.5)), sheer = t => free * (1 + 0.55 * t * t), z = t => L / 2 - t * L;
    for (let i = 0; i <= N; i++) { const t = i / N, b = Math.max(0.02, bw(t)), y0 = lerp(-draft, sheer(t) * 0.6, Math.pow(t, 7)), o = []; for (let j = 0; j <= M; j++) { const s = j / M * 2 - 1, a = Math.abs(s); o.push(V(Math.sign(s) * b * Math.pow(a, 0.7), lerp(y0, sheer(t), Math.pow(a, 2.1)), z(t) - 0.35 * a * a * t * t * L * 0.12)); } rows.push(o); }
    k.m = paint; k.skin(rows, false, (r, c) => [c * B * 2, r * L]).poly(rows[0].slice(0, M + 1)); k.m = deck; const dy = deck.p === PLANKS ? -0.12 : -0.05;
    k.skin(rows.map(o => [o[0].clone().setY(o[0].y + dy), o[M].clone().setY(o[M].y + dy)]), false, (r, c) => [c * B, r * L]); k.m = tint(TIMBER, [0.13, 0.07, 0.035]); k.m.g = 0; k.thin = 0.04; for (let i = 0; i < N; i++) for (const j of [0, M]) k.tube(rows[i][j], rows[i + 1][j], 0.045, 0.045, 4); k.thin = 0;
  }
  const nog = m => Object.assign({}, m, { g: 0 });
  function fishingBoat(k, c) {
    hull(k, 8.4, 2.9, 0.7, 0.85, mat(c, PLAIN, 0.4, 0, 0, 0), nog(GREYWOOD)); k.m = nog(tint(WHITE, [0.52, 0.5, 0.44]));
    k.push(0, 0, 0, Math.PI / 2); k.prism([[-1.1, 0.78], [0.95, 0.78], [0.6, 2.65], [-1.1, 2.65]], -0.95, 0.95); k.m = nog(tint(SHEET, [0.05, 0.12, 0.13])); k.m.p = PLAIN; k.box(-1.35, 2.65, -1.1, 0.85, 2.77, 1.1); k.m = mat([0.012, 0.016, 0.018], PLAIN, 0.06, 0, 0, 0);
    k.poly([V(0.83, 1.6, -0.75), V(0.83, 1.6, 0.75), V(0.69, 2.4, 0.75), V(0.69, 2.4, -0.75)]); for (const s of [1, -1]) k.poly([V(-0.8, 1.6, s * 0.965), V(0.5, 1.6, s * 0.965), V(0.4, 2.4, s * 0.965), V(-0.8, 2.4, s * 0.965)]); k.pop();
    k.m = nog(STEEL); k.thin = 0.04; k.tube(V(0, 2.7, 0.6), V(0, 5.4, 0.7), 0.05, 0.03, 5).tube(V(0, 5.2, 0.7), V(0, 1.3, -3.9), 0.012, 0.012, 3).tube(V(0, 2.9, 0.7), V(0, 4.2, 3.4), 0.04, 0.03, 5).tube(V(0, 5.2, 0.7), V(0, 4.2, 3.4), 0.012, 0.012, 3); k.thin = 0; k.m = nog(TIMBER); k.box(-0.7, 0.75, 2.2, 0.1, 1.15, 3); k.m = mat([0.45, 0.12, 0.02], PLAIN, 0.6, 0, 0, 0); k.push(0.6, 0.98, 2.7).lathe([[0.02, -0.24], [0.2, -0.12], [0.24, 0], [0.2, 0.14], [0.02, 0.24]], 8).pop();
  }
  function sailBoat(k, c) {
    hull(k, 9.2, 2.7, 0.8, 0.8, mat(c, PLAIN, 0.25, 0, 0, 0), nog(tint(TIMBER, [0.2, 0.13, 0.07]))); k.m = nog(tint(WHITE, [0.5, 0.48, 0.43])); k.push(0, 0, 0, Math.PI / 2); k.prism([[-0.9, 0.75], [2.1, 0.8], [1.6, 1.25], [-0.9, 1.3]], -0.75, 0.75); k.m = mat([0.012, 0.016, 0.018], PLAIN, 0.06, 0, 0, 0); for (const s of [1, -1]) k.box(-0.5, 0.95, Math.min(0, s * 0.76), 1.1, 1.12, Math.max(0, s * 0.76)); k.pop();
    k.m = nog(ALUM); k.thin = 0.05; k.tube(V(0, 0.8, -0.9), V(0, 12.2, -0.75), 0.075, 0.05, 6).tube(V(0, 1.7, -0.8), V(0.55, 1.75, 3.2), 0.055, 0.05, 6); k.m = CABLE; for (const s of [1, -1]) k.tube(V(0, 11.8, -0.75), V(s * 1.2, 0.8, -0.4), 0.012, 0.012, 3); k.tube(V(0, 11.8, -0.75), V(0, 1.1, -4.6), 0.012, 0.012, 3).tube(V(0, 11.9, -0.75), V(0, 0.95, 4.4), 0.012, 0.012, 3); k.thin = 0;
    const sail = (luff0, luff1, clew, belly) => { const rows = []; for (let i = 0; i <= 8; i++) { const v = i / 8, o = []; for (let j = 0; j <= 6; j++) { const u = j / 6, p = luff0.clone().lerp(luff1, v), q = clew.clone().lerp(luff1, v); p.lerp(q, u); p.x += belly * Math.sin(u * Math.PI) * (1 - v) * (0.5 + 0.5 * Math.sin(v * Math.PI + 0.6)) + 0.0; o.push(p); } rows.push(o); } k.skin(rows, false, (r, q) => [q * 3, r * 10]); };
    k.m = mat([0.6, 0.56, 0.48], PLAIN, 0.7, 0, 0, 0); sail(V(0, 1.9, -0.75), V(0, 11.7, -0.68), V(0.55, 1.95, 3.1), 0.8); sail(V(0, 1.3, -4.4), V(0, 10.4, -0.95), V(0.8, 1.6, -0.1), 0.7);
  }
  function rowBoat(k, c) { hull(k, 4, 1.45, 0.25, 0.42, mat(c, PLAIN, 0.5, 0, 0, 0), nog(tint(TIMBER, [0.06, 0.04, 0.025]))); k.m = nog(TIMBER); for (const z of [-0.9, 0.1, 1.1]) k.box(-0.58, 0.36, z, 0.58, 0.42, z + 0.24); k.thin = 0.03; k.tube(V(-0.3, 0.46, -1.3), V(-0.15, 0.48, 1.4), 0.025, 0.025, 4).tube(V(0.25, 0.46, -1.2), V(0.35, 0.48, 1.3), 0.025, 0.025, 4); k.thin = 0; }

  // ---- Gates ----------------------------------------------------------------------------------
  const gates = [], lamps = []; // lamps: every glowing point of the island, drawn in one call
  const lamp = (p, size, c, power, kind, param, gate, phase, dir) => lamps.push(p.x, p.y, p.z, size, c[0], c[1], c[2], power, kind || 0, param || 0, gate || 0, phase || 0, dir ? dir.x : 0, dir ? dir.y : 0, dir ? dir.z : 0);
  function drawPlates() { // eight painted number boards; the figures are our own strokes, not a font
    const D = ['M36 30 L54 16 L54 84', 'M28 34 C28 10 72 10 72 34 C72 52 40 62 28 84 L74 84', 'M30 22 C44 10 70 14 70 32 C70 44 58 49 48 49 C60 49 73 54 73 68 C73 88 42 90 27 76', 'M62 84 L62 16 L24 62 L78 62', 'M70 16 L34 16 L31 48 C44 38 73 42 73 64 C73 88 42 90 27 76', 'M66 18 C40 22 28 44 28 64 C28 90 73 90 73 64 C73 42 38 40 29 60', 'M26 16 L74 16 C58 38 48 60 46 84', 'M50 48 C26 44 28 15 50 15 C72 15 74 44 50 48 C20 52 22 85 50 85 C78 85 80 52 50 48'];
    const s = 256, c = document.createElement('canvas'); c.width = s * 4; c.height = s * 2; const g = c.getContext('2d');
    D.forEach((d, i) => { g.save(); g.translate((i % 4) * s, Math.floor(i / 4) * s); g.fillStyle = '#e9dcbd'; g.fillRect(0, 0, s, s); g.fillStyle = '#d2720f'; g.fillRect(0, 0, s, 20); g.fillRect(0, s - 20, s, 20); g.fillRect(0, 0, 20, s); g.fillRect(s - 20, 0, 20, s);
      g.translate(s * 0.13, s * 0.13); g.scale(s * 0.0074, s * 0.0074); g.lineWidth = 14; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#1d1a17'; g.stroke(new Path2D(d)); g.restore();
      g.fillStyle = 'rgba(70,50,30,0.12)'; for (let j = 0; j < 40; j++) g.fillRect((i % 4) * s + rnd() * s, Math.floor(i / 4) * s + rnd() * s, 1 + rnd() * 2, 8 + rnd() * 40); });
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; plateTex.value = t;
  }
  const APO = 22.95, OUT = 24.5, COS8 = Math.cos(Math.PI / 8); // inner tubes' and spine's distance from the centre; the tubes' inner faces stay outside 22.7
  const corner = (k, apo, z) => { const a = (k + 0.5) / 8 * TAU - Math.PI / 2; return V(Math.cos(a) * apo / COS8, Math.sin(a) * apo / COS8, z); }; // k = 0..7 from the foot, counter-clockwise
  function truss(k, fig) {
    const bays = fig ? 4 : 6, seg = IC.CHEAP ? 4 : 7;
    for (let s = 0; s < 8; s++) {
      const A0 = corner(s, APO, 0.95), A1 = corner(s + 1, APO, 0.95), B0 = corner(s, APO, -0.95), B1 = corner(s + 1, APO, -0.95), C0 = corner(s, OUT, 0), C1 = corner(s + 1, OUT, 0);
      k.m = ALUM; k.thin = 0.15; k.tube(A0, A1, 0.15, 0.15, seg).tube(B0, B1, 0.15, 0.15, seg).tube(C0, C1, 0.19, 0.19, seg);
      for (const p of [A0, B0, C0]) k.push(p.x, p.y, p.z).lathe([[0.05, -0.26], [0.23, -0.14], [0.25, 0.12], [0.05, 0.26]], 7).pop();
      k.thin = 0.055; const L = (a, b, t) => a.clone().lerp(b, t), bar = (a, b) => k.tube(a, b, 0.055, 0.055, 4);
      for (let i = 0; i < bays; i++) { const t0 = i / bays, t1 = (i + 1) / bays, tm = (t0 + t1) / 2, a0 = L(A0, A1, t0), a1 = L(A0, A1, t1), b0 = L(B0, B1, t0), b1 = L(B0, B1, t1), c = L(C0, C1, tm); bar(a0, b0); bar(a0, c); bar(c, a1); bar(b0, c); bar(c, b1); if (!IC.CHEAP && !fig) bar(i % 2 ? a0 : b0, i % 2 ? b1 : a1); }
      // Light strip: a dark channel along both faces of the inner tubes, with the lamps set in it.
      const ph = kk => { const q = ((kk % 8) + 8) % 8; return Math.min(q, 8 - q) / 4; };
      const zs = fig ? 1.5 : 1.13, ws = fig ? 1.15 : 0.5; for (const z of [zs, -zs]) { const n = 4, sg = Math.sign(z); k.thin = 0; k.m = nog(DARK); const p0 = corner(s, APO - 0.12, z - sg * 0.04), p1 = corner(s + 1, APO - 0.12, z - sg * 0.04), q0 = corner(s, APO + ws + 0.1, z - sg * 0.04), q1 = corner(s + 1, APO + ws + 0.1, z - sg * 0.04); k.poly([p0, p1, q1, q0]);
        k.m = mat([0.1, 0.1, 0.1], STRIP, 0.3, 0, 0, 0); const f = k.pos.length / 3, nn = V(0, 0, sg);
        for (let i = 0; i <= n; i++) { const t = i / n, P = ph(s + 0.5) + (ph(s + 1.5) - ph(s + 0.5)) * t, mid = s === 7 || s === 3 ? null : P; const phase = mid === null ? (s === 7 ? Math.abs(t - 0.5) * 0.25 : 1 - Math.abs(t - 0.5) * 0.25) : clamp(s < 3 ? (s + 0.5 + t) / 4 : (7.5 - s - t) / 4, 0, 1);
          k.vert(L(corner(s, APO, z), corner(s + 1, APO, z), t), nn, t * 19, 0, phase); k.vert(L(corner(s, APO + ws, z), corner(s + 1, APO + ws, z), t), nn, t * 19, 0.5, phase); if (i) { const q = f + i * 2; k.ix.push(q - 2, q, q - 1, q, q + 1, q - 1); } }
      }
    }
    k.thin = 0;
  }
  function airship(k, L, R, c, trim) { // nose along -z
    const seg = IC.CHEAP ? 14 : 28, N = IC.CHEAP ? 10 : 20, rows = []; for (let i = 0; i <= N; i++) { const t = i / N, r = R * (t < 0.38 ? Math.sqrt(Math.max(0, 1 - sq((t - 0.38) / 0.38))) : Math.pow(Math.max(0, Math.cos((t - 0.38) / 0.62 * Math.PI / 2)), 0.85)), o = []; for (let j = 0; j <= seg; j++) { const a = j / seg * TAU; o.push(V(Math.cos(a) * r, Math.sin(a) * r, (t - 0.5) * L)); } rows.push(o); }
    k.m = mat(c, HULL, 0.42, 0, 0, 0); k.skin(rows, true, (r, q) => [q, r]);
    k.m = mat(trim, PLAIN, 0.6, 0, 0, 0); for (let i = 0; i < 4; i++) { k.push(0, 0, 0, 0, 0, i * Math.PI / 2 + Math.PI / 4); k.slab([V(-0.06, R * 0.62, L * 0.24), V(-0.06, R * 0.3, L * 0.44), V(-0.06, R * 0.95, L * 0.5), V(-0.06, R * 1.12, L * 0.44), V(-0.06, R * 1.05, L * 0.36)], 0.12); k.pop(); }
    k.m = mat([0.12, 0.07, 0.035], PLANKS, 0.7, 0, 0, 0); const y = -R - 0.75; k.skin([-2.1, -1.6, 0, 1.4, 2].map((z, i) => { const s = [0.1, 0.75, 1, 0.9, 0.3][i], o = []; for (let j = 0; j <= 10; j++) { const a = j / 10 * TAU; o.push(V(Math.cos(a) * 0.6 * s, y + Math.sin(a) * 0.5 * s, z)); } return o; }), true, (r, q) => [r * 4, q * 3]);
    k.m = CABLE; k.thin = 0.03; for (const z of [-1.6, -0.5, 0.6, 1.6]) for (const s of [1, -1]) k.tube(V(s * 0.45, y + 0.3, z), V(s * R * 0.45, -R * 0.86, z * 1.5), 0.03, 0.03, 4); k.thin = 0;
  }
  const flags = { pos: [], anc: [], rad: [], shp: [], ix: [] }; // cloth pennants of one gate
  function pennant(o, a, rad, L, W, ph) { const N = IC.CHEAP ? 8 : 18, f = o.shp.length / 4; for (let i = 0; i <= N; i++) for (const s of [-0.5, 0.5]) { o.pos.push(a.x, a.y, a.z); o.rad.push(rad.x, rad.y, rad.z); o.shp.push(i / N, s * W, L, ph); if (i && s > 0) { const q = f + i * 2; o.ix.push(q - 2, q, q - 1, q, q + 1, q - 1); } } }
  const CLOTH_VS = /* glsl */`
in vec3 aRad; in vec4 aShp; out vec3 vP, vN; out vec3 vS; uniform vec3 uWind;
void main(){ // a strip of cloth streaming from its anchor; it may never blow into the gate's opening
  vec3 a = (modelMatrix * vec4(position, 1.)).xyz, rad = normalize(mat3(modelMatrix) * aRad); float k = length(modelMatrix[0].xyz), s = aShp.x, L = aShp.z * k, sp = length(uWind);
  vec3 d = sp > .1 ? uWind / sp : vec3(1., 0., 0.); float in_ = dot(d, rad); d = normalize(d - rad * min(in_ - .3, 0.)); float droop = 1.6 / (1. + sp * sp * .06);
  vec3 side = normalize(cross(d, vec3(0., 1., 0.)) + vec3(1e-4, 0., 0.)); float f = 9., w = uTime * (3.5 + sp * .5) + aShp.w, A = .07 * L * s;
  float q = f * s - w, wob = sin(q) + .4 * sin(q * 2.3 + 1.7), dw = f * (cos(q) + .92 * cos(q * 2.3 + 1.7));
  vec3 p = a + d * L * s * .95 + side * A * wob - vec3(0., 1., 0.) * droop * L * .3 * s * s; p += rad * max(0., -dot(p - a, rad)) ; // stay outside
  vec3 T = d * L + side * (.07 * L * wob + A * dw) - vec3(0., 1., 0.) * droop * L * .6 * s, up = normalize(vec3(0., 1., 0.) + side * .3 * sin(q * .7));
  p += up * aShp.y * k * mix(1., .35, s); vP = p; vN = normalize(cross(T, up)); vS = vec3(s, aShp.y, L); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
  const CLOTH_FS = /* glsl */`
in vec3 vP, vN; in vec3 vS;
void main(){ vec3 v = normalize(uCam - vP), n = normalize(vN); if (dot(n, v) < 0.) n = -n; float b = fract(vS.x * 3.); vec3 al = b < .5 ? vec3(.62, .23, .025) : vec3(.62, .56, .44); al *= .9 + .2 * vnoise(vec2(vS.x * 90., vS.y * 40.));
  oColor = vec4(litPBR(vP, n, v, al, .75, 0., 1., al * .8), 1.); }`;
  function buildGate(i, cloth, clothShadow, fig) { // fig: the small display copy, with its airships moored lower and no fittings outside it
    const G = IC.gates[i], group = new THREE.Group(), flat = Math.max(Math.hypot(G.dir.x, G.dir.z), 1e-3), pitch = Math.atan2(G.dir.y, flat);
    if (!fig) { group.position.copy(G.pos); group.rotation.y = Math.atan2(-G.dir.x, -G.dir.z); } group.updateMatrixWorld(true); // local -z is the way through
    const st = { value: fig ? new THREE.Vector4(0.18, 0, 0, 1) : new THREE.Vector4(0.12, 0, 0, 0) }, k = new Kit(), P = new THREE.Matrix4().makeRotationX(fig ? 0 : pitch), at = (c, apo, z) => corner(c, apo, z).applyMatrix4(P);
    k.push(0, 0, 0, 0, fig ? 0 : pitch); truss(k, fig);
    k.m = ALUM; k.thin = 0.07; const y = OUT + 3.4; for (const s of [1, -1]) { k.tube(V(s * 2.9, OUT, 0), V(s * 2.9, y + 2.8, 0), 0.1, 0.1, 6, true); k.tube(V(s * 2.9, y + 1.4, 0), V(s * 5.4, OUT, 0), 0.07, 0.07, 5); } k.thin = 0;
    k.m = mat([0.06, 0.06, 0.06], PLAIN, 0.5, 0, 0, 0); k.box(-2.8, y - 2.8, -0.1, 2.8, y + 2.8, 0.1); k.m = mat([0.6, 0.5, 0.35], PLATE, 0.55, 0, 0, 0); // number board, both ways
    for (const s of [1, -1]) { const f = k.pos.length / 3, u0 = (i % 4) / 4 + 0.002, u1 = u0 + 0.246, v1 = 1 - Math.floor(i / 4) / 2 - 0.003, v0 = v1 - 0.494, n = V(0, 0, s); k.vert(V(-2.6 * s, y - 2.6, s * 0.12), n, u0, v0); k.vert(V(2.6 * s, y - 2.6, s * 0.12), n, u1, v0); k.vert(V(2.6 * s, y + 2.6, s * 0.12), n, u1, v1); k.vert(V(-2.6 * s, y + 2.6, s * 0.12), n, u0, v1); k.ix.push(f, f + 1, f + 2, f, f + 2, f + 3); }
    k.pop();
    const ships = fig ? [[-19, 37, 0, 25, 4.7, 0.5], [19, 38, 1.5, 25, 4.7, -0.5], [0, 46, -2, 29, 5.6, 0.25]] : [[-19, 47, 0, 25, 4.7, 0.12], [19, 49, 1.5, 25, 4.7, -0.1], [0, 66, -2, 29, 5.6, 0.02]], reds = [[0.5, 0.17, 0.02], [0.5, 0.17, 0.02], [0.36, 0.045, 0.025]], tops = [[3, 4, 5], [2, 1, 3], [3, 4]]; // corners 3 and 4 are the crown; 0 and 7 the foot
    const tie = [[4, 5], [3, 2], [3, 4]];
    ships.forEach(([x, yy, z, L, R, r], q) => {
      k.push(x, yy, z, r); k.sway = 1; airship(k, L, R, reds[q], [0.3, 0.05, 0.025]); k.sway = 0; k.pop(); k.m = CABLE; k.thin = 0.05;
      for (const c of tie[q]) { const s = at(c, OUT, 0); for (const dz of [-5, 5]) k.tube(s, V(x + Math.sign(s.x) * (q === 2 ? 1.5 : 0), yy - R * 0.93, z + dz), 0.05, 0.05, 4, false, 0, 1); }
      k.thin = 0; pennant(flags, V(x, yy - R * 0.2, z + L * 0.5), V(0, 0.2, 1), 9, 0.9, q * 2.1);
    });
    if (!fig) for (const [c, s] of [[7, -1], [0, 1]]) { // mooring lines from the foot, splayed away from the way through
      const a = at(c, OUT, 0), w = V(s * 58, 0, -26).applyMatrix4(group.matrixWorld), gy = Math.max(0, IC.World.height(w.x, w.z)), b = V(s * 58, gy - G.pos.y, -26); if (a.distanceTo(b) > 460 || b.y > a.y + 6) continue;
      let prev = a; k.m = CABLE; k.thin = 0.05; for (let j = 1; j <= 7; j++) { const t = j / 7, p = a.clone().lerp(b, t); p.y -= Math.min(5, a.distanceTo(b) * 0.05) * 4 * t * (1 - t) * (b.y < -25 ? 1 : 0.4); k.tube(prev, p, 0.05, 0.05, 4); prev = p; } k.thin = 0;
      k.push(b.x, b.y, b.z); if (gy > 0.5) { k.m = CONC; k.lathe([[1.5, -1.5], [1.4, 0.5], [1.1, 0.7], [0.05, 0.72]], 8); } else { k.m = mat([0.5, 0.14, 0.02], PLAIN, 0.4, 0, 0, 0); k.lathe([[0.2, -1], [1.3, -0.35], [1.4, 0.3], [0.5, 0.9], [0.3, 1.9], [0.02, 2]], 12); } k.pop();
    }
    for (const c of [1, 2, 3, 4, 5, 6]) pennant(flags, at(c, OUT + 0.25, 0), corner(c, 1, 0).normalize().applyMatrix4(P), c === 3 || c === 4 ? 12 : 9.5, 1.25, c * 1.7 + i);
    const m = kitMat(st, fig ? 0.0007 : 0), mesh = new THREE.Mesh(k.build(), m), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(flags.pos, 3)); g.setAttribute('aRad', new THREE.Float32BufferAttribute(flags.rad, 3)); g.setAttribute('aShp', new THREE.Float32BufferAttribute(flags.shp, 4)); g.setIndex(flags.ix); g.boundingSphere = new THREE.Sphere(V(0, 25, 0), 75);
    for (const q in flags) flags[q].length = 0; const cl = new THREE.Mesh(g, cloth); mesh.geometry.boundingSphere.radius += 4; group.add(mesh, cl); if (fig) return { group }; scene.add(group); group.updateMatrixWorld(true);
    if (!IC.CHEAP && IC.Render && IC.Render.addCaster) { IC.Render.addCaster(mesh, IC.shadowMat(m), false); IC.Render.addCaster(cl, clothShadow, false); }
    const lm = V(), per = IC.CHEAP ? 3 : 6; for (let c = 0; c < 8; c++) for (let j = 0; j < per; j++) { const t = (j + 0.5) / per; lm.copy(corner(c, APO + 0.25, 0)).lerp(corner(c + 1, APO + 0.25, 0), t); const an = Math.atan2(lm.x, -lm.y); lm.applyMatrix4(P).applyMatrix4(group.matrixWorld); lamp(lm, 1.5, [1, 0.38, 0.04], 1, 2, 0, i, Math.abs(an) / Math.PI); }
    lm.copy(V(0, 66 + 5.9, -2)).applyMatrix4(group.matrixWorld); lamp(lm, 1.2, [1, 0.08, 0.03], 9, 3, 1.7, i, i * 0.37);
    return { group, state: st.value, want: new THREE.Vector4(0.12, 0, 0, 0) };
  }

  // ---- Glowing points and beams (blended scene: they test depth themselves) -----------------------
  const DEPTH = /* glsl */`float sceneZ(){ return viewZ(textureLod(uDepthTex, gl_FragCoord.xy / uRes, 0.).r); }\n`;
  function fxMat(o) { const m = IC.mat(Object.assign({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }, o)); if (!o.over) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; } return m; }
  const gateAt = { value: IC.gates.map(g => g.pos) }, gateU = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, glowU = { value: 1 }, minPx = { value: 3 };
  function lampMesh() {
    const g = new THREE.InstancedBufferGeometry(), b = new THREE.InstancedInterleavedBuffer(new Float32Array(lamps), 15); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iP', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iC', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.setAttribute('iK', new THREE.InterleavedBufferAttribute(b, 4, 8)); g.setAttribute('iD', new THREE.InterleavedBufferAttribute(b, 3, 12)); g.instanceCount = lamps.length / 15;
    const m = new THREE.Mesh(g, fxMat({ name: 'lamps', uniforms: { uGates: gateU, uGateAt: gateAt, uGlow: glowU, uMinPx: minPx }, vs: /* glsl */`
in vec4 iP, iC, iK; in vec3 iD; out vec2 vQ; out vec3 vC; out float vW, vB, vF; uniform vec4 uGates[8]; uniform vec3 uGateAt[8]; uniform float uGlow, uMinPx;
void main(){
  vec3 at = iP.xyz; vF = 0.; if (int(iK.x + .5) == 2) { int gi = int(iK.z + .5); vec3 o = uGateAt[gi]; at = o + (at - o) * mix(1., max(1., distance(uCam, o) * .0316 / (projectionMatrix[1][1] * 23.6)), sat(uGates[gi].x)); } // the next gate's ring of light never shrinks below about 3 percent of the picture's height
  vec3 c = iC.rgb * iC.a, to = uCam - at; float d = max(length(to), .01), px = 2. * d / (projectionMatrix[1][1] * max(uRes.y, 1.)), size = iP.w, least = 1.8; int kind = int(iK.x + .5);
  if (kind == 1) { float ang = degrees(atan(to.y, max(length(to.xz), .01))); c = mix(vec3(1., .035, .015), vec3(1., .86, .62), smoothstep(-.04, .04, ang - iK.y)) * iC.a; least = 2.6; vF = 1.; }
  else if (kind == 2) { vec4 s = uGates[int(iK.z + .5)]; float run = exp(-5. * fract(iK.w * 3. - uTime * .95)); c = vec3(1., .36, .035) * s.x * mix(.8, .35 + 1.9 * run, s.w) * uGlow * 2.6 + vec3(.8, .9, 1.) * s.y * .22 + vec3(1., .7, .35) * s.z * 7.;
    least = mix(1.1, uMinPx, sat(s.x)); size *= .55 + .45 * sat(s.x + s.z); vF = smoothstep(500., 1400., d) * sat(s.x); c = mix(c, vec3(1., .3, .015) * (3.2 + 2.2 * run) * uGlow, vF); }
  else if (kind == 3) c *= smoothstep(.86, .93, sin(2. * PI * (uTime / iK.y + iK.w)));
  if (dot(iD, iD) > .1) c *= smoothstep(.02, .3, dot(to / d, iD));
  float r = max(size, least * px); if (kind != 2 && kind != 1) c *= mix(1., size / r, .55);
  vec4 w = viewMatrix * vec4(at, 1.); w.xy += position.xy * r; vQ = position.xy; vC = c * exp(-d / 14000.); vB = size * .6 + .4 + d * .0015; vW = -w.z; gl_Position = projectionMatrix * w;
  if (dot(c, c) < 1e-5 || d < 2.) gl_Position = vec4(2., 2., 2., 1.);
}`, fs: DEPTH + /* glsl */`
in vec2 vQ; in vec3 vC; in float vW, vB, vF;
void main(){ float q = dot(vQ, vQ); if (q > 1.) discard; float k = 1. - q; float see = sat((sceneZ() - vW) / vB + 1.), cov = min(1., exp(-q * 6.) * 1.7) * k; oColor = vec4(vC * mix(exp(-q * 22.) * 3. + k * k * k * .22, cov, vF) * see, cov * vF * see); }` }));
    m.frustumCulled = false; m.renderOrder = 6; return m;
  }
  const markU = { value: new THREE.Vector4() };
  function marker() { // a faint shaft of light over the next gate, gone by the time you arrive
    const m = new THREE.Mesh(new THREE.BufferGeometry(), fxMat({ name: 'marker', uniforms: { uMark: markU }, vs: /* glsl */`
out vec2 vQ; out float vW, vF; uniform vec4 uMark;
void main(){ vec2 to = uCam.xz - uMark.xz; float d = max(length(to), 1.); vec3 side = vec3(-to.y, 0., to.x) / d; float w = max(2.4, d * .0024);
  vec3 p = vec3(uMark.x, uMark.y + max(26., d * .042 / projectionMatrix[1][1]) + position.y * (260. + d * .12), uMark.z) + side * position.x * w; vQ = position.xy; vF = uMark.w * smoothstep(350., 1100., d); vec4 q = viewMatrix * vec4(p, 1.); vW = -q.z; gl_Position = projectionMatrix * q; if (vF <= .001) gl_Position = vec4(2., 2., 2., 1.); }`, fs: DEPTH + /* glsl */`
in vec2 vQ; in float vW, vF; void main(){ float x = 1. - vQ.x * vQ.x; oColor = vec4(vec3(1., .42, .06) * vF * x * x * sq(1. - vQ.y) * smoothstep(0., .04, vQ.y) * sat((sceneZ() - vW) * .1 + 1.), 0.); }` }));
    m.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); m.geometry.setIndex([0, 1, 2, 0, 2, 3]); m.frustumCulled = false; m.renderOrder = 5; return m;
  }
  const beamU = { value: 0.1 };
  function beam(p) {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), fxMat({ name: 'beam', uniforms: { uAt: { value: p }, uBeam: beamU }, vs: /* glsl */`
out vec2 vQ; out float vW, vF; uniform vec3 uAt;
void main(){ float a = uTime * .55 + (position.z > .5 ? PI : 0.); vec3 ax = vec3(cos(a), 0., sin(a)), p = uAt + ax * position.y * 420.; vec3 to = normalize(uCam - p + 1e-3), s = cross(ax, to); float l = length(s); p += s / max(l, .05) * position.x * mix(.7, 20., position.y);
  vQ = position.xy; vF = smoothstep(.05, .5, l) + 2.5 * pow(sat(dot(ax, normalize(uCam - uAt))), 60.); vec4 q = viewMatrix * vec4(p, 1.); vW = -q.z; gl_Position = projectionMatrix * q; }`, fs: DEPTH + /* glsl */`
in vec2 vQ; in float vW, vF; uniform float uBeam; void main(){ float x = 1. - vQ.x * vQ.x; oColor = vec4(vec3(1., .82, .55) * uBeam * vF * x * x * sq(1. - vQ.y) / (1. + 9. * vQ.y) * 3. * sat((sceneZ() - vW) * .06 + .5), 0.); }` }));
    const v = [], ix = []; for (const s of [0, 1]) for (let i = 0; i <= 8; i++) { const t = i / 8, q = v.length / 3; v.push(-1, t, s, 1, t, s); if (i) ix.push(q - 2, q - 1, q, q, q - 1, q + 1); } m.geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); m.geometry.setIndex(ix); m.geometry.boundingSphere = new THREE.Sphere(p.clone(), 430); m.renderOrder = 4; return m;
  }

  // ---- The woods ------------------------------------------------------------------------------
  const PINE_H = 14, PINE_R = 2.7, LEAF_H = 11, LEAF_R = 4.3; // metres at scale 1
  function leafAtlas() { // left half a pine bough, right half a cluster of leaves; R brightness, G cover, B bark
    const S = IC.CHEAP ? 128 : 512, c = document.createElement('canvas'); c.width = S * 2; c.height = S; const g = c.getContext('2d', { willReadFrequently: false }); g.fillStyle = '#000'; g.fillRect(0, 0, S * 2, S); g.lineCap = 'round';
    const line = (x0, y0, x1, y1, w, r, b) => { g.strokeStyle = `rgb(${Math.round(sat(r) * 255)},255,${b ? 255 : 0})`; g.lineWidth = w * S; g.beginPath(); g.moveTo(x0 * S, y0 * S); g.lineTo(x1 * S, y1 * S); g.stroke(); };
    const needles = (x0, y0, x1, y1, len, base) => { const L = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(L * 150), a = Math.atan2(y1 - y0, x1 - x0); for (let i = 0; i <= n; i++) { const t = i / n, x = lerp(x0, x1, t), y = lerp(y0, y1, t); for (const s of [1, -1]) { const q = a + s * (0.55 + rnd() * 0.5), l = len * (0.65 + rnd() * 0.5) * (1 - 0.45 * t); line(x, y, clamp(x + Math.cos(q) * l, 0, 0.995), y + Math.sin(q) * l, 0.0065, base + rnd() * 0.45, false); } } };
    for (let i = 0; i < 17; i++) for (const s of [1, -1]) { const t = 0.05 + i / 17 * 0.9, L = 0.43 * Math.pow(1 - t, 0.62) * Math.min(1, 0.45 + t * 3) * (0.8 + rnd() * 0.3), a = s * (0.8 - t * 0.25 + rnd() * 0.15), x1 = Math.min(0.99, t + Math.cos(a) * L), y1 = 0.5 + Math.sin(a) * L; line(t, 0.5, x1, y1, 0.006, 0.35, true); needles(t, 0.5, x1, y1, 0.062, 0.22 + rnd() * 0.15); }
    line(0, 0.5, 0.9, 0.5, 0.014, 0.3, true); needles(0.1, 0.5, 0.97, 0.5, 0.075, 0.45);
    const N = 420; for (let i = 0; i < N; i++) { const q = i / N, a = rnd() * TAU, r = 0.44 * Math.sqrt(rnd()) * (0.82 + 0.18 * Math.sin(a * 5 + 1)), x = 1.5 + Math.cos(a) * r, y = 0.5 + Math.sin(a) * r, l = 0.034 + rnd() * 0.018; g.save(); g.translate(x * S, y * S); g.rotate(rnd() * TAU); g.fillStyle = `rgb(${Math.round((0.18 + 0.5 * q + rnd() * 0.3) * 255)},255,0)`; g.beginPath(); g.moveTo(-l * S, 0); g.quadraticCurveTo(0, -l * 0.75 * S, l * S, 0); g.quadraticCurveTo(0, l * 0.75 * S, -l * S, 0); g.fill(); g.restore(); }
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  }
  class TreeKit { // aT: atlas uv (x < 0: -1 inner mass, -2 bark), occlusion, sway
    constructor() { this.p = []; this.n = []; this.t = []; this.a = []; this.ix = []; }
    v(p, n, u, v, ao, sw) { this.p.push(p.x, p.y, p.z); const l = n.length() || 1; this.n.push(n.x / l, n.y / l, n.z / l); this.t.push(u, v, ao, sw); return this.p.length / 3 - 1; }
    cone(a, b, r0, r1, seg, kind, ao0, ao1, H) { const f = this.p.length / 3; for (let i = 0; i <= seg; i++) { const q = i / seg * TAU, n = V(Math.cos(q), 0.25, Math.sin(q)); this.v(V(a.x + Math.cos(q) * r0, a.y, a.z + Math.sin(q) * r0), n, kind, i / seg, ao0, sq(a.y / H)); this.v(V(b.x + Math.cos(q) * r1, b.y, b.z + Math.sin(q) * r1), n, kind, i / seg, ao1, sq(b.y / H)); if (i) { const k = f + i * 2; this.ix.push(k - 2, k - 1, k, k, k - 1, k + 1); } } }
    build() { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(this.t, 4)); g.setAttribute('aAlt', new THREE.Float32BufferAttribute(this.a.length ? this.a : this.p, 3)); g.setIndex(this.ix); return g; }
  }
  function pineGeo(levels, boughs, segs, wide) {
    const k = new TreeKit(), H = PINE_H, r = IC.rand(77); k.cone(V(0, -0.8, 0), V(0, H * 0.93, 0), 0.24, 0.04, segs > 1 ? 6 : 3, -2, 0.5, 0.7, H); k.cone(V(0, H * 0.16, 0), V(0, H * 0.96, 0), PINE_R * 0.42, 0.02, 5, -1, 0.22, 0.6, H);
    for (let l = 0; l < levels; l++) { const t = l / (levels - 1), y = H * lerp(0.13, 0.9, Math.pow(t, 0.92)), n = Math.max(4, Math.round(boughs * (1 - t * 0.35))), R = PINE_R * Math.pow(1 - t * 0.9, 0.8);
      for (let b = 0; b < n; b++) {
        const az = (b + (l % 2) * 0.5 + (r() - 0.5) * 0.45) / n * TAU, L = R * (0.82 + r() * 0.36), W = L * wide * (0.9 + r() * 0.2) + 0.12, roll = (r() - 0.5) * 1.1, dir = V(Math.cos(az), 0, Math.sin(az)), sd = V(-dir.z * Math.cos(roll), Math.sin(roll), dir.x * Math.cos(roll)), y0 = y + (r() - 0.5) * 0.5, f = k.p.length / 3, rise = lerp(-0.12, 0.45, t), dr = lerp(0.42, 0.22, t);
        for (let i = 0; i <= segs; i++) { const s = i / segs, p = V(0, y0 + L * (rise * s - dr * s * s), 0).addScaledVector(dir, L * s); for (const e of [-0.5, 0.5]) { const q = p.clone().addScaledVector(sd, e * W); q.y -= Math.abs(e) * W * 0.18; k.v(q, V(0, 0.62, 0).addScaledVector(dir, 0.35 + s * 0.75).addScaledVector(sd, e * 0.7), s * 0.5, e + 0.5, lerp(0.3, 1, s) * lerp(0.62, 1, t), sq(q.y / H) + s * 0.12); } if (i) { const q = f + i * 2; k.ix.push(q - 2, q - 1, q, q, q - 1, q + 1); } }
      } }
    for (let i = 0; i < 2; i++) { const a = i * Math.PI / 2 + 0.3, d = V(Math.cos(a), 0, Math.sin(a)), f = k.p.length / 3; for (const s of [0, 1]) for (const e of [-0.5, 0.5]) k.v(V(d.x * e * 1.1, H * 0.86 + s * H * 0.16, d.z * e * 1.1), V(d.x * e, 0.7, d.z * e), s * 0.5, e + 0.5, 1, 1); k.ix.push(f, f + 1, f + 2, f + 2, f + 1, f + 3); }
    return k.build();
  }
  function leafGeo(cards, lobesN, size, limbs) {
    const k = new TreeKit(), H = LEAF_H, r = IC.rand(99), cen = V(0, H * 0.58, 0), lobes = [[0, 0.72, 0, 0.27]]; for (let i = 0; i < lobesN; i++) { const a = i / lobesN * TAU + r() * 0.5; lobes.push([Math.cos(a) * 0.2, 0.46 + r() * 0.13 + (i % 2) * 0.1, Math.sin(a) * 0.2, 0.19 + r() * 0.05]); }
    k.cone(V(0, -0.8, 0), V(0.1, H * 0.42, 0.05), 0.34, 0.2, limbs ? 7 : 3, -2, 0.45, 0.45, H); if (limbs) for (let i = 1; i <= Math.min(4, lobesN); i++) { const L = lobes[i]; k.cone(V(0.05, H * 0.24, 0), V(L[0] * H, L[1] * H, L[2] * H), 0.15, 0.06, 4, -2, 0.4, 0.3, H); }
    const tot = lobes.reduce((s, l) => s + l[3] * l[3], 0), nOut = (p, L) => p.clone().sub(cen).multiplyScalar(0.6 / H).add(p.clone().sub(L).multiplyScalar(0.8 / H)).add(V(0, 0.03, 0));
    for (const l of lobes) {
      const C = V(l[0] * H, l[1] * H, l[2] * H), R = l[3] * H, f = k.p.length / 3; // dark inner mass, a squashed octahedron, so light does not pour through
      for (const d of [[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, 1, 0], [0, -1, 0]]) { const p = V(d[0], d[1] * 0.85, d[2]).multiplyScalar(R * 0.74).add(C); k.v(p, nOut(p, C), -1, 0.5, 0.3 + 0.3 * sat((p.y / H - 0.35) * 2), sq(p.y / H)); } for (let i = 0; i < 4; i++) { const a = f + i, b = f + (i + 1) % 4; k.ix.push(a, f + 4, b, a, b, f + 5); }
      const n = Math.max(2, Math.round(cards * l[3] * l[3] / tot)); for (let i = 0; i < n; i++) {
        const y = 1 - (i + 0.5) / n * 1.75, q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + r(), d = V(Math.cos(a) * q, y, Math.sin(a) * q), c = d.clone().multiplyScalar(R * (0.78 + r() * 0.26)).multiply(V(1, 0.88, 1)).add(C), fn = d.clone().add(V(r() - 0.5, r() - 0.2, r() - 0.5).multiplyScalar(1.3)).normalize(), sp = r() * TAU, x = V(0, 1, 0).cross(fn); if (x.lengthSq() < 1e-3) x.set(1, 0, 0); x.normalize(); const z = fn.clone().cross(x), S = size * H * (0.8 + r() * 0.45) * (0.7 + l[3]), u = x.clone().multiplyScalar(Math.cos(sp)).addScaledVector(z, Math.sin(sp)), w = fn.clone().cross(u), g = k.p.length / 3;
        for (const [e, h] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) { const p = c.clone().addScaledVector(u, e * S).addScaledVector(w, h * S); k.v(p, nOut(p, C), 0.75 + e * 0.49, h * 0.98 + 0.5, lerp(0.42, 1, sat((p.distanceTo(cen) / (H * 0.42)) * 0.6 + (p.y / H - 0.35) * 0.7)), sq(p.y / H) + 0.05); } k.ix.push(g, g + 1, g + 2, g, g + 2, g + 3);
      }
    }
    return k.build();
  }
  /** Solid far tree that can take either shape: position is the pine, aAlt the broadleaf. */
  function farGeo(sides, rings) {
    const k = new TreeKit(), Hp = PINE_H, Hl = LEAF_H, P = rings === 2 ? [[0.1, 0.92], [0.5, 0.52]] : [[0.13, 0.9]], L = rings === 2 ? [[0.3, 0.72], [0.66, 0.98]] : [[0.58, 0.98]];
    for (let r = 0; r < rings; r++) for (let i = 0; i < sides; i++) { const a = (i + r * 0.5) / sides * TAU; k.v(V(Math.cos(a) * P[r][1] * PINE_R, P[r][0] * Hp, Math.sin(a) * P[r][1] * PINE_R), V(Math.cos(a), 0.5, Math.sin(a)), -1, 0.5, 0.5 + r * 0.25, 0); k.a.push(Math.cos(a) * L[r][1] * LEAF_R, L[r][0] * Hl, Math.sin(a) * L[r][1] * LEAF_R); }
    const top = k.v(V(0, Hp, 0), V(0, 1, 0), -1, 0.5, 1, 0); k.a.push(0, Hl, 0); for (let i = 0; i < sides; i++) { const j = (i + 1) % sides, o = (rings - 1) * sides; if (rings === 2) k.ix.push(i, sides + i, j, j, sides + i, sides + j); k.ix.push(o + i, top, o + j); }
    if (rings === 1) { const b = k.v(V(0, Hp * 0.04, 0), V(0, -0.2, 0), -1, 0.5, 0.3, 0); k.a.push(0, Hl * 0.16, 0); for (let i = 0; i < sides; i++) k.ix.push(i, (i + 1) % sides, b); }
    return k.build();
  }
  const TREE_VS = /* glsl */`
in vec4 iA, iB, aT; in vec3 aAlt; out vec3 vP, vN; out vec4 vT; flat out vec4 vI; uniform vec4 uRange; uniform vec2 uEnd; uniform vec3 uWind; uniform float uSway;
void main(){ // iA: place and size; iB: yaw, hue, kind, luck. Each level draws only the trees in its own distance band.
  float d = distance(iA.xyz, uCam), lo = 1. - smoothstep(uRange.x, uRange.y, d), hi = 1. - smoothstep(uRange.z, uRange.w, d); vP = vN = vec3(0., 1., 0.); vT = aT; vI = vec4(lo, hi, iB.yz);
  if (hi <= 0. || lo >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float c = cos(iB.x), s = sin(iB.x), gone = 1. - smoothstep(uEnd.x, uEnd.y, d);
#ifdef FAR
  vec3 p = iB.z > .5 ? aAlt : position;
#else
  vec3 p = position;
#endif
  p *= iA.w * vec3(mix(.55, 1., gone) * (.88 + .24 * iB.w), gone * (.9 + .2 * fract(iB.w * 7.3)), mix(.55, 1., gone) * (.88 + .24 * iB.w)); p = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
#ifndef FAR
  float w = length(uWind), g = sin(uTime * 1.1 + dot(iA.xz, vec2(.031, .023))) * .5 + .5; p.xz += uWind.xz * aT.w * uSway * (.35 + g) * .05 * iA.w;
  p += aT.w * uSway * .012 * w * vec3(sin(uTime * 3.1 + p.y * 1.7 + iB.w * 40.), .6 * sin(uTime * 4.3 + p.x * 2.), cos(uTime * 2.7 + p.z * 1.9 + iB.w * 20.));
#endif
  vec3 n = normal; vN = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x); vP = iA.xyz + p; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;
  const TREE_CUT = /* glsl */`
in vec3 vP, vN; in vec4 vT; flat in vec4 vI; uniform sampler2D uLeaf; uniform float uDither;
vec3 leaf(out float solid){ vec2 uv = vec2(max(vT.x, 0.), vT.y); vec2 px = fwidth(uv) * vec2(1024., 512.); vec3 t = texture(uLeaf, uv).rgb; solid = vT.x < 0. ? 1. : 0.; // thin leaves keep their cover as they shrink
  float a = t.g * (1. + max(0., log2(max(max(px.x, px.y), 1e-3))) * .28), h = ign(gl_FragCoord.yx + uDither + 17.); if (solid < .5 && a < .3 + .4 * h) discard; return vec3(sat(t.r / max(t.g, .08)), t.g, sat(t.b / max(t.g, .08))); }`;
  const TREE_FS = TREE_CUT + /* glsl */`
void main(){
#ifdef FAR
  vec3 t = vec3(.3 + .5 * vnoise(vP.xz * 1.3 + vP.y), 1., 0.); float solid = 1.;
#else
  float solid; vec3 t = leaf(solid); if (solid > .5) t = vec3(.45, 1., 0.);
#endif
  float h = ign(gl_FragCoord.xy + uDither); if (h >= vI.y || h < vI.x) discard; // neighbouring levels trade pixels, so none pops
  vec3 v = normalize(uCam - vP), n = normalize(vN + vec3(1e-4)); float hue = vI.z, ao = vT.z;
  vec3 pine = mix(vec3(.02, .036, .015), vec3(.04, .052, .018), hue), broad = mix(mix(vec3(.036, .058, .014), vec3(.075, .083, .019), hue), vec3(.12, .075, .018), smoothstep(.86, 1., hue)), al = mix(pine, broad, step(.5, vI.w));
  vec3 tr = al * vec3(1.9, 2.1, .8) * mix(.55, 1., step(.5, vI.w)); al *= .45 + 1.1 * t.r; float ro = .68;
  if (vT.x < -1.5 || t.b > .5) { al = mix(vec3(.05, .036, .026), vec3(.075, .058, .042), vnoise(vec2(vT.y * 30., vP.y * 2.5))); tr = vec3(0.); ro = .9; } else if (vT.x < 0. && solid > .5) {
#ifndef FAR
    al *= .6; tr *= .25;
#endif
  }
  oColor = vec4(litPBR(vP, n, v, al, ro, 0., ao, tr * ao * (.5 + t.r)), 1.);
}`;
  const FINE = 128, COARSE = 512, NF = IC.SIZE / FINE, NC = IC.SIZE / COARSE, STR = 8;
  const NEARCAP = 3000, MIDCAP = 16000, woods = { n: 0, data: null, start: null, near: [], mid: [], cells: [], range: null, dirty: true };
  const lvl = { near: { value: new THREE.Vector4() }, mid: { value: new THREE.Vector4() }, a: { value: new THREE.Vector4() }, b: { value: new THREE.Vector4() }, end: { value: new THREE.Vector2(3000, 3600) }, sway: { value: 1 } };
  function treeLevels(s) { // metres where each level hands over to the next, for the four quality steps
    const q = clamp(Math.round(s.trees), 0, 3), k = IC.tune.scenery_tree_range, far = [1900, 2600, 3800, 5000][q] * k; let near = [60, 140, 250, 330][q] * k, mid = [300, 480, 800, 1050][q] * k; const split = [900, 1200, 1700, 2200][q] * k;
    if (IC.CHEAP) near = mid = 0; woods.nearR = near; woods.midR = mid; woods.splitR = split; woods.farR = far; const f = 0.84;
    lvl.near.value.set(-2, -1, near * f, near + 1e-3); lvl.mid.value.set(near * f, near + 1e-3, mid * f, mid + 1e-3); if (IC.CHEAP) lvl.a.value.set(-2, -1, split * 0.9, split); else lvl.a.value.set(mid * f, mid, split * 0.9, split); lvl.b.value.set(split * 0.9, split, far, far + 1); lvl.end.value.set(far * 0.8, far); woods.dirty = true;
  }
  function buildWoods() {
    const W = IC.World.trees, step = IC.CHEAP ? 4 : 1; if (!W || !W.count) return; const src = W.data, half = IC.SIZE / 2, cnt = new Uint32Array(NF * NF + 1), key = i => { // coarse cells in order, fine cells in order inside each
      const fx = clamp(Math.floor((src[i * 6] + half) / FINE), 0, NF - 1), fz = clamp(Math.floor((src[i * 6 + 2] + half) / FINE), 0, NF - 1), r = COARSE / FINE; return (Math.floor(fz / r) * NC + Math.floor(fx / r)) * r * r + (fz % r) * r + fx % r; };
    let n = 0; for (let i = 0; i < W.count; i += step) { cnt[key(i) + 1]++; n++; } for (let i = 0; i < NF * NF; i++) cnt[i + 1] += cnt[i]; const fill = cnt.slice(), D = new Float32Array(n * STR), r = IC.rand(31);
    for (let i = 0; i < W.count; i += step) { const o = fill[key(i)]++ * STR, q = i * 6; D[o] = src[q]; D[o + 1] = src[q + 1]; D[o + 2] = src[q + 2]; D[o + 3] = src[q + 3]; D[o + 4] = src[q + 4]; D[o + 5] = r(); D[o + 6] = src[q + 5]; D[o + 7] = r(); }
    woods.n = n; woods.data = D; woods.start = cnt; const leafT = { value: leafAtlas() };
    const make = (name, range, far) => { const m = IC.mat({ name, vs: TREE_VS, fs: TREE_FS, side: THREE.DoubleSide, defines: far ? { FAR: 1 } : {}, uniforms: { uRange: range, uEnd: lvl.end, uWind: wind, uSway: lvl.sway, uLeaf: leafT, uDither: dither } }); return m; };
    const attach = (g, buf) => { g.setAttribute('iA', new THREE.InterleavedBufferAttribute(buf, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(buf, 4, 4)); return g; };
    if (!IC.CHEAP) {
      const mn = make('tree-near', lvl.near), mm = make('tree-mid', lvl.mid), cut = TREE_CUT + '\nvoid main(){ float s; leaf(s); oColor = vec4(1.); }', sn = IC.shadowMat(mn, cut), sm = IC.shadowMat(mm, cut);
      const dyn = (g, cap, m, sh) => { const b = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * STR), STR); b.setUsage(THREE.DynamicDrawUsage); attach(g, b); g.instanceCount = 0; const me = new THREE.Mesh(g, m); me.frustumCulled = false; scene.add(me); if (IC.Render && IC.Render.addCaster) IC.Render.addCaster(me, sh, false); return { b, a: b.array, g, me, n: 0, cap }; };
      woods.near = [dyn(pineGeo(11, 6, 2, 0.8), NEARCAP, mn, sn), dyn(leafGeo(72, 5, 0.31, true), NEARCAP, mn, sn)]; woods.mid = [dyn(pineGeo(4, 5, 1, 1.35), MIDCAP, mm, sm), dyn(leafGeo(13, 2, 0.6, false), MIDCAP, mm, sm)];
    }
    const ga = farGeo(5, 2), gb = farGeo(4, 1), ma = make('tree-far', lvl.a, true), mb = make('tree-dot', lvl.b, true);
    for (let c = 0; c < NC * NC; c++) {
      const a = cnt[c * 16], b = cnt[c * 16 + 16]; if (b <= a) continue; const buf = new THREE.InstancedInterleavedBuffer(D.subarray(a * STR, b * STR), STR); let y0 = 1e9, y1 = -1e9; for (let i = a; i < b; i++) { const y = D[i * STR + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; } y1 += 26;
      const cx = (c % NC + 0.5) * COARSE - half, cz = (Math.floor(c / NC) + 0.5) * COARSE - half, sp = new THREE.Sphere(V(cx, (y0 + y1) / 2, cz), Math.hypot(COARSE * 0.72, (y1 - y0) / 2)), mk = (base, m) => { const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const q of ['position', 'normal', 'aT', 'aAlt']) g.setAttribute(q, base.attributes[q]); attach(g, buf); g.instanceCount = b - a; g.boundingSphere = sp; const me = new THREE.Mesh(g, m); me.matrixAutoUpdate = false; scene.add(me); return me; };
      woods.cells.push({ cx, cz, a: mk(ga, ma), b: mk(gb, mb) });
    }
  }
  const last = { x: 1e9, y: 0, z: 0, fx: 0, fz: 0 }, fwd = V();
  function updateWoods(cam) {
    if (!woods.data) return; const p = cam.position; for (let i = 0; i < woods.cells.length; i++) { // whole cells first: which far shapes can be seen from here
      const c = woods.cells[i], dx = Math.abs(c.cx - p.x), dz = Math.abs(c.cz - p.z), ex = Math.max(0, dx - 256), ez = Math.max(0, dz - 256), lo = Math.sqrt(ex * ex + ez * ez), hi = Math.hypot(dx + 256, dz + 256, p.y); c.a.visible = lo < woods.splitR && hi > woods.midR * 0.84; c.b.visible = lo < woods.farR && hi > woods.splitR * 0.9; }
    if (!woods.near.length) return; cam.getWorldDirection(fwd); const fl = Math.hypot(fwd.x, fwd.z), flat = fl > 0.35, fx = flat ? fwd.x / fl : 0, fz = flat ? fwd.z / fl : 0;
    if (!woods.dirty && sq(p.x - last.x) + sq(p.y - last.y) + sq(p.z - last.z) < 64 && Math.abs(fx - last.fx) + Math.abs(fz - last.fz) < 0.12) return; woods.dirty = false; last.x = p.x; last.y = p.y; last.z = p.z; last.fx = fx; last.fz = fz;
    // Refill the two dynamic levels. Trees behind the eye stay in only as far as their shadows can matter.
    const D = woods.data, S = woods.start, half = IC.SIZE / 2, rN = woods.nearR + 10, rM = woods.midR + 10, n2 = rN * rN, m2 = rM * rM, in2 = sq(Math.max(0, woods.nearR * 0.84 - 10)), keep = 420, wide = -0.1, N = woods.near, M = woods.mid; N[0].n = N[1].n = M[0].n = M[1].n = 0;
    const x0 = Math.max(0, Math.floor((p.x - rM + half) / FINE)), x1 = Math.min(NF - 1, Math.floor((p.x + rM + half) / FINE)), z0 = Math.max(0, Math.floor((p.z - rM + half) / FINE)), z1 = Math.min(NF - 1, Math.floor((p.z + rM + half) / FINE));
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
      const mx = (cx + 0.5) * FINE - half - p.x, mz = (cz + 0.5) * FINE - half - p.z, md = Math.hypot(mx, mz); if (md - 91 > rM || (flat && md > keep + 91 && mx * fx + mz * fz < md * wide)) continue; const c = (Math.floor(cz / 4) * NC + Math.floor(cx / 4)) * 16 + (cz % 4) * 4 + cx % 4;
      for (let i = S[c], e = S[c + 1]; i < e; i++) { const o = i * STR, dx = D[o] - p.x, dy = D[o + 1] - p.y, dz = D[o + 2] - p.z, q = dx * dx + dy * dy + dz * dz; if (q > m2) continue; const k = D[o + 6] > 0.5 ? 1 : 0; if (q < n2) put(N[k], D, o); if (q > in2) put(M[k], D, o); }
    }
    for (let i = 0; i < 2; i++) { flush(N[i]); flush(M[i]); }
  }
  function put(L, D, o) { if (L.n >= L.cap) return; const a = L.a, q = L.n++ * STR; a[q] = D[o]; a[q + 1] = D[o + 1]; a[q + 2] = D[o + 2]; a[q + 3] = D[o + 3]; a[q + 4] = D[o + 4]; a[q + 5] = D[o + 5]; a[q + 6] = D[o + 6]; a[q + 7] = D[o + 7]; }
  function flush(L) { L.g.instanceCount = L.n; L.me.visible = L.n > 0; if (L.n) { L.b.clearUpdateRanges(); L.b.addUpdateRange(0, L.n * STR); L.b.needsUpdate = true; } }

  // ---- Windsock: a cloth tube of point masses held to a hoop, blown by the wind the aircraft feels --
  const RINGS = 8, PTS = 10, SOCK_L = 3.6, sock = { p: new Float32Array(RINGS * PTS * 3), q: new Float32Array(RINGS * PTS * 3), link: null, yaw: 0, acc: 0, mesh: null, at: V(), on: false };
  const ringR = r => lerp(0.46, 0.2, r / (RINGS - 1));
  function sockPose(yaw) { for (let r = 0; r < RINGS; r++) for (let i = 0; i < PTS; i++) { const o = (r * PTS + i) * 3, a = i / PTS * TAU, s = 0.35 + r / (RINGS - 1) * SOCK_L, l = Math.cos(a) * ringR(r), y = Math.sin(a) * ringR(r) - (r / 7) * 0.5; sock.p[o] = Math.cos(yaw) * s - Math.sin(yaw) * l; sock.p[o + 1] = y; sock.p[o + 2] = Math.sin(yaw) * s + Math.cos(yaw) * l; } sock.q.set(sock.p); }
  function buildSock() {
    const R = IC.RUNWAY, x = R.x0 + 330, z = R.z + 34, y = Math.max(IC.World.height(x, z), 0), k = new Kit(); sock.at.set(x, y + 6.4, z); k.push(x, y, z); k.m = CONC; k.lathe([[0.7, -0.6], [0.65, 0.2], [0.05, 0.22]], 10); k.thin = 0.05;
    for (let i = 0; i < 5; i++) { k.m = i % 2 ? mat([0.5, 0.12, 0.02], PLAIN, 0.5) : WHITE; k.tube(V(0, 0.2 + i * 1.28, 0), V(0, 0.2 + (i + 1) * 1.28, 0), 0.075 - i * 0.006, 0.069 - i * 0.006, 8); } k.pop(); place(k, true);
    const link = [], add = (a, b, w) => { const A = a * 3, B = b * 3; link.push(a, b, Math.hypot(sock.p[A] - sock.p[B], sock.p[A + 1] - sock.p[B + 1], sock.p[A + 2] - sock.p[B + 2]), w); }; sockPose(0); // cloth threads: around, along and across
    for (let r = 0; r < RINGS; r++) for (let i = 0; i < PTS; i++) { const a = r * PTS + i, b = r * PTS + (i + 1) % PTS; if (r) add(a, b, 1); if (r < RINGS - 1) { add(a, a + PTS, 1); add(a, b + PTS, 0.4); add(b, a + PTS, 0.4); } if (r && i < PTS / 2) add(a, a + PTS / 2, 0.06); if (r < RINGS - 2) add(a, a + 2 * PTS, 0.12); } sock.link = new Float32Array(link);
    const s = new Kit(); s.m = mat([0.55, 0.13, 0.02], SOCK, 0.75, 0, 0, 0); s.skin(Array.from({ length: RINGS }, (_, r) => Array.from({ length: PTS + 1 }, (_, i) => { const o = (r * PTS + i % PTS) * 3; return V(sock.p[o], sock.p[o + 1], sock.p[o + 2]); })), true);
    sock.mesh = place(s, true); sock.mesh.position.copy(sock.at); sock.mesh.geometry.boundingSphere = new THREE.Sphere(V(0, 0, 0), 5); sock.mesh.geometry.attributes.position.setUsage(THREE.DynamicDrawUsage); sock.mesh.geometry.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    const h = new Kit(); h.m = STEEL; h.thin = 0.03; for (let i = 0; i < PTS; i++) { const a = i / PTS * TAU, b = (i + 1) / PTS * TAU; h.tube(V(0.35, Math.sin(a) * 0.47, Math.cos(a) * 0.47), V(0.35, Math.sin(b) * 0.47, Math.cos(b) * 0.47), 0.022, 0.022, 5); } h.tube(V(0, 0.4, 0), V(0.35, 0.47, 0), 0.025, 0.025, 5).tube(V(0, -0.2, 0), V(0.35, -0.47, 0), 0.025, 0.025, 5); sock.hoop = place(h, false); sock.hoop.position.copy(sock.at); sockShape();
  }
  function sockStep(h, W, t) {
    const P = sock.p, Q = sock.q, w = Math.hypot(W.x, W.z), gust = 1 + 0.22 * Math.sin(t * 2.3) + 0.12 * Math.sin(t * 5.1 + 1), wx = W.x * gust + 0.12 * w * Math.sin(t * 3.7) * -W.z / (w + 0.1), wz = W.z * gust + 0.12 * w * Math.sin(t * 3.7) * W.x / (w + 0.1);
    let dy = Math.atan2(W.z, W.x) - sock.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); sock.yaw += dy * (1 - Math.exp(-h * (0.4 + w * 0.35))); const cy = Math.cos(sock.yaw), sy = Math.sin(sock.yaw);
    for (let i = 0; i < PTS; i++) { const a = i / PTS * TAU, l = Math.cos(a) * ringR(0), o = i * 3; P[o] = Q[o] = cy * 0.35 - sy * l; P[o + 1] = Q[o + 1] = Math.sin(a) * ringR(0); P[o + 2] = Q[o + 2] = sy * 0.35 + cy * l; }
    for (let r = 1; r < RINGS; r++) { let cx = 0, cyy = 0, cz = 0; for (let i = 0; i < PTS; i++) { const o = (r * PTS + i) * 3; cx += P[o]; cyy += P[o + 1]; cz += P[o + 2]; } cx /= PTS; cyy /= PTS; cz /= PTS;
      for (let i = 0; i < PTS; i++) {
        const o = (r * PTS + i) * 3, vx = (P[o] - Q[o]) / h, vy = (P[o + 1] - Q[o + 1]) / h, vz = (P[o + 2] - Q[o + 2]) / h, ox = P[o] - cx, oy = P[o + 1] - cyy, oz = P[o + 2] - cz, ol = Math.hypot(ox, oy, oz) + 1e-4, nx = ox / ol, ny = oy / ol, nz = oz / ol, rx = wx - vx, ry = -vy, rz = wz - vz, sp = Math.hypot(rx, ry, rz), vn = rx * nx + ry * ny + rz * nz;
        const push = 1.6 * vn * Math.abs(vn), skin = 0.32 * sp, air = 0.35 * w * w * (ol < ringR(r) * 1.05 ? 1 : 0), f = (a, m) => clamp(a, -m, m); // pressure on the cloth, drag along it, and the air that fills it
        const ax = f(push * nx + skin * rx + air * nx, 260), ay = f(push * ny + skin * ry + air * ny - 9.8, 260), az = f(push * nz + skin * rz + air * nz, 260); Q[o] = P[o]; Q[o + 1] = P[o + 1]; Q[o + 2] = P[o + 2]; P[o] += vx * h * 0.992 + ax * h * h; P[o + 1] += vy * h * 0.992 + ay * h * h; P[o + 2] += vz * h * 0.992 + az * h * h;
      } }
    const L = sock.link; for (let it = 0; it < 5; it++) for (let j = 0; j < L.length; j += 4) { const a = L[j], b = L[j + 1], A = a * 3, B = b * 3, x = P[B] - P[A], y = P[B + 1] - P[A + 1], z = P[B + 2] - P[A + 2], d = Math.sqrt(x * x + y * y + z * z) + 1e-6, wa = a < PTS ? 0 : 1, wb = b < PTS ? 0 : 1; if (!(wa + wb)) continue; const k = (d - L[j + 2]) / d * L[j + 3] / (wa + wb); P[A] += x * k * wa; P[A + 1] += y * k * wa; P[A + 2] += z * k * wa; P[B] -= x * k * wb; P[B + 1] -= y * k * wb; P[B + 2] -= z * k * wb; }
    if (!isFinite(P[PTS * 3 * 7] + P[PTS * 3 * 4 + 1])) sockPose(sock.yaw);
  }
  function sockShape() {
    const P = sock.p, g = sock.mesh.geometry, X = g.attributes.position.array, N = g.attributes.normal.array, id = (r, i) => (r * PTS + (i + PTS) % PTS) * 3; for (let r = 0; r < RINGS; r++) for (let i = 0; i <= PTS; i++) {
      const o = (r * (PTS + 1) + i) * 3, a = id(r, i), l = id(r, i - 1), q = id(r, i + 1), u = id(Math.max(0, r - 1), i), d = id(Math.min(RINGS - 1, r + 1), i), x1 = P[q] - P[l], y1 = P[q + 1] - P[l + 1], z1 = P[q + 2] - P[l + 2], x2 = P[d] - P[u], y2 = P[d + 1] - P[u + 1], z2 = P[d + 2] - P[u + 2], nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2, n = Math.sqrt(nx * nx + ny * ny + nz * nz) + 1e-9; X[o] = P[a]; X[o + 1] = P[a + 1]; X[o + 2] = P[a + 2]; N[o] = nx / n; N[o + 1] = ny / n; N[o + 2] = nz / n; }
    g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; sock.hoop.rotation.y = -sock.yaw;
  }

  // ---- Airfield fittings ------------------------------------------------------------------------
  const gnd = (x, z) => Math.max(IC.World.height(x, z), 0);
  function runwayLights() {
    const R = IC.RUNWAY, k = new Kit(), n = IC.CHEAP ? 9 : 18, fix = (x, z, c) => { const y = gnd(x, z); k.push(x, y, z); k.m = STEEL; k.lathe([[0.16, -0.1], [0.14, 0.05], [0.05, 0.08], [0.05, 0.3]], 7); k.m = mat(c, LAMP, 0.3, 0, 0.2, 0); k.lathe([[0.05, 0.3], [0.11, 0.33], [0.1, 0.45], [0.02, 0.5]], 7); k.pop(); return V(x, y + 0.42, z); };
    for (let i = 0; i <= n; i++) for (const s of [1, -1]) lamp(fix(lerp(R.x0, R.x1, i / n), R.z + s * (R.width / 2 + 1.4), [1, 0.75, 0.42]), 0.5, [1, 0.66, 0.3], 3);
    for (let i = 0; i < 9; i++) { const z = R.z + lerp(-R.width / 2, R.width / 2, i / 8); lamp(fix(R.x0 - 2.5, z, [0.05, 1, 0.3]), 0.5, [0.03, 1, 0.22], 2.5, 0, 0, 0, 0, V(-1, 0, 0)); lamp(fix(R.x1 + 2.5, z, [1, 0.05, 0.03]), 0.5, [1, 0.03, 0.015], 2.5, 0, 0, 0, 0, V(-1, 0, 0)); }
    const gp = IC.tune.scenery_papi_angle; // four units left of the touchdown zone; the one nearest the runway is set steepest
    [0.5, 1 / 6, -1 / 6, -0.5].forEach((off, i) => { const x = R.x0 + 108, z = R.z - R.width / 2 - 13 - i * 7, y = gnd(x, z); k.push(x, y, z); k.m = CONC; k.box(-0.9, -0.5, -0.8, 0.9, 0.06, 0.8); k.m = mat([0.5, 0.15, 0.02], PLAIN, 0.5); k.prism([[-0.75, 0.45], [0.7, 0.45], [0.7, 0.85], [-0.55, 0.95], [-0.8, 0.9]], -0.62, 0.62); k.m = STEEL; for (const u of [-0.5, 0.5]) for (const v of [-0.45, 0.45]) k.tube(V(u, 0, v), V(u, 0.47, v), 0.03, 0.03, 5); k.m = mat([0.02, 0.02, 0.02], PLAIN, 0.05, 0, 0, 0); for (const v of [-0.3, 0.3]) k.tube(V(-0.74, 0.68, v), V(-0.82, 0.68, v), 0.17, 0.17, 10, true); k.pop(); lamp(V(x - 0.85, y + 0.68, z), 0.6, [1, 1, 1], 6, 1, gp + off, 0, 0, V(-1, 0, 0)); });
    place(k, false);
  }
  /** Wire fence along a line of ground points. */
  function fence(k, pts) { const top = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.round(a.distanceTo(b) / 4)); for (let j = 0; j <= n; j++) { if (i && !j) continue; const p = a.clone().lerp(b, j / n); p.y = gnd(p.x, p.z); top.push(p); } }
    top.forEach((p, i) => { k.thin = 0.04; k.m = STEEL; k.tube(V(p.x, p.y - 0.3, p.z), V(p.x, p.y + 1.95, p.z), 0.04, 0.04, 5); if (!i) return; const a = top[i - 1], h = 1.85; k.tube(V(a.x, a.y + h, a.z), V(p.x, p.y + h, p.z), 0.025, 0.025, 4); k.thin = 0; k.m = mat([0.25, 0.25, 0.24], MESH, 0.4, 0.9, 0, 0); k.poly([V(a.x, a.y + 0.05, a.z), V(p.x, p.y + 0.05, p.z), V(p.x, p.y + h, p.z), V(a.x, a.y + h, a.z)]); }); k.thin = 0; }
  function apron(k, b, f, w, len) { // concrete laid over the ground in front of a hangar
    const s = V(-f.z, 0, f.x), nx = 6, nz = 6, rows = []; for (let j = 0; j <= nz; j++) { const o = []; for (let i = 0; i <= nx; i++) { const p = V(b.x, 0, b.z).addScaledVector(s, (i / nx - 0.5) * w).addScaledVector(f, b.d / 2 + 0.2 + j / nz * len); p.y = gnd(p.x, p.z) + 0.07; o.push(p); } rows.push(o); } k.m = nog(CONC); k.thin = 0.07; k.skin(rows, false, (r, c) => [c * w, r * len]); k.thin = 0; }
  const local = (b, x, z, y) => { const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0); return V(b.x + c * x + s * z, y || 0, b.z - s * x + c * z); }; // same turn as a mesh's rotation.y
  function buildings() {
    const area = {}, list = IC.World.buildings || [], get = b => { const q = Math.round(b.x / 900) + ',' + Math.round(b.z / 900); return area[q] || (area[q] = new Kit()); }, R = IC.RUNWAY; let hn = 0; const field = [];
    for (const b of list) {
      const k = get(b); let lo = 1e9, hi = -1e9; for (const sx of [-0.5, 0, 0.5]) for (const sz of [-0.5, 0, 0.5]) { const p = local(b, sx * b.w, sz * b.d), y = IC.World.height(p.x, p.z); lo = Math.min(lo, y); hi = Math.max(hi, y); } const y = b.kind === 'pier' ? b.y : lerp(lo, hi, 0.35);
      let turn = 0; if (b.kind === 'hangar' || b.kind === 'tower' || b.kind === 'shed') { const p = local(b, 0, 1); if ((p.z - b.z) * (R.z - b.z) < 0) turn = Math.PI; field.push(b); } // fronts look at the runway
      k.push(b.x, y, b.z, (b.rot || 0) + turn);
      if (b.kind === 'hangar') hangar(k, b.w, b.h, b.d, hn++); else if (b.kind === 'tower') tower(k, b.w, b.h, b.d); else if (b.kind === 'shed') shed(k, b.w, b.h, b.d); else if (b.kind === 'house') house(k, b.w, b.h, b.d); else if (b.kind === 'barn') barn(k, b.w, b.h, b.d); else if (b.kind === 'chapel') chapel(k, b.w, b.h, b.d); else if (b.kind === 'lighthouse') lighthouse(k, b.w, b.h, b.d, b, y);
      k.pop(); if (b.kind === 'pier') pier(k, b);
    }
    const hs = field.filter(b => b.kind === 'hangar'), k = new Kit(); hs.forEach((b, i) => {
      const side = Math.sign(R.z - b.z) || 1, f = local(b, 0, 1).sub(V(b.x, 0, b.z)); if (f.z * side < 0) f.negate(); const len = clamp(Math.abs(R.z - b.z) - b.d / 2 - R.width / 2 - 8, 6, 30), s = V(-f.z, 0, f.x), at = (u, v) => { const p = V(b.x, 0, b.z).addScaledVector(s, u).addScaledVector(f, b.d / 2 + v); p.y = gnd(p.x, p.z) + 0.08; return p; }, yaw = Math.atan2(-f.x, -f.z);
      apron(k, b, f, b.w + 8, len); if (len > 11) { const p = at(i % 2 ? -b.w * 0.18 : b.w * 0.2, 7); k.push(p.x, p.y, p.z, yaw + (i % 2 ? -0.35 : 0.3)); parkedPlane(k, i % 2 ? [0.42, 0.33, 0.1] : [0.5, 0.48, 0.43], i % 2 ? [0.03, 0.05, 0.05] : [0.04, 0.12, 0.17]); k.pop(); }
      if (i === 0) { const u = b.w / 2 + 6.5, p = at(u, 0.5), q = at(u, -4); k.push(p.x, p.y, p.z, yaw); // fuel pump under a small lamp, and its tank
        k.m = CONC; k.box(-1.6, -0.5, -1, 1.6, 0.14, 1); k.m = mat([0.45, 0.07, 0.03], PLAIN, 0.35); k.prism([[-0.4, 0.14], [0.4, 0.14], [0.4, 1.5], [0.3, 1.72], [-0.3, 1.72], [-0.4, 1.5]], -0.26, 0.26); k.m = WHITE; k.box(-0.28, 1, -0.28, 0.28, 1.42, 0.28); k.m = RUBBER; let pr = V(0.42, 1.2, 0); for (let j = 1; j <= 7; j++) { const t = j / 7, n = V(0.42 + Math.sin(t * Math.PI) * 0.42, 1.2 - Math.sin(t * Math.PI) * 0.75 + t * 0.1, 0.05); k.tube(pr, n, 0.025, 0.025, 5); pr = n; } k.m = STEEL; k.thin = 0.05; k.tube(V(-1.3, 0, 0), V(-1.3, 4, 0), 0.06, 0.05, 6).tube(V(-1.3, 4, 0), V(-0.4, 4.2, 0), 0.04, 0.04, 5); k.thin = 0; k.m = mat([1, 0.65, 0.32], LAMP, 0.4, 0, 0.6, 0); k.push(-0.35, 4.12, 0).lathe([[0.26, 0], [0.2, 0.08], [0.02, 0.1]], 8).pop(); k.pop();
        lamp(V(p.x, p.y + 4, p.z), 0.8, [1, 0.62, 0.28], 3); k.push(q.x, q.y, q.z, yaw + Math.PI / 2); k.m = CONC; for (const v of [-1.3, 1.3]) k.box(v - 0.2, -0.4, -0.9, v + 0.2, 0.7, 0.9); k.m = mat([0.5, 0.48, 0.43], PLAIN, 0.4, 0.1, 0, 0); k.tube(V(-2.1, 1.5, 0), V(2.1, 1.5, 0), 1, 1, 18, true).tube(V(2.1, 1.5, 0), V(2.35, 1.5, 0), 1, 0.6, 18, true).tube(V(-2.1, 1.5, 0), V(-2.35, 1.5, 0), 1, 0.6, 18, true); k.pop(); }
      const p = at(-b.w / 2 - 3.2, 2 + i * 2); k.push(p.x, p.y, p.z, yaw + 1.2 + i); truck(k, [[0.06, 0.13, 0.13], [0.42, 0.36, 0.24], [0.3, 0.05, 0.03]][i % 3], i % 2 === 1); k.pop();
    });
    if (field.length) { // the fence closes the back of the field, clear of every building
      let x0 = 1e9, x1 = -1e9, far = 0; const side = Math.sign(field[0].z - R.z) || 1; for (const b of field) { const r = Math.hypot(b.w, b.d) / 2; x0 = Math.min(x0, b.x - r); x1 = Math.max(x1, b.x + r); far = Math.max(far, Math.abs(b.z - R.z) + r); } const z = R.z + side * (far + 9), zf = R.z + side * Math.max(R.width / 2 + 14, 32); fence(k, [V(x0 - 22, 0, zf), V(x0 - 22, 0, z), V(x1 + 22, 0, z), V(x1 + 22, 0, zf)]);
      const t = field.find(b => b.kind === 'tower'); if (t) lamp(V(t.x, gnd(t.x, t.z) + t.h + 1.2, t.z), 1.3, [0.5, 1, 0.7], 12, 3, 2.6);
    }
    place(k, true); for (const q in area) place(area[q], true);
  }
  const moored = [];
  function pier(k, b) { // a planked deck on piles; its long side runs out to sea
    const along = b.d >= b.w, L = along ? b.d : b.w, W = Math.min(along ? b.w : b.d, 7), rot = (b.rot || 0) + (along ? 0 : Math.PI / 2), o = Object.assign({}, b, { rot }), e = local(o, 0, L / 2), e2 = local(o, 0, -L / 2), flip = IC.World.height(e.x, e.z) > IC.World.height(e2.x, e2.z), top = clamp(b.y + b.h, 1.2, 3); // deck height above the sea
    k.push(b.x, top, b.z, rot + (flip ? Math.PI : 0)); k.push(0, 0, 0, Math.PI / 2); k.m = GREYWOOD; k.m = nog(GREYWOOD); k.slab([V(-L / 2, 0, W / 2), V(L / 2, 0, W / 2), V(L / 2, 0, -W / 2), V(-L / 2, 0, -W / 2)], 0.12); k.pop(); k.m = nog(TIMBER); for (const s of [1, -1]) k.box(s * W * 0.42 - 0.12, -0.42, -L / 2, s * W * 0.42 + 0.12, -0.12, L / 2);
    const n = Math.max(3, Math.round(L / 4.5)); for (let i = 0; i <= n; i++) for (const s of [1, -1]) { const z = lerp(-L / 2 + 0.3, L / 2 - 0.3, i / n), up = i % 2 ? 0.1 : 1.05; k.m = nog(TIMBER); k.tube(V(s * W / 2, -top - 7, z), V(s * W / 2, up, z), 0.19, 0.16, 8, true); if (i < n) { k.thin = 0.03; k.tube(V(s * W / 2, -0.5, z), V(s * W / 2, -top - 0.4, lerp(-L / 2 + 0.3, L / 2 - 0.3, (i + 1) / n)), 0.06, 0.06, 4); k.thin = 0; } }
    k.m = STEEL; k.thin = 0.05; k.tube(V(-W * 0.3, 0, L / 2 - 1), V(-W * 0.3, 3.2, L / 2 - 1), 0.05, 0.05, 6); k.thin = 0; k.m = mat([1, 0.62, 0.3], LAMP, 0.4, 0, 0.7, 0); k.push(-W * 0.3, 3.2, L / 2 - 1).lathe([[0.05, 0], [0.16, 0.08], [0.14, 0.3], [0.02, 0.38]], 8).pop(); k.m = nog(TIMBER); k.box(W * 0.12, 0, L * 0.3, W * 0.3, 0.6, L * 0.3 + 0.9).box(W * 0.14, 0.6, L * 0.3 + 0.1, W * 0.28, 1, L * 0.3 + 0.7); k.pop();
    const d = flip ? -1 : 1, lp = local(o, -W * 0.3 * d, (L / 2 - 1) * d, top + 3.35); lamp(lp, 0.8, [1, 0.62, 0.28], 4);
    [[1, 0.42, 0], [-1, 0.3, 1], [1, 0.12, 2], [-1, 0.02, 2]].forEach(([s, t, type]) => { const p = local(o, s * (W / 2 + 2), t * L * d, 0); if (IC.World.height(p.x, p.z) > -0.6) return; moored.push({ x: p.x, z: p.z, yaw: rot + (rnd() - 0.5) * 0.12 + (s > 0 ? Math.PI : 0), type, a: 0, b: 0, w: 0, ph: rnd() * 6 }); });
  }

  // ---- Boats at sea, wakes, birds -----------------------------------------------------------------
  const boats = []; let wake, wakeA, birds;
  function seaLife(fxScene) {
    const kinds = [fishingBoat, sailBoat, rowBoat].map((f, i) => [[0.42, 0.4, 0.35], [0.05, 0.11, 0.15], [0.33, 0.06, 0.035]].map(c => { const k = new Kit(); f(k, i === 2 ? c.map(v => v * 0.7) : c); return k.build(); })), path = IC.curve.getSpacedPoints(260);
    const clear = (x, z) => { let m = 1e9; for (const p of path) m = Math.min(m, sq(p.x - x) + sq(p.z - z)); return Math.sqrt(m); }, r = IC.rand(1234), want = IC.CHEAP ? 5 : 12, list = []; let tries = 0;
    while (list.length < want && tries++ < 5000) { // each boat keeps to a slow oval over deep water, well off the race line
      const x = (r() - 0.5) * 9400, z = (r() - 0.5) * 9400, a = 45 + r() * 90, b = 30 + r() * 50, near = clear(x, z); if (near < 150 + a || (near > 1700 && r() < 0.93)) continue; let ok = true; for (let i = 0; i < 10 && ok; i++) { const q = i / 10 * TAU; ok = IC.World.height(x + Math.cos(q) * (a + 25), z + Math.sin(q) * (b + 25)) < -3; } for (const o of list) if (Math.hypot(o.x - x, o.z - z) < 420) ok = false; if (!ok || IC.World.height(x, z) > -3) continue;
      const type = r() < 0.55 ? 1 : 0; list.push({ x, z, yaw: 0, type, a, b, w: (type ? 2.6 : 3.4) / ((a + b) / 2) * (r() < 0.5 ? -1 : 1), ph: r() * TAU }); }
    for (const b of list.concat(moored)) { b.mesh = new THREE.Mesh(kinds[b.type][Math.floor(r() * 3)], theKit); scene.add(b.mesh); boats.push(b); }
    const n = list.length; if (n) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); wakeA = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); wakeA.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iW', wakeA); g.instanceCount = n;
      wake = new THREE.Mesh(g, fxMat({ name: 'wake', over: true, vs: /* glsl */`
in vec4 iW; out vec2 vQ; out vec3 vP; out float vW; // place, heading, sign of the turn
void main(){ float L = 52., s = position.z * L, c = cos(iW.z), n = sin(iW.z); vec2 bow = -vec2(n, c), sd = vec2(c, -n); vec2 q = iW.xy + bow * (3.6 - s) + sd * (position.x * 13. + iW.w * s * s * .0075); vP = vec3(q.x, .12, q.y); vQ = position.xz; vec4 w = viewMatrix * vec4(vP, 1.); vW = -w.z; gl_Position = projectionMatrix * w; }`, fs: DEPTH + /* glsl */`
in vec2 vQ; in vec3 vP; in float vW;
void main(){ float x = abs(vQ.x) * 13., s = vQ.y * 52., arm = 1.1 + s * .2, w = .35 + s * .035, no = fbm2(vP.xz * 1.9), a = exp(-sq((x - arm) / w)) * .8 * smoothstep(.42, .66, no + .12 * (1. - vQ.y)); a += smoothstep(1.5 + s * .03, .2, x) * .75 * smoothstep(.28, .62, no) * exp(-s * .05); a *= sq(1. - vQ.y) * smoothstep(0., .03, vQ.y) * smoothstep(1., .8, abs(vQ.x));
  vec3 c = vec3(.62) * (uSunColor * uSunDir.y * terrainSun(vP) / PI * 1.3 + skyIrr(vec3(0., 1., 0.))); oColor = vec4(c, a * step(vW - .3, sceneZ())); }` })); wake.frustumCulled = false; wake.renderOrder = 1; fxScene.add(wake); }
    // Gulls: three flocks that wheel over the cliffs, kept more than 60 m from the race line.
    const flock = [], far3 = (p) => { let m = 1e9; for (const q of path) m = Math.min(m, p.distanceToSquared(q)); return Math.sqrt(m); }, anchors = [IC.gates[2].pos, IC.gates[7].pos, IC.gates[3].pos]; for (const a of anchors) for (let t = 0; t < 300; t++) { const q = r() * TAU, d = 130 + r() * 330, p = V(a.x + Math.cos(q) * d, 0, a.z + Math.sin(q) * d), h = Math.max(0, IC.World.height(p.x, p.z)); p.y = h + 34 + r() * 40; let steep = 0; for (let i = 0; i < 6; i++) steep = Math.max(steep, Math.abs(h - Math.max(0, IC.World.height(p.x + Math.cos(i) * 90, p.z + Math.sin(i) * 90)))); if (steep < 25 || far3(p) < 60 + 62) continue; flock.push(p); break; }
    const per = IC.CHEAP ? 5 : 16, data = []; for (const p of flock) for (let i = 0; i < per; i++) data.push(p.x + (r() - 0.5) * 22, p.y + (r() - 0.5) * 18, p.z + (r() - 0.5) * 22, 16 + r() * 24, r() * TAU, (0.24 + r() * 0.12) * (r() < 0.8 ? 1 : -1), r() * 9, 0.8 + r() * 0.35); if (!data.length) return;
    const g = new THREE.InstancedBufferGeometry(), P = [], ix = [], tri = (...v) => { const f = P.length / 3; P.push(...v); ix.push(f, f + 1, f + 2); }; const ring = [[0.09, 0, 0], [0, 0.08, 0], [-0.09, 0, 0], [0, -0.09, 0]]; for (let i = 0; i < 4; i++) { const a = ring[i], b = ring[(i + 1) % 4]; tri(...a, ...b, 0, 0.02, -0.36); tri(...a, ...b, 0, 0.02, 0.4); } tri(-0.1, 0.02, 0.5, 0.1, 0.02, 0.5, 0, 0.02, 0.2); for (const s of [1, -1]) { tri(0, 0.04, -0.13, s * 0.42, 0.04, -0.2, s * 0.42, 0.04, 0.06); tri(0, 0.04, -0.13, s * 0.42, 0.04, 0.06, 0, 0.04, 0.14); tri(s * 0.42, 0.04, -0.2, s * 0.86, 0.04, 0.08, s * 0.42, 0.04, 0.06); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); const b = new THREE.InstancedInterleavedBuffer(new Float32Array(data), 8); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = data.length / 8;
    birds = new THREE.Mesh(g, IC.mat({ name: 'gulls', side: THREE.DoubleSide, vs: /* glsl */`
in vec4 iA, iB; out vec3 vP; out float vX;
void main(){ float a = iB.x + uTime * iB.y, s = sign(iB.y), beat = smoothstep(-.3, .5, sin(uTime * .5 + iB.z)), fl = sin(uTime * 9. + iB.z * 5.) * beat * .75 + .18; vec3 p = position * iB.w; float x = abs(p.x), o = max(x - .4 * iB.w, 0.);
  p.y += min(x, .4 * iB.w) * fl + o * (fl * .4 - .25 + .5 * sin(uTime * 9. + iB.z * 5. - 1.) * beat); float r = s * .38; p.xy = mat2(cos(r), sin(r), -sin(r), cos(r)) * p.xy; // banked into the turn
  vec3 f = vec3(-sin(a), 0., cos(a)) * s, sd = vec3(-f.z, 0., f.x); vP = iA.xyz + vec3(cos(a), 0., sin(a)) * iA.w + vec3(0., 2.5 * sin(uTime * .3 + iB.z), 0.) + sd * p.x + vec3(0., p.y, 0.) - f * p.z; vX = abs(position.x); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`, fs: /* glsl */`
in vec3 vP; in float vX; void main(){ vec3 v = normalize(uCam - vP), n = normalize(cross(dFdx(vP), dFdy(vP)) + vec3(0., 1e-9, 0.)); if (dot(n, v) < 0.) n = -n; vec3 al = mix(vec3(.62, .62, .6), vec3(.25, .27, .29), step(.1, vX) * step(0., n.y)); al = mix(al, vec3(.03), smoothstep(.66, .72, vX)); oColor = vec4(litPBR(vP, n, v, al, .7, 0., 1., al * .5), 1.); }` })); birds.frustumCulled = false; scene.add(birds);
  }
  const eul = new THREE.Euler(0, 0, 0, 'YXZ');
  function updateBoats(t) {
    for (let i = 0, w = 0; i < boats.length; i++) { const b = boats[i], q = b.ph + t * b.w, m = b.mesh; let x = b.x, z = b.z, yaw = b.yaw; if (b.w) { x += Math.cos(q) * b.a; z += Math.sin(q) * b.b; const s = Math.sign(b.w); yaw = Math.atan2(Math.sin(q) * b.a * s, -Math.cos(q) * b.b * s); wakeA.setXYZW(w++, x, z, yaw, -s); }
      const k = b.type === 2 ? 1.6 : 1; m.position.set(x, 0.09 * Math.sin(t * 0.9 + b.ph) * k, z); eul.set(0.022 * k * Math.sin(t * 0.8 + b.ph * 2), yaw, 0.03 * k * Math.sin(t * 1.05 + b.ph) + (b.type === 1 && b.w ? 0.13 : 0)); m.quaternion.setFromEuler(eul); }
    if (wakeA) wakeA.needsUpdate = true;
  }

  // ---- The module --------------------------------------------------------------------------------
  let next = 0, clothMat, breeze = V(2.4, 0, 0.5), mark = 0;
  /** Which gate comes next: 0..7, or 8 when only the landing is left. The one just passed flashes. */
  function setGate(i) {
    if (i === next + 1 && gates[next]) gates[next].state.z = 1;
    next = i; gates.forEach((g, j) => { if (j < i) g.want.set(0, 1, 0, 0); else if (j === i) g.want.set(1, 0, 0, 1); else g.want.set(IC.tune.scenery_gate_later, 0, 0, 0); g.state.w = g.want.w; }); mark = 0;
    if (IC.gates[i]) { const p = IC.gates[i].pos; markU.value.set(p.x, p.y, p.z, 0); }
  }
  /** Builds everything. World must be built first; Render should be up so shadows can be registered. */
  function init(main, fxScene) {
    scene = main; drawPlates(); theKit = kitMat(); theKitShadow = IC.shadowMat(theKit, `
in vec2 vUv; flat in int vId; void main(){ if (vId == ${MESH}) { vec2 f = abs(fract(vec2(vUv.x + vUv.y, vUv.x - vUv.y) / .1) - .5); if (ign(gl_FragCoord.xy) > .3) discard; } oColor = vec4(1.); }`);
    clothMat = IC.mat({ name: 'pennant', vs: CLOTH_VS, fs: CLOTH_FS, side: THREE.DoubleSide, uniforms: { uWind: wind } }); const cs = IC.shadowMat(clothMat);
    IC.gates.forEach((g, i) => gates.push(buildGate(i, clothMat, cs))); buildings(); runwayLights(); buildSock(); buildWoods(); seaLife(fxScene);
    fxScene.add(lampMesh(), marker()); for (const p of lightTops) { fxScene.add(beam(p)); }
    treeLevels(IC.settings); IC.onSettings(treeLevels); setGate(0); gates.forEach(g => { g.state.x = g.want.x; });
  }
  /** Once per drawn frame. t is the look clock in seconds, cam the camera, fl the aircraft (for the wind). */
  function update(dt, t, cam, fl) {
    dt = clamp(dt || 0, 0, 0.1); const w = fl && fl.wind, b = IC.tune.scenery_breeze; // a light sea breeze under whatever the aircraft feels
    breeze.set(b * 0.98 + (w ? w.x : 0), 0, b * 0.2 + (w ? w.z : 0)); if (!isFinite(breeze.x + breeze.z)) breeze.set(b, 0, 0); if (breeze.lengthSq() < 0.09) breeze.x += 0.5; wind.value.x = damp(wind.value.x, breeze.x, 1.2, dt); wind.value.z = damp(wind.value.z, breeze.z, 1.2, dt);
    lvl.sway.value = IC.tune.scenery_sway; glowU.value = IC.tune.scenery_gate_glow; minPx.value = IC.tune.scenery_gate_min_px; beamU.value = IC.tune.scenery_beam; dither.value = IC.settings.aa === 'taa' ? Math.floor((t * 60) % 32) * 5.588238 : 0; // a moving pattern melts away under temporal AA
    for (let i = 0; i < gates.length; i++) { const g = gates[i], s = g.state; s.x = damp(s.x, g.want.x, 5, dt); s.y = damp(s.y, g.want.y, 3, dt); s.z = damp(s.z, 0, 3.2, dt); if (s.z < 0.002) s.z = 0; s.w = g.want.w * (IC.settings.reducedMotion ? 0.4 : 1); if (i < 8) gateU.value[i].copy(s); }
    mark = damp(mark, next < 8 ? IC.tune.scenery_marker : 0, 1.5, dt); markU.value.w = mark; updateWoods(cam); updateBoats(t);
    if (sock.mesh) { const near = cam.position.distanceToSquared(sock.at) < 1.2e6; if (near) { if (!sock.on) sockPose(sock.yaw = Math.atan2(wind.value.z, wind.value.x)); sock.acc = Math.min(sock.acc + dt, 0.1); const h = 1 / 120; let n = 0; while (sock.acc >= h) { sock.acc -= h; sockStep(h, wind.value, t - sock.acc); n++; } if (n || !sock.on) sockShape(); } sock.on = near; sock.mesh.visible = sock.hoop.visible = near; }
  }
  /** A display copy of a gate, about 8 m tall, standing on its own origin. Opaque parts only, and it casts no shadow. */
  function gateFigure() {
    if (!clothMat) return null; const g = new THREE.Group(), m = buildGate(0, clothMat, null, true).group; m.scale.setScalar(0.105); m.position.y = 2.65; m.rotation.y = -0.5; m.traverse(o => { o.frustumCulled = false; }); g.add(m); return g;
  }

  IC.Scenery = { init, update, setGate, gateFigure, /** Counts for the lead's checks. */ get stats() { return { trees: woods.n, near: woods.near.map(l => l.n), mid: woods.mid.map(l => l.n), cells: woods.cells.length, lamps: lamps.length / 15, boats: boats.length }; } };
})();
