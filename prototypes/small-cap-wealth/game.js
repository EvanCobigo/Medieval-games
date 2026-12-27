// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is growing a tiny firm through twenty stormy years, without knowing what comes next, fun?
// Date: 2026-12-27
// The page: screen size, touch, screens and sheets, sound, saving, and the loop. It shows only what
// Sim's public functions say, and never knows or hints at the next month.
'use strict';
const params = new URLSearchParams(location.search);
const tune = new Proxy({}, { get: (_, k) => CONFIG[k].value });
const STEP = 1 / 60, clock = window.GAME_CLOCK || { now: () => performance.now() / 1000 };
const { C, ICON } = Art, { FUND, GOLD, BOND, ANALYST } = Sim;
const events = [], $ = id => document.getElementById(id);
const LEFT = { ...ICON.play, d: ICON.play.d.map((_, k, d) => d[k - k % ICON.play.w + ICON.play.w - 1 - k % ICON.play.w]) };
const calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

// ---- Words and numbers
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const when = m => `${MON[m % 12]}, year ${Math.floor(m / 12) + 1}`;
const count = n => Math.floor(n).toLocaleString('en-US');
const cut = (v, d) => (Math.floor(v * 10 ** d + 1e-6) / 10 ** d).toFixed(d);
/** $1,234 under 100k, then $123k, $1.23M. */
const usd = v => { const a = Math.abs(v), r = Math.round(a), s = r < 1e5 ? count(r) : a < 1e6 ? cut(a / 1e3, 0) + 'k' : a < 1e9 ? cut(a / 1e6, a < 1e7 ? 2 : a < 1e8 ? 1 : 0) + 'M' : cut(a / 1e9, a < 1e10 ? 2 : 0) + 'B'; return (v < 0 && r > 0 ? '-$' : '$') + s; };
const round$ = v => usd(v).replace(/\.0+(?=[MB])/, '');
const signed = v => (v < 0 && Math.round(v) ? '' : '+') + usd(v);
const price = p => p >= 1e5 ? usd(p).slice(1) : p >= 1000 ? count(Math.round(p)) : p.toFixed(p > 0 && p < 0.1 ? 3 : 2);
const size = v => { const a = Math.abs(v) * 100; return a >= 1e4 ? count(a / 1e3) + 'k%' : a >= 100 ? count(Math.round(a)) + '%' : a.toFixed(1) + '%'; };
const paysText = v => v.pays >= 0.005 ? `Pays about ${rate(v.pays)} a year` : v.lastPaid > 0 ? 'Pays very little' : 'Pays nothing';
const rate = v => String(+(v * 100).toFixed(1)) + '%';
const pct = v => (v < 0 ? '-' : '+') + size(v);
const arrow = v => (v < 0 ? '_ ' : '^ ') + size(v);
const pieces = n => n >= 1e5 ? usd(n).slice(1) : n >= 100 ? count(n) : n < 0.1 ? 'less than 0.1' : cut(n, 1).replace('.0', '');
const part = n => n < 0.1 ? 'a sliver' : pieces(n) + (pieces(n) === '1' ? ' share' : ' shares');
const months = n => n + (n === 1 ? ' month' : ' months');
const short = (S, i) => i < FUND ? Sim.COMPANIES[S.co[i].key].short : { [FUND]: 'The fund', [GOLD]: 'Gold', [BOND]: 'City Bonds' }[i];
const shut = i => i < FUND && S.co[i].gone !== false;
const yearly = (log, n = log.length - 1) => n < 1 ? 0 : Math.pow(log[log.length - 1] / log[log.length - 1 - n], 12 / n) - 1;

// ---- State. S is the firm and is saved; A is what is on screen now (of it, only the hints already seen are saved).
let S, scene = 'title', saved = null;
const FAST = 2;
const fresh = () => ({ screen: 'office', back: [], tab: 0, face: 0, sheet: null, speed: 0, acc: 0, queue: [], ev: null, was: 1, after: null, banners: [], bt: 0, tip: null, ghost: null, ask: false, note: null, shake: null, dcash: null, page: 0, k: 0, erase: false });
const A = { sel: FUND, range: 1, t: 0, wt: 0, seen: {}, ...fresh() };

// ---- Screen: whole device pixels per game pixel, so nothing is ever blurred
const canvas = $('game'), ctx = canvas.getContext('2d', { alpha: false }), HUD = 34, BAR = 34, CHIPS = 27;
let img, out, N = 2, css = 2;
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
  page: () => notes([[660, 0, 0.03], [495, 0.04, 0.04]], 'triangle', 0.08),
  place: () => notes([[110, 0, 0.12], [660, 0.1, 0.08], [880, 0.18, 0.14]]),
};

// ---- Saving: this browser at once; and, when the page is opened from Claude, your private copy too
const KEY = 'small-cap-wealth-1';
let cloud = null, sending = false, again = false;
const good = s => { const q = s && s.S; return !!q && q.v === 2 && Number.isFinite(q.cash) && Number.isInteger(q.month) && Array.isArray(q.co) && q.co.length === 12 && Array.isArray(q.p) && q.p.length === 15 && Array.isArray(q.lots) && q.lots.length === 15 && !!q.h && sound(q); };
/** A save that cannot be shown and played on is no save: better a new firm than a dead title screen. */
function sound(q) {
  try {
    const t = JSON.parse(JSON.stringify(q)); if (!t.p.every(Number.isFinite) || t.desks.length < 2) return false;
    for (let i = 0; i < 15; i++) if (!Sim.view(t, i).name) return false;
    Sim.yearReport(t); if (!Number.isFinite(Sim.worth(t))) return false; if (t.phase === 'month') { Sim.nextMonth(t); if (!Number.isFinite(Sim.worth(t))) return false; } return true;
  } catch (e) { return false; }
}
function save(send) {
  if (scene !== 'play' || params.get('manual') === '1' && !params.get('save')) return;
  saved = { S, seen: A.seen, muted, at: Date.now() };
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* private mode: the run lasts as long as the page */ }
  if (send) push();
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
    const doc = db.doc('data/users/' + id + '/small-cap-wealth'), snap = await doc.get();
    if (snap.exists) { const s = JSON.parse(snap.data().json); if (scene === 'title' && good(s) && (!saved || s.at > saved.at)) { saved = s; showSaved(); } }
    cloud = doc; if (saved) push();
  } catch (e) { /* no cloud copy here */ }
}

// ---- Starting, and moving between screens
const copy = q => JSON.parse(JSON.stringify(q));
function showSaved() { S = saved ? copy(saved.S) : Sim.newRun(1); Office.reset(S); }
function begin(anew) {
  const old = !anew && saved;
  S = old ? copy(saved.S) : Sim.newRun(Number(params.get('seed')) || (Date.now() % 2147483647));
  Object.assign(A, fresh(), { sel: FUND, speed: old ? 0 : 1, seen: old ? { ...saved.seen } : {} });
  scene = 'play'; place(); Office.reset(S);
  if (S.phase !== 'month') { A.sheet = 'end'; A.speed = 0; }
  save(true);
}
/** Open a page; Back returns to where you were. */
function go(screen, set) { if (A.screen !== screen) A.back.push(A.screen); Object.assign(A, { screen, sheet: null, note: null, face: 0 }, set); }
function back() { A.screen = A.back.pop() || 'office'; A.note = null; }
const openCo = i => go('company', { sel: i });
function tip(a, b, hold) { A.tip = { a, b, until: A.t + (hold || tune.tip_seconds) }; $('say').textContent = a + ': ' + b; }
function setSpeed(v) { if (S.phase !== 'month') return; A.speed = v; sfx.tap(); if (!v) save(true); }

// ---- A month goes by
function turn() {
  if (S.phase !== 'month') return;
  const cash = S.cash, ev = Sim.nextMonth(S), fast = A.speed === FAST;
  A.acc = 0; A.note = null; A.tip = null; A.page = 0; A.face = 0; A.dcash = { v: S.cash - cash, until: A.wt + tune.cash_seconds };
  hear(ev, fast); save(!fast);
}
const RANK = { bust: 9, list: 5, div: 7, jump: 4, wave: 4, offer: 3, news: 1 };
function hear(ev, fast) {
  A.banners = []; A.bt = 0;
  const mine = e => e.i >= 0 && S.lots[e.i].length > 0;
  for (const e of ev) {
    events.push(e.type);
    if (e.type === 'div') {
      Office.visit('post'); Office.coins(Math.max(2, Math.min(14, Math.round(e.amount / 8)))); if (!fast) sfx.buy();
      if (!A.seen.div) { A.seen.div = true; A.queue.push({ ...e, type: 'firstdiv' }); continue; }
    }
    if (e.type === 'over' || e.type === 'done') { A.queue.push(e); continue; }
    if (e.stop) A.queue.push(e); else if (RANK[e.type]) A.banners.push({ ...e, rank: RANK[e.type] + (mine(e) ? 4 : 0) });
  }
  // a holding that moved a lot is felt, even when nobody says why
  let top = null; for (const i of Sim.holdings(S)) { const r = S.prev[i] > 0 ? S.p[i] / S.prev[i] - 1 : 0; if (Math.abs(r) >= 0.15 && (!top || Math.abs(r) > Math.abs(top.r))) top = { i, r }; }
  if (top && !calm) A.shake = { i: top.i, until: A.t + tune.shake_seconds };
  A.banners.sort((a, b) => b.rank - a.rank); A.banners.length = Math.min(3, A.banners.length); A.bt = tune.banner_seconds;
  if (A.banners.length && !fast) $('say').textContent = A.banners[0].text;
  const last = e => e.type === 'crash' ? 1 : e.type === 'over' || e.type === 'done' ? 2 : 0; A.queue.sort((a, b) => last(a) - last(b)); // a crash comes after the year, so See market goes straight there
  if (A.queue.length && !A.sheet) { A.was = A.speed; A.speed = 0; nextStop(); }
  else if (!fast) sfx.page();
}
function nextStop() {
  const e = A.ev = A.queue.shift(); if (!e) return;
  A.sheet = e.type === 'year' ? 'year' : e.type === 'over' || e.type === 'done' ? 'end' : 'stop';
  $('say').textContent = e.text || '';
  const mv = e.i >= 0 && S.prev[e.i] > 0 ? S.p[e.i] - S.prev[e.i] : 0;
  if (e.type === 'crash') sfx.crash();
  else if (e.type === 'goal') { sfx.win(); Office.coins(14); Office.react('boss', 'up', `The firm is worth ${usd(e.amount)}!`, 'coin', 4, true); }
  else if (e.type === 'year') sfx.bell();
  else if (e.type === 'venture') { if (e.amount > e.put) { sfx.win(); Office.coins(14); Office.react('boss', 'up', `A long shot paid ${usd(e.amount)}!`, 'coin', 3, true); } else { sfx.lose(); Office.react('boss', 'sad', 'A long shot did not work out.', 'rain', 3); } }
  else if (e.type === 'jump' && mv > 0 || e.type === 'done') sfx.win();
  else if (e.type === 'firstdiv') sfx.buy(); else if (e.type === 'wave') sfx.ring(); else sfx.lose();
  if (e.type === 'bust') Office.react('boss', 'sad', `A company closed and took ${usd(-e.amount)} with it.`, 'rain', 3);
}
/** Closes a stop. The clock goes on at normal speed if it was running, or stays paused if you go to look at something. */
function carry(see) {
  sfx.tap(); if (see) A.after = see; A.sheet = null;
  if (A.queue.length) return nextStop();
  A.speed = A.was && !A.after ? 1 : 0; if (A.after) { const f = A.after; A.after = null; f(); }
  save(true);
}

