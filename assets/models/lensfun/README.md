# Lens correction database (lensfun, adapted)

`lensfun-db.json` holds the lens calibrations Expert mode uses for a camera RAW file that does not carry lens corrections of
its own (most Canon, Nikon and Pentax files): distortion, lateral chromatic aberration and vignetting for 1,551 lenses, plus
1,062 cameras and 52 mounts for matching.

## Attribution and licence

Lens data from the **lensfun project database**, by the lensfun contributors: https://github.com/lensfun/lensfun
(`data/db`, commit `f6becae1fff2016dd4efeaef9373b4d43b995a4c`). Licensed under the Creative Commons
Attribution-ShareAlike 3.0 licence (CC BY-SA 3.0): https://creativecommons.org/licenses/by-sa/3.0/ , full text in
`LICENSE-CC-BY-SA-3.0.txt` beside this file.

`lensfun-db.json` is an adaptation and is offered under the same licence, CC BY-SA 3.0. Changes made: converted from
lensfun's XML to one compact JSON file; fisheye, equisolid, stereographic and panoramic lenses removed; lenses without any
calibration removed; for vignetting, only the calibration at the farthest focus distance kept for each focal length and
aperture. Nothing was added or altered in the numbers.

The owner approved this file on 10 December 2026 as an optional, on-demand download (an exception to the site's
permissive-licence rule, like Camera RAW support and HEIC photo support). See `/licenses/#lensfun`.

## How it is used

- Downloaded only when a camera RAW file without its own lens corrections is opened, through `LE.downloads`
  (`raw.lensdb`) and the verified model downloader (`assets/js/le-model-fetch.js`): the SHA-256 and size pinned in
  `assets/js/raw/le-raw-layer.js` (`LENSFUN`) are checked before the file is used or stored. Kept in Cache Storage
  `le-models-v1` (`x-le-model: lensfun-db`); the storage manager lists it as "Lens correction database". Never precached.
- `LERawLens.lensfun(db, read(bytes), { imageAspect })` in `assets/js/raw/raw-lens.js` matches the lens (focal range and
  maximum aperture in the name must agree, maker and mount must fit, words decide; a tie between different lenses is no
  match) and interpolates its calibration to the shot's focal length and aperture.
- The Optics card names the matched lens and links to this licence whenever a database profile is used.

## Rebuilding

```
node tools/lensfun/build-db.js <lensfun checkout> <commit>
```

prints the new size and SHA-256; put both in `LENSFUN` in `assets/js/raw/le-raw-layer.js`, and in the README and
`/licenses/` if the commit changes.

## Hosting

Sources, in order: Hugging Face (`withevergrow/justedit-models`, path `lensfun/lensfun-db.json`, added by the build from
`assets/data/models-mirror.json` once the file is uploaded there at a pinned revision), then this site's copy, then the
`agents.justedit.io` backup the build adds for every model file.
