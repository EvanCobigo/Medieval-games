// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is one headline, one decision and two taps a better loop, with real sound?
// Date: 2026-12-28
// Plays full 240-month runs of the page's own market (sim.js, config.js) with simple habits, on the same seeds,
// and checks that research with a spread usually wins, that nothing readable gives the future away, and that the
// books balance. Habits never see S: only the public functions, through seat().
//   node prototypes/small-cap-direct/balance_test.js [runs]
'use strict';
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
globalThis.window = globalThis;
require('./config.js'); require('./sim.js');
const { Sim, CONFIG } = globalThis, RUNS = Number(process.argv[2]) || 1000, THREADS = 4, { FUND, GOLD, BOND } = Sim;

// ---- Limits. A habit "usually loses" when research beats it on more than this share of seeds.
const USUALLY = 0.6, SURE = 0.9, MAX_MONTH_R2 = 0.03, MAX_YEAR_R2 = 0.10, MAX_HIT = 0.60;

const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const at = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))], mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);

/** What a player can see and do, and nothing else. */
function seat(S, firm) {
  return { mem: {}, get month() { return S.month; }, get cash() { return S.cash; }, get worth() { return Sim.worth(S); }, crash: 0,
    get head() { return S.head; }, view: i => Sim.view(S, i), has: i => S.lots[i].reduce((a, l) => a + l[0], 0) * S.p[i], held: i => S.month - S.lots[i][0][2], open: i => i >= FUND || S.co[i].gone === false, get live() { return [...Array(12).keys()].filter(i => S.co[i].gone === false); },
    buy: (i, d) => Sim.buy(S, i, d), sell: (i, q) => Sim.sell(S, i, q), shot: k => Sim.venture(S, k, Math.floor(Math.min(Sim.maxVenture(S), S.cash - 700))),
    get keep() { return firm ? 150 + 4 * Math.max(0, Sim.billsNow(S) - Sim.feeNow(S)) : 0; } };
}
/** Trade toward wanted shares of net worth. patient: months before anything is sold. trim: sell down only past this many times the target. */
function toward(G, want, patient = 0, trim = 2.5) {
  const W = G.worth, gap = Array(15).fill(0);
  for (let i = 0; i < 15; i++) {
    const v = G.has(i), t = (want[i] || 0) * W; if (!t && !v) continue;
    if (v && G.held(i) >= patient) { if (!t) { G.sell(i, 1); continue; } if (v > t * trim) G.sell(i, 1 - t / v); }
    gap[i] = G.open(i) ? Math.max(0, t - v) : 0;
  }
  const spare = G.cash - G.keep, all = gap.reduce((a, b) => a + b, 0);
  if (spare > 20 && all > 0) gap.forEach((g, i) => { if (g > 0) G.buy(i, g * Math.min(1, spare / all)); });
}
/** What a careful reader makes of a company page: earnings trend, price against earnings, debt, and Odette. */
function read(G, i) {
  const v = G.view(i), b = v.bars, n = b.length; let s = 0;
  if (n >= 2) s += 0.6 * Math.log(b[n - 1].eps / b[n - 2].eps); if (n >= 4) s += 0.4 * Math.log(b[n - 1].eps / b[n - 4].eps) / 3;
  if (n) s -= 0.15 * Math.log(v.p / b[n - 1].eps / 15);
  return s - (v.deep ? 0.5 : 0) + (v.hunch ? (v.hunch === 'up' ? 0.15 : -0.15) : 0);
}
const equal = (list, share) => Object.fromEntries(list.map(i => [i, share / list.length]));
const byYear = (G, sign) => G.live.filter(i => G.view(i).year !== null).sort((a, b) => sign * (G.view(b).year - G.view(a).year)).slice(0, 3);
/** "Pays 2.8% a year", to the one decimal the page prints. */
const shown = (G, i) => Math.round(G.view(i).pays * 1000) / 1000;
const HABITS = {
  'researched spread': (G) => {
    if (G.month % 3) return;
    const list = G.live.map(i => [read(G, i) + (G.has(i) ? 0.05 : 0), i]).sort((a, b) => b[0] - a[0]).slice(0, 8).map(x => x[1]);
    toward(G, { ...equal(list, 0.6), [FUND]: 0.3, [GOLD]: 0.05, [BOND]: 0.05 }, 12);
  },
  'one random stock': (G, r) => { const M = G.mem; if (M.i === undefined || !G.open(M.i)) M.i = G.live[Math.floor(r() * G.live.length)]; toward(G, { [M.i]: 1 }, 1e9); },
  'constant trading': (G, r) => { for (const i of G.live) if (G.has(i)) G.sell(i, 1); toward(G, { [G.live[Math.floor(r() * G.live.length)]]: 1 }); },
  'constant, spread': (G, r) => { for (const i of G.live) if (G.has(i)) G.sell(i, 1); toward(G, equal(G.live.map(i => [r(), i]).sort((a, b) => a[0] - b[0]).slice(0, 5).map(x => x[1]), 1)); },
  'cash only': () => {},
  'fund only': G => toward(G, { [FUND]: 1 }, 1e9),
  'spread, no research': G => toward(G, equal(G.live, 1), 1e9),
  'same mix, no research': G => toward(G, { ...equal(G.live, 0.6), [FUND]: 0.3, [GOLD]: 0.05, [BOND]: 0.05 }, 1e9),
  'long shots only': G => { for (const k of [0, 1]) G.shot(k); },
  'last year\'s winners': G => { if (G.month % 12 === 0) G.mem.w = equal(byYear(G, 1), 1); toward(G, G.mem.w, 12); },
  'last year\'s losers': G => { if (G.month % 12 === 0) G.mem.w = equal(byYear(G, -1), 1); toward(G, G.mem.w, 12); },
  // tricks: ways to read the numbers rather than the firms
  'trick: buy the crash': G => { if (G.crash) G.mem.until = G.month + 36; toward(G, { [G.month < (G.mem.until || 0) ? FUND : BOND]: 1 }); },
  'trick: fund by payout': G => { const y = shown(G, FUND), M = G.mem; if (y >= 0.028) M.in = true; if (y <= 0.024) M.in = false; if (M.in === undefined) M.in = y >= 0.026; toward(G, { [M.in ? FUND : BOND]: 1 }); },
  'trick: top payout': G => { if (G.month % 12 === 0) G.mem.w = equal(G.live.map(i => [shown(G, i), i]).sort((a, b) => b[0] - a[0]).slice(0, 4).map(x => x[1]), 1); toward(G, G.mem.w, 12); },
  'trick: rich payout': G => { // the fund for a year, then each January the four firms that pay most against their own usual so far
    const M = G.mem.s = G.mem.s || {}; for (const i of G.live) { const y = shown(G, i), k = G.view(i).key, q = M[k] = M[k] || []; if (y > 0) q.push(y); }
    if (G.month < 12) return toward(G, { [FUND]: 1 });
    if (G.month % 12 === 0) G.mem.w = equal(G.live.map(i => { const q = M[G.view(i).key], y = shown(G, i); return [q.length > 5 && y > 0 ? y / mean(q) : 0, i]; }).sort((a, b) => b[0] - a[0]).slice(0, 4).map(x => x[1]), 1);
    toward(G, G.mem.w, 12);
  },
};
// ---- One headline, one decision. The page's own headline, answered with one slice.
const follow = (G, sign) => {
  const slice = G.worth / 10, spare = () => G.cash - G.keep, h = G.head; if (G.month === 0 && spare() > 20) G.buy(FUND, spare()); if (!['crash', 'jump', 'wave', 'news'].includes(h.type)) return;
  if (h.type === 'crash') { if (sign < 0) { const d = Math.min(slice, spare()); if (d > 20) G.buy(FUND, d); } else { const v = G.has(FUND); if (v) G.sell(FUND, Math.min(1, slice / v)); } return; }
  const i = h.i; if (!G.open(i)) return;
  if ((h.up ? 1 : -1) * sign > 0) { if (spare() < slice && G.has(FUND)) G.sell(FUND, Math.min(1, slice / G.has(FUND))); const d = Math.min(slice, spare()); if (d > 20) G.buy(i, d); } else if (G.has(i) > 1) { G.sell(i, 1); const d = spare(); if (d > 20) G.buy(FUND, d); }
};
/** Starts in the fund. Each headline: look at its two facts, move one small slice from the fund into a healthy firm, and sell only a firm deep in debt or two years into falling profit. */
const calm = (G, part) => {
  const spare = () => G.cash - G.keep, h = G.head; if (G.month === 0 ? spare() > 20 : spare() > G.worth / 20) G.buy(FUND, spare()); if (!['jump', 'wave', 'news'].includes(h.type) || !G.open(h.i)) return;
  const i = h.i, v = G.view(i), b = v.bars, n = b.length; if (n < 2) return; const g = v.profit, g2 = n > 2 ? b[n - 2].eps / b[n - 3].eps - 1 : 0, has = G.has(i), slice = G.worth * part;
  if (has > 1 && (v.deep || g < -0.05 && g2 < -0.05)) { G.sell(i, 1); G.buy(FUND, spare()); } else if (g > 0.05 && !v.deep && has < slice * 1.5 && G.has(FUND) > G.worth * 0.3) { G.sell(FUND, Math.min(1, slice / G.has(FUND))); G.buy(i, Math.min(slice, spare())); }
};
Object.assign(HABITS, { 'patient headlines, 5%': G => calm(G, 0.05), 'patient headlines, 10%': G => calm(G, 0.1), 'obey the headline': G => follow(G, 1), 'do the opposite': G => follow(G, -1) });
/** Careful, spread-out investing, in three forms. These should win; whether reading beats not reading is printed, not required. */
const CAREFUL = ['researched spread', 'spread, no research', 'same mix, no research'];
const EXTRA = n => n.startsWith('trick') || n === 'constant, spread'; // on an eighth of the seeds, to keep this under a minute
const NO_STAFF = new Set(['cash only', 'long shots only']); // staff earns them nothing, so they are spared the wage

