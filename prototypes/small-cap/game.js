// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is reading the news, trading and growing a tiny office fun for ten days?
// Date: 2026-12-27
// The page: screen size, touch, screens and sheets, sound, saving, and the loop.
'use strict';
const params = new URLSearchParams(location.search);
const tune = new Proxy({}, { get: (_, k) => CONFIG[k].value });
const STEP = 1 / 60, clock = window.GAME_CLOCK || { now: () => performance.now() / 1000 };
const { C, ICON } = Art, { STOCKS, NEWS, ANALYST } = Sim, money = Office.money;
const events = [], $ = id => document.getElementById(id);
const signed = v => (v >= 0 ? '+' : '-') + '$' + Math.abs(Math.round(v)).toLocaleString('en-US');
const pct = v => (v >= 0 ? '+' : '-') + Math.abs(v * 100).toFixed(1) + '%';

// ---- State. S is the firm and is saved; A is only what is on screen now.
let S, scene = 'title', saved = null;
const A = { screen: 'office', sheet: null, sel: 2, speed: 0, last: 1, part: 1, range: 0, t: 0, acc: 0, flash: null, tip: null, ghost: null, since: 0, ask: false };

// ---- Screen: whole device pixels per game pixel, so nothing is ever blurred
const canvas = $('game'), ctx = canvas.getContext('2d', { alpha: false });
let img, out, N = 2, css = 2, HUD = 34, BAR = 34, CHIPS = 27;
function fit() {
  const r = window.devicePixelRatio || 1, vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
  const dw = Math.max(1, Math.floor(vw * r)), dh = Math.max(1, Math.floor(vh * r));
  N = Math.max(1, Math.min(Math.floor(dw / 192), Math.floor(dh / 328)));
  const w = Math.min(Math.floor(dw / N), 262), h = Math.min(Math.floor(dh / N), 480);
  css = N / r; canvas.width = w; canvas.height = h;
  canvas.style.width = w * css + 'px'; canvas.style.height = h * css + 'px';
  canvas.style.left = Math.floor((dw - w * N) / 2) / r + 'px'; canvas.style.top = Math.floor((dh - h * N) / 2) / r + 'px';
  Art.size(w, h); img = ctx.createImageData(w, h); out = new Uint32Array(img.data.buffer);
  place();
}
const place = () => scene === 'title' ? Office.layout(0, Art.H - BAR - CHIPS, 0.84) : Office.layout(HUD, Art.H - BAR - CHIPS);
function show() { const b = Art.buf, p = Art.PACK; for (let i = 0; i < b.length; i++) out[i] = p[b[i] & 127]; ctx.putImageData(img, 0, 0); }

// ---- Sound: a few chip blips, started by the first touch
let audio = null, muted = false;
function startAudio() {
  try {
    if (!audio) { const ac = window.GAME_AUDIO || new (window.AudioContext || window.webkitAudioContext)(), o = ac.createGain(); o.gain.value = muted ? 0 : tune.volume; o.connect(ac.destination); audio = { ac, out: o }; }
    if (audio.ac.state !== 'running') audio.ac.resume(); // iOS also says 'interrupted', after a call
  } catch (e) { audio = null; }
}
function setMuted(m) { muted = m; if (audio) audio.out.gain.value = m ? 0 : tune.volume; }
function notes(list, type = 'square', vol = 0.12) { // [frequency, start, length]
  if (!audio || muted) return;
  for (const [f, at, len] of list) {
    const t = audio.ac.currentTime + at, o = audio.ac.createOscillator(), g = audio.ac.createGain();
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(audio.out); o.start(t); o.stop(t + len);
  }
}
const sfx = {
  tap: () => notes([[520, 0, 0.04]], 'square', 0.05), buy: () => notes([[392, 0, 0.07], [523, 0.07, 0.1]]),
  win: () => notes([[523, 0, 0.08], [659, 0.08, 0.08], [784, 0.16, 0.08], [1047, 0.24, 0.2]]), lose: () => notes([[330, 0, 0.12], [262, 0.12, 0.12], [196, 0.24, 0.25]], 'triangle', 0.25),
  bell: () => notes([[1319, 0, 0.5], [1760, 0, 0.35], [1319, 0.28, 0.6]], 'sine', 0.16), ring: () => notes([0, 0.1, 0.2, 0.45, 0.55, 0.65].map((t, i) => [i % 2 ? 1100 : 900, t, 0.09])),
  crash: () => notes([0, 0.3, 0.6, 0.9].flatMap(t => [[440, t, 0.15], [311, t + 0.15, 0.15]]), 'sawtooth', 0.12), no: () => notes([[160, 0, 0.1]], 'square', 0.08),
  place: () => notes([[110, 0, 0.12], [660, 0.1, 0.08], [880, 0.18, 0.14]]),
};

// ---- Saving: this browser at once; and, when the page is opened from Claude, your private copy too
const KEY = 'small-cap-save-1';
let cloud = null, sending = false, again = false, lastSave = 0;
const good = s => s && s.S && s.S.v === 1 && Array.isArray(s.S.stocks) && s.S.stocks.length === STOCKS.length && Number.isFinite(s.S.cash);
function save(send) {
  if (scene !== 'play' || params.get('manual') === '1' && !params.get('save')) return;
  saved = { S, muted, at: Date.now() };
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* private mode: the run lasts as long as the page */ }
  lastSave = A.t; if (send) push();
}
async function push() {
  if (!cloud || !saved) return; if (sending) { again = true; return; }
  sending = true; try { await cloud.set({ json: JSON.stringify(saved), at: saved.at }); } catch (e) { /* the local save stands */ }
  sending = false; if (again) { again = false; push(); }
}
function loadLocal() { try { const s = JSON.parse(localStorage.getItem(KEY)); if (good(s)) { saved = s; setMuted(!!s.muted); } } catch (e) { saved = null; } }
async function loadCloud() {
  try {
    if (!window.claude || !window.claude.use) return;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); if (!db || !user) return;
    const id = await user.id(); if (!id) return;
    const doc = db.doc('data/users/' + id + '/small-cap'), snap = await doc.get();
    if (snap.exists) { const s = JSON.parse(snap.data().json); if (scene === 'title' && good(s) && (!saved || s.at > saved.at)) { saved = s; showSaved(); } }
    cloud = doc; if (saved) push();
  } catch (e) { /* no cloud copy here */ }
}

