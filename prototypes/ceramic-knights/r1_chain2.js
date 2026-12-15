// PROTOTYPE - NOT FOR PRODUCTION
// Kinetic-chain metric on the DRAWN rig (works on any build, for before/after).
// Run: node r1_eval.js file:r1_chain2.js   (SITE=... for another build)
// Per technique: when each segment's angular speed peaks, relative to the
// planned impact (ms; negative = before), the peak value (rad/s), and the
// peak tip speed (m/s). Proximal-to-distal order is the kinetic chain.
const [A, B] = a.fighters; a.S.paused = true; a.debugFreeze = true;
const cOff = a.combat.update; a.combat.update = () => {};
const SEG = ['pelvis', 'thorax', 'upperarm', 'forearm', 'sword'];
const runs = [['zorn', 'head', 'tag'], ['ober', 'shoulder', 'tag'], ['scheitel', 'head', 'tag'], ['mittel', 'torso', 'pflug'], ['unter', 'leg', 'alber'], ['thrust', 'torso', 'pflug']];
const Z = { head: v3(0, 1.43, 0.0), shoulder: v3(-0.17, 1.25, 0), torso: v3(0, 1.1, 0.1), leg: v3(-0.1, 0.6, 0.06) };
const out = [], dt = 1 / 120;
let cost = 0, nFr = 0;
for (const [k, z, g] of runs) {
  A.place(0, -0.8, 0, 'l'); B.place(0, 0.8, Math.PI, 'l');
  A.setGuard(g, 1); A.pose = guardPose(g, 1); B.setGuard('pflug', 1); B.pose = guardPose('pflug', 1);
  A.action = B.action = null; A.queue = []; B.queue = [];
  for (let i = 0; i < 90; i++) a.step(1 / 60);
  const tg = B.toWorld(Z[z].clone());
  const c = k === 'thrust' ? new Thrust('thrust', 1, tg, { zone: z }) : new Cut(k, 1, tg, { zone: z });
  A.begin(c);
  const T = c.prog ? c.prog.T : (c.T || (c.tw + c.ts * 0.62) || (c.tg + c.tc + 0.8 * c.te));
  const pk = {}; for (const s of SEG) pk[s] = [0, 0];
  let tip = [0, 0], t = 0, back = null;
  const rd = {}, rig = A.rig, pv = {}; let first = true;
  const dirs = () => { const m = A.P.master || 'r', P = rig.mP; return {
    pelvis: rig.mQ.pelvis.clone(), thorax: rig.mQ.spine_02.clone(),
    upperarm: P['lowerarm_' + m].clone().sub(P['upperarm_' + m]).normalize(), forearm: P['hand_' + m].clone().sub(P['lowerarm_' + m]).normalize(),
    sword: v3(0, 1, 0).applyQuaternion(rig.swordQ), tip: A.swordW.tip.clone() }; };
  const rate = (a0, a1) => a0.isQuaternion ? 2 * Math.acos(Math.min(1, Math.abs(a0.dot(a1)))) / dt : Math.acos(Math.min(1, a0.dot(a1))) / dt;
  for (let i = 0; i < 400; i++) {
    a.step(dt); t += dt;
    const cur = dirs();
    if (!first) { for (const k of SEG) rd[k] = rate(pv[k], cur[k]); rd.tip = cur.tip.distanceTo(pv.tip) / dt; } else { for (const k of SEG) rd[k] = 0; rd.tip = 0; }
    first = false; Object.assign(pv, cur);
    if (A.action === c && t > T - 0.5 && t < T + 0.12) {
      for (const s of SEG) if (rd[s] > pk[s][0]) pk[s] = [rd[s], t - T];
      if (rd.tip > tip[0]) tip = [rd.tip, t - T];
    }
    if (A.action !== c && back === null) back = t;
    if (back !== null && t > back + 0.6) break;
  }
  // the return to ready: how far the sword settles from the guard's after the action
  const order = SEG.map((s) => pk[s][1]);
  let mono = 0; for (let i = 1; i < order.length; i++) if (order[i] >= order[i - 1] - 0.005) mono++;
  out.push(k.padEnd(9) + 'T ' + (T * 1000).toFixed(0).padStart(4) + 'ms  peaks(ms rel. impact) ' + SEG.map((s) => s.slice(0, 5) + ' ' + (pk[s][1] * 1000).toFixed(0).padStart(4) + '@' + pk[s][0].toFixed(1)).join('  ') +
    '  | tip ' + tip[0].toFixed(1) + 'm/s@' + (tip[1] * 1000).toFixed(0) + '  order ' + mono + '/4  dur ' + (back || 0).toFixed(2) + 's');
}
a.combat.update = cOff;
return out.join('\n');
