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
const part = (n, i) => n < 0.1 ? 'a sliver' : pieces(n) + (i === BOND ? ' bond' : ' share') + (pieces(n) === '1' ? '' : 's');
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
  const widths = {}; const wide = (s, px, bold) => { const k = px + (bold ? 'b' : '') + s; if (widths[k] === undefined) { pen.font = `${bold ? 700 : 400} ${px}px ${FONT}`; widths[k] = pen.measureText(s).width; } return widths[k]; };
  return { $, put, wide };
})();
const btn = (id, label, look = 'sand', more = '') => `<button type="button" class="btn ${look}" data-id="${id}"${look === 'off' ? ' aria-disabled="true"' : ''} ${more}>${label}</button>`;
const round = (id, icon, name, cls = '') => `<button type="button" class="round ${cls}" data-id="${id}" aria-label="${name}">${sign(icon)}</button>`;
const row = (a, b, cls = '') => `<div class="row ${cls}"><span>${a}</span><b class="n">${b}</b></div>`;
const vw = () => document.documentElement.clientWidth, vh = () => document.documentElement.clientHeight, flat = () => vh() <= 430 && vw() > vh(), big = () => document.documentElement.classList.contains('large');
/** Inside width of a page, a page's row and a sheet, for the charts: the same numbers as --edge, --pad and --wide in style.css. */
const pageW = () => { const n = vw() < 360, w = Math.min(vw() - (n ? 0 : 12), flat() ? 780 : 640) - (n ? 20 : 24); return flat() && !big() ? w - 312 : w; }, sheetW = () => Math.min(vw() - 16, 480) - (vw() < 351 ? 24 : 32);

