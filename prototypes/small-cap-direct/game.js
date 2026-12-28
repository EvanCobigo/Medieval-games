// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is one headline, one decision and two taps a better loop, with real sound?
// Date: 2026-12-28
// The game around the rules: the clock, the one headline, orders, saving, what each button does, taps on the office, and the loop.
// It shows only what Sim's public functions say, and never knows or hints at the next month.
'use strict';
const params = new URLSearchParams(location.search), STEP = 1 / 60, clock = window.GAME_CLOCK || { now: () => performance.now() / 1000 };
const events = [], $ = UI.$, calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), manual = params.get('manual') === '1';

// ---- State. S is the firm and is saved; A is what is on screen now (of it, only the hints already seen are saved).
let S, scene = 'title', saved = null;
const fresh = () => ({ screen: 'office', back: [], order: [], sheet: null, paused: false, hold: true, skip: false, acc: 0, ev: null, also: [], after: null, note: null, undo: null, arrive: null, count: null, soon: null, ask: false, erase: false, rowGuard: {}, turned: -9,
  card: null, dive: null, visit: null, open: null, term: null, hit: null, heads: {}, listAt: 0, touched: -99, hint: null, openT: 0, home: true });
const A = { sel: FUND, range: 1, size: 0, year: null, t: 0, wt: 0, guard: 0, guardMost: 0, seen: {}, ...fresh() };
const sfx = (n, more) => Sound.play(n, more), tapped = () => sfx('tap');
const setMuted = m => Sound.mute(m);

// ---- Saving: this browser at once; and, when the page is opened from Claude, your private copy too
const KEY = 'small-cap-direct-1';
let cloud = null, sending = false, again = false;
const good = s => { const q = s && s.S; return !!q && q.v === 3 && Number.isFinite(q.cash) && Number.isInteger(q.month) && Array.isArray(q.co) && q.co.length === 12 && Array.isArray(q.p) && q.p.length === 15 && Array.isArray(q.rooms) && !!q.head && Array.isArray(q.lots) && q.lots.length === 15 && !!q.h && sound(q); };
let whole = null; // a new firm, to know every part a save must have
/** A save that cannot be shown and played on is no save: better a new firm than a dead title screen. */
function sound(q) {
  try {
    const t = JSON.parse(JSON.stringify(q)); whole = whole || Sim.newRun(1); for (const k in whole) if (!(k in t) || Array.isArray(whole[k]) && !Array.isArray(t[k])) return false; if (t.offers.length !== whole.offers.length || !t.p.every(Number.isFinite) || t.desks.length < 2) return false;
    for (let i = 0; i < 15; i++) if (!Sim.view(t, i).name) return false;
    Sim.yearReport(t); if (!Number.isFinite(Sim.worth(t))) return false; if (t.phase === 'month') { Sim.nextMonth(t); if (!Number.isFinite(Sim.worth(t))) return false; } return true;
  } catch (e) { return false; }
}
function save(send) {
  if (scene !== 'play' || manual && !params.get('save')) return;
  saved = { S, seen: A.seen, size: A.size, year: A.year, muted: Sound.muted, at: Date.now() };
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
    const doc = db.doc('data/users/' + id + '/small-cap-direct'), snap = await doc.get();
    if (snap.exists) { const s = JSON.parse(snap.data().json); if (scene === 'title' && good(s) && (!saved || s.at > saved.at)) { saved = s; showSaved(); } }
    cloud = doc; if (saved) push();
  } catch (e) { /* no cloud copy here */ }
}

// ---- Starting, and moving between screens
let dirty = true;
const copy = q => JSON.parse(JSON.stringify(q));
function showSaved() { S = saved ? copy(saved.S) : Sim.newRun(1); World.reset(S); dirty = true; }
function begin(anew) {
  const old = !anew && saved;
  S = old ? copy(saved.S) : Sim.newRun(Number(params.get('seed')) || (Date.now() % 2147483647));
  Object.assign(A, fresh(), { sel: FUND, size: old ? saved.size || 0 : 0, year: old ? saved.year || null : null, seen: old ? { ...saved.seen } : {} });
  scene = 'play'; Cam.drifting(false); World.reset(S); paint(); frame3d(true); Cam.home();
  if (S.phase !== 'month') A.sheet = 'end';
  dirty = true; save(true);
}
/** Open a page; Back returns to where you were. */
function go(screen, set) {
  if (A.screen === 'office') { Cam.halt(); Cam.drop(); A.card = null; } A.dive = null; if (screen === 'trade' && A.screen === 'office') { A.order = listOrder(); A.heads = listHeads(A.order); A.open = null; A.listAt = 0; } A.term = null; A.hit = null; if (A.screen === 'trade') { const l = scroller(); A.listAt = l ? l.scrollTop : 0; }
  if (A.screen !== screen) A.back.push(A.screen); Object.assign(A, { screen, sheet: null }, set); if (!A.undo) A.note = null; dirty = true;
}
function back() { A.term = null; A.hit = null; A.screen = A.back.pop() || 'office'; dirty = true; if (A.screen === 'office') { paint(); frame3d(); Cam.leave(); World.sync(S); } }
const office = () => { A.back = []; if (A.screen !== 'office') back(); };
/** A line that goes away by itself. */
const note = text => { A.note = { text, until: A.t + tune.note_seconds }; $('say').textContent = text; dirty = true; };

