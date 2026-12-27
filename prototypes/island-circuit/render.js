// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does a real flight model stay fun when you race it through gates?
// Date: 2026-12-27
// The whole picture: shadow maps, the opaque scene, ambient occlusion, clouds and fog, sea and sky,
// temporal anti-aliasing and upscaling, bloom, exposure, tone mapping. Everything is linear HDR
// light until the tone pass. Loaded after sky.js and terrain.js, whose shader code it composites.
'use strict';
(function () {
  const U = IC.U, u = v => ({ value: v });
  const SKY_FAR = 60000;   // metres the volume pass marches where nothing solid is in the way (fits a half float)
  const SEA_FAR = 150000;  // the sea plane is cut here so wave coordinates stay exact near the horizon
  const LEVELS = 6;        // bloom pyramid
  const SHADOW_SIZES = [[256, 256], [1024, 1536], [2048, 2048], [2048, 4096]]; // [aircraft, scenery] by settings.shadows
  const SHADOW_DEPTH = [14, 3200];  // metres in front of and behind each cascade's centre
  const SHADOW_BIAS = [0.015, 0.35]; // metres
  const AO_TAPS = [[0, 0], [1, 4], [2, 5], [3, 6]];   // slices, steps each way
  const CLOUD_STEPS = [16, 28, 44, 72], FOG_STEPS = [5, 8, 14, 24], SSR_STEPS = [0, 16, 30, 48];

  // ---- Shader code ----------------------------------------------------------------------------
  const VS = /* glsl */`
in vec3 position; out vec2 vUv;
void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
  // Only what the plain picture passes need, so they compile fast.
  const LITE = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
float sat(float x){ return clamp(x, 0., 1.); }
uint uhash(uvec2 q){ q *= uvec2(1597334677u, 3812015801u); uint n = (q.x ^ q.y) * 1597334677u; return n ^ (n >> 15); }
float hash12(vec2 p){ return float(uhash(uvec2(ivec2(floor(p))))) * (1. / 4294967295.); }
uniform vec3 uCam; uniform vec2 uNearFar;
float viewZ(float d){ return uNearFar.x * uNearFar.y / (uNearFar.y - d * (uNearFar.y - uNearFar.x)); }
`;
  const SAFE = /* glsl */`
vec3 safe(vec3 c){ // one bad value would spread through the history and the bloom: stop it here
  if (any(isnan(c)) || any(isinf(c))) c = vec3(0.); return clamp(c, 0., 2e4); }
float luma(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
`;
  // Rays have length 1 along the view axis, so camera-relative position = ray * view depth.
  const RAY = /* glsl */`
uniform vec3 uRayO, uRayX, uRayY;
vec3 rayAt(vec2 uv){ return uRayO + uv.x * uRayX + uv.y * uRayY; }
float seaZ(vec3 ray){ return ray.y < -1e-6 ? min(max(uCam.y, .05) / -ray.y, ${SEA_FAR.toFixed(1)}) : 1e9; } // view depth of the sea plane
`;
  // Where a pixel was in the last frame. All matrices are camera-relative so nothing shakes far from the origin.
  const PREV = /* glsl */`
uniform vec3 uRayNO, uRayNX, uRayNY, uCamDelta; uniform mat4 uPrevVP, uPlaneRel;
vec3 rayN(vec2 uv){ return uRayNO + uv.x * uRayNX + uv.y * uRayNY; }
vec3 prevUv(vec2 uv, float d, float mask){ // z = 1 when the answer can be used
  vec3 ray = rayN(uv); float z = d >= 1. ? 1e9 : viewZ(d); vec4 q;
  float sea = ray.y < -1e-6 ? max(uCam.y, .05) / -ray.y : 1e9;
  bool plane = mask > .3 && mask < .75 && z < sea; z = min(z, sea);
  if (plane) q = uPrevVP * vec4((uPlaneRel * vec4(ray * z, 1.)).xyz, 1.);
  else if (z > 2e5) q = uPrevVP * vec4(ray, 0.);
  else q = uPrevVP * vec4(ray * z + uCamDelta, 1.);
  if (q.w < 1e-4) return vec3(uv, 0.);
  return vec3(q.xy / q.w * .5 + .5, 1.); }
`;

  // Ground-truth ambient occlusion (Jimenez 2016): the visible arc between two horizons per slice.
  const AO_FS = /* glsl */`
layout(location = 0) out vec2 oColor; in vec2 vUv;
uniform vec4 uProj; uniform float uFrame, uPxScale; uniform int uSlices, uSteps;
float zAt(ivec2 p){ return viewZ(texelFetch(uDepthTex, clamp(p, ivec2(0), ivec2(uRes) - 1), 0).r); }
vec3 posAt(ivec2 p, float z){ vec2 n = (vec2(p) + .5) / uRes * 2. - 1.; return vec3((n + uProj.zw) * uProj.xy * z, -z); }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy) * 2; float z = zAt(p);
  if (z > 2500.) { oColor = vec2(1., min(z, 6e4)); return; }
  vec3 c = posAt(p, z);
  // the flatter neighbour on each axis belongs to the same surface
  float zl = zAt(p - ivec2(1,0)), zr = zAt(p + ivec2(1,0)), zd = zAt(p - ivec2(0,1)), zu = zAt(p + ivec2(0,1));
  vec3 dx = abs(zr - z) < abs(zl - z) ? posAt(p + ivec2(1,0), zr) - c : c - posAt(p - ivec2(1,0), zl);
  vec3 dy = abs(zu - z) < abs(zd - z) ? posAt(p + ivec2(0,1), zu) - c : c - posAt(p - ivec2(0,1), zd);
  vec3 n = cross(dx, dy); n = dot(n, n) > 0. ? normalize(n) : vec3(0.,0.,1.);
  vec3 v = normalize(-c);
  if (dot(n, v) < 0.) n = -n;
  c += n * z * .0015; // lift off the surface: depth steps must not shade a flat wall
  float radius = clamp(z * .13, .3, 6.), px = min(radius * uPxScale / z, uRes.y * .16);
  if (px < 2.) { oColor = vec2(1., z); return; }
  float n1 = ign(gl_FragCoord.xy + 5.588238 * uFrame), n2 = fract(n1 * 7.13 + hash12(gl_FragCoord.xy + 17. * uFrame));
  float vis = 0.;
  for (int s = 0; s < 3; s++) {
    if (s >= uSlices) break;
    float phi = (float(s) + n1) * PI / float(uSlices); vec2 w = vec2(cos(phi), sin(phi));
    vec3 dir = vec3(w, 0.), ort = dir - v * dot(dir, v), ax = cross(ort, v);
    float al = length(ax); if (al < 1e-5) { vis += 1.; continue; } ax /= al;
    vec3 pn = n - ax * dot(n, ax); float pl = length(pn); if (pl < 1e-4) { vis += 1.; continue; }
    float cn = clamp(dot(pn, v) / pl, -1., 1.), an = (dot(ort, pn) < 0. ? -1. : 1.) * acos(cn);
    vec2 h = vec2(cos(an + PI * .5), cos(an - PI * .5)); // lowest horizons the hemisphere allows
    vec2 low = h;
    for (int j = 0; j < 6; j++) {
      if (j >= uSteps) break;
      float k = (float(j) + n2) / float(uSteps); vec2 o = w * (px * k * k + 1.6);
      ivec2 pa = p + ivec2(round(o)), pb = p - ivec2(round(o));
      vec3 da = posAt(pa, zAt(pa)) - c, db = posAt(pb, zAt(pb)) - c;
      float la = max(length(da), 1e-5), lb = max(length(db), 1e-5);
      h.x = max(h.x, mix(low.x, dot(da, v) / la, sat(1.6 * (1. - la / radius))));
      h.y = max(h.y, mix(low.y, dot(db, v) / lb, sat(1.6 * (1. - lb / radius))));
    }
    float h1 = acos(clamp(h.x, -1., 1.)), h0 = -acos(clamp(h.y, -1., 1.));
    float sn = sin(an);
    vis += pl * ((cn + 2. * h0 * sn - cos(2. * h0 - an)) + (cn + 2. * h1 * sn - cos(2. * h1 - an))) * .25;
  }
  vis = sat(vis / float(uSlices));
  oColor = vec2(mix(vis, 1., smoothstep(1200., 2500., z)), z);
}`;
  const AO_BLUR_FS = /* glsl */`
layout(location = 0) out vec2 oColor; uniform sampler2D tIn; uniform ivec2 uDir;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(tIn, 0) - 1; vec2 c = texelFetch(tIn, p, 0).rg; float s = c.r, w = 1.;
  for (int i = -3; i <= 3; i++) { if (i == 0) continue;
    vec2 t = texelFetch(tIn, clamp(p + uDir * i, ivec2(0), m), 0).rg;
    float k = exp(-float(i * i) * .16) * exp(-abs(t.g - c.g) / (.012 * c.g + .01)); s += t.r * k; w += k; }
  oColor = vec2(s / w, c.g); }`;

  const VOL_FS = /* glsl */`
layout(location = 0) out vec4 oColor; layout(location = 1) out vec4 oDist;
uniform int uDiv, uCloudSteps, uFogSteps; uniform float uFrame;
void main(){
  ivec2 p = min(ivec2(gl_FragCoord.xy) * uDiv + uDiv / 2, ivec2(uRes) - 1);
  float d = texelFetch(uDepthTex, p, 0).r; vec3 ray = rayAt((vec2(p) + .5) / uRes); float len = length(ray);
  float dist = min(d >= 1. ? ${SKY_FAR.toFixed(1)} : viewZ(d) * len, min(seaZ(ray) * len, ${SKY_FAR.toFixed(1)}));
  vec4 v = marchVolume(uCam, ray / len, dist, ign(gl_FragCoord.xy + 5.588238 * uFrame), uCloudSteps, uFogSteps);
  oColor = vec4(safe(v.rgb), isnan(v.a) ? 1. : clamp(v.a, 0., 1.)); oDist = vec4(dist, 0., 0., 1.);
}`;
  // Few steps a frame, averaged over frames: the noise of one frame never reaches the screen.
  const VOL_TEMPORAL_FS = /* glsl */`
layout(location = 0) out vec4 oColor; in vec2 vUv; uniform sampler2D tIn, tHist, tDist; uniform float uReset;
uniform vec3 uCamDelta; uniform mat4 uPrevVP;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(tIn, 0) - 1; vec4 c = texelFetch(tIn, p, 0), a = c, b = c, s = c;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { if (x == 0 && y == 0) continue;
    vec4 t = texelFetch(tIn, clamp(p + ivec2(x, y), ivec2(0), m), 0); a = min(a, t); b = max(b, t); s += t; }
  vec3 ray = rayAt(vUv); float dist = min(texelFetch(tDist, p, 0).r, 5000.);
  vec4 q = uPrevVP * vec4(normalize(ray) * dist + uCamDelta, 1.); vec2 h = q.w > 1e-4 ? q.xy / q.w * .5 + .5 : vec2(-1.);
  if (uReset > .5 || any(lessThan(h, vec2(0.))) || any(greaterThan(h, vec2(1.)))) { oColor = s / 9.; return; }
  oColor = mix(clamp(textureLod(tHist, h, 0.), a, b), c, .12); }`;
  // Blended over the picture as colour * transmittance + light.
  const VOL_APPLY_FS = /* glsl */`
layout(location = 0) out vec4 oColor; in vec2 vUv; uniform sampler2D tIn, tDist; uniform int uDiv;
void main(){
  float d = texelFetch(uDepthTex, ivec2(gl_FragCoord.xy), 0).r; vec3 ray = rayAt(vUv); float len = length(ray);
  float dist = min(d >= 1. ? ${SKY_FAR.toFixed(1)} : viewZ(d) * len, min(seaZ(ray) * len, ${SKY_FAR.toFixed(1)}));
  vec2 h = (floor(gl_FragCoord.xy) - float(uDiv / 2)) / float(uDiv); ivec2 b = ivec2(floor(h)), m = textureSize(tIn, 0) - 1; vec2 f = h - vec2(b);
  vec4 s = vec4(0.); float w = 0.;
  for (int i = 0; i < 4; i++) { ivec2 o = ivec2(i & 1, i >> 1), q = clamp(b + o, ivec2(0), m);
    float di = texelFetch(tDist, q, 0).r;
    float k = ((o.x == 1 ? f.x : 1. - f.x) * (o.y == 1 ? f.y : 1. - f.y) + .01) / (.02 + abs(di - dist) / dist);
    s += texelFetch(tIn, q, 0) * k; w += k; }
  oColor = s / w; }`;

  const COMPOSITE_FS = /* glsl */`
layout(location = 0) out vec4 oColor; in vec2 vUv;
uniform sampler2D tScene, tAO; uniform mat4 uVPr; uniform mat3 uViewR; uniform vec4 uProj;
uniform float uFrame, uAoOn, uAoPow, uRefract; uniform int uSsr;
float zUv(vec2 uv){ return viewZ(texelFetch(uDepthTex, clamp(ivec2(uv * uRes), ivec2(0), ivec2(uRes) - 1), 0).r); }
float aoAt(float z){ // depth-aware upsample of the half-size buffer
  if (uAoOn < .5) return 1.;
  vec2 h = floor(gl_FragCoord.xy) * .5; ivec2 b = ivec2(h), m = textureSize(tAO, 0) - 1; vec2 f = h - vec2(b); float s = 0., w = 0.;
  for (int i = 0; i < 4; i++) { ivec2 o = ivec2(i & 1, i >> 1); vec2 t = texelFetch(tAO, min(b + o, m), 0).rg;
    float k = ((o.x == 1 ? f.x : 1. - f.x) * (o.y == 1 ? f.y : 1. - f.y) + .02) * (exp(-abs(t.g - z) / (.02 * z + .01)) + 1e-4);
    s += t.r * k; w += k; }
  return pow(sat(s / w), uAoPow); }
vec4 ssr(vec3 o, vec3 r, float jit){ // marched evenly across the screen, not along the ray
  float L = 5000.; float toCam = (uVPr * vec4(r, 0.)).w; vec4 c0 = uVPr * vec4(o, 1.);
  if (toCam < 0.) L = min(L, (c0.w - uNearFar.x * 2.) / -toCam);
  if (c0.w < uNearFar.x || L < .1) return vec4(0.);
  vec4 c1 = uVPr * vec4(o + r * L, 1.); float k0 = 1. / c0.w, k1 = 1. / max(c1.w, 1e-3);
  vec2 a = c0.xy * k0 * .5 + .5, b = c1.xy * k1 * .5 + .5, d = b - a;
  vec2 lim = vec2(d.x > 0. ? (1. - a.x) / d.x : d.x < 0. ? -a.x / d.x : 1e6, d.y > 0. ? (1. - a.y) / d.y : d.y < 0. ? -a.y / d.y : 1e6);
  float end = clamp(min(lim.x, lim.y), 0., 1.), n = float(uSsr), prev = 0.;
  for (int i = 0; i < 48; i++) {
    if (i >= uSsr) break;
    float q = (float(i) + jit) / n, t = end * q * mix(q, 1., .5); // short steps first: contact at the waterline
    float w = 1. / mix(k0, k1, t), z = zUv(a + d * t);
    if (w > z && 1. / mix(k0, k1, prev) - z < .015 * z + 1.5) {
      float lo = prev, hi = t;
      for (int j = 0; j < 5; j++) { float m = (lo + hi) * .5; if (1. / mix(k0, k1, m) > zUv(a + d * m)) hi = m; else lo = m; }
      vec2 h = a + d * hi; float zh = zUv(h);
      if (abs(1. / mix(k0, k1, hi) - zh) > .03 * zh + 1.) { prev = t; continue; }
      vec2 e = smoothstep(vec2(0.), vec2(.08, .1), h) * smoothstep(vec2(0.), vec2(.08, .1), 1. - h);
      return vec4(safe(texelFetch(tScene, clamp(ivec2(h * uRes), ivec2(0), ivec2(uRes) - 1), 0).rgb), e.x * e.y);
    }
    prev = t;
  }
  return vec4(0.); }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); float d = texelFetch(uDepthTex, p, 0).r, z = d >= 1. ? 1e6 : viewZ(d);
  vec3 ray = rayAt(vUv); float len = length(ray); vec3 rd = ray / len, col; float a = 1., tw = seaZ(ray);
  if (tw < z) {
    float t = tw * len; vec3 pos = uCam + rd * t, n = waterNormal(pos.xz, t);
    float thick = (z - tw) * len;
    vec2 off = clamp((uViewR * vec3(n.x, 0., n.z)).xy * min(thick, 4.) * uRefract / tw / uProj.xy * .5, vec2(-.04), vec2(.04));
    vec2 uv2 = clamp(vUv + off, vec2(0.), vec2(1.)); ivec2 p2 = clamp(ivec2(uv2 * uRes), ivec2(0), ivec2(uRes) - 1);
    float d2 = texelFetch(uDepthTex, p2, 0).r, z2 = d2 >= 1. ? 1e6 : viewZ(d2);
    if (z2 < seaZ(rayAt(uv2)) || z2 < tw) { p2 = p; z2 = z; d2 = d; } // it landed on something in front of the water
    vec3 behind = d2 >= 1. ? vec3(0.) : safe(texelFetch(tScene, p2, 0).rgb);
    float depth = clamp((z2 - tw) * len, 0., 1000.);
    vec4 s = vec4(0.);
    if (uSsr > 0) { vec3 r = reflect(rd, n); r.y = max(r.y, .015); s = ssr(ray * tw, normalize(r), ign(gl_FragCoord.xy + 5.588238 * uFrame)); }
    vec3 wn; col = shadeWater(uCam, rd, t, behind, depth, s.rgb, s.a, wn);
  } else if (d >= 1.) col = skyColor(rd);
  else {
    vec4 s = texelFetch(tScene, p, 0); a = s.a; col = safe(s.rgb); float ao = aoAt(z);
    // occlusion blocks sky light, not the sun: bright sunlit pixels keep most of their light
    float lit = smoothstep(.02, .09, luma(col) / max(luma(uSunColor), 1e-3));
    ao = mix(ao, 1., .55 * lit); vec3 al = sat3(col / (luma(col) + .6)) * .6;
    col *= max(vec3(ao), ((ao * (2.0404 * al - .3324) - (4.7951 * al - .6417)) * ao + (2.7552 * al + .6903)) * ao); // light bounced inside creases
  }
  oColor = vec4(safe(col), a);
}`;

  const CHEAP_FS = /* glsl */`
layout(location = 0) out vec4 oColor; in vec2 vUv; uniform sampler2D tScene;
void main(){
  float d = texelFetch(uDepthTex, ivec2(gl_FragCoord.xy), 0).r, z = d >= 1. ? 1e6 : viewZ(d); vec4 s = texelFetch(tScene, ivec2(gl_FragCoord.xy), 0);
  vec3 ray = rayAt(vUv); float len = length(ray); vec3 rd = ray / len, col = safe(s.rgb); float tw = seaZ(ray), t = min(z, tw) * len;
  if (tw < z) {
    vec3 p = uCam + rd * t; float k = 1. / (1. + t * .004);
    vec3 n = normalize(vec3((vnoise(p.xz * .3 + uTime * .5) - .5) * .25 * k, 1., (vnoise(p.xz * .3 + 40. - uTime * .4) - .5) * .25 * k));
    vec3 r = reflect(rd, n); r.y = abs(r.y) + .01; float f = .02 + .98 * pow(1. - sat(dot(-rd, n)), 5.), w = d >= 1. ? 1. : 1. - exp(-(z - tw) * len * .18);
    col = mix(mix(col * .6, vec3(.004, .045, .05), w), envRad(normalize(r), .1), f * .8);
    col += uSunColor * pow(sat(dot(normalize(r), uSunDir)), 300.) * .8 * k;
  } else if (d >= 1.) col = skyColor(rd);
  if (t < 5e5) col = mix(col, envRad(normalize(vec3(rd.x, .04, rd.z)), .5), 1. - exp(-t * .00007));
  oColor = vec4(safe(col), 1.);
}`;

  // Temporal anti-aliasing that also upscales: jittered low-resolution frames add up in a history of
  // the output size. Work happens in a compressed range so a glint cannot flicker.
  const TAA_FS = /* glsl */`
layout(location = 0) out vec4 oColor; in vec2 vUv;
uniform sampler2D tCur, tScene, tHist, tExp, uDepthTex; uniform vec2 uJit, uRes, uOut; uniform float uReset, uBlend;
vec3 ycc(vec3 c){ return vec3(dot(c, vec3(.25,.5,.25)), dot(c, vec3(.5,0.,-.5)), dot(c, vec3(-.25,.5,-.25))); }
vec3 rgb(vec3 c){ float t = c.x - c.z; return vec3(t + c.y, c.x + c.z, t - c.y); }
vec3 squash(vec3 c){ c = ycc(c); return c / (1. + c.x); }
vec3 unsquash(vec3 c){ c.x = clamp(c.x, 0., .9998); return rgb(c / (1. - c.x)); }
vec4 history(vec2 uv){ // Catmull-Rom in five bilinear taps
  vec2 p = uv * uOut, c = floor(p - .5) + .5, f = p - c, f2 = f * f, f3 = f2 * f;
  vec2 w0 = f2 - .5 * (f3 + f), w1 = 1.5 * f3 - 2.5 * f2 + 1., w3 = .5 * (f3 - f2), w2 = 1. - w0 - w1 - w3, w12 = w1 + w2;
  vec2 t0 = (c - 1.) / uOut, t3 = (c + 2.) / uOut, t12 = (c + w2 / w12) / uOut;
  vec4 m = textureLod(tHist, t12, 0.); float n = m.a;
  vec4 s = vec4(m.rgb, 1.) * w12.x * w12.y;
  s += vec4(textureLod(tHist, vec2(t0.x, t12.y), 0.).rgb, 1.) * w0.x * w12.y + vec4(textureLod(tHist, vec2(t3.x, t12.y), 0.).rgb, 1.) * w3.x * w12.y;
  s += vec4(textureLod(tHist, vec2(t12.x, t0.y), 0.).rgb, 1.) * w12.x * w0.y + vec4(textureLod(tHist, vec2(t12.x, t3.y), 0.).rgb, 1.) * w12.x * w3.y;
  return vec4(max(s.rgb / s.a, 0.), n); }
void main(){
  float ev = max(texelFetch(tExp, ivec2(0), 0).r, 1e-4);
  vec2 pos = vUv * uRes + uJit; ivec2 ip = ivec2(floor(pos)), m = ivec2(uRes) - 1, best = ip; float near = 2., ws = 0., cl = 1e9;
  vec3 sum = vec3(0.), mu = vec3(0.), m2 = vec3(0.), lo = vec3(1e9), hi = vec3(-1e9);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 q = clamp(ip + ivec2(x, y), ivec2(0), m); vec3 c = squash(safe(texelFetch(tCur, q, 0).rgb) * ev);
    float d = texelFetch(uDepthTex, q, 0).r; if (d < near) { near = d; best = q; }
    vec2 o = vec2(ip + ivec2(x, y)) + .5 - pos; float r2 = dot(o, o), w = exp(-2.3 * r2); cl = min(cl, r2);
    sum += c * w; ws += w; mu += c; m2 += c * c; lo = min(lo, c); hi = max(hi, c); }
  vec3 cur = sum / ws; mu /= 9.; vec3 sd = sqrt(max(m2 / 9. - mu * mu, 0.));
  // the nearest surface around the pixel decides where it came from, so edges stay smooth in motion
  vec2 uvb = (vec2(best) + .5 - uJit) / uRes; vec3 pv = prevUv(uvb, near, texelFetch(tScene, best, 0).a);
  vec2 vel = uvb - pv.xy, h = vUv - vel;
  if (uReset > .5 || pv.z < .5 || any(lessThan(h, vec2(0.))) || any(greaterThan(h, vec2(1.)))) { oColor = vec4(safe(unsquash(cur) / ev), 1.); return; }
  vec4 raw = history(h); vec3 old = squash(safe(raw.rgb) * ev);
  float move = sat(length(vel * uOut) * .1), g = mix(1.35, .95, move);
  vec3 a = max(mu - sd * g, lo), b = min(mu + sd * g, hi), mid = (a + b) * .5, ext = (b - a) * .5 + 1e-4, v = old - mid, un = abs(v / ext);
  float over = max(un.x, max(un.y, un.z)); vec3 fixedOld = over > 1. ? mid + v / over : old;
  float up = uOut.y / uRes.y, conf = exp(-cl * up * up * .8) * .85 + .15, n = clamp(raw.a, 1., 32.) * mix(1., .55, sat((over - 1.) * .5));
  float same = 1. - abs(cur.x - fixedOld.x) / max(max(cur.x, fixedOld.x), .1); // steady brightness trusts the history more
  float k = max(1. / (n + 1.), mix(uBlend * 1.8, uBlend, same * same)) * conf;
  vec3 res = mix(fixedOld, cur, sat(k));
  oColor = vec4(safe(unsquash(res) / ev), min(n + conf, 32.));
}`;

  const LUM_FS = /* glsl */`
layout(location = 0) out vec4 oColor; in vec2 vUv; uniform sampler2D tIn;
void main(){ float s = 0.; for (int i = 0; i < 16; i++) { vec2 o = (vec2(i & 3, i >> 2) + .5) / 4. - .5;
    s += log2(clamp(luma(safe(textureLod(tIn, vUv + o / vec2(64., 32.), 0.).rgb)), 1e-3, 24.)); } oColor = vec4(s / 16., 0., 0., 1.); }`;
  const EXPOSE_FS = /* glsl */`
layout(location = 0) out vec4 oColor; uniform sampler2D tIn, tExp; uniform float uReset, uDt; uniform vec4 uRange; uniform vec2 uRate;
void main(){ float s = 0., w = 0.;
  for (int y = 0; y < 32; y++) for (int x = 0; x < 64; x++) { vec2 q = (vec2(x, y) + .5) / vec2(64., 32.) * 2. - 1.;
    float k = exp(-dot(q, q) * 1.4); s += texelFetch(tIn, ivec2(x, y), 0).r * k; w += k; }
  float want = log2(clamp(uRange.x / exp2(s / w), uRange.y, uRange.z)), old = log2(max(texelFetch(tExp, ivec2(0), 0).r, 1e-4));
  float e = uReset > .5 ? want : mix(old, want, 1. - exp(-uDt * (want < old ? uRate.x : uRate.y))); oColor = vec4(exp2(e), 0., 0., 1.); }`;

  const DOWN_FS = /* glsl */`
layout(location = 0) out vec4 oColor; in vec2 vUv; uniform sampler2D tIn; uniform vec2 uTexel; uniform float uFirst;
vec4 T(float x, float y){ return vec4(safe(textureLod(tIn, vUv + vec2(x, y) * uTexel, 0.).rgb), 1.); }
vec4 box(vec4 a, vec4 b, vec4 c, vec4 d, float k){ vec4 s = (a + b + c + d) * .25; // Karis: a single hot pixel must not own its box
  return s * k * (uFirst > .5 ? 1. / (1. + luma(s.rgb)) : 1.); }
void main(){ vec4 a = T(-2.,2.), b = T(0.,2.), c = T(2.,2.), d = T(-2.,0.), e = T(0.,0.), f = T(2.,0.), g = T(-2.,-2.), h = T(0.,-2.), i = T(2.,-2.);
  vec4 s = box(T(-1.,1.), T(1.,1.), T(-1.,-1.), T(1.,-1.), .5) + box(a, b, d, e, .125) + box(b, c, e, f, .125) + box(d, e, g, h, .125) + box(e, f, h, i, .125);
  oColor = vec4(s.rgb / max(s.a, 1e-5), 1.); }`;
  const UP_FS = /* glsl */`
layout(location = 0) out vec4 oColor; in vec2 vUv; uniform sampler2D tIn; uniform vec2 uTexel; uniform float uMix;
vec3 T(float x, float y){ return textureLod(tIn, vUv + vec2(x, y) * uTexel, 0.).rgb; }
void main(){ oColor = vec4((T(0.,0.) * 4. + (T(1.,0.) + T(-1.,0.) + T(0.,1.) + T(0.,-1.)) * 2. + T(1.,1.) + T(-1.,1.) + T(1.,-1.) + T(-1.,-1.)) / 16., uMix); }`;

  const TONE_FS = /* glsl */`
layout(location = 0) out vec4 oColor; in vec2 vUv;
uniform sampler2D tIn, tBloom, tExp, tScene, uDepthTex; uniform float uFixed, uBloom, uBlur, uVig, uAspect; uniform vec2 uJit, uRes, uOut; uniform vec3 uGrade;
vec3 agx(vec3 v){ // AgX: bright colours fade to white the way film does instead of clipping to neon
  v = mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104) * v;
  v = clamp((log2(max(v, vec3(1e-10))) + 12.47393) / 16.5, 0., 1.); vec3 x2 = v * v, x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * v + 31.96 * x4 - 6.868 * x2 * v + .4298 * x2 + .1191 * v - .00232; }
vec3 agxOut(vec3 v){ return mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116) * v; }
void main(){
  vec3 c = safe(textureLod(tIn, vUv, 0.).rgb);
  if (uBlur > 0.) { // camera motion only; the aircraft you fly beside stays sharp
    ivec2 m = ivec2(uRes) - 1, p = clamp(ivec2(vUv * uRes + uJit), ivec2(0), m); float mask = texelFetch(tScene, p, 0).a;
    if (!(mask > .3 && mask < .75)) {
      vec3 pv = prevUv(vUv, texelFetch(uDepthTex, p, 0).r, 1.); vec2 v = (vUv - pv.xy) * uBlur * pv.z; float l = length(v * vec2(uAspect, 1.));
      v *= min(1., .025 / max(l, 1e-6));
      if (length(v * uOut) > 1.) { float w = 1., j = hash12(gl_FragCoord.xy) - .5;
        for (int i = 0; i < 8; i++) { vec2 q = clamp(vUv + v * ((float(i) + .5 + j) / 8. - .5), vec2(0.), vec2(1.));
          float a = texelFetch(tScene, clamp(ivec2(q * uRes + uJit), ivec2(0), m), 0).a; if (a > .3 && a < .75) continue;
          c += safe(textureLod(tIn, q, 0.).rgb); w += 1.; }
        c /= w; }
    } }
  if (uBloom > 0.) c = mix(c, safe(textureLod(tBloom, vUv, 0.).rgb), uBloom);
  vec2 q = (vUv - .5) * vec2(min(uAspect, 2.) / 1.78, 1.); float f = 1. + dot(q, q) * uVig;
  c *= (uFixed > 0. ? uFixed : texelFetch(tExp, ivec2(0), 0).r) / (f * f);
  c *= vec3(1. + uGrade.x, 1., 1. - uGrade.x);
  c = max(agx(c), 0.);
  c = pow(c, vec3(uGrade.z)); float l = luma(c);
  c = l + (c - l) * uGrade.y;                                       // colour back in after the film curve
  c += vec3(-.006, .002, .010) * (1. - smoothstep(0., .45, l));      // cool shadows under a golden sun
  c = pow(clamp(agxOut(c), 0., 1.), vec3(2.2));
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-6), vec3(1. / 2.4)) - .055, step(.0031308, c)); // sRGB from here on
  oColor = vec4(c, 1.);
}`;

  const FXAA_FS = /* glsl */`
layout(location = 0) out vec4 oColor; in vec2 vUv; uniform sampler2D tIn; uniform vec2 uTexel;
float L(vec2 p){ return dot(textureLod(tIn, p, 0.).rgb, vec3(.299, .587, .114)); }
void main(){ vec2 e = uTexel; vec3 rgb = textureLod(tIn, vUv, 0.).rgb;
  float m = dot(rgb, vec3(.299,.587,.114)), n = L(vUv + vec2(0.,e.y)), s = L(vUv - vec2(0.,e.y)), r = L(vUv + vec2(e.x,0.)), l = L(vUv - vec2(e.x,0.));
  float hi = max(m, max(max(n, s), max(r, l))), lo = min(m, min(min(n, s), min(r, l))), range = hi - lo;
  if (range < max(.0312, hi * .125)) { oColor = vec4(rgb, 1.); return; }
  float nw = L(vUv + vec2(-e.x, e.y)), ne = L(vUv + e), sw = L(vUv - e), se = L(vUv + vec2(e.x, -e.y));
  float sub = sat(abs((2. * (n + s + r + l) + nw + ne + sw + se) / 12. - m) / range); sub = sub * sub * (3. - 2. * sub); sub = sub * sub * .75;
  bool hz = abs(nw + sw - 2. * l) + 2. * abs(n + s - 2. * m) + abs(ne + se - 2. * r) >= abs(nw + ne - 2. * n) + 2. * abs(l + r - 2. * m) + abs(sw + se - 2. * s);
  float p1 = hz ? s : l, p2 = hz ? n : r, g1 = abs(p1 - m), g2 = abs(p2 - m), st = hz ? e.y : e.x; if (g1 >= g2) st = -st;
  float avg = .5 * (m + (g1 >= g2 ? p1 : p2)), gs = .25 * max(g1, g2);
  vec2 q = vUv + (hz ? vec2(0., st * .5) : vec2(st * .5, 0.)), o = hz ? vec2(e.x, 0.) : vec2(0., e.y), a = q - o, b = q + o;
  float da = L(a) - avg, db = L(b) - avg; bool fa = abs(da) >= gs, fb = abs(db) >= gs;
  for (int i = 0; i < 9; i++) { if (fa && fb) break; float k = i < 4 ? 1. : i < 7 ? 2. : 6.;
    if (!fa) { a -= o * k; da = L(a) - avg; fa = abs(da) >= gs; } if (!fb) { b += o * k; db = L(b) - avg; fb = abs(db) >= gs; } }
  float la = hz ? vUv.x - a.x : vUv.y - a.y, lb = hz ? b.x - vUv.x : b.y - vUv.y, near = min(la, lb);
  bool ok = ((la < lb ? da : db) < 0.) != (m < avg); float f = max(ok ? .5 - near / max(la + lb, 1e-6) : 0., sub);
  oColor = vec4(textureLod(tIn, vUv + (hz ? vec2(0., f * st) : vec2(f * st, 0.)), 0.).rgb, 1.); }`;

  // Edge-adaptive upscale after AMD's FSR 1 (EASU): twelve taps stretched along the local edge.
  const EASU_FS = /* glsl */`
layout(location = 0) out vec4 oColor; uniform sampler2D tIn; uniform vec2 uRes, uOut;
void tap(inout vec3 c, inout float a, vec2 o, vec2 dir, vec2 len, float lob, float clp, vec3 s){
  vec2 v = vec2(dot(o, dir), dot(o, vec2(-dir.y, dir.x))) * len; float d = min(dot(v, v), clp), wb = .4 * d - 1., wa = lob * d - 1.;
  float w = (1.5625 * wb * wb - .5625) * wa * wa; c += s * w; a += w; }
void edge(inout vec2 dir, inout float len, float w, float a, float b, float c, float d, float e){
  vec2 g = vec2(d - b, e - a), k = max(vec2(abs(d - c), abs(e - c)), vec2(abs(c - b), abs(c - a)));
  vec2 l = clamp(abs(g) / max(k, 1e-5), 0., 1.); dir += g * w; len += dot(l * l, vec2(w)); }
float Y(vec3 c){ return c.r * .5 + c.g + c.b * .5; }
ivec2 M; vec3 F(ivec2 p){ return texelFetch(tIn, clamp(p, ivec2(0), M), 0).rgb; }
void main(){ M = ivec2(uRes) - 1; vec2 pp = gl_FragCoord.xy * uRes / uOut - .5, fp = floor(pp); pp -= fp; ivec2 o = ivec2(fp);
  vec3 b = F(o + ivec2(0,-1)), c = F(o + ivec2(1,-1)), e = F(o + ivec2(-1,0)), f = F(o), g = F(o + ivec2(1,0)), h = F(o + ivec2(2,0)),
    i = F(o + ivec2(-1,1)), j = F(o + ivec2(0,1)), k = F(o + ivec2(1,1)), l = F(o + ivec2(2,1)), n = F(o + ivec2(0,2)), q = F(o + ivec2(1,2));
  vec2 dir = vec2(0.); float len = 0.;
  edge(dir, len, (1. - pp.x) * (1. - pp.y), Y(b), Y(e), Y(f), Y(g), Y(j)); edge(dir, len, pp.x * (1. - pp.y), Y(c), Y(f), Y(g), Y(h), Y(k));
  edge(dir, len, (1. - pp.x) * pp.y, Y(f), Y(i), Y(j), Y(k), Y(n)); edge(dir, len, pp.x * pp.y, Y(g), Y(j), Y(k), Y(l), Y(q));
  float r = dot(dir, dir); dir = r < 1. / 32768. ? vec2(1., 0.) : dir / sqrt(r); len *= .5; len *= len;
  float st = 1. / max(abs(dir.x), abs(dir.y)), lob = .5 - .29 * len, clp = 1. / lob; vec2 l2 = vec2(1. + (st - 1.) * len, 1. - .5 * len);
  vec3 s = vec3(0.); float a = 0.;
  tap(s,a,vec2(0,-1)-pp,dir,l2,lob,clp,b); tap(s,a,vec2(1,-1)-pp,dir,l2,lob,clp,c); tap(s,a,vec2(-1,1)-pp,dir,l2,lob,clp,i); tap(s,a,vec2(0,1)-pp,dir,l2,lob,clp,j);
  tap(s,a,-pp,dir,l2,lob,clp,f); tap(s,a,vec2(-1,0)-pp,dir,l2,lob,clp,e); tap(s,a,vec2(1,1)-pp,dir,l2,lob,clp,k); tap(s,a,vec2(2,1)-pp,dir,l2,lob,clp,l);
  tap(s,a,vec2(2,0)-pp,dir,l2,lob,clp,h); tap(s,a,vec2(1,0)-pp,dir,l2,lob,clp,g); tap(s,a,vec2(1,2)-pp,dir,l2,lob,clp,q); tap(s,a,vec2(0,2)-pp,dir,l2,lob,clp,n);
  oColor = vec4(clamp(s / max(a, 1e-4), min(min(f, g), min(j, k)), max(max(f, g), max(j, k))), 1.); }`;

  const FINAL_FS = /* glsl */`
layout(location = 0) out vec4 oColor; uniform sampler2D tIn; uniform float uSharp, uGrain, uFrame;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(tIn, 0) - 1;
  vec3 e = texelFetch(tIn, min(p, m), 0).rgb;
  if (uSharp > 0.) { // sharpen as far as the neighbours allow without a halo (after AMD's RCAS)
    vec3 b = texelFetch(tIn, clamp(p + ivec2(0,1), ivec2(0), m), 0).rgb, d = texelFetch(tIn, clamp(p - ivec2(1,0), ivec2(0), m), 0).rgb,
      f = texelFetch(tIn, clamp(p + ivec2(1,0), ivec2(0), m), 0).rgb, h = texelFetch(tIn, clamp(p - ivec2(0,1), ivec2(0), m), 0).rgb;
    vec3 lo = min(min(b, d), min(f, h)), hi = max(max(b, d), max(f, h));
    vec3 l3 = max(-min(lo, e) / max(4. * hi, 1e-3), (1. - max(hi, e)) / min(4. * lo - 4., -1e-3));
    float l = max(-.1875, min(max(l3.r, max(l3.g, l3.b)), 0.)) * uSharp; e = clamp((l * (b + d + f + h) + e) / (4. * l + 1.), 0., 1.); }
  vec2 s = gl_FragCoord.xy + vec2(uFrame * 37., uFrame * 17.); float r = hash12(s), t = hash12(s + 191.), y = dot(e, vec3(.3, .6, .1));
  e += (r - .5) * uGrain * (1. - .7 * y) * smoothstep(0., .08, y);
  e += (r + t - 1.) / 255.; // dither, so the sky has no bands
  oColor = vec4(e, 1.); }`;

  // ---- State ----------------------------------------------------------------------------------
  let renderer, gl, canvas, lost = false, ready = false;
  const scene = new THREE.Scene(), fxScene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(IC.settings.fov, 16 / 9, 0.5, 30000);
  const focus = new THREE.Vector3();
  const stats = { fps: 60, ms: 16.7, gpuMs: 0, scale: 1, w: 0, h: 0 };
  const quadScene = new THREE.Scene(), quadCam = new THREE.Camera();
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new THREE.Mesh(tri); quad.frustumCulled = false; quadScene.add(quad); quadScene.matrixWorldAutoUpdate = false;
  const casters = [[], []];
  const M = {}, T = {};   // pass materials and render targets by name
  let outW = 1, outH = 1, inW = 1, inH = 1, dyn = 1, frameNo = 0, reset = true, histFlip = 0, volFlip = 0, expFlip = 0, inKey = '', outKey = '', shKey = '';
  const R = { // uniforms shared by the passes
    uFrame: u(0), uProj: u(new THREE.Vector4(1, 1, 0, 0)), uPxScale: u(1), uVPr: u(new THREE.Matrix4()), uViewR: u(new THREE.Matrix3()),
    uRayO: u(new THREE.Vector3()), uRayX: u(new THREE.Vector3()), uRayY: u(new THREE.Vector3()),
    uRayNO: u(new THREE.Vector3()), uRayNX: u(new THREE.Vector3()), uRayNY: u(new THREE.Vector3()),
    uCamDelta: u(new THREE.Vector3()), uPrevVP: u(new THREE.Matrix4()), uPlaneRel: u(new THREE.Matrix4()),
    uJit: u(new THREE.Vector2()), uOut: u(new THREE.Vector2(1, 1)), uReset: u(1), uDiv: u(2), uAspect: u(1),
    tScene: u(null), tExp: u(null),
  };
  const view0 = new THREE.Matrix4(), vp = new THREE.Matrix4(), ma = new THREE.Matrix4(), mb = new THREE.Matrix4(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  const prevCam = new THREE.Vector3(), prevVP = new THREE.Matrix4(), IDENT = new THREE.Matrix4(), NO_INFO = { planeMat: null, prevPlaneMat: null, cut: false };

  // ---- Small helpers --------------------------------------------------------------------------
  function message(title, text, button) { // plain page text: it must work when nothing can be drawn
    if (document.getElementById('ic-render-message')) return;
    if (IC.Hud && typeof IC.Hud.message === 'function') { IC.Hud.message(title, text); return; }
    const d = document.createElement('div'); d.id = 'ic-render-message'; d.setAttribute('role', 'alert');
    d.style.cssText = 'position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;text-align:center;background:#101a1d;color:#f3e9d8;font:18px/1.5 system-ui,sans-serif';
    const h = document.createElement('strong'); h.textContent = title; h.style.fontSize = '26px';
    const p = document.createElement('span'); p.textContent = text; p.style.maxWidth = '36em'; d.append(h, p);
    if (button) { const b = document.createElement('button'); b.textContent = button; b.style.cssText = 'font:inherit;padding:10px 22px;border:0;border-radius:4px;background:#e9a23b;color:#1a1408;cursor:pointer'; b.onclick = () => location.reload(); d.append(b); }
    document.body.append(d); if (button) d.lastChild.focus();
  }
  function rt(w, h, o = {}) {
    const f = o.filter || THREE.LinearFilter;
    const t = new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: o.type || THREE.HalfFloatType, format: o.format || THREE.RGBAFormat, minFilter: f, magFilter: f,
      wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, generateMipmaps: false, depthBuffer: !!o.depth, stencilBuffer: false, count: o.count || 1 });
    if (o.depth) { const d = new THREE.DepthTexture(w, h, THREE.FloatType); d.minFilter = d.magFilter = THREE.NearestFilter; t.depthTexture = d; }
    return t;
  }
  function drop(...names) { for (const n of names) { const t = T[n]; if (!t) continue; if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); T[n] = null; } }
  // lite: skip the game's lighting library. Uniform objects are shared by reference, never copied.
  function pass(name, fs, uniforms, o = {}) {
    const head = o.lite ? LITE : IC.GLSL;
    M[name] = new THREE.RawShaderMaterial(Object.assign({ name: 'render-' + name, glslVersion: THREE.GLSL3, vertexShader: 'precision highp float;' + VS, fragmentShader: head + SAFE + (o.pre || '') + fs,
      uniforms: Object.assign({}, IC.U, R, uniforms), depthTest: false, depthWrite: false, blending: THREE.NoBlending }, o.mat || {}));
    return M[name];
  }
  function draw(name, target) { quad.material = M[name]; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); }
  function set(name, values) { const q = M[name].uniforms; for (const k in values) q[k].value = values[k]; }
  function need(obj, key, where) { const v = obj && obj[key]; if (!v) { const e = new Error('render.js needs ' + where + '.' + key + ', and it is missing'); console.error(e.message); throw e; } return v; }

  function halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }

  // ---- Set-up ---------------------------------------------------------------------------------
  /** Builds the renderer and every pass on the given canvas. Call after Sky.init and with Terrain loaded. Throws, with a message on the page, if WebGL2 is missing. */
  function init(el) {
    canvas = el;
    // A canvas that skips the page's compositor saves about a frame of delay but may tear or go black on some drivers, so it is opt-in: ?lowlatency=1
    const attrs = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false, desynchronized: IC.params.get('lowlatency') === '1' };
    gl = canvas.getContext('webgl2', attrs);
    if (!gl) { message('This game needs WebGL 2', 'Your browser or graphics driver does not offer it. Update the browser, or turn on hardware acceleration in its settings, then reload.', 'Reload'); throw new Error('render.js: WebGL2 is missing'); }
    if (!gl.getExtension('EXT_color_buffer_float')) { message('This graphics driver is too old', 'It cannot draw the high dynamic range picture this game uses. Update the driver or try another browser.', 'Reload'); throw new Error('render.js: EXT_color_buffer_float is missing'); }
    gl.getExtension('OES_texture_float_linear');
    renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false; renderer.setPixelRatio(1);
    renderer.info.autoReset = false; renderer.setClearColor(0x000000, 1);
    API.renderer = renderer;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; message('The graphics driver stopped', 'It was reset by the system. Reload the page to fly again; your best time is saved.', 'Reload'); });
    timer.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    IC.onSettings(applySettings);
    resize();
    addEventListener('resize', resize);
  }

  // The passes need shader code from Sky and Terrain, which may finish their own init after ours: build on first use.
  function build() {
    if (ready) return; ready = true;
    const sky = need(IC.Sky, 'SKY_GLSL', 'IC.Sky'), skyU = need(IC.Sky, 'uniforms', 'IC.Sky');
    if (IC.CHEAP) {
      pass('cheap', CHEAP_FS, skyU, { pre: RAY + sky });
    } else {
      pass('composite', COMPOSITE_FS, Object.assign({}, skyU, need(IC.Terrain, 'waterUniforms', 'IC.Terrain'), { tAO: u(null), uAoOn: u(0), uAoPow: u(1), uRefract: u(0.25), uSsr: u(0) }), { pre: RAY + sky + '\n' + need(IC.Terrain, 'WATER_GLSL', 'IC.Terrain') });
      pass('volume', VOL_FS, Object.assign({}, skyU, { uCloudSteps: u(8), uFogSteps: u(8) }), { pre: RAY + need(IC.Sky, 'VOLUME_GLSL', 'IC.Sky') });
      pass('volTemporal', VOL_TEMPORAL_FS, { tIn: u(null), tHist: u(null), tDist: u(null) }, { lite: true, pre: RAY });
      pass('volApply', 'uniform sampler2D uDepthTex;' + VOL_APPLY_FS, { tIn: u(null), tDist: u(null) }, { lite: true, pre: RAY, mat: { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } });
      pass('ao', AO_FS, { uSlices: u(2), uSteps: u(5) });
      pass('aoBlur', AO_BLUR_FS, { tIn: u(null), uDir: u(new THREE.Vector2(1, 0)) }, { lite: true });
      pass('taa', TAA_FS, { tCur: u(null), tHist: u(null), uBlend: u(0.06) }, { lite: true, pre: PREV });
      pass('lum', LUM_FS, { tIn: u(null) }, { lite: true });
      pass('expose', EXPOSE_FS, { tIn: u(null), uDt: u(0), uRange: u(new THREE.Vector4()), uRate: u(new THREE.Vector2()) }, { lite: true });
      pass('down', DOWN_FS, { tIn: u(null), uTexel: u(new THREE.Vector2()), uFirst: u(0) }, { lite: true });
      pass('up', UP_FS, { tIn: u(null), uTexel: u(new THREE.Vector2()), uMix: u(0.5) }, { lite: true, mat: { transparent: true, blending: THREE.NormalBlending } });
      pass('fxaa', FXAA_FS, { tIn: u(null), uTexel: u(new THREE.Vector2()) }, { lite: true });
      pass('easu', EASU_FS, { tIn: u(null) }, { lite: true });
    }
    pass('tone', TONE_FS, { tIn: u(null), tBloom: u(null), uFixed: u(0), uBloom: u(0), uBlur: u(0), uVig: u(0.3), uGrade: u(new THREE.Vector3()) }, { lite: true, pre: PREV });
    pass('final', FINAL_FS, { tIn: u(null), uSharp: u(0), uGrain: u(0) }, { lite: true });
    for (const k of ['a', 'b']) { T['exp' + k] = rt(1, 1, { filter: THREE.NearestFilter }); renderer.setRenderTarget(T['exp' + k]); renderer.clear(true, false, false); }
    R.tExp.value = T.expa.texture;
  }

  function applySettings(s) {
    if (s.fov !== lastFov) { lastFov = s.fov; camera.fov = s.fov; } // the game widens the lens with speed: leave that alone
    const max = renderer.capabilities.getMaxAnisotropy(), a = IC.clamp(s.anisotropy, 1, max), list = [U.uNrmTex.value], t = IC.Terrain && IC.Terrain.textures;
    if (t) list.push(...(Array.isArray(t) ? t : Object.values(t)));
    const ext = gl.getExtension('EXT_texture_filter_anisotropic');
    for (const x of list) {
      const tex = x && x.isTexture ? x : x && x.value && x.value.isTexture ? x.value : null; if (!tex || tex.anisotropy === a) continue;
      tex.anisotropy = a; const p = renderer.properties.get(tex); // already on the card: change the sampler state in place instead of uploading again
      if (p.__webglTexture && ext) { const kind = tex.isDataArrayTexture ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D; renderer.state.bindTexture(kind, p.__webglTexture); gl.texParameterf(kind, ext.TEXTURE_MAX_ANISOTROPY_EXT, a); renderer.state.unbindTexture(); }
    }
    if (!s.dynamicRes) dyn = 1;
    allocate();
  }

  /** Fits the picture to the window: any shape, up to two device pixels per CSS pixel. */
  function resize() {
    if (!renderer) return;
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), r = IC.CHEAP ? 0.5 : Math.min(devicePixelRatio || 1, 2);
    const cap = Math.min(1, renderer.capabilities.maxTextureSize / (Math.max(w, h) * r));
    outW = Math.max(2, Math.round(w * r * cap)); outH = Math.max(2, Math.round(h * r * cap));
    renderer.setSize(outW, outH, false); canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    camera.aspect = outW / outH; camera.updateProjectionMatrix(); applySettings(IC.settings);
  }

  function allocate() {
    const s = IC.settings, taa = s.aa === 'taa' && !IC.CHEAP, scale = IC.CHEAP ? 1 : IC.clamp(s.resScale * dyn, 0.3, 1);
    inW = Math.max(2, Math.round(outW * scale)); inH = Math.max(2, Math.round(outH * scale));
    const div = s.clouds < 2 ? 3 : 2, ldr = { type: THREE.UnsignedInt2101010Type }, near = THREE.NearestFilter;
    let k = [inW, inH, div, taa].join();
    if (k !== inKey) { // old targets go first: both sets at once could run a small card out of memory
      inKey = k; drop('scene', 'hdr', 'aoa', 'aob', 'vol', 'vola', 'volb', 'ldrIn', 'ldrIn2');
      T.scene = rt(inW, inH, { depth: true, filter: near }); T.hdr = rt(inW, inH);
      U.uDepthTex.value = T.scene.depthTexture; U.uRes.value.set(inW, inH); R.tScene.value = T.scene.texture;
      if (!IC.CHEAP) {
        const hw = Math.ceil(inW / 2), hh = Math.ceil(inH / 2), vw = Math.ceil(inW / div), vh = Math.ceil(inH / div);
        T.aoa = rt(hw, hh, { format: THREE.RGFormat, filter: near }); T.aob = rt(hw, hh, { format: THREE.RGFormat, filter: near });
        T.vol = rt(vw, vh, { count: 2, filter: near }); T.vol.textures[1].format = THREE.RedFormat; T.vola = rt(vw, vh); T.volb = rt(vw, vh);
        if (!taa) { T.ldrIn = rt(inW, inH, ldr); T.ldrIn2 = rt(inW, inH, ldr); }
      }
      R.uDiv.value = div; volReset = true;
    }
    k = [outW, outH, taa].join();
    if (k !== outKey) {
      outKey = k; drop('hista', 'histb', 'ldr', 'lum'); for (let i = 0; i < LEVELS; i++) drop('bloom' + i);
      if (taa) { T.hista = rt(outW, outH); T.histb = rt(outW, outH); }
      T.ldr = rt(outW, outH, ldr); R.uOut.value.set(outW, outH); R.uAspect.value = outW / outH; reset = true;
      if (!IC.CHEAP) { T.lum = rt(64, 32, { format: THREE.RedFormat, filter: near }); for (let i = 0, w = outW, h = outH; i < LEVELS; i++) { w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); T['bloom' + i] = rt(w, h); } }
    }
    const level = IC.CHEAP ? 0 : IC.clamp(Math.round(s.shadows), 0, 3), size = SHADOW_SIZES[level]; k = String(level);
    U.uShadowOn.value = level ? 1 : 0;
    if (k !== shKey) {
      shKey = k; drop('sh0', 'sh1');
      for (let i = 0; i < 2; i++) { // kept at a tiny size when shadows are off, so the samplers always have a depth map to read
        T['sh' + i] = rt(size[i], size[i], { depth: true, filter: near, format: THREE.RedFormat, type: THREE.UnsignedByteType });
        U['uSh' + i].value = T['sh' + i].depthTexture; renderer.setRenderTarget(T['sh' + i]); renderer.clear(true, true, false);
      }
      U.uShTexel.value.set(1 / size[0], 1 / size[1]);
    }
    stats.w = inW; stats.h = inH; stats.scale = inW / outW;
  }
  let volReset = true, lastFov = 0;

  /** Registers a mesh that casts a shadow. shadowMaterial comes from IC.shadowMat; near is true for the aircraft, false for scenery. */
  function addCaster(mesh, shadowMaterial, near) {
    const i = near ? 0 : 1; mesh.layers.enable(1 + i); // the shadow cameras see only these layers, so nothing else needs hiding
    casters[i].push({ mesh, mat: shadowMaterial, keep: null });
  }
  function swap(list, on) { for (const c of list) { if (on) { c.keep = c.mesh.material; c.mesh.material = c.mat; } else { c.mesh.material = c.keep; c.keep = null; } } }

  // ---- Shadows --------------------------------------------------------------------------------
  const shCam = [new THREE.OrthographicCamera(), new THREE.OrthographicCamera()]; shCam[0].layers.set(1); shCam[1].layers.set(2);
  const TO01 = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  function shadows() {
    renderer.sortObjects = false;
    for (let i = 0; i < 2; i++) {
      const half = i ? IC.tune.shadowHalfFar : IC.tune.shadowHalfNear, size = T['sh' + i].width, texel = 2 * half / size, depth = SHADOW_DEPTH[i], cam = shCam[i], c = v0;
      if (i) { camera.getWorldDirection(v1); v1.y = 0; const l = v1.length(); c.copy(camera.position); if (l > 1e-3) c.addScaledVector(v1, IC.tune.shadowAhead * half / l); } else c.copy(focus);
      cam.position.set(0, 0, 0); cam.up.set(0, 1, 0); cam.lookAt(v1.copy(IC.SUN).negate());
      // move in whole texels, or every edge would crawl as the camera flies
      v1.set(1, 0, 0).applyQuaternion(cam.quaternion); v2.set(0, 1, 0).applyQuaternion(cam.quaternion);
      const x = c.dot(v1), y = c.dot(v2); c.addScaledVector(v1, Math.round(x / texel) * texel - x).addScaledVector(v2, Math.round(y / texel) * texel - y);
      cam.position.copy(c).addScaledVector(IC.SUN, depth);
      cam.left = cam.bottom = -half; cam.right = cam.top = half; cam.near = 0; cam.far = 2 * depth; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      const m = U['uShMat' + i].value; m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).premultiply(TO01); m.elements[14] -= SHADOW_BIAS[i] / (2 * depth);
      U.uShWorld.value.setComponent(i, texel);
      renderer.setRenderTarget(T['sh' + i]); renderer.clear(true, true, false);
      if (casters[i].length) { swap(casters[i], true); try { renderer.render(scene, cam); } finally { swap(casters[i], false); } }
    }
    renderer.sortObjects = true;
  }

  // ---- Frame time and dynamic resolution ------------------------------------------------------
  const timer = { ext: null, busy: [], free: [], on: false, ms: 0 };
  function timerBegin() {
    if (!timer.ext) return;
    while (timer.busy.length) {
      const q = timer.busy[0]; if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      if (!gl.getParameter(timer.ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; timer.ms = timer.ms ? timer.ms + (ms - timer.ms) * 0.1 : ms; }
      timer.free.push(timer.busy.shift());
    }
    if (timer.busy.length > 6) return;
    const q = timer.free.pop() || gl.createQuery(); gl.beginQuery(timer.ext.TIME_ELAPSED_EXT, q); timer.busy.push(q); timer.on = true;
  }
  function timerEnd() { if (timer.on) { gl.endQuery(timer.ext.TIME_ELAPSED_EXT); timer.on = false; } }

  const res = { slow: 0, good: 0, wait: 1.5, retry: 4, raised: false, top: 0, floor: 0, odd: 0 };
  function pace(dt) {
    if (!(dt > 0)) return;
    // One long frame is a hitch or a return from another tab, not a slow machine: only a run of them counts.
    if (dt * 1000 > stats.ms * 2.5 && ++res.odd < 6) return;
    res.odd = 0;
    const ms = dt * 1000; stats.ms += (ms - stats.ms) * (1 - Math.exp(-Math.min(dt, 0.05) * 3)); stats.fps = 1000 / stats.ms; stats.gpuMs = timer.ms;
    const s = IC.settings; if (!s.dynamicRes || IC.CHEAP) return;
    if (res.floor && stats.ms < res.floor * 0.8) res.floor = 0; // the thing that held it back is gone
    const budget = Math.max(1000 / Math.max(s.targetFps, 10), s.frameCap > 0 ? 1000 / s.frameCap : 0, res.floor), gpu = timer.ms;
    res.wait -= dt; if (res.wait > 0) return;
    // over budget: only a busy graphics card is helped by fewer pixels. A raise must land under 0.8 of the
    // budget and a drop needs 0.85, so the two can never chase each other.
    if (stats.ms > budget * 1.1 && (!gpu || gpu > budget * 0.85)) { res.slow += dt; res.good = 0; } else { res.good += dt; res.slow = 0; }
    if (res.slow > 0.5) {
      if (dyn > 0.501) {
        if (res.raised) res.retry = Math.min(res.retry * 2, 60); // the last raise was too much: try it less often
        if (!res.top) res.top = stats.ms;
        step(stats.ms > budget * 1.5 ? -0.1 : -0.05, false);
      } else if (res.top && stats.ms > res.top * 0.93) { // all the way down and no faster: the screen or the processor sets this pace
        res.floor = stats.ms * 1.02; res.top = 0; step(0.5, false);
      }
    } else if (res.good > (gpu ? 1.5 : res.retry)) {
      res.top = 0;
      if (dyn < 0.999 && (!gpu || gpu * Math.pow((dyn + 0.05) / dyn, 2) < budget * 0.8)) step(0.05, true);
    }
  }
  function step(d, raised) { dyn = IC.clamp(Math.round((dyn + d) * 20) / 20, 0.5, 1); res.raised = raised; res.slow = res.good = 0; res.wait = 1; allocate(); }

  // ---- One frame ------------------------------------------------------------------------------
  function rays(o, x, y, jx, jy) { // world-space ray for screen uv 0..1, one metre deep along the view axis
    const e = camera.projectionMatrix.elements, w = camera.matrixWorld.elements, sx = 1 / e[0], sy = 1 / e[5];
    v0.set(w[0], w[1], w[2]); v1.set(w[4], w[5], w[6]); v2.set(-w[8], -w[9], -w[10]);
    o.copy(v2).addScaledVector(v0, (jx - 1) * sx).addScaledVector(v1, (jy - 1) * sy); x.copy(v0).multiplyScalar(2 * sx); y.copy(v1).multiplyScalar(2 * sy);
  }

  /**
   * Draws the scene to the screen. info.planeMat and info.prevPlaneMat are the aircraft's world matrices as drawn now and
   * last frame; info.cut is true when the camera jumped. The near plane follows the view: close inside the cockpit.
   */
  function frame(dt, info) {
    if (lost || !renderer) return;
    build(); pace(dt); info = info || NO_INFO;
    const s = IC.settings, tune = IC.tune, taa = s.aa === 'taa' && !IC.CHEAP; frameNo++;
    if (info.cut) reset = true;
    renderer.info.reset(); timerBegin();

    // -- camera: no jitter first, then the jittered lens every pass of this frame shares
    camera.near = camera.position.distanceToSquared(focus) < 4 ? tune.nearCockpit : tune.nearChase;
    camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    U.uCam.value.setFromMatrixPosition(camera.matrixWorld); U.uNearFar.value.set(camera.near, camera.far);
    const cam = U.uCam.value, pe = camera.projectionMatrix.elements;
    rays(R.uRayNO.value, R.uRayNX.value, R.uRayNY.value, 0, 0);
    view0.copy(camera.matrixWorldInverse).setPosition(0, 0, 0); R.uViewR.value.setFromMatrix4(view0);
    vp.multiplyMatrices(camera.projectionMatrix, view0); // this frame, unjittered, for the next one to look back at
    R.uPrevVP.value.copy(reset ? vp : prevVP); if (reset) prevCam.copy(cam); R.uCamDelta.value.copy(cam).sub(prevCam);
    // aircraft: here -> its own space -> where it was, both ends relative to that frame's camera
    ma.copy(info.planeMat || IDENT); const prevPlane = info.prevPlaneMat || info.planeMat || IDENT;
    if (Math.abs(ma.determinant()) > 1e-9) mb.copy(ma).invert().premultiply(prevPlane); else mb.identity();
    ma.makeTranslation(cam.x, cam.y, cam.z); mb.multiply(ma); ma.makeTranslation(-prevCam.x, -prevCam.y, -prevCam.z); R.uPlaneRel.value.multiplyMatrices(ma, mb);
    const cycle = Math.max(8, Math.ceil(8 * (outH / inH) * (outH / inH))), ji = frameNo % cycle + 1, jx = taa ? halton(ji, 2) - 0.5 : 0, jy = taa ? halton(ji, 3) - 0.5 : 0;
    R.uJit.value.set(jx, jy); const ox = -2 * jx / inW, oy = -2 * jy / inH;
    pe[8] += ox; pe[9] += oy; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    rays(R.uRayO.value, R.uRayX.value, R.uRayY.value, ox, oy);
    R.uProj.value.set(1 / pe[0], 1 / pe[5], pe[8], pe[9]); R.uPxScale.value = pe[5] * inH * 0.5; R.uVPr.value.multiplyMatrices(camera.projectionMatrix, view0);
    R.uFrame.value = taa ? frameNo % 64 : 0; R.uReset.value = reset ? 1 : 0;

    // -- world
    scene.updateMatrixWorld(); fxScene.updateMatrixWorld(); scene.matrixWorldAutoUpdate = fxScene.matrixWorldAutoUpdate = false;
    if (U.uShadowOn.value) shadows();
    renderer.setRenderTarget(T.scene); renderer.clear(true, true, false); renderer.render(scene, camera);

    if (IC.CHEAP) {
      draw('cheap', T.hdr); renderer.render(fxScene, camera);
      set('tone', { tIn: T.hdr.texture, tBloom: T.hdr.texture, uFixed: tune.exposureFixed }); grade(tune); draw('tone', T.ldr);
      set('final', { tIn: T.ldr.texture }); draw('final', null); finish(); return;
    }

    // -- ambient occlusion
    const ao = IC.clamp(Math.round(s.ao), 0, 3);
    if (ao) {
      set('ao', { uSlices: AO_TAPS[ao][0], uSteps: AO_TAPS[ao][1] }); draw('ao', T.aoa);
      set('aoBlur', { tIn: T.aoa.texture }); M.aoBlur.uniforms.uDir.value.set(1, 0); draw('aoBlur', T.aob);
      set('aoBlur', { tIn: T.aob.texture }); M.aoBlur.uniforms.uDir.value.set(0, 1); draw('aoBlur', T.aoa);
    }
    // -- clouds, fog, light shafts
    R.uFrame.value = frameNo % 64;
    set('volume', { uCloudSteps: CLOUD_STEPS[IC.clamp(Math.round(s.clouds), 0, 3)], uFogSteps: FOG_STEPS[IC.clamp(Math.round(s.fog), 0, 3)] }); draw('volume', T.vol);
    const va = volFlip ? T.vola : T.volb, vb = volFlip ? T.volb : T.vola; volFlip ^= 1;
    if (volReset) R.uReset.value = 1;
    set('volTemporal', { tIn: T.vol.textures[0], tDist: T.vol.textures[1], tHist: va.texture }); draw('volTemporal', vb);
    R.uReset.value = reset ? 1 : 0; volReset = false; if (!taa) R.uFrame.value = 0;
    // -- surfaces, sea, sky; then the air in front of them; then effects
    set('composite', { tAO: T.aoa.texture, uAoOn: ao ? 1 : 0, uAoPow: tune.aoStrength, uRefract: tune.waterRefraction, uSsr: SSR_STEPS[IC.clamp(Math.round(s.reflections), 0, 3)] }); draw('composite', T.hdr);
    set('volApply', { tIn: vb.texture, tDist: T.vol.textures[1] }); draw('volApply', T.hdr);
    renderer.setRenderTarget(T.hdr); renderer.render(fxScene, camera);

    // -- temporal anti-aliasing and upscaling
    let hdr = T.hdr; R.uFrame.value = frameNo % 64;
    if (taa) {
      const a = histFlip ? T.hista : T.histb; hdr = histFlip ? T.histb : T.hista; histFlip ^= 1;
      set('taa', { tCur: T.hdr.texture, tHist: a.texture, uBlend: tune.taaBlend }); draw('taa', hdr);
    }
    // -- exposure
    set('lum', { tIn: hdr.texture }); draw('lum', T.lum);
    const e0 = expFlip ? T.expb : T.expa, e1 = expFlip ? T.expa : T.expb; expFlip ^= 1; R.tExp.value = e0.texture;
    set('expose', { tIn: T.lum.texture, uDt: IC.clamp(dt || 0, 0, 0.1) }); M.expose.uniforms.uRange.value.set(tune.exposureKey, tune.exposureMin, tune.exposureMax, 0); M.expose.uniforms.uRate.value.set(tune.exposureDarken, tune.exposureBrighten);
    draw('expose', e1); R.tExp.value = e1.texture;
    // -- bloom
    if (s.bloom) {
      let src = hdr;
      for (let i = 0; i < LEVELS; i++) { const q = M.down.uniforms, t = T['bloom' + i]; q.tIn.value = src.texture; q.uTexel.value.set(1 / src.width, 1 / src.height); q.uFirst.value = i ? 0 : 1; draw('down', t); src = t; }
      for (let i = LEVELS - 2; i >= 0; i--) { const q = M.up.uniforms, t = T['bloom' + (i + 1)]; q.tIn.value = t.texture; q.uTexel.value.set(1 / t.width, 1 / t.height); q.uMix.value = tune.bloomSpread; draw('up', T['bloom' + i]); }
    }
    // -- to the screen
    set('tone', { tIn: hdr.texture, tBloom: T.bloom0.texture, uFixed: 0, uBloom: s.bloom ? tune.bloomMix : 0, uBlur: s.motionBlur && !s.reducedMotion && !reset ? tune.motionBlurShutter : 0 }); grade(tune);
    let img = taa ? T.ldr : T.ldrIn; draw('tone', img);
    if (s.aa === 'fxaa') { set('fxaa', { tIn: img.texture }); M.fxaa.uniforms.uTexel.value.set(1 / inW, 1 / inH); draw('fxaa', T.ldrIn2); img = T.ldrIn2; }
    if (img.width !== outW || img.height !== outH) { set('easu', { tIn: img.texture }); draw('easu', T.ldr); img = T.ldr; }
    set('final', { tIn: img.texture, uSharp: IC.sat(s.sharpen), uGrain: s.grain ? tune.grainAmount : 0 }); draw('final', null);
    finish();
  }
  function grade(tune) { const q = M.tone.uniforms; q.uVig.value = tune.vignette; q.uGrade.value.set(tune.gradeWarmth, tune.gradeSaturation, tune.gradeContrast); }
  function finish() {
    timerEnd(); scene.matrixWorldAutoUpdate = fxScene.matrixWorldAutoUpdate = true;
    prevVP.copy(vp); prevCam.copy(U.uCam.value); reset = false;
    camera.updateProjectionMatrix(); // hand back a lens with no jitter: the HUD projects through it
  }

  /** Compiles every shader in the background and uploads the shared textures. Resolves when the first frame can be drawn without a hitch. */
  async function compile() {
    build(); allocate();
    const jobs = [], g = new THREE.Group();
    for (const k in M) { const m = new THREE.Mesh(tri, M[k]); m.frustumCulled = false; g.add(m); }
    jobs.push(renderer.compileAsync(g, quadCam), renderer.compileAsync(scene, camera), renderer.compileAsync(fxScene, camera));
    if (U.uShadowOn.value) for (let i = 0; i < 2; i++) { swap(casters[i], true); try { jobs.push(renderer.compileAsync(scene, shCam[i])); } finally { swap(casters[i], false); } }
    for (const k in U) { const t = U[k].value; if (t && t.isTexture && !t.isDepthTexture && !t.isRenderTargetTexture && t.version > 0) renderer.initTexture(t); }
    applySettings(IC.settings);
    await Promise.all(jobs);
  }

  const API = IC.Render = { init, renderer: null, scene, fxScene, camera, addCaster, frame, resize, compile, stats, focus };
})();
