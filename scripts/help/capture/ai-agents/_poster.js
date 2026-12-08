/* A sample poster an "agent" builds: invented content only (Maple Street Bakery). */
'use strict';
const BATCHES = [
  { label: 'Page and background', ops: [{ op: 'page.resize', width: 1080, height: 1350 }, { op: 'page.background', background: '#14213D' }] },
  { label: 'Title', ops: [{ op: 'add', layer: { id: 'title', type: 'text', text: 'Bake sale\nSaturday 10 am', font: 'Anton', size: 150, color: '#FFF8EC', align: 'center', x: 'center', y: 110, w: '86%', fit: 'shrink' } }] },
  { label: 'Photo slot and badge', ops: [
    { op: 'add', layer: { id: 'hero', type: 'image', slot: true, x: 90, y: 560, w: 900, h: 560, radius: 32 } },
    { op: 'add', layer: { id: 'badge', type: 'shape', shape: 'burst', fill: '#E0B354', x: 790, y: 1000, w: 220, h: 220 } },
    { op: 'add', layer: { id: 'cake', type: 'icon', icon: 'lucide:cake', color: '#17131F', x: 860, y: 1070, w: 80 } } ] },
  { label: 'Place and date', ops: [{ op: 'add', layer: { id: 'place', type: 'text', text: 'Maple Street Bakery', font: 'Inter', size: 56, color: '#FFF8EC', align: 'left', x: 90, y: 1190, w: 640 } }] }
];
module.exports = { BATCHES };
