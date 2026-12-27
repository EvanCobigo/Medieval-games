// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does a real flight model stay fun when you race it through gates?
// Date: 2026-12-27
// The ground and the sea: a quadtree mesh that gets finer toward the camera, the ground material
// with the runway painted in, and the water shading that Render's composite calls.
'use strict';
(function () {
  const U = IC.U, clamp = IC.clamp, sat = IC.sat, tune = IC.tune;

  // ==== Detail textures ======================================================================
  // Five tiling layers in one array texture, so all of them cost one sampler.
  // Layers 0..3: RG surface slope, B tone, A height. Layer 4: four separate soft noises.
  const LAYERS = { grass: 0, rock: 1, gravel: 2, sand: 3, noise: 4 };

  /** Adds one octave of tiling smooth noise, fx by fy cells, into out (N by N). */
  function addNoise(out, N, fx, fy, amp, rnd, ridged) {
    const lat = new Float32Array(fx * fy); for (let i = 0; i < lat.length; i++) lat[i] = rnd() * 2 - 1;
    const i0 = new Int32Array(N), i1 = new Int32Array(N), w = new Float32Array(N), row = new Float32Array(fx);
    for (let x = 0; x < N; x++) { const u = x * fx / N, f = Math.floor(u), t = u - f; i0[x] = f % fx; i1[x] = (f + 1) % fx; w[x] = t * t * (3 - 2 * t); }
    for (let y = 0, o = 0; y < N; y++) {
      const u = y * fy / N, f = Math.floor(u); let t = u - f; t = t * t * (3 - 2 * t);
      const a = (f % fy) * fx, b = ((f + 1) % fy) * fx;
      for (let i = 0; i < fx; i++) row[i] = lat[a + i] + (lat[b + i] - lat[a + i]) * t;
      for (let x = 0; x < N; x++, o++) { const p = row[i0[x]], v = p + (row[i1[x]] - p) * w[x]; out[o] += ridged ? amp * (1 - 2 * Math.abs(v)) : amp * v; }
    }
  }
  function fbm(N, fx, fy, octaves, gain, rnd, ridged) {
    const out = new Float32Array(N * N); let a = 1;
    for (let i = 0; i < octaves && fx <= N / 2 && fy <= N / 2; i++) { addNoise(out, N, fx, fy, a, rnd, ridged); a *= gain; fx *= 2; fy *= 2; }
    return out;
  }
  /** Rescales to mean 0.5 and the given spread, clamped to 0..1. */
  function level(h, spread) {
    let m = 0, s = 0; const n = h.length; for (let i = 0; i < n; i++) m += h[i]; m /= n;
    for (let i = 0; i < n; i++) { const d = h[i] - m; s += d * d; } const k = spread / Math.sqrt(s / n + 1e-9);
    for (let i = 0; i < n; i++) { const v = 0.5 + (h[i] - m) * k; h[i] = v < 0 ? 0 : v > 1 ? 1 : v; }
    return h;
  }
  /** Tiling cell pattern: nearest distance f1, second nearest f2 and a random value per cell. */
  function cells(N, cx, cy, jitter, rnd, warp, warpAmp) {
    const n = cx * cy, px = new Float32Array(n), py = new Float32Array(n), id = new Float32Array(n);
    for (let i = 0; i < n; i++) { px[i] = 0.5 + (rnd() - 0.5) * jitter; py[i] = 0.5 + (rnd() - 0.5) * jitter; id[i] = rnd(); }
    const f1 = new Float32Array(N * N), f2 = new Float32Array(N * N), who = new Float32Array(N * N);
    for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o++) {
      const k = warp ? (warp[o] - 0.5) * warpAmp : 0, u = x * cx / N + k + cx, v = y * cy / N - k + cy, iu = Math.floor(u), iv = Math.floor(v);
      let a = 9, b = 9, w = 0;
      for (let j = -1; j < 2; j++) { const yy = iv + j, ry = ((yy % cy) + cy) % cy * cx; for (let i = -1; i < 2; i++) {
        const xx = iu + i, c = ry + ((xx % cx) + cx) % cx, dx = xx + px[c] - u, dy = yy + py[c] - v, d = dx * dx + dy * dy;
        if (d < a) { b = a; a = d; w = c; } else if (d < b) b = d; } }
      f1[o] = Math.sqrt(a); f2[o] = Math.sqrt(b); who[o] = id[w];
    }
    return { f1, f2, who };
  }
  /** Writes one layer: slopes from the height map h, with tile and relief in metres. */
  function pack(data, layer, N, h, tone, tile, relief) {
    const k = relief * N / (2 * tile), M = N - 1; let o = layer * N * N * 4;
    for (let y = 0; y < N; y++) { const r = y * N, up = ((y + M) & M) * N, dn = ((y + 1) & M) * N; for (let x = 0; x < N; x++, o += 4) {
      const sx = (h[r + ((x + M) & M)] - h[r + ((x + 1) & M)]) * k, sy = (h[up + x] - h[dn + x]) * k, l = 1 / Math.sqrt(1 + sx * sx + sy * sy);
      data[o] = 128 + 127 * sx * l; data[o + 1] = 128 + 127 * sy * l; data[o + 2] = 255 * tone[r + x]; data[o + 3] = 255 * h[r + x];
    } }
  }
  function makeDetail(N) {
    const data = new Uint8ClampedArray(N * N * 4 * 5), n2 = N * N, rnd = IC.rand(9241);
    { // grass: thousands of drawn blades over uneven turf
      const h = level(fbm(N, 6, 6, 6, 0.6, rnd), 0.13), tone = level(fbm(N, 5, 5, 6, 0.65, rnd), 0.11), M = N - 1;
      for (let i = 0; i < n2; i++) h[i] *= 0.6;
      const len = Math.max(4, N / 44), count = Math.floor(n2 / 26);
      for (let i = 0; i < count; i++) {
        let x = rnd() * N, y = rnd() * N; const a = rnd() * 6.283, l = len * (0.5 + rnd()), top = 0.35 + rnd() * 0.5, c = rnd(), bend = (rnd() - 0.5) * 0.12;
        let dx = Math.cos(a), dy = Math.sin(a);
        for (let s = 0; s < l; s++) { const o = ((y & M) * N) + (x & M), v = h[o] * 0.55 + top * (0.35 + 0.65 * s / l);
          if (v > h[o]) { h[o] = v < 1 ? v : 1; tone[o] = tone[o] * 0.3 + 0.7 * (0.22 + 0.3 * s / l + 0.4 * c); }
          x += dx + N; y += dy + N; x -= x >= 2 * N ? 2 * N : N; y -= y >= 2 * N ? 2 * N : N; dx -= dy * bend; dy += dx * bend; }
      }
      pack(data, 0, N, h, tone, 3.2, 0.045);
    }
    { // rock: bedded, broken blocks with cracks between them. v is up the cliff
      const soft = level(fbm(N, 3, 6, 7, 0.55, rnd), 0.17), bed = level(fbm(N, 2, 22, 5, 0.6, rnd), 0.18), rid = level(fbm(N, 5, 4, 7, 0.55, rnd, true), 0.17);
      const big = cells(N, 5, 9, 0.95, rnd, soft, 1.6), small = cells(N, 17, 26, 0.9, rnd, rid, 1.8), h = new Float32Array(n2), tone = new Float32Array(n2);
      for (let i = 0; i < n2; i++) {
        const c1 = sat((big.f2[i] - big.f1[i]) * 7), c2 = sat((small.f2[i] - small.f1[i]) * 4);
        const v = (0.30 * big.who[i] + 0.16 * small.who[i] + 0.34 * bed[i] + 0.30 * rid[i] + 0.12 * soft[i] - 0.06) * (0.55 + 0.45 * c1) * (0.82 + 0.18 * c2);
        h[i] = sat(v * 1.12); tone[i] = sat((0.18 + 0.32 * soft[i] + 0.22 * big.who[i] + 0.16 * small.who[i] + 0.25 * rid[i]) * (0.5 + 0.5 * c1) * (0.8 + 0.2 * c2));
      }
      pack(data, 1, N, h, tone, 14, 0.75);
    }
    { // gravel: domed stones of two sizes. Seen at a large scale it also stands in for tree crowns
      const n = level(fbm(N, 8, 8, 6, 0.6, rnd), 0.16), a = cells(N, 30, 30, 0.85, rnd, n, 0.5), b = cells(N, 71, 71, 0.85, rnd, n, 0.7), h = new Float32Array(n2), tone = new Float32Array(n2);
      for (let i = 0; i < n2; i++) {
        const ra = a.who[i], ea = sat((a.f2[i] - a.f1[i]) * 3.2), da = Math.sqrt(sat(1 - a.f1[i] * a.f1[i] * 2.2)), rb = b.who[i], eb = sat((b.f2[i] - b.f1[i]) * 3);
        const A = (0.35 + 0.65 * ra) * da * Math.sqrt(ea), B = (0.12 + 0.36 * rb) * Math.sqrt(eb), big = A > B;
        h[i] = sat((big ? A : B) * 0.92 + (n[i] - 0.5) * 0.18); tone[i] = sat((big ? 0.25 + 0.5 * ((ra * 7.3) % 1) * (0.5 + 0.5 * ea) : 0.12 + 0.45 * ((rb * 5.7) % 1) * eb) + (n[i] - 0.5) * 0.35 + 0.05);
      }
      pack(data, 2, N, h, tone, 2.4, 0.05);
    }
    { // sand: wind ripples that fork and bend, with loose grain
      const w = level(fbm(N, 3, 3, 4, 0.5, rnd), 0.2), g = level(fbm(N, 64, 64, 3, 0.8, rnd), 0.2), m = level(fbm(N, 4, 4, 6, 0.6, rnd), 0.16), h = new Float32Array(n2), tone = new Float32Array(n2);
      for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
        const s = Math.sin((y / N * 17 + w[i] * 3.4) * 6.28318), r = 0.5 + 0.5 * s + 0.12 * Math.sin((y / N * 34 + w[i] * 6.8) * 6.28318 + 0.9);
        h[i] = sat(0.16 + 0.5 * r * sat(m[i] * 2 - 0.3) + (m[i] - 0.5) * 0.5 + (g[i] - 0.5) * 0.12); tone[i] = sat(0.28 + 0.2 * r + (g[i] - 0.5) * 0.45 + (m[i] - 0.5) * 0.35);
      }
      pack(data, 3, N, h, tone, 3.0, 0.02);
    }
    for (let c = 0, f = [4, 5, 8, 12]; c < 4; c++) { const h = level(fbm(N, f[c], f[c], 7, 0.55, rnd), 0.18); for (let i = 0, o = 4 * n2 * 4 + c; i < n2; i++, o += 4) data[o] = 255 * h[i]; }
    const t = new THREE.DataArrayTexture(new Uint8Array(data.buffer), N, N, 5);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.name = 'ground-detail'; t.needsUpdate = true;
    return t;
  }

  /** Wave slopes in RG and their squares in BA. The mip chain then holds the exact roughness that
   *  is lost with distance: variance = mean of squares - square of mean. Half float, own mips. */
  function makeWaves(N) {
    const rnd = IC.rand(5077), sx = new Float32Array(N * N), sy = new Float32Array(N * N), waves = IC.CHEAP ? 26 : 64, cos = new Float32Array(N);
    for (let i = 0; i < N; i++) cos[i] = Math.cos(i / N * 2 * Math.PI);
    for (let w = 0; w < waves; w++) {
      const k = 2 * Math.pow(N / 11, Math.pow(rnd(), 0.8)), a = (rnd() + rnd() + rnd() - 1.5) * 1.5; // spread around +x, the way the wind blows
      const kx = Math.max(1, Math.round(k * Math.cos(a))), ky = Math.round(k * Math.sin(a)), kl = Math.hypot(kx, ky), ph = Math.floor(rnd() * N), amp = Math.pow(kl, -0.22);
      const ax = amp * kx / kl, ay = amp * ky / kl;
      for (let y = 0, o = 0; y < N; y++) { let p = (((ky * y + ph) % N) + N) % N; for (let x = 0; x < N; x++, o++) { const c = cos[p]; sx[o] += ax * c; sy[o] += ay * c; p += kx; if (p >= N) p -= N; } }
    }
    let e = 0; for (let i = 0; i < N * N; i++) e += sx[i] * sx[i] + sy[i] * sy[i]; const s = 1 / Math.sqrt(e / (N * N));
    let cur = new Float32Array(N * N * 4); for (let i = 0; i < N * N; i++) { const a = sx[i] * s, b = sy[i] * s; cur.set([a, b, a * a, b * b], i * 4); }
    const mips = []; let n = N;
    for (;;) {
      const half = new Uint16Array(n * n * 4); for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(cur[i]);
      mips.push({ data: half, width: n, height: n }); if (n === 1) break;
      const m = n >> 1, nx = new Float32Array(m * m * 4);
      for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) for (let c = 0; c < 4; c++) { const a = (y * 2 * n + x * 2) * 4 + c, b = a + n * 4; nx[(y * m + x) * 4 + c] = (cur[a] + cur[a + 4] + cur[b] + cur[b + 4]) / 4; }
      cur = nx; n = m;
    }
    const t = new THREE.DataTexture(mips[0].data, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.mipmaps = mips; t.generateMipmaps = false;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.name = 'sea-waves'; t.needsUpdate = true;
    return t;
  }

  // ==== Ground shader ========================================================================
  const VS = /* glsl */`
in vec4 aNode; // corner x, corner z, size, level
uniform vec3 uLodCam; uniform vec2 uLod; // quads across a tile, first range in metres
out vec3 vP;
void main(){
  float cell = aNode.z / uLod.x; vec2 g = position.xz, xz = aNode.xy + g * cell;
  // Slide odd points onto the coarser grid before the switch. A point that has finished goes on to the
  // next grid, so its place depends only on its distance and never on which tile drew it: no cracks, no pops.
  for (int i = 0; i < 3; i++){
    float two = exp2(float(i)), k = sat((distance(vec3(xz.x, groundH(xz), xz.y), uLodCam) / (uLod.y * exp2(aNode.w) * two) - .78) / .2);
    if (k <= 0.) break;
    vec2 odd = mod(floor(g / two + .01), 2.) * two; xz -= odd * cell * k; if (k < 1.) break; g -= odd; }
  vP = vec3(xz.x, groundH(xz), xz.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;

  const FS = /* glsl */`
