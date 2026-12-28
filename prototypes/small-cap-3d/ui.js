// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does the twenty-year firm feel better as a real 3D office you can move around in?
// Date: 2026-12-28
// Everything written on the screen, as real HTML: words and numbers, charts, the floating office buttons, pages and sheets.
// It reads S (the firm) and A (what is on screen) from game.js, shows only what Sim's public functions say, and changes nothing.
'use strict';
const tune = new Proxy({}, { get: (_, k) => CONFIG[k].value }), look = new Proxy({}, { get: (_, k) => LOOK[k].value });
const { FUND, GOLD, BOND, ANALYST } = Sim, { logo, sign } = Icons;

// ---- Words and numbers
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const when = m => `${MON[m % 12]}, year ${Math.floor(m / 12) + 1}`;
const count = n => Math.floor(n).toLocaleString('en-US');
const cut = (v, d) => (Math.floor(v * 10 ** d + 1e-6) / 10 ** d).toFixed(d);
/** $1,234 under 100k, then $123k, $1.23M. */
const usd = v => { const a = Math.abs(v), r = Math.round(a), s = r < 1e5 ? count(r) : a < 1e6 ? cut(a / 1e3, 0) + 'k' : a < 1e9 ? cut(a / 1e6, a < 1e7 ? 2 : a < 1e8 ? 1 : 0) + 'M' : cut(a / 1e9, a < 1e10 ? 2 : 0) + 'B'; return (v < 0 && r > 0 ? '-$' : '$') + s; };
const round$ = v => usd(v).replace(/\.0+(?=[MB])/, '');
const signed = v => (v < 0 && Math.round(v) ? '' : '+') + usd(v);
const price = p => p >= 1e5 ? usd(p).slice(1) : p >= 1000 ? count(Math.round(p)) : p.toFixed(p > 0 && p < 0.1 ? 3 : 2);
const size = v => { const a = Math.abs(v) * 100; return a >= 1e4 ? count(a / 1e3) + 'k%' : a >= 100 ? count(Math.round(a)) + '%' : a.toFixed(1) + '%'; };
const rate = v => String(+(v * 100).toFixed(1)) + '%';
const paysText = v => v.pays >= 0.005 ? `Pays about ${rate(v.pays)} a year` : v.lastPaid > 0 ? 'Pays very little' : 'Pays nothing';
const pct = v => (v < 0 ? '-' : '+') + size(v);
const pieces = n => n >= 1e5 ? usd(n).slice(1) : n >= 100 ? count(n) : n < 0.1 ? 'less than 0.1' : cut(n, 1).replace('.0', '');
const part = n => n < 0.1 ? 'a sliver' : pieces(n) + (pieces(n) === '1' ? ' share' : ' shares');
const months = n => n + (n === 1 ? ' month' : ' months');
const short = (S, i) => i < FUND ? Sim.COMPANIES[S.co[i].key].short : { [FUND]: 'The fund', [GOLD]: 'Gold', [BOND]: 'City Bonds' }[i];
const shut = i => i < FUND && S.co[i].gone !== false;
const yearly = (log, n = log.length - 1) => n < 1 ? 0 : Math.pow(log[log.length - 1] / log[log.length - 1 - n], 12 / n) - 1;
const fee = v => v < 0.005 ? '$0' : v < 100 ? '$' + v.toFixed(2) : usd(v);
const eps = v => v >= 1000 ? price(v) : v.toFixed(2);
const firstLine = s => { const k = s.indexOf('. '); return k > 0 ? s.slice(0, k + 1) : s; };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
/** Money or a share gained or lost: arrow, sign and colour together. */
const mark = v => v < 0 ? '▼' : '▲', gain = (v, x = '') => `<span class="n ${v < 0 ? 'dn' : 'up'}">${Math.round(v) ? mark(v) + ' ' : ''}${signed(v)}${x}</span>`, move = (v, x = '') => `<span class="n ${v < 0 ? 'dn' : 'up'}">${mark(v)} ${pct(v)}${x}</span>`;

// ---- Putting it on the page: only what changed is touched, so a tap, the focus and the scrolling all survive
const UI = (() => {
  const $ = id => document.getElementById(id), seen = new WeakMap(), pen = document.createElement('canvas').getContext('2d'), FONT = 'ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  function morph(a, b) {
    if (a.nodeType === 3) { if (a.data !== b.data) a.data = b.data; return; }
    for (const q of [...b.attributes]) if (a.getAttribute(q.name) !== q.value) a.setAttribute(q.name, q.value);
    for (const q of [...a.attributes]) if (!b.hasAttribute(q.name)) a.removeAttribute(q.name);
    kids(a, b);
  }
  function kids(a, b) {
    const from = [...a.childNodes], to = [...b.childNodes];
    to.forEach((n, i) => { const o = from[i]; if (!o) a.appendChild(n); else if (o.nodeName === n.nodeName && (o.nodeType !== 1 || o.getAttribute('data-key') === n.getAttribute('data-key') && o.getAttribute('data-id') === n.getAttribute('data-id'))) { if (!o.isEqualNode(n)) morph(o, n); } else a.replaceChild(n, o); });
    for (let i = to.length; i < from.length; i++) from[i].remove();
  }
  /** Shows html in el; returns true when something was different. */
  function put(el, html) { if (seen.get(el) === html) return false; seen.set(el, html); const t = document.createElement('template'); t.innerHTML = html; kids(el, t.content); return true; }
  const widths = {}; const wide = (s, px, bold) => { const k = px + (bold ? 'b' : '') + s; if (widths[k] === undefined) { pen.font = `${bold ? 700 : 400} ${px}px ${FONT}`; widths[k] = pen.measureText(s).width; } return widths[k]; };
  return { $, put, wide };
})();
const btn = (id, label, look = 'sand', more = '') => `<button type="button" class="btn ${look}" data-id="${id}"${look === 'off' ? ' aria-disabled="true"' : ''} ${more}>${label}</button>`;
const round = (id, icon, name, cls = '') => `<button type="button" class="round ${cls}" data-id="${id}" aria-label="${name}">${sign(icon)}</button>`;
const row = (a, b, cls = '') => `<div class="row ${cls}"><span>${a}</span><b class="n">${b}</b></div>`;
const vw = () => document.documentElement.clientWidth, pageW = () => Math.min(vw(), 560) - (vw() < 350 ? 20 : 24);

