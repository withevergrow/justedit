# Feedback: pressed, waiting, done, failed

Owner, 11 December 2026: on slow devices it can look as if nothing is happening, and that is where people leave. One
small shared system answers every press on every page: `assets/js/le-feedback.js` (`LE.fb`) and
`assets/css/le-feedback.css`. `app.js` asks for both after the first paint (or at the first touch or key, if sooner),
never as tags, so no page waits for them.

## What a person sees

| Moment | What happens | Where |
|---|---|---|
| Press | The control gives a little (scale 0.97; wide cards and rows 0.985) in the same frame, by CSS `:active` alone. Controls that already press by `transform` keep their own amount. On a phone sheet it dims instead (a control that changes size under the finger can lose the next tap). | stylesheet |
| Waiting | If the work is not finished, the control itself shows it within 150 ms: a soft veil and a moving bar in the control's own ink colour, laid over it. Its size and label stay. It is `aria-busy`, and a second press does not start the work again. | script |
| After 1 s | One plain sentence next to the control: what is happening ("Downloading collage…", "Reading your file…", "Preparing your file…", "Opening the page…"), or real progress when the feature gives it ("3 of 12"). | script |
| After 8 s | A calmer line ("Still working. A slow connection or an older phone takes longer.") and **Stop** when the job can be stopped (page changes can; a feature passes `stop`). | script |
| Done | A tick over the control's icon (or on its corner) for about 900 ms; a copy says "Copied" in the label; a short vibration on Android. A new layer on the studio page gets a ring for a moment. | script |
| Failed | The control comes back, a red wash and one shake, plain words and **Try again**. | script |

Typing, sliders, canvas moves, undo and keyboard shortcuts get nothing added: only pointer presses on controls are
watched, and a press that finishes at once never shows a wait.

## How it works

- **The overlay is laid at pointerdown, its fade held back 150 ms.** The veil and the bar move by `opacity` and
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

## For features

```js
LE.fb.busy(el, promise, { label: 'Making your photos smaller', stop: fn, message: 'Plain words if it fails', retry: fn });
LE.fb.run(el, fn, opts);            // busy at once, one frame painted, then fn (a heavy job on the page's thread)
LE.fb.track(promise, el);           // the same without options; without el, the control that was just pressed
LE.fb.progress(el, 0.25, '3 of 12'); // real progress only; null for unknown; el null: the control last pressed
LE.fb.ok(el, 'Saved');  LE.fb.fail(el, 'That file could not be read.', retryFn);
LE.fb.stale(previewEl, promise);    // the old picture stays, dimmed under a sweep, until the new one is ready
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
- `node tests/run.js feedback` is the fast version and the behaviour tests.
