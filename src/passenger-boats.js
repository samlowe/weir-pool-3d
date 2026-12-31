/*
 * Boats that carry passengers on the river at Richmond: a long white river bus with a saloon of big windows, and a blue trip boat with a
 * varnished well under an awning. They are built about the middle of the waterline with the bow along +Z, as src/boat-shapes.js has it.
 */
WeirPool.passengerBoats = (() => {
  const { lerp } = WeirPool.util;
  const { createHull, createShell, roundSection, onSides, surface, SIDES } = WeirPool.boatShapes;
  const fit = WeirPool.boatFittings;
  const { mouldedPlan, paintedHull, pulpit } = WeirPool.cruiserModels;
  const { TINT, rod, box, sideWindow } = fit;
  const [TAR, WHITE, VARNISH] = [0x24262a, 0xe9e7df, 0x8a4f26];

  /** Lay a row of windows along a cabin, each in its own frame. */
  const windowRow = (xAt, [from, to], count, [low, high], frame, gap = 0.16) =>
    Array.from({ length: count }, (_, i) => {
      const pitch = (to - from) / count;
      const start = from + i * pitch + gap / 2;
      return sideWindow(
        xAt,
        { from: start, to: start + pitch - gap, low, high, round: 0.09 },
        { frame, width: 0.04 },
      );
    }).flat();

  /** Set windows side by side in a raked front that runs between two places along a cabin. */
  const frontWindows = (shell, [foot, head], count, frame) =>
    Array.from({ length: count }, (_, i) => {
      const [near, far] = [i, i + 1].map((n) => lerp(-0.62, 0.62, n / count));
      return [
        shell.patch([foot, head], [near + 0.015, far - 0.015], frame, { corner: 0.08 }),
        shell.patch([foot - 0.03, head + 0.03], [near + 0.035, far - 0.035], TINT.glass, {
          corner: 0.08,
          out: 0.03,
          isGlossy: true,
        }),
      ];
    }).flat();

  /** Cover a boat with a flat, softly edged roof between two places. */
  const roofOver = ([from, to], wide, y, color, thick = 0.13) =>
    createShell(
      [
        [from, y, y + thick * 0.7, wide * 0.93],
        [from + 0.3, y, y + thick, wide],
        [to - 0.5, y, y + thick, wide],
        [to, y, y + thick * 0.7, wide * 0.86],
      ],
      roundSection(4, 0),
    ).skin(color);

  /** Set a slatted bench across a deck, facing the bow. */
  const bench = (x, y, z, wide, color) => [
    box([wide, 0.05, 0.4], [x, y + 0.44, z], color),
    box([wide, 0.34, 0.05], [x, y + 0.7, z - 0.2], color),
    ...SIDES.map((side) =>
      box([0.05, 0.44, 0.34], [x + side * (wide / 2 - 0.12), y + 0.22, z], TAR),
    ),
  ];

  /** Lash a buoyant raft to a roof, with its grab lines. */
  const raft = (x, y, z) => [
    ...createShell(
      [
        [z - 0.8, y, y + 0.2, 0.42],
        [z - 0.72, y, y + 0.27, 0.48],
        [z + 0.72, y, y + 0.27, 0.48],
        [z + 0.8, y, y + 0.2, 0.42],
      ],
      roundSection(4, 0),
    )
      .skin(0xd9541e)
      .map((part) => ({ ...part, geometry: part.geometry.translate(x, 0, 0) })),
    ...[-0.4, 0.4].map((along) => box([1, 0.02, 0.06], [x, y + 0.28, z + along], WHITE)),
  ];

  /**
   * Build the river bus: a white hull banded in a colour, a long saloon, a raised wheelhouse ahead of it and an open deck aft.
   * @param {object} boat Its length, the colour of its band (color) and that of its decks (roof), as for src/houseboats.js.
   * @param {number} half Half its beam.
   * @returns {object[]} The parts.
   */
  function riverBus({ length, color, roof }, half) {
    const at = (share) => share * length;
    const moulded = mouldedPlan(0.9, 2.3);
    const hull = createHull({
      length,
      half,
      plan: (share, up) =>
        moulded(share, up) * lerp(0.62, 1, Math.sqrt(1 - Math.max(0, 1 - share / 0.07) ** 2)),
      sheer: (share) =>
        1.12 + 0.75 * Math.max(0, share - 0.6) ** 1.5 + 0.5 * Math.max(0, 0.2 - share) ** 1.5,
      rake: 1.5,
      count: 44,
    });
    const { sheer, band, deck } = hull;
    const below = (drop) => (share) => sheer(share) - drop;
    const floor = 0.98;
    const top = 2.82;
    const saloon = createShell(
      [
        [at(-0.3), floor, top, half * 0.8],
        [at(0.2), floor, top, half * 0.8],
        [at(0.255), floor, 1.85, half * 0.72],
        [at(0.275), floor, 1.7, half * 0.66],
      ],
      roundSection(11, 0.07),
    );
    const helm = createShell(
      [
        [at(0.1), top, 3.98, 1.05],
        [at(0.155), top, 3.98, 1.02],
        [at(0.18), top, 3.2, 0.95],
      ],
      roundSection(9, 0.09),
    );
    const awning = [at(-0.45), at(-0.3)];
    const rafts = [-0.22, -0.13, -0.04, 0.05];
    const sideOf = (share) => hull.halfAt(share + 0.5, 1.1) - 0.12;
    return [
      ...paintedHull(hull, {
        top: WHITE,
        bottom: 0x7a2c26,
        line: TAR,
        strake: color,
        waterline: 0.12,
      }),
      ...band([0.012, below(0.46)], [0.012, below(0.24)], color),
      ...band([-0.05, () => floor], [-0.05, sheer], WHITE, { isInside: true }),
      deck(() => floor, roof, { inset: 0.04, crown: 0.03 }),
      ...saloon.skin(WHITE),
      ...windowRow(saloon.xAt, [at(-0.29), at(0.19)], 9, [1.68, 2.48], 0x59636a),
      ...frontWindows(saloon, [at(0.248), at(0.207)], 4, 0x59636a),
      ...onSides(saloon.xAt, { from: at(-0.29), to: at(0.2), low: 1.42, high: 1.48 }, color),
      ...roofOver([at(-0.315), at(0.215)], half * 0.86, top - 0.02, WHITE),
      ...helm.skin(WHITE),
      ...sideWindow(
        helm.xAt,
        { from: at(0.107), to: at(0.15), low: 3.24, high: 3.78, round: 0.06 },
        { frame: TAR, panes: 2 },
      ),
      ...frontWindows(helm, [at(0.177), at(0.159)], 3, TAR),
      ...roofOver([at(0.09), at(0.165)], 1.16, 3.96, WHITE, 0.1),
      ...rafts.flatMap((share) =>
        SIDES.flatMap((side) => raft(side * half * 0.42, top + 0.11, at(share))),
      ),
      ...roofOver(awning, half * 0.8, 2.72, WHITE, 0.09),
      ...onSides(
        () => half * 0.74,
        { from: awning[0] + 0.4, to: awning[1], low: 2.56, high: 2.72 },
        color,
      ),
      ...[-0.44, -0.39, -0.34].flatMap((share) =>
        SIDES.map((side) =>
          rod(
            [side * half * 0.72, floor, at(share)],
            [side * half * 0.72, 2.74, at(share)],
            0.028,
            WHITE,
            6,
          ),
        ),
      ),
      ...[-0.42, -0.38, -0.34].flatMap((share) =>
        SIDES.flatMap((side) => bench(side * half * 0.36, floor, at(share), 1.3, VARNISH)),
      ),
      ...fit.sideRails(
        hull,
        [-0.47, -0.42, -0.37, -0.31].map((share) => [at(share), 0.82, 0.1]),
        { drops: [0, 0.27, 0.54], radius: 0.018, color: WHITE },
      ),
      ...fit.sideRails(
        hull,
        [0.28, 0.33, 0.375].map((share) => [at(share), 0.74, 0.1]),
        { drops: [0, 0.3], radius: 0.018, color: WHITE },
      ),
      ...pulpit(hull, 0.875, 0.74, WHITE),
      box([0.9, 1.75, 0.04], [0, floor + 0.88, at(-0.3) - 0.02], color),
      { ...box([0.55, 0.7, 0.04], [0, 2.2, at(-0.3) - 0.04], TINT.glass), isGlossy: true },
      rod([0, 4.05, at(0.12)], [0, 5.5, at(0.115)], 0.035, WHITE, 6),
      box([1, 0.04, 0.04], [0, 5, at(0.117)], WHITE),
      ...fit.searchlight([0.6, 4.05, at(0.155)]),
      ...[-0.25, -0.02].flatMap((share) =>
        SIDES.flatMap((side) =>
          fit.lifebuoy([side * half * 0.83, 1.28, at(share)], { isAcross: true, radius: 0.24 }),
        ),
      ),
      ...fit.fenders(hull, [-0.32, -0.16, 0, 0.16].map(at), TAR, { size: 0.13, long: 0.6 }),
      ...fit.ropeCoil([0, floor + 0.05, at(0.36)], 0.3),
      ...SIDES.flatMap((side) => [
        ...fit.cleat([side * (sideOf(-0.46) - 0.25), floor + 0.04, at(-0.46)]),
        rod([side * 0.3, floor, at(0.4)], [side * 0.3, floor + 0.4, at(0.4)], 0.08, TAR, 9),
      ]),
      ...fit.ensign([0, sheer(0) + 0.05, at(-0.49)], 1.3),
    ];
  }

  /**
   * Build the trip boat: a blue hull, a varnished well under an awning aft, a white saloon ahead of it and a spar over all.
   * @param {object} boat Its length and the colours of its hull (color) and awning (roof), as for src/houseboats.js.
   * @param {number} half Half its beam.
   * @returns {object[]} The parts.
   */
  function tripBoat({ length, color, roof }, half) {
    const at = (share) => share * length;
    const hull = createHull({
      length,
      half,
      plan: mouldedPlan(0.86, 2.1),
      sheer: (share) => 1.08 + 0.75 * Math.max(0, share - 0.45) ** 1.6,
      rake: 1.1,
      count: 32,
    });
    const { sheer, band, deck } = hull;
    const [floor, sill] = [0.62, 1.68];
    const well = [at(-0.42), at(-0.07)];
    const wide = half * 0.78;
    const saloon = createShell(
      [
        [at(-0.07), 1, 2.62, half * 0.76],
        [at(0.17), 1, 2.62, half * 0.74],
        [at(0.225), 1, 1.72, half * 0.66],
        [at(0.29), 1.05, 1.5, half * 0.5],
      ],
      roundSection(9, 0.08),
    );
    const awning = createShell(
      [
        [well[0] - 0.3, 2.66, 2.86, wide + 0.12],
        [well[1] + 0.2, 2.66, 2.92, wide + 0.12],
      ],
      [
        [1, 0],
        [1, 0.25],
        [0.65, 0.72],
        [0.3, 0.94],
        [0, 1],
      ],
    );
    const postAt = (i) => lerp(well[0], well[1] - 0.1, i / 4);
    return [
      ...paintedHull(hull, {
        top: color,
        bottom: 0x6d2a24,
        line: WHITE,
        strake: WHITE,
        waterline: 0.12,
      }),
      ...band([0.012, (s) => sheer(s) - 0.3], [0.012, (s) => sheer(s) - 0.25], TINT.brass),
      deck((share) => sheer(share) - 0.02, 0xa8835a, { from: 0.4, crown: 0.05 }),
      deck((share) => sheer(share) - 0.02, 0xa8835a, { to: 0.08, crown: 0.03 }),
      ...SIDES.flatMap((side) => [
        deck((share) => sheer(share) - 0.02, 0xa8835a, {
          from: 0.08,
          to: 0.4,
          across: [side * 0.8, side],
        }),
        surface(
          [floor, sill].map((y) => well.map((z) => [side * wide, y, z])),
          VARNISH,
          { isGlossy: true, outward: () => [side, 0, 0] },
        ),
        surface(
          [floor, sill].map((y) => well.map((z) => [side * (wide - 0.06), y, z])),
          VARNISH,
          { outward: () => [-side, 0, 0] },
        ),
        box(
          [0.12, 0.05, well[1] - well[0]],
          [side * (wide - 0.03), sill + 0.02, (well[0] + well[1]) / 2],
          0xb0763f,
        ),
        box(
          [0.4, 0.06, well[1] - well[0] - 0.8],
          [side * (wide - 0.3), floor + 0.45, (well[0] + well[1]) / 2],
          0x9a6236,
        ),
        ...Array.from({ length: 5 }, (_, i) =>
          rod(
            [side * (wide - 0.03), sill, postAt(i)],
            [side * (wide - 0.03), 2.7, postAt(i)],
            0.03,
            WHITE,
            6,
          ),
        ),
      ]),
      box([wide * 2, sill - floor, 0.06], [0, (sill + floor) / 2, well[0]], VARNISH),
      surface(
        well.map((z) => SIDES.map((side) => [side * wide, floor, z])),
        0x9a7a55,
      ),
      ...awning.skin(roof),
      ...saloon.skin(WHITE),
      ...windowRow(saloon.xAt, [at(-0.06), at(0.165)], 3, [1.66, 2.36], VARNISH),
      ...frontWindows(saloon, [at(0.219), at(0.177)], 3, VARNISH),
      ...roofOver([at(-0.08), at(0.185)], half * 0.8, 2.6, WHITE, 0.11),
      rod([0, 3.3, at(-0.36)], [0, 3.3, at(0.36)], 0.075, 0xb5713a, 9),
      ...[-0.3, 0.12].map((share) =>
        rod([0, 2.7, at(share)], [0, 3.3, at(share)], 0.05, VARNISH, 7),
      ),
      rod([0, 1.4, at(0.36)], [0, 3.3, at(0.36)], 0.045, VARNISH, 7),
      ...pulpit(hull, 0.8, 0.6),
      ...fit.lifebuoy([half * 0.79, 1.36, at(-0.03)], { isAcross: true, radius: 0.23 }),
      ...fit.lifebuoy([-half * 0.79, 1.36, at(-0.03)], { isAcross: true, radius: 0.23 }),
      ...fit.fenders(hull, [-0.3, -0.05, 0.18].map(at), WHITE, { size: 0.11, long: 0.5 }),
      ...fit.ropeCoil([0, sheer(0.85) + 0.05, at(0.33)], 0.2),
      ...fit.ensign([0, sheer(0) + 0.02, at(-0.48)], 1.1),
    ];
  }

  return { riverBus, tripBoat };
})();
