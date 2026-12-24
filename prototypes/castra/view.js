// PROTOTYPE - NOT FOR PRODUCTION
// Draws the world: sun, ground, crowds (one instanced mesh a kind), buildings, dust and fire.
'use strict';
const view = {};
(() => {
  const canvas = document.getElementById('game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !CHEAP, preserveDrawingBuffer: CHEAP });
  renderer.shadowMap.enabled = !CHEAP; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene3 = new THREE.Scene(); scene3.background = new THREE.Color(0xf3d9ae); scene3.fog = new THREE.Fog(0xf3d9ae, 150, 380);
  const cam = new THREE.PerspectiveCamera(38, 16 / 9, 1, 700);
  const sun = new THREE.DirectionalLight(0xffe2b0, 3.1), SUN = new THREE.Vector3(-0.78, 0.5, 0.34).normalize();
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  scene3.add(sun, sun.target, new THREE.HemisphereLight(0xcfe0f5, 0xb98f5e, 1.55));
  const plain = new THREE.MeshLambertMaterial({ vertexColors: true });
  const look = view.look = { x: HOME.x + 10, z: HOME.z - 6, d: 66, yaw: 0 };

  function limbs(mat) { // legs, arms and engines move in the vertex shader, so a crowd costs one draw
    mat.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 aRig; attribute vec4 aAnim; varying float vHurt;
        vec3 swing(vec3 p, float a) { float c = cos(a), n = sin(a); vec2 q = p.yz - aRig.yz; return vec3(p.x, aRig.y + q.x * c - q.y * n, aRig.z + q.x * n + q.y * c); }`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vHurt = aAnim.w; float st = sin(aAnim.x) * 0.75 * aAnim.y;
        if (aRig.x > 4.5) transformed.z += sin(aAnim.z * 3.1416) * 1.3;
        else if (aRig.x > 3.5) transformed = swing(transformed, aAnim.z * 1.7);
        else if (aRig.x > 2.5) transformed = swing(transformed, sin(aAnim.z * 3.1416) * -1.0 + st * 0.25);
        else if (aRig.x > 1.5) transformed = swing(transformed, -st);
        else if (aRig.x > 0.5) transformed = swing(transformed, st);
        else transformed.y += abs(cos(aAnim.x)) * 0.09 * aAnim.y;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHurt;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(0.55, 0.4, 0.3) * vHurt;');
    };
    return mat;
  }
  const crowdMat = limbs(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const geo = {}, crowd = {};
  for (const k in FIGURES) {
    const g = geo[k] = FIGURES[k](), cap = ['onager', 'elephant', 'general', 'ram', 'chief'].includes(k) ? 80 : 460;
    const g2 = g.clone(), a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g2.setAttribute('aAnim', a);
    const m = new THREE.InstancedMesh(g2, crowdMat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = true; m.count = 0;
    crowd[k] = m; scene3.add(m);
  }
  for (const k in MODELS) geo[k] = MODELS[k]();
  for (const k in SCENERY) geo[k] = SCENERY[k]();
  view.geo = geo;

  // ---- Ground, hills, trees and crags: made once a match
  const land = new THREE.Group(), town = new THREE.Group(); scene3.add(land, town);
  const noise = (x, z) => Math.sin(x * 0.071 + 1.3) * Math.cos(z * 0.063 - 0.4) + 0.5 * Math.sin(x * 0.17 + z * 0.13) + 0.3 * Math.cos(z * 0.29 - x * 0.21);
  let vr = 7; const vrand = () => (vr = (vr * 16807) % 2147483647) / 2147483647; // looks only, never play
  function ground() {
    const g = new THREE.PlaneGeometry(560, 560, 190, 190).toNonIndexed(); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    const A = new THREE.Color(0xb9b266), B = new THREE.Color(0xa2a857), C = new THREE.Color(0xd8c07f), D = new THREE.Color(0xd9b67c), E = new THREE.Color(0xc7a878);
    const hill = (x, z) => { const o = Math.max(Math.abs(x), Math.abs(z)) - HALF; return o < 2 ? 0 : Math.min(1, o / 70) * (13 + 11 * noise(x * 1.7, z * 1.7)) * 1.6 + 1; };
    for (let i = 0; i < p.count; i++) p.setY(i, Math.max(0, hill(p.getX(i), p.getZ(i))));
    for (let i = 0; i < p.count; i += 3) {
      const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, n = noise(x, z);
      c.copy(n > 0.25 ? A : B).lerp(C, Math.max(0, Math.min(1, -n * 0.8)));
      let road = 99; // worn earth where the roads run
      for (const v of PASSES) { const m = along(v); road = Math.min(road, seg(x, z, HOME.x, HOME.z, m.x, m.z), seg(x, z, m.x, m.z, LAIR.x - 14, LAIR.z + 14)); }
      const near = Math.min(dist(x, z, HOME.x, HOME.z) - 11, dist(x, z, LAIR.x, LAIR.z) - 20);
      c.lerp(D, Math.max(0, Math.min(0.85, 1.2 - Math.min(road, Math.max(0, near)) / 3.2)));
      if (Math.max(Math.abs(x), Math.abs(z)) > HALF + 14) c.lerp(E, 0.55);
      c.multiplyScalar(0.94 + vrand() * 0.12);
      for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, plain); m.receiveShadow = true; scene3.add(m);
  }
  function seg(x, z, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return dist(x, z, ax + dx * t, az + dz * t); }
  ground();

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Z = new THREE.Vector3(), EU = new THREE.Euler();
  function scatter(kind, list, put) {
    const m = new THREE.InstancedMesh(geo[kind], plain, Math.max(1, list.length)); m.count = list.length; m.castShadow = m.receiveShadow = true;
    list.forEach((o, i) => { put(o); M.compose(P, Q, Z); m.setMatrixAt(i, M); }); m.computeBoundingSphere(); land.add(m);
  }
  let nodeCount = -1;
  function plant() {
    nodeCount = S.nodes.length;
    for (const c of [...land.children]) { land.remove(c); c.dispose(); }
    scatter('crag', S.rocks, o => { P.set(o.x, -0.2, o.z); Q.setFromEuler(EU.set(0, o.a, 0)); Z.set(o.s, o.s * o.h, o.s); });
    for (const k of ['olive', 'cypress', 'pine', 'marble', 'wheat']) scatter(k, S.nodes.filter(n => n.type === k), o => { P.set(o.x, 0, o.z); Q.setFromEuler(EU.set(0, o.a, 0)); const s = o.s * (k === 'marble' ? 1.15 : 1); Z.set(s, s, s); });
  }

  // ---- Buildings
  const meshes = new Map();
  function syncTown() {
    for (const [id, m] of meshes) if (!S.byId.has(id)) { town.remove(m); meshes.delete(id); }
    for (const b of S.buildings) {
      let m = meshes.get(b.id);
      if (!m) { m = new THREE.Mesh(geo[b.type], plain); m.castShadow = m.receiveShadow = true; m.position.set(b.x, 0, b.z); if (b.type === 'gate' && b.axis) m.rotation.y = Math.PI / 2; town.add(m); meshes.set(b.id, m); }
      m.scale.y = b.done ? 1 : 0.12 + 0.88 * b.prog;
      if (b.done && b.hp < b.max * 0.5 && vrand() < 0.25) {
        const x = b.x + (vrand() - 0.5) * b.hw * 1.6, z = b.z + (vrand() - 0.5) * b.hh * 1.6, y = b.d.tall * (0.3 + vrand() * 0.5);
        puff(x, y, z, 1, 0xff9a35, 0.5, 2.4, 0.6); puff(x, y + 0.6, z, 1, 0x5a4a42, 0.7, 2.6, 1.6);
      }
    }
  }

  // ---- Dust, fire, arrows, rings and bars
  const box = new THREE.BoxGeometry(1, 1, 1), parts = [], MAXP = 700;
  const dust = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial({ emissive: 0x332211 }), MAXP); dust.frustumCulled = false; dust.count = 0; dust.setColorAt(0, new THREE.Color(1, 1, 1)); scene3.add(dust);
  function puff(x, y, z, n, color, size, up = 2, life = 0.7, spread = 1.5) {
    for (let i = 0; i < n && parts.length < MAXP; i++) parts.push({ x, y, z, vx: (vrand() - 0.5) * spread * 2, vy: up * (0.4 + vrand()), vz: (vrand() - 0.5) * spread * 2, t: 0, T: life * (0.6 + vrand() * 0.8), s: size * (0.5 + vrand()), c: new THREE.Color(color), a: vrand() * 6 });
  }
  const arrowGeo = new Model().box(0.07, 0.07, 1.5, PAL.wood2, 0, 0, 0).box(0.2, 0.02, 0.3, PAL.marble, 0, 0, -0.65).done();
  const arrows = new THREE.InstancedMesh(arrowGeo, plain, 500), stones = new THREE.InstancedMesh(new Model().ball(0.5, PAL.stone, 0, 0, 0).done(), plain, 60);
  for (const m of [arrows, stones]) { m.frustumCulled = false; m.castShadow = true; m.count = 0; scene3.add(m); }
  const flat = (color, o) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false, fog: false });
  const ringG = new THREE.RingGeometry(0.86, 1.08, 18); ringG.rotateX(-Math.PI / 2);
  const rings = new THREE.InstancedMesh(ringG, flat(0xffe9a8, 0.9), 460); rings.frustumCulled = false; rings.count = 0; scene3.add(rings);
  const marks = new THREE.InstancedMesh(ringG, flat(0xffffff, 0.95), 24); marks.frustumCulled = false; marks.count = 0; marks.setColorAt(0, new THREE.Color(1, 1, 1)); scene3.add(marks);
  const quad = new THREE.PlaneGeometry(1, 1);
  const bars = [0x2a1c14, 0xffffff].map((c, i) => { const m = new THREE.InstancedMesh(quad, new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, fog: false }), 700); m.renderOrder = 5 + i; m.frustumCulled = false; m.count = 0; scene3.add(m); return m; });
  bars[1].setColorAt(0, new THREE.Color(1, 1, 1));
  const flag = new THREE.Mesh(new Model().cyl(0.07, 0.07, 4.4, 5, PAL.wood2, 0, 2.2, 0).box(1.1, 1.2, 0.08, PAL.crimson, 0, 3.3, 0).box(1.3, 0.12, 0.13, PAL.gold, 0, 3.95, 0).ball(0.2, PAL.gold, 0, 4.5, 0).done(), plain); flag.castShadow = true; scene3.add(flag);
  const okMat = new THREE.MeshLambertMaterial({ color: 0x9be08a, transparent: true, opacity: 0.65 }), noMat = new THREE.MeshLambertMaterial({ color: 0xe8604a, transparent: true, opacity: 0.6 });
  const ghosts = new THREE.Group(); scene3.add(ghosts);
  const pings = [];
  view.ping = (x, z, color) => { pings.push({ x, z, color: new THREE.Color(color), t: 0 }); if (pings.length > 20) pings.shift(); };
  view.ghost = list => { // [{type, x, z, ok, axis}]
    while (ghosts.children.length < list.length) ghosts.add(new THREE.Mesh(box, okMat));
    ghosts.children.forEach((m, i) => { const g = list[i]; m.visible = !!g; if (g) { m.geometry = geo[g.type]; m.material = g.ok ? okMat : noMat; m.position.set(g.x, 0.05, g.z); m.rotation.y = g.axis ? Math.PI / 2 : 0; } });
  };

  view.fresh = () => { for (const m of meshes.values()) town.remove(m); meshes.clear(); parts.length = pings.length = 0; plant(); };
  view.size = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(CHEAP ? 0.5 : Math.min(2, devicePixelRatio || 1)); renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  addEventListener('resize', view.size); view.size();

  const ray = new THREE.Raycaster(), V2 = new THREE.Vector2();
  view.groundAt = (sx, sy, y = 0) => { ray.setFromCamera(V2.set(sx / innerWidth * 2 - 1, 1 - sy / innerHeight * 2), cam); const o = ray.ray.origin, d = ray.ray.direction; if (d.y > -0.01) return null; const t = (y - o.y) / d.y; return { x: o.x + d.x * t, z: o.z + d.z * t }; };
  view.toScreen = (x, y, z) => { P.set(x, y, z).project(cam); return { x: (P.x + 1) / 2 * innerWidth, y: (1 - P.y) / 2 * innerHeight, in: P.z < 1 }; };
  view.place = () => {
    const pitch = 0.72 + Math.min(1, (look.d - 26) / 110) * 0.32, h = Math.sin(pitch) * look.d, b = Math.cos(pitch) * look.d;
    cam.position.set(look.x + Math.sin(look.yaw) * b, h, look.z + Math.cos(look.yaw) * b); cam.lookAt(look.x, 0, look.z); cam.updateMatrixWorld();
    const k = Math.min(110, 22 + look.d * 0.75), s = sun.shadow.camera; if (s.right !== k) { s.left = s.bottom = -k; s.right = s.top = k; s.near = 10; s.far = 330; s.updateProjectionMatrix(); }
    const fx = look.x - Math.sin(look.yaw) * look.d * 0.12, fz = look.z - Math.cos(look.yaw) * look.d * 0.12;
    sun.target.position.set(Math.round(fx), 0, Math.round(fz)); sun.position.copy(sun.target.position).addScaledVector(SUN, 150);
  };

  function poseCrowd(a) {
    for (const k in crowd) crowd[k].count = 0;
    const put = (kind, x, y, z, yaw, tilt, w, mv, atk, hurt) => {
      const m = crowd[kind], i = m.count; if (i >= m.instanceMatrix.count) return; m.count++;
      Q.setFromEuler(EU.set(0, yaw, tilt, 'YXZ')); P.set(x, y, z); Z.set(1, 1, 1); M.compose(P, Q, Z); M.toArray(m.instanceMatrix.array, i * 16);
      const t = m.geometry.attributes.aAnim.array; t[i * 4] = w; t[i * 4 + 1] = mv; t[i * 4 + 2] = atk; t[i * 4 + 3] = hurt;
    };
    for (const u of S.units) put(u.test ? 'legion_t' : u.kind, u.px + (u.x - u.px) * a, 0, u.pz + (u.z - u.pz) * a, u.yaw, 0, u.walk, u.moving, u.atk, u.hurt * 6);
    for (const c of S.corpses) { const f = Math.min(1, c.t * 3.2); put(c.kind, c.x, 0.15 * f - Math.max(0, c.t - 4.5) * 0.7, c.z, c.yaw, c.side * f * f * 1.5, 0, 0, 0, 0); }
    for (const k in crowd) { crowd[k].instanceMatrix.needsUpdate = true; crowd[k].geometry.attributes.aAnim.needsUpdate = true; }
  }
  const col = new THREE.Color();
  function poseBits(dt, a, sel) {
    let n = 0;
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += dt; if (p.t > p.T) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= dt * 1.6; if (p.y < 0.05) p.y = 0.05; }
    for (const p of parts) { const s = p.s * (1 - p.t / p.T); Q.setFromEuler(EU.set(p.a, p.a * 2 + p.t * 3, 0)); M.compose(P.set(p.x, p.y, p.z), Q, Z.set(s, s, s)); dust.setMatrixAt(n, M); dust.setColorAt(n++, p.c); }
    dust.count = n; dust.instanceMatrix.needsUpdate = true; dust.instanceColor.needsUpdate = true;
    arrows.count = stones.count = 0;
    for (const s of S.shots) {
      const m = s.type === 'arrow' ? arrows : stones; if (m.count >= m.instanceMatrix.count) continue;
      const f = Math.min(1, s.t / s.T), y = s.y + (s.y1 - s.y) * f + 4 * s.h * f * (1 - f), vy = (s.y1 - s.y) + 4 * s.h * (1 - 2 * f), dx = s.x1 - s.x0, dz = s.z1 - s.z0;
      Q.setFromEuler(EU.set(-Math.atan2(vy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ')); M.compose(P.set(s.x, y, s.z), Q, Z.set(1, 1, 1)); m.setMatrixAt(m.count++, M);
    }
    arrows.instanceMatrix.needsUpdate = stones.instanceMatrix.needsUpdate = true;
    n = 0; Q.identity();
    for (const u of sel) if (n < 460) { const r = u.k ? u.k.r * 1.45 : u.hw * 1.35; M.compose(P.set(u.k ? u.px + (u.x - u.px) * a : u.x, 0.12, u.k ? u.pz + (u.z - u.pz) * a : u.z), Q, Z.set(r, 1, r)); rings.setMatrixAt(n++, M); }
    rings.count = n; rings.instanceMatrix.needsUpdate = true;
    n = 0; for (let i = pings.length - 1; i >= 0; i--) { const p = pings[i]; p.t += dt; if (p.t > 0.7) pings.splice(i, 1); }
    for (const p of pings) { const r = 2.2 * (1 - p.t / 0.7) + 0.2; M.compose(P.set(p.x, 0.15, p.z), Q, Z.set(r, 1, r)); marks.setMatrixAt(n, M); marks.setColorAt(n++, p.color); }
    marks.count = n; marks.instanceMatrix.needsUpdate = true; if (marks.instanceColor) marks.instanceColor.needsUpdate = true;
    n = 0; const bar = (x, y, z, w, f) => {
      if (n >= 700) return; const h = look.d * 0.0036 + 0.06;
      M.compose(P.set(x, y, z), cam.quaternion, Z.set(w + 0.1, h + 0.1, 1)); bars[0].setMatrixAt(n, M);
      P.set(-w / 2 * (1 - f), 0, 0).applyQuaternion(cam.quaternion); P.x += x; P.y += y; P.z += z; M.compose(P, cam.quaternion, Z.set(Math.max(0.01, w * f), h, 1)); bars[1].setMatrixAt(n, M);
      bars[1].setColorAt(n++, col.set(f > 0.6 ? 0x9ccc4f : f > 0.3 ? 0xf0b43c : 0xe2513a));
    };
    for (const u of S.units) if (u.hp < u.max && (look.d < 90 || u.k.r > 1)) bar(u.px + (u.x - u.px) * a, u.k.r > 1.5 ? 5.9 : u.k.cls === 'cav' || u.kind === 'general' ? 3.9 : 2.8, u.pz + (u.z - u.pz) * a, u.k.r * 1.9, Math.max(0, u.hp / u.max));
    for (const b of S.buildings) if (b.hp < b.max && (b.done || b.team === ROME)) bar(b.x, b.d.tall + 1, b.z, Math.max(1.8, b.hw * 1.3), b.done ? Math.max(0, b.hp / b.max) : b.prog);
    for (const m of bars) { m.count = n; m.instanceMatrix.needsUpdate = true; } bars[1].instanceColor.needsUpdate = true;
  }
  view.effects = e => {
    if (e.k === 'hit') puff(e.x, 1.2, e.z, 1, 0xfff0c8, 0.22, 2, 0.25);
    else if (e.k === 'die') puff(e.x, 0.4, e.z, 4, 0xd6bb8a, 0.5, 1.2, 0.7);
    else if (e.k === 'smash') puff(e.x, 0.4, e.z, 12, 0xcdb48a, 0.75, 3.4, 0.9, 3);
    else if (e.k === 'raze') { puff(e.x, 1.5, e.z, 26 + e.s * 8, 0xc9b28e, 1.5, 4, 1.7, 1.5 + e.s); puff(e.x, 1.5, e.z, 14, 0xff9a35, 0.9, 5, 1.1, 1 + e.s); }
    else if (e.k === 'built') puff(e.x, 0.5, e.z, 16, 0xf2ead9, 0.6, 2.4, 0.9, 3);
    else if (e.k === 'chop') puff(e.x, 1, e.z, 1, e.kind === 'wood' ? 0x9a7448 : e.kind === 'stone' ? 0xf2ead9 : 0xe6bd4f, 0.3, 2.2, 0.5);
    else if (e.k === 'tap') puff(e.x + vrand() * 2 - 1, 1.2, e.z + vrand() * 2 - 1, 1, 0xe9dcc0, 0.3, 2, 0.4);
  };
  view.draw = (dt, a, sel) => {
    if (S.nodes.length !== nodeCount) plant();
    syncTown(); view.place(); poseCrowd(a); poseBits(dt, a, sel);
    flag.position.set(S.rally.x, 0, S.rally.z); renderer.render(scene3, cam);
  };

  // ---- Button pictures and the figures page, from the same models
  const studio = new THREE.Scene(); studio.add(new THREE.HemisphereLight(0xffffff, 0xb98f5e, 2)); const key = new THREE.DirectionalLight(0xffe9c8, 2.8); key.position.set(-3, 5, 4); studio.add(key);
  view.thumb = kind => {
    const m = new THREE.Mesh(geo[kind], plain), b = ['worker', 'legion', 'spear', 'archer'].includes(kind) ? { center: new THREE.Vector3(0, 1.25, 0.1), radius: 1.3 } : geo[kind].boundingSphere, c = new THREE.PerspectiveCamera(28, 1, 0.1, 100), d = b.radius * (b.radius > 3 ? 3.7 : 3.9);
    c.position.set(b.center.x + d * 0.55, b.center.y + d * 0.42, b.center.z + d * 0.75); c.lookAt(b.center); studio.add(m);
    renderer.setPixelRatio(1); renderer.setSize(112, 112, false); renderer.setClearColor(0, 0); renderer.render(studio, c); const url = canvas.toDataURL(); studio.remove(m); return url;
  };
  view.figures = () => {
    studio.background = new THREE.Color(0xe9cf9f); const names = Object.keys(FIGURES), out = [];
    cam.position.set(0, 24, 35); cam.lookAt(0, 0.6, 1); cam.updateMatrixWorld();
    names.forEach((k, i) => { const row = Math.floor(i / 8), n = row ? names.length - 8 : 8, x = ((i % 8) - (n - 1) / 2) * 4.6, z = row * 13 - 6; const m = new THREE.Mesh(geo[k], plain); m.position.set(x, 0, z); m.rotation.y = 0.55; studio.add(m); const p = view.toScreen(x, 0, z + 1.6); out.push({ k, x: p.x, y: p.y }); });
    renderer.render(studio, cam); return out;
  };
})();
