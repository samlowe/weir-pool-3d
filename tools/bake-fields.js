/*
 * Zero-dependency browser tool for baking and verifying per-reach clearance and current files in src/baked-fields/.
 * Served over http like tools/world-check.html.
 */
window.bakeFieldsTool = (() => {
  const CORE_SCRIPTS = [
    "vendor/three.min.js",
    "src/map-data.js",
    "src/util.js",
    "src/tiles.js",
    "src/map-data/radnor.js",
    "src/map-data/eel-pie.js",
    "src/map-data/ham-house.js",
    "src/map-data/petersham.js",
    "src/map-data/richmond.js",
    "src/map-data/richmond-town.js",
    "src/map-data/richmond-riverside.js",
    "src/boat-shapes.js",
    "src/boat-fittings.js",
    "src/cruiser-models.js",
    "src/narrowboats.js",
    "src/barges.js",
    "src/working-boats.js",
    "src/passenger-boats.js",
    "src/houseboats.js",
    "src/sailing-dinghies.js",
    "src/moorings.js",
    "src/radnor-moorings.js",
    "src/eel-pie-moorings.js",
    "src/eel-pie-riverside-moorings.js",
    "src/ham-house-moorings.js",
    "src/petersham-moorings.js",
    "src/richmond-crossings.js",
    "src/racing-kayaks.js",
    "src/peggy-jean.js",
    "src/richmond-moorings.js",
    "src/richmond-back-channel.js",
    "src/reaches.js",
    "src/tiled-field.js",
    "src/clearance-field.js",
    "src/baked-fields.js",
    "src/world.js",
    "src/reach-flow.js",
    "src/river-flow.js",
  ];

  const logElement = document.getElementById("log");

  /** Append a status line to the log view. */
  function writeLog(line) {
    if (logElement) logElement.textContent += `\n${line}`;
  }

  /** Load a script relative to the repository root. */
  const loadScript = (src) =>
    new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = `../${src}`;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`Could not load ${src}`));
      document.head.append(script);
    });

  /** Load core scripts without pre-baked data so everything is computed fresh from source geometry. */
  async function loadCore() {
    for (const src of CORE_SCRIPTS) await loadScript(src);
    if (logElement) logElement.textContent = "Ready. Click Bake or Check.";
  }

  /**
   * Compute and encode all per-reach baked files plus coarse.js and manifest.js.
   * @returns {Record<string, string>} Map of filename (e.g. "weir.js") to JS source text.
   */
  function bakeAll() {
    const { world, riverFlow, bakedFields, clearanceField, reaches, tiles, util } = WeirPool;
    const span = tiles.SIZE + 2;
    const allReaches = reaches.all();
    const lastReach = allReaches[allReaches.length - 1];
    const { measuredReaches, coarseAreas, drawAllWater, describeAsLast, exportClearance } =
      world.bakingInfo;
    const { flowInputsFor, leavingProfiles, exportCurrent } = riverFlow.bakingInfo;

    const coarseArea = clearanceField.coarseAreaOf(coarseAreas);
    const coarseMeasured = clearanceField.measure(coarseArea, drawAllWater, undefined, {
      cell: clearanceField.COARSE_CELL,
    });
    const coarseFp = bakedFields.fingerprintDrawing(
      coarseArea,
      1 / clearanceField.COARSE_CELL,
      drawAllWater,
      null,
      { kind: "coarse" },
    );
    const coarseEncoded = bakedFields.encodeClearance(
      coarseMeasured.values,
      coarseArea.columns,
      coarseArea.rows,
      clearanceField.COARSE_CELL,
    );

    const manifestReaches = {};
    const reachPayloads = {};
    const bakeIdHash = bakedFields.createHash();
    bakeIdHash.add(coarseFp);

    for (let i = 0; i < allReaches.length; i++) {
      const reach = allReaches[i];
      const desc = measuredReaches[i];
      world.ensureReach(reach.id);
      util.finishSteps(riverFlow.ensureReach(reach.id));

      const clearanceFp = bakedFields.fingerprintReachClearance(desc);
      const flowInputsFp = bakedFields.fingerprintFlowInputs(reach.id, flowInputsFor(reach.id));
      const prevId = i > 0 ? allReaches[i - 1].id : null;
      const upstreamLeavingHash = prevId ? manifestReaches[prevId].leavingHash : "";
      const currentFp = bakedFields.combineCurrentFingerprint(
        clearanceFp,
        flowInputsFp,
        upstreamLeavingHash,
      );
      const leavingEntries = [...(leavingProfiles.get(reach.id)?.entries() ?? [])].sort(
        (a, b) => a[0] - b[0],
      );
      const leavingHash = bakedFields.hashLeaving(leavingEntries);

      const exportedClearance = exportClearance(reach.id);
      const encodedClearance = {
        columns: exportedClearance.columns,
        rows: exportedClearance.rows,
        minX: exportedClearance.minX,
        minZ: exportedClearance.minZ,
        tiles: exportedClearance.tiles.map(([col, row, values]) => [
          col,
          row,
          bakedFields.encodeClearance(values, span, span, 1),
        ]),
      };

      const exportedCurrent = exportCurrent(reach.id);
      const encodedCurrent = {
        columns: exportedCurrent.columns,
        rows: exportedCurrent.rows,
        minX: exportedCurrent.minX,
        minZ: exportedCurrent.minZ,
        tiles: exportedCurrent.tiles.map(([col, row, values]) => [
          col,
          row,
          bakedFields.encodeCurrent(values, span, span),
        ]),
      };

      let encodedAsLast = null;
      let asLastFp = null;
      const asLastDesc = reach.id === "weir" ? null : describeAsLast(reach.id);
      if (asLastDesc) {
        asLastFp = bakedFields.fingerprintDrawing(
          asLastDesc.area,
          1,
          asLastDesc.drawWater,
          asLastDesc.drawObstacles,
          {
            id: reach.id,
            kind: "asLast",
            answersFor: asLastDesc.answersFor,
            tiles: asLastDesc.tiles,
          },
        );
        const asLastField = clearanceField.create([asLastDesc]);
        const exported = asLastField.exportPart(reach.id);
        encodedAsLast = {
          columns: exported.columns,
          rows: exported.rows,
          minX: exported.minX,
          minZ: exported.minZ,
          tiles: exported.tiles.map(([col, row, values]) => [
            col,
            row,
            bakedFields.encodeClearance(values, span, span, 1),
          ]),
        };
      }

      manifestReaches[reach.id] = {
        clearance: clearanceFp,
        flowInputs: flowInputsFp,
        ...(asLastFp ? { asLast: asLastFp } : {}),
        current: currentFp,
        leavingHash,
      };
      bakeIdHash.add(manifestReaches[reach.id]);

      reachPayloads[reach.id] = {
        format: bakedFields.FORMAT,
        reachId: reach.id,
        fingerprints: {
          clearance: clearanceFp,
          ...(asLastFp ? { asLast: asLastFp } : {}),
          current: currentFp,
        },
        upstreamLeavingHash,
        leavingHash,
        leaving: leavingEntries,
        clearance: encodedClearance,
        ...(encodedAsLast ? { asLast: encodedAsLast } : {}),
        current: encodedCurrent,
        ...(reach === lastReach ? { outflow: { ...riverFlow.outflow } } : {}),
      };
    }

    const bakeId = bakeIdHash.hex();
    const manifest = {
      format: bakedFields.FORMAT,
      bakeId,
      browser: navigator.userAgent,
      coarseFingerprint: coarseFp,
      reaches: manifestReaches,
    };
    const coarsePayload = {
      format: bakedFields.FORMAT,
      bakeId,
      fingerprint: coarseFp,
      data: coarseEncoded,
    };

    const files = {};
    const header = "/* Generated by tools/bake-fields.html. Do not edit by hand. */\n";
    files["manifest.js"] =
      `${header}window.WeirPool = window.WeirPool || {};\nWeirPool.BAKED_MANIFEST = ${JSON.stringify(manifest)};\n`;
    files["coarse.js"] =
      `${header}window.WeirPool = window.WeirPool || {};\nWeirPool.BAKED_FIELDS = WeirPool.BAKED_FIELDS || {};\nWeirPool.BAKED_FIELDS.coarse = ${JSON.stringify(coarsePayload)};\n`;
    for (const [id, payload] of Object.entries(reachPayloads)) {
      payload.bakeId = bakeId;
      files[`${id}.js`] =
        `${header}window.WeirPool = window.WeirPool || {};\nWeirPool.BAKED_FIELDS = WeirPool.BAKED_FIELDS || {};\nWeirPool.BAKED_FIELDS[${JSON.stringify(id)}] = ${JSON.stringify(payload)};\n`;
    }
    return files;
  }

  /** Trigger browser downloads for all generated baked files. */
  function downloadFiles(files) {
    for (const [name, content] of Object.entries(files)) {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([content], { type: "application/javascript" }));
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 2000);
    }
  }

  const ready = loadCore();

  document.getElementById("bake")?.addEventListener("click", async () => {
    await ready;
    writeLog("Baking all reaches...");
    const start = performance.now();
    const files = bakeAll();
    const totalKB = Math.round(
      Object.values(files).reduce((sum, text) => sum + text.length, 0) / 1024,
    );
    writeLog(
      `Baked ${Object.keys(files).length} files (${totalKB} KB) in ${Math.round(performance.now() - start)} ms.`,
    );
    downloadFiles(files);
  });

  document.getElementById("check")?.addEventListener("click", async () => {
    await ready;
    writeLog("Checking existing src/baked-fields/...");
    const fresh = bakeAll();
    const allIds = WeirPool.reaches.all().map(({ id }) => id);
    try {
      await loadScript("src/baked-fields/manifest.js");
      await loadScript("src/baked-fields/coarse.js");
      for (const id of allIds) await loadScript(`src/baked-fields/${id}.js`);
    } catch (error) {
      writeLog(`FAIL: ${error.message}`);
      return;
    }
    const freshManifest = JSON.parse(fresh["manifest.js"].match(/= (\{.*\});/s)[1]);
    const problems = [];
    if (WeirPool.BAKED_MANIFEST?.bakeId !== freshManifest.bakeId)
      problems.push("manifest bakeId mismatch");
    const { bakedFields, clearanceField, tiles, world } = WeirPool;
    const span = tiles.SIZE + 2;
    try {
      const coarseArea = clearanceField.coarseAreaOf(world.bakingInfo.coarseAreas);
      bakedFields.decodeClearance(
        WeirPool.BAKED_FIELDS?.coarse?.data,
        coarseArea.columns,
        coarseArea.rows,
        clearanceField.COARSE_CELL,
      );
    } catch (error) {
      problems.push(`coarse.js: ${error.message}`);
    }
    for (const id of allIds) {
      const baked = WeirPool.BAKED_FIELDS?.[id];
      const expected = freshManifest.reaches[id];
      if (!baked || baked.bakeId !== freshManifest.bakeId) {
        problems.push(`${id}.js: missing or bakeId mismatch`);
        continue;
      }
      if (!bakedFields.isValidLeaving(baked.leaving, expected.leavingHash))
        problems.push(`${id}.js: invalid leaving profile`);
      for (const [label, section, isCurrent] of [
        ["clearance", baked.clearance, false],
        ["current", baked.current, true],
        ...(expected.asLast ? [["asLast", baked.asLast, false]] : []),
      ]) {
        if (!bakedFields.isValidTileSection(section)) {
          problems.push(`${id}.js: invalid ${label} section`);
          continue;
        }
        try {
          for (const [, , text] of section.tiles) {
            if (isCurrent) bakedFields.decodeCurrent(text, span, span);
            else bakedFields.decodeClearance(text, span, span, 1);
          }
        } catch (error) {
          problems.push(`${id}.js: ${label} decode failed (${error.message})`);
        }
      }
    }
    writeLog(
      problems.length === 0
        ? "PASS: All baked fields and payloads match current river geometry and flow."
        : `FAIL:\n- ${problems.join("\n- ")}`,
    );
  });

  return { ready, bakeAll };
})();