uniform highp sampler2DArray uDet;
uniform vec4 uStrip, uApron, uGround, uLook; // runway x0 x1 z half-width | apron x0 x1 z0 z1 | relief, tree fade start, end, wet line | dryness, fields, macro, bump
uniform vec2 uTaxi; uniform float uParallax;
in vec3 vP;
const float GRASS = 0., ROCK = 1., GRAVEL = 2., SAND = 3., NOISE = 4.;
const mat2 TURN = mat2(.8, .6, -.6, .8);
vec4 det(float L, vec2 uv, vec2 gx, vec2 gy){ vec4 t = textureGrad(uDet, vec3(uv, L), gx, gy); t.xy = t.xy * 2. - 1.004; return t; }
vec4 noi(vec2 uv, vec2 gx, vec2 gy){ return textureGrad(uDet, vec3(uv, NOISE), gx, gy); }
// One layer at two scales and two angles, so the eye never finds the tile.
vec4 duo(float L, vec2 q, float s, vec2 gx, vec2 gy, float k){
  vec4 a = det(L, q * s, gx * s, gy * s); float r = s * .271;
  vec4 b = det(L, TURN * q * r + .31, TURN * gx * r, TURN * gy * r); b.xy = b.xy * TURN;
  return mix(a, b, k); }
// Exact share of a pixel-wide window covered by paint: marks stay steady at any distance.
float iv(float x, float a, float b, float w){ return sat((min(x + .5*w, b) - max(x - .5*w, a)) / w); }
float rep(float x, float P, float d, float w){ float a = (x - .5*w) / P, b = (x + .5*w) / P;
  return sat(((floor(b) - floor(a)) * d + min(fract(b) * P, d) - min(fract(a) * P, d)) / w); }
