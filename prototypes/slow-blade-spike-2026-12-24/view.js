// PROTOTYPE - NOT FOR PRODUCTION
// Question: Can a dagger duel be blindingly fast and still show why someone got hit?
// Everything drawn: the hall, the two fighters, the shields, trails, shards, dust and camera.
'use strict';
let vs = 12345; // the view's own random stream, so looks never disturb the duel's seed
const vr = () => { vs = (Math.imul(vs, 1664525) + 1013904223) | 0; return (vs >>> 0) / 4294967296; };
const vrr = (a, b) => a + (b - a) * vr();

// ---- Geometry ------------------------------------------------------------------------------
// ring: [y, rx, rz, ox, oz]; angle 0 faces +z, +90 degrees faces +x; p squares the section off
function grid(rings, seg, a0, a1, p, inset, flip) {
  const pos = [], idx = [], n = seg + 1;
  for (const [y, rx, rz, ox = 0, oz = 0] of rings) for (let i = 0; i <= seg; i++) {
    const a = a0 + (a1 - a0) * i / seg, s = Math.sin(a), c = Math.cos(a), e = 2 / p;
    pos.push(ox + Math.sign(s) * Math.pow(Math.abs(s), e) * (rx - inset), y, oz + Math.sign(c) * Math.pow(Math.abs(c), e) * (rz - inset));
  }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < seg; i++) {
    const a = r * n + i, b = a + 1, c = a + n, d = c + 1;
    flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c);
  }
  return { pos, idx };
}
function geo(parts) {
  const pos = [], idx = []; let o = 0;
  for (const p of parts) { pos.push(...p.pos); for (const i of p.idx) idx.push(i + o); o += p.pos.length / 3; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const TAU = Math.PI * 2;
function loft(rings, seg = 10, p = 2.3) { // closed solid
  const g = grid(rings, seg, 0, TAU, p, 0), n = seg + 1;
  for (const [r, up] of [[0, false], [rings.length - 1, true]]) {
    const [y, , , ox = 0, oz = 0] = rings[r], c = g.pos.length / 3; g.pos.push(ox, y, oz);
    for (let i = 0; i < seg; i++) up ? g.idx.push(r * n + i, r * n + i + 1, c) : g.idx.push(r * n + i + 1, r * n + i, c);
  }
  return g;
}
function plate(rings, a0, a1, seg = 7, th = 0.012, p = 2.3) { // a curved plate with real thickness; returns [plate, rim]
  const out = grid(rings, seg, a0, a1, p, 0), inn = grid(rings, seg, a0, a1, p, th, true), n = seg + 1, R = rings.length;
  const rim = { pos: [...out.pos, ...inn.pos], idx: [] }, o = out.pos.length / 3;
  const q = (a, b) => rim.idx.push(a, o + a, b, b, o + a, o + b, a, b, o + a, b, o + b, o + a);
  for (let i = 0; i < seg; i++) { q(i, i + 1); q((R - 1) * n + i, (R - 1) * n + i + 1); }
  if (a1 - a0 < TAU - 0.01) for (let r = 0; r < R - 1; r++) { q(r * n, (r + 1) * n); q(r * n + seg, (r + 1) * n + seg); }
  return [out, inn, rim];
}
function band(rings, a0, a1, seg = 8, p = 2.3) { return grid(rings, seg, a0, a1, p, 0); } // a thin gold line laid on a plate
function box(x, y, z, w, h, d, ty = 1, tz = 1) { // tapering box, sits on y
  const v = []; for (const [Y, kx, kz] of [[y, 1, 1], [y + h, ty, tz]]) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) v.push(x + a * w * kx / 2, Y, z + b * d * kz / 2);
  return { pos: v, idx: [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 5, 1, 0, 4, 5, 1, 6, 2, 1, 5, 6, 2, 7, 3, 2, 6, 7, 3, 4, 0, 3, 7, 4] };
}
function xf(g, m) { const v = V3(), pos = []; for (let i = 0; i < g.pos.length; i += 3) { v.set(g.pos[i], g.pos[i + 1], g.pos[i + 2]).applyMatrix4(m); pos.push(v.x, v.y, v.z); } return { pos, idx: g.idx }; }
function fin(pts, th) { // a flat blade cut from an outline of [z, y]
  const n = pts.length, pos = [], idx = []; for (const x of [-th / 2, th / 2]) for (const [z, y] of pts) pos.push(x, y, z);
  const tri = THREE.ShapeUtils.triangulateShape(pts.map(q => new THREE.Vector2(q[0], q[1])), []); for (const [a, b, c] of tri) idx.push(a, b, c, n + a, n + c, n + b);
  for (let i = 0; i < n; i++) { const k = (i + 1) % n; idx.push(i, k, n + i, k, n + k, n + i); } return { pos, idx };
}
const rotM = (x, y, z, px = 0, py = 0, pz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z)).setPosition(px, py, pz);

// ---- Renderer, light, palette -----------------------------------------------------------------
const canvas = document.getElementById('game');
const gl = new THREE.WebGLRenderer({ canvas, antialias: !CHEAP, powerPreference: 'high-performance' });
gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05;
gl.shadowMap.enabled = !CHEAP; gl.shadowMap.type = THREE.PCFShadowMap;
const scene3 = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 80);
const NIGHT = new THREE.Color(0x07080a), AMBER = new THREE.Color(0xe88412);
scene3.background = NIGHT.clone(); scene3.fog = new THREE.Fog(NIGHT.clone(), 6, 21);
function fit() { const w = innerWidth, h = innerHeight; gl.setPixelRatio(CHEAP ? 0.5 : Math.min(devicePixelRatio || 1, 2)); gl.setSize(w, h, false); canvas.style.width = w + 'px'; canvas.style.height = h + 'px'; cam.aspect = w / h; cam.updateProjectionMatrix(); }
addEventListener('resize', fit); fit();

