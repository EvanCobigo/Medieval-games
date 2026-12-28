// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is an office with one job an area, and news you must open, a better way to practice?
// Date: 2026-12-28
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
const way = (v, text) => `<span class="n move ${v < 0 ? 'dn' : 'up'}">${sign(v < 0 ? 'down' : 'up', 12)}${text}</span>`;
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
const btn = (id, label, look = 'sand', more = '') => `<button type="button" class="btn ${look}" data-id="${id}"${look === 'off' ? ' aria-disabled="true"' : ''} ${more}>${label}</button>`;
const round = (id, icon, name) => `<button type="button" class="round" data-id="${id}" aria-label="${name}">${sign(icon)}</button>`;
const line = (a, b, cls = '') => `<div class="line ${cls}"><span>${a}</span><b class="n">${b}</b></div>`;
const vw = () => document.documentElement.clientWidth, vh = () => document.documentElement.clientHeight, big = () => document.documentElement.classList.contains('large');
/** Phone on its side, or a wide screen: the panel stands on the right. The same tests as in style.css. */
const flat = () => vh() <= 430 && vw() > vh(), wide = () => vw() >= look.wide_screen, panelW = () => wide() ? look.wide_panel : flat() ? look.side_panel : vw() < 360 || big() ? vw() : Math.min(vw() - 16, 560);
/** Inside width of a panel and of an open row, for the charts. */
const inW = () => panelW() - 6 - 24, sheetW = () => Math.min(vw() - 24, 440) - 38;

