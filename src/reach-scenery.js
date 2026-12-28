/*
 * The scenery of a reach past the weir's, built from its map data: painted ground, banks, still water, plants and buildings.
 * Whatever a map cannot tell about a reach comes from its design in WeirPool.reachDesigns, by the reach's id. A design has:
 *
 *   seed              For the reach's own random numbers.
 *   pieceAt           Number of the piece of the reach that a point is in, given x and z. What is built is drawn in such pieces.
 *   isWalledAt        Whether the river's edge is walled, from the edge's number and a point on it, given as i, x and z.
 *   isWallBuiltAt     Whether a wall there is built by the design itself, given x and z.
 *   fitIsland         Fits an island's outline to whatever is built at its edge, so that its wall can stop there.
 *   isIslandWalledAt  Whether an island's is, given x and z.
 *   isIslandWallBuiltAt  Whether a wall there is built by the design itself, given x and z.
 *   isLakeWalledAt    Whether a lake's is, given x and z.
 *   lakeLevel         Height in metres of the lakes' water.
 *   fitLake           Changes a lake's outline where something is built at its edge.
 *   isStubWalledAt    As isWalledAt, for the river seen past the end while this reach is the last.
 *   isBuiltUp         Whether a point is among gardens and houses, where trees are few.
 *   keepClear         Outlines that plants stay off, as [x, z] pairs.
 *   isInTheWay        Whether a plant that chance has placed is to be left out, without changing how the rest look, if any is.
 *   groundCuts        Outlines to cut out of the painted ground, where something lower is built.
 *   extraGround       Rectangles whose ground is painted although far from water, if any.
 *   describeCover     Lists shapes to paint over the grass, from src/ground.js, such as lawns and courts.
 *   describePaving    If given, lists shapes to paint over the mapped paths too, such as a stretch surfaced differently.
 *   describeBuildings Turns the map's list of buildings into the one to build.
 *   listPlants        Lists plants placed by hand.
 *   listOvergrowth    Lists more of them, whose looks are drawn apart so that they leave those of all else as they are.
 *   listAddedPlants   Lists still more, if any, whose looks are drawn apart from those of all the others.
 *   moorBoats         Builds the boats that are moored, if the reach has a drawObstacles that draws them.
 *   buildLandmarks    Builds the buildings that describeBuildings marked as landmarks: as a list, or better as a generator that yields them
 *                     one at a time, and nothing wherever else the work may be broken off.
 *   listParts         Lists the parts of whatever else is built, to be merged.
 */
WeirPool.reachDesigns = {};

/**
 * Work out the banks and the painted ground of a reach, and get ready to build it. The two steps are apart because the banks and the
 * ground must meet those of its neighbours.
 * @param {object} reach From src/reaches.js, with its map.
 * @param {(x: number, z: number) => boolean} isWater Whether a point is in water, in any reach. Not called until traceBanks is.
 * @returns {object} The lakes and banks, and functions to trace the banks, describe the painting and build the scenery.
 */
