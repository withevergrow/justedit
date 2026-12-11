"""Build the second display set of JustEdit originals (families_set2.py).

  python tools/typefoundry/build_set2.py [--only slug,slug] [--jobs N] [--ttf-dir DIR] [--no-manifest]

Writes assets/fonts/originals/<slug>/<slug>-<key>.woff2 and .woff (key 400, 700, 400i ...), LICENSE and family.json,
then appends the set to assets/data/fonts-originals.json (entries marked "set": "display-2", replaced on every run,
the other entries are left as they are) and refreshes the compact list between the set-2 markers in
assets/js/le-fonts-originals.js. Every TTF and WOFF2 is checked with the OpenType Sanitizer.

The letters are out in saved designs, so a rebuild keeps every advance width and the kerning of the files already in
assets/fonts/originals and redraws only the ink. --respace lets go of them (do that only for a face nobody has used).
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile
from concurrent.futures import ProcessPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)

from families_set2 import SET2, slug, params  # noqa: E402

OUT = os.path.join(ROOT, 'assets', 'fonts', 'originals')
SET_ID = 'display-2'
LICENSE = """JustEdit Originals: {name}
Copyright (c) 2026 JustEdit. All rights reserved.

This typeface is original work made with the JustEdit type tools (tools/typefoundry, set 2:
constructed outlines or hand-drawn pixel bitmaps). No outlines were copied, traced or measured from
any existing font.

It is bundled for use within JustEdit: you may use it in designs you make with
JustEdit and in the files you export from it (images, PDFs and prints), for
personal and commercial work, without attribution.

