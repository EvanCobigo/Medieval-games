// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does a real flight model stay fun when you race it through gates?
// Date: 2026-12-27
// Shared ground every other file stands on: the IC namespace, the sun, the course points, the
// settings, the shared uniforms and the lighting GLSL. Loaded right after three.js and config.js.
'use strict';
window.IC = window.IC || {};
(function () {
  const params = new URLSearchParams(location.search);
  IC.params = params;
  IC.CHEAP = params.get('render') === 'cheap'; // a headless check: players never see it
  IC.tune = new Proxy({}, { get: (_, k) => { const c = CONFIG[k]; if (c === undefined) throw new Error('config.js has no value ' + String(k)); return c.value; } });

  // ---- The world frame: metres, +x east, +y up, +z south, sea at y = 0 ----------------------
  IC.SIZE = 10240;                 // the heightmap covers x and z in [-SIZE/2, SIZE/2]
  const e = 13 * Math.PI / 180;    // sun elevation: late golden hour, low in the west
  IC.SUN = new THREE.Vector3(-Math.cos(e) * 0.951, Math.sin(e), Math.cos(e) * 0.309).normalize(); // points AT the sun
  IC.RUNWAY = { x0: -1850, x1: -800, z: 2700, y: 12, width: 32 }; // take-off and landing both run toward +x
  IC.START = { x: -1790, z: 2700 };

  // The course: what the plane should fly, in order. gate: a hoop stands here, facing the path.
  IC.COURSE = [
    { p: [-1850, 12, 2700] }, { p: [-800, 12, 2700] },
    { p: [300, 75, 2880], gate: 1 },
    { p: [1850, 24, 3480], gate: 2 },     // low over the sea
    { p: [2900, 130, 2900] },
    { p: [3350, 255, 1900], gate: 3 },    // over the headland cliff; the wind arrives
    { p: [3250, 190, 900] },
    { p: [2650, 95, 50], gate: 4 },       // the fjord mouth, open to the sea on the east
    { p: [2000, 95, -450] },
    { p: [1250, 110, -800], gate: 5 },    // deep in the fjord canyon
    { p: [500, 190, -1000] },
    { p: [-300, 390, -1250], gate: 6 },   // up over the headwall and into the cloud bank
    { p: [-1200, 560, -1150] },
    { p: [-2100, 660, -750], gate: 7 },   // out of the cloud top, facing the sun
    { p: [-3200, 520, -100] },
    { p: [-3900, 230, 1000], gate: 8 },   // down the west cliffs
    { p: [-3750, 150, 1950] }, { p: [-3000, 75, 2600] }, { p: [-2300, 37, 2700] }, { p: [-1850, 12, 2700] },
  ];
  IC.curve = new THREE.CatmullRomCurve3(IC.COURSE.map(c => new THREE.Vector3(...c.p)), false, 'centripetal');
  IC.curve.arcLengthDivisions = 800;
  IC.gates = IC.COURSE.map((c, i) => c.gate && {
    n: c.gate, pos: new THREE.Vector3(...c.p),
    dir: IC.curve.getTangent(i / (IC.COURSE.length - 1)).normalize(), // unit travel direction
    half: 22,                                                          // half the clear opening, metres
  }).filter(Boolean);

  // ---- Helpers --------------------------------------------------------------------------------
  IC.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  IC.sat = v => v < 0 ? 0 : v > 1 ? 1 : v;
  IC.lerp = (a, b, t) => a + (b - a) * t;
  IC.smooth = (a, b, v) => { const t = IC.sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  IC.damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt)); // frame-rate independent ease
  IC.rand = seed => () => { // a private repeatable stream, for building the world and for looks only
    seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // ---- Settings: what the player can change. The menu writes them, IC.applySettings tells all --
  IC.SETTINGS = {
    preset: 'high', resScale: 1, dynamicRes: true, targetFps: 60, frameCap: 0,
    aa: 'taa',            // taa | fxaa | off. taa also upscales in time from a lower resolution
    sharpen: 0.35,        // 0..1
    shadows: 2, clouds: 2, fog: 2, ao: 2, reflections: 2, trees: 2, terrain: 2, // 0 off/low .. 3 ultra
    bounce: true, parallax: true, anisotropy: 16, bloom: true, motionBlur: true, grain: true,
    fov: 62, hudScale: 1, hudWide: false, showFps: false, reducedMotion: false,
    assist: true, invertPitch: false, rumble: 1,
    volMaster: 0.8, volEngine: 0.8, volWorld: 0.8, volCues: 0.8,
  };
  IC.PRESETS = {
    low:    { resScale: 0.6,  shadows: 1, clouds: 1, fog: 0, ao: 0, reflections: 0, trees: 1, terrain: 1, bounce: true, parallax: false, anisotropy: 4,  motionBlur: false },
    medium: { resScale: 0.75, shadows: 1, clouds: 1, fog: 1, ao: 1, reflections: 1, trees: 1, terrain: 2, bounce: true, parallax: false, anisotropy: 8,  motionBlur: true },
    high:   { resScale: 1,    shadows: 2, clouds: 2, fog: 2, ao: 2, reflections: 2, trees: 2, terrain: 2, bounce: true, parallax: true,  anisotropy: 16, motionBlur: true },
    ultra:  { resScale: 1,    shadows: 3, clouds: 3, fog: 3, ao: 3, reflections: 3, trees: 3, terrain: 3, bounce: true, parallax: true,  anisotropy: 16, motionBlur: true },
  };
  IC.settings = Object.assign({}, IC.SETTINGS);
  try { const s = JSON.parse(localStorage.getItem('island-circuit.settings') || '{}'); for (const k in s) if (k in IC.SETTINGS && typeof s[k] === typeof IC.SETTINGS[k]) IC.settings[k] = s[k]; } catch (err) { /* no saved settings */ }
  const listeners = [];
  IC.onSettings = fn => { listeners.push(fn); };              // fn(settings), also call it yourself once at init
  IC.setSetting = (key, value) => {
    if (key === 'preset') Object.assign(IC.settings, IC.PRESETS[value] || {});
    else if (key in IC.PRESETS.high) IC.settings.preset = 'custom';
    IC.settings[key] = value;
    try { localStorage.setItem('island-circuit.settings', JSON.stringify(IC.settings)); } catch (err) { /* private window */ }
    listeners.forEach(fn => fn(IC.settings));
  };

  // ---- Shared uniforms. One object each, passed by reference into every material -------------
  const u = v => ({ value: v });
  const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); blank.needsUpdate = true;
  const sh = []; for (let i = 0; i < 9; i++) sh.push(new THREE.Vector3(i ? 0 : 0.6, i ? 0 : 0.65, i ? 0 : 0.8));
  IC.U = {
    uTime: u(0), uCam: u(new THREE.Vector3()), uSunDir: u(IC.SUN.clone()),
    uSunColor: u(new THREE.Vector3(9, 5.6, 3.0)),  // sun irradiance at the ground (Sky sets it)
    uSH: u(sh),                                    // sky irradiance as 9 SH coefficients (Sky sets it)
    uSkyTex: u(blank),   // equirect radiance, air only, no cloud, no sun disc (Sky)
    uEnvTex: u(blank),   // equirect radiance with clouds, mipmapped, for reflections (Sky)
    uEnvLods: u(8),
    uCloudMap: u(blank), // R cover 0..1 over CLOUD_TILE metres, repeating (Sky)
    uHeightTex: u(blank), uHeightN: u(2048),       // R32F, nearest; metres (World)
    uGeoTex: u(blank),   // RG16F linear: R shadow height, G ground height, metres (World)
    uNrmTex: u(blank),   // RGBA8 mipmapped: RG normal xz * .5 + .5, B cavity, A unused (World)
    uSplatTex: u(blank), // RGBA8: R forest, G sand, B rock, A dry-to-lush grass (World)
    uGiTex: u(blank),    // RGBA8 linear: RGB bounced sun light / 4, A sky visibility (World)
    uGiOn: u(1), uShadowOn: u(1),
    uSh0: u(blank), uSh1: u(blank), uShMat0: u(new THREE.Matrix4()), uShMat1: u(new THREE.Matrix4()),
    uShTexel: u(new THREE.Vector2(1 / 2048, 1 / 2048)), uShWorld: u(new THREE.Vector2(0.01, 0.45)), // metres per texel
    uDepthTex: u(blank), uRes: u(new THREE.Vector2(1, 1)), uNearFar: u(new THREE.Vector2(0.5, 30000)), // for fx materials (Render)
  };
  IC.CLOUD_TILE = 16384;

  // ---- Lighting GLSL. IC.mat() puts it in front of every shader ------------------------------
  const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
#define PI 3.14159265359
#define SIZE ${IC.SIZE.toFixed(1)}
#define CLOUD_TILE ${IC.CLOUD_TILE.toFixed(1)}
uniform float uTime; uniform vec3 uCam, uSunDir, uSunColor, uSH[9];
uniform sampler2D uSkyTex, uEnvTex, uCloudMap, uHeightTex, uGeoTex, uNrmTex, uSplatTex, uGiTex, uSh0, uSh1, uDepthTex;
uniform float uEnvLods, uHeightN, uGiOn, uShadowOn; uniform mat4 uShMat0, uShMat1; uniform vec2 uShTexel, uShWorld, uRes, uNearFar;
float sat(float x){ return clamp(x, 0., 1.); }
vec3 sat3(vec3 x){ return clamp(x, 0., 1.); }
float sq(float x){ return x * x; }
uint uhash(uvec2 q){ q *= uvec2(1597334677u, 3812015801u); uint n = (q.x ^ q.y) * 1597334677u; return n ^ (n >> 15); }
float hash12(vec2 p){ return float(uhash(uvec2(ivec2(floor(p))))) * (1. / 4294967295.); }
vec2 hash22(vec2 p){ return vec2(hash12(p), hash12(p + 71.7)); }
float vnoise(vec2 p){ vec2 i = floor(p), f = p - i; f = f*f*(3.-2.*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), f.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), f.x), f.y); }
float fbm2(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++){ s += a * vnoise(p); p = mat2(1.6,1.2,-1.2,1.6) * p; a *= .5; } return s; }
float ign(vec2 px){ return fract(52.9829189 * fract(dot(px, vec2(.06711056, .00583715)))); } // interleaved gradient noise
vec2 worldUv(vec2 xz){ return xz / SIZE + .5; }
float groundH(vec2 xz){ // exact bilinear height, safe in a vertex shader; -60 outside the map
  vec2 t = worldUv(xz) * uHeightN - .5; if (any(lessThan(t, vec2(0.))) || any(greaterThan(t, vec2(uHeightN - 1.001)))) return -60.;
  ivec2 i = ivec2(floor(t)); vec2 f = t - vec2(i);
  return mix(mix(texelFetch(uHeightTex, i, 0).r, texelFetch(uHeightTex, i + ivec2(1,0), 0).r, f.x),
             mix(texelFetch(uHeightTex, i + ivec2(0,1), 0).r, texelFetch(uHeightTex, i + ivec2(1,1), 0).r, f.x), f.y); }