// ---- Orders
function doBuy(dollars) {
  const i = A.sel, r = Sim.buy(S, i, dollars); if (!r) return sfx.no();
  sfx.buy(); A.sheet = null; events.push('buy');
  A.note = { text: `Bought ${pieces(r.shares)} for ${usd(r.cost)}. Fee ${fee(r.fee)}.`, c: C.lime };
  Office.react('boss', 'type', `Bought ${short(S, i)} for ${usd(r.cost)}.`, 'coin', 2); save(true);
}
function doSell(part) {
  const i = A.sel, r = Sim.sell(S, i, part); if (!r) return sfx.no();
  A.sheet = null; events.push('sell'); if (r.tax > 0 || r.gain > 0) A.seen.tax = true;
  (r.gain >= 0 ? sfx.win : sfx.lose)();
  A.note = { text: `Sold. You got ${usd(r.get)}, ${r.gain >= 0 ? `a gain of ${usd(r.gain - r.tax)}` : `a loss of ${usd(-r.gain)}`}.`, c: r.gain >= 0 ? C.lime : C.orange };
  Office.react('boss', r.gain >= 0 ? 'up' : 'sad', `Sold ${short(S, i)} at a ${r.gain >= 0 ? 'gain' : 'loss'}.`, r.gain >= 0 ? 'coin' : 'rain', 3, r.gain >= 0); save(true);
}
const fee = v => v < 0.005 ? '$0' : v < 100 ? '$' + v.toFixed(2) : usd(v);
function doShot(dollars) {
  const o = S.offers[A.k]; if (!Sim.venture(S, A.k, dollars)) return sfx.no();
  sfx.buy(); A.sheet = null; events.push('venture'); A.note = { text: `${usd(dollars)} is out at sea with ${o.name}.`, c: C.lime }; save(true);
}

// ---- Drawing kit
let zones = [], down = null;
const zone = (id, x, y, w, h, fn, top) => { // never smaller than a fingertip; v: the part you can see, which always wins
  const m = Math.ceil(44 / css), px = Math.max(0, m - w), py = Math.max(0, m - h);
  zones.push({ id, x: x - px / 2, y: y - py / 2, w: w + px, h: h + py, v: [x, y, w, h], fn, top });
};
function panel(x, y, w, h, fill = C.cream, edge = C.ink, hi = C.white) {
  Art.rect(x + 1, y, w - 2, h, edge); Art.rect(x, y + 1, w, h - 2, edge);
  Art.rect(x + 1, y + 1, w - 2, h - 2, fill); Art.rect(x + 2, y + 1, w - 4, 1, hi);
}
const LOOKS = { plain: [C.tan, C.cream, C.wood3, C.ink], go: [C.green, C.lime, C.teal, C.ink], stop: [C.red, C.orange, C.red1, C.white], on: [C.amber, C.yellow, C.orange, C.ink], off: [C.grey, C.grey3, C.grey1, C.ink], dark: [C.plum, C.mauve, C.plum1, C.cream] };
/** A button. label: text or an icon; sub: a second line; fn null draws it without a touch zone. */
function button(id, x, y, w, h, label, look, fn, sub) {
  const [f, hi, lo, ink] = LOOKS[look], p = down && down.id === id ? 1 : 0;
  Art.rect(x + 1, y, w - 2, h, C.ink); Art.rect(x, y + 1, w, h - 2, C.ink);
  Art.rect(x + 1, y + 1 + p, w - 2, h - 2 - p, f); Art.rect(x + 1, y + 1 + p, w - 2, 1, hi); if (!p) Art.rect(x + 1, y + h - 3, w - 2, 2, lo);
  const cy = y + p + ((h - 2) >> 1);
  if (typeof label === 'string') { Art.text(label, x + w / 2, sub ? cy - 8 : cy - 3, ink, 1); if (sub) Art.text(sub, x + w / 2, cy + 2, ink, 1); }
  else Art.blit(label, x + ((w - label.w) >> 1), cy - (label.h >> 1));
  if (fn) zone(id, x, y, w, h, fn);
  return p;
}
const para = (lines, x, y, c, lead = 9) => { lines.forEach((r, i) => Art.text(r, x, y + i * lead, c)); return y + lines.length * lead; };
const pair = (a, b, x, y, w, ca = C.ink, cb = ca) => { Art.text(a, x, y, ca); Art.text(b, x + w, y, cb, 2); return y + 11; };
const tone = (v, dark) => v >= 0 ? (dark ? C.lime : C.teal1) : (dark ? C.orange : C.red1);
/** Text at the big size when it fits in w, else small. */
const title2 = (s, x, y, w, c, align) => Art.textW(s, 1) <= w ? Art.text(s, x, y, c, align, 1) : Art.text(s, x, y + 4, c, align);
const kept = {}; // pictures that change once a month are drawn once and copied
function keep(slot, key, x, y, w, h, fn) {
  const W = Art.W, k = [key, x, y, w, h, W].join('|'); let q = kept[slot];
  if (!q || q.k !== k) { const b = new Uint8Array(W * Art.H); Art.into(b, () => { Art.clip(x, y, w, h); fn(); Art.clip(); }); q = kept[slot] = { k, b }; }
  const to = Art.buf; for (let j = y; j < y + h; j++) to.set(q.b.subarray(j * W + x, j * W + x + w), j * W + x);
}
const S1 = () => S.seed + '.' + S.month + '.' + S.trades;

// ---- The top strip: the numbers that matter, always there
function hud() {
  const W = Art.W, w = Sim.worth(S), g = Sim.goalNext(S), bw = 62;
  Art.rect(0, 0, W, HUD, C.plum1); Art.rect(0, HUD - 1, W, 1, C.ink);
  Art.text(usd(w), 6, 4, w < tune.warn_worth ? C.orange : C.yellow, 0, 1, C.ink);
  const cw = Art.text(`Cash ${usd(S.cash)}`, 6, 23, C.cream), d = A.dcash;
  if (d && A.wt < d.until && Math.round(d.v)) Art.text(signed(d.v), 11 + cw, 23, tone(d.v, true));
  Art.text(S.phase === 'done' ? 'Year 20, done' : when(S.month), W - 6, 4, C.cream, 2);
  if (!g) Art.text('All goals met', W - 6, 23, C.lime, 2);
  else {
    const f = Math.max(0, Math.min(1, (w - g.from) / (g.target - g.from)));
    Art.rect(W - 6 - bw, 14, bw, 6, C.ink); Art.rect(W - 5 - bw, 15, bw - 2, 4, C.plum); Art.rect(W - 5 - bw, 15, Math.round((bw - 2) * f), 4, C.amber);
    Art.text(`Goal ${round$(g.target)}`, W - 6, 23, C.grey3, 2);
  }
  if (S.phase === 'month') Art.rect(0, HUD - 2, Math.round(W * A.acc), 1, A.speed ? C.amber : C.mauve); // how much of the month has gone
  zone('worth', 0, 0, W, HUD, () => { if (A.screen === 'worth') return; sfx.tap(); go('worth'); });
}