// ---- Moves the player can make
function showSaved() { S = saved ? JSON.parse(JSON.stringify(saved.S)) : Sim.newRun(1); Office.reset(S); }
function begin(fresh) {
  if (fresh || !saved) S = Sim.newRun(Number(params.get('seed')) || (Date.now() % 2147483647)); else S = JSON.parse(JSON.stringify(saved.S));
  scene = 'play'; place(); Office.reset(S); Object.assign(A, { screen: 'office', sheet: null, speed: 0, last: 1, acc: 0, flash: null, tip: null, ghost: null, ask: false, since: A.t });
  if (S.phase === 'morning') A.sheet = 'paper'; else if (S.phase === 'over') A.sheet = 'over'; else if (S.phase === 'closed') A.sheet = 'ledger';
  save(true);
}
function openMarket() { Sim.open(S); A.sheet = null; A.speed = 1; A.last = 1; A.acc = 0; sfx.bell(); const n = S.news.find(q => NEWS[q.id][0] >= 0); if (n) A.sel = NEWS[n.id][0]; save(true); }
function setSpeed(v) { if (S.phase !== 'open') return; A.speed = v; if (v) A.last = v; sfx.tap(); save(); }
function flash(a, b, kind, i = -1) { A.flash = { a, b, kind, i, until: A.t + 5.5 }; $('say').textContent = a + '. ' + b; }
function doBuy() {
  const r = Sim.buy(S, A.sel, Sim.lot(S, A.sel, A.part)); if (!r) return sfx.no();
  sfx.buy(); Office.react('boss', 'type', `Buying ${r.n} ${STOCKS[A.sel].id} for ${money(r.cost)}.`, 'coin', 1.6); events.push('buy'); save();
}
function doSell(part = 1) {
  const s = S.stocks[A.sel], r = Sim.sell(S, A.sel, Math.ceil(s.sh * part)); if (!r) return sfx.no();
  const id = STOCKS[A.sel].id;
  if (r.gain >= 0) { sfx.win(); Office.react('boss', 'up', `Sold ${id} for a profit of ${money(r.gain)}!`, 'coin', 2.8, true); }
  else { sfx.lose(); Office.react('boss', 'sad', `Sold ${id} at a loss of ${money(-r.gain)}.`, 'rain', 2.8); }
  Office.cheer(signed(r.gain), r.gain >= 0); A.sold = { text: `Sold ${r.n}: ${signed(r.gain)}`, good: r.gain >= 0, until: A.t + 3 }; events.push('sell'); save();
}
function nextDay() { Sim.startDay(S); A.sheet = 'paper'; A.screen = 'office'; A.speed = 0; A.since = A.t; sfx.tap(); save(true); }
function hear(ev) { // what the market did reaches the office
  for (const e of ev) {
    events.push(e.type);
    if (e.type === 'news') {
      const h = NEWS[e.n.id], id = h[0] < 0 ? 'Market' : STOCKS[h[0]].id, up = (h[1] > 0) === e.n.real;
      sfx.ring(); if (A.speed > 1) A.speed = A.last = 1;
      flash(`${id} is ${up ? 'climbing' : 'slipping'}`, (e.n.real ? 'True: ' : 'False: ') + h[5], up ? 1 : -1, h[0]);
      if (S.analyst && e.n.call !== null) { const ok = e.n.call === e.n.real; Office.react('analyst', ok ? 'up' : 'sad', ok ? `Called it: the ${h[5]} story.` : `Got the ${h[5]} story wrong.`, ok ? 'up' : 'rain', 3, ok); }
      const s = h[0] < 0 ? null : S.stocks[h[0]];
      Office.react('boss', 'phone', s && s.sh ? `On the phone about ${id}. You own ${s.sh}.` : `On the phone: news about ${h[0] < 0 ? 'the whole market' : id}.`, 'phone', 2.6);
    } else if (e.type === 'crash') { sfx.crash(); if (A.speed > 1) A.speed = A.last = 1; flash('Market crash!', 'Every stock is falling', -1); }
    else if (e.type === 'close') {
      sfx.bell(); A.speed = 0; A.screen = 'office'; A.sheet = S.phase === 'over' ? 'over' : 'ledger'; A.flash = null;
      if (S.phase !== 'over' && S.ledger.worth >= tune.goal_worth && !S.goal) { S.goal = true; A.sheet = 'goal'; sfx.win(); }
      save(true);
    }
  }
}

// ---- Drawing kit
let zones = [], down = null;
const zone = (id, x, y, w, h, fn, top) => { // never smaller than a fingertip
  const m = Math.ceil(44 / css), px = Math.max(0, m - w), py = Math.max(0, m - h);
  zones.push({ id, x: x - px / 2, y: y - py / 2, w: w + px, h: h + py, fn, top }); // top: wins every tap inside it
};
function panel(x, y, w, h, fill = C.cream, edge = C.ink, hi = C.white) {
  Art.rect(x + 1, y, w - 2, h, edge); Art.rect(x, y + 1, w, h - 2, edge);
  Art.rect(x + 1, y + 1, w - 2, h - 2, fill); Art.rect(x + 2, y + 1, w - 4, 1, hi);
}
const LOOKS = { plain: [C.tan, C.cream, C.wood3, C.ink], go: [C.green, C.lime, C.teal, C.ink], stop: [C.red, C.orange, C.red1, C.white], on: [C.amber, C.yellow, C.orange, C.ink], off: [C.grey, C.grey3, C.grey1, C.ink], dark: [C.plum, C.mauve, C.plum1, C.cream] };
function button(id, x, y, w, h, label, look, fn, sub) {
  const [f, hi, lo, ink] = LOOKS[look], p = down && down.id === id ? 1 : 0;
  Art.rect(x + 1, y, w - 2, h, C.ink); Art.rect(x, y + 1, w, h - 2, C.ink);
  Art.rect(x + 1, y + 1 + p, w - 2, h - 2 - p, f); Art.rect(x + 1, y + 1 + p, w - 2, 1, hi); if (!p) Art.rect(x + 1, y + h - 3, w - 2, 2, lo);
  const cy = y + p + ((h - 2) >> 1);
  if (typeof label === 'string') { Art.text(label, x + w / 2, sub ? cy - 8 : cy - 3, ink, 1); if (sub) Art.text(sub, x + w / 2, cy + 2, ink, 1); }
  else Art.blit(label, x + ((w - label.w) >> 1), cy - (label.h >> 1));
  if (fn) zone(id, x, y, w, h, fn);
}
const para = (s, x, y, w, c, lead = 9) => { const l = Art.wrap(s, w); l.forEach((r, i) => Art.text(r, x, y + i * lead, c)); return y + l.length * lead; };
const chart1 = C.navy;