float boxD(vec2 p, vec4 b){ vec2 c = vec2(b.x + b.y, b.z + b.w) * .5, h = vec2(b.y - b.x, b.w - b.z) * .5, d = abs(p - c) - h; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a, q = p - a; return length(q - d * sat(dot(q, d) / dot(d, d))); }
float ring(vec2 p, vec2 h, float r){ vec2 d = abs(p) - h + r; return abs(length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r); }
// Runway figures as strokes: 9 m tall, 3 m wide, p.y up the figure. Distance to the paint edge.
float digit(vec2 p, int n){ const float w = .42; float d;
  if (n == 0) d = ring(p, vec2(1.15, 4.08), 1.15);
  else if (n == 9){ d = ring(p - vec2(0., 1.75), vec2(1.15, 2.33), 1.15); float hook = ring(p, vec2(1.15, 4.08), 1.15); d = min(d, max(hook, min(-p.x, p.y + 3.1))); }
  else if (n == 2){ d = max(ring(p - vec2(0., 2.93), vec2(1.15), 1.15), 2.93 - p.y); d = min(d, seg(p, vec2(1.15, 2.93), vec2(.95, 1.9))); d = min(d, seg(p, vec2(.95, 1.9), vec2(-1.1, -4.08))); d = min(d, seg(p, vec2(-1.1, -4.08), vec2(1.2, -4.08))); }
  else { d = seg(p, vec2(-1.2, 4.08), vec2(1.1, 4.08)); d = min(d, seg(p, vec2(1.1, 4.08), vec2(-.35, -4.08))); }
  return d - w; }
// Farmland: big holdings cut in two again and again, the way real fields were divided.
void field(vec2 q, out float id, out vec2 lo, out vec2 hi, out float lane){
  const vec2 S = vec2(470., 360.); vec2 c = floor(q / S); lo = c * S; hi = lo + S; vec2 e = min(q - lo, hi - q); lane = min(e.x, e.y);
  id = hash12(c + 511.);
  for (int i = 0; i < 3; i++){ vec2 s = hi - lo; float f = mix(.34, .66, fract(id * 91.7)); 
    if (i == 2 && fract(id * 47.3) < .35) break;
    if (s.x > s.y * 1.15){ float m = lo.x + s.x * f; if (q.x < m){ hi.x = m; id = fract(id * 73.13 + .37); } else { lo.x = m; id = fract(id * 57.91 + .11); } }
    else { float m = lo.y + s.y * f; if (q.y < m){ hi.y = m; id = fract(id * 61.7 + .59); } else { lo.y = m; id = fract(id * 83.3 + .23); } } } }
vec2 flatUv(vec3 p, int a){ return a == 0 ? p.zy : a == 1 ? p.xz : p.xy; }

