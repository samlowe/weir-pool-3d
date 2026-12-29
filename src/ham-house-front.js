/*
 * Ham House itself, as it looks from the river: three storeys of dark brick with stone dressings, between two wings that each end in a bay
 * with canted sides. The outline is OpenStreetMap's. Heights, windows and niches are measured from a photograph taken on the drive, using
 * the outline's width as the scale. The back and the far ends are plain, as nobody on the water sees them.
 */
WeirPool.hamHouseFront = (() => {
  /** The id in OpenStreetMap of the house. */
  const ID = "28410119";
  /** The middle of the front's recessed part, as [x, z], and the way to the right along it as seen from the river. */
  const PLACE = { origin: [408.85, -1587.7], right: [-0.92448, 0.38123] };
  const [EAVES, CORNICE, PITCH] = [10.9, 0.45, 0.56];
  /** The height of the foot of each string course, over the ground and first floors. */
  const STRINGS = [3.85, 7.5];
  const NICHE = { middle: 4.55, half: [0.36, 0.48] };
  /** The foot and height of the windows of each floor. */
  const FLOORS = [
    [1.55, 1.95],
    [5.15, 2.05],
    [8.8, 1.45],
  ];
  const [BRICK, STONE, SLATE, LEAD, BUST] = [0x927060, 0xc4b598, 0x7b838d, 0x5c5f62, 0x8d8a82];
  const [CHIMNEY_BRICK, DOOR, WHITE, SHADE] = [0xa07a5a, 0x6a3a2c, 0xf1f1ea, 0x4a3029];
  /**
   * The outline from the left end of the front to its right end and on round the back, in metres right of the middle and inland. A wall
   * runs from each corner to the next, with so many columns of windows, and niches under those of the first floor if hasNiches.
   */
  const CORNERS = [
    { at: [-17.4, 0.1] },
    { at: [-17.4, -7.6] },
    { at: [-16.6, -7.6], columns: 1, hasNiches: true },
    { at: [-15, -9.5], columns: 1, hasNiches: true },
    { at: [-11.9, -9.5], columns: 1, hasNiches: true },
    { at: [-10.3, -7.7] },
    { at: [-9.1, -7.7] },
    { at: [-9.1, -5.1], columns: 1, hasNiches: true },
    { at: [-5.2, -5.1], columns: 2 },
    { at: [-5.2, 0], columns: 5, hasNiches: true, hasDoor: true },
    { at: [5.2, 0], columns: 2 },
    { at: [5.2, -5.1], columns: 1, hasNiches: true },
    { at: [9.1, -5.1] },
    { at: [9.1, -7.7] },
    { at: [10.3, -7.7], columns: 1, hasNiches: true },
    { at: [11.9, -9.5], columns: 1, hasNiches: true },
    { at: [15, -9.5], columns: 1, hasNiches: true },
    { at: [16.6, -7.6] },
    { at: [17.5, -7.6], columns: 3 },
    { at: [17.5, 3.2], columns: 2 },
    { at: [22.8, 3.2] },
    { at: [22.9, 17.9], isBack: true },
    { at: [-22.9, 17.5] },
    { at: [-22.8, 7.1] },
    { at: [-20.2, 7.1] },
    { at: [-20.2, 0.1], columns: 1 },
  ];
  /** Each range that has a roof of its own, as [left, right, front, back], and metres that its slopes run back. */
  const ROOFS = [
    [[-17.4, 17.5, 0, 17.5], 5.4],
    [[-17.4, -5.2, -5.1, 9], 5.4],
    [[5.2, 17.5, -5.1, 9], 5.4],
    [[-17.4, -9.1, -7.7, 3], 4],
    [[9.1, 17.5, -7.7, 3], 4],
    [[-22.9, 22.9, 7.1, 17.7], 5.2],
    [[-20.2, -12, 0.1, 12], 4],
    [[12, 22.9, 3.2, 14], 5],
  ];
  const CHIMNEYS = [
    [-3.5, 0.52],
    [0.2, 0.7],
    [4, 0.52],
  ];
  const CHIMNEY_TOP = 15.9;

  /** List points round an ellipse on a wall, by its middle and half its width and height, anticlockwise. */
  const ovalAt = ([s, y], [half, tall]) =>
    Array.from({ length: 12 }, (_, i) => {
      const angle = (i / 12) * Math.PI * 2;
      return [s + Math.cos(angle) * half, y + Math.sin(angle) * tall];
    });

  /**
   * Set an oval niche in a wall: a stone rim round a dark hollow, with a plain grey bust in it.
   * @param {object} kit From createBuildingKit.
   * @param {object} wall From its createWall.
   * @param {number[]} middle Metres along the wall and up it.
   * @param {number[]} half Half the width and height of the hollow.
   */
  function addNiche({ clad, surfaces }, wall, [s, y], [half, tall]) {
    const oval = (middle, size, color, out) =>
      clad(wall, ovalAt(middle, size), surfaces.plain, color, out);
    oval([s, y], [half + 0.13, tall + 0.13], STONE, 0.04);
    oval([s, y], [half, tall], SHADE, 0.05);
    oval([s, y - tall * 0.5], [half * 0.68, tall * 0.42], BUST, 0.07);
    oval([s, y + tall * 0.18], [half * 0.36, tall * 0.4], BUST, 0.09);
  }

  /**
   * Build the house.
   * @param {object} kit From createBuildingKit.
   */
  function addTo(kit) {
    const { surfaces, createFrame, createWall, cladStrip, clad, addBar, addPatch } = kit;
    const { addOpening, addSlopedRoof, addChimney, addPanel, addMass, archOf } = kit;
    const frame = createFrame(PLACE.origin, PLACE.right);
    const cornerAt = (i) => CORNERS[(i + CORNERS.length) % CORNERS.length].at;
    const wallFrom = (i) => createWall(frame, cornerAt(i), cornerAt(i + 1));
    /** Find how sharply the outline turns at a corner: 1 is a right angle outwards, and less than 0 is inwards. */
    const turnAt = (i) => {
      const [[ax, ay], [bx, by], [cx, cy]] = [i - 1, i, i + 1].map(cornerAt);
      const size = Math.hypot(bx - ax, by - ay) * Math.hypot(cx - bx, cy - by);
      return ((bx - ax) * (cy - by) - (by - ay) * (cx - bx)) / size;
    };

    /** Set a sash window of twelve panes in a stone surround, by its middle, foot, width and height. */
    function addWindow(wall, middle, foot, width, height) {
      const from = middle - width / 2;
      const rim = 0.13;
      addPatch(
        wall,
        [from - rim, foot - rim, width + rim * 2, height + rim * 2],
        surfaces.plain,
        STONE,
        0.03,
      );
      addBar(wall, [from - 0.2, from + width + 0.2], [foot - 0.2, foot - 0.08], [0, 0.12], STONE);
      addOpening(wall, "sash", [from, foot, width, height], 0.05);
      const bar = 0.035;
      for (const share of [1 / 3, 2 / 3])
        addPatch(
          wall,
          [from + width * share - bar / 2, foot, bar, height],
          surfaces.plain,
          WHITE,
          0.07,
        );
      for (const share of [0.25, 0.75])
        addPatch(
          wall,
          [from, foot + height * share - bar / 2, width, bar],
          surfaces.plain,
          WHITE,
          0.07,
        );
    }

    /** Fill a wall with its columns of windows and its niches, leaving room for the door. */
    function addColumns(wall, { columns = 0, hasNiches, hasDoor }) {
      const spacing = wall.length / columns;
      const width = Math.min(1.12, wall.length * 0.42);
      for (let i = 0; i < columns; i++) {
        const middle = spacing * (i + 0.5);
        const isOverDoor = hasDoor && i === (columns - 1) / 2;
        FLOORS.forEach(([foot, height], floor) => {
          if (!(isOverDoor && floor === 0)) addWindow(wall, middle, foot, width, height);
        });
        if (hasNiches && !isOverDoor) addNiche(kit, wall, [middle, NICHE.middle], NICHE.half);
      }
    }

    /** Run the string courses and the cornice with its small blocks along a wall, round the corners at its ends. */
    function addCourses(wall, i) {
      const [startOut, endOut] = [i, i + 1].map((corner) => (turnAt(corner) > 0.1 ? 1 : 0));
      const span = (out) => [-startOut * out, wall.length + endOut * out];
      for (const y of STRINGS) addBar(wall, span(0.08), [y, y + 0.2], [0, 0.08], STONE);
      addBar(wall, span(0.06), [0, 0.5], [0, 0.06], STONE);
      addBar(wall, span(0.14), [EAVES - CORNICE, EAVES - 0.26], [0, 0.14], STONE);
      addBar(wall, span(0.46), [EAVES - 0.16, EAVES + 0.02], [0, 0.46], STONE);
      const blocks = Math.max(1, Math.round(wall.length / 0.5));
      for (let block = 0; block < blocks; block++) {
        const s = ((block + 0.5) / blocks) * wall.length;
        addBar(wall, [s - 0.09, s + 0.09], [EAVES - 0.28, EAVES - 0.16], [0, 0.38], STONE);
      }
    }

    /** Bond long and short stones up both sides of a square corner. */
    function addQuoins(i) {
      const [before, after] = [wallFrom(i - 1), wallFrom(i)];
      const [stone, courses] = [0.34, Math.floor((EAVES - CORNICE - 0.5) / 0.34)];
      for (let course = 0; course < courses; course++) {
        const rise = [0.52 + course * stone, 0.49 + (course + 1) * stone];
        const [near, far] = course % 2 ? [0.46, 0.26] : [0.26, 0.46];
        addBar(before, [before.length - near, before.length + 0.04], rise, [0, 0.04], STONE);
        addBar(after, [-0.04, far], rise, [0, 0.04], STONE);
      }
    }

    /** Slope a roof over the canted bay at the end of a wing, from its three sides up to a point. */
    function roofBay(side) {
      const eaves = [
        [9.6, -7.2],
        [10.1, -8.1],
        [11.7, -10],
        [15.2, -10],
        [16.9, -8.1],
        [17.4, -7.2],
      ].map(([u, v]) => [u * side, v]);
      const peak = frame.at(13.35 * side, EAVES + 4 * PITCH, -3.6);
      eaves.slice(1).forEach(([u1, v1], i) => {
        const [u0, v0] = eaves[i];
        const along = Math.hypot(u1 - u0, v1 - v0);
        const corners = [frame.at(u0, EAVES, v0), frame.at(u1, EAVES, v1), peak];
        const uvs = [
          [0, 0],
          [along, 0],
          [along / 2, 5.4],
        ];
        addPanel(
          surfaces.roof,
          side > 0 ? corners : [corners[1], corners[0], peak],
          side > 0 ? uvs : [uvs[1], uvs[0], uvs[2]],
          SLATE,
        );
      });
    }

    /** Build the doorcase in the middle of the recessed front: a stone frame with a ledge, a round-headed door and steps up to it. */
    function addDoorcase(wall) {
      const middle = wall.length / 2;
      const bar = (from, to, rise, out, color = STONE) =>
        addBar(wall, [middle + from, middle + to], rise, [0, out], color);
      addPatch(wall, [middle - 1.4, 0.4, 2.8, 3.5], surfaces.plain, 0xd4cab4, 0.09);
      for (const side of [-1, 1]) {
        bar(side * 1.2 - 0.17, side * 1.2 + 0.17, [0.4, 3.45], 0.3);
        bar(side * 1.2 - 0.24, side * 1.2 + 0.24, [0.4, 0.75], 0.36);
        bar(side * 1.2 - 0.24, side * 1.2 + 0.24, [3.25, 3.45], 0.36);
      }
      bar(-1.5, 1.5, [3.45, 3.8], 0.34);
      bar(-1.65, 1.65, [3.8, 4], 0.5);
      clad(wall, archOf(middle, 0.4, 1.7, 2.5), surfaces.plain, STONE, 0.11);
      clad(wall, archOf(middle, 0.4, 1.3, 2.25), surfaces.plain, DOOR, 0.13);
      for (const [half, top, out] of [
        [1.5, 0.4, 0.7],
        [1.7, 0.27, 1.1],
        [1.9, 0.13, 1.5],
      ])
        bar(-half, half, [0, top], out, 0xb9b1a1);
    }

    CORNERS.forEach((corner, i) => {
      const wall = wallFrom(i);
      cladStrip(wall, [0, EAVES], surfaces.brick, BRICK);
      if (corner.isBack) return;
      addCourses(wall, i);
      addColumns(wall, corner);
      if (corner.hasDoor) addDoorcase(wall);
      if (turnAt(i) > 0.9) addQuoins(i);
    });
    for (const [rect, inset] of ROOFS)
      addSlopedRoof(frame, rect, {
        eaves: EAVES,
        crown: EAVES + inset * PITCH,
        inset,
        color: SLATE,
      });
    for (const side of [-1, 1]) roofBay(side);
    const ridge = EAVES + 5.4 * PITCH;
    addMass(frame, [-12.1, 12.2, 5.3, 5.5], [ridge - 0.05, ridge + 0.1], surfaces.plain, LEAD);
    for (const [middle, half] of CHIMNEYS)
      addChimney(frame, [middle - half, middle + half, 7, 9.2], [ridge - 0.3, CHIMNEY_TOP], {
        pots: 0,
        color: CHIMNEY_BRICK,
      });
  }

  return { ID, PLACE, STONE, BRICK, addTo, addNiche };
})();
