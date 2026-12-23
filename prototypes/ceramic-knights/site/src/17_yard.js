// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 17 yard: the kiln-yard at dusk. Sky, lights, fired-tile floor, bottle kilns,
// flames, embers and smoke, the stands and their crowd, the houses' banners.
// ============================================================================
// Everything that moves here (flames, embers, smoke, crowd, windmill lights) is
// animated in vertex or fragment shaders from two shared uniforms, uT (s) and
// uHype (0..1), so the yard costs no CPU a frame beyond the banners.
const YARD = { curb: 2.3, standGap: 0.7, tiers: 4, tierD: 0.85, tierH: 0.42, seat: 0.52, fill: 0.86 };
const FLAME_FS = `uniform float uT; varying vec2 vUv; varying float vPh;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec2 u = vUv; float t = uT * 1.7 + vPh * 10.0;
  float n = n2(vec2(u.x * 3.5 + vPh * 7.0, u.y * 3.0 - t * 1.6)) * 0.6 + n2(vec2(u.x * 8.0, u.y * 6.0 - t * 2.9 + vPh)) * 0.4;
  float x = (u.x - 0.5) * 2.0 + (n - 0.5) * 0.9 * u.y;
  float body = 1.0 - smoothstep(0.0, 0.85 * (1.0 - u.y) + 0.08, abs(x));
  float a = body * smoothstep(1.0, 0.25, u.y + (n - 0.35) * 0.55) * smoothstep(0.0, 0.08, u.y);
  vec3 c = mix(vec3(1.5, 0.24, 0.02), vec3(2.0, 0.95, 0.22), clamp(a * 1.5 - u.y * 0.7, 0.0, 1.0));
  gl_FragColor = vec4(c * a, a); }`;
const DRIFT_VS = `attribute vec4 seed; uniform float uT, uScale; uniform vec3 uBox; uniform float uRise, uSize, uGrow; varying float vA; varying float vS;
void main(){
  float life = fract(uT * uRise * (0.6 + 0.8 * seed.w) + seed.y); vec3 p = position;
  p += vec3((seed.x - 0.5) * uBox.x, life * uBox.y, (seed.z - 0.5) * uBox.z);
  p.x += sin(uT * (0.4 + seed.w) + seed.x * 40.0) * 0.35 * (0.3 + life) + life * 0.8; p.z += cos(uT * (0.3 + seed.x) + seed.z * 40.0) * 0.35 * (0.3 + life);
  vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uSize * (0.5 + seed.w) * mix(1.0, uGrow, life) * uScale / -mv.z, 1.0, 256.0);
  vS = seed.w; vA = smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.55, 1.0, life)); }`;

