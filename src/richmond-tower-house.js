/*
 * Tower House (Nos 10 to 12 Bridge Street, by Henry Laxton, mid nineteenth century) and the blocks about it, which show above the
 * Surrey end of Richmond Bridge: stucco and slate, with an Italianate tower. Footprints are simplified from OpenStreetMap and set out
 * along the bridge's axes, s metres from its Middlesex end and o metres upstream of it; heights are judged from a photograph. Only
 * the walls that face the river or upstream are built.
 */
WeirPool.richmondTowerHouse = (() => {
  const { util, world } = WeirPool;
  const GROUND = world.LEVELS.ground;
  /** How far the street stands above the flat ground here, under which each building has a basement. */
  const STREET = 3.8;
  const builtIds = new Set(["r16635247", "91030808", "91030823", "91030838", "91030857"]);

  const PAINT = {
    stucco: 0xdfc48c,
    trim: 0xefe7ca,
    brick: 0x8b624c,
    paleStone: 0xbcb5a3,
    slate: 0x50545e,
    lead: 0x8a8f94,
    frame: 0xf1efe6,
    glass: 0x34444f,
    shadow: 0x2a2a2c,
    pot: 0xa86a4c,
  };

  /** Each block's corners as [s, o], the height of its eaves and roof above the street, and how it is dressed. */
  const BLOCKS = [
    {
      corners: [
        [155.5, -15.5],
        [158, -13],
        [171, -12.6],
        [171, -27],
        [156, -26],
      ],
      eaves: 12.6,
      roof: 3,
      wall: PAINT.stucco,
      floors: [1.2, 5, 8.8],
      bands: [4, 8.2, 12.3],
      chimneys: [
        [160, -23],
        [168, -22],
      ],
    },
    {
      corners: [
        [163, -26],
        [176, -25.5],
        [180.3, -45.6],
        [168, -47],
      ],
      eaves: 11.8,
      roof: 3,
      wall: PAINT.stucco,
      floors: [1.2, 5, 8.4],
      bands: [4, 11.5],
      chimneys: [[170, -38]],
    },
    {
      corners: [
        [171, -12],
        [189.6, -10.2],
        [189.7, -24],
        [171, -26],
      ],
      eaves: 13.4,
      roof: 2,
      wall: PAINT.brick,
      floors: [4.8, 7.8, 10.6],
      bands: [3.8, 13],
      arcade: true,
      chimneys: [
        [176, -18],
        [185, -18],
      ],
    },
    {
      corners: [
        [189.9, -10.2],
        [201, -9.8],
        [201, -26],
        [190, -26],
      ],
      eaves: 12.2,
      roof: 2,
      wall: PAINT.brick,
      floors: [4.6, 7.4, 9.8],
      bands: [3.6, 11.8],
      arcade: true,
      chimneys: [[195, -19]],
    },
    {
      corners: [
        [201.2, -10],
        [215, -13],
        [218.7, -23.4],
        [201.2, -26],
      ],
      eaves: 13.8,
      roof: 2,
      wall: PAINT.brick,
      floors: [4.8, 8, 11],
      bands: [3.8, 13.4],
      arcade: true,
      chimneys: [[209, -18]],
    },
    {
      corners: [
        [168.3, -64.6],
        [185, -61.5],
        [191, -91],
        [174.4, -94],
      ],
      eaves: 13,
      roof: 3.6,
      wall: PAINT.paleStone,
      floors: [1.5, 5.4, 9.4],
      bands: [4.4, 12.6],
      dormers: true,
      chimneys: [
        [176, -70],
        [180, -86],
      ],
    },
  ];
  const TOWER = { s: 167, o: -13.6, half: 2.2 };

  /** Collect flat coloured faces in [s, y, o] places, y above the street, into one geometry. */
  function createSheet() {
    const positions = [];
    const colors = [];
    const tone = new THREE.Color();

    /** Add a convex face, its corners given round its edge, turned to be seen from the side that a direction points to. */
    function face(corners, outward, color) {
      const [a, b, c] = corners.map((corner) => new THREE.Vector3(...corner));
      const normal = b.sub(a).cross(c.sub(a));
      const isReversed = normal.dot(new THREE.Vector3(...outward)) < 0;
      const ordered = isReversed ? [...corners].reverse() : corners;
      tone.set(color);
      for (let i = 2; i < ordered.length; i++)
        for (const [s, y, o] of [ordered[0], ordered[i - 1], ordered[i]]) {
          positions.push(s, GROUND + STREET + y, o);
          colors.push(tone.r, tone.g, tone.b);
        }
    }

    /** Make the collected faces into a geometry with flat normals. */
    function toGeometry() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      geometry.computeVertexNormals();
      return geometry;
    }

    return { face, toGeometry };
  }

  /** Describe the upright wall from one [s, o] corner to the next, facing away from a middle point. */
  function wallBetween(sheet, [s0, o0], [s1, o1], [middleS, middleO]) {
    const length = Math.hypot(s1 - s0, o1 - o0);
    const [ds, dO] = [(s1 - s0) / length, (o1 - o0) / length];
    const flip = (s0 - middleS) * dO - (o0 - middleO) * ds < 0 ? -1 : 1;
    const out = [dO * flip, 0, -ds * flip];
    const at = (along, y, proud = 0) => [
      s0 + ds * along + out[0] * proud,
      y,
      o0 + dO * along + out[2] * proud,
    ];

    /** Fix a flat rectangle to the wall, by its ends along it and its foot and top. */
    const patch = ([from, to], [foot, top], color, proud = 0) =>
      sheet.face(
        [at(from, foot, proud), at(to, foot, proud), at(to, top, proud), at(from, top, proud)],
        out,
        color,
      );

    /** Fix a round-headed shape to the wall, by its middle, foot, width and the height that its head springs from. */
    function arch(middle, foot, width, spring, color, proud) {
      const head = Array.from({ length: 7 }, (_, i) => {
        const angle = (i / 6) * Math.PI;
        const [along, y] = [Math.cos(angle), Math.sin(angle)];
        return at(middle + (along * width) / 2, spring + (y * width) / 2, proud);
      });
      sheet.face(
        [at(middle - width / 2, foot, proud), at(middle + width / 2, foot, proud), ...head],
        out,
        color,
      );
    }

    /** Run a projecting cornice along the wall, its top at a height. */
    function cornice(top, color, proud) {
      const bottom = top - 0.3;
      patch([-proud, length + proud], [bottom, top], color, proud);
      sheet.face(
        [at(0, top), at(length, top), at(length + proud, top, proud), at(-proud, top, proud)],
        [0, 1, 0],
        color,
      );
      sheet.face(
        [at(0, bottom), at(length, bottom), at(length, bottom, proud), at(0, bottom, proud)],
        [0, -1, 0],
        PAINT.shadow,
      );
    }

    return { length, out, patch, arch, cornice };
  }

  /** Set a sash window with its surround and glazing bars into a wall. */
  function addWindow(wall, middle, foot, [width, height]) {
    const half = width / 2;
    const pane = [middle - half, middle + half];
    wall.patch(
      [pane[0] - 0.14, pane[1] + 0.14],
      [foot - 0.14, foot + height + 0.2],
      PAINT.frame,
      0.04,
    );
    wall.patch(pane, [foot, foot + height], PAINT.glass, 0.08);
    wall.patch(pane, [foot + height * 0.5, foot + height * 0.54], PAINT.frame, 0.11);
    wall.patch([middle - 0.04, middle + 0.04], [foot, foot + height], PAINT.frame, 0.11);
  }

  /** Roof a block with slopes rising from its eaves to a level top along s. */
  function addHippedRoof(sheet, corners, eaves, rise) {
    const along = corners.map(([s]) => s);
    const middleO = corners.reduce((sum, [, o]) => sum + o, 0) / corners.length;
    const [low, high] = [Math.min(...along), Math.max(...along)];
    const inset = Math.min((high - low) * 0.3, 4);
    const tops = corners.map(([s, o]) => [
      util.clamp(s, low + inset, high - inset),
      eaves + rise,
      util.lerp(o, middleO, 0.75),
    ]);
    corners.forEach(([s, o], i) => {
      const j = (i + 1) % corners.length;
      sheet.face(
        [[s, eaves, o], [corners[j][0], eaves, corners[j][1]], tops[j], tops[i]],
        [0, 1, 0],
        PAINT.slate,
      );
    });
    sheet.face(tops, [0, 1, 0], PAINT.lead);
  }

  /** List the corners of a rectangle about a point, by half its length and width. */
  const rectangle = ([s, o], [halfS, halfO]) => [
    [s - halfS, o - halfO],
    [s + halfS, o - halfO],
    [s + halfS, o + halfO],
    [s - halfS, o + halfO],
  ];

  /** Stand a chimney stack with its pots on a roof. */
  function addChimney(sheet, place, foot, color) {
    const corners = rectangle(place, [0.9, 0.45]);
    corners.forEach((corner, i) => {
      const wall = wallBetween(sheet, corner, corners[(i + 1) % 4], place);
      wall.patch([0, wall.length], [foot, foot + 3.6], color);
      wall.patch([0.2, 0.55], [foot + 3.6, foot + 4.2], PAINT.pot);
      wall.patch([wall.length - 0.55, wall.length - 0.2], [foot + 3.6, foot + 4.2], PAINT.pot);
    });
  }

  /** Build one block's walls that can be seen, with their windows, cornices, dormers and roof. */
  function addBlock(sheet, block) {
    const { corners, eaves, roof, wall: color, floors, bands, arcade, dormers } = block;
    const middle = [0, 1].map(
      (axis) => corners.reduce((sum, corner) => sum + corner[axis], 0) / corners.length,
    );
    corners.forEach((corner, i) => {
      const wall = wallBetween(sheet, corner, corners[(i + 1) % corners.length], middle);
      const [outS, , outO] = wall.out;
      if (outS > -0.3 && outO < 0.3) return;
      const { length } = wall;
      wall.patch([0, length], [-STREET, eaves], color);
      if (arcade) wall.patch([0, length], [-STREET, 3.8], PAINT.trim, 0.03);
      for (const top of bands) wall.cornice(top, PAINT.trim, top === bands.at(-1) ? 0.45 : 0.2);
      const bays = Math.max(1, Math.round(length / 2.7));
      for (let bay = 0; bay < bays; bay++) {
        const along = ((bay + 0.5) / bays) * length;
        floors.forEach((foot, level) => {
          const isTop = level === floors.length - 1;
          addWindow(wall, along, foot, [1.1, isTop ? 1.6 : 2.2]);
        });
        addWindow(wall, along, -2.6, [1.1, 1.5]);
        if (arcade) wall.arch(along, 0, 1.8, 2.3, PAINT.shadow, 0.13);
        if (!dormers) continue;
        wall.patch([along - 0.7, along + 0.7], [eaves + 0.3, eaves + 1.8], PAINT.trim, -0.2);
        wall.patch([along - 0.45, along + 0.45], [eaves + 0.5, eaves + 1.5], PAINT.glass, -0.16);
      }
    });
    addHippedRoof(sheet, corners, eaves, roof);
    const stack = color === PAINT.stucco ? PAINT.stucco : PAINT.brick;
    for (const place of block.chimneys) addChimney(sheet, place, eaves, stack);
  }

  /** Build the Italianate tower: a shaft, a stage with round-headed windows, an open arcaded stage and a shallow pyramid roof. */
  function addTower(sheet) {
    const { s, o, half } = TOWER;
    const shaft = rectangle([s, o], [half, half]);
    shaft.forEach((corner, i) => {
      const wall = wallBetween(sheet, corner, shaft[(i + 1) % 4], [s, o]);
      const middle = wall.length / 2;
      wall.patch([0, wall.length], [-STREET, 21.4], PAINT.stucco);
      for (const [top, proud] of [
        [4, 0.2],
        [12.6, 0.45],
        [16.8, 0.35],
        [21.5, 0.6],
      ])
        wall.cornice(top, PAINT.trim, proud);
      for (const foot of [5.4, 9.2]) addWindow(wall, middle, foot, [1.1, 2]);
      wall.arch(middle, 13.2, 1.4, 14.8, PAINT.frame, 0.05);
      wall.arch(middle, 13.4, 1.05, 14.8, PAINT.glass, 0.09);
      for (const across of [-1.2, 0, 1.2]) {
        wall.arch(middle + across, 17.4, 1.02, 19.7, PAINT.trim, 0.05);
        wall.arch(middle + across, 17.6, 0.72, 19.7, PAINT.shadow, 0.09);
      }
    });
    const eaves = rectangle([s, o], [half + 0.7, half + 0.7]).map(([es, eo]) => [es, 21.5, eo]);
    eaves.forEach((corner, i) =>
      sheet.face([corner, eaves[(i + 1) % 4], [s, 23.6, o]], [0, 1, 0], PAINT.slate),
    );
    sheet.face(eaves, [0, -1, 0], PAINT.shadow);
    const finial = rectangle([s, o], [0.09, 0.09]);
    finial.forEach((corner, i) => {
      const wall = wallBetween(sheet, corner, finial[(i + 1) % 4], [s, o]);
      wall.patch([0, wall.length], [23.4, 24.9], PAINT.shadow);
    });
  }

  /**
   * Build Tower House and its neighbours.
   * @returns {THREE.Object3D[]} One mesh; nothing if the reach has not said where the bridge stands.
   */
  function build() {
    const site = WeirPool.RICHMOND_BRIDGE;
    if (!site) return [];
    const sheet = createSheet();
    for (const block of BLOCKS) addBlock(sheet, block);
    addTower(sheet);
    const mesh = new THREE.Mesh(
      sheet.toGeometry(),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }),
    );
    mesh.name = "richmond-tower-house";
    const { start, along, upstream } = site;
    mesh.applyMatrix4(
      new THREE.Matrix4()
        .makeBasis(
          new THREE.Vector3(along[0], 0, along[1]),
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(upstream[0], 0, upstream[1]),
        )
        .setPosition(start[0], 0, start[1]),
    );
    mesh.castShadow = mesh.receiveShadow = true;
    return [mesh];
  }

  return { builtIds, build };
})();
