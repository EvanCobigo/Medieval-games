# PROTOTYPE - NOT FOR PRODUCTION
# Question: what does the real US market do, and can a small model copy it?
# Date: 2026-12-28
"""Trends in the real market. Prints tables; saves nothing.   python3 analyze.py --data /folder/fetch.py/used"""
import argparse, pathlib, sys
sys.dont_write_bytecode = True
import numpy as np
import pandas as pd
import measures as ms
from model import company_months

# For checking our own list: every fall of 20% or more on daily closes since 1928, as listed by Yardeni Research,
# "Stock Market Historical Tables: Bull & Bear Markets", 28 October 2022, table 2. (month of the high, month of the low, fall)
KNOWN = [('1929-09', '1929-11', .447), ('1930-04', '1932-06', .830), ('1932-09', '1933-02', .406), ('1933-07', '1933-10', .298), ('1934-02', '1935-03', .318),
         ('1937-03', '1938-03', .545), ('1938-11', '1939-04', .262), ('1939-10', '1940-06', .319), ('1940-11', '1942-04', .345), ('1946-05', '1946-10', .266),
         ('1948-06', '1949-06', .206), ('1957-07', '1957-10', .207), ('1961-12', '1962-06', .280), ('1966-02', '1966-10', .222), ('1968-11', '1970-05', .361),
         ('1973-01', '1974-10', .482), ('1980-11', '1982-08', .271), ('1987-08', '1987-12', .335), ('2000-03', '2002-10', .491), ('2007-10', '2009-03', .568),
         ('2020-02', '2020-03', .339), ('2022-01', '2022-10', .254)]


def title(t):
    print(f'\n== {t}')


def fall_table(name, price):
    f = ms.falls(price.values)
    title(f'Falls of 20% or more: {name}, {price.index[0]} to {price.index[-1]}: {len(f)}')
    print('high      low       depth  months down  months from low back to the high')
    for x in f:
        print(f"{price.index[x['start']]}   {price.index[x['low']]}   {x['depth']:4.0%}   {x['down']:5}        {x['recover'] if x['recover'] is not None else 'not yet'}")
    return f


