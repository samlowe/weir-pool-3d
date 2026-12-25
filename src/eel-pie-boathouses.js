/*
 * The boathouses on the Twickenham side of Eel Pie Island, down from the footbridge: a grey block of studios with three gables, a brick
 * boathouse at the head of a slipway, and the Twickenham Rowing Club. Footprints are from OpenStreetMap and fronts from photographs taken
 * from the river; heights are judged by eye from those, and the sides and backs are plain guesses.
 */

/** Ids in OpenStreetMap of the buildings that this file builds. */
WeirPool.EEL_PIE_BOATHOUSE_IDS = [584377139, 813726247, 284926920, 392359870];

/**
 * Build the boathouses.
 * @param {object} kit From createBuildingKit.
 */
WeirPool.addEelPieBoathouses = (kit) => {
  const { COLOR, surfaces, createFrame, createWall, wallsOf, clad, cladStrip, addDeck, addMass } =
    kit;
  const { addBar, addOpening, addRailing, addGabledRange, addSheetRoof, addRooflight, addBrace } =
    kit;
  const { crownOf, addVault, addTallPanes, addPanel, addSign } = kit;
  const DARK = 0x23272a;
  const [SHEET_GREY, SHEET_RIB, PALE_GREY] = [0x8b9296, 0x7a8185, 0xc9ccca];
  const [ORANGE_TILE, ORANGE_BRICK, DOOR_RED] = [0xb0694a, 0xa9654d, 0x9c2f2b];
  const CLUB_BLUE = 0x27407c;

  /** Stand square posts under a deck, by their [u, v] places, from a height below the ground to the deck. */
  function addPosts(frame, places, [low, high], color, half = 0.08) {
    for (const [u, v] of places)
      addMass(frame, [u - half, u + half, v - half, v + half], [low, high], surfaces.plain, color);
  }

  /** Colours of the grey block's weathered boards, metal and slates, and the glass in its roof. */
  const [WEATHERED, STEEL, SLATE, ROOF_GLASS] = [0x858a8b, 0x747c82, 0x66727f, 0x26323a];

  /** Build the grey block, whose three gables face the river across a railed deck, joined by a link with a half-round window. */
  function addStudios() {
    const frame = createFrame([-415.9, -1720.9], [-18.5, 14.5]);
    const gables = [
      { from: 0, width: 6.4, front: 0, depth: 19.7, eaves: 3.8, ridge: 7.7 },
      { from: 12.4, width: 6, front: 0, depth: 19.7, eaves: 3.8, ridge: 7.7 },
      { from: 18.4, width: 5.1, front: 1.4, depth: 18.7, eaves: 3.1, ridge: 5.2 },
    ];
    for (const shape of gables) {
      addGabledRange(frame, {
        ...shape,
        surface: surfaces.timber,
        color: WEATHERED,
        trim: STEEL,
      });
      addSheetRoof(frame, shape, SHEET_GREY, SHEET_RIB);
    }
    const [large, second, small] = gables;
    for (const shape of [large, second]) addBalconyFront(frame, shape);
    const { from, width, eaves, ridge } = large;
    for (let v = 1.2; v < 11; v += 1.9)
      addRooflight(
        frame,
        [from + width / 4, (eaves + ridge) / 2 + 0.42, v],
        Math.atan((ridge - eaves) / (width / 2)),
        ROOF_GLASS,
      );
    const wall = createWall(frame, [small.from, small.front], [small.from + small.width, 1.4]);
    addTallPanes(wall, [0.6, 0.15, 0.85, 2.2], 1);
    addTallPanes(wall, [2.1, 0.15, 2, 2.2], 2);
    addStudioLink(frame);
    addDeckToShore(frame);
  }

  /** Glaze the front of one of the studios' large gables on both floors, with a railed balcony between them. */
  function addBalconyFront(frame, { from, width, front }) {
    const [floor, reach, edge] = [2.8, 1.2, 1.1];
    const [left, right, out] = [from + edge, from + width - edge, front - reach];
    const wall = createWall(frame, [from, front], [from + width, front]);
    addTallPanes(wall, [1.35, 0.15, width - 2.7, 2.4], 4);
    addTallPanes(wall, [1.45, floor + 0.05, width - 2.9, 2.35], 4);
    const balcony = [
      [left, out],
      [right, out],
      [right, front],
      [left, front],
    ];
    addDeck(frame, balcony, floor, COLOR.deck);
    addBar(wall, [edge, width - edge], [floor - 0.16, floor], [0, reach], STEEL);
    addRailing(
      frame,
      [
        [left, front],
        [left, out],
        [right, out],
        [right, front],
      ],
      floor,
      STEEL,
    );
  }

  /** Build the lower link between the studios' large gables: glazed doors under a slope of slates, with a half-round window in it. */
  function addStudioLink(frame) {
    const [wallTop, roofTop, front, setBack] = [3.4, 6, 0.6, 2.2];
    const rect = [6.4, 12.4, front, 19];
    addMass(frame, rect, [0, wallTop], surfaces.timber, WEATHERED, STEEL);
    const face = wallsOf(frame, rect).front;
    addTallPanes(face, [0.9, 0.15, 4.2, 2.4], 4);
    addBar(face, [0, 6], [wallTop - 0.1, wallTop + 0.05], [0, 0.15], STEEL);
    const slope = [
      [6.2, wallTop, front],
      [12.6, wallTop, front],
      [14.2, roofTop, setBack],
      [4.6, roofTop, setBack],
    ];
    addPanel(
      surfaces.roof,
      slope.map((corner) => frame.at(...corner)),
      slope.map(([u, y]) => [u, y * 1.2]),
      SLATE,
    );
    const top = [
      [4.6, setBack],
      [14.2, setBack],
      [14.2, 19],
      [4.6, 19],
    ];
    addDeck(frame, top, roofTop, SHEET_GREY);
    const [middle, foot] = [3, wallTop + 0.1];
    const dormer = createWall(frame, [6.4, front - 0.1], [12.4, front - 0.1]);
    addVault(frame, crownOf(9.4, foot, 1.65, 1.65), [front - 0.1, setBack], surfaces.plain, STEEL);
    clad(dormer, crownOf(middle, foot, 1.65, 1.65), surfaces.plain, STEEL);
    clad(dormer, crownOf(middle, foot + 0.1, 1.35, 1.35), surfaces.plain, COLOR.white, 0.03);
    clad(dormer, crownOf(middle, foot + 0.18, 1.25, 1.25), surfaces.plain, 0x4b5a63, 0.05);
    for (const [s, high] of [
      [2.35, 1.1],
      [middle, 1.3],
      [3.65, 1.1],
    ])
      addBar(dormer, [s - 0.05, s + 0.05], [foot + 0.15, foot + high], [0.03, 0.09], COLOR.white);
  }

  /** Lay the studios' timber deck out to the shore, on posts, with a dark rail. */
  function addDeckToShore(frame) {
    const [near, far] = [0, -4.2];
    addDeck(
      frame,
      [
        [0.4, far],
        [22.8, far],
        [22.8, near],
        [0.4, near],
      ],
      0.12,
      COLOR.deck,
      surfaces.timber,
    );
    const edge = createWall(frame, [0.4, far], [22.8, far]);
    addBar(edge, [0, edge.length], [-0.2, 0.12], [-0.12, 0], 0x6c5b49);
    addRailing(
      frame,
      [
        [0.4, near],
        [0.4, far],
        [22.8, far],
        [22.8, near],
      ],
      0.12,
      STEEL,
    );
    addPosts(
      frame,
      [0.6, 5, 9.5, 14, 18.4, 22.6].map((u) => [u, far + 0.15]),
      [-3.6, 0.1],
      0x9a958a,
      0.11,
    );
  }

  /** Build the brick boathouse, with a timbered gable over red doors, and the glazed lantern that shows behind its ridge. */
  function addBrickBoathouse() {
    const frame = createFrame([-405.4, -1727.3], [-7.3, 5.7]);
    const [width, eaves, ridge] = [9.26, 4.6, 8.4];
    addGabledRange(frame, {
      from: 0,
      width,
      front: 0,
      depth: 21.5,
      eaves,
      ridge,
      surface: surfaces.brick,
      color: ORANGE_BRICK,
      roof: ORANGE_TILE,
      trim: COLOR.white,
    });
    addMass(frame, [0, 11.8, 18.3, 34], [0, 3.6], surfaces.brick, ORANGE_BRICK, SHEET_GREY);
    const wall = createWall(frame, [0, 0], [width, 0]);
    clad(
      wall,
      [
        [0.05, eaves],
        [width - 0.05, eaves],
        [width / 2, ridge - 0.05],
      ],
      surfaces.render,
      COLOR.white,
      0.03,
    );
    addBar(wall, [0, width], [eaves - 0.1, eaves + 0.12], [0, 0.1], 0x4a3a35);
    const headAt = (s) => eaves + (ridge - eaves) * (1 - Math.abs(s - width / 2) / (width / 2));
    for (let s = 1; s < width - 0.5; s += 0.9)
      addBrace(wall, [s, eaves + 0.1], [s, headAt(s) - 0.15], 0x4a3a35);
    addOpening(wall, "ribbon", [2.9, eaves + 0.55, 3.4, 1.2], 0.07);
    addOpening(wall, "ribbon", [0.7, 2.95, width - 1.4, 1.15]);
    const door = (from, wide, high, color) => {
      const leaf = [
        [from, 0.05],
        [from + wide, 0.05],
        [from + wide, high],
        [from, high],
      ];
      clad(wall, leaf, surfaces.timber, color, 0.05);
      addBar(wall, [from - 0.1, from + wide + 0.1], [high, high + 0.15], [0, 0.12], COLOR.white);
    };
    door(0.7, 3.6, 2.7, DOOR_RED);
    door(4.8, 1.2, 2.2, PALE_GREY);
    door(6.4, 2.2, 2.7, DOOR_RED);
    addMass(frame, [3.3, 5.9, 9, 13], [ridge - 0.5, ridge + 1.3], surfaces.plain, COLOR.white);
    for (const side of Object.values(wallsOf(frame, [3.3, 5.9, 9, 13])))
      addOpening(side, "ribbon", [0.15, ridge + 0.2, side.length - 0.3, 0.95]);
    kit.addSlopedRoof(frame, [3.1, 6.1, 8.8, 13.2], {
      eaves: ridge + 1.3,
      crown: ridge + 2.1,
      inset: 1.3,
      color: 0x8b9296,
    });
  }

  /** Clad a gable end in white boards and edge it in blue, as the rowing club's are. */
  const addClubRange = (frame, shape) =>
    addGabledRange(frame, {
      surface: surfaces.timber,
      color: COLOR.white,
      roof: 0x777b7e,
      trim: CLUB_BLUE,
      ...shape,
    });

  /** Stack upturned racing boats on open racks, by the [u, v] middle of each rack, along its frame's right. */
  function addBoatRack(frame, [u, v], tiers) {
    addPosts(
      frame,
      [-2.6, 2.6].flatMap((du) => [-0.9, 0.9].map((dv) => [u + du, v + dv])),
      [0, tiers * 0.42 + 0.2],
      0x6e7274,
      0.05,
    );
    for (let tier = 0; tier < tiers; tier++)
      for (const dv of [-0.45, 0.45]) {
        const foot = 0.3 + tier * 0.42;
        const color = [0xe9e9e4, 0xd8dcdc, 0xeeeadd, 0xb8433b, 0xe4e6e6][(tier * 2 + (dv > 0)) % 5];
        const long = 4.6 - (tier % 3) * 0.4;
        addMass(
          frame,
          [u - long, u + long, v + dv - 0.22, v + dv + 0.22],
          [foot, foot + 0.17],
          surfaces.plain,
          color,
        );
      }
  }

  /** Build the rowing club: an open store, a room over a brick floor, the clubhouse with its balcony, and two wings. */
  function addRowingClub() {
    const frame = createFrame([-378.2, -1739.6], [-6.1, 4.1]);
    addClubStore(frame);
    addClubHouse(frame);
    addMass(frame, [-3.6, 0, 1.4, 21], [0, 2.5], surfaces.brick, 0x9a7a63, COLOR.deck);
    const brick = createWall(frame, [-3.6, 1.4], [0, 1.4]);
    addOpening(brick, "doors", [1.3, 0.05, 1.4, 2.1]);
    addClubRange(frame, { from: -3.5, width: 3.4, front: 3.4, depth: 12, eaves: 4.3, ridge: 5.3 });
    addOpening(createWall(frame, [-3.5, 3.4], [-0.1, 3.4]), "casement", [1, 3.2, 1.3, 0.9]);
    addRailing(
      frame,
      [
        [-3.6, 3.4],
        [-3.6, 1.45],
        [0, 1.45],
      ],
      2.5,
      0x2a2f3a,
    );
    addClubRange(frame, {
      from: 7.7,
      width: 7.7,
      front: 7.5,
      depth: 23,
      eaves: 4.2,
      ridge: 6.7,
    });
    addClubRange(frame, { from: 9.6, width: 6.2, front: 0.7, depth: 9, eaves: 2.5, ridge: 4.5 });
    const wing = createWall(frame, [9.6, 0.7], [15.8, 0.7]);
    addOpening(wing, "casement", [0.6, 1.1, 0.9, 1]);
    addOpening(wing, "casement", [4.8, 1.1, 0.8, 1]);
    clad(
      wing,
      [
        [2.1, 0.05],
        [4.1, 0.05],
        [4.1, 2.1],
        [2.1, 2.1],
      ],
      surfaces.timber,
      0xe4e4de,
      0.05,
    );
    addOpening(createWall(frame, [7.7, 7.5], [9.6, 7.5]), "casement", [0.3, 3.1, 1, 1]);
    addClubStair(frame);
    addMass(frame, [-0.62, -0.5, 0.4, 0.52], [0, 10.6], surfaces.plain, COLOR.white);
    addBoatRack(frame, [-15.6, 4.6], 6);
    addBoatRack(frame, [-16.4, 7.4], 5);
    addBoatRack(frame, [19.2, 2.4], 3);
  }

  /** Build the open-fronted store, dark inside, whose wide white gable has a round vent, with racks of boats in it. */
  function addClubStore(frame) {
    const [from, width, front] = [-12.4, 8.7, 6.2];
    addClubRange(frame, { from, width, front, depth: 21.5, eaves: 2.35, ridge: 4.5 });
    const wall = createWall(frame, [from, front], [from + width, front]);
    const bay = [
      [0.35, 0],
      [width - 0.35, 0],
      [width - 0.35, 2.25],
      [0.35, 2.25],
    ];
    clad(wall, bay, surfaces.plain, DARK, 0.03);
    addBar(wall, [0, width], [2.2, 2.4], [0, 0.12], CLUB_BLUE);
    for (const s of [0.12, 2.9, 5.8, width - 0.12])
      addBar(wall, [s - 0.08, s + 0.08], [0, 2.25], [0.02, 0.14], COLOR.white);
    for (const [left, right] of [
      [0.6, 2.7],
      [3.2, 5.5],
      [6.1, 8.1],
    ])
      for (let tier = 0; tier < 5; tier++)
        addBar(
          wall,
          [left, right],
          [0.3 + tier * 0.4, 0.47 + tier * 0.4],
          [0.03, 0.07],
          [0xc9a464, 0xd8d3c2, 0xb58a4c, 0xe3e0d3][(tier + Math.round(left)) % 4],
        );
    const vent = Array.from({ length: 12 }, (_, i) => [
      width / 2 + Math.cos((i / 6) * Math.PI) * 0.34,
      3.25 + Math.sin((i / 6) * Math.PI) * 0.34,
    ]);
    clad(wall, vent, surfaces.plain, 0x33404a, 0.05);
  }

  /** Build the clubhouse: white boards over two boat bays, a balcony on blue posts and braces, and the club's name in its gable. */
  function addClubHouse(frame) {
    const [width, floor] = [7.3, 2.6];
    addClubRange(frame, { from: 0, width, front: 0, depth: 24.6, eaves: 5.7, ridge: 7.6 });
    const wall = createWall(frame, [0, 0], [width, 0]);
    for (const from of [0.5, 3.9]) {
      const bay = [
        [from, 0],
        [from + 2.9, 0],
        [from + 2.9, 2.3],
        [from, 2.3],
      ];
      clad(wall, bay, surfaces.plain, 0x3a3226, 0.03);
      for (let tier = 0; tier < 4; tier++)
        addBar(
          wall,
          [from + 0.3, from + 2.6],
          [0.35 + tier * 0.48, 0.52 + tier * 0.48],
          [0.03, 0.08],
          [0xd6a956, 0xe2d2a4][tier % 2],
        );
    }
    addDeck(
      frame,
      [
        [-0.1, -1.7],
        [width + 0.1, -1.7],
        [width + 0.1, 0],
        [-0.1, 0],
      ],
      floor,
      COLOR.deck,
      surfaces.timber,
    );
    addBar(wall, [-0.1, width + 0.1], [floor - 0.22, floor], [0, 1.7], CLUB_BLUE);
    addRailing(
      frame,
      [
        [-0.1, 0],
        [-0.1, -1.68],
        [width + 0.1, -1.68],
        [width + 0.1, 0],
      ],
      floor,
      0x2a2f3a,
    );
    const outer = createWall(frame, [0, -1.6], [width, -1.6]);
    for (const s of [0.05, width / 2, width - 0.05]) {
      addBar(outer, [s - 0.09, s + 0.09], [0, floor - 0.2], [-0.09, 0.09], CLUB_BLUE);
      for (const side of [-1, 1]) {
        const end = s + side * 0.85;
        if (end > 0 && end < width)
          addBrace(outer, [s, floor - 1.1], [end, floor - 0.25], CLUB_BLUE, 0.12);
      }
    }
    addOpening(wall, "casement", [0.8, 3.5, 1.4, 1.5]);
    addOpening(wall, "doors", [2.85, floor + 0.05, 1.6, 2.4]);
    addOpening(wall, "casement", [5.1, 3.5, 1.4, 1.5]);
    addSign(wall, [0.45, 5.3, 6.4, 0.5], "TWICKENHAM ROWING CLUB", {
      board: "#eeeee8",
      ink: "#22283c",
      font: "bold SIZE Georgia, serif",
    });
  }

  /** Run the outside stair up between the clubhouse and its wing. */
  function addClubStair(frame) {
    const steps = 12;
    for (let step = 0; step < steps; step++)
      addMass(
        frame,
        [7.5, 8.5, 0.4 + step * 0.55, 1.05 + step * 0.55],
        [step * 0.24 + 0.1, step * 0.24 + 0.24],
        surfaces.plain,
        0x6b6f70,
      );
    addRailing(
      frame,
      [
        [8.5, 0.4],
        [8.5, 6.9],
      ],
      1.6,
      0x2a2f3a,
      1.8,
    );
  }

  /** Build the brick flats behind the rowing club, which are three floors under a shallow tiled roof. */
  function addFlats() {
    const frame = createFrame([-326, -1705], [-20, 10.9]);
    const rect = [0, 23, 0, 12];
    addMass(frame, rect, [0, 7.4], surfaces.brick, ORANGE_BRICK);
    kit.addSlopedRoof(frame, [-0.5, 23.5, -0.5, 12.5], {
      eaves: 7.4,
      crown: 9.4,
      inset: 5.6,
      color: 0x6d5a4e,
    });
    const { front, right, left } = wallsOf(frame, rect);
    for (const foot of [0.9, 3.4, 5.6]) {
      for (let s = 1; s < 21; s += 4)
        addOpening(front, s % 8 === 1 ? "doors" : "casement", [s, foot, 1.7, 1.45]);
      for (const wall of [right, left]) addOpening(wall, "casement", [4, foot, 1.6, 1.3]);
    }
    addBar(front, [0.5, 22], [3.1, 3.3], [0, 1.2], COLOR.concrete);
    cladStrip(createWall(frame, [0.5, -1.2], [22.5, -1.2]), [3.3, 4.2], surfaces.plain, 0x3f4649);
  }

  addStudios();
  addBrickBoathouse();
  addRowingClub();
  addFlats();
};