// ---- A month goes by: one headline, one number, and at most one pop-up
const POP = ['over', 'done', 'year', 'crash', 'warn', 'goal'];
function turn() {
  if (S.phase !== 'month') return; office(); A.hit = null; A.sheet = null; if (A.card) closeCard();
  const before = Sim.invested(S), won = () => S.youLog[S.youLog.length - 1] >= S.fundLog[S.fundLog.length - 1], ev = Sim.nextMonth(S), has = t => ev.find(e => e.type === t);
  Object.assign(A, { acc: 0, note: null, undo: null, hold: S.head.wait, paused: false, turned: A.t, count: { from: 0, at: A.t } }); dirty = true; for (const e of ev) events.push(e.type);
  const pops = ev.filter(e => POP.includes(e.type)).sort((a, b) => POP.indexOf(a.type) - POP.indexOf(b.type)), e = pops[0]; A.ev = e || null; A.also = [];
  if (e) { A.sheet = e.type === 'over' || e.type === 'done' ? 'end' : e.type === 'year' ? 'year' : 'stop'; if (e.type === 'year') A.also = pops.slice(1); A.skip = false; events.push('popup:' + A.sheet); } if (has('year')) A.year = has('year').report; if (A.hold) A.skip = false;
  if (S.phase !== 'month') A.hold = false;
  if (!A.skip) {
    const h = S.head, loud = pops.map(q => q.type === 'over' || q.type === 'done' ? 'end' : q.type); if (h.type === 'bust' && h.amount) loud.push('warn'); else if (h.wait) loud.push('news'); loud.push('month');
    Sound.big(loud, { staff: World.inside.people.filter(p => p.on).length > 1, won: S.phase === 'done' && won(), phone: S.rooms.includes('bram') });
  }
  $('say').textContent = `${when(S.month)}. ${S.head.text}. The firm made ${signed(S.made.total)}.`;
  if (S.made.sold > 0 && S.head.type !== 'forced' && !A.skip) note(`No cash for the rent, so ${usd(S.made.sold)} of what you own was sold.`);
  const div = has('div'), goal = has('goal'), shot = has('venture'), bust = ev.find(q => q.type === 'bust' && q.amount < 0); if (div) { World.visit('post'); World.react('div'); }
  arrivals(World.sync(S));
  if (has('crash')) A.soon = { at: A.t + (Sound.ready && !Sound.muted ? 0.35 : 0), run: () => World.react('crash') }; // with the thunder
  else if (goal) World.react('goal', `The firm is worth ${usd(goal.amount)}!`); else if (shot) World.react('shot', shot.amount > shot.put ? { text: `A startup paid ${usd(shot.amount)}!`, win: true } : { text: 'A startup did not work out.', win: false });
  else if (bust) World.react('loss', `A company closed and took ${usd(-bust.amount)} with it.`); else if (!A.skip && before > 0) { const r = change() / before; if (r >= look.feel_good) World.react('good'); else if (r <= -look.feel_bad) World.react('bad'); }
  save(!A.skip);
}
/** Who or what is new in the office: one line, and the camera goes to see it when nobody is touching it. */
function arrivals(list) {
  const a = list.find(q => q.kind === 'person') || list.find(q => q.kind === 'area') || list[0]; if (!a) return; A.arrive = { text: a.text, id: a.id, kind: a.kind, pos: a.pos, until: A.t + look.arrive_seconds }; if (a.kind === 'person' || a.kind === 'area') A.visit = a; $('say').textContent = a.text; dirty = true;
}
/** The clock goes on, unless the headline still wants an answer and got none. */
const goOn = () => { A.hold = false; A.paused = false; dirty = true; };

// ---- Orders: one tap, one trade, and Undo until the next one or the next month
let answers = 0; // counts trades, so the row and the cash answer each one afresh
function trade(i, sell) {
  if (A.t < (A.rowGuard[i] || 0)) return; const was = copy(S), name = nameOf(i); let r, text;
  if (sell) { const q = Sim.sellPart(S, i, A.size); r = q && Sim.sell(S, i, q); if (!r) return sfx('no'); const up = r.made >= 0; sfx(up ? 'gain' : 'loss'); text = `Sold ${name}. You got ${usd(r.get)}${Math.abs(r.made) < 1 ? '' : `, ${up ? 'a gain' : 'a loss'} of ${usd(Math.abs(r.made))}${r.tax >= 1 ? ' after tax' : ''}`}.`; World.react(up ? 'gain' : 'loss', `Sold ${name} at a ${up ? 'gain' : 'loss'}.`); }
  else { const d = Sim.buyAmount(S, i, A.size); r = d >= 1 && (i >= SHOT ? Sim.venture(S, i - SHOT, d) : Sim.buy(S, i, d)); if (!r) return sfx('no'); sfx('buy'); text = `Bought ${name} for ${usd(i >= SHOT ? d : r.cost)}.`; World.react('buy', text); }
  A.hit = { i, by: S.cash - was.cash, k: ++answers }; events.push(sell ? 'sell' : i >= SHOT ? 'venture' : 'buy'); A.rowGuard[i] = A.t + tune.tap_guard; A.undo = { S: was, text, hold: A.hold, order: A.order.slice() }; A.note = null; $('say').textContent = text;
  if (i >= SHOT && A.order.length) { const k = A.order.indexOf(i); A.order.splice(k + 1, 0, LOCKED + S.ventures.length - 1); } goOn(); save(true);
}
function undo() { const u = A.undo; if (!u) return; A.hit = { i: -1, by: u.S.cash - S.cash, k: ++answers }; S = u.S; Object.assign(A, { undo: null, hold: u.hold, order: u.order, rowGuard: {} }); if (A.open >= LOCKED + S.ventures.length) A.open = null; World.sync(S); sfx('undo'); note('Undone.'); save(true); }

