// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does running a professional firm that grows from a storefront into an institution make practicing more engaging?
// Date: 2026-12-29
// Everything written on the screen, as real HTML: words and numbers, charts, the signs in the office, the five panels and the pop-ups.
// It reads S (the firm) and A (what is on screen) from game.js, shows only what Sim's public functions say, and changes nothing.
// Stories are written by newsHTML and by nothing else, from the list game.js takes when the News desk opens.
'use strict';
const tune = new Proxy({}, { get: (_, k) => CONFIG[k].value }), look = new Proxy({}, { get: (_, k) => LOOK[k].value });
const { FUND, GOLD, BOND, ASSETS } = Sim, { logo, sign, face } = Icons;

// ---- Words and numbers
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const when = m => `${MON[m % 12]}, year ${Math.floor(m / 12) + 1}`;
const count = n => Math.floor(n).toLocaleString('en-US'), cut = (v, d) => (Math.floor(v * 10 ** d + 1e-6) / 10 ** d).toFixed(d);
/** $1,234 under 100k, then $123k, $1.23M. */
const usd = v => { const a = Math.abs(v), r = Math.round(a), s = r < 1e5 ? count(r) : a < 1e6 ? cut(a / 1e3, 0) + 'k' : a < 1e9 ? cut(a / 1e6, a < 1e7 ? 2 : a < 1e8 ? 1 : 0) + 'M' : cut(a / 1e9, a < 1e10 ? 2 : 0) + 'B'; return (v < 0 && r > 0 ? '-$' : '$') + s; };
/** Whole dollars for goals and rooms: $25,000, $150,000, $1M. */
const round$ = v => v < 1e6 ? '$' + count(Math.round(v)) : usd(v).replace(/\.0+(?=[MB])/, '');
const signed = v => (v < 0 && Math.round(v) ? '' : '+') + usd(v);
const price = p => p >= 1e5 ? usd(p).slice(1) : p >= 1000 ? count(Math.round(p)) : p.toFixed(p > 0 && p < 0.1 ? 3 : 2);
const size = v => { const a = Math.abs(v) * 100; return a >= 1e4 ? count(a / 1e3) + 'k%' : a >= 100 ? count(Math.round(a)) + '%' : a.toFixed(1) + '%'; };
const rate = v => String(+(v * 100).toFixed(1)) + '%';
const months = n => n + (n === 1 ? ' month' : ' months'), some = n => n < 24 ? months(n) : `${Math.floor(n / 12)} years`;
const short = i => i < FUND ? Sim.COMPANIES[S.co[i].key].short : Sim.info(S, i).name, shut = i => i < FUND && S.co[i].gone !== false;
const yearly = (log, n = log.length - 1) => n < 1 ? 0 : Math.pow(log[log.length - 1] / log[log.length - 1 - n], 12 / n) - 1;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
/** Up or down: an arrow, a sign and a color together. Nothing at all gets neither. */
const way = (v, text) => `<span class="n move ${v < 0 ? 'dn' : 'up'}">${sign(v < 0 ? 'down' : 'up', 9)}${text}</span>`;
const gain = v => Math.round(v) ? way(v, signed(v)) : '<span class="n move">$0</span>', move = v => Math.abs(v) >= 0.0005 ? way(v, (v < 0 ? '-' : '+') + size(v)) : '<span class="n move">0.0%</span>';

// ---- Putting it on the page: only what changed is touched, so a tap, the focus and the scrolling all survive
const UI = (() => {
  const $ = id => document.getElementById(id), seen = new WeakMap();
  function morph(a, b) {
    if (a.nodeType === 3) { if (a.data !== b.data) a.data = b.data; return; }
    for (const q of [...b.attributes]) if (a.getAttribute(q.name) !== q.value) a.setAttribute(q.name, q.value);
    for (const q of [...a.attributes]) if (!b.hasAttribute(q.name) && !(q.name === 'style' && a.hasAttribute('data-live'))) a.removeAttribute(q.name); // a sign keeps its place
    kids(a, b);
  }
  const same = (o, n) => o.nodeName === n.nodeName && (o.nodeType !== 1 || o.getAttribute('data-key') === n.getAttribute('data-key') && o.getAttribute('data-id') === n.getAttribute('data-id'));
  /** Nodes with the same data-key or data-id are kept, also when something new comes in above them, so focus and motion go on. */
  function kids(a, b) {
    let o = a.firstChild; for (const n of [...b.childNodes]) {
      if (o && !same(o, n) && n.nodeType === 1 && (n.dataset.key || n.dataset.id)) { let q = o.nextSibling; while (q && !same(q, n)) q = q.nextSibling; if (q) while (o !== q) { const x = o; o = o.nextSibling; x.remove(); } }
      if (o && same(o, n)) { if (!o.isEqualNode(n)) morph(o, n); o = o.nextSibling; } else a.insertBefore(n, o);
    }
    while (o) { const x = o; o = o.nextSibling; x.remove(); }
  }
  /** Shows html in el; returns true when something was different. */
  function put(el, html) { if (seen.get(el) === html) return false; seen.set(el, html); const t = document.createElement('template'); t.innerHTML = html; kids(el, t.content); return true; }
  return { $, put };
})();
const btn = (id, label, look = 'plain', more = '') => `<button type="button" class="btn ${look}" data-id="${id}"${look === 'off' ? ' aria-disabled="true"' : ''} ${more}>${label}</button>`;
const round = (id, icon, name) => `<button type="button" class="round" data-id="${id}" aria-label="${name}">${sign(icon)}</button>`;
const line = (a, b, cls = '') => `<div class="line ${cls}"><span>${a}</span><b class="n">${b}</b></div>`;
const vw = () => document.documentElement.clientWidth, vh = () => document.documentElement.clientHeight, big = () => document.documentElement.classList.contains('large');
/** Phone on its side, or a wide screen: the panel stands on the right. The same tests as in style.css. */
const flat = () => vh() <= 430 && vw() > vh(), wide = () => vw() >= look.wide_screen, panelW = () => wide() ? look.wide_panel : flat() ? look.side_panel : vw() < 360 || big() ? vw() : Math.min(vw() - 16, 560);
/** Inside width of a panel and of an open row, for the charts. */
const inW = () => panelW() - (vw() < 360 ? 24 : 32), sheetW = () => Math.min(vw() - 24, 440) - 40;