// ---- The office screen
const secs = () => A.speed === FAST ? tune.fast_seconds : tune.month_seconds;
function office() {
  const W = Art.W, H = Art.H, y = H - BAR - CHIPS; hud();
  Art.rect(0, y, W, CHIPS + BAR, C.plum1); Art.rect(0, y, W, 1, C.ink); Art.rect(0, H - BAR, W, 1, C.ink);
  button('mute', W - 21, HUD + 4, 17, 17, muted ? ICON.mute : ICON.sound, 'plain', () => { setMuted(!muted); sfx.tap(); save(); });
  if (A.ghost) return placing();
  // your three biggest holdings
  const own = Sim.holdings(S).slice(0, 3), cw = Math.floor((W - 8 - 2 * (own.length - 1)) / (own.length || 1));
  if (!own.length) button('primary', 4, y + 2, W - 8, CHIPS - 3, S.trades ? 'Pick something to own' : 'Pick your first investment', 'go', () => { sfx.tap(); go('market', { tab: 0 }); });
  own.forEach((i, n) => {
    const x = 4 + n * (cw + 2), v = Sim.view(S, i), p = button('chip' + n, x, y + 2, cw, CHIPS - 3, '', 'plain', () => { sfx.tap(); openCo(i); });
    const sh = A.shake && A.shake.i === i && A.t < A.shake.until ? Math.round(Math.sin(A.t * 60)) : 0;
    Art.blit(Art.logo(v.key), x + 3, y + 5 + p); const wide = own.length < 3;
    Art.text(wide && Art.textW(v.name) < cw - 26 - (own.length === 1 ? 50 : 0) ? v.name : v.key, x + 22 + sh, y + 5 + p, C.ink);
    const g = signed(v.gain), t = i === BOND ? `Pays ${rate(v.pays)}` : own.length === 1 ? g + ' so far' : Art.textW(g) < cw - 24 ? g : pct(v.gain / v.cost); Art.text(t, x + 22 + sh, y + 14 + p, i === BOND ? C.wood1 : tone(v.gain)); // yours, not the share's
    if (own.length === 1) Art.text(usd(v.value), x + cw - 6, y + 5 + p, C.ink, 2);
  });
  // the bar: small keys get a full fingertip, the rest share what is left
  const by = H - BAR + 3, h = 27, s = Math.max(22, Math.ceil(44 / css)), rest = W - 8 - 8 - 2 * s, mk = Math.round(rest * 0.31), gr = Math.round(rest * 0.24), nx = rest - mk - gr;
  let x = 4; const put = (id, w, ...a) => { button(id, x, by, w, h, ...a); x += w + 2; };
  put('market', mk, 'Market', 'plain', () => { sfx.tap(); go('market'); });
  put('grow', gr, 'Grow', 'plain', () => { sfx.tap(); A.sheet = 'grow'; A.ask = false; });
  put('play', s, A.speed ? ICON.pause : ICON.play, A.speed ? 'plain' : 'on', () => setSpeed(A.speed ? 0 : 1));
  put('next', nx, 'Next month', 'go', () => { sfx.tap(); turn(); });
  put('fast', s, ICON.next, A.speed === FAST ? 'on' : 'plain', () => { A.seen.fast = true; A.tip = null; A.acc = 0; setSpeed(FAST); });
  banner();
  if (A.sheet) return;
  // one thing said at the bottom of the room: a tip, a hint, or what the clock is doing
  if (A.tip && A.t > A.tip.until) A.tip = null;
  const box = (a, b) => { const l = Art.wrap(b, W - 24), bh = 17 + l.length * 9, ty = y - bh - 3; panel(4, ty, W - 8, bh); Art.text(a, 11, ty + 5, C.red1); para(l, 11, ty + 15, C.ink); };
  const hand = (hx, hy) => Art.blit(ICON.hand, hx, hy + (calm ? 0 : Math.round(Math.abs(Math.sin(A.t * 4)) * 3)));
  if (A.speed === FAST) callout('Skipping ahead. Tap to stop.', W / 2, y - 18);
  else if (A.tip) box(A.tip.a, A.tip.b);
  else if (!A.speed) callout(own.length ? 'Paused' : 'Paused. Take your time.', W / 2, y - 18);
  else if (!S.trades && !S.month) { callout('Everything waits while you look', W / 2, y - 18); hand(W - 22, y + 9); }
  else if (S.month >= 3 && own.length && !A.seen.fast) { box('A quiet spell?', 'This key skips ahead until something happens. Any tap stops it.'); hand(W - 4 - (s >> 1) - 3, H - BAR + 17); }
}
function callout(s, x, y) { const w = Art.textW(s) + 10; x = Math.max(4, Math.min(Art.W - w - 4, Math.round(x - w / 2))); panel(x, y, w, 14, C.yellow, C.ink, C.white); Art.text(s, x + 5, y + 4, C.ink); }
const firstLine = s => { const k = s.indexOf('. '); return k > 0 ? s.slice(0, k + 1) : s; };
/** This month's talk, one line at a time. It says what happened or what people say, never what follows. */
function banner() {
  const e = A.banners[0]; if (!e || A.speed === FAST || A.sheet) return;
  const W = Art.W, w = W - 27, key = e.type === 'offer' ? 'SHOT' : e.i >= 0 && S.co[e.i] ? S.co[e.i].key : null, icon = e.type === 'div' ? ICON.letter : ICON.news, tx = key ? 26 : 20;
  let l = Art.wrap(e.text, w - tx - 3); if (l.length > 3 || e.type === 'offer') l = Art.wrap(firstLine(e.text), w - tx - 3).slice(0, 3);
  const h = Math.max(key ? 22 : 16, l.length * 9 + 6), y = HUD + 3;
  panel(3, y, w, h); if (key) Art.blit(Art.logo(key), 6, y + 3); else Art.blit(icon, 7, y + 4);
  para(l, 1 + tx, y + 4 + (l.length === 1 && key ? 4 : 0), C.ink);
  zone('banner', 3, y, w, h, () => {
    sfx.tap(); A.banners.shift(); A.bt = tune.banner_seconds;
    if (e.type === 'offer') go('market', { tab: 2 }); else if (e.i >= 0) openCo(e.i); else if (e.type !== 'div') A.sheet = 'news';
  });
}
function placing() {
  const W = Art.W, H = Art.H, g = A.ghost, y = H - BAR - CHIPS; g.ok = Sim.canPlace(S, g.x, g.y);
  const why = g.ok ? Sim.comfort({ ...S, desks: [...S.desks, { x: g.x, y: g.y }] }, S.desks.length).map(c => (c.d > 0 ? '+ ' : '- ') + c.text) : ['Drag it to a green spot on the floor.'];
  why.slice(0, 2).forEach((s, i) => Art.text(s, 7, y + 5 + i * 10, s[0] === '+' ? C.lime : s[0] === '-' ? C.orange : C.cream));
  callout('Where should the desk go?', W / 2, HUD + 4);
  zones = []; button('cancel', 4, H - BAR + 3, 60, 27, 'Cancel', 'plain', () => { A.ghost = null; sfx.tap(); });
  button('primary', 67, H - BAR + 3, W - 71, 27, `Place for ${usd(tune.desk_price)}`, g.ok ? 'go' : 'off', () => {
    if (!Sim.buyDesk(S, g.x, g.y)) return sfx.no();
    A.ghost = null; Office.redo(); sfx.place(); Office.visit('courier'); Office.react('boss', 'up', 'A new desk! Room for more clients.', 'desk', 3, true); events.push('desk'); save(true);
  });
}

// ---- Pages: the whole screen under the top strip
function page() { const W = Art.W; Art.rect(0, HUD, W, Art.H - HUD, C.plum1); hud(); }
function foot(label, extra) { // Back, and sometimes one more key
  const W = Art.W, y = Art.H - BAR + 3, w = extra ? Math.floor((W - 10) * 0.55) : W - 8;
  button('back', 4, y, w, 27, label, 'plain', () => { sfx.tap(); back(); }); if (extra) button(extra[0], 6 + w, y, W - 10 - w, 27, extra[1], extra[2], extra[3]);
}
const backTo = () => ({ office: 'Back to the office', market: 'Back', company: 'Back', worth: 'Back' })[A.back[A.back.length - 1] || 'office'];

function market() {
  const W = Art.W, H = Art.H; page();
  const a = Math.floor((W - 12) * 0.31), b = Math.floor((W - 12) * 0.36); let y = HUD + 3;
  [['Companies', 4, a], ['Fund & more', 6 + a, b], ['Long shots', 8 + a + b, W - 12 - a - b]].forEach(([s, x, w], k) => button('tab' + k, x, y, w, 22, s, A.tab === k ? 'plain' : 'dark', () => { A.tab = k; A.note = null; sfx.tap(); }));
  y += 25; const end = H - BAR; [companies, funds, shots][A.tab](y, end);
  foot('Back to the office', ['news', 'News', 'plain', () => { sfx.tap(); A.sheet = 'news'; A.page = 0; }]);
}
function companies(y, end) {
  const W = Art.W, w = Math.floor((W - 10) / 2), room = end - y; let gap = 1, h = Math.min(60, Math.floor((room + gap - 1) / 6) - gap);
  if (room - 6 * (h + gap) >= 13) { Art.text('Price now, and the change over a year', W / 2, y, C.grey3, 1); y += 11; } h = Math.min(60, Math.floor((end - y) / 6) - gap);
  for (let i = 0; i < 12; i++) {
    const x = 4 + (i % 2) * (w + 2), cy = y + (i >> 1) * (h + gap), v = Sim.view(S, i), off = shut(i), f = Sim.COMPANIES[v.key];
    const p = button('cell' + i, x, cy, w, h, '', off ? 'dark' : 'plain', () => { sfx.tap(); openCo(i); }), top = cy + p + Math.max(4, (h - (h >= 50 ? 44 : 34)) >> 1), r = x + w - 5;
    if (!off) Art.blit(Art.logo(v.key), x + 4, top); else { Art.rect(x + 4, top, 16, 16, C.plum1); Art.line(x + 7, top + 3, x + 16, top + 12, C.mauve); Art.line(x + 16, top + 3, x + 7, top + 12, C.mauve); }
    Art.text(v.key, x + 23, top, off ? C.grey3 : C.ink);
    if (off) { Art.text('Closed', r, top, C.cream, 2); Art.text(v.industry, x + 5, top + 20, C.grey3); continue; }
    Art.text(price(v.p), r, top, C.ink, 2);
    if (v.year === null) Art.text('New here', r, top + 10, C.wood1, 2); else Art.text(arrow(v.year), r, top + 10, tone(v.year), 2);
    const n = h >= 50 ? 32 : 20; if (h >= 50) Art.text(f.short, x + 5, top + 21, C.ink); Art.text(v.industry, x + 5, top + n, C.wood1);
    if (v.shares) { const s = usd(v.value); Art.text(s, r, top + n, C.wood0, 2); Art.blit(ICON.coin, r - Art.textW(s) - 9, top + n); }
  }
}
function funds(y, end) {
  const W = Art.W, room = end - y - 3 * 46, sp = Math.min(6, Math.max(1, Math.floor((room - 84) / 5)));
  for (let i = FUND; i <= BOND; i++) {
    const v = Sim.view(S, i), l = Art.wrap(v.about, W - 20), p = button('asset' + i, 4, y, W - 8, 45, '', 'plain', () => { sfx.tap(); openCo(i); });
    Art.blit(Art.logo(v.key), 8, y + 4 + p); Art.text(v.name, 28, y + 4 + p, C.ink); Art.text('$' + price(v.p), W - 10, y + 4 + p, C.ink, 2);
    Art.text(i === BOND ? `Pays ${rate(v.pays)} a year` : arrow(v.year || 0) + ' in a year', W - 10, y + 14 + p, i === BOND ? C.wood1 : tone(v.year || 0), 2);
    if (v.shares) { Art.blit(ICON.coin, 28, y + 14 + p); Art.text(usd(v.value), 37, y + 14 + p, C.wood0); }
    para(l.slice(0, 2), 9, y + 24 + p, C.wood1); y += 46 + (room > 100 ? 2 : 0);
  }
  y += sp + 1;
  button('reinvest', 4, y, W - 8, 24, '', 'dark', () => { Sim.setReinvest(S, !S.reinvest); sfx.tap(); save(true); });
  Art.text('Put dividends back to work', 10, y + 8, C.cream); toggle(W - 34, y + 6, S.reinvest); y += 27 + sp;
  Art.text(`Cash ${usd(S.cash)} earns ${rate(tune.cash_rate)} a year.`, 6, y, C.cream); y += 10 + sp;
  const share = Sim.worth(S) > 0 ? Sim.invested(S) / Sim.worth(S) : 0;
  para(Art.wrap(`Clients pay you ${usd(Sim.feeNow(S))} a month. They only pay for the part of your own money that is invested, now ${Math.round(share * 100)}%.`, W - 12), 6, y, C.sky);
}
const toggle = (x, y, on) => { Art.rect(x, y, 24, 11, C.ink); Art.rect(x + 1, y + 1, 22, 9, on ? C.green : C.grey1); Art.rect(x + (on ? 13 : 2), y + 2, 9, 7, C.white); Art.text(on ? 'On' : 'Off', x - 4, y + 2, on ? C.lime : C.grey3, 2); };
function shots(y, end) {
  const W = Art.W, max = Sim.maxVenture(S);
  y = para(Art.wrap('Tiny new firms. Most sink. A few pay ten times. Your money is locked for a few years.', W - 12), 6, y + 1, C.cream) + 3;
  S.offers.forEach((o, k) => {
    if (!o) { panel(4, y, W - 8, 53, C.plum, C.ink, C.mauve); Art.text('You are in. Someone else will ask later.', W / 2, y + 23, C.grey3, 1); y += 55; return; }
    panel(4, y, W - 8, 53); Art.blit(Art.logo('SHOT'), 8, y + 5); Art.text(o.name, 29, y + 5, C.ink); Art.text('Until ' + MON[o.until % 12], W - 10, y + 5, C.wood1, 2);
    const l = Art.wrap(o.text, W - 95); para(l.slice(0, 4), l.length > 3 ? 29 : 29, y + 15, C.wood1);
    button('offer' + k, W - 60, y + 24, 51, 23, max >= 1 ? 'Put in' : S.cash < 1 ? 'No cash' : 'Enough', max >= 1 ? 'go' : 'off', () => { if (max < 1) return sfx.no(); sfx.tap(); A.k = k; A.sheet = 'shot'; }); y += 55;
  });
  y += 2; if (A.note) { Art.text(A.note.text, 6, y, A.note.c); y += 12; }
  const v = S.ventures.slice().reverse(), all = v.reduce((a, q) => a + q.put, 0); if (!v.length) { Art.text('You have no long shots out yet.', 6, y, C.grey3); return; }
  y = pair('Still out there', usd(all) + ' put in', 6, y, W - 12, C.yellow); const fit = Math.floor((end - y - 2) / 10), n = v.length > fit ? fit - 1 : v.length;
  v.slice(0, n).forEach(q => { Art.text(q.name, 6, y, C.cream); Art.text(`${usd(q.put)}, ${when(q.month)}`, W - 6, y, C.sky, 2); y += 10; });
  if (n < v.length) Art.text(`and ${v.length - n} more`, 6, y, C.grey3);
}

