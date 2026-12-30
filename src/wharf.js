/* The Wharf restaurant, its riverside terrace and car park, and the steel-piled river wall in front. */
/** Surfaces and lamps common to the quays either side of the lifeboat slipway. */
WeirPool.quayside = (() => {
  const { canvasTexture, rodBetween } = WeirPool.util;

  /** Pick a random entry from a list. */
  const pick = (random, list) => list[Math.floor(random() * list.length)];

  /** Paint red-brown block paving covering 1.6 metres square. */
  function createPavingTexture(random) {
    return canvasTexture(
      256,
      256,
      (context, w, h) => {
        context.fillStyle = "#6d574a";
        context.fillRect(0, 0, w, h);
        for (let row = 0; row < 16; row++) {
          for (let column = -1; column < 8; column++) {
            const shade = 128 + random() * 38;
            context.fillStyle = `rgb(${shade * 1.12},${shade * 0.86},${shade * 0.74})`;
            context.fillRect(column * 32 + (row % 2) * 16 + 1, row * 16 + 1, 30, 14);
          }
        }
      },
      { repeat: true },
    );
  }

  /** Paint rusty steel piling: dark brown and streaked above, pale and mossy lower down, black at the tide line. */
  function createPilingTexture(random) {
    return canvasTexture(
      1024,
      256,
      (context, w, h) => {
        const base = context.createLinearGradient(0, 0, 0, h);
        for (const [stop, color] of [
          [0, "#705a48"],
          [0.4, "#806c58"],
          [0.55, "#918b72"],
          [0.7, "#737653"],
          [0.8, "#3d4429"],
          [1, "#1f2318"],
        ])
          base.addColorStop(stop, color);
        context.fillStyle = base;
        context.fillRect(0, 0, w, h);
        for (let i = 0; i < 520; i++) {
          const isLow = random() < 0.35;
          const top = isLow ? h * (0.42 + random() * 0.25) : random() * h * 0.25;
          const length = h * (0.1 + random() * 0.45);
          const streak = context.createLinearGradient(0, top, 0, top + length);
          const tone = isLow
            ? pick(random, ["96,122,40", "70,92,34", "168,160,132"])
            : pick(random, ["40,26,18", "134,74,40", "152,136,112", "28,22,20", "110,58,32"]);
          streak.addColorStop(0, `rgba(${tone},${0.25 + random() * 0.45})`);
          streak.addColorStop(1, `rgba(${tone},0)`);
          context.fillStyle = streak;
          context.fillRect(random() * w, top, 2 + random() * 13, length);
        }
      },
      { repeat: true },
    );
  }

  /**
   * Model a black lamp post with a white globe under a dark cap, standing on a quay whose level is zero.
   * @returns {Array<{geometry: THREE.BufferGeometry, color: number}>} Parts for merging.
   */
  function lampParts(x, z) {
    const [black, globe] = [0x1a1c1d, 0xfbfaf2];
    return [
      { geometry: rodBetween([x, 0, z], [x, 0.9, z], 0.085, 8), color: black },
      { geometry: rodBetween([x, 0.9, z], [x, 3.95, z], 0.05, 8), color: black },
      {
        geometry: new THREE.SphereGeometry(0.25, 12, 8).scale(1, 0.86, 1).translate(x, 4.12, z),
        color: globe,
      },
      {
        geometry: new THREE.CylinderGeometry(0.05, 0.2, 0.14, 8)
          .rotateX(Math.PI)
          .translate(x, 3.93, z),
        color: black,
      },
      {
        geometry: new THREE.CylinderGeometry(0.17, 0.27, 0.08, 12).translate(x, 4.3, z),
        color: black,
      },
    ];
  }

  return { createPavingTexture, createPilingTexture, lampParts };
})();

