# Download chosen photos. python scripts/gen-media/px-fetch.py pick.json dir   pick: {name: largeImageURL}
import json, os, sys, urllib.request
src = json.load(open(sys.argv[1])); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
for k, u in src.items():
    f = os.path.join(out, k + '.' + u.rsplit('.', 1)[1])
    if os.path.exists(f): continue
    b = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=60).read(); open(f, 'wb').write(b); print(k, len(b))
