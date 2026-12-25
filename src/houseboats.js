/*
 * Boats that people live aboard, and others about a boatyard: boarded cabins on flat hulls, of one floor or two, old barges with a
 * wheelhouse aft, narrowboats, workboats, dinghies, motor boats under covers, an old lighter, and a motor cruiser
 * with a flying bridge. This is loaded before the world is built, as their space is needed for that.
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

  /**
   * Build a flat hull with a boarded cabin, and a stove pipe.
   * @param {object} boat Its length, kind and colours, as for moor. A tall one has two floors. Others may have a smaller cabin on the
   *   roof, by the share of the length that it starts and ends at (upper) and its own colour (upperColor), a railed terrace there
   *   (hasTerrace), awnings over that (hasAwning), and a colour for the rails and for posts down its sides (trim).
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
  }) {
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
