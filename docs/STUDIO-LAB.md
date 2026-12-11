# Studio dialogs (labs)

Every big maker dialog in the Design Studio (Word art, Mockup, Shape studio, Pattern maker, and any new one) shares one
shell: `assets/js/le-studio-lab.js` (`LE.lab`) and `assets/css/studio-lab.css`, loaded by the `studiolab` module
(`le-studio-lazy.js`; a lab module lists it in `deps`). The aim: a person who has used one dialog already knows them all,
and each one feels as considered as a professional design tool.

## Layout

```
┌ Title · one-line sub ─────────────── [secondary] [secondary] [Add to design] [Close] ┐
├ Library (288) ─┬──────────── Stage ─────────────┬ Settings (344) ─────────────────────┤
│ search          │                                │ ▣ The one thing to set first (key)   │
│ chips           │       live preview, centred     │ ▸ Section (open)                     │
│ groups of tiles │                                │ ▸ Section (open)                     │
│                 │  [Shuffle] [Undo] [Redo] | …    │ ▸ More settings (closed)             │
├─────────────────┴────────────────────────────────┴──────────────────────────────────────┤
│ status / small print                                     [Download] [Add to design]     │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

- 761 to 900 px wide: the library becomes a slide-over (`api.openLib()`), settings stay.
- Phone (760 px and under): full-screen; the stage on top, and a bottom sheet with a grip, two tabs, **Library | Settings**
  and the pane (`.sx-lab-sheet`). The sheet rests at peek, half (the stage takes half of the height, as the dialog opens) or
  full (the whole dialog), follows the finger and moves by the shared sheet rules (`LE.motion.grab` in le-motion.js): below
  full a drag up on the pane raises the sheet before the pane scrolls. A font list opened in the pane takes the sheet to full
  and scrolls with the pane (its search and filters stay on top); picking a font brings the sheet back. `api.sheet.go(name)`
  moves it from code. A phone on its side (under 480 px tall) puts the stage on the left and the pane on the right, with
  nothing to drag. The wrapper only exists on a phone: wider screens keep the columns and their reading order.

## Rules

1. **Something good on open.** The stage shows a finished result at once: the person's selection, their design, or the
   first ready-made look. Never an empty stage with "Nothing placed yet".
2. **One key section.** The first thing in Settings is the one input that matters most (the words for Word art, "Your
   design" for Mockup), as `LE.lab.section(insp, title, { key: true })`. Everything else follows in plain order; rarely
   used settings go in a closed "More settings" section.
3. **Every control is labelled** with words (UI-CRAFT.md). No icon-only buttons. Sliders show their value
   (`field(..., { value })`). Each section with settings has a **Reset**.
4. **Live.** Changes redraw within about 100 ms (debounce heavy renders to the next frame or 120 ms). Show `is-busy` on
   `.sx-lab-art` only for renders over 300 ms.
5. **Undo inside the dialog.** Ctrl/Cmd+Z and Shift+Ctrl/Cmd+Z, plus labelled Undo and Redo in the stage bar.
6. **Shuffle is designed,** never random noise: it keeps choices that pass the dialog's quality checks.
7. **Primary action in two places:** the head (`primary`) and the footer's right side. Secondary actions (Download,
   Copy) sit in the footer's left side and, on wide screens, in the head too.
8. **Copy:** sentence case, no em dashes, plain verbs ("Add to design", "Download picture", "Shuffle the look").
9. **Accessible:** tiles are buttons with `aria-pressed`; groups have headings; focus rings show; Escape closes;
   everything works by keyboard; nothing smaller than 40 px to tap on a phone.
10. **Fast on old phones:** draw tile pictures lazily (IntersectionObserver), cap lists (a search narrows them), never
    block the first paint of the dialog on network.

## API (LE.lab)

| Call | Gives |
|---|---|
| `open(c, { title, sub, primary, actions, lib, checker, libLabel, inspLabel, cls })` | `{ card, root, lib, stage, canvas, stagebar, insp, footLeft, footRight, setSub, tab, openLib, close }` |
| `section(parent, title, { key, open, reset })` | the section body |
| `field(parent, label, control, { hint, value })` | `{ el, setValue }` |
| `seg(parent, [[value, label]], current, onChange)` | `{ el, set }` |
| `btn(label, { icon, kind, size, run })` | a labelled button (`kind`: primary, ghost; `size`: sm, lg) |
| `tiles(parent, items, { list, current, onPick })` | `{ el, set }` (items `{ id, name, sub, pic }`) |
| `fontPicker(parent, { value, onChange, sample })` | `{ el, set, open }`: every family in `LE.fonts` |
| `shapePicker(parent, shapes, { value, onChange })` | `{ el, set }` (shapes `{ id, name, group, words, svg }`, viewBox 0 0 100 100) |

Class names for anything built by hand: `.sx-lab-pane-top`, `.sx-lab-search`, `.sx-lab-chips` / `.sx-lab-chip`,
`.sx-lab-group`, `.sx-lab-tiles` / `.sx-lab-tile`, `.sx-lab-art`, `.sx-lab-stagebar`, `.sx-lab-btn`, `.sx-lab-sec`,
`.sx-lab-field`, `.sx-lab-input`, `.sx-lab-textarea` (`.is-hero` for the key text), `.sx-lab-seg`, `.sx-lab-swatches`,
`.sx-lab-palettes`, `.sx-lab-font`, `.sx-lab-shapes`. A dialog keeps its own stylesheet only for what is truly its own
(the stage drawing, special controls), prefixed with its own short name.
