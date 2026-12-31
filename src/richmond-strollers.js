/*
 * The people out for a walk on Richmond's riverside, as one moving mesh: couples and others on their own who stroll to and fro on the
 * slabs by the water, the path between the grass banks and the terrace above, and stop at each end to look at the river. All watch the
 * lifeboat go by and some wave to it. They are built from the same parts as the people on the bridges, but in summer clothes, and moved
 * by src/strolling-party.js.
 */
WeirPool.richmondStrollers = (() => {
  /** The corner that places are measured from, and a point upstream of it along the front, as src/richmond-riverside.js has them. */
  const CORNER = [840, -3180];
  const ALONG = [46, 49];
  /** Metres along the front to the middle of the crowd, and how far off the boat may be before everyone holds still. */
  const MIDDLE = 48;
  const ASLEEP = 190;
  /** Heights of the slabs over the ground: by the water, on the path between the banks and on the terrace. */
  const LEVELS = { walk: 0.045, path: 1.085, terrace: 2.015 };

  const SHORT_SLEEVES = { sleeve: 0.62, looseSleeves: 0.012 };
  const SHORTS = { leg: 0.86, looseLegs: 0.016 };
  /** Strolls that couples take together, so that they keep in step: a partner has the same one, a moment behind. */
  const TOGETHER = {
    bySteps: { ends: [35.5, 57], cyclesPerSecond: 0.78, pauseSeconds: 11 },
    byArches: { ends: [60, 78], cyclesPerSecond: 0.74, pauseSeconds: 14 },
    byHall: { ends: [3.5, 27], cyclesPerSecond: 0.8, pauseSeconds: 9 },
  };

  /**
   * Those who stroll: which level they are on, metres inland to their lane, their walk with its head start, size, whether they wave,
   * what they wear and what they carry. Lanes are clear of the lamps, the benches and one another.
   */
  const STROLLING = [
    {
      level: "walk",
      lane: 3.85,
      walk: { ...TOGETHER.bySteps, startSeconds: 6 },
      scale: 1.03,
      waves: true,
      look: {
        skin: 0xd9a07c,
        hair: 0x8d8a84,
        top: 0x9fb9cc,
        bottoms: 0x5d6266,
        shoes: 0x2d2a28,
        ...SHORT_SLEEVES,
      },
      torso: "SHIRT",
      extras: [["addCollar", 0x8faabd], ["addBackHair", 0x8d8a84], ["addGlasses"]],
    },
    {
      level: "walk",
      lane: 4.5,
      walk: { ...TOGETHER.bySteps, startSeconds: 5.7 },
      scale: 0.96,
      look: {
        skin: 0xe6b497,
        hair: 0xb9854a,
        top: 0xd9d4c4,
        bottoms: 0x3f5877,
        shoes: 0xe9e5da,
        ...SHORT_SLEEVES,
      },
      torso: "FITTED_TOP",
      extras: [
        ["addLongHair", 0xb9854a],
        ["addShoulderBag", 0x6b4530, 0x7c4f35],
      ],
    },
    {
      level: "walk",
      lane: 4.05,
      walk: { ...TOGETHER.byArches, startSeconds: 20 },
      scale: 1.05,
      look: {
        skin: 0x7a4d33,
        hair: 0x17110f,
        top: 0x47525c,
        bottoms: 0x23272e,
        shoes: 0xe8e5dc,
        ...SHORT_SLEEVES,
      },
      torso: "SHIRT",
      extras: [],
    },
    {
      level: "walk",
      lane: 4.7,
      walk: { ...TOGETHER.byArches, startSeconds: 19.7 },
      scale: 0.95,
      waves: true,
      look: {
        skin: 0x8a5a3d,
        hair: 0x1d1512,
        top: 0xc7583f,
        bottoms: 0x2c3444,
        shoes: 0x3b2a24,
        ...SHORT_SLEEVES,
      },
      torso: "FITTED_TOP",
      extras: [["addBun", 0x1d1512]],
    },
    {
      level: "walk",
      lane: 1.75,
      walk: { ends: [39, 64], cyclesPerSecond: 0.9, pauseSeconds: 8, startSeconds: 15 },
      scale: 1.01,
      waves: true,
      look: {
        skin: 0xdca285,
        hair: 0x5a3b22,
        top: 0x3c6b57,
        bottoms: 0xa8956f,
        shoes: 0x59483a,
        ...SHORT_SLEEVES,
        ...SHORTS,
      },
      torso: "SHIRT",
      extras: [
        ["addBackHair", 0x5a3b22],
        ["addRucksack", 0x37475c, 0x2c394a],
      ],
    },
    {
      level: "walk",
      lane: 4.0,
      walk: { ends: [81, 93], cyclesPerSecond: 0.72, pauseSeconds: 12, startSeconds: 3 },
      scale: 0.98,
      look: { skin: 0xe0b092, hair: 0xd2cfc8, top: 0xb79a63, bottoms: 0x6c6455, shoes: 0x4a3222 },
      torso: "JACKET",
      extras: [
        ["addCollar", 0xa68a55, 0xe6e0d2],
        ["addBackHair", 0xd2cfc8],
        ["addFlatCap", 0x77705c],
      ],
    },
    {
      level: "walk",
      lane: 3.9,
      walk: { ...TOGETHER.byHall, startSeconds: 12 },
      scale: 1.02,
      look: {
        skin: 0xc98d68,
        hair: 0x2b1d15,
        top: 0xe4ddcb,
        bottoms: 0x3a4a63,
        shoes: 0xd8d3c6,
        ...SHORT_SLEEVES,
        ...SHORTS,
      },
      torso: "SHIRT",
      extras: [["addBackHair", 0x2b1d15], ["addGlasses"]],
    },
    {
      level: "walk",
      lane: 4.55,
      walk: { ...TOGETHER.byHall, startSeconds: 11.7 },
      scale: 0.94,
      waves: true,
      look: {
        skin: 0xe6b497,
        hair: 0x7a3f22,
        hasPonytail: true,
        top: 0x5a7fa6,
        bottoms: 0xe2dccd,
        shoes: 0xb5533f,
        ...SHORT_SLEEVES,
        ...SHORTS,
      },
      torso: "FITTED_TOP",
      extras: [["addShoulderBag", 0x2a2d30, 0xb08a4a]],
    },
    {
      level: "path",
      lane: 10.15,
      walk: { ends: [57.5, 86], cyclesPerSecond: 0.88, pauseSeconds: 7, startSeconds: 21 },
      scale: 0.96,
      look: {
        skin: 0xdca285,
        hair: 0x3b2a20,
        top: 0x8a2f3c,
        bottoms: 0x2f3d52,
        shoes: 0xe8e5dc,
        ...SHORT_SLEEVES,
      },
      torso: "FITTED_TOP",
      extras: [["addLongHair", 0x3b2a20], ["addRucksack"]],
    },
    {
      level: "path",
      lane: 10.15,
      walk: { ends: [22, 52], cyclesPerSecond: 0.84, pauseSeconds: 10, startSeconds: 9 },
      scale: 1.04,
      look: {
        skin: 0xc98d68,
        hair: 0x4a3222,
        cap: 0x2d3e5c,
        top: 0xd8d8d2,
        bottoms: 0x46505a,
        shoes: 0x2d2a28,
        ...SHORT_SLEEVES,
        ...SHORTS,
      },
      torso: "SHIRT",
      extras: [["addBackHair", 0x4a3222]],
    },
    {
      level: "terrace",
      lane: 16.4,
      walk: { ends: [24, 57], cyclesPerSecond: 0.86, pauseSeconds: 9, startSeconds: 30 },
      scale: 1,
      look: { skin: 0xd49a78, hair: 0x6b4a2e, top: 0x33415c, bottoms: 0x23272e, shoes: 0x2d2a28 },
      torso: "JACKET",
      extras: [
        ["addCollar", 0x2a3650, 0xe9e5da],
        ["addBackHair", 0x6b4a2e],
      ],
    },
    {
      level: "terrace",
      lane: 16.4,
      walk: { ends: [62, 91], cyclesPerSecond: 0.82, pauseSeconds: 12, startSeconds: 2 },
      scale: 0.95,
      look: {
        skin: 0x86553e,
        hair: 0x1d1512,
        top: 0xd6a63f,
        bottoms: 0x3a3a3c,
        shoes: 0x3b2a24,
        ...SHORT_SLEEVES,
      },
      torso: "FITTED_TOP",
      extras: [
        ["addBun", 0x1d1512],
        ["addShoulderBag", 0x2a2d30, 0x2f2a28],
      ],
    },
  ];

  let animate = null;

  /**
   * Build the strollers.
   * @returns {THREE.SkinnedMesh} One mesh, which update moves.
   */
  function build() {
    const { ground } = WeirPool.world.LEVELS;
    const party = WeirPool.strollingParty.create({
      name: "richmond-strollers",
      corner: CORNER,
      along: ALONG,
      middle: MIDDLE,
      radius: 60,
      levels: Object.fromEntries(
        Object.entries(LEVELS).map(([level, height]) => [level, ground + height]),
      ),
      strollers: STROLLING,
      seed: 1851,
    });
    const isAwake = ({ x, z }) => Math.hypot(x, z) < ASLEEP;
    animate = (moment) => party.update(moment, isAwake);
    party.mesh.userData.staysApart = true;
    return party.mesh;
  }

  /**
   * Move everyone, if they have been built and the boat is near enough to see them.
   * @param {{time: number, dt: number, boat: {x: number, y: number, z: number}}} moment Seconds since the start and since
   *   the last frame, and the lifeboat's position.
   */
  const update = (moment) => animate?.(moment);

  /** Release the animation closure when the reach is unloaded. */
  function dispose() {
    animate = null;
  }

  return {
    build,
    update,
    dispose,
    /** How each of them looks and whether they wave, for others like them elsewhere. */
    WARDROBE: STROLLING.map(({ scale, waves, look, torso, extras }) => ({
      scale,
      waves,
      look,
      torso,
      extras,
    })),
  };
})();
