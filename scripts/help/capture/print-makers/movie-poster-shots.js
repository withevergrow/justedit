/* Movie poster pictures: the form, a filled form, cast and credits, looks, sizes, the finished poster, download. */
'use strict';
const M = require('./_m');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await M.open(p, t, 'movieposter');
    await M.formShot(p, t, 'mp-form', ['title', 'tagline']);

    await M.put(p, 'title', 'The Last Loaf');
    await M.put(p, 'tagline', 'One bakery. One night. No bread left.');
    await M.put(p, 'date', 'Coming this winter');
    await M.put(p, 'director', 'Asha Rao');
    await M.formShot(p, t, 'mp-filled', ['title', 'tagline', 'date', 'director']);

    await M.folds(p);
    await M.reveal(p, M.key('starring'), 10);
    await M.setList(p, 'starring', ['Asha Rao', 'Ben Carter', 'Mina Shah', 'Dev Patel']);
    await M.put(p, 'credits', 'Baked at Maple Street Bakery\nMusic by The Rolling Pins');
    await M.reveal(p, M.key('starring'), 10);
    await M.formShot(p, t, 'mp-cast', ['starring', 'credits']);
    await M.reveal(p, M.key('photo'), 10);
    await M.formShot(p, t, 'mp-photo', ['photo', 'accent']);

    await M.reveal(p, '.mk-stylebox', 20);
    await M.settle(p, 8);
    await M.style(p, 'Festival noir').click();
    await M.formShot(p, t, 'mp-looks', null, { ring: M.style(p, 'Festival noir'), ringPad: 4 });
    await M.reveal(p, '.mk-sizebox', 200);
    await M.formShot(p, t, 'mp-sizes', null, { ring: '.mk-sizebox', ringPad: 4 });

    await M.make(p, t);
    await t.shot('mp-made');
    await M.download(p, t, 'PDF');
    await t.shot('mp-download', { ring: ['#sx-panel-body .sx-seg'], ringPad: 4 });
  }
};
