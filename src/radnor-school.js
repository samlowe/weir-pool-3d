/*
 * Radnor House School at Pope's Villa, the landmark of the reach: a brick chapel with an apse, a half-timbered house with a veranda, a
 * brick block by the river with a taller range behind it, and the timbered clock tower that stands over them all. What shows from the
 * river is after two photographs from there, and what shows from above is after the slideshow photograph on radnor-twickenham.org. Its footprint is from OpenStreetMap, the heights are scaled from the photographs, and
 * the sides away from the river are made up.
 */

/**
 * Build the school into a kit.
 * @param {object} kit From createBuildingKit in src/building-kit.js.
 * @param {object} shapes Functions shared with the other landmarks: archOf, addTaper, wallsRound, cladStrip and addPointedRoof.
 */
WeirPool.addRadnorSchool = (kit, { archOf, addTaper, wallsRound, cladStrip, addPointedRoof }) => {
  const {
    COLOR: PALETTE,
    surfaces,
    createFrame,
    createWall,
    wallsOf,
    clad,
    addPanel,
    addDeck,
  } = kit;
  const { addMass, addBar, addGabledRange, addBrace, addSlopedRoof } = kit;
  const COLOR = {
    chapelBrick: 0x85483a,
    brick: 0xad5c3b,
    chimney: 0x9c4d38,
    stone: 0xcfc7b2,
    white: 0xf1f1ec,
    black: 0x24262b,
    glass: 0x54707f,
    dark: 0x1f2428,
    moss: 0x9d7d42,
    apseMoss: 0x83713f,
    oldMoss: 0x7a7046,
    tile: 0x85553f,
    towerRoof: 0x8d5b3e,
    redTile: 0x9a4a3f,
    steel: 0xdde4e6,
    frosted: 0xc3d5d9,
    screen: 0xa5c6cb,
    gold: 0xd0a83c,
    greyRoof: 0x7f878d,
  };
  /** Metres across run downstream along the front of the house from its upstream corner, and metres back run away from the river. */
  const { origin, along } = WeirPool.radnorMoorings.SCHOOL;
  const frame = createFrame(origin, along);

  /** Find the number some share of the way between two others. */
  const lerpTo = (from, to, share) => from + (to - from) * share;

  /** Fix a white window with glazing bars on a wall, by its left edge, foot, width and height, and its panes each way. */
  function addWindow(wall, [from, foot, width, height], [across, up]) {
    const rect = ([s0, s1], [y0, y1], color, out) =>
      clad(
        wall,
        [
          [s0, y0],
          [s1, y0],
          [s1, y1],
          [s0, y1],
        ],
        surfaces.plain,
        color,
        out,
      );
    rect([from, from + width], [foot, foot + height], COLOR.white, 0.05);
    const [edge, bar] = [0.09, 0.055];
    const [paneWidth, paneHeight] = [(width - edge) / across, (height - edge) / up];
    for (let i = 0; i < across; i++)
      for (let j = 0; j < up; j++) {
        const [s, y] = [from + edge / 2 + i * paneWidth, foot + edge / 2 + j * paneHeight];
        const inset = bar / 2 + 0.01;
        rect(
          [s + inset, s + paneWidth - inset],
          [y + inset, y + paneHeight - inset],
          COLOR.glass,
          0.07,
        );
      }
  }

  /** List the corners of an opening with a flattened arch for a head, by its middle, foot, width, and heights to springing and crown. */
  function flatArch(middle, foot, width, spring, crown) {
    const head = Array.from({ length: 11 }, (_, i) => {
      const angle = (i / 10) * Math.PI;
      return [
        middle + (Math.cos(angle) * width) / 2,
        foot + spring + Math.sin(angle) * (crown - spring),
      ];
    });
    return [[middle - width / 2, foot], [middle + width / 2, foot], ...head];
  }

  /** Fix a white window with an arched head on a wall, with glazing bars up it and one across at the springing. */
  function addArchedWindow(wall, middle, foot, [width, spring, crown], bays) {
    clad(wall, flatArch(middle, foot, width, spring, crown), surfaces.plain, COLOR.white, 0.05);
    const inner = flatArch(middle, foot + 0.1, width - 0.2, spring - 0.1, crown - 0.2);
    clad(wall, inner, surfaces.plain, COLOR.glass, 0.065);
    for (let i = 1; i < bays; i++) {
      const across = (i / bays) * 2 - 1;
      const top = foot + spring + Math.sqrt(1 - across ** 2) * (crown - spring) - 0.08;
      const s = middle + (across * width) / 2;
      addBar(wall, [s - 0.035, s + 0.035], [foot + 0.05, top], [0.05, 0.1], COLOR.white);
    }
    const [left, right] = [middle - width / 2 + 0.05, middle + width / 2 - 0.05];
    addBar(
      wall,
      [left, right],
      [foot + spring - 0.04, foot + spring + 0.04],
      [0.05, 0.1],
      COLOR.white,
    );
  }

  /** Follow a flattened arch over a window with a moulding. */
  function addHood(wall, middle, foot, [width, spring, crown], color) {
    const curve = flatArch(middle, foot, width, spring, crown).slice(2);
    curve.slice(1).forEach((point, i) => addBrace(wall, curve[i], point, color, 0.16));
  }

  /**
   * Roof a rectangle with its ridge running across the front, hipped or gabled at each end.
   * @param {number[]} rect Its [u0, u1, v0, v1].
   * @param {object} shape The heights of the eaves and ridge, metres that the hip at each end takes up (0 for a gable), and the color.
   */
  function addLongRoof([u0, u1, v0, v1], { eaves, ridge, hips = [0, 0], color, reach = 0.4 }) {
    const middle = (v0 + v1) / 2;
    const drop = eaves - (reach * (ridge - eaves)) / (middle - v0);
    const ends = hips.map((hip) => (hip ? reach : 0.25));
    const [left, right] = [u0 - ends[0], u1 + ends[1]];
    const [ridgeLeft, ridgeRight] = [
      left + (hips[0] && hips[0] + reach),
      right - (hips[1] && hips[1] + reach),
    ];
    const run = Math.hypot(middle - v0 + reach, ridge - drop);
    const lay = (corners, uvs) =>
      addPanel(
        surfaces.roof,
        corners.map(([u, y, v]) => frame.at(u, y, v)),
        uvs,
        color,
      );
    const across = (points) => points.map(([u, height]) => [u, height ? run : 0]);
    const slopeUvs = across([
      [left, 0],
      [right, 0],
      [ridgeRight, 1],
      [ridgeLeft, 1],
    ]);
    lay(
      [
        [left, drop, v0 - reach],
        [right, drop, v0 - reach],
        [ridgeRight, ridge, middle],
        [ridgeLeft, ridge, middle],
      ],
      slopeUvs,
    );
    lay(
      [
        [right, drop, v1 + reach],
        [left, drop, v1 + reach],
        [ridgeLeft, ridge, middle],
        [ridgeRight, ridge, middle],
      ],
      slopeUvs,
    );
    const depth = v1 - v0 + reach * 2;
    const hipUvs = [
      [0, 0],
      [depth, 0],
      [depth / 2, run],
    ];
    if (hips[0])
      lay(
        [
          [left, drop, v1 + reach],
          [left, drop, v0 - reach],
          [ridgeLeft, ridge, middle],
        ],
        hipUvs,
      );
    if (hips[1])
      lay(
        [
          [right, drop, v0 - reach],
          [right, drop, v1 + reach],
          [ridgeRight, ridge, middle],
        ],
        hipUvs,
      );
    const eavesWall = createWall(frame, [left, v0 - reach], [right, v0 - reach]);
    addBar(
      eavesWall,
      [0, eavesWall.length],
      [drop - 0.16, drop + 0.02],
      [-0.05, 0.03],
      COLOR.black,
    );
  }

  /** Raise a brick chimney with an oversailing head and a row of red pots. */
  function addChimney([u, v], [width, depth], [low, top], pots) {
    const rect = (grow) => [
      u - width / 2 - grow,
      u + width / 2 + grow,
      v - depth / 2 - grow,
      v + depth / 2 + grow,
    ];
    addMass(frame, rect(0), [low, top], surfaces.brick, COLOR.chimney);
    addMass(frame, rect(0.12), [top - 0.55, top - 0.2], surfaces.brick, COLOR.chimney);
    for (let i = 0; i < pots; i++) {
      const potU = u - width / 2 + ((i + 0.5) * width) / pots;
      addMass(
        frame,
        [potU - 0.14, potU + 0.14, v - 0.14, v + 0.14],
        [top, top + 0.75],
        surfaces.plain,
        0xa8452f,
      );
    }
  }

  /** Fill a cell of a timbered wall with the four curved braces that leave a diamond with hollow sides. */
  function addDiamond(wall, [s0, s1], [y0, y1], thickness = 0.13) {
    const [middle, level] = [(s0 + s1) / 2, (y0 + y1) / 2];
    for (const s of [s0, s1])
      for (const y of [y0, y1]) {
        const bend = [lerpTo(s, middle, 0.62), lerpTo(y, level, 0.62)];
        addBrace(wall, [s, level], bend, COLOR.black, thickness);
        addBrace(wall, bend, [middle, y], COLOR.black, thickness);
      }
  }
  /** Timber a stretch of wall in cells with diamonds, between a rail at its foot and one at its head. */
  function addDiamonds(wall, [from, to], [low, high], cellWidth, thickness = 0.17) {
    const cells = Math.max(1, Math.round((to - from) / cellWidth));
    const cell = (to - from) / cells;
    for (const y of [low, high]) addBrace(wall, [from, y], [to, y], COLOR.black, thickness + 0.05);
    for (let i = 0; i <= cells; i++) {
      const s = from + cell * i;
      addBrace(wall, [s, low], [s, high], COLOR.black, thickness);
      if (i < cells) addDiamond(wall, [s, s + cell], [low, high], thickness * 0.72);
    }
  }

  /** Crown a wall with a pale pierced balustrade between two lengths along it. */
  function addPiercedBalustrade(wall, [from, to], low) {
    const high = low + 0.78;
    addBar(wall, [from, to], [low, low + 0.12], [-0.22, 0.06], COLOR.stone);
    addBar(wall, [from, to], [high - 0.12, high], [-0.22, 0.06], COLOR.stone);
    addBar(wall, [from, to], [low, high], [-0.14, -0.04], COLOR.stone);
    const count = Math.round((to - from) / 0.42);
    const step = (to - from) / count;
    const [level, half] = [(low + high) / 2, 0.15];
    for (let i = 0; i < count; i++) {
      const s = from + (i + 0.5) * step;
      const hole = [
        [s, level - half],
        [s + half, level],
        [s, level + half],
        [s - half, level],
      ];
      clad(wall, hole, surfaces.plain, 0x6d655a, -0.02);
    }
  }

  /** Buttress a chapel's side between tall round-headed windows, over plainer ones below, under a balustrade. */
  function addChapelSide(wall, eaves) {
    const bays = 4;
    const bay = wall.length / bays;
    for (let i = 0; i <= bays; i++) {
      const middle = Math.min(wall.length - 0.4, Math.max(0.4, i * bay));
      const sides = [middle - 0.4, middle + 0.4];
      addBar(wall, sides, [0, 6.3], [0, 0.6], COLOR.chapelBrick, surfaces.brick);
      addBar(wall, sides, [6.3, 6.6], [0, 0.52], COLOR.stone);
      addBar(wall, sides, [6.6, eaves + 0.9], [0, 0.28], COLOR.chapelBrick, surfaces.brick);
      addBar(wall, sides, [eaves + 0.9, eaves + 1.12], [-0.3, 0.34], COLOR.stone);
      if (i === bays) continue;
      const window = (i + 0.5) * bay;
      addArchedWindow(wall, window, 6.7, [1.45, 2.2, 2.95], 3);
      addHood(wall, window, 6.7, [1.8, 2.2, 3.15], COLOR.chapelBrick);
      addBar(wall, [window - 0.85, window + 0.85], [6.5, 6.7], [0, 0.12], COLOR.stone);
      addWindow(wall, [window - 0.5, 1, 1, 2.3], [2, 3]);
      const start = middle + 0.4;
      addPiercedBalustrade(wall, [start, Math.min(wall.length, middle + bay - 0.4)], eaves + 0.05);
    }
  }

  /** Stand a small pale statue in a niche under the chapel's gable, and a cross on top. */
  function addNiche(wall, middle, eaves, ridge) {
    clad(wall, archOf(middle, eaves + 0.7, 0.95, 1.9), surfaces.plain, 0x4f3a33, 0.04);
    addBar(
      wall,
      [middle - 0.55, middle + 0.55],
      [eaves + 0.55, eaves + 0.7],
      [0, 0.3],
      COLOR.stone,
    );
    addBar(
      wall,
      [middle - 0.17, middle + 0.17],
      [eaves + 0.7, eaves + 1.75],
      [0.05, 0.25],
      COLOR.white,
    );
    addBar(
      wall,
      [middle - 0.1, middle + 0.1],
      [eaves + 1.75, eaves + 2],
      [0.06, 0.24],
      COLOR.white,
    );
    addBar(
      wall,
      [middle - 0.05, middle + 0.05],
      [ridge + 0.3, ridge + 1.3],
      [-0.2, -0.1],
      COLOR.stone,
    );
    addBar(
      wall,
      [middle - 0.3, middle + 0.3],
      [ridge + 0.88, ridge + 0.98],
      [-0.2, -0.1],
      COLOR.stone,
    );
  }

  /** Round off the end of the chapel with an apse: a stone ground floor with windows, brick with two pale bands, and a cone of tiles. */
  function addApse(middle, front) {
    const [radius, depth, top] = [2.75, 2.5, 8.7];
    const corners = Array.from({ length: 11 }, (_, i) => {
      const angle = (i / 10) * Math.PI;
      return [middle - Math.cos(angle) * radius, front - Math.sin(angle) * depth];
    });
    wallsRound(frame, corners)
      .slice(0, -1)
      .forEach((wall, i) => {
        cladStrip(wall, [-1, 0.75], surfaces.brick, COLOR.chapelBrick);
        cladStrip(wall, [0.75, 3.3], surfaces.render, COLOR.stone);
        cladStrip(wall, [3.3, top], surfaces.brick, COLOR.chapelBrick);
        for (const [low, high] of [
          [7.15, 7.5],
          [8.2, top],
        ])
          cladStrip(wall, [low, high], surfaces.plain, COLOR.stone, 0.05);
        if (i % 3 !== 2) addWindow(wall, [0.1, 0.9, wall.length - 0.2, 2], [1, 3]);
      });
    const eaves = corners.map(([u, v]) => [middle + (u - middle) * 1.1, front + (v - front) * 1.1]);
    addPointedRoof(frame, eaves, top - 0.05, [middle, front - 0.1], 11.3, COLOR.apseMoss);
  }

  /** Build the dark brick chapel at the upstream end, its gable towards the river between tall piers, and the low wing beside it. */
  function addChapel() {
    const [u0, u1, v0, v1] = [-7.8, 0.2, -8.6, 6.4];
    const [eaves, ridge] = [10.5, 14.5];
    const middle = (u0 + u1) / 2;
    addMass(frame, [u0, u1, v0, v1], [-1, eaves], surfaces.brick, COLOR.chapelBrick);
    const { front, back, left, right } = wallsOf(frame, [u0, u1, v0, v1]);
    for (const wall of [front, back]) {
      const gable = [
        [0, eaves],
        [wall.length, eaves],
        [wall.length / 2, ridge + 0.3],
      ];
      clad(wall, gable, surfaces.brick, COLOR.chapelBrick);
      for (const foot of [gable[0], gable[1]]) addBrace(wall, foot, gable[2], COLOR.stone, 0.22);
      for (const side of [
        [0, 0.95],
        [wall.length - 0.95, wall.length],
      ]) {
        addBar(wall, side, [0, 3.3], [0, 0.75], COLOR.chapelBrick, surfaces.brick);
        addBar(wall, side, [3.3, 3.6], [0, 0.66], COLOR.stone);
        addBar(wall, side, [3.6, 8.2], [0, 0.55], COLOR.chapelBrick, surfaces.brick);
        addBar(wall, side, [8.2, 8.5], [0, 0.46], COLOR.stone);
        addBar(wall, side, [8.5, 11.2], [-0.5, 0.35], COLOR.chapelBrick, surfaces.brick);
        addBar(wall, side, [11.2, 11.75], [-0.55, 0.4], COLOR.stone);
      }
    }
    for (const side of [-1, 1]) {
      const foot = side < 0 ? u0 + 0.4 : u1 - 0.4;
      const corners = [
        [foot, eaves + 0.15, v0 + 0.1],
        [foot, eaves + 0.15, v1 - 0.1],
        [middle, ridge, v1 - 0.1],
        [middle, ridge, v0 + 0.1],
      ];
      addPanel(
        surfaces.roof,
        corners.map(([u, y, v]) => frame.at(u, y, v)),
        [
          [0, 0],
          [v1 - v0, 0],
          [v1 - v0, 5.4],
          [0, 5.4],
        ],
        COLOR.oldMoss,
      );
    }
    addNiche(front, front.length / 2, eaves, ridge);
    addChapelSide(left, eaves);
    addChapelSide(right, eaves);
    addApse(middle, v0);
    const wing = [-9.9, u0, -8, -3.9];
    addMass(frame, wing, [-1, 6.4], surfaces.brick, COLOR.chapelBrick, PALETTE.gravel);
    const { front: wingFront, left: wingSide } = wallsOf(frame, wing);
    for (const wall of [wingFront, wingSide]) {
      addBar(wall, [0, wall.length], [6.2, 6.5], [-0.2, 0.08], COLOR.stone);
      for (const y of [0.9, 3.8]) addWindow(wall, [wall.length / 2 - 0.6, y, 1.2, 1.6], [2, 2]);
    }
  }

  /**
   * Build the brick block at the upstream end, after an aerial photograph: three floors of paired windows under a steep roof with a
   * dormer, and a slim turret that stands forward of it, which is on the map.
   */
  function addTurretBlock() {
    const rect = [-15.8, -7.8, 6.4, 14.6];
    const [eaves, turretTop] = [10.6, 14.6];
    addMass(frame, rect, [0, eaves], surfaces.brick, COLOR.brick);
    addSlopedRoof(frame, rect, { eaves, crown: 13.6, inset: 1.9, color: COLOR.tile });
    const { front, left } = wallsOf(frame, rect);
    for (const wall of [front, left])
      for (const y of [4, 7.2, eaves - 0.2])
        addBar(wall, [0, wall.length], [y - 0.1, y + 0.1], [0, 0.1], COLOR.stone);
    for (const y of [1.7, 4.8, 8]) {
      for (const s of [0.7, 2.4]) addWindow(front, [s, y, 1.1, 1.8], [2, 3]);
      for (const s of [1, 3.6, 6.2]) addWindow(left, [s, y, 1.1, 1.8], [2, 3]);
    }
    const dormer = [-14.6, -12.8, 6.7, 9.5];
    addMass(frame, dormer, [eaves, 12.7], surfaces.plain, COLOR.white, COLOR.tile);
    addWindow(wallsOf(frame, dormer).front, [0.25, eaves + 0.4, 1.3, 1.5], [2, 2]);
    const turret = [-11.8, -9.3, 5.5, 8];
    addMass(frame, turret, [0, turretTop], surfaces.brick, COLOR.brick);
    const { front: face, ...sides } = wallsOf(frame, turret);
    for (const wall of [face, sides.left, sides.right]) {
      addBar(wall, [-0.1, wall.length + 0.1], [13.1, 13.3], [0, 0.12], COLOR.stone);
      addBar(
        wall,
        [-0.1, wall.length + 0.1],
        [turretTop, turretTop + 0.2],
        [-0.3, 0.12],
        COLOR.stone,
      );
    }
    addWindow(face, [0.7, 10.6, 1.1, 1.5], [2, 2]);
    addWindow(face, [0.7, 6.4, 1.1, 2.6], [2, 4]);
    addWindow(face, [0.65, 1.15, 1.2, 2.7], [2, 4]);
  }

  /** Build the brick ranges behind the chapel, which hardly show from the river, with their big chimneys. */
  function addSouthRanges() {
    const range = [-7.8, 0.2, 6.4, 14.7];
    addMass(frame, range, [0, 8.8], surfaces.brick, COLOR.chapelBrick);
    addSlopedRoof(frame, range, { eaves: 8.8, crown: 11.6, inset: 3, color: COLOR.tile });
    addTurretBlock();
    addChimney([-5.4, 11], [3.6, 1], [9, 15], 5);
    addChimney([-14.9, 12.5], [0.9, 1.6], [9.5, 14.6], 3);
  }

  /** Raise a dormer with a black-edged tiled gable from the roof of the house. */
  function addHouseDormer(middle) {
    const [width, front] = [2.9, 1.1];
    const shape = { from: middle - width / 2, width, front, depth: 5, eaves: 11.5, ridge: 13.2 };
    addGabledRange(frame, { ...shape, roof: COLOR.tile });
    const { front: wall } = wallsOf(frame, [middle - width / 2, middle + width / 2, front, 5]);
    for (const s of [0.09, width - 0.09]) addBrace(wall, [s, 9.7], [s, 11.5], COLOR.black, 0.2);
    for (const y of [9.95, 11.5]) addBrace(wall, [0, y], [width, y], COLOR.black, 0.18);
    addWindow(wall, [0.4, 10.05, width - 0.8, 1.35], [4, 2]);
  }

  /** Raise the big timbered gable at the downstream end of the house. */
  function addHouseGable([from, width], [brickTop, eaves]) {
    const front = -0.35;
    const ridge = 14.2;
    addGabledRange(frame, { from, width, front, depth: 5.5, eaves, ridge, roof: COLOR.tile });
    const { front: wall, left, right } = wallsOf(frame, [from, from + width, front, 5.5]);
    for (const side of [wall, left, right])
      cladStrip(side, [0, brickTop], surfaces.brick, COLOR.brick, 0.015);
    const half = width / 2;
    const heightAt = (s) => eaves + (ridge - eaves) * (1 - Math.abs(s - half) / half) - 0.25;
    for (const [low, high] of [
      [eaves + 0.75, eaves + 0.75],
      [eaves + 2.85, eaves + 2.85],
    ]) {
      const reach = half * (1 - (low - eaves + 0.25) / (ridge - eaves));
      addBrace(wall, [half - reach, low], [half + reach, high], COLOR.black, 0.18);
    }
    for (const s of [half - 1.35, half, half + 1.35])
      addBrace(wall, [s, eaves + 0.1], [s, heightAt(s)], COLOR.black, 0.18);
    for (const side of [-1, 1])
      for (const step of [1.75, 2.35, 2.95])
        addBrace(
          wall,
          [half + side * step, heightAt(half + step)],
          [half + side * (step - 0.95), eaves + 0.75],
          COLOR.black,
          0.13,
        );
    for (const s of [half - 1.22, half + 0.12])
      addWindow(wall, [s, eaves + 0.95, 1.1, 1.75], [2, 3]);
    return wall;
  }

  /** Fit the house's first floor with tall white windows and doors to the terrace between stone dressings, and a bay under a red roof. */
  function dressFirstFloor(front, top) {
    addBar(front, [0, front.length], [top - 0.25, top], [0, 0.12], COLOR.stone);
    addWindow(front, [1.5, 3.7, 1, 2.3], [2, 4]);
    addWindow(front, [3.5, 3.7, 2.2, 2.3], [4, 4]);
    addWindow(front, [6.6, 3.7, 1, 2.3], [2, 4]);
    for (const s of [8.9, 14.4]) addBar(front, [s, s + 0.4], [3.1, top], [0, 0.1], COLOR.white);
    addWindow(front, [10.4, 3.2, 2.5, 2.4], [4, 3]);
    addBar(front, [10.1, 13.2], [5.65, 5.95], [0, 0.35], COLOR.white);
    const bay = [17.4, 21.4, -1.3, 0];
    addMass(frame, bay, [3.1, 5.7], surfaces.render, COLOR.white);
    const { front: bayFront, left, right } = wallsOf(frame, bay);
    addWindow(bayFront, [0.3, 3.3, 3.4, 2.1], [6, 3]);
    for (const wall of [left, right]) addWindow(wall, [0.15, 3.3, 1, 2.1], [2, 3]);
    addTaper(frame, [[17.1, 21.7, -1.6, 0], 5.65], [[17.9, 20.9, -0.4, 0], 6.5], COLOR.redTile);
  }

  /** Build the glazed veranda along the front, on white steel trees, with a terrace behind glass above it and a screen before it. */
  function addVeranda() {
    const [left, right] = [0.6, 23.4];
    const [canopy, edge, columns] = [2.95, -6, -4.7];
    const { front } = wallsOf(frame, [0.2, 23.2, 0, 1]);
    for (const middle of [4.2, 9.2, 14, 18.8])
      addArchedWindow(front, middle, 0.15, [3.5, 1.5, 2.25], 6);
    addMass(frame, [left, right, edge, 0], [canopy, canopy + 0.09], surfaces.plain, COLOR.steel);
    addMass(
      frame,
      [6, right, -3.5, 0],
      [canopy + 0.09, canopy + 0.25],
      surfaces.plain,
      COLOR.steel,
      PALETTE.paving,
    );
    const trees = createWall(frame, [left, columns], [right, columns]);
    const count = 5;
    for (let i = 0; i < count; i++) {
      const s = 2.6 + (i * (trees.length - 3.2)) / (count - 1);
      addBar(trees, [s - 0.09, s + 0.09], [0, 1.9], [-0.09, 0.09], COLOR.steel);
      for (const side of [-1, 1]) {
        const curve = [
          [s, 1.75],
          [s + side * 0.35, 2.4],
          [s + side * 1.1, 2.75],
          [s + side * 2.5, 2.92],
        ];
        curve.slice(1).forEach((point, k) => addBrace(trees, curve[k], point, COLOR.steel, 0.17));
      }
    }
    const balustrade = createWall(frame, [6, -3.45], [right, -3.45]);
    const glass = [canopy + 0.25, canopy + 1.35];
    cladStrip(balustrade, glass, surfaces.plain, COLOR.frosted);
    cladStrip(createWall(frame, [6, 0], [6, -3.45]), glass, surfaces.plain, COLOR.frosted);
    addBar(
      balustrade,
      [0, balustrade.length],
      [glass[1], glass[1] + 0.06],
      [-0.05, 0.05],
      COLOR.steel,
    );
    const screen = createWall(frame, [-0.8, -7.4], [21.5, -7.4]);
    cladStrip(screen, [0, 1.35], surfaces.plain, COLOR.screen);
    for (let s = 0; s <= screen.length; s += 1.86)
      addBar(screen, [s - 0.03, s + 0.03], [0, 1.45], [-0.03, 0.03], 0x3b5b52);
    addMass(frame, [15.47, 15.53, -2.03, -1.97], [3.2, 5.4], surfaces.plain, COLOR.dark);
    addTaper(frame, [[13.9, 17.1, -3.6, -0.4], 5.15], [[15.4, 15.6, -2.1, -1.9], 5.75], COLOR.dark);
  }

  /** Build the house: brick for two floors, timbered in diamonds above, under a steep roof with dormers, a gable and chimneys. */
  function addHouse() {
    const rect = [0.2, 23.2, 0, 11];
    const [brickTop, eaves] = [6.3, 9.3];
    addMass(frame, rect, [-1, brickTop], surfaces.brick, COLOR.brick);
    addMass(frame, rect, [brickTop, eaves], surfaces.render, COLOR.white);
    addLongRoof(rect, { eaves, ridge: 13.8, color: COLOR.tile });
    const { front, left, right } = wallsOf(frame, rect);
    for (const wall of [left, right]) {
      const gable = [
        [0, eaves],
        [wall.length, eaves],
        [wall.length / 2, 13.7],
      ];
      clad(wall, gable, surfaces.render, COLOR.white);
      addDiamonds(wall, [0, wall.length], [brickTop + 0.1, eaves - 0.05], 2.2);
      for (const foot of [gable[0], gable[1]]) addBrace(wall, foot, gable[2], COLOR.black, 0.35);
    }
    const band = [brickTop + 0.45, eaves - 0.1];
    const gableSpan = [15.1, 8.1];
    const gable = addHouseGable(gableSpan, [brickTop, eaves]);
    for (const [wall, spans, windows] of [
      [
        front,
        [
          [0, 3.2],
          [5.8, 10.4],
          [13, 15],
        ],
        [
          [3.3, 2.4],
          [10.5, 2.4],
        ],
      ],
      [
        gable,
        [
          [0, 2.6],
          [5.5, 8.1],
        ],
        [[2.8, 2.5]],
      ],
    ]) {
      for (const span of spans) addDiamonds(wall, span, band, 2.1);
      for (const [from, width] of windows) {
        addWindow(wall, [from, band[0] + 0.15, width, 1.95], [4, 3]);
        for (const y of band)
          addBrace(wall, [from - 0.2, y], [from + width + 0.2, y], COLOR.black, 0.22);
      }
    }
    dressFirstFloor(front, brickTop);
    for (const middle of [4.5, 11.7]) addHouseDormer(middle);
    addChimney([1.4, 6.6], [2.9, 1.1], [9, 15], 6);
    addChimney([15.2, 6.4], [1.1, 1.1], [11, 16.2], 2);
    addChimney([18.6, 8.6], [1, 1], [11, 15.4], 2);
    addVeranda();
    const rear = [0.2, 23.2, 11, 18.7];
    addMass(frame, rear, [0, 8.4], surfaces.brick, COLOR.brick);
    addSlopedRoof(frame, rear, { eaves: 8.4, crown: 11.2, inset: 3.4, color: COLOR.tile });
    const { back } = wallsOf(frame, rear);
    for (let i = 0; i < 6; i++)
      for (const y of [1, 4.8]) addWindow(back, [1 + i * 3.75, y, 1.9, 2.1], [3, 3]);
  }

  /** Paint a black clock with gold hours and hands on a wall. */
  function addClock(wall, [middle, level], radius) {
    const disc = (size) =>
      Array.from({ length: 16 }, (_, i) => {
        const angle = (i / 16) * Math.PI * 2;
        return [middle + Math.cos(angle) * size, level + Math.sin(angle) * size];
      });
    clad(wall, disc(radius), surfaces.plain, COLOR.gold, 0.1);
    clad(wall, disc(radius * 0.88), surfaces.plain, COLOR.dark, 0.115);
    const hand = (angle, from, to, half) => {
      const [dx, dy] = [Math.sin(angle), Math.cos(angle)];
      const corners = [
        [from, -half],
        [to, -half],
        [to, half],
        [from, half],
      ].map(([along, aside]) => [
        middle + (dx * along + dy * aside) * radius,
        level + (dy * along - dx * aside) * radius,
      ]);
      clad(wall, corners, surfaces.plain, COLOR.gold, 0.13);
    };
    for (let hour = 0; hour < 12; hour++) hand((hour / 6) * Math.PI, 0.62, 0.82, 0.05);
    hand(1.75 * Math.PI, 0, 0.42, 0.06);
    hand(0.45 * Math.PI, 0, 0.6, 0.045);
  }

  /** Raise the slim timbered clock tower, under a flared roof like a tea caddy's lid. */
  function addTower([u, v]) {
    const square = (half) => [u - half, u + half, v - half, v + half];
    const half = 1.75;
    const eaves = 21.2;
    addMass(frame, square(half), [8, eaves], surfaces.render, COLOR.white);
    const walls = wallsOf(frame, square(half));
    for (const wall of Object.values(walls)) {
      const { length } = wall;
      const third = length / 3;
      for (const [low, high] of [
        [12.3, 13.45],
        [13.45, 14.6],
        [14.6, 15.75],
      ])
        addDiamonds(wall, [0.1, length - 0.1], [low, high], third, 0.13);
      for (const s of [third, third * 2]) addBrace(wall, [s, 15.75], [s, eaves], COLOR.black, 0.17);
      for (const y of [19.15, eaves - 0.1]) addBrace(wall, [0, y], [length, y], COLOR.black, 0.24);
      addWindow(wall, [third + 0.12, 16.4, third - 0.24, 2.5], [2, 5]);
      for (const s of [0, third * 2])
        for (const [low, high] of [
          [19.15, 20.1],
          [20.1, eaves - 0.1],
        ])
          addDiamond(wall, [s + 0.12, s + third - 0.05], [low, high], 0.09);
      for (const [from, to] of [
        [0, 0.24],
        [length - 0.24, length],
      ])
        addBar(wall, [from, to], [8, eaves], [-0.05, 0.09], COLOR.black);
      const rail = [third - 0.35, third * 2 + 0.35];
      addBar(wall, rail, [16.15, 16.25], [0, 0.55], COLOR.black);
      addBar(wall, rail, [17.15, 17.22], [0.48, 0.55], COLOR.black);
      for (let i = 0; i <= 6; i++) {
        const s = lerpTo(rail[0], rail[1], i / 6);
        addBar(wall, [s - 0.02, s + 0.02], [16.25, 17.15], [0.5, 0.54], COLOR.black);
      }
    }
    addClock(walls.front, [walls.front.length / 2, 20.15], 0.68);
    addMass(frame, square(3.05), [eaves - 0.12, eaves + 0.06], surfaces.plain, COLOR.black);
    addMass(frame, square(2.2), [eaves - 0.4, eaves - 0.1], surfaces.plain, COLOR.black);
    const lid = [
      [3.1, eaves + 0.04],
      [2.35, eaves + 0.6],
      [1.6, eaves + 1.5],
      [1.02, eaves + 2.6],
      [0.66, eaves + 3.6],
    ];
    for (let i = 1; i < lid.length; i++) {
      const [[lowHalf, low], [highHalf, high]] = [lid[i - 1], lid[i]];
      addTaper(frame, [square(lowHalf), low], [square(highHalf), high], COLOR.towerRoof);
    }
    addMass(frame, square(0.72), [eaves + 3.55, eaves + 3.72], surfaces.plain, COLOR.black);
    addMass(frame, square(0.46), [eaves + 3.7, eaves + 4.35], surfaces.plain, COLOR.black);
    addMass(frame, square(0.66), [eaves + 4.35, eaves + 4.48], surfaces.plain, COLOR.black);
    addTaper(frame, [square(0.62), eaves + 4.48], [square(0.08), eaves + 4.95], COLOR.black);
    addMass(frame, square(0.05), [eaves + 4.9, eaves + 5.5], surfaces.plain, COLOR.black);
  }

  /** Raise a white dormer with a hipped roof of mossy tiles. */
  function addHippedDormer([middle, front], [foot, height], color) {
    const half = 1.05;
    const rect = [middle - half, middle + half, front, front + 3.4];
    addMass(frame, rect, [foot, foot + height], surfaces.plain, COLOR.white);
    addWindow(
      wallsOf(frame, rect).front,
      [0.28, foot + 0.12, half * 2 - 0.56, height - 0.24],
      [4, 3],
    );
    const eaves = [middle - half - 0.3, middle + half + 0.3, front - 0.35, front + 3.4];
    const top = foot + height;
    addTaper(
      frame,
      [eaves, top - 0.03],
      [[middle - 0.05, middle + 0.05, front + 1.4, front + 3.4], top + 1.1],
      color,
    );
  }

  /** Dress one side of the river block with arched windows below and groups of tall ones above, between piers. */
  function dressRiverBlock(wall, bays, [sill, cornice]) {
    const pier = 0.75;
    const bay = (wall.length - pier) / bays;
    for (let i = 0; i <= bays; i++) {
      const sides = [i * bay, i * bay + pier];
      addBar(wall, sides, [-1, 3.7], [0, 0.5], COLOR.brick, surfaces.brick);
      addBar(wall, sides, [3.7, 3.95], [0, 0.55], COLOR.stone);
      addBar(wall, sides, [3.95, 6.9], [0, 0.4], COLOR.brick, surfaces.brick);
      addBar(wall, sides, [6.9, 7.15], [0, 0.45], COLOR.stone);
      addBar(wall, sides, [7.15, cornice], [0, 0.2], COLOR.brick, surfaces.brick);
      addBar(wall, sides, [cornice, cornice + 1.15], [-0.5, 0.2], COLOR.brick, surfaces.brick);
      addBar(wall, sides, [cornice + 1.15, cornice + 1.3], [-0.55, 0.26], COLOR.stone);
      if (i === bays) continue;
      const middle = i * bay + pier + (bay - pier) / 2;
      const window = Math.min(4.1, (bay - pier) * 0.76);
      addArchedWindow(wall, middle, 0.3, [window, 1.35, 2.55], 5);
      addHood(wall, middle, 0.3, [window + 0.9, 1.35, 3.05], COLOR.stone);
      addBar(wall, [sides[1], i * bay + bay], [sill - 0.18, sill], [0, 0.12], COLOR.stone);
      const [narrow, wide] = [0.88, 1.75];
      const offset = Math.min(2.15, (bay - pier) / 2 - narrow / 2 - 0.15);
      addWindow(wall, [middle - wide / 2, sill, wide, 2.95], [4, 5]);
      for (const side of [-1, 1])
        addWindow(wall, [middle + side * offset - narrow / 2, sill, narrow, 2.95], [2, 5]);
      addPiercedBalustrade(wall, [sides[1], i * bay + bay], cornice + 0.2);
    }
    addBar(wall, [0, wall.length], [cornice - 0.12, cornice + 0.12], [-0.1, 0.42], COLOR.stone);
  }

  /** Build the wide brick block nearest the river, and the taller range with a long mossy roof behind it. */
  function addRiverBlock() {
    const rect = [23.9, 43.1, -9, 4.6];
    const [sill, cornice] = [4.5, 8];
    addMass(frame, rect, [-1, cornice], surfaces.brick, COLOR.brick, PALETTE.gravel);
    const { front, left, right } = wallsOf(frame, rect);
    dressRiverBlock(front, 3, [sill, cornice]);
    dressRiverBlock(right, 2, [sill, cornice]);
    addBar(left, [0, left.length], [cornice - 0.12, cornice + 0.12], [-0.1, 0.42], COLOR.stone);
    addPiercedBalustrade(left, [5.5, left.length - 0.5], cornice + 0.2);
    addWindow(left, [left.length - 2.6, sill, 0.88, 2.95], [2, 5]);
    addLongRoof([25, 42, -7.9, 4.4], {
      eaves: cornice + 0.45,
      ridge: 12.5,
      hips: [4.4, 4.4],
      color: COLOR.moss,
    });
    for (const u of [29, 32.4, 34.9, 38.4]) addHippedDormer([u, -7.5], [9.05, 1.6], COLOR.moss);
    const range = [23.2, 40.8, 4.6, 15.5];
    addMass(frame, range, [-1, 11], surfaces.brick, COLOR.brick);
    addLongRoof(range, { eaves: 11, ridge: 15.6, hips: [5, 0], color: COLOR.oldMoss });
    for (const u of [28.6, 32, 34.8, 38.3]) addHippedDormer([u, 5.2], [11.2, 1.5], COLOR.oldMoss);
    const { back, right: end, left: start } = wallsOf(frame, range);
    clad(
      end,
      [
        [-0.1, 11],
        [end.length + 0.1, 11],
        [end.length / 2, 15.95],
      ],
      surfaces.brick,
      COLOR.brick,
      0.3,
    );
    for (const s of [-0.1, end.length + 0.1])
      addBrace(end, [s, 11.1], [end.length / 2, 16.05], COLOR.stone, 0.3);
    const finial = end.length / 2;
    addBar(end, [finial - 0.2, finial + 0.2], [15.9, 16.5], [0.05, 0.4], COLOR.stone);
    addBar(end, [finial - 0.07, finial + 0.07], [16.5, 17.7], [0.15, 0.3], COLOR.stone);
    for (const wall of [back, end])
      for (let i = 0; i < Math.floor(wall.length / 3.4); i++)
        for (const y of [1, 4.6, 8]) addWindow(wall, [1 + i * 3.4, y, 1.7, 2.2], [3, 3]);
    addWindow(start, [start.length - 2.2, 7.4, 1.6, 2.6], [3, 4]);
  }

  /** Build the little eight-sided summerhouse by the river past the school, glazed over a brick foot under a grey roof. */
  function addSummerhouse([u, v]) {
    const ring = (radius) =>
      Array.from({ length: 8 }, (_, i) => {
        const angle = ((i + 0.5) / 8) * Math.PI * 2;
        return [u - Math.cos(angle) * radius, v - Math.sin(angle) * radius];
      });
    for (const wall of wallsRound(frame, ring(1.75))) {
      cladStrip(wall, [-0.3, 1], surfaces.brick, COLOR.chapelBrick);
      cladStrip(wall, [1, 3.2], surfaces.plain, COLOR.white);
      addWindow(wall, [0.12, 1.1, wall.length - 0.24, 1.9], [2, 3]);
    }
    addPointedRoof(frame, ring(2.15), 3.1, [u, v], 4.9, COLOR.greyRoof);
    addMass(
      frame,
      [u - 0.07, u + 0.07, v - 0.07, v + 0.07],
      [4.9, 5.7],
      surfaces.plain,
      COLOR.greyRoof,
    );
  }

  /** Build the low flat-topped brick range that joins the summerhouse to the school, and the cream wall behind it. */
  function addGardenRoom() {
    const rect = [44.4, 51.4, -8.2, -2.4];
    addMass(frame, rect, [-0.3, 2.9], surfaces.brick, COLOR.chapelBrick, COLOR.greyRoof);
    const { front } = wallsOf(frame, rect);
    addBar(front, [0, front.length], [2.75, 2.95], [-0.1, 0.12], COLOR.stone);
    addWindow(front, [1.2, 0.9, 1.5, 1.4], [3, 2]);
    addWindow(front, [3.7, 0.05, 1, 2.1], [2, 3]);
    addMass(frame, [43.6, 57, 0.6, 1], [-0.3, 3.1], surfaces.render, 0xe0d3a6);
  }

  /** Pave the ground before the school. */
  function addForecourt() {
    for (const rect of [
      [-0.5, 23.9, -8.6, 0],
      [23.9, 43.2, -11.6, -9],
    ]) {
      const [u0, u1, v0, v1] = rect;
      const corners = [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1],
      ];
      addDeck(frame, corners, 0.06, PALETTE.paving, surfaces.render);
    }
  }

  addChapel();
  addSouthRanges();
  addHouse();
  addTower([9.6, 9.2]);
  addRiverBlock();
  addForecourt();
  addGardenRoom();
  addSummerhouse([52.5, -8.6]);
};