// ---- Charts: clean lines at the screen's own sharpness
const T = (s, x, y, c, at = 'start', w = 500) => `<text x="${x}" y="${y}" fill="${LOOK.C[c]}" text-anchor="${at}" font-weight="${w}" stroke="${LOOK.C.ink}" stroke-width="4" paint-order="stroke" stroke-linejoin="round">${s}</text>`;
function line(d, X, Y, c, base) {
  const n = d.length, pts = d.map((p, k) => `${X(k).toFixed(1)} ${Y(p).toFixed(1)}`), path = 'M' + pts.join('L');
  return (base === undefined ? '' : `<path d="${path}L${X(n - 1).toFixed(1)} ${base}L${X(0).toFixed(1)} ${base}Z" fill="${LOOK.C[c]}" opacity=".15"/>`) + `<path d="${path}" fill="none" stroke="${LOOK.C[c]}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
}
const box = (w, h, inside, name) => `<svg class="chart" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(name)}"><rect width="${w}" height="${h}" rx="16" fill="${LOOK.C.ink}"/>${[1, 2, 3].map(k => `<path d="M10 ${Math.round(h * k / 4) + 0.5}H${w - 10}" stroke="${LOOK.C.slate}" opacity=".45"/>`).join('')}${inside}</svg>`;
const RANGES = [['1 year', 12], ['5 years', 60], ['All', 1e4]];
/** One price over time: the line, its high and low, what you paid, and where you came in. */
function priceChart(w, h, i, v) {
  const [name, n] = RANGES[A.range]; let d = v.hist; if (shut(i)) d = d.slice(0, d.length - Math.max(0, d.length - d.findIndex(p => !(p > 0)) - 1)); d = d.slice(-n - 1); if (d.length < 2) d = [d[0] || 0, d[0] || 0];
  let lo = Math.min(...d), hi = Math.max(...d); const avg = v.shares ? v.cost / v.shares : 0, span = Math.max(hi - lo, hi * 0.02), near = avg && i !== BOND && avg > lo - span * 0.6 && avg < hi + span * 0.6, top = hi, low = lo; if (near) { lo = Math.min(lo, avg); hi = Math.max(hi, avg); }
  const pad = Math.max((hi - lo) * 0.06, hi * 0.01, 1e-6); lo -= pad; hi += pad; const X = k => 12 + k / (d.length - 1) * (w - 26), Y = p => h - 26 - (p - lo) / (hi - lo) * (h - 54), up = d[d.length - 1] >= d[0], c = up ? 'mint' : 'coral'; let s = '';
  s += line(d, X, Y, c, h - 8); const s0 = d.length - 1 - S.month; if (s0 > 2 && s0 < d.length - 1 && !shut(i)) { const x = X(s0).toFixed(1); s += `<path d="M${x} 26V${h - 24}" stroke="${LOOK.C.mist}" stroke-width="1.5" stroke-dasharray="1 5" stroke-linecap="round"/>` + T('You came in', Math.max(i === BOND ? 46 : UI.wide('Low ' + price(low), 13) + 64, Math.min(w - 46, x)), h - 8, 'mist', 'middle'); }
  if (near) { const y = Y(avg); s += `<path d="M12 ${y.toFixed(1)}H${w - 14}" stroke="${LOOK.C.gold}" stroke-width="2" stroke-dasharray="0.1 6" stroke-linecap="round"/>` + T('Paid', w - 12, y > 48 ? y - 7 : y + 17, 'gold', 'end', 600); }
  s += `<circle cx="${X(d.length - 1).toFixed(1)}" cy="${Y(d[d.length - 1]).toFixed(1)}" r="4" fill="${LOOK.C.paper}"/>`;
  if (i !== BOND) s += T('High ' + price(top), 12, 19, 'mist') + T('Low ' + price(low), 12, h - 8, 'mist') + (d[0] > 0 ? T(`${mark(up ? 1 : -1)} ${pct(d[d.length - 1] / d[0] - 1)}`, w - 12, 19, c, 'end', 600) : '');
  return box(w, h, s, `Price of ${v.name}, ${name}. High ${price(top)}, low ${price(low)}.`);
}
function worthChart(w, h) {
  const d = S.worthLog.length > 1 ? S.worthLog : [S.worthLog[0], S.worthLog[0]]; let lo = Math.min(...d), hi = Math.max(...d); const a = lo, b = hi, pad = Math.max((hi - lo) * 0.06, hi * 0.02); lo -= pad; hi += pad;
  const X = n => 12 + n / (d.length - 1) * (w - 26), Y = p => h - 26 - (p - lo) / (hi - lo) * (h - 50); return box(w, h, line(d, X, Y, 'gold', h - 8) + (b > a ? T('High ' + usd(b), 12, 19, 'mist') + T('Low ' + usd(a), 12, h - 8, 'mist') : ''), `What the firm was worth. High ${usd(b)}, low ${usd(a)}.`);
}
function versusChart(w, h) {
  const u = S.youLog, f = S.fundLog; if (u.length < 2) return box(w, h, T('Two lines start here next month', w / 2, h / 2 + 5, 'cream', 'middle'), 'No line yet');
  let lo = Math.min(...u, ...f), hi = Math.max(...u, ...f); const pad = Math.max((hi - lo) * 0.08, 0.01); lo -= pad; hi += pad; const X = n => 12 + n / (u.length - 1) * (w - 66), Y = p => h - 12 - (p - lo) / (hi - lo) * (h - 24);
  let a = Y(u[u.length - 1]), b = Y(f[f.length - 1]); if (Math.abs(a - b) < 17) { const m = Math.max(24, Math.min(h - 24, (a + b) / 2)), q = a <= b ? 1 : -1; a = m - 8.5 * q; b = m + 8.5 * q; } const fit = y => Math.max(18, Math.min(h - 8, y + 5));
  return box(w, h, line(f, X, Y, 'mist') + line(u, X, Y, 'gold') + T('You', w - 46, fit(a), 'gold', 'start', 700) + T('Fund', w - 46, fit(b), 'mist', 'start', 600), 'Your investing in gold against the fund in grey');
}
function barChart(w, h, v) {
  const b = v.bars, hi = Math.max(...b.map(q => q.eps), 1e-9), bw = Math.min(26, (w - 16) / Math.max(1, b.length) - 5); if (!b.length) return box(w, h, T('No reports yet', w / 2, h / 2 + 5, 'mist', 'middle'), 'No reports yet');
  const x0 = (w - b.length * (bw + 5) + 5) / 2; return box(w, h, b.map((q, k) => { const x = x0 + k * (bw + 5), t = Math.max(3, q.eps / hi * (h - 40)), last = k === b.length - 1; let s = `<rect x="${x.toFixed(1)}" y="${(h - 24 - t).toFixed(1)}" width="${bw.toFixed(1)}" height="${t.toFixed(1)}" rx="3" fill="${LOOK.C[last ? 'gold' : 'sky']}"/>`; if (q.corrected) for (let y = h - 28; y > h - 24 - t + 3; y -= 6) s += `<path d="M${(x + 3).toFixed(1)} ${y}h${(bw - 6).toFixed(1)}" stroke="${LOOK.C.ink}" stroke-width="1.5"/>`; return s + T(q.year > 0 ? q.year : '*', (x + bw / 2).toFixed(1), h - 8, last ? 'gold' : 'mist', 'middle'); }).join(''), 'Earned a share, by year');
}

