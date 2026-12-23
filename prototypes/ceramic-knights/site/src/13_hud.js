// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 13 hud: the broadcast. Plates for the two knights, captions, the versus and
// result cards, the bracket, the title, and the settings drawer's controls.
// ============================================================================
const VERBS = [
  ['attack', 'Attack', 'strike at the next opening', 'A'],
  ['block', 'Block', 'early holds, late parries', 'B'],
  ['dodge', 'Dodge', 'step back out of reach', 'D'],
];
// front view, the knight's right on the viewer's left
const DOLL = [
  ['backplate', 'path', 'M17.5 16.5h19l-1 23h-17z'],
  ['breastplate', 'path', 'M19.5 18h15l-1 20h-13z'],
  ['helmet', 'ellipse', 'cx=27 cy=9.5 rx=6.8 ry=7.8'],
  ['pauldron_r', 'ellipse', 'cx=15 cy=21.5 rx=6 ry=4.6'], ['pauldron_l', 'ellipse', 'cx=39 cy=21.5 rx=6 ry=4.6'],
  ['rerebrace_r', 'rect', 'x=10.5 y=26 width=5.5 height=10 rx=2'], ['rerebrace_l', 'rect', 'x=38 y=26 width=5.5 height=10 rx=2'],
  ['vambrace_r', 'rect', 'x=8.5 y=37.5 width=5.5 height=10 rx=2'], ['vambrace_l', 'rect', 'x=40 y=37.5 width=5.5 height=10 rx=2'],
  ['cuisse_r', 'rect', 'x=19 y=43 width=7.5 height=14.5 rx=2.5'], ['cuisse_l', 'rect', 'x=27.5 y=43 width=7.5 height=14.5 rx=2.5'],
  ['poleyn_r', 'circle', 'cx=22.6 cy=61 r=3.7'], ['poleyn_l', 'circle', 'cx=31.4 cy=61 r=3.7'],
];
const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const RUNE_NAME = { keen: 'Keen rune', swift: 'Swift rune', none: 'No rune' };
const CAMS = ['director', 'close', 'overhead', 'free'];
// a house's badge: its two colours, its trim and its charge
function badge(id, size = 28) {
  const h = HOUSES[id], n = h.charge === 'sun' ? 12 : 4, r1 = h.charge === 'sun' ? 5 : 2.8; let d = '';
  for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? r1 : 9; d += `${i ? 'L' : 'M'}${(16 + Math.cos(a) * r).toFixed(1)} ${(16 - Math.sin(a) * r).toFixed(1)}`; }
  return `<svg class="badge" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="${hex(h.glaze)}"/><path d="M16 1a15 15 0 0 1 0 30z" fill="${hex(h.glaze2)}"/><circle cx="16" cy="16" r="14.2" fill="none" stroke="${hex(h.trim)}" stroke-width="1.8"/><circle cx="16" cy="16" r="10.6" fill="${hex(h.cloth)}"/><path d="${d}Z" fill="${hex(h.trim)}"/></svg>`;
}