/** Every habit grows the office the same way: the next open step, once clients fill the room there is, paid for out of the biggest thing owned. */
function grow(S, G) {
  if (S.clients < Sim.clientRoom(S) * 0.9) return; const s = Sim.steps(S).filter(q => q.open && !q.done).sort((a, b) => a.price - b.price)[0]; if (!s || G.worth < s.price * 6) return;
  const lack = s.price + G.keep - S.cash; if (lack > 0) { const i = [...Array(15).keys()].filter(q => G.open(q)).sort((a, b) => G.has(b) - G.has(a))[0]; if (G.has(i) > lack) G.sell(i, Math.min(1, lack * 1.3 / G.has(i))); }
  Sim.buyRoom(S, s.id);
}
function play(name, seed, firm, watch) {
  const S = Sim.newRun(seed), G = seat(S, firm), r = rng(seed * 31 + 7);
  while (S.phase === 'month') {
    if (!NO_STAFF.has(name)) { if (!S.analyst) Sim.hire(S); if (firm && S.month >= 12) grow(S, G); }
    HABITS[name](G, r);
    const ev = Sim.nextMonth(S); G.crash = ev.some(e => e.type === 'crash');
    if (watch) watch(S, ev);
  }
  return S;
}
function runHabits({ from, to, firm }) {
  if (!firm) for (const k of ['client_fee', 'start_clients', 'rent', 'wage', 'hire_fee', 'floor_worth', 'warn_worth']) CONFIG[k].value = 0;
  const out = {}, pace = { months: 0, stops: {}, events: {}, wrong: {}, quiet: [] };
  for (const name in HABITS) {
    const o = out[name] = { s: [], w: [], y: [], end: [], g1: [], g2: [] }; let last = 0;
    for (let s = from; s < (EXTRA(name) ? from + Math.ceil((to - from) / 8) : to); s++) {
      o.s.push(s); const S = play(name, s, firm, name === 'researched spread' && ((S, ev) => {
        pace.months++; if (S.month === 1) last = 0;
        if (S.head.wait) { pace.quiet.push(S.month - last); last = S.month; pace.stops[S.head.type] = (pace.stops[S.head.type] || 0) + 1; }
        for (const e of ev) {
          pace.events[e.type] = (pace.events[e.type] || 0) + 1;
        }
      }));
      o.w.push(Sim.worth(S)); o.y.push(S.youLog[S.youLog.length - 1]); o.end.push(S.phase === 'done' ? 'done' : S.why);
      for (const [k, g] of [['g1', 25e3], ['g2', 1e5]]) o[k].push(S.worthLog.findIndex(w => w >= g));
    }
  }
  return { out, pace };
}