// ---- Charts: one flat line, always the same color, so none of them looks like good or bad news
const T = (s, x, y, c = 'walnut', at = 'start', w = 600) => `<text x="${x}" y="${y}" fill="${LOOK.C[c]}" text-anchor="${at}" font-weight="${w}" stroke="${LOOK.C.cream}" stroke-width="4" paint-order="stroke" stroke-linejoin="round">${s}</text>`;
const stroke = (d, X, Y, c, w = 3.5) => `<path d="M${d.map((p, k) => `${X(k).toFixed(1)} ${Y(p).toFixed(1)}`).join('L')}" fill="none" stroke="${LOOK.C[c]}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
const box = (w, h, inside, name) => `<svg class="chart" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(name)}"><rect width="${w}" height="${h}" rx="16" fill="${LOOK.C.cream}"/>${inside}</svg>`;
const RANGES = [['1 year', 12], ['5 years', 60], ['All', 1e4]];
/** One price over time. full: with its high and low, what you paid, and where you came in. */
function priceChart(w, h, i, v, range, full) {
  const [name, n] = RANGES[range]; let d = v.hist; if (shut(i)) d = d.slice(0, d.findIndex(p => !(p > 0)) + 1 || d.length); d = d.slice(-n - 1); if (d.length < 2) d = [d[0] || 0, d[0] || 0];
  let lo = Math.min(...d), hi = Math.max(...d); const top = hi, low = lo, avg = v.shares ? v.put / v.shares : 0, span = Math.max(hi - lo, hi * 0.02), near = full && avg && i !== BOND && avg > lo - span * 0.6 && avg < hi + span * 0.6; if (near) { lo = Math.min(lo, avg); hi = Math.max(hi, avg); }
  const pad = Math.max((hi - lo) * 0.06, hi * 0.01, 1e-6), a = full ? 28 : 12, b = full ? 28 : 12; lo -= pad; hi += pad; const X = k => 14 + k / (d.length - 1) * (w - 30), Y = p => h - b - (p - lo) / (hi - lo) * (h - a - b); let s = '';
  const s0 = d.length - 1 - S.month; if (full && s0 > 2 && s0 < d.length - 1 && !shut(i)) s += `<path d="M${X(s0).toFixed(1)} 28V${h - 26}" stroke="${LOOK.C.oak}" stroke-width="2" stroke-dasharray="1 6" stroke-linecap="round"/>` + T('You opened', Math.max(170, Math.min(w - 50, X(s0))), h - 9, 'walnut', 'middle');
  if (near) { const y = Y(avg); s += `<path d="M14 ${y.toFixed(1)}H${w - 16}" stroke="${LOOK.C.plum}" stroke-width="2.5" stroke-dasharray="0.1 7" stroke-linecap="round"/>` + T('You paid', w - 14, y > 52 ? y - 8 : y + 18, 'plum', 'end', 700); }
  s += stroke(d, X, Y, 'blue') + `<circle cx="${X(d.length - 1).toFixed(1)}" cy="${Y(d[d.length - 1]).toFixed(1)}" r="5.5" fill="${LOOK.C.blue}" stroke="${LOOK.C.cream}" stroke-width="2.5"/>`; if (full && i !== BOND) s += T('High $' + price(top), 14, 20) + T('Low $' + price(low), 14, h - 9);
  return box(w, h, s, `Price of ${v.name}, ${name}. High $${price(top)}, low $${price(low)}.`);
}
function worthChart(w, h) {
  const d = S.worthLog.length > 1 ? S.worthLog : [S.worthLog[0], S.worthLog[0]]; let lo = Math.min(...d), hi = Math.max(...d); const a = lo, b = hi, pad = Math.max((hi - lo) * 0.06, hi * 0.02); lo -= pad; hi += pad;
  const X = n => 14 + n / (d.length - 1) * (w - 30), Y = p => h - 28 - (p - lo) / (hi - lo) * (h - 56); return box(w, h, stroke(d, X, Y, 'blue') + (b > a ? T('High ' + usd(b), 14, 20) + T('Low ' + usd(a), 14, h - 9) : ''), `What the firm was worth. High ${usd(b)}, low ${usd(a)}.`);
}
function barChart(w, h, v) {
  const b = v.bars; if (!b.length) return box(w, h, T('No reports yet', w / 2, h / 2 + 5, 'walnut', 'middle'), 'No reports yet'); const hi = Math.max(...b.map(q => q.eps), 1e-9), bw = Math.min(34, (w - 20) / b.length - 8), x0 = (w - b.length * (bw + 8) + 8) / 2;
  return box(w, h, b.map((q, k) => { const x = x0 + k * (bw + 8), t = Math.max(4, q.eps / hi * (h - 44)), last = k === b.length - 1; return `<rect x="${x.toFixed(1)}" y="${(h - 27 - t).toFixed(1)}" width="${bw.toFixed(1)}" height="${t.toFixed(1)}" rx="5" fill="${LOOK.C[last ? 'blue' : 'sky']}"/>` + T(q.year > 0 ? q.year : '*', (x + bw / 2).toFixed(1), h - 8, 'walnut', 'middle'); }).join(''), 'Profit a share, by year');
}

