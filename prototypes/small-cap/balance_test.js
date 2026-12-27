// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is reading the news, trading and growing a tiny office fun for ten days?
// Date: 2026-12-27
// Plays the page's own market (sim.js, config.js) thousands of times with simple habits and
// checks that no lazy habit is a sure thing, and that reading the news beats them.
//   node prototypes/small-cap/balance_test.js [runs]
'use strict';
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads'); // a habit per worker
globalThis.window = globalThis;
require('./config.js'); require('./sim.js');
const { Sim, CONFIG } = globalThis, RUNS = Number(process.argv[2]) || 3000, DAYS = 30;
const dirOf = n => Sim.NEWS[n.id][1], who = n => Sim.NEWS[n.id][0], isRumor = n => Sim.NEWS[n.id][3];
const targets = n => who(n) === -1 ? [1] : [who(n)]; // a market-wide story is played through VOLQ
function botRng(seed) { let s = seed * 7919 + 13; return () => (s = (s * 48271) % 2147483647) / 2147483647; }

/** Buy good stories at the open that pass `trust`, leave when a story is denied or an hour after it lands. late: ticks a person needs to act (12 is about 5 s). */
const reader = (trust, team, late = 12) => ({
  team,
  tick(S) {
    const T = CONFIG.ticks_per_day.value;
    if (S.tick === 1 + late) {
      const good = S.news.filter(n => (dirOf(n) > 0) === trust(n) && (trust(n) || n.call === false));
      good.forEach((n, k) => targets(n).forEach(i => Sim.buy(S, i, Sim.canBuy(S, i, 1 / (good.length - k)))));
    }
    for (const n of S.news) if (n.shown) targets(n).forEach(i => {
      const up = (dirOf(n) > 0) === n.real, done = S.tick > n.at + 34 + late;
      if (S.stocks[i].sh && ((!up && S.tick > n.at + 2 + late) || done)) Sim.sell(S, i, S.stocks[i].sh);
    });
    if (S.tick === T - 1) S.stocks.forEach((s, i) => Sim.sell(S, i, s.sh));
  },
});
const hold = i => ({ tick(S) { if (S.day === 1 && S.tick === 1) Sim.buy(S, i, Sim.canBuy(S, i, 0.8)); } });
const bots = {
  'Do nothing': { tick() {} },
  'Buy at random': { tick(S, r) {
    if (r() < 0.02) { const i = Math.floor(r() * 3); if (S.stocks[i].sh && r() < 0.5) Sim.sell(S, i, S.stocks[i].sh); else Sim.buy(S, i, Sim.canBuy(S, i, 0.25 + r() * 0.75)); }
  } },
  'Hold Butterby': hold(0), 'Hold Voltquill': hold(1), 'Hold Moonpup': hold(2),
  'Believe every headline': reader(() => true),
  'Trust reports only': reader(n => !isRumor(n)),
  'Trust the analyst': reader(n => n.call === null ? !isRumor(n) : n.call, { hire: true }),
  'Analyst and new desk': reader(n => n.call === null ? !isRumor(n) : n.call, { hire: true, desk: true }),
  'The same, instantly': reader(n => n.call === null ? !isRumor(n) : n.call, { hire: true, desk: true }, 0),
};

const pc = v => (100 * v / RUNS).toFixed(1) + '%', usd = v => '$' + Math.round(v).toLocaleString('en-US');
function play(bot) {
  const ends = []; let up = 0, goal = 0, bust = 0;
  for (let k = 1; k <= RUNS; k++) {
    const S = Sim.newRun(k * 9973), r = botRng(k); let hit = false;
    while (S.day <= DAYS && S.phase !== 'over') {
      Sim.open(S);
      while (S.phase === 'open') { bot.tick(S, r); Sim.tick(S); }
      if (S.phase === 'over') break;
      if (Sim.worth(S) >= CONFIG.goal_worth.value) hit = true;
      if (bot.team && bot.team.hire && !S.analyst) Sim.hire(S);
      if (bot.team && bot.team.desk && S.desks.length < 3 && S.cash > 9000) Sim.buyDesk(S, 3, 4) || Sim.buyDesk(S, 4, 3);
      if (S.day === DAYS) break;
      Sim.startDay(S);
    }
    const w = S.phase === 'over' ? 0 : Sim.worth(S);
    if (!Number.isFinite(w)) throw new Error('worth is not a number in run ' + k);
    ends.push(w); if (w > CONFIG.start_cash.value) up++; if (hit) goal++; if (S.phase === 'over') bust++;
  }
  ends.sort((a, b) => a - b);
  const q = p => ends[Math.floor(p * (RUNS - 1))];
  return { up: up / RUNS, goal: goal / RUNS, bust: bust / RUNS, low: q(0.1), mid: q(0.5), high: q(0.9) };
}
if (isMainThread) main(); else { for (const n of workerData) parentPort.postMessage([n, play(bots[n])]); }

async function main() {
  const out = {}, names = Object.keys(bots), size = Math.max(1, Math.min(names.length, require('os').cpus().length));
  const share = Array.from({ length: size }, (_, k) => names.filter((n, i) => i % size === k));
  await Promise.all(share.map(list => new Promise((done, fail) => {
    const w = new Worker(__filename, { argv: [String(RUNS)], workerData: list });
    w.on('message', ([n, r]) => { out[n] = r; }); w.on('error', fail); w.on('exit', c => c ? fail(new Error('worker stopped')) : done());
  })));
  console.log(`${RUNS} runs of ${DAYS} days each, $${CONFIG.start_cash.value} to start, after rent and wages\n`);
  console.log('habit'.padEnd(24) + 'ends up'.padStart(9) + 'hits goal'.padStart(11) + 'run ends'.padStart(10) + 'worst 10%'.padStart(11) + 'typical'.padStart(9) + 'best 10%'.padStart(10));
  for (const n of names) { const r = out[n]; console.log(n.padEnd(24) + pc(r.up * RUNS).padStart(9) + pc(r.goal * RUNS).padStart(11) + pc(r.bust * RUNS).padStart(10) + usd(r.low).padStart(11) + usd(r.mid).padStart(9) + usd(r.high).padStart(10)); }
  judge(out);
}
function judge(out) {
const lazy = ['Buy at random', 'Hold Butterby', 'Hold Voltquill', 'Hold Moonpup'], fails = [];
const need = (ok, what) => { console.log((ok ? 'pass  ' : 'FAIL  ') + what); if (!ok) fails.push(what); };
console.log('');
for (const l of lazy) need(out[l].up < 0.5, `${l} ends ahead in fewer than half of runs`);
need(lazy.some(l => out[l].up > 0.05), 'luck still counts: a lazy habit sometimes ends ahead');
need(out['Trust reports only'].up > Math.max(...lazy.map(l => out[l].up)) + 0.15, 'reading the news clearly beats every lazy habit');
need(out['Trust the analyst'].mid > out['Trust reports only'].mid, 'the analyst earns more than their wage');
need(out['Analyst and new desk'].mid > out['Trust the analyst'].mid, 'the extra desk pays for itself');
need(out['The same, instantly'].up < 0.97, 'even perfect reflexes are not a sure thing');
  need(out['Do nothing'].bust === 1, 'doing nothing ends the run within the month');
  need(out['Analyst and new desk'].bust < 0.25, 'careful play at human speed usually survives the month');
process.exit(fails.length ? 1 : 0);
}
