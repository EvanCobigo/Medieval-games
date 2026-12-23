// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 08 scene: renderer, the living glaze (patterns, cracks, gold seams), house
// materials, crests and capes. The yard itself is in 17.
// ============================================================================
const mkCanvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const mkTex = (c, srgb = true) => { const t = new T.CanvasTexture(c); if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = 4; t.wrapS = t.wrapT = T.RepeatWrapping; return t; };

// The glaze shader, in the piece's bind-pose space (metres, y up):
//   uPat / uCol2   the ware's painted pattern in its second colour
//   uCrack 0..1    cellular cracks opened by damage
//   uGold 0..1     the same crack network filled with gold: once mended, a piece keeps its seams
//   uHeat 0..1     the seams' glow while the gold is still molten
//   uFlash         the moment of a hit
const PATTERNS = { plain: 0, stars: 1, crackle: 2, ember: 3, chequer: 4, fur: 5, lattice: 6, scorch: 7 };
const CRACK_GLSL = `
uniform float uCrack; uniform float uSeed; uniform float uFlash; uniform float uGold; uniform float uHeat;
uniform float uPat; uniform vec3 uCol2; uniform vec2 uYR;
varying vec3 vBind;
float gSeam; float gPatGlow;
vec3 h3(vec3 p){ p = vec3(dot(p,vec3(127.1,311.7,74.7)), dot(p,vec3(269.5,183.3,246.1)), dot(p,vec3(113.5,271.9,124.6))); return fract(sin(p)*43758.5453); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h3(i).x, h3(i+vec3(1,0,0)).x, f.x), mix(h3(i+vec3(0,1,0)).x, h3(i+vec3(1,1,0)).x, f.x), f.y),
             mix(mix(h3(i+vec3(0,0,1)).x, h3(i+vec3(1,0,1)).x, f.x), mix(h3(i+vec3(0,1,1)).x, h3(i+vec3(1,1,1)).x, f.x), f.y), f.z); }
float cellEdge(vec3 p){
  vec3 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) for (int z=-1;z<=1;z++){
    vec3 g = vec3(float(x),float(y),float(z)); vec3 o = h3(i+g); vec3 r = g + o - f; float d = dot(r,r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return sqrt(d2) - sqrt(d1);
}
float glazePattern(vec3 p, float t){
  if (uPat < 0.5) return 0.0;
  if (uPat < 1.5) { vec3 q = p * 34.0, i = floor(q); vec3 o = h3(i); float r = length(fract(q) - 0.25 - 0.5 * o); return (o.x > 0.45 ? 1.0 : 0.0) * (1.0 - smoothstep(0.08, 0.17, r)); }
  if (uPat < 2.5) return 0.75 * (1.0 - smoothstep(0.03, 0.09, cellEdge(p * 40.0 + 3.0)));
  if (uPat < 3.5) { float e = 0.36 + 0.32 * n3(vec3(p.x, 0.0, p.z) * 34.0 + 5.0) + 0.1 * n3(p * 60.0); gPatGlow = smoothstep(e + 0.03, e + 0.2, 1.0 - t); return gPatGlow; }
  if (uPat < 4.5) { vec2 q = vec2(p.x + p.y, p.y - p.x) * 13.0; return mod(floor(q.x) + floor(q.y), 2.0); }
  if (uPat < 5.5) { float s = n3(vec3(p.x * 95.0, p.y * 7.0, p.z * 95.0)); return smoothstep(0.42, 0.75, s) * smoothstep(0.05, 0.75, t); }
  if (uPat < 6.5) { vec2 q = abs(fract(vec2(p.x + p.y, p.y - p.x) * 11.0) - 0.5); float l = 1.0 - smoothstep(0.05, 0.09, min(q.x, q.y)); float d = 1.0 - smoothstep(0.1, 0.15, length(q - 0.5 + 0.0)); float band = step(0.86, t) + step(t, 0.12); return clamp(max(max(l, d), band), 0.0, 1.0); }
  float e = 0.3 + 0.35 * n3(p * 26.0); return 1.0 - smoothstep(e - 0.12, e + 0.16, t);
}`;
function crackPatch(m) {
  m.userData.u = { uCrack: { value: 0 }, uSeed: { value: Math.random() * 50 }, uFlash: { value: 0 }, uGold: { value: 0 }, uHeat: { value: 0 },
    uPat: { value: 0 }, uCol2: { value: new T.Color(1, 1, 1) }, uYR: { value: new T.Vector2(0, 1) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + CRACK_GLSL)
      .replace('#include <map_fragment>', `#include <map_fragment>
      gSeam = 0.0; gPatGlow = 0.0;
      diffuseColor.rgb = mix(diffuseColor.rgb, uCol2, glazePattern(vBind, clamp((vBind.y - uYR.x) / max(1e-3, uYR.y - uYR.x), 0.0, 1.0)));
      if (uCrack > 0.001 || uGold > 0.001) {
        vec3 q = vBind * 26.0 + uSeed;
        float e = cellEdge(q) + 0.35 * cellEdge(q * 2.3 + 7.0);
        float cellH = h3(floor(q * 0.5)).x * 0.6 + 0.4;
        float w = mix(0.0, 0.22, uCrack);
        float spread = smoothstep(1.0 - uCrack * 1.25, 1.0, cellH);
        float line = uCrack > 0.001 ? (1.0 - smoothstep(w * 0.35, w, e)) * spread : 0.0;
        gSeam = uGold > 0.001 ? (1.0 - smoothstep(0.1, 0.2, e)) * smoothstep(1.0 - uGold * 1.35, 1.0 - uGold * 0.6, cellH) : 0.0;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.12, 0.09), clamp(line * 0.92, 0.0, 1.0));
        diffuseColor.rgb *= 1.0 - 0.18 * uCrack * spread;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.62, 0.17), gSeam);
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.24, gSeam);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, 0.85, gSeam);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(1.0, 0.92, 0.75) * uFlash * 0.6 + uCol2 * gPatGlow * 0.55 + (vec3(0.16, 0.08, 0.02) + vec3(2.6, 0.6, 0.04) * uHeat) * gSeam;`);
  };
  m.customProgramCacheKey = () => 'glaze2';
  return m;
}

