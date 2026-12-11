/* JustEdit CV and résumé, part 1 of 4: data (docs/RESUME.md).
   LE.resume: the résumé document (plain data, no markup), sections and their standard headings, a sample, sanitising,
   rich text (a tiny markup: lines, "- " bullets, **bold**, *italic*), dates, the ATS check, job-description keyword
   match, plain-text and JSON Resume export/import, and the on-device store (localStorage "le-resume-v1").
   No DOM. ES2018. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};

  /* ---------- limits ---------- */
  var MAX = { str: 400, long: 4000, items: 30, sections: 16, links: 8, drafts: 20, photo: 400000 };

  /* ---------- sections: the headings an applicant tracking system expects ---------- */
  var TYPES = {
    experience: { title: 'Experience', item: 'job', blurb: 'Jobs, internships, freelance work', alt: ['Work experience', 'Professional experience', 'Employment history'] },
    education: { title: 'Education', item: 'school', blurb: 'Degrees, schools, courses', alt: ['Education and training', 'Academic background'] },
    skills: { title: 'Skills', item: 'skill', blurb: 'Grouped skills and tools', alt: ['Technical skills', 'Core skills', 'Key skills'] },
    projects: { title: 'Projects', item: 'project', blurb: 'Personal or work projects', alt: ['Selected projects', 'Key projects'] },
    certifications: { title: 'Certifications', item: 'cert', blurb: 'Licences and certificates', alt: ['Licences and certifications', 'Certificates'] },
    awards: { title: 'Awards', item: 'award', blurb: 'Prizes, honours, scholarships', alt: ['Honours and awards', 'Achievements'] },
    languages: { title: 'Languages', item: 'language', blurb: 'Languages and how well', alt: [] },
    publications: { title: 'Publications', item: 'pub', blurb: 'Papers, articles, talks', alt: ['Publications and talks', 'Research'] },
    volunteer: { title: 'Volunteering', item: 'job', blurb: 'Unpaid and community work', alt: ['Volunteer experience', 'Community'] },
    interests: { title: 'Interests', item: 'text', blurb: 'A short line about you', alt: ['Hobbies'] },
    references: { title: 'References', item: 'ref', blurb: 'People who can vouch for you', alt: [] },
    custom: { title: 'Additional information', item: 'entry', blurb: 'Anything else, your own heading', alt: [] }
  };
  var ORDER = ['experience', 'education', 'skills', 'projects', 'certifications', 'awards', 'languages', 'publications', 'volunteer', 'interests', 'references', 'custom'];
  /* headings an ATS reads reliably (lower case, for the check) */
  var STANDARD = {};
  ORDER.forEach(function (k) { [TYPES[k].title].concat(TYPES[k].alt).forEach(function (t) { STANDARD[t.toLowerCase()] = k; }); });
  ['summary', 'profile', 'professional summary', 'about me', 'objective', 'career objective', 'contact', 'personal details', 'personal information'].forEach(function (t) { STANDARD[t] = 'top'; });

  /* item fields per kind: [key, label, kind] (kind: line | long | date | level) */
  var FIELDS = {
    job: [['role', 'Job title'], ['org', 'Company'], ['location', 'Location'], ['start', 'Start', 'date'], ['end', 'End', 'date'], ['text', 'What you did and achieved', 'long']],
    school: [['degree', 'Degree or course'], ['org', 'School or university'], ['location', 'Location'], ['start', 'Start', 'date'], ['end', 'End', 'date'], ['score', 'Grade or score'], ['text', 'Details', 'long']],
    skill: [['name', 'Group'], ['items', 'Skills, separated by commas', 'long'], ['level', 'Level', 'level']],
    project: [['name', 'Project'], ['role', 'Your role'], ['link', 'Link'], ['start', 'Start', 'date'], ['end', 'End', 'date'], ['text', 'What it is and what you did', 'long']],
    cert: [['name', 'Certificate'], ['org', 'Issued by'], ['end', 'Date', 'date'], ['link', 'Credential ID or link']],
    award: [['name', 'Award'], ['org', 'Given by'], ['end', 'Date', 'date'], ['text', 'Why', 'long']],
    language: [['name', 'Language'], ['level', 'Level', 'level']],
    pub: [['name', 'Title'], ['org', 'Where published'], ['end', 'Date', 'date'], ['link', 'Link'], ['text', 'Note', 'long']],
    text: [['text', 'Text', 'long']],
    ref: [['name', 'Name'], ['role', 'Job title and company'], ['contact', 'Email or phone'], ['text', 'Note', 'long']],
    entry: [['name', 'Title'], ['org', 'Subtitle'], ['location', 'Place'], ['start', 'Start', 'date'], ['end', 'End', 'date'], ['text', 'Details', 'long']]
  };
  var LEVELS = ['', 'Beginner', 'Intermediate', 'Advanced', 'Expert'];
  var LANG_LEVELS = ['', 'Basic', 'Conversational', 'Professional', 'Fluent', 'Native'];

  /* ---------- small helpers ---------- */
  var uidN = 0;
  function uid(p) { uidN = (uidN + 1) % 1e6; return (p || 'r') + Date.now().toString(36) + uidN.toString(36) + Math.random().toString(36).slice(2, 6); }
  function str(v, n) { v = v == null ? '' : String(v); v = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F‪-‮⁦-⁩]/g, ''); return v.length > (n || MAX.str) ? v.slice(0, n || MAX.str) : v; }
  function bool(v) { return v === true || v === 'true' || v === 1; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k) && k !== '__proto__' && k !== 'constructor' && k !== 'prototype'; }

  /* ---------- dates: stored "YYYY-MM", "YYYY" or free text; "present" for an ongoing role ---------- */
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function fmtDate(v, style) {
    v = String(v || '').trim();
    if (!v) return '';
    if (/^(present|current|now|today)$/i.test(v)) return 'Present';
    var m = /^(\d{4})-(\d{1,2})$/.exec(v);
    if (m) {
      var mo = Math.max(1, Math.min(12, parseInt(m[2], 10))) - 1;
      if (style === 'num') return ('0' + (mo + 1)).slice(-2) + '/' + m[1];
      if (style === 'long') return MONTHS_LONG[mo] + ' ' + m[1];
      if (style === 'year') return m[1];
      return MONTHS[mo] + ' ' + m[1];
    }
    return v;
  }
  function range(it, style) {
    var a = fmtDate(it.start, style), b = it.current ? 'Present' : fmtDate(it.end, style);
    if (a && b) return a === b ? a : a + ' – ' + b;
    return a || b;
  }

  /* ---------- rich text ---------- */
  /* parse(text) -> [{ li: bool, runs: [{ t, b, i }] }]. Markup: one block per line; "- ", "* " or "• " starts a bullet;
     **bold** and *italic* (or _italic_). Nothing else is markup, so pasted text can never inject anything. */
  function inline(s) {
    var out = [], b = false, i = false, buf = '';
    var push = function () { if (buf) { out.push({ t: buf, b: b, i: i }); buf = ''; } };
    for (var k = 0; k < s.length; k++) {
      var c = s[k];
      if (c === '\\' && k + 1 < s.length && /[*_\\]/.test(s[k + 1])) { buf += s[k + 1]; k++; continue; }
      if (c === '*' && s[k + 1] === '*') { push(); b = !b; k++; continue; }
      if ((c === '*' || c === '_') && (i || /\S/.test(s[k + 1] || '')) && !(c === '_' && /\w/.test(s[k - 1] || '') && /\w/.test(s[k + 1] || ''))) { push(); i = !i; continue; }
      buf += c;
    }
    push();
    return out;
  }
  function parse(text) {
    return String(text || '').split(/\r?\n/).map(function (line) {
      var li = /^\s*(?:[-*•●▪–]\s+)/.test(line);
      var body = li ? line.replace(/^\s*(?:[-*•●▪–]\s+)/, '') : line;
      return { li: li, runs: inline(body.trim()) };
    }).filter(function (b) { return b.runs.length; });
  }
  function plain(text) { return parse(text).map(function (b) { return (b.li ? '• ' : '') + b.runs.map(function (r) { return r.t; }).join(''); }).join('\n'); }
  function bulletsOf(text) { return parse(text).filter(function (b) { return b.li; }).length; }

  /* ---------- documents ---------- */
  function section(type, extra) {
    var T = TYPES[type] || TYPES.custom;
    return Object.assign({ id: uid('s'), type: TYPES[type] ? type : 'custom', title: T.title, hidden: false, items: [] }, extra || {});
  }
  function item(type, extra) { return Object.assign({ id: uid('i') }, extra || {}); }
  function blank() {
    return {
      v: 1, id: uid('cv'), kind: 'resume', design: 'meridian-cv', accent: '', paper: 'A4', scale: 1, dateStyle: 'short', spacing: 'normal',
      font: '', photo: { src: '', shape: 'circle', show: true }, sampleMark: false,
      basics: { name: '', title: '', email: '', phone: '', location: '', links: [] },
      summaryTitle: 'Summary', summary: '',
      sections: [section('experience'), section('education'), section('skills')],
      job: '', updated: Date.now(), created: Date.now()
    };
  }
  function sample() {
    var doc = blank();
    doc.sampleMark = true;
    doc.basics = {
      name: 'Maya Raman', title: 'Senior Product Designer', email: 'maya.raman@example.com', phone: '+91 98765 43210',
      location: 'Bengaluru, India', links: [{ label: 'Portfolio', url: 'mayaraman.example.com' }, { label: 'LinkedIn', url: 'linkedin.com/in/maya-raman-example' }]
    };
    doc.summary = 'Product designer with 8 years of experience shaping **fintech and health apps** used by millions. I turn research into simple flows, build design systems that teams adopt, and work closely with engineering to ship and measure.';
    doc.sections = [
      section('experience', { items: [
        item('job', { role: 'Senior Product Designer', org: 'Northwind Health', location: 'Bengaluru', start: '2022-04', end: '', current: true,
          text: '- Led the redesign of appointment booking; completed bookings rose **18%** in two quarters\n- Built and documented a design system of 60 components now used by 5 product teams\n- Ran 40+ user interviews a year and turned findings into a shared research library' }),
        item('job', { role: 'Product Designer', org: 'Ledgerly Payments', location: 'Mumbai', start: '2019-01', end: '2022-03',
          text: '- Designed the merchant onboarding flow, cutting drop-off from 34% to 21%\n- Partnered with 12 engineers to ship a dashboard used daily by 90,000 merchants\n- Introduced accessibility reviews; every release since meets WCAG 2.1 AA contrast' }),
        item('job', { role: 'UX Designer', org: 'Studio Kaveri', location: 'Chennai', start: '2016-07', end: '2018-12',
          text: '- Delivered web and mobile projects for 15 clients in retail and education\n- Prototyped and tested concepts weekly with real users' })
      ] }),
      section('education', { items: [
        item('school', { degree: 'B.Des. Interaction Design', org: 'National Institute of Design', location: 'Ahmedabad', start: '2012-07', end: '2016-05', score: 'First class with distinction', text: '' })
      ] }),
      section('skills', { items: [
        item('skill', { name: 'Design', items: 'Product design, Interaction design, Design systems, Prototyping, Usability testing', level: 4 }),
        item('skill', { name: 'Tools', items: 'Figma, FigJam, Framer, Maze, Notion, Jira', level: 4 }),
        item('skill', { name: 'Collaboration', items: 'Workshops, Stakeholder management, Mentoring', level: 3 })
      ] }),
      section('certifications', { items: [item('cert', { name: 'Certified Usability Analyst', org: 'Human Factors International', end: '2020-09' })] }),
      section('languages', { items: [item('language', { name: 'English', level: 4 }), item('language', { name: 'Tamil', level: 5 }), item('language', { name: 'Hindi', level: 3 })] })
    ];
    return doc;
  }

  function sanText(v, n) { return str(v, n || MAX.long); }
  function sanItem(it) {
    var o = { id: str(it.id || uid('i'), 40) };
    ['role', 'org', 'location', 'start', 'end', 'degree', 'score', 'name', 'link', 'contact'].forEach(function (k) { if (it[k] != null) o[k] = str(it[k]); });
    if (it.items != null) o.items = sanText(it.items, 1200);
    if (it.text != null) o.text = sanText(it.text);
    if (it.current != null) o.current = bool(it.current);
    if (it.hidden != null) o.hidden = bool(it.hidden);
    if (it.level != null) { var l = parseInt(it.level, 10); o.level = isFinite(l) ? Math.max(0, Math.min(5, l)) : 0; }
    return o;
  }
  function sanitize(doc) {
    doc = doc && typeof doc === 'object' ? doc : {};
    var b = blank();
    var o = {
      v: 1, id: str(doc.id || b.id, 60), kind: 'resume',
      design: /^[a-z0-9-]{2,40}$/.test(doc.design || '') ? doc.design : b.design,
      accent: /^#[0-9a-f]{6}$/i.test(doc.accent || '') ? doc.accent.toUpperCase() : '',
      paper: doc.paper === 'Letter' ? 'Letter' : 'A4',
      scale: Math.max(0.8, Math.min(1.2, Number(doc.scale) || 1)),
      dateStyle: ['short', 'long', 'num', 'year'].indexOf(doc.dateStyle) >= 0 ? doc.dateStyle : 'short',
      spacing: ['compact', 'normal', 'airy'].indexOf(doc.spacing) >= 0 ? doc.spacing : 'normal',
      fit: ['auto', 'one', 'off'].indexOf(doc.fit) >= 0 ? doc.fit : 'auto',
      font: /^[A-Za-z0-9 ]{0,40}$/.test(doc.font || '') ? (doc.font || '') : '',
      sampleMark: bool(doc.sampleMark),
      summaryTitle: str(doc.summaryTitle || 'Summary', 60),
      summary: sanText(doc.summary),
      job: sanText(doc.job, 12000),
      updated: Number(doc.updated) || Date.now(), created: Number(doc.created) || Date.now()
    };
    var p = doc.photo || {};
    var src = typeof p.src === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(p.src) && p.src.length <= MAX.photo ? p.src : '';
    o.photo = { src: src, shape: ['circle', 'rounded', 'square'].indexOf(p.shape) >= 0 ? p.shape : 'circle', show: p.show !== false };
    var bs = doc.basics || {};
    o.basics = { name: str(bs.name, 120), title: str(bs.title, 160), email: str(bs.email, 160), phone: str(bs.phone, 60), location: str(bs.location, 160), links: [] };
    (Array.isArray(bs.links) ? bs.links : []).slice(0, MAX.links).forEach(function (l) { if (l && (l.url || l.label)) o.basics.links.push({ label: str(l.label, 40), url: str(l.url, 300) }); });
    o.sections = [];
    (Array.isArray(doc.sections) ? doc.sections : b.sections).slice(0, MAX.sections).forEach(function (s) {
      if (!s || typeof s !== 'object') return;
      var type = own(TYPES, s.type) ? s.type : 'custom';
      o.sections.push({ id: str(s.id || uid('s'), 40), type: type, title: str(s.title || TYPES[type].title, 60), hidden: bool(s.hidden), side: s.side === 'main' || s.side === 'side' ? s.side : '',
        items: (Array.isArray(s.items) ? s.items : []).slice(0, MAX.items).filter(function (x) { return x && typeof x === 'object'; }).map(sanItem) });
    });
    return o;
  }

  /* ---------- what counts as filled ---------- */
  function itemText(it) { return ['role', 'degree', 'name', 'org', 'location', 'items', 'text', 'score', 'link', 'contact'].map(function (k) { return it[k] || ''; }).join(' ').trim(); }
  function visible(doc) {
    return doc.sections.filter(function (s) { return !s.hidden && s.items.some(function (it) { return !it.hidden && itemText(it); }); });
  }
  function words(doc) { return allText(doc).split(/\s+/).filter(Boolean).length; }

  /* ---------- plain text, in reading order (what a parser should see) ---------- */
  function allText(doc) {
    var B = doc.basics, out = [];
    out.push(B.name, B.title, [B.email, B.phone, B.location].filter(Boolean).join(' | '), B.links.map(function (l) { return (l.label ? l.label + ': ' : '') + l.url; }).join(' | '));
    if (doc.summary) { out.push('', (doc.summaryTitle || 'Summary').toUpperCase(), plain(doc.summary)); }
    visible(doc).forEach(function (s) {
      out.push('', s.title.toUpperCase());
      s.items.forEach(function (it) {
        if (it.hidden || !itemText(it)) return;
        var t = TYPES[s.type].item;
        var dates = range(it, doc.dateStyle);
        if (t === 'job') out.push([it.role, it.org].filter(Boolean).join(', ') + (it.location ? ' | ' + it.location : '') + (dates ? ' | ' + dates : ''));
        else if (t === 'school') out.push([it.degree, it.org].filter(Boolean).join(', ') + (it.location ? ' | ' + it.location : '') + (dates ? ' | ' + dates : '') + (it.score ? ' | ' + it.score : ''));
        else if (t === 'skill') out.push((it.name ? it.name + ': ' : '') + (it.items || ''));
        else if (t === 'language') out.push(it.name + (it.level ? ' (' + LANG_LEVELS[it.level] + ')' : ''));
        else if (t === 'text') out.push(plain(it.text));
        else out.push([it.name, it.role, it.org].filter(Boolean).join(', ') + (dates ? ' | ' + dates : '') + (it.link ? ' | ' + it.link : '') + (it.contact ? ' | ' + it.contact : ''));
        if (it.text && t !== 'text') out.push(plain(it.text));
      });
    });
    return out.filter(function (x, i) { return x != null && !(x === '' && out[i - 1] === ''); }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  /* ---------- job description match ---------- */
  var STOP = ('a an and are as at be been but by can could did do does for from had has have he her his how i if in into is it its just may me more most my no not of on one or our out over per she should so some such than that the their them then there these they this to too under up us very was we were what when where which while who will with would you your ' +
    'about across after all also any able ability etc using use used within without work working worked job role team teams strong good great new years year experience experienced including include includes required requirements preferred plus well must looking candidate candidates position opportunity company ensure help join responsible responsibilities skills skill knowledge understanding day days like make based level related other others across ' +
    'hiring hire essential own owns run runs ideal ideally bonus nice love passionate fast paced environment excellent exceptional great grow growth culture benefits salary apply applicants role\'s we\'re you\'ll you\'re offer offers want wants need needs get every each across ability world class best within part full time remote office hybrid location based minimum least one two three four five ' +
    /* everyday words of a job advert that are not skills ("Baker wanted. Fridays and weekends. Plan the day's bake.") */
    'wanted wants seeking seek seeks someone somebody person people anyone everyone please send email cv resume résumé contact call phone today now soon immediately asap start starts starting started available availability ' +
    'monday mondays tuesday tuesdays wednesday wednesdays thursday thursdays friday fridays saturday saturdays sunday sundays weekday weekdays weekend weekends week weeks weekly month months monthly hour hours hourly daily morning mornings afternoon afternoons evening evenings night nights early late ' +
    'january february march april june july august september october november december pay paid rate rates wage wages plan plans busy small large big friendly local happy keen come comes join joining place places thing things way ways lot lots bit really always often sometimes usually ' +
    'here there them those these who whom whose why because both either neither only even still again ever never much many few several around between during before since until upon off down above below').split(' ');
  var SHORT_OK = { ai: 1, ui: 1, ux: 1, qa: 1, ml: 1, hr: 1, pr: 1, bi: 1, go: 1, c: 1, r: 1 };
  var STOPS = {}; STOP.forEach(function (w) { STOPS[w] = 1; });
  function terms(text) {
    var toks = String(text || '').toLowerCase().replace(/[‘’]/g, "'").match(/[a-z0-9][a-z0-9+#./-]*[a-z0-9+#]|[a-z0-9]/g) || [];
    toks = toks.filter(function (t) { return t.length > 2 || SHORT_OK[t]; });
    var c = {};
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i];
      if (!STOPS[t] && !/^\d+$/.test(t)) c[t] = (c[t] || 0) + 1;
      var n = toks[i + 1];
      if (n && !STOPS[t] && !STOPS[n] && !/^\d+$/.test(t) && !/^\d+$/.test(n)) { var bg = t + ' ' + n; c[bg] = (c[bg] || 0) + 1; }
    }
    return c;
  }
  /* keywords(job, doc) -> { score 0..100, found: [], missing: [] } (the 24 strongest job terms) */
  function keywords(job, doc) {
    var jc = terms(job);
    var list = Object.keys(jc).map(function (k) { var bi = k.indexOf(' ') > 0; return { k: k, s: jc[k] * (bi ? 1.6 : 1) + (bi ? 0 : 0) }; })
      .filter(function (x) { return x.k.indexOf(' ') > 0 ? jc[x.k] >= 2 : true; })
      .sort(function (a, b) { return b.s - a.s || a.k.localeCompare(b.k); });
    var picked = [];
    list.forEach(function (x) {
      if (picked.length >= 24) return;
      if (picked.some(function (p) { return p.indexOf(' ') > 0 && p.split(' ').indexOf(x.k) >= 0 && jc[x.k] <= jc[p] + 1; })) return;
      picked.push(x.k);
    });
    var text = ' ' + allText(doc).toLowerCase().replace(/[^a-z0-9+#./ -]+/g, ' ').replace(/\s+/g, ' ') + ' ';
    var found = [], missing = [];
    picked.forEach(function (k) {
      var root = k.replace(/(ing|ed|s)$/, '');
      var hit = text.indexOf(' ' + k + ' ') >= 0 || (root.length > 3 && text.indexOf(' ' + root) >= 0);
      (hit ? found : missing).push(k);
    });
    return { score: picked.length ? Math.round(found.length / picked.length * 100) : 0, found: found, missing: missing, total: picked.length };
  }

  /* ---------- the ATS check ---------- */
  /* check(doc, design) -> [{ id, level: 'ok' | 'warn' | 'fix', text }] (design: the render design, for its ATS rating) */
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function check(doc, design) {
    var out = [], B = doc.basics;
    var add = function (id, level, text) { out.push({ id: id, level: level, text: text }); };
    if (!B.name.trim()) add('name', 'fix', 'Add your full name at the top.');
    if (!B.email.trim()) add('email', 'fix', 'Add an email address: recruiters and tracking systems look for one first.');
    else if (!EMAIL.test(B.email.trim())) add('email', 'fix', 'The email address does not look complete.');
    if (!B.phone.trim()) add('phone', 'warn', 'Add a phone number.');
    else if ((B.phone.match(/\d/g) || []).length < 7) add('phone', 'warn', 'The phone number looks too short.');
    if (!B.location.trim()) add('location', 'warn', 'Add your city and country; many roles are filtered by location.');
    if (!B.title.trim()) add('title', 'warn', 'Add a headline, such as the job title you want.');
    if (!plain(doc.summary).trim()) add('summary', 'warn', 'Add a two or three line summary at the top.');
    var vis = visible(doc);
    var exp = vis.filter(function (s) { return s.type === 'experience'; })[0];
    if (!exp) add('experience', 'warn', 'Add an Experience section (or Projects if you are starting out).');
    if (!vis.some(function (s) { return s.type === 'education'; })) add('education', 'warn', 'Add an Education section.');
    if (!vis.some(function (s) { return s.type === 'skills'; })) add('skills', 'warn', 'Add a Skills section with the words used in job adverts.');
    doc.sections.forEach(function (s) {
      if (s.hidden) return;
      if (!STANDARD[s.title.trim().toLowerCase()]) add('heading-' + s.id, 'warn', '“' + s.title + '” is not a heading tracking systems know. Standard: ' + TYPES[s.type].title + '.');
    });
    if (exp) {
      exp.items.forEach(function (it, i) {
        if (it.hidden) return;
        var nm = it.role || it.org || 'Job ' + (i + 1);
        if (!it.role) add('role-' + it.id, 'fix', 'Add the job title for ' + (it.org || 'job ' + (i + 1)) + '.');
        if (!it.org) add('org-' + it.id, 'warn', 'Add the company for ' + nm + '.');
        if (!it.start) add('start-' + it.id, 'warn', 'Add the start date for ' + nm + '.');
        if (!it.end && !it.current) add('end-' + it.id, 'warn', 'Add the end date for ' + nm + ', or mark it as your current job.');
        var n = bulletsOf(it.text);
        if (!n && plain(it.text).length > 140) add('bullets-' + it.id, 'warn', 'Split the description of ' + nm + ' into bullet points.');
        else if (!plain(it.text).trim()) add('text-' + it.id, 'warn', 'Add two to five results for ' + nm + '.');
        parse(it.text).forEach(function (b) {
          var t = b.runs.map(function (r) { return r.t; }).join('');
          if (t.length > 260) add('long-' + it.id, 'warn', 'A bullet under ' + nm + ' is very long; keep each to one or two lines.');
        });
        if (/^(responsible for|duties included|worked on)/im.test(plain(it.text))) add('verbs-' + it.id, 'warn', 'Start bullets under ' + nm + ' with an action and a result (Led, Built, Cut…), not “Responsible for”.');
      });
    }
    var w = words(doc);
    if (w > 1100) add('length', 'warn', 'About ' + w + ' words: most résumés read best at one or two pages (400 to 800 words).');
    if (w < 150) add('short', 'warn', 'Only about ' + w + ' words: add results and skills so a search can find you.');
    if (/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(allText(doc))) add('emoji', 'warn', 'Emoji can come out as boxes or be dropped by tracking systems.');
    if (design) {
      if (design.ats === 'good') add('columns', 'ok', 'This design has two columns. Its PDF keeps the reading order (top, then main column, then side), and “ATS copy” saves a one-column version for online forms.');
      else add('layout', 'ok', 'One column, real text and standard headings: the safest layout for tracking systems.');
    }
    if (doc.photo.src && doc.photo.show) add('photo', 'ok', 'A photo is fine in India, Europe and much of Asia; leave it out for the US, UK, Canada and Australia, where employers ask for none.');
    add('text', 'ok', 'Every word in the PDF is real, selectable text in embedded fonts; nothing is a picture.');
    var order = { fix: 0, warn: 1, ok: 2 };
    return out.sort(function (a, b) { return order[a.level] - order[b.level]; });
  }
  function score(list) {
    var fix = list.filter(function (x) { return x.level === 'fix'; }).length, warn = list.filter(function (x) { return x.level === 'warn'; }).length;
    return Math.max(0, Math.min(100, 100 - fix * 15 - warn * 5));
  }

  /* ---------- JSON Resume (jsonresume.org schema 1.0) ---------- */
  function iso(v) { v = String(v || ''); return /^\d{4}(-\d{2})?$/.test(v) ? v : ''; }
  function toJsonResume(doc) {
    var B = doc.basics, out = { $schema: 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json',
      basics: { name: B.name, label: B.title, email: B.email, phone: B.phone, summary: plain(doc.summary), location: { address: B.location }, profiles: B.links.map(function (l) { return { network: l.label, url: l.url }; }) } };
    var bullets = function (t) { return parse(t).filter(function (b) { return b.li; }).map(function (b) { return b.runs.map(function (r) { return r.t; }).join(''); }); };
    var para = function (t) { return parse(t).filter(function (b) { return !b.li; }).map(function (b) { return b.runs.map(function (r) { return r.t; }).join(''); }).join('\n'); };
    doc.sections.forEach(function (s) {
      var its = s.items.filter(function (it) { return !it.hidden; });
      if (s.type === 'experience' || s.type === 'volunteer') {
        var key = s.type === 'experience' ? 'work' : 'volunteer';
        out[key] = (out[key] || []).concat(its.map(function (it) {
          var o = { position: it.role, startDate: iso(it.start), endDate: it.current ? '' : iso(it.end), summary: para(it.text), highlights: bullets(it.text), location: it.location };
          o[key === 'work' ? 'name' : 'organization'] = it.org;
          return o;
        }));
      } else if (s.type === 'education') out.education = (out.education || []).concat(its.map(function (it) { return { institution: it.org, studyType: it.degree, area: '', startDate: iso(it.start), endDate: iso(it.end), score: it.score, courses: bullets(it.text) }; }));
      else if (s.type === 'skills') out.skills = (out.skills || []).concat(its.map(function (it) { return { name: it.name, level: LEVELS[it.level] || '', keywords: String(it.items || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean) }; }));
      else if (s.type === 'projects') out.projects = (out.projects || []).concat(its.map(function (it) { return { name: it.name, description: para(it.text), highlights: bullets(it.text), url: it.link, startDate: iso(it.start), endDate: iso(it.end), roles: it.role ? [it.role] : [] }; }));
      else if (s.type === 'certifications') out.certificates = (out.certificates || []).concat(its.map(function (it) { return { name: it.name, issuer: it.org, date: iso(it.end), url: it.link }; }));
      else if (s.type === 'awards') out.awards = (out.awards || []).concat(its.map(function (it) { return { title: it.name, awarder: it.org, date: iso(it.end), summary: plain(it.text) }; }));
      else if (s.type === 'languages') out.languages = (out.languages || []).concat(its.map(function (it) { return { language: it.name, fluency: LANG_LEVELS[it.level] || '' }; }));
      else if (s.type === 'publications') out.publications = (out.publications || []).concat(its.map(function (it) { return { name: it.name, publisher: it.org, releaseDate: iso(it.end), url: it.link, summary: plain(it.text) }; }));
      else if (s.type === 'interests') out.interests = (out.interests || []).concat(its.map(function (it) { return { name: plain(it.text) }; }));
      else if (s.type === 'references') out.references = (out.references || []).concat(its.map(function (it) { return { name: it.name, reference: plain(it.text) }; }));
    });
    return out;
  }
  function joinLines(summary, highlights) {
    var a = String(summary || '').trim(), b = (Array.isArray(highlights) ? highlights : []).map(function (h) { return '- ' + String(h).trim(); }).join('\n');
    return [a, b].filter(Boolean).join('\n');
  }
  function lvl(list, v) { var i = list.map(function (x) { return x.toLowerCase(); }).indexOf(String(v || '').toLowerCase()); return i > 0 ? i : 0; }
  function fromJsonResume(j) {
    j = j && typeof j === 'object' ? j : {};
    var doc = blank(), B = j.basics || {};
    doc.basics = { name: B.name || '', title: B.label || '', email: B.email || '', phone: B.phone || '', location: (B.location && (B.location.address || [B.location.city, B.location.region, B.location.countryCode].filter(Boolean).join(', '))) || '',
      links: (B.profiles || []).map(function (p) { return { label: p.network || '', url: p.url || p.username || '' }; }).concat(B.url ? [{ label: 'Website', url: B.url }] : []) };
    doc.summary = B.summary || '';
    var secs = [];
    var arr = function (x) { return Array.isArray(x) ? x : []; };
    if (arr(j.work).length) secs.push(section('experience', { items: arr(j.work).map(function (w) { return item('job', { role: w.position, org: w.name || w.company, location: w.location, start: w.startDate, end: w.endDate, current: !w.endDate && !!w.startDate, text: joinLines(w.summary, w.highlights) }); }) }));
    if (arr(j.education).length) secs.push(section('education', { items: arr(j.education).map(function (e) { return item('school', { degree: [e.studyType, e.area].filter(Boolean).join(', '), org: e.institution, start: e.startDate, end: e.endDate, score: e.score, text: joinLines('', e.courses) }); }) }));
    if (arr(j.skills).length) secs.push(section('skills', { items: arr(j.skills).map(function (s) { return item('skill', { name: s.name, items: arr(s.keywords).join(', '), level: lvl(LEVELS, s.level) }); }) }));
    if (arr(j.projects).length) secs.push(section('projects', { items: arr(j.projects).map(function (p) { return item('project', { name: p.name, link: p.url, start: p.startDate, end: p.endDate, role: arr(p.roles).join(', '), text: joinLines(p.description, p.highlights) }); }) }));
    if (arr(j.certificates).length) secs.push(section('certifications', { items: arr(j.certificates).map(function (c) { return item('cert', { name: c.name, org: c.issuer, end: c.date, link: c.url }); }) }));
    if (arr(j.awards).length) secs.push(section('awards', { items: arr(j.awards).map(function (a) { return item('award', { name: a.title, org: a.awarder, end: a.date, text: a.summary }); }) }));
    if (arr(j.languages).length) secs.push(section('languages', { items: arr(j.languages).map(function (l) { return item('language', { name: l.language, level: lvl(LANG_LEVELS, l.fluency) }); }) }));
    if (arr(j.publications).length) secs.push(section('publications', { items: arr(j.publications).map(function (p) { return item('pub', { name: p.name, org: p.publisher, end: p.releaseDate, link: p.url, text: p.summary }); }) }));
    if (arr(j.volunteer).length) secs.push(section('volunteer', { items: arr(j.volunteer).map(function (w) { return item('job', { role: w.position, org: w.organization, start: w.startDate, end: w.endDate, text: joinLines(w.summary, w.highlights) }); }) }));
    if (arr(j.interests).length) secs.push(section('interests', { items: [item('text', { text: arr(j.interests).map(function (x) { return x.name; }).filter(Boolean).join(', ') })] }));
    if (arr(j.references).length) secs.push(section('references', { items: arr(j.references).map(function (r) { return item('ref', { name: r.name, text: r.reference }); }) }));
    if (secs.length) doc.sections = secs;
    return sanitize(doc);
  }

  /* ---------- store ---------- */
  var KEY = 'le-resume-v1';
  function readStore() {
    var v = null;
    try { v = JSON.parse(global.localStorage.getItem(KEY) || 'null'); } catch (e) { v = null; }
    if (!v || typeof v !== 'object') v = {};
    return { drafts: Array.isArray(v.drafts) ? v.drafts.slice(0, MAX.drafts).map(sanitize) : [], prefs: v.prefs && typeof v.prefs === 'object' ? v.prefs : {} };
  }
  function writeStore(s) {
    try { global.localStorage.setItem(KEY, JSON.stringify(s)); return true; }
    catch (e) { return false; }
  }
  var store = {
    drafts: function () { return readStore().drafts.sort(function (a, b) { return b.updated - a.updated; }); },
    get: function (id) { return readStore().drafts.filter(function (x) { return x.id === id; })[0] || null; },
    save: function (doc) {
      var s = readStore(); doc = sanitize(doc); doc.updated = Date.now();
      s.drafts = [doc].concat(s.drafts.filter(function (x) { return x.id !== doc.id; })).slice(0, MAX.drafts);
      var ok = writeStore(s);
      if (!ok && doc.photo.src) { doc.photo.src = ''; s.drafts[0] = doc; ok = writeStore(s); return ok ? 'no-photo' : false; }
      return ok;
    },
    remove: function (id) { var s = readStore(); s.drafts = s.drafts.filter(function (x) { return x.id !== id; }); return writeStore(s); },
    prefs: function (patch) {
      var s = readStore();
      if (patch) { Object.keys(patch).forEach(function (k) { if (/^[a-z][a-zA-Z0-9]{0,30}$/.test(k)) s.prefs[k] = patch[k]; }); writeStore(s); }
      return s.prefs;
    }
  };

  function fileBase(doc) {
    var n = (doc.basics.name || 'Resume').replace(/[\\/:*?"<>|\u0000-\u001F]+/g, '').trim().replace(/\s+/g, '-');
    return (n || 'Resume') + '-Resume';
  }

  LE.resume = {
    TYPES: TYPES, ORDER: ORDER, FIELDS: FIELDS, LEVELS: LEVELS, LANG_LEVELS: LANG_LEVELS, STANDARD: STANDARD, MAX: MAX,
    blank: blank, sample: sample, sanitize: sanitize, section: section, item: item, uid: uid, clone: clone,
    parse: parse, plain: plain, inline: inline, fmtDate: fmtDate, range: range, visible: visible, itemText: itemText,
    text: allText, words: words, check: check, score: score, keywords: keywords, terms: terms,
    toJsonResume: toJsonResume, fromJsonResume: fromJsonResume, store: store, fileBase: fileBase
  };
})(typeof window !== 'undefined' ? window : globalThis);
