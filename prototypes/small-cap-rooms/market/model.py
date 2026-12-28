# PROTOTYPE - NOT FOR PRODUCTION
# Question: what does the real US market do, and can a small model copy it?
# Date: 2026-12-28
"""A small market model fitted to real data, tested on years it never saw.

    python3 model.py --data FOLDER                      fit, test on 2000-2026, write model.json
    python3 model.py --data FOLDER --story crisis       bend the latest real S&P 500 price through a made-up crisis
    python3 model.py --data FOLDER --story bad-news     the same for three months of bad news (or: good-news, quiet)

How it works, each month:
  1. The market is calm, nervous or in crisis. It stays or changes by fixed odds.
  2. One number, the news surprise n, is drawn (or given by whoever writes the headlines).
  3. Market move (log) = mean[state] + spread[state] * (c * n + sqrt(1 - c*c) * luck). News explains only c*c of it.
  4. News tone = base + keep * last tone + push[state] + echo * last month's standard move + size * n. News mostly follows prices.
  5. Company = beta * market + the industry's own move + the company's own move (fat tails), both wider when nervous or in crisis.
"""
import argparse, json, pathlib, sys
sys.dont_write_bytecode = True
import numpy as np
import pandas as pd
import measures as ms

STATES = ['calm', 'nervous', 'crisis']
FIRST_UNSEEN = '2000-01'
RUNS, SEED = 2000, 20261228
# The game's six industries as groups of French's 49
GROUPS = {'Food': ['Food', 'Soda', 'Beer'], 'Tech': ['Hardw', 'Softw', 'Chips'], 'Toys': ['Toys', 'Fun'], 'Travel': ['Trans', 'Meals'],
          'Health': ['Hlth', 'MedEq', 'Drugs'], 'Energy': ['Oil', 'Coal', 'Util']}
# Price jumps in companies.csv that are splits, spin-offs, special payouts or typing errors, not trading (checked by eye)
NOT_MOVES = [('NI', '2015-07'), ('EBAY', '2015-07'), ('BAX', '2015-07'), ('DISCK', '2014-08'), ('DISCA', '2014-08'), ('LNT', '2016-05'),
             ('BHGE', '2017-07'), ('ARNC', '2016-11'), ('NWL', '2017-09'), ('MRO', '2017-09'), ('STZ', '2013-02')]


# ---- 1. Calm, nervous, crisis: a hidden Markov model, fitted by expectation-maximization
def chances(g, m):
    """How likely each state was in each month, from the whole series, and the log likelihood."""
    mu, sd, A = m
    n, K = len(g), len(mu)
    B = np.exp(-0.5 * ((g[:, None] - mu) / sd) ** 2) / sd / np.sqrt(2 * np.pi)
    a, b, c = np.zeros((n, K)), np.ones((n, K)), np.zeros(n)
    prior = steady(A)
    for t in range(n):
        a[t] = (prior if t == 0 else a[t - 1] @ A) * B[t]
        c[t] = a[t].sum()
        a[t] /= c[t]
    for t in range(n - 2, -1, -1):
        b[t] = A @ (B[t + 1] * b[t + 1]) / c[t + 1]
    moves = np.einsum('ti,ij,tj->ij', a[:-1], A, B[1:] * b[1:] / c[1:, None])
    return a * b, moves, np.log(c)


def steady(A):
    """Share of time spent in each state in the long run."""
    K = len(A)
    return np.linalg.lstsq(np.vstack([A.T - np.eye(K), np.ones(K)]), np.r_[np.zeros(K), 1.0], rcond=None)[0]


def fit_states(g, K=3):
    g = np.asarray(g, float)
    mu, sd = np.array([0.01, 0.0, -0.02])[:K], np.array([0.6, 1.1, 2.2])[:K] * g.std()
    A = np.full((K, K), 0.05 / max(1, K - 1))
    np.fill_diagonal(A, 0.95 if K > 1 else 1.0)
    old = -np.inf
    for _ in range(3000):
        G, X, ll = chances(g, (mu, sd, A))
        if ll.sum() - old < 1e-8:
            break
        old, w = ll.sum(), G.sum(0)
        A, mu = X / X.sum(1, keepdims=True), G.T @ g / w
        sd = np.sqrt((G * (g[:, None] - mu) ** 2).sum(0) / w)
    k = np.argsort(sd)
    return mu[k], sd[k], A[np.ix_(k, k)]