const key = new THREE.SpotLight(0xffffff, 6.4, 0, 0.29, 0.42, 0); key.position.set(1.2, 11, -2.4); key.target.position.set(0, 0, 0);
key.castShadow = !CHEAP; key.shadow.mapSize.set(2048, 2048); key.shadow.camera.near = 5; key.shadow.camera.far = 14; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.012;
const rim = new THREE.DirectionalLight(0xbfd4ff, 2.6); rim.position.set(-6, 4, -7);
const front = new THREE.DirectionalLight(0xfff4e6, 0.5); front.position.set(3, 2.6, 7);
const amb = new THREE.HemisphereLight(0xb9c6da, 0x55534f, 0.34);
scene3.add(key, key.target, rim, front, amb);
if (!CHEAP) { // something for the glaze to reflect: a dark room with two tall windows and an oculus
  const s = new THREE.Scene(), add = (c, x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c, c, c * 1.05), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
  add(0.05, 0, 0, 0, 20, 12, 20); add(9, 0, 5.8, 0, 4, 0.1, 4); add(3, -9, 1, -3, 0.1, 7, 1.2); add(3, 9, 1, -3, 0.1, 7, 1.2); add(1.6, 0, 1, 9, 2, 6, 0.1);
  const pm = new THREE.PMREMGenerator(gl); scene3.environment = pm.fromScene(s, 0.03).texture; scene3.environmentIntensity = 0.55;
}
const std = (c, rough, metal = 0, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: rough, metalness: metal, flatShading: true, side: THREE.DoubleSide, fog: false }, o));
const SKIN = {
  bone: { glaze: std(0xe9e4d8, 0.3), cloth: std(0x8b857a, 0.95), gold: std(0xc99a3a, 0.3, 0.9), dark: std(0x17171a, 0.6), rag: std(0xd8d2c4, 0.95), steel: 0xf2f4f8 },
  ink: { glaze: std(0x363a42, 0.26, 0.05), cloth: std(0x1a1b20, 0.95), gold: std(0x9aa2ad, 0.28, 0.9), dark: std(0x050506, 0.4), rag: std(0x3a1214, 0.95), steel: 0xaeb6c2 },
};

// ---- The hall ---------------------------------------------------------------------------------
const hall = new THREE.Group(); scene3.add(hall);
function floorTexture() {
  const S = CHEAP ? 512 : 2048, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), m = S / 2, u = S / 16; // 16 m across
  g.fillStyle = '#6d6b67'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) { const v = 70 + vr() * 80 | 0; g.fillStyle = `rgba(${v},${v},${v - 4},0.16)`; const w = vrr(1, S / 90); g.fillRect(vr() * S, vr() * S, w, w * vrr(0.2, 1)); }
  const ring = (r, w, col) => { g.beginPath(); g.arc(m, m, r * u, 0, TAU); g.lineWidth = w * u; g.strokeStyle = col; g.stroke(); };
  g.beginPath(); g.arc(m, m, 3.6 * u, 0, TAU); g.fillStyle = 'rgba(176,172,163,0.6)'; g.fill();
  ring(3.75, 0.24, '#131314'); ring(3.42, 0.03, '#2b2a28'); ring(1.5, 0.05, '#1c1c1c'); ring(1.32, 0.018, '#3a3936'); ring(5.7, 0.5, '#1a1a1b'); ring(6.4, 0.05, '#1a1a1b');
  for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; g.strokeStyle = i % 4 ? 'rgba(30,30,30,.35)' : 'rgba(18,18,18,.85)'; g.lineWidth = (i % 4 ? 0.012 : 0.03) * u; g.beginPath(); g.moveTo(m + Math.cos(a) * 1.5 * u, m + Math.sin(a) * 1.5 * u); g.lineTo(m + Math.cos(a) * 3.42 * u, m + Math.sin(a) * 3.42 * u); g.stroke(); }
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; g.save(); g.translate(m + Math.cos(a) * 4.7 * u, m + Math.sin(a) * 4.7 * u); g.rotate(a); g.fillStyle = '#1b1b1c'; g.beginPath(); g.moveTo(-0.55 * u, 0); g.lineTo(0, 0.13 * u); g.lineTo(0.5 * u, 0); g.lineTo(0, -0.13 * u); g.fill(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const floorMat = new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.95, metalness: 0 });
const floor = new THREE.Mesh(new THREE.CircleGeometry(8, 96).rotateX(-Math.PI / 2), floorMat); floor.receiveShadow = true; hall.add(floor);
{
  const stone = new THREE.MeshStandardMaterial({ color: 0x3b3c40, roughness: 0.9, flatShading: true }), dark = new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.95, flatShading: true });
  for (let i = 0; i < 3; i++) { const g = geo([loft([[0, 40, 40], [0.001, 40, 40]], 6)]); g.dispose(); const st = new THREE.Mesh(new THREE.RingGeometry(7.4 + i * 1.1, 7.4 + (i + 1) * 1.1 + (i === 2 ? 14 : 0), 72).rotateX(-Math.PI / 2), i % 2 ? dark : stone); st.position.y = 0.3 * (i + 1); hall.add(st);
    const ri = new THREE.Mesh(new THREE.CylinderGeometry(7.4 + i * 1.1, 7.4 + i * 1.1, 0.3, 72, 1, true), new THREE.MeshStandardMaterial({ color: 0x6a6a6c, roughness: 0.9, side: THREE.BackSide })); ri.position.y = 0.3 * i + 0.15; hall.add(ri); }
  const col = geo([loft([[0, 0.85, 0.6], [0.6, 0.85, 0.6], [0.62, 0.62, 0.42], [11, 0.5, 0.34]], 8, 5)]), N = 18, cols = new THREE.InstancedMesh(col, stone, N), M = new THREE.Matrix4();
  for (let i = 0; i < N; i++) { const a = (i + 0.5) / N * TAU; M.makeRotationY(-a + Math.PI / 2).setPosition(Math.cos(a) * 12.4, 0.9, Math.sin(a) * 12.4); cols.setMatrixAt(i, M); } hall.add(cols);
  // the witnesses: robed, hooded, still
  const robe = geo([loft([[0, 0.34, 0.28], [0.5, 0.26, 0.2], [1.15, 0.25, 0.16], [1.36, 0.2, 0.13], [1.44, 0.1, 0.1], [1.52, 0.13, 0.14, 0, 0.02], [1.68, 0.12, 0.14, 0, 0.01], [1.8, 0.03, 0.05, 0, -0.05]], 8)]);
  const W = 78, wit = new THREE.InstancedMesh(robe, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), W), cc = new THREE.Color();
  for (let i = 0; i < W; i++) { const row = i % 2, a = (i + vrr(-0.25, 0.25)) / W * TAU, r = 7.95 + row * 1.12, s = vrr(0.92, 1.08); M.makeRotationY(-a - Math.PI / 2 + vrr(-0.15, 0.15)).scale(V3(s, s, s)).setPosition(Math.cos(a) * r, 0.3 * (row + 1), Math.sin(a) * r); wit.setMatrixAt(i, M); wit.setColorAt(i, cc.setScalar(i % 6 === 0 ? 0.3 : vrr(0.03, 0.08))); }
  hall.add(wit);
  for (let i = 0; i < 9; i++) { // tall slit windows
    const a = (i / 9) * TAU + 0.1, w = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 6.5), new THREE.MeshBasicMaterial({ color: 0xaebdd2, side: THREE.DoubleSide })); w.position.set(Math.cos(a) * 15.5, 5.4, Math.sin(a) * 15.5); w.lookAt(0, 5.4, 0); hall.add(w); }
}
const additive = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false };
const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 4.1, 11, 48, 1, true), new THREE.ShaderMaterial({ ...additive, side: THREE.DoubleSide, uniforms: { k: { value: 1 } },
  vertexShader: 'varying vec3 n; varying vec3 e; varying float y; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); n=normalMatrix*normal; e=-p.xyz; y=uv.y; gl_Position=projectionMatrix*p; }',
  fragmentShader: 'uniform float k; varying vec3 n; varying vec3 e; varying float y; void main(){ float f=abs(dot(normalize(n),normalize(e))); gl_FragColor=vec4(vec3(.82,.9,1.)*pow(f,2.2)*(.07+.2*y)*k,1.); }' }));
