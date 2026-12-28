// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is one headline, one decision and two taps a better loop, with real sound?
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
const pct0 = v => Math.round(v * 100) + '%';
const signed = v => (v < 0 && Math.round(v) ? '' : '+') + usd(v);
const price = p => p >= 1e5 ? usd(p).slice(1) : p >= 1000 ? count(Math.round(p)) : p.toFixed(p > 0 && p < 0.1 ? 3 : 2);
const size = v => { const a = Math.abs(v) * 100; return a >= 1e4 ? count(a / 1e3) + 'k%' : a >= 100 ? count(Math.round(a)) + '%' : a.toFixed(1) + '%'; };
const rate = v => String(+(v * 100).toFixed(1)) + '%';
const paysText = v => v.pays >= 0.005 ? `Pays about ${rate(v.pays)} a year` : v.lastPaid > 0 ? 'Pays very little' : 'Pays nothing';
const pct = v => (v < 0 ? '-' : '+') + size(v);
const pieces = n => n >= 1e5 ? usd(n).slice(1) : n >= 100 ? count(n) : n < 0.1 ? 'less than 0.1' : cut(n, 1).replace('.0', '');
const part = n => n < 0.1 ? 'a sliver' : pieces(n) + (pieces(n) === '1' ? ' share' : ' shares');
const months = n => n + (n === 1 ? ' month' : ' months');
const short = (S, i) => i < FUND ? Sim.COMPANIES[S.co[i].key].short : { [FUND]: 'Index Fund', [GOLD]: 'Gold', [BOND]: 'City Bonds' }[i];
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
const vw = () => document.documentElement.clientWidth, vh = () => document.documentElement.clientHeight, pageW = () => Math.min(vw(), 560) - (vw() < 350 ? 20 : 24);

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

// ---- What can be bought or sold, row by row. 0 to 14 are the things with a price, 15 and 16 the two startups raising money, 100 and up the startups you are in.
const SHOT = 15, LOCKED = 100, row_ = i => i >= LOCKED ? 'locked' : i >= SHOT ? 'shot' : shut(i) ? 'closed' : 'open';
/** Your things first by value, then the fund, bonds and gold, the companies, the startups, and what has closed. Made once when the list opens, so no button moves under a thumb. */
function listOrder() {
  const own = Sim.holdings(S).slice().sort((a, b) => Sim.view(S, b).value - Sim.view(S, a).value), rest = [FUND, BOND, GOLD, ...Array(12).keys()].filter(i => !own.includes(i));
  return [...own, ...rest.filter(i => !shut(i)), SHOT, SHOT + 1, ...S.ventures.map((_, k) => LOCKED + k), ...rest.filter(shut)];
}
/** The Buy and Sell keys of anything, with the exact dollars on them. big: in a row of their own. */
function orderKeys(i, big) {
  const kind = row_(i), d = kind === 'open' || kind === 'shot' ? Sim.buyAmount(S, i, A.size) : 0, q = kind === 'open' ? Sim.sellPart(S, i, A.size) : 0, get = q ? Sim.quoteSell(S, i, q).get : 0, two = (a, b) => `<b>${a}</b><span class="n">${b}</span>`, cls = big ? ' tall' : ' order';
  const why = kind === 'shot' ? (!S.offers[i - SHOT] ? 'You are in' : S.cash < 1 ? 'No cash' : 'Enough') : kind === 'closed' ? 'Closed' : 'No cash';
  return btn('buy' + i, d >= 1 ? two(big && i < SHOT ? `Buy ${short(S, i)}` : 'Buy', usd(d)) : why, (d >= 1 ? 'leaf' : 'off') + cls, d >= 1 ? `aria-label="Buy ${usd(d)} of ${esc(nameOf(i))}"` : '') + (q ? btn('sell' + i, two(q === 1 && A.size < 3 ? 'Sell all' : 'Sell', usd(get)), 'brick' + cls, `aria-label="Sell ${esc(nameOf(i))}, you get ${usd(get)}"`) : !big ? '<span class="order none"></span>' : kind !== 'open' ? '' : btn('sell' + i, two('Sell', 'You own none'), 'off tall'));
}
const nameOf = i => i >= LOCKED ? S.ventures[i - LOCKED].name : i >= SHOT ? (S.offers[i - SHOT] || { name: 'This startup' }).name : Sim.view(S, i).name;
const sizeRow = () => `<div class="sizes" role="group" aria-label="How much each tap trades">${Sim.SIZES.map(([s], k) => `<button type="button" class="tab ${A.size === k ? 'on' : ''}" aria-pressed="${A.size === k}" data-id="size${k}"><b>${s}</b><span class="n">${k < 3 ? usd(Sim.slice(S, k)) : 'you can'}</span></button>`).join('')}</div>`;
const undoHTML = () => A.undo ? `<div class="undo" data-key="undo"><p role="status">${esc(A.undo.text)}</p>${btn('undo', 'Undo')}</div>` : A.note ? `<div class="undo plain" data-key="note"><p role="status">${esc(A.note.text)}</p></div>` : '';
/** The one fact worth knowing about something: all of it is already public. */
function fact(i) {
  if (i >= FUND) return i === FUND ? 'A small slice of 500 companies' : i === GOLD ? 'Often rises when shares crash' : `Pays ${rate(Sim.view(S, i).pays)} a year, price stays put`; const v = Sim.view(S, i);
  return v.deep ? '<span class="dn">Deep in debt</span>' : v.profit === null ? 'No yearly profit to compare yet' : `Yearly profit ${move(v.profit)}`;
}
const hunch = v => v.hunch ? `Odette thinks it looks ${v.hunch === 'up' ? 'stronger' : 'weaker'}` : '';

