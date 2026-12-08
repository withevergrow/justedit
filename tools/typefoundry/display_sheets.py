"""Specimen sheets for the display originals, rendered in Chromium (the renderer users see).

  py -3.13 tools/typefoundry/display_sheets.py OUTDIR
  node tools/typefoundry/shoot.js OUTDIR/<slug>.html OUTDIR/<slug>.png 1200      (one per family, plus all.html)

Writes one HTML page per family (fonts embedded as data URLs, so file:// works) and all.html, a
contact sheet of the whole set. docs/fonts-display/ keeps WebP copies of the shots.
"""
import base64
import html
import io
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
from families_display import DISPLAY, slug  # noqa: E402

PALETTES = [('#141318', '#F7F3EA', '#E8B04B'), ('#F4EEE3', '#17131F', '#C2410C'), ('#0F2A2E', '#F2F7F2', '#7FD1B9'),
            ('#2A1530', '#FFE9F3', '#FF7AB6'), ('#F6E7C8', '#1E1A16', '#2F5D50'), ('#101820', '#E9F1FF', '#5AA9FF')]


def face_css(fam):
    s = slug(fam['name'])
    out = []
    for inst in fam['instances']:
        k = inst['key']
        p = os.path.join(ROOT, 'assets', 'fonts', 'originals', s, '%s-%s.woff2' % (s, k))
        b64 = base64.b64encode(open(p, 'rb').read()).decode()
        out.append('@font-face{font-family:"%s";font-weight:%d;font-style:%s;src:url(data:font/woff2;base64,%s) format("woff2")}'
                   % (fam['name'], int(k.rstrip('i')), 'italic' if k.endswith('i') else 'normal', b64))
    return '\n'.join(out)


BASE_CSS = '''*{box-sizing:border-box;margin:0}body{font-family:system-ui,sans-serif;background:#ddd}
.sheet{width:1200px;padding:56px 64px 48px;position:relative;overflow:hidden}
.meta{display:flex;justify-content:space-between;font:600 15px/1.3 system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;opacity:.8}
.big{font-size:180px;line-height:.95;margin:36px 0 26px;word-break:break-word}
.row{font-size:58px;line-height:1.12;margin:6px 0;word-break:break-all}
.small{font-size:30px;line-height:1.3;margin-top:18px}
.styles{display:flex;gap:28px;flex-wrap:wrap;margin-top:20px;font-size:44px}
.foot{margin-top:28px;font:500 15px/1.5 system-ui,sans-serif;opacity:.75;max-width:900px}
.tile{width:585px;height:250px;padding:22px 26px;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden}
.tile .n{font:600 13px/1 system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;opacity:.75}
.tile .s{font-size:92px;line-height:1;white-space:nowrap}
.grid{display:flex;flex-wrap:wrap;gap:10px;width:1200px;padding:10px;background:#0b0b0d}
'''


def sheet(fam, i):
    bg, fg, ac = PALETTES[i % len(PALETTES)]
    e = html.escape
    n = fam['name']
    styles = ''.join('<span style="font-weight:%d;font-style:%s">%s %s</span>' % (int(x['key'].rstrip('i')), 'italic' if x['italic'] else 'normal', e(n), e(x['style']))
                     for x in fam['instances'])
    big = fam['sample']
    return ('<!doctype html><meta charset="utf-8"><style>%s\n%s</style><div class="sheet" style="background:%s;color:%s">'
            '<div class="meta"><span>%s</span><span style="color:%s">JustEdit originals · %s</span></div>'
            '<div class="big" style="font-family:\'%s\';color:%s">%s</div>'
            '<div class="row" style="font-family:\'%s\'">ABCDEFGHIJKLMNOPQRSTUVWXYZ</div>'
            '<div class="row" style="font-family:\'%s\'">abcdefghijklmnopqrstuvwxyz</div>'
            '<div class="row" style="font-family:\'%s\'">0123456789 &amp;@?!$€£%%()«»</div>'
            '<div class="small" style="font-family:\'%s\'">Größe · Łódź · Ærøskøbing · Señora Çağlar · Île-de-France · Šťastný</div>'
            '<div class="styles" style="font-family:\'%s\'">%s</div>'
            '<p class="foot">%s</p></div>') % (
        BASE_CSS, face_css(fam), bg, fg, e(fam['genre']), ac, e(n), e(n), ac, e(big), e(n), e(n), e(n), e(n), e(n), styles, e(fam['concept']))


def contact():
    css = '\n'.join(face_css(f) for f in DISPLAY)
    tiles = []
    for i, f in enumerate(DISPLAY):
        bg, fg, ac = PALETTES[i % len(PALETTES)]
        tiles.append('<div class="tile" style="background:%s;color:%s"><span class="n">%s · %s</span><span class="s" style="font-family:\'%s\'">%s</span></div>'
                     % (bg, fg, html.escape(f['name']), html.escape(f['genre']), f['name'], html.escape(f['sample'])))
    fit = ('<script>document.fonts.ready.then(function(){document.querySelectorAll(".s").forEach(function(e){var z=92;'
           'while(e.scrollWidth>e.clientWidth&&z>30){z-=2;e.style.fontSize=z+"px";}});document.body.setAttribute("data-fit","1")})</script>')
    return '<!doctype html><meta charset="utf-8"><style>%s\n%s</style><div class="grid">%s</div>%s' % (BASE_CSS, css, ''.join(tiles), fit)


def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    for i, f in enumerate(DISPLAY):
        io.open(os.path.join(out, slug(f['name']) + '.html'), 'w', encoding='utf-8').write(sheet(f, i))
    io.open(os.path.join(out, 'all.html'), 'w', encoding='utf-8').write(contact())
    print(json.dumps([slug(f['name']) for f in DISPLAY]))


if __name__ == '__main__':
    main()
