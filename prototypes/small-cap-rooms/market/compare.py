# PROTOTYPE - NOT FOR PRODUCTION
# Question: how far is the game's market from the real one?
# Date: 2026-12-28
"""The same measures on the real market, the fitted model and the game.

    node compare.js FOLDER/game.json 400 && python3 compare.py --data FOLDER --game FOLDER/game.json"""
import argparse, json, pathlib, sys
sys.dont_write_bytecode = True
import numpy as np
import pandas as pd
import measures as ms
import model as md

KIND = dict(BTBY='calm', GLUG='hype', VOLQ='wild', TNKR='wild', MPUP='hype', LOOP='calm', SALT='calm', LARK='wild', FERN='calm', MEND='wild', KETL='calm', GUST='hype',
            PLMP='calm', NIBB='hype', KITE='hype', TRAM='calm', BRIS='hype', SUNP='wild')


def table(rows):
    """Average over runs of 20 years; middle figures use the middle run."""
    d = pd.DataFrame(rows)
    return pd.Series({k: d[k].median() if k.startswith(('middle', 'deepest', 'worst', 'best', 'growth', 'spread')) else d[k].mean() for k in d})


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--data', required=True, type=pathlib.Path)
    a.add_argument('--game', required=True, type=pathlib.Path)
    a = a.parse_args()
    D, J = a.data, json.loads(a.game.read_text())
    M = json.loads((pathlib.Path(__file__).resolve().parent / 'model.json').read_text())
    r, n, F, GOLD = ms.market(D), J['months'], J['FUND'], J['GOLD']

    P = np.array([x['p'] for x in J['runs']], float)  # seeds x months x assets
    fund = P[:, 1:, F] / P[:, :-1, F] - 1
    windows = lambda x: [ms.summary(x[i:i + n]) for i in range(0, len(x) - n + 1, 6)]
    sim = md.simulate(M, n, 2000, md.SEED)
    t = pd.DataFrame({'real 1926-': table(windows(r.values)), 'real 1946-': table(windows(r.loc['1946':].values)), 'model': table([ms.summary(x) for x in sim[0]]),
                      'model in JS': table([ms.summary(x['r']) for x in J['model']]), 'game': table([ms.summary(x) for x in fund])})
    print(f'20-year runs: real = every window of {n} months, a new one each half year (they overlap); game = {len(P)} seeds')
    print(t.round(3).to_string())
    k = lambda rows, c: pd.DataFrame(rows)[c]
    print('\n5% and 95% of the runs: ' + '; '.join(f'{c}: real {k(windows(r.values), c).quantile(.05):.2f} to {k(windows(r.values), c).quantile(.95):.2f}, game {k([ms.summary(x) for x in fund], c).quantile(.05):.2f} to {k([ms.summary(x) for x in fund], c).quantile(.95):.2f}'
                                                     for c in ('growth a year', 'spread a month', 'falls of 20%+ per 20 years', 'middle depth')))

    # The game's crashes
    crash = [(i, e[0]) for i, x in enumerate(J['runs']) for e in x['news'] if e[1] == 'crash']
    first = np.array([fund[i, m - 1] for i, m in crash])
    print(f'\ngame crashes: {len(crash) / len(P):.2f} per run; seeds with none {1 - len({i for i, _ in crash}) / len(P):.0%}; fall in the first month: middle {np.median(first):.0%}, worst {first.min():.0%}')
    share = [1 - (1 + fund[i, x["start"]:x["low"]]).min() for i in range(len(P)) for x in ms.falls(np.r_[1, np.cumprod(1 + fund[i])])]
    real = ms.falls(np.r_[1, np.cumprod(1 + r.values)])
    print(f'inside a fall of 20%+, the worst single month: game {np.median(share):.0%}, real {np.median([-r.values[x["start"]:x["low"]].min() for x in real]):.0%}')
    part = lambda x, y: np.log1p(y[x['start']:x['low']]).min() / np.log1p(-x['depth'])
    print(f'share of the whole fall that comes in its worst month: game {np.median([part(x, fund[i]) for i in range(len(P)) for x in ms.falls(np.r_[1, np.cumprod(1 + fund[i])])]):.0%}, real {np.median([part(x, r.values) for x in real]):.0%}')
    after = lambda k: np.mean([np.prod(1 + fund[i, m:m + k]) - 1 for i, m in crash if m + k <= n])
    print(f'game, after the crash month: next month {after(1):+.1%}, next 12 months {after(12):+.1%}. All months: {fund.mean():+.1%}, all years {np.mean(P[:, 12:, F] / P[:, :-12, F] - 1):+.1%}')
    bad = np.nonzero(r.values < -.10)[0]
    yr = lambda k: np.mean([np.prod(1 + r.values[i + 1:i + 1 + k]) - 1 for i in bad if i + 1 + k <= len(r)])
    print(f'real, after the {len(bad)} months worse than -10%: next month {yr(1):+.1%}, next 12 months {yr(12):+.1%}. All months: {r.mean():+.1%}, all years {np.mean(np.expm1(np.log1p(r).rolling(12).sum().dropna())):+.1%}')
    gold = P[:, 1:, GOLD] / P[:, :-1, GOLD] - 1
    print(f'gold: moves with the fund {np.corrcoef(gold.ravel(), fund.ravel())[0, 1]:+.2f}, in the crash month {np.mean([gold[i, m - 1] for i, m in crash]):+.0%} (real gold not checked)')
    y = ms.shiller(D)
    y = (y.Dividend / y.SP500).dropna()
    print(f'fund dividend: game {np.mean([x["pays"] for x in J["runs"]]):.1%}, real 1926- {y.loc["1926":].mean():.1%}, 1980- {y.loc["1980":].mean():.1%}, latest {y.iloc[-1]:.1%} ({y.index[-1]})')

    # Companies
    rows, line, talk = [], [], {}
    for i, x in enumerate(J['runs']):
        key = np.array(x['key'], object)
        c = np.full((n, 12), np.nan)
        for s in range(12):
            ok = np.array([key[m, s] is not None and key[m, s] == key[m - 1, s] for m in range(1, n + 1)])
            c[ok, s] = P[i, 1:, s][ok] / P[i, :-1, s][ok] - 1
            for name in {q for q in key[:, s] if q}:
                w = ok & (key[1:, s] == name)
                if w.sum() >= 60:
                    y, m = c[w, s], fund[i, w]
                    b, e0 = np.polyfit(m, y, 1)
                    rows.append((KIND[name], b, y.std(), (y - e0 - b * m).std(), 1 - (y - e0 - b * m).var() / y.var(), np.mean(abs(y) > .2), np.expm1(np.log1p(y).mean() * 12)))
        line.append(np.nanstd(c, axis=1, ddof=1))
        gap = np.log1p(c) - np.nanmean(np.log1p(c), axis=1, keepdims=True)
        for m, kind, s, up in x['news']:
            if kind in ('news', 'jump', 'wave') and m <= n - 6:
                for s in ((s,) if kind != 'wave' else (2 * s, 2 * s + 1)):
                    talk.setdefault(kind, []).append((up * gap[m - 1, s], up * gap[m, s], up * gap[m:m + 6, s].sum()))
    d = pd.DataFrame(rows, columns=['kind', 'beta', 'spread', 'own', 'R2', 'big', 'growth'])
    C, real = md.companies(D, r)
    print(f'\ncompanies          beta   spread a month   beside market   share the market explains   months beyond 20%   growth a year')
    for k, g in [*d.groupby('kind'), ('all', d)]:
        print(f'game {k:8}     {g.beta.median():.2f}      {g.spread.median():.1%}          {g.own.median():.1%}            {g.R2.median():.0%}                        {g.big.mean():.1%}               {g.growth.median():+.1%}')
    print(f'real 2013-18      {C["beta"][2]:.2f}      {C["all"][2]:.1%}          {C["left"]:.1%}            {C["market share"]:.0%}                        {C["big20"]:.1%}')
    print(f'real, lowest to highest tenth: beta {C["beta"][0]:.2f} to {C["beta"][4]:.2f}, spread {C["all"][0]:.1%} to {C["all"][4]:.1%}')
    b2 = (real.stack().abs() > .1).mean()
    print(f'months beyond 10%: game {np.mean([np.nanmean(abs(P[i, 1:, :12] / np.where(P[i, :-1, :12] > 0, P[i, :-1, :12], np.nan) - 1) > .1) for i in range(len(P))]):.1%}, real {b2:.1%}. Middle spread across companies in a month: game {np.nanmedian(np.concatenate(line)):.1%}, real {C["wide"]:.1%}')
    print(f'closures: game {sum(e[1] == "bust" for x in J["runs"] for e in x["news"]) / len(P):.1f} of 12 companies in 20 years')
    print('\ngame news on companies, move in the direction of the news, against the other companies: same month, month after, six months after; how many a year')
    for k, v in talk.items():
        v = np.array(v)
        s = v[:, 1][~np.isnan(v[:, 1])]
        print(f'{k:6} {np.nanmean(v[:, 0]):+.1%}   {np.nanmean(v[:, 1]):+.2%} (t {s.mean() / s.std() * len(s) ** .5:.1f})   {np.nanmean(v[:, 2]):+.1%}   right about the month after {(s > 0).mean():.0%}   {sum(e[1] == k for x in J["runs"] for e in x["news"]) / len(P) / n * 12:.1f}')

    # The JavaScript reading of model.json against the Python one, on news
    A = np.array([list(md.news_measures(np.array(x['tone']), np.array(x['r'])).values()) for x in J['model'][:600]])
    B = np.array([list(md.news_measures(x, q).values()) for x, q in zip(sim[2][:600], sim[0][:600])])
    print('\nmodel.json in JS and Python, news links: ' + '; '.join(f'{k} {u:+.2f}/{v:+.2f}' for k, u, v in zip(md.news_measures(sim[2][0], sim[0][0]), np.nanmean(A, 0), np.nanmean(B, 0))))


if __name__ == '__main__':
    main()