// ---- The office: every control floats by itself over the world
const goalPart = () => { const w = Sim.worth(S), g = Sim.goalNext(S); return g ? { f: Math.max(0, Math.min(1, (w - g.from) / (g.target - g.from))), t: round$(g.target) } : null; };
const waits = () => A.paused || A.hold;
const madeText = v => `${Math.round(v) ? mark(v) + ' ' : ''}${signed(v)}`;
function money() {
  const w = Sim.worth(S), g = goalPart(), m = S.made, warn = w < tune.warn_worth ? 'warn' : '', year = S.phase === 'done' ? 'Year 20, done' : when(S.month);
  return `<button type="button" class="pill worth ${warn}" data-id="made" aria-label="The firm is worth ${usd(w)}. ${m ? `This month it made ${signed(m.total)}.` : ''} See where it came from."><b class="n">${usd(w)}${warn ? ' !' : ''}</b><span>${m ? `<i id="made" class="n ${m.total < 0 ? 'dn' : 'up'}">${madeText(m.total)}</i> this month` : 'Opening day'}</span></button>
  <button type="button" class="pill date" data-id="pause" ${S.phase === 'month' ? '' : 'aria-disabled="true"'} aria-label="${year}. ${g ? `Next goal ${g.t}` : 'All goals met'}. ${S.phase !== 'month' ? '' : waits() ? 'Waiting. Tap to go on.' : 'Tap to pause.'}"><b>${year}${S.phase === 'month' ? sign(waits() ? 'play' : 'pause', 18) : ''}</b><span class="n">${g ? `<i class="bar"><i style="width:${Math.round(g.f * 100)}%"></i></i>Goal ${g.t}` : 'All goals met'}</span>${S.phase === 'month' ? `<i class="mline"><i id="mline" style="transform:scaleX(${A.acc.toFixed(3)})"></i></i>` : ''}</button>`;
}
/** What the headline is about, when it can still be traded: 0 to 16, or null. */
function headRow() {
  const h = S.head; if (!h || S.phase !== 'month') return null; if (h.type === 'offer') return S.offers[h.k] ? SHOT + h.k : null; if (h.type === 'venture' || h.type === 'bust' || h.i < 0) return null;
  return h.i >= FUND ? h.i : shut(h.i) || S.co[h.i].key !== h.key ? null : h.i;
}
/** One headline: what happened, what the price did, one fact, and the two keys. */
function headHTML() {
  const h = S.head, i = headRow(); if (!h || S.phase !== 'month') return ''; const v = i !== null && i < SHOT ? Sim.view(S, i) : null, key = h.type === 'offer' || h.type === 'venture' ? 'SHOT' : h.key || (v ? v.key : 'FUND');
  const line = h.type === 'venture' ? `You put in ${usd(h.put)}. ${gain(h.amount - h.put)}` : h.type === 'bust' ? (h.amount ? `You lost ${usd(-h.amount)}` : 'You owned none') : h.type === 'offer' ? 'Locked 3 to 7 years. Most fail' : h.type === 'forced' ? 'Keep a little cash for the rent' : h.type === 'list' ? 'New on the market'
    : h.move === null ? '' : `${h.i === FUND ? 'Index fund' : 'Price'} ${move(h.move, ' this month')}`, more = h.type === 'offer' || !v || h.type === 'forced' || h.type === 'crash' ? '' : i === FUND ? 'The index fund is a small slice of 500 companies' : fact(i), tip = v ? hunch(v) : '';
  const small = v && v.shares ? `You own ${usd(v.value)} ${Math.round(v.gain) && i !== BOND ? gain(v.gain) : ''}` : '';
  return `<section class="head1 ${A.hold ? 'hold' : ''}" data-key="head" aria-label="This month's headline"><button type="button" class="story" data-id="story">${logo(key, 44)}<span><b>${h.type === 'news' ? 'Rumor: ' : ''}${esc(h.text)}</b>${line ? `<i>${line}</i>` : ''}${more ? `<i>${more}</i>` : ''}${tip ? `<i>${tip}</i>` : ''}${small ? `<i>${small}</i>` : ''}</span>${i !== null && i < SHOT ? `<span class="more">${sign('right', 18)}</span>` : ''}</button>${i !== null ? `<div class="btns wake${S.month % 2}" style="animation-duration:${tune.tap_guard}s">${orderKeys(i, true)}</div>` : ''}</section>`;
}
/** One line above the headline: what you just did, or who has just arrived. */
function noteHTML() {
  if (A.skip) return '<div class="pill call">Skipping ahead. Let go to stop.</div>'; if (A.undo || A.note) return undoHTML(); if (A.arrive) return `<button type="button" class="pill tell" data-id="arrive">${esc(A.arrive.text)}</button>`;
  if (A.card || Cam.auto) return ''; if (A.hint) return `<div class="pill call">${matchMedia('(pointer: fine)').matches ? 'Drag to look around. Use the wheel to zoom.' : 'Drag to look around. Pinch to zoom.'}</div>`; if (A.paused) return '<div class="pill call">Paused</div>'; return '';
}
const STEP_NAME = { odette: ['Odette Finch, analyst', 'Tells you when a company looks stronger or weaker. She is often wrong.'], desk: ['A third desk', ''], bram: ['Bram Tulley, front desk', 'Answers the phone.'], posy: ['Posy Lindqvist, office help', 'Keeps everyone going.'], mabel: ['Mabel Okoro, bookkeeper', 'Keeps the books.'], office: ['Your own office', ''], idris: ['Idris Vane, computers', 'Looks after the servers.'], meeting: ['A meeting room', 'With glass walls.'], full: ['The finished trading floor', 'Lamps, pictures and plants.'] };
function cardHTML() {
  const t = A.card && target(A.card); if (!t) return ''; const job = t.kind === 'desk' || t.kind === 'area' ? '' : t.job, s = Sim.steps(S).find(q => q.id === t.id && q.done); let more = s && s.id !== 'desk' ? `<p class="up">Makes room for ${usd(s.room)} of client money.</p>` : '', keys = '';
  if (t.kind === 'me') keys = btn('trade', 'Open the list', 'leaf'); else if (t.id === 'odette' && S.analyst) { more += `<p class="soft">Her pay is ${usd(S.wage)} a month.</p>`; keys = btn('letgo', A.ask ? 'Sure? Tap again' : 'Let Odette go', A.ask ? 'brick' : 'sand'); }
  return `<section class="card" data-key="card" aria-label="${esc(t.name)}"><header><div><h2>${esc(t.kind === 'me' ? 'You' : t.name)}</h2>${job && t.kind !== 'me' ? `<p class="soft">${esc(job)}</p>` : ''}</div>${round('cardprev', 'left', 'Previous person or desk')}${round('cardnext', 'right', 'Next person or desk')}${round('close', 'close', 'Close')}</header><p>${esc(t.doing || '')}</p>${more}${keys ? `<div class="btns">${keys}</div>` : ''}</section>`;
}
function officeHTML() {
  const open = !A.sheet, can = S.phase === 'month' && Sim.steps(S).some(s => s.can) && Sim.paying(S) >= 1, side = `<div id="side">${A.card ? '' : round('mute', Sound.muted ? 'mute' : 'sound', Sound.muted ? 'Sound is off' : 'Sound is on')}${round('zoomin', 'plus', 'Zoom in')}${round('zoomout', 'minus', 'Zoom out')}${round('turnleft', 'turnl', 'Turn left')}${round('turnright', 'turnr', 'Turn right')}${A.card || Cam.auto || A.home ? '' : round('home', 'home', 'Start view')}</div>`;
  return `<div id="pills">${money()}</div>${open ? side : ''}${open ? `<div id="low"><div id="hint">${noteHTML()}</div>${A.card ? cardHTML() : headHTML()}<div id="keys">${S.phase === 'month' ? btn('trade', 'Trade') + btn('grow', 'Grow', can ? 'gold' : 'sand') + btn('next', 'Next month', 'leaf', 'data-hold="skip"') : btn('result', 'See the result', 'leaf')}</div></div>` : ''}`;
}
function titleHTML() {
  const on = saved && saved.S.phase === 'month';
  return `<div class="plate"><h1>Small Cap</h1><p>One headline a month</p></div><div class="tkeys">${on ? btn('primary', `Continue: ${when(saved.S.month)}, <span class="n">${usd(Sim.worth(S))}</span>`, 'leaf big') + btn('fresh', A.erase ? 'Erase this run? Tap again' : 'New firm', A.erase ? 'brick' : 'sand') : btn('primary', 'Open your firm', 'leaf big') + '<p class="pill call">$10,000 and twenty years. Saves itself.</p>'}</div>`;
}
/** For a screen reader and the Tab key: everyone and everything in the office. */
const listHTML = () => `<h2>In the office</h2>${World.targets().map(t => `<button type="button" class="tabto" data-id="go-${t.id}">${esc(t.kind === 'me' ? 'You' : t.name)}${t.job && t.kind !== 'me' ? ', ' + esc(t.job.toLowerCase()) : ''}</button>`).join('')}`;

