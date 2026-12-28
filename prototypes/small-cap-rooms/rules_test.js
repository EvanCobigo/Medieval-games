// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is an office with one job an area, and news you must open, a better way to practice?
// Date: 2026-12-28
// The rules of design/RULES.md that need no screen: same market as the old game, no story outside the News desk,
// rumors kept secret until they are due, clients, staff, undo and saves. Goals that take many runs (its tests 2 to 5)
// are in balance_test.js.
//   node prototypes/small-cap-rooms/rules_test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
globalThis.window = globalThis;
require('./config.js'); require('./sim.js');
const { Sim, CONFIG } = globalThis, { FUND, BOND } = Sim, v = k => CONFIG[k].value;
const old = {}; { const box = { window: old, console }; vm.createContext(box); for (const f of ['config.js', 'sim.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../small-cap-direct', f), 'utf8'), box); }

const SEEDS = 20, MONTHS = 240, RICH = 1e6, CENT = 0.01;
let failed = 0, checks = 0;
const need = (ok, what) => { checks++; if (!ok) failed++; console.log((ok ? 'ok    ' : 'FAIL  ') + what); };
const near = (a, b, e = CENT) => Math.abs(a - b) <= e, copy = S => JSON.parse(JSON.stringify(S)), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (r, a) => a[Math.floor(r() * a.length)], person = (S, id) => Sim.people(S).find(p => p.id === id);
/** Run with other tuning values, then put them back. */
function tuned(values, f) { const was = {}; for (const k in values) { was[k] = v(k); CONFIG[k].value = values[k]; } try { return f(); } finally { for (const k in was) CONFIG[k].value = was[k]; } }
/** A firm with money to spend and every person and room open. */
const rich = seed => { const S = Sim.newRun(seed); S.cash = RICH; S.best = RICH; S.h.base = RICH; return S; };
/** Everything a screen can call that is not the News desk. */
const outside = S => ({ unread: Sim.unread(S), crash: Sim.crashKnown(S), people: Sim.people(S), prospects: Sim.prospects(S), book: Sim.clientBook(S), accounts: Sim.accounts(S), holdings: Sim.yearHoldings(S), report: Sim.yearReport(S), rooms: Sim.roomsToBuild(S),
  rows: Sim.rows(S), yours: Sim.rows(S, true), quotes: Sim.PEOPLE.map(p => Sim.quoteLetGo(S, p.id)), views: [...Array(Sim.ASSETS).keys()].map(i => [Sim.info(S, i), Sim.view(S, i), Sim.facts(S, i)]) });
const words = o => { const out = []; JSON.stringify(o, (k, x) => { if (typeof x === 'string') out.push(x); return x; }); return out; };
function meddle(S, r) {
  for (let n = 0; n < 4; n++) {
    const u = r(), i = Math.floor(r() * Sim.ASSETS);
    if (u < 0.3) Sim.buy(S, i, S.cash * r()); else if (u < 0.5) Sim.sell(S, i, r()); else if (u < 0.55) Sim.venture(S, n % 2, Sim.maxVenture(S)); else if (u < 0.65) Sim.hire(S, pick(r, Sim.PEOPLE).id);
    else if (u < 0.7) Sim.letGo(S, pick(r, Sim.PEOPLE).id); else if (u < 0.8) Sim.invite(S, n % 2); else if (u < 0.85) Sim.build(S, pick(r, Sim.ROOMS).id); else if (u < 0.9) Sim.readNews(S); else { Sim.stories(S); outside(S); }
  }
}

