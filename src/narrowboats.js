/*
 * Narrowboats after photographs of moored ones: a black hull with a rounded stern, a long steel cabin with coachlined panels, windows and
 * portholes, a lettered name, a canvas cratch cover at the bow, a swan-necked tiller, and a roof with vents, a chimney, poles and tubs.
 */
WeirPool.narrowboats = (() => {
  const { createHull, createShell, onSides, surface, lettering, SIDES } = WeirPool.boatShapes;
  const fit = WeirPool.boatFittings;
  const { TINT, tube, rod, box } = fit;
  const PANELS = [0x5f1a26, 0x1d3f86, 0xd6cba8, 0x1f4a34, 0x96281f, 0x2b5f6e];
  const LINES = [0xe0a83a, 0xe9e2cc, 0xd8c27a];
  const NAMES = ["HERON", "MOORHEN", "TEASEL", "OTTER", "SWALLOW", "MARIGOLD", "KESTREL"];
  const GREENS = [0x4f7a34, 0xc2486a, 0x6f9444, 0xd9a93a, 0x3d5c2a];
  const TAR = 0x1d1f21;
  /** Section of the cabin: sides that lean in, a rounded edge, and a roof with a slight camber. */
  const SECTION = [
    [1, 0],
    [0.9, 0.93],
    [0.87, 0.985],
    [0.8, 1.01],
    [0, 1.05],
  ];

  /** Shape the hull: straight sided, with a round stern and a bow that curves in and rises. */
  const shapeHull = (length, half) =>
    createHull({
      length,
      half,
      plan: (share, up) => {
        const [aft, ahead] = [share * length, (1 - share) * length];
        if (aft < 1.2) return 0.35 + 0.65 * (1 - (1 - aft / 1.2) ** 2.2) ** 0.5;
        if (ahead < 2.7) return 1 - (1 - ahead / 2.7) ** (1.9 + 0.7 * Math.max(0, up));
        return 1;
      },
      sheer: (share) => 0.62 + 0.36 * Math.max(0, 1 - ((1 - share) * length) / 3) ** 1.7,
      rake: 0.3,
      count: 34,
    });

  /** Paint one panel on each side of the cabin inside a coachline. */
  const panelParts = (xAt, [from, to], [low, high], paint, line) => [
    ...onSides(xAt, { from, to, low, high, round: 0.09, out: 0.01 }, line),
    ...onSides(
      xAt,
      {
        from: from + 0.032,
        to: to - 0.032,
        low: low + 0.032,
        high: high - 0.032,
        round: 0.075,
        out: 0.022,
      },
      paint,
      true,
    ),
  ];

  /** Set out what lies on the roof between two places along it. */
  function roofLoad(topAt, [from, to], variant) {
    const long = to - from;
    const at = (share) => from + long * share;
    const y = topAt(0) + 0.045;
    const pole = (x, color) => rod([x, y + 0.13, at(0.34)], [x, y + 0.13, at(0.92)], 0.025, color);
    return [
      ...[0.2, 0.42, 0.62, 0.86].flatMap((share, i) =>
        fit.mushroom([i % 2 ? 0.3 : -0.3, y - 0.02, at(share)]),
      ),
      fit.turned(
        [
          [0.075, 0],
          [0.075, 0.42],
          [0.1, 0.43],
          [0.1, 0.48],
          [0, 0.49],
        ],
        [0.5, y - 0.04, at(0.13)],
        TAR,
      ),
      ...[0.16, 0.3].map((rise) =>
        fit.turned(
          [
            [0.081, 0],
            [0.081, 0.035],
          ],
          [0.5, y + rise, at(0.13)],
          TINT.brass,
        ),
      ),
      pole(-0.02, TINT.teak),
      pole(0.06, 0xc9a56a),
      box([0.26, 0.035, long * 0.42], [-0.2, y + 0.12, at(0.62)], 0xa98a5c),
      ...[0.4, 0.84].map((share) => box([0.62, 0.1, 0.06], [-0.06, y + 0.04, at(share)], 0xb8322b)),
      ...(variant % 2
        ? [
            box([0.62, 0.05, 1.15], [0.34, y + 0.07, at(0.7)], 0xb9bec0),
            { ...box([0.56, 0.05, 1.09], [0.34, y + 0.08, at(0.7)], 0x14203c), isGlossy: true },
          ]
        : [
            ...fit.planter([0.36, y - 0.02, at(0.55)], [0.26, 0.9], GREENS, 0x2f6a4a),
            ...fit.planter([0.36, y - 0.02, at(0.75)], [0.26, 0.7], GREENS, 0xb8322b),
          ]),
      ...fit.lifebuoy([0, 0, 0], { radius: 0.24 }).map(({ geometry, color }) => ({
        geometry: geometry.rotateX(Math.PI / 2).translate(-0.3, y + 0.05, at(0.27)),
        color,
      })),
    ];
  }

  /** Build the doors, the sliding hatch over them, and the tiller on its rudder post with its painted bands. */
  function sternParts({ stern, back, top, paint, line, body }) {
    const post = stern + 0.2;
    const arm = [
      [0, 0.6, post],
      [0, 1.05, post],
      [0, 1.36, post + 0.1],
      [0, 1.42, post + 0.45],
      [0, 1.4, post + 0.95],
    ];
    const door = (side) => {
      const middle = side * 0.27;
      return [
        box([0.5, 0.86, 0.03], [middle, 1.13, back - 0.02], line),
        box([0.44, 0.8, 0.03], [middle, 1.13, back - 0.032], paint),
        box([0.26, 0.26, 0.03], [middle, 1.32, back - 0.044], line),
        box([0.2, 0.2, 0.03], [middle, 1.32, back - 0.056], body),
      ];
    };
    return [
      ...SIDES.flatMap(door),
      box([0.86, 0.07, 0.9], [0, top + 0.09, back + 0.45], body),
      box([0.92, 0.03, 0.05], [0, top + 0.12, back + 0.02], TINT.brass),
      tube(arm, 0.03, body),
      rod([0, 1.4, post + 0.9], [0, 1.39, post + 1.3], 0.024, TINT.teak),
      ...[0.52, 0.64, 0.76].map((step, i) =>
        rod(
          [0, 1.417, post + step],
          [0, 1.414, post + step + 0.06],
          0.036,
          i % 2 ? 0xb8322b : TINT.white,
        ),
      ),
      {
        geometry: new THREE.SphereGeometry(0.2, 8, 6)
          .scale(1.3, 0.8, 0.8)
          .translate(0, 0.42, stern),
        color: 0x3a3630,
      },
    ];
  }

  /**
   * Build a narrowboat.
   * @param {object} boat Its length, the colour of its cabin (color) and that of its roof (roof), as for src/houseboats.js, and where it lies
   *   (x), which varies its name and what it carries.
   * @param {number} half Half its beam.
   * @returns {object[]} The parts.
   */
  function build({ length, color, roof, x = 0 }, half) {
    const variant = Math.round(length * 10) + (color % 97) + Math.abs(Math.round(x));
    const paint = PANELS.filter((panel) => panel !== color)[variant % (PANELS.length - 1)];
    const line = LINES[variant % LINES.length];
    const hull = shapeHull(length, half);
    const { sheer, band, deck, transom } = hull;
    const [stern, bow] = [-length / 2, length / 2];
    const [back, front] = [stern + 1.45, bow - 2.9];
    const [foot, top] = [0.6, 1.68];
    const cabin = createShell(
      [
        [back, foot, top, half * 0.87],
        [front, foot, top, half * 0.87],
      ],
      SECTION,
    );
    const cratch = createShell(
      [
        [front - 0.02, 0.62, 1.66, half * 0.84],
        [front + 0.9, 0.66, 1.6, half * 0.78],
        [front + 1.35, 0.72, 0.98, half * 0.6],
      ],
      [
        [1, 0],
        [0.93, 0.5],
        [0.55, 0.85],
        [0, 1],
      ],
    );
    const level = (y) => () => y;
    const below = (drop) => (share) => sheer(share) - drop;
    const strake = (drop, tint) => [
      ...band([0, below(drop + 0.045)], [0.035, below(drop + 0.035)], tint),
      ...band([0.035, below(drop + 0.035)], [0.035, below(drop + 0.008)], tint),
      ...band([0.035, below(drop + 0.008)], [0, below(drop)], tint),
    ];
    const nameEnd = back + Math.min(2.5, (front - back) * 0.34);
    const [paneFrom, paneTo] = [nameEnd + 0.35, front - 0.2];
    const count = Math.max(2, Math.round((paneTo - paneFrom) / 1.5));
    const pitch = (paneTo - paneFrom) / count;
    const isPortholed = variant % 3 === 0;
    const roofRows = [back - 0.1, front + 0.06].map((z) =>
      [-0.62, -0.5, -0.25, 0, 0.25, 0.5, 0.62].map((round) => {
        const [x, y] = cabin.pointAt(z, round);
        return [x, y + 0.014, z];
      }),
    );
    return [
      ...band([0, level(-0.35)], [0, level(0.08)], 0x2b2d22, { rows: 1 }),
      ...band([0, level(0.08)], [0, below(0.17)], TAR, { rows: 2 }),
      ...band([0, below(0.17)], [0, sheer], color, { rows: 1 }),
      ...strake(0.26, TAR),
      ...strake(0, TAR),
      deck(sheer, color),
      transom(-0.35, sheer(0) - 0.17, TAR),
      transom(sheer(0) - 0.17, sheer(0), color),
      deck((share) => sheer(share) + 0.012, roof, {
        from: 1 - 1.5 / length,
        to: 0.985,
        inset: 0.12,
      }),
      deck((share) => sheer(share) + 0.012, roof, { from: 0.012, to: 1.4 / length, inset: 0.12 }),
      ...band([-0.05, sheer], [-0.05, (s) => sheer(s) + 0.05], line, { to: 1.1 / length }),
      ...cabin.skin(color, { crease: 0.93 }),
      surface(roofRows, roof, { crease: 0.9 }),
      ...SIDES.map((side) =>
        tube(
          [back - 0.05, (back + front) / 2, front].map((z) => {
            const [x, y] = cabin.pointAt(z, side * 0.36);
            return [x, y + 0.045, z];
          }),
          0.022,
          color,
        ),
      ),
      ...panelParts(cabin.xAt, [back + 0.12, nameEnd], [0.76, 1.54], paint, line),
      ...panelParts(cabin.xAt, [nameEnd + 0.14, front - 0.12], [0.76, 1.54], paint, line),
      ...lettering(
        cabin.xAt,
        NAMES[variant % NAMES.length],
        { middle: (back + nameEnd) / 2 + 0.05, foot: 1.14, size: 0.21 },
        line,
      ),
      ...onSides(
        cabin.xAt,
        {
          from: back + 0.65,
          to: nameEnd - 0.55,
          low: 0.98,
          high: 1.01,
          out: 0.032,
        },
        line,
      ),
      ...Array.from({ length: count }, (_, i) => {
        const z = paneFrom + pitch * (i + 0.5);
        if (isPortholed || i === count - 1)
          return fit.porthole(cabin.xAt, [z, 1.18], 0.17, isPortholed ? TINT.brass : TINT.chrome);
        return fit.sideWindow(
          cabin.xAt,
          { from: z - 0.36, to: z + 0.36, low: 0.94, high: 1.4, round: 0.05 },
          { panes: i % 2 ? 1 : 2, hasCurtains: true, out: 0.03 },
        );
      }).flat(),
      ...cratch.skin(variant % 2 ? 0x23262b : TINT.navy, { crease: 0.9 }),
      ...roofLoad(cabin.topAt, [back + 0.9, front], variant),
      ...sternParts({ stern, back, top, paint, line, body: color }),
      ...fit.cleat([0, sheer(0.96), bow - 0.75], TAR),
      ...fit.ropeCoil([0.22, sheer(0.93), bow - 1.05], 0.15),
      {
        geometry: new THREE.SphereGeometry(0.15, 8, 6).scale(0.8, 1.2, 0.8).translate(0, 0.72, bow),
        color: 0x3a3630,
      },
      ...fit.fenders(hull, [stern + 2.2, 0.2, bow - 3.4], TAR, { size: 0.08, long: 0.4 }),
    ];
  }

  return { build };
})();