// ---- One company, the fund, gold or bonds
function company() {
  const W = Art.W, H = Art.H, i = A.sel, v = Sim.view(S, i), off = shut(i), firm = i < FUND && !off; page();
  let y = HUD + 3; const step = d => () => { A.sel = (A.sel + d + 15) % 15; A.note = null; A.face = 0; sfx.tap(); };
  Art.blit(Art.logo(v.key), 5, y + 2); Art.text(v.name, 25, y + 2, C.cream); Art.text(i < FUND ? `${v.key}, ${v.industry.toLowerCase()}` : v.key, 25, y + 11, C.grey3);
  button('prev', W - 48, y, 21, 21, LEFT, 'plain', step(-1)); button('nextco', W - 25, y, 21, 21, ICON.play, 'plain', step(1)); y += 24;
  const sh = A.shake && A.shake.i === i && A.t < A.shake.until ? Math.round(Math.sin(A.t * 60) * 2) : 0;
  Art.rect(W - 54, y - 1, 50, 34, C.ink); Art.blit(Art.product(v.key), W - 53, y);
  if (off) { Art.text('Closed', 6, y, C.orange, 0, 1); Art.text('Its shares are worth nothing.', 6, y + 20, C.cream); }
  else {
    Art.text('$' + price(v.p), 6 + sh, y, C.white, 0, 1);
    if (i === BOND) Art.text('The price stays the same', 6, y + 19, C.cream);
    else { Art.text(arrow(v.month) + ' this month', 6, y + 17, tone(v.month, true)); Art.text(v.year === null ? 'New on the market' : arrow(v.year) + ' in a year', 6, y + 26, v.year === null ? C.sky : tone(v.year, true)); }
  }
  y += 36;
  // from the bottom up; spare height goes to the chart, the bars and a longer story
  const spare = H - 332, faces = [], bY = H - BAR - 30, oY = bY - 21, tall = Math.min(24, Math.floor(spare * 0.2));
  if (v.hunch) faces.push(['Odette has a hunch', `"${v.hunch}"`]);
  if (v.story && firm) { const ago = S.month - v.story.month; faces.push([ago < 1 ? 'Talk this month' : ago < 1.5 ? 'Talk last month' : ago > 24 ? 'Old talk' : `Talk, ${ago} months ago`, v.story.text]); }
  faces.push(off ? ['Gone', `${v.name} has shut. Another ${v.industry.toLowerCase()} firm may take its place one day.`] : ['What it is', v.about]);
  const f = faces[A.face % faces.length], lines = Art.wrap(f[1], W - 20), sH = 12 + 3 * 9 + 3, sY = oY - sH - 3, iH = firm ? 38 + tall : i < FUND ? 0 : 13, iY = sY - iH - 2;
  graph(4, y, W - 8, iY - y - 3, i, v);
  if (firm) { bars(4, iY, 92, iH, v); const x = 101, tw = W - x - 4; let q = iY; Art.text(Art.textW(paysText(v)) <= tw ? paysText(v) : paysText(v).replace(' a year', ''), x, q, v.lastPaid > 0 ? C.lime : C.grey3); q += 10; if (v.owes) para(Art.wrap(v.owes, tw).slice(0, 4), x, q, C.sky); }
  else if (i >= FUND) Art.text(v.lastPaid > 0 ? `${paysText(v)}, ${i === BOND ? 'monthly' : 'in four parts'}.` : 'Pays nothing while you hold it.', 6, iY + 2, v.lastPaid > 0 ? C.lime : C.grey3);
  panel(4, sY, W - 8, sH); Art.text(f[0], 10, sY + 3, C.red1); para(lines.slice(0, 3), 10, sY + 13, C.ink);
  if (faces.length > 1) { Art.text(`${A.face % faces.length + 1} of ${faces.length}`, W - 10, sY + 3, C.wood1, 2); zone('story', 4, sY, W - 8, sH, () => { A.face++; sfx.tap(); }); }
  // what you own
  if (v.shares) {
    const g = signed(v.gain), a = [`You own ${pieces(v.shares)}, worth ${usd(v.value)}`, `You own ${usd(v.value)} of it`].find(s => Art.textW(s) + Art.textW(g) < W - 20); Art.text(a, 6, oY, C.cream); if (i !== BOND || Math.abs(v.gain) >= 1) Art.text(g, W - 6, oY, tone(v.gain, true), 2);
    const tax = !A.seen.tax || i === BOND ? '' : v.monthsToLow ? ` Tax drops in ${v.monthsToLow}.` : ' Lower tax now.';
    if (!A.note) Art.text(v.held ? `Held ${months(v.held)}.${tax}` : `Bought this month.${tax}`, 6, oY + 10, C.grey3);
  } else if (!off) { Art.text('You own none', 6, oY, C.cream); if (!A.note) Art.text(`Cash to spend: ${usd(S.cash)}`, 6, oY + 10, C.grey3); }
  if (A.note) Art.text(A.note.text, 6, oY + 10, A.note.c);
  const can = !off && S.cash >= 1 && S.phase === 'month', has = v.shares > 0 && !off && S.phase === 'month', w = Math.floor((W - 10) / 2);
  button('buy', 4, bY, w, 27, off ? 'Closed' : can ? 'Buy' : 'No cash to buy', can ? 'go' : 'off', () => { if (!can) return sfx.no(); sfx.tap(); A.sheet = 'buy'; });
  button('sell', 6 + w, bY, W - 10 - w, 27, has ? 'Sell' : 'None to sell', has ? 'stop' : 'off', () => { if (!has) return sfx.no(); sfx.tap(); A.sheet = 'sell'; });
  foot('Back', S.phase === 'month' ? ['next', 'Next month', 'plain', () => { sfx.tap(); turn(); }] : null);
}
const RANGES = [['1 year', 12], ['5 years', 60], ['All', 1e4]];
function plotLine(d, X, Y, c, fill, floor) {
  if (fill !== undefined) for (let k = 1; k < d.length; k++) { const a = X(k - 1), b = X(k), p = Y(d[k - 1]), q = Y(d[k]); for (let u = a; u <= b; u++) { const v = Math.round(p + (q - p) * (b === a ? 1 : (u - a) / (b - a))); for (let z = v + 2; z < floor; z++) if (z < v + 14 || (u + z) % 2) Art.px(u, z, fill); } }
  for (let k = 1; k < d.length; k++) for (const o of [0, 1]) Art.line(X(k - 1), Y(d[k - 1]) + o, X(k), Y(d[k]) + o, c);
}
function frameBox(x, y, w, h) { Art.rect(x, y, w, h, C.ink); Art.rect(x + 1, y + 1, w - 2, h - 2, C.navy); for (let g = 1; g < 4; g++) for (let q = x + 3; q < x + w - 3; q += 4) Art.px(q, y + Math.round(h * g / 4), C.blue); }
function graph(x, y, w, h, i, v) {
  const [name, n] = RANGES[A.range];
  keep('graph', [S1(), i, A.range].join(), x, y, w, h, () => {
    frameBox(x, y, w, h); let d = v.hist; if (shut(i)) d = d.slice(0, d.length - Math.max(0, d.length - d.findIndex(p => !(p > 0)) - 1)); d = d.slice(-n - 1); if (d.length < 2) d = [d[0] || 0, d[0] || 0];
    let lo = Math.min(...d), hi = Math.max(...d), avg = v.shares ? v.cost / v.shares : 0; const span = Math.max(hi - lo, hi * 0.02), near = avg && i !== BOND && avg > lo - span * 0.6 && avg < hi + span * 0.6;
    if (near) { lo = Math.min(lo, avg); hi = Math.max(hi, avg); } const top = hi, low = lo, pad = Math.max((hi - lo) * 0.1, hi * 0.01); lo -= pad; hi += pad;
    const X = k => x + 3 + Math.round(k / (d.length - 1) * (w - 7)), Y = p => y + h - 4 - Math.round((p - lo) / (hi - lo) * (h - 17)), up = d[d.length - 1] >= d[0];
    plotLine(d, X, Y, up ? C.lime : C.orange, up ? C.teal1 : C.red1, y + h - 1);
    const s0 = d.length - 1 - S.month; if (s0 > 2 && s0 < d.length - 1 && !shut(i)) for (let q = y + 13; q < y + h - 2; q += 4) Art.rect(X(s0), q, 1, 2, C.grey3); // where you came in
    if (near) { const cy = Y(avg); for (let q = x + 3; q < x + w - 3; q += 4) Art.rect(q, cy, 2, 1, C.yellow); label('Paid', x + w - 5, cy > y + 24 ? cy - 9 : cy + 3, C.yellow, 2); }
    const ex = X(d.length - 1), ey = Y(d[d.length - 1]); Art.rect(ex - 1, ey - 1, 3, 4, C.white);
    if (i === BOND) return; label(price(top), x + 4, y + 3, C.pale); label(price(low), x + 4, y + h - 10, C.pale);
  });
  const tw = Art.textW(name) + 10, p = down && down.id === 'chart'; Art.rect(x + w - tw - 2, y + 2, tw, 11, C.ink); Art.rect(x + w - tw - 1, y + 3, tw - 2, 9, p ? C.amber : C.plum); Art.text(name, x + w - 2 - tw / 2, y + 4, p ? C.ink : C.cream, 1);
  zone('chart', x, y, w, h, () => { A.range = (A.range + 1) % 3; sfx.tap(); });
}
const label = (s, x, y, c, align = 0) => { for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) Art.text(s, x + a, y + b, C.navy, align); Art.text(s, x, y, c, align); };
const eps = v => v >= 1000 ? price(v) : v.toFixed(2);
function bars(x, y, w, h, v) {
  Art.text('Earned a share', x + 2, y, C.cream); const b = v.bars, bw = 13, base = y + h - 9, room = h - 20, hi = Math.max(...b.map(q => q.eps), 1e-9);
  if (!b.length) { Art.text('No reports yet', x + 2, y + 14, C.grey3); return; }
  b.forEach((q, k) => { const bx = x + 2 + k * (bw + 2), t = Math.max(1, Math.round(q.eps / hi * room)), last = k === b.length - 1; Art.rect(bx, base - t, bw, t, last ? C.amber : C.steel); Art.rect(bx, base - t, bw, 1, last ? C.yellow : C.sky);
    if (q.corrected) for (let z = base - t + 2; z < base; z += 3) Art.rect(bx + 1, z, bw - 2, 1, C.navy);
    Art.text(q.year > 0 ? q.year : '*', bx + bw / 2, base + 2, last ? C.amber : C.steel, 1); });
  Art.rect(x + 1, base, w - 2, 1, C.mauve); zone('bars', x, y, w, h, () => { sfx.tap(); A.sheet = 'earned'; });
}

