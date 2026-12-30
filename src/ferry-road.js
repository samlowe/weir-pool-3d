/* Landmarks at the river end of Ferry Road: the Boathouse, Flying Cloud Cafe, The Anglers, Quay West and the Tide End Cottage. */
/**
 * Folding timber deck chair with a striped canvas sling, facing +Z with its feet at Y = 0.
 * @param {number} [stripe] Colour alternating with natural canvas.
 * @returns {object[]} Fresh geometry and colour pairs for placement and merging.
 */
WeirPool.deckChairParts = (stripe = 0xe65b2f) => {
  const parts = [];
  const wood = 0xc4935e;
  /** Span two points in the side elevation with a rectangular slat or strip of canvas. */
  function span(x, [y, z], [endY, endZ], width, thickness, color) {
    const dy = endY - y,
      dz = endZ - z;
    const geometry = new THREE.BoxGeometry(width, thickness, Math.hypot(dy, dz))
      .rotateX(-Math.atan2(dy, dz))
      .translate(x, (y + endY) / 2, (z + endZ) / 2);
    parts.push({ geometry, color });
  }
  const top = [1.01, -0.46],
    front = [0.41, 0.38];
  for (const side of [-1, 1]) {
    span(side * 0.278, [0.018, 0.42], top, 0.032, 0.045, wood);
    span(side * 0.244, [0.02, -0.43], front, 0.032, 0.045, wood);
    span(side * 0.312, [0.095, -0.28], [0.67, -0.16], 0.025, 0.034, wood);
    parts.push({
      geometry: WeirPool.util.rodBetween(
        [side * 0.25, 0.28, 0.19],
        [side * 0.3, 0.28, 0.19],
        0.018,
        8,
      ),
      color: 0x555553,
    });
  }
  for (const [y, z] of [top, front, [0.095, -0.28]])
    parts.push({
      geometry: WeirPool.util.rodBetween([-0.31, y, z], [0.31, y, z], 0.023, 8),
      color: wood,
    });
  const sling = [top, [0.48, -0.19], [0.32, -0.05], [0.295, 0.09], front];
  for (let i = -4; i <= 4; i++)
    for (let j = 1; j < sling.length; j++)
      span(i * 0.05, sling[j - 1], sling[j], 0.05, 0.009, i % 2 ? 0xfff4dc : stripe);
  return parts;
};

/** Identify the Ferry Road row by shared party-wall corners and the last block's street corner.
 * @param {{points: number[]}} building Mapped footprint in flat X/Z pairs.
 * @returns {boolean} Whether the hand-built row replaces this ordinary building.
 */
WeirPool.isFerryCornerHouse = ({ points }) =>
  points.some(
    (x, i) =>
      i % 2 === 0 &&
      ((x === -231.5 && points[i + 1] === 52.1) ||
        (x === -243.6 && points[i + 1] === 61.8) ||
        (x === -254.6 && points[i + 1] === 72.3) ||
        (x === -266 && points[i + 1] === 82.6) ||
        (x === -272.1 && points[i + 1] === 87)),
  );

