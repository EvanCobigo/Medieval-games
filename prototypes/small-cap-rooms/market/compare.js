// PROTOTYPE - NOT FOR PRODUCTION
// Question: how far is the game's market from the real one?
// Date: 2026-12-28
// Plays the game's own Sim with nobody trading, and model.json in plain JavaScript, and writes both to a file for compare.py.
//   node compare.js /folder/outside/the/project/game.json [seeds] [setting=value ...]   (tries settings without changing the game)
'use strict';
const fs = require('fs'), path = require('path');
globalThis.window = globalThis;
require('../../small-cap-direct/config.js'); require('../../small-cap-direct/sim.js'); // the same market; ../sim.js was being edited on the day
const { Sim, CONFIG } = globalThis, [, , file, n, ...tries] = process.argv, SEEDS = Number(n) || 400, { FUND, GOLD } = Sim;
if (!file) { console.error('Say where to write: node compare.js /folder/game.json [seeds]'); process.exit(1); }

const MONTHS = CONFIG.run_months.value;
// Nobody trades, so the firm must not go under before the run is over: no rent and no floor. Neither touches prices.
CONFIG.rent.value = 0; CONFIG.floor_worth.value = 0;
for (const t of tries) {
  const [k, v] = t.split('=');
  if (!CONFIG[k] || !Number.isFinite(Number(v))) { console.error(`No such setting or value: ${t}`); process.exit(1); }
  CONFIG[k].value = Number(v);
}
const runs = [];
for (let seed = 1; seed <= SEEDS; seed++) {
  const S = Sim.newRun(seed), p = [S.p.slice()], key = [S.co.map(c => c.gone === false ? c.key : null)], news = [];
  while (S.phase === 'month') {
    for (const e of Sim.nextMonth(S)) if (['news', 'jump', 'wave', 'crash', 'bust', 'list'].includes(e.type)) news.push([S.month, e.type, e.type === 'wave' ? e.sector : e.i, e.up ? 1 : -1]);
    p.push(S.p.slice()); key.push(S.co.map(c => c.gone === false ? c.key : null));
  }
  if (S.month !== MONTHS) throw new Error(`seed ${seed} stopped in month ${S.month}`);
  runs.push({ p, key, news, pays: Sim.view(S, FUND).pays });
}

// A second, separate reading of model.json: shows that the file alone is enough for the game.
const M = JSON.parse(fs.readFileSync(path.join(__dirname, 'model.json'), 'utf8'));
function rng(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function play(seed, months) {
  const r = rng(Math.imul(seed, 7919)), norm = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const { mean, spread, odds } = M.market, N = M.news, step = s => { let u = r(), k = 0; while (k < 2 && (u -= odds[s][k]) > 0) k++; return k; };
  let s = 0, tone = 0, z = 0;
  const out = { r: [], tone: [], state: [] };
  for (let m = -200; m < months; m++) { // 200 unseen months settle the state and the tone
    s = step(s);
    const n = norm(), last = z;
    z = N.c * n + Math.sqrt(1 - N.c * N.c) * norm();
    tone = N.base + N.keep * tone + N.push[s] + N.echo * last + N.size * n;
    if (m >= 0) { out.r.push(Math.exp(mean[s] + spread[s] * z) - 1); out.tone.push(tone); out.state.push(s); }
  }
  return out;
}
const model = Array.from({ length: 2000 }, (_, i) => play(i + 1, MONTHS));
fs.writeFileSync(file, JSON.stringify({ months: MONTHS, FUND, GOLD, runs, model }));
console.log(`${SEEDS} seeds of the game and ${model.length} runs of model.json, ${MONTHS} months each`);
