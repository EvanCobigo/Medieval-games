// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 18 post: the picture after the scene. HDR render, bloom from the fires and
// molten gold, a dusk grade and vignette; steps its quality down when slow.
// ============================================================================
const FSQ_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
class Post {
  constructor(R) {
    this.R = R; this.on = !!R.capabilities.isWebGL2; this.bloom = 0.42; this.flash = 0; this.level = 0; this.slowT = 0; this.maxPR = Math.min(devicePixelRatio, 2);
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new T.Scene(); this.q = new T.Mesh(new T.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.scene.add(this.q);
    const M = (fs, u, o = {}) => new T.ShaderMaterial({ vertexShader: FSQ_VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, ...o });
    this.down = M(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first; void main(){
      vec3 c = texture2D(t, vUv).rgb * 4.0; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, mod(float(i), 2.0) * 2.0 - 1.0); c += texture2D(t, vUv + o * px).rgb; } c /= 8.0;
      if (first > 0.5) { c = min(c, vec3(8.0)); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.85, 1.9, l); } gl_FragColor = vec4(c, 1.0); }`, { t: { value: null }, px: { value: new T.Vector2() }, first: { value: 0 } });
    this.up = M(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3(0.0);
      c += texture2D(t, vUv + vec2(-2.0, 0.0) * px).rgb + texture2D(t, vUv + vec2(2.0, 0.0) * px).rgb + texture2D(t, vUv + vec2(0.0, 2.0) * px).rgb + texture2D(t, vUv + vec2(0.0, -2.0) * px).rgb;
      c += 2.0 * (texture2D(t, vUv + px).rgb + texture2D(t, vUv - px).rgb + texture2D(t, vUv + vec2(px.x, -px.y)).rgb + texture2D(t, vUv + vec2(-px.x, px.y)).rgb); gl_FragColor = vec4(c / 12.0, 1.0); }`,
      { t: { value: null }, px: { value: new T.Vector2() } }, { transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor });
    this.out = M(`varying vec2 vUv; uniform sampler2D t, b; uniform float k, vig, flash, sepia, asp;
      void main(){ vec3 c = texture2D(t, vUv).rgb + texture2D(b, vUv).rgb * k; vec2 d = (vUv - 0.5) * vec2(min(asp, 1.5), 1.0); float v = 1.0 - vig * smoothstep(0.25, 0.95, length(d)); c *= v;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 0.86); c *= mix(vec3(1.0), vec3(1.05, 0.99, 0.94), smoothstep(0.0, 0.8, l)); c = mix(c, vec3(l) * vec3(1.18, 0.98, 0.74), sepia); c += flash * vec3(1.0, 0.86, 0.6);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; }`,
      { t: { value: null }, b: { value: null }, k: { value: 0.4 }, vig: { value: 0.5 }, flash: { value: 0 }, sepia: { value: 0 }, asp: { value: 1.5 } });
  }
  size(w, h) {
    this.w = w; this.h = h; const R = this.R, pr = [1, 0.8, 0.62][this.level] * this.maxPR; R.setPixelRatio(pr); R.setSize(w, h, false);
    if (!this.on) return;
    for (const r of this.rts || []) r.dispose(); const W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr)), o = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
    this.main = new T.WebGLRenderTarget(W, H, { ...o, stencilBuffer: true, samples: this.level > 1 ? 0 : 4 }); this.mips = [];   // stencil: r147 gives a target 24-bit depth only with one
    for (let i = 1; i <= 5; i++) this.mips.push(new T.WebGLRenderTarget(Math.max(2, W >> i), Math.max(2, H >> i), { ...o, depthBuffer: false }));
    this.rts = [this.main, ...this.mips];
  }
  // a full-screen pass; the clear state is left as it was
  pass(mat, target) { const R = this.R, ac = R.autoClear; this.q.material = mat; R.setRenderTarget(target); R.autoClear = false; R.render(this.scene, this.cam); R.autoClear = ac; }
  render(scene, cam) {
    const R = this.R; if (!this.on || !this.main) { R.render(scene, cam); this.info = { calls: R.info.render.calls, triangles: R.info.render.triangles }; return; }
    R.setRenderTarget(this.main); R.render(scene, cam); this.info = { calls: R.info.render.calls, triangles: R.info.render.triangles };
    const sh = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; let src = this.main;
    this.mips.forEach((m, i) => { const u = this.down.uniforms; u.t.value = src.texture; u.px.value.set(0.5 / m.width, 0.5 / m.height); u.first.value = i ? 0 : 1; this.pass(this.down, m); src = m; });
    for (let i = this.mips.length - 1; i > 0; i--) { const u = this.up.uniforms; u.t.value = this.mips[i].texture; u.px.value.set(0.5 / this.mips[i].width, 0.5 / this.mips[i].height); this.pass(this.up, this.mips[i - 1]); }
    const u = this.out.uniforms; u.t.value = this.main.texture; u.b.value = this.mips[0].texture; u.k.value = this.bloom; u.flash.value = this.flash; u.asp.value = this.w / this.h; this.pass(this.out, null); R.shadowMap.autoUpdate = sh;
  }
  // over 24 ms a frame for two seconds: fewer pixels
  adapt(dt, auto) { this.flash *= Math.exp(-7 * dt); if (!auto || dt <= 0) return; this.slowT = dt > 0.024 ? this.slowT + dt : Math.max(0, this.slowT - dt * 2); if (this.slowT > 2 && this.level < 2) { this.level++; this.slowT = 0; this.size(this.w, this.h); } }
}
