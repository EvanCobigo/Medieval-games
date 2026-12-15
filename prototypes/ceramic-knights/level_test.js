// PROTOTYPE - NOT FOR PRODUCTION
// node level_test.js [secs=120] [seed=7]  -- the head/body/thigh block levels.
// 1) scripted: head blow vs head block -> blocked, normal stamina; body vs body -> blocked, staminaMul x;
//    thigh blow vs head block -> lands. 2) a free 1-pair sim: blows per level, blocks per level, the
//    correct-guess rate. 3) a knight with a broken helmet guards its head more often.
const { chromium } = require('playwright');
const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const [, , secs = '120', seed = '7'] = process.argv;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 960, height: 640 } });
  await p.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'cdn.jsdelivr.net') return r.fulfill({ path: path.join(VENDOR, u.pathname.replace('/npm/three@0.147.0/', '')) });
    if (u.hostname.includes('fonts.')) return r.abort();
    if (u.hostname === 'site.local') return r.fulfill({ path: path.join(ARMOR, 'site', u.pathname === '/' ? 'index.html' : u.pathname.slice(1)) });
    return r.continue();
  });
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.stack));
  await p.goto('http://site.local/');
  await p.waitForFunction('window.__duel && window.__duel.focus && window.__duel.fighters.length === 2', null, { timeout: 120000 });
  const res = await p.evaluate(([secs, seed]) => {
    const a = window.__duel, K = window.__k, L = window.__ai.LEVEL_LOG;
    a.S.paused = true; a.setPairs(1);
    const zero = () => { for (const g of ['atk', 'blk', 'held', 'parried', 'passed']) for (const k in L[g]) L[g][k] = 0; L.guess.right = L.guess.wrong = L.guess.read = 0; L.stamina.length = 0; };
    // --- 1) scripted cases ---
    const scripted1 = (kind, atkLevel, zoneY, blkLevel, half) => {
      __seed(seed); a.restart(); const P = a.focus, [A, D] = P.fighters;
      for (let i = 0; i < 30; i++) P.step(1 / 90);
      a.debugFreeze = true;
      A.place(0, -half, 0, 'l'); D.place(0, half, Math.PI, 'l'); A.action = D.action = null; A.stamina = D.stamina = 100;
      for (let i = 0; i < 30; i++) P.step(1 / 90);
      zero(); P.combat.lastOutcome = null;
      D.begin(new K.Block(null, { hold: 3, level: blkLevel }));
      for (let i = 0; i < 40; i++) P.step(1 / 90);   // the block is up
      const hp0 = D.hp, landed0 = A.stats.landed, held0 = D.stats.blocked || 0, par0 = D.stats.parried;
      // the AI's own launch: aim snapped to the level, act.level set
      const act = A.brain.launch(kind, zoneY, A.guard.s || 1), tgt = act.targetW;
      let st0 = D.stamina;
      const trace = [];
      for (let i = 0; i < 120 && A.action === act; i++) { P.step(1 / 90); const ph = act.phase + (act.active ? '*' : ''); if (trace[trace.length - 1] !== ph) trace.push(ph); }
      const lo = P.combat.lastOutcome;
      a.debugFreeze = false;
      const blocked = (D.stats.blocked || 0) - held0 + D.stats.parried - par0;
      return { case: `${kind}@${atkLevel} vs block@${blkLevel}`, blocked: blocked > 0, landed: A.stats.landed - landed0 > 0 || D.hp < hp0, blockStaminaCost: L.stamina.length ? L.stamina[L.stamina.length - 1][1] : null, baseCost: L.stamina.length ? L.stamina[L.stamina.length - 1][2] : null, passed: L.passed[atkLevel], staminaDrop: +(st0 - D.stamina).toFixed(1), trace: trace.join(' '), clash: lo ? lo.outcome + '/' + lo.roleD : null, dist: +A.distTo().toFixed(2), tip: +A.swordW.tip.distanceTo(tgt).toFixed(2) };
    };
    // the blow must reach (blocked or landed) for the case to be read: try a few distances
    const scripted = (kind, atkLevel, zone, blkLevel) => { let r; for (const half of [0.9, 0.8, 1.0, 0.7, 0.6, 0.55]) { r = scripted1(kind, atkLevel, zone, blkLevel, half); r.start = 2 * half; if (r.blocked || r.landed) break; } return r; };
    const cases = [scripted('scheitel', 'head', 'head', 'head'), scripted('mittel', 'body', 'torso', 'body'), scripted('unter', 'thigh', 'thigh', 'head')];
    // --- 2) the free fight ---
    __seed(seed); a.restart(); zero();
    const P = a.focus; for (let i = 0; i < secs * 90; i++) P.step(1 / 90);
    const free = JSON.parse(JSON.stringify(L));
    free.correctGuessRate = +(L.guess.right / Math.max(1, L.guess.right + L.guess.wrong)).toFixed(2);
    const sc = L.stamina.reduce((o, [lv, c]) => { (o[lv] = o[lv] || []).push(c); return o; }, {});
    free.meanHeldCost = Object.fromEntries(Object.entries(sc).map(([k, v]) => [k, +(v.reduce((s, x) => s + x, 0) / v.length).toFixed(1)]));
    delete free.stamina;
    // --- 3) broken helmet: what levels does the knight guard (no read of the blow, and against a body blow)? ---
    const [A] = P.fighters, br = A.brain;
    const count = (th) => { const c = { head: 0, body: 0, thigh: 0 }; for (let i = 0; i < 3000; i++) c[br.guessLevel(th, 0.3)]++; return c; };
    for (const n in A.armor) A.armor[n].hp = A.armor[n].max;
    const thBody = { level: 'body' };
    const intact = { noRead: count(null), vsBody: count(thBody) };
    for (const n in A.armor) if (n.startsWith('helmet')) A.armor[n].hp = 0;
    const broken = { noRead: count(null), vsBody: count(thBody) };
    // and in a fight with the helmet kept broken
    __seed(seed + 1); a.restart(); zero();
    const B2 = a.focus.fighters[0]; const blkBy = { head: 0, body: 0, thigh: 0 };
    const og = B2.brain.guessLevel.bind(B2.brain); B2.brain.guessLevel = (th, left) => { const v = og(th, left); blkBy[v]++; return v; };
    const blkO = { head: 0, body: 0, thigh: 0 }; const O = a.focus.fighters[1], og2 = O.brain.guessLevel.bind(O.brain); O.brain.guessLevel = (th, left) => { const v = og2(th, left); blkO[v]++; return v; };
    for (let i = 0; i < secs * 90; i++) { for (const n in B2.armor) if (n.startsWith('helmet')) B2.armor[n].hp = 0; a.focus.step(1 / 90); }
    return { cases, free, guessIntact: intact, guessHelmBroken: broken, fightBlocksBrokenHelm: blkBy, fightBlocksOpponent: blkO, persona: { skill: +br.p.skill.toFixed(2) } };
  }, [+secs, +seed]);
  for (const c of res.cases) console.log(JSON.stringify(c));
  console.log('free fight', JSON.stringify(res.free));
  console.log('guess, all armour intact  ', JSON.stringify(res.guessIntact));
  console.log('guess, helmet broken      ', JSON.stringify(res.guessHelmBroken), 'skill', res.persona.skill);
  console.log('fight, block levels raised: helmet-broken knight', JSON.stringify(res.fightBlocksBrokenHelm), 'its opponent', JSON.stringify(res.fightBlocksOpponent));
  const [c1, c2, c3] = res.cases;
  const ok = c1.blocked && !c1.landed && c2.blocked && Math.abs(c2.blockStaminaCost - 2 * c2.baseCost) < 0.05 && Math.abs(c1.blockStaminaCost - c1.baseCost) < 0.05 && c3.landed && !c3.blocked;
  console.log(ok ? 'scripted cases PASS' : 'scripted cases FAIL');
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