vec2 dirUv(vec3 d){ return vec2(atan(d.z, d.x) / (2.*PI) + .5, asin(clamp(d.y, -1., 1.)) / PI + .5); } // v = 0 down, 1 up
vec3 skyRad(vec3 d){ return textureLod(uSkyTex, dirUv(d), 0.).rgb; }
vec3 envRad(vec3 d, float rough){ return textureLod(uEnvTex, dirUv(d), rough * (uEnvLods - 2.)).rgb; }
vec3 skyIrr(vec3 n){ // irradiance / PI, from SH: multiply by albedo
  vec3 r = uSH[0] + uSH[1]*n.y + uSH[2]*n.z + uSH[3]*n.x + uSH[4]*(n.x*n.y) + uSH[5]*(n.y*n.z) + uSH[6]*(3.*n.z*n.z-1.) + uSH[7]*(n.x*n.z) + uSH[8]*(n.x*n.x-n.y*n.y);
  return max(r, vec3(0.)); }
// Sun light that reaches p past the hills: the shadow height is ray-traced toward the sun once, at load.
float terrainSun(vec3 p){ vec2 uv = worldUv(p.xz); if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) return 1.;
  float s = textureLod(uGeoTex, uv, 0.).r; return smoothstep(-9., 7., p.y - s); }