shaft.position.set(0.55, 5.5, -1.1); shaft.rotation.set(-0.2, 0, -0.105); scene3.add(shaft);
const sun = new THREE.Mesh(new THREE.CircleGeometry(3.4, 64), new THREE.MeshBasicMaterial({ color: 0xffd67a, transparent: true, opacity: 0, fog: false, depthWrite: false })); sun.renderOrder = -1; scene3.add(sun);

// ---- Soft sprites -----------------------------------------------------------------------------
function softTex() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }
const soft = softTex();

// ---- Fighters ---------------------------------------------------------------------------------
const shieldVert = 'uniform float t; uniform float k; varying vec3 n; varying vec3 e; varying vec3 w; void main(){ vec4 q=modelMatrix*vec4(position+normal*.028,1.); float s=floor(q.y*34.); float h=fract(sin(s*12.98+floor(t*46.)*7.23)*43758.5)-.5; vec4 v=viewMatrix*q; v.x+=h*k*.085; n=normalMatrix*normal; e=-v.xyz; w=q.xyz; gl_Position=projectionMatrix*v; }';
const shieldFrag = `uniform float t; uniform float hot; uniform float press; uniform vec3 at; uniform float age; varying vec3 n; varying vec3 e; varying vec3 w;
void main(){ float fr=pow(1.-abs(dot(normalize(n),normalize(e))),1.6); float d=distance(w,at);
 float ring=exp(-pow((d-age*5.5)*9.,2.))*hot; float near=exp(-d*3.2);
 float scan=.65+.35*sin(w.y*210.+t*40.);
 vec3 blue=vec3(.28,.62,1.)*(fr*1.1*hot+ring*1.5+near*hot*1.1)*scan;
 float beat=.8+.2*sin(t*38.); vec3 red=vec3(1.,.13,.05)*(fr*.3*exp(-d*1.3)+exp(-d*7.)*2.2+.3*exp(-pow((d-fract(t*2.2)*.7)*12.,2.)))*press*beat*scan;
 gl_FragColor=vec4(blue+red,1.); }`;
