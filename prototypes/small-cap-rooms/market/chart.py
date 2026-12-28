# PROTOTYPE - NOT FOR PRODUCTION
# Question: how far is the game's market from the real one?
# Date: 2026-12-28
"""Two pictures (needs matplotlib).   python3 chart.py --data FOLDER --game FOLDER/game.json"""
import argparse, json, pathlib, sys
sys.dont_write_bytecode = True
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import measures as ms
import model as md

BLUE, RED, GREY = '#2563a8', '#c2412d', '#9aa3ad'
plt.rcParams.update({'font.size': 11, 'axes.spines.top': False, 'axes.spines.right': False, 'axes.titlesize': 12, 'axes.titlelocation': 'left'})


def slides(r, far):
    """Each fall of 20% or more, from its high, as percent below it."""
    p = np.r_[1, np.cumprod(1 + r)]
    return [p[x['start']:x['start'] + far + 1] / p[x['start']] - 1 for x in ms.falls(p) if x['start'] + far < len(p)]


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--data', required=True, type=pathlib.Path)
    a.add_argument('--game', required=True, type=pathlib.Path)
    a = a.parse_args()
    here, r, J = pathlib.Path(__file__).resolve().parent, ms.market(a.data), json.loads(a.game.read_text())
    M, far = json.loads((here / 'model.json').read_text()), 36
    sim = md.simulate(M, 240, 200, md.SEED)[0]
    game = [np.array(x['p'])[:, J['FUND']] for x in J['runs'][:200]]
    sets = [('Real US market since 1926', slides(r.values, far), BLUE), ('Fitted model', [s for x in sim for s in slides(x, far)], BLUE), ('The game today', [s for p in game for s in slides(p[1:] / p[:-1] - 1, far)], RED)]
    fig, ax = plt.subplots(1, 3, figsize=(12, 4.3), sharey=True)
    for x, (name, s, color) in zip(ax, sets):
        for q in s[:60]:
            x.plot(q * 100, color=color, alpha=.35 if len(s) < 60 else .13, lw=1.2)
        x.plot(np.median(s, axis=0) * 100, color='black', lw=2.5)
        x.set_title(f'{name} ({len(s)} falls)')
        x.set_xlabel('months after the high')
        x.set_xlim(0, far)
        x.set_ylim(-90, 45)
        x.axhline(0, color=GREY, lw=.8)
    ax[0].set_ylabel('% from the high')
    fig.suptitle('Falls of 20% or more: real ones mostly build over many months, crashes in the game come in one. Black: the middle path', x=.01, ha='left')
    fig.tight_layout()
    fig.savefig(here / 'falls.png', dpi=110)

    t = ms.tone(a.data)
    d = pd.DataFrame({'new': ms.surprise(ms.tone(a.data, last=7)), 'r': r.reindex(t.index)}, index=t.index)
    d['next'] = d.r.shift(-1)
    d = d.dropna()
    g = d.groupby(pd.qcut(d.new, 5, labels=False))
    print('market by fifth of the news surprise: same month ' + ' '.join(f'{v:+.1%}' for v in g.r.mean()) + ', month after ' + ' '.join(f'{v:+.1%}' for v in g.next.mean()))
    fig, ax = plt.subplots(1, 2, figsize=(9.5, 4.2), sharey=True)
    for x, col, name in zip(ax, ('r', 'next'), ('The SAME month', 'The month AFTER')):
        m, e = g[col].mean() * 100, g[col].sem() * 200
        x.bar(range(5), m, yerr=e, color=[RED, *[GREY] * 3, BLUE], capsize=4)
        x.set_xticks(range(5), ['worst\nnews', '', 'usual', '', 'best\nnews'])
        x.axhline(d.r.mean() * 100, color='black', lw=1, ls='--')
        x.set_title(name)
    ax[0].set_ylabel('average market move, %')
    fig.suptitle('News and prices move together, but news does not foretell the next month\n(1980 to 2026, months in five equal groups; dashed: all months; bars: two standard errors)', x=.01, ha='left', fontsize=11)
    fig.tight_layout()
    fig.savefig(here / 'news.png', dpi=110)


if __name__ == '__main__':
    main()
