#!/bin/bash
# suite.sh <repo> <saida>
S=$(dirname "$0"); cd "$1"; mkdir -p "$2"; : > "$2/codigos.tsv"
node -e 'console.log(require("./package.json").scripts.teste.split("&&").map(s=>s.trim()).filter(s=>!s.includes("teste-desempenho")).join("\n"))' > "$2/lista.txt"
xargs -a "$2/lista.txt" -d '\n' -P 4 -I{} bash "$S/um.sh" "$2" "{}"
echo FIM >> "$2/codigos.tsv"
