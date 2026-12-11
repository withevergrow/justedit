# Panels, sheets and tabs: the state machine

How the studio decides what is open, and why the page can never say something else. Read this before touching
`openPanel`, `closePanel`, `renderPanel`, the phone sheet (`LE.motion.sheet`, `LE.motion.grab`) or the deferred
loader (`le-load.js`).

Code: `assets/js/le-studio.js` ("The panel state machine"), `assets/js/le-motion.js` (sheet and grab),
`assets/js/le-load.js` (deferred tools). Tests: `tests/panel-machine.test.js`, `tests/lib/panel-walk.js`.

## What went wrong (December 2026, a real iPhone)

Moving from Remove background to Background and then Gradient left the old tab highlighted and the new tool
out of reach.

Cause, proven in Playwright WebKit and in a 20 line page: `--sheet-h` is a registered custom property
(`@property`, `inherits: false`) and the panel and the canvas area took it from the root with
`--sheet-h: inherit`. WebKit does not restyle a child that inherits a registered property this way when the
parent's value changes. Chromium does. So on an iPhone the sheet kept the height of the size it had before:
after a touch on the photo (peek, 210 px) every later panel was drawn in a 210 px sheet while the page kept
370 px of room for it. The new tool was below the fold, the header still said the old name.

Rule that came out of it: **a value an element animates or sizes itself by is written on that element.**
`LE.motion.sheet` takes `readers` and writes `--sheet-h` on the root, the panel and every reader. Never hand a
registered property down with `inherit`.

The walk found five more faults on the old code, each fixed and each with a test:

1. A pointerup lost on the grip left the sheet marked as dragged, with an inline transform, and no later drag worked.
2. A tool whose file never answered kept every later tool on "Opening..." (one chain, no time limit).
3. After a drag from the sheet's content the next tap within 400 ms was swallowed.
4. A canvas pick opens Edit 200 ms later; a tab tapped in between was replaced by it.
5. A switch between two panels of the same sheet size held the canvas for 1.5 s (no motion, so no rest was reported).

## The state

One state, in `S`: `S.panel` (id or null), `S.panelOpts`, and on a phone `S.sheet` (`peek`, `half`, `full`).
Everything else is derived from it by `panelSync()` and the sheet driver:

| On the page | Derived from |
| --- | --- |
| `data-panel`, `data-home`, `has-panel` on `#sx` | `S.panel` |
| `aria-pressed` on every `[data-panel-btn]` (rail, tabs, More) | `S.panel` through `homeOf()` |
| `#sx-panel[hidden]` | `S.panel` (hidden only once a closing motion is over) |
| `sheet-open`, `data-sheet` on `#sx` (phone) | `S.panel`, `S.sheet` |
| `--sheet-h` on root, panel and canvas area | the snap of `S.sheet`, written at rest |
| `data-built` on the panel body | the panel whose contents are drawn |

Modules do not write `S.panel`. A panel that is really another panel on a certain page (Adjust is Edit photo on
its Adjust page) declares `alias(opts) -> [id, opts]` on its spec; `openPanel` resolves it before anything is drawn.

## The transition

`openPanel(id, opts)` and `closePanel()` are the only ways in. Each one:

1. takes a new generation, `gen = pmBegin()` (a counter; the newest request is the only live one);
2. runs the leaving panel's `close()` inside `guard()` (a panel that throws cannot stop the next one);
3. sets the state, calls `panelSync()`, draws, and moves the sheet;
4. arms the watchdog.

Rules:

- **The newest request wins.** Anything that comes back later (a hook, a deferred file, a closing motion's end,
  the 200 ms auto panel after a canvas pick) compares its `gen` with `PM.gen` and returns if they differ.
  `LEStudio.panels.live(gen)` is the same test for modules.
- **Opening never waits for closing.** The sheet driver retargets a running motion; a slide-out that ends after a
  newer open does nothing (`hidePanelFrame(gen)`).
- **No motion is waited for on its event alone.** Every `transitionend` has a timer beside it (the motion's length
  plus 120 ms in `le-motion.js`, 900 ms beside a closing sheet).
- **No bare busy flag.** Every step that can throw runs in `guard(what, fn)`: the error is counted and logged, the
  transition goes on.
- **A failure is shown inside the panel that failed**, under that panel's own header, in plain words with a
  labelled Try again button: "This did not open" (the panel threw) or the loader's own message (its file did not
  arrive). The panel before it is never left on screen under the new name.
- **A long job does not block the menus.** Background removal runs in a worker and is not modal: any panel opens
  beside it.

## Invariants

