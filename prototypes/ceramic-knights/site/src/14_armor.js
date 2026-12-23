// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 14 armor: the inspector. One knight on a stand: pieces, exploded view,
// section cut, wireframe, colliders, skeleton, and the baked animation clips.
// ============================================================================
const PIECE_ORDER = ['helmet', 'breastplate', 'backplate', 'pauldron_l', 'pauldron_r', 'rerebrace_l', 'rerebrace_r', 'vambrace_l', 'vambrace_r', 'cuisse_l', 'cuisse_r', 'poleyn_l', 'poleyn_r'];
const PIECE_LONG = { helmet: 'Helmet', breastplate: 'Breastplate', backplate: 'Backplate', pauldron: 'Pauldron', rerebrace: 'Rerebrace (upper arm)', vambrace: 'Vambrace (forearm)', cuisse: 'Cuisse (thigh padding)', poleyn: 'Poleyn (knee)' };
const EXPLODE = { helmet: [0, 0.26, 0.02], breastplate: [0, 0.02, 0.24], backplate: [0, 0.02, -0.24], pauldron: [0.2, 0.1, 0], rerebrace: [0.2, 0.02, 0], vambrace: [0.24, -0.04, 0.04], cuisse: [0.16, 0, 0.1], poleyn: [0.08, -0.02, 0.22] };
const CLIP_LABEL = { idle_pflug: 'Guard', zornhau: 'Zornhau', oberhau: 'Oberhau', unterhau: 'Unterhau', thrust: 'Thrust', block: 'Block', parry: 'Parry', dodge: 'Dodge', b_walk: 'March', b_hit: 'Struck', b_fall: 'Knocked down', b_victory: 'Sword raised' };
const pieceLabel = (n) => (PIECE_LONG[pieceBase(n)] || pieceBase(n)) + (/_l$/.test(n) ? ', left' : /_r$/.test(n) ? ', right' : '');

