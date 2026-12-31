/*
 * Models of motor boats, each after photographs of a boat common on the Thames: a small day boat with an outboard, after a Shetland; a cabin
 * cruiser with a canopy, after a Freeman 22; a centre-cockpit cruiser with an aft cabin and a cruiser with a flying bridge, after Brooms;
 * a varnished slipper launch; and an old workboat under a tarpaulin. Their colours are after the boats at Teddington Harbour.
 */
WeirPool.cruiserModels = (() => {
  const { lerp } = WeirPool.util;
  const { SIDES, createHull, createShell, roundSection, onSides, surface } = WeirPool.boatShapes;
  const fit = WeirPool.boatFittings;
  const { TINT, tube, rod, box, sideWindow } = fit;
  const GEL = 0xe6e3da;
  const DECK = 0xc3c9c9;
  const HATCH = 0x9fb0b8;
  const HIDE = 0xe6dfcf;

  /** Give a moulded hull's half width: full aft, fine forward and finer at the water, with flare above it. */
  const mouldedPlan =
    (stern, fine = 1.9) =>
    (share, up) => {
      const forward = Math.max(0, (share - 0.42) / 0.58);
      const aft = Math.min(1, share / 0.42);
      const above = Math.max(0, up);
      return (
        lerp(stern, 1, Math.sin((aft * Math.PI) / 2)) *
        (1 - forward ** (fine + 1.7 * above)) *
        lerp(0.84, 1, up ** 2 * Math.sign(up) * 0.4 + 0.6 * Math.max(0, up))
      );
    };

  /** Paint a hull: antifouling, a boot line, its topsides, a rubbing strake at the sheer, and its deck edge. */
  function paintedHull(hull, { top, bottom, line, strake, waterline = 0.1 }) {
    const { sheer, band, transom } = hull;
    const level = (y) => () => y;
    const below = (drop) => (share) => sheer(share) - drop;
    return [
      ...band([0, level(-0.35)], [0, level(waterline)], bottom, { rows: 2 }),
      ...band([0.006, level(waterline)], [0.006, level(waterline + 0.045)], line),
      ...band([0, level(waterline + 0.04)], [0, sheer], top, { rows: 5 }),
      ...band([0, below(0.1)], [0.04, below(0.075)], strake),
      ...band([0.04, below(0.075)], [0.04, below(0.03)], strake),
      ...band([0.04, below(0.03)], [-0.02, below(0)], strake),
      transom(waterline, sheer(0), top),
      transom(-0.35, waterline, bottom),
      ...hull.bottom(-0.35, 0.22, bottom),
    ];
  }

  /** Bend a pulpit rail round a bow, with its legs, from a share of the length on each side. */
  function pulpit(hull, from, height, color = TINT.chrome) {
    const at = (side, share, up) => {
      const y = hull.sheer(share);
      return [side * Math.max(0, hull.halfAt(share, y) - 0.07), y + up, hull.zAt(share, y)];
    };
    const tip = at(0, 0.99, height);
    const middle = lerp(from, 1, 0.55);
    return [
      tube(
        [
          at(-1, from, 0.02),
          at(-1, middle, height * 0.92),
          at(-1, 0.95, height),
          [0, tip[1], tip[2] + 0.12],
          at(1, 0.95, height),
          at(1, middle, height * 0.92),
          at(1, from, 0.02),
        ],
        0.016,
        color,
      ),
      ...SIDES.flatMap((side) =>
        [middle, 0.95].map((share) =>
          rod(at(side, share, 0), at(side, share, height * 0.95), 0.013, color),
        ),
      ),
    ];
  }

  /** Lay a curved windscreen on a shell as two front panes and a frame round them. */
  const raisedScreen = (shell, [low, high], reach, corner = 0.12) =>
    SIDES.flatMap((side) => [
      shell.patch([low, high], [side * 0.01, side * reach], TINT.chrome, { out: 0.01, corner }),
      shell.patch(
        [lerp(low, high, 0.1), lerp(low, high, 0.9)],
        [side * 0.035, side * (reach - 0.035)],
        TINT.glass,
        { out: 0.026, corner, isGlossy: true },
      ),
    ]);

  /** Build the insides of an open cockpit: a floor, lining and stern bench. */
  function cockpit(hull, [from, to], floor, lining, cushions) {
    const { sheer, band, deck } = hull;
    const [start, end] = [from, to].map((share) => hull.zAt(share, floor));
    const reach = hull.halfAt((from + to) / 2, floor) - 0.12;
    return [
      deck(() => floor, 0x8a7f6d, { from, to, inset: 0.05 }),
      ...band([-0.14, () => floor], [-0.1, sheer], lining, { from, to, isInside: true }),
      ...SIDES.map((side) => deck(sheer, lining, { from, to, across: [side * 0.86, side] })),
      box([reach * 1.8, 0.34, 0.45], [0, floor + 0.17, start + 0.3], lining),
      box([reach * 1.7, 0.09, 0.42], [0, floor + 0.38, start + 0.3], cushions),
      box([reach * 1.7, 0.34, 0.08], [0, floor + 0.55, start + 0.09], cushions),
      ...SIDES.flatMap((side) => [
        box([0.42, 0.45, 0.42], [side * reach * 0.52, floor + 0.24, end - 0.75], lining),
        box([0.42, 0.42, 0.08], [side * reach * 0.52, floor + 0.62, end - 0.95], cushions),
      ]),
    ];
  }

  /** Build the day boat: a low cuddy with one long window each side, a wrapped windscreen, and a cover or an open cockpit. */
  function dayBoat({ hull: top, bottom, stripe, canvas, motor, isOpen }) {
    const hull = createHull({
      length: 5.4,
      half: 0.96,
      plan: mouldedPlan(0.9),
      sheer: (share) => 0.6 + 0.24 * Math.max(0, share - 0.2) ** 1.6,
      rake: 0.95,
    });
    const { sheer, deck, band } = hull;
    const cabin = createShell(
      [
        [-0.45, 0.62, 1.33, 0.76],
        [0.1, 0.64, 1.33, 0.77],
        [0.65, 0.66, 1.27, 0.74],
        [0.95, 0.67, 1.18, 0.68],
        [1.45, 0.7, 0.86, 0.55],
        [1.6, 0.72, 0.74, 0.42],
      ],
      roundSection(5, 0.16),
    );
    const screen = createShell(
      [
        [-1, 1.18, 1.68, 0.66],
        [-0.5, 1.22, 1.72, 0.64],
        [-0.08, 1.28, 1.34, 0.55],
      ],
      roundSection(5, 0.12),
    );
    const fromBow = hull.shareAt(-0.45, 0.6);
    const parts = [
      ...paintedHull(hull, { top, bottom, line: TINT.white, strake: 0x2b2e31 }),
      ...band([0.008, (s) => sheer(s) * 0.52], [0.008, (s) => sheer(s) * 0.78], stripe, {
        to: 0.93,
        rows: 2,
      }),
      deck(sheer, GEL, { from: fromBow, to: 1, crown: 0.05 }),
      ...cabin.skin(GEL),
      box([0.55, 0.03, 0.5], [0, 1.34, 0.3], HATCH),
      ...sideWindow(
        cabin.xAt,
        { from: -0.32, to: 0.82, low: 0.84, high: 1.12, round: 0.13, leanTo: -0.22 },
        { hasCurtains: true, frame: 0x2a2d30, width: 0.025 },
      ),
      ...raisedScreen(cabin, [1.4, 1.02], 0.42),
      ...pulpit(hull, 0.74, 0.32),
      ...fit.outboard([0, 0.74, -2.72], motor, 0.95),
      ...fit.fenders(hull, [-1.7, 0.7], TINT.navy, { size: 0.085, long: 0.42 }),
      ...fit.cleat([0, sheer(0.93) + 0.04, 2.15]),
      ...SIDES.flatMap((side) =>
        fit.cleat([side * 0.78, sheer(0.05), -2.4]).concat([
          tube(
            [
              [side * 0.42, 1.36, 0.6],
              [side * 0.44, 1.39, 0.2],
              [side * 0.44, 1.37, -0.3],
            ],
            0.02,
            TINT.teak,
          ),
        ]),
      ),
    ];
    if (isOpen)
      parts.push(
        ...cockpit(hull, [0.015, fromBow], 0.22, GEL, HIDE),
        ...raisedScreen(screen, [-0.12, -0.46], 0.55, 0.06),
        ...sideWindow(
          screen.xAt,
          { from: -0.95, to: -0.2, low: 1.26, high: 1.58, leanTo: -0.26 },
          { width: 0.025 },
        ),
        box([0.9, 0.2, 0.36], [0.1, 0.72, -2.25], canvas),
      );
    else {
      const cover = createShell(
        [
          [-2.62, 0.55, 0.72, 0.8],
          [-2.2, 0.55, 0.98, 0.9],
          [-1.6, 0.56, 1.36, 0.93],
          [-1.05, 0.58, 1.7, 0.9],
          [-0.5, 0.62, 1.73, 0.8],
          [-0.42, 1.1, 1.68, 0.68],
        ],
        roundSection(3.4, 0.14),
      );
      parts.push(
        ...cover.skin(canvas),
        ...raisedScreen(screen, [-0.12, -0.46], 0.55, 0.06),
        ...sideWindow(
          cover.xAt,
          { from: -1.5, to: -0.75, low: 1.02, high: 1.42, round: 0.08, leanFrom: 0.22 },
          { frame: canvas, width: 0.02 },
        ),
      );
    }
    return { length: 5.4, parts };
  }

  /** Build the cabin cruiser: a rounded coachroof, sheer stepped down aft, a raked screen and a canopy over the cockpit. */
  function cabinCruiser({ hull: top, bottom, strake, canvas, stripe, cabin: house = GEL }) {
    const step = (share) => 0.17 * (1 / (1 + Math.exp((0.46 - share) * 45)));
    const hull = createHull({
      length: 6.9,
      half: 1.17,
      plan: mouldedPlan(0.9, 2.1),
      sheer: (share) => 0.78 + step(share) + 0.2 * Math.max(0, share - 0.5) ** 1.5,
      rake: 0.85,
      count: 30,
    });
    const { sheer, deck, band } = hull;
    const cabin = createShell(
      [
        [-2.3, 0.74, 0.98, 0.99],
        [-2, 0.75, 1.1, 1],
        [-1.7, 0.76, 1.42, 1],
        [-1.5, 0.76, 1.78, 0.99],
        [-0.6, 0.78, 1.83, 0.99],
        [0.6, 0.85, 1.78, 0.93],
        [1.3, 0.9, 1.68, 0.84],
        [1.72, 0.92, 1.56, 0.74],
        [1.95, 0.93, 1.38, 0.64],
        [2.18, 0.94, 1.02, 0.54],
      ],
      roundSection(5.5, 0.1),
    );
    const screen = createShell(
      [
        [-1.3, 1.8, 2.42, 0.86],
        [-0.75, 1.8, 2.42, 0.84],
        [-0.25, 1.8, 1.84, 0.74],
      ],
      roundSection(6, 0.1),
    );
    const canopy = createShell(
      [
        [-3.2, 0.78, 0.95, 0.95],
        [-2.95, 0.78, 1.5, 0.99],
        [-2.55, 0.8, 2.1, 1],
        [-2, 0.95, 2.4, 0.99],
        [-1.4, 1.5, 2.5, 0.97],
        [-0.78, 1.75, 2.46, 0.9],
      ],
      roundSection(4, 0.12),
    );
    const upright = (z) => cabin.topAt(z);
    return {
      length: 6.9,
      parts: [
        ...paintedHull(hull, { top, bottom, line: TINT.white, strake }),
        ...band([0, () => 0.27], [0.05, () => 0.3], strake, { to: 0.55 }),
        ...band([0.05, () => 0.3], [0, () => 0.35], strake, { to: 0.55 }),
        ...(stripe
          ? band([0.01, (s) => sheer(s) - 0.3], [0.01, (s) => sheer(s) - 0.13], stripe, {
              to: 0.97,
            })
          : []),
        deck(sheer, DECK, { crown: 0.05 }),
        ...cabin.skin(house, { crease: 0.6 }),
        ...raisedScreen(cabin, [2.13, 1.86], 0.46, 0.2),
        ...sideWindow(
          cabin.xAt,
          { from: -1.25, to: 0.15, low: 1.14, high: 1.56, round: 0.19 },
          { panes: 2, hasCurtains: true },
        ),
        ...sideWindow(
          cabin.xAt,
          { from: 0.55, to: 1.4, low: 1.18, high: 1.47, round: 0.14 },
          { panes: 2, hasCurtains: true },
        ),
        ...raisedScreen(screen, [-0.29, -0.72], 0.6, 0.05),
        ...sideWindow(
          screen.xAt,
          { from: -1.25, to: -0.42, low: 1.86, high: 2.28, leanTo: -0.32 },
          { width: 0.03 },
        ),
        ...canopy.skin(canvas),
        ...sideWindow(
          canopy.xAt,
          { from: -2.05, to: -1.45, low: 1.62, high: 2.12, round: 0.08 },
          { frame: canvas, width: 0.02 },
        ),
        ...sideWindow(
          canopy.xAt,
          { from: -2.7, to: -2.2, low: 1.2, high: 1.75, round: 0.08, leanFrom: 0.18, leanTo: 0.05 },
          { frame: canvas, width: 0.02 },
        ),
        canopy.patch([-3.14, -2.72], [-0.5, 0.5], 0x2c3d44, { corner: 0.1, isGlossy: true }),
        ...SIDES.map((side) =>
          tube(
            [-0.1, 0.5, 1.1, 1.6].map((z) => [side * 0.55, upright(z) + 0.05, z]),
            0.024,
            TINT.teak,
          ),
        ),
        ...fit.signalMast([0, 1.83, 0.02], 0.72),
        ...fit.searchlight([0.05, 1.76, 0.9]),
        fit.mushroom([0, 1.77, 0.6], TINT.chrome),
        fit.mushroom([0.25, 1.68, 1.3], TINT.chrome),
        ...pulpit(hull, 0.75, 0.55),
        ...fit.cleat([0, sheer(0.93) + 0.05, 2.75]),
        ...fit.ropeCoil([0.18, sheer(0.88) + 0.05, 2.5], 0.16),
        ...SIDES.flatMap((side) => fit.cleat([side * 0.92, sheer(0.05), -3.1])),
        ...fit.fenders(hull, [-2, -0.3, 1.5], canvas === TINT.navy ? 0x2443a8 : TINT.white),
        {
          geometry: new THREE.CapsuleGeometry(0.09, 0.3, 3, 8)
            .rotateZ(Math.PI / 2)
            .translate(0.6, 0.62, -3.55),
          color: TINT.white,
        },
        ...fit.ensign([-0.7, 0.8, -3.3], 0.9),
      ],
    };
  }

  /** Build the centre-cockpit cruiser: cabins fore and aft with ribbons of windows, and a wheelhouse between them. */
  function aftCabinCruiser({ hull: top, bottom, canvas, strake }) {
    const hull = createHull({
      length: 9.6,
      half: 1.62,
      plan: mouldedPlan(0.9, 2.3),
      sheer: (share) => 1.12 + 0.32 * Math.max(0, share - 0.25) ** 1.7,
      rake: 1,
      count: 26,
    });
    const { sheer, deck, band } = hull;
    const fore = createShell(
      [
        [0.4, 1.1, 1.98, 1.28],
        [1.6, 1.14, 1.93, 1.18],
        [2.5, 1.2, 1.84, 1],
        [2.85, 1.22, 1.74, 0.9],
        [3.3, 1.26, 1.32, 0.76],
      ],
      roundSection(6, 0.1),
    );
    const house = createShell(
      [
        [-1.75, 1.1, 2.74, 1.29],
        [-0.4, 1.1, 2.82, 1.29],
        [0.42, 1.1, 2.78, 1.27],
        [0.6, 1.1, 2.7, 1.25],
        [1.22, 1.1, 1.98, 1.18],
      ],
      roundSection(7, 0.13),
    );
    const roof = createShell(
      [
        [-1.95, 2.74, 2.8, 1.15],
        [-0.4, 2.8, 2.89, 1.2],
        [0.5, 2.74, 2.84, 1.15],
        [0.66, 2.7, 2.76, 1.08],
      ],
      roundSection(3, 0),
    );
    const aft = createShell(
      [
        [-4.45, 1.08, 1.5, 1.2],
        [-4.2, 1.08, 2.04, 1.26],
        [-3.9, 1.08, 2.14, 1.29],
        [-1.7, 1.08, 2.14, 1.3],
      ],
      roundSection(7, 0.11),
    );
    const rail = [
      [-4.5, 0.62],
      [-3.4, 0.62],
      [-2.3, 0.62],
      [-1.2, 0.62],
      [0.2, 0.62],
      [1.5, 0.64],
      [2.7, 0.66],
      [3.6, 0.68],
      [4.25, 0.7, 0.05],
    ];
    const railTop = sheer(0) + 0.62;
    const dodger = (x) =>
      surface(
        [
          [
            [x, 2.12, -4],
            [x, 2.12, -1.75],
          ],
          [
            [x * 0.98, 2.58, -3.92],
            [x * 0.98, 2.62, -1.75],
          ],
        ],
        canvas,
        { outward: () => [x, 0, 0] },
      );
    return {
      length: 9.6,
      parts: [
        ...paintedHull(hull, { top, bottom, line: strake, strake, waterline: 0.13 }),
        ...band([0, () => 0.4], [0.05, () => 0.43], strake, { from: 0.01, to: 0.52 }),
        ...band([0.05, () => 0.43], [0, () => 0.49], strake, { from: 0.01, to: 0.52 }),
        deck(sheer, DECK, { crown: 0.06 }),
        ...fore.skin(GEL),
        ...house.skin(GEL),
        ...roof.skin(GEL),
        ...aft.skin(GEL),
        ...raisedScreen(fore, [3.2, 2.9], 0.44, 0.08),
        ...sideWindow(
          fore.xAt,
          { from: 1.4, to: 2.72, low: 1.46, high: 1.72, round: 0.03, leanTo: -0.2 },
          { panes: 4, hasCurtains: true },
        ),
        ...sideWindow(
          aft.xAt,
          { from: -4.12, to: -2.15, low: 1.5, high: 1.84, round: 0.04, leanFrom: 0.16 },
          { panes: 4, hasCurtains: true },
        ),
        ...raisedScreen(house, [1.14, 0.66], 0.56, 0.05),
        ...sideWindow(
          house.xAt,
          { from: -1.6, to: 0.05, low: 2, high: 2.55, round: 0.04, leanFrom: 0.12 },
          { panes: 3, hasCurtains: true },
        ),
        ...sideWindow(
          house.xAt,
          { from: 0.18, to: 0.82, low: 2, high: 2.55, leanTo: -0.42 },
          { width: 0.03 },
        ),
        ...onSides(house.xAt, { from: -0.62, to: -0.59, low: 1.15, high: 1.96 }, HATCH),
        ...onSides(house.xAt, { from: 0.07, to: 0.1, low: 1.15, high: 1.96 }, HATCH),
        ...SIDES.map((side) => dodger(side * 1.2)),
        surface(
          [
            [
              [-1.18, 2.12, -4],
              [1.18, 2.12, -4],
            ],
            [
              [-1.16, 2.58, -3.92],
              [1.16, 2.58, -3.92],
            ],
          ],
          canvas,
          { outward: () => [0, 0, -1] },
        ),
        tube(
          [
            [-1.18, 2.64, -1.75],
            [-1.18, 2.6, -3.7],
            [-1.05, 2.6, -3.96],
            [1.05, 2.6, -3.96],
            [1.18, 2.6, -3.7],
            [1.18, 2.64, -1.75],
          ],
          0.017,
          TINT.chrome,
        ),
        box([1.5, 0.36, 0.5], [0, 2.32, -3.55], canvas),
        ...fit.sideRails(hull, rail, { drops: [0, 0.3] }),
        tube(
          [
            [-1.36, railTop, -4.5],
            [0, railTop, -4.62],
            [1.36, railTop, -4.5],
          ],
          0.016,
          TINT.chrome,
        ),
        ...fit.lifebuoy([-0.75, 1.42, -4.72], { color: 0xdcc53a }),
        ...pulpit(hull, 0.88, 0.72),
        ...fit.signalMast([0, 2.88, -0.1], 0.8),
        ...fit.searchlight([0.35, 2.84, 0.3]),
        rod([-0.7, 2.86, -1], [-0.7, 4.4, -1.5], 0.012, TINT.white),
        box([0.62, 0.04, 0.6], [0, 1.94, 1.7], HATCH),
        ...SIDES.map((side) =>
          tube(
            [
              [side * 0.72, 1.99, 2.3],
              [side * 0.8, 2.04, 1.7],
              [side * 0.84, 2.02, 1.2],
            ],
            0.018,
            TINT.chrome,
          ),
        ),
        box([0.3, 0.2, 0.26], [0, sheer(0.93) + 0.14, 4.02], TINT.chrome),
        ...fit.cleat([0.25, sheer(0.92) + 0.05, 3.7]),
        ...SIDES.flatMap((side) => fit.cleat([side * 1.35, sheer(0.03), -4.6])),
        ...fit.fenders(hull, [-3.3, -0.4, 2.2], TINT.navy, { size: 0.12, long: 0.6 }),
        box([2.2, 0.06, 0.5], [0, 0.32, -5], 0x9a8a70),
        ...fit.ensign([0.6, 1.2, -4.7], 1.15),
      ],
    };
  }

  /** Build the slipper launch: varnished decks fore and aft, the aft one sloping to the water, and a long open cockpit between. */
  function slipperLaunch({ hull: top, bottom, line, canvas }) {
    const hull = createHull({
      length: 7.8,
      half: 0.98,
      plan: (share, up) => {
        const forward = Math.max(0, (share - 0.5) / 0.5);
        const aft = Math.max(0, (0.5 - share) / 0.5);
        return (
          (1 - forward ** (1.8 + 0.5 * Math.max(0, up))) *
          (1 - 0.34 * aft ** 2) *
          lerp(0.86, 1, Math.max(0, up))
        );
      },
      sheer: (share) => 0.3 + 0.52 * Math.sin(Math.min(1, share * 1.12) * (Math.PI / 2)) ** 1.25,
      rake: 0.16,
      count: 26,
    });
    const { sheer, deck, band, halfAt, zAt } = hull;
    const level = (y) => () => y;
    const below = (drop) => (share) => sheer(share) - drop;
    const [open, shut] = [0.24, 0.62];
    const [MAHOGANY, SEAM, CEDAR] = [0x7e3517, 0x5a2410, 0xb8793e];
    const varnish = { isGlossy: true };
    const seams = [
      [0, open],
      [shut, 0.985],
    ].flatMap(([from, to]) =>
      [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75].map((place) =>
        deck((share) => sheer(share) + 0.012 + 0.07 * (1 - place ** 2), SEAM, {
          from,
          to,
          across: [place - 0.012, place + 0.012],
        }),
      ),
    );
    const seat = (share, height, back) => {
      const y = 0.42;
      const z = zAt(share, y);
      const wide = (halfAt(share, y) - 0.16) * 1.9;
      return [
        box([wide, 0.26, 0.5], [0, 0.31, z], MAHOGANY),
        box([wide * 0.96, 0.1, 0.5], [0, 0.48, z], canvas),
        ...createShell(
          [
            [z + back - 0.08, 0.44, height, wide / 2],
            [z + back + 0.06, 0.44, height - 0.04, wide / 2],
          ],
          roundSection(4, 0.05, 6),
        ).skin(HIDE),
      ];
    };
    const coaming = (side) =>
      [0, 0.04].map((out) =>
        surface(
          [0, 1].map((up) =>
            Array.from({ length: 9 }, (_, i) => {
              const share = lerp(open, shut + 0.02, i / 8);
              const y = sheer(share);
              return [
                side * (halfAt(share, y) * 0.8 + out),
                y + up * lerp(0.07, 0.2, i / 8),
                zAt(share, y),
              ];
            }),
          ),
          MAHOGANY,
          { ...varnish, outward: () => [out ? side : -side, 0, 0] },
        ),
      );
    const screenAt = zAt(shut, 0.8);
    return {
      length: 7.8,
      parts: [
        ...band([0, level(-0.3)], [0, level(0.05)], bottom, { rows: 2 }),
        ...band([0.008, level(0.05)], [0.008, level(0.1)], line),
        ...band([0, level(0.09)], [0, below(0.12)], top, { rows: 3, ...varnish }),
        ...band([0.012, below(0.13)], [0.02, sheer], MAHOGANY, varnish),
        ...band([0.03, below(0.03)], [0.03, below(0)], TINT.chrome, varnish),
        hull.transom(-0.3, sheer(0), MAHOGANY, varnish),
        ...hull.bottom(-0.3, 0.1, bottom),
        deck(sheer, MAHOGANY, { to: open, crown: 0.07, ...varnish }),
        deck(sheer, MAHOGANY, { from: shut, crown: 0.07, ...varnish }),
        ...seams,
        ...SIDES.map((side) =>
          deck(sheer, MAHOGANY, { from: open, to: shut, across: [side * 0.8, side], ...varnish }),
        ),
        deck(level(0.18), CEDAR, { from: open, to: shut, inset: 0.05 }),
        ...band([-0.2, level(0.18)], [-0.2, sheer], CEDAR, {
          from: open,
          to: shut,
          isInside: true,
        }),
        ...[open, shut].map((share, i) =>
          surface(
            [0.18, sheer(share)].map((y) =>
              SIDES.map((side) => [side * halfAt(share, sheer(share)) * 0.8, y, zAt(share, 0.7)]),
            ),
            CEDAR,
            { outward: () => [0, 0, i ? -1 : 1] },
          ),
        ),
        ...SIDES.flatMap(coaming),
        ...seat(0.29, 0.86, -0.3),
        ...seat(0.49, 0.84, -0.28),
        ...createShell(
          [
            [zAt(open, 0.7) - 0.28, sheer(open) + 0.02, sheer(open) + 0.12, 0.6],
            [zAt(open, 0.7) - 0.1, sheer(open) + 0.02, sheer(open) + 0.26, 0.72],
            [zAt(open, 0.7) + 0.06, sheer(open) + 0.04, sheer(open) + 0.2, 0.7],
          ],
          roundSection(2.4, 0, 6),
        ).skin(canvas),
        ...[0, 1].map((back) =>
          surface(
            [
              [
                [-0.62, sheer(shut) + 0.05, screenAt - back * 0.02],
                [0, sheer(shut) + 0.08, screenAt + 0.1 - back * 0.02],
                [0.62, sheer(shut) + 0.05, screenAt - back * 0.02],
              ],
              [
                [-0.56, sheer(shut) + 0.4, screenAt - 0.2 - back * 0.02],
                [0, sheer(shut) + 0.42, screenAt - 0.12 - back * 0.02],
                [0.56, sheer(shut) + 0.4, screenAt - 0.2 - back * 0.02],
              ],
            ],
            HATCH,
            { isGlossy: true, outward: () => [0, 0.2, back ? -1 : 1] },
          ),
        ),
        ...SIDES.map((side) =>
          rod(
            [side * 0.64, sheer(shut), screenAt + 0.02],
            [side * 0.57, sheer(shut) + 0.44, screenAt - 0.22],
            0.026,
            MAHOGANY,
            4,
          ),
        ),
        {
          geometry: new THREE.TorusGeometry(0.18, 0.016, 5, 14)
            .rotateX(-0.5)
            .translate(-0.32, sheer(shut) + 0.02, screenAt - 0.45),
          color: TINT.white,
        },
        ...fit.searchlight([0, sheer(0.68) + 0.06, zAt(0.66, 0.8)]),
        ...SIDES.flatMap((side) =>
          [0.7, 0.8].map((share) => ({
            geometry: new THREE.SphereGeometry(0.06, 7, 4)
              .scale(1, 0.8, 1.9)
              .translate(side * halfAt(share, 0.8) * 0.5, sheer(share) + 0.07, zAt(share, 0.8)),
            color: TINT.chrome,
            isGlossy: true,
          })),
        ),
        ...fit.ropeCoil([0, sheer(0.87) + 0.06, zAt(0.87, 0.8)], 0.17, 0x47506b),
        ...fit.ensign([0, sheer(0.1) + 0.06, zAt(0.1, 0.4)], 1),
        ...fit.fenders(hull, [-1, 1.2], TINT.white, { size: 0.07, long: 0.36 }),
      ],
    };
  }

  /** Build the old workboat: a plumb bow, a low cabin with small panes, and a lashed tarpaulin over the stern. */
  function oldWorkboat({ hull: top, strake, cabin: house, canvas }) {
    const hull = createHull({
      length: 8.6,
      half: 1.24,
      plan: mouldedPlan(0.8, 2.6),
      sheer: (share) =>
        0.86 + 0.5 * Math.max(0, share - 0.35) ** 2 + 0.25 * Math.max(0, 0.3 - share),
      rake: 0.3,
    });
    const { sheer, deck, band } = hull;
    const cabin = createShell(
      [
        [-1.9, 0.8, 1.74, 0.86],
        [0.9, 0.84, 1.68, 0.82],
        [1.08, 0.84, 1.58, 0.79],
      ],
      roundSection(9, 0.07),
    );
    const sheet = createShell(
      [
        [-4.15, 0.75, 0.98, 0.94],
        [-3.7, 0.72, 1.36, 1.1],
        [-3.1, 0.7, 1.58, 1.16],
        [-2.7, 0.7, 1.52, 1.18],
        [-2.2, 0.72, 1.92, 1.1],
        [-1.7, 0.76, 1.94, 1.02],
        [-1.45, 0.9, 1.84, 0.95],
      ],
      roundSection(2.9, 0.08, 8),
    );
    return {
      length: 8.6,
      parts: [
        ...paintedHull(hull, { top, bottom: 0x2b2523, line: 0x8f8878, strake }),
        ...band([0, (s) => sheer(s) - 0.36], [0.045, (s) => sheer(s) - 0.33], strake),
        ...band([0.045, (s) => sheer(s) - 0.33], [0, (s) => sheer(s) - 0.27], strake),
        deck((s) => sheer(s) - 0.03, 0x8a8478, { crown: 0.05 }),
        ...cabin.skin(house),
        ...onSides(cabin.xAt, { from: -1.88, to: 0.95, low: 1.55, high: 1.6 }, 0x6f716e),
        ...[-1.35, -0.55, 0.25].flatMap((z) =>
          sideWindow(
            cabin.xAt,
            { from: z - 0.24, to: z + 0.24, low: 1.2, high: 1.46 },
            { frame: TINT.teak, width: 0.04 },
          ),
        ),
        ...sheet.skin(canvas, { crease: 0.85 }),
        ...[-3.4, -2.45, -1.85].map((z) =>
          tube(
            Array.from({ length: 9 }, (_, i) => {
              const [x, y] = sheet.pointAt(z, i / 4 - 1);
              return [x * 1.015, y + 0.012, z];
            }),
            0.014,
            TINT.rope,
            4,
          ),
        ),
        rod([0.45, 1.7, -0.9], [0.45, 2.3, -0.9], 0.06, TINT.black, 7),
        fit.mushroom([-0.3, 1.71, 0.2], TINT.black),
        box([0.8, 0.09, 0.8], [0, 1.72, -0.5], 0x6d5a48),
        box([0.7, 0.2, 0.7], [0, sheer(0.76) + 0.1, 2.3], 0x6d5a48),
        rod([0, 1, 3.7], [0, 1.5, 3.7], 0.07, TINT.black),
        ...fit.ropeCoil([0.3, sheer(0.85) + 0.02, 3], 0.22),
        ...[-2.4, -0.3, 1.8].flatMap((z) =>
          SIDES.map((side) => ({
            geometry: new THREE.TorusGeometry(0.2, 0.07, 5, 10)
              .rotateY(Math.PI / 2)
              .translate(side * (hull.xAt(z, 0.5) + 0.07), 0.48, z),
            color: TINT.black,
          })),
        ),
      ],
    };
  }

  /**
   * Build the cruiser with a flying bridge.
   * @param {object} boat Its length, the colour of its hull (color) and that of its canvas (roof), as for src/houseboats.js.
   * @param {number} half Half its beam.
   * @returns {object[]} The parts, at their full size.
   */
  function flybridgeCruiser({ length, color, roof }, half) {
    const at = (share) => share * length;
    const hull = createHull({
      length,
      half,
      plan: mouldedPlan(0.92, 1.75),
      sheer: (share) => 1.22 + 0.42 * Math.max(0, share - 0.2) ** 1.7,
      rake: 1.5,
      count: 28,
    });
    const { sheer, deck, band } = hull;
    const wide = (share) => half * share;
    const fore = createShell(
      [
        [at(0.08), 1.2, 1.95, wide(0.72)],
        [at(0.2), 1.26, 1.9, wide(0.64)],
        [at(0.27), 1.3, 1.78, wide(0.56)],
        [at(0.355), 1.36, 1.42, wide(0.42)],
      ],
      roundSection(5, 0.14),
    );
    const saloon = createShell(
      [
        [at(-0.3), 1.18, 2.66, wide(0.8)],
        [at(-0.02), 1.18, 2.7, wide(0.8)],
        [at(0.03), 1.18, 2.62, wide(0.78)],
        [at(0.155), 1.2, 1.9, wide(0.7)],
      ],
      roundSection(7, 0.14),
    );
    const brim = createShell(
      [
        [at(-0.43), 2.62, 2.7, wide(0.78)],
        [at(-0.03), 2.66, 2.78, wide(0.8)],
        [at(0.045), 2.6, 2.7, wide(0.72)],
      ],
      roundSection(3, 0),
    );
    const bridge = createShell(
      [
        [at(-0.3), 2.7, 3.22, wide(0.68)],
        [at(-0.12), 2.7, 3.3, wide(0.68)],
        [at(-0.05), 2.7, 3.26, wide(0.62)],
        [at(0.035), 2.68, 2.74, wide(0.5)],
      ],
      roundSection(6, 0.1),
    );
    const tent = createShell(
      [
        [at(-0.475), 1.24, 2.2, wide(0.82)],
        [at(-0.45), 1.24, 2.56, wide(0.84)],
        [at(-0.295), 1.22, 2.64, wide(0.82)],
      ],
      roundSection(7, 0.1),
    );
    const rail = [-0.44, -0.3, -0.16, -0.02, 0.12, 0.26, 0.37, 0.45].map((share) => [
      at(share),
      share > 0.3 ? 0.76 : 0.68,
    ]);
    const arch = SIDES.map((side) =>
      surface(
        [
          [at(-0.27), 2.72],
          [at(-0.32), 4.05],
        ].map(([z, y]) =>
          [
            [0, 0],
            [0.34, 0],
            [0.34, 0.09],
            [0, 0.09],
            [0, 0],
          ].map(([along, out]) => [side * (wide(0.66) - (y - 2.7) * 0.08 + out), y, z + along]),
        ),
        GEL,
        { outward: ([x]) => [Math.sign(x), 0, 0], crease: 0.95 },
      ),
    );
    return [
      ...paintedHull(hull, {
        top: color,
        bottom: 0x23262b,
        line: TINT.white,
        strake: 0x2b2e31,
        waterline: 0.12,
      }),
      ...band([0.01, (s) => sheer(s) - 0.36], [0.01, (s) => sheer(s) - 0.2], 0x1d2226, {
        to: 0.97,
      }),
      deck(sheer, GEL, { crown: 0.06 }),
      ...fore.skin(GEL),
      ...saloon.skin(GEL),
      ...brim.skin(GEL),
      ...bridge.skin(GEL),
      ...tent.skin(roof),
      ...sideWindow(
        tent.xAt,
        { from: at(-0.44), to: at(-0.32), low: 1.72, high: 2.36, round: 0.06 },
        { frame: roof, width: 0.02 },
      ),
      ...sideWindow(
        fore.xAt,
        { from: at(0.09), to: at(0.29), low: 1.46, high: 1.7, leanTo: -0.35 },
        { panes: 3, frame: 0x2a2d30 },
      ),
      ...sideWindow(
        saloon.xAt,
        { from: at(-0.26), to: at(0.06), low: 1.78, high: 2.4, leanFrom: 0.3, leanTo: -0.42 },
        { panes: 3, hasCurtains: true },
      ),
      ...raisedScreen(saloon, [at(0.15), at(0.045)], 0.55, 0.06),
      ...raisedScreen(bridge, [at(0.02), at(-0.04)], 0.4, 0.06),
      surface(
        [
          [
            [-wide(0.58), 3.22, at(-0.06)],
            [0, 3.24, at(-0.045)],
            [wide(0.58), 3.22, at(-0.06)],
          ],
          [
            [-wide(0.54), 3.56, at(-0.09)],
            [0, 3.58, at(-0.075)],
            [wide(0.54), 3.56, at(-0.09)],
          ],
        ],
        0x33454d,
        { isGlossy: true, outward: () => [0, 0, 1] },
      ),
      ...SIDES.flatMap((side) => [
        box([0.5, 0.5, 0.12], [side * 0.45, 3.5, at(-0.2)], HIDE),
        box([0.5, 0.14, 0.48], [side * 0.45, 3.28, at(-0.18)], HIDE),
      ]),
      box([wide(1.1), 0.3, 0.6], [0, 3.36, at(-0.275)], roof),
      ...arch,
      box([wide(1.24), 0.1, 0.36], [0, 4.08, at(-0.32) + 0.17], GEL),
      fit.turned(
        [
          [0.2, 0],
          [0.27, 0.05],
          [0.27, 0.16],
          [0.18, 0.22],
          [0, 0.23],
        ],
        [0, 4.13, at(-0.32) + 0.17],
        TINT.white,
        12,
      ),
      rod([0.6, 4.1, at(-0.3)], [0.6, 5.6, at(-0.34)], 0.013, TINT.white),
      rod([-0.6, 4.1, at(-0.3)], [-0.6, 5.2, at(-0.33)], 0.013, TINT.white),
      ...fit.sideRails(hull, rail, { drops: [0, 0.34] }),
      ...pulpit(hull, 0.9, 0.78),
      ...onSides(
        hull.xAt,
        { from: at(-0.3), to: at(-0.08), low: 0.66, high: 0.78, out: 0.02 },
        HATCH,
        true,
      ),
      box([0.6, 0.05, 0.6], [0, 1.92, at(0.18)], HATCH),
      box([0.32, 0.24, 0.3], [0, sheer(0.92) + 0.16, at(0.42)], TINT.chrome),
      ...fit.ropeCoil([0.4, sheer(0.86) + 0.05, at(0.37)], 0.2),
      ...fit.fenders(hull, [at(-0.34), at(-0.1), at(0.12)], TINT.white, { size: 0.13, long: 0.62 }),
      ...fit.lifebuoy([wide(0.5), 1.5, at(-0.49)]),
      box([half * 1.6, 0.07, 0.6], [0, 0.34, -length / 2 - 0.28], 0x9a8a70),
      ...fit.ensign([-0.7, 1.3, at(-0.49)], 1.3),
    ];
  }

  const [ANTIFOUL, TEAL, BRIGHT] = [0x2a6fa8, 0x1f7f86, 0x2668b8];
  const [MAROON, BURGUNDY] = [0x6e1f2b, 0x7c2430];
  /** Each style's builder, and the liveries that its boats are painted in by turns. */
  const STYLES = [
    {
      build: dayBoat,
      liveries: [
        { hull: GEL, bottom: ANTIFOUL, stripe: 0x3a4147, canvas: BRIGHT, motor: 0x24282c },
        {
          hull: 0xefe8d6,
          bottom: 0x1f4b7c,
          stripe: 0xefe8d6,
          canvas: TINT.navy,
          motor: 0x9aa3a8,
          isOpen: true,
        },
        { hull: GEL, bottom: 0x23262b, stripe: 0xc2391f, canvas: BURGUNDY, motor: 0x24282c },
      ],
    },
    {
      build: cabinCruiser,
      liveries: [
        { hull: GEL, bottom: ANTIFOUL, strake: 0x5e3a22, canvas: TINT.navy },
        { hull: 0xeae7df, bottom: 0x23262b, strake: 0x34373a, canvas: BURGUNDY, stripe: 0xd23f26 },
        { hull: 0x21386b, bottom: 0x7a2a28, strake: 0xe6e2d6, canvas: 0x2f4a86 },
      ],
    },
    {
      build: aftCabinCruiser,
      liveries: [
        { hull: 0xeae7df, bottom: TEAL, canvas: 0x22366e, strake: 0x1e2124 },
        { hull: GEL, bottom: 0x23262b, canvas: BURGUNDY, strake: 0x5e3a22 },
      ],
    },
    {
      build: slipperLaunch,
      liveries: [
        { hull: 0x17275a, bottom: 0x17275a, line: TINT.white, canvas: 0x1f2c55 },
        { hull: 0xe8e5dc, bottom: 0x7a2028, line: 0x1f2c55, canvas: 0x2a3a6a },
        { hull: 0x7e3517, bottom: 0x3d5a45, line: TINT.white, canvas: 0x5c6b4a },
      ],
    },
    {
      build: oldWorkboat,
      liveries: [
        { hull: MAROON, strake: 0x3a2320, cabin: 0x9a9c98, canvas: 0x4d79b8 },
        { hull: 0x2d4a3c, strake: 0x2a2623, cabin: 0xcfc7b0, canvas: 0x5d6b58 },
      ],
    },
  ];

  /**
   * Build one of the five styles in units of its own length.
   * @param {number} style Its number.
   * @param {number} livery Number of the livery that it is painted in.
   * @returns {object[]} The parts.
   */
  function build(style, livery) {
    const { build: buildStyle, liveries } = STYLES[style];
    const { length, parts } = buildStyle(liveries[livery]);
    for (const { geometry } of parts) geometry.scale(1 / length, 1 / length, 1 / length);
    return parts;
  }

  return {
    build,
    liveryCounts: STYLES.map(({ liveries }) => liveries.length),
    flybridgeCruiser,
    mouldedPlan,
    paintedHull,
    cockpit,
    pulpit,
  };
})();
