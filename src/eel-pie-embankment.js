/*
 * What stands at the water's edge about the channel between Twickenham and Eel Pie Island: the footbridge, the gravel foreshore by it, the
 * Embankment's rails and lamps, the balustrade of York House's gardens, the island's slipways, steps and quays, and Thames Eyot with its
 * lawn, wall and pavilion across from the island's upstream tip. Their lines are from OpenStreetMap and their looks from photographs
 * taken from the river and the bank; heights are judged by eye. No figure was found for the headroom under the bridge.
 */
WeirPool.eelPieEmbankment = (() => {
  const { world, util, marinersEntrance, eelPieMoorings } = WeirPool;
  const { rodBetween, boxAt, lerp, distanceToPolyline, frameBetween, framedBox } = util;
  const { ground: GROUND } = world.LEVELS;
  const COLOR = {
    bridge: 0x4f7a5c,
    bridgeRail: 0x456d52,
    deck: 0x77756d,
    concrete: 0xa9a496,
    timber: 0x4d4136,
  };
  /** The river's edge from the footbridge down to where the foreshore ends, which stands back from the quays each side of it. */
  const BRIDGE_QUAY = [
    [-492.4, -1730.3],
    [-497.1, -1735],
    [-496.4, -1735.5],
    [-485.8, -1744.6],
    [-473.7, -1754.9],
    [-469, -1748.2],
  ];
  /** The edge of the Embankment from there to Church Lane. */
  const EMBANKMENT = [
    [-469, -1748.2],
    [-449.3, -1761.4],
    [-450.7, -1763.8],
    [-444.7, -1767.9],
    [-443.5, -1766.2],
    [-424.6, -1777.9],
    [-426.4, -1780.1],
    [-417.9, -1784.5],
    [-416.3, -1782.5],
    [-397, -1791.9],
    [-398, -1793.7],
    [-392.4, -1796.8],
    [-390.3, -1795.2],
    [-367.4, -1808],
  ];
  /** The high wall of York House's gardens, and past the gap for the yacht club. */
  const GARDEN_WALL = [
    [-304.5, -1838],
    [-303.5, -1836.4],
    [-261.1, -1848.4],
    [-256.5, -1849.2],
    [-208.4, -1857.9],
    [-166.2, -1860.8],
  ];
  const CLUB_DOCK = [
    [-166.2, -1860.8],
    [-165.6, -1860.8],
    [-163.7, -1860.8],
    [-157, -1861],
    [-154.9, -1861.1],
  ];
  /** The island's edge on the Twickenham side: the wharf, the yard's docks, the rowing club, the quay by its slipway, and up from there. */
  const WHARF = [
    [-232.7, -1785.1],
    [-252.3, -1788.3],
    [-267.2, -1784.2],
    [-286.3, -1778.7],
    [-280.5, -1765.9],
    [-286.4, -1763.7],
    [-290.5, -1773.5],
    [-292.8, -1772.2],
    [-292.8, -1767.3],
    [-294.6, -1767],
    [-296.6, -1770],
    [-298.5, -1769],
    [-297.4, -1764.6],
    [-300.2, -1763.4],
    [-305.6, -1766.8],
    [-307, -1766.4],
    [-302.8, -1756.6],
    [-313.6, -1751.7],
    [-317.7, -1760.1],
    [-338.7, -1755.4],
    [-339.8, -1754],
    [-340.2, -1749.7],
    [-345.3, -1748],
    [-347.3, -1751.9],
    [-349.6, -1754.5],
    [-354.7, -1752],
    [-354.5, -1749],
    [-357.6, -1748.4],
  ];
  const ROWING_CLUB = [
    [-357.6, -1748.4],
    [-373.5, -1745.4],
    [-378.5, -1743.8],
    [-394.7, -1735.9],
  ];
  const HUT_QUAY = [
    [-394.7, -1735.9],
    [-395.8, -1736.3],
    [-397.8, -1739.1],
    [-401.5, -1748.1],
    [-409.3, -1744.3],
    [-409.1, -1741.9],
    [-411, -1741.2],
    [-412.7, -1742.6],
    [-415.8, -1741.1],
    [-410.6, -1733.9],
  ];
  const SLIP_FOOT = [
    [-410.6, -1733.9],
    [-421.6, -1725.5],
  ];
  const STUDIO_QUAY = [
    [-421.6, -1725.5],
    [-422, -1723.9],
    [-424.4, -1721.6],
    [-426.5, -1722.6],
    [-433.2, -1717.5],
    [-432.5, -1715.4],
    [-438.8, -1711.2],
    [-442.8, -1715.7],
    [-443.9, -1715.8],
    [-464.9, -1697],
  ];
  /**
   * The river wall before Thames Eyot and Eyot Lodge, from under the pavilion down to the boat house. Its first two metres are in the
   * reach upstream, whose own wall this one stands just before.
   */
  const EYOT_WALL = [
    [-673.74, -1498.18],
    [-672.42, -1499.94],
    [-589.6, -1616.2],
    [-571.7, -1644],
  ];
  /** The balustrade on it, which starts past the pavilion's porch. */
  const EYOT_BALUSTRADE = [[-667.45, -1507.09], ...EYOT_WALL.slice(2)];
  /** Its steps down to the water: which of its edges they are in, metres along that, and half their width and how far down they go. */
  const EYOT_STEPS = { edge: 1, along: 76.4, half: 3.3, drop: 2.6 };
  /** The lawn behind it, which is planted by hand. */
  const EYOT_LAWN = [
    [-672.5, -1500],
    [-571.7, -1644],
    [-585, -1656],
    [-608, -1640],
    [-632, -1606],
    [-661, -1566],
    [-690, -1505],
  ];
  const isOn = (line, x, z) => distanceToPolyline(x, z, line) < 0.09;
  /** The part of the Embankment by the Barmy Arms, whose wall is dark with damp. */
  const DAMP_WALL = EMBANKMENT.slice(4);
  const mainlandWalls = [BRIDGE_QUAY, DAMP_WALL, GARDEN_WALL, CLUB_DOCK, EYOT_WALL.slice(1)];
  const islandWalls = [WHARF, ROWING_CLUB, HUT_QUAY, SLIP_FOOT, STUDIO_QUAY];

  /** Tell whether the mainland's edge is built here, given a point on it. */
  const isMainlandBuilt = (x, z) => mainlandWalls.some((line) => isOn(line, x, z));
  /** Tell whether the island's edge is. */
  const isIslandBuilt = (x, z) => islandWalls.some((line) => isOn(line, x, z));

  /** Describe a place to build from, as createFrame of the building kit does, but at map positions. */
  function placeAt([x, z], [rx, rz]) {
    return (u, v) => [x + rx * u + rz * v, z + rz * u - rx * v];
  }

  /**
   * The gravel foreshore: from the bridge's quay along to the next, metres back from the water to the road and out under it, and the
   * width of the steps down it beside the bridge's quay.
   */
  const FORESHORE = { width: 30.6, back: 7, out: 3.2, steps: 2.8 };
  /** Its slope, as [metres inland, height] from the road down: a concrete ramp, then gravel, then what the tide covers. */
  const FORESHORE_FOLDS = [
    [FORESHORE.back, GROUND],
    [4.6, 2.05],
    [0, 0.3],
    [-FORESHORE.out, -0.7],
  ];
  const onForeshore = placeAt([-497.1, -1735], [0.7615, -0.6481]);
  /** The slipway before the brick boathouse, down to the water from its head. */
  const { ROWING_STEPS, SLIPWAY } = eelPieMoorings;
  const onSlipway = placeAt(SLIPWAY.origin, SLIPWAY.right);
  /** The footbridge's line from Twickenham to the island. */
  const BRIDGE_LINE = [
    [-496.4, -1729.2],
    [-459.3, -1697.7],
  ];
  /** Half the thickness of the footbridge's piers, along it. */
  const PIER_HALF = 0.55;
  const onSteps = placeAt(ROWING_STEPS.origin, ROWING_STEPS.right);
  /** Metres in from the rowing club's edge to the top of its steps. */
  const STEPS_BACK = 1;

  const rectangle = (place, [u0, u1], [v0, v1]) => [
    place(u0, v0),
    place(u1, v0),
    place(u1, v1),
    place(u0, v1),
  ];
  const groundCuts = [
    rectangle(onForeshore, [0, FORESHORE.width], [-0.5, FORESHORE.back]),
    rectangle(onSlipway, [0, SLIPWAY.width], [-0.5, SLIPWAY.back]),
    rectangle(onSteps, [ROWING_STEPS.span[0], 39.1], [-3, STEPS_BACK]),
  ];

  /** List the stretches of wall along a line, each by its ends and the height of its top. */
  const stretchesOf = (line, top = GROUND) =>
    line.slice(1).map((point, i) => [line[i], point, top]);

  /** Build the stained concrete walls about the channel, and those at the sides of the foreshore, the slipway and the steps. */
  function buildWalls() {
    const { width, back } = FORESHORE;
    const [stepsFrom, , slipTo] = ROWING_STEPS.span;
    const quay = BRIDGE_QUAY;
    return [
      marinersEntrance.buildWalls(
        [
          ...stretchesOf(quay.slice(0, 2)),
          [onForeshore(0, 0), onForeshore(0, back), GROUND],
          [onForeshore(width, back), onForeshore(width, 0), GROUND],
          ...stretchesOf(quay.slice(4)),
          ...stretchesOf(GARDEN_WALL),
        ],
        0xa39a86,
      ),
      marinersEntrance.buildWalls(
        [WHARF, HUT_QUAY, STUDIO_QUAY]
          .flatMap((line) => stretchesOf(line))
          .concat([
            [onSlipway(SLIPWAY.width, 0), SLIP_FOOT[1], GROUND],
            [onSlipway(0, 0), onSlipway(0, SLIPWAY.back), GROUND],
            [onSlipway(SLIPWAY.width, SLIPWAY.back), onSlipway(SLIPWAY.width, 0), GROUND],
            [ROWING_CLUB[0], onSteps(stepsFrom, 0.4), GROUND],
            [onSteps(stepsFrom, STEPS_BACK), onSteps(stepsFrom, 0), GROUND],
            [onSteps(slipTo - 0.9, 0), onSteps(slipTo - 0.9, STEPS_BACK), GROUND],
          ]),
        0x9d9a8c,
      ),
      marinersEntrance.buildWalls(stretchesOf(DAMP_WALL), 0x7b745a),
      marinersEntrance.buildWalls(stretchesOf(EYOT_WALL), 0xfff2d8),
    ];
  }

  /** Find the height of the footbridge's deck a share of the way over from Twickenham. */
  function deckHeight(share) {
    const profile = [
      [0, 2.75],
      [0.2, 3.45],
      [0.4, 4.25],
      [0.55, 4.85],
      [0.7, 5.2],
      [0.8, 5.05],
      [0.9, 4.45],
      [1, 3.5],
    ];
    const next = Math.max(
      1,
      profile.findIndex(([at]) => at >= share),
    );
    const [[from, low], [to, high]] = [profile[next - 1], profile[next]];
    return lerp(low, high, (share - from) / (to - from));
  }

  /** Build a straight beam between two points, level from side to side, of a width and depth. */
  function beamBetween(from, to, width, depth) {
    const [dx, dy, dz] = to.map((value, i) => value - from[i]);
    const level = Math.hypot(dx, dz);
    return new THREE.BoxGeometry(width, depth, Math.hypot(level, dy) + 0.03)
      .rotateX(-Math.atan2(dy, level))
      .rotateY(Math.atan2(dx, dz))
      .translate(...from.map((value, i) => (value + to[i]) / 2));
  }

  /** Build the footbridge: a slim green steel arch with close-barred rails, on two concrete piers, and its ramp on the island. */
  function bridgeParts() {
    const frame = frameBetween(...BRIDGE_LINE);
    const [half, count] = [1.15, 24];
    const at = (across, share, rise = 0) =>
      frame.at(across, deckHeight(share) + rise, frame.length * share);
    const parts = [];
    const add = (geometry, color) => parts.push({ geometry, color });
    for (let i = 0; i < count; i++) {
      const [from, to] = [i / count, (i + 1) / count];
      add(beamBetween(at(0, from, -0.06), at(0, to, -0.06), half * 2, 0.12), COLOR.deck);
      for (const side of [-half, half]) {
        add(beamBetween(at(side, from, -0.22), at(side, to, -0.22), 0.12, 0.42), COLOR.bridge);
        for (const rise of [0.12, 1.15])
          add(beamBetween(at(side, from, rise), at(side, to, rise), 0.06, 0.05), COLOR.bridgeRail);
      }
    }
    const bars = Math.round(frame.length / 0.2);
    for (let i = 0; i <= bars; i++)
      for (const side of [-half, half]) {
        const [thick, share] = [i % 10 ? 0.022 : 0.07, i / bars];
        const [x, y, z] = at(side, share, 0.6);
        add(boxAt(thick, 1.1, thick, x, y, z, frame.angle), COLOR.bridgeRail);
      }
    WeirPool.EEL_PIE_BRIDGE_PIERS.forEach(([[ax, az], [bx, bz]]) => {
      const [middleX, middleZ] = [(ax + bx) / 2, (az + bz) / 2];
      const share =
        Math.hypot(middleX - BRIDGE_LINE[0][0], middleZ - BRIDGE_LINE[0][1]) / frame.length;
      const wide = Math.hypot(bx - ax, bz - az) / 2 + 0.2;
      const top = deckHeight(share) - 0.42;
      const pier = new THREE.CylinderGeometry(1, 0.86, top + 2, 4, 1)
        .rotateY(Math.PI / 4)
        .scale(wide * 1.3, 1, PIER_HALF * 1.3)
        .rotateY(frame.angle);
      add(pier.translate(...frame.at(0, top / 2 - 1, frame.length * share)), COLOR.concrete);
    });
    add(
      framedBox(frame, 3.4, 3.4, 1.4, 0, deckHeight(1) - 1.75, frame.length + 0.2),
      COLOR.concrete,
    );
    const ramp = [frame.length + 0.6, frame.length + 8];
    add(
      beamBetween(frame.at(0, 3.42, ramp[0]), frame.at(0, GROUND + 0.02, ramp[1]), 2.4, 0.16),
      COLOR.deck,
    );
    for (const side of [-half, half])
      add(
        beamBetween(
          frame.at(side, 4.5, ramp[0]),
          frame.at(side, GROUND + 1.1, ramp[1]),
          0.06,
          0.06,
        ),
        COLOR.bridgeRail,
      );
    return parts;
  }

  /** Lay a slope between two heights, by the frame it is in, the metres along that it spans, and its [back, height] at each fold. */
  function slopeParts(place, [u0, u1], folds, color) {
    return folds.slice(1).map(([v, height], i) => {
      const [fromV, fromHeight] = folds[i];
      const corners = [
        [u0, fromV, fromHeight],
        [u1, fromV, fromHeight],
        [u1, v, height],
        [u0, v, height],
      ].map(([u, inland, y]) => {
        const [x, z] = place(u, inland);
        return [x, y, z];
      });
      const geometry = new THREE.BufferGeometry();
      const [a, b, c, d] = corners;
      geometry.setAttribute(
        "position",
        new THREE.Float32BufferAttribute([a, c, b, a, d, c].flat(), 3),
      );
      geometry.computeVertexNormals();
      if (geometry.attributes.normal.getY(0) < 0) {
        geometry.setAttribute(
          "position",
          new THREE.Float32BufferAttribute([a, b, c, a, c, d].flat(), 3),
        );
        geometry.computeVertexNormals();
      }
      return { geometry, color };
    });
  }

  /** Find the height of the foreshore at metres inland of the water's edge, from the folds that it is laid in. */
  function foreshoreHeight(v) {
    const below = FORESHORE_FOLDS.findIndex(([fold]) => v >= fold);
    const i = below < 0 ? FORESHORE_FOLDS.length - 1 : Math.max(1, below);
    const [[from, high], [to, low]] = [FORESHORE_FOLDS[i - 1], FORESHORE_FOLDS[i]];
    return lerp(high, low, Math.min(1, Math.max(0, (from - v) / (from - to))));
  }

  /** Give a place on the foreshore, by metres along and inland and its height, as [x, y, z]. */
  const onShore = (u, v, y = foreshoreHeight(v)) => {
    const [x, z] = onForeshore(u, v);
    return [x, y, z];
  };

  /** Lay the concrete ramp down from the road and the gravel below it, strewn with stones, into the water. */
  function gravelParts(random) {
    const { width, steps } = FORESHORE;
    const colors = [0x9c988d, 0xb29f7f, 0x776d59];
    const slopes = colors.flatMap((color, i) =>
      slopeParts(onForeshore, [steps, width], FORESHORE_FOLDS.slice(i, i + 2), color),
    );
    const [, [top]] = FORESHORE_FOLDS;
    const stones = Array.from({ length: 420 }, (_, i) => {
      const [u, v] = [steps + 0.2 + random() * (width - steps - 0.4), random() * (top + 1) - 1];
      const size = 0.025 + random() * random() * 0.09;
      return {
        geometry: new THREE.IcosahedronGeometry(size, 0).translate(...onShore(u, v)),
        color: [0xa3926f, 0x8a7d66, 0xc4b496, 0x9b968a][i % 4],
      };
    });
    const kerb = {
      geometry: rodBetween(onShore(steps, top), onShore(width, top), 0.11, 4),
      color: 0xaaa69a,
    };
    return [...slopes, ...stones, kerb];
  }

  /** Stand the two rows of short timber stubs across the gravel. */
  function stubParts(random) {
    const { width, steps } = FORESHORE;
    return [3.9, 0.9].flatMap((v) =>
      Array.from({ length: Math.floor((width - steps - 1) / 1.7) }, (_, i) => {
        const u = steps + 0.8 + i * 1.7 + random() * 0.15;
        const top = onShore(u, v, foreshoreHeight(v) + 0.22 + random() * 0.14);
        return { geometry: rodBetween(onShore(u, v), top, 0.075, 6), color: COLOR.timber };
      }),
    );
  }

  /** Run the steps down beside the bridge's quay into the water, with the stepped cheek that holds the gravel off them. */
  function foreshoreStepParts() {
    const { back, steps } = FORESHORE;
    const [tread, foot] = [0.5, -1];
    const angle = Math.atan2(0.7615, -0.6481);
    const block = (u, v, width, top, color) => {
      const [x, z] = onForeshore(u, v);
      return { geometry: boxAt(tread, top + 1, width, x, (top - 1) / 2, z, angle), color };
    };
    return Array.from({ length: Math.round((back - foot) / tread) }, (_, i) => {
      const v = back - (i + 0.5) * tread;
      const top = lerp(GROUND, 0, (i + 1) / ((back - foot) / tread));
      return [
        block(steps / 2, v, steps, top, v > 0.5 ? COLOR.concrete : 0x77735f),
        block(steps, v, 0.3, Math.max(top, foreshoreHeight(v)) + 0.08, 0x989386),
      ];
    }).flat();
  }

  /** Rail the tops of the walls at both sides of the foreshore. */
  function foreshoreRailParts() {
    const { width, back } = FORESHORE;
    return [-0.15, width + 0.15].flatMap((u) => [
      ...[0.55, 1.05].map((rise) => ({
        geometry: rodBetween(
          onShore(u, 0, GROUND + rise),
          onShore(u, back, GROUND + rise),
          0.035,
          5,
        ),
        color: IRON,
      })),
      ...Array.from({ length: 5 }, (_, i) => {
        const v = 0.15 + (i * (back - 0.3)) / 4;
        return {
          geometry: rodBetween(onShore(u, v, GROUND), onShore(u, v, GROUND + 1.12), 0.065, 6),
          color: IRON,
        };
      }),
    ]);
  }

  /** Gather geese, ducks and pigeons where they are fed, on the gravel. */
  function foreshoreFowlParts(random) {
    const flock = [
      ["goose", 5, 0.5],
      ["goose", 6.1, 1.4],
      ["goose", 6.9, 0.3],
      ["goose", 8.2, 0.9],
      ["duck", 4.2, 1.5],
      ["duck", 9.4, 0.2],
      ["goose", 17.5, 0.4],
      ...Array.from({ length: 16 }, () => ["pigeon", 4 + random() * 22, 0.8 + random() * 3.4]),
    ];
    return flock.flatMap(([kind, u, v]) =>
      WeirPool.standingFowl.parts({
        position: onShore(u, v),
        angle: random() * Math.PI * 2,
        kind,
      }),
    );
  }

  /** Park the pink and white ice cream van at the head of the slip. */
  function iceCreamVanParts() {
    const frame = frameBetween(onForeshore(19, 9.4), onForeshore(24, 9.4));
    const [PINK, CREAM, GLAZING, TYRE] = [0xe89ab4, 0xf3efe6, 0x2a3640, 0x1c1c1e];
    const block = ([wide, high, long], [across, rise, along], color) => ({
      geometry: framedBox(frame, wide, high, long, across, GROUND + rise, along),
      color,
    });
    const wheels = [-0.95, 0.95].flatMap((across) =>
      [0.8, 3.9].map((along) => block([0.25, 0.66, 0.66], [across, 0.33, along], TYRE)),
    );
    return [
      block([2.1, 0.7, 3.4], [0, 0.75, 1.7], PINK),
      block([2.1, 1.5, 3.4], [0, 1.85, 1.7], CREAM),
      block([2.16, 0.22, 3.46], [0, 2.71, 1.7], PINK),
      block([2.14, 0.75, 1.5], [0, 1.75, 1.6], GLAZING),
      block([2, 0.9, 1.4], [0, 0.85, 4.1], CREAM),
      block([1.96, 0.65, 0.9], [0, 1.62, 3.85], GLAZING),
      block([2.02, 0.12, 1], [0, 2, 3.85], CREAM),
      block([1.5, 0.55, 0.06], [0, 1.95, -0.02], 0x6fb6d8),
      block([0.5, 0.4, 0.5], [0, 3.02, 2.6], 0xf6d774),
      ...wheels,
    ];
  }

  /** Lay the foreshore by the footbridge, after a photograph from the Embankment, with all that is on and about it. */
  function foreshoreParts() {
    const random = util.seededRandom(1889);
    return [
      ...gravelParts(random),
      ...stubParts(random),
      ...foreshoreStepParts(),
      ...foreshoreRailParts(),
      ...foreshoreFowlParts(random),
      ...iceCreamVanParts(),
    ];
  }

  /** Lay the rowing club's slipway, and its wide shallow steps down into the river. */
  function slipAndStepParts() {
    const [from, to, slipTo] = ROWING_STEPS.span;
    const angle = Math.atan2(...ROWING_STEPS.right);
    const steps = Array.from({ length: 8 }, (_, i) => {
      const [top, tread] = [2.55 - i * 0.44, 1.3];
      const [x, z] = onSteps((from + to) / 2, STEPS_BACK - (i + 0.5) * tread + 0.65);
      return {
        geometry: boxAt(tread + 0.02, 1.4, to - from, x, top - 0.7, z, angle),
        color: i > 4 ? 0x77735f : 0x9c968a,
      };
    });
    const noses = steps.map((_, i) => {
      const [x, z] = onSteps((from + to) / 2, STEPS_BACK - (i + 1) * 1.3 + 0.62);
      return {
        geometry: boxAt(0.05, 0.4, to - from, x, 2.55 - i * 0.44 - 0.22, z, angle),
        color: 0x5f5b50,
      };
    });
    return [
      ...steps,
      ...noses,
      ...slopeParts(
        onSteps,
        [to - 0.4, slipTo],
        [
          [STEPS_BACK, 2.6],
          [-6.2, 0.1],
          [-8.4, -0.7],
        ],
        0x8b8577,
      ),
    ];
  }

  /** Stand the piles that boats lie at in the water. */
  const pileParts = () =>
    eelPieMoorings.PILES.map(([x, z], i) => ({
      geometry: new THREE.CylinderGeometry(0.17, 0.2, 7.4, 8).translate(x, 0.3 + (i % 3) * 0.2, z),
      color: COLOR.timber,
    }));

  /** Stand the white posts along the yard's pontoon, with dark rails between them, and lay up boats and timber on the quay behind. */
  function yardThingParts() {
    const { YARD_POSTS } = eelPieMoorings;
    const posts = YARD_POSTS.map(([x, z], i) => ({
      geometry: boxAt(0.34, i % 2 ? 4.4 : 5.2, 0.34, x, 1.6, z, 0.4),
      color: 0xe4e3dc,
    }));
    const rails = YARD_POSTS.slice(1).flatMap(([x, z], i) =>
      [1.25, 1.75].map((y) => ({
        geometry: rodBetween([YARD_POSTS[i][0], y, YARD_POSTS[i][1]], [x, y, z], 0.035, 4),
        color: 0xd9dad5,
      })),
    );
    const laidUp = [
      [{ kind: "flybridge", length: 8.4, color: 0xe9e8e2, roof: 0x2a3f6e }, -240.6, -1782, 1.75],
      [{ kind: "covered", length: 6.4, color: 0x8e2f2b, roof: 0x3f77b4 }, -233.6, -1780.4, 1.2],
    ].flatMap(([boat, x, z, angle]) =>
      WeirPool.houseboats.partsOf(boat).map(({ geometry, color }) => ({
        geometry: geometry.rotateY(angle).translate(x, GROUND + 0.85, z),
        color,
      })),
    );
    return [...posts, ...rails, ...laidUp];
  }

  /** Stand turned balusters in a run between square piers under a stone rail, on top of a wall along a line, so many metres apart. */
  function balustradeParts(line, { stone, every = 0.31, sides = 5 }) {
    const profile = [
      [0.09, 0],
      [0.09, 0.08],
      [0.045, 0.14],
      [0.1, 0.32],
      [0.045, 0.56],
      [0.085, 0.64],
    ].map(([radius, y]) => new THREE.Vector2(radius, y));
    return line.slice(1).flatMap((end, i) => {
      const frame = frameBetween(line[i], end);
      const inland = 0.28;
      const box = (across, height, long, y, along) => ({
        geometry: framedBox(frame, across, height, long, -inland, y, along),
        color: stone,
      });
      const bays = Math.max(1, Math.round(frame.length / 5.4));
      const bay = frame.length / bays;
      const parts = [
        box(0.42, 0.18, frame.length, GROUND + 0.09, frame.length / 2),
        box(0.36, 0.14, frame.length, GROUND + 0.89, frame.length / 2),
      ];
      for (let k = 0; k <= bays; k++) parts.push(box(0.5, 1.1, 0.5, GROUND + 0.55, k * bay));
      if (frame.length < 3) return parts;
      for (let along = 0.45; along < frame.length - 0.3; along += every) {
        if (along % bay < 0.35 || bay - (along % bay) < 0.35) continue;
        parts.push({
          geometry: new THREE.LatheGeometry(profile, sides).translate(
            ...frame.at(-inland, GROUND + 0.18, along),
          ),
          color: stone,
        });
      }
      return parts;
    });
  }

  const IRON = 0x2a2d2f;
  /** The lamps that stand among the beds before the Barmy Arms, as [x, z]. */
  const BED_LAMPS = [
    [-402, -1799],
    [-395.2, -1802.4],
  ];

  /** Build a black cast-iron lamp post with a lantern at its top. */
  const lampParts = (x, z) => [
    { geometry: rodBetween([x, GROUND, z], [x, GROUND + 0.9, z], 0.13, 8), color: IRON },
    { geometry: rodBetween([x, GROUND, z], [x, GROUND + 4.2, z], 0.06, 7), color: IRON },
    { geometry: boxAt(0.7, 0.05, 0.05, x, GROUND + 3.8, z), color: IRON },
    {
      geometry: new THREE.CylinderGeometry(0.24, 0.13, 0.5, 6).translate(x, GROUND + 4.45, z),
      color: 0xe6e3d2,
    },
    { geometry: new THREE.ConeGeometry(0.3, 0.28, 6).translate(x, GROUND + 4.84, z), color: IRON },
  ];

  /** Stand the Embankment's lamps, and the posts and two rails along its edge. */
  function embankmentParts() {
    const parts = [];
    let untilLamp = 6;
    EMBANKMENT.slice(1).forEach((end, i) => {
      const frame = frameBetween(EMBANKMENT[i], end);
      for (const y of [0.55, 1.02])
        parts.push({
          geometry: framedBox(frame, 0.05, 0.05, frame.length, -0.35, GROUND + y, frame.length / 2),
          color: IRON,
        });
      const posts = Math.max(1, Math.round(frame.length / 2.1));
      for (let post = 0; post < posts; post++)
        parts.push({
          geometry: framedBox(
            frame,
            0.09,
            1.1,
            0.09,
            -0.35,
            GROUND + 0.55,
            (post * frame.length) / posts,
          ),
          color: IRON,
        });
      for (untilLamp -= frame.length; untilLamp < 0 && frame.length > 8; untilLamp += 27) {
        const [x, , z] = frame.at(-0.9, 0, Math.max(0.5, frame.length + untilLamp));
        parts.push(...lampParts(x, z));
      }
    });
    return [...parts, ...BED_LAMPS.flatMap(([x, z]) => lampParts(x, z))];
  }

  /** Build the made-up pontoon before the Richmond Yacht Club, and the long sloping gangway of the Twickenham one. */
  function clubPontoonParts() {
    const { pontoons } = WeirPool;
    const { PONTOONS, HAM_GANGWAY, PONTOON_HALF } = eelPieMoorings;
    return [
      ...pontoons.pontoonAlong(PONTOONS.ham, PONTOON_HALF),
      ...pontoons.gangwayToBank(...HAM_GANGWAY),
      ...util.gangwayParts([-177.6, 0.7, -1858.9], [-166.4, GROUND + 0.05, -1858.6], {
        width: 1.3,
        railColor: 0xeceee9,
        deckColor: 0x8d918f,
        isLatticed: false,
      }),
    ];
  }

  /** Ground that nothing grows on by itself: the White Swan's terrace and shore, and the white house by the lane next to it. */
  const BUILT_OVER = [
    [
      [-104.6, -1878],
      [-104.6, -1860.6],
      [-78, -1860.6],
      [-78, -1872.4],
      [-88.8, -1872.4],
      [-88.8, -1878],
    ],
    [
      [-121, -1891],
      [-109, -1891],
      [-109, -1904],
      [-121, -1904],
    ],
    EYOT_LAWN,
  ];

  /** Build the small inflatable drawn up before the White Swan: grey tubes with blue ends, a floor and an outboard. */
  function inflatableParts({ x, z, angle, length }) {
    const [GREY, BLUE, half, radius] = [0xc4c8ca, 0x31538f, 0.55, 0.23];
    const [bow, stern, middle] = [length / 2, -length / 2, length * 0.1];
    const tube = (from, to, color, end = radius) => ({
      geometry: rodBetween(from, to, radius, 9, end),
      color,
    });
    return [
      ...[-half, half].flatMap((side) => [
        tube([side, 0.3, -middle], [side, 0.3, bow - 0.7], GREY),
        tube([side, 0.3, stern], [side, 0.3, -middle], BLUE),
        tube([side, 0.3, bow - 0.75], [side * 0.15, 0.42, bow], GREY, 0.2),
      ]),
      { geometry: boxAt(1, 0.06, length - 0.8, 0, 0.2, -0.2), color: 0x7f8486 },
      { geometry: boxAt(1, 0.42, 0.08, 0, 0.36, stern + 0.35), color: 0x5b6063 },
      { geometry: boxAt(0.26, 0.42, 0.36, 0, 0.78, stern + 0.15), color: 0x23262a },
    ].map(({ geometry, color }) => ({
      geometry: geometry.rotateX(-0.05).rotateY(angle).translate(x, 0.2, z),
      color,
    }));
  }

  /** Lay up the two small boats before the White Swan, and float the orange buoy off it. */
  function swanShoreParts() {
    const { tender, inflatable, buoy } = eelPieMoorings.SWAN_SHORE;
    const { x, z, radius } = buoy;
    return [
      ...WeirPool.houseboats
        .partsOf({ kind: "dinghy", length: tender.length, color: 0xe6e2d6, roof: 0xb98a63 })
        .map(({ geometry, color }) => ({
          geometry: geometry.rotateY(tender.angle).translate(tender.x, 0.42, tender.z),
          color,
        })),
      ...inflatableParts(inflatable),
      { geometry: new THREE.SphereGeometry(radius, 18, 12).translate(x, 0.3, z), color: 0xee8420 },
      {
        geometry: rodBetween([x - 0.5, 0.05, z + 0.55], [x + 0.5, 0.05, z + 0.55], 0.13, 8),
        color: 0x31538f,
      },
    ];
  }

  /** Float a round mooring buoy: orange, with a pale top, and a ring to tie to. */
  function mooringBuoyParts({ x, z, radius }) {
    const ring = radius + 0.2;
    return [
      { geometry: new THREE.SphereGeometry(radius, 16, 10).translate(x, 0.14, z), color: 0xe8642c },
      {
        geometry: new THREE.SphereGeometry(
          radius + 0.008,
          16,
          4,
          0,
          Math.PI * 2,
          0,
          0.75,
        ).translate(x, 0.14, z),
        color: 0xe6e0d2,
      },
      { geometry: rodBetween([x, ring, z], [x, ring + 0.16, z], 0.05, 6), color: 0x4a4e52 },
    ];
  }

  /** Moor the low flat workboat before the Barmy Arms: grey sides, a red edge, a deck and an outboard tipped up at its stern. */
  function puntParts() {
    const { x, z, angle, length } = eelPieMoorings.BARMY_PUNT;
    const [RIM, HULL, width] = [0xa32a2c, 0x59606a, 1.5];
    const stern = -length / 2;
    return [
      { geometry: boxAt(width, 0.4, length, 0, 0.12, 0), color: HULL },
      { geometry: boxAt(width - 0.24, 0.04, length - 0.3, 0, 0.33, 0), color: 0x77736a },
      ...[-1, 1].flatMap((side) => [
        {
          geometry: boxAt(0.12, 0.16, length, side * (width / 2 - 0.05), 0.38, 0),
          color: RIM,
        },
        { geometry: boxAt(width, 0.16, 0.12, 0, 0.38, side * (length / 2 - 0.05)), color: RIM },
      ]),
      { geometry: boxAt(0.3, 0.32, 0.5, 0, 0.86, stern - 0.1), color: 0xe4e6e6 },
      {
        geometry: rodBetween([0, 0.75, stern - 0.15], [0, 0.3, stern - 0.55], 0.08, 6),
        color: 0xc9cdcf,
      },
    ].map(({ geometry, color }) => ({
      geometry: geometry.rotateY(angle).translate(x, 0, z),
      color,
    }));
  }

  /** Park a few plain cars behind the hedges before the Barmy Arms and the cottages, by metres along the Embankment's wall and colour. */
  function parkedCarParts() {
    const car = { length: 4.2, height: 1.45, cab: 0.52, back: -0.06 };
    const onEmbankment = placeAt([-416.3, -1782.5], [0.899, -0.438]);
    return [
      [-4, 0x7a1f24],
      [-0.6, 0xe4e5e2],
      [4.6, 0x2b2f33],
      [8.8, 0xa5231f],
      [12, 0x23262a],
      [15.4, 0xc9cccd],
      [29.6, 0x33383d],
      [32.8, 0xb3261f],
    ].flatMap(([along, color]) => {
      const [x, z] = onEmbankment(along, 13);
      return WeirPool.swanIslandYard.vehicleParts({ x, z, angle: 0.45 }, car, color);
    });
  }

  /** List all that is built here as parts to merge. */
  const listParts = () => [
    ...bridgeParts(),
    ...foreshoreParts(),
    ...slipAndStepParts(),
    ...pileParts(),
    ...yardThingParts(),
    ...balustradeParts(GARDEN_WALL.slice(1), { stone: 0xd5d0c3 }),
    ...balustradeParts(EYOT_BALUSTRADE, { stone: 0xa8a494, every: 0.44, sides: 4 }),
    ...embankmentParts(),
    ...clubPontoonParts(),
    ...swanShoreParts(),
    ...mooringBuoyParts(eelPieMoorings.SLIP_BUOY),
    ...mooringBuoyParts(eelPieMoorings.EYOT_BUOY),
    ...puntParts(),
    ...parkedCarParts(),
  ];

  return {
    EMBANKMENT,
    GARDEN_WALL,
    EYOT_WALL,
    EYOT_STEPS,
    BUILT_OVER,
    groundCuts,
    isMainlandBuilt,
    isIslandBuilt,
    isIslandWalled: isIslandBuilt,
    onForeshore,
    onSteps,
    buildWalls,
    listParts,
  };
})();

