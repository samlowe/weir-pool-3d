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
  const inFlightWorker = new Map();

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
    worker.onmessage = ({ data }) => {
      if (data.type === "ready") {
        workerReady = true;
        return;
      }
      const req = inFlightWorker.get(data.requestId);
      if (!req) return;
      inFlightWorker.delete(data.requestId);
      const { entry, gen } = req;
      if (entry.generation !== gen || entry.state !== "building") return;
      if (data.type === "error") {
        console.warn(
          `Worker build failed for ${entry.id}, falling back to main thread:`,
          data.message,
        );
        workerFallbacks.add(entry.id);
        entry.useMainThread = true;
        entry.steps = null;
        entry.state = "fields-ready";
        return;
      }
      try {
        const scenery = WeirPool.reachHydrate.hydrateReach(entry.id, data.payload, workerShared);
        workerBuilt.add(entry.id);
        entry.state = "staging";
        game.addScenery(scenery, { immediate: false, id: entry.id });
      } catch (error) {
        console.warn(
          `Worker hydration failed for ${entry.id}, falling back to main thread:`,
          error,
        );
        workerFallbacks.add(entry.id);
        entry.useMainThread = true;
        entry.steps = null;
        entry.state = "fields-ready";
      }
    };
    worker.onerror = (event) => {
      console.warn("Reach worker failed; using main-thread fallback:", event.message);
      workerReady = false;
      worker?.terminate();
      worker = null;
      for (const { entry, gen } of inFlightWorker.values()) {
        if (entry.generation === gen && entry.state === "building") {
          entry.steps = null;
          entry.state = "fields-ready";
        }
      }
      inFlightWorker.clear();
    };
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
      },
      speciesBuffers: WeirPool.reachHydrate.serializeSpecies(shared.species),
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
    inFlightWorker.set(requestId, { entry, gen });
    worker.postMessage({ type: "build", id: entry.id, requestId, clearancePart, asLastPart });
  }

  /** Find how far a place is from a reach bounding box, in metres. */
  const distanceTo = ({ minX, maxX, minZ, maxZ }, { x, z }) =>
    Math.hypot(x - util.clamp(x, minX, maxX), z - util.clamp(z, minZ, maxZ));

  /** Evict a single lower reach across every state (loading, ready-to-build, fields-ready, building, staging, resident). */
  function evict(id) {
    const entry = entries.get(id);
    if (!entry || entry.state === "unloaded") return;
    entry.generation++;
    entry.steps = null;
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

  /**
   * Load required scenery scripts and optional baked field data (including any predecessor bake needed for runtime
   * fallback) for a single lower reach during Prepare, without mutating scene or pool residency.
   * @param {object} entry Reach entry.
   * @param {{includeScenery?: boolean}} [options]
   */
  async function loadAssetsFor(entry, { includeScenery = true } = {}) {
    if (!reachLoader) return;
    await reachLoader.loadReachCode(entry.id, { includeScenery, includeMainActors: true });
    await reachLoader.loadReachBake(entry.id);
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
    if (
      entry.state === "fields-ready" ||
      entry.state === "building" ||
      entry.state === "staging" ||
      entry.state === "resident"
    )
      return;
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
    if (entry.sceneryFactory && WeirPool.reachDesigns[entry.id]) {
      if (!isImmediate && !entry.useMainThread && worker && workerReady && workerShared) {
        dispatchWorkerBuild(entry);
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
    } else {
      entry.state = "resident";
    }
  }

  /** List lower reaches within metres of place that have not yet reached resident state. */
  const listPendingNear = (place, metres) =>
    [...entries.values()].filter(
      (entry) => entry.state !== "resident" && distanceTo(entry.bounds, place) < metres,
    );

  /** Synchronously finish a list of lower-reach entries (assumes assets were prepared). */
  function finish(wanted, place, simulateRadius) {
    activePlace = place;
    activeSimulateRadius = simulateRadius;
    isImmediate = true;
    try {
      ensureWeirClaimed(place, simulateRadius);
      for (const entry of wanted) {
        if (entry.state === "resident" || entry.state === "staging") continue;
        if (entry.state === "building" && entry.steps === null) entry.generation++;
        entry.steps ??= prepare(entry);
        util.finishSteps(entry.steps);
        entry.steps = null;
      }
    } finally {
      isImmediate = false;
    }
  }

  return {
    /** Initialize the optional Web Worker reach builder with weir-seeded shared assets. */
    initWorker,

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
     */
    async prepareAssetsNear(place, metres) {
      const wanted = [...entries.values()].filter(
        (entry) => entry.state !== "resident" && distanceTo(entry.bounds, place) < metres,
      );
      for (const entry of wanted) {
        if (entry.state === "unloaded" || entry.state === "failed" || entry.state === "loading") {
          const gen = entry.generation;
          entry.state = "loading";
          try {
            await loadAssetsFor(entry);
          } catch (error) {
            if (entry.generation === gen) entry.state = "failed";
            throw error;
          }
          if (entry.generation === gen && entry.state === "loading") entry.state = "ready-to-build";
        }
      }
    },

    /** Reset any failed reaches within preloadRadius so they retry after connectivity returns. */
    retryFailed(place, preloadRadius) {
      for (const entry of entries.values()) {
        if (entry.state === "failed" && distanceTo(entry.bounds, place) < preloadRadius)
          entry.state = "unloaded";
      }
    },

    /** Tell whether every reach within revealRadius is resident and every reach within simulateRadius is fields-ready. */
    isReadyNear(place, metres, simulateRadius = metres) {
      if (distanceTo(weirReach.bounds, place) < simulateRadius && !game.isClaimed("weir"))
        return false;
      if (listPendingNear(place, metres).length) return false;
      for (const entry of entries.values()) {
        if (distanceTo(entry.bounds, place) >= simulateRadius) continue;
        if (
          entry.state !== "fields-ready" &&
          entry.state !== "building" &&
          entry.state !== "staging" &&
          entry.state !== "resident"
        )
          return false;
      }
      return true;
    },

    /** Synchronously finish reaches within metres to resident and reaches within simulateRadius to fields-ready. */
    finishNear(place, metres, { simulateRadius = metres + 200, evictRadius = Infinity } = {}) {
      evictFar(place, evictRadius);
      finish(listPendingNear(place, metres), place, simulateRadius);
      activePlace = place;
      activeSimulateRadius = simulateRadius;
      for (const entry of entries.values()) {
        if (distanceTo(entry.bounds, place) >= simulateRadius) continue;
        if (
          entry.state === "fields-ready" ||
          entry.state === "building" ||
          entry.state === "staging" ||
          entry.state === "resident"
        )
          continue;
        util.finishSteps(prepareFields(entry, entry.generation));
      }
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
      while (performance.now() < end) {
        const candidates = [...entries.values()].filter(
          (entry) =>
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