// ---- Pages
const strip = () => `<div class="strip"><div class="in"><div class="part worth"><b class="n">${usd(S.cash)}</b><span>Cash to spend</span></div><div class="part date"><b class="n">${usd(Sim.worth(S))}</b><span>Firm, ${when(S.month)}</span></div></div></div>`;
const page = (key, head, body, foot) => `<div class="pg" data-key="${key}">${strip()}<div class="in head">${head}</div><div class="scroll" data-scroll="1"><div class="in">${body}</div></div><div class="in foot">${foot}</div></div>`;
const after = () => `<div class="btns">${btn('back', 'Back')}${S.phase === 'month' ? btn('next', 'Next month') : ''}</div>`;
function rowHTML(i) {
  const kind = row_(i), who = (key, name, lines, id) => `<${id ? `button type="button" data-id="${id}"` : 'div'} class="who">${key ? logo(key, 36) : `<span class="hole">${sign('close', 22)}</span>`}<span><b>${esc(name)}</b>${lines.filter(Boolean).map(l => `<i>${l}</i>`).join('')}</span></${id ? 'button' : 'div'}>`;
  if (kind === 'locked') { const s = S.ventures[i - LOCKED]; return s ? `<div class="trow" data-key="r${i}">${who('SHOT', s.name, [`${usd(s.put)} put in, ${when(s.month)}`])}<span class="order none">Locked</span></div>` : ''; }
  if (kind === 'shot') { const o = S.offers[i - SHOT]; if (!o && S.ventures.length) return ''; return `<div class="trow" data-key="r${i}">${who('SHOT', o ? o.name : 'Startup', o ? [esc(o.text), 'Locked 3 to 7 years. Most fail.'] : ['Someone else will ask later.'])}${orderKeys(i)}</div>`; }
  const v = Sim.view(S, i); if (kind === 'closed') return `<div class="trow gone" data-key="r${i}">${who('', v.name, [esc(v.industry)])}<span class="order none">Closed</span></div>`;
  const year = v.year === null ? 'New on the market' : move(v.year, ' in a year'); return `<div class="trow" data-key="r${i}">${who(v.key, v.name, [v.shares ? `${usd(v.value)}${i !== BOND && Math.round(v.gain) ? ' ' + gain(v.gain) : ''}`  : '', i === BOND ? fact(i) : year, i < FUND ? (vw() < 351 ? fact(i).replace('Yearly profit', 'Its profit') : fact(i)) : '', hunch(v)], 'info' + i)}${orderKeys(i)}</div>`;
}
function tradeHTML() { const o = A.order; return page('trade', sizeRow(), `<div class="rows1">${o.map(rowHTML).join('')}</div>`, undoHTML() + after()); }
function detailsHTML() {
  const i = A.sel, v = Sim.view(S, i), off = shut(i), firm = i < FUND && !off, w = pageW(), notes = [];
  if (v.hunch) notes.push(['Odette', `${hunch(v)}. She is right a little more often than not.`]); if (v.story && firm) { const ago = S.month - v.story.month; notes.push([ago < 1 ? 'Heard this month' : `Heard ${months(ago)} ago`, v.story.text]); }
  notes.push(off ? ['Closed', `${v.name} has shut down. Another ${v.industry.toLowerCase()} company may take its place one day.`] : ['What it is', v.about]);
  const head = `<div class="cohead">${logo(v.key, 44)}<div><h2>${esc(v.name)}</h2><p class="soft">${i < FUND ? v.industry : fact(i)}</p></div>${round('prev', 'left', 'Previous', 'flat')}${round('nextco', 'right', 'Next', 'flat')}</div>`;
  const now = off ? '<b class="price">Closed</b><p>Its shares are worth nothing.</p>' : `<b class="price n">$${price(v.p)}</b>` + (i === BOND ? '<p>The price stays the same</p>' : `<p>${move(v.month, ' this month')}</p><p>${v.year === null ? 'New on the market' : move(v.year, ' in a year')}</p>`);
  const pays = firm ? `<div class="pair"><div class="bars"><b>Yearly profit a share</b>${barChart(Math.min(210, Math.round(w * 0.5)) - 24, 112, v)}</div><div class="paper"><p>${v.profit === null ? 'No two yearly reports yet' : `${move(v.profit)} last year`}</p><p class="${v.deep ? 'dn' : ''}">${v.deep ? 'Deep in debt. ' : ''}${v.owes || ''}</p><p>${paysText(v)}</p></div></div>` : i >= FUND ? `<p>${v.lastPaid > 0 ? `${paysText(v)}, and it is put back to work for you.` : 'Pays nothing while you hold it.'}</p>` : '';
  const own = v.shares ? `<div class="own2"><b>You own ${usd(v.value)}</b><b>${i !== BOND || Math.abs(v.gain) >= 1 ? gain(v.gain) : ''}</b></div>` : '';
  return page('details', head, `<div class="now"><div>${now}</div></div><div>${priceChart(w, vh() < 620 ? 120 : 180, i, v)}<div class="ranges" role="group" aria-label="How far back">${RANGES.map((r, k) => `<button type="button" class="tab ${A.range === k ? 'on' : ''}" aria-pressed="${A.range === k}" data-id="range${k}">${r[0]}</button>`).join('')}</div></div>${pays}${notes.map(n => `<div class="paper"><h3>${n[0]}</h3><p>${esc(n[1])}</p></div>`).join('')}`, `${undoHTML()}${A.undo && vh() < 620 ? '' : own}${off ? '' : sizeRow() + `<div class="btns">${orderKeys(i, true)}</div>`}${after()}`);
}

