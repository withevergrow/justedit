/* JustEdit studio: the Elements panel. It opens on a home: one search over everything, then, top to bottom, the holiday
   shelf in season, Photos, "Recently used" (this device), a tile per category (3 columns), a row per category with a few
   real items and "See all", and "Recommended for you" (from what is on the page, local rules only). A category opens as a
   page on the panel's page stack (LE.pk.stack): Back and its title in the panel header, a search inside that category and a
   row of sub-filters, then the content; a category can push deeper pages (Graphics › Open Peeps › Sitting; Graphics › Noise
   shapes). "Graphics" keeps the id 'illustrations' ('graphics' is an alias). The search understands synonyms, concept words, plurals and typos
   (assets/data/element-concepts.json). Waves, blobs, gradient orbs and patterns are added as ordinary layers.
   Loads with the panel (le-studio-lazy.js "elements"); le-studio-panels.js P.elements hands over to P._elements.
   Other modules add categories through LE.elementsCategories (documented in le-assets.js). Styles: studio-elements.css. */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels;
  if (!LE || !P) return;
  var M = LE.modules;
  var H = P._hooks = P._hooks || {};
  function hook(n, f) { (H[n] = H[n] || []).push(f); }
  function U() { return P._u || {}; }
  function D() { return P._elData || {}; }
  function studio() { return window.LEStudio; }
  function need(id) { return M && M.need ? M.need(id) : Promise.reject(new Error('no loader')); }
  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function reduced() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  var RECENT = 'le-studio-recent-el', RECENT_MAX = 20;

  /* ---------- Category art: one small, original, full-colour picture per category (inline SVG, 56 × 56) ----------
     Each picture is a tinted card with two or three layers on it. Layers marked p1 / p2 / p3 drift apart a little on hover and
     focus (studio-elements.css); nothing moves on its own. Gradient ids get a per-copy prefix ($ below), so a copy inside a
     hidden page never breaks the one on screen. A category without a picture of its own (one another module registers
     later) gets a card in its tint (cat.tint) with its own icon, or sparkles. */
  var ART = (function () {
    function burst(cx, cy, r1, r2, n) {
      var d = '';
      for (var i = 0; i < n * 2; i++) {
        var a = Math.PI * i / n - Math.PI / 2, r = i % 2 ? r2 : r1;
        d += (i ? 'L' : 'M') + (cx + r * Math.cos(a)).toFixed(1) + ' ' + (cy + r * Math.sin(a)).toFixed(1);
      }
      return d + 'z';
    }
    function star(cx, cy, r) { return burst(cx, cy, r, r * 0.46, 5); }
    function tick(cx, cy, col) { return '<circle cx="' + cx + '" cy="' + cy + '" r="6" fill="' + col + '"/><path d="M' + (cx - 2.7) + ' ' + (cy + 0.2) + 'l1.9 1.9 3.6-3.8" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'; }
    function pattern() {
      var out = '', k = 0, col = ['#65A30D', '#F97316', '#EC4899', '#0EA5E9'];
      [14, 28, 42].forEach(function (y) {
        [14, 28, 42].forEach(function (x) {
          var t = k % 4, c = col[(k + Math.floor(k / 3)) % 4], g = '<g class="p' + (k % 2 ? 1 : 2) + '">';
          if (t === 0) g += '<circle cx="' + x + '" cy="' + y + '" r="4.6" fill="' + c + '"/>';
          else if (t === 1) g += '<circle cx="' + x + '" cy="' + y + '" r="3.8" fill="none" stroke="' + c + '" stroke-width="2.4"/>';
          else if (t === 2) g += '<path d="M' + x + ' ' + (y - 4.8) + 'l5 8.6h-10z" fill="' + c + '"/>';
          else g += '<path d="M' + x + ' ' + (y - 5) + 'l5 5-5 5-5-5z" fill="' + c + '"/>';
          out += g + '</g>';
          k++;
        });
      });
      return out;
    }
    return {
      shapes: { bg: ['#FFF4E6', '#FFD5C2'], g: { a: ['#FF9A8B', '#FF4F5E'], b: ['#5EEAD4', '#0D9488'], c: ['#FFE27A', '#FFA81F'], d: ['#C4B5FD', '#7C3AED'] },
        b: '<circle class="p1" cx="20" cy="21" r="10.5" fill="url(#$a)"/><path class="p2" d="M37.5 10.5 48 29H27z" fill="url(#$b)"/><g class="p3"><rect x="11.5" y="32" width="16" height="16" rx="4.5" transform="rotate(-12 19.5 40)" fill="url(#$c)"/></g><path class="p1" d="' + star(39, 40, 9) + '" fill="url(#$d)"/>' },
      lines: { bg: ['#EEF0FF', '#D3D8FF'], g: { a: ['#818CF8', '#EC4899'] },
        b: '<g class="p1"><path d="M10 39c6.5-15 12.5-17.5 17.5-9.5S38 34.5 44 15" fill="none" stroke="url(#$a)" stroke-width="4.4" stroke-linecap="round"/><path d="M37.5 15.5l6.8-1.4 1.3 6.8" fill="none" stroke="#EC4899" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/></g><path class="p2" d="M11 47.5h34" stroke="#6366F1" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="0.1 6.6" opacity=".75"/><circle class="p3" cx="10" cy="39" r="3.4" fill="#fff" stroke="#818CF8" stroke-width="2.2"/>' },
      icons: { bg: ['#E6F2FF', '#C4DFFF'], g: { a: ['#FF7A9A', '#E5174F'], b: ['#FFE066', '#FF9F1A'], c: ['#60A5FA', '#2563EB'] },
        b: '<g class="p3"><path d="M25 45s-13.5-8-13.5-17a7.2 7.2 0 0 1 13.5-4 7.2 7.2 0 0 1 13.5 4C38.5 37 25 45 25 45z" fill="url(#$a)"/><ellipse cx="18" cy="26.5" rx="2.8" ry="1.7" fill="#fff" opacity=".55"/></g><path class="p2" d="' + star(43, 13, 7.5) + '" fill="url(#$b)"/><g class="p1">' + tick(12, 13, 'url(#$c)') + '</g>' },
      emoji: { bg: ['#FFF8D9', '#FFE39A'], r: { a: ['#FFE968', '#FFAA1A', '40%', '35%'] },
        b: '<g class="p3"><circle cx="27" cy="29" r="16.5" fill="url(#$a)"/><ellipse cx="21" cy="19.5" rx="6" ry="2.8" fill="#fff" opacity=".45"/><circle cx="21" cy="27" r="2.3" fill="#4A2C12"/><circle cx="33" cy="27" r="2.3" fill="#4A2C12"/><path d="M20 33.5c4 4.8 10 4.8 14 0" fill="none" stroke="#4A2C12" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="16.5" cy="32.5" rx="2.8" ry="1.7" fill="#FF6B6B" opacity=".5"/><ellipse cx="37.5" cy="32.5" rx="2.8" ry="1.7" fill="#FF6B6B" opacity=".5"/></g><path class="p2" d="M46 16.5s-5.2-3.1-5.2-6.6a2.8 2.8 0 0 1 5.2-1.6 2.8 2.8 0 0 1 5.2 1.6c0 3.5-5.2 6.6-5.2 6.6z" fill="#FF4F7B"/>' },
      stickers: { bg: ['#FFEAF4', '#FFC6E0'], g: { a: ['#FF8FB1', '#E0307F'] },
        b: '<g class="p3"><path d="' + burst(27, 29, 18, 14.8, 14) + '" fill="#fff"/><path d="' + burst(27, 29, 15.4, 12.6, 14) + '" fill="url(#$a)"/><path d="' + star(27, 29, 7) + '" fill="#fff"/></g><path class="p2" d="M45 5.5l1.7 4.6 4.6 1.7-4.6 1.7L45 18.1l-1.7-4.6-4.6-1.7 4.6-1.7z" fill="#FFC53D"/><circle class="p1" cx="9.5" cy="46" r="3" fill="#38BDF8"/>' },
      illustrations: { bg: ['#E6FBF0', '#BFF0D8'], r: { a: ['#FFE98A', '#FFAE1F', '40%', '40%'] }, g: { b: ['#6EE7B7', '#10B981'], c: ['#34D399', '#047857'] },
        b: '<circle class="p2" cx="40" cy="16" r="7" fill="url(#$a)"/><path class="p1" d="M12 23h12.5a4.2 4.2 0 0 0-4-5.4 5.7 5.7 0 0 0-10.8 1.5A3 3 0 0 0 12 23z" fill="#fff" opacity=".92"/><path d="M-2 40c8-9 15-11 23-5s16 5 37-4v27H-2z" fill="url(#$b)"/><path d="M-2 47c9-6 17-7 26-3s19 4 34-1v15H-2z" fill="url(#$c)"/><g class="p3"><path d="M15 46V34" stroke="#065F46" stroke-width="2" stroke-linecap="round"/><path d="M15 36c-5-.5-7-4.4-6.6-8.7 5.1.5 7.3 4 6.6 8.7zm0 0c.5-5 3.4-8.3 7.7-8.3.2 4.9-2.9 8.1-7.7 8.3z" fill="#22C55E"/></g>' },
      frames: { bg: ['#F3EEFF', '#DACCFF'], g: { a: ['#93C5FD', '#C4B5FD'], b: ['#8B5CF6', '#5B21B6'] },
        b: '<g class="p3"><path d="M13 48V25.5a14.5 14.5 0 0 1 29 0V48z" fill="#fff"/><path d="M16.8 44.5V26a10.7 10.7 0 0 1 21.4 0v18.5z" fill="url(#$a)"/><circle cx="32" cy="24.5" r="3.2" fill="#FFD54F"/><path d="M16.8 44.5l8-9.5 5 5 3.3-3 5.1 6.4v1.1z" fill="url(#$b)"/></g><g class="p2"><circle cx="45.5" cy="12" r="6.5" fill="#fff"/><circle cx="45.5" cy="12" r="4.3" fill="#F472B6"/></g>' },
      grids: { bg: ['#FDEBFF', '#F4C4FF'], g: { a: ['#F0ABFC', '#C026D3'], b: ['#FDBA74', '#F97316'], c: ['#67E8F9', '#0891B2'] },
        b: '<g class="p1"><rect x="8.5" y="8.5" width="18" height="39" rx="5" fill="url(#$a)"/><path d="M11 44.5l5.2-6.8 3.2 3.6 2.5-2.5 3.1 5.7z" fill="#fff" opacity=".85"/></g><g class="p2"><rect x="29.5" y="8.5" width="18" height="18" rx="5" fill="url(#$b)"/><circle cx="41.5" cy="14.5" r="2.7" fill="#fff" opacity=".9"/></g><g class="p3"><rect x="29.5" y="29.5" width="18" height="18" rx="5" fill="url(#$c)"/><path d="M32 44c3-4 6-4 9 0s4 1 4 1" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".85"/></g>' },
      charts: { bg: ['#E3FAFF', '#BDEFF8'], g: { a: ['#22D3EE', '#0E7490'], b: ['#A78BFA', '#6D28D9'], c: ['#FB7185', '#E11D48'] },
        b: '<path d="M8 47.5h40" stroke="#0E7490" stroke-width="1.6" stroke-linecap="round" opacity=".35"/><g class="p1"><rect x="10" y="31" width="8.5" height="16" rx="2.6" fill="url(#$a)"/></g><g class="p3"><rect x="22" y="22" width="8.5" height="25" rx="2.6" fill="url(#$b)"/></g><g class="p2"><rect x="34" y="27" width="8.5" height="20" rx="2.6" fill="url(#$c)"/></g><g class="p2"><path d="M9 22l10.5-7 9 4 12.5-10" fill="none" stroke="#F59E0B" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="41.5" cy="9" r="3.2" fill="#F59E0B" stroke="#fff" stroke-width="1.6"/></g>' },
      tables: { bg: ['#FFF7DE', '#FFE09A'], g: { a: ['#FBBF24', '#EA580C'] },
        b: '<g class="p3"><rect x="9.5" y="13" width="38" height="34" rx="6" fill="#EA580C" opacity=".16"/><rect x="8" y="10.5" width="38" height="34" rx="6" fill="#fff"/><path d="M8 16.5a6 6 0 0 1 6-6h26a6 6 0 0 1 6 6v4H8z" fill="url(#$a)"/><path d="M8 28.5h38M8 36.5h38M20.5 20.5v24M33 20.5v24" stroke="#F59E0B" stroke-width="1.4" opacity=".5"/><rect x="23" y="30.5" width="7.5" height="3.8" rx="1.6" fill="#34D399"/></g><g class="p2">' + tick(45.5, 44.5, '#10B981') + '</g>' },
      qr: { bg: ['#EEF2F7', '#D2DCE9'], g: { a: ['#334155', '#0F172A'] },
        b: '<g class="p3"><rect x="7.5" y="7.5" width="41" height="41" rx="9" fill="#fff"/>' + [[12, 12, '#38BDF8'], [32, 12, '#F472B6'], [12, 32, '#A3E635']].map(function (f) { return '<rect x="' + f[0] + '" y="' + f[1] + '" width="12" height="12" rx="3.6" fill="url(#$a)"/><rect x="' + (f[0] + 2.4) + '" y="' + (f[1] + 2.4) + '" width="7.2" height="7.2" rx="2" fill="#fff"/><rect x="' + (f[0] + 4) + '" y="' + (f[1] + 4) + '" width="4" height="4" rx="1.2" fill="' + f[2] + '"/>'; }).join('') +
        '<rect x="32" y="32" width="4.6" height="4.6" rx="1.3" fill="#0F172A"/><rect x="39.4" y="32" width="4.6" height="4.6" rx="1.3" fill="#F59E0B"/><rect x="32" y="39.4" width="4.6" height="4.6" rx="1.3" fill="#8B5CF6"/><rect x="39.4" y="39.4" width="4.6" height="4.6" rx="1.3" fill="#0F172A"/></g>' },
      waves: { bg: ['#E2F3FF', '#BAE1FF'], g: { a: ['#7DD3FC', '#38BDF8'], b: ['#3B82F6', '#1D4ED8'], c: ['#6366F1', '#4338CA'] },
        b: '<circle class="p2" cx="40" cy="15" r="6.5" fill="#FFC93C"/><path class="p1" d="M-4 30c7-5 14-5 21 0s14 5 21 0 13-5 22-2v32H-4z" fill="url(#$a)"/><path class="p3" d="M-4 37c7-5 14-5 21 0s14 5 21 0 13-5 22-2v25H-4z" fill="url(#$b)"/><path d="M-4 44c7-5 14-5 21 0s14 5 21 0 13-5 22-2v18H-4z" fill="url(#$c)"/>' },
      gradients: { bg: ['#FFF0F6', '#F1E6FF'], r: { a: ['#FF6FA8', 'rgba(255,111,168,0)'], b: ['#7C3AED', 'rgba(124,58,237,0)'], c: ['#FFAA33', 'rgba(255,170,51,0)'] }, g: { d: ['#FDE68A', '#F472B6'] },
        b: '<circle class="p1" cx="19" cy="20" r="18" fill="url(#$a)"/><circle class="p2" cx="39" cy="25" r="19" fill="url(#$b)"/><circle class="p3" cx="25" cy="41" r="17" fill="url(#$c)"/><g class="p3"><circle cx="28" cy="28" r="8.5" fill="url(#$d)"/><ellipse cx="25.5" cy="24.5" rx="3.6" ry="2" fill="#fff" opacity=".6"/></g>' },
      patterns: { bg: ['#F3FCE3', '#D6F59A'], b: pattern() },
      '3d': { bg: ['#F5ECFF', '#DFC7FF'], g: { a: ['#F3E8FF', '#C084FC'], b: ['#A855F7', '#7E22CE'], c: ['#7E22CE', '#4C1D95'] }, r: { d: ['#FFF1B8', '#F59E0B', '35%', '30%'] },
        b: '<ellipse cx="24" cy="48" rx="13" ry="2.4" fill="#4C1D95" opacity=".18"/><g class="p3"><path d="M24 15l13 7.5-13 7.5-13-7.5z" fill="url(#$a)"/><path d="M11 22.5l13 7.5v15l-13-7.5z" fill="url(#$b)"/><path d="M37 22.5v15l-13 7.5v-15z" fill="url(#$c)"/></g><circle class="p2" cx="43.5" cy="13.5" r="6.5" fill="url(#$d)"/>' },
      xmas: { bg: ['#FFEDEC', '#FFC9C6'], g: { a: ['#4ADE80', '#15803D'], b: ['#F87171', '#DC2626'] },
        b: '<g class="p3"><path d="M23 10.5l9 11.5h-4l7 9h-4.5l6 8.5H9.5l6-8.5H11l7-9h-4z" fill="url(#$a)"/><rect x="20.5" y="39.5" width="5" height="5" rx="1" fill="#92400E"/><path d="' + star(23, 7.8, 4.2) + '" fill="#FFD54F"/><circle cx="19.5" cy="27" r="1.9" fill="#F43F5E"/><circle cx="27" cy="32.5" r="1.9" fill="#FACC15"/><circle cx="17.5" cy="35.5" r="1.8" fill="#38BDF8"/></g>' +
        '<g class="p2"><rect x="35" y="37" width="14" height="10.5" rx="2" fill="url(#$b)"/><rect x="34" y="34" width="16" height="4.4" rx="1.5" fill="#EF4444"/><rect x="40.8" y="34" width="2.4" height="13.5" fill="#FDE047"/><path d="M42 34c-2-4-6-3.4-5 0M42 34c2-4 6-3.4 5 0" fill="none" stroke="#FDE047" stroke-width="1.6"/></g><g class="p1" fill="#fff"><circle cx="41" cy="12" r="1.6"/><circle cx="48" cy="22" r="1.2"/><circle cx="35" cy="20" r="1"/></g>' },
      photos: { bg: ['#E8F0FF', '#C6D6FF'], g: { a: ['#7DD3FC', '#818CF8'], b: ['#34D399', '#059669'] },
        b: '<g class="p1"><rect x="8.5" y="12.5" width="26" height="30" rx="3" transform="rotate(-10 21.5 27.5)" fill="#fff" opacity=".75"/></g><g class="p3"><g transform="rotate(6 32 29)"><rect x="18" y="12" width="28" height="33" rx="3" fill="#fff"/><rect x="21" y="15" width="22" height="21" rx="1.6" fill="url(#$a)"/><circle cx="37" cy="20.5" r="2.7" fill="#FFE27A"/><path d="M21 36l7-8.2 4.2 4.6 3-3 7.8 6.6z" fill="url(#$b)"/></g></g>' },
      'blurry-blobs': { bg: ['#EEF0FF', '#DCD3FF'], g: { a: ['#F472B6', '#A855F7'], b: ['#22D3EE', '#6366F1'], c: ['#FDE047', '#FB923C'] },
        b: '<g filter="url(#$f)"><path class="p1" d="M14 12c8-4 17 1 17 9s-6 13-14 12S3 26 6 19c1.4-3.2 4.6-5.6 8-7z" fill="url(#$a)"/><path class="p2" d="M37 21c7-1 13 5 11 13s-10 10-16 7-6-11-2-16c1.8-2.3 4.3-3.6 7-4z" fill="url(#$b)"/><circle class="p3" cx="20" cy="41" r="8" fill="url(#$c)"/></g>' },
      flowers: { bg: ['#FFF0F5', '#FFD2E3'], g: { a: ['#FFA3C7', '#F43F7F'], l: ['#86EFAC', '#16A34A'] }, r: { c: ['#FFF3A3', '#F59E0B'] },
        b: '<path d="M27 32c0 7 1 11 2 17" fill="none" stroke="#16A34A" stroke-width="2.2" stroke-linecap="round"/><path class="p1" d="M28.5 44c-1-6.5 3.5-11 10-10.5.6 6.3-3.6 10.6-10 10.5z" fill="url(#$l)"/><g class="p3">' + [0, 72, 144, 216, 288].map(function (a) { return '<ellipse cx="27" cy="13.5" rx="6.2" ry="9" transform="rotate(' + a + ' 27 23)" fill="url(#$a)"/>'; }).join('') + '<circle cx="27" cy="23" r="5" fill="url(#$c)"/></g><g class="p2"><circle cx="45" cy="12" r="4.2" fill="#C084FC"/><circle cx="45" cy="12" r="1.6" fill="#FDE68A"/></g>' },
      maps: { bg: ['#E8FBEF', '#C8F1D8'], g: { a: ['#BBF7D0', '#86EFAC'], b: ['#EF4444', '#B91C1C'] },
        b: '<g class="p3"><path d="M7 14l14-4.5v33L7 47z" fill="url(#$a)"/><path d="M21 9.5l14 4.5v33l-14-4.5z" fill="#F0FDF4"/><path d="M35 14l14-4.5v33L35 47z" fill="url(#$a)"/><path d="M7 33c6-3 9 2 14-1s8-7 14-4 9 1 14-2" fill="none" stroke="#38BDF8" stroke-width="2.6" stroke-linecap="round"/><path d="M12 22h6M26 20l5 6M40 38h5" stroke="#16A34A" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="1 2.6"/></g><g class="p2"><path d="M33 8.5a7 7 0 0 1 7 7c0 5.2-7 12-7 12s-7-6.8-7-12a7 7 0 0 1 7-7z" fill="url(#$b)"/><circle cx="33" cy="15.5" r="2.6" fill="#fff"/></g>' },
      draw: { bg: ['#FFF5E6', '#FFDDB8'], g: { a: ['#FB923C', '#DB2777'] },
        b: '<path class="p1" d="M8 40c5-9 9-12 12-8s1 9 5 9 6-12 10-15 7 2 6 6" fill="none" stroke="url(#$a)" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/><g class="p2"><g transform="rotate(45 38 19)"><rect x="34.5" y="4" width="7" height="24" rx="1.6" fill="#FACC15"/><rect x="34.5" y="4" width="7" height="4.5" rx="1.6" fill="#F472B6"/><path d="M34.5 28h7L38 34z" fill="#FDE6C8"/><path d="M36.6 31.5h2.8L38 34z" fill="#334155"/></g></g>' }
    };
  })();
  var TINT = {
    shapes: ['#FDBA74', '#EA580C'], lines: ['#A5B4FC', '#4F46E5'], icons: ['#7CC0FF', '#2563EB'], emoji: ['#FDE047', '#EA580C'],
    stickers: ['#F9A8D4', '#DB2777'], illustrations: ['#A7F3D0', '#16A34A'], frames: ['#C4B5FD', '#7C3AED'], grids: ['#F0ABFC', '#C026D3'],
    charts: ['#67E8F9', '#0E7490'], tables: ['#FCD34D', '#D97706'], qr: ['#A8B5C8', '#334155'], waves: ['#7DD3FC', '#0369A1'],
    gradients: ['#FDA4AF', '#8B5CF6'], patterns: ['#D9F99D', '#4D7C0F'], '3d': ['#D8B4FE', '#9333EA'], xmas: ['#FCA5A5', '#B91C1C']
  };
  function hashTint(id) {
    var h = 0;
    for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    var hue = h % 360;
    return ['hsl(' + hue + ' 85% 78%)', 'hsl(' + hue + ' 70% 40%)'];
  }
  var ARTN = 0;
  function safeColor(v) { return /^[#\w\s(),.%-]+$/.test(String(v)) ? String(v) : '#888'; }
  function grads(d, pre) {
    var out = '';
    Object.keys(d.g || {}).forEach(function (k) { var s = d.g[k]; out += '<linearGradient id="' + pre + k + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + s[0] + '"/><stop offset="1" stop-color="' + s[1] + '"/></linearGradient>'; });
    Object.keys(d.r || {}).forEach(function (k) { var s = d.r[k]; out += '<radialGradient id="' + pre + k + '" cx="' + (s[2] || '50%') + '" cy="' + (s[3] || '50%') + '" r="' + (s[2] ? '75%' : '50%') + '"><stop offset="0" stop-color="' + s[0] + '"/><stop offset="1" stop-color="' + s[1] + '"/></radialGradient>'; });
    return out;
  }
  function art(cat, cls) {
    var id = ALIAS[cat.id] || cat.id;
    var d = ART[id] || ART[cat.art] || null;
    var pre = 'ea' + (++ARTN) + '-';
    var t = cat.tint && cat.tint.length === 2 ? cat.tint : TINT[id] || hashTint(String(id));
    var bg = d ? d.bg : [t[0], t[1]];
    var defs = '<clipPath id="' + pre + 'k"><rect width="56" height="56" rx="15"/></clipPath>' +
      '<linearGradient id="' + pre + 'bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:' + safeColor(bg[0]) + '"/><stop offset="1" style="stop-color:' + safeColor(bg[1]) + '"' + (d ? '' : ' stop-opacity=".85"') + '/></linearGradient>' +
      '<filter id="' + pre + 'f" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.6"/></filter>' + (d ? grads(d, pre) : '');
    var body;
    var over = '';
    if (d) body = d.b.replace(/\$/g, pre);
    else {
      /* A category registered later: its tint, a soft orb, and its own icon (white) or a pair of sparkles. */
      body = '<circle class="p1" cx="44" cy="46" r="18" style="fill:' + safeColor(t[1]) + '" opacity=".28"/><circle class="p2" cx="12" cy="10" r="9" fill="#fff" opacity=".35"/>';
      var ic = typeof cat.icon === 'string' && /^\s*<svg[\s>]/i.test(cat.icon) ? cat.icon : null;
      if (ic) over = '<span class="el-art-ic">' + ic.replace(/^\s*<svg/i, '<svg aria-hidden="true" focusable="false"') + '</span>';
      else body += '<g class="p3" fill="#fff"><path d="M28 12l3.6 9.9 9.9 3.6-9.9 3.6L28 39l-3.6-9.9-9.9-3.6 9.9-3.6z"/><path d="M41 34l1.6 4.4 4.4 1.6-4.4 1.6L41 46l-1.6-4.4-4.4-1.6 4.4-1.6z" opacity=".8"/></g>';
    }
    return '<span class="el-art' + (d ? '' : ' is-plain') + (cls ? ' ' + cls : '') + '" aria-hidden="true" style="--t1:' + safeColor(t[0]) + ';--t2:' + safeColor(t[1]) + '">' +
      '<svg class="el-tart" viewBox="0 0 56 56" aria-hidden="true" focusable="false"><defs>' + defs + '</defs>' + (d ? '' : '<rect width="56" height="56" rx="15" fill="#fff"/>') +
      '<rect width="56" height="56" rx="15" fill="url(#' + pre + 'bg)"/><g clip-path="url(#' + pre + 'k)">' + body + '</g>' +
      '<rect x=".5" y=".5" width="55" height="55" rx="14.5" fill="none" stroke="#fff" stroke-opacity=".55"/></svg>' + over + '</span>';
  }

  /* ---------- Categories: built in, then whatever LE.elementsCategories adds ---------- */
  /* Shape groups come with the shape catalogue (LE.assets.shapeGroups, le-assets.js); these are the fallback. */
  var SHAPE_GROUPS = (LE.assets && LE.assets.shapeGroups && LE.assets.shapeGroups()) || [
    ['basic', 'Basic', ['rectangle', 'rounded-rectangle', 'ellipse', 'triangle', 'right-triangle', 'diamond', 'half-circle', 'arch', 'ring', 'arc', 'parallelogram', 'trapezoid', 'cylinder']],
    ['stars', 'Stars & polygons', ['star', 'burst', 'pentagon', 'hexagon', 'octagon', 'plus', 'cross']],
    ['arrows', 'Arrows', ['arrow-right', 'arrow-double', 'arrow-curved', 'chevron']],
    ['speech', 'Speech & symbols', ['speech-round', 'speech-square', 'cloud', 'heart']],
    ['organic', 'Organic', ['blob', 'blob-2', 'blob-3']]
  ];
  /* Sticker categories: [id, label]. Members come from the `category` of each sticker in assets/data/stickers.json (scripts/stickers-more.js),
     so a new sticker only needs a category there. 'styles' is the withicons sticker-like styles (le-studio-icons.js). */
  var STICKER_GROUPS = [['badges', 'Sale & badges'], ['bubbles', 'Speech & comic'], ['doodles', 'Doodles & arrows'], ['sparkles', 'Stars & sparkles'], ['hearts', 'Hearts'], ['faces', 'Faces'], ['weather', 'Weather'], ['food', 'Food'], ['celebrate', 'Celebrate'], ['social', 'Social'], ['tape', 'Tape'], ['notes', 'Paper notes'], ['labels', 'Labels'], ['marks', 'Checks & marks'], ['frames', 'Frames & shapes'], ['stamps', 'Stamps'], ['styles', 'Sticker styles']];
  var LINE_GROUPS = [['lines', 'Lines', null], ['arrows', 'Arrows', null]];
  var SOON_DESC = {
    illustrations: 'Banners, badges, frames, garlands, shop and school graphics, scenes and people that take your colours.',
    waves: 'Waves, blobs and layered shapes for edges and backgrounds.',
    gradients: 'Soft colour blends to place as shapes.',
    patterns: 'Repeating patterns to fill a shape.',
    '3d': 'Objects with depth and light.'
  };
  var BUILT = [
    { id: 'shapes', title: 'Shapes', help: 'el.shapes', keywords: 'shape square circle rectangle triangle star polygon blob badge banner ribbon bubble callout frame seal shield', filters: [['all', 'All']].concat(SHAPE_GROUPS.map(function (g) { return [g[0], g[1]]; })), open: openShapes },
    { id: 'lines', title: 'Lines & arrows', help: 'el.lines', keywords: 'line arrow divider rule curve dashed', filters: [['all', 'All']].concat(LINE_GROUPS.map(function (g) { return [g[0], g[1]]; })), open: openLines },
    { id: 'icons', title: 'Icons', help: 'el.icons', keywords: 'icon symbol pictogram', open: openIcons },
    { id: 'emoji', title: 'Emoji', help: 'el.emoji', keywords: 'emoji smiley face', filters: null, open: openEmoji },
    { id: 'stickers', title: 'Stickers', help: 'el.stickers', keywords: 'sticker badge stamp label ribbon tape doodle', filters: [['all', 'All']].concat(STICKER_GROUPS.map(function (g) { return [g[0], g[1]]; })), open: openStickers },
    { id: 'illustrations', title: 'Graphics', help: 'el.graphics', keywords: 'graphic graphics vector illustration drawing art scene people', own: openIllus },
    { id: 'frames', title: 'Frames', help: 'el.frames', keywords: 'frame mask photo crop circle puzzle jigsaw tiles mosaic strips arch', open: openFrames },
    { id: 'grids', title: 'Grids', help: 'el.grid', keywords: 'grid collage photo cells layout', open: openGrids },
    { id: 'charts', title: 'Charts', help: 'el.chart', keywords: 'chart graph bar pie line data numbers', direct: function (c) { c.openPanel('chart', { back: 'elements' }); } },
    { id: 'tables', title: 'Tables', help: 'el.tables', keywords: 'table rows columns data spreadsheet', open: openTables },
    { id: 'qr', title: 'QR codes', help: 'el.qr', keywords: 'qr code scan link barcode', open: openQr },
    { id: 'waves', title: 'Waves & shapes', keywords: 'wave blob divider organic squiggle blurry orb generator', own: openWaves },
    { id: 'gradients', title: 'Gradients', keywords: 'gradient blend colour fade orb glow blur aura', own: openGradients },
    { id: 'patterns', title: 'Patterns', keywords: 'pattern repeat texture seamless', own: openPatterns },
    { id: '3d', title: '3D', keywords: '3d three dimensional object render' },
    { id: 'xmas', title: 'Christmas & winter', help: 'el.xmas', keywords: 'christmas xmas winter holiday santa snow festive', open: openXmas, season: true }
  ];
  BUILT.forEach(function (b) { if (!b.open && !b.direct && !b.own) b.builtinSoon = true; });
  var SUB_TITLES = { grainy: 'Noise shapes', solid: 'Solid shapes' };
  var ALIAS = { illustration: 'illustrations', graphics: 'illustrations', graphic: 'illustrations', coolshapes: 'illustrations', 'cool-shapes': 'illustrations', 'waves-shapes': 'waves', generators: 'waves', generator: 'waves', wave: 'waves', blobs: 'waves', gradient: 'gradients', pattern: 'patterns', 'three-d': '3d', christmas: 'xmas', chart: 'charts', table: 'tables', grid: 'grids', frame: 'frames', line: 'lines', shape: 'shapes', icon: 'icons', sticker: 'stickers' };
  function reg() { return Array.isArray(LE.elementsCategories) ? LE.elementsCategories : []; }
  function inSeason() { return !!(P._xmasSeason && P._xmasSeason()); }
  function cats() {
    var list = BUILT.map(function (b) { return Object.assign({}, b); });
    var byId = {};
    var topics = D().EMOJI_TOPICS;
    if (topics) list.filter(function (x) { return x.id === 'emoji'; })[0].filters = topics.map(function (t) { return [t[1].toLowerCase(), t[1]]; });
    if (D().FRAME_GROUPS) list.filter(function (x) { return x.id === 'frames'; })[0].filters = [['all', 'All']].concat(D().FRAME_GROUPS);
    list.forEach(function (x) { byId[x.id] = x; });
    reg().forEach(function (r) {
      if (!r || typeof r.id !== 'string' || !r.id) return;
      var id = ALIAS[r.id] || r.id;
      var cur = byId[id];
      if (!cur) { cur = byId[id] = { id: id }; list.splice(list.length - 1, 0, cur); }
      Object.keys(r).forEach(function (k) { if (k !== 'id' && r[k] != null) cur[k] = r[k]; });
      if (r.open || r.module) cur.builtinSoon = false;
    });
    /* "Illustrations" is called Graphics (owner, round 5); the id stays, so deep links and saved options keep working. */
    var gfx = byId.illustrations;
    if (gfx) { gfx.title = 'Graphics'; gfx.keywords = 'graphic graphics vector illustration drawing art scene people noise grain grainy solid cool shapes banner ribbon badge seal frame border garland bunting shop sale school teacher food menu festival diwali callout'; }
    /* Cool shapes' two sets (Noise, Solid) live inside Graphics: no row or tile of their own, a shelf and a page each in
       Graphics, and their own groups in the search. */
    list.forEach(function (x) {
      var m = /^coolshapes-(\w+)$/.exec(x.id);
      if (!m) return;
      x.hidden = true;
      x.parent = 'illustrations';
      x.title = SUB_TITLES[m[1]] || x.title;
    });
    /* In season the holiday collection leads the grid. */
    if (inSeason()) { var x = byId.xmas; list.splice(list.indexOf(x), 1); list.unshift(x); }
    return list;
  }
  function catById(id) { id = ALIAS[id] || id; return cats().filter(function (x) { return x.id === id; })[0] || null; }
  function isSoon(cat) { return !cat.own && !cat.open && !cat.direct && !cat.module; }
  /* A registered open() that ignores the host (it opens another panel) is a direct link, not a page. Elements' own page for
     the category (waves, gradients, patterns, illustrations: they add layers) wins over it. */
  function opener(cat) { return cat.own || (cat.open && cat.open.length >= 2 ? cat.open : null); }

  /* ---------- State: scroll per view, search sequence ---------- */
  var SCROLL = {};
  var seq = 0;
  function viewKey(o) { return (o.tab && o.tab !== 'search' ? o.tab : 'all') + (o.f ? ':' + o.f : ''); }
  function saveScroll(c) { if (c.E && c.E.panelBody && c.S.panel === 'elements') SCROLL[viewKey(c.S.panelOpts)] = c.E.panelBody.scrollTop; }
  function restoreScroll(c, key) {
    var top = SCROLL[key];
    if (!top || !c.E || !c.E.panelBody) return;
    /* opened anew (a tab, or closed and opened again): at its top. The place is for a redraw and for the way back. */
    if (c.S.freshAt && Date.now() - c.S.freshAt < 600) { delete SCROLL[key]; return; }
    var pb = c.E.panelBody, tries = 0;
    /* Content that arrives later (thumbnails, a module) makes the page taller: try again until it fits. */
    (function again() {
      if (c.S.panel !== 'elements' || viewKey(c.S.panelOpts) !== key) return;
      pb.scrollTop = top;
      if (Math.abs(pb.scrollTop - top) > 2 && ++tries < 12) setTimeout(again, 80);
    })();
  }
  /* ---------- Navigation: the home, then a page stack (LE.pk.stack) ----------
     A category is a page pushed over the home (Back, its title, its own search); a category can push deeper pages through
     opts.push (Illustrations › Open Peeps › Sitting). Where it is lives in c.S.panelOpts: tab (the category) and path (the
     ids of the deeper pages), so a redraw of the panel puts the same pages back, instantly, at the same scroll positions. */
  var NAV = { pages: [], scroll: [] };
  function pk() { return LE.pk; }
  function bodyOf(c) { return c.E && c.E.panelBody; }
  function catPage(c, cat, extra) {
    return Object.assign({ id: cat.id, title: cat.title, render: function (pg, api) { category(c, pg, cat, api); } }, extra || {});
  }
  function openCat(c, cat, extra) {
    if (!cat) return;
    if (cat.direct) { cat.direct(c); return; }
    extra = extra || {};
    /* A set that lives inside another category (Graphics › Noise shapes): the parent's page, then the set's. */
    var up = cat.parent ? catById(cat.parent) : null;
    if (up && up !== cat) {
      var b0 = bodyOf(c);
      if (c.S.panel !== 'elements' || !b0 || !pk() || !b0.classList.contains('el-panel')) { c.openPanel('elements', { tab: cat.id, cq: extra.q || '' }); return; }
      openCat(c, up);
      pk().push(b0, subPage(c, cat, extra.q));
      return;
    }
    if (!opener(cat) && cat.open && !cat.module) { cat.open(c); return; }   /* a link to another panel */
    var body = bodyOf(c);
    if (c.S.panel !== 'elements' || !body || !pk() || !body.classList.contains('el-panel')) {
      c.openPanel('elements', { tab: cat.id, cq: extra.q || '', f: extra.f });
      return;
    }
    var po = c.S.panelOpts;
    while (pk().depth(body)) pk().back(body, { instant: true });
    po.tab = cat.id; po.cq = extra.q || ''; po.f = extra.f || null; po.path = [];
    if (cat.id === 'icons') { po.wiQ = extra.q || ''; if (extra.q) po.wiMode = 'browse'; }
    NAV.pages = []; NAV.scroll = [body.scrollTop];
    pk().push(body, catPage(c, cat));
  }
  /* Keeps panelOpts in step with the stack (Back, Esc, a swipe, a page a category pushed) and the scroll of each level. */
  function wire(c, body) {
    if (body.__elWired) return;
    body.__elWired = true;
    var mine = function () { return c.S.panel === 'elements' && body.classList.contains('el-panel'); };
    body.addEventListener('pk-back', function (e) {
      if (!mine()) return;
      var dd = e.detail.depth, po = c.S.panelOpts;
      if (!dd) {
        po.tab = 'all'; po.cq = ''; po.f = null; po.path = []; NAV.pages = []; if (po.q) po.tab = 'search';
        var top = body.scrollTop;
        if (body.__elHomeRefresh) { body.__elHomeRefresh(); body.scrollTop = top; }
      }
      else { po.path = (po.path || []).slice(0, dd - 1); NAV.pages = NAV.pages.slice(0, dd - 1); }
    });
    body.addEventListener('pk-drill', function (e) {
      if (!mine() || e.detail.instant || e.detail.depth < 2) return;
      var top = body.querySelector(':scope > .pk-page.is-top'), dd = e.detail.depth, po = c.S.panelOpts;
      po.path = (po.path || []).slice(0, dd - 2).concat([String(e.detail.id || '')]);
      NAV.pages = NAV.pages.slice(0, dd - 2).concat([top && top.__pkPage]);
    });
    body.addEventListener('scroll', function () {
      if (!mine()) return;
      var dd = pk() ? pk().depth(body) : 0;
      NAV.scroll[dd] = body.scrollTop;
      NAV.scroll.length = dd + 1;
      if (!dd && !c.S.panelOpts.q) SCROLL.all = body.scrollTop;
    }, { passive: true });
  }

  /* ---------- The panel ---------- */
  P._elements = function (c, body, o) {
    var po = c.S.panelOpts || o;
    var again = body.classList.contains('el-panel');   /* drawn again while open (a module arrived, a redraw) */
    var tab = po.tab || 'all';
    if (tab === 'search') tab = 'all';
    var cat = tab === 'all' ? null : catById(tab);
    /* openPanel('elements', { tab, q }) from elsewhere: q is the category's search. */
    if (cat && po.cq == null && po.q) { po.cq = po.q; po.q = ''; }
    /* A deep link to a set inside another category ({ tab: 'coolshapes-grainy' }): the parent, with the set's page on it. */
    if (cat && cat.parent && catById(cat.parent)) {
      var sub = cat;
      cat = catById(cat.parent);
      po.tab = cat.id;
      po.path = [sub.id];
      NAV.pages = [subPage(c, sub, po.cq || '')];
      po.cq = '';
    } else if (cat && cat.id !== tab) po.tab = cat.id;   /* (an alias: 'graphics', 'coolshapes' → illustrations) */
    body.classList.add('el-panel');
    gutters(body);
    keepFocus(body);
    if (pk()) wire(c, body);
    var sc = again ? NAV.scroll.slice() : [];
    if (!again) { NAV.scroll = []; if (!cat) { NAV.pages = []; po.path = []; } }
    home(c, body, po);
    if (!cat || cat.direct || !pk()) { if (cat && cat.direct && !again) { po.tab = 'all'; } return; }
    var homeTop = again ? (sc[0] || 0) : (SCROLL.all || 0);
    pk().drill(body, catPage(c, cat, { instant: true, scroll: homeTop, top: sc[1] || 0 }));
    var path = po.path || [], kept = [];
    for (var i = 0; i < path.length; i++) {
      var pg = NAV.pages[i];
      if (!pg || String(pg.id || '') !== path[i]) break;
      pk().drill(body, Object.assign({}, pg, { instant: true, scroll: sc[i + 1] || 0, top: sc[i + 2] || 0 }));
      kept.push(path[i]);
    }
    po.path = kept;
    NAV.pages = NAV.pages.slice(0, kept.length);
  };

  /* The panel can be drawn again under the keyboard (a module that arrives redraws it): focus goes back to the same
     control (same tile, filter or style) instead of falling to the page. */
  var lastFocus = null;
  var FOCUS_KEYS = ['data-style', 'data-cat', 'data-f', 'data-el-id', 'data-name', 'data-id', 'data-xmas'];
  document.addEventListener('focusin', function (e) {
    var t = e.target, pb = document.getElementById('sx-panel-body');
    if (!pb || !pb.classList.contains('el-panel') || !pb.contains(t) || !t.getAttribute) return;
    var sel = null;
    FOCUS_KEYS.some(function (a) { var v = t.getAttribute(a); if (v) { sel = (t.classList[0] ? '.' + t.classList[0] : '') + '[' + a + '="' + String(v).replace(/["\\]/g, '\\$&') + '"]'; return true; } });
    if (!sel && t.matches('.el-head input[type="search"]')) sel = '.el-head input[type="search"]';
    lastFocus = sel ? { sel: sel, at: Date.now() } : null;
  }, true);
  function keepFocus(body) {
    var lf = lastFocus;
    if (!lf || Date.now() - lf.at > 30000) return;
    var a = document.activeElement;
    if (a && a !== document.body && body.contains(a)) return;
    if (a && a !== document.body && !body.contains(a)) return;   /* focus is somewhere else on purpose */
    /* Only until the person moves on: a pointer that moves or presses ends it (a hover may be previewing something). */
    var off = false, stop = function () { off = true; document.removeEventListener('pointermove', stop, true); document.removeEventListener('pointerdown', stop, true); };
    document.addEventListener('pointermove', stop, true);
    document.addEventListener('pointerdown', stop, true);
    setTimeout(stop, 1300);
    [0, 150, 500, 1200].forEach(function (ms) {
      setTimeout(function () {
        if (off) return;
        var now = document.activeElement;
        if (now && now !== document.body && now !== document.documentElement) return;
        var n = body.querySelector(lf.sel);
        if (n) try { n.focus({ preventScroll: true }); if (n.setSelectionRange) n.setSelectionRange(n.value.length, n.value.length); } catch (e) {}
      }, ms);
    });
  }
  /* The panel's side padding (each skin has its own) for the header to reach both edges (studio-elements.css). */
  function gutters(body) {
    var cs = getComputedStyle(body);
    body.style.setProperty('--el-pl', cs.paddingLeft);
    body.style.setProperty('--el-pr', cs.paddingRight);
  }
  window.addEventListener('resize', function () {
    var c = studio();
    if (c && c.S.panel === 'elements' && c.E && c.E.panelBody) gutters(c.E.panelBody);
  });
  /* The sticky header: opaque, full width, a hairline under it. */
  function header(c, body, o) {
    /* (A category is a page: its Back chevron and title are in the panel header, LE.pk.drill.) */
    var bar = c.h('<div class="sx-sticky el-head' + (o.cat ? ' is-cat' : ' is-home') + (o.cat && o.cat.id === 'icons' ? ' is-icons' : '') + '"></div>');
    body.appendChild(bar);
    var ph = o.ph || (o.cat ? (o.cat.id === 'icons' ? 'Search 1,000 icons' : 'Search ' + o.cat.title.toLowerCase()) : 'Search shapes, icons, graphics, 3D…');
    /* (a box from a panel drawn over since then stays quiet: its late, debounced search must not cancel the new one) */
    var input = U().searchBox(c, bar, ph, o.q || '', function (v) { if (input && !input.isConnected) return; o.onSearch(v); });
    input.parentNode.classList.add('el-search');
    input.parentNode.setAttribute('data-le-help', o.cat ? 'el.search.cat' : 'el.search');
    input.parentNode.setAttribute('data-le-help-at', 'none');
    input.setAttribute('enterkeyhint', 'search');
    /* Every keystroke is kept at once (the search itself waits for a pause): a redraw while typing loses nothing. */
    input.addEventListener('input', function () {
      var v = input.value.trim(), po = c.S.panelOpts;
      if (o.cat && o.cat.id === 'icons') po.wiQ = v;
      else if (o.cat) { if (o.sub) o.sub.q = v; else po.cq = v; }
      else { po.q = v; po.tab = v ? 'search' : 'all'; }
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') {
        var first = body.querySelector('.el-main .sx-tile, .el-main .el-tile, .el-main .el-cat, .el-main .el-item, .el-view .sx-tile, .el-view button');
        if (first) { e.preventDefault(); first.focus(); }
      } else if (e.key === 'Escape' && input.value) { e.preventDefault(); e.stopPropagation(); input.value = ''; o.onSearch(''); }
    });
    if (o.filters && o.filters.length > 1) bar.appendChild(filterRow(c, o.filters, o.f || o.filters[0][0], o.onFilter));
    return { bar: bar, input: input };
  }

  /* A row of sub-filters that never clips: it scrolls sideways, fades at the edge that has more, and has arrow buttons
     where there is a mouse. Arrow keys move between filters. */
  function filterRow(c, list, active, onPick) {
    var wrap = c.h('<div class="el-filters" data-le-help="el.filters" data-le-help-at="none"><button type="button" class="el-fbtn is-prev" tabindex="-1" aria-hidden="true">' + c.ic('back') + '</button><div class="el-frow" role="tablist" aria-label="Filter"></div><button type="button" class="el-fbtn is-next" tabindex="-1" aria-hidden="true">' + c.ic('right') + '</button></div>');
    var row = wrap.querySelector('.el-frow');
    list.forEach(function (f) {
      var b = c.h('<button type="button" role="tab" class="el-f" data-f="' + c.esc(f[0]) + '" aria-selected="' + (f[0] === active) + '" tabindex="' + (f[0] === active ? 0 : -1) + '">' + c.esc(f[1]) + '</button>');
      b.onclick = function () {
        [].forEach.call(row.children, function (x) { x.setAttribute('aria-selected', String(x === b)); x.tabIndex = x === b ? 0 : -1; });
        into(b);
        onPick(f[0]);
      };
      row.appendChild(b);
    });
    row.addEventListener('keydown', function (e) {
      var k = e.key, items = [].slice.call(row.children), i = items.indexOf(document.activeElement);
      if (i < 0) return;
      var j = k === 'ArrowRight' ? i + 1 : k === 'ArrowLeft' ? i - 1 : k === 'Home' ? 0 : k === 'End' ? items.length - 1 : -2;
      if (j === -2) return;
      e.preventDefault();
      j = Math.max(0, Math.min(items.length - 1, j));
      items[j].focus();
      items[j].click();
    });
    function update() {
      var more = row.scrollWidth > row.clientWidth + 2;
      wrap.classList.toggle('can-l', more && row.scrollLeft > 2);
      wrap.classList.toggle('can-r', more && row.scrollLeft + row.clientWidth < row.scrollWidth - 2);
    }
    function into(b) {
      var l = b.offsetLeft, r = l + b.offsetWidth;
      if (l < row.scrollLeft + 24) row.scrollLeft = Math.max(0, l - 32);
      else if (r > row.scrollLeft + row.clientWidth - 24) row.scrollLeft = r - row.clientWidth + 32;
    }
    function step(dir) {
      var by = Math.max(80, row.clientWidth * 0.7) * dir;
      try { row.scrollBy({ left: by, behavior: reduced() ? 'auto' : 'smooth' }); } catch (e) { row.scrollLeft += by; }
    }
    wrap.querySelector('.is-prev').onclick = function () { step(-1); };
    wrap.querySelector('.is-next').onclick = function () { step(1); };
    row.addEventListener('scroll', update, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(update).observe(row);
    requestAnimationFrame(function () { var on = row.querySelector('[aria-selected="true"]'); if (on) into(on); update(); });
    return wrap;
  }

  /* ---------- Home ---------- */
  function home(c, body, o) {
    var main = c.h('<div class="el-main el-home"></div>');
    var q = o.q || '';
    var h = header(c, body, {
      q: q,
      onSearch: function (v) {
        c.S.panelOpts.q = v;
        c.S.panelOpts.tab = v ? 'search' : 'all';
        draw(v);
        if (!v) requestAnimationFrame(function () { restoreScroll(c, 'all'); });
        else if (c.E && c.E.panelBody) c.E.panelBody.scrollTop = 0;
      }
    });
    /* Under the search: every category as a chip (one tap opens it); while searching, the same row filters the results. */
    var jump = c.h('<div class="el-jump" data-le-help="el.categories" data-le-help-at="none"></div>');
    h.bar.appendChild(jump);
    /* The search's count, said once its groups have answered (one region that stays, so each new search is heard). */
    h.bar.appendChild(c.h('<p class="sr-only el-said" role="status" aria-live="polite"></p>'));
    body.appendChild(main);
    var tools = c.h('<div class="el-tools" data-el-slot="tools"></div>');
    body.appendChild(tools);
    function draw(v) {
      main.innerHTML = '';
      tools.hidden = !!v;
      main.classList.toggle('is-search', !!v);
      var shelf = body.querySelector(':scope > .xm-shelf');
      if (shelf) shelf.hidden = !!v;   /* results take the whole panel */
      jump.innerHTML = '';
      if (v) { results(c, main, v, null, jump); return; }
      /* Top to bottom (owner, round 5): the holiday shelf in season (le-studio-xmas.js, above this), Photos, Recently used,
         Suggested for this design, a tile per category, then a row per category. To move a section, move its call here.
         (The category chips under the search gave way to the tiles; while searching that row filters the results.) */
      shelves(c, main);
      recentSec(c, main);
      recommendSec(c, main);
      catTiles(c, main);
      catGrid(c, main);
    }
    draw(q);
    /* Back from a category: what was added there shows in Recently used (and may change the suggestions). */
    body.__elHomeRefresh = function () {
      if (main.classList.contains('is-search') || !main.isConnected) return;
      [].forEach.call(main.querySelectorAll(':scope > .el-sec-recent, :scope > .el-sec-recs'), function (n) { n.remove(); });
      var tmp = document.createElement('div');
      recentSec(c, tmp);
      recommendSec(c, tmp);
      var at = main.querySelector(':scope > .el-sec-tiles');
      while (tmp.firstChild) main.insertBefore(tmp.firstChild, at);
    };
    /* The holiday shelf in season (le-studio-xmas.js puts it right under the search). */
    if (!q && inSeason() && P._elHook) P._elHook(c, main, 'all', '');
    if (!q) requestAnimationFrame(function () { restoreScroll(c, 'all'); });
    return h;
  }
  /* A category may add a row of its own to the home (cat.shelf(ctx, host)): Photos shows a few photos to add at once. */
  function shelves(c, main) {
    cats().forEach(function (ct) { if (typeof ct.shelf === 'function') try { ct.shelf(c, main); } catch (e) { console.error(e); } });
  }
  function secHead(c, title, help, extra) {
    var s = c.h('<section class="el-sec"><div class="el-sec-h"><h3>' + c.esc(title) + '</h3>' + (extra || '') + '</div><div class="el-sec-b"></div></section>');
    if (help) s.setAttribute('data-le-help', help);
    return s;
  }

  /* Every category as a tile (3 columns): its picture and name; a tap opens it as a page (Charts opens its panel). The
     tiles come in once per visit with a short stagger; hover and focus lift the picture and part its layers. */
  var tilesShown = false;
  function catTiles(c, main) {
    var list = cats().filter(function (x) { return !x.hidden; });
    var s = secHead(c, 'Categories', 'el.categories');
    s.classList.add('el-sec-tiles');
    s.querySelector('.el-sec-h').setAttribute('data-le-help-at', 'none');
    var g = c.h('<div class="el-tiles" role="group" aria-label="Element categories"></div>');
    var enter = !tilesShown && !reduced();
    tilesShown = true;
    if (enter) g.classList.add('is-enter');
    list.forEach(function (cat, i) {
      var soon = isSoon(cat);
      var b = c.h('<button type="button" class="el-tile' + (soon ? ' is-soon' : '') + '" data-cat="' + c.esc(cat.id) + '" tabindex="' + (i ? -1 : 0) + '" style="--i:' + Math.min(i, 14) + '"' +
        ' data-le-help="' + c.esc(cat.help || (soon ? 'el.soon' : 'el.cat')) + '" data-le-help-at="none" aria-label="' + c.esc(cat.title + (soon ? ', coming soon' : '')) + '">' +
        art(cat) + '<span class="el-tile-t">' + c.esc(cat.title) + '</span>' + (soon ? '<span class="el-soon" aria-hidden="true">Soon</span>' : '') + '</button>');
      b.onclick = function () { openCat(c, cat); };
      g.appendChild(b);
    });
    if (enter) setTimeout(function () { g.classList.remove('is-enter'); }, 1000);   /* (after the last tile is in; a redraw never replays it) */
    rove(g, '.el-tile');
    s.querySelector('.el-sec-b').appendChild(g);
    s.__elIds = cats().map(function (x) { return x.id + (isSoon(x) ? '?' : '') + (x.hidden ? '-' : ''); }).join(',');
    main.appendChild(s);
    return s;
  }
  /* The categories, one row each (LE.pk.shelf): its art, name and count, 3 or 4 real items to add straight away, and
     "See all ›", which opens the category as a page (or, for a small set, the rest in place). */
  function catGrid(c, main) {
    var s = c.h('<section class="el-sec el-sec-cats" aria-label="Element categories"></section>');
    main.appendChild(s);
    cats().forEach(function (cat) {
      /* (a set shown under a parent row; a category with its own home row, like Photos) */
      if (cat.hidden || typeof cat.shelf === 'function') return;
      var soon = isSoon(cat);
      var small = SMALL[cat.id];
      var o = { id: cat.id, title: cat.title, count: cat.count != null ? cat.count : COUNT[cat.id], desc: soon ? (cat.desc || SOON_DESC[cat.id] || 'Coming soon') : null };
      o.preview = function (box, max) { return previewInto(c, cat, box, max); };
      if (small && !soon) o.expand = function (box) { small(c, box); };
      else o.more = function () { openCat(c, cat); };
      if (cat.direct) o.moreLabel = 'Open';
      var sh = pk() ? pk().shelf(s, o) : null;
      if (!sh) return;
      var row = sh.el;
      row.classList.add('el-row');
      if (soon) row.classList.add('is-soon');
      row.setAttribute('data-cat', cat.id);
      /* The row's own art leads its title and opens it too (a 44 px target with the name). */
      var hd = row.querySelector('.pk-shelf-h');
      var go = c.h('<button type="button" class="el-cat' + (soon ? ' is-soon' : '') + (cat.id === 'charts' ? ' sx-el-chart' : '') + (cat.id === '3d' ? ' sx-el-3d' : '') + (cat.id === 'xmas' ? ' xm-entry' : '') + '" data-cat="' + c.esc(cat.id) + '" data-le-help="' + c.esc(cat.help || (soon ? 'el.soon' : 'el.cat')) + '" data-le-help-at="none" aria-label="' + c.esc(cat.title + (soon ? ', coming soon' : '')) + '">' + art(cat, 'is-row') + '</button>');
      go.onclick = function () { if (small && !soon) sh.open(); else openCat(c, cat); };
      hd.insertBefore(go, hd.firstChild);
      if (soon) hd.appendChild(c.h('<span class="el-soon" aria-hidden="true">Soon</span>'));
    });
    rove(s, '.el-cat');
    [].forEach.call(s.querySelectorAll('.el-cat'), function (t, i) { t.tabIndex = i ? -1 : 0; });
    s.__elIds = cats().map(function (x) { return x.id + (isSoon(x) ? '?' : ''); }).join(',');
  }
  /* Rough sizes for the row counts (the real number shows inside the category). */
  var COUNT = { shapes: '70+', lines: 14, icons: '1,000+', emoji: '1,800+', stickers: '140+', illustrations: '1,500+', frames: 46, '3d': 102, xmas: '180+', waves: 13, patterns: '40+', 'blurry-blobs': 113, flowers: 96 };
  /* Small sets open in place instead of on a page. */
  var SMALL = { qr: function (c, box) { openQr(c, box); } };
  /* Up to max items for a category's row (Promise of item lists; see itemTile). */
  function previewItems(c, cat, max) {
    var f = PREVIEW[cat.id];
    if (f) return Promise.resolve().then(function () { return f(c, max); });
    if (typeof cat.preview === 'function') return Promise.resolve(cat.preview(max)).then(function (l) { return regItems(l); });
    if (typeof cat.search === 'function') return Promise.resolve(cat.search('', max)).then(function (l) { return regItems(l); });
    return Promise.resolve([]);
  }
  function regItems(list) { return (list || []).map(function (x) { return x && x.id ? { kind: 'reg', id: String(x.id), name: x.name, thumb: x.thumb, insert: x.insert } : null; }).filter(Boolean); }
  function previewInto(c, cat, box, max) {
    return previewItems(c, cat, max).then(function (items) {
      (items || []).slice(0, max).forEach(function (it) { box.appendChild(it.glyph ? glyphTile(c, it) : itemTile(c, it, 'el-ptile')); });
      rove(box, '.el-item');
      [].forEach.call(box.children, function (t, i) { t.tabIndex = i ? -1 : 0; });
      paintLazy(c, box);
    }).catch(function () {});
  }
  /* A tile drawn from inline art (charts, tables, grids: things that are made, not picked from a list). */
  function glyphTile(c, it) {
    var b = c.h('<button type="button" class="sx-tile el-item is-glyph" aria-label="' + c.esc(it.name) + '" title="' + c.esc(it.name) + '">' + it.glyph + '</button>');
    if (it.data) b.setAttribute('data-el-id', it.data);
    b.__elPaint = function () {};
    b.onclick = function () { it.onClick(c); };
    return b;
  }
  var G_ART = {
    bar: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="8" y="24" width="7" height="16" rx="1.5" fill="currentColor" opacity=".55"/><rect x="20.5" y="14" width="7" height="26" rx="1.5" fill="currentColor"/><rect x="33" y="19" width="7" height="21" rx="1.5" fill="currentColor" opacity=".75"/></svg>',
    line: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 36l10-10 8 6 16-18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 41h34" stroke="currentColor" stroke-width="1.5" opacity=".4"/></svg>',
    pie: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="15" fill="currentColor" opacity=".35"/><path d="M24 24V9a15 15 0 0 1 13 22.5z" fill="currentColor"/></svg>',
    donut: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="12" fill="none" stroke="currentColor" stroke-width="7" opacity=".35"/><path d="M24 12a12 12 0 0 1 11.4 15.7" fill="none" stroke="currentColor" stroke-width="7"/></svg>',
    table: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="7" y="10" width="34" height="28" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 18h34" stroke="currentColor" stroke-width="5"/><path d="M7 26h34M7 32h34M19 18v20M30 18v20" stroke="currentColor" stroke-width="1.5" opacity=".6"/></svg>',
    g2: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="7" y="9" width="15" height="30" rx="2.5" fill="currentColor" opacity=".7"/><rect x="26" y="9" width="15" height="30" rx="2.5" fill="currentColor" opacity=".4"/></svg>',
    g3: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="7" y="9" width="17" height="30" rx="2.5" fill="currentColor" opacity=".7"/><rect x="27" y="9" width="14" height="13.5" rx="2.5" fill="currentColor" opacity=".45"/><rect x="27" y="25.5" width="14" height="13.5" rx="2.5" fill="currentColor" opacity=".3"/></svg>',
    g4: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="7" y="9" width="15" height="13.5" rx="2.5" fill="currentColor" opacity=".7"/><rect x="26" y="9" width="15" height="13.5" rx="2.5" fill="currentColor" opacity=".45"/><rect x="7" y="25.5" width="15" height="13.5" rx="2.5" fill="currentColor" opacity=".35"/><rect x="26" y="25.5" width="15" height="13.5" rx="2.5" fill="currentColor" opacity=".6"/></svg>'
  };
  function chartItem(kind, name) { return { glyph: G_ART[kind], name: name, data: 'chart:' + kind, onClick: function (c) { c.openPanel('chart', { back: 'elements', type: kind }); } }; }
  function shapeItems(c, ids) { return ids.map(function (id) { var sp = c.shapeSpec(id); return sp ? { kind: 'shape', id: id, name: sp.name } : null; }).filter(Boolean); }
  var PREVIEW = {
    shapes: function (c) { return shapeItems(c, ['ellipse', 'star', 'heart', 'hexagon', 'rounded-rectangle']); },
    lines: function (c) {
      var all = c.shapeList().filter(function (s) { return c.isOpenShape(s.id) || /arrow/.test(s.id); });
      var pick = all.filter(function (s) { return !/arrow|chevron/.test(s.id); }).slice(0, 2).concat(all.filter(function (s) { return /arrow|chevron/.test(s.id); }).slice(0, 2));
      return pick.map(function (sp) { return { kind: 'shape', id: sp.id, name: sp.name }; });
    },
    icons: function (c) { var st = wiStyle(c); return ['heart', 'star', 'home', 'camera', 'gift'].map(function (n) { return { kind: 'svg', id: 'withicons:' + st + '/' + n, name: labelOf(n) }; }); },
    emoji: function () { return LE.assets.load('emoji').then(function () { return (LE.assets.search('smiling face', { set: 'emoji', limit: 5 }) || []).map(function (r) { return { kind: 'svg', id: r.id, name: labelOf(r.id) }; }); }); },
    stickers: function () { return ['sale-ribbon', 'starburst', 'badge-new', 'stamp-approved', 'sparkles'].map(function (n) { return { kind: 'svg', id: 'stickers:' + n, name: labelOf(n) }; }); },
    /* Graphics: its pictures, and one of the Noise shapes for colour */
    illustrations: function (c, n) { return Promise.all([illusItems('', n - 1), coolItems('grainy', 1).catch(function () { return []; })]).then(function (r) { return r[0].concat(r[1]).slice(0, n); }); },
    frames: function () { return [['ellipse', 'Circle'], ['heart', 'Heart'], ['puzzle-3x3-gap', 'Puzzle'], ['tiles-4x4-gaps', 'Tiles']].map(function (m) { return { kind: 'frame', id: 'frame-' + m[0], mask: m[0], name: m[1] + ' frame' }; }); },
    grids: function () { return [['g2', 'Two photos'], ['g3', 'Three photos'], ['g4', 'Four photos']].map(function (g) { return { glyph: G_ART[g[0]], name: g[1], onClick: function (c) { openCat(c, catById('grids')); } }; }); },
    charts: function () { return [chartItem('bar', 'Bar chart'), chartItem('line', 'Line chart'), chartItem('pie', 'Pie chart'), chartItem('donut', 'Donut chart')]; },
    tables: function () { return [['clean', 'Clean table'], ['dark', 'Dark table'], ['pastel', 'Pastel table']].map(function (t) { return { glyph: G_ART.table, name: t[1], data: 'table:' + t[0], onClick: function (c) { addTable(c, t[0]); } }; }); },
    qr: function () { return [{ glyph: art({ id: 'qr' }, 'is-mid'), name: 'QR code', data: 'qr:code', onClick: function (c) { var f = (P._cmds || {}).addQr; if (f) f(c); } }, { glyph: art({ id: 'qr' }, 'is-mid'), name: 'QR sticker', data: 'qr:sticker', onClick: function (c) { var f = (P._cmds || {}).addQrSticker; if (f) f(c, 'bubble'); } }]; },
    waves: function (c, n) { return genItems(c, n, ['blob', 'blurblobs', 'squiggle', 'waves']); },
    gradients: function (c, n) { var orbs = function () { return genItems(c, n, ['blurblobs', 'blurblobs', 'blurblobs', 'blurblobs'], true); }; return need('gradshapes').then(function () { return P._gradShapeItems ? P._gradShapeItems(c, n) : orbs(); }).then(function (l) { return l && l.length ? l : orbs(); }, orbs); },
    patterns: function (c, n) { return patternItems(c, '', n); },
    flowers: function (c, n) { return illusReady().then(function () { return LE.illus.list({ group: 'flowers', limit: n }); }).then(function (l) { return l.map(illusTile); }); },
    'blurry-blobs': function (c, n) { return blobItems(n); },
    '3d': function (c, n) { return threedItems(c, '', n); },
    xmas: function (c, n) {
      return need('xmas').then(function () { return window.LEStudioXmas.index(); }).then(function (ix) {
        var top = ix.items.filter(function (it) { return it.top; });
        return (top.length >= n ? top : ix.items).slice(0, n).map(function (it) { return { kind: 'xmas', id: it.id, name: it.name }; });
      });
    }
  };
  function addTable(c, th) {
    need('charts').then(function () { if (!c.S.project) c.newDesign(1080, 1080, 'Untitled design'); window.LEStudioCharts.add(LE.charts.sample('table', th)); }, failed(c));
  }
  /* Roving focus over a grid of buttons: arrows by one and by a row (measured), Home and End. */
  function rove(g, sel) {
    g.addEventListener('keydown', function (e) {
      var items = [].slice.call(g.querySelectorAll(sel)), i = items.indexOf(document.activeElement);
      if (i < 0) return;
      var cols = 1, top0 = Math.round(items[0].getBoundingClientRect().top);
      for (var k = 1; k < items.length; k++) { if (Math.abs(Math.round(items[k].getBoundingClientRect().top) - top0) > 2) break; cols++; }
      var j = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + cols, ArrowUp: i - cols, Home: 0, End: items.length - 1 }[e.key];
      if (j == null) return;
      e.preventDefault();
      j = Math.max(0, Math.min(items.length - 1, j));
      items.forEach(function (x, n) { x.tabIndex = n === j ? 0 : -1; });
      items[j].focus();
    });
    g.addEventListener('focusin', function (e) {
      var t = e.target.closest ? e.target.closest(sel) : null;
      if (!t) return;
      [].forEach.call(g.querySelectorAll(sel), function (x) { x.tabIndex = x === t ? 0 : -1; });
    });
  }

  /* ---------- Thumbnails and inserting, for any kind of element ---------- */
  var BLOBS = {};
  function blobUrl(key, markup) {
    if (BLOBS[key]) return BLOBS[key];
    if (!markup) return '';
    return (BLOBS[key] = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' })));
  }
  var CORE_SETS = { lucide: 1, phosphor: 1, emoji: 1, stickers: 1 };
  function ownerOf(assetId) {
    var hit = null;
    reg().forEach(function (r) { if (!hit && r && typeof r.owns === 'function') { try { if (r.owns(assetId)) hit = r; } catch (e) {} } });
    return hit;
  }
  function wiParts(id) { var m = /^withicons:([\w-]+)\/([\w-]+)$/.exec(id || ''); return m ? { style: m[1], name: m[2] } : null; }
  function wiStyle(c) { var p = c.lsGet('le-studio-wi', null) || {}; return p.style || 'line'; }
  /* → Promise of an image URL, inline <svg> markup, or '' when it cannot be drawn. */
  function thumbOf(c, it) {
    if (it.thumb) return Promise.resolve(it.thumb);
    var id = it.id;
    if (it.kind === 'shape' || it.kind === 'frame') {
      var sp = c.shapeSpec(it.kind === 'frame' ? it.mask : id);
      return Promise.resolve(sp ? U().shapeThumb(c, sp, 48) : '');
    }
    if (it.kind === 'xmas') {
      return need('xmas').then(function () { var X = window.LEStudioXmas; return X.need([id]).then(function () { return blobUrl('xmas:' + id, X.svg(id)); }); });
    }
    if (it.kind === 'illus') return illusReady().then(function () { return LE.illus.ensure ? LE.illus.ensure(id) : LE.illus.item(id); }).then(function (x) { return x ? LE.illus.url(x) : ''; });
    if (it.kind === 'cat') {
      var cat = catById(it.cat);
      return cat && cat.thumb ? Promise.resolve(cat.thumb(id)) : Promise.resolve('');
    }
    var set = String(id).split(':')[0];
    if (set === 'withicons') {
      var w = wiParts(id);
      if (!w) return Promise.resolve('');
      return LE.assets.load('withicons').then(function () {
        if (LE.assets.hasIconStyle(w.style, w.name)) return;
        return LE.assets.loadIconAcross(w.name).catch(function () { return LE.assets.loadStyle(w.style); });
      }).then(function () { return blobUrl(id, LE.assets.svg(id, {})); });
    }
    if (CORE_SETS[set]) return LE.assets.load(set).then(function () { return U().svgUrl(id); });
    var owner = ownerOf(id);
    if (owner && owner.thumb) return Promise.resolve(owner.thumb(id));
    return Promise.resolve('');
  }
  function insertItem(c, it) {
    if (it.insert) return it.insert(c);
    var id = it.id;
    if (it.kind === 'shape') {
      if (!it.color) return c.addShape(id);
      return c.batch(function () {
        var lid = c.addShape(id), l = c.L(lid);
        if (l && l.stroke && (!l.fill || l.fill.type === 'none')) c.patch(lid, { stroke: Object.assign({}, l.stroke, { color: it.color }) });
        else if (lid) c.patch(lid, { fill: { type: 'solid', color: it.color } });
        c.scene.select([lid]);
        return lid;
      });
    }
    if (it.kind === 'frame') return c.applyMask(it.mask);
    if (it.kind === 'xmas') return need('xmas').then(function () { return window.LEStudioXmas.insert(c, id); }, failed(c));
    if (it.kind === 'illus') {
      return illusReady().then(function () { return LE.illus.ensure ? LE.illus.ensure(id) : LE.illus.item(id); }).then(function (x) {
        if (x && x.raster) return LE.illus.add(c, x);   /* Watercolour flowers are pictures, not vectors */
        return LE.illus.load(id).then(function (svg) { return c.addSvg('illus:' + id, null, { markup: svg, noRecent: true, name: x ? x.title : labelOf(id), size: x && x.group === 'shapes' ? 360 : 520 }); });
      }).catch(failed(c));
    }
    if (it.kind === 'cat') { var cat = catById(it.cat); return cat && cat.insert ? cat.insert(c, id) : null; }
    var set = String(id).split(':')[0];
    if (set === 'withicons') {
      /* Through the icon module: it keeps the style notes the style switcher needs. */
      return need('icons').then(function () {
        if (!c.fire('drop', { at: null, el: JSON.stringify({ kind: 'wi', id: id }) })) c.addSvg(id);
      }, failed(c));
    }
    if (CORE_SETS[set]) return LE.assets.load(set).then(function () { return c.addSvg(id); }, failed(c));
    var owner = ownerOf(id);
    if (owner && owner.insert) return owner.insert(c, id);
    return null;
  }
  /* Illustrations (le-illustrations.js, "illus"): their pictures in search, recommendations and Recently used. */
  function illusReady() {
    return need('illus').then(function () { if (!LE.illus || !LE.illus.list) throw new Error('no illustrations'); return LE.illus.ready(); });
  }
  function illusItems(q, n) {
    return illusReady().then(function () { return LE.illus.list({ q: q }); }).then(function (list) {
      return (list || []).slice(0, n).map(function (x) { return { kind: 'illus', id: x.id, name: x.title, thumb: LE.illus.url(x), score: scoreName(x.title, q) }; });
    });
  }
  function failed(c) { return function () { c.toast('That did not download. Check your connection and try again.'); }; }
  /* A square tile with a real thumbnail: a skeleton until it is drawn, lazily when it scrolls into view. */
  function itemTile(c, it, cls) {
    var label = it.name || labelOf(it.id);
    var b = c.h('<button type="button" class="sx-tile el-item is-loading ' + kindCls(it) + (cls ? ' ' + cls : '') + '" data-el-id="' + c.esc(it.kind + ':' + it.id) + '" aria-label="' + c.esc(label) + '" title="' + c.esc(label) + '"><i class="sx-skel el-skel" aria-hidden="true"></i></button>');
    if (it.color) b.style.color = it.color;
    if (it.kind === 'xmas') { b.classList.add('xm-tile'); b.setAttribute('data-xmas', it.id); }   /* the holiday collection's own tile look */
    b.onclick = function () { insertItem(c, it); };
    var drag = it.kind === 'shape' ? { kind: 'shape', id: it.id } : it.kind === 'xmas' ? { kind: 'xmas', id: it.id } : /^withicons:/.test(it.id) ? { kind: 'wi', id: it.id } : CORE_SETS[String(it.id).split(':')[0]] ? { kind: 'svg', id: it.id } : null;
    if (drag && U().draggable && !it.color) U().draggable(b, drag);
    b.__elPaint = function () {
      if (b.__elDone) return;
      b.__elDone = true;
      thumbOf(c, it).then(function (t) {
        if (!t) { b.classList.add('is-missing'); b.classList.remove('is-loading'); if (b.closest('.el-strip, .el-recs, .pk-shelf-b')) b.remove(); return; }
        var sk = b.querySelector('.el-skel');
        if (/^\s*<svg/i.test(t)) { if (it.kind === 'frame') t = '<span class="sx-frame-art">' + t + '</span>'; b.insertAdjacentHTML('beforeend', t); }
        else { var im = new Image(); im.alt = ''; im.decoding = 'async'; im.src = t; b.appendChild(im); }
        if (sk) sk.remove();
        b.classList.remove('is-loading');
      }).catch(function () { b.classList.add('is-missing'); b.classList.remove('is-loading'); if (b.closest('.el-strip, .el-recs, .pk-shelf-b')) b.remove(); });
    };
    return b;
  }
  function paintLazy(c, container) {
    var tiles = [].slice.call(container.querySelectorAll('.el-item'));
    if (!('IntersectionObserver' in window)) { tiles.forEach(function (t) { t.__elPaint(); }); return; }
    var root = c.E && c.E.panelBody;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); e.target.__elPaint(); } });
    }, { root: root, rootMargin: '240px 240px' });
    tiles.forEach(function (t) { io.observe(t); });
  }
  function labelOf(id) {
    var s = String(id || '');
    var n = s.indexOf('/') >= 0 ? s.slice(s.lastIndexOf('/') + 1) : s.indexOf(':') >= 0 ? s.slice(s.indexOf(':') + 1) : s;
    n = n.replace(/[-_]+/g, ' ').trim();
    return n.charAt(0).toUpperCase() + n.slice(1);
  }

  /* ---------- Recently used: what this device added before (at most 20), newest first ---------- */
  function recentList(c) {
    var list = c.lsGet(RECENT, []);
    return (Array.isArray(list) ? list : []).filter(function (x) { return x && typeof x.id === 'string' && /^(shape|svg|xmas|illus|cat)$/.test(x.kind); }).slice(0, RECENT_MAX);
  }
  function remember(c, item) {
    var list = recentList(c).filter(function (x) { return !(x.kind === item.kind && x.id === item.id); });
    list.unshift(item);
    c.lsSet(RECENT, list.slice(0, RECENT_MAX));
  }
  function recentSec(c, main) {
    var list = recentList(c).map(function (x) {
      if (x.kind === 'shape') { var sp = c.shapeSpec(x.id); return sp ? { kind: 'shape', id: x.id, name: sp.name } : null; }
      if (x.kind === 'svg' && /^xmas:/.test(x.id)) return { kind: 'xmas', id: x.id.slice(5) };
      if (x.kind === 'svg' && /^illus:/.test(x.id)) return { kind: 'illus', id: x.id.slice(6) };
      if (x.kind === 'xmas') { var X = window.LEStudioXmas, it = X && X.item ? X.item(x.id) : null; return { kind: 'xmas', id: x.id, name: it ? it.name : labelOf(x.id) }; }
      return { kind: x.kind, id: x.id, cat: x.cat };
    }).filter(Boolean);
    if (!list.length) return;
    var s = secHead(c, 'Recently used', 'el.recent', '<button type="button" class="sx-link el-clear" data-le-help="el.recent.clear" data-le-help-at="none">Clear</button>');
    s.classList.add('el-sec-recent');
    s.querySelector('.el-clear').onclick = function () {
      var keep = c.lsGet(RECENT, []);
      c.lsSet(RECENT, []);
      s.remove();
      c.toast('Recently used cleared.', { action: { label: 'Undo', fn: function () { c.lsSet(RECENT, keep); if (c.S.panel === 'elements') c.renderPanel(true); } } });
    };
    var strip = c.h('<div class="el-strip" role="group" aria-label="Recently used"></div>');
    list.forEach(function (it) { strip.appendChild(itemTile(c, it, 'el-rtile')); });
    rove(strip, '.el-item');
    [].forEach.call(strip.children, function (t, i) { t.tabIndex = i ? -1 : 0; });
    s.querySelector('.el-sec-b').appendChild(scroller(c, strip));
    main.appendChild(s);
    paintLazy(c, strip);
  }
  /* A sideways strip with edge fades and arrow buttons (where there is a mouse). */
  function scroller(c, strip) {
    var wrap = c.h('<div class="el-scroller"><button type="button" class="el-fbtn is-prev" tabindex="-1" aria-hidden="true">' + c.ic('back') + '</button><button type="button" class="el-fbtn is-next" tabindex="-1" aria-hidden="true">' + c.ic('right') + '</button></div>');
    wrap.insertBefore(strip, wrap.lastChild);
    function update() {
      var more = strip.scrollWidth > strip.clientWidth + 2;
      wrap.classList.toggle('can-l', more && strip.scrollLeft > 2);
      wrap.classList.toggle('can-r', more && strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 2);
    }
    function step(dir) { var by = Math.max(80, strip.clientWidth * 0.8) * dir; try { strip.scrollBy({ left: by, behavior: reduced() ? 'auto' : 'smooth' }); } catch (e) { strip.scrollLeft += by; } }
    wrap.querySelector('.is-prev').onclick = function () { step(-1); };
    wrap.querySelector('.is-next').onclick = function () { step(1); };
    strip.addEventListener('scroll', update, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(update).observe(strip);
    requestAnimationFrame(update);
    return wrap;
  }

  /* ---------- Words: what the page says (signals() for categories that offer recommend(), the search vocabulary) ---------- */
  var STOP = ' the and for you your with from this that are our was were will can not but all any have has had into out off over under more most very just than then them they their there here what when where which who whom why how its it\'s add text heading subheading body little bit untitled design page copy click tap here www com http https get now one two three per day days time best great good big really let lets join come see make made only ';
  /* A topic → more library words that belong with it (half weight): coffee also suggests cups, tea and cake. */
  var RELATED = {
    coffee: ['mug', 'tea', 'cake', 'cookie', 'croissant'], tea: ['mug', 'teapot', 'cake'], cake: ['gift', 'party', 'balloon', 'candle'], party: ['balloon', 'gift', 'cake', 'music'],
    sale: ['tag', 'percent', 'cart', 'shopping'], shopping: ['cart', 'bag', 'tag', 'store'], travel: ['plane', 'map', 'suitcase', 'camera', 'globe'],
    food: ['pizza', 'burger', 'cup', 'cake', 'fork'], fitness: ['dumbbell', 'heart', 'timer'], music: ['headphones', 'mic', 'guitar'], education: ['book', 'pencil', 'school'],
    heart: ['ring', 'flower', 'gift'], christmas: ['gift', 'tree', 'snow', 'star'], snow: ['snowflake', 'tree', 'gift'], money: ['wallet', 'coin', 'chart'], health: ['heart', 'pill', 'stethoscope'],
    home: ['key', 'door', 'house'], pet: ['paw', 'dog', 'cat'], flower: ['leaf', 'sun', 'tree'], sun: ['umbrella', 'wave', 'palm']
  };
  /* Words people write → the words the libraries are tagged with. */
  var SYN = {
    latte: 'coffee', espresso: 'coffee', cappuccino: 'coffee', cafe: 'coffee', 'café': 'coffee', barista: 'coffee', brew: 'coffee', mocha: 'coffee', beans: 'coffee', roast: 'coffee', americano: 'coffee',
    bakery: 'cake', birthday: 'cake', bday: 'cake', cupcake: 'cake', dessert: 'cake', anniversary: 'heart', wedding: 'heart', love: 'heart', valentine: 'heart', valentines: 'heart', romance: 'heart',
    party: 'party', celebrate: 'party', celebration: 'party', fiesta: 'party', sale: 'sale', discount: 'sale', offer: 'sale', deal: 'sale', deals: 'sale', clearance: 'sale', promo: 'sale',
    shop: 'shopping', store: 'shopping', boutique: 'shopping', buy: 'shopping', travel: 'travel', trip: 'travel', vacation: 'travel', holiday: 'travel', flight: 'plane', tour: 'travel',
    fitness: 'fitness', gym: 'fitness', workout: 'fitness', yoga: 'fitness', running: 'fitness', music: 'music', concert: 'music', gig: 'music', song: 'music', dj: 'music',
    pizza: 'pizza', food: 'food', menu: 'food', restaurant: 'food', dinner: 'food', lunch: 'food', breakfast: 'food', kitchen: 'food', recipe: 'food',
    christmas: 'christmas', xmas: 'christmas', santa: 'christmas', noel: 'christmas', festive: 'christmas', winter: 'snow', snow: 'snow', snowflake: 'snow',
    school: 'education', class: 'education', graduation: 'education', student: 'education', teacher: 'education', course: 'education', learn: 'education',
    baby: 'baby', shower: 'baby', pet: 'pet', dog: 'dog', puppy: 'dog', cat: 'cat', kitten: 'cat', flower: 'flower', flowers: 'flower', garden: 'flower', spring: 'flower', summer: 'sun', beach: 'sun', sunny: 'sun',
    meeting: 'calendar', event: 'calendar', date: 'calendar', schedule: 'calendar', webinar: 'video', podcast: 'mic', phone: 'phone', call: 'phone', email: 'mail', contact: 'mail',
    money: 'money', finance: 'money', bank: 'money', invest: 'chart', growth: 'chart', report: 'chart', data: 'chart', business: 'briefcase', office: 'briefcase', job: 'briefcase', hiring: 'briefcase',
    health: 'health', doctor: 'health', clinic: 'health', care: 'health', medical: 'health', home: 'home', house: 'home', realestate: 'home', property: 'home',
    tea: 'tea', chai: 'tea', wine: 'wine', beer: 'beer', cocktail: 'cocktail', drinks: 'cocktail', halloween: 'halloween', diwali: 'diwali', rangoli: 'diwali', eid: 'moon', ramadan: 'moon'
  };
  function flat(list, out) {
    (list || []).forEach(function (l) {
      if (!l) return;
      out.push(l);
      if (Array.isArray(l.layers)) flat(l.layers, out);
      if (Array.isArray(l.children)) flat(l.children, out);
    });
    return out;
  }
  function tokens(text) {
    return String(text || '').toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9À-ɏ]+/).filter(function (w) { return w.length > 2 && STOP.indexOf(' ' + w + ' ') < 0 && !/^\d+$/.test(w) && w.indexOf('{{') < 0; });
  }
  function hsl(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return null;
    var n = parseInt(m[1], 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, s = mx === mn ? 0 : (l > 0.5 ? (mx - mn) / (2 - mx - mn) : (mx - mn) / (mx + mn));
    return { s: s, l: l };
  }
  /* What the page says about itself. Null when the page has no elements. */
  function signals(c) {
    if (!c.scene || !c.S.project) return null;
    var d;
    try { d = c.doc(); } catch (e) { return null; }
    var ls = flat(d.layers, []).filter(function (l) { return l.type !== 'group' && !l.redact; });
    if (!ls.length) return null;
    var s = { words: {}, sets: {}, iconStyle: null, iconNames: {}, iconCats: {}, shapes: {}, xmas: {}, xmasStyle: null, images: 0, texts: 0, colors: [], maker: '', masks: 0 };
    var wiCount = {}, xsCount = {}, col = {};
    function word(w, n) { s.words[w] = (s.words[w] || 0) + n; }
    function paint(v, n) { var x = hsl(v); if (x && x.s > 0.25 && x.l > 0.18 && x.l < 0.82) col[v.toUpperCase()] = (col[v.toUpperCase()] || 0) + n; }
    ls.forEach(function (l) {
      if (l.type === 'text') {
        s.texts++;
        var big = (l.size || 0) >= 60 ? 2 : 1;
        tokens(l.text).forEach(function (w) { word(w, big); });
        if (l.color) paint(l.color, 0.5);
      } else if (l.type === 'image') { s.images++; if (l.mask && l.mask !== 'none') s.masks++; }
      else if (l.type === 'shape') {
        if (l.shape) s.shapes[l.shape] = (s.shapes[l.shape] || 0) + 1;
        if (l.fill && l.fill.type === 'solid') paint(l.fill.color, 1);
        if (l.stroke && l.stroke.color) paint(l.stroke.color, 0.5);
      } else if (l.type === 'svg') {
        var a = String(l.assetId || '');
        var set = a.split(':')[0];
        s.sets[set] = (s.sets[set] || 0) + 1;
        var w = wiParts(a);
        if (w) { wiCount[w.style] = (wiCount[w.style] || 0) + 1; s.iconNames[w.name] = 1; if (LE.assets.withiconsCategory) { var ct = LE.assets.withiconsCategory(w.name); if (ct) s.iconCats[ct] = (s.iconCats[ct] || 0) + 1; } word(w.name.split('-')[0], 1); }
        else if (set === 'lucide' || set === 'phosphor' || set === 'emoji' || set === 'stickers') { s.iconNames[a] = 1; tokens(a.split(':')[1].replace(/-/g, ' ')).forEach(function (t) { word(t, 0.5); }); }
        else if (set === 'xmas') { var X = window.LEStudioXmas, it = X && X.item ? X.item(a.slice(5)) : null; s.xmas[a.slice(5)] = 1; if (it) xsCount[it.style] = (xsCount[it.style] || 0) + 1; word('christmas', 1); }
        if (l.color) paint(l.color, 1);
      }
    });
    var top = function (o) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; })[0] || null; };
    s.iconStyle = top(wiCount);
    s.xmasStyle = top(xsCount);
    s.colors = Object.keys(col).sort(function (a, b) { return col[b] - col[a]; });
    var mk = d.maker && (d.maker.id || d.maker.kind || d.maker.type);
    if (typeof mk === 'string') { s.maker = mk; tokens(mk.replace(/[-_]/g, ' ')).forEach(function (w) { word(w, 2); }); }
    var tpl = c.S.project.meta && (c.S.project.meta.template || (c.S.project.meta.studio && c.S.project.meta.studio.template));
    if (typeof tpl === 'string') tokens(tpl.replace(/[-_]/g, ' ')).forEach(function (w) { word(w, 1); });
    s.n = ls.length;
    return s;
  }
  /* "Suggested for this design" (le-recommend.js, LE.recommend): the engine reads every page and draws the section; this
     keeps its place on the home (see draw() in home()). Hidden until there is something to suggest. */
  function recommendSec(c, main) {
    var s = secHead(c, 'Suggested for this design', 'el.recommended');
    s.classList.add('el-sec-recs');
    s.hidden = true;
    main.appendChild(s);
    if (!c.S.project) return s;
    need('recommend').then(function () { if (s.isConnected && LE.recommend) LE.recommend.section(c, s); }, function () {});
    return s;
  }

  /* ---------- Search: grouped by category, ranked, typo-tolerant, "See all" opens the category with the words ---------- */
  function scoreName(name, q) {
    var n = String(name || '').toLowerCase().replace(/[-_]+/g, ' ');
    if (!q) return 0;
    if (n === q) return 100;
    if (new RegExp('(^|\\s)' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(n)) return n.indexOf(q) === 0 ? 70 : 55;
    if (n.indexOf(q) >= 0) return 35;
    return 12;
  }
  function edits(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev = [], cur = [], pp = [];
    for (var j = 0; j <= b.length; j++) prev[j] = j;
    for (var i = 1; i <= a.length; i++) {
      cur = [i];
      var best = i;
      for (var k = 1; k <= b.length; k++) {
        var cost = a[i - 1] === b[k - 1] ? 0 : 1;
        cur[k] = Math.min(prev[k] + 1, cur[k - 1] + 1, prev[k - 1] + cost);
        if (i > 1 && k > 1 && a[i - 1] === b[k - 2] && a[i - 2] === b[k - 1]) cur[k] = Math.min(cur[k], pp[k - 2] + 1);
        if (cur[k] < best) best = cur[k];
      }
      if (best > max) return max + 1;
      pp = prev; prev = cur;
    }
    return prev[b.length];
  }
  var VOCAB = null, vocabSize = 0;
  function vocab() {
    var parts = ['withicons', 'stickers', 'emoji', 'lucide'].map(function (s) { return LE.assets.words ? LE.assets.words(s) : []; });
    var size = parts.reduce(function (a, p) { return a + p.length; }, 0);
    if (VOCAB && size === vocabSize) return VOCAB;
    var v = {};
    parts.forEach(function (p) { p.forEach(function (w) { if (/^[a-z]{3,}$/.test(w)) v[w] = 1; }); });
    Object.keys(SYN).forEach(function (w) { v[w] = 1; v[SYN[w]] = 1; });
    Object.keys(RELATED).forEach(function (w) { v[w] = 1; RELATED[w].forEach(function (r) { v[r] = 1; }); });
    if (CONCEPTS) { Object.keys(CONCEPTS.syn).forEach(function (w) { v[w] = 1; }); Object.keys(CONCEPTS.con).forEach(function (w) { v[w] = 1; CONCEPTS.con[w].forEach(function (r) { v[r] = 1; }); }); }
    Object.keys(SHAPE_TAGS).forEach(function (k) { SHAPE_TAGS[k].split(' ').forEach(function (w) { v[w] = 1; }); });
    (studio() ? studio().shapeList() : []).forEach(function (sp) { tokens(sp.name).forEach(function (w) { v[w] = 1; }); });
    cats().forEach(function (ct) { tokens(ct.title + ' ' + (ct.keywords || '')).forEach(function (w) { v[w] = 1; }); });
    vocabSize = size;
    return (VOCAB = Object.keys(v));
  }
  /* The query with each unknown word replaced by the nearest known one (one typo in short words, two in long). */
  function corrected(q) {
    var words = q.toLowerCase().split(/\s+/).filter(Boolean), changed = false;
    var v = vocab(), known = {};
    v.forEach(function (w) { known[w] = 1; });
    var out = words.map(function (w) {
      if (w.length < 4 || known[w] || v.some(function (k) { return k.indexOf(w) === 0; })) return w;
      var max = w.length > 6 ? 2 : 1, best = null, bd = max + 1;
      for (var i = 0; i < v.length && bd > 0; i++) { var d = edits(w, v[i], Math.min(max, bd)); if (d < bd) { bd = d; best = v[i]; } }
      if (best && bd <= max) { changed = true; return best; }
      return w;
    });
    return changed ? out.join(' ') : q.toLowerCase();
  }
  var GROUP_MAX = 8;
  /* One group of results: its section, filled when its promise answers; empty groups go away; groups sort by score. */
  /* The words the search knows come with the icon index and the stickers (small, and usually here already). */
  /* Words: the concept map (assets/data/element-concepts.json, fetched on the first search), plural and -ing endings, the
     typo fix. A search runs once per word it stands for (the words themselves first, then synonyms, then the things a vague
     word brings: "party" → confetti, balloon, cake), each result keeps its best weighted score. */
  function root() { var r = document.documentElement.getAttribute('data-root') || ''; if (r && r.charAt(r.length - 1) !== '/') r += '/'; return r; }
  var CONCEPTS = null, conceptJob = null;
  function concepts() {
    if (CONCEPTS) return Promise.resolve(CONCEPTS);
    if (!conceptJob) {
      conceptJob = fetch(root() + 'assets/data/element-concepts.json').then(function (r) { if (!r.ok) throw new Error('concepts ' + r.status); return r.json(); }).then(function (j) {
        var syn = {};
        (j.synonyms || []).forEach(function (g) { g.forEach(function (a) { syn[a] = syn[a] || []; g.forEach(function (b) { if (a !== b && syn[a].indexOf(b) < 0) syn[a].push(b); }); }); });
        CONCEPTS = { syn: syn, con: j.concepts || {} };
        VOCAB = null;
        return CONCEPTS;
      });
      conceptJob.catch(function () { conceptJob = null; });
    }
    return conceptJob.catch(function () { return { syn: {}, con: {} }; });
  }
  function stem(w) {
    if (w.length <= 3) return w;
    if (/ies$/.test(w) && w.length > 4) return w.slice(0, -3) + 'y';
    if (/(ches|shes|sses|xes|zes|oes)$/.test(w)) return w.slice(0, -2);
    if (/s$/.test(w) && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
    if (/ing$/.test(w) && w.length > 5) { var b = w.slice(0, -3); return /(.)\1$/.test(b) ? b.slice(0, -1) : b; }
    return w;
  }
  function expand(q, K) {
    K = K || { syn: {}, con: {} };
    var raw = q.trim().toLowerCase().replace(/\s+/g, ' ');
    var fixed = corrected(raw);
    var words = fixed.split(' ').filter(Boolean);
    var out = [], at = {};
    function add(w, k, via) {
      w = String(w || '').trim();
      if (w.length < 2) return;
      if (at[w] != null) { if (out[at[w]].k < k) { out[at[w]].k = k; out[at[w]].via = via; } return; }
      at[w] = out.length;
      out.push({ w: w, k: k, via: via || null });
    }
    add(fixed, 1, null);
    var one = words.length === 1;
    words.forEach(function (w) {
      var s = stem(w), base = one ? 1 : 0.75;
      if (!one) add(w, base, null);
      if (s !== w) add(s, base * 0.97, null);
      (K.syn[w] || K.syn[s] || []).forEach(function (x) { add(x, base * 0.85, 'syn'); });
      if (SYN[w] && SYN[w] !== w) add(SYN[w], base * 0.85, 'syn');
      (K.con[w] || K.con[s] || K.con[SYN[w]] || []).forEach(function (x) { add(x, base * 0.6, 'concept'); });
    });
    return { fixed: fixed, terms: out.slice(0, 14) };
  }
  /* One group's search over every word: items keep their best weighted score, best first. */
  function multi(terms, fn) {
    return Promise.all(terms.map(function (t) {
      return Promise.resolve().then(function () { return fn(t.w); }).then(function (l) { return { t: t, l: l || [] }; }, function () { return { t: t, l: [] }; });
    })).then(function (rs) {
      var by = {}, order = [];
      rs.forEach(function (r) {
        r.l.forEach(function (it, i) {
          if (!it) return;
          var key = it.kind + ':' + it.id, sc = ((it.score || 0) + 20 - Math.min(i, 20)) * r.t.k;
          if (!by[key]) { by[key] = it; it._s = sc; it.via = r.t.via === 'concept' ? r.t.w : null; order.push(key); }
          else if (sc > by[key]._s) { by[key]._s = sc; by[key].via = r.t.via === 'concept' ? r.t.w : null; }
        });
      });
      return order.map(function (k) { return by[k]; }).sort(function (a, b) { return b._s - a._s; }).map(function (it) { it.score = it._s; return it; });
    });
  }
  function results(c, main, q, only, chipHost) {
    var my = ++seq;
    var wait = c.h('<div class="el-results"><div class="el-gskel" style="margin-top:16px">' + new Array(9).join('<i class="sx-skel"></i>') + '</div></div>');
    main.appendChild(wait);
    Promise.all(['withicons', 'stickers'].map(function (s) { return LE.assets.load(s).catch(function () {}); }).concat([concepts()])).then(function (r) {
      if (my !== seq || !wait.isConnected) return;
      wait.remove();
      groupedResults(c, main, q, only, chipHost, r[2]);
    });
  }
  function groupedResults(c, main, q, only, chipHost, K) {
    var my = ++seq;
    var box = c.h('<div class="el-results"></div>');
    box.setAttribute('data-q', q);
    main.appendChild(box);
    var note = c.h('<p class="el-fix" hidden></p>');
    box.appendChild(note);
    var also = c.h('<p class="el-also" hidden></p>');
    box.appendChild(also);
    var raw = q.trim().toLowerCase();
    var groups = [];
    var X = expand(raw, K);
    var terms = X.terms;
    var lim = only ? 96 : 24;
    function group(id, title, run, cat) {
      if (only && only !== id) return;
      var s = c.h('<section class="sx-sec el-group is-loading' + (id === 'xmas' ? ' xm-found' : '') + '" data-group="' + c.esc(id) + '"><div class="sx-sec-head"><h3>' + c.esc(title) + '</h3>' + (cat && !only ? '<button type="button" class="sx-link el-all" aria-label="See all ' + c.esc(title) + '">See all</button>' : '') + '</div><div class="sx-sec-body"><div class="el-gskel">' + new Array(5).join('<i class="sx-skel"></i>') + '</div></div></section>');
      var gr = { id: id, title: title, node: s, score: 0, n: 0, items: [] };
      groups.push(gr);
      box.appendChild(s);
      if (cat && !only) s.querySelector('.el-all').onclick = function () { openCat(c, cat, { q: X.fixed }); };
      /* run(word) answers for one word; every word of the search goes through it. */
      multi(terms, run).then(function (items) {
        if (my !== seq) return;
        items = (items || []).filter(Boolean);
        s.classList.remove('is-loading');
        var body = s.querySelector('.sx-sec-body');
        body.innerHTML = '';
        if (!items.length) { s.hidden = true; settle(); return; }
        gr.n = items.length;
        gr.items = items;
        gr.score = items.reduce(function (m, it) { return Math.max(m, it.score || 0); }, 0) + Math.min(items.length, 10) * 0.5;
        gr.grid = fillGroup(gr, only ? 96 : GROUP_MAX);
        settle();
      }).catch(function () { if (my === seq) { s.hidden = true; settle(); } });
    }
    function fillGroup(gr, n) {
      var body = gr.node.querySelector('.sx-sec-body');
      body.innerHTML = '';
      var g = c.h('<div class="sx-grid el-rgrid' + (gr.id === 'stickers' || gr.id === 'xmas' ? ' is-big' : '') + '" role="group" aria-label="' + c.esc(gr.title) + '"></div>');
      gr.items.slice(0, n).forEach(function (it) { var t = itemTile(c, it, kindCls(it)); if (it.via) t.setAttribute('data-via', it.via); g.appendChild(t); });
      rove(g, '.el-item');
      body.appendChild(g);
      paintLazy(c, g);
      return g;
    }
    var fixed = X.fixed;
    if (fixed !== raw) { note.hidden = false; note.innerHTML = 'Showing results for <b>' + c.esc(fixed) + '</b>'; }
    var ideas = terms.filter(function (t) { return t.via === 'concept'; }).map(function (t) { return t.w; });
    if (ideas.length) { also.hidden = false; also.textContent = 'Also showing ' + ideas.slice(0, 4).join(', ') + (ideas.length > 4 ? '…' : ''); }
    var sh = (studio() ? c.shapeList() : []);
    group('shapes', 'Shapes', function (qq) {
      return sh.filter(function (sp) { return !c.isOpenShape(sp.id) && !/arrow-line/.test(sp.id) && match(sp.name + ' ' + sp.id + ' ' + (SHAPE_TAGS[sp.id] || '') + ' ' + (sp.keywords || ''), qq); })
        .map(function (sp) { return { kind: 'shape', id: sp.id, name: sp.name, score: scoreName(sp.name, qq) + 10 }; }).sort(byScore);
    }, catById('shapes'));
    /* Photo frames by name and search words ("puzzle", "mosaic", "arch"): a click frames the selected photo. */
    group('frames', 'Photo frames', function (qq) {
      return frameHits(qq).map(function (m) { return { kind: 'frame', id: 'frame-' + m[0], mask: m[0], name: m[1] + ' frame', score: scoreName(m[1], qq) }; }).sort(byScore);
    }, catById('frames'));
    group('icons', 'Icons', function (qq) {
      var st = wiStyle(c);
      return LE.assets.load('withicons').then(function () {
        return (LE.assets.search(qq, { set: 'withicons', style: st, limit: lim }) || []).map(function (r) { return { kind: 'svg', id: r.id, name: labelOf(r.name), score: scoreName(r.name, qq) }; });
      });
    }, catById('icons'));
    /* Lucide and Phosphor: same search over their own data (fetched on first use), after the withicons results. */
    [['lucide', 'Lucide icons'], ['phosphor', 'Phosphor icons']].forEach(function (pk) {
      group(pk[0], pk[1], function (qq) {
        return LE.assets.load(pk[0]).then(function () {
          return (LE.assets.search(qq, { set: pk[0], limit: lim }) || []).map(function (r) { return { kind: 'svg', id: r.id, name: labelOf(r.name), score: scoreName(r.name, qq) - 2 }; });
        });
      }, catById('icons'));
    });
    var ill = catById('illustrations');
    if (ill && !isSoon(ill) && typeof ill.search !== 'function') group('illustrations', ill.title, function (qq) { return illusItems(qq, only ? 96 : 16); }, ill);
    var c3 = catById('3d');
    if (c3 && !isSoon(c3)) group('3d', '3D', function (qq) { return threedItems(c, qq, lim); }, c3);
    group('stickers', 'Stickers', function (qq) {
      return LE.assets.load('stickers').then(function () { return (LE.assets.search(qq, { set: 'stickers', limit: 24 }) || []).map(function (r) { return { kind: 'svg', id: r.id, name: labelOf(r.id), score: scoreName(r.name, qq) }; }); });
    }, catById('stickers'));
    group('waves', 'Waves, blobs & orbs', function (qq) { return genSearch(c, qq, 12); }, catById('waves'));
    group('patterns', 'Patterns', function (qq) { return patternItems(c, qq, 12); }, catById('patterns'));
    group('emoji', 'Emoji', function (qq) {
      return LE.assets.load('emoji').then(function () { return (LE.assets.search(qq, { set: 'emoji', limit: lim }) || []).map(function (r) { return { kind: 'svg', id: r.id, name: labelOf(r.id), score: scoreName(r.name, qq) - 4 }; }); });
    }, catById('emoji'));
    group('lines', 'Lines & arrows', function (qq) {
      return sh.filter(function (sp) { return (c.isOpenShape(sp.id) || /arrow/.test(sp.id)) && match(sp.name + ' ' + sp.id + ' ' + (SHAPE_TAGS[sp.id] || '') + ' ' + (sp.keywords || ''), qq); })
        .map(function (sp) { return { kind: 'shape', id: sp.id, name: sp.name, score: scoreName(sp.name, qq) }; }).sort(byScore);
    }, catById('lines'));
    group('xmas', 'Christmas & winter', function (qq) {
      return need('xmas').then(function () {
        return window.LEStudioXmas.index().then(function (ix) {
          var toks = qq.split(/[^a-z0-9]+/).filter(function (w) { return w.length > 1; });
          var out = [];
          ix.items.forEach(function (it) {
            var hay = (it.name + ' ' + it.tags + ' ' + it.cat).toLowerCase();
            if (!toks.length || !toks.every(function (w) { return hay.indexOf(w) >= 0; })) return;
            out.push({ kind: 'xmas', id: it.id, name: it.name, score: scoreName(it.name, qq) + (it.top ? 2 : 0) });
          });
          return out.sort(byScore);
        });
      });
    }, catById('xmas'));
    /* Categories other modules add: their own search, under their own title. */
    cats().forEach(function (ct) {
      if (typeof ct.search !== 'function') return;
      /* (their own search: asked for the search's own words, not for every synonym and concept word) */
      group(ct.id, ct.title, function (qq) {
        var own = terms.filter(function (t) { return !t.via; }).slice(0, 3).map(function (t) { return t.w; });
        if (own.indexOf(qq) < 0) return [];
        return Promise.resolve(ct.search(qq, only ? 96 : GROUP_MAX)).then(function (list) {
          return (list || []).map(function (x) { return x && x.id ? { kind: 'reg', id: String(x.id), name: x.name, thumb: x.thumb, insert: x.insert, score: scoreName(x.name, qq) } : null; });
        });
      }, ct);
    });
    var qq = fixed;
    /* The chip row filters the results to one kind (and shows more of it). */
    var chipped = false;
    function chipsFor(shown) {
      if (chipped || !chipHost || !pk() || shown.length < 2) return;
      chipped = true;
      chipHost.innerHTML = '';
      var items = [{ id: 'all', label: 'All' }].concat(shown.map(function (g) { return { id: g.id, label: g.title.replace(/,.*$/, '').replace(/ & .*$/, ''), count: g.n > 99 ? '99+' : g.n }; }));
      var ch = pk().chips(chipHost, items, { value: 'all', label: 'Show only', onChange: function (id) {
        groups.forEach(function (g) {
          if (!g.items.length) return;
          var on = id === 'all' || g.id === id;
          g.node.hidden = !on;
          if (on && id !== 'all' && !g.full) { g.full = true; fillGroup(g, 60); }
        });
        var cathits = box.querySelector('.el-cathits');
        if (cathits) cathits.hidden = id !== 'all';
        var b = bodyOf(c); if (b) b.scrollTop = 0;
      } });
      ch.el.classList.add('el-chips', 'is-filter');
    }
    /* A category whose name or keywords match: its tile, so "chart" or "frame" finds where to go. */
    if (!only) {
      var hits = cats().filter(function (ct) { return !ct.hidden && match(ct.title + ' ' + (ct.keywords || ''), qq); });
      if (hits.length) {
        var row = c.h('<div class="el-cathits" role="group" aria-label="Categories"></div>');
        hits.slice(0, 3).forEach(function (ct) {
          var b = c.h('<button type="button" class="el-cathit" data-cat="' + c.esc(ct.id) + '">' + art(ct, 'is-small') + '<span>' + c.esc(ct.title) + '</span>' + c.ic('right') + '</button>');
          b.onclick = function () { openCat(c, ct); };
          row.appendChild(b);
        });
        box.insertBefore(row, note.nextSibling);
      }
    }
    var empty = null;
    /* Said once, when every group has answered: the results shown (a group shows at most GROUP_MAX of its items). */
    function sayCount(shown) {
      var say = chipHost && chipHost.parentNode ? chipHost.parentNode.querySelector('.el-said') : null;
      if (!say || only) return;
      var n = shown.reduce(function (s, g) { return s + g.node.querySelectorAll('.el-item').length; }, 0);
      var t = (n ? n + (n === 1 ? ' result' : ' results') : 'No results') + ' for “' + q + '”';
      clearTimeout(say._t);
      say._t = setTimeout(function () { if (say.isConnected && my === seq && say.textContent !== t) say.textContent = t; }, 250);
    }
    function settle() {
      if (my !== seq) return;
      var pending = groups.some(function (g) { return g.node.classList.contains('is-loading'); });
      var shown = groups.filter(function (g) { return !g.node.hidden && !g.node.classList.contains('is-loading'); });
      /* Best group first, once they have all answered (no jumping while they arrive). */
      if (!pending) { var sorted = shown.slice().sort(function (a, b) { return b.score - a.score; }); sorted.forEach(function (g) { box.appendChild(g.node); }); chipsFor(sorted); sayCount(shown); }
      if (!pending && !shown.length && !box.querySelector('.el-cathit') && !empty) {
        empty = c.h('<div class="el-empty"><b>Nothing for “' + c.esc(q) + '”</b><p>Try a simpler word.</p><div class="el-try"></div></div>');
        ['star', 'heart', 'arrow', 'coffee', 'gift', 'sale'].forEach(function (w) {
          var b = c.h('<button type="button" class="sx-chip">' + w + '</button>');
          b.onclick = function () {
            var inp = c.E.panelBody.querySelector('.el-head .sx-search input');
            if (inp) { inp.value = w; inp.dispatchEvent(new Event('input')); }
          };
          empty.querySelector('.el-try').appendChild(b);
        });
        box.appendChild(empty);
        recFallback(c, empty, q, null);   /* and what goes with the design instead of nothing */
      }
    }
    if (!groups.length) settle();
    return box;
  }
  function byScore(a, b) { return (b.score || 0) - (a.score || 0); }
  function match(hay, q) {
    hay = String(hay || '').toLowerCase().replace(/[-_]+/g, ' ');
    return q.split(/\s+/).filter(Boolean).every(function (w) { if (hay.indexOf(w) >= 0) return true; var s = stem(w); return s !== w && s.length > 2 && hay.indexOf(s) >= 0; });
  }
  /* Words a shape's name does not say (every element carries tags for search). */
  var SHAPE_TAGS = {
    ellipse: 'circle round oval dot ring', rectangle: 'square box block', 'rounded-rectangle': 'square box button card pill', triangle: 'pyramid', 'right-triangle': 'triangle corner',
    diamond: 'rhombus gem', 'half-circle': 'semicircle dome', arch: 'door window rainbow', ring: 'donut circle', star: 'favourite rating sparkle', burst: 'starburst badge sale explosion',
    heart: 'love valentine like', cloud: 'weather sky', 'speech-round': 'bubble chat talk comment', 'speech-square': 'bubble chat talk comment', blob: 'organic fluid', 'blob-2': 'organic fluid', 'blob-3': 'organic fluid',
    'arrow-right': 'direction next pointer', chevron: 'arrow next', plus: 'add cross medical', cross: 'x close cancel', cylinder: 'database can tube', hexagon: 'honeycomb polygon', octagon: 'stop polygon', pentagon: 'polygon'
  };
  function kindCls(it) {
    if (it.kind === 'shape') return 'is-shape';
    if (it.kind === 'xmas') return 'is-xmas';
    if (it.kind === 'illus') return 'is-illus';
    if (it.kind === 'gen') return 'is-gen';
    if (it.kind === 'pat') return 'is-pat';
    if (it.kind === '3d') return 'is-3d';
    var set = String(it.id).split(':')[0];
    return set === 'emoji' ? 'is-emoji' : set === 'stickers' ? 'is-sticker' : set === 'withicons' || set === 'lucide' || set === 'phosphor' ? 'is-icon' : 'is-other';
  }

  /* ---------- A category ---------- */
  /* A category's page (LE.pk.drill): its sticky search and sub-filters, then what its open() draws. */
  function category(c, pg, cat, api) {
    var po = c.S.panelOpts;
    var host = c.h('<div class="el-view" data-el-cat="' + c.esc(cat.id) + '"></div>');
    var f = po.f || (cat.filters && cat.filters[0] ? cat.filters[0][0] : '');
    var q = cat.id === 'icons' ? (po.wiQ != null ? po.wiQ : po.cq || '') : po.cq || '';
    if (cat.id === 'icons' && q && !po.wiQ) { po.wiQ = q; po.wiMode = 'browse'; }
    var hd = header(c, pg, {
      cat: cat, q: q, filters: cat.filters, f: f,
      onSearch: function (v) {
        if (cat.id === 'icons') { po.wiQ = v; po.wiMode = 'browse'; if (P._wiQuery && P._wiQuery(c, v)) return; }
        else po.cq = v;
        fill();
      },
      onFilter: function (id) { po.f = id; fill(); var b = bodyOf(c); if (b) b.scrollTop = 0; }
    });
    pg.appendChild(host);
    var slot = c.h('<div data-el-slot="tools" hidden></div>');
    pg.appendChild(slot);
    function fill() {
      host.innerHTML = '';
      var opts = { q: cat.id === 'icons' ? po.wiQ || '' : po.cq || '', filter: po.f || f, setFilter: function (id) { po.f = id; fill(); },
        /* deeper pages: opts.push({ id, title, search?, render(page, api) }) */
        push: function (page) { return api.push(page); }, page: pg, depth: api.depth };
      if (cat.desc && !opts.q) host.appendChild(c.h('<p class="el-desc">' + c.esc(cat.desc) + '</p>'));
      var open = opener(cat);
      if (open) {
        try { open(c, host, opts); } catch (err) { console.error(err); host.appendChild(c.ui.empty('This category did not open', 'Your design is safe. Try again in a moment.')); }
        /* Sets registered with parent: this category (Graphics places its own, next to the Coolshapes pack). */
        if (cat.id !== 'illustrations' && cat.id !== 'shapes' && !opts.q && pk()) subShelves(c, host, cat.id, opts);
        /* A category that draws its own search box keeps it: the header's then steps aside (never two searches). */
        var own = cat.id === 'icons' ? null : function () { hd.bar.classList.toggle('no-search', !!host.querySelector('input[type="search"], input[type="text"][placeholder^="Search"]')); };
        if (own) own();
        enhanceRows(c, host, own);
        return;
      }
      if (cat.module) {
        var sk = c.h('<div class="le-load-wait" aria-busy="true"><span class="skel skel-cards"></span></div>');
        host.appendChild(sk);
        need(cat.module).then(function () {
          if (c.S.panel !== 'elements' || c.S.panelOpts.tab !== cat.id) return;
          var now = catById(cat.id);
          if (now && opener(now)) { cat = now; if (host.isConnected) fill(); }
          else { sk.remove(); soon(c, host, cat); }
        }, function () { sk.innerHTML = '<p class="sx-note">This did not download. Check your connection and try again.</p>'; });
        return;
      }
      soon(c, host, cat);
    }
    fill();
  }
  /* Chip rows other modules draw inside a category get the same edge fades and arrows as the filter row. */
  function enhanceRows(c, host, then) {
    var run = function () {
      if (then) then();
      [].forEach.call(host.querySelectorAll('.sx-chips.is-scroll'), function (row) {
        if (row.__elRow || (row.parentNode && row.parentNode.classList.contains('el-scroller'))) return;
        row.__elRow = true;
        var w = scroller(c, row);
        w.classList.add('is-chips');
      });
    };
    run();
    if (window.MutationObserver) {
      var mo = new MutationObserver(run);
      mo.observe(host, { childList: true, subtree: true });
      setTimeout(function () { mo.disconnect(); }, 8000);
    }
  }
  function soon(c, host, cat) {
    var box = c.h('<div class="el-soon-view" data-le-help="el.soon">' + art(cat, 'is-big') + '<b>Coming soon</b><p>' + c.esc(cat.desc || SOON_DESC[cat.id] || 'This category is on its way.') + '</p></div>');
    if (cat.id === 'gradients' || cat.id === 'patterns') {
      var b = c.h('<button type="button" class="btn btn-ghost btn-sm">' + c.esc(cat.id === 'gradients' ? 'Use a gradient as the background' : 'Use a pattern as the background') + '</button>');
      b.onclick = function () { c.openPanel('background', { tab: cat.id }); };
      box.appendChild(b);
    }
    host.appendChild(box);
  }

  /* ---------- Built-in category views ---------- */
  function shapeTiles(c, host, list, cls) {
    var g = U().grid(cls || 'sx-grid-4 el-sgrid');
    list.forEach(function (sp) {
      var t = U().tile(c, U().shapeThumb(c, sp, 48), sp.name, function () { c.addShape(sp.id); }, { kind: 'shape', id: sp.id });
      t.setAttribute('data-el-id', 'shape:' + sp.id);
      g.appendChild(t);
    });
    rove(g, '.sx-tile');
    host.appendChild(g);
    return g;
  }
  function none(c, host, q) {
    host.appendChild(c.h('<p class="el-none">Nothing here matches “' + c.esc(q) + '”.</p>'));
    var at = host.closest ? host.closest('[data-el-cat]') : null;
    recFallback(c, host, q, at ? at.getAttribute('data-el-cat') : null);
  }
  /* Suggestions where a search found nothing (le-recommend.js). */
  function recFallback(c, host, q, cat) {
    if (!c.S.project) return;
    need('recommend').then(function () { if (host.isConnected && LE.recommend) LE.recommend.fallback(c, host, q, { cat: cat }); }, function () {});
  }
  function openShapes(c, host, o) {
    var all = c.shapeList().filter(function (s) { return !c.isOpenShape(s.id) && !/^(arrow-line)$/.test(s.id); });
    var q = (o.q || '').toLowerCase();
    if (q) { var hit = all.filter(function (sp) { return match(sp.name + ' ' + sp.id + ' ' + (sp.keywords || ''),q); }); if (hit.length) shapeTiles(c, host, hit); else none(c, host, q); return; }
    if (pk() && (!o.filter || o.filter === 'all')) subShelves(c, host, 'shapes', o);   /* Shapes from maths (le-studio-lazy.js) leads the page */
    var groups = o.filter && o.filter !== 'all' ? SHAPE_GROUPS.filter(function (g) { return g[0] === o.filter; }) : SHAPE_GROUPS;
    groups.forEach(function (g) {
      var list = g[2].map(function (id) { return all.filter(function (s) { return s.id === id; })[0]; }).filter(Boolean);
      if (!list.length) return;
      if (groups.length > 1) host.appendChild(c.h('<h4 class="el-gh">' + c.esc(g[1]) + '</h4>'));
      shapeTiles(c, host, list);
    });
    var rest = all.filter(function (s) { return !SHAPE_GROUPS.some(function (g) { return g[2].indexOf(s.id) >= 0; }); });
    if (rest.length && groups.length > 1) { host.appendChild(c.h('<h4 class="el-gh">More</h4>')); shapeTiles(c, host, rest); }
  }
  function openLines(c, host, o) {
    var all = c.shapeList().filter(function (s) { return c.isOpenShape(s.id) || /arrow/.test(s.id); });
    var q = (o.q || '').toLowerCase();
    var lines = all.filter(function (s) { return !/arrow|chevron/.test(s.id); }), arrows = all.filter(function (s) { return /arrow|chevron/.test(s.id); });
    if (q) { var hit = all.filter(function (sp) { return match(sp.name + ' ' + sp.id + ' ' + (sp.keywords || ''),q); }); if (hit.length) shapeTiles(c, host, hit, 'sx-grid-3 el-lgrid'); else none(c, host, q); return; }
    if (P._linesHead) P._linesHead(c, host, o);   /* Draw your own: line, arrow, curved arrow… (le-studio-draw.js) */
    if (o.filter !== 'arrows') { if (o.filter !== 'lines') host.appendChild(c.h('<h4 class="el-gh">Lines</h4>')); shapeTiles(c, host, lines, 'sx-grid-3 el-lgrid'); }
    if (o.filter !== 'lines') { if (o.filter !== 'arrows') host.appendChild(c.h('<h4 class="el-gh">Arrows</h4>')); shapeTiles(c, host, arrows, 'sx-grid-3 el-lgrid'); }
  }
  function openIcons(c, host) {
    if (P._withIcons) return P._withIcons(c, host);
    host.appendChild(c.ui.empty('Icons are on their way', 'Check your connection and open Icons again.'));
  }
  function svgGrid(c, host, ids, cls, kind) {
    var g = U().grid(cls);
    ids.forEach(function (id) { g.appendChild(itemTile(c, { kind: 'svg', id: id, name: labelOf(id) }, kind)); });
    rove(g, '.el-item');
    host.appendChild(g);
    paintLazy(c, g);
    return g;
  }
  function loadingGrid(c, host, n) { var sk = c.h('<div class="el-gskel is-grid">' + new Array((n || 12) + 1).join('<i class="sx-skel"></i>') + '</div>'); host.appendChild(sk); return sk; }
  function openEmoji(c, host, o) {
    var topics = (D().EMOJI_TOPICS || [['smiling face', 'Smileys']]);
    var sk = loadingGrid(c, host, 18);
    LE.assets.load('emoji').then(function () {
      sk.remove();
      var q = o.q || topics.filter(function (t) { return t[1].toLowerCase() === o.filter; }).map(function (t) { return t[0]; })[0] || topics[0][0];
      var ids = LE.assets.search(q, { set: 'emoji', limit: 120 }).map(function (r) { return r.id; });
      if (!ids.length) return none(c, host, o.q);
      svgGrid(c, host, ids, 'sx-grid-6 el-egrid', 'is-emoji');
    }).catch(function () { sk.remove(); host.appendChild(c.h('<p class="sx-note">Emoji are not available offline yet.</p>')); });
  }
  function openStickers(c, host, o) {
    var sk = loadingGrid(c, host, 9);
    LE.assets.load('stickers').then(function () {
      sk.remove();
      if (o.q) {
        var ids = LE.assets.search(o.q, { set: 'stickers', limit: 60 }).map(function (r) { return r.id; });
        if (!ids.length) return none(c, host, o.q);
        return svgGrid(c, host, ids, 'sx-grid-3 el-kgrid', 'is-sticker');
      }
      var list = LE.assets.stickerList ? LE.assets.stickerList().items : [];
      var all = !o.filter || o.filter === 'all';
      STICKER_GROUPS.forEach(function (g) {
        if (g[0] === 'styles' || (!all && o.filter !== g[0])) return;
        var ids = list.filter(function (x) { return x.category === g[0]; }).map(function (x) { return x.id; });
        if (!ids.length) return;
        if (all) host.appendChild(c.h('<h4 class="el-gh">' + c.esc(g[1]) + '</h4>'));
        svgGrid(c, host, ids, 'sx-grid-3 el-kgrid', 'is-sticker');
      });
      if ((all || o.filter === 'styles') && P._stickerStyles) P._stickerStyles(c, host);
    }).catch(function () { sk.remove(); host.appendChild(c.h('<p class="sx-note">Stickers are not available offline yet.</p>')); });
  }
  /* Frames whose name, id or search words hold the word (le-studio-panels.js keeps the list and its groups). */
  function frameHits(q) {
    q = (q || '').toLowerCase();
    return (D().MASKS || []).slice(1).filter(function (m) { return !q || match(m[1] + ' ' + m[0] + ' ' + (m[3] || ''), q); });
  }
  function openFrames(c, host, o) {
    var masks = frameHits(o.q);
    if (!masks.length) return none(c, host, o.q);
    var all = !o.filter || o.filter === 'all';
    var groups = o.q ? [['', '']] : (D().FRAME_GROUPS || [['', '']]).filter(function (g) { return all || g[0] === o.filter; });
    host.appendChild(c.h('<p class="el-desc">Select a photo, then pick a frame. With nothing selected, your latest upload goes in the frame.</p>'));
    /* The pieces of a puzzle or tile frame (le-studio-panels.js, framePieces) sit under the group the photo's frame is
       in: there when the page opens on a framed photo, and moved under the frame just picked. */
    var pieces = c.h('<div class="sx-pieces-slot"></div>');
    var now = c.one(), nowMask = now && now.type === 'image' ? now.mask : '';
    function showPieces(grid) { if (!U().framePieces) return; grid.parentNode.insertBefore(pieces, grid.nextSibling); pieces.removeAttribute('data-sig'); U().framePieces(c, pieces); }
    var first = null;
    groups.forEach(function (fg) {
      var list = masks.filter(function (m) { return !fg[0] || m[2] === fg[0]; });
      if (!list.length) return;
      if (groups.length > 1) host.appendChild(c.h('<h4 class="el-gh">' + c.esc(fg[1]) + '</h4>'));
      var g = U().grid('sx-grid-4 el-fgrid');
      list.forEach(function (m) {
        var sp = c.shapeSpec(m[0]);
        var t = U().tile(c, sp ? '<span class="sx-frame-art">' + U().shapeThumb(c, sp, 48) + '</span>' : c.ic('frame'), m[1] + ' frame', function () { c.applyMask(m[0]); showPieces(g); });
        g.appendChild(t);
        if (m[0] === nowMask) first = g;
      });
      rove(g, '.sx-tile');
      host.appendChild(g);
    });
    if (first) showPieces(first);
    var link = c.h('<button type="button" class="el-cathit">' + art({ id: 'grids' }, 'is-small') + '<span>Photo grids</span>' + c.ic('right') + '</button>');
    link.onclick = function () { openCat(c, catById('grids')); };
    host.appendChild(link);
  }
  function openGrids(c, host) {
    if (P._grids) P._grids(c, host);
  }
  var TABLE_THEMES = ['clean', 'paper', 'dark', 'pastel', 'vivid', 'mono'];
  function openTables(c, host) {
    host.appendChild(c.h('<p class="el-desc">Tap one to add it, then type your rows and columns in the Chart panel.</p>'));
    var g = c.h('<div class="sx-grid sx-grid-2 el-tgrid"></div>');
    host.appendChild(g);
    var sk = loadingGrid(c, g, 4);
    need('charts').then(function () {
      sk.remove();
      var C = LE.charts, S = window.LEStudioCharts;
      var themes = (C.themes ? C.themes() : []).map(function (t) { return t.id || t; });
      var list = TABLE_THEMES.filter(function (t) { return themes.indexOf(t) >= 0; });
      if (list.length < 4) list = themes.slice(0, 6);
      list.forEach(function (th) {
        var chart = C.sample('table', th);
        var name = (C.themes().filter(function (t) { return (t.id || t) === th; })[0] || {}).name || labelOf(th);
        var b = c.h('<button type="button" class="el-card" data-table="' + c.esc(th) + '" aria-label="' + c.esc(name + ' table') + '"><span class="el-card-art"><i class="sx-skel"></i></span><small>' + c.esc(name) + '</small></button>');
        b.onclick = function () { if (!c.S.project) c.newDesign(1080, 1080, 'Untitled design'); S.add(C.sample('table', th)); };
        g.appendChild(b);
        S.thumb(chart, 360, 240).then(function (cv) {
          var a = b.querySelector('.el-card-art');
          a.innerHTML = '';
          cv.removeAttribute('style');
          a.appendChild(cv);
        }).catch(function () {});
      });
    }, function () { sk.remove(); host.appendChild(c.h('<p class="sx-note">Tables did not download. Check your connection and try again.</p>')); });
  }
  function openQr(c, host) {
    var cards = [
      ['addQr', 'QR code', 'A code for a link, Wi-Fi, a contact or text. Colours, dot styles and a logo in the middle.'],
      ['addQrSticker', 'QR sticker', 'A code with a frame and a call to action, like “Scan to order”.']
    ];
    var box = c.h('<div class="el-qr"></div>');
    cards.forEach(function (x) {
      var b = c.h('<button type="button" class="el-qrcard" data-le-help="' + (x[0] === 'addQr' ? 'el.qr' : 'qr-sticker-tile') + '">' + art({ id: 'qr' }, 'is-mid') + '<span><b>' + c.esc(x[1]) + '</b><small>' + c.esc(x[2]) + '</small></span>' + c.ic('right') + '</button>');
      if (x[0] === 'addQrSticker') b.setAttribute('data-qr-sticker', '');
      b.onclick = function () { var f = (P._cmds || {})[x[0]]; if (f) f(c, x[0] === 'addQrSticker' ? 'bubble' : undefined, b); };
      box.appendChild(b);
    });
    host.appendChild(box);
  }
  function openXmas(c, host, o) {
    if (!P._elHook) return;
    if (o.q) { P._elHook(c, host, 'search', o.q); return; }
    P._elHook(c, host, 'xmas', '');
  }

  /* ---------- Decorative layers: waves, blobs, gradient orbs and patterns as ordinary layers ----------
     Each is added as an element (movable, resizable, rotatable, with opacity and blend like any layer); a switch at the top
     of the page makes a tap set the page background instead. Waves & shapes are SVG layers with their settings (layer.gen,
     le-studio-generators.js); a pattern is a rectangle filled with it (le-studio-patterns.js). */
  var MODE = { gen: 'el', pat: 'el' };
  function modeSeg(c, host, key, help) {
    if (!pk()) return;
    var wrap = c.h('<div class="el-mode" data-le-help="' + help + '" data-le-help-at="none"><span class="el-mode-l">A tap adds it</span></div>');
    host.appendChild(wrap);
    pk().seg(wrap, [{ id: 'el', label: 'As an element' }, { id: 'bg', label: 'As the background' }], { value: MODE[key], label: 'What a tap does', onChange: function (v) { MODE[key] = v; } });
  }
  function fresh(c) { if (!c.S.project) c.newDesign(1080, 1080, 'Untitled design'); }
  var GEN_TAGS = {
    waves: 'wave layered bottom edge divider ocean sea water', peaks: 'mountain peak layered landscape', steps: 'stairs steps layered',
    blob: 'blob organic shape fluid', blobscene: 'blob scene background organic', blurblobs: 'blur blurry orb gradient glow aura mesh soft',
    circles: 'circle dots confetti bubbles scatter', lowpoly: 'triangle polygon geometric crystal', lines: 'lines flowing stripes curve',
    contour: 'topography map contour lines', squiggle: 'squiggle doodle line scribble wavy', dots: 'halftone dots retro comic', burst: 'sunburst rays retro sun'
  };
  var ORBS = [['#F7F2FF', '#8B5CF6', '#EC4899', '#F59E0B'], ['#F0FDFA', '#14B8A6', '#3B82F6', '#A855F7'], ['#FFF7ED', '#F97316', '#EF4444', '#FACC15'], ['#F8FAFC', '#06B6D4', '#22C55E', '#6366F1'], ['#FDF2F8', '#F472B6', '#FB7185', '#C084FC'], ['#ECFEFF', '#0EA5E9', '#2DD4BF', '#FDE047']];
  function genSpec(type, i, orb) {
    var G = LE.gen, s = G.defaults(type), t = G.type(type);
    /* As an element, only the shapes: the page shows behind (an orb is the blurry blobs on nothing). */
    if (orb || !t.el) s.clear = true;
    if (orb) { s.colors = ORBS[i % ORBS.length].slice(); s.seed = 11 + i * 7; }
    s.role = 'el';
    return s;
  }
  function addGen(c, s, name) {
    fresh(c);
    var GS = window.LEStudioGenerators;
    if (!GS) return null;
    var spec = JSON.parse(JSON.stringify(s));
    if (MODE.gen === 'bg') { var b = GS.useAsBackground(spec, c); c.toast('Set as the page background', { action: { label: 'Fine-tune', fn: function () { GS.edit(b, c); } } }); return b; }
    var id = GS.addElement(spec, c);
    if (id) {
      if (name) c.scene.update(id, { name: name });
      c.scene.select([id]);
      c.toast('Added as an element: move, resize and turn it like any layer', { action: { label: 'Fine-tune', fn: function () { GS.edit(id, c); } } });
    }
    return id;
  }
  function genItem(c, type, i, orb) {
    var G = LE.gen, s = genSpec(type, i, orb), t = G.type(type), name = orb ? 'Gradient orbs' : t.name;
    return { kind: 'gen', id: type + (orb ? '-orb-' + i : ''), name: name, tags: GEN_TAGS[type] || '', thumb: G.svgUrl(s, 160, 160), insert: function (cc) { return addGen(cc, s, orb ? name : null); } };
  }
  function genItems(c, n, types, orb) {
    return need('generators').then(function () { return types.slice(0, n).map(function (t, i) { return genItem(c, t, i, orb); }); });
  }
  function genSearch(c, q, n) {
    return need('generators').then(function () {
      var out = LE.gen.types.filter(function (t) { return match(t.name + ' ' + t.id + ' ' + t.group + ' ' + (GEN_TAGS[t.id] || ''), q); }).map(function (t) { var it = genItem(c, t.id, 0); it.score = scoreName(t.name, q); return it; });
      if (match('gradient orbs orb glow aura blur', q)) out.unshift(Object.assign(genItem(c, 'blurblobs', 0, true), { score: 60 }));
      return out.slice(0, n);
    });
  }
  function openWaves(c, host, o) {
    var sk = loadingGrid(c, host, 9);
    need('generators').then(function () {
      sk.remove();
      var G = LE.gen, q = (o.q || '').toLowerCase();
      modeSeg(c, host, 'gen', 'gen.asElement');
      var groups = {}, order = [];
      G.types.forEach(function (t) {
        if (q && !match(t.name + ' ' + t.id + ' ' + t.group + ' ' + (GEN_TAGS[t.id] || ''), q)) return;
        if (!groups[t.group]) { groups[t.group] = []; order.push(t.group); }
        groups[t.group].push(genItem(c, t.id, 0));
      });
      if (!q || match('gradient orbs orb glow blur', q)) { if (!groups.Shapes) { groups.Shapes = []; order.push('Shapes'); } groups.Shapes.push(genItem(c, 'blurblobs', 0, true)); }
      if (!order.length) return none(c, host, o.q);
      if (!q) blobShelf(c, host);
      order.forEach(function (g) {
        host.appendChild(c.h('<h4 class="el-gh">' + c.esc(g) + '</h4>'));
        itemGrid(c, host, groups[g], 'sx-grid-3 el-wgrid');
      });
      var more = c.h('<div class="el-links"></div>');
      more.appendChild(linkBtn(c, 'Open the Waves & shapes editor', 'waves', function () { c.openPanel('generate', { back: 'elements', backOpts: { tab: 'waves' } }); }));
      host.appendChild(more);
    }, function () { sk.remove(); host.appendChild(c.h('<p class="sx-note">Waves & shapes did not download. Check your connection and try again.</p>')); });
  }
  function openGradients(c, host, o) {
    var sk = loadingGrid(c, host, 6);
    Promise.all([need('generators'), need('gradshapes').then(null, function () {})]).then(function () {
      sk.remove();
      if (P._gradShapes) P._gradShapes(c, host, o);   /* every background gradient as a shape (le-studio-gradshapes.js) */
      host.appendChild(c.h('<p class="el-desc">Soft gradient orbs: blurry colour you can move, resize, turn and fade like any layer.</p>'));
      modeSeg(c, host, 'gen', 'gen.asElement');
      itemGrid(c, host, ORBS.map(function (p, i) { return genItem(c, 'blurblobs', i, true); }), 'sx-grid-3 el-wgrid');
      blobShelf(c, host);
      var more = c.h('<div class="el-links"></div>');
      more.appendChild(linkBtn(c, 'Gradient backgrounds', 'background', function () { c.openPanel('background', { tab: 'gradients', back: 'elements' }); }));
      host.appendChild(more);
    }, function () { sk.remove(); host.appendChild(c.h('<p class="sx-note">Gradients did not download. Check your connection and try again.</p>')); });
  }
  /* Patterns: the ready-made ones, as patterned rectangles (or the page background). */
  function patLib() { return need('patterns').then(function () { var S = window.LEStudioPatterns; if (!S || !S.presets) throw new Error('no patterns'); return S; }); }
  function addPattern(c, spec, name) {
    fresh(c);
    var S = window.LEStudioPatterns;
    if (MODE.pat === 'bg') { S.apply(c, spec); S.remember(spec); c.toast('Set as the page background'); return null; }
    var id = S.addElement(c, spec, name);
    return id;
  }
  function patItem(p) {
    return { kind: 'pat', id: p.id, name: p.name, tags: p.group, thumb: window.LEStudioPatterns.thumbUrl ? window.LEStudioPatterns.thumbUrl(p.spec, 160, 160) : '', insert: function (cc) { return addPattern(cc, p.spec, p.name); } };
  }
  function patternItems(c, q, n) {
    return patLib().then(function (S) { return S.presets(); }).then(function (list) {
      return list.filter(function (p) { return !q || match(p.name + ' ' + p.group + ' ' + p.id, q); }).slice(0, n).map(function (p) { var it = patItem(p); it.score = scoreName(p.name, q); return it; });
    });
  }
  function openPatterns(c, host, o) {
    var sk = loadingGrid(c, host, 9);
    patLib().then(function (S) { return S.presets(); }).then(function (list) {
      sk.remove();
      var q = (o.q || '').toLowerCase();
      modeSeg(c, host, 'pat', 'background.patterns.presets');
      var groups = {}, order = [];
      list.forEach(function (p) {
        if (q && !match(p.name + ' ' + p.group + ' ' + p.id, q)) return;
        var g = p.group || 'More';
        if (!groups[g]) { groups[g] = []; order.push(g); }
        groups[g].push(patItem(p));
      });
      if (!order.length) return none(c, host, o.q);
      order.forEach(function (g) {
        host.appendChild(c.h('<h4 class="el-gh">' + c.esc(g) + '</h4>'));
        itemGrid(c, host, groups[g], 'sx-grid-3 el-pgrid');
      });
      var more = c.h('<div class="el-links"></div>');
      more.appendChild(linkBtn(c, 'Make your own pattern', 'sparkle', function () { window.LEStudioPatterns.open(c); }));
      more.appendChild(linkBtn(c, 'Patterns made from our icons', 'background', function () { c.openPanel('background', { tab: 'patterns', back: 'elements' }); }));
      host.appendChild(more);
    }, function () { sk.remove(); host.appendChild(c.h('<p class="sx-note">Patterns did not download. Check your connection and try again.</p>')); });
  }
  /* Blurry blobs (le-studio-blobs.js): their presets, added as blob layers. */
  function blobItems(n) {
    return need('blobs').then(function () { var B = window.LEStudioBlobs; return B && B.search ? B.search('', n) : []; }).then(function (l) { return regItems(l).slice(0, n); });
  }
  function blobShelf(c, host) {
    var cat = catById('blurry-blobs');
    if (!cat || !pk()) return;
    pk().shelf(host, { id: 'blurry-blobs', title: cat.title, preview: function (box, max) {
      return blobItems(max).then(function (items) { items.forEach(function (it) { box.appendChild(itemTile(c, it, 'el-ptile is-gen')); }); paintLazy(c, box); });
    }, more: function () { openCat(c, cat); } });
  }
  /* Cool shapes (le-coolshapes.js): one parent page with its two sets as rows; each set's See all is a page deeper. */
  function coolItems(set, n) {
    if (n <= 0) return Promise.resolve([]);
    return need('coolshapes').then(function () { return LE.coolshapes.ready ? LE.coolshapes.ready() : null; }).then(function () {
      return LE.coolshapes.list({ set: set, limit: n });
    }).then(function (items) { return (items || []).map(function (it) { return { kind: 'reg', id: 'cshape:' + it.id, name: it.title, thumb: LE.coolshapes.url(it), insert: function (cc) { var ct = catById('coolshapes-' + set); return ct && ct.insert ? ct.insert(cc, 'cshape:' + it.id) : null; } }; }); });
  }
  /* A set that lives inside another category (Graphics › Noise shapes): its page, drawn by the set's own open(). */
  function subPage(c, ct, q) {
    return { id: ct.id, title: ct.title, render: function (pg, api) {
      var h = c.h('<div class="el-view" data-el-cat="' + c.esc(ct.id) + '"></div>');
      pg.appendChild(h);
      var sk = loadingGrid(c, h, 9);
      (ct.module ? need(ct.module) : Promise.resolve()).then(function () {
        sk.remove();
        var now = catById(ct.id) || ct;
        if (now.open) now.open(c, h, { q: q || '', push: api.push, page: pg, depth: api.depth });
      }, function () { sk.remove(); h.appendChild(c.h('<p class="sx-note">This did not download. Check your connection and try again.</p>')); });
    } };
  }
  /* The sets that belong to a category (Graphics: Noise shapes and Solid shapes), as shelves. */
  function subShelves(c, host, parent, o) {
    return cats().filter(function (x) { return x.parent === parent; }).map(function (ct) {
      var set = ct.id.replace('coolshapes-', '');
      var sh = pk().shelf(host, { id: ct.id, title: ct.title, count: SUB_COUNT[ct.id], preview: function (box, max) {
        return (/^coolshapes-/.test(ct.id) ? coolItems(set, max) : previewItems(c, ct, max)).then(function (items) { items.forEach(function (it) { box.appendChild(itemTile(c, it, 'el-ptile')); }); paintLazy(c, box); });
      }, more: function () { o.push(subPage(c, ct)); } });
      return sh && sh.el;
    }).filter(Boolean);
  }
  var SUB_COUNT = { 'coolshapes-grainy': 115, 'coolshapes-solid': 115 };
  function itemGrid(c, host, items, cls) {
    var g = U().grid ? U().grid(cls) : c.h('<div class="sx-grid ' + cls + '"></div>');
    items.forEach(function (it) { g.appendChild(itemTile(c, it, kindCls(it))); });
    rove(g, '.el-item');
    host.appendChild(g);
    paintLazy(c, g);
    return g;
  }
  function linkBtn(c, label, icon, fn) {
    var b = c.h('<button type="button" class="el-cathit el-link">' + c.ic(icon) + '<span>' + c.esc(label) + '</span>' + c.ic('right') + '</button>');
    b.onclick = fn;
    return b;
  }

  /* ---------- 3D: the catalogue (le-3d.js manifest; the picture is fetched only for a tile in view) ---------- */
  function threeMan() { return LE.threeBoot && LE.threeBoot.load ? LE.threeBoot.load().then(function (T) { if (!T) throw new Error('no 3D'); return T.manifest().then(function (m) { return { T: T, m: m }; }); }) : Promise.reject(new Error('no 3D')); }
  function threedItem(T, m) {
    return { kind: '3d', id: m.id, name: m.name, tags: (m.tags || []).join(' ') + ' ' + m.cat, thumb: T.thumbUrl(m.id), insert: function (cc) {
      return need('threed').then(function () { return P._threedAdd ? P._threedAdd(cc, m) : null; }, failed(cc));
    } };
  }
  function threedItems(c, q, n) {
    return threeMan().then(function (x) {
      var first = ['face-smile', 'heart', 'rocket', 'gift'];
      var list = q ? x.m.models.filter(function (m) { return match(m.name + ' ' + (m.tags || []).join(' ') + ' ' + m.cat, q); })
        : first.map(function (id) { return x.m.byId[id]; }).filter(Boolean).concat(x.m.models);
      var seen = {};
      return list.filter(function (m) { if (seen[m.id]) return false; seen[m.id] = 1; return true; }).slice(0, n).map(function (m) { var it = threedItem(x.T, m); it.score = q ? scoreName(m.name, q) : 0; return it; });
    });
  }

  /* ---------- Illustrations: every pack with a few of its pictures, then the pack, then a kind (Open Peeps › Sitting) ---------- */
  var ILL_SUBS = { peeps: [['standing', 'Standing'], ['sitting', 'Sitting'], ['bust', 'Head and shoulders']] };
  var ILL_PLAIN = ' vector flat illustration hand drawn sketch doodle character person people scene shape abstract geometric decoration graphic background ink profile user customer portrait team avatar playful body full misc decor ';
  function illusTile(x) { return { kind: 'illus', id: x.id, name: x.title, thumb: LE.illus.url(x), tags: (x.tags || []).join(' ') }; }
  function illusSubs(m, pack) {
    var items = m.items.filter(function (it) { return it.pack === pack.id; });
    if (ILL_SUBS[pack.id]) {
      var had = {};
      return ILL_SUBS[pack.id].map(function (s) { return { id: s[0], title: s[1], items: items.filter(function (it) { return it.tags.indexOf(s[0]) >= 0; }) }; })
        .filter(function (s) { var k = s.items.map(function (x) { return x.id; }).join(','); if (!s.items.length || had[k]) return false; had[k] = 1; return true; });
    }
    var out = [];
    var groups = {};
    items.forEach(function (it) { (groups[it.group] = groups[it.group] || []).push(it); });
    var gk = Object.keys(groups);
    if (gk.length > 1) gk.forEach(function (g) { var gt = (m.groups || []).filter(function (x) { return x[0] === g; })[0]; out.push({ id: 'g-' + g, title: gt ? gt[1] : labelOf(g), items: groups[g] }); });
    var count = {};
    items.forEach(function (it) { it.tags.forEach(function (t) { count[t] = (count[t] || 0) + 1; }); });
    var seen = {};
    Object.keys(count).filter(function (t) { return count[t] >= 3 && count[t] < items.length * 0.9 && ILL_PLAIN.indexOf(' ' + t + ' ') < 0; })
      .sort(function (a, b) { return count[b] - count[a] || (a < b ? -1 : 1); })
      .forEach(function (t) {
        if (out.length >= 9) return;
        var list = items.filter(function (it) { return it.tags.indexOf(t) >= 0; });
        var key = list.map(function (x) { return x.id; }).join(',');
        if (seen[key]) return;
        seen[key] = 1;
        out.push({ id: t, title: labelOf(t), items: list });
      });
    return out;
  }
  function illusGrid(c, host, list) { return itemGrid(c, host, list.map(illusTile), 'sx-grid-3 el-igrid'); }
  function illusShelf(c, host, o) {
    return pk().shelf(host, { id: o.id, title: o.title, count: o.count || o.items.length, preview: function (box, max) {
      o.items.slice(0, max).forEach(function (x) { box.appendChild(itemTile(c, illusTile(x), 'el-ptile is-illus')); });
      paintLazy(c, box);
    }, more: o.more });
  }
  function illusPage(c, id, title, items, subs) {
    var page = { id: id, title: title, search: { placeholder: 'Search ' + title.toLowerCase(), onInput: function (v) { page.q = v; draw(); } } };
    var pg = null, api = null;
    function draw() {
      if (!pg) return;
      [].slice.call(pg.children).forEach(function (n) { if (!n.classList.contains('pk-sticky')) n.remove(); });
      var box = c.h('<div class="el-view el-ill" data-el-cat="illustrations"></div>');
      pg.appendChild(box);
      var q = (page.q || '').toLowerCase();
      if (q) {
        LE.illus.list({ q: q }).then(function (hits) {
          var ids = {};
          items.forEach(function (x) { ids[x.id] = 1; });
          hits = hits.filter(function (x) { return ids[x.id]; });
          if (!hits.length) return none(c, box, page.q);
          illusGrid(c, box, hits);
        });
        return;
      }
      (subs || []).forEach(function (s) { illusShelf(c, box, { id: s.id, title: s.title, items: s.items, more: function () { api.push(illusPage(c, id + ':' + s.id, s.title, s.items, null)); } }); });
      if (subs && subs.length) box.appendChild(c.h('<h4 class="el-gh">All ' + items.length + '</h4>'));
      illusGrid(c, box, items);
    }
    page.render = function (p, a) { pg = p; api = a; if (a.search && page.q) a.search.input.value = page.q; draw(); };
    return page;
  }
  function openIllus(c, host, o) {
    var sk = loadingGrid(c, host, 9);
    illusReady().then(function (m) {
      sk.remove();
      var q = o.q || '';
      if (q) {
        /* Ours first (the pictures, then the Noise and Solid shapes that match), then free vectors online. */
        var subs = cats().filter(function (x) { return x.parent === 'illustrations' && typeof x.search === 'function'; });
        return Promise.all([illusItems(q, 160)].concat(subs.map(function (ct) { return Promise.resolve(ct.search(q, 60)).then(regItems).catch(function () { return []; }); }))).then(function (r) {
          var list = [].concat.apply([], r);
          if (!host.isConnected) return;
          if (!list.length) none(c, host, q); else itemGrid(c, host, list, 'sx-grid-3 el-igrid');
          /* After ours: free vectors from online libraries (LE.illusOnline, le-studio-lazy.js → le-studio-photos.js; asks once). */
          if (typeof LE.illusOnline === 'function') { var online = c.h('<div class="il-online"></div>'); host.appendChild(online); LE.illusOnline(c, online, q); }
        });
      }
      host.appendChild(c.h('<p class="el-desc">Every picture takes your colours: select it, then pick a palette.</p>'));
      var coolPack = null;
      LE.illus.packs().forEach(function (p) {
        var items = m.items.filter(function (it) { return it.pack === p.id; });
        if (!items.length) return;
        /* A lazy pack (CocoMaterial, Flowbite, Transhumans) shows its previews here and fetches the rest only on See all. */
        var sh = illusShelf(c, host, { id: p.id, title: p.title, items: items, count: p.count, more: function () {
          if (!p.lazy) { o.push(illusPage(c, p.id, p.title, items, illusSubs(m, p))); return; }
          LE.illus.list({ pack: p.id }).then(function (all) { o.push(illusPage(c, p.id, p.title, all, illusSubs(m, p))); }, failed(c));
        } });
        if (p.id === 'coolshapes' && sh) coolPack = sh.el;
      });
      /* Noise shapes and Solid shapes (le-coolshapes.js) sit with the Coolshapes pack (or after the packs). */
      var after = coolPack ? coolPack.nextSibling : null;
      subShelves(c, host, 'illustrations', o).forEach(function (el) { if (after) host.insertBefore(el, after); });
      host.appendChild(c.h('<p class="sx-note is-muted el-credit">Banners, badges, frames and the other design sets are drawn for JustEdit. The rest are from CocoMaterial, Transhumans, Flowbite Illustrations, Open Peeps, Open Doodles, Coolshapes and Illlustrations. Free to use, no credit needed.</p>'));
    }).catch(function () { sk.remove(); host.appendChild(c.h('<p class="sx-note">Graphics did not download. Check your connection and try again.</p>')); });
  }

  /* ---------- Hooks ---------- */
  /* Holiday elements and other categories' layers count as recently used too (they add with noRecent). */
  hook('added-svg', function (c, lid) {
    var l = lid && c.L ? c.L(lid) : null;
    if (!l || !l.assetId) return;
    var a = String(l.assetId);
    if (/^xmas:/.test(a)) remember(c, { kind: 'xmas', id: a.slice(5) });
    else if (/^illus:/.test(a)) remember(c, { kind: 'illus', id: a.slice(6) });
    else if (!CORE_SETS[a.split(':')[0]] && a.split(':')[0] !== 'withicons') { var o = ownerOf(a); if (o) remember(c, { kind: 'cat', cat: o.id, id: a }); }
  });
  hook('panel-close', function (c, id) {
    if (id !== 'elements' || !c.E || !c.E.panelBody) return;
    saveScroll(c);
    c.E.panelBody.classList.remove('el-panel');
  });
  /* A category pushed while the home is open: draw the grid again (once per frame). */
  var redrawSoon = (function () {
    var t = 0;
    return function () {
      if (t) return;
      t = requestAnimationFrame(function () {
        t = 0;
        var c = studio();
        if (!c || c.S.panel !== 'elements' || (c.S.panelOpts.tab && c.S.panelOpts.tab !== 'all') || c.S.panelOpts.q) return;
        var sec = c.E.panelBody.querySelector('.el-sec-cats');
        if (!sec) return;
        /* The same rows (a module filling in a category it already had): keep them and what they have drawn. */
        var ids = cats().map(function (x) { return x.id + (isSoon(x) ? '?' : ''); }).join(',');
        if (sec.__elIds === ids) return;
        var tmp = document.createElement('div');
        var tiles = sec.parentNode.querySelector(':scope > .el-sec-tiles');
        if (tiles) {
          var fa = document.activeElement, fc = fa && tiles.contains(fa) ? fa.getAttribute('data-cat') : null;
          var nt = catTiles(c, tmp);
          tiles.parentNode.replaceChild(nt, tiles);
          var back = fc && nt.querySelector('.el-tile[data-cat="' + fc.replace(/["\\]/g, '\\$&') + '"]');
          if (back) { [].forEach.call(nt.querySelectorAll('.el-tile'), function (x) { x.tabIndex = x === back ? 0 : -1; }); back.focus({ preventScroll: true }); }
        }
        catGrid(c, tmp);
        sec.parentNode.replaceChild(tmp.firstChild, sec);
      });
    };
  })();
  function watch(list) {
    if (!Array.isArray(list) || list.__leWatched) return;
    var push = list.push;
    list.push = function () { var r = push.apply(list, arguments); redrawSoon(); return r; };
    try { Object.defineProperty(list, '__leWatched', { value: true }); } catch (e) { list.__leWatched = true; }
  }
  LE.elementsCategories = LE.elementsCategories || [];
  watch(LE.elementsCategories);
  /* Modules that drew a stand-in card "until the Elements panel lists categories itself" check this. */
  try { Object.defineProperty(LE.elementsCategories, '__shown', { value: true }); } catch (e) { LE.elementsCategories.__shown = true; }

  /* For tests and agents. */
  P._elApi = { categories: function () { return cats().map(function (x) { return { id: x.id, title: x.title, soon: isSoon(x), hidden: !!x.hidden, parent: x.parent || null }; }); }, signals: function () { return signals(studio()); }, corrected: corrected, open: function (id, extra) { var c = studio(); var ct = catById(id); if (ct) openCat(c, ct, extra); },
    /* the suggestions (le-recommend.js): { items, why } or null for a blank design */
    recommend: function () { return need('recommend').then(function () { return LE.recommend.suggest(studio(), { n: 8 }); }).then(function (r) { return r ? { items: r.items, why: [r.why] } : null; }); },
    expand: function (q) { return concepts().then(function (K) { return expand(q, K); }); }, stem: stem, mode: MODE };
  /* The suggestions engine (le-recommend.js) draws with the same tiles, inserts and sources as the rest of Elements. */
  P._elKit = { itemTile: itemTile, insertItem: insertItem, paintLazy: paintLazy, rove: rove, kindCls: kindCls, labelOf: labelOf, wiStyle: wiStyle, stem: stem, signals: signals,
    cats: cats, catById: catById, previewItems: previewItems, open: P._elApi.open, concepts: concepts, SYN: SYN, SHAPE_TAGS: SHAPE_TAGS,
    illusReady: illusReady, illusTile: function (x) { return illusTile(x); }, threedItems: threedItems, genSearch: genSearch, patternItems: patternItems };
})();