float cloudShadow(vec3 p){ // where the ray to the sun crosses the cloud layer
  vec2 q = p.xz + uSunDir.xz * max(900. - p.y, 0.) / uSunDir.y;
  return 1. - .62 * smoothstep(.45, .75, textureLod(uCloudMap, q / CLOUD_TILE + .5, 1.).r) * step(p.y, 900.); }
float shTap(sampler2D m, vec3 c, float t){ vec2 f = fract(c.xy / t - .5), b = (floor(c.xy / t - .5) + .5) * t;
  vec4 d = vec4(textureLod(m, b, 0.).r, textureLod(m, b + vec2(t,0), 0.).r, textureLod(m, b + vec2(0,t), 0.).r, textureLod(m, b + vec2(t,t), 0.).r);
  vec4 s = step(vec4(c.z), d); return mix(mix(s.x, s.y, f.x), mix(s.z, s.w, f.x), f.y); }
float cascade(sampler2D m, mat4 M, vec3 p, float t){ vec3 c = (M * vec4(p, 1.)).xyz; vec2 a = abs(c.xy - .5);
  if (max(a.x, a.y) > .49 || c.z < 0.) return 1.; c.z = min(c.z, .9999);
  float s = shTap(m, c, t)*2. + shTap(m, c+vec3( 1.5, .5,0)*t, t) + shTap(m, c+vec3(-1.5,-.5,0)*t, t) + shTap(m, c+vec3( .5,-1.5,0)*t, t) + shTap(m, c+vec3(-.5,1.5,0)*t, t);
  return mix(s / 6., 1., smoothstep(.42, .49, max(a.x, a.y))); }