// ---- Going closer to people, desks and areas
const target = id => World.targets().find(t => t.id === id) || null, tall = t => t.kind === 'area' ? 0 : t.h * 0.5;
function focusOn(id) {
  const t = target(id); if (!t) return; tapped(); A.hint = null; A.ask = false; dirty = true;
  if (id === 'desk0' || id === 'me' && t.desk === 0) { A.card = null; Cam.focus(t.pos, look.focus_desk, { h: 0.6 }); A.dive = A.t + (calm ? 0 : look.desk_dip); return; }
  A.card = id; paint(); clearArea(); Cam.focus(t.pos, t.kind === 'area' ? look.focus_area : t.kind === 'desk' ? look.focus_desk : look.focus_person, { follow: t.kind !== 'area' && t.kind !== 'desk', h: tall(t) });
}
function closeCard(stay) { if (!A.card) return; A.card = null; A.ask = false; dirty = true; paint(); clearArea(); if (!stay) Cam.leave(); }
function stepCard(d) { const l = World.targets().filter(t => t.kind !== 'area'), n = l.findIndex(t => t.id === A.card), i = n < 0 ? 0 : (n + d + l.length) % l.length; const t = l[i]; if (t.id === 'desk0' || t.id === 'me' && t.desk === 0) return showCard(t); focusOn(t.id); }
/** The arrows only look: your own desk gets a card here, so stepping past it never opens a page. */
function showCard(t) { tapped(); A.card = t.id; dirty = true; paint(); clearArea(); Cam.focus(t.pos, t.kind === 'desk' ? look.focus_desk : look.focus_person, { follow: t.kind !== 'desk', h: tall(t) }); }
const probe = new THREE.Vector3(), edge = new THREE.Vector3();
/** What a tap means: the thing right under the finger, else the closest within a fingertip, else the area. */
function pick(x, y) {
  const id = World.hit(Cam.ray(x, y)), under = id && target(id); if (under && under.kind !== 'area') return id;
  const far = Cam.state.across > look.near_miss_far, rank = { me: 0, person: 0, pet: 1, desk: 2, area: 3 }; let best = null, bd = 1e9;
  for (const t of World.targets()) { const area = t.kind === 'area'; if (area ? id : far) continue; const p = Cam.project(probe.copy(t.pos).setY(tall(t))), d = Math.hypot(p.x - x, p.y - y), top = Cam.project(edge.copy(t.pos).setY(area ? 0 : t.h)), h = Math.max(look.near_miss, Math.abs(top.y - p.y)); if (p.behind || Math.abs(p.x - x) > look.near_miss || Math.abs(p.y - y) > h) continue; const q = d + rank[t.kind] * 0.01; if (q < bd) { bd = q; best = t.id; } }
  return best || id;
}
function tapWorld(x, y) {
  if (scene !== 'play' || A.sheet || A.screen !== 'office' || A.dive) return; dirty = true; const id = pick(x, y), t = id && target(id), open = A.card && target(A.card);
  if (!t) return open ? closeCard() : undefined; if (open && (id === A.card || t.kind === 'area' && open.kind !== 'area')) return id === A.card && t.kind !== 'area' ? undefined : closeCard(); focusOn(id);
}

