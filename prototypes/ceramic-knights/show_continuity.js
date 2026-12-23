// PROTOTYPE - NOT FOR PRODUCTION
// node show_continuity.js [seed] -- plays 150 s of the tournament frame by frame (about 2 min) and lists what breaks
// continuity: cuts that cross the line between the knights, knights that jump, and the bout lost by leaving the view.
// SITE=<dir> checks another build.
const { chromium } = require('playwright'); const path=require('path');
const SITE=process.env.SITE||path.join(__dirname,'site'), V=path.join(__dirname,'..','knight','vendor','package');
const open=async(o={})=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:o.w||1280,height:o.h||760}});
await p.route('**/*',r=>{const u=new URL(r.request().url());
 if(u.hostname==='cdn.jsdelivr.net')return r.fulfill({path:path.join(V,u.pathname.replace('/npm/three@0.147.0/',''))});
 if(u.hostname==='site.local')return r.fulfill({path:path.join(SITE,u.pathname==='/'?'index.html':u.pathname.slice(1))});
 return r.abort();});
p.errs=[];p.on('pageerror',e=>p.errs.push(e.stack));p.on('console',m=>{if(['error','warning'].includes(m.type())&&!/ERR_FAILED|GPU stall/.test(m.text()))p.errs.push(m.text().slice(0,900))});
// manual clock: frames only advance when the test says so
if(o.manual)await p.addInitScript(()=>{let cbs=[],now=1000;performance.now=()=>now;window.requestAnimationFrame=f=>{cbs.push(f);return cbs.length};
 window.__run=(sec,dt=1/60,draw=false)=>{const a=window.__duel,r=a.post.render.bind(a.post);if(!draw)a.post.render=()=>{a.post.info=a.post.info||{calls:0,triangles:0}};for(let i=0;i<Math.round(sec/dt);i++){now+=dt*1000;const c=cbs;cbs=[];c.forEach(f=>f(now))}
  if(window.__nodraw)return;delete a.post.render;now+=1;const c=cbs;cbs=[];c.forEach(f=>f(now))}});
await p.goto('http://site.local/?show=1');await p.waitForFunction('window.__duel&&window.__duel.hud',null,{timeout:60000}).catch(e=>{console.log(p.errs.join('\n'));throw e});
return {b,p}};

(async () => { const { b, p } = await open({ manual: true, w: 640, h: 380 }); const seed = +process.argv[2] || 11;
 const r = await p.evaluate((seed) => { __seed(seed); const a = __duel, s = a.show; __nodraw = 1; __run(.2); a.hud.enter(false); const out = { cross: [], jump: [], misc: [], bouts: 0, down: [] }; let prev = null, wasRep = false, cineGap = 0, prevCine = false, mended = null, fallT = [];
  const od = s.decided.bind(s); s.decided = (...x) => { od(...x); }; let falls = 0, t = 0, t00 = performance.now();
  const samp = () => { const P = a.focus, [A, B] = P.fighters, c = a.cam.position, m = A.root.clone().lerp(B.root, .5), ga = A.group.position, gb = B.group.position, mx = (ga.x + gb.x) / 2, mz = (ga.z + gb.z) / 2, ax = gb.x - ga.x, az = gb.z - ga.z, side = Math.sign((c.x - mx) * -az + (c.z - mz) * ax); const H = [A, B].map((f) => { const g = f.rig.bones.head || f.rig.bones.Head; return [f.rig.bones.spine_02, f.rig.bones.pelvis, f.rig.bones.hand_r].filter(Boolean).map((b) => b.getWorldPosition(new THREE.Vector3())); }); return { side, c: c.clone(), H, ph: s.phase, rep: !!s.rep, slot: s.stage * 10 + s.slot + s.edition * 100, kind: a.director.shot.kind, st: P.state, cine: document.body.classList.contains('cine') }; };
  for (let i = 0; i < 60 * 150 && out.bouts < 2; i++) { __run(1 / 60, 1 / 60); const n = samp(); t += 1 / 60;
   if (prev) { const cut = n.c.distanceTo(prev.c) > .4; if (cut && n.side !== prev.side && n.slot === prev.slot) out.cross.push(t.toFixed(1) + ' ' + prev.kind + '>' + n.kind + (n.rep ? ' (replay)' : ''));
    if (n.rep === prev.rep && n.slot === prev.slot) n.H.forEach((h, k) => h.forEach((v, j) => { const d = v.distanceTo(prev.H[k][j]); if (d > [.12, .12, .3][j]) out.jump.push(`${t.toFixed(1)} ${n.ph}/${n.st} k${k} ${['chest', 'pelvis', 'hand'][j]} ${(d * 100).toFixed(0)}cm`); }));
    if (prev.rep && !n.rep && !n.cine) out.misc.push('letterbox drops between replay and result');
    if (n.st === 'down' && prev.st === 'fight') out.down.push(+a.focus.fightT.toFixed(0)); }
   if ((s.phase === 'result' || s.phase === 'crown') && s.whole && mended !== s.W) { mended = s.W; out.bouts++; const f = s.W, pl = f.pieces.helmet.plume; let par = pl.parent, on = false; while (par) { if (par === f.group) on = true; par = par.parent; } out.misc.push('winner crest on helm ' + on + ', bare head hidden ' + !(f.hood && f.hood.visible)); }
   prev = n; }
  // a helmet broken, then made whole at the end of a bout
  const P = a.focus, f = P.fighters[0]; P.fx.shatter && 0;
  // step out to the armour and back in the middle of a round
  for (let i = 0; i < 900 && !(s.phase === 'fight' && a.focus.t > 3); i++) __run(.1, 1 / 30); const k0 = [s.stage, s.slot, s.phase, s.edition, JSON.stringify(s.won)].join(); a.setMode('armor'); __run(.3); a.setMode('duel'); __run(.3); const k1 = [s.stage, s.slot, s.phase, s.edition, JSON.stringify(s.won)].join(); out.misc.push('armour and back keeps the bout: ' + (k0 === k1) + ' ' + k0 + ' -> ' + k1);
  out.secs = t; return out; }, seed); console.log(JSON.stringify(r, null, 1)); console.log(p.errs.slice(0, 4).join('\n')); await b.close(); })();
