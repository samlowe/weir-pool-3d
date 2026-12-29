/*
 * The best-known houses along the top of Richmond Hill, from the red and white mansions at the north end to the tall white house at
 * the south: the long buff terrace, and the brown and red brick houses between with their loggia, bays and mansards. Only what shows
 * from the river across Petersham Meadows is made with care. After an aerial photograph; footprints are those of
 * src/map-data/richmond-hill.js, and the sizes of the parts are judged.
 */
WeirPool.richmondHillTerrace = (() => {
  const { richmondHill } = WeirPool;
  if (!WeirPool.RICHMOND_HILL_DATA) return undefined;
  const { addPatch, addBox, addDormer, addRoof, wallsAround, footingOf, terraceHouses } =
    richmondHill;

  const COLOR = {
    stucco: 0xeeebe1,
    trim: 0xe6e2d6,
    glass: 0x333d45,
    shade: 0x6d6257,
    slate: 0x50545e,
    lead: 0x8b8f94,
    pot: 0xb5714f,
    door: 0x2c3a40,
  };

  /**
   * How each house is built, by its id in OpenStreetMap, from north to south.
   * - front: the ends of its river front, where the mapped outline is too broken up to give one
   * - outline: its walls, where the mapped outline takes in something lower
   * - levels, storey: how many storeys and their height; stucco: how many of the lowest are white
   * - windows: how many across each storey; tall: the storey whose windows are tallest
   * - bands: whether pale courses run between storeys; balcony: the storey with a balcony along it
   * - bays: canted bays, as the shares of the front that their middles are at, with their width and storeys
   * - dormers: how many, or wideDormer: the share of the front that one long one takes up
   * - stacks: chimneys, as shares of the front; parties: how many houses share the front
   */
  const HOUSES = {
    477667828: {
      levels: 5,
      storey: 3,
      wall: 0x82443b,
      side: 0x6f5246,
      windows: 8,
      bands: 0.55,
      bays: { at: [0.13, 0.37, 0.63, 0.87], width: 3.6, levels: 4, wall: 0x884a40 },
      dormers: 8,
      stacks: [0.02, 0.5, 0.98],
      rise: 3,
    },
    477667827: {
      levels: 4,
      storey: 3.7,
      wall: 0xa08d6c,
      side: 0x655848,
      stucco: 1,
      windows: 22,
      tall: 1,
      bands: 0.35,
      balcony: 1,
      parties: 11,
      dormers: 22,
      stacks: [0.09, 0.27, 0.455, 0.636, 0.818, 0.985],
      rise: 2.8,
    },
    477667826: {
      levels: 3,
      storey: 3.7,
      wall: 0x80674f,
      windows: 4,
      loggia: 2,
      dormers: 3,
      stacks: [0.04, 0.96],
      rise: 3,
    },
    477667825: {
      front: [
        [1463.8, -2569.9],
        [1469.7, -2557.6],
      ],
      levels: 3,
      storey: 3.7,
      wall: 0x93795c,
      windows: 5,
      bands: 0.25,
      bays: { at: [0.24, 0.76], width: 4, levels: 3, wall: 0x9b8163, dome: true },
      wideDormer: 0.7,
      roof: 0x676b74,
      stacks: [0.97],
      rise: 3.6,
    },
    477667822: {
      outline: [
        [1470.4, -2557.9],
        [1473.5, -2546],
        [1494.3, -2554.4],
        [1489.7, -2565.3],
      ],
      levels: 4,
      storey: 3.1,
      wall: 0x76614e,
      stucco: 1,
      windows: 5,
      tall: 1,
      bays: { at: [0.75], width: 3.6, levels: 2, wall: COLOR.stucco },
      dormers: 4,
      stacks: [0.03, 0.97],
      rise: 2.8,
      garage: true,
    },
    477667823: {
      levels: 4,
      storey: 3,
      wall: 0x6e5b4b,
      stucco: 2,
      windows: 3,
      balcony: 2,
      dormers: 2,
      stacks: [0.95],
      rise: 2.8,
    },
    477667824: {
      levels: 4,
      storey: 3.1,
      wall: 0x7f6b59,
      stucco: 2,
      windows: 2,
      tall: 1,
      bays: { at: [0.5], width: 4, levels: 3, wall: COLOR.stucco },
      dormers: 2,
      stacks: [0.95],
      rise: 2.8,
    },
    477667820: {
      levels: 4,
      storey: 2.9,
      wall: 0x7a5344,
      windows: 3,
      stacks: [0.04],
      rise: 0.9,
    },
    477667821: {
      levels: 4,
      storey: 2.9,
      wall: 0x805848,
      windows: 3,
      stacks: [0.94],
      rise: 0.9,
    },
    477667818: {
      outline: [
        [1475.4, -2515.5],
        [1482.2, -2500.8],
        [1496.7, -2507.5],
        [1489.9, -2522.2],
      ],
      levels: 4,
      storey: 3.8,
      wall: COLOR.stucco,
      side: 0xf2f0ea,
      windows: 5,
      tall: 1,
      bands: 0.45,
      balcony: 1,
      dormers: 4,
      roof: 0x43464d,
      stacks: [0.03, 0.62, 0.8, 0.97],
      stackHeight: 3.4,
      stack: COLOR.stucco,
      rise: 2.8,
    },
    477667819: {
      levels: 3,
      storey: 3,
      wall: 0xb39a78,
      stucco: 1,
      windows: 4,
      dormers: 3,
      stacks: [0.05],
      rise: 2.4,
    },
    477667813: {
      levels: 3,
      storey: 3.5,
      wall: 0xe4dcc6,
      windows: 4,
      tall: 1,
      bands: 0.3,
      dormers: 3,
      stacks: [0.95],
      rise: 2.8,
    },
    477667814: {
      levels: 4,
      storey: 3.1,
      wall: 0x836a59,
      stucco: 1,
      windows: 3,
      balcony: 1,
      stacks: [0.05, 0.95],
      rise: 1.2,
    },
    477667815: {
      levels: 4,
      storey: 3.3,
      wall: COLOR.stucco,
      windows: 2,
      bays: { at: [0.5], width: 3.8, levels: 3, wall: COLOR.stucco },
      dormers: 2,
      stacks: [0.95],
      rise: 2.8,
    },
    477667816: {
      levels: 4,
      storey: 3,
      wall: 0x9a8769,
      stucco: 1,
      windows: 3,
      dormers: 2,
      stacks: [0.95],
      rise: 2.8,
    },
    477667817: {
      levels: 4,
      storey: 3.2,
      wall: 0xddd0b2,
      windows: 3,
      tall: 1,
      bands: 0.25,
      balcony: 1,
      dormers: 2,
      stacks: [0.95],
      rise: 2.6,
    },
  };

  /** Find the middle of an outline. */
  const middleOf = (outline) =>
    [0, 1].map((axis) => outline.reduce((sum, point) => sum + point[axis], 0) / outline.length);

  /** Find the wall of a house that looks most squarely over the most of the meadows, or make it from the ends given. */
  function frontOf(walls, outline, ends) {
    if (ends) return wallsAround([...ends, middleOf(outline)])[0];
    const breadth = (wall) => wall.length * wall.facing;
    return walls.reduce((best, wall) => (breadth(wall) > breadth(best) ? wall : best));
  }

  /** Lay a level slab out from a wall, with a face of some depth along its edge. */
  function addSlab(sheet, wall, [from, width], y, out, depth, color) {
    addPatch(sheet, wall, [from, y - depth, width, depth], color, out);
    sheet.face(
      [
        wall.at(from, y, 0),
        wall.at(from + width, y, 0),
        wall.at(from + width, y, out),
        wall.at(from, y, out),
      ],
      color,
    );
  }

  /** Add a window in a pale surround about a middle, given its sill, width and height. */
  function addSash(sheet, wall, middle, sill, [width, height], surround = COLOR.trim) {
    const [edge, out] = [0.2, 0.1];
    addPatch(
      sheet,
      wall,
      [middle - width / 2 - edge, sill - edge, width + edge * 2, height + edge * 2],
      surround,
      out,
    );
    addPatch(sheet, wall, [middle - width / 2, sill, width, height], COLOR.glass, out + 0.06);
  }

  /** Tell whether a place along the front at a storey is behind one of the house's bays. */
  const isBehindBay = ({ bays }, front, s, level) =>
    Boolean(bays) &&
    level < bays.levels &&
    bays.at.some((share) => Math.abs(share * front.length - s) < bays.width / 2 + 0.3);

  /** Set out the windows of the front storey by storey, with a door in each house at the ground. */
  function addFrontWindows(sheet, front, house, floor) {
    const { levels, storey, windows, tall, parties = 1 } = house;
    const pitch = front.length / windows;
    const perHouse = Math.round(windows / parties);
    for (let level = 0; level < levels; level++)
      for (let i = 0; i < windows; i++) {
        const s = (i + 0.5) * pitch;
        if (isBehindBay(house, front, s, level)) continue;
        const foot = floor + level * storey;
        if (level === 0 && i % perHouse === perHouse - 1) {
          addPatch(sheet, front, [s - 0.95, foot, 1.9, storey * 0.8], COLOR.trim, 0.3);
          addPatch(sheet, front, [s - 0.5, foot + 0.1, 1, storey * 0.65], COLOR.door, 0.36);
          continue;
        }
        const share = level === tall ? 0.68 : level === levels - 1 ? 0.42 : 0.52;
        const sill = foot + (level === tall ? 0.3 : 0.85);
        addSash(sheet, front, s, sill, [Math.min(1.25, pitch * 0.42), storey * share]);
      }
  }

  /** Stand a canted bay against the front, windows on its three faces, with a lead top or a small dome. */
  function addBay(sheet, front, middle, { width, levels, wall: color, dome }, { floor, storey }) {
    const [half, depth] = [width / 2, 1.3];
    const plan = [
      [-half, 0],
      [-half * 0.5, depth],
      [half * 0.5, depth],
      [half, 0],
    ].map(([aside, out]) => {
      const [x, , z] = front.at(middle + aside, 0, out);
      return [x, z];
    });
    const faces = wallsAround(plan).slice(0, 3);
    const top = floor + levels * storey;
    for (const face of faces) {
      addPatch(sheet, face, [0, floor - 1.5, face.length, top - floor + 1.5], color);
      for (let level = 0; level < levels; level++) {
        const foot = floor + level * storey;
        const size = [face.length - 0.75, storey * 0.58];
        addSash(sheet, face, face.length / 2, foot + 0.75, size, COLOR.stucco);
        addPatch(sheet, face, [0, foot + storey - 0.35, face.length, 0.35], COLOR.trim, 0.14);
      }
    }
    const peak = front.at(middle, top + (dome ? 1.5 : 0.5), dome ? 0.5 : 0);
    for (const { from, to } of faces)
      sheet.face([[from[0], top, from[1]], [to[0], top, to[1]], peak], COLOR.lead);
  }

  /** Put a white loggia of slender posts before the lowest storeys, the wall behind it in shade. */
  function addLoggia(sheet, front, levels, { floor, storey }) {
    const depth = 2.2;
    const posts = Math.round(front.length / 2.4);
    const angle = angleOf(front);
    for (let level = 0; level < levels; level++) {
      const foot = floor + level * storey;
      addPatch(sheet, front, [0.3, foot, front.length - 0.6, storey], COLOR.shade, 0.2);
      for (let i = 0; i < posts; i++)
        addSash(
          sheet,
          { ...front, at: (s, y, off = 0) => front.at(s, y, off + 0.2) },
          ((i + 0.5) * front.length) / posts,
          foot + 0.3,
          [1.2, storey * 0.62],
        );
      addSlab(sheet, front, [0, front.length], foot + storey, depth, 0.5, COLOR.stucco);
      addPatch(sheet, front, [0, foot - 0.1, front.length, 0.9], COLOR.stucco, depth);
      for (let i = 0; i <= posts; i++) {
        const [x, , z] = front.at((i * front.length) / posts, 0, depth - 0.15);
        addBox(sheet, [x, z], [0.32, 0.32], [foot, foot + storey], angle, COLOR.stucco);
      }
    }
    addPatch(sheet, front, [0, floor - 1.5, front.length, 1.5], COLOR.stucco, depth);
  }

  /** Find how far a wall is turned from the map's x axis. */
  const angleOf = ({ from, to }) => Math.atan2(to[1] - from[1], to[0] - from[0]);

  /** Stand one long flat-topped dormer, nearly all glass, in the slope over the front. */
  function addWideDormer(sheet, front, share, eaves) {
    const width = front.length * share;
    const from = (front.length - width) / 2;
    const [low, high, face, back] = [eaves + 0.5, eaves + 2.6, -0.3, -3.6];
    addPatch(sheet, front, [from, low, width, high - low], COLOR.trim, face);
    const panes = Math.round(width / 1.4);
    for (let i = 0; i < panes; i++)
      addPatch(
        sheet,
        front,
        [from + (i * width) / panes + 0.15, low + 0.3, width / panes - 0.3, 1.5],
        COLOR.glass,
        face + 0.06,
      );
    sheet.face(
      [
        front.at(from, high, face + 0.2),
        front.at(from + width, high, face + 0.2),
        front.at(from + width, high, back),
        front.at(from, high, back),
      ],
      COLOR.lead,
    );
    for (const s of [from, from + width])
      sheet.face(
        [front.at(s, low, face), front.at(s, high, face), front.at(s, high, back)],
        0x9a9c9e,
      );
  }

  /** Stand a broad chimney stack with a row of pots astride the roof. */
  function addStack(sheet, front, share, house, eaves) {
    const { rise, stackHeight = 1.9, stack = house.side ?? house.wall } = house;
    const angle = angleOf(front);
    const top = eaves + rise + stackHeight;
    /** Find the [x, z] of a place on the stack, so far back from the front. */
    const placeAt = (back) => {
      const [x, , z] = front.at(share * front.length, 0, -back);
      return [x, z];
    };
    addBox(sheet, placeAt(4.4), [1, 3], [eaves, top], angle, stack);
    addBox(sheet, placeAt(4.4), [1.3, 3.3], [top - 0.35, top], angle, COLOR.trim);
    for (const back of [3.4, 4.4, 5.4])
      addBox(sheet, placeAt(back), [0.4, 0.4], [top, top + 0.75], angle, COLOR.pot);
  }

  /** Dress the front of a house: its white lower storeys, courses, balcony, windows, bays and loggia. */
  function dressFront(sheet, front, house, { floor, base, eaves }) {
    const { levels, storey, stucco = 0, bands, balcony, bays, loggia, parties = 1 } = house;
    if (stucco)
      addPatch(
        sheet,
        front,
        [0, base, front.length, floor + stucco * storey - base],
        COLOR.stucco,
        0.06,
      );
    for (let i = 1; i < parties; i++)
      addPatch(
        sheet,
        front,
        [
          (i * front.length) / parties - 0.12,
          floor + stucco * storey,
          0.24,
          eaves - floor - stucco * storey,
        ],
        COLOR.shade,
        0.06,
      );
    if (bands)
      for (let level = 1; level < levels; level++)
        addPatch(
          sheet,
          front,
          [0, floor + level * storey - bands / 2, front.length, bands],
          COLOR.trim,
          0.14,
        );
    addFrontWindows(sheet, front, house, floor);
    if (balcony) {
      const y = floor + balcony * storey;
      addSlab(sheet, front, [0, front.length], y, 1, 0.3, COLOR.trim);
      addPatch(sheet, front, [0, y, front.length, 0.6], COLOR.trim, 0.95);
    }
    for (const share of bays?.at ?? [])
      addBay(sheet, front, share * front.length, bays, { floor, storey });
    if (loggia) addLoggia(sheet, front, loggia, { floor, storey });
  }

  /** Build the low white garage that comes forward to the road from one of the houses. */
  function addGarage(sheet) {
    const walls = wallsAround([
      [1462.1, -2550.4],
      [1463.5, -2547],
      [1473, -2550.9],
      [1471.6, -2554.3],
    ]);
    const { floor, base } = footingOf(walls.map(({ from }) => from));
    const eaves = floor + 3.2;
    for (const wall of walls)
      addPatch(sheet, wall, [0, base, wall.length, eaves - base], COLOR.stucco);
    addRoof(sheet, walls, { eaves, rise: 0.2, inset: 0.3, color: COLOR.lead });
  }

  /** Build one house: its shell and cornice, its dressed front, and the roof with its dormers and stacks. */
  function addHouse(sheet, building, house) {
    const { levels, storey, wall: color, side = color, roof = COLOR.slate, rise } = house;
    const outline = house.outline ?? building.outline;
    const walls = wallsAround(outline);
    const front = frontOf(walls, outline, house.front);
    const { floor, base } = footingOf(outline);
    const eaves = floor + levels * storey + 0.6;
    for (const wall of walls) {
      const isFront = house.front ? wall.facing > 0.6 : wall === front;
      addPatch(sheet, wall, [0, base, wall.length, eaves - base], isFront ? color : side);
      addPatch(sheet, wall, [0, eaves - 0.55, wall.length, 0.55], COLOR.trim, 0.3);
    }
    if (house.front) addPatch(sheet, front, [0, base, front.length, eaves - base], color, 0.05);
    dressFront(sheet, front, house, { floor, base, eaves });
    addRoof(sheet, walls, { eaves, rise, inset: Math.min(rise, 2.8), color: roof });
    const { dormers = 0, wideDormer, stacks } = house;
    for (let i = 0; i < dormers; i++) {
      const s = ((i + 0.5) * front.length) / dormers;
      addDormer(sheet, front, s, eaves, { wallColor: COLOR.stucco, roofColor: roof });
    }
    if (wideDormer) addWideDormer(sheet, front, wideDormer, eaves);
    for (const share of stacks) addStack(sheet, front, share, house, eaves);
    if (house.garage) addGarage(sheet);
  }

  /** Build all of the houses as one mesh. */
  function build() {
    const sheet = richmondHill.createSheet();
    for (const building of terraceHouses) addHouse(sheet, building, HOUSES[building.id]);
    return [sheet.mesh("richmond-hill-terrace")];
  }

  return { build };
})();