// ---- What every button does. Numbers at the end of an id are passed along: buy3, size1
const shut_ = () => { A.sheet = null; A.ask = false; tapped(); };
const zoomBy = d => { tapped(); A.seen.look = true; Cam.zoom(d > 0 ? 1 / look.zoom_step : look.zoom_step); }, turnBy = d => { tapped(); A.seen.look = true; Cam.turn(d); }, stepCo = d => { A.sel = (A.sel + d + 15) % 15; tapped(); };
function grew(id) {
  if (!Sim.buyRoom(S, id)) return sfx('no'); const person = ['odette', 'bram', 'posy', 'mabel', 'idris'].includes(id); events.push('grow'); A.undo = null; A.sheet = null; arrivals(World.sync(S));
  if (person) { sfx('hire'); World.react('hire'); } else { sfx('place'); sfx('drawer', { after: 0.4 }); World.visit('courier'); World.react('desk', 'More room for clients.'); } save(true);
}
const DO = {
  primary() { if (scene === 'title') { begin(!(saved && saved.S.phase === 'month')); return tapped(); } if (A.sheet === 'end') return begin(true); if (A.sheet) { shut_(); save(true); } },
  fresh() { if (!A.erase) { A.erase = true; return tapped(); } begin(true); }, look() { shut_(); }, result() { tapped(); A.sheet = 'end'; },
  made() { tapped(); if (A.card) closeCard(); A.sheet = 'month'; }, lastyear() { tapped(); A.also = []; A.sheet = 'year'; }, pause() { if (S.phase !== 'month') return; tapped(); if (waits()) goOn(); else { A.paused = true; save(true); } },
  mute() { setMuted(!Sound.muted); tapped(); save(); }, home() { tapped(); if (A.card) closeCard(true); Cam.home(); }, zoomin() { zoomBy(1); }, zoomout() { zoomBy(-1); }, turnleft() { turnBy(-1); }, turnright() { turnBy(1); },
  trade() { tapped(); go('trade'); }, grow() { tapped(); if (A.card) closeCard(); A.sheet = 'grow'; }, next() { tapped(); if (Cam.auto) Cam.leave(); turn(); }, story() { const i = headRow(); tapped(); if (i === null || i >= SHOT) go('trade'); else go('details', { sel: i }); },
  arrive() { const a = A.arrive; A.arrive = null; A.visit = null; if (!a) return; tapped(); if (target(a.id)) return target(a.id).desk === 0 ? showCard(target(a.id)) : focusOn(a.id); Cam.focus(new THREE.Vector3(a.pos.x, 0, a.pos.z), look.focus_desk, { h: a.kind === 'plaque' ? 1.2 : 0 }); },
  close() { tapped(); closeCard(); }, cardprev() { stepCard(-1); }, cardnext() { stepCard(1); }, back() { tapped(); back(); }, undo() { undo(); },
  buy_(i) { trade(i, false); }, sell_(i) { trade(i, true); }, size_(k) { A.size = k; tapped(); save(); }, info_(i) { tapped(); fold(() => { A.open = A.open === i ? null : i; A.term = null; }, 'r' + i); }, full_(i) { tapped(); go('details', { sel: i }); }, prev() { stepCo(-1); }, nextco() { stepCo(1); }, range_(k) { A.range = k; tapped(); },
  letgo() { if (!A.ask) { A.ask = true; return tapped(); } A.ask = false; A.undo = null; Sim.letGo(S); World.sync(S); closeCard(); sfx('loss'); note('Odette has left. Her client room goes with her.'); save(true); },
};
function act(id) {
  dirty = true; if (id.startsWith('go-')) return focusOn(id.slice(3)); if (id.startsWith('step-')) return grew(id.slice(5)); if (id.startsWith('term-')) return ask(id.slice(5)); if (DO[id]) return DO[id](); const m = /^([a-z]+)(\d+)$/.exec(id); if (m && DO[m[1] + '_']) DO[m[1] + '_'](Number(m[2]));
}

