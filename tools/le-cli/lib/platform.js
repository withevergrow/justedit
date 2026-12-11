'use strict';
/* Local platform state for agents: the model store, running servers (sessions), the doctor report and --studio.
   Used by the command line (models, sessions, doctor, link/serve --studio) and by MCP (models_list, models_pull,
   doctor, sessions). Reads local state only: nothing here touches the network except pull(), and only
   http://127.0.0.1/health and, after its nonce matched, that server's /sessions. Tokens are never returned. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const runtime = require('./runtime');
const remote = require('./remote');
const { LEError } = require('./files');

/* Catalogue file → the tool name agents use with "models pull --for <tool>". */
const TOOL_OF = {
  'assets/js/le-bgremove.js': 'bgremove', 'assets/js/le-bgremove-pro.js': 'bgremove-pro', 'assets/js/le-detect.js': 'detect',
  'assets/js/le-maps.js': 'maps', 'assets/js/le-pet-brain.js': 'pet-brain', 'assets/js/le-upscale.js': 'upscale', 'assets/js/le-pdf-ocr.js': 'pdf-ocr'
};
const ALIASES = { 'bg-remove': 'bgremove', cutout: 'bgremove', 'cut-out': 'bgremove', pro: 'bgremove-pro', 'bgremove-hq': 'bgremove-pro', ocr: 'pdf-ocr', pets: 'pet-brain', pet: 'pet-brain', upscaler: 'upscale', depth: 'maps', faces: 'maps' };
/* le-bgremove-pro.js "about.notes": the pro cut-out models were trained partly on research-only datasets. */
const RESEARCH_NOTE = 'Trained partly on DIS5K and similar datasets, which are for research use only.';

function toolOf(e) { return TOOL_OF[e && e.catalogue] || (e && e.catalogue ? path.basename(e.catalogue).replace(/^le-|\.js$/g, '') : null); }
function noteOf(e) { return toolOf(e) === 'bgremove-pro' ? RESEARCH_NOTE : undefined; }

let storeCache = null;
function store(o) {
  if (o && o.store) return o.store;
  if (!storeCache) storeCache = require('./models').createStore({ log: o && o.verbose ? (m) => process.stderr.write('[models] ' + m + '\n') : undefined });
  return storeCache;
}

/* ---------- models ---------- */
function modelsList(o) {
  o = o || {};
  const s = store(o);
  const rows = s.list({ verify: !!o.verify });
  return {
    ok: true, store: s.path(),
    models: rows.map((r) => {
      const e = s.entry(r.id);
      return Object.assign({ id: r.id, tool: toolOf(e), key: r.key, bytes: r.bytes, sha256: r.sha256, licence: r.licence, note: noteOf(e), present: r.present }, r.lastUsed ? { lastUsed: r.lastUsed } : {}, r.verified != null ? { verified: r.verified } : {});
    })
  };
}
/* ids, or --for <tool>, → catalogue entries (unknown names are a usage error naming the choices). */
function resolveModels(ids, forTool, o) {
  const s = store(o);
  const all = s.catalogue;
  if (forTool) {
    const t = ALIASES[String(forTool).toLowerCase()] || String(forTool).toLowerCase();
    const list = all.filter((e) => toolOf(e) === t);
    if (!list.length) throw new LEError('usage', 'No models for "' + forTool + '". Tools: ' + Array.from(new Set(all.map(toolOf))).join(', ') + '.');
    if (o && o.smallest) return [list.slice().sort((a, b) => a.bytes - b.bytes)[0]];
    return list;
  }
  if (!ids || !ids.length) throw new LEError('usage', 'Name the models: justedit models pull <id…> or --for <tool>. See: justedit models list');
  return ids.map((id) => {
    const e = all.find((x) => x.id === id || x.key === id);
    if (!e) throw new LEError('usage', 'Unknown model "' + id + '". See: justedit models list');
    return e;
  });
}
/* What a pull would fetch: sizes and licences, shown before anything is downloaded. */
function pullPlan(entries, o) {
  const rows = store(o).list();
  const present = new Set(rows.filter((r) => r.present).map((r) => r.id));
  const items = entries.map((e) => ({ id: e.id, tool: toolOf(e), bytes: e.bytes, licence: e.licence, note: noteOf(e), present: present.has(e.id) }));
  return { items, bytes: items.filter((i) => !i.present).reduce((t, i) => t + i.bytes, 0) };
}
async function modelsPull(entries, o) {
  o = o || {};
  const s = store(o);
  const plan = pullPlan(entries, o);
  const results = [];
  for (const e of entries) {
    /* One at a time: the store already shares a download between processes; this keeps memory and disk use flat. */
    try { results.push(Object.assign({ ok: true }, (await s.pull([e.id], { yes: !!o.yes }))[0])); } catch (x) {
      results.push({ ok: false, id: e.id, code: x.code || 'error', message: x.message, bytes: e.bytes });
      if (x.code === 'budget' || x.code === 'untrusted-store' || x.code === 'disk-full') break;
    }
  }
  const failed = results.filter((r) => !r.ok);
  return { ok: !failed.length, plan, results, code: failed.length ? failed[0].code : undefined };
}
function modelsPrune(o) {
  o = o || {};
  const s = store(o);
  const sec = s.security();
  const maxSize = o.maxSize != null ? Number(o.maxSize) : sec.max;
  return Object.assign({ ok: true }, s.prune({ maxSize, olderMs: o.olderDays != null ? Number(o.olderDays) * 86400000 : undefined, parts: !!o.parts, dryRun: !!o.dryRun }));
}