// ---- What the firm is worth, and you against the fund
let report = null; const yearNow = () => { const k = S1() + S.phase; if (!report || report.k !== k) report = { k, r: Sim.yearReport(S) }; return report.r; };
function worth() {
  const W = Art.W, H = Art.H, R = yearNow(); page(); let y = HUD + 4; const spare = H - 332, h1 = 62 + Math.floor(spare * 0.46), h2 = 62 + Math.floor(spare * 0.46), k = S1();
  Art.text('What you are worth', 6, y, C.cream); Art.text('Best ' + usd(S.best), W - 6, y, C.grey3, 2); y += 10;
  keep('worth', k, 4, y, W - 8, h1, () => { const d = S.worthLog.length > 1 ? S.worthLog : [S.worthLog[0], S.worthLog[0]], x = 4, w = W - 8; frameBox(x, y, w, h1); let lo = Math.min(...d), hi = Math.max(...d); const a = lo, b = hi, pad = Math.max((hi - lo) * 0.1, hi * 0.02); lo -= pad; hi += pad;
    const X = n => x + 3 + Math.round(n / (d.length - 1) * (w - 7)), Y = p => y + h1 - 4 - Math.round((p - lo) / (hi - lo) * (h1 - 15)); plotLine(d, X, Y, C.amber, C.wood1, y + h1 - 1); if (b > a) { label(usd(b), x + 4, y + 3, C.pale); label(usd(a), x + 4, y + h1 - 10, C.pale); } });
  y += h1 + 4; Art.text('Your investing against the fund', 6, y, C.cream); y += 10;
  keep('vs', k, 4, y, W - 8, h2, () => { const u = S.youLog, f = S.fundLog, x = 4, w = W - 8; frameBox(x, y, w, h2); if (u.length < 2) { Art.text('Two lines start here next month', W / 2, y + (h2 >> 1) - 3, C.sky, 1); return; }
    const tw = Art.textW('Fund') + 6; let lo = Math.min(...u, ...f), hi = Math.max(...u, ...f); const pad = Math.max((hi - lo) * 0.1, 0.01); lo -= pad; hi += pad; const X = n => x + 3 + Math.round(n / (u.length - 1) * (w - 7 - tw)), Y = p => y + h2 - 5 - Math.round((p - lo) / (hi - lo) * (h2 - 11));
    plotLine(f, X, Y, C.sky); plotLine(u, X, Y, C.yellow); let a = Y(u[u.length - 1]) - 3, b = Y(f[f.length - 1]) - 3; if (Math.abs(a - b) < 9) { const m = Math.max(y + 7, Math.min(y + h2 - 14, (a + b) / 2)), s = a <= b ? 1 : -1; a = Math.round(m - 4.5 * s); b = Math.round(m + 4.5 * s); }
    const fitY = q => Math.max(y + 2, Math.min(y + h2 - 9, q)); Art.text('You', x + w - tw, fitY(a), C.yellow); Art.text('Fund', x + w - tw, fitY(b), C.sky); });
  y += h2 + 4; const yr = yearly;
  if (S.month < 12) { Art.text('Yearly averages come after one year.', 6, y, C.grey3); y += 20; }
  else { pair('You, on average', pct(yr(S.youLog)) + ' a year', 6, y, W - 12, C.yellow); pair('The fund', pct(yr(S.fundLog)) + ' a year', 6, y + 10, W - 12, C.sky); y += 20; }
  y += 3; const gw = Math.floor((W - 14) / 4); [tune.goal_1, tune.goal_2, tune.goal_3, tune.goal_4].forEach((g, n) => { const x = 4 + n * (gw + 2), on = S.goals[n]; panel(x, y, gw, 25, on ? C.teal1 : C.plum, C.ink, on ? C.teal : C.mauve); Art.text(round$(g), x + gw / 2, y + 4, on ? C.yellow : C.cream, 1); if (on) Art.blit(ICON.up, x + (gw >> 1) - 3, y + 14); else Art.text('to go', x + gw / 2, y + 14, C.grey3, 1); });
  y += 29; Art.text(`In year ${R.year}`, 6, y, C.grey3); y += 10;
  pair(R.best ? `Best: ${R.best.name}` : 'Best: nothing gained', R.best ? signed(R.best.gain) : '', 6, y, W - 12, C.cream, C.lime); pair(R.worst ? `Worst: ${R.worst.name}` : 'Worst: nothing lost', R.worst ? signed(R.worst.gain) : '', 6, y + 10, W - 12, C.cream, C.orange);
  if (S.phase === 'month') foot(backTo()); else button('back', 4, H - BAR + 3, W - 8, 27, 'Back', 'plain', () => { sfx.tap(); A.screen = 'office'; A.back = []; A.sheet = 'end'; });
}