// ---- Charts: one thin line, always the same color, so none of them looks like good or bad news. Prices on the right, dates below, news ticks along the foot
const INKS = { ink: '#101C2C', soft: '#55637A', grid: '#E3E8EF', edge: '#B9C3D0', line: '#1B4A7D', tick: '#12355B', rumor: '#8FA0B5', cost: '#8A5A00' };
const T = (s, x, y, c = 'soft', at = 'start', w = 450) => `<text x="${(+x).toFixed(1)}" y="${(+y).toFixed(1)}" fill="${INKS[c]}" text-anchor="${at}" font-weight="${w}" stroke="#fff" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${s}</text>`;
const pathOf = (d, X, Y) => `M${d.map((p, k) => `${X(k).toFixed(1)} ${Y(p).toFixed(1)}`).join('L')}`, stroke = (d, X, Y, c = 'line', w = 1.75) => `<path d="${pathOf(d, X, Y)}" fill="none" stroke="${INKS[c]}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
const area = (d, X, Y, foot) => `<path d="${pathOf(d, X, Y)}L${X(d.length - 1).toFixed(1)} ${foot}L${X(0).toFixed(1)} ${foot}Z" fill="${INKS.line}" opacity=".07"/>`;
const svg = (w, h, inside, name, more = '') => `<svg class="chart" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(name)}" ${more}>${inside}</svg>`;
const RANGES = [['1 year', 12], ['5 years', 60], ['All', 1e4]];
/** Round steps for the price axis: three to five lines. */
const stepsFor = (lo, hi) => { const raw = (hi - lo) / 3.2 || 1, e = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map(q => q * e).find(q => q >= raw), out = []; for (let p = Math.ceil(lo / s) * s; p <= hi + 1e-9; p += s) out.push(p); return out; };
const dateOf = m => m >= 0 ? when(m) : m > -12 ? `${MON[(m % 12 + 12) % 12]}, before you opened` : `${MON[(m % 12 + 12) % 12]}, ${Math.ceil(-m / 12)} years before you opened`;
/** Where everything on a price chart sits. The drawing and the pointer both read it, so they always agree. */
function geometry(w, h, i, range) {
  const v = Sim.view(S, i), all = v.hist, end = shut(i) ? all.findIndex(p => !(p > 0)) : -1, full = end > 0 ? all.slice(0, end) : all, first = S.month - all.length + 1; let d = full.slice(-RANGES[range][1] - 1), from = first + full.length - d.length; if (d.length < 2) { d = [d[0] || 0, d[0] || 0]; from--; }
  let lo = Math.min(...d), hi = Math.max(...d); const low = lo, high = hi, paid = v.shares && i !== BOND ? v.put / v.shares : 0, near = paid && paid > lo * 0.8 && paid < hi * 1.2; if (near) { lo = Math.min(lo, paid); hi = Math.max(hi, paid); } const pad = Math.max((hi - lo) * 0.08, hi * 0.01, 1e-6); lo = Math.max(0, lo - pad); hi += pad;
  const right = w - 46, foot = h - 20, X = k => 2 + k / (d.length - 1) * (right - 8), Y = p => foot - 16 - (p - lo) / (hi - lo) * (foot - 26), groups = [];
  for (const e of Sim.timeline(S, i).events) { const k = e.month - from; if (k < 0 || k >= d.length) continue; const x = X(k), g = groups[groups.length - 1]; if (g && x - g.x < 3.5) { g.events.push(e); if (e.type !== 'news') g.sure = true; } else groups.push({ x, k, events: [e], sure: e.type !== 'news' }); }
  return { v, d, from, low, high, lo, hi, paid: near ? paid : 0, right, foot, X, Y, groups };
}
/** One price over time, with a small upright line for every month the papers wrote about it. */
function priceChart(w, h, i, range) {
  const g = geometry(w, h, i, range), { d, X, Y, right, foot, from } = g, n = d.length - 1; let s = stepsFor(g.lo, g.hi).filter(p => Y(p) > 8 && Y(p) < foot - 4).map(p => `<path d="M0 ${Y(p).toFixed(1)}H${right}" stroke="${INKS.grid}"/>` + T(price(p), w, Y(p) + 4, 'soft', 'end')).join('') + `<path d="M0 ${foot}H${right}" stroke="${INKS.edge}"/>`;
  const every = n <= 13 ? 3 : n <= 61 ? 12 : n <= 130 ? 24 : 60; let last = -99; for (let k = 0; k <= n; k++) { const m = from + k; if (m % every || X(k) < 14 || X(k) > right - 14 || X(k) - last < 58) continue; last = X(k); s += T(every === 3 ? MON[(m % 12 + 12) % 12] : m === 0 ? 'Opened' : m > 0 ? 'Year ' + (m / 12 + 1) : `${m / 12} yr`, X(k), h - 4, 'soft', 'middle'); }
  if (from < 0 && from + n > 0) { const x = X(-from).toFixed(1); s += `<path d="M${x} 4V${foot}" stroke="${INKS.edge}" stroke-dasharray="2 3"/>`; }
  s += area(d, X, Y, foot) + stroke(d, X, Y); if (g.paid) { const y = Y(g.paid); s += `<path d="M0 ${y.toFixed(1)}H${right}" stroke="${INKS.cost}" stroke-dasharray="4 3"/>` + T('You paid ' + price(g.paid), 4, y > 24 ? y - 5 : y + 15, 'cost'); }
  s += g.groups.map(q => `<path class="ev" d="M${q.x.toFixed(1)} ${foot}v${q.sure ? -13 : -8}" stroke="${INKS[q.sure ? 'tick' : 'rumor']}" stroke-width="${q.sure ? 2 : 1.5}"/>`).join('') + `<circle cx="${X(n).toFixed(1)}" cy="${Y(d[n]).toFixed(1)}" r="3" fill="${INKS.line}"/>`;
  return svg(w, h, s, `Price of ${g.v.name}, ${RANGES[range][0].toLowerCase()}. High $${price(g.high)}, low $${price(g.low)}. ${g.groups.length} news marks.`, `data-chart="${i}" data-range="${range}"`).replace('class="chart"', 'class="chart live"');
}
/** What the pointer is over on a price chart, in the chart's own points: the month, and any news within reach. */
function readChart(el, px) {
  const i = Number(el.dataset.chart), w = Number(el.getAttribute('width')), h = Number(el.getAttribute('height')), g = geometry(w, h, i, Number(el.dataset.range)), n = g.d.length - 1; let near = null; for (const q of g.groups) if (Math.abs(q.x - px) <= 5 && (!near || Math.abs(q.x - px) < Math.abs(near.x - px))) near = q;
  const k = near ? near.k : Math.max(0, Math.min(n, Math.round((px - 2) / (g.right - 8) * n))), p = g.d[k], was = k ? g.d[k - 1] : 0;
  const one = e => { const m = e.month - g.from, a = g.d[m], b = g.d[m - 1]; return `<p>${near.events.length > 1 && e.month !== near.events[0].month ? `<span class="meta">${dateOf(e.month)}</span>` : ''}<b>${esc(e.text)}</b><span class="meta">${e.kind}. ${e.by.length > 2 ? 'All three outlets' : esc(e.by.join(', '))}.${e.checked === null ? '' : e.checked ? ' It was true.' : ' It was not true.'}</span>${a && b ? `<span>Price that month: ${move(a / b - 1)}</span>` : ''}</p>`; };
  const html = near ? `<span class="meta">${dateOf(near.events[0].month)}, $${price(g.d[near.k])}</span>${near.events.slice(-3).map(one).join('')}${near.events.length > 3 ? `<p>${near.events.length - 3} more close by. Pick a shorter range to split them.</p>` : ''}` : `<span class="meta">${dateOf(g.from + k)}</span><b class="n">$${price(p)}</b>${was > 0 ? `<span>${move(p / was - 1)} that month</span>` : ''}`;
  return { x: g.X(k), foot: g.foot, html, news: !!near };
}
const spark = i => { const d = Sim.view(S, i).hist.slice(-13), lo = Math.min(...d), hi = Math.max(...d), X = k => 1 + k / Math.max(1, d.length - 1) * 60, Y = p => 22 - (p - lo) / (hi - lo || 1) * 18; return d.length < 2 ? '' : `<svg class="spark" width="62" height="24" viewBox="0 0 62 24" aria-hidden="true">${stroke(d, X, Y, 'soft', 1.25)}</svg>`; };
function worthChart(w, h) {
  const d = S.worthLog.length > 1 ? S.worthLog : [S.worthLog[0], S.worthLog[0]]; let lo = Math.min(...d), hi = Math.max(...d); const a = lo, b = hi, pad = Math.max((hi - lo) * 0.08, hi * 0.02); lo -= pad; hi += pad; const right = w - 52, foot = h - 4;
  const X = n => 2 + n / (d.length - 1) * (right - 8), Y = p => foot - 4 - (p - lo) / (hi - lo) * (foot - 14); return svg(w, h, stepsFor(lo, hi).filter(p => Y(p) > 8).map(p => `<path d="M0 ${Y(p).toFixed(1)}H${right}" stroke="${INKS.grid}"/>` + T(usd(p), w, Y(p) + 4, 'soft', 'end')).join('') + area(d, X, Y, foot) + stroke(d, X, Y), `What the firm was worth. High ${usd(b)}, low ${usd(a)}.`);
}
function barChart(w, h, v) {
  const b = v.bars; if (!b.length) return `<p class="none">No reports yet.</p>`; const hi = Math.max(...b.map(q => q.eps), 1e-9), bw = Math.min(28, (w - 20) / b.length - 8), step = Math.min(64, w / b.length);
  return svg(w, h, `<path d="M0 ${h - 22}H${w}" stroke="${INKS.edge}"/>` + b.map((q, k) => { const x = k * step + step / 2, t = Math.max(1, q.eps / hi * (h - 44)); return `<rect x="${(x - bw / 2).toFixed(1)}" y="${(h - 22 - t).toFixed(1)}" width="${bw.toFixed(1)}" height="${t.toFixed(1)}" fill="${INKS.line}" opacity="${k === b.length - 1 ? 1 : 0.45}"/>` + (step >= 38 ? T(price(q.eps), x, h - 27 - t, 'soft', 'middle') : '') + T(q.year > 0 ? q.year : '*', x, h - 6, 'soft', 'middle'); }).join(''), 'Profit a share, by year');
}

