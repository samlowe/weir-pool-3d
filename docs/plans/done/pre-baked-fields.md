# Pre-baked fields: loading the clearance and current instead of working them out

Work out the clearance and the pattern of the current once, on a developer's machine, and ship the results as script files. Every
visitor now works them out again on every load, although they never change between releases.

**Status:** Done — superseded by the per-reach baked-field layout implemented in [phase-3-performance.md](phase-3-performance.md). This was item 6 of the [performance review](../../reviews/performance-review.md). Line numbers below are historical, as of commit
`d2c4896`.

- [What is in scope](#what-is-in-scope)
- [What was measured](#what-was-measured)
- [Design](#design)
- [What has to change](#what-has-to-change)
- [Phases](#phases)
- [Checks](#checks)
- [Risks](#risks)
- [Decisions](#decisions)

## What is in scope

| Work done at start-up | Where | Time in the review | This plan |
| --- | --- | --- | --- |
| Clearance of five reaches, and the coarse grid | `clearanceField.create`, `measureCoarsely` | 921 ms | Baked |
| Clearance as if each reach were the last, for planting | `world.clearanceAsLast` | 236 ms | Baked |
| Pattern of the current | `solveReachFlow` | 1,170 ms | Baked |
| Filling the water's texture | `createWaterField` | 286 ms | Phase 4, only if still worth it |

The aim is to replace about 2.3 s with about 0.1 s on a desktop. A phone is slower at both.

Not in scope: bundling (item 7), streaming reaches (item 9), and moving any of this to a worker. Streaming would need the baked
file split by reach, each part with a fingerprint of its own.

Four things must stay true:

- **Opening `index.html` as a file works, offline.** So the data has to come from `<script>` tags. `fetch` does not work there.
- **Editing the river needs no build step.** Moving a moored boat and reloading must show the right clearance at once.
- **The scripts run in order and finish at once.** `src/world.js` needs the clearance while it runs, so decoding cannot be asynchronous.
  That rules out `DecompressionStream`.
- **Baking moves no trees.** Which plants grow, and every one after them, depends on exact clearances. The one exception is that browsers smooth
  shapes differently, so a visitor whose browser drew the river a little differently from the one that baked may see some trees move, once.

## What was measured

A prototype outside the repository encoded all the fields of the five reaches in headless Chromium, and decoded them again.

| | Tiles | File size | Gzipped |
| --- | --- | --- | --- |
| Clearance | 128 | 1,113 KB | 324 KB |
| Clearance as if last | 13 | 160 KB | 38 KB |
| Coarse grid, 299 × 464 | | 49 KB | 18 KB |
| Current, in steps of 1/1024 m/s | 68 | 696 KB | 324 KB |
| **Total** | | **2.0 MB** | **about 700 KB** |

- Decoding everything took **76 ms**.
- Every clearance came back **bit for bit the same**. The current was off by at most 0.0005 m/s.
- With the processor slowed 4 times, as a rough stand-in for a phone, it took about 300 ms, and 700 ms at 6 times.
- Recording what is drawn on the sheets, for the [fingerprint](#knowing-when-the-file-is-out-of-date), took **about 6 ms**.

The page's scripts are about 1 MB gzipped today, so this adds about 70% to the download. It pays for itself on any connection faster
than about 2.5 Mbit/s: 700 KB takes 2.2 s at that speed, which is what it saves on a desktop. A phone's slower processor lowers that speed.

**The saving only comes once both the clearance and the current are baked.** Solving the current needs each reach measured afresh, with the distance to the
bank past any obstacles, which cannot be found from the clearance. On the reviewer's machine:

| Step | Time | Avoided by baking |
| --- | --- | --- |
| Measuring the five reaches | 1,420 ms | Clearance and current together |
| Solving the current | 1,570 ms | Current |
| Clearance as if last | 332 ms | Clearance |
| Coarse grid | 20 ms | Clearance |

## Design

### Clearance is stored exactly

Each clearance is the square root of a whole number: `measure` takes the distance in cells to the nearest land, less that to the nearest water, and one of the two is always
nought. The square is a whole number of cells, and correcting a join only picks the smaller of two such values. So storing the signed
square (at most 874,369 today) loses nothing:

```js
const square = Math.sign(value) * Math.round(value * value);
const restored = Math.fround(Math.sign(square) * Math.sqrt(Math.abs(square)));
```

The coarse grid is the same, times its 10 m cell.

This is why quantising to centimetres is not proposed. It would be no smaller, and could move trees.

### The current is stored in steps

Speeds are rounded to 1/1024 m/s. Nothing that is left to chance depends on them. They are multiplied by at most 4.1, at the highest
flow, so the worst error is 2 mm/s each way, or 3 mm/s in all. Still water stays exactly still.

### Encoding

Each tile is stored whole, with its border, as `src/tiled-field.js` keeps it. Each number is predicted from its neighbours as
`west + north - north-west`, and only the error is stored. Squared distances to the same point on the bank fit that exactly, so most errors are nought.

The errors are written as text from 89 printable characters that need no escaping in a script:

| Characters | Meaning |
| --- | --- |
| 0 to 63 | An error, with its sign in the lowest bit |
| 64 to 75 | A run of 2, 4, 8 … 4096 noughts |
| 76 to 88 | A larger error follows, in this many base-64 digits |

GitHub Pages gzips the file, which does the rest of the compression. Base64 of bytes that are already compressed would be a little smaller, but
needs a decompressor that can run at once.

### Files

```
src/baked-fields.js         decodes, records what is drawn, and decides whether the data can be used
src/baked-fields-data.js    the data, generated
```

```js
WeirPool.BAKED_FIELDS = {
  format: 1,
  browser: "…",           // the one that baked it
  fingerprints: { clearance: "…", current: "…" },
  coarse: { … },
  outflow: { x, z },
  reaches: {
    radnor: {
      clearance: { columns, rows, minX, minZ, tiles: [[column, row, "…"], …] },
      asLast: { … },      // not in the last reach, or the weir's
      current: { … },
    },
    …
  },
};
```

There is one data file, not one for each reach, so a browser's cache can never mix two bakes. Both files load before `src/world.js`. `.oxfmtrc.json` ignores the data, as
it does `src/map-data/`.

The text of the clearance and current is let go once decoded, as it takes 2 MB. That of the as-if-last fields is kept, as the world check builds the landscape more than once.

### Knowing when the file is out of date

This is the main risk: someone moves a pontoon, forgets to bake, and boats sail through it. So the game checks at every start.

The clearance depends on what is drawn on the sheets. The game makes the same drawing calls on a recorder instead of a canvas, and hashes, in order:

- the name and arguments of **every method called**
- the name and value of **every property set**, such as `lineWidth`, `lineCap` and `fillStyle`. These are not calls, and thickening a pier changes nothing else
- a mark between drawing the water and drawing the obstacles, as the distance to the bank is measured in between
- each reach's name, area, the area it answers for, its tiles and its join, for the as-if-last fields and the coarse grid too

Numbers are rounded to a millimetre first, because browsers may differ in the last digits of `Math.sin` and `Math.hypot`. Shifting those digits on purpose did not
change the hash.

The current has a second fingerprint, made of the first and what else the solver is given: the weir's line and its strength at each metre,
`TEST_REACH_OBSTACLES`, the reaches' bounds and cuts, and `PATTERN_FLOW`, `OBSTACLE_MARGIN`, `INFLOW`, `ROUGH_WATER` and `LOWER_ACCURACY`. The other constants in
`src/river-flow.js` only matter later, so tuning them does not call for a bake.

| Out of date | What the game does |
| --- | --- |
| Nothing | Uses the data |
| The current only | Uses the clearance, but measures every reach again, join included, to solve the current. Saves little |
| The clearance, so both | Works everything out, as today |
| No data, or another `format` | The same |

In the last three cases the game is right, only slower to start, and says so in the console. So nobody has to bake while working on the river, only
before releasing it.

`WeirPool.bakedFields.sources` says where each field came from, `"baked"` or `"worked out"`, and why. Without that, a check cannot tell a good
bake from one that is never used, since falling back gives the right answer.

**The fingerprints do not notice a change to how the fields are worked out.** That is in `src/clearance-field.js`, `src/reach-flow.js`,
`src/tiled-field.js`, `src/tiles.js`, the functions of `src/river-flow.js`, the geometry helpers in `src/util.js`, and `testReachRoom` and `weirStrength` with their helpers in
`src/world.js`. After changing any of them, run Check on the bake page. If it fails, raise `format` and bake again.

### Baking

`tools/bake-fields.html`, served over http like `tools/world-check.html`, and needing nothing installed. It loads the game's scripts without the data, so that
everything is worked out, and has two buttons:

- **Bake** works the fields out and downloads the data file, to be moved to `src/`.
- **Check** works them out and compares them with the data, tile by tile.

It has to be a page, not part of `tools/build_reach_data.py`, because the obstacles are drawn by the game's scripts on a canvas.

A check is only sure to be exact in the browser and on the machine that baked. The data names its browser, and Check says if this is another one.

### Releasing

Pushing to `main` publishes the site straight away, with no release step in between. So the README gets a rule: **if anything in the river has changed, run Check, and Bake if
it fails, before pushing or merging to `main`.** Work on other branches can go without. If it is forgotten, visitors download 700 KB and still wait for everything to be worked out, until
a new bake is pushed.

## What has to change

| File | Change |
| --- | --- |
| `src/tiled-field.js` | `add` splits into cutting tiles and keeping them, so that decoded tiles can be kept without a grid. Its kept tiles can be listed |
| `src/clearance-field.js` | `create` takes baked tiles if there are any. `takeRaster` measures a reach when asked, join included, if it was not measured already. `measureCoarsely` splits into measuring and reading |
| `src/world.js` | Passes the baked fields in; `clearanceAsLast` and `clearanceInland` use theirs. Exposes, for baking, the list of what is measured, the coarse grid, the as-if-last tiles, the test reach's obstacles and the clearance's fingerprint |
| `src/river-flow.js` | `createPattern` uses the baked current and outflow if their fingerprint matches. Exposes the kept tiles |
| `src/baked-fields.js` | New: codec, recorder, fingerprints, sources |
| `src/baked-fields-data.js` | New, generated |
| `tools/bake-fields.html`, `tools/bake-fields.js` | New |
| `tools/world-check.js` | Every reach, tolerances, and where the fields came from |
| `index.html`, `README.md`, `.oxfmtrc.json` | List the files, and how and when to bake |

## Phases

Phases 2 and 3 are **released together**. Clearance alone would add about 380 KB to the download and save only about 0.35 s.

### Phase 0: a world check that can tell

Today's world check samples the clearance and current in the weir's reach only. With the current set to nothing in all four lower reaches, it still passes. It also
hashes the current, or compares it exactly, so any rounding fails. Before anything else:

- sample the clearance, its direction, the current and the chop over **every reach's bounds**, across the joins and just past the end
- compare the current and chop as numbers with a tolerance, as the ground has, instead of as hashes
- show where the fields came from, apart from the comparison

Then save a baseline, and time start-up on a real phone and a desktop.

**Done when** the check passes against its own baseline, and fails if the current or clearance of any one lower reach is changed.

### Phase 1: codec, fingerprints and the bake page

This includes everything that the other scripts expose for baking. The game does not use the data yet. **Done when** Check passes straight after Bake, and the clearance's
fingerprint changes if a mooring is moved, the weir's line is thickened or a line's cap is changed.

### Phase 2: clearance

The five reaches, the coarse grid and planting. **Done when** the clearance is reported as baked, and the world check shows no difference at all.

### Phase 3: current

**Done when** both are reported as baked, the world check shows the current within 0.003 m/s and the chop within 0.002, everything else is the same, and start-up is faster than in phase 0.

### Phase 4: the water's texture, if still worth it

Copy whole tiles into the texture instead of reading each cell through `world.clearance`. Measure first.

## Checks

| Check | How | Phases |
| --- | --- | --- |
| Codec returns what it was given | Bake page, on every tile | 1 |
| The data is really used | Sources on the world check | 2, 3 |
| Clearance, plants, routes and boats unchanged, in every reach | `tools/world-check.html`, as extended in phase 0 | 2, 3 |
| Out-of-date clearance is not used | Move a boat, then thicken a line; expect the console message and the right clearance | 2, 3 |
| Out-of-date current alone is not used | Change `ROUGH_WATER`; the clearance should stay baked, and the current match one worked out without any data | 3 |
| Missing data, or another format, is not used | Take the file out; change `format` | 2, 3 |
| Works as a file, offline | Open `index.html` directly | 2, 3 |
| Fingerprints match in other browsers | Chrome, Safari and Firefox; look for the console message | 1 to 3 |
| Start-up is faster | As in phase 0, with an empty cache and a slow connection too | 3 |

## Risks

| Risk | What to do |
| --- | --- |
| Data out of date at release | The game falls back and stays right. Check before pushing to `main` |
| The fingerprints differ between browsers, so some always fall back | Test in three browsers in phase 1. Only Chromium has been tried |
| A bake that is never used looks like success | The world check shows the sources |
| A change to how fields are worked out is not noticed | Check, then raise `format` |
| Slower on a poor connection | Measure on one. The current could be stored in coarser steps |
| The repository's history grows by about 0.7 MB at each bake | Bake before going to `main`, not at every change |
| Two ways of getting the fields drift apart | Both end in the same tiles, and Check compares them |

## Decisions

- **A script, not a binary file,** so that the game still opens as a file.
- **Exact clearance,** so that baking moves no trees.
- **One data file,** so that two bakes cannot be mixed. Streaming can split it later.
- **Fall back, never fail,** when the data is out of date.
- **Check before `main`,** as pushing there publishes the site.

Still open:

- **Steps for the current.** 1/1024 m/s is safe. 1/256 would be smaller; compare the sizes in phase 1.