void main(){
  vec3 p = vP, gx = dFdx(vP) * .8, gy = dFdy(vP) * .8, toCam = uCam - p; float dist = max(length(toCam), .05); vec3 v = toCam / dist;
  vec2 foot = max(abs(gx.xz) + abs(gy.xz), vec2(.004)); float footY = max(abs(gx.y) + abs(gy.y), .004), px = max(foot.x, foot.y);

  // ---- where are we ----
  vec4 n1 = noi(p.xz / 47., gx.xz / 47., gy.xz / 47.), n2 = noi(TURN * p.xz / 590., TURN * gx.xz / 590., TURN * gy.xz / 590.), n3 = noi(p.zx / 4300. + .4, gx.zx / 4300., gy.zx / 4300.);
  vec2 uv = worldUv(p.xz), ug = vec2(1. / SIZE);
  vec4 nt = textureGrad(uNrmTex, uv, gx.xz * ug, gy.xz * ug);
  vec3 N; N.xz = nt.rg * 2. - 1.004; N.y = sqrt(max(1. - dot(N.xz, N.xz), .01)); N = normalize(N);
  vec4 spl = textureGrad(uSplatTex, uv + (n1.rg - .5) * 26. * ug, gx.xz * ug, gy.xz * ug); // ragged borders
  float slope = 1. - N.y, wob = (n1.r - .5) + (n2.b - .5) * .6;
  float land = smoothstep(-.3, .4, p.y);
  float rockW = sat(max(smoothstep(.25, .75, spl.b + wob * .5), smoothstep(.2, .36, slope + wob * .16)));
  float scree = smoothstep(.1, .45, spl.b + wob * .4) * (1. - rockW) * smoothstep(.05, .14, slope);
  float sandW = smoothstep(.3, .62, spl.g + wob * .45) * (1. - rockW); sandW = max(sandW, (1. - land) * (1. - rockW));
  float forest = smoothstep(.25, .6, spl.r + wob * .35) * (1. - rockW) * (1. - sandW);

  // ---- the airfield: distances first, paint later ----
  float LEN = uStrip.y - uStrip.x, rx = p.x - uStrip.x, rz = p.z - uStrip.z, HW = uStrip.w;
  bool field0 = p.x > uStrip.x - 260. && p.x < uStrip.y + 260. && abs(rz) < 330.;
  float pave = 1e3, strip = 1e3, mown = 0.;
  if (field0){
    strip = boxD(p.xz, vec4(uStrip.x, uStrip.y, uStrip.z - HW, uStrip.z + HW));
    float side = boxD(p.xz, uApron); vec2 tz = vec2(min(uApron.w, uStrip.z) - 1., uStrip.z);
    side = min(side, min(boxD(p.xz, vec4(uTaxi.x - 5.5, uTaxi.x + 5.5, tz)), boxD(p.xz, vec4(uTaxi.y - 5.5, uTaxi.y + 5.5, tz))));
    pave = min(strip, smin(side, strip, 16.));
    mown = 1. - smoothstep(-6., 6., min(boxD(p.xz, vec4(uStrip.x - 90., uStrip.y + 90., uStrip.z - 62., uStrip.z + 62.)), boxD(p.xz, uApron) - 24.) + wob * 9.);
    float keep = 1. - smoothstep(0., 40., pave - 45.); forest *= 1. - keep; rockW *= 1. - keep; sandW *= 1. - keep * land; scree *= 1. - keep;
  }

  // ---- fields on the southern plain ----
  float plain = smoothstep(900., 1300., p.z + (n3.g - .5) * 900.) * smoothstep(.075, .03, slope + (n2.r - .5) * .03) * smoothstep(3.5, 6., p.y) * smoothstep(95., 70., p.y + (n2.g - .5) * 40.);
  forest *= mix(1., smoothstep(.42, .72, spl.r + (n1.a - .5) * .2), plain);  // World's hedges and copses are narrow: keep only their cores
  float farm = uLook.y * plain * (1. - forest) * (1. - rockW) * (1. - sandW) * (1. - scree) * smoothstep(80., 105., pave) * (1. - mown);
  float fid = 0., hedge = 0., lane = 0., hedgeDark = 1.; vec2 fdir = vec2(1., 0.); vec2 fq = vec2(0.);
  if (farm > .01){
    const mat2 FR = mat2(.966, .259, -.259, .966); fq = FR * p.xz + (n2.rg - .5) * 34.; vec2 lo, hi; float ln; field(fq, fid, lo, hi, ln);
    vec2 e = min(fq - lo, hi - fq); float ed = min(e.x, e.y), w = max(px, .3);
    lane = iv(ln, -1., 1.7, w); float gap = smoothstep(.36, .46, n1.g + fract(fid * 17.) * .16);
    hedge = iv(ed, -1., ln < ed + .1 ? 4.2 : 2.1, w) * gap * (1. - lane) * farm; lane *= farm;
    hedgeDark = 1. - .5 * gap * smoothstep(13., 3., fq.x - lo.x) * farm;  // the hedge throws a long shadow away from the low sun
    fdir = (hi.x - lo.x > hi.y - lo.y ? vec2(1., 0.) : vec2(0., 1.)); fdir = fdir * FR;
  }

  // ---- parallax: walk the view ray down into the relief of the main layer ----
  vec3 aw = abs(N); int ax = aw.y > .72 ? 1 : (aw.x > aw.z ? 0 : 2);
  float soft = max(sandW, max(scree, forest)), L0, S0, D0;
  if (rockW > .5){ L0 = ROCK; S0 = 1. / 14.; D0 = .55; } else { ax = 1;
    if (sandW > .5){ L0 = SAND; S0 = 1. / 3.; D0 = .02; } else if (soft > .5){ L0 = GRAVEL; S0 = scree > forest ? 1. / 5.2 : 1. / 3.4; D0 = .08; } else { L0 = GRASS; S0 = 1. / 3.2; D0 = .06; } }
  if (pave < 1.){ L0 = GRAVEL; S0 = 1. / .9; D0 = 0.; } else if (pave < 3.){ L0 = GRAVEL; S0 = 1. / 2.4; D0 = .04; }
  vec3 axis = ax == 0 ? vec3(sign(N.x), 0., 0.) : ax == 1 ? vec3(0., 1., 0.) : vec3(0., 0., sign(N.z));
  float grit = 1., reach = uGround.x * uParallax * D0 * (1. - smoothstep(28., 60., dist)) * land;
  if (reach > .002){
    vec3 fall = -v * reach / max(dot(v, axis) + dot(v, N) * .35, .3); fall -= axis * dot(fall, axis);
    vec2 ga = flatUv(gx, ax) * S0, gb = flatUv(gy, ax) * S0; float h0 = 1., r0 = 1., k = 0.; const float ST = 1. / float(POM_STEPS); float hh = 1.;
    for (int i = 0; i <= POM_STEPS; i++){ k = float(i) * ST; hh = textureGrad(uDet, vec3(flatUv(p + fall * k, ax) * S0, L0), ga, gb).a; if (hh >= 1. - k) break; h0 = hh; r0 = 1. - k; }
    float r1 = 1. - k, den = (hh - r1) + (r0 - h0); float f = den > 1e-4 ? sat((r0 - h0) / den) : 0.; k = max(k - ST + ST * f, 0.); p += fall * min(k, 1.);
#ifdef POM_SHADE
    // the same relief shades itself: a few steps toward the low sun
    float ls = max(dot(uSunDir, axis), .16); vec3 rise = uSunDir * reach / ls; rise -= axis * dot(rise, axis); float base = 1. - k, dark = 0.;
    if (dot(uSunDir, N) > .02) for (int i = 1; i <= 5; i++){ float s = float(i) * .11; dark = max(dark, (textureGrad(uDet, vec3(flatUv(p + rise * s, ax) * S0, L0), ga, gb).a - base - s) * (1.2 - s)); }
    grit = 1. - .62 * sat(dark * 5.) * (1. - smoothstep(14., 40., dist));
#endif
  }

  // ---- layers ----
  float far1 = smoothstep(25., 260., dist), k2 = mix(.25 + .5 * smoothstep(.35, .65, n1.b), .85, far1);
  vec3 alb = vec3(0.), bump = vec3(0.), trans = vec3(0.); float rough = .95, ao = 1.;
  vec4 G = duo(GRASS, p.xz, 1. / 3.2, gx.xz, gy.xz, k2);
  { // grass, from lush to straw; fields take over the colour on the plain
    float dry = sat(uLook.x + (1. - spl.a) * .9 + (n1.g - .5) * .55 + (n2.r - .5) * 1.1 + (n3.r - .5) * .7 - .32);
    vec3 c = mix(vec3(.040, .062, .016), vec3(.078, .082, .026), smoothstep(0., .5, dry)); c = mix(c, vec3(.165, .128, .055), smoothstep(.42, 1., dry));
    c = mix(c, vec3(.075, .056, .034), .55 * smoothstep(.66, .82, n1.b));                                 // bare earth showing through
    c *= mix(1., .62 + .76 * n1.a, .8) * mix(1., .7 + .6 * n2.b, uLook.z);
    if (mown > .01){ float mw = rep(rz + (n1.r - .5) * .8, 11., 5.5, foot.y); c = mix(c, vec3(.062, .084, .027) * (.86 + .28 * mw) * (.8 + .4 * n1.g) + vec3(.03, .018, .004) * smoothstep(.4, .75, n2.g), mown); }
    float rows = 0.;
    if (farm > .01){
      float t = fract(fid * 13.7); vec3 crop = t < .24 ? vec3(.205, .152, .068) : t < .44 ? vec3(.052, .080, .021) : t < .60 ? vec3(.088, .057, .035) : t < .78 ? vec3(.098, .108, .034) : t < .9 ? vec3(.120, .104, .046) : vec3(.030, .056, .014);
      bool plough = t >= .44 && t < .60; float across = dot(p.xz, vec2(-fdir.y, fdir.x)), wa = max(dot(foot, abs(vec2(-fdir.y, fdir.x))), .01);
      rows = rep(across, plough ? 1.1 : .62, plough ? .5 : .24, wa) - (plough ? .4545 : .387);
      float tram = rep(across + 4., 21., .55, wa) + rep(across + 6.1, 21., .55, wa);                       // wheel lines left by the tractor
      float swath = rep(across + (n1.r - .5) * 1.2, 7.4, 3.7, wa) - .5;
      crop *= (1. + rows * (plough ? .75 : .35)) * (1. + swath * .16) * (.72 + .56 * n1.a) * (.7 + .6 * n2.b) * (.85 + .3 * fract(fid * 29.3));
      crop = mix(crop, vec3(.105, .078, .047), sat(tram) * (plough ? .25 : .6));
      c = mix(c, crop, farm); bump.xz += vec2(-fdir.y, fdir.x) * cos(across * (plough ? 5.712 : 10.13)) * (plough ? .35 : .12) * farm * smoothstep(.5, .1, wa);
      c = mix(c, vec3(.022, .036, .012) * (.5 + G.b), hedge);
      c = mix(c, vec3(.150, .112, .070) * (.7 + .6 * n1.a), lane * .9); c *= hedgeDark;
    }
    float blade = mix(.45 + 1.1 * G.b, 1., .25 + .3 * mown); c *= blade; alb = c; trans = c * vec3(1.25, 1.35, .7) * (1. - lane);
    bump.xz += G.xy * mix(.85, .45, mown); ao = mix(.62 + .55 * G.a, 1., far1);
  }
  float topH = G.a;
  if (max(forest, scree) > .02 || pave < 4.5){ // loose stuff: litter under the trees, broken stone under the cliffs
    float s = scree > forest ? 1. / 5.2 : 1. / 3.4; vec4 D = duo(GRAVEL, p.xz, s, gx.xz, gy.xz, k2);
    vec3 litter = mix(vec3(.050, .034, .019), vec3(.028, .036, .014), smoothstep(.42, .62, n1.g)) * (.45 + 1.2 * D.b); litter = mix(litter, vec3(.030, .046, .015) * (.45 + 1.1 * G.b), plain * .9); vec3 stone = mix(vec3(.17, .128, .082), vec3(.125, .108, .086), n1.r) * (.5 + 1.05 * D.b);
    float wS = sat(scree * 1.6 + (D.a - topH) * .7 * step(.02, scree)), wF = sat(forest * 1.5 + (D.a - topH) * .4 * step(.02, forest)) * (1. - wS), w = max(wS, wF);
    alb = mix(alb, mix(litter, stone, sat(wS / max(wS + wF, .001))), w); trans *= 1. - w; bump.xz = mix(bump.xz, D.xy * .9, w); ao = mix(ao, .5 + .65 * D.a, w); topH = mix(topH, D.a, w);
  }
  float wet = 0.;
  if (sandW > .02){
    vec4 S = duo(SAND, p.xz, 1. / 3., gx.xz, gy.xz, k2 * .8);
    float line = uGround.w + (n1.g - .5) * .34 + (n1.a - .5) * .16, tide = p.y - line; wet = smoothstep(.35, -.15, tide) * land;
    vec3 c = mix(vec3(.335, .262, .172), vec3(.27, .20, .125), n2.g) * (.68 + .64 * S.b) * (.86 + .28 * n1.r);
    c = mix(c, vec3(.05, .036, .02), .75 * smoothstep(.5, .62, n1.b + .12 * sin(p.x * .7 + p.z * .9) * smoothstep(1.4, .4, px)) * smoothstep(.22, .0, abs(tide - .75 - (n1.r - .5) * .5)));  // weed left by the last tide
    c = mix(c, c * vec3(.40, .38, .37), wet);
    float w = sat(sandW * 1.5 - .12 + (S.a - topH) * .5);
    alb = mix(alb, c, w); trans *= 1. - w; bump.xz = mix(bump.xz, S.xy * mix(.8, .22, wet), w); rough = mix(rough, mix(.93, .42, wet), w); ao = mix(ao, .8 + .3 * S.a, w);
  }
  if (rockW > .01){ // cliffs: beds of ochre, cream and rust that follow the height, projected from the side
    float ty = p.y + dot(p.xz, vec2(.036, -.023)) + (n2.g - .5) * 26. + (n1.a - .5) * 2.6;
    vec2 g1 = vec2(0., gx.y / 118.), g2 = vec2(0., gy.y / 118.); vec4 b1 = noi(vec2(.137 + p.x * .00009, ty / 118.), g1, g2), b2 = noi(vec2(.71 + p.z * .00013, ty / 21.), g1 * 5.62, g2 * 5.62);
    vec3 c = mix(vec3(.205, .128, .062), vec3(.292, .222, .138), smoothstep(.48, .66, b1.r)); c = mix(c, vec3(.150, .076, .040), smoothstep(.55, .70, b1.g) * .85);
    c = mix(c, vec3(.118, .098, .078), smoothstep(.52, .72, b2.r) * .6); c *= .62 + .76 * smoothstep(.25, .75, b2.g);
    c = mix(c, vec3(.128, .118, .102), smoothstep(230., 520., p.y + (n2.r - .5) * 220.) * .7);              // the high core is a greyer rock
    vec3 w = pow(aw, vec3(5.)); w /= max(w.x + w.y + w.z, 1e-4); w = max(w - .06, 0.); w /= max(w.x + w.y + w.z, 1e-4);
    vec4 R = vec4(0.); vec3 b = vec3(0.); vec4 t;
    if (w.x > .001){ t = duo(ROCK, p.zy, 1. / 14., gx.zy, gy.zy, k2 * .7); R += t * w.x; b += vec3(0., t.y, t.x) * w.x; }
    if (w.z > .001){ t = duo(ROCK, p.xy, 1. / 14., gx.xy, gy.xy, k2 * .7); R += t * w.z; b += vec3(t.x, t.y, 0.) * w.z; }
    if (w.y > .001){ t = duo(ROCK, p.xz, 1. / 17., gx.xz, gy.xz, k2 * .7); R += t * w.y; b += vec3(t.x, 0., t.y) * w.y; }
    vec2 hz = N.xz / max(length(N.xz), 1e-3); float along = dot(p.xz, vec2(-hz.y, hz.x)); vec2 sg = vec2(dot(gx.xz, vec2(-hz.y, hz.x)), dot(gy.xz, vec2(-hz.y, hz.x))) / 60.;
    float steep = smoothstep(.75, .4, N.y), streak = noi(vec2(p.x + p.z, p.y * .12) / 38., vec2(gx.x + gx.z, gx.y * .12) / 38., vec2(gy.x + gy.z, gy.y * .12) / 38.).b;
    c *= mix(1., .52 + .95 * smoothstep(.2, .7, streak), steep * .75);                                      // water stains running down
    c *= .42 + 1.22 * R.b; c = mix(c, vec3(.075, .070, .040), .5 * smoothstep(.62, .8, n1.g) * (1. - steep)); // lichen
    float led = (noi(vec2(.71, (ty + .35) / 21.), g1 * 5.62, g2 * 5.62).g - noi(vec2(.71, (ty - .35) / 21.), g1 * 5.62, g2 * 5.62).g) * 5.; b.y += clamp(led, -.8, .8) * steep;
    c = mix(c, c * .42, smoothstep(2.2, .3, p.y + (n1.r - .5) * 1.6));                                      // dark, wet foot at the sea
    float green = smoothstep(.55, .80, N.y + (R.a - .5) * .22 + (n1.b - .5) * .5) * smoothstep(1.5, 5., p.y);  // turf holds on to the ledges
    float rw = sat(rockW * 1.45 - green * .95 + (R.a - topH * .6) * .35 * step(.05, rockW));
    alb = mix(alb, c, rw); trans *= 1. - rw; bump = mix(bump, b * 1.05, rw); rough = mix(rough, mix(.88, .5, smoothstep(1.6, .2, p.y) * land), rw); ao = mix(ao, .42 + .78 * R.a, rw);
  }

  // ---- forest seen from the air: crowns take over as the separate trees fade out ----
  if (forest > .02){
    float f = forest * smoothstep(uGround.y, uGround.z, dist); vec4 C = duo(GRAVEL, p.xz + (n1.rg - .5) * 9., 1. / 165., gx.xz, gy.xz, .3);
    vec3 crown = mix(vec3(.017, .029, .011), vec3(.036, .047, .014), smoothstep(.4, .7, n2.a * .6 + C.b * .5)) * (.35 + 1.35 * C.a) * (.75 + .5 * n1.a);
    alb = mix(alb * mix(1., .6, forest * smoothstep(60., 500., dist)), crown, f); bump = mix(bump, vec3(C.x, 0., C.y) * 1.5, f); ao = mix(ao, .45 + .75 * C.a, f); rough = mix(rough, 1., f); trans = mix(trans, crown * .5, f);
  }

  // ---- runway, taxiways, apron ----
  if (pave < 4.5){
    float edge = pave + (n1.a - .5) * .7 * smoothstep(-.6, .3, pave), cov = sat(.5 - pave / max(px, .02)), sh = sat(.5 - (edge - 2.6) / max(px, .5));
    vec4 D = duo(GRAVEL, p.xz, 1. / 2.4, gx.xz, gy.xz, k2);
    vec3 grav = mix(vec3(.155, .132, .102), vec3(.12, .108, .09), n1.g) * (.5 + 1.05 * D.b); grav = mix(grav, alb, .75 * smoothstep(.45, .7, n1.b) * smoothstep(.3, 2.6, edge));
    alb = mix(alb, grav, sh); bump = mix(bump, vec3(D.x, 0., D.y) * .8, sh); ao = mix(ao, .55 + .6 * D.a, sh); trans *= 1. - sh; rough = mix(rough, .92, sh);
    if (cov > 0.){
      vec4 A = det(GRAVEL, p.xz / .62, gx.xz / .62, gy.xz / .62), m = noi(p.xz / 19., gx.xz / 19., gy.xz / 19.); bool onStrip = strip < .3; float wx = foot.x, wz = foot.y;
      vec3 c = mix(vec3(.078, .075, .072), vec3(.105, .100, .093), m.g) * (.68 + .7 * A.b); float r = .84, paint = 0., yellow = 0.;
      if (onStrip){
        // paver lanes four metres wide, joined end to end, each batch a slightly different black
        vec2 q = vec2(rx + 13. * floor(rz / 4.), rz); vec2 slab = vec2(floor(q.x / 71.), floor(q.y / 4.)); c *= .88 + .24 * hash12(slab + 300.);
        vec2 pc = floor(vec2(rx / 9., rz / 2.6)); vec2 pf = vec2(rx - pc.x * 9., rz - pc.y * 2.6); float hp = hash12(pc + 900.);
        float patchy = step(.93, hp) * iv(pf.x, .4, 5. + 40. * (hp - .93), wx) * iv(pf.y, .2, 2.3, wz); c = mix(c, vec3(.044, .043, .043) * (.75 + .5 * A.b) * (.8 + 6. * (hp - .93)), patchy * .85);
        float seam = rep(rz + (m.r - .5) * .09 + .03, 4., .06, wz) + .7 * rep(q.x + (m.b - .5) * .1, 71., .07, wx);
        float crack = smoothstep(.007, .002, abs(m.b - .5)) * smoothstep(.66, .78, n1.g) * smoothstep(.12, .03, px); c = mix(c, c * .42, sat(seam * .55 + crack * .5)); // a kept strip: soft seams, a rare hairline
        float e = min(rx, LEN - rx), az = abs(rz);
        // threshold bars, figures, centreline, aiming points, touchdown marks, edge lines
        paint = iv(e, 6., 36., wx) * rep(az - .9, 3.6, 1.8, wz) * iv(az, 0., 13.6, wz);
        paint = max(paint, iv(e, .0, 1.2, wx) * iv(az, 0., 14.6, wz));
        paint = max(paint, rep(rx - 75., 50., 30., wx) * iv(az, -1., .23, wz) * iv(e, 74., LEN, wx));
        paint = max(paint, iv(e, 250., 292., wx) * iv(az, 4.6, 9.6, wz)); paint = max(paint, iv(e, 150., 172.5, wx) * (iv(az, 5., 6.8, wz) + iv(az, 7.6, 9.4, wz)));
        paint = max(paint, iv(az, 14.6, 15.35, wz));
        if (e > 44. && e < 62. && az < 6.){ bool west = rx < LEN * .5; vec2 f = west ? vec2(rz, rx - 52.6) : vec2(-rz, LEN - rx - 52.6); float s = f.x < 0. ? -2.35 : 2.35; vec2 fp = f - vec2(s, 0.);
          float d = digit(fp, west ? (f.x < 0. ? 0 : 9) : (f.x < 0. ? 2 : 7)); vec2 g = vec2(digit(fp + vec2(.05, 0.), west ? (f.x < 0. ? 0 : 9) : (f.x < 0. ? 2 : 7)) - d, digit(fp + vec2(0., .05), west ? (f.x < 0. ? 0 : 9) : (f.x < 0. ? 2 : 7)) - d) / .05;
          paint = max(paint, sat(.5 - d / max(abs(g.x) * wz + abs(g.y) * wx, .01))); }
        float wear = smoothstep(.16, .5, m.a * .55 + A.a * .45 + .1 * m.g); paint *= .30 + .62 * wear;
        float rub = exp(-sq((rx - 235.) / 105.)) + .5 * exp(-sq((LEN - rx - 235.) / 105.)); vec4 st = noi(vec2(rx / 210., rz / 5.), vec2(gx.x / 210., gx.z / 5.), vec2(gy.x / 210., gy.z / 5.));
        rub *= (exp(-sq((az - 1.5) / 1.3)) + .35 * exp(-sq(rz / 5.5))) * smoothstep(.28, .66, st.b) * 1.15; float lanes = .16 * exp(-sq((az - 1.5) / .9)) * smoothstep(.3, .6, st.g);
        c = mix(c, vec3(.56, .55, .52), paint); rub = sat(rub + lanes); c = mix(c, vec3(.017), rub * .82); r = mix(r, .62, max(paint * .5, rub * .6));
      } else {
        bool slabs = boxD(p.xz, uApron) < 0.; float az = min(abs(p.x - uTaxi.x), abs(p.x - uTaxi.y));
        if (slabs){ vec2 q = p.xz - uApron.xz; c = vec3(.185, .175, .158) * (.86 + .28 * hash12(floor(q / 6.) + 40.)) * (.74 + .5 * m.g) * (.82 + .36 * A.b); c = mix(c, vec3(.05), sat(rep(q.x + .03, 6., .06, wx) + rep(q.y + .03, 6., .06, wz)) * .8);
          c = mix(c, vec3(.045, .040, .035), .55 * smoothstep(.62, .8, n1.r) * smoothstep(.45, .6, m.b)); }                                                                 // oil under parked aircraft
        float zq = uStrip.z - HW - 14.; yellow = iv(az, -1., .13, wx) * iv(p.z, uApron.w - 14., uStrip.z - HW + 3., wz); yellow = max(yellow, iv(p.z, uApron.w - 14.13, uApron.w - 13.87, wz) * iv(p.x, min(uTaxi.x, uTaxi.y), max(uTaxi.x, uTaxi.y), wx));
        if (az < 5.) yellow = max(yellow, max(iv(p.z, zq, zq + .25, wz) + iv(p.z, zq + .5, zq + .75, wz), (iv(p.z, zq - .5, zq - .25, wz) + iv(p.z, zq - 1., zq - .75, wz)) * rep(p.x, 1.8, .9, wx)));   // hold short
        c = mix(c, vec3(.42, .27, .035), yellow * (.35 + .5 * smoothstep(.2, .5, m.a)));
      }
      alb = mix(alb, c, cov); bump = mix(bump, vec3(A.x, 0., A.y) * .33 * (1. - .6 * paint), cov); ao = mix(ao, .86 + .14 * A.a, cov); rough = mix(rough, r, cov); wet *= 1. - cov;
    }
  }

  // ---- under the sea: pale sand, weed beds, light nets ----
  float net = 0.;
  if (p.y < .3){
    float under = smoothstep(.1, -.6, p.y), weed = smoothstep(.52, .64, n2.b * .55 + n1.r * .5) * smoothstep(-1.8, -4.5, p.y) * (1. - rockW * .6);
    alb = mix(alb, alb * vec3(1.15, 1.12, 1.05), under * (1. - weed)); alb = mix(alb, vec3(.026, .034, .017) * (.5 + G.b), weed); rough = mix(rough, 1., under);
    vec4 c1 = noi((p.xz + uTime * vec2(.5, .3)) / 31., gx.xz / 31., gy.xz / 31.), c2 = noi((TURN * p.xz - uTime * vec2(.4, .45)) / 23., gx.xz / 23., gy.xz / 23.);
    float a = 1. - abs(c1.b - .5) * 7., b = 1. - abs(c2.g - .5) * 7.; net = under * exp(min(p.y, 0.) * .22) * smoothstep(1.2, .2, px) * (sat(a) * sat(a) + sat(b) * sat(b) - .55);
  }

  // ---- normal and light ----
  bump *= uLook.w * (1. - .35 * smoothstep(800., 5000., dist));
  vec3 n = normalize(N + bump - N * min(dot(N, bump), 0.) * .5); if (dot(n, v) < .03) n = normalize(n + v * (.03 - dot(n, v)));
  ao = min(ao, 1.) * mix(.45, 1., smoothstep(.1, .75, nt.b)); alb = clamp(alb, vec3(.004), vec3(.7));
  vec3 col = litPBR(vP, n, v, alb, clamp(rough, .12, 1.), 0., ao, trans * (1. - land * wet)) * grit;
  col *= max(1. + net * .8, .4);
  oColor = vec4(max(col, 0.), 1.);
}`;

  // ==== Sea shader: goes into Render's composite after COMMON ================================
  const WATER_GLSL = /* glsl */`
