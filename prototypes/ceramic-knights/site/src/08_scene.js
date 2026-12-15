// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 08 scene: renderer, light, the field and its floor squares, house materials
// with live cracks
// ============================================================================
const HOUSES = {
  aurel: { name: 'House Aurel', glaze: 0xe8dcc2, trim: 0xd1a447, trimMetal: 0.8, bisque: 0xc9b896, cloth: 0x8e2a22, padding: 0xa38a5a, gamb: 0x8f7a55, leather: 0x5b3a24, iron: 0x4a4a50, blade: 0xf1ede4, rune: 0xd6a548, glow: 0xffb347, charge: 'sun', css: '#e9dcbf' },
  vesper: { name: 'House Vesper', glaze: 0x4b5d83, trim: 0xc9ccd6, trimMetal: 0.85, bisque: 0xa9aab0, cloth: 0x2d356b, padding: 0x5e6272, gamb: 0x565b6b, leather: 0x3b3530, iron: 0x55575e, blade: 0xe9ebef, rune: 0x9fb2dd, glow: 0x7fb2ff, charge: 'star', css: '#7d93c4' },
};
const mkCanvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const mkTex = (c, srgb = true) => { const t = new T.CanvasTexture(c); if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = 4; t.wrapS = t.wrapT = T.RepeatWrapping; return t; };

