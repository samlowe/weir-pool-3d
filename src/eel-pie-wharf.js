/*
 * The working end of Eel Pie Island on the Twickenham side: the two long buildings of Phoenix Wharf, the big sheet-steel shed beside
 * them, and the open yard with its crane. Footprints are from OpenStreetMap. The two fronts, the quay and what lies along it are after a
 * photograph from the river; which footprint is which of the two is a close reading of it, not certain. The shed's front is plain.
 */

/** Ids in OpenStreetMap of the buildings that this file builds. */
WeirPool.EEL_PIE_WHARF_IDS = [284926913, 284926914, 284926915, 284926916];

/**
 * Build the wharf and its yard.
 * @param {object} kit From createBuildingKit.
 */
WeirPool.addEelPieWharf = (kit) => {
  const { COLOR, surfaces, createFrame, createWall, wallsOf, clad, cladStrip, addDeck, addMass } =
    kit;
  const { addBar, addOpening, addRailing, addGabledRange, addSheetRoof, addBrace } = kit;
  const DARK = 0x1f2426;
  const [BOARDS, SHEET, RIB, SHED_WALL] = [0x9a7f62, 0x7f878a, 0x70787b, 0x9fa9a8];

  /** Fill the half circle of a window on a wall, by its middle, foot and radius, with white glazing bars. */
  function addFanlight(wall, middle, foot, radius) {
    const at = (i, size) => [
      middle + Math.cos((i / 10) * Math.PI) * size,
      foot + Math.sin((i / 10) * Math.PI) * size,
    ];
    const arc = (size) => Array.from({ length: 11 }, (_, i) => at(i, size));
    clad(wall, arc(radius + 0.12), surfaces.plain, COLOR.white, 0.04);
    clad(wall, arc(radius), surfaces.plain, 0x46565d, 0.06);
    for (const i of [2, 4, 5, 6, 8])
      addBrace(wall, [middle, foot], at(i, radius), COLOR.white, 0.06);
  }

  /** Build the wharf's eastern block, with a half-round window over wide glazing and a gallery down its west side. */
  function addFanlightBlock() {
    const frame = createFrame([-253.7, -1773], [-6.7, 3.1]);
    const shape = { from: 0, width: 7.4, front: 0, depth: 28.6, eaves: 5.2, ridge: 7.6 };
    addGabledRange(frame, { ...shape, surface: surfaces.timber, color: BOARDS, trim: COLOR.white });
    addSheetRoof(frame, shape, SHEET, RIB);
    const { front, right } = wallsOf(frame, [0, 7.4, 0, 28.6]);
    addOpening(front, "glazing", [0.7, 0.15, 6, 2.4]);
    addOpening(front, "ribbon", [0.9, 2.9, 5.6, 1.5]);
    addFanlight(front, 3.7, 4.9, 1.35);
    for (let s = 1.5; s < 27; s += 4) {
      addOpening(right, "doors", [s, 2.85, 1.6, 2.1]);
      addOpening(right, "casement", [s, 0.7, 1.8, 1.3]);
    }
    addBar(right, [0, 28.6], [2.6, 2.8], [0, 1.1], 0x6c5b49);
    addRailing(
      frame,
      [
        [8.5, 0],
        [8.5, 28.6],
      ],
      2.8,
      COLOR.white,
    );
  }

  /** Build the wharf's western block, with a glazed gable and a balcony over a wide dark opening. */
  function addGlazedBlock() {
    const frame = createFrame([-263.9, -1773], [-7.8, 3.3]);
    const shape = { from: 0, width: 8.4, front: 0, depth: 32.7, eaves: 5.9, ridge: 8.6 };
    addGabledRange(frame, { ...shape, surface: surfaces.timber, color: BOARDS, trim: COLOR.white });
    addSheetRoof(frame, shape, SHEET, RIB);
    const { front, right } = wallsOf(frame, [0, 8.4, 0, 32.7]);
    clad(
      front,
      [
        [0.7, 0],
        [7.7, 0],
        [7.7, 2.7],
        [0.7, 2.7],
      ],
      surfaces.plain,
      DARK,
      0.03,
    );
    addOpening(front, "glazing", [0.9, 3.1, 6.6, 2.5]);
    addOpening(front, "gable", [1.9, 5.7, 4.6, 1.7]);
    addBar(front, [0.3, 8.1], [2.85, 3.02], [0, 1.4], COLOR.white);
    addDeck(
      frame,
      [
        [0.3, -1.4],
        [8.1, -1.4],
        [8.1, 0],
        [0.3, 0],
      ],
      3.04,
      COLOR.deck,
    );
    addRailing(
      frame,
      [
        [0.3, 0],
        [0.3, -1.4],
        [8.1, -1.4],
        [8.1, 0],
      ],
      3.04,
      COLOR.white,
    );
    for (let s = 2; s < 31; s += 4.2) addOpening(right, "casement", [s, 3.4, 1.8, 1.4]);
  }

  /** Build the slipway company's shed: three bays under sheet roofs, two of them open to the water. */
  function addShed() {
    const frame = createFrame([-280.3, -1765.7], [-34.9, 15]);
    const bay = 38 / 3;
    for (let i = 0; i < 3; i++) {
      const shape = {
        from: i * bay,
        width: bay,
        front: 0.2,
        depth: i ? 38.9 : 33,
        eaves: 5.6,
        ridge: 8,
      };
      addGabledRange(frame, { ...shape, surface: surfaces.timber, color: SHED_WALL, trim: SHEET });
      addSheetRoof(frame, shape, i === 1 ? 0x8c9290 : SHEET, RIB);
      const wall = createWall(frame, [shape.from, 0.2], [shape.from + bay, 0.2]);
      const opening = [
        [1.4, -0.3],
        [bay - 1.4, -0.3],
        [bay - 1.4, 4.9],
        [1.4, 4.9],
      ];
      clad(wall, opening, surfaces.plain, i === 1 ? 0x59656a : DARK, 0.03);
      if (i === 1)
        for (let s = 2; s < bay - 1.6; s += 0.6)
          addBar(wall, [s, s + 0.06], [0, 4.85], [0.03, 0.07], 0x6b777c);
      addBar(wall, [1.2, bay - 1.2], [4.9, 5.1], [0, 0.12], RIB);
    }
  }

  /** Stand a blue crawler crane in the yard, its tall lattice jib leaning towards the wharf. */
  function addCrane() {
    const frame = createFrame([-241.5, -1774.5], [-0.9, 0.42]);
    const [BLUE, JIB_BLUE] = [0x2456a6, 0x2f62b4];
    for (const u of [-1.7, 1.1])
      addMass(frame, [u, u + 0.6, -2.4, 2.4], [0, 0.9], surfaces.plain, DARK);
    addMass(frame, [-1.5, 1.5, -2.2, 2.6], [0.9, 2.9], surfaces.plain, BLUE);
    const cab = [0.1, 1.5, -2.9, -1.4];
    addMass(frame, cab, [0.9, 3.3], surfaces.plain, BLUE);
    for (const side of Object.values(wallsOf(frame, cab)))
      cladStrip(side, [2, 3], surfaces.plain, 0x3c4c52, 0.02);
    const [foot, tip, bays] = [[0.6, 1.8], [4.2, 20], 16];
    const chord = (share, across) => [
      foot[0] + (tip[0] - foot[0]) * share + across,
      foot[1] + (tip[1] - foot[1]) * share,
    ];
    const widthAt = (share) => 0.45 * Math.min(1, share * 6 + 0.3, (1 - share) * 6 + 0.3);
    for (const v of [-1.2, -0.4]) {
      const jib = createWall(frame, [0, v], [6, v]);
      for (let i = 0; i < bays; i++) {
        const [from, to] = [i / bays, (i + 1) / bays];
        for (const side of [-1, 1])
          addBrace(
            jib,
            chord(from, side * widthAt(from)),
            chord(to, side * widthAt(to)),
            JIB_BLUE,
            0.13,
          );
        const side = i % 2 ? 1 : -1;
        addBrace(
          jib,
          chord(from, side * widthAt(from)),
          chord(to, -side * widthAt(to)),
          JIB_BLUE,
          0.07,
        );
      }
    }
    const rigging = createWall(frame, [-2, -0.8], [6, -0.8]);
    addBrace(rigging, [0.8, 2.9], [tip[0] + 2, tip[1]], DARK, 0.05);
    addBrace(rigging, [tip[0] + 2.1, tip[1]], [tip[0] + 2.12, 12], DARK, 0.05);
  }

  /** Put a store, a container and stacks of timber about the yard. */
  function addYardThings() {
    const frame = createFrame([-241.3, -1742.3], [-15.4, 7.6]);
    addMass(frame, [0, 17, 0, 5.1], [0, 3], surfaces.timber, 0x6f7f74, SHEET);
    const yard = createFrame([-236.4, -1768.5], [-0.9, 0.42]);
    addMass(yard, [0, 6, 0, 2.4], [0, 2.5], surfaces.timber, 0x3f6a8a, 0x3f6a8a);
    addMass(yard, [0.4, 3.6, 5, 6.2], [0, 0.9], surfaces.timber, 0x9a835f, 0xa58f6a);
    addMass(yard, [4.4, 6.8, 5.4, 6.6], [0, 0.6], surfaces.timber, 0x8a7452, 0x9a835f);
  }

  /** Stand a white timber frame like a pergola on the quay beside the glazed block, as wide as it is deep. */
  function addPergola() {
    const frame = createFrame([-263.9, -1773], [-7.8, 3.3]);
    const [from, to, front, back, height] = [9, 14, -3.4, 0.4, 3.1];
    const half = 0.08;
    const beam = (rect) =>
      addMass(frame, rect, [height - 0.16, height], surfaces.plain, COLOR.white);
    for (const v of [front, back]) beam([from - 0.3, to + 0.3, v - half, v + half]);
    for (let i = 0; i <= 4; i++) {
      const u = from + ((to - from) * i) / 4;
      beam([u - half, u + half, front - 0.3, back + 0.3]);
      for (const v of [front, back]) {
        const post = [u - half, u + half, v - half, v + half];
        addMass(frame, post, [0, height - 0.1], surfaces.plain, COLOR.white);
      }
    }
  }

  addFanlightBlock();
  addPergola();
  addGlazedBlock();
  addShed();
  addCrane();
  addYardThings();
};