/** Build the Ferry Road landmarks and their riverside furnishings. */
WeirPool.createFerryRoad = () => {
  const { LEVELS } = WeirPool.world;
  const { mergeParts, rodBetween, canvasTexture, seededRandom, lerp, clamp } = WeirPool.util;

  const COLORS = {
    sage: 0xa9b19c,
    darkSage: 0x929b88,
    whiteBoards: 0xf8f7ee,
    slate: 0x868b8d,
    darkSlate: 0x5f6468,
    zinc: 0xb3bcbe,
    barge: 0x5f6c74,
    terracotta: 0xc4683f,
    steel: 0x7a8e99,
    white: 0xf1f1ec,
    joinery: 0xb9beaa,
    wallBrick: 0x6d5a4e,
    dampBrick: 0x41403a,
    redBrick: 0xa4664c,
    pubBrick: 0x8a6250,
    stone: 0xb9ab98,
    render: 0xeceae2,
    black: 0x1d2022,
    timber: 0x9a6b42,
    paving: 0xa39c8d,
  };
  const GARDEN = {
    blue: 0x9cc4e6,
    paleBlue: 0xb7d5ec,
    white: 0xf4f5f2,
    red: 0xd9512f,
    green: 0x3d9c66,
    bark: 0x7d664c,
    path: 0xa8917a,
    table: 0xa67c50,
    pole: 0xa9a498,
    brick: 0xb08a68,
  };
  const FLAG_COLORS = [0xd8262c, 0xf2c230, 0x7a4fa3, 0x8fbf3a, 0xe8742c, 0x3f78bd, 0xe2467a];
  const random = seededRandom(71);
  const patrons = [];
  const flags = [];
  const buckets = {
    paint: [],
    boards: [],
    brick: [],
    slate: [],
    glass: [],
    silver: [],
    cloth: [],
    leaves: [],
    signs: [],
  };

  /** Real-world size in metres of one repeat of each tiling texture. */
  const TILE_METRES = { boards: 1, brick: 1.8, slate: 2 };

  /** Project tiling texture coordinates onto flat faces, measured in metres up the slope and along the wall. */
  function projectTiles(source, metres) {
    const geometry = source.index ? source.toNonIndexed() : source;
    const { position, normal } = geometry.attributes;
    const uv = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      const [nx, ny, nz] = [
        Math.abs(normal.getX(i)),
        Math.abs(normal.getY(i)),
        Math.abs(normal.getZ(i)),
      ];
      uv[i * 2] = (nx > nz ? z : x) / metres;
      uv[i * 2 + 1] = (ny > 0.95 ? z : y / Math.sqrt(1 - ny * ny)) / metres;
    }
    geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    return geometry;
  }

  /** Build a convex solid from eight corners: four on one face, then the matching four on the opposite face. */
  function solidFromCorners(corners) {
    const faces = [
      [0, 1, 2, 3],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
    ];
    const points = corners.map((corner) => new THREE.Vector3(...corner));
    const centre = points
      .reduce((sum, point) => sum.add(point), new THREE.Vector3())
      .divideScalar(8);
    const positions = [];
    for (const face of faces) {
      const [a, b, c, d] = face.map((i) => points[i]);
      const normal = c.clone().sub(a).cross(d.clone().sub(b));
      const middle = a.clone().add(b).add(c).add(d).divideScalar(4);
      const isOutward = normal.dot(middle.sub(centre)) > 0;
      for (const point of isOutward ? [a, b, c, a, c, d] : [a, c, b, a, d, c])
        positions.push(point.x, point.y, point.z);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    return geometry;
  }

  /**
   * Create a local drawing frame seen like an elevation: +X to the viewer's right, +Y up from its origin, +Z towards the viewer.
   * @param {THREE.Matrix4} matrix Placement of the frame in the world.
   * @returns {object} Functions that add solids to the material buckets, and child to derive a turned frame.
   */
  function createFrame(matrix) {
    /** Add any geometry to a material bucket. */
    const add = (material, color, geometry) => {
      const tiled = TILE_METRES[material]
        ? projectTiles(geometry, TILE_METRES[material])
        : geometry;
      buckets[material].push({ geometry: tiled.applyMatrix4(matrix), color });
    };
    return {
      matrix,
      add,
      /** Add a box spanning ranges of X, Y and Z. */
      box: (material, color, [x0, x1], [y0, y1], [z0, z1]) =>
        add(
          material,
          color,
          new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)).translate(
            (x0 + x1) / 2,
            (y0 + y1) / 2,
            (z0 + z1) / 2,
          ),
        ),
      /** Add a rod between two points. */
      rod: (color, start, end, radius = 0.03, sides = 4, material = "paint") =>
        add(material, color, rodBetween(start, end, radius, sides)),
      /** Add a sloping slab whose upper face has the four given corners. */
      sheet: (material, color, corners, thickness = 0.14) =>
        add(
          material,
          color,
          solidFromCorners([...corners, ...corners.map(([x, y, z]) => [x, y - thickness, z])]),
        ),
      /** Extrude an outline of [x, y] points between two depths. */
      prism: (material, color, outline, [z0, z1]) => {
        const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
        add(
          material,
          color,
          new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false }).translate(
            0,
            0,
            z0,
          ),
        );
      },
      /** Mount part of the sign atlas on a rectangle facing the viewer. */
      sign: (name, x, y, z, width, height, phase = null) => {
        const [left, top, w, h] = SIGN_REGIONS[name];
        const geometry = new THREE.PlaneGeometry(
          width,
          height,
          phase === null ? 1 : 16,
          phase === null ? 1 : 4,
        ).translate(x, y, z);
        const { uv } = geometry.attributes;
        if (phase !== null)
          flags.push({
            geometry,
            matrix,
            phase,
            name,
            width,
            origin: [x - width / 2, y + height / 2, z],
          });
        for (let i = 0; i < uv.count; i++) {
          uv.setXY(
            i,
            (left + uv.getX(i) * w) / ATLAS_WIDTH,
            1 - (top + (1 - uv.getY(i)) * h) / ATLAS_HEIGHT,
          );
        }
        if (phase === null) add("signs", 0xffffff, geometry);
      },
      child: (x, y, z, angle = 0) =>
        createFrame(
          matrix.clone().multiply(new THREE.Matrix4().makeRotationY(angle).setPosition(x, y, z)),
        ),
    };
  }

  /** Create a frame standing on the ground, from its origin and the world direction of its +X axis. */
  const groundFrame = (x, z, [dirX, dirZ]) =>
    createFrame(
      new THREE.Matrix4().makeRotationY(Math.atan2(-dirZ, dirX)).setPosition(x, LEVELS.ground, z),
    );

  const RIVERWARD = [-0.8, -0.6];
  const quayside = groundFrame(-179.8, 1.6, RIVERWARD);
  const world = groundFrame(0, 0, [1, 0]);

  const ATLAS_WIDTH = 2048;
  const ATLAS_HEIGHT = 1024;
  /** Each sign's place in the atlas, as [left, top, width, height] in pixels. */
  const SIGN_REGIONS = {
    cafe: [0, 0, 2048, 250],
    boathouse: [0, 256, 1000, 300],
    anglers: [1024, 256, 1024, 130],
    studio: [1024, 392, 1024, 84],
    anglersPicture: [0, 564, 330, 456],
    tideEnd: [340, 564, 480, 250],
    tideEndPicture: [830, 564, 250, 360],
    fullers: [1090, 564, 400, 100],
    ensign: [1090, 680, 300, 180],
    pennant: [1400, 680, 260, 180],
    notice: [1500, 564, 300, 100],
    harbour: [1670, 680, 360, 240],
  };

  /** Write a centred line of text, spread to an exact width by letter spacing. */
  function spacedText(context, text, x, y, width) {
    const letters = [...text];
    const widths = letters.map((letter) => context.measureText(letter).width);
    const gap = (width - widths.reduce((sum, w) => sum + w, 0)) / (letters.length - 1);
    let left = x - width / 2;
    context.textAlign = "left";
    letters.forEach((letter, i) => {
      context.strokeText(letter, left, y);
      context.fillText(letter, left, y);
      left += widths[i] + gap;
    });
  }

  /** Paint the pub's hanging sign: two anglers and their dog beside the river and footbridge. */
  function paintAnglersPicture(context, w, h) {
    const fill = (color, ...shape) => {
      context.fillStyle = color;
      context.fillRect(...shape);
    };
    const blob = (color, x, y, rx, ry) => {
      context.fillStyle = color;
      context.beginPath();
      context.ellipse(x * w, y * h, rx * w, ry * h, 0, 0, 7);
      context.fill();
    };
    fill("#17191a", 0, 0, w, h);
    fill("#e3b13c", w * 0.04, h * 0.03, w * 0.92, h * 0.94);
    fill("#8fa9bd", w * 0.06, h * 0.045, w * 0.88, h * 0.3);
    for (const [x, r] of [
      [0.18, 0.12],
      [0.45, 0.15],
      [0.62, 0.13],
      [0.82, 0.14],
    ])
      blob("#2f5a35", x, 0.27, r, 0.1);
    fill("#4a90b8", w * 0.06, h * 0.34, w * 0.88, h * 0.25);
    fill("#a5452c", w * 0.48, h * 0.32, w * 0.34, h * 0.035);
    fill("#55564c", w * 0.06, h * 0.58, w * 0.88, h * 0.26);
    blob("#9a5a2c", 0.24, 0.45, 0.12, 0.13);
    fill("#7d7f8a", w * 0.17, h * 0.55, w * 0.15, h * 0.2);
    blob("#d6a87c", 0.27, 0.29, 0.045, 0.035);
    blob("#8b8a35", 0.25, 0.265, 0.065, 0.025);
    blob("#274d40", 0.54, 0.62, 0.15, 0.12);
    blob("#8a5a2a", 0.56, 0.49, 0.07, 0.03);
    blob("#f2eee4", 0.84, 0.72, 0.055, 0.07);
    context.strokeStyle = "#d8b545";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(w * 0.32, h * 0.42);
    context.lineTo(w * 0.58, h * 0.05);
    context.moveTo(w * 0.62, h * 0.55);
    context.lineTo(w * 0.9, h * 0.06);
    context.stroke();
    fill("#17191a", w * 0.06, h * 0.84, w * 0.88, h * 0.115);
    context.fillStyle = "#f0c65a";
    context.font = "bold 40px Futura, 'Century Gothic', Arial, sans-serif";
    context.textAlign = "center";
    context.fillText("THE ANGLERS", w / 2, h * 0.9, w * 0.8);
  }

  /** Paint a union flag. */
  function paintUnionFlag(context, w, h) {
    context.fillStyle = "#1f2f74";
    context.fillRect(0, 0, w, h);
    const line = (color, width, points) => {
      context.strokeStyle = color;
      context.lineWidth = width;
      context.beginPath();
      points.forEach(([x, y], i) => context[i % 2 ? "lineTo" : "moveTo"](x * w, y * h));
      context.stroke();
    };
    const diagonals = [
      [0, 0],
      [1, 1],
      [1, 0],
      [0, 1],
    ];
    const cross = [
      [0.5, 0],
      [0.5, 1],
      [0, 0.5],
      [1, 0.5],
    ];
    line("#f4f2ee", h * 0.2, diagonals);
    line("#c2202e", h * 0.07, diagonals);
    line("#f4f2ee", h * 0.34, cross);
    line("#c2202e", h * 0.2, cross);
  }

  /** Paint every sign and flag into one atlas. */
  function createSignAtlas() {
    const sans = "Futura, 'Century Gothic', 'Avenir Next', Arial, sans-serif";
    const painters = {
      cafe: (context, w, h) => {
        context.fillStyle = "#35b4d6";
        context.fillRect(0, 0, w, h);
        context.font = "150px Verdana, 'DejaVu Sans', Arial, sans-serif";
        context.fillStyle = "#f4f4ee";
        context.strokeStyle = "#1d3440";
        context.lineWidth = 16;
        spacedText(context, "FLYING CLOUD CAFE", w / 2, h * 0.52, w * 0.83);
      },
      boathouse: (context, w) => {
        context.fillStyle = "#466674";
        context.strokeStyle = "rgba(0,0,0,0)";
        context.font = `bold 74px ${sans}`;
        spacedText(context, "THE", w / 2, 50, 190);
        context.font = `bold 116px ${sans}`;
        spacedText(context, "BOATHOUSE", w / 2, 158, 830);
        context.fillStyle = "#647f86";
        context.font = `44px ${sans}`;
        spacedText(context, "DESIGN STUDIO, CAFE & CHANDLERS", w / 2, 262, 960);
      },
      anglers: (context, w, h) => {
        context.fillStyle = "#1c1f20";
        context.beginPath();
        for (const [x, y] of [
          [0, 14],
          [26, 14],
          [26, 0],
          [w - 26, 0],
          [w - 26, 14],
          [w, 14],
          [w, h - 14],
          [w - 26, h - 14],
          [w - 26, h],
          [26, h],
          [26, h - 14],
          [0, h - 14],
        ])
          context.lineTo(x, y);
        context.fill();
        context.fillStyle = "#efc665";
        context.strokeStyle = "#7c5a1c";
        context.lineWidth = 4;
        context.font = `bold 92px ${sans}`;
        spacedText(context, "THE ANGLERS", w / 2, h * 0.54, w * 0.74);
      },
      studio: (context, w, h) => {
        context.fillStyle = "#f7f7f2";
        context.strokeStyle = "#5d6d75";
        context.lineWidth = 5;
        context.font = `bold 74px ${sans}`;
        spacedText(context, "BOATHOUSE DESIGN STUDIO", w / 2, h * 0.55, w * 0.96);
      },
      harbour: (context, w, h) => {
        context.fillStyle = "#203967";
        context.fillRect(0, 0, w, h);
        context.fillStyle = "#f5f4ec";
        context.textAlign = "center";
        context.font = `bold 56px ${sans}`;
        context.fillText("TEDDINGTON", w / 2, 87, w - 24);
        context.fillText("HARBOUR", w / 2, 156, w - 56);
      },
      anglersPicture: paintAnglersPicture,
      tideEnd: (context, w, h) => {
        context.fillStyle = "#17191c";
        context.fillRect(0, h * 0.2, w, h * 0.8);
        context.beginPath();
        context.ellipse(w / 2, h * 0.24, w * 0.3, h * 0.22, 0, 0, 7);
        context.fill();
        context.fillStyle = "#e9d38c";
        context.textAlign = "center";
        for (const [text, y, size] of [
          ["THE", 0.22, 50],
          ["TIDE END", 0.49, 72],
          ["COTTAGE", 0.79, 72],
        ]) {
          context.font = `bold ${size}px Georgia, 'Times New Roman', serif`;
          context.fillText(text, w / 2, h * y);
        }
      },
      tideEndPicture: (context, w, h) => {
        context.fillStyle = "#15181b";
        context.fillRect(0, 0, w, h);
        context.fillStyle = "#2c4560";
        context.fillRect(14, 14, w - 28, h * 0.72);
        context.fillStyle = "#b9c3c9";
        context.fillRect(14, h * 0.18, w - 28, 26);
        context.fillStyle = "#c33a2c";
        context.fillRect(w * 0.55, h * 0.35, 46, 30);
        context.fillStyle = "#e3b13c";
        context.textAlign = "center";
        context.font = "bold 32px Georgia, serif";
        context.fillText("THE TIDE END", w / 2, h * 0.83, w * 0.86);
        context.fillText("COTTAGE", w / 2, h * 0.93, w * 0.86);
      },
      fullers: (context, w, h) => {
        context.fillStyle = "#d8b14a";
        context.fillRect(0, 0, w, h);
        context.fillStyle = "#8c1a26";
        context.fillRect(6, 6, w - 12, h - 12);
        context.fillStyle = "#f0e2b8";
        context.textAlign = "center";
        context.font = "bold 66px Georgia, serif";
        context.fillText("FULLER'S", w / 2, h * 0.54);
      },
      ensign: paintUnionFlag,
      pennant: (context, w, h) => {
        context.fillStyle = "#f3f5f4";
        context.fillRect(0, 0, w, h);
        context.fillStyle = "#3a5a8c";
        context.textAlign = "center";
        context.font = `bold 50px ${sans}`;
        context.fillText("FLYING", w / 2, h * 0.33);
        context.fillText("CLOUD", w / 2, h * 0.68);
      },
      notice: (context, w, h) => {
        context.fillStyle = "#bfe4ea";
        context.fillRect(0, 0, w, h);
        context.fillStyle = "#2f8ea6";
        context.textAlign = "center";
        context.font = `bold 42px ${sans}`;
        context.fillText("← CAFE", w / 2, h / 2);
      },
    };
    return canvasTexture(ATLAS_WIDTH, ATLAS_HEIGHT, (context) => {
      for (const [name, paint] of Object.entries(painters)) {
        const [left, top, w, h] = SIGN_REGIONS[name];
        context.save();
        context.translate(left, top);
        context.lineJoin = "round";
        context.textBaseline = "middle";
        paint(context, w, h);
        context.restore();
      }
    });
  }

  /** Paint pale lapped boards, to be tinted by each wall. */
  function createBoardTexture() {
    return canvasTexture(
      64,
      256,
      (context, w, h) => {
        const courses = 5;
        for (let course = 0; course < courses; course++) {
          const gradient = context.createLinearGradient(
            0,
            (course * h) / courses,
            0,
            ((course + 1) * h) / courses,
          );
          gradient.addColorStop(0, "#d9d9d9");
          gradient.addColorStop(0.72, "#ffffff");
          gradient.addColorStop(0.88, "#f2f2f2");
          gradient.addColorStop(0.9, "#6f6f6f");
          gradient.addColorStop(1, "#8c8c8c");
          context.fillStyle = gradient;
          context.fillRect(0, (course * h) / courses, w, h / courses + 1);
        }
      },
      { repeat: true },
    );
  }

  /** Paint offset courses of small units such as bricks or slates in varied greys. */
  function createCourseTexture(columns, rows, jointWidth, joint, [darkest, lightest]) {
    return canvasTexture(
      256,
      256,
      (context, w, h) => {
        context.fillStyle = joint;
        context.fillRect(0, 0, w, h);
        const [unitWidth, unitHeight] = [w / columns, h / rows];
        for (let row = 0; row < rows; row++) {
          for (let column = -1; column < columns; column++) {
            const shade = lerp(darkest, lightest, random());
            context.fillStyle = `rgb(${shade},${shade * 0.985},${shade * 0.97})`;
            context.fillRect(
              (column + (row % 2) / 2) * unitWidth,
              row * unitHeight,
              unitWidth - jointWidth,
              unitHeight - jointWidth,
            );
          }
        }
      },
      { repeat: true },
    );
  }

  const LEAF_TILES = { spray: 0, strands: 1, blades: 2 };

  /** Paint a spray of leaves, hanging strands and upright blades side by side for foliage cards. */
  function createLeafAtlas() {
    const size = 256;
    return canvasTexture(size * 3, size, (context) => {
      const leaf = (x, y, length, breadth, angle) => {
        const shade = 150 + random() * 100;
        context.fillStyle = `rgb(${shade},${shade},${shade * 0.86})`;
        context.beginPath();
        context.ellipse(x, y, length, breadth, angle, 0, 7);
        context.fill();
      };
      for (let i = 0; i < 420; i++) {
        const [angle, reach] = [random() * 6.28, Math.pow(random(), 0.6) * size * 0.44];
        leaf(
          size / 2 + Math.cos(angle) * reach,
          size / 2 + Math.sin(angle) * reach,
          5 + random() * 5,
          3 + random() * 2,
          random() * 6,
        );
      }
      for (let strand = 0; strand < 19; strand++) {
        const x = size * (1.08 + 0.84 * random());
        const length = size * (0.55 + random() * 0.43);
        for (let y = 5; y < length; y += 5)
          leaf(x + (random() - 0.5) * 11, y, 6 + random() * 4, 2.3, 1.57 + (random() - 0.5) * 1.1);
      }
      for (let blade = 0; blade < 46; blade++) {
        const x = size * (2.08 + 0.84 * random());
        const shade = 150 + random() * 100;
        context.strokeStyle = `rgb(${shade},${shade},${shade * 0.7})`;
        context.lineWidth = 3 + random() * 3;
        context.beginPath();
        context.moveTo(x, size);
        context.lineTo(
          clamp(x + (random() - 0.5) * 90, size * 2.03, size * 2.97),
          size * random() * 0.6,
        );
        context.stroke();
      }
    });
  }

  /** Add one leaf card in world space, lit as part of a rounded mass. */
  function addLeafCard({ x, y, z, width, height, tile, normal, color, tilt = 0, roll = 0, spin }) {
    const geometry = new THREE.PlaneGeometry(width, height);
    const { uv } = geometry.attributes;
    for (let i = 0; i < 4; i++) uv.setX(i, (tile + 0.01 + uv.getX(i) * 0.98) / 3);
    geometry.rotateZ(roll).rotateX(tilt).rotateY(spin);
    for (let i = 0; i < 4; i++) geometry.attributes.normal.setXYZ(i, ...normal);
    buckets.leaves.push({ geometry: geometry.translate(x, y, z), color });
  }

  /** Fill an ellipsoid with leaf cards, darker below and inside. */
  function addFoliage(
    x,
    y,
    z,
    radius,
    height,
    cards,
    hue = 0.25,
    { tile = LEAF_TILES.spray, lightness = 0.3, saturation = 0.42, size = 0.75 } = {},
  ) {
    for (let i = 0; i < cards; i++) {
      const up = 1 - ((i + 0.5) / cards) * 1.8;
      const angle = i * 2.39996 + random();
      const reach = 0.6 + random() * 0.4;
      const ring = Math.sqrt(1 - up * up);
      const cardSize = Math.max(radius, height * 0.6) * size * (0.8 + random() * 0.5);
      const color = new THREE.Color().setHSL(
        hue + (random() - 0.5) * 0.05,
        saturation,
        lightness * lerp(0.55, 1.25, clamp((up + 0.8) / 1.6, 0, 1)) * (0.85 + random() * 0.3),
      );
      addLeafCard({
        x: x + Math.cos(angle) * ring * radius * reach,
        y: y + (up * height * reach) / 2,
        z: z + Math.sin(angle) * ring * radius * reach,
        width: cardSize,
        height: cardSize,
        tile,
        color,
        normal: new THREE.Vector3(Math.cos(angle) * ring, up + 0.4, Math.sin(angle) * ring)
          .normalize()
          .toArray(),
        tilt: (random() - 0.5) * 1.8,
        roll: random() * 6,
        spin: random() * 6,
      });
    }
  }

  /** Stand a tussock of upright blades at a place. */
  function addBlades(x, y, z, size, color) {
    for (const spin of [0, 1.05, 2.1])
      addLeafCard({
        x,
        y: y + size / 2,
        z,
        width: size * 1.3,
        height: size,
        tile: LEAF_TILES.blades,
        color,
        normal: [0, 1, 0],
        spin: spin + x,
      });
  }

  /** Plant a broadleaved tree with a forked trunk. */
  function addTree(x, z, height, radius, hue) {
    const top = [x + 0.2, height * 0.55, z];
    world.add("paint", 0x5b4c3b, rodBetween([x, -0.1, z], top, 0.26, 7, 0.16));
    for (const angle of [0.4, 2.5, 4.6])
      world.add(
        "paint",
        0x5b4c3b,
        rodBetween(
          [x + 0.1, height * 0.35, z],
          [x + Math.cos(angle) * radius * 0.6, height * 0.72, z + Math.sin(angle) * radius * 0.6],
          0.12,
          5,
          0.05,
        ),
      );
    addFoliage(x, LEVELS.ground + height * 0.66, z, radius, height * 0.68, 110, hue, {
      size: 0.42,
    });
  }

  /** Plant the great weeping tree beside the cafe: arched limbs with curtains of leaves falling almost to the ground. */
  function addWeepingTree(x, z, height, radius) {
    const bark = 0x5f5447;
    world.add(
      "paint",
      bark,
      rodBetween([x, -0.1, z], [x + 0.3, height * 0.52, z + 0.2], 0.55, 9, 0.38),
    );
    for (let limb = 0; limb < 9; limb++) {
      const angle = limb * 0.698 + 0.2;
      const reach = radius * (0.5 + random() * 0.25);
      const at = (t, y) => [
        x + 0.2 + Math.cos(angle) * reach * t,
        y,
        z + 0.1 + Math.sin(angle) * reach * t,
      ];
      const crest = height * (0.86 + random() * 0.1);
      const joints = [
        at(0, height * 0.5),
        at(0.35, crest),
        at(0.75, crest * 0.98),
        at(1.25, height * 0.66),
      ];
      for (let i = 1; i < joints.length; i++)
        world.add(
          "paint",
          bark,
          rodBetween(joints[i - 1], joints[i], 0.27 - i * 0.06, 6, 0.21 - i * 0.06),
        );
    }
    const curtains = 300;
    for (let i = 0; i < curtains; i++) {
      const spread = Math.sqrt((i + 0.5) / curtains);
      const angle = i * 2.39996;
      const reach = radius * spread * (0.9 + 0.2 * Math.sin((angle % 6.2832) * 5));
      const top = height * (1.02 - 0.42 * spread * spread) - random() * height * 0.16;
      const drop = Math.min(top - 0.6, height * (0.16 + Math.pow(random(), 1.6) * 0.6));
      addLeafCard({
        x: x + Math.cos(angle) * reach,
        y: LEVELS.ground + top - drop / 2,
        z: z + Math.sin(angle) * reach,
        width: 1.35,
        height: drop,
        tile: LEAF_TILES.strands,
        color: new THREE.Color().setHSL(
          0.235 + random() * 0.035,
          0.42,
          lerp(0.34, 0.5, random()) * lerp(0.8, 1.1, spread),
        ),
        normal: new THREE.Vector3(Math.cos(angle), 0.75, Math.sin(angle)).normalize().toArray(),
        spin: Math.PI / 2 - angle + (random() - 0.5) * 1.1,
      });
    }
    addFoliage(x, LEVELS.ground + height * 0.9, z, radius * 0.6, height * 0.22, 46, 0.245, {
      size: 0.42,
    });
  }

  /**
   * Fit a framed, glazed window or door to a wall whose surface is at Z = 0 of the frame.
   * @param {object} options Joinery colour, panes across and up, an optional surround colour, and whether to add a sill.
   */
  function addWindow(
    frame,
    [x0, x1],
    [y0, y1],
    {
      color = COLORS.white,
      across = 2,
      up = 2,
      surround = null,
      sill = true,
      bar = 0.05,
      edge = 0.09,
    } = {},
  ) {
    frame.box("glass", 0x32414a, [x0, x1], [y0, y1], [-0.05, 0.03]);
    if (surround !== null) {
      for (const x of [x0 - 0.1, x1 + 0.1])
        frame.box("paint", surround, [x - 0.1, x + 0.1], [y0 - 0.2, y1 + 0.2], [-0.05, 0.07]);
      for (const y of [y0 - 0.1, y1 + 0.1])
        frame.box("paint", surround, [x0, x1], [y - 0.1, y + 0.1], [-0.05, 0.07]);
    }
    for (const x of [x0 + edge / 2, x1 - edge / 2])
      frame.box("paint", color, [x - edge / 2, x + edge / 2], [y0, y1], [-0.02, 0.09]);
    for (const y of [y0 + edge / 2, y1 - edge / 2])
      frame.box(
        "paint",
        color,
        [x0 + edge, x1 - edge],
        [y - edge / 2, y + edge / 2],
        [-0.02, 0.09],
      );
    for (let i = 1; i < across; i++) {
      const x = lerp(x0, x1, i / across);
      frame.box("paint", color, [x - bar / 2, x + bar / 2], [y0 + edge, y1 - edge], [0, 0.07]);
    }
    for (let i = 1; i < up; i++) {
      const y = lerp(y0, y1, i / up);
      frame.box("paint", color, [x0 + edge, x1 - edge], [y - bar / 2, y + bar / 2], [0, 0.065]);
    }
    if (sill)
      frame.box("paint", surround ?? color, [x0 - 0.1, x1 + 0.1], [y0 - 0.1, y0], [-0.05, 0.16]);
  }

  /** Run horizontal rails and posts between two [x, z] points standing at a height. */
  function addRails(
    frame,
    [ax, az],
    [bx, bz],
    y,
    { height = 1.05, rails = 5, spacing = 1.5, color = COLORS.steel, radius = 0.022 } = {},
  ) {
    for (let rail = 1; rail <= rails; rail++) {
      const level = y + (height * rail) / rails;
      frame.rod(color, [ax, level, az], [bx, level, bz], rail === rails ? radius * 1.5 : radius);
    }
    const bays = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / spacing));
    for (let bay = 0; bay <= bays; bay++) {
      const [x, z] = [lerp(ax, bx, bay / bays), lerp(az, bz, bay / bays)];
      frame.rod(color, [x, y - 0.1, z], [x, y + height, z], radius * 1.5);
    }
  }

  /** Run a fence of upright pales with two rails, for palisades and pickets. */
  function addPales(
    frame,
    [ax, az],
    [bx, bz],
    { base = 0, height, pitch, width, color, postEvery = 0 },
  ) {
    const length = Math.hypot(bx - ax, bz - az);
    const run = frame.child(ax, base, az, Math.atan2(-(bz - az), bx - ax));
    for (const level of [0.2, 0.82])
      run.box(
        "paint",
        color,
        [0, length],
        [height * level - 0.035, height * level + 0.035],
        [-0.05, 0],
      );
    for (let x = width / 2; x < length; x += pitch)
      run.box("paint", color, [x - width / 2, x + width / 2], [0.05, height], [0, 0.03]);
    if (postEvery)
      for (let x = 0; x <= length + 0.01; x += length / Math.round(length / postEvery))
        run.box("paint", color, [x - 0.05, x + 0.05], [0, height + 0.08], [-0.1, 0]);
  }

  /** String coloured pennants along a sagging line between two points. */
  function addBunting(frame, start, end, { sag = 0.5, pitch = 0.36, size = 0.26, first = 0 } = {}) {
    const span = Math.hypot(...end.map((value, i) => value - start[i]));
    const at = (t) =>
      [0, 1, 2].map(
        (axis) => lerp(start[axis], end[axis], t) - (axis === 1 ? 4 * sag * t * (1 - t) : 0),
      );
    const cord = 8;
    for (let i = 0; i < cord; i++) frame.rod(0xdedbd0, at(i / cord), at((i + 1) / cord), 0.012, 3);
    const flags = Math.floor(span / pitch);
    for (let i = 0; i < flags; i++) {
      const [left, right] = [at((i + 0.15) / flags), at((i + 0.85) / flags)];
      const flag = new THREE.BufferGeometry();
      const swing = (random() - 0.5) * 0.16;
      flag.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(
          [
            ...left,
            ...right,
            (left[0] + right[0]) / 2 + swing,
            (left[1] + right[1]) / 2 - size,
            (left[2] + right[2]) / 2 + swing,
          ],
          3,
        ),
      );
      flag.computeVertexNormals();
      frame.add("cloth", FLAG_COLORS[(i + first) % FLAG_COLORS.length], flag);
    }
  }

  /**
   * Mark where a customer sits or stands, for src/weir-pool-people.js to people.
   * @param {object} frame The frame that x, z and facing are measured in.
   * @param {number} facing Turn of the person from the frame's +Z towards its +X.
   * @param {number} index Picks the colours of their top and hair.
   * @param {{seat: string, table: object}} [at] The kind of seat and the table they sit at, for one who is not standing.
   */
  function addPatron(frame, x, z, facing, index, at = {}) {
    const coats = [0xf0efea, 0x2f4a6b, 0xa8383a, 0x3f7f86, 0x202326, 0x7d9a4a, 0xd9a24a, 0x8d6fa0];
    const hair = [0x4a3424, 0xd8d5cc, 0x20190f, 0xa67c46];
    patrons.push({
      ...at,
      at: frame.matrix
        .clone()
        .multiply(new THREE.Matrix4().makeRotationY(facing).setPosition(x, 0, z)),
      look: { top: coats[index % coats.length], hair: hair[index % hair.length] },
    });
  }

  /** Set out a round cafe table with bright chairs and some customers. */
  function addCafeTable(frame, x, z, index) {
    const table = {};
    frame.add(
      "paint",
      0xd8d5cb,
      new THREE.CylinderGeometry(0.42, 0.42, 0.04, 10).translate(x, 0.74, z),
    );
    frame.rod(0x55595c, [x, 0, z], [x, 0.74, z], 0.03);
    for (let seat = 0; seat < 3; seat++) {
      const angle = index * 1.3 + seat * 2.1;
      const [cx, cz] = [x + Math.cos(angle) * 0.72, z + Math.sin(angle) * 0.72];
      const chair = frame.child(cx, 0, cz, -angle - Math.PI / 2);
      const color = FLAG_COLORS[(index + seat) % FLAG_COLORS.length];
      chair.box("paint", color, [-0.2, 0.2], [0.4, 0.45], [-0.2, 0.2]);
      chair.box("paint", color, [-0.2, 0.2], [0.45, 0.85], [-0.22, -0.18]);
      for (const legX of [-0.18, 0.18])
        for (const legZ of [-0.18, 0.18])
          chair.box(
            "paint",
            color,
            [legX - 0.018, legX + 0.018],
            [0, 0.4],
            [legZ - 0.018, legZ + 0.018],
          );
      if ((index + seat) % 3) addPatron(chair, 0, 0, 0, index * 3 + seat, { seat: "cafe", table });
    }
  }

  /** Build the Boathouse: a sage weatherboarded river gable on a long white range, with a slate lean-to at its side. */
  function addBoathouse() {
    const house = groundFrame(-192.3, 10.5, RIVERWARD);
    const [width, front, back] = [9.3, -3.1, -27];
    const [firstFloor, eaves, ridge, middle] = [3.1, 6.2, 8.9, width / 2];
    house.prism(
      "boards",
      COLORS.sage,
      [
        [0, 0],
        [width, 0],
        [width, eaves],
        [middle, ridge],
        [0, eaves],
      ],
      [front, 0],
    );
    house.box("boards", COLORS.whiteBoards, [0.06, width - 0.06], [0, eaves], [back, front]);

    const slope = (ridge - eaves) / middle;
    const [eaveOut, lift] = [0.5, 0.16];
    const eaveY = eaves - eaveOut * slope + lift;
    const ridgeY = ridge + lift;
    const ridgeEnd = back + middle;
    for (const [edge, inner] of [
      [-eaveOut, middle],
      [width + eaveOut, middle],
    ]) {
      house.sheet("paint", COLORS.zinc, [
        [edge, eaveY + 0.05, front],
        [inner, ridgeY + 0.05, front],
        [inner, ridgeY + 0.05, 0.6],
        [edge, eaveY + 0.05, 0.6],
      ]);
      for (let z = front + 0.25; z < 0.5; z += 0.42)
        house.rod(0xd2d9da, [edge, eaveY + 0.07, z], [inner, ridgeY + 0.07, z], 0.022);
      house.sheet("slate", COLORS.slate, [
        [edge, eaveY, back - eaveOut],
        [inner, ridgeY, ridgeEnd],
        [inner, ridgeY, front],
        [edge, eaveY, front],
      ]);
      house.sheet(
        "paint",
        COLORS.barge,
        [
          [edge, eaveY + 0.09, 0.56],
          [inner, ridgeY + 0.09, 0.56],
          [inner, ridgeY + 0.09, 0.68],
          [edge, eaveY + 0.09, 0.68],
        ],
        0.42,
      );
      house.rod(
        COLORS.barge,
        [edge, eaveY - 0.12, 0.6],
        [edge, eaveY - 0.12, back - eaveOut],
        0.08,
        6,
      );
    }
    house.sheet("slate", COLORS.slate, [
      [-eaveOut, eaveY, back - eaveOut],
      [width + eaveOut, eaveY, back - eaveOut],
      [middle, ridgeY, ridgeEnd],
      [middle, ridgeY, ridgeEnd],
    ]);
    house.box(
      "paint",
      COLORS.terracotta,
      [middle - 0.15, middle + 0.15],
      [ridgeY - 0.06, ridgeY + 0.14],
      [ridgeEnd, front],
    );
    for (const z of [front - 0.1, ridgeEnd]) {
      house.add(
        "paint",
        COLORS.barge,
        new THREE.CylinderGeometry(0.1, 0.15, 0.4, 7).translate(middle, ridgeY + 0.3, z),
      );
      house.add(
        "paint",
        COLORS.barge,
        new THREE.SphereGeometry(0.15, 7, 5).translate(middle, ridgeY + 0.55, z),
      );
      house.add(
        "paint",
        COLORS.barge,
        new THREE.ConeGeometry(0.09, 0.75, 7).translate(middle, ridgeY + 1.0, z),
      );
    }

    const joinery = { color: COLORS.joinery, up: 1, edge: 0.13, bar: 0.17 };
    for (const x of [0.13, width - 0.13])
      house.box("paint", COLORS.darkSage, [x - 0.2, x + 0.2], [0, eaves - 0.1], [-0.1, 0.07]);
    addWindow(house, [0.85, 2.75], [4.4, 5.75], { ...joinery, across: 2 });
    addWindow(house, [6.0, 8.55], [4.4, 5.75], { ...joinery, across: 3 });
    house.box("glass", 0x1a2024, [3.85, 4.85], [firstFloor, 5.95], [-0.05, 0.04]);
    addWindow(house, [4.85, 5.8], [firstFloor, 5.95], { ...joinery, across: 1, sill: false });
    house.box("paint", COLORS.white, [2.9, 5.85], [5.95, 6.07], [0, 0.1]);
    addWindow(house.child(2.9, 0, 0.12, -0.12), [0, 0.98], [firstFloor + 0.03, 5.93], {
      across: 1,
      up: 1,
      edge: 0.15,
      sill: false,
    });
    house.sign("boathouse", middle, 7.32, 0.05, 4.3, 1.29);

    house.box("paint", COLORS.darkSage, [0, width], [0, firstFloor - 0.15], [-0.05, 0.03]);
    for (const [x0, x1] of [
      [0.4, 3.0],
      [3.35, 5.95],
      [6.3, 8.9],
    ]) {
      for (const [a, b] of [
        [x0, (x0 + x1) / 2 - 0.03],
        [(x0 + x1) / 2 + 0.03, x1],
      ]) {
        const leaf = house.child(0, 0, 0.05);
        addWindow(leaf, [a, b], [0.05, 2.15], { ...joinery, across: 1, sill: false, edge: 0.16 });
        addWindow(leaf, [a, b], [2.25, 2.8], { ...joinery, across: 1, sill: false });
      }
    }

    house.box("paint", COLORS.steel, [-0.1, width + 2], [firstFloor - 0.2, firstFloor], [0, 1.35]);
    const railing = { spacing: 1.3 };
    addRails(house, [-0.05, 1.3], [width + 1.95, 1.3], firstFloor, railing);
    addRails(house, [-0.05, 0.1], [-0.05, 1.3], firstFloor, railing);
    for (const x of [0.1, 3.15, 6.15, 9.15, 11.1])
      house.rod(COLORS.steel, [x, 0, 1.25], [x, firstFloor - 0.15, 1.25], 0.05, 6);
    addBunting(house, [0.6, firstFloor + 1.1, 1.36], [width - 0.4, firstFloor + 1.1, 1.36], {
      sag: 0.12,
      pitch: 0.42,
    });
    for (const [x, color] of [
      [0.9, 0xc9cfd0],
      [1.8, 0xb8584a],
      [5.4, 0xc03a3a],
      [6.4, 0x4b5358],
      [7.8, 0x4b5358],
    ]) {
      house.box(
        "paint",
        color,
        [x - 0.22, x + 0.22],
        [firstFloor + 0.42, firstFloor + 0.47],
        [0.45, 0.9],
      );
      house.box(
        "paint",
        color,
        [x - 0.22, x + 0.22],
        [firstFloor + 0.5, firstFloor + 0.88],
        [0.4, 0.44],
      );
    }

    const side = house.child(0, 0, 0, -Math.PI / 2);
    addWindow(side, [-2.4, -0.9], [4.4, 5.75], { ...joinery, across: 2 });
    side.box(
      "paint",
      COLORS.darkSage,
      [front - 0.25, front + 0.15],
      [firstFloor, eaves],
      [-0.05, 0.12],
    );
    const bays = 6;
    const bay = (front - back - 0.6) / bays;
    for (let i = 0; i <= bays; i++) {
      const x = back + 0.3 + i * bay;
      if (i < bays)
        side.box(
          "paint",
          COLORS.darkSage,
          [x - 0.11, x + 0.11],
          [3.75, eaves - 0.1],
          [-0.08, 0.06],
        );
      if (i < bays)
        addWindow(side.child(0, 0, -0.06), [x + bay / 2 - 0.45, x + bay / 2 + 0.45], [4.3, 5.85], {
          ...joinery,
          color: COLORS.joinery,
          across: 2,
          up: 2,
          bar: 0.05,
          edge: 0.09,
        });
    }
    side.box("paint", 0x9fa19a, [back, front], [3.6, 3.75], [-0.05, 0.14]);
    side.rod(0x3c4347, [front - 7.3, 3.7, 0.1], [front - 7.3, eaves - 0.1, 0.1], 0.05, 5);

    const [low, high] = [1.85, 3.62];
    const leanWidth = 3.45;
    house.prism(
      "boards",
      COLORS.whiteBoards,
      [
        [-leanWidth, 0],
        [0.1, 0],
        [0.1, high - 0.12],
        [-leanWidth, low - 0.05],
      ],
      [back, front],
    );
    const roofAt = (x) => lerp(high, low, -x / leanWidth);
    house.sheet("slate", COLORS.slate, [
      [-leanWidth - 0.4, roofAt(-leanWidth - 0.4), back - 0.3],
      [0, high, back - 0.3],
      [0, high, front + 0.45],
      [-leanWidth - 0.4, roofAt(-leanWidth - 0.4), front + 0.45],
    ]);
    house.sheet(
      "paint",
      COLORS.darkSage,
      [
        [-leanWidth - 0.42, roofAt(-leanWidth - 0.42) + 0.02, front + 0.42],
        [0, high + 0.02, front + 0.42],
        [0, high + 0.02, front + 0.52],
        [-leanWidth - 0.42, roofAt(-leanWidth - 0.42) + 0.02, front + 0.52],
      ],
      0.28,
    );
    for (const z of [-6.2, -9.2, -12.2]) {
      for (const [material, color, inset, rise] of [
        ["paint", 0x4b5256, 0, 0.09],
        ["glass", 0x6b7d86, 0.09, 0.11],
      ]) {
        const [x0, x1] = [-2.6 + inset, -1.15 - inset];
        house.sheet(
          material,
          color,
          [
            [x0, roofAt(x0) + rise, z - 0.35 + inset],
            [x1, roofAt(x1) + rise, z - 0.35 + inset],
            [x1, roofAt(x1) + rise, z + 0.35 - inset],
            [x0, roofAt(x0) + rise, z + 0.35 - inset],
          ],
          0.1,
        );
      }
    }

    const wingEnd = 12.7;
    house.box("boards", COLORS.whiteBoards, [width - 0.1, wingEnd], [0, 4.9], [back, -3.5]);
    house.sheet("slate", COLORS.slate, [
      [width - 0.1, 5.75, back],
      [wingEnd + 0.3, 4.85, back],
      [wingEnd + 0.3, 4.85, -3.2],
      [width - 0.1, 5.75, -3.2],
    ]);
    addWindow(house.child(0, 0, -3.5), [9.7, 12.2], [0.05, 2.4], {
      across: 4,
      up: 1,
      sill: false,
      bar: 0.14,
    });
    const farSide = house.child(wingEnd, 0, 0, Math.PI / 2);
    for (const x of [6, 11, 16, 21])
      addWindow(farSide, [x, x + 1.1], [1.1, 2.6], { across: 2, up: 2 });
    const rear = house.child(width, 0, back, Math.PI);
    for (const x of [1.5, 4.1, 6.7])
      for (const y of [0.9, 4.2]) addWindow(rear, [x, x + 1.1], [y, y + 1.5], { across: 2, up: 2 });
  }

  /** Build the brick river wall with its cafe banner, and the masts that carry the sail and bunting. */
  function addQuayWall() {
    const [start, end] = [1.45, 17.5];
    quayside.box("brick", COLORS.wallBrick, [start, end], [-1.4, 1.25], [-0.36, 0.36]);
    quayside.box("brick", COLORS.dampBrick, [start, 10.7], [-3.9, -1.4], [-0.36, 0.38]);
    quayside.box("brick", 0x57493f, [start, end], [1.25, 1.36], [-0.4, 0.4]);
    quayside.box("brick", COLORS.wallBrick, [end - 0.5, end], [-0.2, 1.36], [-4, -0.36]);
    quayside.sign("cafe", 6.05, 0.62, 0.42, 8.5, 1.04);
    addRails(quayside, [start + 0.3, 0], [end, 0], 1.36, { height: 0.42, rails: 2, spacing: 2.2 });

    quayside.box("paint", COLORS.steel, [1.98, 2.2], [0, 4.45], [-0.75, -0.55]);
    quayside.box("paint", COLORS.steel, [15.9, 16.15], [0, 3.6], [-0.75, -0.5]);
    quayside.rod(0xd9dcdb, [16.6, 0, -0.7], [16.6, 6.3, -0.7], 0.035, 5);
    quayside.sign("pennant", 17.15, 5.7, -0.7, 1.05, 0.75, 3.2);
    for (const [target, first] of [
      [[4.7, 4.1, -13.4], 0],
      [[12.5, 4.1, -13.4], 3],
      [[15.9, 2.9, -0.5], 5],
    ]) {
      addBunting(quayside, [2.1, 4.35, -0.65], target, {
        sag: first === 5 ? 1.15 : 0.7,
        first,
        size: first === 5 ? 0.24 : 0.3,
      });
    }
  }

  /** Stretch the white triangular sail over the terrace, dipping between its three corners. */
  function addSailCanopy() {
    const corners = [
      [5.9, 3.75, -4.6],
      [18, 5.1, -8.2],
      [15.8, 2.75, -0.65],
    ].map((corner) => new THREE.Vector3(...corner));
    const centroid = corners
      .reduce((sum, corner) => sum.add(corner), new THREE.Vector3())
      .divideScalar(3);
    const at = (a, b) => {
      const c = 1 - a - b;
      const edgePull = [
        [a, b, c],
        [b, c, a],
        [c, a, b],
      ].reduce((sum, [p, q, rest]) => sum + 4 * p * q * Math.max(0, 1 - 4 * rest), 0);
      const point = new THREE.Vector3()
        .addScaledVector(corners[0], a)
        .addScaledVector(corners[1], b)
        .addScaledVector(corners[2], c);
      point.lerp(centroid, edgePull * 0.17);
      point.y -= 27 * a * b * c * 0.45;
      return point;
    };
    const steps = 12;
    const positions = [];
    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < steps - i; j++) {
        const cell = [
          at(i / steps, j / steps),
          at((i + 1) / steps, j / steps),
          at(i / steps, (j + 1) / steps),
          at((i + 1) / steps, (j + 1) / steps),
        ];
        const triangles = i + j < steps - 1 ? [0, 1, 2, 1, 3, 2] : [0, 1, 2];
        for (const vertex of triangles) positions.push(...cell[vertex].toArray());
      }
      const t = i / steps;
      const next = (i + 1) / steps;
      for (const edge of [(s) => at(s, 1 - s), (s) => at(0, s), (s) => at(s, 0)])
        quayside.rod(0x7fb0cc, edge(t).toArray(), edge(next).toArray(), 0.055, 4);
    }
    const sail = new THREE.BufferGeometry();
    sail.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    sail.computeVertexNormals();
    quayside.add("cloth", 0xffffff, sail);
    const [left, , right] = corners;
    quayside.rod(0xcfd3d2, [2.1, 4.35, -0.65], left.toArray(), 0.02);
    quayside.rod(0xcfd3d2, [16, 3.2, -0.65], right.toArray(), 0.02);
    quayside.rod(COLORS.steel, [18, 0, -8.2], [18, 5.2, -8.2], 0.07, 6);
  }

  /** Build the Flying Cloud itself, a polished riveted trailer serving through a side hatch. */
  function addCaravan() {
    const trailer = quayside.child(4.5, 0, -6.1, Math.PI / 2 - 0.08);
    trailer.add(
      "silver",
      0xe3e7ea,
      new THREE.CapsuleGeometry(1.08, 3.1, 7, 18)
        .rotateZ(Math.PI / 2)
        .scale(1, 1.12, 1)
        .translate(0, 1.6, 0),
    );
    trailer.box("paint", 0x6d747a, [-2, 2], [0.42, 0.62], [-0.85, 0.85]);
    for (const x of [-1.2, -0.55, 0.1, 0.75, 1.4])
      trailer.add(
        "silver",
        0xb4babf,
        new THREE.TorusGeometry(1.085, 0.014, 4, 22)
          .rotateY(Math.PI / 2)
          .scale(1, 1.12, 1)
          .translate(x, 1.6, 0),
      );
    for (const z of [-0.9, 0.9])
      trailer.add(
        "paint",
        0x1b1c1e,
        new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12)
          .rotateX(Math.PI / 2)
          .translate(0.2, 0.36, z),
      );
    for (const z of [-1.08, 1.08])
      trailer.box("glass", 0x2f3b42, [-0.5, 1], [1.55, 2.05], [z - 0.03, z + 0.03]);
    for (const end of [-1, 1]) {
      trailer.box("paint", 0x8f979c, [end * 2.4, end * 2.64], [1.52, 2.13], [-0.56, 0.56]);
      for (const z of [-0.27, 0.27])
        trailer.box(
          "glass",
          0x2f3b42,
          [end * 2.45, end * 2.66],
          [1.58, 2.07],
          [z - 0.24, z + 0.24],
        );
      for (const z of [-0.6, 0.6])
        trailer.box("paint", 0xb0261e, [end * 2.3, end * 2.46], [1.05, 1.2], [z - 0.07, z + 0.07]);
    }
  }

  /** Lay out the terrace: paving, tables under the sail, a long planter, an upturned canoe and a trellis. */
  function addTerrace() {
    quayside.box("paint", COLORS.paving, [2.3, 17.1], [-0.2, 0.06], [-13.2, -0.36]);
    [
      [7.2, -2.1],
      [9.4, -2.6],
      [11.6, -1.9],
      [13.7, -2.6],
      [15.6, -2],
      [8.3, -4.7],
      [10.8, -4.6],
      [13, -4.8],
      [15.2, -4.6],
      [7.3, -9.3],
      [12.4, -9.6],
    ].forEach(([x, z], i) => addCafeTable(quayside, x, z, i));
    addPatron(quayside, 5.4, -1.8, Math.PI / 2, 0);
    addPatron(quayside, 6.6, -6.6, Math.PI / 2 - 0.6, 3);
    quayside.box("paint", COLORS.timber, [8.6, 15.4], [0.45, 1.05], [-7.4, -6.6]);
    for (const x of [8.9, 12, 15.1])
      quayside.box("paint", 0x5b4c3b, [x - 0.08, x + 0.08], [0, 0.45], [-7.3, -6.7]);
    const toWorld = (x, z) => [-179.8 - 0.8 * x + 0.6 * z, 1.6 - 0.6 * x - 0.8 * z];
    for (let x = 8.9; x < 15.3; x += 0.55) {
      const [px, pz] = toWorld(x, -7);
      addBlades(
        px,
        LEVELS.ground + 0.98,
        pz,
        0.5 + random() * 0.2,
        new THREE.Color().setHSL(0.24 + random() * 0.04, 0.5, 0.33),
      );
    }
    quayside.add(
      "paint",
      0x3a4144,
      new THREE.SphereGeometry(1, 12, 6, 0, 6.3, 0, 1.57)
        .scale(2.2, 0.55, 0.45)
        .translate(14.4, 0.95, -8.6),
    );
    for (let x = 12.6; x <= 17.6; x += 0.28)
      quayside.box("paint", 0x6d6154, [x - 0.02, x + 0.02], [0, 2.3], [-10.02, -9.98]);
    for (let y = 0.3; y < 2.4; y += 0.33)
      quayside.box("paint", 0x6d6154, [12.6, 17.6], [y - 0.02, y + 0.02], [-9.98, -9.95]);
    addPales(quayside, [17.4, -4], [17.6, -10], {
      height: 1.9,
      pitch: 0.16,
      width: 0.035,
      color: 0x3a3a38,
      postEvery: 2,
    });

    addPales(quayside, [2.25, -8.6], [2.25, -0.4], {
      height: 2.6,
      pitch: 0.125,
      width: 0.08,
      color: COLORS.steel,
      postEvery: 2.7,
    });
    const outside = quayside.child(2.25, 0, -4.5, -Math.PI / 2);
    outside.sign("notice", 1.2, 2.05, 0.08, 1.4, 0.55);
    const gate = quayside.child(0.9, 0, -9.6);
    for (const x of [-1.5, 1.35])
      gate.box("paint", COLORS.steel, [x, x + 0.15], [0, 2.55], [-0.08, 0.08]);
    gate.box("paint", COLORS.steel, [-1.5, 1.5], [2.35, 2.6], [-0.1, 0.1]);
    gate.sign("studio", 0, 2.8, 0.03, 3, 0.27);
    addPales(gate, [-1.3, 0], [1.3, 0], { height: 2.2, pitch: 0.17, width: 0.05, color: 0x5d6d75 });
    addPales(gate, [-3.2, -0.6], [-1.5, 0], {
      height: 2.1,
      pitch: 0.17,
      width: 0.05,
      color: 0x9aa7ab,
    });
  }

  /** Build the white truss gangway: a level landing through a locked gate, then a ramp down to the pontoon. */
  function addGangway() {
    const gangway = groundFrame(-181.9, 3.3, [0.585, -0.811]);
    const { length, levelTo } = WeirPool.world.BOATHOUSE_GANGWAY;
    const floorAt = (x) => lerp(0.1, -2.02, clamp((x - levelTo) / (length - levelTo), 0, 1));
    for (const [from, to, panels] of [
      [1.6, levelTo, 9],
      [levelTo, length, 5],
    ]) {
      gangway.sheet(
        "paint",
        0x8d8577,
        [
          [from, floorAt(from), -0.72],
          [to, floorAt(to), -0.72],
          [to, floorAt(to), 0.72],
          [from, floorAt(from), 0.72],
        ],
        0.09,
      );
      for (const z of [-0.78, 0.78]) {
        for (const [rise, radius] of [
          [-0.08, 0.06],
          [0.3, 0.018],
          [0.55, 0.018],
          [0.8, 0.018],
          [1.08, 0.05],
        ])
          gangway.rod(
            COLORS.white,
            [from, floorAt(from) + rise, z],
            [to, floorAt(to) + rise, z],
            radius,
            5,
          );
        for (let i = 0; i < panels; i++) {
          const [a, b] = [lerp(from, to, i / panels), lerp(from, to, (i + 1) / panels)];
          const mid = (a + b) / 2;
          gangway.rod(COLORS.white, [a, floorAt(a), z], [mid, floorAt(mid) + 1.08, z], 0.035);
          gangway.rod(COLORS.white, [mid, floorAt(mid) + 1.08, z], [b, floorAt(b), z], 0.035);
          gangway.rod(COLORS.white, [a, floorAt(a), z], [a, floorAt(a) + 1.08, z], 0.03);
          gangway.rod(
            COLORS.white,
            [mid, floorAt(mid) - 0.05, z],
            [mid, floorAt(mid) - 0.32, z * 0.8],
            0.03,
          );
        }
        gangway.rod(COLORS.white, [to, floorAt(to) - 0.1, z], [to, floorAt(to) + 1.12, z], 0.055);
      }
    }
    const gate = gangway.child(3.1, 0.1, 0, Math.PI / 2);
    for (const x of [-0.82, 0.74])
      gate.box("paint", COLORS.white, [x, x + 0.09], [0, 2.3], [-0.05, 0.05]);
    gate.box("paint", COLORS.white, [-0.82, 0.83], [2.2, 2.32], [-0.05, 0.05]);
    addPales(gate, [-0.7, 0], [0.72, 0], {
      height: 2.12,
      pitch: 0.13,
      width: 0.03,
      color: COLORS.black,
    });
    gate.box("paint", COLORS.white, [-0.3, 0.25], [1.4, 1.65], [0.04, 0.06]);
    gangway.rod(0xdfe3e3, [16.6, -2.1, -2.6], [16.6, 2.7, -2.6], 0.03, 5);
    gangway.child(16.6, 0, -2.6, 1.65).sign("ensign", 0.62, 2.2, 0, 1.2, 0.72, 0.65);
  }

  /** Dress the public corner of the quay with a bench, a bin and evergreen shrubs. */
  function addQuayCorner() {
    for (const [x, z, radius] of [
      [-178.4, 4, 0.8],
      [-177.7, 5.5, 1.1],
      [-177.4, 7.1, 1.2],
      [-176.2, 7.5, 1],
      [-190.6, -9.2, 1.2],
      [-191.6, -8, 1.1],
      [-189.7, -7.4, 0.9],
    ])
      addFoliage(x, LEVELS.ground + 0.65, z, radius, 1.7, 26, 0.24, { lightness: 0.29 });
    world.add(
      "paint",
      COLORS.black,
      new THREE.CylinderGeometry(0.28, 0.25, 1.05, 10).translate(-176.3, 0.53, 5.1),
    );
    world.add(
      "paint",
      COLORS.black,
      new THREE.SphereGeometry(0.3, 10, 4, 0, 6.3, 0, 1.57)
        .scale(1, 0.6, 1)
        .translate(-176.3, 1.05, 5.1),
    );
    const bench = groundFrame(-175.6, 6.2, RIVERWARD);
    for (const [y, z] of [
      [0.45, 0.2],
      [0.45, 0],
      [0.7, -0.18],
      [0.9, -0.2],
    ])
      bench.box("paint", 0x8d7a5e, [-0.9, 0.9], [y - 0.03, y + 0.05], [z - 0.08, z + 0.06]);
    for (const x of [-0.8, 0.8])
      bench.box("paint", 0x8d7a5e, [x - 0.04, x + 0.04], [0, 0.95], [-0.2, -0.12]);
    addWeepingTree(-203.8, -6.5, 10.2, 6);
  }

  /** Set a timber picnic table with attached benches, its long side along the frame's X axis, seating customers alternately on each side. */
  function addPicnicTable(frame, x, z, customers, { length = 1.9, angle = 0 } = {}) {
    const table = frame.child(x, 0, z, angle);
    const half = length / 2;
    table.box("paint", GARDEN.table, [-half, half], [0.7, 0.76], [-0.38, 0.38]);
    for (const side of [-0.72, 0.72])
      table.box("paint", GARDEN.table, [-half, half], [0.41, 0.46], [side - 0.13, side + 0.13]);
    const trestles = Math.max(2, Math.round(length / 1.6));
    for (let trestle = 0; trestle < trestles; trestle++) {
      const end = lerp(0.25 - half, half - 0.25, trestle / (trestles - 1));
      for (const lean of [-1, 1])
        table.rod(0x7b6346, [end, 0, lean * 0.62], [end, 0.72, lean * 0.2], 0.045);
      table.box("paint", 0x7b6346, [end - 0.04, end + 0.04], [0.32, 0.41], [-0.8, 0.8]);
    }
    table.add(
      "paint",
      COLORS.terracotta,
      new THREE.CylinderGeometry(0.07, 0.05, 0.11, 6).translate(0, 0.81, 0),
    );
    const party = {};
    for (let i = 0; i < customers; i++)
      addPatron(
        table,
        0.5 - half + ((i * 0.9) % (length - 0.8)),
        i % 2 ? -0.74 : 0.74,
        i % 2 ? 0 : Math.PI,
        Math.floor(random() * 8),
        { seat: "bench", table: party },
      );
  }

  /** Raise a parasol with a shallow valance. */
  function addParasol(frame, x, z, color, radius = 1.45) {
    frame.rod(0xe6e2d6, [x, 0, z], [x, 2.75, z], 0.035, 5);
    frame.add(
      "cloth",
      color,
      new THREE.ConeGeometry(radius, 0.62, 8, 1, true).translate(x, 2.52, z),
    );
    frame.add(
      "cloth",
      color,
      new THREE.CylinderGeometry(radius, radius, 0.2, 8, 1, true).translate(x, 2.11, z),
    );
  }

  /** Raise a square pop-up gazebo with a pyramid top. */
  function addGazebo(frame, x, z, color, half = 1.5) {
    for (const dx of [-half, half])
      for (const dz of [-half, half])
        frame.rod(0xe4e6e6, [x + dx, 0, z + dz], [x + dx, 2.2, z + dz], 0.035);
    const reach = half * Math.SQRT2;
    frame.add(
      "cloth",
      color,
      new THREE.ConeGeometry(reach, 1.15, 4, 1, true).rotateY(Math.PI / 4).translate(x, 2.9, z),
    );
    frame.add(
      "cloth",
      color,
      new THREE.CylinderGeometry(reach, reach, 0.32, 4, 1, true)
        .rotateY(Math.PI / 4)
        .translate(x, 2.17, z),
    );
  }

  /** Build a brick chimney stack with clay pots. */
  function addChimney(frame, x, y, z, height, width = 0.8, color = COLORS.pubBrick) {
    frame.box(
      "brick",
      color,
      [x - width / 2, x + width / 2],
      [y, y + height],
      [z - 0.45, z + 0.45],
    );
    frame.box(
      "brick",
      color,
      [x - width / 2 - 0.09, x + width / 2 + 0.09],
      [y + height, y + height + 0.18],
      [z - 0.54, z + 0.54],
    );
    for (const offset of [-0.22, 0.22])
      frame.add(
        "paint",
        COLORS.terracotta,
        new THREE.CylinderGeometry(0.1, 0.13, 0.4, 7).translate(x, y + height + 0.36, z + offset),
      );
  }

  /** Build The Anglers: white parapeted ranges round a taller brick house, with a glazed garden room towards the river. */
  function addAnglers() {
    const pub = groundFrame(-154.7, 68.7, [-0.874, -0.487]);
    const parapet = 6.7;
    const sash = { color: COLORS.black, across: 3, up: 4, surround: COLORS.white };
    const range = ([x0, x1], [z0, z1], top = parapet) => {
      pub.box("paint", COLORS.render, [x0, x1], [0, top], [z0, z1]);
      pub.box(
        "paint",
        COLORS.stone,
        [x0 - 0.08, x1 + 0.08],
        [top, top + 0.14],
        [z0 - 0.08, z1 + 0.08],
      );
      pub.box("paint", 0x33383a, [x0 - 0.03, x1 + 0.03], [0, 0.55], [z0 - 0.03, z1 + 0.03]);
    };
    range([8.6, 13.6], [-24.4, -7.6]);
    range([0, 13.7], [-24.5, -16.5]);
    range([0, 4.4], [-42, -24.5]);

    const [houseTop, ridgeTop] = [8.6, 10.9];
    pub.box("brick", COLORS.pubBrick, [0.6, 8.7], [0, houseTop], [-16.6, -8]);
    for (const x of [0.6, 8.35]) {
      const gable = pub.child(x, 0, 0, Math.PI / 2);
      gable.prism(
        "brick",
        COLORS.pubBrick,
        [
          [8, houseTop],
          [16.6, houseTop],
          [12.3, ridgeTop],
        ],
        [0, 0.35],
      );
      addChimney(pub, x + 0.2, houseTop, -10.4, 2.9, 1.1);
      addChimney(pub, x + 0.2, houseTop, -14.4, 2.5, 0.9);
    }
    for (const [eaveZ, sideways] of [
      [-7.6, 1],
      [-17, -1],
    ])
      pub.sheet("slate", COLORS.darkSlate, [
        [0.45, houseTop - 0.1, eaveZ],
        [8.85, houseTop - 0.1, eaveZ],
        [8.85, ridgeTop + 0.1, -12.3 + sideways * 0.02],
        [0.45, ridgeTop + 0.1, -12.3 + sideways * 0.02],
      ]);

    const gardenFront = pub.child(0, 0, -8);
    for (const x of [1.3, 3.9, 6.5]) {
      gardenFront.box("paint", 0xb0573a, [x - 0.1, x + 1.3], [5.35, 5.62], [-0.02, 0.05]);
      addWindow(gardenFront, [x, x + 1.2], [3.6, 5.35], { across: 3, up: 4 });
      addWindow(gardenFront, [x, x + 1.2], [6.75, 8.1], { across: 3, up: 3 });
    }
    gardenFront.sign("anglers", 4.65, 6.15, 0.1, 6.9, 0.88);
    gardenFront.sign("fullers", 8, 7.7, 0.1, 1.1, 0.28);
    addWindow(pub.child(0, 0, -7.6), [10.2, 11.5], [4, 5.7], { ...sash, color: COLORS.white });

    const westWall = pub.child(13.6, 0, 0, Math.PI / 2);
    for (const x of [8.8, 12.3])
      for (const y of [0.9, 4]) addWindow(westWall, [x, x + 1.3], [y, y + 1.7], sash);
    for (const x of [16.9, 20.8])
      addWindow(westWall.child(0, 0, 0.1), [x, x + 1.3], [4, 5.7], sash);
    westWall.rod(COLORS.black, [11.2, 0, 0.1], [11.2, parapet - 0.3, 0.1], 0.06, 5);
    const eastWall = pub.child(0, 0, 0, -Math.PI / 2);
    for (const x of [-22.8, -19.4, -28, -32, -36, -40])
      for (const y of [0.9, 4]) addWindow(eastWall, [x, x + 1.2], [y, y + 1.7], sash);

    const street = pub.child(13.7, 0, -24.5, Math.PI);
    street.sign("anglers", 5, 6.05, 0.1, 6.6, 0.84);
    [0.9, 3.5, 6.1, 8.3].forEach((x, i) => {
      addWindow(street, [x, x + 1.2], [3.5, 5.2], sash);
      if (i !== 1) addWindow(street, [x, x + 1.2], [0.75, 2.4], sash);
    });
    street.box("paint", 0x33413f, [3.5, 4.8], [0.05, 2.4], [-0.02, 0.08]);
    street.sheet(
      "paint",
      0x596064,
      [
        [2.9, 2.75, 1.2],
        [5.4, 2.75, 1.2],
        [4.9, 3.35, 0],
        [3.4, 3.35, 0],
      ],
      0.16,
    );
    for (const [x, y] of [
      [1.5, 3.35],
      [4.1, 3.35],
      [6.7, 3.35],
      [8.9, 3.35],
      [0.2, 2.6],
      [5.8, 2.6],
      [7.8, 2.6],
    ]) {
      const spot = new THREE.Vector3(x, y, 0.35).applyMatrix4(street.matrix);
      addFoliage(spot.x, spot.y, spot.z, 0.5, 0.7, 9, 0.27, { size: 0.9 });
      street.add(
        "paint",
        0xc0286a,
        new THREE.IcosahedronGeometry(0.2, 0).scale(1.8, 1, 1).translate(x, y - 0.05, 0.4),
      );
    }
    const wing = pub.child(4.4, 0, 0, Math.PI / 2);
    for (const x of [26.5, 29.5, 32.5, 35.5, 38.6]) addWindow(wing, [x, x + 1.2], [3.9, 5.6], sash);
    for (const x of [26.5, 35.5]) addWindow(wing, [x, x + 1.2], [0.8, 2.4], sash);
    const wingEnd = pub.child(4.4, 0, -42, Math.PI);
    for (const x of [0.6, 2.7]) addWindow(wingEnd, [x, x + 1.1], [3.9, 5.6], sash);
    wingEnd.sign("fullers", 2.2, 6.1, 0.1, 1.3, 0.33);
    addChimney(pub, 2, parapet, -38, 1.4, 1.2, COLORS.render);
    addChimney(pub, 2, parapet, -29, 1, 0.8);
    pub.box("glass", 0x39464c, [13.7, 17.8], [0, 3], [-22, -16]);
    pub.box("paint", COLORS.black, [13.6, 18], [3, 3.3], [-22.2, -15.8]);

    pub.box("glass", 0x28343a, [0.2, 12.3], [0.75, 2.7], [-7.8, -0.4]);
    pub.box("paint", COLORS.black, [0.1, 12.4], [0, 0.75], [-7.8, -0.3]);
    pub.sheet(
      "paint",
      0x9aa3a5,
      [
        [-0.2, 2.75, 0.5],
        [12.7, 2.75, 0.5],
        [12.7, 3.5, -7.9],
        [-0.2, 3.5, -7.9],
      ],
      0.16,
    );
    for (let x = 0.2; x <= 12.4; x += 1.22) {
      pub.box("paint", COLORS.black, [x - 0.06, x + 0.06], [0, 2.75], [-0.42, -0.28]);
      pub.rod(0xc6cccc, [x, 2.78, 0.5], [x, 3.53, -7.9], 0.03);
    }
    pub.box("paint", 0x7e6d58, [0, 12.6], [-0.1, 0.22], [-0.4, 3]);
    addRails(pub, [0, 2.95], [5, 2.95], 0.2, {
      color: 0x6c5a46,
      height: 0.95,
      rails: 4,
      spacing: 1.6,
      radius: 0.035,
    });
    addRails(pub, [7.4, 2.95], [12.6, 2.95], 0.2, {
      color: 0x6c5a46,
      height: 0.95,
      rails: 4,
      spacing: 1.6,
      radius: 0.035,
    });
    addBeerGarden(pub);
  }

  /** Stretch a rectangular canopy between four poles, sagging towards the middle, over a long table. */
  function addStretchedCanopy(frame, x, z, angle, { width = 4.4, depth = 3.1 } = {}) {
    const canopy = frame.child(x, 0, z, angle);
    const cells = 4;
    const at = (i, j) => {
      const [a, b] = [(i / cells) * 2 - 1, (j / cells) * 2 - 1];
      const pull = 1 - 0.09 * (1 - a * a) - 0.09 * (1 - b * b);
      return [
        (a * width * pull) / 2,
        2.55 + 0.32 * a * b - 0.3 * (1 - a * a) * (1 - b * b),
        (b * depth * pull) / 2,
      ];
    };
    for (const isBorder of [true, false]) {
      const positions = [];
      for (let i = 0; i < cells; i++) {
        for (let j = 0; j < cells; j++) {
          if (isBorder !== (j === 0 || j === cells - 1)) continue;
          positions.push(
            ...at(i, j),
            ...at(i + 1, j + 1),
            ...at(i + 1, j),
            ...at(i, j),
            ...at(i, j + 1),
            ...at(i + 1, j + 1),
          );
        }
      }
      const sheet = new THREE.BufferGeometry();
      sheet.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      sheet.computeVertexNormals();
      canopy.add("cloth", isBorder ? GARDEN.blue : GARDEN.paleBlue, sheet);
    }
    for (const i of [0, cells]) {
      for (const j of [0, cells]) {
        const [cornerX, cornerY, cornerZ] = at(i, j);
        canopy.rod(
          GARDEN.pole,
          [cornerX * 1.05, 0, cornerZ * 1.05],
          [cornerX, cornerY + 0.1, cornerZ],
          0.045,
          5,
        );
      }
    }
    addPicnicTable(canopy, 0, 0, 3, { length: 3.4 });
  }

  /** Stand a parasol with its canopy tied down. */
  function addClosedParasol(frame, x, z) {
    frame.rod(0xe6e2d6, [x, 0, z], [x, 2.9, z], 0.035, 5);
    frame.add(
      "cloth",
      GARDEN.blue,
      new THREE.ConeGeometry(0.3, 1.7, 7, 1, true).translate(x, 2.05, z),
    );
  }

  /** Unfold a deckchair with a striped canvas seat, facing along +Z. */
  function addDeckchair(frame, x, z, angle) {
    const chair = frame.child(x, 0, z, angle);
    for (const side of [-0.33, 0.33]) {
      chair.rod(0xc9a877, [side, 0.02, 0.55], [side, 1.08, -0.62], 0.025);
      chair.rod(0xc9a877, [side, 0.02, -0.55], [side, 0.52, 0.52], 0.025);
    }
    const stripes = 7;
    const profile = [
      [0.5, 0.5],
      [0.3, 0.02],
      [0.68, -0.32],
      [1.06, -0.62],
    ];
    for (let stripe = 0; stripe < stripes; stripe++) {
      const [x0, x1] = [lerp(-0.3, 0.3, stripe / stripes), lerp(-0.3, 0.3, (stripe + 1) / stripes)];
      const positions = [];
      for (let i = 1; i < profile.length; i++) {
        const [[y0, z0], [y1, z1]] = [profile[i - 1], profile[i]];
        positions.push(x0, y0, z0, x1, y0, z0, x1, y1, z1, x0, y0, z0, x1, y1, z1, x0, y1, z1);
      }
      const strip = new THREE.BufferGeometry();
      strip.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      strip.computeVertexNormals();
      chair.add("cloth", stripe % 2 ? GARDEN.white : 0x4d7fae, strip);
    }
  }

  /** Build a low brick wall topped with black railings between square, capped piers at each given [x, z] point. */
  function addRailedWall(frame, points) {
    for (const [x, z] of points) {
      frame.box("brick", GARDEN.brick, [x - 0.24, x + 0.24], [-0.1, 1.2], [z - 0.24, z + 0.24]);
      frame.box("paint", COLORS.stone, [x - 0.3, x + 0.3], [1.2, 1.29], [z - 0.3, z + 0.3]);
    }
    for (let i = 1; i < points.length; i++) {
      const [[ax, az], [bx, bz]] = [points[i - 1], points[i]];
      const length = Math.hypot(bx - ax, bz - az);
      const run = frame.child(ax, 0, az, Math.atan2(-(bz - az), bx - ax));
      run.box("brick", GARDEN.brick, [0.2, length - 0.2], [-0.1, 0.5], [-0.12, 0.12]);
      run.box("paint", COLORS.stone, [0.2, length - 0.2], [0.5, 0.56], [-0.16, 0.16]);
      run.box("paint", COLORS.black, [0.2, length - 0.2], [1, 1.05], [-0.025, 0.025]);
      for (let x = 0.4; x < length - 0.25; x += 0.26)
        run.box("paint", COLORS.black, [x - 0.012, x + 0.012], [0.56, 1], [-0.012, 0.012]);
    }
  }

  /** Raise the big white marquee over the tables nearest the road, its sheets dipping between the poles and its sides open. */
  function addMarquee(frame, [x0, x1], [z0, z1]) {
    const [eaves, ridge, dip, bays] = [2.5, 3.9, 0.16, 4];
    const middle = (z0 + z1) / 2;
    /** Add a white cloth surface from a flat list of triangle corners. */
    const addSheet = (positions) => {
      const sheet = new THREE.BufferGeometry();
      sheet.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      sheet.computeVertexNormals();
      frame.add("cloth", GARDEN.white, sheet);
    };
    for (let half = 0; half < bays * 2; half++) {
      const [left, right] = [lerp(x0, x1, half / bays / 2), lerp(x0, x1, (half + 1) / bays / 2)];
      const [dipLeft, dipRight] = half % 2 ? [dip, 0] : [0, dip];
      for (const [eaveZ, a, dipA, b, dipB] of [
        [z1, left, dipLeft, right, dipRight],
        [z0, right, dipRight, left, dipLeft],
      ]) {
        const [eaveA, eaveB, ridgeA, ridgeB] = [
          [a, eaves - dipA, eaveZ],
          [b, eaves - dipB, eaveZ],
          [a, ridge - dipA, middle],
          [b, ridge - dipB, middle],
        ];
        addSheet([...eaveA, ...eaveB, ...ridgeB, ...eaveA, ...ridgeB, ...ridgeA]);
      }
    }
    for (const z of [z0, z1])
      frame.box(
        "cloth",
        GARDEN.white,
        [x0, x1],
        [eaves - 0.42, eaves - 0.08],
        [z - 0.015, z + 0.015],
      );
    for (const x of [x0, x1]) addSheet([x, eaves, z0, x, eaves, z1, x, ridge, middle]);
    for (let bay = 0; bay <= bays; bay++) {
      const x = lerp(x0, x1, bay / bays);
      for (const z of [z0, middle, z1])
        frame.rod(GARDEN.pole, [x, 0, z], [x, z === middle ? ridge : eaves, z], 0.045, 5);
    }
  }

  /** Set out the main terrace: ranks of long tables on bark, each shaded by a pair of parasols, with tall lamp poles between. */
  function addParasolTerrace(pub) {
    pub.box("paint", GARDEN.bark, [-4.4, 15.5], [-0.2, 0.05], [-0.3, 30.2]);
    pub.box("paint", COLORS.paving, [15.5, 31.6], [-0.2, 0.05], [1, 13]);
    for (const corners of [
      [
        [15.5, 13],
        [31.6, 13],
        [30, 22.4],
        [15.5, 22.4],
      ],
      [
        [15.5, 22.4],
        [30.2, 22.4],
        [28.6, 28],
        [15.5, 30.2],
      ],
    ])
      pub.sheet(
        "paint",
        GARDEN.bark,
        corners.map(([x, z]) => [x, 0.05, z]),
        0.25,
      );
    const route = [
      [17.4, 30.2, 1.5],
      [16.7, 20, 0.95],
      [16.5, 1.5, 0.95],
    ];
    for (let i = 1; i < route.length; i++) {
      const [[ax, az, halfA], [bx, bz, halfB]] = [route[i - 1], route[i]];
      pub.sheet(
        "paint",
        GARDEN.path,
        [
          [ax - halfA, 0.075, az],
          [ax + halfA, 0.075, az],
          [bx + halfB, 0.075, bz],
          [bx - halfB, 0.075, bz],
        ],
        0.1,
      );
    }

    const customers = [4, 0, 5, 2, 0, 3, 4];
    const squareCanopies = { 4: GARDEN.red, 9: GARDEN.green };
    const ranks = [
      { z: 26.4, columns: 7 },
      { z: 21.3, columns: 7 },
      { z: 15.6, columns: 3 },
    ];
    let count = 0;
    for (const { z, columns } of ranks) {
      for (let column = 0; column < columns; column++) {
        const x = -2.2 + column * 2.7;
        addPicnicTable(pub, x, z, customers[(count * 3) % 7], { length: 4.4, angle: Math.PI / 2 });
        for (const along of [-1.28, 1.28]) {
          const [px, pz] = [x + (random() - 0.5) * 0.3, z + along + (random() - 0.5) * 0.3];
          if (squareCanopies[count] && along < 0)
            addGazebo(pub, px, pz, squareCanopies[count], 1.25);
          else
            addParasol(
              pub,
              px,
              pz,
              (count + (along > 0 ? 1 : 0)) % 3 === 1 ? GARDEN.white : GARDEN.blue,
              1.32,
            );
        }
        count++;
      }
    }
    for (const z of [18.5, 23.85, 28.9])
      for (const x of [-0.85, 4.55, 9.95]) pub.rod(GARDEN.pole, [x, 0, z], [x, 4.7, z], 0.06, 6);

    const smallTables = [
      [-6.4, 9.6],
      [-9.4, 7.8],
      [-3, 7.8],
      [-6.2, 6.2],
      [-9.6, 4.2],
      [-3.2, 3.8],
      [-6.6, 2.4],
      [0.6, 10.2],
      [3.4, 9.6],
      [0.4, 6.4],
      [3.2, 5.8],
      [9, 5.6],
      [12, 5.6],
      [23.8, 15.4],
      [26.7, 15.2],
      [29.4, 14.8],
      [26.4, 18.6],
      [29, 18],
      [19.3, 16.8],
      [19.2, 22.4],
    ];
    smallTables.forEach(([x, z], i) => {
      addPicnicTable(pub, x, z, [2, 0, 3, 1, 0, 2][i % 6]);
      addParasol(pub, x, z + 0.02, i % 3 === 2 ? GARDEN.white : GARDEN.blue);
    });
    for (const z of [5.6, 9.8])
      for (const x of [22.9, 25.5, 28.1, 30.3]) addPicnicTable(pub, x, z, x > 26 ? 2 : 0);
    addMarquee(pub, [21.4, 31.6], [2.4, 11.8]);

    pub.box("paint", 0x6d5138, [-4.8, -4.68], [0, 1.9], [19.4, 24.6]);
    for (const y of [0.75, 1.15, 1.55])
      pub.box("paint", 0xe0793a, [-4.7, -4.64], [y - 0.07, y + 0.07], [19.6, 24.4]);
  }

  /** Lay out the lawn beside the footbridge, with stretched canopies and deckchairs behind a low wall, and the railed entrance by the ramp. */
  function addBridgeLawn(pub) {
    addRailedWall(pub, [
      [-4.2, 30.4],
      [-0.8, 30.4],
      [2.6, 30.4],
      [6, 30.4],
      [9.2, 30.4],
    ]);
    addRailedWall(pub, [
      [11, 30.4],
      [15.3, 30.4],
    ]);
    addStretchedCanopy(pub, -0.4, 36.6, 0.25);
    addStretchedCanopy(pub, 4.9, 36, -0.15);
    addStretchedCanopy(pub, 2.6, 32.6, 0.08);
    addClosedParasol(pub, -0.9, 33);
    for (const [x, z, angle] of [
      [8.1, 32, 0.6],
      [8.4, 34.3, 0.2],
      [9.9, 32.9, -0.3],
      [14.4, 32.4, 0.5],
      [16.3, 32.3, -0.2],
    ])
      addDeckchair(pub, x, z, angle);
    for (const [x, z] of [
      [9.1, 32],
      [15.3, 32.7],
    ]) {
      pub.add(
        "paint",
        0x4d8fc4,
        new THREE.CylinderGeometry(0.3, 0.3, 0.04, 9).translate(x, 0.45, z),
      );
      pub.rod(GARDEN.pole, [x, 0, z], [x, 0.45, z], 0.03);
    }

    addRailedWall(pub, [
      [30.8, 20.8],
      [30.5, 24.2],
    ]);
    addRailedWall(pub, [
      [28.9, 27.4],
      [25.9, 29.3],
      [22.6, 30.6],
      [19.4, 30.4],
    ]);
    for (const [x, z, color] of [
      [22.2, 28.2, GARDEN.blue],
      [24.9, 26.8, GARDEN.white],
      [20, 26.4, GARDEN.blue],
      [22.6, 24.4, GARDEN.blue],
    ])
      addParasol(pub, x, z, color, 1.35);
    addCafeTable(pub, 22.2, 28.2, 2);
    addCafeTable(pub, 20, 26.4, 5);
  }

  /** Fence off the playground, with its climbing frame, slide and spring rocker. */
  function addPlayground(pub) {
    pub.box("paint", 0x62744a, [6.4, 14.6], [0, 0.08], [8.4, 18.6]);
    const picket = { height: 0.95, pitch: 0.2, width: 0.1, color: COLORS.black, postEvery: 2 };
    for (const [from, to] of [
      [
        [6.4, 8.4],
        [14.6, 8.4],
      ],
      [
        [6.4, 18.6],
        [14.6, 18.6],
      ],
      [
        [6.4, 18.6],
        [6.4, 8.4],
      ],
      [
        [14.6, 18.6],
        [14.6, 8.4],
      ],
    ])
      addPales(pub, from, to, picket);
    for (const [x, z] of [
      [8, 13],
      [9.8, 13],
      [8, 15],
      [9.8, 15],
      [11.6, 13],
      [11.6, 15],
    ])
      pub.box("paint", 0x55402f, [x - 0.07, x + 0.07], [0, 3], [z - 0.07, z + 0.07]);
    pub.box("paint", 0x6d5138, [7.9, 11.7], [1.35, 1.48], [12.9, 15.1]);
    for (const [x0, x1] of [
      [7.9, 9.9],
      [10.3, 11.7],
    ])
      pub.box("paint", 0x6d5138, [x0, x1], [1.9, 2.6], [15.05, 15.12]);
    pub.sheet(
      "paint",
      0x2f6fb0,
      [
        [11.7, 1.45, 13.6],
        [14, 0.3, 13.6],
        [14, 0.3, 14.3],
        [11.7, 1.45, 14.3],
      ],
      0.06,
    );
    pub.box("paint", 0xf2c42c, [8.6, 9.6], [0.45, 0.95], [10, 10.3]);
    pub.rod(0xf2c42c, [9.1, 0, 10.15], [9.1, 0.5, 10.15], 0.12, 7);
  }

  /** Plant the big trees standing among the tables, the shrubs beneath them and the hedge along the road. */
  function addGardenPlanting(pub) {
    const place = (x, z) => new THREE.Vector3(x, 0, z).applyMatrix4(pub.matrix);
    for (const [x, z, height, radius, hue] of [
      [21.4, 20.6, 16, 4.6, 0.19],
      [23.4, 19, 14.5, 4, 0.2],
      [19.2, 12.6, 12, 3, 0.22],
      [-6.6, 26.6, 14, 4.2, 0.27],
      [-7.6, 19, 15, 4.4, 0.26],
      [-9.2, 13.4, 13.5, 3.9, 0.25],
      [-11.6, 24, 13, 4, 0.24],
    ]) {
      const spot = place(x, z);
      addTree(spot.x, spot.z, height, radius, hue);
    }
    for (const [x, z, radius] of [
      [20.5, 20.2, 0.7],
      [22.6, 20.2, 0.9],
      [-6.6, 22.6, 1.1],
      [-7, 29, 1.2],
      [-6.4, 15.6, 1.2],
      [-9.6, 27.6, 1.3],
    ]) {
      const spot = place(x, z);
      addFoliage(spot.x, LEVELS.ground + 0.5, spot.z, radius, 1.4, 20, 0.26, { lightness: 0.27 });
    }
    for (let z = 7; z < 20; z += 1.35) {
      const spot = place(35.3 - (z - 6) * 0.41, z);
      addFoliage(spot.x, LEVELS.ground + 1, spot.z, 1, 2.3, 24, 0.25, { lightness: 0.28 });
    }
  }

  /** Furnish the pub's riverside garden, and hang its sign at the roadside. */
  function addBeerGarden(pub) {
    addParasolTerrace(pub);
    addBridgeLawn(pub);
    addPlayground(pub);
    addGardenPlanting(pub);

    for (const [x, z] of [
      [-164.2, 53.5],
      [-167.6, 46],
    ]) {
      world.rod(0x7a684e, [x, 0, z], [x, 1.7, z], 0.09, 6);
      for (let i = 0; i < 12; i++) {
        const [angle, lean] = [i * 2.4, 0.35 + (i % 4) * 0.3];
        world.rod(
          0x71904a,
          [x, 1.65, z],
          [
            x + Math.cos(angle) * Math.sin(lean),
            1.65 + Math.cos(lean),
            z + Math.sin(angle) * Math.sin(lean),
          ],
          0.03,
          3,
        );
      }
    }
    addTree(-183, 53.5, 10, 3.4, 0.25);
    addTree(-187, 61, 8.5, 2.8, 0.22);
    for (const [x, z] of [
      [-172, 60],
      [-175, 57],
      [-180, 52],
    ])
      addFoliage(x, LEVELS.ground + 0.8, z, 1.4, 2.2, 26, 0.26, { lightness: 0.27 });

    const [roadsideX, roadsideZ] = [-184, 45.5];
    addPales(world, [roadsideX, roadsideZ], [-171.5, 35.5], {
      height: 1.45,
      pitch: 0.17,
      width: 0.03,
      color: COLORS.black,
      postEvery: 3,
    });
    world.box(
      "brick",
      COLORS.pubBrick,
      [roadsideX - 0.25, roadsideX + 0.25],
      [0, 1.6],
      [roadsideZ - 0.25, roadsideZ + 0.25],
    );
    const post = groundFrame(-166.6, 34.6, [-0.93, -0.36]);
    post.box("paint", 0xdcdcd4, [1.05, 1.23], [0, 4.6], [-0.09, 0.09]);
    post.box("paint", 0xdcdcd4, [-0.75, 1.23], [4, 4.16], [-0.07, 0.07]);
    for (const board of [post.child(0, 0, 0.045), post.child(0, 0, -0.045, Math.PI)]) {
      board.sign("anglersPicture", 0, 2.95, 0.02, 1.35, 1.87);
      board.sign("fullers", 0, 4.4, 0.02, 1.35, 0.34);
    }
    post.box("paint", COLORS.black, [-0.7, 0.7], [2, 3.9], [-0.04, 0.04]);
    post.box("paint", COLORS.black, [-0.7, 0.7], [4.2, 4.6], [-0.04, 0.04]);
    post.add(
      "paint",
      0xd6a63a,
      new THREE.OctahedronGeometry(0.17).scale(1.5, 1.2, 0.6).translate(0, 4.78, 0),
    );
  }

  /** Build one block of stepped-back brick flats, with raking party walls dividing the terraces. */
  function addTerracedFlats(flats, [x0, x1], front, back, bays) {
    const [storeyHeight, step, storeys] = [3.05, 1.75, 3];
    const faceAt = (storey) => front - storey * step;
    const bay = (x1 - x0) / bays;
    for (let storey = 0; storey < storeys; storey++) {
      const base = storey * storeyHeight;
      const face = faceAt(storey);
      flats.box("brick", COLORS.redBrick, [x0, x1], [base, base + storeyHeight], [back, face]);
      const isGround = storey === 0;
      if (!isGround) {
        flats.box(
          "brick",
          COLORS.redBrick,
          [x0, x1],
          [base - 0.35, base + 0.95],
          [face + step - 0.1, face + step + 0.14],
        );
        flats.box(
          "paint",
          COLORS.stone,
          [x0, x1],
          [base + 0.95, base + 1.02],
          [face + step - 0.14, face + step + 0.18],
        );
      }
      for (let i = 0; i < bays; i++) {
        const left = x0 + i * bay + 0.55;
        const [low, high] = isGround ? [0.1, 2.35] : [base + 0.15, base + 2.35];
        addWindow(flats.child(0, 0, face), [left, left + bay - 1.1], [low, high], {
          across: 3,
          up: 1,
          bar: 0.1,
          sill: false,
        });
        if (!isGround && (i + storey) % 2) {
          const spot = new THREE.Vector3(left + 0.8, base + 1.15, face + step).applyMatrix4(
            flats.matrix,
          );
          addFoliage(spot.x, spot.y, spot.z, 0.55, 0.5, 7, 0.25);
        }
      }
    }
    const top = storeys * storeyHeight;
    const roofFace = faceAt(storeys - 1);
    flats.box(
      "brick",
      COLORS.redBrick,
      [x0, x1],
      [top - 0.05, top + 1],
      [roofFace - 0.25, roofFace + 0.02],
    );
    addRails(flats, [x0, roofFace - 0.1], [x1, roofFace - 0.1], top + 1, {
      height: 0.35,
      rails: 2,
      spacing: 2.4,
      color: COLORS.white,
    });
    flats.box("brick", COLORS.redBrick, [x0, x1], [top - 0.05, top + 2.5], [back, roofFace - 3.6]);
    flats.sheet(
      "glass",
      0x5b6c75,
      [
        [x0 + 1, top + 0.9, roofFace - 2],
        [x1 - 1, top + 0.9, roofFace - 2],
        [x1 - 1, top + 2.9, roofFace - 4.4],
        [x0 + 1, top + 2.9, roofFace - 4.4],
      ],
      0.3,
    );
    for (let x = x0 + 1; x <= x1 - 0.9; x += (x1 - x0 - 2) / (bays * 3))
      flats.rod(COLORS.barge, [x, top + 0.94, roofFace - 2], [x, top + 2.94, roofFace - 4.4], 0.05);
    for (let i = 0; i <= bays; i++) {
      const x = clamp(x0 + i * bay, x0 + 0.17, x1 - 0.17);
      const wall = flats.child(x, 0, 0, -Math.PI / 2);
      const outline = [
        [front + 1.2, 0],
        [front + 1.2, 0.5],
        [roofFace, top + 1.05],
        [roofFace - 0.5, top + 1.05],
        [roofFace - 0.5, 0],
      ];
      wall.prism("brick", COLORS.redBrick, outline.slice().reverse(), [-0.18, 0.18]);
      wall.sheet(
        "paint",
        0xc2a590,
        [
          [front + 1.25, 0.56, -0.2],
          [roofFace, top + 1.12, -0.2],
          [roofFace, top + 1.12, 0.2],
          [front + 1.25, 0.56, 0.2],
        ],
        0.08,
      );
    }
  }

  /** Build Quay West Court, two ziggurat blocks above a mown riverside lawn. */
  function addQuayWest() {
    const flats = groundFrame(-207.9, 0.2, RIVERWARD);
    addTerracedFlats(flats, [0, 15.6], 0, -21.4, 4);
    addTerracedFlats(flats, [18.9, 38.5], -3.2, -24.4, 5);
    flats.box("brick", 0x94593f, [15.5, 19], [0, 11.2], [-22, -5.8]);
    addWindow(flats.child(0, 0, -5.8), [16.4, 18.1], [0.4, 10.4], { across: 2, up: 7 });
    const flank = flats.child(0, 0, 0, -Math.PI / 2);
    for (const y of [1, 4.05, 7.1])
      for (const x of [-9, -13.5, -18])
        addWindow(flank, [x, x + 1.1], [y, y + 1.4], { across: 2, up: 1 });
    const rear = flats.child(38.5, 0, -24.4, Math.PI);
    for (const y of [1, 4.05, 7.1])
      for (let x = 1.5; x < 18; x += 3.9)
        addWindow(rear, [x, x + 1.8], [y, y + 1.3], { across: 2, up: 1 });
    const nearRear = flats.child(15.6, 0, -21.4, Math.PI);
    for (const y of [1, 4.05, 7.1])
      for (let x = 1.2; x < 14; x += 3.9)
        addWindow(nearRear, [x, x + 1.8], [y, y + 1.3], { across: 2, up: 1 });
    for (let x = 1.9; x < 38; x += 2.1) {
      if (x > 15 && x < 19) continue;
      const spot = new THREE.Vector3(x, 0.4, x > 17 ? -1.5 : 1.7).applyMatrix4(flats.matrix);
      addFoliage(spot.x, spot.y, spot.z, 0.75, 0.9 + random() * 0.7, 9, 0.2 + random() * 0.1);
    }
  }

  /** Build a plain pitched-roof cottage front and back, with its ridge along the street. */
  function addCottage(
    street,
    [x0, x1],
    depth,
    eaves,
    { wall, trim = COLORS.white, roof = COLORS.darkSlate, hasPorch = false, hasUpperWindow = true },
  ) {
    const rise = depth * 0.27;
    street.box("paint", wall, [x0, x1], [0, eaves], [-depth, 0]);
    for (const x of [x0, x1 - 0.2])
      street.child(x, 0, 0, Math.PI / 2).prism(
        "paint",
        wall,
        [
          [0, eaves],
          [depth, eaves],
          [depth / 2, eaves + rise - 0.08],
        ],
        [0, 0.2],
      );
    const middle = -depth / 2;
    street.sheet("slate", roof, [
      [x0, eaves - 0.1, 0.35],
      [x1, eaves - 0.1, 0.35],
      [x1, eaves + rise, middle],
      [x0, eaves + rise, middle],
    ]);
    street.sheet("slate", roof, [
      [x0, eaves - 0.1, -depth - 0.35],
      [x1, eaves - 0.1, -depth - 0.35],
      [x1, eaves + rise, middle],
      [x0, eaves + rise, middle],
    ]);
    const centre = (x0 + x1) / 2;
    if (hasUpperWindow)
      addWindow(street, [centre - 0.5, centre + 0.5], [3.2, 4.7], { color: trim, up: 4 });
    const garden = street.child(x1, 0, -depth, Math.PI);
    for (const y of [0.9, 3.4])
      addWindow(garden, [(x1 - x0) / 2 - 0.6, (x1 - x0) / 2 + 0.6], [y, y + 1.4], { color: trim });
    if (!hasPorch) return;
    addWindow(street, [x0 + 0.5, x0 + 1.7], [0.8, 2.3], { color: trim });
    street.box("paint", trim, [x1 - 1.5, x1 - 0.55], [0, 2.1], [0, 0.08]);
    for (const [a, b] of [
      [x1 - 1.95, x1 - 1.02],
      [x1 - 0.1, x1 - 1.02],
    ])
      street.sheet(
        "slate",
        COLORS.darkSlate,
        [
          [a, 2.25, 0],
          [b, 2.85, 0],
          [b, 2.85, 0.95],
          [a, 2.25, 0.95],
        ],
        0.1,
      );
  }

  /** Low red-brick neighbour followed by matching pairs with projecting white-trimmed gables. */
  function addFerryNeighbours() {
    const low = groundFrame(-237.9, 57.5, [6.4, -5.4]);
    const pairs = [
      groundFrame(-248.2, 65.9, [9.4, -8.2]),
      groundFrame(-259.3, 76.4, [9.4, -8.5]),
      groundFrame(-270.7, 86.5, [9.6, -8.3]),
      groundFrame(-284.35, 97.63, [15.1, -13.1]),
    ];
    const buff = 0xb69068;
    const trim = COLORS.white;
    const slate = 0x524b4a;
    const sash = { edge: 0.08, bar: 0.035 };
    /** Build the common brick shell, slate slopes and rear sashes. */
    function addShell(face, width, depth, eaves, rise, brick) {
      face.box("brick", brick, [0, width], [0, eaves], [-depth, 0]);
      const end = face.child(width, 0, 0, Math.PI / 2);
      end.prism(
        "brick",
        brick,
        [
          [0, eaves],
          [depth / 2, eaves + rise],
          [depth, eaves],
        ],
        [-width, 0],
      );
      for (const z of [0.2, -depth - 0.2]) {
        face.sheet("slate", slate, [
          [0, eaves + 0.06, z],
          [width + 0.11, eaves + 0.06, z],
          [width + 0.11, eaves + rise + 0.14, -depth / 2],
          [0, eaves + rise + 0.14, -depth / 2],
        ]);
        face.rod(
          trim,
          [width + 0.08, eaves, z],
          [width + 0.08, eaves + rise + 0.06, -depth / 2],
          0.12,
          4,
        );
      }
      const eaveRuns =
        face === low
          ? [[0, width]]
          : [
              [0, 1],
              [5.25, 7.22],
              [11.48, width],
            ];
      for (const [a, b] of eaveRuns)
        face.rod(COLORS.darkSlate, [a, eaves, 0.2], [b, eaves, 0.2], 0.075, 6);
      const back = face.child(width, 0, -depth, Math.PI);
      for (const x of [width * 0.24, width * 0.74])
        for (const y of [0.8, 3.42]) addWindow(back, [x - 0.58, x + 0.58], [y, y + 1.48], sash);
    }
    addShell(low, 8.38, 12, 5.74, 1.54, 0xb47051);
    for (const x of [1.52, 4.1, 6.8]) {
      addWindow(low, [x - 0.53, x + 0.53], [3.36, 5.06], sash);
      if (x !== 4.1) addWindow(low, [x - 0.56, x + 0.56], [0.72, 2.38], sash);
    }
    low.box("paint", 0x31473e, [3.57, 4.63], [0, 2.35], [0, 0.07]);
    for (const z of [-4.8, -5.7, -6.6]) addChimney(low, 7.93, 6.5, z, 1.63, 0.72, 0x936747);
    for (const tall of pairs) {
      addShell(tall, 12.47, 11.3, 8.05, 2.45, buff);
      const flank = tall.child(12.47, 0, 0, Math.PI / 2);
      for (const x of [2.4, 5.6, 8.8]) addWindow(flank, [x - 0.52, x + 0.52], [7.68, 8.66], sash);
      for (const centre of [3.12, 9.35]) {
        const house = tall.child(centre, 0, 0);
        house.prism(
          "brick",
          buff,
          [
            [-1.98, 7.9],
            [0, 9.96],
            [1.98, 7.9],
          ],
          [-4.65, 0.25],
        );
        for (const x of [-2.14, 2.14]) {
          house.sheet("slate", slate, [
            [x, 7.96, 0.36],
            [0, 10.12, 0.36],
            [0, 10.12, -4.65],
            [x, 7.96, -4.65],
          ]);
          house.rod(trim, [x, 7.9, 0.36], [0, 10.08, 0.36], 0.14, 4);
        }
        addWindow(house.child(0, 0, 0.26), [-0.65, 0.65], [7.07, 8.79], sash);
        addWindow(house, [-0.94, 0.94], [4.06, 6.07], sash);
        addWindow(house, [1.84, 2.56], [4.42, 5.99], sash);
        house.box("paint", trim, [-1.01, 1.01], [6.07, 6.24], [0, 0.12]);
        house.box("paint", 0x38423d, [1.7, 2.77], [0, 2.48], [0, 0.08]);
        house.box("paint", trim, [-1.25, 1.25], [0, 3.12], [0, 0.83]);
        house.box("paint", trim, [-1.36, 1.36], [2.99, 3.22], [0, 0.96]);
        addWindow(house.child(0, 0, 0.83), [-1.09, 1.09], [0.71, 2.86], { ...sash, across: 3 });
        for (const side of [-1, 1])
          addWindow(
            house.child(side * 1.25, 0, 0.41, (side * Math.PI) / 2),
            [-0.34, 0.34],
            [0.71, 2.86],
            { across: 1 },
          );
        house.rod(COLORS.darkSlate, [2.95, 0, 0.1], [2.95, 8, 0.1], 0.06, 6);
      }
      for (const x of [0.4, 6.23]) addChimney(tall, x, 9.5, -5.65, 1.64, 1.03, 0x8f6549);
    }
    for (const face of [low, ...pairs]) {
      for (let x = 0.5; x < (face === low ? 8 : 12); x += 0.74) {
        const p = new THREE.Vector3(x, 0.85, 2.4).applyMatrix4(face.matrix);
        addFoliage(p.x, p.y, p.z, 0.84, 1.9, 16, 0.25, { lightness: 0.25 });
      }
    }
  }

  /** White-painted end house with a shallow slate roof and a recessed round-headed porch. */
  function addCornerHouse() {
    const front = groundFrame(-231.5, 52.1, [1, -1]);
    const white = 0xf6f4ec;
    const width = 8.06;
    const side = front.child(width, 0, 0, Math.PI / 2);
    front.box("paint", white, [0, width], [0, 6.3], [-10, -1]);
    front.box("paint", white, [0, 5.72], [0, 6.3], [-1, 0]);
    front.box("paint", white, [7.08, width], [0, 6.3], [-1, 0]);
    const arch = Array.from({ length: 13 }, (_, i) => {
      const angle = (i * Math.PI) / 12;
      return [6.4 + 0.68 * Math.cos(angle), 2.05 + 0.68 * Math.sin(angle)];
    });
    front.prism("paint", white, [...arch, [5.72, 6.3], [7.08, 6.3]], [-1, 0]);
    front.box("paint", 0x202d30, [5.73, 7.07], [0, 2.4], [-1, -0.96]);
    front.box("paint", COLORS.stone, [5.72, 7.08], [0, 0.1], [-1, 0.17]);
    const sash = { bar: 0.035, edge: 0.08 };
    for (const x of [1.8, 6.4]) addWindow(front, [x - 0.65, x + 0.65], [3.72, 5.69], sash);
    addWindow(front, [1.15, 2.45], [0.48, 2.82], sash);
    addWindow(side, [3.1, 4.18], [3.72, 5.69], sash);
    side.prism(
      "paint",
      white,
      [
        [0, 6.3],
        [5, 7.35],
        [10, 6.3],
      ],
      [-0.22, 0],
    );
    for (const z of [0.18, -10.18]) {
      front.sheet("slate", COLORS.darkSlate, [
        [-0.04, 6.36, z],
        [width + 0.08, 6.36, z],
        [width + 0.08, 7.43, -5],
        [-0.04, 7.43, -5],
      ]);
      front.rod(white, [width, 6.3, z], [width, 7.4, -5], 0.13, 4);
    }
    front.box("paint", white, [0, width], [6.08, 6.32], [0, 0.17]);
    front.rod(COLORS.darkSlate, [0, 6.31, 0.19], [width, 6.31, 0.19], 0.07, 6);
    for (const x of [0.4, width - 0.4]) addChimney(front, x, 6.6, -5, 1.62, 0.78, 0x937557);

    const rear = front.child(0, 0, -10);
    rear.box("paint", white, [0, 7.45], [0, 5.5], [-6.5, 0]);
    rear.box("slate", COLORS.darkSlate, [0, 7.55], [5.5, 5.7], [-6.6, 0]);
    const flank = rear.child(7.45, 0, 0, Math.PI / 2);
    for (const x of [1.8, 4.9])
      for (const y of [0.9, 3.38]) addWindow(flank, [x - 0.55, x + 0.55], [y, y + 1.44], sash);
    addCornerGarden(front, width);
  }

  /** Climbing greenery around the porch, a clipped side hedge and the low brick garden boundary. */
  function addCornerGarden(front, width) {
    /** Place a cluster of foliage relative to the facade. */
    function leaves(x, y, z, radius, height) {
      const spot = new THREE.Vector3(x, y, z).applyMatrix4(front.matrix);
      addFoliage(spot.x, spot.y, spot.z, radius, height, 20, 0.24, { lightness: 0.26 });
    }
    for (let y = 0.5; y < 3.4; y += 0.65) leaves(4.75, y, 0.28, 0.82, 1.15);
    for (let x = 2.2; x < 6.7; x += 0.55) leaves(x, 3.05, 0.28, 0.58, 0.82);
    for (let z = -8; z < 0; z += 0.68) leaves(width + 0.52, 1.36, z, 0.86, 2.9);
    const rail = { height: 1.08, pitch: 0.16, width: 0.027, color: COLORS.black, postEvery: 1.5 };
    front.box("brick", COLORS.wallBrick, [3.7, width + 0.8], [0, 0.34], [4.45, 4.88]);
    addPales(front, [3.7, 4.62], [width + 0.8, 4.62], { ...rail, base: 0.34 });
    addPales(front, [width + 0.8, 4.62], [width + 1.5, 3.5], rail);
    addPales(front, [width + 1.5, 3.5], [width + 1.5, -7], { ...rail, height: 1.75 });
    for (let x = 4; x < width + 0.8; x += 0.57) leaves(x, 0.69, 4.12, 0.55, 0.96);
  }

  /** Build the Tide End Cottage pub and the pastel terrace that leads from it towards the river. */
  function addTideEnd() {
    const street = groundFrame(-194.7, 48.2, [-0.718, 0.695]);
    const eaves = 5.4;
    addCottage(street, [0, 5.1], 9.2, eaves, { wall: 0xbcdce6, hasPorch: true });
    addCottage(street, [5.1, 9.8], 9.2, eaves, { wall: 0xf0eee6, hasPorch: true });
    addCottage(street, [9.8, 15.9], 9.2, eaves, { wall: 0xcfcfe8, hasPorch: true });
    addCottage(street, [15.9, 25.9], 9.4, eaves, {
      wall: 0xf1e8c6,
      roof: 0x74554a,
      hasUpperWindow: false,
    });
    street.box("paint", 0xf1e8c6, [16.5, 25.7], [0, 3], [-18, -9]);
    street.box("paint", COLORS.darkSlate, [16.3, 25.9], [3, 3.2], [-18.2, -9.2]);
    const end = street.child(0, 0, 0, -Math.PI / 2);
    for (const y of [0.9, 3.4]) addWindow(end, [-3.3, -2.2], [y, y + 1.4], {});
    for (const [x, color] of [
      [0.6, COLORS.pubBrick],
      [5.1, COLORS.pubBrick],
      [9.8, COLORS.pubBrick],
      [20.9, COLORS.pubBrick],
    ])
      addChimney(street, x, eaves + 1.7, -4.6, 1.9, 0.9, color);

    street.sign("tideEnd", 20.9, 4.25, 0.06, 2.7, 1.4);
    for (const x of [18.4, 23.6])
      addWindow(street, [x - 0.65, x + 0.65], [3.4, 4.9], { across: 3 });
    for (const x of [18.6, 21.4]) {
      street.box("paint", COLORS.white, [x, x + 2.1], [0, 2.35], [0, 0.55]);
      addWindow(street.child(0, 0, 0.55), [x + 0.1, x + 2], [0.8, 2.25], { across: 4, up: 3 });
    }
    street.box("paint", COLORS.black, [16.8, 25], [2.45, 2.62], [0, 0.95]);
    street.box("paint", COLORS.black, [16.9, 17.9], [0, 2.3], [0, 0.07]);
    for (const x of [18, 21, 24]) {
      const spot = new THREE.Vector3(x, 2.4, 1).applyMatrix4(street.matrix);
      addFoliage(spot.x, spot.y, spot.z, 0.5, 0.8, 9, 0.27);
      street.add(
        "paint",
        0xc0286a,
        new THREE.IcosahedronGeometry(0.24, 0).scale(1.4, 1, 1).translate(x, 2.3, 1.1),
      );
    }
    addPales(street, [17, 3], [25, 3], {
      height: 0.95,
      pitch: 0.2,
      width: 0.13,
      color: COLORS.black,
    });
    street.box("paint", COLORS.black, [22.9, 23.1], [0, 4.8], [2.7, 2.9]);
    const hanging = street.child(23, 0, 2.8, Math.PI / 2);
    for (const face of [hanging.child(0, 0, 0.12), hanging.child(0, 0, -0.12, Math.PI)])
      face.sign("tideEndPicture", 0, 4.1, 0.02, 0.98, 1.4);
    hanging.box("paint", COLORS.black, [-0.5, 0.5], [3.4, 4.8], [-0.11, 0.11]);
  }

  /** Create the material for each bucket. */
  function createMaterials() {
    const { settingsFor } = WeirPool.surfaceEffects;
    const standard = (options) =>
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...options });
    const leaves = standard({
      map: createLeafAtlas(),
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.95,
      envMapIntensity: 0.8,
    });
    leaves.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        THREE.ShaderChunk.normal_fragment_begin.replace(
          "float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;",
          "float faceDirection = 1.0;",
        ),
      );
    };
    return {
      paint: standard({ roughness: 0.75 }),
      boards: standard({ map: createBoardTexture(), ...settingsFor("boards") }),
      brick: standard({
        map: createCourseTexture(8, 24, 1.6, "#c9c4bc", [196, 250]),
        ...settingsFor("brick"),
      }),
      slate: standard({
        map: createCourseTexture(6, 10, 1.5, "#a8a8a8", [222, 250]),
        roughness: 0.7,
        ...settingsFor("tiles"),
      }),
      glass: standard({ roughness: 0.12, metalness: 0.1 }),
      silver: standard({ roughness: 0.24, metalness: 0.92 }),
      cloth: standard({
        side: THREE.DoubleSide,
        roughness: 0.9,
        emissive: 0xffffff,
        emissiveIntensity: 0.05,
      }),
      leaves,
      signs: standard({
        map: createSignAtlas(),
        transparent: true,
        side: THREE.DoubleSide,
        roughness: 0.8,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    };
  }

  /** Build up a tender in overlapping varnished strakes under a tented navy cover. */
  function addTender(boat) {
    const sections = [
      [-1.85, 0.015, 0.61, 0.62],
      [-1.45, 0.36, 0.53, 0.65],
      [-0.85, 0.61, 0.45, 0.71],
      [0, 0.69, 0.41, 0.83],
      [0.85, 0.65, 0.41, 0.63],
      [1.65, 0.49, 0.45, 0.49],
    ];
    /** Corners of one plank at a cross-section, flaring out from the keel. */
    function edge([x, beam, rim], row) {
      const share = row / 7;
      const half = beam * (0.55 + 0.45 * Math.sqrt(share));
      const y = lerp(-0.15, rim, share);
      return [
        [x, y, -half],
        [x, y, half],
      ];
    }
    for (let i = 1; i < sections.length; i++) {
      const a = sections[i - 1],
        b = sections[i];
      for (let row = 0; row < 7; row++) {
        const corners = [a, b].flatMap((section) => [
          ...edge(section, row),
          ...edge(section, row + 1).reverse(),
        ]);
        boat.add(
          "paint",
          row === 6 ? 0x69391f : row % 2 ? 0xb66930 : 0xd38a45,
          solidFromCorners(corners),
        );
      }
      for (const side of [-1, 1])
        boat.sheet(
          "cloth",
          0x26334b,
          [
            [a[0], a[2], side * a[1]],
            [b[0], b[2], side * b[1]],
            [b[0], b[3], 0],
            [a[0], a[3], 0],
          ],
          0.025,
        );
    }
    for (const side of [-1, 1])
      boat.rod(0xd5c4a1, [side * 1.42, 0.45, -0.34], [side * 2.2, 0.6, -1.05], 0.016, 5);
  }

  /** Along each pontoon +X runs downstream and +Z points towards the bank. */
  function addPontoonFurniture() {
    const deck = 0.59 - LEVELS.ground;
    const anglers = groundFrame(-136.8, 13.6, [11.1, 4.6]);
    for (const [along, turn, color] of [
      [7.8, -0.14, 0xe65b2f],
      [9.05, 0.18, 0x347aaa],
    ]) {
      const chair = anglers.child(along, deck, -0.26, Math.PI + turn);
      for (const { geometry, color: tint } of WeirPool.deckChairParts(color))
        chair.add("paint", tint, geometry);
    }
    const harbour = groundFrame(-171.3, -11.4, [8, 4.9]);
    addTender(harbour.child(6.4, -LEVELS.ground, 1.85));
    for (const [along, phase] of [
      [1.5, 0],
      [9.1, 1.8],
    ]) {
      const pole = harbour.child(along, deck, -0.8, Math.PI);
      pole.rod(COLORS.white, [0, 0, 0], [0, 3.4, 0], 0.028, 8);
      pole.sign("harbour", 0.77, 2.82, 0, 1.54, 1.02, phase);
    }
  }

  addPontoonFurniture();
  addBoathouse();
  addQuayWall();
  addSailCanopy();
  addCaravan();
  addTerrace();
  addGangway();
  addQuayCorner();
  addAnglers();
  addQuayWest();
  addTideEnd();
  addCornerHouse();
  addFerryNeighbours();

  const group = new THREE.Group();
  group.userData.patrons = patrons;
  const materials = createMaterials();
  for (const { geometry, matrix, name } of flags) {
    geometry.setAttribute(
      "color",
      new THREE.BufferAttribute(
        new Float32Array(geometry.attributes.position.count * 3).fill(1),
        3,
      ),
    );
    WeirPool.util.keepShape(geometry);
    const mesh = new THREE.Mesh(geometry, materials.signs);
    mesh.name = `teddington-${name}-flag`;
    const hoist = new THREE.Vector3().fromBufferAttribute(geometry.attributes.position, 0);
    hoist.y -= geometry.parameters.height / 2;
    geometry.boundingSphere = new THREE.Sphere(
      hoist,
      geometry.parameters.width + geometry.parameters.height / 2,
    );
    mesh.applyMatrix4(matrix);
    group.add(mesh);
  }
  /** Send ripples from the fixed hoists to the free edges in a shared, varying breeze. */
  group.userData.animateFlags = (time) => {
    for (const { geometry, phase, width, origin } of flags) {
      const { position } = geometry.attributes;
      const { widthSegments: cols, heightSegments: rows, height } = geometry.parameters;
      const step = width / cols;
      const t = time - 0.24 * phase;
      const gust = 0.5 + 0.32 * Math.sin(1.13 * t) + 0.18 * Math.sin(2.07 * t + 0.6);
      // Walk each horizontal seam at constant stitch length: lifting the cloth also extends its reach.
      for (let row = 0; row <= rows; row++) {
        const v = row / rows;
        let [x, y, z] = origin;
        y -= v * height;
        for (let col = 1; col <= cols; col++) {
          const u = col / cols;
          const wave = 11 * u - 6.8 * time + phase + v * 0.85;
          const drop = (0.93 - 0.72 * gust) * (0.68 + 0.55 * u) + 0.14 * u * Math.sin(wave);
          const turn =
            0.18 * Math.sin(1.5 * t) +
            (0.24 + 0.24 * u) * Math.sin(wave) +
            0.12 * Math.sin(1.9 * wave + v);
          const reach = step * Math.cos(drop);
          x += reach * Math.cos(turn);
          y -= step * Math.sin(drop);
          z += reach * Math.sin(turn);
          position.setXYZ(row * (cols + 1) + col, x, y, z);
        }
      }
      position.needsUpdate = true;
      geometry.computeVertexNormals();
    }
  };
  for (const [name, parts] of Object.entries(buckets)) {
    const mesh = new THREE.Mesh(mergeParts(parts), materials[name]);
    mesh.name = `ferry-road-${name}`;
    mesh.castShadow = name !== "glass" && name !== "signs";
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
};
