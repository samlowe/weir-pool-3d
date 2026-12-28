/*
 * Gets the reaches past the weir's ready: the current there, what the water's shaders know of it, and the scenery. Only those near the
 * boat are needed for the first picture. The rest are built a little at a time between frames, nearest first, so that a longer
 * river does not take longer to load.
 */

/**
 * Create the builder of the reaches past the weir's.
 * @param {object} game What it adds to.
 * @param {(id: string) => Generator} game.fillReach Fills in what the water's shaders know of a reach, from src/water.js.
 * @param {(scenery: THREE.Group) => void} game.addScenery Adds a reach's finished scenery to the scene.
 * @returns {object} Functions postpone, isReadyNear, finishNear, finishAll, isFinished and work, as described below.
 */
WeirPool.createReachBuilder = ({ fillReach, addScenery }) => {
  const { reaches, riverFlow, util } = WeirPool;
  const [, ...lowerReaches] = reaches.all();
  const sceneries = new Map();
  let isImmediate = false;

  /** Get a reach ready, a step at a time. */
  function* prepare(id) {
    yield* riverFlow.solveDownTo(id);
    yield* fillReach(id);
    if (sceneries.has(id)) addScenery(yield* sceneries.get(id), { immediate: isImmediate });
  }

  let jobs = lowerReaches.map(({ id, bounds }) => ({ bounds, steps: prepare(id) }));

  /** Find how far a place is from a reach that is still to be built, in metres. */
  const distanceTo = ({ bounds: { minX, maxX, minZ, maxZ } }, { x, z }) =>
    Math.hypot(x - util.clamp(x, minX, maxX), z - util.clamp(z, minZ, maxZ));

  /** Finish some of the jobs now, however long that takes. */
  function finish(wanted) {
    isImmediate = true;
    try {
      for (const { steps } of wanted) util.finishSteps(steps);
      jobs = jobs.filter((job) => !wanted.includes(job));
    } finally {
      isImmediate = false;
    }
  }

  /** List the reaches still to be built that come within some metres of a place. */
  const listNear = (place, metres) => jobs.filter((job) => distanceTo(job, place) < metres);

  return {
    /** Take charge of building a reach's scenery, given its id and the work, which returns the scenery. */
    postpone: (id, steps) => sceneries.set(id, steps),

    /** Tell whether every reach within some metres of a place has been built. */
    isReadyNear: (place, metres) => !listNear(place, metres).length,

    /** Build every reach within some metres of a place now, however long that takes. */
    finishNear: (place, metres) => finish(listNear(place, metres)),

    /** Build all that is left now, however long that takes. */
    finishAll: () => finish(jobs),

    /** Tell whether every reach has been built. */
    isFinished: () => !jobs.length,

    /**
     * Go on with the nearest reach within maxDistance for a while. A step that has been started is always finished, so this may take
     * longer than asked.
     * @param {{x: number, z: number}} place Where the boat is.
     * @param {number} milliseconds How long to go on for.
     * @param {number} [maxDistance] Only build reaches closer than this many metres to place; defaults to Infinity.
     * @returns {boolean} Whether any build step ran during this call.
     */
    work(place, milliseconds, maxDistance = Infinity) {
      const end = performance.now() + milliseconds;
      let didWork = false;
      while (jobs.length && performance.now() < end) {
        const near = listNear(place, maxDistance);
        if (!near.length) break;
        const nearest = near.reduce((a, b) =>
          distanceTo(b, place) < distanceTo(a, place) ? b : a,
        );
        didWork = true;
        if (nearest.steps.next().done) jobs = jobs.filter((job) => job !== nearest);
      }
      return didWork;
    },
  };
};
