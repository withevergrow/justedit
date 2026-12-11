# Feedback: pressed, waiting, done, failed

Owner, 11 December 2026: on slow devices it can look as if nothing is happening, and that is where people leave. One
small shared system answers every press on every page: `assets/js/le-feedback.js` (`LE.fb`) and
`assets/css/le-feedback.css`. `app.js` asks for both after the first paint (or at the first touch or key, if sooner),
never as tags, so no page waits for them.

## What a person sees

| Moment | What happens | Where |
|---|---|---|
| Press | The control gives a little (scale 0.97; wide cards and rows 0.985) in the same frame, by CSS `:active` alone. Controls that already press by `transform` keep their own amount. On a phone sheet it dims instead (a control that changes size under the finger can lose the next tap). | stylesheet |
| Waiting, a card | If the work is not finished after 120 ms, the tapped card, tile, picture or row itself shows it: a soft dim, a light sweep, a 28 px spinner ring (brand blue on a white disc, so it reads on dark, light, coloured cards and photos) and a running bar along its foot. It stays until the result is there, then a tick. A row carries the ring at its end. | script |
| Waiting, a button | The same veil and bar in the button's own ink, and the spinner inside the button: over its icon, or beside its label where there is room, or in the label's place. The size never changes. With real progress the label is the share done ("40%"). It is `aria-busy`, and a second press does not start the work again. | script |
| After half a second | One plain sentence with the spinner: what is happening ("Downloading collage…", "Reading your file…", "Removing background… 45%"), with real progress when the feature gives it. In the studios it is a pill at the foot of the canvas (the lowest part of it that nothing covers; it takes no touches), and a light sweep lies on the layer the work is for, or on the page. A press on the rail keeps its words beside it. Elsewhere the words are next to the control. | script |
| Opening the studio | The page's first paint already has the studio's shape: a top bar, the rail or tabs, a page (or the start cards) under a sweep and "Opening the studio…" with the spinner. It is markup and CSS (`#sx-boot`, studio-shell.css "Before the scripts"), shown while the top bar is still empty, so no script has to arrive first or take it away. | page |
| Thinking | Where JustEdit is thinking (an AI job, a model on its way, a studio opening) the ring gives way to the thinking orb: a small globe of fine dots (48, or 26 under 24 px) that turns and breathes; while it searches a wave of light crosses the dots; it draws in to a tick when done. Ordinary cards and buttons keep the ring. | `le-orb.js`, `le-orb.css` |
| A picture being worked on | The wave lies exactly over that picture (a layer on the canvas with its size, turn and corners, a preview, a card, a page thumbnail): a fine field of dots, a soft band of light gliding across on a slant with a fainter one behind it, tinted blue to violet to warm, a thin lit edge, and a pill with the orb, the words and the share done. When the result lands the last band crosses once more and draws the veil of dots away with it, so the new picture comes out clean behind the light, and the edge fades; on failure or Stop it only fades. It takes no touches. | `le-orb.js`, `le-orb.css` |
| After 8 s | A calmer line ("Still working. A slow connection takes longer.") and **Stop** when the job can be stopped (page changes can; a feature passes `stop`). | script |
| Done | A tick over the control's icon (or on its corner) for about 900 ms; a copy says "Copied" in the label; a short vibration on Android. A new layer on the studio page gets a ring for a moment. | script |
| Failed | The control comes back, a red wash and one shake, plain words and **Try again**. | script |

Typing, sliders, canvas moves, undo and keyboard shortcuts get nothing added: only pointer presses on controls are
watched. Work that ends within 120 ms never shows a wait (no flashing); a wait that was shown stays at least 300 ms.
There is one spinner, one sweep and one bar everywhere; only `transform` and `opacity` move. With reduced motion the
ring and the canvas wash pulse gently in opacity and nothing sweeps or turns.

## How it works

- **The overlay is laid at pointerdown, its fade held back 120 ms.** The veil and the bar move by `opacity` and
  `transform` only, so once a frame has gone to the compositor they appear and keep moving even while a long job blocks
  the page's own thread. No handler is delayed to "paint first". 50 ms after the click, if no work is pending, the
  overlay is removed without ever being seen. A hold longer than 120 ms pauses the fade until the finger lifts.
- **It is in the top layer** (`popover="manual"`, inside an open `<dialog>` when the control is in one), so it needs
  nothing from the control's own styles and works in every skin. Old browsers get a fixed-position element.
