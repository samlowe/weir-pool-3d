/*
 * What stands at the water's edge about the channel between Twickenham and Eel Pie Island: the footbridge, the gravel foreshore by it, the
 * Embankment's rails and lamps, the balustrade of York House's gardens, and the island's slipways, steps and quays. Their lines are from
 * OpenStreetMap and their looks from photographs taken from the river and the bank; heights are judged by eye. No figure was found for the
 * headroom under the bridge.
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
  const isOn = (line, x, z) => distanceToPolyline(x, z, line) < 0.05;
  /** The part of the Embankment by the Barmy Arms, whose wall is dark with damp. */
  const DAMP_WALL = EMBANKMENT.slice(4);
  const mainlandWalls = [BRIDGE_QUAY, DAMP_WALL, GARDEN_WALL, CLUB_DOCK];
  const islandWalls = [WHARF, ROWING_CLUB, HUT_QUAY, SLIP_FOOT, STUDIO_QUAY];

  /** Tell whether the mainland's edge is built here, given a point on it. */
  const isMainlandBuilt = (x, z) => mainlandWalls.some((line) => isOn(line, x, z));
  /** Tell whether the island's edge is. */
  const isIslandBuilt = (x, z) => islandWalls.some((line) => isOn(line, x, z));

  /** Describe a place to build from, as createFrame of the building kit does, but at map positions. */
  function placeAt([x, z], [rx, rz]) {
    return (u, v) => [x + rx * u + rz * v, z + rz * u - rx * v];
  }

  /** The gravel foreshore: from the bridge's quay along to the next, and metres back from the water to the kerb and out under it. */
  const FORESHORE = { width: 30.6, back: 4.4, out: 3.2 };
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
          [onForeshore(0, back), onForeshore(width, back), GROUND],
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

  /** Lay the gravel foreshore, with the old stakes that stand in it, and wide steps down to it beside the bridge's quay. */
  function foreshoreParts() {
    const { width, back, out } = FORESHORE;
    const random = util.seededRandom(1889);
    const parts = [
      ...slopeParts(
        onForeshore,
        [0, width],
        [
          [back, 2.1],
          [1.6, 1],
          [0, 0.35],
        ],
        0x8d8371,
      ),
      ...slopeParts(
        onForeshore,
        [0, width],
        [
          [0, 0.35],
          [-out, -0.7],
        ],
        0x6a6557,
      ),
    ];
    const cornerAt = (u, v, y) => {
      const [x, z] = onForeshore(u, v);
      return [x, y, z];
    };
    for (let i = 0; i < 16; i++) {
      const [u, v] = [5 + random() * 24, random() * 2.6 - 0.8];
      const top = 0.7 + random() * 0.6;
      parts.push({
        geometry: rodBetween(cornerAt(u, v, -0.5), cornerAt(u + random() * 0.2, v, top), 0.08, 5),
        color: COLOR.timber,
      });
    }
    for (let i = 0; i < 90; i++) {
      const [x, y, z] = cornerAt(random() * width, 0.3 + random() * 3.8, 0);
      const size = 0.06 + random() * 0.13;
      const inland = (x + 497.1) * -0.6481 + (z + 1735) * -0.7615;
      const height =
        inland > 1.6 ? lerp(1, 2.1, (inland - 1.6) / 2.8) : lerp(0.35, 1, inland / 1.6);
      parts.push({
        geometry: new THREE.IcosahedronGeometry(size, 0).translate(x, y + height, z),
        color: [0x9d9482, 0x7c7464, 0xb0a794][i % 3],
      });
    }
    const angle = Math.atan2(0.7615, -0.6481);
    for (let step = 0; step < 7; step++) {
      const [x, z] = onForeshore(2, back - 0.3 - step * 0.45);
      parts.push({
        geometry: boxAt(0.5, 2.4 - step * 0.28, 3.6, x, (2.4 - step * 0.28) / 2, z, angle),
        color: COLOR.concrete,
      });
    }
    return parts;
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

  /** Stand turned balusters in a run between square piers under a stone rail, on top of the garden wall. */
  function balustradeParts() {
    const profile = [
      [0.09, 0],
      [0.09, 0.08],
      [0.045, 0.14],
      [0.1, 0.32],
      [0.045, 0.56],
      [0.085, 0.64],
    ].map(([radius, y]) => new THREE.Vector2(radius, y));
    const stone = 0xd5d0c3;
    return GARDEN_WALL.slice(2).flatMap((end, i) => {
      const frame = frameBetween(GARDEN_WALL[i + 1], end);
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
      for (let along = 0.45; along < frame.length - 0.3; along += 0.31) {
        if (along % bay < 0.35 || bay - (along % bay) < 0.35) continue;
        parts.push({
          geometry: new THREE.LatheGeometry(profile, 5).translate(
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

  /** Float the round mooring buoy off the slipway: orange, with a pale top, and a ring to tie to. */
  function slipBuoyParts() {
    const { x, z, radius } = eelPieMoorings.SLIP_BUOY;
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
    ...balustradeParts(),
    ...embankmentParts(),
    ...clubPontoonParts(),
    ...swanShoreParts(),
    ...slipBuoyParts(),
    ...puntParts(),
    ...parkedCarParts(),
  ];

  return {
    EMBANKMENT,
    GARDEN_WALL,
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