// ---- Opening a row or a term in place. What is under the finger stays there, what is below makes room, and the next tap waits until it has.
const scroller = () => document.querySelector(big() ? '#page .pg' : '#page .scroll'), restful = () => calm || document.documentElement.classList.contains('still');
let sliding = [];
/** change() opens or closes something. The thing with this data-key keeps its place, and is scrolled up only as far as it needs to be seen whole. */
function fold(change, key) {
  const all = () => [...$('page').querySelectorAll('.sect,.trow,.tile,.fold > .btn,.now,.paper,[data-key=chart]')], own = () => $('page').querySelector(`[data-key="${key}"]`), was = new Map(all().map(e => [e, e.getBoundingClientRect().top])), o = own(), top = o && o.getBoundingClientRect().top;
  const shut = o && !restful() && o.querySelector(':scope > .fold'), ghost = shut && shut.cloneNode(true); change(); paint(); guard(tune.fold_guard); const l = scroller(), now = own(); if (!l) return; for (const a of sliding) a.cancel(); sliding = [];
  if (o && now && l.contains(now)) { l.scrollTop += now.getBoundingClientRect().top - top; const last = key.startsWith('t-') ? now.parentElement.querySelector('.explain') || now : now, a = l.getBoundingClientRect(), more = last.getBoundingClientRect().bottom + 8 - a.bottom, room = now.getBoundingClientRect().top - a.top - 8; if (more > 0 && room > 0) l.scrollTop += Math.min(more, room); }
  if (ghost && now && !now.querySelector(':scope > .fold')) { // what closes fades where it stood; it is only a picture, so no tap can reach it
    for (const e of [ghost, ...ghost.querySelectorAll('*')]) for (const a of ['id', 'data-id', 'data-key']) e.removeAttribute(a); ghost.inert = true; ghost.setAttribute('aria-hidden', 'true'); ghost.className = 'fold ghost'; ghost.style.cssText = `top:${now.offsetTop + now.offsetHeight}px;left:${now.offsetLeft}px;width:${now.offsetWidth}px`; now.parentElement.append(ghost);
    const gone = () => ghost.remove(); ghost.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-10px)' }], { duration: look.fold_time * 600, easing: 'cubic-bezier(.3, 0, .2, 1)', fill: 'forwards' }).finished.then(gone, gone);
  }
  if (restful()) return; const went = new Map(), H = innerHeight;
  for (const e of all()) {
    if (!was.has(e)) continue; const t = e.getBoundingClientRect().top, d = was.get(e) - t; went.set(e, d); let p = e.parentElement; while (p && !went.has(p)) p = p.parentElement; const by = d - (p ? went.get(p) : 0);
    if (Math.abs(by) >= 1 && (t < H || was.get(e) < H)) sliding.push(e.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: look.fold_time * 1000, easing: 'cubic-bezier(.3, 0, .2, 1)' }));
  }
}
const ask = key => { tapped(); fold(() => { A.term = A.term === key ? null : key; }, 't-' + key); };
/** What has just left the screen eases out where it stood. It is only a picture by then: no tap can reach it. */
function leaving() {
  if (restful() || wasSheet === A.sheet && wasScreen === A.screen && (A.card || !document.querySelector('#low > .card'))) return () => {}; const l = [...document.querySelectorAll('#cover > .sheet, #low > .card, #page.open > .pg')].map(el => ({ el, r: el.getBoundingClientRect(), px: getComputedStyle(el).fontSize, at: [...el.querySelectorAll('[data-scroll]')].map(q => q.scrollTop) }));
  return () => { for (const { el, r, px, at } of l) { if (el.isConnected) continue; const w = document.createElement('div'); w.className = 'gone-by'; w.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;font-size:${px}`; w.appendChild(el); $('ghosts').appendChild(w); [...el.querySelectorAll('[data-scroll]')].forEach((q, k) => { q.scrollTop = at[k]; }); setTimeout(() => w.remove(), look.panel_out * 1000); } };
}
let freshEnd = 0;
/** Which way a page comes in, and the rows one after another, but only when the list opens. */
function entrance() {
  const p = $('page'), deeper = wasScreen !== 'office'; p.classList.remove('rise', 'deeper', 'nearer', 'fresh'); clearTimeout(freshEnd); if (A.screen === 'office') return; p.classList.add(!deeper ? 'rise' : A.screen === 'details' ? 'deeper' : 'nearer');
  if (!deeper && A.screen === 'trade' && !restful()) { p.classList.add('fresh'); freshEnd = setTimeout(() => p.classList.remove('fresh'), (look.row_in + look.row_gap * look.row_most) * 1000 + 60); }
}

// ---- Showing it
let wasSheet = null, wasScreen = 'office', giver = null;
function paint() {
  dirty = false; const play = scene === 'play', gone = leaving(), moved = wasScreen !== A.screen, office = play && A.screen === 'office'; A.home = Cam.atHome(); if (A.card && !target(A.card)) { A.card = null; Cam.leave(); }
  $('title').classList.toggle('open', !play); if (!play) { UI.put($('title'), titleHTML()); return; }
  if (moved) entrance(); if (office) { UI.put($('office'), officeHTML()); UI.put($('list'), listHTML()); } else UI.put($('page'), PAGES[A.screen]());
  if (moved && !office) { const l = scroller(); if (l) l.scrollTop = A.screen === 'trade' ? A.listAt : 0; } $('office').classList.toggle('away', !office); $('bubbles').classList.toggle('away', !office);
  $('page').classList.toggle('open', !office); $('cover').classList.toggle('open', !!A.sheet); $('cover').classList.toggle('over', !!A.sheet && !office); UI.put($('cover'), A.sheet ? SHEETS[A.sheet]() : ''); gone();
  if (press && press.el && press.on) { const b = find(press.id); if (b) b.classList.add('down'); }
  const off = (el, v) => { if (el.inert !== v) el.inert = v; }; off($('office'), !office || !!A.sheet); off($('list'), !office || !!A.sheet); off($('page'), office || !!A.sheet);
  if (wasSheet !== A.sheet || A.sheet && document.activeElement === document.body) { if (A.sheet) { if (!wasSheet) giver = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.id : null; const s = $('cover').firstElementChild; if (s) s.focus({ preventScroll: true }); } else if (giver) { const b = find(giver); if (b) b.focus({ preventScroll: true }); giver = null; } wasSheet = A.sheet; }
  if (wasScreen !== A.screen) { wasScreen = A.screen; if (office && window.visualViewport && visualViewport.scale > 1.01) { const m = document.querySelector('meta[name=viewport]'), was = m.content; m.content = was + ', maximum-scale=1'; setTimeout(() => { m.content = was; }, 80); } } // a page left zoomed in must not zoom the office
}
/** Tells the camera which part of the screen is free, between the top buttons and whatever floats at the bottom. */
function clearArea(now) {
  const H = innerHeight, a = $('pills'), b = document.querySelector('#low .card') || document.querySelector('.head1') || $('keys'); if (scene !== 'play') return Cam.clear({ top: H * 0.24, right: 0, bottom: H * 0.2, left: 0 }, now); if (!a || !b) return;
  Cam.clear({ top: a.getBoundingClientRect().bottom + 6, right: 0, bottom: H - b.getBoundingClientRect().top + 6, left: 0 }, now);
}
function frame3d(now) { clearArea(now); Cam.place(); }
function fit() { document.documentElement.classList.toggle('large', parseFloat(getComputedStyle(document.documentElement).fontSize) >= look.large_text); const w = innerWidth, h = innerHeight; Cam.size(w, h); World.size(w, h, devicePixelRatio || 1); paint(); frame3d(true); dirty = true; }
const pool = {};
function bubbles() {
  const show = scene === 'play' && A.screen === 'office' && !A.sheet, on = new Set();
  if (show) for (const b of World.bubbles()) {
    const p = Cam.project(b.pos); if (p.behind || p.x < -40 || p.x > innerWidth + 40) continue; on.add(b.id); let q = pool[b.id];
    if (!q) { q = pool[b.id] = { el: document.createElement('div'), k: null }; $('bubbles').appendChild(q.el); } const k = b.icon + '|' + b.text; if (q.k !== k) { q.k = k; q.el.innerHTML = (b.icon ? sign(b.icon, 20) : '') + `<span>${esc(b.text)}</span>`; q.w = q.el.offsetWidth; }
    if (q.el.hidden) q.el.hidden = false; q.el.style.transform = `translate(${Math.round(p.x - q.w / 2)}px,${Math.round(p.y - 34)}px)`;
  }
  for (const id in pool) if (!on.has(id) && !pool[id].el.hidden) pool[id].el.hidden = true;
}

// ---- Loop. The month moves only on the open office: every page, sheet, person, glide, pause and waiting headline holds it.
const free = () => scene === 'play' && S.phase === 'month' && A.screen === 'office' && !A.sheet && !A.card && !A.dive && !Cam.auto, running = () => free() && !A.paused && !A.hold;
const on3d = () => scene !== 'play' || A.screen === 'office';
let live = true;
/** Something new is on screen: taps wait a moment, so a finger already on its way presses nothing it has not seen. */
function guard(seconds) { A.guard = Math.max(A.guard, A.t + seconds); A.guardMost = A.t + tune.guard_most; }
/** True for a tap too soon after something changed under it. A hurried tap on something new waits a little more, up to a limit. */
function early(id) {
  if (scene !== 'play') return false; if (A.t < A.guard) { A.guard = Math.max(A.guard, Math.min(A.t + tune.tap_guard, A.guardMost)); return true; }
  if (A.sheet || A.screen !== 'office') return false; const since = A.t - A.turned;
  return id === 'next' ? since < tune.turn_guard : /^(buy|sell)\d|^story$/.test(id || '') && since < tune.tap_guard;
}
function update(dt) {
  A.t += dt; if (scene === 'play') helpAndHints(dt); if (scene === 'play' && A.screen === 'office' && Cam.atHome() !== A.home) dirty = true; // the Home button comes and goes
  const now = A.sheet ? A.sheet + S.month : A.screen; if (now !== A.face0) { guard(/^(stop|year|end)/.test(now) || /^(stop|year|end)/.test(A.face0 || '') ? tune.tap_guard : tune.turn_guard); A.face0 = now; }
  if (A.dive && A.t >= A.dive) { go('trade'); guard(tune.tap_guard); }
  if (press && press.hold && !press.held && A.t - press.t >= look.hold_after) { if (press.hold === 'skip') { if (scene === 'play' && S.phase === 'month') { press.held = true; A.skip = true; A.acc = 1; goOn(); } } else { press.held = true; A.seen.look = true; Cam.hold(press.hold); } }
  if (A.skip && (!press || !press.held)) A.skip = false; const skip = A.skip && free(), run = skip || running(); live = !(scene === 'play' && A.paused) || Cam.auto; if (live) A.wt += dt;
  if (run) { A.acc += dt / (skip ? tune.fast_seconds : S.crash > 0 && S.crash <= 6 ? tune.storm_seconds : tune.month_seconds); if (A.acc >= 1) { if (Cam.touching && !skip) A.acc = 1; else turn(); } } // the month waits for your finger to lift
  if (A.soon && A.t >= A.soon.at) { const f = A.soon.run; A.soon = null; f(); }
  if (A.note && A.note.until && A.t > A.note.until) { A.note = null; dirty = true; } if (A.arrive && A.t > A.arrive.until && !A.sheet) { A.arrive = null; dirty = true; }
  if (A.visit && scene === 'play') visitSoon();
  if (on3d()) {
    Cam.update(dt); World.update(live ? dt : 0, S, { k: scene === 'play' ? A.acc : 0.5, fast: skip, quiet: calm, real: STEP });
    const f = A.card && target(A.card), a = Cam.focused; World.view(Cam.state.yaw, f && f.kind !== 'area' ? f.pos : a && Cam.auto ? a.pos : null);
  }
  Sound.update(dt, { crash: scene === 'play' && S.phase === 'month' && S.crash > 0 && S.crash <= 6, office: on3d() && live && !A.skip, people: World.inside.people, eye: Cam.state });
}
/** Goes to see who or what is new, unless you are busy; if the news has gone by then, it stays away. */
function visitSoon() {
  if (A.screen !== 'office' || A.sheet) return; if (!A.arrive) { A.visit = null; return; }
  if (A.skip || A.card || A.dive || Cam.touching || press || Cam.moving() || A.t - A.touched < look.glide_quiet) return;
  const a = A.visit, t = target(a.id); A.visit = null; dirty = true;
  if (a.kind === 'person' && t) Cam.glide(t.pos, look.focus_person, look.stay_person, tall(t)); else Cam.glide(new THREE.Vector3(a.pos.x, 0, a.pos.z), look.focus_area, look.stay_area, 0);
}
/** The only hint: how to look around, once, after the first decision. */
function helpAndHints(dt) {
  if (A.hint) { if (A.seen.look || A.t > A.hint.until) { A.seen.look = true; A.hint = null; dirty = true; } return; } if (A.seen.look || S.month < 1 || A.screen !== 'office' || A.sheet || A.card || A.dive || A.undo) return;
  if ((A.openT += dt) >= look.hint_wait) { A.hint = { until: A.t + look.hint_stay }; dirty = true; }
}
let wasHome = true, wasAuto = false;
function draw(force) {
  const h = Cam.atHome(); if (h !== wasHome || Cam.auto !== wasAuto) { wasHome = h; wasAuto = Cam.auto; dirty = true; }
  if (dirty) paint(); if (!on3d()) return; const m = $('mline'); if (m) m.style.transform = `scaleX(${A.acc.toFixed(3)})`; counting();
  World.render(Cam.camera); bubbles();
}
/** This month's number runs up from nothing while you watch. */
function counting() {
  const c = A.count, el = c && $('made'); if (!el) return; const k = calm || A.skip ? 1 : Math.min(1, (A.t - c.at) / Math.max(0.01, tune.count_seconds)), t = madeText(S.made.total * (1 - (1 - k) ** 3)); if (el.textContent !== t) el.textContent = t; if (k === 1) A.count = null;
}
let last, acc = 0, lastDraw = -1, lastText = 0, drawnSheet = null;
function tick() {
  const now = clock.now(); acc += Math.min(now - last, 0.25); last = now; let n = 0; while (acc >= STEP - look.early) { update(STEP); acc -= STEP; n++; } if (!n) return; // a refresh that comes a little early still counts, and the difference is kept
  if (now - lastText > 0.25) { lastText = now; if (on3d() && live) dirty = true; }
  if (!on3d()) { if (dirty) paint(); return; }
  if (drawnSheet !== A.sheet) { drawnSheet = A.sheet; lastDraw = now; return draw(); } // a sheet shows at once
  const gap = scene === 'play' && Cam.moving() ? 0 : A.sheet ? 1 / look.rate_sheet : live || World.busy() ? 1 / look.rate_run : Infinity;
  if (gap !== Infinity ? now - lastDraw >= gap - look.early : dirty) { lastDraw = gap && gap !== Infinity ? Math.max(lastDraw + gap, now - gap) : now; draw(); }
}
function frame() { tick(); requestAnimationFrame(frame); }

// ---- Touch on the buttons. A button lets go when the finger slips off it, or when a page starts to scroll.
let press = null, lastUp = -1e9;
const find = id => { const l = document.querySelectorAll(`[data-id="${id}"]`); for (const b of l) if (!b.closest('[inert]') && b.getClientRects().length) return b; return null; }, HOLD = { zoomin: 'in', zoomout: 'out', turnleft: 'left', turnright: 'right', next: 'skip' };
/** Every touch anywhere: wakes the sound. A touch on the office stops a glide there; a button sends the camera back to where you had it. */
function touched(button) { Sound.start(); A.touched = A.t; if (Cam.auto) { if (button) Cam.leave(); else Cam.halt(); dirty = true; } return false; }
function letGo() { if (!press) return; if (press.el) press.el.classList.remove('down'); document.querySelectorAll('.down').forEach(b => b.classList.remove('down')); if (press.held) { if (press.hold === 'skip') { A.skip = false; dirty = true; } else Cam.hold(null); } press = null; }
$('ui').addEventListener('pointerdown', e => {
  if (press) return; touched(true); const b = e.target.closest('[data-id]');
  if (!b || e.button) return void early(); const id = b.dataset.id, soon = early(id); if (soon && !(HOLD[id] && A.screen === 'office' && !A.sheet)) return; press = { id, soon, el: b, on: true, pid: e.pointerId, t: A.t, hold: HOLD[id], r: b.getBoundingClientRect() }; b.classList.add('down');
  try { b.releasePointerCapture(e.pointerId); } catch (q) { /* it was not held */ }
});
const slip = (e, r) => { const d = look.button_slip; return e.clientX < r.left - d || e.clientX > r.right + d || e.clientY < r.top - d || e.clientY > r.bottom + d; };
addEventListener('pointermove', e => { if (press && e.pointerId === press.pid && slip(e, press.r)) letGo(); });
addEventListener('pointerup', e => { lastUp = performance.now(); if (scene === 'play') A.touched = A.t; if (!press || e.pointerId !== press.pid) return; const p = press, ok = !slip(e, p.r) && !p.held && !p.soon; /* too soon for a tap, but holding still works */ letGo(); if (ok && find(p.id)) act(p.id); }, true);
addEventListener('pointercancel', e => { lastUp = performance.now(); if (press && e.pointerId === press.pid) letGo(); }, true);
$('ui').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b || performance.now() - lastUp < 700) return; touched(true); if (early(b.dataset.id)) return; act(b.dataset.id); }); // a keyboard or a screen reader
for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, e => { if (on3d()) e.preventDefault(); }, { passive: false }); document.addEventListener('contextmenu', e => e.preventDefault());

function key(code) {
  const hit = id => { const b = find(id); if (b) act(id); return !!b; }, office = A.screen === 'office', row = office ? headRow() : A.screen === 'details' ? A.sel : null;
  dirty = true; if (code === 'KeyM') { setMuted(!Sound.muted); return; }
  if (code === 'Enter') return hit('primary') || hit('next') || hit('back'); if (scene !== 'play') return;
  if (code === 'Escape') { if (A.card) closeCard(); else if (['grow', 'month'].includes(A.sheet)) shut_(); else if (!A.sheet) hit('back'); return; }
  if (A.sheet) return; if (code === 'KeyB' && row !== null) hit('buy' + row); else if (code === 'KeyS' && row !== null) hit('sell' + row); else if (code === 'KeyU') hit('undo');
  else if (code === 'Space') { if (office) DO.pause(); } else if (code === 'KeyT') { if (!office) back(); else hit('trade'); } else if (code === 'KeyN') hit('next'); else if (code === 'KeyG') hit('grow');
  else if (A.screen === 'details' && (code === 'ArrowLeft' || code === 'ArrowRight')) hit(code === 'ArrowLeft' ? 'prev' : 'nextco');
  else if (office) {
    const s = look.key_slide, d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[code]; if (d) { if (A.card) closeCard(true); A.seen.look = true; return Cam.slide(d[0], d[1]); }
    if (code === 'Equal' || code === 'NumpadAdd') zoomBy(1); else if (code === 'Minus' || code === 'NumpadSubtract') zoomBy(-1); else if (code === 'KeyQ') turnBy(-1); else if (code === 'KeyE') turnBy(1); else if (code === 'Digit0' || code === 'Numpad0') DO.home();
  }
}
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.code === 'Tab') return; const f = document.activeElement, own = f && f.matches && f.matches('button:focus-visible') && (e.code === 'Enter' || e.code === 'Space'), arrow = e.code.startsWith('Arrow'); Sound.start(); if (own) return;
  if (e.repeat && !(arrow && A.screen === 'office' && !A.sheet)) return; if (e.code === 'Space' || arrow && (A.screen === 'office' && !A.sheet || A.screen === 'details' && /Left|Right/.test(e.code))) e.preventDefault();
  if (Cam.auto) Cam.leave(); if (e.code === 'Enter') e.preventDefault(); if (scene === 'play' && A.t < A.guard && e.code === 'Enter') return; key(e.code);
});
const away = () => { Cam.drop(); letGo(); Sound.rest(); if (scene === 'play') { if (S.phase === 'month') A.hold = true; dirty = true; save(true); } };
document.addEventListener('visibilitychange', () => { if (document.hidden) away(); else { Sound.wake(); if (!on3d()) World.render(Cam.camera); } });
addEventListener('pagehide', away); addEventListener('resize', () => { fit(); draw(); if (!on3d()) World.render(Cam.camera); }); // a new size empties the picture behind the glass, so it is drawn once more

// ---- What a check can read and drive (?manual=1 stops the loop; players never see it)
window.game = {
  get scene() { return scene; }, get state() { return S; }, get ui() { return A; }, get events() { return events; }, get cam() { return Cam; }, get world() { return World; },
  press(code) { key(code); }, hold() {},
  step(n = 1, picture = true) { for (let i = 0; i < n; i++) update(STEP); if (picture) { dirty = true; paint(); draw(); } },
  /** Everything that can be tapped now, in css px. */
  buttons() { if (dirty) paint(); const out = []; for (const b of document.querySelectorAll('[data-id]')) { if (b.classList.contains('tabto') || b.closest('[inert]')) continue; const r = b.getBoundingClientRect(); if (!r.width) continue; const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!top || !b.contains(top)) continue; out.push({ id: b.dataset.id, x: r.left, y: r.top, w: r.width, h: r.height, text: b.textContent.trim() || b.getAttribute('aria-label') || '' }); } return out; },
};

$('ui').innerHTML = '<div id="bubbles"></div><div id="office"></div><nav id="list"></nav><div id="page"></div><div id="ghosts" inert aria-hidden="true"></div><div id="cover"></div><div id="title"></div>';
for (const k of LOOK.MOTION) document.documentElement.style.setProperty('--' + k.replace('_', '-'), look[k] + 's'); if (manual) document.documentElement.classList.add('still'); World.init($('world')); loadLocal(); showSaved();
Cam.init($('world'), {
  down: () => touched(), tap: tapWorld, placing: () => false, put() {},
  moved() { if (scene !== 'play') return; A.seen.look = true; A.dive = null; dirty = true; if (A.card) closeCard(true); },
});
fit(); Cam.drifting(true); Cam.home(true); Cam.drifting(true); loadCloud();
if (params.get('scene') === 'play') begin(true);
last = clock.now(); for (let i = 0; i < 2; i++) update(STEP); dirty = true; draw();
if (!manual) { requestAnimationFrame(frame); setInterval(() => { if (!document.hidden && clock.now() - last > 0.1) tick(); }, 50); }
