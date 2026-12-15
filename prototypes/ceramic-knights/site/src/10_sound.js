// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 10 sound: every sound is synthesized with WebAudio, nothing is loaded
// ============================================================================
// Ceramic rings in inharmonic partials; armour hits are a clack with a short
// ring and a body thump; shattering is a spray of high pings; padding is a
// dull thud. Sound is off until the person turns it on (a click is needed to
// start audio in a browser anyway). Events are panned by their place on screen.
class Sound {
  constructor(app) { this.app = app; this.ctx = null; this.on = false; this.lastTink = 0; this.slow = 1; }
  enable(on) {
    this.on = on;
    if (on && !this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { this.on = false; return false; }
      const c = this.ctx = new AC();
      this.out = c.createGain(); this.out.gain.value = 0.8;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
      this.out.connect(comp); comp.connect(c.destination);
      // open-air lists: a short, low reverb
      this.verb = c.createConvolver(); this.verb.buffer = this.impulse(1.5, 2.8);
      this.wet = c.createGain(); this.wet.gain.value = 0.22; this.verb.connect(this.wet); this.wet.connect(this.out);
      const n = c.sampleRate; this.noiseBuf = c.createBuffer(1, n, n);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx) (on ? this.ctx.resume() : this.ctx.suspend()).catch(() => {});
    return true;
  }
  impulse(sec, decay) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) * (i < 300 ? i / 300 : 1); }
    return b;
  }
  get ok() { return this.on && this.ctx && this.ctx.state === 'running'; }
  // pan and level from where the sound happens on screen
  place(p) {
    if (!p) return { pan: 0, gain: 1 };
    const cam = this.app.cam, v = p.clone().project(cam);
    const dist = cam.position.distanceTo(p);
    return { pan: clamp(v.x * 0.8, -0.9, 0.9), gain: clamp(4 / Math.max(2, dist), 0.35, 1.3) };
  }
  bus(at) {
    const c = this.ctx, g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null;
    g.gain.value = at.gain;
    if (p) { p.pan.value = at.pan; g.connect(p); p.connect(this.out); p.connect(this.verb); } else { g.connect(this.out); g.connect(this.verb); }
    return g;
  }
  ping(dst, t, f, a, d) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.value = f * this.slow; o.type = 'sine';
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + d / this.slow);
    o.connect(g); g.connect(dst); o.start(t); o.stop(t + d / this.slow + 0.05);
  }
  burst(dst, t, dur, type, f, Q, a, f1 = null) {
    const c = this.ctx, s = c.createBufferSource(), flt = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.playbackRate.value = this.slow;
    flt.type = type; flt.frequency.setValueAtTime(f * this.slow, t); flt.Q.value = Q;
    if (f1) flt.frequency.exponentialRampToValueAtTime(f1 * this.slow, t + dur / this.slow);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur / this.slow);
    s.connect(flt); flt.connect(g); g.connect(dst); s.start(t, Math.random() * 0.5); s.stop(t + dur / this.slow + 0.05);
  }
  thump(dst, t, f, a, d) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(f * 1.6 * this.slow, t); o.frequency.exponentialRampToValueAtTime(f * this.slow, t + 0.04);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + d / this.slow);
    o.connect(g); g.connect(dst); o.start(t); o.stop(t + d / this.slow + 0.05);
  }
  // fired clay ringing: inharmonic partials
  ring(dst, t, f0, a, d) {
    const R = [1, 1.47, 2.31, 3.52, 4.86, 6.4], A = [1, 0.7, 0.5, 0.32, 0.2, 0.12];
    R.forEach((r, i) => this.ping(dst, t + i * 0.0007, f0 * r * (1 + rr(-0.01, 0.01)), a * A[i], d * (1 - i * 0.12)));
  }
  // --- events ---------------------------------------------------------------------
  clash(power, outcome, p) {
    if (!this.ok) return; const t = this.ctx.currentTime, b = this.bus(this.place(p));
    const f0 = rr(1500, 2100);
    this.burst(b, t, 0.035, 'bandpass', 4200, 0.9, 0.5 * power);
    this.ring(b, t, f0, 0.16 + 0.1 * power, 0.5 + 0.45 * power);
    this.ring(b, t + 0.002, f0 * rr(1.06, 1.12), 0.08, 0.35);
    if (outcome === 'bind') this.burst(b, t + 0.03, 0.45, 'bandpass', 2600, 3, 0.08, 1400);   // blades grinding
  }
  hit(info, p) {
    if (!this.ok) return; const t = this.ctx.currentTime, b = this.bus(this.place(p));
    const pw = clamp(info.power, 0.4, 1.6);
    if (info.kind === 'foot') { this.thump(b, t, 80, 0.7, 0.2); this.burst(b, t, 0.08, 'lowpass', 900, 0.7, 0.4); return; }
    if (info.armored && !(info.piece && pieceBase(info.piece) === 'cuisse')) {
      this.burst(b, t, 0.06, 'bandpass', rr(1800, 2600), 1.2, 0.7 * pw);
      this.thump(b, t, 110, 0.5 * pw, 0.16);
      this.ring(b, t, rr(800, 1150), 0.09 * pw, 0.22);
    } else {
      this.burst(b, t, 0.12, 'lowpass', 700, 0.8, 0.6 * pw);
      this.thump(b, t, 72, 0.65 * pw, 0.2);
      if (info.gap) this.burst(b, t + 0.01, 0.2, 'bandpass', 900, 2, 0.2, 400);
      if (info.impale) { this.thump(b, t + 0.03, 55, 0.8 * pw, 0.3); this.burst(b, t + 0.02, 0.28, 'lowpass', 420, 1.2, 0.5 * pw); }
    }
  }
  shatter(pad, p) {
    if (!this.ok) return; const t = this.ctx.currentTime, b = this.bus(this.place(p));
    if (pad) { this.burst(b, t, 0.25, 'bandpass', 1200, 1.2, 0.5, 500); this.thump(b, t, 90, 0.5, 0.18); return; }
    this.burst(b, t, 0.14, 'bandpass', 1500, 0.7, 0.9);
    this.thump(b, t, 95, 0.6, 0.2);
    for (let i = 0; i < 16; i++) { const dt = Math.pow(rnd(), 1.8) * 0.4; this.ping(b, t + dt, rr(2400, 6500), 0.06 * (1 - dt * 1.6), rr(0.05, 0.16)); }
  }
  tink(imp) {
    if (!this.ok) return; const now = this.ctx.currentTime; if (now - this.lastTink < 0.04) return; this.lastTink = now;
    const b = this.bus({ pan: rr(-0.5, 0.5), gain: 0.5 });
    this.ping(b, now, rr(3000, 6000), clamp(0.02 * imp, 0.01, 0.06), rr(0.04, 0.1));
  }
  swoosh(act, f) {
    if (!this.ok) return; const t = this.ctx.currentTime, b = this.bus(this.place(f.swordW.tip));
    const thrust = act.name === 'thrust';
    const dur = thrust ? 0.18 : clamp((act.ts || 0.35) / Math.max(0.6, f.ts), 0.2, 0.5);
    const c = this.ctx, s = c.createBufferSource(), flt = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.playbackRate.value = this.slow; flt.type = 'bandpass'; flt.Q.value = 1.6;
    flt.frequency.setValueAtTime(350 * this.slow, t); flt.frequency.exponentialRampToValueAtTime((thrust ? 900 : 1500) * this.slow, t + dur * 0.6 / this.slow); flt.frequency.exponentialRampToValueAtTime(500 * this.slow, t + dur / this.slow);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(thrust ? 0.12 : 0.22, t + dur * 0.6 / this.slow); g.gain.exponentialRampToValueAtTime(0.0001, t + dur / this.slow);
    s.connect(flt); flt.connect(g); g.connect(b); s.start(t, Math.random() * 0.5); s.stop(t + dur / this.slow + 0.05);
  }
  step(dist, f) {
    if (!this.ok) return; const t = this.ctx.currentTime, b = this.bus(this.place(f.root));
    this.burst(b, t, 0.07, 'lowpass', 380, 0.7, 0.12 + 0.1 * Math.min(1, dist));
    this.burst(b, t + 0.01, 0.05, 'bandpass', 2400, 1, 0.025);
  }
  // a low horn opens the bout, a bell closes it
  horn() {
    if (!this.ok) return; const c = this.ctx, t = c.currentTime, b = this.bus({ pan: 0, gain: 0.5 });
    const flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 900; flt.connect(b);
    [146.8, 147.6, 220.0].forEach((fq, i) => {
      const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = fq;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(i === 2 ? 0.05 : 0.08, t + 0.2); g.gain.setValueAtTime(i === 2 ? 0.05 : 0.08, t + 1.0); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
      o.connect(g); g.connect(flt); o.start(t); o.stop(t + 1.9);
    });
  }
  bell() {
    if (!this.ok) return; const t = this.ctx.currentTime, b = this.bus({ pan: 0, gain: 0.6 });
    [[0.5, 0.5, 4], [1, 0.35, 3], [1.19, 0.25, 2.4], [1.5, 0.18, 2], [2.0, 0.14, 1.6], [2.74, 0.08, 1.1]].forEach(([r, a, d]) => this.ping(b, t, 196 * r, a * 0.4, d));
  }
}
