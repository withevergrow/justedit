/* JustEdit stock photos. Keys stay in localStorage. Nothing here is logged. */
(function (global) {
  'use strict';

  var LE = global.LE = global.LE || {};
  var STORE = 'le-stock-keys';
  var MAX_FETCH = 12 * 1024 * 1024;
  var SKIP_BYTES = 1.5 * 1024 * 1024;
  var BIG_FILE = 4e6;
  var TOKEN_SKEW = 5 * 60 * 1000;
  var cooldown = {};
  var tokenFlight = null;
  var lastLimit = null;
  var quotas = {};
  var lastError = {};
  var UTM = 'utm_source=justedit&utm_medium=referral';
  var UNSPLASH_API = 'https://api.unsplash.com/';
  /* One request layer for every online search (Photos panel, See all, the large gallery, Elements vectors):
     - the same search (library, kind, page, page size, orientation, colour, words trimmed and lower-cased) is asked once:
       a second caller gets the request already in flight, or the answer kept here for CACHE_TTL;
     - each request has its own time limit (Openverse can take 9-20 s on a new word; a keyed library answers in about one);
     - a network failure, a time-out or a 5xx is tried once more after a short pause, unless the first try already took
       RETRY_BUDGET (a 4xx never is: the answer would be the same). */
  /* openverseAnon: Openverse without an account is slow on a new word (owner, 20 Nov 2026: allow it 45 s); with an account
     it is faster (25 s). ttl: 0 means each library's own maximum age (AGE) applies. */
  var TUNE = { openverse: 25000, openverseAnon: 45000, keyed: 8000, backoff: 700, budget: 15000, ttl: 0 };
  /* How long a search answer may be kept and shown again without asking (docs/research/STOCK-API-POLICIES-2026-11.md).
     Pixabay: "requests must be cached for 24 hours", and its image links are valid for 24 hours. The others state no
     limit; 24 hours keeps answers fresh and matches Pixabay. */
  var DAY_MS = 24 * 60 * 60 * 1000;
  var AGE = { pixabay: DAY_MS, pexels: DAY_MS, unsplash: DAY_MS, openverse: DAY_MS, iconify: DAY_MS };
  /* Openverse without an account (owner, 20 Nov 2026): 20 searches a minute and 200 a day; page_size at most 20. */
  var ANON = { minute: 20, day: 200, near: 30, perPage: 20 };
  var BUDGET_KEY = 'le-openverse-budget';
  var CACHE_MAX = 160;
  var cache = {};
  var cacheOrder = [];
  var flights = {};
  var flightAt = {};   /* when each request in flight started (a view that joins it late knows how long it has waited) */
  var lastOkAt = {};   /* when each library last answered (a late failure from an older search must not overwrite it) */

  function emptyKeys() {
    return {
      pixabay: '',
      pexels: '',
      unsplash: '',
      openverse: { clientId: '', clientSecret: '', token: '', tokenExp: 0, email: '' }
    };
  }

  function keys() {
    var raw = null;
    try { raw = JSON.parse(global.localStorage.getItem(STORE) || '{}'); } catch (e) { raw = null; }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyKeys();
    var ov = raw.openverse && typeof raw.openverse === 'object' ? raw.openverse : {};
    return {
      pixabay: typeof raw.pixabay === 'string' ? raw.pixabay : '',
      pexels: typeof raw.pexels === 'string' ? raw.pexels : '',
      unsplash: typeof raw.unsplash === 'string' ? raw.unsplash : '',
      openverse: {
        clientId: typeof ov.clientId === 'string' ? ov.clientId : '',
        clientSecret: typeof ov.clientSecret === 'string' ? ov.clientSecret : '',
        token: typeof ov.token === 'string' ? ov.token : '',
        tokenExp: Number(ov.tokenExp) || 0,
        email: typeof ov.email === 'string' ? ov.email : ''
      }
    };
  }

  function setKeys(partial, quiet) {
    var cur = keys();
    partial = partial || {};
    if (partial.pixabay != null) cur.pixabay = String(partial.pixabay);
    if (partial.pexels != null) cur.pexels = String(partial.pexels);
    if (partial.unsplash != null) cur.unsplash = String(partial.unsplash);
    if (partial.openverse && typeof partial.openverse === 'object') {
      var o = partial.openverse;
      if (o.clientId != null) cur.openverse.clientId = String(o.clientId);
      if (o.clientSecret != null) cur.openverse.clientSecret = String(o.clientSecret);
      if (o.token != null) cur.openverse.token = String(o.token);
      if (o.tokenExp != null) cur.openverse.tokenExp = Number(o.tokenExp) || 0;
      if (o.email != null) cur.openverse.email = String(o.email);
    }
    try {
      global.localStorage.setItem(STORE, JSON.stringify(cur));
    } catch (e2) {
      throw new Error('This browser blocked saving the stock keys.');
    }
    /* A new key may see other results (or none): forget what the old one found, and any error it had. */
    ['pixabay', 'pexels', 'unsplash'].forEach(function (id) { if (partial[id] != null) { dropCache(id); delete lastError[id]; } });
    /* Openverse connected: the rest the anonymous budget imposed is over. */
    if (partial.openverse && coolBy.openverse === 'budget' && !anonOpenverse()) { delete cooldown.openverse; delete coolBy.openverse; }
    /* (a token refresh is not news: only a key or a registration saved or removed) */
    var news = ['pixabay', 'pexels', 'unsplash'].some(function (id) { return partial[id] != null; }) || !!(partial.openverse && (partial.openverse.clientId != null || partial.openverse.clientSecret != null));
    if (news && !quiet) { try { global.dispatchEvent(new CustomEvent('le-stock-keys')); } catch (e3) {} }
    return keys();
  }

  var PROVIDER_META = {
    pixabay: {
      id: 'pixabay', name: 'Pixabay', needsKey: true, keyLabel: 'API key',
      keyHelpUrl: 'https://pixabay.com/api/docs/',
      keyHint: 'Free: sign in to Pixabay and copy the key shown in the API documentation.',
      creditText: 'Photos from Pixabay', creditUrl: 'https://pixabay.com/',
      termsUrl: 'https://pixabay.com/service/license-summary/',
      supports: { orientation: true, page: true, color: true, vector: true }
    },
    pexels: {
      id: 'pexels', name: 'Pexels', needsKey: true, keyLabel: 'API key',
      keyHelpUrl: 'https://www.pexels.com/api/new/',
      keyHint: 'Free: sign in to Pexels, request API access, and copy the key.',
      creditText: 'Photos provided by Pexels', creditUrl: 'https://www.pexels.com/',
      termsUrl: 'https://www.pexels.com/api/documentation/#guidelines',
      supports: { orientation: true, page: true, color: true },
      kindNote: 'Pexels has photos and videos only: no vectors or illustrations.'
    },
    openverse: {
      id: 'openverse', name: 'Openverse', needsKey: false, keyLabel: 'Client ID and secret (optional)',
      keyHelpUrl: 'https://api.openverse.org/v1/#tag/auth',
      keyHint: 'No key needed to search; register this device for a higher request limit.',
      creditText: 'Images from Openverse', creditUrl: 'https://openverse.org/',
      /* Openverse terms §4: an app using the API must say so, and that Openverse does not endorse it. */
      disclaimer: 'JustEdit uses the Openverse API but is not endorsed or certified by Openverse.',
      termsUrl: 'https://docs.openverse.org/terms_of_service.html',
      supports: { orientation: true, page: true, vector: true }
    },
    unsplash: {
      id: 'unsplash', name: 'Unsplash', needsKey: true, keyLabel: 'Access Key',
      keyHelpUrl: 'https://unsplash.com/oauth/applications',
      keyHint: 'Free: create an Unsplash developer app and paste its Access Key, never the Secret key.',
      creditText: 'Photos from Unsplash', creditUrl: 'https://unsplash.com/?' + UTM,
      termsUrl: 'https://unsplash.com/api-terms',
      supports: { orientation: true, page: true, color: true },
      kindNote: 'The Unsplash API searches photos only: no vectors or illustrations.'
    },
    /* Vectors only, no key (api.iconify.design). Open-source icon sets; only sets under a permissive licence are shown
       (ICON_LICENSES). Listed only by providers({ kind: 'vector' }) or providers({ kind: 'all' }), so photo searches,
       the photo settings and every caller that asks for providers() see the four photo libraries as before. */
    iconify: {
      id: 'iconify', name: 'Iconify', needsKey: false, keyLabel: '',
      keyHelpUrl: '',
      keyHint: 'No key needed.',
      creditText: 'Icons via Iconify', creditUrl: 'https://iconify.design/',
      termsUrl: 'https://iconify.design/docs/api/',
      supports: { orientation: false, page: true, vector: true, photo: false },
      kindNote: 'Open-source icon sets as editable SVG. Only sets under permissive licences (MIT, Apache, BSD, ISC, CC0, CC BY, OFL) are shown.'
    }
  };
  var PROVIDER_ORDER = ['pixabay', 'pexels', 'openverse', 'unsplash'];
  var VECTOR_ONLY = ['iconify'];
  var ICONIFY_API = 'https://api.iconify.design/';
  /* SPDX ids of the icon-set licences shown. No GPL, share-alike or non-commercial sets. */
  var ICON_LICENSES = { 'MIT': 1, 'Apache-2.0': 1, 'ISC': 1, 'BSD-2-Clause': 1, 'BSD-3-Clause': 1, 'CC0-1.0': 1, 'CC-BY-3.0': 1, 'CC-BY-4.0': 1, 'OFL-1.1': 1, 'Unlicense': 1 };
  var MAX_SVG = 1.5 * 1024 * 1024;

  function hasKeyFor(id) {
    var k = keys();
    if (id === 'openverse') return !!(k.openverse.clientId && k.openverse.clientSecret) || !!k.openverse.token;
    return !!rawKey(k[id]);
  }

  function statusFor(id) {
    var meta = PROVIDER_META[id];
    if (meta.needsKey && !hasKeyFor(id)) return 'needs-key';
    if (coolingLeft(id)) return 'rate-limited';
    if (lastError[id]) return 'error';
    return 'ok';
  }

  /* providers() lists the photo libraries. providers({ kind: 'vector' }) or ({ kind: 'all' }) adds the vector-only ones
     (Iconify); the caller still checks supports.vector for a vector search. */
  function providers(opts) {
    var k = opts && opts.kind;
    var ids = k === 'vector' || k === 'all' ? PROVIDER_ORDER.concat(VECTOR_ONLY) : PROVIDER_ORDER;
    return ids.map(function (id) {
      var m = PROVIDER_META[id];
      return {
        id: m.id,
        name: m.name,
        needsKey: m.needsKey,
        hasKey: hasKeyFor(id),
        keyLabel: m.keyLabel,
        keyHelpUrl: m.keyHelpUrl,
        keyHint: m.keyHint,
        creditText: m.creditText,
        creditUrl: m.creditUrl,
        disclaimer: m.disclaimer || '',
        termsUrl: m.termsUrl,
        maxAge: AGE[id],
        supports: { orientation: m.supports.orientation, page: m.supports.page, color: !!m.supports.color, vector: !!m.supports.vector, photo: m.supports.photo !== false },
        kindNote: m.kindNote || '',
        status: statusFor(id)
      };
    });
  }

  function quota(provider) {
    var q = quotas[provider];
    return q ? { limit: q.limit, remaining: q.remaining, at: q.at } : null;
  }

  function defaultMax() {
    var n = 1600;
    try {
      if (LE.perf && typeof LE.perf.previewMax === 'function') n = LE.perf.previewMax();
      else if (LE.perf && typeof LE.perf.level === 'function') {
        var level = LE.perf.level();
        if (level && typeof level === 'object' && isFinite(Number(level.previewMax))) n = Number(level.previewMax);
        else if (level === 'high') n = 2400;
        else if (level === 'mid') n = 1600;
        else if (level === 'low') n = 1000;
      }
    } catch (e) { n = 1600; }
    n = Number(n);
    if (!isFinite(n) || n < 64) n = 1600;
    return Math.round(n);
  }

  function clampInt(v, a, b, d) {
    v = parseInt(v, 10);
    if (!isFinite(v)) v = d;
    if (v < a) return a;
    if (v > b) return b;
    return v;
  }

  function rawKey(value) {
    var k = String(value || '').replace(/^\s+|\s+$/g, '');
    if (/^bearer\s+/i.test(k)) k = k.replace(/^bearer\s+/i, '');
    return k;
  }

  function fileBytes(n) {
    if (n == null || n === '') return 0;
    n = Number(n);
    if (!isFinite(n) || n <= 0) return 0;
    return n;
  }

  function coolingLeft(provider) {
    var until = cooldown[provider] || 0;
    if (until > Date.now()) return Math.ceil((until - Date.now()) / 1000);
    return 0;
  }

  function retryMs(header) {
    if (!header) return 60000;
    var n = Number(header);
    if (isFinite(n) && n >= 0) return Math.min(3600, n) * 1000;
    var t = Date.parse(header);
    if (isFinite(t)) return Math.max(1000, Math.min(3600000, t - Date.now()));
    return 60000;
  }

  function clearCredential(provider) {
    if (provider === 'pixabay') setKeys({ pixabay: '' }, true);
    else if (provider === 'pexels') setKeys({ pexels: '' }, true);
    else if (provider === 'unsplash') setKeys({ unsplash: '' }, true);
    else if (provider === 'openverse') setKeys({ openverse: { token: '', tokenExp: 0 } }, true);
  }

  function nameOf(provider) { return PROVIDER_META[provider] ? PROVIDER_META[provider].name : 'the photo library'; }

  function httpError(provider, status, headers) {
    var retryAfter = headers && headers.get ? headers.get('retry-after') : '';
    if (status === 401) {
      clearCredential(provider);
      var denied = new Error(provider === 'openverse'
        ? 'Openverse rejected the saved token. Try the search again.'
        : 'That key was rejected. Enter it again.');
      denied.status = 401;
      denied.provider = provider;
      denied.badKey = provider !== 'openverse';
      return denied;
    }
    if (status === 429) {
      var ms = retryMs(retryAfter);
      cooldown[provider] = Date.now() + ms;
      coolBy[provider] = 'server';
      var limited = new Error('Too many ' + nameOf(provider) + ' requests. Try again in ' + Math.ceil(ms / 1000) + 's.');
      limited.status = 429;
      limited.provider = provider;
      limited.retryAfter = Math.ceil(ms / 1000);
      return limited;
    }
    var err = new Error(status >= 400 && status < 500 ? nameOf(provider) + ' could not run this search.' : 'Could not reach ' + nameOf(provider) + '.');
    err.status = status || 0;
    err.provider = provider;
    return err;
  }

  function noteLimit(headers) {
    if (!headers || !headers.get) return lastLimit;
    var names = [
      'x-ratelimit-limit-anon_burst',
      'x-ratelimit-available-anon_burst',
      'x-ratelimit-limit-anon_sustained',
      'x-ratelimit-available-anon_sustained',
      'x-ratelimit-limit',
      'x-ratelimit-remaining',
      'x-ratelimit-available',
      'retry-after'
    ];
    var out = { at: Date.now() };
    var any = false;
    for (var i = 0; i < names.length; i++) {
      var v = headers.get(names[i]);
      if (v) { out[names[i]] = v; any = true; }
    }
    if (any) lastLimit = out;
    return lastLimit;
  }

  function noteQuota(provider, headers) {
    if (!provider || !headers || !headers.get) return;
    var rem = headers.get('x-ratelimit-remaining');
    var lim = headers.get('x-ratelimit-limit');
    var r = rem == null || rem === '' ? NaN : Number(rem);
    var l = lim == null || lim === '' ? NaN : Number(lim);
    if (!isFinite(r) && !isFinite(l)) return;
    quotas[provider] = {
      limit: isFinite(l) ? l : (quotas[provider] ? quotas[provider].limit : null),
      remaining: isFinite(r) ? r : null,
      at: Date.now()
    };
  }

  function readJson(res) {
    return res.text().then(function (text) {
      var data = null;
      if (text) {
        try { data = JSON.parse(text); } catch (e) { data = null; }
      }
      noteLimit(res.headers);
      /* text: the start of a plain-text answer (Pixabay explains a 400 in plain text). Never logged. */
      return { status: res.status, ok: res.ok, headers: res.headers, data: data, text: data ? '' : String(text || '').slice(0, 200) };
    });
  }

  function detailOf(data) {
    if (!data || typeof data !== 'object') return '';
    var d = data.msg || data.detail || data.message || '';
    if (Array.isArray(d)) d = d[0];
    if (typeof d !== 'string') return '';
    if (/client_secret|access_token|client_id/i.test(d)) return '';
    return d.slice(0, 280);
  }

  /* opts.timeout (ms): the request is aborted after it, body included. A failure to connect (offline, DNS, a CORS-less
     error page such as Openverse's gateway time-out) or a time-out rejects with { status: 0, network: true, timeout }. */
  function apiFetch(url, opts) {
    opts = opts || {};
    var ctrl = opts.timeout > 0 && typeof AbortController === 'function' ? new AbortController() : null;
    var timer = 0;
    var timedOut = false;
    if (ctrl) timer = setTimeout(function () { timedOut = true; try { ctrl.abort(); } catch (e) {} }, opts.timeout);
    var init = {
      method: opts.method || 'GET',
      headers: opts.headers || { Accept: 'application/json' },
      body: opts.body || null,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store'
    };
    if (ctrl) init.signal = ctrl.signal;
    return fetch(url, init).then(readJson).then(function (out) {
      clearTimeout(timer);
      noteQuota(opts.provider, out.headers);
      return out;
    }, function () {
      clearTimeout(timer);
      var who = nameOf(opts.provider);
      var err = new Error(timedOut ? who + ' took too long to answer.' : 'Could not reach ' + who + '.');
      err.status = 0;
      err.network = true;
      err.timeout = timedOut;
      err.provider = opts.provider || '';
      throw err;
    });
  }
  function timeoutFor(provider, anon) { return provider === 'openverse' ? (anon ? TUNE.openverseAnon : TUNE.openverse) : TUNE.keyed; }

  /* ---------- Openverse without an account: a budget kept on this device ----------
     20 searches a minute and 200 a day (localStorage le-openverse-budget: { day, n, recent: [ms] }). A search that would
     break it is never sent: the library rests until the minute (or the day) is over. Answers from the cache cost nothing. */
  var coolBy = {};
  function anonOpenverse() {
    var o = keys().openverse;
    return !(o.token && o.tokenExp && o.tokenExp - Date.now() > TOKEN_SKEW) && !(o.clientId && o.clientSecret);
  }
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function budgetRead() {
    var s = null;
    try { s = JSON.parse(global.localStorage.getItem(BUDGET_KEY) || 'null'); } catch (e) { s = null; }
    if (!s || typeof s !== 'object' || s.day !== today()) s = { day: today(), n: 0, recent: [] };
    var now = Date.now();
    s.n = Math.max(0, Number(s.n) || 0);
    s.recent = (Array.isArray(s.recent) ? s.recent : []).map(Number).filter(function (t) { return t > now - 60000 && t <= now + 1000; });
    return s;
  }
  function budgetWrite(s) {
    try { global.localStorage.setItem(BUDGET_KEY, JSON.stringify(s)); } catch (e) {}
    try { global.dispatchEvent(new CustomEvent('le-openverse-budget')); } catch (e2) {}
  }
  function untilMidnight() { var d = new Date(); d.setHours(24, 0, 0, 0); return Math.max(1000, d - Date.now()); }
  function budget() {
    var s = budgetRead(), now = Date.now();
    var dayLeft = Math.max(0, ANON.day - s.n), minLeft = Math.max(0, ANON.minute - s.recent.length);
    return {
      anonymous: anonOpenverse(),
      day: { limit: ANON.day, used: s.n, left: dayLeft, resetIn: Math.ceil(untilMidnight() / 1000) },
      minute: { limit: ANON.minute, used: s.recent.length, left: minLeft, resetIn: s.recent.length ? Math.max(1, Math.ceil((s.recent[0] + 60000 - now) / 1000)) : 0 },
      near: dayLeft <= ANON.near, out: dayLeft === 0
    };
  }
  /* Spend one request, or say why it cannot go (a 429-like error the gallery already knows how to say). */
  function spend() {
    var s = budgetRead(), now = Date.now(), ms = 0, kind = '';
    if (s.n >= ANON.day) { ms = untilMidnight(); kind = 'day'; }
    else if (s.recent.length >= ANON.minute) { ms = Math.max(1000, s.recent[0] + 60000 - now); kind = 'minute'; }
    if (kind) {
      cooldown.openverse = now + ms;
      coolBy.openverse = 'budget';
      var err = new Error(kind === 'day' ? 'Openverse allows ' + ANON.day + ' searches a day without an account. None are left today.' : 'Openverse allows ' + ANON.minute + ' searches a minute without an account.');
      err.status = 429; err.provider = 'openverse'; err.budget = kind; err.retryAfter = Math.ceil(ms / 1000);
      return err;
    }
    s.n += 1;
    s.recent.push(now);
    budgetWrite(s);
    return null;
  }
  /* Openverse's own count, when its answer says it (x-ratelimit-available-anon_*): ours never claims more than it has. */
  function budgetSync(headers) {
    if (!headers || !headers.get) return;
    var day = Number(headers.get('x-ratelimit-available-anon_sustained')), s = budgetRead(), changed = false;
    if (isFinite(day) && headers.get('x-ratelimit-available-anon_sustained') !== null && ANON.day - day > s.n) { s.n = Math.min(ANON.day, ANON.day - day); changed = true; }
    if (changed) budgetWrite(s);
  }

  function orientParam(provider, value) {
    var v = String(value || '').toLowerCase();
    if (!v || v === 'all') return '';
    if (provider === 'pixabay') {
      if (v === 'landscape' || v === 'horizontal') return 'horizontal';
      if (v === 'portrait' || v === 'vertical') return 'vertical';
      return '';
    }
    if (provider === 'pexels') {
      if (v === 'horizontal' || v === 'landscape') return 'landscape';
      if (v === 'vertical' || v === 'portrait') return 'portrait';
      if (v === 'square') return 'square';
      return '';
    }
    if (provider === 'unsplash') {
      if (v === 'horizontal' || v === 'landscape' || v === 'wide') return 'landscape';
      if (v === 'vertical' || v === 'portrait' || v === 'tall') return 'portrait';
      if (v === 'square' || v === 'squarish') return 'squarish';
      return '';
    }
    if (v === 'horizontal' || v === 'landscape' || v === 'wide') return 'wide';
    if (v === 'vertical' || v === 'portrait' || v === 'tall') return 'tall';
    if (v === 'square') return 'square';
    return '';
  }

  function hexOr(v) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : ''; }

  /* Colour filter: one shared vocabulary, mapped to each provider's own words ('' = that provider cannot filter by it). */
  var COLOR_MAP = {
    pixabay: { red: 'red', orange: 'orange', yellow: 'yellow', green: 'green', teal: 'turquoise', blue: 'blue', purple: 'lilac', pink: 'pink', brown: 'brown', black: 'black', white: 'white', gray: 'gray', bw: 'grayscale' },
    pexels: { red: 'red', orange: 'orange', yellow: 'yellow', green: 'green', teal: 'turquoise', blue: 'blue', purple: 'violet', pink: 'pink', brown: 'brown', black: 'black', white: 'white', gray: 'gray' },
    unsplash: { red: 'red', orange: 'orange', yellow: 'yellow', green: 'green', teal: 'teal', blue: 'blue', purple: 'purple', pink: 'magenta', black: 'black', white: 'white', bw: 'black_and_white' }
  };
  function colorParam(provider, value) {
    var m = COLOR_MAP[provider];
    return m && m[String(value || '').toLowerCase()] || '';
  }

  function guard(provider) {
    var left = coolingLeft(provider);
    if (!left) return null;
    var err = new Error(provider + ' is cooling down. Try again in ' + left + 's.');
    err.status = 429;
    err.provider = provider;
    err.retryAfter = left;
    return err;
  }

  function svgLink(url, hosts) {
    var u;
    try { u = new URL(String(url || '')); } catch (e) { return ''; }
    if (u.protocol !== 'https:' || !/\.svg$/i.test(u.pathname)) return '';
    for (var i = 0; i < hosts.length; i++) {
      var hst = hosts[i];
      if (u.hostname === hst || u.hostname.slice(-(hst.length + 1)) === '.' + hst) return u.toString();
    }
    return '';
  }

  function mapPixabay(data, page, kind) {
    var list = data && data.hits ? data.hits : [];
    var hits = [];
    for (var i = 0; i < list.length; i++) {
      var h = list[i];
      if (!h || (!h.largeImageURL && !h.webformatURL)) continue;
      var user = h.user || '';
      hits.push({
        id: String(h.id),
        provider: 'pixabay',
        thumb: h.webformatURL || h.previewURL || '',
        importUrl: h.largeImageURL || h.webformatURL || '',
        w: h.imageWidth || h.webformatWidth || 0,
        h: h.imageHeight || h.webformatHeight || 0,
        photographer: user,
        pageUrl: h.pageURL || '',
        license: 'Pixabay Content License',
        attribution: (user ? ((kind ? 'Image by ' : 'Photo by ') + user + ' on Pixabay') : (kind ? 'Image on Pixabay' : 'Photo on Pixabay')),
        kind: kind || 'photo',
        filesize: fileBytes(h.imageSize) || null,
        preview: h.webformatURL || h.previewURL || '',
        tiny: h.previewURL || '',
        alt: typeof h.tags === 'string' ? h.tags.slice(0, 200) : ''
      });
      /* vectorURL (the SVG) is only sent to approved full-access API accounts; used when it is an SVG on Pixabay. */
      var vec = kind === 'vector' ? svgLink(h.vectorURL, ['pixabay.com']) : '';
      if (vec) hits[hits.length - 1].svgUrl = vec;
    }
    return { hits: hits, page: page, total: (data && (data.totalHits || data.total)) || hits.length, limit: lastLimit };
  }

  function mapPexels(data, page) {
    var list = data && data.photos ? data.photos : [];
    var hits = [];
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      var src = p && p.src ? p.src : {};
      if (!src.large2x && !src.large && !src.medium) continue;
      var who = p.photographer || '';
      hits.push({
        id: String(p.id),
        provider: 'pexels',
        thumb: src.medium || src.small || '',
        importUrl: src.large2x || src.large || '',
        w: p.width || 0,
        h: p.height || 0,
        photographer: who,
        pageUrl: p.url || '',
        license: 'Pexels License',
        attribution: who ? ('Photo by ' + who + ' on Pexels') : 'Photo on Pexels',
        filesize: null,
        photographerUrl: /^https:\/\//.test(p.photographer_url || '') ? p.photographer_url : '',
        preview: src.large || src.medium || '',
        tiny: src.tiny || '',
        color: hexOr(p.avg_color),
        alt: typeof p.alt === 'string' ? p.alt.slice(0, 200) : ''
      });
    }
    return { hits: hits, page: page, total: (data && data.total_results) || hits.length, limit: lastLimit };
  }

  function withUtm(url) {
    url = String(url || '');
    if (!url) return '';
    if (url.indexOf('utm_source=') >= 0) return url;
    return url + (url.indexOf('?') >= 0 ? '&' : '?') + UTM;
  }

  function unsplashSized(raw, maxEdge) {
    var u;
    try { u = new URL(raw); } catch (e) { return String(raw || ''); }
    ['w', 'h', 'fit', 'q', 'fm', 'dpr', 'crop'].forEach(function (k) { u.searchParams.delete(k); });
    u.searchParams.set('w', String(maxEdge));
    u.searchParams.set('fit', 'max');
    u.searchParams.set('q', '80');
    u.searchParams.set('fm', 'jpg');
    return u.toString();
  }

  function mapUnsplash(data, page) {
    var list = data && data.results ? data.results : [];
    var edge = defaultMax();
    var hits = [];
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      var urls = p && p.urls ? p.urls : {};
      if (!p || (!urls.raw && !urls.regular && !urls.small)) continue;
      var user = p.user || {};
      var who = user.name || '';
      var links = p.links || {};
      hits.push({
        id: String(p.id),
        provider: 'unsplash',
        thumb: urls.small || urls.thumb || '',
        importUrl: urls.raw ? unsplashSized(urls.raw, edge) : (urls.regular || urls.small || ''),
        w: p.width || 0,
        h: p.height || 0,
        photographer: who,
        photographerUrl: withUtm(user.links && user.links.html),
        pageUrl: withUtm(links.html),
        license: 'Unsplash License',
        attribution: who ? ('Photo by ' + who + ' on Unsplash') : 'Photo on Unsplash',
        filesize: null,
        downloadLocation: links.download_location || '',
        preview: urls.regular || urls.small || '',
        tiny: urls.thumb || '',
        color: hexOr(p.color),
        alt: String(p.alt_description || p.description || '').slice(0, 200)
      });
    }
    return { hits: hits, page: page, total: (data && data.total) || hits.length, limit: lastLimit };
  }

  function ccLicense(v) {
    var s = String(v || '').toLowerCase().replace(/^\s+|\s+$/g, '');
    if (s.slice(0, 3) === 'cc-') s = s.slice(3);
    if (s.slice(0, 3) === 'cc ') s = s.slice(3).replace(/\s+/g, '-');
    if (s === '0') s = 'cc0';
    if (s === 'cc0' || s === 'pdm' || s === 'by' || s === 'by-sa' || s === 'by-nd' || s === 'by-nc' || s === 'by-nc-sa' || s === 'by-nc-nd') return s;
    return '';
  }

  function mapOpenverse(data, page, kind) {
    var list = data && data.results ? data.results : [];
    var hits = [];
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (!r || r.mature === true || (!r.thumbnail && !r.url)) continue;
      var license = ccLicense(r.license);
      if (!license) continue;
      var who = r.creator || '';
      /* Openverse cannot draw SVG thumbnails (its /thumb/ answers 424), so vectors use Wikimedia's own PNG rendering
         (standard widths only: 250 works, 240 does not), or the SVG itself when it is small; otherwise the hit is skipped. */
      var thumb = r.thumbnail || '';
      if (kind) {
        thumb = wikiThumb(r.url, 250) || (fileBytes(r.filesize) && fileBytes(r.filesize) < 600000 ? r.url : '');
        if (!thumb) continue;
      }
      hits.push({
        id: String(r.id),
        provider: 'openverse',
        thumb: thumb,
        importUrl: r.url || '',
        w: r.width || 0,
        h: r.height || 0,
        photographer: who,
        pageUrl: r.foreign_landing_url || r.detail_url || '',
        license: license,
        attribution: r.attribution || (who ? ((kind ? 'Image by ' : 'Photo by ') + who + ' (' + license + ')') : ('Openverse ' + (kind ? 'image' : 'photo') + ' (' + license + ')')),
        kind: kind || 'photo',
        filesize: fileBytes(r.filesize) || null,
        preview: kind ? (wikiThumb(r.url, 500) || thumb) : (r.thumbnail || ''),
        tiny: '',
        alt: String(r.title || '').slice(0, 200)
      });
      /* The SVG file itself, so it can come in as an editable SVG layer. */
      var svgFile = kind ? svgLink(r.url, ['upload.wikimedia.org', 'wikimedia.org', 'openverse.org', 'staticflickr.com']) : '';
      if (svgFile) hits[hits.length - 1].svgUrl = svgFile;
    }
    return {
      hits: hits,
      page: (data && data.page) || page,
      total: data && data.result_count != null ? data.result_count : hits.length,
      limit: lastLimit
    };
  }

  function searchPixabay(q, page, per, orientation, color, kind) {
    var key = rawKey(keys().pixabay);
    if (!key) {
      var missing = new Error('Add a Pixabay key to search Pixabay.');
      missing.status = 401;
      missing.provider = 'pixabay';
      return Promise.reject(missing);
    }
    /* Pixabay API (pixabay.com/api/docs): q at most 100 characters; per_page 3-200; orientation all|horizontal|vertical;
       colors from its own list; at most 500 hits per search, a page past them answers 400 "page is out of valid range". */
    var url = 'https://pixabay.com/api/?key=' + encodeURIComponent(key) +
      '&q=' + encodeURIComponent(q.slice(0, 100)) +
      '&image_type=' + (kind === 'vector' ? 'vector' : kind === 'illustration' ? 'illustration' : 'photo') + '&safesearch=true&per_page=' + per + '&page=' + page;
    if (orientation) url += '&orientation=' + encodeURIComponent(orientation);
    if (color) url += '&colors=' + encodeURIComponent(color);
    return apiFetch(url, { provider: 'pixabay', timeout: timeoutFor('pixabay') }).then(function (res) {
      /* Errors come as plain text ("[ERROR 400] Invalid or missing API key"), or as JSON { error } from a proxy. */
      var why = (res.data && typeof res.data.error === 'string' ? res.data.error : '') || res.text || '';
      if (res.status === 401 || res.status === 403 || /api key|\bkey\b/i.test(why)) throw httpError('pixabay', 401, res.headers);
      if (res.status === 429) throw httpError('pixabay', 429, res.headers);
      if (res.status === 400 && /page/i.test(why)) return { hits: [], page: page, total: 0, end: true, limit: lastLimit };
      if (!res.ok || !res.data) throw httpError('pixabay', res.status, res.headers);
      return mapPixabay(res.data, page, kind);
    });
  }

  function searchPexels(q, page, per, orientation, color) {
    var key = rawKey(keys().pexels);
    if (!key) {
      var missing = new Error('Add a Pexels key to search Pexels.');
      missing.status = 401;
      missing.provider = 'pexels';
      return Promise.reject(missing);
    }
    var url = 'https://api.pexels.com/v1/search?query=' + encodeURIComponent(q) + '&per_page=' + per + '&page=' + page;
    if (orientation) url += '&orientation=' + encodeURIComponent(orientation);
    if (color) url += '&color=' + encodeURIComponent(color);
    return apiFetch(url, { headers: { Accept: 'application/json', Authorization: key }, provider: 'pexels', timeout: timeoutFor('pexels') }).then(function (res) {
      if (res.status === 401 || res.status === 403) throw httpError('pexels', 401, res.headers);
      if (res.status === 429) throw httpError('pexels', 429, res.headers);
      if (!res.ok || !res.data) throw httpError('pexels', res.status, res.headers);
      return mapPexels(res.data, page);
    });
  }

  function unsplashAuth(key) {
    return { Accept: 'application/json', 'Accept-Version': 'v1', Authorization: 'Client-ID ' + key };
  }

  function searchUnsplash(q, page, per, orientation, color) {
    var key = rawKey(keys().unsplash);
    if (!key) {
      var missing = new Error('Add an Unsplash Access Key to search Unsplash.');
      missing.status = 401;
      missing.provider = 'unsplash';
      return Promise.reject(missing);
    }
    var url = UNSPLASH_API + 'search/photos?query=' + encodeURIComponent(q) +
      '&page=' + page + '&per_page=' + per + '&content_filter=high';
    if (orientation) url += '&orientation=' + encodeURIComponent(orientation);
    if (color) url += '&color=' + encodeURIComponent(color);
    return apiFetch(url, { headers: unsplashAuth(key), provider: 'unsplash', timeout: timeoutFor('unsplash') }).then(function (res) {
      var remaining = res.headers && res.headers.get ? res.headers.get('x-ratelimit-remaining') : null;
      var bodyText = res.data ? JSON.stringify(res.data.errors || res.data.error || '') : '';
      if (res.status === 429 || (res.status === 403 && (remaining === '0' || /rate limit/i.test(bodyText)))) {
        var hasRetry = res.headers && res.headers.get && res.headers.get('retry-after');
        if (!hasRetry) {
          cooldown.unsplash = Date.now() + 3600000;
          var limited = new Error('Unsplash hourly limit reached. Try again later.');
          limited.status = 429;
          limited.provider = 'unsplash';
          limited.retryAfter = 3600;
          throw limited;
        }
        throw httpError('unsplash', 429, res.headers);
      }
      if (res.status === 401 || res.status === 403) throw httpError('unsplash', 401, res.headers);
      if (!res.ok || !res.data) throw httpError('unsplash', res.status, res.headers);
      return mapUnsplash(res.data, page);
    });
  }

  function bearer() {
    var o = keys().openverse;
    if (o.token && o.tokenExp && (o.tokenExp - Date.now()) > TOKEN_SKEW) return Promise.resolve(o.token);
    if (o.clientId && o.clientSecret) {
      return tokenOpenverse().catch(function () {
        var again = keys().openverse;
        if (again.token && again.tokenExp && (again.tokenExp - Date.now()) > TOKEN_SKEW) return again.token;
        return '';
      });
    }
    return Promise.resolve('');
  }

  function searchOpenverse(q, page, per, aspect, tried, kind) {
    return bearer().then(function (token) {
      /* Without an account: page_size 20 (Openverse's anonymous maximum), and one request from the budget. */
      if (!token) {
        per = Math.min(per, ANON.perPage);
        var over = spend();
        if (over) throw over;
      }
      var url = 'https://api.openverse.org/v1/images/?q=' + encodeURIComponent(q) +
        '&page=' + page + '&page_size=' + per + '&mature=false';
      /* Vectors: SVG files under CC0 or the public domain mark only (free for any use, no credit needed). */
      if (kind) url += '&extension=svg&license=cc0,pdm';
      if (aspect) url += '&aspect_ratio=' + encodeURIComponent(aspect);
      var headers = { Accept: 'application/json' };
      if (token) headers.Authorization = 'Bearer ' + token;
      return apiFetch(url, { headers: headers, provider: 'openverse', timeout: timeoutFor('openverse', !token) }).then(function (res) {
        if (!token) budgetSync(res.headers);
        if (res.status === 401 && token && !tried) {
          clearCredential('openverse');
          return searchOpenverse(q, page, per, aspect, true, kind);
        }
        if (res.status === 401) throw httpError('openverse', 401, res.headers);
        if (res.status === 429) throw httpError('openverse', 429, res.headers);
        if (!res.ok || !res.data) throw httpError('openverse', res.status, res.headers);
        var out = mapOpenverse(res.data, page, kind);
        out.perPage = per;
        out.anon = !token;
        return out;
      }).catch(function (err) { if (err && typeof err === 'object' && err.anon == null) err.anon = !token; throw err; });
    });
  }

  /* Iconify (iconify.design/docs/api/search.html): GET /search?query=&limit=&start=, no key. limit is at least 32. Only icon
     sets whose license.spdx is in ICON_LICENSES are kept; the SVG is https://api.iconify.design/<set>/<name>.svg. */
  function mapIconify(data, page, per, limit) {
    var list = data && Array.isArray(data.icons) ? data.icons : [];
    var sets = data && data.collections && typeof data.collections === 'object' ? data.collections : {};
    var hits = [];
    for (var i = 0; i < list.length && hits.length < per; i++) {
      var full = String(list[i] || '');
      var m = /^([a-z0-9]+(?:-[a-z0-9]+)*):([a-z0-9]+(?:[-_][a-z0-9]+)*)$/.exec(full);
      if (!m) continue;
      var set = sets[m[1]];
      var lic = set && set.license ? set.license : null;
      var spdx = lic && typeof lic.spdx === 'string' ? lic.spdx : '';
      if (!ICON_LICENSES[spdx]) continue;
      var author = set.author && typeof set.author.name === 'string' ? set.author.name : '';
      var setName = typeof set.name === 'string' ? set.name.slice(0, 80) : m[1];
      var file = ICONIFY_API + m[1] + '/' + m[2] + '.svg';
      var title = m[2].replace(/[-_]+/g, ' ');
      hits.push({
        id: full,
        provider: 'iconify',
        kind: 'vector',
        thumb: file,
        svgUrl: file,
        importUrl: '',
        w: 512,
        h: 512,
        photographer: author || setName,
        set: setName,
        mono: set.palette !== true,
        pageUrl: 'https://icon-sets.iconify.design/' + m[1] + '/' + m[2] + '/',
        license: (lic && typeof lic.title === 'string' && lic.title) || spdx,
        licenseUrl: lic && typeof lic.url === 'string' && /^https:\/\//.test(lic.url) ? lic.url : '',
        attribution: '"' + title + '" from ' + setName + (author ? ' by ' + author : '') + ' (' + spdx + ')',
        filesize: null,
        preview: file,
        tiny: '',
        alt: title + ' icon'
      });
    }
    /* Iconify caps a search at its limit: more pages exist while a full page came back. */
    var more = list.length >= limit;
    return { hits: hits, page: page, total: more ? (page + 1) * per : (page - 1) * per + hits.length, end: !more, limit: lastLimit };
  }

  function searchIconify(q, page, per) {
    if (!q) return Promise.reject(new Error('Enter a search term.'));
    var limit = clampInt(per, 32, 96, 32);
    var url = ICONIFY_API + 'search?query=' + encodeURIComponent(q.slice(0, 100)) + '&limit=' + limit + '&start=' + ((page - 1) * limit);
    return apiFetch(url, { provider: 'iconify', timeout: timeoutFor('iconify') }).then(function (res) {
      if (res.status === 429) throw httpError('iconify', 429, res.headers);
      if (!res.ok || !res.data) throw httpError('iconify', res.status, res.headers);
      var out = mapIconify(res.data, page, per, limit);
      out.perPage = per;
      return out;
    });
  }

  /* The one shape of a search: what is asked, and the cache key that names it. Throws a readable error for a bad ask. */
  function plan(q, opts) {
    opts = opts || {};
    var provider = opts.provider || 'openverse';
    if (!PROVIDER_META[provider]) throw new Error('Unknown photo source.');
    q = String(q || '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '').slice(0, 200);
    var page = clampInt(opts.page, 1, 500, 1);
    var per = clampInt(opts.perPage, 1, provider === 'openverse' ? 200 : (provider === 'unsplash' ? 30 : 80), 20);
    if (provider === 'pixabay') per = clampInt(per, 3, 200, 20);
    if (provider === 'iconify') per = clampInt(per, 1, 96, 32);
    /* Openverse without an account: always its maximum, 20 a page (owner, 20 Nov 2026), whatever the view asked. */
    if (provider === 'openverse' && anonOpenverse()) per = ANON.perPage;
    /* opts.kind: 'vector' (or 'illustration') asks a library for drawn images instead of photos; only some can. */
    var kind = opts.kind === 'vector' || opts.kind === 'illustration' ? opts.kind : '';
    /* Iconify has vectors only: a search there is a vector search. */
    if (provider === 'iconify' && !opts.kind) kind = 'vector';
    var orientation = orientParam(provider, opts.orientation);
    if (provider === 'openverse' && kind) orientation = '';
    var color = colorParam(provider, opts.color);
    return {
      provider: provider, q: q, page: page, per: per, kind: kind, orientation: orientation, color: color,
      key: [provider, kind, page, per, orientation, color, q.toLowerCase()].join('|')
    };
  }

  function maxAge(key) { var id = String(key).split('|')[0]; return TUNE.ttl > 0 ? TUNE.ttl : (AGE[id] || DAY_MS); }
  function remember(key, out, at) {
    if (!cache[key]) cacheOrder.push(key);
    cache[key] = { at: at || Date.now(), out: out };
    while (cacheOrder.length > CACHE_MAX) delete cache[cacheOrder.shift()];
  }
  function dropCache(provider) {
    cacheOrder = cacheOrder.filter(function (k) {
      if (!provider || k.split('|')[0] === provider) { delete cache[k]; return false; }
      return true;
    });
    if (provider) Store.dropProvider(provider);
  }
  function fresh(key) {
    var c = cache[key];
    if (c && Date.now() - c.at < maxAge(key)) return c.out;
    if (c) { delete cache[key]; cacheOrder = cacheOrder.filter(function (k) { return k !== key; }); }
    return null;
  }

  /* ---------- Search answers kept on this device (IndexedDB le-stock-cache, store "answers") ----------
     One record per search: { key (provider|kind|page|per|orientation|colour|words), provider, at, bytes, out }. Only the
     answer's details (titles, credits, links) are kept, never a picture. Each library's own maximum age applies (AGE); the
     whole store stays under STORE_BYTES, oldest first out; expired records are removed while the browser is idle. On load
     the newest records come back into memory, so a reload shows the same search with no request. Cleared by the storage
     manager and by "Forget what I use" (LE.clearStockCache in le-pwa.js). */
  var STORE_BYTES = 4 * 1024 * 1024;
  var Store = (function () {
    var DB = 'le-stock-cache', OS = 'answers', dbp = null, index = {}, total = 0, ready = null;
    function open() {
      if (dbp) return dbp;
      /* LE.safe.open (app.js) never hangs: Safari can leave a first open unanswered, and every search waits on this. */
      dbp = global.LE && global.LE.safe ? global.LE.safe.open(DB, 1, function (d) { if (!d.objectStoreNames.contains(OS)) d.createObjectStore(OS, { keyPath: 'key' }); }, { wait: 4000 }).then(function (d) {
        d.onversionchange = function () { try { d.close(); } catch (e) {} dbp = null; };
        d.onclose = function () { dbp = null; };
        return d;
      }) : new Promise(function (resolve, reject) {
        if (!global.indexedDB) { reject(new Error('no indexedDB')); return; }
        var req;
        try { req = global.indexedDB.open(DB, 1); } catch (e) { reject(e); return; }
        req.onupgradeneeded = function () { var d = req.result; if (!d.objectStoreNames.contains(OS)) d.createObjectStore(OS, { keyPath: 'key' }); };
        req.onsuccess = function () {
          var d = req.result;
          d.onversionchange = function () { try { d.close(); } catch (e) {} dbp = null; };
          resolve(d);
        };
        req.onerror = function () { reject(req.error || new Error('storage error')); };
        req.onblocked = function () { reject(new Error('blocked')); };
      });
      dbp.catch(function () { dbp = null; });
      return dbp;
    }
    function tx(mode, fn) {
      return open().then(function (d) {
        return new Promise(function (resolve, reject) {
          var t, os, out;
          try { t = d.transaction(OS, mode); os = t.objectStore(OS); out = fn(os); } catch (e) { reject(e); return; }
          t.oncomplete = function () { resolve(out && 'result' in out ? out.result : undefined); };
          t.onerror = function () { reject(t.error || new Error('storage error')); };
          t.onabort = function () { reject(t.error || new Error('storage error')); };
        });
      });
    }
    function expired(r) { return !r || !r.at || Date.now() - r.at >= maxAge(r.key) || r.at > Date.now() + 60000; }
    /* Back into memory: the newest records that are still fresh; the index of every record (for the size cap). */
    function load() {
      if (ready) return ready;
      ready = tx('readonly', function (os) { return os.getAll(); }).then(function (all) {
        index = {}; total = 0;
        (all || []).forEach(function (r) { if (r && r.key) { index[r.key] = { at: r.at, bytes: r.bytes || 0 }; total += r.bytes || 0; } });
        (all || []).filter(function (r) { return r && r.out && !expired(r); }).sort(function (a, b) { return a.at - b.at; }).slice(-CACHE_MAX)
          .forEach(function (r) { if (!cache[r.key]) remember(r.key, r.out, r.at); });
        idle(purge);
      }).catch(function () {});
      return ready;
    }
    function get(key) {
      return tx('readonly', function (os) { return os.get(key); }).then(function (r) { return r && !expired(r) ? r : null; }, function () { return null; });
    }
    function put(key, out) {
      var rec = { key: key, provider: String(key).split('|')[0], at: Date.now(), out: out, bytes: 0 };
      try { rec.bytes = JSON.stringify(out).length; } catch (e) { return Promise.resolve(); }
      if (rec.bytes > STORE_BYTES / 4) return Promise.resolve();
      return tx('readwrite', function (os) {
        os.put(rec);
        total += rec.bytes - (index[key] ? index[key].bytes : 0);
        index[key] = { at: rec.at, bytes: rec.bytes };
        if (total > STORE_BYTES) {
          /* oldest first, until the store is back under its cap */
          Object.keys(index).sort(function (a, b) { return index[a].at - index[b].at; }).some(function (k) {
            if (total <= STORE_BYTES * 0.9) return true;
            if (k === key) return false;
            os.delete(k); total -= index[k].bytes; delete index[k];
            return false;
          });
        }
      }).catch(function () {});
    }
    function purge() {
      var now = Date.now();
      return tx('readwrite', function (os) {
        var req = os.openCursor();
        req.onsuccess = function () {
          var cur = req.result;
          if (!cur) return;
          if (expired(cur.value)) { if (index[cur.value.key]) { total -= index[cur.value.key].bytes; delete index[cur.value.key]; } cur.delete(); }
          cur.continue();
        };
      }).then(function () { lastPurge = now; }, function () {});
    }
    var lastPurge = 0;
    function dropProvider(id) {
      var ks = Object.keys(index).filter(function (k) { return k.split('|')[0] === id; });
      if (!ks.length) return Promise.resolve();
      return tx('readwrite', function (os) { ks.forEach(function (k) { os.delete(k); total -= index[k].bytes; delete index[k]; }); }).catch(function () {});
    }
    function clearAll() {
      index = {}; total = 0;
      return tx('readwrite', function (os) { os.clear(); }).catch(function () {});
    }
    function info() { return { entries: Object.keys(index).length, bytes: total, max: STORE_BYTES }; }
    return { load: load, get: get, put: put, purge: purge, dropProvider: dropProvider, clear: clearAll, info: info, since: function () { return lastPurge; } };
  })();
  function idle(fn) {
    if (global.requestIdleCallback) global.requestIdleCallback(function () { fn(); }, { timeout: 10000 });
    else setTimeout(fn, 3000);
  }
  /* Everything this file keeps about searches, gone: memory, the store, the errors. */
  function clearCache() {
    dropCache('');
    flights = {};
    return Store.clear();
  }
  function pause(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }

  /* What the cache already holds for this search (no request): the answer, or null. */
  function peek(q, opts) {
    var p;
    try { p = plan(q, opts); } catch (e) { return null; }
    return fresh(p.key);
  }
  /* Is this exact search being asked right now? The time it started (ms since epoch, truthy) or 0. */
  function pending(q, opts) {
    var p;
    try { p = plan(q, opts); } catch (e) { return 0; }
    return flights[p.key] ? (flightAt[p.key] || 1) : 0;
  }

  function search(q, opts) {
    opts = opts || {};
    var p;
    try { p = plan(q, opts); } catch (e) { return Promise.reject(e); }
    var provider = p.provider;
    /* The same search again: the answer already here, or the request already on its way. */
    var kept = opts.fresh ? null : fresh(p.key);
    if (kept) return Promise.resolve(kept);
    if (flights[p.key]) return flights[p.key];
    if (!p.q && provider !== 'openverse') return Promise.reject(new Error('Enter a search term.'));
    if ((p.kind && !PROVIDER_META[provider].supports.vector) || (p.kind === 'illustration' && provider === 'iconify')) {
      var none = new Error(PROVIDER_META[provider].kindNote || (PROVIDER_META[provider].name + ' has no vector search.'));
      none.status = 400; none.provider = provider; none.unsupported = true;
      return Promise.reject(none);
    }
    /* Kept on this device from an earlier visit: no request, nothing spent from a budget, and it works offline. */
    var t00 = Date.now();
    var flight0 = (opts.fresh ? Promise.resolve(null) : Store.get(p.key)).then(function (rec) {
      if (rec && rec.out) {
        delete flights[p.key]; delete flightAt[p.key];
        remember(p.key, rec.out, rec.at);
        rec.out.cached = true;
        return rec.out;
      }
      return network();
    });
    flights[p.key] = flight0;
    flightAt[p.key] = t00;
    return flight0;
    function network() {
    var blocked = guard(provider);
    if (blocked) { delete flights[p.key]; delete flightAt[p.key]; return Promise.reject(blocked); }
    if (global.navigator && global.navigator.onLine === false) {
      delete flights[p.key]; delete flightAt[p.key];
      var off = new Error('You are offline, so ' + nameOf(provider) + ' is skipped.');
      off.status = 0; off.network = true; off.offline = true; off.provider = provider;
      return Promise.reject(off);
    }
    function once() {
      if (provider === 'iconify') return searchIconify(p.q, p.page, p.per);
      if (provider === 'pixabay') return searchPixabay(p.q, p.page, p.per, p.orientation, p.color, p.kind);
      if (provider === 'pexels') return searchPexels(p.q, p.page, p.per, p.orientation, p.color);
      if (provider === 'unsplash') return searchUnsplash(p.q, p.page, p.per, p.orientation, p.color);
      return searchOpenverse(p.q, p.page, p.per, p.orientation, false, p.kind);
    }
    var t0 = t00;
    var tries = 0;
    function attempt() {
      tries += 1;
      return once().catch(function (err) {
        /* Openverse without an account: only a failed connection is tried again (a 5xx or a time-out would spend the
           small budget twice in a short window). */
        var transient = err && !err.offline && (err.anon ? (err.network && !err.timeout) : (err.network || (err.status >= 500 && err.status < 600)));
        if (!transient || tries > 1 || Date.now() - t0 > TUNE.budget || guard(provider)) throw err;
        return pause(TUNE.backoff * (1 + Math.random() * 0.5)).then(attempt);
      });
    }
    return attempt().then(function (out) {
      delete flights[p.key]; delete flightAt[p.key];
      delete lastError[provider];
      lastOkAt[provider] = Date.now();
      out.perPage = out.perPage || p.per;
      out.ms = Date.now() - t0;
      remember(p.key, out);
      Store.put(p.key, out);
      return out;
    }, function (err) {
      delete flights[p.key]; delete flightAt[p.key];
      /* Remembered: a failure (until a new search or Try again) and a refused key (until a new key is saved). A failure of
         a request that started before the library last answered (an older search the person already left) is not news:
         the library works. A refused key always is. */
      var stale = (lastOkAt[provider] || 0) > t0 && !(err && err.badKey);
      if (err && !stale && err.status !== 429 && (err.status !== 401 || err.badKey)) {
        lastError[provider] = { status: err.status || 0, message: String((err && err.message) || ''), timeout: !!err.timeout, at: Date.now() };
      }
      if (err) err.tries = tries;
      throw err;
    });
    }
  }

  /* Try again (or a new key): forget a library's error and its rest, so the next search asks it at once. */
  function clear(provider) {
    if (provider) { delete lastError[provider]; delete cooldown[provider]; delete coolBy[provider]; return; }
    lastError = {};
  }
  function clearErrors() { Object.keys(lastError).forEach(function (id) { if (lastError[id].status !== 401) delete lastError[id]; }); }
  function errorOf(provider) {
    var e = lastError[provider];
    return e ? { status: e.status, message: e.message, timeout: e.timeout, at: e.at } : null;
  }

  /* Openverse needs a different app name for every registration (a second account with the same name is refused),
     so each one gets the base name plus a short random code, and a "name taken" answer retries once with a new code. */
  function ovAppName(base) {
    var code = '';
    try { var b = new Uint8Array(6); crypto.getRandomValues(b); for (var i = 0; i < b.length; i++) code += (b[i] % 36).toString(36); }
    catch (e) { code = Math.random().toString(36).slice(2, 8); }
    return String(base || 'JustEdit').slice(0, 180) + ' ' + code + Date.now().toString(36).slice(-3);
  }
  function registerOpenverse(info, retried) {
    info = info || {};
    var base = info.base || info.name || 'JustEdit';
    var name = ovAppName(base);
    var description = String(info.description || 'Design Studio on this device. Searches Openverse and keeps images locally.').slice(0, 500);
    var email = String(info.email || '').replace(/^\s+|\s+$/g, '');
    if (!email || email.indexOf('@') < 1 || email.indexOf('.', email.indexOf('@')) < 0) {
      return Promise.reject(new Error('Enter the email Openverse should verify.'));
    }
    return apiFetch('https://api.openverse.org/v1/auth_tokens/register/', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name, description: description, email: email })
    }).then(function (res) {
      if (res.status === 429) throw httpError('openverse', 429, res.headers);
      var data = res.data || {};
      var clientId = data.client_id || data.clientId || '';
      var clientSecret = data.client_secret || data.clientSecret || '';
      if (!res.ok && !retried && res.status === 400 && /name/i.test(JSON.stringify(data || {}))) {
        return registerOpenverse({ base: base, description: info.description, email: info.email }, true);
      }
      if (!res.ok || !clientId || !clientSecret) {
        var why = detailOf(data) || 'Openverse could not register this device.';
        var err = new Error(why);
        err.status = res.status || 0;
        err.provider = 'openverse';
        throw err;
      }
      setKeys({
        openverse: {
          clientId: String(clientId),
          clientSecret: String(clientSecret),
          email: email,
          token: '',
          tokenExp: 0
        }
      });
      return {
        ok: true,
        name: name,
        email: email,
        message: detailOf(data) || 'Check your email to verify this app. Until then, search stays on the anonymous limit.'
      };
    });
  }

  function tokenOpenverse() {
    var o = keys().openverse;
    if (o.token && o.tokenExp && (o.tokenExp - Date.now()) > TOKEN_SKEW) return Promise.resolve(o.token);
    if (!o.clientId || !o.clientSecret) return Promise.resolve('');
    if (tokenFlight) return tokenFlight;
    var body = 'grant_type=client_credentials' +
      '&client_id=' + encodeURIComponent(o.clientId) +
      '&client_secret=' + encodeURIComponent(o.clientSecret);
    tokenFlight = apiFetch('https://api.openverse.org/v1/auth_tokens/token/', {
      provider: 'openverse',
      timeout: 15000,
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body
    }).then(function (res) {
      tokenFlight = null;
      if (res.status === 401 || res.status === 403) {
        clearCredential('openverse');
        var denied = new Error(detailOf(res.data) || 'Openverse has not accepted this registration yet. Verify the email, then try again.');
        denied.status = res.status;
        denied.provider = 'openverse';
        throw denied;
      }
      if (res.status === 429) throw httpError('openverse', 429, res.headers);
      var token = res.data && (res.data.access_token || res.data.accessToken);
      if (!res.ok || !token) {
        var err = new Error(detailOf(res.data) || 'Could not get an Openverse token.');
        err.status = res.status || 0;
        err.provider = 'openverse';
        throw err;
      }
      var secs = Number(res.data.expires_in);
      if (!isFinite(secs) || secs < 60) secs = 36000;
      setKeys({ openverse: { token: String(token), tokenExp: Date.now() + secs * 1000 } });
      return String(token);
    }, function (err) {
      tokenFlight = null;
      throw err;
    });
    return tokenFlight;
  }

  function rateLimit() {
    return bearer().then(function (token) {
      var headers = { Accept: 'application/json' };
      if (token) headers.Authorization = 'Bearer ' + token;
      return apiFetch('https://api.openverse.org/v1/rate_limit/', { headers: headers }).then(function (res) {
        if (res.status === 401) {
          if (token) clearCredential('openverse');
          return {
            ok: false,
            status: 401,
            anonymous: !token,
            message: token
              ? 'Openverse rejected the saved token.'
              : 'Anonymous Openverse searches do not include this endpoint. Limits are on each search response.',
            headers: lastLimit,
            requestsThisMinute: null,
            requestsToday: null,
            model: ''
          };
        }
        if (res.status === 429) throw httpError('openverse', 429, res.headers);
        if (!res.ok || !res.data) throw httpError('openverse', res.status, res.headers);
        var data = res.data;
        return {
          ok: true,
          status: res.status,
          anonymous: !token,
          message: '',
          headers: lastLimit,
          requestsThisMinute: data.requests_this_minute == null ? null : data.requests_this_minute,
          requestsToday: data.requests_today == null ? null : data.requests_today,
          model: data.rate_limit_model || ''
        };
      });
    });
  }

  function looksOriginal(url) {
    var u;
    try { u = new URL(url); } catch (e) { return false; }
    if (u.hostname !== 'upload.wikimedia.org') return false;
    var path = u.pathname || '';
    if (path.indexOf('/thumb/') >= 0) return false;
    if (path.indexOf('px-') >= 0) return false;
    return true;
  }

  function wikimediaFile(url) {
    var u;
    try { u = new URL(url, 'https://commons.wikimedia.org'); } catch (e) { return ''; }
    if (u.hostname !== 'upload.wikimedia.org' && u.hostname !== 'commons.wikimedia.org') return '';
    var path = u.pathname || '';
    try { path = decodeURIComponent(path); } catch (e2) {}
    var parts = path.split('/');
    var last = parts[parts.length - 1] || '';
    last = last.replace(/^\d+px-/i, '');
    if (!last || last.length > 240) return '';
    if (!/\.[A-Za-z0-9]{1,8}$/.test(last)) return '';
    return last;
  }

  /* A Wikimedia upload's rendered PNG thumbnail at a standard width (upload.wikimedia.org/…/thumb/a/ab/F.svg/250px-F.svg.png). */
  function wikiThumb(url, px) {
    var u;
    try { u = new URL(url); } catch (e) { return ''; }
    if (u.hostname !== 'upload.wikimedia.org' || u.pathname.indexOf('/thumb/') >= 0) return '';
    var m = /^(\/wikipedia\/[^/]+\/)([0-9a-f]\/[0-9a-f]{2}\/)([^/]+)$/.exec(u.pathname);
    if (!m) return '';
    return 'https://upload.wikimedia.org' + m[1] + 'thumb/' + m[2] + m[3] + '/' + px + 'px-' + m[3] + (/\.svg$/i.test(m[3]) ? '.png' : '');
  }

  function sizedImportUrl(hit, maxEdge) {
    hit = hit || {};
    maxEdge = Math.round(Number(maxEdge) || defaultMax());
    if (!isFinite(maxEdge) || maxEdge < 64) maxEdge = defaultMax();
    var url = String(hit.importUrl || hit.url || '');
    if (hit.provider === 'pixabay' || hit.provider === 'pexels') return url;
    if (hit.provider === 'unsplash' || /^https:\/\/images\.unsplash\.com\//.test(url)) return unsplashSized(url, maxEdge);
    var size = fileBytes(hit.filesize);
    var original = looksOriginal(url);
    if (!size && original && hit.thumb) return hit.thumb;
    if (size > BIG_FILE || original) {
      var name = wikimediaFile(url);
      if (name) return 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(name) + '?width=' + maxEdge;
    }
    if (!size && original && hit.thumb) return hit.thumb;
    return url;
  }

  function readLimited(res, maxBytes) {
    var type = String(res.headers.get('content-type') || 'application/octet-stream').split(';')[0].replace(/^\s+|\s+$/g, '');
    if (!type) type = 'application/octet-stream';
    if (!res.body || !res.body.getReader) {
      return res.blob().then(function (blob) {
        if (blob.size > maxBytes) {
          var big = new Error('That photo is too large to import.');
          big.code = 'too-big';
          throw big;
        }
        return type === 'application/octet-stream' ? blob : new Blob([blob], { type: type });
      });
    }
    var reader = res.body.getReader();
    var chunks = [];
    var received = 0;
    function pump() {
      return reader.read().then(function (step) {
        if (step.done) return new Blob(chunks, { type: type });
        received += step.value.byteLength || step.value.length || 0;
        if (received > maxBytes) {
          try { reader.cancel(); } catch (e) {}
          var big = new Error('That photo is too large to import.');
          big.code = 'too-big';
          throw big;
        }
        chunks.push(step.value);
        return pump();
      });
    }
    return pump();
  }

  function pull(url, maxBytes) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    return fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      if (!res.ok) {
        if (res.body && res.body.cancel) { try { res.body.cancel(); } catch (e) {} }
        var err = new Error('Could not download that photo.');
        err.status = res.status;
        throw err;
      }
      var len = Number(res.headers.get('content-length'));
      if (isFinite(len) && len > maxBytes) {
        if (ctrl) { try { ctrl.abort(); } catch (e2) {} }
        if (res.body && res.body.cancel) { try { res.body.cancel(); } catch (e3) {} }
        var big = new Error('That photo is too large to import.');
        big.code = 'too-big';
        big.status = 413;
        throw big;
      }
      return readLimited(res, maxBytes);
    });
  }

  function fetchBlob(url, opts) {
    opts = opts || {};
    var maxBytes = Number(opts.maxBytes == null ? MAX_FETCH : opts.maxBytes);
    if (!isFinite(maxBytes) || maxBytes < 1024) maxBytes = MAX_FETCH;
    var fallback = opts.fallback || '';
    if (!url) return Promise.reject(new Error('That photo has no file to import.'));
    return pull(String(url), maxBytes).catch(function (err) {
      if (fallback && fallback !== url) return pull(String(fallback), maxBytes);
      throw err;
    });
  }

  function tryBitmap(src) {
    return new Promise(function (resolve, reject) {
      var pending;
      try { pending = createImageBitmap(src, { imageOrientation: 'from-image' }); }
      catch (e) {
        try { pending = createImageBitmap(src); }
        catch (e2) { reject(e2); return; }
      }
      Promise.resolve(pending).then(resolve, function () {
        try { Promise.resolve(createImageBitmap(src)).then(resolve, reject); }
        catch (e3) { reject(e3); }
      });
    });
  }

  function loadImageEl(src, bytes, type) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(src);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        resolve({
          source: img,
          width: img.naturalWidth || img.width,
          height: img.naturalHeight || img.height,
          bytes: bytes,
          type: type,
          close: function () {}
        });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('Could not read that photo.'));
      };
      img.src = url;
    });
  }

  function measure(src) {
    if (!src) return Promise.reject(new Error('Could not read that photo.'));
    if (typeof src.getContext === 'function' && src.width && src.height) {
      return Promise.resolve({
        source: src,
        width: src.width | 0,
        height: src.height | 0,
        bytes: 0,
        type: '',
        close: function () {}
      });
    }
    if (typeof ImageBitmap !== 'undefined' && src instanceof ImageBitmap) {
      return Promise.resolve({
        source: src,
        width: src.width,
        height: src.height,
        bytes: 0,
        type: '',
        close: function () { if (src.close) src.close(); }
      });
    }
    var bytes = src.size || 0;
    var type = String(src.type || '').toLowerCase();
    if (typeof createImageBitmap === 'function') {
      return tryBitmap(src).then(function (bmp) {
        return {
          source: bmp,
          width: bmp.width,
          height: bmp.height,
          bytes: bytes,
          type: type,
          close: function () { if (bmp.close) bmp.close(); }
        };
      }).catch(function () { return loadImageEl(src, bytes, type); });
    }
    return loadImageEl(src, bytes, type);
  }

  function hasAlpha(ctx, w, h) {
    var data;
    try { data = ctx.getImageData(0, 0, w, h).data; } catch (e) { return false; }
    var step = w * h > 1500000 ? 16 : 4;
    for (var i = 3; i < data.length; i += step) {
      if (data[i] < 250) return true;
    }
    return false;
  }

  function canvasBlob(canvas, type, quality) {
    if (LE.toBlob) return LE.toBlob(canvas, type, quality);
    return new Promise(function (resolve, reject) {
      if (!canvas.toBlob) { reject(new Error('Could not compress that photo.')); return; }
      canvas.toBlob(function (blob) {
        if (!blob) reject(new Error('Could not compress that photo.'));
        else resolve(blob);
      }, type, quality);
    });
  }

  function compress(src, opts) {
    opts = opts || {};
    var maxEdge = opts.maxEdge == null ? defaultMax() : Math.round(Number(opts.maxEdge));
    if (!isFinite(maxEdge) || maxEdge < 64) maxEdge = defaultMax();
    var quality = opts.quality == null ? 0.82 : Number(opts.quality);
    if (!isFinite(quality)) quality = 0.82;
    quality = Math.max(0.05, Math.min(1, quality));
    return measure(src).then(function (info) {
      var edge = Math.max(info.width, info.height);
      var jpeg = info.type === 'image/jpeg' || info.type === 'image/jpg' || info.type === 'image/pjpeg';
      if (jpeg && edge <= maxEdge && info.bytes && info.bytes <= SKIP_BYTES && src && typeof src.size === 'number') {
        info.close();
        return { blob: src, width: info.width, height: info.height, type: 'image/jpeg' };
      }
      var scale = edge > maxEdge ? maxEdge / edge : 1;
      var tw = Math.max(1, Math.round(info.width * scale));
      var th = Math.max(1, Math.round(info.height * scale));
      if (tw > 8192 || th > 8192) {
        var fit = Math.min(8192 / tw, 8192 / th);
        tw = Math.max(1, Math.round(tw * fit));
        th = Math.max(1, Math.round(th * fit));
      }
      var canvas = global.document.createElement('canvas');
      canvas.width = tw;
      canvas.height = th;
      var ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(info.source, 0, 0, tw, th);
      info.close();
      var alpha = hasAlpha(ctx, tw, th);
      var type = alpha ? 'image/png' : 'image/jpeg';
      return canvasBlob(canvas, type, alpha ? undefined : quality).then(function (blob) {
        return { blob: blob, width: tw, height: th, type: type };
      });
    });
  }

  function sourceOf(hit) {
    var out = {
      provider: String(hit.provider || ''),
      photographer: String(hit.photographer || ''),
      pageUrl: String(hit.pageUrl || ''),
      license: String(hit.license || ''),
      attribution: String(hit.attribution || '')
    };
    if (hit.photographerUrl) out.photographerUrl = String(hit.photographerUrl);
    if (hit.licenseUrl) out.licenseUrl = String(hit.licenseUrl);
    return out;
  }

  function fileBase(hit) {
    var base = String(hit.photographer || hit.provider || 'photo').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '');
    return (base || 'photo').slice(0, 48);
  }

  /* Unsplash API guideline: report a real download. Fire and forget; never breaks the import. */
  function pingDownload(hit) {
    try {
      if (!hit || hit.provider !== 'unsplash' || !hit.downloadLocation) return;
      var loc = String(hit.downloadLocation);
      if (loc.indexOf(UNSPLASH_API) !== 0) return;
      var key = rawKey(keys().unsplash);
      if (!key) return;
      var p = fetch(loc, {
        method: 'GET',
        headers: unsplashAuth(key),
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store'
      });
      if (p && p.then) p.then(function (res) {
        if (res && res.body && res.body.cancel) { try { res.body.cancel(); } catch (e) {} }
      }, function () {});
    } catch (e2) {}
  }

  /* ---------- SVG hits (Iconify, Openverse SVG files, Pixabay vectorURL) ---------- */
  function svgSize(markup) {
    var vb = /<svg\b[^>]*\sviewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(markup);
    var w = 0, h = 0;
    if (vb) { w = Number(vb[1]); h = Number(vb[2]); }
    if (!(w > 0 && h > 0)) {
      var mw = /<svg\b[^>]*\swidth\s*=\s*["']\s*([\d.]+)/i.exec(markup);
      var mh = /<svg\b[^>]*\sheight\s*=\s*["']\s*([\d.]+)/i.exec(markup);
      w = mw ? Number(mw[1]) : 0;
      h = mh ? Number(mh[1]) : 0;
    }
    if (!(w > 0 && h > 0)) { w = 24; h = 24; }
    return { width: w, height: h };
  }

  /* Sanitised with LE.project.sanitizeSvg (no script, handlers, foreignObject or outside references); '' if unsafe. */
  function cleanSvg(text) {
    text = String(text || '');
    var start = text.search(/<svg[\s>]/i);
    if (start < 0) return '';
    text = text.slice(start);
    if (!/<\/svg>\s*$/i.test(text.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+$/, ''))) return '';
    if (LE.project && typeof LE.project.sanitizeSvg === 'function') return LE.project.sanitizeSvg(text) || '';
    if (/<script|<foreignObject|\son\w+\s*=|javascript:|xlink:href\s*=\s*["'](?!#)|\shref\s*=\s*["'](?!#)/i.test(text)) return '';
    return text;
  }

  function fetchSvg(url) {
    return pull(String(url), MAX_SVG).then(function (blob) {
      var type = String(blob.type || '');
      if (type && !/svg|xml|text\/plain|octet-stream/i.test(type)) throw new Error('That file is not an SVG.');
      return blob.text ? blob.text() : new Response(blob).text();
    }).then(function (text) {
      var clean = cleanSvg(text);
      if (!clean) throw new Error('That SVG could not be read safely.');
      return clean;
    });
  }

  /* An SVG drawn to a PNG (photo slots, the background, downloads): sharper than the library's preview. */
  function rasterSvg(markup, maxEdge) {
    var size = svgSize(markup);
    var scale = maxEdge / Math.max(size.width, size.height);
    var w = Math.max(1, Math.round(size.width * scale));
    var h = Math.max(1, Math.round(size.height * scale));
    var sized = markup.replace(/<svg\b([^>]*)>/i, function (_, attrs) {
      attrs = attrs.replace(/\swidth\s*=\s*(['"])[^'"]*\1/i, '').replace(/\sheight\s*=\s*(['"])[^'"]*\1/i, '');
      if (!/\sxmlns=/.test(attrs)) attrs = ' xmlns="http://www.w3.org/2000/svg"' + attrs;
      return '<svg' + attrs + ' width="' + w + '" height="' + h + '">';
    });
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(new Blob([sized], { type: 'image/svg+xml;charset=utf-8' }));
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var canvas = global.document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        canvas.toBlob(function (blob) { if (blob) resolve({ blob: blob, width: w, height: h }); else reject(new Error('Could not draw that SVG.')); }, 'image/png');
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Could not draw that SVG.')); };
      img.src = url;
    });
  }

  /* importHit(hit) → a picture File, as for every photo. A hit with svgUrl (Iconify, Openverse SVG, Pixabay vectorURL):
     importHit(hit, { as: 'svg' }) resolves { svg (sanitised), width, height, source, mono, name } for an editable SVG layer;
     without it the SVG is drawn to a PNG. */
  function importHit(hit, opts) {
    hit = hit || {};
    opts = opts || {};
    if (hit.svgUrl) {
      var src = sourceOf(hit);
      return fetchSvg(hit.svgUrl).then(function (markup) {
        if (opts.as === 'svg') {
          var size = svgSize(markup);
          return { svg: markup, width: size.width, height: size.height, type: 'image/svg+xml', source: src, mono: hit.mono === true, name: String(hit.alt || hit.photographer || 'Vector').replace(/ icon$/, '').slice(0, 60) };
        }
        return rasterSvg(markup, defaultMax()).then(function (out) {
          var file = new File([out.blob], fileBase(hit) + '.png', { type: 'image/png', lastModified: Date.now() });
          file.source = src;
          file.width = out.width;
          file.height = out.height;
          return { file: file, blob: file, width: out.width, height: out.height, type: 'image/png', source: src };
        });
      });
    }
    return importRaster(hit);
  }

  function importRaster(hit) {
    var maxEdge = defaultMax();
    var primary = sizedImportUrl(hit, maxEdge);
    var thumb = hit.thumb && hit.thumb !== primary ? hit.thumb : '';
    if (!primary && thumb) { primary = thumb; thumb = ''; }
    if (!primary) return Promise.reject(new Error('That photo has no file to import.'));
    return fetchBlob(primary, { maxBytes: MAX_FETCH, fallback: thumb }).then(function (blob) {
      return compress(blob, { maxEdge: maxEdge, quality: 0.82 });
    }).then(function (out) {
      var type = out.type || 'image/jpeg';
      var file = new File([out.blob], fileBase(hit) + (type === 'image/png' ? '.png' : '.jpg'), { type: type, lastModified: Date.now() });
      var source = sourceOf(hit);
      file.source = source;
      file.width = out.width;
      file.height = out.height;
      pingDownload(hit);
      return { file: file, blob: file, width: out.width, height: out.height, type: type, source: source };
    });
  }

  /* One test request with a pasted key, only when the person presses Verify. The key is not saved here and a
     rejection never clears the saved one. Resolves { ok: true, total } or rejects with { status, message }. */
  function verify(provider, key) {
    key = rawKey(key);
    var fail = function (status, msg) { var e = new Error(msg); e.status = status; e.provider = provider; return e; };
    if (!PROVIDER_META[provider] || provider === 'openverse') return Promise.reject(fail(0, 'This source does not use a key.'));
    if (!key) return Promise.reject(fail(0, 'Paste the key first.'));
    if (key.length > 200 || /\s/.test(key)) return Promise.reject(fail(0, 'That does not look like a key. Copy it again, without spaces.'));
    var url, headers = { Accept: 'application/json' };
    if (provider === 'pixabay') url = 'https://pixabay.com/api/?key=' + encodeURIComponent(key) + '&q=nature&image_type=photo&safesearch=true&per_page=3';
    else if (provider === 'pexels') { url = 'https://api.pexels.com/v1/search?query=nature&per_page=1'; headers.Authorization = key; }
    else { url = UNSPLASH_API + 'search/photos?query=nature&per_page=1&content_filter=high'; headers = unsplashAuth(key); }
    return apiFetch(url, { headers: headers, provider: provider }).then(function (res) {
      var badKey = provider === 'pixabay' && res.data && typeof res.data.error === 'string' && /key/i.test(res.data.error);
      if (res.status === 401 || res.status === 403 || badKey || (provider === 'pixabay' && res.status === 400)) {
        throw fail(401, PROVIDER_META[provider].name + ' did not accept this key. Check that you copied all of it.');
      }
      if (res.status === 429) throw fail(429, PROVIDER_META[provider].name + ' says too many requests right now. The key may still be fine: try again in a minute.');
      if (!res.ok || !res.data) throw fail(res.status || 0, 'Could not reach ' + PROVIDER_META[provider].name + '. Check the connection and try again.');
      var total = provider === 'pixabay' ? res.data.totalHits : provider === 'pexels' ? res.data.total_results : res.data.total;
      return { ok: true, total: Number(total) || 0 };
    }, function () {
      throw fail(0, 'Could not reach ' + PROVIDER_META[provider].name + '. Check the connection and try again.');
    });
  }

  /* One question for every online library (owner, 19 Nov 2026): "Search online libraries too?" is asked once, remembered on
     this device in localStorage le-online-libs ("allow" or "deny"), and changed in Settings. Until it is "allow", the studio
     sends no search to any library (the UI checks consent() before it calls search). */
  var CONSENT = 'le-online-libs';
  function consent() {
    try { var v = JSON.parse(global.localStorage.getItem(CONSENT) || 'null'); return v === 'allow' || v === 'deny' ? v : ''; } catch (e) { return ''; }
  }
  function setConsent(v) {
    v = v === 'allow' || v === 'deny' ? v : '';
    try { if (v) global.localStorage.setItem(CONSENT, JSON.stringify(v)); else global.localStorage.removeItem(CONSENT); } catch (e) {}
    try { global.dispatchEvent(new CustomEvent('le-online-libs', { detail: { value: v } })); } catch (e2) {}
    return v;
  }

  LE.stock = {
    consent: consent,
    setConsent: setConsent,
    verify: verify,
    colors: function () { return ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'brown', 'black', 'white', 'gray', 'bw']; },
    colorFor: colorParam,
    providers: providers,
    quota: quota,
    keys: keys,
    setKeys: function (partial) { return setKeys(partial); },
    search: search,
    peek: peek,
    pending: pending,
    clear: clear,
    clearErrors: clearErrors,
    error: errorOf,
    cooldown: coolingLeft,
    /* Is this library resting because of the anonymous Openverse budget (not because the library said so)? */
    coolingBy: function (provider) { return coolingLeft(provider) ? coolBy[provider] || 'server' : ''; },
    budget: budget,
    anonymous: anonOpenverse,
    maxAge: function (provider) { return AGE[provider] || DAY_MS; },
    cacheInfo: function () { return Store.info(); },
    clearCache: clearCache,
    purgeCache: function () { return Store.purge(); },
    /* Tests and tuning: time limits, pause before the retry, cache life (ms; 0 = each library's own); _tune({ reset: true })
       also empties the cache (memory and this device's store). _tune({ age: { pixabay: ms } }) changes a library's age. */
    _tune: function (o) {
      o = o || {};
      Object.keys(TUNE).forEach(function (k) { if (isFinite(Number(o[k]))) TUNE[k] = Number(o[k]); });
      if (o.age) Object.keys(o.age).forEach(function (k) { if (AGE[k] && isFinite(Number(o.age[k]))) AGE[k] = Number(o.age[k]); });
      if (isFinite(Number(o.storeBytes))) STORE_BYTES = Number(o.storeBytes);
      if (o.reset) { clearCache(); }
      return Object.assign({ age: Object.assign({}, AGE), storeBytes: STORE_BYTES }, TUNE);
    },
    _store: Store,
    registerOpenverse: registerOpenverse,
    tokenOpenverse: tokenOpenverse,
    rateLimit: rateLimit,
    sizedImportUrl: sizedImportUrl,
    fetchBlob: fetchBlob,
    compress: compress,
    importHit: importHit,
    /* The store's answers are back in memory (peek sees them): resolves once loaded. */
    ready: function () { return Store.load(); }
  };
  /* Earlier answers come back into memory now; expired ones go while the browser is idle (and again every hour). */
  Store.load();
  setInterval(function () { idle(function () { Store.purge(); }); }, 60 * 60 * 1000);
  /* The storage manager and "Forget what I use" cleared the store (LE.clearStockCache): memory follows. */
  global.addEventListener('le-stock-cache-cleared', function () { dropCache(''); flights = {}; });
})(window);