// ---- The office: two pills, five signs, the round buttons and Next month. Each floats by itself
const AREA = { trading: ['Trading', 'Buy and sell here. Prices change once a month.'], news: ['News', 'Read here why prices moved. Nobody will call you.'], clients: ['Clients', 'They pay you to look after their money.'], hr: ['HR', 'More people, room for more client money.'], accounts: ['Accounts', 'What the firm earned, owes and can build.'] };
const AREAS = Object.keys(AREA), badge = n => n > look.badge_most ? look.badge_most + '+' : String(n);
const goalPart = () => { const w = Sim.worth(S), g = Sim.goalNext(S); return g ? { f: Math.max(0, Math.min(1, (w - g.from) / (g.target - g.from))), t: round$(g.target) } : null; };
const madeText = v => `${Math.round(v) ? sign(v < 0 ? 'down' : 'up', 12) : ''}${signed(v)}`;
function pillsHTML() {
  const w = Sim.worth(S), g = goalPart(), m = S.made, warn = w < tune.warn_worth, year = S.phase === 'done' ? 'Year 20, done' : when(S.month), live = S.phase === 'month';
  return `<button type="button" class="pill worth ${warn ? 'warn' : ''}" data-id="worth" aria-label="The firm is worth ${usd(w)}. ${m ? `This month ${signed(m.total)}.` : 'Opening day.'} Open the accounts."><b class="n">${usd(w)}</b><span>${m ? `<i id="made" class="n move ${Math.round(m.total) ? m.total < 0 ? 'dn' : 'up' : ''}">${madeText(m.total)}</i> this month` : 'Opening day'}</span></button>
  <button type="button" class="pill date" data-id="pause" ${live ? '' : 'aria-disabled="true"'} aria-label="${year}. ${g ? `Goal ${g.t}` : 'All goals met'}. ${live ? A.paused ? 'Paused. Tap to go on.' : 'Tap to pause.' : ''}"><b>${year}${live ? sign(A.paused ? 'play' : 'pause', 18) : ''}</b><span class="n">${g ? `Goal ${g.t}` : 'All goals met'}</span>${live ? `<i class="mline"><i id="mline" data-live="1" style="transform:scaleX(${A.acc.toFixed(3)})"></i></i>` : ''}</button>`;
}
const signsHTML = () => { const n = Sim.unread(S); return AREAS.map(k => `<button type="button" class="post" data-live="1" data-id="sign-${k}" aria-label="${AREA[k][0]}${k === 'news' ? n ? `, ${n} unread` : ', all read' : ''}">${sign(k, 24)}<b>${AREA[k][0]}</b>${k === 'news' && n ? `<i class="badge n">${badge(n)}</i>` : ''}</button>`).join(''); };
/** One line above Next month: what you just did, who has just arrived, or that time stands still. */
function noteHTML() {
  if (A.skip) return '<div class="tag">Skipping ahead. Let go to stop.</div>'; if (A.undo || A.note) return noticeHTML(); if (A.arrive) return `<button type="button" class="notice tell" data-id="arrive">${esc(A.arrive.text)}</button>`;
  if (A.card || Cam.auto || S.phase !== 'month') return ''; if (!A.seen.sign) return '<div class="tag">Tap a sign to go there.</div>'; return A.paused ? '<div class="tag">Paused</div>' : '';
}
const noticeHTML = () => A.undo ? `<div class="notice" data-key="undo"><p role="status">${esc(A.undo.text)}</p>${btn('undo', 'Undo', 'sand small')}</div>` : A.note ? `<div class="notice" data-key="note"><p role="status">${esc(A.note.text)}</p></div>` : '';
function cardHTML() {
  const t = A.card && target(A.card); if (!t) return '';
  return `<section class="card" data-key="card" aria-label="${esc(t.name)}">${t.kind === 'pet' || t.kind === 'me' || !Sim.PEOPLE.some(p => p.id === t.id) ? '' : face(t.id, 44)}<div><h2>${esc(t.kind === 'me' ? 'You' : t.name)}</h2>${t.kind === 'me' ? '' : `<p class="soft">${esc(t.job)}</p>`}<p>${esc(t.doing || '')}</p></div>${round('close', 'close', 'Close')}</section>`;
}
const lowHTML = () => `<div id="hint">${noteHTML()}</div>${cardHTML()}${S.phase === 'month' ? btn('next', 'Next month', 'gold big', 'data-hold="skip"') : btn('result', 'See the result', 'gold big')}`;
const SOUND = { on: ['sound', 'Sound is on'], quiet: ['soft', 'Sound is quiet'], off: ['mute', 'Sound is off'] };
const sideHTML = () => round('sound', ...SOUND[Sound.mode]) + round('zoomin', 'plus', 'Zoom in') + round('zoomout', 'minus', 'Zoom out') + round('turn', 'turnr', 'Turn') + (A.card || Cam.auto || A.home ? '' : round('home', 'home', 'Start view'));
function titleHTML() {
  const on = saved && saved.S.phase === 'month';
  return `<div class="plate"><h1>Small Cap</h1><p>Run a small firm for twenty years.</p></div><div class="tkeys">${on ? btn('primary', `Continue: ${when(saved.S.month)}`, 'gold big') + btn('fresh', A.erase ? 'Erase this run? Tap again' : 'New firm', A.erase ? 'orange' : 'sand') : btn('primary', 'Open your firm', 'gold big')}</div>`;
}
/** For a screen reader and the Tab key: everyone in the office. */
const listHTML = () => `<h2>In the office</h2>${World.targets().filter(t => t.kind === 'person' || t.kind === 'pet').map(t => `<button type="button" class="tabto" data-id="see-${t.id}">${esc(t.name)}${t.job ? ', ' + esc(t.job.toLowerCase()) : ''}</button>`).join('')}`;