/* ---------- sessions ---------- */
function redactDeep(v) {
  if (typeof v === 'string') return remote.hideToken(v);
  if (Array.isArray(v)) return v.map(redactDeep);
  if (v && typeof v === 'object') { const out = {}; for (const k of Object.keys(v)) { if (/^(token|api|lt|linkToken|nonce)$/.test(k)) continue; out[k] = redactDeep(v[k]); } return out; }
  return v;
}
function deadRunFiles() {
  const d = runtime.dir();
  let names = [];
  try { names = fs.readdirSync(d).filter((n) => /^server-\d+-[a-z0-9]+\.json$/.test(n)); } catch (e) { return []; }
  const out = [];
  for (const n of names) {
    try {
      const f = path.join(d, n);
      if (!fs.lstatSync(f).isFile()) continue;
      const j = JSON.parse(fs.readFileSync(f, 'utf8'));
      if (runtime.pidState(j.pid) === 'dead') out.push(n);
    } catch (e) { /* unreadable: not ours to judge */ }
  }
  return out;
}
/* Every live server of this user: nonce health, and (when healthy) its pool and session ids. Never a token. */
async function sessions(o) {
  o = o || {};
  const dead = deadRunFiles();
  const list = runtime.list();
  const out = await Promise.all(list.map(async (j) => {
    let port = null; try { port = Number(new URL(j.api).port); } catch (e) { /* none */ }
    const row = { pid: j.pid, kind: j.kind || 'serve', port, root: j.root, design: j.design || undefined, studio: j.studio || 'local', started: j.started, url: remote.hideToken(j.url) || undefined, localUrl: remote.hideToken(j.localUrl) || undefined };
    row.healthy = await runtime.verify(j, { timeout: o.timeout || 1500 });
    if (row.healthy && o.details !== false) {
      try {
        const r = await new remote.RemoteService(j, { busyRetries: 0 }).sessions();
        const eng = r.engine || {};
        Object.assign(row, { pages: eng.pages, maxPages: eng.maxPages, busy: eng.busy, queue: eng.queue, queueMax: eng.queueMax, links: r.links, sessions: (r.sessions || []).slice(0, 20).map((s) => ({ id: s.id, last: s.last, calls: s.calls })) });
      } catch (e) { row.detail = e.code || 'error'; }
    }
    return row;
  }));
  return redactDeep({ ok: true, runDir: runtime.dir(), servers: out, dead: dead.length });
}
function prune(o) {
  o = o || {};
  const r = runtime.prune({ dryRun: !!o.dryRun });
  let models = null;
  try { models = store(o).prune({ dryRun: !!o.dryRun }); } catch (e) { models = { error: e.code || e.message }; }
  return { runFiles: r.runFiles, tmp: r.tmp, profiles: r.profiles, models };
}

