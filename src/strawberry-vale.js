/*
 * The gardens and houses along Strawberry Vale that neighbour Mallard Place. OpenStreetMap has few of them, so most are
 * plausible stand-ins: suburban houses at the heads of long gardens that run down to the river wall.
 */

/**
 * Houses, by the front corner on their left as seen from the river or road, and the direction their front runs. Those marked
 * isMapped follow OpenStreetMap; the rest are invented.
 */
WeirPool.STRAWBERRY_VALE_HOUSES = [
  { corner: [-699, -801.5], along: [-0.3, -8.4], width: 8.5, depth: 11, isMapped: true },
  { corner: [-744, -809], along: [-2.9, -11.2], width: 13, depth: 11.4, isMapped: true },
  { corner: [-692, -783.5], along: [-3.5, -10], width: 10.5, depth: 9 },
  { corner: [-716, -820.5], along: [-4, -9], width: 9.5, depth: 9.5 },
  { corner: [-724, -838], along: [-4, -9], width: 10.5, depth: 9 },
  { corner: [-736, -873], along: [-5, -9], width: 9.5, depth: 9.5 },
  { corner: [-748, -893], along: [-5, -9], width: 11, depth: 9 },
  { corner: [-729, -631], along: [-5, -10], width: 13, depth: 9 },
  { corner: [-738, -650], along: [-5, -10], width: 12, depth: 9 },
  { corner: [-748, -670], along: [-5, -11], width: 13, depth: 9 },
  { corner: [-758, -692], along: [-4, -11], width: 13, depth: 9 },
  { corner: [-767, -716], along: [-3, -11], width: 13, depth: 9 },
];

/** Room for each house and its paths, as [x, z] outlines; the landscape keeps its own trees off them. */
WeirPool.STRAWBERRY_VALE_GROUNDS = WeirPool.STRAWBERRY_VALE_HOUSES.map(
  ({ corner: [x, z], along: [dx, dz], width, depth }) => {
    const length = Math.hypot(dx, dz);
    const [rx, rz] = [dx / length, dz / length];
    const margin = 4;
    return [
      [-margin, -margin],
      [width + margin, -margin],
      [width + margin, depth + margin],
      [-margin, depth + margin],
    ].map(([u, v]) => [x + rx * u + rz * v, z + rz * u - rx * v]);
  },
);

/**
 * List the shrubs that divide the gardens and the trees in them, for the landscape to plant with its own foliage.
 * @returns {Array<{species: string, x: number, z: number, y: number, height: number}>} Plants with fixed heights in metres.
 */
WeirPool.strawberryValePlants = () => {
  const { ground } = WeirPool.world.LEVELS;
  const { seededRandom, lerp } = WeirPool.util;
  const random = seededRandom(97);
  const trees = [
    ["willow", -659, -798, 9],
    ["ash", -676, -808, 8],
    ["oak", -684, -822, 9],
    ["willow", -689, -842, 9],
    ["ash", -703, -846, 10],
    ["oak", -707, -790, 11],
  ].map(([species, x, z, height]) => ({ species, x, z, y: ground, height }));
  const hedges = [
    [[-651, -783.5], [-688, -774], 22, 2.2],
    [[-663.5, -804], [-694, -797.5], 18, 1.9],
    [[-675, -824], [-708, -815.5], 18, 2],
    [[-687, -845], [-717, -835], 17, 2.3],
  ].flatMap(([[ax, az], [bx, bz], count, size]) =>
    Array.from({ length: count }, (_, i) => ({
      species: "shrub",
      x: lerp(ax, bx, i / (count - 1)) + random() * 0.6,
      z: lerp(az, bz, i / (count - 1)) + random() * 0.6,
      y: ground - 0.2,
      height: size * (0.7 + random() * 0.5),
    })),
  );
  return [...trees, ...hedges];
};

/**
 * Build the houses into a kit that is being filled, so that they share its materials.
 * @param {object} kit From createBuildingKit.
 */
WeirPool.addStrawberryVale = (kit) => {
  const { COLOR, surfaces, pick, createFrame, wallsOf, addMass, addOpening, addSlopedRoof } = kit;
  const WALLS = [
    [surfaces.brick, COLOR.redBrick],
    [surfaces.brick, COLOR.brownBrick],
    [surfaces.render, COLOR.offWhite],
  ];

  /** Build one two-storey house under a hipped tile roof, with a chimney, and windows all round. */
  function addHouse({ corner, along, width, depth }) {
    const frame = createFrame(corner, along);
    const rect = [0, width, 0, depth];
    const [eaves, crown] = [5.4, 8.6];
    const [surface, color] = pick(WALLS);
    addMass(frame, rect, [-0.3, eaves], surface, color);
    addSlopedRoof(frame, rect, {
      eaves: eaves - 0.05,
      crown,
      inset: Math.min(width, depth) / 2 - 0.4,
      color: pick([COLOR.tile, COLOR.redBrick, COLOR.slate]),
    });
    addMass(
      frame,
      [width * 0.7, width * 0.7 + 0.9, depth / 2 - 0.5, depth / 2 + 0.5],
      [eaves, crown + 1.1],
      surfaces.brick,
      COLOR.redBrick,
    );
    for (const [side, wall] of Object.entries(wallsOf(frame, rect))) {
      const bays = Math.max(2, Math.round(wall.length / 3.4));
      for (let bay = 0; bay < bays; bay++) {
        const from = ((bay + 0.5) * wall.length) / bays - 1;
        const isDoorway = side === "front" && bay === 1;
        addOpening(
          wall,
          isDoorway ? "doors" : "casement",
          isDoorway ? [from, 0.1, 2, 2.1] : [from, 0.9, 2, 1.3],
        );
        addOpening(wall, pick(["casement", "casementCurtained"]), [from, 3.5, 2, 1.2]);
      }
    }
  }

  WeirPool.STRAWBERRY_VALE_HOUSES.forEach(addHouse);
};
