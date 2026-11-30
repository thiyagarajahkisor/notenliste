#!/bin/bash
# Usage: bash rename.sh "<Neuer Name>"  (benennt die sichtbare App um; Drive-Ordner bleibt "Notenliste")
N="$1"; cd "$(dirname "$0")"
python3 - "$N" <<'PY'
import sys,re
n=sys.argv[1]
def sub(p, pairs):
    s=open(p).read()
    for a,b in pairs: s=re.sub(a,b,s)
    open(p,'w').write(s)
sub('src/App.jsx',[(r'(data-app-name>)[^<]*(</div>)', r'\1'+n+r'\2'),
                   (r'(<MonitorDown size=\{18\} />)[^<{]* installieren', r'\1'+n+' installieren')])
sub('build.sh',[(r'<title>[^<]*</title>','<title>'+n+'</title>'),(r'(apple-mobile-web-app-title" content=")[^"]*', r'\1'+n)])
sub('public/manifest.webmanifest',[(r'("name": ")[^"]*', r'\1'+n),(r'("short_name": ")[^"]*', r'\1'+n)])
PY