// ---- The office: two pills, five signs, the round buttons and Next month. Each floats by itself
const AREA = { trading: ['Trading', 'Buy and sell here. Prices change once a month.'], news: ['News', 'Read here why prices moved. Nobody will call you.'], clients: ['Clients', 'Advise people, look after their money, share in their profit.'], hr: ['HR', 'More people, room for more client money.'], accounts: ['Accounts', 'What the firm earned, owes and can build.'] };
const AREAS = Object.keys(AREA), badge = n => n > look.badge_most ? look.badge_most + '+' : String(n);
const goalPart = () => { const w = Sim.worth(S), g = Sim.goalNext(S); return g ? { f: Math.max(0, Math.min(1, (w - g.from) / (g.target - g.from))), t: round$(g.target) } : null; };
const madeText = v => `${Math.round(v) ? sign(v < 0 ? 'down' : 'up', 9) : ''}${signed(v)}`;
function pillsHTML() {
  const w = Sim.worth(S), g = goalPart(), m = S.made, warn = w < tune.warn_worth, year = S.phase === 'done' ? 'Year 20, done' : when(S.month), live = S.phase === 'month';
  return `<button type="button" class="pill worth ${warn ? 'warn' : ''}" data-id="worth" aria-label="The firm is worth ${usd(w)}. ${m ? `This month ${signed(m.total)}.` : 'Opening day.'} Open the accounts."><b class="n">${usd(w)}</b><span>${m ? `<i id="made" class="n move ${Math.round(m.total) ? m.total < 0 ? 'dn' : 'up' : ''}">${madeText(m.total)}</i> this month` : 'Opening day'}</span></button>
  <button type="button" class="pill date" data-id="pause" ${live ? '' : 'aria-disabled="true"'} aria-label="${year}. ${g ? `Goal ${g.t}` : 'All goals met'}. ${live ? A.paused ? 'Paused. Tap to go on.' : 'Tap to pause.' : ''}"><b>${year}${live ? sign(A.paused ? 'play' : 'pause', 16) : ''}</b><span class="n">${g ? `Goal ${g.t}` : 'All goals met'}</span>${live ? `<i class="mline"><i id="mline" data-live="1" style="transform:scaleX(${A.acc.toFixed(3)})"></i></i>` : ''}</button>`;
}
const signsHTML = () => { const count = { news: Sim.unread(S), clients: S.phase === 'month' ? S.visits.length : 0 }; return AREAS.map(k => { const n = count[k] || 0, say = k === 'news' ? n ? `, ${n} unread` : ', all read' : n ? `, ${n} waiting for advice` : ''; return `<button type="button" class="post" data-live="1" data-id="sign-${k}" aria-label="${AREA[k][0]}${say}">${sign(k, 20)}<b>${AREA[k][0]}</b>${n ? `<i class="badge n">${badge(n)}</i>` : ''}</button>`; }).join(''); };
/** One line above Next month: what you just did, who has just arrived, or that time stands still. */
function noteHTML() {
  if (A.skip) return '<div class="tag">Skipping ahead. Let go to stop.</div>'; if (A.undo || A.note) return noticeHTML(); if (A.arrive) return `<button type="button" class="notice tell" data-id="arrive">${esc(A.arrive.text)}</button>`;
  if (A.card || Cam.auto || S.phase !== 'month') return ''; if (!A.seen.sign) return '<div class="tag">Tap a sign to go there.</div>'; return A.paused ? '<div class="tag">Paused</div>' : '';
}
const noticeHTML = () => A.undo ? `<div class="notice" data-key="undo"><p role="status">${esc(A.undo.text)}</p>${btn('undo', 'Undo', 'plain small')}</div>` : A.note ? `<div class="notice" data-key="note"><p role="status">${esc(A.note.text)}</p></div>` : '';
function cardHTML() {
  const t = A.card && target(A.card); if (!t) return '';
  return `<section class="card" data-key="card" aria-label="${esc(t.name)}">${t.kind === 'pet' || t.kind === 'me' || !Sim.PEOPLE.some(p => p.id === t.id) ? '' : face(t.id, 44)}<div><h2>${esc(t.kind === 'me' ? 'You' : t.name)}</h2>${t.kind === 'me' ? '' : `<p class="soft">${esc(t.job)}</p>`}<p>${esc(t.doing || '')}</p></div>${round('close', 'close', 'Close')}</section>`;
}
const lowHTML = () => `<div id="hint">${noteHTML()}</div>${cardHTML()}${S.phase === 'month' ? btn('next', 'Next month', 'gold big', 'data-hold="skip"') : btn('result', 'See the result', 'gold big')}`;
const SOUND = { on: ['sound', 'Sound is on'], quiet: ['soft', 'Sound is quiet'], off: ['mute', 'Sound is off'] };
const sideHTML = () => round('sound', ...SOUND[Sound.mode]) + round('zoomin', 'plus', 'Zoom in') + round('zoomout', 'minus', 'Zoom out') + round('turn', 'turnr', 'Turn') + (A.card || Cam.auto || A.home ? '' : round('home', 'home', 'Start view'));
function titleHTML() {
  const on = saved && saved.S.phase === 'month';
  return `<div class="plate"><h1>Small Cap</h1><p>Build an investment firm over twenty years.</p></div><div class="tkeys">${on ? btn('primary', `Continue: ${when(saved.S.month)}`, 'gold big') + btn('fresh', A.erase ? 'Erase this run? Tap again' : 'New firm', A.erase ? 'orange' : 'plain') : btn('primary', 'Open your firm', 'gold big')}</div>`;
}
/** For a screen reader and the Tab key: everyone in the office. */
const listHTML = () => `<h2>In the office</h2>${World.targets().filter(t => t.kind === 'person' || t.kind === 'pet').map(t => `<button type="button" class="tabto" data-id="see-${t.id}">${esc(t.name)}${t.job ? ', ' + esc(t.job.toLowerCase()) : ''}</button>`).join('')}`;

