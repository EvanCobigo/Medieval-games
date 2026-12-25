// PROTOTYPE - NOT FOR PRODUCTION
// The hall: black stone, pale duelling floor, witnesses. Static light is baked (pipeline/hall_bake.py) into a light map with a
// direction per texel, so the stone's relief still answers to it; the key and any other live lamp are added by three.js.
// SB.Hall.build(scene, { quality }) -> { group, update(t, dt, camera), envMap, setQuality(q) }
'use strict';
window.SB = window.SB || {};
(() => {
  const opt = (n, d) => (typeof tune !== 'undefined' && window.CONFIG && CONFIG[n] ? tune[n] : d), TAU = Math.PI * 2;
  const COMMON = `
uniform sampler2D lmE, lmD; uniform vec2 hallK; uniform vec3 tintA, tintB; uniform float specK;
vec3 hallMix(vec2 ab) { return tintA * (ab.x * hallK.x) + tintB * (ab.y * hallK.y); }
vec3 hallE(vec2 uv, vec3 n, vec3 n0) { vec2 ab = exp2(texture2D(lmE, uv).rg * 13. - 10.) - .0009765; vec3 d = texture2D(lmD, uv).rgb * 4. - 2.; vec3 e = hallMix(max(ab, 0.)) * max(1. + dot(d, n - n0), .12); return e / (1. + max(e.g, e.b) / 24.); }
vec2 h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
#ifdef HALL_SPEC
// The environment picture belongs to the middle of the floor; bend each reflection to where its ray meets the wall, floor or ceiling.
vec3 hallSpec(vec3 p, vec3 r, float rough, vec3 E) {
  #ifdef ENVMAP_TYPE_CUBE_UV
  float a = max(dot(r.xz, r.xz), 1e-5), b = dot(p.xz, r.xz), c = dot(p.xz, p.xz) - 236.; float t = (-b + sqrt(max(b * b - a * c, 0.))) / a;
  if (r.y < -1e-3) t = min(t, -p.y / r.y); if (r.y > 1e-3) t = min(t, (11.6 - p.y) / r.y);
  vec3 d = p + r * max(t, .2) - vec3(0., 1.2, 0.); float e = dot(E, vec3(.33));
  return textureCubeUV(envMap, d, rough).rgb * (e / (e + .35)) * specK;
  #else
  return vec3(0.);
  #endif
}
#endif
vec3 pushN(vec3 N, vec3 T, vec3 B, vec3 m) { return normalize(T * m.x + B * m.y + N * m.z); }`;
  const LIGHT = `
irradiance = bakedE;
#ifdef HALL_SPEC
{ vec3 hn = inverseTransformDirection(geometryNormal, viewMatrix), hv = inverseTransformDirection(geometryViewDir, viewMatrix); radiance += hallSpec(vW, reflect(-hv, hn), material.roughness, bakedE); }
#endif`;
  const STONE_V = 'attribute vec2 uv1; attribute vec3 aM; attribute vec4 aC; varying vec2 vS, vL; varying vec3 vW, vM, vG; varying vec4 vC;\n';
  const STONE_F = `
varying vec2 vS, vL; varying vec3 vW, vM, vG; varying vec4 vC; uniform sampler2D sN, sM;` + COMMON;
  const STONE = `
vec3 bakedE; float hallRough;
{
  vec3 M = normalize(vM), N = normalize(vG), dpx = dFdx(vW), dpy = dFdy(vW); vec2 dux = dFdx(vS), duy = dFdy(vS);
  vec3 T = cross(dpy, N) * dux.x + cross(N, dpx) * duy.x, B = cross(dpy, N) * dux.y + cross(N, dpx) * duy.y; float iv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); T *= iv; B *= iv;
  float up = smoothstep(.55, .95, M.y) * smoothstep(.2, .9, N.y), iron = step(.9, vC.w), tool = 1. - up;
  vec2 suv = vS / 2.; vec3 m = texture2D(sM, suv).rgb;
  #ifdef HALL_FINE
  vec3 m2 = texture2D(sM, vec2(vS.y, -vS.x) * .117 + .3).rgb;
  #else
  vec3 m2 = vec3(.5);
  #endif
  #ifdef HALL_NORMAL
  vec3 nt = texture2D(sN, suv).xyz * 2. - 1.; nt.y = -nt.y; nt.xy *= mix(1.15, .8, up) * (1. - .75 * iron); N = pushN(N, T, B, nt);
  #endif
  float cav = vC.z, wear = vC.y;
  float a = .115 * (.55 + .9 * m.r) * (.62 + .76 * vC.x) * (.45 + 1.1 * m2.r);
  a = mix(a, a * 1.35 + .045, wear * smoothstep(.35, .75, m.r + .25 * m2.g)); a = mix(a, .035 + .03 * m.r, iron);
  float damp = tool * smoothstep(.62, .8, m2.g) * .45; a *= 1. - damp;
  float dust = up * smoothstep(.12, .75, m2.r * .9 + (1. - m.b) * .5 + .22 * (1. - wear) ) * mix(1., .5, iron); a = mix(a, .27 * (.8 + .4 * m.r), dust * .72);
  float low = tool * exp(-max(vW.y - 1.2, 0.) * 1.6) * .25 * step(1.2, vW.y); a = mix(a, .2, low * m2.r);
  a *= mix(.25, 1., cav); vec3 col = a * mix(vec3(.985, 1., 1.03), vec3(1.05, 1., .93), dust);
  diffuseColor.rgb = col; hallRough = clamp(mix(.34 + .42 * m.g + .12 * (m2.g - .5), .93, max(dust * .8, 1. - m.b * cav)) - .10 * wear, .22, 1.); hallRough = mix(hallRough, .42 + .25 * m.g, iron);
  bakedE = hallE(vL, N, M) * mix(.35, 1., cav) * mix(.75, 1., m.b); normal = normalize((viewMatrix * vec4(N, 0.)).xyz);
}`;
  const FLOOR = `
vec3 bakedE; float hallRough;
{
  vec2 p = vW.xz; float r = max(length(p), 1e-4); vec2 er = p / r, et = vec2(-er.y, er.x), dx = dFdx(p), dy = dFdy(p); float wr = abs(dot(er, dx)) + abs(dot(er, dy)), wt = abs(dot(et, dx)) + abs(dot(et, dy)), an = atan(p.y, p.x) / 6.2831853;
  int c = 0; for (int i = 1; i < 14; i++) if (r > RR[i]) c = i;
  float r0 = RR[c], r1 = RR[c + 1], ink = 0., nn = CNT[c], wa = max(wr, .0012); for (int i = 1; i < 14; i++) ink += KIND[i] * clamp((min(r + wa * .5, RR[i + 1]) - max(r - wa * .5, RR[i])) / wa, 0., 1.); float t = an * nn + float(c) * .37 + .5, k = mod(floor(t), nn), f = fract(t);
  float dA = min(f, 1. - f) / nn * 6.2831853 * r, dR = min(r - r0, r1 - r); vec2 h = h2(vec2(k + 3., float(c) * 7. + 1.)), g = h2(vec2(float(c) * 5. + 2., k + 11.));
  // each slab is its own cut of the scan: own place, own turn
  float ca = h.x < .5 ? 1. : -1.; mat2 R = mat2(er.x * ca, er.y * ca, -er.y * ca, er.x * ca); float am = (k + .5 - .5 - float(c) * .37) / nn * 6.2831853; vec2 e0 = vec2(cos(am), sin(am)) * ca; R = mat2(e0.x, -e0.y, e0.y, e0.x);
  vec2 su = (R * p) / 1.6 + h * 7., gx = (R * dx) / 1.6, gy = (R * dy) / 1.6; vec3 m = textureGrad(sM, su, gx, gy).rgb;
  vec4 fl = texture2D(fA, p / (2. * FR) + .5);
  #ifdef HALL_FINE
  vec3 m2 = texture2D(sM, p * .131 + .2).rgb;
  #else
  vec3 m2 = vec3(.5);
  #endif
  vec3 N = vec3(0., 1., 0.);
  #ifdef HALL_NORMAL
  vec3 nt = textureGrad(sN, su, gx, gy).xyz * 2. - 1.; vec2 nx = vec2(nt.x, nt.y) * mix(1.5, .8, fl.r); nx = nx * R; N = normalize(vec3(nx.x, nt.z, nx.y));
  #endif
  float rag = (m.r - .5) * .010 + (m2.g - .5) * .006, jw = .0022 + .002 * h.y + max(rag, 0.); float jA = nn > 1.5 ? 1. - smoothstep(jw, jw + max(.0025, wt), dA) : 0., jR = 1. - smoothstep(jw * .7, jw * .7 + max(.0025, wr), dR); jA *= min(1., 2.5 * jw / max(wt, 1e-5)); jR *= min(1., 2.5 * jw / max(wr, 1e-5));
  float bA = (nn > 1.5 ? 1. - smoothstep(0., .012, dA) : 0.) * smoothstep(.02, .004, wt), bR = (1. - smoothstep(0., .012, dR)) * smoothstep(.02, .004, wr); vec2 bev = et * bA * (f < .5 ? -1. : 1.) + er * bR * (r - r0 < r1 - r ? -1. : 1.);
  N = normalize(N + vec3(bev.x, 0., bev.y) * .45 * (1. - .5 * fl.r) + vec3(g.x - .5, 0., g.y - .5) * .012);
  // the meridian: a thin black line under the shaft's path, with marks, worn away in the middle
  float along = dot(p, MER), off = abs(dot(p, vec2(-MER.y, MER.x))), wo = abs(dot(vec2(-MER.y, MER.x), dx)) + abs(dot(vec2(-MER.y, MER.x), dy)); float inl = ink; float mer = 1. - smoothstep(.013, .013 + max(.002, wo), off + rag * .5); mer *= step(1.62, r) * step(r, 6.86);
  inl = max(inl, mer);
  float gone = smoothstep(.60, .74, m2.r * .6 + m.r * .5 + .18 * exp(-r * r / 9.)); inl *= 1. - .42 * gone;
  float joint = max(jA, jR), shade = (.60 + .80 * m.r) * (.80 + .40 * m2.r) * (.86 + .28 * h.y);
  float a = mix(.275 * shade, .042 * (.6 + .8 * m.r), inl); float cover = clamp(fl.r * 1.45 - .42 + (m.r - .5) * .7 + (1. - m.b) * .35 + (m2.r - .5) * .6, 0., 1.); cover *= mix(1., .38, inl);
  a = mix(a, .46 * (.86 + .28 * m2.r), cover * .80); a = mix(a, .045 + .10 * fl.r, joint * .92); a *= mix(1., .17 + .25 * m.r, fl.g * (1. - .35 * cover)); a *= mix(.72, 1., m.b);
  float edge = smoothstep(7.05, 7.4, r); a *= 1. - .35 * edge;
  diffuseColor.rgb = a * mix(mix(vec3(1.012, 1., .975), vec3(1.10, .98, .90), fl.g), vec3(1.02, 1., .965), cover);
  hallRough = clamp(mix(.70 - .30 * fl.b - .16 * inl + .25 * (m.g - .5), .97, cover * .85) - .15 * fl.g, .3, 1.);
  vec2 lu = LR.xy + (p / FR * .5 + .5) * LR.zw; bakedE = hallE(lu, N, vec3(0., 1., 0.)) * mix(1., .4, joint) * mix(.8, 1., m.b); normal = normalize((viewMatrix * vec4(N, 0.)).xyz);
}`;
  const ROBE_V = `attribute float aId; attribute vec4 aTan; uniform sampler2D shT; uniform float uT, uSway; varying vec2 vS; varying vec3 vW, vN0, vT0; varying float vTs; flat varying vec4 sA, sB, sC, sD, sE; flat varying vec4 vI;\n`;
  const ROBE_F = `varying vec2 vS; varying vec3 vW, vN0, vT0; varying float vTs; flat varying vec4 sA, sB, sC, sD, sE; flat varying vec4 vI; uniform sampler2D rN, sM;` + COMMON + `
vec2 shE(vec3 n) { return max(sA.xy + sA.zw * n.x + sB.xy * n.y + sB.zw * n.z + sC.xy * n.x * n.y + sC.zw * n.y * n.z + sD.xy * (3. * n.z * n.z - 1.) + sD.zw * n.x * n.z + sE.xy * (n.x * n.x - n.y * n.y), vec2(0.)); }`;
  const ROBE = `
vec3 bakedE; float hallRough = .92;
{
  vec3 N = normalize(vN0), T = normalize(vT0 - N * dot(vT0, N)), B = cross(N, T) * vTs; vec3 q = texture2D(rN, vS).xyz; vec2 xy = q.xy * 2. - 1.; xy *= 1.15; vec3 nt = vec3(xy, sqrt(max(1. - dot(xy, xy), .05))); if (!gl_FrontFacing) N = -N; N = pushN(N, T, B, nt);
  vec3 V = normalize(cameraPosition - vW); float ao = q.z, wv = texture2D(sM, vS * vec2(26., 13.)).r, bl = texture2D(sM, vS * vec2(3.1, 1.6) + vI.xy).r; float a = mix(.030 + .055 * vI.x * vI.x, .30 + .10 * vI.x, vI.y) * (.72 + .56 * wv) * (.65 + .7 * bl); a = mix(a, .22, .30 * smoothstep(.30, .0, vW.y - vI.w) * bl);
  diffuseColor.rgb = a * mix(vec3(1.), vec3(1.05, 1., .92), vI.y);
  vec3 E = hallMix(shE(N)); float fr = pow(1. - clamp(dot(N, V), 0., 1.), 3.); vec3 rim = hallMix(shE(normalize(N * .6 - V))) * fr * .35 * (.6 + .8 * wv);   // light caught in the nap of the wool at the edge
  float o = ao * (.55 + .45 * ao) * mix(.45, 1., smoothstep(0., .22, vW.y - vI.w)); bakedE = E * o; diffuseColor.rgb += 0.; bakedE += rim * ao / max(a, .05) * .06; normal = normalize((viewMatrix * vec4(N, 0.)).xyz); if (!gl_FrontFacing) bakedE *= .15;
}`;
  const base = (mat, U, V, v2, F, f2, defs) => {
    mat.defines = Object.assign(mat.defines || {}, defs); mat.userData.U = U;
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + V).replace('#include <project_vertex>', v2 + '\n#include <project_vertex>');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n').replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + F)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + f2).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness;')
        .replace('#include <lights_physical_fragment>', 'roughnessFactor = hallRough;\n#include <lights_physical_fragment>').replace('#include <lights_fragment_maps>', LIGHT);
    };
    mat.customProgramCacheKey = () => 'hall' + mat.name + JSON.stringify(mat.defines); return mat;
  };
  const LEVEL = { high: { HALL_SPEC: 1, HALL_FINE: 1, HALL_NORMAL: 1, crowd: 1 }, medium: { HALL_SPEC: 1, HALL_NORMAL: 1, crowd: .8 }, low: { crowd: .55 } };

  SB.Hall = {
    build(scene, { quality = 'high' } = {}) {
      const A = SB.assets, info = A.meta('hall.info'), LT = SB.LIGHTS, group = new THREE.Group(); group.name = 'hall';
      const V3 = (a = [0, 0, 0]) => new THREE.Vector3(...a), lum = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2], n1 = c => c.map(x => x / lum(c));
      const fill = () => opt('hallFill', 6) * LT.windows.radiance / info.radiance, bounce = () => opt('hallBounce', 1.25) * LT.key.candela / info.candela;
      // ---- environment: both light sets mixed once, half float, ready for three.js ----
      const em = A.meta('hall.env'), px = A.data('hall.env').px, buf = new Uint16Array(em.w * em.h * 4), hf = THREE.DataUtils.toHalfFloat, f0 = fill(), b0 = LT.key.candela / info.candela;
      for (let i = 0; i < em.w * em.h; i++) { const a = (2 ** (px[i * 2] / 65535 * 14 - 10) - 2 ** -10) * f0, b = (2 ** (px[i * 2 + 1] / 65535 * 14 - 10) - 2 ** -10) * b0; for (let k = 0; k < 3; k++) buf[i * 4 + k] = hf(Math.min(6e4, Math.max(0, a * em.tint[0][k] + b * em.tint[1][k]))); buf[i * 4 + 3] = hf(1); }
      const envMap = new THREE.DataTexture(buf, em.w, em.h, THREE.RGBAFormat, THREE.HalfFloatType); envMap.mapping = THREE.EquirectangularReflectionMapping; envMap.colorSpace = THREE.LinearSRGBColorSpace; envMap.minFilter = envMap.magFilter = THREE.LinearFilter; envMap.wrapS = THREE.RepeatWrapping; envMap.needsUpdate = true;
      // ---- shared uniforms ----
      const T = (n, o) => ({ value: A.texture(n, o) }), lmE = T('hall.lm', { aniso: 1 }), lmD = T('hall.ld', { aniso: 1 }); for (const t of [lmE, lmD]) { t.value.generateMipmaps = false; t.value.minFilter = THREE.LinearFilter; }
      const hallK = { value: new THREE.Vector2(f0, bounce()) }, tA = n1(LT.windows.color.map(c => c / lum(LT.windows.color) * .55 + .45)), tB = n1(em.tint[1].map((c, i) => c));
      const G0 = () => ({ lmE, lmD, hallK, tintA: { value: V3(tA) }, tintB: { value: V3(tB) }, specK: { value: .8 } }), blackM = T('hall.black_m', { repeat: true });
      const std = name => { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }); m.name = name; m.envMap = envMap; return m; };
      const wpos = 'vec4 hw = modelMatrix * vec4(transformed, 1.);';
      const stone = base(std('Stone'), Object.assign(G0(), { sN: T('hall.black_n', { repeat: true }), sM: blackM }), STONE_V, wpos + ' vW = hw.xyz; vS = uv; vL = uv1; vM = aM; vG = normal; vC = aC;', STONE_F, STONE, {});
      const k = LT.key.pos, kl = Math.hypot(k[0], k[2]), fx = n => n.map(x => x.toFixed(4)).join(', ');
      // rings of the floor: inner radius, black or pale, slabs in the ring
      const rings = [[0, 0, 8], [1.47, 1, 1], [1.50, 0, 1], [1.58, 1, 1], [1.62, 0, 10], [2.62, 0, 16], [3.62, 1, 20], [3.86, 0, 1], [3.94, 1, 1], [3.965, 0, 24], [4.85, 0, 30], [5.70, 1, 1], [5.73, 0, 34], [6.86, 1, 36], [7.7, 1, 36]];
      const fdef = `\nconst float RR[15] = float[15](${fx(rings.map(r => r[0]))}); const float KIND[15] = float[15](${fx(rings.map(r => r[1]))}); const float CNT[15] = float[15](${fx(rings.map(r => r[2]))}); const float FR = ${info.fr.toFixed(4)}; const vec4 LR = vec4(${fx(info.floorRect)}); const vec2 MER = vec2(${fx([k[0] / kl, k[2] / kl])}); uniform sampler2D sN, sM, fA; varying vec3 vW;`;
      const floorM = base(std('Floor'), Object.assign(G0(), { sN: T('hall.pale_n', { repeat: true }), sM: T('hall.pale_m', { repeat: true }), fA: T('hall.floor', { aniso: 16 }) }), 'varying vec3 vW;\n', wpos + ' vW = hw.xyz;', fdef + COMMON, FLOOR, {});
      // ---- the stone, six wedges of three bays ----
      const mats = [stone, floorM], turnInto = (out, name, a, du) => {
        const g = A.mesh(name), P = g.attributes.position, N = g.attributes.normal, M = g.attributes.tangent, U = g.attributes.uv, L = g.attributes.uv1, C = g.attributes.color, c = Math.cos(a), s = Math.sin(a), o = out.p.length / 3;
        for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), nx = N.getX(i), nz = N.getZ(i), mx = M.getX(i), mz = M.getZ(i); out.p.push(x * c - z * s, P.getY(i), x * s + z * c); out.n.push(nx * c - nz * s, N.getY(i), nx * s + nz * c); out.m.push(mx * c - mz * s, M.getY(i), mx * s + mz * c); out.u.push((U.getX(i) - .5) * 48, (U.getY(i) - .5) * 48); out.l.push(L.getX(i) + du, L.getY(i)); out.c.push(C.getX(i), C.getY(i), C.getZ(i), C.getW(i)); }
        const I = g.index; for (let i = 0; i < I.count; i++) out.i.push(I.getX(i) + o);
      }, fresh = () => ({ p: [], n: [], m: [], u: [], l: [], c: [], i: [] }), finish = (o, name) => {
        const g = new THREE.BufferGeometry(), at = (n, a, k2, Ty = Float32Array, norm) => g.setAttribute(n, new THREE.BufferAttribute(norm ? Ty.from(a, x => Math.round(x * norm)) : new Ty(a), k2, !!norm)); at('position', o.p, 3); at('normal', o.n, 3, Int16Array, 32767); at('aM', o.m, 3, Int16Array, 32767); at('uv', o.u, 2); at('uv1', o.l, 2); at('aC', o.c, 4, Uint8Array, 255);
        g.setIndex(new THREE.BufferAttribute(o.p.length / 3 > 65535 ? new Uint32Array(o.i) : new Uint16Array(o.i), 1)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, stone); m.name = name; m.matrixAutoUpdate = false; group.add(m); return m;
      }, DA = TAU / 18, seen = { win: 0, blind: 0, door: 0 };
      for (let w = 0; w < 6; w++) { const o = fresh(); for (let j = w * 3; j < w * 3 + 3; j++) { const kd = info.bays[j], a = info.a0 + j * DA; turnInto(o, 'hall.' + kd + (kd === 'door' ? 0 : seen[kd]++ % 3), a, j * info.cw); turnInto(o, 'hall.pier' + (j * 5 % 3), a + DA / 2, j * info.cw); } finish(o, 'hall.wedge' + w); }
      { const o = fresh(); turnInto(o, 'hall.vault', 0, 0); finish(o, 'hall.vault'); }
      const disc = new THREE.Mesh(new THREE.CircleGeometry(info.fr, 96).rotateX(-Math.PI / 2), floorM); disc.receiveShadow = true; disc.name = 'hall.floor'; disc.matrixAutoUpdate = false; group.add(disc);
      // A lit material with only emission, not an unlit one: render.js encodes the values of lit materials only.
      // ---- glass: bright sky behind old panes held by iron bars; the disc of sky above the oculus ----
      {
        const p = [], u = [], ix = [], Wd = LT.windows, quad = (c, t, up) => { const o = p.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(c[0] + t[0] * a + up[0] * b, c[1] + t[1] * a + up[1] * b, c[2] + t[2] * a + up[2] * b); u.push(a, b); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3); };
        for (let i = 0; i < Wd.count; i++) { const a = Wd.start + i / Wd.count * TAU; quad([Math.cos(a) * Wd.radius, Wd.y, Math.sin(a) * Wd.radius], [-Math.sin(a) * Wd.w / 2, 0, Math.cos(a) * Wd.w / 2], [0, Wd.h / 2, 0]); }
        const y = LT.oculus.y + 1.55, q = y / k[1]; quad([k[0] * q, y, k[2] * q], [LT.oculus.radius * 1.03, 0, 0], [0, 0, LT.oculus.radius * 1.03]);
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.MeshStandardMaterial({ color: 0, roughness: 1, emissive: new THREE.Color(...Wd.color.map(c => (c / lum(Wd.color) * .5 + .5) * opt('hallGlass', 1.75))), side: THREE.DoubleSide, fog: false }); m.envMap = envMap; m.envMapIntensity = 0; m.customProgramCacheKey = () => 'hallGlass'; m.name = 'Glass';
        m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG; varying float vH;').replace('#include <project_vertex>', 'vG = uv; vH = position.y;\n#include <project_vertex>'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vG; varying float vH;').replace('#include <emissivemap_fragment>', `