function buildWorld(R) {
  const scene = new T.Scene();
  const U = { uT: { value: 0 }, uHype: { value: 0.2 }, uScale: { value: 800 } };
  scene.fog = new T.Fog(new T.Color(0x4a3a4c), 18, 95);
  // --- sky: ember horizon under a violet dusk, banded cloud, first stars
  const skyMat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { uT: U.uT },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform float uT;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
void main(){ vec3 d = normalize(vD); float y = d.y;
  vec3 sunD = normalize(vec3(-0.8, 0.07, 0.6)); float s = max(0.0, dot(d, sunD));
  vec3 zen = vec3(0.022, 0.03, 0.085), mid = vec3(0.13, 0.085, 0.19), low = vec3(0.62, 0.23, 0.13), hot = vec3(1.7, 0.62, 0.16);
  vec3 c = mix(low, mid, smoothstep(0.0, 0.22, y)); c = mix(c, zen, smoothstep(0.15, 0.75, y));
  c += hot * (pow(s, 6.0) * 0.35 + pow(s, 60.0) * 0.8) * smoothstep(0.5, 0.0, y);
  vec2 q = d.xz / (0.18 + max(0.0, y)); float cl = n2(q * 1.1 + uT * 0.006) * 0.6 + n2(q * 2.7 - uT * 0.009) * 0.4; cl = smoothstep(0.5, 0.82, cl) * smoothstep(0.02, 0.16, y) * smoothstep(0.85, 0.35, y);
  c = mix(c, mix(vec3(0.2, 0.11, 0.17), vec3(1.2, 0.42, 0.2), pow(s, 2.0)), cl * 0.6);
  vec2 gp = vec2(atan(d.z, d.x) * 90.0, y * 130.0), g = floor(gp); float st = step(0.9945, h2(g)) * smoothstep(0.17, 0.04, length(fract(gp) - 0.5)); c += st * vec3(1.3, 1.35, 1.6) * smoothstep(0.2, 0.6, y) * (0.5 + 0.5 * sin(uT * 2.0 + g.x)) * (1.0 - cl);
  if (y < 0.0) c = mix(low * 0.35, vec3(0.05, 0.04, 0.05), smoothstep(0.0, -0.2, y));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}` });
  const sky = new T.Mesh(new T.SphereGeometry(140, 32, 24), skyMat); sky.renderOrder = -10; scene.add(sky);
  // what the glaze reflects: the same sky, two kiln mouths and a cool window of moonlight
  const env = new T.Scene(); env.add(new T.Mesh(new T.SphereGeometry(20, 32, 16), skyMat));
  const glow = (x, y, z, r, c) => { const m = new T.Mesh(new T.SphereGeometry(r, 12, 8), new T.MeshBasicMaterial({ color: new T.Color(...c) })); m.position.set(x, y, z); env.add(m); };
  glow(-7, 3.2, 5, 0.9, [7, 4.2, 2.2]); glow(0, 1.4, -8, 0.8, [5, 1.9, 0.6]); glow(7, 1.6, 4, 0.6, [4, 1.6, 0.6]); glow(5, 7, -5, 1.2, [1.2, 1.5, 2.6]);
  scene.environment = new T.PMREMGenerator(R).fromScene(env, 0.03).texture;
  // --- lights: the last low sun with shadows, a cool rim against it, firelight from the kilns
  scene.add(new T.HemisphereLight(0x7f8cc8, 0x4a3026, 0.42));
  const sun = new T.DirectionalLight(0xffc69c, 1.65); sun.castShadow = true; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025;
  scene.add(sun); scene.add(sun.target);
  const rim = new T.DirectionalLight(0x8fa8ff, 0.85); rim.position.set(6, 6, -7); scene.add(rim);
  const fires = []; for (let i = 0; i < 4; i++) { const l = new T.PointLight(0xff8a3a, 0, 15, 2); scene.add(l); fires.push({ l, base: 0, ph: i * 2.3 }); }
  // --- the country beyond: dark grass, hills, far kilns with lit mouths
  const grassT = mkTex(mkCanvas(512, 512, (g) => {
    g.fillStyle = '#6f7047'; g.fillRect(0, 0, 512, 512); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 7000; i++) { const v = r(); g.fillStyle = `rgba(${60 + v * 70},${68 + v * 60},${34 + v * 30},.28)`; g.fillRect(r() * 512, r() * 512, 1 + r() * 3, 2 + r() * 5); }
  })); grassT.repeat.set(26, 26);
  const ground = new T.Mesh(new T.CircleGeometry(110, 64), new T.MeshStandardMaterial({ map: grassT, roughness: 0.97, color: 0x8f8a80 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.14; ground.receiveShadow = true; scene.add(ground);
  let hs = 5; const hr = () => (hs = (hs * 16807) % 2147483647) / 2147483647;
  const hills = []; for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2 + hr() * 0.3, d = 58 + hr() * 20; hills.push([new T.ConeGeometry(11 + hr() * 11, 4 + hr() * 8, 7, 1), 0x4a4152, mat4(Math.cos(a) * d, 0.5, Math.sin(a) * d, 0, hr() * 3, 0, 1, 1, 0.7)]); }
  scene.add(new T.Mesh(mergeColored(hills), new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })));
  const bottle = (r, h, n = 14) => new T.LatheGeometry([[r * 0.98, 0], [r, h * 0.06], [r * 0.99, h * 0.3], [r * 0.86, h * 0.45], [r * 0.58, h * 0.62], [r * 0.36, h * 0.78], [r * 0.3, h * 0.94], [r * 0.36, h * 0.96], [r * 0.36, h], [r * 0.24, h]].map(([x, y]) => new T.Vector2(x, y)), n);
  const far = [], lit = []; for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + hr() * 0.5, d = 36 + hr() * 14, r = 1.6 + hr() * 1.5, h = r * 3.4, x = Math.cos(a) * d, z = Math.sin(a) * d; far.push([bottle(r, h, 9), 0x5a4048, mat4(x, 0, z)]); lit.push([new T.CircleGeometry(r * 0.28, 8), 0xffffff, mat4(x - Math.cos(a) * r * 1.02, r * 0.4, z - Math.sin(a) * r * 1.02, 0, -a - Math.PI / 2)]); }
  scene.add(new T.Mesh(mergeColored(far), new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })));
  scene.add(new T.Mesh(mergeColored(lit), new T.MeshBasicMaterial({ color: new T.Color(0.5, 0.09, 0.012), side: T.DoubleSide, fog: false })));

  // --- the floor: fired tiles, one 6 m square repeating without a seam, a sun-star ring in its middle
  const tile = (colour) => mkCanvas(1024, 1024, (g, w, h) => {
    let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, N = 16, q = w / N;
    g.fillStyle = colour ? '#3b302f' : '#fff'; g.fillRect(0, 0, w, h);
    for (let j = 0; j < N; j++) for (let i = -1; i < N; i++) {
      const v = r(), x = i * q + (j % 2 ? q / 2 : 0), y = j * q, m = 2.2;
      const col = colour ? `rgb(${104 + v * 24 | 0},${84 + v * 18 | 0},${76 + v * 16 | 0})` : `rgb(${v * 70 + 120 | 0},${v * 70 + 120 | 0},${v * 70 + 120 | 0})`;
      g.fillStyle = col; for (const dx of i === -1 || x + q > w ? [0, w, -w] : [0]) { g.beginPath(); g.rect(x + dx + m, y + m, q - 2 * m, q - 2 * m); g.fill(); }
    }
    // blown sand and scuffs, soft and wrapped
    for (let i = 0; i < 90; i++) { const x = r() * w, y = r() * h, R2 = 40 + r() * 130, a = colour ? `rgba(${138 + r() * 24 | 0},${112 + r() * 18 | 0},${92 + r() * 14 | 0},.13)` : 'rgba(255,255,255,.16)'; for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { if (x + dx + R2 < 0 || x + dx - R2 > w || y + dy + R2 < 0 || y + dy - R2 > h) continue; const rg = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, R2); rg.addColorStop(0, a); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(x + dx - R2, y + dy - R2, 2 * R2, 2 * R2); } }
  });
  // the ring under each pair: a decal over the tiles
  const ringC = mkCanvas(1024, 1024, (g, w, h) => {
    g.save(); g.translate(w / 2, h / 2);
    const colour = true, px = w / TILE, ring = (a, b, c) => { g.beginPath(); g.arc(0, 0, b * px, 0, Math.PI * 2); g.arc(0, 0, a * px, Math.PI * 2, 0, true); g.fillStyle = c; g.fill(); };
    if (colour) {
      ring(2.42, 2.6, 'rgba(70,48,42,.85)'); ring(2.47, 2.55, 'rgba(214,160,78,.75)');
      for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; g.fillStyle = i % 2 ? 'rgba(74,86,120,.6)' : 'rgba(150,62,44,.6)'; g.beginPath(); g.arc(0, 0, 2.38 * px, a, a + Math.PI / 24 - 0.02); g.arc(0, 0, 2.2 * px, a + Math.PI / 24 - 0.02, a, true); g.fill(); }
      g.fillStyle = 'rgba(196,146,84,.2)'; g.beginPath(); for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2, rr2 = (i % 2 ? 0.62 : i % 4 ? 0.95 : 1.3) * px; g.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2); } g.closePath(); g.fill();
    }
    g.restore();

  });
  const floorT = mkTex(tile(true)), roughT = mkTex(tile(false), false); floorT.anisotropy = roughT.anisotropy = 8;
  const patchGeo = new T.PlaneGeometry(TILE, TILE);
  const floorMat = new T.MeshStandardMaterial({ map: floorT, roughnessMap: roughT, roughness: 1.0, envMapIntensity: 0.35, color: 0xb4aca8 });
  const patchMat = new T.MeshStandardMaterial({ map: mkTex(ringC), roughness: 0.7, envMapIntensity: 0.5, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const outerMat = new T.MeshStandardMaterial({ color: 0x5c4c46, roughness: 0.95, envMapIntensity: 0.4 });

  // --- the yard: rebuilt for the size of the field
  const field = new T.Group(); field.name = 'field'; scene.add(field);
  let banners = [], owned = [], cur = 1; const sides = ['aurel', 'vesper'];
  const own = (o) => { owned.push(o); field.add(o); return o; };
  const solid = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, flatShading: true, envMapIntensity: 0.45 });
  const glazed = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 0.7, flatShading: false });
  const fireM = new T.ShaderMaterial({ uniforms: { uT: U.uT }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fragmentShader: FLAME_FS,
    vertexShader: `varying vec2 vUv; varying float vPh; attribute vec4 iF; void main(){ vUv = uv; vPh = fract(iF.x * 1.37 + iF.z * 2.11);
      vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vec3 p = iF.xyz + r * position.x * iF.w * 0.8 + vec3(0.0, position.y * iF.w * 1.5, 0.0);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }` });
  // a kiln mouth: white-hot low in the middle, red at the bricks, breathing
  const mouthMat = new T.ShaderMaterial({ uniforms: { uT: U.uT }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; uniform float uT; void main(){ float r = length((vUv - vec2(0.5, 0.36)) * vec2(1.0, 0.85)) * 2.0; r += 0.05 * sin(uT * 3.1 + vUv.x * 9.0) * sin(uT * 2.3 + vUv.y * 7.0); vec3 c = mix(vec3(1.5, 0.6, 0.14), vec3(0.85, 0.15, 0.02), smoothstep(0.0, 0.6, r)); c = mix(c, vec3(0.16, 0.02, 0.01), smoothstep(0.75, 1.3, r)); gl_FragColor = vec4(c, 1.0); }' });
  const drift = (n, box, rise, size, grow, fs, blending) => {
    const g = new T.BufferGeometry(), s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = hr();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('seed', new T.BufferAttribute(s, 4));
    const m = new T.Points(g, new T.ShaderMaterial({ uniforms: { uT: U.uT, uScale: U.uScale, uBox: { value: v3(...box) }, uRise: { value: rise }, uSize: { value: size }, uGrow: { value: grow } }, vertexShader: DRIFT_VS, fragmentShader: fs, transparent: true, depthWrite: false, blending }));
    m.frustumCulled = false; m.renderOrder = 4; return m;
  };
  const EMBER_FS = 'varying float vA, vS; void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.05, r); gl_FragColor = vec4(mix(vec3(2.4, 0.55, 0.08), vec3(3.2, 1.7, 0.5), vS) * a * vA, a * vA); }';
  const SMOKE_FS = 'varying float vA, vS; void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, r); gl_FragColor = vec4(mix(vec3(0.16, 0.11, 0.13), vec3(0.34, 0.2, 0.18), vS), a * vA * 0.16); }';
  const embers = drift(still ? 60 : 200, [26, 7, 26], 0.09, 0.035, 0.5, EMBER_FS, T.AdditiveBlending); scene.add(embers);

  const bannerCloth = (h) => mkCanvas(192, 384, (g, w, hh) => {
    g.fillStyle = hex(h.cloth); g.fillRect(0, 0, w, hh); g.fillStyle = hex(h.glaze); g.globalAlpha = 0.9; g.fillRect(w * 0.32, 0, w * 0.36, hh); g.globalAlpha = 1;
    g.fillStyle = hex(h.trim); g.fillRect(0, 0, w, 14); g.fillRect(0, hh - 60, w, 8);
    g.save(); g.translate(w / 2, hh * 0.42); g.fillStyle = hex(h.cloth); g.beginPath(); g.arc(0, 0, 62, 0, 7); g.fill(); g.fillStyle = hex(h.trim); g.beginPath();
    const n = h.charge === 'sun' ? 12 : 4, r1 = h.charge === 'sun' ? 29 : 15; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2 + (n === 4 ? Math.PI / 2 : 0), r = i % 2 ? r1 : 54; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.restore();
    g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(w * 0.25, hh); g.lineTo(w / 2, hh - 44); g.lineTo(w * 0.75, hh); g.fill();
  });
  const mkBanner = (side, x, y, z, rot, w = 1.0, h = 2.1) => {
    const geo = new T.PlaneGeometry(w, h, 5, 9); geo.translate(0, -h / 2, 0);
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.85, alphaTest: 0.5 })); m.position.set(x, y, z); m.rotation.y = rot; m.castShadow = true; own(m);
    banners.push({ m, side, base: geo.attributes.position.array.slice(), ph: x * 0.7 + z, h });
  };
  function paintBanners() {
    const tx = sides.map((id) => mkTex(bannerCloth(HOUSES[id])));
    for (const b of banners) { b.m.material.map && b.m.material.map !== tx[b.side] && b.m.material.map.dispose(); b.m.material.map = tx[b.side]; b.m.material.needsUpdate = true; }
    if (crowd) { const c = new T.Color(), cs = [0, 1].map((s) => [HOUSES[sides[s]].cloth, HOUSES[sides[s]].glaze2, HOUSES[sides[s]].trim]); for (let i = 0; i < crowd.count; i++) { const k = crowd.userData.k[i]; if (k.fan) { c.set(cs[k.side][Math.floor(k.r * 3)]); const lum = c.r * 0.21 + c.g * 0.72 + c.b * 0.07; if (lum > 0.3) c.multiplyScalar(0.3 / lum); } else c.setHSL(0.02 + k.r * 0.12, 0.28, 0.2 + k.r * 0.22); crowd.setColorAt(i, c); } crowd.instanceColor.needsUpdate = true; }
  }
  // --- the crowd: one instanced figure; arms go up and feet leave the boards as uHype rises
  let crowd = null;
  const crowdGeo = (() => {
    const parts = [[[new T.CylinderGeometry(0.17, 0.15, 0.34, 7), 0xffffff, mat4(0, 0.33, 0)], [new T.CylinderGeometry(0.15, 0.17, 0.18, 7), 0x4a3a34, mat4(0, 0.09, 0)]], [[new T.SphereGeometry(0.11, 8, 6), 0xffffff, mat4(0, 0.61, 0)]], [[new T.CylinderGeometry(0.17, 0.185, 0.025, 9), 0x6a5038, mat4(0, 0.665, 0)], [new T.SphereGeometry(0.108, 8, 3, 0, 7, 0, 1.5), 0x7a5c40, mat4(0, 0.665, 0, 0, 0, 0, 1, 0.75)]]].map(mergeColored);
    const arms = mergeColored([1, -1].map((s) => [new T.BoxGeometry(0.06, 0.3, 0.06), 0xffffff, mat4(0.17 * s, 0.34, 0.03, 0, 0, 0.22 * s)]));
    const all = [...parts, arms], g = new T.BufferGeometry(), cat = (n) => { const o = new Float32Array(all.reduce((k, x) => k + x.attributes[n].array.length, 0)); let i = 0; for (const x of all) { o.set(x.attributes[n].array, i); i += x.attributes[n].array.length; } return new T.BufferAttribute(o, 3); };
    for (const n of ['position', 'normal', 'color']) g.setAttribute(n, cat(n));
    const arm = new Float32Array(g.attributes.position.count); let na = 0; all.forEach((x, i) => { const k = x.attributes.position.count; arm.fill([0, -1, -2, 1][i], na, na + k); na += k; }); g.setAttribute('aArm', new T.BufferAttribute(arm, 1)); return g;
  })();
  const crowdMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
  crowdMat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = U.uT; sh.uniforms.uHype = U.uHype;
    sh.vertexShader = 'uniform float uT, uHype; attribute float aArm; attribute float iPh;\n' + sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      // heads take a skin tone, hats their straw, everything else the cloth of the side they back
      if (aArm < -1.5) vColor.xyz = color * (0.55 + 0.7 * fract(iPh * 5.7)); else if (aArm < -0.5) vColor.xyz = mix(vec3(0.62, 0.34, 0.2), vec3(0.16, 0.075, 0.045), fract(iPh * 11.3));`).replace('#include <begin_vertex>', `vec3 transformed = position;
      float keen = clamp(uHype * 1.5 - fract(iPh * 7.3) * 0.55, 0.0, 1.0);
      float beat = abs(sin(uT * (4.2 + 2.0 * fract(iPh * 3.1)) + iPh * 40.0));
      if (aArm < -1.5 && fract(iPh * 3.7) > 0.5) transformed *= vec3(0.0);
      if (aArm > 0.5) { transformed.y += keen * (0.42 + 0.1 * beat); transformed.x *= 1.0 - 0.15 * keen; }
      transformed.y += keen * beat * 0.17; transformed.x += sin(uT * 0.9 + iPh * 30.0) * 0.03 * transformed.y; transformed.z += keen * 0.08 * transformed.y;`);
  };
  crowdMat.customProgramCacheKey = () => 'crowd-stand';

  function setField(n) {
    cur = n; for (const o of owned) { field.remove(o); if (o.geometry && o.geometry !== crowdGeo) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }
    owned = []; banners = [];
    const E = n * TILE, h = E / 2 + YARD.curb, L = [], P = [], flames = [];   // L: matt solids, P: glazed
    // floor out to the curb
    const fg = new T.PlaneGeometry(2 * h, 2 * h), uv = fg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - 0.5) * 2 * h / TILE + n / 2, (uv.getY(i) - 0.5) * 2 * h / TILE + n / 2);
    const fl = own(new T.Mesh(fg, floorMat)); fl.rotation.x = -Math.PI / 2; fl.position.y = 0; fl.receiveShadow = true;
    const ap = own(new T.Mesh(new T.CircleGeometry(h + 13, 40), outerMat)); ap.rotation.x = -Math.PI / 2; ap.position.y = -0.06; ap.receiveShadow = true;
    // curb of glazed brick, blue and white and brick red
    const nb = Math.round(2 * h / 0.5), cb = [0x2f4f86, 0xe6dcc6, 0x9a4630];
    for (let i = 0; i < nb; i++) for (let s = 0; s < 4; s++) { const u = -h + (i + 0.5) * 2 * h / nb, a = s % 2 ? [u, (s - 2) * h] : [(s - 1) * h, u]; P.push([new T.BoxGeometry(s % 2 ? 2 * h / nb - 0.02 : 0.22, 0.3, s % 2 ? 0.22 : 2 * h / nb - 0.02), cb[(i + s) % 3], mat4(a[0], 0.14, a[1])]); }
    // the stands along both long sides
    const seats = [], sx = h + YARD.standGap;
    for (const s of [-1, 1]) {
      for (let t = 0; t < YARD.tiers; t++) { const H = 0.45 + t * YARD.tierH, x = s * (sx + (t + 0.5) * YARD.tierD); L.push([new T.BoxGeometry(YARD.tierD, H, 2 * h - 0.6), t % 2 ? 0x6a4a34 : 0x5a3e2c, mat4(x, H / 2, 0)]);
        const m = Math.floor((2 * h - 1.1) / YARD.seat); for (let i = 0; i < m; i++) if (hr() < YARD.fill) seats.push([x + (hr() - 0.5) * 0.25, H, (i - (m - 1) / 2) * YARD.seat + (hr() - 0.5) * 0.18, -s * Math.PI / 2 + (hr() - 0.5) * 0.4]); }
      const bx = s * (sx + YARD.tiers * YARD.tierD + 0.25);
      L.push([new T.BoxGeometry(0.4, 3.6, 2 * h + 1), 0x7a5444, mat4(bx, 1.8, 0)]);
      for (let i = 0; i <= n * 7; i++) L.push([new T.BoxGeometry(0.46, 0.4, 0.55), 0x6a463a, mat4(bx, 3.75, lerp(-h, h, i / (n * 7)))]);
      const nB = 2 + n; for (let i = 0; i < nB; i++) mkBanner(i < nB / 2 ? 0 : 1, bx - s * 0.32, 3.55, lerp(-h * 0.78, h * 0.78, i / (nB - 1)), Math.PI / 2);
      for (let i = 0; i <= nB; i++) { const z = lerp(-h, h, i / nB); L.push([new T.CylinderGeometry(0.04, 0.05, 1.2, 6), 0x3a2a22, mat4(bx - s * 0.05, 4.2, z)]); flames.push([bx - s * 0.05, 4.75, z, 0.45]); }
    }
    // the ends: a great bottle kiln behind each house, small ones and stacked wares beside it
    const ez = h + 3.6, mouths = [];
    for (const s of [-1, 1]) {
      const kiln = (x, z, r, H, big) => {
        L.push([bottle(r, H, big ? 20 : 12), big ? 0x9a5a40 : 0x84503c, mat4(x, 0, z)]);
        for (const y of [0.16, 0.33, 0.47]) L.push([new T.TorusGeometry(r * (y > 0.4 ? 0.86 : 1.01), 0.05, 5, 20), 0x2e2624, mat4(x, H * y, z, Math.PI / 2)]);
        for (let i = 0; i < 7; i++) { const a = Math.PI * i / 6; L.push([new T.BoxGeometry(0.2, 0.3, 0.26), 0x5e3426, mat4(x + Math.cos(a) * r * 0.42, r * 0.5 + Math.sin(a) * r * 0.42, z - s * r * 0.97, 0, 0, a)]); }
        mouths.push([x, z - s * (r * 1.0 + 0.14), r * 0.37, s, r]); if (big) flames.push([x, 0.3, z - s * (r + 0.2), 0.85], [x - 0.36, 0.34, z - s * (r + 0.2), 0.55], [x + 0.36, 0.34, z - s * (r + 0.2), 0.6]); flames.push([x, H * 0.98, z, big ? 0.9 : 0.5]);
      };
      kiln(0, s * ez, 2.1, 7.4, true); kiln(-s * 5.6, s * (ez + 0.6), 1.3, 4.6, false); kiln(s * 6.2, s * (ez + 1), 1.05, 3.9, false);
      for (const q of [-1, 1]) { // racks of finished ware
        const x0 = q * 3.7, z = s * (h + 0.95); for (const y of [0.25, 0.85, 1.45]) L.push([new T.BoxGeometry(1.9, 0.06, 0.5), 0x5a3e2c, mat4(x0, y, z)]); for (const e of [-0.9, 0.9]) L.push([new T.BoxGeometry(0.08, 1.7, 0.5), 0x4a3224, mat4(x0 + e, 0.85, z)]);
        for (const y of [0.28, 0.88, 1.48]) for (let i = 0; i < 6; i++) { const k = 0.7 + hr() * 0.5, H = HOUSES[RIVALS[Math.floor(hr() * 8)]], prof = [[[0.07, 0], [0.13, 0.12], [0.12, 0.22], [0.05, 0.3], [0.07, 0.36]], [[0.06, 0], [0.15, 0.1], [0.16, 0.16], [0.14, 0.18]], [[0.05, 0], [0.09, 0.18], [0.06, 0.34], [0.09, 0.38]]][Math.floor(hr() * 3)]; P.push([new T.LatheGeometry(prof.map(([a, b]) => new T.Vector2(a * k, b * k)), 8), hr() < 0.5 ? H.glaze : H.glaze2, mat4(x0 - 0.72 + i * 0.29, y, z + (hr() - 0.5) * 0.12)]); }
      }
      for (let i = 0; i < 26; i++) { const c = i % 9, r0 = Math.floor(i / 9); L.push([new T.CylinderGeometry(0.1, 0.1, 0.9, 6), i % 2 ? 0x7a5636 : 0x65452c, mat4(s * (-2.4) + (c - 4) * 0.02 + 0, 0.1 + r0 * 0.18, s * (h + 0.7) + (c - 4) * 0.2, 0, 0, Math.PI / 2)]); }
      L.push([new T.BoxGeometry(2 * h + 9, 2.6, 0.4), 0x6e4a3c, mat4(0, 1.3, s * (h + 7.2))]);
    }
    // braziers on the corners
    for (const [x, z] of [[-h, -h], [h, -h], [h, h], [-h, h]]) { L.push([new T.CylinderGeometry(0.1, 0.22, 1.0, 6), 0x2e2624, mat4(x, 0.5, z)], [new T.CylinderGeometry(0.36, 0.18, 0.3, 8, 1, true), 0x2a2220, mat4(x, 1.12, z)]); flames.push([x, 1.12, z, 0.95], [x + 0.1, 1.12, z - 0.06, 0.7]); }
    const a = own(new T.Mesh(mergeColored(L), solid)), b = own(new T.Mesh(mergeColored(P), glazed)); a.castShadow = b.castShadow = a.receiveShadow = b.receiveShadow = true; solid.side = T.DoubleSide;
    // the mouths glow; the light falls on the floor in front of them
    own(new T.Mesh(mergeColored(mouths.map(([x, z, r, s]) => [new T.CircleGeometry(r, 16), 0xffffff, mat4(x, r * 1.35, z, 0, s > 0 ? Math.PI : 0)])), mouthMat));
    const fgeo = new T.InstancedBufferGeometry(), pl = new T.PlaneGeometry(1, 1); pl.translate(0, 0.42, 0); fgeo.index = pl.index; fgeo.setAttribute('position', pl.attributes.position); fgeo.setAttribute('uv', pl.attributes.uv);
    fgeo.setAttribute('iF', new T.InstancedBufferAttribute(new Float32Array(flames.flat()), 4)); fgeo.instanceCount = flames.length; const fm = own(new T.Mesh(fgeo, fireM)); fm.frustumCulled = false; fm.renderOrder = 5;
    for (const s of [-1, 1]) { const sm = drift(26, [0.7, 9, 0.7], 0.07, 1.1, 3.6, SMOKE_FS, T.NormalBlending); sm.position.set(0, 7.2, s * ez); own(sm); const sp = drift(34, [0.8, 5, 0.8], 0.3, 0.05, 0.4, EMBER_FS, T.AdditiveBlending); sp.position.set(0, 7.2, s * ez); own(sp); }
    [[0, 1.3, -h - 0.7, 17], [0, 1.3, h + 0.7, 17], [-h, 1.7, -h, 8], [h, 1.7, h, 8]].forEach(([x, y, z, I], i) => { const f = fires[i]; f.l.position.set(x, y, z); f.base = I / 12; f.l.distance = 9 + E * 0.6; });
    // the crowd
    crowd = new T.InstancedMesh(crowdGeo, crowdMat, seats.length); const m4 = new T.Matrix4(), ph = new Float32Array(seats.length); crowd.userData.k = [];
    seats.forEach(([x, y, z, ry], i) => { const k = 0.92 + hr() * 0.22; crowd.setMatrixAt(i, m4.copy(mat4(x, y, z, 0, ry, 0, k))); ph[i] = hr(); crowd.userData.k.push({ side: z < 0 ? 0 : 1, fan: hr() < 0.72, r: hr() }); });
    crowdGeo.setAttribute('iPh', new T.InstancedBufferAttribute(ph, 1)); crowd.frustumCulled = false; crowd.receiveShadow = true; own(crowd);
    paintBanners();
    const sh = h + 1.2; Object.assign(sun.shadow.camera, { left: -sh, right: sh, top: sh, bottom: -sh, near: 1, far: 30 + 2 * sh });
    sun.position.set(-6, 7.2, 5.2).normalize().multiplyScalar(12 + sh); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.mapSize.set(2048, 2048);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    scene.fog.near = 18 + E; scene.fog.far = 95 + E;
  }
  setField(1);
  function wave(t, cam, R2) {
    U.uT.value = t; if (cam) U.uScale.value = R2.domElement.height / (2 * Math.tan(T.MathUtils.degToRad(cam.fov) / 2));
    const on = field.visible;
    for (const f of fires) f.l.intensity = on ? f.base * (0.86 + 0.1 * Math.sin(t * 9.1 + f.ph) + 0.08 * Math.sin(t * 17.3 + f.ph * 3)) : 0;
    if (!on) return;
    for (const b of banners) { const p = b.m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = b.base[i * 3], y = b.base[i * 3 + 1]; p.array[i * 3 + 2] = (Math.sin(t * 1.9 + x * 4 + b.ph + y * 1.6) * 0.07 + Math.sin(t * 1.1 + y * 2.4 + b.ph) * 0.05) * -y / b.h; } p.needsUpdate = true; b.m.geometry.computeVertexNormals(); }
  }
  const world = { scene, sun, wave, ground, field, setField, patchGeo, patchMat, U,
    setSides(a, b) { if (sides[0] === a && sides[1] === b) return; sides[0] = a; sides[1] = b; paintBanners(); },
    set hype(v) { U.uHype.value = v; }, half: () => cur * TILE / 2 + YARD.curb };
  return world;
}