function makeRenderer(canvas) {
  const R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  R.setPixelRatio(Math.min(devicePixelRatio, 2));
  R.outputEncoding = T.sRGBEncoding;
  R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
  R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
  R.localClippingEnabled = true;
  return R;
}

// per-fighter materials: shared trim/leather/etc, one glaze per armour piece
function houseMaterials(house) {
  const M = {
    trim: new T.MeshStandardMaterial({ roughness: 0.3, name: 'trim' }),
    bisque: new T.MeshStandardMaterial({ roughness: 0.92, name: 'bisque' }),
    padding: new T.MeshStandardMaterial({ roughness: 0.96, name: 'padding' }),
    gambeson: new T.MeshStandardMaterial({ roughness: 0.96, name: 'gambeson' }),
    leather: new T.MeshStandardMaterial({ roughness: 0.62, name: 'leather' }),
    iron: new T.MeshStandardMaterial({ roughness: 0.45, metalness: 0.8, name: 'iron' }),
    blade: new T.MeshPhysicalMaterial({ roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.1, name: 'blade' }),
    edge: new T.MeshPhysicalMaterial({ color: 0xfbf9f4, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, name: 'edge' }),
    rune: new T.MeshStandardMaterial({ roughness: 0.35, metalness: 0.4, emissive: new T.Color(0), emissiveIntensity: 0, name: 'rune' }),
    cloth: new T.MeshStandardMaterial({ roughness: 0.8, side: T.DoubleSide, name: 'cloth' }),
    glazeBase: new T.MeshPhysicalMaterial({ roughness: 0.26, clearcoat: 0.85, clearcoatRoughness: 0.14, name: 'glaze' }),
  };
  paintMaterials(M, house);
  M.glaze = () => crackPatch(M.glazeBase.clone());
  M.trimFor = () => crackPatch(M.trim.clone());
  return M;
}
function paintMaterials(M, house) {
  const h = HOUSES[house];
  M.trim.color.setHex(h.trim); M.trim.metalness = h.trimMetal;
  for (const [k, c] of [['bisque', 'bisque'], ['padding', 'padding'], ['gambeson', 'gamb'], ['leather', 'leather'], ['iron', 'iron'], ['blade', 'blade'], ['rune', 'rune'], ['cloth', 'cloth'], ['glazeBase', 'glaze']]) M[k].color.setHex(h[c]);
  M.rune.emissive.setHex(h.glow);
}
// paint one piece's own glaze and trim in a house's ware
function paintPiece(p, house) {
  const h = HOUSES[house], u = p.glaze.userData.u;
  p.glaze.color.setHex(h.glaze); p.trim.color.setHex(h.trim); p.trim.metalness = h.trimMetal;
  u.uPat.value = PATTERNS[h.pattern] || 0; u.uCol2.value.setHex(h.glaze2);
  if (!p.yr) { p.yr = [9, -9]; for (const m of p.meshes) { const g = m.geometry; g.boundingBox || g.computeBoundingBox(); p.yr[0] = Math.min(p.yr[0], g.boundingBox.min.y); p.yr[1] = Math.max(p.yr[1], g.boundingBox.max.y); } }
  u.uYR.value.set(p.yr[0], p.yr[1]);
}

