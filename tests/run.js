/* Runs every tests/*.test.js, several at a time. Usage: node tests/run.js [name-filter ...]
 *
 *  - Work is shared between worker processes, each with its own site server and browser. Long files are split between
 *    workers, longest work first, using the times of earlier runs (tests/.timings.json, not committed).
 *  - A case that fails is run again by itself once everything else has finished. If it passes then, it was the load: it
 *    counts as passed and is listed as "passed alone". A real failure fails twice.
 *  - A worker whose browser or process dies is replaced, and its unfinished cases are run again.
 *
 * TEST_JOBS=N       number of workers (default: from the processor and the free memory). TEST_JOBS=1 is strictly serial:
 *                   no splitting and no second try.
 * TEST_RETRY=0      no second try.
 * TEST_CASE=text    only cases whose name contains the text.
 * TEST_TIMEOUT=ms   per-case limit (default 90 s, doubled while several workers share the machine).
 * TEST_VERBOSE=1    keeps the whole error message.
 *
 * Conventions (additive):
 *  - A case whose name starts with "KNOWN-BUG:" is run and reported as "known" when it fails; it does not fail the run.
 *    If it starts passing, the runner says so (remove the prefix then). Use it for confirmed product bugs.
 *  - A case that prints "skip: ..." (the model-file cases do, when the files are not on disk) is reported as "skip" and
 *    counted apart in the summary. LE_REQUIRE_MODELS=1 turns every skip into a failure (for a run that must exercise them).
 *  - Cases of one file may run in different processes, so a case must not need another case to have run before it.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { fork } = require('child_process');

const KNOWN = 'KNOWN-BUG:';
const GUESS = 5000;        /* ms for a case never timed before */
const SPLIT = 45000;       /* a file is split into parts of about this many ms */
const label = (f) => f.replace('.test.js', '');
const caseTimeout = (shared) => Number(process.env.TEST_TIMEOUT || (shared ? 180000 : 90000));

if (process.argv[2] === '--worker') worker(); else main();

/* ---------- worker: lists the cases of a file, or runs some of them ---------- */
function worker() {
  const h = require('./lib/harness');
  const { AsyncLocalStorage } = require('async_hooks');
  /* which case printed a skip line: each case runs in its own async context */
  const caseCtx = new AsyncLocalStorage();
  const log0 = console.log;
  console.log = function () {
    const s = caseCtx.getStore();
    if (s && /^\s*skip: /.test(String(arguments[0] || ''))) s.skipped = String(arguments[0]).trim();
    return log0.apply(console, arguments);
  };
  const site = h.serve();
  const send = (m) => new Promise((r) => process.send(m, () => r()));
  /* A rejection nobody waits for belongs to a case that already timed out: it must not end the worker. */
  process.on('unhandledRejection', (e) => { if (process.env.TEST_VERBOSE) console.error('late: ' + String((e && e.message) || e).split('\n')[0]); });

  async function runCase(fn, name, ctx, limit) {
    const t0 = Date.now(), known = name.indexOf(KNOWN) === 0, store = { skipped: null };
    let timer;
    try {
      await caseCtx.run(store, () => Promise.race([
        fn(ctx),
        new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('Timed out after ' + Math.round(limit / 1000) + 's')), limit); })
      ]));
      if (store.skipped && process.env.LE_REQUIRE_MODELS) throw new Error('Skipped while LE_REQUIRE_MODELS is set: ' + store.skipped);
      return { status: store.skipped ? 'skip' : 'ok', msg: store.skipped, ms: Date.now() - t0, known };
    } catch (err) {
      /* TEST_VERBOSE=1 keeps the whole message (Playwright names the locator it waited for on later lines). */
      const m = String((err && err.message) || err).split('\n');
      return { status: known ? 'known' : 'fail', msg: process.env.TEST_VERBOSE ? m.slice(0, 12).join('\n       ') : m[0], ms: Date.now() - t0, known };
    } finally { clearTimeout(timer); }
  }

  process.on('message', async (job) => {
    if (job.list) {
      const out = {};
      for (const f of job.list) { try { out[f] = { names: Object.keys(require(path.join(__dirname, f))) }; } catch (err) { out[f] = { error: String(err.message).split('\n')[0] }; } }
      return send({ listed: out });
    }
    let browser = null;
    try {
      const { base } = await site;
      const cases = require(path.join(__dirname, job.file));
      for (const name of job.names) {
        if (!browser || !browser.isConnected()) browser = await h.chromium.launch();
        await send({ start: name });
        const r = await runCase(cases[name], name, { browser, base, h }, job.limit);
        for (const c of browser.contexts()) await c.close().catch(() => {});
        await send({ result: Object.assign(r, { file: job.file, name }) });
      }
    } catch (err) {
      await send({ broken: String((err && err.message) || err).split('\n')[0] });
    }
    if (browser) await browser.close().catch(() => {});
    send({ idle: true });
  });
  process.on('disconnect', () => process.exit(0));
}