class Hud {
  constructor(app) {
    this.app = app; this.tick = 0; this.tk = []; this.titleUp = !$('#title').hidden;
    this.cards = app.focus.fighters.map((f, i) => this.makeCard(f, i ? $('#fcB') : $('#fcA')));
    this.wire(); this.syncButtons(); this.paceNote(); this.newPair(app.focus);
  }
  makeCard(f, el) {
    const ns = 'http://www.w3.org/2000/svg';
    el.innerHTML = `<div class="who"><span class="bd"></span><div><div class="nm"></div><div class="tg"></div></div><span class="pips" role="img"></span></div>
      <div class="bars"><div class="bar hp"><u></u><i></i></div><div class="bar ar"><i></i></div><div class="bar st"><i></i></div></div>
      <svg class="doll" viewBox="6 0 42 68" role="img"></svg>`;
    const svg = el.querySelector('.doll');
    const body = document.createElementNS(ns, 'path');
    body.setAttribute('d', 'M27 17v24M16 23l-5 26M38 23l5 26M22.6 43v22M31.4 43v22');
    for (const [k, v] of [['stroke', 'rgba(255,255,255,.25)'], ['stroke-width', '4.5'], ['stroke-linecap', 'round'], ['fill', 'none']]) body.setAttribute(k, v);
    svg.appendChild(body);
    const parts = {};
    for (const [n, tag, attrs] of DOLL) {
      const e = document.createElementNS(ns, tag);
      if (tag === 'path') e.setAttribute('d', attrs); else attrs.split(' ').forEach((kv) => { const [k, v] = kv.split('='); e.setAttribute(k, v); });
      e.setAttribute('stroke-width', '1.1'); e.setAttribute('vector-effect', 'non-scaling-stroke'); svg.appendChild(e); parts[n] = e;
    }
    const q = (s) => el.querySelector(s);
    return { el, f, parts, svg, bd: q('.bd'), nm: q('.nm'), tg: q('.tg'), pips: q('.pips'), hp: q('.hp i'), ghost: q('.hp u'), ar: q('.ar i'), st: q('.st i'), lag: 1 };
  }
  newPair(P) {
    if (!P) return;
    P.fighters.forEach((f, i) => { if (this.cards[i]) { this.cards[i].f = f; this.cards[i].lag = 1; } });
    this.tags();
    this.tk.forEach((t) => t.el.remove()); this.tk = [];
    $('#log').textContent = ''; for (const e of P.events.slice(-60)) this.logRow(e.text, e.kind, e.t);
    this._mid = null; this.tick = 0; this.syncButtons();
  }
  tags() {
    for (const c of this.cards) {
      const h = HOUSES[c.f.house]; c.nm.textContent = h.name; c.tg.textContent = h.title; c.bd.innerHTML = badge(c.f.house, 40);
      c.el.style.setProperty('--h1', hex(h.glaze)); c.el.style.setProperty('--h2', hex(h.trim)); c.svg.setAttribute('aria-label', `State of ${h.name}'s armor`);
    }
  }
  update(rdt) {
    const app = this.app, now = performance.now();
    this.tk = this.tk.filter((t) => { const age = (now - t.at) / 1000; if (age > 4.4) { t.el.remove(); return false; } t.el.style.opacity = age > 3.7 ? 0 : 1; return true; });
    if ((this.tick -= rdt) > 0) return;
    this.tick = 0.08;
    const P = app.focus; if (!P || !P.combat) return;
    const show = app.show, dark = new T.Color(0x3a2c22), gold = new T.Color(0xffb545);
    this.cards.forEach((c, i) => {
      const f = c.f, u = f.hp / BODY_HP; c.lag = u > c.lag ? u : Math.max(u, c.lag - 0.035);
      c.hp.style.transform = `scaleX(${u.toFixed(3)})`; c.ghost.style.transform = `scaleX(${c.lag.toFixed(3)})`; c.ar.style.transform = `scaleX(${(P.combat.armorTotal(f) / 300).toFixed(3)})`; c.st.style.transform = `scaleX(${(f.stamina / 100).toFixed(3)})`;
      c.el.classList.toggle('low', u < 0.25 && u > 0);
      const w = P.falls[P.fighters[1 - i].side], pip = show && show.on ? Array.from({ length: SHOW.wins }, (_, k) => `<b class="${k < w ? 'on' : ''}"></b>`).join('') : `<em>${w}</em>`;
      if (c._pip !== pip) { c.pips.innerHTML = pip; c._pip = pip; c.pips.setAttribute('aria-label', `${w} ${w === 1 ? 'round' : 'rounds'} won`); }
      const base = new T.Color(HOUSES[f.house].glaze);
      for (const n in c.parts) {
        const e = c.parts[n], A = f.armor[n]; if (!A) continue; const g = f.gold[n] || 0;
        const flash = f.pieces[n] && f.pieces[n].glaze.userData.u.uFlash.value > 0.25;
        if (A.broken) { e.setAttribute('fill', 'none'); e.setAttribute('stroke', 'rgba(255,255,255,.5)'); e.setAttribute('stroke-dasharray', '2 2'); }
        else { e.setAttribute('fill', '#' + base.clone().lerp(dark, (1 - A.hp / A.max) * 0.7).lerp(gold, g * 0.35).getHexString()); e.setAttribute('stroke', flash ? '#ff6a4d' : g ? '#ffbe55' : 'rgba(0,0,0,.6)'); e.removeAttribute('stroke-dasharray'); }
      }
    });
    const n = app.grid * app.grid, [A, B] = P.fighters; let st = '';
    if (P.state === 'rise' || P.state === 'mend') st = 'Mending'; else if (A.action && A.action.name === 'bind' && B.action && B.action.name === 'bind') st = 'Bound';
    const html = `<b>${n > 1 ? `Pair ${app.pairs.indexOf(P) + 1}` : `Round ${P.round}`}</b><span>${st || (show && show.on ? show.boutName : n > 1 ? `of ${n}` : 'Endless')}</span>`;
    if (this._mid !== html) { $('#mid').innerHTML = html; this._mid = html; }
  }
  say(text, kind, f, P = this.app.focus) {
    if (kind !== 'info' && kind !== 'hit' && !this.titleUp) {
      const d = document.createElement('div'); d.textContent = text; d.dataset.kind = kind; if (f) d.style.setProperty('--h', hex(HOUSES[f.house].trim));
      $('#ticker').appendChild(d); this.tk.push({ el: d, at: performance.now() }); while (this.tk.length > 2) this.tk.shift().el.remove();
    }
    this.logRow(text, kind, P ? P.simT : 0);
  }
  logRow(text, kind, t) {
    const log = $('#log'), row = document.createElement('div'); row.innerHTML = '<span class="lt"></span> <b></b>'; row.querySelector('.lt').textContent = fmtT(t); row.querySelector('b').textContent = text; row.dataset.kind = kind;
    log.prepend(row); while (log.children.length > 60) log.lastChild.remove();
  }
  // --- the cards the show puts up --------------------------------------------------------------------
  versus(show, P) {
    const el = $('#versus'); if (!show) { el.hidden = true; document.body.classList.remove('cine'); return; }
    const side = (f, i) => { const h = HOUSES[f.house], sc = Object.values(f.gold).filter((x) => x > 0.01).length; return `<div class="vs ${i ? 'r' : ''}" style="--h1:${hex(h.glaze)};--h2:${hex(h.trim)};--h3:${hex(h.cloth)}">${badge(f.house, 64)}<h2>${h.name}</h2><p class="ep">${h.title}</p><p class="ln">${h.line}</p><p class="wr">${h.ware}. ${RUNE_NAME[f.rune] || 'No rune'}.${sc ? ` ${sc} ${sc === 1 ? 'piece' : 'pieces'} mended in gold.` : ''}</p><button data-back="${i}" aria-pressed="${show.backed === i}">${show.backed === i ? 'Backed' : 'Back'} ${h.name}</button></div>`; };
    el.innerHTML = `<div class="vt">${show.boutName}</div>${P.fighters.map(side).join('<div class="vx" aria-hidden="true">against</div>')}`;
    el.hidden = this.titleUp; document.body.classList.toggle('cine', !this.titleUp); this.toggleBracket(false);
  }
  result(show, W) {
    const el = $('#result'); if (!show) { el.hidden = true; document.body.classList.remove('cine'); return; }
    const h = HOUSES[W.house], fin = show.stage === 2, g = Object.values(show.scars[W.house] || {}).filter((x) => x > 0.01).length;
    const b = show.backed === null ? '' : show.app.pairs[0].fighters[show.backed] === W ? `Your knight. You have called ${show.eye.right} of ${show.eye.of}.` : `Not your knight. You have called ${show.eye.right} of ${show.eye.of}.`;
    el.style.setProperty('--h2', hex(h.trim)); el.innerHTML = `<h2>${h.name} ${fin ? 'wins the yard' : 'goes through'}</h2><p>${g ? `${g} of 13 pieces now run with gold.` : 'Not a crack to mend.'} ${b}</p>${fin ? '' : ''}`;
    el.hidden = false; document.body.classList.add('cine'); if ($('#bracket').classList.contains('open')) this.drawBracket();
  }
  // hold: another card follows at once, so the picture stays letterboxed between them
  replayTag(on, hold = false) { $('#replay').hidden = !on; document.body.classList.toggle('cine', on || hold); }
  // time has passed: a new bout comes up out of the dark instead of the knights jumping to their marks
  dip() { const el = $('#dip'); el.getAnimations().forEach((a) => a.cancel()); el.animate([{ opacity: 1 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: 700, easing: 'ease-out' }); }
  toggleBracket(on = !$('#bracket').classList.contains('open')) { const el = $('#bracket'); if (on) this.drawBracket(); el.classList.toggle('open', on); el.inert = !on; $('#i-bracket').setAttribute('aria-pressed', String(on)); }
  drawBracket() {
    const s = this.app.show; if (!s || !s.bracket) { $('#bracket').innerHTML = '<h2>The draw</h2><p class="note">The tournament runs with one pair on the field.</p>'; return; }
    const row = (id, won, lost) => `<div class="bk ${won ? 'won' : ''} ${lost ? 'lost' : ''}">${id ? badge(id, 22) + `<span>${HOUSES[id].name}</span>` : '<span class="tbd">To be decided</span>'}</div>`;
    $('#bracket').innerHTML = `<h2>The draw</h2><div class="cols">${s.bracket.map((r, i) => `<div class="col"><h3>${['Quarters', 'Semis', 'Final'][i]}</h3>${r.map((m, j) => { const w = s.won[i][j]; return `<div class="mt ${i === s.stage && j === s.slot && !w ? 'now' : ''}">${row(m[0], w && w === m[0], w && w !== m[0])}${row(m[1], w && w === m[1], w && w !== m[1])}</div>`; }).join('')}</div>`).join('')}</div>${s.eye.of ? `<p class="note">You have called ${s.eye.right} of ${s.eye.of} bouts.</p>` : ''}`;
  }
  drawer(on = !document.body.classList.contains('drawer')) { document.body.classList.toggle('drawer', on); $('#panel').inert = !on; $('#i-set').setAttribute('aria-expanded', String(on)); if (on) this.toggleBracket(false); }
  enter(sound) {
    const app = this.app; this.titleUp = false; $('#title').hidden = true; document.body.classList.remove('titled');
    if (sound && !app.S.sound) { app.S.sound = true; if (!app.sound.enable(true)) app.S.sound = false; }
    app.S.seen = true; if (app.show.on && app.show.bracket) app.show.startBout(); this.syncButtons(); $('#cv').focus();
  }
  orderTaken(k) { const o = VERBS.find((x) => x[0] === k), P = this.app.focus; P && P.say(`${P.fighters[0].name} takes the shout: ${o ? o[1].toLowerCase() : k}.`, 'order', P.fighters[0]); this.syncButtons(); }
  paceNote() { $('#paceNote').textContent = this.app.S.pace === 'brisk' ? 'Blows bite harder. A round lasts about half a minute.' : 'Lighter blows, so the armor lasts. A round can pass a minute.'; }
  syncButtons() {
    const S = this.app.S, P = this.app.focus, brain = P && P.fighters[0].brain, ord = brain && brain.order, one = (this.app.grid || 1) < 2;
    document.querySelectorAll('[data-k]').forEach((g) => g.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(S[g.dataset.k] === b.dataset.v))));
    document.querySelectorAll('[data-t]').forEach((b) => b.setAttribute('aria-pressed', String(!!S[b.dataset.t])));
    document.querySelectorAll('#verbs button').forEach((b) => b.setAttribute('aria-pressed', String(ord === b.dataset.o)));
    $('#runeA').value = S.runeA; $('#runeB').value = S.runeB; $('#b-next').hidden = one; $('#fmtRow').hidden = !one; $('#houseSel').value = S.house;
    $('#pairNote').textContent = one ? (S.format === 'tourney' ? 'Eight knights, best of three, one champion.' : 'Aurel and Vesper, round after round.') : `Pair ${this.app.pairs.indexOf(P) + 1} of 4 is in focus. Click a pair on the field, or press N, to follow it.`;
    $('#i-sound').setAttribute('aria-label', S.sound ? 'Turn sound off' : 'Turn sound on'); $('#i-bracket').hidden = S.mode !== 'duel' || S.format !== 'tourney' || !one; $('#i-cam').hidden = S.mode !== 'duel'; $('#camName').textContent = S.cam[0].toUpperCase() + S.cam.slice(1);
  }
  wire() {
    const app = this.app, S = app.S, verbs = $('#verbs'), sync = () => this.syncButtons();
    verbs.innerHTML = VERBS.map(([k, n, d, key]) => `<button data-o="${k}" aria-pressed="false" aria-keyshortcuts="${key}"><b>${n}</b> <kbd>${key}</kbd><small>${d}</small></button>`).join('');
    $('#houseSel').innerHTML = RIVALS.map((r) => `<option value="${r}">${HOUSES[r].name} ${HOUSES[r].title}</option>`).join('');
    const give = (o) => { const brain = app.focus && app.focus.fighters[0].brain; if (!brain) return; brain.order = brain.order === o ? null : o; sync(); };
    const cam = () => { S.cam = CAMS[(CAMS.indexOf(S.cam) + 1) % CAMS.length]; sync(); };
    const snd = () => { S.sound = !S.sound; if (!app.sound.enable(S.sound)) S.sound = false; sync(); };
    verbs.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) give(b.dataset.o); });
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
      const k = e.key.toUpperCase(), duel = S.mode === 'duel', btn = e.target.tagName === 'BUTTON';
      if (this.titleUp) { if (k === 'ENTER' && !btn) { e.preventDefault(); this.enter(true); } return; }
      const v = VERBS.find((x) => x[3] === k); let hit = true;
      if (k === 'ESCAPE') { this.drawer(false); this.toggleBracket(false); }
      else if (k === 'M') snd(); else if (k === 'O') this.drawer(); else if (k === 'H') document.body.classList.toggle('bare');
      else if (!duel) hit = false;
      else if (v) give(v[0]); else if (k === 'C') cam(); else if (k === 'T') this.toggleBracket();
      else if (k === ' ' && !btn) { S.paused = !S.paused; sync(); } else if (k === 'ENTER' && !btn) app.show.skip();
      else if (k === '1') app.show.back(0); else if (k === '2') app.show.back(1);
      else if (k === 'N' && app.grid > 1) $('#b-next').click(); else hit = false;
      if (hit) e.preventDefault();
    });
    document.querySelectorAll('[data-k]').forEach((g) => g.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.dataset.v === undefined) return;
      const k = g.dataset.k, v = b.dataset.v;
      if (k === 'format') { if (S.format !== v) app.show.setFormat(v); sync(); return; }
      S[k] = v; if (k === 'mode') app.setMode(v); if (k === 'pairs') app.setPairs(+v); if (k === 'pace') this.paceNote(); if (k === 'quality') app.setQuality(v); sync();
    }));
    document.querySelectorAll('[data-t]').forEach((b) => { if (!['b-sound', 'i-sound'].includes(b.id)) b.addEventListener('click', () => { S[b.dataset.t] = !S[b.dataset.t]; sync(); }); });
    for (const id of ['#b-sound', '#i-sound']) $(id).addEventListener('click', snd);
    $('#b-new').addEventListener('click', () => { app.restart(); S.paused = false; sync(); });
    $('#b-next').addEventListener('click', () => { const i = app.pairs.indexOf(app.focus); app.setFocus(app.pairs[(i + 1) % (app.grid * app.grid)]); });
    $('#i-cam').addEventListener('click', cam); $('#i-set').addEventListener('click', () => this.drawer()); $('#b-close').addEventListener('click', () => { this.drawer(false); $('#i-set').focus(); }); $('#i-bracket').addEventListener('click', () => this.toggleBracket());
    $('#versus').addEventListener('click', (e) => { const b = e.target.closest('[data-back]'); if (b) app.show.back(+b.dataset.back); });
    $('#enter').addEventListener('click', () => this.enter(true)); $('#enterQuiet').addEventListener('click', () => this.enter(false)); $('#enterBattle').addEventListener('click', () => { S.mode = 'battle'; this.enter(true); app.setMode('battle'); });
    $('#houseSel').addEventListener('change', (e) => { S.house = e.target.value; app.armor && app.armor.setHouse(); });
    for (const [id, key, i] of [['#runeA', 'runeA', 0], ['#runeB', 'runeB', 1]]) $(id).addEventListener('change', (e) => {
      S[key] = e.target.value; for (const P of app.pairs) { const f = P.fighters[i]; f.rune = S[key] === 'own' ? HOUSES[f.house].rune0 : S[key]; P.fx.setRune(f, f.rune); } });
    $('#panel').inert = true; $('#bracket').inert = true;
  }
}