// ---- The top strip: the numbers that matter, always there
function clockText() { const T = tune.ticks_per_day, m = S.phase === 'open' ? S.tick / T * 540 : S.phase === 'morning' ? -30 : 540, h = 540 + m, H = Math.floor(h / 60), M = Math.floor(h % 60 / 5) * 5; return `${(H + 11) % 12 + 1}:${String(M).padStart(2, '0')} ${H < 12 ? 'am' : 'pm'}`; }
function hour() { if (S.phase === 'open') return 9 + S.tick / tune.ticks_per_day * 9; return S.phase === 'morning' ? 8.3 : Math.min(20, 18 + (A.t - A.since) * 0.5); }
function hud() {
  const W = Art.W, w = Sim.worth(S), today = S.phase === 'closed' && S.ledger ? S.ledger.net : w - S.worthOpen;
  Art.rect(0, 0, W, HUD, C.plum1); Art.rect(0, HUD - 1, W, 1, C.ink);
  Art.text(money(w), 6, 4, C.yellow, 0, 1, C.ink);
  Art.text(`Day ${S.day}`, W - 6, 4, C.cream, 2); Art.text(clockText(), W - 6, 14, C.sky, 2);
  const g = Math.max(0, Math.min(1, w / tune.goal_worth)), bw = 58;
  Art.text(`${today >= 0 ? '^' : '_'} ${signed(today)} today`, 6, 23, today >= 0 ? C.lime : C.orange);
  Art.text(tune.goal_worth / 1000 + 'k', W - 6, 24, C.rose, 2);
  const low = w < tune.warn_worth; // the notch is the floor the backers set
  Art.rect(W - 24 - bw, 25, bw, 5, C.ink); Art.rect(W - 23 - bw, 26, Math.round((bw - 2) * g), 3, S.goal ? C.lime : low ? C.red : C.amber);
  Art.rect(W - 23 - bw + Math.round((bw - 2) * tune.floor_worth / tune.goal_worth), 24, 1, 7, C.cream);
}
function banner() {
  const f = A.flash; if (!f || A.t > f.until) return;
  const W = Art.W, trading = A.screen === 'trade' && S.phase === 'open', k = trading ? 1 : Math.min(1, (f.until - A.t) * 4);
  const y = trading ? A.bannerY : HUD + 3 - Math.round((1 - k) * 30), col = f.kind > 0 ? C.teal1 : C.red1;
  Art.clip(0, HUD, W, Art.H - HUD); panel(4, y, W - 8, 25, col, C.ink, f.kind > 0 ? C.teal : C.red);
  Art.blit(ICON.ring, 10, y + 8, false); Art.text(f.a, 21, y + 4, C.white); Art.text(f.b, 21, y + 14, f.kind > 0 ? C.lime : C.yellow); Art.clip();
  zone('flash', 4, y, W - 8, 25, () => { A.flash.until = 0; sfx.tap(); if (f.i >= 0 && S.phase === 'open') { A.sel = f.i; A.screen = 'trade'; } }, true);
}
function speedKeys(x, y, h) {
  const w = 24, l = [[0, ICON.pause], [1, ICON.play], [tune.fast_speed, ICON.fast]];
  l.forEach(([v, i], k) => button('speed' + k, x + k * (w + 1), y, w, h, i, A.speed === v ? 'on' : 'plain', () => setSpeed(v)));
}
function bar(first, firstFn) {
  const W = Art.W, H = Art.H, y = H - BAR; Art.rect(0, y, W, BAR, C.plum1); Art.rect(0, y, W, 1, C.ink);
  const h = 27, by = y + 3, sw = 75, rest = W - 8 - sw - 6, a = Math.floor(rest * 0.55);
  button('primary', 4, by, a, h, first, 'go', firstFn); button('news', 6 + a, by, rest - a, h, 'News', 'plain', () => { A.sheet = 'news'; A.speed = 0; sfx.tap(); });
  speedKeys(W - 4 - sw, by, h);
}

