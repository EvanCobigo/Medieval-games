# PROTOTYPE - NOT FOR PRODUCTION
# Question: what does the real US market do, and can a small model copy it?
# Date: 2026-12-28
"""Loading the downloads, and one set of measures used alike on real, simulated and game prices."""
import io, zipfile
import numpy as np
import pandas as pd

FALL = 0.20  # the usual line for a bear market


# ---- Loading
def french(path, title):
    """The first monthly table after the line holding `title` in a Kenneth French archive, as fractions."""
    z = zipfile.ZipFile(path)
    lines = z.read(z.namelist()[0]).decode('latin-1').splitlines()
    a = next(i for i, l in enumerate(lines) if title in l)
    a = next(i for i in range(a, len(lines)) if lines[i].startswith(','))
    b = next(i for i in range(a + 1, len(lines)) if not (lines[i][:6].isdigit() and lines[i][6:7] == ','))
    d = pd.read_csv(io.StringIO('\n'.join(lines[a:b])), index_col=0)
    d.columns = [c.strip() for c in d.columns]
    d.index = pd.PeriodIndex([f'{str(i)[:4]}-{str(i)[4:]}' for i in d.index], freq='M')
    return d.where(d > -99) / 100


def shiller(folder):
    """Monthly S&P composite since 1871. Each month is the AVERAGE of its days, except the last row, which is one day."""
    d = pd.read_csv(folder / 'shiller.csv')
    d.index = pd.PeriodIndex(d.Date, freq='M')
    return d.iloc[:-1]


def daily(folder, name):
    d = pd.read_csv(folder / name, index_col=0, parse_dates=True).iloc[:, 0].dropna()
    return d[d.index.to_period('M') < d.index[-1].to_period('M')]  # whole months only


def market(folder):
    """Month-end price returns (no dividends) of the whole US share market since July 1926.

    French's total return less a twelfth of the S&P dividend yield. Unlike Shiller's averages these are true
    month-to-month moves, which is what a game with one price a month needs."""
    f = french(folder / 'us_market.zip', ',Mkt-RF')
    s = shiller(folder)
    y = (s.Dividend / s.SP500).ffill().reindex(f.index).ffill() / 12
    return (f['Mkt-RF'] + f['RF'] - y).rename('market')


def tone(folder, last=None):
    """San Francisco Fed daily news sentiment, averaged by month (from 1980), or over the `last` readings of each month. Higher is happier."""
    d = pd.read_excel(folder / 'news_tone.xlsx', sheet_name='Data').set_index('date').iloc[:, 0]
    g = d.groupby(d.index.to_period('M'))
    m = g.apply(lambda x: x.iloc[-last:].mean()) if last else g.mean()
    return m.iloc[:-1].rename('tone')


def worry(folder):
    """Economic Policy Uncertainty, news based, monthly since 1900. Higher is more worried."""
    d = pd.read_csv(folder / 'policy_worry.csv')
    d = d[pd.to_numeric(d.Year, errors='coerce').notna()]
    d.index = pd.PeriodIndex(d.Year.astype(int).astype(str) + '-' + d.Month.astype(int).astype(str).str.zfill(2), freq='M')
    return d.iloc[:, 2].astype(float).rename('worry')


# ---- Measures
def autocorr(x, lag=1):
    x = np.asarray(x, float) - np.mean(x)
    return float((x[lag:] * x[:-lag]).sum() / (x * x).sum())


def falls(price, least=FALL):
    """Every fall of `least` or more. A fall ends once the price is `least`/(1-`least`) above its low (a fifth down
    needs a quarter up), so a long slump with strong rallies counts as several. Recovery is measured to the old high."""
    p, out = np.asarray(price, float), []
    hi = lo = 0
    down = False
    for i in range(1, len(p)):
        if not down:
            if p[i] >= p[hi]:
                hi = i
            elif p[i] <= p[hi] * (1 - least):
                down, lo = True, i
        else:
            if p[i] < p[lo]:
                lo = i
            elif p[i] >= p[lo] / (1 - least):
                out.append((hi, lo))
                down, hi = False, lo + int(np.argmax(p[lo:i + 1]))
    if down:
        out.append((hi, lo))
    done = []
    for hi, lo in out:
        back = np.nonzero(p[lo:] >= p[hi])[0]
        done.append({'start': hi, 'low': lo, 'depth': float(1 - p[lo] / p[hi]), 'down': lo - hi, 'recover': int(back[0]) if len(back) else None})
    return done


def summary(r):
    """The measures, from simple monthly returns."""
    r = np.asarray(r, float)
    p = np.concatenate([[1.0], np.cumprod(1 + r)])
    g, f = np.log1p(r), falls(p)
    year = p[12:] / p[:-12] - 1
    z = (g - g.mean()) / g.std()
    done = [x['recover'] for x in f if x['recover'] is not None]
    return {
        'growth a year': float(p[-1] ** (12 / len(r)) - 1), 'middle month': float(np.median(r)), 'spread a month': float(r.std()),
        'months up': float((r > 0).mean()), 'worst month': float(r.min()), 'best month': float(r.max()),
        'months below -10%': float((r < -0.10).mean()), 'months below -20%': float((r < -0.20).mean()), 'skew': float((z ** 3).mean()), 'fat tails (excess kurtosis)': float((z ** 4).mean() - 3),
        'middle year': float(np.median(year)), 'spread a year': float(year.std()), 'years down': float((year < 0).mean()),
        'month follows month': autocorr(g), 'wild follows wild, 1 month': autocorr(np.abs(g - g.mean())),
        'wild follows wild, 6 months': autocorr(np.abs(g - g.mean()), 6), 'wild follows wild, 12 months': autocorr(np.abs(g - g.mean()), 12),
        'falls of 20%+ per 20 years': len(f) / (len(r) / 240),
        'middle depth': float(np.median([x['depth'] for x in f])) if f else np.nan, 'deepest fall': float(1 - (p / np.maximum.accumulate(p)).min()),
        'middle months down': float(np.median([x['down'] for x in f])) if f else np.nan,
        'middle months to recover': float(np.median(done)) if done else np.nan,
        'time 20%+ below the high': float((p / np.maximum.accumulate(p) <= 0.8).mean()),
    }


def ols(y, *xs, lags=6):
    """Least squares with Newey-West errors. Returns slopes, t values and R2 (constant first)."""
    X = np.column_stack([np.ones(len(y)), *xs])
    y = np.asarray(y, float)
    inv = np.linalg.inv(X.T @ X)
    b = inv @ X.T @ y
    e = y - X @ b
    u = X * e[:, None]
    S = u.T @ u
    for k in range(1, lags + 1):
        G = u[k:].T @ u[:-k]
        S += (1 - k / (lags + 1)) * (G + G.T)
    return b, b / np.sqrt(np.diag(inv @ S @ inv)), 1 - e.var() / y.var()


def surprise(x):
    """What is new in a slow series: the part of each month its own last three months did not foretell (in-sample)."""
    x = np.asarray(x, float)
    X = np.column_stack([np.ones(len(x) - 3), x[2:-1], x[1:-2], x[:-3]])
    e = x[3:] - X @ np.linalg.lstsq(X, x[3:], rcond=None)[0]
    return np.concatenate([[np.nan] * 3, e / e.std()])