// ---- Can anything on screen tell what comes next? Every readable clue against the next month and the next year.
const CLUES = ['hunch', 'fresh talk', 'jump', 'wave', 'crash', 'month change', 'year change', 'payout', 'payout vs its usual', 'price to earnings', 'last bar', 'corrected bar', 'debt', 'fund payout'];
function runClues({ from, to }) {
  const rows = [], fund = [];
  for (let s = from; s < to; s++) {
    const S = Sim.newRun(s), logs = [], usual = {}; Sim.hire(S); S.cash = 1e9; let ev = [];
    while (S.phase === 'month') {
      const F = Sim.view(S, FUND), row = { p: S.p.slice(), key: S.co.map(c => c.gone === false ? c.key : null), x: [], line: [], fx: [F.pays, ev.some(e => e.type === 'crash') ? 1 : 0, F.year || 0, F.month] };
      for (let i = 0; i < 12; i++) {
        if (S.co[i].gone !== false) { row.x.push(null); row.line.push(null); continue; }
        const v = Sim.view(S, i), b = v.bars, n = b.length, q = usual[v.key] = usual[v.key] || []; if (v.pays > 0) q.push(Math.log(v.pays));
        const m = /about ([\d.]+) (month|year)/.exec(v.owes || ''), j = ev.find(e => e.type === 'jump' && e.i === i), w = ev.find(e => e.type === 'wave' && e.sector === i >> 1), t = ev.find(e => e.type === 'news' && e.i === i);
        row.x.push([v.hunch ? (v.hunch === 'up' ? 1 : -1) : 0, 0, j ? Math.sign(j.move) : 0, w ? Math.sign(v.month) : 0, row.fx[1], v.month, v.year || 0, v.pays, v.pays > 0 ? Math.log(v.pays) - mean(q) : 0,
          n ? Math.log(v.p / b[n - 1].eps) : 0, n > 1 ? Math.log(b[n - 1].eps / b[n - 2].eps) : 0, n > 1 && b[n - 2].corrected ? 1 : 0, m ? m[1] / (m[2] === 'year' ? 1 : 12) : 0, F.pays]);
        row.line.push(t ? t.text.split(Sim.COMPANIES[v.key].short).join('{n}') : null);
      }
      logs.push(row); ev = Sim.nextMonth(S);
    }
    logs.push({ p: S.p.slice(), key: S.co.map(c => c.gone === false ? c.key : null) });
    for (let t = 0; t + 12 < logs.length; t++) {
      const A = logs[t], go = (i, n) => { for (let k = 1; k <= n; k++) if (i < 12 && logs[t + k].key[i] !== A.key[i]) return -1; return logs[t + n].p[i] / A.p[i] - 1; };
      fund.push([s, ...A.fx, go(FUND, 1), go(FUND, 12), go(GOLD, 1), go(GOLD, 12)]);
      for (let i = 0; i < 12; i++) if (A.x[i] && (t * 5 + i * 7 + s) % 6 === 0 || A.line[i]) rows.push([s, A.x[i], A.line[i], go(i, 1), go(i, 12)]);
    }
  }
  return { rows, fund };
}
const corr = (x, y) => { const a = mean(x), b = mean(y); let p = 0, q = 0, r = 0; for (let k = 0; k < x.length; k++) { const u = x[k] - a, v = y[k] - b; p += u * v; q += u * u; r += v * v; } return p / Math.sqrt(q * r || 1); };
/** Best straight-line guess from all clues: learned on even seeds, judged on odd ones. */
function guess(X, y, seeds) {
  const n = X[0].length + 1, M = Array.from({ length: n }, () => Array(n + 1).fill(0)), tr = [], te = []; X.forEach((_, k) => (seeds[k] % 2 ? te : tr).push(k));
  const mu = X[0].map((_, j) => mean(tr.map(k => X[k][j]))), sd = mu.map((m, j) => Math.sqrt(mean(tr.map(k => (X[k][j] - m) ** 2))) || 1), z = k => [1, ...X[k].map((v, j) => (v - mu[j]) / sd[j])];
  for (const k of tr) { const a = z(k); for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) M[i][j] += a[i] * a[j]; M[i][n] += a[i] * y[k]; } }
  for (let i = 0; i < n; i++) M[i][i] += 1e-6 * tr.length;
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; }
  const w = M.map((r, i) => r[n] / r[i]), f = te.map(k => z(k).reduce((a, v, i) => a + v * w[i], 0)), t = te.map(k => y[k]), mf = at(f, 0.5), mt = at(t, 0.5), c = corr(f, t);
  return { r2: c * c * Math.sign(c), hit: mean(f.map((v, k) => (v > mf) === (t[k] > mt) ? 1 : 0)) };
}

