// PROTOTYPE - NOT FOR PRODUCTION
// What the fight throws into the air: the shield's shimmer, sparks, dust, blood and broken plates.
// SB.Fx.create(scene, { quality }) -> { event(e), debris(parts, e), step(dt), draw(alpha, camera, views, duel), reset(), setQuality(q) }
// It follows the agreement at the top of render.js: 'air' things blend premultiplied and test the depth themselves,
// 'floor' things lie in the picture, solid things are ordinary meshes.
'use strict';
window.SB = window.SB || {};
(() => {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), G = 9.81;
  // looks only, so it has its own small random stream and never disturbs the fight's
  let seed = 11; const R = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, U = (a, b) => a + (b - a) * R();
  const AIR = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
  const DEPTH = 'uniform sampler2D tDepth; uniform vec2 uPx; uniform vec2 uCam; float sceneZ() { float d = texture2D(tDepth, gl_FragCoord.xy * uPx).r; return uCam.x * uCam.y / (uCam.y - d * (uCam.y - uCam.x)); }\n';

  function create(scene, { quality = 'high' } = {}) {
    const group = new THREE.Group(); group.name = 'fx'; scene.add(group); let time = 0;
    const cam = { tDepth: { value: null }, uPx: { value: new THREE.Vector2() }, uCam: { value: new THREE.Vector2(0.1, 60) } };

    // ---- Streaks and puffs: one instanced net, each quad stretched along its own speed --------------
    const MAX = quality === 'low' ? 160 : 420, parts = [], quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
    const inst = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * s), s); a.setUsage(THREE.DynamicDrawUsage); quad.setAttribute(n, a); return a; }, aP = inst('aP', 3), aV = inst('aV', 3), aC = inst('aC', 4), aS = inst('aS', 2);
    const air = new THREE.Mesh(quad, new THREE.ShaderMaterial({ ...AIR, uniforms: cam,
      vertexShader: 'attribute vec3 aP, aV; attribute vec4 aC; attribute vec2 aS; varying vec2 q; varying vec4 c; varying float z, soft; void main() { q = position.xy; c = aC; soft = aS.y; vec4 a = viewMatrix * vec4(aP, 1.), b = viewMatrix * vec4(aP - aV, 1.); vec2 d = a.xy - b.xy; float l = length(d); vec2 u = l > 1e-5 ? d / l : vec2(0., 1.), s = vec2(-u.y, u.x); vec4 m = mix(b, a, position.y * .5 + .5); m.xy += s * position.x * aS.x + u * position.y * aS.x; z = -m.z; gl_Position = projectionMatrix * m; }',
      fragmentShader: DEPTH + 'varying vec2 q; varying vec4 c; varying float z, soft; void main() { float r = soft > 0. ? exp(-3.2 * dot(q, q)) - .04 : (1. - smoothstep(.2, 1., abs(q.x))) * (1. - smoothstep(.6, 1., abs(q.y))); float k = clamp((sceneZ() - z) / max(soft, .012) + .5, 0., 1.) * max(r, 0.); if (k <= 0.) discard; gl_FragColor = vec4(c.rgb, c.a) * k; }' }));
    air.frustumCulled = false; air.userData.fx = 'air'; group.add(air); quad.instanceCount = 0;
    const put = o => { if (parts.length >= MAX) parts.shift(); parts.push(Object.assign({ age: 0, life: 0.4, g: 0, drag: 0, size: 0.002, grow: 0, soft: 0, streak: 0.02, bounce: 0 }, o, { q: o.p.clone() })); };
    const spark = (p, dir, n, sp, hot) => { for (let i = 0; i < n; i++) { const v = V(U(-1, 1), U(-0.6, 1.1), U(-1, 1)).normalize().multiplyScalar(U(0.3, 1) * sp).addScaledVector(dir, sp * U(0.1, 0.6)); put({ p: p.clone(), v, life: U(0.10, 0.42), g: G, drag: 2.2, size: U(0.0008, 0.0018), streak: 0.016, bounce: 0.35, color: [hot * U(5, 13), hot * U(3.6, 8.5), hot * U(2, 4.4), 0], fade: 2 }); } };
    const flash = (p, k, c, size = 0.05) => put({ p: p.clone(), v: V(), life: 0.07, size, soft: 0.06, streak: 0, color: [c[0] * k, c[1] * k, c[2] * k, 0], fade: 1 });
    const dust = (p, n, k, sp) => { for (let i = 0; i < n; i++) { const a = U(0, 6.283), s = U(0.2, 1) * sp; put({ p: p.clone().add(V(Math.cos(a) * 0.05, U(0.01, 0.04), Math.sin(a) * 0.05)), v: V(Math.cos(a) * s, U(0.05, 0.3) * sp, Math.sin(a) * s), life: U(0.5, 1.3), drag: 3.5, size: U(0.04, 0.08), grow: 0.16, soft: 0.10, streak: 0, color: [0.045 * k, 0.043 * k, 0.04 * k, 0.05 * k], fade: 1 }); } };

    // ---- Blood: dark drops that fall and stay on the stone --------------------------------------------
    const ND = 220, drops = [], dropMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: 0x2a0503, roughness: 0.18 }), ND); dropMesh.count = 0; dropMesh.frustumCulled = false; dropMesh.castShadow = false; group.add(dropMesh);
    const NS = 160, stains = [], tex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#fff'; for (let i = 0; i < 26; i++) { const a = U(0, 6.28), d = Math.pow(R(), 1.6) * 46, r = i ? U(1.5, 9) * (1 - d / 70) : 27; x.beginPath(); x.arc(64 + Math.cos(a) * (i ? 18 + d : 0), 64 + Math.sin(a) * (i ? 18 + d : 0), Math.max(1, r), 0, 7); x.fill(); } const t = new THREE.CanvasTexture(c); return t; })();
    const plane = new THREE.PlaneGeometry(1, 1); plane.rotateX(-Math.PI / 2); const stainMesh = new THREE.InstancedMesh(plane, new THREE.MeshStandardMaterial({ color: 0x160302, roughness: 0.12, alphaMap: tex, transparent: true, opacity: 0.93, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), NS); stainMesh.count = 0; stainMesh.frustumCulled = false; stainMesh.userData.fx = 'floor'; stainMesh.receiveShadow = true; group.add(stainMesh);
    const M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), Yax = V(0, 1, 0), S = V(), upd = (mesh, i, p, q, s) => { M.compose(p, q, s); mesh.setMatrixAt(i, M); };
    const stain = (p, s) => { if (stains.length >= NS) return; const i = stains.push(1) - 1; upd(stainMesh, i, V(p.x, 0.0025 + i * 0.00001, p.z), Qn.setFromAxisAngle(Yax, U(0, 6.28)), S.set(s * U(0.8, 1.3), 1, s)); stainMesh.count = stains.length; stainMesh.instanceMatrix.needsUpdate = true; };
    const bleed = (p, dir, n, sp) => { for (let i = 0; i < n; i++) { if (drops.length >= ND) drops.shift(); const v = dir.clone().multiplyScalar(sp * U(0.2, 1)).add(V(U(-1, 1), U(-0.2, 1.3), U(-1, 1)).multiplyScalar(sp * 0.45)); drops.push({ p: p.clone(), q: p.clone(), v, r: U(0.0015, 0.0048), age: 0 }); } };

    // ---- Broken plates ------------------------------------------------------------------------------
    const bits = [];
    function debris(list, e) {
      for (const d of list) {
        const m = new THREE.Mesh(d.geometry, d.material); m.castShadow = m.receiveShadow = true; m.userData.blur = true; m.matrixAutoUpdate = false; group.add(m); const p = V().setFromMatrixPosition(d.matrix), away = e.dir ? e.dir.clone().multiplyScalar(-1) : V(U(-1, 1), 0, U(-1, 1)); d.geometry.computeBoundingSphere();
        bits.push({ m, p, o: p.clone(), q: new THREE.Quaternion(), r: clamp(d.geometry.boundingSphere.radius * 0.45, 0.02, 0.09), v: away.multiplyScalar(U(0.6, 1.6)).add(V(U(-0.7, 0.7), U(1.0, 2.2), U(-0.7, 0.7))), w: V(U(-9, 9), U(-9, 9), U(-9, 9)), still: false }); if (bits.length > 14) { const b = bits.shift(); group.remove(b.m); }
      }
      if (e.p) { spark(e.p, e.dir || V(0, 1, 0), 14, 3, 0.6); dust(e.p, 3, 0.8, 0.5); }
    }

    // ---- The shield: a skin of force that shows only where it is touched ------------------------------
    const shields = {};
    function shieldFor(view) {
      const u = { ...cam, uAt: { value: V(0, -9, 0) }, uAge: { value: 9 }, uHot: { value: 0 }, uPress: { value: 0 }, uT: { value: 0 } }, mesh = view.shell;
      mesh.material = new THREE.ShaderMaterial({ ...AIR, uniforms: u, side: THREE.FrontSide,
        vertexShader: '#include <common>\n#include <skinning_pars_vertex>\nvarying vec3 w, nv, vv; varying float z; void main() {\n#include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\n vec4 a = modelMatrix * vec4(transformed, 1.); w = a.xyz; vec4 m = viewMatrix * a; nv = normalize(mat3(viewMatrix) * mat3(modelMatrix) * objectNormal); vv = normalize(-m.xyz); z = -m.z; gl_Position = projectionMatrix * m; }',
        fragmentShader: DEPTH + `uniform vec3 uAt; uniform float uAge, uHot, uPress, uT; varying vec3 w, nv, vv; varying float z;
          float h3(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
          float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
          void main() {
            if (sceneZ() < z - .02) discard;
            float d = distance(w, uAt), rim = pow(1. - clamp(dot(normalize(nv), normalize(vv)), 0., 1.), 2.6), n = n3(w * 34. + vec3(0., -uT * 3., 0.)), fine = n3(w * 150. - uT * 9.);
            float front = uAge * 3.1, ring = exp(-pow((d - front) / (.018 + front * .10), 2.)) * exp(-uAge * 7.), ring2 = exp(-pow((d - front * .62) / (.014 + front * .06), 2.)) * exp(-uAge * 9.);
            float core = exp(-d * d / .0022) * exp(-uAge * 13.), veil = exp(-d * 4.2) * uHot * (.35 + .9 * n) * (.25 + rim * 1.6);
            vec3 cold = vec3(.52, .70, 1.), warm = vec3(1., .50, .17);
            float a = (ring * 1.5 + ring2 * .9) * (.45 + .8 * fine) * (.45 + rim) + core * 2.2 + veil * .26;
            float pr = uPress * (exp(-d * d / .011) * (.5 + .8 * n) + exp(-d * 6.) * rim * .7 + exp(-pow((d - .075 - .012 * sin(uT * 7.)) / .010, 2.)) * .5);
            vec3 c = cold * min(a, 1.4) * .8 + warm * pr * 1.5; float o = clamp(dot(c, vec3(.33)) * .22, 0., .35); if (o < .0015) discard; gl_FragColor = vec4(c, o);
          }` });
      mesh.userData.fx = 'air'; mesh.visible = false; mesh.castShadow = false; group.add(mesh); return shields[view.name] = { mesh, u };
    }

    const dirOf = e => (e.dir ? V().copy(e.dir) : V(U(-1, 1), 0.3, U(-1, 1)).normalize()); let bleeding = null;
    const api = {
      group, debris,
      event(e) {
        const p = e.p, v = e.v || 0.6;
        if (e.type === 'clash') { spark(p, dirOf(e), Math.round((quality === 'low' ? 8 : 20) * v), 3.4 + 2.6 * v, 1); flash(p, 7 * v, [1, 0.86, 0.66], 0.03 + 0.03 * v); }
        else if (e.type === 'bounce') { flash(p, 1.7 * v, [0.55, 0.72, 1], 0.05); for (let i = 0; i < 6; i++) put({ p: p.clone(), v: V(U(-1, 1), U(-1, 1), U(-1, 1)).multiplyScalar(1.6), life: U(0.08, 0.2), drag: 5, size: 0.0012, streak: 0.014, color: [1.6, 2.2, 3.4, 0], fade: 2 }); }
        else if (e.type === 'grind') { for (let i = 0; i < 10; i++) spark(p, dirOf(e), 1, 2.4, 0.8); }
        else if (e.type === 'step') { if (v > 0.35) dust(V(p.x, 0.01, p.z), v > 0.8 ? 3 : 1, 0.55 * v, 0.5 * v); }
        else if (e.type === 'stagger') dust(V(p.x, 0.01, p.z), 4, 0.8, 0.9);
        else if (e.type === 'fall') dust(V(p.x, 0.01, p.z), 12, 1.1, 1.3);
        else if (e.type === 'slap') dust(p, 1, 0.5, 0.3);
        else if (e.type === 'break') { bleed(p, dirOf(e), e.last ? 60 : 30, e.last ? 2.4 : 1.8); bleeding = { p: p.clone(), who: e.who, t: e.last ? 2.2 : 0.9, r: e.last ? 26 : 13 }; }
      },
      step(dt) {
        time += dt;
        for (let i = parts.length - 1; i >= 0; i--) { const o = parts[i]; o.age += dt; if (o.age >= o.life) { parts.splice(i, 1); continue; } o.q.copy(o.p); o.v.multiplyScalar(Math.exp(-o.drag * dt)); o.v.y -= o.g * dt; o.p.addScaledVector(o.v, dt); if (o.g && o.p.y < 0.004) { o.p.y = 0.004; o.v.y *= -o.bounce; o.v.x *= 0.6; o.v.z *= 0.6; } }
        if (bleeding) { bleeding.t -= dt; if (bleeding.t <= 0) bleeding = null; else if (R() < bleeding.r * dt) bleed(bleeding.at || bleeding.p, V(0, -0.4, 0), 1, 0.5); }
        for (let i = drops.length - 1; i >= 0; i--) { const o = drops[i]; o.age += dt; o.q.copy(o.p); o.v.y -= G * dt; o.p.addScaledVector(o.v, dt); if (o.p.y < 0.003) { stain(o.p, o.r * U(5, 11)); drops.splice(i, 1); } }
        for (const b of bits) {
          b.o.copy(b.p); if (b.still) continue; b.v.y -= G * dt; b.p.addScaledVector(b.v, dt); const w = b.w.length(); if (w > 0.01) b.q.premultiply(Qn.setFromAxisAngle(S.copy(b.w).divideScalar(w), w * dt));
          if (b.p.y < b.r) { b.p.y = b.r; if (b.v.y < -0.3) { b.v.y *= -0.32; b.w.multiplyScalar(0.55).add(V(U(-2, 2), 0, U(-2, 2))); b.v.x *= 0.7; b.v.z *= 0.7; } else { b.v.multiplyScalar(0.86); b.v.y = 0; b.w.multiplyScalar(0.82); if (b.r > 0.018) b.r -= dt * 0.12; if (w < 0.15 && b.v.lengthSq() < 0.002) b.still = true; } }
        }
      },
      draw(alpha, camera, views, duel) {
        const a = scene.userData.air; if (a) { cam.tDepth.value = a.depth; if (a.px.isVector2) cam.uPx.value.copy(a.px); else cam.uPx.value.set(a.px[0] ?? a.px, a.px[1] ?? a.px); } cam.uCam.value.set(camera.near, camera.far); group.visible = true;
        let n = 0; for (const o of parts) { const t = o.age / o.life, k = Math.pow(1 - t, o.fade || 1) * (o.soft && !o.g && o.life > 0.3 ? Math.min(1, t * 8) : 1), i = n++; aP.setXYZ(i, o.q.x + (o.p.x - o.q.x) * alpha, o.q.y + (o.p.y - o.q.y) * alpha, o.q.z + (o.p.z - o.q.z) * alpha); aV.setXYZ(i, o.v.x * o.streak, o.v.y * o.streak, o.v.z * o.streak); aC.setXYZW(i, o.color[0] * k, o.color[1] * k, o.color[2] * k, o.color[3] * k); aS.setXY(i, o.size + o.grow * t, o.soft); }
        quad.instanceCount = n; air.visible = n > 0; for (const x of [aP, aV, aC, aS]) x.needsUpdate = true;
        drops.forEach((o, i) => { S.copy(o.q).lerp(o.p, alpha); const sp = o.v.length(); Qn.setFromUnitVectors(Yax, sp > 0.01 ? V().copy(o.v).divideScalar(sp) : Yax); upd(dropMesh, i, S.clone(), Qn, V(o.r, o.r * (1 + Math.min(3, sp * 0.5)), o.r)); }); dropMesh.count = drops.length; dropMesh.visible = drops.length > 0; dropMesh.instanceMatrix.needsUpdate = true; stainMesh.visible = stains.length > 0;
        for (const b of bits) { b.m.matrix.compose(S.copy(b.o).lerp(b.p, alpha), b.q, V(1, 1, 1)); b.m.matrixWorldNeedsUpdate = true; }
        for (const F of duel.F) { const view = views[F.id]; if (!view || !view.shell) continue; const s = shields[F.id] || shieldFor(view), k = F.s.shield; s.u.uAt.value.copy(k.at); s.u.uAge.value = k.age; s.u.uHot.value = k.hot; s.u.uPress.value = k.press; s.u.uT.value = time; s.mesh.visible = (k.age < 0.7 || k.hot > 0.02 || k.press > 0.01) && !F.s.dead; if (bleeding && bleeding.who === F.id && F.pose) bleeding.at = F.pose.getP('spine3', bleeding.at || V()).add(V(U(-0.05, 0.05), 0.02, U(-0.05, 0.05))); }
      },
      /** A new round keeps the marks on the floor. A new match clears them. */
      reset(all = false) { parts.length = drops.length = 0; bleeding = null; for (const b of bits) group.remove(b.m); bits.length = 0; if (all) { stains.length = 0; stainMesh.count = 0; } },
      setQuality(q) { quality = q; },
    };
    return api;
  }
  SB.Fx = { create };
})();
