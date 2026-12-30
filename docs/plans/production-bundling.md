# Production Bundling & GitHub Pages Deployment Design

## Goal

Eliminate the ~124-request cold-start script waterfall and ~51-request Web Worker boot waterfall on the live GitHub Pages site (`weirpool.stream`), and minify JavaScript/CSS for smaller transfers, **without changing local zero-build development, `file://` execution, or `tools/`**.

### Non-Goals

- No change to source module format (classic global scripts attaching to `window.WeirPool` remain untouched).
- No local build step required for development, `./lfc.sh`, or `tools/world-check.html`.
- No bundling of `src/baked-fields/*.js` into reach code chunks (they must stay separate reloadable data scripts so evicted reaches can re-execute them on revisit and missing/stale bakes can fall back cleanly).
- No changes to runtime gameplay logic, rendering, or streaming behavior (only a 1-line `WeirPool.WORKER_URL` fallback in [src/reach-builder.js](../../src/reach-builder.js) so the Worker URL can be content-hashed in production).

---

## Current State & Bottlenecks

On the live site (`weirpool.stream`), GitHub Pages currently serves the raw repository root:

- **Boot ([index.html](../../index.html)):** 124 `<script>` tags (`src/usage.js`, `vendor/three.min.js`, 122 `src/*.js` files including `src/baked-fields/{manifest,coarse,weir}.js`).
- **Web Worker ([src/reach-worker.js](../../src/reach-worker.js)):** 51 synchronous `importScripts()` calls on boot (`30` in `WORKER_CORE_SCRIPTS` + `17` in `WORKER_SCENERY_SCRIPTS` + `4` in `SHARED_SCENERY_SCRIPTS`).
- **Lazy reaches ([src/reach-manifest.js](../../src/reach-manifest.js)):** 10–25 sequential `<script>` / `importScripts()` loads per reach, loaded one-by-one to preserve parse-time ordering.
- **Unminified source & weak cache busting:** Raw JS (~3.9 MB uncompressed) with unhashed filenames (`src/*.js`), relying on GitHub Pages' 10-minute `Cache-Control: max-age=600` and risking mixed-version caches across deploys.

---

## Architecture Overview

Add a single self-contained build script ([tools/build-dist.mjs](../../tools/build-dist.mjs)) powered by `esbuild` (new `devDependency`) and a GitHub Actions workflow ([.github/workflows/deploy-pages.yml](../../.github/workflows/deploy-pages.yml)) that builds `dist/` and deploys it to GitHub Pages.

```
Repo root (unchanged — zero-build dev & file://)
  ├── index.html
  ├── style.css
  ├── CNAME
  ├── images/*
  ├── vendor/three.min.js
  └── src/**/*

        │  npm run build  (tools/build-dist.mjs, runs in GitHub Actions)
        ▼

dist/ (gitignored, uploaded to GitHub Pages)
  ├── index.html                        # rewritten: 2 <script> tags + hashed CSS
  ├── CNAME                             # copied verbatim (weirpool.stream)
  ├── .nojekyll                         # skip Jekyll processing on GitHub Pages
  ├── images/*                          # copied verbatim
  ├── vendor/
  │   ├── three.<hash>.min.js           # copied verbatim, content-hashed
  │   └── three.LICENSE                 # copied verbatim
  ├── assets/
  │   ├── style.<hash>.css              # minified style.css
  │   ├── core.<hash>.js                # minified boot scripts (incl. inlined manifest & boot bakes, excl. three.min.js)
  │   ├── worker-core.<hash>.js         # minified WORKER_CORE_SCRIPTS (incl. inlined manifest, excl. three.min.js)
  │   ├── worker-scenery.<hash>.js      # minified WORKER_SCENERY_SCRIPTS (loaded inside handleInit after WeirPool.world)
  │   ├── chunks/
  │   │   ├── shared-scenery.<hash>.js  # SHARED_SCENERY_SCRIPTS
  │   │   ├── chunk-<name>.<hash>.js    # deduplicated order-preserving scenery & actor chunks
  │   │   └── ...
  │   └── baked-fields/
  │       └── <reach-id>.<hash>.js      # minified per-reach reloadable bake payloads
  └── src/
      ├── reach-worker.<hash>.js        # rewritten minified worker entrypoint (content-hashed to prevent deploy skew)
      └── birdsong-recordings.js        # minified copy for dynamic load by src/birdsong.js
```

