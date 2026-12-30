/*
 * The entrance from the river to the Thames Young Mariners' lake: a channel between concrete walls, the wide bridge that carries the
 * riverside path over it, and the gates that keep the lake's level. The bridge, the walls and where the gates are come from two
 * photographs of 2018 and OpenStreetMap; the gates are modelled on Teddington's.
 */
WeirPool.marinersEntrance = (() => {
  const { world, util } = WeirPool;
  const { boxAt, rodBetween, canvasTexture, mergeParts, seededRandom, lerp } = util;
  const GROUND = world.LEVELS.ground;
  /** Height in metres of the lake, which the gates keep above the river. It is a guess, as no figure for it is known. */
  const LAKE_LEVEL = 0.8;
  /** The edges of the channel, as in the reach's map data: the north from the river to the lock, and the south from there back. */
  const NORTH = [
    [-636.3, -911.5],
    [-623.2, -905.4],
    [-618.7, -904.2],
    [-618.3, -902.9],
    [-600.6, -894.5],
    [-589.3, -889.9],
  ];
  const SOUTH = [
    [-592.8, -882.2],
    [-598.7, -885.4],
    [-612.7, -892.1],
    [-625, -896.9],
    [-626.3, -899],
    [-628.5, -899.1],
    [-630.1, -896.2],
  ];
  const LOCK = [NORTH[NORTH.length - 1], SOUTH[0]];
  const LOCK_WIDTH = Math.hypot(LOCK[1][0] - LOCK[0][0], LOCK[1][1] - LOCK[0][1]);
  /** Metres that the pier at each side of the gates reaches from the bank. */
  const GATE_PIER = 1;
  /** The corners of the bridge: the ends of its side to the river, north and south, and of its side to the lake, likewise. */
  const [RIVER_NORTH, RIVER_SOUTH, LAKE_NORTH, LAKE_SOUTH] = [
    [-618, -907.2],
    [-610.8, -883.9],
    [-604, -903.9],
    [-596.3, -880.9],
  ];
  /**
   * Heights in metres of the bridge's deck, the underside of its girders, the ledge beside the water beneath it, and the top of the
   * lower south wall. The deck is a metre above the ground, so that a boat and its crew have room below.
   */
  const HEIGHTS = { deck: 3.7, soffit: 2.75, ledge: 1.5, southWall: 1.95 };
  const [SLAB, WALL_FOOT] = [0.36, -1.1];
  /** The ramps up to the deck, by the two corners that each starts from, the way it falls, and how far its sides spread. */
  const RAMP_LENGTH = 12;
  const RAMPS = [
    {
      from: [RIVER_NORTH, LAKE_NORTH],
      fall: [-0.42, -0.907],
      spread: [2, 2],
      path: [-615.3, -906.6],
    },
    {
      from: [LAKE_SOUTH, RIVER_SOUTH],
      fall: [0.455, 0.89],
      spread: [0.9, 2],
      path: [-607, -883.1],
    },
  ];
  /** Metres that the bank slopes up behind the south wall. */
  const SOUTH_SLOPE = 2.2;

  const COLOR = {
    deckEdge: 0xa1967e,
    deckTop: 0xa59c88,
    paving: 0x8f8b80,
    girder: 0x4b4d4a,
    rail: 0x3d4a54,
    abutment: 0xaca48f,
    brick: 0xbba98a,
    column: 0x5c5a53,
    shade: 0x3a3833,
    ledge: 0x4a463d,
    moss: 0x8f8658,
    bank: 0x57592f,
    grass: 0x64803a,
    path: 0xb9ac90,
    timber: 0x4a3b2c,
    twig: 0x6f5a49,
    steel: 0x7d8586,
  };
  /** The color of the water that leaks through the gates. */
  const LEAK = 0xc3cbc6;
  const SCRAWLS = [0xc9c6d8, 0xb4483f, 0x5f86b8, 0xe2dfd6, 0x6f9a62];

  /** Find the point some way from one point towards another, by share of the distance. */
  const between = ([ax, az], [bx, bz], share) => [lerp(ax, bx, share), lerp(az, bz, share)];
  /** Move a point some metres in a direction. */
  const moved = ([x, z], [dx, dz], metres) => [x + dx * metres, z + dz * metres];
  /** Find the unit direction from one point to another. */
  function towards([ax, az], [bx, bz]) {
    const length = Math.hypot(bx - ax, bz - az);
    return [(bx - ax) / length, (bz - az) / length];
  }

  /**
   * Find where a line crosses the edge of the channel.
   * @param {number[][]} edge NORTH or SOUTH.
   * @param {number[][]} line Two points.
   * @returns {{at: number[], after: number}} The place, and the number of the edge's point before it.
   */
  function crossing(edge, [[ax, az], [bx, bz]]) {
    const sideOf = ([x, z]) => (bx - ax) * (z - az) - (bz - az) * (x - ax);
    const after = edge.findIndex(
      (point, i) => i + 1 < edge.length && sideOf(point) * sideOf(edge[i + 1]) <= 0,
    );
    const [from, to] = [sideOf(edge[after]), sideOf(edge[after + 1])];
    return { at: between(edge[after], edge[after + 1], from / (from - to)), after };
  }
  const [RIVER_SIDE, LAKE_SIDE] = [
    [RIVER_NORTH, RIVER_SOUTH],
    [LAKE_NORTH, LAKE_SOUTH],
  ];
  const northRiver = crossing(NORTH, RIVER_SIDE);
  const northLake = crossing(NORTH, LAKE_SIDE);
  const southRiver = crossing(SOUTH, RIVER_SIDE);
  const southLake = crossing(SOUTH, LAKE_SIDE);

  /** The bay beside the water under the north end of the deck: its two ends at the water, then the back, from the lake's side. */
  const BAY = (() => {
    const inland = towards(RIVER_SOUTH, RIVER_NORTH);
    const front = [
      moved(northRiver.at, towards(northRiver.at, northLake.at), 2.4),
      moved(northLake.at, towards(northLake.at, northRiver.at), 0.2),
    ];
    return [...front, moved(front[1], inland, 4.4), moved(front[0], inland, 4.4)];
  })();

  /** The parts of the south edge with a bank behind the wall: from the lock to the bridge, and from there to the pier at the mouth. */
  const SOUTH_BANKS = [
    [...SOUTH.slice(0, southLake.after + 1), southLake.at],
    [southRiver.at, ...SOUTH.slice(southRiver.after + 1, 4)],
  ];
  /** Follow the top of the sloping bank behind a stretch of the south wall, or a line some other way back from the wall. */
  const topOfBank = (line, back = SOUTH_SLOPE) =>
    line.map((point, i) => {
      const [dx, dz] = towards(line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]);
      return moved(point, [dz, -dx], back);
    });

  /** Turn metres along the line across the lock, and out from it towards the lake, into a map position. */
  function fromLock(along, out) {
    const [dx, dz] = towards(...LOCK);
    return [LOCK[0][0] + dx * along + dz * out, LOCK[0][1] + dz * along - dx * out];
  }
  /** The heel of one gate, the point where they meet, and the other heel. They point to the lake, whose water is the higher. */
  const GATES = [
    fromLock(GATE_PIER, 0.15),
    fromLock(LOCK_WIDTH / 2, 1.2),
    fromLock(LOCK_WIDTH - GATE_PIER, 0.15),
  ];

  /** Fit a lake's outline to the gates, where the map has it meet the river. */
  function fitLake(outline) {
    const isNear = ([x, z], [cornerX, cornerZ]) => Math.hypot(x - cornerX, z - cornerZ) < 0.01;
    const ends = LOCK.map((corner) => outline.findIndex((point) => isNear(point, corner)));
    if (ends.includes(-1)) return outline;
    const [first, last] = [Math.min(...ends), Math.max(...ends)];
    const gates = first === ends[0] ? GATES : GATES.slice().reverse();
    return [...outline.slice(0, first + 1), ...gates, ...outline.slice(last)];
  }

  /** Tell whether a point on the river's edge is one of the channel's walls, which are built here. */
  const isWall = (x, z) =>
    [NORTH, SOUTH].some((edge) => util.closestOnPolyline(x, z, edge).distance < 0.05);

  /** Tell whether a point on the lake's edge is by the gates and the dam beside them, where it is walled. */
  const isLakeWalled = (x, z) => Math.hypot(x + 590, z + 892) < 13;

  /** List the outlines to cut out of the painted ground, and of the ground that plants must keep off, as [x, z] pairs. */
  const groundCuts = [BAY, ...SOUTH_BANKS.map((line) => [...line, ...topOfBank(line).reverse()])];
  const footprints = [
    [
      [-611, -884],
      [-624, -893],
      [-631.5, -897],
      [-634, -888],
      [-616, -873],
    ],
    [RIVER_NORTH, RIVER_SOUTH, LAKE_SOUTH, LAKE_NORTH],
    ...RAMPS.map(({ from: [a, b], fall }) => [
      a,
      b,
      moved(b, fall, RAMP_LENGTH),
      moved(a, fall, RAMP_LENGTH),
    ]),
  ];

  /** Build a flat panel facing any way from corners as [x, y, z]. */
  function panel(corners, color) {
    const triangles = corners.slice(2).flatMap((corner, i) => [corners[0], corners[i + 1], corner]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(triangles.flat(), 3));
    geometry.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute(new Float32Array(triangles.length * 2), 2),
    );
    geometry.computeVertexNormals();
    return { geometry, color };
  }
  const at = ([x, z], y) => [x, y, z];

  /** Build an upright panel between two map points. */
  const upright = (a, b, [low, high], color) =>
    panel([at(a, low), at(b, low), at(b, high), at(a, high)], color);

  /** Build a solid with a flat top and bottom from its outline. */
  function block(outline, [low, high], color) {
    const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: high - low, bevelEnabled: false })
      .rotateX(-Math.PI / 2)
      .translate(0, low, 0);
    return { geometry, color };
  }

  /** Build a beam between two map points, by its heights and its breadth. */
  function beam(a, b, [low, high], breadth, color) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [x, z] = between(a, b, 0.5);
    const angle = Math.atan2(b[0] - a[0], b[1] - a[1]);
    const geometry = boxAt(breadth, high - low, length, x, (low + high) / 2, z, angle);
    return { geometry, color };
  }

  /** Lay the flat deck over its girders, and fence both sides with posts and rails. */
  function deckParts() {
    const { deck, soffit } = HEIGHTS;
    const parts = [
      block(
        [RIVER_NORTH, RIVER_SOUTH, LAKE_SOUTH, LAKE_NORTH],
        [deck - SLAB, deck],
        COLOR.deckEdge,
      ),
      block([RIVER_NORTH, RIVER_SOUTH, LAKE_SOUTH, LAKE_NORTH], [deck, deck + 0.01], COLOR.deckTop),
    ];
    for (const share of [0.015, 0.25, 0.5, 0.75, 0.985])
      parts.push(
        beam(
          between(RIVER_NORTH, LAKE_NORTH, share),
          between(RIVER_SOUTH, LAKE_SOUTH, share),
          [soffit, deck - SLAB],
          0.4,
          COLOR.girder,
        ),
      );
    for (const [a, b] of [RIVER_SIDE, LAKE_SIDE]) {
      for (const [height, size] of [
        [1.15, 0.06],
        [0.62, 0.045],
        [0.1, 0.045],
      ])
        parts.push(beam(a, b, [deck + height - size, deck + height], size, COLOR.rail));
      const posts = 12;
      for (let i = 0; i <= posts; i++) {
        const [x, z] = between(a, b, i / posts);
        parts.push({ geometry: boxAt(0.08, 1.2, 0.08, x, deck + 0.6, z), color: COLOR.rail });
      }
    }
    return parts;
  }

  /** Paint a few coloured scrawls on an upright face between two map points. */
  function scrawlParts(a, b, [low, high], count, random) {
    const along = towards(a, b);
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return Array.from({ length: count }, (_, i) => {
      const [start, width] = [((i + 0.15) / count) * length, (length / count) * 0.7];
      const points = Array.from({ length: 9 }, (__, k) => {
        const [x, z] = moved(a, along, start + (k / 8) * width);
        const y = lerp(low, high, k % 2 ? 0.6 + random() * 0.35 : 0.05 + random() * 0.35);
        return new THREE.Vector3(x, y, z);
      });
      const curve = new THREE.CatmullRomCurve3(points);
      return {
        geometry: new THREE.TubeGeometry(curve, 28, 0.035, 4),
        color: SCRAWLS[Math.floor(random() * SCRAWLS.length)],
      };
    });
  }

  /** Build the shady bay under the north end of the deck, with its ledge, rows of square columns and pale brick beside it. */
  function bayParts(random) {
    const { soffit, ledge, deck } = HEIGHTS;
    const [riverFront, lakeFront, lakeBack, riverBack] = BAY;
    const under = deck - SLAB;
    const parts = [
      panel(
        BAY.map((corner) => at(corner, ledge)),
        COLOR.ledge,
      ),
      upright(riverBack, lakeBack, [ledge, under], COLOR.shade),
      upright(lakeBack, lakeFront, [ledge, GROUND], COLOR.shade),
      upright(riverFront, riverBack, [ledge, under], COLOR.brick),
      upright(northRiver.at, riverFront, [GROUND, under], COLOR.brick),
      upright(RIVER_NORTH, northRiver.at, [GROUND - 0.1, soffit + 0.02], COLOR.brick),
      upright(RIVER_NORTH, LAKE_NORTH, [GROUND - 0.1, under], COLOR.abutment),
    ];
    const inland = towards(riverFront, riverBack);
    const columns = 6;
    for (const row of [0.35, 2.6])
      for (let i = 0; i < columns; i++) {
        const [x, z] = moved(between(riverFront, lakeFront, (i + 0.5) / columns), inland, row);
        const angle = Math.atan2(...inland);
        const geometry = boxAt(0.42, soffit - ledge, 0.42, x, (soffit + ledge) / 2, z, angle);
        parts.push({ geometry, color: COLOR.column });
        if (row > 1 || i % 2) continue;
        const face = moved([x, z], inland, -0.23);
        const along = towards(riverFront, lakeFront);
        const ends = [moved(face, along, -0.17), moved(face, along, 0.17)];
        parts.push(...scrawlParts(...ends, [ledge + 0.2, ledge + 0.9], 1, random));
      }
    return parts;
  }

  /** Build the solid south abutment, with a corner that is haunched up to the girders. */
  function abutmentParts(random) {
    const { soffit, deck, southWall } = HEIGHTS;
    const [river, lake] = [southRiver.at, southLake.at];
    const across = towards(RIVER_SOUTH, RIVER_NORTH);
    const haunch = [
      [river, soffit - 0.75],
      [lake, soffit - 0.75],
      [moved(lake, across, 0.7), soffit],
      [moved(river, across, 0.7), soffit],
    ].map(([point, y]) => at(point, y));
    const cheeks = [river, lake].map((point) =>
      panel(
        [at(point, soffit - 0.75), at(moved(point, across, 0.7), soffit), at(point, soffit)],
        COLOR.abutment,
      ),
    );
    return [
      block(
        [river, RIVER_SOUTH, LAKE_SOUTH, lake],
        [southWall - 0.03, deck - SLAB],
        COLOR.abutment,
      ),
      panel(haunch, COLOR.abutment),
      ...cheeks,
      ...scrawlParts(
        moved(river, [-0.955, 0.295], 0.03),
        moved(RIVER_SOUTH, [-0.955, 0.295], 0.03),
        [GROUND + 0.05, soffit + 0.35],
        3,
        random,
      ),
    ];
  }

  /** Raise the ground gently to the deck at each end, with the path up the middle. */
  function rampParts() {
    const [high, low] = [HEIGHTS.deck, GROUND - 0.02];
    return RAMPS.flatMap(({ from: [a, b], fall, spread, path }) => {
      const [aFoot, bFoot] = [a, b].map((corner) => moved(corner, fall, RAMP_LENGTH));
      const [aSide, bSide] = [
        moved(a, towards(b, a), spread[0]),
        moved(b, towards(a, b), spread[1]),
      ];
      const across = towards(a, b);
      const strip = [-1.4, 1.4].map((offset) => moved(path, across, offset));
      const [head, foot] = [high + 0.02, GROUND + 0.02];
      return [
        panel([at(a, high), at(b, high), at(bFoot, low), at(aFoot, low)], COLOR.grass),
        panel([at(aSide, low), at(a, high), at(aFoot, low)], COLOR.grass),
        panel([at(b, high), at(bSide, low), at(bFoot, low)], COLOR.grass),
        panel([at(aSide, low), at(b, low), at(b, high), at(a, high)], COLOR.abutment),
        panel([at(b, low), at(bSide, low), at(b, high)], COLOR.abutment),
        panel(
          [
            at(strip[0], head),
            at(strip[1], head),
            at(moved(strip[1], fall, RAMP_LENGTH), foot),
            at(moved(strip[0], fall, RAMP_LENGTH), foot),
          ],
          COLOR.path,
        ),
      ];
    });
  }

  /** Slope the overgrown bank up behind the low south wall, whose top is mossy. */
  function southBankParts() {
    const top = HEIGHTS.southWall;
    return SOUTH_BANKS.flatMap((line) => {
      const crest = topOfBank(line);
      const skirt = topOfBank(line, SOUTH_SLOPE + 1.8);
      const ends = [0, line.length - 1].map((i) =>
        panel([at(line[i], top), at(crest[i], top), at(crest[i], GROUND + 0.05)], COLOR.bank),
      );
      return [
        ...ends,
        ...line
          .slice(1)
          .flatMap((point, i) => [
            panel(
              [
                at(line[i], top),
                at(point, top),
                at(crest[i + 1], GROUND + 0.05),
                at(crest[i], GROUND + 0.05),
              ],
              COLOR.bank,
            ),
            panel(
              [
                at(crest[i], GROUND - 0.03),
                at(crest[i + 1], GROUND - 0.03),
                at(skirt[i + 1], GROUND - 0.03),
                at(skirt[i], GROUND - 0.03),
              ],
              COLOR.bank,
            ),
            beam(line[i], point, [top - 0.05, top + 0.12], 0.7, COLOR.moss),
          ]),
      ];
    });
  }

  /** Fit the north wall with a coping, timber posts and a ladder by the bridge, and the pier at the mouth with its metal fitting. */
  function wallFittingParts() {
    const parts = [];
    const northern = [
      ...NORTH.slice(0, northRiver.after + 1),
      northRiver.at,
      northLake.at,
      ...NORTH.slice(northLake.after + 1),
    ];
    northern.slice(1).forEach((point, i) => {
      if (northern[i] === northRiver.at) return;
      parts.push(beam(northern[i], point, [GROUND - 0.02, GROUND + 0.14], 0.6, COLOR.abutment));
    });
    parts.push(
      beam(BAY[0], BAY[1], [HEIGHTS.ledge - 0.05, HEIGHTS.ledge + 0.1], 0.5, COLOR.column),
    );
    const wall = [NORTH[0], NORTH[1]];
    const out = [-(wall[1][1] - wall[0][1]), wall[1][0] - wall[0][0]].map((d) => d / 14.45);
    for (const share of [0.3, 0.62, 0.94]) {
      const [x, z] = moved(between(...wall, share), out, 0.12);
      const angle = Math.atan2(...towards(...wall));
      parts.push({ geometry: boxAt(0.24, 3.2, 0.24, x, 1.4, z, angle), color: COLOR.timber });
    }
    const bridgeWall = [NORTH[northRiver.after], northRiver.at];
    const along = towards(...bridgeWall);
    const foot = moved(moved(northRiver.at, along, -0.9), [-along[1], along[0]], 0.14);
    for (const side of [-0.2, 0.2]) {
      const [x, z] = moved(foot, along, side);
      parts.push({ geometry: rodBetween([x, -0.6, z], [x, 3.2, z], 0.03, 5), color: COLOR.steel });
    }
    for (let y = -0.4; y < 2.9; y += 0.3) {
      const [a, b] = [-0.2, 0.2].map((side) => at(moved(foot, along, side), y));
      parts.push({ geometry: rodBetween(a, b, 0.018, 4), color: COLOR.steel });
    }
    const [, , , inner, nose, tip, outer] = SOUTH;
    parts.push(
      block([inner, nose, tip, outer], [GROUND, GROUND + 0.35], COLOR.moss),
      beam(
        moved(inner, [0.35, 0.94], 0.5),
        moved(outer, [0.35, 0.94], 0.5),
        [2.6, 2.79],
        0.45,
        COLOR.shade,
      ),
    );
    const [x, z] = between(nose, tip, 0.5);
    for (const side of [-0.22, 0.22])
      parts.push({
        geometry: boxAt(0.08, 0.3, 1.5, x + side, GROUND + 0.5, z + 0.65),
        color: COLOR.steel,
      });
    parts.push({ geometry: boxAt(0.6, 0.42, 0.3, x, GROUND + 0.55, z + 0.1), color: COLOR.steel });
    return parts;
  }

  /**
   * Shut the inner end with a pair of lock gates like those at Teddington, made to its size. The leaves hang from concrete piers that
   * close the rest of the way to the banks, and have balance beams.
   */
  function gateParts() {
    const { parts, frameBetween, hangLeaf, addBox } = WeirPool.createGateKit();
    const { gateBeam, white } = WeirPool.GATE_COLORS;
    const [first, meeting, last] = GATES;
    for (const heel of [first, last]) {
      const leaf = frameBetween(heel, meeting);
      hangLeaf(leaf, {
        bottom: -4,
        damp: -1.7,
        beams: [-2.9, -2.2, -1.2, -0.1],
        thickness: 0.22,
        walkway: 0.7,
      });
      addBox(leaf, [3.3, 0.26, 0.28], [-1.5, 0.42, 0], gateBeam);
      addBox(leaf, [0.35, 0.29, 0.31], [-3.1, 0.42, 0], white);
    }
    for (const [heel, along] of [
      [first, 1.9],
      [last, 1.4],
    ])
      addBox(frameBetween(heel, meeting), [0.09, 1.15, 0.05], [along, -2.05, 0.16], LEAK);
    const line = frameBetween(...LOCK);
    const [height, pier] = [4.15, GATE_PIER + 0.9];
    for (const middle of [GATE_PIER - pier / 2, LOCK_WIDTH - GATE_PIER + pier / 2])
      addBox(line, [pier, height, 2.4], [middle, 0.13 - height / 2, -0.15], COLOR.abutment);
    return parts;
  }

  /** Scatter soft blots over a canvas, each of a colour picked by chance from some given as red, green and blue. */
  function paintBlots(context, chance, { count, tones, size: [least, most], strength, within }) {
    const [left, top, width, height] = within;
    for (let i = 0; i < count; i++) {
      const [x, y] = [left + chance() * width, top + chance() ** 1.6 * height];
      const radius = lerp(least, most, chance() ** 2);
      const tone = tones[Math.floor(chance() * tones.length)];
      const blot = context.createRadialGradient(x, y, 0, x, y, radius);
      blot.addColorStop(0, `rgba(${tone},${strength * (0.4 + chance() * 0.6)})`);
      blot.addColorStop(1, `rgba(${tone},0)`);
      context.fillStyle = blot;
      context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
  }

  /** Run stains down a canvas from its top, dark ones and a few of white lime. */
  function paintRuns(context, chance, count, longest) {
    for (let i = 0; i < count; i++) {
      const [x, wide] = [chance() * context.canvas.width, 3 + chance() * 16];
      const long = longest * (0.25 + chance() * 0.75);
      const tone = chance() < 0.72 ? "38,34,24" : "226,222,206";
      const run = context.createLinearGradient(0, 0, 0, long);
      run.addColorStop(0, `rgba(${tone},${0.12 + chance() * 0.2})`);
      run.addColorStop(1, `rgba(${tone},0)`);
      context.fillStyle = run;
      context.fillRect(x, 0, wide, long);
    }
  }

  /** Paint weathered concrete, pale enough to be tinted: mossy if it lies flat, or else streaked. One repeat covers 4 m. */
  const createWeatheredTexture = (chance, isMossy) =>
    canvasTexture(
      512,
      512,
      (context, w, h) => {
        context.fillStyle = "#d8d3c4";
        context.fillRect(0, 0, w, h);
        const within = [0, 0, w, h];
        paintBlots(context, chance, {
          count: 170,
          tones: ["96,88,68", "232,228,214", "120,112,90"],
          size: [10, 70],
          strength: 0.4,
          within,
        });
        if (isMossy)
          paintBlots(context, chance, {
            count: 520,
            tones: ["88,96,34", "138,112,34", "66,74,30", "104,78,38"],
            size: [4, 34],
            strength: 0.85,
            within: [0, 0, w, h * 1.4],
          });
        else paintRuns(context, chance, 15, h);
        for (let i = 0; i < 5200; i++) {
          context.fillStyle = `rgba(${chance() < 0.6 ? "48,44,32" : "240,236,222"},${chance() * 0.3})`;
          context.fillRect(chance() * w, chance() * h, 1 + chance() * 3, 1 + chance() * 3);
        }
      },
      { repeat: true },
    );

  /** Lay a texture over a solid in metres, from whichever side each of its faces looks. */
  function projectTexture({ geometry, color }, metres) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const { position, normal } = flat.attributes;
    const uvs = Array.from({ length: position.count }, (_, i) => {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      const [nx, ny, nz] = [normal.getX(i), normal.getY(i), normal.getZ(i)];
      if (Math.abs(ny) > 0.7) return [x / metres, z / metres];
      return [(Math.abs(nx) > Math.abs(nz) ? z : x) / metres, y / metres];
    });
    flat.setAttribute("uv", new THREE.Float32BufferAttribute(uvs.flat(), 2));
    return { geometry: flat, color };
  }

  /** Paint stained concrete, mossy at the top and streaked below that, green by the water and dark under it, with a joint at one side. */
  function createConcreteTexture(chance) {
    return canvasTexture(
      512,
      256,
      (context, w, h) => {
        const shade = context.createLinearGradient(0, 0, 0, h);
        for (const [stop, color] of [
          [0, "#aaa698"],
          [0.35, "#98937f"],
          [0.55, "#7d7c5f"],
          [0.72, "#525638"],
          [1, "#2d2b20"],
        ])
          shade.addColorStop(stop, color);
        context.fillStyle = shade;
        context.fillRect(0, 0, w, h);
        paintRuns(context, chance, 26, h * 0.5);
        paintBlots(context, chance, {
          count: 240,
          tones: ["104,108,52", "128,116,62", "86,90,48"],
          size: [4, 22],
          strength: 0.75,
          within: [0, 0, w, h * 0.34],
        });
        paintBlots(context, chance, {
          count: 120,
          tones: ["70,84,38", "46,52,30"],
          size: [8, 40],
          strength: 0.5,
          within: [0, h * 0.42, w, h * 0.4],
        });
        for (let i = 0; i < 46; i++) {
          const [x, wide] = [chance() * w, 12 + chance() * 46];
          const stain = context.createLinearGradient(x, 0, x + wide, 0);
          const tone = chance() < 0.65 ? "52,48,36" : "196,190,170";
          stain.addColorStop(0, `rgba(${tone},0)`);
          stain.addColorStop(0.5, `rgba(${tone},${0.08 + chance() * 0.16})`);
          stain.addColorStop(1, `rgba(${tone},0)`);
          context.fillStyle = stain;
          context.fillRect(x, 0, wide, h * (0.25 + chance() * 0.75));
        }
        for (let i = 0; i < 2600; i++) {
          context.fillStyle = `rgba(${chance() < 0.55 ? "44,42,32" : "200,196,178"},${chance() * 0.16})`;
          context.fillRect(chance() * w, chance() * h, 1 + chance() * 3, 1 + chance() * 3);
        }
        context.fillStyle = "rgba(40,38,28,0.3)";
        context.fillRect(0, h * 0.4, w, 2);
        context.fillStyle = "rgba(25,23,16,0.75)";
        context.fillRect(0, 0, 4, h);
      },
      { repeat: true },
    );
  }

  let concrete;
  /**
   * Build walls of stained concrete up from under the river.
   * @param {Array<[number[], number[], number]>} stretches Each by its two ends, as [x, z], and the height of its top.
   * @param {number} [color] What to darken or tint the concrete by.
   * @returns {THREE.Mesh} The walls, which are seen from both sides.
   */
  function buildWalls(stretches, color = 0xffffff) {
    concrete ??= createConcreteTexture(seededRandom(5796));
    const [positions, uvs, indices] = [[], [], []];
    let along = 0;
    for (const [a, b, top] of stretches) {
      const next = along + Math.hypot(b[0] - a[0], b[1] - a[1]) / 6;
      const base = positions.length / 3;
      const head = (top - WALL_FOOT) / (GROUND - WALL_FOOT);
      positions.push(...at(a, WALL_FOOT), ...at(b, WALL_FOOT), ...at(b, top), ...at(a, top));
      uvs.push(along, 0, next, 0, next, head, along, head);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      along = next;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        map: concrete,
        ...WeirPool.surfaceEffects.settingsFor("concrete"),
        color,
        roughness: 0.95,
        side: THREE.DoubleSide,
        envMapIntensity: 0.5,
      }),
    );
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Build the channel's walls, which stand lower beside the bay and along the south. */
  function createWalls() {
    const north = NORTH.map((point) => [point, GROUND]);
    north.splice(
      northRiver.after + 1,
      0,
      [northRiver.at, GROUND],
      [BAY[0], GROUND],
      [BAY[1], HEIGHTS.ledge],
    );
    const stretches = [
      ...north.slice(1).map(([point, top], i) => [north[i][0], point, top]),
      ...SOUTH.slice(1).map((point, i) => [SOUTH[i], point, i < 3 ? HEIGHTS.southWall : GROUND]),
    ];
    return buildWalls(stretches);
  }

  /** Stretch fine wire mesh between the rails at both sides of the deck. */
  function createWireMesh() {
    const wire = canvasTexture(
      32,
      32,
      (context, w, h) => {
        context.fillStyle = "#9aa4a6";
        context.fillRect(0, 0, 3, h);
        context.fillRect(0, 0, w, 3);
      },
      { repeat: true },
    );
    const [low, high] = [HEIGHTS.deck + 0.1, HEIGHTS.deck + 1.1];
    const parts = [RIVER_SIDE, LAKE_SIDE].map(([a, b]) => {
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [x, z] = between(a, b, 0.5);
      const geometry = new THREE.PlaneGeometry(length, high - low);
      const { uv } = geometry.attributes;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * length) / 0.1, uv.getY(i) * 10);
      return {
        geometry: geometry
          .rotateY(Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI / 2)
          .translate(x, (low + high) / 2, z),
      };
    });
    return new THREE.Mesh(
      mergeParts(parts),
      new THREE.MeshStandardMaterial({
        map: wire,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        roughness: 0.7,
      }),
    );
  }

  /** Place something at random over the south bank, by how many to the metre, and the least and most metres back from the wall's face. */
  const scatterOnBank = (random, density, [nearest, furthest]) =>
    SOUTH_BANKS.flatMap((line) => {
      const crest = topOfBank(line, 1);
      return line.slice(1).flatMap((point, i) => {
        const metres = Math.hypot(point[0] - line[i][0], point[1] - line[i][1]);
        const count = Math.round(metres * density);
        return Array.from({ length: count }, (_, k) => {
          const [share, back] = [(k + random()) / count, lerp(nearest, furthest, random())];
          const [x, z] = between(
            between(line[i], point, share),
            between(crest[i], crest[i + 1], share),
            back,
          );
          return {
            x,
            z,
            back,
            slope: lerp(HEIGHTS.southWall, GROUND, util.clamp(back / 2.2, 0, 1)),
          };
        });
      });
    });

  /** List the brambles and bushes that overgrow the south bank. */
  function listPlants() {
    const random = seededRandom(579);
    return SOUTH_BANKS.flatMap((line) => {
      const crest = topOfBank(line);
      return line.slice(1).flatMap((point, i) => {
        const count = Math.round(Math.hypot(point[0] - line[i][0], point[1] - line[i][1]) / 0.5);
        return Array.from({ length: count }, (_, k) => {
          const [share, up] = [(k + random()) / count, 0.75 + random() * 1.5];
          const [x, z] = between(
            between(line[i], point, share),
            between(crest[i], crest[i + 1], share),
            up,
          );
          const y = lerp(HEIGHTS.southWall, GROUND, Math.min(1, up)) - 0.25;
          return { species: "shrub", x, z, y, height: 0.6 + random() * 0.95 };
        });
      });
    });
  }

  /**
   * List the brambles that overgrow the south bank as well, spilling over the wall and down its face. They reach no further out than
   * half a metre or so, well short of a boat in the channel.
   */
  function listOvergrowth() {
    const random = seededRandom(580);
    const shrubs = (density, reach, describe) =>
      scatterOnBank(random, density, reach).map(({ x, z, slope }) => ({
        species: "shrub",
        x,
        z,
        ...describe(slope),
      }));
    return [
      ...shrubs(1.6, [0.9, 4.4], (slope) => ({ y: slope - 0.3, height: 0.8 + random() * 1.1 })),
      ...shrubs(1.5, [0.35, 0.9], (slope) => ({ y: slope - 0.4, height: 0.6 + random() * 0.6 })),
      ...shrubs(2.6, [0.05, 0.3], () => ({
        y: 0.75 + random() * 0.7,
        height: 0.55 + random() * 0.35,
      })),
    ];
  }

  /** Grow a shrub that has hardly any leaves yet: stems from one root that fork into twigs, leaning a way given as [x, z]. */
  function bareShrubParts([x, y, z], height, [leanX, leanZ], random) {
    const parts = [];
    const grow = (from, direction, length, radius, forks) => {
      const to = from.clone().addScaledVector(direction, length);
      parts.push({
        geometry: rodBetween(from.toArray(), to.toArray(), radius, 3, radius * 0.55),
        color: COLOR.twig,
      });
      if (!forks) return;
      for (let i = 0; i < 3; i++) {
        const turned = direction.clone();
        turned.x += (random() - 0.5) * 1.3;
        turned.y += random() * 0.35;
        turned.z += (random() - 0.5) * 1.3;
        const start = from.clone().lerp(to, 0.45 + random() * 0.55);
        grow(start, turned.normalize(), length * (0.5 + random() * 0.3), radius * 0.55, forks - 1);
      }
    };
    for (let stem = 0; stem < 4; stem++) {
      const direction = new THREE.Vector3(
        leanX + (random() - 0.5) * 1.1,
        1,
        leanZ + (random() - 0.5) * 1.1,
      ).normalize();
      grow(new THREE.Vector3(x, y, z), direction, height * 0.45, height * 0.011, 2);
    }
    return parts;
  }

  /** Grow bare shrubs among the brambles, and against the north wall by the bridge. */
  function bareShrubs(random) {
    const south = scatterOnBank(random, 1.1, [0.5, 2.4]).flatMap(({ x, z, slope }) =>
      bareShrubParts([x, slope - 0.1, z], 1.7 + random() * 1.3, [-0.12, -0.28], random),
    );
    const byBridge = moved(northRiver.at, towards(northRiver.at, NORTH[northRiver.after]), 1.6);
    const north = [0, 2.2, 4.4].flatMap((metres) => {
      const [x, z] = moved(byBridge, towards(northRiver.at, NORTH[1]), metres);
      return bareShrubParts([x, GROUND, z - 0.8], 1.9 + random() * 0.8, [0, 0], random);
    });
    return [...south, ...north];
  }

  /**
   * Build it all.
   * @returns {THREE.Group} The walls, the wire mesh along the deck, and everything else in one mesh.
   */
  function build() {
    const random = seededRandom(5795);
    const group = new THREE.Group();
    group.name = "mariners-entrance";
    /** Merge parts into a mesh with shadows, with a texture if there is one. */
    const addSolids = (parts, map = null) => {
      const mesh = new THREE.Mesh(
        mergeParts(parts),
        new THREE.MeshStandardMaterial({
          map,
          vertexColors: true,
          roughness: 0.9,
          side: THREE.DoubleSide,
          ...(map ? WeirPool.surfaceEffects.settingsFor("concrete") : {}),
        }),
      );
      mesh.castShadow = true;
      group.add(mesh);
    };
    const solids = [
      ...deckParts(),
      ...bayParts(random),
      ...abutmentParts(random),
      ...rampParts(),
      ...southBankParts(),
      ...wallFittingParts(),
      ...gateParts(),
      ...bareShrubs(random),
    ];
    const isStreaked = ({ color }) =>
      [COLOR.deckEdge, COLOR.girder, COLOR.abutment, COLOR.brick, COLOR.column].includes(color);
    const isMossy = ({ color }) => color === COLOR.moss;
    addSolids(solids.filter((part) => !isStreaked(part) && !isMossy(part)));
    for (const [isPart, isFlat] of [
      [isStreaked, false],
      [isMossy, true],
    ])
      addSolids(
        solids.filter(isPart).map((part) => projectTexture(part, 4)),
        createWeatheredTexture(random, isFlat),
      );
    group.add(createWalls(), createWireMesh());
    for (const mesh of group.children) mesh.receiveShadow = true;
    return group;
  }

  return {
    LAKE_LEVEL,
    HEIGHTS,
    isWall,
    isLakeWalled,
    fitLake,
    groundCuts,
    footprints,
    listPlants,
    listOvergrowth,
    buildWalls,
    build,
  };
})();