// ---- Long runs: one market, no leaks, clean words, one pop-up, a save that goes on the same
{
  const LEAN = v('story_lean'); CONFIG.story_lean.value = 0.15; // the old rumors leaned, and tipped the player: design/RULES.md, section 10
  let prices = 0, texts = 0, leak = '', pops = 0, sums = 0, seen = 0, reload = 0, ugly = '', reads = 0, book = 0, crashLeak = 0, falls = 0, order = 0, stories = 0;
  const UGLY = /[\u2013\u2014{}]|undefined|NaN|null|Infinity|\b(buy now|you should|should buy|should sell|good time|recommend|looks (strong|weak)|bargain|undervalued|colour|favour|neighbour)/i;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const S = Sim.newRun(seed), O = old.Sim.newRun(seed), r = rng(seed); let twin = null;
    if (!same(S.hist, O.hist)) prices++;
    for (let m = 1; m <= MONTHS; m++) {
      S.cash = Math.max(S.cash, RICH); O.cash = RICH; if (m === 60 + seed) twin = copy(S); if (twin) twin.cash = S.cash;
      const was = S.seen, a = rng(seed * 1000 + m), b = rng(seed * 1000 + m); meddle(S, a); if (twin) meddle(twin, b);
      if (S.seen !== was && S.news.length && S.seen !== S.news[S.news.length - 1].n) seen++;
      const seenNow = S.seen, base = S.h.base, ev = Sim.nextMonth(S), had = old.Sim.nextMonth(O); if (twin) Sim.nextMonth(twin);
      if (S.seen !== seenNow) seen++;
      if (!same(S.p, O.p) || S.month !== m) prices++;
      const here = S.news.filter(e => e.month === m).map(e => e.text), then = had.filter(e => ['crash', 'jump', 'wave', 'news', 'bust', 'list'].includes(e.type)).map(e => e.text), mine = S.news.filter(e => e.month === m && e.type !== 'venture').map(e => e.text);
      stories += here.length; if (!same(mine.sort(), then.sort())) texts++;
      if (ev.filter(e => e.pop).length > 1 || (ev.some(e => ['year', 'warn', 'goal', 'over', 'done'].includes(e.type)) && !ev.some(e => e.pop))) pops++;
      if (ev.some(e => e.type === 'fall') !== (S.made.invest <= -v('pause_fall') * base && S.phase !== 'over')) falls++;
      for (const l of [Sim.monthLines(S), Sim.yearLines(S)]) if (l.lines.length !== 4 || !near(l.lines.reduce((q, x) => q + x.amount, 0), l.total)) sums++;
      if (!near(Sim.monthLines(S).total, S.worthLog[m] - base)) sums++;
      if (S.crash && Sim.unread(S) && S.news.some(e => e.type === 'crash' && e.n > S.seen) && Sim.crashKnown(S)) crashLeak++;
      if (!near(S.walk + S.book.reduce((q, x) => q + x.money, 0), S.clients) || S.book.length > v('reach_most')) book++;
      if (twin && !same(S, twin)) { reload++; twin = null; }
      if (m % 5 === 0) {
        const before = JSON.stringify(S), out = outside(S), st = Sim.stories(S); if (JSON.stringify(S) !== before) reads++;
        const said = words([out, ev]).join('\n'), bad = S.news.find(e => e.type !== 'first' && said.includes(e.text)); if (bad) leak = leak || bad.text;
        const w = [...words([out, ev, st])].find(t => UGLY.test(t) || t.length > 130); if (w) ugly = ugly || w;
        if (st.some((e, k) => k && e.n >= st[k - 1].n) || st.length !== S.news.length || st.some(e => m - e.month >= v('news_keep')) || st.filter(e => e.unread).length !== Sim.unread(S)) order++;
        const names = Sim.rows(S).filter(q => !q.closed && !q.startup).map(q => q.name); if (!same(names, names.slice().sort()) || Sim.rows(S).findIndex(q => q.closed) >= 0 && Sim.rows(S).slice(Sim.rows(S).findIndex(q => q.closed)).some(q => !q.closed)) order++;
      }
    }
  }
  CONFIG.story_lean.value = LEAN;
  need(!prices, `same prices as the old game with its old rumors, ${SEEDS} seeds, ${MONTHS} months, whatever the player does`);
  need(!texts, `the same events and words too (${(stories / SEEDS / MONTHS).toFixed(1)} stories a month)`);
  need(!leak, 'no story text in any call but stories()' + (leak ? ': ' + leak : ''));
  need(!crashLeak, 'crashKnown() is silent while the story is unread');
  need(!reads, 'calls for the screens change nothing');
  need(!seen, 'only readNews moves S.seen');
  need(!order, 'stories run newest first for two years, the trading list A to Z with closed ones last');
  need(!ugly, 'words are short, plain and complete' + (ugly ? ': ' + ugly : ''));
  need(!pops, 'one pop-up a month at most, and none lost');
  need(!falls, 'the clock pauses exactly when investments cost a tenth of the firm');
  need(!sums, 'the four lines add up, for the month and for the year');
  need(!book, 'small clients and the book add up to client money');
  need(!reload, 'a run saved and loaded goes on the same');
}

