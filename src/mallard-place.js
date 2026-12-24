/*
 * Mallard Place: the terraces of dark brick and brown timber along the Middlesex bank below Strawberry Hill, their flats and
 * lawns, the sheet-piled river wall and the long pontoon in front of it. The neighbouring houses share its materials.
 */

/** The estate from the river wall back to its roads, as an [x, z] outline; the landscape keeps its own trees off it. */
WeirPool.MALLARD_PLACE_GROUNDS = [
  [-607, -624],
  [-610.9, -657.4],
  [-616.7, -693.1],
  [-624.1, -722.5],
  [-627.5, -738],
  [-647.4, -780.5],
  [-690, -774],
  [-712, -758],
  [-692, -655],
  [-672, -622],
];

/**
 * List the trees about the estate, for the landscape to plant with its own foliage.
 * @returns {Array<{species: string, x: number, z: number, y: number, height: number}>} Plants with fixed heights in metres.
 */
WeirPool.mallardPlacePlants = () => {
  const { ground } = WeirPool.world.LEVELS;
  return [
    ["willow", -614.5, -650, 5],
    ["willow", -622, -688, 5.5],
    ["willow", -628.5, -706, 4.5],
    ["willow", -633, -734, 5.5],
    ["willow", -645.5, -757, 5],
    ["willow", -653, -776, 6],
    ["ash", -648, -674, 9],
    ["oak", -652, -689.5, 10],
    ["pine", -664, -729, 15],
    ["pine", -662, -734, 12],
    ["pine", -690, -703, 15],
    ["ash", -694, -716, 14],
    ["oak", -696, -724, 13],
    ["ash", -692, -670, 14],
    ["oak", -690, -647, 13],
    ["ash", -676, -693, 11],
    ["oak", -694, -767, 14],
    ["pine", -639, -625.5, 13],
    ["oak", -629, -626.5, 10],
  ].map(([species, x, z, height]) => ({ species, x, z, y: ground, height }));
};

/**
 * Build Mallard Place, its river wall and pontoon, and the neighbours downstream with theirs.
 * @returns {THREE.Group} Static scenery, merged by material.
 */