class ArmorView {
  constructor(app) {
    this.app = app;
    this.S = { explode: false, section: false, wire: false, colliders: false, skeleton: false, under: true, cut: 0.01, sel: null, hidden: [], clip: 'rest' };
    this.built = false; this.ex = 0;
  }
  build() {
    const app = this.app, T_ = T;
    this.built = true;
    const CUT = new T.Color(0xc23a2e);
    const patch = (m) => { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n if (!gl_FrontFacing) gl_FragColor = vec4(${CUT.r.toFixed(3)},${CUT.g.toFixed(3)},${CUT.b.toFixed(3)},1.0);`); }; m.customProgramCacheKey = () => 'sec1'; return m; };
    // the ware's pattern and the section cut in one program
    const glazePatch = () => { const m = crackPatch(new T.MeshPhysicalMaterial({ roughness: 0.26, clearcoat: 0.85, clearcoatRoughness: 0.14 })), a = m.onBeforeCompile; patch(m); const b = m.onBeforeCompile; m.onBeforeCompile = (sh) => { a(sh); b(sh); }; m.customProgramCacheKey = () => 'glaze2-cut'; return m; };
    const M = this.M = {
      glaze: glazePatch(),
      trim: patch(new T.MeshStandardMaterial({ roughness: 0.3 })), bisque: patch(new T.MeshStandardMaterial({ roughness: 0.92 })),
      padding: patch(new T.MeshStandardMaterial({ roughness: 0.96 })), leather: patch(new T.MeshStandardMaterial({ roughness: 0.62 })),
      iron: patch(new T.MeshStandardMaterial({ roughness: 0.45, metalness: 0.8 })), gambeson: patch(new T.MeshStandardMaterial({ roughness: 0.96 })),
      cloth: new T.MeshStandardMaterial({ roughness: 0.85 }), charge: new T.MeshStandardMaterial({ roughness: 0.3 }),
      blade: patch(new T.MeshPhysicalMaterial({ roughness: 0.22, clearcoat: 0.8 })), edge: patch(new T.MeshPhysicalMaterial({ color: 0xfbf9f4, roughness: 0.12, clearcoat: 1 })),
      rune: patch(new T.MeshStandardMaterial({ roughness: 0.35, metalness: 0.4 })),
      collider: new T.MeshBasicMaterial({ color: 0x37e07a, wireframe: true, transparent: true, opacity: 0.8, depthTest: false }),
    };
    this.ARM = ['glaze', 'trim', 'bisque', 'padding', 'leather', 'iron'];
    this.HL = {}; for (const k of this.ARM) this.HL[k] = k === 'glaze' ? glazePatch() : patch(M[k].clone());
    const k = this.root = T.SkeletonUtils.clone(app.gltf.scene);
    k.position.set(0, 0, 0); app.scene.add(k); k.updateMatrixWorld(true);
    this.bones = {}; this.rest = {}; this.pieces = {}; this.colliders = []; this.under = []; this.sockets = {}; this.swordMeshes = [];
    k.traverse((o) => { if (o.isBone) { this.bones[o.name] = o; this.rest[o.name] = { q: o.quaternion.clone(), p: o.position.clone() }; } });
    k.traverse((o) => {
      const ex = o.userData || {};
      if (ex.collider) { o.traverse((m) => { if (m.isMesh) { m.material = M.collider; m.visible = false; m.renderOrder = 5; this.colliders.push(m); } }); return; }
      if (ex.armor_part && !o.isBone) {
        const p = this.pieces[ex.armor_part] = { name: ex.armor_part, ex, meshes: [], bone: null };
        o.traverse((m) => { if (m.isMesh && !(m.userData && m.userData.collider)) { p.meshes.push(m); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.matName = m.material.name; m.material = M[m.material.name] || M.glaze; } });
      }
      if (ex.underlayer) o.traverse((m) => { if (m.isMesh) { this.under.push(m); m.userData.without = ex.shown_without || null; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.material = m.material.name === 'leather' ? M.leather : m.material.name === 'bisque' ? M.bisque : M.gambeson; } });
      if (ex.prop === 'sword') o.traverse((m) => { if (m.isMesh) { m.frustumCulled = false; m.castShadow = true; m.material = M[m.material.name] && M[m.material.name].isMaterial ? M[m.material.name] : M.trim; this.swordMeshes.push(m); } });
      if (ex.socket) this.sockets[ex.part + ':' + ex.socket] = o;
    });
    // explode vectors in the parent bone's space; pick proxies carried by the armour bones
    const anyMesh = Object.values(this.pieces)[0].meshes[0], sk = anyMesh.skeleton;
    this.constraints = [];
    for (const p of Object.values(this.pieces)) {
      p.bone = this.bones[p.ex.armor_bone];
      const side = /_r$/.test(p.name) ? -1 : 1, w = EXPLODE[pieceBase(p.name)] || [0, 0, 0];
      const qp = new T.Quaternion(); p.bone.parent.getWorldQuaternion(qp);
      p.explodeLocal = v3(w[0] * side, w[1], w[2]).applyQuaternion(qp.invert());
      if (p.ex.constraint && p.ex.constraint.type === 'copy_rotation') this.constraints.push({ b: p.bone, src: this.bones[p.ex.constraint.source], f: p.ex.constraint.factor });
      const bi = sk.bones.indexOf(p.bone);
      p.picks = p.meshes.map((m) => { const pm = new T.Mesh(m.geometry, new T.MeshBasicMaterial()); pm.visible = false; pm.matrixAutoUpdate = false; pm.matrix.copy(sk.boneInverses[bi]); pm.userData.piece = p.name; p.bone.add(pm); return pm; });
    }
    this.skel = new T.SkeletonHelper(k); this.skel.visible = false; app.scene.add(this.skel);
    this.axes = [];
    for (const n in this.bones) if (n.startsWith('armor_') || n === 'prop_sword') { const a = new T.AxesHelper(0.06); a.visible = false; a.material.depthTest = false; a.renderOrder = 6; this.bones[n].add(a); this.axes.push(a); }
    // charges
    this.charges = [];
    for (const key in this.sockets) {
      const sock = this.sockets[key];
      if (key.endsWith(':roundel') || key.endsWith(':emblem')) {
        const r = key.endsWith(':emblem') ? 0.04 : 0.03, grp = new T.Group();
        const disc = new T.Mesh(new T.CylinderGeometry(r, r, 0.006, 24), M.cloth); disc.position.y = 0.002; grp.add(disc);
        const em = new T.Mesh(new T.BufferGeometry(), M.charge); em.rotation.x = -Math.PI / 2; em.position.y = 0.005; grp.add(em);
        sock.add(grp); this.charges.push(() => { em.geometry.dispose(); em.geometry = new T.ExtrudeGeometry(chargeShape(HOUSES[app.S.house].charge, r * 0.8), { depth: 0.003, bevelEnabled: false }); });
      }
      if (key.endsWith(':plume')) {
        const grp = new T.Group();
        for (let i = 0; i < 5; i++) { const f = new T.Mesh(new T.SphereGeometry(1, 10, 6), M.cloth); f.scale.set(0.012, 0.07 - i * 0.006, 0.02); const a = -0.25 - i * 0.32; f.position.set((i % 2 ? 1 : -1) * 0.004 * i, 0.045 + Math.cos(a) * 0.03 * i, -Math.sin(-a) * 0.035 * i); f.rotation.x = a; f.castShadow = true; grp.add(f); }
        sock.add(grp);
      }
    }
    // clips baked into the model
    this.mixer = new T.AnimationMixer(k);
    this.clips = (app.gltf.animations || []).filter((c) => !/^rest/.test(c.name));
    // one-shot clips hold their last frame, rest a moment, then play again; only the guard loops
    this.act = null; this.hold = 0;
    this.mixer.addEventListener('finished', (e) => { if (e.action === this.act) this.hold = 1.3; });
    this.plane = new T.Plane(v3(-1, 0, 0), this.S.cut);
    app.R.localClippingEnabled = true;
    // the stand: a turned disc under the knight
    const st = new T.Mesh(new T.CylinderGeometry(0.62, 0.68, 0.04, 48), new T.MeshStandardMaterial({ color: 0x6b5a43, roughness: 0.8 }));
    st.position.y = -0.02; st.receiveShadow = true; k.add(st); this.stand = st;
    this.paint(); this.panel(); this.wire();
  }
  paint() {
    const h = HOUSES[this.app.S.house], M = this.M;
    M.glaze.color.setHex(h.glaze); M.trim.color.setHex(h.trim); M.trim.metalness = h.trimMetal; M.bisque.color.setHex(h.bisque);
    M.padding.color.setHex(h.padding); M.gambeson.color.setHex(h.gamb); M.leather.color.setHex(h.leather); M.iron.color.setHex(h.iron);
    M.cloth.color.setHex(h.cloth); M.charge.color.setHex(h.trim); M.charge.metalness = h.trimMetal;
    for (const g of [M.glaze, this.HL.glaze]) { const u = g.userData.u; u.uPat.value = PATTERNS[h.pattern] || 0; u.uCol2.value.setHex(h.glaze2); u.uYR.value.set(0.55, 1.5); }
    dropCrest(this.crest); this.crest = mountCrest(this.app.S.house, this.pieces.helmet.meshes, this.pieces.helmet.ex.armor_bone);
    M.blade.color.setHex(h.blade); M.rune.color.setHex(h.rune);
    for (const k in this.HL) { this.HL[k].color.copy(M[k].color); this.HL[k].metalness = M[k].metalness; this.HL[k].emissive = new T.Color(0x5a3a08); this.HL[k].emissiveIntensity = 0.55; }
    this.charges.forEach((c) => c());
  }
  setHouse() { if (this.built) { this.paint(); this.panel(); } }
  show(on) {
    const app = this.app;
    if (on && !this.built) this.build();
    if (!this.built) return;
    this.root.visible = on; this.skel.visible = on && this.S.skeleton;
    if (on) {
      this.saveCam = { p: app.cam.position.clone(), t: app.ctl.target.clone(), fov: app.cam.fov };
      app.cam.fov = fitFov(30, app.cam.aspect); app.cam.updateProjectionMatrix();
      const k = app.cam.aspect < 1.1 ? 0.8 : 1; // closer on a tall, narrow stage
      app.cam.position.set(1.15 * k, 0.72 + 0.42 * k, 2.75 * k); app.ctl.target.set(0, 0.72, 0);
      app.ctl.enabled = true; app.ctl.minDistance = 0.5; app.ctl.maxDistance = 7; app.ctl.update();
    } else if (this.saveCam) {
      app.cam.position.copy(this.saveCam.p); app.ctl.target.copy(this.saveCam.t); app.cam.fov = this.saveCam.fov; app.cam.updateProjectionMatrix();
      app.ctl.minDistance = 1.2; app.ctl.maxDistance = 14;
    }
    this.apply();
  }
  panel() {
    const S = this.S;
    const names = PIECE_ORDER.filter((n) => this.pieces[n]);
    $('#pieces').innerHTML = names.map((n) => {
      const p = this.pieces[n], lab = pieceLabel(n);
      return `<div class="row"><button class="eye" data-eye="${n}" aria-label="Show ${lab}" aria-pressed="${!S.hidden.includes(n)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button><button class="pick" data-pick="${n}" aria-current="${S.sel === n}"><span>${lab}</span><span>${p.ex.tris.toLocaleString()} tris · ${p.ex.physics.mass_kg.toFixed(2)} kg</span></button></div>`;
    }).join('');
    const tris = names.reduce((a, n) => a + this.pieces[n].ex.tris, 0), kg = names.reduce((a, n) => a + this.pieces[n].ex.physics.mass_kg, 0);
    $('#tot').textContent = `${names.length} pieces · ${tris.toLocaleString()} triangles · ${kg.toFixed(1)} kg of armor, plus a 1.3 kg sword`;
    const clips = [['rest', 'Rest pose']].concat(this.clips.map((c) => [c.name, CLIP_LABEL[c.name] || c.name]));
    $('#clips').innerHTML = clips.map(([n, l]) => `<button data-clip="${n}" aria-pressed="${S.clip === n}">${l}</button>`).join('');
    this.detail();
  }
  detail() {
    const S = this.S, p = this.pieces[S.sel];
    document.querySelectorAll('[data-pick]').forEach((b) => b.setAttribute('aria-current', String(b.dataset.pick === S.sel)));
    document.querySelectorAll('[data-eye]').forEach((b) => b.setAttribute('aria-pressed', String(!S.hidden.includes(b.dataset.eye))));
    for (const q of Object.values(this.pieces)) q.meshes.forEach((m) => { const k = m.userData.matName; m.material = q.name === S.sel && this.HL[k] ? this.HL[k] : this.M[k] || this.M.glaze; });
    if (!p) { $('#detail').hidden = true; return; }
    const e = p.ex, ph = e.physics, f = (v) => v.map((x) => x.toFixed(3)).join(', ');
    const solid = ph.components.length === 1 ? 'Closed solid' : `${ph.components.length} closed solids (plates, lames, straps, rivets)`;
    const rows = [
      ['Geometry', `${e.tris.toLocaleString()} triangles · ${solid}`],
      ['Bone', `<code>${e.armor_bone}</code> under <code>${e.parent_bone}</code>`],
      ['Follows', e.constraint ? `${Math.round(e.constraint.factor * 100)}% of <code>${e.constraint.source}</code>'s rotation` : 'Its parent bone, rigidly'],
      ['Armor points', `${ARMOR_PTS[pieceBase(p.name)]} of 300`],
      ['Mass', `${ph.mass_kg.toFixed(2)} kg, ${ph.material}`],
      ['Centre of mass', `${f(ph.center_of_mass)} m from the pivot`],
      ['Colliders', `${ph.collider_count} convex hulls · friction ${ph.friction}, bounce ${ph.restitution}`],
      ['Sockets', Object.keys(e.sockets).length ? Object.keys(e.sockets).map((s) => `<code>${s}</code>`).join(', ') : 'None'],
    ];
    $('#detail').hidden = false;
    $('#detail').innerHTML = `<h3>${pieceLabel(p.name)}</h3><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  }
  apply() {
    if (!this.built) return;
    const S = this.S, M = this.M, sec = S.section;
    document.querySelectorAll('[data-a]').forEach((b) => b.setAttribute('aria-pressed', String(!!S[b.dataset.a])));
    $('#cutrow').hidden = !sec;
    this.plane.constant = S.cut; $('#cutv').textContent = (+S.cut).toFixed(2) + ' m'; $('#cut').value = S.cut;
    const clipMats = [...Object.values(M), ...Object.values(this.HL)].filter((m) => m !== M.collider);
    for (const m of clipMats) m.clippingPlanes = sec ? [this.plane] : null;
    for (const k of [...this.ARM, 'gambeson', 'blade', 'edge', 'rune']) for (const m of [M[k], this.HL[k]]) { if (!m) continue; const side = sec ? T.DoubleSide : T.FrontSide; if (m.side !== side) { m.side = side; m.needsUpdate = true; } m.wireframe = S.wire; }
    const on = this.root.visible;
    this.under.forEach((m) => (m.visible = S.under && (!m.userData.without || S.hidden.includes(m.userData.without))));
    this.colliders.forEach((m) => (m.visible = on && S.colliders));
    this.skel.visible = on && S.skeleton; this.axes.forEach((a) => (a.visible = S.skeleton));
    for (const p of Object.values(this.pieces)) p.meshes.forEach((m) => (m.visible = !S.hidden.includes(p.name)));
    if (this.crest) this.crest.visible = !S.hidden.includes('helmet');
  }
  play(name) {
    this.S.clip = name;
    this.mixer.stopAllAction();
    document.querySelectorAll('[data-clip]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.clip === name)));
    if (name === 'rest') { for (const n in this.bones) { this.bones[n].quaternion.copy(this.rest[n].q); this.bones[n].position.copy(this.rest[n].p); } return; }
    const c = this.clips.find((x) => x.name === name);
    this.hold = 0; this.act = null;
    if (!c) return;
    const loop = /^idle/.test(name), a = this.mixer.clipAction(c).reset();
    a.setLoop(loop ? T.LoopRepeat : T.LoopOnce, Infinity); a.clampWhenFinished = !loop; a.play();
    this.act = a;
  }
  wire() {
    const S = this.S, app = this.app;
    $('#armorPanel').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.a) { S[b.dataset.a] = !S[b.dataset.a]; if (b.dataset.a === 'section' && S.section) { app.cam.position.set(1.3, 1.22, 0.4); app.ctl.target.set(0, 1.1, 0); } }
      else if (b.dataset.pick) { S.sel = S.sel === b.dataset.pick ? null : b.dataset.pick; this.detail(); }
      else if (b.dataset.eye) { const n = b.dataset.eye; S.hidden = S.hidden.includes(n) ? S.hidden.filter((x) => x !== n) : S.hidden.concat(n); this.detail(); }
      else if (b.dataset.clip) this.play(b.dataset.clip);
      this.apply();
    });
    $('#cut').addEventListener('input', (e) => { S.cut = +e.target.value; this.apply(); });
    const ray = new T.Raycaster(), ndc = new T.Vector2(); let down = null;
    app.R.domElement.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
    app.R.domElement.addEventListener('pointerup', (e) => {
      if (app.S.mode !== 'armor' || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
      const r = app.R.domElement.getBoundingClientRect();
      ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
      ray.setFromCamera(ndc, app.cam);
      this.root.updateMatrixWorld(true);
      const picks = Object.values(this.pieces).filter((p) => !S.hidden.includes(p.name)).flatMap((p) => p.picks);
      picks.forEach((pm) => (pm.visible = true));
      let hits = ray.intersectObjects(picks, false);
      picks.forEach((pm) => (pm.visible = false));
      if (S.section) hits = hits.filter((h) => this.plane.distanceToPoint(h.point) >= 0);
      S.sel = hits.length ? hits[0].object.userData.piece : null; this.detail();
    });
  }
  frame(dt) {
    if (!this.built) return;
    const app = this.app;
    this.ex = damp(this.ex, this.S.explode ? 1 : 0, 6, dt);
    const fov = fitFov(30, app.cam.aspect); if (Math.abs(app.cam.fov - fov) > 0.01) { app.cam.fov = fov; app.cam.updateProjectionMatrix(); }
    if (this.S.clip !== 'rest') this.mixer.update(dt);
    if (this.hold > 0 && (this.hold -= dt) <= 0 && this.act) this.act.reset().play();
    // frame the exploded knight: ease the view out and up a little so the helmet stays in shot
    const fr = this.ex - (this.frEx || 0);
    if (Math.abs(fr) > 1e-4 && !this.S.section) {
      const t = app.ctl.target, off = app.cam.position.clone().sub(t);
      off.multiplyScalar((1 + 0.22 * this.ex) / (1 + 0.22 * (this.frEx || 0)));
      t.y += 0.1 * fr; app.cam.position.copy(t).add(off);
    }
    this.frEx = this.ex;
    // clips carry the armour bones' own transforms; the exploded offset rides on top
    for (const p of Object.values(this.pieces)) if (p.bone) { if (this.S.clip === 'rest' || !this.clipMovesArmor) p.bone.position.copy(this.rest[p.bone.name].p); p.bone.position.addScaledVector(p.explodeLocal, this.ex); }
    // a clip may carry root motion: keep the knight on its stand
    const rb = this.bones.root; if (rb && this.S.clip !== 'rest') { rb.position.x = 0; rb.position.z = 0; }
    app.ctl.update();
  }
}
