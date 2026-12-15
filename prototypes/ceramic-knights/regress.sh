#!/usr/bin/env bash
# PROTOTYPE - NOT FOR PRODUCTION
# ./regress.sh <tag>  -- build site, run sim_r2 (120 s, seeds 7 & 31, 1 pair), probe (60 s, seed 7),
# and armour_clip.js (60 s, seed 7) if present. Raw outputs go to out/regress/<tag>/.
# Compare two runs with: python3 regress_cmp.py <tagA> <tagB>
set -u
cd "$(dirname "$0")"
TAG=${1:?usage: regress.sh <tag>}
D=out/regress/$TAG; mkdir -p "$D"
T0=$(date +%s)
python3 build_site.py > "$D/build.txt" 2>&1 || { echo "build failed, see $D/build.txt"; exit 1; }
QUIET=1 PACE=brisk node sim_r2.js 120 7 1 > "$D/sim_s7.txt" 2>&1 &
QUIET=1 PACE=brisk node sim_r2.js 120 31 1 > "$D/sim_s31.txt" 2>&1 &
node probe.js 60 7 > "$D/probe.txt" 2>&1 &
if [ -e armour_clip.js ] || [ -d out/clip ]; then
  if [ -e armour_clip.js ]; then node armour_clip.js 60 7 > "$D/clip.txt" 2>&1 & else echo "out/clip exists but armour_clip.js missing" > "$D/clip.txt"; fi
fi
wait
echo "$(( $(date +%s) - T0 ))" > "$D/runtime_s.txt"
echo "regress $TAG done in $(cat "$D/runtime_s.txt") s -> $D"