// ---- The office: every control floats by itself over the world
const goalPart = () => { const w = Sim.worth(S), g = Sim.goalNext(S); return g ? { f: Math.max(0, Math.min(1, (w - g.from) / (g.target - g.from))), t: round$(g.target) } : null; };
function money(strip) {
  const w = Sim.worth(S), g = goalPart(), d = A.dcash, flash = d && A.wt < d.until && Math.round(d.v), shape = strip ? 'part' : 'pill', here = A.screen === 'worth';
  const said = `Cash ${usd(S.cash)}`, tight = flash && UI.wide(`${said} ▲${signed(d.v)}`, 14, 1) > vw() - 196;
  return `<button type="button" class="${shape} worth ${w < tune.warn_worth ? 'warn' : ''}" data-id="worth" ${here ? 'aria-disabled="true"' : ''} aria-label="The firm is worth ${usd(w)}. Cash ${usd(S.cash)}."><b class="n">${usd(w)}${w < tune.warn_worth ? ' !' : ''}</b><span class="n">${tight ? usd(S.cash) : said}${flash ? ` <i class="${d.v < 0 ? 'dn' : 'up'}">${mark(d.v)}${signed(d.v)}</i>` : ''}</span></button>
  <button type="button" class="${shape} date" data-id="date" ${here ? 'aria-disabled="true"' : ''} aria-label="${S.phase === 'done' ? 'Year 20, done' : when(S.month)}. ${g ? 'Next goal ' + g.t : 'All goals met'}."><b>${S.phase === 'done' ? 'Year 20, done' : when(S.month)}</b><span class="n">${g ? `<i class="bar"><i style="width:${Math.round(g.f * 100)}%"></i></i>Goal ${g.t}` : 'All goals met'}</span>${S.phase === 'month' ? `<i class="mline"><i id="mline" style="transform:scaleX(${A.acc.toFixed(3)})"></i></i>` : ''}</button>`;
}
function bannerHTML() {
  const e = A.banners[0]; if (!e || A.speed === FAST || A.sheet || A.ghost) return ''; const key = e.type === 'offer' ? 'SHOT' : e.type !== 'arrive' && e.i >= 0 && S.co[e.i] ? S.co[e.i].key : null, icon = e.type === 'div' ? 'letter' : e.type === 'arrive' ? (e.who === 'person' ? 'plus' : 'home') : 'news';
  let s = e.text; if (e.type !== 'arrive' && (e.type === 'offer' || UI.wide(s, 15) > (vw() - 142) * 2.75)) s = firstLine(s);
  return `<button type="button" class="pill news" data-id="banner">${key ? logo(key, 32) : `<span class="ic">${sign(icon, 24)}</span>`}<span>${esc(s)}</span></button>`;
}
const HINTS = { look: ['Drag to look around. Pinch to zoom.', 'Drag to look around. Use the wheel to zoom.'], tap: ['Tap a person or desk to go closer. Your desk opens the market.', 'Click a person or desk to go closer. Your desk opens the market.'], turn: ['Turn with two fingers, or use the round buttons.', 'Turn with the right mouse button, Q and E, or the round buttons.'] };
/** The one thing said above the chips. */
function hintHTML() {
  const own = Sim.holdings(S).length, say = s => `<div class="pill call">${s}</div>`, tell = (a, b) => `<div class="pill tell"><b>${esc(a)}</b><span>${esc(b)}</span></div>`;
  if (A.speed === FAST) return say('Skipping ahead. Touch to stop.'); if (A.tip) return tell(A.tip.a, A.tip.b); if (A.card || Cam.auto) return '';
  if (A.hint) return say(HINTS[A.hint.k][matchMedia('(pointer: fine)').matches ? 1 : 0]); if (S.phase !== 'month') return ''; if (!A.speed) return say(own ? 'Paused' : 'Paused. Take your time.');
  if (S.month >= 3 && own && !A.seen.fast) return tell('A quiet spell?', 'The gold key skips ahead until something happens. Any touch stops it.'); return '';
}
function chipsHTML() {
  const own = Sim.holdings(S).slice(0, 3); if (!own.length) return btn('primary', S.trades ? 'Pick something to own' : 'Pick your first investment', 'leaf chipbtn', S.phase === 'month' ? '' : 'hidden');
  const small = vw() < 351, px = small ? 13 : 14, room = (Math.min(vw(), 480) - 16 - 6 * (own.length - 1)) / own.length - (small ? 42 : 53);
  return own.map((i, n) => {
    const v = Sim.view(S, i), sh = A.shake && A.shake.i === i && A.t < A.shake.until ? 'shake' : '', one = own.length === 1, r = v.gain / v.cost, name = UI.wide(v.name, px, 1) < room - (one ? 90 : 18) ? esc(v.name) : v.key;
    let g = i === BOND ? `Pays ${rate(v.pays)}` : signed(v.gain) + (one ? ' so far' : ''); if (!one && UI.wide(g, px, 1) > room) g = i === BOND ? rate(v.pays) : pct(r); if (i !== BOND && !one && UI.wide(g, px, 1) > room) g = (r < 0 ? '-' : '+') + Math.round(Math.abs(r) * 100) + '%';
    return `<button type="button" class="chip ${sh}" data-id="chip${n}">${logo(v.key, small ? 26 : 32)}<span><b>${name}${i !== BOND && Math.round(v.gain) ? `<em class="${v.gain < 0 ? 'dn' : 'up'}">${mark(v.gain)}</em>` : ''}</b><i class="n ${i === BOND ? '' : v.gain < 0 ? 'dn' : 'up'}">${g}</i></span>${one ? `<b class="n end">${usd(v.value)}</b>` : ''}</button>`;
  }).join('');
}
function cardHTML() {
  const t = A.card && target(A.card); if (!t) return ''; let more = '', keys = ''; const job = t.kind === 'desk' || t.kind === 'area' ? '' : t.job, notes = k => Sim.comfort(S, k).slice(0, 2).map(c => `<p class="${c.d > 0 ? 'up' : 'dn'}">${c.d > 0 ? '+' : '-'} ${esc(c.text)}</p>`).join('');
  if (t.kind === 'me') keys = btn('open-market', 'Open the market', 'leaf') + btn('open-worth', 'What you are worth');
  else if (t.id === 'odette' && S.analyst) { more = `<div class="mood"><span>Mood</span><i class="meter ${S.analyst.mood < 40 ? 'low' : S.analyst.mood < 65 ? 'mid' : ''}"><i style="width:${S.analyst.mood}%"></i></i><b class="n">${S.analyst.mood}</b></div>${notes(Sim.analystDesk(S))}`; keys = btn('grow', 'Grow the firm'); }
  else if (t.kind === 'person') more = `<p class="soft">Costs nothing. Changes no numbers.</p>${t.desk !== null && t.desk !== undefined ? notes(t.desk) : ''}`; else if (t.kind === 'desk') keys = btn('grow', 'Grow the firm');
  return `<section class="card" data-key="card" aria-label="${esc(t.name)}"><header><div><h2>${esc(t.kind === 'me' ? 'You' : t.name)}</h2>${job && t.kind !== 'me' ? `<p class="soft">${esc(job)}</p>` : ''}</div>${round('cardprev', 'left', 'Previous person or desk')}${round('cardnext', 'right', 'Next person or desk')}${round('close', 'close', 'Close')}</header><p>${esc(t.doing || '')}</p>${more}${keys ? `<div class="btns">${keys}</div>` : ''}</section>`;
}
function officeHTML() {
  const g = A.ghost, open = !A.sheet, side = `<div id="side">${g || A.card ? '' : round('mute', muted ? 'mute' : 'sound', muted ? 'Sound is off' : 'Sound is on')}${round('zoomin', 'plus', 'Zoom in')}${round('zoomout', 'minus', 'Zoom out')}${round('turnleft', 'turnl', 'Turn left')}${round('turnright', 'turnr', 'Turn right')}${g || A.card || Cam.auto || A.home ? '' : round('home', 'home', 'Start view')}</div>`;
  if (g) {
    const why = g.ok ? Sim.comfort({ ...S, desks: [...S.desks, { x: g.x, y: g.y }] }, S.desks.length).map(c => `<span class="${c.d > 0 ? 'up' : 'dn'}">${c.d > 0 ? '+' : '-'} ${esc(c.text)}</span>`).slice(0, 2).join('') || '<span>A plain, quiet spot.</span>' : '<span>Drag it to a green spot on the floor.</span>';
    return `<div id="pills">${money()}</div><div id="newsrow"><div class="pill call">Where should the desk go?</div></div>${side}<div id="low"><div id="chips"><div class="pill why">${why}</div></div><div id="keys">${btn('cancel', 'Cancel')}${btn('primary', `Place for ${usd(tune.desk_price)}`, g.ok ? 'leaf' : 'off')}</div></div>`;
  }
  const hint = open ? hintHTML() : '', point = /gold key/.test(hint);
  return `<div id="pills">${money()}</div><div id="newsrow">${bannerHTML()}</div>${open ? side : ''}${open ? `<div id="low"><div id="hint">${hint}</div>${A.card ? '' : `<div id="chips">${chipsHTML()}</div>`}${cardHTML()}<div id="keys">${btn('market', 'Market')}${btn('grow', 'Grow')}<button type="button" class="btn ${A.speed ? 'sand' : 'gold'} ico" data-id="play" aria-label="${A.speed ? 'Pause' : 'Go on'}">${sign(A.speed ? 'pause' : 'play')}</button>${btn('next', 'Next month', 'leaf')}<button type="button" class="btn ${A.speed === FAST || point ? 'gold' : 'sand'} ico ${point ? 'point' : ''}" data-id="fast" aria-label="Skip ahead">${sign('fast')}</button></div></div>` : ''}`;
}
function titleHTML() {
  const on = saved && saved.S.phase === 'month';
  return `<div class="plate"><h1>Small Cap</h1><p>Twenty years</p></div><div class="tkeys">${on ? btn('primary', `Continue: ${when(saved.S.month)}, <span class="n">${usd(Sim.worth(S))}</span>`, 'leaf big') + btn('fresh', A.erase ? 'Erase this run? Tap again' : 'New firm', A.erase ? 'brick' : 'sand') : btn('primary', 'Open your firm', 'leaf big') + '<p class="pill call">$10,000 and twenty years. Saves itself.</p>'}</div>`;
}
/** For a screen reader and the Tab key: everyone and everything in the office. */
const listHTML = () => `<h2>In the office</h2>${World.targets().map(t => `<button type="button" class="tabto" data-id="go-${t.id}">${esc(t.kind === 'me' ? 'You' : t.name)}${t.job && t.kind !== 'me' ? ', ' + esc(t.job.toLowerCase()) : ''}${t.id === 'odette' && S.analyst ? ', mood ' + S.analyst.mood : ''}</button>`).join('')}`;

