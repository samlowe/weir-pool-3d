/*
 * What lies in the water about Eel Pie Island: the boats, the piles that hold them, and the feet of what is built at its edge. The boats
 * by the footbridge, by the yard, by the Twickenham Yacht Club and in the row off the island's downstream end are after photographs from
 * the water, their exact places judged by eye, and so are those on the main channel's side from the wild tip down to the shed past the
 * boathouse. Those by the pontoon upstream of the bridge, and further down on the main channel's side, are made up. This is loaded before
 * the world is built, so that they can stand in the way of others. The channel on the Twickenham side has to be left open.
 */
WeirPool.eelPieMoorings = (() => {
  const { BEAMS } = WeirPool.houseboats;
  const { CRUISER_HALF_BEAM, walk, besideLine, outlineOf, outlinesOf } = WeirPool.moorings;
  /** Half the width of a mapped pontoon, and metres between a boat and what it lies against. */
  const [PONTOON_HALF, FENDER] = [0.9, 0.4];
  const [WHITE, NAVY, CHARCOAL, CREAM] = [0xf0efe9, 0x223058, 0x33363a, 0xe8dfc4];
  const [DARK_RED, GREEN, WORKBOAT_BLUE] = [0x6d2a2c, 0x2f6248, 0x2f6fb0];
  const COVER_BLUE = 0x2f8fd0;

  /** Pontoons that boats lie at, as [x, z] points. All are mapped but the last, which is made up, with its gangway. */
  const PONTOONS = {
    west: [
      [-578.7, -1572.6],
      [-562.8, -1595.7],
      [-555.7, -1606],
      [-543.1, -1624],
    ],
    bridge: [
      [-451.5, -1725.4],
      [-431.4, -1740.6],
    ],
    shedPier: [
      [-330.4, -1777],
      [-321.5, -1760.1],
    ],
    yard: [
      [-241.3, -1804.9],
      [-254.9, -1798.6],
      [-270.2, -1793.1],
      [-293.1, -1785.2],
    ],
    club: [
      [-172.7, -1859.2],
      [-216.7, -1855.6],
    ],
    jetty: [
      [-67.4, -1846.7],
      [-59.8, -1844.8],
    ],
    ham: [
      [-250, -1685.6],
      [-207, -1709.8],
    ],
  };
  const HAM_GANGWAY = [
    [-226, -1699.1],
    [-229.4, -1705.6],
  ];

  /** Place a boat beside a pontoon, on its right going along it if side is 1, given half its beam. */
  const beside = (pontoon, side, along, length, half) =>
    besideLine(PONTOONS[pontoon], along, side * (PONTOON_HALF + FENDER + half), length);

  /** Place a boat at right angles to a pontoon, with its stern to it, or its bow if isBowIn. */
  function noseOut(pontoon, side, along, length, isBowIn = false) {
    const [[ax, az], [bx, bz]] = [along - 0.5, along + 0.5].map((metres) =>
      walk(PONTOONS[pontoon], metres),
    );
    const [outX, outZ] = [(az - bz) * side, (bx - ax) * side];
    const out = PONTOON_HALF + FENDER + length / 2;
    return {
      x: (ax + bx) / 2 + outX * out,
      z: (az + bz) / 2 + outZ * out,
      angle: Math.atan2(outX, outZ) + (isBowIn ? Math.PI : 0),
      length,
    };
  }

  /** Cruisers alongside pontoons: which, on which side, metres along, length and style. */
  const cruisersAlong = [
    ["west", -1, 3, 9.4, 1],
    ["west", -1, 14, 8.2, 3],
    ["west", -1, 24, 11, 2],
    ["west", -1, 40, 7.4, 4],
    ["west", -1, 50, 9.8, 1],
    ["bridge", -1, 7.6, 8.4, 1],
    ["ham", -1, 0.5, 9.2, 2],
    ["ham", -1, 11, 8, 1],
    ["ham", -1, 20.4, 10.4, 3],
    ["ham", -1, 32, 7.6, 4],
    ["ham", -1, 40.6, 8.6, 1],
  ].map(([pontoon, side, along, length, style]) => ({
    ...beside(pontoon, side, along, length, length * CRUISER_HALF_BEAM),
    style,
  }));

  /** The row of cruisers on piles off the downstream end of the island, by the middle of each, its length and its style. */
  const ROW_ANGLE = Math.atan2(-1, 0.09);
  const row = [
    [-196, -1816.4, 9.6, 1],
    [-183.4, -1817.4, 9.8, 2],
    [-169.6, -1818.6, 8.8, 4],
    [-156.6, -1819.8, 10, 3],
    [-143, -1821, 8.4, 1],
  ].map(([x, z, length, style]) => ({ x, z, length, style, angle: ROW_ANGLE }));

  /** The cruisers with their sterns to the yard's pontoon: metres along it, length, style, and -1 if on the side of the quay. */
  const yardCruisers = [
    [2.4, 8.4, 1],
    [6.6, 8.8, 3],
    [-1.6, 8, 2],
    [1.6, 7.2, 2, -1],
    [5.1, 6.8, 1, -1],
    [8.6, 7.4, 2, -1],
    [12.2, 7, 4, -1],
    [15.8, 6.6, 0, -1],
  ].map(([along, length, style, side = 1]) => ({ ...noseOut("yard", side, along, length), style }));

  const cruisers = [...cruisersAlong, ...row, ...yardCruisers];

  /** Other boats alongside: which pontoon, on which side, metres along, length, kind and colours, then whatever else their kind takes. */
  const boatsAlong = [
    ["bridge", -1, 17.6, 7.4, "lighter", 0x3b3530, 0x5a4c3d],
    ["bridge", 1, 9.6, 14, "cabin", CREAM, 0x8c2f2c, { hasTerrace: true, trim: 0x9c3430 }],
    ["shedPier", -1, 1, 11, "cabin", 0x4d5a4c, CHARCOAL],
    ["shedPier", 1, 0.6, 9.4, "workboat", CHARCOAL, WHITE],
    ["yard", 1, 23.6, 12.4, "narrowboat", GREEN, 0x37694f],
    ["yard", 1, 36.8, 9.4, "cabin", 0x5c7f63, 0x4b5550, { upper: [0.1, 0.6], upperColor: WHITE }],
    ["yard", 1, 47, 11, "barge", NAVY, 0xd9cfae],
    ["yard", -1, 20.6, 3.6, "dinghy", WHITE, 0x9a835f],
    ["yard", -1, 38, 4.2, "dinghy", WORKBOAT_BLUE, 0x9a835f],
    ["club", -1, 1.4, 5.6, "launch", 0xe2643c, 0xd8c53a],
  ].map(([pontoon, side, along, length, kind, color, roof, more]) => ({
    ...beside(pontoon, side, along, length, BEAMS[kind] / 2),
    kind,
    color,
    roof,
    ...more,
  }));

  /** Boats that lie outside others at the yard: metres along the pontoon and out from it, length, kind and colours. */
  const outsideYard = [
    [27.4, 3.6, 4, "dinghy", WHITE, 0x7d2c2a],
    [49.6, 5.8, 6.4, "covered", 0xd9d4c4, 0x2c3b36],
  ].map(([along, out, length, kind, color, roof]) => ({
    ...besideLine(PONTOONS.yard, along, PONTOON_HALF + out + BEAMS[kind] / 2, length),
    kind,
    color,
    roof,
  }));

  /** Workboats with their sterns to the yard's pontoon: metres along it, length, colours of hull and cabin, style, and their strakes. */
  const yardWorkboats = [
    [11, 9.6, NAVY, WHITE, "cruising", 0xd8d4c6],
    [15.4, 8.6, 0x2c3a3a, 0xaaa99f, "decked", 0x9a4a35],
    [19.8, 9.2, 0xb93426, WHITE, "towing", 0x3a2a28],
  ].map(([along, length, color, roof, style, trim]) => ({
    ...noseOut("yard", 1, along, length),
    kind: "yardboat",
    color,
    roof,
    style,
    trim,
  }));

  /** Boats against the edge of the island, each by the line that it lies along, metres along that and out from it, length, and kind. */
  const [HUT_WALL, HAM_EAST] = [
    [
      [-415.6, -1741.4],
      [-401.5, -1748.1],
    ],
    [
      [-296.7, -1669.7],
      [-338.8, -1649.1],
    ],
  ];
  const besideIsland = [
    [HUT_WALL, 0.6, 0, 11.6, "railed", 0x2c58a8, 0x7d8890],
    [HUT_WALL, 1.4, BEAMS.railed + 0.3, 5.6, "clinker", 0xf1eee2, 0x9a5a30],
    [HAM_EAST, 2, 0, 12.4, "cabin", 0x59655f, CHARCOAL],
    [HAM_EAST, 16.4, 0, 14.6, "barge", DARK_RED, 0x6d6a5f],
  ].map(([line, along, out, length, kind, color, roof]) => ({
    ...besideLine(line, along, -(FENDER + out + BEAMS[kind] / 2), length),
    kind,
    color,
    roof,
  }));

  /** The island's edge on the main channel where it is walled or piled, in stretches that run downstream, as [x, z] points. */
  const HAM_WALLS = {
    tipPiling: [
      [-490, -1588.2],
      [-479.6, -1593.1],
    ],
    dockMouth: [
      [-479.6, -1593.1],
      [-475.5, -1594.5],
    ],
    gardens: [
      [-475.5, -1594.5],
      [-455.3, -1604.1],
      [-414.9, -1618.4],
    ],
    boathousePiling: [
      [-408.6, -1625.6],
      [-374, -1634.3],
    ],
    boathouse: [
      [-373.9, -1633.8],
      [-356.7, -1639.6],
    ],
    shedPiling: [
      [-350.6, -1643.1],
      [-342.9, -1647],
      [-338.8, -1649.1],
    ],
  };
  /** The flat deck over a mooring there: metres along the gardens' longer wall that it spans, and out over the river. */
  const HAM_DECK = { from: 2.4, to: 15.4, out: 2.5 };
  /** Lines to moor along there: the edge at the wild tip, the gardens' wall and on past its end, and the piling by the boathouse. */
  const [TIP_EDGE, GARDENS_EDGE, PILING_EDGE, SHED_EDGE] = [
    [
      [-498.4, -1584.2],
      [-479.6, -1593.1],
    ],
    [
      [-455.3, -1604.1],
      [-408.3, -1620.7],
    ],
    HAM_WALLS.boathousePiling,
    [
      [-350.6, -1643.1],
      [-338.8, -1649.1],
    ],
  ];
  /** Metres that a wall there stands out from the mapped edge. */
  const WALL_OUT = 0.5;

  /** What the sailing barge has besides: leeboards, by their colour, and half a turn, so that its bow is upstream. */
  const SAILING_BARGE = { leeboard: 0x8f4a30, turn: Math.PI };

  /** Turn a boat about where it lies. */
  const turned = (place, turn = 0) => ({ ...place, angle: place.angle + turn });
  /** The boats in photographs of that side, each by the line that it lies along, metres along that and out from it, length and kind. */
  const besideHam = [
    [TIP_EDGE, 2.2, 0, 14.6, "liveaboard", 0x24282f, 0x9fc4c9, SAILING_BARGE],
    [TIP_EDGE, 9.4, 4.8, 3.6, "dinghy", WHITE, 0x9a835f],
    [GARDENS_EDGE, 4.6, 0.7, 6.4, "dinghy", 0x35506e, 0x8f8a7a],
    [GARDENS_EDGE, 25.4, 0, 10.4, "covered", 0x2d5c8e, 0xd9dcd8],
    [GARDENS_EDGE, 37.4, 0, 9.4, "covered", 0x3a2c30, 0xe6e3da],
    [PILING_EDGE, 1, 0, 4.8, "launch", 0x2f7d55, 0xd8c53a],
    [PILING_EDGE, 7, 0, 11.4, "flybridge", NAVY, 0x2a3f6e],
  ].map(([line, along, out, length, kind, color, roof, more]) => ({
    ...turned(
      besideLine(line, along, WALL_OUT + FENDER + out + BEAMS[kind] / 2, length),
      more?.turn,
    ),
    kind,
    color,
    roof,
    ...more,
  }));

  /** The two small pontoons there, and half their width: one by the piling, with a ramp to the bank, and one by the little dock. */
  const HAM_PONTOON_HALF = 0.9;
  /** Place a line beside another, between two distances along that and some metres out from it. */
  const alongEdge = (line, [from, to], out) =>
    [from, to].map((metres) => {
      const { x, z } = besideLine(line, metres, out, 0.01);
      return [x, z];
    });
  const HAM_PONTOONS = {
    boathouse: alongEdge(PILING_EDGE, [20.4, 27.2], WALL_OUT + 0.3 + HAM_PONTOON_HALF),
    dock: alongEdge(HAM_WALLS.gardens, [2, 10.4], WALL_OUT + 0.3 + HAM_PONTOON_HALF),
  };
  const besidePontoons = [[HAM_PONTOONS.boathouse, 0.4, 4.6, "launch", 0xc9d6dc, 0x9aa1a3]].map(
    ([line, along, length, kind, color, roof]) => ({
      ...besideLine(line, along, HAM_PONTOON_HALF + FENDER + BEAMS[kind] / 2, length),
      kind,
      color,
      roof,
    }),
  );

  /** The cruisers in the photographs, each by its line, metres along, metres out to its side, length and style. */
  const hamCruisers = [
    [GARDENS_EDGE, 16.6, WALL_OUT + FENDER, 7.4, 1],
    [HAM_PONTOONS.dock, 1.4, HAM_PONTOON_HALF + FENDER, 6, 0],
    [SHED_EDGE, 0.3, WALL_OUT + FENDER, 12.4, 2],
  ].map(([line, along, out, length, style]) => ({
    ...besideLine(line, along, out + length * CRUISER_HALF_BEAM, length),
    style,
  }));
  cruisers.push(...hamCruisers);
  /** The small cruiser with its stern to the dock below the White Swan, past the bushes. */
  cruisers.push({ x: -44.8, z: -1845.2, angle: 0.3, length: 5.8, style: 1 });

  /** The rusty hull hauled up in the gap past the boathouse, and the timber block at the barge's end. */
  const RUSTY_HULL = { x: -353.4, z: -1643.4, angle: Math.atan2(-0.32, -0.95), length: 7.6 };
  const HAM_BLOCK = [-483.6, -1589.4];

  /** The small boat under a grey cover at the upstream end of the pontoon by the island's tip, and the orange buoy that it lies by. */
  const TIP_BOAT = {
    ...beside("west", -1, -4.4, 5.8, BEAMS.covered / 2),
    kind: "covered",
    color: 0xdcdcd6,
    roof: 0x858c90,
  };
  const EYOT_BUOY = { x: -582.2, z: -1567.6, radius: 0.32 };

  const houseboats = [
    ...boatsAlong,
    ...yardWorkboats,
    ...outsideYard,
    ...besideIsland,
    ...besideHam,
    ...besidePontoons,
    TIP_BOAT,
  ];

  /** The Twickenham Yacht Club's dinghies, bow on to its pontoon: metres along it, length, colour, lean, and the cover or a sail. */
  const dinghies = [
    [10.4, 4.3, 0xe6e6e0, 0.06, {}],
    [12.6, 4.6, 0xdfe3e2, -0.05, { isRigged: true }],
    [14.9, 4.5, 0xa93129, 0.09, { cover: COVER_BLUE, isRigged: true }],
    [17.2, 4.4, 0xc9d2dc, 0.12, { cover: 0x9aa3a8 }],
    [21.8, 4.7, 0xe9e8e2, 0.13, { cover: COVER_BLUE }],
    [24.3, 4.4, 0xf0ede4, -0.04, { cover: COVER_BLUE }],
    [27.4, 4.2, 0xb5413a, 0.05, { cover: 0x4b7fb8 }],
    [32, 4.5, 0xe6e6e0, -0.08, { cover: COVER_BLUE }],
    [36.4, 4.3, 0xd6d8d4, 0.07, {}],
  ].map(([along, length, color, lean, more]) => ({
    ...noseOut("club", -1, along, length, true),
    color,
    lean,
    ...more,
  }));

  /** Timber piles in the water: those of the row of cruisers, tall and dark, and the others that boats lie at. */
  const PILES = [
    [-202.3, -1818.2],
    [-189.8, -1819.4],
    [-176.4, -1820.6],
    [-163.2, -1821.8],
    [-150, -1823],
    [-137.6, -1823.6],
    [-251.4, -1684.8],
    [-205.6, -1710.6],
    [-242.6, -1809.6],
    [-268, -1798.4],
    [-70.6, -1847.4],
    [-392.9, -1793.5],
  ];

  /** White posts along the yard's pontoon, as [x, z]. */
  const YARD_POSTS = [1, 11.4, 22.2, 29, 36, 46.4, 57].map((metres) => walk(PONTOONS.yard, metres));

  /**
   * The slipway before the brick boathouse: its corner at the quay's line, the way along that, its width there, metres back to its head
   * and out to its foot, its height at the quay's line, and how wide it spreads before the boathouses next door.
   */
  const SLIPWAY = {
    origin: [-410.6, -1733.9],
    right: [-0.7948, 0.6069],
    width: 10.06,
    back: 7.6,
    out: 7,
    level: 1.3,
    spread: 23,
  };
  /** The part of it over the river that is too shallow for a boat. */
  const slipOutline = [
    [0, 0.5],
    [SLIPWAY.spread, 0.5],
    [SLIPWAY.spread, -3.4],
    [SLIPWAY.width, -5.6],
    [0, -5.6],
  ].map(([u, v]) => {
    const { origin, right } = SLIPWAY;
    return [origin[0] + right[0] * u + right[1] * v, origin[1] + right[1] * u - right[0] * v];
  });

  /** The steps before the rowing club: where they start by the water, the way along them, and [along, out] corners of what is there. */
  const ROWING_STEPS = {
    origin: [-357.6, -1748.4],
    right: [-0.9476, 0.3193],
    /** Metres along that the steps and the slip beside them end, and out from the origin that the lowest step to stop a boat does. */
    span: [2, 34.5, 40],
    awash: 6.9,
  };
  const stepsOutline = (() => {
    const { origin, right, span, awash } = ROWING_STEPS;
    return [
      [span[0], 0],
      [span[1], 0],
      [span[1], awash],
      [span[0], awash],
    ].map(([u, out]) => [
      origin[0] + right[0] * u - right[1] * out,
      origin[1] + right[1] * u + right[0] * out,
    ]);
  })();

  /** The dark opening of the old wet dock under the Twickenham Yacht Club, which is shut to boats as far out as its deck. */
  const CLUB_DOCK = [
    [-167, -1856.4],
    [-155.8, -1856.4],
    [-155.8, -1862],
    [-167, -1862],
  ];

  /** What lies before the White Swan: a tender and an inflatable drawn up on the gravel, and a mooring buoy off its slipway. */
  const SWAN_SHORE = {
    tender: { x: -92.2, z: -1865.1, angle: Math.PI / 2 + 0.08, length: 3.7 },
    inflatable: { x: -87.4, z: -1865.7, angle: Math.PI / 2 - 0.12, length: 3.3 },
    buoy: { x: -106, z: -1854, radius: 0.6 },
  };
  /** The mooring buoy off the slipway, by the boats at the quay before the yellow summerhouse. */
  const SLIP_BUOY = { x: -404.6, z: -1754.2, radius: 0.42 };
  /** The flat workboat at the Embankment's wall before the Barmy Arms, with its bow upstream. */
  const BARMY_PUNT = { x: -402.5, z: -1788.2, angle: Math.atan2(-0.899, 0.438), length: 5 };
  /** Outline what stands along a line, by half its width. */
  const outlineAlong = ([[ax, az], [bx, bz]], half) =>
    outlineOf(
      {
        x: (ax + bx) / 2,
        z: (az + bz) / 2,
        angle: Math.atan2(bx - ax, bz - az),
        length: Math.hypot(bx - ax, bz - az),
      },
      half,
    );
  /** What is fixed in the water on the main channel's side: walls, the deck, pontoons, the rusty hull and the timber block. */
  const hamOutlines = [
    ...Object.values(HAM_WALLS).flatMap((line) =>
      line.slice(1).map((end, i) => outlineAlong([line[i], end], WALL_OUT)),
    ),
    outlineAlong(
      alongEdge(GARDENS_EDGE, [HAM_DECK.from, HAM_DECK.to], HAM_DECK.out / 2),
      HAM_DECK.out / 2,
    ),
    ...Object.values(HAM_PONTOONS).map((line) => outlineAlong(line, HAM_PONTOON_HALF)),
    outlineOf(RUSTY_HULL, 1.7),
    outlineOf({ x: HAM_BLOCK[0], z: HAM_BLOCK[1], angle: 0, length: 0.5 }, 0.8),
  ];
  const outlineOfBuoy = (buoy) =>
    outlineOf({ ...buoy, angle: 0, length: buoy.radius * 2 }, buoy.radius);
  const pubOutlines = [
    outlineOf(BARMY_PUNT, 0.85),
    outlineOf(SWAN_SHORE.tender, 0.7),
    outlineOf(SWAN_SHORE.inflatable, 0.8),
    outlineOfBuoy(SWAN_SHORE.buoy),
    outlineOfBuoy(SLIP_BUOY),
    outlineOfBuoy(EYOT_BUOY),
  ];

  /** The water that each boat takes up, as [x, z] corners. */
  const outlines = [
    ...outlinesOf(cruisers, houseboats),
    ...dinghies.map((boat) => outlineOf(boat, boat.length * WeirPool.sailingDinghies.HALF_BEAM)),
  ];

  /** Draw the boats, piles and whatever else stands in the water as obstacles on a sheet from src/clearance-field.js. */
  function draw({ context, trace }) {
    const piles = PILES.map(([x, z]) => outlineOf({ x, z, angle: 0, length: 0.5 }, 0.25));
    context.fillStyle = context.strokeStyle = "#000";
    for (const outline of [
      ...outlines,
      ...piles,
      ...pubOutlines,
      ...hamOutlines,
      slipOutline,
      stepsOutline,
      CLUB_DOCK,
    ]) {
      trace(outline);
      context.fill();
    }
    context.lineWidth = 2.4;
    for (const line of [PONTOONS.ham, HAM_GANGWAY]) {
      trace(line);
      context.stroke();
    }
  }

  return {
    PONTOONS,
    HAM_GANGWAY,
    PONTOON_HALF,
    PILES,
    ROWING_STEPS,
    SLIPWAY,
    YARD_POSTS,
    SWAN_SHORE,
    SLIP_BUOY,
    EYOT_BUOY,
    BARMY_PUNT,
    HAM_WALLS,
    HAM_DECK,
    HAM_PONTOONS,
    HAM_PONTOON_HALF,
    RUSTY_HULL,
    HAM_BLOCK,
    cruisers,
    houseboats,
    dinghies,
    outlines,
    draw,
  };
})();