/* ---------- doctor (local state only) ---------- */
function dirSecurity(d, custom) {
  const out = { path: d, custom: !!custom, exists: false, insideHome: runtime.inside(path.resolve(d), os.homedir()), warnings: [] };
  let st = null;
  try { st = fs.lstatSync(d); } catch (e) { return out; }
  out.exists = true;
  if (st.isSymbolicLink()) out.warnings.push(d + ' is a link: it is not used.');
  if (process.platform !== 'win32') {
    out.owner = st.uid; out.mode = '0' + (st.mode & 0o777).toString(8);
    if (process.getuid && st.uid !== process.getuid()) out.warnings.push(d + ' belongs to another user.');
    if (st.mode & 0o022) out.warnings.push(d + ' can be written by other users. Fix: chmod 700 ' + d);
  } else if (custom) {
    out.acl = 'custom';
    out.warnings.push('Custom folder on Windows: make sure only you can write to it. Fix: icacls "' + d + '" /inheritance:r /grant:r "%USERNAME%:(OI)(CI)F"');
  }
  if (!out.insideHome) out.warnings.push(d + ' is outside your home folder.');
  if (/(^|[\\/])(OneDrive[^\\/]*|Dropbox|iCloud ?Drive|Google ?Drive|Box)([\\/]|$)/i.test(d)) out.warnings.push(d + ' is in a synced folder.');
  return out;
}
async function doctor(o) {
  o = o || {};
  const s = store(o);
  if (o.prune) o.pruned = prune(o);
  let sec;
  try { sec = s.security(); } catch (e) { sec = { trusted: false, problems: [e.message], warnings: [] }; }
  const storeRep = {
    path: s.path(), trusted: !!sec.trusted, marker: !!sec.marker, insideHome: sec.insideHome, custom: !!sec.custom, owner: sec.owner, mode: sec.mode,
    used: sec.used, max: sec.max, problems: sec.problems || [], warnings: (sec.warnings || []).slice(), fixed: sec.fixed || []
  };
  if (sec.custom && process.platform === 'win32' && !storeRep.warnings.some((w) => /icacls|Windows/.test(w))) storeRep.warnings.push('Custom model store on Windows: check who can write to ' + storeRep.path + '.');
  let models = [];
  try { models = modelsList({ store: s, verify: !!o.verify }).models; } catch (e) { /* no catalogue */ }
  const runDir = runtime.dir();
  const runEnv = String(process.env.LE_RUNTIME_DIR || '').trim();
  const runRep = dirSecurity(runDir, !!runEnv && path.resolve(runEnv) === runDir);
  runtime.warnings().forEach((w) => runRep.warnings.push(w));
  const sess = await sessions({ timeout: o.timeout, details: o.details });
  let browser = null;
  try { const b = require('./browser-find').findBrowser(o.browser); browser = { found: true, name: b.name, path: b.path }; } catch (e) { browser = { found: false, message: e.message }; }
  const { defaultMaxPages } = require('./engine');
  let debris = {};
  try {
    const pd = runtime.sweepProfiles({ dryRun: true });
    let mp = { removed: [] };
    try { mp = s.prune({ dryRun: true }); } catch (e) { /* untrusted store: reported above */ }
    debris = { deadRunFiles: deadRunFiles().length, oldProfiles: pd.removed.length, staleLocks: mp.removed.filter((n) => /\.lock$/.test(n)).length, staleParts: mp.removed.filter((n) => /\.part$/.test(n)).length };
  } catch (e) { debris = { error: e.message }; }
  /* The on-demand asset store (heavy files the npm package leaves out). Local state only: nothing is fetched. */
  let assetsRep = null;
  try {
    const A = o.assetStore || require('./assets').get(require('./static-server').siteRoot());
    const sec = A.security();
    const rows = A.keys.size ? A.list({ verify: !!o.verify }) : [];
    assetsRep = { path: A.root, listed: A.keys.size, present: rows.filter((r) => r.present).length, listedBytes: rows.reduce((t, r) => t + r.bytes, 0),
      used: sec.used, max: sec.max, trusted: !!sec.trusted, offline: A.offline(), origin: A.origin, checkout: A.checkout || null,
      failed: rows.filter((r) => r.verified === false).length, problems: sec.problems || [], warnings: sec.warnings || [] };
  } catch (e) { assetsRep = { error: e.message }; }
  const links = sess.servers.filter((x) => x.kind === 'link' || x.url).map((x) => ({ pid: x.pid, design: x.design, studio: x.studio, url: x.url, localUrl: x.localUrl, healthy: x.healthy }));
  const warnings = [].concat(storeRep.problems, storeRep.warnings, runRep.warnings, browser.found ? [] : ['No browser found: ' + browser.message]);
  const rep = {
    ok: browser.found && storeRep.trusted,
    node: process.version, platform: process.platform + ' ' + process.arch,
    protocol: require('./serve').PROTOCOL,
    folderNote: require('./home').oldNote(storeRep.path, assetsRep && assetsRep.path, runDir) || undefined,
    store: storeRep, assets: assetsRep, runDir: runRep, models,
    sessions: sess.servers, links, debris,
    environment: { browser, ramGB: Math.round(os.totalmem() / (1 << 30) * 10) / 10, cpus: os.cpus().length, maxPages: defaultMaxPages(), LE_MAX_PAGES: process.env.LE_MAX_PAGES || null, LE_MODELS_MAX: process.env.LE_MODELS_MAX || null, studio: process.env.LE_STUDIO_URL ? 'LE_STUDIO_URL set' : 'local' },
    warnings
  };
  if (o.pruned) rep.pruned = o.pruned;
  return redactDeep(rep);
}

/* ---------- --studio ---------- */
/* The flag wins; LE_STUDIO_URL alone may only say local, hosted, https://agents.justedit.io or a loopback address: an
   https page of any other site must be named on the command line, never through the environment alone. */
function resolveStudio(flag, env) {
  const fromFlag = flag != null && flag !== true;
  if (flag === true) throw new LEError('usage', '--studio needs a value: local, hosted or an address.');
  const v = String(fromFlag ? flag : (env != null ? env : process.env.LE_STUDIO_URL || '')).trim();
  const st = require('./serve').studioOf(v); /* throws usage for http://example.com and other non-loopback http */
  if (!fromFlag && st.mode === 'url' && st.origin !== require('./serve').HOSTED_ORIGIN && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(st.origin)) {
    throw new LEError('usage', 'LE_STUDIO_URL names ' + st.origin + ': a studio on another site must be given with --studio on the command line.');
  }
  return v || 'local';
}

module.exports = { modelsList, resolveModels, pullPlan, modelsPull, modelsPrune, sessions, prune, doctor, resolveStudio, redactDeep, toolOf, RESEARCH_NOTE, TOOL_OF };
