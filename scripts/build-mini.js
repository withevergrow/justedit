/* Mini apps: writes /<slug>/index.html for every entry in LE.mini.APPS (docs/MINIAPPS.md).

   node scripts/build-mini.js

   The page is the studio (le-mini-studio.js mounts on #ms) with a short "About" section under it. The words for search
   engines and for that section live in COPY below, one entry per app id. Run it after changing APPS or COPY. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://justedit.io';
const PRIVACY = 'Works offline. Your bills, IDs, and photos never leave your device.';
const { APPS } = require(path.join(ROOT, 'assets', 'js', 'le-mini.js'));

/* title: under 60 characters. desc: under 160. makes: what it makes, two or three sentences. steps: three. faq: four or five. */
const COPY = {
  calendar: {
    title: 'Calendar Maker: Free Printable Calendars | JustEdit',
    desc: 'Make a monthly, yearly or photo calendar and print it. Pick a template, add your dates and photos, then print or download a PDF. Free and private.',
    makes: 'Make a calendar for the wall, the desk or the fridge: one month to a page, a whole year on one sheet, or a photo calendar with your own pictures. Mark birthdays, holidays and school dates, choose the day the week starts on, and print on A4, US Letter or A3.',
    steps: [['Pick a template', 'Start from a monthly, yearly or photo calendar on the left.'], ['Make it yours', 'Set the year, add your own dates, change the colour and the font.'], ['Print or download', 'Print at the exact paper size, or download a PDF or pictures.']],
    faq: [
      ['Can I make a calendar for any year?', 'Yes. Choose the year and the month it starts in, so a school year or a financial year works as well as January to December.'],
      ['Can I add my own photos?', 'Yes. Choose a photo from your device for a photo calendar. It is kept on your device and is never uploaded.'],
      ['Can the week start on Monday?', 'Yes. Pick the day the week starts on in the settings, and the whole calendar follows.'],
      ['Which paper sizes can I print on?', 'A4 and US Letter always, and other sizes such as A3 or A5 where the design suits them. The print window opens at the exact size.'],
      ['Is it free?', 'Yes. There is no account, no watermark and no limit on how many calendars you make.']
    ]
  },
  worksheet: {
    title: 'Worksheet Maker: Maths and Handwriting | JustEdit',
    desc: 'Make maths, handwriting and practice worksheets with answer keys. Choose the kind of sums, get fresh numbers in one click, and print. Free and private.',
    makes: 'Make practice sheets for class or home: addition, subtraction, times tables and division, handwriting lines and tracing, with an answer key on its own page. One button gives a fresh set of numbers, so every pupil or every day can have a different sheet.',
    steps: [['Pick a template', 'Start from a ready-made maths or handwriting sheet on the left.'], ['Set the level', 'Choose the kind of questions, how many, and how hard they are.'], ['Print with answers', 'Print the sheets and the answer key, or download a PDF.']],
    faq: [
      ['Does it make an answer key?', 'Yes. Turn the answer key on and it is added as its own page, ready to print or leave out.'],
      ['Can I get new questions each time?', 'Yes. One button makes a fresh set of numbers. The same settings always give the same sheet, so you can print it again later.'],
      ['Can I add the school name and a line for the pupil’s name?', 'Yes. The heading, the name line and the date line are all settings you can change or switch off.'],
      ['Does it work in other languages?', 'Yes. Type the headings and instructions in any language. The page uses your device’s own fonts for scripts such as Hindi, Tamil or Arabic.'],
      ['Is anything uploaded?', 'No. The worksheets are made in your browser and stay on your device.']
    ]
  },
  questionpaper: {
    title: 'Question Paper Maker: Exam and Test Papers | JustEdit',
    desc: 'Make exam and test papers with sections, marks and an answer key. Type your questions, the pages and totals sort themselves out. Free and private.',
    makes: 'Set a question paper in the usual school format: the school name, the exam, the time and the total marks at the top, then sections of questions with marks beside each one. Long papers run on to new pages by themselves, page numbers are added, and the answer key prints separately.',
    steps: [['Pick a format', 'Start from a unit test, a term exam or a quiz on the left.'], ['Type your questions', 'Add sections and questions, with marks and choices for each.'], ['Print the paper', 'Print the paper and the answer key, or download a PDF.']],
    faq: [
      ['Does it add up the marks?', 'Yes. The marks for each section and for the whole paper are added up as you type.'],
      ['Can I make multiple choice questions?', 'Yes. A question can have choices, lines to write on, or blank space for working.'],
      ['What happens when the paper is longer than one page?', 'It carries on to the next page by itself. A question is never split across two pages, and every page is numbered.'],
      ['Can I keep a paper and change it next term?', 'Yes. Save a copy on this device, or save a settings file that you can open again later or send to another teacher.'],
      ['Can I type in Hindi or another language?', 'Yes. Type in any language. The page is set by your browser, so every script is shaped correctly.']
    ]
  },
  timetable: {
    title: 'Timetable Maker: Class and Exam Timetables | JustEdit',
    desc: 'Make a class timetable, weekly schedule or exam date sheet and print it. Set the days and periods, fill in the subjects, done. Free and private.',
    makes: 'Make a timetable that is easy to read from the back of the room: a class timetable with periods and breaks, a weekly routine for home, or an exam date sheet. Each subject can have its own colour, and there is a look that saves ink.',
    steps: [['Pick a template', 'Start from a school week, a study plan or an exam date sheet.'], ['Fill it in', 'Set the days and the periods, then type the subjects and teachers.'], ['Print or share', 'Print it for the wall, or download a picture to send to parents.']],
    faq: [
      ['Can I change the days and the number of periods?', 'Yes. Add or remove days and periods, set the times, and mark breaks and lunch.'],
      ['Can each subject have its own colour?', 'Yes. Subjects can be coloured so a week is easy to read at a glance, or kept plain to save ink.'],
      ['Can I make an exam timetable?', 'Yes. The exam date sheet lists the date, the day, the time and the subject for each paper.'],
      ['How do I send it to parents?', 'Download a picture and send it in a message, or download a PDF to attach to an email.'],
      ['Do I need an account?', 'No. Open the page and start. Your timetable is kept on this device so it is there when you come back.']
    ]
  },
  flashcards: {
    title: 'Flashcard Maker: Print and Cut Flashcards | JustEdit',
    desc: 'Make printable flashcards with a front and a back. Type your words, print, cut along the lines. Good for vocabulary and revision. Free and private.',
    makes: 'Make flashcards to print and cut out: a word on the front and its meaning on the back, a question and its answer, a letter and a picture. The backs are laid out so they line up when you print on both sides of the paper.',
    steps: [['Pick a template', 'Start from vocabulary cards, question cards or alphabet cards.'], ['Type your cards', 'Add a front and a back for each card. Paste a list to go faster.'], ['Print and cut', 'Print on both sides, then cut along the lines.']],
    faq: [
      ['How do I print on both sides?', 'Print the pages with your printer’s two-sided setting. The backs are placed so each one lands behind its own front.'],
      ['How many cards fit on a page?', 'It depends on the card size you pick. Small cards fit many to a page, large cards fit four or two.'],
      ['Can I print the fronts only?', 'Yes. Switch the backs off to print cards with one side.'],
      ['Can I use pictures?', 'Where a design has a picture, choose a photo from your device. It stays on your device.'],
      ['Is it free for classroom use?', 'Yes. Make and print as many sets as you like.']
    ]
  },
  puzzle: {
    title: 'Word Search Maker and Puzzle Generator | JustEdit',
    desc: 'Make word searches, crosswords, sudoku and mazes with solutions. Type your words or pick a level, then print. Free, private and made on your device.',
    makes: 'Make puzzles for a lesson, a party or a quiet afternoon: a word search from your own word list, a crossword from words and clues, sudoku at three levels, and mazes. Every puzzle comes with its solution on a separate page.',
    steps: [['Pick a puzzle', 'Start from a word search, a crossword, a sudoku or a maze.'], ['Add your words', 'Type the words and clues, or pick a size and a level.'], ['Print with the solution', 'Print the puzzle and its solution, or download a PDF.']],
    faq: [
      ['Can I use my own words?', 'Yes. Type or paste your word list, one word on each line, and the puzzle is built from it.'],
      ['Does it make the solution too?', 'Yes. The solution is added as its own page, so you can print it or leave it out.'],
      ['Can I get a different puzzle from the same words?', 'Yes. One button shuffles the puzzle. The same settings always give the same puzzle, so you can print it again.'],
      ['How hard are the puzzles?', 'You choose. A word search can hide words backwards and on the slant, and sudoku and mazes come in several levels.'],
      ['Can I print several puzzles at once?', 'Yes. Ask for several and each one is a different puzzle on its own page.']
    ]
  },
  bingo: {
    title: 'Bingo Card Maker: Printable Bingo Cards | JustEdit',
    desc: 'Make printable bingo cards from your own words or numbers. Every player gets a different card, with a call sheet. Free, private and made on your device.',
    makes: 'Make a set of bingo cards for a class, a party or a family evening. Type your own words, or use numbers for tambola and housie. Every card is different, and a call sheet is added so you can keep track of what has been called.',
    steps: [['Pick a template', 'Start from word bingo, number bingo or a classroom set.'], ['Type your words', 'One word on each line, and say how many players there are.'], ['Print the cards', 'Print the cards and the call sheet, then cut them out.']],
    faq: [
      ['Is every card different?', 'Yes. Each player’s card has the words in a different order, so there is one winner at a time.'],
      ['How many cards can I make?', 'As many as you have players. Choose the number and how many cards go on each sheet of paper.'],
      ['Can I make number bingo, tambola or housie?', 'Yes. Pick a number game and the cards are filled with numbers, with a call sheet to match.'],
      ['What is the call sheet?', 'A list of every word or number in the game. Cut it up and draw from a bowl, or tick each one off as you call it.'],
      ['Can I print the same set again?', 'Yes. The same settings always make the same cards. Save a copy to keep them.']
    ]
  },
  planner: {
    title: 'Planner Maker: Daily and Weekly Planners | JustEdit',
    desc: 'Make daily, weekly and habit planners to print. Choose a layout, set the sections you use, and print as many pages as you need. Free and private.',
    makes: 'Make planner pages that suit the way you work: a day with hours and a to-do list, a week on one page, a habit tracker, a meal plan or a study plan. Choose the sections you use and leave out the ones you do not.',
    steps: [['Pick a layout', 'Start from a daily, weekly, habit or meal planner on the left.'], ['Choose your sections', 'Set the headings, the hours, the habits and the colour.'], ['Print your pages', 'Print one page or a whole month, or download a PDF.']],
    faq: [
      ['Can I print dated pages?', 'Yes. Set a start date and the pages are dated from there. Leave it empty for pages you can use any day.'],
      ['Can I change the headings?', 'Yes. Rename the sections, set the hours of your day and list your own habits.'],
      ['Which paper sizes are there?', 'A4 and US Letter, and A5 for a small planner you can carry.'],
      ['Can I use it on a tablet instead of printing?', 'Yes. Download the PDF and write on it in any note app that opens PDF files.'],
      ['Is it free?', 'Yes. There is no account and no watermark.']
    ]
  },
  reportcard: {
    title: 'Report Card Maker: Printable Report Cards | JustEdit',
    desc: 'Make report cards with subjects, grades, attendance and remarks. Marks are totalled for you. Print or download a PDF. Free, and nothing is uploaded.',
    makes: 'Make a clear report card for each pupil: the school and the term at the top, subjects with marks and grades, attendance, a remark from the teacher and a place to sign. Totals and percentages are worked out for you.',
    steps: [['Pick a template', 'Start from a primary, secondary or progress report design.'], ['Enter the results', 'Type the pupil’s name, the subjects, the marks and a remark.'], ['Print and sign', 'Print the card, or download a PDF to send home.']],
    faq: [
      ['Does it work out totals and grades?', 'Yes. Type the marks and the total and the percentage are worked out. Grades can be typed, or follow your own grade bands where the design offers them.'],
      ['Is pupil information safe?', 'Yes. Everything is made in your browser. Names and marks are never sent anywhere.'],
      ['Can I add the school logo?', 'Where a design has a place for it, choose the picture from your device. It stays on your device.'],
      ['Can I make cards for a whole class?', 'Make one card, save a copy, then change the name and the marks for the next pupil. Each one prints on its own sheet.'],
      ['Can I change the subjects?', 'Yes. Add, remove and reorder subjects, and set the highest mark for each.']
    ]
  }
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const THEME = "<script>try{var t=localStorage.getItem('le-theme')||localStorage.getItem('it-theme');if(t==='auto')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';if(t!=='dark')t='light';document.documentElement.setAttribute('data-theme',t);var k=localStorage.getItem('le-skin')||'aqua';if(k!=='clear')document.documentElement.setAttribute('data-skin',k)}catch(e){}</script>";

function page(app) {
  const c = COPY[app.id];
  if (!c) throw new Error('scripts/build-mini.js: no COPY entry for ' + app.id);
  if (c.title.length >= 60) throw new Error(app.id + ': title is ' + c.title.length + ' characters (keep it under 60)');
  if (c.desc.length >= 160) throw new Error(app.id + ': description is ' + c.desc.length + ' characters (keep it under 160)');
  if (/—/.test(JSON.stringify(c))) throw new Error(app.id + ': no em dashes in copy');
  const url = SITE + '/' + app.slug + '/';
  const lower = app.name.charAt(0).toLowerCase() + app.name.slice(1);
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebApplication', name: app.name, url, applicationCategory: 'EducationalApplication', operatingSystem: 'Any (browser-based)', browserRequirements: 'Requires JavaScript', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, description: c.desc },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'JustEdit', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: app.name, item: url }] },
      { '@type': 'FAQPage', mainEntity: c.faq.map((f) => ({ '@type': 'Question', name: f[0], acceptedAnswer: { '@type': 'Answer', text: f[1] } })) }
    ]
  };
  const others = APPS.filter((a) => a.id !== app.id).map((a) => '<a href="../' + a.slug + '/">' + esc(a.name) + '</a>').join('\n');
  return `<!doctype html>
<html lang="en" data-root="../">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(c.title)}</title>
<meta name="description" content="${esc(c.desc)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index,follow">
<meta name="theme-color" content="#F5F5F7">
<link rel="manifest" href="../manifest.webmanifest">
<link rel="icon" href="../assets/icons/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="../assets/icons/icon-192.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="JustEdit">
<meta property="og:title" content="${esc(app.name + ': ' + app.line)}">
<meta property="og:description" content="${esc(c.desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/assets/icons/og.jpg">
<link rel="stylesheet" href="../assets/css/app.css">
<link rel="stylesheet" href="../assets/css/le-skins.css">
<link rel="stylesheet" href="../assets/css/mini-pages.css">
<link rel="stylesheet" href="../assets/css/mini-studio.css">
${THEME}
<script type="application/ld+json">
${JSON.stringify(ld).replace(/</g, '\\u003c')}
</script>
</head>
<body class="ms-body">
<a class="skip" href="#ms-stage">Skip to the pages</a>
<h1 class="ms-sr">${esc(app.name)}</h1>
<div class="ms" id="ms" data-app="${esc(app.id)}" data-state="loading"></div>
<noscript><p class="note">This maker needs JavaScript. Nothing is sent anywhere.</p></noscript>
<section class="ms-about" id="about" aria-labelledby="about-h">
<div class="ms-about-in">
<div>
<h2 id="about-h">About the ${esc(lower)}</h2>
<p>${esc(c.makes)}</p>
</div>
<div>
<h2>How it works</h2>
<ol class="ms-steps">
${c.steps.map((s) => '<li><b>' + esc(s[0]) + '</b>' + esc(s[1]) + '</li>').join('\n')}
</ol>
</div>
<div>
<h2>Questions and answers</h2>
<div class="ms-faq">
${c.faq.map((f) => '<div><h3>' + esc(f[0]) + '</h3><p>' + esc(f[1]) + '</p></div>').join('\n')}
</div>
</div>
<div class="ms-about-foot">
<p>${PRIVACY}</p>
<a href="../">JustEdit home</a>
${others}
</div>
</div>
</section>
<script src="../assets/js/app.js"></script>
<script src="../assets/js/le-fonts.js" defer></script>
<script src="../assets/js/le-fonts-originals.js" defer></script>
<script src="../assets/js/le-mini.js" defer></script>
<script src="../assets/js/le-mini-studio.js" defer></script>
</body>
</html>
`;
}

APPS.forEach((app) => {
  const dir = path.join(ROOT, app.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page(app));
  console.log('wrote /' + app.slug + '/index.html');
});
