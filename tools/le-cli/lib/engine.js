'use strict';
/* The engine host: a headless Chromium running the real JustEdit studio, kept warm, spoken to over the
   Chrome DevTools Protocol. One page per open design. The page is sealed: every request that does not go to our own
   127.0.0.1 origin is refused (Fetch interception, plus a dead proxy for anything that slips past it), unless the
   caller allowed that host. The browser and its throwaway profile are removed on close, on exit and on signals. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { findBrowser, findBrowsers } = require('./browser-find');
const { pipeTransport, wsTransport } = require('./cdp');
const staticServer = require('./static-server');

const ADAPTER = fs.readFileSync(path.join(__dirname, 'page-adapter.js'), 'utf8');

/* Pool sizing. Many agents (30-50) may share one engine: pages are the expensive part (one studio each), so the pool is
   sized from RAM and everything beyond it waits in a FIFO queue instead of failing. LE_MAX_PAGES overrides. */
function defaultMaxPages(totalmem) {
  const env = Number(process.env.LE_MAX_PAGES);
  if (Number.isInteger(env) && env > 0) return Math.min(env, 64);
  const gb = (totalmem != null ? totalmem : os.totalmem()) / (1 << 30);
  if (gb <= 8.5) return 4;
  return Math.max(8, Math.min(16, Math.floor(gb / 4)));
}
const envInt = (name, dflt, lo, hi) => { const n = Number(process.env[name]); return Number.isFinite(n) && n >= lo ? Math.min(Math.floor(n), hi) : dflt; };
const RENDER_FNS = new Set(['render', 'pixelDiff']);
function busyError(message, retryAfter) {
  const e = new Error(message);
  e.code = 'busy';
  e.retryAfter = Math.max(1, Math.min(120, Math.ceil(retryAfter || 1)));
  return e;
}
const live = new Set();

function cleanupSync() {
  for (const e of live) e._killSync();
}
let hooked = false;
function hookProcess() {
  if (hooked) return;
  hooked = true;
  process.on('exit', cleanupSync);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(sig, () => {
      cleanupSync();
      /* Re-raise the default behaviour unless someone else is listening (serve and mcp install their own handlers). */
      if (process.listenerCount(sig) <= 1) process.exit(sig === 'SIGINT' ? 130 : 143);
    });
  }
}

class Engine {
  /* opts: { browser, transport: 'pipe'|'port', allowHosts: [], verbose, timeout } */
  constructor(opts) {
    this.opts = Object.assign({ transport: 'pipe', allowHosts: [], timeout: 60000 }, opts || {});
    this.pages = new Map();
    this.blocked = [];
    this.console = [];
    this.child = null;
    this.cdp = null;
    this.server = null;
    this.profile = null;
    this.starting = null;
    this.restarts = 0;
    this.timings = {};
    this.maxPages = this.opts.maxPages || defaultMaxPages();
    this.queueMax = this.opts.queueMax || envInt('LE_QUEUE_MAX', 256, 1, 100000);
    this.queueWaitMs = this.opts.queueWaitMs || envInt('LE_QUEUE_WAIT_MS', 300000, 100, 3600000);
    this.renderMax = this.opts.renderMax || envInt('LE_RENDER_MAX', 2, 1, 2);
    this.waiters = []; /* FIFO of { resolve, reject, timer } waiting for a free page slot */
    this.rendering = 0;
    this.renderWaiters = [];
    this.counters = { calls: 0, queued: 0, busy: 0, opened: 0, evicted: 0, totalMs: 0 };
    this.models = this.opts.models || null;
    this.wants = new Map(); /* key -> operations queued for it by the caller (eviction hint) */
  }
  want(key, d) { const n = (this.wants.get(key) || 0) + d; if (n > 0) this.wants.set(key, n); else this.wants.delete(key); }

