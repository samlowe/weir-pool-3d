/*
 * The people about Twickenham's Embankment and on the footbridge to Eel Pie Island: some at the bridge's rails and one walking across,
 * and along the Embankment couples and others strolling on the paving or standing at the railings. They look like those at Richmond, and
 * are moved by src/bridge-crowd.js and src/strolling-party.js.
 */
WeirPool.eelPiePeople = (() => {
  const { UPSTREAM, DOWNSTREAM } = WeirPool.bridgeCrowd;
  const { ONLOOKERS } = WeirPool.richmondBridgePeople;
  const { WARDROBE } = WeirPool.richmondStrollers;
  /** How far off the boat may be, in metres, before everyone holds still. */
  const ASLEEP = 190;

  /** Those at the footbridge's rails: metres along it from Twickenham, the way they face, and which hands are on the rail. */
  const AT_RAILS = [
    { s: 15.2, facing: UPSTREAM, onParapet: [0, 1], ...ONLOOKERS[0] },
    { s: 16.2, facing: UPSTREAM - 0.15, onParapet: [0, 1], ...ONLOOKERS[1] },
    { s: 24.4, facing: DOWNSTREAM - 0.5, onParapet: [1], ...ONLOOKERS[4] },
    { s: 25.6, facing: DOWNSTREAM + 0.5, onParapet: [0], ...ONLOOKERS[5] },
    { s: 32.6, facing: UPSTREAM + 0.2, onParapet: [0], ...ONLOOKERS[2] },
    { s: 36.8, facing: DOWNSTREAM + 0.1, onParapet: [0, 1], ...ONLOOKERS[6] },
  ];
  /** Whoever is walking over the bridge, down the middle between the others. */
  const CROSSING = [
    {
      side: 1,
      lane: 0,
      walk: { ends: [3, 46], cyclesPerSecond: 0.88, pauseSeconds: 6, startSeconds: 22 },
      ...WARDROBE[4],
    },
  ];

  /** The corner of the Embankment that places are measured from, by the foreshore, and the way that it runs, downstream. */
  const CORNER = [-469, -1748.2];
  const ALONG = [101.6, -59.8];
  const MIDDLE = 58;
  /** Strolls that couples take together, so that they keep in step: a partner has the same one, a moment behind. */
  const TOGETHER = {
    byForeshore: { ends: [5, 47], cyclesPerSecond: 0.78, pauseSeconds: 11 },
    byBeds: { ends: [57, 87], cyclesPerSecond: 0.74, pauseSeconds: 13 },
  };
  /** Those who stroll: metres inland to their lane, clear of the docks, lamps and flower beds, and their walk with its head start. */
  const STROLLING = [
    { lane: 6.6, walk: { ...TOGETHER.byForeshore, startSeconds: 14 }, ...WARDROBE[0] },
    { lane: 7.25, walk: { ...TOGETHER.byForeshore, startSeconds: 13.7 }, ...WARDROBE[1] },
    { lane: 6.6, walk: { ...TOGETHER.byBeds, startSeconds: 4 }, ...WARDROBE[2] },
    { lane: 7.25, walk: { ...TOGETHER.byBeds, startSeconds: 3.7 }, ...WARDROBE[3] },
    {
      lane: 9,
      walk: { ends: [8, 50], cyclesPerSecond: 0.9, pauseSeconds: 8, startSeconds: 31 },
      ...WARDROBE[8],
    },
    {
      lane: 5,
      walk: { ends: [66, 112], cyclesPerSecond: 0.84, pauseSeconds: 10, startSeconds: 18 },
      ...WARDROBE[9],
    },
  ];
  /** Those at the railings: metres along, metres inland, and how far they are turned from facing the river. */
  const STANDING = [
    { along: 10, inland: 1.5, turned: -0.45, ...WARDROBE[5] },
    { along: 11.1, inland: 1.55, turned: 0.5, ...WARDROBE[11] },
    { along: 42, inland: 3.75, turned: 0.15, ...WARDROBE[7] },
    { along: 70, inland: 3.2, turned: -0.4, ...WARDROBE[6], waves: true },
    { along: 71.1, inland: 3.1, turned: 0.45, ...WARDROBE[3], waves: false },
    { along: 98.5, inland: 1.4, turned: 0.1, ...WARDROBE[10], waves: true },
  ];

  let crowds = [];

  /** Put people on the footbridge. */
  function createBridgeCrowd() {
    const bridge = WeirPool.EEL_PIE_BRIDGE;
    const { length, dirX, dirZ } = WeirPool.util.frameBetween(...bridge.line);
    const [startX, startZ] = bridge.line[0];
    return WeirPool.bridgeCrowd.create({
      name: "eel-pie-bridge-people",
      site: { along: [dirX, dirZ], at: (s) => [startX + dirX * s, startZ + dirZ * s] },
      footingAlong: (s) => bridge.footingAt(s / length),
      middle: length / 2,
      radius: length / 2 + 2,
      parapet: { at: bridge.half, height: bridge.railHeight, standAt: bridge.half - 0.39 },
      river: { half: length / 2 - 3, under: 5 },
      asleep: ASLEEP,
      standing: AT_RAILS,
      strolling: CROSSING,
      seed: 1957,
    });
  }

  /** Put people on the Embankment. */
  function createEmbankmentParty() {
    const { create, addStander } = WeirPool.strollingParty;
    const { mesh, update } = create({
      name: "twickenham-embankment-people",
      corner: CORNER,
      along: ALONG,
      middle: MIDDLE,
      radius: 64,
      levels: { walk: WeirPool.world.LEVELS.ground },
      strollers: STROLLING.map((details) => ({ level: "walk", ...details })),
      addOthers: (party) =>
        STANDING.map(({ along, inland, ...details }, i) =>
          addStander(party, { x: inland, z: along - MIDDLE, details }, i * 2 + 1),
        ),
      seed: 1882,
    });
    mesh.userData.staysApart = true;
    const isAwake = ({ x, z }) => Math.hypot(x, z) < ASLEEP;
    return { mesh, update: (moment) => update(moment, isAwake) };
  }

  /**
   * Build everyone.
   * @returns {THREE.SkinnedMesh[]} A mesh for the footbridge and one for the Embankment, which update moves.
   */
  function build() {
    crowds = [createBridgeCrowd(), createEmbankmentParty()];
    return crowds.map(({ mesh }) => mesh);
  }

  /**
   * Move everyone, if they have been built and the boat is near enough to see them.
   * @param {{time: number, dt: number, boat: {x: number, y: number, z: number}}} moment Seconds since the start and since
   *   the last frame, and the lifeboat's position.
   */
  function update(moment) {
    for (const crowd of crowds) crowd.update(moment);
  }

  /** Release the crowds when the reach is unloaded. */
  function dispose() {
    crowds = [];
  }

  return { build, update, dispose };
})();