// ---- Charts: clean lines at the screen's own sharpness
const T = (s, x, y, c, at = 'start', w = 500) => `<text x="${x}" y="${y}" fill="${LOOK.C[c]}" text-anchor="${at}" font-weight="${w}" stroke="${LOOK.C.ink}" stroke-width="4" paint-order="stroke" stroke-linejoin="round">${s}</text>`;
function line(d, X, Y, c, base) {
  const n = d.length, pts = d.map((p, k) => `${X(k).toFixed(1)} ${Y(p).toFixed(1)}`), path = 'M' + pts.join('L');
  return (base === undefined ? '' : `<path d="${path}L${X(n - 1).toFixed(1)} ${base}L${X(0).toFixed(1)} ${base}Z" fill="url(#under-${c})"/>`) + `<path d="${path}" fill="none" stroke="${LOOK.C[c]}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
}
const under = ['mint', 'coral', 'gold'].map(c => `<linearGradient id="under-${c}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${LOOK.C[c]}" stop-opacity=".38"/><stop offset="1" stop-color="${LOOK.C[c]}" stop-opacity="0"/></linearGradient>`).join('');
const box = (w, h, inside, name) => `<svg class="chart" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(name)}"><defs>${under}</defs><rect class="well" width="${w}" height="${h}" rx="16" fill="${LOOK.C.ink}"/>${[1, 2, 3].map(k => `<path d="M10 ${Math.round(h * k / 4) + 0.5}H${w - 10}" stroke="${LOOK.C.slate}" opacity=".45"/>`).join('')}${inside}</svg>`;
const RANGES = [['1 year', 12], ['5 years', 60], ['All', 1e4]];
/** One price over time: the line, its high and low, what you paid, and where you came in. */
function priceChart(w, h, i, v, range = A.range) {
  const [name, n] = RANGES[range]; let d = v.hist; if (shut(i)) d = d.slice(0, d.length - Math.max(0, d.length - d.findIndex(p => !(p > 0)) - 1)); d = d.slice(-n - 1); if (d.length < 2) d = [d[0] || 0, d[0] || 0];
  let lo = Math.min(...d), hi = Math.max(...d); const avg = v.shares ? v.put / v.shares : 0, span = Math.max(hi - lo, hi * 0.02), near = avg && i !== BOND && avg > lo - span * 0.6 && avg < hi + span * 0.6, top = hi, low = lo; if (near) { lo = Math.min(lo, avg); hi = Math.max(hi, avg); }
  const pad = Math.max((hi - lo) * 0.06, hi * 0.01, 1e-6); lo -= pad; hi += pad; const X = k => 12 + k / (d.length - 1) * (w - 26), Y = p => h - 26 - (p - lo) / (hi - lo) * (h - 54), up = d[d.length - 1] >= d[0], c = up ? 'mint' : 'coral'; let s = '';
  s += line(d, X, Y, c, h - 8); const s0 = d.length - 1 - S.month; if (s0 > 2 && s0 < d.length - 1 && !shut(i)) { const x = X(s0).toFixed(1); s += `<path d="M${x} 26V${h - 24}" stroke="${LOOK.C.mist}" stroke-width="1.5" stroke-dasharray="1 5" stroke-linecap="round"/>` + T('You came in', Math.max(i === BOND ? 46 : UI.wide('Low ' + price(low), 13) + 64, Math.min(w - 46, x)), h - 8, 'mist', 'middle'); }
  if (near) { const y = Y(avg); s += `<path d="M12 ${y.toFixed(1)}H${w - 14}" stroke="${LOOK.C.gold}" stroke-width="2" stroke-dasharray="0.1 6" stroke-linecap="round"/>` + T('Paid', w - 12, y > 48 ? y - 7 : y + 17, 'gold', 'end', 600); }
  s += `<circle cx="${X(d.length - 1).toFixed(1)}" cy="${Y(d[d.length - 1]).toFixed(1)}" r="4" fill="${LOOK.C.paper}"/>`;
  if (i !== BOND) s += T('High ' + price(top), 12, 19, 'mist') + T('Low ' + price(low), 12, h - 8, 'mist') + (d[0] > 0 ? T(`${mark(up ? 1 : -1)} ${pct(d[d.length - 1] / d[0] - 1)}`, w - 12, 19, c, 'end', 600) : '');
  return box(w, h, s, `Price of ${v.name}, ${name}. High ${price(top)}, low ${price(low)}.`);
}
/** The last twelve months as one small line, for a row. */
function spark(v, w = 46, h = 20) {
  const d = v.hist.slice(-13).filter(p => p > 0); if (d.length < 2) d.push(d[0] || 1); const lo = Math.min(...d), hi = Math.max(...d), flat = hi - lo < hi * 1e-6, X = k => 2 + k / (d.length - 1) * (w - 7), Y = p => flat ? h / 2 : h - 3 - (p - lo) / (hi - lo) * (h - 6), c = LOOK.C[flat ? 'sky' : d[d.length - 1] >= d[0] ? 'mint' : 'coral'], z = d.length - 1;
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="M${d.map((p, k) => `${X(k).toFixed(1)} ${Y(p).toFixed(1)}`).join('L')}" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(z).toFixed(1)}" cy="${Y(d[z]).toFixed(1)}" r="2.6" fill="${c}"/></svg>`;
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
/** A heading above the first row of each kind, also fixed when the list opens. */
function listHeads(order) {
  const own = new Set(Sim.holdings(S)), kind = i => own.has(i) ? 'What you own' : i >= SHOT ? 'Startups' : shut(i) ? 'Closed' : i >= FUND ? 'Fund, bonds and gold' : 'Companies', heads = {}; let last = '';
  for (const i of order) { const k = kind(i); if (k !== last) heads[i] = last = k; } return heads;
}
/** The Buy and Sell keys of anything, with the exact dollars on them. big: in a row of their own. */
function orderKeys(i, big) {
  const kind = row_(i), d = kind === 'open' || kind === 'shot' ? Sim.buyAmount(S, i, A.size) : 0, q = kind === 'open' ? Sim.sellPart(S, i, A.size) : 0, get = q ? Sim.quoteSell(S, i, q).get : 0, two = (a, b) => `<b>${a}</b><span class="n">${b}</span>`, cls = big ? ' tall' : ' order';
  const why = kind === 'shot' ? (!S.offers[i - SHOT] ? 'You are in' : S.cash < 1 ? 'No cash' : 'Enough') : kind === 'closed' ? 'Closed' : 'No cash';
  return btn('buy' + i, d >= 1 ? two(big && i < SHOT ? `Buy ${short(S, i)}` : 'Buy', usd(d)) : why, (d >= 1 ? 'leaf' : 'off') + cls, d >= 1 ? `aria-label="Buy ${usd(d)} of ${esc(nameOf(i))}"` : '') + (q ? btn('sell' + i, two(q === 1 && A.size < 3 ? 'Sell all' : 'Sell', usd(get)), 'brick' + cls, `aria-label="Sell ${esc(nameOf(i))}, you get ${usd(get)}"`) : !big ? `<span class="order none ${kind === 'open' ? 'slot' : ''}">${kind === 'open' ? '<b>Sell</b><span>none</span>' : ''}</span>` : kind !== 'open' ? '' : btn('sell' + i, two('Sell', 'You own none'), 'off tall'));
}
const nameOf = i => i >= LOCKED ? S.ventures[i - LOCKED].name : i >= SHOT ? (S.offers[i - SHOT] || { name: 'This startup' }).name : Sim.view(S, i).name;
const sizeRow = () => `<div class="sizes" role="group" aria-label="How much each tap trades"><i class="thumb" style="transform:translateX(${A.size * 100}%)"></i>${Sim.SIZES.map(([s], k) => `<button type="button" class="tab ${A.size === k ? 'on' : ''}" aria-pressed="${A.size === k}" data-id="size${k}"><b>${s}</b><span class="n">${k < 3 ? usd(Sim.slice(S, k)) : 'you can'}</span></button>`).join('')}</div>`;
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
  const small = v && v.shares ? `You own ${usd(v.value)} ${Math.round(v.made) ? gain(v.made) : ''}` : '';
  return `<section class="head1 ${A.hold ? 'hold' : ''} ${i === null ? '' : hit(i)}" data-key="head" aria-label="This month's headline"><button type="button" class="story" data-id="story">${logo(key, 44)}<span class="says says${S.month % 2}"><b>${h.type === 'news' ? 'Rumor: ' : ''}${esc(h.text)}</b>${line ? `<i>${line}</i>` : ''}${more ? `<i>${more}</i>` : ''}${tip ? `<i>${tip}</i>` : ''}${small ? `<i>${small}</i>` : ''}</span>${i !== null && i < SHOT ? `<span class="more">${sign('right', 18)}</span>` : ''}</button>${i !== null ? `<div class="btns wake${S.month % 2}" style="animation-duration:${tune.tap_guard}s">${orderKeys(i, true)}</div>` : ''}</section>`;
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
  return `<div id="pills">${money()}</div>${open ? side : ''}${open ? `<div id="low"><div id="hint">${noteHTML()}</div>${A.card ? cardHTML() : headHTML()}<div id="keys">${S.phase === 'month' ? btn('trade', 'Trade') + btn('grow', 'Grow', can ? 'sand can' : 'sand') + btn('next', 'Next month', 'gold', 'data-hold="skip"') : btn('result', 'See the result', 'gold')}</div></div>` : ''}`;
}
function titleHTML() {
  const on = saved && saved.S.phase === 'month';
  return `<div class="plate"><h1>Small Cap</h1><p>One headline a month</p></div><div class="tkeys">${on ? btn('primary', `Continue: ${when(saved.S.month)}, <span class="n">${usd(Sim.worth(S))}</span>`, 'gold big') + btn('fresh', A.erase ? 'Erase this run? Tap again' : 'New firm', A.erase ? 'brick' : 'sand') : btn('primary', 'Open your firm', 'gold big') + '<p class="pill call">$10,000 and twenty years. Saves itself.</p>'}</div>`;
}
/** For a screen reader and the Tab key: everyone and everything in the office. */
const listHTML = () => `<h2>In the office</h2>${World.targets().map(t => `<button type="button" class="tabto" data-id="go-${t.id}">${esc(t.kind === 'me' ? 'You' : t.name)}${t.job && t.kind !== 'me' ? ', ' + esc(t.job.toLowerCase()) : ''}</button>`).join('')}`;