/* ---------- main: plans the parts, hands them out, reports ---------- */
function readTimes(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return {}; } }

/* Windows and Linux report memory that is free right now; macOS counts its file cache as used, so it is not asked there. */
const freeGB = () => (process.platform === 'darwin' ? os.totalmem() / 2 : os.freemem()) / 1073741824;
function defaultJobs() {
  const cpu = Math.floor(os.cpus().length / 2);
  return Math.max(1, Math.min(8, cpu, Math.floor((freeGB() - 1) / 0.6)));
}

/* Cuts a file's cases, in order, into parts of about SPLIT ms. */
function partsOf(file, names, ms) {
  const parts = [];
  let cur = null;
  for (const n of names) {
    const t = ms(file, n);
    if (!cur || cur.ms + t > SPLIT * 1.2) parts.push(cur = { file, names: [], ms: 0 });
    cur.names.push(n); cur.ms += t;
  }
  return parts;
}

async function main() {
  const t0 = Date.now();
  const filters = process.argv.slice(2).filter(Boolean);
  const only = process.env.TEST_CASE || '';
  const timesFile = path.join(__dirname, '.timings.json');
  const times = readTimes(timesFile);
  const ms = (f, n) => (times[label(f)] && times[label(f)][n]) || GUESS;
  const files = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js') && (!filters.length ||
    filters.some((x) => (/\.test\.js$/.test(x) ? f === x : f.indexOf(x) >= 0)))).sort();
  const total = { pass: 0, known: 0, fail: 0, skip: 0 }, fixed = [], alone = [], failures = [], second = [];
  let left = 0;

  const line = (r) => {
    const id = label(r.file) + ' › ' + r.name;
    if (r.status === 'ok') return '  ok   ' + id + ' (' + r.ms + 'ms)' + (r.known ? '   <- known bug now passes: remove the KNOWN-BUG prefix' : '');
    return '  ' + { skip: 'skip', known: 'known', fail: 'FAIL' }[r.status] + ' ' + id + '\n       ' + r.msg;
  };
  let retry = false;
  const record = (r) => {
    left--;
    if (r.status === 'ok') { const k = label(r.file); (times[k] = times[k] || {})[r.name] = r.ms; }
    if (r.status === 'fail' && retry) {
      second.push(r); left++;
      console.log('  again ' + label(r.file) + ' › ' + r.name + '\n       ' + r.msg);
      return;
    }
    if (r.status === 'ok') { total.pass++; if (r.known) fixed.push(label(r.file) + ' › ' + r.name); }
    else if (r.status === 'fail') { total.fail++; failures.push(line(r)); }
    else total[r.status]++;
    console.log(line(r));
  };

  /* One worker process and what it is doing. A dead or stuck worker is replaced by the next call. */
  function start() { return fork(__filename, ['--worker'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }); }
  function runPart(w, part, limit) {
    return new Promise((resolve) => {
      if (!w.proc) w.proc = start();
      const p = w.proc, todo = part.names.slice();
      let guard = null, over = false;
      const done = (dead, why) => {
        if (over) return;
        over = true; clearTimeout(guard);
        p.removeAllListeners();
        if (dead) { p.on('error', () => {}); p.kill(); w.proc = null; }
        /* the case that was running takes the blame, the rest go back in the queue */
        if (todo.length && why) record({ status: 'fail', file: part.file, name: todo.shift(), msg: why, ms: 0 });
        resolve(todo.length ? { file: part.file, names: todo, ms: 0 } : null);
      };
      const watch = () => { clearTimeout(guard); guard = setTimeout(() => done(true, 'The test process stopped answering'), limit + 60000); };
      p.on('message', (m) => {
        watch();
        if (m.result) { todo.shift(); record(m.result); }
        else if (m.broken) done(true, 'The browser or the test file failed: ' + m.broken);
        else if (m.idle) done(false);
      });
      p.on('error', (e) => done(true, 'The test process failed: ' + e.message));
      p.on('exit', (code) => done(true, 'The test process ended (' + code + ')'));
      watch();
      p.send({ file: part.file, names: part.names, limit });
    });
  }

  /* what there is to run */
  const listed = await new Promise((resolve, reject) => {
    const p = start();
    p.on('message', (m) => { if (m.listed) { resolve(m.listed); p.disconnect(); } });
    p.on('exit', (code) => reject(new Error('Could not read the test files (' + code + ')')));
    p.send({ list: files });
  });
  const work = [];
  for (const f of files) {
    if (listed[f].error) { left++; record({ status: 'fail', file: f, name: '(file failed to load)', msg: listed[f].error, ms: 0 }); continue; }
    const names = listed[f].names.filter((n) => !only || n.indexOf(only) >= 0);
    if (names.length) work.push({ file: f, names });
    left += names.length;
  }
  const count = left;
  const jobs = Math.min(Math.max(1, Math.floor(Number(process.env.TEST_JOBS)) || defaultJobs()), Math.max(1, count));
  const serial = jobs === 1;
  retry = !serial && process.env.TEST_RETRY !== '0';
  const queue = serial ? work : [].concat(...work.map((p) => partsOf(p.file, p.names, ms))).sort((a, b) => b.ms - a.ms);
  if (!serial) console.log(count + ' cases in ' + work.length + ' files, ' + jobs + ' at a time');

  const pool = Array.from({ length: jobs }, () => ({ proc: null }));
  let busy = 0;
  const progress = serial ? null : setInterval(() => console.log('  ... ' + (count - left) + ' of ' + count + ' done, ' + second.length + ' to run again, ' + Math.round((Date.now() - t0) / 60000) + ' min'), 60000);
  await Promise.all(pool.map(async (w) => {
    while (queue.length) {
      /* short of memory: let the others finish first, so the machine does not start swapping */
      if (busy > 0 && freeGB() < 0.7) { await new Promise((r) => setTimeout(r, 1000)); continue; }
      busy++;
      const rest = await runPart(w, queue.shift(), caseTimeout(!serial));
      busy--;
      if (rest) queue.unshift(rest);
    }
  }));
  clearInterval(progress);

  if (second.length) {
    retry = false;
    console.log('\nAgain, one at a time: ' + second.length);
    for (const r of second) {
      const before = total.pass;
      await runPart(pool[0], { file: r.file, names: [r.name] }, caseTimeout(false));
      if (total.pass > before) alone.push(label(r.file) + ' › ' + r.name + '\n       ' + r.msg);
    }
  }
  pool.forEach((w) => { if (w.proc) { w.proc.removeAllListeners(); w.proc.disconnect(); } });
  try { fs.writeFileSync(timesFile, JSON.stringify(times)); } catch (e) { /* only a hint for the next run */ }

  if (alone.length) console.log('\nPassed alone, failed while other tests ran:\n  ' + alone.join('\n  '));
  if (failures.length && count > 20) console.log('\nFailed:\n' + failures.join('\n'));
  console.log('\n' + total.pass + ' passed, ' + total.known + ' known, ' + total.fail + ' failed' + (total.skip ? ', ' + total.skip + ' skipped (model files not on disk; LE_REQUIRE_MODELS=1 makes them fail)' : '') + '  (' + Math.round((Date.now() - t0) / 1000) + 's)');
  if (fixed.length) console.log('Known bugs that now pass: ' + fixed.join('; '));
  process.exit(total.fail ? 1 : 0);
}