uniform sampler2D uWtTex;   // RG wave slope, BA slope squared (see makeWaves)
uniform vec4 uWtSea;        // xy the way the wind blows, z total slope variance, w wind 0..1
uniform vec4 uWtLook;       // foam amount, water clarity, glitter strength, swell height
const mat2 WT_A = mat2(.940, .342, -.342, .940), WT_B = mat2(.883, -.469, .469, .883), WT_C = mat2(.985, .174, -.174, .985);
// Resolved slope m (wind frame), leftover variance s2 the pixel cannot show, crest height -1..1.
void wt_layer(mat2 R, vec2 q, float L, float speed, float amp, vec2 ga, vec2 gb, inout vec2 m, inout vec2 s2){
  vec2 uv = R * q / L; uv.x -= speed * uTime / L; vec4 t = textureGrad(uWtTex, uv, R * ga / L, R * gb / L);
  float show = smoothstep(22., 90., L / max(length(gb), 1e-4)); t.xy *= show; // few pixels to a tile: its repeat would show as a weave, so hand it to the roughness
  m += (t.xy * R) * amp; s2 += max(t.zw - t.xy * t.xy, 0.) * amp * amp; }
void wt_wave(vec2 q, vec2 d, float len, float h, vec2 ga, vec2 gb, inout vec2 m, inout vec2 s2, inout float c){
  float k = 2. * PI / len, a = k * dot(q, d) - sqrt(9.81 * k) * uTime, f = exp(-.5 * k * k * (sq(dot(ga, d)) + sq(dot(gb, d)))) * smoothstep(5., 22., len / max(length(gb), 1e-4)), s = h * k;
  m += d * s * cos(a) * f; s2 += d * d * .5 * s * s * (1. - f * f); c += sin(a) * f; }
