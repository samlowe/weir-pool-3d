/*
 * The customers in the beer garden of the White Cross at Richmond: some at its tables, moved by src/table-company.js, and two on their
 * feet, moved by src/strolling-party.js, who stop at each end of their walk to look at the river.
 */
WeirPool.whiteCrossPeople = (() => {
  const { WARDROBE } = WeirPool.richmondStrollers;
  /** How near the boat has to be, in metres, for those on their feet to move. */
  const AWAKE = 160;
  /** Metres along the garden, as WeirPool.WHITE_CROSS_GARDEN has them, to the middle of the walks. */
  const MIDDLE = -95;
  /** Those on their feet: one goes along the railing, and one between the tables and the clipped bushes behind them. */
  const STROLLING = [
    {
      lane: 10.14,
      walk: { ends: [-99.2, -90.8], cyclesPerSecond: 0.7, pauseSeconds: 9, startSeconds: 12 },
      ...WARDROBE[7],
    },
    {
      lane: 17,
      walk: { ends: [-98.8, -91.4], cyclesPerSecond: 0.72, pauseSeconds: 12, startSeconds: 3 },
      ...WARDROBE[9],
    },
  ];

  const seated = WeirPool.tableCompany.createCustomers({
    name: "white-cross-people",
    seed: 1748,
    listPatrons: () => WeirPool.tableCompany.placePatrons(WeirPool.WHITE_CROSS_GARDEN),
  });
  let strollers = null;

  /**
   * Build everyone.
   * @returns {THREE.SkinnedMesh[]} A mesh of those at the tables and one of those on their feet, which update moves.
   */
  function build() {
    const { corner, along, height } = WeirPool.WHITE_CROSS_GARDEN;
    strollers = WeirPool.strollingParty.create({
      name: "white-cross-strollers",
      corner,
      along,
      middle: MIDDLE,
      radius: 20,
      levels: { garden: WeirPool.world.LEVELS.ground + height },
      strollers: STROLLING.map((details) => ({ level: "garden", ...details })),
      seed: 1780,
    });
    strollers.mesh.userData.staysApart = true;
    return [seated.build(), strollers.mesh];
  }

  const isAwake = ({ x, z }) => Math.hypot(x, z) < AWAKE;

  /**
   * Move everyone, if they have been built and the boat is near enough to see them.
   * @param {{time: number, dt: number, boat: {x: number, y: number, z: number}}} moment Seconds since the start and since
   *   the last frame, and the lifeboat's position.
   */
  function update(moment) {
    seated.update(moment);
    strollers?.update(moment, isAwake);
  }

  /** Release everyone when the reach is unloaded. */
  function dispose() {
    seated.dispose();
    strollers = null;
  }

  return { build, update, dispose };
})();
