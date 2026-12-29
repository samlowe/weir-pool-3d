/*
 * The Royal Star and Garter Home on top of Richmond Hill, by Sir Edwin Cooper, 1919 to 1924: red brick with stone dressings, hipped
 * pantile roofs with pedimented dormers, a heavy modillion cornice and tall chimney stacks. Only the river front, its two ends and the
 * roofs are made with care, as the rest cannot be seen. After the Historic England list entry 1254353 and a photograph from the river.
 *
 * Places on it are [u, v]: metres along the river front towards the south-east, and back from it. Heights are over the floor of the
 * walled garden that stands before it, with a single-storey wing to each side.
 */
WeirPool.starAndGarter = (() => {
  const { richmondHill } = WeirPool;
  if (!WeirPool.RICHMOND_HILL_DATA) return undefined;
  const { addPatch } = richmondHill;

  const COLOR = {
    brick: 0x9d573f,
    stone: 0xece6d4,
    shade: 0xa89f8c,
    glass: 0x34404a,
    roof: 0x47403f,
    pantile: 0x8d5a45,
    chimney: 0x96523c,
    pot: 0xae735a,
    paving: 0xb3a98f,
    lawn: 0x66823c,
    gilt: 0xb99a46,
  };
  /** The middle of the front, on the line of its main wall, and the direction along it, from the mapped outline. */
  const ORIGIN = [1573.4, -2250.45];
  const ALONG = [0.6045, 0.7966];
  /** Where the main block, its end pavilions and its ranges lie. */
  const [LEFT, RIGHT, DEPTH, PAVILION, STANDS_OUT] = [-43.5, 45.1, 39, 11, 1.5];
  const [INNER_LEFT, INNER_RIGHT] = [LEFT + PAVILION, RIGHT - PAVILION];
  const [LOGGIA, STOREY, STOREYS] = [4.4, 3.5, 5];
  const EAVES = LOGGIA + STOREY * STOREYS;
  const [ROOF_RISE, ROOF_INSET] = [5.6, 6];
  /** How far the garden and its wings reach out from the front. */
  const GARDEN = 35;

  /** Turn a place on the building into [x, z] on the map. */
  const onMap = (u, v) => [
    ORIGIN[0] + ALONG[0] * u + ALONG[1] * v,
    ORIGIN[1] + ALONG[1] * u - ALONG[0] * v,
  ];
  /** Height of the garden floor, taken from the slope under the middle of the front. */
  const floor = richmondHill.heightAt(...onMap(0, 0));
  const base =
    Math.min(
      ...[LEFT, 0, RIGHT].flatMap((u) =>
        [-GARDEN, 0, DEPTH].map((v) => richmondHill.heightAt(...onMap(u, v))),
      ),
    ) -
    floor -
    1.5;

  /** Turn a place and a height over the garden floor into a world position. */
  function at(u, y, v) {
    const [x, z] = onMap(u, v);
    return [x, floor + y, z];
  }

  /** Describe an upright wall between two places, running left to right as seen from outside. */
  function wallBetween([u0, v0], [u1, v1]) {
    const length = Math.hypot(u1 - u0, v1 - v0);
    const [du, dv] = [(u1 - u0) / length, (v1 - v0) / length];
    return {
      length,
      /** Find a point so far along the wall, at a height, and so far out from it. */
      at: (s, y, out = 0) => at(u0 + du * s + dv * out, y, v0 + dv * s - du * out),
    };
  }

  /** Describe the four walls of a [u0, u1, v0, v1] rectangle. */
  const wallsOf = ([u0, u1, v0, v1]) => [
    wallBetween([u0, v0], [u1, v0]),
    wallBetween([u1, v0], [u1, v1]),
    wallBetween([u1, v1], [u0, v1]),
    wallBetween([u0, v1], [u0, v0]),
  ];

  /** Add a box standing out from a wall: its front, ends, top and underside. */
  function addLedge(sheet, wall, [from, foot, width, height], out, color) {
    addPatch(sheet, wall, [from, foot, width, height], color, out);
    for (const s of [from, from + width])
      sheet.face(
        [
          wall.at(s, foot, 0),
          wall.at(s, foot, out),
          wall.at(s, foot + height, out),
          wall.at(s, foot + height, 0),
        ],
        color,
      );
    for (const y of [foot, foot + height])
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

  /** Add a solid rectangular block over [u0, u1, v0, v1] between two heights. */
  function addBlock(sheet, rect, [low, high], color, top = color) {
    for (const wall of wallsOf(rect))
      addPatch(sheet, wall, [0, low, wall.length, high - low], color);
    const [u0, u1, v0, v1] = rect;
    sheet.face([at(u0, high, v0), at(u1, high, v0), at(u1, high, v1), at(u0, high, v1)], top);
  }

  /** Stand a six-sided column on the garden floor's level or above. */
  function addColumn(sheet, [u, v], [low, high], radius) {
    /** Find one of the six corners at a height and distance from the axis. */
    const corner = (i, y, r) =>
      at(u + Math.cos((i / 6) * Math.PI * 2) * r, y, v + Math.sin((i / 6) * Math.PI * 2) * r);
    for (let i = 0; i < 6; i++)
      sheet.face(
        [
          corner(i, low, radius),
          corner(i + 1, low, radius),
          corner(i + 1, high, radius * 0.85),
          corner(i, high, radius * 0.85),
        ],
        COLOR.stone,
      );
    for (const y of [low, high - 0.25])
      addBlock(
        sheet,
        [u - radius * 1.3, u + radius * 1.3, v - radius * 1.3, v + radius * 1.3],
        [y, y + 0.25],
        COLOR.stone,
      );
  }

  /** Add a sash window in its stone surround, by the middle of its sill. */
  function addSash(sheet, wall, [middle, sill], [width, height]) {
    addPatch(
      sheet,
      wall,
      [middle - width / 2 - 0.18, sill - 0.2, width + 0.36, height + 0.4],
      COLOR.stone,
      0.06,
    );
    addPatch(sheet, wall, [middle - width / 2, sill, width, height], COLOR.glass, 0.1);
    addPatch(sheet, wall, [middle - width / 2, sill + height / 2, width, 0.09], COLOR.stone, 0.13);
  }

  /** Give a wall a row of windows on every storey above the loggia, leaving out any stretch taken by stonework. */
  function addWindows(sheet, wall, [from, to], bays, isTaken = () => false) {
    const pitch = (to - from) / bays;
    for (let level = 0; level < STOREYS; level++)
      for (let bay = 0; bay < bays; bay++) {
        const middle = from + (bay + 0.5) * pitch;
        if (isTaken(middle, level)) continue;
        const height = level === STOREYS - 1 ? 1.7 : 2.25;
        addSash(sheet, wall, [middle, LOGGIA + level * STOREY + 0.75], [1.3, height]);
      }
  }

  /** Run the stone bands and the modillion cornice along a wall. */
  function addCornice(sheet, wall) {
    for (const [y, height, out] of [
      [LOGGIA, 0.5, 0.25],
      [LOGGIA + STOREY, 0.35, 0.18],
      [EAVES - STOREY, 0.25, 0.15],
    ])
      addLedge(sheet, wall, [0, y - height / 2, wall.length, height], out, COLOR.stone);
    addLedge(sheet, wall, [-0.3, EAVES - 0.35, wall.length + 0.6, 0.75], 0.9, COLOR.stone);
    addPatch(sheet, wall, [0, EAVES - 0.85, wall.length, 0.5], COLOR.shade, 0.08);
    for (let s = 0.4; s < wall.length - 0.4; s += 1.05)
      addPatch(sheet, wall, [s, EAVES - 0.8, 0.45, 0.45], COLOR.stone, 0.55);
  }

  /** Roof a rectangle with four slopes rising to a level top. */
  function addRoof(sheet, [u0, u1, v0, v1], { eaves, rise, inset, color }) {
    const run = Math.min(inset, (u1 - u0) / 2 - 0.2, (v1 - v0) / 2 - 0.2);
    const rim = [
      [u0 - 0.5, v0 - 0.5],
      [u1 + 0.5, v0 - 0.5],
      [u1 + 0.5, v1 + 0.5],
      [u0 - 0.5, v1 + 0.5],
    ].map(([u, v]) => at(u, eaves, v));
    const crown = [
      [u0 + run, v0 + run],
      [u1 - run, v0 + run],
      [u1 - run, v1 - run],
      [u0 + run, v1 - run],
    ].map(([u, v]) => at(u, eaves + rise, v));
    for (let i = 0; i < 4; i++)
      sheet.face([rim[i], rim[(i + 1) % 4], crown[(i + 1) % 4], crown[i]], color);
    sheet.face(crown, color);
  }

  /** Put a pedimented dormer on the roof behind a wall. */
  function addDormer(sheet, wall, s) {
    const [low, high, peak] = [EAVES + 0.7, EAVES + 2.5, EAVES + 3.2];
    const [front, back] = [-1, -4];
    const [left, right] = [s - 0.85, s + 0.85];
    sheet.face(
      [
        wall.at(left, low, front),
        wall.at(right, low, front),
        wall.at(right, high, front),
        wall.at(s, peak, front),
        wall.at(left, high, front),
      ],
      COLOR.stone,
    );
    addPatch(sheet, wall, [s - 0.5, low + 0.3, 1, 1.25], COLOR.glass, front + 0.06);
    for (const side of [left, right]) {
      sheet.face(
        [wall.at(side, low, front), wall.at(side, high, front), wall.at(side, high, back)],
        COLOR.shade,
      );
      sheet.face(
        [
          wall.at(side, high, front),
          wall.at(s, peak, front),
          wall.at(s, peak, back),
          wall.at(side, high, back),
        ],
        COLOR.roof,
      );
    }
  }

  /** Raise a tall brick chimney stack with its stone cap and pots. */
  function addChimney(sheet, u, v) {
    const [low, high] = [EAVES + 2, EAVES + 11.4];
    addBlock(sheet, [u - 0.9, u + 0.9, v - 1.3, v + 1.3], [low, high], COLOR.chimney);
    addBlock(sheet, [u - 1.1, u + 1.1, v - 1.5, v + 1.5], [high - 0.7, high - 0.3], COLOR.stone);
    for (const offset of [-0.7, 0.3])
      addBlock(
        sheet,
        [u - 0.3, u + 0.3, v + offset, v + offset + 0.4],
        [high, high + 0.9],
        COLOR.pot,
      );
  }

  /**
   * Set a tall stone centrepiece on a wall: paired Corinthian columns to either side of recessed windows, over three storeys, with
   * their entablature and pediment.
   */
  function addCentrepiece(sheet, wall, middle, width) {
    const [foot, head] = [LOGGIA + STOREY, LOGGIA + STOREY * 4];
    const left = middle - width / 2;
    addPatch(sheet, wall, [left, foot, width, head - foot], COLOR.stone, 0.12);
    const inner = width - 3;
    const bays = inner > 4 ? 3 : 1;
    for (let level = 1; level < 4; level++)
      for (let bay = 0; bay < bays; bay++) {
        const x = middle - inner / 2 + ((bay + 0.5) * inner) / bays;
        const sill = LOGGIA + level * STOREY + 0.65;
        addPatch(sheet, wall, [x - 0.65, sill, 1.3, 2.35], COLOR.glass, 0.18);
        addPatch(sheet, wall, [x - 0.65, sill + 1.2, 1.3, 0.09], COLOR.stone, 0.2);
      }
    for (const s of [left + 0.35, left + 1.15, left + width - 1.15, left + width - 0.35]) {
      const [x, , z] = wall.at(s, 0, 0.55);
      addColumn(sheet, placeOf(x, z), [foot, head - 0.6], 0.3);
    }
    addLedge(sheet, wall, [left - 0.2, head - 0.6, width + 0.4, 0.8], 1, COLOR.stone);
    sheet.face(
      [
        wall.at(left, head + 0.2, 0.7),
        wall.at(left + width, head + 0.2, 0.7),
        wall.at(middle, head + 1.7, 0.7),
      ],
      COLOR.stone,
    );
  }

  /** Turn a point of the map back into a place [u, v] on the building. */
  function placeOf(x, z) {
    const [dx, dz] = [x - ORIGIN[0], z - ORIGIN[1]];
    return [dx * ALONG[0] + dz * ALONG[1], dx * ALONG[1] - dz * ALONG[0]];
  }

  /** Build the twenty-one bays of the middle of the river front, with the wreathed medallion and crown under its centrepiece. */
  function addMiddleFront(sheet) {
    const wall = wallBetween([INNER_LEFT, 0], [INNER_RIGHT, 0]);
    const middle = wall.length / 2;
    addPatch(sheet, wall, [0, base, wall.length, EAVES - base], COLOR.brick);
    addWindows(
      sheet,
      wall,
      [0, wall.length],
      21,
      (s, level) => level < 4 && Math.abs(s - middle) < 5,
    );
    addCentrepiece(sheet, wall, middle, 9.6);
    addPatch(sheet, wall, [middle - 1.4, LOGGIA + 0.5, 2.8, 2.5], COLOR.stone, 0.2);
    addPatch(sheet, wall, [middle - 0.7, LOGGIA + 1, 1.4, 1.4], COLOR.shade, 0.25);
    addPatch(sheet, wall, [middle - 0.6, LOGGIA + 2.55, 1.2, 0.5], COLOR.gilt, 0.3);
    addCornice(sheet, wall);
    for (let bay = 0; bay < 21; bay++) addDormer(sheet, wall, ((bay + 0.5) * wall.length) / 21);
  }

  /** Build one of the end pavilions of the river front, standing a little forward, with its own centrepiece. */
  function addPavilion(sheet, from) {
    const rect = [from, from + PAVILION, -STANDS_OUT, 4];
    const walls = wallsOf(rect);
    const [front, right, , left] = walls;
    for (const wall of [front, right, left]) {
      addPatch(sheet, wall, [0, base, wall.length, EAVES - base], COLOR.brick);
      addCornice(sheet, wall);
    }
    addWindows(sheet, front, [0, 2.8], 1);
    addWindows(sheet, front, [PAVILION - 2.8, PAVILION], 1);
    addWindows(sheet, front, [2.8, PAVILION - 2.8], 1, (s, level) => level > 0 && level < 4);
    addCentrepiece(sheet, front, PAVILION / 2, 5.4);
    for (const s of [2, PAVILION / 2, PAVILION - 2]) addDormer(sheet, front, s);
  }

  /** Build the two ends of the block, seven bays each, with a balcony to the middle one. */
  function addEnds(sheet) {
    const ends = [
      wallBetween([LEFT, DEPTH], [LEFT, -STANDS_OUT]),
      wallBetween([RIGHT, -STANDS_OUT], [RIGHT, DEPTH]),
    ];
    for (const wall of ends) {
      addPatch(sheet, wall, [0, base, wall.length, EAVES - base], COLOR.brick);
      addWindows(sheet, wall, [1, wall.length - 1], 9);
      addCornice(sheet, wall);
      addLedge(sheet, wall, [wall.length / 2 - 3, LOGGIA + STOREY, 6, 0.3], 1.2, COLOR.stone);
      addPatch(sheet, wall, [wall.length / 2 - 3, LOGGIA + STOREY + 0.3, 6, 0.8], COLOR.shade, 1.2);
      for (let s = 3; s < wall.length - 2; s += 4.4) addDormer(sheet, wall, s);
    }
  }

  /** Build the plain back walls, the roofs of the ranges about the two courts, and the chimneys. */
  function addRoofsAndBack(sheet) {
    const back = wallBetween([RIGHT, DEPTH], [LEFT, DEPTH]);
    addPatch(sheet, back, [0, base, back.length, EAVES - base], COLOR.brick);
    const roof = { eaves: EAVES + 0.4, rise: ROOF_RISE, inset: ROOF_INSET, color: COLOR.roof };
    addRoof(sheet, [LEFT, RIGHT, 0, 17], roof);
    for (const rect of [
      [LEFT, LEFT + 15, 12, DEPTH],
      [RIGHT - 15, RIGHT, 12, DEPTH],
      [LEFT, RIGHT, DEPTH - 13, DEPTH],
      [-7, 9, 10, DEPTH - 8],
    ])
      addRoof(sheet, rect, { ...roof, eaves: EAVES + 0.3, rise: ROOF_RISE - 0.3 });
    for (const from of [LEFT, INNER_RIGHT])
      addRoof(sheet, [from, from + PAVILION, -STANDS_OUT, 10], { ...roof, inset: 5 });
    for (const u of [-42, -38, -34, -17, -5, 8, 20, 35.5, 39.5, 43.5]) addChimney(sheet, u, 8.5);
    for (const u of [LEFT + 4, RIGHT - 4]) for (const v of [22, 31]) addChimney(sheet, u, v);
  }

  /** Run a loggia of Roman Doric columns under a heavy cornice along a wall. */
  function addLoggia(sheet, wall, bays, out) {
    for (let i = 0; i <= bays; i++) {
      const [x, , z] = wall.at((i / bays) * wall.length, 0, out);
      addColumn(sheet, placeOf(x, z), [0, LOGGIA - 0.9], 0.32);
    }
    for (let i = 0; i < bays; i++)
      addPatch(
        sheet,
        wall,
        [((i + 0.2) / bays) * wall.length, 0, (0.6 / bays) * wall.length, 3],
        COLOR.glass,
        0.06,
      );
    addLedge(sheet, wall, [0, LOGGIA - 0.9, wall.length, 0.9], out + 0.5, COLOR.stone);
  }

  /** Build the walled garden before the front, and the wing with its loggia to each side of it. */
  function addGarden(sheet) {
    const inner = [INNER_LEFT + 1, INNER_RIGHT - 1];
    sheet.face(
      [at(inner[0], 0, -GARDEN), at(inner[1], 0, -GARDEN), at(inner[1], 0, 0), at(inner[0], 0, 0)],
      COLOR.lawn,
    );
    const wall = wallBetween([inner[0], -GARDEN], [inner[1], -GARDEN]);
    addPatch(sheet, wall, [0, base, wall.length, 1 - base], COLOR.brick);
    addLedge(sheet, wall, [0, 1, wall.length, 0.3], 0.3, COLOR.stone);
    addBlock(sheet, [-1.6, 1.6, -18, -14], [0, 0.7], COLOR.stone, COLOR.glass);
    addColumn(sheet, [0, -16], [0.7, 2.6], 0.35);
    addLoggia(sheet, wallBetween([inner[0], 0], [inner[1], 0]), 20, 2.4);
    for (const [from, to] of [
      [LEFT, inner[0]],
      [inner[1], RIGHT],
    ]) {
      const rect = [from, to, -GARDEN, -STANDS_OUT];
      addBlock(sheet, rect, [base, LOGGIA], COLOR.brick);
      addRoof(sheet, rect, { eaves: LOGGIA, rise: 1.8, inset: 4, color: COLOR.pantile });
      for (const side of wallsOf(rect))
        addLedge(sheet, side, [0, LOGGIA - 0.5, side.length, 0.5], 0.4, COLOR.stone);
      const court =
        from === LEFT
          ? wallBetween([to, -GARDEN], [to, -STANDS_OUT])
          : wallBetween([from, -STANDS_OUT], [from, -GARDEN]);
      addLoggia(sheet, court, 10, 1.4);
    }
  }

  /** Build the whole Home as one mesh. */
  function build() {
    const sheet = richmondHill.createSheet();
    addMiddleFront(sheet);
    addPavilion(sheet, LEFT);
    addPavilion(sheet, INNER_RIGHT);
    addEnds(sheet);
    addRoofsAndBack(sheet);
    addGarden(sheet);
    return [sheet.mesh("star-and-garter")];
  }

  const [middleX, middleZ] = onMap((LEFT + RIGHT) / 2, 0);
  return {
    build,
    /** What the hill's trees have to keep off, and stay low enough in front of to leave the upper storeys seen. */
    site: {
      x: middleX,
      z: middleZ,
      half: (RIGHT - LEFT) / 2,
      floor,
      reach: 170,
      show: 5,
      /** Tell whether a point is on the building or within a margin of it. */
      covers(x, z, margin) {
        const [u, v] = placeOf(x, z);
        return (
          u > LEFT - margin && u < RIGHT + margin && v > -GARDEN - margin && v < DEPTH + margin
        );
      },
    },
  };
})();
