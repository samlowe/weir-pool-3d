/*
 * What floats along the Surrey bank from the Richmond Canoe Club to Richmond Bridge: the pontoons, the cruisers moored off the towpath,
 * the boats on buoys across from them, the passenger boat and barge at the landing stage and the hire skiffs from there towards the bridge. The pontoons are after OpenStreetMap, but for the
 * canoe club's own, the skiffs, the line of the cruisers and the boats upstream of the boathouses on either bank, which are after
 * photographs. src/richmond-boathouses.js draws the skiffs, kayaks, buoys, piles and stages.
 * This is loaded before the world is built, so that they can stand in the way of others.
 */
WeirPool.richmondMoorings = (() => {
  const { walk, besideLine, outlineOf, outlinesOf } = WeirPool.moorings;

  /** Height of the canoe club's low pontoons above the river. */
  const CLUB_DECK = 0.34;

  /**
   * Floating pontoons, each by the line along its middle and half its width. The landing stage is drawn 4.2 m out from where
   * OpenStreetMap has it, as the mapped water stops at its river side.
   */
  const stages = {
    canoeClub: {
      line: [
        [1158.6, -2674.5],
        [1150.4, -2694.6],
      ],
      halfWidth: 1.6,
    },
    canoeClubBeyond: {
      line: [
        [1149.3, -2698.5],
        [1143.7, -2712.5],
      ],
      halfWidth: 1.6,
    },
    landing: {
      line: [
        [1061.9, -2896.8],
        [1011.9, -2965.8],
      ],
      halfWidth: 1.9,
    },
    hire: {
      line: [
        [985.3, -3001.2],
        [995.6, -2990],
      ],
      halfWidth: 3.6,
    },
  };

  /** The water's edge below the boathouses, going downstream. */
  const towpathEdge = [
    [1154.3, -2702],
    [1144.5, -2726.4],
    [1136.4, -2746.2],
    [1124.5, -2777.5],
    [1104.8, -2828.2],
  ];
  /** The water's edge above the landing stage, going downstream. */
  const gardensEdge = [
    [1104.8, -2828.2],
    [1087.8, -2864.3],
    [1078.4, -2884.2],
    [1068.7, -2899],
  ];
  /** Lay a cruiser off an edge, its middle so many metres out into the river. */
  const offBank = (edge, [along, length, style], out) => ({
    ...besideLine(edge, along, -out, length),
    style,
  });
  /** The line of buoys off the Middlesex bank, going downstream. */
  const buoyLine = [
    [1096, -2696],
    [1076, -2748],
    [1056, -2797],
    [1034, -2840],
  ];
  /**
   * Cruisers in a loose line off the Surrey bank, no two neighbours alike: metres along an edge to each stern, its length and its style.
   * Those on the buoys follow, by metres along their line.
   */
  const boats = [
    ...[
      [17, 6.2, 0],
      [27, 8.8, 2],
      [41, 5.4, 4],
      [50, 10.5, 1],
      [66, 6.6, 3],
      [83, 7.4, 4],
      [95, 9.4, 2],
      [113, 5.8, 0],
    ].map((boat) => offBank(towpathEdge, boat, 3.8)),
    ...[
      [8, 8.2, 1],
      [31, 6, 0],
    ].map((boat) => offBank(gardensEdge, boat, 4.2)),
    ...[
      [30, 7.2, 1],
      [50, 8.6, 2],
      [86, 6.4, 3],
      [122, 9, 0],
    ].map(([along, length, style]) => ({ ...besideLine(buoyLine, along, 0, length), style })),
  ];

  /** The narrowboat, workboat and big motor cruiser among those on the buoys, as src/houseboats.js builds them. */
  const houseboats = [
    [2, 11, "narrowboat", 0x23262a, 0xcdbf94],
    [68, 7.5, "workboat", 0x2a4f9c, 0xe8e6df],
    [100, 12, "flybridge", 0xf0efe9, 0x2c3e66],
  ].map(([along, length, kind, color, roof]) => ({
    ...besideLine(buoyLine, along, 0, length),
    kind,
    color,
    roof,
  }));

  /** The water's edge under the houses upstream of the boathouses, going downstream. */
  const housesEdge = [
    [1183.3, -2620],
    [1174.5, -2646],
  ];
  /** The water's edge there, carried further upstream, and the yellow workboat and red tug lying against it. */
  const tugEdge = [[1187.8, -2606.7], housesEdge[1]];
  const tugs = [
    { along: 10, length: 8, half: 1.6, color: 0x9c3a22, roof: 0xe6b41e },
    { along: 25, length: 13, half: 1.7, color: 0xa3261f, roof: 0xe6e3da },
  ].map(({ along, length, half, ...tug }) => ({
    ...besideLine(tugEdge, along, -2.3, length),
    ...tug,
    half,
    beam: half * 2,
    kind: "tug",
  }));

  const dinghies = [35, 39].map((along) => ({
    ...besideLine(tugEdge, along, -1.5, 2.8),
    half: 0.66,
    beam: 1.32,
    kind: "dinghy",
    color: 0xe6e3da,
    roof: 0x8a6d4a,
  }));

  /** The water's edge of the Middlesex bank across from the boathouses, going downstream. */
  const farEdge = [
    [1102, -2643.8],
    [1090.2, -2675.3],
    [1082.7, -2695.4],
  ];
  /** The trip boat and the black pontoon barge astern of her, which lie against that bank. */
  const tripBoats = [
    {
      ...besideLine(farEdge, 7, 3.6, 15),
      half: 2.1,
      kind: "tripBoat",
      color: 0x2c5da8,
      roof: 0xe9e7df,
    },
  ];
  const pontoonBarges = [
    {
      ...besideLine(farEdge, 25, 3.4, 10),
      half: 2,
      kind: "pontoon",
      color: 0x2a2b2d,
      roof: 0x55605f,
    },
  ];

  /** Find a point on a craft's centre line, as a share of its length forward of its middle. */
  const endOf = ({ x, z, angle, length }, share) => [
    x + Math.sin(angle) * length * share,
    z + Math.cos(angle) * length * share,
  ];
  /** Tall mooring piles just off the boats' outer side, with ropes to them. */
  const piles = [
    { along: 7, out: 6.1, height: 4.6, ropes: [endOf(tripBoats[0], -0.42)] },
    {
      along: 27,
      out: 5.5,
      height: 4,
      ropes: [endOf(tripBoats[0], 0.42), endOf(pontoonBarges[0], -0.42)],
    },
  ].map(({ along, out, ...pile }) => {
    const { x, z } = besideLine(farEdge, along, out, 0.01);
    return { ...pile, x, z, angle: 0, length: 1, half: 0.5 };
  });

  /** The buoy that each boat of that line lies to, a little upstream of it. */
  const buoys = [0, 27.5, 47, 66, 83.5, 98, 119.5].map((along) => walk(buoyLine, along));

  /** Lay a craft alongside a pontoon, by metres along it to its middle, and out from its line, which is negative into the river. */
  function alongside({ line }, along, out, length) {
    return besideLine(line, along - length / 2, out, length);
  }

  /**
   * The raised platform that the ticket office stands on, by metres along the landing stage from its upstream end and out from its line
   * towards the bank, and the metres along at which the gangway further down lands.
   */
  const platform = { from: 12, to: 22, river: -1.6, bank: 4.6 };
  const lowerGangway = 68;
  /** Metres along the landing stage from which it is a timber pier on piles. */
  const pierFrom = 54;

  /** The barge with a wheelhouse and a canvas tent that lies below the passenger boat. */
  const barges = [
    {
      ...alongside(stages.landing, 64.5, -4.4, 15),
      half: 2.2,
      kind: "tented",
      color: 0x34363a,
      roof: 0x8a8462,
    },
  ];

  /** The one large passenger boat, which lies at the landing stage. */
  const launches = [
    {
      ...alongside(stages.landing, 40, -5.2, 26),
      half: 2.9,
      kind: "riverBus",
      color: 0x1f3f70,
      roof: 0x8a3b2c,
    },
  ];

  /** A hire skiff moored by itself. */
  const skiffAt = (place) => ({ ...place, half: 0.66 });
  const SKIFF_LENGTH = 4.6;
  /** Moor skiffs end to end a little way off a line, by metres along it to each stern. */
  const string = (line, out, sterns) =>
    sterns.map((along) => skiffAt(besideLine(line, along, -out, SKIFF_LENGTH)));
  /** Moor skiffs side by side along a flight of steps, their sterns to it and their bows a little downstream of straight out. */
  const rank = (line, count) =>
    Array.from({ length: count }, (_, i) => {
      const along = 1.4 + i * 1.62;
      const foot = besideLine(line, along, 0, 0.01);
      const { x, z } = besideLine(line, along, -(SKIFF_LENGTH / 2 + 0.4), 0.01);
      return skiffAt({
        x,
        z,
        angle: Math.atan2(x - foot.x, z - foot.z) + 0.22,
        length: SKIFF_LENGTH,
      });
    });
  /** The hire skiffs from the landing stage on towards the bridge, ending in a rank along the steps there. */
  const skiffs = [
    ...string(
      [
        [1015.5, -2971],
        [1000, -2993],
      ],
      3,
      [1, 8.5, 16.5],
    ),
    ...string(stages.hire.line, stages.hire.halfWidth + 1, [2, 9.5]),
    ...rank(
      [
        [973, -3030],
        [950, -3060],
      ],
      22,
    ),
  ];

  /** A pontoon's outline, given its two ends and half its width. */
  function stageOutline({ line: [[ax, az], [bx, bz]], halfWidth }) {
    const boat = {
      x: (ax + bx) / 2,
      z: (az + bz) / 2,
      angle: Math.atan2(bx - ax, bz - az),
      length: Math.hypot(bx - ax, bz - az),
    };
    return outlineOf(boat, halfWidth);
  }

  /** The racing doubles lying off the canoe club's upstream pontoon. */
  const clubKayaks = [2.5, 3.3].map((out) => {
    const length = WeirPool.racingKayaks.LENGTH.double;
    const line = [...stages.canoeClub.line].reverse();
    return {
      ...besideLine(line, 12 - length / 2, out, length),
      half: WeirPool.racingKayaks.BEAM / 2,
    };
  });

  /** Draw all that is afloat in black on a sheet from src/clearance-field.js. */
  function draw({ context, trace }) {
    context.fillStyle = "#000";
    for (const outline of [
      ...outlinesOf(boats, houseboats),
      ...[
        ...launches,
        ...barges,
        ...skiffs,
        ...clubKayaks,
        ...tripBoats,
        ...pontoonBarges,
        ...piles,
        ...tugs,
        ...dinghies,
      ].map((craft) => outlineOf(craft, craft.half)),
      ...Object.values(stages).map(stageOutline),
    ]) {
      trace(outline);
      context.fill();
    }
  }

  return {
    CLUB_DECK,
    boats,
    houseboats,
    /** The other boats that src/houseboats.js builds. */
    workingCraft: [...launches, ...barges, ...tripBoats, ...pontoonBarges, ...tugs, ...dinghies],
    buoys,
    piles,
    skiffs,
    clubKayaks,
    stages,
    platform,
    lowerGangway,
    pierFrom,
    draw,
  };
})();

