/*
 * The people on Richmond Bridge's pavements, as one moving mesh: some stand at the parapets watching the river and some stroll
 * across, and they wave to the lifeboat as it comes near. They are gathered by src/bridge-crowd.js.
 */
WeirPool.richmondBridgePeople = (() => {
  /** Metres along the bridge to the middle of the crowd, and how far off the boat may be before everyone holds still. */
  const MIDDLE = 77;
  const ASLEEP = 200;
  /** Metres from the middle of the crowd within which the river passes beneath, and how near the bridge the boat is to be under it. */
  const RIVER = { half: 47, under: 9 };
  /** Metres across to where hands rest on the parapets, how high those are above the pavements, and where people stand. */
  const PARAPET = { at: 5.05, height: 1.02, standAt: 4.66 };
  const { UPSTREAM, DOWNSTREAM } = WeirPool.bridgeCrowd;

  /**
   * Those who stand at a parapet: distance along the bridge, the way they face, size, which hands are on the parapet (0 the
   * left, 1 the right), how they wave, what they wear and what they carry.
   */
  const STANDING = [
    {
      s: 56.4,
      facing: UPSTREAM,
      scale: 1.03,
      onParapet: [0, 1],
      manner: { waves: ["broad", "small"], bout: [2.2, 4], gap: [1.4, 2.4], arm: 1 },
      look: { skin: 0xdca285, hair: 0xc9c6bf, top: 0x4d5a3e, bottoms: 0x9b8a6b, shoes: 0x4a3222 },
      extras: [
        ["addCollar", 0x5b4a35, 0xd9d3c4],
        ["addBackHair", 0xc9c6bf],
        ["addFlatCap", 0x6f6a58],
        ["addGlasses"],
      ],
    },
    {
      s: 57.4,
      facing: UPSTREAM - 0.15,
      scale: 0.8,
      onParapet: [0, 1],
      manner: { waves: ["eager", "high"], bout: [2.6, 5], gap: [0.6, 1.5], bothArms: 0.5 },
      look: {
        skin: 0xe2ac8d,
        hair: 0x7a4a26,
        hasPonytail: true,
        headSize: 1.13,
        top: 0xe0a21f,
        bottoms: 0x3b4a78,
        shoes: 0xc4473f,
      },
      extras: [],
    },
    {
      s: 80.3,
      facing: UPSTREAM + 0.2,
      scale: 0.98,
      onParapet: [0],
      manner: { waves: ["overhead", "broad"], bout: [1.8, 3], gap: [1.6, 2.8] },
      look: { skin: 0xe6b497, hair: 0xa9632f, top: 0x5f86ab, bottoms: 0x202227, shoes: 0xe8e5dc },
      torso: "FITTED_TOP",
      extras: [
        ["addCollar", 0x54799c, 0xf0ede6],
        ["addLongHair", 0xa9632f],
        ["addShoulderBag", 0x6d4a2e, 0x7d5636],
      ],
    },
    {
      s: 39.2,
      facing: DOWNSTREAM - 0.25,
      scale: 0.97,
      onParapet: [],
      manner: { waves: ["broad", "small"], bout: [2, 3.6], gap: [1.2, 2.4] },
      look: { skin: 0x6b4430, hair: 0x17110f, top: 0xd9d2c0, bottoms: 0x2f4d49, shoes: 0x3b2a24 },
      torso: "FITTED_TOP",
      extras: [
        ["addSkirt", 0x2f4d49],
        ["addBun", 0x17110f],
      ],
    },
    {
      s: 71.8,
      facing: DOWNSTREAM - 0.55,
      scale: 1.05,
      onParapet: [1],
      manner: { waves: ["overhead", "broad"], bout: [2, 4.2], gap: [1, 2.2], arm: 0 },
      look: { skin: 0xa8714c, hair: 0x1c1613, top: 0x8fb0c9, bottoms: 0x28324a, shoes: 0x8a6a48 },
      torso: "SHIRT",
      extras: [["addBackHair", 0x1c1613], ["addCollar", 0x9dbbd1], ["addGlasses"]],
    },
    {
      s: 73,
      facing: DOWNSTREAM + 0.55,
      scale: 0.95,
      onParapet: [0],
      manner: { waves: ["broad", "small"], bout: [1.8, 3.4], gap: [1.2, 2.4], arm: 1 },
      look: { skin: 0xd8a07e, hair: 0x2b1c12, top: 0xb5452f, bottoms: 0x2b2b30, shoes: 0x2a2d31 },
      extras: [["addBun", 0x2b1c12]],
    },
    {
      s: 98.5,
      facing: DOWNSTREAM + 0.1,
      scale: 1,
      onParapet: [0, 1],
      manner: { waves: ["high", "overhead"], bout: [2.4, 4], gap: [1, 2], bothArms: 0.3 },
      look: { skin: 0xc98d68, hair: 0x5a3b22, top: 0x2e6b4f, bottoms: 0x5b5f68, shoes: 0x2a2d31 },
      extras: [["addBackHair", 0x5a3b22]],
    },
  ];

  /**
   * Those who stroll: the side of the bridge (1 downstream), metres across from its middle, the ends of their walk, pace,
   * pauses and head start, size, what they wear and what they carry.
   */
  const STROLLING = [
    {
      side: -1,
      lane: 3.6,
      walk: { ends: [36, 118], cyclesPerSecond: 0.86, pauseSeconds: 9, startSeconds: 31 },
      scale: 1.01,
      look: { skin: 0xc98d68, hair: 0x5a3b22, top: 0x6d3f52, bottoms: 0x6b6a55, shoes: 0x3c5f73 },
      torso: "SHIRT",
      extras: [["addRucksack"], ["addBackHair", 0x5a3b22]],
    },
    {
      side: -1,
      lane: 4.05,
      walk: { ends: [62, 108], cyclesPerSecond: 0.8, pauseSeconds: 13, startSeconds: 12 },
      scale: 0.94,
      look: { skin: 0xe6b497, hair: 0xc8a050, top: 0x8a2f3c, bottoms: 0x2f3d52, shoes: 0x3b2a24 },
      torso: "FITTED_TOP",
      extras: [
        ["addLongHair", 0xc8a050],
        ["addShoulderBag", 0x2a2d30, 0x2f2a28],
      ],
    },
    {
      side: 1,
      lane: 3.6,
      walk: { ends: [34, 112], cyclesPerSecond: 0.92, pauseSeconds: 7, startSeconds: 64 },
      scale: 1.04,
      look: { skin: 0x7a4d33, hair: 0x17110f, top: 0x33415c, bottoms: 0x23272e, shoes: 0xe8e5dc },
      torso: "JACKET",
      extras: [["addCollar", 0x2a3650, 0xd9d3c4]],
    },
    {
      side: 1,
      lane: 4.05,
      walk: { ends: [46, 122], cyclesPerSecond: 0.82, pauseSeconds: 11, startSeconds: 5 },
      scale: 0.97,
      look: { skin: 0xdca285, hair: 0x8d8a84, top: 0xb08a4a, bottoms: 0x4a4038, shoes: 0x4a3222 },
      torso: "JACKET",
      extras: [
        ["addFlatCap", 0x44503c],
        ["addRucksack", 0x7a3b34, 0x66302a],
      ],
    },
  ];

  let animate = null;

  /**
   * Build the people.
   * @param {{start: number[], along: number[], at: Function}} site WeirPool.RICHMOND_BRIDGE.
   * @param {(s: number) => number} pavementAt Height of the pavements at a distance along the bridge.
   * @returns {THREE.SkinnedMesh} One mesh, which update moves.
   */
  function build(site, pavementAt) {
    const crowd = WeirPool.bridgeCrowd.create({
      name: "richmond-bridge-people",
      site,
      footingAlong: pavementAt,
      middle: MIDDLE,
      radius: 60,
      parapet: PARAPET,
      river: RIVER,
      asleep: ASLEEP,
      standing: STANDING,
      strolling: STROLLING,
      seed: 1937,
    });
    animate = crowd.update;
    return crowd.mesh;
  }

  /**
   * Move everyone, if they have been built and the boat is near enough to see them.
   * @param {{time: number, dt: number, boat: {x: number, y: number, z: number}}} moment Seconds since the start and since
   *   the last frame, and the lifeboat's position.
   */
  const update = (moment) => animate?.(moment);

  /** Release the animation closure when the richmond reach is unloaded. */
  function dispose() {
    animate = null;
  }

  return {
    build,
    update,
    dispose,
    /** How those at the parapets look and wave, for others like them elsewhere. */
    ONLOOKERS: STANDING.map(({ scale, manner, look, torso, extras }) => ({
      scale,
      manner,
      look,
      torso,
      extras,
    })),
  };
})();
