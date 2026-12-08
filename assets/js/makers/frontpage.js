/* Quick maker: newspaper front page of your own news (V3). A made-up masthead in the person's words; body text flows
   through two or three columns and ends with "Continued on page 2" when it does not fit. No real paper's name or look. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;

  var T = {
    broadsheet: { paper: '#F3EFE4', ink: '#171512', muted: '#4A453D', mast: 'Playfair Display', mastW: 700, mastUpper: false, head: 'Libre Baskerville', headW: 700, headUpper: false, body: 'EB Garamond', bodyLH: 1.22, cols: 3, photo: { saturation: -100, contrast: 12, grain: 10 }, rule: '#171512' },
    tabloid: { paper: '#FFFFFF', ink: '#111111', muted: '#3D3D3D', band: '#D21F1B', mast: 'Anton', mastW: 400, mastUpper: true, head: 'Anton', headW: 400, headUpper: true, body: 'Inter', bodyLH: 1.3, cols: 2, photo: { contrast: 10, saturation: 10 }, rule: '#111111' },
    vintage: { paper: '#E8DABD', ink: '#2A2016', muted: '#54452F', mast: 'Abril Fatface', mastW: 400, mastUpper: false, head: 'Playfair Display', headW: 700, headUpper: true, body: 'Lora', bodyLH: 1.25, cols: 3, photo: { saturation: -100, warmth: 30, fade: 18, grain: 18, vignette: 0.3 }, rule: '#2A2016' },
    modern: { paper: '#FFFFFF', ink: '#121212', muted: '#4A4A4A', mast: 'Fraunces', mastW: 700, mastUpper: false, head: 'Fraunces', headW: 700, headUpper: false, body: 'Merriweather', bodyLH: 1.4, cols: 2, photo: {}, rule: '#121212' },

    /* Luxury: prestige weeklies, private-bank gazettes and house journals (all invented, none imitated) */
    noir: { name: 'Gazette noir', group: 'luxury', base: 'broadsheet', paper: '#111111', ink: '#F1ECE2', muted: '#B9B1A3', mast: 'Bodoni Moda', mastW: 700, mastSize: 9.6, head: 'Bodoni Moda', headW: 400, headItalic: true, headSize: 8, body: 'Newsreader', bodyLH: 1.3, cols: 2, photo: { saturation: -100, contrast: 14, grain: 6 }, rule: '#C8A96A', metaFont: 'Inter', capFont: 'Inter', kicker: 'The evening edition' },
    ivory: { name: 'Ivory review', group: 'luxury', base: 'broadsheet', paper: '#F7F3EA', ink: '#1F1B16', muted: '#5D5345', mast: 'Cormorant Garamond', mastW: 600, mastUpper: true, mastTrack: 0.16, mastSize: 8.4, head: 'Cormorant Garamond', headW: 600, headSize: 8.6, headAlign: 'center', body: 'EB Garamond', bodyLH: 1.25, cols: 3, photo: { saturation: -14, warmth: 6, fade: 6 }, rule: '#8C7A5B', metaFont: 'Inter' },
    ledger: { name: 'Private ledger', group: 'luxury', base: 'broadsheet', paper: '#EFE6D8', ink: '#1C1712', muted: '#4D4336', mast: 'Libre Caslon Text', mastW: 700, head: 'Libre Caslon Text', headW: 700, headSize: 7.6, body: 'Source Serif 4', bodyLH: 1.3, cols: 3, photo: { saturation: -100, contrast: 10, warmth: 12 }, rule: '#1C1712', metaFont: 'IBM Plex Sans' },
    atelier: { name: 'Atelier journal', group: 'luxury', base: 'modern', paper: '#FBFAF7', ink: '#141210', muted: '#5A544B', acc: '#8E6E3F', mast: 'Italiana', mastW: 400, mastUpper: true, mastTrack: 0.2, mastAlign: 'center', mastSize: 8.6, head: 'Playfair Display', headW: 400, headItalic: true, headSize: 8.4, headAlign: 'center', body: 'Lora', bodyLH: 1.42, cols: 2, photo: { saturation: -10, fade: 6, contrast: 4 }, rule: '#141210', metaFont: 'Inter' },
    quarterly: { name: 'Maison quarterly', group: 'luxury', base: 'modern', paper: '#EDE6DA', ink: '#1E1A15', muted: '#584E41', acc: '#7A5C33', mast: 'Cinzel', mastW: 600, mastTrack: 0.16, mastAlign: 'center', mastSize: 8, head: 'Gloock', headW: 400, headSize: 9, headTrack: -0.01, body: 'Crimson Pro', bodyLH: 1.3, cols: 2, photo: { warmth: 8, saturation: -16, fade: 4 }, rule: '#1E1A15', metaFont: 'Inter', capFont: 'Inter' },
    midnight: { name: 'Midnight edition', group: 'luxury', base: 'broadsheet', paper: '#0E1A2B', ink: '#EEF0F4', muted: '#AFB9C9', mast: 'Playfair Display', mastW: 900, head: 'Playfair Display', headW: 700, headSize: 8, body: 'Literata', bodyLH: 1.32, cols: 3, photo: { saturation: -40, contrast: 10, splitShadowHue: 220, splitShadowAmount: 18 }, rule: '#D8C08A', metaFont: 'Inter', capFont: 'Inter' },
    bordeaux: { name: 'Bordeaux', group: 'luxury', base: 'tabloid', paper: '#F4EEE6', ink: '#1E1214', muted: '#4E3A3D', band: '#5A1424', mast: 'Bodoni Moda', mastW: 700, mastUpper: true, mastTrack: 0.12, mastAlign: 'center', head: 'Bodoni Moda', headW: 700, headUpper: false, headSize: 9, headLH: 1.02, body: 'Spectral', bodyLH: 1.32, cols: 2, subFont: 'Bodoni Moda', subItalic: true, subBg: '#EAD9C4', photo: { warmth: 8, saturation: -12, contrast: 6 }, rule: '#1E1214', metaFont: 'Inter', capFont: 'Inter' },
    monograph: { name: 'Monograph daily', group: 'luxury', base: 'modern', paper: '#FFFFFF', ink: '#0D0D0D', muted: '#4D4D4D', acc: '#0D0D0D', mast: 'Inter Tight', mastW: 800, mastTrack: -0.05, mastSize: 11.5, head: 'Inter Tight', headW: 700, headTrack: -0.035, headSize: 8.6, headLH: 1.0, body: 'Source Serif 4', bodyLH: 1.38, cols: 2, photo: { saturation: -100, contrast: 12 }, rule: '#0D0D0D', metaFont: 'Inter Tight', capFont: 'Inter Tight' },
    gilded: { name: 'Gilded broadsheet', group: 'luxury', base: 'broadsheet', paper: '#151310', ink: '#EDE3CC', muted: '#BFB397', mast: 'UnifrakturMaguntia', mastW: 400, mastSize: 11, head: 'Libre Baskerville', headW: 700, headSize: 7.2, headAlign: 'center', body: 'Crimson Text', bodyLH: 1.26, cols: 3, photo: { saturation: -100, warmth: 20, contrast: 10, fade: 6 }, rule: '#C9A961', metaFont: 'Crimson Text' },
    salon: { name: 'Salon', group: 'luxury', base: 'modern', paper: '#EFE7DA', ink: '#231C15', muted: '#5C4F40', acc: '#8B5E3C', mast: 'Prata', mastW: 400, mastAlign: 'center', mastSize: 9, mastTrack: 0, head: 'Prata', headW: 400, headSize: 8, headAlign: 'center', body: 'Spectral', bodyLH: 1.38, cols: 2, photo: { warmth: 10, fade: 8, saturation: -18 }, rule: '#231C15', metaFont: 'Inter' },

    /* Established newspaper looks */
    blackletter: { name: 'Blackletter daily', base: 'broadsheet', paper: '#F5F2EA', ink: '#141210', muted: '#46413A', mast: 'UnifrakturMaguntia', mastW: 400, mastSize: 11, head: 'Libre Caslon Text', headW: 700, headSize: 8, body: 'Libre Caslon Text', bodyLH: 1.28, cols: 3, photo: { saturation: -100, contrast: 12 }, rule: '#141210' },
    evening: { name: 'Evening tabloid', base: 'tabloid', paper: '#FFFFFF', ink: '#111111', muted: '#333333', band: '#1C4E9A', mast: 'Oswald', mastW: 700, mastUpper: true, head: 'Oswald', headW: 700, headUpper: true, headSize: 11, body: 'Roboto', bodyLH: 1.3, cols: 2, subBg: '#DCE8FA', photo: { contrast: 8, saturation: 6 }, rule: '#111111' },
    redtop: { name: 'Red top', base: 'tabloid', paper: '#FFFFFF', ink: '#0F0F0F', muted: '#333333', band: '#E10600', mast: 'Archivo Black', mastW: 400, mastUpper: true, mastTrack: -0.02, head: 'Archivo Black', headW: 400, headUpper: true, headSize: 10.5, headTrack: -0.02, body: 'Arimo', bodyLH: 1.3, cols: 2, photo: { contrast: 14, saturation: 12 }, rule: '#0F0F0F' },
    sunday: { name: 'Sunday magazine', base: 'modern', paper: '#FFFCF5', ink: '#181512', muted: '#55504A', acc: '#B23A2B', mast: 'Fraunces', mastW: 400, mastItalic: true, mastAlign: 'center', mastSize: 10, head: 'Fraunces', headW: 400, headItalic: true, headSize: 9, headAlign: 'center', body: 'Newsreader', bodyLH: 1.4, cols: 2, photo: { warmth: 6 }, rule: '#181512' },
    metro: { name: 'Metro free sheet', base: 'tabloid', paper: '#FFFFFF', ink: '#111111', muted: '#3A3A3A', band: '#00704A', mast: 'Montserrat', mastW: 800, mastUpper: false, mastTrack: -0.03, head: 'Montserrat', headW: 800, headUpper: false, headSize: 9, headTrack: -0.02, headLH: 1.02, body: 'Open Sans', bodyLH: 1.36, cols: 2, subBg: '#E2F3EA', photo: { saturation: 8 }, rule: '#111111' },
    business: { name: 'Business daily', base: 'broadsheet', paper: '#EEF1F4', ink: '#121820', muted: '#3F4A57', mast: 'IBM Plex Serif', mastW: 700, mastSize: 9, head: 'IBM Plex Serif', headW: 700, headSize: 7.6, body: 'IBM Plex Sans', bodyLH: 1.36, cols: 3, photo: { saturation: -30, contrast: 8 }, rule: '#1F3A5F', metaFont: 'IBM Plex Sans', capFont: 'IBM Plex Sans' },
    sport: { name: 'Sports pages', base: 'tabloid', paper: '#FFFFFF', ink: '#0E0E0E', muted: '#333333', band: '#0E0E0E', mast: 'Bebas Neue', mastW: 400, mastUpper: true, mastTrack: 0.04, head: 'Bebas Neue', headW: 400, headUpper: true, headSize: 14, headLH: 0.9, body: 'Barlow', bodyLH: 1.3, cols: 2, subBg: '#F2C230', photo: { contrast: 16, saturation: 14 }, rule: '#0E0E0E', metaFont: 'Barlow Condensed' },
    wartime: { name: 'Old gazette', base: 'vintage', paper: '#E3D2AE', ink: '#261A0E', muted: '#4F3E28', mast: 'Rye', mastW: 400, mastSize: 9.4, head: 'Playfair Display', headW: 900, headUpper: true, body: 'Special Elite', bodyLH: 1.3, cols: 3, photo: { saturation: -100, warmth: 34, fade: 22, grain: 24, vignette: 0.35 }, rule: '#261A0E', kicker: 'Late city edition' },
    typewriter: { name: 'Typewriter bulletin', base: 'modern', paper: '#F6F3EC', ink: '#1A1A1A', muted: '#444444', acc: '#B3261E', mast: 'Courier Prime', mastW: 700, mastUpper: true, mastTrack: 0.04, mastSize: 8, head: 'Courier Prime', headW: 700, headSize: 7, headTrack: -0.01, body: 'Courier Prime', bodyLH: 1.32, cols: 2, photo: { saturation: -100, contrast: 18, grain: 12 }, rule: '#1A1A1A', metaFont: 'Courier Prime', capFont: 'Courier Prime' },
    campus: { name: 'Campus paper', base: 'modern', paper: '#FFFFFF', ink: '#14131A', muted: '#4A4855', acc: '#5B3CC4', mast: 'Bricolage Grotesque', mastW: 800, mastTrack: -0.04, mastSize: 10, head: 'Bricolage Grotesque', headW: 700, headSize: 8.4, headTrack: -0.03, body: 'Literata', bodyLH: 1.4, cols: 2, photo: { saturation: 8 }, rule: '#14131A', metaFont: 'Bricolage Grotesque', capFont: 'Bricolage Grotesque' },
    tech: { name: 'Tech dispatch', base: 'modern', paper: '#0F1115', ink: '#E8EAED', muted: '#A0A6B0', acc: '#3DDC97', mast: 'Space Grotesk', mastW: 700, mastTrack: -0.03, mastSize: 9.6, head: 'Space Grotesk', headW: 700, headSize: 8, headTrack: -0.025, body: 'IBM Plex Sans', bodyLH: 1.42, cols: 2, photo: { contrast: 10, saturation: -10 }, rule: '#E8EAED', metaFont: 'Space Mono', capFont: 'Space Mono' },
    community: { name: 'Community news', base: 'broadsheet', paper: '#FFFDF7', ink: '#1D2329', muted: '#46505A', mast: 'Merriweather', mastW: 900, mastSize: 9, head: 'Merriweather', headW: 700, headSize: 7.4, body: 'Lato', bodyLH: 1.4, cols: 2, photo: { warmth: 4 }, rule: '#2D6A4F', metaFont: 'Lato', capFont: 'Lato' },
    kids: { name: 'Kids herald', base: 'tabloid', paper: '#FFF8E7', ink: '#1B1B3A', muted: '#3B3B66', band: '#E8541E', mast: 'Fredoka', mastW: 700, mastUpper: false, mastTrack: 0, head: 'Fredoka', headW: 700, headUpper: false, headSize: 9.6, headLH: 1.0, body: 'Nunito', bodyLH: 1.38, cols: 2, subBg: '#C9F2E3', photo: { saturation: 14, exposure: 0.04 }, rule: '#1B1B3A' },
    arts: { name: 'Arts weekly', base: 'modern', paper: '#F3F0FA', ink: '#16121F', muted: '#4B445C', acc: '#6A3FD1', mast: 'Syne', mastW: 800, mastUpper: true, mastTrack: -0.02, mastSize: 10, head: 'Newsreader', headW: 500, headItalic: true, headSize: 8.4, body: 'Newsreader', bodyLH: 1.4, cols: 2, photo: { saturation: -16, contrast: 8 }, rule: '#16121F', metaFont: 'Syne', capFont: 'Syne' },
    weekly: { name: 'Weekend weekly', base: 'modern', paper: '#FFFFFF', ink: '#15171A', muted: '#4B5058', acc: '#C24E03', mast: 'DM Serif Display', mastW: 400, mastSize: 10, mastTrack: -0.02, head: 'DM Serif Display', headW: 400, headSize: 9, body: 'DM Sans', bodyLH: 1.42, cols: 2, photo: { warmth: 6, saturation: 6 }, rule: '#15171A', metaFont: 'DM Sans', capFont: 'DM Sans' },
    regional: { name: 'Regional chronicle', base: 'broadsheet', paper: '#F4F1EA', ink: '#1A1916', muted: '#47443D', mast: 'Roboto Slab', mastW: 800, mastSize: 9.4, mastUpper: true, mastTrack: 0.02, head: 'Roboto Slab', headW: 700, headSize: 7.6, body: 'PT Serif', bodyLH: 1.3, cols: 3, photo: { saturation: -20 }, rule: '#1A1916', metaFont: 'Roboto Condensed', capFont: 'PT Serif' },
    underground: { name: 'Underground press', base: 'vintage', paper: '#EDE8DC', ink: '#121110', muted: '#3A3732', mast: 'Permanent Marker', mastW: 400, mastSize: 10, head: 'Archivo Black', headW: 400, headUpper: true, body: 'Space Mono', bodyLH: 1.32, cols: 2, photo: { saturation: -100, contrast: 46, grain: 30 }, rule: '#121110', kicker: 'Read it, pass it on' }
  };
  var LUX = ['noir', 'ivory', 'ledger', 'atelier', 'quarterly', 'midnight', 'bordeaux', 'monograph', 'gilded', 'salon'];
  var MORE = ['blackletter', 'evening', 'redtop', 'sunday', 'metro', 'business', 'sport', 'wartime', 'typewriter', 'campus', 'tech', 'community', 'kids', 'arts', 'weekly', 'regional', 'underground'];

  LE.makers.register({
    id: 'frontpage',
    name: 'Newspaper front page',
    category: 'Social',
    summary: 'Your news on a front page: masthead, headline, a photo and columns of text.',
    keywords: ['newspaper', 'front page', 'news', 'headline', 'announcement', 'birth', 'wedding', 'graduation', 'retirement', 'press', 'gazette', 'extra'],
    sizes: [
      'portrait',
      'story',
      Object.assign(LE.makers.paperSize('a4'), { name: 'A4 print' })
    ],
    inputs: [
      { key: 'masthead', label: 'Paper name', type: 'text', required: true, max: 28, placeholder: 'The Weekend Wanderer' },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'edition', label: 'Edition line', type: 'text', max: 40, placeholder: 'Vol. I · No. 1 · Free' },
      { key: 'headline', label: 'Headline', type: 'text', required: true, max: 80, placeholder: 'Local Family Finally Reaches the Sea' },
      { key: 'subhead', label: 'Sub-headline', type: 'text', max: 140, placeholder: 'After six hours, two flat tyres and one lost hat, the Rao family arrives in Gokarna' },
      { key: 'dateline', label: 'Dateline', type: 'text', max: 24, placeholder: 'GOKARNA' },
      { key: 'body', label: 'Story', type: 'longtext', max: 1200, maxLines: 12, placeholder: 'Write the story here.' },
      { key: 'photo', label: 'Photo', type: 'photo' },
      { key: 'caption', label: 'Caption', type: 'text', max: 110, placeholder: 'The sea, as seen by everyone at once.' },
      { key: 'accent', label: 'Colour', type: 'color' }
    ],
    styles: [
      { id: 'broadsheet', name: 'Broadsheet' },
      { id: 'tabloid', name: 'Tabloid' },
      { id: 'vintage', name: 'Vintage' },
      { id: 'modern', name: 'Modern daily' }
    ].concat(LUX.concat(MORE).map(function (id) { var o = { id: id, name: T[id].name }; if (T[id].group) o.group = T[id].group; return o; })),
    sample: { values: {
      masthead: 'The Weekend Wanderer', date: '2026-11-14', edition: 'Vol. I · No. 1 · Free', headline: 'Local Family Finally Reaches the Sea',
      subhead: 'After six hours, two flat tyres and one lost hat, the Raos arrive in Gokarna', dateline: 'GOKARNA',
      body: 'The Rao family reached the beach shortly before sunset on Saturday, witnesses confirmed, ending a journey that began with confident promises of an early start.\n\n“We left at nine,” said Mr Rao, who had planned to leave at six. The family stopped twice for tyres, once for chai and four times for photographs of cows.\n\nThe youngest Rao, aged seven, described the sea as “very big” and “mostly wet”. A hat, last seen near Ankola, remains missing. Officials say the search continues.\n\nThe family plans to stay until Tuesday, or until the biscuits run out.',
      photo: 'sample:travel-04', caption: 'The sea, as seen by everyone at once.'
    } },
    build: function (v, env) {
      var W = env.W, H = env.H, C = env.color, style = env.style;
      var S = Object.assign({}, T[style] || T.broadsheet);
      var kind = S.base || (T[style] ? style : 'broadsheet');
      var u = W / 100;
      var top = env.tall ? 18 * u : 4.5 * u, bottom = env.tall ? 22 * u : 4.5 * u, M = 5 * u;
      var cw = W - 2 * M;
      var acc = v.accent || S.acc || (kind === 'tabloid' ? S.band : kind === 'modern' ? '#C2410C' : S.ink);
      var page = env.page(S.paper), L = [];
      var ink = S.ink, muted = S.muted;
      var y = top;
      var dateTxt = v.date ? env.date.format(v.date, 'dddd, D MMMM YYYY') : '';

      /* Masthead */
      if (kind === 'tabloid') {
        var band = acc;
        for (var g = 0; g < 12 && C.contrast('#FFFFFF', band) < 4.6; g++) band = C.shade(band, 0.1);
        var mt = env.text({ id: 'masthead', name: 'Masthead', text: v.masthead, x: M + 2 * u, y: 0, w: cw - 4 * u, font: S.mast, weight: S.mastW, size: 11 * u, min: 4 * u, maxLines: 1, uppercase: S.mastUpper !== false, italic: !!S.mastItalic, tracking: S.mastTrack != null ? S.mastTrack : 0.01, align: S.mastAlign || 'left', color: '#FFFFFF' });
        var bh = mt.h + 4 * u;
        L.push(env.rect({ id: 'mast-band', name: 'Masthead band', x: M, y: y, w: cw, h: bh, fill: band }));
        mt.y = y + 2 * u; L.push(mt);
        y += bh + 1.4 * u;
        var meta = [dateTxt, v.edition].filter(Boolean).join('   ·   ');
        if (meta) { var mm = env.text({ id: 'edition', name: 'Edition line', text: meta, x: M, y: y, w: cw, font: S.metaFont || 'Inter', weight: 700, size: 2.2 * u, min: 1.4 * u, maxLines: 1, uppercase: true, tracking: 0.1, color: ink }); L.push(mm); y = mm.y + mm.h + 1.4 * u; }
        L.push(env.rect({ id: 'rule', name: 'Rule', x: M, y: y, w: cw, h: Math.max(2, 0.5 * u), fill: ink })); y += 2.6 * u;
      } else {
        var mt2 = env.text({ id: 'masthead', name: 'Masthead', text: v.masthead, x: M, y: y, w: cw, font: S.mast, weight: S.mastW, size: (S.mastSize || (kind === 'modern' ? 9 : 10.5)) * u, min: 4 * u, maxLines: 1, align: S.mastAlign || (kind === 'modern' ? 'left' : 'center'), tracking: S.mastTrack != null ? S.mastTrack : kind === 'modern' ? -0.03 : -0.01, uppercase: !!S.mastUpper, italic: !!S.mastItalic, color: ink });
        L.push(mt2); y = mt2.y + mt2.h + 1.2 * u;
        var thick = kind === 'modern' ? Math.max(2, 0.25 * u) : Math.max(3, 0.45 * u);
        L.push(env.rect({ id: 'rule', name: 'Rule', x: M, y: y, w: cw, h: thick, fill: kind === 'modern' ? C.ensure(acc, S.paper, 3) : S.rule }));
        if (kind !== 'modern') L.push(env.rect({ id: 'rule-thin', name: 'Rule', x: M, y: y + thick + 0.5 * u, w: cw, h: Math.max(1, 0.12 * u), fill: S.rule }));
        y += thick + 1.4 * u;
        var lt = env.text({ id: 'date', name: 'Date', text: dateTxt || ' ', x: M, y: y, w: cw * 0.5, font: S.metaFont || (kind === 'modern' ? 'Inter' : S.body), weight: 700, size: 2.3 * u, min: 1.4 * u, maxLines: 1, uppercase: kind !== 'modern', tracking: 0.06, color: ink });
        var rt = v.edition ? env.text({ id: 'edition', name: 'Edition line', text: v.edition, x: M + cw * 0.5, y: y, w: cw * 0.5, font: S.metaFont || (kind === 'modern' ? 'Inter' : S.body), weight: 700, size: 2.3 * u, min: 1.4 * u, maxLines: 1, uppercase: kind !== 'modern', tracking: 0.06, align: 'right', color: ink }) : null;
        L.push(lt); if (rt) L.push(rt);
        y = Math.max(lt.y + lt.h, rt ? rt.y + rt.h : 0) + 1 * u;
        L.push(env.rect({ id: 'rule-2', name: 'Rule', x: M, y: y, w: cw, h: Math.max(1, 0.15 * u), fill: S.rule }));
        y += 2.6 * u;
      }
      if (kind === 'vintage' || S.kicker) {
        var ex = env.text({ id: 'kicker', name: 'Kicker', text: S.kicker || 'Extra! Extra!', x: M, y: y, w: cw, font: S.head, weight: 700, italic: true, size: 3.2 * u, min: 2 * u, maxLines: 1, align: 'center', color: C.ensure(v.accent || '#8C2A1B', S.paper, 4.5) });
        L.push(ex); y = ex.y + ex.h + 0.6 * u;
      }
      /* Headline and sub-headline */
      var hl = env.text({ id: 'headline', name: 'Headline', text: v.headline, x: M, y: y, w: cw, font: S.head, weight: S.headW, size: (S.headSize || (kind === 'tabloid' ? (env.tall ? 14 : 11.5) : kind === 'vintage' ? 8 : 8.5)) * u, min: 4 * u, maxLines: kind === 'tabloid' ? 4 : 3, lineHeight: S.headLH || (kind === 'tabloid' ? 0.95 : 1.08), uppercase: S.headUpper, italic: !!S.headItalic, tracking: S.headTrack != null ? S.headTrack : kind === 'tabloid' ? 0 : -0.015, align: S.headAlign || (kind === 'vintage' ? 'center' : 'left'), color: ink, balance: (S.headAlign || (kind === 'vintage' ? 'center' : 'left')) === 'center' });
      L.push(hl); y = hl.y + hl.h + 1.6 * u;
      if (v.subhead) {
        var subColor = kind === 'modern' ? C.ensure(acc, S.paper, 4.5) : muted;
        var subAlign = S.headAlign || (kind === 'vintage' ? 'center' : 'left');
        var sh = env.text({ id: 'subhead', name: 'Sub-headline', text: v.subhead, x: M, y: y, w: cw, font: S.subFont || (kind === 'tabloid' ? 'Inter' : S.head), weight: kind === 'tabloid' ? 700 : 400, italic: S.subItalic != null ? S.subItalic : kind !== 'tabloid', size: 3.6 * u, min: 2 * u, maxLines: 3, lineHeight: 1.25, align: subAlign, color: kind === 'tabloid' ? C.ensure(subColor, S.subBg || '#FFE14D', 4.5) : subColor, background: kind === 'tabloid' ? { color: S.subBg || '#FFE14D', padding: 0.6 * u } : null, balance: subAlign === 'center' });
        if (kind === 'tabloid') { sh.x += 0.6 * u; sh.y += 0.6 * u; }
        L.push(sh); y = sh.y + sh.h + (kind === 'tabloid' ? 2.4 : 2) * u;
      }
      /* Photo, caption and columns share what is left. */
      var avail = H - bottom - y;
      var bodyText = v.body ? ((v.dateline ? v.dateline.toUpperCase() + ' — ' : '') + v.body) : '';
      var ncol = S.cols, gap = 3 * u, colW = (cw - gap * (ncol - 1)) / ncol;
      var bodyFont = { font: S.body, weight: 400, lineHeight: S.bodyLH };
      var capH = 0, cap = null;
      function capLayer(yy) {
        if (!v.caption) return null;
        return env.text({ id: 'caption', name: 'Caption', text: v.caption, x: M, y: yy, w: cw, font: S.capFont || (kind === 'tabloid' || kind === 'modern' ? 'Inter' : S.body), weight: kind === 'tabloid' ? 700 : 400, italic: kind === 'broadsheet' || kind === 'vintage', size: 2.2 * u, min: 1.5 * u, maxLines: 2, color: muted });
      }
      cap = capLayer(0); capH = cap ? cap.h + 1.2 * u : 0;
      var photoH = v.photo || !bodyText ? Math.min(avail * (bodyText ? 0.5 : 1) - capH, cw * 0.62) : Math.min(avail * 0.32, cw * 0.4);
      if (!bodyText) photoH = avail - capH;
      var minColH = 16 * u;
      /* Flow: try sizes from big to small; if nothing fits, give the columns more room from the photo, then cut. */
      function flow(colH) {
        for (var s = 2.9 * u; s >= 1.75 * u; s -= 0.1 * u) {
          var f = env.fit({ text: bodyText, w: colW, size: s, min: s, font: bodyFont.font, weight: 400, lineHeight: bodyFont.lineHeight });
          var per = Math.floor(colH / (s * bodyFont.lineHeight));
          if (per >= 1 && f.lines.length <= per * ncol) return { size: s, lines: f.lines, per: per, cut: false };
        }
        var s2 = 1.75 * u, f2 = env.fit({ text: bodyText, w: colW, size: s2, min: s2, font: bodyFont.font, weight: 400, lineHeight: bodyFont.lineHeight });
        var per2 = Math.max(1, Math.floor(colH / (s2 * bodyFont.lineHeight)));
        return { size: s2, lines: f2.lines, per: per2, cut: f2.lines.length > per2 * ncol };
      }
      var fl = null;
      if (bodyText) {
        for (var it = 0; it < 12; it++) {
          var colH = avail - photoH - capH - 2.6 * u;
          if (colH < minColH) { photoH = Math.max(14 * u, avail - capH - 2.6 * u - minColH); continue; }
          fl = flow(colH);
          if (!fl.cut || photoH <= 18 * u) break;
          photoH = Math.max(18 * u, photoH - 6 * u);
        }
      }
      L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: M, y: y, w: cw, h: Math.max(10 * u, photoH), label: 'Add a photo', adjust: S.photo }));
      y += Math.max(10 * u, photoH) + 1 * u;
      if (cap) { cap.y = y; L.push(cap); y = cap.y + cap.h + 1.6 * u; } else y += 1.6 * u;
      if (fl) {
        var lines = fl.lines.slice();
        while (lines.length && !lines[0].trim()) lines.shift();
        var per = fl.per;
        if (fl.cut) {
          lines = lines.slice(0, per * ncol - 1);
          lines.push('Continued on page 2 ›');
        }
        /* Do not start a column with a blank line. */
        var colsTxt = [];
        for (var c = 0; c < ncol; c++) {
          var part = lines.splice(0, per);
          while (part.length && !part[0].trim()) { part.shift(); if (lines.length) part.push(lines.shift()); }
          if (part.length) colsTxt.push(part);
        }
        colsTxt.forEach(function (part, i) {
          var x = M + i * (colW + gap);
          L.push(env.text({ id: 'column-' + (i + 1), name: 'Column ' + (i + 1), text: part.join('\n'), x: x, y: y, w: colW, font: bodyFont.font, weight: 400, size: fl.size, min: fl.size, lineHeight: bodyFont.lineHeight, color: ink }));
          if (i > 0) L.push(env.rect({ id: 'column-rule', name: 'Column rule', x: x - gap / 2 - 0.5, y: y, w: Math.max(1, 0.1 * u), h: Math.min(per, part.length) * fl.size * bodyFont.lineHeight, fill: C.mix(S.paper, ink, 0.45) }));
        });
      }
      page.layers = L;
      return { name: v.masthead + ' — ' + v.headline, pages: [page] };
    }
  });
})();