// ---- Pages
const BACKTO = () => ({ office: 'Back to office', market: 'Back', company: 'Back', worth: 'Back' })[A.back[A.back.length - 1] || 'office'];
const page = (key, head, body, foot) => `<div class="pg" data-key="${key}"><div class="strip"><div class="in">${money(true)}</div></div><div class="in head">${head}</div><div class="scroll" data-scroll="1"><div class="in">${body}</div></div><div class="in foot">${foot}</div></div>`;
function marketHTML() {
  const tabs = `<div class="tabs" role="group" aria-label="What to look at">${['Companies', 'Fund & more', 'Long shots'].map((s, k) => `<button type="button" class="tab ${A.tab === k ? 'on' : ''}" aria-pressed="${A.tab === k}" data-id="tab${k}">${esc(s)}</button>`).join('')}</div>`, first = A.waitTip ? '<p class="wait">Everything waits while you look.</p>' : '';
  return page('market' + A.tab, tabs, first + [companiesHTML, fundsHTML, shotsHTML][A.tab](), `<div class="btns">${btn('back', 'Back to office')}${btn('news', 'News')}</div>`);
}
function companiesHTML() {
  let s = ''; for (let i = 0; i < 12; i++) {
    const v = Sim.view(S, i), f = Sim.COMPANIES[v.key];
    s += shut(i) ? `<button type="button" class="cell shut" data-id="cell${i}"><div>${`<span class="hole">${sign('close', 22)}</span>`}<b>${v.key}</b><b class="end">Closed</b></div><div><span>${esc(v.industry)}</span></div></button>`
      : `<button type="button" class="cell" data-id="cell${i}"><div>${logo(v.key, 32)}<b>${v.key}</b><b class="n end">${price(v.p)}</b></div><div><span>${esc(f.short)}</span><span class="end">${v.year === null ? 'New here' : move(v.year)}</span></div><div><span class="soft">${v.industry}</span>${v.shares ? `<b class="n end own">${sign('coin', 16)}${usd(v.value)}</b>` : ''}</div></button>`;
  }
  return `<p class="cap">Price now, and the change over a year</p><div class="cells">${s}</div>`;
}
const flip = () => `<button type="button" class="toggle" role="switch" aria-checked="${!!S.reinvest}" data-id="reinvest"><span>Put dividends back to work</span><b>${S.reinvest ? 'On' : 'Off'}</b><i class="${S.reinvest ? 'on' : ''}"></i></button>`;
function fundsHTML() {
  let s = ''; for (let i = FUND; i <= BOND; i++) { const v = Sim.view(S, i); s += `<button type="button" class="asset" data-id="asset${i}"><div>${logo(v.key, 44)}<span class="who"><b>${v.name}</b>${v.shares ? `<b class="n own">${sign('coin', 16)}${usd(v.value)}</b>` : ''}</span><span class="end"><b class="n">$${price(v.p)}</b>${i === BOND ? `<span>Pays ${rate(v.pays)} a year</span>` : move(v.year || 0, ' in a year')}</span></div><p>${esc(v.about)}</p></button>`; }
  const share = Sim.worth(S) > 0 ? Sim.invested(S) / Sim.worth(S) : 0; return `${s}${flip()}<p>Cash ${usd(S.cash)} earns ${rate(tune.cash_rate)} a year.</p><p>Clients pay you ${usd(Sim.feeNow(S))} a month. They only pay for the part of your own money that is invested, now ${Math.round(share * 100)}%.</p>`;
}
const noteHTML = () => A.note ? `<p class="note ${A.note.bad ? 'dn' : 'up'}" role="status">${esc(A.note.text)}</p>` : '';
function shotsHTML() {
  const max = Sim.maxVenture(S), v = S.ventures.slice().reverse(), all = v.reduce((a, q) => a + q.put, 0);
  return `<p>Tiny new firms. Most sink. A few pay ten times. Your money is locked for a few years.</p>${S.offers.map((o, k) => o ? `<div class="offer"><div>${logo('SHOT', 40)}<b>${esc(o.name)}</b><span class="soft end">Until ${MON[o.until % 12]}</span></div><p>${esc(o.text)}</p>${btn('offer' + k, max >= 1 ? 'Put in' : S.cash < 1 ? 'No cash' : 'Enough', max >= 1 ? 'leaf' : 'off')}</div>` : '<div class="offer gone">You are in. Someone else will ask later.</div>').join('')}${noteHTML()}
  ${v.length ? `<div class="paper"><h3>Still out there, ${usd(all)} put in</h3>${v.map(q => row(esc(q.name), `${usd(q.put)}, ${when(q.month)}`)).join('')}</div>` : '<p>You have no long shots out yet.</p>'}`;
}
function companyHTML() {
  const i = A.sel, v = Sim.view(S, i), off = shut(i), firm = i < FUND && !off, w = pageW(), sh = A.shake && A.shake.i === i && A.t < A.shake.until ? 'shake' : '', notes = [];
  if (v.hunch) notes.push(['Odette has a hunch', `"${v.hunch}"`]); if (v.story && firm) { const ago = S.month - v.story.month; notes.push([ago < 1 ? 'Talk this month' : ago < 1.5 ? 'Talk last month' : ago > 24 ? 'Old talk' : `Talk, ${ago} months ago`, v.story.text]); }
  notes.push(off ? ['Gone', `${v.name} has shut. Another ${v.industry.toLowerCase()} firm may take its place one day.`] : ['What it is', v.about]);
  const head = `<div class="cohead">${logo(v.key, 44)}<div><h2>${esc(v.name)}</h2><p class="soft">${i < FUND ? `${v.key}, ${v.industry.toLowerCase()}` : v.key}</p></div>${round('prev', 'left', 'Previous', 'flat')}${round('nextco', 'right', 'Next', 'flat')}</div>`;
  const now = off ? '<b class="price">Closed</b><p>Its shares are worth nothing.</p>' : `<b class="price n ${sh}">$${price(v.p)}</b>` + (i === BOND ? '<p>The price stays the same</p>' : `<p>${move(v.month, ' this month')}</p><p>${v.year === null ? 'New on the market' : move(v.year, ' in a year')}</p>`);
  const bw = Math.min(210, Math.round(w * 0.5)), pays = firm ? `<div class="pair"><button type="button" class="bars" data-id="bars" aria-label="Earned a share, year by year"><b>Earned a share</b>${barChart(bw - 24, 112, v)}</button><div class="paper"><p class="${v.lastPaid > 0 ? 'up' : ''}">${paysText(v)}</p>${v.owes ? `<p>${v.owes}</p>` : ''}</div></div>` : i >= FUND ? `<p class="${v.lastPaid > 0 ? 'up' : ''}">${v.lastPaid > 0 ? `${paysText(v)}, ${i === BOND ? 'monthly' : 'in four parts'}.` : 'Pays nothing while you hold it.'}</p>` : '';
  const tax = !A.seen.tax || i === BOND ? '' : v.monthsToLow ? ` Tax drops in ${v.monthsToLow}.` : ' Lower tax now.';
  const own = v.shares ? `<div class="own2"><b>${UI.wide(`You own ${pieces(v.shares)}, worth ${usd(v.value)}`, 16, 1) + UI.wide(signed(v.gain), 16, 1) + 26 < w ? `You own ${pieces(v.shares)}, worth ${usd(v.value)}` : `You own ${usd(v.value)} of it`}</b><b>${i !== BOND || Math.abs(v.gain) >= 1 ? gain(v.gain) : ''}</b></div>${A.note ? noteHTML() : `<p class="soft">${v.held ? `Held ${months(v.held)}.${tax}` : `Bought this month.${tax}`}</p>`}` : off ? noteHTML() : `<div class="own2"><b>You own none</b></div>${A.note ? noteHTML() : `<p class="soft">Cash to spend: ${usd(S.cash)}</p>`}`;
  const can = !off && S.cash >= 1 && S.phase === 'month', has = v.shares > 0 && !off && S.phase === 'month';
  return page('company', head, `<div class="now"><div>${now}</div>${off ? '' : logo(v.key, 96)}</div><div>${priceChart(w, 180, i, v)}<div class="ranges" role="group" aria-label="How far back">${RANGES.map((r, k) => `<button type="button" class="tab ${A.range === k ? 'on' : ''}" aria-pressed="${A.range === k}" data-id="range${k}">${r[0]}</button>`).join('')}</div></div>${pays}${notes.map(n => `<div class="paper"><h3>${n[0]}</h3><p>${esc(n[1])}</p></div>`).join('')}`,
    `${own}<div class="btns">${btn('buy', off ? 'Closed' : can ? 'Buy' : 'No cash to buy', can ? 'leaf' : 'off')}${btn('sell', has ? 'Sell' : 'None to sell', has ? 'brick' : 'off')}</div><div class="btns">${btn('back', 'Back')}${S.phase === 'month' ? btn('next', 'Next month') : ''}</div>`);
}
let report = null; const yearNow = () => { const k = [S.seed, S.month, S.trades, S.phase].join(); if (!report || report.k !== k) report = { k, r: Sim.yearReport(S) }; return report.r; };
const bestWorst = R => row(R.best ? `Best: ${esc(R.best.name)}` : 'Best: nothing gained', R.best ? gain(R.best.gain) : '') + row(R.worst ? `Worst: ${esc(R.worst.name)}` : 'Worst: nothing lost', R.worst ? gain(R.worst.gain) : '');
function worthHTML() {
  const w = pageW(), R = yearNow();
  return page('worth', '<h2 class="solo">What you are worth</h2>', `<div><p class="cap two"><span>The firm, month by month</span><b class="n">Best ${usd(S.best)}</b></p>${worthChart(w, 160)}</div><div><p class="cap">Your investing against the fund</p>${versusChart(w, 160)}</div>
  <div class="paper">${S.month < 12 ? '<p>Yearly averages come after one year.</p>' : row('You, on average', move(yearly(S.youLog), ' a year')) + row('The fund', move(yearly(S.fundLog), ' a year'))}</div>
  <div class="goals">${[tune.goal_1, tune.goal_2, tune.goal_3, tune.goal_4].map((g, n) => `<div class="${S.goals[n] ? 'on' : ''}"><b class="n">${round$(g)}</b><span>${S.goals[n] ? sign('tick', 18) + 'Done' : 'To go'}</span></div>`).join('')}</div><div class="paper"><h3>In year ${R.year}</h3>${bestWorst(R)}</div>`, `<div class="btns">${btn('back', S.phase === 'month' ? BACKTO() : 'Back')}</div>`);
}

