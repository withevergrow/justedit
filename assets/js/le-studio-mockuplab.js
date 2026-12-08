/* JustEdit Design Studio: the Mockup studio inside the editor (module "mockuplab", loaded by le-studio-lazy.js; docs/MOCKUPS.md).
   - cmd mockupLab          opens the Mockup studio (le-mockup-studio.js, the same studio as /mockup-generator/studio/) in the
                            shared studio-dialog shell (LE.lab; docs/STUDIO-LAB.md): scenes, the picture, settings.
     It opens with the selection (or else the whole page) already on the first scene. "Your design" switches between This
     page, Selection, A picture and Sample. "Add to design" brings the finished mockup back as a photo layer on the page (one
     undo step), or starts a design from it when none is open.
   - studio/?tool=mockup    opens it from a link.
   Nothing is uploaded: the scene pictures are this site's own files and the mockup is drawn on this device. */
(function () {
  'use strict';
  var LE = window.LE, P = window.LEStudioPanels = window.LEStudioPanels || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE || !LE.mockup || !LE.lab || !window.LEMockupStudio) return;

  function hasPage(c) {
    try { return !!(c.S && c.S.project && c.doc() && (c.doc().layers || []).length); } catch (e) { return false; }
  }
  /* the page being edited, as a picture for a surface (long edge about 2000 px) */
  function pagePicture(c) {
    if (!c.S || !c.S.project || !c.scene || !c.scene.render) return Promise.resolve(null);
    var d = c.doc(), scale = Math.min(2, 2000 / Math.max(d.width, d.height));
    return Promise.resolve(c.scene.render(scale, { includeBackground: true }));
  }
  function selIds(c) { try { return (c.sel && c.sel()) || []; } catch (e) { return []; } }
  /* the selection: one item on its own (see-through around it), or the part of the page that holds several */
  function selectionPicture(c) {
    var ids = selIds(c), sc = c.scene;
    if (!ids.length || !sc) return Promise.resolve(null);
    var d = c.doc(), box = sc._union ? sc._union(ids) : null;
    if (!box) return Promise.resolve(null);
    var x0 = Math.max(0, box.x), y0 = Math.max(0, box.y), x1 = Math.min(d.width, box.x + box.w), y1 = Math.min(d.height, box.y + box.h);
    if (x1 - x0 < 4 || y1 - y0 < 4) return Promise.resolve(null);
    var scale = Math.min(3, 2000 / Math.max(x1 - x0, y1 - y0), 6000 / Math.max(d.width, d.height));
    var only = ids.length === 1 && c.L && c.L(ids[0]);
    if (only && only.type !== 'group' && !only.rotation && sc.exportLayer) {
      return Promise.resolve(sc.exportLayer(ids[0], scale)).then(function (cv) { return cv || cropPage(); });
    }
    return cropPage();
    function cropPage() {
      return Promise.resolve(sc.render(scale, { includeBackground: true })).then(function (full) {
        var out = document.createElement('canvas');
        out.width = Math.max(1, Math.round((x1 - x0) * scale)); out.height = Math.max(1, Math.round((y1 - y0) * scale));
        out.getContext('2d').drawImage(full, Math.round(x0 * scale), Math.round(y0 * scale), out.width, out.height, 0, 0, out.width, out.height);
        return out;
      });
    }
  }

  var live = null;
  function open(c) {
    var hadDesign = !!(c.S && c.S.project), page = hasPage(c), count = page ? selIds(c).length : 0;
    var lab = LE.lab.open(c, { title: 'Mockup <em>studio</em>', sub: 'Your design on a laptop, phone, poster or card', cls: 'sxml-card' });
    if (live) try { live.destroy(); } catch (e) {}
    live = window.LEMockupStudio.mount(null, {
      lab: lab,
      getPage: page ? function () { return pagePicture(c); } : null,
      getSelection: count ? function () { return selectionPicture(c); } : null,
      selectionNote: count === 1 ? '1 item' : count + ' items',
      start: count ? 'selection' : page ? 'page' : null,
      onAdd: function (blob, meta) {
        var file = new File([blob], String(meta.name || 'Mockup').replace(/[^\w -]/g, '') + '.png', { type: 'image/png' });
        c.closeModal();
        Promise.resolve(c.addFiles([file])).then(function () {
          c.toast(hadDesign ? meta.name + ' added to your design' : meta.name + ' is ready to edit');
        });
      }
    });
    if (!live) { lab.canvas.innerHTML = '<p class="sx-note">The Mockup studio did not load. Check your connection and try again.</p>'; return null; }
    var mine = live, prev = c.S.onModalClose;
    c.S.onModalClose = function () { if (prev) prev(); try { mine.destroy(); } catch (e) {} if (live === mine) live = null; };
    return live;
  }
  CMDS.mockupLab = function (c) { return open(c); };
  P._mockuplab = { open: open, live: function () { return live; } };
})();
