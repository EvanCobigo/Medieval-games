// PROTOTYPE - NOT FOR PRODUCTION
// The picture: the lamps, the shadows, the dust in the light, and everything a film camera and a film
// print add. SB.Render.create(canvas, { quality }) -> { scene, camera, draw(frame), resize(w, h),
// setQuality(q), setEnvironment(tex), stats }.
//
// One frame, in order (names of the functions below in brackets):
//   shadow maps of the key and the back lamp -> geometry pass: depth, normals, speed of every point (pre)
//   -> closeness of surfaces, which dims only the soft light (ao) -> picture in linear HDR with 4 samples a
//   pixel (main) -> one sample (decode) -> marks on the floor -> haze and the dusty shaft of light (haze)
//   -> focus (dofA, dofB, dofC) -> motion blur (tile, near, move) -> effects in the air on a layer of their
//   own (air) -> glow of real highlights (bright, down, up) -> film: tone curve, colour, grain (print).
// All textures are allocated once at the largest size; a frame uses their lower left part (uS), so the
// resolution can follow the speed of the machine without reallocating anything.
//
// The agreement with the effects (fx.js):
//   solid things (debris too) are ordinary meshes; userData.blur = true gives them motion blur and the back light.
//   userData.fx = 'floor' (or any other see-through material): drawn after the solid picture in linear HDR,
//     tested against its depth, before haze, focus and motion blur. Any blend mode.
//   userData.fx = 'air': drawn last into a separate premultiplied layer that starts as 0,0,0,0, laid over the
//     finished picture before glow and tone curve. Blend (ONE, ONE_MINUS_SRC_ALPHA); no blend that reads the picture.
//     No depth buffer is attached: test in the shader. scene.userData.air = { layer: 1, color, depth, px, scale }:
//     uv = gl_FragCoord.xy * px, or (ndc * .5 + .5) * scale for a projected point, at most scale - px.
//     color = the solid picture with focus and motion blur, linear HDR; depth = ordinary perspective depth in .r.
//     Read .color and .depth anew each frame.
//   scene.userData.dof = { focus, K }: blur diameter in pixels = K * |1 - focus / z|; K is 0 when there is no focus blur.
'use strict';
window.SB = window.SB || {};
(() => {
const T = THREE, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const knob = (name, d) => (typeof tune !== 'undefined' && typeof CONFIG !== 'undefined' && CONFIG[name] && Number.isFinite(tune[name]) ? tune[name] : d);
const BLUE_NOISE = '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';

// pixels: most pixels of the picture; buffer: of the canvas; msaa: samples; key/back: shadow map sizes; search/pcf: shadow
// taps; ao: directions, steps; shaft: steps along a ray; dof, move: taps of focus and motion blur, 0 is off
const LEVELS = {
  high:   { pixels: 2.10e6, buffer: 3.7e6, msaa: 4, key: 2048, back: 1024, search: 10, pcf: 18, ao: [2, 5], shaft: 28, dof: 34, move: 12, bloom: 5 },
  medium: { pixels: 1.30e6, buffer: 2.1e6, msaa: 4, key: 1536, back: 1024, search: 8, pcf: 12, ao: [2, 3], shaft: 20, dof: 20, move: 10, bloom: 5 },
  low:    { pixels: 0.62e6, buffer: 1.3e6, msaa: 2, key: 1024, back: 0, search: 6, pcf: 8, ao: [1, 4], shaft: 12, dof: 0, move: 6, bloom: 4 },
  cheap:  { pixels: 0.62e6, buffer: 0.62e6, msaa: 0, key: 1024, back: 0, search: 4, pcf: 5, ao: null, shaft: 8, dof: 0, move: 0, bloom: 3 }, // software rendering in tests
};
const SCALES = [1, 0.93, 0.86, 0.8, 0.74, 0.68, 0.62]; // steps of the moving resolution
const AIR = 1, FLOOR = 2; // layers: 0 solid things, 1 effects in the air, 2 marks on the floor and other see-through things

// ---- GLSL shared by the full-screen passes -----------------------------------------------------------
const HEAD = `precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DShadow;
uniform vec2 uPx, uS, uOff; uniform vec4 uCam; // one pixel of the target in uv; the part of the textures in use; sideways shift of the lens; tan of the half angles, near, far
#define UV (gl_FragCoord.xy * uPx)
#define PI 3.14159265359
float viewZ(float d) { return uCam.z * uCam.w / (uCam.w - d * (uCam.w - uCam.z)); } // metres in front of the lens
vec3 viewPos(vec2 uv, float z) { return vec3((uv / uS * 2. - 1. + uOff) * uCam.xy * z, -z); }
vec2 octE(vec3 n) { n /= abs(n.x) + abs(n.y) + abs(n.z); vec2 s = vec2(n.x >= 0. ? 1. : -1., n.y >= 0. ? 1. : -1.); return n.z >= 0. ? n.xy : (1. - abs(n.yx)) * s; }
vec3 octD(vec2 e) { vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); float t = max(-n.z, 0.); n.x += n.x >= 0. ? -t : t; n.y += n.y >= 0. ? -t : t; return normalize(n); }
float luma(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
`;
const FSV = 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }';

// ---- Lamps in every lit material: three's own shader pieces, with ours in their place -------------------
// Two spot lamps cast shadows: 0 the key, 1 the back lamp. Radius -1 marks the key: soft where the thing in
// the way is far from the surface, sharp where it touches.
const SHADOW_PARS = `
#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		uniform sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		struct SpotLightShadow { float shadowIntensity; float shadowBias; float shadowNormalBias; float shadowRadius; vec2 shadowMapSize; };
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	vec3 sbGeoN = vec3( 0., 0., 1. );
	vec2 sbVogel( int i, float n, float phi ) { float r = sqrt( ( float( i ) + .5 ) / n ), a = float( i ) * 2.39996323 + phi; return vec2( cos( a ), sin( a ) ) * r; }
	float sbNoise( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( .06711056, .00583715 ) ) ) ); }
	#ifdef SB_ON
	float sbKeyShadow( sampler2DShadow map, vec4 c ) {
		vec3 p = c.xyz / c.w; if ( p.x < .002 || p.x > .998 || p.y < .002 || p.y > .998 || p.z > 1. ) return 1.;
		float w = c.w, K = sbKeyA.x, A = sbKeyA.y; vec3 n = mat3( sbKeyV ) * ( sbGeoN * mat3( viewMatrix ) ); // surface normal as the lamp sees it
		vec2 ab = p.xy * sbKeyW.xy + sbKeyW.zw; float d = w * ( n.x * ab.x + n.y * ab.y - n.z );
		vec2 grad = -K * n.xy * sbKeyW.xy / min( d, -.2 * w );                  // how depth changes across the map if the surface goes on flat
		float tex = sbKeyW.x * sbKeyB.z * w, slope = clamp( length( n.xy ) / max( -n.z, .15 ), 0., 6. );
		float bias = K / ( w * w ) * ( .0012 + tex * ( .7 + .6 * slope ) );
		float phi = ( sbNoise( gl_FragCoord.xy + sbKeyB.w * 5.588238 ) ) * 6.2831853;
		float R = sbKeyA.z, H = min( 2.3, w - sbKeyA.w - .1 ); vec2 rs = R * H / ( ( w - H ) * w ) / sbKeyW.xy; float sum = 0., cnt = 0.; int ns = int( sbKeyB.x ), np = int( sbKeyB.y );
		for ( int i = 0; i < ns; i ++ ) { vec2 o = sbVogel( i, sbKeyB.x, phi ) * rs; float b = texture2D( sbBlk, p.xy + o ).r + 10., wr = K / ( A - p.z - dot( grad, o ) ); if ( b < wr - .015 - .3 * length( o ) * sbKeyW.x * w ) { sum += b; cnt += 1.; } }
		float pr = 0.; if ( cnt > 0. ) { float wb = sum / cnt; pr = R * ( w - wb ) / ( wb * w ) / sbKeyW.x; }
		float rmin = 1.4 * sbKeyB.z, r = max( pr, rmin ), take = cnt > 0. ? clamp( r / sbKeyB.z * .9, 6., sbKeyB.y ) : 5.; int nt = int( take ); take = float( nt ); float s = 0.;
		for ( int i = 0; i < nt; i ++ ) { vec2 o = sbVogel( i, take, phi ) * r; s += texture( map, vec3( p.xy + o, p.z + dot( grad, o ) - bias - K / ( w * w ) * min( length( o ) * sbKeyW.x * w * ( .15 + .3 * slope ), .025 ) ) ); }
		return mix( 1., s / take, cnt > 0. ? min( 1., .25 + cnt / sbKeyB.x * 4. ) : 1. ); // a thing only one or two rays met hardly shades: no specks
	}
	#endif
	float getShadow( sampler2DShadow map, vec2 size, float strength, float bias, float radius, vec4 c ) {
		#ifdef SB_ON
		if ( radius < 0. ) return sbKeyShadow( map, c );
		#endif
		vec3 p = c.xyz / c.w; p.z += bias; if ( p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1. || p.z > 1. ) return 1.;
		float phi = sbNoise( gl_FragCoord.xy ) * 6.2831853, s = 0.; for ( int i = 0; i < 6; i ++ ) s += texture( map, vec3( p.xy + sbVogel( i, 6., phi ) * radius / size, p.z ) );
		return mix( 1., s / 6., strength );
	}
#endif
`;
function patchChunks() {
  const C = T.ShaderChunk; if (C.sbDone) return; C.sbDone = '1';
  C.shadowmap_pars_fragment = SHADOW_PARS;
  let L = C.lights_fragment_begin; const at = L.indexOf('spotLight = spotLights[ i ];'), re = L.indexOf('RE_Direct(', at);
  L = L.slice(0, re) + `
		#if defined( SB_ON ) && UNROLLED_LOOP_INDEX == 1
		directLight.color *= sbBack;
		#endif
		` + L.slice(re);
  L = L.replace('IncidentLight directLight;', `IncidentLight directLight;
#if defined( USE_SHADOWMAP ) && defined( SB_ON )
	sbGeoN = nonPerturbedNormal;
#endif`);
  C.lights_fragment_begin = L + `
#if defined( SB_BODY ) && defined( RE_IndirectDiffuse )
	irradiance += sbFill * ( .5 + .5 * dot( geometryNormal, sbFillDir ) );
#endif`;
  C.aomap_fragment += `
#ifdef SB_ON
	if ( sbAoOn > .5 ) {
		vec2 hp = gl_FragCoord.xy * .5 - .5, hf = fract( hp ); ivec2 hb = ivec2( floor( hp ) ); float hs = 0., hw = 0.;
		for ( int k = 0; k < 4; k ++ ) { ivec2 d = ivec2( k & 1, k >> 1 ); vec2 q = texelFetch( sbAo, clamp( hb + d, ivec2( 0 ), sbAoMax ), 0 ).rg, a = mix( 1. - hf, hf, vec2( d ) ); float w = ( a.x * a.y + .002 ) / ( .004 + abs( q.g - vViewPosition.z ) ); hs += q.r * w; hw += w; }
		float ao = hs / hw; vec3 alb = diffuseColor.rgb, m = max( vec3( ao ), ( ( ( 2.0404 * alb - .3324 ) * ao - 4.7951 * alb + .6417 ) * ao + 2.7552 * alb + .6903 ) * ao ); // light that bounces about in a pale fold
		reflectedLight.indirectDiffuse *= m; reflectedLight.directDiffuse *= mix( 1., ao, .22 );
		#ifdef STANDARD
		float so = clamp( pow( saturate( dot( geometryNormal, geometryViewDir ) ) + ao, exp2( -16. * material.roughness - 1. ) ) - 1. + ao, 0., 1. ); reflectedLight.indirectSpecular *= so;
		#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect *= so;
		#endif
		#ifdef USE_SHEEN
		sheenSpecularIndirect *= ao;
		#endif
		#endif
	}
#endif`;
  C.opaque_fragment += `
#ifdef SB_ON
	if ( sbEnc > .5 ) { gl_FragColor.rgb = clamp( gl_FragColor.rgb, 0., 4000. ); gl_FragColor.rgb /= 1. + max( gl_FragColor.r, max( gl_FragColor.g, gl_FragColor.b ) ); }
#endif`;
}
const MAT_HEAD = `#define SB_ON
uniform float sbEnc, sbAoOn; uniform highp sampler2D sbAo; uniform ivec2 sbAoMax; uniform vec3 sbBack, sbFill, sbFillDir; uniform sampler2D sbBlk; uniform vec4 sbKeyA, sbKeyB, sbKeyW; uniform mat4 sbKeyV;
`;

// ---- The geometry pass: depth, normal and how far each point moves while the shutter is open ---------------
const PRE_V = `
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform mat4 sbPrevVP, sbPrevModel; uniform float sbHist;
varying vec3 vN; varying vec4 vNow, vWas;
#ifdef SB_ALPHA
varying vec2 vAu; uniform mat3 sbMapT;
#endif
#ifdef SB_PREVPOS
attribute vec3 prevPosition;
#endif
#if defined( USE_SKINNING ) && defined( SB_MOVES )
uniform highp sampler2D sbPrevBones;
mat4 sbBone( const in float i ) { int size = textureSize( sbPrevBones, 0 ).x, j = int( i ) * 4, x = j % size, y = j / size; return mat4( texelFetch( sbPrevBones, ivec2( x, y ), 0 ), texelFetch( sbPrevBones, ivec2( x + 1, y ), 0 ), texelFetch( sbPrevBones, ivec2( x + 2, y ), 0 ), texelFetch( sbPrevBones, ivec2( x + 3, y ), 0 ) ); }
#endif
void main() {
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	vN = transformedNormal;
	#include <begin_vertex>
	#include <morphtarget_vertex>
	vec3 rest = transformed;
	#include <skinning_vertex>
	#include <project_vertex>
	vNow = gl_Position;
	#ifdef SB_ALPHA
	vAu = ( sbMapT * vec3( uv, 1. ) ).xy;
	#endif
	vec4 q = vec4( transformed, 1. );
	#ifdef USE_INSTANCING
	q = instanceMatrix * q;
	#endif
	q = modelMatrix * q;
	#ifdef SB_MOVES
	if ( sbHist > .5 ) {
		#ifdef SB_PREVPOS
		rest = prevPosition;
		#endif
		#ifdef USE_SKINNING
		vec4 sv = bindMatrix * vec4( rest, 1. ), sk = sbBone( skinIndex.x ) * sv * skinWeight.x; sk += sbBone( skinIndex.y ) * sv * skinWeight.y; sk += sbBone( skinIndex.z ) * sv * skinWeight.z; sk += sbBone( skinIndex.w ) * sv * skinWeight.w;
		rest = ( bindMatrixInverse * sk ).xyz;
		#endif
		q = vec4( rest, 1. );
		#ifdef USE_INSTANCING
		q = instanceMatrix * q;
		#endif
		q = sbPrevModel * q;
	}
	#endif
	vWas = sbPrevVP * q;
}`;
const PRE_F = `
varying vec3 vN; varying vec4 vNow, vWas; uniform float sbShut;
#ifdef SB_ALPHA
varying vec2 vAu; uniform sampler2D sbMap; uniform float sbCut;
#endif
void main() {
	#ifdef SB_ALPHA
	if ( texture2D( sbMap, vAu ).a < sbCut ) discard;
	#endif
	vec3 n = normalize( vN ) * ( gl_FrontFacing ? 1. : -1. ); n /= abs( n.x ) + abs( n.y ) + abs( n.z );
	vec2 e = n.z >= 0. ? n.xy : ( 1. - abs( n.yx ) ) * vec2( n.x >= 0. ? 1. : -1., n.y >= 0. ? 1. : -1. );
	vec2 v = ( vNow.xy / vNow.w - vWas.xy / max( vWas.w, .001 ) ) * .5 * sbShut;
	gl_FragColor = vec4( v, e );
}`;

// ---- Full-screen passes --------------------------------------------------------------------------------
const FS = {};
// Closest thing to the lamp in each 4 x 4 block of the key's shadow map, in metres from the lamp minus 10.
FS.block = `uniform sampler2D tRaw; uniform vec4 sbKeyA; uniform float uN; out vec4 o; void main() { ivec2 p = ivec2(gl_FragCoord.xy) * 4; float m = 1.; for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) m = min(m, texelFetch(tRaw, p + ivec2(x, y), 0).r); o = vec4(sbKeyA.x / (sbKeyA.y - m) - 10., 0., 0., 1.); }`;
// Half size: normal and distance (split in a coarse and a fine part so half floats keep millimetres).
FS.geo = `uniform sampler2D tDepth, tPre; out vec4 o; void main() { ivec2 q = ivec2(gl_FragCoord.xy), p = q * 2; float a = texelFetch(tDepth, p, 0).r, b = texelFetch(tDepth, p + ivec2(1, 0), 0).r, c = texelFetch(tDepth, p + ivec2(0, 1), 0).r, d = texelFetch(tDepth, p + ivec2(1), 0).r;
  bool near = ((q.x + q.y) & 1) == 0; float m = near ? min(min(a, b), min(c, d)) : max(max(a, b), max(c, d)); ivec2 k = m == a ? ivec2(0) : m == b ? ivec2(1, 0) : m == c ? ivec2(0, 1) : ivec2(1);
  float z = min(viewZ(m), 60.), h = floor(z * 32.) / 32.; o = vec4(texelFetch(tPre, p + k, 0).zw, h, z - h); }`;
// Light scattered towards the lens by dust in the key's cone, with the bodies' shadows in it.
FS.shaft = `uniform sampler2D tGeo, tBn; uniform sampler2DShadow tKey; uniform sampler3D tDust; uniform mat4 uCamW, uKeyM; uniform vec3 uKeyP, uKeyD; uniform vec4 uCone, uDust; uniform float uFrame; out vec4 o;
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy); vec4 g = texelFetch(tGeo, ip * 2 + ivec2(ip.y & 1, ip.x & 1), 0); float z = g.z + g.w; vec3 vp = viewPos(UV, 1.); float len = length(vp); vec3 rd = mat3(uCamW) * (vp / len), ro = uCamW[3].xyz; float t0 = 0., t1 = min(z * len, 18.);
  o = vec4(0., z, 0., 1.); vec3 co = ro - uKeyP; float c2 = uCone.x * uCone.x, a1 = dot(rd, uKeyD), b1 = dot(co, uKeyD), A = a1 * a1 - c2, B = a1 * b1 - c2 * dot(rd, co), C = b1 * b1 - c2 * dot(co, co), D = B * B - A * C;
  if (abs(A) < 1e-5) A = -1e-5; if (D <= 0.) { if (C < 0. || b1 < 0.) return; } else { float q = sqrt(D), ta = (-B - q) / A, tb = (-B + q) / A, lo = min(ta, tb), hi = max(ta, tb); if (A < 0.) { t0 = max(lo, 0.); t1 = min(hi, t1); } else if (C > 0. && b1 > 0.) { t1 = min(t1, lo > 0. ? lo : hi > 0. ? hi : t1); } else t0 = max(hi, 0.); }
  if (t1 <= t0) return; int n = int(uCone.w); float dt = (t1 - t0) / uCone.w, j = fract(texelFetch(tBn, ip & 63, 0).r + uFrame * .61803399), s = 0., gg = uDust.y, cs = -dot(rd, uKeyD), ph = mix(.0796, .0796 * (1. - gg * gg) / pow(max(1. + gg * gg - 2. * gg * cs, 1e-3), 1.5), .75);
  for (int i = 0; i < n; i++) {
    vec3 p = ro + rd * (t0 + (float(i) + j) * dt), l = p - uKeyP; float d2 = dot(l, l), ca = dot(l, uKeyD) / sqrt(d2), at = smoothstep(uCone.x, uCone.y, ca); if (at <= 0.) continue;
    vec4 q = uKeyM * vec4(p, 1.); q.xyz /= q.w; float vis = 1.; if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1. && q.z < 1.) vis = texture(tKey, q.xyz);
    float den = texture(tDust, p * .19 + vec3(.011, -.017, .007) * uDust.z).r * .65 + texture(tDust, p * .53 + vec3(-.021, -.034, .013) * uDust.z).r * .35; den = mix(1., smoothstep(.22, .85, den) * 2., uDust.w) * (.75 + .25 * smoothstep(0., 2.5, 2.6 - p.y));
    s += at / d2 * vis * den;
  }
  o.r = s * dt * ph * uCone.z * uDust.x;
}`;
// How open each point is to the light around it: two or fewer slices through the hemisphere, looking for the
// horizon on both sides; plus the soft dark patch that feet, legs and trunk leave on the floor.
FS.ao = `uniform sampler2D tGeo, tBn; uniform vec4 uAo; uniform vec3 uUp; uniform float uEyeY, uFrame; uniform vec4 uLimb[28]; uniform int uLimbs; out vec4 o;
vec3 at(ivec2 p) { vec4 g = texelFetch(tGeo, p, 0); return viewPos((vec2(p) + .5) * uPx, g.z + g.w); }
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy), hi = ivec2(uS / uPx + .5) - 1; vec4 g = texelFetch(tGeo, ip, 0); float z = g.z + g.w; o = vec4(1., z, 0., 1.); if (z > 40.) return;
  vec3 P = viewPos(UV, z), V = normalize(-P), N = octD(g.xy); float rpx = min(uAo.x / z * .5 * (uS.y / uPx.y) / uCam.y, 96.), vis = 0.; vec2 n2 = texelFetch(tBn, ip & 63, 0).rg; n2 = fract(n2 + uFrame * vec2(.754877, .569840)); int S = int(uAo.y), M = int(uAo.z); P += N * .002 * z;
  if (rpx < 2.) vis = 1.; else { for (int s = 0; s < S; s++) {
    float phi = PI * (float(s) + n2.x) / uAo.y; vec2 dir = vec2(cos(phi), sin(phi)); vec3 dv = vec3(dir, 0.), od = dv - V * dot(dv, V), ax = normalize(cross(od, V)), pn = N - ax * dot(N, ax); float len = max(length(pn), 1e-4), cn = clamp(dot(pn, V) / len, 0., 1.), n = sign(dot(od, pn)) * acos(cn), l0 = cos(n + PI * .5), l1 = cos(n - PI * .5), h0 = l0, h1 = l1;
    for (int j = 0; j < M; j++) { float t = (float(j) + n2.y) / uAo.z; t = pow(t, 1.7); ivec2 d = ivec2(round(dir * max(t * rpx, 1.4 + float(j)))); vec3 a = at(clamp(ip + d, ivec2(0), hi)) - P, b = at(clamp(ip - d, ivec2(0), hi)) - P; float la = length(a), lb = length(b); h0 = max(h0, mix(l0, dot(a, V) / max(la, 1e-4), clamp(1.6 - 1.6 * la / uAo.x, 0., 1.))); h1 = max(h1, mix(l1, dot(b, V) / max(lb, 1e-4), clamp(1.6 - 1.6 * lb / uAo.x, 0., 1.))); }
    float a0 = -acos(clamp(h1, -1., 1.)), a1 = acos(clamp(h0, -1., 1.)); vis += len * ((cn + 2. * a0 * sin(n) - cos(2. * a0 - n)) + (cn + 2. * a1 * sin(n) - cos(2. * a1 - n))) * .25; } vis /= uAo.y; }
  float y = dot(P, uUp) + uEyeY; if (y < .06 && dot(N, uUp) > .7) { float c = 1.; for (int i = 0; i < uLimbs; i++) { vec4 A = uLimb[i * 2], B = uLimb[i * 2 + 1]; vec3 ab = B.xyz - A.xyz, d = A.xyz + ab * clamp(dot(P - A.xyz, ab) / max(dot(ab, ab), 1e-5), 0., 1.) - P; float l2 = dot(d, d) + 1e-4; c *= 1. - clamp(dot(N, d) / sqrt(l2) * A.w * (A.w + .5 * length(ab)) / l2, 0., .92); } vis = min(vis, mix(vis, 1., .5)) * mix(1., c, smoothstep(.06, .03, y)); }
  o.r = clamp(mix(1., pow(clamp(vis, 0., 1.), 1.25), uAo.w), 0., 1.);
}`;
// Focus. Blur radius in half-size pixels, + behind the sharp zone, - in front of it.
const COC = `uniform vec4 uFoc; float coc(float z) { return z > uFoc.y ? uFoc.z * (1. - uFoc.y / z) : z < uFoc.x ? -uFoc.z * (uFoc.x / z - 1.) : 0.; }
`;
FS.dofA = COC + `uniform sampler2D tIn, tDepth; out vec4 o; void main() { ivec2 p = ivec2(gl_FragCoord.xy) * 2; vec3 s = vec3(0.); float w = 0., far = -1e3, near = 1e3; vec3 c[4]; float r[4]; for (int k = 0; k < 4; k++) { ivec2 q = p + ivec2(k & 1, k >> 1); c[k] = texelFetch(tIn, q, 0).rgb; r[k] = coc(viewZ(texelFetch(tDepth, q, 0).r)); far = max(far, r[k]); near = min(near, r[k]); }
  float R = near < -.5 ? near : far; for (int k = 0; k < 4; k++) { float e = (abs(r[k] - R) < 1. ? 1. : .02) / (1. + luma(c[k])); s += c[k] * e; w += e; } o = vec4(s / w, clamp(R, -20., 20.)); }`;
FS.dofB = `uniform sampler2D tIn, tBn; uniform float uTaps, uMax, uFrame; out vec4 o; void main() { vec2 uv = UV; vec4 c = texture(tIn, uv); float me = abs(c.a), R = max(uMax, 1.); vec3 s = c.rgb; float n = 1., a0 = texelFetch(tBn, ivec2(gl_FragCoord.xy) & 63, 0).r * 6.2831853, seen = 0.;
  for (int i = 0; i < int(uTaps); i++) { float r = sqrt((float(i) + .5) / uTaps) * R, a = float(i) * 2.39996323 + a0; vec2 q = clamp(uv + vec2(cos(a), sin(a)) * r * uPx, uPx * .5, uS - uPx * .5); vec4 t = texture(tIn, q); float z = abs(t.a); if (t.a > c.a) z = min(z, me * 2.); if (t.a > -.5) z = min(z, max(me, 0.) + 1.); float m = smoothstep(r - .7, r + .7, z); s += mix(s / n, t.rgb, m); n += 1.; if (t.a < -.5) seen += m; }
  o = vec4(s / n, max(me, min(seen * 3., 1.) * 4. * step(.5, seen))); }`;
FS.dofC = COC + `uniform sampler2D tIn, tSoft, tDepth; uniform vec2 uHalf; out vec4 o; void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec3 c = texelFetch(tIn, p, 0).rgb; float me = abs(coc(viewZ(texelFetch(tDepth, p, 0).r))); vec2 g = UV / uHalf - .5, f = fract(g); ivec2 b = ivec2(floor(g)), hi = ivec2(uS / uHalf + .5) - 1; vec3 s = vec3(0.); float w = 0.;
  for (int k = 0; k < 4; k++) { ivec2 d = ivec2(k & 1, k >> 1); vec4 q = texelFetch(tSoft, clamp(b + d, ivec2(0), hi), 0); vec2 a = mix(1. - f, f, vec2(d)); float e = (a.x * a.y + .002) * (q.a > me * .5 ? 1. : .01); s += q.rgb * e; w += e; } o = vec4(mix(c, s / w, smoothstep(.25, .9, me)), 1.); }`;
// Motion blur: the longest path in each 32-pixel tile, then in its neighbours, then a walk along it. What a sample may
// add is what would really have crossed this pixel while the shutter was open, so still things stay sharp.
FS.tile = `uniform sampler2D tPre; uniform vec2 uSize; out vec4 o; void main() { ivec2 b = ivec2(gl_FragCoord.xy) * 32, hi = ivec2(uSize) - 1; vec2 m = vec2(0.); float l = 0.; for (int y = 0; y < 16; y++) for (int x = 0; x < 16; x++) { ivec2 q = b + ivec2(x, y) * 2 + ivec2(y & 1, x & 1); if (q.x > hi.x || q.y > hi.y) continue; vec2 v = texelFetch(tPre, q, 0).xy * uSize * .5; float e = dot(v, v); if (e > l) { l = e; m = v; } } l = sqrt(l); if (l > uSize.y * .3) m = vec2(0.); else if (l > 32.) m *= 32. / l; o = vec4(m, 0., 1.); }`;
FS.near = `uniform sampler2D tIn; out vec4 o; void main() { ivec2 p = ivec2(gl_FragCoord.xy), hi = ivec2(uS / uPx + .999) - 1; vec2 m = vec2(0.); float l = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 v = texelFetch(tIn, clamp(p + ivec2(x, y), ivec2(0), hi), 0).xy; float e = dot(v, v); if (e > l) { l = e; m = v; } } o = vec4(m, 0., 1.); }`;
FS.move = `uniform sampler2D tIn, tPre, tDepth, tNear, tBn; uniform vec2 uSize; uniform float uTaps, uFrame; out vec4 o;
vec2 path(ivec2 p) { vec2 v = texelFetch(tPre, p, 0).xy * uSize * .5; float l = length(v); return l > uSize.y * .3 ? vec2(0.) : v * min(1., 32. / max(l, 1e-3)); }
void main() { ivec2 p = ivec2(gl_FragCoord.xy), hi = ivec2(uSize) - 1; vec4 c = texelFetch(tIn, p, 0); vec2 n2 = texelFetch(tBn, p & 63, 0).rg; vec2 m = texelFetch(tNear, clamp((p + ivec2((n2 - .5) * 14.)) / 32, ivec2(0), hi / 32), 0).xy; float ml = length(m); o = c; if (ml < .6) return;
  vec2 v = path(p); float vl = max(length(v), .5), z = viewZ(texelFetch(tDepth, p, 0).r), j = fract(n2.x + uFrame * .61803399) - .5; vec3 s = vec3(0.); float w = 0.; vec2 dir = m / ml, own = vl > .6 ? v / vl : dir;
  for (int i = 0; i < int(uTaps); i++) { bool mine = (i & 1) == 1; vec2 step2 = mine ? own * max(vl, ml * step(vl, .6)) : m; float t = (float(i) + .5 + j) / uTaps * 2. - 1.; vec2 off = step2 * t; ivec2 q = clamp(p + ivec2(round(off)), ivec2(0), hi); float d = length(off); vec2 u = path(q); float ul = max(length(u), .5), zz = viewZ(texelFetch(tDepth, q, 0).r), al = abs(dot(mine ? own : dir, ul > .6 ? u / ul : dir)), be = abs(dot(mine ? own : dir, own));
    float infront = clamp(1. - (zz - z) * 9., 0., 1.), behind = clamp(1. - (z - zz) * 9., 0., 1.), e = infront * clamp(1.3 - d / ul, 0., 1.) * al * step(.6, ul) + behind * clamp(1.3 - d / vl, 0., 1.) * be * step(.6, vl); e = min(e, 1.); s += texelFetch(tIn, q, 0).rgb * e; w += e; }
  o = vec4((s + c.rgb * max(uTaps - w, 0.)) / max(uTaps, w), 1.); }`;
FS.shaftBlur = `uniform sampler2D tIn; uniform float uEdge; uniform vec2 uDir; out vec4 o; void main() { ivec2 p = ivec2(gl_FragCoord.xy), hi = ivec2(uS / uPx + .5) - 1; vec4 c = texelFetch(tIn, p, 0); float s = c.r * .2, w = .2; for (int i = 1; i <= 4; i++) { float k = exp(-float(i * i) * .14) * .2; for (int j = -1; j <= 1; j += 2) { vec4 q = texelFetch(tIn, clamp(p + ivec2(uDir) * i * j, ivec2(0), hi), 0); float e = k * exp(-abs(q.g - c.g) * uEdge / (1. + .15 * c.g)); s += q.r * e; w += e; } } o = vec4(s / w, c.g, 0., 1.); }`;
FS.decode = `uniform sampler2D tMain; uniform vec3 uBg; uniform sampler2D tDepth; out vec4 o; void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 c = texelFetch(tMain, p, 0); vec3 e = clamp(c.rgb, 0., .9995); e /= 1. - max(e.r, max(e.g, e.b)); if (texelFetch(tDepth, p, 0).r >= 1.) e = uBg; o = vec4(min(e, 2000.), 1.); }`;
FS.haze = `uniform sampler2D tDepth, tShaft; uniform vec3 uHazeC, uShaftC; uniform vec2 uHaze, uShPx; uniform vec4 uSun; uniform vec3 uLowC; out vec4 o; void main() {
  float z = viewZ(texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r); vec2 uv = UV, g = uv / uShPx - .5, f = fract(g); ivec2 b = ivec2(floor(g)), hi = ivec2(uS / uShPx + .5) - 1; float s = 0., w = 0.;
  for (int k = 0; k < 4; k++) { ivec2 d = ivec2(k & 1, k >> 1); vec4 q = texelFetch(tShaft, clamp(b + d, ivec2(0), hi), 0); vec2 a = mix(1. - f, f, vec2(d)); float e = (a.x * a.y + .001) / (.02 + abs(q.g - z) / (1. + .1 * z)); s += q.r * e; w += e; }
  float far = exp(-max(z - uHaze.y, 0.) * uHaze.x); vec3 hc = uHazeC; if (uSun.w > 0.) { float a = max(dot(normalize(viewPos(uv, 1.)), uSun.xyz), 0.), l = pow(a, 26.) * .62 + pow(a, 260.) * .5 + pow(a, 6.) * .14; hc = mix(hc, mix(uLowC, uHazeC * 1.6, clamp(l, 0., 1.)), uSun.w); } o = vec4(hc * (1. - far) + uShaftC * s / w, far); }`;
// Glow: only what is brighter than white starts it; then five sizes of blur, added from the widest up.
FS.bright = `uniform sampler2D tIn, tAir; uniform vec4 uBloom; out vec4 o; vec3 tap(vec2 uv) { uv = clamp(uv, uPx, uS - uPx); vec4 a = texture(tAir, uv); return (texture(tIn, uv).rgb * (1. - clamp(a.a, 0., 1.)) + a.rgb) * uBloom.x; }
vec4 k(vec3 c) { float l = max(c.r, max(c.g, c.b)), s = clamp(l - uBloom.y + uBloom.z, 0., 2. * uBloom.z); s = s * s / (4. * uBloom.z + 1e-4); c *= max(s, l - uBloom.y) / max(l, 1e-4); return vec4(c, 1.) / (1. + luma(c)); }
void main() { vec2 uv = UV, h = uPx * .5; vec4 s = k(tap(uv + vec2(-h.x, -h.y))) + k(tap(uv + vec2(h.x, -h.y))) + k(tap(uv + vec2(-h.x, h.y))) + k(tap(uv + h)); s = s * .125 + (k(tap(uv + vec2(-2., 0.) * uPx * .75)) + k(tap(uv + vec2(2., 0.) * uPx * .75)) + k(tap(uv + vec2(0., -2.) * uPx * .75)) + k(tap(uv + vec2(0., 2.) * uPx * .75))) * .125; o = vec4(min(s.rgb / max(s.a, 1e-4), 60.), 1.); }`;
FS.down = `uniform sampler2D tIn; uniform vec2 uIn; out vec4 o; vec3 t(vec2 uv) { return texture(tIn, clamp(uv, uIn * .5, uS - uIn * .5)).rgb; }
void main() { vec2 u = UV, d = uIn; o = vec4(t(u) * .125 + (t(u + d * vec2(-1, -1)) + t(u + d * vec2(1, -1)) + t(u + d * vec2(-1, 1)) + t(u + d)) * .125 + (t(u + d * vec2(-2, 0)) + t(u + d * vec2(2, 0)) + t(u + d * vec2(0, -2)) + t(u + d * vec2(0, 2))) * .0625 + (t(u + d * vec2(-2, -2)) + t(u + d * vec2(2, -2)) + t(u + d * vec2(-2, 2)) + t(u + d * 2.)) * .03125, 1.); }`;
FS.up = `uniform sampler2D tIn, tSame; uniform vec2 uIn; uniform float uMix; out vec4 o; vec3 t(vec2 uv) { return texture(tIn, clamp(uv, uIn * .5, uS - uIn * .5)).rgb; }
void main() { vec2 u = UV, d = uIn; vec3 s = t(u) * .25 + (t(u + vec2(d.x, 0)) + t(u - vec2(d.x, 0)) + t(u + vec2(0, d.y)) + t(u - vec2(0, d.y))) * .125 + (t(u + d) + t(u - d) + t(u + vec2(d.x, -d.y)) + t(u + vec2(-d.x, d.y))) * .0625; o = vec4(texture(tSame, u).rgb + s * uMix, 1.); }`;
// The print: exposure, glow, lens fall-off, film curve, held-back colour, grain, dither.
FS.print = `uniform sampler2D tIn, tAir, tBloom, tBn, tGrain; uniform vec2 uOut, uGrainO, uBnO; uniform vec4 uFilm, uLook; uniform float uAmber, uGrain; uniform int uShow; out vec4 o;
vec3 curve(vec3 x) { vec3 p = pow(max(x, 0.), vec3(uFilm.y)); return p / (p + uFilm.z); }
vec3 toSrgb(vec3 c) { return mix(1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, c * 12.92, vec3(lessThanEqual(c, vec3(.0031308)))); }
vec3 sharp(sampler2D t, vec2 uv) { // Catmull-Rom in five reads, for when the picture is smaller than the screen
  vec2 s = 1. / vec2(textureSize(t, 0)), p = uv / s - .5, f = fract(p); p = floor(p) + .5; vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2;
  vec2 a = clamp((p - 1.) * s, s * .5, uS - s * .5), b = clamp((p + w2 / w12) * s, s * .5, uS - s * .5), c = clamp((p + 2.) * s, s * .5, uS - s * .5); vec3 r = texture(t, b).rgb * w12.x * w12.y + texture(t, vec2(b.x, a.y)).rgb * w12.x * w0.y + texture(t, vec2(a.x, b.y)).rgb * w0.x * w12.y + texture(t, vec2(c.x, b.y)).rgb * w3.x * w12.y + texture(t, vec2(b.x, c.y)).rgb * w12.x * w3.y;
  return max(r / (w12.x * w12.y + w12.x * (w0.y + w3.y) + w12.y * (w0.x + w3.x)), 0.); }
void main() {
  vec2 q = gl_FragCoord.xy * uOut, uv = q * uS; vec3 c = uLook.w > .5 ? sharp(tIn, uv) : texture(tIn, uv).rgb; vec4 a = texture(tAir, uv);
  if (uShow > 0) { o = vec4(toSrgb(c), 1.); return; }
  vec3 b = texture(tBloom, clamp(uv, vec2(0.), uS - .5 / vec2(textureSize(tBloom, 0)))).rgb; vec2 v = (q - .5) * vec2(min(uOut.y / uOut.x, 2.), 1.); float vig = 1. / (1. + uFilm.w * dot(v, v)); vig *= vig;
  c = (c * uFilm.x * (1. - clamp(a.a, 0., 1.)) + b * uLook.x) * vig; vec3 air = a.rgb * uFilm.x * vig; float g = (texture(tGrain, gl_FragCoord.xy * uGrain + uGrainO).r - .5) * uLook.y * 2.; c *= exp2(g); air *= exp2(g * .5);
  float l = luma(c); vec3 sum = mix(vec3(luma(c + air)), c + air, .94); vec3 y = curve(sum);
  float hi = max(y.r, max(y.g, y.b)), lo = min(y.r, min(y.g, y.b)), sat = (hi - lo) / max(hi, 1e-4), own = smoothstep(.62, .9, sat) * smoothstep(.02, .3, hi); own = max(own, clamp(luma(air) * 3. / (l + luma(air) + 1e-4), 0., 1.) * .8);
  y = mix(vec3(luma(y)), y, mix(uLook.z, 1., max(own, uAmber))); y *= mix(vec3(1.), mix(vec3(.985, 1., 1.03), vec3(1.012, 1., .975), smoothstep(0., .6, luma(y))), 1. - uAmber);
  vec2 n = texelFetch(tBn, ivec2(gl_FragCoord.xy + uBnO) & 63, 0).rg; o = vec4(toSrgb(clamp(y, 0., 1.)) + (n.x + n.y - 1.) / 255., 1.);
}`;

// ---- Small textures made at the start --------------------------------------------------------------------
function noiseTextures() {
  const raw = atob(BLUE_NOISE), bn = new Uint8Array(64 * 64 * 4); for (let i = 0; i < 4096; i++) { bn[i * 4] = raw.charCodeAt(i * 2); bn[i * 4 + 1] = raw.charCodeAt(i * 2 + 1); bn[i * 4 + 3] = 255; }
  const blue = new T.DataTexture(bn, 64, 64); blue.wrapS = blue.wrapT = T.RepeatWrapping; blue.needsUpdate = true;
  let s = 90721; const r = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // film grain: random crystals, softened a little, then made to have the same strength everywhere
  const N = 256, a = new Float32Array(N * N), b = new Float32Array(N * N); for (let i = 0; i < N * N; i++) a[i] = Math.sqrt(-2 * Math.log(1 - r() * 0.99999)) * Math.cos(6.2831853 * r());
  const K = [0.12, 0.5, 1, 0.5, 0.12]; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) v += a[((y + j) & 255) * N + ((x + i) & 255)] * K[i + 2] * K[j + 2]; b[y * N + x] = v; }
  let sd = 0; for (const v of b) sd += v * v; sd = Math.sqrt(sd / (N * N)); const gr = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) { gr[i * 4] = clamp(127.5 + b[i] / sd * 42, 0, 255); gr[i * 4 + 3] = 255; }
  const grain = new T.DataTexture(gr, N, N); grain.wrapS = grain.wrapT = T.RepeatWrapping; grain.minFilter = grain.magFilter = T.LinearFilter; grain.needsUpdate = true;
  // drifting dust: smooth noise in a cube that repeats, three sizes of cloud
  const M = 32, d = new Uint8Array(M * M * M), lat = [4, 8, 16].map(n => { const g = new Float32Array(n * n * n); for (let i = 0; i < g.length; i++) g[i] = r(); return g; }), f = x => x * x * x * (x * (x * 6 - 15) + 10);
  const at = (g, n, x, y, z) => { x *= n; y *= n; z *= n; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = f(x - X), v = f(y - Y), w = f(z - Z), q = (i, j, k) => g[((Z + k) % n) * n * n + ((Y + j) % n) * n + ((X + i) % n)]; return mix(mix(mix(q(0, 0, 0), q(1, 0, 0), u), mix(q(0, 1, 0), q(1, 1, 0), u), v), mix(mix(q(0, 0, 1), q(1, 0, 1), u), mix(q(0, 1, 1), q(1, 1, 1), u), v), w); };
  for (let z = 0, i = 0; z < M; z++) for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) d[i++] = 255 * (at(lat[0], 4, x / M, y / M, z / M) * 0.5 + at(lat[1], 8, x / M, y / M, z / M) * 0.31 + at(lat[2], 16, x / M, y / M, z / M) * 0.19);
  const dust = new T.Data3DTexture(d, M, M, M); dust.format = T.RedFormat; dust.minFilter = dust.magFilter = T.LinearFilter; dust.wrapS = dust.wrapT = dust.wrapR = T.RepeatWrapping; dust.unpackAlignment = 1; dust.needsUpdate = true;
  return { blue, grain, dust };
}
// Until the hall brings its own: a dark room with slit windows and a lit floor, seen from the middle.
function darkRoom() {
  const W = 128, H = 64, a = new Uint16Array(W * H * 4), h = T.DataUtils.toHalfFloat, L = SB.LIGHTS || {}, wn = (L.windows && L.windows.count) || 9;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const el = (0.5 - (y + 0.5) / H) * Math.PI, az = ((x + 0.5) / W) * Math.PI * 2, dy = -Math.sin(el), c = Math.cos(el); let r = 0.018, g = 0.02, b = 0.024;
    if (dy < 0) { const d = 1.2 * c / -dy, lit = d < 3.4 ? 1 : d < 4.6 ? (4.6 - d) / 1.2 : 0; r += 0.55 * lit + 0.03; g += 0.54 * lit + 0.03; b += 0.52 * lit + 0.03; }
    else { const k = ((az / (Math.PI * 2)) * wn) % 1, up = Math.tan(Math.asin(Math.min(dy, 0.999))) * 15.5 + 1.2; if (Math.abs(k - 0.5) < 0.035 && up > 2.1 && up < 8.6) { r += 3.2; g += 3.7; b += 4.6; } if (dy > 0.985) { r += 5; g += 5; b += 5; } }
    const i = (y * W + x) * 4; a[i] = h(r); a[i + 1] = h(g); a[i + 2] = h(b); a[i + 3] = h(1);
  }
  const t = new T.DataTexture(a, W, H, T.RGBAFormat, T.HalfFloatType); t.mapping = T.EquirectangularReflectionMapping; t.minFilter = t.magFilter = T.LinearFilter; t.flipY = true; t.needsUpdate = true; return t;
}