// ---- Words that can be tapped. One sentence on what each means, then the numbers behind it here. Only what is and what was, never what comes.
/** Which row or card just traded: a class that changes with every trade, so its answer plays again. */
const hit = i => A.hit && A.hit.i === i ? 'hit' + A.hit.k % 2 : '';
const owedText = m => m < 1 ? 'Almost nothing' : m < 18 ? `${months(m)} of profit` : `${m / 12} ${m === 12 ? 'year' : 'years'} of profit`, yearsText = y => y > 1000 ? 'Over 1,000 years' : y < 1.5 ? 'About 1 year' : `About ${Math.round(y)} years`;
const share$ = p => '$' + price(p), partText = v => v > 0 && v < 0.005 ? 'Under 1%' : pct0(v);
const nextBuy = i => { const d = Sim.buyAmount(S, i, A.size), q = d >= 1 && i < SHOT ? Sim.quoteBuy(S, i, d) : null; return q && q.shares ? q : null; };
/** Where the firm's money is, biggest use first within a fixed order of colors. */
function mix() {
  const w = Math.max(1, Sim.worth(S)), at = i => Sim.view(S, i).value, firms = Sim.holdings(S).filter(i => i < FUND).reduce((a, i) => a + at(i), 0);
  return [['Companies', firms, 'sky'], ['Index fund', at(FUND), 'leaf'], ['Bonds', at(BOND), 'mist'], ['Gold', at(GOLD), 'gold'], ['Startups', S.ventures.reduce((a, q) => a + q.put, 0), 'orange']].map(([n, v, c]) => ({ n, f: v / w, c }));
}
const TERMS = {
  cash: () => ['Money that is not invested, ready for your next buy or for the rent.', `It earns ${rate(tune.cash_rate)} a year while it waits.`],
  worth: () => ['Everything the firm owns: its cash and what its investments are worth now.', `${usd(S.cash)} in cash and ${usd(Sim.invested(S))} invested.`],
  invested: () => ['The part of the firm that is in shares, funds, bonds, gold and startups instead of cash.', [...mix().filter(q => q.f > 0), { n: 'Cash', f: S.cash / Math.max(1, Sim.worth(S)), c: 'off' }].map(q => `<span class="key ${q.c}">${q.n} ${partText(q.f)}</span>`).join(' ')],
  range: (i, v, f) => [`The highest and lowest price ${f.whole ? 'of the last twelve months' : 'since it came to the market'}.`, f.high > f.low ? `At ${share$(v.p)} it is ${size(1 - v.p / f.high)} under its high and ${size(v.p / f.low - 1)} over its low.` : 'There is only one price so far.'],
  pe: (i, v, f) => ['How many years of its last reported profit you pay for. Investors call this P/E.', f.years === null ? 'It has not reported a full year yet.' : `${share$(v.p)} a share, against ${share$(f.eps)} of profit a share in its last yearly report.`],
  profit: () => ['How much more or less it earned in its last reported year than in the year before.', `Reports come out ${months(tune.report_late)} late, and some are corrected a year on.`],
  dividend: (i, v) => [i === FUND ? 'Cash the companies in the fund pay their owners every three months.' : 'Cash a company pays its owners every three months.', v.lastPaid > 0 ? `After ${pct0(tune.tax_dividend)} tax, yours buys more of the same by itself.` : i === GOLD ? 'Gold is a metal, so it has no profit to share.' : 'It paid nothing the last time.'],
  interest: () => ['What a borrower pays you for lending it money.', `Real bond prices move a little. Here they stay put. The city pays every month. After ${pct0(tune.tax_dividend)} tax, it buys you more bonds.`],
  debt: () => ['What the company has borrowed, counted in its own profit.', 'This figure is half a year old.'],
  avg: (i, v) => ['Your own money in it, with fees, divided by how many you hold. Dividends that bought you more bring it down.', `You hold ${part(v.shares, i)}. One costs ${share$(v.p)} now.`],
  gain: (i, v) => ['What it is worth now, less your own money in it. Dividends that bought you more count as profit.', `Selling all of it now would bring you ${usd(Sim.quoteSell(S, i, 1).get)}${i === BOND ? '' : ', after the fee and tax'}.`],
  part: (i, v) => ['How much of the whole firm is in this one thing.', `${usd(v ? v.value : S.ventures[i - LOCKED].put)} of ${usd(Sim.worth(S))}.`],
  next: i => { const q = nextBuy(i); return ['What leaves your cash when you tap Buy, with the trading fee in it.', q ? `${usd(q.cost - q.fee)} buys ${part(q.shares, i)}. ${q.fee ? `The fee is ${fee(q.fee)}, ${rate(tune.trade_fee)} of the order.` : 'Bonds have no fee.'}` : 'There is no cash to buy with.']; },
  locked: () => ['Money you cannot take back until the startup succeeds or fails.', 'It takes 3 to 7 years. Most fail and pay nothing.'],
  most: () => ['The most the firm may put into one startup.', `${pct0(tune.shot_cap)} of the firm in one, and ${pct0(tune.shot_all)} in all of them.`],
};
const HEADS = ['cash', 'worth', 'invested'];
function explain(key, i) {
  const [what, here] = i === undefined ? TERMS[key]() : i >= SHOT ? TERMS[key](i) : TERMS[key](i, Sim.view(S, i), Sim.facts(S, i));
  return `<div class="explain" data-key="x-${key}" role="status"><p>${what}</p><p class="here">${here}</p></div>`;
}
/** Figures in a grid. A tap on one explains it right under its own row. Each is [term, name, value, wide]. */
function tiles(list, i, w) {
  const cols = big() ? 1 : w > 520 ? 3 : 2; let line = [], out = ''; const end = () => { if (line.length && line.length < cols && !line[0][2]) line[line.length - 1][1] = line[line.length - 1][1].replace('<button ', `<button style="grid-column:span ${cols - line.length + 1}" `); out += line.map(t => t[1]).join('') + (line.some(t => t[0] === A.term) ? explain(A.term, i) : ''); line = []; };
  for (const [key, name, value, wide] of list) { if (wide) end(); line.push([key, `<button type="button" class="tile ${wide ? 'wide' : ''} ${A.term === key ? 'on' : ''}" data-id="term-${key}" data-key="t-${key}" aria-expanded="${A.term === key}"><span class="term">${name}</span>${value}</button>`, wide]); if (wide || line.length === cols) end(); }
  end(); return `<div class="tiles c${cols}">${out}</div>`;
}
/** Every figure known about something, for its open row and for its page. */
function figures(i, v) {
  const f = Sim.facts(S, i), firm = i < FUND, L = [], b = (t, more = '') => `<b class="n">${t}</b>${more ? `<i class="n">${more}</i>` : ''}`, q = nextBuy(i);
  if (i !== BOND) L.push(['range', f.whole ? "The year's low and high" : 'Low and high so far', `<span class="rng"><b class="n">${share$(f.low)}</b><i class="track"><i style="left:${f.high > f.low ? Math.round((v.p - f.low) / (f.high - f.low) * 100) : 50}%"></i></i><b class="n">${share$(f.high)}</b></span>`, true]);
  if (firm) L.push(['pe', 'Price against profit', b(f.years === null ? 'No report yet' : yearsText(f.years))], ['profit', 'Yearly profit', b(v.profit === null ? 'Too new to compare' : move(v.profit))]);
  L.push(i === BOND ? ['interest', 'Interest', b(`${rate(v.pays)} a year`)] : ['dividend', 'Dividend', b(v.pays >= 0.005 ? `${rate(v.pays)} a year` : v.lastPaid > 0 ? 'Very little' : 'Pays nothing')]);
  if (firm) L.push(['debt', 'Debt', b(v.deep ? `<span class="dn">Deep in debt</span>` : f.owedMonths === null ? 'Not reported yet' : owedText(f.owedMonths), v.deep ? owedText(f.owedMonths) : '')]);
  if (v.shares) L.push(['avg', 'You paid on average', b(share$(f.paid) + (i === BOND ? ' a bond' : ' a share'))], ['gain', 'Your profit or loss', b(gain(v.made), !Math.round(v.made) || !(v.put > 0) ? '' : move(v.made / v.put))], ['part', 'Part of your firm', b(partText(f.part))]);
  L.push(['next', 'Your next Buy', b(q ? usd(q.cost) : 'No cash', q ? q.fee ? `with ${fee(q.fee)} fee` : 'no fee' : ''), true]); return L;
}