void wt_sea(vec2 xz, float dist, out vec2 m, out vec2 s2, out float crest, out float gust){
  vec2 w = uWtSea.xy, q = vec2(dot(xz, w), dot(xz, vec2(-w.y, w.x)));
  dist = clamp(dist, .1, 5e4); vec2 r = xz - uCam.xz; float rl = length(r); r = rl > .01 ? r / rl : vec2(1., 0.); vec2 rw = vec2(dot(r, w), dot(r, vec2(-w.y, w.x)));
  float ft = dist * 1.05 / max(uRes.y, 240.), fr = min(ft / max(abs(uCam.y) / dist, .002), dist * .6); // pixel footprint across and along the view
  vec2 ga = rw * fr, gb = vec2(-rw.y, rw.x) * ft;
  float far = smoothstep(9000., 22000., dist);
  gust = mix(vnoise(q / vec2(760., 430.) - vec2(uTime * .008, 0.)) * .6 + vnoise(q / vec2(210., 120.) + 40. - vec2(uTime * .02, 0.)) * .4, .5, far);
  // the long inlet is sheltered: calmer water between its walls
  vec2 a = vec2(2700., 60.), b = vec2(900., -930.), ab = b - a, ap = xz - a; float cd = length(ap - ab * sat(dot(ap, ab) / dot(ab, ab)));
  float calm = 1. - .5 * smoothstep(420., 180., cd), A = sqrt(max(uWtSea.z, 1e-5)) * mix(.62, 1.28, smoothstep(.25, .75, gust)) * calm;
  m = vec2(0.); s2 = vec2(uWtSea.z * .13 * calm + .0006); crest = 0.;
  wt_layer(WT_A, q, 7.3, .95, A * .46, ga, gb, m, s2);   wt_layer(WT_B, q, 12.1, 1.25, A * .42, ga, gb, m, s2);
  wt_layer(WT_C, q, 41., 2.6, A * .36, ga, gb, m, s2);   wt_layer(WT_B, q + 17., 73., 3.6, A * .33, ga, gb, m, s2);
  wt_layer(WT_A, q + 90., 310., 7.1, A * .24, ga, gb, m, s2); wt_layer(WT_C, q.yx * vec2(1., -1.) * .0 + q + 310., 547., 9.4, A * .22, ga, gb, m, s2);
  float H = uWtLook.w * calm; vec2 even = q; q += (vec2(vnoise(even / 190.), vnoise(even / 150. + 53.)) - .5) * 85. * (1. - far); // bend the crests, or the four swells cross in a regular lattice
  wt_wave(q, vec2(.978, .208), 96., .42 * H, ga, gb, m, s2, crest); wt_wave(q, vec2(.921, -.390), 61., .26 * H, ga, gb, m, s2, crest); wt_wave(q, vec2(.996, -.087), 37., .15 * H, ga, gb, m, s2, crest); wt_wave(q, vec2(.829, .559), 23., .08 * H, ga, gb, m, s2, crest);
  crest *= .4; }
