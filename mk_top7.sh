#!/bin/bash
# regenerate src/top7.js from src/main.js (shared folding viewer) + Top7 extras
cd /home/claude/web && python3 - <<'PY'
s=open('src/main.js').read()
s=s.replace("fetch('ubq_fold.json')","fetch('top7_fold.json')").replace("./dict/ubq.js","./dict/top7.js").replace("initFormulas('ubq')","initFormulas('top7')").replace("window.__fold =","window.__top7 = window.__fold =")
s+=open('src/top7_extra.part.js').read()
open('src/top7.js','w').write(s)
PY
npx esbuild src/top7.js --bundle --format=esm --minify --target=es2022 --outfile=top7.js
