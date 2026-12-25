// PROTOTYPE - NOT FOR PRODUCTION
// Packed art. Files in assets/ call SB.pack(name, item) with base64 data, so the game opens from a
// double-clicked index.html with no server. SB.assets turns items into geometry and textures.
'use strict';
window.SB = window.SB || {};
(() => {
  const items = {}, geos = {}, texs = {}, jobs = [];
  let done = 0;
  // Stepped by a checker (?manual=1), the page must be complete when its load event fires, so images
  // are decoded through <img>, which holds that event back. Otherwise they decode off the main thread.
  const eager = /[?&]manual=1/.test(location.search);
  let loading = 0, waiting = [];
  const flush = () => { if (!loading) { const w = waiting; waiting = []; w.forEach(f => f()); } };
  SB.pack = (name, item) => {
    items[name] = item;
    if (!eager || !item.mime) return;
    loading++; const im = new Image();
    im.onload = im.onerror = () => { item.image = im; loading--; flush(); };
    im.src = `data:${item.mime};base64,${item.b64}`;
  };
  const bytes = b64 => {
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(b64);
    const s = atob(b64), a = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return a;
  };
  const VIEW = { f32: Float32Array, u32: Uint32Array, u16: Uint16Array, i16: Int16Array, u8: Uint8Array, i8: Int8Array };
  // A block inside an item: { t: type, n: numbers per element, o: byte offset, c: element count, lo, hi (positions packed as u16) }
  function block(buf, b) {
    const A = VIEW[b.t], raw = new A(buf.buffer, buf.byteOffset + b.o, b.c * b.n);
    if (!b.lo) return raw;
    const out = new Float32Array(raw.length), n = b.n;
    for (let i = 0; i < raw.length; i++) { const k = i % n; out[i] = b.lo[k] + (b.hi[k] - b.lo[k]) * raw[i] / 65535; }
    return out;
  }
  const need = name => { const it = items[name]; if (!it) throw new Error('No packed asset called ' + name); return it; };
  SB.assets = {
    has: name => !!items[name], names: () => Object.keys(items), meta: name => need(name).meta || {},
    /** Raw typed arrays of an item, by block name. */
    data(name) {
      const it = need(name), buf = bytes(it.b64), out = {};
      for (const k in it.blocks) out[k] = block(buf, it.blocks[k]);
      return out;
    },
    /** BufferGeometry: position, normal, uv, tangent, color, uv1, skinIndex, skinWeight, index, groups, morphs. Cached. */
    mesh(name) {
      if (geos[name]) return geos[name];
      const it = need(name), buf = bytes(it.b64), g = new THREE.BufferGeometry(), B = it.blocks;
      const put = (key, attr, norm) => { if (B[key]) g.setAttribute(attr, new THREE.BufferAttribute(block(buf, B[key]), B[key].n, norm && !B[key].lo && B[key].t !== 'f32')); };
      put('position', 'position'); put('normal', 'normal', true); put('tangent', 'tangent', true); put('uv', 'uv', true); put('uv1', 'uv1', true); put('color', 'color', true);
      if (B.skinIndex) g.setAttribute('skinIndex', new THREE.BufferAttribute(block(buf, B.skinIndex), 4));
      if (B.skinWeight) g.setAttribute('skinWeight', new THREE.BufferAttribute(block(buf, B.skinWeight), 4, true));
      if (B.index) g.setIndex(new THREE.BufferAttribute(block(buf, B.index), 1));
      for (const m of it.groups || []) g.addGroup(m[0], m[1], m[2]);
      const morphs = Object.keys(B).filter(k => k.startsWith('morph:'));
      if (morphs.length) { g.morphTargetsRelative = true; g.morphAttributes.position = morphs.map(k => { const a = new THREE.BufferAttribute(block(buf, B[k]), 3); a.name = k.slice(6); return a; }); }
      g.computeBoundingSphere(); g.name = name;
      return geos[name] = g;
    },
    /** Texture. Images are stored top row first (flipY off), so packed UVs have v pointing down, as in glTF. */
    texture(name, { srgb = false, repeat = false, aniso = 8 } = {}) {
      const key = name + (srgb ? '|s' : '') + (repeat ? '|r' : '');
      if (texs[key]) return texs[key];
      const it = need(name), t = new THREE.Texture(); texs[key] = t;
      t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; t.name = name;
      t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      if (it.image) { t.image = it.image; t.needsUpdate = true; return t; }
      const blob = new Blob([bytes(it.b64)], { type: it.mime });
      const opt = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, w = it.meta && it.meta.w, h = it.meta && it.meta.h, big = Math.max(w || 0, h || 0), k = SB.assets.maxSize / big;
      if (k < 1) Object.assign(opt, { resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k), resizeQuality: 'high' });
      jobs.push(createImageBitmap(blob, opt).then(im => { t.image = im; t.needsUpdate = true; done++; }));
      return t;
    },
    eager,
    /** Larger images are scaled down to this many pixels a side while decoding (phones have little memory). */
    maxSize: Infinity,
    /** Calls f once no packed image is still decoding; at once, and in the same task, when there is none. */
    whenLoaded(f) { waiting.push(f); flush(); },
    /** Resolves when every texture asked for so far is decoded. */
    ready: async () => { let n; do { n = jobs.length; await Promise.all(jobs); } while (jobs.length !== n); },
    progress: () => jobs.length ? done / jobs.length : 1,
    /** Frees the base64 text once everything is built. */
    drop() { for (const k in items) delete items[k]; },
  };
})();
