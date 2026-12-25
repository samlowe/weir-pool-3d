/*
 * Boats that people live aboard, and others about a boatyard: boarded cabins on flat hulls, of one floor or two, old barges with a
 * wheelhouse aft, narrowboats, workboats and dinghies. This is loaded before the world is built, as their space is needed for that.
 */
WeirPool.houseboats = (() => {
  const { boxAt, rodBetween, mergeParts } = WeirPool.util;
  const [GLASS, WHITE, TAR, STEEL, VARNISH] = [0x32414a, 0xf0efe9, 0x24262a, 0x9aa1a3, 0x7d5532];
  /** Beam in metres of each kind. */
  const BEAMS = { cabin: 3.4, tall: 3.8, barge: 3.9, narrowboat: 2.1, workboat: 3.4, dinghy: 1.2 };

  /** Build windows with white frames down both sides of a cabin. */
  function windowParts({ from, to, half, middle, height, count }) {
    const spacing = (to - from) / count;
    return Array.from({ length: count }, (_, i) => {
      const [z, long] = [from + spacing * (i + 0.5), i % 3 === 1 ? 1.5 : 0.85];
      return [
        {
          geometry: boxAt(half * 2 + 0.05, height + 0.14, long + 0.14, 0, middle, z),
          color: WHITE,
        },
        { geometry: boxAt(half * 2 + 0.09, height, long, 0, middle, z), color: GLASS },
      ];
    }).flat();
  }

  /** Fence a roof with white rails, and stand tubs of plants on it. */
  function terraceParts({ from, to, half, height }) {
    const parts = [];
    const corners = [
      [-half, from],
      [half, from],
      [half, to],
      [-half, to],
    ];
    corners.forEach(([x, z], i) => {
      const [nextX, nextZ] = corners[(i + 1) % 4];
      for (const y of [0.5, 0.95])
        parts.push({
          geometry: rodBetween([x, height + y, z], [nextX, height + y, nextZ], 0.03, 4),
          color: WHITE,
        });
      const posts = Math.max(1, Math.round(Math.hypot(nextX - x, nextZ - z) / 1.7));
      for (let post = 0; post < posts; post++) {
        const share = post / posts;
        const [postX, postZ] = [x + (nextX - x) * share, z + (nextZ - z) * share];
        parts.push({
          geometry: rodBetween([postX, height, postZ], [postX, height + 0.95, postZ], 0.03, 4),
          color: WHITE,
        });
      }
    });
    for (let z = from + 0.8, i = 0; z < to - 0.6; z += 1.5, i++) {
      const x = (i % 2 ? 1 : -1) * (half - 0.45);
      const size = 0.38 + (i % 3) * 0.1;
      parts.push(
        { geometry: boxAt(0.5, 0.36, 0.5, x, height + 0.2, z), color: 0x8a6a4a },
        {
          geometry: new THREE.IcosahedronGeometry(size, 1).translate(x, height + 0.6, z),
          color: [0x55753a, 0x6f8a45, 0x41602f][i % 3],
        },
      );
    }
    return parts;
  }

  /** Stretch striped awnings on poles over part of a roof. */
  function awningParts({ from, to, half, height }) {
    const middle = (from + to) / 2;
    return [
      ...[-0.8, 0.8].flatMap((side) => [
        {
          geometry: boxAt(half * 2, 0.05, 2.4, 0, height + 2.05, middle + side * 1.7),
          color: side < 0 ? 0xe6dcc6 : 0xd3d6d4,
        },
        ...[-half, half].map((x) => ({
          geometry: rodBetween(
            [x, height, middle + side * 2.7],
            [x, height + 2.05, middle + side * 2.7],
            0.035,
            4,
          ),
          color: STEEL,
        })),
      ]),
      { geometry: boxAt(half * 1.5, 1.5, 2, 0, height + 0.75, middle), color: 0x9a6236 },
    ];
  }

  /**
   * Build a flat hull with a boarded cabin, and a stove pipe.
   * @param {object} boat Its length, kind and colours, as for moor. A tall one has two floors. Others may have a smaller cabin on the
   *   roof, by the share of the length that it starts and ends at (upper) and its own colour (upperColor), a railed terrace there
   *   (hasTerrace), and awnings over that (hasAwning).
   * @returns {{geometry: THREE.BufferGeometry, color: number}[]} The parts.
   */
  function cabinParts({ length, kind, color, roof, upper, upperColor, hasTerrace, hasAwning }) {
    const beam = BEAMS[kind];
    const [deck, storey] = [0.62, 2.25];
    const [from, to] = [-length / 2 + 0.4, length / 2 - 0.9];
    const long = to - from;
    const floors = [{ from, to, width: beam - 0.3, color }];
    if (kind === "tall") floors.push({ from: from + 0.9, to: to - 0.9, width: beam - 0.5, color });
    if (upper)
      floors.push({
        from: from + long * upper[0],
        to: from + long * upper[1],
        width: beam - 0.6,
        color: upperColor,
      });
    const parts = [
      { geometry: boxAt(beam, 1, length, 0, 0.12, 0), color: TAR },
      { geometry: boxAt(beam + 0.06, 0.08, length + 0.06, 0, deck, 0), color: 0x7a6a55 },
      { geometry: boxAt(0.9, 1.9, 0.06, 0, deck + 0.98, to + 0.02), color: GLASS },
    ];
    floors.forEach((floor, i) => {
      const foot = deck + i * (storey + 0.12);
      const [middle, span] = [(floor.from + floor.to) / 2, floor.to - floor.from];
      parts.push(
        {
          geometry: boxAt(floor.width, storey, span, 0, foot + storey / 2, middle),
          color: floor.color,
        },
        {
          geometry: boxAt(floor.width + 0.3, 0.12, span + 0.3, 0, foot + storey + 0.05, middle),
          color: roof,
        },
        ...windowParts({
          from: floor.from + 0.3,
          to: floor.to - 0.3,
          half: floor.width / 2,
          middle: foot + 1.3,
          height: 1,
          count: Math.max(1, Math.floor(span / 2.3)),
        }),
      );
    });
    const roofTop = deck + storey + 0.11;
    const top = deck + floors.length * (storey + 0.12);
    const pipeAt = floors[floors.length - 1].from + 0.9;
    parts.push({
      geometry: rodBetween([0.6, top, pipeAt], [0.6, top + 0.8, pipeAt], 0.08, 6),
      color: TAR,
    });
    const terrace = { from: from + 0.1, to: to - 0.1, half: beam / 2 - 0.1, height: roofTop };
    if (hasTerrace) parts.push(...terraceParts(terrace));
    if (hasAwning) parts.push(...awningParts(terrace));
    return parts;
  }

  /**
   * Find how to build level slices of a hull with a rounded bow.
   * @param {number} half Half its beam.
   * @param {number} length Its length.
   * @param {number} taper Metres that its bow narrows over.
   * @returns {(low: number, depth: number, scale: number) => THREE.BufferGeometry} Builds a slice from its height, depth and size.
   */
  function hullSlicer(half, length, taper) {
    const [stern, shoulder, bow] = [-length / 2, length / 2 - taper, length / 2];
    const outline = new THREE.Shape()
      .moveTo(-half * 0.75, -stern)
      .lineTo(half * 0.75, -stern)
      .quadraticCurveTo(half, -stern - 0.4, half, -stern - 1.4)
      .lineTo(half, -shoulder)
      .quadraticCurveTo(half, 0.3 - bow, 0, -bow)
      .quadraticCurveTo(-half, 0.3 - bow, -half, -shoulder)
      .lineTo(-half, -stern - 1.4)
      .quadraticCurveTo(-half, -stern - 0.4, -half * 0.75, -stern);
    return (low, depth, scale) =>
      new THREE.ExtrudeGeometry(outline, { depth, bevelEnabled: false, curveSegments: 5 })
        .rotateX(-Math.PI / 2)
        .scale(scale, 1, scale)
        .translate(0, low, 0);
  }

  /** Build a steel barge with a rounded bow, low hatches, a wheelhouse and a stub mast. */
  function bargeParts({ length, color, roof }) {
    const half = BEAMS.barge / 2;
    const [stern, shoulder, bow] = [-length / 2, length / 2 - 2.6, length / 2];
    const slab = hullSlicer(half, length, 2.6);
    const [hatchFrom, hatchTo, wheelhouse] = [stern + 4.4, shoulder - 0.6, stern + 2.5];
    const [hatch, long] = [(hatchFrom + hatchTo) / 2, hatchTo - hatchFrom];
    const rail = rodBetween([-half * 0.6, 1.6, bow - 1.2], [half * 0.6, 1.6, bow - 1.2], 0.04, 5);
    return [
      { geometry: slab(-0.5, 1.5, 1), color },
      { geometry: slab(0.86, 0.16, 1.012), color: roof },
      { geometry: boxAt(half * 1.5, 0.85, long, 0, 1.4, hatch), color: WHITE },
      { geometry: boxAt(half * 1.56, 0.1, long + 0.1, 0, 1.86, hatch), color: roof },
      ...windowParts({
        from: hatchFrom,
        to: hatchTo,
        half: half * 0.75,
        middle: 1.45,
        height: 0.4,
        count: 4,
      }),
      { geometry: boxAt(half * 1.35, 1.1, 2.6, 0, 1.5, wheelhouse), color: VARNISH },
      { geometry: boxAt(half * 1.3, 0.75, 2.5, 0, 2.4, wheelhouse), color: GLASS },
      { geometry: boxAt(half * 1.55, 0.1, 3, 0, 2.82, wheelhouse), color: WHITE },
      { geometry: rodBetween([0, 1, shoulder], [0, 4.6, shoulder], 0.06, 6), color: VARNISH },
      { geometry: rail, color: STEEL },
    ];
  }

  /** Build a narrowboat with a long low cabin, whose roof carries a few boxes, and an open stern with a tiller. */
  function narrowboatParts({ length, color, roof }) {
    const half = BEAMS.narrowboat / 2;
    const slab = hullSlicer(half, length, 2.2);
    const [from, to] = [-length / 2 + 1.7, length / 2 - 2.6];
    const [middle, long] = [(from + to) / 2, to - from];
    const tiller = rodBetween([0, 1, from - 1.5], [0, 1.5, from - 0.4], 0.03, 5);
    return [
      { geometry: slab(-0.4, 1.1, 1), color: TAR },
      { geometry: slab(0.68, 0.07, 1.01), color: roof },
      { geometry: boxAt(half * 1.66, 0.95, long, 0, 1.2, middle), color },
      { geometry: boxAt(half * 1.74, 0.08, long + 0.2, 0, 1.7, middle), color: roof },
      { geometry: boxAt(0.7, 0.24, 1.1, 0, 1.86, middle + 1.4), color: VARNISH },
      ...windowParts({ from, to, half: half * 0.83, middle: 1.32, height: 0.36, count: 5 }),
      { geometry: tiller, color: STEEL },
    ];
  }

  /** Build a high-sided steel workboat with a deep keel, a wheelhouse forward and rails round an open stern. */
  function workboatParts({ length, color, roof }) {
    const half = BEAMS.workboat / 2;
    const slab = hullSlicer(half, length, length * 0.38);
    const [stern, wheelhouse] = [-length / 2, length * 0.1];
    const parts = [
      { geometry: boxAt(0.3, 0.5, length * 0.7, 0, -0.85, -length * 0.08), color: TAR },
      { geometry: slab(-0.75, 0.55, 0.88), color: TAR },
      { geometry: slab(-0.3, 0.5, 0.96), color: TAR },
      { geometry: slab(0.2, 1, 1), color },
      { geometry: slab(1.18, 0.12, 1.015), color: STEEL },
      { geometry: boxAt(half * 1.4, 1.25, length * 0.34, 0, 1.85, wheelhouse), color: roof },
      { geometry: boxAt(half * 1.34, 0.7, length * 0.32, 0, 2.75, wheelhouse), color: GLASS },
      { geometry: boxAt(half * 1.5, 0.12, length * 0.37, 0, 3.15, wheelhouse), color: WHITE },
      { geometry: rodBetween([0, 3, wheelhouse], [0, 5.4, wheelhouse], 0.04, 5), color: STEEL },
      { geometry: boxAt(1.6, 0.05, 0.05, 0, 4.7, wheelhouse), color: STEEL },
    ];
    for (const side of [-1, 1]) {
      const x = side * half * 0.92;
      const ends = [stern + 0.4, -length * 0.1];
      for (const y of [1.75, 2.15])
        parts.push({
          geometry: rodBetween([x, y, ends[0]], [x, y, ends[1]], 0.025, 4),
          color: STEEL,
        });
      for (const z of ends)
        parts.push({ geometry: rodBetween([x, 1.2, z], [x, 2.15, z], 0.025, 4), color: STEEL });
    }
    return parts;
  }

  /** Build an open dinghy or canoe with thwarts. */
  function dinghyParts({ length, color, roof }) {
    const half = BEAMS.dinghy / 2;
    const slab = hullSlicer(half, length, length * 0.45);
    return [
      { geometry: slab(-0.12, 0.3, 0.86), color },
      { geometry: slab(0.18, 0.16, 1), color },
      { geometry: slab(0.3, 0.06, 0.88), color: 0x4a4038 },
      ...[-0.2, 0.12].map((share) => ({
        geometry: boxAt(half * 1.7, 0.05, 0.24, 0, 0.38, length * share),
        color: roof,
      })),
    ];
  }

  const BUILDERS = {
    cabin: cabinParts,
    tall: cabinParts,
    barge: bargeParts,
    narrowboat: narrowboatParts,
    workboat: workboatParts,
    dinghy: dinghyParts,
  };

  /**
   * Build a boat's parts about the middle of its waterline, with its bow along +Z.
   * @param {object} boat Its length, kind and colours, as for moor.
   * @returns {{geometry: THREE.BufferGeometry, color: number}[]} The parts.
   */
  const partsOf = (boat) => BUILDERS[boat.kind](boat);

  /**
   * Moor houseboats at the tide's level, all in one mesh.
   * @param {object[]} boats Each with x and z, its angle, its length in metres, its kind (one that BEAMS has), the color of its walls or
   *   hull, and that of its roof, and whatever else the builder of its kind takes.
   * @returns {THREE.Mesh} The boats.
   */
  function moor(boats) {
    const parts = boats.flatMap((boat) =>
      partsOf(boat).map(({ geometry, color }) => ({
        geometry: geometry
          .rotateY(boat.angle)
          .translate(boat.x, WeirPool.world.LEVELS.tidal, boat.z),
        color,
      })),
    );
    const mesh = new THREE.Mesh(
      mergeParts(parts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
    );
    mesh.name = "houseboats";
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  return { BEAMS, partsOf, moor };
})();
