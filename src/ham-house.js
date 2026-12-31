/*
 * The reach past Ham House: Orleans House and Marble Hill on the Twickenham side, and Ham House at the end of its drive across from them,
 * with the car park's slipway upstream of it and Hammerton's Ferry between. src/reach-scenery.js builds it from OpenStreetMap.
 *
 * This puts the reach together from its parts, each in a file of its own: the houses and grounds on either side, the car park and its
 * bank, the bank of Orleans Gardens, and the ferry's landings, its floating headquarters and the boats moored about it. What the
 * photographs do not show, such as the woods inland, is made up from the map.
 */
WeirPool.reachDesigns["ham-house"] = (() => {
  const { util, pontoons, world, hamHouseMoorings } = WeirPool;
  const { toPoints, mergeParts, boxAt, rodBetween, frameBetween, seededRandom, lerp } = util;
  /** What each part of the reach adds, each from a file of its own. */
  const PARTS = [
    WeirPool.hamHouseEstate,
    WeirPool.marbleHill,
    WeirPool.hamHouseCarPark,
    WeirPool.gardensBank,
  ];
  const gatherFrom = (list) => PARTS.flatMap((part) => part[list]());
  const { ground: GROUND, tidal: TIDAL } = world.LEVELS;
  const DATA = WeirPool.REACH_DATA?.["ham-house"];
  if (!DATA) return undefined;

  const water = toPoints(DATA.water);
  const downstreamCut = DATA.cuts.find(({ direction }) => direction === "downstream");
  /**
   * The Twickenham bank upstream of here counts as walled, so that none of the plants of chance grow on it: src/ham-house-gardens-bank.js
   * builds and plants it.
   */
  const GARDENS_END_X = 292;

  /**
   * The houses that are plain blocks so far, by their ids in OpenStreetMap: metres to the eaves and to the top of the roof, how much of the
   * outline the roof's flat top covers, and colours. Marble Hill's heights are scaled from its width in a photograph, and the others are
   * judged from their storeys.
   */
  const BLOCKS = {
    28410119: { eaves: 13, top: 16.5, crown: 0.6, wall: 0x8a4b3a, roof: 0x5b6066, chimneys: 3 },
    24011012: { eaves: 12.6, top: 17.3, crown: 0.25, wall: 0xf3f1ea, roof: 0x474c54, chimneys: 2 },
    631392416: { eaves: 11, top: 13.5, crown: 0.2, wall: 0x9c5a42, roof: 0x5b6066, chimneys: 0 },
  };

  /** The pier that the ferry lies at on the Twickenham side: these many of its points are the jetty out to the pontoon. */
  const TWICKENHAM_JETTY_POINTS = 5;
  const [WEATHERED, POST] = [0x8d857a, 0x5d574d];

  /** Extrude an outline between two heights, its top drawn in towards its middle to a share of its size. */
  function solidPart(outline, from, to, share, color) {
    const [middleX, middleZ] = [0, 1].map(
      (axis) => outline.reduce((sum, point) => sum + point[axis], 0) / outline.length,
    );
    const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: to - from, bevelEnabled: false })
      .rotateX(-Math.PI / 2)
      .translate(0, from, 0);
    const { position } = geometry.attributes;
    for (let i = 0; i < position.count; i++)
      if (position.getY(i) > (from + to) / 2)
        position.setXYZ(
          i,
          middleX + (position.getX(i) - middleX) * share,
          to,
          middleZ + (position.getZ(i) - middleZ) * share,
        );
    geometry.computeVertexNormals();
    return { geometry, color };
  }

  /** Build a house as a plain block with a roof and chimneys. */
  function blockParts({ id, points }) {
    const { eaves, top, crown, wall, roof, chimneys } = BLOCKS[id];
    const outline = toPoints(points);
    const { minX, maxX, minZ, maxZ } = WeirPool.tiles.around(outline);
    return [
      solidPart(outline, GROUND, GROUND + eaves, 1, wall),
      solidPart(outline, GROUND + eaves, GROUND + top, crown, roof),
      ...Array.from({ length: chimneys }, (_, i) => i - (chimneys - 1) / 2).map((aside) => ({
        geometry: boxAt(
          1.6,
          4,
          1.6,
          (minX + maxX) / 2 + aside * 6,
          GROUND + top - 0.5,
          (minZ + maxZ) / 2 + aside * 2.7,
        ),
        color: wall,
      })),
    ];
  }

  /** List the buildings that no file builds in full yet. */
  const listBlocks = () =>
    DATA.buildings.filter(
      ({ id }) => BLOCKS[id] && !PARTS.some(({ builds }) => builds.includes(id)),
    );

  /** Build all the plain blocks in one mesh, if there are any. */
  function buildBlocks() {
    const blocks = listBlocks();
    if (!blocks.length) return [];
    const mesh = new THREE.Mesh(
      mergeParts(blocks.flatMap(blockParts)),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    );
    mesh.name = "ham-house-stand-ins";
    mesh.castShadow = mesh.receiveShadow = true;
    return [mesh];
  }

  /**
   * Build a low jetty of weathered planks laid lengthways on posts.
   * @param {number[]} from One end, as [x, z].
   * @param {number[]} to The other.
   * @param {{heights: number[], width: number}} size Height of the deck at each end, and its width in metres.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts ready to merge.
   */
  function jettyParts(from, to, { heights, width }) {
    const chance = seededRandom(Math.round(from[0]));
    const { length, at } = frameBetween(from, to);
    const planks = Math.round(width / 0.24);
    const pitch = Math.atan2(heights[1] - heights[0], length);
    const [middleX, , middleZ] = at(0, 0, length / 2);
    const angle = Math.atan2(to[0] - from[0], to[1] - from[1]);
    const parts = Array.from({ length: planks }, (_, i) => ({
      geometry: new THREE.BoxGeometry(0.225, 0.06, length + chance() * 0.25)
        .translate((i - (planks - 1) / 2) * 0.24, 0, 0)
        .rotateX(-pitch)
        .rotateY(angle)
        .translate(middleX, (heights[0] + heights[1]) / 2 - 0.03, middleZ),
      color: new THREE.Color(WEATHERED).offsetHSL(0, 0, chance() * 0.08 - 0.04).getHex(),
    }));
    const bays = Math.max(2, Math.round(length / 2));
    for (let bay = 0; bay <= bays; bay++) {
      const along = lerp(0.15, length - 0.15, bay / bays);
      const deck = lerp(...heights, along / length) - 0.06;
      parts.push({
        geometry: rodBetween(
          at(-width / 2, deck - 0.08, along),
          at(width / 2, deck - 0.08, along),
          0.07,
          4,
        ),
        color: POST,
      });
      for (const side of [-1, 1])
        parts.push({
          geometry: rodBetween(
            at(side * (width / 2 - 0.12), deck, along),
            at(side * (width / 2 - 0.12), TIDAL - 1.2, along),
            0.08,
            6,
          ),
          color: POST,
        });
    }
    return parts;
  }

  /** Build the way out over the shallows to the ferry's Twickenham landing on its pontoon. */
  function listJetties(ferryPier) {
    const points = ferryPier.slice(0, TWICKENHAM_JETTY_POINTS);
    const heightAt = (i) => lerp(GROUND + 0.15, pontoons.DECK_HEIGHT, i / (points.length - 1));
    return points
      .slice(1)
      .flatMap((to, i) =>
        jettyParts(points[i], to, { heights: [heightAt(i), heightAt(i + 1)], width: 1.5 }),
      );
  }

  /** Hang a used tyre by two short lines over the rubbing board, tilted a little against the floats. */
  function fenderParts({ at, angle }, along, radius) {
    const edge = hamHouseMoorings.PONTOON_HALF;
    const centre = pontoons.DECK_HEIGHT - 0.26;
    const tyre = new THREE.TorusGeometry(radius, 0.067, 7, 18)
      .rotateY(angle + Math.PI / 2)
      .translate(...at(edge + 0.13, centre, along));
    return [
      { geometry: tyre, color: 0x292a28 },
      ...[-1, 1].map((side) => ({
        geometry: rodBetween(
          at(edge - 0.16, pontoons.DECK_HEIGHT + 0.07, along + side * 0.1),
          at(edge + 0.15, centre + radius * 0.72, along + side * radius * 0.68),
          0.017,
          5,
        ),
        color: 0xb5a580,
      })),
    ];
  }

  /** Fit a boarding ladder over the outer edge and hang a banded life ring on the bank side of the walkway. */
  function rescueParts({ at, angle, length }) {
    const deck = pontoons.DECK_HEIGHT;
    const edge = hamHouseMoorings.PONTOON_HALF;
    const ladder = length - 3.6;
    const parts = [];
    const rail = (a, b, radius = 0.028, color = 0xa4a9a6) =>
      parts.push({ geometry: rodBetween(a, b, radius, 7), color });
    for (const side of [-1, 1]) {
      const along = ladder + side * 0.24;
      const grip = [
        [edge - 0.26, deck],
        [edge - 0.26, deck + 0.49],
        [edge - 0.17, deck + 0.59],
        [edge + 0.05, deck + 0.59],
        [edge + 0.15, deck + 0.49],
        [edge + 0.15, -0.65],
      ].map(([out, y]) => at(out, y, along));
      for (let i = 1; i < grip.length; i++) rail(grip[i - 1], grip[i]);
    }
    for (let y = deck - 0.15; y > -0.6; y -= 0.28)
      rail(at(edge + 0.15, y, ladder - 0.24), at(edge + 0.15, y, ladder + 0.24), 0.023);
    const post = length - 2.2;
    rail(at(-0.74, deck, post), at(-0.74, deck + 1.33, post), 0.05, 0x45514d);
    for (let i = 0; i < 8; i++) {
      const band = i % 2 === 0;
      const arc = band ? 0.28 : Math.PI / 2 - 0.28;
      const geometry = new THREE.TorusGeometry(0.31, 0.078, 8, band ? 2 : 7, arc)
        .rotateZ((Math.floor(i / 2) * Math.PI) / 2 + (band ? -0.14 : 0.14))
        .rotateY(angle + Math.PI / 2)
        .translate(...at(-0.62, deck + 0.9, post));
      parts.push({ geometry, color: band ? 0xeee9d7 : 0xe14b1b });
    }
    return parts;
  }

  /** Dress the far end, below the ferry's part of it. The fittings are inferred, not surveyed. */
  function outerBerths(pier) {
    const random = seededRandom(1726);
    const frames = pier.slice(-2).map((end, i) => frameBetween(pier.at(i - 3), end));
    const parts = rescueParts(frames[1]);
    for (const frame of frames) {
      const bays = Math.round(frame.length / 3.6);
      const span = frame.length / bays;
      for (let i = 0; i < bays; i++) {
        const along = (i + 0.5) * span;
        const geometry = util.framedBox(
          frame,
          0.055,
          0.13,
          span - 0.025,
          hamHouseMoorings.PONTOON_HALF + 0.026,
          pontoons.DECK_HEIGHT - 0.12,
          along,
        );
        parts.push({
          geometry,
          color: new THREE.Color(WEATHERED).offsetHSL(0, 0, random() * 0.14 - 0.12).getHex(),
        });
      }
      for (let along = 0.8; along < frame.length - 5; along += 2.8)
        if (random() < 0.47) parts.push(...fenderParts(frame, along, lerp(0.22, 0.29, random())));
    }
    return parts;
  }

  /** Build the pontoons and jetties, and what each part of the reach adds. */
  function listParts() {
    const piers = DATA.piers.map(toPoints);
    const isArea = (pier) => pier[0].join() === pier[pier.length - 1].join();
    const ferryPier = piers.find((pier) => pier.length > 9);
    const lines = piers
      .filter((pier) => !isArea(pier))
      .map((pier) => (pier === ferryPier ? pier.slice(TWICKENHAM_JETTY_POINTS - 1) : pier));
    return [
      ...pontoons.mappedPierParts(lines, { water, islands: [] }),
      ...piers
        .filter(isArea)
        .map((pier) => solidPart(pier.slice(0, -1), TIDAL - 0.2, TIDAL + 0.55, 1, 0xa8a297)),
      ...listJetties(ferryPier),
      ...outerBerths(ferryPier),
      ...gatherFrom("listParts"),
    ];
  }

  return {
    seed: 1610,
    pieceAt: (x) => [260, 440].filter((end) => x > end).length,
    isWalledAt: (i, x) => i < downstreamCut.edge && x < GARDENS_END_X,
    isIslandWalledAt: () => false,
    isWallBuiltAt: (x, z) => PARTS.some((part) => part.isBankBuiltAt(x, z)),
    isIslandWallBuiltAt: () => false,
    fitIsland: (outline) => outline,
    isLakeWalledAt: () => false,
    lakeLevel: 1.9,
    fitLake: (outline) => outline,
    isStubWalledAt: () => false,
    isBuiltUp: () => true,
    groundCuts: PARTS.flatMap(({ groundCuts }) => groundCuts),
    keepClear: PARTS.flatMap(({ keepClear }) => keepClear),
    extraGround: [
      { minX: 361, maxX: 519, minZ: -1659, maxZ: -1501 },
      { minX: 361, maxX: 519, minZ: -2299, maxZ: -2141 },
    ],
    describeCover: (ground) => PARTS.flatMap((part) => part.describeCover(ground)),
    describeBuildings: (buildings) =>
      buildings.map((building) => ({
        ...building,
        landmark:
          Boolean(BLOCKS[building.id]) || PARTS.some(({ builds }) => builds.includes(building.id)),
      })),
    isInTheWay: (plant) => PARTS.some((part) => part.isInTheWay?.(plant)),
    listPlants: () => gatherFrom("listPlants"),
    listOvergrowth: () => gatherFrom("listOvergrowth"),
    moorBoats: () => WeirPool.cruisers.moor(hamHouseMoorings.boats),
    *buildLandmarks() {
      yield* buildBlocks();
      for (const part of PARTS) yield* part.buildLandmarks();
      if (!globalThis.IS_REACH_WORKER) yield* WeirPool.hamHouseDeckchairs.build();
    },
    listParts,
  };
})();