// ---- Panels. Icon, title, one job, Back
const opens = key => A.open === String(key), tap = (key, inside, more = '') => `<button type="button" class="who" data-id="open-${key}" aria-expanded="${opens(key)}" ${more}>${inside}<i class="turn">${sign('right', 16)}</i></button>`;
const panel = (key, title, body, { side = '', pic = sign(key, 22), foot = '' } = {}) => `<section class="panel ${key}" data-key="${A.more === null ? key : 'more'}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header>${pic}<h2 tabindex="-1">${esc(title)}</h2>${side}</header><div class="scroll" data-scroll="1"><div class="in">${A.tip && A.more === null ? `<p class="tip" data-key="tip">${AREA[key][1]}</p>` : ''}${body}</div></div><footer>${noticeHTML()}${foot}${btn('back', `${sign('left', 18)}Back`)}</footer></section>`;
const sect = (t, side = '') => `<div class="sect" data-key="h-${t}"><h3>${t}</h3>${side ? `<span>${side}</span>` : ''}</div>`;

// Trading. Rows 0 to 14 are the things with a price, then the two startups raising money, and 100 and up the startups you are in
const LOCKED = 100;
function listOrder() { const l = Sim.rows(S, A.yours); return A.yours ? [...l, ...S.ventures.map((q, k) => ({ i: LOCKED + k, name: q.name, startup: true })).sort((a, b) => a.name < b.name ? -1 : 1)] : l; }
const kindOf = i => i >= LOCKED ? 'locked' : i >= ASSETS ? 'shot' : shut(i) ? 'closed' : 'open', nameOf = i => { const q = A.order.find(r => r.i === i); return q ? q.name : Sim.info(S, i).name; };
/** Which row just traded: a class that changes with every trade, so its answer plays again. */
const hit = i => A.hit && A.hit.i === i ? 'hit' + A.hit.k % 2 : '';
const sizesHTML = () => `<div class="sizes" role="group" aria-label="How much each tap trades">${Sim.SIZES.map(([s], k) => `<button type="button" class="tab ${A.size === k ? 'on' : ''}" aria-pressed="${A.size === k}" data-id="size${k}"><b>${s}</b>${k < 3 ? `<span class="n">${usd(Sim.slice(S, k))}</span>` : ''}</button>`).join('')}</div>`;
/** Buy and Sell, the same size and with the exact dollars on them. */
function orderKeys(i) {
  const shot = i >= ASSETS, d = Sim.buyAmount(S, i, A.size), q = shot ? 0 : Sim.sellPart(S, i, A.size), get = q ? Sim.quoteSell(S, i, q).get : 0, no = shot && !S.offers[i - ASSETS] ? 'You are in' : S.cash < 1 ? 'No cash' : 'No more room';
  return `<div class="btns">${btn('buy' + i, d >= 1 ? `Buy <span class="n">${usd(d)}</span>` : no, d >= 1 ? 'blue' : 'off', d >= 1 ? `aria-label="Buy ${usd(d)} of ${esc(nameOf(i))}"` : '')}${shot ? '' : btn('sell' + i, q ? `Sell <span class="n">${usd(get)}</span>` : 'None to sell', q ? 'orange' : 'off', q ? `aria-label="Sell ${esc(nameOf(i))}, you get ${usd(get)}"` : '')}</div>`;
}
function foldHTML(i) {
  if (i >= ASSETS) { const o = S.offers[i - ASSETS]; return `<div class="fold" data-key="f${i}"><p>${o ? esc(o.text) + ' ' : ''}Your money is locked for 3 to 7 years. Most startups fail.</p>${sizesHTML()}${orderKeys(i)}</div>`; }
  const v = Sim.view(S, i); return `<div class="fold" data-key="f${i}">${v.shares ? `<p>You own <b class="n">${usd(v.value)}</b> ${gain(v.made)}</p>` : ''}${priceChart(inW(), 132, i, A.range)}<p class="cap">${RANGES[A.range][0] === 'All' ? 'Its whole price history' : `The last ${RANGES[A.range][0].replace(/^1 /, '')}`}. The small lines are news.</p>${sizesHTML()}${orderKeys(i)}<button type="button" class="link" data-id="more${i}">Full record of ${esc(short(i))}${sign('right', 16)}</button></div>`;
}
function rowHTML(r, k) {
  const i = r.i, kind = kindOf(i), v = i < ASSETS ? Sim.view(S, i) : null, open = opens(i) && (kind === 'open' || kind === 'shot'), at = `data-key="r${i}" style="--k:${Math.min(k, look.row_most)}"`;
  const inside = (key, sub, end) => `${logo(key, 38)}<span class="txt"><b>${esc(r.name)}</b>${sub ? `<i>${sub}</i>` : ''}</span>${wide() && kind === 'open' && i !== BOND ? spark(i) : ''}${end ? `<span class="end">${end}</span>` : ''}`;
  if (kind === 'closed') return `<div class="row gone" ${at}><div class="who">${inside(v.key, 'Closed')}</div></div>`;
  if (kind === 'locked') { const q = S.ventures[i - LOCKED]; return q ? `<div class="row" ${at}><div class="who">${inside('SHOT', `Locked since ${when(q.month)}`, `<b class="n">${usd(q.put)}</b>`)}</div></div>` : ''; }
  return `<div class="row ${open ? 'open' : ''} ${hit(i)}" ${at}>${tap(i, kind === 'shot' ? inside('SHOT', 'Locked 3 to 7 years') : inside(v.key, v.shares ? `You own <span class="n">${usd(v.value)}</span>` : i < FUND ? v.industry : '', `<b class="n">$${price(v.p)}</b><i>${i === BOND ? `Pays ${rate(tune.bond_rate)}` : move(v.month)}</i>`))}${open ? foldHTML(i) : ''}</div>`;
}
function tradingHTML() {
  if (A.more !== null) return moreHTML(); let last = '';
  const rows = A.order.map((r, k) => { const t = kindOf(r.i) === 'closed' ? 'Closed' : r.startup ? 'Startups' : '', h = t && t !== last ? sect(t) : ''; last = t || last; return h + rowHTML(r, k); }).join('');
  return panel('trading', 'Trading', `<div class="tabs" role="group" aria-label="What to list">${[['all', 'All', !A.yours], ['yours', 'Yours', A.yours]].map(([id, t, on]) => `<button type="button" class="tab ${on ? 'on' : ''}" aria-pressed="${on}" data-id="${id}">${t}</button>`).join('')}</div>${rows || '<p class="none">You own nothing yet.</p>'}`, { side: `<span class="side">Cash <b class="n">${usd(S.cash)}</b></span>` });
}

