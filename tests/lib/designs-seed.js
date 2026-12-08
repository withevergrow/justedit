'use strict';
/* Seeds the designs database ("le-projects") the way version 1 of le-project.js wrote it: whole designs in "projects"
   with the thumbnail on the record, versions in "versions", and no card stores. Used by tests/designs-index.test.js
   (migration and light lists) and tests/qa/designs-list.js (before/after numbers).
   Run it on a page of the site that does not load le-project.js (/404.html), then open /studio/.
   Each design is realistic in size: 1080 × 1350, 24 text layers, 10 shapes and 6 drawn paths (≈ 45 KB of JSON),
   and a 288 × 360 JPEG thumbnail (≈ 35 KB). */

async function seedV1(page, o) {
  return page.evaluate(async (o) => {
    const n = o.n || 50, versions = o.versions || 0, names = o.names || [];
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open('le-projects', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('projects', { keyPath: 'id' });
        d.createObjectStore('assets', { keyPath: 'id' });
        d.createObjectStore('versions', { keyPath: 'id' }).createIndex('projectId', 'projectId');
        d.createObjectStore('ledger', { keyPath: 'seq', autoIncrement: true }).createIndex('projectId', 'projectId');
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const thumb = async (hue) => {
      const c = document.createElement('canvas'); c.width = 288; c.height = 360;
      const x = c.getContext('2d');
      x.fillStyle = 'hsl(' + hue + ',55%,62%)'; x.fillRect(0, 0, 288, 360);
      for (let i = 0; i < 900; i++) { x.fillStyle = 'hsl(' + ((hue + i * 7) % 360) + ',60%,' + (30 + (i * 13) % 50) + '%)'; x.fillRect((i * 53) % 288, (i * 97) % 360, 6 + i % 9, 6 + i % 7); }
      x.fillStyle = '#111'; x.font = 'bold 36px sans-serif'; x.fillText('Design', 30, 180);
      return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8));
    };
    const thumbs = [];
    for (let i = 0; i < 6; i++) thumbs.push(await thumb(i * 60));
    const words = 'summer sale launch party wedding menu flyer poster story invite coffee yoga studio market brunch gala concert team update weekly report'.split(' ');
    const doc = (i, name) => {
      const layers = [];
      for (let k = 0; k < 24; k++) layers.push({ id: 'l' + i + 't' + k, type: 'text', name: 'Text ' + k, x: 40 + k * 3, y: 40 + k * 50, w: 900, h: 60, rotation: 0, opacity: 1, text: (words[(i + k) % words.length] + ' ').repeat(18).trim(), font: 'Plus Jakarta Sans', weight: 700, size: 32 + k, color: '#17131f', align: 'left', lineHeight: 1.2 });
      for (let k = 0; k < 10; k++) layers.push({ id: 'l' + i + 's' + k, type: 'shape', name: 'Shape ' + k, shape: 'rect', x: 60 * k, y: 1100 - k * 20, w: 120, h: 80, rotation: k * 3, opacity: 1, fill: { type: 'solid', color: '#' + ((k * 2654435761 + i) >>> 8 & 0xffffff).toString(16).padStart(6, '0') } });
      for (let k = 0; k < 6; k++) {
        const pts = [];
        for (let q = 0; q < 300; q++) pts.push([Math.round(100 + q * 5 + Math.sin(q / 7 + k) * 40), Math.round(600 + k * 120 + Math.cos(q / 5) * 60), 0.5]);
        layers.push({ id: 'l' + i + 'p' + k, type: 'path', name: 'Drawing ' + k, x: 0, y: 0, w: 1080, h: 1350, rotation: 0, opacity: 1, points: pts, width: 6, color: '#7a3cff', smoothing: 0.55, mode: 'pen' });
      }
      return { schema: 'justedit.project', v: 1, id: 'dseed' + String(i).padStart(4, '0'), name, kind: 'design', createdAt: Date.now() - (n - i) * 60000, updatedAt: Date.now() - (n - i) * 60000,
        pages: [{ v: 1, width: 1080, height: 1350, background: { type: 'color', color: '#fff8ee' }, layers }], activePage: 0, assets: {}, sizeHistory: [], meta: { app: '2.0', tier: 'desktop', studio: {} } };
    };
    let bytes = 0, thumbBytes = 0;
    const ids = [];
    for (let s = 0; s < n; s += 25) {
      await new Promise((res, rej) => {
        const t = db.transaction(['projects', 'versions'], 'readwrite');
        const ps = t.objectStore('projects'), vs = t.objectStore('versions');
        for (let i = s; i < Math.min(n, s + 25); i++) {
          const name = names[i] || (words[i % words.length] + ' ' + words[(i * 3 + 1) % words.length] + ' ' + (i + 1));
          const d = doc(i, name);
          const json = JSON.stringify(d);
          const th = thumbs[i % thumbs.length];
          bytes += json.length; thumbBytes += th.size;
          ids.push(d.id);
          ps.put({ id: d.id, name: d.name, kind: 'design', createdAt: d.createdAt, updatedAt: d.updatedAt, pages: 1, width: 1080, height: 1350, bytes: json.length, doc: JSON.parse(json), thumb: th });
          if (i === 0) for (let v = 0; v < versions; v++) vs.put({ id: 'vseed' + v, projectId: d.id, at: Date.now() - (versions - v) * 1000, label: v % 5 === 0 ? 'Named ' + v : '', kind: v % 5 === 0 ? 'checkpoint' : 'auto', doc: JSON.parse(json), thumb: th });
        }
        t.oncomplete = res; t.onerror = () => rej(t.error);
      });
    }
    db.close();
    return { n, bytes, thumbBytes, ids, versions };
  }, o || {});
}

/* Records every IndexedDB read the page makes: [store, method] pairs in window.__idbReads (reset with __idbReads = []). */
function spyReads() {
  window.__idbReads = [];
  const wrap = (proto, kind) => {
    ['get', 'getAll', 'getAllKeys', 'openCursor', 'count'].forEach((m) => {
      const f = proto[m];
      if (!f) return;
      proto[m] = function () {
        const store = kind === 'index' ? this.objectStore.name : this.name;
        window.__idbReads.push([store, m + (kind === 'index' ? '@' + this.name : '')]);
        return f.apply(this, arguments);
      };
    });
  };
  wrap(IDBObjectStore.prototype, 'store');
  wrap(IDBIndex.prototype, 'index');
}

module.exports = { seedV1, spyReads };
