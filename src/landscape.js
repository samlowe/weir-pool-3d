/**
 * Build the ground, river banks, trees and reeds.
 * @param {object} [options] How to build them.
 * @param {boolean} [options.isBatched] Whether to gather the weir reach's plants and ground into few meshes.
 * @param {(id: string, steps: Generator) => void} [options.postpone] Takes charge of building the scenery of each reach past the weir's,
 *   given its id and the work, which returns a group to add to the scene. Without it they are all built at once.
 * @returns {THREE.Group} All that has been built.
 */
WeirPool.createLandscape = ({ isBatched = true, postpone } = {}) => {
  const { world, util, banks: riverBanks, ground, grass, planting, occlusion } = WeirPool;
  const { LEVELS, BANK_PROFILES, DOWNSTREAM_SEAM } = world;
  const { toPoints, pointInPolygon, seededRandom, lerp } = util;
  const { bounds } = WeirPool.reaches.find("weir");
  const group = new THREE.Group();
  const random = seededRandom(5);
  /** Chance for the reach below the seam, kept apart so that adding to it never reshuffles the planting above. */
  const downstreamRandom = seededRandom(83);
  const upstreamArea = { ...bounds, minZ: DOWNSTREAM_SEAM };
  const downstreamArea = { ...bounds, maxZ: DOWNSTREAM_SEAM };
  const woods = MAP_DATA.woods.map(toPoints);
  const downstreamWoods = MAP_DATA.downstream.woods.map(toPoints);
  const upstreamWaters = [world.tidalWater, world.upperWater, ...world.locks];
  const [, , skiffLock] = world.locks;
  /** The river past the weir's reach as it was mapped before there were any others, which the weir's own plants still go by. */
  const formerBeyond = toPoints(MAP_DATA.downstream.beyond);
  const plantedWaters = [world.tidalWater, world.mappedUpperWater, ...world.locks];
  const isFormerWater = (x, z) =>
    [...plantedWaters, world.downstreamWater, formerBeyond].some((polygon) =>
      pointInPolygon(x, z, polygon),
    );
  const lowerReaches = WeirPool.reaches.all().filter(({ map }) => map);
  const hasLowerReaches = lowerReaches.length > 0;
  const firstLower = lowerReaches[0] ?? null;
  const lastReach = lowerReaches[lowerReaches.length - 1] ?? null;
  /** The river past the last reach, which is only seen from afar. */
  const stub = lastReach
    ? {
        ...lastReach.map.stub,
        isWalledAt: () => false,
      }
    : { water: world.beyondWater, islands: [] };
  const waters = [
    ...upstreamWaters,
    world.downstreamWater,
    ...(firstLower ? [firstLower.map.water, ...firstLower.map.lakes] : []),
  ];
  const stubWaters = [
    ...(lastReach ? [lastReach.map.water, ...lastReach.map.lakes] : [world.downstreamWater]),
    stub.water,
  ];
  const stubIslands = [...(lastReach?.map.islands ?? []), ...stub.islands];
  const [weirEndX, weirEndZ] = world.weir[world.weir.length - 1];
  const townStart = world.tidalWater.findIndex(
    ([x, z]) => Math.hypot(x - weirEndX, z - weirEndZ) < 0.5,
  );
  const townEnd = world.tidalWater.findIndex(([x], i) => i > townStart && x < -460);
  const crossings = [MAP_DATA.suspensionBridge, MAP_DATA.girderBridge, ...MAP_DATA.lockGates].map(
    toPoints,
  );

  const ANGLERS_CAR_PARK = [
    [-195, 90],
    [-179, 90],
    [-179, 112],
    [-195, 112],
  ];
  const stationYard = extendLine([world.SLIPWAY.top, world.SLIPWAY.bottom], 13).slice(0, 2);

  /** Tell whether a point is in water near the weir-radnor boundary. */
  function isWeirWater(x, z) {
    return (
      waters.some((polygon) => pointInPolygon(x, z, polygon)) &&
      !(firstLower?.map.islands ?? []).some((island) => pointInPolygon(x, z, island))
    );
  }

  /** Tell whether a point is in water near the last reach and its stub. */
  function isStubWater(x, z) {
    return (
      stubWaters.some((polygon) => pointInPolygon(x, z, polygon)) &&
      !stubIslands.some((island) => pointInPolygon(x, z, island))
    );
  }

  /** Tell whether a stretch of bank passes the lifeboat slipway or the boat rollers, where it must be cut finely to end neatly. */
  const isNearSlipway = (ax, az, bx, bz) =>
    [0, 0.25, 0.5, 0.75, 1].some((t) =>
      [world.isOnSlipway, world.isOnRollers].some((isOn, i) =>
        isOn(lerp(ax, bx, t), lerp(az, bz, t), i ? 1.5 : 6),
      ),
    );

  /** Tell whether a point on the water's edge has no wall or slope: it is a kerb, a slipway, or a wall that is built elsewhere. */
  const isGap = (x, z) =>
    util.closestOnPolyline(x, z, world.FERRY_SLIP.shore).distance < 0.05 ||
    world.isMallardWall(x, z) ||
    world.isOnSlipway(x, z, 0.4) ||
    (world.isOnRollers(x, z, 0.15) && !world.isLockIslandEdge(x, z));

  /**
   * Find the stretches along the footbridge beach and the quay below the barge lock, and the walls about the lock's entrance, which
   * lock-entrance.js draws. The stretches still count as earth, so that chance falls on the banks either side as before.
   */
  const describeStep = (x, z) => ({
    isBuiltElsewhere:
      WeirPool.footbridgeBeach.isEdge(x, z) ||
      world.isLockEntranceWall(x, z) ||
      WeirPool.strawberryValeBank.isUpstreamPiling(x, z),
  });

  /** The old stone walls upstream of the Wharf: in the gap between the planted banks, and from the lower one round to its inlet. */
  const STONE_WALLS = [
    [
      [-251, -53.6],
      [-254.2, -50],
      [-257.9, -53.9],
      [-256.1, -57.8],
    ],
    [
      [-296, -79.1],
      [-326.9, -96.7],
      [-329.5, -94.7],
      [-342.7, -104.6],
    ],
  ];
  /** Tell whether a step of a bank is part of one of them, or of the walls round the lock islands. */
  const isStoneStep = ({ kind, x0, z0, x1, z1 }) =>
    kind === "wall" &&
    (world.isLockIslandEdge((x0 + x1) / 2, (z0 + z1) / 2) ||
      STONE_WALLS.some(
        (wall) => util.distanceToPolyline((x0 + x1) / 2, (z0 + z1) / 2, wall) < 0.3,
      ));

  /**
   * Trace a bank of this reach.
   * @param {number[][]} polygon The water's outline.
   * @param {(i: number, x: number, z: number) => boolean} isWalledAt Whether an edge is walled, besides those that always are.
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} [limits] Where the outline is only cut off, not a bank.
   * @param {(x: number, z: number) => boolean} [isWater] Whether a point is in water, where an outline is no bank.
   * @returns {object[]} Its steps.
   */
  const traceBank = (polygon, isWalledAt, limits = bounds, isWater = isFormerWater) =>
    riverBanks.traceBank(polygon, {
      limits,
      isWater,
      isOpenAt: isGap,
      isWalledAt: (i, x, z) =>
        isWalledAt(i, x, z) || world.isLockIslandEdge(x, z) || world.isTestReachWall(x, z),
      isIntricate: isNearSlipway,
      describeStep,
    });

  /** Trace the banks above the seam, for an outline of the river above the weir and a test for water. */
  const traceUpstreamBanks = (upperWater, isWater) => [
    {
      profile: BANK_PROFILES.tidal,
      level: LEVELS.tidal,
      steps: traceBank(world.tidalWater, (i) => i >= townStart && i < townEnd, bounds, isWater),
    },
    {
      profile: BANK_PROFILES.upper,
      level: LEVELS.upper,
      steps: traceBank(upperWater, () => false, bounds, isWater),
    },
    { profile: null, level: LEVELS.lock, steps: traceBank(skiffLock, () => true) },
  ];
  /** Tell whether a point is in what is water now, whatever is mapped behind the weir's low end. */
  const isOpenWater = (x, z) => isFormerWater(x, z) || pointInPolygon(x, z, world.upperWater);
  const upstreamBanks = traceUpstreamBanks(world.upperWater, isOpenWater);
  /** The banks as mapped, which plants are placed along so that none shift. */
  const plantedUpstreamBanks = traceUpstreamBanks(world.mappedUpperWater, isFormerWater);
  const asTidalBank = (steps) => ({ profile: BANK_PROFILES.tidal, level: LEVELS.tidal, steps });

  /** Trace the banks from Mallard Place to the downstream edge, joined to those above. */
  function traceDownstreamBank() {
    const steps = traceBank(world.downstreamWater, (i, x, z) =>
      WeirPool.strawberryValeBank.isUpstreamPiling(x, z),
    );
    for (const [{ steps: above }] of [upstreamBanks, plantedUpstreamBanks])
      riverBanks.joinReaches(above, steps);
    return asTidalBank(steps);
  }

  /** Trace the banks of the river past the weir's reach as it was first mapped. */
  function traceFormerBeyond() {
    const limits = {
      minX: -Infinity,
      maxX: Infinity,
      minZ: Math.min(...formerBeyond.map(([, z]) => z)),
      maxZ: Infinity,
    };
    return asTidalBank(traceBank(formerBeyond, () => false, limits));
  }

  /** Trace the banks of the river past the last reach and of the islands in it, the river's own first. */
  function traceStubBanks() {
    const { water, islands: innerIslands, cuts, isWalledAt } = stub;
    const traced = [
      riverBanks.traceBank(water, { cuts, isWater: isStubWater, isWalledAt }),
      ...innerIslands.map((island) =>
        riverBanks.traceBank(island, { isIsland: true, isWater: isStubWater }),
      ),
    ].map(asTidalBank);
    if (lastReach) {
      const upstreamCut = cuts.find((cut) => cut.direction === "upstream");
      if (upstreamCut) {
        const downEdge =
          lastReach.map.cuts.find((cut) => cut.direction === "downstream")?.edge ?? Infinity;
        const [leftWalled, rightWalled] = lastReach.cutWalled?.downstream ?? [false, false];
        riverBanks.joinAtCut(traced[0].steps, lastReach.map.water, {
          cuts: lastReach.map.cuts,
          isWater: isStubWater,
          isWalledAt: (i) => (i < downEdge ? leftWalled : rightWalled),
          cutPoints: upstreamCut.points,
        });
      }
    }
    return traced;
  }

  /** The banks that the weir's own plants follow. They are always joined as if there were no other reaches, as plants shift with them. */
  const plantedBanks = [traceDownstreamBank(), traceFormerBeyond()];
  riverBanks.joinReaches(...plantedBanks.map(({ steps }) => steps));
  const downstreamBank = hasLowerReaches ? traceDownstreamBank() : plantedBanks[0];
  const stubBanks = hasLowerReaches ? traceStubBanks() : [plantedBanks[1]];
  let radnorCutSteps = [];
  if (firstLower) {
    const upstreamCut = firstLower.map.cuts.find((cut) => cut.direction === "upstream");
    if (upstreamCut) {
      const downEdge =
        firstLower.map.cuts.find((cut) => cut.direction === "downstream")?.edge ?? Infinity;
      const [leftWalled, rightWalled] = firstLower.cutWalled?.upstream ?? [false, false];
      radnorCutSteps = riverBanks.joinAtCut(downstreamBank.steps, firstLower.map.water, {
        cuts: firstLower.map.cuts,
        isWater: isWeirWater,
        isWalledAt: (i) => (i < downEdge ? leftWalled : rightWalled),
        cutPoints: upstreamCut.points,
      });
    }
  }
  const banks = [...upstreamBanks, downstreamBank];

  /**
   * Describe the weir reach's painted ground layers plus its immediate downstream seam strip (in river order),
   * without instantiating or scanning any distant lower reaches.
   * @returns {object[]} The layers of each, the weir's first, for ground.flattenLayers.
   */
  function describeWeirGround() {
    const { area, line, eraseArea, eraseLine } = ground;
    const depthOf = ({ minZ, maxZ }) => maxZ - minZ;
    const patches = 2600;
    const downstreamPatches = Math.round(
      (patches * depthOf(downstreamArea)) / depthOf(upstreamArea),
    );
    const weirLayers = {
      patches: [
        ...ground.grassPatches(downstreamArea, downstreamPatches, downstreamRandom),
        ...ground.grassPatches(upstreamArea, patches, random),
      ],
      cover: [...woods, ...downstreamWoods].map((wood) => area(wood, "#56603a")),
      paths: [
        line(
          world.tidalWater.slice(townStart, townEnd).filter(([x]) => x > -124),
          "#b9ac90",
          9,
        ),
        ...[...MAP_DATA.paths, ...MAP_DATA.downstream.paths].map(({ points, road }) =>
          line(toPoints(points), road ? "#74736f" : "#b9ac90", road ? 5.5 : 2.4),
        ),
        line(stationYard, "#a9a69c", 11),
        area(ANGLERS_CAR_PARK, "#74736f"),
      ],
      cuts: [
        ...[...upstreamWaters, world.downstreamWater].map((water) => eraseArea(water)),
        eraseArea(world.ferryForeshore),
        eraseArea(WeirPool.footbridgeBeach.outline),
        eraseArea(world.rollerOutline(0, 12)),
        eraseLine(world.weir, 2),
        eraseLine([world.SLIPWAY.top, world.SLIPWAY.bottom], world.SLIPWAY.width, "butt"),
        ...riverBanks.slopeOutlines(banks).map((slope) => eraseArea(slope)),
        ...WeirPool.strawberryValeBank.upstreamGroundCuts.map((cut) => eraseArea(cut)),
      ],
    };
    const radnorSeam = firstLower
      ? ground.seamLayersFor(bounds, firstLower, {
          boundarySteps: radnorCutSteps,
          extraCuts: WeirPool.strawberryValeBank.radnorGroundCuts,
        })
      : {
          patches: [],
          cover: [],
          paths: [],
          cuts: [
            eraseArea(stub.water, stub.islands),
            ...riverBanks.slopeOutlines(stubBanks).map((slope) => eraseArea(slope)),
          ],
        };
    return [weirLayers, radnorSeam];
  }

  /**
   * Outline the land about a bank of the river past the last reach, along the top of the bank.
   * @param {object} bank One of stubBanks.
   * @param {number[][]} [cut] The two ends of the line across the river that the bank starts from. The top of the bank is followed
   *   along to that line, and the outline goes from one side of the river to the other without crossing it.
   * @returns {number[][]} Points as [x, z] pairs.
   */
  function topsOf({ steps }, cut) {
    const [reach] = BANK_PROFILES.tidal[0];
    const isOnCut = (x, z) => cut !== undefined && util.distanceToPolyline(x, z, cut) < 0.01;
    const isCutAcross = ({ x0, z0, x1, z1 }) => isOnCut(x0, z0) && isOnCut(x1, z1);
    const topOfBank = ({ x0, z0, x1, z1 }, [x, z], [outX, outZ]) => {
      const top = [x + outX * reach, z + outZ * reach];
      if (!isOnCut(x, z)) return top;
      const [[ax, az], [bx, bz]] = cut;
      const [alongX, alongZ, normalX, normalZ] = [x1 - x0, z1 - z0, bz - az, ax - bx];
      const off = (top[0] - ax) * normalX + (top[1] - az) * normalZ;
      const t = off / (alongX * normalX + alongZ * normalZ);
      return [top[0] - alongX * t, top[1] - alongZ * t];
    };
    const firstCut = steps.findIndex(isCutAcross);
    const ordered = [...steps.slice(firstCut + 1), ...steps.slice(0, firstCut + 1)];
    return ordered
      .filter((step) => !isCutAcross(step))
      .flatMap((step) => [
        topOfBank(step, [step.x0, step.z0], step.start),
        topOfBank(step, [step.x1, step.z1], step.end),
      ])
      .filter(([x, z], i, all) => !i || Math.hypot(x - all[i - 1][0], z - all[i - 1][1]) > 0.05);
  }

  /** Outline the holes in the plain land about the world: the reaches, going on round the river past the last one. */
  function outlineWorld() {
    const rim = topsOf(stubBanks[0], world.beyondCut);
    const isAlong = ([ax, az], [bx, bz], [x, z]) =>
      util.distanceToPolyline(x, z, [
        [ax, az],
        [bx, bz],
      ]) < 0.01;
    return ground.outlineOf([bounds, ...lowerReaches.map((reach) => reach.bounds)]).map((loop) =>
      loop.flatMap((corner, i) => {
        const next = loop[(i + 1) % loop.length];
        if (!world.beyondCut.every((end) => isAlong(corner, next, end))) return [corner];
        const isBackwards =
          Math.hypot(corner[0] - rim[0][0], corner[1] - rim[0][1]) >
          Math.hypot(next[0] - rim[0][0], next[1] - rim[0][1]);
        return [corner, ...(isBackwards ? rim.slice().reverse() : rim)];
      }),
    );
  }

  /** Tell what grass must keep off in the weir's reach: whatever is built at the top of the banks or down them. */
  function createTuftPlan() {
    const map = planting.createPlantingMap(bounds);
    for (const { points } of [...MAP_DATA.buildings, ...MAP_DATA.downstream.buildings])
      map.block(toPoints(points), 0.8);
    for (const outline of [
      ...Object.values(world.LOCK_ISLANDS),
      ...Object.values(WeirPool.SLIPWAY_GROUNDS),
      ...Object.values(WeirPool.TWICKENHAM_ROAD_GROUNDS),
      WeirPool.TEST_REACH_GROUNDS,
      WeirPool.RIVERSIDE_GARDEN,
      WeirPool.MANOR_ROAD_GROUNDS,
      WeirPool.MALLARD_PLACE_GROUNDS,
      WeirPool.footbridgeBeach.outline,
      world.ferryForeshore,
      world.rollerOutline(-6, 14),
    ])
      map.block(outline, 0.5);
    for (const crossing of crossings) map.blockLine(crossing, 2.5);
    map.blockLine([...stationYard, world.SLIPWAY.bottom], 6);
    const { isBlocked } = map.read();
    return (x, z) => !isBlocked(x, z) && !planting.isBuiltOver({ x, z });
  }

  /** Lay the ground, cut away over water, with plain land continuing beyond the map. */
  function addGround(painting) {
    const tufts = [];
    const land = isBatched
      ? ground.createBatchedGround({
          bounds,
          waters,
          painting,
          isContinued: hasLowerReaches,
          name: "weir-ground",
          onPainted: (readColor) =>
            tufts.push(
              ...grass.createTufts({ banks, bounds, readColor, isClear: createTuftPlan() }),
            ),
        })
      : ground.createGround({ bounds, waters, painting, isContinued: hasLowerReaches });
    group.add(
      ...land,
      ...tufts,
      ground.createSurround(
        outlineWorld(),
        stubBanks.slice(1).map((bank) => topsOf(bank)),
      ),
    );
  }

  /**
   * Map the woods, and what planting must keep off.
   * @returns {{upstream: object, downstream: object}} What is known above the seam, blind to anything below it, and of the whole
   *   map: each has isBlocked and isWood, to test a point.
   */
  function createPlantingMaps() {
    const map = planting.createPlantingMap(bounds);
    const blockPaths = (paths) => {
      for (const { points, road } of paths) map.blockLine(toPoints(points), road ? 4.5 : 2);
    };
    for (const wood of woods) map.addWood(wood);
    for (const water of plantedWaters) map.block(water, 3);
    map.block(world.ferryForeshore, 1.5);
    for (const outline of [...Object.values(world.LOCK_ISLANDS), world.rollerOutline(-6, 14)])
      map.block(outline, 1.5);
    for (const { points } of MAP_DATA.buildings) map.block(toPoints(points), 5);
    map.block(WeirPool.RIVERSIDE_GARDEN, 1);
    map.block(WeirPool.MANOR_ROAD_GROUNDS, 1);
    for (const outline of Object.values(WeirPool.SLIPWAY_GROUNDS)) map.block(outline, 2);
    for (const outline of Object.values(WeirPool.TWICKENHAM_ROAD_GROUNDS)) map.block(outline, 2);
    map.block(WeirPool.TEST_REACH_GROUNDS, 1);
    blockPaths(MAP_DATA.paths);
    for (const bridge of [MAP_DATA.suspensionBridge, MAP_DATA.girderBridge])
      map.blockLine(extendLine(toPoints(bridge), 22), 6);
    map.blockLine([...stationYard, world.SLIPWAY.bottom], 11);
    const upstream = map.read();
    for (const wood of downstreamWoods) map.addWood(wood);
    map.block(world.downstreamWater, 3);
    for (const { points } of MAP_DATA.downstream.buildings) map.block(toPoints(points), 5);
    for (const outline of [WeirPool.MALLARD_PLACE_GROUNDS, ...WeirPool.STRAWBERRY_VALE_GROUNDS])
      map.block(outline, 1);
    blockPaths(MAP_DATA.downstream.paths);
    return { upstream, downstream: map.read() };
  }

  /** Lengthen the first segment of a line backwards. */
  function extendLine(points, metres) {
    const [[ax, az], [bx, bz]] = points;
    const length = Math.hypot(bx - ax, bz - az);
    return [[ax - ((bx - ax) / length) * metres, az - ((bz - az) / length) * metres], ...points];
  }

  /** Tell whether a point is among the gardens and houses where trees are few: about the locks, or on the Middlesex side downstream. */
  function isBuiltUp(x, z) {
    if (z < DOWNSTREAM_SEAM) return x < lerp(-573, -650, (z - DOWNSTREAM_SEAM) / -240);
    return x > -486 && x < 486 && z > -333;
  }

  /** Line up the poplars that stand in rows about the weir. */
  function placePoplars(map) {
    const trees = [];
    for (const [ax, az, bx, bz, count] of [
      [108, 121, 168, 128, 11],
      [20, 92, 58, 104, 4],
      [-330, -66, -296, -48, 5],
    ]) {
      for (let i = 0; i < count; i++) {
        const [px, pz] = [
          lerp(ax, bx, i / (count - 1)) + random() * 2,
          lerp(az, bz, i / (count - 1)) + random() * 3,
        ];
        if (!map.isBlocked(px, pz))
          trees.push({ species: "poplar", x: px, z: pz, y: LEVELS.ground });
      }
    }
    return trees;
  }

  /** What the plants on the banks must keep to. */
  const bankSite = {
    isWater: isFormerWater,
    crossings,
    isBareAt: world.isLockIslandBank,
    isUnmapped: (x, z) => z < bounds.minZ,
    /** Tell whether a plant crowds the rollers or grows on the winter lawn. */
    isKeptClear: ({ species, x, z }) =>
      world.isOnRollers(x, z, species === "willow" ? 6 : 1.8) ||
      pointInPolygon(x, z, WeirPool.TWICKENHAM_ROAD_GROUNDS.winterLawn),
  };

  /** Tell whether a plant so many metres wide would be in the way of the obelisk, the footbridge beach or the lock's entrance. */
  const isCleared = ({ species, x, z, belongsToBeach }, girth) =>
    isInOpenedWater(x, z) ||
    WeirPool.isClearedForObelisk(species, x, z, girth) ||
    (!belongsToBeach && WeirPool.footbridgeBeach.isClearedOf(species, x, z)) ||
    WeirPool.isClearedForLockEntrance(species, x, z);

  /** The edge of the strip of bank that is mapped where there is water, behind the weir's low end, from the real bank to the weir. */
  const stripStart = world.mappedUpperWater.findIndex((point) => !world.upperWater.includes(point));
  const mappedStrip = world.mappedUpperWater.slice(stripStart - 1, stripStart + 3);

  /** Tell whether a place is on that strip, or among the reeds along it. */
  function isInOpenedWater(x, z) {
    const REED_BED = 3;
    const [bankX, bankZ] = mappedStrip[0];
    if (util.distanceToPolyline(x, z, mappedStrip) < REED_BED)
      return Math.hypot(x - bankX, z - bankZ) > REED_BED;
    return pointInPolygon(x, z, world.upperWater) && !isFormerWater(x, z);
  }

  /** Tell whether a plant of the weir's stands where another reach has its own instead. */
  const isReplaced = ({ z }) => hasLowerReaches && z < bounds.minZ;

  /** Line the banks past the last reach with trees, the nearest with shrubs and reeds too, out to where the river goes out of sight. */
  function addStubPlants(species, foliage) {
    const [NEAR, DETAILED] = [140, 110];
    const [MAINLAND_ROWS, ISLAND_ROWS] = [
      [7, 17, 34, 58],
      [7, 17],
    ];
    const chance = seededRandom(1931);
    const distanceOff = (x, z) => util.distanceToPolyline(x, z, world.beyondCut);
    const nearBanks = stubBanks.map((bank) => ({
      ...bank,
      steps: bank.steps.filter(({ x0, z0 }) => distanceOff(x0, z0) < NEAR),
    }));
    const isPastReaches = ({ x, z }) => WeirPool.reaches.at(x, z) === undefined;
    const site = { isWater: isStubWater, isUnmapped: () => true };
    const plants = [
      ...planting.placeBankPlants(null, nearBanks, chance, site),
      ...stubBanks.flatMap(({ steps }, i) =>
        planting.placeTreesAlong(steps, chance, {
          isWater: isStubWater,
          isDistant: (x, z) => distanceOff(x, z) > DETAILED,
          rows: i ? ISLAND_ROWS : MAINLAND_ROWS,
        }),
      ),
    ].filter(isPastReaches);
    const meshes = planting.createPlants(plants, species, foliage, chance, undefined, 400);
    stubGroup.add(...WeirPool.plantBatches.gather(meshes));
  }

  /**
   * Plant everything in the weir's reach, and past it if there are no other reaches.
   * @returns {{foliage: THREE.Material, species: object, plantMeshes: THREE.InstancedMesh[]}} The material and models, for other
   *   reaches to share, and the plants as they were before they were gathered.
   */
  function addVegetation() {
    const { placeTrees, placeBankPlants } = planting;
    const foliage = planting.createFoliage(random);
    const { upstream, downstream } = createPlantingMaps();
    const upstreamPlants = [
      ...placeTrees(upstream, upstreamArea, random, isBuiltUp),
      ...placePoplars(upstream),
      ...placeBankPlants(upstream, plantedUpstreamBanks, random, bankSite),
      ...WeirPool.lockIslandPlants(),
      ...WeirPool.manorRoadPlants(),
      ...WeirPool.twickenhamRoadPlants(),
      ...WeirPool.testReachPlants(),
    ];
    const species = planting.createSpecies(random);
    const plantMeshes = [];
    const plant = (plants, chance) => {
      const isLeftOut = (each, girth) => isReplaced(each) || isCleared(each, girth);
      const meshes = planting.createPlants(plants, species, foliage, chance, isLeftOut);
      plantMeshes.push(...meshes.filter(({ count }) => count > 0));
    };
    plant(upstreamPlants, random);
    const [plantedBank, beyondBank] = plantedBanks;
    const nearBeyond = beyondBank.steps.filter(({ z0 }) => z0 > bounds.minZ - 140);
    const downstreamPlants = [
      ...placeTrees(downstream, downstreamArea, downstreamRandom, isBuiltUp),
      ...placeBankPlants(
        downstream,
        [plantedBank, { ...beyondBank, steps: nearBeyond }],
        downstreamRandom,
        bankSite,
      ),
      ...planting.placeTreesAlong(beyondBank.steps, downstreamRandom, {
        isWater: isFormerWater,
        isDistant: (x, z) => z < bounds.minZ - 110,
      }),
      ...WeirPool.mallardPlacePlants(),
      ...WeirPool.strawberryValePlants(),
    ];
    plant(downstreamPlants, downstreamRandom);
    plant(WeirPool.footbridgeBeachPlants(), seededRandom(1887));
    plant(WeirPool.lockEntrancePlants(), seededRandom(1904));
    plant(WeirPool.lensbury.listPlants(upstreamPlants, upstream.isBlocked), seededRandom(1920));
    group.add(...(isBatched ? WeirPool.plantBatches.gather(plantMeshes) : plantMeshes));
    return { foliage, species, plantMeshes };
  }

  const stubGroup = new THREE.Group();
  stubGroup.name = "past-last-reach";
  stubGroup.userData.bounds = WeirPool.tiles.around(stub.water);
  const groundLayers = describeWeirGround();
  const bankMaterials = riverBanks.createMaterials(riverBanks.paintTextures(random));
  group.add(
    ...riverBanks.createMeshes(
      banks.map((bank) => ({ ...bank, steps: bank.steps.filter((step) => !isStoneStep(step)) })),
      bankMaterials,
    ),
    ...WeirPool.stoneWall.build(banks.flatMap(({ steps }) => steps).filter(isStoneStep), {
      name: "teddington-stone-wall",
      seed: 1859,
      tint: [0.95, 0.93, 0.86],
      ivyAt: () => 0.3,
    }),
    WeirPool.strawberryValeBank.buildUpstream(),
  );
  const stubMeshes = riverBanks.createMeshes(stubBanks, bankMaterials);
  stubGroup.add(
    ...(hasLowerReaches
      ? WeirPool.layeredScenery.gather(stubMeshes, { name: "stub" })
      : stubMeshes),
  );
  const { foliage, species, plantMeshes } = addVegetation();
  groundLayers[0].paths.push(
    ...occlusion.describeGroundShades(bounds, occlusion.takeFeet(), plantMeshes),
  );
  addGround(ground.flattenLayers(groundLayers));
  if (hasLowerReaches) addStubPlants(species, foliage);
  group.add(stubGroup);
  const shared = { bankMaterials, species, foliage };
  group.userData.shared = shared;
  for (const reach of lowerReaches) {
    const start = () => WeirPool.createReachScenery(reach).build(shared);
    if (postpone) postpone(reach.id, start);
    else if (WeirPool.reachDesigns[reach.id]) group.add(util.finishSteps(start()));
  }
  return group;
};