// More about one thing: what is and what was, never what comes
const owedText = m => m < 1 ? 'Almost nothing' : m < 18 ? `${months(m)} of profit` : `${m / 12} ${m === 12 ? 'year' : 'years'} of profit`, yearsText = y => y > 1000 ? 'Over 1,000 years' : y < 1.5 ? 'About 1 year' : `About ${Math.round(y)} years`;
const TERMS = {
  range: 'The highest and lowest price of the last twelve months.', pe: 'How many years of its last yearly profit one share costs. Investors call this P/E.', profit: () => `Its last yearly profit against the year before. Reports come out ${months(tune.report_late)} late, and some are corrected later.`,
  dividend: () => `Cash paid to the owners every three months. After ${rate(tune.tax_dividend)} tax, yours buys more of the same.`, interest: () => `What the city pays you for lending it money. After ${rate(tune.tax_dividend)} tax, yours buys more bonds.`, debt: 'What the company has borrowed, counted in its own profit. This figure is half a year old.',
  avg: 'Your own money in it, with fees, divided by how many you hold.', gain: 'What it is worth now, less your own money in it.', fee: 'What each order costs you. It is already in the numbers on the buttons.',
};
function figures(i, v) {
  const f = Sim.facts(S, i), firm = i < FUND, L = []; if (i !== BOND) L.push(['range', 'Low and high, one year', `$${price(f.low)} to $${price(f.high)}`]);
  if (firm) L.push(['pe', 'Price against profit', f.years === null ? 'No report yet' : yearsText(f.years)], ['profit', 'Yearly profit', v.profit === null ? 'Too new to compare' : move(v.profit)]);
  L.push(i === BOND ? ['interest', 'Interest', `${rate(v.pays)} a year`] : ['dividend', 'Dividend', v.pays >= 0.005 ? `${rate(v.pays)} a year` : v.lastPaid > 0 ? 'Very little' : 'Pays nothing']); if (firm) L.push(['debt', 'Debt', f.owedMonths === null ? 'Not reported yet' : owedText(f.owedMonths)]);
  if (v.shares) L.push(['avg', 'You paid, on average', `$${price(f.paid)}`], ['gain', 'Your profit or loss', gain(v.made)]); const r = i === BOND ? 0 : S.staff.idris ? tune.idris_fee : tune.trade_fee; L.push(['fee', 'Trading fee', r ? `${rate(r)} of each order` : 'None']); return L;
}
function moreHTML() {
  const i = A.more, v = Sim.view(S, i), firm = i < FUND, w = inW();
  return panel('trading', v.name, `<p>${esc(v.about)}</p><p class="now"><b class="n">$${price(v.p)}</b>${i === BOND ? '' : ` ${move(v.month)} this month`}</p><div data-key="chart">${priceChart(w, 210, i, A.range)}<div class="tabs three" role="group" aria-label="How far back">${RANGES.map((r, k) => `<button type="button" class="tab ${A.range === k ? 'on' : ''}" aria-pressed="${A.range === k}" data-id="range${k}">${r[0]}</button>`).join('')}</div><p class="cap">Move along the chart to read a price or a story.</p></div>
  <div class="facts"><p class="cap">Tap a line to see what it means.</p>${figures(i, v).map(([k, name, value]) => `<div class="fact ${A.term === k ? 'on' : ''}" data-key="t-${k}"><button type="button" data-id="term-${k}" aria-expanded="${A.term === k}"><span>${name}</span><b class="n">${value}</b></button>${A.term === k ? `<p class="explain" role="status">${typeof TERMS[k] === 'function' ? TERMS[k]() : TERMS[k]}</p>` : ''}</div>`).join('')}</div>${firm ? `<div data-key="bars">${sect('Profit a share, by year')}${barChart(w, 132, v)}</div>` : ''}${i === BOND ? '' : aboutHTML(i, v)}`, { pic: logo(v.key, 38) });
}

/** Every story behind the ticks of a chart, newest first, for a finger, a keyboard or a screen reader. */
function aboutHTML(i, v) { const L = Sim.timeline(S, i).events.slice().reverse(); return `<div data-key="about">${sect('In the news')}${L.slice(0, 40).map(e => `<div class="line"><span>${dateOf(e.month)}</span></div><p>${esc(e.text)}. <span class="soft">${e.kind}, ${e.by.length > 2 ? 'all three outlets' : esc(e.by.join(', '))}</span></p>`).join('') || '<p class="none">No story yet.</p>'}</div>`; }
/** The quote card: opens beside the list while the mouse or the focus is on a row. It only shows what More shows. */
const peekSize = () => { const w = Math.min(640, vw() - panelW() - 16 - 12 - 16); return { w, h: vh() < 640 ? 190 : 260, left: Math.max(16, vw() - panelW() - 16 - 12 - w) }; };
function peekHTML() {
  const i = A.peek; if (i === null || A.panel !== 'trading' || A.more !== null || !wide() || big() || kindOf(i) !== 'open') return ''; const v = Sim.view(S, i), q = peekSize(), firm = i < FUND, keep = new Set(firm ? ['range', 'pe', 'profit', 'dividend', 'debt'] : ['range', 'dividend', 'interest', 'fee']), all = v.hist.filter(p => p > 0);
  const cells = figures(i, v).filter(f => keep.has(f[0])).map(f => [f[1], f[2]]); if (i !== BOND) cells.push(['Highest and lowest ever', `$${price(Math.max(...all))}, $${price(Math.min(...all))}`]); if (v.shares) cells.push(['You own', usd(v.value)], ['Your profit or loss', gain(v.made)]);
  return `<section class="peek" data-key="peek${i}" style="left:${q.left}px;width:${q.w}px" aria-label="${esc(v.name)}, quote"><div class="top">${logo(v.key, 40)}<div><h3>${esc(v.name)}</h3><p>${v.key}${firm ? ', ' + v.industry : ''}. ${esc(v.about)}</p></div><div class="now"><b class="n">$${price(v.p)}</b>${i === BOND ? '' : `<span>${move(v.month)} this month</span>`}</div></div>
  <div class="ranges"><span>${v.year === null || i === BOND ? '' : `${move(v.year)} over twelve months`}</span><div class="tabs three" style="margin:0" role="group" aria-label="How far back">${RANGES.map((r, k) => `<button type="button" class="tab ${A.peekRange === k ? 'on' : ''}" aria-pressed="${A.peekRange === k}" data-id="span${k}">${r[0]}</button>`).join('')}</div></div>
  ${priceChart(q.w - 36, q.h, i, A.peekRange)}${i === BOND ? '' : '<p class="cap">Each small line marks news. Dark lines are confirmed events, pale ones are rumors. Point at one to read it.</p>'}<div class="grid">${cells.map(c => `<div><span>${c[0]}</span><b class="n">${c[1]}</b></div>`).join('')}</div></section>`;
}