vec3 wt_toWorld(vec2 m){ vec2 w = uWtSea.xy, s = w * m.x + vec2(-w.y, w.x) * m.y; return normalize(vec3(-s.x, 1., -s.y)); }
vec3 waterNormal(vec2 xz, float dist){ vec2 m, s2; float c, g; wt_sea(xz, dist, m, s2, c, g); return wt_toWorld(m); }
float wt_mask(float c, float s2){ float a = c / sqrt(max(2. * s2 * (1. - c * c), 1e-6)); return a < 1.6 ? (1. - 1.259 * a + .396 * a * a) / max(3.535 * a + 2.181 * a * a, 1e-3) : 0.; } // hidden and shadowed facets
float wt_lace(vec2 q){ float a = vnoise(q), b = vnoise(q * 2.3 + 7.1 + a); return sat(1.25 - 2.6 * abs(a - .5) - 2.2 * abs(b - .5)); } // foam pulled into threads
// Light leaving the sea toward the camera. waterDepth: metres along the straight view ray from the
// surface to whatever is behind it (any large number for open sea). behind: that thing's colour.
vec3 shadeWater(vec3 ro, vec3 rd, float t, vec3 behind, float waterDepth, vec3 ssr, float ssrMask, out vec3 n){
  t = clamp(t, .01, 5e4); vec3 p = ro + rd * t; p.y = 0.; vec3 v = -rd; v.y = max(v.y, .0008); v = normalize(v);
  vec2 m, s2; float crest, gust; wt_sea(p.xz, t, m, s2, crest, gust);
  vec2 uv = worldUv(p.xz); float inMap = step(abs(uv.x - .5), .5) * step(abs(uv.y - .5), .5);
  float bed = mix(60., max(-textureLod(uGeoTex, clamp(uv, 0., 1.), 0.).g, 0.), inMap), through = clamp(waterDepth, 0., 1e4) * v.y; // depth under this point; depth where the ray lands
  float shoal = smoothstep(0., 2.5, bed); m *= mix(.35, 1., shoal);
  n = wt_toWorld(m); float nv = dot(n, v); if (nv < .015){ n = normalize(n + v * (.02 - nv)); nv = dot(n, v); } nv = clamp(nv, .001, 1.);
  float var = .5 * (s2.x + s2.y), sg = sqrt(var), vis = terrainSun(p) * cloudShadow(p); vec3 l = uSunDir;
  // a rough sea seen edge-on shows facets tilted to the viewer: less mirror, and a higher part of the sky
  float F = .02 + .98 * pow(1. - nv, 5. * exp(-2.69 * sg)) / (1. + 22.7 * pow(sg, 1.5));
  vec3 r = reflect(-v, n); r.y = abs(r.y) + sg * 1.15 * sq(1. - nv) + .002; r = normalize(r);
  vec3 refl = mix(envRad(r, clamp(sqrt(sg * 1.2), .04, .6)), ssr, sat(ssrMask));
  // sun glitter: the share of facets that tip the sun into the eye, from the slope spread
  vec3 h = normalize(l + v); vec2 z = -h.xz / max(h.y, .02), w = uWtSea.xy; z = vec2(dot(z, w), dot(z, vec2(-w.y, w.x))) - m;
  vec2 a2 = 2. * max(s2, vec2(.0009)); float e = 1. + z.x * z.x / a2.x + z.y * z.y / a2.y, P = 1. / (PI * sqrt(a2.x * a2.y) * e * e);
  float cv = max(v.y, .001), G = 1. / (1. + wt_mask(cv, var) + wt_mask(l.y, var)), Fs = .02 + .98 * pow(1. - sat(dot(v, h)), 5.);
  vec3 sun = uSunColor * vis, glint = sun * Fs * min(P * G / (4. * cv * sq(sq(max(h.y, .05)))), 90.) * uWtLook.z;
  // below the surface: what is behind fades to teal with the length of water the light crossed
  float bend = sqrt(1. - (1. - v.y * v.y) * .5625), path = through / bend + through * 1.15; vec3 E = sun * l.y * .93 / PI + skyIrr(vec3(0., 1., 0.)) * .95;
  vec3 T = exp(-vec3(.36, .062, .050) * path / max(uWtLook.y, .05)), deep = vec3(.0022, .0165, .0215), shallow = vec3(.012, .085, .080);
  vec3 body = E * mix(shallow, deep, 1. - exp(-path * .055)) * (1. - exp(-path * vec3(.16, .13, .12))), under = behind * T + body;
  // low sun shining through the backs of the waves
  float glow = pow(sat(dot(rd, l) * .5 + .5), 5.) * sat(.35 + crest * .8 + dot(m, m) * 6.) * shoal; under += sun * vec3(.006, .052, .040) * glow * (1. - nv * .6) * 1.6;
  vec3 col = mix(under, refl, F) + glint;
  // foam: bands that lap up the beach, and a few caps where the wind is strong
  vec3 lather = E * vec3(.62, .64, .64); float px = t * 1.05 / max(uRes.y, 240.) / sqrt(max(v.y, .02)), foam = 0.;
  if (bed < 3.2 && inMap > .5 && px < 9.){
    float nz = vnoise(p.xz * .045), n2 = vnoise(p.xz * .31 + uTime * .05), ph = bed * 3.1 + uTime * .55 + nz * 5. + n2 * .9, f = fract(ph / (2. * PI)), band = smoothstep(.0, .10, f) * exp(-f * 7.);
    float lace = mix(wt_lace(p.xz * 1.35 + vec2(uTime * .06, nz * 3.)), .42, smoothstep(.25, 1.4, px)), edge = smoothstep(.22, .02, bed + .14 * sin(uTime * .8 + nz * 14.) + (n2 - .5) * .2);
    foam = band * smoothstep(2.1, .35, bed + (nz - .5) * 1.1) * (.3 + .9 * n2) * 1.2; foam = max(sat(foam * (.12 + 1.4 * lace)), edge * (.25 + .6 * lace)) * (1. - smoothstep(4., 9., px)); }
  float capsW = sat(uWtSea.w * 1.7 - .45) * shoal * smoothstep(.35, .7, gust);
  if (capsW > .001){
    vec2 q = vec2(dot(p.xz, w), dot(p.xz, vec2(-w.y, w.x))); float near = 1. - smoothstep(1.2, 5., px);
    float c = 0.; if (near > 0.){ vec2 c0 = (q - vec2(uTime * 3.4, 0.)) / vec2(7.5, 17.); c = smoothstep(.79, .93, vnoise(c0) + crest * .10 + (vnoise(c0 * 4.1 + 9.) - .5) * .22) * (.35 + .65 * mix(wt_lace(q * .9), .5, smoothstep(.25, 1.2, px))); }
    foam = max(foam, capsW * mix(.012, c, near)); }
  col = mix(col, lather, sat(foam * uWtLook.x));
  col = mix(behind, col, smoothstep(0., .05, max(through, bed * .5)));   // the last film of water has no hard edge
  return min(max(col, 0.), vec3(400.)); }