// ---- News
{
  const S = Sim.newRun(4), first = Sim.stories(S); need(first[0].text === 'Your firm opens today' && first.every(e => e.unread && e.month > -3) && Sim.unread(S) === first.length, `a new run starts with ${first.length} unread stories`);
  const n = first.length; need(Sim.readNews(S) === n && Sim.unread(S) === 0 && Sim.stories(S).every(e => !e.unread) && Sim.readNews(S) === 0, 'opening the desk reads them all');
}
{
  // The truth: nobody to check, then Odette. Flipping the hidden answer must change nothing until the rumor is due.
  let early = 0, late = 0, alone = 0, wrong = 0, right = 0, n = 0; const wait = v('rumor_check');
  for (let seed = 1; seed <= 5; seed++) {
    const S = rich(seed); for (let m = 0; m < 40; m++) { S.cash = RICH; Sim.nextMonth(S); }
    const flip = copy(S); for (const k in flip.h.real) flip.h.real[k] = !flip.h.real[k];
    if (Sim.stories(S).some(e => e.checked !== null) || !same([outside(S), Sim.stories(S)], [outside(flip), Sim.stories(flip)])) alone++;
    Sim.hire(S, 'odette'); Sim.hire(flip, 'odette'); if (!same(outside(S), outside(flip))) early++;
    const a = Sim.stories(S), b = Sim.stories(flip);
    a.forEach((e, k) => { const due = e.type === 'news' && S.month - e.month >= wait; if (due) { n++; if (e.checked !== S.h.real[e.n] || b[k].checked === e.checked) late++; if (e.checked) right++; else wrong++; if (!/^Odette checked/.test(e.note)) late++; } else if (e.checked !== null || !same(e, b[k])) early++; });
    if (S.news.some(e => 'real' in e)) early++;
  }
  need(!alone, 'without Odette no rumor is ever checked, and nothing differs'); need(!early, `with her, nothing shows before ${wait} months`); need(!late && right && wrong, `then ${n} rumors are checked: ${right} true, ${wrong} nothing`);
}

// ---- Undo
{
  const S = Sim.newRun(5), was = copy(S); Sim.buy(S, FUND, 1000); Sim.readNews(S); const back = Sim.undo(S, was);
  need(back && back.cash === was.cash && !back.lots[FUND].length && back.seen === S.seen && Sim.unread(back) === 0, 'undo takes the order back and keeps the news read');
  const late = f => { const T = rich(5), w = copy(T); f(T); return Sim.undo(T, w); };
  need([T => Sim.hire(T, 'odette'), T => Sim.build(T, 'desk'), T => Sim.invite(T, 0), T => Sim.nextMonth(T)].every(f => late(f) === null), 'no undo after hiring, building, inviting or the next month');
}

