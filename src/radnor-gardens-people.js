/*
 * The people in Radnor Gardens: some strolling on the riverside path, some sitting on the benches behind it, and a pair standing where the
 * scrub on the bank opens. They look like Richmond's strollers, and are moved by src/strolling-party.js.
 */
WeirPool.radnorGardensPeople = (() => {
  const { WARDROBE } = WeirPool.richmondStrollers;
  /** How far off the boat may be, in metres, before everyone holds still. */
  const ASLEEP = 190;
  /** The line of the riverside path, downstream from near the first bench. */
  const LINE = { corner: [-781.2, -1087.6], along: [-18.2, -106.9], middle: 54 };

  /** The stroll that a couple take together: one is a moment behind the other. */
  const TOGETHER = { ends: [6, 58], cyclesPerSecond: 0.76, pauseSeconds: 12 };
  /** Those who stroll: metres inland of the line to their lane, which keeps to the path, and their walk. */
  const STROLLING = [
    { lane: -1, walk: { ...TOGETHER, startSeconds: 21 }, ...WARDROBE[2] },
    { lane: -0.35, walk: { ...TOGETHER, startSeconds: 20.7 }, ...WARDROBE[11] },
    {
      lane: -0.5,
      walk: { ends: [64, 105], cyclesPerSecond: 0.86, pauseSeconds: 9, startSeconds: 8 },
      ...WARDROBE[4],
    },
  ];
  /** Those on the benches: which bench, metres downstream of its middle, and how far they are turned from facing the river. */
  const SITTING = [
    { bench: 2, aside: -0.38, turned: -0.1, ...WARDROBE[5] },
    { bench: 2, aside: 0.36, turned: 0.12, ...WARDROBE[3] },
    { bench: 4, aside: 0.25, turned: 0.05, ...WARDROBE[0] },
  ];
  /** Those who stand by the access cut: metres along the line, metres inland, and their turn. */
  const STANDING = [
    { along: 96.4, inland: -2.7, turned: -0.35, ...WARDROBE[8], waves: true },
    { along: 97.5, inland: -2.6, turned: 0.4, ...WARDROBE[6], waves: false },
  ];
  /** How someone sits on a bench, as strollingParty.addSitter takes. */
  const SEATED = {
    hips: { y: 0.565, z: -0.08 },
    pitch: -0.1,
    curve: 0.05,
    ankle: { aside: 0.11, z: 0.42 },
    hand: { aside: 0.12, y: 0.68, z: 0.24 },
  };

  let party = null;

  /** Put people on the benches and by the access cut. */
  function addOthers(shared) {
    const { addSitter, addStander, placeOn } = WeirPool.strollingParty;
    const sitters = SITTING.map(({ bench, aside, ...details }, i) => {
      const { x, z } = placeOn(LINE, WeirPool.RADNOR_GARDENS_BENCHES[bench]);
      return addSitter(shared, { x, z: z + aside, details, posture: SEATED }, i + 1);
    });
    const standers = STANDING.map(({ along, inland, ...details }, i) =>
      addStander(shared, { x: inland, z: along - LINE.middle, details }, i * 2 + 5),
    );
    return [...sitters, ...standers];
  }

  /**
   * Build everyone.
   * @returns {THREE.SkinnedMesh} One mesh, which update moves.
   */
  function build() {
    party = WeirPool.strollingParty.create({
      name: "radnor-gardens-people",
      ...LINE,
      radius: 58,
      levels: { walk: WeirPool.world.LEVELS.ground },
      strollers: STROLLING.map((details) => ({ level: "walk", ...details })),
      addOthers,
      seed: 1903,
    });
    party.mesh.userData.staysApart = true;
    return party.mesh;
  }

  const isAwake = ({ x, z }) => Math.hypot(x, z) < ASLEEP;

  /**
   * Move everyone, if they have been built and the boat is near enough to see them.
   * @param {{time: number, dt: number, boat: {x: number, y: number, z: number}}} moment Seconds since the start and since
   *   the last frame, and the lifeboat's position.
   */
  const update = (moment) => party?.update(moment, isAwake);

  /** Release the party when the reach is unloaded. */
  function dispose() {
    party = null;
  }

  return { build, update, dispose };
})();
