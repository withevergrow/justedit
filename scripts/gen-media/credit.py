# Add or replace one entry in assets/photos/pages/credits.json (keyed by file, relative to the repo root).
# python scripts/gen-media/credit.py <file> <source> <origin: page URL or model> <licence> <edits> [--for requester] [--credits path]
import json, os, sys
F = sys.argv[sys.argv.index('--credits') + 1] if '--credits' in sys.argv else 'assets/photos/pages/credits.json'
d = json.load(open(F, encoding='utf-8')) if os.path.exists(F) else {'note': 'Pictures and clips made by scripts/gen-media/ for the redesign.', 'files': []}
f, src, origin, lic, edits = sys.argv[1:6]
e = {'file': f.replace('\\', '/'), 'source': src, 'origin': origin, 'license': lic, 'edited': edits}
if '--for' in sys.argv: e['for'] = sys.argv[sys.argv.index('--for') + 1]
d['files'] = [x for x in d['files'] if x['file'] != e['file']] + [e]
d['files'].sort(key=lambda x: x['file'])
os.makedirs(os.path.dirname(F), exist_ok=True)
json.dump(d, open(F, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
print('credited', e['file'])