// ---- Clients
{
  const A = Sim.newRun(6), B = Sim.newRun(6), P = Sim.prospects(A); need(P.list.length === 2 && P.list[0].kind === 'patient' && P.list[1].kind === 'demanding' && same(P, Sim.prospects(B)), 'two people a quarter, the same for the same seed');
  const cash = A.cash, q = P.list[0]; need(Sim.invite(A, 0) && near(A.cash, cash - q.cost) && near(A.clients, v('start_clients') + q.brings) && near(q.brings, 150000 * v('reach_patient'), 1), `inviting brings ${q.brings} for ${q.cost}`);
  need(!Sim.invite(A, 0) && !Sim.invite(A, 1) && Sim.prospects(A).left === 0 && Sim.prospects(A).list[1].why === 'More in April', 'one a quarter without Bram');
  const before = Sim.prospects(A).list.map(x => x.name); Sim.nextMonth(A); Sim.nextMonth(A); need(same(before, Sim.prospects(A).list.map(x => x.name)), 'they wait out the quarter'); Sim.nextMonth(A);
  need(Sim.prospects(A).left === 1 && !Sim.prospects(A).list.some(x => before.includes(x.name)), 'April brings two new people');
  const C = rich(6); Sim.hire(C, 'bram'); need(Sim.invite(C, 0) && Sim.invite(C, 1) && !Sim.invite(C, 1), 'two a quarter with Bram'); Sim.letGo(C, 'bram'); need(C.book.length === 2, 'letting him go takes nobody back');
}
tuned({ reach_patient: 0.08, reach_cost: 0.01 }, () => { // the worked example of RULES.md, with its own first values
  const S = Sim.newRun(7); Sim.buy(S, FUND, 9000); const q = Sim.prospects(S).list[0]; Sim.invite(S, 0); const total = S.clients; Sim.nextMonth(S); const k = S.youLog[1], book = 12000 * k, walk = 40000 * k + v('client_new') * (150000 - 52000 * k);
  need(q.brings === 12000 && q.cost === 120 && total === 52000 && near(S.book[0].money, book) && near(S.walk, walk), 'the worked example: 12,000 for 120, then both shares move as written');
});
tuned({ reach_patient: 0.3 }, () => { const S = rich(8); S.walk = S.clients = 120000; const q = Sim.prospects(S).list[0]; need(!q.can && q.why === 'Needs $45,000 of room' && !Sim.invite(S, 0), 'they must fit in the free room'); });
{
  const S = rich(9); let most = 0; Sim.hire(S, 'bram'); for (let m = 0; m < 60; m++) { S.cash = RICH; for (const k of [0, 1]) Sim.invite(S, k); most = Math.max(most, S.book.length); S.walk = S.clients = 0; for (const b of S.book) { b.behind = 0; b.money = 1; } if (S.book.length >= v('reach_most')) break; Sim.nextMonth(S); }
  S.invited = 0; S.asks.forEach(a => { a.invited = false; }); const p = Sim.prospects(S); need(most === v('reach_most') && p.list.every(x => x.why === 'Client book is full') && !Sim.invite(S, 0), `the book is full at ${most}`);
}
{
  // Behind the market for long enough: make the last three years look bad and wait
  const wait = (kind, posy) => { const S = rich(10); S.month = 0; if (posy) Sim.hire(S, 'posy'); Sim.invite(S, kind === 'patient' ? 0 : 1); let n = 0; while (S.book.length && n < 80) { S.cash = RICH; for (let k = 0; k < S.youLog.length; k++) S.youLog[k] = Math.pow(0.9, k); Sim.nextMonth(S); if (S.month > 12) n++; } return { n, S }; };
  const a = wait('patient'), b = wait('demanding'), c = wait('demanding', true); need(a.n === v('patient_wait') && b.n === v('demanding_wait') && c.n === v('demanding_wait') + v('posy_wait'), `never in the first year, then patient ${a.n} months, demanding ${b.n}, ${c.n} with Posy`);
  const said = Sim.clientBook(b.S).left; need(said.length === 1 && said[0].endsWith(`left. You were behind the market for ${b.n} months.`), `and the desk says so: ${said[0]}`); for (let k = 0; k < 3; k++) { b.S.cash = RICH; Sim.nextMonth(b.S); } need(!Sim.clientBook(b.S).left.length, 'for one quarter');
}

