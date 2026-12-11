# Photo to art

Turns a photo into a sketch, a painting or another hand-made style. Everything is worked out on the device: no upload, no model, no download. All of it is JustEdit's own code, written from the published methods named below.

## Files

| File | What it is |
|---|---|
| `assets/js/le-art.js` | The engine, `LE.art`. Also the worker (the same file) and usable from Node for tests. |
| `assets/js/le-art-ui.js`, `assets/css/le-art.css` | The shared controls, `LE.artUI.mount`. |
| `assets/js/le-tool-art.js` | The tool on `/photo-to-sketch/`, `/photo-to-painting/`, `/photo-to-cartoon/` (one script; `toolOpts.group` in `assets/data/site.json` chooses the tab). |
| `assets/js/le-studio-art.js` | The Design Studio panel `art`, "Turn into art". |
| `tests/photo-art.test.js` | Engine, tool pages and studio. |

Nothing loads until a photo is chosen (tool pages) or the panel is opened (studio: modules `artlib`, `artui`, `art` in `le-studio-lazy.js`).

## Styles

Nineteen, in three groups. `LE.art.styles()` is the list.

- Sketch: `pencil`, `colourpencil`, `charcoal`, `ink`, `hatch`, `lineart` (Colouring page), `blueprint`.
- Painting: `oil`, `impasto` (Thick paint), `impression`, `watercolour`, `gouache` (Poster paint), `pointillism` (Dots of paint).
- More: `cartoon`, `popart`, `halftone`, `lowpoly`, `linocut`, `pixel`.

Chalkboard, Mosaic and Stained glass were built and dropped: they did not hold up on faces.

Options: `style`, `strength`, `detail`, `line`, `brush` (0 to 100), `colour` (`full`, `soft`, `bw`), `paper` (`white`, `cream`, `toned`), `face` (finer marks on skin), `seed` (Shuffle). Each style uses at most two of line, brush, colour and paper (`ctl`).

## How it works

Two stages, so the preview and the full-size file look the same and big files need little memory.

1. **Fields.** The photo is read at a working size (about two thirds of the preview's long side, less for some styles). All radii are in units of that size, so a small and a large render agree. This stage makes smooth planes: tone, lines, colour, stroke height, cell sites.
2. **Drawing.** The output is drawn in independent bands of rows. Each band enlarges the planes and adds everything that must be sharp at the output size: paper grain, pencil streaks, hatching, dots, cell edges and thresholds, all placed in photo coordinates. Bands are byte-identical to drawing in one piece, so there are no seams.

Methods (our own implementations): the edge tangent flow and flow-based difference of Gaussians (Kang, Lee, Chui 2007) with the XDoG threshold (Winnemoeller 2011) for lines; tone matching and stroke smearing after Lu, Xu, Jia 2012 for pencil; the guided filter (He, Sun, Tang) for smoothing; an anisotropic Kuwahara filter (Kyprianidis 2009) and line integral convolution for oil; layered curved strokes with a height map (Hertzmann 1998, 2002) for thick paint and impressionist; watercolour after Bousseau 2006 (wobble, edge darkening, pigment grain, paper); luminance steps after Winnemoeller 2006 for cartoon and poster paint; k-means palettes; Bowyer-Watson Delaunay triangles on corners placed by detail and moved onto edges for low poly; rotated dot screens for halftone; ordered dither for pixel art.

Speed: a rough picture comes first (half size on a computer, about 200 px on a phone), then the fine one (900 px on a computer, 720 px on a phone). When a style is tapped with its own settings, its small picture is shown at once while the real one is drawn. A new request cancels the one before. The full-size render can be stopped at once (the worker is ended). With no Worker the same code runs on the page. Size limits are in `limits()`: the long side of the fields and the area of the output are lower on small devices.

## In the studio: the art record

"Use this" draws the art at the photo's own pixel size, stores it as a new picture and patches the layer once:

```json
{ "src": "<the art>", "art": { "v": 1, "style": "pencil", "strength": 60, "detail": 55, "line": 35, "paper": "white", "face": true, "seed": 1, "orig": "<the photo>" } }
```

- One undo step. The crop, the mask and a cut-out still fit because the size is the same.
- "Edit art" reads the settings back and draws from `orig`. "Back to the photo" patches `{ src: orig, art: null }`.
- Gates: `artOf` in `le-objects.js` (scene), `sanitizeLayer`, `assetIds` and `missingPhotos` in `le-project.js` (so `orig` is saved, kept by clean-up and carried in a `.jepack`), and `le-design.js` plus `schema/design-1.json` for design files (`art.orig` travels like any image; left out of template links; dropped with a warning if the photo is missing).

## Not done

- No batch entry in the studio's Batch app; the tool pages convert several photos in one go.
- Not in the agent catalogue or the command line.
- The three pages have card pictures (`scripts/gen-media/card-pics.js`, kind `art`, drawn by the engine itself) but no social cards of their own: they use the family one.
