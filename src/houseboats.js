/*
 * Boats that people live aboard, and others about a boatyard: boarded cabins on flat hulls, of one floor or two, old barges with a
 * wheelhouse aft, narrowboats, workboats of several sorts, dinghies, an open boat of lapped planks, motor boats under covers, an old
 * lighter, and a motor cruiser with a flying bridge. This is loaded before the world is built, as their space is needed for that.
 */
WeirPool.houseboats = (() => {
  const { boxAt, rodBetween } = WeirPool.util;
  const { barges, narrowboats, passengerBoats, workingBoats, cruiserModels, boatShapes } = WeirPool;
  const fittings = WeirPool.boatFittings;
  const [GLASS, WHITE, TAR, STEEL, VARNISH] = [0x32414a, 0xf0efe9, 0x24262a, 0x9aa1a3, 0x7d5532];
  /** Beam in metres of each kind. */
  const BEAMS = {
    cabin: 3.4,
    tall: 3.8,
    barge: 4.3,
    narrowboat: 2.1,
    workboat: 3.4,
    tug: 3.4,
    inflatable: 1.8,
    tented: 4.4,
    pontoon: 4,
    riverBus: 5.8,
    tripBoat: 4.2,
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

  /** Build windows with white frames, glazing bars, sills and curtains down both sides of a cabin. */
  function windowParts({ from, to, half, middle, height, count }) {
    const spacing = (to - from) / count;
    return Array.from({ length: count }, (_, i) => {
      const [z, long] = [from + spacing * (i + 0.5), i % 3 === 1 ? 1.5 : 0.85];
      const through = (out, tall, span, y, place, color, isGlossy) => ({
        geometry: boxAt((half + out) * 2, tall, span, 0, y, place),
        color,
        isGlossy,
      });
      return [
        through(0.03, height + 0.14, long + 0.14, middle, z, WHITE),
        through(0.045, height, long, middle, z, GLASS, true),
        through(0.09, 0.05, long + 0.24, middle - height / 2 - 0.08, z, WHITE),
        through(0.06, height, 0.05, middle, long > 1 ? z - 0.25 : z, WHITE),
        ...(long > 1 ? [through(0.06, height, 0.05, middle, z + 0.25, WHITE)] : []),
        through(0.06, 0.045, long, middle + height * 0.18, z, WHITE),
        ...[-1, 1].map((end) =>
          through(0.052, height, long * 0.14, middle, z + end * long * 0.41, 0xcfc9bb),
        ),
      ];
    }).flat();
  }

  /** Lay the shadowed joints of the boards that a cabin is clad in round its walls. */
  function boardingParts({ width, foot, storey, middle, span, color }) {
    const joint = new THREE.Color(color).multiplyScalar(0.62).getHex();
    const count = Math.floor(storey / 0.24);
    return [
      ...Array.from({ length: count }, (_, i) => ({
        geometry: boxAt(width + 0.016, 0.016, span + 0.016, 0, foot + (i + 1) * 0.24, middle),
        color: joint,
      })),
      ...[-1, 1].flatMap((side) =>
        [-1, 1].map((end) => ({
          geometry: boxAt(
            0.1,
            storey,
            0.1,
            side * (width / 2 - 0.02),
            foot + storey / 2,
            middle + end * (span / 2 - 0.02),
          ),
          color: WHITE,
        })),
      ),
    ];
  }

  /** Set out what lies about a floating home: tyres and a weed line on its hull, a rail and tubs on its foredeck, and gas bottles. */
  function moorageParts({ beam, length, deck, bow }) {
    const [half, rail] = [beam / 2, length / 2 - 0.06];
    const greens = [0x55753a, 0x6f8a45, 0xc2486a, 0x41602f];
    return [
      { geometry: boxAt(beam + 0.02, 0.12, length + 0.02, 0, 0.06, 0), color: 0x3c4030 },
      ...[-0.32, 0, 0.32].flatMap((share) =>
        [-1, 1].map((side) => ({
          geometry: new THREE.TorusGeometry(0.21, 0.075, 5, 10)
            .rotateY(Math.PI / 2)
            .translate(side * (half + 0.07), 0.32, share * length),
          color: TAR,
        })),
      ),
      ...[-1, 1].flatMap((side) => [
        fittings.rod(
          [side * (half - 0.05), deck, rail],
          [side * (half - 0.05), deck + 0.9, rail],
          0.03,
          STEEL,
        ),
        fittings.rod(
          [side * (half - 0.05), deck, bow + 0.1],
          [side * (half - 0.05), deck + 0.9, bow + 0.1],
          0.03,
          STEEL,
        ),
        ...[0.5, 0.9].map((y) =>
          fittings.rod(
            [side * (half - 0.05), deck + y, bow + 0.1],
            [side * (half - 0.05), deck + y, rail],
            0.022,
            STEEL,
          ),
        ),
      ]),
      ...fittings.planter([half - 0.4, deck + 0.04, bow + 0.4], [0.4, 0.5], greens),
      ...[0, 0.32].map((step) =>
        fittings.turned(
          [
            [0.13, 0],
            [0.13, 0.42],
            [0.05, 0.5],
            [0.05, 0.56],
            [0, 0.56],
          ],
          [-half + 0.3 + step, deck + 0.04, bow + 0.3],
          0xc0452c,
        ),
      ),
    ];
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
        ...boardingParts({ ...floor, foot, storey, middle, span }),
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
    parts.push(...moorageParts({ beam, length, deck: deck + 0.04, bow: to }));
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

  /** Give a builder from another file half the beam of the boat's kind. */
  const sized = (build) => (boat) => build(boat, (boat.beam ?? BEAMS[boat.kind]) / 2);

  const BUILDERS = {
    cabin: cabinParts,
    tall: cabinParts,
    barge: sized(barges.working),
    narrowboat: sized(narrowboats.build),
    workboat: sized(workingBoats.workboat),
    tug: sized(workingBoats.tug),
    inflatable: sized(workingBoats.inflatable),
    tented: sized(barges.tented),
    pontoon: sized(barges.pontoon),
    riverBus: sized(passengerBoats.riverBus),
    tripBoat: sized(passengerBoats.tripBoat),
    dinghy: sized(workingBoats.dinghy),
    liveaboard: sized(barges.home),
    launch: sized(workingBoats.launch),
    covered: sized(workingBoats.covered),
    flybridge: sized(cruiserModels.flybridgeCruiser),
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
   * Moor houseboats at the tide's level, all in one mesh for each finish.
   * @param {object[]} boats Each with x and z, its angle, its length in metres, its kind (one that BEAMS has), the color of its walls or
   *   hull, and that of its roof, its beam if not the usual one, metres that it stands above the water (lift), and whatever else the builder of its kind takes.
   * @returns {THREE.Group} The boats.
   */
  function moor(boats) {
    const parts = boats.flatMap((boat) =>
      partsOf(boat).map(({ geometry, ...look }) => ({
        geometry: geometry
          .rotateY(boat.angle)
          .translate(boat.x, WeirPool.world.LEVELS.tidal + (boat.lift ?? 0), boat.z),
        ...look,
      })),
    );
    const group = new THREE.Group();
    group.name = "houseboats";
    for (const { geometry, material } of boatShapes.mergeByFinish(parts)) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }

  return { BEAMS, partsOf, moor };
})();
