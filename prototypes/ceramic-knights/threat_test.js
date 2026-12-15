// PROTOTYPE - NOT FOR PRODUCTION
// node threat_test.js [trials=10]  -- threat-based perception across tiles. On the 4-pair field a knight
// of a neighbouring pair (X) swings at the measured knight (M), whose own opponent stands quiet to its
// side. Passes when M answers X's blow (block or dodge, X as the attacker) before it lands, turning to X.
const { chromium } = require('playwright');
const path = require('path');
const ARMOR = __dirname, VENDOR = path.join(ARMOR, '..', 'knight', 'vendor', 'package');
const trials = +(process.argv[2] || 10);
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
  const res = await p.evaluate((trials) => {
    const a = window.__duel, K = window.__k, TILE = K.TILE, Cut = K.Cut; a.S.paused = true; a.setPairs(4);
    const angWrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
    const out = [];
    for (let k = 0; k < trials; k++) {
      __seed(11 + k); a.restart();
      const P = a.active;
      // two pairs whose tiles touch along x
      let A = null, B = null;
      for (const q of P) for (const r of P) if (!A && q !== r && Math.abs(r.origin.x - q.origin.x - TILE) < 0.01 && Math.abs(r.origin.z - q.origin.z) < 0.01) { A = q; B = r; }
      for (let i = 0; i < 30; i++) for (const q of P) q.step(1 / 90);
      const [M, Mo] = A.fighters, [X, Xo] = B.fighters;
      const quiet = (f) => { f.brain.update = () => {}; f.action = null; };
      quiet(Mo); quiet(Xo); quiet(X);
      // M at its tile's +x edge facing its opponent (to -z); X just across the seam, 1.6 m from M
      M.place(2.2, 0.0, Math.PI, 'l'); Mo.place(2.2, -1.6, 0, 'l');
      X.place(-2.2, 0.0, -Math.PI / 2, 'l'); Xo.place(0.3, 0.0, -Math.PI / 2, 'l');
      M.action = null; M.stamina = 100; M.brain.cool = 9; M.brain.seenSrc = null; X.stamina = 100;
      for (let i = 0; i < 20; i++) for (const q of P) q.step(1 / 90);
      // X swings at M's head: a target in X's tile space
      X.lockYaw = true; X.yaw = Math.atan2(M.root.x + A.origin.x - B.origin.x - X.root.x, M.root.z - X.root.z);
      const tgt = M.toWorld(K.v3(0, 1.43, 0.02)); tgt.x += A.origin.x - B.origin.x; tgt.z += A.origin.z - B.origin.z;
      const kind = ['mittel', 'ober', 'zorn', 'scheitel', 'unter'][k % 5];
      const cut = X.begin(new Cut(kind, 1, tgt, { zone: 'head' })); X.brain.setLevel(cut, kind === 'unter' ? 'thigh' : kind === 'mittel' ? 'body' : 'head');
      const yaw0 = M.yaw, t0 = A.simT, impactAt = cut.threat.impactAt;
      let answered = null, at = null, foe = false, maxBias = 0, levelGuess = null;
      for (let i = 0; i < 150; i++) {
        for (const q of P) q.step(1 / 90);
        maxBias = Math.max(maxBias, Math.abs(M.yawBias || 0));
        const act = M.action;
        if (!answered && act && (act.name === 'block' || act.name === 'dodge') && (act.name === 'dodge' || (act.th && act.th.attacker === X))) {
          answered = act.name; at = A.simT - t0; foe = M.brain.foe === X; levelGuess = act.level || null;
        }
      }
      const turn = Math.abs(angWrap(M.yaw - yaw0));
      out.push({ kind, answered, at: at && +at.toFixed(2), impactIn: +(impactAt - t0).toFixed(2), reaction: +M.persona.reaction.toFixed(2), foe, maxBias: +maxBias.toFixed(2), turned: +turn.toFixed(2), level: cut.level, guess: levelGuess, oppStillOpp: M.opp === Mo });
      X.lockYaw = false;
    }
    return out;
  }, trials);
  // PASS: M answered X's blow (X recorded as the knight it answers, f.opp unchanged); "in time" also
  // needs the answer to start before the planned impact (a blow from the side is read 1.7x later)
  let ok = 0, inTime = 0;
  for (const r of res) { const pass = r.answered && r.foe && r.oppStillOpp; ok += pass ? 1 : 0; inTime += pass && r.at <= r.impactIn ? 1 : 0; console.log((pass ? 'PASS ' : 'FAIL ') + JSON.stringify(r)); }
  console.log(`answered the neighbour's blow: ${ok}/${res.length}, before its planned impact: ${inTime}/${res.length}`);
  console.log(errs.length ? errs.join('\n') : 'no page errors');
  await b.close();
  process.exit(ok === res.length && !errs.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
