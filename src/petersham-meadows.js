/*
 * Petersham Meadows (OpenStreetMap way 4941305): the rough pasture, the cattle that graze it, and the towpath's verge and low
 * brick wall along its river side.
 */
WeirPool.petershamMeadows = (() => {
  const { util, ground, shapedBanks } = WeirPool;
  const { lerp, clamp, smoothstep, seededRandom, pointInPolygon, closestOnPolyline } = util;
  const { ground: GROUND } = WeirPool.world.LEVELS;

  const outline = [
    [997.2, -2051.8],
    [993.6, -2059.2],
    [994.1, -2066.2],
    [1032.1, -2113.5],
    [1067, -2158.4],
    [1092.8, -2191.6],
    [1113.7, -2224],
    [1149.1, -2283.1],
    [1177.8, -2335],
    [1202.8, -2376.2],
    [1233, -2394],
    [1268, -2409.9],
    [1289.2, -2420.7],
    [1315.5, -2375.5],
    [1335.1, -2328.4],
    [1342, -2309.9],
    [1306, -2293.2],
    [1318.4, -2272.1],
    [1347.7, -2258.6],
    [1366.7, -2261.4],
    [1386.4, -2213],
    [1373.7, -2195.8],
    [1348.7, -2174.1],
    [1304.6, -2127],
    [1228.2, -2041.2],
    [1167.3, -1973.5],
    [1131, -1954.1],
    [1088.8, -1933.3],
    [1064.8, -1968.6],
    [1032.7, -2004.8],
  ];
  const closed = [...outline, outline[0]];
  /** The towpath between the river and the meadow, running downstream. */
  const towpath = [
    [1202.2, -2377.8],
    [1184.1, -2350.9],
    [1164.2, -2316.5],
    [1146.7, -2287.5],
    [1125.1, -2248.5],
    [1100.8, -2211.9],
    [1078.6, -2179.4],
    [1052.6, -2145.6],
    [1015.4, -2098.1],
    [992.4, -2070.6],
  ];
  /** The stretch of the mapped meadow wall that is built. */
  const wall = [
    [1032.1, -2113.5],
    [1067, -2158.4],
    [1092.8, -2191.6],
  ];
  /** Metres beyond the outline over which the pasture fades into the grass about it. */
  const FADE = 12;
  /** Metres between the points at which the fade is worked out, and across each pixel of the painted pasture. */
  const [FADE_STEP, PIXEL] = [8, 4];
  const PASTURE = {
    olive: [124, 126, 70],
    straw: [177, 163, 106],
    green: [118, 132, 68],
  };

  const box = {
    minX: Math.min(...outline.map(([x]) => x)) - FADE,
    maxX: Math.max(...outline.map(([x]) => x)) + FADE,
    minZ: Math.min(...outline.map(([, z]) => z)) - FADE,
    maxZ: Math.max(...outline.map(([, z]) => z)) + FADE,
  };

  /** Find how much of the pasture's colour a point takes, from 0 outside the meadow to 1 well within it. */
  function weighAt(x, z) {
    if (pointInPolygon(x, z, outline)) return 1;
    return 1 - smoothstep(0, FADE, closestOnPolyline(x, z, closed).distance);
  }

  let fadeGrid;
  /** Read the pasture's weight at a point from a coarse grid of it, which is far quicker than working it out. */
  function fadeAt(x, z) {
    const columns = Math.ceil((box.maxX - box.minX) / FADE_STEP) + 2;
    const rows = Math.ceil((box.maxZ - box.minZ) / FADE_STEP) + 2;
    fadeGrid ??= Array.from({ length: columns * rows }, (_, i) =>
      weighAt(box.minX + (i % columns) * FADE_STEP, box.minZ + Math.floor(i / columns) * FADE_STEP),
    );
    const across = clamp((x - box.minX) / FADE_STEP, 0, columns - 1.001);
    const down = clamp((z - box.minZ) / FADE_STEP, 0, rows - 1.001);
    const [i, j] = [Math.floor(across), Math.floor(down)];
    /** Read one point of the grid. */
    const at = (column, row) => fadeGrid[row * columns + column];
    return lerp(
      lerp(at(i, j), at(i + 1, j), across - i),
      lerp(at(i, j + 1), at(i + 1, j + 1), across - i),
      down - j,
    );
  }

  /** Choose the pasture's colour at a point, as red, green and blue bytes: straw and dull olive with greener patches. */
  function colorAt(x, z) {
    const straw = smoothstep(0.2, 0.62, shapedBanks.patchiness(x, z, 0.055));
    const green = smoothstep(0.55, 0.95, shapedBanks.patchiness(x + 310, z - 140, 0.085));
    const tuft = (shapedBanks.patchiness(x * 1.3, z, 0.5) - 0.5) * 16;
    return PASTURE.olive.map((olive, i) =>
      clamp(lerp(lerp(olive, PASTURE.straw[i], straw), PASTURE.green[i], green) + tuft, 0, 255),
    );
  }

  let raster;
  /** Draw the pasture on a small canvas, to be stretched softly over the ground. */
  function createRaster() {
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil((box.maxX - box.minX) / PIXEL);
    canvas.height = Math.ceil((box.maxZ - box.minZ) / PIXEL);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const image = context.createImageData(canvas.width, canvas.height);
    const random = seededRandom(4941305);
    for (let row = 0; row < canvas.height; row++)
      for (let column = 0; column < canvas.width; column++) {
        const [x, z] = [box.minX + (column + 0.5) * PIXEL, box.minZ + (row + 0.5) * PIXEL];
        const weight = fadeAt(x, z);
        if (!weight) continue;
        const fleck = (random() - 0.5) * 14;
        const [red, green, blue] = colorAt(x, z).map((value) => value + fleck);
        image.data.set([red, green, blue, weight * 255], (row * canvas.width + column) * 4);
      }
    context.putImageData(image, 0, 0);
    return canvas;
  }

  /** List the shapes that paint the pasture and the gravelly edges of the towpath, for src/ground.js. */
  function describeGround() {
    const pasture = {
      box,
      paint: (context, { minX, minZ }, scale) => {
        raster ??= createRaster();
        context.drawImage(
          raster,
          (box.minX - minX) * scale,
          (box.minZ - minZ) * scale,
          raster.width * PIXEL * scale,
          raster.height * PIXEL * scale,
        );
      },
    };
    return [pasture, ground.line(towpath, "#a39a84", 3.4)];
  }

  /**
   * Lay the pasture over the flat ground at the foot of the hill, where no reach's painted ground goes, and let the painted
   * grass about it run on for a little way too, so that neither stops at a hard edge.
   */
  function createEasternPasture() {
    const [WEST, STEP] = [1318, 8];
    const columns = Math.ceil((box.maxX - WEST) / STEP);
    const grass = [111, 133, 67];
    const rows = Math.ceil((box.maxZ - box.minZ) / STEP);
    const [positions, colors, indices, weights] = [[], [], [], []];
    const tint = new THREE.Color();
    for (let row = 0; row <= rows; row++)
      for (let column = 0; column <= columns; column++) {
        const [x, z] = [WEST + column * STEP, box.minZ + row * STEP];
        const pasture = fadeAt(x, z);
        const weight = Math.max(pasture, 1 - smoothstep(WEST + 2, WEST + 30, x));
        const height = WeirPool.richmondHill?.heightAt(x, z) ?? GROUND;
        positions.push(x, height + 0.04, z);
        const [red, green, blue] = colorAt(x, z).map(
          (value, i) => lerp(grass[i], value, pasture) / 255,
        );
        tint.setRGB(red, green, blue, THREE.SRGBColorSpace);
        colors.push(tint.r, tint.g, tint.b, weight);
        weights.push(weight);
      }
    for (let row = 0; row < rows; row++)
      for (let column = 0; column < columns; column++) {
        const corner = row * (columns + 1) + column;
        const below = corner + columns + 1;
        if (![corner, corner + 1, below, below + 1].some((i) => weights[i])) continue;
        indices.push(corner, below, corner + 1, below, below + 1, corner + 1);
      }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 1,
        envMapIntensity: 0.4,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      }),
    );
    mesh.name = "petersham-meadows-east";
    mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Sweep an elliptical ring along a line in the upright plane that a cow faces along.
   * @param {number[][]} rings Each as [x, y, half depth, half width, z], z being 0 if left out.
   * @param {number} sides Corners of each ring.
   * @returns {THREE.BufferGeometry} The skin, with smooth normals and without an index.
   */
  function loft(rings, sides) {
    const positions = [];
    const indices = [];
    rings.forEach(([x, y, deep, wide, z = 0], i) => {
      const [ax, ay] = rings[Math.max(i - 1, 0)];
      const [bx, by] = rings[Math.min(i + 1, rings.length - 1)];
      const length = Math.hypot(bx - ax, by - ay);
      const [upX, upY] = [(ay - by) / length, (bx - ax) / length];
      for (let k = 0; k < sides; k++) {
        const angle = (k / sides) * Math.PI * 2;
        const [rise, out] = [Math.cos(angle) * deep, Math.sin(angle) * wide];
        positions.push(x + upX * rise, y + upY * rise, z + out);
      }
    });
    for (let i = 1; i < rings.length; i++)
      for (let k = 0; k < sides; k++) {
        const [a, b] = [(i - 1) * sides + k, (i - 1) * sides + ((k + 1) % sides)];
        indices.push(a, a + sides, b, b, a + sides, b + sides);
      }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry.toNonIndexed();
  }

  /** Shape one cow facing east, its feet on y = 0, either grazing or standing with its head up. */
  function shapeCow(isGrazing) {
    const body = [
      [-1.08, 1.1, 0.08, 0.07],
      [-1, 1.06, 0.38, 0.32],
      [-0.62, 1, 0.5, 0.45],
      [-0.05, 0.92, 0.52, 0.49],
      [0.42, 0.98, 0.51, 0.42],
      [0.72, 1.03, 0.43, 0.3],
    ];
    const head = isGrazing
      ? [
          [0.92, 0.9, 0.31, 0.19],
          [1.1, 0.66, 0.18, 0.12],
          [1.23, 0.5, 0.23, 0.19],
          [1.35, 0.22, 0.11, 0.1],
          [1.37, 0.1, 0.05, 0.05],
        ]
      : [
          [0.92, 1.17, 0.33, 0.19],
          [1.08, 1.36, 0.23, 0.15],
          [1.24, 1.42, 0.23, 0.19],
          [1.48, 1.28, 0.14, 0.13],
          [1.54, 1.24, 0.05, 0.05],
        ];
    const legs = [
      [0.48, 0.21],
      [0.48, -0.21],
      [-0.76, 0.23],
      [-0.76, -0.23],
    ].map(([x, z]) =>
      loft(
        [
          [x, 0.8, 0.21, 0.14, z],
          [x + 0.02, 0.4, 0.1, 0.085, z],
          [x, 0.08, 0.075, 0.075, z],
          [x + 0.02, 0, 0.1, 0.09, z],
        ],
        6,
      ),
    );
    const tail = loft(
      [
        [-1.07, 1.3, 0.04, 0.04],
        [-1.18, 0.98, 0.03, 0.03],
        [-1.17, 0.6, 0.03, 0.03],
        [-1.16, 0.38, 0.07, 0.06],
        [-1.15, 0.26, 0.01, 0.01],
      ],
      4,
    );
    const [earX, earY] = isGrazing ? [1.19, 0.68] : [1.16, 1.62];
    const ears = [-1, 1].map((side) =>
      new THREE.ConeGeometry(0.075, 0.28, 5)
        .rotateX((side * Math.PI) / 2)
        .translate(earX, earY, side * 0.2)
        .toNonIndexed(),
    );
    return [loft([...body, ...head], 8), ...legs, tail, ...ears];
  }

  /** The herd, each as x, z, the angle it faces in radians clockwise from east, its coat and whether it grazes. */
  const HERD = [
    [1128, -2178, 0.4, "black", true],
    [1133, -2183, 2.9, "red", true],
    [1141, -2174, -0.7, "black", true],
    [1137, -2191, 1.9, "pied", false],
    [1150, -2186, 0.1, "red", true],
    [1092, -2104, -2.3, "pied", true],
    [1099, -2110, 2.2, "black", false],
    [1086, -2115, 0.8, "black", true],
    [1176, -2236, 1.4, "red", true],
    [1183, -2231, -2.8, "pied", true],
    [1190, -2243, 0.5, "black", true],
    [1163, -2118, 2.6, "red", false],
  ];

  /** Choose the colour of a corner of a cow from its coat and where it is on the animal. */
  function coatColor(coat, x, y, z, seed) {
    if (coat === "black") return 0x211e1c;
    if (coat === "red") return 0x74361f;
    const patch = Math.sin(x * 4.1 + seed) + Math.sin(y * 5.3 - z * 3.7 + seed * 2.3);
    return patch > 0.25 || x > 1.3 ? 0xd9d2c2 : 0x7d3a22;
  }

  /** Build the herd as one mesh. */
  function createHerd() {
    const shapes = [shapeCow(false), shapeCow(true)].map((parts) =>
      parts.map(({ attributes }) => ({
        position: attributes.position.array,
        normal: attributes.normal.array,
      })),
    );
    const corners = HERD.reduce(
      (sum, [, , , , isGrazing]) =>
        sum + shapes[Number(isGrazing)].reduce((n, { position }) => n + position.length, 0),
      0,
    );
    const [positions, normals, colors] = [0, 1, 2].map(() => new Float32Array(corners));
    const tint = new THREE.Color();
    let at = 0;
    HERD.forEach(([x, z, facing, coat, isGrazing], seed) => {
      const [cos, sin] = [Math.cos(facing), Math.sin(facing)];
      for (const { position, normal } of shapes[Number(isGrazing)])
        for (let i = 0; i < position.length; i += 3, at += 3) {
          const [east, up, south] = [position[i], position[i + 1], position[i + 2]];
          positions.set(
            [x + east * cos - south * sin, GROUND + up, z + east * sin + south * cos],
            at,
          );
          const [nx, ny, nz] = [normal[i], normal[i + 1], normal[i + 2]];
          normals.set([nx * cos - nz * sin, ny, nx * sin + nz * cos], at);
          tint.set(coatColor(coat, east, up, south, seed));
          colors.set([tint.r, tint.g, tint.b], at);
        }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    );
    mesh.name = "petersham-meadows-cattle";
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  let clumps;
  /** Choose where the verge grows thick, between the towpath and the river, with gaps to see the meadow and hill through. */
  function listClumps() {
    if (clumps) return clumps;
    const random = seededRandom(1637);
    clumps = shapedBanks
      .setOut(towpath, 1.3)
      .map((point) => {
        const [x, , z] = shapedBanks.pointAt(point, -lerp(1.9, 3.8, random()), 0);
        return { x, z, lushness: random() };
      })
      .filter(
        ({ x, z }) =>
          shapedBanks.patchiness(x, z, 0.2) > 0.52 &&
          WeirPool.TRACKSIDE_SPOTS.every(
            ([spotX, , spotZ]) => Math.hypot(x - spotX, z - spotZ) > 8,
          ),
      );
    return clumps;
  }

  /** List the nettles and shrubs of the verge. */
  function listShrubs() {
    return listClumps().map(({ x, z, lushness }) => {
      const height = 0.8 + lushness * 0.6;
      return {
        species: "shrub",
        x,
        z,
        y: GROUND - 0.15,
        height,
        breadth: height * 1.35,
        tint: lushness < 0.5 ? [0.25, 0.45, 0.25] : [0.22, 0.42, 0.31],
        staysGreen: true,
      };
    });
  }

  /** List the tall grass among them. */
  function listReeds() {
    return listClumps()
      .filter((_, i) => i % 2 === 0)
      .map(({ x, z, lushness }) => ({
        species: "reeds",
        x: x + lushness - 0.5,
        z: z + 0.6,
        y: GROUND - 0.1,
        height: 0.7 + lushness * 0.5,
        staysGreen: true,
      }));
  }

  /** Wrap a list of corners, three to a triangle, as a geometry lit from above. */
  function flatGeometry(corners) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(corners.flat(), 3));
    geometry.setAttribute(
      "normal",
      new THREE.Float32BufferAttribute(
        corners.flatMap(() => [0, 1, 0]),
        3,
      ),
    );
    return geometry;
  }

  /** Build the stems and flower heads of the cow parsley that stands up out of the verge. */
  function cowParsleyParts() {
    const random = seededRandom(1889);
    const [heads, stems] = [[], []];
    const rim = Array.from({ length: 7 }, (_, i) => [
      Math.cos((i * Math.PI) / 3) * 0.1,
      Math.sin((i * Math.PI) / 3) * 0.1,
    ]);
    for (const { x, z } of listClumps().filter((_, i) => i % 3 === 1))
      for (let stem = 0; stem < 3; stem++) {
        const [headX, headZ] = [x + random() - 0.5, z + random() - 0.5];
        const top = GROUND + 0.75 + random() * 0.35;
        for (let i = 1; i < rim.length; i++) {
          const [[ax, az], [bx, bz]] = [rim[i - 1], rim[i]];
          heads.push(
            [headX, top + 0.05, headZ],
            [headX + bx, top, headZ + bz],
            [headX + ax, top, headZ + az],
          );
        }
        for (const [across, along] of [
          [0.035, 0],
          [0, 0.035],
        ])
          for (const side of [1, -1])
            stems.push(
              [x - across * side, GROUND, z - along * side],
              [x + across * side, GROUND, z + along * side],
              [headX, top, headZ],
            );
      }
    return [
      { geometry: flatGeometry(heads), color: 0xdedac4 },
      { geometry: flatGeometry(stems), color: 0x93a366 },
    ];
  }

  /** Build the low brick wall between the towpath and the meadow, with its coping. */
  function wallParts() {
    const courses = [
      { width: 0.32, height: 0.7, y: GROUND + 0.3, color: 0x8b5843 },
      { width: 0.42, height: 0.1, y: GROUND + 0.7, color: 0x9c8b76 },
    ];
    return wall.slice(1).flatMap((end, i) => {
      const frame = util.frameBetween(wall[i], end);
      return courses.map(({ width, height, y, color }) => ({
        geometry: util.framedBox(frame, width, height, frame.length + 0.2, 0, y, frame.length / 2),
        color,
      }));
    });
  }

  /** List the parts of the wall and the cow parsley, to be merged. */
  const listParts = () => [...wallParts(), ...cowParsleyParts()];
  /** Build the cattle, and the pasture past the painted ground. */
  const build = () => [createHerd(), createEasternPasture()];

  return { describeGround, listShrubs, listReeds, listParts, build };
})();
