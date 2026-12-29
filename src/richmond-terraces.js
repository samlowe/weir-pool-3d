/*
 * The riverside below the terrace at Richmond: a broad walk of stone slabs by the water, then two sloping banks of sun-dried grass with a
 * path between them. Flights of pale steps climb through both between sloping stone kerbs. Iron benches, black litter bins and lamps
 * hung with flower baskets stand along the paths, and a brick-walled bed under the trees ends in a stone block. After street-level
 * photographs.
 *
 * Places are [u, v] in the frame that is passed in, metres upstream along the front and inland from it; heights are over the ground.
 */
WeirPool.richmondTerraces = (() => {
  const { util, world } = WeirPool;
  const { lerp } = util;
  const PAINT = {
    slabs: [0xbdb39c, 0xc4baa4, 0xb3a994, 0xc0b499, 0xc9c0ac],
    kerb: 0xd6d0c1,
    kerbSide: 0xa39b8a,
    tread: 0xd3ccbc,
    riser: 0x8a8375,
    brick: 0x96805f,
    mulch: [0x5d4a37, 0x6f5a43],
    grass: [0x6f8f3f, 0xb3a25a],
    iron: 0x1f2224,
    slat: 0x5a4636,
    glass: 0xffedc4,
    flowers: [0xd8346a, 0xc8283a, 0xe86a92, 0xb3225a],
    leaves: 0x4c6b30,
  };
  const FRONT = { from: 19, to: 94 };
  /** Where the terrace starts and ends inland, no further than the front of the house at its downstream end, and how high it is. */
  const TOP = { edge: 15, back: 23, height: 2 };
  /** The two banks, each by its foot and crest as [v, height], with the path that lies between them. */
  const LOWER = [
    [6.2, 0.16],
    [9.8, 1],
  ];
  const UPPER = [
    [11.2, 1.08],
    [15, TOP.height],
  ];
  const WALK_EDGE = 6;
  /** The lower end of each flight of steps along the front, and its width with the kerbs. */
  const FLIGHTS = [44, 73, 89];
  const FLIGHT_WIDTH = 4;
  const KERB = 0.36;
  /** The bed under the trees, its front wall, and the stone block at its end. */
  const BED = { from: 19.3, to: 28, wall: 0.55, block: 29.6 };

  /** List the stretches of bank between the flights, as [from, to]. */
  const stretches = [FRONT.from, ...FLIGHTS.map((u) => u + FLIGHT_WIDTH)].map((from, i) => [
    from,
    FLIGHTS[i] ?? FRONT.to,
  ]);

  /** Find how high a bank is so far inland. */
  const heightOn = ([[v0, y0], [v1, y1]], v) => lerp(y0, y1, (v - v0) / (v1 - v0));

  /** Texture places for a rectangle of so many metres. */
  const sheet = (across, deep) => [
    [0, 0],
    [across, 0],
    [across, deep],
    [0, deep],
  ];

  /**
   * Lay stone slabs in courses with staggered joints.
   * @param {object} kit From createBuildingKit.
   * @param {object} frame Where they are laid.
   * @param {number[]} area The least and most u, then v, that they cover.
   * @param {number} y Their height.
   * @param {Function} [edgeAt] Finds the least v that a slab may reach between two places along the front, where it is cut.
   */
  function laySlabs(kit, frame, [u0, u1, v0, v1], y, edgeAt = () => -Infinity) {
    const random = util.seededRandom(Math.round(u0 * 7 + v0 * 31));
    const [long, joint] = [1.25, 0.035];
    const courses = Math.max(1, Math.round((v1 - v0) / 0.72));
    const deep = (v1 - v0) / courses;
    for (let course = 0; course < courses; course++) {
      const [near, far] = [v0 + course * deep, v0 + (course + 1) * deep - joint];
      for (let start = u0 - random() * long; start < u1; start += long) {
        const [from, to] = [Math.max(start, u0), Math.min(start + long - joint, u1)];
        const cut = Math.max(near, edgeAt(from, to));
        const corners = [
          [from, cut],
          [to, cut],
          [to, far],
          [from, far],
        ];
        if (to - from < 0.1 || far - cut < 0.05) continue;
        const color = PAINT.slabs[Math.floor(random() * PAINT.slabs.length)];
        const places = corners.map(([u, v]) => frame.at(u, y, v));
        kit.addPanel(kit.surfaces.plain, places, sheet(to - from, far - cut), color);
      }
    }
  }

  /** Measure how far inland the river's wall comes at each place along the front, from the mapped edge of the water. */
  function traceQuay(frame) {
    const [x0, y0, z0] = frame.at(0, 0, 0);
    const [ux, , uz] = frame.at(1, 0, 0).map((part, i) => part - [x0, y0, z0][i]);
    const [vx, , vz] = frame.at(0, 0, 1).map((part, i) => part - [x0, y0, z0][i]);
    const edges = ["richmond", "richmond-riverside"].flatMap((id) => {
      const places = (WeirPool.reaches.find(id)?.map.water ?? []).map(([x, z]) => [
        (x - x0) * ux + (z - z0) * uz,
        (x - x0) * vx + (z - z0) * vz,
      ]);
      return places.slice(1).map((to, i) => [places[i], to]);
    });
    const heads = WeirPool.richmondQuayWall.flightOutline.slice(2).map(([x, z]) => {
      const [dx, dz] = [x - x0, z - z0];
      return [dx * ux + dz * uz, dx * vx + dz * vz - 0.5];
    });
    /** Give the head of the flight of steps into the river, if it is at that place, where the slabs have to stop. */
    const stepsAt = (u) => {
      const [far, near] = heads;
      return u > near[0] && u < far[0] ? [Math.max(near[1], far[1])] : [];
    };
    return (u) =>
      Math.max(
        ...edges
          .filter(
            ([a, b]) => Math.min(a[0], b[0]) <= u && Math.max(a[0], b[0]) >= u && a[0] !== b[0],
          )
          .map(([a, b]) => lerp(a[1], b[1], (u - a[0]) / (b[0] - a[0])))
          .filter((v) => v < WALK_EDGE),
        ...stepsAt(u),
      );
  }

  /** Pave the walk by the water as far as the coping of the river's wall, the path between the banks and the terrace above. */
  function pave(kit, frame) {
    const quayAt = traceQuay(frame);
    const copingAt = (from, to) =>
      Math.max(...[from - 0.5, from, to, to + 0.5].map((u) => quayAt(u) + 0.5));
    laySlabs(kit, frame, [2, FRONT.to, -7, WALK_EDGE], 0.04, copingAt);
    laySlabs(kit, frame, [FRONT.to, 113, -7, 4.9], 0.04, copingAt);
    const { brick, plain } = kit.surfaces;
    const path = [FRONT.from, FRONT.to, LOWER[1][0], UPPER[0][0]];
    kit.addMass(frame, path, [-0.1, 1.04], plain, PAINT.kerbSide);
    laySlabs(kit, frame, path, 1.08);
    const terrace = [FRONT.from, FRONT.to, TOP.edge, TOP.back];
    kit.addMass(frame, terrace, [-0.2, TOP.height - 0.03], brick, PAINT.brick, PAINT.kerbSide);
    laySlabs(kit, frame, [FRONT.from, FRONT.to, TOP.edge, 20], TOP.height + 0.01);
  }

  /** Slope a stone kerb up a bank, standing a little over it, with its sides carried down to the ground. */
  function addSlopedKerb(kit, frame, [u0, u1], [[v0, y0], [v1, y1]]) {
    const { plain } = kit.surfaces;
    const lift = 0.2;
    const top = [
      frame.at(u0, y0 + lift, v0),
      frame.at(u1, y0 + lift, v0),
      frame.at(u1, y1 + lift, v1),
      frame.at(u0, y1 + lift, v1),
    ];
    kit.addPanel(plain, top, sheet(u1 - u0, v1 - v0), PAINT.kerb);
    for (const u of [u0, u1]) {
      const side = [
        frame.at(u, -0.1, v0),
        frame.at(u, -0.1, v1),
        frame.at(u, y1 + lift, v1),
        frame.at(u, y0 + lift, v0),
      ];
      kit.addPanel(plain, side, sheet(v1 - v0, 1), PAINT.kerbSide);
    }
    for (const [v, y] of [
      [v0, y0],
      [v1, y1],
    ]) {
      const end = [
        frame.at(u0, -0.1, v),
        frame.at(u1, -0.1, v),
        frame.at(u1, y + lift, v),
        frame.at(u0, y + lift, v),
      ];
      kit.addPanel(plain, end, sheet(u1 - u0, 1), PAINT.kerb);
    }
  }

  /** Climb both banks with a flight of steps between sloping kerbs. */
  function addFlight(kit, frame, from) {
    const to = from + FLIGHT_WIDTH;
    for (const [bank, base, crest, steps] of [
      [LOWER, 0, 1.08, 7],
      [UPPER, 1.08, TOP.height, 6],
    ]) {
      const [[v0], [v1]] = bank;
      const deep = (v1 - v0) / steps;
      for (let i = 0; i < steps; i++) {
        const [low, high] = [i, i + 1].map((step) => lerp(base, crest, step / steps));
        const front = v0 + i * deep;
        const tread = [from + KERB, to - KERB, front, front + deep];
        kit.addMass(frame, tread, [low - 0.05, high], kit.surfaces.plain, PAINT.riser, PAINT.tread);
      }
      addSlopedKerb(kit, frame, [from, from + KERB], bank);
      addSlopedKerb(kit, frame, [to - KERB, to], bank);
    }
  }

  /** Mix two colours in patches a few metres wide, for turf that the sun has dried unevenly. */
  function mottle([from, to], u, v, random) {
    const patches = Math.sin(u * 0.55 + Math.sin(v * 0.9) * 1.7) * Math.cos(v * 0.8 - u * 0.21);
    const share = util.clamp(0.58 + patches * 0.36 + (random() - 0.5) * 0.24, 0, 1);
    return new THREE.Color(from).lerp(new THREE.Color(to), share);
  }

  /** Roll turf, or bark, over part of a bank, its colour varying from place to place. */
  function slopeGeometry(frame, [u0, u1], bank, colors) {
    const random = util.seededRandom(Math.round(u0 * 13 + bank[0][0] * 7));
    const [[v0], [v1]] = bank;
    const [across, deep] = [Math.ceil((u1 - u0) / 0.6), 7];
    const data = { position: [], uv: [], color: [] };
    for (let j = 0; j <= deep; j++)
      for (let i = 0; i <= across; i++) {
        const [u, v] = [lerp(u0, u1, i / across), lerp(v0, v1, j / deep)];
        const swell = Math.sin((j / deep) * Math.PI) * 0.09;
        data.position.push(...frame.at(u, heightOn(bank, v) + swell, v));
        data.uv.push(u / 1.6, v / 1.6);
        data.color.push(...mottle(colors, u, v, random).toArray());
      }
    const index = [];
    for (let j = 0; j < deep; j++)
      for (let i = 0; i < across; i++) {
        const [a, b] = [j * (across + 1) + i, (j + 1) * (across + 1) + i];
        index.push(a, a + 1, b + 1, a, b + 1, b);
      }
    const geometry = new THREE.BufferGeometry();
    for (const [name, size] of [
      ["position", 3],
      ["uv", 2],
      ["color", 3],
    ])
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(data[name], size));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  }

  /** Paint short blades of turf that take their colour from the bank they cover. */
  const createTurfTexture = () =>
    util.canvasTexture(
      256,
      256,
      (context, w, h) => {
        const random = util.seededRandom(1788);
        context.fillStyle = "#dedede";
        context.fillRect(0, 0, w, h);
        for (let i = 0; i < 5200; i++) {
          const tone = Math.floor(165 + random() * 90);
          context.fillStyle = `rgb(${tone},${tone},${tone})`;
          context.fillRect(random() * w, random() * h, 1 + random(), 2 + random() * 5);
        }
      },
      { repeat: true },
    );

  /** Cover the banks between the flights with grass, but for the bark on the bed under the trees. */
  function turfMeshes(frame) {
    const material = new THREE.MeshStandardMaterial({
      map: createTurfTexture(),
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 1,
    });
    const bedBank = [[LOWER[0][0], BED.wall - 0.06], LOWER[1]];
    const pieces = stretches.flatMap(([from, to], i) => [
      [[i === 0 ? BED.block : from, to], LOWER, PAINT.grass],
      [[from, to], UPPER, PAINT.grass],
    ]);
    pieces.push([[BED.from, BED.block], bedBank, PAINT.mulch]);
    return pieces.map(([span, bank, colors]) => {
      const mesh = new THREE.Mesh(slopeGeometry(frame, span, bank, colors), material);
      mesh.name = "richmond-terrace-bank";
      mesh.receiveShadow = true;
      return mesh;
    });
  }

  /** Edge the banks with stone, close off their ends, and wall the bed under the trees. */
  function addEdges(kit, frame) {
    const { brick, plain } = kit.surfaces;
    for (const [from, to] of stretches) {
      const foot = from === FRONT.from ? BED.block : from;
      kit.addMass(frame, [foot, to, WALK_EDGE, 6.24], [-0.05, 0.2], plain, PAINT.kerb);
      for (const [v, y] of [
        [LOWER[1][0] - 0.1, 1.12],
        [UPPER[0][0] - 0.12, 1.16],
        [TOP.edge - 0.14, TOP.height + 0.05],
      ])
        kit.addMass(frame, [from, to, v, v + 0.24], [0.9, y], plain, PAINT.kerb);
    }
    for (const bank of [LOWER, UPPER]) {
      addSlopedKerb(kit, frame, [FRONT.from - 0.06, FRONT.from + 0.3], bank);
      addSlopedKerb(kit, frame, [FRONT.to - 0.36, FRONT.to], bank);
    }
    const { from, to, wall, block } = BED;
    kit.addMass(frame, [FRONT.from, to, 5.85, 6.3], [-0.05, wall - 0.12], brick, PAINT.brick);
    for (let u = from - 0.3; u < to - 0.1; u += 1.24)
      kit.addMass(
        frame,
        [u, Math.min(u + 1.22, to), 5.78, 6.36],
        [wall - 0.12, wall],
        plain,
        PAINT.kerb,
      );
    kit.addMass(frame, [to, block, 5.3, 6.5], [-0.05, 0.66], plain, PAINT.kerb);
  }

  /** Make a box part by its [u0, u1, v0, v1] and heights. */
  function boxPart(frame, [u0, u1, v0, v1], [low, high], color) {
    const [from, to] = [frame.at(u0, 0, (v0 + v1) / 2), frame.at(u1, 0, (v0 + v1) / 2)];
    const span = util.frameBetween([from[0], from[2]], [to[0], to[2]]);
    const middle = frame.at((u0 + u1) / 2, (low + high) / 2, (v0 + v1) / 2);
    const geometry = new THREE.BoxGeometry(v1 - v0, high - low, u1 - u0)
      .rotateY(span.angle)
      .translate(...middle);
    return { geometry, color };
  }

  /** Build a slatted bench that faces the river, on scrolled iron ends, by its middle and the height that it stands at. */
  function benchParts(frame, [u, y, v]) {
    const rod = (a, b, radius) => ({
      geometry: util.rodBetween(frame.at(...a), frame.at(...b), radius, 5),
      color: PAINT.iron,
    });
    const ends = [-0.85, 0.85].flatMap((aside) => {
      const s = u + aside;
      return [
        [
          [s, y, v - 0.3],
          [s, y + 0.42, v - 0.2],
        ],
        [
          [s, y, v + 0.34],
          [s, y + 0.42, v + 0.18],
        ],
        [
          [s, y + 0.42, v - 0.24],
          [s, y + 0.4, v + 0.2],
        ],
        [
          [s, y + 0.4, v + 0.2],
          [s, y + 0.92, v + 0.38],
        ],
        [
          [s, y + 0.42, v - 0.24],
          [s, y + 0.64, v - 0.28],
        ],
        [
          [s, y + 0.64, v - 0.28],
          [s, y + 0.68, v + 0.28],
        ],
      ].map(([a, b]) => rod(a, b, 0.032));
    });
    const seat = [-0.24, -0.12, 0, 0.12].map((back) =>
      boxPart(
        frame,
        [u - 0.95, u + 0.95, v + back, v + back + 0.09],
        [y + 0.44, y + 0.48],
        PAINT.slat,
      ),
    );
    const rest = [0.56, 0.69, 0.82].map((up) => {
      const back = v + 0.17 + (up - 0.42) * 0.36;
      return boxPart(
        frame,
        [u - 0.95, u + 0.95, back, back + 0.035],
        [y + up, y + up + 0.09],
        PAINT.slat,
      );
    });
    return [...ends, ...seat, ...rest];
  }

  /** Build a square black litter bin with a hooded top, by its middle and the height that it stands at. */
  function binParts(frame, [u, y, v]) {
    const box = (half, low, high, color) =>
      boxPart(frame, [u - half, u + half, v - half, v + half], [y + low, y + high], color);
    return [
      box(0.29, 0, 0.78, PAINT.iron),
      box(0.22, 0.78, 0.96, 0x0c0d0e),
      box(0.32, 0.96, 1.05, PAINT.iron),
      box(0.3, 0.7, 0.74, 0x9c8a4a),
    ];
  }

  /**
   * Build a black iron lamp standard with a glazed four-sided lantern.
   * @param {Function} at Gives the [x, y, z] at a height over its foot.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts ready to merge.
   */
  function lampParts(at) {
    return [
      [0, 0.18, 0.21, 0.21, 8],
      [0.18, 0.95, 0.14, 0.1, 8],
      [0.95, 1.05, 0.14, 0.14, 8],
      [1.05, 3.75, 0.07, 0.05, 8],
      [3.75, 3.86, 0.12, 0.17, 4],
      [3.86, 4.42, 0.16, 0.29, 4, PAINT.glass],
      [4.42, 4.48, 0.34, 0.34, 4],
      [4.48, 4.74, 0.32, 0.1, 4],
      [4.74, 4.84, 0.12, 0.12, 6],
      [4.84, 5.08, 0.05, 0.01, 5],
    ].map(([low, high, radius, endRadius, sides, color = PAINT.iron]) => ({
      geometry: util.rodBetween(at(low), at(high), radius, sides, endRadius),
      color,
    }));
  }

  /** Hang a basket brimming with pink and red flowers from each side of a lamp. */
  function basketParts(frame, [u, y, v], random) {
    const arm = {
      geometry: util.rodBetween(
        frame.at(u - 0.62, y + 3.2, v),
        frame.at(u + 0.62, y + 3.2, v),
        0.025,
        5,
      ),
      color: PAINT.iron,
    };
    const ball = (radius, detail, place, color) => ({
      geometry: new THREE.IcosahedronGeometry(radius, detail).translate(...place),
      color,
    });
    const baskets = [-0.52, 0.52].flatMap((aside) => {
      const leaves = ball(0.27, 1, frame.at(u + aside, y + 2.78, v), PAINT.leaves);
      const blooms = Array.from({ length: 22 }, (_, i) => {
        const turn = i * 2.4;
        const up = 0.3 - (i / 22) * 0.52;
        const out = 0.34 - Math.abs(up) * 0.35;
        const place = frame.at(
          u + aside + Math.cos(turn) * out,
          y + 2.82 + up,
          v + Math.sin(turn) * out,
        );
        const color = PAINT.flowers[Math.floor(random() * PAINT.flowers.length)];
        return ball(0.09 + random() * 0.05, 0, place, color);
      });
      return [leaves, ...blooms];
    });
    return [arm, ...baskets];
  }

  /** Set out the benches, bins and basketed lamps along the walk, the path and the terrace. */
  function furnitureParts(frame) {
    const random = util.seededRandom(1887);
    const [foot, path, terrace] = [
      [0.04, 5.4],
      [1.08, 10.75],
      [TOP.height, 15.6],
    ];
    const along = (places, [y, v]) => places.map((u) => [u, y, v]);
    const benches = [
      ...along([33, 40, 51.5, 58, 66, 80, 86], foot),
      ...along([36, 55, 68, 83], path),
    ];
    const bins = [
      ...along([31.2, 42.4, 49.6, 60, 71.4, 78.2], foot),
      ...along([27, 42.6, 49.5, 62, 71.6, 78.4, 87.6], path),
      ...along([30, 42.6, 49.6, 60, 71.6, 78.6, 87.4], terrace),
    ];
    const lamps = [
      ...along([43, 72, 88], [0.04, 5.5]),
      ...along([32, 47.7, 64, 76.7], path),
      ...along([25, 39, 53, 66, 80, 88], terrace),
    ];
    return [
      ...benches.flatMap((place) => benchParts(frame, place)),
      ...bins.flatMap((place) => binParts(frame, place)),
      ...lamps.flatMap(([u, y, v]) => [
        ...lampParts((height) => frame.at(u, y + height, v)),
        ...basketParts(frame, [u, y, v], random),
      ]),
    ];
  }

  /** Where knees, ankles and hands go in each pose, as [up, forward] from the hips. */
  const POSES = {
    edge: { knee: [0.07, 0.42], ankle: [-0.36, 0.5], elbow: [0.29, 0.13], hand: [0.18, 0.37] },
    lawn: { knee: [0.27, 0.38], ankle: [-0.09, 0.66], elbow: [0.29, 0.12], hand: [0.3, 0.36] },
  };

  /**
   * Build one seated visitor.
   * @param {object} frame The frame of the terraces.
   * @param {object} visitor Where the hips are as [u, y, v], how far they turn from facing the river, and their pose.
   * @param {() => number} random Random numbers from 0 to 1, for build and clothes.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts ready to merge.
   */
  function visitorParts(frame, { place: [u, y, v], turn, pose }, random) {
    const pick = (colors) => colors[Math.floor(random() * colors.length)];
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const at = (x, up, ahead) => frame.at(u + x * c + ahead * s, y + up, v + x * s - ahead * c);
    const { knee, ankle, elbow, hand } = POSES[pose];
    const lean = random() * 0.2 - 0.12;
    const shirt = pick([0xa54339, 0xe9e2d0, 0x3b536a, 0x8fa9b2, 0x857f55, 0x34383b, 0xb4678a]);
    const legs = pick([0x303846, 0x537396, 0x7d7260, 0x3a3a3c]);
    const skin = pick([0xc88d6e, 0xeac2a2, 0x86553e, 0xb57751]);
    const limb = (from, to, radius, color, endRadius = radius) => ({
      geometry: util.rodBetween(from, to, radius, 7, endRadius),
      color,
    });
    const head = at(0, 0.77, lean + 0.03);
    const cap = at(0, 0.79, lean + 0.005);
    const parts = [
      limb(at(0, -0.02, 0), at(0, 0.5, lean), 0.14, shirt, 0.18),
      limb(at(0, 0.5, lean), at(0, 0.6, lean), 0.18, shirt, 0.07),
      limb(at(0, 0.58, lean), at(0, 0.7, lean + 0.02), 0.05, skin),
      {
        geometry: new THREE.SphereGeometry(0.108, 10, 8).scale(1, 1.2, 1).translate(...head),
        color: skin,
      },
      {
        geometry: new THREE.SphereGeometry(0.116, 10, 5, 0, Math.PI * 2, 0, 1.5)
          .scale(1, 1.15, 1)
          .translate(...cap),
        color: pick([0x352a26, 0x614133, 0xb59862, 0x423a38, 0x8d8a86]),
      },
    ];
    for (const side of [-1, 1]) {
      const x = side * 0.095;
      const [bend, heel] = [at(x * 1.2, knee[0], knee[1]), at(x * 1.3, ankle[0], ankle[1])];
      const joint = at(x * 2.3, elbow[0], elbow[1]);
      parts.push(
        limb(at(x, 0, 0), bend, 0.085, legs, 0.065),
        limb(bend, heel, 0.062, legs, 0.048),
        limb(heel, at(x * 1.4, ankle[0] - 0.04, ankle[1] + 0.17), 0.05, 0x2c2c2e),
        limb(at(x * 1.8, 0.53, lean), joint, 0.055, shirt, 0.045),
        limb(joint, at(x * 1.7, hand[0], hand[1]), 0.04, skin, 0.03),
      );
    }
    return parts;
  }

  /** Set visitors down in twos and threes: on the grass, on the benches and on the wall of the bed. */
  function listVisitors(random) {
    const visitors = [];
    for (const bank of [LOWER, UPPER])
      for (const [i, [from, to]] of stretches.entries()) {
        if (to - from < 5) continue;
        const start = bank === LOWER && i === 0 ? BED.block : from;
        for (let group = start + 1 + random() * 3; group < to - 2; group += 5 + random() * 5) {
          const v = lerp(bank[0][0] + 1.3, bank[1][0] - 0.4, random());
          const count = 1 + Math.floor(random() * 3);
          for (let k = 0; k < count; k++) {
            const back = v + (random() - 0.5) * 0.4;
            visitors.push({
              place: [group + k * 0.82, heightOn(bank, back) + 0.2, back],
              turn: (random() - 0.5) * 0.9,
              pose: "lawn",
            });
          }
        }
      }
    for (const [u, y, v] of [
      [32.6, 0.6, 5.36],
      [33.4, 0.6, 5.36],
      [58.2, 0.6, 5.36],
      [79.6, 0.6, 5.36],
      [54.7, 1.64, 10.7],
      [21.2, 0.66, 5.95],
      [23.6, 0.66, 5.95],
      [24.5, 0.66, 5.95],
    ])
      visitors.push({ place: [u, y, v], turn: (random() - 0.5) * 0.4, pose: "edge" });
    return visitors;
  }

  /** Merge parts into a mesh that casts and takes shadows. */
  function toMesh(parts, name) {
    const mesh = new THREE.Mesh(
      util.mergeParts(parts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
    );
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Build the walk, the banks and everything on them.
   * @param {object} kit From createBuildingKit.
   * @param {object} frame The frame of the buildings by the bridge.
   */
  function build(kit, frame) {
    const random = util.seededRandom(1891);
    pave(kit, frame);
    addEdges(kit, frame);
    for (const from of FLIGHTS) addFlight(kit, frame, from);
    const visitors = listVisitors(random).flatMap((one) => visitorParts(frame, one, random));
    kit.group.add(
      ...turfMeshes(frame),
      ...(globalThis.IS_REACH_WORKER || !WeirPool.richmondStrollers
        ? []
        : [WeirPool.richmondStrollers.build()]),
      toMesh(furnitureParts(frame), "richmond-terrace-furniture"),
      toMesh(visitors, "richmond-terrace-visitors"),
    );
  }

  /** Stand a lamp on the ground at a place on the map. */
  const lampAt = (x, z) => lampParts((height) => [x, world.LEVELS.ground + height, z]);

  return { build, lampAt };
})();