WeirPool.createWharf = () => {
  const { world, util } = WeirPool;
  const { createPavingTexture, createPilingTexture, lampParts } = WeirPool.quayside;
  const { mergeParts, boxAt, rodBetween, canvasTexture, seededRandom, lerp, clamp } = util;
  const { ground: GROUND } = world.LEVELS;
  const random = seededRandom(71);

  /** Map positions of the front corners of the building, left and right as seen from the river. */
  const FRONT_LEFT = [-349.5, -104.7];
  const FRONT_RIGHT = [-363.4, -115.6];
  /** Bends in the river wall from the inlet beside the building, round the corner, to the lifeboat slipway. */
  const RIVER_WALL = [
    [-342.7, -104.6],
    [-341.5, -106.1],
    [-344.2, -108.6],
    [-386.8, -144.2],
  ];
  const RIVER_WALL_END_TRIM = 0.05;

  const WIDTH = Math.hypot(FRONT_RIGHT[0] - FRONT_LEFT[0], FRONT_RIGHT[1] - FRONT_LEFT[1]);
  const TURN = Math.atan2(-(FRONT_RIGHT[1] - FRONT_LEFT[1]), FRONT_RIGHT[0] - FRONT_LEFT[0]);

  /** Heights above the terrace and depths behind the conservatory front, in metres. */
  const CONSERVATORY = { eaves: 2.5, top: 4.15, back: -5.8 };
  const UPPER = { sill: 4.2, eaves: 5.4, back: -23.5, leftReturn: -10.5 };
  const HALL = { left: 1.9, right: 15.3, front: -7.3, back: -27.6, eaves: 5.6, ridge: 9.1 };
  const HALL_CENTRE = (HALL.left + HALL.right) / 2;

  const COLORS = {
    frame: 0xeceeea,
    frameShade: 0xc3c9c6,
    panel: 0xa9beb8,
    roofGlass: 0x737f86,
    upperRoof: 0xb4bab7,
    column: 0x4d5a5b,
    dark: 0x2b2a2c,
    black: 0x1a1c1d,
    cloth: 0xf4f3ee,
    wicker: 0xd8d2c0,
    timber: 0x8a6a45,
    tarmac: 0x55575a,
    concrete: 0x9d9788,
    skin: [0xd8a684, 0xc58f6c, 0x8d5f43, 0xe2b595],
    hair: [0x2f2219, 0x5a3d26, 0xb08a52, 0x8f8c86, 0x1c1816],
    clothes: [
      0xf1f0ec, 0x33476b, 0xc4605c, 0x23262d, 0x7a8f9e, 0xe3a9a4, 0x2f6b4a, 0xd9c06a, 0x9b2f35,
    ],
  };

  /** Texture rows of the glass atlas, as [bottom, top] in v. */
  const GLASS_ROWS = {
    dining: [0.505, 0.995],
    upstairs: [0.255, 0.495],
    side: [0.13, 0.245],
    plain: [0.03, 0.09],
  };

  const group = new THREE.Group();
  group.position.set(FRONT_LEFT[0], GROUND, FRONT_LEFT[1]);
  group.rotation.y = TURN;

  const parts = {
    painted: [],
    brick: [],
    tiles: [],
    glass: [],
    paving: [],
    piling: [],
    lettering: [],
  };

  /** Convert a map position into [x, z] in the building's own axes: x along the front, z towards the river. */
  function toLocal([x, z]) {
    const [dx, dz] = [x - FRONT_LEFT[0], z - FRONT_LEFT[1]];
    return [dx * Math.cos(TURN) - dz * Math.sin(TURN), dx * Math.sin(TURN) + dz * Math.cos(TURN)];
  }

  /** Pick a random entry from a list. */
  const pick = (list) => list[Math.floor(random() * list.length)];

  /** Add an axis-aligned painted box, given its centre. */
  const box = (w, h, d, x, y, z, color, angle = 0) =>
    parts.painted.push({ geometry: boxAt(w, h, d, x, y, z, angle), color });

  /** Add a painted square bar between two points. */
  const bar = (from, to, radius, color = COLORS.frame, sides = 4) =>
    parts.painted.push({ geometry: rodBetween(from, to, radius, sides), color });

  /**
   * Build a flat convex panel.
   * @param {number[][]} corners Corners in anticlockwise order as seen from the visible side.
   * @param {(corner: number[], index: number) => number[]} uvOf Texture position of each corner.
   */
  function panel(corners, uvOf) {
    const positions = [];
    const uvs = [];
    for (let i = 2; i < corners.length; i++) {
      for (const index of [0, i - 1, i]) {
        positions.push(...corners[index]);
        uvs.push(...uvOf(corners[index], index));
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.computeVertexNormals();
    return geometry;
  }

  /** Map four corners, given anticlockwise from bottom left, onto a rectangle of a texture. */
  const uvRectangle = (u0, u1, v0, v1) => (_, index) =>
    [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ][index];

  /** Add a glazed four-cornered panel showing part of one row of the glass atlas. */
  function glaze(corners, row, u0 = 0, u1 = 1, color = 0xffffff) {
    parts.glass.push({ geometry: panel(corners, uvRectangle(u0, u1, ...GLASS_ROWS[row])), color });
  }

  /** Paint the seen-through-glass atlas: dining room, upstairs bar, pale side windows and a plain strip for roof panes. */
  function createGlassTexture() {
    return canvasTexture(1024, 512, (context, w) => {
      const dim = context.createLinearGradient(0, 0, 0, 256);
      dim.addColorStop(0, "#3a4040");
      dim.addColorStop(0.45, "#2a2c2b");
      dim.addColorStop(0.75, "#3a2c20");
      dim.addColorStop(1, "#5b4029");
      context.fillStyle = dim;
      context.fillRect(0, 0, w, 256);
      for (let i = 0; i < 30; i++) {
        const x = random() * w;
        context.fillStyle = pick(["#5c6b66", "#4a5553", "#7d6a4c", "#1d2121"]);
        context.globalAlpha = 0.5;
        context.fillRect(x, 20 + random() * 30, 12 + random() * 34, 100 + random() * 40);
        context.globalAlpha = 1;
      }
      for (let i = 0; i < 26; i++) {
        const [x, y] = [i * 40 + random() * 18, 160 + random() * 45];
        context.fillStyle = pick(["#e9e5da", "#d9d3c5", "#f3f0e8"]);
        context.fillRect(x, y, 26, 26 + random() * 8);
        context.fillStyle = pick(["#25282c", "#7d3b36", "#4b5f78", "#c9c4ba"]);
        context.fillRect(x - 9, y - 16, 11, 30);
        context.fillStyle = "#b98563";
        context.fillRect(x - 7, y - 24, 7, 8);
      }
      for (let i = 0; i < 24; i++) {
        const [x, y] = [random() * w, 34 + random() * 60];
        const glow = context.createRadialGradient(x, y, 1, x, y, 17);
        glow.addColorStop(0, "rgba(255,226,160,0.95)");
        glow.addColorStop(0.25, "rgba(255,196,110,0.45)");
        glow.addColorStop(1, "rgba(255,180,90,0)");
        context.fillStyle = glow;
        context.fillRect(x - 17, y - 17, 34, 34);
      }
      for (const x of [118, 402, 700, 905]) {
        context.fillStyle = "#a4552f";
        context.fillRect(x - 11, 208, 22, 26);
        for (let leaf = 0; leaf < 110; leaf++) {
          context.fillStyle = pick(["#3f6a2c", "#56813a", "#2c4d22"]);
          context.fillRect(x - 24 + random() * 44, 116 + random() * 82, 7, 5);
        }
      }

      context.fillStyle = "#9c8a64";
      context.fillRect(0, 256, w, 128);
      context.fillStyle = "rgba(60,45,25,0.35)";
      for (let y = 256; y < 384; y += 7) context.fillRect(0, y, w, 1.5);
      for (let i = 0; i < 9; i++) {
        context.fillStyle = pick(["#23282a", "#2e3130", "#1b1e20"]);
        context.fillRect(i * 118 + random() * 26, 262, 58 + random() * 42, 122);
      }
      context.fillStyle = "rgba(150,180,185,0.28)";
      context.fillRect(0, 256, w, 128);

      const sky = context.createLinearGradient(0, 384, 0, 448);
      sky.addColorStop(0, "#c9d8dc");
      sky.addColorStop(0.5, "#87989a");
      sky.addColorStop(1, "#56635f");
      context.fillStyle = sky;
      context.fillRect(0, 384, w, 64);
      context.fillStyle = "#ffffff";
      context.fillRect(0, 446, w, 66);
    });
  }

  /** Paint yellow London stock brickwork covering 1.8 metres square. */
  function createBrickTexture() {
    return canvasTexture(
      256,
      256,
      (context, w, h) => {
        context.fillStyle = "#b7aa88";
        context.fillRect(0, 0, w, h);
        for (let row = 0; row < 24; row++) {
          for (let column = -1; column < 8; column++) {
            const tone = random();
            context.fillStyle = `hsl(${40 + random() * 5},${28 + tone * 12}%,${tone < 0.07 ? 48 : 59 + random() * 9}%)`;
            context.fillRect(
              column * 32 + (row % 2) * 16 + 1,
              row * (h / 24) + 1,
              30,
              h / 24 - 1.6,
            );
          }
        }
      },
      { repeat: true },
    );
  }

  /** Paint weathered brown roof tiles covering 2.4 metres square. */
  function createTileTexture() {
    return canvasTexture(
      256,
      256,
      (context, w) => {
        for (let row = 0; row < 16; row++) {
          for (let column = -1; column < 16; column++) {
            const shade = 84 + random() * 34;
            context.fillStyle = `rgb(${shade * 1.24},${shade},${shade * 0.78})`;
            context.fillRect(column * 16 + (row % 2) * 8, row * 16, 16, 16);
            context.fillStyle = "rgba(25,18,12,0.35)";
            context.fillRect(column * 16 + (row % 2) * 8, row * 16, 1, 16);
          }
          context.fillStyle = "rgba(25,18,12,0.5)";
          context.fillRect(0, row * 16 + 14, w, 2);
        }
      },
      { repeat: true },
    );
  }

  /** Regions of the lettering atlas, as [left, right, bottom, top] in texture coordinates. */
  const LETTERING = {
    board: [0, 1, 0.5, 1],
    letter: (index) => [index / 16, (index + 1) / 16, 0.375, 0.5],
    sail: [0, 0.25, 0, 0.375],
    notice: [0.3, 0.4, 0.1, 0.36],
  };
  const WALL_ALPHABET = "PRIVATENOMG";

  /** Paint every sign on one transparent sheet: the gable board, faded wall letters, the gangway's sail and a notice. */
  function createLetteringTexture() {
    return canvasTexture(2048, 1024, (context) => {
      context.fillStyle = "#f3f4f1";
      context.beginPath();
      for (const [x, y] of [
        [40, 4],
        [2008, 4],
        [2008, 40],
        [2044, 40],
        [2044, 472],
        [2008, 472],
        [2008, 508],
        [40, 508],
        [40, 472],
        [4, 472],
        [4, 40],
        [40, 40],
      ])
        context.lineTo(x, y);
      context.fill();
      context.fillStyle = "#1c2024";
      context.textBaseline = "alphabetic";
      context.textAlign = "center";
      context.font =
        "bold 272px 'Bodoni 72', Didot, 'Playfair Display', 'Times New Roman', Georgia, serif";
      context.fillText("the Wharf", 1190, 292, 1240);
      context.font =
        "bold 104px Futura, 'Century Gothic', 'Avenir Next', Arial, Helvetica, sans-serif";
      context.fillText("RESTAURANT & BAR", 1190, 430, 1240);
      context.textAlign = "left";
      context.font = "62px Arial, Helvetica, sans-serif";
      context.fillText("020 8977 6333", 84, 112, 400);

      context.textAlign = "center";
      context.font = "bold 112px Arial, Helvetica, sans-serif";
      context.fillStyle = "rgba(232,230,218,0.86)";
      [...WALL_ALPHABET].forEach((letter, index) =>
        context.fillText(letter, index * 128 + 64, 617),
      );
      context.globalCompositeOperation = "destination-out";
      for (let i = 0; i < 360; i++) {
        context.fillStyle = `rgba(0,0,0,${random() * 0.5})`;
        context.fillRect(
          random() * 1410,
          516 + random() * 124,
          1 + random() * 4,
          4 + random() * 26,
        );
      }
      context.globalCompositeOperation = "source-over";

      context.fillStyle = "#e6e8e4";
      context.fillRect(0, 640, 512, 384);
      context.strokeStyle = "#aab0b0";
      context.lineWidth = 8;
      context.strokeRect(4, 644, 504, 376);
      context.fillStyle = "#27384f";
      for (let row = 0; row < 6; row++)
        context.fillRect(180 + row * 7, 700 + row * 21, 150 - row * 14, 11);
      context.font = "bold 74px 'Bodoni 72', Didot, 'Times New Roman', Georgia, serif";
      context.fillText("the Wharf", 256, 930, 400);

      context.fillStyle = "#f2f3f2";
      context.fillRect(604, 640, 226, 300);
      context.fillStyle = "#cf7a2f";
      context.fillRect(690, 672, 54, 54);
      context.fillStyle = "#33566f";
      context.font = "bold 46px Arial, Helvetica, sans-serif";
      context.fillText("Private", 717, 800, 200);
      context.font = "34px Arial, Helvetica, sans-serif";
      context.fillText("No Mooring", 717, 856, 200);
    });
  }

  /** Add an upright rectangle carrying part of the lettering atlas, facing along the local direction given by an angle. */
  function letterPlate(width, height, x, y, z, [u0, u1, v0, v1], angle = 0) {
    const [rightX, rightZ] = [Math.cos(angle) * (width / 2), -Math.sin(angle) * (width / 2)];
    const [low, high] = [y - height / 2, y + height / 2];
    const corners = [
      [x - rightX, low, z - rightZ],
      [x + rightX, low, z + rightZ],
      [x + rightX, high, z + rightZ],
      [x - rightX, high, z - rightZ],
    ];
    parts.lettering.push({ geometry: panel(corners, uvRectangle(u0, u1, v0, v1)) });
  }

  /** Build the brick warehouse: walls, river gable, tiled roof, bargeboards, louvred roundel and sign. */
  function addHall() {
    const { left, right, front, back, eaves, ridge } = HALL;
    const bricks = (across) => (corner) => [corner[across] / 1.8, corner[1] / 1.8];
    const wall = (corners, across) =>
      parts.brick.push({ geometry: panel(corners, bricks(across)) });
    wall(
      [
        [left, -0.3, front],
        [right, -0.3, front],
        [right, eaves, front],
        [HALL_CENTRE, ridge - 0.1, front],
        [left, eaves, front],
      ],
      0,
    );
    wall(
      [
        [right, -0.3, back],
        [left, -0.3, back],
        [left, eaves, back],
        [HALL_CENTRE, ridge - 0.1, back],
        [right, eaves, back],
      ],
      0,
    );
    wall(
      [
        [left, -0.3, back],
        [left, -0.3, front],
        [left, eaves, front],
        [left, eaves, back],
      ],
      2,
    );
    wall(
      [
        [right, -0.3, front],
        [right, -0.3, back],
        [right, eaves, back],
        [right, eaves, front],
      ],
      2,
    );
    for (let z = front - 3; z > back + 1; z -= 3.4) {
      glaze(
        [
          [left - 0.03, 1, z - 0.7],
          [left - 0.03, 1, z + 0.7],
          [left - 0.03, 2.9, z + 0.7],
          [left - 0.03, 2.9, z - 0.7],
        ],
        "side",
        0,
        0.1,
      );
      glaze(
        [
          [right + 0.03, 0.3, z + 1.2],
          [right + 0.03, 0.3, z - 1.2],
          [right + 0.03, 2.4, z - 1.2],
          [right + 0.03, 2.4, z + 1.2],
        ],
        "dining",
        0.2,
        0.36,
      );
    }

    const [lipFront, lipBack, overhang] = [front + 0.55, back - 0.4, 0.55];
    const pitch = (ridge - eaves) / (HALL_CENTRE - left);
    const [lowY, slope] = [eaves - overhang * pitch, Math.hypot(1, pitch)];
    const tiled = ([x, , z]) => [z / 2.4, (Math.abs(x - HALL_CENTRE) * -slope) / 2.4];
    for (const [side, eavesX] of [
      [-1, left - overhang],
      [1, right + overhang],
    ]) {
      const [near, far] = side > 0 ? [lipFront, lipBack] : [lipBack, lipFront];
      parts.tiles.push({
        geometry: panel(
          [
            [eavesX, lowY + 0.1, near],
            [eavesX, lowY + 0.1, far],
            [HALL_CENTRE, ridge + 0.1, far],
            [HALL_CENTRE, ridge + 0.1, near],
          ],
          tiled,
        ),
      });
      for (const z of [lipFront, lipBack]) {
        for (const [drop, thickness] of [
          [0.06, 0.12],
          [0.3, 0.1],
        ])
          bar(
            [eavesX, lowY - drop, z],
            [HALL_CENTRE, ridge - drop, z],
            thickness + 0.06,
            COLORS.dark,
          );
      }
      for (let t = 0.06; t < 1; t += 0.075)
        box(
          0.12,
          0.16,
          0.1,
          lerp(eavesX, HALL_CENTRE, t),
          lerp(lowY, ridge, t) - 0.52,
          lipFront,
          COLORS.dark,
        );
    }
    bar(
      [HALL_CENTRE, ridge + 0.12, lipFront],
      [HALL_CENTRE, ridge + 0.12, lipBack],
      0.12,
      0x96714a,
      6,
    );
    box(1.6, 1.1, 2.2, HALL_CENTRE, ridge + 0.3, back + 5, COLORS.frameShade);
    box(2, 0.14, 2.6, HALL_CENTRE, ridge + 0.92, back + 5, 0x70604e);

    const roundelY = 7.72;
    parts.painted.push({
      geometry: new THREE.TorusGeometry(0.66, 0.11, 6, 28).translate(
        HALL_CENTRE,
        roundelY,
        front + 0.04,
      ),
      color: 0x94763f,
    });
    parts.painted.push({
      geometry: new THREE.CircleGeometry(0.62, 28).translate(HALL_CENTRE, roundelY, front + 0.03),
      color: COLORS.black,
    });
    for (let offset = -0.5; offset <= 0.51; offset += 0.125) {
      const louvre = new THREE.BoxGeometry(2 * Math.sqrt(0.36 - offset * offset), 0.03, 0.1)
        .rotateX(0.5)
        .translate(HALL_CENTRE, roundelY + offset, front + 0.07);
      parts.painted.push({ geometry: louvre, color: 0x4b4744 });
    }
    bar(
      [HALL_CENTRE, 7.95, lipFront + 0.18],
      [HALL_CENTRE, ridge + 0.75, lipFront + 0.18],
      0.075,
      COLORS.frame,
      6,
    );
    parts.painted.push({
      geometry: new THREE.ConeGeometry(0.12, 0.35, 6)
        .rotateX(Math.PI)
        .translate(HALL_CENTRE, 7.8, lipFront + 0.18),
      color: COLORS.frame,
    });
    letterPlate(6.6, 1.2, HALL_CENTRE, 6.42, front + 0.16, LETTERING.board);
    box(6.4, 1.1, 0.1, HALL_CENTRE, 6.42, front + 0.08, COLORS.frameShade);
  }

  /** Build the first-floor glazed strip across the front and along the car-park side, with its shallow panelled roof. */
  function addUpperStrip() {
    const { sill, eaves, back: sideBack, leftReturn } = UPPER;
    const front = CONSERVATORY.back;
    const roofY = eaves + 0.4;
    const paneBar = (from, to) => bar(from, to, 0.045);
    glaze(
      [
        [0, sill, front],
        [WIDTH, sill, front],
        [WIDTH, eaves, front],
        [0, eaves, front],
      ],
      "upstairs",
    );
    glaze(
      [
        [WIDTH, sill, front],
        [WIDTH, sill, sideBack],
        [WIDTH, eaves, sideBack],
        [WIDTH, eaves, front],
      ],
      "side",
    );
    glaze(
      [
        [0, sill, leftReturn],
        [0, sill, front],
        [0, eaves, front],
        [0, eaves, leftReturn],
      ],
      "side",
      0,
      0.3,
    );
    const roofPanel = (corners) => glaze(corners, "plain", 0, 1, COLORS.upperRoof);
    roofPanel([
      [-0.15, eaves, front + 0.2],
      [WIDTH + 0.15, eaves, front + 0.2],
      [HALL.right, roofY, HALL.front],
      [HALL.left, roofY, HALL.front],
    ]);
    roofPanel([
      [WIDTH + 0.15, eaves, front + 0.2],
      [WIDTH + 0.15, eaves, sideBack],
      [HALL.right, roofY, sideBack],
      [HALL.right, roofY, HALL.front],
    ]);
    roofPanel([
      [-0.15, eaves, leftReturn],
      [-0.15, eaves, front + 0.2],
      [HALL.left, roofY, HALL.front],
      [HALL.left, roofY, leftReturn],
    ]);

    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      paneBar(
        [lerp(-0.15, WIDTH + 0.15, t), eaves + 0.03, front + 0.2],
        [lerp(HALL.left, HALL.right, t), roofY + 0.03, HALL.front],
      );
    }
    for (let z = HALL.front - 0.6; z > sideBack; z -= 1.05)
      paneBar([WIDTH + 0.15, eaves + 0.03, z], [HALL.right, roofY + 0.03, z]);
    for (let z = HALL.front - 0.6; z > leftReturn; z -= 1.05)
      paneBar([-0.15, eaves + 0.03, z], [HALL.left, roofY + 0.03, z]);

    const sideLength = front - sideBack;
    const sideMiddle = (front + sideBack) / 2;
    for (const [y, height] of [
      [sill, 0.14],
      [eaves, 0.16],
    ]) {
      box(WIDTH + 0.2, height, 0.16, WIDTH / 2, y, front + 0.03, COLORS.frame);
      box(0.16, height, sideLength, WIDTH + 0.02, y, sideMiddle, COLORS.frame);
      box(0.16, height, front - leftReturn, 0, y, (front + leftReturn) / 2, COLORS.frame);
    }
    for (let i = 0; i <= 12; i++)
      box(
        i % 2 ? 0.07 : 0.13,
        eaves - sill,
        0.12,
        (WIDTH * i) / 12,
        (sill + eaves) / 2,
        front + 0.03,
        COLORS.frame,
      );
    for (let i = 0; i <= 14; i++)
      box(
        0.12,
        eaves - sill,
        0.09,
        WIDTH + 0.02,
        (sill + eaves) / 2,
        lerp(front, sideBack, i / 14),
        COLORS.frame,
      );
    for (let i = 1; i <= 3; i++)
      box(
        0.12,
        eaves - sill,
        0.09,
        0,
        (sill + eaves) / 2,
        lerp(front, leftReturn, i / 3),
        COLORS.frame,
      );

    box(
      WIDTH - HALL.right,
      0.2,
      sideLength,
      (WIDTH + HALL.right) / 2,
      2.72,
      sideMiddle,
      COLORS.frameShade,
    );
    box(0.12, 1.45, sideLength, WIDTH - 0.02, 3.45, sideMiddle, COLORS.panel);
    box(
      WIDTH - HALL.right,
      eaves - 2.7,
      0.12,
      (WIDTH + HALL.right) / 2,
      (eaves + 2.7) / 2,
      sideBack,
      COLORS.panel,
    );
    box(HALL.left, eaves, 0.12, HALL.left / 2, eaves / 2, leftReturn, COLORS.panel);
    box(0.12, sill, front - leftReturn, 0.02, sill / 2, (front + leftReturn) / 2, COLORS.panel);
    for (let i = 0; i <= 6; i++) {
      const z = lerp(front - 0.4, sideBack + 0.2, i / 6);
      box(0.16, 2.7, 0.16, WIDTH - 0.1, 1.35, z, COLORS.column);
      box(0.03, 1.4, 0.06, WIDTH + 0.055, 3.45, z, COLORS.frameShade);
      addBush(WIDTH - 0.55, z - 1.3, 0.38, 0x4f6b32);
    }
  }

  /** Build the big sloping glass roof, its glazed terrace front, its ends and the low annexe on the left. */
  function addConservatory() {
    const { eaves, top, back } = CONSERVATORY;
    const roofAt = (t) => [lerp(eaves, top, t), lerp(0.12, back, t)];
    const panes = 17;
    for (let i = 0; i < panes; i++) {
      const [x0, x1] = [(WIDTH * i) / panes, (WIDTH * (i + 1)) / panes];
      const shade = new THREE.Color(COLORS.roofGlass)
        .multiplyScalar(i === 1 ? 1.5 : 0.9 + random() * 0.18)
        .getHex();
      glaze(
        [
          [x0, eaves, 0.12],
          [x1, eaves, 0.12],
          [x1, top, back],
          [x0, top, back],
        ],
        "plain",
        0,
        1,
        shade,
      );
    }
    for (let i = 0; i <= panes; i++) {
      const x = (WIDTH * i) / panes;
      bar([x, eaves + 0.04, 0.14], [x, top + 0.04, back], i % panes ? 0.05 : 0.09);
    }
    const lift = Math.atan2(top - eaves, 0.12 - back);
    for (const [share, t] of [
      [0.1, 0.72],
      [0.33, 0.74],
      [0.58, 0.72],
      [0.84, 0.7],
    ]) {
      const [y, z] = roofAt(t);
      const vent = (size, rise, color) =>
        parts.painted.push({
          geometry: new THREE.BoxGeometry(size, 0.1, size)
            .rotateX(lift)
            .translate(WIDTH * share, y + rise, z),
          color,
        });
      vent(0.62, 0.07, COLORS.frame);
      vent(0.44, 0.1, 0x7d878a);
    }
    box(WIDTH + 0.2, 0.2, 0.18, WIDTH / 2, eaves - 0.06, 0.06, COLORS.frame);
    box(WIDTH + 0.1, 0.14, 0.2, WIDTH / 2, top + 0.02, back + 0.08, COLORS.frame);

    glaze(
      [
        [0, 0.05, 0],
        [WIDTH, 0.05, 0],
        [WIDTH, eaves, 0],
        [0, eaves, 0],
      ],
      "dining",
    );
    box(WIDTH, 0.12, 0.16, WIDTH / 2, 0.08, 0, COLORS.frame);
    const bays = 4;
    for (let i = 0; i <= bays * 3; i++) {
      const isPost = i % 3 === 0;
      const x = (WIDTH * i) / (bays * 3);
      box(
        isPost ? 0.28 : 0.07,
        eaves,
        isPost ? 0.2 : 0.1,
        clamp(x, 0.12, WIDTH - 0.12),
        eaves / 2,
        isPost ? 0.03 : 0.02,
        COLORS.frame,
      );
    }

    for (const [x, facing] of [
      [WIDTH, 1],
      [0, -1],
    ]) {
      const end = x + facing * 0.02;
      const [near, far] = facing > 0 ? [0, back] : [back, 0];
      const heightAt = (z) => (z === 0 ? eaves : top);
      glaze(
        [
          [end, 0.9, near],
          [end, 0.9, far],
          [end, heightAt(far), far],
          [end, heightAt(near), near],
        ],
        "side",
        0,
        0.5,
      );
      box(0.1, 0.9, -back, x, 0.45, back / 2, COLORS.panel);
      for (const y of [0.9, 1.75, eaves]) box(0.13, 0.09, -back, x, y, back / 2, COLORS.frame);
      for (let i = 0; i <= 5; i++) {
        const z = (back * i) / 5;
        const height = lerp(eaves, top, i / 5);
        box(0.13, height, i % 5 ? 0.08 : 0.2, x, height / 2, z, COLORS.frame);
      }
    }

    const annexe = { left: -1.7, front: -0.9, back: -5.2, low: 2.05, high: 2.4 };
    const annexeMiddle = (annexe.front + annexe.back) / 2;
    const annexeDepth = annexe.front - annexe.back;
    box(-annexe.left, 1.1, annexeDepth, annexe.left / 2, 0.55, annexeMiddle, COLORS.panel);
    glaze(
      [
        [annexe.left, 1.1, annexe.front],
        [0, 1.1, annexe.front],
        [0, annexe.high, annexe.front],
        [annexe.left, annexe.low, annexe.front],
      ],
      "side",
      0,
      0.15,
    );
    glaze(
      [
        [annexe.left, 1.1, annexe.back],
        [annexe.left, 1.1, annexe.front],
        [annexe.left, annexe.low, annexe.front],
        [annexe.left, annexe.low, annexe.back],
      ],
      "side",
      0,
      0.4,
    );
    glaze(
      [
        [annexe.left - 0.1, annexe.low, annexe.front + 0.1],
        [0, annexe.high, annexe.front + 0.1],
        [0, annexe.high, annexe.back],
        [annexe.left - 0.1, annexe.low, annexe.back],
      ],
      "plain",
      0,
      1,
      COLORS.upperRoof,
    );
    bar(
      [annexe.left - 0.1, annexe.low, annexe.front + 0.08],
      [0, annexe.high, annexe.front + 0.08],
      0.08,
    );
    for (const z of [annexe.front, annexe.back])
      box(0.13, annexe.low, 0.13, annexe.left, annexe.low / 2, z, COLORS.frame);
    box(-annexe.left, 0.1, 0.12, annexe.left / 2, 1.1, annexe.front, COLORS.frame);
  }

  /** Add one parasol with a square four-sided canopy. */
  function addParasol(x, z) {
    const half = 1.2;
    const [rim, peak] = [2.12, 2.72];
    const canopy = new THREE.ConeGeometry(half * Math.SQRT2, peak - rim, 4, 1, true)
      .toNonIndexed()
      .rotateY(Math.PI / 4);
    canopy.computeVertexNormals();
    parts.painted.push({ geometry: canopy.translate(x, (rim + peak) / 2, z), color: 0xf6f4ec });
    const underside = canopy.clone();
    const { array } = underside.attributes.position;
    for (let i = 0; i < array.length; i += 9)
      for (let axis = 0; axis < 3; axis++)
        [array[i + axis], array[i + 3 + axis]] = [array[i + 3 + axis], array[i + axis]];
    underside.computeVertexNormals();
    parts.painted.push({ geometry: underside.translate(0, -0.02, 0), color: 0xcfcbbf });
    for (const [w, d, dx, dz] of [
      [half * 2, 0.02, 0, half],
      [half * 2, 0.02, 0, -half],
      [0.02, half * 2, half, 0],
      [0.02, half * 2, -half, 0],
    ])
      box(w, 0.13, d, x + dx, rim - 0.05, z + dz, 0xe9e6dc);
    bar([x, 0, z], [x, peak + 0.12, z], 0.035, COLORS.timber, 6);
    parts.painted.push({
      geometry: new THREE.CylinderGeometry(0.26, 0.3, 0.1, 10).translate(x, 0.09, z),
      color: COLORS.black,
    });
  }

  /** Place upright furniture or figure parts, modelled facing +Z, at a spot on the terrace. */
  function placeFacing(models, x, z, facing) {
    for (const { geometry, color } of models)
      parts.painted.push({ geometry: geometry.rotateY(facing).translate(x, 0.05, z), color });
  }

  /** Model a pale wicker chair facing +Z. */
  function chairModel() {
    const legs = [
      [-0.19, -0.18],
      [0.19, -0.18],
      [-0.19, 0.18],
      [0.19, 0.18],
    ].map(([x, z]) => ({ geometry: boxAt(0.035, 0.44, 0.035, x, 0.22, z), color: COLORS.wicker }));
    const back = new THREE.CylinderGeometry(
      0.25,
      0.23,
      0.44,
      7,
      1,
      false,
      Math.PI * 0.62,
      Math.PI * 0.76,
    ).translate(0, 0.68, 0.02);
    const outside = { geometry: back, color: COLORS.wicker };
    return [
      ...legs,
      outside,
      { geometry: boxAt(0.44, 0.05, 0.42, 0, 0.45, 0), color: COLORS.wicker },
      { geometry: boxAt(0.42, 0.05, 0.04, 0, 0.9, -0.2), color: COLORS.wicker },
    ];
  }

  /** Model a seated diner facing +Z, leaning slightly over the table. */
  function dinerModel() {
    const [top, skin, hair, trousers] = [
      pick(COLORS.clothes),
      pick(COLORS.skin),
      pick(COLORS.hair),
      pick([0x2a3142, 0x4a4741, 0x23252a]),
    ];
    const lean = random() * 0.22;
    const torso = new THREE.CylinderGeometry(0.19, 0.15, 0.5, 7)
      .scale(1, 1, 0.68)
      .translate(0, 0.25, 0)
      .rotateX(lean)
      .translate(0, 0.48, -0.04);
    const [headY, headZ] = [1.13 - lean * 0.12, -0.04 + lean * 0.62];
    const model = [
      { geometry: torso, color: top },
      {
        geometry: new THREE.SphereGeometry(0.105, 8, 6)
          .scale(0.9, 1.15, 1)
          .translate(0, headY, headZ),
        color: skin,
      },
      {
        geometry: new THREE.SphereGeometry(0.116, 8, 4, 0, Math.PI * 2, 0, 1.6)
          .rotateX(-0.45)
          .translate(0, headY + 0.02, headZ - 0.01),
        color: hair,
      },
    ];
    for (const side of [-1, 1]) {
      model.push({
        geometry: rodBetween([side * 0.09, 0.53, 0], [side * 0.1, 0.52, 0.36], 0.075, 5),
        color: trousers,
      });
      model.push({
        geometry: rodBetween([side * 0.1, 0.52, 0.36], [side * 0.1, 0.04, 0.34], 0.055, 5),
        color: trousers,
      });
      model.push({
        geometry: rodBetween([side * 0.2, 0.92, 0.02], [side * 0.22, 0.7, 0.14], 0.05, 5),
        color: top,
      });
      model.push({
        geometry: rodBetween([side * 0.22, 0.7, 0.14], [side * 0.1, 0.79, 0.36], 0.038, 5),
        color: skin,
      });
    }
    return model;
  }

  /** Lay a round table with a white cloth, glasses and plates, then seat chairs and diners around it. */
  function addTable({ x, z, seats, turn = 0 }) {
    parts.painted.push({
      geometry: new THREE.CylinderGeometry(0.43, 0.5, 0.44, 12).translate(x, 0.58, z),
      color: COLORS.cloth,
    });
    bar([x, 0.05, z], [x, 0.4, z], 0.05, COLORS.black, 5);
    for (let i = 0; i < 4; i++) {
      const angle = turn + 0.6 + i * 1.6;
      const [px, pz] = [x + Math.cos(angle) * 0.2, z + Math.sin(angle) * 0.2];
      parts.painted.push({
        geometry: new THREE.CylinderGeometry(0.035, 0.025, 0.16, 5).translate(px, 0.88, pz),
        color: i % 2 ? 0x8b2430 : 0xc9dade,
      });
    }
    for (let seat = 0; seat < seats; seat++) {
      const angle = turn + (seat / seats) * Math.PI * 2;
      const [px, pz] = [x + Math.cos(angle) * 0.74, z + Math.sin(angle) * 0.74];
      const facing = Math.atan2(x - px, z - pz);
      placeFacing(chairModel(), px, pz, facing);
      if (random() < 0.72) placeFacing(dinerModel(), px, pz, facing);
    }
  }

  /** Add a clipped or loose bush, roughened with flecks of lighter and darker leaves. */
  function addBush(x, z, radius, color, y = radius + 0.05) {
    const geometry = new THREE.IcosahedronGeometry(radius, radius > 0.5 ? 6 : 2);
    const { array } = geometry.attributes.position;
    for (let i = 0; i < array.length; i += 3) {
      const ripple =
        1 + 0.12 * Math.sin(array[i] * 23 + array[i + 1] * 31) * Math.cos(array[i + 2] * 27 + x);
      for (let axis = 0; axis < 3; axis++) array[i + axis] *= ripple;
    }
    geometry.translate(x, y, z);
    const leaves = [0.68, 0.86, 1.04].map((shade) => ({ shade, positions: [], normals: [] }));
    for (let i = 0; i < array.length; i += 9) {
      const tuft = pick(leaves);
      tuft.positions.push(...array.subarray(i, i + 9));
      tuft.normals.push(...geometry.attributes.normal.array.subarray(i, i + 9));
    }
    for (const { shade, positions, normals } of leaves) {
      const facets = new THREE.BufferGeometry();
      facets.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      facets.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
      parts.painted.push({ geometry: facets, color: new THREE.Color(color).multiplyScalar(shade) });
    }
  }

  /** Add a dark box planter with mixed foliage and flowers. */
  function addPlanter(x, z, angle = 0) {
    box(1.0, 0.45, 0.42, x, 0.27, z, COLORS.black, angle);
    const [dx, dz] = [Math.cos(angle), -Math.sin(angle)];
    [0x6f8d45, 0x8b9c6c, 0x4e7334].forEach((color, i) =>
      addBush(x + dx * (i - 1) * 0.3, z + dz * (i - 1) * 0.3, 0.24, color, 0.6 + random() * 0.08),
    );
    for (let i = 0; i < 7; i++)
      box(
        0.07,
        0.07,
        0.07,
        x + dx * (random() - 0.5) * 0.9,
        0.84 + random() * 0.08,
        z + dz * (random() - 0.5) * 0.9 + (random() - 0.5) * 0.2,
        pick([0xe9e6dc, 0xc94f8a, 0xb5364a]),
        random(),
      );
  }

  /** Add a clipped yellow-green bush in a tapering square pot. */
  function addPottedBush(x, z) {
    const pot = new THREE.CylinderGeometry(0.47, 0.34, 0.6, 4).toNonIndexed().rotateY(Math.PI / 4);
    pot.computeVertexNormals();
    parts.painted.push({ geometry: pot.translate(x, 0.34, z), color: 0xb9bbb8 });
    addBush(x, z, 0.55, 0x9ba23a, 1.1);
  }

  /** Pave the quay, lay the car park, and set out everything on the terrace clear of the gangway's ramp. */
  function addTerrace() {
    const inMetres = ([x, , z]) => [x / 1.6, z / 1.6];
    const [cornerX, cornerZ] = toLocal(RIVER_WALL[2]);
    const [endX, endZ] = toLocal(RIVER_WALL[3]);
    const quayAt = (x) => lerp(cornerZ, endZ, (x - cornerX) / (endX - cornerX));
    const pave = (corners, color = 0xffffff) =>
      parts.paving.push({
        geometry: panel(
          corners.map(([x, z]) => [x, 0.05, z]),
          inMetres,
        ),
        color,
      });
    const pavedEnd = 45;
    pave([
      [cornerX, quayAt(cornerX)],
      [pavedEnd, quayAt(pavedEnd)],
      [pavedEnd, -0.6],
      [cornerX, -0.6],
    ]);
    const [inletEnd, inletCorner] = RIVER_WALL.map(toLocal);
    pave([inletCorner, [cornerX, cornerZ], [cornerX, -6], [inletEnd[0], -6], inletEnd]);
    parts.painted.push({
      geometry: panel(
        [
          [WIDTH, 0.04, -0.6],
          [37, 0.04, -0.6],
          [37, 0.04, -13],
          [WIDTH, 0.04, -13],
        ],
        inMetres,
      ),
      color: COLORS.tarmac,
    });
    parts.painted.push({
      geometry: panel(
        [
          [WIDTH, 0.04, -13],
          [25, 0.04, -13],
          [25, 0.04, -28],
          [WIDTH, 0.04, -28],
        ],
        inMetres,
      ),
      color: COLORS.tarmac,
    });
    parts.painted.push({
      geometry: panel(
        [
          [HALL.right, 0.04, -5.8],
          [WIDTH, 0.04, -5.8],
          [WIDTH, 0.04, -28],
          [HALL.right, 0.04, -28],
        ],
        inMetres,
      ),
      color: COLORS.concrete,
    });
    for (let x = 18.4; x < 35; x += 2.7) box(0.1, 0.02, 4.8, x, 0.055, -3.3, COLORS.frame);

    const tables = [
      ...[0.95, 3.15, 5.35, 7.55].map((x) => ({ x, z: 1.05, seats: 2 })),
      ...[2.05, 4.25, 6.45, 8.65].map((x, i) => ({
        x,
        z: 2.7,
        seats: 2,
        turn: i % 2 ? 0.35 : -0.3,
      })),
      { x: 10.75, z: 1.35, seats: 3, turn: 0.5 },
      { x: 13, z: 1.4, seats: 4, turn: 0.75 },
      { x: 11.6, z: 3.6, seats: 4, turn: 0.4 },
      { x: 14.4, z: 3.9, seats: 4, turn: 0.75 },
      { x: 16.2, z: 1.9, seats: 3, turn: 0.2 },
    ];
    tables.forEach(addTable);
    for (const [x, z] of [
      [2, 1.85],
      [4.75, 1.85],
      [7.15, 1.85],
      [9.75, 2.2],
      [14.9, 2.55],
    ])
      addParasol(x, z);
    for (const [x, z, angle] of [
      [1, 3.72, 0],
      [3.4, 3.72, 0],
      [5.6, 3.72, 0],
      [7.9, 3.72, 0],
      [10.3, 5, 0.1],
      [13, 5.1, -0.05],
      [16, 4.9, 0.1],
    ])
      addPlanter(x, z, angle);
    for (const [x, z] of [
      [-0.9, 0.5],
      [18.6, 1.6],
      [18.6, 5],
    ])
      addPottedBush(x, z);
    for (const [x, z] of [
      [-3, 2.6],
      [17.3, 5.7],
      [37, 4.7],
      [48.3, 5.3],
    ])
      parts.painted.push(...lampParts(x, z));
  }

  /** Park a car nose towards the river: a low body, a tapering glasshouse, a roof and wheels. */
  function addCar({
    x,
    z,
    paint,
    roof = paint,
    length = 4.3,
    width = 1.72,
    height = 1.42,
    isUpright = false,
  }) {
    const nose = z + length / 2;
    const tail = z - length / 2;
    const profile = (points, across) => {
      const shape = new THREE.Shape(points.map(([along, y]) => new THREE.Vector2(along, y)));
      return new THREE.ExtrudeGeometry(shape, {
        depth: across,
        bevelEnabled: true,
        bevelSize: 0.05,
        bevelThickness: 0.07,
        bevelSegments: 1,
        steps: 1,
      })
        .rotateY(-Math.PI / 2)
        .translate(x + across / 2, 0, 0);
    };
    const waist = height * 0.62;
    const screen = isUpright ? 0.95 : 1.35;
    const [glassFront, glassBack] = [nose - screen, tail + (isUpright ? 0.12 : 0.75)];
    parts.painted.push({
      geometry: profile(
        [
          [tail + 0.05, 0.3],
          [nose - 0.05, 0.3],
          [nose - 0.02, waist * 0.78],
          [glassFront, waist],
          [tail + 0.08, waist],
        ],
        width - 0.14,
      ),
      color: paint,
    });
    parts.painted.push({
      geometry: profile(
        [
          [glassBack, waist],
          [glassFront, waist],
          [glassFront - 0.55, height - 0.06],
          [glassBack + 0.4, height - 0.06],
        ],
        width - 0.34,
      ),
      color: 0x1d2529,
    });
    box(
      width - 0.36,
      0.07,
      glassFront - glassBack - 0.95,
      x,
      height + 0.01,
      (glassFront + glassBack) / 2 - 0.07,
      roof,
    );
    for (const side of [-1, 1]) {
      for (const along of [nose - 0.78, tail + 0.75]) {
        parts.painted.push({
          geometry: new THREE.CylinderGeometry(0.31, 0.31, 0.2, 12)
            .rotateZ(Math.PI / 2)
            .translate(x + side * (width / 2 - 0.08), 0.35, along),
          color: COLORS.black,
        });
        parts.painted.push({
          geometry: new THREE.CylinderGeometry(0.18, 0.18, 0.22, 8)
            .rotateZ(Math.PI / 2)
            .translate(x + side * (width / 2 - 0.08), 0.35, along),
          color: 0xa9adae,
        });
      }
      box(0.3, 0.17, 0.06, x + side * (width / 2 - 0.3), waist * 0.72, nose + 0.03, 0xf3f4ee);
    }
    box(0.52, 0.12, 0.04, x, 0.45, nose + 0.06, 0xf5f5f0);
    box(width - 0.7, 0.14, 0.03, x, waist * 0.6, nose + 0.05, COLORS.black);
  }

  /** Leave a few cars in the bays down the side. */
  function addCars() {
    const cars = [
      {
        x: 19.75,
        z: -3,
        paint: 0x1d3566,
        roof: 0xf0f0ea,
        length: 3.65,
        width: 1.62,
        height: 1.4,
        isUpright: true,
      },
      { x: 22.45, z: -3.2, paint: 0x08090b },
      { x: 25.15, z: -3.2, paint: 0x0e1115 },
      { x: 27.85, z: -3.4, paint: 0xaeb3b5 },
      { x: 33.25, z: -3.3, paint: 0xe6e7e4, length: 4.5, height: 1.65, isUpright: true },
      { x: 23.2, z: -20, paint: 0x6d1f24 },
    ];
    cars.forEach(addCar);
  }

  /** Face the river wall with rusty corrugated steel piling, its capping beam, faded lettering and sloping baulks. */
  function addRiverWall() {
    const pitch = 0.8;
    const [inner, outer] = [0.14, 0.4];
    const [top, bottom] = [-0.02, -GROUND - 1.1];
    const wave = [
      [0, inner],
      [0.3, inner],
      [0.42, outer],
      [0.68, outer],
      [0.8, inner],
    ];
    const faces = ["#938e89", "#b8b1ab", "#ffffff", "#a29b95"].map((color) => ({
      color,
      positions: [],
      uvs: [],
    }));
    const corners = RIVER_WALL.map(toLocal);
    let travelled = 0;
    for (let i = 1; i < corners.length; i++) {
      const [[ax, az], [bx, bz]] = [corners[i - 1], corners[i]];
      const full = Math.hypot(bx - ax, bz - az);
      const [dirX, dirZ] = [(bx - ax) / full, (bz - az) / full];
      const length = i === corners.length - 1 ? full - RIVER_WALL_END_TRIM : full;
      const at = (along, out) => [ax + dirX * along - dirZ * out, az + dirZ * along + dirX * out];
      for (let start = 0; start < length; start += pitch) {
        for (let step = 1; step < wave.length; step++) {
          const [[a0, outA], [a1, outB]] = [wave[step - 1], wave[step]].map(([a, out]) => [
            Math.min(start + a, length),
            out,
          ]);
          if (a1 - a0 < 1e-4) continue;
          const [[x0, z0], [x1, z1]] = [at(a0, outA), at(a1, outB)];
          const [u0, u1] = [(travelled + a0) / 9.6, (travelled + a1) / 9.6];
          const { positions, uvs } = faces[step - 1];
          positions.push(
            x0,
            bottom,
            z0,
            x1,
            bottom,
            z1,
            x1,
            top,
            z1,
            x0,
            bottom,
            z0,
            x1,
            top,
            z1,
            x0,
            top,
            z0,
          );
          uvs.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
        }
      }
      const angle = Math.atan2(-dirZ, dirX);
      const [capX, capZ] = at(length / 2, 0.08);
      box(length + (i > 1 ? 0.5 : 0.2), 0.32, 0.86, capX, 0.09, capZ, COLORS.concrete, angle);
      const [walingX, walingZ] = at(length / 2, 0.43);
      box(length, 0.16, 0.08, walingX, -0.2, walingZ, 0x54493c, angle);
      if (i === corners.length - 1) {
        dressMainWall(at, angle, pitch, outer);
      }
      travelled += length;
    }
    for (const [x, z] of corners.slice(1, -1)) box(0.6, 3.6, 0.6, x, -1.9, z, 0x40372c);
    for (const { color, positions, uvs } of faces) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      geometry.computeVertexNormals();
      parts.piling.push({ geometry, color });
    }
  }

  /** Add the painted letters, fender posts, patches, notice and baulks to the main length of river wall. */
  function dressMainWall(at, angle, pitch, outer) {
    [..."PRIVATE NO MOORING"].forEach((letter, index) => {
      if (letter === " ") return;
      const [x, z] = at((index + 2) * pitch + 0.55, outer + 0.03);
      letterPlate(0.42, 0.42, x, -0.62, z, LETTERING.letter(WALL_ALPHABET.indexOf(letter)), angle);
    });
    for (const along of [19.35, 22.55, 25.75, 28.95]) {
      const [x, z] = at(along, outer + 0.03);
      letterPlate(0.3, 0.3, x, -0.6, z, LETTERING.letter(0), angle);
    }
    for (const along of [18.4, 23.2, 28, 36, 44]) {
      const [x, z] = at(along + 0.15, 0.3);
      box(0.26, 3.2, 0.3, x, -1.9, z, 0x4a4a33, angle);
    }
    for (const [along, width] of [
      [21, 1.5],
      [31.6, 1.7],
    ]) {
      const [x, z] = at(along, outer + 0.03);
      box(width, 0.95, 0.06, x, -0.62, z, 0xb5b3a6, angle);
    }
    const [noticeX, noticeZ] = at(21, outer + 0.09);
    letterPlate(0.6, 0.78, noticeX, -0.42, noticeZ, LETTERING.notice, angle);
    for (let i = 0; i < 8; i++) {
      const along = 6.5 + i * 1.95;
      const [x, z] = at(along, 1.75);
      const baulk = new THREE.BoxGeometry(0.36, 0.36, 3.1)
        .rotateX(0.3)
        .rotateY(angle)
        .translate(x, -GROUND + 0.02, z);
      parts.painted.push({ geometry: baulk, color: i % 2 ? 0x3d4129 : 0x4a4a30 });
    }
  }

  /** Mount the white sail-like sign on the downstream parapet of the existing gangway's level span. */
  function addGangwaySail() {
    const { corner, pile, height } = world.WHARF_GANGWAY;
    const [[ax, az], [bx, bz]] = [toLocal(corner), toLocal(pile)];
    const length = Math.hypot(bx - ax, bz - az);
    const [dirX, dirZ] = [(bx - ax) / length, (bz - az) / length];
    const [outX, outZ] = [-dirZ, dirX];
    const side = outX > 0 ? 1 : -1;
    const deck = height - GROUND;
    const point = (along, out, y) => [
      lerp(ax, bx, 0.72) + dirX * along + outX * side * out,
      deck + y,
      lerp(az, bz, 0.72) + dirZ * along + outZ * side * out,
    ];
    const outline = [
      [-1.15, -0.05],
      [1.15, -0.05],
      [0.95, 2.95],
      [-1.35, 2.75],
    ];
    const faces = [
      [0.99, false],
      [0.95, true],
    ];
    for (const [out, isBack] of faces) {
      const corners = outline.map(([along, y]) => point(along, out, y));
      const isReversed = side * (isBack ? -1 : 1) > 0;
      const ordered = isReversed ? [corners[1], corners[0], corners[3], corners[2]] : corners;
      parts.lettering.push({ geometry: panel(ordered, uvRectangle(...LETTERING.sail)) });
    }
    for (const along of [-0.8, 0.8]) bar(point(along, 0.9, 0), point(along, 0.9, 2.5), 0.04);
  }

  /** Merge each kind of surface into a single mesh. */
  function addMeshes() {
    const { settingsFor } = WeirPool.surfaceEffects;
    const isConcrete = ({ color }) => color === COLORS.concrete;
    parts.concrete = parts.painted.filter(isConcrete);
    parts.painted = parts.painted.filter((part) => !isConcrete(part));
    const materials = {
      painted: { roughness: 0.72 },
      concrete: { roughness: 0.72, ...settingsFor("plain") },
      brick: { map: createBrickTexture(), roughness: 0.92, ...settingsFor("brick") },
      tiles: { map: createTileTexture(), roughness: 0.95, ...settingsFor("tiles") },
      glass: { map: createGlassTexture(), roughness: 0.22, metalness: 0.1 },
      paving: { map: createPavingTexture(random), roughness: 0.95 },
      piling: {
        map: createPilingTexture(random),
        roughness: 0.85,
        metalness: 0.1,
        ...settingsFor("piling"),
      },
      lettering: {
        map: createLetteringTexture(),
        roughness: 0.8,
        transparent: true,
        alphaTest: 0.08,
      },
    };
    for (const [name, settings] of Object.entries(materials)) {
      const mesh = new THREE.Mesh(
        mergeParts(parts[name]),
        new THREE.MeshStandardMaterial({ vertexColors: true, ...settings }),
      );
      mesh.name = `wharf-${name}`;
      mesh.castShadow = !["paving", "lettering", "piling"].includes(name);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }

  addHall();
  addUpperStrip();
  addConservatory();
  addTerrace();
  addCars();
  addRiverWall();
  addGangwaySail();
  addMeshes();
  return group;
};