if (vH < 12.) { float v = vG.y * .5 + .5, cell = v * 9., f = abs(fract(cell) - .5), w = fwidth(cell), wx = fwidth(vG.x), pane = fract(sin(floor(cell) * 12.7) * 437.5), cloud = .5 + .5 * sin(vH * 2.3 + vG.x * 1.7 + sin(vH * 5.1)); float bar = max(smoothstep(.472 - w, .472 + w, f), 1. - smoothstep(.075 - wx, .075 + wx, abs(vG.x))); totalEmissiveRadiance *= mix(.42, 1.06, smoothstep(0., .9, v)) * (.82 + .18 * cloud) * (.86 + .2 * pane) * (1. - .55 * smoothstep(.55, 1., abs(vG.x))) * (1. - .93 * bar); } else if (dot(vG, vG) > 1.) discard;`); };
        const w = new THREE.Mesh(g, m); w.name = 'hall.glass'; w.matrixAutoUpdate = false; group.add(w);
      }
      // ---- witnesses: one probe each (order 2 harmonics of the baked light), culled one by one ----
      const cd = A.data('hall.crowd'), n = cd.pos.length / 11, F = new Float32Array(6 * n * 4); for (let i = 0; i < n; i++) { for (let c = 0; c < 9; c++) for (let s = 0; s < 2; s++) F[i * 24 + c * 2 + s] = cd.sh[(i * 9 + c) * 2 + s]; F.set([cd.pos[i * 11 + 8], cd.pos[i * 11 + 9], cd.pos[i * 11 + 10], cd.pos[i * 11 + 1]], i * 24 + 20); }
      const shT = new THREE.DataTexture(F, 6, n, THREE.RGBAFormat, THREE.FloatType); shT.needsUpdate = true;
      const robeU = Object.assign(G0(), { shT: { value: shT }, uT: { value: 0 }, uSway: { value: 1 }, rN: T('hall.robes'), sM: blackM }), robe = std('Robe'); robe.side = THREE.DoubleSide;
      base(robe, robeU, ROBE_V, `int id = int(aId + .5); sA = texelFetch(shT, ivec2(0, id), 0); sB = texelFetch(shT, ivec2(1, id), 0); sC = texelFetch(shT, ivec2(2, id), 0); sD = texelFetch(shT, ivec2(3, id), 0); sE = texelFetch(shT, ivec2(4, id), 0); vI = texelFetch(shT, ivec2(5, id), 0);
