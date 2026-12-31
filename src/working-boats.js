/*
 * Smaller boats about the river: a harbour launch with a console and a frame over its motors, after one at Teddington; a steel workboat
 * with a wheelhouse; a low tug; an inflatable; a rowing dinghy; and a motor boat laid up under a lashed cover.
 */
WeirPool.workingBoats = (() => {
  const { lerp } = WeirPool.util;
  const { createHull, createShell, roundSection, surface, SIDES } = WeirPool.boatShapes;
  const fit = WeirPool.boatFittings;
  const { mouldedPlan, paintedHull, pulpit } = WeirPool.cruiserModels;
  const { TINT, tube, rod, box, sideWindow } = fit;
  const [TAR, WHITE, STEEL] = [0x24262a, 0xf0efe9, 0x9aa1a3];
  const level = (y) => () => y;

  /** Line an open boat: its inner sides, down to a floor, and its rim. */
  const openInside = ({ sheer, band, deck }, floor, thick, lining, sole, rim) => [
    ...band([-thick, level(floor)], [-thick, sheer], lining, { isInside: true, rows: 2 }),
    ...band(
      [0.02, (share) => sheer(share) + 0.005],
      [-thick - 0.01, (share) => sheer(share) + 0.005],
      rim,
    ),
    deck(level(floor), sole, { inset: thick }),
  ];

  /** Build the harbour launch, by its length and the colours of its hull (color) and frame (roof), and half its beam. */
  function launch({ length, color, roof }, half) {
    const at = (share) => share * length;
    const hull = createHull({
      length,
      half,
      plan: mouldedPlan(0.94, 2.8),
      sheer: (share) => 0.62 + 0.24 * Math.max(0, share - 0.3) ** 1.6,
      rake: 0.7,
    });
    const { sheer, deck, band, halfAt, transom } = hull;
    const below = (drop) => (share) => sheer(share) - drop;
    const frame = (z, wide, tall, lean) =>
      tube(
        [
          [-wide, 0.6, z],
          [-wide, tall - 0.12, z + lean],
          [-wide + 0.12, tall, z + lean],
          [wide - 0.12, tall, z + lean],
          [wide, tall - 0.12, z + lean],
          [wide, 0.6, z],
        ],
        0.027,
        roof,
        6,
      );
    const helm = createShell(
      [
        [at(-0.09), 0.3, 1.16, 0.42],
        [at(-0.03), 0.3, 1.2, 0.42],
        [at(0.05), 0.3, 0.86, 0.38],
      ],
      roundSection(7, 0.06),
    );
    const screen = createShell(
      [
        [at(-0.055), 1.12, 1.52, 0.34],
        [at(0.012), 1.02, 1.08, 0.36],
      ],
      roundSection(5, 0.1),
    );
    return [
      ...paintedHull(hull, {
        top: color,
        bottom: 0x8d8c80,
        line: color,
        strake: TAR,
        waterline: 0.08,
      }),
      ...band([0, below(0.17)], [0.05, below(0.14)], TAR),
      ...band([0.05, below(0.14)], [0, below(0.09)], TAR),
      ...band([-0.16, level(0.28)], [-0.13, sheer], color, { to: 0.86, isInside: true }),
      ...SIDES.map((side) => deck(sheer, color, { to: 0.86, across: [side * 0.84, side] })),
      deck(level(0.28), 0x9da09a, { to: 0.86, inset: 0.06 }),
      deck(sheer, color, { from: 0.84, crown: 0.04 }),
      transom(0.28, sheer(0), color),
      ...helm.skin(color),
      ...screen.skin(0x8fa3ab, { isGlossy: true }),
      box([0.62, 0.3, 0.42], [0, 0.62, at(-0.16)], 0x3b4044),
      box([0.62, 0.32, 0.34], [0, 0.44, at(-0.16)], color),
      {
        geometry: new THREE.TorusGeometry(0.16, 0.015, 5, 12)
          .rotateX(-0.5)
          .translate(0, 1.12, at(-0.1)),
        color: TAR,
      },
      frame(at(-0.5) + 0.42, halfAt(0.08, 0.6) - 0.1, 1.86, 0.16),
      ...SIDES.flatMap((side) => [
        rod(
          [side * (halfAt(0.2, 0.6) - 0.1), 0.62, at(-0.27)],
          [side * (halfAt(0.08, 0.6) - 0.1), 1.6, at(-0.5) + 0.55],
          0.022,
          roof,
        ),
        box([0.2, 0.09, 0.1], [side * 0.36, 1.94, at(-0.5) + 0.58], 0xe0b52a),
      ]),
      ...fit.outboard([-0.3, 0.7, at(-0.5) - 0.02], 0x24282c, 0.85),
      ...fit.outboard([0.3, 0.7, at(-0.5) - 0.02], 0x24282c, 0.85),
      ...pulpit(hull, 0.62, 0.34),
      ...fit.ropeCoil([0.2, 0.3, at(0.2)], 0.19),
      box([0.5, 0.26, 0.4], [-0.2, 0.42, at(0.26)], 0xc0452c),
      ...fit.fenders(hull, [at(-0.3), at(0.14)], WHITE, { size: 0.08, long: 0.38 }),
      ...fit.cleat([0, sheer(0.93) + 0.04, at(0.43)]),
    ];
  }

  /**
   * Build a steel wheelhouse with raked windows ahead, windows each side and an overhanging lid.
   * @param {object} place Where its back is (from), the head and foot of its raked front (to, front), and the heights of its foot, of the
   *   sill of its front (brow) and of its top.
   * @param {number} wide Half its width at the back.
   * @param {number} color Its colour.
   * @returns {object[]} The parts.
   */
  function wheelhouse({ from, to, front, foot, brow, top }, wide, color) {
    const slant = front - to;
    const house = createShell(
      [
        [from, foot, top, wide],
        [to, foot, top, wide * 0.97],
        [front, foot, brow, wide * 0.92],
      ],
      roundSection(12, 0.08),
    );
    const lid = createShell(
      [
        [from - 0.3, top - 0.02, top + 0.11, wide * 1.04],
        [to + 0.25, top - 0.02, top + 0.11, wide * 1.01],
      ],
      roundSection(4, 0),
    );
    return [
      ...house.skin(color),
      ...lid.skin(WHITE),
      ...sideWindow(
        house.xAt,
        { from: from + 0.2, to: to - 0.2, low: brow + 0.07, high: top - 0.26, round: 0.06 },
        { frame: TAR, panes: to - from > 1.8 ? 3 : 2 },
      ),
      ...SIDES.flatMap((side) => [
        house.patch([front - slant * 0.13, to + slant * 0.1], [side * 0.02, side * 0.52], TAR, {
          corner: 0.08,
        }),
        house.patch(
          [front - slant * 0.18, to + slant * 0.15],
          [side * 0.05, side * 0.49],
          TINT.glass,
          { corner: 0.08, out: 0.03, isGlossy: true },
        ),
      ]),
    ];
  }

  /** Hang tyres along both sides of a hull, at places along it and a height. */
  const tyres = (hull, places, y) =>
    places.flatMap((z) =>
      SIDES.map((side) => ({
        geometry: new THREE.TorusGeometry(0.24, 0.085, 6, 12)
          .rotateY(Math.PI / 2)
          .translate(side * (hull.xAt(z, y) + 0.12), y, z),
        color: TAR,
      })),
    );

  /** Build the steel workboat, by its length and the colours of its hull (color) and wheelhouse (roof), and half its beam. */
  function workboat({ length, color, roof }, half) {
    const at = (share) => share * length;
    const hull = createHull({
      length,
      half,
      plan: mouldedPlan(0.88, 2.7),
      sheer: (share) => 1.18 + 0.5 * Math.max(0, share - 0.45) ** 1.7,
      rake: 0.7,
      count: 26,
    });
    const { sheer, band, deck, transom } = hull;
    const below = (drop) => (share) => sheer(share) - drop;
    const floor = 1.02;
    const mastAt = at(0.02);
    return [
      box([0.3, 0.5, length * 0.7], [0, -0.85, -length * 0.08], TAR),
      ...band([-0.4, level(-0.75)], [0, level(-0.3)], TAR),
      ...paintedHull(hull, { top: color, bottom: TAR, line: WHITE, strake: TAR, waterline: 0.16 }),
      transom(-0.75, -0.3, TAR),
      ...band([0, below(0.5)], [0.07, below(0.46)], TAR),
      ...band([0.07, below(0.46)], [0.07, below(0.38)], TAR),
      ...band([0.07, below(0.38)], [0, below(0.34)], TAR),
      ...band([-0.08, level(floor)], [-0.08, sheer], color, { isInside: true }),
      deck(level(floor), 0x6f7573, { inset: 0.05 }),
      ...wheelhouse(
        { from: at(-0.08), to: at(0.2), front: at(0.26), foot: floor, brow: 2.05, top: 3.02 },
        half * 0.68,
        roof,
      ),
      box([0.62, 1.7, 0.04], [0.3, floor + 0.9, at(-0.08) - 0.01], 0x4a5054),
      { ...box([0.42, 0.55, 0.04], [0.3, 2.4, at(-0.08) - 0.025], TINT.glass), isGlossy: true },
      rod([0, 3.1, mastAt], [0, 5.3, mastAt - 0.2], 0.045, STEEL, 7),
      box([1.5, 0.05, 0.05], [0, 4.6, mastAt - 0.13], STEEL),
      ...[-0.7, 0.7].map((x) => box([0.16, 0.12, 0.1], [x, 4.52, mastAt - 0.08], 0xe0b52a)),
      fit.turned(
        [
          [0.17, 0],
          [0.23, 0.05],
          [0.23, 0.13],
          [0, 0.2],
        ],
        [-0.4, 3.14, at(0.08)],
        WHITE,
        11,
      ),
      ...fit.searchlight([0.42, 3.12, at(0.18)]),
      ...fit.sideRails(
        hull,
        [-0.46, -0.32, -0.18, -0.06].map((share) => [at(share), 0.8, 0.06]),
        { drops: [0, 0.38], radius: 0.02, color: STEEL },
      ),
      ...SIDES.map((side) => box([0.05, 0.7, 0.4], [side * 0.35, floor + 0.35, at(-0.24)], TAR)),
      rod([-0.45, floor + 0.55, at(-0.24)], [0.45, floor + 0.55, at(-0.24)], 0.19, 0xb79a52, 10),
      box([0.9, 0.5, 0.8], [-0.4, floor + 0.25, at(-0.37)], 0x5f6769),
      ...fit.ropeCoil([0.55, floor + 0.02, at(-0.39)], 0.28),
      ...fit.lifebuoy([half * 0.7, 1.9, at(-0.02)], { isAcross: true }),
      ...fit.cleat([0, floor + 0.02, at(0.38)], TAR),
      ...tyres(hull, [at(-0.34), at(-0.1), at(0.16)], 0.65),
    ];
  }

  /** Fit out the after deck of a tug: an engine casing with its skylight, a funnel, and a towing post with its hook and rope. */
  function towingGear(at, half, floor, color) {
    const [casing, post] = [at(-0.12), at(-0.3)];
    return [
      box([half * 0.95, 0.5, 2.6], [0, floor + 0.25, casing], color),
      box([half * 1.02, 0.05, 2.7], [0, floor + 0.52, casing], TAR),
      ...SIDES.map((side) => ({
        ...box(
          [half * 0.36, 0.03, 0.8],
          [side * half * 0.22, floor + 0.56, casing - 0.5],
          TINT.glass,
        ),
        isGlossy: true,
      })),
      fit.turned(
        [
          [0.27, 0],
          [0.25, 1.35],
          [0.28, 1.37],
          [0.28, 1.45],
          [0.16, 1.45],
        ],
        [0, floor + 0.5, casing + 0.75],
        color,
        14,
      ),
      rod([0, floor + 1.45, casing + 0.75], [0, floor + 1.72, casing + 0.75], 0.262, 0xb3261d, 14),
      ...SIDES.map((side) =>
        rod([side * 0.32, floor, post], [side * 0.32, floor + 0.85, post], 0.09, TAR, 9),
      ),
      rod([-0.5, floor + 0.62, post], [0.5, floor + 0.62, post], 0.07, TAR, 8),
      ...fit.ropeCoil([0.1, floor + 0.02, at(-0.39)], 0.32),
    ];
  }

  /** Fit out the after deck of a small workboat: a folded crane on its post, a crate and a coil of rope. */
  function liftingGear(at, half, floor, color) {
    const post = at(-0.08);
    const steel = new THREE.Color(color).multiplyScalar(0.9).getHex();
    return [
      rod([half * 0.42, floor, post], [half * 0.42, floor + 1.35, post], 0.11, TAR, 10),
      rod(
        [half * 0.42, floor + 1.3, post],
        [half * 0.3, floor + 1.95, post - 1.5],
        0.075,
        steel,
        8,
      ),
      rod(
        [half * 0.3, floor + 1.95, post - 1.5],
        [half * 0.2, floor + 1.3, post - 2.3],
        0.055,
        steel,
      ),
      rod(
        [half * 0.42, floor + 0.7, post - 0.1],
        [half * 0.34, floor + 1.68, post - 0.95],
        0.035,
        STEEL,
      ),
      rod(
        [half * 0.2, floor + 1.3, post - 2.3],
        [half * 0.2, floor + 0.85, post - 2.3],
        0.012,
        TAR,
        4,
      ),
      box([0.75, 0.42, 0.95], [-half * 0.4, floor + 0.21, at(-0.2)], 0x5f6769),
      ...fit.ropeCoil([-half * 0.3, floor + 0.02, at(-0.37)], 0.25),
    ];
  }

  /**
   * Build a low river tug with a rounded stern; a short one is a workboat with a crane in place of the towing gear.
   * @param {object} boat Its length and the colours of its hull (color) and house (roof), as for src/houseboats.js.
   * @param {number} half Half its beam.
   * @returns {object[]} The parts.
   */
  function tug({ length, color, roof }, half) {
    const at = (share) => share * length;
    const isLong = length > 10;
    const moulded = mouldedPlan(0.96, 2.5);
    const hull = createHull({
      length,
      half,
      plan: (share, up) =>
        moulded(share, up) * lerp(0.42, 1, Math.sqrt(1 - Math.max(0, 1 - share / 0.13) ** 2)),
      sheer: (share) =>
        0.92 + 0.62 * Math.max(0, share - 0.4) ** 1.6 + 0.5 * Math.max(0, 0.3 - share) ** 1.6,
      rake: 0.55,
      count: 34,
    });
    const { sheer, band, deck, transom } = hull;
    const below = (drop) => (share) => sheer(share) - drop;
    const floor = 0.66;
    const [from, to] = [at(0.03), at(isLong ? 0.17 : 0.18)];
    const base = isLong ? 1.5 : floor;
    const cabin = createShell(
      [
        [at(0.01), floor, base, half * 0.68],
        [at(0.25), floor, base, half * 0.6],
        [at(0.29), floor, base - 0.12, half * 0.5],
      ],
      roundSection(9, 0.05),
    );
    const mast = from + 0.25;
    const top = base + (isLong ? 1.6 : 2.2);
    return [
      ...paintedHull(hull, { top: color, bottom: TAR, line: WHITE, strake: TAR, waterline: 0.12 }),
      ...band([0, below(0.46)], [0.08, below(0.42)], TAR),
      ...band([0.08, below(0.42)], [0.08, below(0.32)], TAR),
      ...band([0.08, below(0.32)], [0, below(0.28)], TAR),
      ...band([-0.07, level(floor)], [-0.07, sheer], color, { isInside: true }),
      ...band([0, (s) => sheer(s) + 0.004], [-0.08, (s) => sheer(s) + 0.004], TAR),
      transom(floor, sheer(0) - 0.01, color),
      deck(level(floor), 0x5d6362, { inset: 0.05 }),
      ...(isLong
        ? [
            ...cabin.skin(roof),
            ...[0.06, 0.13, 0.2].flatMap((share) =>
              fit.porthole(cabin.xAt, [at(share), floor + 0.48], 0.12),
            ),
          ]
        : []),
      ...wheelhouse(
        { from, to, front: to + 0.4, foot: base - 0.03, brow: top - 0.95, top },
        half * (isLong ? 0.56 : 0.62),
        roof,
      ),
      box([0.55, top - base - 0.25, 0.04], [0, (top + base) / 2 - 0.1, from - 0.01], 0x4a3a2c),
      rod([0, top + 0.1, mast], [0, top + 1.9, mast - 0.15], 0.04, STEEL, 7),
      box([1, 0.04, 0.04], [0, top + 1.25, mast - 0.1], STEEL),
      box([0.14, 0.14, 0.14], [0, top + 1.6, mast], WHITE),
      ...fit.searchlight([half * 0.3, top + 0.1, to]),
      ...fit.lifebuoy([half * 0.66, top - 1.35 + (isLong ? 0.15 : 0), from + 0.35], {
        isAcross: true,
      }),
      ...(isLong ? towingGear : liftingGear)(at, half, floor, isLong ? 0x2f3438 : roof),
      ...SIDES.map((side) =>
        rod([side * 0.2, floor, at(0.38)], [side * 0.2, floor + 0.55, at(0.38)], 0.075, TAR, 9),
      ),
      rod([-0.32, floor + 0.4, at(0.38)], [0.32, floor + 0.4, at(0.38)], 0.05, TAR, 7),
      ...fit.ropeCoil([0, floor + 0.02, at(0.33)], 0.22),
      ...pulpit(hull, 0.74, 0.5, WHITE),
      ...tyres(
        hull,
        (isLong ? [-0.36, -0.2, -0.03, 0.14, 0.28] : [-0.32, -0.05, 0.2]).map(at),
        0.5,
      ),
    ];
  }

  /** Build a small inflatable, by its length and the colours of its tubes (color) and motor (roof), and half its beam. */
  function inflatable({ length, color, roof }, half) {
    const at = (share) => share * length;
    const [thick, y] = [0.21, 0.24];
    const reach = half - thick;
    const seat = new THREE.Color(roof).multiplyScalar(1.5).getHex();
    return [
      tube(
        [
          [-reach, y, at(-0.5)],
          [-reach, y, at(0.1)],
          [-reach * 0.82, y + 0.05, at(0.3)],
          [0, y + 0.15, at(0.45)],
          [reach * 0.82, y + 0.05, at(0.3)],
          [reach, y, at(0.1)],
          [reach, y, at(-0.5)],
        ],
        thick,
        color,
        12,
      ),
      ...SIDES.flatMap((side) =>
        [
          fit.turned(
            [
              [thick, 0],
              [0, 0.28],
            ],
            [0, 0, 0],
            roof,
            12,
          ),
        ].map((part) => ({
          ...part,
          geometry: part.geometry.rotateX(-Math.PI / 2).translate(side * reach, y, at(-0.5)),
        })),
      ),
      box([reach * 2, 0.05, length * 0.72], [0, 0.12, at(-0.08)], 0x8a9092),
      box([reach * 1.7, 0.42, 0.06], [0, 0.32, at(-0.4)], roof),
      ...[-0.18, 0.1].map((share) => box([reach * 1.8, 0.05, 0.26], [0, 0.4, at(share)], seat)),
      ...fit.outboard([0, 0.6, at(-0.42)], roof, 0.8),
      ...fit.ropeCoil([0, 0.15, at(0.24)], 0.13),
    ];
  }

  /** Build the rowing dinghy, by its length and the colours of its hull (color) and seats (roof), and half its beam. */
  function dinghy({ length, color, roof }, half) {
    const at = (share) => share * length;
    const hull = createHull({
      length,
      half,
      plan: mouldedPlan(0.74, 2.2),
      sheer: (share) => 0.36 + 0.16 * (share - 0.35) ** 2 * 4,
      rake: 0.35,
      count: 14,
    });
    const { sheer, band, transom, halfAt } = hull;
    const lining = new THREE.Color(color).lerp(new THREE.Color(roof), 0.55).getHex();
    return [
      ...band([0, level(-0.14)], [0, sheer], color, { rows: 4 }),
      ...band([0.005, (s) => sheer(s) - 0.07], [0.028, (s) => sheer(s) - 0.055], roof),
      ...band([0.028, (s) => sheer(s) - 0.055], [0.028, sheer], roof),
      transom(-0.14, sheer(0), roof),
      ...hull.bottom(-0.14, 0.05, color),
      ...openInside(hull, 0.05, 0.03, lining, lining, roof),
      ...[-0.36, -0.06, 0.24].map((share) =>
        box([halfAt(share + 0.5, 0.26) * 1.92, 0.035, 0.24], [0, 0.26, at(share)], roof),
      ),
      ...SIDES.flatMap((side) => [
        rod([side * 0.16, 0.31, at(-0.34)], [side * 0.2, 0.33, at(0.2)], 0.022, 0xc9a56a),
        box([0.12, 0.02, 0.5], [side * 0.2, 0.33, at(0.2) + 0.24], 0xc9a56a),
        rod(
          [side * halfAt(0.46, 0.3), 0.36, at(-0.02)],
          [side * halfAt(0.46, 0.3), 0.47, at(-0.02)],
          0.014,
          TINT.brass,
        ),
      ]),
      ...fit.ropeCoil([0, 0.08, at(0.36)], 0.1),
    ];
  }

  /** Build the laid-up motor boat, by its length and the colours of its hull (color) and cover (roof), and half its beam. */
  function covered({ length, color, roof }, half) {
    const at = (share) => share * length;
    const hull = createHull({
      length,
      half,
      plan: mouldedPlan(0.9, 2),
      sheer: (share) => 0.66 + 0.26 * Math.max(0, share - 0.3) ** 1.6,
      rake: 0.9,
    });
    const { sheer } = hull;
    const poles = [
      [0.04, 0.34],
      [0.13, 0.62],
      [0.23, 0.56],
      [0.34, 0.86],
      [0.45, 0.76],
      [0.55, 0.82],
      [0.67, 0.5],
      [0.79, 0.42],
      [0.9, 0.2],
      [0.965, 0.08],
    ];
    const sheet = createShell(
      poles.map(([share, rise], i) => {
        const y = sheer(share);
        return [
          hull.zAt(share, y),
          y - 0.16 - (i % 2) * 0.05,
          y + rise,
          hull.halfAt(share, y) + 0.045,
        ];
      }),
      [
        [1, 0],
        [1, 0.26],
        [0.8, 0.52],
        [0.42, 0.82],
        [0.12, 0.97],
        [0, 1],
      ],
    );
    const seam = new THREE.Color(roof).multiplyScalar(0.72).getHex();
    const isLong = length > 8;
    return [
      ...paintedHull(hull, { top: color, bottom: 0x2b3036, line: WHITE, strake: 0x5a5e60 }),
      ...sheet.skin(roof, { crease: 0.8 }),
      ...[1, 3, 5, 7].map((i) => {
        const [share] = poles[i];
        const z = hull.zAt(share, sheer(share));
        return tube(
          Array.from({ length: 11 }, (_, k) => {
            const [x, y] = sheet.pointAt(z, lerp(-1, 1, k / 10));
            return [x * 1.01, y + 0.01, z];
          }),
          0.012,
          seam,
          4,
        );
      }),
      tube(
        poles.map(([share]) => {
          const z = hull.zAt(share, sheer(share));
          return [0, sheet.topAt(z) + 0.008, z];
        }),
        0.014,
        seam,
        4,
      ),
      ...pulpit(hull, 0.78, 0.34),
      ...(isLong
        ? [box([half * 1.5, 0.06, 0.45], [0, 0.3, at(-0.5) - 0.2], 0x9a8a70)]
        : fit.outboard([0, 0.78, at(-0.5) - 0.02], 0x2a2e32, 0.95)),
      ...fit.fenders(hull, [at(-0.3), at(0.02), at(0.24)], isLong ? TINT.navy : WHITE, {
        size: 0.09,
        long: 0.44,
      }),
      surface(
        [
          [
            [-0.2, sheer(0) + 0.02, at(-0.5) + 0.02],
            [0.2, sheer(0) + 0.02, at(-0.5) + 0.02],
          ],
          [
            [-0.2, sheer(0) + 0.1, at(-0.5) + 0.06],
            [0.2, sheer(0) + 0.1, at(-0.5) + 0.06],
          ],
        ],
        TAR,
        { outward: () => [0, 0, -1] },
      ),
    ];
  }

  return { launch, workboat, tug, inflatable, dinghy, covered };
})();