function create(canvas, opt = {}) {
  patchChunks();
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opt.preserve });
  renderer.autoClear = false; renderer.toneMapping = T.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.info.autoReset = false;
  const front = (a, b) => (a.groupOrder - b.groupOrder) || (a.renderOrder - b.renderOrder) || ((b.object.userData.blur ? 1 : 0) - (a.object.userData.blur ? 1 : 0)) || (a.z - b.z) || (a.id - b.id); renderer.setOpaqueSort(front);
  const gl = renderer.getContext(); gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float');
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 16 / 9, 0.1, 60), tex = noiseTextures();
  camera.position.set(0, 1.2, 4.3); camera.lookAt(0, 1, 0);

  // ---- Lamps ----
  const KL = SB.LIGHTS.key, key = new T.SpotLight(new T.Color().setRGB(...KL.color), KL.candela, 0, KL.angle, KL.penumbra, 2);
  key.name = 'key'; key.position.set(...KL.pos); key.target.position.set(...KL.target); key.castShadow = true; key.shadow.camera.near = 6; key.shadow.camera.far = 14; key.shadow.bias = 0; key.shadow.normalBias = 0.0015; key.shadow.radius = -1;
  const back = new T.SpotLight(0xffffff, 1, 0, 0.42, 0.7, 0); back.name = 'back'; back.castShadow = true; back.shadow.camera.near = 2.5; back.shadow.camera.far = 14; back.shadow.bias = -0.002; back.shadow.normalBias = 0.03; back.shadow.radius = 2.2;
  for (const l of [key, back]) { l.layers.enableAll(); scene.add(l, l.target); }
  scene.environment = darkRoom(); let ownEnv = scene.environment;

  // ---- Values shared by all materials ----
  const U = { sbEnc: { value: 0 }, sbBlk: { value: null }, sbKeyA: { value: new T.Vector4() }, sbKeyB: { value: new T.Vector4() }, sbKeyW: { value: new T.Vector4() }, sbKeyV: { value: new T.Matrix4() }, sbFill: { value: new T.Color() }, sbFillDir: { value: new T.Vector3(0, 0, 1) }, sbAo: { value: null }, sbAoOn: { value: 0 }, sbAoMax: { value: new T.Vector2() } };
  const BACK = { body: { value: new T.Color(1, 1, 1) }, hall: { value: new T.Color(0, 0, 0) } };
  const PU = { sbPrevVP: { value: new T.Matrix4() }, sbShut: { value: 0 } };

  // ---- Materials: ours in front of theirs ----
  const patched = new WeakSet();
  function patch(m, body) {
    if (patched.has(m)) return; patched.add(m);
    if (m.isShaderMaterial || m.isRawShaderMaterial || m.isShadowMaterial) return;
    const prev = m.onBeforeCompile, ownKey = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') || Object.getPrototypeOf(m).customProgramCacheKey !== T.Material.prototype.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : null, tag = 'sb1' + (body ? 'b' : 'h');
    if (m.isMeshBasicMaterial || m.isShaderMaterial || m.isPointsMaterial || m.isSpriteMaterial || m.isLineBasicMaterial) return;   // unlit: no view position in the shader
    m.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); Object.assign(sh.uniforms, U, { sbBack: body ? BACK.body : BACK.hall }); sh.fragmentShader = (body ? '#define SB_BODY\n' : '') + MAT_HEAD + sh.fragmentShader; };
    m.customProgramCacheKey = () => tag + (ownKey ? ownKey() : prev.toString());
    if (m.shadowSide === null) m.shadowSide = T.DoubleSide;
    m.needsUpdate = true;
  }

  // ---- Who is in the picture this frame ----
  const solids = [], bones = new Map(), statics = new Map(), pre = new WeakMap(); let floors = 0, airs = 0;
  const alphaOf = m => (m.alphaTest > 0 || m.alphaToCoverage) && m.map ? m : null;
  function preMaterial(o, m) {
    const moves = !!o.userData.blur, al = alphaOf(m), defs = {}, side = m.side; let rec = pre.get(o);
    if (rec && rec.src === m && rec.moves === moves && rec.side === side) return rec;
    if (moves) defs.SB_MOVES = ''; if (moves && o.geometry.attributes.prevPosition) defs.SB_PREVPOS = ''; if (al) defs.SB_ALPHA = '';
    const make = () => { const u = { sbPrevVP: PU.sbPrevVP, sbShut: PU.sbShut, sbPrevModel: { value: new T.Matrix4() }, sbHist: { value: 0 }, sbPrevBones: { value: null } }; if (al) { al.map.updateMatrix(); Object.assign(u, { sbMap: { value: al.map }, sbCut: { value: al.alphaTest || 0.5 }, sbMapT: { value: al.map.matrix } }); }
      const q = new T.ShaderMaterial({ defines: defs, uniforms: u, vertexShader: PRE_V, fragmentShader: PRE_F, side }); q.shadowSide = m.shadowSide === null ? T.DoubleSide : m.shadowSide; if (al) { q.map = al.map; q.alphaTest = 0; } return q; };
    let mat; if (moves) mat = make(); else { const k = `${side}|${o.isInstancedMesh ? 1 : 0}|${o.isSkinnedMesh ? 1 : 0}|${al ? al.id : 0}|${m.shadowSide}`; mat = statics.get(k); if (!mat) statics.set(k, mat = make()); }
    rec = { src: m, moves, side, mat, seen: -9, prevModel: new T.Matrix4() }; pre.set(o, rec); return rec;
  }
  function boneHistory(sk) { let b = bones.get(sk); if (!b) { if (!sk.boneTexture) sk.computeBoneTexture(); const t = sk.boneTexture, d = new Float32Array(t.image.data.length); b = { tex: new T.DataTexture(d, t.image.width, t.image.height, T.RGBAFormat, T.FloatType), d, seen: -9 }; bones.set(sk, b); } return b; }
  let frameNo = 0;
  function look(o) {
    if (!o.visible) return;
    if (o.isLight) { if (o.layers.mask === 1) o.layers.enableAll(); }
    else if (o.isMesh || o.isPoints || o.isLine || o.isSprite) {
      const mm = o.material, m = Array.isArray(mm) ? mm[0] : mm;
      if (m) {
        const kind = o.userData.fx === 'air' ? AIR : (m.transparent || m.isShaderMaterial || m.isRawShaderMaterial) ? FLOOR : 0;
        if (Array.isArray(mm)) for (const k of mm) patch(k, !!o.userData.blur); else patch(mm, !!o.userData.blur);
        const bit = 1 << kind; if (o.layers.mask !== bit && (o.layers.mask & 7)) o.layers.mask = bit;
        if (kind === 0) solids.push(o); else if (kind === FLOOR) floors++; else airs++;
      }
    }
    const c = o.children; for (let i = 0; i < c.length; i++) look(c[i]);
  }

  // ---- Targets ----
  const HF = T.HalfFloatType, rt = (w, h, o = {}) => { const t = new T.WebGLRenderTarget(w, h, Object.assign({ type: HF, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false }, o)); t.scissorTest = true; return t; };
  let G = null, Q = LEVELS.high, quality = 'high', cssW = 0, cssH = 0, bufW = 0, bufH = 0, fullW = 0, fullH = 0, W = 0, H = 0, scale = 1, fresh = true;
  const uS = new T.Vector2(1, 1), uCam = new T.Vector4(), uOff = new T.Vector2(), px = new T.Vector2();
  const air = { layer: AIR, color: null, depth: null, px, scale: uS }, dof = { focus: 5, K: 0 }; scene.userData.air = air; scene.userData.dof = dof;
  function freeTargets() { if (!G) return; for (const k in G) { const t = G[k]; if (Array.isArray(t)) t.forEach(x => x.dispose()); else if (t && t.dispose) t.dispose(); } G = null; }
  function allocate() {
    freeTargets(); const AW = Math.ceil(fullW / 64) * 64, AH = Math.ceil(fullH / 64) * 64, near = { minFilter: T.NearestFilter, magFilter: T.NearestFilter };
    const depth = new T.DepthTexture(AW, AH, T.UnsignedIntType); depth.format = T.DepthFormat; depth.minFilter = depth.magFilter = T.NearestFilter;
    G = { AW, AH, depth, pre: rt(AW, AH, { ...near, depthBuffer: true, depthTexture: depth }), main: rt(AW, AH, { ...near, depthBuffer: true, samples: Q.msaa, resolveDepthBuffer: false, storeMultisampledDepthBuffer: false }), hdr: rt(AW, AH), hdrD: rt(AW, AH, { depthBuffer: true, depthTexture: depth }), air: rt(AW, AH),
      geo: rt(AW / 2, AH / 2, near), aoA: Q.ao && rt(AW / 2, AH / 2, near), aoB: Q.ao && rt(AW / 2, AH / 2, near), two: (Q.dof || Q.move) && rt(AW, AH), dfA: Q.dof && rt(AW / 2, AH / 2), dfB: Q.dof && rt(AW / 2, AH / 2), tile: Q.move && rt(AW / 32, AH / 32, near), near: Q.move && rt(AW / 32, AH / 32, near), shA: rt(AW / 4, AH / 4, near), shB: rt(AW / 4, AH / 4, near), block: rt(Q.key / 4, Q.key / 4, { ...near, format: T.RGFormat }), bl: [], bu: [] };
    for (let i = 0; i < Q.bloom; i++) { G.bl.push(rt(AW >> (i + 1), AH >> (i + 1))); if (i < Q.bloom - 1) G.bu.push(rt(AW >> (i + 1), AH >> (i + 1))); }
    G.hdrD.texture.dispose(); G.hdrD.textures[0] = G.hdr.texture; fresh = true; air.color = G.hdr.texture; air.depth = depth; px.set(1 / AW, 1 / AH);
    key.shadow.mapSize.set(Q.key, Q.key); if (key.shadow.map) { key.shadow.map.dispose(); if (key.shadow.map.depthTexture) key.shadow.map.depthTexture.dispose(); key.shadow.map = null; }
    const hasBack = Q.back > 0; if (hasBack) back.shadow.mapSize.set(Q.back, Q.back); if (back.castShadow !== hasBack) back.castShadow = hasBack; if (back.shadow.map) { back.shadow.map.dispose(); if (back.shadow.map.depthTexture) back.shadow.map.depthTexture.dispose(); back.shadow.map = null; }
    fit();
  }
  function fit() { // the part of the textures this frame uses
    W = Math.max(64, Math.min(fullW, 2 * Math.round(fullW * scale / 2))); H = Math.max(64, Math.min(fullH, 2 * Math.round(fullH * scale / 2))); if (scale >= 1) { W = fullW; H = fullH; }
    uS.set(W / G.AW, H / G.AH); const on = (t, d) => { if (!t) return; const w = Math.min(t.width, Math.ceil(W / d)), h = Math.min(t.height, Math.ceil(H / d)); t.viewport.set(0, 0, w, h); t.scissor.set(0, 0, w, h); };
    on(G.pre, 1); on(G.main, 1); on(G.hdr, 1); on(G.hdrD, 1); on(G.air, 1); on(G.two, 1); on(G.geo, 2); on(G.aoA, 2); on(G.aoB, 2); on(G.dfA, 2); on(G.dfB, 2); on(G.tile, 32); on(G.near, 32); on(G.shA, 4); on(G.shB, 4); G.bl.forEach((t, i) => on(t, 2 << i)); G.bu.forEach((t, i) => on(t, 2 << i));
  }

  // ---- Full-screen passes ----
  const tri = new T.BufferGeometry(); tri.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const fsCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsScene = new T.Scene(), fsMesh = new T.Mesh(tri, new T.MeshBasicMaterial()); fsMesh.frustumCulled = false; fsScene.add(fsMesh); fsScene.matrixWorldAutoUpdate = false; fsCam.matrixWorldAutoUpdate = false;
  const v2 = (x = 0, y = 0) => ({ value: new T.Vector2(x, y) }), v4 = (...a) => ({ value: new T.Vector4(...a) }), tx = t => ({ value: t || null }), col = () => ({ value: new T.Color() });
  const mk = (name, u, o = {}) => new T.RawShaderMaterial(Object.assign({ name, glslVersion: T.GLSL3, vertexShader: FSV, fragmentShader: HEAD + FS[name], uniforms: Object.assign({ uPx: v2(), uS: { value: uS }, uCam: { value: uCam }, uOff: { value: uOff } }, u), depthTest: false, depthWrite: false, blending: T.NoBlending }, o));
  const LIMBS = [['footR', 'toeR', 0.05], ['footL', 'toeL', 0.05], ['shinR', 'footR', 0.06], ['shinL', 'footL', 0.06], ['thighR', 'shinR', 0.085], ['thighL', 'shinL', 0.085], ['pelvis', 'spine3', 0.17]].map(l => [SB.Rig ? SB.Rig.I[l[0]] : 0, SB.Rig ? SB.Rig.I[l[1]] : 0, l[2]]), limbs = Array.from({ length: 28 }, () => new T.Vector4());
  const P = {
    ao: mk('ao', { tGeo: tx(), tBn: tx(tex.blue), uAo: v4(), uUp: { value: new T.Vector3() }, uEyeY: { value: 0 }, uFrame: { value: 0 }, uLimb: { value: limbs }, uLimbs: { value: 0 } }),
    dofA: mk('dofA', { tIn: tx(), tDepth: tx(), uFoc: v4() }), dofB: mk('dofB', { tIn: tx(), tBn: tx(tex.blue), uTaps: { value: 0 }, uMax: { value: 0 }, uFrame: { value: 0 } }), dofC: mk('dofC', { tIn: tx(), tSoft: tx(), tDepth: tx(), uFoc: v4(), uHalf: v2() }),
    tile: mk('tile', { tPre: tx(), uSize: v2() }), near: mk('near', { tIn: tx() }), move: mk('move', { tIn: tx(), tPre: tx(), tDepth: tx(), tNear: tx(), tBn: tx(tex.blue), uSize: v2(), uTaps: { value: 0 }, uFrame: { value: 0 } }),
    block: mk('block', { tRaw: tx(), sbKeyA: U.sbKeyA }), geo: mk('geo', { tDepth: tx(), tPre: tx() }),
    shaft: mk('shaft', { tGeo: tx(), tBn: tx(tex.blue), tKey: tx(), tDust: tx(tex.dust), uCamW: { value: camera.matrixWorld }, uKeyM: { value: key.shadow.matrix }, uKeyP: { value: new T.Vector3() }, uKeyD: { value: new T.Vector3() }, uCone: v4(), uDust: v4(), uFrame: { value: 0 } }),
    shaftBlur: mk('shaftBlur', { tIn: tx(), uDir: v2(), uEdge: { value: 6 } }), decode: mk('decode', { tMain: tx(), tDepth: tx(), uBg: col() }),
    haze: mk('haze', { tDepth: tx(), tShaft: tx(), uHazeC: col(), uShaftC: col(), uHaze: v2(), uShPx: v2(), uSun: v4(), uLowC: col() }, { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.SrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }),
    bright: mk('bright', { tIn: tx(), tAir: tx(), uBloom: v4() }), down: mk('down', { tIn: tx(), uIn: v2() }), up: mk('up', { tIn: tx(), tSame: tx(), uIn: v2(), uMix: { value: 1 } }),
    print: mk('print', { tIn: tx(), tAir: tx(), tBloom: tx(), tBn: tx(tex.blue), tGrain: tx(tex.grain), uOut: v2(), uGrainO: v2(), uBnO: v2(), uFilm: v4(), uLook: v4(), uAmber: { value: 0 }, uGrain: { value: 1 / 256 }, uShow: { value: 0 } }),
  };
  function pass(m, target) { fsMesh.material = m; if (target) m.uniforms.uPx.value.set(1 / target.width, 1 / target.height); renderer.setRenderTarget(target); renderer.render(fsScene, fsCam); }

  // ---- The key lamp's shadow window: it follows the fighters in whole texels, so nothing swims ----
  const KS = { zoom: 0, ox: 0, oy: 0 }, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), va = V(), vb = V(), vc = V(), keyInv = new T.Matrix4();
  function aimKey(fighters) {
    key.updateMatrixWorld(); key.target.updateMatrixWorld(); const c = key.shadow.camera; va.setFromMatrixPosition(key.matrixWorld); vb.setFromMatrixPosition(key.target.matrixWorld); c.position.copy(va); c.lookAt(vb); c.updateMatrixWorld(); keyInv.copy(c.matrixWorld).invert();
    const t = Math.tan(key.angle), full = 2 * t; let x0 = 9, x1 = -9, y0 = 9, y1 = -9, any = false;
    for (const f of fighters || []) { const sk = f && (f.skeleton || skeletonOf(f)); if (!sk) continue; for (const b of sk.bones) { va.setFromMatrixPosition(b.matrixWorld).applyMatrix4(keyInv); if (!(va.z < -1)) continue; any = true; const x = va.x / -va.z, y = va.y / -va.z; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
    const steps = [2.2, 1.6, 1]; let want = 2; if (any) { const m = 0.042, need = Math.max(x1 - x0, y1 - y0) + 2 * m; want = steps.findIndex(z => full / z > need); if (want < 0) want = 2; if (want < KS.zoom && full / steps[want] < need * 1.12) want = KS.zoom; }
    KS.zoom = want; const z = steps[want], n = Q.key, all = Math.round(n * z), mx = (x0 + x1) / 2, my = (y0 + y1) / 2; let ox = (all - n) / 2, oy = ox; if (any && z > 1) { ox = clamp(Math.round((mx / full + 0.5) * all - n / 2), 0, all - n); oy = clamp(Math.round((0.5 - my / full) * all - n / 2), 0, all - n); }
    c.fov = T.MathUtils.RAD2DEG * 2 * key.angle; c.setViewOffset(all, all, ox, oy, n, n);
    const s = full * n / all; U.sbKeyW.value.set(s, s, -t + ox * full / all, t - (oy + n) * full / all); U.sbKeyV.value.copy(keyInv);
    U.sbKeyA.value.set(c.near * c.far / (c.far - c.near), c.far / (c.far - c.near), knob('lampSize', 0.34), c.near); U.sbKeyB.value.set(Q.search, Q.pcf, 1 / n, frameNo % 64);
  }
  const skel = new WeakMap(); function skeletonOf(f) { let s = skel.get(f); if (s === undefined || (s === null && frameNo % 30 === 0)) { s = null; if (f.group) f.group.traverse(o => { if (!s && o.isSkinnedMesh) s = o.skeleton; }); skel.set(f, s); } return s; }
  let rawSampler = null; function raw(fn) { if (!rawSampler || !gl.isSampler(rawSampler)) { rawSampler = gl.createSampler(); for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.NONE], [gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.samplerParameteri(rawSampler, k, v); } gl.bindSampler(0, rawSampler); fn(); gl.bindSampler(0, null); }

  // ---- One frame ----
  const VP = new T.Matrix4(), stats = { quality, scale: 1, width: 0, height: 0, cpu: 0, gpu: 0, fps: 0, passes: 0, triangles: 0 }; let hadCam = false, time = 0, lost = false;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; }); canvas.addEventListener('webglcontextrestored', () => { lost = false; rawSampler = null; hadCam = false; fresh = true; Z.wait.length = Z.free.length = 0; Z.open = null; Z.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (cssW) allocate(); });
  const tmp = new T.Color(), MID = V(0, 1.2, 0), mats = [];
  function draw(frame) {
    if (lost || !G || gl.isContextLost()) return; const t0 = performance.now(), dt = frame.dt > 0 ? Math.min(frame.dt, 0.1) : 0; time += dt; frameNo++; renderer.info.reset(); timeStart();
    const amber = smooth(frame.amber || 0), bg = scene.background; scene.background = null;
    if (fresh) { fresh = false; renderer.initRenderTarget(G.hdr); renderer.initRenderTarget(G.hdrD); }
    camera.updateMatrixWorld(); const f = frame.focus || MID;
    // the lamps for this frame
    key.intensity = KL.candela * (1 - 0.97 * amber); vb.setFromMatrixPosition(camera.matrixWorld); vc.set(f.x - vb.x, 0, f.z - vb.z); if (vc.lengthSq() < 1e-6) vc.set(0, 0, -1); const dist = Math.max(0.5, vb.distanceTo(f)); vc.normalize(); const cx = vc.x, cz = vc.z;
    const side = 0.55 * (1 - amber); back.position.set(f.x + (vc.x * Math.cos(side) - vc.z * Math.sin(side)) * 5.5, mix(4.4, 1.9, amber), f.z + (vc.z * Math.cos(side) + vc.x * Math.sin(side)) * 5.5); back.target.position.set(f.x, 1.05, f.z); const bp = knob('rimLight', 15); BACK.body.value.setRGB(mix(0.72, 1, amber), mix(0.85, 0.55, amber), mix(1, 0.12, amber)).multiplyScalar(mix(bp, 7.8, amber)); BACK.hall.value.setRGB(1, 0.5, 0.1).multiplyScalar(amber * 1.5);
    const fl = knob('fillLight', 0.03); U.sbFill.value.setRGB(0.8, 0.9, 1).multiplyScalar(fl * (1 - 0.8 * amber)); U.sbFillDir.value.set(0.35, 0.25, 0.9).normalize(); scene.environmentIntensity = knob('ambient', 0.5) * (1 - 0.9 * amber);
    // everything that has to be known before drawing
    solids.length = 0; floors = airs = 0; look(scene); scene.updateMatrixWorld(); const auto = scene.matrixWorldAutoUpdate; scene.matrixWorldAutoUpdate = false; aimKey(frame.fighters);
    { const e = camera.projectionMatrix.elements; uCam.set(1 / e[0], 1 / e[5], camera.near, camera.far); uOff.set(e[8], e[9]); }
    VP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); const cut = !!frame.cut || !hadCam; if (cut) PU.sbPrevVP.value.copy(VP); hadCam = true;
    PU.sbShut.value = dt > 0 ? (knob('shutter', 180) / 360 / 60) / Math.max(dt, 1 / 1000) : 0;
    mats.length = 0; for (let i = 0; i < solids.length; i++) { const o = solids[i], m = Array.isArray(o.material) ? o.material[0] : o.material, r = preMaterial(o, m), u = r.mat.uniforms; mats.push(o.material);
      if (r.moves) { const fresh = cut || r.seen !== frameNo - 1; u.sbHist.value = fresh ? 0 : 1; u.sbPrevModel.value.copy(r.prevModel); if (o.isSkinnedMesh) { const b = boneHistory(o.skeleton); if (b.seen !== frameNo - 1) u.sbHist.value = 0; u.sbPrevBones.value = b.tex; } r.seen = frameNo; }
      o.material = r.mat; }
    // 1 shadows and geometry
    camera.layers.mask = 1; renderer.shadowMap.needsUpdate = true; renderer.setRenderTarget(G.pre); renderer.setClearColor(0, 0); renderer.clear(true, true, false); renderer.render(scene, camera);
    for (let i = 0; i < solids.length; i++) solids[i].material = mats[i];
    P.block.uniforms.tRaw.value = key.shadow.map.depthTexture; raw(() => pass(P.block, G.block)); U.sbBlk.value = G.block.texture;
    P.geo.uniforms.tDepth.value = G.depth; P.geo.uniforms.tPre.value = G.pre.texture; pass(P.geo, G.geo);
    U.sbAoOn.value = Q.ao ? 1 : 0; if (Q.ao) {
      const a = P.ao.uniforms; a.tGeo.value = G.geo.texture; a.uAo.value.set(knob('aoRadius', 0.42), Q.ao[0], Q.ao[1], knob('aoStrength', 1)); a.uFrame.value = frameNo % 64; a.uUp.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse); a.uEyeY.value = camera.matrixWorld.elements[13];
      let n = 0; for (const fi of frame.fighters || []) { const sk = fi && (fi.skeleton || skeletonOf(fi)); if (!sk || !SB.Rig) continue; for (const [i, j, r] of LIMBS) { va.setFromMatrixPosition(sk.bones[i].matrixWorld).applyMatrix4(camera.matrixWorldInverse); vb.setFromMatrixPosition(sk.bones[j].matrixWorld).applyMatrix4(camera.matrixWorldInverse); limbs[n * 2].set(va.x, va.y, va.z, r); limbs[n * 2 + 1].set(vb.x, vb.y, vb.z, r); if (++n >= 14) break; } } a.uLimbs.value = n;
      pass(P.ao, G.aoA); const b = P.shaftBlur.uniforms; b.uEdge.value = 22; b.tIn.value = G.aoA.texture; b.uDir.value.set(1, 0); pass(P.shaftBlur, G.aoB); b.tIn.value = G.aoB.texture; b.uDir.value.set(0, 1); pass(P.shaftBlur, G.aoA); U.sbAo.value = G.aoA.texture; U.sbAoMax.value.set(Math.ceil(W / 2) - 1, Math.ceil(H / 2) - 1); }
    // 2 the picture
    U.sbEnc.value = 1; renderer.setRenderTarget(G.main); renderer.clear(true, true, false); renderer.render(scene, camera); U.sbEnc.value = 0;
    P.decode.uniforms.tMain.value = G.main.texture; P.decode.uniforms.tDepth.value = G.depth; if (bg && bg.isColor) P.decode.uniforms.uBg.value.copy(bg); else P.decode.uniforms.uBg.value.setRGB(0, 0, 0);
    pass(P.decode, G.hdr); if (floors) { camera.layers.mask = 1 << FLOOR; renderer.setRenderTarget(G.hdrD); renderer.render(scene, camera); }
    // 3 dust in the light
    const s = P.shaft.uniforms; s.tGeo.value = G.geo.texture; s.tKey.value = key.shadow.map.depthTexture; s.uKeyP.value.copy(key.position); s.uKeyD.value.copy(key.target.position).sub(key.position).normalize(); s.uCone.value.set(Math.cos(key.angle), Math.cos(key.angle * (1 - key.penumbra)), key.intensity, Q.shaft); s.uDust.value.set(knob('dust', 0.009), 0.55, time, 0.55); s.uFrame.value = frameNo % 64;
    pass(P.shaft, G.shA); const sb = P.shaftBlur.uniforms; sb.uEdge.value = 5; sb.tIn.value = G.shA.texture; sb.uDir.value.set(1, 0); pass(P.shaftBlur, G.shB); sb.tIn.value = G.shB.texture; sb.uDir.value.set(0, 1); pass(P.shaftBlur, G.shA);
    const h = P.haze.uniforms; h.tDepth.value = G.depth; h.tShaft.value = G.shA.texture; h.uShPx.value.set(4 / G.AW, 4 / G.AH); h.uShaftC.value.copy(key.color); h.uHazeC.value.setRGB(0.0035, 0.004, 0.005).lerp(tmp.setRGB(3.4, 1.55, 0.22), amber); h.uLowC.value.setRGB(0.62, 0.14, 0.012); h.uHaze.value.set(mix(0.055, 0.2, amber), mix(3, dist + 0.6, amber)); va.set(cx, 0.045, cz).normalize().transformDirection(camera.matrixWorldInverse); h.uSun.value.set(va.x, va.y, va.z, amber); pass(P.haze, G.hdr);
    // 4 the lens: focus, then the open shutter
    let cur = G.hdr, spare = G.two; const K = Q.dof ? knob('focusBlur', 34) * H / 1080 * (1 - 0.6 * amber) : 0; dof.focus = dist; dof.K = K;
    if (K > 1) { let zn = dist - 0.4, zf = dist + 0.4; for (const fi of frame.fighters || []) { const sk = fi && (fi.skeleton || skeletonOf(fi)); if (!sk) continue; const z = -va.setFromMatrixPosition(sk.bones[0].matrixWorld).applyMatrix4(camera.matrixWorldInverse).z; zn = Math.min(zn, z - 0.6); zf = Math.max(zf, z + 0.6); } zn = Math.max(zn, 0.3);
      const a = P.dofA.uniforms, b = P.dofB.uniforms, c = P.dofC.uniforms; a.uFoc.value.set(zn, zf, K / 4, 0); c.uFoc.value.copy(a.uFoc.value); a.tIn.value = c.tIn.value = cur.texture; a.tDepth.value = c.tDepth.value = G.depth; pass(P.dofA, G.dfA); b.tIn.value = G.dfA.texture; b.uTaps.value = Q.dof; b.uMax.value = K / 4; pass(P.dofB, G.dfB); c.tSoft.value = G.dfB.texture; c.uHalf.value.set(2 / G.AW, 2 / G.AH); pass(P.dofC, spare); [cur, spare] = [spare, cur]; }
    if (Q.move && PU.sbShut.value > 0) { const a = P.tile.uniforms, c = P.move.uniforms; a.tPre.value = c.tPre.value = G.pre.texture; a.uSize.value.set(W, H); c.uSize.value.set(W, H); pass(P.tile, G.tile); P.near.uniforms.tIn.value = G.tile.texture; pass(P.near, G.near); c.tNear.value = G.near.texture; c.tIn.value = cur.texture; c.tDepth.value = G.depth; c.uTaps.value = Q.move; c.uFrame.value = frameNo % 64; pass(P.move, spare); [cur, spare] = [spare, cur]; }
    air.color = cur.texture;
    // 5 effects in the air
    renderer.setRenderTarget(G.air); renderer.clear(true, false, false); if (airs) { camera.layers.mask = 1 << AIR; renderer.render(scene, camera); }
    // 6 glow and print
    const ex = knob('exposure', 0.7); const br = P.bright.uniforms; br.tIn.value = cur.texture; br.tAir.value = G.air.texture; br.uBloom.value.set(ex, 1.5, 0.35, 0); pass(P.bright, G.bl[0]);
    for (let i = 1; i < Q.bloom; i++) { P.down.uniforms.tIn.value = G.bl[i - 1].texture; P.down.uniforms.uIn.value.set(1 / G.bl[i - 1].width, 1 / G.bl[i - 1].height); pass(P.down, G.bl[i]); }
    for (let i = Q.bloom - 2; i >= 0; i--) { const src = i === Q.bloom - 2 ? G.bl[i + 1] : G.bu[i + 1], u = P.up.uniforms; u.tIn.value = src.texture; u.tSame.value = G.bl[i].texture; u.uIn.value.set(1 / src.width, 1 / src.height); u.uMix.value = 0.85; pass(P.up, G.bu[i]); }
    const p = P.print.uniforms; p.tIn.value = cur.texture; p.tAir.value = G.air.texture; p.tBloom.value = G.bu[0].texture; p.uOut.value.set(1 / bufW, 1 / bufH); const n = knob('contrast', 1.42), mid = 0.147; p.uFilm.value.set(ex, n, Math.pow(0.18, n) * (1 / mid - 1), knob('vignette', 0.42)); p.uLook.value.set(knob('bloom', 0.05), knob('grain', 0.13), knob('colour', 0.42), W === bufW ? 0 : 1); p.uAmber.value = amber; p.uGrain.value = 1 / (256 * Math.max(1, bufH / 1080));
    const gt = Math.floor(time * 24) % 997; p.uGrainO.value.set((gt * 0.754877666) % 1, (gt * 0.569840291) % 1); p.uBnO.value.set((frameNo * 23) % 64, (frameNo * 41) % 64); pass(P.print, null);
    // remember this frame for the next one's motion blur
    PU.sbPrevVP.value.copy(VP); for (let i = 0; i < solids.length; i++) { const o = solids[i], r = pre.get(o); if (!r.moves) continue; r.prevModel.copy(o.matrixWorld); if (o.isSkinnedMesh) { const b = bones.get(o.skeleton); if (b.seen !== frameNo) { b.d.set(o.skeleton.boneMatrices); b.tex.needsUpdate = true; b.seen = frameNo; } } }
    camera.layers.mask = 1; scene.matrixWorldAutoUpdate = auto; scene.background = bg; timeEnd(); const ms = performance.now() - t0; stats.cpu += (ms - stats.cpu) * 0.1; stats.passes = renderer.info.render.calls; stats.triangles = renderer.info.render.triangles;
  }

  // ---- The resolution follows the machine: small steps, down quickly, up slowly, never in a hurry twice ----
  const Z = { ext: gl.getExtension('EXT_disjoint_timer_query_webgl2'), wait: [], free: [], open: null, last: 0, n: 0, sum: 0, step: 0, calm: 0, patience: 4000, raised: 0 };
  function timeStart() { const now = performance.now(), gap = now - Z.last; Z.last = now; if (gap > 0 && gap < 250) { stats.fps += (1000 / gap - stats.fps) * 0.05; Z.gap = gap; } else { Z.n = Z.sum = 0; Z.gap = 0; }
    if (!Z.ext) return; while (Z.wait.length) { const q = Z.wait[0]; if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break; Z.wait.shift(); const ns = gl.getQueryParameter(q, gl.QUERY_RESULT); Z.free.push(q); if (!gl.getParameter(Z.ext.GPU_DISJOINT_EXT) && ns > 0) stats.gpu += (ns / 1e6 - stats.gpu) * (stats.gpu ? 0.1 : 1); }
    if (Z.wait.length < 5) { Z.open = Z.free.pop() || gl.createQuery(); gl.beginQuery(Z.ext.TIME_ELAPSED_EXT, Z.open); } }
  function timeEnd() { if (Z.open) { gl.endQuery(Z.ext.TIME_ELAPSED_EXT); Z.wait.push(Z.open); Z.open = null; }
    if (opt.cheap || opt.fixed || !Z.gap || document.visibilityState === 'hidden') return; const now = performance.now(), ms = stats.gpu > 0 ? stats.gpu : Z.gap; Z.n++; Z.sum += ms; if (Z.n < 40) return; const avg = Z.sum / Z.n, timed = stats.gpu > 0, slow = avg > (timed ? 14.6 : 19.5), quick = avg < (timed ? 10.2 : 17.4); Z.n = Z.sum = 0;
    if (slow && Z.step < SCALES.length - 1) { if (now - Z.raised < 9000) Z.patience = Math.min(60000, Z.patience * 2); Z.step += avg > (timed ? 21 : 27) ? 2 : 1; Z.step = Math.min(Z.step, SCALES.length - 1); Z.calm = now; scale = SCALES[Z.step]; fit(); }
    else if (quick && Z.step > 0 && now - Z.calm > Z.patience) { Z.step--; Z.calm = Z.raised = now; scale = SCALES[Z.step]; fit(); } else if (!quick) Z.calm = now;
    stats.wantsLower = slow && Z.step === SCALES.length - 1; stats.scale = scale; stats.width = W; stats.height = H; }
  /** Compiles every program and draws one hidden frame, so the first real frame does not wait. */
  async function warm() { const fs = Object.values(P); try { look(scene); solids.length = 0; renderer.setRenderTarget(G.main); if (renderer.compileAsync) { await Promise.all([renderer.compileAsync(scene, camera)]); } for (const m of fs) { fsMesh.material = m; renderer.compile(fsScene, fsCam); } } catch (e) { console.warn('warm: ' + e.message); } renderer.setRenderTarget(null); draw({ dt: 0, focus: MID, fighters: [], cut: true }); hadCam = false; }

  function resize(w, h) {
    cssW = Math.max(1, w); cssH = Math.max(1, h); const dpr = clamp(window.devicePixelRatio || 1, 0.5, 3); let k = opt.cheap ? 0.5 : dpr; k = Math.min(k, Math.sqrt(Q.buffer / (cssW * cssH))); bufW = Math.max(2, Math.round(cssW * k)); bufH = Math.max(2, Math.round(cssH * k));
    const c = Math.min(1, Math.sqrt(Q.pixels / (bufW * bufH))); fullW = c > 0.97 ? bufW : 2 * Math.round(bufW * c / 2); fullH = c > 0.97 ? bufH : 2 * Math.round(bufH * c / 2);
    renderer.setPixelRatio(1); renderer.setSize(bufW, bufH, false); canvas.style.width = cssW + 'px'; canvas.style.height = cssH + 'px'; camera.aspect = cssW / cssH; camera.updateProjectionMatrix(); Z.step = 0; scale = 1; allocate(); stats.width = W; stats.height = H;
  }
  function setQuality(q) { if (!LEVELS[q]) return; quality = q; Q = opt.cheap ? LEVELS.cheap : LEVELS[q]; stats.quality = q; if (cssW) resize(cssW, cssH); }
  quality = LEVELS[opt.quality] ? opt.quality : 'high'; Q = opt.cheap ? LEVELS.cheap : LEVELS[quality]; stats.quality = quality; resize(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight);
  return { scene, camera, renderer, draw, resize, setQuality, stats, warm, lights: { key, back }, setEnvironment(t) { if (!t) return; scene.environment = t; if (ownEnv && ownEnv !== t) { ownEnv.dispose(); ownEnv = null; } } };
}
SB.Render = { create, LEVELS };
})();
