/*
 * The Twickenham bank from the end of the Eel Pie reach to Hammerton's Ferry's pontoon, after photographs from the slipway across from it
 * and from a boat: a low pale edging with grass sloping up behind it as far as a golden willow, and from there a low bank of earth that
 * the river has cut into, under tall trees, scrub and dead branches, with an opening through to the green of Orleans Gardens. Trees stand
 * dense and unbroken behind the pontoon. Where each thing stands is worked out from the photographs, to within about twenty metres, and
 * what the photographs show bare is in leaf here.
 */
WeirPool.gardensBank = (() => {
  const { util, world, eelPieGreenery, shapedBanks, marbleHill } = WeirPool;
  const { lerp, clamp, seededRandom, smoothstep, toPoints, rodBetween, boxAt } = util;
  const { setOut, pointAt, layOver, patchiness, createMesh } = shapedBanks;
  const { ground: GROUND, tidal: TIDAL } = world.LEVELS;
  /** How many of the first points of the river's outline this runs along, from the join with the Eel Pie reach. */
  const EDGE_POINTS = 16;
  /** The river's edge, running upstream so that the land is on its right. */
  const EDGE = toPoints(WeirPool.REACH_DATA?.["ham-house"]?.water ?? [])
    .slice(0, EDGE_POINTS)
    .toReversed();
  const DOWNSTREAM_END = EDGE[0]?.[0];
  /** Where the edging ends and the bare bank begins, by x. */
  const EDGING_END = 118;
  /** The bank across, as [metres inland of the water's edge, height]: with the edging, and where the river has cut into earth. */
  const EDGING = [
    [-1.6, TIDAL - 1.1],
    [-0.03, TIDAL - 1.1],
    [0, TIDAL + 0.52],
    [0.38, TIDAL + 0.55],
    [0.44, TIDAL + 0.48],
    [1.7, TIDAL + 1.15],
    [3.1, TIDAL + 1.95],
    [4.8, GROUND + 0.03],
  ];
  const EARTH = [
    [-1.6, TIDAL - 1.1],
    [-0.5, TIDAL - 0.15],
    [-0.02, TIDAL + 0.3],
    [0.1, TIDAL + 0.85],
    [0.7, TIDAL + 1.2],
    [1.8, TIDAL + 1.7],
    [3.2, TIDAL + 2.3],
    [4.8, GROUND + 0.03],
  ];
  const TINT = {
    golden: [0.158, 0.52, 0.43],
    willow: [0.205, 0.4, 0.4],
    ivy: [0.29, 0.42, 0.2],
    dark: [0.27, 0.38, 0.2],
    deep: [0.3, 0.32, 0.15],
    olive: [0.2, 0.34, 0.29],
    fresh: [0.235, 0.42, 0.34],
    pale: [0.19, 0.36, 0.4],
    straw: [0.13, 0.36, 0.42],
  };

  /** Find how much of the cut bank there is at a place, from 0 beside the edging to 1. */
  const cutShare = ({ x }) => smoothstep(EDGING_END - 0.6, EDGING_END + 1.6, x);

  /** Describe the bank across a place, broken away more in some places than others. */
  function profileAt(place) {
    const share = cutShare(place);
    const slump = (patchiness(place.x, 0, 0.5) - 0.5) * share;
    return EDGING.map(([out, y], i) => {
      const isBroken = i > 1 && i < EDGING.length - 1;
      return [
        lerp(out, EARTH[i][0], share) + (isBroken ? slump * 0.9 : 0),
        lerp(y, EARTH[i][1], share) - (isBroken ? slump * 0.7 : 0),
      ];
    });
  }

  /** Choose the colour of a piece of the bank by its place and how far up it is. */
  function colorAt(place, column, random) {
    const isCut = random() < cutShare(place);
    const mix = (low, high) => new THREE.Color(low).lerp(new THREE.Color(high), random());
    if (column < 2) return mix(0x4a4334, 0x5a503d);
    if (column === 2 || (column === 3 && !isCut))
      return isCut ? mix(0x5d4f3a, 0x8c7c5f) : mix(0xb9ae98, 0xc8bda6);
    const isBare = isCut && patchiness(place.x, column * 3, 0.9) > 0.42 + column * 0.06;
    return isBare ? mix(0x857558, 0x6f6448) : mix(0x5a6e34, 0x6d7f42);
  }

  /** Lay the bank's surface. */
  function bankMesh() {
    const random = seededRandom(1720);
    const places = setOut(EDGE, 0.8);
    const rows = places.map((place) =>
      profileAt(place).map(([out, y], i) => {
        const rough =
          i > 2 && i < EDGING.length - 1 ? (random() - 0.5) * 0.16 * cutShare(place) : 0;
        return pointAt(place, out, y + rough);
      }),
    );
    return createMesh(layOver(rows, (row, column) => colorAt(places[row], column, random)));
  }

  /** Close the end of the slope beside the wall of the Eel Pie reach, which stands higher, with a cheek of the same stone. */
  function cheekPart() {
    const place = setOut(EDGE, 0.8).at(-1);
    const profile = profileAt(place).slice(1);
    const shape = new THREE.Shape(
      [...profile, [profile[0][0], GROUND]].map(([out, y]) => new THREE.Vector2(out, y)),
    );
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: false })
      .rotateY(Math.PI / 2)
      .translate(place.x, 0, place.z);
    return { geometry, color: 0x9a907c };
  }

  /** Let dead branches hang from the cut bank into the water, by the x that each tangle of them starts at. */
  function deadBranchParts() {
    const random = seededRandom(1721);
    const places = setOut(EDGE, 0.8);
    return [122.5, 127, 131.5, 134, 146, 157, 173, 188, 199, 226, 247].flatMap((x) => {
      const place = places.find((each) => each.x <= x);
      return Array.from({ length: 5 }, () => {
        const [along, reach] = [(random() - 0.5) * 3, lerp(0.8, 2.6, random())];
        const [fromX, fromY, fromZ] = pointAt(place, lerp(0.6, 1.6, random()), 1.5 + random());
        const [toX, toY, toZ] = pointAt(place, -reach, lerp(-0.15, 0.7, random()));
        const shift = along * 0.4;
        return {
          geometry: rodBetween(
            [fromX + shift, fromY, fromZ],
            [toX + along, toY, toZ],
            lerp(0.02, 0.055, random()),
            4,
          ),
          color: random() < 0.5 ? 0x6e6250 : 0x574c3d,
        };
      });
    });
  }

  /**
   * The trees that stand out in the photographs, from upstream: each a species, its x, metres inland of the water's edge, height, breadth
   * and colour.
   */
  const TREES = [
    ["ash", 97, 13, 19, 14, TINT.olive],
    ["willow", 107, 2.6, 12, 11, TINT.golden],
    ["oak", 118.5, 8, 18.5, 17, TINT.ivy],
    ["ash", 124.5, 12, 15, 10, TINT.ivy],
    ["ash", 137, 2.6, 19.5, 14, TINT.fresh],
    ["poplar", 141.5, 8, 17, 15, TINT.olive],
    ["ash", 145.5, 6, 17.5, 8.5, TINT.olive],
    ["ash", 149.5, 9, 16, 8, TINT.fresh],
    ["ash", 156, 4, 13.5, 4.6, TINT.pale],
    ["ash", 161.5, 6.5, 12.5, 4.2, TINT.pale],
    ["ash", 168, 4.4, 14, 5, TINT.pale],
    ["ash", 173.5, 6, 14.5, 4.8, TINT.pale],
    ["poplar", 170, 46, 14.5, 22, TINT.deep],
    ["oak", 183, 7, 18.5, 11.5, TINT.olive],
    ["oak", 193, 7.5, 18, 11.5, TINT.fresh],
    ["oak", 203.5, 8, 17.5, 11, TINT.olive],
    ["oak", 213, 9, 21, 12.5, TINT.fresh],
    ["oak", 224, 8.6, 21.5, 13, TINT.olive],
    ["oak", 234, 9, 21, 12, TINT.dark],
    ["ash", 244, 10, 19, 12, TINT.dark],
    ["oak", 265, 11, 27, 24, TINT.olive],
  ];
  /** The stretches of scrub along the water, by x: metres from one bush to the next, and their least and greatest height. */
  const SCRUB = [
    { from: 111, to: 150, every: 1.4, height: [1, 3.6] },
    { from: 150, to: 180, every: 2.8, height: [0.5, 1.3] },
    { from: 180, to: 298, every: 0.95, height: [2, 5.4] },
  ];
  /**
   * The bank behind the ferry's pontoon, by x: dark trees, then paler willow scrub before tall trees about where the ferry's own
   * building floats, and light willow-like ones past the bare gap.
   */
  const FERRY_TREES = [
    { from: 288, to: 365, tints: [TINT.deep, TINT.dark, TINT.ivy], isPale: false },
    { from: 365, to: 401.5, tints: [TINT.willow, TINT.fresh, TINT.pale], isPale: true },
    { from: 410.5, to: 436, tints: [TINT.willow, TINT.fresh, TINT.willow], isPale: true },
  ];
  /** The bare gap past the ferry's own building, by x, and the ramp down the bank in it. */
  const GAP = { from: 401.5, to: 410.5, ramp: 405.8 };

  /** List the river's edge on this side from an x to another, running upstream. */
  function edgeBetween(from, to) {
    const outline = toPoints(WeirPool.REACH_DATA["ham-house"].water).slice(0, 28).toReversed();
    const isBetween = ({ x }) => x >= from && x <= to;
    return setOut(outline, 0.8).filter(isBetween);
  }

  /** Stand a plant at a place along the edge, so many metres inland. */
  function growAt(place, inland, [species, height, breadth, tint]) {
    const [x, , z] = pointAt(place, inland, 0);
    const rise = clamp((inland - 0.1) / 4, 0, 1);
    return eelPieGreenery.grow([
      species,
      x,
      z,
      height,
      breadth,
      lerp(TIDAL + 0.7, GROUND, rise) - 0.1,
      tint,
    ]);
  }

  /** Plant the trees that stand out. */
  const landmarkTrees = () =>
    TREES.map(([species, x, inland, ...look]) =>
      growAt(edgeBetween(x - 1, x + 1)[0], inland, [species, ...look]),
    );

  /** Grow scrub over the water's edge, thin where the gardens show and continuous further down. */
  function waterside() {
    const random = seededRandom(1722);
    const tints = [TINT.olive, TINT.dark, TINT.fresh, TINT.ivy, TINT.willow];
    return SCRUB.flatMap(({ from, to, every, height: [least, most] }) => {
      const places = edgeBetween(from, to);
      const count = Math.round((to - from) / every);
      return Array.from({ length: count }, () => {
        const place = places[Math.floor(random() * places.length)];
        const height = lerp(least, most, random() ** 1.5);
        const tint = tints[Math.floor(random() * tints.length)];
        return growAt(place, lerp(0.2, 2.8, random()), ["shrub", height, height * 1.6, tint]);
      });
    });
  }

  /** Grow tufts of rough grass over the edging and the cut bank's lip. */
  function tufts() {
    const random = seededRandom(1723);
    const places = edgeBetween(41, DOWNSTREAM_END);
    return Array.from({ length: 520 }, () => {
      const place = places[Math.floor(random() * places.length)];
      const tint = random() < 0.75 ? TINT.fresh : TINT.straw;
      const look = ["reeds", lerp(0.25, 0.6, random()), lerp(0.6, 1.2, random()), tint];
      return growAt(place, lerp(0.5, 2.6, random()), look);
    });
  }

  /** Plant a row of so many trees or bushes along a stretch, between two distances inland, each as look() describes it. */
  function plantRow({ from, to }, every, [near, far], random, look) {
    const places = edgeBetween(from, to);
    const count = Math.round((to - from) / every);
    return Array.from({ length: count }, (_, i) => {
      const share = (i + random() * 0.7) / count;
      const place = places[clamp(Math.floor(share * places.length), 0, places.length - 1)];
      return growAt(place, lerp(near, far, random()), look());
    });
  }

  /** Plant the unbroken trees behind the ferry's pontoon, tall ones at the back and scrub hanging over the water before them. */
  function ferryTrees() {
    const random = seededRandom(1724);
    return FERRY_TREES.flatMap((stretch) => {
      const { tints, isPale } = stretch;
      const pick = (list) => list[Math.floor(random() * list.length)];
      const describe = (species, heights, spread) => () => {
        const height = lerp(...heights, random());
        return [pick(species), height, height * lerp(...spread, random()), pick(tints)];
      };
      return [
        ...plantRow(stretch, 7.5, [9, 14], random, describe(["oak"], [15, 20], [0.65, 0.8])),
        ...plantRow(
          stretch,
          isPale ? 4.6 : 6.5,
          [4, 6.5],
          random,
          isPale
            ? describe(["shrub", "oak", "shrub"], [6, 9], [0.9, 1.2])
            : describe(["oak", "ash"], [11, 15], [0.7, 0.9]),
        ),
        ...plantRow(stretch, 1.5, [-0.2, 2.6], random, describe(["shrub"], [2.6, 5], [1.2, 1.6])),
      ];
    });
  }

  /** Lay the timber ramp down the bare bank in the gap. */
  function rampParts() {
    const place = edgeBetween(GAP.ramp - 1, GAP.ramp + 1)[0];
    const [turn, length] = [Math.atan2(place.outX, place.outZ), 5.6];
    return Array.from({ length: 9 }, (_, i) => ({
      geometry: boxAt(1.9, 0.09, length / 9 - 0.05, 0, 0, lerp(-1, length - 1.3, i / 8) - 1)
        .rotateX(-0.42)
        .rotateY(turn)
        .translate(...pointAt(place, 0.4, TIDAL + 1.05)),
      color: i % 2 ? 0x75654d : 0x82725a,
    }));
  }

  /** Outline the bare earth of the gap. */
  function outlineGap() {
    const places = edgeBetween(GAP.from, GAP.to);
    const lineAt = (out) => places.map((place) => pointAt(place, out, 0)).map(([x, , z]) => [x, z]);
    return [...lineAt(0.4), ...lineAt(11).toReversed()];
  }

  /** Outline the painted ground that the bank takes the place of. */
  function outlineSlope() {
    const places = setOut(EDGE, 2);
    const lineAt = (out) => places.map((place) => pointAt(place, out, 0)).map(([x, , z]) => [x, z]);
    return [...lineAt(-1), ...lineAt(EARTH.at(-1)[0] - 0.05).toReversed()];
  }

  /** The opening through the trees to the gardens, where no others may grow. */
  const OPENING = [
    [151, -1826],
    [180, -1829],
    [181, -1852],
    [152, -1850],
  ];

  const BARE_GAP = EDGE.length ? outlineGap() : [];

  return {
    builds: [],
    keepClear: [],
    groundCuts: EDGE.length ? [outlineSlope()] : [],
    isBankBuiltAt: (x, z) => z < -1815 && x < DOWNSTREAM_END,
    listOvergrowth: () =>
      [...landmarkTrees(), ...waterside(), ...tufts(), ...ferryTrees()].filter(
        (plant) => !marbleHill.isBeforeCamera(plant),
      ),
    listPlants: () => [],
    /** Tell whether a plant that chance has placed is in the opening or the gap. */
    isInTheWay: ({ x, z }) => [OPENING, BARE_GAP].some((place) => util.pointInPolygon(x, z, place)),
    describeCover: ({ area }) => (EDGE.length ? [area(BARE_GAP, "#7d6b4e")] : []),
    listParts: () => [cheekPart(), ...deadBranchParts(), ...rampParts()],
    buildLandmarks: () => [bankMesh()],
  };
})();
