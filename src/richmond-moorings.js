/*
 * What floats along the Surrey bank from the Richmond Canoe Club to Richmond Bridge: the pontoons, the cruisers moored off the towpath,
 * the passenger boat and barge at the landing stage and the hire skiffs from there towards the bridge. The pontoons are after OpenStreetMap, but for the
 * canoe club's own, the skiffs and the line of the cruisers, which are after photographs. src/richmond-boathouses.js draws all but the cruisers.
 * This is loaded before the world is built, so that they can stand in the way of others.
 */
WeirPool.richmondMoorings = (() => {
  const { besideLine, outlineOf, CRUISER_HALF_BEAM } = WeirPool.moorings;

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
  /** Cruisers as close as they lie in a line: metres along an edge to each stern, its length and its style, a blue canopy for most. */
  const boats = [
    ...[
      [19, 7.6, 1],
      [28, 7, 2],
      [36.5, 8.2, 1],
      [46, 6.8, 2],
      [54.5, 7.8, 1],
      [64, 8.4, 2],
      [74, 7.2, 1],
      [83, 8, 0],
      [95, 9.2, 2],
      [112, 8.6, 1],
    ].map((boat) => offBank(towpathEdge, boat, 3.8)),
    ...[
      [8, 8, 1],
      [30, 9.6, 2],
    ].map((boat) => offBank(gardensEdge, boat, 4.2)),
  ];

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

  /** The barge with a wheelhouse and a canvas tent that lies below the passenger boat. */
  const barges = [{ ...alongside(stages.landing, 64.5, -4.4, 15), half: 2.2 }];

  /** The one large passenger boat, which lies at the landing stage. */
  const launches = [{ ...alongside(stages.landing, 40, -5.2, 26), half: 2.9, trim: 0x1f3f70 }];

  /** A hire skiff moored by itself. */
  const skiffAt = (place) => ({ ...place, half: 0.66 });
  const SKIFF_LENGTH = 4.6;
  /** Moor skiffs end to end a little way off a line, by metres along it to each stern. */
  const string = (line, out, sterns) =>
    sterns.map((along) => skiffAt(besideLine(line, along, -out, SKIFF_LENGTH)));
  /** The loose string of hire skiffs from the landing stage on towards the bridge. */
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
    ...string(
      [
        [976, -3026],
        [956, -3052],
      ],
      3.2,
      [0, 7.5, 16],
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

  /** Draw all that is afloat in black on a sheet from src/clearance-field.js. */
  function draw({ context, trace }) {
    context.fillStyle = "#000";
    for (const outline of [
      ...boats.map((boat) => outlineOf(boat, boat.length * CRUISER_HALF_BEAM)),
      ...[...launches, ...barges, ...skiffs].map((craft) => outlineOf(craft, craft.half)),
      ...Object.values(stages).map(stageOutline),
    ]) {
      trace(outline);
      context.fill();
    }
  }

  return { boats, launches, barges, skiffs, stages, platform, lowerGangway, draw };
})();