`;

  const waterUniforms = { uWtTex: { value: null }, uWtSea: { value: new THREE.Vector4(0.8, 0.6, 0.04, 0.5) }, uWtLook: { value: new THREE.Vector4(1, 1, 1, 1) } };
  const own = {
    uDet: { value: null }, uLodCam: { value: new THREE.Vector3() }, uLod: { value: new THREE.Vector2(32, 512) },
    uStrip: { value: new THREE.Vector4(IC.RUNWAY.x0, IC.RUNWAY.x1, IC.RUNWAY.z, IC.RUNWAY.width / 2) }, uApron: { value: new THREE.Vector4(-1500, -1300, 2590, 2650) }, uTaxi: { value: new THREE.Vector2(-1480, -1320) },
    uGround: { value: new THREE.Vector4(1, 900, 2600, 0.6) }, uLook: { value: new THREE.Vector4(0, 1, 1, 1) }, uParallax: { value: 1 },
  };

  // ==== Quadtree =============================================================================
  const LEAF = 160, LEVELS = 7, MAX = 1400;       // 160 m tiles, doubling six times to the whole map
  const lo = [], hi = [];                          // lowest and highest ground of every node, per level
  const nodes = new Float32Array(MAX * 4), frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), box = new THREE.Box3();
  let mesh = null, attr = null, count = 0, origin = 0, range0 = 512, cx = 0, cy = 0, cz = 0, grid = 0;

  function measure() {
    const n = IC.SIZE / LEAF, H = IC.World.height, step = IC.CHEAP ? 20 : 10, m = LEAF / step;
    let a = new Float32Array(n * n), b = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      let mn = 1e9, mx = -1e9; const x0 = origin + i * LEAF, z0 = origin + j * LEAF;
      for (let y = 0; y <= m; y++) for (let x = 0; x <= m; x++) { const h = H(x0 + x * step, z0 + y * step); if (h < mn) mn = h; if (h > mx) mx = h; }
      a[j * n + i] = mn - 5; b[j * n + i] = mx + 5; // a little slack for peaks between the samples
    }
    lo.length = hi.length = 0; lo.push(a); hi.push(b);
    for (let s = n >> 1; s >= 1; s >>= 1) { const c = new Float32Array(s * s), d = new Float32Array(s * s), w = s * 2;
      for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const k = j * 2 * w + i * 2; c[j * s + i] = Math.min(a[k], a[k + 1], a[k + w], a[k + w + 1]); d[j * s + i] = Math.max(b[k], b[k + 1], b[k + w], b[k + w + 1]); }
      lo.push(c); hi.push(d); a = c; b = d; }
  }
  /** Walks one node: skip it, split it, or add it to the draw list. Nearest children first. */
  function visit(level, i, j, inside) {
    const w = 1 << (LEVELS - 1 - level), k = j * w + i, y1 = hi[level][k]; if (y1 < -40) return; // deep sea floor is never seen
    const s = LEAF * (1 << level), x0 = origin + i * s, z0 = origin + j * s, y0 = lo[level][k];
    if (!inside) { box.min.set(x0, y0, z0); box.max.set(x0 + s, y1, z0 + s); if (!frustum.intersectsBox(box)) return; }
    if (level > 0) {
      const dx = cx < x0 ? x0 - cx : cx > x0 + s ? cx - x0 - s : 0, dy = cy < y0 ? y0 - cy : cy > y1 ? cy - y1 : 0, dz = cz < z0 ? z0 - cz : cz > z0 + s ? cz - z0 - s : 0, r = range0 * (1 << (level - 1));
      if (dx * dx + dy * dy + dz * dz < r * r) { const f = (cx > x0 + s / 2 ? 1 : 0) | (cz > z0 + s / 2 ? 2 : 0); for (let c = 0; c < 4; c++) { const q = f ^ c; visit(level - 1, i * 2 + (q & 1), j * 2 + (q >> 1), false); } return; }
    }
    if (count >= MAX) return;
    const o = count++ * 4; nodes[o] = x0; nodes[o + 1] = z0; nodes[o + 2] = s; nodes[o + 3] = level;
  }
  function makeGrid(n) {
    const g = new THREE.InstancedBufferGeometry(), w = n + 1, pos = new Float32Array(w * w * 3), idx = new Uint16Array(n * n * 6);
    for (let z = 0, o = 0; z < w; z++) for (let x = 0; x < w; x++) { pos[o++] = x; pos[o++] = 0; pos[o++] = z; }
    for (let z = 0, o = 0; z < n; z++) for (let x = 0; x < n; x++) { const a = z * w + x; idx[o++] = a; idx[o++] = a + w; idx[o++] = a + 1; idx[o++] = a + 1; idx[o++] = a + w; idx[o++] = a + w + 1; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    attr = new THREE.InstancedBufferAttribute(nodes, 4); attr.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aNode', attr); g.instanceCount = 0; return g;
  }
  function applySettings(s) {
    const t = IC.CHEAP ? 0 : s.terrain, n = t >= 1 ? 32 : 16; own.uParallax.value = s.parallax ? 1 : 0;
    range0 = Math.max(470, tune.terrainRange * [0.85, 0.85, 1, 1.9][clamp(t, 0, 3)]);
    own.uLod.value.set(n, range0); if (n !== grid && mesh) { grid = n; const old = mesh.geometry; mesh.geometry = makeGrid(n); old.dispose(); }
  }
  /** Puts the apron in front of the hangars that World placed beside the runway. */
  function placeApron() {
    const R = IC.RUNWAY; let x0 = 1e9, x1 = -1e9, front = -1e9;
    for (const b of (IC.World.buildings || [])) if (b.kind === 'hangar' && b.z < R.z - R.width / 2 && b.z > R.z - 260) { const r = Math.max(b.w || 20, b.d || 20) / 2; x0 = Math.min(x0, b.x - r); x1 = Math.max(x1, b.x + r); front = Math.max(front, b.z + r); }
    if (x1 < x0) return;
    x0 = clamp(x0 - 14, R.x0 + 40, R.x1 - 120); x1 = clamp(x1 + 14, x0 + 80, R.x1 - 40); const z1 = Math.min(Math.max(front + 34, R.z - 62), R.z - 34);
    own.uApron.value.set(x0, x1, Math.min(front - 34, z1 - 40), z1); own.uTaxi.value.set(x0 + 16, x1 - 16);
  }
  /** Copies the tuning values into the uniforms, so the tweak panel works while flying. */
  function pushTuning() {
    own.uGround.value.set(tune.terrainRelief, tune.terrainTreeFade, tune.terrainTreeFade * 2.6, tune.terrainWetLine);
    own.uLook.value.set(tune.terrainDry, tune.terrainFields, tune.terrainMacro, tune.terrainBump);
    const a = tune.seaWindDir * Math.PI / 180, w = tune.seaWind; // the variance rule is Cox and Munk's fit to photographs of glitter
    waterUniforms.uWtSea.value.set(Math.sin(a), -Math.cos(a), 0.003 + 0.00512 * w, sat(w / 16)); waterUniforms.uWtLook.value.set(tune.seaFoam, tune.seaClarity, tune.seaGlitter, tune.seaSwell);
  }

  IC.Terrain = {
    material: null, textures: [], WATER_GLSL, waterUniforms, mesh: null,
    /** Tiles and triangles in the last frame. */
    get stats() { return { tiles: count, triangles: count * grid * grid * 2 }; },
    /** Builds the textures, the material and the tile mesh, and adds the mesh to the scene. World must be built. */
    init(scene) {
      const T = IC.Terrain, N = IC.CHEAP ? 128 : 1024;
      own.uDet.value = makeDetail(N); waterUniforms.uWtTex.value = makeWaves(IC.CHEAP ? 64 : 256); T.textures = [own.uDet.value, waterUniforms.uWtTex.value];
      origin = -IC.SIZE / 2 + IC.SIZE / Math.max(U.uHeightN.value, 2) / 2; // grid points sit on height samples: the drawn ground is the ground the wheels feel
      measure(); placeApron(); pushTuning();
      const defines = { POM_STEPS: IC.CHEAP ? 4 : 14 }; if (!IC.CHEAP) defines.POM_SHADE = 1;
      T.material = IC.mat({ name: 'terrain', vs: VS, fs: FS, uniforms: own, defines });
      grid = 32; mesh = T.mesh = new THREE.Mesh(makeGrid(grid), T.material); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.name = 'terrain'; scene.add(mesh);
      applySettings(IC.settings); IC.onSettings(applySettings);
    },
    /** Picks the tiles to draw for this camera. Call once per drawn frame, after the camera has moved. */
    update(camera) {
      if (!mesh) return;
      camera.updateMatrixWorld(); pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
      const e = camera.matrixWorld.elements; cx = e[12]; cy = e[13]; cz = e[14]; own.uLodCam.value.set(cx, cy, cz);
      for (let i = 0; i < 6; i++) frustum.planes[i].constant += 4;     // slack for the anti-aliasing jitter
      count = 0; visit(LEVELS - 1, 0, 0, false); mesh.geometry.instanceCount = count; attr.needsUpdate = true; pushTuning();
    },
  };
})();
