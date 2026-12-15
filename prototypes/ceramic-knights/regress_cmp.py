#!/usr/bin/env python3
# PROTOTYPE - NOT FOR PRODUCTION
"""python3 regress_cmp.py <tagA> <tagB> -- before/after table from out/regress/<tag>/ raw outputs."""
import os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
PROBE_KEYS = ['ALL arms', 'BLADE torso', 'BLADE head', 'BLADE arm', 'ARMS arm-arm',
              'GRIP hand off its slot >1cm', 'GRIP l >4cm',
              'ALL tip', 'ALL hl', 'ALL hr', 'ALL el', 'ALL er']
JERK = ['ALL tip', 'ALL hl', 'ALL hr', 'ALL el', 'ALL er']


def read(p):
    return open(p).read() if os.path.exists(p) else None


def parse(tag):
    d = os.path.join(HERE, 'out', 'regress', tag)
    r = {'errors': False}
    tot = dict(falls=0, attacks=0, landed=0, parried=0, blocked=0, bound=0, impaled=0)
    ms, secs = [], 0
    for f in ('sim_s7.txt', 'sim_s31.txt'):
        t = read(os.path.join(d, f))
        if t is None:
            r['errors'] = True; continue
        m = re.search(r'=== \d+ pair\(s\), ([\d.]+) s sim', t)
        for p in re.finditer(r'falls (\d+) .*?attacks (\d+) landed (\d+) parried (\d+) blocked (\d+) bound (\d+) impaled (\d+) \| ([\d.]+) ms/step', t):
            for k, v in zip(tot, p.groups()[:7]): tot[k] += int(v)
            ms.append(float(p.group(8)))
            secs += float(m.group(1)) if m else 0
        if 'no page errors' not in t: r['errors'] = True
    mins = secs / 60 or 1
    r['landed %'] = 100 * tot['landed'] / tot['attacks'] if tot['attacks'] else 0
    r['attacks/min'] = tot['attacks'] / mins
    r['par+blk+bind/min'] = (tot['parried'] + tot['blocked'] + tot['bound']) / mins
    r['falls/min'] = tot['falls'] / mins
    r['impaled'] = tot['impaled']
    r['ms/step'] = sum(ms) / len(ms) if ms else float('nan')
    t = read(os.path.join(d, 'probe.txt')) or ''
    if 'no page errors' not in t: r['errors'] = True
    for k in PROBE_KEYS:
        m = re.search(r'^' + re.escape(k) + r'\s+frames\s+\d+\s+bad\s+([\d.]+)%', t, re.M)
        r[k + ' %'] = float(m.group(1)) if m else float('nan')
    c = read(os.path.join(d, 'clip.txt'))
    if c is not None:
        # armour_clip format unknown at authoring time: keep lines mentioning total(s)/ALL
        r['clip'] = [l.strip() for l in c.splitlines() if re.search(r'total|^ALL', l, re.I)][:8] or c.strip().splitlines()[-3:]
    rt = read(os.path.join(d, 'runtime_s.txt'))
    r['runtime s'] = float(rt) if rt else float('nan')
    return r


def main():
    a, b = sys.argv[1], sys.argv[2]
    A, B = parse(a), parse(b)
    keys = ['landed %', 'attacks/min', 'par+blk+bind/min', 'falls/min', 'impaled', 'ms/step'] + [k + ' %' for k in PROBE_KEYS] + ['runtime s']
    print(f"{'metric':32} {a:>10} {b:>10} {'delta':>9}")
    for k in keys:
        x, y = A[k], B[k]
        print(f"{k:32} {x:10.2f} {y:10.2f} {y - x:+9.2f}")
    print(f"{'page errors':32} {('yes' if A['errors'] else 'no'):>10} {('yes' if B['errors'] else 'no'):>10}")
    for tg, R in ((a, A), (b, B)):
        if 'clip' in R:
            print(f'armour_clip [{tg}]:'); [print('  ' + l) for l in R['clip']]
    flags = []
    if B['errors']: flags.append(f'page errors in {b}')
    if A['landed %'] and B['landed %'] < 0.75 * A['landed %']: flags.append(f"landed % down >25% rel ({A['landed %']:.1f} -> {B['landed %']:.1f})")
    for k in JERK:
        if B[k + ' %'] - A[k + ' %'] > 5: flags.append(f"jerk {k} up {B[k + ' %'] - A[k + ' %']:.1f} pts")
    if B['ms/step'] > 1.5 * A['ms/step']: flags.append(f"ms/step up >50% ({A['ms/step']:.3f} -> {B['ms/step']:.3f})")
    print('REGRESSIONS:' if flags else 'no regressions flagged')
    for f in flags: print('  ! ' + f)
    sys.exit(1 if flags else 0)


if __name__ == '__main__':
    main()