/** Cruisers against Corporation Island and the hire boats below the bridge. */
WeirPool.riversideMoorings = (() => {
  const { besideLine, outlinesOf, outlineOf } = WeirPool.moorings;
  /** The foot of the quay below the White Cross, going upstream, which the river leaves shingle along when low. */
  const shingle = {
    quay: [
      [806, -3199],
      [792, -3204],
      [733, -3241],
      [704, -3256],
    ],
    /** How far out from the quay it shows above the water at each of those points, in metres. */
    widths: [0.6, 5, 4.5, 0.6],
  };

  /**
   * The slip at the foot of Water Lane, in the inlet upstream of the White Cross: each side by its head, the end of its wall and where
   * it goes on to under the water. The river is too shallow for the boat over what is above so many of the metres past the walls.
   */
  const slip = {
    pubSide: [
      [826.7, -3207.4],
      [806.1, -3199.3],
      [802.7, -3193.3],
    ],
    quaySide: [
      [830.4, -3202.7],
      [818.9, -3196.8],
      [815.5, -3190.8],
    ],
    aground: 0.65,
  };

  /** Outline the part of the slip that the boat would run aground on. */
  function slipOutline() {
    const footOf = ([, [x, z], [endX, endZ]]) => [
      x + (endX - x) * slip.aground,
      z + (endZ - z) * slip.aground,
    ];
    return [
      ...slip.pubSide.slice(0, 2),
      footOf(slip.pubSide),
      footOf(slip.quaySide),
      ...slip.quaySide.slice(0, 2).reverse(),
    ];
  }

  /** List the points at the water's edge of the shingle, one out from each of the quay's. */
  function shingleEdge() {
    return shingle.quay.map(([x, z], i) => {
      const [from, to] = [
        shingle.quay[Math.max(0, i - 1)],
        shingle.quay[Math.min(shingle.quay.length - 1, i + 1)],
      ];
      const { dirX, dirZ } = WeirPool.util.frameBetween(from, to);
      return [x + dirZ * shingle.widths[i], z - dirX * shingle.widths[i]];
    });
  }
  /** How each mapped houseboat off Ducks Walk looks, by its OpenStreetMap id, as seen in photographs from the river. */
  const HOMES = {
    893135327: { kind: "barge", color: 0x8a332c, roof: 0x3c3432 },
    893135328: { kind: "cabin", color: 0x27466b, roof: 0xd9d6cc, isPlanted: true },
    893135329: { kind: "cabin", color: 0xe8e6de, roof: 0x55565a },
    893135330: {
      kind: "cabin",
      color: 0xd8d2c0,
      roof: 0x6a5548,
      hasTerrace: true,
      isPlanted: true,
    },
    893135331: { kind: "cabin", color: 0x3f5a50, roof: 0xd9d6cc },
    893135332: {
      kind: "cabin",
      color: 0xecebe4,
      roof: 0x55565a,
      hasTerrace: true,
      isPlanted: true,
    },
    893135333: { kind: "cabin", color: 0xecebe4, roof: 0x7a7e80 },
    893135334: {
      kind: "cabin",
      color: 0x2c3134,
      roof: 0x8a6a52,
      upper: [0.15, 0.85],
      upperColor: 0x70503c,
    },
    893135335: {
      kind: "cabin",
      color: 0xe9e7df,
      roof: 0xb8b4aa,
      hasTerrace: true,
      isPlanted: true,
    },
    893135336: { kind: "cabin", color: 0xdcd9d0, roof: 0x4a4d52, barnRoof: [0.08, 0.92] },
    893135337: {
      kind: "tall",
      color: 0xecebe4,
      lowerColor: 0x2b4a75,
      roof: 0xd9d6cc,
      hasTerrace: true,
      tarpaulin: [0.5, 0.95],
    },
    893135338: { kind: "cabin", color: 0xe4e2da, roof: 0x6d7076 },
    893135339: { kind: "barge", color: 0x26292c, roof: 0x8b3a30 },
  };

  /**
   * Moor each home where OpenStreetMap has it, as long as its footprint there and, if it has a cabin, as broad. Its bow points
   * downstream, and it is marked as one that wants a gangway.
   */
  function mooredHomes() {
    return (WeirPool.RICHMOND_TOWN?.floating ?? [])
      .filter(({ id }) => id in HOMES)
      .map(({ id, points }) => {
        const corners = WeirPool.util.toPoints(points);
        const sides = corners.map((from, i) =>
          WeirPool.util.frameBetween(from, corners[(i + 1) % corners.length]),
        );
        const longest = sides.reduce((best, side) => (side.length > best.length ? side : best));
        const downstream = Math.sign(longest.dirX) || 1;
        const [dirX, dirZ] = [longest.dirX * downstream, longest.dirZ * downstream];
        /** Find the least and most of the corners along a direction. */
        const spanAlong = (x, z) => {
          const places = corners.map(([px, pz]) => px * x + pz * z);
          return [Math.min(...places), Math.max(...places)];
        };
        const [along, across] = [spanAlong(dirX, dirZ), spanAlong(-dirZ, dirX)];
        const [mid, side] = [(along[0] + along[1]) / 2, (across[0] + across[1]) / 2];
        const look = HOMES[id];
        const isCabin = look.kind === "cabin" || look.kind === "tall";
        return {
          ...look,
          isHome: true,
          x: dirX * mid - dirZ * side,
          z: dirZ * mid + dirX * side,
          angle: Math.atan2(dirX, dirZ),
          length: along[1] - along[0],
          ...(isCabin && { beam: Math.min(across[1] - across[0], 6) }),
        };
      });
  }
  const island = [
    [807.8, -3106.4],
    [771.5, -3139.6],
    [717.4, -3171.5],
  ];
  const boats = [6, 19, 30, 43, 56, 68, 82, 94].map((along, i) => ({
    ...besideLine(island, along, 4.5, [8, 7, 9.5, 8.6][i % 4]),
    style: i % 5,
  }));
  const gardens = [
    [679, -3143],
    [646, -3164],
    [607, -3198],
    [598, -3204],
    [505, -3250],
  ];
  for (const [along, length, style] of [
    [7, 11, 1],
    [39, 8, 3],
    [63, 10, 0],
  ])
    boats.push({ ...besideLine(gardens, along, 6, length), style });
  const [, road, lock] = WeirPool.richmondCrossings.all;
  // Covered cruisers off Ranelagh Drive and the launches alongside the lock island.
  const alongside = WeirPool.richmondCrossings.landing.s - 3.1;
  for (const [s, t, length, style] of [
    [-35, 193, 6, 0],
    [-27, 161, 8, 1],
    [alongside, 12, 9, 2],
    [alongside, 25, 6.4, 1],
  ])
    boats.push({
      ...besideLine([lock.point(s, t), lock.point(s, t + length)], 0, 0, length),
      style,
    });
  const houseboats = [
    ...mooredHomes(),
    {
      ...besideLine([road.point(31, 47), road.point(31, 17)], 2, 0, 18),
      kind: "narrowboat",
      color: 0x773937,
      roof: 0x444148,
    },
  ];
  const bank = [
    [924, -3088],
    [887, -3132],
    [841, -3179],
    [805, -3198],
  ];
  /** The second and third are rafted off the end of the Peggy Jean, as her gangway crosses their places. */
  const skiffs = [9, 16, 24, 36, 43, 51, 67, 76, 89, 96, 111, 124].map((along, i) => ({
    ...(WeirPool.peggyJean.rafts[i - 1] ?? besideLine(bank, along, -5 - (i % 3), 5.3)),
    half: 0.73,
    paint: [0x266966, 0xb54131, 0x254473, 0xb67936, 0xe1d7b9][i % 5],
  }));
  /** Skiffs laid up on the quay between the lamps, by metres upstream of its corner by the slipway and inland to the middle. */
  const skiffsAshore = [
    [4, 0x2b4f8c],
    [20.7, 0xa8432f],
    [26.8, 0x2f6b4f],
  ].map(([along, paint]) => {
    const quay = WeirPool.util.frameBetween([840, -3180], [886, -3131]);
    const [x, , z] = quay.at(-2.45, 0, along);
    return { x, z, angle: quay.angle, length: 5.6, half: 0.75, paint };
  });
  const pier = [
    {
      line: [
        [765, -3224],
        [758, -3211],
      ],
      half: 1.35,
    },
    {
      line: [
        [746, -3216],
        [768, -3202],
      ],
      half: 1.8,
    },
  ];
  const buoys = [
    [817, -3109],
    [775, -3146],
    [732, -3171],
    [880, -3124],
    [843, -3164],
  ];
  /** Mark the same hulls on the clearance field as on the water. */
  function draw({ context, trace }) {
    context.fillStyle = "#000";
    for (const { line, half } of pier) {
      context.lineWidth = half * 2;
      trace(line);
      context.stroke();
    }
    for (const points of [
      ...outlinesOf(boats, houseboats),
      ...skiffs.map((boat) => outlineOf(boat, boat.half)),
    ]) {
      trace(points);
      context.fill();
    }
    trace([...shingle.quay, ...shingleEdge().reverse()]);
    context.fill();
    trace(slipOutline());
    context.fill();
  }
  return {
    shingle,
    shingleEdge,
    slip,
    boats,
    houseboats,
    skiffs,
    skiffsAshore,
    buoys,
    pier,
    draw,
  };
})();