// ---- Sheets: the clock always waits for them
const sheet = (key, title, body, keys, o = {}) => `<section class="sheet ${o.dark ? 'dark' : ''}" data-key="${key}" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1"><h2>${esc(title)}</h2>${o.sub ? `<p class="sub">${o.sub}</p>` : ''}<div class="scroll" data-scroll="1">${body}</div><div class="keys">${keys}</div></section>`;
const rowsOf = l => `<div class="rows">${l.map(r => row(esc(r[0]), r[1], r[2])).join('')}</div>`, onward = (a = '') => `<div class="btns">${a}${btn('primary', 'Go on', 'leaf')}</div>`;
/** What the firm made this month, in four lines that add up to it exactly as printed. */
function monthHTML() {
  const m = S.made, y = S.phase === 'month' && A.year ? btn('lastyear', `Year ${A.year.year} summary`) : ''; if (!m) return sheet('month', 'Your first month', `<p>Your firm holds ${usd(S.cash)} and opened today. What it makes each month will show here.</p>`, `<div class="btns">${btn('primary', 'Done', 'leaf')}</div>`);
  const r = Math.round, t = r(m.total), fees = r(m.fees), costs = r(m.bills + m.grow), tax = r(m.tax), inv = t - fees + costs + tax;
  return sheet('month', 'Made this month', `<p class="total">${gain(t)}</p>${rowsOf([['Investments', gain(inv)], [`Clients pay you`, gain(fees)], ['Rent, pay and office', gain(-costs)], ['Tax and trading fees', gain(-tax)]])}
  ${m.grow > 0 ? `<p class="soft">Includes ${usd(m.grow)} for the new part of the office.</p>` : ''}${m.sold > 0 ? `<p class="soft">There was no cash for the rent, so ${usd(m.sold)} of what you own was sold.</p>` : ''}
  <div class="paper">${rowsOf([['Cash', usd(S.cash)], ['Invested', usd(Sim.invested(S))], ['The firm is worth', usd(Sim.worth(S))]])}</div>`, `<div class="btns">${y}${btn('primary', 'Done', 'leaf')}</div>`);
}
const change = () => Sim.holdings(S).reduce((a, i) => { const q = Sim.view(S, i).value, r = S.prev[i] > 0 ? S.p[i] / S.prev[i] - 1 : 0; return a + q - q / (1 + r); }, 0);
function stopHTML() {
  const e = A.ev; if (e.type === 'crash') { const ch = change(); return sheet('stop', 'Market crash', `<p>${esc(e.text)}.</p>${rowsOf([['Index fund this month', move(e.move)], ['What you own', gain(ch)], ['Your cash', usd(S.cash)]])}<p class="footnote">Nobody knows how long it will last. You can hold on, sell, or buy.</p>`, onward(btn('trade', 'Open the list')), { dark: true }); }
  if (e.type === 'warn') return sheet('stop', 'The firm is in danger', `<p>${esc(e.text)}</p>${rowsOf([['The firm is worth', usd(Sim.worth(S))], ['It must stay above', usd(tune.floor_worth)]])}`, onward(), { dark: true });
  const g = Sim.goalNext(S); return sheet('stop', `Goal reached: ${round$(e.amount)}`, `<p>The firm is worth ${round$(e.amount)}. A plaque goes up on the wall.</p>${rowsOf([['It took', S.month < 24 ? months(S.month) : `${Math.floor(S.month / 12)} years`], ['Next goal', g ? round$(g.target) : 'None left']])}`, onward());
}
const bestWorst = R => [[R.best ? `Best: ${R.best.name}` : 'Best: nothing gained', R.best ? gain(R.best.gain) : ''], [R.worst ? `Worst: ${R.worst.name}` : 'Worst: nothing lost', R.worst ? gain(R.worst.gain) : '']];
/** One summary a year. A crash or a goal of the same month is told here, so nothing else pops up. */
function yearHTML() {
  const R = A.year, w = Math.min(vw() - 16, 480) - (vw() < 351 ? 24 : 32), g = goalPart(), also = A.also.map(e => e.type === 'crash' ? `<p class="flag bad">Market crash: ${esc(e.text)}. The index fund fell ${size(e.move)} this month.</p>` : e.type === 'goal' ? `<p class="flag">Goal reached: the firm is worth ${round$(e.amount)}!</p>` : `<p class="flag bad">${esc(e.text)}</p>`).join('');
  return sheet('year', `Year ${R.year}`, `${also}<p class="total">${gain(R.worth - R.worthFrom)}<span>${usd(R.worthFrom)} to ${usd(R.worth)}</span></p><div class="duo"><div><span>Your investing</span><b>${move(R.you)}</b></div><div><span>Index fund</span><b>${move(R.fund)}</b></div></div>${rowsOf(bestWorst(R))}${R.why.slice(0, 1).map(s => `<p>${esc(s)}</p>`).join('')}
  <div><p class="cap two"><span>What the firm is worth</span><b>${g ? `${Math.round(g.f * 100)}% of the way to ${g.t}` : 'All goals met'}</b></p>${worthChart(w, 130)}</div><div><p class="cap">Your investing against the index fund</p>${versusChart(w, 130)}</div>${rowsOf([['Clients paid you', gain(R.fees)], ['Rent and pay', gain(-(R.bills - (R.grow || 0)))], ...(R.grow ? [['Growing the office', gain(-R.grow)]] : []), ['Tax and trading fees', gain(-R.tax - R.trading)]])}`, onward());
}
function growHTML() {
  const all = Sim.steps(S), open = all.filter(s => !s.done), done = all.filter(s => s.done).length, room = Sim.clientRoom(S), full = S.clients > room * 0.95;
  const one = s => { const [name, what] = STEP_NAME[s.id]; return `<div class="paper step ${s.open ? '' : 'shut'}" data-key="${s.id}"><div><h3>${name}</h3><p>${what ? what + ' ' : ''}Room for ${usd(s.room)} more client money, worth up to ${usd(s.earns)} a month.${s.id === 'odette' ? ` Pay: ${usd(S.wage)} a month.` : ''}</p></div>${s.open ? btn('step-' + s.id, s.can ? `${s.id in { odette: 1, bram: 1, posy: 1, mabel: 1, idris: 1 } ? 'Hire' : 'Build'} for ${usd(s.price)}` : `Needs ${usd(s.price)} cash`, s.can ? 'leaf' : 'off') : `<p class="soft">Opens when the firm is worth ${usd(s.at)}</p>`}</div>`; };
  return sheet('grow', 'Grow the office', `<div class="paper">${rowsOf([['Client money', `${usd(S.clients)} of ${usd(room)}`], ['Clients pay you a month', gain(Sim.feeNow(S))], ['Rent and pay a month', gain(-Sim.billsNow(S))]])}${Sim.paying(S) < 1 ? `<p class="flag">Clients pay in full once ${pct0(tune.client_half)} of your money is invested. Now it is ${pct0(Sim.invested(S) / Sim.worth(S))}, so they pay ${pct0(Sim.paying(S))} of the full fee.</p>` : ''}<p class="soft">${Sim.paying(S) < 1 && !full && S.month <= 12 ? '' : full ? 'You are full. More room brings more clients.' : S.month > 12 && yearly(S.youLog, Math.min(tune.client_look, S.month)) < yearly(S.fundLog, Math.min(tune.client_look, S.month)) - tune.client_near ? 'Some clients are leaving, because the index fund did better than you.' : 'There is still room to fill. Clients come while you keep up with the index fund.'}</p></div>${open.sort((a, b) => b.open - a.open || a.at - b.at || a.price - b.price).map(one).join('')}${done ? `<p class="soft mid">${done} of ${all.length} parts of the office are in place.</p>` : ''}`, `<div class="btns">${btn('primary', 'Done')}</div>`);
}
function endHTML() {
  const done = S.phase === 'done', n = S.month, y = yearly(S.youLog), f = yearly(S.fundLog), rows = [done ? ['You leave with', usd(Sim.worth(S))] : ['Time in business', n < 24 ? months(n) : `${Math.floor(n / 12)} years`], ['Best ever worth', usd(S.best)]];
  if (n >= 12) rows.push(['Your investing, on average', move(y, ' a year')], ['Index fund', move(f, ' a year')]); rows.push(['Goals reached', S.goals.filter(Boolean).length + ' of 4']);
  return sheet('end', done ? 'Twenty years' : 'The end', `<p>${done ? `You ran a small firm for twenty years. ${y >= f ? 'You did better than the index fund, which few people do.' : 'The index fund did better, as it often does.'}` : S.why === 'bills' ? 'The rent was due, the cash was gone, and there was nothing left to sell.' : `The firm was worth less than ${usd(tune.floor_worth)} for a whole year, so it had to close.`}</p>${rowsOf(rows)}${n > 1 ? worthChart(Math.min(vw() - 16, 480) - (vw() < 351 ? 24 : 32), 130) : ''}`, `<div class="btns">${btn('look', 'Look around')}${btn('primary', 'New firm', 'leaf')}</div>`, { dark: true });
}
const PAGES = { trade: tradeHTML, details: detailsHTML }, SHEETS = { stop: stopHTML, year: yearHTML, end: endHTML, month: monthHTML, grow: growHTML };