Redistributing the font files themselves, or using them outside JustEdit, is not
permitted while the owner decides on a public licence (for example the SIL Open Font
License 1.1).
"""


def build_one(job):
    fam, inst, ttf_dir, respace = job
    from fontTools.ttLib import TTFont
    s = slug(fam['name'])
    os.makedirs(os.path.join(OUT, s), exist_ok=True)
    os.makedirs(ttf_dir, exist_ok=True)
    key = inst['key']
    ttf = os.path.join(ttf_dir, '%s-%s.ttf' % (s, key))
    p = params(fam, inst)
    if fam['engine'] == 'pixel':
        from set2.pixel import build_pixel
        info = build_pixel(fam, inst['style'], inst['wclass'], p.get('pixel', 'square'), ttf, p.get('grow', 0.42))
    else:
        from set2.build import build_instance
        out = os.path.join(OUT, s, '%s-%s.woff2' % (s, key))
        info = build_instance(fam, inst['style'], inst['wclass'], inst['italic'], p, ttf, lock=out if os.path.exists(out) and not respace else None)
    f = TTFont(ttf)
    f.flavor = 'woff2'
    w2 = os.path.join(OUT, s, '%s-%s.woff2' % (s, key))
    f.save(w2)
    f = TTFont(ttf)
    f.flavor = 'woff'
    w1 = os.path.join(OUT, s, '%s-%s.woff' % (s, key))
    f.save(w1)
    ots = subprocess.run([sys.executable, '-m', 'ots', ttf], capture_output=True, text=True)
    ots2 = subprocess.run([sys.executable, '-m', 'ots', w2], capture_output=True, text=True)
    return dict(slug=s, key=key, ttf=ttf, woff2=w2, woff=w1, glyphs=info['glyphs'], pairs=info['pairs'],
                missing=info.get('missing', []),
                woff2_bytes=os.path.getsize(w2), woff_bytes=os.path.getsize(w1),
                ots=(ots.returncode, (ots.stdout + ots.stderr).strip()[:300]),
                ots_woff2=(ots2.returncode, (ots2.stdout + ots2.stderr).strip()[:300]))


def family_json(fam, results):
    s = slug(fam['name'])
    keys = [i['key'] for i in fam['instances']]
    byk = {r['key']: r for r in results}
    files = {k: {'woff2': 'assets/fonts/originals/%s/%s' % (s, os.path.basename(byk[k]['woff2'])),
                 'woff': 'assets/fonts/originals/%s/%s' % (s, os.path.basename(byk[k]['woff']))} for k in keys if k in byk}
    styles = [{'key': i['key'], 'style': i['style'], 'weight': i['wclass'], 'italic': i['italic']} for i in fam['instances']]
    base = dict(fam['base'])
    p0 = params(fam, fam['instances'][0])
    return dict(
        family=fam['name'], slug=s, source='justedit', version='1.000', set=SET_ID,
        intent='poster', collection='JustEdit originals', genre=fam['genre'], ref=fam['ref'],
        feel=fam['feel'], tags=fam['tags'], categories=fam['categories'],
        description=fam['description'], sample=fam['sample'], uses=fam['uses'], concept=fam['concept'],
        category=fam['category'], weights=sorted(set(i['wclass'] for i in fam['instances'])),
        italic=any(i['italic'] for i in fam['instances']), styles=styles,
        license='JustEdit-Proprietary (pending owner decision)', files=files,
        bytes={k: {'woff2': byk[k]['woff2_bytes'], 'woff': byk[k]['woff_bytes']} for k in keys if k in byk},
        metrics=dict(unitsPerEm=1000, ascender=950, descender=-250, lineGap=0,
                     capHeight=p0.get('cap', 700), xHeight=p0.get('xh', 510)),
        build=dict(engine=fam['engine'], tool='tools/typefoundry/build_set2.py'),
    )


MANIFEST_KEYS = ('family', 'slug', 'source', 'version', 'set', 'intent', 'collection', 'genre', 'ref', 'feel', 'tags',
                 'categories', 'description', 'sample', 'uses', 'category', 'weights', 'italic', 'styles', 'license',
                 'files', 'bytes')
COMPACT_KEYS = ('family', 'slug', 'intent', 'feel', 'description', 'category', 'weights', 'italic', 'files', 'tags',
                'categories', 'genre', 'sample')


def write_manifest():
    fams = []
    for f in SET2:
        with open(os.path.join(OUT, slug(f['name']), 'family.json'), encoding='utf-8') as fh:
            m = json.load(fh)
        fams.append({k: m[k] for k in MANIFEST_KEYS})
    path = os.path.join(ROOT, 'assets', 'data', 'fonts-originals.json')
    with open(path, encoding='utf-8') as fh:
        data = json.load(fh)
    data['families'] = [f for f in data['families'] if f.get('set') != SET_ID] + fams
    with open(path, 'w', encoding='utf-8', newline='\n') as fh:
        json.dump(data, fh, indent=1, ensure_ascii=False)
        fh.write('\n')
    shim = os.path.join(ROOT, 'assets', 'js', 'le-fonts-originals.js')
    compact = []
    for f in fams:
        c = {k: f[k] for k in COMPACT_KEYS if k in f}
        compact.append(c)
    src = open(shim, encoding='utf-8').read()
    a, b = '/* BEGIN set-2 manifest */', '/* END set-2 manifest */'
    i, j = src.index(a) + len(a), src.index(b)
    src = src[:i] + '\n  var SET2 = ' + json.dumps(compact, separators=(',', ':'), ensure_ascii=False) + ';\n  ' + src[j:]
    with open(shim, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(src)


SET2_GROUP = ('display-2', 'Posters, brands and screens', 'Display set two: geometric, grotesk, rounded, tall, boxy, cut and pixel.',
              'A hairline-to-black geometric with italics, a tight Swiss grotesk, a soft rounded bold, an ultra-tall condensed, '
              'a black with dot counters, a notched retro display, boxy poster caps, a woodcut block and two pixel faces.')


def write_page():
    """Cards for the set on /fonts/, in their own marked block after the generated originals block
    (tools/typefoundry/page.py rewrites only the block between its own markers)."""
    import html as _h
    import page
    p = os.path.join(ROOT, 'fonts', 'index.html')
    src = open(p, encoding='utf-8').read()
    a, b = '<!-- BEGIN originals set-2 -->', '<!-- END originals set-2 -->'
    if a not in src:
        anchor = '<!-- END originals -->'
        k = src.index(anchor) + len(anchor)
        src = src[:k] + '\n' + a + '\n' + b + src[k:]
    key, title, lead, text = SET2_GROUP
    cards = ''.join(page.card(dict(f, intent='display')) for f in SET2)
    body = ('        <section class="fo-group" id="%s" aria-labelledby="fo-%s">\n'
            '          <div class="fo-group-head"><p class="eyebrow">%s</p><h2 id="fo-%s">%s</h2><p>%s</p></div>\n'
            '          <ul class="fo-grid">\n%s          </ul>\n        </section>\n'
            % (key, key, _h.escape(title), key, _h.escape(lead), _h.escape(text), cards))
    i, j = src.index(a) + len(a), src.index(b)
    src = src[:i] + '\n' + body + src[j:]
    with open(p, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(src)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='')
    ap.add_argument('--ttf-dir', default=os.path.join(tempfile.gettempdir(), 'typefoundry-set2'))
    ap.add_argument('--jobs', type=int, default=4)
    ap.add_argument('--no-manifest', action='store_true')
    ap.add_argument('--respace', action='store_true', help='do not keep the shipped widths and kerning')
    a = ap.parse_args()
    only = set(x for x in a.only.split(',') if x)
    fams = [f for f in SET2 if not only or slug(f['name']) in only]
    jobs = [(f, i, a.ttf_dir, a.respace) for f in fams for i in f['instances']]
    with ProcessPoolExecutor(max_workers=a.jobs) as ex:
        res = list(ex.map(build_one, jobs))
    bad = [r for r in res if r['ots'][0] != 0 or r['ots_woff2'][0] != 0]
    for f in fams:
        rs = [r for r in res if r['slug'] == slug(f['name'])]
        meta = family_json(f, rs)
        d = os.path.join(OUT, slug(f['name']))
        with open(os.path.join(d, 'family.json'), 'w', encoding='utf-8', newline='\n') as fh:
            json.dump(meta, fh, indent=1, ensure_ascii=False)
            fh.write('\n')
        with open(os.path.join(d, 'LICENSE'), 'w', encoding='utf-8', newline='\n') as fh:
            fh.write(LICENSE.format(name=f['name']))
    for r in res:
        print('%-12s %-5s glyphs=%d kern=%d woff2=%6d woff=%6d ots=%s/%s%s' % (r['slug'], r['key'], r['glyphs'], r['pairs'], r['woff2_bytes'],
              r['woff_bytes'], r['ots'][0], r['ots_woff2'][0], ('  missing ' + ' '.join('%04X' % c for c in r['missing'])) if r['missing'] else ''))
    if bad:
        for r in bad:
            print('OTS FAILED', r['slug'], r['key'], r['ots'], r['ots_woff2'])
        sys.exit(1)
    if not a.no_manifest:
        write_manifest()
        write_page()


if __name__ == '__main__':
    main()
