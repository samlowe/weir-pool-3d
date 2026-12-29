/*
 * The draw dock just upstream of Richmond Bridge on the Middlesex side, after photographs: a road running down into the river,
 * with a raised towpath, low brick wall and clipped hedge on its upstream side, and across it a brick terrace wall with a wide
 * arch, a shuttered window and iron railings, ending in the stone abutment with its blind arch. Distances are metres down the
 * slip (u), from its top, and across it (v) towards the bridge.
 */
WeirPool.richmondDrawDock = (() => {
  const { util, world, carModels, RICHMOND_BRIDGE: bridge } = WeirPool;
  const { ground: GROUND } = world.LEVELS;
  const [top, foot] = [bridge.at(14, 21), bridge.at(34, 21)];
  const span = util.frameBetween(top, foot);
  const [LENGTH, WIDTH, APRON] = [20, 12, 13];
  const FALL = 0.15;
  const BED = -1;
  const PAVEMENT = { from: -6, to: 19, edge: 1.9, kerb: 0.14 };
  const FAR_WALL = { from: -6, to: 19.5, top: GROUND + 0.55 };
  const TERRACE = { from: -1, to: 14.6, face: 11.5, back: 12.4, top: 4.6, behind: 15.7 };
  const ARCH = { middle: 10, half: 5, springing: 1.2, crown: 3.7, depth: 0.55 };
  const ABUTMENT = { from: 14.6, to: 18.4, face: 10.9, top: 6.1 };
  /** The road's surface down the slip: tarmac, then old setts, wet below the tide mark and weedy at the foot. */
  const BANDS = [
    [0, 9, 0x57554f],
    [9, 14, 0x6e685a],
    [14, 17, 0x4b463a],
    [17, LENGTH, 0x373a2b],
  ];
  const BRICKS = [0x8c4a36, 0x9a5640, 0x7d3f30, 0xa4644a];
  const STONES = [0xbcb39d, 0xb2a993, 0xc5bda8];
  const COPING = 0xaea58f;
  const MORTAR = 0x6c5a4c;
  const RENDER = 0xb5a78b;
  const TIMBER = 0xb0713c;
  const IRON = 0x25292b;
  const PAINT = 0xd9d7cb;
  const UP = [0, 1, 0];
  const INWARD = [span.dirZ, 0, -span.dirX];
  const OUTWARD = INWARD.map((axis) => -axis);

  /** World position of a point of the dock, at a height above the low water. */
  const at = (u, y, v) => [
    top[0] + span.dirX * u + span.dirZ * v,
    y,
    top[1] + span.dirZ * u - span.dirX * v,
  ];

  /** Height of the road so far down the slip, level above its top. */
  const level = (u) => GROUND + 0.035 - Math.max(0, u) * FALL;

  /** Extrude a side view of [u, y] points across the dock. */
  function slab(profile, [v0, v1], color) {
    const shape = new THREE.Shape(profile.map(([u, y]) => new THREE.Vector2(u, y)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: v1 - v0, bevelEnabled: false })
      .rotateY(-Math.PI / 2)
      .translate(v1, 0, 0)
      .rotateY(span.angle)
      .translate(top[0], 0, top[1]);
    return { geometry, color };
  }

  /** A box between two places down the slip, two heights and two places across. */
  const block = ([u0, u1], [y0, y1], across, color) =>
    slab(
      [
        [u0, y0],
        [u1, y0],
        [u1, y1],
        [u0, y1],
      ],
      across,
      color,
    );

  /** A flat four-cornered face, turned to be seen from the side that it is to face. */
  function face(corners, facing, color) {
    const [a, b, c] = corners.map((corner) => new THREE.Vector3(...corner));
    const normal = b.sub(a).cross(c.sub(a));
    const [p, q, r, s] =
      normal.dot(new THREE.Vector3(...facing)) < 0 ? corners.toReversed() : corners;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([p, q, r, p, r, s].flat(), 3),
    );
    geometry.computeVertexNormals();
    return { geometry, color };
  }

  /** A face of [u, y] corners lying on a wall that looks out over the slip. */
  const onWall = (corners, v, color) =>
    face(
      corners.map(([u, y]) => at(u, y, v)),
      OUTWARD,
      color,
    );

  /** An upright rectangle on such a wall. */
  const panel = ([u0, u1], [y0, y1], v, color) =>
    onWall(
      [
        [u0, y0],
        [u1, y0],
        [u1, y1],
        [u0, y1],
      ],
      v,
      color,
    );

  /** A round rod between two points given as [u, y, v]. */
  const rod = (from, to, radius, color = IRON) => ({
    geometry: util.rodBetween(at(...from), at(...to), radius, 6),
    color,
  });

  /** Paint a line on the road between two [u, v] places. */
  function stripe([u0, v0], [u1, v1], breadth, color = PAINT) {
    const half = breadth / 2 / Math.hypot(u1 - u0, v1 - v0);
    const [side, along] = [(v0 - v1) * half, (u1 - u0) * half];
    const lie = (u, v) => at(u, level(u) + 0.014, v);
    return face(
      [
        lie(u0 + side, v0 + along),
        lie(u1 + side, v1 + along),
        lie(u1 - side, v1 - along),
        lie(u0 - side, v0 - along),
      ],
      UP,
      color,
    );
  }

  /** Paint the white bicycle that marks the cycle route, upright to whoever comes down the slip. */
  function bicycleParts(u, v) {
    const ring = (middle) =>
      Array.from({ length: 12 }, (_, i) => {
        const [from, to] = [i, i + 1].map((k) => (k * Math.PI) / 6);
        return stripe(
          [u + 0.36 * Math.sin(from), middle + 0.36 * Math.cos(from)],
          [u + 0.36 * Math.sin(to), middle + 0.36 * Math.cos(to)],
          0.08,
        );
      });
    const bars = [
      [0, -0.5, 0, -0.05],
      [0, -0.05, 0.45, 0.25],
      [0.45, 0.25, 0, 0.5],
      [0.45, -0.25, 0, -0.05],
      [0.45, -0.25, 0.45, 0.25],
      [0, -0.5, 0.45, -0.25],
      [0.45, 0.25, 0.65, 0.4],
    ];
    return [
      ...ring(v - 0.5),
      ...ring(v + 0.5),
      ...bars.map(([u0, v0, u1, v1]) => stripe([u + u0, v + v0], [u + u1, v + v1], 0.07)),
    ];
  }

  /** Lay the apron at the top and the road down into the river, with its joints and markings. */
  function roadParts() {
    const across = [PAVEMENT.edge, WIDTH];
    const setts = Array.from({ length: 12 }, (_, i) => 9.4 + i * 0.7);
    return [
      block([-APRON, 0], [GROUND - 0.3, GROUND + 0.035], [-0.15, WIDTH], BANDS[0][2]),
      ...BANDS.map(([u0, u1, color]) =>
        slab(
          [
            [u0, BED - 1.5],
            [u1, BED - 1.5],
            [u1, level(u1)],
            [u0, level(u0)],
          ],
          across,
          color,
        ),
      ),
      ...setts.map((u) => stripe([u, across[0]], [u, TERRACE.face], 0.02, 0x4f4a40)),
      ...Array.from({ length: 6 }, (_, i) =>
        stripe([-6 + i * 2.4, 6.7], [-4.8 + i * 2.4, 6.7], 0.12),
      ),
      stripe([-7, 4.2], [8, 4.2], 0.1),
      ...bicycleParts(1.6, 3.05),
      ...bicycleParts(6, 3.05),
    ];
  }

  /** Raise the towpath along the upstream side, behind its kerb. */
  function pavementParts() {
    const { from, to, edge, kerb } = PAVEMENT;
    const strip = (u0, u1, across, lift, color) =>
      slab(
        [
          [u0, BED - 1.5],
          [u1, BED - 1.5],
          [u1, level(u1) + lift],
          [u0, level(u0) + lift],
        ],
        across,
        color,
      );
    return [
      [from, 0, 0x6f6d66, COPING],
      [0, 14, 0x6f6d66, COPING],
      [14, to, 0x4b4a3b, 0x66634f],
    ].flatMap(([u0, u1, paving, kerbstone]) => [
      strip(u0, u1, [0.35, edge - 0.25], kerb, paving),
      strip(u0, u1, [edge - 0.25, edge], kerb + 0.012, kerbstone),
    ]);
  }

  /**
   * Lay courses of brick over a wall's face, leaving out any that a test says are hidden or cut away.
   * @param {function(number, number): number[]} wall.place World position on the face, from metres along it and a height.
   */
  function brickwork({ from, to, head, place, facing, isOmitted = () => false }, random) {
    const parts = [];
    const [course, brick] = [0.2, 0.55];
    for (let row = 0; head - row * course > BED; row++) {
      const [y0, y1] = [head - (row + 1) * course, head - row * course];
      for (let u = from - (row % 2) * brick * 0.5; u < to; u += brick) {
        const [u0, u1] = [Math.max(from, u + 0.02), Math.min(to, u + brick - 0.02)];
        if (u1 <= u0 || isOmitted((u0 + u1) / 2, y1)) continue;
        const color = y1 < 0.9 ? 0x45422f : BRICKS[Math.floor(random() * BRICKS.length)];
        const corners = [place(u0, y0 + 0.02), place(u1, y0 + 0.02), place(u1, y1), place(u0, y1)];
        parts.push(face(corners, facing, color));
      }
    }
    return parts;
  }

  /** Build the brick wall that holds back the ground on the upstream side. */
  function farWallParts(random) {
    const { from, to, top: head } = FAR_WALL;
    return [
      block([from, to], [BED, head], [-0.45, 0.38], MORTAR),
      block([from - 0.05, to + 0.05], [head, head + 0.14], [-0.5, 0.45], COPING),
      ...brickwork(
        {
          from,
          to,
          head,
          place: (u, y) => at(u, y, 0.392),
          facing: INWARD,
          isOmitted: (u, y) => y < level(u) + PAVEMENT.kerb - 0.1,
        },
        random,
      ),
      ...brickwork(
        {
          from,
          to,
          head,
          place: (u, y) => at(u, y, -0.462),
          facing: OUTWARD,
          isOmitted: (u, y) => u < 18.5 && y < GROUND - 0.15,
        },
        random,
      ),
      ...[
        [from - 0.012, -1],
        [to + 0.012, 1],
      ].flatMap(([u, way]) =>
        brickwork(
          {
            from: -0.45,
            to: 0.38,
            head,
            place: (v, y) => at(u, y, v),
            facing: [way * span.dirX, 0, way * span.dirZ],
          },
          random,
        ),
      ),
    ];
  }

  /** Clip a hedge along the top of that wall, dense at the heart and ragged with leaf outside. */
  function hedgeParts(random) {
    const [from, to, base, head] = [-6, 12.5, GROUND - 0.1, GROUND + 1.55];
    const greens = [0x35522a, 0x40602f, 0x2e4826, 0x4a6a35];
    const clump = () => {
      const isOnTop = random() < 0.4;
      const u = from + random() * (to - from);
      const y = isOnTop ? head : FAR_WALL.top + random() * (head - FAR_WALL.top);
      const front = random() < 0.75 ? -0.45 : -1.15;
      const v = isOnTop ? -1.1 + random() * 0.65 : front;
      return {
        geometry: new THREE.IcosahedronGeometry(0.13 + random() * 0.1, 0).translate(...at(u, y, v)),
        color: greens[Math.floor(random() * greens.length)],
      };
    };
    return [
      block([from, to], [base, head], [-1.15, -0.45], greens[2]),
      ...Array.from({ length: 420 }, clump),
    ];
  }

  /** Height of a circle about the middle of the terrace's arch at a distance down the slip. */
  function archCircle() {
    const { middle, half, springing, crown } = ARCH;
    const rise = crown - springing;
    const radius = (half * half + rise * rise) / (2 * rise);
    const centre = crown - radius;
    const sweep = Math.asin(half / radius);
    const point = (angle, out = 0) => [
      middle + (radius + out) * Math.sin(angle),
      centre + (radius + out) * Math.cos(angle),
    ];
    return { radius, centre, sweep, point };
  }

  /** Turn the wide arch of brick and pale stone, with render filling under it. */
  function archParts() {
    const { sweep, point } = archCircle();
    const v = TERRACE.face - 0.02;
    const pieces = (count, from, to) =>
      Array.from({ length: count }, (_, i) =>
        [i, i + 1].map((k) => util.lerp(from, to, k / count)),
      );
    const infill = pieces(20, -sweep, sweep).map(([a, b]) =>
      onWall([[point(a)[0], BED], [point(b)[0], BED], point(b), point(a)], v, RENDER),
    );
    const share = (2 * sweep) / 8;
    const ring = Array.from({ length: 8 }, (_, i) => {
      const start = -sweep + i * share;
      const stone = [start, start + share * 0.22];
      return [
        { turn: stone, color: STONES[0] },
        ...pieces(3, stone[1], start + share).map((turn, j) => ({
          turn,
          color: BRICKS[(i + j) % 2 ? 0 : 2],
        })),
      ];
    }).flat();
    return [
      ...infill,
      ...ring.map(({ turn: [a, b], color }) =>
        onWall(
          [
            point(a, 0.02),
            point(b - 0.004, 0.02),
            point(b - 0.004, ARCH.depth),
            point(a, ARCH.depth),
          ],
          v - 0.01,
          color,
        ),
      ),
    ];
  }

  /** Set the window into the arch's filling, between its two open shutters. */
  function windowParts() {
    const v = TERRACE.face - 0.08;
    const [u0, u1, sill, head] = [8.7, 11.3, 1.95, 3.2];
    const shutter = (from) => [
      block([from, from + 1], [sill, head + 0.05], [v - 0.06, v + 0.06], TIMBER),
      ...[0.18, 0.62, 1.06].map((lift) =>
        panel([from + 0.1, from + 0.9], [sill + lift, sill + lift + 0.05], v - 0.07, 0x7e4d27),
      ),
    ];
    return [
      block([u0 - 0.1, u1 + 0.1], [sill - 0.14, sill], [v - 0.14, v + 0.1], COPING),
      panel([u0, u1], [sill, head], v, 0x151a1c),
      panel([u0, u1], [sill, sill + 0.42], v - 0.005, 0x39403f),
      ...[0.08, 0.93].map((from) =>
        panel([u0 + from, u0 + from + 0.75], [sill + 0.5, head - 0.08], v - 0.012, 0xd9ddd8),
      ),
      ...shutter(u0 - 1.02),
      ...shutter(u1 + 0.02),
    ];
  }

  /** Stand thin upright iron railings on top of a wall between two places down the slip. */
  function railingParts([from, to], base, v) {
    return [
      ...Array.from({ length: Math.floor((to - from) / 0.16) + 1 }, (_, i) => {
        const u = from + i * 0.16;
        return rod([u, base, v], [u, base + 1.1, v], 0.018);
      }),
      ...[0.2, 1.1].map((lift) => rod([from, base + lift, v], [to, base + lift, v], 0.035)),
    ];
  }

  /** Build the brick terrace wall across the slip from the towpath, with the ground behind it and a concrete ledge. */
  function terraceParts(random) {
    const { from, to, face: near, back, top: head, behind } = TERRACE;
    const { centre, radius } = archCircle();
    const isInArch = (u, y) =>
      Math.abs(u - ARCH.middle) < ARCH.half &&
      Math.hypot(u - ARCH.middle, y - 0.1 - centre) < radius + ARCH.depth;
    return [
      block([from, to], [BED, head], [near, back], MORTAR),
      block([from, to], [head, head + 0.16], [near - 0.08, back + 0.08], COPING),
      block([from, to], [GROUND - 0.1, head - 0.1], [back, behind], 0x55702f),
      ...brickwork(
        {
          from,
          to,
          head,
          place: (u, y) => at(u, y, near - 0.008),
          facing: OUTWARD,
          isOmitted: (u, y) => y < level(u) - 0.1 || isInArch(u, y),
        },
        random,
      ),
      ...archParts(),
      ...windowParts(),
      ...[1.6, 9.4, 13.2].map((u) =>
        panel([u, u + 0.6], [head - 0.36, head - 0.18], near - 0.02, STONES[1]),
      ),
      slab(
        [
          [2, level(2)],
          [to, level(to)],
          [to, level(to) + 0.28],
          [2, level(2) + 0.28],
        ],
        [near - 0.4, near],
        0x9b9584,
      ),
      ...railingParts([from, to], head + 0.14, near + 0.25),
      block([from - 0.7, from], [BED, head + 0.25], [near - 0.15, back + 0.1], STONES[1]),
      rod([from - 0.35, head + 0.25, near], [from - 0.35, head + 2.5, near], 0.07),
      block(
        [from - 0.53, from - 0.17],
        [head + 2.5, head + 2.9],
        [near - 0.18, near + 0.18],
        0xece5c8,
      ),
      block(
        [from - 0.61, from - 0.09],
        [head + 2.9, head + 3.02],
        [near - 0.26, near + 0.26],
        IRON,
      ),
    ];
  }

  /** Climb an open iron stair to the terrace from the top of the slip. */
  function stairParts() {
    const [from, to, rise] = [-4.6, -1.7, TERRACE.top - GROUND];
    const across = [10.4, 11.4];
    const count = 10;
    const going = (to - from) / count;
    return [
      ...Array.from({ length: count }, (_, i) => {
        const y = GROUND + ((i + 1) * rise) / count;
        return block([from + i * going, from + (i + 1) * going], [y - 0.05, y], across, 0x4a5052);
      }),
      block([to, -1], [TERRACE.top - 0.08, TERRACE.top], [across[0], TERRACE.face], 0x4a5052),
      ...across.flatMap((v) => [
        rod([from, GROUND, v], [to, TERRACE.top, v], 0.07),
        rod([from, GROUND + 1, v], [to, TERRACE.top + 1, v], 0.03),
        ...[0, 0.5, 1].map((share) => {
          const u = util.lerp(from, to, share);
          const y = GROUND + rise * share;
          return rod([u, y, v], [u, y + 1, v], 0.03);
        }),
      ]),
      rod([to, GROUND, across[0]], [to, TERRACE.top, across[0]], 0.08),
    ];
  }

  /**
   * Mask a face of a stone block with its joints.
   * @param {number[]} ends The metres along the face that it runs between.
   * @param {function(number, number): number[]} place World position on the face, from metres along it and a height.
   */
  function ashlarParts([from, to], place, facing, random) {
    const parts = [];
    const courses = [0.1, 0.55, 1, 1.45, 1.9, 2.35, 2.8];
    courses.slice(1).forEach((high, row) => {
      const low = courses[row] + 0.04;
      for (let along = from - (row % 2) * 0.45; along < to; along += 0.9) {
        const [a, b] = [Math.max(from, along + 0.03), Math.min(to, along + 0.87)];
        if (b <= a) continue;
        const color = high < 0.9 ? 0x84825f : STONES[Math.floor(random() * STONES.length)];
        const corners = [place(a, low), place(b, low), place(b, high), place(a, high)];
        parts.push(face(corners, facing, color));
      }
    });
    return parts;
  }

  /** Build the bridge's stone abutment at the river end, with a blind arch holding a louvred vent. */
  function abutmentParts(random) {
    const { from, to, face: near, top: head } = ABUTMENT;
    const { behind } = TERRACE;
    const [middle, springing, radius] = [(from + to) / 2, 3.45, 1.25];
    const turn = (i, out) => [
      middle - (radius + out) * Math.cos((i * Math.PI) / 11),
      springing + (radius + out) * Math.sin((i * Math.PI) / 11),
    ];
    const steps = Array.from({ length: 11 }, (_, i) => i);
    return [
      block([from, to], [BED, head], [near, behind], STONES[1]),
      block([from - 0.15, to + 0.15], [head, head + 0.2], [near - 0.2, behind], COPING),
      block([from - 0.08, to + 0.08], [2.85, 3.05], [near - 0.1, near + 0.3], COPING),
      block([from - 0.08, to + 0.08], [5.3, 5.45], [near - 0.1, near + 0.3], COPING),
      ...ashlarParts([from, to], (u, y) => at(u, y, near - 0.012), OUTWARD, random),
      ...ashlarParts(
        [near, behind],
        (v, y) => at(to + 0.012, y, v),
        [span.dirX, 0, span.dirZ],
        random,
      ),
      ...steps.map((i) =>
        onWall(
          [[middle, springing], turn(i, 0), turn(i + 1, 0), turn(i + 1, 0)],
          near - 0.014,
          0x9f9884,
        ),
      ),
      ...steps.map((i) =>
        onWall(
          [turn(i + 0.04, 0), turn(i + 0.96, 0), turn(i + 0.96, 0.42), turn(i + 0.04, 0.42)],
          near - 0.018,
          STONES[i % 2 ? 0 : 2],
        ),
      ),
      panel([middle - 0.6, middle + 0.6], [springing, springing + 1.05], near - 0.03, 0x4c3d31),
      ...Array.from({ length: 8 }, (_, i) =>
        block(
          [middle - 0.54, middle + 0.54],
          [springing + 0.08 + i * 0.12, springing + 0.13 + i * 0.12],
          [near - 0.07, near - 0.03],
          0x8a735c,
        ),
      ),
    ];
  }

  /** Run a black post-and-two-rail railing through a list of [u, ground, v] places. */
  function towpathRailParts(places) {
    return places.flatMap(([u, y, v], i) => {
      const post = [
        rod([u, y, v], [u, y + 1.05, v], 0.08),
        rod([u, y + 1.05, v], [u, y + 1.12, v], 0.11),
      ];
      if (!i) return post;
      const [lastU, lastY, lastV] = places[i - 1];
      return [
        ...post,
        ...[0.55, 0.95].map((lift) => rod([lastU, lastY + lift, lastV], [u, y + lift, v], 0.035)),
      ];
    });
  }

  /** Colour of a brick of the river wall, by how often the tide has had it. */
  function riverBrick(y, random) {
    const pick = (colors) => colors[Math.floor(random() * colors.length)];
    if (y < 0.55) return pick([0x3c4a2a, 0x47542f, 0x354027]);
    if (y < 0.95) return pick([0x54503a, 0x5f5340, 0x4a4a34]);
    if (y < 1.3) return pick([0x6e4a3a, 0x624438, 0x75503d]);
    return random() < 0.03 ? 0xa8897a : pick(BRICKS);
  }

  /**
   * Stand a block on the river face of a wall.
   * @param {object} wall Its frame, and which side of that line the river is.
   * @param {number[]} ends Metres along the wall that the block runs between.
   * @param {number[]} rise Heights of its foot and head.
   * @param {number[]} depth How far behind and in front of the wall's middle it reaches, towards the river.
   */
  function wallBlock({ frame, river }, [a, b], [low, high], [back, front], color) {
    const [across, middle] = [(river * (back + front)) / 2, (a + b) / 2];
    const geometry = util.framedBox(
      frame,
      front - back,
      high - low,
      b - a,
      across,
      (low + high) / 2,
      middle,
    );
    return { geometry, color };
  }

  /** Split a run into lengths with joints between them, staggered on every other course. */
  function bonded([from, to], length, row) {
    const pieces = [];
    for (let a = from - (row % 2) * length * 0.5; a < to; a += length) {
      const [start, end] = [Math.max(from, a + 0.01), Math.min(to, a + length - 0.01)];
      if (end - start > 0.05) pieces.push([start, end]);
    }
    return pieces;
  }

  /** Lay the river wall: a weedy stone footing, coursed brick between piers, a corbelled course and a jointed coping. */
  function riverMasonryParts(wall, head, random) {
    const { length } = wall.frame;
    const [footing, course] = [0.35, 0.15];
    const rows = Math.round((head - 0.11 - footing) / course);
    const rise = (head - 0.11 - footing) / rows;
    const courses = Array.from({ length: rows }, (_, row) => [
      footing + row * rise + 0.018,
      footing + (row + 1) * rise,
    ]);
    const piers = Array.from({ length: 5 }, (_, i) => util.lerp(0.35, length - 0.35, i / 4));
    const coursed = (run, front, brick, shade = 1) =>
      courses.flatMap(([low, high], row) =>
        bonded(run, brick, row).map((ends) => {
          const proud = front + random() * 0.025;
          const color = new THREE.Color(riverBrick(high, random)).multiplyScalar(shade);
          return wallBlock(wall, ends, [low, high], [0.3, proud], color.getHex());
        }),
      );
    const stones = (run, rise, depth, size, colors) =>
      bonded(run, size, 0).map((ends) =>
        wallBlock(wall, ends, rise, depth, colors[Math.floor(random() * colors.length)]),
      );
    return [
      wallBlock(wall, [0, length], [-0.8, head], [-0.35, 0.34], MORTAR),
      ...stones([0, length], [-0.8, -0.05], [-0.4, 0.6], 1.1, [0x353a27, 0x3d422c]),
      ...stones([0, length], [-0.03, footing], [-0.4, 0.5], 0.8, [0x4a5233, 0x55573c, 0x414a2c]),
      ...coursed([0, length], 0.375, 0.45),
      ...stones([0, length], [head - 0.11, head], [-0.4, 0.45], 0.24, [0x7d3f30, 0x6f382c]),
      ...stones([0, length], [head, head + 0.14], [-0.46, 0.52], 0.95, STONES),
      ...piers.flatMap((middle) => {
        const run = [middle - 0.3, middle + 0.3];
        const cap = [middle - 0.37, middle + 0.37];
        return [
          ...coursed(run, 0.56, 0.3, 0.72),
          wallBlock(wall, cap, [footing - 0.08, footing], [0.3, 0.66], 0x6f6d58),
          wallBlock(wall, cap, [head - 0.02, head + 0.16], [-0.46, 0.68], COPING),
        ];
      }),
      ...piers.slice(1).flatMap((middle, i) => {
        const bay = (middle + piers[i]) / 2;
        return [wallBlock(wall, [bay - 0.06, bay + 0.06], [1.32, 1.42], [0.3, 0.41], 0x17150f)];
      }),
    ];
  }

  /** Face the river bank upstream of the dock, from low water to a little above the ground, and rail its top. */
  function riverWallParts(random) {
    const frame = util.frameBetween(bridge.at(36, 34), bridge.at(34, 21));
    const river = Math.sign(frame.dirX * span.dirZ - frame.dirZ * span.dirX);
    const coping = GROUND + 0.38;
    const posts = Array.from({ length: 6 }, (_, i) => {
      const [x, , z] = frame.at(0, 0, (frame.length * i) / 5);
      const [dx, dz] = [x - top[0], z - top[1]];
      return [dx * span.dirX + dz * span.dirZ, coping, dx * span.dirZ - dz * span.dirX];
    });
    return [
      ...riverMasonryParts({ frame, river }, GROUND + 0.24, random),
      ...towpathRailParts(posts),
    ];
  }

  /** Rail the lower end of the towpath, and stand a blue sign for the cycle route at the top of it. */
  function postParts() {
    const v = PAVEMENT.edge - 0.12;
    return [
      ...towpathRailParts([11, 13.7, 16.4, 19].map((u) => [u, level(u) + PAVEMENT.kerb, v])),
      rod([0.4, level(0.4), 0.75], [0.4, level(0.4) + 2.6, 0.75], 0.045, 0x8d9294),
      block([0.36, 0.44], [level(0.4) + 2.2, level(0.4) + 2.75], [0.48, 1.02], 0x1f5fa8),
    ];
  }

  /** Sit a few geese and ducks at the water's edge at the foot of the slip. */
  function fowlParts() {
    return [
      [17.9, 3.1, "goose", 0.4],
      [18.3, 4.4, "goose", -1.1],
      [18, 6.8, "duck", 2.2],
      [18.5, 7.6, "goose", 0.1],
      [17.9, 5.6, "duck", -2.4],
    ].flatMap(([u, v, kind, turn]) =>
      WeirPool.standingFowl.parts({
        position: at(u, Math.max(0, level(u)), v),
        angle: span.angle + turn,
        kind,
      }),
    );
  }

  /** Park a car on each side of the road at the top, and leave a third down the slip where the tide can reach it. */
  function parkedCarParts() {
    return [
      [-7.4, 3.1, 0x2d4f7c, "hatchback"],
      [-8.2, 9.6, 0xc4c7c6, "estate"],
      [15.9, 9.7, 0x7e1f24, "saloon"],
    ].flatMap(([u, v, paint, kind]) =>
      carModels.parts({
        position: at(u, level(u), v),
        angle: span.angle,
        pitch: u > 0 ? Math.atan(FALL) : 0,
        paint,
        kind,
      }),
    );
  }

  /** The ground that the dock drops into, to be cut out of the painted ground and the natural bank. */
  const footprint = [
    [0, 0],
    [LENGTH, 0],
    [LENGTH, WIDTH],
    [0, WIDTH],
  ].map(([u, v]) => {
    const [x, , z] = at(u, 0, v);
    return [x, z];
  });

  /**
   * List the dock, its walls and the cars parked at its top.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts ready to merge.
   */
  function listParts() {
    const random = util.seededRandom(1784);
    return [
      ...roadParts(),
      ...pavementParts(),
      ...farWallParts(random),
      ...hedgeParts(random),
      ...terraceParts(random),
      ...stairParts(),
      ...abutmentParts(random),
      ...postParts(),
      ...riverWallParts(random),
      ...fowlParts(),
      ...parkedCarParts(),
    ];
  }

  return { footprint, listParts };
})();