  /* ---------- pool ---------- */
  /* Average time of one call, for an honest Retry-After (seconds before a slot is likely free). */
  _avgMs() { return this.counters.calls ? this.counters.totalMs / this.counters.calls : 2000; }
  retryAfter() { return Math.max(1, Math.ceil((this._avgMs() * (this.waiters.length + 1)) / this.maxPages / 1000)); }
  stats() {
    const pages = [...this.pages.values()];
    return {
      maxPages: this.maxPages, pages: pages.length, busy: pages.filter((p) => p.busy > 0).length, queue: this.waiters.length, queueMax: this.queueMax,
      rendering: this.rendering, renderMax: this.renderMax, renderQueue: this.renderWaiters.length,
      calls: this.counters.calls, queued: this.counters.queued, rejectedBusy: this.counters.busy, opened: this.counters.opened, evicted: this.counters.evicted,
      avgMs: Math.round(this._avgMs()), retryAfter: this.retryAfter()
    };
  }
  _wake() {
    const w = this.waiters.shift();
    if (!w) return;
    clearTimeout(w.timer);
    w.resolve();
  }
  _waitSlot() {
    if (this.waiters.length >= this.queueMax) {
      this.counters.busy++;
      const ra = this.retryAfter();
      return Promise.reject(busyError('The engine is busy (' + this.waiters.length + ' requests waiting). Retry in ' + ra + ' s.', ra));
    }
    this.counters.queued++;
    return new Promise((resolve, reject) => {
      const w = { resolve, reject };
      w.timer = setTimeout(() => {
        const i = this.waiters.indexOf(w);
        if (i >= 0) this.waiters.splice(i, 1);
        this.counters.busy++;
        const ra = this.retryAfter();
        reject(busyError('The engine stayed busy for ' + Math.round(this.queueWaitMs / 1000) + ' s. Retry in ' + ra + ' s.', ra));
      }, this.queueWaitMs);
      if (w.timer.unref) w.timer.unref();
      this.waiters.push(w);
    });
  }
  /* The least recently used page nobody is using, closed to make room. -> true when a slot was freed. */
  _evictIdle() {
    /* Prefer a page no queued operation is about to use (want), then the least recently used. */
    let best = null;
    const score = (p) => (this.wants.get(p.key) ? 1 : 0);
    for (const p of this.pages.values()) if (p.busy === 0 && (!best || score(p) < score(best) || (score(p) === score(best) && p.used < best.used))) best = p;
    if (!best) return false;
    this.counters.evicted++;
    this.closePage(best.key, true).catch(() => {});
    return true;
  }
  /* A page for key with its busy count raised: it is never evicted until _release. Waits (FIFO) when every page is busy. */
  async _acquire(key) {
    let woken = false;
    for (;;) {
      await this.start();
      const have = this.pages.get(key);
      if (have && !have.closed) {
        have.busy++;
        have.used = Date.now();
        try { await have.ready; } catch (e) { this._release(have); throw e; }
        if (have.closed) { this._release(have); continue; }
        if (woken && this.waiters.length) this._wakeIfFree();
        return have;
      }
      /* Newcomers queue behind earlier waiters, so a burst is served in order. */
      if ((woken || !this.waiters.length) && (this.pages.size < this.maxPages || this._evictIdle())) {
        const pg = { key, used: Date.now(), closed: false, busy: 1, lock: Promise.resolve(), gen: (this._gen = (this._gen || 0) + 1) };
        pg.ready = this._openPage(pg);
        this.pages.set(key, pg);
        this.counters.opened++;
        try { await pg.ready; } catch (e) { if (this.pages.get(key) === pg) this.pages.delete(key); pg.closed = true; this._release(pg); throw e; }
        return pg;
      }
      await this._waitSlot();
      woken = true;
    }
  }
  /* A woken waiter that found its page already open did not use the free slot: pass it on. */
  _wakeIfFree() {
    if (this.pages.size < this.maxPages || [...this.pages.values()].some((p) => p.busy === 0)) this._wake();
  }
  _release(pg) {
    pg.busy = Math.max(0, pg.busy - 1);
    pg.used = Date.now();
    if (pg.busy === 0 && this.waiters.length) this._wake();
  }
  /* hold(key, fn): keeps key's page (opening it if needed) for the whole of fn, so a design loaded by one call is still
     there for the next. Calls inside fn on the same key run as usual (one at a time). */
  async hold(key, fn) {
    const pg = await this._acquire(key || 'default');
    try { return await fn(pg); } finally { this._release(pg); }
  }
  /* One call at a time per page: each CDP evaluate waits for the previous one on that page. */
  _exclusive(pg, fn) {
    const run = pg.lock.then(fn);
    pg.lock = run.then(() => {}, () => {});
    return run;
  }
  async _renderSlot() {
    if (this.rendering < this.renderMax) { this.rendering++; return; }
    await new Promise((r) => this.renderWaiters.push(r));
    this.rendering++;
  }
  _renderDone() {
    this.rendering--;
    const next = this.renderWaiters.shift();
    if (next) next();
  }

