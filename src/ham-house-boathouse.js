/*
 * What Hammerton's Ferry has at its Twickenham landing: its headquarters in a patched timber cabin on an old barge, a pale houseboat
 * between that and the pontoon, varnished rowing skiffs, the pontoon's blue posts and piles, the rails of the landing stage, and the
 * open and covered boats of the rows moored there. The headquarters, houseboat, posts and rails are after a photograph taken from just
 * off the pontoon, and where they lie after a wider one and the map. The skiffs, one of them yellow inside, are after a photograph taken
 * on the pontoon.
 */
WeirPool.hammertonsLanding = (() => {
  const { world, pontoons, houseboats, util, hamHouseMoorings } = WeirPool;
  const { rodBetween, boxAt, lerp } = util;
  const { tidal: TIDAL, ground: GROUND } = world.LEVELS;
  const { HEADQUARTERS, HOUSEBOAT, FERRY_PONTOON, PONTOON_HALF } = hamHouseMoorings;
  const { DECK_HEIGHT } = pontoons;
  const [VARNISH, INSIDE, RAIL, YELLOW, WHITE, OAR] = [
    0xb06f33, 0xbd8245, 0x6b3d1e, 0xe9bd1f, 0xeeece2, 0xcaa36a,
  ];
  const PAINT = {
    tar: 0x2f2c2a,
    rust: 0x8e4a38,
    cream: 0xd3bd98,
    pinkCream: 0xc4a68c,
    stripe: 0xa04a3c,
    boards: [0x8a7360, 0x7d6754, 0x967e69, 0x84705f, 0x75604f, 0x8f7763, 0x9d8a78],
    patch: 0xa87850,
    red: 0xa8322c,
    roof: 0x34332f,
    frame: 0xeceae2,
    glass: 0x39444a,
    curtain: 0xa18d78,
    chimney: 0xa45a40,
    flue: 0x8b9195,
    mint: 0xcfe0d6,
    mintRoof: 0xc3cfc6,
    canoe: 0x2f6b56,
    green: 0x2e5a46,
    emblem: 0x2f6e4e,
    blue: 0x2f73b8,
    orange: 0xe07a2c,
    box: 0x43474a,
    chequer: 0xc9ccc9,
    pile: 0x6f5543,
    greyPile: 0x7f8584,
  };

  /**
   * Frame a vessel by the kit's walls: u runs aft from its bow, y up from the river and v from its middle towards the bank.
   * @param {object} kit From createBuildingKit.
   * @param {object} vessel Its middle, angle and length.
   */
  function frameVessel(kit, { x, z, angle, length }) {
    const [dx, dz] = [Math.sin(angle), Math.cos(angle)];
    const base = kit.createFrame([x - (dx * length) / 2, z - (dz * length) / 2], [dx, dz]);
    return { at: (u, y, v) => base.at(u, TIDAL + y - GROUND, v) };
  }

  /**
   * Plate a hull that is pointed at the bow and rounded at the stern, in level bands of colour under a sheer that rises to both ends.
   * @param {object} kit From createBuildingKit.
   * @param {object} frame From frameVessel.
   * @param {{length: number, half: number, deck: number, rise: number[], entry: number, run: number}} form Its length and half its beam,
   *   the height of its deck amidships and how much more that is at the bow and stern, and the metres that each end narrows over.
   * @param {Array<[number, number]>} bands Colours from the bottom up, each with the share of the side's height that it reaches.
   */
  function addHull(kit, frame, form, bands) {
    const { length, half, deck, rise, entry, run } = form;
    const { plain } = kit.surfaces;
    const stations = [0, 0.1, 0.25, 0.5, 0.75, 1]
      .map((share) => share * entry)
      .concat([1, 0.7, 0.4, 0.15, 0].map((share) => length - share * run));
    const breadthAt = (u) => {
      const [fore, aft] = [Math.min(1, u / entry), Math.min(1, (length - u) / run)];
      return half * Math.sqrt(1 - (1 - fore) ** 2) * (0.45 + 0.55 * Math.sqrt(1 - (1 - aft) ** 2));
    };
    const deckAt = (u) =>
      deck +
      rise[0] * Math.max(0, 1 - u / (entry * 1.7)) ** 1.6 +
      rise[1] * Math.max(0, 1 - (length - u) / (run * 1.7)) ** 1.6;
    /** Find a point on the skin, drawn in and back below as the bow rakes. */
    const pointAt = (u, share, side) => {
      const height = lerp(-0.4, deckAt(u), share);
      const rake = Math.max(0, 1 - u / entry) * (1 - share) * 0.9;
      return frame.at(u + rake, height, side * breadthAt(u) * lerp(0.86, 1, share));
    };
    const flat = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    stations.slice(1).forEach((u, i) => {
      const from = stations[i];
      for (const side of [-1, 1])
        bands.forEach(([color, top], band) => {
          const low = band ? bands[band - 1][1] : 0;
          kit.addPanel(
            plain,
            [
              pointAt(from, low, side),
              pointAt(u, low, side),
              pointAt(u, top, side),
              pointAt(from, top, side),
            ],
            flat,
            color,
          );
        });
      kit.addPanel(
        plain,
        [
          pointAt(from, 0.97, -1),
          pointAt(u, 0.97, -1),
          pointAt(u, 0.97, 1),
          pointAt(from, 0.97, 1),
        ],
        flat,
        form.deckColor,
      );
    });
    kit.addPanel(
      plain,
      [
        pointAt(length, 0, -1),
        pointAt(length, 0, 1),
        pointAt(length, 1, 1),
        pointAt(length, 1, -1),
      ],
      flat,
      bands[bands.length - 1][0],
    );
  }

  /** List the corners of a round window on a wall, by its middle and radius. */
  const roundOf = (along, height, radius) =>
    Array.from({ length: 12 }, (_, i) => {
      const angle = (i / 12) * Math.PI * 2;
      return [along + Math.cos(angle) * radius, height + Math.sin(angle) * radius];
    });

  /** Glaze a low wide window in a pale frame, by its left edge, foot, width and height, with so many panes. */
  function addWindow(kit, wall, [from, foot, width, height], panes, glass = PAINT.glass) {
    const { plain } = kit.surfaces;
    const edge = 0.09;
    const frame = [from - edge, foot - edge, width + edge * 2, height + edge * 2];
    kit.addPatch(wall, frame, plain, PAINT.frame, 0.05);
    kit.addPatch(wall, [from, foot, width, height], plain, glass, 0.08);
    for (let i = 1; i < panes; i++) {
      const s = from + (width * i) / panes - 0.03;
      kit.addPatch(wall, [s, foot, 0.06, height], plain, PAINT.frame, 0.11);
    }
  }

  /** Put up a rail of two bars on posts, along [u, v] points at a height. */
  function addRail(kit, frame, line, y, color, height = 0.95) {
    line.slice(1).forEach((end, i) => {
      const wall = kit.createWall(frame, line[i], end);
      for (const level of [height, height * 0.5])
        kit.addBar(
          wall,
          [0, wall.length],
          [y + level - 0.025, y + level + 0.025],
          [-0.025, 0.025],
          color,
        );
      const posts = Math.max(1, Math.round(wall.length / 1.6));
      for (let post = 0; post <= posts; post++) {
        const s = (wall.length * post) / posts;
        kit.addBar(wall, [s - 0.025, s + 0.025], [y, y + height], [-0.025, 0.025], color);
      }
    });
  }

  /** Board a wall upright in weathered browns, by its foot and top and the stretches of it that are left open. */
  function addBoards(kit, wall, [foot, top], open = []) {
    const count = Math.round(wall.length / 0.34);
    const wide = wall.length / count;
    for (let i = 0; i < count; i++) {
      const middle = (i + 0.5) * wide;
      if (open.some(([from, to]) => middle > from && middle < to)) continue;
      const color = PAINT.boards[(i * 5 + Math.floor(i / 3)) % PAINT.boards.length];
      kit.addPatch(wall, [i * wide, foot, wide, top - foot], kit.surfaces.plain, color);
      kit.addPatch(wall, [i * wide, foot, 0.025, top - foot], kit.surfaces.plain, 0x4c4037, 0.03);
    }
  }

  /** Letter the ferry's name over the top of its emblem, each letter standing on the half ring. */
  function letterArch(context, name, { middle, base, radius, size }) {
    context.font = `bold ${size}px sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    const widths = [...name].map((letter) => context.measureText(letter).width);
    const total = widths.reduce((sum, width) => sum + width, 0);
    let passed = 0;
    [...name].forEach((letter, i) => {
      const angle = -Math.PI * (0.98 - (0.96 * (passed + widths[i] / 2)) / total);
      passed += widths[i];
      context.save();
      context.translate(middle + Math.cos(angle) * radius, base + Math.sin(angle) * radius);
      context.rotate(angle + Math.PI / 2);
      context.fillText(letter, 0, 0);
      context.restore();
    });
  }

  /** Draw the ferryman at the oars, above two fans of water. */
  function drawFerryman(context, { middle, base, unit }) {
    const shape = (points) => {
      context.beginPath();
      for (const [x, y] of points) context.lineTo(middle + x * unit, base - y * unit);
      context.fill();
    };
    for (const side of [-1, 1])
      for (let stripe = 0; stripe < 4; stripe++) {
        const [from, to] = [0.04 + stripe * 0.11, 0.1 + stripe * 0.11];
        shape([
          [side * 0.03, 0.2],
          [side * (from + 0.02) * 1.1, 0],
          [side * (to + 0.02) * 1.1, 0],
        ]);
      }
    shape([
      [-0.1, 0.2],
      [-0.03, 0.34],
      [0.07, 0.36],
      [0.11, 0.27],
      [0.05, 0.2],
    ]);
    context.beginPath();
    context.arc(middle + 0.01 * unit, base - 0.41 * unit, 0.045 * unit, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    for (const [x, y] of [
      [-0.4, 0.14],
      [-0.12, 0.27],
      [0.04, 0.3],
      [0.14, 0.25],
      [0.4, 0.14],
    ])
      context.lineTo(middle + x * unit, base - y * unit);
    context.stroke();
  }

  /** Hang the ferry's white board: its name arched in green over a ferryman rowing, as on the real one. */
  function addEmblem(kit, wall, place) {
    const green = `#${PAINT.emblem.toString(16).padStart(6, "0")}`;
    kit.addBoard(wall, place, (context, w, h) => {
      const [middle, base] = [w / 2, h * 0.86];
      context.fillStyle = "#f0efe8";
      context.fillRect(0, 0, w, h);
      context.fillStyle = context.strokeStyle = green;
      context.lineWidth = h * 0.012;
      letterArch(context, "HAMMERTON'S-FERRY", { middle, base, radius: h * 0.68, size: h * 0.14 });
      context.beginPath();
      context.arc(middle, base, h * 0.55, Math.PI, 0);
      context.stroke();
      drawFerryman(context, { middle, base, unit: h });
      context.fillRect(middle - h * 0.76, base + h * 0.025, h * 1.52, h * 0.03);
    });
  }

  /**
   * Build the ferry's headquarters: a long low cabin of patched upright boards on an old barge, with an overhanging flat roof, white
   * windows, a dull red panel, a glazed door by an open doorway at its downstream end, and an open deck with rails at the bow.
   */
  function addHeadquarters(kit) {
    const frame = frameVessel(kit, HEADQUARTERS);
    const { length, halfBeam } = HEADQUARTERS;
    const { plain } = kit.surfaces;
    const deck = 1.85;
    addHull(
      kit,
      frame,
      {
        length,
        half: halfBeam,
        deck: deck + 0.05,
        rise: [0.55, 0.45],
        entry: 4.2,
        run: 3,
        deckColor: 0x8b8071,
      },
      [
        [PAINT.tar, 0.3],
        [PAINT.rust, 0.42],
        [PAINT.pinkCream, 0.66],
        [PAINT.cream, 0.91],
        [PAINT.rust, 1],
      ],
    );
    const [from, to, top] = [4, 17.4, deck + 2.65];
    const rect = [from, to, -halfBeam + 0.25, halfBeam - 0.25];
    const { front, right, back, left } = kit.wallsOf(frame, rect);
    const doorway = [front.length - 1.75, front.length - 0.45];
    addBoards(kit, front, [deck, top], [doorway]);
    addBoards(kit, left, [deck, top]);
    addBoards(kit, right, [deck, top]);
    kit.cladStrip(back, [deck, top], plain, PAINT.boards[1]);
    const inside = [front.length - 1.75, deck, 1.3, top - deck];
    kit.addPatch(front, inside, plain, 0x1d1c1b, -0.5);
    for (const s of doorway)
      kit.addBar(front, [s - 0.05, s + 0.05], [deck, top], [-0.5, 0.05], PAINT.boards[4]);
    const door = [front.length - 2.4, deck + 0.05, 0.62, 2.1];
    kit.addPatch(front, door, plain, PAINT.frame, 0.07);
    kit.addPatch(front, [door[0] + 0.09, deck + 0.3, 0.44, 1.7], plain, 0x55646b, 0.1);

    addWindow(kit, front, [0.4, deck + 1.05, 1.35, 0.72], 3);
    addWindow(kit, front, [3.4, deck + 1.05, 1.95, 0.6], 4);
    addWindow(kit, front, [8.4, deck + 1.1, 1.85, 0.75], 3);
    addWindow(kit, right, [1.3, deck + 1, 1.5, 0.8], 2);
    addEmblem(kit, front, [5.75, deck + 0.95, 2.15, 1.35]);
    kit.addPatch(front, [9.85, deck + 0.04, 0.72, 0.85], plain, PAINT.red, 0.05);
    kit.addPatch(front, [8.35, deck + 0.04, 1.45, 0.72], plain, PAINT.patch, 0.05);
    kit.addPatch(front, [2.25, deck + 0.04, 0.55, 2.2], plain, PAINT.boards[6], 0.05);

    const cover = [from - 0.3, to + 0.45, -halfBeam - 0.1, halfBeam + 0.1];
    kit.addMass(frame, cover, [top, top + 0.16], plain, PAINT.roof, 0x6a6a64);
    kit.addMass(frame, [4.6, 6.2, -1, 0.4], [top + 0.16, top + 0.26], plain, PAINT.frame);
    kit.addMass(frame, [6.8, 7.5, -0.7, 0], [top + 0.1, top + 0.55], plain, PAINT.chimney);
    const parts = [
      [3.8, -2.05, deck, top + 0.15, 0.11],
      [15, -1.1, top, top + 2, 0.09],
    ];
    for (const [u, v, low, high, radius] of parts)
      kit.addMass(
        frame,
        [u - radius, u + radius, v - radius, v + radius],
        [low, high],
        plain,
        PAINT.flue,
      );
    addRail(
      kit,
      frame,
      [
        [3.7, -2.15],
        [2.4, -1.95],
        [1.2, -1.3],
        [1.2, 1.3],
        [3.7, 2.1],
      ],
      deck + 0.15,
      PAINT.frame,
      0.9,
    );
    const sign = kit.createWall(frame, [2.3, -1.5], [3.1, -1.5]);
    kit.clad(sign, kit.archOf(0.4, deck + 0.85, 0.75, 0.55), plain, PAINT.orange);
    kit.addMass(frame, [2.67, 2.73, -1.52, -1.46], [deck, deck + 0.9], plain, PAINT.flue);
  }

  /** Build the pale houseboat before it: a dark hull trimmed in red, curtained windows and a porthole, and a green canoe on its roof. */
  function addHouseboat(kit) {
    const frame = frameVessel(kit, HOUSEBOAT);
    const { length, halfBeam } = HOUSEBOAT;
    const { plain } = kit.surfaces;
    const deck = 0.95;
    addHull(
      kit,
      frame,
      {
        length,
        half: halfBeam,
        deck,
        rise: [0.5, 0.2],
        entry: 3.2,
        run: 2,
        deckColor: 0x6d6a63,
      },
      [
        [PAINT.tar, 0.62],
        [0x5b4a42, 0.86],
        [PAINT.stripe, 0.93],
        [PAINT.mint, 1],
      ],
    );
    const [from, to, top] = [2.2, length - 1.6, 2.35];
    const rect = [from, to, -halfBeam + 0.22, halfBeam - 0.22];
    kit.addMass(frame, rect, [deck - 0.1, top], plain, PAINT.mint, PAINT.mintRoof);
    const { front } = kit.wallsOf(frame, rect);
    kit.addBar(
      front,
      [-0.1, front.length + 0.1],
      [top - 0.04, top + 0.05],
      [-0.1, 0.1],
      PAINT.mintRoof,
    );
    kit.addBar(front, [0.8, front.length], [deck + 0.32, deck + 0.38], [0.08, 0.13], PAINT.stripe);
    kit.clad(front, roundOf(2.7, deck + 0.85, 0.32), plain, PAINT.frame, 0.04);
    kit.clad(front, roundOf(2.7, deck + 0.85, 0.24), plain, PAINT.glass, 0.07);
    for (const [s, glass] of [
      [4.6, PAINT.curtain],
      [7, PAINT.curtain],
      [9.6, PAINT.glass],
    ])
      addWindow(kit, front, [s, deck + 0.5, 1.25, 0.66], 2, glass);
    kit.addMass(frame, [1.2, 1.9, -0.5, 0.5], [deck, deck + 0.6], plain, 0x3a3d3e);
    kit.addMass(frame, [7.3, 7.42, 0.2, 0.32], [top, top + 2.2], plain, PAINT.flue);
  }

  /** Lay the long canoe upside down on the houseboat's roof, on two bearers. */
  function canoeParts() {
    const { x, z, angle, length } = HOUSEBOAT;
    const [half, long, rows] = [0.42, 6.4, 7];
    const shell = new THREE.SphereGeometry(1, 12, rows, 0, Math.PI * 2, 0, Math.PI / 2).scale(
      half,
      0.42,
      long / 2,
    );
    const bearer = (share) => boxAt(1.1, 0.08, 0.1, 0, 2.42, share * long);
    const along = 8.9 - length / 2;
    return [
      { geometry: shell.translate(0, 2.46, 0), color: PAINT.canoe },
      ...[-0.25, 0.25].map((share) => ({ geometry: bearer(share), color: RAIL })),
    ].map(({ geometry, color }) => ({
      geometry: geometry.translate(-0.55, 0, along).rotateY(angle).translate(x, TIDAL, z),
      color,
    }));
  }

  /** Find the [x, z] of a place on the ferry's pontoon, by metres along it and out from its middle towards the river. */
  function onPontoon(along, out) {
    const { x, z, angle } = WeirPool.moorings.besideLine(FERRY_PONTOON, along, out, 0.1);
    return { x, z, angle };
  }

  /** Stand the pontoon's fittings on it: pale plates over its boards, blue posts with white tops, two tall piles and a storage box. */
  function pontoonParts() {
    const deck = TIDAL + DECK_HEIGHT;
    const box = (along, out, [across, tall, long], foot, color) => {
      const { x, z, angle } = onPontoon(along, out);
      return { geometry: boxAt(across, tall, long, x, foot + tall / 2, z, angle), color };
    };
    const edge = PONTOON_HALF - 0.12;
    const plates = Array.from({ length: 14 }, (_, i) =>
      box(1.4 + i * 2.3, 0, [PONTOON_HALF * 2 - 0.06, 0.03, 2.24], deck + 0.01, PAINT.chequer),
    );
    const posts = [0.4, 4.6, 11].flatMap((along) => [
      box(along, -edge, [0.2, 1.05, 0.2], deck, PAINT.blue),
      box(along, -edge, [0.21, 0.14, 0.21], deck + 1.05, WHITE),
    ]);
    const piles = [
      [-0.5, -1.25, 4.4, 0.19, PAINT.pile],
      [9.4, -1.2, 3.9, 0.13, PAINT.greyPile],
    ].map(([along, out, height, radius, color]) => {
      const { x, z, angle } = onPontoon(0, out);
      const [px, pz] = [x + Math.sin(angle) * along, z + Math.cos(angle) * along];
      return {
        geometry: rodBetween([px, TIDAL - 2, pz], [px, TIDAL + height, pz], radius, 10),
        color,
      };
    });
    return [...plates, ...posts, ...piles, box(20.6, -0.5, [0.62, 0.72, 2.3], deck, PAINT.box)];
  }

  /** The landing stage's edges to rail, and the timber way from it up to the bank, both as in OpenStreetMap, as [x, z]. */
  const LANDING_STAGE = [
    [348.7, -1882.5],
    [369.2, -1890.2],
  ];
  const RAMP = [
    [370.4, -1892.4],
    [366.9, -1900],
    [364.8, -1904.8],
  ];

  /** Rail the landing stage in dark green, and the way up from it in red with a lifebuoy on it. */
  function railParts() {
    const rod = (from, to, color, radius = 0.028) => ({
      geometry: rodBetween(from, to, radius, 5),
      color,
    });
    const railed = (from, to, color) => {
      const spaces = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[2] - from[2]) / 1.8));
      const at = (share, rise) =>
        [0, 1, 2].map((axis) => lerp(from[axis], to[axis], share) + (axis === 1 ? rise : 0));
      return [
        ...[0.5, 1].map((rise) => rod(at(0, rise), at(1, rise), color)),
        ...Array.from({ length: spaces + 1 }, (_, i) =>
          rod(at(i / spaces, 0), at(i / spaces, 1), color),
        ),
      ];
    };
    const stage = TIDAL + 0.55;
    const [[ax, az], [bx, bz]] = LANDING_STAGE;
    /** Heights of the way up at those points, as src/ham-house.js slopes it. */
    const climb = [0.5, 0.25, 0].map((share) => lerp(GROUND + 0.15, DECK_HEIGHT, share));
    const sides = [-0.72, 0.72].flatMap((aside) => {
      const line = RAMP.map(([x, z], i) => [x + 0.913 * aside, climb[i], z + 0.407 * aside]);
      return line.slice(1).flatMap((to, i) => railed(line[i], to, PAINT.red));
    });
    const ring = new THREE.TorusGeometry(0.33, 0.085, 6, 16)
      .rotateY(0.42 + Math.PI / 2)
      .translate(368.9 + 0.8, 2.75, -1896.2 + 0.36);
    return [
      ...railed([ax, stage, az], [bx, stage, bz], PAINT.green),
      ...sides,
      { geometry: ring, color: 0xd6402c },
    ];
  }

  /**
   * Build an open rowing skiff about the middle of its keel, bow along +Z: a sharp stem, a narrow stern, a rail, seats and two oars.
   * @param {{length: number, half: number, isYellow: boolean}} skiff Its size, and whether it is white with a yellow inside.
   * @returns {{geometry: THREE.BufferGeometry, color: number}[]} The parts.
   */
  function skiffParts({ length, half, isYellow }) {
    const [outside, inside] = isYellow ? [WHITE, YELLOW] : [VARNISH, INSIDE];
    const stations = Array.from({ length: 11 }, (_, i) => i / 10);
    const ROWS = [
      [0.05, 0],
      [0.62, 0.1],
      [0.93, 0.28],
      [1, 0.46],
    ];
    const breadthAt = (share) =>
      half * Math.min(1, 0.52 + share * 1.3) * (1 - Math.max(0, share * 2 - 1) ** 2.3);
    const riseAt = (share) => 0.2 * Math.max(0, share * 2 - 1) ** 2 + 0.06 * (1 - share) ** 2;
    const pointAt = (share, row, inset) => {
      const [wide, height] = ROWS[row];
      return [
        Math.max(0, breadthAt(share) * wide - inset),
        height + riseAt(share) * (0.4 + height) + inset,
        (share - 0.5) * length - (1 - height) * 0.35 * Math.max(0, share * 2 - 1),
      ];
    };
    /** Join up one side's skin, facing out or in. */
    const skin = (side, inset, isInner, color) => {
      const geometry = new THREE.BufferGeometry();
      const corners = [];
      for (let i = 1; i < stations.length; i++)
        for (let row = 1; row < ROWS.length; row++) {
          const [a, b, c, d] = [
            [i - 1, row - 1],
            [i, row - 1],
            [i, row],
            [i - 1, row],
          ].map(([station, level]) => {
            const [x, y, z] = pointAt(stations[station], level, inset);
            return [x * side, y, z];
          });
          const faces = [a, c, b, a, d, c];
          corners.push(...(side > 0 === isInner ? faces.reverse() : faces).flat());
        }
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
      geometry.computeVertexNormals();
      return { geometry, color };
    };
    const rail = (side) =>
      stations.slice(1).map((share, i) => ({
        geometry: rodBetween(
          ...[stations[i], share].map((at) => {
            const [x, y, z] = pointAt(at, ROWS.length - 1, 0);
            return [x * side, y, z];
          }),
          0.028,
          4,
        ),
        color: RAIL,
      }));
    const seat = (share) => ({
      geometry: boxAt(breadthAt(share) * 1.86, 0.04, 0.24, 0, 0.32, (share - 0.5) * length),
      color: isYellow ? 0x6f7a80 : RAIL,
    });
    return [
      ...[-1, 1].flatMap((side) => [
        skin(side, 0, false, outside),
        skin(side, 0.02, true, inside),
        ...rail(side),
      ]),
      {
        geometry: boxAt(breadthAt(0) * 1.96, 0.42, 0.05, 0, 0.3, -length / 2),
        color: isYellow ? WHITE : RAIL,
      },
      ...[0.12, 0.4, 0.66].map(seat),
      ...[-0.2, 0.16].map((x) => ({
        geometry: rodBetween([x, 0.38, -length * 0.4], [x * 0.7, 0.4, length * 0.24], 0.03, 5),
        color: OAR,
      })),
    ];
  }

  /** Set the skiffs in the water behind the ferry's berth, and in a line on the pontoon downstream of it. */
  function listSkiffs() {
    const { skiffsAfloat, skiffsAshore } = hamHouseMoorings;
    const place = (foot) => (skiff) =>
      skiffParts(skiff).map(({ geometry, color }) => ({
        geometry: geometry.rotateY(skiff.angle).translate(skiff.x, foot, skiff.z),
        color,
      }));
    return [
      ...skiffsAfloat.flatMap(place(TIDAL - 0.12)),
      ...skiffsAshore.flatMap(place(TIDAL + DECK_HEIGHT + 0.03)),
    ];
  }

  /** Stretch a boat's cover into a tent over it: a ridge highest a little aft of the middle, sloping to both ends and to its sides. */
  function tentOver({ length, roof, kind }) {
    const beam = houseboats.BEAMS[kind] / 2;
    const SECTIONS = [
      [-0.46, 0.55, 0.95],
      [-0.12, 0.95, 1.62],
      [0.14, 0.9, 1.42],
      [0.43, 0.3, 1],
    ];
    const foot = 0.68;
    const corners = SECTIONS.slice(1).flatMap(([share, wide, high], i) => {
      const [lastShare, lastWide, lastHigh] = SECTIONS[i];
      const [aft, fore] = [lastShare * length, share * length];
      return [-1, 1].flatMap((side) => {
        const [a, b, c, d] = [
          [side * lastWide * beam, foot, aft],
          [side * wide * beam, foot, fore],
          [0, high, fore],
          [0, lastHigh, aft],
        ];
        return (side > 0 ? [a, c, b, a, d, c] : [a, b, c, a, c, d]).flat();
      });
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({ color: roof, roughness: 0.8 });
    material.side = THREE.DoubleSide;
    const tent = new THREE.Mesh(geometry, material);
    tent.castShadow = tent.receiveShadow = true;
    return tent;
  }

  /** Build the boats of the rows that src/houseboats.js models, drawn in or out from the beam that it gives them. */
  function moorRow() {
    return hamHouseMoorings.others.map((boat) => {
      const { x, z, angle, kind, half } = boat;
      const mesh = houseboats.moor([{ ...boat, x: 0, z: 0, angle: 0 }]);
      if (kind === "covered") mesh.add(tentOver(boat));
      mesh.scale.set((half * 2) / houseboats.BEAMS[kind], 1, 1);
      mesh.rotation.y = angle;
      mesh.position.set(x, 0, z);
      return mesh;
    });
  }

  /** Build the two vessels behind the ferry's pontoon, from createBuildingKit's parts. */
  function addBoathouse(kit) {
    addHeadquarters(kit);
    addHouseboat(kit);
  }

  return {
    addBoathouse,
    moorRow,
    listParts: () => [...pontoonParts(), ...canoeParts(), ...railParts(), ...listSkiffs()],
  };
})();