// ---- Panels. Icon, title, one job, Back
const opens = key => A.open === String(key), tap = (key, inside, more = '') => `<button type="button" class="who" data-id="open-${key}" aria-expanded="${opens(key)}" ${more}>${inside}<i class="turn">${sign('right', 16)}</i></button>`;
const panel = (key, title, body, { side = '', pic = sign(key, 30), foot = '' } = {}) => `<section class="panel ${key}" data-key="${A.more === null ? key : 'more'}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header>${pic}<h2 tabindex="-1">${esc(title)}</h2>${side}</header><div class="scroll" data-scroll="1"><div class="in">${A.tip && A.more === null ? `<p class="tip" data-key="tip">${AREA[key][1]}</p>` : ''}${body}</div></div><footer>${noticeHTML()}${foot}${btn('back', `${sign('left', 20)}Back`, 'sand')}</footer></section>`;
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
  const v = Sim.view(S, i); return `<div class="fold" data-key="f${i}">${v.shares ? `<p>You own <b class="n">${usd(v.value)}</b> ${gain(v.made)}</p>` : ''}${priceChart(inW() - 20, 92, i, v, 0)}<p class="cap">Price over one year</p>${sizesHTML()}${orderKeys(i)}<button type="button" class="link" data-id="more${i}">More about ${esc(short(i))}${sign('right', 16)}</button></div>`;
}
function rowHTML(r, k) {
  const i = r.i, kind = kindOf(i), v = i < ASSETS ? Sim.view(S, i) : null, open = opens(i) && (kind === 'open' || kind === 'shot'), at = `data-key="r${i}" style="--k:${Math.min(k, look.row_most)}"`;
  const inside = (key, sub, end) => `${logo(key, 38)}<span class="txt"><b>${esc(r.name)}</b>${sub ? `<i>${sub}</i>` : ''}</span>${end ? `<span class="end">${end}</span>` : ''}`;
  if (kind === 'closed') return `<div class="row gone" ${at}><div class="who">${inside(v.key, 'Closed')}</div></div>`;
  if (kind === 'locked') { const q = S.ventures[i - LOCKED]; return q ? `<div class="row" ${at}><div class="who">${inside('SHOT', `Locked since ${when(q.month)}`, `<b class="n">${usd(q.put)}</b>`)}</div></div>` : ''; }
  return `<div class="row ${open ? 'open' : ''} ${hit(i)}" ${at}>${tap(i, kind === 'shot' ? inside('SHOT', 'Locked 3 to 7 years') : inside(v.key, v.shares ? `You own <span class="n">${usd(v.value)}</span>` : '', `<b class="n">$${price(v.p)}</b><i>${i === BOND ? `Pays ${rate(tune.bond_rate)}` : move(v.month)}</i>`))}${open ? foldHTML(i) : ''}</div>`;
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
  return panel('trading', v.name, `<p>${esc(v.about)}</p><p class="now"><b class="n">$${price(v.p)}</b>${i === BOND ? '' : ` ${move(v.month)} this month`}</p><div data-key="chart">${priceChart(w, 170, i, v, A.range, true)}<div class="tabs three" role="group" aria-label="How far back">${RANGES.map((r, k) => `<button type="button" class="tab ${A.range === k ? 'on' : ''}" aria-pressed="${A.range === k}" data-id="range${k}">${r[0]}</button>`).join('')}</div></div>
  <div class="facts"><p class="cap">Tap a line to see what it means.</p>${figures(i, v).map(([k, name, value]) => `<div class="fact ${A.term === k ? 'on' : ''}" data-key="t-${k}"><button type="button" data-id="term-${k}" aria-expanded="${A.term === k}"><span>${name}</span><b class="n">${value}</b></button>${A.term === k ? `<p class="explain" role="status">${typeof TERMS[k] === 'function' ? TERMS[k]() : TERMS[k]}</p>` : ''}</div>`).join('')}</div>${firm ? `<div data-key="bars">${sect('Profit a share, by year')}${barChart(w, 124, v)}</div>` : ''}`, { pic: logo(v.key, 38) });
}

