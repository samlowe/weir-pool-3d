/*
 * What stands along the Surrey bank from the Lansdowne boathouses to Richmond Bridge, as seen from the river: Blade House's arcade and
 * vaulted flats, Richmond Canoe Club, a few houses of Petersham
 * Road, Stein's and its beer garden, the Gaucho restaurant, and the pontoons with what lies at them. The footprints are from
 * OpenStreetMap; the boathouses, Stein's and Gaucho are after photographs, and the rest is made up to suit. All of it is flat-coloured faces,
 * gathered by colour into parts for one mesh, but for three painted signs. src/richmond-waterfront.js builds the Lansdowne Boat
 * House and what is upstream of it.
 */
WeirPool.richmondBoathouses = (() => {
  const { pontoons, world, richmondMoorings: moorings, racingKayaks, util } = WeirPool;
  const { boxAt, canvasTexture, pointInPolygon, rodBetween, seededRandom, toPoints } = util;
  const { ground: GROUND, tidal: TIDAL } = world.LEVELS;
  const DECK = pontoons.DECK_HEIGHT;
  /** Height of the canoe club's low pontoons above the river. */
  const CLUB_DECK = 0.34;

  const builtIds = new Set([
    "91030817",
    "966774722",
    "91030862",
    "91030834",
    "91044531",
    "892211068",
    "91044505",
    "91044513",
    "91044447",
    "91044432",
    "91044457",
    "91030828",
    "91030835",
    "91044459",
    "91044524",
    "986766426",
  ]);

  const PAINT = {
    brick: 0x86533e,
    brickDark: 0x664030,
    render: 0xeeeae0,
    board: 0xf1f1ec,
    timber: 0x76533a,
    timberGap: 0x3f2c20,
    slate: 0x4a4d54,
    iron: 0x222426,
    door: 0x4b5654,
    doorLine: 0x333b3a,
    boatDoor: 0xe8e8e2,
    glass: 0x2b3d49,
    glassSky: 0x5d7885,
    white: 0xf4f4ee,
    lead: 0x9aa0a2,
    paving: 0xaaa396,
    concrete: 0xb4afa3,
    charcoal: 0x2f3032,
    green: 0x2f463a,
    cream: 0xe9e0c6,
    wood: 0x8a6d4a,
    honey: 0xb07a45,
    honeyDark: 0x9a6838,
    beerTable: 0xc8763a,
    beerFrame: 0x24389a,
    parasol: 0x1f3f94,
    planter: 0xa39a8c,
    planterGap: 0x6f675c,
    chalkboard: 0x23303a,
    soffit: 0x67503a,
    blue: 0x2c5da8,
    red: 0xc23a22,
    orange: 0xe2691c,
    yellow: 0xe8b81f,
    float: 0xc9ccc8,
    hedge: 0x3f5a2a,
    hutGreen: 0x2e4136,
    rust: 0x8e2f22,
    benchBlue: 0x2f6fb5,
    deckRed: 0x8a3b2c,
    raft: 0xe0581f,
    roofGrey: 0x8f9496,
    khaki: 0x8a8462,
    varnish: 0x7a4a24,
    pileTimber: 0x6e604c,
    pileBlack: 0x26282a,
    pileWhite: 0xe8e6df,
    pierBoards: 0x8a7a62,
    pierTimber: 0x4a4034,
    buoy: 0xe8641e,
  };

  /** Faces waiting to be made into parts, by colour. */
  let batches = new Map();

  /** Add a triangle, anticlockwise as seen from the side that is to be seen. */
  function addTriangle(a, b, c, color) {
    let positions = batches.get(color);
    if (!positions) batches.set(color, (positions = []));
    positions.push(...a, ...b, ...c);
  }

  /** Add a flat convex face, its corners anticlockwise as seen. */
  function addFace(corners, color) {
    for (let i = 2; i < corners.length; i++)
      addTriangle(corners[0], corners[i - 1], corners[i], color);
  }

  /** Add a triangle turned to face upwards, whichever way round it is given. */
  function addUpward(a, b, c, color) {
    const lift = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    if (lift < 0) addTriangle(a, c, b, color);
    else addTriangle(a, b, c, color);
  }

  /**
   * Describe the axes of a building's front, running left to right as seen from outside it.
   * @returns {{length: number, angle: number, at: function(number, number, number): number[]}} at() turns metres along the front, up
   *   from the base and back into the building into a world position.
   */
  function frontBetween([ax, az], [bx, bz], base = GROUND) {
    const length = Math.hypot(bx - ax, bz - az);
    const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
    return {
      length,
      angle: Math.atan2(dx, dz),
      at: (u, y, v = 0) => [ax + dx * u + dz * v, base + y, az + dz * u - dx * v],
    };
  }

  /** Add an upright face of [u, y] points, anticlockwise, looking out from the front. */
  const addPanel = (front, points, v, color) =>
    addFace(
      points.map(([u, y]) => front.at(u, y, v)),
      color,
    );

  /** Add an upright rectangle looking out from the front. */
  const addRect = (front, [u0, u1], [y0, y1], v, color) =>
    addPanel(
      front,
      [
        [u0, y0],
        [u1, y0],
        [u1, y1],
        [u0, y1],
      ],
      v,
      color,
    );

  /** Add a strip of some thickness between two [u, y] points, facing out from the front. */
  function addStrip(front, [u0, y0], [u1, y1], thickness, v, color) {
    const span = Math.hypot(u1 - u0, y1 - y0);
    const [nu, ny] = [((y0 - y1) / span) * thickness * 0.5, ((u1 - u0) / span) * thickness * 0.5];
    addPanel(
      front,
      [
        [u0 - nu, y0 - ny],
        [u1 - nu, y1 - ny],
        [u1 + nu, y1 + ny],
        [u0 + nu, y0 + ny],
      ],
      v,
      color,
    );
  }

  /** Join a run of [u, y] points with strips. */
  const addLine = (front, points, thickness, v, color) =>
    points.slice(1).forEach((end, i) => addStrip(front, points[i], end, thickness, v, color));

  /** Add the top of a slab or roof between two [u, y] edges running back from v0 to v1, the first edge the left one. */
  const addSlope = (front, [u0, y0], [u1, y1], [v0, v1], color) =>
    addFace(
      [front.at(u0, y0, v0), front.at(u1, y1, v0), front.at(u1, y1, v1), front.at(u0, y0, v1)],
      color,
    );

  /** Add the underside of the same. */
  const addSoffit = (front, [u0, y0], [u1, y1], [v0, v1], color) =>
    addFace(
      [front.at(u0, y0, v1), front.at(u1, y1, v1), front.at(u1, y1, v0), front.at(u0, y0, v0)],
      color,
    );

  /** The shades that the courses of the boathouses' old brick are picked from. */
  const BRICK_SHADES = [0x86533e, 0x7d4d3b, 0x8f5a42, 0x774a39, 0x895a47];

  /** Vary a brick front by courses, each bay of it in shades of its own. */
  function addBrickwork(front, [u0, u1], [y0, y1], v, bays) {
    const random = seededRandom(Math.round(u0 * 31 + y0 * 7 + u1));
    const width = (u1 - u0) / bays;
    const courses = Math.round((y1 - y0) / 0.3);
    const height = (y1 - y0) / courses;
    for (let bay = 0; bay < bays; bay++)
      for (let course = 0; course < courses; course++)
        addRect(
          front,
          [u0 + bay * width, u0 + (bay + 1) * width],
          [y0 + course * height, y0 + (course + 1) * height],
          v,
          BRICK_SHADES[Math.floor(random() * BRICK_SHADES.length)],
        );
  }

  /** Add a solid block; its underside is left out unless it stands clear of the ground. */
  function addBlock(front, [u0, u1], [y0, y1], [v0, v1], color, top = color) {
    const corner = (u, y, v) => front.at(u, y, v);
    addRect(front, [u0, u1], [y0, y1], v0, color);
    addFace(
      [corner(u1, y0, v1), corner(u0, y0, v1), corner(u0, y1, v1), corner(u1, y1, v1)],
      color,
    );
    addFace(
      [corner(u0, y0, v1), corner(u0, y0, v0), corner(u0, y1, v0), corner(u0, y1, v1)],
      color,
    );
    addFace(
      [corner(u1, y0, v0), corner(u1, y0, v1), corner(u1, y1, v1), corner(u1, y1, v0)],
      color,
    );
    addSlope(front, [u0, y1], [u1, y1], [v0, v1], top);
    if (y0 > 0.5) addSoffit(front, [u0, y0], [u1, y0], [v0, v1], color);
  }

  /** List the points of an opening with a curved head, from its bottom left corner round to its top left. */
  function archPoints(middle, width, foot, spring, rise, steps = 6) {
    const arc = Array.from({ length: steps + 1 }, (_, i) => {
      const angle = (i / steps) * Math.PI;
      return [middle + (Math.cos(angle) * width) / 2, spring + Math.sin(angle) * rise];
    });
    return [[middle - width / 2, foot], [middle + width / 2, foot], ...arc];
  }

  /** Add a window: a frame with glass in it, divided by upright bars. */
  function addWindow(front, [u0, u1], [y0, y1], v, { panes = 2, frame = PAINT.white } = {}) {
    addRect(front, [u0 - 0.08, u1 + 0.08], [y0 - 0.08, y1 + 0.08], v - 0.02, frame);
    addRect(front, [u0, u1], [y0, y1], v - 0.04, PAINT.glass);
    for (let i = 1; i < panes; i++) {
      const u = u0 + ((u1 - u0) * i) / panes;
      addRect(front, [u - 0.035, u + 0.035], [y0, y1], v - 0.05, frame);
    }
  }

  /** Add a narrow window or French door with a rounded head in a brick front. */
  function addRoundWindow(front, middle, [width, foot, spring], v) {
    addPanel(
      front,
      archPoints(middle, width + 0.2, foot - 0.08, spring, width / 2 + 0.1),
      v - 0.02,
      PAINT.brickDark,
    );
    addPanel(front, archPoints(middle, width, foot, spring, width / 2), v - 0.04, PAINT.glass);
    addRect(
      front,
      [middle - 0.03, middle + 0.03],
      [foot, spring + width / 2],
      v - 0.05,
      PAINT.white,
    );
  }

  /** Add posts and a top rail along the front, with a lower rail under it. */
  function addRailing(front, [u0, u1], y, v, color, spacing = 1.4) {
    const bays = Math.max(1, Math.round((u1 - u0) / spacing));
    for (let i = 0; i <= bays; i++) {
      const u = u0 + ((u1 - u0) * i) / bays;
      addRect(front, [u - 0.035, u + 0.035], [y, y + 1.05], v, color);
    }
    addRect(front, [u0, u1], [y + 1, y + 1.09], v - 0.01, color);
    addRect(front, [u0, u1], [y + 0.12, y + 0.17], v - 0.01, color);
  }

  /** Add the canoe club's black iron rail, with a row of hoops in it. */
  function addHoopRailing(front, [u0, u1], y, v) {
    const bays = Math.round((u1 - u0) / 1.25);
    const width = (u1 - u0) / bays;
    for (let i = 0; i < bays; i++) {
      const middle = u0 + (i + 0.5) * width;
      addLine(
        front,
        archPoints(middle, width - 0.12, y + 0.1, y + 0.45, 0.5, 6).slice(1),
        0.07,
        v,
        PAINT.iron,
      );
      addRect(
        front,
        [middle - width / 2 - 0.04, middle - width / 2 + 0.04],
        [y, y + 1.1],
        v,
        PAINT.iron,
      );
    }
    addRect(front, [u1 - 0.08, u1], [y, y + 1.1], v, PAINT.iron);
    addRect(front, [u0, u1], [y + 1.04, y + 1.14], v - 0.01, PAINT.iron);
  }

  /** Add a finial: a dark spike with a knob, standing on a gable's point. */
  function addFinial(front, u, y, v) {
    addRect(front, [u - 0.06, u + 0.06], [y, y + 1], v, PAINT.iron);
    addPanel(
      front,
      [
        [u - 0.2, y + 0.55],
        [u, y + 0.35],
        [u + 0.2, y + 0.55],
        [u, y + 0.75],
      ],
      v - 0.01,
      PAINT.iron,
    );
  }

  /** Add a gable: its wall, the two slopes of roof running back from it and the boards along their edges. */
  function addGable(front, [u0, u1], [eaves, apex], [v0, v1], { wall, barge = PAINT.white }) {
    const middle = (u0 + u1) / 2;
    addPanel(
      front,
      [
        [u0, eaves],
        [u1, eaves],
        [middle, apex],
      ],
      v0,
      wall,
    );
    const left = [u0 - 0.35, eaves - 0.15];
    const right = [u1 + 0.35, eaves - 0.15];
    const top = [middle, apex + 0.2];
    addSlope(front, left, top, [v0 - 0.3, v1], PAINT.slate);
    addSlope(front, top, right, [v0 - 0.3, v1], PAINT.slate);
    addLine(front, [left, top, right], 0.24, v0 - 0.31, barge);
  }

  /** Add one boat store of the arcade: a wide segmental arch with boarded doors and a lattice fanlight. */
  function addArchedDoors(
    front,
    middle,
    width,
    v,
    { spring = 2.7, rise = 0.75, isOpen = false } = {},
  ) {
    addPanel(
      front,
      archPoints(middle, width + 0.5, 0, spring, rise + 0.25),
      v - 0.02,
      PAINT.brickDark,
    );
    addPanel(front, archPoints(middle, width, 0, spring, rise), v - 0.04, PAINT.door);
    if (isOpen)
      addRect(
        front,
        [middle - width / 2 + 0.12, middle - 0.05],
        [0, spring - 0.1],
        v - 0.05,
        0x17191a,
      );
    addRect(
      front,
      [middle - width / 2, middle + width / 2],
      [spring - 0.08, spring + 0.04],
      v - 0.06,
      PAINT.iron,
    );
    addRect(front, [middle - 0.04, middle + 0.04], [0, spring], v - 0.06, PAINT.doorLine);
    for (const share of [-0.25, 0.25])
      addRect(
        front,
        [middle + share * width - 0.025, middle + share * width + 0.025],
        [0, spring],
        v - 0.06,
        PAINT.doorLine,
      );
    for (const share of [-0.3, -0.1, 0.1, 0.3]) {
      const u = middle + share * width;
      const top = spring + rise * Math.sqrt(1 - (share * 2) ** 2) - 0.05;
      addStrip(front, [u - 0.22, spring], [u + 0.1, top], 0.045, v - 0.06, PAINT.lead);
      addStrip(front, [u + 0.22, spring], [u - 0.1, top], 0.045, v - 0.06, PAINT.lead);
    }
  }

  /** Add one of the white barrel vaults over the flats, with its deep edge and the timber wall under it. */
  function addVault(front, [u0, u1], [spring, rise], [v0, v1], wallAt) {
    const curve = Array.from({ length: 11 }, (_, i) => {
      const share = i / 10;
      return [u0 + (u1 - u0) * share, spring + rise * Math.sin(share * Math.PI)];
    });
    addPanel(
      front,
      [[u0, spring], [u1, spring], ...curve.slice(1, -1).reverse()],
      wallAt,
      PAINT.glassSky,
    );
    curve.slice(1).forEach((end, i) => {
      addSlope(front, curve[i], end, [v0, v1], PAINT.white);
      addSoffit(front, curve[i], end, [v0, wallAt], PAINT.soffit);
    });
    for (let share = 0.125; share < 1; share += 0.125) {
      const u = u0 + (u1 - u0) * share;
      const top = spring + rise * Math.sin(share * Math.PI);
      addRect(front, [u - 0.04, u + 0.04], [spring, top], wallAt - 0.01, PAINT.white);
    }
    addRect(front, [u0, u1], [spring - 0.06, spring + 0.08], wallAt - 0.02, PAINT.white);
    addLine(front, curve, 0.34, v0 - 0.01, PAINT.white);
  }

  /** Hang a balcony with a black rail over the terrace below, so many metres out from the wall at v. */
  function addBalcony(front, [u0, u1], y, [reach, v]) {
    addBlock(front, [u0, u1], [y - 0.18, y], [v - reach, v], PAINT.render, PAINT.paving);
    addRailing(front, [u0, u1], y, v - reach + 0.05, PAINT.iron, 0.9);
  }

  /** Build Blade House: the red arcade of boat stores, a terrace, a white storey of glass, and timber flats under four vaults. */
  function addBladeHouse(front, [from, to]) {
    const [bank, deep] = [0.8, 20];
    const bays = 5;
    const bay = (to - from) / bays;
    addBlock(front, [from, to], [0, 4.6], [bank, deep], PAINT.brick, PAINT.paving);
    addBrickwork(front, [from, to], [0, 4.6], bank - 0.005, bays);
    for (let i = 0; i < bays; i++) {
      addArchedDoors(front, from + (i + 0.5) * bay, bay - 1, bank, { isOpen: i === 3 });
      addBlock(
        front,
        [from + i * bay - 0.3, from + i * bay + 0.3],
        [0, 4.9],
        [bank - 0.3, bank],
        BRICK_SHADES[(i * 2) % BRICK_SHADES.length],
      );
    }
    addRect(front, [from, to], [3.95, 4.15], bank - 0.06, PAINT.brickDark);
    addRailing(front, [from, to], 4.6, bank + 0.1, PAINT.white, 1.2);
    addBlock(front, [from + 0.4, to], [4.6, 7.4], [bank + 2, deep], PAINT.render, PAINT.lead);
    for (let u = from + 1; u + 2.6 < to; u += 3.2)
      addWindow(front, [u, u + 2.6], [4.75, 6.95], bank + 2, { panes: 3 });
    addBlock(front, [from, to], [7.28, 7.48], [bank + 1, bank + 2], PAINT.render);
    addRailing(front, [from, to], 7.48, bank + 1.1, PAINT.lead, 1.6);
    addBlock(front, [from + 0.8, to - 0.2], [7.4, 9.6], [bank + 3.4, deep], PAINT.render);
    const vaults = 4;
    const span = (to - from) / vaults;
    for (let i = 0; i < vaults; i++) {
      const middle = from + (i + 0.5) * span;
      addWindow(front, [middle - 2, middle + 2], [7.6, 9.3], bank + 3.4, { panes: 4 });
      addVault(
        front,
        [from + i * span, from + (i + 1) * span],
        [9.55, 1.65],
        [bank + 2, deep],
        bank + 3.42,
      );
      const reach = i % 2 ? 0.5 : 1.3;
      addBalcony(front, [middle - span / 2 + 0.3, middle + span / 2 - 0.3], 7.48, [
        reach,
        bank + 2,
      ]);
      addBlock(
        front,
        [from + i * span - 0.14, from + i * span + 0.14],
        [4.6, 9.55],
        [bank + 1.7, bank + 2],
        PAINT.white,
      );
    }
    addSideWindows(front, from, [bank, deep]);
  }

  /** Put windows in the end wall of a block that looks downstream. */
  function addSideWindows(front, u, [v0, v1]) {
    const side = frontBetween(
      flat(front.at(u, 0, v1)),
      flat(front.at(u, 0, v0)),
      front.at(0, 0, 0)[1],
    );
    addBrickwork(side, [0, side.length], [0, 4.6], -0.005, 5);
    for (let v = 2; v + 1.6 < side.length - 2; v += 3.6)
      for (const floor of [1.2, 5]) addWindow(side, [v, v + 1.6], [floor, floor + 1.5], -0.02);
  }

  /** Take the map point of a world position. */
  const flat = ([x, , z]) => [x, z];

  /** Build Richmond Canoe Club: brick under a white weatherboarded gable, with two black balconies and white boat doors. */
  function addCanoeClub(front, [from, to]) {
    const width = to - from;
    const middle = (from + to) / 2;
    addBlock(front, [from, to], [0, 6.8], [0, 16], PAINT.brick, PAINT.paving);
    addBrickwork(front, [from, to], [0, 6.8], -0.005, 3);
    for (const share of [0.18, 0.5, 0.82]) {
      const u = from + share * width;
      addRect(front, [u - 1.9, u + 1.9], [0, 2.75], -0.02, 0x1b1d1e);
      for (const y of [0.7, 1.4, 2.1])
        addStrip(front, [u - 1.4, y], [u + 1.4, y], 0.14, -0.03, y > 1 ? PAINT.red : PAINT.yellow);
      for (const side of [-1, 1]) {
        const edge = u + side * 1.9;
        const door = [Math.min(edge, edge - side * 1.15), Math.max(edge, edge - side * 1.15)];
        addRect(front, door, [0, 2.75], -0.06, PAINT.boatDoor);
        addStrip(front, [door[0] + 0.1, 0.15], [door[1] - 0.1, 2.5], 0.07, -0.07, PAINT.lead);
        for (const y of [0.18, 1.35, 2.55])
          addRect(
            front,
            [door[0] + 0.05, door[1] - 0.05],
            [y - 0.04, y + 0.04],
            -0.075,
            PAINT.lead,
          );
      }
    }
    addBlock(front, [from + 0.1, to - 0.1], [2.95, 3.35], [-1.3, 0], PAINT.iron, PAINT.slate);
    addHoopRailing(front, [from + 0.1, to - 0.1], 3.35, -1.3);
    for (let i = 0; i < 7; i++) {
      const u = from + ((i + 0.5) * width) / 7;
      const isDoor = i === 1 || i === 4;
      addRoundWindow(front, u, [isDoor ? 1.5 : 0.9, isDoor ? 3.4 : 4.2, 5.5], 0);
    }
    addBlock(front, [from, to], [6.55, 6.85], [-0.7, 0], PAINT.iron, PAINT.slate);
    addHoopRailing(front, [from, to], 6.85, -0.7);
    addClubGable(front, [from + 0.3, to - 0.3], middle);
    addSideWindows(front, from, [0, 9]);
  }

  /** Add the club's top storey: white weatherboards under a dark bargeboard that sweeps down in a curve, slates and a finial. */
  function addClubGable(front, [from, to], middle) {
    const [eaves, apex, set, back] = [8.1, 12.3, 1.6, 16];
    const half = (to - from) / 2;
    const edge = (side) =>
      Array.from({ length: 7 }, (_, i) => {
        const share = i / 6;
        return [middle + side * half * (1 - share), eaves + (apex - eaves) * share ** 1.45];
      });
    const [left, right] = [edge(-1), edge(1)];
    addBlock(front, [from, to], [6.8, eaves], [set, back], PAINT.board);
    addPanel(
      front,
      [[from, eaves], [to, eaves], ...right.slice(1), ...left.slice(1, -1).reverse()],
      set,
      PAINT.board,
    );
    for (let i = 1; i < left.length; i++) {
      addSlope(front, left[i - 1], left[i], [set - 0.4, back], PAINT.slate);
      addSlope(front, right[i], right[i - 1], [set - 0.4, back], PAINT.slate);
    }
    addLine(front, left, 0.42, set - 0.41, PAINT.charcoal);
    addLine(front, right, 0.42, set - 0.41, PAINT.charcoal);
    for (const y of [7.4, 8.1, 8.9, 9.7])
      addRect(front, [from + (y - 6.8), to - (y - 6.8)], [y, y + 0.04], set - 0.01, PAINT.lead);
    for (let u = from + 1.2; u + 1.3 < to - 1; u += 2.3)
      addWindow(front, [u, u + 1.3], [6.95, 8.2], set - 0.02, { frame: PAINT.iron });
    const emblem = (radius, v, color) =>
      addPanel(
        front,
        Array.from({ length: 12 }, (_, i) => {
          const angle = (i / 12) * Math.PI * 2;
          return [middle + Math.cos(angle) * radius, apex - 1.25 + Math.sin(angle) * radius];
        }),
        v,
        color,
      );
    emblem(0.55, set - 0.43, PAINT.charcoal);
    emblem(0.38, set - 0.44, PAINT.white);
    addFinial(front, middle, apex, set - 0.42);
  }

  /**
   * The line of the boathouses' fronts, from Blade House's downstream end to the pier. It is 3.4 m back from the mapped footprints'
   * front, to leave room for the towpath between it and the mapped water.
   */
  const ROW_LINE = [
    [1159.36, -2711.25],
    [1179.86, -2659.15],
  ];

  /** Build the whole front of the boathouses on one line, from the downstream end of Blade House to the pier. */
  function addBoathouseRow() {
    const front = frontBetween(...ROW_LINE);
    addBladeHouse(front, [0, 24]);
    addCanoeClub(front, [24, 41]);
  }

  /** Read a mapped building's outline, without its repeated last point. */
  function outlineOf(id) {
    const found = WeirPool.REACH_DATA?.richmond?.buildings.find((building) => building.id === id);
    if (!found) return undefined;
    const points = toPoints(found.points);
    const [first, last] = [points[0], points[points.length - 1]];
    return first[0] === last[0] && first[1] === last[1] ? points.slice(0, -1) : points;
  }

  /** Find the lowest ground under an outline, so that nothing on the hill's foot floats. */
  const baseOf = (outline) =>
    Math.min(...outline.map(([x, z]) => WeirPool.richmondHill?.heightAt?.(x, z) ?? GROUND));

  /** Describe each wall of an outline as a front looking outwards. */
  const wallsOf = (outline, base) =>
    outline.map((from, i) => {
      const to = outline[(i + 1) % outline.length];
      const front = frontBetween(from, to, base);
      const [x, , z] = front.at(front.length / 2, 0, 0.1);
      return pointInPolygon(x, z, outline) ? front : frontBetween(to, from, base);
    });

  /** Tell whether a front looks towards the river, which lies to the west. */
  const facesRiver = (front) => front.at(0, 0, 0)[0] - front.at(0, 0, 1)[0] < -0.25;

  /** Roof an outline: slopes from its eaves, drawn out a little, up to a flat crown that is drawn in. */
  function addHippedRoof(
    outline,
    [eaves, top],
    { spread = 1.08, crown = 0.45, color = PAINT.slate },
  ) {
    const middle = [0, 1].map(
      (axis) => outline.reduce((sum, point) => sum + point[axis], 0) / outline.length,
    );
    const ringAt = (share, y) =>
      outline.map(([x, z]) => [
        middle[0] + (x - middle[0]) * share,
        y,
        middle[1] + (z - middle[1]) * share,
      ]);
    const [low, high] = [ringAt(spread, eaves), ringAt(crown, top)];
    low.forEach((corner, i) => {
      const next = (i + 1) % low.length;
      addUpward(corner, low[next], high[next], color);
      addUpward(corner, high[next], high[i], color);
    });
    const plan = high.map(([x, , z]) => new THREE.Vector2(x, z));
    for (const face of THREE.ShapeUtils.triangulateShape(plan, []))
      addUpward(...face.map((i) => high[i]), color);
  }

  /** Build a mapped house plainly: walls with rows of sash windows towards the river, and a hipped slate roof. */
  function addPlainHouse(id, { storeys, wall }) {
    const outline = outlineOf(id);
    if (!outline) return;
    const base = baseOf(outline);
    const eaves = storeys * 3 + 0.4;
    for (const front of wallsOf(outline, base)) {
      addRect(front, [0, front.length], [0, eaves], 0, wall);
      if (!facesRiver(front) || front.length < 2.4) continue;
      const bays = Math.floor(front.length / 2.4);
      for (let bay = 0; bay < bays; bay++)
        for (let floor = 0; floor < storeys; floor++) {
          const u = ((bay + 0.5) * front.length) / bays;
          addWindow(front, [u - 0.55, u + 0.55], [floor * 3 + 1, floor * 3 + 2.6], -0.01);
        }
    }
    addHippedRoof(outline, [base + eaves, base + eaves + 2.2], {});
  }

  /** Build the long, low, flat-roofed dark grey building among the gardens near the bridge. */
  function addGardensBlock() {
    const outline = outlineOf("91030835");
    if (!outline) return;
    const base = baseOf(outline);
    for (const front of wallsOf(outline, base)) {
      addRect(front, [0, front.length], [0, 5.6], 0, PAINT.charcoal);
      if (!facesRiver(front) || front.length < 4) continue;
      for (let u = 1; u + 2.2 < front.length; u += 3)
        for (const floor of [0.7, 3.4])
          addWindow(front, [u, u + 2.2], [floor, floor + 1.5], -0.01, { frame: PAINT.lead });
    }
    const plan = outline.map(([x, z]) => new THREE.Vector2(x, z));
    for (const face of THREE.ShapeUtils.triangulateShape(plan, []))
      addUpward(...face.map((i) => [outline[i][0], base + 5.6, outline[i][1]]), PAINT.slate);
  }

  /** Build the houses of Petersham Road that show from the river behind the gardens. */
  function addRoadHouses() {
    addPlainHouse("91044505", { storeys: 3, wall: PAINT.render });
    addPlainHouse("91044513", { storeys: 2, wall: PAINT.brick });
    addPlainHouse("91044447", { storeys: 3, wall: PAINT.cream });
    addPlainHouse("91044432", { storeys: 2, wall: PAINT.render });
    addPlainHouse("91044457", { storeys: 2, wall: PAINT.brickDark });
    addPlainHouse("91030828", { storeys: 3, wall: PAINT.render });
  }

  /** Build the tall red brick house across the river, with three gables to its river front. */
  function addGabledBrickHouse() {
    addPlainHouse("986766426", { storeys: 3, wall: PAINT.brick });
    const front = frontBetween([931.6, -2845.5], [910.2, -2873]);
    const [eaves, apex] = [9.4, 13.4];
    for (const share of [0.04, 0.37, 0.7]) {
      const [u0, u1] = [share * front.length, (share + 0.26) * front.length];
      addBlock(front, [u0, u1], [0, eaves], [-1, 0.5], PAINT.brick);
      addGable(front, [u0, u1], [eaves, apex], [-1, 4], { wall: PAINT.brick });
      const middle = (u0 + u1) / 2;
      for (const foot of [1, 4, 7])
        addWindow(front, [middle - 1, middle + 1], [foot, foot + 1.7], -1.01);
    }
  }

  /** Add an eight-sided parasol on its pole, its panels in two colours, reaching so many metres out from the pole. */
  function addParasol(front, [u, v], [first, second], reach = 1.5) {
    const rim = (i) => {
      const angle = (i / 8) * Math.PI * 2;
      return front.at(u + Math.cos(angle) * reach, 2.15, v + Math.sin(angle) * reach);
    };
    const peak = front.at(u, 1.8 + reach * 0.6, v);
    for (let i = 0; i < 8; i++) {
      const color = i % 2 ? first : second;
      addUpward(rim(i), rim(i + 1), peak, color);
      const under = front.at(u, 2.6, v);
      addTriangle(rim(i), rim(i + 1), under, color);
      addTriangle(rim(i + 1), rim(i), under, color);
    }
    addRect(front, [u - 0.035, u + 0.035], [0, 2.65], v, PAINT.iron);
  }

  /** Add a table with a bench along each side. */
  function addTable(front, [u, v], color, legs = PAINT.iron) {
    addBlock(front, [u - 1, u + 1], [0.72, 0.8], [v - 0.4, v + 0.4], color);
    for (const side of [-0.75, 0.75])
      addBlock(front, [u - 1, u + 1], [0.4, 0.46], [v + side - 0.15, v + side + 0.15], color);
    for (const end of [-0.8, 0.8])
      addRect(front, [u + end - 0.05, u + end + 0.05], [0, 0.72], v, legs);
  }

  /** Where Stein's front wall runs, and how high its terrace stands above the towpath. */
  const STEINS = { from: [1109.8, -2847.1], to: [1113.3, -2839.2], terrace: 0.6 };
  /** The front of Stein's, with heights measured from its terrace. */
  const steinsFront = () => frontBetween(STEINS.from, STEINS.to, GROUND + STEINS.terrace);

  /** Add a long planter of weathered slats, full of shrubs of uneven height. */
  function addPlanter(front, [u0, u1], v) {
    addBlock(front, [u0, u1], [0, 0.62], [v, v + 0.6], PAINT.planter, PAINT.hedge);
    for (const y of [0.2, 0.41])
      addRect(front, [u0, u1], [y, y + 0.03], v - 0.01, PAINT.planterGap);
    const random = seededRandom(Math.round(u0 * 53 + 997));
    for (let u = u0 + 0.05; u + 0.5 < u1; u += 0.55) {
      const top = 0.85 + random() * 0.55;
      addBlock(front, [u, u + 0.5], [0.6, top], [v + 0.08, v + 0.52], PAINT.hedge);
    }
  }

  /** Add a patio heater: a post on a drum, with a wide steel hood. */
  function addHeater(front, [u, v]) {
    addBlock(front, [u - 0.2, u + 0.2], [0, 0.6], [v - 0.2, v + 0.2], PAINT.lead);
    addRect(front, [u - 0.035, u + 0.035], [0.6, 2.2], v, PAINT.lead);
    addBlock(front, [u - 0.42, u + 0.42], [2.2, 2.3], [v - 0.42, v + 0.42], PAINT.iron);
  }

  /** Build Stein's itself: one low storey clad in honey-coloured boards, with a serving hatch under a shallow roof. */
  function addSteinsKiosk(front) {
    const [width, depth, eaves, board] = [front.length, 7.6, 2.8, 0.2];
    addBlock(front, [0, width], [-STEINS.terrace, eaves], [0, depth], PAINT.honey);
    const sides = wallsOf(
      [front.at(0, 0), front.at(width, 0), front.at(width, 0, depth), front.at(0, 0, depth)].map(
        ([x, , z]) => [x, z],
      ),
      GROUND + STEINS.terrace,
    );
    for (const side of sides)
      for (let y = board; y < eaves; y += board * 2)
        addRect(side, [0, side.length], [y, y + board], -0.015, PAINT.honeyDark);
    addRect(front, [1.2, width - 2.6], [1.05, 2.1], -0.03, 0x1c1a16);
    addBlock(front, [1, width - 2.4], [0.95, 1.05], [-0.35, 0], PAINT.honey);
    addRect(front, [width - 1.7, width - 0.8], [0, 2.1], -0.03, PAINT.timberGap);
    addBlock(front, [-0.4, width + 0.4], [eaves, eaves + 0.22], [-0.7, depth + 0.3], PAINT.iron);
  }

  /** Fly Stein's blue and white flag from a pole behind the roof. */
  function addSteinsFlag(front) {
    const [u, v, top] = [1.2, 5.5, 8];
    addBlock(front, [u - 0.05, u + 0.05], [2.8, top], [v - 0.05, v + 0.05], PAINT.white);
    for (const [row, color] of [PAINT.white, PAINT.blue, PAINT.white, PAINT.blue].entries()) {
      const heights = [top - 0.35 * (row + 1), top - 0.35 * row];
      addBlock(front, [u + 0.05, u + 1.9], heights, [v - 0.02, v + 0.02], color);
    }
  }

  /**
   * Build Stein's and its beer garden: a terrace on a low wall by the towpath, edged with planters, with rows of orange tables on blue
   * legs under great blue parasols.
   */
  function addSteins() {
    const front = steinsFront();
    const { terrace } = STEINS;
    addSteinsKiosk(front);
    addSteinsFlag(front);
    addBlock(front, [-11, 17.5], [-terrace, 0], [-6, 0], PAINT.concrete, PAINT.paving);
    for (const u of [-9.2, -6.6, -4, 11, 13.6, 16])
      for (const v of [-4, -1.6]) addTable(front, [u, v], PAINT.beerTable, PAINT.beerFrame);
    for (const u of [-1.4, 1.2, 6.4, 8.8])
      addTable(front, [u, -3.6], PAINT.beerTable, PAINT.beerFrame);
    for (const place of [
      [-7.8, -2.8],
      [0, -3],
      [12.4, -2.8],
    ])
      addParasol(front, place, [PAINT.parasol, PAINT.parasol], 2.7);
    for (const place of [
      [-3.4, -4.9],
      [5, -4.9],
      [9.9, -4.9],
    ])
      addHeater(front, place);
    for (const span of [
      [-11, -7.4],
      [-7.2, -3.6],
      [-3.4, 0.2],
      [0.4, 2.6],
      [5.4, 9],
      [9.2, 13],
      [13.2, 17.5],
    ])
      addPlanter(front, span, -5.9);
    addBlock(front, [3, 3.7], [0, 1.15], [-5.9, -5.6], PAINT.timber);
    addRect(front, [3.08, 3.62], [0.15, 1.07], -5.92, PAINT.chalkboard);
  }

  /** Build the Gaucho restaurant: one dark storey of glass under a slate hipped roof with wide eaves. */
  function addGaucho() {
    const outline = outlineOf("91044524");
    if (!outline) return;
    for (const front of wallsOf(outline, GROUND)) {
      addRect(front, [0, front.length], [0, 3.1], 0, PAINT.charcoal);
      if (front.length < 3) continue;
      const bays = Math.floor(front.length / 2);
      for (let bay = 0; bay < bays; bay++) {
        const u = ((bay + 0.5) * front.length) / bays;
        addWindow(front, [u - 0.75, u + 0.75], [0.35, 2.45], -0.01, { frame: PAINT.iron });
      }
    }
    addHippedRoof(outline, [GROUND + 3.1, GROUND + 5], { spread: 1.1, crown: 0.55 });
  }

  /** Build Gaucho's terrace towards the river: a low white wall with posts and planting, tables and cream parasols. */
  function addGauchoTerrace() {
    const front = frontBetween([1048.6, -2940.2], [1060.4, -2922.4]);
    addBlock(front, [0, front.length], [0, 0.55], [0, 0.3], PAINT.white);
    for (let u = 0.2; u < front.length; u += 1.5) {
      addRect(front, [u - 0.06, u + 0.06], [0.55, 1.7], 0.1, PAINT.white);
      if (u + 1.3 < front.length)
        addBlock(
          front,
          [u + 0.2, u + 1.3],
          [0.55, 0.95],
          [0.02, 0.35],
          PAINT.charcoal,
          PAINT.hedge,
        );
    }
    addRect(front, [0, front.length], [1.55, 1.6], 0.11, PAINT.lead);
    for (let u = 3; u < front.length - 2; u += 5.2) {
      addTable(front, [u, 2.6], PAINT.cream);
      addParasol(front, [u + 2, 3.4], [PAINT.cream, PAINT.cream]);
    }
  }

  /**
   * Build a small open or decked hull, bow along its angle.
   * @param {{x: number, z: number, angle: number, length: number, half: number}} craft Where it floats and its size.
   * @param {{hull: number, deck: number, free: number, foot: (number|undefined)}} look Colours, freeboard and the height of its keel.
   */
  function addHull({ x, z, angle, length, half }, { hull, deck, free, foot = TIDAL - 0.1 }) {
    const [dx, dz] = [Math.sin(angle), Math.cos(angle)];
    const front = frontBetween(
      [x - (dx * length) / 2, z - (dz * length) / 2],
      [x + (dx * length) / 2, z + (dz * length) / 2],
      foot,
    );
    const stations = [
      [0, 0.7],
      [0.22, 0.95],
      [0.55, 1],
      [0.82, 0.68],
      [1, 0.03],
    ].map(([share, wide]) => [share * length, wide * half]);
    stations.slice(1).forEach(([u1, w1], i) => {
      const [u0, w0] = stations[i];
      const corner = (u, y, v) => front.at(u, y, v);
      addFace(
        [
          corner(u0, 0, -w0 * 0.75),
          corner(u1, 0, -w1 * 0.75),
          corner(u1, free, -w1),
          corner(u0, free, -w0),
        ],
        hull,
      );
      addFace(
        [
          corner(u1, 0, w1 * 0.75),
          corner(u0, 0, w0 * 0.75),
          corner(u0, free, w0),
          corner(u1, free, w1),
        ],
        hull,
      );
      addFace(
        [
          corner(u0, 0, w0 * 0.75),
          corner(u1, 0, w1 * 0.75),
          corner(u1, 0, -w1 * 0.75),
          corner(u0, 0, -w0 * 0.75),
        ].reverse(),
        hull,
      );
      addUpward(
        corner(u0, free - 0.04, -w0),
        corner(u1, free - 0.04, -w1),
        corner(u1, free - 0.04, w1),
        deck,
      );
      addUpward(
        corner(u0, free - 0.04, -w0),
        corner(u1, free - 0.04, w1),
        corner(u0, free - 0.04, w0),
        deck,
      );
    });
    const w = stations[0][1];
    addFace(
      [
        front.at(0, 0, w * 0.75),
        front.at(0, 0, -w * 0.75),
        front.at(0, free, -w),
        front.at(0, free, w),
      ].reverse(),
      hull,
    );
    return front;
  }

  /** Build the passenger boat: a long white hull with a red deck, and a saloon of big windows with life rafts on its flat roof. */
  function addLaunch(launch) {
    const front = addHull(launch, { hull: PAINT.white, deck: PAINT.deckRed, free: 1.1 });
    const { length, half, trim } = launch;
    for (const side of [-1, 1]) {
      const [near, far] = side < 0 ? [0, length * 0.55] : [length * 0.55, 0];
      const outer = frontBetween(
        flat(front.at(near, 0, side * (half + 0.01))),
        flat(front.at(far, 0, side * (half + 0.01))),
        TIDAL,
      );
      addRect(outer, [0.3, outer.length], [0.5, 0.75], 0, trim);
    }
    const saloon = [length * 0.2, length * 0.82];
    const wide = half * 0.8;
    addBlock(front, saloon, [1.05, 1.7], [-wide, wide], PAINT.white);
    addBlock(front, saloon, [1.7, 2.65], [-wide + 0.08, wide - 0.08], PAINT.glass);
    addBlock(front, saloon, [2.65, 2.95], [-wide, wide], PAINT.white);
    const bays = 9;
    for (let i = 0; i <= bays; i++) {
      const u = saloon[0] + ((saloon[1] - saloon[0]) * i) / bays;
      for (const v of [-wide + 0.05, wide - 0.05])
        addBlock(front, [u - 0.12, u + 0.12], [1.7, 2.65], [v - 0.06, v + 0.06], PAINT.white);
    }
    addBlock(
      front,
      [saloon[0] - 0.5, saloon[1] + 0.3],
      [2.95, 3.07],
      [-wide - 0.15, wide + 0.15],
      PAINT.white,
      PAINT.roofGrey,
    );
    for (let u = saloon[0] + 1; u + 1.6 < saloon[1]; u += 2.1)
      for (const v of [-wide * 0.55, wide * 0.55])
        addBlock(front, [u, u + 1.7], [3.07, 3.33], [v - 0.45, v + 0.45], PAINT.raft);
    const cabin = [length * 0.12, length * 0.2];
    addBlock(front, cabin, [1.05, 3.1], [-half * 0.45, half * 0.45], PAINT.white, PAINT.roofGrey);
    addBlock(front, [cabin[0] - 0.04, cabin[0]], [1.1, 2.6], [-0.35, 0.35], PAINT.varnish);
    for (const v of [-half * 0.66, half * 0.66]) {
      addRailing(front, [0.2, cabin[0]], 1.05, v, PAINT.white, 1);
      addRailing(front, [saloon[1], length * 0.9], 1.05, v * 0.7, PAINT.white, 1);
    }
  }

  /** Build the old barge: a dark hull, a khaki tent amidships and a varnished wheelhouse towards its bow. */
  function addBarge(barge) {
    const front = addHull(barge, { hull: PAINT.charcoal, deck: PAINT.wood, free: 0.95 });
    const { length, half } = barge;
    const [u0, u1] = [length * 0.14, length * 0.56];
    const wide = half * 0.8;
    const at = (u, y, v) => front.at(u, y, v);
    for (const side of [-1, 1]) {
      const slope = [
        at(u0, 1.5, side * wide),
        at(u1, 1.5, side * wide),
        at(u1, 2.5, 0),
        at(u0, 2.5, 0),
      ];
      addFace(side < 0 ? slope : slope.slice().reverse(), PAINT.khaki);
    }
    addBlock(front, [u0, u1], [0.9, 1.5], [-wide, wide], PAINT.khaki);
    for (const u of [u0, u1]) {
      const end = [at(u, 1.5, -wide), at(u, 1.5, wide), at(u, 2.5, 0)];
      addTriangle(...(u === u0 ? end.slice().reverse() : end), PAINT.khaki);
    }
    const house = [length * 0.6, length * 0.82];
    addBlock(front, house, [0.9, 1.9], [-half * 0.6, half * 0.6], PAINT.varnish);
    addBlock(front, house, [1.9, 2.6], [-half * 0.58, half * 0.58], PAINT.glass);
    for (let i = 0; i <= 3; i++) {
      const u = house[0] + ((house[1] - house[0]) * i) / 3;
      for (const v of [-half * 0.58, half * 0.58])
        addBlock(front, [u - 0.07, u + 0.07], [1.9, 2.6], [v - 0.07, v + 0.07], PAINT.varnish);
    }
    addBlock(
      front,
      [house[0] - 0.25, house[1] + 0.25],
      [2.6, 2.75],
      [-half * 0.68, half * 0.68],
      PAINT.cream,
    );
  }

  /**
   * Build the trip boat: a blue hull, a varnished well open under a white canopy aft, a white saloon of wide windows forward of it,
   * and a spar lying over all.
   */
  function addTripBoat(boat) {
    const front = addHull(boat, { hull: PAINT.blue, deck: PAINT.wood, free: 1.15 });
    const { length, half } = boat;
    const wide = half * 0.76;
    const post = (u, v, [low, high], color, size = 0.04) =>
      addBlock(front, [u - size, u + size], [low, high], [v - size, v + size], color);
    for (const side of [-1, 1])
      addBlock(
        front,
        [length * 0.05, length * 0.8],
        [0.95, 1.07],
        [side * half * 0.98 - 0.05, side * half * 0.98 + 0.05],
        PAINT.white,
      );
    const well = [length * 0.08, length * 0.42];
    for (const v of [-wide, wide]) {
      addBlock(front, well, [1.1, 1.75], [v - 0.06, v + 0.06], PAINT.varnish);
      for (let i = 0; i <= 4; i++)
        post(well[0] + ((well[1] - well[0]) * i) / 4, v, [1.75, 2.9], PAINT.white);
      addRailing(front, [length * 0.02, well[0]], 1.1, v, PAINT.white, 0.8);
    }
    addBlock(
      front,
      [length * 0.06, length * 0.44],
      [2.9, 3.02],
      [-wide - 0.2, wide + 0.2],
      PAINT.white,
    );
    const saloon = [length * 0.42, length * 0.74];
    addBlock(front, saloon, [1.1, 1.8], [-wide, wide], PAINT.white);
    addBlock(front, saloon, [1.8, 2.65], [-wide + 0.06, wide - 0.06], PAINT.glass);
    for (let i = 0; i <= 3; i++)
      for (const v of [-wide + 0.05, wide - 0.05])
        post(saloon[0] + ((saloon[1] - saloon[0]) * i) / 3, v, [1.8, 2.65], PAINT.white, 0.09);
    addBlock(front, saloon, [2.65, 2.82], [-wide - 0.1, wide + 0.1], PAINT.white, PAINT.roofGrey);
    addBlock(
      front,
      [length * 0.76, length * 0.86],
      [1.1, 1.6],
      [-wide * 0.5, wide * 0.5],
      PAINT.white,
    );
    addBlock(front, [length * 0.15, length * 0.9], [3.35, 3.55], [-0.1, 0.1], PAINT.varnish);
    for (const u of [length * 0.2, length * 0.7]) post(u, 0, [2.8, 3.4], PAINT.varnish, 0.06);
  }

  /** Build a low tug: a long hull with a black fender strake, a two-tier wheelhouse forward of the middle, a mast and a towing post. */
  function addTug(tug) {
    const front = addHull(tug, { hull: tug.hull, deck: PAINT.charcoal, free: 0.75 });
    const { length, half } = tug;
    for (const side of [-1, 1])
      addBlock(
        front,
        [length * 0.1, length * 0.82],
        [0.42, 0.56],
        [side * half - 0.07, side * half + 0.07],
        PAINT.pileBlack,
      );
    const house = [length * 0.52, length * 0.74];
    addBlock(front, house, [0.65, 1.7], [-half * 0.6, half * 0.6], tug.house);
    const top = [length * 0.57, length * 0.71];
    addBlock(front, top, [1.7, 2.45], [-half * 0.45, half * 0.45], PAINT.glass);
    for (const u of top)
      for (const v of [-half * 0.45, half * 0.45])
        addBlock(front, [u - 0.06, u + 0.06], [1.7, 2.45], [v - 0.06, v + 0.06], tug.house);
    addBlock(front, top, [2.45, 2.62], [-half * 0.52, half * 0.52], tug.house);
    addBlock(
      front,
      [length * 0.64 - 0.04, length * 0.64 + 0.04],
      [2.6, 4.4],
      [-0.04, 0.04],
      PAINT.iron,
    );
    addBlock(front, [length * 0.43, length * 0.49], [0.65, 1.9], [-0.25, 0.25], PAINT.pileBlack);
    addBlock(
      front,
      [length * 0.2, length * 0.24],
      [0.65, 1.35],
      [-half * 0.5, half * 0.5],
      PAINT.iron,
    );
    addRailing(front, [length * 0.76, length * 0.94], 0.65, 0, PAINT.white, 0.7);
  }

  /** Build the flat black pontoon barge: a low hull with a coaming, bollards and a coil of gear. */
  function addPontoonBarge(barge) {
    const front = addHull(barge, { hull: PAINT.pileBlack, deck: PAINT.charcoal, free: 0.7 });
    const { length, half } = barge;
    addBlock(
      front,
      [length * 0.2, length * 0.55],
      [0.6, 0.95],
      [-half * 0.6, half * 0.6],
      PAINT.iron,
    );
    addBlock(front, [length * 0.6, length * 0.7], [0.6, 1.05], [-0.4, 0.4], PAINT.rust);
    for (const u of [length * 0.08, length * 0.76])
      for (const v of [-half * 0.55, half * 0.55])
        addBlock(front, [u - 0.1, u + 0.1], [0.6, 1.05], [v - 0.1, v + 0.1], PAINT.lead);
  }

  /** Stand a mooring pile and run its ropes to the deck ends of the boats made fast to it. */
  function addRopedPile({ x, z, height, ropes }) {
    addMooringPile(x, z, height, false);
    for (const [endX, endZ] of ropes)
      parts.push({
        geometry: rodBetween([x, TIDAL + 1.6, z], [endX, TIDAL + 0.8, endZ], 0.035, 4),
        color: PAINT.khaki,
      });
  }

  /** A hire skiff's cross-sections from stern to bow: [share of its length, share of its half beam, gunwale, keel]. */
  const SKIFF_LINES = [
    [0, 0.56, 0.58, 0.14],
    [0.12, 0.83, 0.5, 0.03],
    [0.3, 0.98, 0.44, 0],
    [0.52, 1, 0.43, 0],
    [0.7, 0.87, 0.46, 0],
    [0.85, 0.58, 0.53, 0.04],
    [0.95, 0.26, 0.61, 0.12],
    [1, 0.03, 0.67, 0.2],
  ];
  /** Height of a skiff's floorboards above her keel, which keeps them clear of the river. */
  const SKIFF_FLOOR = 0.2;

  /** Plank a skiff's hull inside and out from one cross-section to the next, with a rail on top and floorboards in the bottom. */
  function addSkiffPlanks(front, from, to, paint) {
    for (const side of [-1, 1]) {
      /** Face a plank out from the boat's side, or in to it, between two [half beam, height] edges at each cross-section. */
      const plank = (low, high, color, isInside = false) => {
        const corners = [
          front.at(from.u, low(from)[1], side * low(from)[0]),
          front.at(to.u, low(to)[1], side * low(to)[0]),
          front.at(to.u, high(to)[1], side * high(to)[0]),
          front.at(from.u, high(from)[1], side * high(from)[0]),
        ];
        addFace(side > 0 === isInside ? corners : corners.reverse(), color);
      };
      const keel = ({ wide, rise }) => [wide * 0.6, rise];
      const bilge = ({ wide, sheer, rise }) => [wide * 0.92, rise + (sheer - rise) * 0.45];
      const strake = ({ wide, sheer }) => [wide * 0.98, sheer - 0.11];
      const gunwale = ({ wide, sheer }) => [wide, sheer];
      const rail = ({ wide, sheer }) => [Math.max(0, wide - 0.07), sheer];
      const floor = ({ wide, rise }) => [wide * 0.74, Math.max(SKIFF_FLOOR, rise)];
      plank(keel, bilge, 0x70451f);
      plank(bilge, strake, 0x9a6530);
      plank(strake, gunwale, paint);
      plank(floor, rail, 0x8d5c2c, true);
      addFace(
        [
          front.at(from.u, from.sheer, side * rail(from)[0]),
          front.at(to.u, to.sheer, side * rail(to)[0]),
          front.at(to.u, to.sheer, side * to.wide),
          front.at(from.u, from.sheer, side * from.wide),
        ][side > 0 ? "slice" : "reverse"](),
        0xc89a5b,
      );
      const boards = [from, to].map((section) => [section.u, ...floor(section)]);
      const [[u0, w0, y0], [u1, w1, y1]] = boards;
      addUpward(front.at(u0, y0, 0), front.at(u1, y1, 0), front.at(u1, y1, side * w1), 0xb08050);
      addUpward(
        front.at(u0, y0, 0),
        front.at(u1, y1, side * w1),
        front.at(u0, y0, side * w0),
        0xb08050,
      );
    }
  }

  /** Fit a skiff out with her thwarts, the sitter's back board, rowlocks and a pair of oars laid along the seats. */
  function addSkiffFittings(front, length, half) {
    const across = (share, spread, heights, color, breadth = 0.24) =>
      addBlock(
        front,
        [share * length, share * length + breadth],
        heights,
        [-half * spread, half * spread],
        color,
      );
    across(0.15, 0.76, [0.31, 0.37], PAINT.varnish, 0.5);
    for (const share of [0.42, 0.62]) across(share, 0.86, [0.32, 0.37], 0xd9bd8c);
    const u = 0.13 * length;
    const back = [
      [-0.5, 0.36],
      [0.5, 0.36],
      [0.55, 0.74],
      [0.3, 0.86],
      [-0.3, 0.86],
      [-0.55, 0.74],
    ].map(([v, y]) => front.at(u, y, v * half));
    addFace(back, PAINT.varnish);
    addFace(back.toReversed(), PAINT.varnish);
    for (const side of [-1, 1]) {
      for (const share of [0.37, 0.57])
        addBlock(
          front,
          [share * length, share * length + 0.09],
          [0.42, 0.55],
          [side * half * 0.97 - 0.035, side * half * 0.97 + 0.035],
          PAINT.iron,
        );
      const v = side * half * 0.36;
      addBlock(
        front,
        [0.24 * length, 0.72 * length],
        [0.375, 0.415],
        [v - 0.03, v + 0.03],
        0xe2c794,
      );
      addBlock(front, [0.72 * length, 0.84 * length], [0.38, 0.4], [v - 0.08, v + 0.08], 0xe2c794);
    }
  }

  /** Build a hire skiff: an open varnished boat, pointed at the bow, with a narrow stern and a coloured top plank. */
  function addSkiff({ x, z, angle, length, half, paint = 0x5d3517, keel = TIDAL - 0.1 }) {
    const [dx, dz] = [Math.sin(angle), Math.cos(angle)];
    const front = frontBetween(
      [x - (dx * length) / 2, z - (dz * length) / 2],
      [x + (dx * length) / 2, z + (dz * length) / 2],
      keel,
    );
    const sections = SKIFF_LINES.map(([share, wide, sheer, rise]) => ({
      u: share * length,
      wide: wide * half,
      sheer,
      rise,
    }));
    sections.slice(1).forEach((to, i) => addSkiffPlanks(front, sections[i], to, paint));
    const [{ wide, sheer, rise }] = sections;
    const transom = [
      [-wide * 0.6, rise],
      [wide * 0.6, rise],
      [wide, sheer],
      [-wide, sheer],
    ].map(([v, y]) => front.at(0, y, v));
    addFace(transom, 0x70451f);
    addFace(transom.toReversed(), 0x8d5c2c);
    addSkiffFittings(front, length, half);
  }

  /** Box-built parts that are not faces, filled while listParts runs. */
  let parts = [];

  /**
   * Build one of the canoe club's low pontoons of plastic blocks, with racing kayaks on it.
   * @param {{line: number[][], halfWidth: number}} stage Its two ends, the upstream one first, and half its width.
   * @param {Array<Array<number>>} kayaks Each by metres along and across the pontoon, its skew and its livery.
   * @returns {object} The front that its blocks are laid out on, v being towards the bank.
   */
  function addBlockPontoon({ line: [from, to], halfWidth }, kayaks) {
    const front = frontBetween(to, from, TIDAL);
    const top = CLUB_DECK;
    addBlock(front, [0, front.length], [-0.1, top], [-halfWidth, halfWidth], PAINT.float);
    for (let u = 1; u < front.length; u += 1)
      addSlope(
        front,
        [u - 0.03, top + 0.005],
        [u + 0.03, top + 0.005],
        [-halfWidth, halfWidth],
        PAINT.lead,
      );
    for (const v of [-halfWidth / 3, halfWidth / 3])
      addSlope(
        front,
        [0, top + 0.01],
        [front.length, top + 0.01],
        [v - 0.03, v + 0.03],
        PAINT.lead,
      );
    for (const [u, v, angle, livery] of kayaks) {
      const [x, y, z] = front.at(u, top + 0.02, v);
      parts.push(...racingKayaks.parts({ x, y, z, angle: front.angle + angle, livery }));
    }
    return front;
  }

  /** Build the canoe club's two pontoons with their racing kayaks, and the ramp down to the upstream one. */
  function addClubStages() {
    const { canoeClub, canoeClubBeyond } = moorings.stages;
    const front = addBlockPontoon(canoeClub, [
      [4, -0.4, 0.03, "red"],
      [5.5, 0.5, -0.02, "yellow"],
      [15.5, -0.5, 0.05, "black"],
      [17, 0.3, 0, "blue"],
    ]);
    addClubRamp(front, canoeClub.halfWidth, CLUB_DECK);
    addBlockPontoon(canoeClubBeyond, [
      [5, -0.3, 0.1, "black"],
      [9, 0.4, -0.12, "yellow"],
    ]);
  }

  /** Slope a concrete ramp with a dark gangway from the top of the bank down to the club's pontoon. */
  function addClubRamp(front, halfWidth, top) {
    const u = front.length * 0.5;
    const [foot, head] = [halfWidth - 0.1, halfWidth + 4.4];
    const rise = GROUND - TIDAL + 0.06;
    const corner = (across, y, v) => front.at(u + across, y, v);
    addFace(
      [
        corner(-1.5, top + 0.03, foot),
        corner(1.5, top + 0.03, foot),
        corner(1.5, rise, head),
        corner(-1.5, rise, head),
      ],
      PAINT.concrete,
    );
    for (const side of [-1.5, 1.5]) {
      const skirt = [
        corner(side, top - 0.3, foot),
        corner(side, top + 0.03, foot),
        corner(side, rise, head),
        corner(side, rise - 0.6, head),
      ];
      addFace(skirt, PAINT.charcoal);
      addFace([...skirt].reverse(), PAINT.charcoal);
    }
    for (let share = 0.15; share < 1; share += 0.14) {
      const v = foot + (head - foot) * share;
      const y = top + 0.05 + (rise - top - 0.03) * share;
      addFace(
        [
          corner(-1.45, y, v),
          corner(1.45, y, v),
          corner(1.45, y + 0.03, v + 0.07),
          corner(-1.45, y + 0.03, v + 0.07),
        ],
        PAINT.charcoal,
      );
    }
  }

  /** Build the inflatable and the two racing doubles lying off the club's pontoon. */
  function addClubCraft() {
    const front = frontBetween(...moorings.stages.canoeClub.line.slice().reverse(), TIDAL);
    const place = (u, v, length, half) => {
      const [x, , z] = front.at(u, 0, v);
      return { x, z, angle: front.angle, length, half };
    };
    const rib = place(3.5, -2.7, 4.2, 0.9);
    addHull(rib, { hull: PAINT.lead, deck: PAINT.iron, free: 0.5 });
    const [x, , z] = front.at(1.3, 0, -2.7);
    parts.push({
      geometry: boxAt(0.35, 0.6, 0.35, x, TIDAL + 0.6, z, front.angle),
      color: PAINT.iron,
    });
    moorings.clubKayaks.forEach(({ x, z, angle, length }, i) =>
      parts.push(
        ...racingKayaks.parts({
          x,
          y: TIDAL - 0.02,
          z,
          angle,
          length,
          livery: ["red", "yellow"][i],
        }),
      ),
    );
  }

  /** Build a pontoon at the river's level, with piles. */
  function addStage({ line, halfWidth }) {
    parts.push(
      ...pontoons.pontoonParts({ line, halfWidth }, 0.6),
      ...pontoons.pilesFor(line, halfWidth),
    );
  }

  /** Stand a tall mooring pile in the river: banded black and white at its head if marked, else weathered timber. */
  function addMooringPile(x, z, height, isBanded) {
    const rod = (from, to, color, radius = 0.16) =>
      parts.push({ geometry: rodBetween([x, from, z], [x, to, z], radius, 8), color });
    if (!isBanded) {
      rod(-2, height, PAINT.pileTimber, 0.19);
      return;
    }
    const band = 0.35;
    const bands = 5;
    rod(-2, height - bands * band, PAINT.pileBlack);
    for (let i = 0; i < bands; i++) {
      const top = height - i * band;
      rod(top - band, top, i % 2 ? PAINT.pileWhite : PAINT.pileBlack);
    }
  }

  /** Add a slatted metal bench on the platform, its back towards the river. */
  function addBench(front, u, v) {
    addBlock(front, [u, u + 1.8], [0.42, 0.5], [v - 0.25, v + 0.25], PAINT.benchBlue);
    addBlock(front, [u, u + 1.8], [0.55, 0.95], [v + 0.2, v + 0.27], PAINT.benchBlue);
    for (const leg of [u + 0.1, u + 1.64])
      addBlock(front, [leg, leg + 0.06], [0, 0.42], [v - 0.2, v + 0.2], PAINT.benchBlue);
  }

  /**
   * Build the platform at the height of the towpath, with its rails and benches, and on it the Boat Trips ticket hut with its
   * overhanging roof, the red post beside it and a board out by the path.
   */
  function addTicketOffice(line) {
    const { from, to, river, bank } = moorings.platform;
    const front = frontBetween(line[0], line[1]);
    const [riverside, pathside] = [-river, -bank];
    addBlock(front, [from, to], [-0.3, 0.05], [pathside, riverside], PAINT.concrete);
    for (const u of [from + 0.3, to - 0.3])
      addBlock(
        front,
        [u - 0.15, u + 0.15],
        [-4, -0.3],
        [riverside - 0.45, riverside - 0.15],
        PAINT.pileBlack,
      );
    addRailing(front, [from, to], 0.05, riverside - 0.08, PAINT.iron, 1.25);
    for (const u of [from + 0.05, to - 0.05]) {
      const side = frontBetween(
        flat(front.at(u, 0, riverside)),
        flat(front.at(u, 0, pathside + 0.6)),
      );
      if (u > (from + to) / 2) addRailing(side, [0, side.length], 0.05, 0, PAINT.iron, 1.25);
    }
    addBench(front, from + 0.6, riverside - 0.55);
    addBench(front, from + 2.8, riverside - 0.55);

    const hut = [from + 5.2, from + 8.4];
    const [face, back] = [-2.2, -0.2];
    addBlock(front, hut, [0.05, 2.55], [face, back], PAINT.hutGreen);
    addBlock(
      front,
      [hut[0] - 0.35, hut[1] + 0.35],
      [2.55, 2.72],
      [face - 0.4, back + 0.3],
      PAINT.charcoal,
    );
    addRect(front, [hut[0] + 2.2, hut[0] + 3], [0.05, 2], face - 0.01, PAINT.pileBlack);
    addRect(front, [hut[0] + 0.2, hut[0] + 1.95], [0.85, 1.75], face - 0.01, PAINT.white);
    addRect(front, [hut[0] + 0.3, hut[0] + 1.85], [0.95, 1.35], face - 0.02, PAINT.benchBlue);
    addBlock(front, [hut[0] - 0.75, hut[0] - 0.55], [0, 3.4], [face, face + 0.2], PAINT.rust);
    addBlock(front, [hut[0] - 0.75, hut[0]], [3.15, 3.35], [face, face + 0.2], PAINT.rust);
    addBlock(
      front,
      [from + 3.6, from + 4.4],
      [0.05, 1.1],
      [pathside + 0.3, pathside + 0.4],
      PAINT.white,
    );
  }

  /** Sling a steel gangway from the upstream end of the platform down to the pontoon. */
  function addPlatformGangway(line) {
    const front = frontBetween(line[0], line[1], TIDAL);
    const { from } = moorings.platform;
    parts.push(
      ...util.gangwayParts(front.at(from, GROUND + 0.05, 0), front.at(from - 7, DECK + 0.08, 0), {
        width: 1.3,
        railColor: 0x8d9290,
      }),
    );
  }

  /** Height of the timber pier's deck above the river. */
  const PIER_DECK = 1.3;

  /** Build the timber pier: a boarded deck on dark piles, railed with white-capped posts, its taller ones along the river. */
  function addTimberPier(line, halfWidth, from) {
    const front = frontBetween(line[0], line[1], TIDAL);
    const to = front.length;
    addBlock(
      front,
      [from, to],
      [PIER_DECK - 0.25, PIER_DECK],
      [-halfWidth, halfWidth],
      PAINT.pierTimber,
      PAINT.pierBoards,
    );
    for (const v of [-halfWidth + 0.15, halfWidth - 0.15])
      addBlock(front, [from, to], [0.35, 0.55], [v - 0.08, v + 0.08], PAINT.pierTimber);
    const bays = Math.round((to - from) / 2.6);
    for (let i = 0; i <= bays; i++) {
      const u = from + 0.15 + ((to - from - 0.3) * i) / bays;
      for (const side of [-1, 1]) {
        const v = side * (halfWidth - 0.1);
        const height = side > 0 && i % 2 === 0 ? PIER_DECK + 2 : PIER_DECK + 1.1;
        addBlock(front, [u - 0.11, u + 0.11], [-2, height], [v - 0.11, v + 0.11], PAINT.pierTimber);
        addBlock(
          front,
          [u - 0.13, u + 0.13],
          [height, height + 0.2],
          [v - 0.13, v + 0.13],
          PAINT.pileWhite,
        );
      }
    }
    for (const v of [-halfWidth + 0.1, halfWidth - 0.1])
      addRailing(front, [from, to], PIER_DECK, v, PAINT.pierTimber, 2.6);
  }

  /** Sling a gangway from the pier to the bank, and another down to the pontoon beside it. */
  function addPierGangways(line, from, landing) {
    const front = frontBetween(line[0], line[1], TIDAL);
    for (const [start, end] of [
      [front.at(landing, PIER_DECK + 0.05, -1.7), front.at(landing, GROUND + 0.08, -5.5)],
      [front.at(from, PIER_DECK + 0.05, 0), front.at(from - 3, DECK + 0.08, 0)],
    ])
      parts.push(...util.gangwayParts(start, end, { width: 1.2, railColor: 0x8d9290 }));
  }

  /** Float an orange mooring buoy at a map point. */
  function addBuoy([x, z]) {
    parts.push({
      geometry: new THREE.SphereGeometry(0.42, 10, 8).translate(x, TIDAL + 0.22, z),
      color: PAINT.buoy,
    });
  }

  /** Build the landing stage with its rails, ticket office, gangways and mooring piles, and the boat pier with its own. */
  function addPublicStages() {
    const { landing, hire } = moorings.stages;
    const { pierFrom, lowerGangway } = moorings;
    const whole = util.frameBetween(...landing.line);
    const [endX, , endZ] = whole.at(0, 0, pierFrom);
    const pontoon = { line: [landing.line[0], [endX, endZ]], halfWidth: landing.halfWidth };
    addStage(pontoon);
    addStage(hire);
    const front = frontBetween(pontoon.line[1], pontoon.line[0], TIDAL);
    addRailing(front, [0.5, front.length - 1], DECK, 1.75, PAINT.iron, 2.4);
    addTimberPier(landing.line, landing.halfWidth, pierFrom);
    addPierGangways(landing.line, pierFrom, lowerGangway);
    addTicketOffice(landing.line);
    addPlatformGangway(landing.line);
    const downstream = frontBetween(landing.line[0], landing.line[1], TIDAL);
    for (const [along, isBanded] of [
      [2, true],
      [26, true],
      [30, false],
      [50, false],
    ]) {
      const [x, , z] = downstream.at(along, 0, landing.halfWidth + 0.2);
      addMooringPile(x, z, isBanded ? 5 : 4, isBanded);
    }
    parts.push(...pontoons.gangwayToBank([995.3, -2992.8], [1001, -2988]));
    const pier = outlineFromPiers(1163.4);
    if (pier) addMappedPier(pier);
  }

  /** Find the small mapped pier by the boathouses, which starts at a known x. */
  const outlineFromPiers = (startX) =>
    WeirPool.REACH_DATA?.richmond?.piers.map(toPoints).find(([[x]]) => Math.abs(x - startX) < 0.5);

  /** Deck over the pier off the Lansdowne Boat House as it is mapped, on floats, with a railed gangway to the bank. */
  function addMappedPier(points) {
    const outline = points.slice(0, -1);
    const at = ([x, z], y) => [x, TIDAL + y, z];
    const plan = outline.map(([x, z]) => new THREE.Vector2(x, z));
    for (const face of THREE.ShapeUtils.triangulateShape(plan, []))
      addUpward(...face.map((i) => at(outline[i], DECK)), pontoons.FLOAT_COLORS.boards);
    for (const front of wallsOf(outline, TIDAL))
      addRect(front, [0, front.length], [-0.1, DECK], 0, pontoons.FLOAT_COLORS.float);
    parts.push(...pontoons.gangwayToBank([1167.8, -2661.2], [1173.8, -2658.3]));
  }

  /** Stand black lamp posts along the towpath. */
  function addLampPosts() {
    const places = [
      [1183.2, -2630],
      [1175.4, -2654],
      [1167, -2680.5],
      [1157, -2704],
      [1144, -2735],
      [1115.9, -2820.5],
    ];
    for (const [x, z] of places) {
      const front = frontBetween([x, z], [x + 0.37, z + 0.93]);
      addRect(front, [-0.07, 0.07], [0, 3.4], 0, PAINT.iron);
      addBlock(front, [-0.2, 0.2], [3.4, 3.85], [-0.2, 0.2], PAINT.cream, PAINT.iron);
      addBlock(front, [-0.28, 0.28], [3.85, 3.98], [-0.28, 0.28], PAINT.iron);
    }
  }

  /** Photographic estimates in the bridge frame, bounded by the two mapped shoreline segments. */
  const bridge = WeirPool.RICHMOND_BRIDGE;
  const steps = frontBetween(bridge.at(121.89, 24.43), bridge.at(118.32, 62.34), TIDAL);
  const flightDepth = 5.6;

  /** Leave a small overlap under the surrounding ground at each end of the cut. */
  function footprint(front, from, to, near, far) {
    return [
      [from, near],
      [to, near],
      [to, far],
      [from, far],
    ].map(([u, v]) => {
      const [x, , z] = front.at(u, 0, v);
      return [x, z];
    });
  }

  const groundCuts = [
    footprint(steps, 0, steps.length, -0.5, flightDepth),
    WeirPool.richmondDrawDock.footprint,
  ];

  /** Broad landing steps with staggered paving joints and a wet lower course. */
  function addLandingSteps() {
    const count = 13;
    const rise = (GROUND + 0.025 - TIDAL) / count;
    const going = flightDepth / count;
    for (let i = 0; i < count; i++) {
      const top = (i + 1) * rise;
      const v = i * going;
      const face = i < 3 ? 0x575746 : 0x887e69;
      const tread = i < 3 ? 0x777563 : i % 2 ? 0xbab09b : 0xb4aa94;
      addBlock(
        steps,
        [-0.16, steps.length + 0.16],
        [i ? top - rise : -1, top],
        [v, v + going + (i === count - 1 ? 0.25 : 0)],
        face,
        tread,
      );
      for (let u = 1 + (i % 2); u < steps.length; u += 2.4)
        addRect(steps, [u, u + 0.025], [top - rise, top], v - 0.005, 0x605c51);
    }
    for (const u of [0, steps.length])
      addBlock(steps, [u - 0.2, u + 0.2], [-1, GROUND], [0, flightDepth], 0x847967);
  }

  /** Café benches under the trees, leaving the landing of the river walkway and towpath open. */
  function addBridgeCafe() {
    const front = frontBetween(bridge.at(122, 9), bridge.at(122, 24));
    const tables = [
      [1.8, 8.2],
      [5, 9],
      [8.5, 8],
      [12, 9],
      [10.3, 2],
      [13.5, 2.4],
    ];
    const shirts = [0x9b4834, 0x345774, 0xe4dac7, 0x426854, 0xd19349];
    tables.forEach(([u, v], i) => {
      addTable(front, [u, v], PAINT.beerTable);
      if (i === 1 || i === 3) addParasol(front, [u, v], [0x76362d, 0x913e32]);
      for (const side of [-1, 1]) {
        if (side === 1 && i === 4) continue;
        const seat = v + side * 0.73;
        const x = u + (i % 2 ? 0.46 : -0.4) * side;
        const shirt = shirts[(i + 1 + side) % shirts.length];
        addBlock(front, [x - 0.2, x + 0.2], [0.46, 1.04], [seat - 0.14, seat + 0.14], shirt);
        addBlock(
          front,
          [x - 0.12, x + 0.12],
          [1.04, 1.31],
          [seat - 0.12, seat + 0.12],
          i % 3 ? 0xc79069 : 0x86583e,
          PAINT.charcoal,
        );
        for (const leg of [x - 0.1, x + 0.1]) {
          const knee = seat - 0.3 * side;
          addBlock(
            front,
            [leg - 0.07, leg + 0.07],
            [0.46, 0.56],
            [Math.min(knee, seat), Math.max(knee, seat)],
            PAINT.charcoal,
          );
          const shoulder = x + (leg - x) * 2.1;
          parts.push({
            geometry: rodBetween(
              front.at(shoulder, 0.96, seat),
              front.at(shoulder, 0.83, v + side * 0.32),
              0.065,
              5,
            ),
            color: shirt,
          });
          addBlock(
            front,
            [leg - 0.07, leg + 0.07],
            [0, 0.5],
            [knee - 0.08, knee + 0.08],
            PAINT.charcoal,
          );
        }
        addBlock(
          front,
          [x, x + 0.09],
          [0.8, 0.94],
          [v + side * 0.2, v + side * 0.2 + 0.09],
          PAINT.cream,
        );
      }
    });
    addPlanter(front, [0, 6], 10.8);
    addPlanter(front, [8, 14], 10.8);
    for (const u of [0.5, 14.5])
      addBlock(front, [u - 0.3, u + 0.3], [0, 1], [6.2, 6.8], 0x304336, PAINT.iron);
  }

  /** Turn the faces gathered so far into parts. */
  function takeFaces() {
    const made = [...batches].map(([color, positions]) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geometry.computeVertexNormals();
      return { geometry, color };
    });
    batches = new Map();
    return made;
  }

  /**
   * List everything built here that is not a painted sign.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts ready to merge.
   */
  function listParts() {
    batches = new Map();
    parts = [];
    addBoathouseRow();
    addRoadHouses();
    addGabledBrickHouse();
    addGardensBlock();
    addSteins();
    addGaucho();
    addGauchoTerrace();
    parts.push(...WeirPool.richmondDrawDock.listParts());
    addLandingSteps();
    addBridgeCafe();
    addClubStages();
    addClubCraft();
    addPublicStages();
    addLampPosts();
    moorings.launches.forEach(addLaunch);
    moorings.barges.forEach(addBarge);
    moorings.tripBoats.forEach(addTripBoat);
    moorings.pontoonBarges.forEach(addPontoonBarge);
    moorings.piles.forEach(addRopedPile);
    moorings.tugs.forEach(addTug);
    const paints = [
      0x2f6ea8, 0x8a4f28, 0x8a4f28, 0xa5352c, 0x9a6232, 0xe8e2d0, 0x2f6ea8, 0x8a4f28, 0xd8b040,
    ];
    moorings.skiffs.forEach((skiff, i) =>
      addSkiff(skiff.z < -3020 ? { ...skiff, paint: paints[i % paints.length] } : skiff),
    );
    moorings.buoys.forEach(addBuoy);
    return [...takeFaces(), ...parts];
  }

  /** The signs, each by its words, colours and height on the canvas. */
  const SIGNS = [
    { words: "STEIN'S", board: "#d8d4c8", ink: "#3f4a55" },
    { words: "GAUCHO", board: "#2f3032", ink: "#e8e6df" },
    { words: "RICHMOND CANOE CLUB", board: "#eeeee6", ink: "#8c1f1f" },
    { words: "BOAT TRIPS", board: "#1d4f9e", ink: "#f4f4ee" },
  ];

  /** Rows on the signs' canvas, whose height has to divide a layer of src/layered-scenery.js. */
  const SIGN_ROWS = 4;

  /** Paint the three names on one canvas and hang each where it belongs. */
  function buildSigns() {
    const [width, row] = [512, 64];
    const map = canvasTexture(width, row * SIGN_ROWS, (context) => {
      context.textAlign = "center";
      context.textBaseline = "middle";
      SIGNS.forEach(({ words, board, ink }, i) => {
        context.fillStyle = board;
        context.fillRect(0, i * row, width, row);
        context.fillStyle = ink;
        context.font = "bold 40px Georgia, serif";
        context.fillText(words, width / 2, (i + 0.5) * row, width - 16);
      });
    });
    const places = [
      {
        from: STEINS.from,
        to: STEINS.to,
        spot: [1.5 / Math.hypot(3.5, 7.9), STEINS.terrace + 0.31, -5.93],
        size: [1.7, 0.4],
      },
      { from: [1058.7, -2926.8], to: [1063.2, -2920], spot: [0.5, 2.82, -0.12], size: [3.2, 0.48] },
      { from: ROW_LINE[0], to: ROW_LINE[1], spot: [32.5 / 55.98, 3.15, -1.36], size: [4.2, 0.42] },
    ];
    const landing = util.frameBetween(...moorings.stages.landing.line);
    const hutFace = (along) => {
      const [x, , z] = landing.at(2.2, 0, moorings.platform.from + along);
      return [x, z];
    };
    places.push({
      from: hutFace(5.2),
      to: hutFace(8.4),
      spot: [0.5, 2.22, -0.03],
      size: [2.9, 0.48],
    });
    const geometries = places.map(({ from, to, spot: [share, y, v], size: [wide, high] }, i) => {
      const front = frontBetween(from, to);
      const geometry = new THREE.PlaneGeometry(wide, high);
      const { uv } = geometry.attributes;
      for (let k = 0; k < uv.count; k++) uv.setY(k, (SIGN_ROWS - 1 - i + uv.getY(k)) / SIGN_ROWS);
      return geometry
        .rotateY(front.angle - Math.PI / 2)
        .translate(...front.at(share * front.length, y, v));
    });
    const material = new THREE.MeshStandardMaterial({ map, roughness: 0.8 });
    return geometries.map((geometry) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = "richmond-boathouse-sign";
      return mesh;
    });
  }

  /** The ground that the boathouses and the upstream houses stand on, which have more than their mapped outlines. */
  const PLOTS = [
    [
      [1158, -2712],
      [1179, -2658],
      [1198, -2666],
      [1178, -2719],
    ],
    [
      [1180, -2662],
      [1190, -2616],
      [1208, -2620],
      [1202, -2666],
    ],
  ];

  /** All the ground taken up here, found when first asked for. */
  let taken;

  /** Tell whether a place is taken up by something built here, so that no plant of chance should grow there. */
  function isInTheWay({ x, z }) {
    taken ??= [...PLOTS, ...[...builtIds].map(outlineOf).filter(Boolean)];
    return (
      WeirPool.richmondWaterfront.isInTheWay({ x, z }) ||
      taken.some((outline) => pointInPolygon(x, z, outline))
    );
  }

  /** Build what has a material of its own: the painted signs, the paddlers and the textured buildings upstream. */
  const build = () => [
    ...buildSigns(),
    ...(globalThis.IS_REACH_WORKER
      ? []
      : [WeirPool.richmondCanoeClub.build({ deck: TIDAL + CLUB_DECK, frontBetween })]),
    WeirPool.richmondWaterfront.build(ROW_LINE),
  ];

  /** Build the animated canoe club paddlers on the main thread after Worker hydration. */
  const buildAnimatedActors = () => [
    WeirPool.richmondCanoeClub.build({ deck: TIDAL + CLUB_DECK, frontBetween }),
  ];

  /** Stand a skiff on a pair of timber trestles on the quay. */
  function addSkiffAshore(skiff) {
    const { x, z, angle, length, half } = skiff;
    const lift = 0.5;
    addSkiff({ ...skiff, keel: GROUND + lift });
    const [dx, dz] = [Math.sin(angle) / 2, Math.cos(angle) / 2];
    const front = frontBetween(
      [x - dx * length, z - dz * length],
      [x + dx * length, z + dz * length],
      GROUND,
    );
    for (const share of [0.27, 0.72]) {
      const u = share * length;
      const beam = [lift + 0.02, lift + 0.13];
      addBlock(front, [u - 0.06, u + 0.06], beam, [-half, half], PAINT.timber);
      for (const side of [-1, 1]) {
        const v = side * half * 0.8;
        addBlock(front, [u - 0.05, u + 0.05], [0, beam[0]], [v - 0.05, v + 0.05], PAINT.timber);
      }
    }
  }

  /** Gather the hire boats and buoys below the bridge separately for the next reach. */
  function riversideParts() {
    batches = new Map();
    parts = [];
    WeirPool.riversideMoorings.skiffs.forEach(addSkiff);
    WeirPool.riversideMoorings.skiffsAshore.forEach(addSkiffAshore);
    WeirPool.riversideMoorings.buoys.forEach(addBuoy);
    return [...takeFaces(), ...parts];
  }

  return {
    groundCuts,
    builtIds,
    isInTheWay,
    listParts,
    riversideParts,
    build,
    buildAnimatedActors,
  };
})();