/** News. The one place where stories are told. A.stories was taken when the desk was opened, so the dots stay until it is left. */
const OUTLET = { whisper: 'Whisper', courier: 'Courier', review: 'Review' };
function newsHTML() {
  let last = ''; const one = e => { const open = opens('s' + e.n); return `<div class="row news ${open ? 'open' : ''}" data-key="s${e.n}">${tap('s' + e.n, `<i class="dot ${e.unread ? 'on' : ''}">${e.unread ? '<em>Unread. </em>' : ''}</i><span class="txt"><i class="kind">${e.kind}</i><b>${esc(e.text)}</b></span>`)}${open ? `<div class="fold" data-key="f${e.n}">${e.moves.map(m => `<p class="mv"><b>${esc(m.name)}</b> <span>${move(m.move)} that month</span></p>`).join('')}${e.detail.map(t => `<p>${esc(t)}</p>`).join('')}<p>${esc(e.note)}</p></div>` : ''}</div>`; };
  const O = Sim.outlets(S), o = O.find(q => q.id === A.outlet) || O[0], who = o.who && Sim.people(S).find(p => p.id === o.who), r = o.record, tabs = `<div class="tabs" role="group" aria-label="Outlet">${O.map(q => `<button type="button" class="tab ${q === o ? 'on' : ''}" aria-pressed="${q === o}" data-id="outlet-${q.id}">${q.open ? '' : `<span class="soft" aria-hidden="true" style="display:inline-block;vertical-align:-3px">${sign('lock', 15)}</span> `}${OUTLET[q.id]}</button>`).join('')}</div>`;
  const mast = `<div class="mast" data-key="mast-${o.id}"><h3>${esc(o.name)}</h3><p>${esc(o.about)}</p><p class="n">${r.all ? `Record: ${r.right} of its ${r.all} rumors were true, ${Math.round(r.right / r.all * 100)}%.` : 'No record yet.'}</p></div>`;
  if (!o.open) return panel('news', 'News', `${tabs}${mast}<p>${esc(who.name)} can get you this outlet, for ${usd(who.pay)} a month.${who.open ? '' : who.shut ? ` ${esc(who.shut)}.` : ` Opens when the firm is worth ${round$(who.opensAt)}.`}</p>${btn('toHR', 'Go to HR')}`);
  return panel('news', 'News', tabs + mast + (A.stories[o.id] || []).map(e => { const h = e.when !== last ? sect(e.when) : ''; last = e.when; return h + one(e); }).join('') || '<p class="none">Nothing in the last two years.</p>');
}

