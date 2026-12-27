// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does a real flight model stay fun when you race it through gates?
// Date: 2026-12-27
// The sky: scattered sunlight baked at load, drifting cumulus, the cloud bank between gates 6 and
// 7, haze and light shafts. Also the sun colour and the sky light every other surface uses.
'use strict';
(function () {
  const TILE = IC.CLOUD_TILE, CHEAP = IC.CHEAP;
  const N3 = CHEAP ? 32 : 64;                 // voxels along the 3D noise
  const NM = CHEAP ? 256 : 512;               // texels along the cloud map
  const DIST_MAX = 900;                       // metres of empty air that map channel B can tell of
  const SKY_W = CHEAP ? 256 : 512, SKY_H = SKY_W / 2;
  const SUN_LUM = 9;       // the light level the whole game is balanced around

  // The bank follows the course from just after gate 6 to just past gate 7. World metres.
  const BANK = { ax: -480, az: -1235, bx: -2320, bz: -790 };
  // Cumulus dissolve in this strip, so the sun is never hidden as the plane leaves the bank.
  const CLEAR = { ax: -1500, az: -1000, bx: -2100 + IC.SUN.x * 5200, bz: -750 + IC.SUN.z * 5200, r0: 700, r1: 1500 };

  // The straight line from gate 6 to gate 7 runs up an open cleft in the bank, over a rising cloud
  // floor, so the next gate stays in sight; one thin wall (at WALL along it) hides it for a moment.
  const G6 = IC.gates[5].pos, G7 = IC.gates[6].pos, WALL = 0.47, WALL_W = 0.034;

  // ---- Air: Rayleigh, haze and ozone, per kilometre ------------------------------------------
  const RAY = [5.802e-3, 13.558e-3, 33.1e-3], OZO = [0.65e-3, 1.881e-3, 0.085e-3];
  const MIE = [0.070, 0.092, 0.123];          // golden-hour haze takes more blue than red
  const TOP_SUN = [1.05, 1.0, 0.93];          // sunlight above the air
  const EARTH = 6360, AIR_TOP = 6440;
  const lum = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;

  function sunTransmittance(h) { // through the air from h km up, toward the sun
    const mu = IC.SUN.y, r0 = EARTH + h, L = -r0 * mu + Math.sqrt(r0 * r0 * (mu * mu - 1) + AIR_TOP * AIR_TOP), n = 200, d = L / n, tau = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) * d, a = Math.sqrt(r0 * r0 + t * t + 2 * r0 * mu * t) - EARTH;
      const r = Math.exp(-a / 8), m = Math.exp(-a / 1.2) * 1.1, o = Math.max(0, 1 - Math.abs(a - 25) / 15);
      for (let k = 0; k < 3; k++) tau[k] += d * (RAY[k] * r + MIE[k] * m + OZO[k] * o);
    }
    return tau.map(x => Math.exp(-x));
  }

  // ---- Noise ----------------------------------------------------------------------------------
  // Adds weight * (1 at a random cell point, 0 a cell away) on a grid of f cells that tiles.
  function addWorley(out, n, f, seed, weight) {
    const rnd = IC.rand(seed), g = f + 2, P = new Float32Array(g * g * g * 3), Q = new Float32Array(f * f * f * 3);
    for (let i = 0; i < Q.length; i++) Q[i] = rnd();
    for (let z = 0, o = 0; z < g; z++) for (let y = 0; y < g; y++) for (let x = 0; x < g; x++, o += 3) { // points with a wrapped border
      const q = (((z - 1 + f) % f) * f + (y - 1 + f) % f) * f * 3 + ((x - 1 + f) % f) * 3;
      P[o] = Q[q] + x - 1; P[o + 1] = Q[q + 1] + y - 1; P[o + 2] = Q[q + 2] + z - 1;
    }
    const s = f / n;
    for (let z = 0, i = 0; z < n; z++) { const pz = (z + 0.5) * s, cz = pz | 0;
      for (let y = 0; y < n; y++) { const py = (y + 0.5) * s, cy = py | 0;
        for (let x = 0; x < n; x++, i++) { const px = (x + 0.5) * s, cx = px | 0; let m = 1;
          for (let c = cz; c < cz + 3; c++) for (let b = cy; b < cy + 3; b++) {
            let o = ((c * g + b) * g + cx) * 3;
            for (let a = 0; a < 3; a++, o += 3) { const dx = P[o] - px, dy = P[o + 1] - py, dz = P[o + 2] - pz, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; }
          }
          out[i] += weight * (1 - Math.sqrt(m)); } } }
  }
  function addPerlin(out, n, f, seed, weight) { // gradient noise that tiles, about -0.7..0.7
    const rnd = IC.rand(seed), G = new Float32Array(f * f * f * 3);
    for (let i = 0; i < G.length; i += 3) { const z = rnd() * 2 - 1, a = rnd() * 6.2832, r = Math.sqrt(1 - z * z); G[i] = r * Math.cos(a); G[i + 1] = r * Math.sin(a); G[i + 2] = z; }
    const s = f / n, I0 = new Int32Array(n), I1 = new Int32Array(n), F = new Float32Array(n), W = new Float32Array(n);
    for (let i = 0; i < n; i++) { const p = (i + 0.5) * s, c = p | 0, t = p - c; I0[i] = c; I1[i] = (c + 1) % f; F[i] = t; W[i] = t * t * t * (t * (t * 6 - 15) + 10); }
    const dot = (x, y, z, a, b, c) => { const o = ((z * f + y) * f + x) * 3; return G[o] * a + G[o + 1] * b + G[o + 2] * c; };
    for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
      const X = I0[x], X1 = I1[x], Y = I0[y], Y1 = I1[y], Z = I0[z], Z1 = I1[z], a = F[x], b = F[y], c = F[z], u = W[x], v = W[y], w = W[z];
      const l = (p, q, t) => p + (q - p) * t;
      out[i] += weight * l(l(l(dot(X, Y, Z, a, b, c), dot(X1, Y, Z, a - 1, b, c), u), l(dot(X, Y1, Z, a, b - 1, c), dot(X1, Y1, Z, a - 1, b - 1, c), u), v),
        l(l(dot(X, Y, Z1, a, b, c - 1), dot(X1, Y, Z1, a - 1, b, c - 1), u), l(dot(X, Y1, Z1, a, b - 1, c - 1), dot(X1, Y1, Z1, a - 1, b - 1, c - 1), u), v), w);
    }
  }
  function stretch(a, lo, hi) { // maps the lo..hi percentiles to 0..1, so thresholds mean the same at any size
    const s = Float32Array.from(a).sort(), p = s[(s.length * lo) | 0], q = s[Math.min(s.length - 1, (s.length * hi) | 0)], k = 1 / Math.max(q - p, 1e-6);
    for (let i = 0; i < a.length; i++) a[i] = IC.sat((a[i] - p) * k);
  }
  let noise = null; // RG8: R billows (Perlin-Worley), G fine Worley detail
  function makeNoise() {
    const n = N3, c = n * n * n, per = new Float32Array(c), wor = new Float32Array(c), det = new Float32Array(c);
    addPerlin(per, n, 4, 11, 1); addPerlin(per, n, 8, 12, 0.5); addPerlin(per, n, 16, 13, 0.25);
    addWorley(wor, n, 4, 21, 0.6); addWorley(wor, n, 8, 22, 0.28); addWorley(wor, n, 14, 23, 0.14);
    addWorley(det, n, 7, 31, 0.6); addWorley(det, n, 13, 32, 0.4);
    if (!CHEAP) addWorley(det, n, 25, 33, 0.2);
    stretch(per, 0.01, 0.99); stretch(wor, 0.01, 0.99);
    for (let i = 0; i < c; i++) per[i] = wor[i] * 0.68 + per[i] * 0.32;
    stretch(per, 0.01, 0.99); stretch(det, 0.01, 0.99);
    noise = new Uint8Array(c * 2);
    for (let i = 0; i < c; i++) { noise[i * 2] = per[i] * 255; noise[i * 2 + 1] = det[i] * 255; }
    const t = new THREE.Data3DTexture(noise, n, n, n);
    t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.unpackAlignment = 1;
    t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.needsUpdate = true; return t;
  }

  // The cumulus field: clouds built from overlapping round puffs, in loose groups with gaps.
  // R cover (0.45 is the edge, 1 the heart), G height, B metres to the nearest cloud / DIST_MAX.
  let map = null;
  function makeMap() {
    const n = NM, cell = TILE / n, sum = new Float32Array(n * n), hgt = new Float32Array(n * n), rnd = IC.rand(4207), K = 1 / 95, REACH = DIST_MAX + 60;
    const groups = []; for (let i = 0; i < 13; i++) groups.push([rnd() * TILE, rnd() * TILE, 900 + rnd() * 1500]);
    const gauss = () => (rnd() + rnd() + rnd() - 1.5) * 1.15;
    const puff = (x, z, r, tall) => {
      const R = r + REACH, a = Math.ceil((x - R) / cell), b = Math.floor((x + R) / cell), c = Math.ceil((z - R) / cell), d = Math.floor((z + R) / cell);
      for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
        const dx = (i + 0.5) * cell - x, dz = (j + 0.5) * cell - z, q = Math.sqrt(dx * dx + dz * dz) - r; if (q > REACH) continue;
        const o = ((j % n + n) % n) * n + (i % n + n) % n, w = Math.exp(-q * K); sum[o] += w; hgt[o] += w * tall;
      }
    };
    for (let k = 0; k < 74; k++) {
      const lone = rnd() < 0.24, g = groups[(rnd() * groups.length) | 0];
      const x = lone ? rnd() * TILE : g[0] + gauss() * g[2], z = lone ? rnd() * TILE : g[1] + gauss() * g[2];
      const big = Math.pow(rnd(), 1.7), size = 190 + 430 * big, tall = 0.22 + 0.62 * big + 0.16 * rnd(), ang = rnd() * 6.283, count = 4 + (rnd() * 5 | 0);
      puff(x, z, size, tall);
      for (let i = 1; i < count; i++) { // smaller puffs strung along one axis, as wind shears a cloud
        const s = (rnd() * 2 - 1) * size * 1.7, o = gauss() * size * 0.8;
        puff(x + Math.cos(ang) * s - Math.sin(ang) * o, z + Math.sin(ang) * s + Math.cos(ang) * o, size * (0.35 + 0.4 * rnd()), tall * (0.55 + 0.4 * rnd()));
      }
    }
    map = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) {
      const has = sum[i] > 1e-7, d = has ? -Math.log(sum[i]) / K : DIST_MAX;
      map[i * 4] = 255 * IC.sat(0.45 - d / 560); map[i * 4 + 1] = 255 * (has ? IC.sat(hgt[i] / sum[i]) : 0.4);
      map[i * 4 + 2] = 255 * IC.sat(d / DIST_MAX); map[i * 4 + 3] = 255;
    }
    const t = new THREE.DataTexture(map, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  }

  // ---- GLSL -----------------------------------------------------------------------------------
  // March order: cloud first (front to back, up to two layers), then haze behind and before it.
  const VOLUME_GLSL = /* glsl */`
uniform highp sampler3D sk_noise;
uniform vec4 sk_cum;   // cumulus: base m, top m, extinction per m, edge erosion
uniform vec4 sk_bkA;   // bank middle line: a.x, a.z, b.x, b.z
uniform vec4 sk_bkB;   // bank: half width m, base m, top m, extinction per m
uniform vec4 sk_haze;  // sea haze extinction per m, its depth m, high haze extinction per m, its depth m
uniform vec4 sk_lit;   // cloud sun gain, cloud ambient gain, shaft strength, unused
uniform vec2 sk_drift;  // m the cumulus have moved, so their shapes travel with them
#define SK_FAR 16000.
#define SK_SPLIT 740.
#define LANE_A vec3(${G6.toArray().map(v => v.toFixed(1)).join(',')})
#define LANE_B vec3(${G7.toArray().map(v => v.toFixed(1)).join(',')})
#define LANE_WALL ${WALL.toFixed(3)}
#define LANE_W ${WALL_W.toFixed(3)}
float sk_hg(float c, float g){ float k = 1. + g*g - 2.*g*c; return (1. - g*g) / (4.*PI * k * sqrt(k)); }
// Haze between the eye and t metres along the ray, as optical depth.
float sk_od(float y, float dy, float t){ vec2 H = sk_haze.yw, x = dy * t / H;
  vec2 f = mix((1. - exp(min(-x, vec2(40.)))) / (x + vec2(lessThan(abs(x), vec2(1e-3)))), 1. - .5*x, vec2(lessThan(abs(x), vec2(1e-3))));
  return dot(sk_haze.xz * exp(-max(y, -60.) / H) * f, vec2(t)); }
float sk_rag(float w, float h){ return mix(w, 1. - w, sat(h * 4.)); } // wisps at the base, billows above
// The bank between gates 6 and 7: fixed in the world, thin below and dense near the top.
float sk_cleft(vec3 p, float top){ // the cloud top, cut down to a floor under the way to gate 7
  const vec3 a = LANE_A, b = LANE_B; vec2 d = b.xz - a.xz, e = p.xz - a.xz; float u = dot(e, d) / dot(d, d), w = (u - LANE_WALL) / LANE_W;
  float open = (1. - smoothstep(170., 340., length(e - d * u))) * (1. - exp(-w*w*w*w));
  return mix(top, min(top, mix(a.y, b.y, min(u, 1.)) - 46.), open); }
float sk_bank(vec3 p, float lod, bool fine){
  if (p.y < sk_bkB.y || p.y > sk_bkB.z) return 0.;
  vec2 d = sk_bkA.zw - sk_bkA.xy, e = p.xz - sk_bkA.xy; float u = sat(dot(e, d) / dot(d, d)), r = 1. - length(e - d*u) / sk_bkB.x;
  if (r <= 0.) return 0.;
  float n = textureLod(sk_noise, p * vec3(1.,1.25,1.) / 760., lod).r;
  float core = smoothstep(.02, .42, r + (n - .5) * .4);
  float top = mix(sk_bkB.y + 40., sk_bkB.z - 34.*u, core) - 74.*(1. - n) * (1. - .4*n) - 9. + 9.*sin(p.x*.0061 + 1.4*sin(p.z*.0047));
  top = sk_cleft(p, top);
  float h = (p.y - sk_bkB.y) / max(top - sk_bkB.y, 1.); if (h >= 1.) return 0.;
  float a = core * sat(h * 7.) * sat((1. - h) * 6.) * sat(n * 1.9 + h * .55 - .25);
  if (fine && a > 0.){ float w = textureLod(sk_noise, p / 197. + .37, lod + .5).g; w = sk_rag(w, h) * sk_cum.w; a = sat((a - w) / (1.02 - w)); }
  return a * mix(.28, 1., smoothstep(.1, .8, h)) * sk_bkB.w; }
float sk_cumulus(vec3 p, vec4 m, float lod, bool fine){
  float base = sk_cum.x + (m.g - .5) * 90., h = (p.y - base) / ((sk_cum.y - sk_cum.x) * (.22 + .8*m.g));
  if (h <= 0. || h >= 1.) return 0.;
  float s = sat((m.r - mix(.36, .86, h*h*.75 + h*.25)) / .34) * sat(h * 14.); if (s <= 0.) return 0.;
  p.xz -= sk_drift; float n = textureLod(sk_noise, p * vec3(1.,1.1,1.) / 1240., lod).r, a = sat((n - 1. + s) * 1.8);
  if (fine && a > 0.){ float w = textureLod(sk_noise, p / 310. + .21, lod + .5).g; w = sk_rag(w, h) * sk_cum.w; a = sat((a - w) / (1.02 - w)); }
  return a * sk_cum.z * mix(.55, 1., h); }
vec4 sk_map(vec2 xz, float lod){ return textureLod(uCloudMap, xz / CLOUD_TILE + .5, lod); }
float sk_sunTau(vec3 p, int n, float lod){ // cloud between p and the sun: short steps, then longer ones
  float s = 20., a = 0., tau = 0.;
  for (int i = 0; i < 6; i++){ if (i >= n) break; vec3 q = p + uSunDir * (a + s*.5);
    tau += s * (q.y < SK_SPLIT ? sk_bank(q, lod, i < 1) : sk_cumulus(q, sk_map(q.xz, 0.), lod, i < 1)); a += s; s *= 1.95; }
  return tau; }
float sk_bankShade(vec3 p){ // the bank's soft shadow in the haze below it
  float y = max(545. - p.y, 0.); vec2 q = p.xz + uSunDir.xz * y / uSunDir.y, d = sk_bkA.zw - sk_bkA.xy, e = q - sk_bkA.xy;
  float r = 1. - length(e - d * sat(dot(e, d) / dot(d, d))) / sk_bkB.x; return 1. - .6 * smoothstep(0., .5, r) * smoothstep(0., 110., y); }
vec2 sk_slab(float o, float d, float lo, float hi){ float i = 1. / (abs(d) < 1e-5 ? (d < 0. ? -1e-5 : 1e-5) : d), a = (lo - o) * i, b = (hi - o) * i; return vec2(min(a, b), max(a, b)); }
// Light added by cloud and haze along a ray (rgb) and how much of what lies behind survives (a).
vec4 marchVolume(vec3 ro, vec3 rd, float maxDist, float jitter, int cloudSteps, int fogSteps){
  float far = min(maxDist, SK_FAR), N = clamp(float(cloudSteps), 1., 96.), q = 48. / N, horiz = max(length(rd.xz), 1e-3), mu = dot(rd, uSunDir);
  // Where the ray is inside each cloud layer. They never overlap in height, so one comes first.
  vec2 A = sk_slab(ro.y, rd.y, max(sk_cum.x - 45., SK_SPLIT), sk_cum.y + 50.); A = vec2(max(A.x, 0.), min(A.y, far));
  vec2 ax = sk_bkA.zw - sk_bkA.xy; float al = length(ax); ax /= al; vec2 e = ro.xz - sk_bkA.xy;
  vec2 B = sk_slab(ro.y, rd.y, sk_bkB.y, sk_bkB.z), b1 = sk_slab(dot(e, ax), dot(rd.xz, ax), -sk_bkB.x, al + sk_bkB.x), b2 = sk_slab(dot(e, vec2(-ax.y, ax.x)), dot(rd.xz, vec2(-ax.y, ax.x)), -sk_bkB.x, sk_bkB.x);
  B = vec2(max(max(B.x, 0.), max(b1.x, b2.x)), min(min(B.y, far), min(b1.y, b2.y)));
  if (A.y <= A.x) A = vec2(1e9); if (B.y <= B.x) B = vec2(1e9);
  vec2 s0 = A.x < B.x ? A : B, s1 = A.x < B.x ? B : A;
  // Three scattering orders at once: each deeper one sees thinner cloud and a rounder phase.
  vec3 ph = vec3(mix(sk_hg(mu, .78), sk_hg(mu, -.3), .4), mix(sk_hg(mu, .42), sk_hg(mu, -.2), .4), .0796 * .55);
  vec3 up = skyIrr(vec3(0.,1.,0.)), low = skyIrr(vec3(0.,-1.,0.)), sunL = uSunColor * sk_lit.x, L = vec3(0.);
  float T = 1., T0 = 1.; vec4 span = vec4(1e9, 1e9, 1e9, 1e9); // where each layer starts and stops blocking
  if (cloudSteps > 0 && s0.x < 1e8){
    float t = s0.x + jitter * min(16.*q + s0.x * .011*q, 90.); float near = 0.; bool second = false; vec2 s = s0;
    for (int i = 0; i < 96; i++){
      if (i >= cloudSteps || T < .015) break;
      if (t >= s.y){ if (second || s1.x > 1e8) break; second = true; T0 = T; s = s1; t = s.x + jitter * min(16.*q + s.x * .011*q, 90.); if (t >= s.y) break; }
      vec3 p = ro + rd * t; float ds = max((13. + t * .011) * q, .3 * (s.y - t) / (N - float(i))), lod = max(log2(ds / 34.), 0.), sig, h;
      bool bank = p.y < SK_SPLIT;
      if (bank){ sig = sk_bank(p, lod, true); h = (p.y - sk_bkB.y) / (sk_bkB.z - sk_bkB.y); }
      else { vec4 m = sk_map(p.xz, 0.); if (m.b > .06){ t += max(ds, (m.b * ${DIST_MAX.toFixed(1)} - 24.) * (.72 + .28*jitter) / horiz); continue; }
        sig = sk_cumulus(p, m, lod, true) * smoothstep(SK_FAR, 9500., t); h = (p.y - sk_cum.x) / (sk_cum.y - sk_cum.x); }
      if (sig <= 0.){ t += near > 0. ? ds * .35 : ds * 1.4; near -= 1.; continue; }
      if (near <= 0.){ near = 5.; if (t - s.x > ds){ t -= ds; continue; } } // a long step landed in cloud: go back and find its surface
      near = 5.; ds *= mix(1.7, .33, sq(T));
      ds = min(ds, s.y - t + 1.);
      float tau = sk_sunTau(p, T > .3 ? 5 : 3, lod), a = 1. - exp(-sig * ds);
      vec3 ex = exp(-tau * vec3(1., .32, .15)); float powder = mix(1. - .75 * exp(-tau * 1.6 - sig * 25.), 1., sat(mu * .5 + .5));
      vec3 c = sunL * dot(ex, ph) * powder * (bank ? terrainSun(p) : 1.) + mix(low, up, .25 + .75 * sat(h)) * (.55 + .45 * exp(-tau * .25)) * sk_lit.y;
      L += T * a * c * exp(-sk_od(ro.y, rd.y, t));
      if (second){ if (span.z > 1e8) span.z = t; span.w = t + ds; } else { if (span.x > 1e8) span.x = t; span.y = t + ds; }
      T *= 1. - a; t += ds;
    }
    if (!second) T0 = T;
    if (T < .015) { T = 0.; if (!second) T0 = 0.; }
  }
  // Haze. Its colour is the sky's own light in this direction, so distance melts into the sky.
  vec3 fd = normalize(vec3(rd.x, max(rd.y, .012), rd.z)), S = skyRad(fd), amb = min(up * .42, S * .55);
  vec3 lit = (S - amb) * min(sk_hg(mu, .6) / sk_hg(dot(fd, uSunDir), .6), 1.);
  float od = sk_od(ro.y, rd.y, maxDist), Tf = exp(-od);
  float T1 = T0 > 0. ? T / T0 : 1.;
  if (fogSteps <= 0){ // no shafts: one closed form, split where the cloud is
    float f0 = span.x < 1e8 ? exp(-sk_od(ro.y, rd.y, .5*(span.x + span.y))) : Tf, f1 = span.z < 1e8 ? exp(-sk_od(ro.y, rd.y, .5*(span.z + span.w))) : Tf;
    f0 = max(f0, Tf); f1 = clamp(f1, Tf, f0);
    L += (amb + lit) * ((1. - f0) + T0 * (f0 - f1) + T * (f1 - Tf));
  } else {
    float D = min(maxDist, 11000.), M = min(float(fogSteps), 64.), last = 1.;
    for (int i = 0; i < 64; i++){ if (i >= fogSteps) break;
      float k = float(i), t0 = D * pow(k / M, 1.7), t1 = D * pow((k + 1.) / M, 1.7), t = mix(t0, t1, jitter); vec3 p = ro + rd * t;
      float V = terrainSun(p) * cloudShadow(p) * sk_bankShade(p), now = exp(-sk_od(ro.y, rd.y, t1));
      float c = mix(1., T0, smoothstep(span.x, span.y + 1., t)) * mix(1., T1, smoothstep(span.z, span.w + 1., t));
      L += (amb + lit * mix(1., V, sk_lit.z)) * (last - now) * c; last = now; }
    L += (amb + lit) * (last - Tf) * T; // past the island there is nothing to cast a shaft
  }
  return vec4(max(L, vec3(0.)), sat(T * Tf)); }
`;

  const SKY_GLSL = /* glsl */`
uniform float sk_disc;
// The sky straight along rd: air, the glow close to the sun and the disc with its darker rim.
vec3 skyColor(vec3 rd){
  vec3 c = skyRad(rd); float a = length(rd - uSunDir); if (a > .35 || rd.y < -.01) return c;
  vec3 s = uSunColor / PI; c += s * vec3(1.,.9,.68) * (34. * exp(-a * 95.) + 5. * exp(-a * 42.)) * smoothstep(.35, .2, a);
  float r = a / .0052; if (r < 1.1){ float m = sqrt(max(1. - r*r, 0.)); c += s * sk_disc * (1. - vec3(.42, .56, .72) * (1. - m)) * smoothstep(1.08, .96, r); }
  return c; }
`;

  const VS = 'out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
  const DIR = 'vec3 dirOf(vec2 uv){ float a = (uv.x - .5) * 2. * PI, b = (uv.y - .5) * PI; return vec3(cos(b) * cos(a), sin(b), cos(b) * sin(a)); }\n';
  const v3 = a => 'vec3(' + a.map(x => x.toExponential(5)).join(',') + ')';

  const SKY_BAKE = DIR + /* glsl */`
in vec2 vUv; uniform vec3 uTopSun; uniform vec3 uGain; // gains: single scattering, blue lift, warm lift
const vec3 bR = ${v3(RAY)}, bM = ${v3(MIE)}, bO = ${v3(OZO)};
vec3 dens(float h){ return vec3(exp(-h / 8.), exp(-h / 1.2), max(0., 1. - abs(h - 25.) / 15.)); }
float exitAir(float r, float mu){ return -r*mu + sqrt(max(r*r*(mu*mu - 1.) + ${(AIR_TOP * AIR_TOP).toFixed(1)}, 0.)); }
void main(){
  vec3 rd = dirOf(vUv); float dy = rd.y; rd = normalize(vec3(rd.x, max(rd.y, .004), rd.z));
  const float r0 = ${(EARTH + 0.1).toFixed(2)}; float c = dot(rd, uSunDir), L = exitAir(r0, rd.y), last = 0.;
  float pR = 3. / (16.*PI) * (1. + c*c), gg = .74, pM = mix((1. - gg*gg) / (4.*PI * pow(1. + gg*gg - 2.*gg*c, 1.5)), .0796, .3);
  vec3 od = vec3(0.), sum = vec3(0.), lift = vec3(0.);
  const int N = ${CHEAP ? 20 : 40}, M = ${CHEAP ? 6 : 10};
  for (int i = 0; i < N; i++){ float t1 = L * sq((float(i) + 1.) / float(N)), dt = t1 - last, t = last + dt*.5; last = t1;
    float r = sqrt(r0*r0 + t*t + 2.*r0*rd.y*t), h = r - ${EARTH.toFixed(1)}; vec3 d = dens(h) * dt; od += d*.5;
    float ms = (r0 * uSunDir.y + t * c) / r, Ls = exitAir(r, ms), s0 = 0.; vec3 os = vec3(0.);
    for (int j = 0; j < M; j++){ float s1 = Ls * sq((float(j) + 1.) / float(M)), s = (s0 + s1)*.5; os += dens(sqrt(r*r + s*s + 2.*r*ms*s) - ${EARTH.toFixed(1)}) * (s1 - s0); s0 = s1; }
    vec3 Tv = exp(-(bR*od.x + bM*1.1*od.y + bO*od.z)), ts = bR*os.x + bM*1.1*os.y + bO*os.z;
    sum += Tv * exp(-ts) * (bR*pR*d.x + bM*pM*d.y);
    lift += Tv * exp(-ts * .35) * (bR*d.x * uGain.y + bM*d.y * uGain.z) / (4.*PI); // light scattered more than once
    od += d*.5; }
  vec3 col = uTopSun * (sum * uGain.x + lift);
  // Late haze throws much of the light only a few degrees aside: a wide gold glow round the sun.
  float a = length(rd - uSunDir); col += uSunColor / PI * vec3(1.,.8,.45) * (2. * exp(-a * 6.5) + 7. * exp(-a * 21.));
  // Below the horizon: the sea, seen dark from above and bright and hazy far out.
  float up = 1. - exp(min(dy, 0.) * 9.); vec3 sea = vec3(.055, .085, .1) + col * .03;
  float low = exp(-max(dy, 0.) * 4.5), side = .5 + .5 * c;
  col *= mix(vec3(1.), mix(vec3(.92,.85,.98), vec3(1.05,.84,.6), side), low); // late light: rose opposite the sun, gold beneath it
  sea = mix(sea, vec3(.035,.06,.075), .5); col = mix(col, sea, up);
  oColor = vec4(min(col, vec3(500.)), 1.); }`;

  const ENV_BAKE = DIR + 'in vec2 vUv;\n' + VOLUME_GLSL + /* glsl */`
void main(){ vec3 rd = dirOf(vUv), c = skyRad(rd);
  if (rd.y > .004){ vec4 v = marchVolume(vec3(0., 250., 1500.), rd, 30000., .5, ${CHEAP ? 24 : 72}, 0); c = c * v.a + v.rgb; }
  oColor = vec4(min(c, vec3(500.)), 1.); }`;

  const MAP_PASS = /* glsl */`
in vec2 vUv; uniform sampler2D uSrc; uniform vec2 uShift; uniform vec4 uClear; uniform vec2 uClearR;
void main(){ vec4 m = textureLod(uSrc, vUv - uShift, 0.); vec2 p = (vUv - .5) * CLOUD_TILE, d = uClear.zw - uClear.xy, e = p - uClear.xy;
  m.r = sat(m.r - .7 * (1. - smoothstep(uClearR.x, uClearR.y, length(e - d * sat(dot(e, d) / dot(d, d)))))); oColor = m; }`;

  // ---- Passes ---------------------------------------------------------------------------------
  let gl = null, scene = null, cam = null, quad = null, mapMat = null, mapRt = null, shownX = 1e9;
  let driftX = 0, driftZ = 0;
  function pass(mat, target) {
    const before = gl.getRenderTarget(), face = gl.getActiveCubeFace(), mip = gl.getActiveMipmapLevel();
    quad.material = mat; gl.setRenderTarget(target); gl.render(scene, cam); gl.setRenderTarget(before, face, mip);
  }
  const target = (w, h, mips, type) => new THREE.WebGLRenderTarget(w, h, {
    type: type || THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: mips, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping,
    magFilter: THREE.LinearFilter, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
  });
  const bake = (name, fs, extra) => IC.mat({ name, vs: VS, fs, uniforms: extra, depthTest: false, depthWrite: false });

  // Reads an equirect target back small. Returns 64 x 32 x RGBA floats.
  const RW = 64, RH = 32;
  function readBack(tex) {
    const rt = target(RW, RH, false), m = bake('sky-read', 'in vec2 vUv; uniform sampler2D uSrc; uniform vec2 uPx; void main(){ vec3 c = vec3(0.); for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) c += textureLod(uSrc, vUv + (vec2(i, j) - 1.5) * uPx, 0.).rgb; oColor = vec4(c / 16., 1.); }',
      { uSrc: { value: tex }, uPx: { value: new THREE.Vector2(1 / RW / 4, 1 / RH / 4) } });
    pass(m, rt); const raw = new Uint16Array(RW * RH * 4); gl.readRenderTargetPixels(rt, 0, 0, RW, RH, raw);
    const out = new Float32Array(raw.length); for (let i = 0; i < raw.length; i++) { const v = THREE.DataUtils.fromHalfFloat(raw[i]); out[i] = Number.isFinite(v) ? v : 0; }
    rt.dispose(); m.dispose(); return out;
  }
  // Fits 9 spherical harmonics, already blurred by the cosine lobe and divided by PI, so that
  // skyIrr() of an even sky gives back that sky's own radiance.
  function setSH(px) {
    const c = new Float64Array(27), K = [1 / (4 * Math.PI), 1 / (2 * Math.PI), 1 / (2 * Math.PI), 1 / (2 * Math.PI), 15 / (16 * Math.PI), 15 / (16 * Math.PI), 5 / (64 * Math.PI), 15 / (16 * Math.PI), 15 / (64 * Math.PI)];
    let total = 0; for (let j = 0; j < RH; j++) total += Math.cos(((j + 0.5) / RH - 0.5) * Math.PI) * RW;
    for (let j = 0; j < RH; j++) { const b = ((j + 0.5) / RH - 0.5) * Math.PI, y = Math.sin(b), w = Math.cos(b) * 4 * Math.PI / total;
      for (let i = 0; i < RW; i++) { const a = ((i + 0.5) / RW - 0.5) * 2 * Math.PI, x = Math.cos(b) * Math.cos(a), z = Math.cos(b) * Math.sin(a), o = (j * RW + i) * 4;
        const Y = [1, y, z, x, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y];
        for (let k = 0; k < 9; k++) for (let q = 0; q < 3; q++) c[k * 3 + q] += px[o + q] * Y[k] * w * K[k];
      } }
    for (let k = 0; k < 9; k++) IC.U.uSH.value[k].set(c[k * 3], c[k * 3 + 1], c[k * 3 + 2]);
  }

  const u = v => ({ value: v });
  const uniforms = {
    sk_noise: u(null), sk_cum: u(new THREE.Vector4()), sk_bkA: u(new THREE.Vector4(BANK.ax, BANK.az, BANK.bx, BANK.bz)),
    sk_bkB: u(new THREE.Vector4()), sk_haze: u(new THREE.Vector4()), sk_lit: u(new THREE.Vector4()), sk_disc: u(700), sk_drift: u(new THREE.Vector2()),
  };
  function writeUniforms() {
    const T = IC.tune, b = 3.912 / (T.skyHazeKm * 1000);
    uniforms.sk_cum.value.set(T.skyCloudBase, T.skyCloudTop, T.skyCloudThick, T.skyCloudErode);
    uniforms.sk_bkB.value.set(T.skyBankWidth, T.skyBankBase, T.skyBankTop, T.skyBankThick);
    uniforms.sk_haze.value.set(b * T.skyHazeSea, T.skyHazeSeaDepth, b * (1 - T.skyHazeSea), 1800);
    uniforms.sk_lit.value.set(T.skyCloudSun, T.skyCloudAmbient, T.skyShafts, 0);
    uniforms.sk_disc.value = T.skySunDisc;
  }
  // Slides the cover map downwind in place, so cloud, cloud shadow and reflections all agree.
  function slideMap() {
    if (Math.abs(driftX - shownX) < (CHEAP ? 16 : 0.2)) return;
    shownX = driftX; mapMat.uniforms.uShift.value.set(driftX / TILE, driftZ / TILE); pass(mapMat, mapRt);
  }

  /** Bakes the sky, cloud map, noise, reflections, sky light and sun colour. Call once, after World. */
  function init(renderer) {
    gl = renderer; cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); scene = new THREE.Scene();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    quad = new THREE.Mesh(g); quad.frustumCulled = false; scene.add(quad);
    const U = IC.U, Ts = sunTransmittance(0.1), k = SUN_LUM / lum(Ts.map((t, i) => t * TOP_SUN[i])), top = TOP_SUN.map(c => c * k);
    U.uSunColor.value.set(top[0] * Ts[0], top[1] * Ts[1], top[2] * Ts[2]);
    writeUniforms();
    uniforms.sk_noise.value = makeNoise();
    const src = makeMap();
    mapRt = target(NM, NM, true, THREE.UnsignedByteType); mapRt.texture.wrapT = THREE.RepeatWrapping;
    mapMat = bake('sky-map', MAP_PASS, { uSrc: u(src), uShift: u(new THREE.Vector2()), uClear: u(new THREE.Vector4(CLEAR.ax, CLEAR.az, CLEAR.bx, CLEAR.bz)), uClearR: u(new THREE.Vector2(CLEAR.r0, CLEAR.r1)) });
    slideMap(); U.uCloudMap.value = mapRt.texture;

    const skyRt = target(SKY_W, SKY_H, false), skyMat = bake('sky-bake', SKY_BAKE, { uTopSun: u(new THREE.Vector3(...top)), uGain: u(new THREE.Vector3(0.92, 1.1, 0.16)) });
    pass(skyMat, skyRt); U.uSkyTex.value = skyRt.texture; skyMat.dispose();
    setSH(readBack(skyRt.texture)); // the clouds below are lit by this first, cloudless fit

    const envRt = target(SKY_W, SKY_H, true), envMat = bake('sky-env', ENV_BAKE, uniforms);
    pass(envMat, envRt); envMat.dispose();
    U.uEnvTex.value = envRt.texture; U.uEnvLods.value = Math.log2(SKY_W) + 1;
    setSH(readBack(envRt.texture));
  }

  /** Moves the clouds. t is the drawn-world time in seconds. */
  function update(t) {
    if (!gl) return;
    const d = t * IC.tune.skyDrift; driftX = d * 0.96; driftZ = d * 0.28;
    uniforms.sk_drift.value.set(driftX, driftZ); writeUniforms(); slideMap();
  }

  // ---- The same clouds for the CPU ----------------------------------------------------------
  function noiseAt(x, y, z) { // channel R, blended between voxels like the GPU does
    const n = N3, fx = x * n - 0.5, fy = y * n - 0.5, fz = z * n - 0.5, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz), a = fx - ix, b = fy - iy, c = fz - iz, w = n - 1;
    let s = 0;
    for (let k = 0; k < 8; k++) { const i = k & 1, j = (k >> 1) & 1, l = k >> 2;
      s += noise[((((iz + l) & w) * n + ((iy + j) & w)) * n + ((ix + i) & w)) * 2] * (i ? a : 1 - a) * (j ? b : 1 - b) * (l ? c : 1 - c); }
    return s / 255;
  }
  function capsule(x, z, ax, az, bx, bz) { // [distance to the segment, how far along it 0..1]
    const dx = bx - ax, dz = bz - az, ex = x - ax, ez = z - az, h = IC.sat((ex * dx + ez * dz) / (dx * dx + dz * dz));
    capU = h; return Math.hypot(ex - dx * h, ez - dz * h);
  }
  let capU = 0;
  /** Cloud thickness at a world position: 0 clear air, 1 the heart of a cloud. */
  function cloudAt(p) {
    if (!noise) return 0;
    const T = IC.tune;
    if (p.y < 740) {
      const base = T.skyBankBase, topMax = T.skyBankTop; if (!(p.y > base && p.y < topMax)) return 0;
      const r = 1 - capsule(p.x, p.z, BANK.ax, BANK.az, BANK.bx, BANK.bz) / T.skyBankWidth; if (r <= 0) return 0;
      const n = noiseAt(p.x / 760, p.y * 1.25 / 760, p.z / 760), core = IC.smooth(0.02, 0.42, r + (n - 0.5) * 0.4);
      let top = IC.lerp(base + 40, topMax - 34 * capU, core) - 74 * (1 - n) * (1 - 0.4 * n) - 9 + 9 * Math.sin(p.x * 0.0061 + 1.4 * Math.sin(p.z * 0.0047));
      const dx = G7.x - G6.x, dz = G7.z - G6.z, ex = p.x - G6.x, ez = p.z - G6.z, u = (ex * dx + ez * dz) / (dx * dx + dz * dz), w = (u - WALL) / WALL_W;
      const open = (1 - IC.smooth(170, 340, Math.hypot(ex - dx * u, ez - dz * u))) * (1 - Math.exp(-w * w * w * w));
      top = IC.lerp(top, Math.min(top, IC.lerp(G6.y, G7.y, Math.min(u, 1)) - 46), open);
      const h = (p.y - base) / Math.max(top - base, 1); if (h >= 1) return 0;
      return core * IC.sat(h * 7) * IC.sat((1 - h) * 6) * IC.sat(n * 1.9 + h * 0.55 - 0.25) * IC.lerp(0.28, 1, IC.smooth(0.1, 0.8, h));
    }
    if (!(p.y < T.skyCloudTop + 50)) return 0;
    const wrap = v => ((Math.floor((v / TILE + 0.5) * NM) % NM) + NM) % NM, o = (wrap(p.z - driftZ) * NM + wrap(p.x - driftX)) * 4, g = map[o + 1] / 255;
    const cover = map[o] / 255 - 0.7 * (1 - IC.smooth(CLEAR.r0, CLEAR.r1, capsule(p.x, p.z, CLEAR.ax, CLEAR.az, CLEAR.bx, CLEAR.bz)));
    const h = (p.y - T.skyCloudBase - (g - 0.5) * 90) / ((T.skyCloudTop - T.skyCloudBase) * (0.22 + 0.8 * g)); if (h <= 0 || h >= 1) return 0;
    const s = IC.sat((cover - IC.lerp(0.36, 0.86, h * h * 0.75 + h * 0.25)) / 0.34) * IC.sat(h * 14);
    return s <= 0 ? 0 : IC.sat((noiseAt((p.x - driftX) / 1240, p.y * 1.1 / 1240, (p.z - driftZ) / 1240) - 1 + s) * 1.8);
  }

  IC.Sky = { init, update, uniforms, VOLUME_GLSL, SKY_GLSL, cloudAt };
})();