// ---- The office screen
function office() {
  const W = Art.W, H = Art.H, y = H - BAR - CHIPS;
  hud();
  // stock buttons
  Art.rect(0, y, W, CHIPS, C.plum1);
  const cw = Math.floor((W - 12) / 3);
  S.stocks.forEach((s, i) => {
    const x = 4 + i * (cw + 2), d = s.p / s.open - 1;
    button('chip' + i, x, y + 2, cw, CHIPS - 3, '', 'plain', () => { if (S.phase === 'open') { A.sel = i; A.screen = 'trade'; sfx.tap(); } else tip('The market is closed', 'You can trade once it opens in the morning.'); });
    Art.text(STOCKS[i].id, x + 5, y + 5, C.ink); if (s.sh) Art.blit(ICON.coin, x + cw - 12, y + 5);
    Art.text(pct(d), x + 5, y + 14, d >= 0 ? C.teal1 : C.red1);
  });
  // market mood and sound
  const mood = { calm: 'Calm market', boom: 'Boom market', slump: 'Slow market' }[S.market.kind], c = S.crash && S.crash.on ? 'Crash!' : mood, mw = Art.textW(c) + 10;
  panel(4, HUD + 4, mw, 13, C.plum1, C.ink, C.plum); Art.text(c, 9, HUD + 7, S.crash && S.crash.on ? C.orange : S.market.kind === 'boom' ? C.lime : S.market.kind === 'slump' ? C.orange : C.cream);
  button('mute', W - 21, HUD + 4, 17, 15, muted ? ICON.mute : ICON.sound, 'plain', () => { setMuted(!muted); sfx.tap(); save(); });
  if (A.ghost) return placing();
  if (S.phase === 'open') {
    bar('Trade', () => { A.screen = 'trade'; sfx.tap(); });
    if (!S.trades && S.day < 3 && !A.flash) { const [x, dy] = Office.deskAt(S.desks[0]), b = Math.round(Math.abs(Math.sin(A.t * 4)) * 4); Art.blit(ICON.hand, x - 3, dy + 14 + b); callout('Tap a desk to trade', x, dy - 12); }
  } else {
    const by = H - BAR; Art.rect(0, by, W, BAR, C.plum1); Art.rect(0, by, W, 1, C.ink);
    const w = Math.floor((W - 12) / 3);
    if (S.phase === 'over') button('primary', 4, by + 3, W - 8, 27, 'Start a new firm', 'go', () => begin(true));
    else { button('shop', 4, by + 3, w, 27, 'Hire & buy', S.analyst && S.desks.length > 2 ? 'plain' : 'on', () => { A.sheet = 'shop'; sfx.tap(); });
      button('ledger', 6 + w, by + 3, w, 27, 'Results', 'plain', () => { A.sheet = 'ledger'; sfx.tap(); });
      button('primary', 8 + 2 * w, by + 3, W - 12 - 2 * w, 27, 'Next day', 'go', nextDay); }
  }
  if (A.tip) { if (A.t > A.tip.until) A.tip = null; else { const l = Art.wrap(A.tip.b, W - 24), h = 17 + l.length * 9, ty = y - h - 4; panel(4, ty, W - 8, h, C.cream); Art.text(A.tip.a, 11, ty + 5, C.red1); l.forEach((r, i) => Art.text(r, 11, ty + 15 + i * 9, C.ink)); } }
}
function callout(s, x, y) { const w = Art.textW(s) + 10; x = Math.max(4, Math.min(Art.W - w - 4, Math.round(x - w / 2))); panel(x, y, w, 14, C.yellow, C.ink, C.white); Art.text(s, x + 5, y + 4, C.ink); }
function tip(a, b) { A.tip = { a, b, until: A.t + 4.5 }; $('say').textContent = a + ': ' + b; }
function placing() {
  const W = Art.W, H = Art.H, g = A.ghost, y = H - BAR - CHIPS; g.ok = Sim.canPlace(S, g.x, g.y);
  Art.rect(0, y, W, CHIPS + BAR, C.plum1); Art.rect(0, y, W, 1, C.ink);
  const why = g.ok ? Sim.comfort({ ...S, desks: [...S.desks, { x: g.x, y: g.y }] }, S.desks.length).map(c => (c.d > 0 ? '+ ' : '- ') + c.text) : ['Tap a green spot on the floor.'];
  why.slice(0, 2).forEach((s, i) => Art.text(s, 7, y + 6 + i * 10, s[0] === '+' ? C.lime : s[0] === '-' ? C.orange : C.cream));
  callout('Where should the desk go?', W / 2, HUD + 24);
  zones = []; button('cancel', 4, H - BAR + 3, 60, 27, 'Cancel', 'plain', () => { A.ghost = null; sfx.tap(); });
  button('primary', 67, H - BAR + 3, W - 71, 27, `Place for ${money(tune.desk_price)}`, g.ok ? 'go' : 'off', () => {
    if (!Sim.buyDesk(S, g.x, g.y)) return sfx.no();
    A.ghost = null; Office.redo(); sfx.place(); Office.react('boss', 'up', 'A new desk! Room for bigger trades.', 'desk', 2.6, true); save(true);
  });
}

