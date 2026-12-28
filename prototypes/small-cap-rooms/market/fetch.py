# PROTOTYPE - NOT FOR PRODUCTION
# Question: what does the real US market do, and can a small model copy it?
# Date: 2026-12-28
"""Download the market data to a folder OUTSIDE the project and check what arrived.

    python3 fetch.py --to /some/folder/outside/the/project

Several sources forbid passing their rows on (see README.md), so nothing here is ever saved in the project.
A source that refuses is reported and left alone. No personal details are sent.
"""
import argparse, concurrent.futures as cf, csv, datetime as dt, hashlib, io, json, pathlib, sys, time, urllib.request, zipfile

GIT = 'https://raw.githubusercontent.com/'
FRED = 'https://fred.stlouisfed.org/graph/fredgraph.csv?id='
FRENCH = 'https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/'
# file name -> (address, text that must appear near the top, fewest rows)
SOURCES = {
    'shiller.csv': (GIT + 'datasets/s-and-p-500/main/data/data.csv', 'Date,SP500,Dividend', 1800),
    'sp500_daily.csv': (FRED + 'SP500', 'observation_date,SP500', 2400),
    'dow_daily.csv': (FRED + 'DJIA', 'observation_date,DJIA', 2400),
    'members.csv': (GIT + 'datasets/s-and-p-500-companies/main/data/constituents.csv', 'Symbol,Security,GICS Sector', 490),
    'companies.csv': (GIT + 'plotly/datasets/master/all_stocks_5yr.csv', 'date,open,high,low,close,volume,Name', 600000),
    'news_tone.xlsx': ('https://www.frbsf.org/wp-content/uploads/news_sentiment_data.xlsx', None, 0),
    'policy_worry.csv': ('https://www.policyuncertainty.com/media/US_Policy_Uncertainty_Data.csv', 'Year,Month,', 1400),
    'us_market.zip': (FRENCH + 'F-F_Research_Data_Factors_CSV.zip', None, 0),
    'industries.zip': (FRENCH + '49_Industry_Portfolios_CSV.zip', None, 0),
}


def get(name):
    """Download one source once. Returns (name, bytes) or (name, the reason it failed)."""
    try:
        with urllib.request.urlopen(SOURCES[name][0], timeout=80) as r:
            return name, r.read()
    except Exception as e:  # reported below; never retried another way
        return name, f'{type(e).__name__}: {e}'


def site(names):
    """Files from one site, one after another with a pause: FRED's robots file asks for a second between requests."""
    out = []
    for n in names:
        if out:
            time.sleep(2)
        out.append(get(n))
    return out


def check(name, data):
    """A list of what is wrong with a file; empty when it is fine."""
    _, head, least = SOURCES[name]
    if name.endswith(('.zip', '.xlsx')):
        try:
            z = zipfile.ZipFile(io.BytesIO(data))
            return [] if z.testzip() is None else ['damaged archive']
        except zipfile.BadZipFile:
            return ['not an archive (a refusal page?)']
    text, bad = data.decode('utf-8-sig', 'replace'), []
    if not text.startswith(head):
        return [f'unexpected first line: {text[:60]!r}']
    rows = list(csv.reader(io.StringIO(text)))[1:]
    if len(rows) < least:
        bad.append(f'only {len(rows)} rows, expected {least} or more')
    if name in ('shiller.csv', 'sp500_daily.csv', 'dow_daily.csv'):
        days = [r[0] for r in rows]
        if days != sorted(set(days)):
            bad.append('dates out of order or repeated')
        if any(float(r[1]) <= 0 for r in rows if r[1]):
            bad.append('a price of zero or less')
        if (dt.date.today() - dt.date.fromisoformat(days[-1])).days > 70:
            bad.append(f'stale: ends {days[-1]}')
    return bad


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument('--to', required=True, type=pathlib.Path)
    to = a.parse_args().to.resolve()
    here = pathlib.Path(__file__).resolve()
    project = next((p for p in here.parents if (p / '.git').exists()), here.parent)
    if to == project or project in to.parents:
        sys.exit('Choose a folder outside the project: these rows may not be kept in it.')
    to.mkdir(parents=True, exist_ok=True)
    log, failed = {}, False
    sites = {}
    for name, s in SOURCES.items():
        sites.setdefault(s[0].split('/')[2], []).append(name)
    with cf.ThreadPoolExecutor(5) as pool:
        for name, data in (x for got in pool.map(site, sites.values()) for x in got):
            bad = [data] if isinstance(data, str) else check(name, data)
            print(f'{"BAD " if bad else "ok  "} {name:18} {"; ".join(bad) if bad else f"{len(data):,} bytes"}')
            failed |= bool(bad)
            if not bad:
                (to / name).write_bytes(data)
                log[name] = {'from': SOURCES[name][0], 'on': dt.date.today().isoformat(), 'sha256': hashlib.sha256(data).hexdigest()}
    (to / 'log.json').write_text(json.dumps(log, indent=1))
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
