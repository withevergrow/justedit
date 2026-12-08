/* Shared steps for the Design Studio captures. Files starting with "_" are not captures. */
'use strict';

const PHOTO = '/assets/photos/collage/people-07.jpg';
const PHOTO2 = '/assets/photos/collage/travel-07.jpg';
const PHOTO3 = '/assets/photos/collage/garden-05.jpg';

/* A design made from one photo, no panel open, the pointer parked, nothing selected. */
async function photoDesign(p, t, o) {
  o = o || {};
  await t.studio(o.url || '/studio/');
  await p.evaluate(async ([s, nm]) => {
    const b = await (await fetch(s)).blob();
    await window.LEStudio.newFromPhoto(new File([b], nm + '.jpg', { type: 'image/jpeg' }));
  }, [o.photo || PHOTO, o.name || 'Spring picnic']);
  await p.waitForFunction(() => window.LEStudio.scene.layers().length >= 1);
  await t.pause(600);
  await p.evaluate(() => {
    const c = window.LEStudio;
    if (c.coach) c.coach('off');
    if (c.S.panel) c.closePanel();
    c.scene.select([]);
    c.cmd('fit');
    document.querySelectorAll('.sx-toast').forEach((e) => e.remove());
  });
  await p.mouse.move(700, 400);
  await t.pause(700);
}
/* Open a panel and wait until it has drawn. */
async function open(p, t, id, opts, wait) {
  await t.panel(id, opts);
  await p.mouse.move(760, 420);
  await t.pause(wait || 500);
}
const noToasts = (p) => p.evaluate(() => document.querySelectorAll('.sx-toast').forEach((e) => e.remove()));
module.exports = { PHOTO, PHOTO2, PHOTO3, photoDesign, open, noToasts };