  log(...a) { if (this.opts.verbose) process.stderr.write('[engine] ' + a.join(' ') + '\n'); }

  async start() {
    if (this.cdp && !this.cdp.closed) return this;
    if (this.starting) return this.starting;
    this.starting = this._start().finally(() => { this.starting = null; });
    return this.starting;
  }

  async _start() {
    const t0 = Date.now();
    hookProcess();
    /* A previous browser that died: make sure it and its profile are gone before starting again. */
    if (this.child || this.profile) { this._killSync(true); this.pages.clear(); }
    live.add(this);
    this.browser = findBrowser(this.opts.browser);
    /* Models: a verified file in the shared store answers the studio's own "this site" request for that key, so every
       page and every engine reads one copy and no network is needed. Anything else falls through to the site files. */
    if (!this.server) {
      this.server = await staticServer.start({ prefix: true, swNoop: true, handler: (req, res, url) => (this._modelHandler ? this._modelHandler(req, res, url) : false) });
      if (this.models && typeof this.models.serveHandler === 'function') {
        try { this._modelHandler = this.models.serveHandler(this.server.prefix, { fallthrough: true }); } catch (e) { this.log('model store unavailable: ' + e.message); }
      }
    }
    /* Chrome puts its singleton socket in TMPDIR and gives up when that path is long (> ~100 bytes): keep it short,
       and point the browser's TMPDIR into the profile so everything it writes goes when the profile goes. */
    let base = os.tmpdir();
    if (process.platform !== 'win32' && base.length > 60) base = '/tmp';
    this.profile = fs.mkdtempSync(path.join(base, 'localeditor-engine-'));
    const transport = this.opts.transport === 'port' ? 'port' : 'pipe';
    const allow = (this.opts.allowHosts || []).filter((h) => /^[a-z0-9.-]+(:\d+)?$/i.test(h));
    const args = [
      '--headless=new', '--user-data-dir=' + this.profile,
      transport === 'pipe' ? '--remote-debugging-pipe' : '--remote-debugging-port=0',
      '--remote-debugging-address=127.0.0.1',
      '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--disable-sync',
      '--disable-component-update', '--disable-default-apps', '--disable-domain-reliability', '--disable-client-side-phishing-detection',
      '--disable-breakpad', '--metrics-recording-only', '--mute-audio', '--password-store=basic', '--use-mock-keychain',
      '--disable-features=Translate,MediaRouter,OptimizationHints,InterestFeedContentSuggestions,AutofillServerCommunication,CertificateTransparencyComponentUpdater',
      '--hide-scrollbars', '--force-color-profile=srgb', '--font-render-hinting=none', '--disk-cache-size=1', '--media-cache-size=1',
      /* Anything not on 127.0.0.1 goes to a proxy that does not exist: a second seal behind request interception. */
      '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=' + (allow.length ? allow.join(';') : '127.0.0.1'),
      '--window-size=1280,900', 'about:blank'
    ];
    if (process.platform === 'linux') {
      args.push('--disable-dev-shm-usage');
      if (typeof process.getuid === 'function' && process.getuid() === 0) args.push('--no-sandbox');
    }
    const stdio = transport === 'pipe' ? ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] : ['ignore', 'ignore', 'pipe'];
    this.log('launch', this.browser.path, transport);
    const childEnv = Object.assign({}, process.env, process.platform === 'win32' ? { TEMP: this.profile, TMP: this.profile } : { TMPDIR: this.profile });
    /* A browser that cannot be started at all (Windows: "spawn UNKNOWN" from a broken install) is skipped for the next
       one found, unless the caller named it. */
    let child = null, firstErr = null;
    const tried = [];
    for (const b of [this.browser].concat(findBrowsers(this.opts.browser).filter((x) => x.path !== this.browser.path))) {
      try { child = spawn(b.path, args, { stdio, env: childEnv, detached: process.platform !== 'win32', windowsHide: true }); this.browser = b; break; } catch (e) {
        tried.push(b.path + ' (' + (e.code || e.message) + ')');
        if (!firstErr) firstErr = e;
        if (b.source === '--browser' || b.source === 'LE_BROWSER') break;
      }
    }
    if (!child) {
      this._killSync(true);
      const e = new Error('The browser could not be started: ' + tried.join('; ') + '. Install Chrome or Edge, or point at a working one with --browser (or LE_BROWSER).');
      e.code = 'no-browser';
      throw e;
    }
    if (tried.length) this.log('skipped', tried.join('; '));
    this.child = child;
    let stderr = '';
    child.stderr.on('data', (d) => { if (stderr.length < 20000) stderr += d.toString(); });
    child.on('exit', (code, sig) => {
      this.log('browser exited', code, sig);
      if (this.child === child) { this.child = null; this.pages.clear(); }
    });
    child.on('error', () => {});
    try {
      if (transport === 'pipe') this.cdp = pipeTransport(child);
      else {
        const ws = await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('The browser did not start within 30 s.\n' + stderr.slice(-2000))), 30000);
          const on = () => { const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(stderr); if (m) { clearTimeout(timer); child.stderr.off('data', on); resolve(m[1]); } };
          child.stderr.on('data', on);
          child.on('exit', () => { clearTimeout(timer); reject(new Error('The browser exited during start.\n' + stderr.slice(-2000))); });
        });
        if (!/^ws:\/\/127\.0\.0\.1:\d+\//.test(ws)) throw new Error('The browser offered a debugging address that is not 127.0.0.1.');
        this.cdp = await wsTransport(ws);
      }
      this.cdp.on('close', () => { this.pages.clear(); });
      this.cdp.on('Fetch.requestPaused', (p, sid) => this._onRequest(p, sid));
      this.cdp.on('Target.attachedToTarget', (p, sid) => this._onAttached(p, sid));
      this.cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' && this.console.length < 200) this.console.push((p.args || []).map((a) => a.value || a.description || '').join(' ').slice(0, 400)); });
      this.cdp.on('Runtime.exceptionThrown', (p) => { if (this.console.length < 200) this.console.push('exception: ' + ((p.exceptionDetails && (p.exceptionDetails.exception && p.exceptionDetails.exception.description || p.exceptionDetails.text)) || '').slice(0, 400)); });
      const v = await this.cdp.send('Browser.getVersion', {}, null, 30000).catch((e) => { throw new Error('The browser did not answer: ' + e.message + '\n' + (stderr.length > 2400 ? stderr.slice(0, 1200) + '\n…\n' + stderr.slice(-1200) : stderr)); });
      this.version = v;
    } catch (e) {
      this._killSync();
      throw e;
    }
    this.timings.launch = Date.now() - t0;
    this.log('ready', this.version.product, this.timings.launch + 'ms');
    return this;
  }

  _allowed(url) {
    if (url.startsWith('data:') || url.startsWith('blob:') || url === 'about:blank') return true;
    let u;
    try { u = new URL(url); } catch (e) { return false; }
    if (u.origin === this.server.origin && (u.pathname === this.server.prefix || u.pathname.startsWith(this.server.prefix + '/'))) return true;
    if (u.protocol === 'https:' && (this.opts.allowHosts || []).includes(u.host)) return true;
    return false;
  }
  /* What a person's studio fetches for its own screens and that an engine never uses: help texts, the start screen's
     stock photos and template list, download sizes. Refused at once, so a cold page is ready sooner and a warm one stays quiet. */
  _skippable(url) {
    if (process.env.LE_ENGINE_FULL) return false;
    const u = url.slice(url.indexOf('/', 8));
    return /\/assets\/data\/help\/|\/assets\/data\/stock-local\.json|\/assets\/photos\/stock\/|\/assets\/data\/templates\/gallery\/index\.json|\/assets\/data\/packs\.json/.test(u);
  }
  _onRequest(p, sid) {
    const url = p.request && p.request.url || '';
    if (this._allowed(url) && this._skippable(url)) { this.cdp.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }, sid).catch(() => {}); return; }
    if (this._allowed(url)) {
      this.cdp.send('Fetch.continueRequest', { requestId: p.requestId }, sid).catch(() => {});
    } else {
      let host = '';
      try { host = new URL(url).host; } catch (e) {}
      if (this.blocked.length < 500) this.blocked.push({ url: url.slice(0, 300), host, at: new Date().toISOString() });
      this.cdp.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }, sid).catch(() => {});
    }
  }
  /* Workers and iframes of a page: seal them too, then let them run. */
  async _onAttached(p, parentSid) {
    const sid = p.sessionId;
    try {
      await this.cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }, sid).catch(() => {});
      await this.cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, sid).catch(() => {});
    } finally {
      this.cdp.send('Runtime.runIfWaitingForDebugger', {}, sid).catch(() => {});
    }
  }

  /* A warm page for a key (usually a design file path). The studio is opened headless and the adapter installed. */
  async page(key) {
    const pg = await this._acquire(key || 'default');
    this._release(pg);
    return pg;
  }

  async _openPage(pg) {
    const t0 = Date.now();
    const cdp = this.cdp;
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    pg.targetId = targetId; pg.sessionId = sessionId;
    const s = (m, p, t) => cdp.send(m, p, sessionId, t);
    await s('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    await s('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
    await s('Page.enable');
    await s('Runtime.enable');
    await s('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false }).catch(() => {});
    /* LE_LOAD_NO_WARM: no warm-up of panels a person might open next (an engine has no person; it would compete with the work). */
    const pre = 'window.LE_AGENT_HEADLESS = true; window.LE_LOAD_NO_WARM = true;' + (this.opts.adapter === 'fallback' ? 'window.LE_CLI_ADAPTER = "fallback";' : '') +
      'try { localStorage.setItem("le-theme", "light"); } catch (e) {}';
    await s('Page.addScriptToEvaluateOnNewDocument', { source: pre });
    const nav = await s('Page.navigate', { url: this.server.base + '/studio/?agent=headless' });
    if (nav.errorText) throw new Error('The studio did not open: ' + nav.errorText);
    /* Ready as soon as the engine's modules are there, usually long before the load event (which also waits for the
       studio's own pictures and fonts: seconds on a busy machine). */
    const deadline = Date.now() + 45000;
    for (;;) {
      const r = await s('Runtime.evaluate', { expression: '!!(window.LE && window.LE.design && window.LE.Scene && window.LE.link && window.LE.project && window.LEStudio && window.LEStudio.scene)', returnByValue: true });
      if (r.result && r.result.value === true) break;
      if (Date.now() > deadline) throw new Error('The editor did not become ready in the headless browser.');
      await new Promise((r2) => setTimeout(r2, 40));
    }
    const inst = await s('Runtime.evaluate', { expression: ADAPTER + '\n;true', returnByValue: true });
    if (inst.exceptionDetails) throw new Error('The engine adapter failed to install: ' + (inst.exceptionDetails.exception && inst.exceptionDetails.exception.description || inst.exceptionDetails.text));
    this.timings.page = Date.now() - t0;
    pg.call = (fn, arg, timeout) => this._call(pg, fn, arg, timeout);
    return pg;
  }

  async _call(pg, fn, arg, timeout) {
    return this._exclusive(pg, async () => {
      const render = RENDER_FNS.has(fn);
      if (render) await this._renderSlot();
      const t0 = Date.now();
      try { return await this._call1(pg, fn, arg, timeout); } finally {
        if (render) this._renderDone();
        this.counters.calls++;
        this.counters.totalMs += Date.now() - t0;
      }
    });
  }
  async _call1(pg, fn, arg, timeout) {
    if (pg.closed || !this.cdp || this.cdp.closed) throw Object.assign(new Error('The engine page is closed.'), { code: 'interrupted' });
    const expr = 'window.__lecli.' + fn + '(' + JSON.stringify(arg === undefined ? {} : arg) + ')';
    const r = await this.cdp.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, pg.sessionId, timeout || this.opts.timeout);
    if (r.exceptionDetails) {
      const d = r.exceptionDetails;
      throw new Error('Engine error: ' + ((d.exception && d.exception.description) || d.text || 'unknown').slice(0, 600));
    }
    return r.result ? r.result.value : undefined;
  }

  /* Evaluate arbitrary code in a page (tests and doctor only). */
  async evaluate(key, expression) {
    return this.hold(key, (pg) => this._exclusive(pg, async () => {
      const r = await this.cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, pg.sessionId);
      if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
      return r.result && r.result.value;
    }));
  }

  /* call(key, fn, arg): runs an adapter function on the warm page for key; restarts the browser once if it died. */
  async call(key, fn, arg, timeout) {
    try {
      return await this.hold(key, (pg) => pg.call(fn, arg, timeout));
    } catch (e) {
      if (e.code !== 'busy' && ((this.cdp && this.cdp.closed) || !this.child)) {
        if (this.restarts++ > 3) throw e;
        this.log('browser died; restarting');
        await this._restart();
        const out = await this.hold(key, (pg) => pg.call(fn, arg, timeout));
        if (out && typeof out === 'object') out.restarted = true;
        return out;
      }
      throw e;
    }
  }
  has(key) { const p = this.pages.get(key); return !!(p && !p.closed); }
  /* Which page instance holds key: a design loaded into one page is not in a page opened for the same key later. */
  gen(key) { const p = this.pages.get(key); return p && !p.closed ? p.gen : undefined; }

  async _restart() {
    this._killSync(true);
    this.cdp = null;
    this.pages.clear();
    await this.start();
  }

  async closePage(key, evicting) {
    const pg = this.pages.get(key);
    if (!pg) return;
    this.pages.delete(key);
    pg.closed = true;
    if (!evicting && this.waiters.length) this._wake();
    if (pg.targetId && this.cdp && !this.cdp.closed) await this.cdp.send('Target.closeTarget', { targetId: pg.targetId }, null, 5000).catch(() => {});
  }

  _killSync(keepServer) {
    const child = this.child;
    this.child = null;
    if (child && child.exitCode == null) {
      try { if (process.platform !== 'win32') process.kill(-child.pid, 'SIGKILL'); else child.kill('SIGKILL'); } catch (e) { try { child.kill('SIGKILL'); } catch (e2) {} }
    }
    if (this.cdp && this.cdp.closeSocket) this.cdp.closeSocket();
    if (this.profile) {
      const dir = this.profile;
      this.profile = null;
      for (let i = 0; i < 5; i++) {
        try { fs.rmSync(dir, { recursive: true, force: true }); break; } catch (e) { const until = Date.now() + 100; while (Date.now() < until) { /* wait for the browser to let go */ } }
      }
    }
    if (!keepServer && this.server) { try { this.server.server.close(); if (this.server.server.closeAllConnections) this.server.server.closeAllConnections(); } catch (e) {} this.server = null; }
    if (!keepServer) live.delete(this);
  }

  async close() {
    const child = this.child;
    if (this.cdp && !this.cdp.closed && child) {
      await Promise.race([
        this.cdp.send('Browser.close', {}, null, 3000).catch(() => {}),
        new Promise((r) => setTimeout(r, 3000).unref())
      ]);
      await new Promise((r) => { if (!child || child.exitCode != null) return r(); const t = setTimeout(r, 2000); t.unref(); child.once('exit', () => { clearTimeout(t); r(); }); });
    }
    this._killSync();
  }
}

module.exports = { Engine, defaultMaxPages, busyError };
