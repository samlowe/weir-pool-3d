/*
 * The Twickenham side of the reach past Ham House: Marble Hill House at the head of its lawn, with the iron fence and rough grass along
 * the riverside path and the woods that frame it, after a photograph from that path; Orleans House's Octagon; and the
 * ferry's landing. Trees are in leaf though the photograph is of winter, and the weeds before the lawn are kept shorter than
 * in it where they would hide the house from a boat.
 */
WeirPool.marbleHill = (() => {
  const { util, world, planting, eelPieGreenery, hammertonsLanding } = WeirPool;
  const { ground: GROUND } = world.LEVELS;
  const { lerp, seededRandom } = util;
  const MARBLE_HILL_LAWN = [
    [457, -2151],
    [477, -2160],
    [502, -2127],
    [514, -2106],
    [582, -2090],
    [610, -2041],
    [628, -2020],
    [580, -2018],
    [557, -2003],
    [558, -1985],
    [598, -1992],
    [572, -1973],
    [530, -1955],
    [514, -1982],
    [492, -1984],
    [466, -2030],
    [456, -2076],
  ];
  /** The riverside path before the lawn, as in OpenStreetMap, running downstream with the river on its right. */
  const PATH = [
    [496.4, -1948.3],
    [523.3, -1956.3],
    [549.5, -1968.2],
    [576.9, -1980.1],
    [598.4, -1991.4],
    [622.2, -2000.4],
  ];
  /** Where along it the house is seen between the trees from the river, by x. */
  const VIEW = { from: 515, to: 600 };
  const FENCE = { inland: 4, every: 0.16, height: 1, bar: 0.016 };
  const IRON = 0x23262a;
  /** The low walls to either side of the house's front, on the river side of the path that passes it. */
  const TERRACE_WALLS = [
    [
      [391, -2121.6],
      [420, -2132.6],
      [448.5, -2142.4],
    ],
    [
      [484, -2154.6],
      [536, -2174.2],
    ],
  ];

  /** Colours of leaves as hue, saturation and lightness. */
  const TINT = {
    evergreen: [0.3, 0.3, 0.13],
    dark: [0.26, 0.36, 0.2],
    bramble: [0.235, 0.32, 0.23],
    fresh: [0.24, 0.42, 0.32],
    straw: [0.115, 0.4, 0.46],
    dry: [0.095, 0.34, 0.38],
    grass: [0.2, 0.36, 0.33],
  };

  /** Find a place by the house, from metres to the right of its front's left end and inland of it. */
  function besideHouse(across, inland) {
    const { origin, right } = WeirPool.MARBLE_HILL_PLOT;
    const size = Math.hypot(...right);
    const [rx, rz] = right.map((part) => part / size);
    return [origin[0] + rx * across + rz * inland, origin[1] + rz * across - rx * inland];
  }

  /**
   * The trees that frame the house: each a species, metres to the right of its front and inland, height, breadth and colour. The big
   * evergreen at its left shoulder and the dark ones to its right are as in the photograph; the others fill the woods behind them.
   */
  const FRAMING_TREES = [
    ["oak", -7.5, 11, 19, 13, TINT.evergreen],
    ["oak", -13, 5, 12, 10, TINT.evergreen],
    ["shrub", -7, 1.5, 4.5, 6, TINT.dark],
    ["shrub", -11, 0, 3.5, 5, TINT.bramble],
    ["ash", -20, 8, 21, 14],
    ["oak", -30, 2, 20, 15],
    ["ash", -40, 9, 23, 15],
    ["oak", -51, -2, 21, 16],
    ["ash", -62, 5, 22, 15],
    ["oak", -74, -6, 20, 16],
    ["oak", -36, 24, 22, 16],
    ["oak", 28.5, 7, 12.5, 7.5, TINT.evergreen],
    ["oak", 37, 14, 19, 13],
    ["oak", 45, 4, 17, 17, TINT.dark],
    ["shrub", 31, 2, 4, 6, TINT.dark],
    ["ash", 57, 10, 20, 15],
    ["oak", 67, 1, 18, 15],
    ["ash", 78, 9, 21, 15],
    ["oak", 90, 2, 19, 16],
  ];

  /** The edges of the woods that face the lawn, each with its wood on the left. */
  const WOOD_EDGES = [
    [
      [464, -2016],
      [458, -2034],
      [454, -2060],
      [451, -2092],
      [448, -2128],
      [440, -2140],
      [392, -2122],
    ],
    [
      [540, -2176],
      [482, -2155],
    ],
    [
      [572, -2137],
      [524, -2114],
    ],
    [
      [642, -2024],
      [618, -2046],
      [600, -2070],
      [590, -2094],
    ],
  ];

  /** Close the gaps under the trees along the woods' edges with dark scrub, as the photograph has no light under them. */
  function woodlandScrub() {
    const random = seededRandom(1729);
    const row = { species: "shrub", every: 1.5, aside: [-6, 0.5] };
    return WOOD_EDGES.flatMap((line) =>
      planting.plantRow(line, random, { ...row, foot: [GROUND - 0.2, GROUND], height: [1.8, 4.6] }),
    ).map((plant) => ({
      ...plant,
      breadth: plant.height * 1.6,
      tint: random() < 0.6 ? TINT.dark : TINT.bramble,
      staysGreen: true,
    }));
  }

  /**
   * Describe the lawn's mown stripes, which run from the house towards the river, as a shape for src/ground.js to paint.
   * @param {(points: number[][], color: string) => object} area Describes a polygon, from there.
   * @returns {object} The shape.
   */
  function mownStripes(area) {
    const [MOWN, WIDTH, FROM, TO] = ["#597b3c", 3.6, -45, 75];
    const stripes = [];
    for (let across = FROM; across < TO; across += WIDTH * 2)
      stripes.push(
        area(
          [
            [across, 0],
            [across + WIDTH, 0],
            [across + WIDTH, -215],
            [across, -215],
          ].map((place) => besideHouse(...place)),
          MOWN,
        ),
      );
    const { box } = area(MARBLE_HILL_LAWN, MOWN);
    return {
      box,
      paint: (context, origin, scale) => {
        context.save();
        context.beginPath();
        for (const [x, z] of MARBLE_HILL_LAWN)
          context.lineTo((x - origin.minX) * scale, (z - origin.minZ) * scale);
        context.clip();
        for (const stripe of stripes) stripe.paint(context, origin, scale);
        context.restore();
      },
    };
  }

  /** Plant the trees and dark shrubs about the house. */
  const framingTrees = () =>
    FRAMING_TREES.map(([species, across, inland, height, breadth, tint]) =>
      eelPieGreenery.grow([
        species,
        ...besideHouse(across, inland),
        height,
        breadth,
        GROUND - 0.1,
        tint,
      ]),
    );

  /** Grow dry weeds, scrub and rough grass between the path and the fence: low where the house is seen over them, tall elsewhere. */
  function pathsideWeeds() {
    const random = seededRandom(1724);
    const row = { foot: [GROUND - 0.05, GROUND], height: [0, 1] };
    const isInView = ({ x }) => x > VIEW.from && x < VIEW.to;
    const weeds = planting
      .plantRow(PATH, random, { ...row, species: "reeds", every: 0.26, aside: [-3.9, -1.7] })
      .map((plant) => {
        const thicket = 0.75 + 0.35 * Math.sin(plant.x * 0.55) + 0.2 * Math.sin(plant.x * 1.7);
        const tall = isInView(plant) ? lerp(0.08, 0.2, plant.height) : lerp(0.8, 1.9, plant.height);
        const roll = random();
        return {
          ...plant,
          height: tall * thicket,
          breadth: lerp(0.6, 1.1, random()),
          tint: roll < 0.45 ? TINT.straw : roll < 0.8 ? TINT.dry : TINT.grass,
          staysGreen: true,
        };
      });
    const scrub = planting
      .plantRow(PATH, random, { ...row, species: "shrub", every: 1.7, aside: [-3.7, -2.2] })
      .map((plant) => {
        const height = isInView(plant)
          ? lerp(0.08, 0.16, plant.height)
          : lerp(0.9, 2.2, plant.height);
        const tint = random() < 0.5 ? TINT.bramble : TINT.fresh;
        return { ...plant, height, breadth: height * 1.7, tint, staysGreen: true };
      });
    return [...weeds, ...scrub];
  }

  /** Grow broken beds of sedge at the tide line and shorter, drier tufts up the exposed slope below the lawn. */
  function riverVerge() {
    const { setOut, heightOn, patchiness, pointAt } = WeirPool.shapedBanks;
    const edge = util
      .toPoints(WeirPool.REACH_DATA?.["ham-house"]?.water ?? [])
      .filter(([x, z]) => x > 480 && x < 630 && z < -1930)
      .toReversed();
    const slope = world.BANK_PROFILES.tidal.toReversed();
    const random = seededRandom(1731);
    const plants = [];
    for (const place of setOut(edge, 0.32)) {
      if (place.x < VIEW.from || place.x > VIEW.to) continue;
      for (const base of [-0.48, 0.24, 0.95, 1.7]) {
        const inland = base + (random() - 0.5) * 0.68;
        const cover = patchiness(place.along, inland * 3, 0.36);
        if (cover < random() * 0.77) continue;
        const [x, y, z] = pointAt(place, inland, heightOn(slope, inland) - 0.1);
        const wet = inland < 0;
        const scrub = !wet && cover > 0.66 && random() < 0.38;
        const height = (wet ? 1.45 : 0.72) * (0.42 + cover * 0.6) * lerp(0.7, 1.25, random());
        plants.push({
          species: scrub ? "shrub" : "reeds",
          x,
          y,
          z,
          height,
          breadth: height * (scrub ? 1.7 : 1.1),
          tint: scrub ? TINT.bramble : random() < (wet ? 0.8 : 0.45) ? TINT.grass : TINT.straw,
          staysGreen: true,
        });
      }
    }
    return plants;
  }

  /** Metres that trees and lower plants are kept from a camera on the bank. */
  const VIEW_ROOM = { tree: 9, low: 4 };
  /** Tell whether a plant would be in front of one. */
  const isBeforeCamera = ({ species, x, z }) =>
    WeirPool.TRACKSIDE_SPOTS.some(
      ([viewX, , viewZ]) =>
        Math.hypot(x - viewX, z - viewZ) <
        (["shrub", "reeds"].includes(species) ? VIEW_ROOM.low : VIEW_ROOM.tree),
    );

  /** Shift a line of [x, z] points so many metres to its left. */
  const shiftLeft = (line, metres) =>
    line.map(([x, z], i) => {
      const [[ax, az], [bx, bz]] = [
        line[Math.max(0, i - 1)],
        line[Math.min(line.length - 1, i + 1)],
      ];
      const length = Math.hypot(bx - ax, bz - az);
      return [x + ((bz - az) / length) * metres, z - ((bx - ax) / length) * metres];
    });

  /** Describe the upright faces of a line of points, each running left to right as seen from its right. */
  const wallsAlong = (kit, line) =>
    line.slice(1).map((to, i) => {
      const [[ax, az], [bx, bz]] = [line[i], to];
      const frame = kit.createFrame([ax, az], [bx - ax, bz - az]);
      return kit.createWall(frame, [0, 0], [Math.hypot(bx - ax, bz - az), 0]);
    });

  /** Stand the dark iron estate fence between the weeds and the lawn. */
  function addFence(kit) {
    const { addPatch, addBar, surfaces } = kit;
    const { every, height, bar } = FENCE;
    for (const wall of wallsAlong(kit, shiftLeft(PATH, FENCE.inland))) {
      for (const y of [0.18, height - 0.16])
        addPatch(wall, [0, y, wall.length, 0.035], surfaces.plain, IRON);
      for (let s = 0; s < wall.length; s += every)
        addPatch(wall, [s, 0, bar, height], surfaces.plain, IRON);
      for (let s = 0; s < wall.length; s += every * 14)
        addBar(wall, [s, s + 0.05], [0, height + 0.08], [-0.025, 0.025], IRON);
    }
  }

  /** Build the low pale walls that end the lawn to either side of the house. */
  function addTerraceWalls(kit) {
    for (const wall of TERRACE_WALLS.flatMap((line) => wallsAlong(kit, line))) {
      kit.addBar(wall, [0, wall.length], [0, 0.72], [-0.3, 0], 0xb3ab98);
      kit.addBar(wall, [-0.05, wall.length + 0.05], [0.72, 0.86], [-0.38, 0.08], 0xd2ccbb);
    }
  }

  /** Build the houses, the boathouse, and the walls and fences, with one mesh for each material, and moor the rest of the row. */
  function buildLandmarks() {
    const kit = WeirPool.createBuildingKit({ name: "marble-hill", seed: 1724 });
    WeirPool.addMarbleHillHouse(kit);
    WeirPool.addOrleansOctagon(kit);
    hammertonsLanding.addBoathouse(kit);
    addFence(kit);
    addTerraceWalls(kit);
    kit.addMeshes();
    return [kit.group, ...hammertonsLanding.moorRow()];
  }

  return {
    /** Ids in OpenStreetMap of the buildings that this file builds in full, which are otherwise plain blocks. */
    builds: ["24011012", "631392416"],
    keepClear: [MARBLE_HILL_LAWN],
    groundCuts: [],
    isBankBuiltAt: () => false,
    listOvergrowth: () =>
      [...framingTrees(), ...woodlandScrub(), ...pathsideWeeds(), ...riverVerge()].filter(
        (plant) => !isBeforeCamera(plant),
      ),
    listPlants: () => [],
    isBeforeCamera,
    describeCover: ({ area }) => [area(MARBLE_HILL_LAWN, "#56783a"), mownStripes(area)],
    listParts: () => hammertonsLanding.listParts(),
    buildLandmarks,
  };
})();