// --- crests ---------------------------------------------------------------------------------------
// one vertex-coloured mesh each, authored in metres with the origin on top of the helm (+Z forward)
function mergeColored(list) {
  const pos = [], nrm = [], col = [], uv = [], c = new T.Color();
  for (const [g0, hexc, m] of list) {
    const g = g0.index ? g0.toNonIndexed() : g0; if (m) g.applyMatrix4(m); g.computeVertexNormals(); c.set(hexc);
    const P = g.attributes.position, N = g.attributes.normal, V = g.attributes.uv;
    for (let i = 0; i < P.count; i++) { uv.push(V ? V.getX(i) : 0, V ? V.getY(i) : 0); pos.push(P.getX(i), P.getY(i), P.getZ(i)); nrm.push(N.getX(i), N.getY(i), N.getZ(i)); col.push(c.r, c.g, c.b); }
    g.dispose(); if (g !== g0) g0.dispose();
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); out.setAttribute('color', new T.Float32BufferAttribute(col, 3)); out.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return out;
}
const mat4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new T.Matrix4().compose(v3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), v3(sx, sy, sz));
// a tapering tube through points
function hornGeo(pts, r0, r1 = 0.002, seg = 6, n = 9) {
  const g = new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => v3(...p))), n, 1, seg, false), P = g.attributes.position, c = v3(), cv = g.parameters.path;
  for (let i = 0; i <= n; i++) { cv.getPointAt(i / n, c); const r = lerp(r0, r1, i / n); for (let j = 0; j <= seg; j++) { const k = i * (seg + 1) + j; P.setXYZ(k, c.x + (P.getX(k) - c.x) * r, c.y + (P.getY(k) - c.y) * r, c.z + (P.getZ(k) - c.z) * r); } }
  return g;
}
const mirrorX = (pts) => pts.map(([x, y, z]) => [-x, y, z]);
function crestGeometry(house) {
  const h = HOUSES[house], L = [], t = h.trim, c = h.cloth;
  const ext = (s, d = 0.014) => { const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g; };
  L.push([new T.CylinderGeometry(0.03, 0.042, 0.03, 8), t, mat4(0, 0.005, 0)]);
  let spin = null;
  if (h.crest === 'sun') {
    const s = new T.Shape(); for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.062 : (i % 4 ? 0.1 : 0.13); i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    L.push([ext(s), t, mat4(0, 0.115, 0)], [new T.CylinderGeometry(0.048, 0.048, 0.026, 12), c, mat4(0, 0.115, 0, Math.PI / 2)]);
  } else if (h.crest === 'moon') {
    const s = new T.Shape(); s.absarc(0, 0, 0.115, Math.PI * 0.86, Math.PI * 2.14, false); s.absarc(0, 0.052, 0.098, Math.PI * 1.98, Math.PI * 1.02, true);
    L.push([ext(s, 0.018), t, mat4(0, 0.13, 0)], [ext(chargeShape('star', 0.045)), 0xffffff, mat4(0, 0.17, 0)]);
  } else if (h.crest === 'horns') {
    const p = [[0.05, -0.03, 0], [0.13, 0.0, 0.0], [0.185, 0.08, 0.02], [0.17, 0.19, 0.06]];
    L.push([hornGeo(p, 0.03), 0xe8dcc6], [hornGeo(mirrorX(p), 0.03), 0xe8dcc6]);
    for (const s of [1, -1]) L.push([new T.TorusGeometry(0.03, 0.008, 5, 10), t, mat4(0.075 * s, -0.025, 0, 0, Math.PI / 2)]);
  } else if (h.crest === 'antlers') {
    for (const f of [(p) => p, mirrorX]) for (const [p, r] of [[[[0.03, 0, 0], [0.08, 0.07, -0.01], [0.13, 0.13, -0.02], [0.125, 0.24, 0]], 0.014], [[[0.075, 0.065, -0.01], [0.07, 0.12, 0.03], [0.055, 0.15, 0.06]], 0.01], [[[0.115, 0.115, -0.02], [0.17, 0.15, -0.01], [0.195, 0.205, 0.01]], 0.01]]) L.push([hornGeo(f(p), r, 0.003, 5, 7), 0xf0dcb4]);
  } else if (h.crest === 'lotus') {
    for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 6; i++) { const a = (i + ring * 0.5) / 6 * Math.PI * 2, tilt = ring ? 0.28 : 0.75; L.push([new T.SphereGeometry(1, 6, 5), ring ? 0xf7f3e4 : h.glaze, new T.Matrix4().makeRotationY(a).multiply(mat4(0, 0.03, 0, tilt)).multiply(mat4(0, 0.06, 0, 0, 0, 0, 0.028, 0.066, 0.01))]); }
    L.push([new T.SphereGeometry(0.02, 8, 6), t, mat4(0, 0.075, 0)]);
  } else if (h.crest === 'fan') {
    const cols = [h.glaze2, t, c]; for (let i = 0; i < 9; i++) { const a = lerp(-1.25, 1.25, i / 8); L.push([new T.ConeGeometry(0.02, 0.17, 4), cols[i % 3], new T.Matrix4().makeRotationZ(-a).multiply(mat4(0, 0.1, 0, Math.PI, 0, 0, 1, 1, 0.45))], [new T.SphereGeometry(0.016, 6, 5), cols[(i + 1) % 3], new T.Matrix4().makeRotationZ(-a).multiply(mat4(0, 0.19, 0))]); }
  } else if (h.crest === 'mill') {
    L.push([new T.CylinderGeometry(0.03, 0.05, 0.12, 8), 0xf2f5f8, mat4(0, 0.06, 0)], [new T.ConeGeometry(0.04, 0.045, 8), h.glaze2, mat4(0, 0.142, 0)], [new T.CylinderGeometry(0.006, 0.006, 0.05, 5), t, mat4(0, 0.115, 0.04, Math.PI / 2)]);
    const S = []; for (let i = 0; i < 4; i++) { const r = new T.Matrix4().makeRotationZ(i * Math.PI / 2); S.push([new T.BoxGeometry(0.005, 0.13, 0.005), t, r.clone().multiply(mat4(0, 0.065, 0))], [new T.BoxGeometry(0.034, 0.09, 0.004), i % 2 ? h.glaze2 : 0xffffff, r.clone().multiply(mat4(0.018, 0.08, 0, 0, 0.35))]); }
    spin = mergeColored(S);
  } else { // flame: licks of cloth swept back
    for (let i = 0; i < 7; i++) { const x = (i % 3 - 1) * 0.03, z = 0.06 - i * 0.026, H = 0.14 + 0.07 * Math.sin(i * 1.4 + 0.6); L.push([hornGeo([[x * 0.4, -0.01, z], [x, H * 0.4, z + 0.012], [x * 1.4, H * 0.75, z - 0.03], [x, H + 0.03, z - 0.085]], 0.024, 0.002, 5, 7), i % 2 ? 0xff7a2a : (i % 3 ? c : 0xe03a22)]); }
  }
  return { geo: mergeColored(L), spin };
}
const crestMat = () => new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.2, flatShading: true, side: T.DoubleSide });
function buildCrest(house) {
  const { geo, spin } = crestGeometry(house), g = new T.Group(), mat = crestMat();
  const m = new T.Mesh(geo, mat); m.castShadow = true; m.frustumCulled = false; g.add(m);
  if (spin) { const s = new T.Mesh(spin, mat); s.position.set(0, 0.115, 0.066); s.castShadow = true; s.frustumCulled = false; g.add(s); g.userData.spin = s; }
  geo.computeBoundingBox(); g.userData.bb = geo.boundingBox.clone(); g.name = 'crest';
  return g;
}
// hang a crest on the bone that carries the helm, on top of its glaze (bind space -> bone space)
function mountCrest(house, meshes, boneName) {
  const g = buildCrest(house), sk = meshes[0].skeleton, bi = sk.bones.findIndex((b) => b.name === boneName), bb = new T.Box3();
  for (const m of meshes) { m.geometry.boundingBox || m.geometry.computeBoundingBox(); bb.union(m.geometry.boundingBox); }
  const M4 = sk.boneInverses[bi].clone().multiply(new T.Matrix4().makeTranslation((bb.min.x + bb.max.x) / 2, bb.max.y - 0.006, (bb.min.z + bb.max.z) / 2 - 0.01));
  M4.decompose(g.position, g.quaternion, g.scale); sk.bones[bi].add(g);
  return g;
}
function dropCrest(g) { if (!g) return; g.parent && g.parent.remove(g); g.traverse((m) => m.isMesh && (m.geometry.dispose(), m.material.dispose())); }