# ---- 2. News tone tied to prices
def fit_news(tone, g, m):
    """Tone in steps of its own spread: what last month's tone, the state and prices say about it, and what is left (n)."""
    G, _, _ = chances(g.values, m)
    mu, sd, _ = m
    z = pd.Series((G * (g.values[:, None] - mu) / sd).sum(1), g.index)
    G = pd.DataFrame(G, g.index)
    base, spread = tone.mean(), tone.std()
    x = (tone - base) / spread
    d = pd.concat([x, x.shift(1), G[1], G[2], z, z.shift(1)], axis=1).dropna()
    d.columns = ['x', 'last', 'nervous', 'crisis', 'z', 'z1']
    b, t, r2 = ms.ols(d.x, d['last'], d.nervous, d.crisis, d.z1)
    e = d.x - np.column_stack([np.ones(len(d)), d['last'], d.nervous, d.crisis, d.z1]) @ b
    return {'base': b[0], 'keep': b[1], 'push': [0.0, b[2], b[3]], 'echo': b[4], 'size': float(e.std()), 'c': float(np.corrcoef(e, d.z)[0, 1])}, t


# ---- 3. Companies around the market
def industries(D, r, G):
    f = ms.french(D / 'industries.zip', 'Average Value Weighted Returns -- Monthly').loc['1980':]
    m = r.reindex(f.index)
    w, out, left = G.reindex(f.index).values, {}, {}
    for k, names in GROUPS.items():
        y = f[names].mean(axis=1)
        b, a = np.polyfit(m, y, 1)
        e = left[k] = y - a - b * m
        out[k] = {'beta': b, 'spread': [float(np.sqrt((w[:, s] * e ** 2).sum() / w[:, s].sum())) for s in range(3)], 'follow': ms.autocorr(e)}
    return out, pd.DataFrame(left)


def company_months(D):
    d = pd.read_csv(D / 'companies.csv', usecols=['date', 'close', 'Name'], parse_dates=['date'])
    p = d.pivot(index='date', columns='Name', values='close')
    p = p.groupby(p.index.to_period('M')).last().iloc[:-1]  # the last month is not whole
    r = p.pct_change(fill_method=None).iloc[1:]
    for n, month in NOT_MOVES:
        if month in r.index:
            r.loc[month, n] = np.nan
    return r.loc[:, r.notna().sum() >= 40]


def companies(D, r):
    """Beta and own spread of each large company, 2013-2018, with the industry average taken out as well as the market."""
    c = company_months(D)
    sector = pd.read_csv(D / 'members.csv').set_index('Symbol')['GICS Sector']
    m = r.reindex(c.index)
    beta = c.apply(lambda y: np.polyfit(m[y.notna()], y.dropna(), 1)[0])
    e = c.sub(np.outer(m, beta)).sub((c.mean() - beta * m.mean()), axis=1)
    known = [n for n in e if n in sector.index]
    own = e[known].copy()
    for _, names in pd.Series(known).groupby(sector[known].values):
        names = list(names)
        own[names] = e[names].sub(e[names].mean(axis=1), axis=0) * np.sqrt(len(names) / (len(names) - 1))
    z = (own / own.std()).stack()
    q = lambda x: [float(v) for v in x.quantile([.1, .25, .5, .75, .9])]
    R2 = 1 - e.var() / c.var()
    return {'beta': q(beta), 'own': q(own.std()), 'all': q(c.std()), 'left': float(e.std().median()), 'market share': float(R2.median()), 'kurt': float((z ** 4).mean() - 3), 'count': c.shape[1], 'matched': len(known),
            'wide': float(c.std(axis=1).median()), 'big20': float((c.stack().abs() > .2).mean()), 'months': len(c), 'dropped': len(NOT_MOVES)}, c


