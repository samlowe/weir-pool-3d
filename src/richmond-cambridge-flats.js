/*
 * The mansion flats on the Middlesex bank across from Richmond Canoe Club: three storeys of red brick banded with stone, a white storey
 * set back above them behind a terrace, broad hipped slate roofs, and a glazed lantern under a lead cap over the river end of each wing.
 * Round balconies stand at the corners by the river. After an aerial photograph; footprints are OpenStreetMap's, heights are judged.
 */
WeirPool.richmondCambridgeFlats = (() => {
  const { seededRandom } = WeirPool.util;

  const PAINT = {
    brick: 0x8c5447,
    stone: 0xded6c4,
    white: 0xeeeee8,
    slate: 0x6a7079,
    lead: 0x8ba3ab,
    glass: 0x46545e,
    iron: 0x2c3033,
    deck: 0xa9a69c,
  };
  const STOREY = 3;
  /** How many storeys are of brick, below the white one. */
  const BRICK_STOREYS = 3;
  const TERRACE = BRICK_STOREYS * STOREY + 0.3;
  const EAVES = TERRACE + 2.9;
  /** Metres that the white storey and the edge of the roof over it stand back from the brick. */
  const [SET_BACK, ROOF_BACK] = [1.5, 0.7];
  const ROOF_PITCH = 0.42;
  const BAY = 3.3;
  const BALCONY_RADIUS = 2.8;

  /**
   * The blocks by their ids in OpenStreetMap. Each has a point on the map that it is measured from and the direction along the river
   * to its right as seen from the water. Wings are [left, right, front, back], the front being the least far inland; those with a
   * lantern carry it over their river end. Balconies are the middles of the round ones.
   */
  const BLOCKS = {
    986771942: {
      origin: [1044, -2683],
      right: [-0.3771, -0.9262],
      wings: [
        { rect: [-18.1, 0.6, -16.5, 20], hasLantern: true },
        { rect: [-20.6, 2.6, -9.4, 0], hasLantern: false },
        { rect: [-20.1, 22, 14.2, 30.5], hasLantern: false },
        { rect: [16.9, 34, 11.7, 32], hasLantern: true },
      ],
      balconies: [
        [2.8, -16.6],
        [-20.9, -16.9],
      ],
    },
    986771944: {
      origin: [1020, -2753],
      right: [-0.3714, -0.9285],
      wings: [
        { rect: [-11.4, 12.1, -13.4, 22], hasLantern: true },
        { rect: [-9, 14.9, -5.3, 17.6], hasLantern: false },
        { rect: [-30.8, 1.9, 16.6, 37.7], hasLantern: true },
      ],
      balconies: [
        [13.6, -11.8],
        [-10, -12],
      ],
    },
    1018927337: {
      origin: [943, -2784],
      right: [-0.437, -0.8995],
      wings: [
        { rect: [-40.8, -18, -20.7, 8], hasLantern: true },
        { rect: [19.7, 42.4, -21.9, 8], hasLantern: true },
        { rect: [-37.2, -20, 1.6, 22.9], hasLantern: false },
        { rect: [23.4, 38.4, 1.4, 22.4], hasLantern: false },
        { rect: [-26, 28, 7.9, 24.2], hasLantern: false },
      ],
      balconies: [
        [41.5, -20.8],
        [20.2, -20.5],
        [-19, -20.6],
        [-40.3, -20.4],
      ],
    },
    813726280: {
      origin: [1064, -2629],
      right: [-0.3858, -0.9226],
      wings: [{ rect: [-9.1, 8.5, -15.1, 16], hasLantern: false }],
      balconies: [],
    },
  };

  /** Move the sides of a rectangle in by so many metres. */
  const shrink = ([left, right, front, back], by) => [left + by, right - by, front + by, back - by];

  /** Tell whether a place is within any of some rectangles. */
  const isWithin = ([u, v], rects) =>
    rects.some(([left, right, front, back]) => u > left && u < right && v > front && v < back);

  /** List the sides of a wing that may be seen from the river, as the [u, v] ends of each from left to right. */
  const sidesOf = ([left, right, front, back]) => [
    [
      [left, front],
      [right, front],
    ],
    [
      [right, front],
      [right, back],
    ],
    [
      [left, back],
      [left, front],
    ],
  ];

  /** Find the middles of the bays of a side that no other wing covers, as metres along it. */
  function openBays([from, to], others) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const count = Math.max(1, Math.floor(length / BAY));
    return Array.from({ length: count }, (_, i) => (i + 0.5) / count)
      .filter(
        (share) =>
          !isWithin(
            [0, 1].map((k) => from[k] + (to[k] - from[k]) * share),
            others,
          ),
      )
      .map((share) => share * length);
  }

  /** Put a bay's openings in the brick storeys: windows, or glazed doors behind a low iron rail. */
  function addBrickBay(kit, wall, middle, hasDoors) {
    const look = { frame: PAINT.white, glass: PAINT.glass, edge: 0.12 };
    for (let level = 0; level < BRICK_STOREYS; level++) {
      const floor = level * STOREY;
      if (!hasDoors) {
        kit.addBarredWindow(wall, [middle - 0.6, floor + 0.95, 1.2, 1.45], [2, 2], look);
        continue;
      }
      kit.addBarredWindow(wall, [middle - 0.8, floor + 0.3, 1.6, 2.1], [2, 2], look);
      if (level)
        for (const y of [0.4, 0.75, 1.1])
          kit.addBar(
            wall,
            [middle - 1, middle + 1],
            [floor + y, floor + y + 0.05],
            [0.2, 0.25],
            PAINT.iron,
          );
    }
  }

  /** Raise a wing's brick storeys with their stone courses and openings, up to the terrace round the white storey. */
  function addBrickStoreys(kit, frame, rect, others, chance) {
    const { surfaces } = kit;
    kit.addMass(frame, rect, [-0.6, TERRACE], surfaces.brick, PAINT.brick, PAINT.deck);
    for (const side of sidesOf(rect)) {
      const wall = kit.createWall(frame, ...side);
      for (let level = 1; level < BRICK_STOREYS; level++) {
        const y = level * STOREY;
        kit.addBar(wall, [0, wall.length], [y - 0.12, y + 0.1], [0, 0.08], PAINT.stone);
      }
      kit.addBar(
        wall,
        [-0.15, wall.length + 0.15],
        [TERRACE - 0.4, TERRACE],
        [0, 0.18],
        PAINT.stone,
      );
      const offset = chance() < 0.5 ? 0 : 1;
      openBays(side, others).forEach((middle, i) =>
        addBrickBay(kit, wall, middle, (i + offset) % 3 === 1),
      );
    }
  }

  /** Set the white storey back on the terrace, under a hipped slate roof with deep white eaves. */
  function addWhiteStorey(kit, frame, rect, others) {
    const { surfaces } = kit;
    const inner = shrink(rect, SET_BACK);
    const covering = others.map((other) => shrink(other, SET_BACK));
    kit.addMass(frame, inner, [TERRACE, EAVES], surfaces.plain, PAINT.white);
    for (const side of sidesOf(inner)) {
      const wall = kit.createWall(frame, ...side);
      for (const middle of openBays(side, covering))
        kit.addBarredWindow(wall, [middle - 1.05, TERRACE + 0.5, 2.1, 1.75], [3, 1], {
          frame: 0xfafaf6,
          glass: PAINT.glass,
        });
    }
    for (const [from, to] of sidesOf(shrink(rect, 0.12))) {
      const middle = [0, 1].map((k) => (from[k] + to[k]) / 2);
      if (!isWithin(middle, others)) kit.addRailing(frame, [from, to], TERRACE, PAINT.iron, 0.95);
    }
    const eaves = shrink(rect, ROOF_BACK);
    const [left, right, front, back] = eaves;
    for (const side of sidesOf(eaves)) {
      const wall = kit.createWall(frame, ...side);
      kit.addPatch(wall, [0, EAVES - 0.25, wall.length, 0.3], surfaces.plain, PAINT.white, 0.2);
    }
    const soffit = [
      [left, front],
      [right, front],
      [right, back],
      [left, back],
    ];
    kit.addDeck(frame, soffit, EAVES - 0.2, PAINT.white);
    const inset = Math.min(right - left, back - front) / 2 - 0.2;
    const crown = EAVES + inset * ROOF_PITCH;
    kit.addSlopedRoof(frame, eaves, { eaves: EAVES, crown, inset, color: PAINT.slate });
    return { crown, ridgeFrom: front + inset, middle: (left + right) / 2 };
  }

  /** Stand a square glazed lantern on the river end of a wing's ridge, under a flared cap of lead with a finial. */
  function addLantern(kit, frame, { crown, ridgeFrom, middle }) {
    const { plain } = kit.surfaces;
    const [half, low, high] = [2.3, crown - 1.2, crown + 1.5];
    const v = ridgeFrom + 0.6;
    const rect = [middle - half, middle + half, v - half, v + half];
    kit.addMass(frame, rect, [low, high], plain, PAINT.white);
    for (const side of sidesOf(rect)) {
      const wall = kit.createWall(frame, ...side);
      kit.addBarredWindow(wall, [0.4, high - 1.1, wall.length - 0.8, 0.8], [4, 1], {
        frame: PAINT.white,
        glass: PAINT.glass,
      });
    }
    const brim = shrink(rect, -0.5);
    kit.addMass(frame, brim, [high, high + 0.18], plain, PAINT.white, PAINT.lead);
    const cap = { eaves: high + 0.18, crown: high + 1.7, inset: half + 0.4, color: PAINT.lead };
    kit.addSlopedRoof(frame, brim, cap);
    const finial = [middle - 0.08, middle + 0.08, v - 0.08, v + 0.08];
    kit.addMass(frame, finial, [high + 1.6, high + 2.5], plain, PAINT.lead);
  }

  /** Stack round balconies at a corner, one to a storey, with iron rails and slender white columns between. */
  function addRoundBalconies(kit, frame, [u, v]) {
    const rim = Array.from({ length: 13 }, (_, i) => {
      const angle = (i / 12) * Math.PI * 2;
      return [u + Math.cos(angle) * BALCONY_RADIUS, v + Math.sin(angle) * BALCONY_RADIUS];
    });
    for (let level = 1; level <= BRICK_STOREYS; level++) {
      const y = level === BRICK_STOREYS ? TERRACE : level * STOREY;
      kit.addDeck(frame, rim.slice(0, -1), y, PAINT.deck);
      kit.addDeck(frame, rim.slice(0, -1), y - 0.3, PAINT.white);
      for (let i = 1; i < rim.length; i++) {
        const wall = kit.createWall(frame, rim[i - 1], rim[i]);
        kit.addPatch(wall, [0, y - 0.3, wall.length, 0.3], kit.surfaces.plain, PAINT.white);
      }
      kit.addRailing(frame, rim, y, PAINT.iron, 1);
    }
    for (let i = 0; i < 12; i += 2) {
      const [cu, cv] = [0, 1].map((k) => rim[i][k] * 0.93 + [u, v][k] * 0.07);
      const column = [cu - 0.14, cu + 0.14, cv - 0.14, cv + 0.14];
      kit.addMass(frame, column, [-0.6, TERRACE - 0.3], kit.surfaces.plain, PAINT.white);
    }
  }

  /** Build one block, wing by wing. */
  function addBlock(kit, { origin, right, wings, balconies }, chance) {
    const frame = kit.createFrame(origin, right);
    for (const wing of wings) {
      const others = wings.filter((other) => other !== wing).map(({ rect }) => rect);
      addBrickStoreys(kit, frame, wing.rect, others, chance);
      const roof = addWhiteStorey(kit, frame, wing.rect, others);
      if (wing.hasLantern) addLantern(kit, frame, roof);
    }
    for (const middle of balconies) addRoundBalconies(kit, frame, middle);
  }

  /**
   * Build all of the blocks.
   * @returns {THREE.Group} A mesh for each of the kit's materials.
   */
  function build() {
    const kit = WeirPool.createBuildingKit({ name: "richmond-cambridge-flats", seed: 1986 });
    const chance = seededRandom(1987);
    for (const block of Object.values(BLOCKS)) addBlock(kit, block, chance);
    kit.addMeshes();
    return kit.group;
  }

  return { builtIds: new Set(Object.keys(BLOCKS)), build };
})();