// crack shader: cellular edges in the piece's bind-pose space, opened up by
// damage. uCrack 0..1, uSeed per piece, uFlash for the moment of a hit.
const CRACK_GLSL = `
uniform float uCrack; uniform float uSeed; uniform float uFlash;
varying vec3 vBind;
vec3 h3(vec3 p){ p = vec3(dot(p,vec3(127.1,311.7,74.7)), dot(p,vec3(269.5,183.3,246.1)), dot(p,vec3(113.5,271.9,124.6))); return fract(sin(p)*43758.5453); }
float cellEdge(vec3 p){
  vec3 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) for (int z=-1;z<=1;z++){
    vec3 g = vec3(float(x),float(y),float(z)); vec3 o = h3(i+g); vec3 r = g + o - f; float d = dot(r,r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return sqrt(d2) - sqrt(d1);
}`;
function crackPatch(m) {
  m.userData.u = { uCrack: { value: 0 }, uSeed: { value: Math.random() * 50 }, uFlash: { value: 0 } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + CRACK_GLSL)
      .replace('#include <map_fragment>', `#include <map_fragment>
      if (uCrack > 0.001) {
        vec3 q = vBind * 26.0 + uSeed;
        float e = cellEdge(q) + 0.35 * cellEdge(q * 2.3 + 7.0) ;
        float w = mix(0.0, 0.22, uCrack);
        float spread = smoothstep(1.0 - uCrack * 1.25, 1.0, h3(floor(q * 0.5)).x * 0.6 + 0.4);
        float line = (1.0 - smoothstep(w * 0.35, w, e)) * spread;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.12, 0.09), clamp(line * 0.92, 0.0, 1.0));
        diffuseColor.rgb *= 1.0 - 0.18 * uCrack * spread;
      }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1.0, 0.92, 0.75) * uFlash * 0.6;');
  };
  m.customProgramCacheKey = () => 'crack1';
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

function buildWorld(R) {
  const scene = new T.Scene();
  const fogC = new T.Color(0xc9bfa6);
  scene.fog = new T.Fog(fogC, 16, 70);
  // sky dome
  const skyC = mkCanvas(8, 512, (g, w, h) => {
    const l = g.createLinearGradient(0, 0, 0, h);
    l.addColorStop(0, '#53658b'); l.addColorStop(0.32, '#9aa6b8'); l.addColorStop(0.47, '#dcccaa'); l.addColorStop(0.5, '#c9bfa6'); l.addColorStop(1, '#6d6650');
    g.fillStyle = l; g.fillRect(0, 0, w, h);
  });
  const sky = new T.Mesh(new T.SphereGeometry(90, 32, 16), new T.MeshBasicMaterial({ map: mkTex(skyC), side: T.BackSide, fog: false, depthWrite: false }));
  scene.add(sky);
  // environment for reflections
  const env = new T.Scene();
  env.add(new T.Mesh(new T.SphereGeometry(10, 32, 16), new T.MeshBasicMaterial({ map: mkTex(skyC), side: T.BackSide })));
  const sunBall = new T.Mesh(new T.SphereGeometry(1.2, 16, 8), new T.MeshBasicMaterial({ color: new T.Color(3.4, 2.7, 1.8) }));
  sunBall.position.set(-6, 4.2, 4.5); env.add(sunBall);
  const pm = new T.PMREMGenerator(R);
  scene.environment = pm.fromScene(env, 0.02).texture;
  // lights: a low afternoon sun
  scene.add(new T.HemisphereLight(0xd9e0ea, 0x4b4330, 0.42));
  const sun = new T.DirectionalLight(0xffe7c4, 2.3);
  sun.position.set(-6, 7.5, 4.5); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 25 });
  scene.add(sun); scene.add(sun.target);
  // ground: grass with a trampled earth oval for the lists
  const grassC = mkCanvas(512, 512, (g) => {
    g.fillStyle = '#6f7047'; g.fillRect(0, 0, 512, 512);
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 7000; i++) { const v = r(); g.fillStyle = `rgba(${60 + v * 70},${68 + v * 60},${34 + v * 30},.28)`; g.fillRect(r() * 512, r() * 512, 1 + r() * 3, 2 + r() * 5); }
  });
  const gt = mkTex(grassC); gt.repeat.set(26, 26);
  const ground = new T.Mesh(new T.CircleGeometry(80, 64), new T.MeshStandardMaterial({ map: gt, roughness: 0.97 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  // the arena floor: one square of trampled earth per pair, drawn to wrap at its edges so
  // squares laid side by side show no seam
  const earthC = mkCanvas(512, 512, (g, w, h) => {
    g.fillStyle = 'rgb(140,119,84)'; g.fillRect(0, 0, w, h);
    let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const wrapped = (draw) => { for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) draw(dx, dy); };
    // broad soft variation, then grit
    for (let i = 0; i < 70; i++) {
      const x = r() * w, y = r() * h, rad = 30 + r() * 90, v = r();
      wrapped((dx, dy) => { const rg = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad); rg.addColorStop(0, `rgba(${100 + v * 60},${86 + v * 48},${60 + v * 32},.16)`); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2); });
    }
    for (let i = 0; i < 2600; i++) {
      const x = r() * w, y = r() * h, v = r(), ex = 1 + r() * 4, ey = 1 + r() * 2.5, a = r() * 3;
      g.fillStyle = `rgba(${90 + v * 50},${80 + v * 42},${60 + v * 30},.22)`;
      wrapped((dx, dy) => { if (x + dx < -6 || x + dx > w + 6 || y + dy < -6 || y + dy > h + 6) return; g.beginPath(); g.ellipse(x + dx, y + dy, ex, ey, a, 0, 7); g.fill(); });
    }
  });
  const patchGeo = new T.PlaneGeometry(TILE, TILE);
  const patchMat = new T.MeshStandardMaterial({ map: mkTex(earthC), roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 });
  // the field: one fence round all the squares, and the houses' banners at their ends
  const wood = new T.MeshStandardMaterial({ color: 0x6b4c30, roughness: 0.85 });
  const ropeM = new T.MeshStandardMaterial({ color: 0xb59a6a, roughness: 0.9 });
  const postG = new T.CylinderGeometry(0.05, 0.06, 1.05, 7);
  const field = new T.Group(); field.name = 'field'; scene.add(field);
  let banners = [];
  const mkBanner = (house, x, z, rot) => {
    const h = HOUSES[house];
    const pole = new T.Mesh(new T.CylinderGeometry(0.035, 0.045, 4.2, 7), wood); pole.position.set(x, 2.1, z); pole.castShadow = true; field.add(pole);
    const cloth = mkCanvas(128, 256, (g, w, hh) => {
      g.fillStyle = '#' + h.cloth.toString(16).padStart(6, '0'); g.fillRect(0, 0, w, hh);
      g.fillStyle = '#' + h.trim.toString(16).padStart(6, '0'); g.fillRect(0, 0, w, 10); g.fillRect(0, hh - 34, w, 6);
      g.save(); g.translate(w / 2, hh * 0.42); g.beginPath();
      const n = h.charge === 'sun' ? 12 : 4, r0 = 38, r1 = h.charge === 'sun' ? 21 : 11;
      for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2 + (h.charge === 'sun' ? 0 : Math.PI / 2), r = i % 2 ? r1 : r0; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath(); g.fill(); g.restore();
      // swallowtail
      g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(w * 0.3, hh); g.lineTo(w / 2, hh - 30); g.lineTo(w * 0.7, hh); g.fill();
    });
    const geo = new T.PlaneGeometry(0.75, 1.5, 6, 10);
    geo.translate(0.375 + 0.04, -0.75, 0);
    const mat = new T.MeshStandardMaterial({ map: mkTex(cloth), side: T.DoubleSide, roughness: 0.9, alphaTest: 0.5 });
    const m = new T.Mesh(geo, mat); m.position.set(x, 4.05, z); m.rotation.y = rot; m.castShadow = true; field.add(m);
    const base = geo.attributes.position.array.slice();
    banners.push({ m, base, ph: x * 0.7 + z });
  };
  // lay the field out for an n x n grid of squares centred on the origin
  function setField(n) {
    for (const o of field.children.slice()) { field.remove(o); if (o.geometry && o.geometry !== postG) o.geometry.dispose(); if (o.material && o.material !== wood && o.material !== ropeM) { o.material.map && o.material.map.dispose(); o.material.dispose(); } }
    banners = [];
    const E = n * TILE, h = E / 2 + 0.4;
    // posts about 1.6 m apart round a square, one instanced mesh; the rope one closed tube
    const per = Math.max(3, Math.round(2 * h / 1.6)), corners = [[-h, -h], [h, -h], [h, h], [-h, h]];
    const postsAt = [];
    for (let c = 0; c < 4; c++) { const [x0, z0] = corners[c], [x1, z1] = corners[(c + 1) % 4]; for (let i = 0; i < per; i++) postsAt.push([lerp(x0, x1, i / per), lerp(z0, z1, i / per)]); }
    const posts = new T.InstancedMesh(postG, wood, postsAt.length); posts.castShadow = true;
    const m4 = new T.Matrix4();
    postsAt.forEach(([x, z], i) => posts.setMatrixAt(i, m4.makeTranslation(x, 0.52, z)));
    field.add(posts);
    const pts = [];
    postsAt.forEach(([x, z], i) => { const [x1, z1] = postsAt[(i + 1) % postsAt.length]; for (let k = 0; k < 4; k++) { const u = k / 4; pts.push(v3(lerp(x, x1, u), 0.92 - 0.07 * Math.sin(Math.PI * u), lerp(z, z1, u))); } });
    const rope = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true, 'centripetal'), pts.length * 2, 0.014, 5, true), ropeM); rope.castShadow = true; field.add(rope);
    // Aurel's banners at the -z end, Vesper's at the +z end: each house keeps its side on every square
    const bx = Math.min(h - 1.2, 4.6), bz = h + 0.6;
    mkBanner('aurel', -bx, -bz, 0.2); mkBanner('aurel', bx, -bz, -0.2);
    mkBanner('vesper', -bx, bz, Math.PI - 0.2); mkBanner('vesper', bx, bz, Math.PI + 0.2);
    // the sun's shadow covers the whole field; the fog stands back from a bigger one
    const sh = h + 1.5;
    Object.assign(sun.shadow.camera, { left: -sh, right: sh, top: sh, bottom: -sh, near: 1, far: 30 + 2 * sh });
    sun.position.set(-6, 7.5, 4.5).normalize().multiplyScalar(12 + sh); sun.target.position.set(0, 0, 0);
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.mapSize.set(n > 2 ? 4096 : 2048, n > 2 ? 4096 : 2048);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    scene.fog.near = 16 + E; scene.fog.far = 70 + 2 * E;
  }
  setField(1);
  // distant low hills
  const hills = new T.Group();
  const hillM = new T.MeshStandardMaterial({ color: 0x6f7552, roughness: 1, flatShading: true });
  let hs = 5; const hr = () => (hs = (hs * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2 + hr() * 0.3, d = 42 + hr() * 14;
    const h = new T.Mesh(new T.ConeGeometry(9 + hr() * 9, 3 + hr() * 5, 7, 1), hillM);
    h.position.set(Math.cos(a) * d, 0.5, Math.sin(a) * d); h.scale.z = 0.6 + hr() * 0.5; h.rotation.y = hr() * 3; hills.add(h);
  }
  scene.add(hills);
  function wave(t) {
    if (!field.visible) return;
    for (const b of banners) {
      const p = b.m.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = b.base[i * 3], y = b.base[i * 3 + 1];
        p.array[i * 3 + 2] = Math.sin(t * 2.1 + x * 5 + b.ph + y * 1.5) * 0.06 * x + Math.sin(t * 1.3 + y * 3) * 0.02 * x;
      }
      p.needsUpdate = true; b.m.geometry.computeVertexNormals();
    }
  }
  return { scene, sun, wave, ground, field, setField, patchGeo, patchMat };
}

// per-fighter materials: shared trim/leather/etc, one glaze per armour piece
function houseMaterials(house) {
  const h = HOUSES[house];
  const M = {
    trim: new T.MeshStandardMaterial({ color: h.trim, roughness: 0.3, metalness: h.trimMetal, name: 'trim' }),
    bisque: new T.MeshStandardMaterial({ color: h.bisque, roughness: 0.92, name: 'bisque' }),
    padding: new T.MeshStandardMaterial({ color: h.padding, roughness: 0.96, name: 'padding' }),
    gambeson: new T.MeshStandardMaterial({ color: h.gamb, roughness: 0.96, name: 'gambeson' }),
    leather: new T.MeshStandardMaterial({ color: h.leather, roughness: 0.62, name: 'leather' }),
    iron: new T.MeshStandardMaterial({ color: h.iron, roughness: 0.45, metalness: 0.8, name: 'iron' }),
    blade: new T.MeshPhysicalMaterial({ color: h.blade, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.1, name: 'blade' }),
    edge: new T.MeshPhysicalMaterial({ color: 0xfbf9f4, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, name: 'edge' }),
    rune: new T.MeshStandardMaterial({ color: h.rune, roughness: 0.35, metalness: 0.4, emissive: new T.Color(h.glow), emissiveIntensity: 0, name: 'rune' }),
    cloth: new T.MeshStandardMaterial({ color: h.cloth, roughness: 0.85, name: 'cloth' }),
    glazeBase: new T.MeshPhysicalMaterial({ color: h.glaze, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.18, name: 'glaze' }),
  };
  M.glaze = () => crackPatch(M.glazeBase.clone());
  M.trimFor = () => crackPatch(M.trim.clone());
  return M;
}
