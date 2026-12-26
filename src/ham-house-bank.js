/*
 * The Ham bank past Ham House, after photographs from the car park, its slipway and the ferry's landing: a short slope of stone pitching
 * with a rounded coping upstream of the slipway, mats of broad-leaved butterbur over it and the grass behind, rough grass elsewhere, a big
 * sallow over the water past the quay, and slender trees by the car park. The photographs are from early spring, so the trees are put in
 * leaf here.
 */
WeirPool.hamHouseBank = (() => {
  const { util, world, shapedBanks, hamHouseSlip } = WeirPool;
  const { seededRandom, lerp, clamp, toPoints, boxAt } = util;
  const { setOut, pointAt, layOver, heightOn, patchiness, createMesh } = shapedBanks;
  const { ground: GROUND, tidal: TIDAL } = world.LEVELS;
  const TINT = {
    sallow: [0.165, 0.46, 0.4],
    olive: [0.2, 0.32, 0.29],
    deep: [0.27, 0.4, 0.23],
    fresh: [0.23, 0.42, 0.36],
    grass: [0.21, 0.38, 0.33],
    straw: [0.15, 0.36, 0.42],
  };
  const LEAVES = [0x55713c, 0x64804c, 0x4b6535, 0x7b9464, 0x5d7a48, 0x8da07a];
  /** The Ham bank's edge in the map data runs upstream between these two places. */
  const BANK = { from: 679, to: 41 };
  /** Stretches of the bank where the butterbur is thick, by x, with how many clumps there are in each and how far back it goes. */
  const THICKETS = [
    { from: 62, to: 109.6, clumps: 1900, back: 8.5 },
    { from: 133.6, to: 158, clumps: 220, back: 3.6 },
    { from: 440, to: 458.5, clumps: 260, back: 5 },
    { from: 463.6, to: 486, clumps: 200, back: 5.6 },
  ];
  /** Metres that the bank's top lies back from the water's edge, and how high its foot is. */
  const SLOPE = { width: 2.4, foot: 0.6 };
  /**
   * The pitched bank upstream of the slipway: the stretches that take the place of plain earth, by x, and its height by metres inland of
   * the water's edge. Its coping is a line of rounded kerb stones.
   */
  const PITCHED = { from: 61.6, to: 109.9 };
  const PITCHING = [
    [-2, TIDAL - 1.1],
    [-0.4, TIDAL + 0.1],
    [0.15, TIDAL + 0.85],
    [0.7, TIDAL + 1.65],
    [1.2, TIDAL + 2.3],
    [1.6, GROUND - 0.02],
    [2.5, GROUND + 0.03],
  ];
  const STONES = [0x4d4a38, 0x575340, 0x474836, 0x3d4229, 0x5d5846];
  const COPING = { back: 1.72, radius: 0.24, color: 0xb1a894 };
  /** The old outfall in it: its middle by x, and half its width. */
  const NOTCH = { x: 90, half: 0.75 };

  /** Describe a plant in full leaf from its kind, place, height, breadth, foot (the ground if left out) and colour. */
  const grow = ([species, x, z, height, breadth, tint, y = GROUND]) => ({
    species,
    x,
    z,
    height,
    breadth,
    y,
    tint,
    staysGreen: true,
  });

  /** List the river's edge along the Ham bank, running downstream so that the land is on its right. */
  function traceEdge() {
    const outline = toPoints(WeirPool.REACH_DATA["ham-house"].water);
    const start = outline.findIndex(([x, z]) => x > BANK.from - 1 && z > -1910);
    return outline
      .slice(start)
      .filter(([x]) => x >= BANK.to - 1)
      .toReversed();
  }

  /** Find a place on the bank from its x and how many metres it is back from the water's edge, with the direction that the edge runs in. */
  function onBank(edge, x, back) {
    const next = clamp(
      edge.findIndex(([edgeX]) => edgeX >= x),
      1,
      edge.length - 1,
    );
    const [[ax, az], [bx, bz]] = [edge[next - 1], edge[next]];
    const length = Math.hypot(bx - ax, bz - az);
    const [dirX, dirZ] = [(bx - ax) / length, (bz - az) / length];
    const share = (x - ax) / (bx - ax);
    return {
      x: x - dirZ * back,
      z: lerp(az, bz, share) + dirX * back,
      y: lerp(SLOPE.foot, GROUND, clamp(back / SLOPE.width, 0, 1)),
      dirX,
      dirZ,
    };
  }

  /** List places along the pitched stretch of the bank, running downstream. */
  function setOutPitching() {
    const { from, to } = PITCHED;
    const edge = traceEdge();
    const ends = [from, to].map((x) => onBank(edge, x, 0)).map(({ x, z }) => [x, z]);
    return setOut([ends[0], ...edge.filter(([x]) => x > from && x < to), ends[1]], 0.45);
  }
  const isInNotch = ({ x }) => Math.abs(x - NOTCH.x) < NOTCH.half;

  /** Lay the bank's stone pitching, dark with soil and what grows in it. */
  function pitchingGeometry() {
    const random = seededRandom(1700);
    const rows = setOutPitching().map((place) =>
      PITCHING.map(([out, y], i) => {
        const isRough = i > 0 && i < PITCHING.length - 2;
        const sunk = isInNotch(place) && i > 1 && i < PITCHING.length - 1 ? 0.5 : 0;
        return pointAt(place, out, y - sunk + (isRough ? (random() - 0.5) * 0.12 : 0));
      }),
    );
    return layOver(rows, (row, column) =>
      column === PITCHING.length - 2 ? 0x5f7036 : STONES[Math.floor(random() * STONES.length)],
    );
  }

  /** Lay the coping's rounded stones end to end, some of them sunk, buried or gone. */
  function copingParts() {
    const random = seededRandom(1701);
    const places = setOutPitching();
    const parts = [];
    for (let i = 0; i < places.length - 1;) {
      const step = Math.min(places.length - 1, i + 2 + Math.floor(random() * 3));
      const [from, to] = [places[i], places[step]];
      const [roll, sink, shade] = [random(), random() * 0.09, random() * 0.1 - 0.05];
      i = step;
      if (roll < 0.14 || isInNotch(from) || isInNotch(to)) continue;
      const [a, b] = [from, to].map((place) => pointAt(place, COPING.back, GROUND - 0.03 - sink));
      const length = Math.hypot(b[0] - a[0], b[2] - a[2]) - 0.05;
      parts.push({
        geometry: new THREE.CylinderGeometry(
          COPING.radius,
          COPING.radius,
          length,
          8,
          1,
          false,
          0,
          Math.PI,
        )
          .rotateZ(Math.PI / 2)
          .rotateX(-Math.PI / 2)
          .scale(1, 0.8, 1.15)
          .rotateY(-Math.atan2(b[2] - a[2], b[0] - a[0]))
          .translate((a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2),
        color: new THREE.Color(COPING.color).offsetHSL(0, 0, shade).getHex(),
      });
    }
    return parts;
  }

  /** Build the old outfall: a flat stone at the top between two sloping cheeks, with steps down to the water. */
  function notchParts() {
    const place = onBank(traceEdge(), NOTCH.x, 0);
    const [turn, pitch] = [Math.atan2(-place.dirZ, place.dirX), 0.86];
    const stand = (geometry, color) => ({
      geometry: geometry.rotateY(turn).translate(place.x, 0, place.z),
      color,
    });
    return [
      stand(boxAt(1.9, 0.12, 1.5, 0, GROUND, 2.35), 0x9d998c),
      ...[-1, 1].map((side) =>
        stand(
          new THREE.BoxGeometry(0.22, 0.34, 2.9)
            .rotateX(-pitch)
            .translate(side * (NOTCH.half + 0.02), TIDAL + 1.45, 0.62),
          0x8b8573,
        ),
      ),
      ...[0, 1, 2, 3, 4].map((step) =>
        stand(boxAt(1.4, 0.5, 0.5, 0, TIDAL + 0.1 + step * 0.46, 0.1 + step * 0.36), 0x5b5848),
      ),
    ];
  }

  /** Build the pitched bank with its coping and outfall. */
  const buildPitching = () => [
    createMesh(pitchingGeometry()),
    createMesh(util.mergeParts([...copingParts(), ...notchParts()]), { roughness: 0.9 }),
  ];

  /** Outline the painted ground that the pitched bank takes the place of. */
  function outlinePitching() {
    const places = setOutPitching();
    const reach = PITCHING[PITCHING.length - 1][0] - 0.05;
    const lineAt = (out) => places.map((place) => pointAt(place, out, 0)).map(([x, , z]) => [x, z]);
    return [...lineAt(-1), ...lineAt(reach).toReversed()];
  }

  /** Shape a clump of butterbur: broad leaves with a point, held out at all heights and tilted to the light. */
  function shapeButterbur() {
    const random = seededRandom(1672);
    const rim = [
      [0, -0.12],
      [0.62, -0.5],
      [0.8, 0.25],
      [0, 1.05],
      [-0.8, 0.25],
      [-0.62, -0.5],
    ];
    const [positions, colors] = [[], []];
    for (let leaf = 0; leaf < 9; leaf++) {
      const [turn, size] = [leaf * 2.4 + random() * 0.8, lerp(0.09, 0.17, random())];
      const [reach, height] = [lerp(0.03, 0.33, random()), lerp(0.06, 0.3, random())];
      const geometry = new THREE.BufferGeometry();
      const triangles = [
        [0, 2, 1],
        [0, 3, 2],
        [0, 4, 3],
        [0, 5, 4],
      ];
      geometry.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(
          triangles.flat().flatMap((i) => [rim[i][0] * size, 0, rim[i][1] * size]),
          3,
        ),
      );
      geometry
        .rotateX(lerp(-0.1, 0.8, random()))
        .rotateY(turn)
        .translate(Math.sin(turn) * reach, height, Math.cos(turn) * reach);
      positions.push(...geometry.attributes.position.array);
      const shade = lerp(0.55, 1, clamp((height - 0.05) / 0.22, 0, 1));
      for (let i = 0; i < triangles.length * 3; i++) colors.push(shade, shade, shade);
    }
    const clump = new THREE.BufferGeometry();
    clump.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    clump.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    clump.computeVertexNormals();
    return clump;
  }

  /** Choose where the butterbur grows: in mats, thickest upstream and over the bank's edge, with grass showing between them. */
  function placeButterbur() {
    const random = seededRandom(1673);
    const edge = traceEdge();
    return THICKETS.flatMap(({ from, to, clumps, back }) =>
      Array.from({ length: clumps }, () => {
        const isOnEdge = random() < (from === THICKETS[0].from ? 0.55 : 0.4);
        const x = lerp(from, to, isOnEdge ? random() : random() ** 1.25);
        const inland = isOnEdge ? lerp(0.15, 2.3, random()) : lerp(1.9, back, random());
        const roll = random();
        const spot = onBank(edge, x, inland);
        const isBare = !isOnEdge && patchiness(spot.x, spot.z, 0.8) < 0.36 + roll * 0.2;
        if (isBare || Math.abs(x - NOTCH.x) < NOTCH.half + 0.15) return null;
        const y = from === THICKETS[0].from ? heightOn(PITCHING, inland) : spot.y;
        return { ...spot, y, size: lerp(0.65, 1.25, random()), turn: random() * Math.PI * 2 };
      }),
    ).filter(Boolean);
  }

  /** Cover the bank with butterbur. It casts no shadows, being so near the ground, and is drawn as one mesh of many copies of a clump. */
  function buildButterbur() {
    const random = seededRandom(1674);
    const spots = placeButterbur();
    const mesh = new THREE.InstancedMesh(
      shapeButterbur(),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.75,
        side: THREE.DoubleSide,
      }),
      spots.length,
    );
    const [matrix, up, turn, lean] = [
      new THREE.Matrix4(),
      new THREE.Vector3(0, 1, 0),
      new THREE.Quaternion(),
      new THREE.Quaternion(),
    ];
    spots.forEach((spot, i) => {
      const isOnSlope = spot.y < GROUND - 0.05;
      lean.setFromAxisAngle(new THREE.Vector3(spot.dirX, 0, spot.dirZ), isOnSlope ? -0.6 : 0);
      turn.setFromAxisAngle(up, spot.turn);
      matrix.compose(
        new THREE.Vector3(spot.x, spot.y - 0.02, spot.z),
        lean.multiply(turn),
        new THREE.Vector3(spot.size, spot.size, spot.size),
      );
      mesh.setMatrixAt(i, matrix);
      const leaf = new THREE.Color(LEAVES[Math.floor(random() * LEAVES.length)]);
      mesh.setColorAt(i, leaf.offsetHSL(0, 0, random() * 0.06 - 0.03));
    });
    mesh.computeBoundingSphere();
    mesh.name = "butterbur";
    mesh.receiveShadow = true;
    mesh.userData.staysApart = true;
    return mesh;
  }

  /** Set tufts of rough grass along the top of the bank and a little way down it, in tussocks, clear of the slipway and the ferry's steps. */
  function roughGrass() {
    const random = seededRandom(1637);
    const edge = traceEdge();
    const drive = { centre: 327, halfWidth: 10 };
    const isBare = (x) => (x > PITCHED.from && x < hamHouseSlip.PATCH.to) || (x > 458 && x < 466.8);
    return Array.from({ length: 1000 }, () => {
      const x = lerp(BANK.to, BANK.from, random());
      const [back, roll, size, breadth] = [lerp(1.5, 3.1, random()), random(), random(), random()];
      if (isBare(x)) return null;
      const spot = onBank(edge, x, back);
      const byDrive = Math.abs(x - drive.centre) < drive.halfWidth;
      const tussock = byDrive ? 0.2 : 0.8 + 0.3 * Math.sin(x * 0.9) + 0.2 * Math.sin(x * 2.3);
      return grow([
        "reeds",
        spot.x,
        spot.z,
        lerp(0.35, 0.75, size) * tussock,
        lerp(0.6, 1.2, breadth),
        roll < 0.86 ? TINT.grass : TINT.straw,
        spot.y - 0.05,
      ]);
    }).filter(Boolean);
  }

  /** The big rounded sallow over the water past the quay with bushes before it, and those at the foot of the tree by the landing. */
  const BUSHES = [
    ["shrub", 135.6, -1742.2, 1.8, 3.4, TINT.olive, 1.4],
    ["shrub", 139.4, -1743.4, 2.8, 5, TINT.olive, 0.7],
    ["shrub", 143.6, -1744.4, 4.4, 7, TINT.sallow, 0.4],
    ["oak", 149.6, -1744.6, 8.4, 10.5, TINT.sallow, 0.2],
    ["shrub", 155.4, -1745.6, 5, 8, TINT.sallow, 0.3],
    ["shrub", 452.4, -1822.6, 1.9, 2.8, TINT.fresh, 1.6],
    ["shrub", 455.2, -1822, 1.2, 1.9, TINT.deep, 2],
    ["shrub", 470, -1827.4, 1.2, 2.2, TINT.olive, 1.8],
  ];
  /** Slender trees along the car park's near side, and the broad ones past its end. */
  const TREES = [
    ["ash", 90, -1724.6, 8.5, 3.4, TINT.fresh],
    ["ash", 101.5, -1725.4, 9.5, 3.6, TINT.fresh],
    ["ash", 111, -1726.2, 8, 3.2, TINT.olive],
    ["ash", 138.5, -1728.2, 9.5, 3.8, TINT.fresh],
    ["oak", 162, -1726.5, 13.5, 17, TINT.olive],
    ["oak", 173.5, -1724, 15, 17, TINT.deep],
    ["oak", 186, -1727, 13, 16, TINT.olive],
  ];

  const listOvergrowth = () => [...[...TREES, ...BUSHES].map(grow), ...roughGrass()];

  return {
    listOvergrowth,
    /** Tell whether the bank's edge is built here, or by the slipway, given x and z. */
    isBuiltAt: (x, z) => z > -1780 && x > PITCHED.from && x < hamHouseSlip.PATCH.to - 0.3,
    outlinePitching,
    build: () => [...buildPitching(), buildButterbur()],
  };
})();
