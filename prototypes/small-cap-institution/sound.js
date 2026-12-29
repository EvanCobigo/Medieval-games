// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does running a professional firm that grows from a storefront into an institution make practicing more engaging?
// Date: 2026-12-29
// Plays the sounds in assets/sounds.js: a different take, speed and loudness each time, one big sound at a time, all of them soft.
// It starts on the first touch, and knows nothing about the market beyond "the player has read about a crash".
'use strict';
window.Sound = (() => {
  const v = k => CONFIG[k].value, db = d => 10 ** (d / 20), any = Math.random; // only colours sound, never the game
  // name: [loudness in dB, how much the speed may differ, how much the loudness may differ in dB, least seconds between two]
  // The loudness of each take, in dB at the starting volume, is set by make_sounds.py. Here: how much the speed may differ, how much softer in dB a play may be, least seconds between two
  const KIND = {
    tap: [.05, 1.5, .12], no: [.03, 1, .5], enter: [.04, 1, 2], buy: [.04, 1, .4], sell: [.04, 1, .4], undo: [.04, 1, .4], month: [.06, 2, 2.5], hire: [.03, .5, 3], place: [.04, 1, 1],
    warn: [.02, .5, 10], year: [.03, .5, 10], goal: [0, 0, 10], end: [0, 0, 10], type: [.08, 3, .08], step: [.07, 2.5, .45],
  };
  const BED = ['bed_room', 'bed_rain'], BIG = ['end', 'goal', 'warn', 'year', 'month'], MODES = ['on', 'quiet', 'off'], AT = 0.5; // the volume the levels were made for
  let ac = null, out = null, beds = null, mode = 'on', rain = false, ready = false; const takes = {}, bag = {}, last = {}, loops = {}, people = {}, log = [];

  const level = () => mode === 'off' ? 0 : v('volume') * (mode === 'quiet' ? db(-(CONFIG.quiet_drop ? v('quiet_drop') : 8)) : 1);
  function start() {
    try {
      if (!ac) {
        ac = window.GAME_AUDIO || new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = level(); const lid = ac.createDynamicsCompressor(); lid.threshold.value = -4; lid.ratio.value = 12; lid.attack.value = 0.002; lid.release.value = 0.15; lid.knee.value = 2;
        out.connect(lid); lid.connect(ac.destination); beds = ac.createGain(); beds.connect(out); load();
      }
      if (ac.state !== 'running') ac.resume(); // iOS also says 'interrupted', after a call
    } catch (e) { ac = null; }
  }
  const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; }, decode = b => new Promise((ok, no) => { const p = ac.decodeAudioData(b, ok, no); if (p && p.then) p.then(ok, no); });
  /** Small sounds first, so the first tap is not the last to be heard. */
  async function load() {
    while (!window.SOUNDS) await new Promise(r => setTimeout(r, 100)); const names = Object.keys(SOUNDS).sort((a, b) => BED.includes(a) - BED.includes(b));
    for (const n of names) { const got = []; await Promise.all(SOUNDS[n].map(async ([gain, code], k) => { try { const b = await decode(bytes(code)), d = b.getChannelData(0); let i = 0; if (!BED.includes(n)) while (i < d.length && Math.abs(d[i]) < 0.002) i++; got[k] = { b, gain, from: i / b.sampleRate }; } catch (e) { /* one lost take is not worth a silent game */ } })); takes[n] = got.filter(Boolean); } // a sound can be asked for only once all its takes are in
    window.SOUNDS = null; ready = true; // the text is no longer needed
  }
  /** Plays one take of a sound, never the same one twice running. more: { after, soft (0..1), side (-1..1) } */
  function play(name, more = {}) {
    const l = takes[name], k = KIND[name]; if (!ac || mode === 'off' || !k || !l || !l.length || ac.state !== 'running') return false; const now = ac.currentTime + (more.after || 0); if (now - (last[name] ?? -99) < (more.gap ?? k[2])) return false; const again = name === 'tap' && now - (last.tap ?? -99) < 0.4; last[name] = now;
    if (!bag[name] || !bag[name].length) { const was = bag[name] ? bag[name].was : -1; bag[name] = l.map((_, i) => i).sort(() => any() - 0.5); if (l.length > 1 && bag[name][0] === was) bag[name].push(bag[name].shift()); } const i = bag[name].shift(); bag[name].was = i;
    const t = l[i], s = ac.createBufferSource(), g = ac.createGain(); s.buffer = t.b; s.playbackRate.value = 1 + (any() * 2 - 1) * k[0]; g.gain.value = t.gain / AT * db(-any() * k[1] - (again ? 4 : 0)) * (more.soft ?? 1); s.connect(g);
    if (more.side && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = more.side; g.connect(p); p.connect(out); } else g.connect(out);
    s.start(now, t.from); if (BIG.includes(name) && name !== 'month') duck(4, now, 1.2); log.push({ name, take: i + 1, at: now }); if (log.length > 500) log.shift(); return true;
  }
  function duck(d, at, len) { const g = beds.gain; g.cancelScheduledValues(at); g.setTargetAtTime(db(-d), at, 0.08); g.setTargetAtTime(1, at + len, 0.8); }
  /** The one big sound of a month, out of everything that happened. */
  function big(list) { const n = BIG.find(q => list.includes(q)); if (n) play(n); }
  /** Keeps a loop going by fading one play of it into the next, so there is no seam to hear. */
  function loop(name) {
    const t = takes[name] && takes[name][0]; if (!t) return; const L = loops[name] = loops[name] || { next: 0, g: null }, now = ac.currentTime, X = 2, want = mode === 'on' && rain === (name === 'bed_rain'), d = 0;
    if (!L.g) { L.g = ac.createGain(); L.g.gain.value = 0; L.g.connect(beds); } if (L.want !== want + ':' + d) { L.want = want + ':' + d; L.g.gain.cancelScheduledValues(now); L.g.gain.setTargetAtTime(want ? 1 / AT : 0, now, (name === 'bed_rain' || rain ? 6 : 2) / 3); L.off = want ? Infinity : now + 24; }
    if (now > L.off || now < L.next - 1) return; const at = Math.max(now + 0.05, L.next), s = ac.createBufferSource(), g = ac.createGain(), n = t.b.duration; s.buffer = t.b; g.gain.setValueAtTime(0, at);
    for (let q = 1; q <= 8; q++) { g.gain.linearRampToValueAtTime(t.gain * Math.sin(q / 8 * Math.PI / 2), at + X * q / 8); } g.gain.setValueAtTime(t.gain, at + n - X); for (let q = 1; q <= 8; q++) g.gain.linearRampToValueAtTime(t.gain * Math.cos(q / 8 * Math.PI / 2), at + n - X + X * q / 8);
    s.connect(g); g.connect(L.g); s.start(at); L.next = at + n - X;
  }
  /** Every frame. o: { rain: the crash has been read about, office: the office is on screen and moving with no panel over it, people, eye: { x, z, across, yaw } } */
  function update(dt, o) {
    if (!ac || ac.state !== 'running') return; rain = !!o.rain; for (const n of BED) loop(n); if (!o.office || mode !== 'on') return; let typing = 0;
    for (const a of o.people) {
      if (!a.on || a.outside || a.delay > 0) continue; const q = people[a.id] = people[a.id] || { foot: 0, keys: 0, next: 2 }, dx = a.x - o.eye.x, dz = a.z - o.eye.z, far = Math.hypot(dx, dz), soft = Math.min(1, 9 / o.eye.across) * Math.min(1, 3.5 / Math.max(1, far)); // closer to the camera is louder
      const more = { soft, side: Math.max(-0.7, Math.min(0.7, (dx * Math.cos(o.eye.yaw) - dz * Math.sin(o.eye.yaw)) / Math.max(4, o.eye.across) * 1.4)) }, foot = Math.floor(a.stride / Math.PI), pose = a.arrived && a.act ? a.act.pose : '';
      if (foot !== q.foot) { q.foot = foot; play('step', more); } // the gap lets one walker be heard at a time
      if (pose === 'type' && a.spot && a.spot.sit && ++typing <= 1 && (q.next -= dt) <= 0) { if (q.keys > 0) { q.keys--; q.next = 0.12 + any() * 0.12; play('type', more); } else { q.keys = 3 + Math.floor(any() * 3); q.next = 5 + any() * 5; } }
    }
  }
  /** 'on', 'quiet' or 'off'. next() steps through them. */
  function set(m) { mode = MODES.includes(m) ? m : 'on'; if (out) out.gain.setTargetAtTime(level(), ac.currentTime, 0.03); return mode; }
  const next = () => set(MODES[(MODES.indexOf(mode) + 1) % 3]);
  /** Silence while the page is hidden. */
  const rest = () => { if (ac && ac.state === 'running') ac.suspend(); }, wake = () => { if (ac && ac.state !== 'running') ac.resume(); };
  /** A sound that fails must never stop a tap from doing its work. */
  const safe = f => (...a) => { try { return f(...a); } catch (e) { return false; } };
  return { start: safe(start), play: safe(play), big: safe(big), update: safe(update), set, next, rest, wake, get mode() { return mode; }, get muted() { return mode === 'off'; }, get ready() { return ready; }, get rain() { return rain; }, log, takes, context: () => ac };
})();