// ---- The trading screen
function trade() {
  const W = Art.W, H = Art.H, i = A.sel, s = S.stocks[i], c = STOCKS[i], d = s.p / s.open - 1;
  Art.rect(0, HUD, W, H - HUD, C.plum1); hud();
  let y = HUD + 3; const tw = Math.floor((W - 12) / 3);
  S.stocks.forEach((q, k) => { const x = 4 + k * (tw + 2), v = q.p / q.open - 1, on = k === i;
    button('tab' + k, x, y, tw, 24, '', on ? 'plain' : 'dark', () => { A.sel = k; sfx.tap(); });
    Art.text(STOCKS[k].id, x + 5, y + 4, on ? C.ink : C.cream); Art.text(pct(v), x + 5, y + 13, on ? (v >= 0 ? C.teal1 : C.red1) : v >= 0 ? C.lime : C.orange); if (q.sh) Art.blit(ICON.coin, x + tw - 12, y + 4); });
  y += 28;
  Art.text(c.name, 6, y, C.cream); Art.text(c.trait, W - 6, y, { Steady: C.sky, Wild: C.orange, Hype: C.rose }[c.trait], 2); y += 11;
  Art.text(s.p.toFixed(2), 6, y, C.white, 0, 1); Art.text(`${d >= 0 ? '^' : '_'} ${pct(d)}`, 12 + Art.textW(s.p.toFixed(2), 1), y + 6, d >= 0 ? C.lime : C.orange);
  button('range', W - 52, y - 1, 48, 17, A.range ? 'Days' : 'Today', 'dark', () => { A.range ^= 1; sfx.tap(); }); y += 19;
  // everything under the chart, measured from the bottom up
  const own = s.sh * s.p - s.cost, story = S.news.filter(n => NEWS[n.id][0] === i || NEWS[n.id][0] < 0)[0];
  const lines = story ? Art.wrap(storyLine(story), W - 24).slice(0, 3) : ['No story about this one today.'];
  const bY = H - BAR - 33, pY = bY - 25, oY = pY - 24, sY = oY - lines.length * 9 - 9, ch = sY - y - 4;
  A.bannerY = oY - 28;
  drawChart(4, y, W - 8, ch, s, c);
  panel(4, sY, W - 8, lines.length * 9 + 6, C.cream); lines.forEach((l, k) => Art.text(l, 10, sY + 4 + k * 9, C.ink));
  const used = Sim.invested(S), lim = Sim.limit(S);
  if (A.sold && A.t < A.sold.until) Art.text(A.sold.text, 6, oY + 1, A.sold.good ? C.lime : C.orange);
  else if (s.sh) { Art.text(`You own ${s.sh} at ${(s.cost / s.sh).toFixed(2)}`, 6, oY + 1, C.cream); Art.text(signed(own), W - 6, oY + 1, own >= 0 ? C.lime : C.orange, 2); }
  else Art.text('You own none', 6, oY + 1, C.cream);
  Art.text(`Desk room left: ${money(Math.max(0, lim - used))} of ${money(lim)}`, 6, oY + 12, C.cream);
  const pw = Math.floor((W - 12) / 3);
  [[0.25, 'Buy 1/4'], [0.5, 'Buy 1/2'], [1, 'Buy max']].forEach(([v, l], k) => button('part' + k, 4 + k * (pw + 2), pY, pw, 21, l, A.part === v ? 'on' : 'dark', () => { A.part = v; sfx.tap(); }));
  // when buying is blocked, the button says what would free it
  const n = Sim.lot(S, i, A.part), full = lim - used < s.p, big = Sim.holdings(S) > 0 ? S.stocks.reduce((b, q, k) => q.sh * q.p > S.stocks[b].sh * S.stocks[b].p ? k : b, 0) : -1;
  const half = 31, sw = Math.floor((W - 8 - half - 4) * 0.485), bw = W - 8 - half - 4 - sw;
  button('buy', 4, bY, bw, 30, n ? `Buy ${n}` : full ? 'Desks full' : 'No cash left', n ? 'go' : 'off', doBuy, n ? money(n * s.p) : big >= 0 ? `Sell ${STOCKS[big].id} first` : `Costs ${money(s.p)}`);
  button('sell', 6 + bw, bY, sw, 30, s.sh ? `Sell all ${s.sh}` : 'Sell', s.sh ? 'stop' : 'off', () => doSell(1), s.sh ? money(s.sh * s.p) : 'None owned');
  button('half', W - 4 - half, bY, half, 30, 'Half', s.sh > 1 ? 'stop' : 'off', () => doSell(0.5));
  bar('Office', () => { A.screen = 'office'; sfx.tap(); });
}
function storyLine(n) {
  const h = NEWS[n.id], call = n.call === null || !S.analyst ? '' : n.call ? ' Odette believes it.' : ' Odette doubts it.';
  return n.shown ? `${n.real ? 'True' : 'False'}: ${h[5]}.` : `${h[3] ? 'Rumor' : 'Report'}: ${h[4]}.${call}`;
}
function drawChart(x, y, w, h, s, c) {
  Art.rect(x, y, w, h, C.ink); Art.rect(x + 1, y + 1, w - 2, h - 2, chart1);
  const T = tune.ticks_per_day, data = A.range ? [...s.days.slice(-29), s.p] : s.today, base = A.range ? data[0] : s.open, slots = A.range ? Math.max(10, data.length - 1) : T;
  let lo = Math.min(...data, base), hi = Math.max(...data, base); if (s.sh && !A.range) { lo = Math.min(lo, s.cost / s.sh); hi = Math.max(hi, s.cost / s.sh); }
  const pad = Math.max((hi - lo) * 0.12, base * 0.008); lo -= pad; hi += pad;
  const X = k => x + 3 + Math.round(k / slots * (w - 7)), Y = p => y + h - 4 - Math.round((p - lo) / (hi - lo) * (h - 8)), up = data[data.length - 1] >= base, col = up ? C.lime : C.orange, fill = up ? C.teal1 : C.red1;
  Art.clip(x + 1, y + 1, w - 2, h - 2);
  for (let g = 1; g < 4; g++) for (let q = x + 3; q < x + w - 3; q += 4) Art.px(q, y + Math.round(h * g / 4), C.blue);
  const line = (k0, k1) => { const a = X(k0), b = X(k1), p = Y(data[k0]), q = Y(data[k1]); for (let u = a; u <= b; u++) { const v = Math.round(p + (q - p) * (b === a ? 1 : (u - a) / (b - a))); for (let z = v + 2; z < y + h - 1; z++) if (z < v + 14 || (u + z) % 2) Art.px(u, z, fill); } };
  for (let k = 1; k < data.length; k++) line(k - 1, k);
  for (let q = x + 3; q < x + w - 3; q += 5) Art.rect(q, Y(base), 2, 1, C.steel);
  if (s.sh && !A.range) { const cy = Y(s.cost / s.sh); for (let q = x + 3; q < x + w - 3; q += 3) Art.px(q, cy, C.yellow); Art.text('Paid', x + w - 5, cy > y + 12 ? cy - 9 : cy + 3, C.yellow, 2); }
  for (let k = 1; k < data.length; k++) { Art.line(X(k - 1), Y(data[k - 1]), X(k), Y(data[k]), col); Art.line(X(k - 1), Y(data[k - 1]) + 1, X(k), Y(data[k]) + 1, col); }
  if (!A.range) for (const n of S.news) if (n.shown && (NEWS[n.id][0] === A.sel || NEWS[n.id][0] < 0)) { const nx = X(n.at * T / 180); for (let v = y + 3; v < y + h - 3; v += 3) Art.px(nx, v, C.rose); Art.rect(nx, y + 3, 7, 5, C.rose); Art.rect(nx + 2, y + 5, 3, 1, C.white); }
  const e = data.length - 1, ex = X(e), ey = Y(data[e]); Art.rect(ex - 1, ey - 1, 3, 3, C.white); if (S.phase === 'open' && A.speed && Math.floor(A.t * 3) % 2) { Art.px(ex - 3, ey, col); Art.px(ex + 3, ey, col); Art.px(ex, ey - 3, col); Art.px(ex, ey + 3, col); }
  Art.text(hi.toFixed(2), x + 4, y + 3, C.steel); Art.text(lo.toFixed(2), x + 4, y + h - 11, C.sky);
  if (S.phase === 'open' && !A.speed) callout('Paused', x + w / 2, y + (h >> 1) - 7);
  Art.clip();
}

