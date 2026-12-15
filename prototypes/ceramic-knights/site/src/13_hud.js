// PROTOTYPE - NOT FOR PRODUCTION
// ============================================================================
// 13 hud: knight cards with a paper doll of the armour, ticker, log, orders,
// and the panel's controls. Cards, ticker, log and orders follow the focused pair.
// ============================================================================
// the three verbs every knight fights with; key in brackets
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

class Hud {
  constructor(app) {
    this.app = app; this.tick = 0; this.tk = [];
    this.cards = app.focus.fighters.map((f, i) => this.makeCard(f, i ? $('#fcB') : $('#fcA')));
    this.wire();
    this.syncButtons(); this.paceNote(); this.newPair(app.focus);
  }
  makeCard(f, el) {
    const H = HOUSES[f.house];
    const ns = 'http://www.w3.org/2000/svg';
    el.innerHTML = `<div class="nm">${f.name}</div><div class="tg"></div>
      <svg class="doll" viewBox="0 0 54 84" role="img" aria-label="State of ${f.name}'s armor"></svg>
      <span class="lb">Body</span><div class="bar hp"><i></i></div><span class="vv v-hp"></span>
      <span class="lb">Armor</span><div class="bar ar"><i></i></div><span class="vv v-ar"></span>
      <span class="lb">Stamina</span><div class="bar st"><i></i></div><span class="vv v-st"></span>`;
    const svg = el.querySelector('svg');
    // the body under the armour
    const body = document.createElementNS(ns, 'path');
    body.setAttribute('d', 'M27 17v24M16 23l-5 26M38 23l5 26M22.6 43v38M31.4 43v38');
    body.setAttribute('stroke', 'rgba(255,255,255,.28)'); body.setAttribute('stroke-width', '4.5'); body.setAttribute('stroke-linecap', 'round'); body.setAttribute('fill', 'none');
    svg.appendChild(body);
    const parts = {};
    for (const [n, tag, attrs] of DOLL) {
      const e = document.createElementNS(ns, tag);
      if (tag === 'path') e.setAttribute('d', attrs); else attrs.split(' ').forEach((kv) => { const [k, v] = kv.split('='); e.setAttribute(k, v); });
      e.setAttribute('stroke-width', '1.1'); e.setAttribute('vector-effect', 'non-scaling-stroke');
      svg.appendChild(e); parts[n] = e;
    }
    el.style.setProperty('--house', H.css);
    return { el, f, parts, tg: el.querySelector('.tg'), hp: el.querySelector('.hp i'), ar: el.querySelector('.ar i'), st: el.querySelector('.st i'), vhp: el.querySelector('.v-hp'), var: el.querySelector('.v-ar'), vst: el.querySelector('.v-st'), flash: {} };
  }
  // a pair comes into focus (or starts afresh): the cards, the log and the orders follow it
  newPair(P) {
    if (!P) return;
    P.fighters.forEach((f, i) => { if (this.cards[i]) this.cards[i].f = f; });
    this.tags();
    this.tk.forEach((t) => t.el.remove()); this.tk = [];
    const log = $('#log'); log.textContent = '';
    for (const e of P.events.slice(-90)) this.logRow(e.text, e.kind, e.t);
    this._mid = null; this.tick = 0; this.syncButtons();
  }
  tags() { for (const c of this.cards) c.tg.textContent = `House ${c.f.name} · ${personaWords(c.f.persona)}${c.f.rune && c.f.rune !== 'none' ? ' · ' + (c.f.rune === 'keen' ? 'Keen rune' : 'Swift rune') : ''}`; }
  update(rdt) {
    const app = this.app;
    this.tick -= rdt;
    // ticker lines fade
    const now = performance.now();
    this.tk = this.tk.filter((t) => { const age = (now - t.at) / 1000; if (age > 5) { t.el.remove(); return false; } t.el.style.opacity = age > 4.2 ? 0 : 1; return true; });
    if (this.tick > 0) return;
    this.tick = 0.1;
    const P = app.focus; if (!P || !P.combat) return;
    for (const c of this.cards) {
      const f = c.f, ar = P.combat.armorTotal(f);
      c.hp.style.width = `${(100 * f.hp / BODY_HP).toFixed(1)}%`; c.vhp.textContent = Math.ceil(f.hp);
      c.ar.style.width = `${(100 * ar / 300).toFixed(1)}%`; c.var.textContent = Math.ceil(ar);
      c.st.style.width = `${f.stamina.toFixed(1)}%`; c.vst.textContent = Math.round(f.stamina);
      const H = HOUSES[f.house], base = new T.Color(f.house === 'aurel' ? 0xe9dcbf : 0x7d93c4), dark = new T.Color(0x3a2c22);
      for (const n in c.parts) {
        const e = c.parts[n], A = f.armor[n]; if (!A) continue;
        const flash = f.pieces[n] && f.pieces[n].glaze.userData.u.uFlash.value > 0.25;
        if (A.broken) { e.setAttribute('fill', 'none'); e.setAttribute('stroke', 'rgba(255,255,255,.55)'); e.setAttribute('stroke-dasharray', '2 2'); }
        else {
          const u = 1 - A.hp / A.max;
          const col = base.clone().lerp(dark, u * 0.65);
          e.setAttribute('fill', '#' + col.getHexString()); e.setAttribute('stroke', flash ? '#ff6a4d' : u > 0.01 ? '#1b1510' : 'rgba(0,0,0,.45)');
          e.removeAttribute('stroke-dasharray');
        }
        if (n === 'backplate') e.setAttribute('fill-opacity', '0.6');
      }
    }
    // the middle: which pair, how it stands
    const [A, Bf] = P.fighters, n = app.grid * app.grid;
    let st;
    if (P.state === 'down') st = `${A.down ? A.name : Bf.name} is down`;
    else if (P.state === 'rise' || P.state === 'mend') st = 'Re-arming';
    else if (A.action && A.action.name === 'bind' && Bf.action && Bf.action.name === 'bind') st = 'The blades are bound';
    else st = `Falls: Aurel ${P.falls.aurel} · Vesper ${P.falls.vesper}`;
    const html = `<b>${n > 1 ? `Pair ${app.pairs.indexOf(P) + 1} of ${n}` : `Round ${P.round}`}</b>${st}`;
    if (this._mid !== html) { $('#mid').innerHTML = html; this._mid = html; }
  }
  say(text, kind, f, P = this.app.focus) {
    // ticker
    if (kind !== 'info') {
      const d = document.createElement('div'); d.textContent = text; d.dataset.kind = kind;
      $('#ticker').appendChild(d); this.tk.push({ el: d, at: performance.now() });
      while (this.tk.length > 2) this.tk.shift().el.remove();
    }
    this.logRow(text, kind, P ? P.simT : 0);
  }
  logRow(text, kind, t) {
    const log = $('#log'), row = document.createElement('div');
    row.innerHTML = `<span class="lt"></span> <b></b>`; row.querySelector('.lt').textContent = fmtT(t); row.querySelector('b').textContent = text; row.dataset.kind = kind;
    log.prepend(row);
    while (log.children.length > 90) log.lastChild.remove();
  }
  orderTaken(k) {
    const o = VERBS.find((x) => x[0] === k), P = this.app.focus;
    P && P.say(`Aurel carries out the order: ${o ? o[1] : k}.`, 'order', P.fighters[0]);
    this.syncButtons();
  }
  paceNote() {
    $('#paceNote').textContent = this.app.S.pace === 'brisk'
      ? 'Every blow counts double: pieces break sooner and a knight goes down in about half the time.'
      : 'The design numbers: 300 body, 300 armor over thirteen pieces, 30 a blow, 15% of it through intact armor.';
  }
  syncButtons() {
    const S = this.app.S;
    document.querySelectorAll('[data-k]').forEach((g) => g.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(S[g.dataset.k] === b.dataset.v))));
    document.querySelectorAll('[data-t]').forEach((b) => b.setAttribute('aria-pressed', String(!!S[b.dataset.t])));
    const P = this.app.focus, brain = P && P.fighters[0].brain, ord = brain && brain.order;
    document.querySelectorAll('#verbs button').forEach((b) => b.setAttribute('aria-pressed', String(ord === b.dataset.o)));
    $('#runeA').value = S.runeA; $('#runeB').value = S.runeB;
    $('#b-next').hidden = (this.app.grid || 1) < 2;
    const pn = $('#pairNote'); if (pn) pn.textContent = (this.app.grid || 1) > 1 ? `Pair ${this.app.pairs.indexOf(P) + 1} of ${this.app.grid * this.app.grid} is in focus. Tap or click a pair on the field to follow it.` : 'One pair on one square of ground.';
  }
  wire() {
    const app = this.app, S = app.S;
    const verbs = $('#verbs');
    verbs.innerHTML = VERBS.map(([k, n, d, key]) => `<button data-o="${k}" aria-pressed="false" aria-keyshortcuts="${key}"><b>${n}</b> <kbd>${key}</kbd><small>${d}</small></button>`).join('');
    const give = (o) => {
      const brain = app.focus && app.focus.fighters[0].brain; if (!brain) return;
      brain.order = brain.order === o ? null : o;
      this.syncButtons();
    };
    for (const el of [verbs]) el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) give(b.dataset.o); });
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
      const v = VERBS.find((x) => x[3] === e.key.toUpperCase());
      if (v && app.S.mode === 'duel') { e.preventDefault(); give(v[0]); }
      if (e.key.toUpperCase() === 'N' && app.S.mode === 'duel' && app.grid > 1) { e.preventDefault(); $('#b-next').click(); }
    });
    document.querySelectorAll('[data-k]').forEach((g) => g.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.dataset.v === undefined) return;
      const k = g.dataset.k, v = b.dataset.v;
      S[k] = v;
      if (k === 'mode') app.setMode(v);
      if (k === 'pairs') app.setPairs(+v);
      if (k === 'pace') this.paceNote();
      if (k === 'house' && app.armor) app.armor.setHouse(v);
      this.syncButtons();
    }));
    $('#b-pause').addEventListener('click', () => { S.paused = !S.paused; this.syncButtons(); });
    $('#b-slow').addEventListener('click', () => { S.slow = !S.slow; this.syncButtons(); });
    $('#b-sound').addEventListener('click', () => { S.sound = !S.sound; if (app.sound && !app.sound.enable(S.sound)) S.sound = false; this.syncButtons(); });
    $('#b-new').addEventListener('click', () => { app.restart(); S.paused = false; this.syncButtons(); });
    $('#b-next').addEventListener('click', () => { const i = app.pairs.indexOf(app.focus); app.setFocus(app.pairs[(i + 1) % (app.grid * app.grid)]); });
    for (const [id, key, i] of [['#runeA', 'runeA', 0], ['#runeB', 'runeB', 1]]) {
      $(id).addEventListener('change', (e) => {
        S[key] = e.target.value;
        for (const P of app.pairs) { const f = P.fighters[i]; f.rune = S[key]; P.fx.setRune(f, f.rune); }
        this.tags();
      });
    }
  }
}
