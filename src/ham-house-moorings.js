/*
 * What is moored about Hammerton's Ferry: a row of boats along the river side of the pontoon off Orleans Gardens; and by the ferry's own
 * pontoon the old barge with a cabin on it that is its headquarters, a houseboat between the two, its rowing skiffs, and bigger cruisers
 * further down. The order, colours and spacing are after a wide photograph of the whole of it from the Ham side, laid along the pontoons
 * in OpenStreetMap, but what each boat is and how long is judged by eye. This is loaded before the world is built, so that they can stand
 * in the way of others.
 */
WeirPool.hamHouseMoorings = (() => {
  const { CRUISER_HALF_BEAM, besideLine, outlineOf } = WeirPool.moorings;
  const { BEAMS } = WeirPool.houseboats;
  /** The pontoon off Orleans Gardens, from its upstream end, as in OpenStreetMap. */
  const PONTOON = [
    [299.7, -1854.6],
    [329.9, -1864.9],
    [334.6, -1866.4],
    [364.9, -1876.3],
  ];
  /** The ferry's, from where its jetty comes out to it. */
  const FERRY_PONTOON = [
    [373.8, -1880.1],
    [406.2, -1890.2],
    [414, -1892.6],
    [449.6, -1904.2],
    [475.6, -1912.7],
    [492.1, -1918.8],
  ];
  const PONTOON_HALF = 0.9;
  const FENDER = 0.2;
  const WHITE = 0xf1f0ea;

  /** Describe a motor boat under a ridged cover of some colour, by its length and half the beam that it is drawn in to. */
  const covered = (length, half, cover, color = WHITE) => ({
    kind: "covered",
    length,
    color,
    roof: cover,
    half,
  });
  /** Describe one of the cruisers of src/cruisers.js. */
  const cruiser = (length, style) => ({ style, length, half: length * CRUISER_HALF_BEAM });
  /** Describe a cruiser with a long cabin of dark windows and a flying bridge. */
  const flybridge = (length, half, roof) => ({
    kind: "flybridge",
    length,
    color: WHITE,
    roof,
    half,
  });

  /** The row from its upstream end, which is the photograph's left, each by metres along the pontoon to its bow. */
  const ROW = [
    [0.6, covered(7.4, 1.3, 0x2f8d78)],
    [9.4, { kind: "dinghy", length: 3.6, color: 0xb9bdbd, roof: 0x9a835f, half: BEAMS.dinghy / 2 }],
    [14.6, cruiser(8.4, 2)],
    [24.6, covered(8.2, 1.4, 0x2a5fa0, 0x34363a)],
    [34.2, cruiser(7.8, 1)],
    [43.4, flybridge(8.6, 1.45, 0x5b6064)],
    [53.4, covered(9.4, 1.45, 0x3f444c, 0xdfe0d8)],
  ];

  /** The bigger cruisers along the ferry's pontoon, downstream of an empty length of it, by metres along it in the same way. */
  const DOWNSTREAM = [
    [40, cruiser(8.6, 2)],
    [52, flybridge(12, 1.75, 0x3a4252)],
    [68, covered(13.6, 1.8, 0xd8cdb4, 0xe9e4d6)],
    [90, cruiser(8.2, 2)],
  ];

  /** Lay boats along the river side of a pontoon, bows upstream and close against it. */
  const layAlong = (pontoon, boats) =>
    boats.map(([along, boat]) => {
      const place = besideLine(pontoon, along, PONTOON_HALF + FENDER + boat.half, boat.length);
      return { ...boat, ...place, angle: place.angle + Math.PI };
    });
  const row = [...layAlong(PONTOON, ROW), ...layAlong(FERRY_PONTOON, DOWNSTREAM)];

  /** Lay a vessel behind the ferry's pontoon, by metres along that to its bow and back from its middle to the vessel's. */
  const layBehind = ({ along, back, length, halfBeam }) => ({
    ...besideLine(FERRY_PONTOON, along, -back, length),
    halfBeam,
  });
  /** The barge that is the ferry's headquarters, bow upstream. */
  const HEADQUARTERS = layBehind({ along: 10, back: 7.4, length: 20, halfBeam: 2.4 });
  /** The pale houseboat that lies between that and the pontoon. */
  const HOUSEBOAT = layBehind({ along: 13.6, back: 2.75, length: 17, halfBeam: 1.6 });

  const SKIFF = { length: 4.6, half: 0.66 };
  /** Lay a rowing skiff so many metres along the ferry's pontoon, and out to the bank's side of its middle. */
  const skiffAt = (along, out, look = {}) => ({
    ...besideLine(FERRY_PONTOON, along, -out, SKIFF.length),
    half: SKIFF.half,
    ...look,
  });
  const ALONGSIDE = PONTOON_HALF + 0.08 + SKIFF.half;
  /** The skiffs afloat behind the ferry's berth, and those drawn up on the pontoon past the houseboat. */
  const skiffsAfloat = [skiffAt(3.4, ALONGSIDE), skiffAt(8.5, ALONGSIDE)];
  const skiffsAshore = [
    skiffAt(31.6, 0.42, { isYellow: true }),
    skiffAt(36.8, 0.42),
    skiffAt(42, 0.42),
  ];

  /** Draw all that is afloat in black on a sheet from src/clearance-field.js. */
  function draw({ context, trace }) {
    context.fillStyle = "#000";
    for (const outline of [
      ...row.map((boat) => outlineOf(boat, boat.half)),
      ...skiffsAfloat.map((skiff) => outlineOf(skiff, skiff.half)),
      ...[HEADQUARTERS, HOUSEBOAT].map((vessel) => outlineOf(vessel, vessel.halfBeam)),
    ]) {
      trace(outline);
      context.fill();
    }
  }

  return {
    /** The cruisers of the row, for src/cruisers.js to moor. */
    boats: row.filter(({ style }) => style !== undefined),
    /** The rest of it, each with half the beam that it has to be drawn in to. */
    others: row.filter(({ style }) => style === undefined),
    skiffsAfloat,
    skiffsAshore,
    HEADQUARTERS,
    HOUSEBOAT,
    FERRY_PONTOON,
    PONTOON_HALF,
    draw,
  };
})();