/**
 * Build the small things along the island's quays that a building kit suits: the wharf's white rails, and the summerhouse, flagpole and
 * dark red hut on the quay by the slipway.
 * @param {object} kit From createBuildingKit.
 */
WeirPool.addEelPieFrontage = (kit) => {
  const {
    COLOR,
    surfaces,
    createFrame,
    createWall,
    clad,
    addPanel,
    addMass,
    addOpening,
    addRailing,
    addBar,
    addBrace,
    crownOf,
    addVault,
  } = kit;
  const onMap = createFrame([0, 0], [1, 0]);
  const rail = (line, color) =>
    addRailing(
      onMap,
      line.map(([x, z]) => [x, -z]),
      0,
      color,
    );

  /** Build the six-sided summerhouse, pale yellow with white frames, on a cross-braced base and under a pale pointed roof. */
  function addSummerhouse() {
    const frame = createFrame([-406.9, -1740.9], [-0.9, 0.44]);
    const [sill, eaves, BRACES] = [1, 2.55, 0x6b4a35];
    const cornerAt = (i, radius) => {
      const angle = ((i + 0.5) / 6) * Math.PI * 2;
      return [Math.cos(angle) * radius, Math.sin(angle) * radius];
    };
    for (let i = 0; i < 6; i++) {
      const [a, b] = [cornerAt(i, 1.5), cornerAt(i + 1, 1.5)];
      const wall = createWall(frame, a, b);
      const face = [
        [0, 0],
        [wall.length, 0],
        [wall.length, eaves],
        [0, eaves],
      ];
      clad(wall, face, surfaces.timber, 0xe9d98c);
      addOpening(wall, "dormer", [wall.length / 2 - 0.4, 1.2, 0.8, 0.95]);
      for (const y of [0.08, sill])
        addBar(wall, [0, wall.length], [y - 0.05, y + 0.05], [0, 0.06], BRACES);
      const bay = wall.length / 2;
      for (const s of [0, bay]) {
        addBrace(wall, [s, 0.1], [s + bay, sill], BRACES, 0.08);
        addBrace(wall, [s, sill], [s + bay, 0.1], BRACES, 0.08);
      }
      const [[u0, v0], [u1, v1]] = [cornerAt(i, 1.85), cornerAt(i + 1, 1.85)];
      addPanel(
        surfaces.roof,
        [frame.at(u0, eaves - 0.05, v0), frame.at(u1, eaves - 0.05, v1), frame.at(0, 3.75, 0)],
        [
          [0, 0],
          [1.8, 0],
          [0.9, 2],
        ],
        0xa3abb3,
      );
    }
  }

  /** Build the dark red hut, end on to the river, under a rounded roof with a pale scalloped edge. */
  function addHut() {
    const frame = createFrame([-399.4, -1744.2], [-0.9, 0.44]);
    const [middle, half, spring, rise] = [2.4, 1.25, 1.65, 0.85];
    const [front, back] = [0.4, 4.4];
    const RED = 0x6d2b2b;
    addMass(
      frame,
      [middle - half, middle + half, front, back],
      [0.25, spring],
      surfaces.timber,
      RED,
    );
    const wall = createWall(frame, [0, front], [2 * middle, front]);
    const crown = crownOf(middle, spring, half, rise);
    clad(wall, crown, surfaces.timber, RED);
    clad(createWall(frame, [2 * middle, back], [0, back]), crown, surfaces.timber, RED);
    const roof = crownOf(middle, spring - 0.05, half + 0.15, rise + 0.15);
    addVault(frame, roof, [front - 0.3, back + 0.2], surfaces.plain, 0x6f787c);
    roof.slice(1).forEach(([s, y], i) => addBrace(wall, roof[i], [s, y - 0.03], 0xd9d6cc, 0.12));
    addOpening(wall, "dormer", [middle - 0.35, 1.2, 0.7, 0.75]);
  }

  addSummerhouse();
  const quay = createFrame([-403.3, -1745.3], [-0.9, 0.44]);
  addMass(quay, [-0.05, 0.05, -0.05, 0.05], [0, 7.4], surfaces.plain, COLOR.white);
  addHut();
  rail(
    [
      [-286, -1777.9],
      [-267, -1783.4],
      [-252.2, -1787.5],
      [-233, -1784.4],
    ],
    COLOR.white,
  );
};