// ---- Sheets over the office
function sheet(h, title, sub, dark) { // returns [x, y, w] of the space inside
  const W = Art.W, H = Art.H, w = W - 8, y = Math.max(HUD + 2, H - h - 5);
  zones = []; panel(4, y, w, h, dark ? C.plum1 : C.cream, C.ink, dark ? C.plum : C.white); Art.rect(5, y + h - 2, w - 2, 1, dark ? C.ink : C.tan);
  Art.text(title, W / 2, y + 7, dark ? C.yellow : C.ink, 1, 1); Art.rect(10, y + 24, W - 20, 1, dark ? C.mauve : C.ink); if (sub) Art.text(sub, W / 2, y + 27, dark ? C.rose : C.wood1, 1);
  return [11, y + (sub ? 39 : 30), W - 22];
}
const tag = (s, x, y, fill, ink) => { const w = Art.textW(s) + 6; Art.rect(x, y, w, 9, fill); Art.text(s, x + 3, y + 1, ink); return x + w + 4; };
function stories(live) {
  const W = Art.W, w = W - 22, rows = S.news.map(n => ({ n, h: NEWS[n.id], l: Art.wrap(NEWS[n.id][4], w) }));
  const extra = !live && S.warned ? Art.wrap(`Last warning: close under ${money(tune.floor_worth)} and your backers pull out.`, w) : !live && S.day < 4 ? Art.wrap('Reports are right about three times in four. Rumors, less than half.', w) : [];
  const hh = rows.reduce((a, r) => a + 14 + r.l.length * 9 + (S.analyst ? 11 : 0) + 5, 0);
  let [x, y] = sheet(39 + hh + (extra.length ? extra.length * 9 + 4 : 0) + 35, 'Morning Tick', live ? `Day ${S.day}, ${clockText()}` : `Day ${S.day}. Rent tonight: ${money(S.rent)}`);
  for (const r of rows) {
    let q = tag(r.h[3] ? 'Rumor' : 'Report', x, y, r.h[3] ? C.mauve : C.blue, C.white); q = tag(r.h[0] < 0 ? 'All stocks' : STOCKS[r.h[0]].id, q, y, C.ink, C.yellow);
    if (live && r.n.shown) tag(r.n.real ? 'True' : 'False', q, y, r.n.real ? C.teal1 : C.red1, C.white);
    y += 13; r.l.forEach(t => { Art.text(t, x, y, C.ink); y += 9; });
    if (S.analyst) { if (r.n.call !== null) { Art.blit(ICON.person, x, y); Art.text(r.n.call ? 'Odette: I believe it' : 'Odette: smells off', x + 11, y + 1, r.n.call ? C.teal1 : C.red1); } y += 11; }
    Art.rect(x, y + 1, w, 1, C.tan); y += 6;
  }
  if (extra.length) { y += 1; extra.forEach(t => { Art.text(t, x, y, S.warned ? C.red1 : C.wood1); y += 9; }); y += 3; }
  if (live) button('primary', 10, y, W - 20, 27, 'Back to work', 'go', () => { A.sheet = null; A.speed = A.last; sfx.tap(); });
  else button('primary', 10, y, W - 20, 27, 'Open the market', 'go', openMarket);
}
function ledger() {
  const L = S.ledger, W = Art.W, rows = [['Trading', L.trading], ['Rent', -L.rent]]; if (L.wages) rows.push(['Wages', -L.wages]);
  const note = []; if (L.forced) note.push('Cash ran short, so shares were sold cheaply to pay the bills.');
  const dueIn = tune.rent_every - S.day % tune.rent_every; if (L.rise) note.push(`Rent goes up to ${money(S.rent)} from tomorrow.`); else if (dueIn <= 2) note.push(`Rent goes up in ${dueIn} day${dueIn > 1 ? 's' : ''}.`);
  if (S.warned) note.push(`Your backers will pull out if you close under ${money(tune.floor_worth)}.`);
  const nl = note.flatMap(n => Art.wrap(n, W - 22));
  let [x, y, w] = sheet(30 + 30 + rows.length * 11 + 34 + (nl.length ? nl.length * 9 + 5 : 0) + 35, `Day ${L.day} closed`);
  const cw = Math.floor(w / 3); STOCKS.forEach((c, i) => { const v = L.stocks[i], cx = x + i * cw; Art.text(c.id, cx, y + 1, C.wood1); Art.text(pct(v), cx, y + 11, v >= 0 ? C.teal1 : C.red1); }); y += 23; Art.rect(x, y, w, 1, C.tan); y += 6;
  rows.forEach(([n, v]) => { Art.text(n, x, y, C.ink); Art.text(signed(v), x + w, y, v >= 0 ? C.teal1 : C.red1, 2); y += 11; });
  Art.rect(x, y, w, 1, C.ink); y += 5; Art.text('Today', x, y + 4, C.ink); Art.text(signed(L.net), x + w, y, L.net >= 0 ? C.teal1 : C.red1, 2, 1); y += 18;
  Art.text('Firm is worth', x, y, C.wood1); Art.text(money(L.worth), x + w, y, C.wood1, 2); y += 13;
  if (nl.length) { nl.forEach(t => { Art.text(t, x, y, C.red1); y += 9; }); y += 5; }
  button('primary', 10, y, W - 20, 27, 'To the office', 'go', () => { A.sheet = null; sfx.tap(); });
}
function shop() {
  const W = Art.W, a = S.analyst, w0 = W - 22, tx = 37, tw = W - tx - 13;
  const k = a ? Sim.analystDesk(S) : 0, notes = a ? Sim.comfort(S, k) : [], quirk = Art.wrap(ANALYST.quirkText, tw), hasDesk = S.desks.length > 2;
  const h1 = a ? 32 + notes.length * 9 + 27 : 22 + quirk.length * 9 + 9 + 27, dl = Art.wrap(hasDesk ? 'Three desks. This room is full: a bigger office comes next.' : `Holds ${money(tune.desk_limit)} more stock. Odette picks the comfiest desk.`, tw), h2 = 13 + dl.length * 9 + (hasDesk ? 4 : 28);
  let [x, y, w] = sheet(30 + h1 + h2 + 18 + 32, 'Hire & buy');
  Art.rect(x, y, 22, 30, C.teal1); Art.blit(Art.person('analyst', 'f', 'down', 0, 'stand'), x + 1, y + 3);
  Art.text(ANALYST.name, tx, y, C.ink); let q = y + 10;
  if (!a) {
    Art.text(`Analyst. ${money(tune.wage)} a day`, tx, q, C.wood1); q += 11; quirk.forEach(t => { Art.text(t, tx, q, C.ink); q += 9; });
    Art.text('Checks every headline', tx, q, C.teal1); q += 11;
    const can = S.cash >= tune.hire_fee; button('hire', tx, q, tw, 23, can ? `Hire for ${money(tune.hire_fee)}` : `Needs ${money(tune.hire_fee)}`, can ? 'go' : 'off', () => { if (Sim.hire(S)) { sfx.win(); A.sheet = null; tip('Odette Finch', 'Hello! I will check the headlines from tomorrow.'); save(true); } else sfx.no(); });
  } else {
    Art.text('Mood', tx, q, C.wood1); Art.rect(tx + 28, q + 1, 52, 6, C.ink); Art.rect(tx + 29, q + 2, Math.round(a.mood / 2), 4, a.mood < 40 ? C.red : a.mood < 65 ? C.amber : C.green); Art.text(a.mood, tx + 84, q, C.ink); q += 11;
    Art.text(a.calls ? `Right ${a.right} of ${a.calls} times` : 'No calls made yet', tx, q, C.ink); q += 11;
    notes.forEach(c => { const s = (c.d > 0 ? '+ ' : '- ') + c.text; Art.text(Art.wrap(s, tw)[0], tx, q, c.d > 0 ? C.teal1 : C.red1); q += 9; }); q += 2;
    button('letgo', tx, q, tw, 21, A.ask ? 'Sure? Tap again' : `Let go, save ${money(tune.wage)}/day`, A.ask ? 'stop' : 'plain', () => { if (!A.ask) { A.ask = true; sfx.tap(); return; } A.ask = false; Sim.letGo(S); sfx.lose(); save(true); });
  }
  y += h1 + 4; Art.rect(x, y, w, 1, C.tan); y += 6;
  Art.rect(x, y, 22, 22, C.steel); Art.blit(ICON.desk, x + 6, y + 6); Art.text(hasDesk ? 'Desks' : 'A new desk', tx, y, C.ink); q = y + 10; dl.forEach(t => { Art.text(t, tx, q, C.wood1); q += 9; });
  if (!hasDesk) { const can = S.cash >= tune.desk_price; button('desk', tx, q + 2, tw, 23, can ? `Buy for ${money(tune.desk_price)}` : `Needs ${money(tune.desk_price)} cash`, can ? 'go' : 'off', () => {
    if (!can) return sfx.no(); sfx.tap(); A.sheet = null; A.tip = null; let g = null; for (let b = 4; b >= 0 && !g; b--) for (let c = 4; c >= 0 && !g; c--) if (Sim.canPlace(S, c, b)) g = { x: c, y: b, ok: true }; A.ghost = g || { x: 3, y: 4, ok: false }; }); }
  y += h2 + 4; button('primary', 10, y, W - 20, 27, 'Done', 'plain', () => { A.sheet = null; A.ask = false; sfx.tap(); });
}
function message(title, body, lines, label, fn, dark) {
  const W = Art.W, l = Art.wrap(body, W - 22); let [x, y, w] = sheet(30 + l.length * 9 + 6 + lines.length * 11 + 36, title, '', dark);
  l.forEach(t => { Art.text(t, x, y, dark ? C.cream : C.ink); y += 9; }); y += 5; lines.forEach(([a, b]) => { Art.text(a, x, y, dark ? C.rose : C.wood1); Art.text(b, x + w, y, dark ? C.yellow : C.ink, 2); y += 11; });
  button('primary', 10, y + 3, W - 20, 27, label, 'go', fn);
}
const SHEETS = {
  paper: () => stories(false), news: () => stories(true), ledger, shop,
  goal: () => message('You made it!', 'The firm is big enough to sign for a real floor. That is as far as this first version goes. Keep trading if you like.', [['Days taken', S.day], ['Trades made', S.trades], ['Firm is worth', money(Sim.worth(S))]], 'See the day', () => { A.sheet = 'ledger'; sfx.tap(); }),
  over: () => message(S.why === 'floor' ? 'Shut down' : 'Out of money', S.why === 'floor' ? `The firm closed under ${money(tune.floor_worth)}, so your backers pulled out. The landlord has the keys.` : 'The bills came in and there was nothing left to sell. The landlord has the keys.', [['Days in business', S.day], ['Trades made', S.trades], ['Best ever worth', money(S.best)]], 'Start a new firm', () => begin(true), true),
};

