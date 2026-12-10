# Vector shapes (`LE.vector`)

Three features that draw, combine and trace outlines, all built on one layer format: a shape layer whose outline is an SVG path. Pen tool and Edit points (draw and reshape), Combine shapes (Unite, Subtract, Intersect, Exclude) and Trace to vector (a photo becomes one shape per colour). The shared geometry is `LE.vector`.

## Where people find them

- **Pen tool**: the "Draw a shape with the pen" row in the Draw panel (under the pen and shape strips), the command "Draw a shape with the pen" in the command palette (Ctrl+K), and `?tool=pen`. All run the command `penStart`; running it again while the pen is up puts the pen down.
- **Edit points**: the labelled "Edit points" button on the toolbar of a selected shape (first for a vector shape, after the shape's own controls for any other shape with an outline), a double-click on a vector shape, and the command `editPoints`.
- **Turn into a vector shape**: the command `toVector` (no editor opens).
- **Combine shapes**: a labelled "Combine" button on the toolbar when two or more things are selected, which opens a menu of the four operations; the same four are in the right-click menu. Commands `combine:menu`, `combine:unite`, `combine:subtract`, `combine:intersect`, `combine:exclude`.
- **Trace to vector**: a "Trace" button on the toolbar of a selected photo, the Apps row "Trace to vector" (under "For this photo"), the command "Trace a photo to shapes…", and `?tool=trace`. The panel id is `trace`.

`?tool=pen` and `?tool=trace` run the command only when its module is registered (`openTool` in `le-studio.js`); otherwise nothing happens.

## The layer format

A vector shape is an ordinary shape layer, so it moves, resizes, rotates, takes any fill and stroke, saves and exports. Drawn by `assets/js/le-objects.js` (shape id `vector`, even-odd fill rule). A design that has one needs none of the vector modules to open or export.

```json
{ "type": "shape", "shape": "vector", "x": 120, "y": 80, "w": 200, "h": 160,
  "params": { "d": "M0 160C0 60 80 0 200 0L200 160Z", "vw": 200, "vh": 160 },
  "fill": { "type": "solid", "color": "#7457F0" } }
```

| Key | Meaning |
|---|---|
| `params.d` | An SVG path (commands `M L H V C S Q T A Z`, absolute or relative). Its box is 0..`vw` by 0..`vh`. Holes are even-odd. The drawer refuses a `d` longer than 600,000 characters or with any character outside the path alphabet, and draws the layer's box instead. |
| `params.vw`, `params.vh` | The box `d` is written in. The layer draws it scaled to its own `w` by `h`. When missing or not above 0 they default to `w` and `h`. |
| `params.nodes`, `params.open` | Expert mode's pen (`assets/js/expert/tools/vector.js`) instead of `d`: points `[{ x, y, ix, iy, ox, oy }]` in fractions of the layer box, handles relative to the point; `open: true` for a line that does not close. |
| `params.polys` | Expert mode's combined shapes and outlined text instead of `d`: loops `[[x, y, x, y, ...], ...]` in fractions of the layer box. |

The studio writes `d` as absolute `M L C Z` with 2 decimals. The design reader accepts the `vector` shape id without the unknown-shape warning (`le-design.js`). Every file, link and agent edit goes through `LE.project.validate` (`vectorOutline` in `le-project.js`), which copies `d`, `nodes`, `polys` and `open` field by field: path letters and numbers only, up to 600,000 characters or 50,000 points. A shape left with no outline is drawn as a plain box, and the person (or `justedit check`) is told. A new kind of outline must be added there, or it is lost the first time a design is saved to a file. See "Vector shapes" in `docs/FORMAT-DESIGN.md`.

## Working form

`LE.vector` works on a list of paths, each a list of anchors:

```js
paths = [ { closed: true, pts: [ { x, y, hi: [x, y] | null, ho: [x, y] | null }, ... ] } ]
```

`hi` is the handle shaping the curve arriving at the anchor, `ho` the one leaving it (both absolute). `null` means that side is straight. A segment a to b is a line when `a.ho` and `b.hi` are both null, else a cubic (a missing handle sits on its anchor). A closed path also has the segment last to first.

## `LE.vector` API (`assets/js/le-vector.js`)

| Function | Does |
|---|---|
| `clean(d)` | The path text if it is safe to draw, else `''` (non-string, empty, over `MAX_D`, no path command, or a character outside the path alphabet). |
| `parse(d)` | Path text to paths. Reads `M L H V C S Q T A Z`, absolute or relative; arcs become cubics. |
| `toD(paths, places)` | Paths to path text: absolute `M L C Z`, 2 decimals unless `places` is given. |
| `copy(paths)`, `map(paths, fn)` | Deep copy; `fn(x, y)` returns `[x, y]`, applied to every anchor and handle. |
| `bounds(paths)` | Exact box `{ x, y, w, h }` (curve extremes, not handles), or null when empty. |
| `flatten(paths, tol)` | Polylines `[{ closed, pts: [[x, y], ...] }]` within `tol` (default 0.25) of the curves. |
| `simplify(pts, eps, closed)` | Fewer points on a polyline (Ramer-Douglas-Peucker). |
| `area(pts)` | Signed area of a polygon `[[x, y], ...]`. |
| `fit(pts, { closed, tolerance, corner, window })` | Polyline to one path of smooth cubics (Schneider's fit). `tolerance`: most a curve may stray (default 1). `corner`: a turn sharper than this many degrees stays a corner (default 55). `window`: how far along the line a turn is measured (default 3 x tolerance). |
| `isVector(layer)` | Is it a vector shape layer? |
| `local(layer)` | The outline in the layer's own box (0..w, 0..h): vector shapes, every library shape, and the box (or rounded box, or mask shape) of a photo. Null for the rest. |
| `ofLayer(layer)` | The same outline in page coordinates (size, flips and rotation applied). |
| `toLayer(paths, { rotation, places })` | Page-coordinate paths to `{ type, shape, x, y, w, h, rotation, flipX, flipY, params }` for `scene.add` or `scene.update`. The box hugs the path (a hairline gets a 1 px box). Null when the paths are empty or the path text would pass `MAX_D`. |
| `toPage(layer)`, `toLocal(layer)` | Returns `fn(x, y)` mapping layer-local to page coordinates and back (flips, then rotation about the box centre; the same mapping as the scene). |
| `MAX_D` | 600000, the longest path text a layer may hold. |
| `boolean(op, shapes, opts)` | Added by `le-vector-bool.js`; see Combine. |

Nothing in `le-vector.js` is stored or fetched.

## Pen tool and Edit points (`assets/js/le-studio-pen.js`, `assets/css/studio-pen.css`)

Both tools share one overlay over the canvas (it does its own hit testing, nearest first, with a 22 px reach on touch against 9 px for a mouse points and handles, and 16 against 6 for the outline) and one labelled bar on the stage. A polite live region announces each step. Scene tools are `vpen` and `vpts`. Space-drag and the middle button still pan.

### Pen (`penStart`)

| Gesture or key | Does |
|---|---|
| Click | Adds a corner point. |
| Press and drag | Pulls out a curve (the handles mirror). Alt moves only the leaving handle. Shift snaps to 15 degrees. |
| Click the first point | Closes the shape. Needs at least three points, or two with handles; otherwise it says "Add one more point before closing the shape." |
| Enter, or a double-click | Finishes an open line. |
| Backspace, Delete or Ctrl+Z | Removes the last point. |
| Esc | Finishes what is drawn; a second Esc puts the pen down. |

Bar buttons: Undo point, Close shape, Done. Nothing is in the document until the path is finished, so one path is one undo step. A closed shape is added as "Drawn shape" with fill `#7457F0` (the studio's new-shape fill). An open line is added as "Drawn line" with no fill and a round-capped stroke, using the Draw panel's line width (default 6, scaled to the page) and its colour (default `#17131F`). While the pen stays up, the new shape is not selected, so the next click draws and no panel opens. Points closer than 0.05 px to the last one, with no handles, are dropped. Leaving the page drops a half-drawn path.

### Edit points (`editPoints`)

Shows every anchor of the selected shape and the handles of the selected anchors.

| Gesture or key | Does |
|---|---|
| Drag a point or a handle | Moves it. |
| Click the outline | Adds a point there (and starts dragging it). |
| Double-click a point | Switches it between corner and smooth. |
| Click, Shift+click | Selects a point; Shift adds to or removes from the selection. |
| Drag on empty space | Selects several points. |
| Delete or Backspace | Deletes the selected points. |
| Arrow keys | Nudge the selection 1 px; Shift moves 10 px. |
| Ctrl+A | Selects all points. |
| Tab | Moves between points (each point is a button with a label). |
| Esc | Leaves Edit points. |

Bar buttons: Corner, Smooth, Delete point, Open path (it reads Close path when the target is open), Done. Every drag or action is one undo step, and the layer box always hugs the outline (`LE.vector.toLayer`). A path with fewer than two points after a delete is removed; if nothing is left the layer is removed, with a message that Undo brings it back. A closed path needs three points (or handles), else "A closed shape needs three points. Click the outline to add one."

A library shape (rectangle, star, blob and so on) is first turned into a vector shape in place. That step joins the first edit in history and is taken back when nothing was edited. Offered only for shape layers that are not locked, not a redaction, not a `glyph` or `pathline`, and (for library shapes) that have a fill outline (not stroke-only). `toVector` does the same conversion without opening the editor, for several selected shapes at once.

Messages (toasts): "Select one shape to edit its points.", "This layer has no points to edit. Shapes and things drawn with the pen do.", "Unlock this layer to edit its points.", "This shape has no points to edit.", "This shape has too many points to edit by hand.", "This shape could not be turned into points."

Public: `window.LEStudioPen` with `start`, `edit`, `stop`, `state()` (returns `{ mode: 'pen' | 'pts' | null, points, id, selected }`), and the tool ids `PEN` and `PTS`.

## Combine shapes

### Engine (`LE.vector.boolean`, `assets/js/le-vector-bool.js`)

`LE.vector.boolean(op, shapes, opts)` returns paths. No DOM, no library: it runs the same in a page, a worker or Node.

| Argument | Meaning |
|---|---|
| `op` | `'unite'`, `'subtract'`, `'intersect'` or `'exclude'`. |
| `shapes` | `[paths, paths, ...]`, bottom to top, in page coordinates. Each is one filled region. An open path counts as closed by a straight side. Subtract removes every later shape from the first; intersect keeps what all share; exclude keeps what an odd number of shapes cover. |
| `opts.rules` | Per shape, `'evenodd'` (default) or `'nonzero'`. |
| `opts.tolerance` | How closely curves are followed while finding crossings. Default `min(0.1, size / 8000)` (a tenth of a pixel at most, finer for small shapes). |
| `opts.maxEdges` | Piece budget. Default 12000; clamped to 64..60000. |
| `opts.stats` | An object to fill in (it sets `coarse` when the budget forced a rougher follow). |

Returns closed paths ready for `toLayer` (holes are their own loops, wound the other way), or `[]` when nothing is left. `LE.vector.boolean.area(paths, tol)` gives the area of a result.

How it works, in short: every side is cut into short pieces that remember their original side and position; points snap to a fine whole-number grid (shapes' size / 2^22) so "on this line" is exact; pieces are split wherever they cross, touch or overlap (up to 10 passes); equal pieces merge; each piece is kept only when "is this in the result?" differs between its two sides; kept pieces chain into closed loops, touching loops are cut into simple ones, and slivers thinner than the tolerance go; each loop is written back as anchors, using the exact original sub-curve for a run of pieces from one side. A huge input is followed more coarsely (and, past the piece budget, simplified and refitted) rather than freezing the page.

### Studio side (`assets/js/le-studio-combine.js`, `assets/css/studio-combine.css`)

The toolbar Combine button opens a menu of four options, each with a picture, a name and one plain line:

| Option | Line | Effect |
|---|---|---|
| Unite | Merge into one shape | Everything covered by any shape. |
| Subtract | Cut the top shapes out of the bottom one | Bottom shape minus all the others. |
| Intersect | Keep only where they overlap | Only what all share. |
| Exclude | Remove where they overlap | What an odd number of shapes cover. |

Pointing at an option (or moving to it with the keyboard) shows the result on the canvas: no undo step, nothing saved, and it goes back when the pointer leaves or the menu closes (also on Esc, Ctrl, Tab, a pointer press elsewhere, window blur, page hide). An autosave that is due is written first, from the real design.

Applying replaces the shapes with ONE vector shape named "Combined shape", placed where the bottom one was in the stack, with the bottom one's fill, border, opacity, blend, shadow and group. It is selected and is one undo step; a message with Undo confirms it. If the shapes were turned by the same angle, the new shape keeps that angle, otherwise 0.

What takes part: shape layers with an outline (rectangles, ellipses, stars, every library shape, vector shapes). Fill rule is even-odd for vector shapes and for library shapes that declare it, else non-zero.

What is left out, and counted in the message:

| Left out | Why |
|---|---|
| Text, photos, graphics (`svg`), drawings (`path`), adjustments, hidden areas (redactions), letters (`glyph`), lines (`pathline` and stroke-only shapes) | Only shapes have a filled outline. Photos in particular are left out on purpose: a photo would be replaced by a plain shape, which reads as the photo being deleted. Cropping a photo to a shape is what frames and masks are for. |
| Groups | Ungroup first to combine what is inside. |
| Locked shapes, hidden shapes | Left as they are. |

Messages: "Combined N shapes into one." plus the left-out note (for example "1 text was left out: only shapes can be combined."), and "N shapes have no outline to combine and stayed." for shapes whose outline could not be read. With fewer than two shapes the button looks unavailable and says why when pressed ("Combine needs two or more shapes..."). When nothing would be left, nothing changes and the message says so (one for each operation: nothing to combine; the top shapes cover the bottom one completely; the shapes do not overlap; the shapes cover each other exactly). An engine error reads "These shapes could not be combined. Nothing was changed."; a result whose path text would pass `MAX_D` reads "The combined shape has too much detail to keep as one shape. Nothing was changed."

Public: `window.LEStudioCombine { ops, plan(), apply(op), preview(op), endPreview() }`.

## Trace to vector

### Engine (`LE.trace`, `assets/js/le-trace.js`)

Turns the pixels of a logo, sketch or photo into filled vector shapes, one layer per colour, in the anchor form of `le-vector.js`. No DOM: it takes an `ImageData` (or any `{ width, height, data }`). Nothing is fetched or stored.

| Function | Does |
|---|---|
| `run(image, options, onProgress)` | Promise of `{ width, height, layers: [{ color, paths, area, points }], stats }`, layers bottom to top, coordinates in input pixels. `stats` holds `shapes, points, ms, colors, background, threshold, tolerance, reduced, work, worker, steps`. A newer run supersedes an older one: the older promise rejects with code `cancelled`. Other codes: `small` (under 16 px on the long side or under 4 px on the short side) and `empty` (all transparent, or nothing left once the background colour is gone; `error.reason` is `transparent` or `background`). `onProgress(fraction, stage)` is called a few times per run. Treat the image as read-only: its pixels are kept (by identity) so that changing an option re-runs only the steps that depend on it. |
| `cancel()` | Stops the current run. |
| `presets()` | `[{ id, name, desc, options }]`. |
| `options(o)` | The options as the tracer will use them (defaults filled in, values clamped). |
| `toSvg(result, { decimals })` | A standalone SVG, one even-odd `<path>` per layer. |
| `toD(layer, decimals)` | The path text of one layer. |

Presets:

| Id | Name | For | Settings |
|---|---|---|---|
| `logo` | Logo | Flat colours and crisp edges | color, 6 colours, detail 60, smoothness 40, corners 75, remove background, noise 1, merge 0.05 |
| `bw` | Black and white | Line art, sketches and signatures | bw, threshold from the picture, detail 60, smoothness 40, corners 75, remove background, noise 1 |
| `illustration` | Illustration | Drawings and cartoons with more colours | color, 12 colours, detail 70, smoothness 40, corners 65, noise 1, merge 0.03 |
| `poster` | Photo poster | A photo as bold flat shapes | color, 10 colours, detail 35, smoothness 60, corners 40, noise 3, merge 0.015 |

Options (all optional; defaults in brackets):

| Option | Range | Meaning |
|---|---|---|
| `mode` | `color`, `bw` | Colours, or black and white by a brightness threshold [`color`]. |
| `colors` | 2..24 | The most colours to keep; fewer come out when the picture has fewer [8]. |
| `threshold` | null, 1..254 | bw: brightness under this is ink; null picks it from the picture (Otsu, then centred) [null]. |
| `detail` | 0..100 | Higher keeps smaller specks and thinner bits; it sets the smallest region kept [60]. |
| `smoothness` | 0..100 | How far a curve may stray from the pixel edge (fit tolerance, 0.5 to 3 px of the working size) [40]. |
| `corners` | 0..100 | Higher keeps more turns as sharp corners (corner angle 110 degrees down to 30) [75]. |
| `removeBackground` | bool | Drops the colour that fills most of the border, so a logo on white has no white box [false]. |
| `maxSize` | 64..2400 | Long edge of the working picture; bigger inputs are averaged down [1200]. |
| `alphaThreshold` | 1..255 | Pixels more transparent than this stay empty [128]. |
| `noise` | 0..3 | Passes of the edge-keeping smoothing that takes JPEG noise off flat areas [1]. |
| `merge` | 0..0.2 | Colours closer than this (OKLab distance) count as one [0.03]. |
| `maxPoints` | 200..200000 | Total anchors allowed [40000]. |

### The seam strategy

Independent curve fits of two neighbouring colours would open a gap. Instead the shapes stack with a small underlap. Colours are ordered largest area first (the bottom). Each colour's shape is its own region plus a strip 2 px wide that reaches under every neighbour stacked above it, except within a pixel of a colour below it or of empty space. So where two colours meet, the upper shape's edge is the only visible edge and the lower one ends hidden underneath: no gap can open and no hairline of the page shows between shapes drawn with anti-aliasing. Whatever the order, the top-most shape at any pixel is that pixel's own colour. Shapes that sit side by side keep their true area (a full "everything above is filled in" stack would not, and would show lower colours as fringes along shared edges).

### The other steps, in order

1. Working size: large pictures are box-averaged down (premultiplied, so transparent edges do not darken); pictures under 300 px are enlarged 2 to 4 times with bilinear filtering so the soft edge pixels place the outline between pixels.
2. Clean up: a 3 x 3 sigma filter, then soft edge pixels between two colours snap to the nearer one.
3. Colours: a 6-bit-per-channel histogram cut in OKLab by variance, refined by five k-means passes, near-identical colours merged. Deterministic, no random seeds. Black and white uses a threshold instead.
4. Specks: 8-connected regions smaller than the detail size join the neighbour they touch most. The background colour, if asked, becomes empty.
5. Seams, as above.
6. Outlines: each shape's boundary is walked along pixel edges, giving outer loops and hole loops for one even-odd path.
7. Curves: the staircase is removed by taking the midpoint of every pixel edge, then the loop goes through `LE.vector.fit`; straight sides become lines, sharp turns stay corners, the rest become cubics.
8. Budgets: if the result has more than `maxPoints` anchors, or one layer's path text would pass 80% of `LE.vector.MAX_D`, the fit runs again with a looser tolerance and the smallest loops are dropped, at most 6 rounds (`stats.reduced` counts them).

### Worker

`le-trace.js` is its own worker script: `run` starts a Worker from the same file (it loads `le-vector.js` beside itself) and keeps one picture in it between runs. If workers are not available, or the worker cannot start, it runs in time slices on the page so the page stays responsive. A newer run or `cancel()` ends the one in progress at its next pause. `LE.trace._usesWorker()` and `_busy()` report the state, for tests.

### Studio panel (`assets/js/le-studio-trace.js`, `assets/css/studio-trace.css`)

The panel `trace` has a live preview with Compare with photo, the four presets, Colours (or Black level), Detail, Smoothness, Corners, "Remove background colour", the colours found (tap one to change it), Keep or Replace the photo, then "Add as shapes" and "Download SVG". While a slider moves, the preview is traced from a copy of the photo at 420 px on the long side; letting go traces the full one at 1200 px (`maxSize` is set to match). The traced pixels are the photo's visible pixels (its crop).

Add as shapes adds one vector layer per colour, placed exactly over the photo (its size, rotation and opacity), named "Traced <photo name>, colour N", filled with that colour (or the colour the person picked), as one group, selected, in one undo step. With Replace the photo is removed. Path text is written with 2 decimals, falling back to 1 then 0 if it is too long; a colour layer that still does not fit is skipped.

What Trace ignores: the toolbar button is offered only for a photo layer (`type: image`) that is not a map (`geomap`) or a redaction (`redact`); the panel needs an image with pixels in memory. Pixels more transparent than `alphaThreshold` are empty. Colours beyond the colour limit are merged into the nearest ones, and specks below the detail size are absorbed. The photo's own effects (filters, adjustments) are not part of the traced pixels, only its crop.

Messages: "This photo is too small to trace. Pick one at least 16 pixels wide.", "Nothing is left once the background colour is removed. Turn off "Remove background colour" or choose more colours.", "There is nothing to trace: this photo is fully see-through.", "The trace is not ready yet. Try again in a moment.", "That photo changed in the meantime. Select it again to trace it.", "There were no shapes to add. Try other settings.", and "Added N shapes over the photo." / "in place of the photo." with Undo.

## Loading

Every module is deferred (`le-studio-lazy.js`, "Vector shapes" block) and never warmed; the first load of the studio carries none of them.

| Module id | File | Loads on |
|---|---|---|
| `vector` | `le-vector.js` | A dependency of all the others. |
| `pen` | `le-studio-pen.js` + `studio-pen.css` | The commands `penStart`, `editPoints`, `toVector` (the Draw panel row, Ctrl+K, `?tool=pen`, the Edit points button, a double-click on a vector shape). Needs `vector`. It redraws the toolbar after loading (`retool`). |
| `vectorbool` | `le-vector-bool.js` | A dependency of `combine`. Needs `vector`. |
| `combine` | `le-studio-combine.js` + `studio-combine.css` | Selecting two or more things (the `select` hook), or the command `combine`. Needs `vector`, `vectorbool`. It redraws the toolbar after loading. |
| `tracelib` | `le-trace.js` | A dependency of `trace` (also the worker script). Needs `vector`. |
| `trace` | `le-studio-trace.js` + `studio-trace.css` | The panel `trace` (Apps row, `?tool=trace`) or the command `trace` (the Trace button, Ctrl+K). Needs `vector`, `tracelib`. |

The "Edit points" and "Trace" toolbar buttons are drawn from `le-studio-lazy.js` (`toolbar-add` hooks), so selecting a shape or photo loads nothing until the button is pressed. The "Draw a shape with the pen" and "Trace a photo to shapes…" palette entries appear when the command is registered.

## Files and tests

| File | Role |
|---|---|
| `assets/js/le-vector.js` | Shared geometry (`LE.vector`) |
| `assets/js/le-studio-pen.js`, `assets/css/studio-pen.css` | Pen tool and Edit points (prefix `sxv-`) |
| `assets/js/le-vector-bool.js` | Boolean engine (`LE.vector.boolean`) |
| `assets/js/le-studio-combine.js`, `assets/css/studio-combine.css` | Combine menu, preview and apply (prefix `sxc-`) |
| `assets/js/le-trace.js` | Trace engine and its worker |
| `assets/js/le-studio-trace.js`, `assets/css/studio-trace.css` | Trace panel (prefix `trc-`) |
| `assets/js/le-objects.js` | Draws the `vector` shape |
| `assets/js/le-studio-lazy.js` | Module entries, toolbar buttons, double-click to edit |
| `assets/js/le-studio.js` | Palette entries, `?tool=pen` and `?tool=trace` |
| `tests/vector-files.test.js` | Outlines keep through files, links and agent edits; hostile files |
| `tests/vector-pen.test.js` | The pen tool and Edit points |
| `tests/vector-combine.test.js` | Combine: the engine and the menu |
| `tests/vector-trace.test.js` | Trace (named here; it may still be being written) |

## Known limits and open items

- `LE.vector.MAX_D` is 600,000 characters of path text per layer. `toLayer` returns null past it; Combine and Trace then say so or reduce detail.
- Edit points works on at most 3,000 anchors (`MAX_PTS` in `le-studio-pen.js`). Adding a point to a shape already at the cap says "This shape has too many points to add more." Drawing with the pen has no anchor cap of its own, only the path length limit.
- Combine's engine follows at most 12,000 pieces by default (up to 60,000 with `maxEdges`); past that it follows curves more coarsely, and past the number of sides it simplifies and refits.
- Combine does not work on groups, text, photos, graphics, drawings or lines (see the table above). Open paths count as closed by a straight side.
- Trace keeps at most 24 colours and 40,000 anchors by default (200,000 at most), traces at most 2,400 px on the long edge (1,200 in the panel), and refuses a picture under 16 px.
- A vector shape has one fill, so a traced picture is many layers, one per colour (grouped).
- The pen draws one path per shape; a shape with holes comes from Combine or Trace.
- Open items: a test file for Trace (`tests/vector-trace.test.js`) is not in the tree yet.