const person = (key, pic, name, sub, keys, more, cls = '') => `<div class="row person ${opens(key) ? 'open' : ''} ${cls}" data-key="${key}"><div class="pline">${tap(key, `${pic}<span class="txt"><b>${esc(name)}</b><i>${sub}</i></span>`)}${keys}</div>${opens(key) ? `<div class="fold" data-key="f-${key}">${more}</div>` : ''}</div>`;
/** A plan as a bar: stocks dark, bonds pale. */
const mixBar = q => `<svg width="72" height="8" viewBox="0 0 72 8" aria-hidden="true"><rect width="72" height="8" fill="#CBD3DD"/><rect width="${72 * q.stocks}" height="8" fill="#1B4A7D"/></svg>`;
/** People who came in for advice: what they say about themselves, and the five plans. Which one fits is for you to work out. */
function adviceHTML() {
  const V = Sim.visits(S), one = c => person('v' + c.id, face(c.name), `${c.name}, ${c.trade}`, `${c.goal}. <span class="n">${round$(c.money)}</span>`, '', `<p class="quote">${esc(c.says)}</p><div class="lines">${line('To invest', usd(c.money))}${line('Needs it back in', c.years === 1 ? '1 year' : c.years + ' years')}${line('Can take a fall', esc(c.risk.split('. ')[0]))}${line('Your fee for the talk', usd(c.fee))}</div><p>${esc(c.risk.split('. ')[1])}</p><p class="cap">Suggest a plan. The money joins your firm if it suits them.</p><div class="plans">${Sim.plans().map((q, n) => `<button type="button" data-id="advise-${c.id}-${n}"><b>${q.name}</b><i>${q.mix}</i>${mixBar(q)}</button>`).join('')}</div>`);
  const toggle = V.advisers ? `<button type="button" class="switch" role="switch" aria-checked="${V.auto}" data-id="auto"><span>Advisers see clients<i>${V.auto ? `They take up to ${V.handled} a month, after each month ends.` : 'Off. Everyone waits for you.'}</i></span><i></i></button>` : '';
  const said = V.results.map(q => `<div class="row" data-key="res-${q.name}${q.month}"><div class="who"><span class="txt"><b>${esc(q.name)}: ${q.plan}</b><i>${q.who ? 'Advised by ' + esc(q.who) : 'Advised by you'}. ${esc(q.text)}</i></span><span class="end"><b class="n">+${usd(q.fee)}</b><i>fee</i></span></div></div>`).join('');
  return `${A.said ? `<p class="${A.said.fit ? 'flag' : 'good'}" role="status" data-key="said">${esc(A.said.name)}: ${esc(A.said.text)}</p>` : ''}${toggle}${sect('Waiting to see you', V.list.length ? `${V.list.length} waiting` : '')}${V.list.map(one).join('') || `<p class="none">Nobody is waiting. ${V.advisers ? 'Your advisers take most people now.' : 'People walk in every month or two.'}</p>`}${V.accounts ? sect('Advised accounts') + `<div class="lines">${line('Accounts', V.accounts)}${line('Money in plans', usd(V.money))}</div>` : ''}${said ? sect('Last three months') + said : ''}`;
}
/** The deal: a yearly fee and a share of new profit, which grows with your record. */
function dealHTML() {
  const d = Sim.feeDeal(S), pc = v => rate(v), ask = t => t.back < 0 ? 'Any' : pc(t.back), over = t => t.ahead < 0 ? 'Any' : `+${pc(t.ahead)}`, x = d.next;
  return `<div class="plate2" data-key="deal"><p class="lead">Clients give you <b class="n">${pc(d.rate)} of their profit</b></p><p>${d.name}, plus ${pc(d.base)} a year of the money you manage.</p></div>
  <div class="lines">${line('Your return a year', d.months ? move(d.back) : 'No record yet')}${line('Ahead of the market', d.months ? move(d.ahead) : 'No record yet')}${line('Building up this quarter', usd(d.due))}</div>${d.below > 0.0005 ? `<p class="flag">Clients are ${pc(d.below)} below their best level. You earn a share again once they are back above it.</p>` : ''}
  ${x ? `<p data-key="nextdeal">Next: ${pc(x.rate)} takes ${some(x.months)} in business${x.back < 0 ? '' : `, ${pc(x.back)} a year`}${x.ahead < 0 ? '' : x.ahead ? `, and ${pc(x.ahead)} a year ahead of the market` : ', and keeping up with the market'}.</p>` : '<p>These are the best terms there are.</p>'}
  ${sect('Terms')}<table class="terms"><thead><tr><th>Terms</th><th>Share</th><th>Time</th><th>A year</th><th>Ahead</th></tr></thead><tbody>${d.tiers.map(t => `<tr class="${t.n === d.tier ? 'on' : ''}"><td>${t.name}</td><td class="n">${pc(t.rate)}</td><td class="n">${t.months ? some(t.months).replace('months', 'mo') : 'None'}</td><td class="n">${ask(t)}</td><td class="n">${over(t)}</td></tr>`).join('')}</tbody></table>
  <p class="cap">Reviewed every quarter on your last ${tune.client_look} months. You move up one step at a time, and down at most once a year. The share is paid each quarter, only on profit above the clients' best level so far.</p>`;
}
/** Clients: what they pay, why they come or go, and, when there is somebody and room for them, whom to invite. */
function clientsHTML() {
  const c = Sim.clientBook(S), P = Sim.prospects(S), n = Math.min(tune.client_look, S.month), behind = S.month > 12 && yearly(S.youLog, n) - yearly(S.fundLog, n) < -tune.client_near, full = c.free < c.room * 0.02, asks = P.list.filter(q => q.can || !q.invited && /^Needs \$[\d,]+$/.test(q.why)), book = c.list.length >= tune.reach_most;
  const why = behind ? 'You are behind the market, so some clients are leaving.' : full ? 'You have no room for more client money. New people and new rooms make some.' : S.month <= 12 ? 'New firms get noticed, so small clients are coming.' : 'You keep up with the market, so small clients keep coming.';
  const none = book ? 'Your client list is full.' : P.list.some(q => q.invited) && P.left < P.most ? `More people in ${P.next}.` : full || P.list.some(q => /room$/.test(q.why)) ? `Two people asked, but their money needs more room than you have.` : `New people in ${P.next}.`;
  const tabs = `<div class="tabs" role="group" aria-label="What to show">${[['advice', 'Advice'], ['book', 'Accounts'], ['deal', 'Your share']].map(([id, t]) => `<button type="button" class="tab ${A.ctab === id ? 'on' : ''}" aria-pressed="${A.ctab === id}" data-id="ctab-${id}">${t}${id === 'advice' && S.visits.length ? `<i class="badge n">${S.visits.length}</i>` : ''}</button>`).join('')}</div>`;
  if (A.ctab !== 'book') return panel('clients', 'Clients', tabs + (A.ctab === 'deal' ? dealHTML() : adviceHTML()));
  return panel('clients', 'Clients', `${tabs}<div class="plate2" data-key="sum"><p class="lead">Yearly fee, each month <b class="n">${usd(c.pays)}</b></p><i class="bar"><i style="width:${Math.min(100, Math.round(c.money / Math.max(1, c.room) * 100))}%"></i></i><p>Client money <b class="n">${round$(c.money)}</b> of <b class="n">${round$(c.room)}</b></p></div>${c.left.map(t => `<p class="flag">${esc(t)}</p>`).join('')}<p data-key="why">${why}${c.note ? ' ' + esc(c.note) : ''}</p>
  ${asks.length ? sect(P.left > 1 ? 'Invite two this quarter' : 'Invite one this quarter') + asks.map(q => person('ask' + q.k, face(q.name), `${q.name}, ${q.trade}`, `${q.label}. Brings <span class="n">${round$(q.brings)}</span>`, btn('invite-' + q.k, q.can ? `Invite <span class="n">${usd(q.cost)}</span>` : esc(q.why), q.can ? 'blue' : 'off'), `<p>${esc(q.about)}</p>`)).join('') : sect('Invite') + `<p class="none">${none}</p>`}
  ${sect('Your clients')}${c.list.map(q => person('c-' + q.name.split(' ')[1], face(q.name), `${q.name}, ${q.trade}`, q.behind ? `Unhappy for ${months(q.behind)}` : 'Happy', `<b class="n amount">${round$(q.money)}</b>`, `<p>${esc(q.about)}</p>`)).join('')}<div class="row person" data-key="small">${tap('small', `<span class="hut">${sign('clients', 22)}</span><span class="txt"><b>Small clients</b></span><span class="end"><b class="n">${round$(c.small)}</b></span>`)}${opens('small') ? `<div class="fold" data-key="f-small"><p>They come by themselves while you keep up with the market, and leave bit by bit when you fall behind.</p></div>` : ''}</div>${c.plans.count ? `<div class="row person" data-key="inplans"><div class="who"><span class="hut">${sign('people', 22)}</span><span class="txt"><b>Advised accounts</b><i>${c.plans.count} in plans you or your advisers picked</i></span><span class="end"><b class="n">${round$(c.plans.money)}</b></span></div></div>` : ''}`);
}