// ---- Sheets: small windows over the screen. The clock always waits for them.
function sheet(h, title, sub, dark) { // returns [x, y, w] of the space inside
  const W = Art.W, H = Art.H, w = W - 8, y = Math.max(HUD + 2, H - h - 5);
  zones = []; panel(4, y, w, h, dark ? C.plum1 : C.cream, C.ink, dark ? C.plum : C.white); Art.rect(5, y + h - 2, w - 2, 1, dark ? C.ink : C.tan);
  title2(title, W / 2, y + 7, w - 12, dark ? C.yellow : C.ink, 1); Art.rect(10, y + 24, W - 20, 1, dark ? C.mauve : C.ink); if (sub) Art.text(sub, W / 2, y + 28, dark ? C.grey3 : C.wood1, 1);
  return [11, y + (sub ? 40 : 30), W - 22];
}
const close = () => { A.sheet = null; A.ask = false; sfx.tap(); };
/** A sheet of one paragraph, some rows of figures and one or two buttons. */
function message(m) {
  const W = Art.W, tx = m.logo ? 32 : 11, l = Art.wrap(m.body, W - 11 - tx), f = m.foot ? Art.wrap(m.foot, W - 22) : [], bh = Math.max(l.length * 9, m.logo ? 17 : 0);
  let [x, y, w] = sheet(30 + bh + 6 + m.rows.length * 11 + (f.length ? f.length * 9 + 4 : 0) + 36, m.title, '', m.dark);
  if (m.logo) Art.blit(Art.logo(m.logo), x, y); para(l, tx, y, m.dark ? C.cream : C.ink); y += bh + 5;
  m.rows.forEach(([a, b, c]) => { y = pair(a, b, x, y, w, m.dark ? C.grey3 : C.wood1, c === undefined ? (m.dark ? C.yellow : C.ink) : c); });
  if (f.length) y = para(f, x, y + 1, m.dark ? C.sky : C.blue) + 3;
  y += 3; if (m.other) { const a = Math.floor((w - 2) / 2); button(m.other[0], 10, y, a, 27, m.other[1], 'plain', m.other[2]); button('primary', 12 + a, y, W - 22 - a, 27, m.main[0], 'go', m.main[1]); } else button('primary', 10, y, W - 20, 27, m.main[0], 'go', m.main[1]);
}
function stop() {
  const e = A.ev, on = ['Carry on', () => carry()], see = i => ['see', 'See company', () => carry(() => openCo(i))], mv = i => S.prev[i] > 0 ? S.p[i] / S.prev[i] - 1 : 0, has = i => S.lots[i].length > 0;
  const own = i => Sim.view(S, i), m = { title: '', body: e.text, rows: [], main: on, dark: false };
  if (e.type === 'crash') {
    const ch = Sim.holdings(S).reduce((a, i) => { const q = own(i).value; return a + q - q / (1 + mv(i)); }, 0);
    Object.assign(m, { title: 'Market crash', dark: true, rows: [['The fund this month', pct(e.move), C.orange], ['What you own', signed(ch), tone(ch, true)], ['Your cash', usd(S.cash)]], foot: ch < -1 ? 'Hold on, sell, or buy while it is cheap?' : 'Stay in cash, or buy while it is cheap?', other: ['see', 'See market', () => carry(() => go('market', { tab: 0 }))] });
  } else if (e.type === 'jump') Object.assign(m, { title: `${short(S, e.i)} ${mv(e.i) < 0 ? 'fell' : 'rose'} ${size(mv(e.i))}`, logo: S.co[e.i].key, rows: has(e.i) ? [['Yours is now worth', usd(own(e.i).value)], ['Since you bought', signed(own(e.i).gain), tone(own(e.i).gain)]] : [], other: see(e.i) });
  else if (e.type === 'wave') { const a = [e.sector * 2, e.sector * 2 + 1].filter(i => !shut(i)); Object.assign(m, { title: `${Sim.INDUSTRIES[e.sector]} news`, rows: a.map(i => [short(S, i) + (has(i) ? ', yours' : ''), pct(mv(i)), tone(mv(i))]), other: see(a.find(has) ?? a[0]) }); }
  else if (e.type === 'bust') Object.assign(m, { title: 'Closed for good', dark: true, rows: [['You lost', usd(-e.amount), C.orange]], foot: 'The loss lowers tax on later gains.' });
  else if (e.type === 'venture') { const w = e.amount > e.put; Object.assign(m, { title: w ? 'It came in!' : e.amount < 1 ? 'Lost at sea' : 'Back in port', logo: 'SHOT', rows: [['You put in', usd(e.put)], ['You get', usd(e.amount), tone(e.amount - e.put)]] }); }
  else if (e.type === 'forced') Object.assign(m, { title: 'Short of cash', rows: [['Bills each month', usd(Sim.billsNow(S))], ['Clients pay you', usd(Sim.feeNow(S))]], foot: 'A little cash on hand keeps this from happening.' });
  else if (e.type === 'warn') Object.assign(m, { title: 'Careful', dark: true, rows: [['You are worth', usd(Sim.worth(S))], ['The firm needs', usd(tune.floor_worth)]] });
  else if (e.type === 'goal') { const g = Sim.goalNext(S); Object.assign(m, { title: `${round$(e.amount)}!`, body: `The firm is worth ${round$(e.amount)}. ${e.n < 2 ? 'A plaque goes up on the wall.' : 'Not many get this far.'}`, rows: [['It took', months(S.month)], ['Next goal', g ? round$(g.target) : 'none left']] }); }
  else if (e.type === 'firstdiv') {
    const W = Art.W, l = Art.wrap(`Your first dividend: ${usd(e.amount)} after tax. Some companies share what they earn, every three months, for as long as you hold them.`, W - 22), n = Art.wrap(S.reinvest ? 'On: it buys more of the same, for free.' : 'Off: it lands in your cash.', W - 22); let [x, y, w] = sheet(30 + l.length * 9 + 5 + 27 + n.length * 9 + 5 + 34, 'Money in the post');
    y = para(l, x, y, C.ink) + 5; button('reinvest', 10, y, W - 20, 24, '', 'dark', () => { Sim.setReinvest(S, !S.reinvest); sfx.tap(); }); Art.text('Put dividends back to work', 16, y + 8, C.cream); toggle(W - 40, y + 6, S.reinvest); y += 28; y = para(n, x, y, C.wood1) + 5; button('primary', 10, y, W - 20, 27, 'Carry on', 'go', () => carry()); return;
  }
  message(m);
}
function year() {
  const W = Art.W, R = (A.ev && A.ev.report) || yearNow(), avail = Art.H - HUD - 7, base = 30 + 13 + 23 + 26 + 24 + 5 + 34; let why = R.why.map(s => Art.wrap(s, W - 22));
  while (why.length > 1 && base + why.reduce((a, l) => a + l.length * 9 + 3, 0) > avail) why.pop();
  let [x, y, w] = sheet(base + why.reduce((a, l) => a + l.length * 9 + 3, 0), `Year ${R.year}`); const half = (w >> 1) - 4, x2 = x + half + 8;
  pair(`${usd(R.worthFrom)} to ${usd(R.worth)}`, signed(R.worth - R.worthFrom), x, y, w, C.ink, tone(R.worth - R.worthFrom)); y += 13;
  Art.rect(x - 1, y - 1, half + 2, 20, C.tan); Art.rect(x2 - 1, y - 1, half + 2, 20, C.tan); Art.text('You', x + 3, y + 6, C.ink); Art.text(pct(R.you), x + half - 2, y + 6, tone(R.you), 2); Art.text('The fund', x2 + 3, y + 6, C.ink); Art.text(pct(R.fund), x2 + half - 2, y + 6, tone(R.fund), 2); y += 23;
  pair('Dividends', usd(R.dividends), x, y, half, C.wood1, C.ink); pair('Clients', usd(R.fees), x2, y, half, C.wood1, C.ink); pair('Bills', usd(-R.bills), x, y + 11, half, C.wood1, C.ink); pair('Tax', usd(-R.tax), x2, y + 11, half, C.wood1, C.ink); y += 24; Art.rect(x, y, w, 1, C.tan); y += 4;
  pair(R.best ? `Best: ${R.best.name}` : 'Best: nothing gained', R.best ? signed(R.best.gain) : '', x, y, w, C.wood1, C.teal1); pair(R.worst ? `Worst: ${R.worst.name}` : 'Worst: nothing lost', R.worst ? signed(R.worst.gain) : '', x, y + 11, w, C.wood1, C.red1); y += 24;
  why.forEach(l => { y = para(l, x, y, C.ink) + 3; }); y += 1; button('primary', 10, y, W - 20, 27, 'Carry on', 'go', () => carry());
}
function buySheet() {
  const W = Art.W, i = A.sel, c = S.cash, u = Math.floor(c), fixed = [50, 100, 250, 1000, 2500, 10000, 25000, 100000, 1e6, 5e6].filter(d => d < c * 0.95 && d !== Math.round(c / 4) && d !== Math.round(c / 2)).slice(-3), f = i === BOND ? 'No fee.' : `Fee ${rate(tune.trade_fee)}.`;
  const warn = c >= 1 && Sim.billsNow(S) > Sim.feeNow(S) ? 'Keep some cash back for the bills.' : '';
  let [x, y, w] = sheet(40 + 32 + (fixed.length ? 32 : 0) + (warn ? 11 : 0) + 34, `Buy ${short(S, i)}`, `Cash ${usd(c)}. ${f} Price $${price(S.p[i])}.`); const b = Math.floor((w - 2) / 3), key = (n, k, l, s, d, look) => button('buy' + n, 10 + k * (b + 2), y, b, 29, l, look, () => doBuy(d), s);
  [[0.25, 'A quarter'], [0.5, 'Half'], [1, 'All']].forEach(([q, l], k) => key(k, k, l, usd(c * q), k === 2 ? c : c * q, 'go')); y += 32;
  if (fixed.length) { fixed.forEach((d, k) => key(3 + k, k, usd(d), part(Sim.quoteBuy(S, i, d).shares), d, 'plain')); y += 32; }
  if (warn) { Art.text(warn, W / 2, y, C.wood1, 1); y += 11; } button('cancel', 10, y, W - 20, 27, 'Cancel', 'plain', close);
}
function sellSheet() {
  const W = Art.W, i = A.sel, v = Sim.view(S, i), a = Sim.quoteSell(S, i, 0.5), b = Sim.quoteSell(S, i, 1), gain = b.gain > 0 && i !== BOND, note = [];
  if (!A.seen.tax && gain) note.push(`You pay tax on a gain when you sell: ${Math.round(tune.tax_short * 100)}% if you held for less than a year, ${Math.round(tune.tax_long * 100)}% after that.`);
  if (b.gain < 0) note.push('Selling at a loss. It lowers tax on later gains.'); else if (gain && b.tax < 0.5) note.push('No tax: old losses cover it.');
  else if (gain) note.push(`All: tax ${usd(b.tax)} now.${b.monthsToLow && b.taxLater < b.tax - 0.5 ? ` In ${months(b.monthsToLow)}: ${usd(b.taxLater)}, at this price.` : ''}`);
  const l = note.map(s => Art.wrap(s, W - 22)), nh = l.reduce((q, r) => q + r.length * 9 + 3, 0); let [x, y, w] = sheet(40 + nh + 34 + 34, `Sell ${short(S, i)}`, `Worth ${usd(v.value)}, ${signed(v.gain)} so far.`);
  l.forEach(r => { y = para(r, x, y, C.ink) + 3; }); const k = Math.floor((w - 2) / 2);
  button('sell0', 10, y, k, 31, 'Sell half', 'plain', () => doSell(0.5), `You get ${usd(a.get)}`); button('sell1', 12 + k, y, W - 22 - k, 31, 'Sell all', 'stop', () => doSell(1), `You get ${usd(b.get)}`); y += 34;
  button('cancel', 10, y, W - 20, 27, 'Cancel', 'plain', close);
}
function shotSheet() {
  const W = Art.W, o = S.offers[A.k], max = Sim.maxVenture(S); if (!o) { A.sheet = null; return; } const l = Art.wrap(o.text, W - 43), n = Art.wrap(`You can put in up to ${usd(max)}. It is locked for a few years, and most of these sink.`, W - 22);
  let [x, y, w] = sheet(30 + Math.max(18, l.length * 9) + 4 + n.length * 9 + 4 + 32 + 34, o.name); Art.blit(Art.logo('SHOT'), x, y); para(l, 32, y, C.wood1); y += Math.max(18, l.length * 9) + 4; y = para(n, x, y, C.ink) + 4;
  const b = Math.floor((w - 2) / 3); [[0.25, 'A little'], [0.5, 'Half'], [1, 'The most']].forEach(([q, s], k) => { const d = Math.max(1, Math.floor(max * q)); button('put' + k, 10 + k * (b + 2), y, b, 29, s, 'go', () => doShot(d), usd(d)); }); y += 32;
  button('cancel', 10, y, W - 20, 27, 'Cancel', 'plain', close);
}
function news() {
  const W = Art.W, avail = Art.H - HUD - 7 - 30 - 34, rows = S.news.map(n => ({ n, l: Art.wrap(n.text, W - 45) })), pages = [[]]; let used = 0;
  for (const r of rows) { r.h = Math.max(18, r.l.length * 9 + 10) + 3; if (used + r.h > avail) { pages.push([]); used = 0; } pages[pages.length - 1].push(r); used += r.h; }
  const p = pages[A.page % pages.length], tall = Math.max(...pages.map(q => q.reduce((a, r) => a + r.h, 0)), 18); let [x, y] = sheet(30 + tall + 34, 'The news'); const by = y + tall;
  if (!p.length) Art.text('Nothing in the papers yet.', x, y + 4, C.wood1);
  for (const { n, l, h } of p) { const i = n.i, stock = i !== null && i !== undefined && i >= 0; if (stock) Art.blit(Art.logo(S.co[i].key), x, y); else Art.blit(ICON.news, x + 3, y + 4); Art.text(`${stock ? S.co[i].key : n.sector !== null && n.sector !== undefined ? Sim.INDUSTRIES[n.sector] : 'Everything'}, ${n.month === S.month ? 'this month' : n.month > 0 ? when(n.month) : 'before you came'}`, 32, y, C.red1); para(l, 32, y + 9, C.ink); y += h; }
  if (pages.length > 1) { button('older', 10, by, 76, 27, `Page ${A.page % pages.length + 1} of ${pages.length}`, 'plain', () => { A.page++; sfx.tap(); }); button('primary', 88, by, W - 98, 27, 'Done', 'go', close); } else button('primary', 10, by, W - 20, 27, 'Done', 'go', close);
}
function earned() {
  const v = Sim.view(S, A.sel), W = Art.W, l = Art.wrap('What the firm earned for each share, year by year. The figures come half a year late, and some are put right a year later.', W - 22);
  let [x, y, w] = sheet(30 + l.length * 9 + 5 + v.bars.length * 11 + 36, 'Earned a share'); y = para(l, x, y, C.ink) + 5;
  v.bars.slice().reverse().forEach((b, k) => { const yr = b.year > 0 ? `Year ${b.year}` : b.year === 0 ? 'The year before you' : `${1 - b.year} years before you`; y = pair(yr + (b.corrected ? ', put right' : k ? '' : ', newest'), '$' + eps(b.eps), x, y, w, C.wood1, C.ink); });
  button('primary', 10, y + 3, W - 20, 27, 'Done', 'go', close);
}
/** Why client money comes or goes, from the same public numbers the clients see. */
function clientLine() {
  const n = Math.min(tune.client_look, S.month), room = Sim.clientRoom(S), full = S.clients > room * 0.98;
  if (S.month <= 12) return full ? 'You are full. A desk or Odette makes room.' : 'New clients are giving you a chance.';
  const d = yearly(S.youLog, n) - yearly(S.fundLog, n); if (d < -tune.client_near) return 'Some are leaving: the fund did better than you lately.';
  if (full) return 'You are full. A desk or Odette makes room.';
  return d >= tune.client_near ? 'More are coming: you beat the fund lately.' : 'They trickle in: you kept pace with the fund.';
}
function grow() {
  const W = Art.W, a = S.analyst, tx = 37, tw = W - tx - 11, full = S.desks.length >= tune.desk_max, notes = a ? Sim.comfort(S, Sim.analystDesk(S)).slice(0, 2) : [], q0 = Art.wrap(ANALYST.quirkText, tw), dl = Art.wrap(full ? 'This room is full of desks.' : `Room for ${usd(tune.room_desk)} more client money.`, tw), cl = Art.wrap(clientLine(), W - 22), run = Sim.runway(S);
  const h1 = a ? 21 + notes.length * 9 + 26 : 10 + q0.length * 9 + 10 + 27, h2 = 11 + dl.length * 9 + (full ? 3 : 26), h3 = 22 + cl.length * 9 + 5 + 22, sp = Math.max(0, Math.min(5, Math.floor((Art.H - HUD - 7 - (30 + h1 + h2 + h3 + 8 + 31)) / 4)));
  let [x, y, w] = sheet(30 + h1 + h2 + h3 + 8 + sp * 3 + 31, 'Grow the firm'), q = y;
  Art.rect(x, y, 22, 30, C.teal1); Art.blit(Art.person('analyst', 'f', 'down', 0, 'stand'), x + 1, y + 3); Art.text(ANALYST.name, tx, q, C.ink); Art.text(a ? `${usd(S.wage)} a month` : 'Analyst', tx + tw, q, C.wood1, 2); q += 10;
  if (!a) {
    q = para(q0, tx, q, C.wood1); Art.text(`Room for ${usd(tune.room_analyst)} of clients`, tx, q, C.teal1); q += 11; const can = S.cash >= tune.hire_fee;
    button('hire', tx, q, tw, 24, can ? `Hire: ${usd(tune.hire_fee)}, then ${usd(S.wage)} a month` : `Needs ${usd(tune.hire_fee)} cash`, can ? 'go' : 'off', () => { if (!Sim.hire(S)) return sfx.no(); sfx.win(); events.push('hire'); A.sheet = null; tip(ANALYST.name, 'Hello! If I get a feeling about a firm, you will find it on its page.'); save(true); });
  } else {
    Art.text('Mood', tx, q, C.wood1); Art.rect(tx + 26, q, 62, 7, C.ink); Art.rect(tx + 27, q + 1, Math.round(a.mood * 0.6), 5, a.mood < 40 ? C.red : a.mood < 65 ? C.amber : C.green); Art.text(a.mood, tx + 92, q, C.ink); q += 11;
    notes.forEach(c => { Art.text(Art.wrap((c.d > 0 ? '+ ' : '- ') + c.text, tw)[0], tx, q, c.d > 0 ? C.teal1 : C.red1); q += 9; }); q += 1;
    button('letgo', tx, q, tw, 23, A.ask ? 'Sure? Tap again' : 'Let Odette go', A.ask ? 'stop' : 'plain', () => { if (!A.ask) { A.ask = true; sfx.tap(); return; } A.ask = false; Sim.letGo(S); sfx.lose(); save(true); });
  }
  y += h1 + sp; Art.rect(x, y, w, 1, C.tan); y += 4;
  Art.rect(x, y, 22, 22, C.steel); Art.blit(ICON.desk, x + 6, y + 6); Art.text(full ? 'Desks' : 'A new desk', tx, y, C.ink); Art.text(`You have ${S.desks.length}`, tx + tw, y, C.wood1, 2); q = para(dl, tx, y + 10, C.wood1) + 1;
  if (!full) { const can = S.cash >= tune.desk_price; button('desk', tx, q, tw, 23, can ? `Buy for ${usd(tune.desk_price)}` : `Needs ${usd(tune.desk_price)} cash`, can ? 'go' : 'off', () => {
    if (!can) return sfx.no(); sfx.tap(); A.sheet = null; A.tip = null; A.screen = 'office'; let g = null; for (let b = Sim.GRID - 2; b >= 0 && !g; b--) for (let c = Sim.GRID - 2; c >= 0 && !g; c--) if (Sim.canPlace(S, c, b)) g = { x: c, y: b, ok: true }; A.ghost = g || { x: 3, y: 4, ok: false }; }); }
  y += h2 + sp; Art.rect(x, y, w, 1, C.tan); y += 4;
  y = pair('Client money', `${usd(S.clients)} of ${usd(Sim.clientRoom(S))}`, x, y, w); y = pair('They pay, in a month', usd(Sim.feeNow(S)), x, y, w, C.ink, C.teal1); y = para(cl, x, y, C.wood1) + 3;
  y = pair('Your bills, in a month', usd(-Sim.billsNow(S)), x, y, w, C.ink, C.red1); Art.text(run === Infinity ? 'Clients cover the bills.' : `Your cash covers ${run > 600 ? 'many years' : run >= 24 ? Math.floor(run / 12) + ' years' : months(run)} of this.`, x, y, run < 6 ? C.red1 : C.wood1); y += 11 + sp;
  button('primary', 10, y, W - 20, 27, 'Done', 'plain', close);
}
function end() {
  const done = S.phase === 'done', n = S.month, ys = []; for (let m = 12; m <= n; m += 12) ys.push([m / 12, S.youLog[m] / S.youLog[m - 12] - 1]); ys.sort((a, b) => b[1] - a[1]);
  const y = yearly(S.youLog), f = yearly(S.fundLog), c = v => tone(v, true), rows = [done ? ['You leave with', usd(Sim.worth(S))] : ['Time in business', n < 24 ? months(n) : `${Math.floor(n / 12)} years`], ['Best ever worth', usd(S.best)]];
  if (n >= 12) rows.push(['You, on average', pct(y) + ' a year', c(y)], ['The fund', pct(f) + ' a year', c(f)]); if (ys.length > 1) rows.push([`Best year: ${ys[0][0]}`, pct(ys[0][1]), c(ys[0][1])], [`Worst year: ${ys[ys.length - 1][0]}`, pct(ys[ys.length - 1][1]), c(ys[ys.length - 1][1])]); rows.push(['Goals reached', S.goals.filter(Boolean).length + ' of 4']);
  message({ title: done ? 'Twenty years' : 'The end', dark: true, rows, body: done ? `You kept a small firm afloat for twenty years. ${y >= f ? 'You did better than the fund, which is rare.' : 'The fund did a little better, as it often does.'}`.replace('a little better', f - y > 0.03 ? 'better' : 'a little better')
    : S.why === 'bills' ? 'The bills came in, the cash was gone and there was nothing left to sell. The landlord has the keys.' : `The firm was worth less than ${usd(tune.floor_worth)} for a whole year. The landlord has the keys.`,
    main: ['New firm', () => begin(true)], other: ['books', 'Look back', () => { sfx.tap(); go('worth'); }] });
}
const PAGES = { market, company, worth }, SHEETS = { stop, year, end, buy: buySheet, sell: sellSheet, shot: shotSheet, news, earned, grow };