// ---- People and rooms
{
  const S = Sim.newRun(11); need(!person(S, 'bram').open && !Sim.hire(S, 'bram') && person(S, 'bram').why === 'Opens when the firm is worth $12,000', 'Bram waits for $12,000'); S.cash = 0;
  const was = copy(S); need(person(S, 'odette').why === 'No cash' && !Sim.hire(S, 'odette') && !Sim.hire(S, 'nobody') && !Sim.hire(S) && !Sim.build(S, 'desk') && !Sim.invite(S, 0) && same(S, was), 'no cash, no hiring, building or inviting, and nothing changes'); S.cash = 100; need(person(S, 'odette').why === 'Needs $300', 'the button says what it takes');
}
{
  const S = rich(12), room = Sim.clientRoom(S), bills = Sim.billsNow(S); for (const p of Sim.PEOPLE) { const q = person(S, p.id), c = S.cash; need(Sim.hire(S, p.id) && near(S.cash, c - q.price) && !Sim.hire(S, p.id), `${p.name} joins for ${q.price}, then ${q.pay} a month`); }
  need(Sim.clientRoom(S) === room + Sim.PEOPLE.reduce((a, p) => a + v(p.id + '_room'), 0) && Sim.billsNow(S) === bills + Sim.PEOPLE.reduce((a, p) => a + v(p.id + '_wage'), 0), 'five people, five rooms, five wages');
  need(near(Sim.quoteBuy(S, 0, 1000).fee, 1000 - 1000 / (1 + v('idris_fee'))) && Sim.quoteBuy(S, BOND, 1000).fee === 0, 'Idris cuts the trading fee'); Sim.letGo(S, 'idris'); need(near(Sim.quoteBuy(S, 0, 1000).fee, 1000 - 1000 / (1 + v('trade_fee'))), 'and it goes back without him');
  Sim.buy(S, 0, 5000); Sim.buy(S, 7, 5000); Sim.nextMonth(S); const made = Sim.yearHoldings(S); need(made.length === 2 && made[0].name === 'Butterby Bakeries' && near(made[0].made, Sim.view(S, 0).made), 'Mabel lists what each holding made, A to Z'); Sim.letGo(S, 'mabel'); need(Sim.yearHoldings(S) === null, 'and nobody does without her');
  need(S.rooms.includes('mabel') && S.rooms.includes('idris'), 'furniture stays'); Sim.hire(S, 'mabel'); need(S.rooms.filter(k => k === 'mabel').length === 1, 'and comes once');
}
{
  const S = rich(13); Sim.hire(S, 'odette'); Sim.hire(S, 'bram'); S.month = 120; const q = Sim.quoteLetGo(S, 'bram'); need(q.cost === 22 && q.room === 50000 && q.text === 'Sure? Costs $22', 'in year 11 letting Bram go costs $22');
  S.walk = S.clients = 300000; need(near(Sim.quoteLetGo(S, 'bram').over, 25000), 'and leaves 25,000 too much client money'); const c = S.cash; Sim.letGo(S, 'bram'); need(near(S.cash, c - 22) && Sim.clientRoom(S) === 275000 && !Sim.letGo(S, 'bram'), 'his room goes, once');
  S.month = 0; const k0 = S.youLog.length - 1; Sim.nextMonth(S); const k = S.youLog[k0 + 1] / S.youLog[k0], grown = 300000 * k; need(near(S.clients, grown - v('client_great') * (grown - 275000)), '5% of the extra leaves in a month');
  const poor = Sim.newRun(13); Sim.hire(poor, 'odette'); poor.cash = 0; need(!Sim.letGo(poor, 'odette') && Sim.quoteLetGo(poor, 'odette').why === 'Needs $90', 'without cash for the last pay she stays');
}
{
  const S = rich(14); need(Sim.roomsToBuild(S).every(q => { const c = S.cash, room = Sim.clientRoom(S); return q.can && Sim.build(S, q.id) && near(S.cash, c - q.price) && Sim.clientRoom(S) === room + q.room && !Sim.build(S, q.id); }), 'four rooms, each built once');
  const p = Sim.prospects(S).list[0]; need(near(p.brings, Sim.clientRoom(S) * v('reach_patient') * v('reach_meeting'), 1), 'the meeting room makes invited clients bring more');
}
console.log(`\n${failed ? failed + ' of ' + checks + ' checks failed' : 'All ' + checks + ' checks passed'}`); process.exit(failed ? 1 : 0);