class Figure {
  constructor(id) {
    this.id = id; const S = this.S = SKIN[id], ink = id === 'ink'; this.root = new THREE.Group(); scene3.add(this.root); this.b = {}; this.pieces = {};
    this.sh = { t: { value: 0 }, k: { value: 0 }, hot: { value: 0 }, press: { value: 0 }, at: { value: V3() }, age: { value: 1 } };
    this.shMat = new THREE.ShaderMaterial({ ...additive, uniforms: this.sh, vertexShader: shieldVert, fragmentShader: shieldFrag }); this.shMesh = [];
    const bone = n => (this.b[n] = new THREE.Group(), this.root.add(this.b[n]), this.b[n]);
    const add = (n, mat, parts, piece) => { const g = geo(parts.flat()), m = new THREE.Mesh(g, S[mat]); m.castShadow = true; m.receiveShadow = true; this.b[n].add(m); if (piece) (this.pieces[piece] ||= []).push(m);
      if (mat !== 'gold' && mat !== 'dark') { const s = new THREE.Mesh(g, this.shMat); s.visible = false; s.userData.of = m; this.b[n].add(s); this.shMesh.push(s); } return m; };
    const armour = (n, list, piece) => { add(n, 'glaze', list.map(p => [p[0], p[1]]), piece); add(n, 'gold', list.map(p => p[2]), piece); };
    ['pelvis', 'belly', 'chest', 'head', 'neck', 'uaR', 'uaL', 'faR', 'faL', 'thR', 'thL', 'shR', 'shL', 'ftR', 'ftL', 'fistR', 'openL', 'fistL', 'knife'].forEach(bone);
    const w = ink ? 1.07 : 0.97; // Ink is broad and angular, Bone narrow and rounded
    const sq = ink ? 3.2 : 2.3, sg = ink ? 8 : 12;
    // torso
    add('pelvis', 'cloth', [loft([[-0.13, 0.12, 0.1], [-0.04, 0.15, 0.115], [0.08, 0.128 * w, 0.098], [0.13, 0.12 * w, 0.09]], sg, sq)]);
    add('pelvis', 'gold', [loft([[0.055, 0.139 * w, 0.108], [0.095, 0.137 * w, 0.106]], sg, sq)]);
    armour('pelvis', [1, -1].flatMap(s => [plate([[-0.17, 0.2, 0.15], [-0.02, 0.172, 0.13], [0.06, 0.148, 0.115]], s * Math.PI / 2 - 0.75, s * Math.PI / 2 + 0.75, 6)]));
    if (ink) armour('pelvis', [plate([[-0.2, 0.09, 0.15], [0.04, 0.12, 0.122]], -0.62, 0.62, 5)]);
    add('belly', 'cloth', [loft([[-0.02, 0.122 * w, 0.092], [0.1, 0.12 * w, 0.09], [0.24, 0.14 * w, 0.1]], sg, sq)]);
    armour('belly', [0, 1].map(i => plate([[0.02 + i * 0.075, 0.142 * w, 0.112], [0.105 + i * 0.075, 0.146 * w, 0.116]], -1.15, 1.15, 8)));
    add('chest', 'cloth', [loft([[-0.02, 0.138 * w, 0.1], [0.14, 0.155 * w, 0.108], [0.25, 0.14 * w, 0.09], [0.3, 0.07, 0.065]], sg, sq)]);
    const cp = [[0.0, 0.156 * w, 0.122], [0.1, 0.172 * w, 0.14, 0, 0.004], [0.19, 0.17 * w, 0.133], [0.262, 0.135 * w, 0.1]];
    armour('chest', [plate(cp, -1.28, 1.28, 10, 0.014, sq)], 'chest'); armour('chest', [plate(cp, Math.PI - 1.28, Math.PI + 1.28, 10, 0.014, sq)]);
    // the gilt seam: a mended crack across the breastplate on Bone, a hard centre ridge on Ink
    add('chest', 'gold', ink ? [band([[0.0, 0.162, 0.13], [0.262, 0.14, 0.107]].map(q => [q[0], q[1], q[2] + 0.006]), -0.05, 0.05, 2)]
      : [[-0.7, 0.24], [-0.35, 0.17], [-0.1, 0.19], [0.2, 0.09], [0.62, 0.06]].slice(0, -1).map((q, i, A) => { const nx = [[-0.35, 0.17], [-0.1, 0.19], [0.2, 0.09], [0.62, 0.06]][i], pt = (a, y) => { const R = 0.168, Z = y > 0.19 ? 0.127 : 0.146; return [Math.sin(a) * R, y, Math.cos(a) * Z]; }; const A0 = pt(q[0], q[1]), A1 = pt(nx[0], nx[1]), h = 0.006; return { pos: [A0[0], A0[1] - h, A0[2], A0[0], A0[1] + h, A0[2], A1[0], A1[1] - h, A1[2], A1[0], A1[1] + h, A1[2]], idx: [0, 2, 1, 1, 2, 3] }; }), 'chest');
    add('neck', 'dark', [loft([[-0.03, 0.058, 0.058], [0.17, 0.046, 0.05]], 8)]);
    armour('neck', [plate([[-0.035, 0.1, 0.094], [0.045, ink ? 0.085 : 0.074, ink ? 0.09 : 0.076]], 0, TAU, 10, 0.012)], 'gorget');
    // heads: Bone, a smooth closed mask with a mended seam and a plume; Ink, a flanged angular sallet
    if (!ink) {
      add('head', 'glaze', [loft([[0.0, 0.05, 0.06, 0, 0.03], [0.03, 0.072, 0.088, 0, 0.018], [0.1, 0.088, 0.108, 0, 0.004], [0.17, 0.088, 0.112, 0, -0.006], [0.225, 0.062, 0.084, 0, -0.012], [0.25, 0.02, 0.03, 0, -0.018]], 12)], 'mask');
      add('head', 'dark', [1, -1].map(s => xf(box(0, 0, 0, 0.05, 0.009, 0.014), rotM(0, s * 0.42, s * 0.12, s * 0.04, 0.122, 0.1))), 'mask');
      add('head', 'gold', [band([[0.03, 0.074, 0.092, 0, 0.018], [0.1, 0.09, 0.112, 0, 0.004], [0.17, 0.09, 0.116, 0, -0.006], [0.225, 0.064, 0.088, 0, -0.012]], -0.045, 0.045, 1), xf(loft([[0, 0.022, 0.022], [0.05, 0.014, 0.014]], 6), rotM(-0.7, 0, 0, 0, 0.215, -0.085))], 'mask');
    } else {
      add('head', 'glaze', [loft([[0.0, 0.045, 0.055, 0, 0.035], [0.05, 0.076, 0.098, 0, 0.018], [0.12, 0.09, 0.112], [0.185, 0.082, 0.106, 0, -0.012], [0.232, 0.05, 0.078, 0, -0.03], [0.25, 0.012, 0.045, 0, -0.045]], 6, 2),
        ...plate([[0.03, 0.07, 0.11, 0, 0.022], [0.1, 0.092, 0.152, 0, 0.004], [0.165, 0.09, 0.122, 0, -0.004]], -1.15, 1.15, 4, 0.01, 2), fin([[0.1, 0.17], [0.02, 0.275], [-0.13, 0.335], [-0.235, 0.33], [-0.15, 0.235], [-0.105, 0.14]], 0.016)], 'mask');
      add('head', 'gold', [fin([[0.156, 0.1], [0.128, 0.166], [0.102, 0.18], [0.021, 0.284], [-0.13, 0.345], [-0.13, 0.336], [0.02, 0.274], [0.098, 0.168], [0.12, 0.16], [0.135, 0.1]], 0.022), ...[1, -1].map(q => xf(box(0, 0, 0, 0.046, 0.007, 0.012), rotM(0, q * 0.62, q * 0.35, q * 0.05, 0.118, 0.112)))], 'mask');
    }
    add('head', 'dark', [loft([[0.02, 0.055, 0.07], [0.1, 0.072, 0.088], [0.18, 0.068, 0.084], [0.22, 0.03, 0.04]], 8)]); // what is under the mask
    // limbs: y along the bone, +z to the outside of the elbow and the front of the knee
    for (const s of ['R', 'L']) {
      add('ua' + s, 'cloth', [loft([[-0.03, 0.05, 0.05], [0.05, 0.056 * w, 0.056], [0.2, 0.046, 0.046], [0.31, 0.04, 0.042]], 8)]);
      const lames = ink ? [plate([[-0.085, 0.045, 0.06, 0, 0.02], [-0.045, 0.092, 0.115, 0, 0.012], [0.03, 0.105, 0.125, 0, 0.004]], -1.5, 1.5, 5, 0.012, 2.8), plate([[0.02, 0.085, 0.1], [0.095, 0.09, 0.112]], -1.35, 1.35, 5), plate([[0.085, 0.07, 0.082], [0.15, 0.074, 0.094]], -1.2, 1.2, 5)]
        : [plate([[-0.075, 0.03, 0.04, 0, 0.01], [-0.045, 0.074, 0.08, 0, 0.004], [0.01, 0.092, 0.096], [0.06, 0.09, 0.094]], -1.75, 1.75, 9), plate([[0.05, 0.076, 0.08], [0.115, 0.076, 0.082]], -1.5, 1.5, 8)];
      armour('ua' + s, lames, s === 'L' ? 'pauldron' : null);
      add('fa' + s, 'cloth', [loft([[-0.02, 0.042, 0.042], [0.08, 0.046, 0.046], [0.2, 0.034, 0.034], [0.27, 0.028, 0.028]], 8)]);
      armour('fa' + s, [plate([[0.055, 0.056, 0.058], [0.12, 0.056, 0.056], [0.235, 0.041, 0.041]], -2.4, 2.4, 8, 0.01), plate([[-0.045, 0.036, 0.05, 0, 0.012], [0, 0.055, 0.066, 0, 0.008], [0.05, 0.045, 0.054, 0, 0.004]], -1.2, 1.2, 5, 0.01)]);
      add('th' + s, 'cloth', [loft([[-0.05, 0.085, 0.09], [0.1, 0.088 * w, 0.095], [0.34, 0.062, 0.066], [0.47, 0.053, 0.056]], 10)]);
      armour('th' + s, [plate([[0.09, 0.098 * w, 0.106], [0.22, 0.088, 0.096], [0.375, 0.07, 0.076]], -1.35, 1.35, 7), plate([[0.395, 0.055, 0.062, 0, 0.008], [0.45, 0.068, 0.084, 0, 0.008], [0.505, 0.052, 0.062, 0, 0.004]], -1.4, 1.4, 6, 0.01)]);
      add('sh' + s, 'cloth', [loft([[0, 0.052, 0.054], [0.12, 0.06, 0.064, 0, -0.012], [0.3, 0.042, 0.045], [0.45, 0.034, 0.036]], 8)]);
      armour('sh' + s, [plate([[0.065, 0.066, 0.07], [0.2, 0.066, 0.068], [0.405, 0.047, 0.052]], -1.5, 1.5, 7), ...(ink ? [plate([[0.09, 0.066, 0.08, 0, -0.01], [0.38, 0.047, 0.054]], Math.PI - 1.1, Math.PI + 1.1, 5)] : [])]);
      add('ft' + s, ink ? 'dark' : 'cloth', [box(0, -0.09, 0.055, 0.088, 0.05, 0.255, 0.86, 0.9), box(0, -0.05, -0.012, 0.076, 0.07, 0.11, 0.85, 0.75)]);
      if (ink) armour('ft' + s, [plate([[-0.062, 0.05, 0.135, 0, 0.05], [-0.022, 0.044, 0.07, 0, 0.03]], -1.3, 1.3, 6, 0.008)]);
    }
    const finger = (x, y, z, l, c) => xf(box(0, 0, 0, 0.017, l, 0.018, 0.8, 0.8), rotM(c, 0, x * 1.6, x, y, z));
    for (const [n] of [['fistR'], ['fistL']]) add(n, 'dark', [box(0, -0.042, -0.012, 0.062, 0.085, 0.052, 0.95, 0.95), box(0, -0.036, 0.026, 0.05, 0.075, 0.03, 0.95, 0.9)]);
    add('openL', 'dark', [box(0, -0.015, 0, 0.074, 0.08, 0.026, 1.05, 1), finger(-0.028, 0.06, 0, 0.066, 0.22), finger(-0.009, 0.064, 0, 0.076, 0.12), finger(0.01, 0.063, 0, 0.073, 0.16), finger(0.028, 0.056, 0, 0.058, 0.26), xf(box(0, 0, 0, 0.019, 0.062, 0.02, 0.8, 0.8), rotM(0.35, 0, -0.95, -0.036, 0.008, 0))]);
    // the knife, y towards the tip
    this.bladeMat = new THREE.MeshStandardMaterial({ color: S.steel, roughness: 0.16, metalness: 0.75, flatShading: true, fog: false, emissive: 0x000000, side: THREE.DoubleSide });
    const cv = ink ? 0.03 : 0, bl = [0.05, 0.09, 0.16, 0.24, 0.295, BL].map((y, i) => [y, [0.015, 0.0205, 0.02, 0.0165, 0.01, 0.0006][i], 0.0048 * (1 - i * 0.14), cv * Math.pow(y / BL, 2) * -1, 0]);
    const blade = new THREE.Mesh(geo([loft(bl, 4, 2)]), this.bladeMat); blade.castShadow = true; this.b.knife.add(blade);
    add('knife', 'gold', [box(0, 0.042, 0, 0.066, 0.012, 0.02), loft([[-0.074, 0.013, 0.013], [-0.06, 0.017, 0.017], [-0.05, 0.012, 0.012]], 6)]); add('knife', 'dark', [loft([[-0.05, 0.013, 0.013], [0.045, 0.012, 0.012]], 6)]);
    // cloth that trails: a belt sash for both, a plume for Bone, a torn half-cape for Ink
    this.strips = ink ? [this.strip(6, 0.075, 0.085, S.rag, 'cape', 0.09), this.strip(6, 0.085, 0.09, S.rag, 'cape', -0.09), this.strip(5, 0.05, 0.075, S.rag, 'sash', 0.1)] : [this.strip(8, 0.05, 0.05, S.rag, 'plume', 0), this.strip(7, 0.055, 0.085, S.rag, 'sash', 0.11), this.strip(6, 0.045, 0.08, S.rag, 'sash', -0.03)];
    this.glow = new THREE.PointLight(0x4a9bff, 0, 3.2, 1.4); scene3.add(this.glow);
    // the blade's wake
    const TN = this.TN = 18; this.wake = []; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TN * 6), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TN * 6), 3));
    const ix = []; for (let i = 0; i < TN - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix);
    this.trail = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ ...additive, vertexColors: true, side: THREE.DoubleSide })); this.trail.frustumCulled = false; scene3.add(this.trail);
  }
  strip(n, w, l, mat, kind, ox) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * 6), 3)); const ix = []; for (let i = 0; i < n; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.castShadow = true; m.frustumCulled = false; this.root.add(m);
    return { m, n, w, l, kind, ox, p: Array.from({ length: n + 1 }, () => V3()), q: Array.from({ length: n + 1 }, () => V3()), fresh: true };
  }
  restore() { for (const k in this.pieces) this.pieces[k].forEach(m => (m.visible = true)); this.strips.forEach(s => (s.fresh = true)); this.wake.length = 0; }
  set(n, o, y, z) { const b = this.b[n], Y = y.clone().normalize(), Z = z.clone().addScaledVector(Y, -z.dot(Y)); if (Z.lengthSq() < 1e-6) Z.set(Y.y, Y.z, Y.x).addScaledVector(Y, -(Y.y * Y.x + Y.z * Y.y + Y.x * Y.z)); Z.normalize(); const X = V3().crossVectors(Y, Z); b.position.copy(o); b.quaternion.setFromRotationMatrix(M4.makeBasis(X, Y, Z)); }
  update(F, dt) {
    const j = F.j, dir = (a, b) => b.clone().sub(a);
    this.set('pelvis', j.P, V3(0, 1, 0).lerp(j.d1, 0.4), j.hf); this.set('belly', j.P.clone().addScaledVector(j.d1, 0.06), j.d1, j.hf.clone().lerp(j.cf, 0.5)); this.set('chest', j.B, j.d2, j.cf);
    this.set('neck', j.N, j.d2, j.cf.clone().lerp(j.hf2, 0.5)); this.set('head', j.H, j.hu.clone().addScaledVector(j.hf2, -0.0), j.hf2);
    if (this.b.head) { const Z = j.hf2.clone().normalize(), X = V3().crossVectors(j.hu, Z).normalize(), Y = V3().crossVectors(Z, X); this.b.head.quaternion.setFromRotationMatrix(M4.makeBasis(X, Y, Z)); }
    for (const s of ['R', 'L']) {
      const out = j.cr.clone().multiplyScalar(s === 'R' ? 1 : -1);
      this.set('ua' + s, j['sh' + s], dir(j['sh' + s], j['el' + s]), out.addScaledVector(j['ep' + s], 0.7).add(V3(0, 0.45, 0)));
      this.set('fa' + s, j['el' + s], dir(j['el' + s], j['wr' + s]), j['ep' + s]);
      this.set('th' + s, j['hip' + s], dir(j['hip' + s], j['kn' + s]), j['kp' + s]); this.set('sh' + s, j['kn' + s], dir(j['kn' + s], j['an' + s]), j['kp' + s]);
      const h = j['heel' + s], toe = j['toe' + s]; this.set('ft' + s, j['an' + s], V3(0, Math.cos(h), 0).addScaledVector(toe, Math.sin(h)), toe.clone().multiplyScalar(Math.cos(h)).add(V3(0, -Math.sin(h), 0)));
    }
    this.set('fistR', j.grip, j.blade, j.fore); this.set('knife', j.grip, j.blade, this.kz ? this.kz.clone().multiplyScalar(0.7).addScaledVector(j.fore, 0.3) : j.fore); this.kz = V3(0, 0, 1).applyQuaternion(this.b.knife.quaternion);
    const g = !!F.gripping; this.b.fistL.visible = g; this.b.openL.visible = !g;
    if (g) this.set('fistL', j.wrL.clone().addScaledVector(j.foreL, 0.05), j.palm, j.foreL); else this.set('openL', j.wrL.clone().addScaledVector(j.foreL, 0.02), j.palm.clone().addScaledVector(j.foreL, 0.7), F.f);
    // shield
    const sh = F.shield, on = sh.hot > 0.02 || sh.press > 0.02; if (F.dead) sh.hot *= 0.9;
    this.sh.t.value += dt; this.sh.age.value += dt; this.sh.hot.value = sh.hot; this.sh.press.value = sh.press * (1 - D.finish * 0.9); this.sh.k.value = sh.hot * 1.15 + sh.press * 0.3;
    if (sh.press > 0.02 && sh.at && sh.hot < 0.3) this.sh.at.value.copy(sh.at);
    this.shMesh.forEach(m => (m.visible = on && m.userData.of.visible));
    this.glow.color.setRGB(mix(0.25, 1, sh.press > sh.hot ? 1 : 0), mix(0.55, 0.12, sh.press > sh.hot ? 1 : 0), sh.press > sh.hot ? 0.05 : 1); this.glow.intensity = Math.max(sh.hot * 5, sh.press * 2.6) * (1 - D.finish); this.glow.position.copy(this.sh.at.value).addScaledVector(F.f, 0.25);
    // the blade tells its speed: cold white when fast, ember when slow enough to pass
    const slow = F.act && (F.act.type === 'slow' || F.act.type === 'killer' && D.t < 1.3), hot = this.bladeMat.emissive; hot.lerp(slow ? EMBER : BLACK, 1 - Math.exp(-dt * 18));
    this.wake.unshift([j.grip.clone().addScaledVector(j.blade, 0.2), F.tip.clone(), clamp((F.tipV - 1.4) / 7, 0, 1)]); if (this.wake.length > this.TN) this.wake.pop();
    const P = this.trail.geometry.attributes.position, C = this.trail.geometry.attributes.color;
    for (let i = 0; i < this.TN; i++) { const q = this.wake[Math.min(i, this.wake.length - 1)], a = Math.pow(1 - i / this.TN, 1.7) * q[2] * 0.8; P.setXYZ(i * 2, q[0].x, q[0].y, q[0].z); P.setXYZ(i * 2 + 1, q[1].x, q[1].y, q[1].z); C.setXYZ(i * 2, 0, 0, 0); this.id === 'ink' ? C.setXYZ(i * 2 + 1, a, a * 0.93, a * 0.88) : C.setXYZ(i * 2 + 1, a * 0.85, a * 0.95, a); }
    P.needsUpdate = C.needsUpdate = true;
    for (const s of this.strips) this.cloth(s, F, dt);
  }
  cloth(s, F, dt) {
    const j = F.j, back = j.cf.clone().negate(); let a, side, out;
    if (s.kind === 'plume') { a = j.H.clone().addScaledVector(j.hu, 0.235).addScaledVector(j.hf2, -0.12); side = j.cr; out = back; }
    else if (s.kind === 'cape') { a = j.N.clone().addScaledVector(j.d2, -0.03).addScaledVector(back, 0.14).addScaledVector(j.cr, s.ox); side = j.cr; out = back; }
    else { a = j.P.clone().add(V3(0, 0.07, 0)).addScaledVector(j.hr, s.ox * -1).addScaledVector(j.hf, s.ox < 0 ? -0.12 : 0.125); side = j.hr; out = s.ox < 0 ? j.hf.clone().negate() : j.hf; }
    if (s.fresh) { s.p.forEach((p, i) => { p.copy(a).add(V3(0, -i * s.l, 0)); s.q[i].copy(p); }); s.fresh = false; }
    const h = Math.min(dt, 1 / 40);
    s.p[0].copy(a);
    for (let i = 1; i <= s.n; i++) { const p = s.p[i], o = s.q[i], v = p.clone().sub(o).multiplyScalar(0.955); o.copy(p); p.add(v); p.y -= 9 * h * h; p.addScaledVector(out, 0.5 * h * h * (s.n - i)); }
    for (let k = 0; k < 5; k++) for (let i = 1; i <= s.n; i++) {
      const A = s.p[i - 1], B = s.p[i], d = B.clone().sub(A), L = d.length() || 1e-4, e = (L - s.l) / L; if (i === 1) B.addScaledVector(d, -e); else { A.addScaledVector(d, e / 2); B.addScaledVector(d, -e / 2); }
      if (s.kind === 'plume') { const h = B.clone().sub(j.H), k = h.dot(j.hf2) + 0.13; if (k > 0) B.addScaledVector(j.hf2, -k); continue; }
      const c = B.clone().sub(j.P); c.y = 0; const r = c.length(), lim = B.y > j.P.y ? 0.165 : 0.15; if (r < lim && r > 1e-4 && B.y > 0.45) B.addScaledVector(c, (lim - r) / r); if (B.y < 0.03) B.y = 0.03;
    }
    side = side.clone().multiplyScalar(0.62).addScaledVector(j.cf, s.ox < 0 ? -0.78 : 0.78).normalize();
    const P = s.m.geometry.attributes.position; for (let i = 0; i <= s.n; i++) { const p = s.p[i], w = s.w * (s.kind === 'plume' ? 0.5 + Math.sin(i / s.n * 2.9) * 0.6 : 0.8 + 0.35 * i / s.n) / 2; P.setXYZ(i * 2, p.x - side.x * w, p.y - side.y * w, p.z - side.z * w); P.setXYZ(i * 2 + 1, p.x + side.x * w, p.y + side.y * w, p.z + side.z * w); }
    P.needsUpdate = true; s.m.geometry.computeVertexNormals();
  }
}
const M4 = new THREE.Matrix4(), EMBER = new THREE.Color(3.2, 0.75, 0.12), BLACK = new THREE.Color(0, 0, 0);

