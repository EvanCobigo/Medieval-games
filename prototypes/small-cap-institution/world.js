// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does running a professional firm that grows from a storefront into an institution make practicing more engaging?
// Date: 2026-12-29
// The office, the town, the light and everyone in it. Reads the state of the firm and never changes it; knows nothing about the next month.
// It also keeps quiet about news: a crash shows here only once the player has read about it (known), and nobody talks of stories or of what to buy.
// The camera stands at (target + (sin yaw, cos yaw) x reach): yaw is in radians, 0 looks from the front wall to the back, 45 degrees is the start view.
window.World = (() => {
  const M = Models, L = LOOK, C = L.C, { SINK, BONE, BONES, BODY, hash } = M, PI = Math.PI, v = k => L[k].value;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const usd = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');

  // ---- Shared shader numbers
  const U = { uSink: { value: new Float32Array(8) }, uSize: { value: new Float32Array(8).fill(1) }, uFade: { value: new Float32Array(64).fill(1) }, uHall: { value: new THREE.Vector2(12.22, 6) }, uTintC: { value: Array.from({ length: 8 }, () => new THREE.Vector4(1, 1, 1, 0)) },
    uLight: { value: new THREE.Vector3(1, 1, 1) }, uNight: { value: new THREE.Vector3(1, 1, 1) }, uGlow: { value: 0 }, uGlowC: { value: new THREE.Vector3(1, 0.8, 0.4) }, uPool: { value: 0 }, uSkyC: { value: new THREE.Vector3(0.3, 0.6, 0.8) }, uFar: { value: new THREE.Vector2(21, 44) } };
  /** Adds our own steps to a three.js material: things that sink, grow, take a season's colour, glow at night and melt into the sky.
      f: kit (has pivots and keys), fade, clear (see-through colours), paint (vertex colours), depth (shadow pass). */
  function kit(mat, f) {
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      let pars = 'uniform vec2 uFar;\nuniform vec2 uHall;\nvarying vec3 vKit;\n', move = '', col = '';
      if (f.kit) {
        pars += 'attribute vec3 aPiv;\nattribute vec4 aKey;\nuniform float uSink[8];\nuniform float uSize[8];\nuniform float uFade[64];\nuniform vec4 uTintC[8];\nuniform float uPool;\n';
        move = `{ int ks = int(aKey.y + 0.5); float g = uSize[ks];
          if (ks == 1) { float w = fract(aPiv.x * 0.37 + aPiv.z * 0.61); g = clamp(g * 1.7 - w * 0.7, 0.0, 1.0); float q = g - 1.0; g = g <= 0.0 ? 0.0 : 1.0 + 2.4 * q * q * q + 1.4 * q * q; }
          transformed = aPiv + (transformed - aPiv) * g; transformed.y -= uSink[int(aKey.x + 0.5)]; }\n`;
        if (f.paint) col = f.clear ? 'if (aKey.w > 4.5) vColor.a *= uPool;\n' : 'vec4 tc = uTintC[int(aKey.w + 0.5)]; vColor.rgb = mix(vColor.rgb, tc.rgb, tc.a);\n';
      }
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + pars).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + move).replace('#include <color_vertex>', '#include <color_vertex>\n' + col);
      if (f.depth) return;
      s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        { vec3 kp = (modelMatrix * vec4(transformed, 1.0)).xyz; vec2 o = max(vec2(-0.22) - kp.xz, kp.xz - vec2(uHall.x)); vKit = vec3(smoothstep(uFar.x, uFar.y, length(kp.xz - vec2(uHall.y))), ${f.out ? '1.0' : f.kit ? '0.0' : 'step(0.0, max(o.x, o.y))'}, ${f.kit ? 'uFade[int(aKey.z + 0.5)]' : '1.0'}); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vKit;\nuniform vec3 uLight; uniform vec3 uNight; uniform float uGlow; uniform vec3 uGlowC; uniform vec3 uSkyC;\n')
        .replace('#include <opaque_fragment>', `outgoingLight *= uLight * mix(vec3(1.0), uNight, vKit.y);
          ${f.paint && !f.clear ? 'outgoingLight = mix(outgoingLight, uGlowC, (1.0 - vColor.a) * uGlow);' : ''}
          outgoingLight = mix(outgoingLight, uSkyC, vKit.x);
          ${f.clear ? 'diffuseColor.a *= vKit.z * (1.0 - vKit.x);' : 'diffuseColor.a = vKit.z;'}
          #include <opaque_fragment>`);
    };
    const id = 'kit' + ['kit', 'fade', 'clear', 'paint', 'depth', 'out'].map(k => f[k] ? 1 : 0).join(''); mat.customProgramCacheKey = () => id; return mat;
  }
  // A smooth 3 x 3 shadow edge in place of the library's grainy one
  const chunk = THREE.ShaderChunk, at0 = chunk.shadowmap_pars_fragment.indexOf('float phi = interleavedGradientNoise'), at1 = chunk.shadowmap_pars_fragment.indexOf(') * 0.2;', at0);
  if (at0 > 0 && at1 > 0) {
    let sum = ''; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) sum += `${sum ? '+ ' : ''}texture(shadowMap, vec3(shadowCoord.xy + vec2(${x}.0, ${y}.0) * radius, shadowCoord.z)) * ${(2 - Math.abs(x)) * (2 - Math.abs(y))}.0 `;
    chunk.shadowmap_pars_fragment = chunk.shadowmap_pars_fragment.slice(0, at0) + `shadow = (${sum}) / 16.0;` + chunk.shadowmap_pars_fragment.slice(at1 + 8);
  }

  let renderer, scene, sun, fill, mats, pic, picTex, movers, skel, townMeshes = [], staticMeshes = {}, ghostMesh, ghostTiles; const ends = [];
  let S0 = null, known = 0, have = new Set(), layoutKey = '', pop = 1, clock = 0, real = 0, lastReal = 0, frame = 0, alive = false, dirty = true, moved = true, lightFx = null, lightT = 0, speed = 1, quiet = false, blink = 0, carT = 0;
  const wall = { left: 0, back: 0, l: false, b: false }, town = new Float32Array(7), townOn = [false, false, false, false, false, false, false];

  // ---- Building meshes from lists of triangles
  const packed = B => { const out = {}; for (const k in B.layers) { const o = B.layers[k]; out[k] = { n: o.pos.length / 3, pos: new Float32Array(o.pos), nor: Int8Array.from(o.nor, x => Math.round(x * 127)), col: Uint16Array.from(o.col, x => Math.round(clamp(x, 0, 1) * 65535)), piv: new Float32Array(o.piv), key: new Uint8Array(o.key), uv: new Float32Array(o.uv), bone: new Uint16Array(o.bone) }; } return out; };
  const SETS = { solid: 'pos nor col piv key', tall: 'pos nor col piv key', clear: 'pos col piv key', screen: 'pos uv piv key', move: 'pos nor col bone' };
  const ATTR = { pos: ['position', 3, false], nor: ['normal', 3, true], col: ['color', 4, true], piv: ['aPiv', 3, false], key: ['aKey', 4, false], uv: ['uv', 2, false] };
  /** Joins parts (packed layers) into one geometry. fresh parts are marked so they pop up. */
  function join(parts, layer) {
    let n = 0; for (const p of parts) n += p.d[layer] ? p.d[layer].n : 0; const g = new THREE.BufferGeometry(); if (!n) return null;
    for (const k of SETS[layer].split(' ')) {
      if (k === 'bone') { const a = new Uint16Array(n * 4), w = new Uint8Array(n * 4); let i = 0; for (const p of parts) if (p.d[layer]) for (const b of p.d[layer].bone) { a[i * 4] = b; w[i * 4] = 255; i++; } g.setAttribute('skinIndex', new THREE.BufferAttribute(a, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4, true)); continue; }
      const [name, size, norm] = ATTR[k], T = parts.find(p => p.d[layer]).d[layer][k].constructor, a = new T(n * size); let i = 0;
      for (const p of parts) { const d = p.d[layer]; if (!d) continue; a.set(d[k], i); if (k === 'key' && p.fresh) for (let q = i + 1; q < i + d[k].length; q += 4) a[q] = 1; i += d[k].length; }
      g.setAttribute(name, new THREE.BufferAttribute(a, size, norm));
    }
    return g;
  }
  let catalogue = null; const cache = {};
  function buildItem(it) { const B = M.Builder(); B.pivot = it.pivot || [0, 0, 0]; B.sink = it.sink || 0; if (it.tall) { B.layer = 'tall'; B.fade = it.fade; } it.f(B); return packed(B); }

  // ---- Rooms, furniture and where you can walk
  let SIZE = 12, level = 0; // tiles a side of the office now, and how many times it has moved up
  const W = 24, solid = new Uint8Array(W * W), slow = new Uint8Array(W * W), wallE = new Uint8Array(W * W), wallS = new Uint8Array(W * W), T = (x, y) => y * W + x;
  const has = k => have.has(k), ORDER = ['bram', 'posy', 'mabel', 'office', 'idris', 'meeting', 'full', 'clara', 'dev', 'helena', 'nora', 'soren', 'hq1', 'hq2', 'hq3'];
  /** Every part of the floor opens one of the five areas. The first that holds a point wins, so the news desk comes before the floor around it. */
  const AREAS = [
    { id: 'area-hall', go: 'trading', name: 'Trading hall', r: [12, 0, 18, 12], step: 'hq1' }, { id: 'area-newsroom', go: 'news', name: 'Newsroom', r: [12, 12, 18, 18], step: 'hq1' }, { id: 'area-advice', go: 'clients', name: 'Client advisory', r: [0, 12, 12, 18], step: 'hq1' },
    { id: 'area-board', go: 'accounts', name: 'Boardroom', r: [18, 0, 24, 9], step: 'hq2' }, { id: 'area-vault', go: 'accounts', name: 'Vault', r: [18, 9, 24, 18], step: 'hq2' }, { id: 'area-lobby', go: 'hr', name: 'Main lobby', r: [0, 18, 24, 24], step: 'hq2' },
    { id: 'area-news', go: 'news', name: 'News desk', r: [0, 3, 4, 7] }, { id: 'area-floor', go: 'trading', name: 'Trading floor', r: [0, 0, 6, 6] }, { id: 'area-office', go: 'accounts', name: 'My office', r: [7, 0, 12, 4], step: 'office' }, { id: 'area-meeting', go: 'clients', name: 'Meeting room', r: [7, 5, 12, 8], step: 'meeting' },
    { id: 'area-reception', go: 'clients', name: 'Front desk', r: [0, 7, 6, 12] }, { id: 'area-break', go: 'hr', name: 'HR corner', r: [6, 9, 10, 12] }, { id: 'area-servers', go: 'trading', name: 'Server corner', r: [10, 9, 12, 12] }];
  /** The floor point under each sign. */
  const PLACES = { news: [1.4, 4.4], trading: [4, 0.4], clients: [3.5, 9], hr: [8, 10.3], accounts: [8.2, 2.4] };
  const PLACES_AT = { news: [[1.4, 4.4], [15, 14.6], [15, 14.6]], trading: [[4, 0.4], [15, 3], [15, 3]], clients: [[3.5, 9], [6, 15], [6, 15]], hr: [[8, 10.3], [8, 10.3], [5.5, 20.4]], accounts: [[8.2, 2.4], [8.2, 2.4], [21.5, 4.7]] };
  /** Follows the address: how big the floor is, how high the walls are, and where each sign stands. */
  function move(S) {
    const n = Sim.hqLevel(S); level = n; SIZE = [12, 18, 24, 24][n]; for (const k in PLACES) { const q = PLACES_AT[k][Math.min(n, 2)]; PLACES[k][0] = q[0]; PLACES[k][1] = q[1]; } U.uHall.value.set(SIZE + 0.22, SIZE / 2); U.uSink.value[7] = n ? 60 : 0;
    if (!sun) return; const r = v('shadow_reach') + (SIZE - 12) * v('shadow_grow'), c = sun.shadow.camera; sun.target.position.set(SIZE / 2, 0, SIZE / 2); sun.target.updateMatrixWorld(); if (c.right !== r) { Object.assign(c, { left: -r, right: r, top: r, bottom: -r, far: 55 + r }); c.updateProjectionMatrix(); const px = v('shadow_size') * (n ? 2 : 1); if (sun.shadow.mapSize.x !== px) { sun.shadow.mapSize.set(px, px); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } } dirWas.set(0, 0, 0);
  }
  function grid(S) {
    solid.fill(0); slow.fill(0); wallE.fill(0); wallS.fill(0); const s = (...a) => { for (let i = 0; i < a.length; i += 2) solid[T(a[i], a[i + 1])] = 1; }, c = (...a) => { for (let i = 0; i < a.length; i += 2) slow[T(a[i], a[i + 1])] = 1; };
    s(0, 0, 0, 2, 5, 0, 5, 1, 9, 1, 10, 1); for (const d of S.desks) { s(d.x, d.y, d.x + 1, d.y); c(d.x, d.y + 1); }
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (x >= SIZE || y >= SIZE) solid[T(x, y)] = 1;
    if (level) { for (let r = 0; r < 3; r++) { s(13, 2 + r * 3, 14, 2 + r * 3, 15, 2 + r * 3, 16, 2 + r * 3); c(13, 3 + r * 3, 15, 3 + r * 3); } for (let k = 0; k < 3; k++) { s(1 + k * 4, 15, 2 + k * 4, 15); c(1 + k * 4, 14, 1 + k * 4, 16, 2 + k * 4, 16); } for (const x of [3, 7]) for (let y = 13; y < 17; y++) wallE[T(x, y)] = 1; s(13, 11, 17, 11, 11, 13, 0, 17, 13, 12, 14, 12, 15, 12, 16, 12, 13, 15, 14, 15, 15, 15, 16, 15); c(13, 16, 15, 16); }
    if (level > 1) { for (const y of [0, 1, 2, 5, 6, 7, 8]) wallE[T(18, y)] = 1; for (let x = 19; x < 24; x++) wallS[T(x, 8)] = 1; for (let y = 2; y < 8; y++) s(20, y, 21, y, 22, y); for (let x = 19; x < 24; x++) s(x, 10, x, 11, x, 16); s(2, 18, 8, 18, 13, 18, 19, 18, 3, 20, 4, 20, 5, 20, 6, 20, 7, 20, 0, 23, 10, 23, 16, 23, 23, 23, 23, 19); c(4, 19); for (let x = 18; x < 22; x++) s(x, 20, x, 21, x, 22); } if (level > 2) for (let x = 12; x < 15; x++) s(x, 20, x, 21, x, 22);
    if (!level) { if (has('clara')) { s(3, 6, 4, 6); c(3, 7); } if (has('nora')) { s(1, 5, 2, 5); c(1, 6); } }
    s(3, 9, 4, 9, 7, 9, 1, 11, 2, 11, 11, 10, 6, 9); c(3, 8); if (has('bram')) s(0, 10); if (!has('posy')) s(7, 10, 8, 10, 9, 10); if (!has('desk2')) c(0, 7, 0, 8);
    if (has('posy')) { s(8, 9, 9, 9, 7, 11); c(6, 11, 8, 11); } if (has('mabel')) s(6, 0);
    if (has('office')) { s(7, 0, 11, 0, 11, 3); c(9, 0, 8, 3); wallE[T(6, 0)] = wallE[T(6, 1)] = wallE[T(6, 3)] = 1; for (let x = 7; x < 12; x++) wallS[T(x, 3)] = 1; } else { s(11, 2, 10, 3); wallE[T(6, 0)] = wallE[T(6, 1)] = wallE[T(6, 3)] = 1; for (let x = 7; x < 12; x++) wallS[T(x, 3)] = 1; }
    if (has('idris')) { s(11, 9, 11, 11); c(10, 11); }
    if (has('meeting')) { s(8, 6, 9, 6, 10, 6, 9, 5); c(8, 5, 10, 5, 8, 7, 10, 7); wallE[T(6, 5)] = wallE[T(6, 7)] = 1; for (let x = 7; x < 12; x++) wallS[T(x, 4)] = wallS[T(x, 7)] = 1; }
    if (has('full') && !level) s(11, 4, 11, 8); if (has('full')) s(5, 7, 0, 11, 5, 11, 11, 7, 11, 5);
    // Corners you can only reach past somebody's chair: one visitor at a time
    pocket.fill(1); const q = [T(0, 9)]; pocket[q[0]] = 0; while (q.length) { const i = q.pop(), x = i % W, y = (i / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (open(x, y, nx, ny) && !slow[T(nx, ny)] && pocket[T(nx, ny)]) { pocket[T(nx, ny)] = 0; q.push(T(nx, ny)); } } }
  }
  const pocket = new Uint8Array(W * W);
  /** Places to stand or sit. x, y is the tile; px, pz the exact spot; turn is where you face; chair is a rolling chair, seat a fixed one. */
  const SPOT = {}, spot = (name, x, y, px, pz, turn, o) => { SPOT[name] = { name, x, y, px, pz, turn, sit: false, chair: -1, need: null, ...o }; };
  const N = PI, E = PI / 2, Wt = -PI / 2, So = 0;
  spot('coffee', 1, 2, 1.36, 2.42, Wt); spot('window', 0, 1, 0.48, 1.1, Wt); spot('files', 1, 0, 1.38, 0.52, Wt); spot('board', 2, 0, 2.6, 0.95, N); spot('water', 4, 0, 4.68, 0.45, E); spot('plant', 5, 2, 5.52, 2.4, N);
  spot('ledger', 6, 1, 6.5, 1.04, N, { need: 'mabel' }); spot('front', 3, 8, 3.52, 8.8, So, { sit: true, chair: 3, need: 'bram' }); spot('welcome', 1, 9, 1.75, 9.5, Wt, { need: 'bram' }); spot('sofa', 1, 10, 1.8, 10.66, So, { need: 'bram' }); spot('pace1', 5, 8, 5.4, 8.5, E, { need: 'bram' });
  spot('kettle', 7, 10, 7.4, 10.06, N, { need: 'posy' }); spot('sink', 8, 10, 8.6, 10.06, N, { need: 'posy' }); spot('fridge', 9, 10, 9.4, 10.1, N, { need: 'posy' }); spot('stool1', 6, 11, 6.55, 11.5, E, { sit: true, need: 'posy' }); spot('stool2', 8, 11, 8.45, 11.5, Wt, { sit: true, need: 'posy' });
  spot('racks', 10, 10, 10.56, 10.7, E, { need: 'idris' }); spot('racktalk', 10, 11, 10.45, 11.45, 2.2, { sit: true, need: 'idris' }); spot('parts', 10, 10, 10.55, 10.6, 0.8, { need: 'idris' }); // in the open, so the racks never hide him from the start view
  spot('think', 9, 0, 9.74, 0.84, So, { sit: true, chair: 4, need: 'office' }); spot('armchair', 8, 3, 8.45, 3.36, 2.75, { sit: true, need: 'office' }); spot('safe', 10, 3, 10.72, 3.5, E, { need: 'office' }); spot('view', 8, 0, 8.6, 0.62, N, { need: 'office' });
  spot('meet1', 8, 5, 8.5, 5.62, So, { sit: true, need: 'meeting' }); spot('meet2', 8, 7, 8.5, 7.38, N, { sit: true, need: 'meeting' }); spot('bell', 3, 10, 3.55, 10.45, N);
  const chairs = [0, 1, 2, 3, 4].map(() => ({ on: false, x: 0, z: 0, turn: 0, roll: 0, want: 0 }));
  function seats(S) {
    const L = level, sit = { sit: true }; if (L) { spot('adv0', 1, 14, 1.98, 14.5, So, sit); spot('adv1', 5, 14, 5.98, 14.5, So, sit); spot('adv2', 9, 14, 9.98, 14.5, So, sit); spot('news0', 13, 16, 13.98, 16.58, N, sit); spot('news1', 15, 16, 16.18, 16.58, N, sit); for (let k = 0; k < 3; k++) spot('wait' + k, 2 + k * 4, 16, 2.48 + k * 4, 16.58, N, sit); }
    else { spot('adv0', 3, 7, 3.55, 7.38, N, sit); spot('news0', 1, 6, 1.6, 6.38, N, sit); [[1, 9, 1.5, 9.9, 1.2], [2, 10, 2.5, 10.6, 1.9], [4, 10, 4.6, 10.6, N]].forEach((q, k) => spot('wait' + k, ...q)); }
    if (L) for (let k = 0; k < 6; k++) spot('bank' + k, 13 + (k % 2) * 2, 3 + (k >> 1) * 3, 13.98 + (k % 2) * 2, 3.58 + (k >> 1) * 3, N, sit); if (L > 1) { spot('lobby', 4, 19, 4.6, 19.74, So, sit); spot('vaultspot', 21, 13, 21.5, 13.9, N); spot('boardspot', 19, 4, 19.5, 4.5, E); }
    for (let k = 0; k < 3; k++) { const d = S.desks[k], c = chairs[k]; c.on = !!d; if (!d) continue; spot('desk' + k, d.x, d.y + 1, d.x + 0.54, d.y + 1.18, N, { sit: true, chair: k }); c.x = d.x + 0.54; c.z = d.y + 1.18; c.turn = N; spot('bills' + k, d.x + 1, d.y + 1, d.x + 1.5, d.y + 1.36, N); }
    chairs[3].on = true; chairs[3].x = 3.52; chairs[3].z = 8.8; chairs[3].turn = So; chairs[4].on = has('office'); chairs[4].x = 9.74; chairs[4].z = 0.84; chairs[4].turn = So;
  }

  /** Puts the furniture meshes together again after something arrived. fresh: names of steps that arrive now. */
  function layout(S, fresh) {
    const od = 1, parts = [], out = [];
    move(S); grid(S); seats(S); for (const it of catalogue) if ((!it.step || has(it.step)) && !(it.and && !has(it.and)) && !(it.until && has(it.until))) (it.out ? out : parts).push({ d: it.d || (it.d = buildItem(it)), fresh: it.step && !it.still && fresh.has(it.step) });
    S.desks.forEach((d, k) => { const q = [k, d.x, d.y, od === k].join(); parts.push({ d: cache[q] || (cache[q] = (() => { const B = M.Builder(); M.desk(B, d.x, d.y, k, od === k); return packed(B); })()), fresh: k === 2 && fresh.has('desk2') }); });
    for (const k of ['solid', 'tall', 'clear', 'screen']) { const g = join(parts, k), m = staticMeshes[k]; m.geometry.dispose(); m.visible = !!g; m.geometry = g || new THREE.BufferGeometry(); }
    for (const [k, id] of [['solid', 'grounds'], ['screen', 'groundsPic']]) { const g = join(out, k), m = staticMeshes[id]; m.geometry.dispose(); m.visible = !!g; m.geometry = g || new THREE.BufferGeometry(); }
    moved = dirty = true; aims = null;
  }

  // ---- The price board, desk screens and whiteboard: redrawn only when prices change
  const FONT = '"Inter", system-ui, sans-serif';
  /** The board gives plain prices, A to Z, with no arrows: what moved, and why, is for the desks below. The screens show only what you own. */
  function paint(S) {
    const c = pic.getContext('2d'), P = M.PIC, tri = (x, y, up, r) => { const k = up ? -1 : 1; c.beginPath(); c.moveTo(x - r, y - k * r * 0.7); c.lineTo(x + r, y - k * r * 0.7); c.lineTo(x, y + k * r * 0.8); c.fill(); }; c.fillStyle = C.ink; c.fillRect(0, 0, 1024, 1024); c.textBaseline = 'middle';
    const [bx, by, bw, bh] = P.board, band = known === 1 || known === 2 ? 52 : 0, rh = (bh - band - 16) / 5, cw = bw / 3, keyOf = i => i < 12 ? S.co[i].key : ['FUND', 'GOLD', 'BOND'][i - 12], az = [...Array(15).keys()].sort((a, b) => keyOf(a) < keyOf(b) ? -1 : 1);
    if (band) { c.fillStyle = C.brick; c.fillRect(bx, by, bw, band); c.fillStyle = C.paper; c.font = '700 34px ' + FONT; c.textAlign = 'center'; c.fillText(known === 1 ? 'Prices fell hard this month' : 'Prices fell hard last month', bx + bw / 2, by + band / 2 + 3); }
    az.forEach((i, n) => {
      const x = bx + (n % 3) * cw + 18, y = by + band + 8 + Math.floor(n / 3) * rh + rh / 2 + 3;
      if (Math.floor(n / 3) % 2) { c.fillStyle = C.night; c.globalAlpha = 0.45; c.fillRect(bx + (n % 3) * cw, y - 3 - rh / 2, cw, rh); c.globalAlpha = 1; }
      c.textAlign = 'left'; c.font = '700 38px ' + FONT; c.fillStyle = C.gold; c.fillText(keyOf(i), x, y); if (!(S.p[i] > 0)) return; c.textAlign = 'right'; c.fillStyle = C.paper; c.font = '600 38px ' + FONT; c.fillText(S.p[i].toFixed(S.p[i] >= 1000 ? 0 : 2), x + cw - 36, y);
    });
    const line = (box, d, col, pad, lo, hi, w) => { const n = d.length; c.beginPath(); for (let i = 0; i < n; i++) { const x = box[0] + pad + (box[2] - 2 * pad) * i / Math.max(1, n - 1), y = box[1] + box[3] - pad - (d[i] - lo) / (hi - lo || 1) * (box[3] - 2 * pad); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.lineWidth = w; c.lineJoin = 'round'; c.strokeStyle = col; c.stroke(); };
    const own = Sim.holdings(S).sort((a, b) => a - b);
    P.mon.forEach((b, k) => {
      if (k > 6) return; c.save(); c.beginPath(); c.rect(...b); c.clip(); c.fillStyle = C.night; c.fillRect(...b);
      if (!own.length) { c.textAlign = 'center'; c.fillStyle = C.gold; c.font = '800 44px ' + FONT; c.fillText('Small Cap', b[0] + b[2] / 2, b[1] + b[3] / 2 + 4); c.restore(); return; }
      const i = own[k % own.length], d = S.hist[i].filter(p => p > 0).slice(-13), up = d[d.length - 1] >= d[0], lo = Math.min(...d), hi = Math.max(...d), col = up ? C.mint : C.coral; line([b[0], b[1] + 34, b[2], b[3] - 34], d, col, 16, lo, hi, 9);
      c.textAlign = 'left'; c.font = '700 30px ' + FONT; c.fillStyle = C.paper; c.fillText(keyOf(i), b[0] + 14, b[1] + 26); c.fillStyle = col; tri(b[0] + b[2] - 26, b[1] + 23, up, 11); c.restore();
    });
    const w = P.white, y = S.worthLog.slice(-60), lo = Math.min(...y), hi = Math.max(...y, lo + 1); c.fillStyle = C.paper; c.fillRect(...w); c.save(); c.beginPath(); c.rect(...w); c.clip(); c.strokeStyle = C.mist; c.lineWidth = 4; c.beginPath(); c.moveTo(w[0] + 34, w[1] + 60); c.lineTo(w[0] + 34, w[1] + w[3] - 28); c.lineTo(w[0] + w[2] - 24, w[1] + w[3] - 28); c.stroke();
    line([w[0] + 10, w[1] + 56, w[2] - 20, w[3] - 64], y, C.blue, 28, lo, hi, 9); c.font = '700 40px ' + FONT; c.textAlign = 'left'; c.fillStyle = C.ink; c.fillText('The firm', w[0] + 44, w[1] + 36); c.restore();
    const nm = P.name; c.fillStyle = C.navy; c.fillRect(...nm); c.fillStyle = '#E3C98F'; c.font = '600 58px Georgia, "Times New Roman", serif'; c.textAlign = 'center'; if ('letterSpacing' in c) c.letterSpacing = '10px'; c.fillText('SMALL CAP', nm[0] + nm[2] / 2 + 5, nm[1] + nm[3] / 2 + 4); if ('letterSpacing' in c) c.letterSpacing = '0px';
    const tk = P.tick; c.save(); c.beginPath(); c.rect(...tk); c.clip(); c.fillStyle = '#0A1420'; c.fillRect(...tk); c.textAlign = 'left'; c.font = '600 30px ' + FONT; [0, 3, 6, 9].forEach((i, n) => { const x = tk[0] + 12 + n * 128, up = S.p[i] >= S.prev[i]; c.fillStyle = '#E7EDF5'; c.fillText(keyOf(i).slice(0, 4), x, tk[1] + 30); c.fillStyle = up ? C.mint : C.coral; if (S.p[i] > 0) tri(x + 100, tk[1] + 28, up, 9); }); c.restore();
    picTex.needsUpdate = true; dirty = true;
  }

  // ---- Walking
  const cost = new Float32Array(W * W), from = new Int16Array(W * W), done = new Uint8Array(W * W);
  const open = (x, y, nx, ny) => { // may someone step between two neighbouring tiles
    if (nx < 0 || ny < 0 || nx >= W || ny >= W || solid[T(nx, ny)]) return false;
    if (nx !== x && ny === y) return !wallE[T(Math.min(x, nx), y)]; if (ny !== y && nx === x) return !wallS[T(x, Math.min(y, ny))];
    return !solid[T(nx, y)] && !solid[T(x, ny)] && !slow[T(nx, y)] && !slow[T(x, ny)] && open(x, y, nx, y) && open(x, y, x, ny) && open(nx, y, nx, ny) && open(x, ny, nx, ny); };
  /** Fills a.way with the tiles from a's tile to (x, y). Others who stand still are walked around; false when there is no way. */
  function route(a, x, y, strict) {
    const goal = T(x, y), start = a.tile; a.way.length = 0; a.step = 0; if (goal === start) return true;
    cost.fill(1e9); done.fill(0); from.fill(-1); cost[start] = 0;
    for (;;) {
      let c = -1, best = 1e9; for (let i = 0; i < W * W; i++) if (!done[i] && cost[i] < best) { best = cost[i]; c = i; } if (c < 0) return false; if (c === goal) break; done[c] = 1; const cx = c % W, cy = (c / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const nx = cx + dx, ny = cy + dy; if (!open(cx, cy, nx, ny)) continue; const n = T(nx, ny); let w = dx && dy ? 1.42 : 1;
        if (n !== goal) { if (slow[n]) w += 30; if (nick && nick.tile === n) w += 14; for (const p of people) if (p.on && p !== a && p.tile === n) { if (strict || p.sitting > 0.1) { w += 200; } else if (!p.way.length) w += 25; } }
        if (cost[c] + w < cost[n]) { cost[n] = cost[c] + w; from[n] = c; }
      }
    }
    for (let i = goal; i !== start; i = from[i]) a.way.push(i); a.way.reverse(); return true;
  }

  // ---- People
  const JOB = { me: ['You', 'Runs the firm'], odette: ['Odette Finch', 'Analyst'], bram: ['Bram Tulley', 'Front desk'], posy: ['Posy Lindqvist', 'Errands and kitchen'], mabel: ['Mabel Okoro', 'Bookkeeper'], idris: ['Idris Vane', 'Servers'], guest: ['Post', 'Visitor'],
    clara: ['Clara Reyes', 'Junior adviser'], dev: ['Dev Malhotra', 'Adviser'], helena: ['Helena Strand', 'Senior adviser'], nora: ['Nora Whitlock', 'News correspondent'], soren: ['Soren Adeyemi', 'Senior correspondent'],
    clerk1: ['Ama Boateng', 'Trader'], clerk2: ['Lucas Brandt', 'Trader'], clerk3: ['Mei Tanaka', 'Trader'], clerk4: ['Rafael Ortiz', 'Trader'], clerk5: ['Ingrid Solberg', 'Lobby desk'], clerk6: ['Omar Farouk', 'Vault manager'], visitor1: ['Visitor', 'Here for advice'], visitor2: ['Visitor', 'Here for advice'], visitor3: ['Visitor', 'Here for advice'] };
  /** What someone is up to, or what they are walking off to do. */
  const upTo = a => a.react && a.reactWhy ? a.reactWhy : a.arrived || !a.why || /^(Prices|Twenty|First|Worn|Bringing|A delivery|Packing|Taking|The )/.test(a.why) ? a.why : 'Next: ' + a.why[0].toLowerCase() + a.why.slice(1);
  const IDS = ['me', 'odette', 'bram', 'posy', 'mabel', 'idris', 'guest', 'visitor1', 'visitor2', 'visitor3', 'clara', 'nora', 'dev', 'helena', 'soren', 'clerk1', 'clerk2', 'clerk3', 'clerk4', 'clerk5', 'clerk6'] /* in the order they can join: those after the last one here are not drawn */, STREET = [-1.7, 9.5], DOOR = T(0, 9);
  const people = IDS.map((id, i) => ({ id, slot: i, base: i * BONES, visitor: id.startsWith('visitor'), clerk: id.startsWith('clerk') ? Number(id[5]) > 4 ? 2 : 1 : 0, visit: 0, name: JOB[id][0], job: JOB[id][1], on: false, x: 0, z: 0, turn: 0, tile: 0, way: [], step: 0, act: null, spot: null, tmp: {}, why: '', icon: '', left: 0, seq: 0, sitting: 0, t: i * 1.7, stride: 0, outside: 0, wait: 0, stuck: 0, through: 0,
    react: null, reactT: 0, reactWhy: '', bubble: 0, say: '', cur: new Float32Array(16), aim: new Float32Array(16), pos: new THREE.Vector3(), arrived: false, going: false, yield: false, pause: 0, slip: -1, slipBy: null, slipChair: 0, goal: '', fresh: 0, leaving: false, key: '', kind: '', sayT: 0, sayIcon: '', reactAge: 0, canStand: false, lost: false, hidden: false, delay: 0, prop: '', carry: '', near: false }));
  /** Whether someone belongs in the office now: on the payroll, or part of a bigger office. */
  const works = (S, a) => a.clerk ? level >= a.clerk : !!S.staff[a.id];
  const who = id => people[IDS.indexOf(id)];
  const own = S => { const h = Sim.holdings(S); return Array.isArray(h) ? h : []; }, called = (S, i) => String(Sim.info(S, i).name).replace(/^The /, 'the ');
  const span = m => m < 1 ? 'bought this month' : m === 1 ? 'held a month' : m < 24 ? `held ${m} months` : `held ${Math.floor(m / 12)} years`;
  function watching(S, n) {
    const o = own(S); if (!o.length) return 'At the desk. No shares yet.'; const i = o[n % o.length]; let sh = 0, paid = 0, first = S.month; for (const l of S.lots[i]) { sh += l[0]; paid += l[0] * l[1]; if (l[2] !== undefined) first = Math.min(first, l[2]); }
    const g = sh * S.p[i] - paid; return `Watching ${called(S, i)}: ${span(S.month - first)}, ${g >= 0 ? 'up' : 'down'} ${usd(Math.abs(g))}.`;
  }
  const winter = S => { const m = S.month % 12; return m < 2 || m === 11; };
  /** Everything people do of their own accord. at: where, or a function that picks. why: the plain sentence you read. */
  const ACT = {
    watch: { at: 'desk0', pose: 'type', icon: '', why: (S, a) => watching(S, a.seq) }, coffee: { at: 'coffee', pose: 'cup', icon: 'cup', secs: 0.7, why: (S, a) => a.id !== 'me' ? 'Getting a coffee.' : own(S).length ? 'Coffee. The shares can look after themselves for a minute.' : 'No shares to look after, so: coffee.' },
    bills: { at: 'desk0', pose: 'read', icon: '', why: S => `Going over the bills: ${usd(Sim.billsNow(S))} a month.` }, gaze: { at: 'window', pose: 'gaze', icon: '', secs: 0.8, why: S => S.month < 12 ? 'Watching the street. The first year is just starting.' : `Watching the street. Year ${Math.floor(S.month / 12) + 1} in this office.` },
    prices: { at: 'board', pose: 'gaze', icon: '', secs: 0.7, why: () => 'Reading the price board from A to Z.' }, think: { at: 'think', pose: 'read', icon: '', why: () => 'In the big chair, reading the yearly report again.' }, call: { at: 'think', pose: 'phone', icon: 'phone', why: () => 'On the phone in the office, mostly listening.' }, rest: { at: 'armchair', pose: 'sit', icon: '', secs: 0.8, why: () => 'Thinking in the armchair. It helps a little.' },
    calm: { at: 'window', pose: 'cup', icon: 'cup', why: () => 'Prices fell hard this month. All your money is in cash.' }, crashMe: { at: 'desk0', pose: 'type', icon: 'alert', why: () => 'Prices fell hard this month, and you own shares!' }, ache: { at: 'desk0', pose: 'slump', icon: '', why: S => `Prices fell hard ${known === 2 ? 'last month' : known - 1 + ' months ago'}. Still holding on.` },
    overMe: { at: 'desk0', pose: 'slump', icon: '', why: S => S.why === 'bills' ? 'The firm could not pay its bills.' : 'The firm has shrunk too far to go on.' }, doneMe: { at: 'window', pose: 'cup', icon: 'cup', why: () => 'Twenty years at this window.' },

    read: { at: 'mine', pose: 'type', icon: '', why: () => 'Checking old rumors, one by one.' }, first: { at: 'mine', pose: 'type', icon: 'box', why: () => 'First month here. Setting up the desk.' },
    compare: { at: 'meet2', pose: 'read', icon: '', why: () => 'Drawing the year on the whiteboard.' }, water: { at: 'water', pose: 'cup', icon: 'cup', secs: 0.6, why: () => 'A water break. The cooler gurgles back.' }, files: { at: 'files', pose: 'reach', icon: '', secs: 0.7, why: () => 'Filing old reports.' }, feed: { at: 'nickel', pose: 'feed', icon: 'leaf', secs: 0.6, prop: 'leaf', why: () => 'Lettuce time for Nickel the tortoise.' },
    odCrash: { at: 'mine', pose: 'phone', icon: 'alert', why: () => 'Prices fell hard this month! Calling everyone she knows.' },

    greet: { at: 'front', pose: 'sit', icon: '', why: () => 'At the front desk, ready for anyone at all.' }, phone: { at: 'front', pose: 'phone', icon: 'phone', why: () => 'Answering the phone as if it were the mayor.' }, supplier: { at: 'pace1', pose: 'phone', icon: 'phone', why: () => 'On the phone with a supplier. This may take a while.' }, cushions: { at: 'sofa', pose: 'reach', icon: '', secs: 0.6, why: () => 'Plumping the sofa cushions, in case of guests.' }, doorway: { at: 'welcome', pose: 'gaze', icon: '', secs: 0.6, why: () => 'Watching the street door. Someone may come.' }, sort: { at: 'front', pose: 'read', icon: '', why: () => 'Sorting the post into two neat piles.' }, brCrash: { at: 'front', pose: 'phone', icon: 'phone', why: () => 'The phone will not stop. He answers every call.' },
    kettle: { at: 'kettle', pose: 'reach', icon: 'cup', secs: 0.6, why: () => 'Filling the kettle for the third time today.' }, tea: { at: 'someone', pose: 'offer', icon: 'cup', secs: 0.35, carry: 'mug', why: (S, a) => `Taking tea to ${a.forWhom || 'someone'}.` }, watering: { at: 'plant', pose: 'pour', icon: 'leaf', secs: 0.6, prop: 'can', why: () => 'Watering the plant by the cooler. It is doing its best.' }, fridge: { at: 'fridge', pose: 'reach', icon: '', secs: 0.5, why: () => 'Checking the fridge. Somebody ate the last bun.' }, minute: { at: 'stool1', pose: 'cup', icon: '', secs: 0.7, why: () => 'Sitting down for one minute. Exactly one.' }, washing: { at: 'sink', pose: 'type', icon: '', secs: 0.7, why: () => 'Washing the mugs. There are always more mugs.' }, poCrash: { at: 'kettle', pose: 'reach', icon: 'cup', why: () => 'Making tea for everyone. A lot of tea.' },
    ledger: { at: 'ledger', pose: 'type', icon: '', why: () => 'Adding up the month by hand, standing up.' }, balance: { at: 'ledger', pose: 'read', icon: '', why: () => 'The ledger balances. She checks it once more.' }, safe: { at: 'safe', pose: 'reach', icon: 'coin', secs: 0.7, why: () => 'Counting what is in the safe. It has not moved.' }, archive: { at: 'files', pose: 'reach', icon: '', secs: 0.7, why: () => 'Putting last month in the cabinet, where it belongs.' }, mTea: { at: 'kettle', pose: 'cup', icon: 'cup', secs: 0.6, why: () => 'A cup of tea, standing. There is a chair. She has seen it.' }, maCrash: { at: 'ledger', pose: 'type', icon: '', why: () => 'Checking the sums twice. They are right, only smaller.' },
    listen: { at: 'racks', pose: 'gaze', icon: '', why: () => 'Listening to the servers. They sound content.' }, story: { at: 'racktalk', pose: 'wave', icon: '', why: () => 'Telling the servers about his weekend.' }, fix: { at: 'racks', pose: 'reach', icon: '', why: () => 'Tightening a screw that was already tight.' }, spares: { at: 'parts', pose: 'reach', icon: '', secs: 0.7, why: () => 'Looking for the right cable among forty wrong ones.' }, snack: { at: 'stool2', pose: 'cup', icon: 'cup', secs: 0.8, why: () => 'Having a coffee break. The servers said it was fine.' }, idCrash: { at: 'racks', pose: 'reach', icon: '', why: () => 'Keeping the servers calm. They worry too.' },
    plan: { at: 'home', pose: 'type', icon: '', why: () => 'Writing up a plan for a client.' }, talk: { at: 'home', pose: 'phone', icon: 'phone', why: () => 'On the phone with a client.' }, study: { at: 'home', pose: 'read', icon: '', why: () => 'Reading a client file.' },
    write: { at: 'home', pose: 'type', icon: '', why: () => 'Writing up a story.' }, source: { at: 'home', pose: 'phone', icon: 'phone', why: () => 'Checking a story with another source.' }, proof: { at: 'home', pose: 'read', icon: '', why: () => 'Reading company filings.' },
    order: { at: 'home', pose: 'type', icon: '', why: () => 'Entering orders for the firm.' }, broker: { at: 'home', pose: 'phone', icon: 'phone', why: () => 'On the phone with a broker.' }, wait: { at: 'home', pose: 'read', icon: '', secs: 9, why: () => 'Waiting to talk about a plan.' },
    early: { at: 'home', pose: 'sit', icon: 'box', why: () => 'First day. Finding out where everything goes.' }, off: { at: 'street', pose: 'stand', icon: '', why: (S, a) => a.visitor ? 'On the way out.' : 'Packing up. It was a good place to work.' }, letter: { at: 'bell', pose: 'letter', icon: 'letter', secs: 0.17, carry: 'letter', why: () => 'Bringing dividend checks.' }, parcel: { at: 'bell', pose: 'carry', icon: 'box', secs: 0.17, carry: 'box', why: () => 'A delivery for the office.' }, toast: { at: 'home', pose: 'cup', icon: 'cup', why: () => 'Twenty years. Someone found the good mugs.' },
  };
  const DAY = {
    me: ['watch', 'coffee', 'watch', 'bills', 'gaze', 'watch', 'think', 'prices', 'watch', 'call', 'rest'], odette: ['read', 'compare', 'read', 'water', 'read', 'feed', 'read', 'files'], bram: ['greet', 'phone', 'sort', 'doorway', 'phone', 'supplier', 'cushions'],
    posy: ['kettle', 'tea', 'washing', 'watering', 'fridge', 'tea', 'minute', 'feed'], mabel: ['ledger', 'balance', 'archive', 'ledger', 'safe', 'ledger', 'mTea'], idris: ['listen', 'fix', 'story', 'spares', 'listen', 'snack'], guest: ['off'] };
  for (const k of ['clara', 'dev', 'helena']) DAY[k] = ['plan', 'talk', 'study', 'plan', 'files', 'talk']; for (const k of ['nora', 'soren']) DAY[k] = ['write', 'source', 'proof', 'write', 'coffee', 'source']; for (let i = 1; i < 7; i++) DAY['clerk' + i] = i < 5 ? ['order', 'broker', 'order', 'study', 'order', i % 2 ? 'water' : 'coffee'] : ['talk', 'order', 'study']; for (let i = 1; i < 4; i++) DAY['visitor' + i] = ['wait'];
  const HOME = { me: 'desk0', bram: 'front', posy: 'kettle', mabel: 'ledger', idris: 'racks', guest: 'bell', clara: 'adv0', dev: 'adv1', helena: 'adv2', nora: 'news0', soren: 'news1', clerk1: 'bank0', clerk2: 'bank1', clerk3: 'bank2', clerk4: 'bank3', clerk5: 'lobby', clerk6: 'vaultspot', visitor1: 'wait0', visitor2: 'wait1', visitor3: 'wait2' }, CRASH = { odette: 'odCrash', bram: 'brCrash', posy: 'poCrash', mabel: 'maCrash', idris: 'idCrash' };
  const homeOf = (S, a) => a.id === 'odette' ? SPOT['desk' + Sim.analystDesk(S)] : SPOT[HOME[a.id]];
  const deep = (x, y) => pocket[T(x, y)] && !slow[T(x, y)] && !solid[T(x, y)];
  const taken = (a, s) => { for (const p of people) if (p.on && p !== a && p.spot && (p.spot.x === s.x && p.spot.y === s.y || deep(s.x, s.y) && (deep(p.spot.x, p.spot.y) || deep(p.tile % W, (p.tile / W) | 0)))) return true; return nick && nick.on && nick.tile === T(s.x, s.y) && a.id !== 'me'; };
  /** Finds the real place for an activity, or null when it cannot be done now. */
  function place(S, a, act) {
    let s; if (act.at === 'mine' || act.at === 'home') s = homeOf(S, a); else if (act.at === 'street') return SPOT.bell;
    else if (act.at === 'nickel') { if (!nick || nick.act !== 'rest' || known || winter(S)) return null; return beside(a, nick.tile, nick.x, nick.z, 0.62); }
    else if (act.at === 'someone') { const list = people.filter(p => p.on && p !== a && p.id !== 'guest' && !p.visitor && p.sitting > 0.9 && p.spot); if (!list.length) return null; const p = list[a.seq % list.length], q = beside(a, p.tile, p.x, p.z, 1.02); if (q) a.forWhom = p.id === 'me' ? 'you' : p.name.split(' ')[0]; return q; }
    else s = SPOT[act.at]; if (!s || s.need && !has(s.need) || solid[T(s.x, s.y)] || taken(a, s)) return null; return s;
  }
  function beside(a, tile, x, z, far) { // a free tile next to someone, facing them
    const tx = tile % W, ty = (tile / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = tx + dx, ny = ty + dy; if (!open(tx, ty, nx, ny) || slow[T(nx, ny)]) continue; const s = a.tmp; s.name = 'beside'; s.x = nx; s.y = ny; s.px = mix(nx + 0.5, x + dx * far, 0.6); s.pz = mix(ny + 0.5, z + dy * far, 0.6); s.turn = Math.atan2(x - s.px, z - s.pz); s.sit = false; s.chair = -1; s.need = null; if (!taken(a, s) && route(a, nx, ny)) { a.way.length = 0; return s; } } return null;
  }
  /** Picks what a does next. The one place that ties people to the firm: only what has already happened. */
  function plan(S, a) {
    let key = null, s = null; const od = a.id === 'odette';
    if (S.phase === 'over') key = a.id === 'me' ? 'overMe' : 'off'; else if (S.phase === 'done') key = a.id === 'me' ? 'doneMe' : 'toast';
    else if (a.leaving) key = 'off'; else if (a.visitor) key = 'wait'; else if (known === 1) key = a.id === 'me' ? own(S).length ? 'crashMe' : 'calm' : CRASH[a.id] || null; else if (S.staff[a.id] && S.staff[a.id].since === S.month && od) key = 'first'; else if (a.fresh > 0) { key = 'early'; a.fresh--; }
    if (key) { s = place(S, a, ACT[key]); if (!s && a.visitor) { a.left = 2; return; } }
    for (let i = 0; !s && i < 12; i++) {
      a.seq++; const list = DAY[a.id]; key = list[a.seq % list.length]; if (key === 'compare' && !has('meeting')) key = 'files'; if (a.id === 'me' && known && own(S).length && a.seq % 3 === 0) key = 'ache'; s = place(S, a, ACT[key]);
    }
    if (!s) { s = homeOf(S, a); key = { me: 'watch', odette: 'read', bram: 'greet', posy: 'kettle', mabel: 'ledger', idris: 'listen', guest: 'off' }[a.id] || DAY[a.id][0]; if (!s || taken(a, s)) { a.left = 2; return; } }
    const act = ACT[key]; a.act = act; a.key = key; a.icon = act.icon; a.why = act.why(S, a); a.left = v('stay_seconds') * (act.secs || 1) * (0.8 + hash(a.seq * 13 + a.slot * 7) * 0.5); a.carry = act.carry || ''; if (a.icon) a.bubble = v('bubble_seconds');
    if (a.spot && a.spot !== a.tmp && a.spot === s && a.arrived && a.tile === T(s.x, s.y)) return; a.spot = s; a.arrived = false; go(a, s.x, s.y);
  }
  function go(a, x, y) { a.wait = 0; a.going = false; a.yield = false; if (a.slip !== a.tile || a.arrived) a.slip = -1; if (!route(a, x, y)) { a.way.length = 0; a.lost = true; } else a.lost = false; }
  function put(a, s) { a.x = s.px; a.z = s.pz; a.turn = s.turn; a.tile = T(s.x, s.y); a.spot = s; a.arrived = true; a.way.length = 0; a.sitting = s.sit ? 1 : 0; a.outside = 0; a.slip = -1; a.pause = 0; a.yield = a.going = false; a.on = true; if (s.chair >= 0) chairs[s.chair].roll = 0; }
  function enter(a, delay) { a.on = true; a.x = STREET[0]; a.z = STREET[1]; a.turn = E; a.tile = DOOR; a.way.length = 0; a.sitting = 0; a.outside = 1; a.arrived = false; a.spot = null; a.act = null; a.left = 0; a.delay = delay || 0; a.leaving = false; a.react = null; a.cur.fill(0); a.bubble = 0; a.lost = false; a.slip = -1; a.pause = 0; a.stuck = 0; a.through = 0; a.yield = a.going = false; a.goal = ''; }

  const angle = d => { d = (d + PI) % (2 * PI); return d < 0 ? d + PI : d - PI; };
  function turnTo(a, y, dt) { a.turn += angle(y - a.turn) * Math.min(1, dt * v('turn_rate')); return Math.abs(angle(y - a.turn)) < 0.25; }
  function walkTo(a, x, z, dt, sp, face) { const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz), s = dt * sp; if (d > 0.02 && face !== false) turnTo(a, Math.atan2(dx, dz), dt); if (d <= s) { a.x = x; a.z = z; return true; } a.x += dx / d * s; a.z += dz / d * s; a.stride += s * 5.2; a.walking = true; return false; }
  function busyTile(a, n) { for (const p of people) if (p.on && p !== a && !p.outside && (p.tile === n || p.way.length && p.step < p.way.length && p.going && p.way[p.step] === n)) return p; return null; }
  /** Someone sitting at a desk leaves room to slip past sideways behind the chair. */
  /** Someone already cutting across the same corner the other way. */
  function crossing(a, n) { const x = a.tile % W, y = (a.tile / W) | 0, nx = n % W, ny = (n / W) | 0; if (x === nx || y === ny) return null; const c = T(nx, y), d = T(x, ny); for (const p of people) if (p.on && p !== a && p.going && p.step < p.way.length && (p.tile === c && p.way[p.step] === d || p.tile === d && p.way[p.step] === c)) return p; return null; }
  function blockedBy(a, p, n, s, away, dt) {
    turnTo(a, Math.atan2(n % W + 0.5 - a.x, ((n / W) | 0) + 0.5 - a.z), dt); a.wait += dt; if (a.wait < 0.35 + a.slot * 0.08) return; a.wait = 0; a.stuck++; const gx = away ? 0 : s.x, gy = away ? 9 : s.y;
    if (a.stuck > 40) { a.through = 2; a.stuck = 0; stats.ghosts++; return; }
    if (a.stuck > 12 && !away && a.id !== 'guest') { a.act = null; a.spot = null; a.way.length = 0; a.arrived = true; a.stuck = 0; return; } // do something else
    if (a.stuck % 3 === 2) { // step aside and let them by
      const x = a.tile % W, y = (a.tile / W) | 0, nx = p.step < p.way.length ? p.way[p.step] : -1, ny = p.step + 1 < p.way.length ? p.way[p.step + 1] : -1; let best = -1, bw = 9;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy || !open(x, y, x + dx, y + dy)) continue; const t = T(x + dx, y + dy); if (slow[t] || t === n || busyTile(a, t)) continue; const w = (t === nx || t === ny ? 5 : 0) + (dx && dy ? 0.4 : 0) + hash(t + a.stuck) * 0.3; if (w < bw) { bw = w; best = t; } }
      if (best >= 0) { a.way.length = 0; a.way.push(best); a.step = 0; a.yield = true; a.going = false; return; }
    }
    a.yield = false; route(a, gx, gy, true);
  }
  const sitter = (a, n) => { if (!slow[n]) return null; for (const p of people) if (p.on && p !== a && p.tile === n && p.arrived && p.sitting > 0.95 && !p.react && p.spot.chair >= 0) return p; return null; };
  const behind = (a, p) => { for (const q of people) if (q.on && !q.outside && q !== p && q !== a && q.slip === p.tile) return true; return false; };
  function person(S, a, dt) {
    a.t += dt; a.walking = false; if (a.delay > 0) { a.delay -= dt; return; } if (a.react) return; a.left -= a.arrived ? dt : 0;
    if (!a.act || a.arrived && a.left <= 0) { if (a.id === 'guest' && a.act) a.leaving = true; plan(S, a); }
    const s = a.spot; if (!s) return; if (a.sitting > 0 && !a.arrived) for (const q of people) if (q.on && q.slip === a.tile) return; const hurry = known === 1 && clock < hurryTill, sp = hurry ? v('hurry_speed') : a.id === 'posy' ? v('posy_speed') : a.id === 'guest' ? 2.2 : v('walk_speed'), away = a.key === 'off';
    if (a.arrived) { if (away) { a.arrived = false; } else { a.sitting = Math.min(1, a.sitting + (s.sit ? dt * 4 : 0)); const k = Math.min(1, dt * 8); a.x += (s.px - a.x) * k; a.z += (s.pz - a.z) * k; turnTo(a, s.turn, dt); return; } }
    if (a.sitting > 0) { a.sitting = Math.max(0, a.sitting - dt * 4); return; } // stand up first
    if (a.outside === 1) { if (walkTo(a, 0.5, 9.5, dt, sp)) { a.outside = 0; a.tile = DOOR; if (busyTile(a, DOOR)) a.through = 1; go(a, s.x, s.y); } return; }
    if (away) { if (a.outside === 2) { if (walkTo(a, STREET[0], STREET[1], dt, sp)) { a.on = false; a.spot = null; a.act = null; moved = true; } return; } if (a.goal !== 'door') { a.goal = 'door'; go(a, 0, 9); } if (a.step >= a.way.length) { if (walkTo(a, 0.5, 9.5, dt, sp)) { a.outside = 2; a.goal = ''; } return; } }
    if (a.step < a.way.length) {
      const n = a.way[a.step]; if (a.pause > 0) { a.pause -= dt; return; } let slip = sitter(a, n), after = a.step + 1 < a.way.length ? sitter(a, a.way[a.step + 1]) : null;
      if (!a.going) {
        const p = a.through > 0 ? null : slip ? behind(a, slip) ? slip : null : busyTile(a, n) || crossing(a, n); if (p) return blockedBy(a, p, n, s, away, dt);
        a.going = true; a.wait = 0; if (slip || after) { a.slip = slip ? n : a.way[a.step + 1]; a.slipBy = slip || after; a.slipChair = a.slipBy.spot.chair; }
      }
      const last = a.step === a.way.length - 1 && !away && !a.yield; let x = n % W + 0.5, z = ((n / W) | 0) + 0.5; if (last) { x = s.px; z = s.pz; if (s.chair >= 0) { x -= Math.sin(s.turn) * 0.14; z -= Math.cos(s.turn) * 0.14; } }
      const q = a.slip >= 0 ? a.slipBy : null; if (q && Math.abs(((n / W) | 0) - ((a.slip / W) | 0)) < 1 && !last) { z = q.z - Math.cos(chairs[a.slipChair].turn) * 0.64; turnTo(a, chairs[a.slipChair].turn, dt); }
      if (walkTo(a, x, z, dt, q ? Math.min(sp, 1.3) : sp, q && Math.abs(a.x - q.x) < 1.15 ? false : true)) { if (a.slip === a.tile && a.slip !== n) a.slip = -1; a.tile = n; a.step++; a.going = false; if (a.through > 0) a.through--; if (a.yield && a.step >= a.way.length) { a.yield = false; a.pause = 0.7; a.way.length = 0; away ? go(a, 0, 9) : go(a, s.x, s.y); } else if (!a.yield) a.stuck = Math.max(0, a.stuck - 1); } return;
    }
    if (turnTo(a, s.turn, dt)) { a.arrived = true; a.stuck = 0; }
  }

  // Poses. Each fills a.aim: 0 lean, 1 sway, 2 height, 3 nod, 4 look, 5 tilt, 6 7 8 left arm forward, out, in, 9 10 11 right arm, 12 13 legs, 14 back step
  const arms = (m, f, o, i) => { m[6] = m[9] = f; m[7] = m[10] = o; m[8] = m[11] = i; };
  function pose(a, S, dt) {
    const m = a.aim, t = a.t, sit = a.sitting > 0.5; m.fill(0); let p = a.react ? a.react : a.walking ? 'walk' : a.arrived && a.act && a.key !== 'off' ? a.act.pose : 'stand'; const br = Math.sin(t * 1.8); a.prop = ''; m[7] = m[10] = 0.07; m[0] = br * 0.012; if (sit) { m[6] = m[9] = 0.7; m[8] = m[11] = 0.15; }
    if (p === 'walk') { const q = Math.sin(a.stride), w = a.id === 'posy' ? 0.75 : 0.6; m[12] = q * w; m[13] = -q * w; m[6] = -q * 0.55; m[9] = q * 0.55; m[0] = 0.06; m[1] = Math.cos(a.stride) * 0.035; if (a.carry) p = a.carry === 'mug' ? 'offer' : a.carry === 'box' ? 'carry' : 'letter'; }
    if (p === 'type') { const r = t * v('type_rate'); arms(m, sit ? 1.42 : 1.5, 0.02, 0.24); m[6] += Math.max(0, Math.sin(r)) * 0.13; m[9] += Math.max(0, Math.sin(r + 2.4)) * 0.13; m[3] = 0.1 + Math.sin(t * 0.7) * 0.03; m[4] = Math.sin(t * 0.45) > 0.55 ? -0.35 : 0; }
    else if (p === 'phone') { m[9] = 2.62; m[10] = 0.04; m[11] = 0; m[5] = -0.1; m[6] = 1.0 + Math.sin(t * 3.1) * 0.35; m[7] = 0.25 + Math.sin(t * 2.3) * 0.15; m[8] = 0; m[4] = Math.sin(t * 0.9) * 0.25; m[3] = Math.sin(t * 2.2) * 0.05; a.prop = 'phone'; if (!sit) m[1] = Math.sin(t * 1.1) * 0.03; }
    else if (p === 'cup') { const sip = smooth(0.75, 0.95, Math.sin(t * 0.8)); arms(m, 1.2 + sip * 0.45, 0, 0.75); m[0] = -0.05 - sip * 0.12; m[3] = -sip * 0.12; a.prop = 'mug'; }
    else if (p === 'read') { arms(m, 1.12, 0, 0.3); m[3] = 0.22; m[4] = Math.sin(t * 0.6) * 0.12; a.prop = 'paper'; }
    else if (p === 'gaze') { m[3] = -0.08; m[4] = Math.sin(t * 0.35) * 0.4; m[1] = Math.sin(t * 0.5) * 0.015; }
    else if (p === 'reach') { arms(m, 1.3, 0.02, 0.12); m[6] += Math.sin(t * 2.6) * 0.22; m[9] += Math.sin(t * 2.6 + 1.8) * 0.22; m[3] = 0.15; m[0] = 0.07; }
    else if (p === 'wave') { m[9] = 1.1 + Math.sin(t * 2.7) * 0.4; m[10] = 0.2; m[6] = 0.8 + Math.sin(t * 1.9) * 0.25; m[4] = Math.sin(t * 0.8) * 0.15; m[3] = Math.sin(t * 2.7) * 0.05; }
    else if (p === 'feed') { m[0] = 0.5; m[3] = 0.25; m[9] = 1.1 + Math.sin(t * 3) * 0.08; m[12] = -0.1; m[13] = 0.1; a.prop = 'leaf'; }
    else if (p === 'pour') { m[9] = 1.15; m[11] = 0.1; m[0] = 0.12; m[3] = 0.15; a.prop = 'can'; }
    else if (p === 'offer') { m[6] = m[9] = 1.25; m[8] = m[11] = 0.75; a.prop = 'mug'; } else if (p === 'carry') { arms(m, 1.3, 0.02, 0.1); m[0] = -0.05; a.prop = 'box'; } else if (p === 'letter') { m[9] = 1.35; m[11] = 0.15; a.prop = 'letter'; }
    else if (p === 'cheer') { const h = Math.abs(Math.sin(a.reactAge * 7.5)); arms(m, 0.25, 2.3 + Math.sin(t * 9) * 0.14, 0); m[2] = quiet || a.sitting > 0.1 || a.reactAge > 1.3 ? 0 : h * v('hop_height'); m[3] = -0.15; m[14] = a.canStand ? 1 : 0; }
    else if (p === 'slump') { m[0] = 0.24; m[3] = 0.5; arms(m, sit ? 0.35 : 0.24, 0, 0); m[1] = 0.03; }
    else if (p === 'startled') { arms(m, 0.9, 1.05, 0); m[0] = -0.2; m[3] = -0.12; m[2] = quiet ? 0 : Math.max(0, 0.16 - Math.abs(a.reactAge - 0.14) * 1.1); m[14] = 1; }
    const k = Math.min(1, dt * v('pose_rate') * (p === 'walk' || p === 'type' ? 2.5 : p === 'startled' || p === 'cheer' ? 1.8 : 1)); for (let i = 0; i < 15; i++) a.cur[i] += (m[i] - a.cur[i]) * (i === 2 ? 1 : k);
  }

  // ---- Bones. Written straight into the moving mesh, no scene objects
  const mR = new THREE.Matrix4(), mB = new THREE.Matrix4(), mH = new THREE.Matrix4(), mA = new THREE.Matrix4(), mT = new THREE.Matrix4(), eul = new THREE.Euler(), eulY = new THREE.Euler(0, 0, 0, 'YZX');
  const X = { extra: IDS.length * BONES }; X.chair = X.extra; X.nick = X.chair + 5; X.car = X.nick + 4; X.door = X.car + 3; X.box = X.door + 1; X.letter = X.box + 1; X.can = X.letter + 1; X.leaf = X.can + 1; X.steam = X.leaf + 1; X.coin = X.steam + 3; X.sheet = X.coin + 14; X.count = X.sheet + 12;
  const bone = i => skel.bones[i].matrixWorld, hide = i => { const e = bone(i).elements; e[0] = e[5] = e[10] = 0; e[1] = e[2] = e[4] = e[6] = e[8] = e[9] = 0; };
  const turnMat = (m, rx, ry, rz, x, y, z) => { eul.set(rx, ry, rz, 'YXZ'); m.makeRotationFromEuler(eul); m.elements[12] = x; m.elements[13] = y; m.elements[14] = z; return m; };
  const HELD = ['box', 'letter', 'can', 'leaf'], HAND = ['letter', 'can', 'leaf'];
  const used = { box: false, letter: false, can: false, leaf: false };
  function draw(a) {
    const b = a.base, c = a.cur; if (!a.on) { if (!a.hidden) { for (let i = 0; i < BONES; i++) hide(b + i); a.hidden = true; } return; } a.hidden = false;
    const s = a.sitting, e = s * s * (3 - 2 * s), sw = Math.max(Math.abs(c[12]), Math.abs(c[13])), low = BODY.hip * (1 - Math.cos(sw)) * (1 - e), back = c[14] * 0.13, y = c[2] - low, x = a.x - Math.sin(a.turn) * back, z = a.z - Math.cos(a.turn) * back; a.pos.set(a.x, 0, a.z);
    turnMat(mR, 0, a.turn, 0, x, y, z); mB.multiplyMatrices(mR, turnMat(mT, c[0], 0, c[1], 0, BODY.hip + e * 0.05, 0)); bone(b).copy(mB); mH.multiplyMatrices(mB, turnMat(mT, c[3], c[4], c[5], 0, BODY.neck, 0)); bone(b + BONE.head).copy(mH);
    for (let i = 0; i < 2; i++) {
      const g = i ? -1 : 1, q = i ? 9 : 6; eulY.set(-c[q], -g * c[q + 2], g * c[q + 1]); mT.makeRotationFromEuler(eulY); mT.elements[12] = g * BODY.side; mT.elements[13] = BODY.shoulder; mT.elements[14] = 0; mA.multiplyMatrices(mB, mT); bone(b + BONE.armL + i).copy(mA);
      if (i) { if (a.prop === 'phone') bone(b + BONE.phone).multiplyMatrices(mA, turnMat(mT, 0.35, 0, 0, 0.0, -BODY.arm - 0.02, 0.03)); else hide(b + BONE.phone); for (const k of HAND) if (a.prop === k && !used[k]) { used[k] = true; bone(X[k]).multiplyMatrices(mA, turnMat(mT, k === 'letter' ? -1.4 : PI / 2 + (k === 'can' ? 0.25 : 0), k === 'can' ? 0 : 0, k === 'can' ? PI / 2 : 0, 0, -BODY.arm - 0.06, 0.02)); if (k === 'can') { const v3 = bone(X.can).elements, px = v3[12], py = v3[13], pz = v3[14]; turnMat(bone(X.can), 0.35, a.turn - PI / 2, 0, px, py - 0.08, pz); } if (k === 'leaf') { const v3 = bone(X.leaf).elements, px = v3[12], py = v3[13], pz = v3[14]; turnMat(bone(X.leaf), 0, a.turn, 0, px, Math.max(0.02, py - 0.08), pz); } } }
      const th = turnMat(mT, mix(-c[12 + i], -PI / 2, e), 0, 0, g * BODY.leg, BODY.hip + e * 0.115, e * -0.02); if (e > 0) { const k = 1 + e * 0.55; th.elements[4] *= k; th.elements[5] *= k; th.elements[6] *= k; } bone(b + BONE.thighL + i).multiplyMatrices(mR, th);
      const w = -c[12 + i] * (1 - e), ky = BODY.hip - BODY.thigh * Math.cos(w), kz = -BODY.thigh * Math.sin(w); turnMat(mT, w, 0, 0, g * BODY.leg, mix(ky, 0.5, e), mix(kz, 0.25, e)); if (e > 0) { const k = 1 + e * (0.5 / BODY.shin - 1); mT.elements[4] *= k; mT.elements[5] *= k; mT.elements[6] *= k; } bone(b + BONE.shinL + i).multiplyMatrices(mR, mT);
    }
    if (a.prop === 'mug') bone(b + BONE.mug).multiplyMatrices(mB, turnMat(mT, c[0] < -0.1 ? -0.3 : 0, 0.6, 0, 0, BODY.shoulder - 0.44 * Math.cos(c[6]) - 0.06, 0.4)); else hide(b + BONE.mug);
    if (a.prop === 'paper') bone(b + BONE.paper).multiplyMatrices(mB, turnMat(mT, -0.75, 0, 0, 0, BODY.shoulder - 0.22, 0.42)); else hide(b + BONE.paper);
    if (a.prop === 'box' && !used.box) { used.box = true; bone(X.box).multiplyMatrices(mB, turnMat(mT, 0, 0, 0, 0, 0.16, 0.44)); }
  }

  // ---- Nickel the tortoise: from one sunny spot to the next, into the shell in a crash, asleep by the coffee machine all winter
  let nick = null; const BASK = [[0.5, 3.4], [4.5, 3.5], [4.6, 4.6], [3.4, 5.4], [1.6, 5.5], [5.4, 3.5], [2.5, 5.5], [5.5, 5.4]], NAP = [0.42, 3.3];
  const mood = (act, why, icon) => { const n = nick; if (n.act !== act) { n.act = act; n.bubble = icon ? 2 : 0; } n.why = why; n.icon = icon; };
  function tortoise(S, dt) {
    const n = nick; n.t += dt; const cold = winter(S); n.moving = false; n.bubble -= dt; n.tuck += ((n.act === 'shell' || n.act === 'sleep' ? 1 : 0) - n.tuck) * Math.min(1, dt * 5);
    if (known === 1 || known === 2) return mood('shell', 'Gone into the shell until it feels safe.', 'alert');
    for (const p of people) if (p.on && p.arrived && p.key === 'feed') return mood('eat', 'Eating a lettuce leaf.', 'leaf');
    if (cold && Math.hypot(n.x - NAP[0], n.z - NAP[1]) < 0.15) return mood('sleep', 'Asleep by the warm coffee machine until spring.', 'zzz');
    if (n.act !== 'plod' && (n.wait -= dt) > 0 && !cold) return mood('rest', 'Sitting in the sun, in no hurry at all.', '');
    if (!n.way.length && n.act !== 'plod' || cold && n.act !== 'plod') { n.k++; const g = cold ? NAP : BASK[Math.floor(hash(n.k * 5 + S.seed) * BASK.length)], gx = Math.floor(g[0]), gy = Math.floor(g[1]); if (solid[T(gx, gy)] || slow[T(gx, gy)] || !route(n, gx, gy)) { n.wait = 1; n.way.length = 0; return; } n.gx = g[0]; n.gz = g[1]; }
    mood('plod', cold ? 'Off to the winter spot by the coffee machine.' : 'Looking for a patch of sun.', '');
    const last = n.step >= n.way.length - 1, q = n.way[n.step], x = last ? n.gx : q % W + 0.5, z = last ? n.gz : ((q / W) | 0) + 0.5, dx = x - n.x, dz = z - n.z, d = Math.hypot(dx, dz), s = dt * v('tortoise_speed'); if (d > 0.01) n.turn += angle(Math.atan2(dx, dz) - n.turn) * Math.min(1, dt * 2);
    n.moving = true; n.stride += dt * 6; if (d <= s) { n.x = x; n.z = z; n.tile = T(Math.floor(x), Math.floor(z)); if (last) { n.way.length = 0; n.step = 0; n.act = 'rest'; n.wait = 9 + hash(n.k) * 14; } else n.step++; } else { n.x += dx / d * s; n.z += dz / d * s; }
  }

  // ---- Loose things: coins and papers
  const bits = Array.from({ length: 26 }, (_, i) => ({ sheet: i >= 14, on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, wait: 0, r: 0 }));
  function coins(n) { if (quiet) return; let k = 0; const c = chairs[0]; for (const b of bits) if (!b.sheet && !b.on && k < n) { const r = hash(k * 7 + frame) * 6.28; b.on = true; b.t = 0; b.wait = k * 0.06; b.x = c.x + 0.45; b.y = 1.0; b.z = c.z - 0.6; b.vx = Math.cos(r) * 0.8; b.vz = Math.sin(r) * 0.8; b.vy = 3.4 + hash(k + frame) * 1.2; b.r = r; k++; } }
  function papers() { if (quiet) return; let k = 0; for (const b of bits) if (b.sheet) { const a = people[k % people.length], c = a.on ? a : people[0], r = hash(k * 11 + frame) * 6.28; b.on = true; b.t = 0; b.wait = 0.1 + hash(k) * 0.4; b.x = c.x; b.y = 1.0; b.z = c.z; b.vx = Math.cos(r) * 1.1; b.vz = Math.sin(r) * 1.1; b.vy = 3 + hash(k * 3) * 1.4; b.r = r; k++; } }
  function loose(dt) {
    let any = false; for (let i = 0; i < bits.length; i++) { const b = bits[i], q = b.sheet ? X.sheet + i - 14 : X.coin + i; if (!b.on) { if (b.t >= 0) { hide(q); b.t = -1; } continue; } any = true; if (b.wait > 0) { b.wait -= dt; hide(q); continue; } b.t += dt; const life = b.sheet ? 3.4 : v('coin_seconds'); if (b.t > life) { b.on = false; b.t = 0; continue; }
      if (b.y > 0.03 || b.vy > 0) { b.vy -= (b.sheet ? 4.2 : 9) * dt; if (b.sheet && b.vy < -0.9) b.vy = -0.9; b.x = clamp(b.x + b.vx * dt, 0.3, 11.7); b.z = clamp(b.z + b.vz * dt, 0.3, 11.7); b.y = Math.max(0.03, b.y + b.vy * dt); }
      const s = Math.min(1, (life - b.t) * 4), fly = b.y > 0.04; turnMat(bone(q), b.sheet ? fly ? Math.sin(b.t * 7 + b.r) * 0.7 : 0 : fly ? 1.57 : 0, b.r + (fly ? b.t * (b.sheet ? 2 : 11) : 0), 0, b.x, b.y, b.z); if (s < 1) { const e = bone(q).elements; for (let j = 0; j < 11; j++) e[j] *= s; } }
    return any;
  }

  function drawRest(dt) {
    for (let i = 0; i < 5; i++) { const c = chairs[i]; if (!c.on) { hide(X.chair + i); continue; } let w = 0; for (const a of people) if (a.on && a.spot && a.spot.chair === i) { const seat = a.sitting > 0.5 && !(a.react && a.canStand); if (a.arrived ? !seat && a.sitting < 0.5 || a.react && a.canStand && a.react !== 'slump' : a.way.length && a.step >= a.way.length - 1 || Math.hypot(a.x - c.x, a.z - c.z) < 0.7) w = 1; }
      c.roll += (w - c.roll) * Math.min(1, dt * 9); turnMat(bone(X.chair + i), 0, c.turn, 0, c.x - Math.sin(c.turn) * c.roll * 0.52, 0, c.z - Math.cos(c.turn) * c.roll * 0.52); }
    const n = nick, k = 1 - n.tuck, sn = Math.sin(n.turn), cs = Math.cos(n.turn), wob = n.moving ? Math.sin(n.stride) : 0; turnMat(bone(X.nick), 0, n.turn, wob * 0.05, n.x, -0.05 * n.tuck, n.z); turnMat(bone(X.nick + 1), n.act === 'eat' ? 0.35 + Math.sin(n.t * 7) * 0.12 : 0, n.turn + (n.act === 'rest' ? Math.sin(n.t * 0.6) * 0.4 : 0), 0, n.x + sn * (0.16 * k), 0.1 - 0.04 * n.tuck, n.z + cs * (0.16 * k)); if (n.tuck > 0.05) { const e = bone(X.nick + 1).elements; for (let j = 0; j < 11; j++) e[j] *= Math.max(0.01, k); }
    for (let i = 0; i < 2; i++) { turnMat(bone(X.nick + 2 + i), (i ? 1 : -1) * wob * 0.22, n.turn, 0, n.x, 0, n.z); if (n.tuck > 0.05) { const e = bone(X.nick + 2 + i).elements; for (let j = 0; j < 11; j++) e[j] *= Math.max(0.01, k); } }
    let near = false; for (const a of people) if (a.on && Math.abs(a.z - 9.5) < 0.7 && a.x < 1.3) near = true; doorA += ((near ? -1.75 : 0) - doorA) * Math.min(1, dt * 7); turnMat(bone(X.door), 0, doorA, 0, -0.1, -U.uSink.value[1], 8.96);
    for (const p of HELD) if (!used[p]) hide(X[p]);
    for (let i = 0; i < 3; i++) { const q = ((clock * 0.45 + i / 3) % 1); turnMat(bone(X.steam + i), 0, clock + i, 0, 0.55 + Math.sin(clock * 1.7 + i * 2) * 0.05, 1.5 + q * 0.5, 2.42); const e = bone(X.steam + i).elements, z = Math.sin(q * PI) * (clock % 9 < 5 ? 1 : 0); for (let j = 0; j < 11; j++) e[j] *= z; }
  }
  let doorA = 0;
  const wrap = x => ((x % 88) + 88) % 88;
  function traffic(dt) { carT += dt * v('car_speed'); let q = wrap(carT + 53); turnMat(bone(X.car), 0, PI, 0, -3.6, -0.14, 48 - q); q = wrap(carT + 5); turnMat(bone(X.car + 1), 0, 0, 0, -5.65, -0.14, -38 + q); q = wrap(carT + 62); turnMat(bone(X.car + 2), 0, E, 0, -38 + q, -0.14, -3.55); }

  // ---- Light
  const col = k => new THREE.Color(C[k]), lum = c => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722, soft = (k, w) => { const c = col(k); c.multiplyScalar(1 / lum(c)); return c.lerp(new THREE.Color(1, 1, 1), 1 - w); }, blend = (a, b, t) => col(a).lerp(col(b), t);
  const SEAS = ['winter', 'spring', 'summer', 'autumn'], sw = [0, 0, 1, 0];
  const LIGHT = { winter: { sun: soft('sky', 0.7), up: soft('cream', 0.75), down: soft('gold', 0.4), sky: blend('night', 'sky', 0.12), a: col('orange'), b: col('gold'), grass: blend('paper', 'mist', 0.25) }, spring: { sun: soft('cream', 0.55), up: soft('sky', 0.22), down: soft('blush', 0.7), sky: blend('sky', 'cream', 0.3), a: col('blush'), b: blend('blush', 'coral', 0.35), grass: col('leaf') },
    summer: { sun: soft('paper', 1), up: soft('sky', 0.1), down: soft('blush', 0.8), sky: col('sky'), a: col('leaf'), b: blend('leaf', 'pine', 0.25), grass: col('leaf') }, autumn: { sun: soft('gold', 0.32), up: soft('blush', 0.55), down: soft('oak', 0.45), sky: blend('blush', 'sky', 0.35), a: col('orange'), b: col('gold'), grass: blend('leaf', 'gold', 0.16) } };
  const cT = new THREE.Color(), dirT = new THREE.Vector3(), dirWas = new THREE.Vector3();
  const sumCol = (out, key) => { out.setRGB(0, 0, 0); for (let i = 0; i < 4; i++) if (sw[i] > 0) { const c = LIGHT[SEAS[i]][key]; out.r += c.r * sw[i]; out.g += c.g * sw[i]; out.b += c.b * sw[i]; } return out; };
  const sumNum = key => { let a = 0; for (let i = 0; i < 4; i++) a += sw[i] * L[SEAS_K[key][i]].value; return a; };
  const SEAS_K = { height: SEAS.map(s => s + '_height'), sun: SEAS.map(s => s + '_sun'), fill: SEAS.map(s => s + '_fill') };
  let lightKey = -1, winterW = 0;
  function light(month, k, dt) {
    const y = ((month % 12) + clamp(k || 0, 0, 0.999) + 12 - 0.5) % 12 / 3, i = Math.floor(y), t = smooth(0.18, 0.82, y - i); sw[0] = sw[1] = sw[2] = sw[3] = 0; sw[i % 4] += 1 - t; sw[(i + 1) % 4] += t; const w = winterW = sw[0];
    const el = sumNum('height') * PI / 180, az = v('sun_side') * PI / 180, s = sumNum('sun'), f = sumNum('fill'); dirT.set(-Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); if (dirT.distanceToSquared(dirWas) > 1e-6) { dirWas.copy(dirT); moved = true; }
    sun.position.copy(dirT).multiplyScalar(30).add(sun.target.position); sumCol(sun.color, 'sun'); sun.intensity = PI * s / Math.max(0.3, Math.sin(el)); sumCol(fill.color, 'up'); sumCol(fill.groundColor, 'down').multiplyScalar(0.86); fill.intensity = PI * f;
    let lift = 1, warm = 0; if (lightFx) { lightT += dt; const len = v(lightFx === 'crash' ? 'crash_seconds' : 'good_seconds'), q = Math.min(smooth(0, 0.4, lightT), 1 - smooth(len - 0.9, len, lightT)); if (lightT >= len) lightFx = null; else { lift = lightFx === 'crash' ? 1 - v('crash_dip') * q : 1 + v('good_lift') * q; warm = lightFx === 'crash' ? -q : q; } }
    U.uLight.value.set(lift * (1 + warm * 0.035), lift, lift * (1 - warm * 0.05)); const d = w * v('street_dark'); U.uNight.value.set(1 - d, 1 - d * 0.9, 1 - d * 0.55); U.uGlow.value = clamp(w * 1.25 + sw[3] * 0.18, 0, 1); U.uPool.value = clamp(w * 1.2 + sw[3] * 0.12, 0, 1) * v('lamp_pool');
    sumCol(cT, 'sky'); U.uSkyC.value.set(cT.r * U.uLight.value.x, cT.g * U.uLight.value.y, cT.b * U.uLight.value.z); scene.background.setRGB(U.uSkyC.value.x, U.uSkyC.value.y, U.uSkyC.value.z); U.uFar.value.set(v('fade_near') + (SIZE - 12) / 2, v('fade_far') + (SIZE - 12) / 2);
    const tc = U.uTintC.value; sumCol(cT, 'a'); tc[1].set(cT.r, cT.g, cT.b, 1); sumCol(cT, 'b'); tc[2].set(cT.r, cT.g, cT.b, 1); sumCol(cT, 'grass'); tc[3].set(cT.r, cT.g, cT.b, 1);
    const z = U.uSize.value; z[2] = clamp(sw[1] * 0.92 + sw[2] * 1.12 + sw[3] * 0.98, 0, 1.2); z[3] = smooth(0.15, 0.85, w); z[4] = 0.35 + sw[2] * 0.65 + (sw[1] + sw[3]) * 0.4; z[5] = smooth(0.3, 0.9, sw[3]);
  }

  // ---- Walls and see-through furniture
  const WALLS = [2.85, 4.05, 6.4, 7.8]; let yawNow = PI / 4;
  /** Call every frame with the camera's yaw (radians, see the top of this file) and what it is focused on, or null. */
  function view(yaw, focus) {
    yawNow = yaw; const sx = Math.sin(yaw), cz = Math.cos(yaw), dn = v('wall_down'), up = v('wall_up'), td = v('town_down'), tu = v('town_up'); wall.l = -sx > (wall.l ? up : dn); wall.b = -cz > (wall.b ? up : dn);
    const d = viewD; d[3] = -sx; d[4] = -cz; d[5] = sx; d[6] = cz; for (let i = 3; i < 7; i++) townOn[i] = d[i] > (townOn[i] ? tu : td);
    const dt = quiet ? 9 : real; wall.left = glide(wall.left, wall.l ? 1 : 0, dt / Math.max(0.01, v('wall_seconds'))); wall.back = glide(wall.back, wall.b ? 1 : 0, dt / Math.max(0.01, v('wall_seconds'))); for (let i = 3; i < 7; i++) town[i] = glide(town[i], townOn[i] ? 1 : 0, dt / Math.max(0.01, v('wall_seconds') * 2));
    set(1, smooth(0, 1, wall.left) * WALLS[level]); set(2, smooth(0, 1, wall.back) * WALLS[level]); for (let i = 3; i < 7; i++) set(i, smooth(0, 1, town[i]) * 15);
    for (const it of tallItems) {
      let hidden = false; if (focus && (!it.step || has(it.step)) && !(it.and && !has(it.and)) && !(it.until && has(it.until))) { const b = it.box; for (let t = 0.45; t < 3.2 && !hidden; t += 0.2) { const x = focus.x + sx * t, z = focus.z + cz * t; hidden = 0.35 + t * 0.8 < b[4] && x > b[0] - 0.45 && x < b[2] + 0.45 && z > b[1] - 0.45 && z < b[3] + 0.45; } }
      const f = U.uFade.value, w = hidden ? v('see_through') : 1; if (Math.abs(f[it.fade] - w) > 0.004) { f[it.fade] += (w - f[it.fade]) * Math.min(1, quiet ? 1 : real * 10); dirty = true; } else f[it.fade] = w;
    }
  }
  const set = (i, x) => { const u = U.uSink.value; if (Math.abs(u[i] - x) > 1e-5) { u[i] = x; dirty = true; if (i < 3) moved = true; } };
  const viewD = new Float32Array(7), glide = (a, b, s) => a < b ? Math.min(b, a + s) : Math.max(b, a - s); let tallItems = [];

  // ---- What you can tap
  let aims = null; const ray3 = new THREE.Vector3(), boxA = new THREE.Box3(), bubbleList = [], bubblePool = [];
  /** Everything that can be focused. pos is live: it follows whoever it belongs to. */
  function targets() {
    if (aims) return aims; aims = []; const S = S0; if (!S) return aims;
    for (const a of people) if (a.on) aims.push({ id: a.id === 'guest' ? a.kind : a.id, kind: a.id === 'me' ? 'me' : 'person', go: a.visitor ? 'clients' : undefined, get name() { return a.name; }, get job() { return a.job; }, get doing() { return upTo(a); }, get desk() { return a.arrived && a.spot && a.spot.chair >= 0 && a.spot.chair < 3 ? a.spot.chair : null; }, open: true, pos: a.pos, r: 0.5, h: 1.5 });
    aims.push({ id: 'nickel', kind: 'pet', name: 'Nickel', job: 'Office tortoise', get doing() { return nick.why; }, desk: null, open: true, pos: nick.pos, r: 0.3, h: 0.35 });
    S.desks.forEach((d, k) => { aims.push({ id: 'desk' + k, kind: 'desk', go: k === 1 ? 'news' : 'trading', name: k === 1 ? 'News desk' : 'Trading desk', job: '', doing: '', desk: k, open: true, pos: new THREE.Vector3(d.x + 1, 0, d.y + 0.75), r: 1, h: 1.3 }); });
    for (const A of AREAS) if (!/^hq/.test(A.step) || has(A.step)) aims.push({ id: A.id, kind: 'area', go: A.go, name: A.name, job: '', doing: '', desk: null, open: !A.step || has(A.step), pos: new THREE.Vector3((A.r[0] + A.r[2]) / 2, 0, (A.r[1] + A.r[3]) / 2), r: Math.max(A.r[2] - A.r[0], A.r[3] - A.r[1]) / 2, h: 0.1 });
    return aims;
  }
  function floorAt(rc) { const r = rc.ray; if (r.direction.y >= -1e-6) return null; const t = -r.origin.y / r.direction.y; return ray3.copy(r.direction).multiplyScalar(t).add(r.origin); }
  function hit(rc) {
    let best = null, bd = Infinity; for (const a of targets()) { if (a.kind === 'area') continue; const p = a.pos, desk = a.kind === 'desk'; boxA.min.set(p.x - (desk ? 0.95 : a.r), 0, p.z - (desk ? 0.7 : a.r)); boxA.max.set(p.x + (desk ? 0.95 : a.r), a.h, p.z + (desk ? 0.35 : a.r)); const h = rc.ray.intersectBox(boxA, ray3); if (h) { const d = h.distanceTo(rc.ray.origin) + (desk ? 0.5 : 0); if (d < bd) { bd = d; best = a.id; } } }
    if (best) return best; const f = floorAt(rc); if (f) for (const A of AREAS) if (!(/^hq/.test(A.step) && !has(A.step)) && f.x >= A.r[0] && f.x < A.r[2] && f.z >= A.r[1] && f.z < A.r[3]) return A.id; return null;
  }
  function tileAt(rc) { const f = floorAt(rc); if (!f || f.x < 0 || f.z < 0 || f.x >= Sim.GRID || f.z >= Sim.GRID) return null; return { x: Math.floor(f.x), y: Math.floor(f.z) }; }

  // ---- The desk you are placing
  let ghostKey = '';
  function ghost(S, g) {
    const face = Math.round(yawNow / (PI / 4)) * PI / 4, key = g ? [g.x, g.y, S.desks.length, face].join() : ''; if (key === ghostKey) return; ghostKey = key; dirty = true; ghostMesh.visible = ghostTiles.visible = !!g; if (!g) return; const n = Sim.GRID, ok = Sim.canPlace(S, g.x, g.y);
    ghostMesh.position.set(g.x, 0, g.y); ghostMesh.material.color.setRGB(ok ? 1 : 1.0, ok ? 1 : 0.62, ok ? 1 : 0.55); const B = M.Builder(); B.layer = 'clear';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const can = Sim.canPlace(S, x, y), own = y === g.y && (x === g.x || x === g.x + 1) || y === g.y + 1 && x === g.x; B.alpha = own ? 0.85 : 0.42; const c = (own ? ok : can) ? 'leaf' : 'brick', q = 0.045; B.flat(x + q, y + q, x + 1 - q, y + 1 - q, 0.045, c); B.alpha = own ? 1 : 0.85;
      B.at(x + 0.5, 0.05, y + 0.5, face, () => { const stroke = (x0, z0, x1, z1) => { const d = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / d * 0.045, nz = (x1 - x0) / d * 0.045; B.quad([x0 + nx, 0, z0 + nz], [x1 + nx, 0, z1 + nz], [x1 - nx, 0, z1 - nz], [x0 - nx, 0, z0 - nz], 'paper'); }; if (c === 'leaf') { stroke(-0.17, 0.0, -0.05, 0.13); stroke(-0.08, 0.13, 0.18, -0.14); } else { stroke(-0.14, -0.14, 0.14, 0.14); stroke(-0.14, 0.14, 0.14, -0.14); } }); }
    ghostTiles.geometry.dispose(); ghostTiles.geometry = join([{ d: packed(B) }], 'clear');
  }

  // ---- Reactions, always after the fact
  let hurryTill = 0;
  function feel(a, how, why, icon, secs) { if (!a.on || a.outside || a.delay > 0) return; a.react = how; a.reactT = secs; a.reactAge = 0; a.reactWhy = why || ''; a.canStand = !!(a.arrived && a.spot && a.spot.chair >= 0) && !behind(a, a); a.icon = icon; a.bubble = Math.min(secs + 0.4, 3); }
  /** kind: buy gain loss good bad crash goal shot div desk hire. info: a sentence, or { text, win }. */
  function react(kind, info) {
    const S = S0; if (!S) return; const text = typeof info === 'string' ? info : info && info.text || '', me = people[0], win = !(info && info.win === false), all = (how, why, icon, secs) => { for (const a of people) if (a !== me && a.id !== 'guest') feel(a, how, why, icon, secs); };
    if (kind === 'crash') { lightFx = 'crash'; lightT = 0; hurryTill = clock + 7; for (const a of people) { feel(a, 'startled', text || 'Prices fell hard this month!', 'alert', 0.95); a.left = 0; if (a.id !== 'guest') a.act = null; } papers(); }
    else if (kind === 'good') { lightFx = 'good'; lightT = 0; feel(me, 'cheer', text || 'A very good month!', 'coin', 2); all('cheer', 'A very good month!', '', 1.8); }
    else if (kind === 'bad') { feel(me, 'slump', text || 'A bad month.', '', 2.6); all('slump', 'A bad month. It happens.', '', 2.2); }
    else if (kind === 'goal') { lightFx = 'good'; lightT = 0; feel(me, 'cheer', text || 'A goal reached!', 'coin', 4); all('cheer', 'The firm reached a goal!', 'coin', 3.4); coins(14); }
    else if (kind === 'gain') feel(me, 'cheer', text || 'Sold at a gain.', 'coin', 2.4); else if (kind === 'loss') feel(me, 'slump', text || 'Sold at a loss.', '', 2.6);
    else if (kind === 'shot') { if (win) { feel(me, 'cheer', text || 'A long shot paid off!', 'coin', 3); coins(14); } else feel(me, 'slump', text || 'A long shot did not work out.', '', 3); }
    else if (kind === 'desk') { feel(me, 'cheer', text || 'A new desk! Room for more clients.', '', 2.4); } else if (kind === 'hire') { feel(me, 'wave', text || 'Saying hello to someone new.', '', 2.4); all('wave', 'Saying hello.', '', 2); }
    else if (kind === 'buy') { me.bubble = 2; me.icon = 'coin'; if (text) { me.reactWhy = text; me.why = text; } } else if (kind === 'div') { me.bubble = 2.4; me.icon = 'coin'; if (text) me.why = text; }
    dirty = true;
  }
  /** A small bubble over someone, drawn by the page from bubbles(). */
  const say = (id, text, icon, secs) => { const a = id === 'post' || id === 'courier' ? people[6] : who(id); if (!a || !a.on) return; a.say = text; a.sayT = secs || 3; a.sayIcon = icon || ''; dirty = true; };
  /** Bubbles to draw now. The list and its positions are reused, so read them at once. */
  function bubbles() {
    bubbleList.length = 0; let i = 0; for (const a of people) { if (!a.on || a.delay > 0) continue; const t = a.sayT > 0; if (!t && !(a.bubble > 0 && a.icon)) continue; const b = bubblePool[i] || (bubblePool[i] = { id: '', text: '', icon: '', pos: new THREE.Vector3() }); i++; b.id = a.id === 'guest' ? a.kind : a.id; b.text = t ? a.say : ''; b.icon = t ? a.sayIcon : a.icon; b.pos.set(a.x, 1.72 + a.cur[2], a.z); bubbleList.push(b); }
    if (nick && nick.bubble > 0 && nick.icon) { const b = bubblePool[i] || (bubblePool[i] = { id: '', text: '', icon: '', pos: new THREE.Vector3() }); b.id = 'nickel'; b.text = ''; b.icon = nick.icon; b.pos.set(nick.x, 0.55, nick.z); bubbleList.push(b); } return bubbleList;
  }
  const meet = (a, c) => { a.visit = c.id; a.name = c.name; a.job = c.trade[0].toUpperCase() + c.trade.slice(1); a.leaving = false; a.fresh = 0; };
  /** People who want advice: each has a place in the office for as long as they wait, comes in by the street door and leaves by it. */
  function queue(list) {
    if (!S0 || !skel) return; const seats3 = people.filter(a => a.visitor), here = S0.phase === 'month' ? list : []; for (const a of seats3) if (a.on && !a.leaving && !here.some(c => c.id === a.visit)) { a.leaving = true; a.act = null; aims = null; }
    let wait = 0; for (const c of here) { if (seats3.some(a => a.on && a.visit === c.id)) continue; const a = seats3.find(q => !q.on); if (!a) break; meet(a, c); enter(a, wait); wait += 1.5; aims = null; }
  }
  /** Someone at the street door: 'post' with a letter or 'courier' with a box. One at a time. */
  function visit(kind) { const g = people[6]; if (g.on || !S0 || kind !== 'post' && kind !== 'courier') return false; enter(g, 0); g.kind = kind; g.name = kind === 'post' ? 'Post' : 'Courier'; g.job = 'Visitor'; const act = ACT[kind === 'post' ? 'letter' : 'parcel']; g.act = act; g.key = kind; g.why = act.why(); g.icon = act.icon; g.bubble = 3; g.carry = act.carry; g.spot = SPOT.bell; g.left = 1.8; g.goal = ''; aims = null; return true; }

  // ---- Starting, and following the state
  const TEXT = { odette: ['Odette Finch', 'Odette Finch has joined. She checks old rumors.'], bram: ['Bram Tulley', 'Bram Tulley has joined. He looks after the front desk.'], posy: ['Posy Lindqvist', 'Posy Lindqvist has joined. The kettle is on.'], mabel: ['Mabel Okoro', 'Mabel Okoro has joined. She keeps the books.'], idris: ['Idris Vane', 'Idris Vane has joined. He looks after the servers.'],
    office: ['My office', 'Your own office is finished. The dust sheet is off the desk.'], meeting: ['Meeting room', 'The meeting room is finished. It has real walls now.'], full: ['Trading floor', 'Brass lamps, pictures and more plants have arrived. The place looks full.'],
    clara: ['Clara Reyes', 'Clara Reyes has joined. She sees clients who want advice.'], dev: ['Dev Malhotra', 'Dev Malhotra has joined. He sees clients who want advice.'], helena: ['Helena Strand', 'Helena Strand has joined. She leads the advisers.'], nora: ['Nora Whitlock', 'Nora Whitlock has joined. The Market Courier arrives now.'], soren: ['Soren Adeyemi', 'Soren Adeyemi has joined. The Meridian Review arrives now.'],
    hq1: ['Regional office', 'The firm has a trading hall, an advisory floor and a newsroom.'], hq2: ['Corporate headquarters', 'Stone walls, a boardroom, a vault and a marble lobby.'], hq3: ['Financial institution', 'Higher walls, a brass bull and flags at the door.'] };
  function due(S) { const d = []; for (const k of ORDER) if (S.rooms.includes(k)) d.push(k); if (S.desks.length > 2) d.push('desk2'); S.goals.forEach((g, i) => { if (g) d.push('plaque' + i); }); return d; }
  let priceKey = null, crashKey = 0;
  const board = S => { if (S.p !== priceKey || known !== crashKey) { priceKey = S.p; crashKey = known; paint(S); } };
  /** Everyone and everything where the state says, without a walk. */
  function reset(S) {
    S0 = S; known = Sim.crashKnown(S); have = new Set(due(S)); people.forEach(a => { a.on = false; a.react = null; a.act = null; a.bubble = 0; a.say = ''; a.sayT = 0; a.leaving = false; a.way.length = 0; a.fresh = 0; a.spot = null; a.seq = 0; a.outside = 0; a.delay = 0; a.stuck = 0; a.going = false; a.goal = ''; a.cur.fill(0); }); pop = 1; U.uSize.value[1] = 1; lightFx = null; hurryTill = 0; for (const b of bits) { b.on = false; b.t = 0; } priceKey = null;
    layout(S, new Set()); layoutKey = keyOf(S); nick = nick || { pos: new THREE.Vector3(), way: [] }; const cold = winter(S), at = cold ? NAP : BASK.find((b, i) => i && !solid[T(Math.floor(b[0]), Math.floor(b[1]))] && !slow[T(Math.floor(b[0]), Math.floor(b[1]))]); Object.assign(nick, { on: true, x: at[0], z: at[1], turn: 0.8, act: cold ? 'sleep' : 'rest', wait: 5, k: 0, t: 0, stride: 0, tuck: cold ? 1 : 0, why: '', icon: '', bubble: 0, moving: false, gx: 0, gz: 0, step: 0 }); nick.way.length = 0; nick.tile = T(Math.floor(nick.x), Math.floor(nick.z));
    for (const a of people) { if (a.id === 'guest' || a.visitor) continue; if (a.id !== 'me' && !works(S, a)) continue; if (S.phase === 'over' && a.id !== 'me') continue; put(a, homeOf(S, a)); a.act = null; a.left = 0; a.seq = -1; plan(S, a); }
    if (S.phase === 'month') S.visits.slice(0, 3).forEach((c, k) => { const a = who('visitor' + (k + 1)); meet(a, c); put(a, SPOT['wait' + k]); a.act = null; a.left = 0; plan(S, a); }); board(S); aims = null; dirty = moved = true; lastReal = 0;
  }
  const keyOf = S => S.desks.map(d => d.x + ',' + d.y).join(';') + [...have].join();
  /** Moves the office on to match the state. Returns what is new since last time. */
  function sync(S) {
    if (!S0) { reset(S); return []; } S0 = S; known = Sim.crashKnown(S); const out = [], fresh = new Set(); let delay = 0;
    for (const k of due(S)) if (!have.has(k)) { have.add(k); fresh.add(k); }
    const key = keyOf(S); if (key !== layoutKey) { layoutKey = key; layout(S, fresh); if (fresh.size) { pop = 0; U.uSize.value[1] = 0; } ghostKey = '~'; ghost(S, null); clearWay(S, fresh); }
    for (const k of fresh) {
      if (k === 'desk2') { const d = S.desks[2]; out.push({ kind: 'desk', id: 'desk2', name: 'Third desk', text: 'The new desk is in, and the rug is rolled out.', pos: { x: d.x + 1, z: d.y + 0.5 } }); } else if (k.startsWith('plaque')) { const i = Number(k[6]), g = [CONFIG.goal_1, CONFIG.goal_2, CONFIG.goal_3, CONFIG.goal_4][i].value; out.push({ kind: 'plaque', id: k, name: 'Plaque', text: `A plaque for reaching ${usd(g)} is up on the wall.`, pos: { x: 5.1, z: 0.1 } }); }
      else if (!HOME[k]) { const A = AREAS.find(q => q.step === k) || AREAS[0]; out.push({ kind: 'area', id: A.id, name: TEXT[k][0], text: TEXT[k][1], pos: { x: (A.r[0] + A.r[2]) / 2, z: (A.r[1] + A.r[3]) / 2 } }); }
    }
    // People come and go with the payroll; the furniture of someone let go stays
    for (const a of people) { if (a.id === 'me' || a.id === 'guest' || a.visitor) continue; const on = works(S, a); if (on === (a.on && !a.leaving)) continue;
      if (!on) { if (S.phase !== 'over') { a.leaving = true; a.act = null; } continue; } if (!a.on) enter(a, delay); else { a.leaving = false; a.act = null; a.goal = ''; } a.fresh = a.id === 'odette' ? 0 : 1; delay += 1.4; if (!a.clerk) out.push({ kind: 'person', id: a.id, name: a.name, text: TEXT[a.id][1], pos: { x: 1.5, z: 9.5 } }); }
    for (const a of people) if (a.on && a.act && a.id !== 'guest') { if ((a.act === ACT.crashMe || a.act === ACT.calm || a.key === CRASH[a.id]) && known !== 1) a.left = Math.min(a.left, a.slot * 0.5); else if (known === 1 && a.key !== 'off') a.left = Math.min(a.left, 0.2 + a.slot * 0.3); else if (a.arrived || a.at !== 'someone') a.why = a.act.why(S, a); if (S.phase !== 'month' && a.key !== 'off') a.left = 0; }
    queue(S.visits); board(S); aims = null; dirty = true; return out;
  }
  /** Anyone standing where furniture has just landed steps to the nearest free tile, and everyone finds their way again. */
  function clearWay(S) {
    for (const a of people) { if (!a.on || a.outside || a.delay > 0) continue; if (solid[a.tile] || a.spot && a.spot.need === null && a.arrived && solid[a.tile]) { const x = a.tile % W, y = (a.tile / W) | 0; let best = -1, bd = 99; for (let i = 0; i < W * W; i++) if (!solid[i] && !slow[i] && !people.some(p => p !== a && p.on && p.tile === i)) { const d = Math.hypot(i % W - x, ((i / W) | 0) - y); if (d < bd) { bd = d; best = i; } } a.tile = best; a.x = best % W + 0.5; a.z = ((best / W) | 0) + 0.5; a.sitting = 0; a.arrived = false; a.act = null; }
      if (a.spot && !a.arrived) { a.going = false; if (solid[T(a.spot.x, a.spot.y)]) a.act = null; else if (a.goal !== 'door') go(a, a.spot.x, a.spot.y); else go(a, 0, 9); } if (a.id === 'odette' && a.arrived) { a.arrived = a.spot === homeOf(S, a) || a.spot.chair < 0; a.left = Math.min(a.left, 0.1); if (!a.arrived) a.act = null; } }
    if (nick && (solid[nick.tile] || slow[nick.tile])) { for (const b of BASK) if (!solid[T(Math.floor(b[0]), Math.floor(b[1]))] && !slow[T(Math.floor(b[0]), Math.floor(b[1]))]) { nick.x = b[0]; nick.z = b[1]; nick.tile = T(Math.floor(b[0]), Math.floor(b[1])); break; } nick.way.length = 0; nick.act = 'rest'; nick.wait = 3; } else if (nick) { nick.way.length = 0; if (nick.act === 'plod') { nick.act = 'rest'; nick.wait = 1; } }
  }

  /** Moves the world on. dt 0 holds everyone still, but walls, reactions and things popping in still finish. */
  function update(dt, S, o) {
    o = o || {}; const now = performance.now() / 1000; real = o.real || Math.max(dt, lastReal ? Math.min(0.1, now - lastReal) : 0.016); lastReal = now; S0 = S; known = Sim.crashKnown(S); quiet = !!o.quiet; speed = o.fast ? v('fast_speed') : 1; const d = Math.min(0.1, dt) * speed; alive = false; if (!skel || !nick) return;
    if (d > 0) { clock += d; tortoise(S, d); traffic(d); alive = true; } nick.pos.set(nick.x, 0, nick.z); used.box = used.letter = used.can = used.leaf = false;
    for (const a of people) {
      if (!a.on) { draw(a); continue; } const rt = Math.max(d, a.react ? real : 0); a.bubble -= Math.max(d, a.react ? real : 0); if (a.sayT > 0) a.sayT -= real;
      if (a.react) { alive = true; a.reactAge += real; a.t += real; a.reactT -= real; if (a.canStand && a.react !== 'slump' && a.react !== 'wave') a.sitting = Math.max(0, a.sitting - real * 6); if (a.reactT <= 0) { a.react = null; a.reactWhy = ''; if (a.act) a.icon = ''; } } else if (d > 0) { const was = a.on; person(S, a, d); if (was !== a.on) { aims = null; if (a.visitor) queue(S.visits); } }
      if (rt > 0) pose(a, S, rt); draw(a);
    }
    if (loose(real)) alive = true; drawRest(Math.max(d, alive ? real : 0));
    if (pop < 1) { pop = quiet ? 1 : Math.min(1, pop + real / Math.max(0.05, v('pop_seconds') * 1.6)); alive = true; } U.uSize.value[1] = pop;
    if (d > 0) { blink += d; const on = blink % 1.6 < 0.9 ? 0 : 1; U.uTintC.value[4].set(0.02, 0.04, 0.06, on * 0.85); }
    if (lightFx) alive = true; light(S.month, o.k, real); if (alive) moved = true;
  }
  let warm = false;
  function render(camera) { if (movers) { let k = people.length - 1; while (k > 0 && !people[k].on) k--; if (movers.geometry.drawRange.count !== ends[k]) movers.geometry.setDrawRange(0, ends[k]); }
    if (!warm) { warm = true; const was = ghostMesh.visible; ghostMesh.visible = true; renderer.compile(scene, camera); ghostMesh.visible = was; } // so placing a desk never waits
    frame++; const cast = moved && (frame % Math.max(1, v('shadow_every')) === 0 || dirty); if (cast) { renderer.shadowMap.needsUpdate = true; moved = false; } renderer.render(scene, camera); dirty = false;
    if (cast || !stats.calls) { stats.calls = renderer.info.render.calls; stats.triangles = renderer.info.render.triangles; } // counted on frames that also redraw shadows, the dear ones
  }
  const stats = { calls: 0, triangles: 0, ghosts: 0 };
  const busy = () => alive || dirty || moved || wall.left % 1 > 0 || wall.back % 1 > 0 || town[3] % 1 > 0 || town[4] % 1 > 0 || town[5] % 1 > 0 || town[6] % 1 > 0;

  /** What the areas show from the first day, besides what models.js has: the HR corner, and boxes where the sofa will stand. The front desk is there from the start, and the desk in the office waits under its dust sheet. */
  function dayOne() {
    const crate = (B, x, y, z, w, h, d, ry) => B.at(x, y, z, ry, () => { B.box(0, 0, 0, w, h, d, 'oak', { t: 'sand' }); B.box(0, h, 0, w + 0.004, 0.006, 0.09, 'cream'); });
    const seat = (B, x, z, ry) => B.at(x, 0, z, ry, () => { B.box(0, 0.28, 0, 0.84, 0.09, 0.6, 'teal', { b: 0.03, bot: true }); B.box(0, 0.4, -0.26, 0.84, 0.4, 0.09, 'teal', { b: 0.03, bot: true }); for (const s of [-1, 1]) for (const t of [-1, 1]) B.box(s * 0.34, 0, t * 0.21, 0.08, 0.29, 0.08, 'walnut'); });
    return [
      { name: 'boxes-sofa', until: 'bram', f: B => { crate(B, 1.6, 0, 11.45, 0.8, 0.6, 0.66, 0.2); crate(B, 1.55, 0.6, 11.45, 0.56, 0.4, 0.5, -0.15); crate(B, 2.45, 0, 11.5, 0.6, 0.42, 0.6, -0.1); } },
      { name: 'hr-board', f: B => B.at(6.5, 0, 9.45, 0.5, () => { for (const s of [-1, 1]) { B.box(s * 0.4, 0, 0, 0.08, 1.35, 0.08, 'walnut'); B.box(s * 0.4, 0, 0, 0.1, 0.06, 0.4, 'walnut'); } B.box(0, 0.5, 0.02, 0.98, 0.82, 0.08, 'walnut', { bot: true }); B.box(0, 0.56, 0.05, 0.86, 0.7, 0.04, 'sand', { bot: true });
        for (const [x, y, w, h, c, q] of [[-0.24, 0.93, 0.26, 0.28, 'paper', 0.04], [0.16, 0.9, 0.34, 0.3, 'mint', -0.05], [-0.18, 0.6, 0.34, 0.26, 'gold', -0.03], [0.24, 0.6, 0.24, 0.25, 'paper', 0.06]]) { B.box(x, y, 0.075, w, h, 0.012, c, { rz: q, bot: true }); B.box(x, y + h - 0.05, 0.085, 0.04, 0.04, 0.02, 'brick', { bot: true }); } }) },
      { name: 'hr-corner', until: 'posy', f: B => { B.box(8.5, 0, 10.65, 3.1, 0.016, 1.5, 'plum'); B.box(8.5, 0.016, 10.65, 2.9, 0.004, 1.3, 'coral'); B.box(8.5, 0.02, 10.65, 2.8, 0.004, 1.2, 'plum'); seat(B, 7.45, 10.65, PI / 2); seat(B, 9.55, 10.65, -PI / 2);
        B.cyl(8.5, 0.02, 10.65, 0.22, 0.05, 8, 'walnut'); B.cyl(8.5, 0.06, 10.65, 0.06, 0.44, 6, 'walnut'); B.cyl(8.5, 0.5, 10.65, 0.38, 0.07, 12, 'oak', { b: 0.02, bot: true }); B.box(8.42, 0.57, 10.62, 0.24, 0.02, 0.32, 'paper', { ry: 0.3 }); B.cyl(8.68, 0.57, 10.78, 0.055, 0.11, 8, 'gold', { t: 'walnut' }); } }];
  }
  /** Makes the renderer, the scene and every mesh. Call once. */
  function init(canvas) {
    if (document.fonts) document.fonts.load('700 38px "Inter"').then(() => { if (S0) paint(S0); }, () => {}); // the board is painted again in the right letters
    canvas.addEventListener('webglcontextrestored', () => { moved = dirty = true; });
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping; scene = new THREE.Scene(); scene.background = new THREE.Color(C.sky); scene.matrixAutoUpdate = false;
    sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; const r = v('shadow_reach'); Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 5, far: 55 }); sun.shadow.mapSize.set(v('shadow_size'), v('shadow_size')); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.025; sun.shadow.radius = v('shadow_soft'); sun.target.position.set(6, 0, 6); fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(sun, sun.target, fill);
    pic = document.createElement('canvas'); pic.width = pic.height = 1024; picTex = new THREE.CanvasTexture(pic); picTex.colorSpace = THREE.SRGBColorSpace; picTex.anisotropy = 4;
    const lam = o => new THREE.MeshLambertMaterial({ vertexColors: true, shadowSide: THREE.FrontSide, ...o }), bas = o => new THREE.MeshBasicMaterial(o);
    mats = { solid: kit(lam(), { kit: 1, paint: 1 }), tall: kit(lam({ transparent: true }), { kit: 1, paint: 1, fade: 1 }), clear: kit(bas({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), { kit: 1, paint: 1, clear: 1 }), town: kit(lam(), { kit: 1, paint: 1, out: 1 }), townClear: kit(bas({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), { kit: 1, paint: 1, clear: 1, out: 1 }), screen: kit(bas({ map: picTex, transparent: true }), { kit: 1, fade: 1 }), move: kit(lam(), { paint: 1 }), depth: kit(new THREE.MeshDepthMaterial(), { kit: 1, depth: 1 }), ghost: null };
    const mesh = (g, m, o) => { const x = new THREE.Mesh(g || new THREE.BufferGeometry(), m); x.frustumCulled = false; x.matrixAutoUpdate = false; Object.assign(x, o); scene.add(x); return x; };
    staticMeshes = { solid: mesh(null, mats.solid, { castShadow: true, receiveShadow: true, customDepthMaterial: mats.depth }), tall: mesh(null, mats.tall, { castShadow: true, receiveShadow: true, customDepthMaterial: mats.depth, renderOrder: 1 }), screen: mesh(null, mats.screen, { renderOrder: 2 }), clear: mesh(null, mats.clear, { renderOrder: 4 }), grounds: mesh(null, mats.town, { receiveShadow: true }), groundsPic: mesh(null, mats.screen, { renderOrder: 2 }) };
    catalogue = M.items().filter(it => it.name !== 'boxes-front').concat(dayOne()); catalogue.find(it => it.name === 'front').step = null; let f = 0; for (const it of catalogue) if (it.tall) { it.fade = ++f; tallItems.push(it); } if (f > 63) throw new Error('Too many see-through things');
    const B = M.Builder(); M.town(B); const t = [{ d: packed(B) }]; townMeshes = [mesh(join(t, 'solid'), mats.town, { receiveShadow: true }), mesh(join(t, 'clear'), mats.townClear, { renderOrder: 3 })];
    // Everyone and everything that moves is one mesh with many bones
    const P = M.Builder(); P.layer = 'move'; ['brick', 'blue', 'blue', 'blue', 'plum'].forEach((c, i) => P.with({ bone: X.chair + i }, () => M.chair(P, c))); M.tortoise(P, X.nick); ['brick', 'gold', 'teal'].forEach((c, i) => P.with({ bone: X.car + i }, () => M.car(P, c, i === 2)));
    for (const [k, fn] of [['door', M.door], ['box', M.box], ['letter', M.letter], ['can', M.can], ['leaf', M.lettuce]]) P.with({ bone: X[k] }, () => fn(P)); for (let i = 0; i < 3; i++) P.with({ bone: X.steam + i }, () => M.steam(P)); for (let i = 0; i < 14; i++) P.with({ bone: X.coin + i }, () => M.coin(P)); for (let i = 0; i < 12; i++) P.with({ bone: X.sheet + i }, () => M.sheet(P));
    // People come last in the mesh, so the ones who have not joined yet cost nothing
    IDS.forEach((id, i) => { M.person(P, i * BONES, id); ends[i] = P.layers.move.pos.length / 3; });
    const bones = Array.from({ length: X.count }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; return b; }); skel = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())); movers = new THREE.SkinnedMesh(join([{ d: packed(P) }], 'move'), mats.move); movers.frustumCulled = false; movers.castShadow = movers.receiveShadow = true; movers.matrixAutoUpdate = false; movers.bind(skel, new THREE.Matrix4()); scene.add(movers); for (let i = 0; i < X.count; i++) hide(i);
    const G = M.Builder(); M.desk(G, 0, 0, 2, false); G.at(0.54, 0, 1.3, PI, () => M.chair(G, 'blue')); const gm = kit(lam({ transparent: true, opacity: 0.78, depthWrite: true }), { kit: 1, paint: 1, clear: 1 }); ghostMesh = mesh(join([{ d: packed(G) }], 'solid'), gm, { renderOrder: 5, visible: false, matrixAutoUpdate: true }); ghostTiles = mesh(null, mats.clear, { renderOrder: 4.5, visible: false });
  }
  function size(w, h, dpr) { renderer.setPixelRatio(Math.min(dpr || 1, v('dpr_max'))); renderer.setSize(w, h, false); dirty = true; }

  return { queue, init, size, reset, sync, update, render, view, targets, hit, tileAt, ghost, react, say, bubbles, places: PLACES, visit, coins, busy, stats: () => ({ calls: stats.calls, triangles: stats.triangles }), get tiles() { return SIZE; }, get scene() { return scene; }, get renderer() { return renderer; },
    /** For checks only: everyone in the office, and which tiles are taken. */
    inside: { stats, homeOf, staticMeshes: () => staticMeshes, have: () => [...have], go, people, solid, slow, chairs, get nickel() { return nick; }, SPOT, ACT, put, plan } };
})();
