// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is commanding a thousand soldiers by regiment clear and exciting for a whole match?
// Date: 2026-12-27
// The drawing: land, river, woods, towns, every soldier, arrows, fire, smoke and the field's scars.
'use strict';
const SIDE_HEX = ['#8c3a30', '#4a6684', '#6b5a44'];
function createView(canvas, CHEAP, tune) {
  const W = World, { HX, HZ, clamp, lerp, smooth } = W, C = h => new THREE.Color(h);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !CHEAP, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = !CHEAP; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.5, 1900);
  const HAZE = C('#c3bda6'); scene.fog = new THREE.FogExp2(HAZE, 0.00165); scene.background = HAZE;
  const time = { value: 0 }, SUN = new THREE.Vector3(0.36, 0.5, 0.74).normalize();
  const sideCol = SIDE_HEX.map(C);

  // ---- Light ----
  const sun = new THREE.DirectionalLight(C('#ffe2b8'), 3.3); sun.castShadow = !CHEAP; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(C('#b9c8d8'), C('#6d6244'), CHEAP ? 1.5 : 1.15));
  const lamps = [0, 1].map(() => { const l = new THREE.PointLight(C('#ff8a2a'), 0, 24, 1.8); l.life = 0; scene.add(l); return l; });

  // ---- Sky ----
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN }, haze: { value: HAZE }, time },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 sun, haze; uniform float time;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+1.),f.x), f.y); }
      void main(){ vec3 v = normalize(d); float up = max(v.y, 0.); vec3 c = mix(haze, vec3(.30,.44,.60), smoothstep(0., .5, up)); float s = max(dot(v, sun), 0.); c += vec3(1.,.72,.38) * (pow(s, 6.) * .22 + pow(s, 90.) * .5);
      vec2 q = v.xz / (up + .12) * 1.3 + time * .004; float f = n(q) * .5 + n(q*2.1) * .28 + n(q*4.3) * .15 + n(q*8.7) * .07; c = mix(c, vec3(.92,.86,.76), smoothstep(.48, .78, f) * smoothstep(.02, .25, up) * .75); gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), skyMat); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  if (!CHEAP) { const s2 = new THREE.Scene(); s2.add(new THREE.Mesh(sky.geometry, skyMat)); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(s2, 0.02, 1, 1000).texture; scene.environmentIntensity = 0.35; }

  // ---- Surfaces ----
  const T = Tex, tGrass = T.texture(T.grass(), false), tMud = T.texture(T.mud(), false);
  const std = (c, rough = 0.95) => { const m = new THREE.MeshStandardMaterial({ map: T.texture(c), roughness: rough, side: THREE.DoubleSide }); if (!CHEAP) { m.bumpMap = T.texture(c, false); m.bumpScale = 1.6; } return m; };
  const mats = { stone: std(T.stone()), timber: std(T.timber()), thatch: std(T.thatch(), 1), planks: std(T.planks()), slate: std(T.slate(), 0.8), bark: std(T.bark()), dark: new THREE.MeshStandardMaterial({ color: 0x0c0a08, roughness: 1 }), cloth: new THREE.MeshStandardMaterial({ color: 0xc9bb98, roughness: 1, side: THREE.DoubleSide }) };

  // ---- Scars: a map of the field the battle writes on (red trampled, green scorched, blue blood) ----
  const scarRT = new THREE.WebGLRenderTarget(1280, 920, { depthBuffer: false }); scarRT.texture.colorSpace = THREE.NoColorSpace;
  const STAMPS = 1200, stampP = new Float32Array(STAMPS * 3), stampC = new Float32Array(STAMPS * 3); let stamps = 0;
  const stampGeo = new THREE.BufferGeometry(); stampGeo.setAttribute('position', new THREE.BufferAttribute(stampP, 3)); stampGeo.setAttribute('ink', new THREE.BufferAttribute(stampC, 3));
  const stampMat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
    vertexShader: `attribute vec3 ink; varying vec3 v; void main(){ v = ink; gl_Position = vec4(position.x / ${HX}., -position.y / ${HZ}., 0., 1.); gl_PointSize = position.z * 4.; }`, fragmentShader: 'varying vec3 v; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(v * smoothstep(1., .25, d), 1.); }' });
  const stampPts = new THREE.Points(stampGeo, stampMat); stampPts.frustumCulled = false; const stampScene = new THREE.Scene(); stampScene.add(stampPts); const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  function stamp(x, z, r, a, b, c) { if (stamps >= STAMPS) return; const k = stamps++ * 3; stampP[k] = x; stampP[k + 1] = z; stampP[k + 2] = r; stampC[k] = a; stampC[k + 1] = b; stampC[k + 2] = c; }
  function flushStamps() { if (!stamps) return; stampGeo.setDrawRange(0, stamps); stampGeo.attributes.position.needsUpdate = stampGeo.attributes.ink.needsUpdate = true; const a = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(scarRT); renderer.render(stampScene, flat); renderer.setRenderTarget(null); renderer.autoClear = a; stamps = 0; }
  function clearScars() { renderer.setRenderTarget(scarRT); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.setRenderTarget(null); }

  // ---- Land ----
  const tLand = T.texture(T.landPaint(), true, false); tLand.premultiplyAlpha = false; tLand.generateMipmaps = true;
  const landU = { tGrass: { value: tGrass }, tMud: { value: tMud }, tLand: { value: tLand }, tScar: { value: scarRT.texture }, uTime: time };
  const GROUND = `uniform sampler2D tGrass, tMud, tLand, tScar; uniform float uTime;
    vec2 fieldUV(vec2 w){ return vec2(w.x / ${2 * HX}. + .5, .5 - w.y / ${2 * HZ}.); }
    float inField(vec2 w){ return step(abs(w.x), ${HX}.) * step(abs(w.y), ${HZ}.); }
    vec3 meadow(vec2 w){ float a = texture2D(tGrass, w / 61.).g, b = texture2D(tGrass, w.yx / 173. + .3).g, m = a * .5 + b * .5; vec3 c = mix(vec3(.056,.090,.030), vec3(.104,.126,.048), smoothstep(.36, .60, m)); return mix(c, vec3(.180,.166,.080), smoothstep(.55, .72, a * .35 + b * .65)); }`;
  {
    const ax = (h, extra) => { const a = []; for (let i = extra.length - 1; i >= 0; i--) a.push(-h - extra[i]); for (let v = -h; v <= h; v += 2) a.push(v); for (const e of extra) a.push(h + e); return a; };
    const ext = [4, 10, 18, 28, 40, 56, 76, 100, 130, 165, 205, 250, 300, 360, 430, 520, 640], xs = ax(HX, ext), zs = ax(HZ, ext), nx = xs.length, nz = zs.length, P = new Float32Array(nx * nz * 3), I = new Uint32Array((nx - 1) * (nz - 1) * 6); let k = 0;
    for (const z of zs) for (const x of xs) { P[k++] = x; P[k++] = Math.abs(x) <= HX && Math.abs(z) <= HZ ? W.height(x, z) : W.height0(x, z); P[k++] = z; } k = 0;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + nx; I[k++] = a; I[k++] = b; I[k++] = a + 1; I[k++] = a + 1; I[k++] = b; I[k++] = b + 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeVertexNormals();
    const m = new THREE.MeshLambertMaterial(); m.onBeforeCompile = s => { Object.assign(s.uniforms, landU);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vUp = normal.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vUp;\n' + GROUND).replace('#include <map_fragment>', `
        vec2 w = vW.xz, uv = fieldUV(w); float in1 = inField(w);
        float g1 = texture2D(tGrass, w / 9.).g, g2 = texture2D(tGrass, w.yx / 2.3).g, m1 = texture2D(tMud, w / 6.).g, m2 = texture2D(tMud, w.yx / 1.9).g;
        vec3 c = meadow(w) * (.30 + 1.25 * g1 * (.35 + g2)); vec3 dirt = vec3(.128,.098,.066) * (.35 + 1.5 * m1 * (.45 + m2 * .9));
        c = mix(c, dirt, smoothstep(.93, .80, vUp + (g1 - .5) * .12));
        vec4 l = texture2D(tLand, uv) * in1; float la = smoothstep(.12, .82, l.a + (m1 - .5) * .45 * step(.02, l.a)); c = mix(c, l.rgb / max(l.a, .001) * mix(1., l.a, 1.) * (.38 + 1.45 * m1 * (.45 + m2 * .9)), la);
        vec4 s = texture2D(tScar, uv) * in1; float tr = smoothstep(.10, .75, s.r + (g2 - .5) * .35 * step(.03, s.r)); c = mix(c, dirt * .82, tr * .85); c = mix(c, vec3(.11,.03,.02) * (.4 + m1), smoothstep(.1, .9, s.b) * .55); c = mix(c, vec3(.016,.013,.011) * (.5 + 1.4 * m2), smoothstep(.08, .7, s.g + (m2 - .5) * .4 * step(.03, s.g)));
        c *= mix(.42, 1., smoothstep(-1.35, -.55, vW.y));
        float cl = texture2D(tGrass, w / 620. + uTime * .0016).g * .6 + texture2D(tGrass, w.yx / 410. - uTime * .001).g * .4; c *= mix(.66, 1.06, smoothstep(.40, .56, cl));
        diffuseColor.rgb = c;`); };
    const land = new THREE.Mesh(g, m); land.receiveShadow = true; scene.add(land);
  }
  // ---- River ----
  {
    const p = [], ix = []; let k = 0; for (let z = -HZ - 330; z <= HZ + 330; z += 4, k++) { const x = W.riverX(z); p.push(x - 17, W.WATER_Y, z, x + 17, W.WATER_Y, z); if (k) { const b = k * 2; ix.push(b - 2, b, b - 1, b - 1, b, b + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    const m = new THREE.ShaderMaterial({ transparent: true, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tN: { value: tMud }, uTime: time, sun: { value: SUN }, haze: { value: HAZE } },
      vertexShader: '#include <fog_pars_vertex>\nvarying vec3 vW; void main(){ vW = position; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
      fragmentShader: `#include <fog_pars_fragment>
        varying vec3 vW; uniform sampler2D tN; uniform float uTime; uniform vec3 sun, haze;
        float f(vec2 p){ return texture2D(tN, p / 17. + vec2(0., -uTime * .045)).g * .6 + texture2D(tN, p / 6.3 + vec2(uTime * .02, -uTime * .09)).g * .4; }
        void main(){ vec2 w = vW.xz; float a = f(w), dx = f(w + vec2(.35, 0.)) - a, dz = f(w + vec2(0., .35)) - a; vec3 n = normalize(vec3(-dx * 1.1, 1., -dz * 1.1)), v = normalize(cameraPosition - vW); float fr = .06 + .8 * pow(1. - max(dot(n, v), 0.), 3.5); vec3 r = reflect(-v, n); vec3 sk = mix(haze, vec3(.32,.44,.56), smoothstep(0., .6, r.y)); vec3 c = mix(vec3(.050,.066,.044), sk, fr); c += vec3(1.,.8,.5) * pow(max(dot(r, sun), 0.), 180.) * 1.6; c += smoothstep(.63, .75, a) * .07; gl_FragColor = vec4(c, .84 + fr * .16);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
        }` });
    const river = new THREE.Mesh(g, m); river.renderOrder = 1; scene.add(river);
  }
  // ---- Towns, castles, the bridge ----
  const built = Models.buildings(); for (const m of built.yard.build(mats)) scene.add(m);
  const mill = new THREE.Group(); for (const m of Models.sails().build(mats)) mill.add(m); mill.position.set(W.mill.x + Math.sin(0.6) * 4.1, W.height(W.mill.x, W.mill.z) + 9.4, W.mill.z + Math.cos(0.6) * 4.1); mill.rotation.y = 0.6; scene.add(mill);

  // ---- Woods ----
  const noFlip = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); };
  for (const kind of [0, 1]) {
    const t = Models.tree(kind), l = W.trees.filter(q => q.kind === kind), lm = new THREE.MeshLambertMaterial({ map: T.texture(T.leaves(kind === 1), true, false), alphaTest: 0.42, side: THREE.DoubleSide });
    lm.onBeforeCompile = s => { noFlip(s); s.uniforms.uTime = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', 'vec3 transformed = position; { float q = instanceMatrix[3].x + instanceMatrix[3].z; transformed.x += sin(uTime * 1.1 + q + position.y) * .05 * position.y * .35; transformed.z += cos(uTime * .9 + q) * .03 * position.y * .35; }'); };
    const trunk = t.wood.build(mats)[0], a = new THREE.InstancedMesh(trunk.geometry, mats.bark, l.length), b = new THREE.InstancedMesh(t.leaves, lm, l.length), col = new THREE.Color();
    l.forEach((q, i) => { const m = Models.place(q.x, q.y - 0.1, q.z, q.rot, q.s * (kind ? 1.25 : 1.15)); a.setMatrixAt(i, m); b.setMatrixAt(i, m); const v = q.tint; col.setRGB(0.62 + v * 0.42, 0.78 + v * 0.22, 0.72 + v * 0.1); if (!kind && v > 0.9) col.setRGB(1.35, 0.92, 0.45); b.setColorAt(i, col); });
    for (const m of [a, b]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
  }
  // ---- Grass that follows the camera, and standing wheat ----
  const hTex = (() => { const d = new Uint16Array(W.NX * W.NZ); for (let j = 0; j < W.NZ; j++) for (let i = 0; i < W.NX; i++) d[j * W.NX + i] = THREE.DataUtils.toHalfFloat(W.H[j * W.NX + i]); const t = new THREE.DataTexture(d, W.NX, W.NZ, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
  const focus = { value: new THREE.Vector2() }, PATCH = 120;
  function tuftMesh(n, wheat, offs) {
    const g = new THREE.InstancedBufferGeometry(), p = [], u = [], ix = []; for (let q = 0; q < 2; q++) { const a = q * 1.57, c = Math.cos(a) * 0.5, s = Math.sin(a) * 0.5, b = q * 4; p.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s); u.push(0, 0, 1, 0, 1, 1, 0, 1); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.setAttribute('off', new THREE.InstancedBufferAttribute(offs, 3)); g.instanceCount = n;
    const m = new THREE.MeshLambertMaterial({ map: T.texture(T.tuft(wheat), true, false), alphaTest: 0.4, side: THREE.DoubleSide });
    m.onBeforeCompile = s => { noFlip(s); Object.assign(s.uniforms, landU, { tH: { value: hTex }, uF: focus });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 off; uniform sampler2D tH; uniform vec2 uF; varying vec3 vC;\n' + GROUND).replace('#include <begin_vertex>', `
        vec2 b = off.xy; ${wheat ? '' : `b += ${PATCH}. * floor((uF - b) / ${PATCH}. + .5);`} vec2 fu = fieldUV(b); vec4 sc = texture2D(tScar, fu); float land = texture2D(tLand, fu).a; float y = texture2D(tH, vec2((b.x + ${HX}.) / 2. + .5, (b.y + ${HZ}.) / 2. + .5) / vec2(${W.NX}., ${W.NZ}.)).r;
        float a = off.z * 6.283, h = ${wheat ? '1.05 * (.8 + .4 * fract(off.z * 7.))' : '(.35 + .55 * fract(off.z * 7.))'}; ${wheat ? 'float keep = 1.;' : `float keep = step(land, .16) * step(-.7, y) * inField(b) * smoothstep(${PATCH / 2}., ${PATCH / 2 - 16}., length(b - uF));`} h *= mix(1., .12, smoothstep(.12, .5, sc.r + sc.g * 2.)); 
        vec3 t0 = position; t0.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * t0.xz * ${wheat ? '1.5' : '1.25'}; float sway = (sin(uTime * 1.7 + b.x * .22 + b.y * .13) + .4 * sin(uTime * 3.1 + b.x)) * .11 * position.y * h; vec3 transformed = vec3(b.x + t0.x * keep + sway, y - .06 + t0.y * h * keep, b.y + t0.z * keep + sway * .5);
        vC = ${wheat ? 'vec3(.50,.36,.155) * (.45 + .75 * position.y) * (.8 + .4 * fract(off.z * 5.))' : 'meadow(b) * mix(vec3(1.), vec3(.92,1.06,.9), fract(off.z * 13.)) * (.75 + 1.0 * position.y)'}; vC = mix(vC, vec3(.03), smoothstep(.1, .6, sc.g));`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vC * 1.6;'); };
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh); return mesh;
  }
  let grassMesh; {
    const n = CHEAP ? 5000 : 15000, o = new Float32Array(n * 3); for (let i = 0; i < n; i++) { o[i * 3] = T.tr() * PATCH; o[i * 3 + 1] = T.tr() * PATCH; o[i * 3 + 2] = T.tr(); } grassMesh = tuftMesh(n, false, o);
    const w = []; for (const f of W.fields) if (f.crop === 'wheat') { const c = Math.cos(f.rot), s = Math.sin(f.rot); for (let b = -f.d / 2 + 0.6; b < f.d / 2 - 0.4; b += 0.95) for (let a = -f.w / 2 + 0.6; a < f.w / 2 - 0.4; a += 0.85) { const u = a + (T.tr() - 0.5) * 0.4, v = b + (T.tr() - 0.5) * 0.2; w.push(f.x + u * c + v * s, f.z - u * s + v * c, T.tr()); } } tuftMesh(w.length / 3, true, new Float32Array(w));
  }

  // ---- Soldiers ----
  const sheet = T.sheet(), uSize = { value: 1.2 };
  const POSE = `attribute vec4 aCol; attribute vec3 aLimb, aPivot; attribute vec4 iPos, iAnim, iTint; uniform float uSize;
    vec3 spin(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
    void pose(inout vec3 p, inout vec3 n){
      float ph = iAnim.x, mv = iAnim.y, at = iAnim.z, rd = iAnim.w, e = sin(at * 3.1416), w = sin(ph) * mv, a = 0.; int k = int(aLimb.x + .5); vec3 off = vec3(0.); vec3 pv = aPivot;
      #if KIND == 2
        float gal = smoothstep(.55, 1., mv); if (k == 5) a = -.12 * mv + sin(ph + .6) * .13 * mv; else if (k == 6) a = -sin(ph) * .62 * mv; else if (k == 7) a = -sin(ph + mix(3.14, .7, gal)) * .62 * mv; else if (k == 8) a = -sin(ph + mix(1.6, 2.9, gal)) * .6 * mv; else if (k == 9) a = -sin(ph + mix(4.7, 3.5, gal)) * .6 * mv; else if (k == 10) a = -.5 * mv + sin(ph * .5) * .1;
        else if (k == 3) { a = rd * 1.42; off.z = e * .75; off.y = -rd * .1; }
        off.y += abs(sin(ph)) * .1 * mv;
      #else
        if (k == 1) a = -w * .72; else if (k == 2) a = w * .72;
        #if KIND == 0
          else if (k == 3) { a = rd * 1.38 + w * .07; off.z = e * .62 - .12 * rd; off.y = .12 * rd; } else if (k == 4) { a = -rd * .1; off.z = rd * .08; }
        #elif KIND == 1
          float aim = max(rd * .75, e); if (k == 4) a = mix(1.15 + w * .2, -.42, aim); else if (k == 3) { a = mix(.8 - w * .2, -.3, aim); off.z = -aim * .22 * step(at, .52); }
        #elif KIND == 3
          else if (k == 3) { off.y = e * .42; off.z = e * .16; a = e * .35 - w * .06; } else if (k == 4) a = -e * 1.5 + w * .25; if (k == 0 && p.y < .9) off.z = w * .1 * (1. - p.y);
        #else
          else if (k == 3) a = at > 0. ? (at < .45 ? -1.5 * at / .45 : mix(-1.5, 1.35, smoothstep(.45, .62, at)) * (1. - smoothstep(.7, 1., at))) : w * .12;
        #endif
        off.y += abs(cos(ph)) * .055 * mv; p.z += p.y * .05 * mv;
      #endif
      p = spin(p - pv, a) + pv + off; n = spin(n, a);
      float f = abs(iTint.w); if (f > .001) {
        #if KIND == 2
          float g = f * 1.5 * sign(iTint.w), c = cos(g), s = sin(g); p.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c); n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c); p.y += .32 * f;
        #else
          float g = f * 1.5 * sign(iTint.w); p = spin(p, g); n = spin(n, g); p.y += .13 * f;
        #endif
      }
      p *= uSize; float c = cos(iPos.w), s = sin(iPos.w); p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) + iPos.xyz; n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
    }`;
  const armyMat = KIND_IDS.map((_, kind) => {
    const m = new THREE.MeshStandardMaterial({ map: sheet, roughness: 0.9 }); m.defines = { KIND: kind }; m.customProgramCacheKey = () => 'army' + kind;
    m.onBeforeCompile = s => { s.uniforms.uSize = uSize;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + POSE + '\nvarying vec3 vTint; varying vec2 vMG;').replace('#include <beginnormal_vertex>', 'vec3 pp = position, objectNormal = normal; pose(pp, objectNormal); vTint = mix(aCol.rgb, iTint.rgb, aCol.a) * mix(.62, 1.05, smoothstep(0., 1.5, position.y)); vMG = aLimb.yz;').replace('#include <begin_vertex>', 'vec3 transformed = pp;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying vec2 vMG;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vTint;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.92, .42, vMG.x);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMG.x * .45;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vTint * vMG.y * 4.;'); };
    return m;
  });
  const armyDepth = KIND_IDS.map((_, kind) => { const m = new THREE.MeshDepthMaterial(); m.defines = { KIND: kind }; m.customProgramCacheKey = () => 'armyd' + kind; m.onBeforeCompile = s => { s.uniforms.uSize = uSize; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + POSE).replace('#include <begin_vertex>', 'vec3 transformed = position, nn = vec3(0., 1., 0.); pose(transformed, nn);'); }; return m; });
  function batch(geo, kind, cap, shadow) { // one draw call: every soldier of a kind at one level of detail
    const g = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); const b = { n: 0, cap };
    for (const k of ['iPos', 'iAnim', 'iTint']) { b[k] = new Float32Array(cap * 4); const a = new THREE.InstancedBufferAttribute(b[k], 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
    g.instanceCount = 0; const m = new THREE.Mesh(g, armyMat[kind]); m.customDepthMaterial = armyDepth[kind]; m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); b.g = g; b.mesh = m; return b;
  }
  const CAP = [1900, 1500, 1000, 420, 420], near = KIND_IDS.map((_, k) => batch(Models.soldiers[k].near, k, 500, true)), far = KIND_IDS.map((_, k) => batch(Models.soldiers[k].far, k, CAP[k], true));
  const DEAD = [650, 520, 340, 160, 200], fallen = KIND_IDS.map((_, k) => { const b = batch(Models.soldiers[k].far, k, DEAD[k], false); b.i = 0; b.live = []; return b; });
  const upload = (b, n) => { b.g.instanceCount = n; for (const k of ['iPos', 'iAnim', 'iTint']) { const a = b.g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(4, n * 4)); a.needsUpdate = true; } };
  const put = (b, x, y, z, yaw, ph, mv, at, rd, c, sh, fall) => { if (b.n >= b.cap) return false; const k = b.n++ * 4, P = b.iPos, A = b.iAnim, Q = b.iTint; P[k] = x; P[k + 1] = y; P[k + 2] = z; P[k + 3] = yaw; A[k] = ph; A[k + 1] = mv; A[k + 2] = at; A[k + 3] = rd; Q[k] = c.r * sh; Q[k + 1] = c.g * sh; Q[k + 2] = c.b * sh; Q[k + 3] = fall; return true; };

  // ---- Arrows ----
  function arrowBatch(cap) {
    const g = new THREE.InstancedBufferGeometry(), src = new THREE.BoxGeometry(0.03, 0.03, 1), hd = new THREE.ConeGeometry(0.05, 0.16, 4).rotateX(Math.PI / 2).translate(0, 0, 0.55), fl = new THREE.BoxGeometry(0.13, 0.012, 0.2).translate(0, 0, -0.42), fl2 = new THREE.BoxGeometry(0.012, 0.13, 0.2).translate(0, 0, -0.42), p = [], n = [], c = [], ix = [];
    for (const [q, col] of [[src, [0.4, 0.27, 0.13]], [hd, [0.35, 0.36, 0.38]], [fl, [0.52, 0.48, 0.40]], [fl2, [0.52, 0.48, 0.40]]]) { const b = p.length / 3; p.push(...q.attributes.position.array); n.push(...q.attributes.normal.array); for (let i = 0; i < q.attributes.position.count; i++) c.push(...col); for (const i of q.index.array) ix.push(b + i); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); const A = new Float32Array(cap * 3), D = new Float32Array(cap * 3); g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 3)); g.setAttribute('iD', new THREE.InstancedBufferAttribute(D, 3)); g.instanceCount = 0;
    const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 iA, iD;').replace('#include <beginnormal_vertex>', 'vec3 fz = normalize(iD), fx = normalize(cross(vec3(0., 1., .001), fz)), fy = cross(fz, fx); vec3 objectNormal = fx * normal.x + fy * normal.y + fz * normal.z;').replace('#include <begin_vertex>', 'float fat = clamp(distance(cameraPosition, iA) / 38., 1., 4.5); vec3 transformed = iA + fx * position.x * fat + fy * position.y * fat + fz * position.z * (.9 + fat * .3);'); };
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh); return { g, A, D, cap, i: 0, n: 0 };
  }
  const flying = arrowBatch(2200), stuck = arrowBatch(2600);

  // ---- Smoke, dust and fire ----
  function cloud(cap, add) {
    const g = new THREE.BufferGeometry(), P = new Float32Array(cap * 3), S = new Float32Array(cap * 3), Q = new Float32Array(cap * 3); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('sz', new THREE.BufferAttribute(S, 3)); g.setAttribute('col', new THREE.BufferAttribute(Q, 3));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { px: { value: 600 }, tN: { value: tGrass } },
      vertexShader: 'attribute vec3 sz, col; varying vec3 vC; varying vec2 vA; uniform float px; void main(){ vC = col; vA = sz.yz; vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = clamp(sz.x * px / -m.z, 1., 420.); }',
      fragmentShader: `varying vec3 vC; varying vec2 vA; uniform sampler2D tN; void main(){ vec2 p = gl_PointCoord - .5; float d = length(p) * 2., n = texture2D(tN, p * .22 + vA.y).g; float a = smoothstep(1., .1, d + (n - .5) * ${add ? '.7' : '1.1'}) * vA.x; if (a < .004) discard; gl_FragColor = vec4(vC * ${add ? '1.' : '(.72 + .56 * n)'}, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }` });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = add ? 6 : 5; scene.add(pts);
    return { cap, g, P, S, Q, m, list: [] };
  }
  const smoke = cloud(2200, false), flame = cloud(2600, true); const R = Math.random.bind(Math);
  function puff(c, x, y, z, vx, vy, vz, life, s0, s1, a, col, drag = 0.6, grav = 0) { if (c.list.length >= c.cap) return; c.list.push({ x, y, z, vx, vy, vz, t: 0, life, s0, s1, a, r: col[0], g: col[1], b: col[2], drag, grav, seed: R() }); }
  function drift(c, dt) {
    let w = 0; for (const p of c.list) { p.t += dt; if (p.t >= p.life) continue; const q = Math.exp(-p.drag * dt); p.vx = p.vx * q + 0.5 * dt * (c === smoke ? 1 : 0); p.vy = p.vy * q - p.grav * dt; p.vz *= q; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const k = p.t / p.life, i = w * 3; c.P[i] = p.x; c.P[i + 1] = p.y; c.P[i + 2] = p.z; c.S[i] = lerp(p.s0, p.s1, Math.sqrt(k)); c.S[i + 1] = p.a * (k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88); c.S[i + 2] = p.seed; c.Q[i] = p.r; c.Q[i + 1] = p.g; c.Q[i + 2] = p.b; c.list[w++] = p; }
    c.list.length = w; c.g.setDrawRange(0, w); for (const k of ['position', 'sz', 'col']) { const a = c.g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(3, w * 3)); a.needsUpdate = true; }
  }
  const DUST = [0.42, 0.34, 0.23], GREY = [0.36, 0.34, 0.31], SOOT = [0.045, 0.04, 0.038];
  const burns = []; // patches that keep burning a while

  // ---- Banners ----
  const flagTex = (() => { const c = document.createElement('canvas'); c.width = 640; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 640, 128); for (let k = 0; k < 5; k++) { g.save(); g.translate(k * 128, 0); g.fillStyle = '#fff'; g.fillRect(0, 6, 128, 7); g.fillRect(0, 115, 128, 7); Icons.draw(g, k, 64, 64, 74, '#fff', '#000'); g.restore(); } return T.texture(c, false, false); })();
  const flags = (() => {
    const cap = 60, g = new THREE.InstancedBufferGeometry(), a = new THREE.PlaneGeometry(1.5, 1.7, 8, 3).translate(0.78, 4.6, 0), b = new THREE.CylinderGeometry(0.035, 0.045, 5.7, 5).translate(0, 2.8, 0), p = [], n = [], u = [], w = [], ix = [];
    for (const [q, cl] of [[a, 1], [b, 0]]) { const o = p.length / 3; p.push(...q.attributes.position.array); n.push(...q.attributes.normal.array); u.push(...q.attributes.uv.array); for (let i = 0; i < q.attributes.position.count; i++) w.push(cl); for (const i of q.index.array) ix.push(o + i); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('cl', new THREE.Float32BufferAttribute(w, 1)); g.setIndex(ix); const A = new Float32Array(cap * 4), B = new Float32Array(cap * 4), D = new Float32Array(cap); g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('iS', new THREE.InstancedBufferAttribute(D, 1)); g.instanceCount = 0;
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); const V = `attribute vec4 iA, iB; attribute float cl, iS; uniform float uTime; varying vec3 vB; varying vec3 vU;
      vec3 fly(){ vec3 p = position; float t = uTime * 3.2 + iA.x + iA.z, q = p.x * cl; p.z += cl * sin(q * 3.2 - t) * .17 * q; p.y -= cl * q * q * .05; p *= iS; float c = cos(iA.w), s = sin(iA.w); return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) + iA.xyz; }`;
    m.onBeforeCompile = s => { noFlip(s); s.uniforms.uTime = time; s.uniforms.tF = { value: flagTex }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + V).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = mix(normal, normalize(vec3(.3, .6, .7)), cl);').replace('#include <begin_vertex>', 'vec3 transformed = fly(); vB = iB.rgb; vU = vec3((uv.x + iB.w) / 5., uv.y, cl);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vB, vU; uniform sampler2D tF;').replace('#include <map_fragment>', 'diffuseColor.rgb = vU.z > .5 ? mix(vB, vec3(.78,.70,.52), texture2D(tF, vU.xy).r) * (.92 + .16 * sin(vU.x * 90.)) : vec3(.16,.10,.055);'); };
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.castShadow = false; scene.add(mesh); return { g, A, B, D, cap, n: 0 };
  })();
  const flag = (x, y, z, yaw, side, kind, s) => { if (flags.n >= flags.cap) return; const k = flags.n++, c = side < 0 ? null : sideCol[side]; flags.A.set([x, y, z, yaw], k * 4); flags.B.set(c ? [c.r, c.g, c.b, kind] : [0.4, 0.37, 0.3, kind], k * 4); flags.D[k] = s; };

  // ---- Marks on the ground: rings under the chosen, planned ranks ----
  const marks = (() => {
    const cap = 5200, c = document.createElement('canvas'); c.width = 256; c.height = 128; const q = c.getContext('2d'); q.strokeStyle = '#fff'; q.lineWidth = 15; q.beginPath(); q.arc(64, 64, 48, 0, 7); q.stroke(); q.fillStyle = '#fff'; q.beginPath(); q.moveTo(192, 14); q.lineTo(236, 84); q.lineTo(192, 64); q.lineTo(148, 84); q.fill();
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); const A = new Float32Array(cap * 4), B = new Float32Array(cap * 4); g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { t: { value: T.texture(c, false, false) } }, vertexShader: 'attribute vec4 iA, iB; varying vec4 vB; varying vec2 u; void main(){ vB = iB; float k = step(1.5, iB.w); vB.w -= k * 2.; vec2 p = position.xz; u = vec2((p.x * -.5 + .5 + k) * .5, p.y * .5 + .5); float c = cos(iA.w), s = sin(iA.w), r = clamp(distance(cameraPosition, iA.xyz) / 95., 1., 2.1) * mix(.62, .5, k); vec2 q = vec2(p.x * c + p.y * s, -p.x * s + p.y * c) * r; gl_Position = projectionMatrix * viewMatrix * vec4(iA.x + q.x, iA.y + .1, iA.z + q.y, 1.); }', fragmentShader: 'varying vec4 vB; varying vec2 u; uniform sampler2D t; void main(){ float a = texture2D(t, u).a * vB.w; if (a < .02) discard; gl_FragColor = vec4(vB.rgb, a);\n#include <colorspace_fragment>\n}' });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 3; scene.add(mesh); return { g, A, B, cap, n: 0 };
  })();
  const mark = (x, y, z, yaw, c, a, arrow) => { if (marks.n >= marks.cap) return; const k = marks.n++ * 4; marks.A[k] = x; marks.A[k + 1] = y; marks.A[k + 2] = z; marks.A[k + 3] = yaw; marks.B[k] = c[0]; marks.B[k + 1] = c[1]; marks.B[k + 2] = c[2]; marks.B[k + 3] = a + (arrow ? 2 : 0); };
  const flushDyn = (b, names, n) => { b.g.instanceCount = n; for (const [k, s] of names) { const a = b.g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(s, n * s)); a.needsUpdate = true; } };

  // ---- Camera ----
  const cam = { x: -190, z: 60, yaw: Math.PI / 2, dist: 95, tx: -190, tz: 60, tyaw: Math.PI / 2, tdist: 95, shake: 0 };
  const pitchOf = d => lerp(0.30, 1.02, smooth(10, 210, d));
  function placeCam(dt) {
    const k = 1 - Math.exp(-dt * 9); cam.x += (cam.tx - cam.x) * k; cam.z += (cam.tz - cam.z) * k; cam.yaw += (cam.tyaw - cam.yaw) * k; cam.dist += (cam.tdist - cam.dist) * k; cam.shake *= Math.exp(-dt * 6);
    const p = pitchOf(cam.dist), gy = Math.max(W.height(cam.x, cam.z), -1) + 1.5, h = Math.cos(p) * cam.dist, x = cam.x - Math.sin(cam.yaw) * h, z = cam.z - Math.cos(cam.yaw) * h; let y = gy + Math.sin(p) * cam.dist; const under = Math.abs(x) < HX && Math.abs(z) < HZ ? W.height(x, z) : W.height0(x, z); y = Math.max(y, under + 2.5);
    camera.position.set(x + (R() - 0.5) * cam.shake, y + (R() - 0.5) * cam.shake, z); camera.lookAt(cam.x, gy, cam.z); camera.updateMatrixWorld();
  }
  const vec = new THREE.Vector3(), dir = new THREE.Vector3();
  function pick(px, py) { // the ground under a point of the window
    vec.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2, 0.5).unproject(camera); dir.copy(vec).sub(camera.position).normalize(); const o = camera.position; if (dir.y > -0.01) return null; let t = 0, prev = 0; const H = (x, z) => Math.abs(x) < HX && Math.abs(z) < HZ ? W.ground(x, z) : W.height0(x, z);
    for (let i = 0; i < 400; i++) { const x = o.x + dir.x * t, y = o.y + dir.y * t, z = o.z + dir.z * t, d = y - H(x, z); if (d < 0) { let a = prev, b = t; for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (o.y + dir.y * m - H(o.x + dir.x * m, o.z + dir.z * m) < 0) b = m; else a = m; } return { x: o.x + dir.x * b, z: o.z + dir.z * b }; } prev = t; t += Math.max(0.6, d * 0.7); if (t > 1500) break; } return null;
  }
  const project = (x, y, z) => { vec.set(x, y, z).project(camera); return vec.z > 1 || vec.z < -1 ? null : { x: (vec.x + 1) / 2 * innerWidth, y: (1 - vec.y) / 2 * innerHeight }; };

  // ---- What the battle tells us to show ----
  function onEvent(e) {
    if (e.t === 'fall') { const b = fallen[e.kind]; b.live.push({ k: b.i, t: 0, s: (R() < 0.5 ? -1 : 1) * (0.94 + R() * 0.1) }); b.n = b.i; const c = sideCol[e.side]; put(b, e.x, e.y - 0.02, e.z, e.how === 'blade' ? e.face + Math.PI : e.face, R() * 6, 0, 0, 0, c, 0.82, 0.01); b.i = (b.i + 1) % b.cap; b.used = Math.min(b.cap, (b.used || 0) + 1); stamp(e.x, e.z, 1.7, 0.02, 0, 0.12); }
    else if (e.t === 'stick') { const k = stuck.i * 3, l = Math.hypot(e.vx, e.vy, e.vz); stuck.A.set([e.x, e.y - 0.05, e.z], k); stuck.D.set([e.vx / l, e.vy / l, e.vz / l], k); stuck.i = (stuck.i + 1) % stuck.cap; stuck.n = Math.min(stuck.cap, stuck.n + 1); stuck.dirty = true; }
    else if (e.t === 'burst') { for (let i = 0; i < 16; i++) { const a = R() * 6.28, s = 2 + R() * 5; puff(flame, e.x, e.y + 0.4, e.z, Math.cos(a) * s, 2 + R() * 6, Math.sin(a) * s, 0.3 + R() * 0.4, 1.3, 3.2, 0.5, [1.5, 0.42 + R() * 0.25, 0.07], 2.4); } for (let i = 0; i < 9; i++) { const a = R() * 6.28; puff(flame, e.x, e.y + 0.5, e.z, Math.cos(a) * 7, 5 + R() * 8, Math.sin(a) * 7, 0.7 + R() * 0.6, 0.22, 0.08, 1, [3, 1.4, 0.4], 0.5, 14); } for (let i = 0; i < 5; i++) puff(smoke, e.x + R() - 0.5, e.y + 1, e.z + R() - 0.5, R() - 0.5, 2 + R() * 2.4, R() - 0.5, 2.2 + R() * 1.8, 1.6, 6.5, 0.5, SOOT, 0.8); stamp(e.x, e.z, 7, 0.05, 0.4, 0); if (burns.length < 60) burns.push({ x: e.x, y: e.y, z: e.z, t: 1.5 + R() * 3 }); const l = lamps[0].life < lamps[1].life ? lamps[0] : lamps[1]; l.position.set(e.x, e.y + 3, e.z); l.life = 1; const d = Math.hypot(e.x - camera.position.x, e.z - camera.position.z); if (d < 70) cam.shake = Math.min(0.5, cam.shake + 0.22 * (1 - d / 70)); }
    else if (e.t === 'blow') { if (R() < 0.6) puff(flame, e.x, e.y + 1.6, e.z, (R() - 0.5) * 3, 1 + R() * 2, (R() - 0.5) * 3, 0.16, 0.3, 0.1, 0.8, [2, 1.6, 0.9], 1); puff(smoke, e.x, e.y + 0.4, e.z, 0, 0.6, 0, 0.9, 0.7, 2, 0.16, DUST); }
    else if (e.t === 'brace') for (let i = 0; i < 3; i++) puff(smoke, e.x, W.ground(e.x, e.z) + 0.6, e.z, R() * 2 - 1, 1 + R(), R() * 2 - 1, 1, 0.8, 2.6, 0.24, DUST);
    else if (e.t === 'castlefall') { const c = W.castles[e.side]; for (let i = 0; i < 70; i++) { const q = c.fireAt[i % c.fireAt.length]; puff(smoke, q[0] + R() * 12 - 6, q[1] + R() * 5, q[2] + R() * 12 - 6, R() * 6 - 3, 2 + R() * 6, R() * 6 - 3, 4 + R() * 4, 5, 20, 0.6, i % 2 ? SOOT : GREY, 0.7); } }
  }

  // ---- A frame ----
  const vis = new Float32Array(4600), fr = new THREE.Frustum(), mx = new THREE.Matrix4(); let dustT = 0, smokeT = 0, tramp = 0; const quality = { level: 0, slow: 0, tufts: true };
  function drawArmy(sim, al, dt) {
    const { S, byId } = sim; for (const b of near) b.n = 0; for (const b of far) b.n = 0;
    fr.setFromProjectionMatrix(mx.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const pl = fr.planes, cx = camera.position.x, cy = camera.position.y, cz = camera.position.z, NR = CHEAP ? 26 : 62, k6 = Math.min(1, dt * 6);
    for (let i = 0; i < S.hi; i++) { if (!S.alive[i]) continue; const x = lerp(S.px[i], S.x[i], al), y = lerp(S.py[i], S.y[i], al), z = lerp(S.pz[i], S.z[i], al), r = byId[S.reg[i]]; if (!r) continue;
      const rng = sim.K[r.kind].range > 0, want = r.rout ? 0 : rng ? (r.kind === ARCHER && (r.fireAt || r.atCastle) && !r.moving ? 1 : 0) : S.tgt[i] >= 0 || r.charge || (r.kind === SPEAR && r.order.t === 'hold' && r.foeD < 45) || (r.order.t === 'castle' && !r.moving) ? 1 : 0; vis[i] += (want - vis[i]) * k6;
      let out = false; for (let q = 0; q < 4; q++) { const p = pl[q]; if (p.normal.x * x + p.normal.y * y + p.normal.z * z + p.constant < -6) { out = true; break; } } if (out) continue;
      let df = S.face[i] - S.pface[i]; df -= Math.round(df / 6.28318) * 6.28318; const sp = S.speed[i], mv = r.kind === KNIGHT ? clamp(sp / 9, 0, 1) : clamp(sp / 3.4, 0, 1), d2 = (x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2, c = sideCol[r.side], sh = 0.86 + S.jit[i] * 0.26 + S.hitT[i] * 0.5, b = d2 < NR * NR ? near[r.kind] : far[r.kind];
      if (!put(b, x, y, z, S.pface[i] + df * al, S.phase[i], mv, S.swing[i] > 0 ? S.swing[i] : 0, vis[i], c, sh, 0)) put(far[r.kind], x, y, z, S.face[i], S.phase[i], mv, 0, vis[i], c, sh, 0);
    }
    if (api.figures) for (const [k, x, y, z, yaw, ph, mv, at, rd, side] of api.figures) put(near[k], x, y, z, yaw, ph, mv, at, rd, sideCol[side], 1, 0);
    for (const b of near) upload(b, b.n); for (const b of far) upload(b, b.n);
    for (const b of fallen) { if (!b.live.length) continue; let w = 0; for (const l of b.live) { l.t += dt; const f = Math.min(1, l.t / 0.55); b.iTint[l.k * 4 + 3] = l.s * Math.max(0.01, f * f); if (f < 1) b.live[w++] = l; } b.live.length = w; upload(b, b.used || 0); }
  }
  function drawBits(sim, al, dt, ui) {
    let n = 0; for (const a of sim.arrows) { if (n >= flying.cap) break; const k = n++ * 3; flying.A[k] = lerp(a.px, a.x, al); flying.A[k + 1] = lerp(a.py, a.y, al); flying.A[k + 2] = lerp(a.pz, a.z, al); flying.D[k] = a.vx; flying.D[k + 1] = a.vy; flying.D[k + 2] = a.vz; } flushDyn(flying, [['iA', 3], ['iD', 3]], n);
    if (stuck.dirty) { stuck.dirty = false; flushDyn(stuck, [['iA', 3], ['iD', 3]], stuck.n); }
    if (dt > 0) for (const a of sim.fires) { const x = lerp(a.px, a.x, al), y = lerp(a.py, a.y, al), z = lerp(a.pz, a.z, al); puff(flame, x, y, z, 0, 0, 0, 0.08, 1.05, 0.9, 0.9, [2.4, 1.05, 0.28]); for (let i = 0; i < 2; i++) puff(flame, x + (R() - 0.5) * 0.4, y + (R() - 0.5) * 0.4, z + (R() - 0.5) * 0.4, -a.vx * 0.05, 0.4, -a.vz * 0.05, 0.3 + R() * 0.25, 0.9, 0.2, 0.6, [1.7, 0.45, 0.07]); if (R() < 0.4) puff(smoke, x, y, z, 0, 0.6, 0, 1.3, 0.5, 2, 0.22, SOOT); }
    // flags: one with each regiment, on villages and on castles
    flags.n = 0; for (const r of sim.regs) if (r.men.length && !r.rout) { const i = r.men[0], S = sim.S; flag(lerp(S.px[i], S.x[i], al) + 0.5, lerp(S.py[i], S.y[i], al), lerp(S.pz[i], S.z[i], al), 0.5 + Math.sin(time.value * 0.7 + r.id) * 0.12, r.side, r.kind, 1.05); }
    for (const v of sim.villages) { const y = W.height(v.x - 3, v.z - 3); flag(v.x - 3, y, v.z - 3, 0.5, v.owner, 0, 1.6); } for (const c of sim.castles) { const f = W.castles[c.side].flag; flag(f[0], f[1] - 6.6 - (c.hp <= 0 ? 4 : 0), f[2], 0.5, c.side, 2, 2.6); }
    flushDyn(flags, [['iA', 4], ['iB', 4], ['iS', 1]], flags.n);
    // rings and planned ranks
    marks.n = 0; const S = sim.S; for (const r of sim.regs) { const hot = ui && (r.sel || ui.hover === r || (r.side !== 0 && r.aimed > 0)); if (!hot) continue; const c = r.side === 0 ? (r.sel ? [0.98, 0.80, 0.38] : [0.8, 0.8, 0.72]) : [0.95, 0.22, 0.12], a = r.sel ? 0.8 : r.aimed > 0 ? Math.min(1, r.aimed) : 0.5; for (const i of r.men) mark(lerp(S.px[i], S.x[i], al), lerp(S.py[i], S.y[i], al), lerp(S.pz[i], S.z[i], al), 0, c, a, false); }
    if (ui) for (const p of ui.plans) { const a = p.a, c = [0.98, 0.86, 0.5]; for (const e of p.list) for (let q = 0; q < e.pts.length; q += 2) mark(e.pts[q], W.ground(e.pts[q], e.pts[q + 1]), e.pts[q + 1], e.face, c, a, true); }
    flushDyn(marks, [['iA', 4], ['iB', 4]], marks.n);
  }
  function weather(sim, dt) {
    if (dt <= 0) return; const { S, byId } = sim; dustT -= dt; tramp -= dt; smokeT -= dt;
    if (tramp <= 0) { tramp = 0.25; for (let i = 0; i < S.hi; i++) if (S.alive[i] && S.speed[i] > 1 && R() < 0.42) stamp(S.x[i], S.z[i], byId[S.reg[i]].kind === KNIGHT ? 2.6 : 1.7, byId[S.reg[i]].kind === KNIGHT ? 0.034 : 0.016, 0, 0); }
    if (dustT <= 0) { dustT = 0.1; for (let i = 0; i < S.hi; i++) if (S.alive[i] && S.speed[i] > (byId[S.reg[i]].kind === KNIGHT ? 5 : 3) && R() < (byId[S.reg[i]].kind === KNIGHT ? 0.11 : 0.02) && smoke.list.length < 1400) puff(smoke, S.x[i], S.y[i] + 0.3, S.z[i], -S.vx[i] * 0.1, 0.5 + R() * 0.6, -S.vz[i] * 0.1, 1.6 + R(), 0.8, 3.6, 0.17, DUST); }
    if (smokeT <= 0) { smokeT = 0.32; for (const c of built.chimneys) if (smoke.list.length < 1700 && R() < 0.8) puff(smoke, c[0], c[1], c[2], 0.3 + R() * 0.3, 1.1 + R() * 0.4, 0.15, 6 + R() * 3, 0.6, 5, 0.2, GREY, 0.12); }
    for (const c of sim.castles) { const hurt = 1 - c.hp / c.max; if (hurt > 0.2) for (let k = 0; k < c.fireAt.length; k++) if (hurt > 0.2 + k * 0.15 && R() < dt * 26) { const q = W.castles[c.side].fireAt[k]; puff(flame, q[0] + R() * 3 - 1.5, q[1], q[2] + R() * 3 - 1.5, 0, 3 + R() * 2.5, 0, 0.8, 2.6, 0.8, 0.8, [2.4, 0.8, 0.14]); if (R() < 0.45) puff(smoke, q[0], q[1] + 2, q[2], 0.5, 3.4, 0.2, 5 + R() * 3, 2.6, 13, 0.42, SOOT, 0.2); } }
    let w = 0; for (const b of burns) { b.t -= dt; if (b.t <= 0) continue; if (R() < dt * 22) { puff(flame, b.x + (R() - 0.5) * 2.4, b.y - 0.2, b.z + (R() - 0.5) * 2.4, 0, 1.4 + R(), 0, 0.5 + R() * 0.3, 0.9, 0.3, 0.7, [2.2, 0.72, 0.12]); if (R() < 0.3) puff(smoke, b.x, b.y + 0.6, b.z, 0.2, 1.4, 0, 2.6, 0.8, 3.6, 0.24, SOOT, 0.3); } burns[w++] = b; } burns.length = w;
  }
  function draw(sim, al, dt, simDt, ui) {
    time.value += dt; uSize.value = tune.unit_size; placeCam(dt); mill.rotation.z += dt * 0.5; mill.rotation.order = 'YXZ';
    for (const e of ui ? ui.events : []) onEvent(e);
    for (const l of lamps) { l.life = Math.max(0, l.life - dt * 2.2); l.intensity = l.life * 130; }
    const ext = clamp(cam.dist * 0.95, 42, 190), f = { x: cam.x + Math.sin(cam.yaw) * ext * 0.18, z: cam.z + Math.cos(cam.yaw) * ext * 0.18 }, tex = ext * 2 / 2048; f.x = Math.round(f.x / tex / 4) * tex * 4; f.z = Math.round(f.z / tex / 4) * tex * 4; sun.target.position.set(f.x, 0, f.z); sun.position.set(f.x + SUN.x * 260, SUN.y * 260, f.z + SUN.z * 260); const sc = sun.shadow.camera; if (Math.abs(sc.right - ext) > ext * 0.04) { sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 20; sc.far = 560; sc.updateProjectionMatrix(); }
    const reach = clamp(cam.dist * 0.42, 12, 50); focus.value.set(cam.x - Math.sin(cam.yaw) * reach * 0.6, cam.z - Math.cos(cam.yaw) * reach * 0.6); grassMesh.visible = quality.tufts && cam.dist < 125;
    drawArmy(sim, al, dt); weather(sim, simDt); drawBits(sim, al, simDt, ui); drift(smoke, simDt); drift(flame, simDt); flushStamps();
    smoke.m.uniforms.px.value = flame.m.uniforms.px.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
    renderer.render(scene, camera);
  }
  function resize() { const q = quality.level; renderer.setPixelRatio(CHEAP ? 0.5 : Math.min(devicePixelRatio || 1, q === 0 ? 1.5 : q === 1 ? 1 : q === 2 ? 0.8 : 0.6)); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  function drop() { if (quality.level >= 3) return; quality.level++; if (quality.level >= 2) quality.tufts = false; if (quality.level === 2) { sun.shadow.mapSize.set(1024, 1024); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } if (quality.level === 3) sun.castShadow = false; resize(); }
  function reset() { clearScars(); for (const b of fallen) { b.i = 0; b.used = 0; b.live.length = 0; upload(b, 0); } stuck.i = stuck.n = 0; stuck.g.instanceCount = 0; smoke.list.length = flame.list.length = burns.length = 0; vis.fill(0); }
  addEventListener('resize', resize); resize(); clearScars();
  const api = { figures: null, renderer, scene, camera, cam, draw, pick, project, reset, drop, quality, resize, sideCol, soldierBatches: near, put, upload };
  return api;
}