// --- capes ------------------------------------------------------------------------------------------
// a small cloth hung from the back of the shoulders: verlet points, pushed out of the trunk and legs
const CAPE = { w: 6, h: 8, top: 0.24, flare: 1.5, len: 0.56, damp: 0.965, g: 7.5, wind: 0.9 };
class Cape {
  constructor(f, parent) {
    this.f = f; const { w, h } = CAPE, n = w * h;
    this.p = []; this.o = []; for (let i = 0; i < n; i++) { this.p.push(v3()); this.o.push(v3()); }
    const g = this.geo = new T.PlaneGeometry(1, 1, w - 1, h - 1);
    // the hem is dagged: every other column hangs a little lower (set in reset)
    const mat = this.mat = new T.MeshStandardMaterial({ roughness: 0.78, side: T.DoubleSide, vertexColors: true, flatShading: false });
    g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(n * 3), 3));
    this.mesh = new T.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; parent.add(this.mesh);
    this.fresh = true; this.t = Math.random() * 9;
  }
  paint(house) {
    const H = HOUSES[house], a = new T.Color(H.cloth), b = new T.Color(H.trim), c = this.geo.attributes.color, { w, h } = CAPE;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j === h - 1 ? b : a, s = 0.72 + 0.28 * (1 - j / h) + (i % 2 ? 0.06 : -0.04); c.setXYZ(j * w + i, k.r * s, k.g * s, k.b * s); }
    c.needsUpdate = true;
  }
  anchor(i, out) {
    const f = this.f, R = f.rig, u = i / (CAPE.w - 1) - 0.5, b = R.rmP.spine_02;
    // on the chest bone: across the shoulders, just behind the backplate
    out.set(b.x + u * CAPE.top, b.y + 0.125 - Math.abs(u) * 0.03, b.z - 0.125 + Math.abs(u) * 0.035).sub(b);
    out.applyQuaternion(this.q).add(this.base); return f.toWorld(out, out);
  }
  update(dt) {
    const f = this.f, R = f.rig, { w, h } = CAPE, p = this.p, o = this.o;
    if (!f.kinInit) return;
    this.t += dt;
    this.q = (this.q || new T.Quaternion()).copy(R.rmQ.spine_02).invert().premultiply(R.mQ.spine_02); this.base = (this.base || v3()).copy(R.mP.spine_02);
    const a = this._a || (this._a = v3()), d = this._d || (this._d = v3()), back = this._b || (this._b = v3());
    f.fwd(back).multiplyScalar(-1);
    const row = CAPE.len / (h - 1);
    if (this.fresh || this.anchor(0, a).distanceToSquared(p[0]) > 0.6) {
      this.fresh = false;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { this.anchor(i, a); a.y -= j * row; a.addScaledVector(back, j * 0.02); p[j * w + i].copy(a); o[j * w + i].copy(a); }
    }
    const n = clamp(Math.ceil(dt / 0.012), 1, 5), s = dt / n;
    for (let it = 0; it < n && s > 1e-5; it++) {
      const wx = Math.sin(this.t * 1.7) * CAPE.wind * 0.6 + 0.4, wz = Math.cos(this.t * 1.1) * CAPE.wind * 0.4;
      for (let k = w; k < p.length; k++) {
        d.subVectors(p[k], o[k]).multiplyScalar(CAPE.damp); const L = d.length(); if (L > 0.09) d.multiplyScalar(0.09 / L); o[k].copy(p[k]); p[k].add(d);
        p[k].x += (wx + back.x * 0.5) * s * s; p[k].z += (wz + back.z * 0.5) * s * s; p[k].y -= CAPE.g * s * s;
      }
      for (let i = 0; i < w; i++) this.anchor(i, p[i]);
      for (let c = 0; c < 3; c++) {
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          const k = j * w + i, flare = lerp(1, CAPE.flare, j / (h - 1));
          if (i) this.link(p[k - 1], p[k], CAPE.top / (w - 1) * flare, j ? 0.5 : 0, j ? 0.5 : 0);
          if (j) this.link(p[k - w], p[k], row * (j === h - 1 && i % 2 ? 0.55 : 1), j > 1 ? 0.35 : 0, j > 1 ? 0.65 : 1);
        }
        this.collide(p, w);
      }
    }
    const P = this.geo.attributes.position; for (let k = 0; k < p.length; k++) P.setXYZ(k, p[k].x, p[k].y, p[k].z);
    P.needsUpdate = true; this.geo.computeVertexNormals();
  }
  link(a, b, L, wa, wb) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1e-6, e = (d - L) / d; a.x += dx * e * wa; a.y += dy * e * wa; a.z += dz * e * wa; b.x -= dx * e * wb; b.y -= dy * e * wb; b.z -= dz * e * wb; }
  collide(p, w) {
    const f = this.f, R = f.rig, A = this._A || (this._A = [v3(), v3(), v3(), v3(), v3(), v3(), v3(), v3()]), c = this._c || (this._c = v3());
    [['pelvis', 0], ['spine_02', 1], ['thigh_l', 2], ['calf_l', 3], ['thigh_r', 4], ['calf_r', 5], ['foot_l', 6], ['foot_r', 7]].forEach(([n, i]) => f.toWorld(R.mP[n], A[i]));
    const caps = [[A[0], A[1], 0.135], [A[2], A[3], 0.085], [A[4], A[5], 0.085], [A[3], A[6], 0.07], [A[5], A[7], 0.07]];
    for (let k = w; k < p.length; k++) {
      for (const [a, b, r] of caps) {
        const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z, q = p[k], t = clamp(((q.x - a.x) * abx + (q.y - a.y) * aby + (q.z - a.z) * abz) / (abx * abx + aby * aby + abz * abz + 1e-9), 0, 1);
        c.set(q.x - a.x - abx * t, q.y - a.y - aby * t, q.z - a.z - abz * t); const d = c.length();
        if (d < r && d > 1e-6) q.addScaledVector(c, (r - d) / d);
      }
      if (p[k].y < 0.015) p[k].y = 0.015;
    }
  }
}