float objectSun(vec3 p, vec3 n){ if (uShadowOn < .5) return 1.; float k = 1. - sat(dot(n, uSunDir));
  return cascade(uSh0, uShMat0, p + n * uShWorld.x * (1.5 + 3.*k), uShTexel.x) * cascade(uSh1, uShMat1, p + n * uShWorld.y * (1. + 2.*k), uShTexel.y); }
float sunVis(vec3 p, vec3 n){ return terrainSun(p) * cloudShadow(p) * objectSun(p, n); }
vec3 fresnel(vec3 f0, float c){ return f0 + (1. - f0) * pow(1. - c, 5.); }
// Physically based shading: GGX sun, SH sky, prefiltered reflections, bounced light, thin-surface scatter.
// v points at the camera. trans is the colour let through from behind (leaves, cloth); vec3(0) for solids.
vec3 litPBR(vec3 p, vec3 n, vec3 v, vec3 albedo, float rough, float metal, float ao, vec3 trans){
  vec3 l = uSunDir, h = normalize(l + v); float nl = sat(dot(n, l)), nv = max(dot(n, v), 1e-3), nh = sat(dot(n, h)), vh = sat(dot(v, h));
  float a = max(rough * rough, .0025), a2 = a * a; vec3 f0 = mix(vec3(.04), albedo, metal);
  float D = a2 / (PI * sq(nh * nh * (a2 - 1.) + 1.)), G = .5 / (nl * sqrt(nv*nv*(1.-a2)+a2) + nv * sqrt(nl*nl*(1.-a2)+a2) + 1e-5);
  vec3 F = fresnel(f0, vh), dif = albedo * (1. - metal), sun = uSunColor * sunVis(p, n);
  vec3 c = sun * nl * (dif * (1. - F) / PI + min(D * G, 60.) * F);
  c += sun * trans * (sat(-dot(n, l)) * .35 + .25 * pow(sat(-dot(v, l)), 6.)) / PI;
  vec4 gi = textureLod(uGiTex, clamp(worldUv(p.xz), 0., 1.), 0.); float lift = sat((p.y - textureLod(uGeoTex, clamp(worldUv(p.xz), 0., 1.), 0.).g) / 220.);
  float vis = ao * mix(gi.a, 1., lift);
  c += dif * skyIrr(n) * vis + dif * gi.rgb * 4. * uGiOn * ao * (1. - lift * .8) * (.65 - .35 * n.y) * 1.4;
  vec3 r = reflect(-v, n); vec4 k = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04);
  float a004 = min(k.x * k.x, exp2(-9.28 * nv)) * k.x + k.y; vec2 ab = vec2(-1.04, 1.04) * a004 + k.zw;
  c += envRad(r, rough) * (f0 * ab.x + ab.y) * mix(vis, 1., .15) * sat(1. + r.y * 2.5 * (1. - vis)) ;
  return c; }
float viewZ(float d){ return uNearFar.x * uNearFar.y / (uNearFar.y - d * (uNearFar.y - uNearFar.x)); } // depth-buffer value to metres ahead
`;
  IC.GLSL = COMMON;
  // One material builder for the whole game. vs and fs are GLSL 3 bodies with a main().
  // Fragment shaders write linear HDR light to oColor; alpha is 1 for the world, 0.5 for the
  // player's aircraft (temporal AA then follows the aircraft instead of the ground).
  IC.mat = function (o) {
    const m = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, name: o.name || 'ic',
      uniforms: Object.assign({}, IC.U, o.uniforms || {}), defines: Object.assign({}, o.defines || {}),
      vertexShader: COMMON + '\n' + o.vs, fragmentShader: COMMON + '\nlayout(location = 0) out vec4 oColor;\n' + o.fs,
      side: o.side === undefined ? THREE.FrontSide : o.side, transparent: !!o.transparent,
      depthWrite: o.depthWrite === undefined ? !o.transparent : o.depthWrite, depthTest: o.depthTest !== false,
      blending: o.blending === undefined ? THREE.NormalBlending : o.blending,
    });
    m.icVs = o.vs; m.icDefines = o.defines;
    return m;
  };
  // The same vertex work with no shading, for the shadow maps. SHADOW_PASS is defined. If the
  // surface has cut-outs, pass fs: a body that discards.
  IC.shadowMat = function (m, fs) {
    const s = IC.mat({ name: m.name + '-shadow', vs: m.icVs, fs: fs || 'void main(){ oColor = vec4(1.); }', defines: Object.assign({ SHADOW_PASS: 1 }, m.icDefines), side: THREE.DoubleSide });
    s.uniforms = m.uniforms; s.colorWrite = false; return s;
  };
})();
