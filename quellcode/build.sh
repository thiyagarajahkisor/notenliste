# Baut die PWA nach dist/. Client-ID: CLIENT_ID=... bash build.sh
set -e
cd "$(dirname "$0")"
rm -rf dist && mkdir -p dist && cp -r public/* dist/
VERSION=$(date +%Y%m%d%H%M%S)
npx esbuild src/App.jsx --bundle --minify --format=iife --jsx=automatic \
  --define:process.env.NODE_ENV='"production"' --define:__CLIENT_ID__="\"${CLIENT_ID:-}\"" \
  --outfile=dist/app.js --log-level=warning
npx tailwindcss -i src/input.css -o dist/app.css --minify 2>/dev/null
sed -i "s/__VERSION__/$VERSION/" dist/sw.js
cat > dist/index.html <<H
<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Notenliste</title>
<meta name="description" content="Unterricht bewerten, Noten führen, Entwicklung verfolgen">
<meta name="theme-color" content="#0c4a6e">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Notenliste">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/svg+xml" href="icons/favicon.svg">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap">
<link rel="stylesheet" href="app.css?v=$VERSION">
<style>html,body{margin:0;height:100%}:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}[hidden]{display:none!important}img{max-width:100%}</style>
</head>
<body>
<div id="root"></div>
<script src="app.js?v=$VERSION"></script>
<script>if('serviceWorker' in navigator){addEventListener('load',function(){navigator.serviceWorker.register('sw.js')})}</script>
</body>
</html>
H
touch dist/.nojekyll
ls dist