# ---- The simulator
def simulate(M, months, runs, seed, state=None, news=None):
    """Seeded: the same call always gives the same numbers. `state` fixes the first state; `news` fixes the first surprises.
    Returns simple market returns, states, news tone (in steps of its usual spread) and surprises, each runs x months."""
    rng = np.random.default_rng(seed)
    mu, sd, A = (np.array(M['market'][k]) for k in ('mean', 'spread', 'odds'))
    N, cum = M['news'], A.cumsum(1)
    s = rng.choice(3, runs, p=steady(A)) if state is None else np.full(runs, state)
    T, z1 = np.zeros(runs), np.zeros(runs)
    out = [np.zeros((runs, months)) for _ in range(4)]
    push = np.array(N['push'])
    for t in range(months):
        u, n, luck = rng.random(runs), rng.standard_normal(runs), rng.standard_normal(runs)
        if t or state is None:
            s = np.minimum((u[:, None] > cum[s]).sum(1), 2)
        if news is not None and t < len(news):
            n = np.full(runs, float(news[t]))
        z = N['c'] * n + np.sqrt(1 - N['c'] ** 2) * luck
        T = N['base'] + N['keep'] * T + push[s] + N['echo'] * z1 + N['size'] * n
        z1 = z
        for o, v in zip(out, (np.expm1(mu[s] + sd[s] * z), s, T, n)):
            o[:, t] = v
    return out


def crises(r, s):
    """What the game needs: every fall of a fifth or more, when the state turned to crisis, and how deep it went."""
    p = np.r_[1.0, np.cumprod(1 + r)]
    return [{**f, 'crisis month': next((int(t) for t in range(f['start'], min(f['low'] + 1, len(s))) if s[t] == 2), None)} for f in ms.falls(p)]


def company_moves(M, r, s, seed, size=500):
    """Moves of `size` made-up companies around one simulated market path. Returns months x companies, and their industry."""
    rng = np.random.default_rng(seed)
    C, names = M['companies'], list(M['industries'])
    q = lambda k: np.exp(np.interp(rng.random(size), [.0, .1, .25, .5, .75, .9, 1.], np.log([C[k][0] * .8, *C[k], C[k][4] * 1.25])))
    beta, own, k = q('beta'), q('own'), rng.integers(0, 6, size)
    s = s.astype(int)
    ind = rng.standard_normal((len(r), 6)) * np.array([M['industries'][n]['spread'] for n in names]).T[s]
    luck = rng.standard_t(C['tail'], (len(r), size)) / np.sqrt(C['tail'] / (C['tail'] - 2))
    return np.maximum(-0.95, beta * r[:, None] + ind[:, k] + own * np.array(C['wider'])[s][:, None] * luck), k


# ---- Putting it together
def fit(D, r, tone, until=None):
    g = np.log1p(r.loc[:until])
    m = fit_states(g.values)
    G = pd.DataFrame(chances(g.values, m)[0], g.index)
    news, t = fit_news(tone.loc[:until], g, m)
    return {'market': {'mean': m[0].tolist(), 'spread': m[1].tolist(), 'odds': m[2].tolist()}, 'news': news}, m, G, t


def news_measures(x, r):
    """Links between a news tone and month-end returns, none of them fitted directly except the first."""
    e = ms.surprise(x)
    k = slice(3, None)
    c = lambda a, b: float(np.corrcoef(a, b)[0, 1])
    return {'news surprise, same month': c(e[k], r[k]), 'price move, then news a month later': c(e[4:], r[3:-1]), 'news surprise, month after': c(e[3:-1], r[4:]),
            'news tone, month after': c(x[:-1], r[1:]), 'news tone, size of next move': c(x[:-1], np.abs(r[1:])), 'news tone month to month': ms.autocorr(x)}


def test(name, M, real, tone, seen):
    """Simulated runs as long as the unseen years, next to the unseen years."""
    n = len(real)
    R, S, T, _ = simulate(M, n, RUNS, SEED)
    sim = pd.DataFrame([{**ms.summary(a), **news_measures(t, a)} for a, t in zip(R, T)])
    t = tone.reindex(real.index)
    true = {**ms.summary(real), **news_measures(t.values, real.values)}
    old = ms.summary(seen)
    print(f'\n== {name}: {RUNS} runs of {n} months. "Place" is where the real figure falls among the runs (outside 5-95 = a miss)')
    print(f'{"measure":38}{"fitted on":>10}{"real":>9}{"model":>9}{"5%":>9}{"95%":>9}{"place":>7}')
    miss = []
    for k, v in true.items():
        x = sim[k].dropna()
        place = float((x < v).mean() + (x == v).mean() / 2)
        if not .05 <= place <= .95:
            miss.append(k)
        print(f'{k:38}{old.get(k, np.nan):10.3f}{v:9.3f}{x.median():9.3f}{x.quantile(.05):9.3f}{x.quantile(.95):9.3f}{place:7.0%}{"  MISS" if k in miss else ""}')
    print(f'inside the 5-95 range: {len(true) - len(miss)} of {len(true)}. Runs with no fall of 20%: {(sim["falls of 20%+ per 20 years"] == 0).mean():.0%}')
    return {k: [round(true[k], 4), round(float(sim[k].median()), 4), round(float(sim[k].quantile(.05)), 4), round(float(sim[k].quantile(.95)), 4)] for k in true}, miss


