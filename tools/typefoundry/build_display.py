"""Build the JustEdit display originals (families_display.py).

  py -3.13 tools/typefoundry/build_display.py [--only slug,slug] [--ttf-dir DIR] [--jobs N] [--sheets DIR] [--no-manifest]

Writes assets/fonts/originals/<slug>/{<slug>-<key>.woff2, <slug>-<key>.woff, LICENSE, family.json} for every
instance ('400', '700', '400i' ...), then rewrites assets/data/fonts-originals.json and the compact list in
assets/js/le-fonts-originals.js (via build_all.write_manifest, which lists the first twenty and these).
Every TTF and WOFF2 is checked with the OpenType Sanitizer. --sheets DIR renders quick Pillow proofs
(no kerning) for development; the real specimens are rendered in Chromium (tools/typefoundry/display_sheets.py).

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

from families_display import DISPLAY, slug, params  # noqa: E402
from build_all import LICENSE, OUT  # noqa: E402


def build_one(job):
    fam, inst, ttf_dir, respace = job
    from tf.build import build_font
    from fontTools.ttLib import TTFont
    s = slug(fam['name'])
    os.makedirs(os.path.join(OUT, s), exist_ok=True)
    os.makedirs(ttf_dir, exist_ok=True)
    key = inst['key']
    ttf = os.path.join(ttf_dir, '%s-%s.ttf' % (s, key))
    out = os.path.join(OUT, s, '%s-%s.woff2' % (s, key))
    info = build_font(fam, inst['style'], params(fam, inst), ttf, inst=dict(wclass=inst['wclass'], italic=inst['italic']),
                      lock=out if os.path.exists(out) and not respace else None)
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
                woff2_bytes=os.path.getsize(w2), woff_bytes=os.path.getsize(w1), ttf_bytes=os.path.getsize(ttf),
                ots=(ots.returncode, (ots.stdout + ots.stderr).strip()[:300]), ots_woff2=(ots2.returncode, (ots2.stdout + ots2.stderr).strip()[:300]))


def family_json(fam, results):
    from tf.style import DEFAULTS
    s = slug(fam['name'])
    P = dict(DEFAULTS)
    P.update(fam['base'])
    keys = [i['key'] for i in fam['instances']]
    by = {r['key']: r for r in results}
    weights = sorted(set(int(k.rstrip('i')) for k in keys))
    return dict(
        family=fam['name'], slug=s, source='justedit', version='1.000',
        intent='display', collection='display', genre=fam['genre'], feel=fam['feel'], tags=fam['tags'],
        categories=['Display', 'Poster'], refs=fam['refs'], description=fam['description'], concept=fam['concept'], sample=fam['sample'],
        category=fam['category'], weights=weights, italic=any(i['italic'] for i in fam['instances']),
        styles={i['key']: i['style'] for i in fam['instances']},
        license='JustEdit-Proprietary (pending owner decision)',
        files={k: {'woff2': 'assets/fonts/originals/%s/%s' % (s, os.path.basename(by[k]['woff2'])),
                   'woff': 'assets/fonts/originals/%s/%s' % (s, os.path.basename(by[k]['woff']))} for k in keys},
        bytes={k: {'woff2': by[k]['woff2_bytes'], 'woff': by[k]['woff_bytes']} for k in keys},
        metrics=dict(unitsPerEm=1000, ascender=950, descender=-250, lineGap=0, capHeight=P['cap'], xHeight=P['xh']),
        glyphs=by[keys[0]]['glyphs'], kerningPairs={k: by[k]['pairs'] for k in keys},
        built='tools/typefoundry/build_display.py',
        parameters=dict(base=fam['base'], instances={i['key']: i['p'] for i in fam['instances']}),
    )


def proof(results, outdir):
    """Quick development proof per family with Pillow (no kerning)."""
    from PIL import Image, ImageDraw, ImageFont
    os.makedirs(outdir, exist_ok=True)
    fams = {}
    for r in results:
        fams.setdefault(r['slug'], []).append(r)
    lines = ['ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz', '0123456789 &@?!.,;:()-$€£%',
             'ÀÉÎÕÜÇÑ åéîõüçñ ßØæŁź', 'Hamburgefonstiv']
    for s, rs in fams.items():
        H = 120 + len(rs) * (len(lines) * 112 + 40)
        im = Image.new('L', (2400, H), 255)
        d = ImageDraw.Draw(im)
        y = 20
        for r in sorted(rs, key=lambda r: r['key']):
            f = ImageFont.truetype(r['ttf'], 88)
            small = ImageFont.truetype(r['ttf'], 28)
            d.text((20, y), '%s %s' % (s, r['key']), font=small, fill=120)
            y += 40
            for ln in lines:
                d.text((20, y), ln, font=f, fill=0)
                y += 112
            y += 20
        im.save(os.path.join(outdir, s + '.png'))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='')
    ap.add_argument('--ttf-dir', default=os.path.join(tempfile.gettempdir(), 'typefoundry-display'))
    ap.add_argument('--jobs', type=int, default=4)
    ap.add_argument('--sheets', default='')
    ap.add_argument('--no-manifest', action='store_true')
    ap.add_argument('--respace', action='store_true', help='do not keep the shipped widths and kerning')
    a = ap.parse_args()
    only = set(x for x in a.only.split(',') if x)
    fams = [f for f in DISPLAY if not only or slug(f['name']) in only]
    jobs = [(f, i, a.ttf_dir, a.respace) for f in fams for i in f['instances']]
    with ProcessPoolExecutor(max_workers=a.jobs) as ex:
        res = list(ex.map(build_one, jobs))
    bad = [r for r in res if r['ots'][0] != 0 or r['ots_woff2'][0] != 0]
    for f in fams:
        rs = [r for r in res if r['slug'] == slug(f['name'])]
        d = os.path.join(OUT, slug(f['name']))
        with open(os.path.join(d, 'family.json'), 'w', encoding='utf-8') as fh:
            json.dump(family_json(f, rs), fh, indent=1, ensure_ascii=False, default=list)
            fh.write('\n')
        with open(os.path.join(d, 'LICENSE'), 'w', encoding='utf-8') as fh:
            fh.write(LICENSE.format(name=f['name']))
    for r in res:
        print('%-14s %-4s glyphs=%d kern=%d woff2=%6d woff=%6d  ots=%s/%s' % (r['slug'], r['key'], r['glyphs'], r['pairs'], r['woff2_bytes'], r['woff_bytes'], r['ots'][0], r['ots_woff2'][0]))
    if a.sheets:
        proof(res, a.sheets)
    if bad:
        for r in bad:
            print('OTS FAILED', r['slug'], r['key'], r['ots'], r['ots_woff2'])
        sys.exit(1)
    if not a.no_manifest:
        import build_all
        build_all.write_manifest()


if __name__ == '__main__':
    main()
