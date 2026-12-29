/* Petersham: the open towpath by River Lane, the wooded Middlesex bank and Glover's Island. */
WeirPool.reachDesigns.petersham = (() => {
  const {
    riverLane: lane,
    petershamCoffee: coffee,
    petershamMoorings: moorings,
    petershamMeadows: meadows,
    util,
    planting,
    pontoons,
    shapedBanks,
  } = WeirPool;
  const reach = WeirPool.reaches.find("petersham");
  if (!reach) return undefined;
  const { water, islands, piers } = reach.map;
  const bank = WeirPool.riverLaneBank;
  /** Where chance plants nothing, about the open meadow that src/petersham-meadows.js paints. */
  const meadow = [
    [994, -2066],
    [1024, -2100],
    [1112, -2220],
    [1198, -2356],
    [1319, -2340],
    [1319, -2065],
    [1040, -2025],
    [997, -2052],
  ];
  const verge = [
    [745, -1935],
    [828, -1983],
    [945, -2064],
    [972, -2065],
    [984, -2058],
    [969, -2048],
    [930, -2020],
    [846, -1964],
    [775, -1923],
  ];
  /** Keep the bank open on the upstream side of the slipway. */
  const vergePlants = bank.plants;
  /** The towpath running downstream, with Petersham Lodge Woods on the right. */
  const towpath = [
    [722.1, -1913.4],
    [761.6, -1927.6],
    [814.6, -1951.1],
    [850.6, -1968.9],
    [877.3, -1992],
    [888.3, -2000.2],
    [907.6, -2014.5],
    [928.9, -2024.3],
    [957.7, -2047.7],
    [974.7, -2053.9],
  ];
  const fork = [
    [888.3, -2000.2],
    [893.5, -1991.2],
    [941.1, -1908],
  ];

  /** Trees in front of the view across the meadows to Richmond Hill, each as x, z and the metres to clear about it. */
  const HILL_VIEW_GAPS = [
    [1128, -2262, 10],
    [1165, -2327, 4],
    [1194, -2558, 4],
    [1207, -2513, 4],
    [1230, -2370, 4],
    [1252, -2552, 4],
    [1301, -2486, 4],
  ];

  /** Tell whether a plant would be buried in Richmond Hill or hide the view of it. */
  const isAgainstHill = ({ x, z }) =>
    Boolean(WeirPool.richmondHill?.isRaised(x, z)) ||
    HILL_VIEW_GAPS.some(([gapX, gapZ, room]) => Math.hypot(x - gapX, z - gapZ) < room);

  /** Mark the buildings that Richmond Hill has its own models of as landmarks, so that they are not built twice. */
  const leaveOutHillBuildings = (buildings) =>
    buildings.map((building) =>
      WeirPool.richmondHill?.builtIds.has(building.id)
        ? { ...building, landmark: "richmondHill" }
        : building,
    );

  /** Break up the skyline with broad old crowns, slender emergent trees and smaller riverside saplings. */
  function woodlandEdge() {
    const deep = [0.295, 0.35, 0.17],
      olive = [0.215, 0.36, 0.29],
      light = [0.236, 0.44, 0.38];
    const trees = [
      ["oak", 741, -1911, 19, 22, deep],
      ["ash", 752, -1916, 11, 9, light],
      ["willow", 778, -1940, 9, 13, olive],
      ["oak", 788, -1932, 14, 18, olive],
      ["poplar", 797, -1925, 24, 17, deep],
      ["poplar", 801, -1928, 21, 14, olive],
      ["ash", 816, -1944, 16, 14, light],
      ["oak", 829, -1951, 21, 24, deep],
      ["ash", 841, -1969, 8, 8, light],
      ["ash", 845, -1971, 5, 5, olive],
      ["oak", 858, -1966, 12, 16, olive],
      ["cedar", 872, -1967, 20, 14, deep],
      ["oak", 878, -1986, 19, 23, deep],
      ["ash", 875, -1997, 7, 8, light],
      ["ash", 881, -2000, 4.5, 4, olive],
      ["oak", 901, -2002, 17, 22, deep],
      ["ash", 906, -2003, 23, 17, olive],
      ["oak", 922, -2014, 12, 15, olive],
      ["ash", 941, -2026, 9, 8, light],
      ["oak", 953, -2035, 20, 24, deep],
      ["ash", 966, -2044, 15, 12, light],
    ].map(([species, x, z, height, breadth, tint]) =>
      WeirPool.eelPieGreenery.grow([
        species,
        x,
        z,
        height,
        breadth,
        WeirPool.world.LEVELS.ground - 0.08,
        tint,
      ]),
    );
    const random = util.seededRandom(1845);
    const ground = WeirPool.world.LEVELS.ground;
    const bushes = [];
    for (const inland of [true, false]) {
      const row = planting.plantRow(towpath, random, {
        species: "shrub",
        every: inland ? 0.68 : 0.46,
        aside: inland ? [3.1, 8.5] : [-5, -2.8],
        foot: [ground - 0.18, ground - 0.05],
        height: [0.65, 1.2],
      });
      for (const plant of row) {
        const { x, z } = plant;
        const cover = shapedBanks.patchiness(x, z, 0.105);
        if (
          x > 966 ||
          util.distanceToPolyline(x, z, fork) < 3 ||
          util.distanceToPolyline(x, z, towpath) < 2.65
        )
          continue;
        if (util.pointInPolygon(x, z, coffee.apron) || Math.hypot(x - 985, z + 2061) < 20) continue;
        if (!inland && (x < 815 || x > 919 || (x > 881 && x < 897) || cover < 0.32)) continue;
        const height = plant.height * (inland ? 0.9 + cover * 3.2 : 0.45 + cover * 1.65);
        bushes.push({
          ...plant,
          height,
          breadth: Math.min(height * 1.32, 3.3),
          tint: inland ? (random() < 0.6 ? deep : olive) : random() < 0.5 ? light : olive,
          staysGreen: true,
        });
      }
    }
    return [...trees, ...bushes].filter((plant) => !WeirPool.marbleHill.isBeforeCamera(plant));
  }

  /** Arch broad-crowned trees over River Lane and fill in the understorey behind the van and fence. */
  function laneCanopy() {
    const deep = [0.295, 0.35, 0.17],
      olive = [0.215, 0.36, 0.29],
      light = [0.236, 0.44, 0.38];
    const ground = WeirPool.world.LEVELS.ground;
    const trees = [
      ["oak", -6.5, 29.5, 20, 23, deep],
      ["oak", -13.5, 29, 18, 21, olive],
      ["ash", -7.5, 38, 21, 19, olive],
      ["oak", -12, 43, 19, 22, deep],
      ["oak", -6.5, 49, 22, 24, deep],
      ["ash", -8, 59, 20, 18, light],
      ["oak", -7, 70, 21, 23, olive],
      ["oak", -6.5, 83, 20, 22, deep],
      ["oak", 7.2, 27, 19, 22, olive],
      ["oak", 12, 30, 16, 18, deep],
      ["oak", 7, 36.5, 21, 24, deep],
      ["ash", 11.5, 41, 17, 15, light],
      ["oak", 7.2, 47, 20, 23, olive],
      ["oak", 11.5, 53, 18, 20, deep],
      ["ash", 7, 58, 21, 18, light],
      ["oak", 7.5, 69, 20, 23, deep],
      ["oak", 7, 81, 19, 22, olive],
      ["oak", -4.5, 95, 21, 24, deep],
      ["oak", 5.5, 98, 20, 23, olive],
    ].map(([species, s, d, height, breadth, tint]) => {
      const [x, z] = bank.at(s, d);
      return WeirPool.eelPieGreenery.grow([species, x, z, height, breadth, ground - 0.08, tint]);
    });
    const random = util.seededRandom(1914);
    const bushes = [];
    const addBush = (s, d, height, breadth) => {
      const [x, z] = bank.at(s, d);
      bushes.push({
        species: "shrub",
        x,
        z,
        y: ground - 0.12,
        height,
        breadth,
        tint: random() < 0.55 ? deep : olive,
        staysGreen: true,
      });
    };
    for (let d = 28.5; d <= 76; d += 2.6) {
      for (const s of [-6.8 - random() * 2.5, -11.5 - random() * 4.5])
        addBush(s, d + (random() - 0.5) * 1.4, 1.5 + random() * 1.9, 2.2 + random() * 1.5);
      for (const s of [6.4 + random() * 2.2, 9.5 + random() * 3.5])
        addBush(s, d + (random() - 0.5) * 1.4, 1.3 + random() * 1.8, 2.1 + random() * 1.4);
    }
    for (let s = -16; s <= -5.5; s += 2.2)
      addBush(s, 28 + random() * 2.5, 1.6 + random() * 1.5, 2.4 + random() * 1.2);
    for (let s = 12.5; s <= 24; s += 2.6)
      addBush(s, 22.8 + random() * 1.8, 1.1 + random() * 1.2, 2 + random() * 1.1);
    return [...trees, ...bushes];
  }

  /** Give the island a fringe of willows at its upstream point, and taller trees down the spine. */
  function islandTrees() {
    return [
      ["willow", 951, -2159, 11, 15],
      ["willow", 958, -2167, 13, 17],
      ["ash", 966, -2180, 20, 13],
      ["oak", 973, -2189, 16, 14],
      ["ash", 985, -2202, 19, 12],
      ["willow", 996, -2206, 12, 14],
      ["oak", 1004, -2218, 17, 13],
      ["ash", 1016, -2229, 18, 12],
      ["willow", 1023, -2235, 9, 11],
    ].map(WeirPool.eelPieGreenery.grow);
  }
  /** The close timber uprights and cap along the face of the island seen from the slip. */
  function islandParts() {
    const parts = [];
    const face = islands[0].slice(0, 7);
    for (const p of shapedBanks.setOut(face, 0.84)) {
      const [x, , z] = shapedBanks.pointAt(p, 0.55, 0);
      parts.push({
        geometry: util.rodBetween([x, -0.45, z], [x, 1.03, z], 0.115, 6),
        color: 0x484332,
      });
    }
    for (let i = 1; i < face.length; i++) {
      const frame = util.frameBetween(face[i - 1], face[i]);
      parts.push({
        geometry: util.framedBox(
          frame,
          0.28,
          0.16,
          frame.length + 0.04,
          0.55,
          1.04,
          frame.length / 2,
        ),
        color: 0x827962,
      });
    }
    return parts;
  }
  /** Tell whether a point is afloat past the reach's downstream edge, where a stage may run on into the next reach. */
  const isInWaterDownstream = ([x, z]) =>
    Boolean(reach.map.stub) && util.pointInPolygon(x, z, reach.map.stub.water);
  /** Place the mooring buoys and mapped floating stages. */
  function riverParts() {
    const markers = moorings.buoys.map(({ x, z }, i) => ({
      geometry: new THREE.SphereGeometry(0.32, 10, 7).scale(1, 1.2, 1).translate(x, 0.12, z),
      color: i === 1 ? 0xd5962a : 0xb13b25,
    }));
    const stages = pontoons.mappedPierParts(piers, {
      water,
      islands,
      isAfloat: isInWaterDownstream,
    });
    return [...markers, ...stages, ...islandParts()];
  }
  return {
    seed: 1728,
    pieceAt: (x, z) => (x < 915 ? 0 : z < -2250 ? 2 : 1),
    isWalledAt: () => false,
    isWallBuiltAt: lane.isBuiltAt,
    isIslandWalledAt: () => false,
    isIslandWallBuiltAt: () => false,
    fitIsland: (outline) => outline,
    isLakeWalledAt: () => false,
    lakeLevel: 1.9,
    fitLake: (outline) => outline,
    isStubWalledAt: () => false,
    isBuiltUp: () => true,
    groundCuts: [lane.cut],
    keepClear: [lane.clearing, meadow, verge, coffee.apron],
    isInTheWay: ({ x, z }) =>
      Math.hypot(x - 981.5, z + 2064.3) < 19 ||
      (x > 720 && x < 972 && util.distanceToPolyline(x, z, towpath) < 10) ||
      isAgainstHill({ x, z }),
    describeCover: ({ area }) => [
      ...meadows.describeGround(),
      area(verge, "#58783b"),
      area(lane.apron, "#716d65"),
      area(coffee.apron, "#716556"),
    ],
    describeBuildings: leaveOutHillBuildings,
    listPlants: () => islandTrees(),
    /* The meadows' plants go last in each list, so that the chance that shapes all the others is drawn as before. */
    listOvergrowth: () => [...vergePlants(), ...meadows.listReeds()],
    listAddedPlants: () => [
      ...coffee.listPlants(),
      ...woodlandEdge(),
      ...laneCanopy(),
      ...meadows.listShrubs(),
    ],
    moorBoats: () => WeirPool.cruisers.moor(moorings.boats),
    *buildLandmarks() {
      yield* lane.buildLandmarks();
      yield coffee.buildLandmark();
      yield* meadows.build();
    },
    listParts: () => [...lane.listParts(), ...riverParts(), ...meadows.listParts()],
  };
})();
