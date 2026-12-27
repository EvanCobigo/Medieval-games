// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does a real flight model stay fun when you race it through gates?
// Date: 2026-12-27
// Particles: crash smoke and sparks, sea spray and splashes, dust, tyre smoke, wingtip vapour, gate
// glints and the specks that streak past at speed. Two instanced draws. Each particle is written once
// at birth into a ring buffer and the vertex shader works out where it has got to, so flight costs no
// memory and almost no processor time. Looks only: nothing here changes the flight.
'use strict';
(function () {
  const T = IC.tune, CAP = IC.CHEAP ? 640 : 2400, MOTES = IC.CHEAP ? 30 : 70, FLOATS = 20;
  const PUFF = 0, MIST = 1, STREAK = 2, SPARK = 3, LEAF = 4, TRAIL = 5, FOAM = 6; // how the shader draws one
  const rnd = IC.rand(90210), num = (v, d) => Number.isFinite(v) ? v : d;
  const span = (a, b) => a + (b - a) * rnd();
  const data = new Float32Array(CAP * FLOATS);
  const uni = {
    uNow: { value: 0 }, uWind: { value: new THREE.Vector3() }, uFire: { value: new THREE.Vector4(0, 0, 0, 0) },
    uNoise: { value: null }, uGlow: { value: 1 }, uMove: { value: new THREE.Vector3() }, uMote: { value: 0 },
  };
  let buf = null, puffs = null, motes = null, ready = false;
  let head = 0, lo = Infinity, hi = -1, now = 0, lastDeath = -1; // seconds of effects time; the last particle's end

  // ---- Shaders ----------------------------------------------------------------------------------
  const VS = /* glsl */`
in vec4 a0, a1, a2, a3, a4; // place+birth, velocity+life, size0 size1 drag lift, colour+kind, seed alpha stretch heat
uniform float uNow; uniform vec3 uWind; uniform vec4 uFire;
out vec2 vUv; out vec3 vPos; flat out vec3 vRight; flat out vec3 vUpv; flat out vec3 vCol; flat out vec3 vSun; flat out vec3 vFire; flat out vec4 vA; flat out vec3 vB; out float vZ;
void main(){
  float age = uNow - a0.w, life = a1.w; vUv = position.xy; vA = vec4(0.); vB = vec3(0.); vPos = vRight = vUpv = vCol = vSun = vFire = vec3(0.); vZ = 1.;
  gl_Position = vec4(0., 0., -2., 1.); if (age < 0. || age >= life) return; // dead: all four corners behind the lens
  int kind = int(a3.w + .5); float t = age / life, k = max(a2.z, 1e-3), stretch = a4.z;
  vec3 wind = (kind == ${TRAIL} || kind == ${FOAM}) ? vec3(0.) : uWind * (kind == ${STREAK} || kind == ${SPARK} ? .3 : 1.);
  float e = (1. - exp(-k * age)) / k;            // drag brings it to rest in the air around it
  vec3 c = a0.xyz, vel = a1.xyz;
  if (kind != ${TRAIL}) { c += wind * (age - e) + a1.xyz * e; c.y += a2.w * (age - e) / k; vel = wind + (a1.xyz - wind) * exp(-k * age); vel.y += a2.w * e; }
  else c += uWind * age * .6;
  float size = mix(a2.x, a2.y, kind == ${PUFF} || kind == ${MIST} ? 1. - exp(-3. * t) : t);
  vec3 toCam = cameraPosition - c; float dist = max(length(toCam), 1e-3); toCam /= dist;
  vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float thin = 1.;
  float halfL = size, halfW = size;
  if (kind == ${FOAM}) { r = vec3(cos(a4.x * 6.28), 0., sin(a4.x * 6.28)); u = vec3(-r.z, 0., r.x); }
  else if (stretch > 0.) { // long along its own path, turned to face the lens
    float s = length(vel); vec3 ax = s > .01 ? vel / s : vec3(0., 1., 0.), sd = cross(ax, toCam); float sl = length(sd);
    r = sl > .02 ? sd / sl : r; u = ax;
    float px = dist * 2. / max(projectionMatrix[1][1] * uRes.y, 1.); // never thinner than a pixel: it dims instead of flickering
    halfW = max(size, px * .8); thin = size / halfW;
    halfL = kind == ${TRAIL} ? stretch : halfW + s * stretch;
  } else if (kind == ${LEAF}) { // a leaf turns over as it falls
    float w = a4.x * 40. + age * (5. + 7. * a4.x); vec3 n = normalize(vec3(sin(w), .6 + .4 * cos(w * .7), cos(w * 1.3)));
    r = normalize(cross(n, vec3(.31, .2, .93))); u = cross(n, r);
  } else { float w = a4.x * 6.2832 + (a4.x - .5) * age * .9, cs = cos(w), sn = sin(w); vec3 r0 = r; r = r0 * cs + u * sn; u = u * cs - r0 * sn; }
  vec3 p = c + r * position.x * halfW + u * position.y * halfL;
  if (kind == ${PUFF} || kind == ${MIST}) p += toCam * min(size * .35, dist * .3);
  vec4 mv = viewMatrix * vec4(p, 1.); vZ = -mv.z; vPos = p; gl_Position = projectionMatrix * mv;
  vRight = r; vUpv = u; vCol = a3.rgb;
  float dim = kind == ${SPARK} ? 1. : terrainSun(c) * cloudShadow(c); vSun = uSunColor * dim;
  vec3 df = uFire.xyz - c; vFire = vec3(13., 4.7, 1.2) * uFire.w / (4. + dot(df, df) * .55); // the fire lights its own smoke
  float fade = kind == ${TRAIL} ? sat(age * 14.) * sq(1. - t) : kind == ${SPARK} ? 1. - t * t : sat(t * (kind == ${FOAM} ? 6. : 14.)) * (1. - smoothstep(.45, 1., t));
  // Close to the lens a puff would fill the screen, so it thins out there.
  fade *= smoothstep(.6, 1.2 + min(size, 3.) * .9, dist);
  vA = vec4(a4.x, a4.y * fade * thin, t, a4.w * exp(-age * 1.9)); vB = vec3(a3.w, size, dot(toCam, -uSunDir));
}`;
  const FS = /* glsl */`
in vec2 vUv; in vec3 vPos; flat in vec3 vRight; flat in vec3 vUpv; flat in vec3 vCol; flat in vec3 vSun; flat in vec3 vFire; flat in vec4 vA; flat in vec3 vB; in float vZ;
uniform sampler2D uNoise; uniform float uGlow;
void main(){
  if (vA.y <= .001) discard;
  int kind = int(vB.x + .5); float seed = vA.x, t = vA.z, r2 = dot(vUv, vUv);
  float behind = viewZ(textureLod(uDepthTex, gl_FragCoord.xy / uRes, 0.).r) - vZ; // the frame has no depth buffer of its own
  bool thin = kind == ${STREAK} || kind == ${SPARK} || kind == ${LEAF};
  float soft = thin ? step(0., behind) : sat(behind / max(vB.y * (kind == ${FOAM} ? .1 : .55), .05));
  if (kind != ${FOAM}) soft *= smoothstep(-.05, thin ? .05 : min(vB.y * .4, 1.2), vPos.y); // the sea is drawn separately: end softly at its surface
  if (soft <= 0. || (kind != ${TRAIL} && !thin && r2 >= 1.)) discard;
  float mu = -vB.z; // 1 looking straight into the sun
  vec3 col; float a; vec3 v = normalize(cameraPosition - vPos);
  if (kind == ${SPARK}) { // white-hot head, red tail
    float w = sat(1. - vUv.x * vUv.x), l = sat(.5 + .5 * vUv.y), hot = l * l * w * (1. - smoothstep(.8, 1., vUv.y));
    oColor = vec4(vCol * mix(vec3(1., .35, .12), vec3(1.), hot) * hot * vA.y * uGlow, 0.); return;
  }
  if (kind == ${STREAK}) { // a flung thread of water, brightest against the sun
    float w = sat(1. - vUv.x * vUv.x), l = sat(1. - vUv.y * vUv.y), brk = textureLod(uNoise, vec2(seed * 7.3, seed + vUv.y * .06), 0.).r;
    a = w * l * smoothstep(.28, .55, brk) * vA.y * soft;
    col = vSun / PI * (.35 + 1.6 * pow(sat(mu), 6.)) + skyIrr(vec3(0., 1., 0.)) * .55;
    oColor = vec4(col * vCol * a, a * .8); return;
  }
  if (kind == ${LEAF}) { // pointed at both ends, lit through from behind
    float edge = .55 * (1. - vUv.y * vUv.y) - abs(vUv.x), aa = max(fwidth(edge), 1e-3); a = sat(edge / aa + .5) * vA.y * soft; if (a <= 0.) discard;
    vec3 n = normalize(cross(vRight, vUpv)); float side = dot(n, v) < 0. ? -1. : 1.; n *= side; float nl = dot(n, uSunDir);
    vec3 alb = vCol * (1. - .35 * (1. - smoothstep(0., .05, abs(vUv.x))));
    col = alb * (vSun / PI * (sat(nl) + .6 * sat(-nl)) + skyIrr(n)); oColor = vec4(col * a, a); return;
  }
  // Cloudy kinds. Two layers of soft noise slide over each other, and eat the edge away as the puff ages.
  vec2 q = vUv * (kind == ${FOAM} ? .8 : .2) + vec2(seed * 5.17, seed * 9.41);
  vec4 n1 = textureLod(uNoise, q, 0.), n2 = textureLod(uNoise, q * 2.7 + (n1.xy - .5) * .22 + vec2(0., t * .12), 0.);
  float cloud = n1.r * .62 + n2.g * .38;
  if (kind == ${TRAIL}) { // overlapping lengths whose soft ends add up to an even line
    float w = exp(-vUv.x * vUv.x * 4.5) - .011, l = cos(vUv.y * PI * .5); a = max(w, 0.) * l * l * mix(1., smoothstep(.2, .7, cloud), .25 + .7 * t);
  } else if (kind == ${FOAM}) {
    float ring = (1. - smoothstep(.72, 1., sqrt(r2))) * mix(1., smoothstep(.1, .7, sqrt(r2)), t); a = ring * smoothstep(.36 + .3 * t, .62 + .3 * t, n1.b * .6 + n2.b * .4);
  } else {
    float body = 1. - r2, eat = mix(.22, .5, t); a = smoothstep(eat, eat + .42, cloud * (.42 + .75 * body) + .1 * body) * smoothstep(0., .35, body);
    if (kind == ${MIST}) { // a veil of fine drops: thick in the middle, gone well before the rim, with grain finer than the puff
      vec4 n3 = textureLod(uNoise, vUv * vec2(1.6, .8) + n1.xy * .3 + seed * 3.3, 0.);
      a = body * body * (.3 + .9 * cloud) * (.35 + .95 * smoothstep(.3, .75, n3.g)) * (1. - .5 * t); }
  }
  a = sat(a * vA.y * soft); if (a <= .002) discard;
  // A bulging normal built from the round shape and the noise gives each puff a lit side and a dark one.
  float rough = kind == ${MIST} ? .5 : 1.6; // water scatters light all through itself, so its shading is gentle
  vec3 n = kind == ${FOAM} ? vec3(0., 1., 0.) : normalize(vRight * (vUv.x + (n1.g - .5) * rough) * (kind == ${TRAIL} ? .6 : 1.) + (kind == ${TRAIL} ? vec3(0.) : vUpv * (vUv.y + (n2.r - .5) * rough)) + v * sqrt(max(1. - r2, .12)));
  float wrap = sat((dot(n, uSunDir) + .45) / 1.45), thinEdge = 1. - a;
  float glare = (kind == ${PUFF} ? .35 : 1.1) * pow(sat(mu * .5 + .5), 10.) * thinEdge; // light passing through the thin parts toward us
  vec3 deep = kind == ${PUFF} ? vec3(mix(.55, 1., cloud)) : vec3(1.);
  col = vCol * deep * (vSun / PI * (wrap * (.7 + .3 * cloud) + glare) + skyIrr(n) * (.6 + .4 * cloud) + vFire * (.35 + .65 * sat(.5 - .5 * n.y)));
  // Young crash smoke burns inside: flame shows through the gaps, white-yellow, then orange, then dark red.
  float h = sat(vA.w * (.35 + 1.5 * smoothstep(.4, .75, n2.r)) * (1.1 - r2));
  vec3 flame = vec3(1., .33 + .4 * h, .06 + .3 * h * h) * 38. * h * h * uGlow;
  oColor = vec4((col * (1. - h * .8) + flame) * a, a * (1. - .5 * h));
}`;
  // Specks hang still in a box of air that follows the lens. Speed alone draws them into lines.
  const MOTE_VS = /* glsl */`
in vec4 a0; uniform vec3 uMove; uniform float uMote; out vec2 vUv; flat out vec3 vCol; out float vZ;
void main(){
  const vec3 BOX = vec3(56., 34., 56.); float speed = length(uMove); vUv = position.xy; vZ = 1.; vCol = vec3(0.); gl_Position = vec4(0., 0., -2., 1.);
  if (uMote <= 0. || speed < 8.) return;
  vec3 q = a0.xyz * BOX + vec3(sin(uTime * .7 + a0.w * 40.), cos(uTime * .5 + a0.w * 70.), sin(uTime * .6 + a0.w * 90.)) * .35;
  vec3 rel = mod(q - cameraPosition, BOX) - BOX * .5, c = cameraPosition + rel, e = abs(rel) / (BOX * .5); if (c.y < .4) return;
  float dist = max(length(rel), .01), edge = (1. - smoothstep(.7, 1., max(e.x, max(e.y, e.z)))) * smoothstep(3.5, 8., dist);
  vec3 ax = uMove / speed, toCam = -rel / dist, sd = cross(ax, toCam); float sl = length(sd); if (sl < .03 || edge <= 0.) return;
  float px = dist * 2. / max(projectionMatrix[1][1] * uRes.y, 1.), w = max(.007, px * .7), len = .02 + speed * .0035;
  vec3 p = c + sd / sl * position.x * w + ax * position.y * len; vec4 mv = viewMatrix * vec4(p, 1.); vZ = -mv.z; if (vZ < .3) return;
  float mu = dot(-toCam, uSunDir), phase = .1 + 1.5 * pow(sat(mu * .5 + .5), 8.);
  vCol = (uSunColor * terrainSun(c) * cloudShadow(c) * phase + skyIrr(vec3(0., 1., 0.)) * .22) * edge * uMote * (.4 + .6 * a0.w) * (.007 / w) * smoothstep(.03, .2, sl);
  gl_Position = projectionMatrix * mv; }`;
  const MOTE_FS = /* glsl */`
in vec2 vUv; flat in vec3 vCol; in float vZ;
void main(){ float l = 1. - vUv.y * vUv.y, a = (1. - vUv.x * vUv.x) * l * l;
  if (viewZ(textureLod(uDepthTex, gl_FragCoord.xy / uRes, 0.).r) < vZ) discard; oColor = vec4(vCol * a, 0.); }`;

  // ---- Building -----------------------------------------------------------------------------------
  // A small repeating noise picture: two smooth cloud fields and one billowy one.
  function noiseTexture() {
    const N = 128, out = new Uint8Array(N * N * 4), r = IC.rand(4242);
    const field = (cells, octaves, billow) => {
      const f = new Float32Array(N * N); let amp = 0.5, sum = 0;
      for (let o = 0; o < octaves; o++, cells *= 2, amp *= 0.55) {
        const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = r();
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const u = x / N * cells, v = y / N * cells, i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
          const i1 = (i + 1) % cells, j1 = (j + 1) % cells;
          const n = IC.lerp(IC.lerp(g[j * cells + i], g[j * cells + i1], a), IC.lerp(g[j1 * cells + i], g[j1 * cells + i1], a), b);
          f[y * N + x] += amp * (billow ? 1 - Math.abs(2 * n - 1) : n);
        }
        sum += amp;
      }
      let a = Infinity, b = -Infinity; for (const v of f) { a = Math.min(a, v); b = Math.max(b, v); }
      for (let i = 0; i < f.length; i++) f[i] = (f[i] - a) / Math.max(1e-6, b - a); return f;
    };
    const f0 = field(5, 4, false), f1 = field(6, 4, false), f2 = field(9, 3, true);
    for (let i = 0; i < N * N; i++) { out[i * 4] = f0[i] * 255; out[i * 4 + 1] = f1[i] * 255; out[i * 4 + 2] = f2[i] * 255; out[i * 4 + 3] = 255; }
    const t = new THREE.DataTexture(out, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  }
  function quads(count) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = count; return g;
  }
  function material(name, vs, fs) {
    const m = IC.mat({ name, vs, fs, uniforms: uni, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.CustomBlending });
    // Colour arrives already multiplied by its cover, so smoke and glowing sparks share one draw. The
    // picture's own alpha is left alone: the temporal filter keeps a mask in it.
    m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
    return m;
  }
  /** Adds the two effect draws to the blended scene. */
  function init(fxScene) {
    if (ready) return;
    uni.uNoise.value = noiseTexture();
    for (let i = 0; i < CAP; i++) { data[i * FLOATS + 3] = -1e6; data[i * FLOATS + 7] = 1; }
    const g = quads(CAP); buf = new THREE.InstancedInterleavedBuffer(data, FLOATS); buf.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 5; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(buf, 4, i * 4));
    buf.onUpload(() => { lo = Infinity; hi = -1; });
    puffs = new THREE.Mesh(g, material('fx-puffs', VS, FS)); puffs.name = 'fx-puffs'; puffs.renderOrder = 20;
    const mg = quads(MOTES), md = new Float32Array(MOTES * 4); for (let i = 0; i < md.length; i++) md[i] = rnd();
    mg.setAttribute('a0', new THREE.InstancedBufferAttribute(md, 4));
    motes = new THREE.Mesh(mg, material('fx-motes', MOTE_VS, MOTE_FS)); motes.name = 'fx-motes'; motes.renderOrder = 21;
    for (const m of [puffs, motes]) { m.frustumCulled = false; m.matrixAutoUpdate = false; fxScene.add(m); }
    ready = true;
  }

  // ---- Making one particle. Numbers only, so nothing is allocated ------------------------------------
  let cr = 1, cg = 1, cb = 1;                                         // the colour of the next ones (linear albedo, or light for sparks)
  const paint = (r, g, b) => { cr = r; cg = g; cb = b; };
  function put(kind, x, y, z, vx, vy, vz, life, size0, size1, drag, lift, alpha, stretch, heat, wait) {
    const o = head * FLOATS, birth = now + (wait || 0);
    if (!Number.isFinite(x + y + z + vx + vy + vz)) return;
    data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = birth;
    data[o + 4] = vx; data[o + 5] = vy; data[o + 6] = vz; data[o + 7] = life;
    data[o + 8] = size0; data[o + 9] = size1; data[o + 10] = drag; data[o + 11] = lift;
    data[o + 12] = cr; data[o + 13] = cg; data[o + 14] = cb; data[o + 15] = kind;
    data[o + 16] = rnd(); data[o + 17] = alpha; data[o + 18] = stretch; data[o + 19] = heat;
    if (head < lo) lo = head; if (head > hi) hi = head;
    lastDeath = Math.max(lastDeath, birth + life); head = (head + 1) % CAP;
  }

  const groundAt = (x, z) => IC.World && IC.World.height ? num(IC.World.height(x, z), 0) : 0;
  const onStrip = (x, z) => { const R = IC.RUNWAY; return x > R.x0 && x < R.x1 && Math.abs(z - R.z) < R.width / 2; };
  const few = n => Math.max(1, Math.round(IC.CHEAP ? n * 0.4 : n));

  // ---- Bursts ---------------------------------------------------------------------------------------
  const lastAt = { dust: -9, splash: -9, sparks: -9, smoke: -9, leaves: -9, gate: -9 };
  let craft = null, wet = false;                                       // the aircraft, once update has seen it; went into the sea

  function tyrePuff(x, y, z, vx, vz, n, strength) {
    paint(0.42, 0.42, 0.44);
    for (let i = few(n); i-- > 0;) put(PUFF, x + span(-0.2, 0.2), y + 0.15, z + span(-0.25, 0.25), vx * span(0.15, 0.4) + span(-1, 1), span(0.4, 1.8), vz * 0.3 + span(-1.4, 1.4), span(0.7, 1.5), 0.22, span(1.1, 2), 2.4, 0.5, 0.5 * strength * T.fx_smoke, 0, 0, i * 0.008);
  }
  const KINDS = {
    dust(x, y, z, vx, vy, vz) {
      const big = craft && craft.crashed, g = Math.max(0, groundAt(x, z));
      if (!big) { if (onStrip(x, z)) tyrePuff(x, g, z, vx, vz, 8, 0.7); else dustPuffs(x, g, z, vx, vz, 10, 1); return; }
      paint(0.2, 0.155, 0.1); // earth thrown out in a ring, heavier along the way it was going
      for (let i = few(34); i-- > 0;) { const a = rnd() * 6.283, s = span(5, 19); put(PUFF, x + Math.cos(a) * 1.5, g + 0.5, z + Math.sin(a) * 1.5, Math.cos(a) * s + vx * 0.22, span(1, 7), Math.sin(a) * s + vz * 0.22, span(1.8, 4), 0.9, span(3.5, 7), 1.9, -0.3, 0.62 * T.fx_dust, 0, 0); }
      paint(0.11, 0.085, 0.06); // clods
      for (let i = few(26); i-- > 0;) { const a = rnd() * 6.283, s = span(4, 16); put(LEAF, x, g + 0.4, z, Math.cos(a) * s + vx * 0.3, span(6, 17), Math.sin(a) * s + vz * 0.3, span(1, 2.2), 0.09, 0.09, 0.25, -9.8, 1, 0, 0); }
    },
    splash(x, y, z, vx, vy, vz) {
      wet = true; const amt = T.fx_spray, dx = vx * 0.3, dz = vz * 0.3; paint(0.86, 0.9, 0.92);
      // The column: a narrow, fast core that climbs 10 to 15 m, and a wider, slower skirt that hides its foot.
      for (let i = few(70); i-- > 0;) { const k = rnd(), w = 2.6 - 1.7 * k; put(MIST, x + span(-w, w) * 0.6, 0.3, z + span(-w, w) * 0.6, dx + span(-w, w), 6 + 15 * k + span(0, 3), dz + span(-w, w), span(1.8, 2.6) + k * 1.3, span(0.5, 0.9), span(2, 3.4), 0.4, -9.8, 0.5 * amt, 0.07, 0, rnd() * 0.22); }
      for (let i = few(44); i-- > 0;) { const a = i * 2.4 + rnd(), s = span(5, 12); put(MIST, x + Math.cos(a) * 1.8, 0.3, z + Math.sin(a) * 1.8, Math.cos(a) * s + dx * 1.3, span(3, 9), Math.sin(a) * s + dz * 1.3, span(1, 2), 0.5, span(1.8, 3.2), 1, -8, 0.42 * amt, 0.07, 0, rnd() * 0.08); } // the crown
      for (let i = few(260); i-- > 0;) { const a = rnd() * 6.283, k = rnd(), s = span(0.5, 4) + 9 * (1 - k) * rnd(); put(STREAK, x + Math.cos(a), 0.4, z + Math.sin(a), Math.cos(a) * s + dx * (0.7 + 0.8 * rnd()), 6 + 13 * k + span(0, 3.5), Math.sin(a) * s + dz * (0.7 + 0.8 * rnd()), span(1.8, 3.6), span(0.012, 0.045), 0.02, 0.15, -9.8, 0.9 * amt, 0.02, 0, rnd() * 0.2); } // drops thrown clear and falling back
      paint(0.6, 0.66, 0.68); // foam: a white patch left behind and two rings running outward
      put(FOAM, x, 0.16, z, 0, 0, 0, 8, 3, 7, 1, 0, 0.75 * amt, 0, 0, 0.1);
      for (let i = 0; i < 2; i++) put(FOAM, x, 0.2 + i * 0.03, z, 0, 0, 0, 4.5 + i * 1.5, 2, 19 - i * 5, 1, 0, 0.7 * amt, 0, 0, i * 0.5);
    },
    sparks(x, y, z, vx, vy, vz) {
      const g = Math.max(0, groundAt(x, z)) + 0.4;
      for (let i = few(90); i-- > 0;) { const a = rnd() * 6.283, s = span(3, 20), hot = span(40, 130); paint(hot, hot * span(0.32, 0.6), hot * span(0.05, 0.16)); put(SPARK, x, Math.max(g, y), z, Math.cos(a) * s + vx * 0.35, span(1, 16), Math.sin(a) * s + vz * 0.35, span(0.4, 1.7), span(0.012, 0.03), 0.008, 0.6, -9.8, 1, 0.022, 0, rnd() * 0.1); }
    },
    smoke(x, y, z, vx, vy, vz) {
      const g = Math.max(0, groundAt(x, z)) + 0.8; paint(0.055, 0.05, 0.048);
      for (let i = few(40); i-- > 0;) put(PUFF, x + span(-1.5, 1.5), Math.max(g, y) + span(-0.4, 1), z + span(-1.5, 1.5), vx * 0.2 * rnd() + span(-5, 5), span(1, 10), vz * 0.2 * rnd() + span(-5, 5), span(2.2, 5), 0.9, span(3.5, 7), 1.5, 2.6, 0.85 * T.fx_smoke, 0, span(0.7, 1.4), rnd() * 0.18);
    },
    leaves(x, y, z, vx, vy, vz) {
      for (let i = few(90); i-- > 0;) { const dry = rnd(); paint(0.05 + dry * 0.12, 0.085 + dry * 0.03, 0.022); put(LEAF, x + span(-2.5, 2.5), y + span(-1.5, 2.5), z + span(-2.5, 2.5), vx * span(0.05, 0.45) + span(-5, 5), span(-1, 7), vz * span(0.05, 0.45) + span(-5, 5), span(2, 5), span(0.06, 0.15), 0.1, 1.9, -3.6, 1, 0, 0); }
      paint(0.13, 0.1, 0.065);
      for (let i = few(12); i-- > 0;) put(PUFF, x + span(-2, 2), y + span(-1, 2), z + span(-2, 2), vx * 0.15 + span(-3, 3), span(0, 3), vz * 0.15 + span(-3, 3), span(1.2, 2.6), 0.8, span(2.4, 4), 1.8, -0.4, 0.4 * T.fx_dust, 0, 0);
    },
    gate(x, y, z, vx, vy, vz) { // amber glints shed from the hoop, drawn along the way the aircraft went
      const s = Math.hypot(vx, vy, vz); if (s < 1) return; const fx = vx / s, fy = vy / s, fz = vz / s, flat = Math.hypot(fx, fz) || 1, rx = -fz / flat, rz = fx / flat;
      const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy; // up, square to the path
      for (let i = few(120); i-- > 0;) {
        const a = rnd() * 6.283, c = Math.cos(a), n = Math.sin(a), r = span(20, 23), out = span(-1, 5), go = s * span(0.15, 0.7), h = span(9, 26);
        paint(h, h * 0.52, h * 0.11);
        put(SPARK, x + (rx * c + ux * n) * r, y + uy * n * r, z + (rz * c + uz * n) * r, fx * go + (rx * c + ux * n) * out, fy * go + uy * n * out, fz * go + (rz * c + uz * n) * out, span(0.7, 1.9), span(0.03, 0.06), 0.01, 1.3, -1.6, 1, 0.035, 0, rnd() * 0.08);
      }
    },
  };
  /** One event's worth of particles. kind: dust, splash, sparks, smoke, leaves or gate; pos and vel are world vectors. */
  function burst(kind, pos, vel) {
    if (!ready || !KINDS[kind] || !pos) return;
    if (now - lastAt[kind] < 0.05 && now >= lastAt[kind]) return; // two wheels in one instant are one puff
    lastAt[kind] = now;
    const vx = vel ? num(vel.x, 0) : 0, vy = vel ? num(vel.y, 0) : 0, vz = vel ? num(vel.z, 0) : 0;
    KINDS[kind](pos.x, pos.y, pos.z, vx, vy, vz);
  }

  // ---- What the aircraft leaves behind while it flies ---------------------------------------------------
  function dustPuffs(x, y, z, vx, vz, n, strength) {
    paint(0.23, 0.185, 0.12);
    for (let i = few(n); i-- > 0;) put(PUFF, x + span(-0.3, 0.3), y + 0.15, z + span(-0.3, 0.3), vx * span(0.05, 0.3) + span(-1.2, 1.2), span(0.6, 2.6), vz * span(0.05, 0.3) + span(-1.2, 1.2), span(1.1, 2.6), 0.3, span(1.5, 3), 1.7, 0.15, 0.42 * strength * T.fx_dust, 0, 0);
  }
  const was = new THREE.Vector3(), tip = new THREE.Vector3(), prevTip = [new THREE.Vector3(), new THREE.Vector3()], wind = new THREE.Vector3();
  const wheelOn = [true, true, true];
  let known = false, trailLeft = 0, sprayLeft = 0, dustLeft = 0, smokeLeft = 0, vapour = 0, fire = 0;

  /** Once per drawn frame: ages everything and adds what the aircraft is doing now. */
  function update(dt, S, fl) {
    if (!ready || !fl) return;
    craft = fl; dt = IC.clamp(num(dt, 0), 0, 0.5); now += dt; uni.uNow.value = now; uni.uGlow.value = T.fx_glow;
    const pos = fl.pos, vel = fl.vel, speed = num(vel.length(), 0), air = fl.air, moved = known ? pos.distanceTo(was) : 0, jumped = !known || moved > Math.max(40, speed * dt * 3 + 5);
    if (fl.wind) { wind.set(num(fl.wind.x, 0), 0, num(fl.wind.z, 0)).clampLength(0, 14); uni.uWind.value.lerp(wind, 1 - Math.exp(-0.4 * dt)); } // slow, so old smoke is not shaken by gusts

    // Wingtip vapour: the low pressure of a hard turn wrings the damp sea air out along the tips.
    const g = Math.abs(num(air.g, 1)), wantV = fl.crashed || fl.onGround ? 0 : IC.smooth(T.fx_vapour_g, T.fx_vapour_g + 1.6, g) * IC.smooth(28, 50, speed);
    vapour = IC.damp(vapour, wantV, wantV > vapour ? 9 : 5, dt);
    for (let s = 0; s < 2; s++) {
      tip.set(s ? 4.95 : -4.95, -0.12, 0.45).applyQuaternion(fl.quat).add(pos);
      const from = prevTip[s];
      if (!jumped && vapour > 0.02 && dt > 0) {
        const step = 1.5, len = from.distanceTo(tip); let at = trailLeft; const inv = 1 / Math.max(len, 1e-6);
        const ax = (tip.x - from.x) * inv, ay = (tip.y - from.y) * inv, az = (tip.z - from.z) * inv; paint(0.92, 0.92, 0.93);
        for (let n = 0; at < len && n < 40; at += step, n++) put(TRAIL, from.x + ax * at, from.y + ay * at, from.z + az * at, ax, ay, az, 0.5 + 0.9 * vapour, 0.05, 0.34, 1, 0, T.fx_vapour * vapour, step, 0, (at / Math.max(len, 1e-6) - 1) * dt);
        if (s) trailLeft = Math.max(0, at - len);
      }
      from.copy(tip);
    }

    const ground = groundAt(pos.x, pos.z);
    if (!jumped && !fl.crashed && dt > 0) {
      // Spray: low over the sea the wing's downwash beats the surface up into a fan behind the aircraft.
      const h = pos.y - 1, low = ground < -0.5 && !fl.onGround ? IC.smooth(T.fx_spray_height, T.fx_spray_height * 0.3, h) * IC.smooth(25, 45, speed) : 0;
      if (low > 0.02) {
        sprayLeft += moved;
        const inv = 1 / Math.max(speed, 1), fx = vel.x * inv, fz = vel.z * inv; let n = 0;
        while (sprayLeft > 1.6 && n++ < 24) {
          sprayLeft -= 1.6; const side = rnd() < 0.5 ? -1 : 1, off = span(1.5, 6) * side, back = 3 + sprayLeft; paint(0.84, 0.88, 0.9);
          const x = pos.x - fx * back - fz * off, z = pos.z - fz * back + fx * off, o = span(2, 6) * side;
          put(MIST, x, 0.2, z, vel.x * 0.16 - fz * o, span(1.5, 5) * (0.5 + low), vel.z * 0.16 + fx * o, span(0.9, 1.9), 0.45, span(1.6, 3.2), 1.5, -3, 0.55 * low * T.fx_spray, 0, 0);
          put(STREAK, x, 0.15, z, vel.x * 0.25 - fz * o * 1.4, span(2.5, 7), vel.z * 0.25 + fx * o * 1.4, span(0.6, 1.4), span(0.012, 0.03), 0.015, 0.3, -9.8, 0.8 * low * T.fx_spray, 0.024, 0);
        }
        if (n >= 24) sprayLeft = 0;
      } else sprayLeft = 0;
      // Wheels: a puff as each tyre spins up, more while it slides, dust wherever there is no tarmac.
      dustLeft = fl.onGround ? dustLeft + moved : 0; const roll = dustLeft > 1.3;
      if (roll) dustLeft %= 1.3;
      if (fl.wheels) for (let i = 0; i < 3 && i < fl.wheels.length; i++) {
        const w = fl.wheels[i], x = num(w.x, pos.x), z = num(w.z, pos.z), strip = onStrip(x, z);
        if (w.on) {
          const y = Math.max(0, groundAt(x, z));
          if (!wheelOn[i] && speed > 12) { if (strip) tyrePuff(x, y, z, vel.x, vel.z, 9, 1); else dustPuffs(x, y, z, vel.x, vel.z, 7, 1); }
          else if (roll && strip && w.slip > 0.35 && speed > 6) tyrePuff(x, y, z, vel.x, vel.z, 1, IC.sat(w.slip) * 0.8);
          else if (roll && !strip && speed > 4) dustPuffs(x, y, z, vel.x, vel.z, 1, IC.sat(speed / 22));
        }
        wheelOn[i] = !!w.on;
      }
    } else for (let i = 0; i < 3; i++) wheelOn[i] = !fl.wheels || !fl.wheels[i] || !!fl.wheels[i].on; // no puff out of a restart

    // A wreck still carrying way ploughs the sea: spray thrown up either side and a wake of foam behind it.
    if (fl.crashed && wet && !jumped && dt > 0 && speed > 3 && pos.y < 3) {
      sprayLeft += moved; const inv = 1 / speed, fx = vel.x * inv, fz = vel.z * inv, k = IC.sat(speed / 35);
      for (let n = 0; sprayLeft > 0.7 && n < 24; n++) {
        sprayLeft -= 0.7; const o = span(-1, 1), out = o * (3 + 5 * k), x = pos.x - fx * sprayLeft - fz * o * 1.6, z = pos.z - fz * sprayLeft + fx * o * 1.6; paint(0.86, 0.9, 0.92);
        put(MIST, x, 0.25, z, vel.x * 0.45 - fz * out, span(4, 13) * (0.35 + 0.65 * k), vel.z * 0.45 + fx * out, span(1.1, 2.3), 0.5, span(1.6, 3), 0.7, -9.8, 0.5 * T.fx_spray, 0.07, 0);
        for (let i = 0; i < 2; i++) put(STREAK, x, 0.3, z, vel.x * 0.5 - fz * out * 1.5, span(4, 14) * (0.4 + 0.6 * k), vel.z * 0.5 + fx * out * 1.5, span(1, 2.4), span(0.012, 0.035), 0.02, 0.2, -9.8, 0.9 * T.fx_spray, 0.02, 0);
        if (n % 4 === 0) { paint(0.6, 0.66, 0.68); put(FOAM, x, 0.15, z, 0, 0, 0, span(4, 7), 1.4, span(3, 5), 1, 0, 0.6 * T.fx_spray, 0, 0); }
      }
    }

    // The wreck burns until the restart, and lights its own smoke.
    const burning = fl.crashed && !wet && ground > -0.5;
    if (!fl.crashed) wet = false;
    fire = IC.damp(fire, burning ? 1 : 0, burning ? 10 : 3, dt);
    if (burning) {
      const y = Math.max(ground, pos.y - 1) + 0.6; const slide = IC.sat(speed / 30); smokeLeft += dt * (IC.CHEAP ? 7 : 19) * (1 + 1.6 * slide); paint(0.04, 0.036, 0.034);
      // While it slides, the smoke is laid evenly along the way it came and dragged after it: one plume, not beads.
      for (let n = 0; smokeLeft > 1 && n < 12; n++) {
        smokeLeft--; const back = rnd() * dt, carry = span(0.1, 0.6); put(PUFF, pos.x - vel.x * back + span(-1.1, 1.1), y, pos.z - vel.z * back + span(-1.1, 1.1), vel.x * carry + span(-1, 1), span(2.5, 6), vel.z * carry + span(-1, 1), span(2.4, 4.6), 0.6 + 0.4 * slide, span(2.6, 5) + slide, 0.9, 1.6, 0.8 * T.fx_smoke, 0, span(0.7, 1.5) * (1 - 0.45 * slide));
      }
    } else smokeLeft = 0;
    if (fl.crashed || fire > 0.01) { if (burning) uni.uFire.value.set(pos.x, ground + 1.4, pos.z, 0); uni.uFire.value.w = fire * T.fx_glow * (0.8 + 0.14 * Math.sin(now * 23) + 0.1 * Math.sin(now * 37.3)); } else uni.uFire.value.w = 0;
    was.copy(pos); known = true;

    const lens = IC.Render && IC.Render.camera, inside = !!lens && lens.position.distanceToSquared(pos) < 12; // the pilot's eye is under a metre from the aircraft's middle
    motes.visible = !IC.settings.reducedMotion && !inside && speed > 20 && T.fx_motes > 0;
    uni.uMove.value.copy(vel); uni.uMote.value = T.fx_motes * IC.smooth(22, 70, speed);
    puffs.visible = now < lastDeath;
    if (hi >= 0) { // send only what is new since the last upload
      range.start = lo * FLOATS; range.count = (hi - lo + 1) * FLOATS; buf.updateRanges.length = 0; buf.updateRanges.push(range); buf.needsUpdate = true;
    }
  }
  const range = { start: 0, count: 0 };

  IC.Fx = { init, update, burst };
})();