/** News. The one place where stories are told. A.stories was taken when the desk was opened, so the dots stay until it is left. */
function newsHTML() {
  let last = ''; const one = e => { const open = opens('s' + e.n); return `<div class="row news ${open ? 'open' : ''}" data-key="s${e.n}">${tap('s' + e.n, `<i class="dot ${e.unread ? 'on' : ''}">${e.unread ? '<em>Unread. </em>' : ''}</i><span class="txt"><i class="kind">${e.kind}</i><b>${esc(e.text)}</b></span>`)}${open ? `<div class="fold" data-key="f${e.n}">${e.moves.map(m => `<p class="mv"><b>${esc(m.name)}</b> <span>${move(m.move)} that month</span></p>`).join('')}<p>${esc(e.note)}</p></div>` : ''}</div>`; };
  return panel('news', 'News', A.stories.map(e => { const h = e.when !== last ? sect(e.when) : ''; last = e.when; return h + one(e); }).join('') || '<p class="none">Nothing in the last two years.</p>');
}

const person = (key, pic, name, sub, keys, more, cls = '') => `<div class="row person ${opens(key) ? 'open' : ''} ${cls}" data-key="${key}"><div class="pline">${tap(key, `${pic}<span class="txt"><b>${esc(name)}</b><i>${sub}</i></span>`)}${keys}</div>${opens(key) ? `<div class="fold" data-key="f-${key}">${more}</div>` : ''}</div>`;
/** Clients: what they pay, why they come or go, and, when there is somebody and room for them, whom to invite. */
function clientsHTML() {
  const c = Sim.clientBook(S), P = Sim.prospects(S), n = Math.min(tune.client_look, S.month), behind = S.month > 12 && yearly(S.youLog, n) - yearly(S.fundLog, n) < -tune.client_near, full = c.free < c.room * 0.02, asks = P.list.filter(q => q.can || !q.invited && /^Needs \$[\d,]+$/.test(q.why)), book = c.list.length >= tune.reach_most;
  const why = behind ? 'You are behind the market, so some clients are leaving.' : full ? 'You have no room for more client money. New people and new rooms make some.' : S.month <= 12 ? 'New firms get noticed, so small clients are coming.' : 'You keep up with the market, so small clients keep coming.';
  const none = book ? 'Your client list is full.' : P.list.some(q => q.invited) && P.left < P.most ? `More people in ${P.next}.` : full || P.list.some(q => /room$/.test(q.why)) ? `Two people asked, but their money needs more room than you have.` : `New people in ${P.next}.`;
  return panel('clients', 'Clients', `<div class="plate2" data-key="sum"><p class="lead">Pay you <b class="n">${usd(c.pays)}</b> a month</p><i class="bar"><i style="width:${Math.min(100, Math.round(c.money / Math.max(1, c.room) * 100))}%"></i></i><p>Client money <b class="n">${round$(c.money)}</b> of <b class="n">${round$(c.room)}</b></p></div>${c.left.map(t => `<p class="flag">${esc(t)}</p>`).join('')}<p data-key="why">${why}${c.note ? ' ' + esc(c.note) : ''}</p>
  ${asks.length ? sect(P.left > 1 ? 'Invite two this quarter' : 'Invite one this quarter') + asks.map(q => person('ask' + q.k, face(q.name), `${q.name}, ${q.trade}`, `${q.label}. Brings <span class="n">${round$(q.brings)}</span>`, btn('invite-' + q.k, q.can ? `Invite <span class="n">${usd(q.cost)}</span>` : esc(q.why), q.can ? 'blue' : 'off'), `<p>${esc(q.about)}</p>`)).join('') : sect('Invite') + `<p class="none">${none}</p>`}
  ${sect('Your clients')}${c.list.map(q => person('c-' + q.name.split(' ')[1], face(q.name), `${q.name}, ${q.trade}`, q.behind ? `Unhappy for ${months(q.behind)}` : 'Happy', `<b class="n amount">${round$(q.money)}</b>`, `<p>${esc(q.about)}</p>`)).join('')}<div class="row person" data-key="small">${tap('small', `${sign('clients', 40)}<span class="txt"><b>Small clients</b></span><span class="end"><b class="n">${round$(c.small)}</b></span>`)}${opens('small') ? `<div class="fold" data-key="f-small"><p>They come by themselves while you keep up with the market, and leave bit by bit when you fall behind.</p></div>` : ''}</div>`);
}