// ---- Title, and the figures sheet the checks look at
function title() {
  const W = Art.W, H = Art.H, y0 = H - BAR - CHIPS, y = 6;
  Art.rect(0, y0, W, BAR + CHIPS, C.plum1); Art.rect(0, y0, W, 1, C.ink);
  const big = (t, x, y) => { for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [-1, -1], [1, -1], [-1, 5], [1, 5], [0, 5]]) Art.text(t, x + dx, y + dy, C.ink, 1, 2); Art.text(t, x, y, C.yellow, 1, 2, C.orange); };
  big('SMALL', W / 2, y); big('CAP', W / 2, y + 30); const sub = 'TWENTY YEARS'; for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) Art.text(sub, W / 2 + dx, y + 65 + dy, C.ink, 1); Art.text(sub, W / 2, y + 65, C.white, 1);
  const by = y0 + 5;
  if (saved && saved.S.phase === 'month') { button('primary', 6, by, W - 12, 27, `Continue: ${when(saved.S.month)}, ${usd(Sim.worth(S))}`, 'go', () => { begin(false); sfx.tap(); }); button('fresh', 6, by + 29, W - 12, 24, A.erase ? 'Erase this run? Tap again' : 'New firm', A.erase ? 'stop' : 'plain', () => { if (!A.erase) { A.erase = true; sfx.tap(); return; } begin(true); }); }
  else { button('primary', 6, by + 3, W - 12, 30, 'Open your firm', 'go', () => { begin(true); sfx.tap(); }); Art.text('$10,000 and twenty years. Saves itself.', W / 2, by + 41, C.grey3, 1); }
}
function figures() {
  const W = Art.W; Art.rect(0, 0, W, Art.H, C.wood3); let y = 24;
  for (const [who, name] of [['boss', 'You'], ['analyst', 'Odette, analyst'], ['post', 'Post'], ['courier', 'Courier']]) { let x = 6; Art.text(name, 8, y - 14, C.ink);
    for (const [d, p, l] of [['f', 'down', 'stand'], ['b', 'down', 'walkA'], ['b', 'type', 'sit'], ['f', 'paper', 'stand'], ['f', 'phone', 'stand'], ['f', 'cup', 'stand'], ['f', 'sad', 'stand'], ['f', 'up', 'stand']]) { Art.blit(Art.person(who, d, p, 0, l), x, y); x += 23; } y += 60; }
}

