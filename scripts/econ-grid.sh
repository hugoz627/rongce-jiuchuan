#!/bin/bash
# 用法：scripts/_grid.sh 输出目录 [MONTHS] [SEEDS] [SC] [DIFFS]
out=$1; mkdir -p $out
M=${2:-36}; SEEDS=${3:-1,2,3,4,5,6}; SC=${4:-0}; DIFFS=${5:-"easy normal hard"}
for d in $DIFFS; do for k in casual delegate expert; do
  (KIND=$k DIFF=$d SC=$SC SEEDS=$SEEDS MONTHS=$M npx tsx scripts/econ-curve.ts $out/$k-$d.json > $out/$k-$d.txt 2>&1 &)
done; done