/** HR: who works here, and who could. */
function hrHTML() {
  const all = Sim.people(S), here = all.filter(p => p.hired), out = all.filter(p => !p.hired), more = p => `<p>${esc(p.about)}</p>`;
  return panel('hr', 'HR', `<p class="lead" data-key="sum">Pay <b class="n">${usd(here.reduce((a, p) => a + p.pay, 0))}</b> a month</p>${here.length ? sect('Works here') + here.map(p => { const q = Sim.quoteLetGo(S, p.id), ask = A.ask === p.id; return person(p.id, face(p.id), `${p.name}, ${p.job}`, `<span class="n">${usd(p.pay)}</span> a month. ${esc(p.does)}`, btn('letgo-' + p.id, ask ? esc(q.text) : q.can ? 'Let go' : esc(q.why), !q.can ? 'off' : ask ? 'orange' : 'sand'), more(p) + (ask && q.over >= 1 ? `<p>About ${usd(q.over)} of client money has no room then and leaves bit by bit.</p>` : '')); }).join('') : ''}
  ${sect('To hire')}${out.length ? out.map(p => p.open ? person(p.id, face(p.id), `${p.name}, ${p.job}`, `<span class="n">${usd(p.pay)}</span> a month. ${esc(p.does)}`, btn('hire-' + p.id, p.can ? `Hire <span class="n">${usd(p.price)}</span>` : esc(p.why), p.can ? 'blue' : 'off'), more(p)) : person(p.id, face(p.id), `${p.name}, ${p.job}`, `Opens when the firm is worth <span class="n">${round$(p.opensAt)}</span>`, '', `<p>${esc(p.does)}</p>` + more(p), 'shut')).join('') : '<p class="none">Everyone is here.</p>'}`);
}