// ---- Pages: one dark glass panel over the resting office
const fig = (key, name, value, cls = '') => `<button type="button" class="fig ${cls} ${A.term === key ? 'on' : ''}" data-id="term-${key}" aria-expanded="${A.term === key}"><span class="term">${name}</span>${value}</button>`;
/** The firm's money: cash, worth, how much is invested, and a bar of where it is. */
function hero(full) {
  const h = A.hit, m = mix(), inn = Sim.invested(S) / Math.max(1, Sim.worth(S)); let x = 0;
  return `<div class="hero ${full ? 'full' : ''}"><div class="figs">${fig('cash', 'Cash to spend', `<span class="amt"><b class="n ${h ? 'tick' + h.k % 2 : ''}">${usd(S.cash)}</b>${h ? `<i class="fly fly${h.k % 2} n" aria-hidden="true">${signed(h.by)}</i>` : ''}</span>`, 'cash')}${fig('worth', `Firm, year ${Math.min(tune.run_months / 12, Math.floor(S.month / 12) + 1)}`, `<b class="n">${usd(Sim.worth(S))}</b>`)}${fig('invested', 'Invested', `<b class="n">${partText(inn)}</b>`)}</div>
  ${full ? `<div class="mix" aria-hidden="true">${m.map(q => { const s = `<i class="${q.c}" style="transform:translateX(${(x * 100).toFixed(2)}%) scaleX(${q.f.toFixed(4)})"></i>`; x += q.f; return s; }).join('')}</div>` : ''}${HEADS.includes(A.term) ? explain(A.term) : ''}</div>`;
}
const page = (key, head, body, foot) => `<div class="pg ${key}" data-key="${key}"><div class="top">${hero(key === 'trade')}<div class="head">${head}</div></div><div class="scroll" data-scroll="1"><div class="in">${body}</div></div><div class="foot">${foot}</div></div>`;
const after = () => `<div class="btns">${btn('back', 'Back')}${S.phase === 'month' ? btn('next', 'Next month', 'gold') : ''}</div>`;
/** What a row shows when it is open. */
function foldHTML(i) {
  const kind = row_(i), w = pageW() - 16, s = kind === 'locked' && S.ventures[i - LOCKED], o = kind === 'shot' && S.offers[i - SHOT], b = t => `<b class="n">${t}</b>`;
  if (kind !== 'open') return `<div class="fold" data-key="f${i}">${tiles(s ? [['locked', 'Locked', b(S.month - s.month < 1 ? 'Since this month' : `For ${months(S.month - s.month)} so far`)], ['part', 'Part of your firm', b(partText(s.put / Math.max(1, Sim.worth(S))))]] : [['locked', 'Locked', b('3 to 7 years')], ['most', 'Most you can put in', b(usd(Sim.maxVenture(S)))]], i, w)}</div>`;
  const v = Sim.view(S, i); return `<div class="fold" data-key="f${i}"><p><b class="n each">${share$(v.p)}</b> a ${i === BOND ? 'bond' : 'share'}${i === BOND ? '' : `, ${move(v.month, ' this month')}`}</p><p>${esc(v.about)}</p>${i === BOND ? '' : priceChart(w, 124, i, v, 0)}${tiles(figures(i, v), i, w)}${btn('full' + i, `All about ${esc(short(S, i))}${sign('right', 18)}`, 'sand')}</div>`;
}
function rowHTML(i, k) {
  const kind = row_(i), open = A.open === i && kind !== 'closed', v = kind === 'open' || kind === 'closed' ? Sim.view(S, i) : null, own = !!(v && v.shares) || kind === 'locked';
  const show = (key, name, lines, keys) => { const inside = `${key ? logo(key, 40) : `<span class="hole">${sign('close', 22)}</span>`}<span class="txt"><b>${esc(name)}</b>${lines.filter(Boolean).map((l, n) => `<i${n ? '' : ' class="l1"'}>${n || kind === 'closed' ? l : `<span>${l}</span><span class="turn">${sign('right', 14)}</span>`}</i>`).join('')}</span>`;
    return `<div class="trow ${own ? 'own' : ''} ${open ? 'open' : ''} ${kind === 'closed' ? 'gone' : ''} ${hit(i)}" data-key="r${i}" style="--k:${Math.min(k, look.row_most)}"><div class="tline">${kind === 'closed' ? `<div class="who">${inside}</div>` : `<button type="button" data-id="info${i}" class="who" aria-expanded="${open}">${inside}</button>`}${keys}</div>${open ? foldHTML(i) : ''}</div>`; };
  if (kind === 'locked') { const s = S.ventures[i - LOCKED]; return s ? show('SHOT', s.name, [`${usd(s.put)} put in`, when(s.month)], '<span class="order none">Locked</span>') : ''; }
  if (kind === 'shot') { const o = S.offers[i - SHOT]; if (!o && S.ventures.length) return ''; return show('SHOT', o ? o.name : 'Startup', o ? [esc(o.text), 'Most fail'] : ['Someone else will ask later'], orderKeys(i)); }
  if (kind === 'closed') return show('', v.name, [esc(v.industry)], '<span class="order none">Closed</span>');
  return show(v.key, v.name, [`${spark(v)}${i === BOND ? `Pays ${rate(v.pays)}` : v.year === null ? 'New' : move(v.year)}`, v.shares ? `<strong class="n">${usd(v.value)}</strong>${Math.round(v.made) ? ' ' + gain(v.made) : ''}` : i >= FUND ? { [FUND]: '500 companies', [GOLD]: 'Pays nothing', [BOND]: 'Price stays put' }[i] : v.deep ? '<span class="dn">Deep in debt</span>' : v.profit === null ? 'No profit to compare' : `Profit ${move(v.profit)}`, v.hunch ? `Odette: looks ${v.hunch === 'up' ? 'stronger' : 'weaker'}` : ''], orderKeys(i));
}
function tradeHTML() {
  let first = true; return page('trade', sizeRow(), `<div class="rows1">${A.order.map((i, k) => { const t = A.heads[i], side = t === 'Startups' || t === 'Closed' ? '' : first ? 'Price over a year' : ''; if (t) first = false; return (t ? `<div class="sect" data-key="h${i}" style="--k:${Math.min(k, look.row_most)}"><h2>${t}</h2><span>${side}</span></div>` : '') + rowHTML(i, k); }).join('')}</div>`, undoHTML() + after());
}
function detailsHTML() {
  const i = A.sel, v = Sim.view(S, i), off = shut(i), firm = i < FUND && !off, w = pageW(), notes = [];
  if (v.hunch) notes.push(['Odette', `Odette thinks it looks ${v.hunch === 'up' ? 'stronger' : 'weaker'}. She is right a little more often than not.`]); if (v.story && firm) { const ago = S.month - v.story.month; notes.push([ago < 1 ? 'Heard this month' : `Heard ${months(ago)} ago`, v.story.text]); }
  notes.push(off ? ['Closed', `${v.name} has shut down. Another ${v.industry.toLowerCase()} company may take its place one day.`] : ['What it is', v.about]);
  const head = `<div class="cohead">${logo(v.key, 44)}<div><h2>${esc(v.name)}</h2><p class="soft">${i < FUND ? v.industry : fact(i)}</p></div>${round('prev', 'left', 'Previous', 'flat')}${round('nextco', 'right', 'Next', 'flat')}</div>`;
  const now = off ? '<div><b class="price">Closed</b><p>Its shares are worth nothing.</p></div>' : `<div><b class="price n">$${price(v.p)}</b>${v.shares ? `<p class="mine">You own <b>${usd(v.value)}</b></p>` : '<p class="soft">Price of one share</p>'}</div><div class="chips">${i === BOND ? '<p class="chip">The price stays the same</p>' : `<p class="chip">${move(v.month, ' this month')}</p><p class="chip">${v.year === null ? 'New on the market' : move(v.year, ' in a year')}</p>`}</div>`;
  return page('details', head, `<div class="now">${now}</div><div data-key="chart">${priceChart(w, vh() < 620 ? 130 : 190, i, v)}<div class="ranges" role="group" aria-label="How far back"><i class="thumb" style="transform:translateX(${A.range * 100}%)"></i>${RANGES.map((r, k) => `<button type="button" class="tab ${A.range === k ? 'on' : ''}" aria-pressed="${A.range === k}" data-id="range${k}">${r[0]}</button>`).join('')}</div></div>${off ? '' : tiles(figures(i, v), i, w)}
  ${firm ? `<div class="paper bars" data-key="bars"><h3>Profit a share, by year</h3>${barChart(w - 28, 116, v)}</div>` : ''}${notes.map(n => `<div class="paper" data-key="n-${n[0]}"><h3>${n[0]}</h3><p>${esc(n[1])}</p></div>`).join('')}`, `${undoHTML()}${off ? '' : sizeRow() + `<div class="btns ${hit(i)}">${orderKeys(i, true)}</div>`}${after()}`);
}

