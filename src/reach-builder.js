/*
 * Single lifecycle owner for the reaches past the weir's: lazy script & bake loading, field readiness, rolling
 * water-field pool slots, tidal water surfaces, procedural scenery building, staging, and eviction.
 */

/**
 * Create the lifecycle controller for all reaches.
 * @param {object} game Scene and water callbacks.
 * @returns {object} Reach lifecycle controls.
 */
WeirPool.createReachBuilder = (game) => {
  const { reaches, riverFlow, reachLoader, bakedFields, util } = WeirPool;
  /** Seconds that the Worker has to start once the page's own start-up is over, before the main thread does without it. */
  const WORKER_READY_SECONDS = 8;
  /** Seconds that the Worker has to build one reach, before the main thread does without it. */
  const WORKER_BUILD_SECONDS = 15;
  /** Milliseconds before scenery scripts that failed to load are tried again, for a reach that boats can already enter. */
  const SCENERY_RETRY_MS = 20000;
  const STATES_WITH_FIELDS = new Set(["fields-ready", "building", "staging", "resident"]);
  const STATES_WITHOUT_ASSETS = new Set(["unloaded", "loading", "failed"]);
  const [weirReach, ...lowerReaches] = reaches.all();
  const allReaches = reaches.all();
  const entries = new Map(
    lowerReaches.map(({ id, bounds }, index) => [
      id,
      {
        id,
        bounds,
        index,
        state: "unloaded",
        generation: 0,
        steps: null,
        sceneryFactory: null,
        useMainThread: false,
        /** Settles once the Worker has finished with the reach, whether or not it built it. */
        workerPromise: null,
        /** Whether scenery scripts are "loading" for the main thread to build a reach with fields, or have "failed" to. */
        sceneryLoad: null,
      },
    ]),
  );
  let isImmediate = false;
  let activePlace = { x: 0, z: 0 };
  let activeSimulateRadius = 1400;
  let worker = null;
  let workerReady = false;
  let workerShared = null;
  let workerRequestId = 0;
  const workerBuilt = new Set();
  const workerFallbacks = new Set();
  /** Builds sent to the Worker, oldest first, which is the order it takes them in. */
  const inFlightWorker = new Map();
  let workerReadyPromise = Promise.resolve(false);
  let settleWorkerReady = () => {};
  let stopReadyTimer = null;
  let stopBuildTimer = () => {};

  /** Tell whether a reach's fields are in place, so that boats can be simulated in it. */
  const hasFields = (entry) => STATES_WITH_FIELDS.has(entry.state);

  /** Tell whether the Worker is expected to build a reach, though it may still be starting. */
  const canUseWorkerFor = (entry) =>
    Boolean(worker && !entry.useMainThread && WeirPool.REACH_MANIFEST?.[entry.id]);

  /**
   * Call a function after so many seconds in which the page could have heard from the Worker. However long a frame holds the page
   * up, as when shaders are first compiled, it counts as one second, so that a message waiting behind it is heard first.
   * @param {number} seconds How long to wait.
   * @param {() => void} onExpiry What to call.
   * @returns {() => void} Stops waiting.
   */
  function startTimer(seconds, onExpiry) {
    let left = seconds;
    const interval = setInterval(() => {
      left--;
      if (left > 0) return;
      clearInterval(interval);
      onExpiry();
    }, 1000);
    return () => clearInterval(interval);
  }

  /** Start timing the build that the Worker is busy with, if any. Those behind it wait their turn untimed. */
  function restartBuildTimer() {
    stopBuildTimer();
    if (inFlightWorker.size)
      stopBuildTimer = startTimer(WORKER_BUILD_SECONDS, () =>
        abandonWorker("a build took too long"),
      );
  }

  /** Let whoever awaits a reach's Worker build carry on, however it ended. */
  function settleBuild({ entry, promise, resolve }) {
    if (entry.workerPromise === promise) entry.workerPromise = null;
    resolve();
  }

  /** Leave a reach that the Worker could not build to the main thread. */
  function returnToMainThread(entry) {
    workerFallbacks.add(entry.id);
    entry.useMainThread = true;
    entry.steps = null;
    entry.state = "fields-ready";
  }

  /** Do without the Worker from now on, leaving everything it had still to build to the main thread. */
  function abandonWorker(reason) {
    if (!worker) return;
    console.warn("Reach worker failed; using main-thread fallback:", reason);
    worker.terminate();
    worker = null;
    workerReady = false;
    stopReadyTimer?.();
    const unfinished = [...inFlightWorker.values()];
    inFlightWorker.clear();
    restartBuildTimer();
    for (const build of unfinished) {
      const { entry, gen } = build;
      if (entry.generation === gen && entry.state === "building") returnToMainThread(entry);
      settleBuild(build);
    }
    settleWorkerReady(false);
  }

  /**
   * Wait until the Worker can build, giving up on it if it does not start in time. Call it only once the page's own start-up is
   * over, as until then the page cannot hear that the Worker is ready.
   * @returns {Promise<boolean>} Whether the Worker can build.
   */
  function waitForWorkerReady() {
    if (worker && !workerReady)
      stopReadyTimer ??= startTimer(WORKER_READY_SECONDS, () => abandonWorker("it did not start"));
    return workerReadyPromise;
  }

  /** Turn what the Worker built for a reach into scenery, and stage it. */
  function receiveBuild({ entry, gen }, data) {
    if (entry.generation !== gen || entry.state !== "building") return;
    if (data.type === "error") {
      console.warn(
        `Worker build failed for ${entry.id}, falling back to main thread:`,
        data.message,
      );
      returnToMainThread(entry);
      return;
    }
    try {
      const scenery = WeirPool.reachHydrate.hydrateReach(entry.id, data.payload, workerShared);
      workerBuilt.add(entry.id);
      entry.state = "staging";
      game.addScenery(scenery, { immediate: false, id: entry.id });
    } catch (error) {
      console.warn(`Worker hydration failed for ${entry.id}, falling back to main thread:`, error);
      returnToMainThread(entry);
    }
  }

  /** Start the procedural reach-building Web Worker when supported (falling back to main thread on file://). */
  function initWorker(shared) {
    workerShared = shared;
    if (
      typeof Worker === "undefined" ||
      typeof OffscreenCanvas === "undefined" ||
      location.protocol === "file:" ||
      !WeirPool.reachHydrate
    )
      return;
    try {
      worker = new Worker(WeirPool.WORKER_URL ?? "src/reach-worker.js");
    } catch {
      worker = null;
      return;
    }
    workerReadyPromise = new Promise((resolve) => (settleWorkerReady = resolve));
    worker.onmessage = ({ data }) => {
      if (data.type === "ready") {
        workerReady = true;
        stopReadyTimer?.();
        settleWorkerReady(true);
        return;
      }
      const build = inFlightWorker.get(data.requestId);
      if (!build) return;
      inFlightWorker.delete(data.requestId);
      restartBuildTimer();
      receiveBuild(build, data);
      settleBuild(build);
    };
    worker.onerror = (event) => abandonWorker(event.message);
    const { world } = WeirPool;
    worker.postMessage({
      type: "init",
      effects: WeirPool.effects.allowedNames(),
      worldSnapshot: {
        LEVELS: world.LEVELS,
        BANK_PROFILES: world.BANK_PROFILES,
        DOWNSTREAM_SEAM: world.DOWNSTREAM_SEAM,
        TRACKSIDE_SPOTS: WeirPool.TRACKSIDE_SPOTS,
        tidalWater: world.tidalWater,
        downstreamWater: world.downstreamWater,
        upperWater: world.upperWater,
        locks: world.locks,
        untiledWater: world.untiledWater,
      },
      speciesBuffers: WeirPool.reachHydrate.serializeSpecies(shared.species),
      bankPictures: WeirPool.banks.copyPictures(shared.bankMaterials),
    });
  }

  /** Dispatch an off-thread Worker build for a reach already at fields-ready. */
  function dispatchWorkerBuild(entry) {
    const gen = entry.generation;
    const requestId = ++workerRequestId;
    const clearanceExport = WeirPool.world.bakingInfo.exportClearance(entry.id);
    const clearancePart = clearanceExport
      ? {
          meta: {
            columns: clearanceExport.columns,
            rows: clearanceExport.rows,
            minX: clearanceExport.minX,
            minZ: clearanceExport.minZ,
          },
          tiles: clearanceExport.tiles.map(([col, row, values]) => [col, row, values.slice()]),
        }
      : null;
    let asLastPart = null;
    const asLastDesc = WeirPool.world.bakingInfo.describeAsLast(entry.id);
    if (asLastDesc) {
      const manifest = WeirPool.BAKED_MANIFEST;
      const fullBaked = WeirPool.BAKED_FIELDS?.[entry.id];
      const baked = fullBaked?.asLast;
      const expectedFp = manifest?.reaches?.[entry.id]?.asLast;
      let decodedFromBake = false;
      if (
        baked &&
        WeirPool.bakedFields?.isValidTileSection(baked) &&
        fullBaked.format === WeirPool.bakedFields.FORMAT &&
        fullBaked.bakeId === manifest?.bakeId &&
        fullBaked.fingerprints?.asLast === expectedFp
      ) {
        const liveFp = WeirPool.bakedFields.fingerprintDrawing(
          asLastDesc.area,
          1,
          asLastDesc.drawWater,
          asLastDesc.drawObstacles,
          {
            id: entry.id,
            kind: "asLast",
            answersFor: asLastDesc.answersFor,
            tiles: asLastDesc.tiles,
          },
        );
        if (liveFp === expectedFp) {
          try {
            const span = WeirPool.tiles.SIZE + 2;
            asLastPart = {
              meta: {
                area: asLastDesc.answersFor,
                columns: baked.columns,
                rows: baked.rows,
                minX: baked.minX,
                minZ: baked.minZ,
              },
              tiles: baked.tiles.map(([col, row, text]) => [
                col,
                row,
                WeirPool.bakedFields.decodeClearance(text, span, span, 1),
              ]),
            };
            decodedFromBake = true;
          } catch (error) {
            console.warn(`Malformed baked asLast for ${entry.id}, recomputing:`, error.message);
          }
        }
      }
      if (!decodedFromBake) {
        const fresh = WeirPool.clearanceField.create([asLastDesc]).exportPart(entry.id);
        if (fresh) {
          asLastPart = {
            meta: {
              area: asLastDesc.answersFor,
              columns: fresh.columns,
              rows: fresh.rows,
              minX: fresh.minX,
              minZ: fresh.minZ,
            },
            tiles: fresh.tiles.map(([col, row, values]) => [col, row, values.slice()]),
          };
        }
      }
    }
    entry.state = "building";
    entry.steps = null;
    let resolve;
    entry.workerPromise = new Promise((settle) => (resolve = settle));
    inFlightWorker.set(requestId, { entry, gen, promise: entry.workerPromise, resolve });
    if (inFlightWorker.size === 1) restartBuildTimer();
    worker.postMessage({ type: "build", id: entry.id, requestId, clearancePart, asLastPart });
  }

  /** Find how far a place is from a reach bounding box, in metres. */
  const distanceTo = ({ minX, maxX, minZ, maxZ }, { x, z }) =>
    Math.hypot(x - util.clamp(x, minX, maxX), z - util.clamp(z, minZ, maxZ));

  /**
   * Stop waiting for the Worker to build a reach, whose scenery will be ignored when it comes. The build stays in the queue, as the
   * Worker is still busy with it.
   */
  function disownWorkerBuild(entry) {
    for (const build of inFlightWorker.values())
      if (build.promise === entry.workerPromise) settleBuild(build);
  }

  /** Evict a single lower reach across every state (loading, ready-to-build, fields-ready, building, staging, resident). */
  function evict(id) {
    const entry = entries.get(id);
    if (!entry || entry.state === "unloaded") return;
    entry.generation++;
    entry.steps = null;
    entry.sceneryLoad = null;
    disownWorkerBuild(entry);
    WeirPool.world.setReachSimulated(id, false);
    game.removeReach(id);
    entry.state = "unloaded";
  }

  /**
   * Ensure enough free rolling-pool slots exist before claiming a reach by evicting farthest non-adjacent reaches first.
   * @param {string} id Reach about to claim slots.
   * @param {{x: number, z: number}} place Reference boat position.
   * @param {number} simulateRadius Protected simulation window radius.
   */
  function ensureRoomFor(id, place, simulateRadius) {
    const needed = game.tileCountFor(id);
    if (game.freeSlotCount() >= needed) return;
    const targetEntry = entries.get(id);
    const targetIndex = targetEntry ? targetEntry.index : -1;
    const candidates = [];
    if (id !== "weir" && game.isClaimed("weir")) {
      candidates.push({
        id: "weir",
        dist: distanceTo(weirReach.bounds, place),
        isAdjacent: targetIndex === 0,
      });
    }
    for (const entry of entries.values()) {
      if (entry.id === id || !game.isClaimed(entry.id)) continue;
      candidates.push({
        id: entry.id,
        dist: distanceTo(entry.bounds, place),
        isAdjacent: Math.abs(entry.index - targetIndex) <= 1,
      });
    }
    candidates.sort((a, b) => b.dist - a.dist);
    for (const pass of [(c) => c.dist > simulateRadius, (c) => !c.isAdjacent && c.dist > 0]) {
      for (const candidate of candidates) {
        if (game.freeSlotCount() >= needed) return;
        if (!pass(candidate)) continue;
        if (candidate.id === "weir") game.releaseReach("weir");
        else evict(candidate.id);
      }
    }
  }

  /** Evict all lower reaches (and weir's GPU fieldTiles slots) beyond evictRadius from place. */
  function evictFar(place, evictRadius) {
    if (!Number.isFinite(evictRadius)) return;
    for (const entry of entries.values()) {
      if (entry.state !== "unloaded" && distanceTo(entry.bounds, place) > evictRadius)
        evict(entry.id);
    }
    if (distanceTo(weirReach.bounds, place) > evictRadius && game.isClaimed("weir"))
      game.releaseReach("weir");
  }

  /** Re-claim weir's GPU fieldTiles slots when the boat returns within simulateRadius. */
  function ensureWeirClaimed(place, simulateRadius) {
    if (distanceTo(weirReach.bounds, place) <= simulateRadius && !game.isClaimed("weir")) {
      ensureRoomFor("weir", place, simulateRadius);
      util.finishSteps(game.claimReach("weir"));
    }
  }

  /** List everything that loadAssetsFor is about to load for a reach, for the browser to fetch at once. */
  const listAssets = (entry, { includeScenery }) => [
    ...reachLoader.listReachScripts(entry.id, { includeScenery }),
    ...[WeirPool.REACH_MANIFEST?.[entry.id]?.bakedField].filter(Boolean),
  ];

  /**
   * Load required scripts and optional baked field data (including any predecessor bake needed for runtime
   * fallback) for a single lower reach during Prepare, without mutating scene or pool residency.
   * @param {object} entry Reach entry.
   * @param {{includeScenery?: boolean}} [options] Whether to load the scripts that build its scenery, which the main thread has
   *   no need of if the Worker is to build it.
   */
  async function loadAssetsFor(entry, { includeScenery = !canUseWorkerFor(entry) } = {}) {
    if (!reachLoader) return;
    reachLoader.preloadScripts(listAssets(entry, { includeScenery }));
    await Promise.all([
      reachLoader.loadReachCode(entry.id, { includeScenery, includeMainActors: true }),
      reachLoader.loadReachBake(entry.id),
    ]);
    const reachIdx = entry.index + 1;
    const prevId = allReaches[reachIdx - 1]?.id ?? null;
    if (bakedFields && !bakedFields.isCurrentValid(entry.id, reachIdx, prevId)) {
      for (let i = reachIdx - 1; i >= 1; i--) {
        const predId = allReaches[i].id;
        if (riverFlow.bakingInfo?.leavingProfiles?.has(predId)) break;
        await reachLoader.loadReachBake(predId);
        const predPrev = allReaches[i - 1]?.id ?? null;
        if (bakedFields.isCurrentValid(predId, i, predPrev)) break;
      }
    }
  }

  /** Load the scripts with which the main thread builds the scenery of reaches, for want of the Worker. */
  async function loadSceneryScripts(wanted) {
    if (!reachLoader) return;
    await Promise.all(
      wanted.map(({ id }) =>
        reachLoader.loadReachCode(id, { includeScenery: true, includeMainActors: false }),
      ),
    );
  }

  /** Kick off loading scenery scripts for a reach that turned out to need the main thread while cruising. */
  function startSceneryLoad(entry) {
    const gen = entry.generation;
    /** Note how the load ended, unless the reach has been evicted since. */
    const finishLoad = (outcome) => {
      if (entry.generation !== gen) return;
      entry.sceneryLoad = outcome;
      if (outcome === "failed") setTimeout(() => finishLoad(null), SCENERY_RETRY_MS);
    };
    entry.sceneryLoad = "loading";
    loadSceneryScripts([entry])
      .then(() => finishLoad(WeirPool.reachDesigns[entry.id] ? null : "failed"))
      .catch((error) => {
        console.warn(`Could not load scenery for ${entry.id}:`, error.message);
        finishLoad("failed");
      });
  }

  /** Kick off non-blocking async asset loading for an unloaded reach during cruising. */
  function startAsyncLoad(entry) {
    const gen = entry.generation;
    entry.state = "loading";
    loadAssetsFor(entry)
      .then(() => {
        if (entry.generation !== gen || entry.state !== "loading") return;
        entry.state = "ready-to-build";
      })
      .catch((error) => {
        console.warn(`Could not load reach ${entry.id}:`, error.message);
        if (entry.generation === gen && entry.state === "loading") entry.state = "failed";
      });
  }

  /** Advance a lower reach's simulation state (clearance, current, GPU fieldTiles, tidal surface, traffic). */
  function* prepareFields(entry, gen) {
    if (hasFields(entry)) return;
    WeirPool.world.ensureReach(entry.id);
    if (entry.generation !== gen) return;
    yield* riverFlow.ensureReach(entry.id);
    if (entry.generation !== gen) return;
    ensureRoomFor(entry.id, activePlace, activeSimulateRadius);
    yield* game.claimReach(entry.id);
    if (entry.generation !== gen) return;
    game.addReachSurface(entry.id);
    WeirPool.world.setReachSimulated(entry.id, true);
    game.onReachReady?.(entry.id);
    entry.state = "fields-ready";
    yield;
  }

  /** Drive one lower reach from ready-to-build through fields-ready, building, and staging/resident. */
  function* prepare(entry) {
    const gen = entry.generation;
    yield* prepareFields(entry, gen);
    if (entry.generation !== gen) return;
    if (!entry.sceneryFactory) {
      entry.state = "resident";
      return;
    }
    if (!isImmediate && canUseWorkerFor(entry)) {
      if (workerReady && workerShared) dispatchWorkerBuild(entry);
      return;
    }
    if (!WeirPool.reachDesigns[entry.id]) {
      if (isImmediate) throw new Error(`The scenery scripts of ${entry.id} are not loaded`);
      startSceneryLoad(entry);
      return;
    }
    entry.state = "building";
    const scenery = yield* entry.sceneryFactory();
    if (entry.generation !== gen) {
      util.disposeObject(scenery);
      return;
    }
    entry.state = isImmediate ? "resident" : "staging";
    game.addScenery(scenery, { immediate: isImmediate, id: entry.id });
  }

  /** List lower reaches within metres of place that have not yet reached resident state. */
  const listPendingNear = (place, metres) =>
    [...entries.values()].filter(
      (entry) => entry.state !== "resident" && distanceTo(entry.bounds, place) < metres,
    );

  /** Synchronously bring a reach's fields into place, carrying on from where work() had got to. */
  function finishFields(entry) {
    entry.steps ??= prepare(entry);
    while (!hasFields(entry) && !entry.steps.next().done);
    if (entry.state === "fields-ready") entry.steps = null;
  }

  /**
   * Evict far reaches, then synchronously bring the fields of every reach within metres of place into place.
   * @param {{x: number, z: number}} place Target position.
   * @param {number} metres Radius in metres.
   * @param {{simulateRadius: number, evictRadius: number}} radii Radii of the protected window and of eviction, in metres.
   */
  function finishFieldsNear(place, metres, { simulateRadius, evictRadius }) {
    evictFar(place, evictRadius);
    activePlace = place;
    activeSimulateRadius = simulateRadius;
    ensureWeirClaimed(place, simulateRadius);
    for (const entry of entries.values())
      if (distanceTo(entry.bounds, place) < metres && !hasFields(entry)) finishFields(entry);
  }

  /** Have the Worker build what it can of a list of reaches with fields, and wait until it has finished with them. */
  async function buildInWorker(wanted) {
    if (!(await waitForWorkerReady())) return;
    for (const entry of wanted)
      if (entry.state === "fields-ready" && canUseWorkerFor(entry)) dispatchWorkerBuild(entry);
    await Promise.all(wanted.map(({ workerPromise }) => workerPromise));
  }

  /** Synchronously finish a list of lower-reach entries (assumes assets were prepared). */
  function finish(wanted, place, simulateRadius) {
    activePlace = place;
    activeSimulateRadius = simulateRadius;
    isImmediate = true;
    try {
      ensureWeirClaimed(place, simulateRadius);
      for (const entry of wanted) {
        if (entry.state === "resident" || entry.state === "staging") continue;
        if (entry.state === "building" && entry.steps === null) {
          entry.generation++;
          disownWorkerBuild(entry);
          entry.state = "fields-ready";
        }
        const steps = entry.steps ?? prepare(entry);
        entry.steps = null;
        util.finishSteps(steps);
      }
    } finally {
      isImmediate = false;
    }
  }

  return {
    /** Initialize the optional Web Worker reach builder with weir-seeded shared assets. */
    initWorker,

    /** Wait until the Worker can build, or has failed to start. Call it once the page's own start-up is over. */
    waitForWorkerReady,

    /** Register a factory (or generator) that builds a lower reach's scenery. */
    postpone(id, factoryOrSteps) {
      const entry = entries.get(id);
      if (!entry) return;
      entry.sceneryFactory =
        typeof factoryOrSteps === "function" ? factoryOrSteps : () => factoryOrSteps;
    },

    /** Mark a staged reach as resident once its paced GPU uploads complete. */
    markResident(id) {
      const entry = entries.get(id);
      if (entry && entry.state === "staging") entry.state = "resident";
    },

    /** Evict a single reach immediately. */
    evict,

    /** Evict all reaches beyond evictRadius from place. */
    evictFar,

    /**
     * Prepare (load required scripts & optional bakes) for every lower reach within metres of place, without evicting
     * or mutating existing scene/pool residency.
     * @param {{x: number, z: number}} place Target position.
     * @param {number} metres Radius in metres.
     * @param {{includeScenery?: boolean}} [options] Whether to load the scripts that build scenery. Without it, only those of
     *   reaches that the Worker cannot build are loaded.
     */
    async prepareAssetsNear(place, metres, { includeScenery } = {}) {
      const wanted = [...entries.values()].filter(
        (entry) =>
          STATES_WITHOUT_ASSETS.has(entry.state) && distanceTo(entry.bounds, place) < metres,
      );
      await Promise.all(
        wanted.map(async (entry) => {
          const gen = entry.generation;
          entry.state = "loading";
          try {
            await loadAssetsFor(entry, { includeScenery });
          } catch (error) {
            if (entry.generation === gen) entry.state = "failed";
            throw error;
          }
          if (entry.generation === gen && entry.state === "loading") entry.state = "ready-to-build";
        }),
      );
    },

    /** Reset any failed reaches within preloadRadius so they retry after connectivity returns. */
    retryFailed(place, preloadRadius) {
      for (const entry of entries.values()) {
        if (distanceTo(entry.bounds, place) >= preloadRadius) continue;
        if (entry.state === "failed") entry.state = "unloaded";
        if (entry.sceneryLoad === "failed") entry.sceneryLoad = null;
      }
    },

    /** Tell whether every reach within revealRadius is resident and every reach within simulateRadius is fields-ready. */
    isReadyNear(place, metres, simulateRadius = metres) {
      if (distanceTo(weirReach.bounds, place) < simulateRadius && !game.isClaimed("weir"))
        return false;
      if (listPendingNear(place, metres).length) return false;
      for (const entry of entries.values()) {
        if (distanceTo(entry.bounds, place) >= simulateRadius) continue;
        if (!hasFields(entry)) return false;
      }
      return true;
    },

    /**
     * Synchronously finish reaches within metres to resident and reaches within simulateRadius to fields-ready. Everything is
     * built on the main thread, so scenery scripts must be loaded for any reach within metres that is not built yet.
     */
    finishNear(place, metres, { simulateRadius = metres + 200, evictRadius = Infinity } = {}) {
      finishFieldsNear(place, Math.max(metres, simulateRadius), { simulateRadius, evictRadius });
      finish(listPendingNear(place, metres), place, simulateRadius);
    },

    /**
     * Finish reaches as finishNear does, but have the Worker build their scenery. Only what it cannot build is left to the main
     * thread. Reaches may end up staged, for the caller to flush. Their assets must have been prepared.
     * @param {{x: number, z: number}} place Target position.
     * @param {number} metres Radius within which scenery must be built.
     * @param {object} [options]
     * @param {number} [options.simulateRadius] Radius within which fields must be ready.
     * @param {number} [options.evictRadius] Radius beyond which reaches are evicted first.
     * @param {() => boolean} [options.isCancelled] Asked after each wait, to stop if the result is no longer wanted.
     */
    async finishNearAsync(
      place,
      metres,
      { simulateRadius = metres + 200, evictRadius = Infinity, isCancelled = () => false } = {},
    ) {
      finishFieldsNear(place, Math.max(metres, simulateRadius), { simulateRadius, evictRadius });
      /** List reaches that are yet to be built, as staged ones only wait for the caller. */
      const listUnbuilt = () =>
        listPendingNear(place, metres).filter(({ state }) => state !== "staging");
      const wanted = listUnbuilt();
      if (!wanted.length || isCancelled()) return;
      await buildInWorker(wanted);
      if (isCancelled()) return;
      const unbuilt = listUnbuilt();
      if (!unbuilt.length) return;
      await loadSceneryScripts(unbuilt);
      if (!isCancelled()) finish(unbuilt, place, simulateRadius);
    },

    /** Synchronously build all lower reaches (used only for ?allReaches benchmarks). */
    finishAll() {
      finish([...entries.values()], { x: 0, z: 0 }, Infinity);
    },

    /** Tell whether every lower reach is currently resident. */
    isFinished: () => [...entries.values()].every((entry) => entry.state === "resident"),

    /** Snapshot of every lower reach's current lifecycle state. */
    states: () => Object.fromEntries([...entries.values()].map(({ id, state }) => [id, state])),

    /** Diagnostic summary of Worker builds and fallbacks. */
    workerStats: () => ({
      ready: workerReady,
      built: [...workerBuilt],
      fallbacks: [...workerFallbacks],
    }),

    /**
     * Evict far reaches, start async loads for unloaded reaches within preloadRadius, and advance the nearest
     * ready-to-build/building reach for up to milliseconds.
     * @param {{x: number, z: number}} place Current boat position.
     * @param {number} milliseconds Time budget in ms.
     * @param {number|{preloadRadius: number, simulateRadius?: number, evictRadius?: number}} [limits] Radii in metres.
     * @returns {boolean} Whether any build step ran.
     */
    work(place, milliseconds, limits = Infinity) {
      const preloadRadius = typeof limits === "number" ? limits : limits.preloadRadius;
      const simulateRadius =
        typeof limits === "number" ? preloadRadius : (limits.simulateRadius ?? preloadRadius);
      const evictRadius = typeof limits === "number" ? Infinity : (limits.evictRadius ?? Infinity);
      activePlace = place;
      activeSimulateRadius = simulateRadius;
      evictFar(place, evictRadius);
      ensureWeirClaimed(place, simulateRadius);
      for (const entry of entries.values()) {
        if (entry.state === "unloaded" && distanceTo(entry.bounds, place) < preloadRadius)
          startAsyncLoad(entry);
      }
      const end = performance.now() + milliseconds;
      let didWork = false;
      /** Tell whether a reach with fields can only wait, for the Worker to start or for scripts to load. */
      const isWaiting = (entry) =>
        entry.state === "fields-ready" &&
        (entry.sceneryLoad !== null || (canUseWorkerFor(entry) && !workerReady));
      while (performance.now() < end) {
        const candidates = [...entries.values()].filter(
          (entry) =>
            !isWaiting(entry) &&
            (entry.state === "ready-to-build" ||
              entry.state === "fields-ready" ||
              (entry.state === "building" && entry.steps !== null)) &&
            distanceTo(entry.bounds, place) < preloadRadius,
        );
        if (!candidates.length) break;
        const nearest = candidates.reduce((a, b) =>
          distanceTo(b.bounds, place) < distanceTo(a.bounds, place) ? b : a,
        );
        nearest.steps ??= prepare(nearest);
        didWork = true;
        if (nearest.steps.next().done) nearest.steps = null;
      }
      return didWork;
    },
  };
};
