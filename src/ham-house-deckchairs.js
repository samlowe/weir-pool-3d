/*
 * People sitting in deckchairs on the grass to either side of the slipway by Ham House's car park, looking out over the river. They watch
 * the lifeboat go by and some wave to it. The chairs are like those at Teddington, and the people like Richmond's strollers. Where they sit
 * is made up.
 */
WeirPool.hamHouseDeckchairs = (() => {
  const { WARDROBE } = WeirPool.richmondStrollers;
  /** A place on the river's edge downstream of the slipway, and the way that the edge runs from there, upstream. */
  const LINE = { corner: [140, -1743.2], along: [-44.8, 2.6], middle: 18 };
  /** How far off the boat may be, in metres, before everyone holds still. */
  const ASLEEP = 150;
  /** Height of the mown grass above the ground. */
  const GRASS = 0.03;

  /** Each chair: its place on the map, how far it is turned from facing the river, its stripes, and who is in it. */
  const CHAIRS = [
    { spot: [107.9, -1738.2], turned: -0.12, stripe: 0x347aaa, ...WARDROBE[0] },
    { spot: [109.2, -1738.3], turned: 0.14, stripe: 0xe65b2f, ...WARDROBE[7] },
    { spot: [111.4, -1737.9], turned: 0.3, stripe: 0x3f8a5a, ...WARDROBE[9] },
    { spot: [131.9, -1738.9], turned: -0.1, stripe: 0xd6a63f, ...WARDROBE[4] },
    { spot: [133.2, -1738.8], turned: 0.16, stripe: 0xb23a48, ...WARDROBE[8] },
    { spot: [135.6, -1737.7], turned: 0.35, stripe: 0x347aaa, ...WARDROBE[2] },
  ];

  /** How someone lies back in a chair, in metres from the ground under its middle and radians. */
  const RECLINED = {
    hips: { y: 0.43, z: -0.02 },
    pitch: -0.42,
    curve: 0.08,
    ankle: { aside: 0.11, z: 0.52 },
    hand: { aside: 0.12, y: 0.575, z: 0.2 },
  };
  let party = null;

  /** Unfold the chairs on the grass. */
  function buildChairs(level) {
    const { RIVERWARD } = WeirPool.strollingParty;
    const riverward = Math.atan2(...LINE.along) + RIVERWARD;
    const parts = CHAIRS.flatMap(({ spot: [x, z], turned, stripe }) =>
      WeirPool.deckChairParts(stripe).map(({ geometry, color }) => ({
        geometry: geometry.rotateY(riverward + turned).translate(x, level, z),
        color,
      })),
    );
    const mesh = new THREE.Mesh(
      WeirPool.util.mergeParts(parts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    );
    mesh.name = "ham-house-deckchairs";
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Build the chairs and those in them.
   * @returns {THREE.Mesh[]} The chairs, and the people, whom update moves.
   */
  function build() {
    const level = WeirPool.world.LEVELS.ground + GRASS;
    const { create, addSitter, placeOn } = WeirPool.strollingParty;
    party = create({
      name: "ham-house-deckchair-people",
      ...LINE,
      radius: 20,
      levels: { walk: level },
      strollers: [],
      addOthers: (shared) =>
        CHAIRS.map(({ spot, ...details }, i) =>
          addSitter(shared, { ...placeOn(LINE, spot), details, posture: RECLINED }, i + 1),
        ),
      seed: 1610,
    });
    party.mesh.userData.staysApart = true;
    return [buildChairs(level), party.mesh];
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
