/*
 * Old barges after photographs of ones moored on the Thames: a working one with a rusty plated hull, boarded hatches and a varnished
 * wheelhouse, and one made into a home, with rounded white cabins, lights along its hull and a railed terrace on its roof.
 */
WeirPool.barges = (() => {
  const { createHull, createShell, roundSection, onSides, surface, SIDES } = WeirPool.boatShapes;
  const fit = WeirPool.boatFittings;
  const { TINT, tube, rod, box, sideWindow, porthole } = fit;
  const [TAR, WHITE, STEEL, VARNISH, RUST] = [0x24262a, 0xf0efe9, 0x8d9496, 0x7d4a26, 0x6b3f2c];
  const GREENS = [0x4f7a34, 0x6f9444, 0x3d5c2a, 0xc2486a, 0x82a150];
  const SPAR = 0xb5713a;

  /** Mix a colour some of the way towards another. */
  const mix = (color, other, share) =>
    new THREE.Color(color).lerp(new THREE.Color(other), share).getHex();

  /** Shape the hull: full and straight sided, round at both ends, and rising towards them. */
  const shapeHull = (length, half) =>
    createHull({
      length,
      half,
      plan: (share) => {
        const past = Math.max(1 - ((1 - share) * length) / 3.6, 1 - (share * length) / 2.7, 0);
        return Math.max(0, 1 - Math.min(1, past) ** 2.4) ** 0.55;
      },
      sheer: (share) => {
        const place = share * 2 - 1;
        return 1.12 + (place > 0 ? 0.68 : 0.42) * Math.abs(place) ** 3;
      },
      rake: 0.55,
      count: 48,
    });

  /** Clad a hull: weed at the water, plated sides, a rubbing strake, and a painted bulwark round a deck. */
  function hullParts(hull, { side, strake, bulwark, deckColor }) {
    const { sheer, band, deck, length } = hull;
    const level = (y) => () => y;
    const below = (drop) => (share) => sheer(share) - drop;
    const seams = Math.round(length / 1.9);
    return [
      ...band([0, level(-0.6)], [0, level(0.05)], TAR, { rows: 2 }),
      ...band([0, level(0.05)], [0, level(0.17)], 0x3c4030),
      ...band([0, level(0.17)], [0, below(0.34)], side, { rows: 3 }),
      ...band([0, below(0.34)], [0, sheer], bulwark, { rows: 1 }),
      ...band([0, below(0.48)], [0.09, below(0.44)], strake),
      ...band([0.09, below(0.44)], [0.09, below(0.36)], strake),
      ...band([0.09, below(0.36)], [0, below(0.32)], strake),
      ...band([0, below(0.07)], [0.06, below(0.05)], WHITE),
      ...band([0.06, below(0.05)], [0.06, sheer], WHITE),
      ...band([0.06, sheer], [-0.12, sheer], WHITE),
      ...band([-0.12, sheer], [-0.12, below(0.3)], mix(bulwark, TAR, 0.3), { isInside: true }),
      deck(below(0.3), deckColor, { crown: 0.05 }),
      ...Array.from({ length: seams - 1 }, (_, i) => {
        const z = -length / 2 + ((i + 1) * length) / seams;
        return onSides(
          hull.xAt,
          { from: z - 0.012, to: z + 0.012, low: 0.2, high: 0.6, out: 0.008 },
          mix(side, 0x000000, 0.35),
        );
      }).flat(),
    ];
  }

  /** Stand a pair of bollards on a deck, with a rope round them. */
  const bollards = (y, z, apart = 0.3) => [
    ...SIDES.map((side) =>
      fit.turned(
        [
          [0.09, 0],
          [0.09, 0.32],
          [0.13, 0.34],
          [0.13, 0.4],
          [0, 0.42],
        ],
        [side * apart, y, z],
        TAR,
      ),
    ),
    ...SIDES.map((side) => ({
      geometry: new THREE.TorusGeometry(0.12, 0.035, 4, 10)
        .rotateX(Math.PI / 2)
        .translate(side * apart, y + 0.16, z),
      color: TINT.rope,
    })),
  ];

  /** Stand an anchor winch on a foredeck, with its chain run out to the bow. */
  const winch = (y, z, bow) => [
    ...SIDES.map((side) => box([0.06, 0.62, 0.42], [side * 0.42, y + 0.31, z], TAR)),
    rod([-0.55, y + 0.42, z], [0.55, y + 0.42, z], 0.05, STEEL),
    rod([-0.36, y + 0.42, z], [0.36, y + 0.42, z], 0.16, RUST, 10),
    ...SIDES.map((side) =>
      rod([side * 0.5, y + 0.42, z], [side * 0.62, y + 0.42, z], 0.13, TAR, 9),
    ),
    rod([0, y + 0.42, z + 0.16], [0, y + 0.36, bow - 0.35], 0.03, RUST),
  ];

  /** Hang old tyres down both sides. */
  const tyres = (hull, places) =>
    places.flatMap((z) =>
      SIDES.map((side) => ({
        geometry: new THREE.TorusGeometry(0.25, 0.09, 6, 12)
          .rotateY(Math.PI / 2)
          .translate(side * (hull.xAt(z, 0.55) + 0.15), 0.55, z),
        color: TAR,
      })),
    );

  /** Raise a hold with a steel coaming, under cambered hatch boards with battens. */
  function hatchParts([from, to], half, floor, color, frame) {
    const boards = Math.round((to - from) / 0.62);
    const pitch = (to - from) / boards;
    const cover = createShell(
      [
        [from, floor, floor + 0.86, half],
        [to, floor, floor + 0.86, half],
      ],
      [
        [1, 0],
        [1, 0.72],
        [0.55, 0.92],
        [0, 1],
      ],
    );
    const tones = [color, mix(color, WHITE, 0.12), mix(color, TAR, 0.12)];
    return [
      ...cover.skin(frame, { crease: 0.95 }),
      ...Array.from({ length: boards }, (_, i) => {
        const z = from + pitch * i;
        return surface(
          [z + 0.02, z + pitch - 0.02].map((place) =>
            [-0.66, -0.33, 0, 0.33, 0.66].map((round) => {
              const [x, y] = cover.pointAt(place, round);
              return [x * 1.02, y + 0.03, place];
            }),
          ),
          tones[(i * 2) % 3],
          { crease: 0.95 },
        );
      }),
      ...onSides(
        cover.xAt,
        { from, to, low: floor + 0.5, high: floor + 0.57, out: 0.03 },
        mix(frame, TAR, 0.4),
      ),
    ];
  }

  /** Raise a wheelhouse with windows all round under a cambered roof that overhangs. */
  function wheelhouseParts([from, to], half, [foot, top], { wall, roof, frame, panes = 2 }) {
    const house = createShell(
      [
        [from, foot, top, half],
        [to, foot, top, half],
      ],
      [
        [1, 0],
        [0.95, 0.98],
        [0, 1],
      ],
    );
    const lid = createShell(
      [
        [from - 0.2, top, top + 0.17, half + 0.12],
        [to + 0.28, top, top + 0.17, half + 0.12],
      ],
      [
        [1, 0],
        [1, 0.35],
        [0.6, 0.8],
        [0, 1],
      ],
    );
    const [sill, head] = [top - 0.82, top - 0.16];
    const wide = half * 0.93;
    const across = (z, facing) =>
      Array.from({ length: 3 }, (_, i) => {
        const [x, broad] = [((i - 1) * wide * 2) / 3, (wide * 2) / 3 - 0.1];
        const pane = (grow, out, color, isGlossy) => ({
          ...box(
            [broad + grow, head - sill + grow, 0.03],
            [x, (sill + head) / 2, z + facing * out],
            color,
          ),
          isGlossy,
        });
        return [pane(0.07, 0.005, frame), pane(0, 0.02, TINT.glass, true)];
      }).flat();
    return [
      ...house.skin(wall, { crease: 0.95 }),
      ...lid.skin(roof, { crease: 0.85 }),
      ...sideWindow(
        house.xAt,
        { from: from + 0.14, to: to - 0.14, low: sill, high: head },
        { frame, panes, width: 0.045 },
      ),
      ...across(to, 1),
      ...across(from, -1),
      ...onSides(
        house.xAt,
        { from: from + 0.1, to: to - 0.1, low: foot + 0.12, high: sill - 0.12 },
        mix(wall, TAR, 0.18),
      ),
    ];
  }

  /**
   * Build a working barge.
   * @param {object} boat Its length, the colour of its hull (color) and that of its deck and hatches (roof), as for src/houseboats.js.
   * @param {number} half Half its beam.
   * @returns {object[]} The parts.
   */
  function working({ length, color, roof }, half) {
    const hull = shapeHull(length, half);
    const { sheer } = hull;
    const [stern, bow] = [-length / 2, length / 2];
    const floorAt = (z) => sheer(hull.shareAt(z, 1)) - 0.3;
    const [holdFrom, holdTo] = [stern + 5.1, bow - 3.9];
    const split = (holdFrom + holdTo) / 2;
    const mast = holdTo + 0.4;
    const railing = [stern + 1.6, stern + 3.2, stern + 5, 0, bow - 3.4].map((z) => [z, 0.62, 0.03]);
    const lightCount = Math.max(2, Math.round(length / 4));
    const lights = Array.from(
      { length: lightCount },
      (_, i) => holdFrom + ((i + 0.5) * (holdTo - holdFrom)) / lightCount,
    );
    return [
      ...hullParts(hull, {
        side: color,
        strake: mix(color, TAR, 0.45),
        bulwark: mix(color, RUST, 0.25),
        deckColor: mix(roof, RUST, 0.25),
      }),
      ...lights.flatMap((z) =>
        sideWindow(
          hull.xAt,
          { from: z - 0.17, to: z + 0.17, low: 0.32, high: 0.58, round: 0.03 },
          { frame: WHITE, width: 0.045 },
        ),
      ),
      ...hatchParts([holdFrom, split - 0.25], half * 0.68, floorAt(0), roof, mix(roof, TAR, 0.35)),
      ...hatchParts([split + 0.25, holdTo], half * 0.68, floorAt(0), roof, mix(roof, TAR, 0.35)),
      ...wheelhouseParts([stern + 2.3, stern + 4.5], half * 0.56, [floorAt(stern + 3), 2.95], {
        wall: VARNISH,
        roof: 0xcfc8b6,
        frame: mix(VARNISH, TAR, 0.35),
      }),
      box([1.1, 0.42, 0.8], [0, floorAt(stern + 1.5) + 0.2, stern + 1.55], mix(roof, TAR, 0.3)),
      tube(
        [
          [0, 1.4, stern + 0.25],
          [0, 1.95, stern + 0.35],
          [0, 1.98, stern + 1.2],
        ],
        0.045,
        VARNISH,
      ),
      ...bollards(floorAt(bow - 1.5), bow - 1.5, 0.42),
      ...bollards(floorAt(stern + 0.95), stern + 0.95, 0.6),
      ...winch(floorAt(bow - 2.5), bow - 2.5, bow),
      rod([0, 0.9, mast], [0, 4.8, mast], 0.09, SPAR, 8),
      rod([0, 1.75, mast - 0.1], [0, 2.35, holdFrom + 0.6], 0.07, SPAR, 7),
      rod([0, 4.6, mast], [0, 2.4, holdFrom + 0.7], 0.014, TINT.rope, 3),
      rod([0, 4.7, mast], [0, 1.75, bow - 0.3], 0.014, STEEL, 3),
      ...SIDES.map((side) =>
        rod([0, 4.6, mast], [side * half * 0.92, 1.15, mast - 0.9], 0.014, STEEL, 3),
      ),
      rod([half * 0.4, 1, stern + 4.8], [half * 0.4, 2.45, stern + 4.8], 0.07, TAR, 7),
      fit.turned(
        [
          [0.13, 0],
          [0.05, 0.12],
          [0, 0.13],
        ],
        [half * 0.4, 2.5, stern + 4.8],
        TAR,
      ),
      ...fit.sideRails(hull, railing, { drops: [0, 0.3], radius: 0.014, color: STEEL }),
      ...fit.ropeCoil([0.75, floorAt(bow - 3.2) + 0.03, bow - 3.2], 0.28),
      ...fit.ropeCoil([-0.6, floorAt(stern + 1) + 0.03, stern + 1.9], 0.24),
      ...fit.planter([-half * 0.45, floorAt(0) + 0.86, split - 1.1], [0.4, 0.9], GREENS),
      ...fit.lifebuoy([half * 0.62, 1.6, stern + 3.4], { isAcross: true }),
      ...tyres(hull, [stern + 3.2, 0, bow - 3.6]),
    ];
  }

  /** Stand a mast up in its stays. */
  const standingMast = ({ mast, bow, half }) => [
    rod([0, 1, mast], [0, 12, mast], 0.1, SPAR, 8),
    rod([0, 11.4, mast], [0, 1.6, bow - 0.3], 0.018, STEEL, 3),
    rod([0.12, 2.2, mast - 0.2], [0.12, 3.05, mast - 5], 0.08, SPAR, 7),
    ...SIDES.flatMap((side) =>
      [-1.4, -0.7].map((aft) =>
        rod([0, 11, mast], [side * half * 0.92, 1.3, mast + aft], 0.018, STEEL, 3),
      ),
    ),
  ];

  /** Lay a mast down along the cabin on crutches, with its furled sail, and hang a leeboard on each side. */
  function loweredMast({ mast, stern, half, leeboard }) {
    const outline = new THREE.Shape()
      .moveTo(-0.25, 0.55)
      .lineTo(0.35, 0.5)
      .lineTo(1.05, -0.75)
      .quadraticCurveTo(0.5, -1.15, -0.55, -1.05);
    return [
      rod([0, 2.5, mast + 1], [0, 3.6, stern + 0.2], 0.13, SPAR, 8),
      tube(
        [
          [0.36, 2.75, mast - 1],
          [0.38, 2.95, mast - 3],
          [0.35, 3.1, stern + 4.5],
          [0.35, 3.3, stern + 1.6],
        ],
        0.17,
        0x8a4a34,
        7,
      ),
      ...[mast - 1.8, mast - 3.4, stern + 3.4].map((z, i) => ({
        geometry: new THREE.TorusGeometry(0.19, 0.02, 4, 9).translate(0.37, 2.84 + i * 0.13, z),
        color: TINT.rope,
      })),
      box([0.14, 1.7, 0.14], [0, 1.7, mast], VARNISH),
      ...SIDES.flatMap((side) => [
        {
          geometry: new THREE.ExtrudeGeometry(outline, { depth: 0.08, bevelEnabled: false })
            .rotateY(-Math.PI / 2)
            .scale(1, 0.85, 1.2)
            .translate(side * (half + 0.1), 0.95, mast - 3.4),
          color: leeboard,
        },
        box([0.03, 0.08, 1.5], [side * (half + 0.16), 0.7, mast - 3.6], TAR),
      ]),
    ];
  }

  /** Fence a roof terrace and set out a table, chairs, tubs and a box on it. */
  function terraceParts([from, to], half, y) {
    const corners = [
      [-half, y, from],
      [-half, y, to],
      [half, y, to],
      [half, y, from],
    ];
    const lifted = (rise) => corners.map(([x, , z]) => [x, y + rise, z]);
    const posts = Math.max(2, Math.round((to - from) / 1.3));
    const middle = (from + to) / 2;
    return [
      ...[0.34, 0.62, 0.9].flatMap((rise) =>
        lifted(rise)
          .slice(1)
          .map((point, i) => rod(lifted(rise)[i], point, rise > 0.8 ? 0.026 : 0.012, TAR, 4)),
      ),
      ...Array.from({ length: posts + 1 }, (_, i) => {
        const z = from + ((to - from) * i) / posts;
        return SIDES.map((side) =>
          rod([side * half, y, z], [side * half, y + 0.9, z], 0.018, TAR, 4),
        );
      }).flat(),
      box([0.8, 0.05, 1.3], [0, y + 0.72, middle - 0.6], 0x9a6236),
      ...SIDES.map((end) =>
        box([0.08, 0.7, 0.08], [0, y + 0.35, middle - 0.6 + end * 0.5], 0x7a4a28),
      ),
      ...SIDES.flatMap((side) =>
        [-0.95, -0.25].flatMap((along) => [
          box([0.42, 0.05, 0.42], [side * 0.72, y + 0.44, middle + along], 0x9a6236),
          box([0.05, 0.5, 0.42], [side * 0.93, y + 0.68, middle + along], 0x9a6236),
          box([0.36, 0.42, 0.36], [side * 0.72, y + 0.21, middle + along], 0x5c3a22),
        ]),
      ),
      ...fit.planter([-half + 0.35, y, to - 0.9], [0.36, 1.2], GREENS, 0x4a4f52),
      ...fit.planter([half - 0.35, y, to - 0.9], [0.36, 1.2], GREENS, 0x4a4f52),
      ...fit.lifebuoy([0.5, y + 0.55, to + 0.07]),
    ];
  }

  /**
   * Build a barge made into a home.
   * @param {object} boat Its length, the colour of its hull (color) and that of its cabins' roofs (roof), as for src/houseboats.js. One with
   *   leeboards, by their colour (leeboard), has its mast lowered.
   * @param {number} half Half its beam.
   * @returns {object[]} The parts.
   */
  function home({ length, color, roof, leeboard }, half) {
    const hull = shapeHull(length, half);
    const { sheer, band } = hull;
    const [stern, bow] = [-length / 2, length / 2];
    const [from, to, mast] = [stern + 1.5, bow - 3.7, bow - 3.2];
    const [foot, top, upper] = [0.85, 2.36, stern + 4.4];
    const wall = half * 0.84;
    const cabin = createShell(
      [
        [from, foot, top, wall * 0.8],
        [from + 0.15, foot, top, wall * 0.92],
        [from + 0.5, foot, top, wall],
        [to - 0.5, foot, top, wall],
        [to - 0.15, foot, top, wall * 0.92],
        [to, foot, top, wall * 0.8],
      ],
      roundSection(14, 0.03),
    );
    const lid = createShell(
      [
        [from - 0.15, top, top + 0.07, wall * 0.9],
        [from + 0.4, top, top + 0.07, wall * 1.05],
        [to - 0.4, top, top + 0.07, wall * 1.05],
        [to + 0.15, top, top + 0.07, wall * 0.9],
      ],
      roundSection(6, 0),
    );
    const roofTop = top + 0.08;
    const first = upper + 0.5;
    const pitch = (to - 0.3 - first) / 3;
    const below = (drop) => (share) => sheer(share) - drop;
    return [
      ...hullParts(hull, {
        side: color,
        strake: mix(color, TAR, 0.4),
        bulwark: color,
        deckColor: 0x8a8f8c,
      }),
      ...band([0.012, below(0.27)], [0.012, below(0.23)], WHITE),
      ...[-0.25, 0, 0.22].flatMap((share) =>
        sideWindow(
          hull.xAt,
          {
            from: length * share - 0.55,
            to: length * share + 0.55,
            low: 0.36,
            high: 0.55,
            round: 0.09,
          },
          { frame: TINT.chrome, panes: 3 },
        ),
      ),
      ...cabin.skin(WHITE, { crease: 0.7 }),
      ...lid.skin(roof),
      ...[0, 1, 2].flatMap((i) => {
        const z = first + pitch * (i + 0.5);
        return i === 1
          ? sideWindow(
              cabin.xAt,
              { from: z - 0.42, to: z + 0.42, low: 1, high: 2.1 },
              { frame: 0x2f3437, panes: 2, width: 0.05 },
            )
          : sideWindow(
              cabin.xAt,
              { from: z - 0.75, to: z + 0.75, low: 1.45, high: 1.93, round: 0.2 },
              { frame: 0x3a3f42, panes: 4, hasCurtains: true },
            );
      }),
      ...porthole(cabin.xAt, [from + 0.95, 1.72], 0.2, TINT.chrome),
      ...porthole(cabin.xAt, [from + 2.1, 1.72], 0.2, TINT.chrome),
      ...wheelhouseParts([from + 0.25, upper], half * 0.62, [roofTop - 0.02, roofTop + 1.35], {
        wall: WHITE,
        roof,
        frame: 0x2f3437,
        panes: 3,
      }),
      box([0.8, 1.2, 0.04], [0.3, 1.55, to + 0.02], 0x2f3437),
      { ...box([0.66, 1.05, 0.04], [0.3, 1.55, to + 0.035], TINT.glass), isGlossy: true },
      ...bollards(sheer(0.93) - 0.28, bow - 1.3, 0.4),
      ...winch(sheer(0.88) - 0.28, bow - 2.1, bow),
      ...bollards(sheer(0.04) - 0.28, stern + 0.75, 0.5),
      ...fit.fenders(hull, [stern + 3, 0.3, bow - 4], TINT.white, { size: 0.14, long: 0.7 }),
      ...(leeboard
        ? loweredMast({ mast, stern, half, leeboard })
        : [
            ...standingMast({ mast, bow, half }),
            ...terraceParts([upper + 0.35, to - 0.3], wall * 0.94, roofTop),
          ]),
    ];
  }

  return { working, home };
})();