float hh = position.y * position.y * .33; transformed.x += hh * uSway * (.0045 * sin(uT * .61 + vI.z) + .002 * sin(uT * 1.37 + vI.z * 3.)); transformed.z += hh * uSway * (.004 * sin(uT * .47 + vI.z * 2.) + .0022 * sin(uT * 1.9 + vI.z));
vec4 hw = modelMatrix * instanceMatrix * vec4(transformed, 1.); vW = hw.xyz; mat3 hi = mat3(instanceMatrix); vN0 = hi * normal; vT0 = hi * aTan.xyz; vTs = aTan.w; vS = uv;`, ROBE_F, ROBE, {}); mats.push(robe);
      const kinds = [], who = [], M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = V3([0, 1, 0]), S = V3(), O = V3();
      for (let s = 0; s < info.robes; s++) for (const flip of [0, 1]) {
        const g0 = A.mesh('hall.robe' + s), g = new THREE.BufferGeometry(), neg = (a, k2) => { const o = new Float32Array(a.count * k2); for (let i = 0; i < a.count; i++) for (let c = 0; c < k2; c++) o[i * k2 + c] = a.getComponent(i, c) * (flip && (c === 0 || c === 3) ? -1 : 1); return new THREE.BufferAttribute(o, k2); }, P = g0.attributes;
        g.setAttribute('position', neg(P.position, 3)); g.setAttribute('normal', neg(P.normal, 3)); g.setAttribute('aTan', neg(P.tangent, 4)); g.setAttribute('uv', P.uv); const ix = Array.from(g0.index.array); if (flip) for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; g.setIndex(ix);
        const ids = []; for (let i = 0; i < n; i++) if (cd.pos[i * 11 + 6] === s && cd.pos[i * 11 + 7] === flip) ids.push(i); if (!ids.length) continue;
        const me = new THREE.InstancedMesh(g, robe, ids.length); g.setAttribute('aId', new THREE.InstancedBufferAttribute(new Float32Array(ids.length), 1)); me.frustumCulled = false; me.name = 'hall.robe' + s + (flip ? 'm' : ''); group.add(me); const kd = { me, ids: [], key: -1 };
        for (const i of ids) { const d = cd.pos.subarray(i * 11, i * 11 + 11); M4.compose(O.set(d[0], d[1], d[2]), Q.setFromAxisAngle(Y, d[3]), S.set(d[5], d[4], d[5])); kd.ids.push({ i, m: M4.clone(), c: V3([d[0], d[1] + .95 * d[4], d[2]]), rank: (i * 37 % n) / n }); } kinds.push(kd);
      }
      scene.add(group); let share = 1; const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(V3(), 1.12);
      const api = {
        group, envMap,
        /** t: seconds of game time. Moves the light like slow cloud, sways the crowd, drops witnesses out of view or in the lens. */
        update(t, dt, camera) {
          const cl = 1 + .045 * Math.sin(t * .13) + .03 * Math.sin(t * .31 + 1.7); hallK.value.set(fill() * cl, bounce()); robeU.uT.value = t; robeU.uSway.value = opt('hallSway', 1);
          if (!camera) return; fr.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
          for (const kd of kinds) { let c = 0, key = 0; const a = kd.me.geometry.attributes.aId; for (let q = 0; q < kd.ids.length; q++) { const w = kd.ids[q]; if (w.rank > share) continue; sph.center.copy(w.c); if (!fr.intersectsSphere(sph)) continue; const x = w.c.x - camera.position.x, z = w.c.z - camera.position.z; if (x * x + z * z < 1.9) continue; w.m.toArray(kd.me.instanceMatrix.array, c * 16); a.array[c++] = w.i; key = (key * 131 + w.i + 1) % 1e9; }
            if (key !== kd.key) { kd.key = key; kd.me.count = c; kd.me.visible = c > 0; kd.me.instanceMatrix.needsUpdate = true; a.needsUpdate = true; } }
        },
        setQuality(q) { const L = LEVEL[q] || LEVEL.high; share = L.crowd; for (const m of mats) { for (const d of ['HALL_SPEC', 'HALL_FINE', 'HALL_NORMAL']) if (L[d]) m.defines[d] = 1; else delete m.defines[d]; m.needsUpdate = true; } },
      };
      api.setQuality(quality); return api;
    },
  };
})();