WeirPool.createMallardPlace = () => {
  const { world, util, pontoons } = WeirPool;
  const { MALLARD_PLACE, LEVELS } = world;
  const { gangwayParts, mergeParts, boxAt, closestOnPolyline } = util;
  const kit = WeirPool.createBuildingKit({ name: "mallard-place", seed: 71 });
  const {
    group,
    COLOR,
    surfaces,
    pick,
    addPanel,
    createFrame,
    createWall,
    wallsOf,
    clad,
    addDeck,
    addMass,
    addBar,
    addOpening,
    addSlopedRoof,
    addHedge,
    addBrace,
    addMeshes,
  } = kit;

  const FINISH = {
    brick: 0x7d4a3c,
    timber: 0x3d2a22,
    roof: 0x9a5f45,
    hanging: 0xc0623a,
    frames: 0xd9bda4,
    paving: COLOR.paving,
    piling: 0x8b8069,
    pilingShade: 0x6c634f,
    weed: 0x474a33,
    capping: 0x9b907a,
    fence: 0xb7ab90,
    pile: 0x5b4636,
    water: 0x5fa3b3,
  };
  const HEDGES = [0x4a672f, 0x54722f, 0x3f5b2b, 0x5b7a35];
  const SHRUBS = [0x6b2a35, 0x9aa83a, 0x7a9440, 0x8a3b3a];

  /** Heights above the lawn, in metres, shared by every house in the terraces. */
  const HOUSE = { floor: 0.9, balcony: 3.5, eaves: 5.95, ridge: 8, roomTop: 8.9, parapet: 9.4 };
  /** How far back from the brick piers the main wall, the ridge and the rooms on the roof stand. */
  const SETBACK = { wall: 1.6, ridge: 6.2, room: [3.4, 7.6] };
  const PIER_WIDTH = 0.5;

  /**
   * The terraces, each by its upstream front corner, the direction its front runs, its size, its number of houses, and which of
   * them have a room on the roof.
   */
  const TERRACES = [
    { corner: [-621.9, -633.2], along: [-3.4, -17.2], width: 17.6, houses: 4, rooms: [0, 3] },
    { corner: [-624.4, -650.9], along: [-3.4, -17.2], width: 17.6, houses: 4, rooms: [0, 3] },
    { corner: [-644.9, -697.2], along: [-3.2, -13.5], width: 13.9, houses: 3, rooms: [1] },
    { corner: [-644.2, -711.6], along: [-1.1, -4.7], width: 4.8, houses: 1, rooms: [] },
    { corner: [-642, -717.1], along: [-3.2, -13.4], width: 13.8, houses: 3, rooms: [0, 2] },
    { corner: [-650.8, -743.4], along: [-3.9, -17.4], width: 17.8, houses: 4, rooms: [0, 3] },
    { corner: [-661.2, -759.3], along: [-3.1, -13.5], width: 13.9, houses: 3, rooms: [1] },
  ].map((terrace) => ({ depth: 12.3, hasGardens: true, ...terrace }));
  const INLAND_TERRACES = [
    { corner: [-667.6, -629.4], along: [22.7, -5.3], width: 23.3, houses: 5, rooms: [1, 3] },
    { corner: [-706, -740], along: [22, -5], width: 22.6, houses: 5, rooms: [0, 4] },
  ].map((terrace) => ({ depth: 12.3, hasGardens: false, ...terrace }));
  const FLATS = [
    { corner: [-671, -709.5], along: [-3, -24.5], width: 24.7, depth: 10 },
    { corner: [-667.5, -653], along: [-4, -23], width: 23.3, depth: 12 },
  ];

  /** Round off a clipped mound of hedge over a middle [u, v], with its half width, height and half depth. */
  function addMound(frame, [u, v], [across, height, deep], color) {
    const { index, attributes } = new THREE.SphereGeometry(
      1,
      12,
      5,
      0,
      Math.PI * 2,
      0,
      Math.PI / 2,
    );
    const { position } = attributes;
    const swell = (value) => Math.sign(value) * Math.abs(value) ** 0.75;
    const corner = (i) => [
      swell(position.getX(i)) * across,
      swell(position.getY(i)) * height,
      swell(position.getZ(i)) * deep,
    ];
    for (let i = 0; i < index.count; i += 3) {
      const corners = [0, 1, 2].map((k) => corner(index.getX(i + k)));
      addPanel(
        surfaces.foliage,
        corners.map(([du, y, dv]) => frame.at(u + du, y, v + dv)),
        corners.map(([du, y, dv]) => [du + dv * 0.6, y + dv * 0.3]),
        color,
      );
    }
  }

  /** Fence a balcony with brown timber: squares between two rails, each crossed corner to corner and down the middle. */
  function addBalustrade(wall, [from, to], foot) {
    const [low, high] = [foot + 0.12, foot + 1.05];
    const squares = Math.max(1, Math.round((to - from) / 1.05));
    const pitch = (to - from) / squares;
    for (const y of [low, high])
      addBar(wall, [from, to], [y - 0.06, y + 0.06], [0, 0.08], FINISH.timber);
    addBrace(wall, [from, (low + high) / 2], [to, (low + high) / 2], FINISH.timber, 0.07);
    for (let square = 0; square < squares; square++) {
      const [left, right] = [from + square * pitch, from + (square + 1) * pitch];
      const middle = (left + right) / 2;
      addBar(wall, [left, left + 0.1], [low, high], [0, 0.07], FINISH.timber);
      addBrace(wall, [left, low], [right, high], FINISH.timber, 0.09);
      addBrace(wall, [left, high], [right, low], FINISH.timber, 0.09);
      addBrace(wall, [middle, low], [middle, high], FINISH.timber, 0.07);
    }
  }

  /** Roof a terrace with one low ridge along it, closing the ends with brick. */
  function addRidgedRoof(frame, width, depth) {
    const [front, back] = [0.9, depth + 0.3];
    const { eaves, ridge } = HOUSE;
    const slope = (foot) => [
      [0, 0],
      [width, 0],
      [width, Math.hypot(SETBACK.ridge - foot, ridge - eaves)],
      [0, Math.hypot(SETBACK.ridge - foot, ridge - eaves)],
    ];
    const at = (u, y, v) => frame.at(u, y, v);
    addPanel(
      surfaces.roof,
      [
        at(0, eaves, front),
        at(width, eaves, front),
        at(width, ridge, SETBACK.ridge),
        at(0, ridge, SETBACK.ridge),
      ],
      slope(front),
      FINISH.roof,
    );
    addPanel(
      surfaces.roof,
      [
        at(width, eaves, back),
        at(0, eaves, back),
        at(0, ridge, SETBACK.ridge),
        at(width, ridge, SETBACK.ridge),
      ],
      slope(back),
      FINISH.roof,
    );
    const { left, right } = wallsOf(frame, [0, width, SETBACK.wall, depth]);
    for (const [wall, top] of [
      [left, depth - SETBACK.ridge],
      [right, SETBACK.ridge - SETBACK.wall],
    ])
      clad(
        wall,
        [
          [0, eaves - 0.1],
          [wall.length, eaves - 0.1],
          [top, ridge],
        ],
        surfaces.brick,
        FINISH.brick,
      );
  }

  /** Set a room back on the roof of a house, between two stepped brick walls. */
  function addRoofRoom(frame, [from, to]) {
    const [front, back] = SETBACK.room;
    const rect = [from + 0.3, to - 0.3, front, back];
    addMass(frame, rect, [HOUSE.eaves, HOUSE.roomTop - 0.35], surfaces.timber, FINISH.timber);
    const wall = wallsOf(frame, rect).front;
    addOpening(wall, "glazing", [0.2, 7.05, wall.length - 0.4, 1.3], 0.05, FINISH.frames);
    addSlopedRoof(frame, [rect[0], rect[1], front - 0.4, back], {
      eaves: HOUSE.roomTop - 0.35,
      crown: HOUSE.roomTop + 0.1,
      inset: 1,
      color: FINISH.roof,
    });
    for (const u of [from, to])
      for (const [v0, v1, top] of [
        [front - 1, front + 0.6, HOUSE.parapet - 0.8],
        [front + 0.6, back + 0.2, HOUSE.parapet],
      ])
        addMass(
          frame,
          [u - 0.2, u + 0.2, v0, v1],
          [HOUSE.eaves, top],
          surfaces.brick,
          FINISH.brick,
          COLOR.stone,
        );
  }

  /** Glaze both floors of a house towards the river and hang its balcony between the brick piers. */
  function addHouseFront(frame, [from, to]) {
    const { front } = wallsOf(frame, [from, to, SETBACK.wall, SETBACK.wall + 1]);
    const [left, right] = [PIER_WIDTH / 2 + 0.1, to - from - PIER_WIDTH / 2 - 0.1];
    for (const [foot, height] of [
      [HOUSE.floor + 0.05, 2.2],
      [HOUSE.balcony + 0.05, 2.1],
    ])
      addOpening(front, "glazing", [left, foot, right - left, height], 0.05, FINISH.frames);
    addMass(
      frame,
      [from, to, 0.15, SETBACK.wall],
      [HOUSE.balcony - 0.35, HOUSE.balcony],
      surfaces.timber,
      FINISH.timber,
      COLOR.deck,
    );
    const edge = createWall(frame, [from, 0.2], [to, 0.2]);
    addBalustrade(edge, [left, right], HOUSE.balcony);
  }

  /** Lay a house's raised terrace, the steps down to the lawn at one side, and the clipped hedges in front. */
  function addHouseGarden(frame, [from, to], house) {
    const width = to - from;
    const foot = -2.4;
    addMass(
      frame,
      [from, to, foot, SETBACK.wall],
      [-0.2, HOUSE.floor],
      surfaces.brick,
      FINISH.brick,
      FINISH.paving,
    );
    const isStepLeft = house % 2 === 1;
    const steps = isStepLeft ? [from + 0.1, from + 1.1] : [to - 1.1, to - 0.1];
    for (let step = 0; step < 4; step++)
      addMass(
        frame,
        [...steps, foot - (4 - step) * 0.35, foot],
        [-0.1, ((step + 1) * HOUSE.floor) / 5],
        surfaces.plain,
        FINISH.paving,
      );
    const middle = from + width / 2 + (isStepLeft ? 0.6 : -0.6);
    const size = [width / 2 - 0.75, 1.75 + pick([0, 0.15, 0.3]), 1.35];
    addMound(frame, [middle, foot - 1], size, pick(HEDGES));
    addMound(frame, [isStepLeft ? to : from, foot + 0.7], [0.6, 2.1, 0.6], pick(SHRUBS));
  }

  /** Build a terrace of brick houses. */
  function addTerrace({ corner, along, width, depth, houses, rooms, hasGardens }) {
    const frame = createFrame(corner, along);
    const pitch = width / houses;
    addMass(
      frame,
      [0, width, SETBACK.wall, depth],
      [-0.3, HOUSE.eaves],
      surfaces.brick,
      FINISH.brick,
    );
    addRidgedRoof(frame, width, depth);
    const { back } = wallsOf(frame, [0, width, SETBACK.wall, depth]);
    for (let house = 0; house < houses; house++) {
      const span = [house * pitch, (house + 1) * pitch];
      addHouseFront(frame, span);
      if (rooms.includes(house)) addRoofRoom(frame, span);
      if (hasGardens) addHouseGarden(frame, span, house);
      for (const foot of [1, 3.7])
        addOpening(back, "casement", [span[0] + 1, foot, 2, 1.3], 0.05, FINISH.frames);
    }
    for (let party = 0; party <= houses; party++) {
      const middle = Math.min(width - PIER_WIDTH / 2, Math.max(PIER_WIDTH / 2, party * pitch));
      addMass(
        frame,
        [middle - PIER_WIDTH / 2, middle + PIER_WIDTH / 2, 0, SETBACK.wall],
        [-0.2, party % houses ? HOUSE.eaves - 0.1 : HOUSE.eaves + 0.5],
        surfaces.brick,
        FINISH.brick,
      );
    }
  }

  /** Build a three-storey block of flats: orange tiles hung above dark brick, with long bands of windows. */
  function addFlats({ corner, along, width, depth }) {
    const frame = createFrame(corner, along);
    const rect = [0, width, 0, depth];
    const [storey, storeys] = [2.75, 3];
    addMass(frame, rect, [-0.3, storey], surfaces.brick, FINISH.brick);
    const upper = [-0.15, width + 0.15, -0.15, depth + 0.15];
    const top = storey * storeys + 0.3;
    addMass(frame, upper, [storey, top], surfaces.roof, FINISH.hanging);
    addSlopedRoof(frame, upper, { eaves: top, crown: top + 1.5, inset: 4, color: FINISH.roof });
    for (const wall of Object.values(wallsOf(frame, upper))) {
      const bays = Math.max(2, Math.round(wall.length / 4));
      const pitch = wall.length / bays;
      for (let floor = 0; floor < storeys; floor++)
        for (let bay = 0; bay < bays; bay++)
          addOpening(
            wall,
            "glazing",
            [bay * pitch + 0.5, floor * storey + 0.95, pitch - 1, 1.35],
            0.05,
            FINISH.frames,
          );
    }
  }

  /** Sink the pool behind its hedge, between the middle and upstream terraces. */
  function addPool() {
    const frame = createFrame([-632.2, -678.4], [-2.4, -9.4]);
    const rect = [0, 10, 0, 8];
    const lay = ([u0, u1, v0, v1], y, color) =>
      addDeck(
        frame,
        [
          [u0, v0],
          [u1, v0],
          [u1, v1],
          [u0, v1],
        ],
        y,
        color,
      );
    lay(rect, 0.05, FINISH.paving);
    lay([2, 8.4, 2.2, 5.8], 0.09, FINISH.water);
    const [u0, u1, v0, v1] = rect;
    for (const [across, inland] of [
      [
        [u0, u1],
        [v0 - 0.4, v0 + 0.4],
      ],
      [
        [u0, u1],
        [v1 - 0.4, v1 + 0.4],
      ],
      [
        [u0 - 0.4, u0 + 0.4],
        [v0, v1],
      ],
      [
        [u1 - 0.4, u1 + 0.4],
        [v0, v1],
      ],
    ])
      addHedge(frame, across, inland, 1.8, HEDGES[2]);
  }

  /** Close the lawns with clipped hedges: at the upstream boundary, and before the downstream terrace's set-back houses. */
  function addBoundaryHedges() {
    const upstream = createFrame([-611.5, -630.8], [-10.5, 2.4]);
    addHedge(upstream, [0, 10], [0, 1], 1.7, HEDGES[0]);
    const downstream = createFrame([-655.5, -764], [-2.6, -11.6]);
    addHedge(downstream, [0, 11], [0, 1.4], 1.5, HEDGES[1]);
  }

  /** Face the river wall with ribbed piling, dark with weed at the waterline, under a capping and a light fence. */
  function addRiverWall() {
    const { wall } = MALLARD_PLACE;
    const [bed, weedLine] = [-LEVELS.ground - 1.2, -LEVELS.ground + 0.35];
    const gate = MALLARD_PLACE.gangway[1];
    for (let i = 1; i < wall.length; i++) {
      const [[ax, az], [bx, bz]] = [wall[i - 1], wall[i]];
      const length = Math.hypot(bx - ax, bz - az);
      const frame = createFrame([ax, az], [bx - ax, bz - az]);
      const face = createWall(frame, [0, 0], [length, 0]);
      const strip = (s0, s1, low, high, color, out) =>
        clad(
          face,
          [
            [s0, low],
            [s1, low],
            [s1, high],
            [s0, high],
          ],
          surfaces.plain,
          color,
          out,
        );
      strip(0, length, bed, weedLine, FINISH.weed, 0);
      strip(0, length, weedLine, 0, FINISH.pilingShade, 0);
      const ribs = Math.round(length / 0.8);
      const pitch = length / ribs;
      for (let rib = 0; rib < ribs; rib++) {
        const span = [(rib + 0.25) * pitch, (rib + 0.75) * pitch];
        strip(...span, bed, weedLine, FINISH.weed, 0.12);
        strip(...span, weedLine, 0, FINISH.piling, 0.12);
      }
      addBar(face, [0, length], [-0.28, 0.06], [-0.35, 0.18], FINISH.capping);
      addRiverFence(frame, length, gate);
    }
  }

  /** Run a light post-and-rail fence just inside a length of the river wall, leaving a way through to the gangway. */
  function addRiverFence(frame, length, gate) {
    const line = createWall(frame, [0, 0.6], [length, 0.6]);
    const posts = Math.max(1, Math.round(length / 2.4));
    const pitch = length / posts;
    const isGate = (s) => {
      const [x, , z] = frame.at(s, 0, 0);
      return Math.hypot(x - gate[0], z - gate[1]) < 1.3;
    };
    for (let post = 0; post < posts; post++) {
      const [from, to] = [post * pitch, (post + 1) * pitch];
      addBar(line, [from - 0.05, from + 0.05], [0, 1.05], [-0.05, 0.05], FINISH.fence);
      if (isGate(from) || isGate(to)) continue;
      for (const y of [0.5, 0.95])
        addBar(line, [from, to], [y, y + 0.07], [-0.02, 0.02], FINISH.fence);
    }
  }

  /** Build a floating pontoon along a line that may bend. */
  const pontoonAlong = (line, halfWidth) =>
    line
      .slice(1)
      .flatMap((end, i) => pontoons.pontoonParts({ line: [line[i], end], halfWidth }, 0.5));

  /** Slope a gangway from a pontoon's edge up to the top of the bank. */
  function gangwayToBank([ax, az], [bx, bz], start) {
    const t = start / Math.hypot(bx - ax, bz - az);
    return gangwayParts(
      [ax + (bx - ax) * t, pontoons.DECK_HEIGHT + 0.08, az + (bz - az) * t],
      [bx, LEVELS.ground + 0.08, bz],
      { width: 1.2, railColor: 0x8d9290 },
    );
  }

  /** Build the long pontoon, its tall square piles and the gangway to the lawn. */
  function mooringParts() {
    const { pontoon, halfWidth, gangway, piles, pileRadius } = MALLARD_PLACE;
    return [
      ...pontoonAlong(pontoon, halfWidth),
      ...gangwayToBank(...gangway, halfWidth - 0.2),
      ...piles.map(({ x, z, angle, height }) => ({
        geometry: boxAt(pileRadius * 2, height + 2, pileRadius * 2, x, height / 2 - 1, z, angle),
        color: FINISH.pile,
      })),
    ];
  }

  /** Build the neighbours' small pontoons, and the gangways that reach them from the bank. */
  function neighbourParts() {
    const outline = [...world.downstreamWater, world.downstreamWater[0]];
    const reachesBank = (pier) => closestOnPolyline(...pier[1], outline).distance < 1;
    return world.downstreamPiers.flatMap((pier) =>
      reachesBank(pier) ? gangwayToBank(pier[0], pier[1], 0.7) : pontoonAlong(pier, 0.9),
    );
  }

  /** Merge the pontoons, piles and gangways into one mesh. */
  function addMoorings() {
    const mesh = new THREE.Mesh(
      mergeParts([...mooringParts(), ...neighbourParts()]),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    );
    mesh.name = "mallard-place-moorings";
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }

  [...TERRACES, ...INLAND_TERRACES].forEach(addTerrace);
  FLATS.forEach(addFlats);
  addPool();
  addBoundaryHedges();
  addRiverWall();
  addMoorings();
  WeirPool.addStrawberryVale(kit);
  addMeshes();
  return group;
};