`LEStudio.panels.check(rest)` returns what on the page disagrees with the state, as plain sentences. An empty list
is a sound page. Always:

1. `data-panel` and `has-panel` say what `S.panel` says.
2. Exactly the buttons of the open panel (and its home tab, or More for a panel without a tab) are highlighted;
   with nothing open, none is.
3. An open panel's frame is not hidden, its contents are its own (`data-built`) and not empty.
4. On a phone the sheet is marked open if and only if a panel is open, and `data-sheet` equals `S.sheet`.

At rest (no finger on the sheet, no motion running) also:

5. Nothing is left from a motion: no `sheet-drag`, `is-scrubbing`, `is-closing`, `le-moving`, inline transform or
   `will-change` on the sheet; the canvas is not held; no closing panel is pending.
6. The room kept for the sheet is the same on root, panel and canvas area; it is the snap's height for half and
   full, and the sheet shows exactly that many pixels (3 px tolerance). With nothing open it is 0.
7. On a wide screen no sheet class is set.

The walk checks the same from outside, plus: the tabs can be touched (`elementFromPoint`), nothing is `inert` or
`pointer-events: none` that should not be, no pointer is held (`S.pointer`, `S.scrub`).

Timing: a request is at rest within 600 ms of main-thread time (340 ms of motion at most, 120 ms of timer). The
machine records it per request in `LEStudio.panels.state().times`.

## The watchdog