/**
 * Ids in OpenStreetMap of the flats behind the lawn on the Twickenham side, across from the island's upstream tip: Thames Eyot, and Eyot
 * Lodge just downstream of it.
 */
WeirPool.EEL_PIE_EYOT_IDS = [284814118, 397007165];

/**
 * Build Thames Eyot, Eyot Lodge, the white pavilion upstream of them and what is on their long river wall. All are after three
 * photographs taken from the river, one of them the front seen straight on, from which the sections and windows were counted. Footprints
 * are from OpenStreetMap but for the pavilion's, which is not mapped and was placed by its bearings in two of the photographs, good to
 * about four metres along the wall. Heights are judged by eye. The back, which no photograph shows, is made up and plain.
 * @param {object} kit From createBuildingKit.
 */
WeirPool.addEelPieEyot = (kit) => {
  const { surfaces, createFrame, createWall, wallsOf, clad, cladStrip, addPanel, addPatch } = kit;
  const { addMass, addBar, addDeck, addSlopedRoof } = kit;
  const { EYOT_WALL, EYOT_STEPS } = WeirPool.eelPieEmbankment;
  const [WHITE, GLASS, CURTAIN, DARK_GLASS] = [0xeeeee8, 0x35424a, 0xa9b1b0, 0x232c32];
  const [BRICK, TOWER_BRICK, LINE, TILE] = [0x977263, 0xa67c68, 0x574640, 0x7a5748];
  const [LODGE_BRICK, LODGE_TILE, SHADE] = [0xb99a78, 0xb0705a, 0x3f3530];
  const RIVER_BED = -5;
  const onMap = createFrame([0, 0], [1, 0]);
  /** Turn a map position into one for onMap, whose inland is north. */
  const flat = ([x, z]) => [x, -z];
  const wallBetween = (from, to) => createWall(onMap, flat(from), flat(to));

  /** The corners of Thames Eyot: its front from its upstream end down to the other, and its back on the way up again. */
  const FRONT = [
    [-672.3, -1536.5],
    [-659.2, -1564.4],
    [-629.4, -1605.3],
    [-607.5, -1627.3],
  ];
  const BACK = [
    [-613.4, -1633.6],
    [-639, -1610.5],
    [-667, -1571.8],
    [-680.9, -1540.5],
  ];
  const [STOREY, PLINTH, EAVES, TOP, TOWER_TOP] = [2.8, 0.35, 8.8, 11.5, 14.6];
  /** Metres that the tiled storey leans back by from its foot to its top. */
  const LEAN = 1.15;
  /** The windows of its three sections, bay by bay from upstream: broad, narrow, or a small pair. */
  const SECTIONS = ["BBBPBBPN", "NPBBPNBBNPBBPN", "NPBBPBBB"];
  const BROAD = { width: 2.1, height: 1.6 };
  const NARROW = { width: 1.35, height: 1.6 };

  /** Glaze a white window of so many lights across, each with a small pane over it, by its left edge, foot, width and height. */
  function addLights(wall, [from, foot, width, height], lights, out = 0.06, isCurtained = false) {
    addPatch(wall, [from, foot, width, height], surfaces.plain, WHITE, out);
    const [bar, split] = [0.075, height * 0.68];
    const each = (width - bar) / lights;
    for (let i = 0; i < lights; i++) {
      const left = from + bar + i * each;
      const glass = isCurtained && i !== 1 ? CURTAIN : GLASS;
      for (const [low, high] of [
        [bar, split],
        [split + bar, height - bar],
      ])
        addPatch(
          wall,
          [left, foot + low, each - bar, high - low],
          surfaces.plain,
          glass,
          out + 0.02,
        );
    }
  }

  /** Set the window or windows of one bay of a brick floor, about the middle of the bay. */
  function addBay(wall, kind, middle, floor, isCurtained) {
    const sill = PLINTH + floor * STOREY + 0.65;
    if (kind === "P") {
      for (const side of [-0.72, 0.72])
        addLights(wall, [middle + side - 0.36, sill + 0.35, 0.72, 1.1], 1);
      return;
    }
    const { width, height } = kind === "B" ? BROAD : NARROW;
    const lights = kind === "B" ? 3 : 2;
    addLights(wall, [middle - width / 2, sill, width, height], lights, 0.06, isCurtained);
  }

  /** Stand a white window out of the tiled storey, with dark cheeks and a lead top. */
  function addMansardWindow(wall, kind, middle) {
    const width = { B: 2.1, P: 1.9, N: 1.3 }[kind];
    const [low, high] = [EAVES + 0.4, EAVES + 2.15];
    const [from, to] = [middle - width / 2 - 0.12, middle + width / 2 + 0.12];
    addBar(wall, [from, to], [low - 0.08, high + 0.1], [-LEAN, -0.02], TILE, surfaces.roof);
    addPatch(wall, [from, low - 0.08, to - from, high - low + 0.18], surfaces.plain, WHITE);
    addBar(wall, [from - 0.08, to + 0.08], [high + 0.1, high + 0.2], [-LEAN, 0.1], 0x6a6764);
    addLights(wall, [middle - width / 2, low, width, high - low], kind === "N" ? 2 : 3, 0.02);
  }

  /** Hang a small dark-railed balcony before a window of the second floor up. */
  function addIronBalcony(wall, middle) {
    const floor = PLINTH + 2 * STOREY + 0.15;
    const span = [middle - 1.25, middle + 1.25];
    addBar(wall, span, [floor, floor + 0.12], [0, 0.7], LINE);
    for (const y of [0.4, 0.68, 0.96])
      addBar(wall, span, [floor + y, floor + y + 0.04], [0.64, 0.68], 0x2c2a2a);
  }

  /** Draw the dark lines of a wall: one at each floor, and the gutter and shadow under the tiled storey. */
  function addFloorLines(wall) {
    const span = [0, wall.length];
    addBar(wall, span, [0, PLINTH], [0, 0.08], LINE, surfaces.brick);
    for (const floor of [1, 2]) {
      const y = PLINTH + floor * STOREY + 0.1;
      addBar(wall, span, [y - 0.09, y + 0.09], [0, 0.07], LINE);
    }
    addBar(wall, [-0.1, wall.length + 0.1], [EAVES - 0.22, EAVES + 0.02], [0, 0.34], LINE);
  }

  /** Fill one section of the river front with its bays, between two distances along its wall. */
  function addSection(wall, [from, to], bays, balconies) {
    const each = (to - from) / bays.length;
    [...bays].forEach((kind, i) => {
      const middle = from + (i + 0.5) * each;
      for (let floor = 0; floor < 3; floor++)
        addBay(wall, kind, middle, floor, (i * 5 + floor * 3) % 7 < 2);
      addMansardWindow(wall, kind, middle);
      if (balconies.includes(i)) addIronBalcony(wall, middle);
    });
    for (let i = 2; i < bays.length; i += 4) {
      const s = from + i * each;
      addBar(wall, [s - 0.06, s + 0.06], [0, EAVES - 0.2], [0, 0.12], 0x3c3431);
    }
  }

  /** Move an outline's corners in from its sides by some metres; it runs anticlockwise on a plan with north upwards. */
  function shrink(corners, inset) {
    return corners.map(([x, y], i) => {
      const [before, after] = [corners.at(i - 1), corners[(i + 1) % corners.length]].map(
        ([otherX, otherY], side) => {
          const [dx, dy] = side ? [otherX - x, otherY - y] : [x - otherX, y - otherY];
          const length = Math.hypot(dx, dy);
          return [-dy / length, dx / length];
        },
      );
      const scale = inset / (1 + before[0] * after[0] + before[1] * after[1]);
      return [x + (before[0] + after[0]) * scale, y + (before[1] + after[1]) * scale];
    });
  }

  /** Lean the tiled storey back all round from the gutters to a flat roof with a dark edge. */
  function addMansard(outline) {
    const [foot, head] = [shrink(outline, -0.12), shrink(outline, LEAN)];
    const slope = Math.hypot(TOP - EAVES, LEAN);
    foot.forEach((corner, i) => {
      const next = (i + 1) % foot.length;
      const length = Math.hypot(foot[next][0] - corner[0], foot[next][1] - corner[1]);
      const corners = [
        [corner, EAVES],
        [foot[next], EAVES],
        [head[next], TOP],
        [head[i], TOP],
      ].map(([[u, v], y]) => onMap.at(u, y, v));
      const uvs = [
        [0, 0],
        [length, 0],
        [length, slope],
        [0, slope],
      ];
      addPanel(surfaces.roof, corners, uvs, TILE);
      const edge = createWall(onMap, head[i], head[next]);
      addBar(edge, [0, edge.length], [TOP - 0.1, TOP + 0.08], [-0.2, 0.1], LINE);
    });
    for (const [a, b, c, d] of [
      [0, 1, 6, 7],
      [1, 2, 5, 6],
      [2, 3, 4, 5],
    ])
      addDeck(
        onMap,
        [a, b, c, d].map((i) => head[i]),
        TOP,
        0x57504c,
      );
  }

  /**
   * Raise a square brick tower astride one of the front's bends, with three slim strips of pale glass up its middle, a white doorway at
   * its foot and a slot in its head.
   */
  function addTower([before, bend, after]) {
    const unit = ([ax, az], [bx, bz]) => {
      const length = Math.hypot(bx - ax, bz - az);
      return [(bx - ax) / length, (bz - az) / length];
    };
    const [first, second] = [unit(before, bend), unit(bend, after)];
    const frame = createFrame(bend, [first[0] + second[0], first[1] + second[1]]);
    const [half, near, far] = [2.15, -0.75, 3.7];
    const rect = [-half, half, near, far];
    addMass(frame, rect, [0, TOWER_TOP], surfaces.brick, TOWER_BRICK, 0x57504c);
    const { front, right, back, left } = wallsOf(frame, rect);
    for (const wall of [front, right, back, left]) {
      const span = [-0.06, wall.length + 0.06];
      addBar(wall, span, [TOWER_TOP - 0.05, TOWER_TOP + 0.14], [-0.2, 0.08], LINE);
      addBar(wall, span, [TOWER_TOP - 0.75, TOWER_TOP - 0.65], [0, 0.05], LINE);
    }
    addPatch(front, [half - 0.95, 2.9, 1.9, 9.6], surfaces.brick, 0x6f564c, 0.03);
    for (const s of [-0.62, 0, 0.62]) {
      addPatch(front, [half + s - 0.17, 3.1, 0.34, 9.2], surfaces.plain, 0xa9b0ae, 0.05);
      for (let y = 3.6; y < 12; y += 0.62)
        addPatch(front, [half + s - 0.17, y, 0.34, 0.07], surfaces.plain, 0x5d6465, 0.06);
    }
    addPatch(front, [half - 0.55, TOWER_TOP - 1.4, 1.1, 0.34], surfaces.plain, WHITE, 0.05);
    addPatch(front, [half - 0.48, TOWER_TOP - 1.34, 0.96, 0.16], surfaces.plain, DARK_GLASS, 0.06);
    addLights(front, [half - 0.75, 0.1, 1.5, 2.3], 2, 0.05);
    addBar(front, [half - 1.1, half + 1.1], [2.45, 2.6], [0, 0.7], WHITE);
    const pole = [-0.035, 0.035, near + 0.4, near + 0.47];
    addMass(frame, pole, [TOWER_TOP, TOWER_TOP + 2.6], surfaces.plain, 0xb9bcba);
  }

  /** Window the ends and the back of Thames Eyot in plain rows. */
  function addPlainSide(wall) {
    addFloorLines(wall);
    const bays = Math.max(2, Math.round(wall.length / 3.6));
    for (let i = 0; i < bays; i++) {
      const middle = ((i + 0.5) * wall.length) / bays;
      const kind = i % 3 === 1 ? "P" : "N";
      for (let floor = 0; floor < 3; floor++) addBay(wall, kind, middle, floor, false);
      addMansardWindow(wall, "N", middle);
    }
  }

  /** Build Thames Eyot: three floors of dark brick and one of tiles, bent twice along the river, with a tower at each bend. */
  function addThamesEyot() {
    const outline = [...FRONT, ...BACK];
    const walls = outline.map((corner, i) =>
      wallBetween(corner, outline[(i + 1) % outline.length]),
    );
    for (const wall of walls) cladStrip(wall, [-0.5, EAVES], surfaces.brick, BRICK);
    addMansard(outline.map(flat));
    const [first, second, third, ...others] = walls;
    const room = 2.7;
    for (const wall of [first, second, third]) addFloorLines(wall);
    addSection(first, [0.4, first.length - room], SECTIONS[0], []);
    addSection(second, [room, second.length - room], SECTIONS[1], [2, 3, 10, 11]);
    addSection(third, [room, third.length - 0.4], SECTIONS[2], []);
    others.forEach(addPlainSide);
    addTower(FRONT.slice(0, 3));
    addTower(FRONT.slice(1));
  }

  /** Cut a dark recess with a railed balcony on each floor into a corner of Eyot Lodge, over a span of a wall. */
  function addRecess(wall, [from, to]) {
    addPatch(wall, [from, 0, to - from, 8.1], surfaces.plain, SHADE, 0.04);
    for (let floor = 0; floor < 3; floor++) {
      const y = floor * 2.7 + 0.1;
      addPatch(wall, [from + 0.5, y, to - from - 1.2, 2.1], surfaces.plain, GLASS, 0.06);
      addBar(wall, [from, to], [y - 0.1, y + 0.1], [0, 0.5], 0x6b4d3c);
      for (const rail of [0.4, 0.7, 1])
        addBar(wall, [from, to], [y + rail, y + rail + 0.05], [0.42, 0.47], 0x241f1d);
    }
    for (const s of [from, to])
      addBar(wall, [s - 0.12, s + 0.12], [0, 8.1], [0, 0.5], LODGE_BRICK, surfaces.brick);
  }

  /** Build Eyot Lodge: two wings of light brick at a right angle under hipped orange tiles, with dark balconies let into them. */
  function addEyotLodge() {
    const [eaves, width] = [8.1, 7.7];
    const wings = [
      { frame: createFrame([-604.7, -1641.8], [5.2, 5.7]), depth: 16.35 },
      { frame: createFrame([-587.7, -1635.9], [5.7, -5.2]), depth: 15.8 },
    ];
    const sides = wings.map(({ frame, depth }) => {
      const rect = [0, width, 0, depth];
      addMass(frame, rect, [-0.5, eaves], surfaces.brick, LODGE_BRICK);
      addSlopedRoof(frame, [-0.45, width + 0.45, -0.45, depth + 0.45], {
        eaves: eaves - 0.05,
        crown: 11.2,
        inset: width / 2 + 0.44,
        color: LODGE_TILE,
      });
      return wallsOf(frame, rect);
    });
    const [upstream, downstream] = sides;
    const window = (wall, s) => {
      for (const foot of [0.95, 3.65, 6.35]) addLights(wall, [s, foot, 1.5, 1.2], 2);
    };
    for (const { back, front } of sides) for (const wall of [front, back]) window(wall, 1.4);
    window(upstream.front, 4.8);
    addRecess(upstream.right, [0.5, 5.6]);
    addRecess(downstream.front, [4.1, 7.3]);
    addRecess(downstream.right, [0.6, 5.2]);
    for (const s of [2, 6, 10, 13]) window(upstream.left, s);
    for (const s of [7, 11]) window(downstream.right, s);
  }

  /** The pavilion's place, from its corner upstream over the river wall, with its right along that wall downstream. */
  const PAVILION = createFrame([-674.1, -1498.45], [0.5805, -0.8143]);

  /** Build the little white pavilion on the river wall: a room with canted corners and tall small-paned windows under a low dark roof. */
  function addPavilion() {
    const [base, eaves] = [0.75, 3.7];
    const corners = [
      [0, 1.3],
      [1.3, 0],
      [4.6, 0],
      [5.9, 1.3],
      [5.9, 5],
      [0, 5],
    ];
    corners.forEach((corner, i) => {
      const next = corners[(i + 1) % corners.length];
      const wall = createWall(PAVILION, corner, next);
      cladStrip(wall, [-0.5, base], surfaces.brick, 0xa58672);
      cladStrip(wall, [base, eaves], surfaces.render, 0xf2f0ea);
      addBar(wall, [0, wall.length], [base - 0.08, base + 0.06], [0, 0.08], WHITE);
      addBar(wall, [0, wall.length], [eaves - 0.16, eaves], [0, 0.22], WHITE);
      const eave = createWall(PAVILION, corner, next);
      const roof = [eave.at(-0.15, eaves, 0.3), eave.at(eave.length + 0.15, eaves, 0.3)];
      const uvs = [
        [0, 0],
        [eave.length, 0],
        [eave.length / 2, 3],
      ];
      addPanel(surfaces.roof, [...roof, PAVILION.at(2.95, 4.75, 2.5)], uvs, 0x4f4743);
    });
    const tall = (from, to, places) => {
      const wall = createWall(PAVILION, from, to);
      for (const s of places) addSmallPanes(wall, [s, base + 0.45, 0.95, 1.95]);
    };
    tall(corners[1], corners[2], [0.4, 1.95]);
    tall(corners[2], corners[3], [0.45]);
    tall(corners[0], corners[1], [0.45]);
  }

  /** Glaze a tall window with three dark panes across and four up between slim white bars. */
  function addSmallPanes(wall, [from, foot, width, height]) {
    addPatch(wall, [from, foot, width, height], surfaces.plain, WHITE, 0.03);
    const [across, up, bar] = [width / 3, height / 4, 0.045];
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 4; j++) {
        const pane = [from + i * across + bar / 2, foot + j * up + bar / 2, across - bar, up - bar];
        addPatch(wall, pane, surfaces.plain, GLASS, 0.05);
      }
  }

  /**
   * Build the pavilion's porch downstream: a flat white roof on square columns before a dark opening, over a pier of the
   * river wall.
   */
  function addPavilionPorch() {
    const [from, to, near, far] = [5.9, 9.6, 1.1, 4.4];
    const pier = createWall(PAVILION, [from, 0.4], [to, 0.4]);
    addBar(pier, [0, to - from], [RIVER_BED, 0.1], [-0.5, 1.35], 0x6b6350, surfaces.render);
    for (const [s, hang] of [
      [0.2, 1.1],
      [1.3, 1.7],
      [2.5, 0.8],
    ]) {
      const weeds = [
        [s, -hang * 0.6],
        [s + 0.5, -hang],
        [s + 1.1, -hang * 0.5],
        [s + 1.1, 0.25],
        [s, 0.2],
      ];
      clad(pier, weeds, surfaces.foliage, 0x5b6438, 1.42);
    }
    addMass(PAVILION, [from, to, -0.9, near], [0, 0.12], surfaces.render, 0xb5ad9b);
    addMass(PAVILION, [from, to, near, far], [-0.5, 0.35], surfaces.render, 0xc9c0ae);
    addMass(PAVILION, [from, to, far - 0.2, far], [0.3, 2.7], surfaces.render, 0x8f857b);
    addMass(
      PAVILION,
      [from + 0.3, to - 0.5, far - 0.3, far - 0.2],
      [0.35, 2.5],
      surfaces.plain,
      0x2e2a28,
    );
    for (const [u, v] of [
      [from + 1.3, near + 0.2],
      [to - 0.25, near + 0.2],
      [to - 0.25, far - 0.35],
    ])
      addMass(
        PAVILION,
        [u - 0.17, u + 0.17, v - 0.17, v + 0.17],
        [0.3, 2.7],
        surfaces.render,
        WHITE,
      );
    addMass(PAVILION, [from, to + 0.1, near - 0.1, far], [2.65, 2.95], surfaces.render, WHITE);
    addMass(
      PAVILION,
      [from - 0.1, to + 0.4, near - 0.4, far + 0.2],
      [2.95, 3.1],
      surfaces.plain,
      WHITE,
    );
  }

  /** Hang ivy and weeds over the head of the river wall, ragged below and thin in places. */
  function addHangingIvy() {
    for (const [i, from] of EYOT_WALL.slice(0, -1).entries()) {
      const wall = wallBetween(from, EYOT_WALL[i + 1]);
      const count = Math.max(2, Math.round(wall.length / 0.7));
      const each = wall.length / count;
      const hang = (s) =>
        0.35 + 0.85 * Math.max(0, Math.sin(s * 0.31 + i) + 0.4 * Math.sin(s * 1.7) + 0.35);
      for (let k = 0; k < count; k++) {
        const [s0, s1] = [k * each, (k + 1) * each];
        const isBySteps = i === EYOT_STEPS.edge && Math.abs(s0 - EYOT_STEPS.along) < 4;
        if (isBySteps || hang(s0) < 0.5) continue;
        const leaves = [
          [s0, -hang(s0)],
          [s1, -hang(s1)],
          [s1, 0.08],
          [s0, 0.08],
        ];
        const color = [0x4a5a30, 0x5b6438, 0x3f4d2a][
          Math.floor(Math.abs(Math.sin(k * 1.9)) * 3) % 3
        ];
        clad(wall, leaves, surfaces.foliage, color, 0.16);
      }
    }
  }

  /** Let the two flights of river steps into the wall, which come down it towards each other and meet at the water. */
  function addRiverSteps() {
    const { edge, along, half, drop } = EYOT_STEPS;
    const wall = wallBetween(EYOT_WALL[edge], EYOT_WALL[edge + 1]);
    const count = 13;
    for (const side of [-1, 1]) {
      const recess = [
        [along, -drop],
        [along + side * half, -0.1],
        [along, -0.1],
      ];
      clad(
        wall,
        side > 0 ? recess : [recess[0], recess[2], recess[1]],
        surfaces.plain,
        0x574c38,
        0.05,
      );
      for (let i = 0; i < count; i++) {
        const out = along + side * half * (1 - i / count);
        const span = [out - side * (half / count) * 1.5, out].sort((a, b) => a - b);
        const y = -(drop * (i + 0.5)) / count;
        addBar(wall, span, [y - 0.13, y], [0, 0.3], 0xc3baa2);
      }
    }
    addBar(
      wall,
      [along - 0.7, along + 0.7],
      [RIVER_BED, -drop],
      [0, 0.4],
      0x7d7560,
      surfaces.render,
    );
  }

  /** Lay the low flight of garden steps with pale cheeks on the lawn before the second tower. */
  function addGardenSteps() {
    const frame = createFrame([-625.4, -1597.4], [0.65, -0.76]);
    for (const u of [0, 3.4])
      addMass(frame, [u, u + 0.4, 0, 2.6], [0, 0.6], surfaces.render, 0xcfc8b6);
    addMass(frame, [0.4, 3.4, 0.6, 2.6], [0, 0.25], surfaces.render, 0xb9b19e);
    addMass(frame, [0.15, 0.2, 0, 2.6], [0.6, 1.05], surfaces.plain, 0x4c4a46);
  }

  addThamesEyot();
  addEyotLodge();
  addPavilion();
  addPavilionPorch();
  addHangingIvy();
  addRiverSteps();
  addGardenSteps();
};