def news(name, x, r, since):
    """Same month, month after, and the other way round. Month-end returns, so no overlap creeps in."""
    d = pd.concat([x, r], axis=1).dropna().loc[since:]
    d.columns = ['x', 'r']
    d['new'] = ms.surprise(d.x)
    d['next'], d['year'], d['wild'] = d.r.shift(-1), np.log1p(d.r).rolling(12).sum().shift(-12), d.r.shift(-1).abs()
    title(f'{name} against the market, {d.index[0]} to {d.index[-1]} ({len(d)} months)')
    print('link                                              correlation   t     share explained')
    for label, a, b in [('level, same month', 'x', 'r'), ('surprise, same month', 'new', 'r'), ('level, month AFTER', 'x', 'next'), ('surprise, month AFTER', 'new', 'next'),
                        ('level, year after', 'x', 'year'), ('level, SIZE of the move the month after', 'x', 'wild')]:
        q = d[[a, b]].dropna()
        _, t, r2 = ms.ols(q[b], q[a], lags=12 if b == 'year' else 6)
        print(f'{label:48} {q.corr().iloc[0, 1]:+.2f}      {t[1]:+5.1f}    {r2:6.1%}')
    q = d[['new', 'r']].assign(last=d.r.shift(1)).dropna()
    _, t, r2 = ms.ols(q.new, q['last'])
    print(f'{"price move, then next month surprise in the news":48} {q.new.corr(q["last"]):+.2f}      {t[1]:+5.1f}    {r2:6.1%}')
    fifth = pd.qcut(d.x, 5, labels=False)
    print('by fifth of the level, low to high: next month ' + '  '.join(f'{v:+.1%}' for v in d.next.groupby(fifth).mean()) + '   spread ' + '  '.join(f'{v:.1%}' for v in d.next.groupby(fifth).std()))
    # Does knowing the news beat knowing nothing? Fit on all months so far, guess the next one, from the 121st month on.
    for col in ('x', 'new'):
        q, e0, e1 = d[[col, 'next']].dropna(), 0, 0
        for i in range(120, len(q)):
            b = np.polyfit(q[col].values[:i], q.next.values[:i], 1)
            e1 += (q.next.values[i] - np.polyval(b, q[col].values[i])) ** 2
            e0 += (q.next.values[i] - q.next.values[:i].mean()) ** 2
        print(f'guessing next month live from the {"level" if col == "x" else "surprise"}: {1 - e1 / e0:+.1%} better than always guessing the average')
    return d


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--data', required=True, type=pathlib.Path)
    D = a.parse_args().data
    s, r = ms.shiller(D), ms.market(D)
    avg, sp, dow = s.SP500.pct_change().dropna(), ms.daily(D, 'sp500_daily.csv'), ms.daily(D, 'dow_daily.csv')
    end = lambda d: d.groupby(d.index.to_period('M')).last()
    mean = lambda d: d.groupby(d.index.to_period('M')).mean()
    rs, rd = end(sp).pct_change().dropna(), end(dow).pct_change().dropna()

    title('Do the sources agree?')
    j = pd.concat([rs, r], axis=1).dropna()
    print(f'S&P month ends (FRED) against the month-end market series (French), {len(j)} months: correlation {j.corr().iloc[0, 1]:.3f}, spread {j.SP500.std():.2%} and {j.market.std():.2%}')
    j = pd.concat([mean(sp), s.SP500], axis=1).dropna()
    j.columns = ['a', 'b']
    print(f'FRED daily closes averaged by month against Shiller: largest gap {(j.a / j.b - 1).abs().max():.2%} over {len(j)} months')
    j = pd.concat([mean(sp).pct_change(), rs], axis=1).dropna()
    print(f'What averaging does, same ten years: spread {j.iloc[:, 0].std():.2%} averaged, {j.iloc[:, 1].std():.2%} month end; month follows month {ms.autocorr(j.iloc[:, 0]):+.2f} and {ms.autocorr(j.iloc[:, 1]):+.2f}')
    j = pd.concat([avg, r], axis=1).dropna()
    print(f'The same since 1926: spread {j.iloc[:, 0].std():.2%} averaged, {j.iloc[:, 1].std():.2%} month end; month follows month {ms.autocorr(j.iloc[:, 0]):+.2f} and {ms.autocorr(j.iloc[:, 1]):+.2f}')

    title('Typical month and year, spread, tails, clusters')
    cols = {'S&P averages 1871-': avg, 'averages 1926-': avg.loc['1926-07':], 'month end 1926-': r, 'month end 1946-': r.loc['1946':], 'month end 1980-': r.loc['1980':], 'S&P month end 10 y': rs, 'Dow month end 10 y': rd}
    t = pd.DataFrame({k: ms.summary(v) for k, v in cols.items()})
    pct = lambda n, v: f'{v:.2f}' if any(w in n for w in ('follows', 'skew', 'tails', 'per 20', 'months down', 'to recover')) else f'{v:.1%}'
    print(pd.DataFrame({c: [pct(n, v) for n, v in t[c].items()] for c in t}, index=t.index).to_string())

    fa = fall_table('S&P monthly averages', s.SP500)
    p = pd.concat([pd.Series([1.0], index=[r.index[0] - 1]), (1 + r).cumprod()])
    fe = fall_table('US market month ends', p)
    title('Check against Yardeni\'s list of falls on daily closes (part = overlaps one of ours, with another low)')
    def found(f, idx, hi, lo):
        for x in f:
            h, l = idx[x['start']], idx[x['low']]
            if abs((l - pd.Period(lo, 'M')).n) <= 2:
                return f'{x["depth"]:.0%}'
            if h < pd.Period(lo, 'M') and pd.Period(hi, 'M') < l:
                return 'part'
        return 'missed'
    got = [(hi, lo, d, found(fe, p.index, hi, lo), found(fa, s.index, hi, lo)) for hi, lo, d in KNOWN]
    print('high     low      daily  month ends  averages\n' + '\n'.join(f'{hi}  {lo}  {d:4.0%}   {a:10}  {b}' for hi, lo, d, a, b in got))
    print(f'found whole or as part: month ends {sum(g[3] != "missed" for g in got)} of {len(got)}, averages {sum(g[4] != "missed" for g in got)} of {len(got)}')
    ours = [f'{p.index[x["start"]]}' for x in fe if not any(abs((p.index[x['low']] - pd.Period(lo, 'M')).n) <= 2 for _, lo, _ in KNOWN)]
    print('in our month-end list but not in Yardeni\'s: ' + (', '.join(ours) or 'none'))
    for n, d in (('S&P 500', sp), ('Dow', dow)):
        print(f'{n}, daily closes, last ten years: ' + ', '.join(f'{d.index[x["start"]].date()} to {d.index[x["low"]].date()} {x["depth"]:.0%}' for x in ms.falls(d.values)))

    title('S&P 500 and Dow, last ten years')
    d = pd.concat([sp, dow], axis=1, sort=True).dropna().pct_change().dropna()
    j = pd.concat([rs, rd], axis=1).dropna()
    print(f'correlation: days {d.corr().iloc[0, 1]:.3f}, months {j.corr().iloc[0, 1]:.3f}. Growth a year {ms.summary(j.SP500)["growth a year"]:.1%} and {ms.summary(j.DJIA)["growth a year"]:.1%}. Same direction in {(j.SP500 * j.DJIA > 0).mean():.0%} of months')
    print(f'typical gap in a month {(j.SP500 - j.DJIA).abs().median():.1%}, largest {(j.SP500 - j.DJIA).abs().max():.1%}. Dow for each 1% of the S&P: {np.polyfit(j.SP500, j.DJIA, 1)[0]:.2f}%')
    big = d.SP500.abs() > .03
    print(f'on the {big.sum()} days the S&P moved over 3%: correlation {d[big].corr().iloc[0, 1]:.3f}')

    news('News tone (San Francisco Fed)', ms.tone(D), r, '1980')
    late = ms.tone(D, last=7)  # prices are read at the month's end, so read the news there too
    e = pd.Series(ms.surprise(late), late.index)
    print(f'tone of the last week of each month instead: surprise with the same month {e.corr(r):+.2f}, with the month after {e.shift(1).corr(r):+.2f}; last month move with this surprise {e.corr(r.shift(1)):+.2f}')
    news('Policy worry in the news (EPU)', ms.worry(D), r, '1926')
    news('Policy worry in the news (EPU), modern', ms.worry(D), r, '1985')

    title('Companies, 2013 to 2018, S&P 500 members of early 2018')
    c = company_months(D)
    m = r.reindex(c.index)
    fit = lambda c: pd.DataFrame({n: (np.polyfit(m.reindex(c.index)[c[n].notna()], c[n].dropna(), 1)[0], c[n].std()) for n in c}, index=['beta', 'spread']).T
    a, b = fit(c.iloc[:30]), fit(c.iloc[30:])
    print(f'{c.shape[1]} companies, {len(c)} months. Same company, first half against second half (rank correlation): spread {a.spread.rank().corr(b.spread.rank()):+.2f}, beta {a.beta.rank().corr(b.beta.rank()):+.2f}')
    past, later = (1 + c.iloc[:30]).prod(), (1 + c.iloc[30:]).prod()
    print(f'growth of a company in the first half against the second (rank correlation): {past.rank().corr(later.rank()):+.2f}')


if __name__ == '__main__':
    main()
