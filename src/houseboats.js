/*
 * Boats that people live aboard, and others about a boatyard: boarded cabins on flat hulls, of one floor or two, old barges with a
 * wheelhouse aft, narrowboats, workboats of several sorts, dinghies, an open boat of lapped planks, motor boats under covers, an old
 * lighter, and a motor cruiser with a flying bridge. This is loaded before the world is built, as their space is needed for that.
 */
WeirPool.houseboats = (() => {
  const { boxAt, rodBetween, mergeParts } = WeirPool.util;
  const [GLASS, WHITE, TAR, STEEL, VARNISH] = [0x32414a, 0xf0efe9, 0x24262a, 0x9aa1a3, 0x7d5532];
  /** Beam in metres of each kind. */
  const BEAMS = {
    cabin: 3.4,
    tall: 3.8,
    barge: 4.3,
    narrowboat: 2.1,
    workboat: 3.4,
    dinghy: 1.2,
    liveaboard: 4.3,
    launch: 2.1,
    covered: 2.5,
    flybridge: 3.8,
    lighter: 3.4,
    yardboat: 2.9,
    clinker: 1.9,
    railed: 2.6,
  };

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

  /** Fence a roof with rails, white unless told otherwise, and stand tubs of plants on it. */
  function terraceParts({ from, to, half, height, trim = WHITE }) {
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
          color: trim,
        });
      const posts = Math.max(1, Math.round(Math.hypot(nextX - x, nextZ - z) / 1.7));
      for (let post = 0; post < posts; post++) {
        const share = post / posts;
        const [postX, postZ] = [x + (nextX - x) * share, z + (nextZ - z) * share];
        parts.push({
          geometry: rodBetween([postX, height, postZ], [postX, height + 0.95, postZ], 0.03, 4),
          color: trim,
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

  /** Stand turned posts with round heads up a cabin's sides and over its roof, with white panels between them, under a terrace's rail. */
  function balustradeParts({ from, to, half, foot, height, trim }) {
    const count = 8;
    const bay = (to - from) / count;
    return [-1, 1].flatMap((side) =>
      Array.from({ length: count + 1 }, (_, i) => {
        const [x, z] = [side * (half + 0.04), from + i * bay];
        const post = [
          {
            geometry: boxAt(0.13, height + 1.1 - foot, 0.13, x, (height + 1.1 + foot) / 2, z),
            color: trim,
          },
          {
            geometry: new THREE.IcosahedronGeometry(0.12, 0).translate(x, height + 1.2, z),
            color: trim,
          },
        ];
        if (i === count) return post;
        const panel = (tall, y, tint, out) => ({
          geometry: boxAt(0.04, tall, bay - 0.4, x + side * out, y, z + bay / 2),
          color: tint,
        });
        return [
          ...post,
          panel(0.6, foot + 0.42, WHITE, 0),
          panel(0.34, foot + 0.42, 0xcfc9bb, 0.02),
        ];
      }).flat(),
    );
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

  /** Curve a barn roof over part of a cabin's flat one. */
  function barnRoofParts({ from, to, half, height }) {
    const vault = (radius, long, rise) =>
      new THREE.CylinderGeometry(radius, radius, long, 16)
        .rotateX(Math.PI / 2)
        .scale(1, rise / radius, 1)
        .translate(0, height, (from + to) / 2);
    return [
      { geometry: vault(half, to - from, 1.25), color: 0x8d8a80 },
      { geometry: vault(half - 0.15, to - from + 0.06, 1.1), color: 0x7a5a42 },
    ];
  }

  /** Lash a tarpaulin in humps over what is stowed on part of a roof. */
  function tarpaulinParts({ from, to, half, height }) {
    const count = Math.max(1, Math.round((to - from) / 1.8));
    const long = (to - from) / count;
    return Array.from({ length: count }, (_, i) => {
      const tall = 0.45 + (i % 3) * 0.14;
      return {
        geometry: boxAt(
          half * 1.8,
          tall,
          long - 0.08,
          0,
          height + tall / 2,
          from + (i + 0.5) * long,
        ),
        color: i % 2 ? 0x1f55c8 : 0x2a66d8,
      };
    });
  }

  /** Crowd a roof's edges with shrubs, trailing greenery and flowers. */
  function roofGardenParts({ from, to, half, height }) {
    const greens = [0x4f7a34, 0x6f9444, 0x3d5c2a, 0x82a150];
    const parts = [];
    for (let z = from + 0.3, i = 0; z < to - 0.2; z += 0.62, i++) {
      for (const side of [-1, 1]) {
        const size = 0.24 + ((i * 3 + side + 4) % 4) * 0.08;
        const isFlower = (i + (side > 0 ? 4 : 0)) % 11 === 0;
        parts.push({
          geometry: new THREE.IcosahedronGeometry(size, 0).translate(
            side * (half - 0.25),
            height + size * 0.8,
            z,
          ),
          color: isFlower ? 0xc2486a : greens[(i + side + 4) % greens.length],
        });
      }
    }
    return parts;
  }

  /**
   * Build a flat hull with a boarded cabin, and a stove pipe.
   * @param {object} boat Its length, kind and colours, as for moor. A tall one has two floors. Others may have a smaller cabin on the
   *   roof, by the share of the length that it starts and ends at (upper) and its own colour (upperColor), a railed terrace there
   *   (hasTerrace), awnings over that (hasAwning), a colour for the rails and for posts down its sides (trim), its own beam in
   *   metres (beam) and another colour for its lower floor (lowerColor). Over part of the roof, by the shares of the cabin where it
   *   starts and ends, it may have a curved barn roof (barnRoof) or a tarpaulin (tarpaulin), and it may be crowded with plants
   *   (isPlanted).
   * @returns {{geometry: THREE.BufferGeometry, color: number}[]} The parts.
   */
  function cabinParts({
    length,
    kind,
    color,
    roof,
    upper,
    upperColor,
    hasTerrace,
    hasAwning,
    trim,
    beam: ownBeam,
    lowerColor,
    barnRoof,
    tarpaulin,
    isPlanted,
  }) {
    const beam = ownBeam ?? BEAMS[kind];
    const [deck, storey] = [0.62, 2.25];
    const [from, to] = [-length / 2 + 0.4, length / 2 - 0.9];
    const long = to - from;
    const floors = [{ from, to, width: beam - 0.3, color: lowerColor ?? color }];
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
    const terrace = { from: from + 0.1, to: to - 0.1, half: beam / 2 - 0.1, height: roofTop, trim };
    if (trim)
      for (let post = 0; post <= 4; post++)
        parts.push({
          geometry: boxAt(beam - 0.2, storey, 0.14, 0, deck + storey / 2, from + (long * post) / 4),
          color: trim,
        });
    if (trim) parts.push(...balustradeParts({ ...terrace, foot: deck }));
    if (hasTerrace) parts.push(...terraceParts(terrace));
    if (hasAwning) parts.push(...awningParts(terrace));
    const overTop = ([start, end], half) => ({
      from: from + long * start,
      to: from + long * end,
      half,
      height: top,
    });
    if (barnRoof) parts.push(...barnRoofParts(overTop(barnRoof, beam / 2 - 0.2)));
    if (tarpaulin) parts.push(...tarpaulinParts(overTop(tarpaulin, beam / 2 - 0.3)));
    if (isPlanted) parts.push(...roofGardenParts(terrace));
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

  /**
   * Shape the sides of an old barge: straight for most of its length, round at the bow and stern, and rising towards both.
   * @param {number} half Half its beam.
   * @param {number} length Its length.
   * @returns {object} sheer() gives the height of its side at a place along it, band() builds a strip round both sides, and deck() lays
   *   a floor between them.
   */
  function bargeHull(half, length) {
    const [bowRound, sternRound, count] = [3.6, 2.6, 28];
    const end = length / 2;
    const stations = Array.from(
      { length: count + 1 },
      (_, i) => -Math.cos((i / count) * Math.PI) * end,
    );
    const sheer = (z) => 1.12 + (z > 0 ? 0.62 : 0.4) * Math.abs(z / end) ** 3;
    /** Find half the width at a place along it, narrowing sooner at the ends below the side's top so that they rake. */
    const halfAt = (z, y) => {
      const past = Math.max(
        (z - end + bowRound) / bowRound,
        (sternRound - end - z) / sternRound,
        0,
      );
      const rake = 1 + 0.13 * Math.max(0, 1 - y / sheer(z));
      return half * Math.max(0, 1 - Math.min(1, past * rake) ** 2.5) ** 0.5;
    };
    const quads = (corners, color) => {
      const geometry = new THREE.BufferGeometry();
      const positions = corners.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]).flat();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geometry.computeVertexNormals();
      return { geometry, color };
    };
    /** Build a strip round the hull between two lines, each given as metres out from its side and height at a place along it. */
    const band = ([lowOut, lowAt], [highOut, highAt], color) => {
      const point = (side, z, out, heightAt) => {
        const y = heightAt(z);
        const reach = halfAt(z, y);
        const stretch = 1 + out / end;
        return [side * Math.max(0, reach + (reach > 0 ? out : 0)), y, z * stretch];
      };
      return quads(
        [-1, 1].flatMap((side) =>
          stations.slice(1).map((z, i) => {
            const corners = [
              point(side, stations[i], lowOut, lowAt),
              point(side, z, lowOut, lowAt),
              point(side, z, highOut, highAt),
              point(side, stations[i], highOut, highAt),
            ];
            return side < 0 ? corners : corners.reverse();
          }),
        ),
        color,
      );
    };
    const deck = (heightAt, color) =>
      quads(
        stations.slice(1).map((z, i) => {
          const from = stations[i];
          const [near, far] = [halfAt(from, heightAt(from)), halfAt(z, heightAt(z))];
          return [
            [-near, heightAt(from), from],
            [-far, heightAt(z), z],
            [far, heightAt(z), z],
            [near, heightAt(from), from],
          ];
        }),
        color,
      );
    return { sheer, band, deck };
  }

  /**
   * Build an old barge: a long low iron hull with a rounded bow and stern, a sheer, a rubbing strake and low bulwarks, two holds under
   * boarded hatches, and a small wheelhouse aft.
   */
  function bargeParts({ length, color, roof }) {
    const half = BEAMS.barge / 2;
    const { sheer, band, deck } = bargeHull(half, length);
    const [stern, bow] = [-length / 2, length / 2];
    const below = (drop) => (z) => sheer(z) - drop;
    const floor = below(0.3);
    const lighter = new THREE.Color(roof).lerp(new THREE.Color(WHITE), 0.22).getHex();
    const darker = new THREE.Color(roof).lerp(new THREE.Color(TAR), 0.3).getHex();
    const parts = [
      band([0, () => -0.6], [0, () => 0.1], TAR),
      band([0, () => 0.1], [0, sheer], color),
      band([0, below(0.5)], [0.09, below(0.45)], TAR),
      band([0.09, below(0.45)], [0.09, below(0.34)], 0x8d7f6a),
      band([0.09, below(0.34)], [0, below(0.29)], TAR),
      band([0, below(0.08)], [0.05, sheer], WHITE),
      band([0.05, sheer], [-0.13, sheer], WHITE),
      band([-0.13, sheer], [-0.13, floor], darker),
      deck(floor, roof),
    ];
    const box = (size, place, tint) =>
      parts.push({ geometry: boxAt(...size, ...place), color: tint });
    const [holdFrom, holdTo] = [stern + 5, bow - 3.9];
    const hold = (holdTo - holdFrom - 0.9) / 2;
    for (const from of [holdFrom, holdTo - hold]) {
      const middle = from + hold / 2;
      box([half * 1.3, 0.62, hold], [0, 1.1, middle], darker);
      const boards = Math.round(hold / 0.95);
      for (let i = 0; i < boards; i++) {
        const z = from + ((i + 0.5) * hold) / boards;
        for (const side of [-1, 1])
          parts.push({
            geometry: new THREE.BoxGeometry(half * 0.7, 0.07, hold / boards - 0.05)
              .rotateZ(-side * 0.16)
              .translate(side * half * 0.34, 1.5, z),
            color: i % 2 ? lighter : roof,
          });
      }
    }
    const house = stern + 3.4;
    box([half * 1.05, 1.25, 2.1], [0, 1.45, house], VARNISH);
    box([half * 1, 0.62, 2.02], [0, 2.32, house], GLASS);
    for (const x of [-0.5, 0, 0.5])
      for (const z of [-1, 1]) box([0.09, 0.66, 0.09], [x * half, 2.32, house + z], VARNISH);
    for (const side of [-1, 1]) box([0.06, 0.66, 0.1], [side * half * 0.5, 2.32, house], VARNISH);
    box([half * 1.25, 0.09, 2.5], [0, 2.68, house], lighter);
    box([1, 0.3, 0.8], [0, 1.12, stern + 1.5], darker);
    for (const [z, x] of [
      [bow - 1.7, 0.45],
      [stern + 1.1, 0.75],
    ])
      for (const side of [-1, 1]) {
        const height = floor(z);
        parts.push({
          geometry: rodBetween([side * x, height, z], [side * x, height + 0.45, z], 0.08, 6),
          color: TAR,
        });
      }
    box([0.8, 0.45, 0.5], [0, floor(bow - 2.7) + 0.2, bow - 2.7], STEEL);
    const mast = holdTo + 0.35;
    parts.push(
      { geometry: rodBetween([0, 0.9, mast], [0, 4.2, mast], 0.07, 6), color: VARNISH },
      {
        geometry: rodBetween([0.6, 1.4, house + 1.5], [0.6, 2.2, house + 1.5], 0.07, 6),
        color: TAR,
      },
    );
    return parts;
  }

  /**
   * Build an old barge turned into a home: a dark hull with a long white cabin, a wheelhouse aft and a tall varnished mast. One with
   * leeboards, by their colour, has its mast lowered.
   */
  function liveaboardParts({ length, color, roof, leeboard }) {
    const half = BEAMS.liveaboard / 2;
    const { sheer, band, deck } = bargeHull(half, length);
    const [stern, bow] = [-length / 2, length / 2];
    const below = (drop) => (z) => sheer(z) - drop;
    const [from, to, house] = [stern + 5, bow - 4, stern + 3.4];
    const [middle, long, mast] = [(from + to) / 2, to - from, bow - 3.5];
    return [
      band([0, () => -0.6], [0, () => 0.1], TAR),
      band([0, () => 0.1], [0, sheer], color),
      band([0, below(0.34)], [0.08, below(0.28)], WHITE),
      band([0.08, below(0.28)], [0, below(0.2)], WHITE),
      deck(below(0.1), 0x9aa09c),
      { geometry: boxAt(half * 1.6, 1.4, long, 0, 1.55, middle), color: WHITE },
      { geometry: boxAt(half * 1.66, 0.08, long + 0.2, 0, 2.28, middle), color: roof },
      ...windowParts({ from, to, half: half * 0.8, middle: 1.78, height: 0.42, count: 5 }),
      { geometry: boxAt(half * 1.4, 2.1, 2.6, 0, 1.95, house), color: WHITE },
      { geometry: boxAt(half * 1.42, 0.7, 2.64, 0, 2.45, house), color: GLASS },
      { geometry: boxAt(half * 1.55, 0.1, 3, 0, 3.03, house), color: roof },
      ...(leeboard ? loweredMastParts({ stern, mast, half, leeboard }) : standingMastParts()),
    ];

    /** Stand the mast up in its stays. */
    function standingMastParts() {
      return [
        { geometry: rodBetween([0, 1, mast], [0, 12, mast], 0.13, 7, 0.07), color: 0xb5713a },
        { geometry: rodBetween([0, 11.4, mast], [0, 1.6, bow - 0.3], 0.02, 3), color: STEEL },
        ...[-1, 1].map((side) => ({
          geometry: rodBetween([0, 11, mast], [side * half * 0.9, 1.4, mast - 1.4], 0.02, 3),
          color: STEEL,
        })),
      ];
    }
  }

  /** Lay a sailing barge's mast down along its cabin on crutches, and hang a leeboard on each side. */
  function loweredMastParts({ stern, mast, half, leeboard }) {
    const outline = new THREE.Shape()
      .moveTo(-0.25, 0.55)
      .lineTo(0.35, 0.5)
      .lineTo(1.05, -0.75)
      .quadraticCurveTo(0.5, -1.15, -0.55, -1.05);
    return [
      {
        geometry: rodBetween([0, 1.9, mast + 1], [0, 3.35, stern + 0.2], 0.14, 7, 0.07),
        color: 0xb5713a,
      },
      {
        geometry: rodBetween([0.35, 2.4, mast - 1], [0.35, 3.1, stern + 1.6], 0.17, 6, 0.1),
        color: 0xcfc6b0,
      },
      { geometry: boxAt(0.12, 1.1, 0.12, 0, 1.4, mast), color: VARNISH },
      ...[-1, 1].map((side) => ({
        geometry: new THREE.ExtrudeGeometry(outline, { depth: 0.08, bevelEnabled: false })
          .rotateY(-Math.PI / 2)
          .scale(1, 0.85, 1.2)
          .translate(side * (half + 0.1), 0.95, mast - 3.4),
        color: leeboard,
      })),
    ];
  }

  /** Draw the top of a slab of hull in towards the middle, so that its sides slope up to a ridge as a cover's do. */
  function ridged(slab) {
    const { position } = slab.attributes;
    slab.computeBoundingBox();
    const { min, max } = slab.boundingBox;
    const middle = (min.y + max.y) / 2;
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) < middle) continue;
      position.setX(i, position.getX(i) * 0.16);
      position.setZ(i, position.getZ(i) * 0.86);
    }
    slab.computeVertexNormals();
    return slab;
  }

  /** Build a motor boat laid up under a pale cover, ridged along its middle. */
  function coveredParts({ length, color, roof }) {
    const half = BEAMS.covered / 2;
    const slab = hullSlicer(half, length, length * 0.42);
    return [
      { geometry: slab(-0.35, 0.8, 0.93), color },
      { geometry: slab(0.45, 0.2, 1), color: WHITE },
      { geometry: ridged(slab(0.64, 0.7, 0.97)), color: roof },
      { geometry: boxAt(0.4, 0.7, 0.4, 0, 0.55, -length / 2 - 0.12), color: TAR },
    ];
  }

  /** Build an old timber lighter: an empty hull with a high bow, a rail round it and a stout post at the bow. */
  function lighterParts({ length, color, roof }) {
    const { sheer, band, deck } = bargeHull(BEAMS.lighter / 2, length);
    const below = (drop) => (z) => sheer(z) - drop;
    return [
      band([0, () => -0.6], [0, () => 0.2], TAR),
      band([0, () => 0.2], [0, sheer], color),
      band([0, below(0.16)], [0.08, below(0.08)], 0x8a7a66),
      band([0.08, below(0.08)], [-0.14, sheer], 0x8a7a66),
      band([-0.14, sheer], [-0.14, below(0.7)], roof),
      deck(below(0.7), roof),
      { geometry: boxAt(BEAMS.lighter - 0.5, 0.12, 0.4, 0, 0.95, length * 0.1), color: 0x8a7a66 },
      { geometry: boxAt(0.32, 2.1, 0.32, 0, 1.9, length / 2 - 0.5), color: 0x9a958a },
    ];
  }

  /** Build a motor cruiser: a hull with white topsides, a long cabin of dark windows, and an open flying bridge under a frame. */
  function flybridgeParts({ length, color, roof }) {
    const half = BEAMS.flybridge / 2;
    const slab = hullSlicer(half, length, length * 0.42);
    const at = (share) => share * length;
    const box = (width, height, [from, to], foot, tint) => ({
      geometry: boxAt(
        half * 2 * width,
        height,
        at(to - from),
        0,
        foot + height / 2,
        at((from + to) / 2),
      ),
      color: tint,
    });
    /** Cut a piece to a side view, by [share of the length, height] corners, and give it a share of the beam or a place of its own. */
    const side = (width, corners, tint, x = 0) => {
      const outline = new THREE.Shape(
        corners.map(([share, y]) => new THREE.Vector2(-at(share), y)),
      );
      const across = half * 2 * width;
      return {
        geometry: new THREE.ExtrudeGeometry(outline, { depth: across, bevelEnabled: false })
          .translate(0, 0, -across / 2)
          .rotateY(Math.PI / 2)
          .translate(x, 0, 0),
        color: tint,
      };
    };
    const rail = (points) =>
      points
        .slice(1)
        .map((point, i) => ({ geometry: rodBetween(points[i], point, 0.045, 5), color: WHITE }));
    return [
      { geometry: slab(-0.45, 1.05, 0.95), color },
      { geometry: slab(0.6, 0.5, 1), color: WHITE },
      { geometry: slab(1.08, 0.08, 1.012), color: STEEL },
      { geometry: slab(1.15, 0.03, 0.95), color: 0xcfc8b4 },
      side(
        0.62,
        [
          [0.1, 1.15],
          [0.35, 1.15],
          [0.29, 1.62],
          [0.1, 1.8],
        ],
        WHITE,
      ),
      side(
        0.64,
        [
          [0.13, 1.38],
          [0.26, 1.38],
          [0.235, 1.6],
          [0.13, 1.67],
        ],
        GLASS,
      ),
      side(
        0.78,
        [
          [-0.32, 1.15],
          [0.17, 1.15],
          [0.08, 2.5],
          [-0.32, 2.5],
        ],
        WHITE,
      ),
      side(
        0.8,
        [
          [-0.29, 1.72],
          [0.12, 1.72],
          [0.088, 2.28],
          [-0.29, 2.28],
        ],
        GLASS,
      ),
      ...[-0.19, -0.09, 0.01].map((share) =>
        box(0.81, 0.6, [share - 0.008, share + 0.008], 1.7, WHITE),
      ),
      side(
        0.9,
        [
          [-0.4, 2.46],
          [0.115, 2.46],
          [0.1, 2.58],
          [-0.4, 2.58],
        ],
        WHITE,
      ),
      side(
        0.76,
        [
          [-0.3, 2.58],
          [0.07, 2.58],
          [0.035, 3.2],
          [-0.3, 3.1],
        ],
        WHITE,
      ),
      side(
        0.7,
        [
          [0.03, 3.16],
          [0.04, 3.16],
          [0.005, 3.62],
          [-0.003, 3.62],
        ],
        GLASS,
      ),
      box(0.2, 0.5, [-0.02, 0.012], 3.1, 0x8f969a),
      box(0.6, 0.62, [-0.13, -0.07], 3.02, roof),
      ...[-1, 1].map((flank) => ({
        ...side(
          0.05,
          [
            [-0.27, 2.58],
            [-0.19, 2.58],
            [-0.29, 4.2],
            [-0.33, 4.2],
          ],
          WHITE,
          flank * half * 0.76,
        ),
      })),
      side(
        0.78,
        [
          [-0.286, 4.08],
          [-0.27, 4.08],
          [-0.282, 4.24],
          [-0.335, 4.24],
        ],
        WHITE,
      ),
      box(0.14, 0.18, [-0.325, -0.29], 4.24, 0xd5d8d8),
      box(0.84, 1.05, [-0.47, -0.33], 1.2, roof),
      ...[-1, 1].flatMap((flank) =>
        rail([
          [flank * half * 0.95, 1.15, at(0.1)],
          [flank * half * 0.95, 1.85, at(0.14)],
          [flank * half * 0.8, 1.9, at(0.32)],
          [0, 1.95, at(0.46)],
        ]),
      ),
      { geometry: rodBetween([0, 4.2, at(-0.3)], [0, 5.3, at(-0.32)], 0.03, 4), color: STEEL },
    ];
  }

  /** Build an open plastic workboat with a rubbing strake, a console, a steel frame aft and an outboard. */
  function launchParts({ length, color, roof }) {
    const half = BEAMS.launch / 2;
    const slab = hullSlicer(half, length, length * 0.3);
    const aft = -length / 2 + 0.45;
    const [frameHalf, frameTop] = [half * 0.62, 1.75];
    return [
      { geometry: slab(-0.2, 0.55, 0.92), color },
      { geometry: slab(0.35, 0.16, 1), color },
      { geometry: slab(0.5, 0.2, 0.95), color },
      { geometry: slab(0.69, 0.03, 0.84), color: 0x6b4a40 },
      { geometry: boxAt(0.7, 0.65, 0.5, 0, 1, -length * 0.08), color: TAR },
      ...[-1, 1].map((side) => ({
        geometry: rodBetween(
          [side * frameHalf, 0.6, aft],
          [side * frameHalf, frameTop, aft],
          0.035,
          5,
        ),
        color: roof,
      })),
      {
        geometry: rodBetween([-frameHalf, frameTop, aft], [frameHalf, frameTop, aft], 0.035, 5),
        color: roof,
      },
      { geometry: boxAt(0.36, 0.5, 0.5, 0, 0.95, -length / 2 - 0.15), color: 0x7a2630 },
      { geometry: boxAt(0.16, 0.8, 0.2, 0, 0.3, -length / 2 - 0.12), color: TAR },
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

  /** Run rods from each point to the next. */
  const rodsAlong = (points, radius, color) =>
    points
      .slice(1)
      .map((point, i) => ({ geometry: rodBetween(points[i], point, radius, 5), color }));

  /**
   * Shape the skin of a small working hull: a flat stern, a sharp bow that leans out over the water and flares, and a sheer that rises
   * to both ends.
   * @param {object} shape Half its beam (half), its length, the height of its side at its lowest (free), how much higher the bow and the
   *   stern are (bowRise, sternRise), metres that the bow leans out (rake), and the stern's share of the beam (stern).
   * @returns {object} sheer() gives the side's height at a share of the length from the stern, halfAt() its half width there at a
   *   height, zAt() how far along that is, skin() builds a strip round both sides, deck() lays a floor, and ends() closes the stern
   *   and covers the stem.
   */
  function flaredHull({ half, length, free, bowRise, sternRise = 0.1, rake, stern = 0.8 }) {
    const COUNT = 14;
    const sheer = (share) =>
      free +
      bowRise * Math.max(0, (share - 0.3) / 0.7) ** 2 +
      sternRise * Math.max(0, (0.3 - share) / 0.3) ** 2;
    const depthAt = (share, y) => y / sheer(share);
    const halfAt = (share, y) => {
      const up = Math.max(-0.5, depthAt(share, y));
      const forward = Math.max(0, share * 2 - 1);
      const fullness = forward
        ? 1 - forward ** (1.45 + 1.25 * Math.max(0, up))
        : stern + (1 - stern) * Math.sin(share * Math.PI);
      return half * fullness * (0.9 + 0.1 * Math.min(1, up));
    };
    const zAt = (share, y) => -length / 2 + share * (length - rake * (1 - depthAt(share, y)));
    const surface = (rows, color, isTurned) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(rows.flat(2), 3));
      const across = rows[0].length;
      const index = [];
      for (let i = 0; i < rows.length - 1; i++)
        for (let j = 0; j < across - 1; j++) {
          const [a, b] = [i * across + j, (i + 1) * across + j];
          const faces = [
            [a, b, b + 1],
            [a, b + 1, a + 1],
          ];
          index.push(...faces.flatMap((face) => (isTurned ? face.reverse() : face)));
        }
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      return { geometry, color };
    };
    const shares = Array.from({ length: COUNT + 1 }, (_, i) => i / COUNT);
    /** Build a strip round the hull between two lines, each as metres out from its side and its height at a share of the length. */
    const skin = ([lowOut, lowAt], [highOut, highAt], color) =>
      [-1, 1].map((side) =>
        surface(
          shares.map((share) =>
            [
              [lowOut, lowAt(share)],
              [highOut, highAt(share)],
            ].map(([out, y]) => [side * Math.max(0, halfAt(share, y) + out), y, zAt(share, y)]),
          ),
          color,
          side > 0,
        ),
      );
    const deck = (heightAt, color) =>
      surface(
        shares.map((share) => {
          const y = heightAt(share);
          return [-1, 1].map((side) => [side * halfAt(share, y), y, zAt(share, y)]);
        }),
        color,
        true,
      );
    const ends = (low, color) => {
      const [top, tip] = [sheer(0), sheer(1)];
      const across = halfAt(0, top) * 2;
      return [
        { geometry: boxAt(across, top - low, 0.06, 0, (top + low) / 2, -length / 2), color },
        {
          geometry: rodBetween([0, low, zAt(1, low)], [0, tip + 0.04, zAt(1, tip)], 0.05, 6),
          color,
        },
      ];
    };
    return { sheer, halfAt, zAt, skin, deck, ends };
  }

  /**
   * Shape a small wheelhouse or cabin whose ends lean in and whose sides draw together towards its roof.
   * @param {object} shape Where it starts and ends along the boat, its foot and height, half its width, metres that its front and back
   *   lean in, and the share that it narrows by.
   * @returns {(across: number[], up: number[], along: number[], color: number) => object} Builds a piece of it between two shares of
   *   its half width, height and length.
   */
  function leaningHouse({ from, to, foot, height, half, front, back = 0.08, narrowing = 0.12 }) {
    return (across, up, along, color) => {
      const geometry = boxAt(1, 1, 1, 0.5, 0.5, 0.5);
      const { position } = geometry.attributes;
      const between = ([low, high], share) => low + (high - low) * share;
      for (let i = 0; i < position.count; i++) {
        const rise = between(up, position.getY(i));
        const [start, end] = [from + back * rise, to - front * rise];
        position.setXYZ(
          i,
          between(across, position.getX(i)) * half * (1 - narrowing * rise),
          foot + rise * height,
          between([start, end], between(along, position.getZ(i))),
        );
      }
      geometry.computeVertexNormals();
      return { geometry, color };
    };
  }

  /** Glaze a leaning house: panes along its sides by the shares that each spans, so many in front and a door behind, and its roof. */
  function glazedHouse(shape, { wall, roof, panes, sidePanes, sill = 0.45, head = 0.85 }) {
    const piece = leaningHouse(shape);
    const gap = 2 / panes;
    return [
      piece([-1, 1], [0, 1], [0, 1], wall),
      piece([-1.1, 1.1], [1, 1 + 0.07 / shape.height], [-0.06, 1.08], roof),
      ...sidePanes.map((along) => piece([-1.015, 1.015], [sill, head], along, GLASS)),
      ...Array.from({ length: panes }, (_, i) =>
        piece([-1 + gap * (i + 0.12), -1 + gap * (i + 0.88)], [sill, head], [0.5, 1.015], GLASS),
      ),
    ];
  }

  /** What stands on each of the yard's three workboats: a low cabin and wheelhouse, a long low cabin, or a small wheelhouse aft. */
  const YARDBOATS = {
    cruising: ({ length, roof, floor }) => [
      ...glazedHouse(
        { from: 0, to: length * 0.27, foot: floor, height: 0.62, half: 0.92, front: 0.7 },
        {
          wall: roof,
          roof,
          panes: 2,
          sidePanes: [
            [0.12, 0.4],
            [0.5, 0.78],
          ],
          sill: 0.4,
        },
      ),
      ...glazedHouse(
        { from: -length * 0.2, to: 0.05, foot: floor, height: 1.15, half: 1.02, front: 0.35 },
        {
          wall: roof,
          roof,
          panes: 3,
          sidePanes: [
            [0.08, 0.44],
            [0.54, 0.9],
          ],
          sill: 0.56,
        },
      ),
      { geometry: boxAt(1.7, 0.4, 0.5, 0, floor + 0.2, -length * 0.36), color: VARNISH },
    ],
    decked: ({ length, roof, floor, sheer }) => [
      ...glazedHouse(
        {
          from: -length * 0.3,
          to: length * 0.08,
          foot: floor,
          height: 0.86,
          half: 0.98,
          front: 0.22,
        },
        {
          wall: roof,
          roof: 0x8d9290,
          panes: 3,
          sidePanes: [
            [0.06, 0.24],
            [0.32, 0.5],
            [0.58, 0.76],
          ],
        },
      ),
      { geometry: boxAt(1.2, 0.3, 1.3, 0, sheer(0.7) - 0.02, length * 0.22), color: 0x6e4a3c },
      {
        geometry: rodBetween([0.6, 1.6, -length * 0.22], [0.6, 2.35, -length * 0.22], 0.07, 6),
        color: TAR,
      },
      {
        geometry: rodBetween([-0.4, 1.7, length * 0.02], [-0.4, 3.1, length * 0.02], 0.035, 5),
        color: VARNISH,
      },
    ],
    towing: ({ length, roof, floor, sheer }) => [
      ...glazedHouse(
        {
          from: -length * 0.16,
          to: length * 0.07,
          foot: floor,
          height: 1.32,
          half: 0.84,
          front: 0.16,
        },
        {
          wall: roof,
          roof: 0xd9d4c4,
          panes: 3,
          sidePanes: [
            [0.1, 0.45],
            [0.56, 0.9],
          ],
          sill: 0.55,
        },
      ),
      { geometry: boxAt(1.3, 0.34, 1.5, 0, sheer(0.68), length * 0.2), color: 0xe4d8b8 },
      { geometry: boxAt(1, 0.5, 1, 0, floor + 0.25, -length * 0.27), color: STEEL },
      ...rodsAlong(
        [
          [-0.62, floor, -length * 0.38],
          [-0.62, floor + 0.85, -length * 0.38],
          [0.62, floor + 0.85, -length * 0.38],
          [0.62, floor, -length * 0.38],
        ],
        0.05,
        TAR,
      ),
    ],
  };

  /**
   * Build a low working boat with a sharp flared bow, a sheer, a rubbing strake and a dark bottom, tyres down its sides, and what its
   * style has on deck.
   * @param {object} boat Its length and colours, as for moor, its style (one of YARDBOATS), and the colour of its strake (trim).
   * @returns {{geometry: THREE.BufferGeometry, color: number}[]} The parts.
   */
  function yardboatParts({ length, color, roof, style, trim }) {
    const half = BEAMS.yardboat / 2;
    const hull = flaredHull({ half, length, free: 0.82, bowRise: 0.72, sternRise: 0.12, rake: 1 });
    const { sheer, halfAt, zAt, skin, deck, ends } = hull;
    const below = (drop) => (share) => sheer(share) - drop;
    const level = (y) => () => y;
    const floor = below(0.16);
    const bow = 0.92;
    return [
      ...skin([0, level(-0.5)], [0, level(0.13)], TAR),
      ...skin([0.004, level(0.13)], [0.004, level(0.2)], WHITE),
      ...skin([0, level(0.2)], [0, sheer], color),
      ...skin([0, below(0.24)], [0.07, below(0.21)], trim),
      ...skin([0.07, below(0.21)], [0.07, below(0.12)], trim),
      ...skin([0.07, below(0.12)], [0, below(0.09)], trim),
      ...skin([0.02, sheer], [-0.1, sheer], trim),
      ...skin([-0.1, sheer], [-0.1, floor], color),
      deck(floor, 0x8b867a),
      ...ends(-0.5, color),
      ...YARDBOATS[style]({ length, roof, sheer, floor: floor(0.45) }),
      {
        geometry: rodBetween(
          [0, floor(bow), zAt(bow, 1)],
          [0, sheer(bow) + 0.3, zAt(bow, 1)],
          0.07,
          6,
        ),
        color: TAR,
      },
      ...[0.24, 0.5, 0.7].flatMap((share) =>
        [-1, 1].map((side) => ({
          geometry: new THREE.TorusGeometry(0.2, 0.075, 5, 10)
            .rotateY(Math.PI / 2)
            .translate(side * (halfAt(share, 0.5) + 0.1), 0.5, zAt(share, 0.5)),
          color: TAR,
        })),
      ),
    ];
  }

  /** Hang a boat's fenders at [x, height, z] places, each a short fat tube on a line. */
  const fenderParts = (places, color, { size = 0.11, drop = 0.55 } = {}) =>
    places.flatMap(([x, y, z]) => [
      { geometry: rodBetween([x, y, z], [x, y - drop, z], size, 7), color },
      { geometry: rodBetween([x, y + 0.3, z], [x, y, z], 0.015, 3), color: TAR },
    ]);

  /**
   * Build an open boat of lapped planks: a sharp high bow, varnished rails and seats, a thin dark line along a plank, fenders over its
   * sides, and an outboard at its wooden stern.
   */
  function clinkerParts({ length, color, roof }) {
    const half = BEAMS.clinker / 2;
    const { sheer, halfAt, zAt, skin, deck, ends } = flaredHull({
      half,
      length,
      free: 0.6,
      bowRise: 0.46,
      sternRise: 0.08,
      rake: 0.75,
      stern: 0.72,
    });
    const PLANKS = 5;
    const edge = (plank) => (share) => 0.06 + ((sheer(share) - 0.06) * plank) / PLANKS;
    const planks = Array.from({ length: PLANKS }, (_, i) => [
      ...skin([0.025, edge(i)], [0, edge(i + 1)], color),
      ...skin([0, edge(i)], [0.025, edge(i)], 0xa9a494),
    ]).flat();
    const lowered = (drop) => (share) => sheer(share) - drop;
    const [rail, floor] = [lowered(0.1), () => 0.16];
    const seat = (share, y) => ({
      geometry: boxAt(halfAt(share, y) * 2 - 0.04, 0.05, 0.3, 0, y, zAt(share, y)),
      color: roof,
    });
    const outside = [0.18, 0.42, 0.82].flatMap((share) =>
      [-1, 1].map((side) => [side * (halfAt(share, 0.4) + 0.15), 0.55, zAt(share, 0.4)]),
    );
    const stern = -length / 2;
    return [
      ...skin([0, () => -0.3], [0.02, () => 0.07], 0x5d7466),
      ...planks,
      ...skin([0.03, edge(1.95)], [0.03, edge(2.15)], 0x31363c),
      ...skin([0.01, rail], [0.05, lowered(0.08)], roof),
      ...skin([0.05, lowered(0.08)], [0.05, sheer], roof),
      ...skin([0.05, sheer], [-0.07, sheer], roof),
      ...skin([-0.07, sheer], [-0.05, floor], 0xb59a72),
      deck(floor, 0x8f744f),
      ...ends(-0.2, roof),
      ...[0.1, 0.32, 0.54, 0.74].map((share) => seat(share, 0.42)),
      { geometry: boxAt(0.3, 0.4, 0.42, 0, 0.98, stern - 0.12), color: 0xe0793a },
      { geometry: boxAt(0.14, 0.9, 0.18, 0, 0.35, stern - 0.14), color: TAR },
      ...[-0.3, 0.34].map((x) => ({
        geometry: rodBetween([x, 0.52, stern + 0.7], [x * 1.4, 0.62, length * 0.2], 0.03, 5),
        color: 0xc9a56a,
      })),
      ...fenderParts(outside, 0xb9c9d4, { size: 0.09, drop: 0.45 }),
    ];
  }

  /** Fence a workboat's side with a stretch of white railing: two rails on posts, from one place along it to another. */
  function railingParts(x, [from, to], foot) {
    const posts = Math.max(1, Math.round((to - from) / 1.8));
    return [
      ...[0.58, 1.12].map((y) => ({
        geometry: rodBetween([x, foot + y, from], [x, foot + y, to], 0.03, 5),
        color: WHITE,
      })),
      ...Array.from({ length: posts + 1 }, (_, i) => {
        const z = from + ((to - from) * i) / posts;
        return {
          geometry: rodBetween([x, foot, z], [x, foot + 1.12, z], 0.035, 5),
          color: WHITE,
        };
      }),
    ];
  }

  /**
   * Build a long, low, flat workboat, round at one end and square at the other: white railings in two stretches down each side, drums,
   * and orange fenders and a buoy hung on the rails.
   */
  function railedParts({ length, color, roof }) {
    const [half, end, round, top] = [BEAMS.railed / 2, length / 2, 1.1, 0.72];
    const outline = new THREE.Shape()
      .moveTo(-half, end)
      .lineTo(half, end)
      .lineTo(half, round - end)
      .quadraticCurveTo(half, -end, half - round, -end)
      .lineTo(round - half, -end)
      .quadraticCurveTo(-half, -end, -half, round - end);
    const slab = (low, high, scale, tint) => ({
      geometry: new THREE.ExtrudeGeometry(outline, {
        depth: high - low,
        bevelEnabled: false,
        curveSegments: 6,
      })
        .rotateX(-Math.PI / 2)
        .scale(scale, 1, scale)
        .translate(0, low, 0),
      color: tint,
    });
    const edge = half - 0.12;
    const stretches = [
      [0.4 - end, -0.4],
      [0.9, end - 2.4],
    ];
    const orange = 0xe8602c;
    const drums = [
      [0.1, 1.5],
      [0.55, 2.05],
      [-0.35, 2.15],
    ];
    return [
      slab(-0.4, 0.02, 0.985, TAR),
      slab(0.02, 0.2, 0.99, 0x9a9788),
      slab(0.2, top, 1, color),
      slab(top, top + 0.02, 0.97, roof),
      ...[-1, 1].flatMap((side) =>
        stretches.flatMap((span) => railingParts(side * edge, span, top)),
      ),
      ...[-1, 1].flatMap((side) => railingParts(side * 0.45, [end - 1.3, end - 0.6], top)),
      ...rodsAlong(
        Array.from({ length: 9 }, (_, i) => {
          const turn = (i / 8) * Math.PI;
          return [edge - 0.25, top + 0.85 + Math.sin(turn) * 0.5, 2.9 + Math.cos(turn) * 0.36];
        }),
        0.03,
        WHITE,
      ),
      ...drums.map(([x, z]) => ({
        geometry: rodBetween([x, top, z], [x, top + 0.86, z], 0.29, 10),
        color: 0x27478f,
      })),
      { geometry: boxAt(1.1, 0.4, 0.8, -0.2, top + 0.2, -2), color: 0x4a4e52 },
      ...[-1, 1].flatMap((side) => {
        const x = side * (edge + 0.1);
        return [
          ...fenderParts(
            [
              [x, top + 0.85, 2.6],
              [x, top + 1, -4.4],
            ],
            orange,
            { size: 0.15, drop: 0.7 },
          ),
          ...fenderParts(
            [
              [x, top + 0.9, 2],
              [x, top + 0.9, -1.2],
            ],
            WHITE,
          ),
          {
            geometry: new THREE.SphereGeometry(0.24, 12, 8).translate(x, top + 0.45, -1.8),
            color: orange,
          },
        ];
      }),
    ];
  }

  const BUILDERS = {
    cabin: cabinParts,
    tall: cabinParts,
    barge: bargeParts,
    narrowboat: narrowboatParts,
    workboat: workboatParts,
    dinghy: dinghyParts,
    liveaboard: liveaboardParts,
    launch: launchParts,
    covered: coveredParts,
    flybridge: flybridgeParts,
    lighter: lighterParts,
    yardboat: yardboatParts,
    clinker: clinkerParts,
    railed: railedParts,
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