/** HR: who works here, and who could. */
function hrHTML() {
  const all = Sim.people(S), here = all.filter(p => p.hired), out = all.filter(p => !p.hired), more = p => `<p>${esc(p.about)}</p>`;
  return panel('hr', 'HR', `<p class="lead" data-key="sum">Pay <b class="n">${usd(here.reduce((a, p) => a + p.pay, 0))}</b> a month</p>${here.length ? sect('Works here') + here.map(p => { const q = Sim.quoteLetGo(S, p.id), ask = A.ask === p.id; return person(p.id, face(p.id), `${p.name}, ${p.job}`, `<span class="n">${usd(p.pay)}</span> a month. ${esc(p.does)}`, btn('letgo-' + p.id, ask ? esc(q.text) : q.can ? 'Let go' : esc(q.why), !q.can ? 'off' : ask ? 'orange' : 'plain'), more(p) + (ask && q.over >= 1 ? `<p>About ${usd(q.over)} of client money has no room then and leaves bit by bit.</p>` : '')); }).join('') : ''}
  ${[['office', 'Office'], ['advice', 'Client advisers'], ['news', 'News correspondents']].map(([team, t]) => { const l = out.filter(p => p.team === team); return l.length ? sect(t) + l.map(p => p.open ? person(p.id, face(p.id), `${p.name}, ${p.job}`, `<span class="n">${usd(p.pay)}</span> a month. ${esc(p.does)}`, btn('hire-' + p.id, p.can ? `Hire <span class="n">${usd(p.price)}</span>` : esc(p.why), p.can ? 'blue' : 'off'), more(p)) : person(p.id, face(p.id), `${p.name}, ${p.job}`, S.best < p.opensAt ? `Opens when the firm is worth <span class="n">${round$(p.opensAt)}</span>` : esc(p.shut), '', `<p>${esc(p.does)}</p>${p.shut ? `<p>${esc(p.shut)}.</p>` : ''}` + more(p), 'shut')).join('') : ''; }).join('') || '<p class="none">Everyone is here.</p>'}`);
}

/** Five lines that add up to the total exactly as printed. */
function linesHTML(q) { const r = Math.round, t = r(q.total), rest = q.lines.slice(1).map(l => r(l.amount)); return q.lines.map((l, k) => line(l.label, gain(k ? rest[k - 1] : t - rest.reduce((a, b) => a + b, 0)))).join(''); }
function accountsHTML() {
  const a = Sim.accounts(S), g = goalPart(), H = opens('month') ? Sim.yearHoldings(S) : null, H2 = Sim.hq(S), rooms = Sim.roomsToBuild(S).filter(q => !q.hq), todo = rooms.filter(q => !q.built).sort((x, y) => y.open - x.open), list = A.all ? rooms : todo.slice(0, look.rooms_first);
  const room = q => person(q.id, `<span class="hut">${sign(q.built ? 'tick' : !q.open ? 'lock' : q.hq ? 'building' : 'desk', 22)}</span>`, q.name, q.built ? 'Built' : q.open ? `Room for <span class="n">${round$(q.room)}</span> more` : S.best < q.opensAt ? `Opens at <span class="n">${round$(q.opensAt)}</span>` : esc(q.shut), q.built || !q.open ? '' : btn('build-' + q.id, q.can ? `Build <span class="n">${usd(q.price)}</span>` : esc(q.why), q.can ? 'blue' : 'off'), `<p>${esc(q.about)}</p>`, q.open ? '' : 'shut');
  return panel('accounts', 'Accounts', `<div class="plate2" data-key="sum"><p class="lead">Worth <b class="n">${usd(a.worth)}</b></p>${g ? `<i class="bar"><i style="width:${Math.round(g.f * 100)}%"></i></i><p>Goal <b class="n">${g.t}</b></p>` : '<p>All goals met</p>'}</div>
  <div class="row month ${opens('month') ? 'open' : ''}" data-key="month">${tap('month', `<span class="txt"><b>This month</b></span><span class="end"><b>${gain(a.month.total)}</b></span>`)}<div class="lines">${linesHTML(a.month)}</div>${opens('month') ? `<div class="fold" data-key="f-month">${line('<b>This year so far</b>', gain(a.year.total))}<div class="lines">${linesHTML(a.year)}</div>${H ? `<p class="cap">What each holding made this year</p><div class="lines">${H.map(q => line(esc(q.name), gain(q.made))).join('') || '<p>Nothing held yet.</p>'}</div>` : ''}<p class="cap">What the firm was worth</p>${worthChart(inW(), 130)}</div>` : ''}</div>
  ${sect('Premises')}<div class="row" data-key="hqnow"><div class="who"><span class="hut">${sign('building', 22)}</span><span class="txt"><b>${H2.name}</b><i>Where you are now</i></span><span class="end"><b class="n">${count(H2.size)} sq ft</b></span></div></div>${H2.next ? room(H2.next) : ''}
  ${sect('Rooms and equipment')}${list.map(room).join('') || '<p class="none">Everything is built.</p>'}${rooms.length > list.length || A.all ? `<button type="button" class="link" data-id="all-rooms" aria-expanded="${A.all}">${A.all ? 'Fewer rooms' : 'All rooms'}${sign('right', 16)}</button>` : ''}`);
}
const PANELS = { trading: tradingHTML, news: newsHTML, clients: clientsHTML, hr: hrHTML, accounts: accountsHTML };

// ---- Pop-ups: one a month at most, and the clock waits for them
const sheet = (key, title, body, keys) => `<section class="sheet" data-key="${key}" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1"><h2>${esc(title)}</h2><div class="scroll" data-scroll="1">${body}</div><div class="btns">${keys}</div></section>`, onward = () => btn('primary', 'Go on', 'gold big');
function stopHTML() {
  const e = A.ev, goal = e.type === 'goal', g = Sim.goalNext(S); return goal ? sheet('stop', 'Goal reached', `<p class="total n">${round$(e.amount)}</p><p class="mid">${g ? `Next: ${round$(g.target)}.` : 'That was the last one.'}</p>`, onward()) : sheet('stop', 'The firm is in danger', `<p>${esc(e.text)}</p>`, onward());
}
/** The year in five lines. The fund is only a yardstick here, so it goes by "Whole market". */
function yearHTML() {
  const R = A.ev.report; return sheet('year', `Year ${R.year}`, `<p class="total">${gain(R.worth - R.worthFrom)}</p>${(A.ev.also || []).map(t => `<p class="flag">${esc(t)}</p>`).join('')}<div class="lines">${line('You', move(R.you))}${line('Your share of client profit', usd(R.share || 0))}${line('Whole market', move(R.fund))}${line('Best', R.best ? esc(R.best.name) : 'Nothing rose')}${line('Worst', R.worst ? esc(R.worst.name) : 'Nothing fell')}</div>`, onward());
}
function endHTML() {
  const done = S.phase === 'done', y = yearly(S.youLog), f = yearly(S.fundLog); return sheet('end', done ? 'Twenty years' : 'The end', `<p>${done ? 'You ran a small firm for twenty years.' : S.why === 'bills' ? 'The rent was due, the cash was gone, and there was nothing left to sell.' : `The firm was worth less than ${usd(tune.floor_worth)} for a whole year, so it had to close.`}</p><p class="total n">${usd(Sim.worth(S))}</p><div class="lines">${done ? '' : line('Time in business', some(S.month))}${S.month >= 12 ? line('You, a year', move(y)) + line('Whole market, a year', move(f)) : ''}${line('Goals reached', S.goals.filter(Boolean).length + ' of 4')}</div>${S.month > 1 ? worthChart(sheetW(), 130) : ''}`, `${btn('look', 'Look around')}${btn('primary', 'New firm', 'gold')}`);
}
const SHEETS = { stop: stopHTML, year: yearHTML, end: endHTML };
