import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { gzipSync } from "node:zlib";
import { transform } from "esbuild";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIST = path.join(ROOT, "dist");

/** Resolve a repo-relative path to an absolute path and verify it exists. */
function resolveExisting(relPath) {
  const fullPath = path.join(ROOT, relPath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing required source file: ${relPath}`);
  }
  return fullPath;
}

/** Read a UTF-8 file relative to the repo root after asserting it exists. */
function readRepoFile(relPath) {
  return fs.readFileSync(resolveExisting(relPath), "utf8");
}

/** Write a file inside dist/, creating parent directories as needed. */
function writeDistFile(relPath, content) {
  const dest = path.join(DIST, relPath);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, content);
  return dest;
}

/** Copy a single repo file verbatim into dist/. */
function copyRepoFile(srcRelPath, destRelPath) {
  const src = resolveExisting(srcRelPath);
  const dest = path.join(DIST, destRelPath);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  return fs.statSync(dest).size;
}

/** Copy a directory recursively from the repo root into dist/. */
function copyRepoDir(srcRelDir, destRelDir) {
  const srcDir = resolveExisting(srcRelDir);
  const destDir = path.join(DIST, destRelDir);
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcRel = path.join(srcRelDir, entry.name);
    const destRel = path.join(destRelDir, entry.name);
    if (entry.isDirectory()) {
      copyRepoDir(srcRel, destRel);
    } else {
      copyRepoFile(srcRel, destRel);
    }
  }
}

/** Compute an 8-character SHA-256 content hash for cache-busted filenames. */
function contentHash(data) {
  return createHash("sha256").update(data).digest("hex").slice(0, 8);
}

/** Format a byte count into a human-readable KB string. */
function formatKB(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

/**
 * Minify JavaScript source with esbuild.transform.
 * Fails fast on syntax errors or top-level declaration collisions.
 *
 * @param {string} source - Concatenated classic script source.
 * @param {string} sourcefile - Label used in esbuild error messages.
 * @returns {Promise<string>} Minified JS output.
 */
async function minifyJs(source, sourcefile) {
  const result = await transform(source, {
    loader: "js",
    minify: true,
    target: "es2022",
    legalComments: "none",
    sourcefile,
  });
  return result.code;
}

/**
 * Minify CSS source with esbuild.transform.
 *
 * @param {string} source - Raw CSS text.
 * @param {string} sourcefile - Label used in esbuild error messages.
 * @returns {Promise<string>} Minified CSS output.
 */
async function minifyCss(source, sourcefile) {
  const result = await transform(source, {
    loader: "css",
    minify: true,
    legalComments: "none",
    sourcefile,
  });
  return result.code;
}

/**
 * Concatenate and minify a list of repo-relative JS files, allowing optional
 * in-memory substitutions for generated sources such as the production manifest.
 *
 * @param {string[]} relPaths - Ordered repo-relative JS file paths.
 * @param {Map<string, string>} [substitutions] - Map of relPath -> replacement source.
 * @param {string} label - Bundle label for diagnostics.
 * @returns {Promise<string>} Minified JS bundle.
 */
async function bundleFiles(relPaths, substitutions, label) {
  const parts = relPaths.map((relPath) => {
    if (substitutions && substitutions.has(relPath)) {
      return substitutions.get(relPath);
    }
    return readRepoFile(relPath);
  });
  return minifyJs(parts.join("\n;\n"), label);
}

/**
 * Evaluate src/reach-manifest.js in a minimal VM sandbox to extract
 * SHARED_SCENERY_SCRIPTS and REACH_MANIFEST and validate all referenced files.
 *
 * @returns {{ sharedScenery: string[], manifest: Record<string, { bakedField: string, deps: string[], scripts: string[], mainThreadActors: string[] }> }}
 */
function loadSourceManifest() {
  const source = readRepoFile("src/reach-manifest.js");
  const sandbox = { WeirPool: {} };
  vm.runInNewContext(source, sandbox, { filename: "src/reach-manifest.js" });
  const sharedScenery = sandbox.WeirPool.SHARED_SCENERY_SCRIPTS;
  const manifest = sandbox.WeirPool.REACH_MANIFEST;
  if (!Array.isArray(sharedScenery) || !manifest || typeof manifest !== "object") {
    throw new Error("Failed to extract SHARED_SCENERY_SCRIPTS or REACH_MANIFEST");
  }
  for (const script of sharedScenery) resolveExisting(script);
  for (const [id, entry] of Object.entries(manifest)) {
    if (!entry.bakedField) throw new Error(`Reach "${id}" is missing bakedField`);
    resolveExisting(entry.bakedField);
    for (const script of [...entry.deps, ...entry.scripts, ...entry.mainThreadActors]) {
      resolveExisting(script);
    }
  }
  return { sharedScenery, manifest };
}

/**
 * Compute topological order of a directed graph using Kahn's algorithm with
 * deterministic tie-breaking by insertion order.
 *
 * @param {string[]} nodes - Unique node IDs in deterministic order.
 * @param {Map<string, Set<string>>} edges - Directed adjacency map u -> Set(v).
 * @param {string} label - Graph label for cycle error messages.
 * @returns {string[]} Topologically ordered node IDs.
 */
function topoSort(nodes, edges, label) {
  const inDegree = new Map(nodes.map((node) => [node, 0]));
  for (const targets of edges.values()) {
    for (const target of targets) {
      inDegree.set(target, (inDegree.get(target) ?? 0) + 1);
    }
  }
  const queue = nodes.filter((node) => inDegree.get(node) === 0);
  const ordered = [];
  while (queue.length > 0) {
    const current = queue.shift();
    ordered.push(current);
    for (const next of edges.get(current) ?? []) {
      const remaining = inDegree.get(next) - 1;
      inDegree.set(next, remaining);
      if (remaining === 0) queue.push(next);
    }
  }
  if (ordered.length !== nodes.length) {
    throw new Error(`Cycle detected in ${label} dependency graph`);
  }
  return ordered;
}

/** Return true if targetChunk is reachable from startChunk in the quotient graph. */
function isChunkReachable(startChunk, targetChunk, chunkEdges) {
  if (startChunk === targetChunk) return true;
  const visited = new Set([startChunk]);
  const stack = [startChunk];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const next of chunkEdges.get(current) ?? []) {
      if (next === targetChunk) return true;
      if (!visited.has(next)) {
        visited.add(next);
        stack.push(next);
      }
    }
  }
  return false;
}

/**
 * Partition per-reach script sequences into deduplicated, order-preserving chunks
 * whose quotient graph is strictly acyclic.
 *
 * @param {Record<string, string[]>} sequencesByReach - Map of reachId -> ordered script paths.
 * @param {string} namePrefix - Prefix for chunk filenames (e.g. "chunk" or "actors").
 * @returns {{ chunks: Array<{ name: string, files: string[] }>, reachChunks: Record<string, string[]> }}
 */
function partitionSequences(sequencesByReach, namePrefix) {
  const nodes = [];
  const nodeSet = new Set();
  const edges = new Map();
  const preds = new Map();
  const consumers = new Map();

  for (const [reachId, seq] of Object.entries(sequencesByReach)) {
    const seenInReach = new Set();
    for (let i = 0; i < seq.length; i++) {
      const script = seq[i];
      if (seenInReach.has(script)) {
        throw new Error(`Duplicate script "${script}" in reach "${reachId}" (${namePrefix})`);
      }
      seenInReach.add(script);
      if (!nodeSet.has(script)) {
        nodeSet.add(script);
        nodes.push(script);
        edges.set(script, new Set());
        preds.set(script, new Set());
        consumers.set(script, new Set());
      }
      consumers.get(script).add(reachId);
      if (i > 0) {
        edges.get(seq[i - 1]).add(script);
        preds.get(script).add(seq[i - 1]);
      }
    }
  }

  if (nodes.length === 0) {
    const reachChunks = Object.fromEntries(Object.keys(sequencesByReach).map((id) => [id, []]));
    return { chunks: [], reachChunks };
  }

  const orderedNodes = topoSort(nodes, edges, namePrefix);
  const scriptToChunk = new Map();
  const chunkEdges = new Map();
  const latestChunkByKey = new Map();
  const chunkCountByKey = new Map();
  const chunks = [];

  for (const script of orderedNodes) {
    const key = [...consumers.get(script)].sort().join(",");
    const predChunks = new Set();
    for (const pred of preds.get(script)) {
      predChunks.add(scriptToChunk.get(pred));
    }

    const candidate = latestChunkByKey.get(key);
    let targetChunk = null;
    if (candidate) {
      let createsCycle = false;
      for (const predChunk of predChunks) {
        if (predChunk !== candidate && isChunkReachable(candidate, predChunk, chunkEdges)) {
          createsCycle = true;
          break;
        }
      }
      if (!createsCycle) targetChunk = candidate;
    }

    if (!targetChunk) {
      const count = (chunkCountByKey.get(key) ?? 0) + 1;
      chunkCountByKey.set(key, count);
      const baseSlug = key.replaceAll(",", "-");
      const name = count === 1 ? `${namePrefix}-${baseSlug}` : `${namePrefix}-${baseSlug}-${count}`;
      targetChunk = { name, files: [] };
      chunks.push(targetChunk);
      chunkEdges.set(targetChunk, new Set());
      latestChunkByKey.set(key, targetChunk);
    }

    targetChunk.files.push(script);
    scriptToChunk.set(script, targetChunk);
    for (const predChunk of predChunks) {
      if (predChunk !== targetChunk) {
        chunkEdges.get(predChunk).add(targetChunk);
      }
    }
  }

  const chunkNames = chunks.map((chunk) => chunk.name);
  const chunkByName = new Map(chunks.map((chunk) => [chunk.name, chunk]));
  const namedEdges = new Map(
    chunks.map((chunk) => [chunk.name, new Set([...chunkEdges.get(chunk)].map((c) => c.name))]),
  );
  const orderedChunkNames = topoSort(chunkNames, namedEdges, `${namePrefix} quotient`);
  const orderedChunks = orderedChunkNames.map((name) => chunkByName.get(name));

  const reachChunks = {};
  for (const [reachId, seq] of Object.entries(sequencesByReach)) {
    const needed = new Set(seq.map((script) => scriptToChunk.get(script).name));
    reachChunks[reachId] = orderedChunkNames.filter((name) => needed.has(name));
  }

  return { chunks: orderedChunks, reachChunks };
}

/**
 * Verify that expanding generated chunk URLs back to source files matches the
 * source manifest's exact file sets and preserves every directed ordering edge.
 *
 * @param {Record<string, string[]>} sourceSequences - Reach ID -> source script list.
 * @param {Record<string, string[]>} generatedUrls - Reach ID -> chunk URL list.
 * @param {Map<string, string[]>} chunkUrlToFiles - Chunk URL -> constituent source files.
 * @param {string} label - Diagnostic label.
 */
function assertManifestParity(sourceSequences, generatedUrls, chunkUrlToFiles, label) {
  for (const [reachId, expected] of Object.entries(sourceSequences)) {
    const expanded = [];
    for (const url of generatedUrls[reachId]) {
      const files = chunkUrlToFiles.get(url);
      if (!files) throw new Error(`Unknown chunk URL "${url}" in ${label} for reach "${reachId}"`);
      expanded.push(...files);
    }
    const expandedSet = new Set(expanded);
    const expectedSet = new Set(expected);
    if (expanded.length !== expandedSet.size) {
      throw new Error(`Duplicate script in expanded ${label} for reach "${reachId}"`);
    }
    if (expandedSet.size !== expectedSet.size) {
      throw new Error(
        `File count mismatch in ${label} for reach "${reachId}": expected ${expectedSet.size}, got ${expandedSet.size}`,
      );
    }
    for (const file of expectedSet) {
      if (!expandedSet.has(file)) {
        throw new Error(`Missing "${file}" in expanded ${label} for reach "${reachId}"`);
      }
    }
    const positions = new Map(expanded.map((file, idx) => [file, idx]));
    for (let i = 1; i < expected.length; i++) {
      const prev = expected[i - 1];
      const curr = expected[i];
      if (positions.get(prev) >= positions.get(curr)) {
        throw new Error(
          `Order violation in ${label} for reach "${reachId}": "${prev}" must precede "${curr}"`,
        );
      }
    }
  }
}

/**
 * Emit all deduplicated scenery chunks, actor chunks, shared-scenery chunk,
 * and per-reach reloadable baked-field payloads.
 *
 * @param {string[]} sharedScenery - Source SHARED_SCENERY_SCRIPTS list.
 * @param {Record<string, { bakedField: string, deps: string[], scripts: string[], mainThreadActors: string[] }>} sourceManifest
 * @returns {Promise<{ sharedUrl: string, prodManifest: Record<string, { bakedField: string, deps: string[], scripts: string[], mainThreadActors: string[] }>, chunkStats: Array<{ url: string, raw: number, gzip: number }> }>}
 */
async function emitReachChunksAndBakes(sharedScenery, sourceManifest) {
  const chunkStats = [];
  const chunkUrlToFiles = new Map();

  const sharedCode = await bundleFiles(sharedScenery, null, "shared-scenery.js");
  const sharedUrl = `assets/chunks/shared-scenery.${contentHash(sharedCode)}.js`;
  writeDistFile(sharedUrl, sharedCode);
  chunkStats.push({
    url: sharedUrl,
    raw: Buffer.byteLength(sharedCode),
    gzip: gzipSync(sharedCode).length,
  });

  const scenerySequences = Object.fromEntries(
    Object.entries(sourceManifest).map(([id, entry]) => [id, [...entry.deps, ...entry.scripts]]),
  );
  const actorSequences = Object.fromEntries(
    Object.entries(sourceManifest).map(([id, entry]) => [id, [...entry.mainThreadActors]]),
  );

  const sceneryPlan = partitionSequences(scenerySequences, "chunk");
  const actorPlan = partitionSequences(actorSequences, "actors");

  const sceneryNameToUrl = new Map();
  for (const chunk of sceneryPlan.chunks) {
    const code = await bundleFiles(chunk.files, null, `${chunk.name}.js`);
    const url = `assets/chunks/${chunk.name}.${contentHash(code)}.js`;
    writeDistFile(url, code);
    sceneryNameToUrl.set(chunk.name, url);
    chunkUrlToFiles.set(url, chunk.files);
    chunkStats.push({ url, raw: Buffer.byteLength(code), gzip: gzipSync(code).length });
  }

  const actorNameToUrl = new Map();
  for (const chunk of actorPlan.chunks) {
    const code = await bundleFiles(chunk.files, null, `${chunk.name}.js`);
    const url = `assets/chunks/${chunk.name}.${contentHash(code)}.js`;
    writeDistFile(url, code);
    actorNameToUrl.set(chunk.name, url);
    chunkUrlToFiles.set(url, chunk.files);
    chunkStats.push({ url, raw: Buffer.byteLength(code), gzip: gzipSync(code).length });
  }

  const prodManifest = {};
  const generatedSceneryUrls = {};
  const generatedActorUrls = {};

  for (const [id, entry] of Object.entries(sourceManifest)) {
    const bakedCode = await minifyJs(readRepoFile(entry.bakedField), entry.bakedField);
    const bakedUrl = `assets/baked-fields/${id}.${contentHash(bakedCode)}.js`;
    writeDistFile(bakedUrl, bakedCode);

    const sceneryUrls = sceneryPlan.reachChunks[id].map((name) => sceneryNameToUrl.get(name));
    const actorUrls = actorPlan.reachChunks[id].map((name) => actorNameToUrl.get(name));
    generatedSceneryUrls[id] = sceneryUrls;
    generatedActorUrls[id] = actorUrls;

    prodManifest[id] = {
      bakedField: bakedUrl,
      deps: [],
      scripts: sceneryUrls,
      mainThreadActors: actorUrls,
    };
  }

  assertManifestParity(scenerySequences, generatedSceneryUrls, chunkUrlToFiles, "scenery");
  assertManifestParity(actorSequences, generatedActorUrls, chunkUrlToFiles, "mainThreadActors");

  return { sharedUrl, prodManifest, chunkStats };
}

/** Generate the production reach-manifest JS source for inlining into core and worker bundles. */
function buildManifestSource(sharedUrl, prodManifest, workerUrl) {
  const lines = [];
  if (workerUrl) {
    lines.push(`WeirPool.WORKER_URL = ${JSON.stringify(workerUrl)};`);
  }
  lines.push(`WeirPool.SHARED_SCENERY_SCRIPTS = ${JSON.stringify([sharedUrl])};`);
  lines.push(`WeirPool.REACH_MANIFEST = ${JSON.stringify(prodManifest)};`);
  return lines.join("\n");
}

/**
 * Parse src/reach-worker.js, emit worker-core, worker-scenery, and the
 * content-hashed worker entrypoint dist/src/reach-worker.<hash>.js.
 *
 * @param {string} threeUrl - Dist-relative URL of hashed three.min.js.
 * @param {string} workerManifestSource - Generated manifest source for worker-core.
 * @returns {Promise<{ workerUrl: string, workerCore: { url: string, raw: number, gzip: number }, workerScenery: { url: string, raw: number, gzip: number } }>}
 */
async function emitWorkerBundles(threeUrl, workerManifestSource) {
  const workerSource = readRepoFile("src/reach-worker.js");
  const corePattern = /(const WORKER_CORE_SCRIPTS\s*=\s*)(\[[\s\S]*?\])(;)/;
  const sceneryPattern = /(const WORKER_SCENERY_SCRIPTS\s*=\s*)(\[[\s\S]*?\])(;)/;
  const coreMatch = workerSource.match(corePattern);
  const sceneryMatch = workerSource.match(sceneryPattern);
  if (!coreMatch || !sceneryMatch) {
    throw new Error("Failed to parse WORKER_CORE_SCRIPTS or WORKER_SCENERY_SCRIPTS");
  }

  const coreList = vm.runInNewContext(coreMatch[2]);
  const sceneryList = vm.runInNewContext(sceneryMatch[2]);
  if (!Array.isArray(coreList) || !Array.isArray(sceneryList)) {
    throw new Error("Worker script lists did not evaluate to arrays");
  }

  const coreRepoPaths = [];
  let foundThree = false;
  let foundManifest = false;
  for (const script of coreList) {
    if (script === "../vendor/three.min.js") {
      foundThree = true;
      continue;
    }
    const repoPath = `src/${script}`;
    resolveExisting(repoPath);
    if (script === "reach-manifest.js") foundManifest = true;
    coreRepoPaths.push(repoPath);
  }
  if (!foundThree || !foundManifest) {
    throw new Error(
      "WORKER_CORE_SCRIPTS must include ../vendor/three.min.js and reach-manifest.js",
    );
  }

  const sceneryRepoPaths = sceneryList.map((script) => {
    const repoPath = `src/${script}`;
    resolveExisting(repoPath);
    return repoPath;
  });

  const workerCoreCode = await bundleFiles(
    coreRepoPaths,
    new Map([["src/reach-manifest.js", workerManifestSource]]),
    "worker-core.js",
  );
  const workerCoreUrl = `assets/worker-core.${contentHash(workerCoreCode)}.js`;
  writeDistFile(workerCoreUrl, workerCoreCode);

  const workerSceneryCode = await bundleFiles(sceneryRepoPaths, null, "worker-scenery.js");
  const workerSceneryUrl = `assets/worker-scenery.${contentHash(workerSceneryCode)}.js`;
  writeDistFile(workerSceneryUrl, workerSceneryCode);

  const rewrittenWorker = workerSource
    .replace(corePattern, `$1${JSON.stringify([`../${threeUrl}`, `../${workerCoreUrl}`])}$3`)
    .replace(sceneryPattern, `$1${JSON.stringify([`../${workerSceneryUrl}`])}$3`);
  const minifiedWorker = await minifyJs(rewrittenWorker, "src/reach-worker.js");
  const workerUrl = `src/reach-worker.${contentHash(minifiedWorker)}.js`;
  writeDistFile(workerUrl, minifiedWorker);

  return {
    workerUrl,
    workerCore: {
      url: workerCoreUrl,
      raw: Buffer.byteLength(workerCoreCode),
      gzip: gzipSync(workerCoreCode).length,
    },
    workerScenery: {
      url: workerSceneryUrl,
      raw: Buffer.byteLength(workerSceneryCode),
      gzip: gzipSync(workerSceneryCode).length,
    },
  };
}

/**
 * Parse index.html, emit assets/core.<hash>.js, and write rewritten dist/index.html.
 *
 * @param {string} styleUrl - Dist-relative URL of minified stylesheet.
 * @param {string} threeUrl - Dist-relative URL of hashed three.min.js.
 * @param {string} mainManifestSource - Generated manifest source including WORKER_URL.
 * @returns {Promise<{ url: string, raw: number, gzip: number, bootScriptCount: number }>}
 */
async function emitIndexAndCore(styleUrl, threeUrl, mainManifestSource) {
  const html = readRepoFile("index.html");
  if (!html.includes('href="style.css"')) {
    throw new Error('index.html is missing href="style.css"');
  }

  const scriptTagRegex = /[ \t]*<script src="([^"]+)"><\/script>\r?\n?/g;
  const matches = [...html.matchAll(scriptTagRegex)];
  if (matches.length === 0) {
    throw new Error("No external <script src=...> tags found in index.html");
  }

  const bootPaths = matches.map((match) => match[1]);
  for (const relPath of bootPaths) resolveExisting(relPath);
  if (!bootPaths.includes("vendor/three.min.js")) {
    throw new Error("index.html is missing vendor/three.min.js");
  }
  if (!bootPaths.includes("src/reach-manifest.js")) {
    throw new Error("index.html is missing src/reach-manifest.js");
  }

  const firstMatch = matches[0];
  const lastMatch = matches[matches.length - 1];
  const blockStart = firstMatch.index;
  const blockEnd = lastMatch.index + lastMatch[0].length;
  const rawBlock = html.slice(blockStart, blockEnd);
  if (rawBlock.replace(scriptTagRegex, "").trim() !== "") {
    throw new Error("Unexpected non-script content between boot <script> tags in index.html");
  }

  const corePaths = bootPaths.filter((relPath) => relPath !== "vendor/three.min.js");
  const coreCode = await bundleFiles(
    corePaths,
    new Map([["src/reach-manifest.js", mainManifestSource]]),
    "core.js",
  );
  const coreUrl = `assets/core.${contentHash(coreCode)}.js`;
  writeDistFile(coreUrl, coreCode);

  const indentMatch = firstMatch[0].match(/^([ \t]*)/);
  const indent = indentMatch ? indentMatch[1] : "";
  const replacementBlock =
    `${indent}<script src="${threeUrl}"></script>\n` +
    `${indent}<script src="${coreUrl}"></script>\n`;

  const rewrittenHtml =
    html.slice(0, blockStart).replace('href="style.css"', `href="${styleUrl}"`) +
    replacementBlock +
    html.slice(blockEnd);

  writeDistFile("index.html", rewrittenHtml);

  return {
    url: coreUrl,
    raw: Buffer.byteLength(coreCode),
    gzip: gzipSync(coreCode).length,
    bootScriptCount: bootPaths.length,
  };
}

/** Run the full production build into dist/. */
async function main() {
  const startMs = performance.now();
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  copyRepoFile("CNAME", "CNAME");
  writeDistFile(".nojekyll", "");
  copyRepoDir("images", "images");
  copyRepoFile("vendor/three.LICENSE", "vendor/three.LICENSE");

  const threeBytes = fs.readFileSync(resolveExisting("vendor/three.min.js"));
  const threeUrl = `vendor/three.${contentHash(threeBytes)}.min.js`;
  writeDistFile(threeUrl, threeBytes);

  const styleCss = await minifyCss(readRepoFile("style.css"), "style.css");
  const styleUrl = `assets/style.${contentHash(styleCss)}.css`;
  writeDistFile(styleUrl, styleCss);

  const birdsongCode = await minifyJs(
    readRepoFile("src/birdsong-recordings.js"),
    "src/birdsong-recordings.js",
  );
  writeDistFile("src/birdsong-recordings.js", birdsongCode);

  const { sharedScenery, manifest } = loadSourceManifest();
  const { sharedUrl, prodManifest, chunkStats } = await emitReachChunksAndBakes(
    sharedScenery,
    manifest,
  );

  const workerManifestSource = buildManifestSource(sharedUrl, prodManifest, null);
  const workerBundle = await emitWorkerBundles(threeUrl, workerManifestSource);

  const mainManifestSource = buildManifestSource(sharedUrl, prodManifest, workerBundle.workerUrl);
  const coreBundle = await emitIndexAndCore(styleUrl, threeUrl, mainManifestSource);

  const totalChunkRaw = chunkStats.reduce((sum, item) => sum + item.raw, 0);
  const totalChunkGzip = chunkStats.reduce((sum, item) => sum + item.gzip, 0);
  const elapsedMs = Math.round(performance.now() - startMs);

  console.log(`Built dist/ in ${elapsedMs} ms (${coreBundle.bootScriptCount} boot scripts -> 2):`);
  console.log(
    `  ${coreBundle.url}: ${formatKB(coreBundle.raw)} raw (${formatKB(coreBundle.gzip)} gzip)`,
  );
  console.log(
    `  ${workerBundle.workerCore.url}: ${formatKB(workerBundle.workerCore.raw)} raw (${formatKB(workerBundle.workerCore.gzip)} gzip)`,
  );
  console.log(
    `  ${workerBundle.workerScenery.url}: ${formatKB(workerBundle.workerScenery.raw)} raw (${formatKB(workerBundle.workerScenery.gzip)} gzip)`,
  );
  console.log(
    `  ${chunkStats.length} lazy chunks: ${formatKB(totalChunkRaw)} raw (${formatKB(totalChunkGzip)} gzip)`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