def live_score(g, m, seen):
    """Month by month in the unseen years: is the model's view of next month better than a plain bell curve?
    Two rivals: one with the fitted years' spread, and a harder one with the spread of the last 36 months."""
    all_ = np.r_[seen, g]
    ll, k = chances(all_, m)[2][len(seen):], len(seen)
    bell = lambda sd: -0.5 * ((g - seen.mean()) / sd) ** 2 - np.log(sd * np.sqrt(2 * np.pi))
    out = []
    for sd in (seen.std(), np.array([all_[i - 36:i].std() for i in range(k, len(all_))])):
        d = ll - bell(sd)
        out += [float(d.mean()), float(d.mean() / (d.std() / np.sqrt(len(d))))]
    return out


def rounded(x):
    if isinstance(x, dict):
        return {k: rounded(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [rounded(v) for v in x]
    return round(float(x), 5) if isinstance(x, (float, np.floating)) else x


def story(M, D, which, seed):
    """Bend real data: start at the last S&P 500 month end and go on 24 months, once with the story and once without."""
    sp = ms.daily(D, 'sp500_daily.csv')
    plans = {'crisis': (2, [-2, -2, -1]), 'bad-news': (0, [-2, -2, -2]), 'good-news': (0, [2, 2, 2]), 'quiet': (0, [])}
    state, news = plans[which]
    a, b = simulate(M, 24, 4000, seed, state, news), simulate(M, 24, 4000, seed, 0, [])
    pa, pb = (sp.iloc[-1] * np.cumprod(1 + x[0], axis=1) for x in (a, b))
    print(f'S&P 500 at {sp.index[-1].date()}, then {which} (first state {STATES[state]}, first news surprises {news}), against a calm start with ordinary news')
    print('month   level against today: middle of 4000 runs (worst tenth)     same without the story     one run, with its state and tone')
    for t in (0, 1, 2, 5, 11, 23):
        f = lambda p: f'{np.median(p[:, t]) / sp.iloc[-1] - 1:+6.1%} ({np.quantile(p[:, t], .1) / sp.iloc[-1] - 1:+.0%})'
        print(f'{t + 1:4}      {f(pa):38}{f(pb):28}{pa[0, t] / sp.iloc[-1] - 1:+6.1%}  {STATES[int(a[1][0, t])]:8} {a[2][0, t]:+.1f}')
    move, k = company_moves(M, a[0][0], a[1][0], seed, 600)
    grown = np.prod(1 + move[:6], axis=0) - 1
    print('that one run, middle company after 6 months: ' + ', '.join(f'{n} {np.median(grown[k == i]):+.0%}' for i, n in enumerate(M['industries'])))


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--data', required=True, type=pathlib.Path)
    a.add_argument('--story', choices=['crisis', 'bad-news', 'good-news', 'quiet'])
    a.add_argument('--seed', type=int, default=SEED)
    a = a.parse_args()
    here, D = pathlib.Path(__file__).resolve().parent, a.data
    if a.story:
        return story(json.loads((here / 'model.json').read_text()), D, a.story, a.seed)
    r, tone = ms.market(D), ms.tone(D)
    tone = tone.loc[:r.index[-1]]
    before = str(pd.Period(FIRST_UNSEEN) - 1)

    old, m, _, t = fit(D, r, tone, before)
    seen, unseen = r.loc[:before], r.loc[FIRST_UNSEEN:]
    print(f'Fitted on {seen.index[0]} to {before} (news from {tone.index[0]}); tested on {unseen.index[0]} to {unseen.index[-1]}')
    marks, miss = test('Test on unseen years', old, unseen, tone, seen)
    q = live_score(np.log1p(unseen.values), m, np.log1p(seen.values))
    print(f'live view of next month, log points a month better than: one fixed bell curve {q[0]:+.3f} (t {q[1]:.1f}); a bell curve as wide as the last 36 months {q[2]:+.3f} (t {q[3]:.1f})')
    for K in (1, 2, 3):  # is the third state worth it?
        g = np.log1p(r.values)
        ll = chances(g, fit_states(g, K))[2].sum()
        print(f'{K} state(s), all years: log likelihood {ll:.1f}, BIC {-2 * ll + (K * K + K) * np.log(len(g)):.1f}')

    M, m, G, t = fit(D, r, tone)
    print('\n== Final fit, all years\nstate      share  mean    spread  stays (months)')
    for i, s in enumerate(STATES):
        print(f'{s:9} {steady(m[2])[i]:5.0%}  {m[0][i]:+.2%}  {m[1][i]:.2%}  {1 / (1 - m[2][i, i]):.0f}')
    print('news:', rounded(M['news']), 't', t.round(1))
    I, left = industries(D, r, G)
    C, months = companies(D, r)
    wider = np.sqrt((G.reindex(left.index).values.T @ (left ** 2).values) / G.reindex(left.index).values.sum(0)[:, None]).mean(1)
    # The company data covers 2013-2018, so its spread belongs to that mix of states; scale it to a calm month
    mix = G.reindex(months.index).mean().values
    k = np.sqrt((mix * (wider / wider[0]) ** 2).sum())
    print('industries:', json.dumps(rounded(I)), '\ncompanies:', rounded(C), 'states then', mix.round(2), 'wider', (wider / wider[0]).round(2))
    M['industries'] = {n: {'beta': v['beta'], 'spread': v['spread']} for n, v in I.items()}
    M['companies'] = {'beta': C['beta'], 'own': [v / k for v in C['own']], 'wider': (wider / wider[0]).tolist(), 'tail': 4 + 6 / C['kurt']}
    print(f'time to crisis states since 1980: {[str(p) for p in G.index[(G[2] > .5) & (G.index >= pd.Period("1980-01"))]]}')

    # Companies: does the made-up spread look like the real one in the same kind of months?
    R, S, _, _ = simulate(M, len(months), 60, SEED)
    q = [company_moves(M, R[i], S[i], i)[0] for i in range(60)]
    q = [x for x, s in zip(q, S) if (s == 2).sum() == 0]
    print(f'companies, middle spread across them in a month: real {C["wide"]:.1%}, model {np.median([x.std(1).mean() for x in q]):.1%}; moves over 20%: real {C["big20"]:.2%}, model {np.median([(abs(x) > .2).mean() for x in q]):.2%}'
          f'; middle spread of one company over time: real {C["all"][2]:.1%}, model {np.median([np.median(x.std(0)) for x in q]):.1%} ({len(q)} runs without a crisis)')
    again = simulate(M, 240, 3, 5)
    assert all((x == y).all() for x, y in zip(again, simulate(M, 240, 3, 5))), 'not repeatable'
    for i in range(3):
        print(f'seed 5, run {i + 1}: ' + ('; '.join(f'fall from month {c["start"]}, crisis state from {c["crisis month"]}, low in {c["low"]}, {c["depth"]:.0%} deep' for c in crises(again[0][i], again[1][i])) or 'no fall of 20%'))

    note = 'PROTOTYPE - NOT FOR PRODUCTION. Fitted numbers only, no market data. Written by model.py; the formulas are at the top of that file. See README.md for sources and limits.'
    J = {'note': note, 'states': STATES, 'fitted': f'{r.index[0]} to {r.index[-1]}, news from {tone.index[0]}, companies 2013 to 2018', **M,
         'test': {'note': 'real, model middle, 5%, 95%; fitted before 2000, tested on 2000 to 2026', **marks}}
    (here / 'model.json').write_text(json.dumps(rounded(J), indent=1) + '\n')
    print(f'\nwrote model.json, {(here / "model.json").stat().st_size:,} bytes')


if __name__ == '__main__':
    main()
