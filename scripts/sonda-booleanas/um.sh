#!/bin/bash
# um.sh <pasta de saída> <comando inteiro>
out=$1; shift; n=$(echo "$*" | sed 's#tsx scripts/##; s#[ /]#_#g; s#\.ts##')
t0=$(date +%s.%N)
timeout 5400 npx $* > "$out/$n.log" 2>&1; rc=$?
printf '%s\t%s\t%.0f\n' "$rc" "$n" "$(echo "$(date +%s.%N)-$t0"|bc)" >> "$out/codigos.tsv"