// ---- Books: a player who does anything at all, checked against a ledger kept here from public numbers only
function runBooks({ from, to }) {
  const bad = {}, no = (w, s, m, d) => { (bad[w] = bad[w] || { n: 0, first: `seed ${s} month ${m} ${d || ''}` }).n++; }; let forced = 0, busts = 0;
  const act = (S, r) => { const n = Math.floor(r() * 4); for (let k = 0; k < n; k++) { const i = Math.floor(r() * 15), u = r(); if (u < 0.55) Sim.buy(S, i, S.cash * [0.01, 0.25, 0.5, 1][Math.floor(r() * 4)]); else if (u < 0.8) { const q = Sim.quoteSell(S, i, 0.5), c = S.cash, g = Sim.sell(S, i, 0.5); if (g && Math.abs(S.cash - c - q.get) > 1e-6) no('a sale pays what was quoted', S.seed, S.month); } else if (u < 0.86) Sim.venture(S, k % 2, Sim.maxVenture(S)); else if (u < 0.93) Sim.hire(S); else if (u < 0.95) Sim.letGo(S); else { const q = Sim.steps(S); Sim.buyRoom(S, q[Math.floor(r() * q.length)].id); } } };
  for (let s = from; s < to; s++) {
    const S = Sim.newRun(s), quiet = Sim.newRun(s), r = rng(s), cut = 1 + s % 200; let twin = null, r2 = null;
    while (S.phase === 'month') {
      if (S.month === cut) { twin = JSON.parse(JSON.stringify(S)); r2 = rng(s + 99); }
      if (S.month < cut) act(S, r); else { const a = rng(s * 1000 + S.month), b = rng(s * 1000 + S.month); act(S, a); act(twin, b); }
      const cash = S.cash, own = S.lots.map(l => l.reduce((a, q) => a + q[0], 0)), due = Sim.billsNow(S), fee = Sim.feeNow(S), was = S.h.base, bonus = cash * CONFIG.cash_rate.value / 12, shots = S.ventures.length;
      const ev = Sim.nextMonth(S); if (twin) Sim.nextMonth(twin); if (quiet.phase === 'month') { quiet.cash = 1e6; Sim.nextMonth(quiet); }
      const m = S.month, all = JSON.stringify(S); forced += ev.some(e => e.type === 'forced') ? 1 : 0; busts += ev.some(e => e.type === 'bust' && e.amount < 0) ? 1 : 0;
      if (/null/.test(JSON.stringify([S.cash, S.p, S.clients, S.worthLog[m], S.youLog[m], S.fundLog[m], S.lots])) || ![S.cash, S.clients, S.worthLog[m], S.youLog[m], ...S.p].every(Number.isFinite)) no('every number is a number', s, m);
      if (S.cash < 0 && S.phase !== 'over') no('cash is never negative', s, m, S.cash); if (S.p.some((p, i) => p < 0 || !(p > 0) && Sim.info(S, i).gone === false)) no('open firms have a price above zero', s, m);
      if (S.p.some((p, i) => p !== quiet.p[i])) no('one seed is one market', s, m);
      if (twin && JSON.stringify(twin) !== all) { no('a reloaded run goes on the same', s, m); twin = null; S.phase = 'stop'; }
      if (!ev.some(e => e.type === 'forced' || e.type === 'over')) {
        let want = cash + bonus + fee - due; for (const e of ev) if (e.type === 'venture') want += e.amount;
        if (Math.abs(want - S.cash) > 0.01) no('cash adds up each month', s, m, `${want} ${S.cash}`);
      }
      const w = S.cash + S.p.reduce((a, p, i) => a + p * S.lots[i].reduce((q, l) => q + l[0], 0), 0) + S.ventures.reduce((a, v) => a + v.put, 0); if (Math.abs(w - S.worthLog[m]) > 0.01) no('net worth is what you own', s, m);
      const q = S.made; if (Math.abs(q.total - (S.worthLog[m] - was)) > 0.01 || Math.abs(q.invest + q.fees - q.bills - q.grow - q.tax - q.total) > 0.01) no('the four lines add up to this month', s, m); if (!S.head || !S.head.text || /[{}]|undefined|NaN/.test(S.head.text)) no('every month has a headline', s, m, S.head && S.head.text);
    }
  }
  return { bad, forced, busts };
}