/** Four lines that add up to the total exactly as printed. */
function fourHTML(q) { const r = Math.round, t = r(q.total), rest = q.lines.slice(1).map(l => r(l.amount)); return q.lines.map((l, k) => line(l.label, gain(k ? rest[k - 1] : t - rest.reduce((a, b) => a + b, 0)))).join(''); }
function accountsHTML() {
  const a = Sim.accounts(S), g = goalPart(), H = opens('month') ? Sim.yearHoldings(S) : null, rooms = Sim.roomsToBuild(S), todo = rooms.filter(q => !q.built).sort((x, y) => y.open - x.open), list = A.all ? rooms : todo.slice(0, look.rooms_first);
  const room = q => person(q.id, `<span class="hut">${sign(q.built ? 'tick' : q.open ? 'desk' : 'lock', 26)}</span>`, q.name, q.built ? 'Built' : q.open ? `Room for <span class="n">${round$(q.room)}</span> more` : `Opens at <span class="n">${round$(q.opensAt)}</span>`, q.built || !q.open ? '' : btn('build-' + q.id, q.can ? `Build <span class="n">${usd(q.price)}</span>` : esc(q.why), q.can ? 'blue' : 'off'), `<p>${esc(q.about)}</p>`, q.open ? '' : 'shut');
  return panel('accounts', 'Accounts', `<div class="plate2" data-key="sum"><p class="lead">Worth <b class="n">${usd(a.worth)}</b></p>${g ? `<i class="bar"><i style="width:${Math.round(g.f * 100)}%"></i></i><p>Goal <b class="n">${g.t}</b></p>` : '<p>All goals met</p>'}</div>
  <div class="row month ${opens('month') ? 'open' : ''}" data-key="month">${tap('month', `<span class="txt"><b>This month</b></span><span class="end"><b>${gain(a.month.total)}</b></span>`)}<div class="lines">${fourHTML(a.month)}</div>${opens('month') ? `<div class="fold" data-key="f-month">${line('<b>This year so far</b>', gain(a.year.total))}<div class="lines">${fourHTML(a.year)}</div>${H ? `<p class="cap">What each holding made this year</p><div class="lines">${H.map(q => line(esc(q.name), gain(q.made))).join('') || '<p>Nothing held yet.</p>'}</div>` : ''}<p class="cap">What the firm was worth</p>${worthChart(inW() - 20, 124)}</div>` : ''}</div>
  ${sect('Build')}${list.map(room).join('') || '<p class="none">Everything is built.</p>'}${rooms.length > list.length || A.all ? `<button type="button" class="link" data-id="all-rooms" aria-expanded="${A.all}">${A.all ? 'Fewer rooms' : 'All rooms'}${sign('right', 16)}</button>` : ''}`);
}
const PANELS = { trading: tradingHTML, news: newsHTML, clients: clientsHTML, hr: hrHTML, accounts: accountsHTML };

// ---- Pop-ups: one a month at most, and the clock waits for them
const sheet = (key, title, body, keys) => `<section class="sheet" data-key="${key}" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1"><h2>${esc(title)}</h2><div class="scroll" data-scroll="1">${body}</div><div class="btns">${keys}</div></section>`, onward = () => btn('primary', 'Go on', 'gold big');
function stopHTML() {
  const e = A.ev, goal = e.type === 'goal', g = Sim.goalNext(S); return goal ? sheet('stop', 'Goal reached', `<p class="total n">${round$(e.amount)}</p><p class="mid">${g ? `Next: ${round$(g.target)}.` : 'That was the last one.'}</p>`, onward()) : sheet('stop', 'The firm is in danger', `<p>${esc(e.text)}</p>`, onward());
}
/** The year in five lines. The fund is only a yardstick here, so it goes by "Whole market". */
function yearHTML() {
  const R = A.ev.report; return sheet('year', `Year ${R.year}`, `<p class="total">${gain(R.worth - R.worthFrom)}</p>${(A.ev.also || []).map(t => `<p class="flag">${esc(t)}</p>`).join('')}<div class="lines">${line('You', move(R.you))}${line('Whole market', move(R.fund))}${line('Best', R.best ? esc(R.best.name) : 'Nothing rose')}${line('Worst', R.worst ? esc(R.worst.name) : 'Nothing fell')}</div>`, onward());
}
function endHTML() {
  const done = S.phase === 'done', y = yearly(S.youLog), f = yearly(S.fundLog); return sheet('end', done ? 'Twenty years' : 'The end', `<p>${done ? 'You ran a small firm for twenty years.' : S.why === 'bills' ? 'The rent was due, the cash was gone, and there was nothing left to sell.' : `The firm was worth less than ${usd(tune.floor_worth)} for a whole year, so it had to close.`}</p><p class="total n">${usd(Sim.worth(S))}</p><div class="lines">${done ? '' : line('Time in business', some(S.month))}${S.month >= 12 ? line('You, a year', move(y)) + line('Whole market, a year', move(f)) : ''}${line('Goals reached', S.goals.filter(Boolean).length + ' of 4')}</div>${S.month > 1 ? worthChart(sheetW(), 124) : ''}`, `${btn('look', 'Look around')}${btn('primary', 'New firm', 'gold')}`);
}
const SHEETS = { stop: stopHTML, year: yearHTML, end: endHTML };