// ---- Sheets: the clock always waits for them
const sheet = (key, title, body, keys, o = {}) => `<section class="sheet ${o.dark ? 'dark' : ''}" data-key="${key}" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1"><h2>${esc(title)}</h2>${o.sub ? `<p class="sub">${o.sub}</p>` : ''}<div class="scroll" data-scroll="1">${body}</div><div class="keys">${keys}</div></section>`;
const rowsOf = l => `<div class="rows">${l.map(r => row(esc(r[0]), r[1], r[2])).join('')}</div>`, onward = (a = '') => `<div class="btns">${a}${btn('primary', 'Go on', 'gold')}</div>`;
/** What the firm made this month, in four lines that add up to it exactly as printed. */
function monthHTML() {
  const m = S.made, y = S.phase === 'month' && A.year ? btn('lastyear', `Year ${A.year.year} summary`) : ''; if (!m) return sheet('month', 'Your first month', `<p>Your firm holds ${usd(S.cash)} and opened today. What it makes each month will show here.</p>`, `<div class="btns">${btn('primary', 'Done', 'gold')}</div>`);
  const r = Math.round, t = r(m.total), fees = r(m.fees), costs = r(m.bills + m.grow), tax = r(m.tax), inv = t - fees + costs + tax;
  return sheet('month', 'Made this month', `<p class="total">${gain(t)}</p>${rowsOf([['Investments', gain(inv)], [`Clients pay you`, gain(fees)], ['Rent, pay and office', gain(-costs)], ['Tax and trading fees', gain(-tax)]])}
  ${m.grow > 0 ? `<p class="soft">Includes ${usd(m.grow)} for the new part of the office.</p>` : ''}${m.sold > 0 ? `<p class="soft">There was no cash for the rent, so ${usd(m.sold)} of what you own was sold.</p>` : ''}
  <div class="paper">${rowsOf([['Cash', usd(S.cash)], ['Invested', usd(Sim.invested(S))], ['The firm is worth', usd(Sim.worth(S))]])}</div>`, `<div class="btns">${y}${btn('primary', 'Done', 'gold')}</div>`);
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
  const R = A.year, w = sheetW(), g = goalPart(), also = A.also.map(e => e.type === 'crash' ? `<p class="flag bad">Market crash: ${esc(e.text)}. The index fund fell ${size(e.move)} this month.</p>` : e.type === 'goal' ? `<p class="flag">Goal reached: the firm is worth ${round$(e.amount)}!</p>` : `<p class="flag bad">${esc(e.text)}</p>`).join('');
  return sheet('year', `Year ${R.year}`, `${also}<p class="total">${gain(R.worth - R.worthFrom)}<span>${usd(R.worthFrom)} to ${usd(R.worth)}</span></p><div class="duo"><div><span>Your investing</span><b>${move(R.you)}</b></div><div><span>Index fund</span><b>${move(R.fund)}</b></div></div>${rowsOf(bestWorst(R))}${R.why.slice(0, 1).map(s => `<p>${esc(s)}</p>`).join('')}
  <div><p class="cap two"><span>What the firm is worth</span><b>${g ? `${Math.round(g.f * 100)}% of the way to ${g.t}` : 'All goals met'}</b></p>${worthChart(w, 130)}</div><div><p class="cap">Your investing against the index fund</p>${versusChart(w, 130)}</div>${rowsOf([['Clients paid you', gain(R.fees)], ['Rent and pay', gain(-(R.bills - (R.grow || 0)))], ...(R.grow ? [['Growing the office', gain(-R.grow)]] : []), ['Tax and trading fees', gain(-R.tax - R.trading)]])}`, onward());
}
function growHTML() {
  const all = Sim.steps(S), open = all.filter(s => !s.done), done = all.filter(s => s.done).length, room = Sim.clientRoom(S), full = S.clients > room * 0.95;
  const one = s => { const [name, what] = STEP_NAME[s.id]; return `<div class="paper step ${s.open ? '' : 'shut'}" data-key="${s.id}"><div><h3>${name}</h3><p>${what ? what + ' ' : ''}Room for ${usd(s.room)} more client money, worth up to ${usd(s.earns)} a month.${s.id === 'odette' ? ` Pay: ${usd(S.wage)} a month.` : ''}</p></div>${s.open ? btn('step-' + s.id, s.can ? `${s.id in { odette: 1, bram: 1, posy: 1, mabel: 1, idris: 1 } ? 'Hire' : 'Build'} for ${usd(s.price)}` : `Needs ${usd(s.price)} cash`, s.can ? 'leaf' : 'off') : `<p class="soft">Opens when the firm is worth ${usd(s.at)}</p>`}</div>`; };
  return sheet('grow', 'Grow the office', `<div class="paper">${rowsOf([['Client money', `${usd(S.clients)} of ${usd(room)}`], ['Clients pay you a month', gain(Sim.feeNow(S))], ['Rent and pay a month', gain(-Sim.billsNow(S))]])}${Sim.paying(S) < 1 ? `<p class="flag">Clients pay in full once ${pct0(tune.client_half)} of your money is invested. Now it is ${pct0(Sim.invested(S) / Sim.worth(S))}, so they pay ${pct0(Sim.paying(S))} of the full fee.</p>` : ''}<p class="soft">${Sim.paying(S) < 1 && !full && S.month <= 12 ? '' : full ? 'You are full. More room brings more clients.' : S.month > 12 && yearly(S.youLog, Math.min(tune.client_look, S.month)) < yearly(S.fundLog, Math.min(tune.client_look, S.month)) - tune.client_near ? 'Some clients are leaving, because the index fund did better than you.' : 'There is still room to fill. Clients come while you keep up with the index fund.'}</p></div>${open.sort((a, b) => b.open - a.open || a.at - b.at || a.price - b.price).map(one).join('')}${done ? `<p class="soft mid">${done} of ${all.length} parts of the office are in place.</p>` : ''}`, `<div class="btns">${btn('primary', 'Done', 'gold')}</div>`);
}
function endHTML() {
  const done = S.phase === 'done', n = S.month, y = yearly(S.youLog), f = yearly(S.fundLog), rows = [done ? ['You leave with', usd(Sim.worth(S))] : ['Time in business', n < 24 ? months(n) : `${Math.floor(n / 12)} years`], ['Best ever worth', usd(S.best)]];
  if (n >= 12) rows.push(['Your investing, on average', move(y, ' a year')], ['Index fund', move(f, ' a year')]); rows.push(['Goals reached', S.goals.filter(Boolean).length + ' of 4']);
  return sheet('end', done ? 'Twenty years' : 'The end', `<p>${done ? `You ran a small firm for twenty years. ${y >= f ? 'You did better than the index fund, which few people do.' : 'The index fund did better, as it often does.'}` : S.why === 'bills' ? 'The rent was due, the cash was gone, and there was nothing left to sell.' : `The firm was worth less than ${usd(tune.floor_worth)} for a whole year, so it had to close.`}</p>${rowsOf(rows)}${n > 1 ? worthChart(sheetW(), 130) : ''}`, `<div class="btns">${btn('look', 'Look around')}${btn('primary', 'New firm', 'gold')}</div>`, { dark: true });
}
const PAGES = { trade: tradeHTML, details: detailsHTML }, SHEETS = { stop: stopHTML, year: yearHTML, end: endHTML, month: monthHTML, grow: growHTML };