// ---- Loop. The month moves only on the open office: every page, sheet and pause holds it.
const running = () => scene === 'play' && S.phase === 'month' && A.speed > 0 && A.screen === 'office' && !A.sheet && !A.ghost;
function update(dt) {
  A.t += dt;
  const now = A.sheet ? A.sheet + A.queue.length + S.month : '', stopped = /^(stop|year)/;
  if (now !== A.face0) { if (now || stopped.test(A.face0 || '')) A.guard = A.t + tune.tap_guard; A.face0 = now; }
  const run = running(), live = scene !== 'play' || run || !!A.sheet || !!A.ghost || S.phase !== 'month' || !!A.note;
  if (live) A.wt += dt;
  if (run) {
    A.acc += dt / secs();
    if (A.banners.length && A.speed !== FAST && (A.bt -= dt) <= 0) { A.banners.shift(); A.bt = tune.banner_seconds; }
    if (A.banners.length && A.speed !== FAST && !A.seen.news && A.banners[0].type === 'news') { A.seen.news = true; tip('Only talk', 'The paper repeats what people say. It may mean something, or nothing.'); }
    if (!A.seen.fast && S.month >= 3 && !A.tip && (A.hinted = (A.hinted || 0) + dt) > tune.hint_seconds) A.seen.fast = true;
    if (A.acc >= 1) turn();
  }
  if (scene !== 'play' || A.screen === 'office') Office.update(S, live ? dt * (A.speed === FAST && run ? 1.8 : 1) : 0, live ? dt : 0);
}
function drawFrame() {
  zones = [];
  if (scene === 'figures') { figures(); show(); return; }
  if (scene === 'title') { Office.draw(S, { t: A.wt, k: 0.5, sel: A.sel, light: 9.5 }); title(); show(); return; }
  if (A.screen === 'office') { Office.draw(S, { t: A.wt, k: A.acc, sel: Sim.holdings(S)[0] ?? A.sel, ghost: A.ghost }); office(); } else PAGES[A.screen]();
  if (A.sheet) SHEETS[A.sheet]();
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
const inside = (x, y, a, b, w, h) => x >= a && y >= b && x < a + w && y < b + h;
function over(x, y) { // what you see wins; a near miss goes to the closest button whose fingertip area it is in
  for (let i = zones.length - 1; i >= 0; i--) if (inside(x, y, ...zones[i].v)) return zones[i];
  let b = null, bd = 1e9; for (const z of zones) if (inside(x, y, z.x, z.y, z.w, z.h)) { const [a, c, w, h] = z.v, d = Math.hypot(Math.max(a - x, 0, x - a - w), Math.max(c - y, 0, y - c - h)); if (d < bd) { bd = d; b = z; } } return b;
}
const inFloor = y => y > HUD && y < Art.H - BAR - CHIPS, most = () => Sim.GRID - 2;
const nudge = (x, y) => { A.ghost.x = Math.max(0, Math.min(most(), x)); A.ghost.y = Math.max(0, Math.min(most(), y)); };
const move = (x, y) => { const t = Office.tileAt(x, y); nudge(t.x, t.y); };
canvas.addEventListener('pointerdown', e => {
  e.preventDefault(); startAudio(); const [x, y] = spotOf(e);
  if (scene === 'play' && A.t < A.guard) { down = null; A.guard = A.t + tune.tap_guard; return; } // hurried taps never press what has only just appeared
  if (scene === 'play' && A.speed === FAST) { down = { id: null, drag: true }; setSpeed(0); return; } // any tap stops the rush, and does nothing else
  const z = over(x, y); down = { id: z ? z.id : null }; if (!z && scene === 'play' && A.ghost && inFloor(y)) { down.drag = true; move(x, y); }
  try { canvas.setPointerCapture(e.pointerId); } catch (q) { /* a scripted press */ }
});
canvas.addEventListener('pointermove', e => { if (down && down.drag && A.ghost) move(...spotOf(e)); });
canvas.addEventListener('pointerup', e => {
  startAudio(); const d = down; down = null; if (!d) return; const [x, y] = spotOf(e), z = over(x, y);
  if (z) { if (z.id === d.id) z.fn(); return; }
  if (d.id || d.drag || scene !== 'play' || A.sheet || A.ghost || A.screen !== 'office' || !inFloor(y)) return;
  const p = Office.pick(S, x, y); if (!p) { A.tip = null; return; }
  if (p.person) { sfx.tap(); return tip(p.person.name, p.person.want && p.person.want.why || 'Just looking around.'); }
  if (p.desk === 0) { sfx.tap(); return go('market'); }
  const mine = S.analyst && Sim.analystDesk(S) === p.desk, c = Sim.comfort(S, p.desk).map(q => q.text.toLowerCase()).join(', '); tip(mine ? 'Odette\'s desk' : 'Spare desk', (c ? c[0].toUpperCase() + c.slice(1) : 'A plain, quiet spot') + '.');
});
canvas.addEventListener('pointercancel', () => { down = null; });
for (const t of ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
function key(code) {
  const hit = id => { const z = zones.find(q => q.id === id); if (z) z.fn(); return !!z; };
  if (code === 'KeyM') { setMuted(!muted); return; }
  if (scene === 'play' && A.speed === FAST) { setSpeed(0); return; }
  if (code === 'Enter') return hit('primary') || hit('buy0') || hit('next') || hit('back');
  if (scene !== 'play') return;
  if (code === 'Escape') { if (A.ghost) A.ghost = null; else if (!hit('cancel') && !A.sheet) hit('back'); return; }
  if (A.ghost) { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[code]; if (d) nudge(A.ghost.x + d[0], A.ghost.y + d[1]); return; }
  if (A.sheet) return;
  if (code === 'Space') { if (A.screen === 'office') setSpeed(A.speed ? 0 : 1); } else if (code === 'KeyT') { if (A.screen === 'market') back(); else go('market'); }
  else if (code === 'KeyN') hit('next'); else if (code === 'KeyF') hit('fast'); else if (code === 'KeyG') hit('grow'); else if (code === 'KeyB') hit('buy'); else if (code === 'KeyS') hit('sell');
  else if (code === 'ArrowLeft' || code === 'ArrowRight') { if (A.screen === 'company') hit(code === 'ArrowLeft' ? 'prev' : 'nextco'); else openCo(A.sel); }
}
addEventListener('keydown', e => { startAudio(); if (e.repeat || e.metaKey || e.ctrlKey) return; if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); key(e.code); });
const away = () => { if (scene === 'play') { if (A.sheet) A.was = 0; else A.speed = 0; save(true); } };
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
