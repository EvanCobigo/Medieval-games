// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is commanding a thousand soldiers by regiment clear and exciting for a whole match?
// Date: 2026-12-27
// Every sound, made with Web Audio: horns, drums, volleys, steel, fire, wind.
'use strict';
const Sound = (() => {
  let ac = null, out = null, noiseBuf = null, clashT = 0, wind = null; const R = Math.random.bind(Math);
  function begin(a) {
    ac = a.ac; out = ac.createGain(); out.gain.value = 0.9; try { const comp = ac.createDynamicsCompressor(); out.connect(comp); comp.connect(a.out); } catch (e) { out.connect(a.out); }
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
    wind = noise(0, 0, 260, 0.6, 'lowpass', true); if (wind) wind.gain.value = 0.05;
  }
  function env(g, t, a, v, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function noise(when, dur, freq, q, type, loop, vol = 0.2, att = 0.005, sweep = 0) { if (!ac) return null; const t = ac.currentTime + when, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(30, freq * sweep), t + dur); f.Q.value = q; s.connect(f); f.connect(g); g.connect(out); if (loop) { s.start(t); return g; } env(g, t, att, vol, dur); s.start(t, R() * 0.8); s.stop(t + att + dur + 0.05); return g; }
  function osc(when, freq, dur, type, vol, att = 0.01, to = 0) { if (!ac) return; const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur); o.connect(g); g.connect(out); env(g, t, att, vol, dur); o.start(t); o.stop(t + att + dur + 0.05); }
  function horn(low, when = 0) { for (const [dt, f, d] of low ? [[0, 98, 1.1], [1.2, 98, 0.35], [1.6, 147, 1.9]] : [[0, 196, 0.3], [0.34, 294, 0.9]]) { if (!ac) return; const t = ac.currentTime + when + dt, o = ac.createOscillator(), p = ac.createOscillator(), fl = ac.createBiquadFilter(), g = ac.createGain(); o.type = p.type = 'sawtooth'; o.frequency.value = f; p.frequency.value = f * 1.006; fl.type = 'lowpass'; fl.frequency.setValueAtTime(f * 2, t); fl.frequency.linearRampToValueAtTime(f * 6, t + 0.18); fl.frequency.linearRampToValueAtTime(f * 3, t + d); o.connect(fl); p.connect(fl); fl.connect(g); g.connect(out); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(low ? 0.24 : 0.13, t + 0.09); g.gain.setValueAtTime(low ? 0.24 : 0.13, t + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.start(t); p.start(t); o.stop(t + d + 0.05); p.stop(t + d + 0.05); } }
  const drum = (when, v) => { osc(when, 120, 0.22, 'sine', v, 0.004, 48); noise(when, 0.06, 900, 0.7, 'lowpass', false, v * 0.5); };
  const steel = v => { const f = 1700 + R() * 2600; osc(0, f, 0.1 + R() * 0.14, 'triangle', v * 0.35, 0.002, f * 0.97); osc(0, f * 1.51, 0.08, 'square', v * 0.08, 0.002); noise(0, 0.05, 3600, 1.2, 'bandpass', false, v * 0.7, 0.002); };
  // loud: 0 to 1, from how near the camera is
  function event(e, loud) {
    if (!ac) return; if (e.t === 'horn') horn(true); else if (e.t === 'march') { for (let i = 0; i < 8; i++) drum(i * 0.42, i % 4 ? 0.12 : 0.24); } else if (e.t === 'raised') horn(false); else if (e.t === 'village') { if (e.side === 0) horn(false); else drum(0, 0.3); }
    if (loud < 0.03) return;
    if (e.t === 'volley') { for (let i = 0; i < 5; i++) noise(0.35 + R() * 0.4, 0.18, 1500 + R() * 900, 1.4, 'bandpass', false, 0.10 * loud, 0.01, 0.6); noise(0.5, 0.9, 2600, 0.8, 'bandpass', false, 0.07 * loud, 0.2, 0.4); }
    else if (e.t === 'burst') { if (R() < 0.6) { noise(0, 0.9, 900, 0.4, 'lowpass', false, 0.5 * loud, 0.006, 0.12); osc(0, 92, 0.6, 'sine', 0.5 * loud, 0.006, 32); } }
    else if (e.t === 'cast') { noise(0, 1.1, 500, 2, 'bandpass', false, 0.14 * loud, 0.4, 3); }
    else if (e.t === 'charge') { for (let i = 0; i < 16; i++) drum(i * 0.11 + R() * 0.05, 0.13 * loud); }
    else if (e.t === 'brace') { if (R() < 0.3) steel(0.24 * loud); } else if (e.t === 'castlefall') { noise(0, 3.4, 420, 0.3, 'lowpass', false, 0.9, 0.05, 0.15); }
    else if (e.t === 'rout') noise(0, 0.8, 760, 3, 'bandpass', false, 0.1 * loud, 0.12, 0.7);
  }
  function battle(fighting, loud, dt) { clashT -= dt; if (!ac || fighting < 1 || clashT > 0) return; clashT = Math.max(0.045, 0.5 / Math.sqrt(fighting)) * (0.6 + R()); steel(0.2 * loud * (0.5 + R() * 0.5)); if (R() < 0.1) noise(0, 0.3, 480 + R() * 320, 4, 'bandpass', false, 0.12 * loud, 0.04, 0.8); }
  const reply = kind => { drum(0, 0.2); osc(0.02, [220, 262, 175, 330][kind] || 220, 0.13, 'triangle', 0.1, 0.01); };
  const click = () => osc(0, 520, 0.05, 'triangle', 0.09, 0.002, 380), no = () => osc(0, 150, 0.16, 'square', 0.05, 0.005, 110), bell = () => { osc(0, 660, 1.1, 'sine', 0.14, 0.004); osc(0, 1410, 0.7, 'sine', 0.06, 0.004); osc(0.28, 660, 1.1, 'sine', 0.12, 0.004); };
  return { begin, event, battle, reply, click, no, bell, horn };
})();