// ---- Title, and the figures sheet the checks look at
function title() {
  const W = Art.W, H = Art.H, y = Math.max(5, (Art.sy(0, 0, 78) - 62) >> 1);
  Art.rect(0, H - BAR - CHIPS, W, BAR + CHIPS, C.plum1); Art.rect(0, H - BAR - CHIPS, W, 1, C.ink);
  for (const [t, k] of [['SMALL', 0], ['CAP', 30]]) { for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [-1, -1], [1, -1], [-1, 5], [1, 5], [0, 5]]) Art.text(t, W / 2 + dx, y + k + dy, C.ink, 1, 2); Art.text(t, W / 2, y + k, C.yellow, 1, 2, C.orange); }
  const by = H - BAR - CHIPS + 5, two = !!saved && saved.S.phase !== 'over';
  if (two) { button('primary', 6, by, W - 12, 27, `Continue: day ${saved.S.day}, ${money(Sim.worth(saved.S))}`, 'go', () => { begin(false); sfx.tap(); }); button('fresh', 6, by + 29, W - 12, 24, A.ask ? 'Erase this run? Tap again' : 'New firm', A.ask ? 'stop' : 'plain', () => { if (!A.ask) { A.ask = true; sfx.tap(); return; } begin(true); }); }
  else { button('primary', 6, by + 4, W - 12, 32, 'Start trading', 'go', () => { begin(true); sfx.tap(); }); Art.text('Grow it before rent eats it. Saves itself.', W / 2, by + 42, C.rose, 1); }
}
function figures() {
  const W = Art.W; Art.rect(0, 0, W, Art.H, C.wood3); let y = 24;
  for (const [who, name] of [['boss', 'You'], ['analyst', 'Odette, analyst']]) { let x = 6; Art.text(name, 8, y - 14, C.ink);
    for (const [d, p, l] of [['f', 'down', 'stand'], ['b', 'down', 'walkA'], ['b', 'type', 'sit'], ['f', 'paper', 'stand'], ['f', 'phone', 'stand'], ['f', 'cup', 'stand'], ['f', 'sad', 'stand'], ['f', 'up', 'stand']]) { Art.blit(Art.person(who, d, p, 0, l), x, y); x += 23; } y += 60; }
}