`PM_REST` (760 ms) after every request, drag, resize, turn, return from another app or from the back-forward
cache, `panelSettle()` runs `panelCheck(true)`. If the list is not empty, `panelRepair()` puts the page right
without motion (sync, redraw if the contents are not the panel's, jump the sheet to its snap, release the canvas),
counts it in `PM.repairs` and warns on the console. While a finger moves the sheet it waits.

A repair is a bug that was caught, not normal work. The fault-free walk asserts `repairs === 0`.

## Lost touches

Phones lose a pointerup now and then: the pressed node was drawn again, the app was switched away, a system
gesture took the touch. Nothing that a press switches on may depend on its own end only.

- `LE.motion.grab`: a drag ends as cancelled when a new first finger goes down, when the last finger has left
  (`touchend` with no touches), when the page is hidden or loses focus, or after 4 s without a move.
- `le-studio.js` `lostTouch(on, end, own)`: the same three signals end the slider shrink and the canvas pointer.
- The click a drag eats is only the click of that same gesture: the next pointerdown clears it.

## Deferred tools

`le-load.js`: one script tag per module, ever. Two limits (`LE_LOAD_TIMEOUT_MS`, 20 s): one on a module's own turn
in the chain, so a file that never answers lets the next one go, and one on the whole wait. After the limit the
panel shows the loader's message with Try again. A file that arrives late still runs once and the open panel draws
itself.

## The words about a slow tool

`.le-fb-note` takes no touches (only its button does), so wherever it sits it can never take a tap meant for a
tab or a tile (`le-feedback.css`).

## The canvas beside the panels

- With a half sheet open the canvas keeps 40 % of the screen's height (`halfSnap`, le-studio.js). Nothing else is laid over
  or between: the cut-out strip shows only with no sheet open (studio.css).
- Opening a panel ends cropping (and, on a phone, editing the page's background photo). So does a tap on the canvas beside
  the photo or on a thing lying over it. Any mode that takes the canvas's touches needs such ways out: a mode with a single
  Done button looks like a dead canvas.
- A class or attribute on the studio root, the panel or the body that changes when a panel opens must not reach a rule that
  ends in `*`, a rule starting at `[data-panel]` with a wide right side, or an inherited custom property: each such
  change restyles every element of the page. (`tests/studio-walk.test.js` holds the ones found.)
- `tests/lib/studio-walk.js` walks canvas, panels, undo and modes together and asks after every step whether the canvas
  answers: `node tests/qa/studio-walk.js --browser webkit --size 375x667 --steps 200`.

## Menus under a finger (December 2026, the owner's iPhone)

Earlier fixes were proven by scripts that read the page's state. These rules are proven by a finger and by pictures
(`tests/lib/studio-menu-crawl.js`), for everything that opens: a panel, a page inside it, a popover, a dialog, a full-screen editor.

- **Opening starts at the top, at a useful height.** A panel opened from a tab, from a tile, or closed and opened again starts
  at its top. A place in a list is kept only for a redraw and for Back to the panel one came from (`S.cameBack`,
  `S.freshAt` in `openPanel`; Elements reads it). A panel's old id must not carry a sheet size of its own
  (`SHEET_PREF`): Adjust, Filters and Looks opened as a 96 px strip until their file had arrived.
- **A drag up or down anywhere on the content scrolls it, or lifts the sheet below full.** Also when the finger comes down on
  a slider, a card, a picture, a button or a chip row. Sliders take sideways drags (`touch-action: pan-y` on every range);
  a value a scroll changed on its way is put back (le-studio.js, on `pointercancel`). Only a real handle may have
  `touch-action: none`. A pull up of a thumb's reach (96 px), fast or slow, is a pull to full (`LE.motion.grab`).
- **A square you drag in (the colour square, the focal picture) has its knob as the handle.** Under a finger the knob
  drags any way (`touch-action: none` on it, a 44 px touch); the square takes a tap and a sideways drag, and an up or
  down drag on it scrolls (`touch-action: pan-y`; nothing is set until the finger has gone sideways or lifted, and a
  cancelled touch changes nothing). A mouse or a pen drags anywhere as before. The map and the words of Text behind
  subject are things one moves, so they keep the drag.
- **A field focused in the sheet lifts it to full**, above the keyboard. A box that is a sheet on a phone lets its card
  scroll: no height of its own on the body (the stock photo box left a dead strip under its list).
- **No field under 16 px on a phone**: iOS zooms the page for those and leaves it zoomed (studio.css, the last block).
- **Back closes the top thing** (le-studio.js "Back closes what is open"): one history entry is kept while something is
  open; Back closes as Escape does and stays in the studio; closed another way, the entry is taken back. A new full-screen
  box needs Escape or a Close button the studio can find, nothing more.
- **Nothing is left behind**: no help card after its dialog (le-panelux.js), no scrolled page under the keyboard (`pageHome`).
- Heights that must fit the screen use `dvh` after the `vh` fallback: Safari's `100vh` is taller than what its bars leave.

`node tests/qa/studio-menu-crawl.js` finds every surface by tapping (and with `--from deep` opens every panel, tool name and
app from the code's own lists), and for each: a screenshot (whole, opaque, on top, with its Close), a real finger dragged up
from a 3 x 3 grid and from each slider, picture, button and chip row, to the end of the list and back, a field typed in with
300 px of the screen taken away, every way out (Escape, Close, outside, a pull down, Back), five fast reopens, another tab
tapped over it, the phone turned. `--replay found.json` visits the same surfaces at another size, in the dark or in WebKit
(there the finger's part is read from the styles and the list is moved by the wheel: Playwright's WebKit has no touch drag).
Contact sheets of the screenshots are written for a person to look at. `node tests/run.js studio-menus` is the short version.

## Testing

`node tests/run.js panel-machine` runs:

- seeded random walks (phone with faults, phone without faults and zero repairs, desktop);
- one test per guarantee above;
- the owner's path and a walk in WebKit (the iPhone engine), when Playwright WebKit is installed. They print
  `skip:` where it is not. **The WebKit cases are the ones that catch the December 2026 fault**: Chromium does not
  have it.

`tests/lib/panel-walk.js` `run(page, { seed, steps, faults })` is the model test: weighted random actions (tap a
tab, More, open, three opens in a burst, close, reopen during the slide-out, drag the grip or the content with a
normal, cancelled or lost end, resize the sheet, pick on the canvas, back, turn the phone, leave and return, type,
block the main thread, make a tool's file slow, fail or hang, drop every `transitionend`), with the invariants
checked after each step. A failure prints the seed, the step and the five steps before it; the same seed replays it.

What it cannot show: Playwright WebKit on Windows has no worker OffscreenCanvas, so the removal run itself is
tested in Chromium only; real iOS memory pressure and Safari's toolbar resize are not reproduced. Check those on a
device.

## Adding a photo, and the menus that list photos

A photo added to an open design is always a new picture on top (`addFiles`, `placeImage` in `le-studio.js`): up to 70% of
the page, centred, selected, one undo step, "Photo added" with Undo. It goes into a picture only where `ctx.frameTarget()`
says so: an empty slot, a photo in a shape, a collage or grid cell, and never one that covers the page
(`ctx.coversPage`). A template's page-filling photo is a photo slot, so "has a slot" alone must never mean "replace it".

Every change to this device's photos is the window event `le-photos`: `{ id }` from `LE.project.putAsset` (any route),
`{ removed }` from `LE.project.gc`, `{ waiting }` while a photo is read (`ctx.adding()` lists those: the shimmer tiles),
`{ look }` when the tab is looked at again. A menu that lists photos listens and changes its own tiles in place; nothing
calls `renderPanel` for it. While such a menu is open on a phone, adding a photo leaves the sheet at half (not its peek),
so the new tile is in view.
Tests: `tests/photo-add.test.js`.
