/* The timber boathouse on stilts beside the Wharf, with its hedge, elders and willow. */
WeirPool.createWharfBoathouse = () => {
  const { world, util } = WeirPool;
  const { mergeParts, rodBetween, canvasTexture, seededRandom, lerp, clamp } = util;
  const { ground: GROUND } = world.LEVELS;
  const random = seededRandom(83);

  /** Map positions of the river front of the boathouse, left and right as seen from the water. */
  const FRONT_LEFT = [-329.5, -94.7];
  const FRONT_RIGHT = [-334.2, -97.9];
  const LENGTH = 19;
  const HALF_WIDTH = 2.84;
  /** Heights above the bank, in metres. */
  const DECK = 1.05;
  const EAVES = 3.55;
  const RIDGE = 6.65;
  /** Depths, with the river front at zero and inland negative. */
  const BALCONY_FRONT = 1.7;
  const ROOF_FRONT = 0.35;
  const CABIN_FRONT = -3.2;
  const SIDE_DECK_END = -9.6;
  const SIDE_DECK_EDGE = HALF_WIDTH + 1.45;

  /** The edge of the river from below the boathouse to the inlet beside the restaurant. */
  const MUD_LINE = [
    [-329.5, -94.7],
    [-341.9, -104],
  ];
  const HEDGE_LINE = [
    [-345.6, -101.4],
    [-356, -88.2],
  ];

  const COLORS = {
    weathered: 0x9a8c76,
    paleTimber: 0xb3a68f,
    wall: 0x5b4e40,
    stilt: 0x51493b,
    wetStilt: 0x37382a,
    slate: 0xffffff,
    ridge: 0xa0563a,
    dark: 0x171816,
    glass: 0x34403f,
    mast: 0xdfe1dd,
    mud: 0x6b5f47,
    wetMud: 0x4d4632,
    bark: 0x5f5447,
    hedgeCore: 0x24381a,
  };

  const parts = { timber: [], tiles: [], plain: [], foliage: [] };
  const turn = Math.atan2(-(FRONT_RIGHT[1] - FRONT_LEFT[1]), FRONT_RIGHT[0] - FRONT_LEFT[0]);
  const placement = new THREE.Matrix4()
    .makeRotationY(turn)
    .setPosition(
      (FRONT_LEFT[0] + FRONT_RIGHT[0]) / 2,
      GROUND,
      (FRONT_LEFT[1] + FRONT_RIGHT[1]) / 2,
    );

  /** Project the plank texture onto a solid in metres, so boards keep one size everywhere. */
  function projectPlanks(source) {
    const geometry = source.index ? source.toNonIndexed() : source;
    const { position, normal, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const isLevel = Math.abs(normal.getY(i)) > 0.8;
      const isSideways = Math.abs(normal.getX(i)) > Math.abs(normal.getZ(i));
      const along = isLevel ? position.getX(i) : isSideways ? position.getZ(i) : position.getX(i);
      uv.setXY(i, along / 2, (isLevel ? position.getZ(i) : position.getY(i)) / 1.2);
    }
    return geometry;
  }

  /** Add a solid drawn in the boathouse's frame: +X right and +Z towards a viewer on the river, Y from the bank. */
  function add(material, color, geometry) {
    const finished = material === "timber" ? projectPlanks(geometry) : geometry;
    parts[material].push({ geometry: finished.applyMatrix4(placement), color });
  }

  /** Add a box spanning ranges of X, Y and Z. */
  function box(material, color, [x0, x1], [y0, y1], [z0, z1]) {
    add(
      material,
      color,
      new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)).translate(
        (x0 + x1) / 2,
        (y0 + y1) / 2,
        (z0 + z1) / 2,
      ),
    );
  }

  /** Add a square-sawn beam between two points. */
  const beam = (color, start, end, radius = 0.06) =>
    add("timber", color, rodBetween(start, end, radius, 4));

  /** Add a round pole between two points. */
  const pole = (color, start, end, radius) =>
    add("plain", color, rodBetween(start, end, radius, 6));

  /** Paint pale weathered planks, to be tinted by each part. */
  function createPlankTexture() {
    return canvasTexture(
      256,
      256,
      (context, w, h) => {
        const boards = 8;
        for (let board = 0; board < boards; board++) {
          const shade = 168 + random() * 70;
          context.fillStyle = `rgb(${shade},${shade * 0.98},${shade * 0.94})`;
          context.fillRect(0, (board * h) / boards, w, h / boards);
          for (let grain = 0; grain < 26; grain++) {
            context.fillStyle = `rgba(${random() < 0.6 ? "40,34,26" : "255,250,236"},${0.05 + random() * 0.16})`;
            context.fillRect(
              random() * w,
              (board + random()) * (h / boards),
              30 + random() * 120,
              1.5,
            );
          }
          context.fillStyle = "rgba(18,14,10,0.75)";
          context.fillRect(0, (board * h) / boards, w, 3);
        }
      },
      { repeat: true },
    );
  }

  /** Paint overlapping dark roof tiles blotched with moss. */
  function createTileTexture() {
    return canvasTexture(
      512,
      512,
      (context, w, h) => {
        const [columns, rows] = [12, 16];
        const [across, down] = [w / columns, h / rows];
        for (let row = 0; row < rows; row++) {
          for (let column = -1; column < columns; column++) {
            const shade = 50 + random() * 34;
            const isMossy = random() < 0.12;
            context.fillStyle = `rgb(${shade},${shade * (isMossy ? 1.06 : 0.97)},${shade * (isMossy ? 0.72 : 0.96)})`;
            context.fillRect(
              (column + (row % 2) / 2) * across + 1,
              row * down,
              across - 2,
              down - 2,
            );
            context.fillStyle = "rgba(0,0,0,0.4)";
            context.fillRect((column + (row % 2) / 2) * across, (row + 1) * down - 5, across, 5);
          }
        }
      },
      { repeat: true },
    );
  }

  /** Stand the building on timber stilts, those under the balcony reaching down into the river. */
  function addStilts() {
    for (let z = -0.8; z > -LENGTH; z -= 3) {
      for (const x of [-HALF_WIDTH + 0.2, 0, HALF_WIDTH - 0.2])
        box("timber", COLORS.stilt, [x - 0.12, x + 0.12], [-0.1, DECK], [z - 0.12, z + 0.12]);
    }
    for (let z = -0.8; z > SIDE_DECK_END; z -= 2.9)
      box(
        "timber",
        COLORS.stilt,
        [SIDE_DECK_EDGE - 0.25, SIDE_DECK_EDGE - 0.05],
        [-0.1, DECK],
        [z - 0.1, z + 0.1],
      );
    const front = BALCONY_FRONT - 0.3;
    const feet = [-HALF_WIDTH - 0.6, -0.9, 1.7, SIDE_DECK_EDGE - 0.15];
    feet.forEach((x, i) => {
      box("timber", COLORS.stilt, [x - 0.13, x + 0.13], [-2.1, DECK], [front - 0.13, front + 0.13]);
      box(
        "timber",
        COLORS.wetStilt,
        [x - 0.14, x + 0.14],
        [-4, -2.1],
        [front - 0.14, front + 0.14],
      );
      beam(COLORS.stilt, [x, DECK - 0.75, front], [x, DECK - 0.1, -0.1], 0.08);
      if (i) beam(COLORS.stilt, [feet[i - 1], -2, front], [x, DECK - 0.25, front], 0.07);
    });
    box(
      "plain",
      COLORS.dark,
      [-HALF_WIDTH + 0.3, HALF_WIDTH - 0.3],
      [-0.05, DECK - 0.3],
      [-LENGTH + 0.3, -4.5],
    );
  }

  /** Run a balustrade of posts, rails and St Andrew's crosses between two [x, z] points on the deck. */
  function addCrossRails([ax, az], [bx, bz]) {
    const bays = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 1.35));
    const at = (t, y) => [lerp(ax, bx, t), DECK + y, lerp(az, bz, t)];
    for (const [y, radius] of [
      [0.14, 0.045],
      [1.02, 0.06],
    ])
      beam(COLORS.weathered, at(0, y), at(1, y), radius);
    for (let bay = 0; bay <= bays; bay++) {
      const [x, , z] = at(bay / bays, 0);
      box(
        "timber",
        COLORS.paleTimber,
        [x - 0.06, x + 0.06],
        [DECK - 0.15, DECK + 1.14],
        [z - 0.06, z + 0.06],
      );
      if (!bay) continue;
      beam(COLORS.weathered, at((bay - 1) / bays, 0.16), at(bay / bays, 1), 0.035);
      beam(COLORS.weathered, at((bay - 1) / bays, 1), at(bay / bays, 0.16), 0.035);
    }
  }

  /** Lay the floor, the balcony over the river and the walkway down the upstream side, with steps to the bank. */
  function addDecks() {
    const left = -HALF_WIDTH - 0.8;
    box(
      "timber",
      COLORS.weathered,
      [left, SIDE_DECK_EDGE],
      [DECK - 0.09, DECK],
      [-0.4, BALCONY_FRONT],
    );
    box(
      "timber",
      COLORS.weathered,
      [-HALF_WIDTH, HALF_WIDTH],
      [DECK - 0.09, DECK],
      [-LENGTH, -0.4],
    );
    box(
      "timber",
      COLORS.weathered,
      [HALF_WIDTH, SIDE_DECK_EDGE],
      [DECK - 0.09, DECK],
      [SIDE_DECK_END, -0.4],
    );
    box(
      "timber",
      COLORS.stilt,
      [left, SIDE_DECK_EDGE],
      [DECK - 0.36, DECK - 0.09],
      [BALCONY_FRONT - 0.12, BALCONY_FRONT],
    );
    box(
      "timber",
      COLORS.stilt,
      [SIDE_DECK_EDGE - 0.12, SIDE_DECK_EDGE],
      [DECK - 0.32, DECK - 0.09],
      [SIDE_DECK_END, BALCONY_FRONT],
    );
    const [frontRail, sideRail] = [BALCONY_FRONT - 0.08, SIDE_DECK_EDGE - 0.08];
    addCrossRails([left + 0.08, frontRail], [sideRail, frontRail]);
    addCrossRails([left + 0.08, frontRail], [left + 0.08, -0.35]);
    addCrossRails([left + 0.08, -0.35], [-HALF_WIDTH, -0.35]);
    addCrossRails([-HALF_WIDTH + 0.05, -0.35], [-HALF_WIDTH + 0.05, CABIN_FRONT]);
    addCrossRails([sideRail, frontRail], [sideRail, SIDE_DECK_END]);
    const steps = 5;
    for (let step = 1; step < steps; step++) {
      const [y, z] = [DECK * (1 - step / steps), SIDE_DECK_END - (step - 1) * 0.3];
      box(
        "timber",
        COLORS.weathered,
        [HALF_WIDTH + 0.15, SIDE_DECK_EDGE],
        [y - 0.06, y],
        [z - 0.32, z],
      );
    }
    for (const x of [HALF_WIDTH + 0.15, SIDE_DECK_EDGE - 0.05]) {
      const foot = SIDE_DECK_END - 1.4;
      beam(COLORS.stilt, [x, DECK - 0.1, SIDE_DECK_END], [x, -0.05, foot], 0.08);
      beam(COLORS.weathered, [x, DECK + 1, SIDE_DECK_END], [x, 0.95, foot], 0.05);
      beam(COLORS.paleTimber, [x, 0, foot], [x, 1, foot], 0.06);
    }
  }

  /** Set a row of small dark lights divided by pale mullions into the side wall at a given X. */
  function addSideLights(x, side, [start, end], count) {
    const [sill, head] = [DECK + 1.05, DECK + 2.15];
    box("plain", COLORS.glass, [x, x + side * 0.04], [sill, head], [start, end]);
    for (let i = 0; i <= count; i++) {
      const z = lerp(start, end, i / count);
      box(
        "timber",
        COLORS.paleTimber,
        [x, x + side * 0.09],
        [sill - 0.08, head + 0.08],
        [z - 0.045, z + 0.045],
      );
    }
    for (const y of [sill, lerp(sill, head, 0.62), head])
      box("timber", COLORS.paleTimber, [x, x + side * 0.08], [y - 0.04, y + 0.04], [start, end]);
  }

  /** Board in the cabin behind the open porch, with doors to the balcony and lights along both sides. */
  function addCabin() {
    const half = HALF_WIDTH - 0.12;
    box("timber", COLORS.wall, [-half, half], [DECK, EAVES + 0.1], [-LENGTH, CABIN_FRONT]);
    addSideLights(half, 1, [CABIN_FRONT - 0.4, CABIN_FRONT - 4], 7);
    addSideLights(half, 1, [-12, -16.5], 7);
    addSideLights(-half, -1, [CABIN_FRONT - 0.6, CABIN_FRONT - 5], 8);
    for (const [x0, x1] of [
      [-2.3, -0.85],
      [0.95, 2.3],
    ]) {
      box(
        "plain",
        COLORS.glass,
        [x0, x1],
        [DECK + 0.95, DECK + 2.1],
        [CABIN_FRONT, CABIN_FRONT + 0.04],
      );
      for (let i = 0; i <= 3; i++) {
        const x = lerp(x0, x1, i / 3);
        box(
          "timber",
          COLORS.paleTimber,
          [x - 0.04, x + 0.04],
          [DECK + 0.9, DECK + 2.15],
          [CABIN_FRONT, CABIN_FRONT + 0.09],
        );
      }
    }
    box(
      "plain",
      COLORS.dark,
      [-0.65, 0.75],
      [DECK, DECK + 2.15],
      [CABIN_FRONT, CABIN_FRONT + 0.05],
    );
    for (const x of [-0.7, 0.05, 0.8])
      box(
        "timber",
        COLORS.paleTimber,
        [x - 0.05, x + 0.05],
        [DECK, DECK + 2.2],
        [CABIN_FRONT, CABIN_FRONT + 0.1],
      );
    for (const side of [-1, 1]) {
      for (const z of [-0.15, CABIN_FRONT / 2 - 0.1]) {
        const x = side * (HALF_WIDTH - 0.12);
        box("timber", COLORS.weathered, [x - 0.1, x + 0.1], [DECK, EAVES], [z - 0.1, z + 0.1]);
        beam(COLORS.weathered, [x, EAVES - 0.7, z], [x, EAVES, z - 0.65], 0.055);
      }
      box(
        "timber",
        COLORS.weathered,
        [side * HALF_WIDTH - 0.1, side * HALF_WIDTH + 0.1],
        [EAVES - 0.1, EAVES + 0.1],
        [-LENGTH, ROOF_FRONT - 0.1],
      );
    }
  }

  /** Lay one sloping slab of tiles from an eave up to a higher edge, both running along Z. */
  function addRoofSlope([lowX, lowY], [highX, highY], [z0, z1]) {
    const slope = Math.hypot(highX - lowX, highY - lowY);
    const geometry = new THREE.BoxGeometry(slope, 0.13, Math.abs(z1 - z0)).toNonIndexed();
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++)
      uv.setXY(i, position.getZ(i) / 2.6, position.getX(i) / 2.6);
    geometry
      .rotateZ(Math.atan2(highY - lowY, highX - lowX))
      .translate((lowX + highX) / 2, (lowY + highY) / 2, (z0 + z1) / 2);
    add("tiles", COLORS.slate, geometry);
  }

  /** Raise the steep tiled roof with its red ridge, open strutted gable and little side canopy. */
  function addRoof() {
    const eaveHalf = HALF_WIDTH + 0.5;
    const pitch = (RIDGE - EAVES) / HALF_WIDTH;
    const eaveY = EAVES + 0.1 - 0.5 * pitch;
    const ridgeY = RIDGE + 0.1;
    for (const side of [-1, 1]) {
      addRoofSlope([side * eaveHalf, eaveY], [0, ridgeY], [-LENGTH - 0.3, ROOF_FRONT]);
      beam(
        COLORS.paleTimber,
        [side * eaveHalf, eaveY - 0.04, ROOF_FRONT + 0.03],
        [0, ridgeY - 0.04, ROOF_FRONT + 0.03],
        0.13,
      );
    }
    add(
      "plain",
      COLORS.ridge,
      rodBetween([0, ridgeY + 0.04, -LENGTH - 0.3], [0, ridgeY + 0.04, ROOF_FRONT], 0.13, 6),
    );
    pole(
      COLORS.weathered,
      [0, ridgeY - 0.4, ROOF_FRONT + 0.05],
      [0, ridgeY + 0.85, ROOF_FRONT + 0.05],
      0.05,
    );

    const truss = ROOF_FRONT - 0.12;
    beam(
      COLORS.weathered,
      [-HALF_WIDTH, EAVES + 0.05, truss],
      [HALF_WIDTH, EAVES + 0.05, truss],
      0.11,
    );
    beam(COLORS.weathered, [0, EAVES, truss], [0, RIDGE - 0.1, truss], 0.09);
    beam(COLORS.weathered, [-1.45, EAVES + 1.45, truss], [1.45, EAVES + 1.45, truss], 0.07);
    for (const side of [-1, 1]) {
      beam(COLORS.weathered, [0, EAVES + 0.15, truss], [side * 1.45, EAVES + 1.45, truss], 0.07);
      for (const x of [0.75, 1.5, 2.15])
        beam(
          COLORS.weathered,
          [side * x, EAVES + 0.1, truss],
          [side * x, RIDGE - x * pitch - 0.05, truss],
          0.045,
        );
    }
    const gable = new THREE.Shape(
      [
        [-HALF_WIDTH + 0.1, EAVES],
        [HALF_WIDTH - 0.1, EAVES],
        [0, RIDGE - 0.05],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
    );
    for (const z of [CABIN_FRONT - 0.1, -LENGTH])
      add(
        "timber",
        COLORS.wall,
        new THREE.ExtrudeGeometry(gable, { depth: 0.1, bevelEnabled: false }).translate(0, 0, z),
      );

    const [canopyNear, canopyFar] = [-6.4, SIDE_DECK_END];
    addRoofSlope(
      [SIDE_DECK_EDGE + 0.35, EAVES - 0.95],
      [HALF_WIDTH + 0.1, EAVES - 0.1],
      [canopyFar, canopyNear],
    );
    for (const z of [canopyNear - 0.15, canopyFar + 0.15])
      box(
        "timber",
        COLORS.weathered,
        [SIDE_DECK_EDGE - 0.15, SIDE_DECK_EDGE],
        [DECK, EAVES - 0.8],
        [z - 0.07, z + 0.07],
      );
  }

  /** Lean an old mast and a boarding ladder against the balcony, with mooring poles in the mud. */
  function addMastAndLadder() {
    const front = BALCONY_FRONT + 0.12;
    pole(COLORS.mast, [2.1, -2.6, front + 0.35], [1.55, 5.4, front], 0.055);
    const rung = (t) => [lerp(-2.9, 1.1, t), lerp(front + 0.65, front, t)];
    for (const x of [2.5, 3])
      pole(COLORS.mast, [x, -2.9, front + 0.65], [x, DECK + 0.9, front - 0.1], 0.03);
    for (let i = 0; i <= 11; i++) {
      const [y, z] = rung(i / 11);
      pole(COLORS.mast, [2.5, y, z], [3, y, z], 0.018);
    }
    for (const [x, z, top] of [
      [-2.6, 2.2, -0.3],
      [4.8, 1.8, 0.4],
    ])
      pole(COLORS.paleTimber, [x, -4, z], [x + 0.1, top, z], 0.06);
  }

  /** Heap a low bank of mud against the foot of the river wall, dipping under the water within two metres. */
  function addMud() {
    const [[ax, az], [bx, bz]] = MUD_LINE;
    const length = Math.hypot(bx - ax, bz - az);
    const [dirX, dirZ] = [(bx - ax) / length, (bz - az) / length];
    const profile = [
      [-0.05, 1.45],
      [0.55, 0.95],
      [1.2, 0.35],
      [2.1, -0.35],
    ];
    const columns = 22;
    const pointAt = (column, row) => {
      const t = column / columns;
      const swell =
        Math.min(1, t * 6, (1 - t) * 6) * (0.85 + 0.15 * Math.sin(column * 0.8 + row * 0.6));
      const [out, y] = profile[row];
      return [
        ax + dirX * length * t - dirZ * out,
        y > 0 ? y * swell - 0.02 : y,
        az + dirZ * length * t + dirX * out,
      ];
    };
    for (let row = 1; row < profile.length; row++) {
      const positions = [];
      for (let column = 0; column < columns; column++) {
        const [a, b, c, d] = [
          pointAt(column, row - 1),
          pointAt(column + 1, row - 1),
          pointAt(column + 1, row),
          pointAt(column, row),
        ];
        positions.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geometry.computeVertexNormals();
      parts.plain.push({ geometry, color: row === 1 ? COLORS.mud : COLORS.wetMud });
    }
  }

  const TILE = { leaves: 0, strands: 1, blossom: 2 };

  /** Paint the foliage atlas: a leafy spray, hanging willow strands, and a spray covered in elderflower. */
  function createFoliageAtlas() {
    const size = 320;
    return canvasTexture(size * 3, size, (context) => {
      const paintLeaf = (x, y, length, breadth, angle) => {
        const shade = 0.68 + random() * 0.42;
        context.fillStyle = `rgb(${232 * shade},${238 * shade},${206 * shade})`;
        context.beginPath();
        context.ellipse(x, y, length, breadth, angle, 0, 7);
        context.fill();
      };
      const paintSpray = (left, count) => {
        for (let i = 0; i < count; i++) {
          const angle = random() * 6.28;
          const reach = Math.pow(random(), 0.6) * size * (0.36 + 0.08 * Math.sin(angle * 5));
          paintLeaf(
            left + size / 2 + Math.cos(angle) * reach,
            size / 2 + Math.sin(angle) * reach,
            5 + random() * 7,
            3 + random() * 3,
            random() * 6.28,
          );
        }
      };
      paintSpray(0, 460);
      for (let strand = 0; strand < 24; strand++) {
        const x = size * (1.08 + 0.84 * random());
        const length = size * (0.55 + random() * 0.42);
        for (let y = 8; y < length; y += 6)
          paintLeaf(
            clamp(x + (random() - 0.5) * 12, size + 12, size * 2 - 12),
            y,
            8 + random() * 5,
            2.4,
            1.57 + (random() - 0.5) * 0.9,
          );
      }
      for (let umbel = 0; umbel < 36; umbel++) {
        const [angle, reach] = [random() * 6.28, Math.sqrt(random()) * size * 0.36];
        const [x, y] = [size * 2.5 + Math.cos(angle) * reach, size / 2 + Math.sin(angle) * reach];
        for (let floret = 0; floret < 42; floret++) {
          const [turnAngle, spread] = [random() * 6.28, Math.sqrt(random()) * 20];
          const shade = 215 + random() * 40;
          context.fillStyle = `rgb(${shade},${shade},${shade * 0.86})`;
          context.beginPath();
          context.arc(
            x + Math.cos(turnAngle) * spread,
            y + Math.sin(turnAngle) * spread * 0.7,
            2.6,
            0,
            7,
          );
          context.fill();
        }
      }
    });
  }

  /** Add one leaf card in world space, lit as part of a rounded mass. */
  function addCard({ x, y, z, width, height, tile, normal, color, tilt = 0, roll = 0, spin }) {
    const geometry = new THREE.PlaneGeometry(width, height);
    const { uv } = geometry.attributes;
    for (let i = 0; i < 4; i++) uv.setX(i, (tile + 0.01 + uv.getX(i) * 0.98) / 3);
    geometry.rotateZ(roll).rotateX(tilt).rotateY(spin);
    for (let i = 0; i < 4; i++) geometry.attributes.normal.setXYZ(i, ...normal);
    parts.foliage.push({ geometry: geometry.translate(x, y, z), color });
  }

  /** Fill a rounded mass with leaf cards, darker below and inside, sprinkling blossom over its upper surface. */
  function addMass({ x, y, z, radius, height, cards, size, hue, lightness, blossom = 0 }) {
    for (let i = 0; i < cards + blossom; i++) {
      const isBlossom = i >= cards;
      const up = isBlossom
        ? lerp(0.9, -0.35, (i - cards + 0.5) / blossom)
        : 1 - ((i + 0.5) / cards) * 1.85;
      const angle = i * 2.39996 + random();
      const ring = Math.sqrt(1 - up * up);
      const lumps = 1 + 0.16 * Math.sin(angle * 3 + up * 4 + x);
      const reach = (isBlossom ? 1.06 : 0.62 + random() * 0.38) * lumps;
      const shade = lerp(0.5, 1.2, clamp((up + 0.8) / 1.6, 0, 1)) * (0.88 + random() * 0.24);
      const cardSize = size * (0.75 + random() * 0.5);
      const normal = new THREE.Vector3(
        Math.cos(angle) * ring,
        up * 0.7 + 0.45,
        Math.sin(angle) * ring,
      )
        .normalize()
        .toArray();
      addCard({
        x: x + Math.cos(angle) * ring * radius * reach,
        y: y + (up * height * reach) / 2,
        z: z + Math.sin(angle) * ring * radius * reach,
        width: cardSize,
        height: cardSize,
        tile: isBlossom ? TILE.blossom : TILE.leaves,
        color: isBlossom
          ? new THREE.Color(1, 0.98, 0.86)
          : new THREE.Color().setHSL(hue + (random() - 0.5) * 0.04, 0.42, lightness * shade),
        normal,
        tilt: (random() - 0.5) * 1.8,
        roll: random() * 6.28,
        spin: random() * 6.28,
      });
    }
  }

  /** Grow the thick dark hedge that screens the restaurant, as leaf cards over a solid core. */
  function addHedge() {
    const [[ax, az], [bx, bz]] = HEDGE_LINE;
    const length = Math.hypot(bx - ax, bz - az);
    const [dirX, dirZ] = [(bx - ax) / length, (bz - az) / length];
    const angle = Math.atan2(dirX, dirZ);
    const [halfDepth, top] = [1.25, 4.1];
    const core = new THREE.BoxGeometry(halfDepth * 1.5, top - 0.4, length)
      .rotateY(angle)
      .translate((ax + bx) / 2, GROUND + (top - 0.4) / 2, (az + bz) / 2);
    parts.plain.push({ geometry: core, color: COLORS.hedgeCore });
    for (const end of [
      [ax, az],
      [bx, bz],
    ]) {
      for (const share of [0.22, 0.55, 0.82])
        addMass({
          x: end[0],
          y: GROUND + top * share,
          z: end[1],
          radius: 1.35,
          height: 1.9,
          cards: 26,
          size: 1.2,
          hue: 0.28,
          lightness: lerp(0.15, 0.24, share),
        });
    }
    const girth = top * 2 + halfDepth * 2;
    for (let along = -0.3; along < length + 0.3; along += 0.62) {
      for (let around = 0.3; around < girth; around += 0.95) {
        const place = around + random() * 0.6;
        const isTop = place > top && place < top + halfDepth * 2;
        const across = isTop ? place - top - halfDepth : place <= top ? -halfDepth : halfDepth;
        const y = isTop ? top : place <= top ? place : girth - place;
        const step = along + random() * 0.6;
        const bulge = 0.18 * Math.sin(step * 0.9) + (random() - 0.5) * 0.35;
        const outX = -dirZ * Math.sign(across) * (isTop ? 0.2 : 1);
        const outZ = dirX * Math.sign(across) * (isTop ? 0.2 : 1);
        const cardSize = 1.25 + random() * 0.5;
        addCard({
          x: ax + dirX * step - dirZ * across + outX * bulge,
          y: GROUND + y + (isTop ? bulge : 0),
          z: az + dirZ * step + dirX * across + outZ * bulge,
          width: cardSize,
          height: cardSize,
          tile: TILE.leaves,
          color: new THREE.Color().setHSL(
            0.27 + random() * 0.03,
            0.46,
            lerp(0.13, 0.27, clamp(y / top, 0, 1)) * (0.85 + random() * 0.3),
          ),
          normal: new THREE.Vector3(outX, isTop ? 1 : 0.35, outZ).normalize().toArray(),
          tilt: (random() - 0.5) * 0.9 + (isTop ? -1.3 : 0),
          roll: random() * 6.28,
          spin: angle + Math.PI / 2 + (random() - 0.5) * 1.1,
        });
      }
    }
  }

  /** Plant the tall weeping willow, its curtains brushing the boathouse roof and the elders below. */
  function addWillow(x, z, height, radius) {
    const trunk = (start, end, startRadius, endRadius) =>
      parts.plain.push({
        geometry: rodBetween(start, end, startRadius, 7, endRadius),
        color: COLORS.bark,
      });
    const fork = [x + 0.2, GROUND + height * 0.42, z];
    trunk([x, GROUND - 0.1, z], fork, 0.42, 0.3);
    for (let limb = 0; limb < 6; limb++) {
      const angle = limb * 1.05 + 0.3;
      const at = (reach, share) => [
        x + Math.cos(angle) * radius * reach,
        GROUND + height * share,
        z + Math.sin(angle) * radius * reach,
      ];
      trunk(fork, at(0.3, 0.76), 0.2, 0.12);
      trunk(at(0.3, 0.76), at(0.7, 0.8), 0.12, 0.05);
    }
    const curtains = 280;
    for (let i = 0; i < curtains; i++) {
      const spread = Math.sqrt((i + 0.5) / curtains);
      const angle = i * 2.39996;
      const reach =
        radius *
        spread *
        (0.88 + 0.16 * Math.sin((angle % 6.2832) * 3 + 1) + 0.1 * Math.sin((angle % 6.2832) * 7));
      const top = height * (1.03 - 0.5 * spread * spread) - random() * height * 0.17;
      const drop = Math.min(top - 1.4, height * (0.14 + Math.pow(random(), 1.4) * 0.5));
      addCard({
        x: x + Math.cos(angle) * reach,
        y: GROUND + top - drop / 2,
        z: z + Math.sin(angle) * reach,
        width: 1.1 + random() * 0.7,
        height: drop,
        tile: TILE.strands,
        color: new THREE.Color().setHSL(
          0.2 + random() * 0.045,
          0.4,
          lerp(0.24, 0.43, random()) * lerp(0.75, 1.1, spread),
        ),
        normal: new THREE.Vector3(Math.cos(angle), 0.75, Math.sin(angle)).normalize().toArray(),
        spin: Math.PI / 2 - angle + (random() - 0.5) * 1.1,
      });
    }
    addMass({
      x,
      y: GROUND + height * 0.88,
      z,
      radius: radius * 0.72,
      height: height * 0.34,
      cards: 110,
      size: 1.7,
      hue: 0.225,
      lightness: 0.33,
    });
  }

  /** Plant everything between the boathouse and the restaurant. */
  function addPlanting() {
    addHedge();
    addWillow(-344.2, -90.4, 12.5, 5.5);
    const elders = [
      {
        x: -340.1,
        z: -100.1,
        radius: 1.9,
        height: 3.6,
        cards: 110,
        blossom: 80,
        size: 1.05,
        hue: 0.235,
        lightness: 0.31,
      },
      {
        x: -342.9,
        z: -98.3,
        radius: 2.3,
        height: 4.4,
        cards: 130,
        blossom: 62,
        size: 1.15,
        hue: 0.225,
        lightness: 0.34,
      },
      {
        x: -340.6,
        z: -95.6,
        radius: 1.8,
        height: 3.4,
        cards: 90,
        blossom: 18,
        size: 1.1,
        hue: 0.25,
        lightness: 0.25,
      },
    ];
    for (const elder of elders) addMass({ ...elder, y: GROUND + elder.height * 0.46 });
    for (const [x, z] of [
      [-338, -98.8],
      [-343.4, -101.6],
      [-338.2, -101],
    ])
      addMass({
        x,
        y: GROUND + 0.5,
        z,
        radius: 1.1,
        height: 1.7,
        cards: 34,
        size: 0.9,
        hue: 0.26,
        lightness: 0.2,
      });
  }

  /** Create the foliage material, lit evenly from both sides like the rest of the planting. */
  function createFoliageMaterial() {
    const material = new THREE.MeshStandardMaterial({
      map: createFoliageAtlas(),
      vertexColors: true,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.95,
      envMapIntensity: 0.8,
    });
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        THREE.ShaderChunk.normal_fragment_begin.replace(
          "float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;",
          "float faceDirection = 1.0;",
        ),
      );
    };
    return material;
  }

  addStilts();
  addDecks();
  addCabin();
  addRoof();
  addMastAndLadder();
  addMud();
  addPlanting();

  const materials = {
    timber: new THREE.MeshStandardMaterial({
      map: createPlankTexture(),
      ...WeirPool.surfaceEffects.settingsFor("boards"),
      vertexColors: true,
      roughness: 0.92,
    }),
    tiles: new THREE.MeshStandardMaterial({
      map: createTileTexture(),
      ...WeirPool.surfaceEffects.settingsFor("tiles"),
      vertexColors: true,
      roughness: 0.85,
    }),
    plain: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.8,
      side: THREE.DoubleSide,
    }),
    foliage: createFoliageMaterial(),
  };
  const group = new THREE.Group();
  for (const [name, members] of Object.entries(parts)) {
    const mesh = new THREE.Mesh(mergeParts(members), materials[name]);
    mesh.name = `wharf-boathouse-${name}`;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
};