// ---- Loop
function update(dt) {
  A.t += dt;
  if (scene !== 'play') { Office.update(S, dt, dt); return; }
  if (S.phase === 'open' && A.speed && !A.sheet) {
    A.acc += dt * A.speed * tune.ticks_per_day / tune.day_seconds;
    while (A.acc >= 1 && S.phase === 'open' && A.speed) { A.acc--; hear(Sim.tick(S)); if (S.phase !== 'open') A.since = A.t; }
    if (A.t - lastSave > 4) save();
  }
  Office.update(S, S.phase === 'open' ? (A.speed && !A.sheet ? dt * (A.speed > 1 ? 1.8 : 1) : 0) : dt, S.phase === 'open' && !A.speed ? 0 : dt);
}
function drawFrame() {
  zones = [];
  if (scene === 'figures') { figures(); show(); return; }
  if (scene === 'title') { Office.draw(S, { t: A.t, sel: A.sel, hour: 18.2 }); title(); show(); return; }
  if (A.screen === 'trade' && S.phase === 'open') trade(); else { Office.draw(S, { t: A.t, sel: A.sel, hour: hour(), ghost: A.ghost }); office(); }
  banner(); if (A.sheet) SHEETS[A.sheet]();
  show();
}
let last, acc = 0, lastDraw = -1;
function tick() {
  const now = clock.now(); acc += Math.min(now - last, 0.25); last = now;
  while (acc >= STEP) { update(STEP); acc -= STEP; }
  if (now - lastDraw > 0.03) { lastDraw = now; drawFrame(); } // about 30 pictures a second: plenty for pixels, kind to a battery
}
function frame() { tick(); requestAnimationFrame(frame); }

// ---- Touch, mouse and keys
const spotOf = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / css, (e.clientY - r.top) / css]; };
const over = (x, y) => { const t = zones.find(z => z.top && x >= z.x && y >= z.y && x < z.x + z.w && y < z.y + z.h); if (t) return t; for (let i = zones.length - 1; i >= 0; i--) { const z = zones[i]; if (x >= z.x && y >= z.y && x < z.x + z.w && y < z.y + z.h) return nearest(x, y); } return null; };
const nearest = (x, y) => { let b = null, bd = 1e9; for (const z of zones) if (x >= z.x && y >= z.y && x < z.x + z.w && y < z.y + z.h) { const d = Math.hypot((x - z.x - z.w / 2) / z.w, (y - z.y - z.h / 2) / z.h); if (d <= bd) { bd = d; b = z; } } return b; };
const inFloor = y => y > HUD + 40 && y < Art.H - BAR - CHIPS;
const move = (x, y) => { const t = Office.tileAt(x, y); A.ghost.x = Math.max(0, Math.min(4, t.x)); A.ghost.y = Math.max(0, Math.min(4, t.y)); };
canvas.addEventListener('pointerdown', e => { e.preventDefault(); startAudio(); const [x, y] = spotOf(e), z = over(x, y); down = z ? { id: z.id } : { id: null }; if (!z && scene === 'play' && A.ghost && inFloor(y)) { down.drag = true; move(x, y); } try { canvas.setPointerCapture(e.pointerId); } catch (q) { /* a scripted press */ } });
canvas.addEventListener('pointermove', e => { if (down && down.drag && A.ghost) move(...spotOf(e)); });
canvas.addEventListener('pointerup', e => {
  startAudio(); const d = down; down = null; if (!d) return; const [x, y] = spotOf(e), z = over(x, y);
  if (z) { if (z.id === d.id) z.fn(); return; }
  if (d.id || d.drag || scene !== 'play' || A.sheet || A.screen !== 'office' || !inFloor(y)) return;
  const p = Office.pick(S, x, y); if (!p) { A.tip = null; return; }
  if (p.person) { sfx.tap(); return tip(p.person.who === 'boss' ? 'You' : ANALYST.name, p.person.want.why); }
  if (S.phase === 'open') { A.screen = 'trade'; sfx.tap(); }
  else if (p.desk === 0) tip('Your desk', 'You can trade once the market opens in the morning.');
  else { const mine = S.analyst && Sim.analystDesk(S) === p.desk, c = Sim.comfort(S, p.desk).map(q => q.text.toLowerCase()).join(', '); tip(mine ? 'Odette\'s desk' : 'Spare desk', (c ? c[0].toUpperCase() + c.slice(1) : 'A plain, quiet spot') + '.'); }
});
canvas.addEventListener('pointercancel', () => { down = null; });
for (const t of ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
function key(code) {
  const hit = id => { const z = zones.find(q => q.id === id); if (z) z.fn(); return !!z; };
  if (code === 'KeyM') { setMuted(!muted); return; }
  if (code === 'Enter') return hit('primary');
  if (scene !== 'play' || A.sheet) return;
  if (code === 'Escape') { if (A.ghost) A.ghost = null; else A.screen = 'office'; }
  if (A.ghost) { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[code]; if (d) { A.ghost.x = Math.max(0, Math.min(4, A.ghost.x + d[0])); A.ghost.y = Math.max(0, Math.min(4, A.ghost.y + d[1])); } return; }
  if (S.phase !== 'open') return;
  if (code === 'Space') setSpeed(A.speed ? 0 : A.last); else if (code === 'Digit1') setSpeed(1); else if (code === 'Digit3') setSpeed(tune.fast_speed);
  else if (code === 'KeyT') A.screen = A.screen === 'trade' ? 'office' : 'trade'; else if (code === 'KeyN') hit('news');
  else if (code === 'ArrowLeft') A.sel = (A.sel + 2) % 3; else if (code === 'ArrowRight') A.sel = (A.sel + 1) % 3;
  else if (code === 'KeyB') { A.screen = 'trade'; doBuy(); } else if (code === 'KeyS' || code === 'KeyH') { A.screen = 'trade'; doSell(code === 'KeyH' ? 0.5 : 1); }
}
addEventListener('keydown', e => { startAudio(); if (e.repeat || e.metaKey || e.ctrlKey) return; if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); key(e.code); });
const away = () => { if (scene === 'play') { if (S.phase === 'open') A.speed = 0; save(true); } };
document.addEventListener('visibilitychange', () => { if (document.hidden) away(); else if (audio && audio.ac.state !== 'running') audio.ac.resume(); });
addEventListener('pagehide', away);
addEventListener('resize', () => { fit(); drawFrame(); });

// ---- What a check can read and drive (?manual=1 stops the loop; players never see it)
window.game = {
  get scene() { return scene; }, get state() { return S; }, get ui() { return A; }, get events() { return events; }, get zones() { return zones; }, get css() { return css; },
  press(code) { key(code); }, hold() {},
  step(n = 1, draw = true) { for (let i = 0; i < n; i++) { update(STEP); } if (draw) drawFrame(); },
};

if (params.get('scene') === 'figures') scene = 'figures';
fit(); loadLocal(); showSaved(); loadCloud();
if (params.get('scene') === 'play') begin(true);
last = clock.now(); drawFrame();
if (params.get('manual') !== '1') { requestAnimationFrame(frame); setInterval(() => { if (!document.hidden && clock.now() - last > 0.1) tick(); }, 50); }
