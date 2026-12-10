#!/bin/sh
# Builds dist/netlab.html (artifact body) and index.html (standalone page)
cd "$(dirname "$0")"
mkdir -p dist
python3 - <<'PY'
src=lambda f:open('src/'+f).read()
js='\n'.join(src(f) for f in ['sim.js','scenario.js','cli.js','gfx.js','world.js','ui.js'])
assert '</script' not in js
body=src('shell.html').replace('/*CSS*/',src('style.css')).replace('/*JS*/','{\n'+js+'\n}')
open('dist/netlab.html','w').write(body)
full='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="author" content="Zia Khan"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}</style></head><body>'+body+'</body></html>'
open('index.html','w').write(full)
print(len(body),'bytes')
PY