- **Work is followed without the feature's help** while a press is open: the studios' deferred modules (`le-load`
  events, with the module's own label), scripts and stylesheets added to the head, `fetch` and the reading of its body,
  `FileReader`, `Blob.arrayBuffer/text`, `createImageBitmap`, pictures decoded from `blob:` or `data:`,
  `canvas.toBlob`, `IT.loadImage`, `IT.loadPixels`, `IT.canvasToBlob`, `LE.exportImage`, links and scripted page
  changes (the Navigation API where there is one). A chosen or dropped file opens a press on the control that asked.
  When the last piece ends, it waits 90 ms for the next link of the chain before it calls the work finished.
- **Whose work it is.** To a press belongs what starts in the click's own task, in the 400 ms after it while something
  is pending, and what a piece of its work hands over to as it ends (90 ms). Never: work begun in an idle callback; a
  module fetched ahead of use (`LE.modules.warm(id)`, the warm-up, first-selection loads: their `le-load` event says
  `ahead`); a fetch with `priority: 'low'` (help texts); anything after the studio's panel changed. Load things nobody
  is waiting for in one of those ways, or a pressed control will wait for them.
- **One pill, one place.** A job with its own progress (the wave's pill, a progress bar, a panel that opened with its
  own loading) ends the generic wait of its press (`LE.fb.own()`); one a feature vouched for with `busy`/`run` keeps
  its spinner and says nothing. A change that lands on the page ends it too. In the studio the pill, the wave's too, is
  at the foot of the canvas that can be seen, clear of the handles (`LE.fb.foot`). Keep a pill's words under 25
  characters ("Removing background… 41%").
- **Promises a command returns are followed too.** The Design Studio's `cmd()` passes any thenable a command returns to
  `LE.fb.track(promise, el)`; the deferred-command stub in `le-load.js` returns its promise. A new command should
  return its promise; that is all it has to do. Such a found promise is only followed: it never holds clicks back, a
  rejection is not shown as a failure, and it never says "Still working".
- **A press that has visibly done its job has no wait left.** Many commands return a promise that settles only when the
  dialog, picker or editor they opened is closed. So: a dialog, menu, listbox or popover that was not there at the
  press, or a file picker, ends any wait; a sheet, panel or message that appears (a positioned element of 120 x 40 px
  or more, or a live region) ends a wait that holds nothing but found promises; so does `hashchange`/`popstate`; and so
  does the next press elsewhere or any key. `LE.fb.busy(el, p, { keep: true })` opts a wait out of this.
  `LE.fb.stats.land` counts these endings.
- **Clicks are held back in three cases only**, and never for longer than 10 s: a page change is under way; the pressed
  command's own tool is still downloading (`le-load.js` marks that promise); or a feature asked with `LE.fb.busy` /
  `LE.fb.run` (pass `once: false` to allow repeats). Zoom, steppers, undo, next and previous, "add again" are never
  held back. `LE.fb.stats.eaten` counts held clicks.
- **Done** comes from `IT.download`, `IT.celebrate`, `IT.copy`, `navigator.clipboard.writeText`, or `LE.fb.ok`.
- **It always ends**: on resolve or reject, when the control leaves the page (a redrawn toolbar's button with the same
  `data-cmd` or id takes the wait over), on `pageshow` from the back/forward cache, on Stop, and by a watchdog (30 s
  without a sign of life for work it found itself, 2 min for a promise a feature handed over; `LE.fb.progress`
  counts as a sign of life). `LE.fb.stats.dog` counts watchdog endings; the audit fails on any.
- **The pressed look does not wait for `:active`**: pointerdown also sets `data-le-down` on the control (browsers hold
  `:active` back under a finger while the touch might be a scroll). Wide rows and cards get `data-le-down="w"`: a
  smaller give, 30 ms later by a delay in the stylesheet, so a scroll does not flash them. No `:has()` in the sheet.
  A link in a line of text cannot be scaled, so it dims (`data-le-down="i"`). In phone sheets controls dim by
  `filter: opacity()`, which multiplies with an opacity the control already has.
- **A control that draws its own wait** (`aria-busy`, or a class `is-busy`, `is-loading`, `is-wait`, `is-working`)
  keeps it: the overlay steps aside and only the following, the words and the watchdog remain.
- **Sliders**: nothing, unless the frame after a move took over 150 ms; then a thin bar runs on the largest canvas in
  view until 500 ms after the last slow move.
- **Real progress on the pressed button**: tool pages' `progress(done, total)`, the Design Studio's export progress
  and PDF Studio's progress box all pass their share to `LE.fb.progress(null, share)`.
- **Previews**: a change in a field, switch or select (or a slider let go) that starts work within 400 ms dims the
  preview it feeds (the element marked `data-fb="preview"`, else the largest canvas or made picture in the same
  dialog, popover, `[data-fb-root]` or `main`, else on the page) under a slow sweep until the work ends. A change that
  starts no work shows nothing; nothing is said.
- **A preview's sweep lies under what covers the picture** (it is placed right after it, not in the top layer), shows after
  150 ms, says nothing, lifts as soon as the work ends, and while a slider is held is only the bar. Wired: photos in a
  design (filters, looks, adjustments: `photos()` in le-feedback.js), the photo workspace (enhance, remove objects,
  cut-out editor), the upscale and background pages, PDF pages whose picture changes, makers, word art, shape, mockup,
  pattern and glass studios, recipes. Upscale and cut-out in a design keep their own shimmer over the photo.
- **Reduced motion**: no scale, no moving bar, no shake; the veil, the still bar, the tick and the words still show.
- **Screen readers**: `aria-busy` on the control; one polite live region says the 1 s sentence, the 8 s sentence, a
  failure, and a done word. Nothing else is announced.

## The thinking orb and the wave

Both live in one small kit, `assets/js/le-orb.js` and `assets/css/le-orb.css` (about 5 KB gzip together), which no page
links: `le-feedback.js` fetches it the first time something thinks or a picture is worked on (`LE.fb.kit(fn)`), and
until it is here the ring turns and the plain sweep runs. The studio's first paint carries the orb's markup and a few
rules of its own in studio-shell.css, so it needs no extra file.

- **Orb**: `LE.orb(el, state, size)` (state `''` working or `'searching'`; 16 to 56 px; colour is `currentColor`),
  `LE.orb.done(el)`. The dots lie on a Fibonacci sphere tipped towards the eye and are drawn flat as two small SVG
  pictures, the far half (faint, fine) and the near half (brighter and larger the nearer a dot is), which turn against
  each other at different speeds: two small layers, no 3D transforms (fifty 3D dots would be fifty layers on an iPhone).
  Only `transform` and `opacity` are animated, so it keeps turning while the page's thread is busy. It rests when off
  screen. Reduced motion: still, a gentle pulse. A wait shows it by itself when the pressed control is inside `.ai-card`
  or `[data-fb-think]`, or the feature passes `{ think: true }`. The idea is from github.com/yogesharc/thinking-orbs
  (MIT); none of its code is used. The two files carry almost no comments on purpose: they ship as they are and their
  size is tested (4.3 KB gzip together).
- **Wave**: `LE.fb.wave(target, { text, delay, rect, box, small, before })` gives `{ setProgress, setText, done, stop }`.
  `rect()` (a client rect) covers one layer instead of the whole target and `box()` adds its own size, turn and corner
  radius; the studio's `LE.aiWorkingLayer(c, id, opts)` passes both, and `pin`: then the wave is not placed by
  measuring at all. `scene.pin(el, id)` (le-objects.js) lays it in the scene's own layer of handles, under them, inside a
  box the size of the page (so it is cut where the canvas cuts the photo), with the layer's size, turn, corner radius
  and mask shape (an SVG clip in the box's own fractions). The scene places it in the same step as the handles, so a
  pinch, wheel, pan, a sheet that holds the frame (`holdTo`), a resize and a turned phone move it in the same frame as
  the canvas, within 1 px (tests/loading-look.test.js, "fit:"). The studio's sweeps (`.le-fb-at`: the selected layer or
  the page while a press waits, a photo whose filter is being made) are pinned the same way, and their overlay lies
  inside the pinned box. Owner, 12 December 2026: before this the sweep stayed where it was laid while the view moved,
  covered a turned layer's outer box, and the wave was a frame or a sheet's slide behind. The lit dots sit half a cell off the resting ones, so the field ripples as
  the band passes. Three layers of CSS, no canvas, no blur, no backdrop filter. Every
  `LE.fb.stale` preview, every waiting card and the sweep on the canvas wear the same look once the kit is here.
  It replaces the canvas overlay of `le-ai-shimmer.js`, which stays only as the fallback for a page without
  `le-feedback.js`.
- **Where it is wired** besides the above: cut-out touch-ups and Fix edges, depth, face and people maps
  (`LE.aiWhile(c, layerId, words, job)` in le-studio-lazy.js: the wave for as long as a promise runs; a job that keeps
  the page busy is given as a function and starts once the wave is painted), the cut-out editor and the photo workspace
  (only the part of the photo in view), Trace, the Maps panel (opening, tiles, search, Add), PDF Studio (`pageWave(p)`: a
  page being drawn, turned to or drawn sharper; the page behind any progress card, so OCR, scans and redaction too;
  thumbnails; scan straighten and clean up), gallery and batch photos, file cards (`.tl-card.is-busy` in le-tool-ui.js, six
  at a time), the converter's preview, export sizes, the makers' preview. A first model download says its size, the share
  done and "once only" in the pill.
- `LE.fb.label('Opening “Name”')` gives the wait of the control that was just pressed its words (false if there is none).
- When the pressed control leaves the page (its sheet closes) with the work still going, the wait moves to the canvas:
  the wave on the page and the pill, until the result is there.
- A handler that keeps the page's thread busy for seconds straight after the tap leaves no frame for any overlay on a
  slow phone. Such a handler must use `LE.fb.run(el, fn)`, which paints one frame of the wait and then starts.

## The first paint of the studios

`studio/`, `pdf-studio/` and `recipes/studio/` carry a small inline style (1.5 KB) and a `.le-first` block at the top of
the body: a top bar, a page and "Opening the studio…" with the orb. Their stylesheets follow that block in the body, not
in the head, so Chromium paints it from the first bytes (about 0.3 s where it used to wait seconds for the CSS on a slow
link). It goes when everything is styled: `app.js` removes it (that script runs only once every stylesheet before it has
arrived or failed), the page's LAST stylesheet hides it too, and after 25 s it hides itself. An inline `<script>` right
after the stylesheets makes every browser wait for them before reading on; without it WebKit ran the page's scripts
unstyled. WebKit holds the first paint for stylesheets wherever they are, so there the block changes nothing.
`loadwork`-style probe used to check it: CSS held back and staggered, one sheet or the last sheet failing, dark mode
and the offline worker, Chromium and WebKit, no frame with page content under a missing sheet. A page change shows a slim line along the top edge (`.le-fb-top`) with
the pressed link's busy state until the next page paints; coming back from the back/forward cache clears both.

A stylesheet a script adds later (a tool's own) still comes after the page's: at the top of `app.js`,
`document.head.appendChild` puts stylesheets behind the last one in the body on these pages.

## For features

```js
LE.fb.busy(el, promise, { label: 'Making your photos smaller', stop: fn, message: 'Plain words if it fails', retry: fn });
LE.fb.run(el, fn, opts);            // busy at once, one frame painted, then fn (a heavy job on the page's thread)
LE.fb.track(promise, el);           // the same without options; without el, the control that was just pressed
LE.fb.progress(el, 0.25, '3 of 12'); // real progress only; null for unknown; el null: the control last pressed
LE.fb.ok(el, 'Saved');  LE.fb.fail(el, 'That file could not be read.', retryFn);
LE.fb.stale(previewEl, promise);    // the old picture stays, dimmed under the wave, until the new one is ready
LE.fb.wave(pictureEl, { text: 'Enhancing on this device' });   // -> { setProgress, setText, done, stop }
LE.fb.work(previewEl, true);        // the same for code with a busy flag; false lifts it
LE.fb.redraw(previewEl, draw);      // draws on the page's thread: at once, or after a frame of sweep if it took over 150 ms last time
LE.fb.pop(el);  LE.fb.ring(rect);   // a new item
LE.fb.clear(el);
```

`data-fb` on any element makes it count as a control (press look, waits). `data-fb="off"` on an element or an ancestor
opts out. `--le-fb-s: 1` in CSS keeps a control's own press amount.

Rules: never fake progress; give `progress` only numbers that are true. A wait belongs on the thing that was pressed,
not in a corner. Keep skeletons for lists and panels (`LE.motion.skeleton`, `.skel`), the picture watcher in `app.js`
for images, and `LE.fb.stale` for previews.

## Checking that nothing is missed

- `node tests/qa/feedback-audit.js --vp phone|desktop` presses every control it can find on the studio's panels, apps,
  makers and labs, the PDF Studio's panels, tool pages (with and without a file), home, recipes, gallery and the
  gradient maker, with the CPU slowed 6x and a slow 3G link (`--lean`: a third of the surfaces), and lists controls with no press look, with nothing
  visible within 150 ms of the click, and with a wait that did not end. `--off` runs it without the system (the
  "before"). Results and pictures of flagged controls go to `../feedbackshots/`.
- `--browser webkit` runs the same presses in WebKit (no throttle there; a held mouse button stands in for the finger).
- `node tests/qa/feedback-shots.js` photographs every state, light and dark, phone and desktop.
- `node tests/qa/wait-walk.js` taps about forty real things on a slowed phone with a cold cache and prints what each
  wait was made of, said and when it ended beside when the result showed: read it for a wait about something else.
- `node tests/run.js feedback` is the fast version and the behaviour tests.
- `node tests/run.js loading-look` measures the look in pixels: 200 ms after a tap the pressed card or button (dark,
  light, photo, coloured; real studio tiles, AI rows, photos, layouts and Download on a slowed device) has visibly
  changed, keeps moving until the work ends and is back as it was; the pill, the sweep, the 300 ms minimum and the
  studio's first paint.
- `node tests/qa/loading-strips.js --vp phone|desktop [--browser webkit] [--tag after]` records what a person sees in
  about sixty slow moments (opening the studio, a 12 MP photo, AI jobs, templates, downloads, the PDF Studio) as rows
  of frames with the time of the first change and the longest stretch in which nothing moved. `--old dir` serves
  earlier copies of files for a "before".
