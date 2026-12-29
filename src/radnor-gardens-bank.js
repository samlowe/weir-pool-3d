/*
 * The Middlesex river bank along Radnor Gardens, from the shipyard wall down to Radnor House School's wall: a short steep
 * bank of dark earth, all but hidden by a thick tangle of scrub, nettles and long grass from the edge of the lawn down to the water, a
 * small shingle access cut near the middle, a big willow leaning over the river towards the school, and a short dark sheet-piled retaining section beneath a clipped hedge right before the school.
 */
WeirPool.radnorGardensBank = (() => {
  const { util, world, shapedBanks } = WeirPool;
  const { lerp, seededRandom, smoothstep, boxAt, distanceToPolyline, mergeParts } = util;
  const { setOut, pointAt, patchiness, createMesh } = shapedBanks;
  const { ground: GROUND, tidal: TIDAL } = world.LEVELS;

  /** Radnor Gardens' shoreline running downstream from the shipyard to Radnor House School. */
  const EDGE_DOWNSTREAM = [
    [-804, -1055.5],
    [-793.8, -1061.5],
    [-784.7, -1072],
    [-778.1, -1081.2],
    [-777.1, -1092.6],
    [-786.1, -1149.6],
    [-791.9, -1185.7],
    [-801.7, -1236.6],
    [-808, -1255.6],
    [-789.9, -1289],
    [-786.5, -1294.7],
  ];
  /** Reversed so that Middlesex land lies on the right, as shapedBanks.setOut expects. */
  const EDGE = EDGE_DOWNSTREAM.toReversed();

  /** Metres inland where the gentle shaped bank meets the flat park lawn, and the height of the short piling by the school. */
  const SLOPE_BACK = 5.2;
  const PILING_START_Z = -1271;
  const PILING_TOP = 1.45;
  const CUT_MIDDLE_Z = -1186;

  /** Cross-sections as [metres inland of the water's edge, height]: natural foreshore bank and short piled edge by the school. */
  const NATURAL = [
    [-2.2, TIDAL - 1.1],
    [-0.6, TIDAL - 0.2],
    [0.1, TIDAL + 0.16],
    [0.42, TIDAL + 0.72],
    [0.85, TIDAL + 1.45],
    [1.4, TIDAL + 2.15],
    [2.2, GROUND - 0.06],
    [SLOPE_BACK, GROUND + 0.03],
    [SLOPE_BACK + 0.8, GROUND - 0.02],
  ];
  const PILED = [
    [-2.2, TIDAL - 1.1],
    [-0.08, TIDAL - 1.1],
    [-0.02, PILING_TOP],
    [0.4, PILING_TOP + 0.08],
    [1.6, TIDAL + 1.82],
    [3.0, TIDAL + 2.26],
    [4.25, GROUND - 0.06],
    [SLOPE_BACK, GROUND + 0.03],
    [SLOPE_BACK + 0.8, GROUND - 0.02],
  ];

  const TINT = {
    bush: [0.22, 0.36, 0.31],
    hedge: [0.27, 0.4, 0.24],
    conifer: [0.28, 0.34, 0.19],
  };
  /** Hue, saturation and lightness of the scrub over the bank: nettle and bramble greens, some in deep shade, some dry or silvery. */
  const SCRUB = [
    [0.25, 0.36, 0.26],
    [0.27, 0.34, 0.19],
    [0.22, 0.38, 0.29],
    [0.26, 0.3, 0.24],
    [0.21, 0.27, 0.31],
    [0.24, 0.4, 0.23],
  ];
  /** Bigger bushes that stand out of the scrub, each by its z and height. */
  const CLUMPS = [
    [-1084, 2.6],
    [-1118, 2.2],
    [-1158, 3.6],
    [-1162, 3.1],
    [-1206, 2.7],
    [-1228, 3.4],
    [-1260, 2.8],
  ];
  /** Colours of the long grass and nettles. */
  const BLADES = [0x5f7a34, 0x748a3f, 0x4c652b, 0x8e9450, 0x3f5626];

  /** Share of the bank that is the short ribbed sheet-piling right before the school, from 0 to 1. */
  const pilingShare = ({ z }) => 1 - smoothstep(PILING_START_Z - 1.6, PILING_START_Z + 1.4, z);

  /** Share of the small pale shingle access cut near the middle of the gardens, from 0 to 1. */
  const cutShare = ({ z }) => 1 - smoothstep(0.8, 2.6, Math.abs(z - CUT_MIDDLE_Z));

  /** Share of a few worn places where the earth shows through the scrub, from 0 to 1. */
  const bareShare = ({ x, z }) => smoothstep(0.8, 0.95, patchiness(z, x, 0.16)) * 0.6;

  /** Tell whether a point on the river's edge belongs to Radnor Gardens' bank. */
  const isBankBuiltAt = (x, z) => distanceToPolyline(x, z, EDGE_DOWNSTREAM) < 0.05;

  /** Outline the strip of flat ground that the gentler shaped bank replaces. */
  const groundCuts = [
    (() => {
      const places = setOut(EDGE, 3);
      return [
        ...places.map(({ x, z }) => [x, z]),
        ...places
          .slice()
          .reverse()
          .map((place) => {
            const [x, , z] = pointAt(place, SLOPE_BACK, GROUND);
            return [x, z];
          }),
      ];
    })(),
  ];

  /** Shape one cross-section of the bank, uneven along the natural stretch and recessed at the middle shingle cut. */
  function profileAt(place) {
    const piled = pilingShare(place);
    const natural = 1 - piled;
    const cut = cutShare(place);
    const slump = (patchiness(place.x, place.z, 0.42) - 0.5) * natural;
    const bump = (patchiness(place.z, place.x, 0.85) - 0.5) * natural;
    return NATURAL.map(([out, y], i) => {
      const [baseOut, baseY] = [lerp(out, PILED[i][0], piled), lerp(y, PILED[i][1], piled)];
      const isSlope = i > 1 && i < 6;
      const cutDip = cut * (i === 3 ? 0.28 : i === 4 ? 0.52 : i === 5 ? 0.32 : 0);
      return [baseOut + (isSlope ? slump * 0.55 : 0), baseY + (isSlope ? bump * 0.22 - cutDip : 0)];
    });
  }

  /** Rows of points up the bank between each pair of the cross-section's corners. */
  const ROWS_BETWEEN = 4;
  /** Metres that one repeat of the ground's texture covers. */
  const TILE = 2.6;
  const SOIL = {
    silt: new THREE.Color(0x4e4637),
    earth: new THREE.Color(0x6e6048),
    weeds: new THREE.Color(0x55652f),
    turf: new THREE.Color(0x7d9444),
    shingle: new THREE.Color(0x94886d),
    capping: new THREE.Color(0x6b6455),
  };

  /** Find the colour of the ground at a point on the bank, each kind running softly into the next. */
  function colorAt(place, [x, y, z], out) {
    const [piled, cut] = [pilingShare(place), cutShare(place)];
    const ragged = (patchiness(x + y, z - y, 2.1) - 0.5) * 0.7;
    const color = SOIL.silt
      .clone()
      .lerp(SOIL.earth, smoothstep(0.1, 0.9, y - TIDAL + ragged * 0.5));
    const isGrown = smoothstep(0.35, 0.65, patchiness(x, z + y * 1.4, 0.9) + (y - TIDAL) * 0.12);
    color.lerp(SOIL.weeds, isGrown * smoothstep(0.35, 1.1, y - TIDAL + ragged));
    color.lerp(SOIL.shingle, cut * (1 - smoothstep(1.2, 2.2, out)) * 0.75);
    color.lerp(SOIL.capping, piled * (1 - smoothstep(0.3, 0.7, out)));
    color.lerp(SOIL.turf, smoothstep(1.2, 2.1, out + ragged * 0.6));
    return color.multiplyScalar(0.88 + patchiness(z, x, 1.3) * 0.24);
  }

  /** Paint a tile of crumbly ground under short growth: dabs of light and shade that run over its sides, so that it repeats unseen. */
  function createGroundTexture(random) {
    return util.canvasTexture(
      256,
      256,
      (context, w, h) => {
        context.fillStyle = "#cfcfc8";
        context.fillRect(0, 0, w, h);
        for (let i = 0; i < 2600; i++) {
          const [x, y] = [random() * w, random() * h];
          const [long, wide] = [2 + random() * 7, 1 + random() * 2.5];
          const turn = random() * Math.PI;
          context.fillStyle =
            random() < 0.55
              ? `rgba(60,58,44,${0.1 + random() * 0.25})`
              : `rgba(255,255,240,${0.1 + random() * 0.3})`;
          for (const dx of [-w, 0, w])
            for (const dy of [-h, 0, h]) {
              context.beginPath();
              context.ellipse(x + dx, y + dy, long, wide, turn, 0, Math.PI * 2);
              context.fill();
            }
        }
      },
      { repeat: true },
    );
  }

  /** Build the bank's surface as one smooth sheet, a little lumpy where it is natural. */
  function createBankMesh() {
    const [positions, uvs, colors, indices] = [[], [], [], []];
    const places = setOut(EDGE, 0.45);
    let along = 0;
    places.forEach((place, row) => {
      if (row) along += Math.hypot(place.x - places[row - 1].x, place.z - places[row - 1].z);
      const profile = profileAt(place);
      const natural = 1 - pilingShare(place);
      const count = (profile.length - 1) * ROWS_BETWEEN + 1;
      let up = 0;
      let last = profile[0];
      for (let column = 0; column < count; column++) {
        const corner = Math.min(profile.length - 2, Math.floor(column / ROWS_BETWEEN));
        const share = column / ROWS_BETWEEN - corner;
        const out = lerp(profile[corner][0], profile[corner + 1][0], share);
        const flat = lerp(profile[corner][1], profile[corner + 1][1], share);
        const isSlope = smoothstep(0, 0.4, out) * (1 - smoothstep(1.6, 2.2, out));
        const lump = (patchiness(place.x + out, place.z - flat, 1.7) - 0.5) * 0.22;
        const point = pointAt(place, out, flat + lump * isSlope * natural);
        up += Math.hypot(out - last[0], flat - last[1]);
        last = [out, flat];
        positions.push(...point);
        uvs.push(along / TILE, up / TILE);
        colors.push(...colorAt(place, point, out).toArray());
        if (!row || !column) continue;
        const next = row * count + column;
        const here = next - count;
        indices.push(here - 1, here, next - 1, next - 1, here, next);
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return createMesh(geometry, { map: createGroundTexture(seededRandom(1760)) });
  }

  /** Build the short dark ribbed sheet-piling right before Radnor House School and close both bank ends against neighbouring walls. */
  function createPilingAndCheeks() {
    const places = setOut(EDGE, 0.95);
    const parts = [];
    const piledPlaces = places.filter((place) => place.z <= PILING_START_Z);
    for (let i = 1; i < piledPlaces.length; i++) {
      const [a, b] = [piledPlaces[i - 1], piledPlaces[i]];
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      if (length < 0.05) continue;
      const angle = Math.atan2(b.x - a.x, b.z - a.z);
      const [midX, midZ] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
      const [riverX, riverZ] = [-a.outX, -a.outZ];
      const height = PILING_TOP - (TIDAL - 1.1);
      const midY = TIDAL - 1.1 + height / 2;
      parts.push(
        {
          geometry: boxAt(0.14, height, length + 0.04, midX, midY, midZ, angle),
          color: 0x4d483e,
        },
        {
          geometry: boxAt(
            0.2,
            0.1,
            length + 0.04,
            midX + riverX * 0.02,
            PILING_TOP + 0.03,
            midZ + riverZ * 0.02,
            angle,
          ),
          color: 0x676156,
        },
      );
      const ribs = Math.max(1, Math.round(length / 0.55));
      for (let r = 0; r < ribs; r++) {
        const share = (r + 0.5) / ribs;
        const rx = lerp(a.x, b.x, share) + riverX * 0.09;
        const rz = lerp(a.z, b.z, share) + riverZ * 0.09;
        parts.push({
          geometry: boxAt(0.08, height, 0.24, rx, midY, rz, angle),
          color: r % 2 ? 0x5c564b : 0x555046,
        });
      }
    }
    for (const [place, color] of [
      [places[0], 0x767264],
      [places[places.length - 1], 0x857f70],
    ]) {
      const profile = profileAt(place).slice(1, -1);
      const angle = Math.atan2(place.outX, place.outZ);
      const [topX, , topZ] = pointAt(place, SLOPE_BACK / 2, GROUND);
      const foot = Math.min(...profile.map(([, y]) => y));
      const height = GROUND - foot;
      parts.push({
        geometry: boxAt(0.28, height, SLOPE_BACK, topX, foot + height / 2, topZ, angle),
        color,
      });
    }
    const mesh = new THREE.Mesh(
      mergeParts(parts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 }),
    );
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  /** Find a place on the natural bank's surface, by metres inland of the water's edge. */
  function onBank(place, out) {
    const profile = profileAt(place);
    const next = Math.max(
      1,
      profile.findIndex(([at]) => at >= out),
    );
    const [[fromOut, fromY], [toOut, toY]] = [profile[next - 1], profile[next]];
    return pointAt(place, out, lerp(fromY, toY, (out - fromOut) / (toOut - fromOut)));
  }

  /** Grow long grass and nettles through the scrub, thickest along the edge of the lawn, with some trailing at the water. */
  function createGrassMesh() {
    const random = seededRandom(1762);
    const piles = new Map(BLADES.map((color) => [color, []]));
    for (const place of setOut(EDGE, 0.16)) {
      if (pilingShare(place) > 0.5 || cutShare(place) > 0.5) continue;
      for (const [from, to, tall, chance] of [
        [1.5, 2.5, 0.4, 1],
        [0.8, 1.6, 0.45, 1],
        [0.4, 1, 0.45, 0.9],
        [0.1, 0.5, 0.4, 0.7],
      ]) {
        if (random() > chance) continue;
        const [x, y, z] = onBank(place, lerp(from, to, random()));
        for (let blade = 0; blade < 7; blade++) {
          const turn = random() * Math.PI * 2;
          const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
          const [bx, bz] = [x + (random() - 0.5) * 0.3, z + (random() - 0.5) * 0.3];
          const height = tall * (0.55 + random() * 0.7);
          const lean = height * (0.15 + random() * 0.5);
          piles.get(BLADES[Math.floor(random() * BLADES.length)]).push(
            ...[
              [bx - dz * 0.025, y - 0.08, bz + dx * 0.025],
              [bx + dz * 0.025, y - 0.08, bz - dx * 0.025],
              [bx + dx * lean, y + height, bz + dz * lean],
            ].flat(),
          );
        }
      }
    }
    const parts = [...piles].map(([color, positions]) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      const upward = positions.map((_, i) => (i % 3 === 1 ? 1 : 0));
      geometry.setAttribute("normal", new THREE.Float32BufferAttribute(upward, 3));
      return { geometry, color };
    });
    const mesh = new THREE.Mesh(
      mergeParts(parts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }),
    );
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Cover the natural bank in scrub at one place: a row of it hanging over the water, and another up to the lawn. */
  function scrubAt(place, random) {
    const cover = 1 - bareShare(place);
    const swell = 0.75 + patchiness(place.x, place.z, 0.3) * 0.6;
    return [
      { from: -0.1, to: 0.4, height: 1.25, breadth: 2 },
      { from: 0.8, to: 1.5, height: 1.25, breadth: 2.1 },
    ]
      .filter(() => random() < 0.12 + cover * 0.86)
      .map(({ from, to, height, breadth }) => {
        const [x, y, z] = onBank(place, lerp(from, to, random()));
        return {
          species: "shrub",
          x,
          z,
          y: y - 0.25,
          height: height * swell * (0.8 + random() * 0.45),
          breadth: breadth * (0.8 + random() * 0.4),
          tint: SCRUB[Math.floor(random() * SCRUB.length)],
        };
      });
  }

  /**
   * List the low scrubby bankside vegetation, the clipped hedge behind the short piling by the school, and the tall dark conifer
   * standing near the middle of Radnor Gardens.
   * @returns {object[]} Plants to add to Radnor reach's overgrowth layer.
   */
  function listPlants() {
    const random = seededRandom(1761);
    const places = setOut(EDGE, 0.9);
    const plants = [];
    for (const place of places) {
      if (place.z <= PILING_START_Z) {
        if (random() < 0.72) {
          const [hx, , hz] = pointAt(place, 3.6, GROUND);
          plants.push({
            species: "shrub",
            x: hx + (random() - 0.5) * 0.35,
            z: hz + (random() - 0.5) * 0.35,
            y: GROUND - 0.15,
            height: 1.55 + random() * 0.35,
            breadth: 1.6,
            tint: TINT.hedge,
            staysGreen: true,
          });
        }
        if (random() < 0.28) {
          const [bx, , bz] = pointAt(place, 1.6 + random() * 0.8, PILING_TOP);
          plants.push({
            species: "shrub",
            x: bx,
            z: bz,
            y: PILING_TOP + 0.1,
            height: 0.9 + random() * 0.8,
            breadth: 1.3 + random() * 0.5,
            tint: TINT.bush,
          });
        }
        continue;
      }
      if (cutShare(place) > 0.35) continue;
      plants.push(...scrubAt(place, random));
    }
    for (const [at, height] of CLUMPS) {
      const place = places.reduce((near, one) =>
        Math.abs(one.z - at) < Math.abs(near.z - at) ? one : near,
      );
      const [x, y, z] = onBank(place, 0.9);
      plants.push({
        species: "shrub",
        x,
        z,
        y: y - 0.4,
        height,
        breadth: height * 1.25,
        tint: SCRUB[Math.floor(random() * SCRUB.length)],
      });
    }
    plants.push(
      {
        species: "pine",
        x: -817,
        z: -1168,
        y: GROUND,
        height: 15.5,
        tint: TINT.conifer,
        staysGreen: true,
      },
      {
        species: "oak",
        x: -822,
        z: -1220,
        y: GROUND,
        height: 10.5,
        tint: TINT.hedge,
        staysGreen: true,
      },
      { species: "willow", x: -808.5, z: -1246, y: GROUND - 0.3, height: 14.5, breadth: 15 },
    );
    return plants;
  }

  /**
   * Build the shaped Radnor Gardens bank and the short sheet-piled retaining edge by the school.
   * @returns {THREE.Group} The shaped bank and piling trim.
   */
  function build() {
    const group = new THREE.Group();
    group.name = "radnor-gardens-bank";
    group.add(createBankMesh(), createGrassMesh(), createPilingAndCheeks());
    return group;
  }

  return { isBankBuiltAt, groundCuts, listPlants, build };
})();
