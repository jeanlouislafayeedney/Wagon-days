"""Turn the Expo web export (dist/) into an installable iPhone home-screen app."""
import json, os
from PIL import Image
D = 'dist'; BASE = '/Wagon-days/'
icon = Image.open('assets/icon.png').convert('RGB')
for size, name in [(180, 'apple-touch-icon.png'), (192, 'icon-192.png'), (512, 'icon-512.png')]:
    icon.resize((size, size), Image.LANCZOS).save(os.path.join(D, name))
json.dump({
    'name': 'Wagon Days', 'short_name': 'Wagon Days', 'start_url': BASE, 'scope': BASE,
    'display': 'standalone', 'background_color': '#E8A33B', 'theme_color': '#E8A33B',
    'icons': [{'src': BASE + 'icon-192.png', 'sizes': '192x192', 'type': 'image/png'},
              {'src': BASE + 'icon-512.png', 'sizes': '512x512', 'type': 'image/png'}],
}, open(os.path.join(D, 'manifest.json'), 'w'), indent=2)
p = os.path.join(D, 'index.html'); h = open(p).read()
h = h.replace('initial-scale=1, shrink-to-fit=no', 'initial-scale=1, maximum-scale=1, viewport-fit=cover')
tags = f'''<link rel="manifest" href="{BASE}manifest.json">
<link rel="apple-touch-icon" href="{BASE}apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Wagon Days">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<style>html,body{{background:#EDF2F4;overscroll-behavior:none;-webkit-tap-highlight-color:transparent}}</style>
'''
if 'rel="manifest"' not in h: h = h.replace('</head>', tags + '</head>')
open(p, 'w').write(h)
open(os.path.join(D, '.nojekyll'), 'w').close()
print('web post-build done')
