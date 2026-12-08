# Pixabay search: {name: query} -> {name: [preview urls]} plus {name: [[id, largeImageURL, w, h, pageURL, tags]]}.
# python scripts/gen-media/px-search.py queries.json out.json   (names starting "f-" ask for wide photos, "v-" for tall)
import json, os, sys, urllib.request, urllib.parse
KEY = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'secrets', 'pixabay.key.json')))
KEY = KEY.get('apiKey') or KEY.get('key') or KEY.get('PIXABAY_API_KEY')
Q = json.load(open(sys.argv[1]))
out, ids = {}, {}
for name, q in Q.items():
    opts = {'key': KEY, 'q': q, 'image_type': 'photo', 'per_page': 15, 'safesearch': 'true', 'order': 'popular'}
    if name.startswith('f-'): opts.update({'orientation': 'horizontal', 'min_width': 2400})
    if name.startswith('v-'): opts.update({'orientation': 'vertical'})
    u = 'https://pixabay.com/api/?' + urllib.parse.urlencode(opts)
    try:
        j = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=30))
    except Exception as e:
        print('fail', name, str(e)[:80].replace(KEY, '[key]')); continue
    out[name] = [h['webformatURL'] for h in j['hits']]
    ids[name] = [[h['id'], h['largeImageURL'], h.get('imageWidth'), h.get('imageHeight'), h.get('pageURL'), h.get('tags')] for h in j['hits']]
    print(name, len(out[name]))
json.dump(out, open(sys.argv[2], 'w'), indent=1)
json.dump(ids, open(sys.argv[2].replace('.json', '-ids.json'), 'w'), indent=1)