// ---- Particles: shards, sparks, dust, flashes -----------------------------------------------------
const SH = 260, shards = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.034), std(0xffffff, 0.35), SH), sp = []; shards.castShadow = true; shards.frustumCulled = false; scene3.add(shards);
{ const g = shards.geometry; g.scale(1, 0.45, 1.25); for (let i = 0; i < SH; i++) { sp.push({ p: V3(0, -9, 0), v: V3(), r: new THREE.Euler(), w: V3(), s: 0 }); shards.setColorAt(i, new THREE.Color(1, 1, 1)); } }
let shN = 0;
function shatter(p, n, col, gold, dir, pw = 1) {
  for (let i = 0; i < n; i++) { const s = sp[shN = (shN + 1) % SH]; s.p.copy(p).add(V3(vrr(-0.1, 0.1), vrr(-0.12, 0.12), vrr(-0.1, 0.1))); s.v.set(vrr(-1.6, 1.6), vrr(0.6, 3.4), vrr(-1.6, 1.6)).addScaledVector(dir, vrr(0.4, 2.6)).multiplyScalar(pw); s.w.set(vrr(-14, 14), vrr(-14, 14), vrr(-14, 14)); s.s = vrr(0.45, 1.6); shards.setColorAt(shN, vr() < 0.16 ? gold : col); }
  shards.instanceColor.needsUpdate = true;
}
const SK = 140, sparks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.006, 0.006, 1), new THREE.MeshBasicMaterial({ ...additive, color: 0xffffff }), SK), sk = []; sparks.frustumCulled = false; scene3.add(sparks);
for (let i = 0; i < SK; i++) { sk.push({ p: V3(), v: V3(), t: 0, l: 1 }); sparks.setColorAt(i, new THREE.Color(1, 1, 1)); }
let skN = 0; const cA = new THREE.Color(1, 0.8, 0.45), cB = new THREE.Color(0.35, 0.7, 1.4), cR = new THREE.Color(1.4, 0.35, 0.1);
function spark(p, n, col, speed) { for (let i = 0; i < n; i++) { const s = sk[skN = (skN + 1) % SK]; s.p.copy(p); s.v.set(vrr(-1, 1), vrr(-0.5, 1), vrr(-1, 1)).normalize().multiplyScalar(vrr(0.3, 1) * speed); s.l = s.t = vrr(0.08, 0.24); sparks.setColorAt(skN, col); } sparks.instanceColor.needsUpdate = true; }
const DN = 90, dust = Array.from({ length: DN }, () => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0xcfc9bd, transparent: true, opacity: 0, depthWrite: false, fog: false })); m.position.y = -9; scene3.add(m); return { m, v: V3(), t: 0, l: 1, s: 1, a: 1 }; });
let dN = 0; function puff(p, n, k) { for (let i = 0; i < n; i++) { const d = dust[dN = (dN + 1) % DN]; d.m.position.copy(p).add(V3(vrr(-0.08, 0.08), 0.03, vrr(-0.08, 0.08))); d.v.set(vrr(-0.7, 0.7), vrr(0.1, 0.45), vrr(-0.7, 0.7)).multiplyScalar(k); d.l = d.t = vrr(0.5, 1.2); d.s = vrr(0.12, 0.34); d.a = 0.17 * k; } }
const flashes = Array.from({ length: 8 }, () => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ ...additive, map: soft })); m.visible = false; scene3.add(m); return { m, t: 0, l: 1, s: 1 }; });
let fN = 0; function flash(p, col, s, l) { const f = flashes[fN = (fN + 1) % 8]; f.m.position.copy(p); f.m.material.color.copy(col); f.s = s; f.t = f.l = l; f.m.visible = true; }
// the shield's skin where a blade lands: a hexed ripple facing the blow
const ripples = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ ...additive, side: THREE.DoubleSide, uniforms: { u: { value: 0 }, c: { value: new THREE.Color() } }, vertexShader: 'varying vec2 q; void main(){ q=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform float u; uniform vec3 c; varying vec2 q; float hex(vec2 p){ p=abs(p); return max(dot(p,vec2(.5,.866)),p.x); }
  void main(){ float r=length(q); vec2 s=vec2(1.,1.732); vec2 g=q*7.; vec2 a=mod(g,s)-s*.5, b=mod(g-s*.5,s)-s*.5; vec2 h=dot(a,a)<dot(b,b)?a:b; float edge=smoothstep(.36,.5,hex(h));
  float wave=exp(-pow((r-u*.95)*7.,2.)); float a2=(wave*(.35+edge)+edge*exp(-r*4.)*(1.-u))*(1.-u)*smoothstep(1.,.7,r); gl_FragColor=vec4(c*a2*1.7,1.); }` })); m.visible = false; scene3.add(m); return { m, t: 9, l: 0.24 }; });
let rN = 0; function ripple(p, dir, col, s) { const r = ripples[rN = (rN + 1) % 6]; r.m.position.copy(p); r.m.lookAt(p.clone().addScaledVector(dir, -1).addScaledVector(cam.position.clone().sub(p).normalize(), 0.9)); r.m.scale.setScalar(s); r.m.material.uniforms.c.value.copy(col); r.t = 0; r.m.visible = true; }
const motes = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ ...additive, map: soft, size: 0.03, color: 0xaab4c4, opacity: 0.55 })), mv = [];
{ const N = CHEAP ? 60 : 340, a = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const r = 3.6 * Math.sqrt(vr()), q = vr() * TAU; a[i * 3] = Math.cos(q) * r; a[i * 3 + 1] = vr() * 4.5; a[i * 3 + 2] = Math.sin(q) * r; mv.push(vr() * 9); } motes.geometry.setAttribute('position', new THREE.BufferAttribute(a, 3)); motes.frustumCulled = false; scene3.add(motes); }

const fig = { bone: new Figure('bone'), ink: new Figure('ink') };
let shake = 0; const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PIECE = { 1: 'pauldron', 2: 'chest', 3: 'mask' };
function drain() {
  for (const e of fxq) {
    sound(e);
    switch (e.type) {
      case 'clash': spark(e.p, 8 + 14 * e.v | 0, cA, 5.5); flash(e.p, cA, 0.35 * e.v + 0.12, 0.09); shake = Math.max(shake, 0.35 * e.v); break;
      case 'bounce': { const f = fig[e.who.id]; f.sh.at.value.copy(e.p); f.sh.age.value = 0; ripple(e.p, e.dir, cB, 0.62 * e.v + 0.2); spark(e.p, 6, cB, 3.5); flash(e.p, cB, 0.42 * e.v, 0.1); shake = Math.max(shake, 0.28 * e.v); break; }
      case 'slap': spark(e.p, 3, cA, 2); break;
      case 'step': if (e.v > 0.3) puff(e.p, 1 + e.v * 2 | 0, 0.5 + e.v * 0.5); break;
      case 'stagger': puff(e.p, 6, 1); break;
      case 'break': {
        const f = fig[e.who.id], S = f.S, n = PIECE[e.piece] || 'gorget'; const hide = e.last ? ['mask', 'gorget', 'chest', 'pauldron'] : [n];
        hide.forEach(k => f.pieces[k].forEach(m => { if (m.visible && !(k === 'mask' && !e.last)) m.visible = false; }));
        shatter(e.p, e.last ? 90 : 42, S.glaze.color, S.gold.color, e.dir, e.last ? 1.25 : 1); spark(e.p, 24, cR, 5); flash(e.p, cR, e.last ? 1.3 : 0.8, 0.16); ripple(e.p, e.dir, cR, 1.1); shake = 1; break;
      }
      case 'reset': for (const k in fig) fig[k].restore(); sp.forEach(s => (s.s = 0)); break;
    }
  }
  fxq.length = 0;
}

// ---- Camera ---------------------------------------------------------------------------------------
const VIEWS = [{ n: 'Side', d: 4.15, h: 1.05, y: 0.93, yaw: 0 }, { n: 'Close', d: 2.9, h: 1.35, y: 1.12, yaw: 0.42 }, { n: 'High', d: 5.6, h: 3.7, y: 0.75, yaw: 0.22 }];
const view = { i: 0, yaw: Math.PI / 2, d: 5, h: 1.2, y: 1, off: 0, up: 0, zoom: 1, push: 0, mid: V3(), first: true };
const O4 = new THREE.Object3D();
function drawDuel(real) {
  drain();
  const [A, B] = D.F, k = D.scale, dt = real * k * (D.slow > 0 ? D.slowTo : 1) * (D.stop > 0 ? 0.1 : 1);
  fig.bone.update(A, dt); fig.ink.update(B, dt);
  // particles
  for (let i = 0; i < SH; i++) { const s = sp[i]; if (s.s > 0) { s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt); if (s.p.y < 0.02) { s.p.y = 0.02; s.v.y *= -0.32; s.v.x *= 0.6; s.v.z *= 0.6; s.w.multiplyScalar(0.5); } s.r.x += s.w.x * dt; s.r.y += s.w.y * dt; s.r.z += s.w.z * dt; } O4.position.copy(s.p); O4.rotation.copy(s.r); O4.scale.setScalar(s.s || 0.0001); O4.updateMatrix(); shards.setMatrixAt(i, O4.matrix); } shards.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < SK; i++) { const s = sk[i]; s.t -= dt; if (s.t > 0) { s.v.y -= 7 * dt; s.v.multiplyScalar(Math.exp(-dt * 4)); s.p.addScaledVector(s.v, dt); O4.position.copy(s.p); O4.lookAt(s.p.x + s.v.x, s.p.y + s.v.y, s.p.z + s.v.z); O4.scale.set(s.t / s.l, s.t / s.l, Math.max(0.01, s.v.length() * 0.022)); } else O4.scale.setScalar(0.00001); O4.updateMatrix(); sparks.setMatrixAt(i, O4.matrix); } sparks.instanceMatrix.needsUpdate = true;
  for (const d of dust) if (d.t > 0) { d.t -= dt; const u = Math.max(0, d.t / d.l); d.v.multiplyScalar(Math.exp(-dt * 2.4)); d.m.position.addScaledVector(d.v, dt); d.m.scale.setScalar(d.s * (1.9 - u)); d.m.material.opacity = d.a * u * Math.min(1, (1 - u) * 8) * (1 - D.finish * 0.6); }
  for (const f of flashes) if (f.t > 0) { f.t -= dt; const u = Math.max(0, f.t / f.l); f.m.scale.setScalar(f.s * (1.5 - u * 0.5)); f.m.material.opacity = u; if (f.t <= 0) f.m.visible = false; }
  for (const r of ripples) if (r.m.visible) { r.t += dt; r.m.material.uniforms.u.value = r.t / r.l; if (r.t > r.l) r.m.visible = false; }
  const mp = motes.geometry.attributes.position; for (let i = 0; i < mv.length; i++) { mv[i] += dt; mp.array[i * 3] += Math.sin(mv[i] * 0.7) * 0.0006; mp.array[i * 3 + 1] -= dt * 0.045; if (mp.array[i * 3 + 1] < 0) mp.array[i * 3 + 1] = 4.5; } mp.needsUpdate = true;
  // the round-winning blow: the hall burns out to amber and the two become silhouettes
  const f = smooth(D.finish); scene3.fog.color.lerpColors(NIGHT, AMBER, f); scene3.background.copy(scene3.fog.color); scene3.fog.near = mix(6, 2.5, f); scene3.fog.far = mix(21, 7.5, f);
  key.intensity = (view.i === 2 ? 4.6 : 6.4) * (1 - f * 0.97); rim.intensity = 2.6 * (1 - f); front.intensity = 0.5 * (1 - f); amb.intensity = 0.34 * (1 - f * 0.93); scene3.environmentIntensity = 0.55 * (1 - f * 0.95); shaft.material.uniforms.k.value = 1 - f; sun.material.opacity = f; motes.material.opacity = 0.55 * (1 - f);
  // camera: square to the line between them, easing in when a slow blade is on its way
  const V = VIEWS[view.i], mid = A.pos.clone().add(B.pos).multiplyScalar(0.5), sep = A.pos.distanceTo(B.pos), ab = B.pos.clone().sub(A.pos), slow = [A, B].some(F => F.act && F.act.type === 'slow'), K = view.first ? 1 : 1 - Math.exp(-real * 3.2);
  let want = Math.atan2(ab.z, ab.x) + Math.PI / 2 + V.yaw; let dy = want - view.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); view.yaw += dy * K;
  view.push += ((slow ? 1 : D.phase === 'kill' ? 0.8 : 0) - view.push) * (view.first ? 1 : 1 - Math.exp(-real * 4)); view.mid.lerp(mid, view.first ? 1 : 1 - Math.exp(-real * 7));
  const narrow = Math.max(1, 1.55 / cam.aspect), dist = (V.d + Math.max(0, sep - 1.3) * 0.75) * narrow * view.zoom * (1 - 0.24 * view.push); view.d += (dist - view.d) * K; view.h += (V.h + view.up + view.push * 0.42 - view.h) * K; view.y += (V.y + view.push * 0.1 - view.y) * K; view.first = false;
  shake *= Math.exp(-real * 13); const q = shake * shake * 0.05 * tune.shake * (CALM ? 0 : 1), a = view.yaw + view.off;
  // never back into the crowd: on a narrow screen widen the lens instead
  const room = Math.max(2, 6.9 - (view.mid.x * Math.cos(a) + view.mid.z * Math.sin(a))), cd = Math.min(view.d, room), fov = clamp(2 * Math.atan(Math.tan(Math.PI / 12) * view.d / cd) * 180 / Math.PI, 20, 80);
  if (Math.abs(cam.fov - fov) > 0.02) { cam.fov = fov; cam.updateProjectionMatrix(); }
  cam.position.set(view.mid.x + Math.cos(a) * cd + vrr(-q, q), Math.max(0.15, view.h + vrr(-q, q)), view.mid.z + Math.sin(a) * cd); cam.lookAt(view.mid.x, view.y + vrr(-q, q), view.mid.z);
  sun.position.set(view.mid.x - Math.cos(a) * 9, 1.9, view.mid.z - Math.sin(a) * 9); sun.lookAt(cam.position);
  gl.render(scene3, cam);
}