---

## Detailed Design

### 1. Dependency: `esbuild`

- Add `esbuild` to `devDependencies` in [package.json](../../package.json) and add `"build": "node tools/build-dist.mjs"` to `"scripts"`.
- Use `esbuild.transform()` (not `esbuild.build()` bundling, since the codebase uses classic global scripts rather than ES modules):
  - Concatenate each group's files with `\n;\n` separators (preventing ASI hazards between files).
  - Run `esbuild.transform(concatenated, { loader: "js", minify: true, target: "es2022", legalComments: "none" })`.
  - Use `esbuild.transform(css, { loader: "css", minify: true })` for `style.css` (`style.css` has no relative `url()` or `@import` references).
- Because `esbuild.transform` parses the full concatenated source as a single script, any accidental top-level `const`/`let` name collision or syntax error fails the build immediately. (Verified: all current boot, worker, and manifest scripts concatenate cleanly with zero top-level collisions and zero `"use strict"` directives.)
- `vendor/three.min.js` is already minified; copy it verbatim under a content-hashed filename (`vendor/three.<hash>.min.js`) rather than re-minifying it. Also copy `vendor/three.LICENSE` into `dist/vendor/`.

### 2. Boot Scripts & `index.html` Rewriting

Parse [index.html](../../index.html) deterministically in `tools/build-dist.mjs`:

1. Extract all `<script src="..."></script>` tags in document order (excluding inline `<script>` blocks like `showLoadingFailure`).
2. **Fail-fast assertions:** Throw and abort the build if any referenced script file is missing on disk, or if `href="style.css"`, `vendor/three.min.js`, or `src/reach-manifest.js` is not matched.
3. Partition the boot `<script>` tags into:
   - `vendor/three.min.js` → copied as `vendor/three.<hash>.min.js` (stays separate so Three.js remains cached across game-only deploys).
   - `src/reach-manifest.js` → substituted in-memory with the generated production manifest source (which also sets `WeirPool.WORKER_URL = "src/reach-worker.<hash>.js"`) at its exact position before concatenating `assets/core.<hash>.js`.
   - `src/usage.js` → included first inside `assets/core.<hash>.js` (after `vendor/three.<hash>.min.js`). In `index.html`, `showLoadingFailure` only calls `WeirPool.usage.countEvent` on non-download errors (`!isDownloadFailure`), so loading `three` first and `core` (starting with `usage.js`) second preserves identical behavior while keeping boot to **2** script requests.
   - `src/baked-fields/manifest.js`, `coarse.js`, and `weir.js` → eagerly loaded at boot and never deleted by `removeReach`, so folding them into `assets/core.<hash>.js` saves 3 more boot requests with zero behavioral change.
4. Rewrite `href="style.css"` to `href="assets/style.<hash>.css"` and replace the boot `<script src="...">` block with:
   ```html
   <script src="vendor/three.<hash>.min.js"></script>
   <script src="assets/core.<hash>.js"></script>
   ```
5. Preserve all other HTML (`<meta>`, `<link>`, inline `showLoadingFailure`, DOM structure) verbatim.

### 3. Automatic Deduplicated Chunking of `REACH_MANIFEST`

[src/reach-manifest.js](../../src/reach-manifest.js) has overlapping cross-reach dependencies that are sometimes interleaved with reach-unique scripts (for example, `radnor.scripts` interleaves unique scripts with `radnor-cross-deep.js`, `mariners-entrance.js`, and `swan-island-yard.js` shared by `eel-pie.deps`; `ham-house.scripts` interleaves unique scripts with `ham-house-marble-hill.js`, `ham-house-slip.js`, and `ham-house-ice-cream-van.js` shared by `petersham.deps`; `richmond.deps` reuses all 10 scripts of `richmond-riverside.scripts`; `richmond-hill.js` is shared by 3 reaches).

To guarantee **zero duplicate downloads**, **zero double execution**, and **exact parse-time ordering** without manual chunk configuration when new reaches are added:

