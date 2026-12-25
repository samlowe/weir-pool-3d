/*
 * The boats moored about Swan Island, and the slip at its upstream end. Which kinds lie where, and their colours, are after photographs
 * from the air and from the backwater; that seven lie end to end against the back of the island is on the Port of London Authority's
 * chart too. Exact places and lengths are judged by eye. This is loaded before the world is built, so that the boats can stand in the
 * way of others. The way round the back of the island has to be left open.
 */
WeirPool.radnorMoorings = (() => {
  const { BEAMS } = WeirPool.houseboats;
  /** The upstream end of the middle of the pontoon, and the direction that it runs from there. */
  const [START, ALONG] = [
    [-718.7, -976.3],
    [-0.4263, -0.9048],
  ];
  const PONTOON_HALF = 0.8;
  /** Half the beam of a cruiser as a share of its length, at its widest. */
  const CRUISER_HALF_BEAM = 0.18;
  /** Metres between a houseboat and what it lies against. */
  const FENDER = 0.4;
  const [WHITE, NAVY, CHARCOAL, GREY] = [0xf0efe9, 0x223058, 0x3a3d40, 0x8d8f8b];
  const pontoonAngle = Math.atan2(...ALONG);

  /** Find the map position some metres along the pontoon and out from its middle, towards the river if that is above zero. */
  const byPontoon = (along, out) => ({
    x: START[0] + ALONG[0] * along - ALONG[1] * out,
    z: START[1] + ALONG[1] * along + ALONG[0] * out,
  });

  /** The cruisers on the river side of the pontoon, by metres along it to its middle, length, style and whether it faces upstream. */
  const cruisers = [
    [22.4, 9, 1, true],
    [33.6, 10.6, 3, true],
    [46, 11.8, 2, true],
    [55, 4, 0, true],
    [63.8, 10.4, 2, true],
    [72.4, 4.6, 4, false],
    [83.6, 12.6, 2, true],
    [97, 9.4, 1, true],
  ].map(([along, length, style, isUpstream]) => ({
    ...byPontoon(along, PONTOON_HALF + 0.25 + length * CRUISER_HALF_BEAM),
    angle: pontoonAngle + (isUpstream ? Math.PI : 0),
    length,
    style,
  }));
  cruisers.push({ x: -756.8, z: -1081.6, angle: Math.PI + 0.08, length: 9.4, style: 2 });

  /**
   * Boats by the pontoon, each by the side of it (1 is the river's), metres along it to the boat's upstream end, length, kind, and
   * colours, then whatever else src/houseboats.js is to know.
   */
  const alongPontoon = [
    [1, -3.5, 19.6, "barge", 0x2b2628, 0x3fb39a],
    [-1, 0.4, 14, "barge", 0xd5dadc, 0x54453c],
    [-1, 15.4, 10, "cabin", 0xe9e7de, GREY],
    [-1, 26.6, 13.4, "cabin", 0x46525e, 0x5c5a50, { hasTerrace: true }],
    [-1, 41, 11, "cabin", 0xb7cdd6, 0x55595b],
    [-1, 53, 8.6, "cabin", WHITE, 0x35a46c],
    [-1, 62.6, 7.6, "workboat", 0x2f55a0, WHITE],
    [-1, 71.2, 11, "cabin", 0xdfe6e8, CHARCOAL],
    [-1, 83.2, 12, "cabin", NAVY, 0x77736a],
    [-1, 96.2, 10.6, "cabin", WHITE, CHARCOAL, { hasTerrace: true }],
  ].map(([side, along, length, kind, color, roof, more]) => ({
    ...byPontoon(along + length / 2, side * (PONTOON_HALF + FENDER + BEAMS[kind] / 2)),
    angle: pontoonAngle,
    length,
    kind,
    color,
    roof,
    ...more,
  }));
  alongPontoon.push({
    x: -768.8,
    z: -1083.6,
    angle: Math.PI + 0.08,
    length: 11,
    kind: "cabin",
    color: 0xd9dcd8,
    roof: 0x35c4b4,
  });

  /** The back of the island, from the bridge up to its head, and its river side down from there, each with the water on the left. */
  const EDGES = {
    back: [
      [-796.2, -1038.3],
      [-790.8, -1029.7],
      [-775.5, -1008.3],
      [-765.8, -996],
      [-750.2, -977.7],
    ],
    river: [
      [-740.5, -988.4],
      [-749.7, -1008.3],
      [-772.8, -1063.2],
    ],
  };

  /** Find the place some metres along a line, or past either end of it. */
  function walk(line, metres) {
    let left = metres;
    for (let i = 1; i < line.length; i++) {
      const [[ax, az], [bx, bz]] = [line[i - 1], line[i]];
      const span = Math.hypot(bx - ax, bz - az);
      if (left <= span || i === line.length - 1)
        return [ax + ((bx - ax) * left) / span, az + ((bz - az) * left) / span];
      left -= span;
    }
    return line[0];
  }

  /** Find where a boat lies against the island, by its side of it, metres along that and out from it, and its length. */
  function byIsland(side, along, out, length) {
    const [[ax, az], [bx, bz]] = [along, along + length].map((metres) => walk(EDGES[side], metres));
    const span = Math.hypot(bx - ax, bz - az);
    const [dx, dz] = [(bx - ax) / span, (bz - az) / span];
    return {
      x: (ax + bx) / 2 - dz * out,
      z: (az + bz) / 2 + dx * out,
      angle: Math.atan2(dx, dz),
      length,
    };
  }

  /** The boats against the island, each by its side of it, metres along that to one end, length, kind, colours, and whatever else. */
  const alongIsland = [
    ["back", 0.3, 10.6, "cabin", 0x5a2a2c, CHARCOAL],
    ["back", 11.5, 10.8, "cabin", WHITE, CHARCOAL, { upper: [0.02, 0.72], upperColor: 0x4a4947 }],
    ["back", 22.9, 10.8, "cabin", NAVY, 0x8a8478, { hasTerrace: true, hasAwning: true }],
    ["back", 34.3, 10.8, "cabin", WHITE, 0x55595b, { upper: [0.25, 0.95], upperColor: WHITE }],
    ["back", 45.7, 10.4, "cabin", CHARCOAL, 0x4c4a45],
    ["back", 56.7, 10.4, "cabin", 0x4d5148, 0x5f5a4c, { hasTerrace: true }],
    ["back", 67.7, 11.4, "cabin", 0x232a38, 0x6a675d, { hasTerrace: true }],
    [
      "river",
      -7.6,
      16.4,
      "cabin",
      0x1f5c50,
      0x4a4d4c,
      { upper: [0.04, 0.4], upperColor: 0x8c8f8d },
    ],
    [
      "river",
      9.6,
      11.2,
      "cabin",
      0x9b3a2c,
      0xd8cfc4,
      { upper: [0.42, 0.86], upperColor: 0x9b3a2c },
    ],
    ["river", 24.2, 10, "cabin", WHITE, 0x4b4f52],
    ["river", 35.4, 9.8, "narrowboat", 0x2e6b4a, 0x2f9a5c],
    ["river", 46.4, 9.8, "cabin", 0x54463b, 0x5d5850, { hasTerrace: true }],
    ["river", 57.4, 10.4, "cabin", 0xe5e8e6, CHARCOAL, { upper: [0.2, 0.9], upperColor: CHARCOAL }],
    ["river", 69, 10.8, "cabin", CHARCOAL, 0x4c4a45],
  ].map(([side, along, length, kind, color, roof, more]) => ({
    ...byIsland(side, along, FENDER + BEAMS[kind] / 2, length),
    kind,
    color,
    roof,
    ...more,
  }));

  /** Dinghies and canoes tied alongside the houseboats in the backwater, by metres along the back of the island, length and colour. */
  const dinghies = [
    [13.4, 3.2, 0x27418f],
    [27.6, 3.8, 0x2f6b57],
    [38.8, 3, 0x7a4f36],
    [42.6, 3.4, 0xc23a34],
    [50.4, 3.2, 0xd9a13a],
  ].map(([along, length, color]) => ({
    ...byIsland("back", along, FENDER * 1.6 + BEAMS.cabin + BEAMS.dinghy / 2, length),
    kind: "dinghy",
    color,
    roof: 0x9a835f,
  }));

  const houseboats = [...alongPontoon, ...alongIsland, ...dinghies];

  /** Mooring piles that stand in the water along the river side of the island. */
  const PILES = [
    [-8.4, 2.6],
    [9.1, 4.4],
    [34.7, 4.2],
    [45.7, 4],
    [56.7, 4.2],
    [68.4, 4.2],
  ].map(([along, out]) => {
    const { x, z } = byIsland("river", along - 0.5, out, 1);
    return [x, z];
  });

  /**
   * The concrete slip that is the whole of the island's upstream end: where its head meets the back of the island and its river side,
   * the direction down it to the water, its corners where the island ends, and how many metres it goes on from there under the water.
   */
  const SLIP = {
    head: [
      [-762.5, -992.2],
      [-747.1, -1002.6],
    ],
    down: [0.56, 0.8285],
    foot: [
      [-750.2, -977.7],
      [-740.5, -988.4],
    ],
    submerged: 2.6,
  };
  /** List the corners of the slip's end past the island. */
  const slipOutline = [
    ...SLIP.foot,
    ...SLIP.foot
      .map(([x, z]) => [x + SLIP.down[0] * SLIP.submerged, z + SLIP.down[1] * SLIP.submerged])
      .reverse(),
  ];

  /**
   * The school's front: its upstream corner and the direction it runs downstream, and the ends of its landing stage in the river, in
   * metres along the front from there and back from it, which are less than zero towards the river.
   */
  const SCHOOL = {
    origin: [-795.9, -1323.9],
    along: [0.5986, -0.801],
    RIVER_STAGE: [-3.5, 4.5, -26.8, -25.1],
  };
  const schoolStage = (() => {
    const { origin, along, RIVER_STAGE } = SCHOOL;
    const [from, to, far, near] = RIVER_STAGE;
    return [
      [from, far],
      [to, far],
      [to, near],
      [from, near],
    ].map(([u, v]) => [
      origin[0] + along[0] * u + along[1] * v,
      origin[1] + along[1] * u - along[0] * v,
    ]);
  })();

  /** List a boat's four corners, given half its beam. */
  function outlineOf({ x, z, angle, length }, half) {
    const [dx, dz] = [Math.sin(angle), Math.cos(angle)];
    return [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([along, across]) => [
      x + (dx * along * length) / 2 - dz * across * half,
      z + (dz * along * length) / 2 + dx * across * half,
    ]);
  }

  /** The water that each boat takes up, as [x, z] corners. */
  const outlines = [
    ...cruisers.map((boat) => outlineOf(boat, boat.length * CRUISER_HALF_BEAM)),
    ...houseboats.map((boat) => outlineOf(boat, BEAMS[boat.kind] / 2)),
  ];

  /** Draw the boats, piles, the end of the slip and the school's landing stage as obstacles on a sheet from src/clearance-field.js. */
  function draw({ context, trace }) {
    const piles = PILES.map(([x, z]) => outlineOf({ x, z, angle: 0, length: 0.5 }, 0.25));
    context.fillStyle = "#000";
    for (const outline of [...outlines, ...piles, slipOutline, schoolStage]) {
      trace(outline);
      context.fill();
    }
  }

  return { PILES, SLIP, SCHOOL, cruisers, houseboats, outlines, draw };
})();