if (!isMainThread) parentPort.postMessage({ habits: runHabits, clues: runClues, books: runBooks }[workerData.job](workerData));
else (async () => {
  const t0 = Date.now(), job = (job, n, more) => Promise.all(Array.from({ length: THREADS }, (_, k) => new Promise((ok, no) => { const w = new Worker(__filename, { argv: [RUNS], workerData: { job, from: 1 + Math.floor(n * k / THREADS), to: 1 + Math.floor(n * (k + 1) / THREADS), ...more } }); w.on('message', ok); w.on('error', no); })));
  let bad = 0; const need = (ok, what) => { if (!ok) bad++; console.log((ok ? 'ok    ' : 'FAIL  ') + what); }, pc = v => (100 * v).toFixed(0) + '%', k$ = v => '$' + (v / 1e3).toFixed(1) + 'k';
  for (const firm of [false, true]) {
    const parts = await job('habits', RUNS, { firm }), O = {}; for (const p of parts) for (const n in p.out) for (const k in p.out[n]) ((O[n] = O[n] || {})[k] = O[n][k] || []).push(...p.out[n][k]);
    const mode = firm ? 'Whole firm' : 'Investing only'; console.log(`\n${mode}, ${RUNS} runs per habit\n${''.padEnd(24)}research wins   bad / middle / good run          a year   lasts   $25k   $100k   beats fund (tricks: an eighth of the seeds)`);
    const by = n => { const M = new Map(O[n].s.map((s, k) => [s, O[n].w[k]])); return s => M.get(s); }, RS = by('researched spread'), FS = by('fund only'), overFund = {};
    const wins = {}; for (const n in O) { const o = O[n]; wins[n] = mean(o.s.map((s, k) => RS(s) > o.w[k] ? 1 : 0)); overFund[n] = mean(o.s.map((s, k) => o.w[k] > FS(s) ? 1 : 0)); const hit = g => pc(mean(g.map(v => v >= 0 ? 1 : 0)));
      console.log(`${n.padEnd(24)}${(n === 'researched spread' ? '-' : pc(wins[n])).padEnd(16)}${[0.1, 0.5, 0.9].map(p => k$(at(o.w, p))).join(' / ').padEnd(33)}${(100 * (Math.pow(at(o.y, 0.5), 1 / 20) - 1)).toFixed(1).padStart(5)}%  ${pc(mean(o.end.map(e => e === 'done' ? 1 : 0))).padStart(5)}  ${hit(o.g1).padStart(5)}  ${hit(o.g2).padStart(5)}   ${pc(overFund[n])}`); }
    for (const n of ['one random stock', 'constant trading', 'constant, spread', 'cash only']) need(wins[n] > USUALLY, `${mode}: ${n} usually loses to research (${pc(wins[n])})`);
    for (const n in O) if (!CAREFUL.includes(n)) need(wins[n] >= 0.45, `${mode}: ${n} does not beat research (research wins ${pc(wins[n])})`);
    for (const n of CAREFUL) need(overFund[n] > 0.55, `${mode}: ${n} usually beats the fund (${pc(overFund[n])})`);
    console.log(`note  ${mode}: reading beats not reading at the same mix on ${pc(wins['same mix, no research'])} of seeds, and owning all twelve evenly on ${pc(wins['spread, no research'])}`);
    for (const n in O) if (overFund[n] >= SURE) need(false, `${mode}: ${n} is no sure win over the fund (wins ${pc(overFund[n])})`);
    for (const n of ['obey the headline', 'do the opposite']) need(wins[n] > USUALLY, `${mode}: ${n} usually loses to research (${pc(wins[n])})`);
    need(overFund['patient headlines, 5%'] > 0.55, `${mode}: one headline a month, patiently and in small slices, usually beats the fund (${pc(overFund['patient headlines, 5%'])})`);
    if (firm) { const y = {}; let months = 0, q = []; for (const p of parts) { months += p.pace.months; q = q.concat(p.pace.quiet); for (const k of ['stops', 'events']) for (const t in p.pace[k]) { y[k] = y[k] || {}; y[k][t] = (y[k][t] || 0) + p.pace[k][t]; } }
      const show = o => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / months * 12).toFixed(2)}`).join(', '), stops = Object.values(y.stops).reduce((a, b) => a + b, 0) / months * 12;
      console.log(`\nA year of play\n  events: ${show(y.events)}\n  waits:  ${show(y.stops)}\n  months between headlines that wait: middle ${at(q, 0.5)}, long ${at(q, 0.9)}`); need(stops <= 5, `about ${stops.toFixed(1)} headlines a year wait for you, 5 at most`); }
  }
  const parts = await job('clues', Math.min(RUNS, 160)), rows = parts.flatMap(p => p.rows), fund = parts.flatMap(p => p.fund);
  // talk: learn which lines come before good months on even seeds, then judge on odd ones
  for (const [h, name] of [[3, 'month'], [4, 'year']]) {
    const line = {}, base = mean(rows.map(r => r[h])); for (const r of rows) if (r[2] && r[0] % 2 === 0) (line[r[2]] = line[r[2]] || []).push(r[h]);
    for (const r of rows) r[1][1] = r[2] && line[r[2]] ? mean(line[r[2]]) - base : 0;
    const X = rows.map(r => r[1]), y = rows.map(r => Math.min(2, r[h])), g = guess(X, y, rows.map(r => r[0]));
    const talk = rows.filter(r => r[2] && r[0] % 2), tc = corr(talk.map(r => r[1][1]), talk.map(r => Math.min(2, r[h])));
    console.log(`\nClues against a company's next ${name} (correlation): ${CLUES.map((c, k) => k === 1 ? `${c} ${tc.toFixed(3)}` : `${c} ${corr(X.map(x => x[k]), y).toFixed(3)}`).join(', ')}`);
    need(g.r2 < (h === 3 ? MAX_MONTH_R2 : MAX_YEAR_R2), `all clues together explain ${(100 * g.r2).toFixed(1)}% of a company's next ${name}`); need(g.hit < MAX_HIT, `all clues together call the better half right ${pc(g.hit)} of the time, next ${name}`);
    const f = guess(fund.map(r => r.slice(1, 5)), fund.map(r => r[h === 3 ? 5 : 6]), fund.map(r => r[0])); console.log(`Clues against the fund's next ${name}: payout ${corr(fund.map(r => r[1]), fund.map(r => r[h === 3 ? 5 : 6])).toFixed(3)}, year change ${corr(fund.map(r => r[3]), fund.map(r => r[h === 3 ? 5 : 6])).toFixed(3)}`);
    need(f.r2 < (h === 3 ? MAX_MONTH_R2 : MAX_YEAR_R2), `all clues together explain ${(100 * f.r2).toFixed(1)}% of the fund's next ${name}`); need(f.hit < MAX_HIT, `all clues together call the fund's better half right ${pc(f.hit)} of the time, next ${name}`);
  }
  const B = await job('books', Math.min(RUNS, 120)), sum = k => B.reduce((a, b) => a + b[k], 0); console.log(`\nBooks: ${Math.min(RUNS, 120)} runs of anything at all, ${sum('forced')} forced sales, ${sum('busts')} owned firms closed`);
  for (const w of ['every number is a number', 'cash is never negative', 'open firms have a price above zero', 'one seed is one market', 'a reloaded run goes on the same', 'cash adds up each month', 'net worth is what you own', 'the four lines add up to this month', 'every month has a headline', 'a sale pays what was quoted']) { const f = B.map(b => b.bad[w]).filter(Boolean); need(!f.length, w + (f.length ? `: ${f.reduce((a, q) => a + q.n, 0)} times, first ${f[0].first}` : '')); }
  console.log(`\n${bad ? bad + ' checks failed' : 'All checks passed'} in ${((Date.now() - t0) / 1e3).toFixed(0)} s`); process.exit(bad ? 1 : 0);
})();