1. Evaluate [src/reach-manifest.js](../../src/reach-manifest.js) in a minimal Node `vm` sandbox (`{ WeirPool: {} }`) to read `SHARED_SCENERY_SCRIPTS` and `REACH_MANIFEST` directly from the source of truth. Verify every referenced `scripts`, `deps`, `mainThreadActors`, and `bakedField` file exists on disk.
2. **Build order-preserving consumer chunks** (shared helper applied independently to scenery sequences `S(id) = [...deps, ...scripts]` and actor sequences `A(id) = [...mainThreadActors]`):
   - Emit `SHARED_SCENERY_SCRIPTS` as `assets/chunks/shared-scenery.<hash>.js` (evaluated before any reach's `deps`/`scripts`).
   - Record directed ordering edges `u -> v` for adjacent scripts in every reach's sequence. Verify the graph is acyclic (fail the build on cycle).
   - Assign each script `s` its **consumer key**: the sorted list of reaches whose sequence includes `s`.
   - Group scripts with the same consumer key into a single chunk **only if** they form a convex subset of the DAG (no script with a different consumer key lies on a directed path between two scripts in the same chunk). When unique and shared scripts interleave (as in `radnor` and `ham-house`), split that consumer group into maximal convex runs so topological order is strictly preserved.
   - Concatenate and minify each chunk into `assets/chunks/<name>.<hash>.js`.
3. **Minify per-reach reloadable bakes:**
   - For each reach `id`, minify `manifest[id].bakedField` (`src/baked-fields/<id>.js`) and write to `dist/assets/baked-fields/<id>.<hash>.js`. Because it remains a standalone script loaded via `reachLoader.loadDataScript`, evicted reaches re-execute it cleanly on revisit and missing bakes fall back cleanly.
4. **Emit the generated manifest source** (inlined into both `core.<hash>.js` and `worker-core.<hash>.js`):
   - `WeirPool.WORKER_URL = "src/reach-worker.<hash>.js";` (set only in the main-thread `core` copy, or harmlessly ignored inside the Worker).
   - `WeirPool.SHARED_SCENERY_SCRIPTS = ["assets/chunks/shared-scenery.<hash>.js"];`
   - For each reach `id`:
     - `bakedField`: `"assets/baked-fields/<id>.<hash>.js"`
     - `deps`: `[]`
     - `scripts`: the reach's **full topologically-ordered list of scenery chunk URLs** (shared and unique interleaved in exact DAG order). Both `src/reach-loader.js` and `src/reach-worker.js` concatenate `[...manifest.deps, ...manifest.scripts]`, so emitting the full ordered list in `scripts` with `deps: []` preserves interleaved ordering without touching either loader.
     - `mainThreadActors`: the reach's topologically-ordered actor chunk URLs (empty `[]` if none).
5. **Build-time parity assertion:** Verify that for every reach `id`, expanding `[...SHARED_SCENERY_SCRIPTS, ...deps, ...scripts]` (and `mainThreadActors`) back into their constituent source files contains the **exact same set of files** as the source manifest and satisfies every directed edge `u -> v` from the source manifest.

### 4. Web Worker Bundling (`dist/src/reach-worker.<hash>.js`)

In [src/reach-worker.js](../../src/reach-worker.js), `WORKER_SCENERY_SCRIPTS` is intentionally loaded inside `handleInit()` **after** `WeirPool.world` is initialized, because `cruisers.js`, `building-kit.js`, `pontoons.js`, and `strawberry-vale.js` read `WeirPool.world.LEVELS` at top-level IIFE evaluation time. Folding `WORKER_SCENERY_SCRIPTS` into top-level `WORKER_CORE_SCRIPTS` would crash Worker boot immediately.

Therefore, emit two Worker bundles plus a content-hashed Worker entrypoint:

1. Parse `WORKER_CORE_SCRIPTS` and `WORKER_SCENERY_SCRIPTS` from `src/reach-worker.js` (fail the build if either array cannot be parsed or any referenced file is missing).
2. **`dist/assets/worker-core.<hash>.js`:**
   - Exclude `"../vendor/three.min.js"` (reuses `dist/vendor/three.<hash>.min.js` from the main thread's HTTP cache).
   - Substitute `"reach-manifest.js"` in-memory with the generated manifest source at its exact position (so no separate `reach-manifest` HTTP request is needed and script order is unchanged).
   - Concatenate and minify all remaining `WORKER_CORE_SCRIPTS`.
3. **`dist/assets/worker-scenery.<hash>.js`:**
   - Concatenate and minify all `WORKER_SCENERY_SCRIPTS`.
4. **`dist/src/reach-worker.<hash>.js`:**
   - Rewrite `WORKER_CORE_SCRIPTS` to `["../vendor/three.<hash>.min.js", "../assets/worker-core.<hash>.js"]`.
   - Rewrite `WORKER_SCENERY_SCRIPTS` to `["../assets/worker-scenery.<hash>.js"]`.
   - Minify and write to `dist/src/reach-worker.<hash>.js`.
   - Path resolution works with zero runtime changes to `src/reach-worker.js`: `handleInit()` calls `importOnce("src/" + script)`, and `importOnce()` strips `"src/"`, turning `"src/../assets/worker-scenery.<hash>.js"` into `"../assets/worker-scenery.<hash>.js"` relative to `dist/src/`. Chunk URLs (`"assets/chunks/..."`) don't start with `"src/"`, so `importOnce()` resolves them to `"../assets/chunks/..."`.
5. **1-line runtime hook in [src/reach-builder.js](../../src/reach-builder.js):**
   - Change `new Worker("src/reach-worker.js")` to `new Worker(WeirPool.WORKER_URL ?? "src/reach-worker.js")`.
   - Eliminates deploy-window cache skew: when `index.html` updates to a new `core.<hash>.js`, it immediately spawns the matching `src/reach-worker.<hash>.js` rather than risking a stale cached `src/reach-worker.js` referencing deleted v1 bundles. Local zero-build dev leaves `WeirPool.WORKER_URL` unset and loads `"src/reach-worker.js"` as before.

### 5. Static & Dynamic Assets in `dist/`

**Copied / minified into `dist/`:**
- `CNAME` (`weirpool.stream`) — copied verbatim
- `.nojekyll` — created empty so GitHub Pages skips Jekyll processing
- `images/` (`favicon.svg`, `apple-touch-icon.png`, `social-preview.jpg`) — copied verbatim
- `vendor/three.LICENSE` — copied verbatim
- `src/birdsong-recordings.js` — minified copy written to `dist/src/birdsong-recordings.js` (dynamically loaded via `<script>` by [src/birdsong.js](../../src/birdsong.js) when sound is enabled; keeping its path avoids runtime changes)

**Excluded from `dist/`:**
- `docs/`, `tools/`, `node_modules/`, `scratch/`, `src/` (except `dist/src/reach-worker.<hash>.js` and `dist/src/birdsong-recordings.js`), `package*.json`, `AGENTS.md`, `README.md`, `lfc.sh`, `rebrand-branch.sh`.

### 6. GitHub Actions Workflow (`.github/workflows/deploy-pages.yml`)

- **Triggers:**
  - `push` to `main`
  - `workflow_dispatch` (manual deploy trigger)
- **Permissions:** `contents: read`, `pages: write`, `id-token: write`.
- **Concurrency:** `group: pages`, `cancel-in-progress: false` (never cancel an active deployment mid-flight).
- **Jobs:**
  1. `build`:
     - `actions/checkout@v4`
     - `actions/setup-node@v4` (`node-version: 22`, `cache: npm`)
     - `npm ci`
     - `npm run build`
     - `actions/upload-pages-artifact@v3` with `path: dist`
  2. `deploy`:
     - `needs: build`
     - `environment: { name: github-pages, url: ${{ steps.deployment.outputs.page_url }} }`
     - `actions/deploy-pages@v4`
- **One-time repo setup (manual on GitHub):**
  - In **Settings → Pages → Build and deployment → Source**, switch from *Deploy from a branch* to **GitHub Actions**.
  - Verify **Custom domain** (`weirpool.stream`) and **Enforce HTTPS** remain enabled after switching (Actions deployments do not auto-configure the custom domain from `CNAME`).

---

## Implementation Steps

1. **Install `esbuild` as a `devDependency`** (`npm install --save-dev esbuild`) and add `"build": "node tools/build-dist.mjs"` to [package.json](../../package.json).
2. **Add the 1-line `WORKER_URL` fallback** in [src/reach-builder.js](../../src/reach-builder.js) (`new Worker(WeirPool.WORKER_URL ?? "src/reach-worker.js")`).
3. **Create [tools/build-dist.mjs](../../tools/build-dist.mjs):**
   - Clean and recreate `dist/`.
   - Copy static assets (`CNAME`, `.nojekyll`, `images/`, `vendor/three.LICENSE`), hash-copy `vendor/three.min.js`, minify `style.css` → `assets/style.<hash>.css`, and minify `src/birdsong-recordings.js` → `src/birdsong-recordings.js`.
   - Parse `src/reach-manifest.js`, run DAG + convex consumer-chunk partitioning for both scenery and actor sequences, emit `assets/chunks/*.<hash>.js` and `assets/baked-fields/<id>.<hash>.js`, and build the generated manifest string (with parity assertions).
   - Parse `src/reach-worker.js`, emit `assets/worker-core.<hash>.js` (with generated manifest inlined), `assets/worker-scenery.<hash>.js`, and `src/reach-worker.<hash>.js`.
   - Parse `index.html`, emit `assets/core.<hash>.js` (with generated manifest + `WeirPool.WORKER_URL` inlined), and write rewritten `dist/index.html`.
   - Print a concise build summary (file counts, raw & gzipped byte sizes of `core`, `worker-core`, `worker-scenery`, and chunks).
4. **Create [.github/workflows/deploy-pages.yml](../../.github/workflows/deploy-pages.yml)** using official GitHub Pages Actions.
5. **Update [docs/streaming-and-reaches.md](../streaming-and-reaches.md)** with a short section noting that `tools/build-dist.mjs` reads `index.html`, `src/reach-manifest.js`, and `src/reach-worker.js` automatically — no separate bundle config needs updating when adding a new reach, just run `npm run build` to smoke-test.
6. **Verify locally against `dist/`** (see Verification Plan below).

---

## Verification Plan

1. **Lint & format:** `./lfc.sh` passes on `tools/build-dist.mjs`, `src/reach-builder.js`, and `package.json`. (Note: `lfc.sh` skips dotfiles/dotdirs like `.github/`, so validate `.github/workflows/deploy-pages.yml` YAML syntax separately.)
2. **Build smoke test:** `npm run build` succeeds cleanly in <1 s and prints size summary; `git status` shows `dist/` is ignored (already in `.gitignore`).
3. **Served `dist/` browser test (Playwright / headless Chromium over local HTTP serving `dist/`):**
   - **Zero HTTP errors:** Assert zero console errors, zero uncaught page errors, and **zero** HTTP responses with status `>= 400` across the entire run.
   - **Boot requests:** Network log confirms only **2** boot JS requests (`vendor/three.<hash>.min.js` and `assets/core.<hash>.js`), plus Worker boot (`src/reach-worker.<hash>.js`, `assets/worker-core.<hash>.js`, `assets/worker-scenery.<hash>.js`, `assets/chunks/shared-scenery.<hash>.js`).
   - **All 7 reaches + Worker parity:** Travel/cruise through `weir` → `radnor` → `eel-pie` → `ham-house` → `petersham` → `richmond` → `richmond-riverside` and verify:
     - `reachBuilder.workerStats()` reports `fallbacks: []` and Worker builds succeed for lower reaches.
     - No chunk URL is requested more than once.
     - Cold deep links (`?place=petersham`, `?place=richmond-bridge`, `?place=richmond-lock`) boot with zero errors and finite `pottering()` routes.
   - **Audio / birdsong check:** Enable sound (`#sound`) and verify `src/birdsong-recordings.js` loads with HTTP 200 and zero errors.
   - **Eviction & revisit:** Travel `weir → richmond-lock → weir → richmond-lock` and verify `bakedFields.sources` still reports `"baked"` on revisit (confirming `assets/baked-fields/<id>.<hash>.js` re-executes cleanly via `loadDataScript`).
   - **Baked-field fallback:** Serve `dist/` with one `assets/baked-fields/<id>.<hash>.js` returning 404 and confirm runtime fallback succeeds without breaking loading.
4. **Zero-build local dev regression check:** Serve repo root (not `dist/`) and verify `index.html`, `file://`, and `tools/world-check.html` are completely unaffected.
5. **Post-deploy check (after switching GitHub Pages to Actions):** Load `https://weirpool.stream/`, verify custom domain + HTTPS, check Network tab shows 2 boot scripts and gzip/brotli transfer sizes, and verify GoatCounter (`src/usage.js`) still fires normally.