WeirPool.createReachScenery = ({ id, bounds, map, drawObstacles }, isWater) => {
  const {
    world,
    util,
    banks: riverBanks,
    ground,
    planting,
    plantBatches,
    layeredScenery,
    tiles,
  } = WeirPool;
  const { LEVELS, BANK_PROFILES } = world;
  const { toPoints, seededRandom, clamp, lerp, closestOnPolyline, pointInPolygon, mergeParts } =
    util;
  /** Square metres of grass to each patch of another green, as in the weir's reach. */
  const PATCH_AREA = 470;
  /** Metres that a lake is kept inside the reach's bounds, to leave room for its bank. */
  const LAKE_MARGIN = 4;
  /** Metres of bank left bare about the end of a gangway or bridge. */
  const LANDING_ROOM = 3;
  /** Metres that plants on the banks are kept from an area that has to be left bare. */
  const CLEAR_ROOM = 3;
  /** Metres that plants on the banks are kept from the walls of buildings. */
  const WALL_ROOM = 2;
  /** Metres kept clear about a camera on the bank, of trees and of lower plants. */
  const VIEW_ROOM = { tree: 9, low: 3.5 };
  /** Width in metres of the squares that plants are drawn in, which keeps a reach to a few squares across. */
  const PLANT_CELL = 330;
  const data = WeirPool.REACH_DATA[id];
  const design = WeirPool.reachDesigns[id];
  const random = seededRandom(design.seed);
  const woods = data.woods.map(toPoints);
  const bridges = data.bridges.map(({ points }) => toPoints(points));
  const buildings = design.describeBuildings(data.buildings);
  const lakes = data.lakes.map(({ points }) =>
    design
      .fitLake(toPoints(points))
      .map(([x, z]) => [
        clamp(x, bounds.minX + LAKE_MARGIN, bounds.maxX - LAKE_MARGIN),
        clamp(z, bounds.minZ + LAKE_MARGIN, bounds.maxZ - LAKE_MARGIN),
      ]),
  );
  const banks = [];
  /** Boats are left out unless the reach marks where they are, or others would sail through them. */
  const isMoored = design.moorBoats && drawObstacles;

  /** Shape a lake's bank, from dry land to its bed, so that it meets the water at the edge, as [metres outside that, height]. */
  const lakeProfile = (level) => [
    [2, LEVELS.ground + 0.05],
    [1.2, 2.35],
    [0.4, lerp(level, 2.35, 0.4)],
    [-0.2, level - 0.05],
    [-1.6, level - 1.1],
  ];

  /** Trace the banks of the river, its islands and the lakes. */
  function traceBanks() {
    const river = { profile: BANK_PROFILES.tidal, level: LEVELS.tidal };
    const lakeside = { profile: lakeProfile(design.lakeLevel), level: design.lakeLevel };
    const trace = (outline, options, water = river) =>
      banks.push({
        ...water,
        steps: riverBanks.traceBank(outline, { isWater, ...options }),
      });
    trace(map.water, {
      cuts: map.cuts,
      isWalledAt: design.isWalledAt,
      describeStep: (x, z) => ({ isBuiltElsewhere: design.isWallBuiltAt(x, z) }),
    });
    for (const island of map.islands)
      trace(design.fitIsland(island), {
        isIsland: true,
        describeStep: (x, z) => ({ isBuiltElsewhere: design.isIslandWallBuiltAt(x, z) }),
        isWalledAt: (i, x, z) => design.isIslandWalledAt(x, z),
      });
    for (const lake of lakes)
      trace(lake, { isWalledAt: (i, x, z) => design.isLakeWalledAt(x, z) }, lakeside);
  }

  /**
   * Trace the river's bank as it is where the reach is the last one, for its plants to follow, so that they stay as they are when another
   * is added past it.
   */
  function traceBanksToPlant() {
    const { stub } = map;
    const steps = banks[0].steps.map((step) => ({ ...step }));
    const isWalledAt = design.isStubWalledAt;
    riverBanks.joinReaches(
      steps,
      riverBanks.traceBank(stub.water, { cuts: stub.cuts, isWater, isWalledAt }),
    );
    return [{ ...banks[0], steps }, ...banks.slice(1)];
  }

  /** Find the paths that the weir's reach does not have too, as it paints its own and a second coat would cover what crosses them. */
  function pathsOnlyHere() {
    const paintedAlready = new Set(
      [...MAP_DATA.paths, ...MAP_DATA.downstream.paths].map(({ points }) => points.join()),
    );
    return data.paths.filter(({ points }) => !paintedAlready.has(points.join()));
  }

  /** Describe the painted ground in layers, each to be painted for every reach before the next, so that no join shows. */
  function describeLayers() {
    const { area, line, eraseArea } = ground;
    const size = (bounds.maxX - bounds.minX) * (bounds.maxZ - bounds.minZ);
    return {
      patches: ground.grassPatches(bounds, Math.round(size / PATCH_AREA), random),
      cover: [...woods.map((wood) => area(wood, "#56603a")), ...design.describeCover(ground)],
      paths: [
        ...pathsOnlyHere().map(({ points, road }) =>
          line(toPoints(points), road ? "#74736f" : "#b9ac90", road ? 5.5 : 2.4),
        ),
        ...(design.describePaving?.(ground) ?? []),
      ],
      cuts: [
        eraseArea(map.water, map.islands),
        ...design.groundCuts.map((outline) => eraseArea(outline)),
        ...[...lakes, ...riverBanks.slopeOutlines(banks)].map((outline) => eraseArea(outline)),
      ],
    };
  }

  /** Map the woods, and what planting must keep off. */
  function createPlantingMap() {
    const plan = planting.createPlantingMap(bounds);
    for (const wood of woods) plan.addWood(wood);
    plan.block(map.water, 3, map.islands);
    for (const lake of lakes) plan.block(lake, 4);
    for (const { points } of buildings) plan.block(toPoints(points), 5);
    for (const outline of design.keepClear) plan.block(outline, 1);
    for (const { points, road } of data.paths) plan.blockLine(toPoints(points), road ? 4.5 : 2);
    for (const bridge of bridges) plan.blockLine(bridge, 5);
    return plan.read();
  }

  /** Plant the reach, a step at a time. */
  function* createVegetation({ species, foliage }) {
    const plan = createPlantingMap();
    yield;
    const clearance = world.clearanceAsLast(id);
    yield;
    const isWithin = ({ x, z }) =>
      x >= bounds.minX && x < bounds.maxX && z >= bounds.minZ && z < bounds.maxZ;
    const landings = [...map.piers, ...bridges].flatMap((line) => [line[0], line[line.length - 1]]);
    const isLanding = (x, z) =>
      landings.some(([landX, landZ]) => Math.hypot(x - landX, z - landZ) < LANDING_ROOM);
    /** Tell whether a plant would be in front of a camera on the bank. */
    const isInView = ({ species: kind, x, z }) => {
      const room = ["shrub", "reeds"].includes(kind) ? VIEW_ROOM.low : VIEW_ROOM.tree;
      return WeirPool.TRACKSIDE_SPOTS.some(
        ([viewX, , viewZ]) => Math.hypot(x - viewX, z - viewZ) < room,
      );
    };
    /** Tell whether a plant on the bank would be in or beside an area that has to be left bare. */
    const isKeptClear = ({ x, z }) =>
      design.keepClear.some(
        (outline) =>
          pointInPolygon(x, z, outline) ||
          closestOnPolyline(x, z, [...outline, outline[0]]).distance < CLEAR_ROOM,
      );
    const footprints = buildings.map(({ points }) => {
      const outline = toPoints(points);
      const nearby = tiles.grow(tiles.around(outline), WALL_ROOM);
      return { nearby, edge: [...outline, outline[0]] };
    });
    const isOnBuilding = ({ x, z }) =>
      footprints.some(
        ({ nearby: { minX, maxX, minZ, maxZ }, edge }) =>
          x > minX &&
          x < maxX &&
          z > minZ &&
          z < maxZ &&
          closestOnPolyline(x, z, edge).distance < WALL_ROOM,
      );
    const trees = planting.placeTrees(plan, bounds, random, design.isBuiltUp, clearance);
    yield;
    const bankPlants = planting.placeBankPlants(plan, traceBanksToPlant(), random, {
      isWater,
      crossings: bridges,
      isBareAt: isLanding,
      clearance,
    });
    yield;
    const plants = [
      ...trees,
      ...bankPlants.filter((plant) => !isOnBuilding(plant) && !isKeptClear(plant)),
      ...design.listPlants(),
    ].filter((plant) => isWithin(plant) && !isInView(plant));
    yield;
    const plant = (list, chance, isCleared) =>
      planting.createPlants(list, species, foliage, chance, isCleared, PLANT_CELL);
    return [
      ...plant(plants, random, design.isInTheWay),
      ...plant(design.listOvergrowth(), util.seededRandom(design.seed + 1)),
      ...plant(design.listAddedPlants?.() ?? [], util.seededRandom(design.seed + 2)),
    ];
  }

  /** Lay still water over the lakes. */
  function createStillWater() {
    const sheets = lakes.map((lake) => {
      const shape = new THREE.Shape(lake.map(([x, z]) => new THREE.Vector2(x, -z)));
      return { geometry: new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2) };
    });
    const mesh = new THREE.Mesh(
      mergeParts(sheets),
      new THREE.MeshStandardMaterial({ color: 0x35433a, roughness: 0.12 }),
    );
    mesh.position.y = design.lakeLevel;
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Merge whatever else is built into one mesh. */
  function createStructures() {
    const mesh = new THREE.Mesh(
      mergeParts(design.listParts()),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    );
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  /** Find which quarter of the reach a point is in. */
  const quarterAt = (x, z) =>
    (x < (bounds.minX + bounds.maxX) / 2 ? 0 : 1) + (z < (bounds.minZ + bounds.maxZ) / 2 ? 0 : 2);

  /**
   * Build the scenery a step at a time, once the banks have been traced and joined to the neighbours'.
   * @param {object} shared What all reaches are made with.
   * @param {object[]} shared.painting Shapes to paint the ground with, in order, from every reach's layers.
   * @param {Array<number[][]>} shared.waters Outlines of all the water, near which the ground needs painting.
   * @param {object} shared.bankMaterials From createMaterials in src/banks.js.
   * @param {object} shared.species From createSpecies in src/planting.js.
   * @param {THREE.Material} shared.foliage From createFoliage there.
   * @yields {undefined} After each piece of work.
   * @returns {THREE.Group} All of it, named after the reach, with the reach's bounds in its userData.
   */
  function* build({ painting, waters, bankMaterials, species, foliage }) {
    const group = new THREE.Group();
    group.name = `${id}-reach`;
    group.userData.bounds = bounds;
    const { extraGround } = design;
    const isContinued = true;
    const land = yield* ground.layBatchedGround({
      bounds,
      waters,
      extraGround,
      painting,
      isContinued,
      name: `${id}-ground`,
    });
    const built = riverBanks.createMeshes(banks, bankMaterials);
    yield;
    const plants = yield* createVegetation({ species, foliage });
    built.push(WeirPool.createOrdinaryBuildings(buildings, random).group);
    yield;
    built.push(createStructures());
    yield;
    for (const landmark of design.buildLandmarks()) {
      if (landmark) built.push(landmark);
      yield;
    }
    if (lakes.length) built.push(createStillWater());
    if (isMoored) built.push(...design.moorBoats());
    yield;
    group.add(...land);
    group.add(...plantBatches.gather(plants, quarterAt));
    yield;
    const pieces = { name: `${id}-scenery`, pieceAt: design.pieceAt };
    group.add(...(yield* layeredScenery.gatherInSteps(built, pieces)));
    return group;
  }

  return { id, bounds, map, design, lakes, banks, traceBanks, describeLayers, build };
};