// ---- Sheets: the clock always waits for them
const sheet = (key, title, body, keys, o = {}) => `<section class="sheet ${o.dark ? 'dark' : ''}" data-key="${key}" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1"><h2>${esc(title)}</h2>${o.sub ? `<p class="sub">${o.sub}</p>` : ''}<div class="scroll" data-scroll="1">${body}</div><div class="keys">${keys}</div></section>`;
function messageHTML(key, m) {
  return sheet(key, m.title, `<div class="${m.logo ? 'with' : ''}">${m.logo ? logo(m.logo, 44) : ''}<p>${esc(m.body)}</p></div>${m.rows.length ? `<div class="rows">${m.rows.map(r => row(esc(r[0]), r[1])).join('')}</div>` : ''}${m.foot ? `<p class="footnote">${esc(m.foot)}</p>` : ''}`, `<div class="btns">${m.other ? btn(m.other[0], m.other[1]) : ''}${btn('primary', m.main || 'Carry on', 'leaf')}</div>`, m);
}
function stopHTML() {
  const e = A.ev, mv = i => S.prev[i] > 0 ? S.p[i] / S.prev[i] - 1 : 0, has = i => S.lots[i].length > 0, own = i => Sim.view(S, i), m = { title: '', body: e.text, rows: [] }, key = 'stop' + e.type + S.month + '.' + A.queue.length, see = ['see', 'See company'];
  if (e.type === 'crash') { const ch = Sim.holdings(S).reduce((a, i) => { const q = own(i).value; return a + q - q / (1 + mv(i)); }, 0); Object.assign(m, { title: 'Market crash', dark: true, rows: [['The fund this month', move(e.move)], ['What you own', gain(ch)], ['Your cash', usd(S.cash)]], foot: ch < -1 ? 'Hold on, sell, or buy while it is cheap?' : 'Stay in cash, or buy while it is cheap?', other: ['see', 'See market'] }); }
  else if (e.type === 'jump') Object.assign(m, { title: `${short(S, e.i)} ${mv(e.i) < 0 ? 'fell' : 'rose'} ${size(mv(e.i))}`, logo: S.co[e.i].key, rows: has(e.i) ? [['Yours is now worth', usd(own(e.i).value)], ['Since you bought', gain(own(e.i).gain)]] : [], other: see });
  else if (e.type === 'wave') { const a = [e.sector * 2, e.sector * 2 + 1].filter(i => !shut(i)); Object.assign(m, { title: `${Sim.INDUSTRIES[e.sector]} news`, rows: a.map(i => [short(S, i) + (has(i) ? ', yours' : ''), move(mv(i))]), other: a.length ? see : null }); }
  else if (e.type === 'bust') Object.assign(m, { title: 'Closed for good', dark: true, rows: [['You lost', gain(e.amount)]], foot: 'The loss lowers tax on later gains.' });
  else if (e.type === 'venture') { const w = e.amount > e.put; Object.assign(m, { title: w ? 'It came in!' : e.amount < 1 ? 'Lost at sea' : 'Back in port', logo: 'SHOT', rows: [['You put in', usd(e.put)], ['You get', usd(e.amount)], ['Up or down', gain(e.amount - e.put)]] }); }
  else if (e.type === 'forced') Object.assign(m, { title: 'Short of cash', rows: [['Bills each month', usd(Sim.billsNow(S))], ['Clients pay you', usd(Sim.feeNow(S))]], foot: 'A little cash on hand keeps this from happening.' });
  else if (e.type === 'warn') Object.assign(m, { title: 'Careful', dark: true, rows: [['You are worth', usd(Sim.worth(S))], ['The firm needs', usd(tune.floor_worth)]] });
  else if (e.type === 'goal') { const g = Sim.goalNext(S); Object.assign(m, { title: `${round$(e.amount)}!`, body: `The firm is worth ${round$(e.amount)}. ${e.n < 2 ? 'A plaque goes up on the wall.' : 'Not many get this far.'}`, rows: [['It took', months(S.month)], ['Next goal', g ? round$(g.target) : 'none left']] }); }
  else if (e.type === 'firstdiv') return sheet(key, 'Money in the post', `<p>Your first dividend: ${usd(e.amount)} after tax. Some companies share what they earn, every three months, for as long as you hold them.</p>${flip()}<p class="footnote">${S.reinvest ? 'On: it buys more of the same, for free.' : 'Off: it lands in your cash.'}</p>`, `<div class="btns">${btn('primary', 'Carry on', 'leaf')}</div>`);
  return messageHTML(key, m);
}
function yearHTML() {
  const R = (A.ev && A.ev.report) || yearNow();
  return sheet('year' + R.year, `Year ${R.year}`, `<div class="rows">${row(`${usd(R.worthFrom)} to ${usd(R.worth)}`, gain(R.worth - R.worthFrom))}</div><div class="duo"><div><span>You</span><b>${move(R.you)}</b></div><div><span>The fund</span><b>${move(R.fund)}</b></div></div><div class="rows twos">${row('Dividends', usd(R.dividends))}${row('Clients', usd(R.fees))}${row('Bills', usd(-R.bills))}${row('Tax', usd(-R.tax))}</div><div class="rows">${bestWorst(R)}</div>${R.why.map(s => `<p>${esc(s)}</p>`).join('')}`, `<div class="btns">${btn('primary', 'Carry on', 'leaf')}</div>`);
}
const buyList = () => { const c = S.cash; return [c * 0.25, c * 0.5, c, ...[50, 100, 250, 1000, 2500, 10000, 25000, 100000, 1e6, 5e6].filter(d => d < c * 0.95 && d !== Math.round(c / 4) && d !== Math.round(c / 2)).slice(-3)]; };
const two = (a, b) => `<b>${a}</b><span class="n">${b}</span>`;
function buyHTML() {
  const i = A.sel, c = S.cash, list = buyList(), f = i === BOND ? 'No fee.' : `Fee ${rate(tune.trade_fee)}.`, warn = c >= 1 && Sim.billsNow(S) > Sim.feeNow(S) ? '<p class="soft mid">Keep some cash back for the bills.</p>' : '';
  return sheet('buy' + i, `Buy ${short(S, i).replace('The ', 'the ')}`, `<div class="btns three">${['A quarter', 'Half', 'All'].map((l, k) => btn('buy' + k, two(l, usd(list[k])), 'leaf tall')).join('')}</div>${list.length > 3 ? `<div class="btns three">${list.slice(3).map((d, k) => btn('buy' + (3 + k), two(usd(d), part(Sim.quoteBuy(S, i, d).shares)), 'sand tall')).join('')}</div>` : ''}${warn}`, `<div class="btns">${btn('cancel', 'Cancel')}</div>`, { sub: `Cash ${usd(c)}. ${f} Price $${price(S.p[i])}.` });
}
function sellHTML() {
  const i = A.sel, v = Sim.view(S, i), a = Sim.quoteSell(S, i, 0.5), b = Sim.quoteSell(S, i, 1), up = b.gain > 0 && i !== BOND, note = [];
  if (!A.seen.tax && up) note.push(`You pay tax on a gain when you sell: ${Math.round(tune.tax_short * 100)}% if you held for less than a year, ${Math.round(tune.tax_long * 100)}% after that.`);
  if (b.gain < 0) note.push('Selling at a loss. It lowers tax on later gains.'); else if (up && b.tax < 0.5) note.push('No tax: old losses cover it.'); else if (up) note.push(`All: tax ${usd(b.tax)} now.${b.monthsToLow && b.taxLater < b.tax - 0.5 ? ` In ${months(b.monthsToLow)}: ${usd(b.taxLater)}, at this price.` : ''}`);
  return sheet('sell' + i, `Sell ${short(S, i).replace('The ', 'the ')}`, `${note.map(s => `<p>${s}</p>`).join('')}<div class="btns">${btn('sell0', two('Sell half', `You get ${usd(a.get)}`), 'sand tall')}${btn('sell1', two('Sell all', `You get ${usd(b.get)}`), 'brick tall')}</div>`, `<div class="btns">${btn('cancel', 'Cancel')}</div>`, { sub: `Worth ${usd(v.value)}, ${gain(v.gain)} so far.` });
}
const putList = () => { const max = Sim.maxVenture(S); return [0.25, 0.5, 1].map(q => Math.max(1, Math.floor(max * q))); };
function shotHTML() {
  const o = S.offers[A.k], d = putList(); if (!o) return '';
  return sheet('shot' + A.k, o.name, `<div class="with">${logo('SHOT', 44)}<p>${esc(o.text)}</p></div><p>You can put in up to ${usd(Sim.maxVenture(S))}. It is locked for a few years, and most of these sink.</p><div class="btns three">${['A little', 'Half', 'The most'].map((s, k) => btn('put' + k, two(s, usd(d[k])), 'leaf tall')).join('')}</div>`, `<div class="btns">${btn('cancel', 'Cancel')}</div>`);
}
function newsHTML() {
  return sheet('news', 'The news', S.news.length ? S.news.map(n => { const i = n.i, stock = i !== null && i !== undefined && i >= 0; return `<div class="with item">${stock ? logo(S.co[i].key, 36) : `<span class="ic">${sign('news', 24)}</span>`}<div><h3>${stock ? S.co[i].key : n.sector !== null && n.sector !== undefined ? Sim.INDUSTRIES[n.sector] : 'Everything'}, ${n.month === S.month ? 'this month' : n.month > 0 ? when(n.month) : 'before you came'}</h3><p>${esc(n.text)}</p></div></div>`; }).join('') : '<p>Nothing in the papers yet.</p>', `<div class="btns">${btn('primary', 'Done', 'leaf')}</div>`);
}
function earnedHTML() {
  const v = Sim.view(S, A.sel); return sheet('earned', 'Earned a share', `<p>What the firm earned for each share, year by year. The figures come half a year late, and some are put right a year later.</p><div class="rows">${v.bars.slice().reverse().map((b, k) => row((b.year > 0 ? `Year ${b.year}` : b.year === 0 ? 'The year before you' : `${1 - b.year} years before you`) + (b.corrected ? ', put right' : k ? '' : ', newest'), '$' + eps(b.eps))).join('')}</div>`, `<div class="btns">${btn('primary', 'Done', 'leaf')}</div>`);
}
/** Why client money comes or goes, from the same public numbers the clients see. */
function clientLine() {
  const n = Math.min(tune.client_look, S.month), room = Sim.clientRoom(S), full = S.clients > room * 0.98;
  if (S.month <= 12) return full ? 'You are full. A desk or Odette makes room.' : 'New clients are giving you a chance.';
  const d = yearly(S.youLog, n) - yearly(S.fundLog, n); if (d < -tune.client_near) return 'Some are leaving: the fund did better than you lately.';
  if (full) return 'You are full. A desk or Odette makes room.'; return d >= tune.client_near ? 'More are coming: you beat the fund lately.' : 'They trickle in: you kept pace with the fund.';
}
function growHTML() {
  const a = S.analyst, full = S.desks.length >= tune.desk_max, run = Sim.runway(S), hire = S.cash >= tune.hire_fee, buy = S.cash >= tune.desk_price;
  const who = a ? `<div class="mood"><span>Mood</span><i class="meter ${a.mood < 40 ? 'low' : a.mood < 65 ? 'mid' : ''}"><i style="width:${a.mood}%"></i></i><b class="n">${a.mood}</b></div>${Sim.comfort(S, Sim.analystDesk(S)).slice(0, 2).map(c => `<p class="${c.d > 0 ? 'up' : 'dn'}">${c.d > 0 ? '+' : '-'} ${esc(c.text)}</p>`).join('')}${btn('letgo', A.ask ? 'Sure? Tap again' : 'Let Odette go', A.ask ? 'brick' : 'sand')}`
    : `<p class="soft">${ANALYST.quirkText}</p><p class="up">Room for ${usd(tune.room_analyst)} of clients</p>${btn('hire', hire ? `Hire: ${usd(tune.hire_fee)}, then ${usd(S.wage)} a month` : `Needs ${usd(tune.hire_fee)} cash`, hire ? 'leaf' : 'off')}`;
  return sheet('grow', 'Grow the firm', `<div class="paper"><div class="with">${Icons.face(44)}<div><h3>${ANALYST.name}</h3><p class="soft">${a ? `Analyst, ${usd(S.wage)} a month` : 'Analyst'}</p></div></div>${who}</div>
  <div class="paper"><div class="with"><span class="ic">${sign('desk', 26)}</span><div><h3>${full ? 'Desks' : 'A new desk'}</h3><p class="soft">You have ${S.desks.length}. ${full ? 'This room is full of desks.' : `Room for ${usd(tune.room_desk)} more client money.`}</p></div></div>${full ? '' : btn('desk', buy ? `Buy for ${usd(tune.desk_price)}` : `Needs ${usd(tune.desk_price)} cash`, buy ? 'leaf' : 'off')}</div>
  <div class="paper">${row('Client money', `${usd(S.clients)} of ${usd(Sim.clientRoom(S))}`)}${row('They pay, in a month', `<span class="up">${usd(Sim.feeNow(S))}</span>`)}<p class="soft">${clientLine()}</p>${row('Your bills, in a month', `<span class="dn">${usd(-Sim.billsNow(S))}</span>`)}<p class="${run < 6 ? 'dn' : 'soft'}">${run === Infinity ? 'Clients cover the bills.' : `Your cash covers ${run > 600 ? 'many years' : run >= 24 ? Math.floor(run / 12) + ' years' : months(run)} of this.`}</p></div>`, `<div class="btns">${btn('primary', 'Done')}</div>`);
}
function endHTML() {
  const done = S.phase === 'done', n = S.month, ys = []; for (let m = 12; m <= n; m += 12) ys.push([m / 12, S.youLog[m] / S.youLog[m - 12] - 1]); ys.sort((a, b) => b[1] - a[1]);
  const y = yearly(S.youLog), f = yearly(S.fundLog), rows = [done ? ['You leave with', usd(Sim.worth(S))] : ['Time in business', n < 24 ? months(n) : `${Math.floor(n / 12)} years`], ['Best ever worth', usd(S.best)]];
  if (n >= 12) rows.push(['You, on average', move(y, ' a year')], ['The fund', move(f, ' a year')]); if (ys.length > 1) rows.push([`Best year: ${ys[0][0]}`, move(ys[0][1])], [`Worst year: ${ys[ys.length - 1][0]}`, move(ys[ys.length - 1][1])]); rows.push(['Goals reached', S.goals.filter(Boolean).length + ' of 4']);
  return messageHTML('end', { title: done ? 'Twenty years' : 'The end', dark: true, rows, body: done ? `You kept a small firm afloat for twenty years. ${y >= f ? 'You did better than the fund, which is rare.' : `The fund did ${f - y > 0.03 ? 'better' : 'a little better'}, as it often does.`}` : S.why === 'bills' ? 'The bills came in, the cash was gone and there was nothing left to sell. The landlord has the keys.' : `The firm was worth less than ${usd(tune.floor_worth)} for a whole year. The landlord has the keys.`, main: 'New firm', other: ['books', 'Look back'] });
}
const PAGES = { market: marketHTML, company: companyHTML, worth: worthHTML }, SHEETS = { stop: stopHTML, year: yearHTML, end: endHTML, buy: buyHTML, sell: sellHTML, shot: shotHTML, news: newsHTML, earned: earnedHTML, grow: growHTML };
