/* JustEdit mini app: Report card maker (docs/MINIAPPS.md).
   One report page per student from a class list: marks or grades, totals, percentage, grade, rank, skills, attendance,
   remarks, a grading key and signature lines. A class summary sheet for the teacher. Everything is worked out on the
   device from the spec. ES2018, no dependencies. */
(function () {
  'use strict';
  var M = window.LE && window.LE.mini;
  if (!M) return;

  var FONTS = ['Source Serif 4', 'Inter', 'Nunito', 'Lora', 'Poppins', 'Fraunces', 'Merriweather', 'Libre Baskerville', 'EB Garamond', 'Baloo 2', 'Atkinson Hyperlegible', 'Noto Sans Devanagari', 'Noto Serif Devanagari', 'Mukta'];
  var MM = 25.4 / 96;

  /* ---------- words printed on the page ---------- */
  var WORDS = {
    en: { name: 'Name', roll: 'Roll no.', cls: 'Class', dob: 'Date of birth', parent: 'Parent or guardian', attendance: 'Attendance', subject: 'Subject', total: 'Total', grade: 'Grade', points: 'Points', grand: 'Grand total', percentage: 'Percentage', rank: 'Rank', of: 'of', result: 'Result', gpa: 'Grade point average', marks: 'Marks', remark: 'Class teacher\'s remark', key: 'Grading key', date: 'Date of issue', continued: 'continued', summary: 'Class summary', avg: 'Class average', highest: 'Highest', passed: 'passed', page: 'Page', ab: 'AB', overall: 'Overall grade', student: 'Student', area: 'Area', short: 'Short names' },
    hi: { name: 'नाम', roll: 'अनुक्रमांक', cls: 'कक्षा', dob: 'जन्म तिथि', parent: 'अभिभावक', attendance: 'उपस्थिति', subject: 'विषय', total: 'योग', grade: 'ग्रेड', points: 'अंक बिंदु', grand: 'कुल योग', percentage: 'प्रतिशत', rank: 'स्थान', of: 'में से', result: 'परिणाम', gpa: 'ग्रेड औसत', marks: 'अंक', remark: 'कक्षा अध्यापक की टिप्पणी', key: 'ग्रेड तालिका', date: 'जारी करने की तिथि', continued: 'जारी', summary: 'कक्षा सारांश', avg: 'कक्षा औसत', highest: 'सर्वाधिक', passed: 'उत्तीर्ण', page: 'पृष्ठ', ab: 'अनु.', overall: 'समग्र ग्रेड', student: 'विद्यार्थी', area: 'क्षेत्र', short: 'संक्षिप्त नाम' }
  };
  var REMARKS = {
    en: [
      ['{n} has had an outstanding term and sets a fine example in class. Keep it up.', 'Excellent work all round. {n} is curious, careful and always ready to help others.', '{n} has done very well in every subject this term. A pleasure to teach.'],
      ['{n} has worked hard and done very well this term. A little more practice will take the results even higher.', 'A very good term. {n} listens well and takes pride in neat, complete work.', '{n} is a steady, sincere learner and has earned these good results.'],
      ['{n} has made good progress this term. Regular revision at home will help even more.', 'A good effort from {n}. Asking questions in class more often will build confidence.', '{n} is doing well and can do even better with a little daily reading and practice.'],
      ['{n} is trying well and is improving. Some extra practice in the weaker subjects will help.', '{n} has the ability to do better. A fixed study time each day will make a real difference.', 'A fair term for {n}. We will work together on the subjects that need more attention.'],
      ['{n} has passed and is making an effort. Steady daily practice and support at home are needed.', '{n} needs to revise more regularly. With support and practice the results will improve.', '{n} is capable of more. Please check homework daily and encourage reading at home.'],
      ['{n} needs extra support this term. Let us meet to plan how school and home can help together.', '{n} is finding some subjects hard. With patient help and daily practice, progress will come.', '{n} tries in class and needs more time and support. Please meet the class teacher soon.']
    ],
    hi: [
      ['{n} ने इस सत्र में उत्कृष्ट प्रदर्शन किया है। इसी तरह आगे बढ़ते रहें।', '{n} हर विषय में बहुत अच्छा कर रहे हैं और कक्षा में सबकी सहायता करते हैं।', 'बहुत सुंदर कार्य। {n} मेहनती और जिज्ञासु विद्यार्थी हैं।'],
      ['{n} ने मेहनत से बहुत अच्छा परिणाम पाया है। थोड़ा और अभ्यास परिणाम को और बेहतर करेगा।', '{n} का कार्य साफ़ और समय पर होता है। बहुत अच्छा सत्र रहा।', '{n} लगन से पढ़ते हैं और अच्छे परिणाम के अधिकारी हैं।'],
      ['{n} ने अच्छी प्रगति की है। घर पर नियमित दोहराने से और लाभ होगा।', '{n} का प्रयास अच्छा है। कक्षा में प्रश्न पूछने से आत्मविश्वास बढ़ेगा।', '{n} अच्छा कर रहे हैं। प्रतिदिन थोड़ा पढ़ने और अभ्यास से और सुधार होगा।'],
      ['{n} प्रयास कर रहे हैं और सुधार दिख रहा है। कमज़ोर विषयों में अधिक अभ्यास करें।', '{n} और बेहतर कर सकते हैं। प्रतिदिन पढ़ने का एक निश्चित समय रखें।', '{n} के लिए सत्र ठीक रहा। जिन विषयों में कठिनाई है उन पर हम साथ काम करेंगे।'],
      ['{n} उत्तीर्ण हैं और प्रयास कर रहे हैं। प्रतिदिन अभ्यास और घर पर सहयोग आवश्यक है।', '{n} को नियमित दोहराने की आवश्यकता है। सहयोग और अभ्यास से परिणाम सुधरेगा।', '{n} में क्षमता है। कृपया गृहकार्य प्रतिदिन देखें और पढ़ने के लिए प्रोत्साहित करें।'],
      ['{n} को इस सत्र में अतिरिक्त सहयोग की आवश्यकता है। कृपया कक्षा अध्यापक से मिलें।', '{n} को कुछ विषय कठिन लग रहे हैं। धैर्य और प्रतिदिन अभ्यास से प्रगति होगी।', '{n} कक्षा में प्रयास करते हैं और उन्हें अधिक समय और सहयोग चाहिए।']
    ]
  };

  /* ---------- grading scales ---------- */
  function sc(min, grade, label, points) { return { min: min, grade: grade, label: label, points: points }; }
  var SCALE_CBSE = [sc(91, 'A1', 'Outstanding', 10), sc(81, 'A2', 'Excellent', 9), sc(71, 'B1', 'Very good', 8), sc(61, 'B2', 'Good', 7), sc(51, 'C1', 'Above average', 6), sc(41, 'C2', 'Average', 5), sc(33, 'D', 'Fair', 4), sc(0, 'E', 'Needs support', 0)];
  var SCALE_AF = [sc(90, 'A', 'Excellent', 4), sc(80, 'B', 'Good', 3), sc(70, 'C', 'Satisfactory', 2), sc(60, 'D', 'Needs practice', 1), sc(0, 'F', 'Needs support', 0)];
  var SCALE_GPA = [sc(93, 'A', '4.0', 4), sc(90, 'A-', '3.7', 3.7), sc(87, 'B+', '3.3', 3.3), sc(83, 'B', '3.0', 3), sc(80, 'B-', '2.7', 2.7), sc(77, 'C+', '2.3', 2.3), sc(73, 'C', '2.0', 2), sc(65, 'D', '1.0', 1), sc(0, 'F', '0.0', 0)];
  var SCALE_PRIMARY = [sc(85, 'A', 'Excellent', 4), sc(70, 'B', 'Good', 3), sc(50, 'C', 'Developing', 2), sc(0, 'D', 'Needs help', 1)];
  var SCALE_HI = [sc(91, 'क1', 'उत्कृष्ट', 10), sc(81, 'क2', 'अति उत्तम', 9), sc(71, 'ख1', 'बहुत अच्छा', 8), sc(61, 'ख2', 'अच्छा', 7), sc(51, 'ग1', 'संतोषजनक', 6), sc(41, 'ग2', 'सामान्य', 5), sc(33, 'घ', 'उत्तीर्ण', 4), sc(0, 'ङ', 'सुधार आवश्यक', 0)];

  /* ---------- the sums ---------- */
  function fmt(n) { return String(Math.round(n * 100) / 100); }
  function pct1(n) { return (Math.round(n * 10) / 10).toFixed(1); }
  function parseCell(tok) {
    tok = String(tok == null ? '' : tok).trim();
    if (!tok) return { k: 'blank' };
    if (/^(ab|abs|absent|a)(?![a-z])/i.test(tok) || tok === '-' || tok.indexOf('अनु') === 0) return { k: 'ab', v: 0 };
    var m = /^\d+(?:\.\d+)?/.exec(tok);
    if (m) return { k: 'num', v: parseFloat(m[0]) };
    return { k: 'text', t: tok.slice(0, 8) };
  }
  function sortedScale(spec) { return spec.scale.filter(function (g) { return g.grade; }).slice().sort(function (a, b) { return b.min - a.min; }); }
  function gradeFor(scale, pct) {
    if (pct == null || !scale.length) return null;
    var p = Math.round(pct * 10) / 10;
    for (var i = 0; i < scale.length; i++) if (p >= scale[i].min) return scale[i];
    return scale[scale.length - 1];
  }
  function compute(spec) {
    var marksMode = spec.mode === 'marks', scale = sortedScale(spec), ass = marksMode ? spec.assessments : [];
    var fullSum = ass.reduce(function (a, x) { return a + Math.max(0, x.max); }, 0);
    var list = spec.students.map(function (st) {
      var r = { st: st, subs: [], tot: 0, max: 0, has: false, pct: null, grade: null, gpa: null, pass: null, rank: null, level: null };
      var pts = 0, ptsN = 0, allPass = true, lv = 0, lvN = 0;
      spec.subjects.forEach(function (sub, si) {
        var line = String(st.marks[si] == null ? '' : st.marks[si]);
        if (!marksMode) {
          var g = line.trim().slice(0, 16), o = { grade: g, cells: [] };
          if (g) {
            r.has = true;
            for (var q = 0; q < scale.length; q++) if (scale[q].grade.toLowerCase() === g.toLowerCase()) { lv += scale.length > 1 ? 1 - q / (scale.length - 1) : 1; lvN++; break; }
          }
          r.subs.push(o);
          return;
        }
        var toks = line.split(/[,;\/|\t]/), cells = [], tot = 0, mx = 0, counted = 0;
        ass.forEach(function (a, ai) {
          var c = parseCell(toks[ai]);
          cells.push(c);
          if (c.k === 'num' || c.k === 'ab') { tot += c.v; mx += Math.max(0, a.max); counted++; }
        });
        var s = { cells: cells, tot: null, max: null, pct: null, grade: null, own: false };
        if (counted) {
          if (sub.max > 0) { s.own = true; mx = counted === ass.length || fullSum <= 0 ? sub.max : sub.max * mx / fullSum; }
          s.tot = tot; s.max = mx; s.pct = mx > 0 ? tot / mx * 100 : null;
          s.grade = gradeFor(scale, s.pct);
          r.tot += tot; r.max += mx; r.has = true;
          if (s.grade) { pts += M.num(s.grade.points, 0); ptsN++; }
          if (s.pct != null && Math.round(s.pct * 10) / 10 < spec.passMark) allPass = false;
        }
        r.subs.push(s);
      });
      if (marksMode && r.has) {
        r.pct = r.max > 0 ? r.tot / r.max * 100 : null;
        r.grade = gradeFor(scale, r.pct);
        r.gpa = ptsN ? pts / ptsN : null;
        if (r.pct != null) { r.pass = Math.round(r.pct * 10) / 10 >= spec.passMark && (!spec.passEach || allPass); r.level = r.pct; }
      } else if (!marksMode && lvN) r.level = 35 + 60 * lv / lvN;
      return r;
    });
    var ranked = list.filter(function (r) { return r.pct != null; }).sort(function (a, b) { return b.pct - a.pct; });
    ranked.forEach(function (r, i) { r.rank = i && Math.abs(ranked[i - 1].pct - r.pct) < 1e-9 ? ranked[i - 1].rank : i + 1; });
    return { list: list, ranked: ranked.length, scale: scale, marks: marksMode, ass: ass, fullSum: fullSum };
  }
  function firstName(n) { n = String(n || '').trim().split(/\s+/)[0]; return n; }
  function suggest(spec) {
    var c = compute(spec), bank = REMARKS[spec.lang] || REMARKS.en, changed = false;
    var students = spec.students.map(function (st, i) {
      var r = c.list[i];
      if (String(st.remark || '').trim() || r.level == null || !firstName(st.name)) return st;
      var p = r.level, band = p >= 90 ? 0 : p >= 75 ? 1 : p >= 60 ? 2 : p >= 45 ? 3 : (r.pass === false ? 5 : 4);
      if (r.pass === false) band = 5;
      var out = M.clone(st);
      out.remark = bank[band][M.hash(st.name + '|' + i) % 3].replace('{n}', firstName(st.name));
      changed = true;
      return out;
    });
    return changed ? { students: students } : {};
  }

  /* ---------- paste from a spreadsheet ---------- */
  function parsePaste(text, spec) {
    var lines = String(text || '').split(/\r?\n/).filter(function (l) { return l.trim(); });
    if (lines.length < 2) return { error: 'Paste a header row and at least one student row.' };
    var tab = lines.some(function (l) { return l.indexOf('\t') >= 0; });
    var rows = lines.map(function (l) { return l.split(tab ? '\t' : ',').map(function (x) { return x.trim().replace(/^"(.*)"$/, '$1'); }); });
    var head = rows[0], idx = { name: -1, roll: -1, dob: -1, parent: -1, attendance: -1, remark: -1 }, subs = [], subCols = [];
    head.forEach(function (h, i) {
      var k = h.toLowerCase();
      if (idx.name < 0 && (/^(name|student)/.test(k) || k === 'नाम')) idx.name = i;
      else if (idx.roll < 0 && (/^roll/.test(k) || k.indexOf('अनुक्रमांक') === 0)) idx.roll = i;
      else if (idx.dob < 0 && /dob|birth/.test(k)) idx.dob = i;
      else if (idx.parent < 0 && /parent|father|mother|guardian/.test(k)) idx.parent = i;
      else if (idx.attendance < 0 && /attend/.test(k)) idx.attendance = i;
      else if (idx.remark < 0 && /remark|comment/.test(k)) idx.remark = i;
      else if (h) {
        var at = -1;
        subs.forEach(function (s, n) { if (s.toLowerCase() === k) at = n; });
        if (at < 0) { subs.push(h); subCols.push([i]); } else subCols[at].push(i);
      }
    });
    if (idx.name < 0) return { error: 'The first row needs a column called Name.' };
    if (!subs.length) return { error: 'Add a column for each subject after Name and Roll.' };
    subs = subs.slice(0, 14); subCols = subCols.slice(0, 14);
    var old = {};
    spec.students.forEach(function (s) { if (s.name) old[s.name.toLowerCase()] = s; });
    var oldSub = {};
    spec.subjects.forEach(function (s) { oldSub[s.name.toLowerCase()] = s; });
    var students = rows.slice(1, 81).map(function (r) {
      var nm = r[idx.name] || '', was = old[nm.toLowerCase()] || {};
      function cell(k) { return idx[k] >= 0 && r[idx[k]] ? r[idx[k]] : (was[k] || ''); }
      return { name: nm, roll: cell('roll'), dob: cell('dob'), parent: cell('parent'), attendance: cell('attendance'), remark: cell('remark'),
        marks: subCols.map(function (cols) { return cols.map(function (c) { return r[c] || ''; }).join(', ').replace(/(, )+$/, ''); }),
        skills: (was.skills || []).slice() };
    }).filter(function (s) { return s.name; });
    if (!students.length) return { error: 'No student names were found under Name.' };
    return { patch: { students: students, subjects: subs.map(function (n) { var o = oldSub[n.toLowerCase()]; return { name: n, max: o ? o.max : 0 }; }) },
      note: 'Filled ' + students.length + (students.length === 1 ? ' student' : ' students') + ' and ' + subs.length + (subs.length === 1 ? ' subject.' : ' subjects.') };
  }
  function mountPaste(host, api) {
    var d = document, wrap = d.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:8px';
    var id = 'rc-paste-' + M.hash(String(host.childNodes.length) + 'p');
    var lab = d.createElement('label'); lab.textContent = 'Rows copied from Excel or Google Sheets'; lab.setAttribute('for', id); lab.style.cssText = 'font-weight:600';
    var ta = d.createElement('textarea'); ta.id = id; ta.rows = 5; ta.spellcheck = false;
    ta.placeholder = 'Name\tRoll\tEnglish\tMaths\tScience\nAsha Rao\t1\t78\t91\t84';
    ta.style.cssText = 'width:100%;box-sizing:border-box;font:inherit;padding:8px;border-radius:8px;border:1px solid rgba(0,0,0,.2);white-space:pre;overflow:auto;resize:vertical';
    var help = d.createElement('p'); help.style.cssText = 'margin:0;opacity:.8';
    help.textContent = 'First row: Name, Roll, then one column for each subject. Each row after that is one student.';
    var bar = d.createElement('div'); bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px';
    function button(text) { var b = d.createElement('button'); b.type = 'button'; b.textContent = text; b.style.cssText = 'font:inherit;padding:8px 12px;border-radius:8px;border:1px solid rgba(0,0,0,.2);cursor:pointer'; return b; }
    var go = button('Fill the class from this'), clear = button('Clear the box');
    var note = d.createElement('p'); note.setAttribute('role', 'status'); note.setAttribute('aria-live', 'polite'); note.style.cssText = 'margin:0;min-height:1.3em';
    go.addEventListener('click', function () {
      var r = parsePaste(ta.value, api.spec());
      if (r.error) { note.textContent = r.error; return; }
      api.set(r.patch, true);
      note.textContent = r.note;
    });
    clear.addEventListener('click', function () { ta.value = ''; note.textContent = ''; ta.focus(); });
    bar.appendChild(go); bar.appendChild(clear);
    wrap.appendChild(lab); wrap.appendChild(ta); wrap.appendChild(help); wrap.appendChild(bar); wrap.appendChild(note);
    host.appendChild(wrap);
    return { update: function () {}, destroy: function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); } };
  }

  /* ---------- sample classes ---------- */
  function st(name, roll, dob, parent, attendance, marks, remark, skills) { return { name: name, roll: String(roll), dob: dob, parent: parent, attendance: attendance, remark: remark || '', marks: marks, skills: skills || [] }; }
  function subs(names) { return names.map(function (n) { return typeof n === 'string' ? { name: n, max: 0 } : n; }); }
  function areas(names) { return names.map(function (n) { return { area: n }; }); }
  var SIGNS = [{ role: 'Class teacher', name: '' }, { role: 'Principal', name: '' }, { role: 'Parent or guardian', name: '' }];

  var MIDDLE = [
    st('Aarav Sharma', 1, '14 March 2014', 'Mr Rajesh Sharma', '182 / 190', ['18, 72', '17, 68', '19, 76', '18, 70', '16, 65', '19, 74'], 'Aarav is a sincere and attentive learner. His maths work is a model for the class. A little more reading aloud will help his Hindi.', ['A', 'A', 'B', 'A']),
    st('Diya Nair', 2, '2 August 2014', 'Mrs Lakshmi Nair', '188 / 190', ['19, 75', '18, 70', '20, 78', '19, 74', '18, 72', '20, 77'], 'Diya has had an outstanding term. She asks thoughtful questions and helps her classmates with patience.', ['A', 'A', 'A', 'A']),
    st('Kabir Khan', 3, '27 November 2013', 'Mr Imran Khan', '171 / 190', ['14, 52', '15, 58', '12, 45', '13, 50', '15, 56', '16, 60'], 'Kabir is cheerful and takes part well in discussions. Daily practice of sums at home will lift his maths.', ['B', 'A', 'A', 'B']),
    st('Meera Iyer', 4, '9 January 2014', 'Dr Kavita Iyer', '185 / 190', ['16, 64', '18, 71', '15, 58', '16, 62', '17, 69', '17, 66'], 'Meera works neatly and steadily. She has grown in confidence this term and reads beautifully.', ['A', 'B', 'B', 'A']),
    st('Rohan Das', 5, '30 June 2014', 'Mrs Anita Das', '158 / 190', ['11, 38', '12, 44', 'AB, 35', '10, 40', '12, 42', '13, 48'], 'Rohan tries in class and is kind to others. Regular attendance and a fixed study time will help him catch up.', ['B', 'B', 'A', 'B'])
  ];

  var DEFAULTS = {
    paper: 'a4', orientation: 'portrait', accent: '#1F3F7A', font: 'Source Serif 4', style: 'classic', ink: false, density: 'normal', lang: 'en',
    title: 'Greenfield Public School', tagline: '14 Lake Road, Pune 411004. Learning with care since 1987.', logo: '',
    reportTitle: 'Progress Report', session: '2026-27', term: 'Term 1', className: 'Class 7', section: 'B',
    mode: 'marks',
    assessments: [{ name: 'Periodic Test', max: 20 }, { name: 'Half-Yearly Exam', max: 80 }],
    subjects: subs(['English', 'Hindi', 'Mathematics', 'Science', 'Social Science', 'Computer']),
    students: MIDDLE,
    scale: SCALE_CBSE, passMark: 33, passEach: false, passText: 'Pass', supportText: 'Needs support', showRank: true, showGpa: false,
    skillsOn: true, skillsTitle: 'Co-scholastic areas', skillsStyle: 'grades', skillCols: ['Always', 'Often', 'Sometimes'],
    skills: areas(['Art and craft', 'Music', 'Sports and games', 'Discipline']),
    showAttendance: true, showRemark: true, showKey: true, showSign: true, signs: SIGNS,
    promotion: '', issued: '10 October 2026', summary: 'off'
  };

  var TEMPLATES = [
    { id: 'middle-school', name: 'Middle school report', group: 'Report cards', note: 'Two assessments, rank and co-scholastic grades', spec: {} },
    { id: 'primary-grades', name: 'Primary grades report', group: 'Report cards', note: 'Grades only with a skills checklist', spec: {
      style: 'friendly', accent: '#E0662B', font: 'Nunito', title: 'Little Oaks Primary School', tagline: 'Maple Lane, Bengaluru. Every child shines.', reportTitle: 'My Report Card', session: '2026-27', term: 'Term 2', className: 'Class 2', section: 'A',
      mode: 'grades', scale: SCALE_PRIMARY, showRank: false, subjects: subs(['English', 'Hindi', 'Mathematics', 'Environmental Studies', 'Art']),
      skillsOn: true, skillsTitle: 'How I work and play', skillsStyle: 'ticks', skillCols: ['Always', 'Often', 'Sometimes'],
      skills: areas(['Listens carefully', 'Finishes work on time', 'Shares and takes turns', 'Keeps things tidy', 'Speaks with confidence', 'Enjoys reading']),
      issued: '18 December 2026', promotion: '',
      signs: [{ role: 'Class teacher', name: 'Ms Priya Menon' }, { role: 'Parent or guardian', name: '' }],
      students: [
        st('Anaya Verma', 1, '', 'Mrs Sunita Verma', '92 / 96', ['A', 'A', 'B', 'A', 'A'], 'Anaya loves stories and reads with expression. She is a caring friend to everyone in class.', ['1', '1', '1', '2', '1', '1']),
        st('Ishaan Rao', 2, '', 'Mr Vivek Rao', '88 / 96', ['B', 'B', 'A', 'A', 'B'], 'Ishaan is quick with numbers and enjoys puzzles. We are working on neat handwriting together.', ['2', '2', '1', '3', '1', '2']),
        st('Sara Thomas', 3, '', 'Mrs Elsa Thomas', '95 / 96', ['A', 'B', 'A', 'A', 'A'], 'Sara is curious and asks wonderful questions. Her drawings brighten our classroom wall.', ['1', '1', '1', '1', '2', '1']),
        st('Vihaan Gupta', 4, '', 'Mr Alok Gupta', '84 / 96', ['C', 'B', 'B', 'B', 'A'], 'Vihaan is gentle and helpful. Reading a little every evening will help him grow in English.', ['2', '3', '1', '2', '3', '2']),
        st('Zoya Ali', 5, '', 'Mrs Farah Ali', '90 / 96', ['B', 'A', 'B', 'A', 'B'], 'Zoya sings beautifully and joins every activity with a smile. Well done on a happy term.', ['1', '2', '1', '2', '1', '2'])
      ] } },
    { id: 'secondary-rank', name: 'Secondary with rank', group: 'Report cards', note: 'Four assessments, totals and class rank', spec: {
      style: 'modern', accent: '#0F766E', font: 'Inter', title: 'Riverside Senior Secondary School', tagline: 'Sector 12, Chandigarh 160012', reportTitle: 'Annual Report Card', session: '2026-27', term: 'Annual', className: 'Class 9', section: 'A',
      assessments: [{ name: 'Periodic Test', max: 10 }, { name: 'Notebook', max: 5 }, { name: 'Enrichment', max: 5 }, { name: 'Annual Exam', max: 80 }],
      subjects: subs(['English', 'Hindi', 'Mathematics', 'Science', 'Social Science', 'Information Technology']),
      skillsOn: false, passEach: true, promotion: 'Promoted to Class 10', issued: '28 March 2027',
      signs: [{ role: 'Class teacher', name: 'Mr Sandeep Gill' }, { role: 'Principal', name: 'Dr Meenakshi Bedi' }, { role: 'Parent or guardian', name: '' }],
      students: [
        st('Aditi Bansal', 1, '5 May 2012', 'Mr Naveen Bansal', '208 / 214', ['9, 5, 5, 71', '8, 5, 4, 66', '10, 5, 5, 76', '9, 4, 5, 72', '9, 5, 5, 69', '10, 5, 5, 74'], 'Aditi is thorough and well organised. Her science project on water testing was the best in the section.'),
        st('Farhan Qureshi', 2, '19 September 2011', 'Mrs Saba Qureshi', '201 / 214', ['8, 4, 4, 62', '7, 4, 4, 58', '9, 5, 4, 70', '8, 4, 4, 64', '8, 5, 4, 61', '9, 5, 5, 72'], 'Farhan has worked steadily all year. He should attempt more long answers to improve further in languages.'),
        st('Gurleen Kaur', 3, '11 February 2012', 'Mr Harjit Singh', '212 / 214', ['10, 5, 5, 75', '9, 5, 5, 72', '10, 5, 5, 78', '10, 5, 5, 76', '9, 5, 5, 73', '10, 5, 5, 77'], 'Gurleen leads by example. She has topped the section and still finds time to help others before tests.'),
        st('Nikhil Joshi', 4, '23 July 2012', 'Mrs Rekha Joshi', '187 / 214', ['6, 3, 4, 41', '6, 4, 3, 44', '5, 3, 3, 30', '6, 3, 4, 38', '7, 4, 4, 46', '8, 4, 4, 52'], 'Nikhil is polite and tries hard. He needs regular practice in mathematics and should attend the remedial class.'),
        st('Tanvi Mehta', 5, '2 December 2011', 'Mr Paresh Mehta', '205 / 214', ['9, 5, 4, 68', '9, 5, 5, 70', '8, 4, 4, 61', '8, 5, 4, 63', '9, 5, 5, 71', '9, 4, 5, 66'], 'Tanvi writes with clarity and care. A very good year. She can aim even higher in mathematics.'),
        st('Yash Patil', 6, '16 April 2012', 'Mrs Smita Patil', '198 / 214', ['9, 5, 4, 68', '9, 5, 5, 70', '8, 4, 4, 61', '8, 5, 4, 63', '9, 5, 5, 71', '9, 4, 5, 66'], 'Yash is dependable and good-natured. He has earned strong results through steady effort.')
      ] } },
    { id: 'kindergarten', name: 'Kindergarten skills report', group: 'Report cards', note: 'A tick list of skills, no marks', spec: {
      style: 'friendly', accent: '#7C4DBC', font: 'Baloo 2', title: 'Sunbeam Kindergarten', tagline: 'Rose Garden Road, Jaipur. Play, learn and grow.', reportTitle: 'My Skills Report', session: '2026-27', term: 'Term 1', className: 'Upper KG', section: 'Daisy',
      mode: 'grades', subjects: [], scale: SCALE_PRIMARY, showKey: false, showRank: false,
      skillsOn: true, skillsTitle: 'What I can do', skillsStyle: 'ticks', skillCols: ['I can do it', 'Getting there', 'Still learning'],
      skills: areas(['Language:', 'Says letter sounds a to z', 'Listens to a story and retells it', 'Holds a pencil well and traces lines', 'Numbers:', 'Counts objects up to 20', 'Knows shapes and colours', 'Sorts by size', 'Me and my friends:', 'Shares toys and takes turns', 'Follows simple instructions', 'Packs own bag and tidies up', 'Body and movement:', 'Runs, hops and balances', 'Cuts and pastes with care']),
      issued: '25 September 2026',
      signs: [{ role: 'Class teacher', name: 'Ms Rhea Kapoor' }, { role: 'Parent or guardian', name: '' }],
      students: [
        st('Advik Jain', 1, '12 May 2021', 'Mrs Pooja Jain', '74 / 80', [], 'Advik comes to school with a big smile. He loves blocks and counting games and is learning to wait for his turn.', ['1', '1', '2', '1', '1', '1', '2', '1', '2', '1', '2']),
        st('Kiara Dsouza', 2, '3 February 2021', 'Mr Joel Dsouza', '78 / 80', [], 'Kiara tells lovely stories at circle time. She is kind to younger children and enjoys every art activity.', ['1', '1', '1', '2', '1', '2', '1', '1', '1', '2', '1']),
        st('Myra Sethi', 3, '21 August 2021', 'Mrs Nidhi Sethi', '69 / 80', [], 'Myra is settling in well and has made two good friends. She enjoys rhymes and is getting braver each week.', ['2', '2', '2', '2', '1', '2', '2', '1', '3', '2', '2']),
        st('Reyansh Pillai', 4, '30 November 2020', 'Mr Arun Pillai', '76 / 80', [], 'Reyansh is full of energy and ideas. He counts well and is learning to listen until a story ends.', ['2', '2', '1', '1', '1', '1', '2', '2', '2', '1', '2'])
      ] } },
    { id: 'test-slips', name: 'Unit test result slips', group: 'Slips and sheets', note: 'Two small slips on each page to cut', spec: {
      style: 'slips', accent: '#B4233C', font: 'Inter', title: 'St. Mary\'s High School', tagline: 'Hill Road, Shillong', reportTitle: 'Unit Test 2 Result', session: '2026-27', term: 'August 2026', className: 'Class 6', section: 'C',
      assessments: [{ name: 'Marks', max: 25 }], subjects: subs(['English', 'Mathematics', 'Science', 'Social Studies', 'Hindi']),
      skillsOn: false, showKey: false, showAttendance: false, showRank: true, issued: '22 August 2026',
      signs: [{ role: 'Class teacher', name: '' }, { role: 'Parent or guardian', name: '' }],
      students: [
        st('Banri Lyngdoh', 1, '', '', '', ['21', '23', '20', '19', '17'], 'Good work. Revise Hindi spellings.'),
        st('Daniel Marak', 2, '', '', '', ['18', '15', '17', '20', '14'], 'Steady effort. Practise fractions daily.'),
        st('Ibashisha Kharkongor', 3, '', '', '', ['24', '25', '23', '22', '21'], 'Excellent. Keep it up.'),
        st('Joseph Sangma', 4, '', '', '', ['12', '9', 'AB', '13', '11'], 'Missed the science test. Please meet me.'),
        st('Larisa Nongrum', 5, '', '', '', ['20', '19', '22', '21', '18'], 'Very good. Neat and complete answers.'),
        st('Pynshai Syiem', 6, '', '', '', ['16', '20', '18', '15', '19'], 'Good. Read the questions with more care.')
      ] } },
    { id: 'half-yearly', name: 'Half-yearly report', group: 'Report cards', note: 'One exam with co-scholastic grades', spec: {
      style: 'classic', accent: '#1E6B45', font: 'Merriweather', title: 'Vidya Niketan School', tagline: 'Station Road, Nashik 422001', reportTitle: 'Half-Yearly Report', session: '2026-27', term: 'Half-Yearly Examination', className: 'Class 5', section: 'A',
      assessments: [{ name: 'Half-Yearly Exam', max: 100 }], subjects: subs(['English', 'Marathi', 'Hindi', 'Mathematics', 'Environmental Studies', { name: 'Drawing', max: 50 }]),
      skillsOn: true, skillsTitle: 'Co-scholastic areas', skillsStyle: 'grades', skills: areas(['Work education', 'Art education', 'Health and physical education', 'Discipline', 'Punctuality']),
      scale: SCALE_AF, passMark: 35, showRank: false, issued: '15 October 2026',
      students: [
        st('Arnav Kulkarni', 1, '8 April 2016', 'Mr Sameer Kulkarni', '96 / 102', ['78', '84', '72', '91', '80', '41'], 'Arnav is bright and quick with numbers. He should slow down and check his written answers.', ['A', 'B', 'A', 'A', 'B']),
        st('Gauri Deshmukh', 2, '17 October 2015', 'Mrs Vaishali Deshmukh', '101 / 102', ['92', '95', '88', '94', '90', '46'], 'Gauri has done excellent work in every subject. Her handwriting and presentation are a delight.', ['A', 'A', 'A', 'A', 'A']),
        st('Omkar Pawar', 3, '1 January 2016', 'Mr Dilip Pawar', '88 / 102', ['54', '66', '58', '49', '61', '38'], 'Omkar is sincere and well behaved. Extra practice in tables and word problems will help him.', ['B', 'A', 'A', 'A', 'B']),
        st('Sakshi More', 4, '25 June 2016', 'Mrs Jyoti More', '99 / 102', ['81', '88', '79', '76', '85', '44'], 'Sakshi takes part in everything with enthusiasm. A very good half year.', ['A', 'A', 'B', 'A', 'A']),
        st('Tejas Shinde', 5, '13 September 2015', 'Mr Mahesh Shinde', '79 / 102', ['36', '48', '41', '28', '45', '33'], 'Tejas is a friendly child who loves sports. He needs daily help with maths and regular attendance.', ['B', 'B', 'A', 'B', 'C'])
      ] } },
    { id: 'high-school-gpa', name: 'High school GPA', group: 'Report cards', note: 'Letter grades, points and a grade point average', spec: {
      paper: 'letter', style: 'modern', accent: '#3D4DB7', font: 'Inter', title: 'Cedar Valley High School', tagline: '2200 Orchard Avenue, Cedar Valley', reportTitle: 'Semester Report Card', session: '2026-27', term: 'Fall semester', className: 'Grade 10', section: '',
      assessments: [{ name: 'Final score', max: 100 }], subjects: subs(['English 10', 'Algebra II', 'Biology', 'World History', 'Spanish II', 'Physical Education']),
      scale: SCALE_GPA, passMark: 65, passEach: true, supportText: 'Needs support', showRank: false, showGpa: true, skillsOn: false, issued: 'January 15, 2027',
      signs: [{ role: 'Homeroom teacher', name: 'Ms Dana Whitfield' }, { role: 'Principal', name: 'Mr Robert Ellis' }],
      students: [
        st('Amelia Brooks', '1042', '', 'Karen Brooks', '86 / 88', ['94', '88', '91', '96', '85', '98'], 'Amelia is a thoughtful writer and a reliable lab partner. A strong semester.'),
        st('Carlos Rivera', '1057', '', 'Luis Rivera', '82 / 88', ['81', '92', '84', '78', '97', '95'], 'Carlos excels in maths and Spanish. More time on history reading would pay off.'),
        st('Hannah Kim', '1063', '', 'Grace Kim', '88 / 88', ['97', '95', '93', '94', '90', '92'], 'Hannah has earned excellent grades with perfect attendance. Outstanding work.'),
        st('Marcus Reed', '1071', '', 'Tanya Reed', '75 / 88', ['72', '61', '70', '74', '68', '88'], 'Marcus contributes well in discussion. He should come to tutoring for Algebra II.'),
        st('Priya Shah', '1080', '', 'Neil Shah', '85 / 88', ['89', '84', '87', '90', '79', '93'], 'Priya is consistent and well prepared. A good semester across the board.')
      ] } },
    { id: 'long-remarks', name: 'Term report, long remarks', group: 'Report cards', note: 'Room for a full paragraph about each child', spec: {
      style: 'modern', accent: '#8A4B14', font: 'Source Serif 4', title: 'The Banyan Tree School', tagline: 'Old Mill Road, Dehradun', reportTitle: 'Term Report', session: '2026-27', term: 'Autumn term', className: 'Class 4', section: '',
      assessments: [{ name: 'Class work', max: 40 }, { name: 'Term test', max: 60 }], subjects: subs(['English', 'Mathematics', 'Science', 'Social Studies', 'Hindi']),
      scale: SCALE_AF, passMark: 40, showRank: false, skillsOn: false, showKey: true, density: 'roomy', issued: '5 December 2026',
      signs: [{ role: 'Class teacher', name: 'Mrs Ruth Negi' }, { role: 'Head of school', name: 'Mr Arvind Rawat' }],
      students: [
        st('Devika Bisht', 4, '', 'Mr Mohan Bisht', '71 / 74', ['35, 52', '33, 49', '36, 54', '34, 50', '37, 55'], 'Devika has had a wonderful term. She reads widely, and it shows in her writing, which is full of fresh words and careful detail. In mathematics she works through problems step by step and is not afraid to try a second method when the first one fails. She was a patient group leader during our river project and made sure every child had a part to play. Next term I would like her to speak up more in class discussions, because her ideas deserve to be heard.'),
        st('Kunal Rawat', 9, '', 'Mrs Geeta Rawat', '66 / 74', ['28, 39', '31, 47', '27, 41', '26, 36', '30, 44'], 'Kunal is a lively, warm-hearted boy who is well liked by his classmates. He enjoys mathematics and is often the first to spot a pattern. His written work in English and social studies is improving, though he still rushes and leaves answers half finished. We have agreed that he will read his work once before handing it in. He played a fine part in the term play and learned his lines well. With a little more patience, Kunal can do very well indeed.'),
        st('Naina Chauhan', 12, '', 'Mr Vikram Chauhan', '74 / 74', ['38, 57', '37, 56', '39, 58', '36, 55', '38, 54'], 'Naina has been a joy to teach. She is curious about everything, from why leaves change colour to how bridges stay up, and she follows her questions through with reading at home. Her test results are excellent in every subject and her notebooks are a model of care. She has also grown as a friend this term, noticing when someone is left out and quietly including them. I look forward to seeing what she takes on next.'),
        st('Sahil Thapa', 17, '', 'Mrs Maya Thapa', '58 / 74', ['19, 24', '16, 20', '21, 27', '20, 26', '22, 29'], 'Sahil is gentle and thoughtful, and he draws with real talent. He missed several weeks this term and has found it hard to catch up, especially in mathematics, where he needs to practise his tables every day. He does much better when he works in a small group, and we will continue that next term. Please make sure he comes to school regularly and reads aloud at home for ten minutes each evening. I am confident he will improve with steady support.')
      ] } },
    { id: 'hindi-medium', name: 'Hindi medium report', group: 'Report cards', note: 'Every word on the page in Devanagari', spec: {
      style: 'classic', accent: '#8C2F1B', font: 'Noto Serif Devanagari', lang: 'hi', title: 'सरस्वती विद्या मंदिर', tagline: 'गांधी नगर, इंदौर (म.प्र.)', reportTitle: 'प्रगति पत्र', session: 'सत्र 2026-27', term: 'अर्धवार्षिक परीक्षा', className: 'कक्षा 6', section: 'अ',
      assessments: [{ name: 'आवधिक परीक्षा', max: 20 }, { name: 'अर्धवार्षिक', max: 80 }], subjects: subs(['हिन्दी', 'अंग्रेज़ी', 'गणित', 'विज्ञान', 'सामाजिक विज्ञान', 'संस्कृत']),
      scale: SCALE_HI, passText: 'उत्तीर्ण', supportText: 'सहयोग की आवश्यकता', skillsOn: true, skillsTitle: 'सह-शैक्षिक क्षेत्र', skillsStyle: 'grades', skills: areas(['कला शिक्षा', 'खेलकूद', 'अनुशासन']), issued: '12 अक्टूबर 2026',
      signs: [{ role: 'कक्षा अध्यापक', name: '' }, { role: 'प्रधानाचार्य', name: '' }, { role: 'अभिभावक', name: '' }],
      students: [
        st('अंकित वर्मा', 1, '4 मार्च 2015', 'श्री सुरेश वर्मा', '98 / 104', ['17, 68', '15, 61', '18, 72', '16, 66', '17, 70', '18, 74'], 'अंकित मेहनती और अनुशासित विद्यार्थी है। अंग्रेज़ी में प्रतिदिन पढ़ने का अभ्यास करे।', ['क', 'क', 'क']),
        st('कविता यादव', 2, '19 जुलाई 2015', 'श्रीमती सुनीता यादव', '103 / 104', ['19, 76', '18, 71', '19, 75', '19, 73', '18, 74', '20, 78'], 'कविता ने उत्कृष्ट प्रदर्शन किया है। वह कक्षा में सबकी सहायता करती है।', ['क', 'ख', 'क']),
        st('नीरज चौहान', 3, '11 नवंबर 2014', 'श्री रमेश चौहान', '86 / 104', ['12, 46', '10, 38', '9, 31', '11, 42', '13, 50', '12, 47'], 'नीरज विनम्र है और खेलों में आगे रहता है। गणित में प्रतिदिन अभ्यास आवश्यक है।', ['ख', 'क', 'ख']),
        st('पूजा मिश्रा', 4, '28 जनवरी 2015', 'श्री अनिल मिश्रा', '100 / 104', ['16, 65', '16, 62', '15, 58', '17, 67', '16, 64', '18, 71'], 'पूजा का कार्य साफ़ और समय पर होता है। बहुत अच्छा सत्र रहा।', ['क', 'ख', 'क']),
        st('राहुल सोलंकी', 5, '6 सितंबर 2015', 'श्रीमती गीता सोलंकी', '91 / 104', ['14, 55', '12, 49', '15, 60', '13, 52', '14, 57', '15, 59'], 'राहुल ने अच्छी प्रगति की है। घर पर नियमित दोहराने से और लाभ होगा।', ['ख', 'क', 'क'])
      ] } },
    { id: 'class-summary', name: 'Class summary sheet', group: 'Slips and sheets', note: 'The whole class on one sheet for the teacher', spec: {
      orientation: 'landscape', style: 'modern', accent: '#33415C', font: 'Inter', summary: 'only', title: 'Greenfield Public School', reportTitle: 'Half-Yearly Result', className: 'Class 7', section: 'B',
      students: MIDDLE.concat([
        st('Sneha Pillai', 6, '', '', '', ['17, 70', '16, 66', '18, 73', '17, 71', '18, 69', '18, 72']),
        st('Tanmay Ghosh', 7, '', '', '', ['15, 59', '14, 61', '17, 68', '16, 63', '13, 54', '17, 66']),
        st('Uma Reddy', 8, '', '', '', ['19, 75', '18, 70', '20, 78', '19, 74', '18, 72', '20, 77']),
        st('Varun Malhotra', 9, '', '', '', ['9, 28', '10, 31', '7, 19', '8, 24', '10, 30', '12, 41']),
        st('Wasim Akhtar', 10, '', '', '', ['16, 62', '17, 69', '14, 55', '15, 60', '16, 64', '15, 58']),
        st('Yamini Hegde', 11, '', '', '', ['18, 73', '17, 67', '16, 64', '18, 72', '17, 70', '19, 75']),
        st('Zubin Irani', 12, '', '', '', ['13, 50', '14, 53', '15, 61', '12, 47', '14, 52', '16, 63'])
      ]) } },
    { id: 'ink-saver', name: 'Plain ink-saving report', group: 'Report cards', note: 'Black lines only, kind to the printer', spec: {
      style: 'classic', ink: true, accent: '#16131C', font: 'Inter', density: 'compact', title: 'Hilltop Community School', tagline: 'Post Office Road, Kalimpong', reportTitle: 'Report Card', session: '2026', term: 'Final term', className: 'Class 3', section: '',
      assessments: [{ name: 'Class tests', max: 30 }, { name: 'Final exam', max: 70 }], subjects: subs(['English', 'Nepali', 'Mathematics', 'Science', 'Social Studies', 'General Knowledge', 'Moral Science']),
      scale: SCALE_AF, passMark: 40, skillsOn: false, promotion: 'Promoted to Class 4', issued: '12 December 2026',
      students: [
        st('Aashish Tamang', 1, '', 'Mr Bikash Tamang', '201 / 210', ['24, 58', '27, 63', '22, 51', '25, 56', '26, 60', '23, 55', '28, 64'], 'Aashish works carefully and has done well in every subject.'),
        st('Deepa Rai', 2, '', 'Mrs Sarita Rai', '206 / 210', ['28, 66', '29, 67', '27, 64', '28, 63', '29, 65', '27, 62', '29, 68'], 'Deepa is first in class this year. A helpful and cheerful child.'),
        st('Nima Sherpa', 3, '', 'Mr Pasang Sherpa', '188 / 210', ['17, 39', '21, 48', '14, 30', '18, 41', '19, 44', '20, 43', '22, 50'], 'Nima is improving. More practice with sums at home will help.'),
        st('Prerna Chettri', 4, '', 'Mrs Anju Chettri', '197 / 210', ['25, 55', '26, 60', '23, 57', '24, 52', '25, 58', '22, 54', '27, 61'], 'Prerna reads well and writes neat, complete answers.'),
        st('Sujal Lepcha', 5, '', 'Mr Norden Lepcha', '165 / 210', ['11, 24', '15, 33', '9, 19', '12, 27', '13, 30', '14, 29', '16, 36'], 'Sujal needs regular attendance and extra help in maths next year.')
      ] } },
    { id: 'sideways-card', name: 'Sideways report card', group: 'Report cards', note: 'A wide page with marks on the left', spec: {
      orientation: 'landscape', style: 'modern', accent: '#A8326B', font: 'Poppins', title: 'Lotus Valley International School', tagline: 'Outer Ring Road, Hyderabad 500032', reportTitle: 'Report Card', session: '2026-27', term: 'Term 2', className: 'Class 8', section: 'D',
      assessments: [{ name: 'Unit test', max: 25 }, { name: 'Project', max: 15 }, { name: 'Term exam', max: 60 }],
      subjects: subs(['English', 'Telugu', 'Mathematics', 'Physics', 'Chemistry', 'Biology', 'History and Civics', 'Geography']),
      skillsOn: true, skillsTitle: 'Life skills', skillsStyle: 'ticks', skillCols: ['Excellent', 'Good', 'Developing'], skills: areas(['Works well in a team', 'Manages time', 'Shows respect', 'Takes initiative']),
      promotion: 'Promoted to Class 9', issued: '20 March 2027',
      students: [
        st('Akhil Reddy', 3, '14 June 2013', 'Mr Srinivas Reddy', '196 / 205', ['21, 13, 49', '19, 12, 46', '23, 14, 55', '22, 13, 51', '20, 12, 47', '21, 14, 50', '19, 13, 45', '20, 12, 48'], 'Akhil is focused and dependable. His physics project on simple machines was excellent.', ['1', '2', '1', '2']),
        st('Bhavana Rao', 7, '2 October 2013', 'Mrs Padma Rao', '203 / 205', ['24, 15, 56', '23, 14, 54', '22, 14, 52', '23, 15, 53', '24, 14, 55', '25, 15, 57', '23, 14, 54', '24, 15, 55'], 'Bhavana is a gifted all-rounder and a generous classmate. Outstanding work this term.', ['1', '1', '1', '1']),
        st('Imran Baig', 12, '27 January 2013', 'Mr Asif Baig', '181 / 205', ['15, 10, 34', '17, 11, 39', '13, 9, 28', '14, 10, 31', '15, 10, 33', '16, 11, 37', '17, 12, 40', '16, 11, 36'], 'Imran is courteous and works well in a team. He must practise mathematics every day.', ['1', '3', '1', '2']),
        st('Keerthi Varma', 15, '9 August 2013', 'Mrs Latha Varma', '199 / 205', ['20, 13, 47', '22, 14, 51', '18, 12, 43', '19, 12, 44', '20, 13, 46', '22, 14, 52', '21, 13, 49', '20, 13, 47'], 'Keerthi has had a very good term. She writes thoughtful answers and meets every deadline.', ['2', '1', '1', '2']),
        st('Sai Charan', 21, '18 March 2013', 'Mr Venkat Rao', '190 / 205', ['18, 12, 41', '18, 11, 40', '20, 13, 48', '19, 12, 45', '17, 11, 39', '18, 12, 42', '16, 10, 37', '17, 11, 40'], 'Sai Charan is curious and asks good questions. Careful revision will raise his scores.', ['2', '2', '1', '1'])
      ] } }
  ];

  /* ---------- controls ---------- */
  function controls(s) {
    var marks = s.mode === 'marks';
    function isMarks(x) { return x.mode === 'marks'; }
    return [
      { id: 'title', type: 'text', label: 'School name', group: 'Content', max: 120, placeholder: 'Greenfield Public School' },
      { id: 'tagline', type: 'text', label: 'Address or motto', group: 'Content', max: 200 },
      { id: 'logo', type: 'image', label: 'School logo', group: 'Content', samples: ['garden-01', 'books-01', 'nature-02'] },
      { id: 'reportTitle', type: 'text', label: 'Report title', group: 'Content', max: 80, placeholder: 'Progress Report' },
      { id: 'session', type: 'text', label: 'Session', group: 'Content', max: 40, placeholder: '2026-27' },
      { id: 'term', type: 'text', label: 'Term or exam', group: 'Content', max: 60, placeholder: 'Term 1' },
      { id: 'className', type: 'text', label: 'Class', group: 'Content', max: 40, placeholder: 'Class 5' },
      { id: 'section', type: 'text', label: 'Section', group: 'Content', max: 20, placeholder: 'B' },
      { id: 'mode', type: 'select', label: 'What you enter', group: 'Content', options: [['marks', 'Marks'], ['grades', 'Grades only']], help: 'Marks are added up for you. Grades only prints the letters you type.' },
      { id: 'assessments', type: 'rows', label: 'Tests and exams', group: 'Content', max: 4, addLabel: 'Add a test or exam', blank: { name: '', max: 100 }, when: isMarks,
        help: 'One to four columns of marks, in the order you will type them.',
        itemLabel: function (it, i) { return (it.name || 'Test ' + (i + 1)) + ' (' + it.max + ')'; },
        fields: [{ id: 'name', type: 'text', label: 'Name', max: 40, placeholder: 'Half-Yearly Exam' }, { id: 'max', type: 'number', label: 'Full marks', min: 1, max: 1000, step: 5 }] },
      { id: 'subjects', type: 'rows', label: 'Subjects', group: 'Content', max: 14, addLabel: 'Add a subject', blank: { name: '', max: 0 },
        itemLabel: function (it, i) { return it.name || 'Subject ' + (i + 1); },
        fields: [{ id: 'name', type: 'text', label: 'Subject', max: 60 }, { id: 'max', type: 'number', label: 'Own full marks', min: 0, max: 1000, step: 5, help: 'Only if this subject is out of a different total. 0 means the same as the others.', when: function (it, x) { return !x || x.mode === 'marks'; } }] },
      { id: 'paste', type: 'custom', label: 'Paste from a spreadsheet', group: 'Content', mount: mountPaste },
      { id: 'students', type: 'rows', label: 'Students', group: 'Content', max: 80, addLabel: 'Add a student', blank: { name: '', roll: '', dob: '', parent: '', attendance: '', remark: '', marks: [], skills: [] },
        itemLabel: function (it, i) { return (it.roll ? it.roll + '. ' : '') + (it.name || 'Student ' + (i + 1)); },
        fields: [
          { id: 'name', type: 'text', label: 'Name', max: 80 },
          { id: 'roll', type: 'text', label: 'Roll number', max: 12 },
          { id: 'marks', type: 'lines', label: marks ? 'Marks' : 'Grades', rows: 6, max: 14, help: marks ? 'One line for each subject, in order. Put a comma between tests, like 18, 72. Type AB if absent.' : 'One line for each subject, in order: one grade on each line.', placeholder: marks ? '18, 72' : 'A' },
          { id: 'skills', type: 'lines', label: 'Skills', rows: 4, max: 24, help: s.skillsStyle === 'ticks' ? 'One line for each skill, in order: 1 for the first column, 2 for the second, and so on.' : 'One line for each skill, in order: one grade on each line.', when: function (it, x) { return !x || x.skillsOn; } },
          { id: 'attendance', type: 'text', label: 'Attendance', max: 30, placeholder: '182 / 190' },
          { id: 'remark', type: 'text', label: 'Remark', rows: 3, max: 900 },
          { id: 'dob', type: 'text', label: 'Date of birth', max: 30 },
          { id: 'parent', type: 'text', label: 'Parent or guardian', max: 80 }
        ] },
      { id: 'suggest', type: 'action', label: 'Suggest remarks for empty ones', group: 'Content', help: 'Writes a kind sentence from each result. Your own remarks stay as they are.', run: suggest },
      { id: 'sortRoll', type: 'action', label: 'Sort students by roll number', group: 'Content', run: function (spec) {
        return { students: spec.students.slice().sort(function (a, b) { var x = parseFloat(a.roll), y = parseFloat(b.roll); if (isFinite(x) && isFinite(y) && x !== y) return x - y; return String(a.roll).localeCompare(String(b.roll)) || String(a.name).localeCompare(String(b.name)); }) };
      } },

      { id: 'summary', type: 'select', label: 'Class summary sheet', group: 'Layout', options: [['off', 'Off'], ['first', 'First page'], ['only', 'On its own']], help: 'A list of the whole class for the teacher.' },
      { id: 'scale', type: 'rows', label: 'Grading scale', group: 'Layout', max: 12, addLabel: 'Add a grade', blank: { min: 0, grade: '', label: '', points: 0 },
        itemLabel: function (it) { return (it.grade || 'Grade') + (marks ? ': ' + it.min + '% and above' : '') + (it.label ? ' (' + it.label + ')' : ''); },
        fields: [{ id: 'grade', type: 'text', label: 'Grade', max: 6 }, { id: 'min', type: 'number', label: 'From this percentage', min: 0, max: 100, step: 1 }, { id: 'label', type: 'text', label: 'Meaning', max: 40 }, { id: 'points', type: 'number', label: 'Grade points', min: 0, max: 10, step: 0.1 }] },
      { id: 'passMark', type: 'number', label: 'Pass mark (per cent)', group: 'Layout', min: 0, max: 100, step: 1, when: isMarks },
      { id: 'passEach', type: 'toggle', label: 'Must pass every subject', group: 'Layout', when: isMarks },
      { id: 'passText', type: 'text', label: 'Words for a pass', group: 'Layout', max: 40, when: isMarks },
      { id: 'supportText', type: 'text', label: 'Words when below the pass mark', group: 'Layout', max: 40, when: isMarks },
      { id: 'showRank', type: 'toggle', label: 'Show rank in class', group: 'Layout', when: isMarks },
      { id: 'showGpa', type: 'toggle', label: 'Show grade points', group: 'Layout', when: isMarks, help: 'Adds a points column and the average of the points.' },
      { id: 'skillsOn', type: 'toggle', label: 'Skills or co-scholastic area', group: 'Layout' },
      { id: 'skillsTitle', type: 'text', label: 'Heading for skills', group: 'Layout', max: 60, when: function (x) { return x.skillsOn; } },
      { id: 'skillsStyle', type: 'select', label: 'Skills are marked with', group: 'Layout', options: [['grades', 'A grade'], ['ticks', 'A tick']], when: function (x) { return x.skillsOn; } },
      { id: 'skillCols', type: 'lines', label: 'Tick columns', group: 'Layout', max: 5, rows: 3, help: 'One per line, best first.', when: function (x) { return x.skillsOn && x.skillsStyle === 'ticks'; } },
      { id: 'skills', type: 'rows', label: 'Skills', group: 'Layout', max: 24, addLabel: 'Add a skill', blank: { area: '' }, when: function (x) { return x.skillsOn; },
        help: 'End a name with a colon to make it a heading. Headings do not take a line in a student\'s skills.',
        itemLabel: function (it, i) { return it.area || 'Skill ' + (i + 1); }, fields: [{ id: 'area', type: 'text', label: 'Skill or area', max: 80 }] },
      { id: 'showAttendance', type: 'toggle', label: 'Attendance', group: 'Layout' },
      { id: 'showRemark', type: 'toggle', label: 'Class teacher\'s remark', group: 'Layout' },
      { id: 'showKey', type: 'toggle', label: 'Grading key', group: 'Layout' },
      { id: 'promotion', type: 'text', label: 'Promotion line', group: 'Layout', max: 80, placeholder: 'Promoted to Class 6', help: 'Printed for students who pass. Leave empty to hide.' },
      { id: 'issued', type: 'text', label: 'Date of issue', group: 'Layout', max: 40, placeholder: '28 March 2027' },
      { id: 'showSign', type: 'toggle', label: 'Signature lines', group: 'Layout' },
      { id: 'signs', type: 'rows', label: 'Who signs', group: 'Layout', max: 4, addLabel: 'Add a signature line', blank: { role: '', name: '' }, when: function (x) { return x.showSign; },
        itemLabel: function (it, i) { return it.role || 'Signature ' + (i + 1); }, fields: [{ id: 'role', type: 'text', label: 'Role', max: 40 }, { id: 'name', type: 'text', label: 'Typed name', max: 60 }] },

      { id: 'style', type: 'select', label: 'Style', group: 'Look', options: [['classic', 'Classic border'], ['modern', 'Modern band'], ['friendly', 'Friendly panels'], ['slips', 'Two slips a page']] },
      { id: 'accent', type: 'color', label: 'Colour', group: 'Look', options: ['#1F3F7A', '#0F766E', '#1E6B45', '#8C2F1B', '#B4233C', '#7C4DBC', '#E0662B', '#33415C', '#16131C'] },
      { id: 'font', type: 'font', label: 'Font', group: 'Look', options: FONTS },
      { id: 'density', type: 'select', label: 'Table spacing', group: 'Look', options: [['compact', 'Compact'], ['normal', 'Normal'], ['roomy', 'Roomy']], help: 'Tables tighten by themselves when a page is full.' },
      { id: 'ink', type: 'toggle', label: 'Save ink', group: 'Look', help: 'No filled colour, only lines.' },
      { id: 'lang', type: 'select', label: 'Words on the page', group: 'Look', options: [['en', 'English'], ['hi', 'हिन्दी']], help: 'Headings such as Subject, Total and Grade.' },
      { id: 'paper', type: 'select', label: 'Paper', group: 'Paper', options: [['a4', 'A4'], ['letter', 'US Letter'], ['a5', 'A5'], ['legal', 'US Legal']] },
      { id: 'orientation', type: 'select', label: 'Direction', group: 'Paper', options: [['portrait', 'Upright'], ['landscape', 'Sideways']] }
    ];
  }

  function clean(s) {
    if (FONTS.indexOf(s.font) < 0) s.font = DEFAULTS.font;
    s.assessments = s.assessments.slice(0, 4);
    s.assessments.forEach(function (a) { a.max = M.clamp(M.num(a.max, 100), 0, 1000); });
    if (!s.assessments.length) s.assessments = [{ name: '', max: 100 }];
    s.subjects = s.subjects.slice(0, 14);
    s.subjects.forEach(function (a) { a.max = M.clamp(M.num(a.max, 0), 0, 1000); });
    s.students = s.students.slice(0, 80);
    s.students.forEach(function (x) { x.marks = x.marks.slice(0, 14); x.skills = x.skills.slice(0, 24); });
    s.skills = s.skills.slice(0, 24);
    s.skillCols = s.skillCols.slice(0, 5);
    s.scale = s.scale.slice(0, 12);
    s.scale.forEach(function (g) { g.min = M.clamp(M.num(g.min, 0), 0, 100); g.points = M.clamp(M.num(g.points, 0), 0, 10); });
    s.signs = s.signs.slice(0, 4);
    return s;
  }

  /* ---------- drawing ---------- */
  function render(spec, env) {
    var e = env.el, L = WORDS[spec.lang] || WORDS.en, C = compute(spec), P = env.paper;
    var slips = spec.style === 'slips', land = P.landscape, marks = C.marks;
    var small = Math.min(P.w, P.h) < 180;
    var pad = spec.style === 'classic' ? (small ? 12 : 15) : (small || slips ? 9 : 12);
    var A = M.hex(spec.accent) || '#1F3F7A', aInk = A;
    for (var d = 0; d < 8 && M.contrast(aInk, '#FFFFFF') < 4.8; d++) aInk = M.darken(aInk, 0.15);
    var colours = { '--rc-a': spec.ink ? aInk : A, '--rc-ai': aInk, '--rc-on': spec.ink ? aInk : M.readable(A), '--rc-soft': spec.ink ? '#FFFFFF' : M.lighten(A, 0.91), '--rc-soft2': spec.ink ? '#FFFFFF' : M.lighten(A, 0.8), '--rc-rule': M.mix(aInk, '#FFFFFF', 0.55) };
    var cap = spec.density === 'roomy' ? 1 : spec.density === 'compact' ? 0.4 : 0.72;
    var xCap = spec.density === 'roomy' ? 2.4 : spec.density === 'compact' ? 0.7 : 1.5;
    var classLine = [spec.className, spec.section].filter(Boolean).join(' ');
    var sessLine = [spec.session, spec.term].filter(Boolean).join(', ');
    var logo = spec.logo ? env.image(spec.logo) : null;
    var plain = spec.lang !== 'en' || /[^ -ɏ‐-›]/.test(spec.title + spec.reportTitle + spec.skillsTitle + spec.signs.map(function (x) { return x.role; }).join(''));
    var skillRows = spec.skillsOn ? spec.skills.filter(function (x) { return x.area; }) : [];
    var tickCols = spec.skillCols.filter(Boolean);
    var anyDob = spec.students.some(function (x) { return x.dob; }), anyParent = spec.students.some(function (x) { return x.parent; });

    function newPage(cls) {
      var pg = env.page({ pad: pad, cls: 'rc-s-' + spec.style + (spec.ink ? ' rc-ink' : '') + (small ? ' rc-small' : '') + (land ? ' rc-land' : '') + (plain ? ' rc-plain' : '') + (cls ? ' ' + cls : '') });
      Object.keys(colours).forEach(function (k) { pg.style.setProperty(k, colours[k]); });
      pg.style.setProperty('--rc-font', '"' + spec.font + '"');
      pg.style.setProperty('--rc-p', String(slips ? 0.74 : small ? 0.76 : 1));
      pg.style.setProperty('--rc-b', (slips || small ? 9.6 : 10.6) + 'pt');
      level(pg, cap, 0, 0);
      if (spec.style === 'classic') pg.appendChild(e('div', 'rc-frame'));
      return pg;
    }
    function level(pg, t, x, g) {
      pg.style.setProperty('--rc-k', (0.84 + 0.16 * Math.min(1, t / 0.7)).toFixed(3));
      pg.style.setProperty('--rc-v', (0.42 + 1.1 * t).toFixed(3));
      pg.style.setProperty('--rc-g', (1.5 + 2.6 * t + g).toFixed(2) + 'mm');
      pg.style.setProperty('--rc-x', x.toFixed(2) + 'mm');
    }
    function col(parent) { var c = e('div', 'mp-body rc-col'); parent.appendChild(c); return c; }
    function tick() { return env.svg('svg', { viewBox: '0 0 12 12', width: '3.4mm', height: '3.4mm', 'aria-hidden': 'true' }, [env.svg('path', { d: 'M2 6.4 L4.9 9.2 L10 2.8', fill: 'none', stroke: aInk, 'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })]); }
    function table(cls, widths) {
      var w = e('div', 'rc-tw ' + cls), t = e('table', 'rc-t'), cg = e('colgroup');
      widths.forEach(function (x) { var c = e('col'); c.style.width = x + '%'; cg.appendChild(c); });
      t.appendChild(cg); w.appendChild(t);
      return { wrap: w, t: t, row: function (cells, rc) { var tr = e('tr', rc || ''); cells.forEach(function (c) { if (c) tr.appendChild(c); }); t.appendChild(tr); return tr; } };
    }
    function th(text, sub, cls) { var c = e('th', cls || '', text); if (sub) c.appendChild(e('span', 'rc-sub', sub)); return c; }
    function td(text, cls) { return e('td', cls || '', text); }

    function head() {
      var h = e('div', 'rc-head');
      if (logo) { var im = e('img', 'rc-logo'); im.alt = ''; im.src = logo; h.appendChild(im); }
      var sch = e('div', 'rc-school');
      sch.appendChild(e('div', 'rc-name' + (spec.title.length > 34 ? ' rc-long' : ''), spec.title));
      if (spec.tagline) sch.appendChild(e('div', 'rc-tag', spec.tagline));
      h.appendChild(sch);
      var meta = e('div', 'rc-meta');
      if (spec.reportTitle) meta.appendChild(e('div', 'rc-rtitle', spec.reportTitle));
      if (sessLine) meta.appendChild(e('div', 'rc-sess', sessLine));
      if (meta.firstChild) h.appendChild(meta);
      return h;
    }
    function attendanceText(v) {
      v = String(v || '').trim();
      var m = /^(\d+(?:\.\d+)?)\s*(?:\/|of|out of)\s*(\d+(?:\.\d+)?)\s*$/i.exec(v);
      if (m && parseFloat(m[2]) > 0) return m[1] + ' / ' + m[2] + '  (' + pct1(Math.min(100, parseFloat(m[1]) / parseFloat(m[2]) * 100)) + '%)';
      return v;
    }
    function info(st) {
      var b = e('div', 'rc-info');
      function item(label, value, cls) { var i = e('div', 'rc-f' + (cls ? ' ' + cls : '')); i.appendChild(e('span', 'rc-fl', label)); i.appendChild(e('span', 'rc-fv', value || ' ')); b.appendChild(i); }
      item(L.name, st.name, 'rc-f-name');
      item(L.roll, st.roll);
      item(L.cls, classLine);
      if (anyDob && !slips) item(L.dob, st.dob);
      if (anyParent && !slips) item(L.parent, st.parent);
      if (spec.showAttendance) item(L.attendance, attendanceText(st.attendance));
      return b;
    }
    function gradeCell(g) { var c = td('', 'rc-g'); c.appendChild(e('span', 'rc-chip', g || '–')); return c; }
    function cellText(c) { return c.k === 'num' ? fmt(c.v) : c.k === 'ab' ? L.ab : c.k === 'text' ? c.t : '–'; }
    function marksBlock(r) {
      if (!spec.subjects.length) return null;
      var nA = C.ass.length, showTot = marks && nA > 1, gp = marks && spec.showGpa;
      var units = [], i;
      if (marks) for (i = 0; i < nA; i++) units.push(nA === 1 ? 1.25 : 1);
      if (showTot) units.push(1.4);
      units.push(1); if (gp) units.push(1);
      var usum = units.reduce(function (a, b) { return a + b; }, 0), w = M.clamp(66 / usum, 8.5, marks ? 16 : 26);
      var widths = [100 - usum * w]; units.forEach(function (u) { widths.push(u * w); });
      var T = table('rc-marks rc-grow', widths), hd = [th(L.subject, null, 'rc-l')];
      if (marks) C.ass.forEach(function (a) { hd.push(th(a.name || L.marks, a.max > 0 ? '(' + fmt(a.max) + ')' : null)); });
      if (showTot) hd.push(th(L.total, C.fullSum > 0 ? '(' + fmt(C.fullSum) + ')' : null));
      hd.push(th(L.grade));
      if (gp) hd.push(th(L.points));
      T.row(hd, 'rc-hr');
      var colTot = C.ass.map(function () { return { v: 0, n: 0 }; });
      spec.subjects.forEach(function (sub, si) {
        var s = r.subs[si], cells = [td(sub.name || ' ', 'rc-l rc-subj')];
        if (!marks) { cells.push(gradeCell(s.grade)); T.row(cells); return; }
        s.cells.forEach(function (c, ci) {
          var txt = cellText(c);
          if (!showTot && s.own && s.tot != null) txt += ' / ' + fmt(s.max);
          cells.push(td(txt, c.k === 'ab' ? 'rc-ab' : ''));
          if (c.k === 'num' || c.k === 'ab') { colTot[ci].v += c.v; colTot[ci].n++; }
        });
        if (showTot) cells.push(td(s.tot == null ? '–' : fmt(s.tot) + (s.own ? ' / ' + fmt(s.max) : ''), 'rc-tot'));
        cells.push(gradeCell(s.grade ? s.grade.grade : ''));
        if (gp) cells.push(td(s.grade ? M.num(s.grade.points, 0).toFixed(1) : '–'));
        T.row(cells);
      });
      if (marks && r.has) {
        var f = [td(L.grand, 'rc-l')];
        if (showTot) { colTot.forEach(function (c) { f.push(td(c.n ? fmt(c.v) : '–')); }); f.push(td(fmt(r.tot) + ' / ' + fmt(r.max), 'rc-tot')); }
        else f.push(td(fmt(r.tot) + ' / ' + fmt(r.max), 'rc-tot'));
        f.push(gradeCell(r.grade ? r.grade.grade : ''));
        if (gp) f.push(td(r.gpa == null ? '–' : r.gpa.toFixed(2)));
        T.row(f, 'rc-fr');
      }
      return T.wrap;
    }
    function sumBlock(r) {
      if (!marks || !r.has) return null;
      var b = e('div', 'rc-sum');
      function tile(label, value, extra, cls) { var t = e('div', 'rc-tile' + (cls ? ' ' + cls : '')); t.appendChild(e('div', 'rc-tl', label)); var v = e('div', 'rc-tv', value); t.appendChild(v); if (extra) t.appendChild(e('div', 'rc-tx', extra)); b.appendChild(t); }
      tile(L.percentage, r.pct == null ? '–' : pct1(r.pct) + '%');
      tile(spec.showGpa && !slips ? L.grade : L.overall, r.grade ? r.grade.grade : '–', r.grade && !slips ? r.grade.label : '');
      if (spec.showGpa) tile(L.gpa, r.gpa == null ? '–' : r.gpa.toFixed(2));
      if (spec.showRank && r.rank != null) tile(L.rank, String(r.rank), slips ? '' : L.of + ' ' + C.ranked);
      if (r.pass != null) tile(L.result, r.pass ? (spec.passText || '–') : (spec.supportText || '–'), '', 'rc-res' + (r.pass ? '' : ' rc-low'));
      return b;
    }
    function skillsBlock(r) {
      if (!skillRows.length) return null;
      var ticks = spec.skillsStyle === 'ticks' && tickCols.length > 0, n = ticks ? tickCols.length : 1, w = ticks ? M.clamp(50 / n, 10, 17) : 20;
      var widths = [100 - n * w]; for (var i = 0; i < n; i++) widths.push(w);
      var sec = e('div', 'rc-sec');
      var T = table('rc-skills rc-grow', widths), hd = [th(spec.skillsTitle || L.area, null, 'rc-l')];
      if (ticks) tickCols.forEach(function (c) { hd.push(th(c)); }); else hd.push(th(L.grade));
      T.row(hd, 'rc-hr');
      var li = 0;
      skillRows.forEach(function (sk) {
        var name = sk.area.trim();
        if (/[:：]$/.test(name) && name.length > 1) { var c = td(name.replace(/[:：]$/, ''), 'rc-l rc-grp'); c.colSpan = n + 1; T.row([c], 'rc-gr'); return; }
        var v = String(r.st.skills[li++] == null ? '' : r.st.skills[li - 1]).trim(), cells = [td(name, 'rc-l')];
        if (!ticks) { cells.push(gradeCell(v.slice(0, 16))); T.row(cells); return; }
        var at = -1, num = parseInt(v, 10);
        if (isFinite(num) && num >= 1 && num <= n) at = num - 1;
        else if (v) tickCols.forEach(function (c, ci) { if (at < 0 && c.toLowerCase().indexOf(v.toLowerCase()) === 0) at = ci; });
        for (var k = 0; k < n; k++) { var x = td('', 'rc-tk'); if (k === at) x.appendChild(tick()); cells.push(x); }
        T.row(cells);
      });
      sec.appendChild(T.wrap);
      return sec;
    }
    function remarkBlock(r) {
      if (!spec.showRemark) return null;
      var b = e('div', 'rc-remark');
      b.appendChild(e('div', 'rc-h', L.remark));
      var text = String(r.st.remark || '').trim();
      b.appendChild(e('div', 'rc-rtext' + (text ? '' : ' rc-blank') + (text.length > 420 ? ' rc-longtext' : ''), text || ' '));
      return b;
    }
    function keyBlock() {
      if (!spec.showKey || !C.scale.length || slips) return null;
      var b = e('div', 'rc-key');
      b.appendChild(e('div', 'rc-h', L.key));
      var list = e('div', 'rc-keys');
      C.scale.forEach(function (g, i) {
        var it = e('span', 'rc-k');
        it.appendChild(e('b', '', g.grade));
        var hi = i === 0 ? 100 : C.scale[i - 1].min - 1, range = marks ? (g.min >= hi ? fmt(g.min) : fmt(g.min) + '–' + fmt(hi)) + '%' : '';
        it.appendChild(e('span', '', [range, g.label].filter(Boolean).join('  ')));
        list.appendChild(it);
      });
      b.appendChild(list);
      return b;
    }
    function noteBlock(r) {
      var promo = spec.promotion && r.pass !== false && r.has ? spec.promotion : '';
      if (!promo && !spec.issued) return null;
      var b = e('div', 'rc-note');
      b.appendChild(e('div', 'rc-promo', promo));
      if (spec.issued) { var dt = e('div', 'rc-date'); dt.appendChild(e('span', 'rc-fl', L.date)); dt.appendChild(e('span', '', spec.issued)); b.appendChild(dt); }
      return b;
    }
    function signBlock() {
      var list = spec.showSign ? spec.signs.filter(function (x) { return x.role || x.name; }) : [];
      if (!list.length) return null;
      var b = e('div', 'rc-signs');
      list.forEach(function (sg) { var i = e('div', 'rc-sign'); i.appendChild(e('div', 'rc-sname', sg.name || ' ')); i.appendChild(e('div', 'rc-srole', sg.role)); b.appendChild(i); });
      return b;
    }

    /* A unit is one student's card: a page (or half of one) and the columns its blocks sit in. */
    var pages = [], units = [];
    function contPage(r) {
      var pg = newPage('rc-contpage');
      pg.appendChild(e('div', 'rc-cont', [r.st.name, classLine].filter(Boolean).join('  ·  ') + '  (' + L.continued + ')'));
      var wrap = e('div', 'rc-cols'); pg.appendChild(wrap);
      return { page: pg, body: col(wrap) };
    }
    function addUnit(r, host, pg) {
      var left = [info(r.st), marksBlock(r), sumBlock(r)], right = [skillsBlock(r), remarkBlock(r), keyBlock(), noteBlock(r)], sign = signBlock();
      var two = land && !slips, u = { r: r, page: pg, cols: [], flowed: false };
      if (two) {
        pg.insertBefore(head(), host);
        if (!left[1]) { left.push(right[0]); right[0] = null; }
        var c1 = col(host), c2 = col(host);
        left.forEach(function (b) { if (b) c1.appendChild(b); });
        right.forEach(function (b) { if (b) c2.appendChild(b); });
        if (sign) c2.appendChild(sign);
        u.cols = [c1, c2];
      } else {
        var c = col(host);
        [head()].concat(left, right, [sign]).forEach(function (b) { if (b) c.appendChild(b); });
        u.cols = [c];
      }
      u.sign = sign;
      units.push(u);
    }

    var wantCards = spec.summary !== 'only', list = C.list;
    if (env.thumb) list = list.slice(0, spec.summary === 'off' ? (slips ? 2 : 1) : 0);
    if (wantCards) {
      var open = null;
      list.forEach(function (r, i) {
        var pg, host;
        if (slips) {
          if (!open || open.n >= 2) {
            pg = newPage(); env.mount(pg);
            var slots = e('div', 'rc-cols rc-slots'); pg.appendChild(slots);
            open = { page: pg, slots: slots, n: 0 }; pg._conts = []; pages.push(pg);
          }
          if (open.n === 1) open.slots.appendChild(e('div', 'rc-cut'));
          host = e('div', 'rc-slot'); open.slots.appendChild(host); open.n++;
          addUnit(r, host, open.page);
        } else {
          pg = newPage(); env.mount(pg);
          host = e('div', 'rc-cols'); pg.appendChild(host); pg._conts = []; pages.push(pg);
          addUnit(r, host, pg);
        }
        if (slips && i === list.length - 1 && open.n === 1) { open.slots.appendChild(e('div', 'rc-cut rc-hide')); open.slots.appendChild(e('div', 'rc-slot rc-hide')); }
      });

      /* One spacing for the whole class: the roomiest that fits everyone who can fit on a page at all. */
      var overU = function (u) { return u.cols.some(function (c) { return M.over(c); }); };
      var setAll = function (t, x, g) { pages.forEach(function (pg) { level(pg, t, x, g); }); };
      var t = cap, x = 0, g = 0;
      if (units.some(overU)) {
        setAll(0, 0, 0);
        units.forEach(function (u) { u.flowed = overU(u); });
        for (t = cap; t > 0.001; t = Math.max(0, t - 0.12)) { setAll(t, 0, 0); if (!units.some(function (u) { return !u.flowed && overU(u); })) break; }
        if (t <= 0.001) { t = 0; setAll(0, 0, 0); }
      }
      var fit = units.filter(function (u) { return !u.flowed; });
      if (fit.length) {
        var free = function (c) { var last = c.lastElementChild; return last ? (c.clientHeight - (last.getBoundingClientRect().bottom - c.getBoundingClientRect().top)) * MM : 0; };
        x = xCap;
        fit.forEach(function (u) { u.cols.forEach(function (c) { var rows = c.querySelectorAll('.rc-grow tr').length; if (rows) x = Math.min(x, 0.55 * free(c) / (2 * rows)); }); });
        x = Math.max(0, Math.floor(x * 20) / 20);
        setAll(t, x, 0);
        g = slips ? 2.5 : 7;
        fit.forEach(function (u) { u.cols.forEach(function (c) { var n = c.children.length - 1; if (n > 0) g = Math.min(g, 0.8 * free(c) / n); }); });
        g = Math.max(0, Math.floor(g * 20) / 20);
        setAll(t, x, g);
        for (var tries = 0; tries < 4 && fit.some(overU); tries++) { x = tries > 1 ? 0 : x / 2; g = tries > 1 ? 0 : g / 2; setAll(t, x, g); }
      }
      units.forEach(function (u) {
        if (u.sign) u.sign.classList.add('rc-pin');
        if (!u.flowed || env.thumb) return;
        var blocks = [];
        u.cols.forEach(function (c) { while (c.firstChild) blocks.push(c.removeChild(c.firstChild)); });
        var handed = 0;
        env.flow({ blocks: blocks, max: 6, make: function () {
          if (handed < u.cols.length) return { page: u.page, body: u.cols[handed++] };
          var cp = contPage(u.r); level(cp.page, t, x, g); u.page._conts.push(cp.page); handed++;
          return cp;
        } });
      });
    }

    var out = [];
    if (spec.summary !== 'off' && !(env.thumb && out.length)) out = summaryPages();
    pages.forEach(function (pg) { out.push(pg); (pg._conts || []).forEach(function (c) { out.push(c); }); delete pg._conts; });
    if (!out.length) { var blank = newPage(); var bc = e('div', 'rc-cols'); blank.appendChild(bc); col(bc).appendChild(head()); out.push(blank); }
    return out;

    /* ---------- the class summary sheet ---------- */
    function abbreviate(name, max) {
      var chars = Array.from(String(name));
      if (chars.length <= max) return name;
      var words = String(name).trim().split(/[\s\-]+/).filter(function (w) { return /^[^\d(]/.test(w) && !/^(and|of|the|और|एवं)$/i.test(w); });
      if (words.length > 1 && words.length <= Math.max(2, max)) return words.map(function (w) { return Array.from(w)[0].toUpperCase(); }).join('');
      var cut = chars.slice(0, Math.max(2, Math.min(4, max))).join('');
      return cut.replace(/[्‍]+$/, '');
    }
    function summaryPages() {
      var sp = 11, avail = P.w - 2 * sp, n = spec.subjects.length;
      var fixed = 12 + (marks ? 17 + 15 + 13 + (spec.showRank ? 11 : 0) + 24 : 0), nameMin = small ? 30 : 40;
      var sw = n ? M.clamp((avail - fixed - nameMin) / n, 6.2, 24) : 0, maxCh = Math.floor(sw / 1.75), shortened = [];
      var cols = '12mm minmax(0,1fr)' + (n ? ' repeat(' + n + ', ' + sw.toFixed(2) + 'mm)' : '') + (marks ? ' 17mm 15mm 13mm' + (spec.showRank ? ' 11mm' : '') + ' 24mm' : '');
      function row(cls, cells) { var r = e('div', 'rc-srow ' + cls); r.style.gridTemplateColumns = cols; cells.forEach(function (c) { r.appendChild(e('span', c[1] || '', c[0])); }); return r; }
      function headRow() {
        var cells = [[L.roll.replace(/\s*no\.?$/i, ''), ''], [L.name, 'rc-l']];
        spec.subjects.forEach(function (s) { var a = abbreviate(s.name, maxCh); if (a !== s.name && shortened.length < n && !shortened.some(function (q) { return q[1] === s.name; })) shortened.push([a, s.name]); cells.push([a, '']); });
        if (marks) { cells.push([L.total, '']); cells.push(['%', '']); cells.push([L.grade, '']); if (spec.showRank) cells.push([L.rank, '']); cells.push([L.result, '']); }
        return row('rc-shead', cells);
      }
      var blocks = [], rows = env.thumb ? C.list.slice(0, 30) : C.list;
      rows.forEach(function (r, i) {
        var cells = [[r.st.roll, ''], [r.st.name, 'rc-l rc-sname2']];
        r.subs.forEach(function (s) { cells.push([marks ? (s.tot == null ? '–' : fmt(s.tot)) : (s.grade || '–'), '']); });
        if (marks) {
          cells.push([r.has ? fmt(r.tot) : '–', 'rc-b']); cells.push([r.pct == null ? '–' : pct1(r.pct), '']); cells.push([r.grade ? r.grade.grade : '–', 'rc-b']);
          if (spec.showRank) cells.push([r.rank == null ? '–' : String(r.rank), '']);
          cells.push([r.pass == null ? '–' : r.pass ? spec.passText : spec.supportText, r.pass === false ? 'rc-low' : '']);
        }
        blocks.push(row('rc-sline' + (i % 2 ? ' rc-alt' : ''), cells));
      });
      var probe = headRow();   /* fills `shortened` */
      if (marks && C.ranked) {
        var ps = C.list.filter(function (r) { return r.pct != null; }), avg = ps.reduce(function (a, r) { return a + r.pct; }, 0) / ps.length, top = ps.reduce(function (a, r) { return Math.max(a, r.pct); }, 0), ok = ps.filter(function (r) { return r.pass; }).length;
        var stats = e('div', 'rc-stats');
        [[L.avg, pct1(avg) + '%'], [L.highest, pct1(top) + '%'], [spec.passText || L.passed, ok + ' ' + L.of + ' ' + ps.length]].forEach(function (x) { var t = e('span', 'rc-stat'); t.appendChild(e('span', 'rc-fl', x[0])); t.appendChild(e('b', '', x[1])); stats.appendChild(t); });
        blocks.push(stats);
      }
      if (shortened.length) blocks.push(e('div', 'rc-legend', L.short + ': ' + shortened.map(function (x) { return x[0] + ' = ' + x[1]; }).join(',  ')));
      void probe;
      var made = env.flow({ blocks: blocks, make: function (pn) {
        var pg = newPage('rc-sumpage');
        pg.style.setProperty('--mp-pad', sp + 'mm');
        var h = e('div', 'rc-sh');
        var a = e('div', 'rc-sh-a'); a.appendChild(e('div', 'rc-sh-t', spec.title || L.summary)); a.appendChild(e('div', 'rc-sh-s', [L.summary, spec.reportTitle, sessLine].filter(Boolean).join('  ·  ')));
        h.appendChild(a); h.appendChild(e('div', 'rc-sh-c', classLine));
        pg.appendChild(h);
        if (pn === 0 && marks && C.ass.length) pg.appendChild(e('div', 'rc-sh-n', C.ass.map(function (x) { return (x.name || L.marks) + ' ' + fmt(x.max); }).join(' + ') + (C.ass.length > 1 ? ' = ' + fmt(C.fullSum) : '')));
        pg.appendChild(headRow());
        var b = env.body(pg, 'rc-sbody');
        pg.appendChild(e('div', 'mp-foot'));
        return { page: pg, body: b };
      } });
      made.forEach(function (pg, i) { var f = pg.querySelector('.mp-foot'); f.appendChild(e('span', '', [classLine, spec.issued].filter(Boolean).join('  ·  '))); f.appendChild(e('span', '', L.page + ' ' + (i + 1) + ' / ' + made.length)); });
      return made;
    }
  }

  M.define({
    id: 'reportcard',
    css: 'assets/css/mini/reportcard.css',
    defaults: DEFAULTS,
    shapes: {
      assessments: { name: '', max: 100 }, subjects: { name: '', max: 0 }, scale: { min: 0, grade: '', label: '', points: 0 }, skills: { area: '' }, signs: { role: '', name: '' }, skillCols: '',
      students: { name: '', roll: '', dob: '', parent: '', attendance: '', remark: '', marks: [], skills: [] }, 'students[].marks': '', 'students[].skills': ''
    },
    maxItems: { students: 80, subjects: 14, assessments: 4 },
    maxPages: 170,
    fonts: function (s) { return [[s.font, 400], [s.font, 700]]; },
    templates: TEMPLATES,
    controls: controls,
    clean: clean,
    title: function (s) { return [s.reportTitle, s.className, s.section, s.term].filter(Boolean).join(' ').slice(0, 80) || 'Report cards'; },
    render: render
  });
})();
