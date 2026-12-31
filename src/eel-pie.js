/*
 * The reach about Eel Pie Island: Twickenham's Embankment and York House's gardens, the island with its boatyards, clubs and chalets, and
 * the Ham bank across from it. src/reach-scenery.js builds it from OpenStreetMap; this file has what else is known about it, and what has
 * been made up to fill the gaps. The channel on the Twickenham side is after photographs, and so is the main channel's side from the
 * upstream tip to the big boathouse. The rest of that side and the island's downstream end, which is just woods, are kept plain.
 */
WeirPool.reachDesigns["eel-pie"] = (() => {
  const { util, pontoons, planting, eelPieMoorings, eelPieEmbankment, eelPieLandmarks } = WeirPool;
  const { eelPieHamSide, eelPieGreenery, eelPieRiverside, eelPieSlipway } = WeirPool;
  const growTree = eelPieGreenery.grow;
  const { toPoints, pointInPolygon } = util;
  const DATA = WeirPool.REACH_DATA?.["eel-pie"];
  if (!DATA) return undefined;

  const water = toPoints(DATA.water);
  const [ISLAND] = DATA.islands.map(({ points }) => toPoints(points));
  const downstreamCut = DATA.cuts.find(({ direction }) => direction === "downstream");
  const centreLine = toPoints(DATA.centreLine);
  /** Square metres that the island's small houses, built as boarded chalets, are smaller than. */
  const CHALET_AREA = 200;

  /**
   * Buildings that others built by hand stand in the place of, kept out of sight under the ground so that chance still gives the rest the
   * looks that they had.
   */
  const { SUNK } = WeirPool.radnorCrossDeep;
  /** An old brick building of two floors, as those about the churchyard look from the river. */
  const OLD_TERRACE = {
    levels: 2,
    builtLevels: 2,
    isOld: true,
    isRendered: false,
    hasBalconies: false,
  };
  /** What OpenStreetMap leaves out about some buildings, by their ids there. Heights are judged by eye from what each is. */
  const BUILDING_FACTS = {
    1151924462: { builtLevels: 2, isOld: true, isRendered: false, hasBalconies: false },
    397007157: SUNK,
    392359872: SUNK,
    392359875: SUNK,
    284814118: SUNK,
    397007165: SUNK,
    238947899: {
      levels: 3,
      isOld: true,
      isRendered: false,
      landmark: undefined,
      hasBalconies: false,
    },
    630613716: OLD_TERRACE,
    630613717: OLD_TERRACE,
    631392379: OLD_TERRACE,
    855330176: OLD_TERRACE,
    855330178: OLD_TERRACE,
    960900970: OLD_TERRACE,
  };

  /** Ground to paint, as [x, z] outlines: the Embankment, York House's gardens, the island's yards, and the Richmond Yacht Club's lawn. */
  const EMBANKMENT_PAVING = [
    [-534, -1688],
    [-492.4, -1730.3],
    ...eelPieEmbankment.EMBANKMENT,
    [-371, -1816],
    [-400, -1802],
    [-430, -1786],
    [-462, -1766],
    [-496, -1744],
    [-541, -1694],
  ];
  const YORK_HOUSE_GARDENS = [
    ...eelPieEmbankment.GARDEN_WALL,
    [-166, -1885],
    [-210, -1905],
    [-262, -1890],
    [-300, -1870],
  ];
  const YARD = [
    [-232.7, -1785.1],
    [-252.3, -1788.3],
    [-286.3, -1778.7],
    [-317.7, -1760.1],
    [-300, -1712],
    [-262, -1728],
    [-238, -1738],
    [-225, -1770],
  ];
  const CLUB_HARD = [
    [-357.6, -1748.4],
    [-394.7, -1735.9],
    [-397.8, -1739.1],
    [-409.3, -1744.3],
    [-410.6, -1733.9],
    [-405, -1722],
    [-385, -1728],
    [-358, -1738],
  ];
  const CLUB_LAWN = [
    [-232.8, -1704],
    [-207.5, -1718.3],
    [-215, -1723],
    [-225, -1716],
    [-236, -1709],
  ];

  /** The road and parking between the Embankment's beds and the Barmy Arms with its neighbours. */
  const PUB_FORECOURT = [
    [-428.1, -1788.4],
    [-390.3, -1806.8],
    [-397.6, -1823.1],
    [-405.7, -1826],
    [-415.3, -1818.1],
    [-425.9, -1821.8],
    [-437.8, -1811.1],
  ];

  /** Tell whether a point is on the Twickenham side of the main channel, which runs past the Ham side of the island. */
  function isOffHamSide(x, z) {
    const nearest = centreLine.reduce(
      (best, [middleX, middleZ], i) => {
        const distance = Math.hypot(x - middleX, z - middleZ);
        return distance < best.distance ? { distance, i } : best;
      },
      { distance: Infinity, i: 0 },
    );
    const i = Math.min(nearest.i, centreLine.length - 2);
    const [[ax, az], [bx, bz]] = [centreLine[i], centreLine[i + 1]];
    return (bx - ax) * (z - az) - (bz - az) * (x - ax) < 0;
  }

  /** Tell whether the Twickenham edge is earth: the beaches by Church Lane and the White Swan, and the overgrown bank between. */
  const isEarthBank = (x) => (x > -356.5 && x < -343) || (x > -155 && x < -66);
  const isWalledAt = (i, x) => i < downstreamCut.edge && !isEarthBank(x);

  /** Tell whether the Twickenham edge is an old stone wall: each side of the inlet by Church Lane, as far as the walls built apart. */
  const isStoneWall = (x, z) =>
    z < -1800 && ((x > -367.4 && x <= -356.5) || (x >= -343 && x < -304.5));
  /** Build that wall, darkened to suit those beside it, with a little ivy by the inlet. */
  const buildStoneWall = (steps) =>
    WeirPool.stoneWall.build(
      steps.filter(({ x0, z0, x1, z1 }) => isStoneWall((x0 + x1) / 2, (z0 + z1) / 2)),
      {
        name: "church-lane-wall",
        seed: 1720,
        tint: [0.66, 0.63, 0.54],
        ivyAt: (x) => (x < -332 ? 0.45 : 0.2),
      },
    );

  /** The two docks on the Ham side of the island. */
  const isDock = (x, z) =>
    (x > -381 && x < -358.7 && z < -1643.7) || (x > -225 && x < -203 && z < -1721);
  const isIslandWalledAt = (x, z) => eelPieEmbankment.isIslandWalled(x, z) || isDock(x, z);

  /** Tell whether the river's edge past the reach is walled: the Twickenham side, as far as Orleans Gardens. */
  const isStubWalledAt = (i) => i < 2;

  /** Number the pieces that what is built is drawn in: down to the slipway, down to the yard, and from there on. */
  const pieceAt = (x) => [-425, -300].filter((end) => x > end).length;

  /** Add to the mapped buildings what else is known about them, and mark those that are built one by one. */
  function describeBuildings(buildings) {
    const chalets = new Set(listChalets(buildings).map(({ id }) => id));
    return buildings.map((building) => ({
      ...building,
      ...BUILDING_FACTS[building.id],
      landmark: chalets.has(building.id) || eelPieLandmarks.IDS.includes(Number(building.id)),
    }));
  }

  /** Find the island's small houses, which are built as chalets. */
  function listChalets(buildings) {
    return buildings.filter(({ id, points }) => {
      const outline = toPoints(points);
      const area = Math.abs(
        outline.reduce((sum, [x, z], i) => {
          const [nextX, nextZ] = outline[(i + 1) % outline.length];
          return sum + x * nextZ - nextX * z;
        }, 0) / 2,
      );
      return (
        area < CHALET_AREA &&
        pointInPolygon(...outline[0], ISLAND) &&
        !eelPieLandmarks.IDS.includes(Number(id))
      );
    });
  }

  /** List the lawns, paving and yards to paint. */
  const describeCover = ({ area }) => [
    area(ISLAND, "#6f7c48"),
    area(EMBANKMENT_PAVING, "#a29d92"),
    area(PUB_FORECOURT, "#7d7a73"),
    area(YORK_HOUSE_GARDENS, "#6f8a42"),
    area(YARD, "#938e84"),
    area(CLUB_HARD, "#989387"),
    area(CLUB_LAWN, "#7d9a4a"),
  ];

  /** Trees placed by hand: those in photographs, the pin oaks along the Embankment, and those close about the yacht clubs. */
  const TREES = [
    ["ash", -401.6, -1731.2, 23, 16],
    ["willow", -445.5, -1707, 15, 8],
    ["willow", -449, -1702, 13, 6],
    ["oak", -457, -1695, 12, 11],
    ["ash", -446, -1694, 14],
    ["ash", -470, -1684, 17],
    ["oak", -478, -1673, 14],
    ["ash", -489, -1662, 13],
    ["ash", -395, -1729, 16],
    ["oak", -349, -1735, 19],
    ["ash", -340, -1728, 20],
    ["ash", -356, -1722, 18],
    ["oak", -224, -1766, 23],
    ["ash", -216, -1777, 21],
    ["ash", -229, -1758, 21],
    ["oak", -238, -1716, 19],
    ["ash", -211, -1729, 14],
    ["ash", -241, -1727, 21],
    ["oak", -212, -1741, 23],
    ["cedar", -187.5, -1874, 20.5, 19],
    ["cedar", -159, -1886, 17.5, 9.5],
    ["ash", -176, -1876, 12],
    ["willow", -148.6, -1864.6, 7.5],
    ["willow", -141.4, -1866.5, 10],
    ["oak", -136, -1872, 14],
    ["willow", -130, -1866.4, 9],
    ["willow", -121, -1866, 11],
    ["ash", -118, -1873, 13],
    ["willow", -114.6, -1865.6, 10],
    ["willow", -11.8, -1844.4, 8.8, 6.6],
    ["oak", 22, -1841, 9.2, 8],
    ["oak", -33.6, -1848.4, 5.6, 7.4],
    ["ash", 2.6, -1845.5, 10.5, 8.5],
  ].map(growTree);

  const listPlants = () => TREES;

  /** The trees of the churchyard, kept apart so that all others look as they did before these were planted. */
  const CHURCHYARD_TREES = [
    ["oak", -373.5, -1871, 15, 13],
    ["ash", -358.5, -1868, 12, 8],
    ["ash", -346, -1870, 9, 3.5],
    ["willow", -343, -1866, 10, 8],
    ["cedar", -327, -1874, 15, 13],
    ["oak", -320, -1868, 11, 10],
  ].map(growTree);

  /** The overgrown bank down from the Twickenham Yacht Club, and the climbers on the garden wall beside it. */
  const LOW_BANK = [
    [-154.6, -1861.1],
    [-137.9, -1861.3],
    [-125.4, -1862.1],
    [-106, -1860.4],
  ];
  const CLIMBERS = [
    [-178, -1860.4],
    [-167, -1861.2],
  ];
  const STUDIO_BANK = [
    [-443, -1714],
    [-464, -1695.6],
    [-481, -1675.6],
    [-503, -1650],
  ];

  /**
   * The trees and bushes about the two pubs, after photographs: the big ones by the White Swan's slipway, two on its terrace, next
   * door's, and the slim young ones on the Embankment before the Barmy Arms.
   */
  const PUB_PLANTS = [
    ["ash", -118.5, -1874.5, 18, 12],
    ["ash", -98.4, -1873.6, 3.6, 2.4],
    ["ash", -90, -1873, 3.4, 2.2],
    ["oak", -87.2, -1888.5, 7, 6.5],
    ["ash", -83, -1887.5, 4.6, 4.6],
    ["oak", -74.5, -1889, 4.4, 4],
    ["ash", -414.1, -1793.1, 6.4, 2.8],
    ["ash", -405.4, -1797.4, 6.2, 2.6],
    ["ash", -400.3, -1799.8, 7.6, 1.9],
    ["ash", -391.7, -1804, 6.4, 2.8],
  ].map(growTree);
  for (const { BUILT_OVER } of [eelPieEmbankment, eelPieHamSide, eelPieRiverside])
    BUILT_OVER.forEach(planting.buildOver);

  /** List the bushes that hang thickly over the water there and on the island below the bridge, and what else is planted by hand. */
  function listOvergrowth() {
    const random = util.seededRandom(1744);
    return [
      [LOW_BANK, { every: 0.5, aside: [-2.4, 0.5], foot: [1.2, 2], height: [1.4, 2.8] }],
      [LOW_BANK, { every: 0.7, aside: [-0.3, 0.9], foot: [0.2, 0.7], height: [1, 1.6] }],
      [CLIMBERS, { every: 0.3, aside: [-0.7, 0.5], foot: [1.7, 2.9], height: [1.1, 1.9] }],
      [STUDIO_BANK, { every: 0.8, aside: [-0.6, 2.2], foot: [1.6, 2.4], height: [1.2, 2.4] }],
    ]
      .flatMap(([line, row]) => planting.plantRow(line, random, { species: "shrub", ...row }))
      .concat(PUB_PLANTS, eelPieGreenery.listPlants(DATA));
  }

  /** Build the mapped pontoons and gangways, but for the Twickenham Yacht Club's, whose own is longer. */
  function pierParts() {
    const isClubGangway = (pier) => pier.length === 2 && pier[1][0] === -163.6;
    return pontoons.mappedPierParts(
      DATA.piers.map(toPoints).filter((pier) => !isClubGangway(pier)),
      { water, islands: [[...ISLAND, ISLAND[0]]] },
    );
  }

  return {
    seed: 1924,
    pieceAt,
    isWalledAt,
    isIslandWalledAt,
    isWallBuiltAt: (x, z) =>
      eelPieEmbankment.isMainlandBuilt(x, z) ||
      eelPieRiverside.isBankBuiltAt(x, z) ||
      isStoneWall(x, z),
    buildWalls: buildStoneWall,
    isIslandWallBuiltAt: eelPieEmbankment.isIslandBuilt,
    fitIsland: (outline) => outline,
    isLakeWalledAt: () => false,
    lakeLevel: 1.9,
    fitLake: (outline) => outline,
    isStubWalledAt,
    isBuiltUp: isOffHamSide,
    groundCuts: eelPieEmbankment.groundCuts,
    keepClear: [
      ...eelPieEmbankment.groundCuts,
      EMBANKMENT_PAVING,
      YORK_HOUSE_GARDENS,
      YARD,
      CLUB_HARD,
      CLUB_LAWN,
    ],
    describeCover,
    describeBuildings,
    listPlants,
    listOvergrowth,
    listAddedPlants: () => [
      ...eelPieGreenery.listAddedPlants(),
      ...eelPieRiverside.listPlants(),
      ...CHURCHYARD_TREES,
    ],
    moorBoats: () => [
      ...WeirPool.cruisers.moor(eelPieMoorings.cruisers),
      WeirPool.houseboats.moor(eelPieMoorings.houseboats),
      WeirPool.sailingDinghies.moor(eelPieMoorings.dinghies),
    ],
    *buildLandmarks() {
      yield* eelPieLandmarks.build(listChalets(DATA.buildings));
      yield* eelPieEmbankment.buildWalls();
      yield eelPieRiverside.buildWalls();
      if (!globalThis.IS_REACH_WORKER) yield* WeirPool.eelPiePeople.build();
    },
    listParts: () => [
      ...pierParts(),
      ...eelPieEmbankment.listParts(),
      ...eelPieHamSide.listParts(),
      ...eelPieSlipway.listParts(),
      ...eelPieRiverside.listParts(),
    ],
  };
})();
