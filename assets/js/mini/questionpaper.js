/* JustEdit mini app: question paper maker (docs/MINIAPPS.md).
   A test or exam paper from a list of sections and questions: a heading block, numbered questions with a marks column,
   multiple choice, fill in the blank, true or false, match the following, passages and OR alternatives; up to four
   shuffled sets and an answer key. The heading and the questions are flowed block by block, so any length of text stays
   on its pages. No network, nothing leaves the device. ES2018. */
(function () {
  'use strict';
  var M = window.LE && window.LE.mini;
  if (!M) return;
  var doc = document, PX = 96 / 25.4;

  /* ---------- the words printed on the paper ---------- */
  var WORDS = {
    en: { time: 'Time allowed', marks: 'Maximum marks', klass: 'Class', subject: 'Subject', date: 'Date', code: 'Paper code', set: 'Set', name: 'Name', roll: 'Roll no.', section: 'Section', score: 'Marks obtained', instr: 'General instructions', or: 'OR', pto: 'P.T.O.', mark1: 'mark', markN: 'marks', yes: 'True', no: 'False', colA: 'Column A', colB: 'Column B', key: 'Answer key', total: 'Total', q: 'Q', page: function (n, of) { return 'Page ' + n + ' of ' + of; } },
    hi: { time: 'निर्धारित समय', marks: 'पूर्णांक', klass: 'कक्षा', subject: 'विषय', date: 'दिनांक', code: 'प्रश्न-पत्र कोड', set: 'सेट', name: 'नाम', roll: 'अनुक्रमांक', section: 'वर्ग', score: 'प्राप्तांक', instr: 'सामान्य निर्देश', or: 'अथवा', pto: 'कृ.पृ.उ.', mark1: 'अंक', markN: 'अंक', yes: 'सही', no: 'गलत', colA: 'स्तंभ क', colB: 'स्तंभ ख', key: 'उत्तर कुंजी', total: 'कुल', q: 'प्र.', page: function (n, of) { return 'पृष्ठ ' + n + ' / ' + of; } }
  };
  var TYPES = [['mcq', 'Multiple choice'], ['short', 'Short answer'], ['long', 'Long answer'], ['blank', 'Fill in the blank'], ['tf', 'True or false'], ['match', 'Match the following'], ['passage', 'Passage (no number)'], ['note', 'Heading or instruction (no number)'], ['or', 'OR (another choice for the question above)']];
  var TYPE_OK = {}, TYPE_NAME = {};
  TYPES.forEach(function (t) { TYPE_OK[t[0]] = 1; TYPE_NAME[t[0]] = t[1]; });
  var FONTS = ['Tinos', 'Source Serif 4', 'PT Serif', 'Libre Baskerville', 'Noto Serif', 'Inter', 'Noto Sans', 'Atkinson Hyperlegible', 'Nunito', 'Lexend', 'Noto Serif Devanagari', 'Noto Sans Devanagari'];
  var SANS = { 'Inter': 1, 'Noto Sans': 1, 'Atkinson Hyperlegible': 1, 'Nunito': 1, 'Lexend': 1, 'Noto Sans Devanagari': 1 };
  var KA = ['क', 'ख', 'ग', 'घ', 'ङ', 'च', 'छ', 'ज', 'झ', 'ञ'];
  var ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi', 'xvii', 'xviii', 'xix', 'xx'];
  var SUB_RE = /^(\(\S{1,4}\)|[A-Za-z0-9]{1,3}\))\s+(.*)$/;
  var MK_RE = /\s+(?:\[(\d{1,3}(?:\.\d)?)\]|\((\d{1,3}(?:\.\d)?)\s*marks?\))\s*$/i;
  var PIN_RE = /^(all|none|both|neither)\b.*\b(above|these|them)\b|^(उपरोक्त|इनमें से)/i;

  function isQ(t) { return t !== 'passage' && t !== 'note' && t !== 'or'; }
  function fmtN(n) { return Math.round(n) === n ? String(n) : String(Math.round(n * 10) / 10); }
  /* A question's text as rows: the stem, then parts such as (a), (b). A line may end with [2] for its own marks. */
  function parts(text) {
    var out = [];
    String(text || '').split('\n').forEach(function (ln) {
      ln = ln.trim();
      if (!ln) return;
      var mk = 0, m = MK_RE.exec(ln);
      if (m) { mk = Number(m[1] || m[2]) || 0; ln = ln.slice(0, m.index); }
      var sub = SUB_RE.exec(ln);
      out.push(sub ? { label: sub[1], text: sub[2], marks: mk } : { label: '', text: ln, marks: mk });
    });
    return out;
  }
  function marksOf(q) {
    if (q.marks > 0) return q.marks;
    var t = 0;
    parts(q.text).forEach(function (p) { t += p.marks; });
    return t;
  }
  function pairs(q) {
    var left = [], right = [];
    (q.options || []).forEach(function (ln) {
      var i = String(ln).indexOf('|'), a = (i < 0 ? String(ln) : String(ln).slice(0, i)).trim(), b = i < 0 ? '' : String(ln).slice(i + 1).trim();
      if (!a && !b) return;
      var id = left.length + right.length;
      if (a) left.push({ id: id, text: a, pair: b ? id + 1 : -1 });
      if (b) right.push({ id: a ? id + 1 : id, text: b });
    });
    return { left: left, right: right };
  }
  /* sections → units: a question with its OR alternatives, or a passage or heading that carries no number */
  function build(s) {
    return s.sections.map(function (sec, si) {
      var units = [], total = 0, count = 0, each = null, same = true;
      sec.questions.forEach(function (q, qi) {
        var prev = units[units.length - 1];
        if (q.type === 'or' && prev && prev.isQ) { prev.alts.push(q); return; }
        var u = { q: q, qi: qi, si: si, alts: [], type: q.type === 'or' ? 'short' : q.type };
        u.isQ = isQ(u.type);
        if (u.isQ) {
          u.marks = marksOf(q); total += u.marks; count++;
          if (each === null) each = u.marks; else if (each !== u.marks) same = false;
        }
        units.push(u);
      });
      return { sec: sec, si: si, units: units, total: total, count: count, each: same && count > 1 && each > 0 ? each : 0 };
    });
  }

  /* ---------- reading pasted text into questions ---------- */
  function parsePaste(text) {
    var secs = [], loose = [], cur = null, list = loose, mode = '', nextOr = false, letters = [];
    function flushLetters() {
      if (!cur || !letters.length) { letters = []; return; }
      var asOptions = letters.length >= 2 && letters.every(function (l) { return l.text.length <= 70 && !MK_RE.test(' ' + l.raw) && l.text.indexOf('?') < 0; });
      if (asOptions) { cur.options = letters.map(function (l) { return l.text; }); cur.type = 'mcq'; cur.lines = 0; }
      else cur.text += letters.map(function (l) { return '\n' + l.raw; }).join('');
      letters = [];
    }
    function done() {
      flushLetters();
      if (!cur) return;
      if (cur.type === 'short') {
        if (/_{3,}/.test(cur.text)) { cur.type = 'blank'; cur.lines = 0; }
        else if (cur.marks >= 4) { cur.type = 'long'; cur.lines = 8; }
      }
      if (cur.type === 'mcq' || cur.type === 'tf' || cur.type === 'match' || cur.type === 'passage') cur.lines = 0;
      cur = null; mode = '';
    }
    function start(type, t) {
      done();
      var mk = 1, m = MK_RE.exec(' ' + t);
      if (m) { mk = Number(m[1] || m[2]) || 1; t = (' ' + t).slice(0, m.index).trim(); }
      cur = { type: nextOr ? 'or' : type, text: t, options: [], marks: type === 'passage' ? 0 : mk, lines: type === 'short' ? 3 : 0, answer: '' };
      nextOr = false;
      list.push(cur);
    }
    String(text || '').split(/\r?\n/).forEach(function (raw) {
      var ln = raw.trim(), m;
      if (!ln) { if (mode === 'passage') done(); return; }
      if ((m = /^(section|part|खंड|खण्ड)\b\s*(.*)$/i.exec(ln)) && ln.length < 140) {
        done();
        var i = ln.indexOf(':'), sec = { title: (i < 0 ? ln : ln.slice(0, i)).trim(), note: i < 0 ? '' : ln.slice(i + 1).trim(), questions: [] };
        secs.push(sec); list = sec.questions; return;
      }
      if (/^(or|अथवा)$/i.test(ln)) { done(); nextOr = true; return; }
      if ((m = /^(?:ans(?:wer)?|key|उत्तर)\s*[:.\-]\s*(.*)$/i.exec(ln)) && cur) { flushLetters(); cur.answer = m[1]; return; }
      if ((m = /^(?:passage|गद्यांश)\s*:\s*(.*)$/i.exec(ln))) { start('passage', m[1]); mode = 'passage'; return; }
      if ((m = /^(?:true or false|true\/false|t\/f)\s*[:.\-]\s*(.*)$/i.exec(ln))) { start('tf', m[1]); return; }
      if ((m = /^match\b(.*)$/i.exec(ln)) && ln.indexOf('|') < 0) { start('match', ln.replace(/^match\s*:\s*/i, '') || 'Match the following.'); mode = 'match'; return; }
      if ((m = /^(?:q(?:uestion)?\.?\s*\d{0,3}\s*[:.)]|\d{1,3}\s*[.)]|प्र(?:श्न)?\.?\s*\d{0,3}\s*[:.)])\s*(.*)$/i.exec(ln))) { start('short', m[1]); return; }
      if (cur && mode === 'match' && ln.indexOf('|') >= 0) { cur.options.push(ln); return; }
      if (cur && mode !== 'passage' && (m = /^\(?([A-Ha-h])[).]\s+(.+)$/.exec(ln))) { letters.push({ raw: ln, text: m[2] }); return; }
      if (cur) { flushLetters(); cur.text += (cur.text ? '\n' : '') + ln; return; }
      start('short', ln);
    });
    done();
    var n = loose.length;
    secs.forEach(function (x) { n += x.questions.length; });
    return { loose: loose, sections: secs, count: n };
  }
  function mountPaste(host, api) {
    var ta = M.el('textarea'), row = M.el('div'), btn = M.el('button', '', 'Add these questions'), msg = M.el('span', '', '');
    ta.rows = 7;
    ta.setAttribute('aria-label', 'Questions as text');
    ta.placeholder = 'Section B: Short answers\nQ: Name the largest planet. [1]\nA) Earth\nB) Jupiter\nC) Mars\nAns: B\nQ: Why do we see lightning before we hear thunder? [2]\nOR\nQ: Why does sound not travel in a vacuum? [2]';
    ta.style.cssText = 'display:block;width:100%;box-sizing:border-box;min-height:120px;padding:8px 12px;border:1px solid rgba(128,128,128,.45);border-radius:8px;background:transparent;color:inherit;font:inherit;line-height:1.4;resize:vertical';
    row.style.cssText = 'display:flex;align-items:center;gap:12px;margin-top:8px;flex-wrap:wrap';
    btn.type = 'button';
    btn.style.cssText = 'padding:8px 16px;border:1px solid rgba(128,128,128,.45);border-radius:8px;background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer';
    msg.style.cssText = 'font-size:13px;opacity:.8';
    msg.setAttribute('role', 'status');
    btn.addEventListener('click', function () {
      var got = parsePaste(ta.value);
      if (!got.count) { msg.textContent = 'No questions found. Start each one on a new line with Q: or a number.'; return; }
      var secs = M.clone(api.spec().sections || []);
      if (got.loose.length) {
        if (!secs.length) secs.push({ title: '', note: '', questions: [] });
        secs[secs.length - 1].questions = secs[secs.length - 1].questions.concat(got.loose);
      }
      secs = secs.concat(got.sections);
      api.set({ sections: secs }, true);
      msg.textContent = 'Added ' + got.count + (got.count === 1 ? ' question.' : ' questions.');
      ta.value = '';
    });
    row.appendChild(btn); row.appendChild(msg);
    host.appendChild(ta); host.appendChild(row);
    return { update: function () {}, destroy: function () {} };
  }

  /* ---------- sample papers ---------- */
  function mc(text, opts, ans, marks) { return { type: 'mcq', text: text, options: opts, marks: marks == null ? 1 : marks, lines: 0, answer: ans || '' }; }
  function sa(text, marks, ans, lines) { return { type: 'short', text: text, options: [], marks: marks, lines: lines == null ? 3 : lines, answer: ans || '' }; }
  function la(text, marks, ans, lines) { return { type: 'long', text: text, options: [], marks: marks, lines: lines == null ? 8 : lines, answer: ans || '' }; }
  function fb(text, ans, marks) { return { type: 'blank', text: text, options: [], marks: marks == null ? 1 : marks, lines: 0, answer: ans || '' }; }
  function tf(text, ans, marks) { return { type: 'tf', text: text, options: [], marks: marks == null ? 1 : marks, lines: 0, answer: ans || '' }; }
  function mt(text, rows, marks) { return { type: 'match', text: text, options: rows, marks: marks, lines: 0, answer: '' }; }
  function ps(text) { return { type: 'passage', text: text, options: [], marks: 0, lines: 0, answer: '' }; }
  function hd(text) { return { type: 'note', text: text, options: [], marks: 0, lines: 0, answer: '' }; }
  function alt(text, ans) { return { type: 'or', text: text, options: [], marks: 0, lines: 0, answer: ans || '' }; }
  function sec(title, note, questions) { return { title: title, note: note, questions: questions }; }
  var BLANK_Q = { type: 'short', text: '', options: [], marks: 1, lines: 3, answer: '' };

  var UNIT_TEST = [
    sec('SECTION A', 'Multiple choice questions. Choose the correct option.', [
      mc('Which of these is a kharif crop?', ['Wheat', 'Paddy', 'Mustard', 'Gram'], 'B'),
      mc('The process of loosening and turning the soil is called', ['tilling', 'sowing', 'weeding', 'threshing'], 'A'),
      mc('Which microorganism turns milk into curd?', ['Yeast', 'Rhizobium', 'Lactobacillus', 'Penicillium'], 'C'),
      mc('Which non-metal is a liquid at room temperature?', ['Mercury', 'Sodium', 'Iodine', 'Bromine'], 'D'),
      mc('The SI unit of pressure is the', ['newton', 'pascal', 'joule', 'watt'], 'B'),
      mc('Sound cannot travel through', ['air', 'water', 'steel', 'a vacuum'], 'D'),
      mc('Which of these is NOT a way of preserving food?', ['Salting', 'Freezing', 'Germination', 'Pasteurisation'], 'C'),
      mc('The frequency of a sound is measured in', ['hertz', 'decibels', 'metres', 'seconds'], 'A')
    ]),
    sec('SECTION B', 'Fill in the blanks, mark the statements and match the columns.', [
      fb('Coal, petroleum and natural gas are called ______ fuels.', 'fossil'),
      fb('The force that a charged body exerts on another body is called ______ force.', 'electrostatic'),
      fb('The loudness of a sound is measured in ______.', 'decibels (dB)'),
      tf('Friction always opposes the relative motion between two surfaces in contact.', 'True'),
      tf('All metals are solid at room temperature.', 'False. Mercury is a liquid.'),
      tf('Yeast makes bread dough rise because it gives out carbon dioxide.', 'True'),
      mt('Match each item in Column A with its description in Column B.', ['Rhizobium | Fixes nitrogen in the soil', 'Penicillin | An antibiotic', 'Plasmodium | Causes malaria', 'Yeast | Used in baking'], 4)
    ]),
    sec('SECTION C', 'Short answer questions. Answer each in two or three sentences.', [
      sa('What are fossil fuels? Give two examples.', 2, 'Fuels formed from the remains of dead plants and animals over millions of years. Coal, petroleum.'),
      sa('Why are copper wires used for electrical connections? Give two reasons.', 2, 'Copper is a good conductor of electricity and is ductile, so it can be drawn into wires.'),
      sa('State two ways of reducing friction.', 2, 'Using lubricants such as oil or grease; using ball bearings or wheels; polishing the surfaces.'),
      sa('Give one difference between manure and fertiliser.', 2, 'Manure is a natural substance made from plant and animal waste; a fertiliser is a chemical made in factories.'),
      sa('Why does a sharp knife cut better than a blunt one?', 2, 'A sharp edge has a smaller area, so the same force gives a greater pressure.'),
      sa('Name two diseases caused by microorganisms in humans. How does one of them spread?', 2, 'Cholera and typhoid, which spread through contaminated water and food. (Any two correct diseases.)')
    ]),
    sec('SECTION D', 'Long answer questions.', [
      la('Explain the main steps of crop production, from preparing the soil to storing the grain.', 5, 'Preparation of soil, sowing, adding manure and fertilisers, irrigation, weeding, harvesting, storage. One mark for each step explained, to a maximum of five.'),
      alt('What is irrigation? Describe two modern methods of irrigation and write one advantage of each.', 'Supplying water to crops at regular intervals. Sprinkler system: suits uneven land. Drip system: saves water, suits fruit plants.'),
      la('(a) Define pressure and write its formula. [1]\n(b) A force of 200 N acts on an area of 0.5 m². Calculate the pressure. [2]\n(c) Why are the walls of a dam made thicker at the bottom? [2]', 5, '(a) Force acting on a unit area. Pressure = force ÷ area.\n(b) 200 ÷ 0.5 = 400 Pa.\n(c) Liquid pressure increases with depth, so the base must bear a greater pressure.')
    ])
  ];

  var CLASS_TEST = [
    sec('', '', [
      mc('Which fraction is equal to 1/2?', ['2/6', '3/6', '2/5', '4/6'], 'B'),
      mc('0.75 written as a fraction in its lowest terms is', ['3/4', '7/5', '75/10', '1/75'], 'A'),
      fb('3/5 + 1/5 = ______', '4/5'),
      fb('2.5 × 10 = ______', '25'),
      tf('7/8 is greater than 3/4.', 'True'),
      tf('0.5 and 0.05 are equal.', 'False'),
      sa('Arrange in ascending order: 2/3, 1/2, 5/6', 2, '1/2, 2/3, 5/6', 2),
      sa('Subtract 2.75 from 6.4.', 2, '3.65', 2),
      sa('Riya had 3/4 m of ribbon. She used 1/2 m to wrap a gift. How much ribbon is left?', 3, '3/4 − 1/2 = 1/4 m', 3),
      sa('A bottle holds 1.5 litres of juice. How many litres do 6 such bottles hold? Show your working.', 3, '1.5 × 6 = 9 litres', 3),
      la('Meena bought 2.5 kg of apples at ₹120 per kg and 1.5 kg of oranges at ₹80 per kg.\n(a) Find the total cost. [3]\n(b) She paid with a ₹500 note. How much change did she get? [1]', 4, '(a) 300 + 120 = ₹420\n(b) 500 − 420 = ₹80', 5)
    ])
  ];

  var QUIZ = [
    sec('', '', [
      mc('Which is the largest planet in our solar system?', ['Earth', 'Jupiter', 'Saturn', 'Mars'], 'B'),
      mc('What is the capital of Australia?', ['Sydney', 'Melbourne', 'Canberra', 'Perth'], 'C'),
      mc('Who wrote the play "Romeo and Juliet"?', ['Charles Dickens', 'William Shakespeare', 'Jane Austen', 'Mark Twain'], 'B'),
      mc('How many continents are there?', ['Five', 'Six', 'Seven', 'Eight'], 'C'),
      mc('Which gas do plants take in to make food?', ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Hydrogen'], 'C'),
      mc('Which is the largest ocean?', ['Atlantic', 'Indian', 'Arctic', 'Pacific'], 'D'),
      mc('How many sides does a hexagon have?', ['5', '6', '7', '8'], 'B'),
      mc('Which organ pumps blood around the body?', ['Lungs', 'Liver', 'Heart', 'Kidneys'], 'C'),
      mc('At sea level, water boils at', ['50 °C', '90 °C', '100 °C', '120 °C'], 'C'),
      mc('Which is the smallest prime number?', ['0', '1', '2', '3'], 'C'),
      mc('Mount Everest lies in which mountain range?', ['The Alps', 'The Andes', 'The Himalayas', 'The Rockies'], 'C'),
      mc('Which instrument measures temperature?', ['Barometer', 'Thermometer', 'Compass', 'Ammeter'], 'B'),
      mc('The national animal of India is the', ['lion', 'elephant', 'tiger', 'peacock'], 'C'),
      mc('How many days are there in a leap year?', ['364', '365', '366', '367'], 'C'),
      mc('Which planet is called the Red Planet?', ['Venus', 'Mars', 'Mercury', 'Neptune'], 'B'),
      mc('H₂O is the chemical formula of', ['salt', 'water', 'sugar', 'oxygen'], 'B'),
      mc('Who was the first person to walk on the Moon?', ['Yuri Gagarin', 'Neil Armstrong', 'Buzz Aldrin', 'Rakesh Sharma'], 'B'),
      mc('Which is the hardest natural substance?', ['Gold', 'Iron', 'Diamond', 'Quartz'], 'C'),
      mc('The Great Wall is in', ['Japan', 'China', 'Korea', 'Mongolia'], 'B'),
      mc('How many players does a cricket team have on the field?', ['9', '10', '11', '12'], 'C'),
      mc('Which vitamin does sunlight help the body to make?', ['Vitamin A', 'Vitamin B', 'Vitamin C', 'Vitamin D'], 'D'),
      mc('The currency of Japan is the', ['yuan', 'won', 'yen', 'ringgit'], 'C'),
      mc('What is 15% of 200?', ['15', '20', '30', '45'], 'C'),
      mc('Which of these is a renewable source of energy?', ['Coal', 'Petrol', 'Solar power', 'Natural gas'], 'C'),
      mc('On which continent is the Sahara Desert?', ['Asia', 'Africa', 'Australia', 'South America'], 'B')
    ])
  ];

  var MATHS = [
    sec('SECTION A', 'Choose the correct option.', [
      mc('(−8) + 5 =', ['−13', '−3', '3', '13'], 'B'),
      mc('The product of (−4) and (−6) is', ['−24', '−10', '10', '24'], 'D'),
      mc('2/3 of 18 is', ['6', '9', '12', '27'], 'C'),
      mc('The solution of x + 7 = 12 is', ['x = 5', 'x = 19', 'x = −5', 'x = 84'], 'A'),
      mc('The complement of an angle of 35° is', ['55°', '65°', '145°', '325°'], 'A'),
      mc('The mean of 4, 6, 8, 10 and 12 is', ['6', '8', '10', '40'], 'B'),
      mc('25% of 80 is', ['20', '25', '32', '40'], 'A'),
      mc('A triangle with all three sides equal is called', ['scalene', 'isosceles', 'equilateral', 'right-angled'], 'C'),
      mc('The perimeter of a square of side 9 cm is', ['18 cm', '27 cm', '36 cm', '81 cm'], 'C'),
      mc('0.6 × 0.3 =', ['0.018', '0.18', '1.8', '18'], 'B')
    ]),
    sec('SECTION B', 'Very short answer questions.', [
      sa('Find the value of (−15) × 4 + (−20) ÷ 5.', 2, '−60 + (−4) = −64', 2),
      sa('Simplify: 3/4 + 5/6', 2, '9/12 + 10/12 = 19/12 = 1 7/12', 2),
      sa('Solve: 3x − 5 = 16', 2, '3x = 21, so x = 7', 2),
      sa('Two angles of a triangle measure 65° and 45°. Find the third angle.', 2, '180° − (65° + 45°) = 70°', 2),
      sa('Find the median and the mode of: 3, 7, 5, 7, 9, 4, 7', 2, 'In order: 3, 4, 5, 7, 7, 7, 9. Median = 7, mode = 7.', 2)
    ]),
    sec('SECTION C', 'Short answer questions. Show your working.', [
      sa('A shopkeeper buys a chair for ₹800 and sells it for ₹920. Find his profit and his profit per cent.', 3, 'Profit = ₹120. Profit % = 120 ÷ 800 × 100 = 15%.', 4),
      sa('The sum of three consecutive numbers is 72. Find the numbers.', 3, 'x + (x + 1) + (x + 2) = 72, so x = 23. The numbers are 23, 24 and 25.', 4),
      sa('A rectangular park is 45 m long and 28 m wide. Find its area. Also find the cost of fencing it at ₹12 per metre.', 3, 'Area = 1260 m². Perimeter = 146 m. Cost = 146 × 12 = ₹1752.', 4),
      sa('In an isosceles triangle the vertex angle is 40°. Find each base angle.', 3, '(180° − 40°) ÷ 2 = 70°', 4),
      alt('The angles of a triangle are in the ratio 2 : 3 : 4. Find the angles.', '2x + 3x + 4x = 180°, so x = 20°. The angles are 40°, 60° and 80°.'),
      sa('A car travels 150 km in 2.5 hours. Find its speed. How far will it travel in 4 hours at the same speed?', 3, 'Speed = 60 km/h. Distance = 60 × 4 = 240 km.', 4)
    ]),
    sec('SECTION D', 'Long answer questions.', [
      la('The marks of 10 students in a test are: 12, 15, 18, 15, 20, 9, 15, 18, 12, 16\n(a) Find the mean. [2]\n(b) Find the median. [2]\n(c) Find the mode. [1]', 5, '(a) 150 ÷ 10 = 15\n(b) In order: 9, 12, 12, 15, 15, 15, 16, 18, 18, 20. Median = 15.\n(c) 15', 8),
      la('Ravi is 4 years older than his sister Anu. Five years ago, the sum of their ages was 26.\n(a) Form an equation, taking Anu\'s present age as x years. [2]\n(b) Find their present ages. [3]', 5, '(a) (x − 5) + (x + 4 − 5) = 26\n(b) 2x − 6 = 26, so x = 16. Anu is 16 and Ravi is 20.', 8),
      alt('One number is 5 more than twice another number. Their sum is 41. Find the two numbers.', 'x + (2x + 5) = 41, so x = 12. The numbers are 12 and 29.'),
      la('A hall is 12 m long and 9 m wide. Its floor is to be covered with square tiles of side 30 cm.\n(a) Find the area of the floor. [1]\n(b) How many tiles are needed? [2]\n(c) Find the cost of the tiles at ₹45 each. [2]', 5, '(a) 108 m²\n(b) One tile = 0.09 m². 108 ÷ 0.09 = 1200 tiles.\n(c) 1200 × 45 = ₹54,000', 8)
    ])
  ];

  var SCIENCE = [
    sec('SECTION A: PHYSICS', '', [
      mc('The SI unit of speed is', ['m/s', 'km', 'm/s²', 'kg'], 'A'),
      mc('Which of these is a good conductor of heat?', ['Wood', 'Plastic', 'Copper', 'Glass'], 'C'),
      fb('The distance covered by an object in unit time is called its ______.', 'speed'),
      fb('A ______ thermometer is used to measure body temperature.', 'clinical'),
      sa('A bus covers 180 km in 3 hours. Calculate its average speed.', 2, '180 ÷ 3 = 60 km/h'),
      sa('Why do we prefer light-coloured clothes in summer?', 2, 'Light colours reflect most of the heat that falls on them, so we feel cooler.'),
      la('(a) Name the three ways in which heat is transferred. [2]\n(b) Explain why a sea breeze blows during the day. [2]', 4, '(a) Conduction, convection and radiation.\n(b) Land heats up faster than the sea. Warm air over the land rises and cooler air from the sea moves in to take its place.')
    ]),
    sec('SECTION B: CHEMISTRY', '', [
      mc('Which of these turns blue litmus red?', ['Soap solution', 'Lemon juice', 'Baking soda solution', 'Lime water'], 'B'),
      mc('The rusting of iron is a', ['physical change', 'chemical change', 'reversible change', 'change of state'], 'B'),
      fb('The reaction between an acid and a base is called ______.', 'neutralisation'),
      fb('Turmeric is a natural ______.', 'indicator'),
      sa('Why is an antacid tablet taken to relieve acidity?', 2, 'An antacid is a mild base. It neutralises the extra acid in the stomach.'),
      sa('Give two differences between a physical change and a chemical change.', 2, 'Physical: no new substance, usually reversible. Chemical: a new substance forms, usually cannot be reversed.'),
      la('(a) What is rusting? Write the two conditions needed for it. [2]\n(b) State two ways of preventing rusting. [2]', 4, '(a) The slow change of iron into a brown flaky substance. It needs both air (oxygen) and water.\n(b) Painting or greasing; galvanising (a coat of zinc).')
    ]),
    sec('SECTION C: BIOLOGY', '', [
      mc('Green plants make their food by', ['respiration', 'photosynthesis', 'transpiration', 'digestion'], 'B'),
      mc('Most of the digested food is absorbed in the', ['stomach', 'small intestine', 'large intestine', 'food pipe'], 'B'),
      tf('Fungi make their own food.', 'False'),
      tf('Stomata are found mainly on the surface of leaves.', 'True'),
      mt('Match the plant part with the work it does.', ['Stomata | Exchange of gases', 'Root hair | Absorbs water', 'Chlorophyll | Traps sunlight', 'Xylem | Carries water upwards'], 4),
      sa('Why do we breathe faster after running?', 2, 'The body needs more energy, so it needs more oxygen. Faster breathing brings in more oxygen.'),
      sa('Write one difference between arteries and veins.', 2, 'Arteries carry blood away from the heart; veins carry blood back to the heart.'),
      la('Describe the journey of food from the mouth to the small intestine. Name each organ and write one thing that happens there.', 4, 'Mouth: chewing, saliva acts on starch. Food pipe: pushes food down. Stomach: churning, acid and juices act on proteins. Small intestine: digestion is completed and food is absorbed.'),
      alt('What is photosynthesis? Name the raw materials and the products.', 'The process by which green plants make food using sunlight. Raw materials: carbon dioxide and water. Products: glucose and oxygen.')
    ])
  ];

  var ENGLISH = [
    sec('SECTION A: READING', '', [
      hd('Read the passage and answer the questions that follow.'),
      ps('When the old bus stopped running, the people of Malwadi thought its story was over. Mrs Fernandes, the retired headmistress, thought otherwise. She had the seats taken out, painted the bus bright yellow and filled it with shelves. Within a month the bus was a library on wheels.\n\nEvery Saturday the library bus was pushed to the banyan tree near the market. Children came first, then farmers on their way home, then grandparents who wanted the newspaper read aloud. Nobody paid a fee. The only rule, written on the door, was simple: bring the book back, and bring a friend.\n\nToday the bus holds more than two thousand books, most of them gifts from readers. "A bus is made to carry people from one place to another," says Mrs Fernandes. "This one still does. It just uses stories instead of wheels."'),
      mc('Who turned the bus into a library?', ['A farmer', 'The bus driver', 'Mrs Fernandes', 'The children'], 'C'),
      mc('Where does the bus stand every Saturday?', ['At the school gate', 'Near the banyan tree', 'Outside the bus depot', 'Beside the river'], 'B'),
      sa('What was the only rule of the library?', 2, 'Bring the book back, and bring a friend.'),
      sa('Why does Mrs Fernandes say that the bus still carries people?', 2, 'Its stories take readers to other places in their minds.'),
      sa('Find words in the passage that mean the same as:\n(a) presents\n(b) plain and easy', 2, '(a) gifts\n(b) simple'),
      sa('Suggest a suitable title for the passage. Give a reason for your choice.', 2, 'Any fitting title with a reason, such as "The Library on Wheels".')
    ]),
    sec('SECTION B: GRAMMAR', '', [
      hd('Fill in each blank with the correct form of the verb in brackets.'),
      fb('She ______ (go) to the market every Sunday.', 'goes'),
      fb('They ______ (play) football when it started to rain.', 'were playing'),
      fb('I ______ (finish) my homework already.', 'have finished'),
      hd('Do as directed.'),
      sa('Change into the passive voice: The gardener waters the plants.', 1, 'The plants are watered by the gardener.', 2),
      sa('Change into indirect speech: Ravi said, "I am tired."', 1, 'Ravi said that he was tired.', 2),
      sa('Join the sentences using "although": It was raining. We went for a walk.', 1, 'Although it was raining, we went for a walk.', 2),
      mt('Match each word with its opposite.', ['ancient | modern', 'generous | selfish', 'victory | defeat', 'expand | shrink'], 4)
    ]),
    sec('SECTION C: WRITING', '', [
      la('Write a letter to your friend inviting him or her to spend the summer holidays at your home. (About 100 words)', 5, 'Format 1, content 3, expression 1.', 12),
      alt('Write a notice for your school board about an inter-house quiz to be held next Friday. (About 50 words)', 'Format 1, content 3, expression 1.'),
      la('Write a paragraph of about 120 words on any one of these topics:\n(a) A day without electricity\n(b) My favourite corner of the house\n(c) Why trees matter', 5, 'Content 3, expression 1, accuracy 1.', 12)
    ])
  ];

  var SOCIAL = [
    sec('SECTION A', 'Objective questions.', [
      mc('The Harappan city known for its Great Bath is', ['Lothal', 'Mohenjo-daro', 'Kalibangan', 'Dholavira'], 'B'),
      mc('The imaginary line that divides the Earth into the Northern and Southern Hemispheres is the', ['Prime Meridian', 'Equator', 'Tropic of Cancer', 'Arctic Circle'], 'B'),
      mc('Who is the head of a Gram Panchayat?', ['Sarpanch', 'Collector', 'Mayor', 'Governor'], 'A'),
      mc('The Earth takes about how long to complete one rotation?', ['12 hours', '24 hours', '30 days', '365 days'], 'B'),
      fb('Ashoka gave up war after the battle of ______.', 'Kalinga'),
      fb('______ is the largest continent.', 'Asia'),
      fb('In a democracy, the government is chosen by the ______.', 'people'),
      tf('The Sun rises in the west.', 'False'),
      tf('The Vedas are among the oldest texts of India.', 'True'),
      tf('In India, every citizen aged 18 or above has the right to vote.', 'True')
    ]),
    sec('SECTION B', '', [
      mt('Match the following.', ['Globe | A model of the Earth', 'Atlas | A book of maps', 'Compass | Shows directions', 'Axis | The imaginary line on which the Earth spins', 'Orbit | The path of the Earth around the Sun'], 5)
    ]),
    sec('SECTION C', 'Answer each question in about 40 words.', [
      sa('Why did early humans move from place to place? Give three reasons.', 3, 'In search of food, in search of water, and to follow the animals they hunted as the seasons changed.', 4),
      sa('Name the three heat zones of the Earth.', 3, 'The Torrid Zone, the Temperate Zone and the Frigid Zone.', 4),
      sa('Write any three functions of a Gram Panchayat.', 3, 'Building and repairing roads and drains, supplying drinking water, keeping records of births and deaths. (Any three.)', 4),
      sa('Describe any three features of Harappan cities.', 3, 'Planned streets in a grid, covered drains, houses of baked bricks, a citadel and a lower town. (Any three.)', 4),
      sa('What is the difference between the rotation and the revolution of the Earth?', 3, 'Rotation is the spinning of the Earth on its axis (24 hours, causes day and night). Revolution is its movement around the Sun (one year, causes seasons).', 4)
    ]),
    sec('SECTION D', 'Answer each question in about 100 words.', [
      la('Describe the life and achievements of Emperor Ashoka. Why is he remembered as a great ruler?', 5, 'Mauryan emperor; the Kalinga war and his change of heart; dhamma; edicts on rocks and pillars; welfare works such as roads, wells and hospitals.', 10),
      alt('Describe the main occupations of the people of the Harappan civilisation.', 'Farming, herding, crafts such as bead making and pottery, and trade with distant lands.'),
      la('What is diversity? Explain with examples how India shows unity in diversity.', 5, 'Differences in language, food, dress, festivals and religion; shared national symbols, festivals celebrated together, the freedom struggle.', 10)
    ])
  ];

  var HINDI = [
    sec('खंड क', 'अपठित गद्यांश', [
      hd('निम्नलिखित गद्यांश को ध्यान से पढ़कर नीचे दिए गए प्रश्नों के उत्तर लिखिए।'),
      ps('पेड़ हमारे सच्चे मित्र हैं। वे हमें छाया, फल, फूल और लकड़ी देते हैं। पेड़ हवा को शुद्ध करते हैं और वर्षा लाने में सहायता करते हैं। पक्षी पेड़ों पर अपने घोंसले बनाते हैं और थके हुए यात्री उनकी छाया में आराम करते हैं।\n\nआज मनुष्य अपने लाभ के लिए पेड़ों को काट रहा है। इससे धरती का तापमान बढ़ रहा है और वर्षा कम हो रही है। यदि हम चाहते हैं कि हमारी धरती हरी-भरी रहे, तो हमें अधिक से अधिक पेड़ लगाने चाहिए और उनकी देखभाल करनी चाहिए।'),
      sa('पेड़ हमें क्या-क्या देते हैं?', 2, 'छाया, फल, फूल और लकड़ी।'),
      sa('पेड़ों को काटने से क्या हानि हो रही है?', 2, 'धरती का तापमान बढ़ रहा है और वर्षा कम हो रही है।'),
      sa('धरती को हरा-भरा रखने के लिए हमें क्या करना चाहिए?', 2, 'अधिक से अधिक पेड़ लगाने चाहिए और उनकी देखभाल करनी चाहिए।'),
      mc('"मित्र" शब्द का विलोम है', ['सखा', 'शत्रु', 'साथी', 'बंधु'], 'B'),
      sa('गद्यांश के लिए एक उचित शीर्षक लिखिए।', 1, 'पेड़: हमारे सच्चे मित्र', 1)
    ]),
    sec('खंड ख', 'व्याकरण', [
      mc('"सूर्य" का पर्यायवाची शब्द है', ['चंद्र', 'दिनकर', 'तारा', 'गगन'], 'B'),
      mc('"लड़का" शब्द का बहुवचन है', ['लड़की', 'लड़के', 'लड़कपन', 'लड़कियाँ'], 'B'),
      mc('"सुंदर" शब्द है', ['संज्ञा', 'सर्वनाम', 'विशेषण', 'क्रिया'], 'C'),
      mc('"आँखों का तारा" मुहावरे का अर्थ है', ['बहुत प्यारा', 'बहुत दूर', 'बहुत चमकीला', 'बहुत छोटा'], 'A'),
      fb('उचित कारक चिह्न भरिए: राम ______ पुस्तक पढ़ी।', 'ने'),
      fb('रिक्त स्थान भरिए: सूर्य ______ दिशा में उगता है।', 'पूर्व'),
      mt('शब्दों को उनके विलोम शब्दों से मिलाइए।', ['दिन | रात', 'सुख | दुख', 'आदर | अनादर', 'ज्ञान | अज्ञान'], 4),
      sa('निम्नलिखित शब्दों से एक-एक वाक्य बनाइए:\n(क) परिश्रम\n(ख) ईमानदार', 2, 'कोई भी सही वाक्य।', 4)
    ]),
    sec('खंड ग', 'लेखन', [
      la('अपने विद्यालय के प्रधानाचार्य को दो दिन के अवकाश के लिए प्रार्थना-पत्र लिखिए।', 5, 'प्रारूप 2, विषय-वस्तु 2, भाषा 1', 12),
      alt('अपने मित्र को जन्मदिन की बधाई देते हुए एक पत्र लिखिए।', 'प्रारूप 2, विषय-वस्तु 2, भाषा 1'),
      la('निम्नलिखित में से किसी एक विषय पर लगभग 100 शब्दों में अनुच्छेद लिखिए:\n(क) मेरा प्रिय त्योहार\n(ख) पुस्तकालय का महत्व\n(ग) वर्षा ऋतु', 5, 'विषय-वस्तु 3, भाषा 2', 12)
    ])
  ];

  var EVS = [
    sec('A. Tick the correct answer', '', [
      mc('Which part of a plant grows under the ground?', ['Leaf', 'Root', 'Flower', 'Fruit'], 'B'),
      mc('Which of these animals lives in water?', ['Cow', 'Sparrow', 'Fish', 'Goat'], 'C'),
      mc('We get wool from a', ['hen', 'sheep', 'dog', 'cat'], 'B'),
      mc('Which of these travels on water?', ['Bus', 'Train', 'Bicycle', 'Boat'], 'D')
    ]),
    sec('B. Fill in the blanks', '', [
      fb('Plants need water, air and ______ to grow.', 'sunlight'),
      fb('A baby dog is called a ______.', 'puppy'),
      fb('We should wash our ______ before eating.', 'hands'),
      fb('The ______ gives us light and heat during the day.', 'Sun')
    ]),
    sec('C. True or false', '', [
      tf('Most leaves are green.', 'True'),
      tf('Fish can fly in the sky.', 'False'),
      tf('We should waste water.', 'False'),
      tf('Birds have feathers.', 'True')
    ]),
    sec('D. Match the animal with what it gives us', '', [
      mt('Draw a line or write the letter.', ['Cow | Milk', 'Hen | Eggs', 'Bee | Honey', 'Sheep | Wool'], 4)
    ]),
    sec('E. Answer in one sentence', '', [
      sa('Name two things we get from plants.', 2, 'Fruits, vegetables, wood, shade. (Any two.)', 2),
      sa('Why should we not cut down trees?', 2, 'Trees give us clean air, shade, fruit and homes for birds.', 2)
    ])
  ];

  var COLLEGE = [
    sec('PART A', 'Answer all the questions. Each question carries 2 marks.', [
      sa('Define accounting.', 2, 'The process of recording, classifying, summarising and interpreting financial transactions.'),
      sa('What is meant by the dual aspect concept?', 2, 'Every transaction has two aspects, a debit and an equal credit. Assets = Liabilities + Capital.'),
      sa('State any two differences between a journal and a ledger.', 2, 'The journal is the book of original entry, in date order; the ledger is the book of final entry, arranged by account.'),
      sa('What is a trial balance?', 2, 'A statement of the debit and credit balances of all ledger accounts, prepared to check arithmetical accuracy.'),
      sa('Give two examples of current assets.', 2, 'Cash in hand, debtors, stock, bills receivable. (Any two.)')
    ]),
    sec('PART B', 'Answer both the questions. Each question carries 10 marks.', [
      la('(a) Explain the accounting cycle and its main steps. [5]\n(b) Journalise these transactions in the books of Mehta Traders: started business with cash Rs 2,00,000; bought goods for cash Rs 40,000; paid rent Rs 5,000. [5]', 10, '(a) Identifying, journalising, posting, trial balance, final accounts.\n(b) Cash A/c Dr to Capital A/c 2,00,000; Purchases A/c Dr to Cash A/c 40,000; Rent A/c Dr to Cash A/c 5,000.', 14),
      alt('(a) Explain any five accounting concepts. [5]\n(b) Distinguish between capital expenditure and revenue expenditure, with examples. [5]', 'Any five concepts with a line on each; three clear points of distinction with an example of each.'),
      la('What is depreciation? Explain the straight line method and the written down value method, with one example of each.', 10, 'Meaning 2, straight line method with example 4, written down value method with example 4.', 14),
      alt('A machine was bought on 1 April 2024 for Rs 1,00,000. Depreciation is charged at 10% a year on the straight line method. Show the Machinery Account for the first two years.', 'Depreciation Rs 10,000 each year. Balance carried down: Rs 90,000 after year one and Rs 80,000 after year two.')
    ])
  ];

  var WEEKLY = [
    sec('True or false', '', [
      tf('A spider has eight legs.', 'True'),
      tf('The Moon gives out its own light.', 'False'),
      tf('Ice is the solid form of water.', 'True'),
      tf('A triangle has four corners.', 'False'),
      tf('Plants give out oxygen during the day.', 'True'),
      tf('One metre is equal to 100 centimetres.', 'True')
    ]),
    sec('Fill in the blanks', '', [
      fb('There are ______ days in a week.', 'seven'),
      fb('The capital of India is ______.', 'New Delhi'),
      fb('12 × 5 = ______', '60'),
      fb('A ripe banana is ______ in colour.', 'yellow'),
      fb('A ______ shows us the time.', 'clock'),
      fb('Half of 50 is ______.', '25')
    ]),
    sec('Choose the correct answer', '', [
      mc('Which number is the largest?', ['0.5', '0.25', '0.75', '0.1'], 'C'),
      mc('Which animal is called the ship of the desert?', ['Horse', 'Camel', 'Elephant', 'Donkey'], 'B'),
      mc('How many months of the year have 31 days?', ['5', '6', '7', '8'], 'C')
    ])
  ];

  var COMPUTER = [
    sec('SECTION A', 'Choose the correct option.', [
      mc('Which of these is an input device?', ['Monitor', 'Printer', 'Keyboard', 'Speaker'], 'C'),
      mc('The part called the brain of the computer is the', ['RAM', 'CPU', 'hard disk', 'mouse'], 'B'),
      mc('One kilobyte is equal to', ['100 bytes', '1000 bits', '1024 bytes', '1024 bits'], 'C'),
      mc('Which of these is an operating system?', ['Linux', 'HTML', 'A browser', 'A spreadsheet'], 'A'),
      mc('HTML is used to', ['make web pages', 'edit photos', 'send letters', 'play music'], 'A'),
      mc('Which key moves the cursor to the next line?', ['Shift', 'Enter', 'Tab', 'Esc'], 'B'),
      mc('Which of these is NOT a storage device?', ['Pen drive', 'Hard disk', 'Scanner', 'Memory card'], 'C'),
      mc('A set of instructions given to a computer is called a', ['program', 'network', 'folder', 'window'], 'A'),
      mc('In a spreadsheet, the box where a row meets a column is a', ['cell', 'sheet', 'table', 'range'], 'A'),
      mc('Which symbol begins a formula in a spreadsheet?', ['#', '=', '@', '&'], 'B')
    ]),
    sec('SECTION B', 'Fill in the blanks.', [
      fb('The full form of RAM is ______.', 'Random Access Memory'),
      fb('The ______ is a network of networks that covers the whole world.', 'internet'),
      fb('The shortcut to copy selected text is Ctrl + ______.', 'C'),
      fb('Binary numbers use only two digits: 0 and ______.', '1'),
      fb('A ______ is a program made to harm a computer.', 'virus')
    ]),
    sec('SECTION C', 'Answer in two or three sentences.', [
      sa('What is the difference between hardware and software? Give one example of each.', 2, 'Hardware: the parts we can touch, such as a keyboard. Software: the programs that run on it, such as a word processor.'),
      sa('Write two uses of the internet in education.', 2, 'Finding information for projects; attending online classes; sharing notes. (Any two.)'),
      sa('What is a password? Write two rules for a strong password.', 2, 'A secret word that protects an account. Use at least eight characters; mix letters, numbers and symbols; never share it.'),
      sa('Convert the binary number 1011 to a decimal number. Show your working.', 2, '8 + 0 + 2 + 1 = 11'),
      sa('What is an algorithm? Write an algorithm to add two numbers.', 2, 'A step-by-step method to solve a problem. Start; read A and B; Sum = A + B; show Sum; stop.')
    ])
  ];

  var FORCES = [
    sec('', '', [
      mc('Which of these is a contact force?', ['Gravity', 'Magnetism', 'Friction', 'Static electricity'], 'C'),
      mc('What is the unit of force?', ['joule', 'newton', 'watt', 'pascal'], 'B'),
      fb('Speed = distance ÷ ______', 'time'),
      tf('Balanced forces always make an object speed up.', 'False'),
      sa('A cyclist travels 120 metres in 15 seconds.\n(a) Calculate the speed of the cyclist. [2]\n(b) How far would the cyclist travel in one minute at this speed? [2]', 0, '(a) 120 ÷ 15 = 8 m/s\n(b) 8 × 60 = 480 m', 4),
      sa('State two ways of reducing friction between moving parts.', 2, 'Lubricating with oil or grease; using ball bearings; making the surfaces smoother. (Any two.)', 3),
      sa('Explain why a parachute slows a skydiver down. Use the words "air resistance" and "weight" in your answer.', 3, 'The large canopy greatly increases air resistance. It becomes bigger than the weight, so the skydiver slows down until the two forces balance.', 5),
      sa('A box is pushed to the right with a force of 20 N. Friction of 8 N acts to the left.\n(a) Calculate the resultant force on the box. [2]\n(b) In which direction does the box speed up? [1]', 0, '(a) 20 − 8 = 12 N\n(b) To the right', 3),
      mt('Match each quantity with its unit.', ['Force | newton', 'Speed | metres per second', 'Mass | kilogram', 'Time | second'], 4),
      sa('A car of weight 9000 N is parked on a level road.\n(a) Name the two forces acting on the car. [2]\n(b) What is the size of the upward force? Give a reason. [2]', 0, '(a) Weight (gravity) and the normal contact force from the road.\n(b) 9000 N. The car is not moving, so the forces are balanced.', 4),
      la('Describe an investigation to find out how the type of surface affects the force needed to pull a block. Say what equipment you would use, what you would measure and how you would make it a fair test.', 6, 'Newton meter pulling the same block at a steady speed over different surfaces; read the force each time; keep the block, its mass and the speed the same; repeat and take a mean.', 10)
    ])
  ];

  var DEFAULTS = {
    paper: 'a4', orientation: 'portrait', accent: '#16131C', font: 'Tinos', lang: 'en',
    school: 'GREENFIELD PUBLIC SCHOOL', exam: 'Unit Test 2 (2026-27)', subject: 'Science', klass: 'VIII', date: '14 August 2026',
    time: '1 hour 30 minutes', maxMarks: '', code: 'SC/08/UT2', setLabel: '', logo: '',
    showName: true, showRoll: true, showSection: true, showScore: false,
    instructions: ['All questions are compulsory.', 'The paper has four sections: A, B, C and D.', 'Marks for each question are shown against it.', 'Write neatly and number your answers correctly.'],
    sections: UNIT_TEST,
    header: 'classic', numbering: 'continuous', numStyle: 'dot', optStyle: 'a', marksStyle: 'bracket', totals: true, columns: 'one',
    answerLines: false, ruleGap: 8, sets: 1, seed: 2027, shuffleQuestions: true, shuffleOptions: true, answerKey: false,
    footer: true, pto: true, border: true, size: 11, spacing: 1.35, gap: 3
  };

  var TEMPLATES = [
    { id: 'unit-test', name: 'Unit test, four sections', group: 'School exams', note: 'Science, 40 marks, sections A to D', spec: {} },
    { id: 'half-yearly-maths', name: 'Half-yearly maths', group: 'School exams', note: 'Class VII, 50 marks, with OR choices',
      spec: { school: 'ST. XAVIER\'S HIGH SCHOOL, NASHIK', exam: 'Half-Yearly Examination 2026-27', subject: 'Mathematics', klass: 'VII', date: '21 September 2026', time: '2 hours', code: 'MA/07/HY', border: false,
        instructions: ['All questions are compulsory. Two questions have an internal choice.', 'Section A has 10 questions of 1 mark each. Section B has 5 questions of 2 marks each.', 'Section C has 5 questions of 3 marks each. Section D has 3 questions of 5 marks each.', 'Calculators are not allowed. Show all the steps of your working.'], sections: MATHS } },
    { id: 'science-term', name: 'Science term paper', group: 'School exams', note: 'Physics, chemistry and biology in a boxed heading',
      spec: { school: 'Lakeview International School', exam: 'Term 1 Examination, 2026-27', subject: 'General Science', klass: 'VII', date: '5 October 2026', time: '1 hour 30 minutes', code: '', header: 'boxed', font: 'Source Serif 4', size: 10.5, accent: '#1E3A5F', border: false, showSection: false,
        instructions: ['Answer all the questions. Question 22 has a choice.', 'No diagrams are needed in this paper.', 'Write the question number clearly before each answer.'], sections: SCIENCE } },
    { id: 'english-passage', name: 'English with a passage', group: 'School exams', note: 'Reading, grammar and writing',
      spec: { school: 'HILLCREST SECONDARY SCHOOL', exam: 'Periodic Test 1', subject: 'English Language', klass: 'VIII', date: '20 July 2026', time: '1 hour 30 minutes', code: '', font: 'PT Serif', size: 10.5, border: false, showSection: true,
        instructions: ['The paper has three sections: Reading, Grammar and Writing.', 'All questions are compulsory. Keep to the word limits.'], sections: ENGLISH } },
    { id: 'social-studies', name: 'Social studies paper', group: 'School exams', note: 'History, geography and civics with a matching question',
      spec: { school: 'NEW HORIZON PUBLIC SCHOOL', exam: 'Term 2 Examination', subject: 'Social Studies', klass: 'VI', date: '8 February 2027', time: '1 hour 30 minutes', code: 'SST/06/T2', numStyle: 'q', font: 'Libre Baskerville', size: 10, accent: '#6B1D1D',
        instructions: ['All questions are compulsory.', 'Answers to Sections C and D should keep to the word limit.', 'Write neatly. Marks may be cut for untidy work.'], sections: SOCIAL } },
    { id: 'hindi-paper', name: 'Hindi paper', group: 'School exams', note: 'Devanagari, with Hindi labels and option letters',
      spec: { lang: 'hi', font: 'Noto Serif Devanagari', optStyle: 'ka', size: 11, spacing: 1.6, school: 'सरस्वती विद्या मंदिर, इंदौर', exam: 'अर्धवार्षिक परीक्षा 2026-27', subject: 'हिंदी', klass: '6', date: '21 सितंबर 2026', time: '2 घंटे', code: '',
        instructions: ['सभी प्रश्न अनिवार्य हैं।', 'प्रत्येक प्रश्न के अंक उसके सामने दिए गए हैं।', 'उत्तर साफ़ और सुंदर लिखावट में लिखिए।'], sections: HINDI } },
    { id: 'class-test-20', name: 'Class test, 20 marks', group: 'Tests and quizzes', note: 'One page of maths with a short heading',
      spec: { school: 'Maple Grove School', exam: 'Class Test: Fractions and Decimals', subject: 'Mathematics', klass: 'VI', date: '12 August 2026', time: '40 minutes', code: '', header: 'compact', font: 'Inter', size: 10.5, border: false, totals: false, pto: false, showSection: true, showScore: true, instructions: [], sections: CLASS_TEST } },
    { id: 'mcq-quiz', name: 'MCQ quiz, two columns', group: 'Tests and quizzes', note: '25 questions on one page, with the answer key',
      spec: { school: 'Sunrise Academy', exam: 'Inter-House Quiz, Round 1', subject: 'General Knowledge', klass: 'VII', date: '4 September 2026', time: '20 minutes', code: '', header: 'compact', font: 'Inter', size: 9.5, columns: 'two', border: false, totals: false, pto: false, answerKey: true, showScore: true, showSection: false, gap: 1.8, spacing: 1.3,
        instructions: ['Each question carries 1 mark. Circle the letter of the correct answer.'], sections: QUIZ } },
    { id: 'weekly-quiz', name: 'Weekly quiz on A5', group: 'Tests and quizzes', note: 'True or false, blanks and three choices on a half sheet',
      spec: { paper: 'a5', school: 'Little Oaks School', exam: 'Friday Quiz 7', subject: 'Science and Maths', klass: 'V', date: '', time: '15 minutes', code: '', header: 'compact', font: 'Nunito', size: 9.5, spacing: 1.25, accent: '#0F5C55', totals: true, pto: false, footer: false, showRoll: false, showSection: false, showScore: true, gap: 1.2, instructions: [], sections: WEEKLY } },
    { id: 'two-sets-key', name: 'Two sets with a key', group: 'Tests and quizzes', note: 'Set A and Set B in a different order, then the answers',
      spec: { school: 'RIVERSIDE MODEL SCHOOL', exam: 'Unit Test 1', subject: 'Computer Science', klass: 'VIII', date: '27 July 2026', time: '45 minutes', code: 'CS/08/UT1', sets: 2, answerKey: true, font: 'Source Serif 4', size: 10.5, border: true, seed: 4821,
        instructions: ['All questions are compulsory.', 'Write the set of your paper on your answer sheet.'], sections: COMPUTER } },
    { id: 'primary-evs', name: 'Primary EVS worksheet', group: 'Worksheets', note: 'Big type, tick boxes and lines to write on',
      spec: { school: 'Rainbow Primary School', exam: 'My EVS Test', subject: 'EVS', klass: 'III', date: '', time: '30 minutes', code: '', header: 'compact', font: 'Nunito', size: 13.5, spacing: 1.45, gap: 3.5, accent: '#1F5FA8', answerLines: true, ruleGap: 10, optStyle: 'A', totals: true, showRoll: false, showSection: true, showScore: true, pto: false, numbering: 'section', instructions: [], sections: EVS } },
    { id: 'topic-test-lines', name: 'Topic test with answer lines', group: 'Worksheets', note: 'Pupils write on the paper; marks shown in words',
      spec: { school: 'Ashdown Community School', exam: 'End of Topic Test: Forces and Motion', subject: 'Science', klass: 'Year 8', date: '', time: '40 minutes', code: '', font: 'Atkinson Hyperlegible', size: 10.5, marksStyle: 'words', optStyle: 'Adot', answerLines: true, ruleGap: 8.5, border: false, totals: false, showRoll: false, showSection: false, showScore: true, gap: 4,
        instructions: ['Answer all the questions in the spaces provided.', 'You may use a calculator.', 'Show your working in calculations.'], sections: FORCES } },
    { id: 'college-internal', name: 'College internal test', group: 'College', note: 'Two parts with OR choices and marks for each part',
      spec: { school: 'Northbridge College of Arts and Commerce', exam: 'First Internal Assessment Test, October 2026', subject: 'Financial Accounting (BC 101)', klass: 'B.Com Semester I', date: '12 October 2026', time: '1 hour 30 minutes', code: 'BC101/IA1', header: 'boxed', font: 'PT Serif', size: 10.5, border: false, showName: true, showRoll: true, showSection: false,
        instructions: ['Answer all the questions in Part A.', 'In Part B, each question has a choice. Answer either the question or its alternative.', 'Figures in brackets show the marks.'], sections: COLLEGE } }
  ];

  /* ---------- controls ---------- */
  function hasMatch(s) { return s.sections.some(function (x) { return x.questions.some(function (q) { return q.type === 'match'; }); }); }
  function controls() {
    return [
      { id: 'school', type: 'text', label: 'School or institute', group: 'Content', max: 200, placeholder: 'Greenfield Public School' },
      { id: 'exam', type: 'text', label: 'Exam name', group: 'Content', max: 200, placeholder: 'Unit Test 2' },
      { id: 'subject', type: 'text', label: 'Subject', group: 'Content', max: 120 },
      { id: 'klass', type: 'text', label: 'Class', group: 'Content', max: 80, placeholder: 'VIII' },
      { id: 'date', type: 'text', label: 'Date', group: 'Content', max: 80, placeholder: '14 August 2026' },
      { id: 'time', type: 'text', label: 'Time allowed', group: 'Content', max: 80, placeholder: '2 hours' },
      { id: 'maxMarks', type: 'text', label: 'Maximum marks', group: 'Content', max: 40, placeholder: 'Added up from the questions', help: 'Leave empty to add up the marks of all the questions.' },
      { id: 'code', type: 'text', label: 'Paper code', group: 'Content', max: 60 },
      { id: 'setLabel', type: 'text', label: 'Set label', group: 'Content', max: 40, placeholder: 'Set A', when: function (s) { return s.sets < 2; } },
      { id: 'logo', type: 'image', label: 'Logo', group: 'Content', samples: [] },
      { id: 'showName', type: 'toggle', label: 'Line for the name', group: 'Content' },
      { id: 'showRoll', type: 'toggle', label: 'Line for the roll number', group: 'Content' },
      { id: 'showSection', type: 'toggle', label: 'Line for the section', group: 'Content' },
      { id: 'showScore', type: 'toggle', label: 'Line for marks obtained', group: 'Content' },
      { id: 'instructions', type: 'lines', label: 'General instructions', group: 'Content', max: 20, rows: 4, help: 'One per line. They are numbered on the paper.' },
      { id: 'sections', type: 'rows', label: 'Sections and questions', group: 'Content', max: 12, addLabel: 'Add a section',
        blank: { title: '', note: '', questions: [M.clone(BLANK_Q)] },
        itemLabel: function (it, i) { var n = (it.questions || []).length; return (it.title || 'Section ' + (i + 1)) + ', ' + n + (n === 1 ? ' question' : ' questions'); },
        fields: [
          { id: 'title', type: 'text', label: 'Section heading', max: 160, placeholder: 'SECTION A' },
          { id: 'note', type: 'text', label: 'Note under the heading', rows: 2, max: 400, placeholder: 'Answer all the questions.' },
          { id: 'questions', type: 'rows', label: 'Questions', max: 100, addLabel: 'Add a question', blank: M.clone(BLANK_Q),
            itemLabel: function (q, i) { var t = String(q.text || '').replace(/\s+/g, ' ').slice(0, 42); return (q.type === 'or' ? 'OR: ' : (i + 1) + '. ') + (t || TYPE_NAME[q.type] || 'New question'); },
            fields: [
              { id: 'type', type: 'select', label: 'Kind of question', options: TYPES },
              { id: 'text', type: 'text', label: 'Question', rows: 4, max: 4000, help: 'Start a line with (a), (b) for parts. Type ___ for a blank. End a line with [2] to give that part its own marks.' },
              { id: 'options', type: 'lines', label: 'Options', rows: 4, max: 10, placeholder: 'One per line', when: function (q) { return q.type === 'mcq' || q.type === 'match'; }, help: 'One per line. For match the following, write each pair as: left | right' },
              { id: 'marks', type: 'number', label: 'Marks', min: 0, max: 100, step: 1, when: function (q) { return isQ(q.type); } },
              { id: 'lines', type: 'number', label: 'Answer lines', min: 0, max: 30, step: 1, when: function (q) { return q.type === 'short' || q.type === 'long'; } },
              { id: 'answer', type: 'text', label: 'Answer for the key', rows: 2, max: 800, when: function (q) { return q.type !== 'passage' && q.type !== 'note' && q.type !== 'match'; }, help: 'For multiple choice, type the letter of the right option as you typed them, such as B.' }
            ] }
        ] },
      { id: 'paste', type: 'custom', label: 'Paste questions as text', group: 'Content', help: 'Start each question with Q: or a number. Options start with A), B). Marks go in square brackets, such as [2].', mount: mountPaste },

      { id: 'header', type: 'select', label: 'Heading style', group: 'Layout', options: [['classic', 'Centred'], ['boxed', 'Boxed'], ['compact', 'Short']] },
      { id: 'columns', type: 'select', label: 'Columns', group: 'Layout', options: [['one', 'One'], ['two', 'Two']], help: 'Two columns suit papers with many multiple choice questions.' },
      { id: 'numbering', type: 'select', label: 'Question numbers', group: 'Layout', options: [['continuous', 'Run on'], ['section', 'Restart in each section']] },
      { id: 'numStyle', type: 'select', label: 'Number style', group: 'Layout', options: [['dot', '1.'], ['q', 'Q1.'], ['paren', '(1)']] },
      { id: 'optStyle', type: 'select', label: 'Option letters', group: 'Layout', options: [['a', '(a)'], ['A', '(A)'], ['Adot', 'A.'], ['ka', '(क)']] },
      { id: 'marksStyle', type: 'select', label: 'Marks shown as', group: 'Layout', options: [['bracket', '[2]'], ['words', '(2 marks)'], ['none', 'Hidden']] },
      { id: 'totals', type: 'toggle', label: 'Section totals', group: 'Layout' },
      { id: 'answerLines', type: 'toggle', label: 'Answer lines', group: 'Layout', help: 'On: pupils write on the paper. Off: a question sheet only.' },
      { id: 'ruleGap', type: 'range', label: 'Space between answer lines', group: 'Layout', min: 6, max: 12, step: 0.5, unit: 'mm', when: function (s) { return s.answerLines; } },
      { id: 'sets', type: 'number', label: 'Sets', group: 'Layout', min: 1, max: 4, step: 1, help: 'Set A keeps your order. Sets B to D are shuffled.' },
      { id: 'shuffleQuestions', type: 'toggle', label: 'Shuffle the questions in each section', group: 'Layout', when: function (s) { return s.sets > 1; } },
      { id: 'shuffleOptions', type: 'toggle', label: 'Shuffle the options', group: 'Layout', when: function (s) { return s.sets > 1; } },
      { id: 'seed', type: 'seed', label: 'Shuffle again', group: 'Layout', when: function (s) { return s.sets > 1 || hasMatch(s); } },
      { id: 'answerKey', type: 'toggle', label: 'Answer key', group: 'Layout', help: 'Adds the answers on their own pages at the end.' },
      { id: 'footer', type: 'toggle', label: 'Page numbers', group: 'Layout' },
      { id: 'pto', type: 'toggle', label: 'P.T.O. at the foot', group: 'Layout' },

      { id: 'font', type: 'font', label: 'Font', group: 'Look', options: FONTS },
      { id: 'size', type: 'range', label: 'Text size', group: 'Look', min: 9, max: 16, step: 0.5, unit: 'pt' },
      { id: 'spacing', type: 'range', label: 'Line spacing', group: 'Look', min: 1.15, max: 1.9, step: 0.05 },
      { id: 'gap', type: 'range', label: 'Space between questions', group: 'Look', min: 1, max: 8, step: 0.5, unit: 'mm' },
      { id: 'border', type: 'toggle', label: 'Border', group: 'Look' },
      { id: 'accent', type: 'color', label: 'Heading colour', group: 'Look', options: ['#16131C', '#1E3A5F', '#6B1D1D', '#0F5C55', '#1F5FA8', '#4A2D7A'] },
      { id: 'lang', type: 'select', label: 'Printed labels', group: 'Look', options: [['en', 'English'], ['hi', 'हिन्दी']], help: 'The fixed words on the paper, such as Time allowed and Page 1 of 2.' },

      { id: 'paper', type: 'select', label: 'Paper', group: 'Paper', options: [['a4', 'A4'], ['letter', 'US Letter'], ['a5', 'A5'], ['legal', 'US Legal']] },
      { id: 'orientation', type: 'select', label: 'Direction', group: 'Paper', options: [['portrait', 'Upright'], ['landscape', 'Sideways']] }
    ];
  }

  /* ---------- drawing ---------- */
  function render(s, env) {
    var el = env.el, W = WORDS[s.lang] || WORDS.en, pp = env.paper;
    var small = pp.w < 160, two = s.columns === 'two';
    var margin = small ? 10 : 14, hasFoot = s.footer || s.pto;
    var pad = s.border ? [8, 8, hasFoot ? 8 : 8, 8] : [margin, margin, hasFoot ? 8 : margin, margin];
    var fx = s.border ? (small ? 4 : 6) : 0, fy = s.border ? (small ? 4 : 5) : 0;
    var inner = pp.w - pad[1] - pad[3] - (s.border ? 2 * (fx + 0.4) : 0);
    var em = s.size * 25.4 / 72, CG = 1.8;
    var fam = String(s.font || '').replace(/["'\\;{}<>]/g, '').trim();
    var family = (fam ? '"' + fam + '", ' : '') + (SANS[fam] ? 'var(--mp-font)' : 'var(--mp-serif)');
    var vars = { nw: 7, mw: 8, tw: 0 };
    var made = [];

    function tx(tag, cls, text) { var n = el(tag, cls, text); n.setAttribute('dir', 'auto'); return n; }
    /* text with runs of underscores drawn as even blanks */
    function rich(node, text) {
      text = String(text == null ? '' : text);
      var re = /_{3,}/g, last = 0, m;
      while ((m = re.exec(text))) {
        if (m.index > last) node.appendChild(doc.createTextNode(text.slice(last, m.index)));
        var b = el('span', 'qp-blank');
        b.style.width = M.clamp(m[0].length * 3, 14, 60) + 'mm';
        node.appendChild(b);
        last = re.lastIndex;
      }
      if (last < text.length) node.appendChild(doc.createTextNode(text.slice(last)));
      return node;
    }
    function fmtMarks(n) {
      if (!(n > 0) || s.marksStyle === 'none') return '';
      return s.marksStyle === 'words' ? '(' + fmtN(n) + ' ' + (n === 1 ? W.mark1 : W.markN) + ')' : '[' + fmtN(n) + ']';
    }
    function numLabel(n) { return s.numStyle === 'q' ? W.q + n + '.' : s.numStyle === 'paren' ? '(' + n + ')' : n + '.'; }
    function optLetter(k) {
      if (s.optStyle === 'ka') return KA[k] || String(k + 1);
      var c = k < 26 ? String.fromCharCode(97 + k) : String(k + 1);
      return s.optStyle === 'a' ? c : c.toUpperCase();
    }
    function optLabel(k) { return s.optStyle === 'Adot' ? optLetter(k) + '.' : '(' + optLetter(k) + ')'; }
    function totalLabel(m) {
      if (!s.totals || !(m.total > 0)) return '';
      if (s.marksStyle === 'words') return '(' + fmtN(m.total) + ' ' + (m.total === 1 ? W.mark1 : W.markN) + ')';
      return m.each ? m.count + ' × ' + fmtN(m.each) + ' = ' + fmtN(m.total) : fmtN(m.total) + ' ' + (m.total === 1 ? W.mark1 : W.markN);
    }

    /* one sheet: the page, an optional border frame and the foot line */
    function sheet() {
      var pg = env.page({ pad: pad, cls: 'qp-' + (WORDS[s.lang] ? s.lang : 'en') });
      pg.style.fontFamily = family;
      pg.style.fontSize = s.size + 'pt';
      pg.style.lineHeight = String(s.spacing);
      pg.style.setProperty('--qp-nw', vars.nw + 'mm');
      pg.style.setProperty('--qp-mw', vars.mw + 'mm');
      pg.style.setProperty('--qp-tw', vars.tw + 'mm');
      pg.style.setProperty('--qp-gap', s.gap + 'mm');
      pg.style.setProperty('--qp-rule', s.ruleGap + 'mm');
      var fr = el('div', 'qp-frame' + (s.border ? ' qp-bordered' : ''));
      if (s.border) fr.style.padding = fy + 'mm ' + fx + 'mm';
      pg.appendChild(fr);
      var sh = { page: pg, frame: fr, foot: null };
      if (hasFoot) {
        sh.foot = el('div', 'qp-foot');
        sh.fl = el('span', 'qp-foot-l'); sh.fc = el('span', 'qp-foot-c'); sh.fr = el('span', 'qp-foot-r');
        sh.foot.appendChild(sh.fl); sh.foot.appendChild(sh.fc); sh.foot.appendChild(sh.fr);
        pg.appendChild(sh.foot);
      }
      made.push(pg);
      return sh;
    }

    var model = build(s);
    var grand = 0, qCount = 0;
    model.forEach(function (m) { grand += m.total; qCount += m.count; });

    /* ---------- measure the number, marks and total columns and the options, once ---------- */
    var optCols = {};
    (function measure() {
      var ps0 = sheet(), probe = el('div', 'qp-probe');
      env.mount(ps0.page);
      ps0.frame.appendChild(probe);
      function pm(cls, text) { var n = el('span', 'qp-pm' + (cls ? ' ' + cls : ''), text); probe.appendChild(n); return n; }
      var maxNum = 1;
      if (s.numbering === 'section') model.forEach(function (m) { maxNum = Math.max(maxNum, m.count); }); else maxNum = Math.max(1, qCount);
      var nNode = pm('qp-num', numLabel(String(maxNum).replace(/\d/g, '8')));
      var mkSeen = {}, mkNodes = [], twNodes = [], optNodes = [];
      model.forEach(function (m) {
        var tl = totalLabel(m);
        if (tl) twNodes.push(pm('qp-sec-total', tl));
        m.units.forEach(function (u) {
          var list = [u.q].concat(u.alts), vals = [u.q.marks];
          list.forEach(function (q) { parts(q.text).forEach(function (p) { vals.push(p.marks); }); });
          vals.forEach(function (v) { var t = fmtMarks(v); if (t && !mkSeen[t]) { mkSeen[t] = 1; mkNodes.push(pm('qp-mk', t)); } });
          if (u.type === 'mcq') {
            var nodes = [];
            (u.q.options || []).forEach(function (o) { if (String(o).trim()) nodes.push(rich(pm('qp-opt-t', ''), o)); });
            optNodes.push({ key: u.si + '.' + u.qi, nodes: nodes });
          }
        });
      });
      function w(n) { return n.getBoundingClientRect().width / PX; }
      vars.nw = Math.round((w(nNode) + 0.4) * 10) / 10;
      var mw = 0, tw = 0;
      mkNodes.forEach(function (n) { mw = Math.max(mw, w(n)); });
      twNodes.forEach(function (n) { tw = Math.max(tw, w(n)); });
      vars.mw = mw ? Math.round((mw + 0.6) * 10) / 10 : 0;
      vars.tw = tw ? Math.round((tw + 0.8) * 10) / 10 : 0;
      var bodyW = two ? (inner - 0.2) / 2 - 4 : inner;
      var mainW = bodyW - vars.nw - vars.mw - 2 * CG;
      optNodes.forEach(function (o) {
        var n = o.nodes.length, widest = 0;
        o.nodes.forEach(function (x) { widest = Math.max(widest, w(x)); });
        var tries = n <= 1 ? [1] : n === 2 ? [2, 1] : n === 3 ? [3, 1] : n === 4 ? [4, 2, 1] : n === 6 ? [3, 2, 1] : [4, 2, 1], use = 1;
        for (var i = 0; i < tries.length; i++) {
          var c = tries[i], room = (mainW - (c - 1) * 5) / c - 1.75 * em - 0.8;
          if (widest <= room) { use = c; break; }
        }
        optCols[o.key] = use;
      });
      if (ps0.page.parentNode) ps0.page.parentNode.removeChild(ps0.page);
      made.pop();
    })();

    /* ---------- the order of one set: set A as typed, the others shuffled ---------- */
    function arrange(setIdx) {
      var n = 0;
      return model.map(function (m) {
        var units = m.units;
        if (setIdx > 0 && s.shuffleQuestions) {
          var out = [], run = [], k = 0;
          var flush = function () { if (run.length) out = out.concat(M.shuffle(run, env.rng('q' + setIdx + '.' + m.si + '.' + (k++)))); run = []; };
          units.forEach(function (u) { if (u.isQ) run.push(u); else { flush(); out.push(u); } });
          flush();
          units = out;
        }
        if (s.numbering === 'section') n = 0;
        var items = units.map(function (u) {
          var it = { u: u, num: 0 };
          if (u.isQ) it.num = ++n;
          if (u.type === 'mcq') {
            var idx = [];
            (u.q.options || []).forEach(function (o, i) { if (String(o).trim()) idx.push(i); });
            if (setIdx > 0 && s.shuffleOptions && idx.length > 1) {
              var tail = [];
              while (idx.length > 1 && PIN_RE.test(String(u.q.options[idx[idx.length - 1]]).trim())) tail.unshift(idx.pop());
              idx = M.shuffle(idx, env.rng('o' + setIdx + '.' + u.si + '.' + u.qi)).concat(tail);
            }
            it.order = idx;
          }
          if (u.type === 'match') {
            var pr = pairs(u.q), ord = M.shuffle(pr.right, env.rng('m' + setIdx + '.' + u.si + '.' + u.qi));
            if (ord.length > 1 && ord.every(function (r, i) { return r === pr.right[i]; })) ord.push(ord.shift());
            it.left = pr.left; it.right = ord;
          }
          return it;
        });
        return { m: m, items: items };
      });
    }

    /* ---------- the heading ---------- */
    function kv(label, value) {
      var d = el('div', 'qp-kv');
      if (label) d.appendChild(el('span', 'qp-k', label + ': '));
      d.appendChild(tx('span', 'qp-v', value));
      return d;
    }
    function student(blocks, into) {
      var f = [];
      if (s.showName) f.push([W.name, 3.2]);
      if (s.showRoll) f.push([W.roll, 1.3]);
      if (s.showSection) f.push([W.section, 1]);
      if (s.showScore) f.push([W.score, 1]);
      if (!f.length) return false;
      var row = el('div', 'qp-student');
      f.forEach(function (x) {
        var c = el('div', 'qp-field');
        c.style.flex = x[1] + ' 1 ' + (x[1] > 2 ? 44 : 24) + 'mm';
        c.appendChild(el('span', 'qp-field-k', x[0] + ':'));
        c.appendChild(el('span', 'qp-field-line'));
        row.appendChild(c);
      });
      if (into) into.appendChild(row); else blocks.push(row);
      return true;
    }
    function titleBlock(setText, logo) {
      var t = el('div', 'qp-title'), side = logo || setText ? (small ? 15 : 22) : 0;
      t.style.setProperty('--qp-side', side + 'mm');
      var a = el('div', 'qp-title-side'), mid = el('div', 'qp-title-mid'), b = el('div', 'qp-title-side');
      if (logo) { var im = el('img', 'qp-logo'); im.alt = ''; im.src = logo; a.appendChild(im); }
      if (s.school) mid.appendChild(tx('div', 'qp-school', s.school));
      if (s.exam) mid.appendChild(tx('div', 'qp-exam', s.exam));
      if (setText) b.appendChild(tx('div', 'qp-set', setText));
      t.appendChild(a); t.appendChild(mid); t.appendChild(b);
      return { node: t, mid: mid };
    }
    function headBlocks(setIdx) {
      var blocks = [];
      var setText = s.sets > 1 ? W.set + ' ' + 'ABCD'.charAt(setIdx) : s.setLabel;
      var marksText = s.maxMarks || (grand > 0 ? fmtN(grand) : '');
      var logo = s.logo ? env.image(s.logo) : null;
      var plainClass = /^(\d{1,2}|[ivx]{1,5})(\s*[-\s]?\s*[a-z])?$/i.test(String(s.klass).trim());
      var endsWithRule = false;
      if (s.header === 'boxed') {
        var box = el('div', 'qp-box'), tb = titleBlock(setText, logo);
        if (s.school || s.exam || logo || setText) box.appendChild(tb.node);
        var cells = [];
        if (s.klass) cells.push([W.klass, s.klass]);
        if (s.subject) cells.push([W.subject, s.subject]);
        if (s.date) cells.push([W.date, s.date]);
        if (s.time) cells.push([W.time, s.time]);
        if (marksText) cells.push([W.marks, marksText]);
        if (s.code) cells.push([W.code, s.code]);
        if (cells.length) {
          var per = Math.min(cells.length, small ? 3 : cells.length > 5 ? 3 : cells.length), grid = el('div', 'qp-cells');
          grid.style.gridTemplateColumns = 'repeat(' + per + ', minmax(0, 1fr))';
          while (cells.length % per) cells.push(['', '']);
          cells.forEach(function (c) {
            var d = el('div', 'qp-cell');
            if (c[0]) { d.appendChild(el('div', 'qp-cell-k', c[0])); d.appendChild(tx('div', 'qp-cell-v', c[1])); }
            grid.appendChild(d);
          });
          if (!box.children.length) grid.style.borderTop = '0';
          box.appendChild(grid);
        }
        student(null, box);
        if (box.children.length) {
          var only = box.firstElementChild;
          if (only && only.classList.contains('qp-student')) only.style.borderTop = '0';
          blocks.push(box);
        }
      } else if (s.header === 'compact') {
        var c = el('div', 'qp-compact'), main = el('div', 'qp-c-main'), sideBox = el('div', 'qp-c-side');
        var head = s.exam || s.subject || s.school, sub = [];
        if (s.school && head !== s.school) sub.push(s.school);
        if (s.subject && head !== s.subject) sub.push(s.subject);
        if (s.klass) sub.push(plainClass ? W.klass + ' ' + s.klass : s.klass);
        if (s.date) sub.push(s.date);
        if (logo) { var im2 = el('img', 'qp-logo'); im2.alt = ''; im2.src = logo; c.appendChild(im2); }
        if (head) main.appendChild(tx('div', 'qp-c-title', head));
        if (sub.length) main.appendChild(tx('div', 'qp-c-sub', sub.join('  ·  ')));
        if (s.time) sideBox.appendChild(kv(W.time, s.time));
        if (marksText) sideBox.appendChild(kv(W.marks, marksText));
        if (s.code) sideBox.appendChild(kv(W.code, s.code));
        if (setText) sideBox.appendChild(kv('', setText));
        c.appendChild(main);
        if (sideBox.children.length) c.appendChild(sideBox);
        if (main.children.length || sideBox.children.length || logo) { blocks.push(c); endsWithRule = true; }
        if (student(blocks)) endsWithRule = false;
      } else {
        var t = titleBlock(setText, logo);
        if (s.subject) t.mid.appendChild(kvLine(W.subject, s.subject));
        if (s.school || s.exam || s.subject || logo || setText) blocks.push(t.node);
        var items = [];
        if (s.time) items.push(kv(W.time, s.time));
        if (marksText) items.push(kv(W.marks, marksText));
        if (s.klass) items.push(kv(plainClass ? W.klass : '', s.klass));
        if (s.date) items.push(kv(W.date, s.date));
        if (s.code) items.push(kv(W.code, s.code));
        if (items.length) {
          var meta = el('div', 'qp-meta');
          items.forEach(function (x) { meta.appendChild(x); });
          if (!blocks.length) meta.style.marginTop = '0';
          blocks.push(meta); endsWithRule = true;
        }
        if (student(blocks)) endsWithRule = false;
      }
      var ins = s.instructions.filter(function (x) { return String(x).trim(); });
      if (ins.length) {
        var ih = el('div', 'qp-ih', W.instr + ':');
        ih.setAttribute('data-keep-next', '');
        blocks.push(ih);
        ins.forEach(function (x, i) {
          var r = el('div', 'qp-ins');
          r.appendChild(el('span', 'qp-ins-n', (i + 1) + '.'));
          r.appendChild(tx('span', 'qp-ins-t', x));
          blocks.push(r);
        });
        endsWithRule = false;
      }
      if (blocks.length && !endsWithRule && !(s.header === 'boxed' && !ins.length)) blocks.push(el('div', 'qp-hr'));
      if (blocks.length) blocks[0].style.marginTop = '0';
      return blocks;
    }
    function kvLine(label, value) { var d = kv(label, value); d.className = 'qp-subject'; return d; }

    /* ---------- questions ---------- */
    function row(parent, num, content, mk, cls) {
      var r = el('div', 'qp-row' + (cls ? ' ' + cls : ''));
      r.appendChild(el('div', 'qp-num', num || ''));
      content.classList.add('qp-main');
      r.appendChild(content);
      r.appendChild(el('div', 'qp-mk', mk || ''));
      parent.appendChild(r);
      return r;
    }
    function textRows(b, num, q, mk) {
      var list = parts(q.text);
      if (!list.length) list = [{ label: '', text: '', marks: 0 }];
      list.forEach(function (p, i) {
        var c;
        if (p.label) {
          c = el('div', 'qp-sub');
          c.appendChild(el('span', 'qp-sub-l', p.label));
          c.appendChild(rich(tx('span', 'qp-sub-t'), p.text));
        } else c = rich(tx('div', 'qp-text'), p.text);
        row(b, i === 0 ? num : '', c, i === 0 && mk && !(p.label && p.marks) ? mk : fmtMarks(p.marks));
      });
    }
    function secHead(m) {
      var t = String(m.sec.title).trim(), n = String(m.sec.note).trim(), tot = totalLabel(m);
      if (!t && !n && !tot) return null;
      var h = el('div', 'qp-sec' + (two || small ? ' qp-sec-narrow' : ''));
      h.setAttribute('data-keep-next', '');
      if (two || small) {
        if (t) h.appendChild(tx('div', 'qp-sec-title', t));
        if (t && !n && tot) { h.classList.add('qp-sec-flat'); h.appendChild(el('div', 'qp-sec-total', tot)); }
        else if (n || tot) { h.appendChild(tx('div', 'qp-sec-note', n)); h.appendChild(el('div', 'qp-sec-total', tot)); }
      } else {
        if (t) h.appendChild(tx('div', 'qp-sec-title', t)); else if (n) h.appendChild(tx('div', 'qp-sec-note qp-in-title', n));
        if (tot) h.appendChild(el('div', 'qp-sec-total', tot));
        if (t && n) h.appendChild(tx('div', 'qp-sec-note', n));
      }
      return h;
    }
    function passage(text, blocks) {
      var paras = String(text || '').split(/\n\s*\n/), first = true;
      paras.forEach(function (p) {
        p = p.replace(/^\s+|\s+$/g, '');
        if (!p) return;
        var chunks = [p];
        if (p.length > 1400) {
          chunks = []; var cur = '';
          p.split(/(?<=[.!?।])\s+/).forEach(function (sen) {
            if (cur && cur.length + sen.length > 900) { chunks.push(cur); cur = sen; } else cur = cur ? cur + ' ' + sen : sen;
          });
          if (cur) chunks.push(cur);
        }
        chunks.forEach(function (c) {
          var d = tx('div', 'qp-passage' + (first ? ' qp-first' : ''), c);
          first = false;
          blocks.push(d);
        });
      });
    }
    function paperBlocks(arr) {
      var blocks = [], count = 0;
      arr.forEach(function (S) {
        var h = secHead(S.m);
        if (h) blocks.push(h);
        S.items.forEach(function (it) {
          if (env.thumb && count > 45) return;
          var u = it.u, q = u.q;
          if (u.type === 'passage') { passage(q.text, blocks); return; }
          if (u.type === 'note') {
            if (!String(q.text).trim()) return;
            var nt = tx('div', 'qp-note', q.text);
            nt.setAttribute('data-keep-next', '');
            blocks.push(nt);
            return;
          }
          count++;
          var b = el('div', 'qp-q');
          textRows(b, numLabel(it.num), q, fmtMarks(q.marks));
          if (u.type === 'mcq' && it.order.length) {
            var g = el('div', 'qp-opts');
            g.style.gridTemplateColumns = 'repeat(' + (optCols[u.si + '.' + u.qi] || 1) + ', minmax(0, 1fr))';
            it.order.forEach(function (oi, k) {
              var o = el('div', 'qp-opt');
              o.appendChild(el('span', 'qp-opt-l', optLabel(k)));
              o.appendChild(rich(tx('span', 'qp-opt-t'), q.options[oi]));
              g.appendChild(o);
            });
            row(b, '', g, '');
          } else if (u.type === 'tf') {
            var tfb = el('div', 'qp-tf');
            [W.yes, W.no].forEach(function (lab) {
              var o = el('span', 'qp-tf-o');
              o.appendChild(el('span', 'qp-tick'));
              o.appendChild(el('span', '', lab));
              tfb.appendChild(o);
            });
            row(b, '', tfb, '');
          } else if (u.type === 'match' && (it.left.length || it.right.length)) {
            var tb = el('table', 'qp-match'), hr = el('tr'), rows = Math.max(it.left.length, it.right.length);
            hr.appendChild(el('th', '', W.colA)); hr.appendChild(el('th', '', W.colB));
            tb.appendChild(hr);
            for (var r = 0; r < rows; r++) {
              var tr = el('tr'), td1 = el('td'), td2 = el('td');
              if (it.left[r]) { var p1 = el('div', 'qp-pair'); p1.appendChild(el('span', '', '(' + (ROMAN[r] || r + 1) + ')')); p1.appendChild(tx('span', '', it.left[r].text)); td1.appendChild(p1); }
              if (it.right[r]) { var p2 = el('div', 'qp-pair'); p2.appendChild(el('span', '', '(' + optLetter(r) + ')')); p2.appendChild(tx('span', '', it.right[r].text)); td2.appendChild(p2); }
              tr.appendChild(td1); tr.appendChild(td2);
              tb.appendChild(tr);
            }
            var holder = el('div');
            holder.appendChild(tb);
            row(b, '', holder, '');
          }
          u.alts.forEach(function (a) {
            b.appendChild(el('div', 'qp-or', W.or));
            textRows(b, '', a, '');
          });
          var nl = s.answerLines && (u.type === 'short' || u.type === 'long') ? Math.round(q.lines) : 0, first = Math.min(nl, 4);
          if (first) {
            var ls = el('div', 'qp-lines');
            for (var i = 0; i < first; i++) ls.appendChild(el('div', 'qp-line'));
            b.appendChild(ls);
          }
          blocks.push(b);
          for (var j = first; j < nl; j++) blocks.push(el('div', 'qp-line qp-line-x'));
        });
      });
      return blocks;
    }

    /* ---------- the answer key ---------- */
    function answerOf(it) {
      var u = it.u, q = u.q, a = String(q.answer || '').trim();
      if (u.type === 'mcq') {
        var oi = -1, m = /^\(?([a-z])[).]?$/i.exec(a);
        if (m) oi = m[1].toLowerCase().charCodeAt(0) - 97;
        else if (/^\d$/.test(a)) oi = Number(a) - 1;
        else if (a) (q.options || []).forEach(function (o, i) { if (oi < 0 && String(o).trim().toLowerCase() === a.toLowerCase()) oi = i; });
        var pos = it.order.indexOf(oi);
        if (pos >= 0) return optLabel(pos) + ' ' + String(q.options[oi]).trim();
        return a;
      }
      if (u.type === 'match') {
        return it.left.map(function (l, i) {
          var pos2 = -1;
          it.right.forEach(function (r, k) { if (r.id === l.pair) pos2 = k; });
          return '(' + (ROMAN[i] || i + 1) + ') ' + (pos2 >= 0 ? optLetter(pos2) : '?');
        }).join(',  ');
      }
      return a;
    }
    function keyBlocks(sets) {
      var blocks = [], longest = 0;
      sets.forEach(function (arr, si) {
        if (sets.length > 1 || s.sets > 1) {
          var sh = el('div', 'qp-key-set', W.set + ' ' + 'ABCD'.charAt(si));
          sh.setAttribute('data-keep-next', '');
          blocks.push(sh);
        }
        arr.forEach(function (S) {
          if (!S.m.count) return;
          var t = String(S.m.sec.title).trim();
          if (t) { var kh = tx('div', 'qp-key-sec', t); kh.setAttribute('data-keep-next', ''); blocks.push(kh); }
          S.items.forEach(function (it) {
            if (!it.u.isQ) return;
            var b = el('div', 'qp-k'), ans = answerOf(it), c = tx('div', 'qp-text');
            if (ans) c.textContent = ans; else c.appendChild(el('span', 'qp-k-blank'));
            longest = Math.max(longest, ans.length);
            row(b, numLabel(it.num), c, fmtMarks(it.u.marks));
            it.u.alts.forEach(function (a) {
              var c2 = tx('div', 'qp-text'), at = String(a.answer || '').trim();
              c2.appendChild(el('span', 'qp-k-or', W.or));
              if (at) c2.appendChild(doc.createTextNode(at)); else c2.appendChild(el('span', 'qp-k-blank'));
              longest = Math.max(longest, at.length + 4);
              row(b, '', c2, '');
            });
            blocks.push(b);
          });
        });
        if (grand > 0) blocks.push(el('div', 'qp-key-total', W.total + ': ' + fmtN(grand) + ' ' + (grand === 1 ? W.mark1 : W.markN)));
      });
      blocks.longest = longest;
      return blocks;
    }
    function keyHead() {
      var blocks = [el('div', 'qp-key-title', W.key)], bits = [];
      if (s.exam) bits.push(s.exam);
      if (s.subject) bits.push(s.subject);
      if (s.klass) bits.push(/^(\d{1,2}|[ivx]{1,5})(\s*[-\s]?\s*[a-z])?$/i.test(String(s.klass).trim()) ? W.klass + ' ' + s.klass : s.klass);
      if (bits.length) blocks.push(tx('div', 'qp-key-sub', bits.join('  ·  ')));
      blocks.push(el('div', 'qp-hr'));
      return blocks;
    }

    /* ---------- laying blocks out on sheets ---------- */
    function clampBody(b) {
      if (!b || !M.over(b)) return;
      var tall = null, th = 0;
      [].forEach.call(b.children, function (k) { var h = k.offsetHeight; if (h > th) { th = h; tall = k; } });
      if (!tall) return;
      tall.style.maxHeight = Math.max(8, Math.floor((b.clientHeight - (b.scrollHeight - th)) / PX * 10) / 10 - 0.3) + 'mm';
      tall.style.overflow = 'hidden';
    }
    function balance(a, b) {
      var kids = [].slice.call(a.children).concat([].slice.call(b.children)), k0 = a.children.length;
      if (kids.length < 2) return;
      var hs = kids.map(function (k) { return k.getBoundingClientRect().height + (parseFloat(getComputedStyle(k).marginTop) || 0); });
      var total = 0, run = 0, cut = k0;
      hs.forEach(function (h) { total += h; });
      for (var i = 0; i < kids.length - 1; i++) {
        run += hs[i];
        if (run >= total / 2 && !kids[i].hasAttribute('data-keep-next')) { cut = i + 1; break; }
      }
      if (cut >= k0) return;
      function split(k) { kids.forEach(function (n, j) { (j < k ? a : b).appendChild(n); }); }
      split(cut);
      if (M.over(a) || M.over(b)) split(k0);
    }
    function drop(sh) { if (sh.page.parentNode) sh.page.parentNode.removeChild(sh.page); var i = made.indexOf(sh.page); if (i >= 0) made.splice(i, 1); }
    /* lay({ head, blocks, cols, footLeft, pto }) → pages. The heading blocks flow first, over the full width; the question
       blocks follow under them, in one or two columns, and carry on over as many sheets as they need. */
    function lay(o) {
      var sheets = [];
      function fresh() { var sh = sheet(); sheets.push(sh); return sh; }
      function flowRun(blocks, make, max) { return env.thumb ? M.flow({ blocks: blocks, make: make, max: max }) : env.flow({ blocks: blocks, make: make }); }
      flowRun(o.head, function () {
        var sh = fresh(), b = el('div', 'mp-body');
        sh.frame.appendChild(b); sh.headBody = b;
        return { page: sh.page, body: b };
      }, 1);
      var last = sheets[sheets.length - 1], hb = last.headBody;
      clampBody(hb);
      var used = hb.lastElementChild ? hb.lastElementChild.getBoundingClientRect().bottom - hb.getBoundingClientRect().top : 0;
      var room = hb.clientHeight - used;
      sheets.forEach(function (sh) { sh.headBody.className = 'qp-head'; });
      function run(onHead) {
        var st = { mine: [], bodies: [], pairs: [] }, pend = null, first = true;
        flowRun(o.blocks, function () {
          if (pend) { var p = pend; pend = null; st.bodies.push(p.body); return p; }
          var sh;
          if (first && onHead) sh = last; else { sh = fresh(); st.mine.push(sh); }
          first = false;
          if (o.cols === 2) {
            var wrap = el('div', 'qp-cols'), a = el('div', 'mp-body qp-col'), b = el('div', 'mp-body qp-col qp-col2');
            wrap.appendChild(a); wrap.appendChild(b);
            sh.frame.appendChild(wrap); sh.wrap = wrap;
            st.pairs.push([a, b]);
            pend = { page: sh.page, body: b };
            st.bodies.push(a);
            return { page: sh.page, body: a };
          }
          var body = el('div', 'mp-body');
          sh.frame.appendChild(body); sh.wrap = body;
          st.bodies.push(body);
          return { page: sh.page, body: body };
        }, o.cols);
        return st;
      }
      if (o.blocks.length) {
        var onHead = room >= 40 * PX;
        if (onHead || !env.thumb) {
          var st = run(onHead);
          if (onHead && !env.thumb && st.bodies.length && M.over(st.bodies[0])) {
            /* the first question is taller than the room under the heading: start again on a new sheet */
            if (last.wrap && last.wrap.parentNode) last.wrap.parentNode.removeChild(last.wrap);
            last.wrap = null;
            st.mine.forEach(function (sh) { drop(sh); sheets.splice(sheets.indexOf(sh), 1); });
            st = run(false);
          }
          if (o.cols === 2 && st.pairs.length) { var lp = st.pairs[st.pairs.length - 1]; balance(lp[0], lp[1]); }
          st.bodies.forEach(clampBody);
        }
      }
      var n = sheets.length;
      sheets.forEach(function (sh, i) {
        if (!sh.foot) return;
        sh.fl.textContent = o.footLeft || '';
        if (s.footer) sh.fc.textContent = W.page(i + 1, n);
        if (s.pto && o.pto && i < n - 1) sh.fr.textContent = W.pto;
      });
      return sheets.map(function (sh) { return sh.page; });
    }

    /* ---------- the sets, then the key ---------- */
    var pages = [], sets = [], nSets = env.thumb ? 1 : Math.round(M.clamp(s.sets, 1, 4));
    var footBits = [];
    if (s.subject) footBits.push(s.subject);
    if (s.exam) footBits.push(s.exam);
    for (var si = 0; si < nSets; si++) {
      var arr = arrange(si);
      sets.push(arr);
      var fl = footBits.slice();
      if (s.sets > 1) fl.push(W.set + ' ' + 'ABCD'.charAt(si)); else if (s.setLabel) fl.push(s.setLabel);
      pages = pages.concat(lay({ head: headBlocks(si), blocks: paperBlocks(arr), cols: two ? 2 : 1, footLeft: fl.join('  ·  '), pto: true }));
    }
    if (s.answerKey && !env.thumb && qCount) {
      var kb = keyBlocks(sets);
      pages = pages.concat(lay({ head: keyHead(), blocks: kb, cols: kb.longest <= (small ? 24 : 46) ? 2 : 1, footLeft: [W.key].concat(footBits).join('  ·  '), pto: false }));
    }
    if (env.thumb) pages = pages.slice(0, 1);
    /* sheets that were made but are not handed back must not stay in the measuring area */
    made.forEach(function (pg) { if (pages.indexOf(pg) < 0 && pg.parentNode) pg.parentNode.removeChild(pg); });
    return pages;
  }

  M.define({
    id: 'questionpaper',
    css: 'assets/css/mini/questionpaper.css',
    defaults: DEFAULTS,
    shapes: {
      sections: { title: '', note: '', questions: [] },
      'sections[].questions': BLANK_Q,
      'sections.questions': BLANK_Q
    },
    maxPages: 80,
    fonts: function (s) { var f = String(s.font || 'Tinos'); return [[f, 400], [f, 700], [f, 400, true]]; },
    templates: TEMPLATES,
    controls: controls,
    clean: function (s) {
      s.sets = Math.round(M.clamp(M.num(s.sets, 1), 1, 4));
      s.seed = Math.round(M.clamp(M.num(s.seed, 1), 1, 999999));
      if (!WORDS[s.lang]) s.lang = 'en';
      s.sections.forEach(function (sec) {
        sec.questions.forEach(function (q) {
          if (!TYPE_OK[q.type]) q.type = 'short';
          q.marks = Math.round(M.clamp(M.num(q.marks, 0), 0, 100) * 2) / 2;
          q.lines = Math.round(M.clamp(M.num(q.lines, 0), 0, 30));
        });
      });
      return s;
    },
    title: function (s) {
      var t = [s.subject, s.exam].filter(function (x) { return String(x || '').trim(); }).join(' ').replace(/\s+/g, ' ').trim();
      return (t || 'Question paper').slice(0, 80);
    },
    render: render
  });
})();
